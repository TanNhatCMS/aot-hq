# KẾ HOẠCH — AoT: AGENT OF THINGS (Autonomous Agent Headquarters)

> Planner — chặng 1/4, dây chuyền 4 chặng (user chốt 2026-11-27).
> Dự án: web app mô phỏng trụ sở vận hành AI, Laravel Rust, single binary `aot-hq`.
> Thư mục: `~/workspace/projects/aot-hq/` — **chưa có code, chưa commit/push**.
> Ngôn ngữ bàn giao: tiếng Việt. Nội dung marketing trong app: tiếng Anh theo yêu cầu user
> ("One goal. An entire AI workforce." …), UI chính tiếng Anh, tài liệu tiếng Việt.

---

## CÂU HỎI CÒN BỎ NGỎ

| # | Câu hỏi | Coder tự quyết? | Ghi chú |
|---|---------|-----------------|---------|
| Q1 | **Three.js lấy từ đâu, pin version nào?** | ✅ TỰ QUYẾT, theo thứ tự ưu tiên: (1) `npm pack three@0.178.0` (registry đã kiểm chứng reachable, latest là `0.187.0`; Remotion trong máy pin `0.178.0` — lấy `0.178.0` làm mốc ổn định); (2) nếu npm chết thì copy từ `node_modules` của dự án nào có three (đã quét: **không có** bản three nào cài sẵn trên máy — `find` không thấy `three.module.min.js`); (3) nếu cả hai chết thì **DỪNG, hỏi user** — không được tự viết WebGL renderer thay Three.js, không dùng CDN | OrbitControls lấy từ `examples/jsm/controls/OrbitControls.js` trong cùng gói npm; dùng import map trỏ vào `/vendor/three/` |
| Q2 | **Port mặc định?** | ✅ TỰ QUYẾT: `8000` (mặc định framework, `127.0.0.1:8000`; `SERVER_PORT`/`SERVER_HOST` qua `.env`) | Prod bind `0.0.0.0` qua `SERVER_HOST=0.0.0.0` |
| Q3 | **Có cài `laravel` CLI không?** | ✅ TỰ QUYẾT: **KHÔNG cài**. VM không có `~/.laravel/bin`, `laravel` không nằm trong PATH. Dùng `cargo run` / `cargo run --release` cho mọi lệnh; lệnh app (`route:list`…) chạy bằng `cargo run -- <command>` theo AGENTS.md của demo | Nếu user sau này muốn `laravel dev`, đó là việc riêng, không chặn Coder |
| Q4 | **MiniJinja hay static embed cho trang chính?** | ✅ TỰ QUYẾT theo plan §4: **MiniJinja** (`route.view("/", "index")` → `resources/views/index.html`) cho trang chính; **static asset nhúng binary** cho `public/` qua `laravel::embed!` + `app.routing().assets(...)` (xem Rủi ro R1) | Không dùng Inertia/React/Vite — điểm lệch khỏi scaffold, xem §7 |
| Q5 | **10 agent bổ sung (tên/vai trò/phòng) là gì?** | ✅ TỰ QUYẾT: đặt tên + vai trò hợp lý, rải đều 7 phòng (đề xuất ở §3.2), giữ đúng 8 agent chốt + ≥10 agent thêm | Không bịa khách hàng/số liệu kinh doanh thật — chỉ tên + vai trò nội bộ giả lập |
| Q6 | **Tick mô phỏng bao lâu? Ngưỡng QA loop?** | ✅ TỰ QUYẾT: tick simulator 1s; mission `planning 3–5s → execution (tiến độ +% mỗi tick) → review → completed`; QA loop khi `confidence < 0.75` thì quay lại `execution` tối đa 2 vòng rồi `blocked` (xem §5) | Số liệu chỉ là tham số trong `config/simulation.rs`, dễ chỉnh |
| Q7 | **Deploy lên domain public ngay trong chặng Coder?** | ⛔ **PHẢI DỪNG HỎI USER** — Coder chỉ chuẩn bị `Dockerfile`, `docker-compose.yml`, reverse-proxy example; **không tự chỉnh DNS, không tuyên bố deploy thành công** khi chưa kiểm tra HTTP thực tế (theo đúng yêu cầu user) | Deploy thật là việc riêng sau khi user chốt host |
| Q8 | **`APP_KEY` lấy ở đâu?** | ✅ TỰ QUYẾT: sinh bằng `cargo run -- key:generate` (hoặc `openssl rand -base64 32` nếu lệnh đó chưa kiểm chứng) ghi vào `.env`, **không commit `.env`**; `.env.example` để trống | Kiểm chứng lệnh `key:generate` có tồn tại bằng `cargo run -- list` trước |
| Q9 | **Có dùng DB (Postgres/SQLite) không?** | ✅ TỰ QUYẾT: **KHÔNG dùng DB**. Dữ liệu demo hoàn toàn in-memory (`Arc<RwLock<…>>`); **không bật feature `database-*`** trong `Cargo.toml` để khỏi cần Postgres/migrations | Repository trait thiết kế sẵn để sau này gắn `laravel::db` (xem §3.4) |
| Q10 | **Tên binary/package?** | ✅ TỰ QUYẾT: package `aot-hq`, binary `aot-hq`; **`[lib] name = "app"` bắt buộc giữ** (import `app::…`), theo quy ước framework | Đổi tên package thì sửa `[package] name` + tên binary output, không đổi lib name |

---

## 1. KẾT QUẢ KHẢO SÁT MÔI TRƯỜNG (đã kiểm chứng 2026-12-03 ~23:45)

