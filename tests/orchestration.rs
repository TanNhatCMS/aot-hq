//! Unit tests for the rule-based orchestrator (no HTTP, no sleeping).

use app::domain::Priority;
use app::orchestrator::{orchestrate, room_for_keywords};
use app::store::State;

#[test]
fn keyword_routing_maps_to_the_right_room() {
    assert_eq!(room_for_keywords("Market research", ""), "research");
    assert_eq!(room_for_keywords("Build the new API", ""), "engineering");
    assert_eq!(room_for_keywords("Design the brand kit", ""), "creative");
    assert_eq!(room_for_keywords("Launch campaign", ""), "growth");
    assert_eq!(room_for_keywords("Test the checkout flow", ""), "qa");
    assert_eq!(room_for_keywords("Deploy the release", ""), "operations");
    assert_eq!(room_for_keywords("Something vague", ""), "command");
}

#[test]
fn orchestrate_picks_the_room_lead() {
    let state = State::new();
    let a = orchestrate(
        &state,
        "Market scan",
        "",
        Priority::Normal,
        Some("research"),
    );
    assert_eq!(a.room_id, "research");
    assert_eq!(a.lead_agent_id, "nova");
    assert!(!a.specialist_ids.is_empty());
    assert!(!a.specialist_ids.contains(&a.lead_agent_id));
}

#[test]
fn orchestrate_auto_picks_room_from_keywords() {
    let state = State::new();
    let a = orchestrate(&state, "Fix the bug", "QA the flow", Priority::Normal, None);
    assert_eq!(a.room_id, "qa");
    assert_eq!(a.lead_agent_id, "sentinel");
}

#[test]
fn critical_mission_adds_a_second_specialist_and_atlas() {
    let state = State::new();
    let a = orchestrate(
        &state,
        "Build the API",
        "",
        Priority::Critical,
        Some("engineering"),
    );
    assert_eq!(a.room_id, "engineering");
    assert_eq!(a.lead_agent_id, "forge");
    assert!(a.specialist_ids.len() >= 2);
    assert!(a.specialist_ids.contains(&"atlas".to_string()));
}

#[test]
fn unknown_room_falls_back_to_keyword_room() {
    let state = State::new();
    let a = orchestrate(
        &state,
        "Design the logo",
        "",
        Priority::Normal,
        Some("moon-base"),
    );
    assert_eq!(a.room_id, "creative");
}
