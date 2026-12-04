use laravel::config::cors::{Allowed, Cors};
use laravel::config::{self, Env};
use laravel::time::ToSpan;

/// Same-origin app: the browser only talks to the origin that served it.
/// `APP_URL` is the single allowed origin (local default `http://127.0.0.1:8000`).
#[config::section]
fn cors(env: &Env) -> Cors {
    let origin = env
        .get("APP_URL")
        .unwrap_or_else(|| "http://127.0.0.1:8000".to_owned());
    Cors {
        paths: vec!["api/*".to_owned()],
        methods: Allowed::Any,
        origins: Allowed::only([origin]),
        origin_patterns: Vec::new(),
        headers: Allowed::Any,
        exposed_headers: Vec::new(),
        max_age: Some(0.seconds().into()),
        credentials: false,
    }
}
