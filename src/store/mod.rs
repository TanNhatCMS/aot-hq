//! In-memory office state behind a thin repository trait, so a future
//! `laravel::db` / `laravel::redis` implementation only swaps one registration.

use std::collections::{HashMap, VecDeque};
use std::sync::Arc;
use std::time::Instant;

use std::sync::RwLock;

use tokio::sync::broadcast;

use crate::domain::{ActivityEvent, Agent, AgentStatus, Mission, MissionStatus, Priority, Room};
use crate::event_bus::BusEvent;

/// Capacity of the broadcast channel; lagging SSE receivers drop old events.
pub const BUS_CAPACITY: usize = 256;
/// Activity feed keeps the newest N lines.
pub const FEED_CAPACITY: usize = 100;

pub struct Inner {
    pub rooms: Vec<Room>,
    pub agents: HashMap<String, Agent>,
    pub agent_order: Vec<String>,
    pub missions: HashMap<String, Mission>,
    pub mission_order: Vec<String>,
    pub feed: VecDeque<ActivityEvent>,
    pub started_at: Instant,
    pub tick: u64,
    /// Tick at which a Completed/Blocked agent settles back to idle.
    pub settle_at: HashMap<String, u64>,
}

/// Repository contract for the office. The in-memory implementation lives in
/// [`State`]; a database implementation would implement this same trait.
pub trait OfficeStore: Send + Sync {
    fn rooms(&self) -> Vec<Room>;
    fn agents(&self) -> Vec<Agent>;
    fn agent(&self, id: &str) -> Option<Agent>;
    fn missions(&self) -> Vec<Mission>;
    fn mission(&self, id: &str) -> Option<Mission>;
    fn create_mission(&self, mission: Mission) -> Mission;
    fn update_agent(&self, agent: Agent);
    fn update_mission(&self, mission: Mission);
    fn push_event(&self, event: ActivityEvent);
    fn feed(&self) -> Vec<ActivityEvent>;
    fn uptime_secs(&self) -> u64;
    fn reset(&self);
}

/// Shared, cloneable handle to the office state.
#[derive(Clone)]
pub struct State {
    inner: Arc<RwLock<Inner>>,
    bus: broadcast::Sender<BusEvent>,
}

impl State {
    pub fn new() -> Self {
        Self {
            inner: Arc::new(RwLock::new(Inner::seed())),
            bus: broadcast::channel(BUS_CAPACITY).0,
        }
    }

    pub fn subscribe(&self) -> broadcast::Receiver<BusEvent> {
        self.bus.subscribe()
    }

    pub fn publish(&self, event: BusEvent) {
        let _ = self.bus.send(event);
    }

    pub fn tick_count(&self) -> u64 {
        // Blocking read is fine for a tiny in-memory snapshot; called from handlers.
        self.inner.read().unwrap().tick
    }

    /// Mark an agent to settle back to idle after `ticks` ticks.
    pub fn mark_settle(&self, agent_id: String, ticks: u64) {
        let due = self.tick_count() + ticks;
        self.mutate(|inner| {
            inner.settle_at.insert(agent_id, due);
        });
    }

    pub fn settle_due(&self, agent_id: &str) -> Option<u64> {
        self.inner.read().unwrap().settle_at.get(agent_id).copied()
    }

    pub fn clear_settle(&self, agent_id: &str) {
        self.mutate(|inner| {
            inner.settle_at.remove(agent_id);
        });
    }

    /// Synchronous snapshot helpers used by controllers (blocking_read on a
    /// RwLock that is only ever held briefly by the simulator).
    pub fn snapshot_agents(&self) -> Vec<Agent> {
        self.inner.read().unwrap().agents_snapshot()
    }

    pub fn snapshot_agent(&self, id: &str) -> Option<Agent> {
        self.inner.read().unwrap().agents.get(id).cloned()
    }

    pub fn snapshot_rooms(&self) -> Vec<Room> {
        self.inner.read().unwrap().rooms.clone()
    }

    pub fn snapshot_missions(&self) -> Vec<Mission> {
        self.inner.read().unwrap().missions_snapshot()
    }

