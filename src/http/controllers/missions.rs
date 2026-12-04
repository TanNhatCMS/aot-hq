use laravel::prelude::*;
use serde_json::json;

use crate::domain::Priority;
use crate::http::requests::create_mission::CreateMissionInput;
use crate::store::State;

/// `GET /api/missions` — newest first.
pub async fn index(state: Inject<State>) -> Json<serde_json::Value> {
    Json(json!({ "data": state.snapshot_missions() }))
}

/// `POST /api/missions` — validate, orchestrate, create.
pub async fn store(
    state: Inject<State>,
    Valid(input): Valid<CreateMissionInput>,
) -> laravel::Result<(StatusCode, Json<serde_json::Value>)> {
    if !input.deadline_is_valid() {
        return Ok((
            StatusCode::UNPROCESSABLE_ENTITY,
            Json(json!({
                "message": "The deadline is not a valid date.",
                "errors": { "deadline": ["The deadline is not a valid date."] }
            })),
        ));
    }
    let room = input.room();
    if let Some(room_id) = room.as_deref()
        && !state.snapshot_rooms().iter().any(|r| r.id == room_id)
    {
        return Ok((
            StatusCode::UNPROCESSABLE_ENTITY,
            Json(json!({
                "message": "The selected room is invalid.",
                "errors": { "room_id": ["The selected room is invalid."] }
            })),
        ));
    }
    let priority = Priority::from_name(&input.priority).unwrap_or(Priority::Normal);
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0);
    let mission = crate::orchestrator::create_mission(
        &state,
        input.title,
        input.description,
        priority,
        input.deadline,
        room,
        now,
    );
    Ok((StatusCode::CREATED, Json(json!({ "data": mission }))))
}
