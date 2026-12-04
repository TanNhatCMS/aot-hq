use laravel::prelude::*;

pub fn routes(route: &mut Router) {
    route.get("/", crate::http::controllers::office::index_page);
    route.get("/favicon.ico", crate::http::controllers::office::favicon);
    route.fallback(async || laravel::abort(404));
}