| Hạng mục | Kết quả |
|---|---|
| Rust | `rustc 1.99.0`, `cargo 1.99.0` — **đạt yêu cầu** Laravel Rust (cần ≥ 1.99) |
| `laravel` CLI | **KHÔNG có** trên VM (`which laravel` → không thấy; `~/.laravel/bin` không tồn tại). Dùng `cargo run` thay thế |
| `laravel-rust` khả thi | **0.1.5** — đã có trong cargo registry cache (`~/.cargo/registry/cache/*/laravel-rust-0.1.5.crate` + src giải nén). LaraNAS đang dùng 0.1.5; demo dùng 0.1.4 (lock). **Chốt: `laravel-rust = "0.1.5"`, không bật feature DB** |
| Node/npm | Có (qua `devtools/env.sh`); **npm registry reachable** — `npm view three version` → `0.187.0`. Dùng npm chỉ để **tải Three.js về vendor**, không dùng Node/Vite build pipeline |
| Three.js local | **Không có sẵn**: quét `find` toàn `~/workspace` không thấy `three.module.min.js` nào; Remotion chỉ pin `three 0.178.0` trong `package.json`, không cài `node_modules/three` |
| Mẫu chuẩn | `~/workspace/projects/laravel-rust-demo/` (AGENTS.md, `src/app.rs`, `src/main.rs`, `src/routes/`, `.agents/skills/`, `src/config/cors.rs`) |
| Docs chính thức | `https://laravel.com/rust/docs/` (trang Installation đã đọc 03/12) + bản crawl local `~/workspace/projects/laravel-docs-rust/docs/` (67 trang, crawl 2026-12-02) — **mọi API dưới đây đều tra từ 2 nguồn này, không đoán từ Laravel PHP hay Axum thuần** |

### 1.1. Điểm chốt từ docs chính thức (laravel.com/rust/docs — Installation)

- Laravel Rust **đang beta**; API trước 1.0 có thể breaking — vì vậy **pin `0.1.5` trong `Cargo.toml` + commit `Cargo.lock`**.
- Yêu cầu: **Rust ≥ 1.99, Node.js + Git bắt buộc** (Node chỉ cần cho frontend tooling của scaffold mặc định; AoT dùng Node duy nhất để tải Three.js).
- CLI cài bằng `curl -fsSL https://laravel.com/install.sh | sh` → đặt ở `~/.laravel/bin`; `laravel new --rust` tạo app; **`laravel dev` chạy app + queue worker + Vite cùng lúc**; production: `npm run build` rồi `cargo run --release`.
- **Lib luôn tên `app`** (import `app::…`), bất kể tên package.
- Mặc định **Postgres**; đổi SQLite: feature `database-sqlite` + `DB_CONNECTION=sqlite`, `DATABASE_URL=sqlite://...?mode=rwc`. **AoT không dùng DB nên bỏ qua.**
- Health `/up` đăng ký trong `src/app.rs` qua `.health("/up")` trong `.with_routing(|routing, _| routing.web(...).api(...).health("/up"))` — **đã kiểm chứng đúng y hệt trong demo `src/app.rs`**.
- Các guide cần tham khảo tiếp (link từ trang Installation): **Routing, Validation, Database, Models, Testing, Configuration, Directory structure** (+ Development, Request lifecycle). Bản crawl local đã có đủ các file này.

### 1.2. API framework ĐÃ KIỂM CHỨNG (trích docs + demo, Coder đọc lại đúng file trước khi dùng)

| API | Nguồn kiểm chứng | Dùng cho AoT |
|---|---|---|
| `Application::configure().with_routing(\|r, _\| r.web(...).api(...).health("/up"))` | demo `src/app.rs` + Installation L216–226 | `src/app.rs` |
| `route.get/post`, path param `"/users/{user}"`, `route.view("/about", "about")` | `docs/routing.md` L48–86, L243 | `src/routes/web.rs`, `api.rs` |
| API routes tự prefix `/api`; đổi prefix bằng `.api_prefix("/api/v1")` | `docs/routing.md` L110–116 | Giữ mặc định `/api` (user yêu cầu `/api/…`) |
| `#[laravel::input]` + `#[validate(anyone)]` bắt buộc; `Valid<T>` là arg cuối; rule dạng `required`, `max_length(255)`, `min_value(1)`; **không dùng Axum `Json<T>`/`Form<T>`** | skill `validation-and-input/SKILL.md` + `docs/validation.md` | `POST /api/missions` |
| MiniJinja views: `resources/views/*.html`, `view("index", data)` / `route.view("/", "index")`; debug reload từ disk, prod compile-cache | `docs/views.md` L27–73, L376 | Trang chính |
| `laravel::embed!` + `app.routing().assets("ns", embed)` → serve dưới `/vendor/<ns>/<path>` | `docs/packages.md` L455–466, L481 | Nhúng `public/` vào binary (xem R1) |
| SSE: `laravel::http::sse::EventStream::channel(async move \|sender\| …)`; `sender.send(Event::new("name", Json(json!…)))`; `EventStream::new(stream)` cho stream có sẵn | `docs/responses.md` § "Event streams" L~860–940 | `GET /api/events` |
| Container: `with_services` + `app.singleton(async \|app\| …)`; handler nhận `Inject<T>`; trait contract qua `singleton_as` + `Inject<dyn Trait>` | `docs/container.md` L25–35, L100–135, L348–368 | Chia sẻ `InMemoryState` + repository trait |
| CORS: `src/config/cors.rs`, `#[config::section] fn cors() -> Cors { paths: vec!["api/*"], … }` | demo `src/config/cors.rs` | Siết lại (xem §6.3) |
| Test: `#[laravel::test]`, `app.get("/").await.assert_ok()`, `laravel::testing::prelude::*` | `docs/testing.md` L55–84 | `tests/` |
| Deploy: binary đơn **nhưng mặc định vẫn đọc `public/`, `resources/views/`, `storage/` bên cạnh binary**; listen mặc định `127.0.0.1:8000`, `SERVER_HOST`/`SERVER_PORT` qua env | `docs/deployment.md` L26–48, L84–90 | Lý do cần R1 (embed) + Dockerfile multi-stage |
| `src/config/` là function `#[config::section]` nhận env, trả về section | `docs/configuration.md` L89–119 | `config/simulation.rs`, `config/cors.rs` |

### 1.3. API CHƯA CHẮC — Coder phải xác minh trước khi dùng (không đoán)

