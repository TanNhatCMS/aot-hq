use laravel::prelude::*;
use serde_json::json;

use crate::store::{OfficeStore, State};

/// `POST /api/demo/reset` — reseed the simulation to its default state.
pub async fn reset(state: Inject<State>) -> Json<serde_json::Value> {
    state.reset();
    Json(json!({ "data": { "reset": true } }))
}
