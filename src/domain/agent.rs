use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AgentStatus {
    Idle,
    Planning,
    Working,
    Reviewing,
    Blocked,
    Completed,
}

impl AgentStatus {
    pub fn as_str(&self) -> &'static str {
        match self {
            AgentStatus::Idle => "idle",
            AgentStatus::Planning => "planning",
            AgentStatus::Working => "working",
            AgentStatus::Reviewing => "reviewing",
            AgentStatus::Blocked => "blocked",
            AgentStatus::Completed => "completed",
        }
    }
}

/// One AI agent working in the headquarters.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Agent {
    pub id: String,
    pub name: String,
    pub role: String,
    pub room_id: String,
    pub status: AgentStatus,
    pub current_task: Option<String>,
    pub progress: u8,
    pub quality: f32,
    pub confidence: f32,
    /// Hex colour of the agent's figure / avatar.
    pub color: String,
    /// Name of the inline SVG icon used in the UI.
    pub icon: String,
    /// Current position on the office floor (metres).
    pub x: f32,
    pub z: f32,
    /// Home desk position.
    pub home_x: f32,
    pub home_z: f32,
}
