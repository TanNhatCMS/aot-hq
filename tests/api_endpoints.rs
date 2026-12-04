use laravel::testing::prelude::*;

#[laravel::test]
async fn seed_has_seven_rooms_and_eighteen_agents(app: Application) {
    app.get("/api/office")
        .await
        .assert_ok()
        .assert_json_path_where("data.rooms", |rooms: serde_json::Value| {
            rooms.as_array().map(|a| a.len() == 7).unwrap_or(false)
        })
        .assert_json_path("data.agents_total", 18);
}

#[laravel::test]
async fn agents_list_and_detail(app: Application) {
    app.get("/api/agents")
        .await
        .assert_ok()
        .assert_json_path_where("data", |agents: serde_json::Value| {
            agents.as_array().map(|a| a.len() == 18).unwrap_or(false)
        });
    app.get("/api/agents/atlas")
        .await
        .assert_ok()
        .assert_json_path("data.name", "Atlas");
    app.get("/api/agents/nope").await.assert_not_found();
}

#[laravel::test]
async fn health_reports_engine_metrics(app: Application) {
    app.get("/api/health")
        .await
        .assert_ok()
        .assert_json_path("data.status", "ok")
        .assert_json_path("data.agents_total", 18);
}

#[laravel::test]
async fn up_returns_200(app: Application) {
    app.get("/up").await.assert_ok();
}

#[laravel::test]
async fn office_page_renders(app: Application) {
    app.get("/").await.assert_ok().assert_see("AoT");
}
