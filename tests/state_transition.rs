//! State-transition tests: drive the simulator tick by tick (no sleeping).

use app::domain::{MissionStatus, Priority};
use app::orchestrator::create_mission;
use app::simulator::tick_once;
use app::store::{OfficeStore, State};

fn now() -> i64 {
    1_800_000_000
}

#[tokio::test]
async fn mission_flows_planning_to_completed() {
    let state = State::new();
    let mission = create_mission(
        &state,
        "Write the launch brief".into(),
        "Design the launch story.".into(),
        Priority::Normal,
        None,
        Some("creative".to_string()),
        now(),
    );
    assert_eq!(mission.status, MissionStatus::Planning);

    // Drive ticks until it completes (planning 3–5 + execution + review).
    let mut status = MissionStatus::Planning;
    for _ in 0..200 {
        tick_once(&state).await;
        status = state.mission(&mission.id).unwrap().status;
        if status == MissionStatus::Completed || status == MissionStatus::Blocked {
            break;
        }
    }
    // Confidence starts at 0.85 and drifts ±0.02/tick; it usually passes QA.
    // Either outcome is a legal terminal state, but completed is expected here.
    assert!(
        status == MissionStatus::Completed,
        "expected completed, got {status:?}"
    );
}

#[tokio::test]
async fn low_confidence_mission_reworks_then_blocks() {
    let state = State::new();
    let mut mission = create_mission(
        &state,
        "Test the legacy flow".into(),
        "QA the old checkout.".into(),
        Priority::Normal,
        None,
        Some("qa".to_string()),
        now(),
    );
    // Force a low-confidence mission straight into review.
    mission.confidence = 0.5;
    mission.status = MissionStatus::Review;
    mission.progress = 100;
    mission.ticks_in_state = 0;
    state.update_mission(mission.clone());

    let mut status = MissionStatus::Review;
    for _ in 0..200 {
        tick_once(&state).await;
        let m = state.mission(&mission.id).unwrap();
        status = m.status;
        if status == MissionStatus::Blocked || status == MissionStatus::Completed {
            break;
        }
    }
    // Low confidence (0.5 + 0.05 per rework, max 2 reworks) stays below the
    // 0.75 threshold, so the mission must end blocked.
    assert_eq!(status, MissionStatus::Blocked);
    let m = state.mission(&mission.id).unwrap();
    assert_eq!(m.rework_rounds, 2);
}

#[tokio::test]
async fn planning_advances_to_execution_within_a_few_ticks() {
    let state = State::new();
    let mission = create_mission(
        &state,
        "Plan the offsite".into(),
        "Coordinate the team offsite.".into(),
        Priority::Normal,
        None,
        Some("operations".to_string()),
        now(),
    );
    for _ in 0..10 {
        tick_once(&state).await;
    }
    let m = state.mission(&mission.id).unwrap();
    assert_ne!(m.status, MissionStatus::Planning);
}
