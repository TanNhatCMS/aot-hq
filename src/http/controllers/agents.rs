use laravel::prelude::*;
use serde_json::json;

use crate::store::State;

#[laravel::query]
pub struct AgentFilter {
    pub room: Option<String>,
}

/// `GET /api/agents` — every agent, optionally filtered by `?room=<id>`.
pub async fn index(
    state: Inject<State>,
    Query(filter): Query<AgentFilter>,
) -> Json<serde_json::Value> {
    let mut agents = state.snapshot_agents();
    if let Some(room) = filter.room.as_deref() {
        agents.retain(|a| a.room_id == room);
    }
    Json(json!({ "data": agents }))
}

/// `GET /api/agents/{id}` — one agent, or a 404 JSON error.
pub async fn show(
    state: Inject<State>,
    Params(id): Params<String>,
) -> laravel::Result<Json<serde_json::Value>> {
    let agent = state.snapshot_agent(&id).or_abort(404)?;
    Ok(Json(json!({ "data": agent })))
}
