use laravel::Application;
use laravel::foundation::ApplicationBuilder;

use crate::routes;
use crate::store::State;

pub fn configure() -> ApplicationBuilder {
    Application::configure()
        .with_services(|app| {
            app.singleton(|_| async { Ok(State::new()) });
        })
        .with_routing(|routing, _| {
            routing
                .web(routes::web::routes)
                .api(routes::api::routes)
                .health("/up")
                // Static assets embedded in the binary, served under /vendor/<ns>/.
                .assets("three", laravel::embed!("public/vendor/three"))
                .assets("fonts", laravel::embed!("public/vendor/fonts"))
                // Kenney Furniture Kit (CC0) GLBs, loaded by the 3D office.
                .assets("models", laravel::embed!("public/vendor/models"))
                .assets("css", laravel::embed!("public/css"))
                .assets("js", laravel::embed!("public/js"))
                .assets("favicon", laravel::embed!("public/favicon"));
        })
        .with_views(|views, _| {
            // The app's own views, embedded in the binary under namespace `aot`
            // (rendered as `aot::index`). In debug builds the embed reads from disk.
            views.namespace("aot", laravel::embed!("resources/views"));
        })
        .booted(|app| async move {
            let state = app.resolve::<State>().await?;
            crate::simulator::spawn((*state).clone());
            Ok(())
        })
}

pub fn create() -> Application {
    configure().create()
}