| API / hành vi | Vì sao chưa chắc | Cách xác minh |
|---|---|---|
| `app.routing().assets(...)` dùng được ở **app-level** (không qua package/service provider) hay chỉ trong package | Docs chỉ demo trong package (`packages.md`); chưa thấy app-level | Đọc `packages.md` § Assets + `structure.md`; thử route `assets` trong `app.rs`, nếu không được thì fallback: serve `public/` bằng route handler đọc từ `rust-embed`/`include_dir!` trực tiếp |
| Cách **khởi động background simulator loop khi app boot** (không có scheduler/queue) | Chưa thấy hook "on boot" trong docs đã đọc; `scheduling.md` chỉ nói callback chạy trong `schedule:run` | Đọc `docs/lifecycle.md` + `docs/container.md` § `#[singleton]`; phương án dự phòng: spawn task trong singleton factory của `InMemoryState` (lazy-start, guard bằng `OnceLock`/`std::sync::Once`), hoặc `tokio::spawn` trong handler đầu tiên |
| `Application::configure()` có bắt buộc `.with_migrations(...)` / `.with_auth(...)` không khi không dùng DB/auth | Demo luôn gọi cả hai; chưa rõ có optional không | Thử `configure()` tối thiểu chỉ `with_routing` + `with_services`; biên dịch sẽ trả lời |
| `APP_KEY` có bắt buộc khi chỉ dùng API stateless + 1 web view không | Web group có session/cookie mã hoá | Chạy thử không có `APP_KEY` xem có panic không; nếu cần thì sinh key (Q8) |
| Route param kiểu `String` (`/agents/{id}`) bind trực tiếp được không | Docs chỉ demo model binding (`\|user: User\|`) | Đọc `docs/routing.md` § route parameters; thử `\|id: String\|`, fallback `Request` + parse thủ công |
| `EventStream` handler có nhận `Inject<State>` + giữ `broadcast::Receiver` trong closure được không | Docs demo closure tự poll model, chưa demo broadcast | Thử biên dịch; fallback: `EventStream::new()` với stream map từ `BroadcastStream` (`tokio-stream` + `BroadcastStream` — kiểm tra re-export trong `laravel::stream`) |

---

## 2. QUY MÔ THẬT (đo từ yêu cầu)

- **7 phòng ban**: Command Center, Research Lab, Engineering, Creative Studio, Growth & Marketing, Quality Assurance, Operations.
- **≥ 18 agent**: 8 chốt (Atlas, Nova, Forge, Pixel, Echo, Sentinel, Pulse, Relay) + ≥ 10 bổ sung (§3.2).
- **9 endpoint**: `GET /up`, `GET /api/health`, `GET /api/office`, `GET /api/agents`, `GET /api/agents/{id}`, `GET /api/missions`, `POST /api/missions`, `GET /api/events` (SSE), `POST /api/demo/reset`.
- **Frontend**: 1 template MiniJinja + CSS + Vanilla JS ES Modules (scene 3D, camera, SSE client, HUD, modal, 2D fallback) + Three.js vendor vào `public/vendor/three/`.
- **Backend**: in-memory store + broadcast bus + simulator loop + rule-based orchestrator. Không DB, không Redis, không queue.
- **Chất lượng**: `cargo fmt` + `cargo clippy --all-targets` sạch, `cargo test` xanh, `cargo build --release` ra `./target/release/aot-hq`, kiểm tra bằng browser thật (desktop + mobile + console sạch).

---

## 3. KIẾN TRÚC

### 3.1. Cấu trúc file (theo đúng khung user yêu cầu, điều chỉnh nhỏ có lý do)

```text
aot-hq/
├── Cargo.toml                  # laravel-rust 0.1.5 (KHÔNG feature database-*), tokio, serde,
│                               # serde_json, tracing, rust-embed (fallback nếu laravel::embed!
│                               # không đủ cho public/), tokio-stream (chỉ nếu cần BroadcastStream)
├── Cargo.lock                  # commit kèm
├── .env.example                # APP_NAME, APP_ENV, APP_URL, APP_KEY=, PORT/SERVER_PORT, SIM_* (xem §6)
├── .gitignore                  # target/, .env, node_modules/ (chỉ dùng để tải three rồi xoá)
├── Makefile                    # vendor-three, dev, test, build, run
├── README.md                   # kiến trúc, lệnh chạy, deploy, hạn chế (tiếng Việt + EN tóm tắt)
├── Dockerfile                  # multi-stage: rust:1.99-bookworm → binary aot-hq; HEALTHCHECK /up
├── docker-compose.yml          # service aot-hq + port 8000; KHÔNG cần service DB
├── config/                     # (thư mục gốc theo yêu cầu user; KHÔNG nhầm với src/config/)
│   └── nginx-caddy.example     # reverse proxy mẫu cho example.com, proxy_buffering off cho /api/events
├── src/
│   ├── main.rs                 # entrypoint: app::configure().run() (+ mimalloc như demo, optional)
│   ├── lib.rs                  # (cần cho [lib] name="app") khai báo mod tree
│   ├── app.rs                  # Application::configure(): with_routing (web+api+health /up),
│   │                           # with_services (singleton State + repository trait),
│   │                           # with_middleware tối thiểu, KHÔNG with_migrations/with_auth
│   ├── routes/
│   │   ├── web.rs              # GET / → route.view("/", "index"); fallback 404
│   │   └── api.rs              # 8 route /api/* (xem §3.5)
│   ├── http/
│   │   ├── controllers/        # office.rs, agents.rs, missions.rs, events.rs, demo.rs
│   │   │                       # (đặt dưới src/http/controllers/ theo yêu cầu user; handler lean,
│   │   │                       #  logic nặng đẩy xuống domain/orchestrator/simulator)
│   │   └── requests/
│   │       └── create_mission.rs  # #[laravel::input] CreateMissionInput + #[validate(anyone)]
│   ├── domain/                 # agent.rs, room.rs, mission.rs, activity.rs (model + enum + Serialize)
│   ├── store/
│   │   ├── mod.rs              # trait Repository (AgentRepo/MissionRepo gộp 1 trait StateStore)
│   │   └── memory.rs           # InMemoryState: Arc<RwLock<…>> + broadcast::Sender<Event>
│   ├── orchestrator/
│   │   └── mod.rs              # rule-based routing: chọn Lead + Specialist theo room/priority;
│   │                           # QA review loop (confidence < 0.75 → rework tối đa 2 vòng → blocked)
│   ├── simulator/
│   │   └── mod.rs              # tokio loop 1s: tick agent (progress, status), tick mission
│   │                           # (planning→execution→review→completed), sinh ActivityEvent
│   └── event_bus/
│       └── mod.rs              # type alias EventBus = broadcast::Sender<BusEvent>; capacity 256;
│                               # hàm publish() + subscribe()
├── config-rs/                  # (đặt tên này để khỏi nhầm config/ ở gốc — xem lưu ý dưới)
│   └── …                       # THỰC TẾ: theo framework, config code nằm ở src/config/*.rs
├── resources/
│   └── views/
│       ├── index.html          # MiniJinja template chính (HUD + canvas + modal + drawer + fallback)
│       └── layouts/            # (chỉ tách nếu index.html > ~600 dòng; mặc định 1 file)
├── public/
│   ├── vendor/three/           # three.module.min.js + OrbitControls.js (vendored, KHÔNG CDN)
│   ├── css/
│   │   └── app.css             # dark theme #070B14–#0F172A, glassmorphism, HUD, modal, drawer
│   └── js/
│       ├── main.js             # bootstrap: loading screen → init scene → SSE connect
│       ├── scene.js            # Three.js office: 7 phòng, bàn/ghế/màn hình/đèn/biển tên, agent mesh
│       ├── agents.js           # agent sprites, waypoint movement, pulse ring, status effects
│       ├── camera.js           # OrbitControls, focus room/agent, reset, Day/Sunset/Night lighting
│       ├── hud.js              # HUD counters, activity feed, mission modal submit
│       ├── sse.js              # EventSource + exponential backoff reconnect
│       └── fallback2d.js       # Tactical Map 2D khi WebGL không khả dụng
├── tests/
│   ├── mission_creation.rs     # POST /api/missions: valid → 201 + orchestration; invalid → 422
│   ├── orchestration.rs        # rule-based routing: đúng Lead/Specialist theo room/priority/Auto
│   ├── state_transition.rs     # planning→execution→review→completed; QA loop khi confidence thấp
│   └── api_endpoints.rs        # GET /up, /api/health, /api/office, /api/agents(+/{id}), /api/missions,
│                               # POST /api/demo/reset; SSE smoke (connect + nhận ≥1 event)
└── .bangiao/                   # ke-hoach.md (file này), thay-doi.md, ket-qua-test.md, danh-gia.md
```

