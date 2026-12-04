use laravel::prelude::*;

use crate::http::controllers::{agents, demo, events, missions, office};

pub fn routes(route: &mut Router) {
    route.get("/health", office::health);
    route.get("/office", office::office);
    route.get("/agents", agents::index);
    route.get("/agents/{id}", agents::show);
    route.get("/missions", missions::index);
    route.post("/missions", missions::store);
    route.get("/events", events::stream);
    route.post("/demo/reset", demo::reset);
}
