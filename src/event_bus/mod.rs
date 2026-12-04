use serde::{Deserialize, Serialize};

use crate::domain::{ActivityEvent, Agent, Mission};

/// Events published on the in-process bus and forwarded to SSE clients.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum BusEvent {
    AgentUpdated {
        agent: Agent,
    },
    MissionUpdated {
        mission: Mission,
    },
    Feed {
        event: ActivityEvent,
    },
    System {
        message: String,
    },
    Snapshot {
        agents: Vec<Agent>,
        missions: Vec<Mission>,
        feed: Vec<ActivityEvent>,
    },
}