    pub fn snapshot_mission(&self, id: &str) -> Option<Mission> {
        self.inner.read().unwrap().missions.get(id).cloned()
    }

    /// Persist a mission without broadcasting it. The simulator uses this
    /// when a tick only advanced internal bookkeeping (`ticks_in_state`,
    /// `updated_at`) — nothing the client renders changed, so no SSE event
    /// should go out (see D2: completed missions used to broadcast every
    /// tick, ~10 events/s on a quiet office).
    pub fn update_mission_quiet(&self, mission: Mission) {
        self.mutate(|inner| {
            inner.missions.insert(mission.id.clone(), mission);
        });
    }

    pub fn snapshot_feed(&self) -> Vec<ActivityEvent> {
        self.inner.read().unwrap().feed.iter().cloned().collect()
    }

    pub fn uptime_secs(&self) -> u64 {
        self.inner.read().unwrap().started_at.elapsed().as_secs()
    }

    pub fn average_quality(&self) -> f32 {
        let inner = self.inner.read().unwrap();
        if inner.agents.is_empty() {
            return 0.0;
        }
        let sum: f32 = inner.agents.values().map(|a| a.quality).sum();
        sum / inner.agents.len() as f32
    }

    pub fn active_agents(&self) -> usize {
        self.inner
            .read()
            .unwrap()
            .agents
            .values()
            .filter(|a| !matches!(a.status, AgentStatus::Idle))
            .count()
    }

    pub fn running_missions(&self) -> usize {
        self.inner
            .read()
            .unwrap()
            .missions
            .values()
            .filter(|m| {
                matches!(
                    m.status,
                    MissionStatus::Planning | MissionStatus::Execution | MissionStatus::Review
                )
            })
            .count()
    }

    pub fn completed_missions(&self) -> usize {
        self.inner
            .read()
            .unwrap()
            .missions
            .values()
            .filter(|m| m.status == MissionStatus::Completed)
            .count()
    }

    /// Apply a mutation to the inner state, then run `after` with the lock released.
    pub fn mutate<F>(&self, f: F)
    where
        F: FnOnce(&mut Inner),
    {
        let mut inner = self.inner.write().unwrap();
        f(&mut inner);
    }

    /// One-shot snapshot of everything the SSE handler sends on connect.
    pub fn snapshot_all(&self) -> (Vec<Agent>, Vec<Mission>, Vec<ActivityEvent>) {
        let inner = self.inner.read().unwrap();
        (
            inner.agents_snapshot(),
            inner.missions_snapshot(),
            inner.feed.iter().cloned().collect(),
        )
    }
}

impl Default for State {
    fn default() -> Self {
        Self::new()
    }
}

impl Inner {
    fn agents_snapshot(&self) -> Vec<Agent> {
        self.agent_order
            .iter()
            .filter_map(|id| self.agents.get(id).cloned())
            .collect()
    }

    fn missions_snapshot(&self) -> Vec<Mission> {
        // Newest first.
        let mut missions: Vec<Mission> = self
            .mission_order
            .iter()
            .filter_map(|id| self.missions.get(id).cloned())
            .collect();
        missions.sort_by_key(|m| std::cmp::Reverse(m.created_at));
        missions
    }

    pub fn push_feed(&mut self, event: ActivityEvent) {
        if self.feed.len() >= FEED_CAPACITY {
            self.feed.pop_front();
        }
        self.feed.push_back(event);
    }