> **Lưu ý cấu trúc:** user yêu cầu `config/` (typed config modules `app.rs, cors.rs, simulation.rs`)
> nhưng framework quy ước config code nằm ở **`src/config/*.rs`** (`#[config::section]`, xem demo
> `src/config/cors.rs` + `docs/configuration.md`). **Chốt: `src/config/cors.rs`,
> `src/config/simulation.rs` (+ `src/config/mod.rs`); thư mục gốc `config/` chỉ chứa file
> deploy mẫu (nginx/caddy), không chứa code config.** Coder ghi rõ điểm này trong README để khỏi nhầm.

### 3.2. Domain model

**Room (7 phòng)** — `id` (slug), `name`, `color` (hex nhận diện), `position` (x, z trên mặt bằng),
`size`, `description` (marketing, 1 câu). Màu gợi ý: Command `#3B82F6`, Research `#8B5CF6`,
Engineering `#06B6D4`, Creative `#EC4899`, Growth `#22C55E`, QA `#F59E0B`, Operations `#64748B`
(Coder tự chỉnh cho hài hoà với palette Navy/Cyan/Violet).

**Agent (≥18)** — `id`, `name`, `role`, `room_id`, `status` (`idle|planning|working|reviewing|blocked|completed`),
`current_task: Option<String>`, `progress: u8` (0–100), `quality: f32`, `confidence: f32`,
`color`, `icon` (tên SVG inline, không emoji), `position` (waypoint hiện tại), `home_desk`.

8 agent chốt:

| Agent | Vai trò | Phòng |
|---|---|---|
| Atlas | Chief Coordinator | Command Center |
| Nova | Research Lead | Research Lab |
| Forge | Engineering Lead | Engineering |
| Pixel | Creative Director | Creative Studio |
| Echo | Content Strategist | Creative Studio |
| Sentinel | QA Lead | Quality Assurance |
| Pulse | Growth Analyst | Growth & Marketing |
| Relay | Operations Manager | Operations |

10 agent bổ sung (Coder tự quyết tên/vai trò, đề xuất): Orbit (Systems Architect, Engineering),
Sage (Knowledge Analyst, Research Lab), Lumen (UX Designer, Creative Studio), Bolt (DevOps Engineer,
Engineering), Harper (Copywriter, Creative Studio), Metric (Data Analyst, Growth & Marketing),
Vigil (Security Reviewer, QA), Atlas-2? **không** — tránh trùng tên: đặt **Compass** (Logistics
Coordinator, Operations), **Beacon** (Community Lead, Growth & Marketing), **Quill** (Technical Writer,
Research Lab). Tổng 18, mỗi phòng 2–3 agent.

**Mission** — `id` (uuid/short-id), `title`, `description`, `priority` (`Low|Normal|High|Critical`),
`deadline: Option<String>` (nhận chuỗi ngày ISO, validate định dạng, không ép kiểu ngày phức tạp),
`room_id: Option<String>` (`Auto Orchestrate` = `None`), `status`
(`planning|execution|review|completed|blocked`), `lead_agent_id`, `specialist_ids: Vec<String>`,
`progress: u8`, `confidence: f32`, `created_at`, `updated_at`.

**ActivityEvent** — `id`, `kind` (`mission_created|agent_status|mission_progress|qa_flag|system`),
`message` (câu marketing tự nhiên, vd "Nova hoàn tất nghiên cứu thị trường."),
`agent_id: Option<String>`, `mission_id: Option<String>`, `at` (timestamp).

