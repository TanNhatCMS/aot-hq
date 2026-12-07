<p align="center">
  <img src=".github/assets/aot-logo.png" width="128" alt="AoT logo">
</p>

# AoT — Agent of Things

**Autonomous Agent Headquarters.** One goal. An entire AI workforce.

A live, interactive simulation of an AI headquarters: seven departments in a
3D office, 18 autonomous agents planning, building and verifying work, a
real-time activity feed, and mission assignment with rule-based orchestration
and a QA review loop. Give the goal — AoT plans, coordinates and verifies.

> Demo product. All agents, missions and activity are simulated in memory.
> No real AI service is called; the "workforce" is a deterministic simulator
> with rule-based routing. No business claims, customers or real metrics are
> stated anywhere in the app.

## Run it

```sh
cp .env.example .env   # optional; defaults already work
cargo run              # dev — http://127.0.0.1:8000
```

Production single binary:

```sh
cargo build --release
./target/release/aot-hq
```

The binary embeds the MiniJinja views (`resources/views`, namespace `aot`)
and the static assets (`public/css`, `public/js`, `public/vendor/three`) via
`laravel::embed!` + `Routing::assets(...)`, so it runs standalone — no source
tree needs to sit beside it. (`cargo run` from the repo directory works the
same way; in debug builds the embed reads from disk.)

There is no `laravel` CLI on this machine; every framework command runs
through Cargo (`cargo run -- <command>`, e.g. `cargo run -- route:list`).

## What is inside

- **3D office** (`public/js/scene.js`, Three.js 0.178.0 vendored in
  `public/vendor/three/` — no CDN; note 0.178 splits the build, so
  `three.module.min.js` needs its sibling `three.core.min.js` next to it,
  plus `examples/jsm/controls/OrbitControls.js`): 7 departments, desks with glowing
  screens, room signs, 18 agent figures that glide between waypoints and show
  a pulsing status ring. Orbit / pan / zoom, click a room to focus, click an
  agent for the detail drawer, Day / Sunset / Night lighting. DPR capped,
  shadows off on low-power devices, the loop pauses when the tab is hidden,
  `prefers-reduced-motion` disables pulses and tweens. A 2D tactical map
  (`fallback2d.js`) takes over when WebGL is unavailable.
- **HUD**: agents active, missions running/completed, average quality, engine
  tick, latency, live activity feed.
- **Missions**: "Assign mission" opens a modal (title, goal, priority,
  deadline, department or Auto Orchestrate). `POST /api/missions` validates
  with `#[laravel::input]` + `#[validate(...)]`, the rule-based orchestrator
  picks a lead + specialists, the camera flies to the receiving department,
  and the mission runs `planning → execution → review → completed` — with a
  QA rework loop (confidence < 0.75 → back to execution, max 2 rounds, then
  `blocked`).
- **Realtime**: real server-sent events from `GET /api/events`, fed by a
  `tokio::sync::broadcast` bus (capacity 256). The client reconnects with
  exponential backoff and shows the connection state; nothing is faked on the
  client.

## API

| Endpoint | Description |
|---|---|
| `GET /up` | Built-in readiness health route |
| `GET /api/health` | Engine + simulation metrics |
| `GET /api/office` | Departments and office totals |
| `GET /api/agents` | All agents (`?room=<id>` filters) |
| `GET /api/agents/{id}` | One agent (404 JSON when unknown) |
| `GET /api/missions` | Missions, newest first |
| `POST /api/missions` | Create + orchestrate a mission (201, 422 on invalid input) |
| `GET /api/events` | SSE stream (`snapshot`, `agent-updated`, `mission-updated`, `feed`, `system`) |
| `POST /api/demo/reset` | Reset the simulation to its seed state |

JSON is wrapped as `{ "data": … }`; errors are `{ "message": … }` (validation
failures return 422).

## Architecture (Laravel Rust 0.2.0 — upgraded from 0.1.5 on 2026-12-04; see `.bangiao/thay-doi.md`, section "NÂNG CẤP 0.1.5 → 0.2.0")

