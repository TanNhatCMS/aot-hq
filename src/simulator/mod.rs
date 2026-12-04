//! Background simulator: one tokio task advancing missions and agents once
//! per tick. Pure transition logic lives in [`tick_once`] so tests can drive
//! it without sleeping.

use std::sync::OnceLock;

use tokio::time::{Duration, interval};

use crate::config::simulation;
use crate::domain::{AgentStatus, MissionStatus};
use crate::event_bus::BusEvent;
use crate::store::{OfficeStore, State};

static SPAWNED: OnceLock<()> = OnceLock::new();

/// Spawn the single simulator task (guarded: calling twice is a no-op).
pub fn spawn(state: State) {
    if SPAWNED.set(()).is_err() {
        return;
    }
    tokio::spawn(async move {
        let mut timer = interval(Duration::from_millis(simulation::tick_ms()));
        loop {
            timer.tick().await;
            tick_once(&state).await;
        }
    });
}

/// Deterministic pseudo-random step in [0, n) from a seed — avoids a `rand`
/// dependency for a demo simulation.
fn step(seed: u64, n: u64) -> u64 {
    let mut x = seed.wrapping_add(0x9e37_79b9_7f4a_7c15);
    x ^= x >> 30;
    x = x.wrapping_mul(0xbf58_476d_1ce4_e5b9);
    x ^= x >> 27;
    x = x.wrapping_mul(0x94d0_49bb_1331_11eb);
    x ^= x >> 31;
    x % n.max(1)
}

fn now_unix() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

/// Advance the whole office by one tick: missions, agents, feed, broadcasts.
pub async fn tick_once(state: &State) {
    let qa_threshold = simulation::qa_threshold();
    let max_rework = simulation::max_rework();
    let now = now_unix();

    let missions = state.snapshot_missions();
    for mut mission in missions {
        // D2: terminal missions are done — no tick bookkeeping, no broadcast.
        // (They used to gain `ticks_in_state` and re-publish every second.)
        if matches!(
            mission.status,
            MissionStatus::Completed | MissionStatus::Blocked
        ) {
            continue;
        }
        mission.ticks_in_state += 1;
        mission.updated_at = now;
        // Only user-visible fields gate the broadcast below.
        let before = (
            mission.status,
            mission.progress,
            mission.confidence,
            mission.rework_rounds,
        );
        let seed = state.tick_count()
            ^ mission
                .id
                .bytes()
                .fold(0u64, |a, b| a.wrapping_mul(31).wrapping_add(b as u64));
        match mission.status {
            MissionStatus::Planning => {
                // 3–5s of planning, then execution starts.
                if mission.ticks_in_state >= 3 + step(seed, 3) as u32 {
                    mission.status = MissionStatus::Execution;
                    mission.ticks_in_state = 0;
                    set_agents_status(state, &mission, AgentStatus::Working).await;
                    push_feed(
                        state,
                        "mission_progress",
                        format!("{} moved into execution.", mission.title),
                        Some(mission.lead_agent_id.clone()),
                        Some(mission.id.clone()),
                    )
                    .await;
                }
            }
            MissionStatus::Execution => {
                let boost = if mission.priority == crate::domain::Priority::Critical {
                    2
                } else {
                    0
                };
                mission.progress = mission
                    .progress
                    .saturating_add(2 + step(seed, 4) as u8 + boost)
                    .min(100);
                // Confidence wanders a little each tick.
                let drift = step(seed + 7, 5) as f32 * 0.01 - 0.02;
                mission.confidence = (mission.confidence + drift).clamp(0.5, 0.99);
                sync_agents_progress(state, &mission).await;
                if mission.progress >= 100 {
                    mission.status = MissionStatus::Review;
                    mission.ticks_in_state = 0;
                    set_agents_status(state, &mission, AgentStatus::Reviewing).await;
                    push_feed(
                        state,
                        "mission_progress",
                        format!("{} is ready for QA review.", mission.title),
                        Some(mission.lead_agent_id.clone()),
                        Some(mission.id.clone()),
                    )
                    .await;
                }
            }
            MissionStatus::Review => {
                // 2–4s of review, then pass or rework.
                if mission.ticks_in_state >= 2 + step(seed, 3) as u32 {
                    if mission.confidence >= qa_threshold {
                        mission.status = MissionStatus::Completed;
                        // A completed mission is done: 100%, not 88% (cosmetic).
                        mission.progress = 100;
                        mission.ticks_in_state = 0;
                        release_agents(state, &mission, true).await;
                        push_feed(
                            state,
                            "mission_completed",
                            format!("{} completed and verified.", mission.title),
                            Some(mission.lead_agent_id.clone()),
                            Some(mission.id.clone()),
                        )
                        .await;
                    } else if mission.rework_rounds >= max_rework {
                        mission.status = MissionStatus::Blocked;
                        mission.ticks_in_state = 0;
                        release_agents(state, &mission, false).await;
                        let issues = 1 + mission.rework_rounds;
                        push_feed(
                            state,
                            "qa_flag",
                            format!(
                                "Sentinel flagged {} issue{} in {} — needs a human look.",
                                issues,
                                if issues == 1 { "" } else { "s" },
                                mission.title
                            ),
                            Some("sentinel".to_string()),
                            Some(mission.id.clone()),
                        )
                        .await;
                    } else {
                        mission.rework_rounds += 1;
                        mission.progress = mission.progress.saturating_sub(15);
                        mission.status = MissionStatus::Execution;
                        mission.ticks_in_state = 0;
                        mission.confidence = (mission.confidence + 0.05).clamp(0.5, 0.99);
                        set_agents_status(state, &mission, AgentStatus::Working).await;
                        push_feed(
                            state,
                            "qa_flag",
                            format!(
                                "Sentinel asked for fixes on {} (rework round {}).",
                                mission.title, mission.rework_rounds
                            ),
                            Some("sentinel".to_string()),
                            Some(mission.id.clone()),
                        )
                        .await;
                    }
                }
            }
            MissionStatus::Completed | MissionStatus::Blocked => {}
        }
        // D2: broadcast only when something the client renders changed
        // (status / progress / confidence / rework rounds). A planning or
        // review tick that only waited still persists its tick counter —
        // silently, so the state machine keeps advancing.
        let after = (
            mission.status,
            mission.progress,
            mission.confidence,
            mission.rework_rounds,
        );
        if after != before {
            state.update_mission(mission);
        } else {
            state.update_mission_quiet(mission);
        }
    }

    // Ambient life: an idle agent occasionally strolls to a nearby waypoint.
    // Agents whose settle tick has arrived go back to idle.
    let agents = state.snapshot_agents();
    for mut agent in agents {
        if let Some(due) = state.settle_due(&agent.id) {
            if state.tick_count() >= due
                && matches!(agent.status, AgentStatus::Completed | AgentStatus::Blocked)
            {
                agent.status = AgentStatus::Idle;
                agent.progress = 0;
                state.clear_settle(&agent.id);
                state.update_agent(agent);
            }
            continue;
        }
        if agent.status != AgentStatus::Idle {
            continue;
        }
        let seed = state.tick_count().wrapping_mul(7919)
            ^ agent
                .id
                .bytes()
                .fold(0u64, |a, b| a.wrapping_mul(31).wrapping_add(b as u64));
        if step(seed, 40) == 0 {
            let dx = (step(seed + 1, 5) as f32 - 2.0) * 0.8;
            let dz = (step(seed + 2, 5) as f32 - 2.0) * 0.8;
            agent.x = (agent.home_x + dx).clamp(agent.home_x - 3.0, agent.home_x + 3.0);
            agent.z = (agent.home_z + dz).clamp(agent.home_z - 3.0, agent.home_z + 3.0);
            state.update_agent(agent);
        }
    }

    state.mutate(|inner| inner.tick += 1);
}