### 3.3. State & event bus

- `InMemoryState { rooms, agents: HashMap<String, Agent>, missions: HashMap<String, Mission>, feed: VecDeque<ActivityEvent> (giữ 100 mới nhất), bus: broadcast::Sender<BusEvent> }` — bọc trong `Arc<RwLock<…>>`? **Khuyến nghị:** struct `State` chứa `RwLock<Inner>` cho dữ liệu + `broadcast::Sender` riêng (Sender đã `Clone` + thread-safe, không cần lock). Đăng ký container bằng `singleton` → handler nhận `Inject<State>`.
- `broadcast` capacity **256**, `lagged` thì receiver bỏ event cũ (ghi log warn, không crash).
- **Không task leak:** simulator là **1 task duy nhất** spawn lúc boot (guard `OnceLock`); SSE handler mỗi kết nối subscribe 1 receiver, drop khi client ngắt (`sender.send` lỗi → `?` dừng closure theo đúng docs).

### 3.4. Repository trait (chuẩn bị cho DB sau này)

```rust
// src/store/mod.rs — trait, KHÔNG impl DB ở chặng này
pub trait OfficeStore: Send + Sync {
    fn rooms(&self) -> Vec<Room>;
    fn agents(&self) -> Vec<Agent>;
    fn agent(&self, id: &str) -> Option<Agent>;
    fn missions(&self) -> Vec<Mission>;
    fn create_mission(&self, m: Mission) -> Mission;
    fn update_agent(&self, a: Agent);
    fn update_mission(&self, m: Mission);
    fn push_event(&self, e: ActivityEvent);
    fn reset(&self);
}
```

Đăng ký `singleton_as` cho `dyn OfficeStore` trỏ tới `InMemoryState` (theo `docs/container.md`
§ trait contracts). Sau này đổi sang Postgres chỉ cần impl trait mới + đổi 1 dòng đăng ký.
**Lưu ý AGENTS.md của demo:** "không tạo repository trait nếu không có nhu cầu thật" — ở đây nhu cầu
là thật (user yêu cầu tường minh), nên làm, nhưng giữ trait **mỏng, 1 trait duy nhất**, không tách
nhiều trait con.

### 3.5. API endpoints (mapping route → controller)

| Endpoint | Route file | Handler | Ghi chú |
|---|---|---|---|
| `GET /up` | `app.rs` `.health("/up")` | built-in | Không tự viết |
| `GET /api/health` | `api.rs` | `controllers::office::health` | `{ status, uptime_s, agents_active, missions_running, tick_ms, version }` |
| `GET /api/office` | `api.rs` | `controllers::office::index` | rooms + counts + system quality |
| `GET /api/agents` | `api.rs` | `controllers::agents::index` | list, kèm `?room=` filter (optional, dùng `#[laravel::query]` nếu làm) |
| `GET /api/agents/{id}` | `api.rs` | `controllers::agents::show` | 404 JSON khi không thấy |
| `GET /api/missions` | `api.rs` | `controllers::missions::index` | list, mới nhất trước |
| `POST /api/missions` | `api.rs` | `controllers::missions::store` | `Valid<CreateMissionInput>`, 201 + mission đã orchestrate |
| `GET /api/events` | `api.rs` | `controllers::events::stream` | `EventStream::channel`, event `agent-updated` / `mission-updated` / `feed` |
| `POST /api/demo/reset` | `api.rs` | `controllers::demo::reset` | reset state về seed mặc định, broadcast `system` event |
| `GET /` | `web.rs` | `route.view("/", "index")` | MiniJinja; fallback 404 |

JSON response nhất quán: `{ "data": … }` cho success, `{ "error": { "message": … } }` cho lỗi —
kiểm tra xem framework có chuẩn envelope sẵn không (`docs/responses.md` § JSON), nếu có thì theo
framework, không tự chế envelope lệch.

### 3.6. Frontend (Vanilla JS + Three.js vendor, không CDN)

- **Import map** trong `index.html`: `{ "imports": { "three": "/vendor/three/three.module.min.js", "three/addons/": "/vendor/three/examples/jsm/" } }` — kiểm tra đúng tên file trong gói npm tải về (`build/three.module.min.js`, `examples/jsm/controls/OrbitControls.js`).
- **Scene**: mặt bằng 7 phòng trên 1 sàn, tường thấp (isometric feel), mỗi phòng: sàn màu riêng (nhạt),
  2–4 bàn + màn hình phát sáng (emissive), đèn điểm, biển tên phòng (canvas texture), cây/trang trí tối giản.
  Agent = capsule/low-poly figure (primitive: body + head + visor emissive) màu theo agent, ngồi/đứng tại bàn.
- **Animation**: waypoint lerp mượt theo lối đi chung (tốc độ ~1.2 m/s, không nhanh/hỗn loạn);
  trạng thái `working` → màn hình sáng + pulse ring nhẹ; `planning/reviewing` → hologram indicator trên đầu;
  `blocked` → ring đỏ nhấp chậm; chuyển trạng thái chỉ khi SSE báo (không tự bịa ở client).
- **Camera**: OrbitControls (damping), nút Reset, click phòng → tween focus, click agent → drawer chi tiết,
  hover → emissive highlight, 3 preset sáng Day/Sunset/Night (đổi `scene` lighting + fog + background).
- **Hiệu năng**: `renderer.setPixelRatio(min(devicePixelRatio, 2))`, giảm xuống 1 + tắt shadow trên mobile
  (`matchMedia('(pointer: coarse)')` hoặc `hardwareConcurrency <= 4`); `document.hidden` → pause loop;
  `prefers-reduced-motion` → tắt pulse/tween; dispose geometry/material khi unmount.
- **2D fallback**: nếu `!WebGLRenderingContext` hoặc tạo context thất bại → ẩn canvas, hiện Tactical Map
  (SVG/div grid 7 phòng + chấm agent, click vẫn mở drawer, HUD/SSE vẫn chạy).