```
src/main.rs            entrypoint (mimalloc global allocator)
src/app.rs             Application::configure(): services, routing, views,
                       assets, .health("/up"), .booted() spawns the simulator
src/routes/web.rs      GET / -> MiniJinja view aot::index
src/routes/api.rs      the 8 /api/* routes
src/config/cors.rs     #[config::section] CORS, origins = APP_URL only
src/config/simulation.rs  SIM_TICK_MS / SIM_QA_THRESHOLD / SIM_MAX_REWORK
src/domain/            Agent, Room, Mission, ActivityEvent (+ enums)
src/store/             OfficeStore trait + InMemoryState
                       (std RwLock + broadcast::Sender; swap the trait impl
                       later for laravel::db / laravel::redis)
src/orchestrator/      rule-based routing: keyword -> room, idle lead,
                       specialists, Critical adds Atlas
src/simulator/         ONE tokio task (OnceLock guard), 1s tick, drives
                       mission transitions + QA loop + ambient agent movement
src/event_bus/         BusEvent enum (broadcast payload)
src/http/controllers/  office, agents, missions, events (SSE), demo
src/http/requests/     CreateMissionInput (#[laravel::input], #[validate(anyone)])
```

Notes on framework choices (all verified against the 0.2.0 source/docs):

- `Application::configure()` needs neither `.with_migrations()` nor
  `.with_auth()` — both are optional.
- There is no `.booted()`-style scheduler hook needed: `.booted(|app| …)`
  resolves the `State` singleton and spawns the simulator once.
- `Routing::assets()` works at app level (not only in packages): the three
  namespaces `three` / `css` / `js` are served under `/vendor/<ns>/`.
- Views are embedded under namespace `aot` (`views.namespace("aot",
  laravel::embed!("resources/views"))`) and rendered as `aot::index`.
- `#[laravel::query]` is required for `Query<T>` structs; `Valid<T>` must be
  the handler's last argument; `Inject<State>` derefs to the service, but
  trait methods (`OfficeStore`) need the trait in scope.
- State uses `std::sync::RwLock`, not `tokio::sync::RwLock`: `blocking_read()`
  panics inside the async runtime, while a std lock held only for short
  snapshots is safe.

## Configuration

See `.env.example`. Two variables are **required** — getting them wrong
breaks the whole app, not just one feature (verified live, see D5):

- `APP_URL` must match the Host clients actually use. Missing, or still
  `http://127.0.0.1:8000` while the app sits behind a public domain, →
  **HTTP 400 on every route except `/up`** (the framework validates the
  request Host against it). This check only applies when
  `APP_ENV=production`; in `local`/`testing` the framework does not check
  the Host, so a foreign Host returns 200 locally — that is expected, not
  a broken check. Deploy value: the public URL, e.g.
  `https://example.com`.
- `APP_KEY` must be present and complete for web pages to render.
  Generate one with `cargo run -- key:generate` and copy the **full**
  value, including the `base64:` prefix and any trailing `=` padding — a
  missing or truncated key → **HTTP 500 on `/`**.

CORS allows only `APP_URL` (default `http://127.0.0.1:8000`). No secrets are
hardcoded.

## Deploy

```sh
docker build -t aot-hq \
  --build-arg APP_URL=https://example.com \
  --build-arg APP_KEY='base64:...' .
docker run -p 8000:8000 --env-file .env aot-hq
# or: docker compose up --build
```

Prefer passing `APP_URL`/`APP_KEY` at **run time** (`docker run -e` or the
compose `environment:` block) over build args — a key baked into the image
travels with it. Compose fails fast with a clear message if either variable
is missing from `.env`. Never hardcode a real `APP_KEY` in the Dockerfile
or in git; see the comments in `Dockerfile` and `.env.example` for the exact
failure modes (400 everywhere except `/up` without a matching `APP_URL`,
500 on `/` without a full `APP_KEY`).

Healthcheck hits `/up`. A reverse-proxy example for `example.com`
(Nginx + Caddy, with `proxy_buffering off` for `/api/events`) lives in
`config/nginx-caddy.example` — example only; DNS and proxying are the
operator's job, and no deploy is claimed without a real HTTP check. Laravel
Cloud recognises the `Cargo.toml` (`laravel-rust`) and `/up` automatically.

## Tests

```sh
cargo test    # 17 tests: API endpoints, mission creation/validation,
              # orchestration rules, state transitions + QA loop
cargo fmt --check
cargo clippy --all-targets -- -D warnings
```

## Limitations (honest)

- In-memory demo: restart wipes missions and history; there is no database.
- The simulator is rule-based, not AI — agent "work" is simulated progress.
- SSE is one server process; there is no multi-instance fan-out.
- 3D is primitive geometry by design; no external models or textures.
- `cargo build --release` takes several minutes on first build (large
  dependency tree); subsequent builds are incremental.