    fn seed() -> Self {
        let rooms = vec![
            Room {
                id: "research".into(),
                name: "Research Lab".into(),
                color: "#8B5CF6".into(),
                description: "Signals, sources and market truth — before anyone builds.".into(),
                x: -12.0,
                z: -8.0,
                width: 10.0,
                depth: 7.0,
            },
            Room {
                id: "command".into(),
                name: "Command Center".into(),
                color: "#3B82F6".into(),
                description: "One goal in, one coordinated plan out.".into(),
                x: 0.0,
                z: -8.0,
                width: 10.0,
                depth: 7.0,
            },
            Room {
                id: "engineering".into(),
                name: "Engineering".into(),
                color: "#06B6D4".into(),
                description: "Where plans become running systems.".into(),
                x: 12.0,
                z: -8.0,
                width: 10.0,
                depth: 7.0,
            },
            Room {
                id: "creative".into(),
                name: "Creative Studio".into(),
                color: "#EC4899".into(),
                description: "Ideas with taste — design, story and craft.".into(),
                x: -12.0,
                z: 1.0,
                width: 10.0,
                depth: 7.0,
            },
            Room {
                id: "growth".into(),
                name: "Growth & Marketing".into(),
                color: "#22C55E".into(),
                description: "Reach the right people, then earn their attention.".into(),
                x: 0.0,
                z: 1.0,
                width: 10.0,
                depth: 7.0,
            },
            Room {
                id: "qa".into(),
                name: "Quality Assurance".into(),
                color: "#F59E0B".into(),
                description: "Nothing ships unverified.".into(),
                x: 12.0,
                z: 1.0,
                width: 10.0,
                depth: 7.0,
            },
            Room {
                id: "operations".into(),
                name: "Operations".into(),
                color: "#64748B".into(),
                description: "The quiet machinery that keeps everything running.".into(),
                x: 0.0,
                z: 10.0,
                width: 22.0,
                depth: 7.0,
            },
        ];

        struct AgentSeed {
            id: &'static str,
            name: &'static str,
            role: &'static str,
            room: &'static str,
            color: &'static str,
            icon: &'static str,
            dx: f32,
            dz: f32,
        }
        // Desk offset (x, z) relative to the room centre.
        let defs = [
            AgentSeed {
                id: "atlas",
                name: "Atlas",
                role: "Chief Coordinator",
                room: "command",
                color: "#3B82F6",
                icon: "compass",
                dx: -2.0,
                dz: -1.0,
            },
            AgentSeed {
                id: "nova",
                name: "Nova",
                role: "Research Lead",
                room: "research",
                color: "#8B5CF6",
                icon: "telescope",
                dx: -2.0,
                dz: -1.0,
            },
            AgentSeed {
                id: "forge",
                name: "Forge",
                role: "Engineering Lead",
                room: "engineering",
                color: "#06B6D4",
                icon: "anvil",
                dx: -2.0,
                dz: -1.0,
            },
            AgentSeed {
                id: "pixel",
                name: "Pixel",
                role: "Creative Director",
                room: "creative",
                color: "#EC4899",
                icon: "palette",
                dx: -2.0,
                dz: -1.0,
            },
            AgentSeed {
                id: "echo",
                name: "Echo",
                role: "Content Strategist",
                room: "creative",
                color: "#F472B6",
                icon: "message",
                dx: 2.0,
                dz: -1.0,
            },
            AgentSeed {
                id: "sentinel",
                name: "Sentinel",
                role: "QA Lead",
                room: "qa",
                color: "#F59E0B",
                icon: "shield",
                dx: -2.0,
                dz: -1.0,
            },
            AgentSeed {
                id: "pulse",
                name: "Pulse",
                role: "Growth Analyst",
                room: "growth",
                color: "#22C55E",
                icon: "pulse",
                dx: -2.0,
                dz: -1.0,
            },
            AgentSeed {
                id: "relay",
                name: "Relay",
                role: "Operations Manager",
                room: "operations",
                color: "#94A3B8",
                icon: "relay",
                dx: -6.0,
                dz: -1.0,
            },
            AgentSeed {
                id: "orbit",
                name: "Orbit",
                role: "Systems Architect",
                room: "engineering",
                color: "#38BDF8",
                icon: "orbit",
                dx: 2.0,
                dz: -1.0,
            },
            AgentSeed {
                id: "sage",
                name: "Sage",
                role: "Knowledge Analyst",
                room: "research",
                color: "#A78BFA",
                icon: "book",
                dx: 2.0,
                dz: -1.0,
            },
            AgentSeed {
                id: "lumen",
                name: "Lumen",
                role: "UX Designer",
                room: "creative",
                color: "#F9A8D4",
                icon: "spark",
                dx: 2.0,
                dz: 1.0,
            },
            AgentSeed {
                id: "bolt",
                name: "Bolt",
                role: "DevOps Engineer",
                room: "engineering",
                color: "#22D3EE",
                icon: "bolt",
                dx: 2.0,
                dz: 1.0,
            },
            AgentSeed {
                id: "harper",
                name: "Harper",
                role: "Copywriter",
                room: "creative",
                color: "#FDA4AF",
                icon: "pen",
                dx: -2.0,
                dz: 1.0,
            },
            AgentSeed {
                id: "metric",
                name: "Metric",
                role: "Data Analyst",
                room: "growth",
                color: "#4ADE80",
                icon: "chart",
                dx: 2.0,
                dz: -1.0,
            },
            AgentSeed {
                id: "vigil",
                name: "Vigil",
                role: "Security Reviewer",
                room: "qa",
                color: "#FBBF24",
                icon: "eye",
                dx: 2.0,
                dz: -1.0,
            },
            AgentSeed {
                id: "compass",
                name: "Compass",
                role: "Logistics Coordinator",
                room: "operations",
                color: "#CBD5E1",
                icon: "route",
                dx: 0.0,
                dz: -1.0,
            },
            AgentSeed {
                id: "beacon",
                name: "Beacon",
                role: "Community Lead",
                room: "growth",
                color: "#86EFAC",
                icon: "beacon",
                dx: 2.0,
                dz: 1.0,
            },
            AgentSeed {
                id: "quill",
                name: "Quill",
                role: "Technical Writer",
                room: "research",
                color: "#C4B5FD",
                icon: "quill",
                dx: -2.0,
                dz: 1.0,
            },
        ];

        let mut agents = HashMap::new();
        let mut agent_order = Vec::new();
        for (i, seed) in defs.iter().enumerate() {
            let AgentSeed {
                id,
                name,
                role,
                room,
                color,
                icon,
                dx,
                dz,
            } = *seed;
            let room_def = rooms.iter().find(|r| r.id == *room).unwrap();
            let home_x = room_def.x + dx;
            let home_z = room_def.z + dz;
            agents.insert(
                id.to_string(),
                Agent {
                    id: id.to_string(),
                    name: name.to_string(),
                    role: role.to_string(),
                    room_id: room.to_string(),
                    status: AgentStatus::Idle,
                    current_task: None,
                    progress: 0,
                    quality: 0.86 + (i % 5) as f32 * 0.02,
                    confidence: 0.88 + (i % 4) as f32 * 0.02,
                    color: color.to_string(),
                    icon: icon.to_string(),
                    x: home_x,
                    z: home_z,
                    home_x,
                    home_z,
                },
            );
            agent_order.push(id.to_string());
        }

        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs() as i64)
            .unwrap_or(0);