- **Loading screen**: tiến độ giả lập theo 3 mốc thật (tải three → init scene → SSE connected), không fake 100% trước khi xong.
- **HUD**: counters (agents active, missions running/done, avg quality, latency/tick), activity feed (tối đa 30 dòng,
  prepend mới nhất), nút "Giao nhiệm vụ" → modal (title, description, priority select, deadline date,
  room select / Auto Orchestrate) → `POST /api/missions` → focus camera tới phòng nhận việc.
- **SSE client**: `EventSource("/api/events")`, reconnect exponential backoff (1s → 2s → 4s … max 30s),
  hiển thị trạng thái kết nối trên HUD; nhận event `agent-updated`/`mission-updated` → cập nhật store JS
  + scene, `feed` → prepend activity feed.
- **Không emoji làm icon chính**: bộ inline SVG tự vẽ (agent avatar = hình khối + chữ cái đầu, icon phòng = SVG line).

---

## 4. ĐIỂM LỆCH KHỎI SCAFFOLD MẶC ĐỊNH (ghi rõ để Reviewer khỏi bắt lỗi sai chỗ)

1. **Không Inertia / React / TypeScript / Tailwind / Vite Plus.** Scaffold `laravel new --rust` mặc định
   kèm các thứ đó (Installation L109–110); AoT **bỏ toàn bộ**, frontend là Vanilla JS + CSS thuần trong
   `public/`, trang chính là MiniJinja `resources/views/index.html`. Hệ quả: không chạy `npm run build`,
   không chạy `laravel dev` (nó bật cả Vite), không có `vite.config.ts`, `package.json` chỉ dùng để
   tải Three.js (hoặc bỏ hẳn, dùng `npm pack` một lần rồi xoá).
2. **Không DB.** Scaffold mặc định Postgres + migrations (`users`, `sessions`, queue tables).
   AoT không gọi `.with_migrations()` / `.with_auth()`, không feature `database-*`.
   Nếu `configure()` bắt buộc migration → Coder xác minh (mục "chưa chắc" ở §1.3) rồi báo lại Planner.
3. **Không queue worker.** Simulator là `tokio::spawn` trực tiếp, không qua queue/jobs.
4. **Single binary thật sự.** Docs deployment nói binary vẫn cần `public/`, `resources/views/`,
   `storage/` bên cạnh. AoT yêu cầu nhúng hết vào binary → dùng `laravel::embed!` + `assets()`
   (Rủi ro R1). `storage/` không cần vì không ghi file (log ra stdout).
5. **Không có `laravel` CLI trên VM** → mọi lệnh qua `cargo run` / `cargo run -- <command>`.

---

## 5. ORCHESTRATOR & SIMULATOR (rule-based, không AI thật — ghi rõ trong README)

**Orchestration (`POST /api/missions`)**:
1. Validate input (`CreateMissionInput`): `title` required, `max_length(120)`; `description` required,
   `max_length(2000)`; `priority` enum Low/Normal/High/Critical (mặc định Normal);
   `deadline` optional, chuỗi `YYYY-MM-DD`, validate bằng rule tự viết (kiểm tra `#[validate]` có rule
   date không — nếu không thì validate thủ công trong handler sau `Valid<T>`, trả 422 chuẩn);
   `room_id` optional, nếu có phải tồn tại trong 7 phòng (validate bằng custom rule hoặc check tay → 422).
2. Chọn phòng: `room_id` nếu user chọn; `Auto Orchestrate` → map từ khóa trong title/description
   (research/market → Research Lab; build/code/api → Engineering; design/brand → Creative Studio;
   campaign/growth → Growth & Marketing; test/qa/bug → QA; deploy/ops → Operations; mặc định Command Center).
3. Chọn Lead: agent có role `* Lead` / `* Manager` của phòng đó, ưu tiên agent `idle` (nếu Lead bận thì
   lấy agent cùng phòng có `progress` thấp nhất; nếu cả phòng bận → Lead vẫn nhận, status chuyển `planning`).
4. Chọn Specialist: 1–2 agent cùng phòng (khác Lead), ưu tiên `idle`; `Critical` → thêm 1 agent phòng
   Command Center (Atlas điều phối).
5. Tạo mission `status=planning`, gán `current_task` cho Lead + Specialist, broadcast `mission_created`
   + feed "Atlas điều phối lại nhiệm vụ cho Engineering." (dạng câu theo phòng thật).

**Simulator loop (tick 1s)**:
- Mission `planning`: sau 3–5s → `execution` (Lead `working`, progress bắt đầu tăng).
- Mission `execution`: `progress += 2–5`/tick (Critical nhanh hơn); agent `progress` đồng bộ; khi `progress >= 100`
  → `review` (Lead + 1 agent QA nếu phòng không phải QA thì Sentinel `reviewing`).
- Mission `review`: sau 2–4s, nếu `confidence >= 0.75` → `completed` (agent về `idle`/`completed`,
  feed "Nova hoàn tất nghiên cứu thị trường."); nếu `< 0.75` → quay `execution` với `progress -= 15`
  (tối đa 2 vòng) rồi vòng 3 vẫn thấp → `blocked` + feed "Sentinel yêu cầu sửa hai vấn đề."
  (số vấn đề = 1 + số vòng rework).
- Agent không có mission: thỉnh thoảng (xác suất nhỏ mỗi tick) đổi waypoint / đổi `idle ↔ working` với task
  nền ("Đang phân tích dữ liệu…") để văn phòng luôn sống, nhưng **không spam event** (chỉ broadcast khi
  status/progress đổi đáng kể).
- `confidence`/`quality`: random walk nhẹ quanh giá trị seed (0.8–0.97), clamp [0.5, 0.99]; mission mới
  seed `confidence = 0.85`.

---

## 6. CẤU HÌNH & DEPLOY

### 6.1. `.env.example`

```ini
APP_NAME="AoT — Agent of Things"
APP_ENV=local
APP_DEBUG=true
APP_URL=http://127.0.0.1:8000
APP_KEY=
SERVER_HOST=127.0.0.1
SERVER_PORT=8000
SIM_TICK_MS=1000
SIM_QA_THRESHOLD=0.75
SIM_MAX_REWORK=2
```

