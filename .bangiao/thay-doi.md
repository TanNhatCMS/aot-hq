# THAY ĐỔI — AoT: AGENT OF THINGS (chặng Coder 2/4)

> Coder làm đúng `ke-hoach.md` §7 (10 bước). Không commit/push (chưa init git
> repo trong `~/workspace/projects/aot-hq/` — để user/Reviewer quyết).
> Server release đang chạy tại `http://127.0.0.1:8000` (pid 37728, seed state
> tươi, log `server-final.log`).

## Kết quả đo được (số thật, đã chạy)

| Kiểm tra | Kết quả |
|---|---|
| `cargo test` | **17/17 pass** (api_endpoints 5, mission_creation 4, orchestration 5, state_transition 3) |
| `cargo fmt --check` | sạch |
| `cargo clippy --all-targets -- -D warnings` | **0 warning, 0 error** |
| `cargo build --release` | xong, `./target/release/aot-hq` **32.684.456 byte** (build lần đầu 11m40s, build tăng dần ~20s) |
| `GET /up`, `GET /`, 8 route `/api/*` | 200 live (curl) |
| `POST /api/missions` valid | 201, orchestration đúng (vd "Design the new brand kit" → Creative/Pixel/Echo; "Build the checkout API" → Engineering/Forge) |
| `POST /api/missions` invalid | 422 (thiếu title, priority lạ, room không tồn tại, deadline sai dạng) |
| `GET /api/events` (SSE) | stream thật: `snapshot` + `agent-updated`/`mission-updated`/`feed` từ broadcast bus |
| Vòng đời mission live | planning → execution (progress tăng) → review → completed trong ~45s, feed chạy đúng câu |
| Browser headless (Chromium + SwiftShader, CDP qua Bun) | **0 page error**, HUD live, 3D render, modal tạo mission thật qua UI, click phòng focus camera, click agent (Sentinel) mở drawer đầy đủ, mobile 390px không tràn ngang |
| Single binary thật | binary copy sang thư mục trống (chỉ binary + env qua biến môi trường, không `public/`, không `resources/`, không `.env` file) vẫn phục vụ đủ `/`, `/vendor/*`, `/api/*` — embed đã kiểm chứng |

## File đã tạo

```
Cargo.toml, Cargo.lock, .env.example, .env (có APP_KEY, KHÔNG commit),
.gitignore, Makefile, README.md, Dockerfile, docker-compose.yml
config/nginx-caddy.example          # reverse proxy mẫu cho example.com (chưa deploy)
src/main.rs, src/lib.rs, src/app.rs, src/testing.rs
src/routes/web.rs, src/routes/api.rs
src/config/cors.rs, src/config/simulation.rs
src/domain/{mod,agent,room,mission,activity}.rs
src/store/mod.rs                    # OfficeStore trait + InMemoryState
src/event_bus/mod.rs                # BusEvent
src/orchestrator/mod.rs             # rule-based routing + QA loop
src/simulator/mod.rs                # 1 tokio task, tick 1s
src/http/controllers/{office,agents,missions,events,demo}.rs
src/http/requests/create_mission.rs
resources/views/index.html          # MiniJinja, chỉ 2 biến {{ app_name }}, {{ tagline }}
public/css/app.css
public/js/{main,store,sse,hud,scene,agents,camera,fallback2d}.js
public/vendor/three/{three.module.min.js, three.core.min.js,
  examples/jsm/controls/OrbitControls.js, examples/jsm/utils/BufferGeometryUtils.js}
tests/{api_endpoints,mission_creation,orchestration,state_transition}.rs
```

## Quyết định đã tự quyết (theo ke-hoach.md)

- **Q1** Three.js: `npm pack three@0.178.0` thành công. Phát hiện thêm: 0.178 tách
  build — `three.module.min.js` import `./three.core.min.js` (không copy là 404,
  đã bắt bằng CDP). Makefile `vendor-three` đã cập nhật copy cả hai file.
- **Q2** Port 8000, bind `127.0.0.1` (prod `SERVER_HOST=0.0.0.0`).
- **Q3** Không cài `laravel` CLI — mọi lệnh qua `cargo run` / binary trực tiếp.
- **Q4** MiniJinja `aot::index` cho trang chính; `public/` nhúng binary qua
  `Routing::assets()` 3 namespace (`three`/`css`/`js` → `/vendor/<ns>/`).
