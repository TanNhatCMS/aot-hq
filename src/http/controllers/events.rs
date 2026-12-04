use laravel::http::sse::{Event, EventStream};
use laravel::prelude::*;
use serde_json::json;
use tokio::sync::broadcast::error::RecvError;

use crate::event_bus::BusEvent;
use crate::store::State;

/// `GET /api/events` — real server-sent events from the broadcast bus.
/// Sends a snapshot first, then forwards every bus event until the client
/// disconnects (`sender.send` fails and `?` ends the stream cleanly).
pub async fn stream(state: Inject<State>) -> EventStream {
    let mut rx = state.subscribe();
    let (agents, missions, feed) = state.snapshot_all();
    EventStream::channel(async move |sender| {
        sender
            .send(Event::new(
                "snapshot",
                Json(json!({ "agents": agents, "missions": missions, "feed": feed })),
            ))
            .await?;
        loop {
            match rx.recv().await {
                Ok(BusEvent::AgentUpdated { agent }) => {
                    sender
                        .send(Event::new("agent-updated", Json(json!({ "agent": agent }))))
                        .await?;
                }
                Ok(BusEvent::MissionUpdated { mission }) => {
                    sender
                        .send(Event::new(
                            "mission-updated",
                            Json(json!({ "mission": mission })),
                        ))
                        .await?;
                }
                Ok(BusEvent::Feed { event }) => {
                    sender
                        .send(Event::new("feed", Json(json!({ "event": event }))))
                        .await?;
                }
                Ok(BusEvent::System { message }) => {
                    sender
                        .send(Event::new("system", Json(json!({ "message": message }))))
                        .await?;
                }
                Ok(BusEvent::Snapshot { .. }) => {}
                Err(RecvError::Lagged(_)) => continue,
                Err(RecvError::Closed) => break,
            }
        }
        Ok(())
    })
    .without_end_event()
}