### 6.2. CORS (`src/config/cors.rs`)

Siết so với demo (`origins: Allowed::Any`): AoT tự phục vụ frontend cùng origin nên **chỉ cần same-origin**;
đặt `paths: ["api/*"]`, `origins` = `APP_URL` (đọc qua env trong section, fallback `http://127.0.0.1:8000`),
`methods: Any`, `headers: Any`, `credentials: false`. Không hardcode secret. Nếu framework bắt buộc
`Allowed::Any` cho dev thì ghi chú rõ trong file.

### 6.3. Dockerfile (multi-stage)

```dockerfile
# stage 1: rust:1.99-bookworm, cargo build --release (cache deps bằng COPY Cargo.toml/Cargo.lock trước)
# stage 2: debian:bookworm-slim, COPY --from=0 /app/target/release/aot-hq /usr/local/bin/aot-hq
# ENV APP_ENV=production APP_DEBUG=false SERVER_HOST=0.0.0.0 SERVER_PORT=8000
# HEALTHCHECK --interval=30s CMD wget -qO- http://127.0.0.1:8000/up || exit 1
# CMD ["aot-hq"]  (chạy từ /app nếu còn cần resources/ — ghi rõ: nếu embed thành công thì không cần WORKDIR chứa resources/)
```

`docker-compose.yml`: 1 service, port `8000:8000`, `env_file: .env`. Reverse proxy mẫu
(`config/nginx-caddy.example`): `proxy_pass http://127.0.0.1:8000`, **`proxy_buffering off` cho
`/api/events`**, `proxy_read_timeout 3600s` cho SSE. Laravel Cloud: ghi chú trong README (tự nhận diện
`Cargo.toml` có `laravel-rust` + `/up`) nhưng **không deploy thử khi chưa có quyền**.

---

## 7. THỨ TỰ TRIỂN KHAI (Coder làm theo đúng thứ tự, mỗi bước xong phải biên dịch được)

1. **Scaffold**: `cargo new` tay (không có CLI): `Cargo.toml` (laravel-rust 0.1.5, lib `app`, edition 2024),
   `src/main.rs` + `src/lib.rs` + `src/app.rs` tối thiểu (chỉ routing web `/` + health `/up`), `.env.example`,
   `.gitignore`. Chạy `cargo run` → thấy `/up` 200. **Gate 1.**
2. **Config + state**: `src/config/cors.rs`, `src/config/simulation.rs`; `domain/*`; `store/*` (trait +
   InMemoryState + seed 7 phòng/18 agent); đăng ký `singleton` trong `app.rs`. **Gate: `cargo test` với
   1 test seed (18 agent, 7 phòng).**
3. **API đọc**: `GET /api/health`, `/api/office`, `/api/agents`, `/api/agents/{id}`, `/api/missions`
   (trả seed rỗng ban đầu). Test `#[laravel::test]` cho từng endpoint. **Gate 2.**
4. **Mission + orchestrator**: `http/requests/create_mission.rs` (validate), `orchestrator/`,
   `POST /api/missions` + `POST /api/demo/reset`. Test creation + orchestration + validation 422. **Gate 3.**
5. **Simulator + event bus**: `event_bus/`, `simulator/` (spawn lúc boot — xác minh §1.3), tick + state
   transition + QA loop. Test state transition (dùng `tokio::time` / gọi trực tiếp hàm tick, không `sleep` thật
   trong test nếu tránh được). **Gate 4.**
6. **SSE**: `GET /api/events` bằng `EventStream::channel` + broadcast receiver; test smoke connect.
   **Gate 5.**
7. **Frontend tĩnh**: MiniJinja `index.html` + `app.css` + HUD + modal + drawer (chưa có 3D vẫn phải
   hiển thị được, gọi API thật). **Gate 6: mở browser, HUD cập nhật từ API thật.**
8. **Three.js vendor + scene 3D**: `npm pack three@0.178.0` → `public/vendor/three/`; `scene.js`,
   `agents.js`, `camera.js`; preset Day/Sunset/Night; 2D fallback. **Gate 7: browser desktop + mobile,
   console sạch.**
9. **SSE client nối scene**: `sse.js` + `hud.js` nối event vào scene/feed/camera focus khi có mission mới.
   **Gate 8.**
10. **Hoàn thiện**: `cargo fmt`, `cargo clippy --all-targets` (0 warning), `cargo test` full,
    `cargo build --release`, `Dockerfile` + `docker-compose.yml` + proxy example, README.
    **Gate 9 (cuối): chạy binary release, kiểm tra lại toàn bộ endpoint + browser.**

> Nếu bước nào kẹt >30 phút vì API framework chưa rõ: đọc lại đúng file docs trong
> `~/workspace/projects/laravel-docs-rust/docs/` (routing/validation/responses/container/views/testing),
> không đoán từ Laravel PHP/Axum. Vẫn kẹt → ghi vào `thay-doi.md` mục "Chưa kiểm chứng" để Tester/Reviewer biết.

---

## 8. RỦI RO LỚN NHẤT

### R1 — Single binary + static assets: `laravel::embed!`/`assets()` có thể chỉ dành cho package
- **Mức độ: CAO — ảnh hưởng trực tiếp yêu cầu "một binary duy nhất".** Docs deployment nói binary mặc
  định vẫn cần `public/` + `resources/views/` bên cạnh; `laravel::embed!` + `app.routing().assets()` chỉ
  được demo cho **package** (`packages.md` L455–466), chưa rõ app-level dùng được không.
- **Mitigation theo thứ tự:** (a) thử `assets()` trong `app.rs`/`with_services`; (b) nếu không được,
  serve `public/` bằng route handler tự viết đọc từ `rust-embed` (thêm dep `rust-embed`, MIME tự map);
  (c) views MiniJinja: kiểm tra xem `resources/views/` có embed được qua `app.views().namespace(...)`
  không, nếu không thì Dockerfile **COPY cả `resources/views/` + `public/` kèm binary** và ghi rõ trong
  README là "binary + 2 thư mục kèm theo" — **không được tuyên bố single-binary khi chưa kiểm chứng**.
  Quyết định cuối thuộc về bằng chứng build, không thuộc về ý muốn.

