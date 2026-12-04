use laravel::testing::prelude::*;

#[laravel::test]
async fn valid_mission_is_created_and_orchestrated(app: Application) {
    let response = app
        .post("/api/missions")
        .json(json!({
            "title": "Research the new market segment",
            "description": "Map competitors and openings.",
            "priority": "High",
            "room_id": "research",
        }))
        .await;
    response
        .assert_created()
        .assert_json_path("data.status", "planning")
        .assert_json_path("data.room_id", "research")
        .assert_json_path("data.lead_agent_id", "nova");
}

#[laravel::test]
async fn auto_orchestration_picks_room_from_keywords(app: Application) {
    app.post("/api/missions")
        .json(json!({
            "title": "Fix the checkout bug and verify the flow",
            "description": "QA the payment flow end to end.",
            "priority": "Normal",
        }))
        .await
        .assert_created()
        .assert_json_path("data.room_id", "qa");
}

#[laravel::test]
async fn invalid_mission_is_rejected(app: Application) {
    // Missing title.
    app.post("/api/missions")
        .json(json!({
            "description": "No title here.",
            "priority": "Normal",
        }))
        .await
        .assert_unprocessable();
    // Bad priority.
    app.post("/api/missions")
        .json(json!({
            "title": "Something",
            "description": "Bad priority.",
            "priority": "Urgent",
        }))
        .await
        .assert_unprocessable();
    // Unknown room.
    app.post("/api/missions")
        .json(json!({
            "title": "Something",
            "description": "Bad room.",
            "priority": "Normal",
            "room_id": "moon-base",
        }))
        .await
        .assert_unprocessable();
    // Bad deadline shape.
    app.post("/api/missions")
        .json(json!({
            "title": "Something",
            "description": "Bad deadline.",
            "priority": "Normal",
            "deadline": "tomorrow",
        }))
        .await
        .assert_unprocessable();
}

#[laravel::test]
async fn demo_reset_restores_seed_state(app: Application) {
    app.post("/api/missions")
        .json(json!({
            "title": "Extra mission",
            "description": "Will be wiped by reset.",
            "priority": "Low",
        }))
        .await
        .assert_created();
    app.post("/api/demo/reset").await.assert_ok();
    app.get("/api/missions")
        .await
        .assert_ok()
        .assert_json_path_where("data", |missions: serde_json::Value| {
            missions.as_array().map(|a| a.len() == 2).unwrap_or(false)
        });
}
