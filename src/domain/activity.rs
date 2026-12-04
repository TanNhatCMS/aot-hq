use serde::{Deserialize, Serialize};

/// One line in the live activity feed.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ActivityEvent {
    pub id: String,
    pub kind: String,
    pub message: String,
    pub agent_id: Option<String>,
    pub mission_id: Option<String>,
    pub at: i64,
}