        let mut inner = Inner {
            rooms,
            agents,
            agent_order,
            missions: HashMap::new(),
            mission_order: Vec::new(),
            feed: VecDeque::new(),
            started_at: Instant::now(),
            tick: 0,
            settle_at: HashMap::new(),
        };

        // Two missions already in flight so the office feels alive on first load.
        let m1 = Mission {
            id: "m-seed-market".into(),
            title: "Market landscape scan".into(),
            description: "Map the competitive landscape and surface the three strongest openings."
                .into(),
            priority: Priority::High,
            deadline: None,
            room_id: "research".into(),
            status: MissionStatus::Execution,
            lead_agent_id: "nova".into(),
            specialist_ids: vec!["sage".into(), "quill".into()],
            progress: 62,
            confidence: 0.91,
            rework_rounds: 0,
            ticks_in_state: 0,
            created_at: now - 320,
            updated_at: now,
        };
        let m2 = Mission {
            id: "m-seed-homepage".into(),
            title: "Homepage refresh QA pass".into(),
            description: "Verify the new homepage end to end before it ships.".into(),
            priority: Priority::Normal,
            deadline: None,
            room_id: "qa".into(),
            status: MissionStatus::Review,
            lead_agent_id: "sentinel".into(),
            specialist_ids: vec!["vigil".into()],
            progress: 88,
            confidence: 0.82,
            rework_rounds: 0,
            ticks_in_state: 0,
            created_at: now - 540,
            updated_at: now,
        };
        for m in [m1, m2] {
            inner.mission_order.push(m.id.clone());
            inner.missions.insert(m.id.clone(), m);
        }
        if let Some(a) = inner.agents.get_mut("nova") {
            a.status = AgentStatus::Working;
            a.current_task = Some("Market landscape scan".into());
            a.progress = 62;
        }
        if let Some(a) = inner.agents.get_mut("sage") {
            a.status = AgentStatus::Working;
            a.current_task = Some("Market landscape scan".into());
            a.progress = 55;
        }
        if let Some(a) = inner.agents.get_mut("quill") {
            a.status = AgentStatus::Working;
            a.current_task = Some("Market landscape scan".into());
            a.progress = 48;
        }
        if let Some(a) = inner.agents.get_mut("sentinel") {
            a.status = AgentStatus::Reviewing;
            a.current_task = Some("Homepage refresh QA pass".into());
            a.progress = 88;
        }
        if let Some(a) = inner.agents.get_mut("vigil") {
            a.status = AgentStatus::Reviewing;
            a.current_task = Some("Homepage refresh QA pass".into());
            a.progress = 80;
        }