async fn set_agents_status(state: &State, mission: &crate::domain::Mission, status: AgentStatus) {
    let mut ids = vec![mission.lead_agent_id.clone()];
    ids.extend(mission.specialist_ids.clone());
    for id in ids {
        if let Some(mut agent) = state.snapshot_agent(&id)
            && agent.status != status
        {
            agent.status = status;
            state.update_agent(agent);
        }
    }
}

async fn sync_agents_progress(state: &State, mission: &crate::domain::Mission) {
    let mut ids = vec![mission.lead_agent_id.clone()];
    ids.extend(mission.specialist_ids.clone());
    for id in ids {
        if let Some(mut agent) = state.snapshot_agent(&id)
            && (agent.progress != mission.progress || agent.status != AgentStatus::Working)
        {
            agent.progress = mission.progress;
            agent.status = AgentStatus::Working;
            state.update_agent(agent);
        }
    }
}

async fn release_agents(state: &State, mission: &crate::domain::Mission, done: bool) {
    let mut ids = vec![mission.lead_agent_id.clone()];
    ids.extend(mission.specialist_ids.clone());
    for id in ids {
        if let Some(mut agent) = state.snapshot_agent(&id) {
            agent.status = if done {
                AgentStatus::Completed
            } else {
                AgentStatus::Blocked
            };
            agent.current_task = None;
            agent.progress = if done { 100 } else { agent.progress };
            let agent_id = agent.id.clone();
            state.update_agent(agent);
            // Settle back to idle two ticks later so the Completed/Blocked
            // state is visible for a beat instead of vanishing instantly.
            state.mark_settle(agent_id, 2);
        }
    }
}

async fn push_feed(
    state: &State,
    kind: &str,
    message: String,
    agent_id: Option<String>,
    mission_id: Option<String>,
) {
    state.push_event(crate::domain::ActivityEvent {
        id: format!("e-{}", uuid::Uuid::new_v4().simple()),
        kind: kind.to_string(),
        message,
        agent_id,
        mission_id,
        at: now_unix(),
    });
}

/// Helper for the SSE handler: subscribe once per connection.
pub fn subscribe(state: &State) -> tokio::sync::broadcast::Receiver<BusEvent> {
    state.subscribe()
}
