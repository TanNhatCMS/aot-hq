use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "PascalCase")]
pub enum Priority {
    Low,
    Normal,
    High,
    Critical,
}

impl Priority {
    pub fn from_name(s: &str) -> Option<Self> {
        match s {
            "Low" => Some(Priority::Low),
            "Normal" => Some(Priority::Normal),
            "High" => Some(Priority::High),
            "Critical" => Some(Priority::Critical),
            _ => None,
        }
    }

    pub fn as_str(&self) -> &'static str {
        match self {
            Priority::Low => "Low",
            Priority::Normal => "Normal",
            Priority::High => "High",
            Priority::Critical => "Critical",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum MissionStatus {
    Planning,
    Execution,
    Review,
    Completed,
    Blocked,
}

impl MissionStatus {
    pub fn as_str(&self) -> &'static str {
        match self {
            MissionStatus::Planning => "planning",
            MissionStatus::Execution => "execution",
            MissionStatus::Review => "review",
            MissionStatus::Completed => "completed",
            MissionStatus::Blocked => "blocked",
        }
    }
}

/// A goal handed to the headquarters; the orchestrator assigns a lead and specialists.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Mission {
    pub id: String,
    pub title: String,
    pub description: String,
    pub priority: Priority,
    pub deadline: Option<String>,
    pub room_id: String,
    pub status: MissionStatus,
    pub lead_agent_id: String,
    pub specialist_ids: Vec<String>,
    pub progress: u8,
    pub confidence: f32,
    pub rework_rounds: u8,
    /// Ticks spent in the current status (simulator advances this).
    pub ticks_in_state: u32,
    pub created_at: i64,
    pub updated_at: i64,
}