        inner.push_feed(ActivityEvent {
            id: "e-seed-1".into(),
            kind: "mission_created".into(),
            message: "Atlas assigned the market scan to Research Lab.".into(),
            agent_id: Some("atlas".into()),
            mission_id: Some("m-seed-market".into()),
            at: now - 320,
        });
        inner.push_feed(ActivityEvent {
            id: "e-seed-2".into(),
            kind: "mission_progress".into(),
            message: "Nova is mapping the competitive landscape.".into(),
            agent_id: Some("nova".into()),
            mission_id: Some("m-seed-market".into()),
            at: now - 120,
        });
        inner.push_feed(ActivityEvent {
            id: "e-seed-3".into(),
            kind: "mission_progress".into(),
            message: "Sentinel started the QA pass on the homepage refresh.".into(),
            agent_id: Some("sentinel".into()),
            mission_id: Some("m-seed-homepage".into()),
            at: now - 60,
        });
        inner
    }

    fn reseed(&mut self) {
        *self = Inner::seed();
    }
}

impl OfficeStore for State {
    fn rooms(&self) -> Vec<Room> {
        self.snapshot_rooms()
    }

    fn agents(&self) -> Vec<Agent> {
        self.snapshot_agents()
    }

    fn agent(&self, id: &str) -> Option<Agent> {
        self.snapshot_agent(id)
    }

    fn missions(&self) -> Vec<Mission> {
        self.snapshot_missions()
    }

    fn mission(&self, id: &str) -> Option<Mission> {
        self.snapshot_mission(id)
    }

    fn create_mission(&self, mission: Mission) -> Mission {
        let created = mission.clone();
        let bus_mission = mission.clone();
        self.mutate(|inner| {
            inner.mission_order.push(mission.id.clone());
            inner.missions.insert(mission.id.clone(), mission);
        });
        self.publish(BusEvent::MissionUpdated {
            mission: bus_mission,
        });
        created
    }

    fn update_agent(&self, agent: Agent) {
        let updated = agent.clone();
        self.mutate(|inner| {
            inner.agents.insert(agent.id.clone(), agent);
        });
        self.publish(BusEvent::AgentUpdated { agent: updated });
    }

    fn update_mission(&self, mission: Mission) {
        let updated = mission.clone();
        self.mutate(|inner| {
            inner.missions.insert(mission.id.clone(), mission);
        });
        self.publish(BusEvent::MissionUpdated { mission: updated });
    }

    fn push_event(&self, event: ActivityEvent) {
        let cloned = event.clone();
        self.mutate(|inner| inner.push_feed(event));
        self.publish(BusEvent::Feed { event: cloned });
    }

    fn feed(&self) -> Vec<ActivityEvent> {
        self.snapshot_feed()
    }

    fn uptime_secs(&self) -> u64 {
        self.uptime_secs()
    }

    fn reset(&self) {
        self.mutate(|inner| inner.reseed());
        self.publish(BusEvent::System {
            message: "Simulation reset to its default state.".into(),
        });
    }
}

pub mod memory {
    pub use super::{OfficeStore, State};
}
