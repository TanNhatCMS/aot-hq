use laravel::prelude::*;
use laravel::view::View;
use serde_json::json;

use crate::store::State;

/// `GET /` — the headquarters page (MiniJinja template `aot::index`).
pub async fn index_page() -> View {
    view(
        "aot::index",
        data! {
            app_name => "AoT — Agent of Things",
            tagline => "One goal. An entire AI workforce."
        },
    )
}

/// `GET /favicon.ico` — browsers request this automatically; redirect to the
/// embedded SVG favicon instead of answering 404 (D4: one console error
/// on every page load).
pub async fn favicon() -> Redirect {
    Redirect::to("/vendor/favicon/favicon.svg")
}

/// `GET /api/health` — engine + simulation metrics.
pub async fn health(state: Inject<State>) -> Json<serde_json::Value> {
    Json(json!({
        "data": {
            "status": "ok",
            "version": env!("CARGO_PKG_VERSION"),
            "uptime_s": state.uptime_secs(),
            "tick": state.tick_count(),
            "agents_total": state.snapshot_agents().len(),
            "agents_active": state.active_agents(),
            "missions_running": state.running_missions(),
            "missions_completed": state.completed_missions(),
            "avg_quality": (state.average_quality() * 100.0).round() / 100.0,
        }
    }))
}

/// `GET /api/office` — rooms plus office-wide totals.
pub async fn office(state: Inject<State>) -> Json<serde_json::Value> {
    let rooms = state.snapshot_rooms();
    let agents = state.snapshot_agents();
    let counts: Vec<serde_json::Value> = rooms
        .iter()
        .map(|room| {
            let in_room = agents.iter().filter(|a| a.room_id == room.id).count();
            json!({
                "id": room.id,
                "name": room.name,
                "color": room.color,
                "description": room.description,
                "x": room.x,
                "z": room.z,
                "width": room.width,
                "depth": room.depth,
                "agents": in_room,
            })
        })
        .collect();
    Json(json!({
        "data": {
            "rooms": counts,
            "agents_total": agents.len(),
            "agents_active": state.active_agents(),
            "missions_running": state.running_missions(),
            "missions_completed": state.completed_missions(),
            "avg_quality": (state.average_quality() * 100.0).round() / 100.0,
        }
    }))
}