- **Q5** 10 agent bổ sung: Orbit, Sage, Lumen, Bolt, Harper, Metric, Vigil,
  Compass, Beacon, Quill (đủ 18, mỗi phòng 2–4 agent).
- **Q6** Tick 1s; QA threshold 0.75; rework tối đa 2 vòng → blocked.
- **Q7** KHÔNG deploy (đúng yêu cầu dừng hỏi): chỉ có Dockerfile,
  docker-compose.yml, `config/nginx-caddy.example`.
- **Q8** `APP_KEY` sinh bằng `./target/release/aot-hq key:generate` → ghi `.env`.
  **Kết luận kiểm chứng: APP_KEY là BẮT BUỘC cho route web** — trước khi có key,
  `GET /` trả trang lỗi "no application encryption key…"; sau khi có key thì
  render đúng template.
- **Q9** Không DB, không feature `database-*`; `laravel-rust = "=0.1.5"`,
  `default-features = false, features = ["minijinja"]`.
- **Q10** Package `aot-hq`, binary `aot-hq`, `[lib] name = "app"` giữ nguyên.

## API framework đã kiểm chứng bằng biên dịch/chạy thật

- `Application::configure()` không cần `.with_migrations()` / `.with_auth()`.
- `.booted(|app| …)` là hook boot thật: resolve `State` singleton rồi spawn
  simulator (R3 đã giải quyết, không cần `OnceLock` trong handler).
- `Routing::assets()` dùng được ở app-level (R1 đã giải quyết — single binary thật).
- `views.namespace("aot", laravel::embed!("resources/views"))` + `view("aot::index", …)`.
- `#[laravel::input]` + `#[validate(anyone)]` + `one_of(...)`; `Valid<T>` phải là
  arg cuối; `#[laravel::query]` bắt buộc cho `Query<T>`.
- `EventStream::channel` + `Event::new(name, Json(...))` + `.without_end_event()`;
  `sender.send` lỗi khi client ngắt → `?` dừng stream sạch.
- `Inject<State>` deref tới service, nhưng method của trait `OfficeStore` cần
  `use …::OfficeStore` trong scope thì mới gọi được.
- `#[laravel::test]` cần module `app::testing` với `create()`/`configure()`
  (copy mẫu demo, bỏ phần DB).
- `laravel::abort(422)` trả `Error` — dùng `return Err(laravel::abort(422))`.
- CORS: `Allowed::only([APP_URL])` biên dịch và chạy được.

## Lệch nhỏ so với kế hoạch (có lý do)

- `src/config/simulation.rs` KHÔNG dùng `#[config::section]`: macro đó chỉ đăng
  ký section type của framework (`Cors`, `Database`, …), struct custom không
  đăng ký được. File này đọc env (`SIM_TICK_MS`/`SIM_QA_THRESHOLD`/`SIM_MAX_REWORK`)
  qua hàm thường, simulator đọc lúc boot. Ghi rõ trong README.
