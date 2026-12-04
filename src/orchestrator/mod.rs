//! Rule-based orchestration: pick a room, a lead and specialists for a mission.
//! No real AI is involved; the rules are explicit and tested.

use crate::domain::{AgentStatus, Mission, MissionStatus, Priority};
use crate::store::{OfficeStore, State};

/// Outcome of routing a mission to a room.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Assignment {
    pub room_id: String,
    pub lead_agent_id: String,
    pub specialist_ids: Vec<String>,
}

/// Map keywords in the title/description to a room. Falls back to Command Center.
pub fn room_for_keywords(title: &str, description: &str) -> &'static str {
    let hay = format!("{title} {description}").to_lowercase();
    let has = |words: &[&str]| words.iter().any(|w| hay.contains(w));
    if has(&[
        "research",
        "market",
        "competitor",
        "survey",
        "analysis",
        "analyse",
        "study",
    ]) {
        "research"
    } else if has(&[
        "build",
        "code",
        "api",
        "implement",
        "develop",
        "backend",
        "frontend",
        "deploy code",
    ]) {
        "engineering"
    } else if has(&[
        "design", "brand", "logo", "visual", "ux", "copy", "content", "story", "video",
    ]) {
        "creative"
    } else if has(&[
        "campaign", "growth", "seo", "ads", "social", "launch", "audience",
    ]) {
        "growth"
    } else if has(&[
        "test",
        "qa",
        "bug",
        "quality",
        "verify",
        "audit",
        "review code",
    ]) {
        "qa"
    } else if has(&["deploy", "ops", "infra", "monitor", "incident", "release"]) {
        "operations"
    } else {
        "command"
    }
}

fn is_lead(a: &crate::domain::Agent) -> bool {
    a.role.contains("Lead") || a.role.contains("Manager") || a.role.contains("Director")
}

/// Choose the lead of a room: prefer an idle lead, else the lead with the
/// lowest progress, else any agent of the room with the lowest progress.
fn pick_lead(state: &State, room_id: &str) -> Option<String> {
    let agents = state.agents();
    let in_room: Vec<_> = agents.iter().filter(|a| a.room_id == room_id).collect();
    let idle_lead = in_room
        .iter()
        .find(|a| is_lead(a) && a.status == AgentStatus::Idle);
    if let Some(a) = idle_lead {
        return Some(a.id.clone());
    }
    let any_lead = in_room
        .iter()
        .filter(|a| is_lead(a))
        .min_by_key(|a| a.progress);
    if let Some(a) = any_lead {
        return Some(a.id.clone());
    }
    in_room
        .iter()
        .min_by_key(|a| a.progress)
        .map(|a| a.id.clone())
}

fn pick_specialists(state: &State, room_id: &str, lead_id: &str, count: usize) -> Vec<String> {
    let mut in_room: Vec<_> = state
        .agents()
        .into_iter()
        .filter(|a| a.room_id == room_id && a.id != lead_id)
        .collect();
    // Idle first, then lowest progress.
    in_room.sort_by_key(|a| (a.status != AgentStatus::Idle, a.progress));
    in_room.into_iter().take(count).map(|a| a.id).collect()
}

/// Route a mission: resolve the room, lead and specialists.
pub fn orchestrate(
    state: &State,
    title: &str,
    description: &str,
    priority: Priority,
    room_id: Option<&str>,
) -> Assignment {
    let room = match room_id {
        Some(r) if state.rooms().iter().any(|room| room.id == r) => r.to_string(),
        _ => room_for_keywords(title, description).to_string(),
    };
    let lead = pick_lead(state, &room).unwrap_or_else(|| "atlas".to_string());
    let mut specialists = pick_specialists(
        state,
        &room,
        &lead,
        if priority == Priority::Critical { 2 } else { 1 },
    );
    // Critical missions get Atlas as an extra coordinator when he is not the lead.
    if priority == Priority::Critical
        && lead != "atlas"
        && !specialists.contains(&"atlas".to_string())
    {
        specialists.push("atlas".to_string());
    }
    Assignment {
        room_id: room,
        lead_agent_id: lead,
        specialist_ids: specialists,
    }
}

/// Create the mission, assign its agents, and publish the feed event.
/// Returns the created mission.
pub fn create_mission(
    state: &State,
    title: String,
    description: String,
    priority: Priority,
    deadline: Option<String>,
    room_id: Option<String>,
    now: i64,
) -> Mission {
    let assignment = orchestrate(state, &title, &description, priority, room_id.as_deref());
    let id = format!("m-{}", uuid::Uuid::new_v4().simple());
    let mission = Mission {
        id: id.clone(),
        title: title.clone(),
        description,
        priority,
        deadline,
        room_id: assignment.room_id.clone(),
        status: MissionStatus::Planning,
        lead_agent_id: assignment.lead_agent_id.clone(),
        specialist_ids: assignment.specialist_ids.clone(),
        progress: 0,
        confidence: 0.85,
        rework_rounds: 0,
        ticks_in_state: 0,
        created_at: now,
        updated_at: now,
    };

    // Assign the agents.
    let mut assignees = vec![assignment.lead_agent_id.clone()];
    assignees.extend(assignment.specialist_ids.clone());
    for agent_id in assignees {
        if let Some(mut agent) = state.agent(&agent_id) {
            agent.status = AgentStatus::Planning;
            agent.current_task = Some(title.clone());
            agent.progress = 0;
            state.update_agent(agent);
        }
    }

    let room_name = state
        .rooms()
        .iter()
        .find(|r| r.id == assignment.room_id)
        .map(|r| r.name.clone())
        .unwrap_or_else(|| assignment.room_id.clone());
    let lead_name = state
        .agent(&assignment.lead_agent_id)
        .map(|a| a.name.clone())
        .unwrap_or_else(|| "Atlas".to_string());
    state.push_event(crate::domain::ActivityEvent {
        id: format!("e-{}", uuid::Uuid::new_v4().simple()),
        kind: "mission_created".into(),
        message: format!("Atlas assigned “{title}” to {room_name} — {lead_name} leads."),
        agent_id: Some("atlas".into()),
        mission_id: Some(id.clone()),
        at: now,
    });

    state.create_mission(mission)
}
