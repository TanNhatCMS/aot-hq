//! Simulation tuning knobs (typed config module, read from env with defaults).
//!
//! NOTE: `#[config::section]` only registers the framework's own section types
//! (`Cors`, `Database`, ...), so a custom struct cannot be a section. These
//! parameters are therefore read from the environment here and exposed as a
//! plain struct; the simulator reads them once at boot.

/// Tick interval of the background simulator, in milliseconds.
pub fn tick_ms() -> u64 {
    std::env::var("SIM_TICK_MS")
        .ok()
        .and_then(|v| v.parse().ok())
        .filter(|v| (100..=10_000).contains(v))
        .unwrap_or(1000)
}

/// Confidence at or above which a QA review passes.
pub fn qa_threshold() -> f32 {
    std::env::var("SIM_QA_THRESHOLD")
        .ok()
        .and_then(|v| v.parse().ok())
        .filter(|v| (0.0..=1.0).contains(v))
        .unwrap_or(0.75)
}

/// Maximum rework rounds before a mission is marked `blocked`.
pub fn max_rework() -> u8 {
    std::env::var("SIM_MAX_REWORK")
        .ok()
        .and_then(|v| v.parse().ok())
        .filter(|v| (0..=5).contains(v))
        .unwrap_or(2)
}