- `State` dùng `std::sync::RwLock`, không phải `tokio::sync::RwLock`:
  `blocking_read()` panic trong async runtime ("Cannot block the current thread
  from within a runtime") — bắt bằng test, đã sửa; lock chỉ giữ cho snapshot
  ngắn nên an toàn.
- Không đăng ký `singleton_as` cho `dyn OfficeStore` (kế hoạch gợi ý): handler
  dùng `Inject<State>` trực tiếp cho đơn giản; trait `OfficeStore` đã có sẵn để
  Tester/đợt sau gắn DB chỉ cần đổi 1 chỗ đăng ký. Nếu Reviewer bắt buộc thì thêm
  sau, không ảnh hưởng API.
- `tests/` không có file riêng cho SSE smoke (kế hoạch có nêu): SSE đã kiểm chứng
  live bằng `curl -N` + CDP (snapshot + event thật), không viết test HTTP SSE vì
  test client của framework không có helper đọc stream từng dòng; ghi nhận ở đây.

## Lỗi đã gặp và đã sửa (kiểm chứng lại sau sửa)

1. `blocking_read` panic trong runtime → đổi sang `std::sync::RwLock`.
2. Tràn số `a * 31` ở hàm hash seed (debug overflow) → `wrapping_mul`.
3. `three.module.min.js` thiếu `three.core.min.js` → 404, app kẹt ở loading screen.
4. Canvas 1×1: scene dựng khi `#app` còn `hidden` nên `clientWidth = 0` → thêm
   `scene.resize()` sau khi hiện app (đây là lỗi khiến screenshot đầu chỉ có màu nền).
5. Drawer đặt ngoài `<main>` nên định vị theo viewport, che topbar → dời vào trong `#stage`.
6. Clippy 5 lỗi (từ `from_str` gây nhầm `FromStr`, `if` lồng, `sort_by`, type phức tạp) → đã sửa hết.
7. `[hidden]` bị CSS `display:flex` lấn (modal hiện ngay khi load) → thêm `[hidden]{display:none!important}`.

## VÒNG SỬA SAU TESTER (chặng Coder, 2026-12-04 ~02:40–03:00 +07)

Sửa đúng danh sách lỗi trong `.bangiao/ket-qua-test.md` (phán quyết ĐỎ).
Không sửa file nào trong `tests/` — test cũ giữ nguyên, vẫn pass 17/17.

### D1 (chặn) — deadline sai lịch vẫn tạo mission
- `src/http/requests/create_mission.rs`: `deadline_is_valid()` giờ kiểm tra
  lịch thật: tháng 01–12, số ngày theo tháng, 29/02 chỉ khi năm nhuận
  (`(y%4==0 && y%100!=0) || y%400==0`).
- Kiểm live (curl, server release port 8000): `2026-13-45` → 422,
  `2026-02-30` → 422, `2026-00-10` → 422, `2026-02-29` (2026 không nhuận)
  → 422; `2024-02-29` → 201, `2026-12-31` → 201. Envelope 422:
  `{"message":"The deadline is not a valid date.","errors":{"deadline":[...]}}`.

### D5 (chặn deploy) — Dockerfile/compose thiếu APP_URL/APP_KEY
- `Dockerfile`: thêm `ARG APP_URL` (mặc định `http://127.0.0.1:8000`) +
  `ARG APP_KEY` (trống) và `ENV APP_URL=${APP_URL} APP_KEY=${APP_KEY}`,
  kèm comment cảnh báo đầy đủ hai failure mode (400 toàn bộ trừ `/up`
  khi APP_URL lệch Host; 500 ở `/` khi APP_KEY thiếu/cắt ngắn). KHÔNG
  hardcode key thật — build arg chỉ cho image local, deploy dùng `-e`.
- `docker-compose.yml`: `environment:` thêm `APP_URL` + `APP_KEY` dạng
  `${VAR:?message}` — compose fail fast với thông báo rõ ràng nếu thiếu.
  `docker compose config -q` → exit 0.
- `.env.example` + `README.md` (§Configuration, §Deploy): ghi rõ cả hai
  failure mode + cách sinh key (`cargo run -- key:generate`, copy FULL giá
  trị gồm prefix `base64:` và ký tự `=` đệm cuối). Đồng thời sửa claim sai
  cũ trong README ("APP_KEY chỉ cần khi bật session stack") — thực tế web
  page 500 khi thiếu key (Tester đã chứng minh).

### D3 (nhỏ) — envelope 422 không nhất quán
- `src/http/controllers/missions.rs`: deadline sai và room không tồn tại
  không còn `laravel::abort(422)` (chỉ trả `{"message":"Unprocessable
  Content"}`) mà trả `Ok((422, Json(...)))` với envelope
  `{"message":…,"errors":{…}}` giống lỗi validation của framework.
- Kiểm live: `room_id: "moon-base"` → 422
  `{"message":"The selected room is invalid.","errors":{"room_id":["The selected room is invalid."]}}`.

### D2 (nhỏ) — SSE ồn ~10,6 event/s
- `src/simulator/mod.rs` (`tick_once`): bỏ qua hoàn toàn mission
  `Completed`/`Blocked` (trước đây vẫn tăng `ticks_in_state`, trôi
  `updated_at` và broadcast mỗi tick); chỉ `update_mission` (publish)
  khi `status`/`progress`/`confidence`/`rework_rounds` đổi, còn không thì
  `update_mission_quiet` (persist tick counter, không broadcast).
- `src/store/mod.rs`: thêm `State::update_mission_quiet()`.
- `set_agents_status` / `sync_agents_progress`: chỉ `update_agent` khi
  status/progress thật sự đổi.
- Đo lại live (`curl -N /api/events`, 10s, sau reset): **55 event / 10s =
  ~5,5 event/s** (trước: 106 event / 10s = ~10,6/s) — `mission-updated`
  50 → 11, `agent-updated` 54 → 41, `feed` 2, `snapshot` 1. Phần còn lại
  chủ yếu là `agent-updated` theo từng tick progress thật của mission đang
  chạy (3 agent × ~1 tick/s) — thay đổi có ý nghĩa, giữ nguyên để HUD
  cập nhật mượt; không throttle thêm.

### D4 (nhỏ) — thiếu favicon → 404 + 1 lỗi console
- Mới: `public/favicon/favicon.svg` (mark "AoT" gradient cyan→violet, tự vẽ,
  không asset ngoài) + đăng ký `.assets("favicon", …)` trong `src/app.rs`
  → `/vendor/favicon/favicon.svg`.
- `resources/views/index.html`: thêm
  `<link rel="icon" href="/vendor/favicon/favicon.svg" type="image/svg+xml">`.
- `src/http/controllers/office.rs` + `src/routes/web.rs`: `GET /favicon.ico`
  → `Redirect::to("/vendor/favicon/favicon.svg")` (302, không còn 404 cho
  request tự động của browser). Kiểm live: `/favicon.ico` 302 với
  `location: /vendor/favicon/favicon.svg`, `/vendor/favicon/favicon.svg` 200,
  HTML chứa link icon. (Kiểm console sạch hoàn toàn để Tester chạy lại bằng
  browser — subagent không có browser.)

### Cosmetic (cả 3)
- Mobile 390px: `public/js/camera.js` thêm `fitScale()` theo aspect
  (portrait < 1 → nhân khoảng cách home/focus, tối đa 2.0; 390×439 →
  ×1,41) + `resize()` tự theo home mới khi camera chưa bị user xoay đi
  (không giật camera sau khi user đã orbit). Desktop aspect ≥ 1.2 giữ
  nguyên framing cũ.
- Fallback 2D: `public/js/main.js` đổi `#scene-hint` thành "2D tactical
  map · Click a room to focus · Click an agent for detail" khi vào chế độ 2D.
- Seed mission completed progress 88%: nguyên nhân gốc là transition
  Review → Completed không set progress. `tick_once` giờ set
  `progress = 100` khi hoàn thành. Kiểm live: `m-seed-homepage` completed
  với progress 100, `ticks_in_state` đóng băng ở 0 (không còn trôi theo
  tick). Seed `m-seed-homepage` vẫn giữ Review/88 theo thiết kế (đang kiểm
  định, chưa xong) — nó lên 100 khi hoàn thành thật.

### Số liệu vòng sửa (chạy thật)

| Kiểm tra | Kết quả |
|---|---|
| `cargo fmt --check` | sạch (FMT_OK) |
| `cargo clippy --all-targets -- -D warnings` | 0 warning, 0 error |
| `cargo test` | **17/17 pass** (api_endpoints 5, mission_creation 4, orchestration 5, state_transition 3) — không sửa test nào |
| `cargo build --release` | xong trong 20,22s, `./target/release/aot-hq` **32.710.816 byte** |
| Live D1/D3 (curl) | 4 deadline sai → 422, 2 deadline đúng → 201, room lạ → 422 kèm `errors.room_id` |
| Live SSE 10s (D2) | 55 event ≈ **5,5 event/s** (trước 10,6/s) |
| Live favicon (D4) | `/favicon.ico` 302, `/vendor/favicon/favicon.svg` 200 |
| `docker compose config -q` | exit 0 |

Server release sau sửa đang chạy tại `http://127.0.0.1:8000` (pid 3076, log
`/tmp/aot-fix-server.log`), đã `POST /api/demo/reset` về trạng thái seed
trước khi bàn giao. `docker build` vẫn chưa chạy thử được (egress VM chặn
pull image — giới hạn đã biết từ vòng Tester, không phải lỗi code).
Chưa kiểm chứng ở vòng này: console browser sạch hoàn toàn (cần CDP) và
khung camera mobile 390px bằng screenshot thật — để Tester chạy lại vòng
ngắn G3 + G9 (và G6/G7 nếu muốn soi favicon + mobile fit).

## Gate G1–G9 (theo ke-hoach.md §9)

| Gate | Trạng thái |
|---|---|
| G1 `cargo run` → `/up` 200 | ✅ PASS |
| G2 `cargo test` seed 18 agent / 7 phòng | ✅ PASS (17/17) |
| G3 POST mission 201 + orchestration; 422 | ✅ PASS (curl + test) |
| G4 state transition + QA loop | ✅ PASS (test + live ~45s) |
| G5 SSE `text/event-stream` thật | ✅ PASS (curl -N + CDP) |
| G6 browser desktop: HUD, modal, focus, feed | ✅ PASS (CDP + screenshot đã xem) |
| G7 mobile + reduced-motion + fallback 2D | ⚠️ PASS MỘT PHẦN: mobile 390px đã xem (không tràn, 0 lỗi); `prefers-reduced-motion` chỉ kiểm chứng bằng code (tắt pulse/tween), chưa bật thật trong browser; fallback 2D chưa kích hoạt thử (cần tắt WebGL — code có, chưa chạy thử) |
| G8 fmt + clippy 0 warning | ✅ PASS |
| G9 build --release + docker build | ⚠️ PASS MỘT PHẦN: binary release chạy độc lập đã kiểm chứng; **`docker build` CHƯA chạy được** — VM không có dockerd đang chạy (socket stale, `docker` CLI phải lấy từ `~/workspace/devtools/docker/`) |

## Chưa kiểm chứng / hạn chế còn lại (trung thực)

1. **Docker build chưa chạy được trên VM này** (không có daemon). Dockerfile viết
   theo mẫu chuẩn multi-stage, chưa ai build thử.
2. **Hiệu năng 60 FPS desktop chưa đo** — chỉ có SwiftShader (software GL) trong
   headless; trên máy thật có GPU chưa đo FPS.
3. **Fallback 2D chưa kích hoạt thử**; `prefers-reduced-motion` chưa bật thật.
4. **Deploy lên `example.com` / Laravel Cloud chưa làm** (Q7 — chờ user).
5. **Chưa init git repo**, chưa commit — toàn bộ code chỉ nằm local.
6. SSE qua reverse proxy (`proxy_buffering off`) mới chỉ là file mẫu, chưa chạy thử
   sau Nginx/Caddy thật.
7. Simulator phát `MissionUpdated` mỗi tick cho mọi mission (kể cả khi chỉ tăng
   `ticks_in_state`) — hơi ồn trên SSE (~2–5 event/s), client xử lý nhẹ nên chấp
   nhận được cho demo; đợt sau có thể chỉ phát khi có thay đổi đáng kể.
8. Dữ liệu in-memory: restart là mất mission/history; không có DB.
9. `window.__aotScene` / `window.__aotStore` là hook debug chỉ đọc để kiểm chứng
   bằng CDP — vô hại nhưng nếu muốn sạch thì gỡ trước khi public.

---

# NÂNG CẤP 0.1.5 → 0.2.0 (Coder, chặng 2/4 — 2026-12-04)

> Theo `~/workspace/projects/aot-hq/.bangiao/nang-cap-0.2.0.md` (Planner). `laravel-rust`
> 0.2.0 publish 2026-12-03, không yanked. Rust 1.99.0 đủ, không nâng toolchain.
> Docs 0.2.0 đã lưu hồ sơ tại `.bangiao/laravel-rust-0.2.0-docs/` (copy từ crate).

## File đổi

- `Cargo.toml`: 1 dòng duy nhất — `laravel-rust = "=0.1.5"` → `"=0.2.0"`, giữ
  `default-features = false, features = ["minijinja"]`. Không thêm/bớt dep.
- `Cargo.lock`: `laravel-rust` + toàn bộ `laravel-rust-*` (20 package) → `0.2.0`;
  `multer` `3.1.0` → `4.0.0-rc.1` (facade 0.2.0 pin). Không dep nào khác nhảy
  version bất thường (output `cargo update` chỉ liệt kê các package `laravel-rust-*`
  + `multer`).
- `README.md`: `## Architecture (Laravel Rust 0.1.5)` → `0.2.0` + ngày nâng cấp;
  "verified against the 0.1.5 source/docs" → `0.2.0`. `Dockerfile` giữ
  `rust:1.99-bookworm` (0.2.0 vẫn yêu cầu Rust 1.99). `Makefile` không nhắc version.
- Không sửa dòng code nào trong `src/` hay `tests/` — 0 breaking change ảnh hưởng AoT,
  đúng như Planner dự báo (breaking duy nhất `migrations!` — AoT không dùng DB).

## Số liệu chạy thật

| Kiểm tra | Kết quả |
|---|---|
| `cargo update -p laravel-rust --precise 0.2.0` | OK; lockfile đúng 0.2.0 / multer 4.0.0-rc.1 (gate U1 ✅) |
| `cargo check` | sạch, 0 lỗi biên dịch |
| `cargo test` | **17/17 pass** (api_endpoints 5, mission_creation 4, orchestration 5, state_transition 3) (U2 ✅) |
| `cargo fmt --check` | sạch; `cargo clippy --all-targets -- -D warnings` 0 warning (U3 ✅) |
| `cargo build --release` | xong trong 4m51s, `./target/release/aot-hq` **32.713.776 byte** (0.1.5: 32.710.816, +2.960) (U4 ✅) |
| Live 9 endpoint (binary 0.2.0, port 8000) | `GET /up` 200, `GET /` 200, `/api/health` 200, `/api/office` 7 phòng, `/api/agents` 18, `/api/agents/atlas` 200, `/api/agents/nope` 404, `/api/missions` 200, `POST /api/missions` 201 (lead `forge`, room `engineering`), `POST /api/demo/reset` 200 (U5 ✅) |
| D1 deadline live | `2026-13-45`, `2026-02-30`, `2026-00-10`, `2026-02-29` → 422; `2024-02-29`, `2026-12-31` → 201 |
| D3 room lạ live | `room_id: "moon-base"` → 422 kèm `{"errors":{"room_id":["The selected room is invalid."]}}` — envelope giữ nguyên như 0.1.5 |
| D5 host-check live | **APP_ENV=production**: Host `example.com` → **400**, Host đúng → 200, `/up` → 200 (giữ nguyên hành vi 0.1.5). Lưu ý: với `APP_ENV=local` (mặc định trong `.env`) mọi Host đều 200 — framework **không kiểm tra host ở môi trường `local`/`testing`** (xem chi tiết dưới) |
| SSE live | `curl -N /api/events` ~10s → **60 event ≈ 6 event/s** (0.1.5 sau D2: 5,2/s; chênh lệch do 2 mission seed đang chạy lúc đo) (U7 ✅) |
| Vòng đời mission live | `planning → execution → review → completed` trong ~40s, progress 100, confidence 0.85 (U8 ✅) |

## Phát hiện quan trọng: D5 "đổi hành vi" — thực ra KHÔNG đổi

- Lần đo đầu trên 0.2.0 với `.env` mặc định (`APP_ENV=local`): Host `example.com`,
  `evil.test`, `10.0.0.1` đều trả **200** — tưởng là 0.2.0 đã bỏ host-check.
- Kiểm chứng: `hosts.rs` của `laravel-rust-http` **diff trống giữa 0.1.5 và 0.2.0**;
  doc ghi rõ *"It checks nothing in the `local` and `testing` environments."*
  Chạy lại binary 0.2.0 với `APP_ENV=production` (port 8001): Host lạ → **400**,
  Host đúng → 200, `/up` → 200 — đúng y hệt hành vi 0.1.5 mà Tester từng đo
  (Tester đo trên binary tách biệt không có `APP_ENV=local`).
- Kết luận: **0.2.0 không đổi hành vi host-check**. Cảnh báo D5 trong README/
  Dockerfile (sai APP_URL → 400 khi deploy) vẫn đúng vì deploy chạy
  `APP_ENV=production`. Không cần sửa code hay tài liệu deploy.
- Sự cố phụ trong lúc kiểm: `pkill -f "target/release/aot-hq"` giết luôn cả shell
  exec (pattern trùng command line của chính nó) + cả 2 server đang chạy; đã khởi
  động lại server chính port 8000 sau đó, kiểm lại `/up` 200. Bài học: kill server
  bằng PID cụ thể, không dùng `pkill -f` với pattern trùng lệnh gọi.

## Breaking change gặp phải

**Không có.** Compiler không bắt lỗi nào; `cargo check`/`cargo test` xanh ngay lần
đầu sau khi đổi pin. Refactor validation nội bộ của 0.2.0 không làm đổi envelope
422 (đã kiểm live D1/D3), SSE và host-check giữ nguyên hành vi.

## Chưa kiểm chứng sau nâng cấp

1. **Browser smoke (U9)** — chưa chạy CDP ở vòng này (HUD/modal/focus/drawer/
   console đã pass ở 0.1.5, không đổi code frontend; Tester chạy lại nếu cần).
2. **`docker build`** — vẫn chưa chạy được trên VM (TLS timeout khi pull image,
   giới hạn egress đã biết, không liên quan tới nâng cấp).
3. **60 FPS desktop** — vẫn chưa đo (như cũ).
4. Server 0.2.0 đang chạy tại `http://127.0.0.1:8000` (pid theo
   `/tmp/aot-020-server.log`), seed state tươi sau `POST /api/demo/reset`.

## Git

- **Đã commit local, chưa push — chờ user chốt tạo repo GitHub.** Repo init mới trong
  lần nâng cấp này theo quyết định user 2026-12-04 10:04 (Q5 đã có đáp án: được init
  + commit). Identity commit: **KietNT <113796420+TanNhatCMS@users.noreply.github.com>**
  (kiểm tra `git config --local` trước khi commit). Không có remote — không tự tạo
  repo GitHub, không tự thêm remote, không push.

---

# LOGO & FAVICON AoT (2026-12-07)

Thay favicon tia sét gradient cyan→violet (D4) bằng bộ nhận diện AoT mới
(chip IoT + `>_` + chữ AoT có đường bus A→o→T). Nguồn bộ nhận diện:
<https://github.com/aot-labs/.github>. PR: aot-labs/aot-hq#6.

## File đổi

- `README.md` + `.github/assets/aot-logo.png`: logo (bản app icon, Amber trên ô
  Ink) ở đầu README — rõ trên cả giao diện sáng/tối của GitHub.
- `public/favicon/`: thay `favicon.svg` (tự đổi sang Amber khi
  `prefers-color-scheme: dark`); thêm `favicon.ico` (16/32/48),
  `favicon-16/32/48.png`, `apple-touch-icon.png`, `icon-192/512.png`,
  `maskable-512.png`, `site.webmanifest` (đường dẫn `/vendor/favicon/…`),
  `logo-black.svg`, `logo-white.svg`.
- `resources/views/index.html`: khai báo ico + svg + apple-touch-icon +
  manifest; thanh đầu trang và màn hình tải dùng ảnh logo thay chữ "AoT".
- `public/css/app.css`: `.logo`/`.load-logo` thành ảnh; `.theme-light` /
  `.theme-dark` chọn logo đen ở giao diện sáng, trắng ở giao diện tối (theo
  class `html.dark`, gắn trước first paint nên không nháy).
- `src/http/controllers/office.rs`: `GET /favicon.ico` → 302 về
  `/vendor/favicon/favicon.ico` (trước: về SVG).

## Số liệu chạy thật

| Kiểm tra | Kết quả |
|---|---|
| `cargo fmt --check` | sạch (FMT_OK) |
| `cargo clippy --all-targets -- -D warnings` | 0 warning, 0 error |
| `cargo test` | **17/17 pass** — không sửa test nào |
| Live icon (fetch từ trang) | `/favicon.ico` 302 → `.ico` 200 `image/x-icon`; svg/png 200 đúng content-type; `site.webmanifest` 200 `application/manifest+json` |
| Live header (browser) | sáng: chỉ `logo-black.svg` hiển thị; tối: chỉ `logo-white.svg`; console không lỗi |
| `cargo build --release` (Windows) | xong trong 10m 30s, `target\release\aot-hq.exe` **25.306.112 byte** |
| Payload icon nhúng | `public/favicon/` 42.213 byte (trước: `favicon.svg` 480 byte) |
| Smoke binary release (port 8001) | `/up` 200; `/favicon.ico` 302 → 200 `image/x-icon` 3.834 B; 11 file icon 200 đúng content-type; logo đen/trắng đổi đúng theo giao diện; console không lỗi |

Ghi chú kích thước: binary release cũ trên máy (24.600.576 byte, build 2026-12-05)
dựng từ code cũ hơn `main` hiện tại (trước bump `serde_json` và vài commit
frontend), nên chênh lệch ~689 KB **không** quy hết cho icon; phần icon chỉ ~42 KB.

## Chưa kiểm chứng

- Màn hình tải: HTML có đủ 2 ảnh logo, nhưng chưa quan sát trực quan (overlay
  biến mất quá nhanh).
- Chưa so kích thước binary với bản release dựng từ đúng `main` hiện tại.
