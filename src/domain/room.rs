use serde::{Deserialize, Serialize};

/// One department of the headquarters.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Room {
    pub id: String,
    pub name: String,
    pub color: String,
    pub description: String,
    /// Centre of the room on the office floor (metres).
    pub x: f32,
    pub z: f32,
    /// Room footprint (metres).
    pub width: f32,
    pub depth: f32,
}