### R2 — SSE qua Laravel routing: `EventStream` + `broadcast` chưa có mẫu sẵn
- **Mức độ: TRUNG-CAO.** Docs có `EventStream::channel` (responses.md) nhưng demo chỉ poll model trong
  closure; AoT cần giữ `broadcast::Receiver` trong closure + `Inject<State>`. Chưa rõ closure có
  `Send`/`'static` đúng không, và `BroadcastStream` có được re-export không.
- **Mitigation:** thử biên dịch sớm ở bước 6 (đừng để cuối); fallback 1: `EventStream::new()` với stream
  tự build bằng `laravel::stream` (`stream!`/`try_stream!`); fallback 2 (cuối cùng, phải báo cáo):
  polling `GET /api/agents` mỗi 2s — **chỉ dùng khi SSE thật sự không làm được, và phải ghi rõ trong
  README là "polling fallback, không phải realtime thật"** (user cấm làm giả realtime).

### R3 — Khởi động simulator loop lúc boot chưa có hook tài liệu rõ
- **Mức độ: TRUNG.** Không thấy lifecycle hook "on boot" trong docs đã đọc; scheduler chỉ chạy trong
  tiến trình `schedule:run` riêng.
- **Mitigation:** (a) đọc `lifecycle.md` + `container.md` § `#[singleton]` trước khi code; (b) phương án
  chính: spawn trong singleton factory của `State` (lazy, `OnceLock` guard); (c) phương án dự phòng:
  spawn trong handler `GET /` đầu tiên (cũng guard `OnceLock`). Cả hai đều phải đảm bảo **chỉ 1 task**,
  dừng sạch khi shutdown (giữ `JoinHandle` + dùng `tokio::select!` với shutdown signal nếu framework
  cho hook — nếu không thì task chạy tới khi process chết, chấp nhận được cho demo in-memory).

### Rủi ro khác
- **R4 — Three.js version drift:** `0.187.0` mới nhất có thể đổi API `examples/jsm` path; pin `0.178.0`
  (đã có tiền lệ trong Remotion) và kiểm tra đúng tên file sau khi `npm pack`.
- **R5 — MiniJinja trong `index.html` chứa JS template literal `${…}` / `{{…}`** xung đột cú pháp Jinja:
  viết JS trong file riêng (`public/js/*.js`), template chỉ chứa HTML + 1–2 biến `{{ app_name }}`.
- **R6 — `cargo build --release` lần đầu tải `laravel-rust` 0.1.5 + deps:** cache đã có `.crate` 0.1.5
  nên offline được phần lớn; nếu thiếu dep phụ thì cần mạng (cargo registry đã kiểm chứng reachable qua
  npm; crates.io chưa thử — Coder thử `cargo build` sớm ở bước 1, đừng để cuối mới phát hiện).
- **R7 — Hiệu năng 3D:** 7 phòng × đồ đạc + 18 agent + shadow có thể nặng; giữ geometry primitive,
  merge static geometry nếu cần, shadow map chỉ 1024, DPR cap 2 → 1 trên mobile (đã có trong §3.6).
- **R8 — Laravel Rust beta breaking change:** pin `0.1.5` + `Cargo.lock`; không `cargo update` bừa.

---

## 9. GATE KIỂM CHỨNG (Tester dùng lại mục này)

| Gate | Lệnh / cách kiểm tra | Pass khi |
|---|---|---|
| G1 | `cargo run` → `curl localhost:8000/up` | 200 |
| G2 | `cargo test` (seed + API đọc) | xanh, 18 agent / 7 phòng |
| G3 | `curl POST /api/missions` (valid + invalid) | 201 + orchestration đúng; 422 + message rõ ràng |
| G4 | `cargo test` state transition + QA loop | planning→execution→review→completed; confidence thấp → rework ≤2 → blocked |
| G5 | `curl -N localhost:8000/api/events` | nhận event `text/event-stream` thật từ backend (không phải mock client) |
| G6 | Browser desktop: `/` | HUD số liệu khớp API; modal tạo mission → camera focus đúng phòng; feed chạy |
| G7 | Browser mobile (viewport nhỏ) + `prefers-reduced-motion` | không lỗi console; DPR/shadow giảm; fallback 2D khi tắt WebGL |
| G8 | `cargo fmt --check`, `cargo clippy --all-targets` | 0 diff, 0 warning |
| G9 | `cargo build --release` → `./target/release/aot-hq` | chạy độc lập, đủ 9 endpoint; `docker build` thành công, healthcheck `/up` xanh |

**Không ghi "hoàn tất" khi gate chưa chạy. Không commit/push ở chặng Coder.**

---

## 10. NGUỒN THAM KHẢO CHO CODER (đọc trước khi code, theo thứ tự)

1. `https://laravel.com/rust/docs/installation` (đã đọc 03/12) — tổng quan + health `/up` + `laravel dev`/prod.
2. `~/workspace/projects/laravel-docs-rust/docs/` — `routing.md`, `validation.md`, `responses.md`
   (§ Streamed/Event streams), `container.md`, `views.md`, `templates.md`, `configuration.md`,
   `structure.md`, `deployment.md`, `testing.md`, `lifecycle.md`, `packages.md` (§ Assets/embed).
3. `~/workspace/projects/laravel-rust-demo/` — `AGENTS.md` (quy ước + skill map), `src/app.rs`,
   `src/main.rs`, `src/routes/web.rs`, `src/routes/api.rs`, `src/config/cors.rs`, `Cargo.toml`.
4. Skills trong demo: `.agents/skills/writing-laravel-rust-apps/SKILL.md`,
   `.agents/skills/validation-and-input/SKILL.md`, `.agents/skills/testing-laravel-rust-apps/SKILL.md`.
5. LaraNAS (tham khảo phụ, đã dùng 0.1.5 thật): `~/workspace/projects/laranas/` — chỉ xem cách pin
   version + cấu trúc, **không copy code JWT/auth** (AoT không cần auth).
