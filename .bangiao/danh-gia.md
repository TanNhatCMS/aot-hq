# ĐÁNH GIÁ — AoT: AGENT OF THINGS (chặng Reviewer 4/4)

**CHOT** — Nhận, sang tay user được. Không còn defect chặn. Các phát hiện mới dưới đây đều ở mức nhỏ/trivial, ghi làm việc tiếp theo, không cần vòng sửa trước khi bàn giao.

> Reviewer chỉ đọc code + kết quả đã có, không sửa file nào của dự án, không chạy lại
> test suite. Repo **chưa init git** (xác nhận: `git status` → `fatal: not a git repository`),
> nên không có git diff — review dựa trên file trực tiếp. Server release của Coder vẫn sống
> (`GET /up` → 200 lúc review); Reviewer chỉ gọi thêm 4 GET đọc (`/api/agents` = 18,
> `/api/office` = 7 phòng, `/api/agents/nope` → 404, `/api/health` → `status ok`, tick 85,
> `missions_completed` 2) — khớp đúng tuyên bố của Coder/Tester.

---

## 1. Đối chiếu yêu cầu user (checklist)

| Yêu cầu | Kết luận | Bằng chứng Reviewer tự soi |
|---|---|---|
| 7 phòng ban, mỗi phòng màu/bàn/màn hình/đèn/biển tên | ✅ | Seed `src/store/mod.rs` đủ 7 phòng (research/command/engineering/creative/growth/qa/operations); live `/api/office` = 7 phòng; Tester xem screenshot desktop/mobile đủ 7 phòng |
| ≥ 18 agent (8 chốt + ≥ 10 bổ sung) | ✅ | Seed 18 agent đúng tên/vai trò/phòng (Atlas, Nova, Forge, Pixel, Echo, Sentinel, Pulse, Relay + Orbit, Sage, Lumen, Bolt, Harper, Metric, Vigil, Compass, Beacon, Quill); live `/api/agents` = 18 |
| Trạng thái idle/planning/working/reviewing/blocked/completed, task, progress 0–100, quality/confidence, màu + icon SVG riêng | ✅ | `src/domain/agent.rs` (đọc qua store seed) đủ field; icon là tên SVG (`compass`, `telescope`…), không emoji — grep emoji trong `resources/` + `public/` = 0 kết quả |
| Agent di chuyển waypoint, ngồi làm việc, pulse/hologram, đổi trạng thái theo SSE | ✅ | `src/simulator/mod.rs` (ambient stroll + `set_agents_status`/`sync_agents_progress`/`release_agents`); Tester kích live focus/drawer/modal; animation không hỗn loạn theo mô tả |
| Orbit/pan/zoom, reset camera, click phòng focus, click agent drawer, hover highlight, Day/Sunset/Night | ✅ | `public/js/camera.js:6,16,26` (3 theme), `:78` `fitScale()`, `:104,110` focus theo phòng; Tester đo focus Engineering đúng `(12,0,-8)`, Research `(-12,0,-8)`, Reset về `(0,0,0)` |
| Giảm chất lượng mobile/máy yếu; fallback 2D khi không WebGL | ✅ | `public/js/scene.js:57` `setPixelRatio(min(dpr, lowPower ? 1 : 2))`; `public/js/fallback2d.js` + `#map2d`; Tester kích fallback thật (nowebgl) đủ 7 phòng + 18 chip, 0 lỗi |
| HUD: agents, missions, quality TB, latency/tick, activity feed realtime | ✅ | `resources/views/index.html:60-76` (HUD 2 bên + feed); Tester đối chiếu HUD khớp API cùng thời điểm |
| Modal "Giao nhiệm vụ": tên, mô tả, priority, deadline, phòng/Auto | ✅ | `index.html:85-116` (form đủ field); submit `POST /api/missions` qua UI thật (Tester: 2 → 3 mission, lead `forge`) |
| `POST /api/missions` validate `#[laravel::input]` | ✅ | `src/http/requests/create_mission.rs` (`required`, `max_length`, `one_of`); handler `src/http/controllers/missions.rs` trả 422 envelope thống nhất sau D3 |
| Rule-based orchestration chọn Lead + Specialist | ✅ | `src/orchestrator/mod.rs` (keyword → phòng, idle lead → lead thấp progress nhất, Critical +2 specialist + Atlas); test orchestration 5/5 |
| Chu trình planning → execution → review → completed, QA loop khi confidence thấp | ✅ | `src/simulator/mod.rs` Review: `confidence >= 0.75` → completed (progress set 100), `< 0.75` → rework tối đa 2 vòng rồi `blocked`; Tester kích QA loop live (rework round 1, feed `qa_flag` đúng câu) |
| SSE thật qua broadcast, client reconnect exponential backoff | ✅ | `src/http/controllers/events.rs` (`EventStream::channel`, snapshot rồi forward bus event); `public/js/sse.js:30` backoff `min(1000 * 2^attempt, 30000)`; Tester đo live 5,2 event/s sau D2 (trước 10,6/s) |
| 9 endpoint | ✅ | `GET /up` (built-in), `/api/health`, `/api/office`, `/api/agents`, `/api/agents/{id}` (404 JSON qua `or_abort(404)`), `/api/missions`, `POST /api/missions`, `GET /api/events`, `POST /api/demo/reset` — đủ trong `src/routes/api.rs` + `src/app.rs` `.health("/up")` |
| Single binary, nhúng `resources/` + `public/` | ✅ | `src/app.rs` (`Routing::assets()` 4 namespace + `views.namespace("aot", embed!)`); Tester xác nhận độc lập ở thư mục trống chỉ có binary |
| Vanilla JS, không React/Vue/Inertia/Node build | ✅ | Không có `package.json`/`vite.config.ts` trong repo; frontend là `public/js/*.js` ES Modules thuần; `Cargo.toml` chỉ có `laravel-rust =0.1.5` + tokio/serde/tracing/uuid |
| Three.js vendor, không CDN | ✅ | `public/vendor/three/three.module.min.js` + `three.core.min.js` + OrbitControls; grep `http://|https://` trong `resources/` + `public/js` + `public/css` = 0 kết quả (trừ import map nội bộ `/vendor/…`) |
| Marketing copy | ⚠️ Đủ chất, thiếu 1 câu nguyên văn (xem R5) | "One goal. An entire AI workforce." có ở `index.html:7,39`; "Give the goal. AoT plans, coordinates and verifies." (`index.html:88`) là bản dịch câu "Giao mục tiêu…"; "plan, build and verify — live" phủ ý "Từ yêu cầu đến kết quả đã kiểm chứng" |
| Loading screen, `prefers-reduced-motion`, pause khi tab ẩn, 0 lỗi console | ✅ (trừ FPS, xem §3) | `index.html:20-26` loading + `#load-step`; `scene.js:44` reduced-motion; Tester: desktop + mobile + 2D đều `errors: []`, `failedReqs: []` sau D4 |
| `cargo fmt` / clippy 0 warning / `cargo test` 17/17 / build release | ✅ | Tester chạy lại độc lập vòng 2: fmt exit 0, clippy 0 warning, test 17/17, binary 32.710.816 byte |
| Dockerfile multi-stage + healthcheck `/up`, compose, proxy example, env | ✅ | `Dockerfile` (multi-stage, `HEALTHCHECK /up`, ARG/ENV APP_URL+APP_KEY + comment 2 failure mode), `docker-compose.yml` (`${VAR:?}` fail-fast, `config -q` exit 0), `config/nginx-caddy.example` |

## 2. Kiểm lại các điểm Tester đã soi (Reviewer xác minh độc lập bằng đọc code)

- **D1 deadline** — `src/http/requests/create_mission.rs:45-63`: tháng `1..=12`, ngày theo
  tháng, nhuận `(y%4==0 && y%100!=0) || y%400==0`, `day` trong `1..=max_day`. Đúng cả luật
  thế kỷ (1900 không nhuận, 2000 nhuận — Tester đã thử live cả hai). Handler
  `missions.rs` gọi `deadline_is_valid()` trước orchestration, trả 422 envelope
  `{"message","errors":{"deadline":[…]}}`. **Không còn lỗ hổng thực tế** (chỉ còn edge
  trivial R1 dưới đây).
- **D3 envelope 422** — `missions.rs`: cả deadline sai và room lạ đều `Ok((422, Json(...)))`
  với `errors.room_id` / `errors.deadline`, không còn `laravel::abort(422)` trần. Nhất quán
  với lỗi validation của framework.
- **D2 SSE ồn** — `src/simulator/mod.rs`: mission `Completed`/`Blocked` được `continue` bỏ
  qua ngay đầu vòng lặp; `update_mission` chỉ khi tuple
  `(status, progress, confidence, rework_rounds)` đổi, còn không thì
  `update_mission_quiet`. `set_agents_status`/`sync_agents_progress` cũng chỉ update khi
  thật sự đổi. Sửa đúng gốc; đo lại của Tester (5,2/s, completed → 0 mission-updated,
  `ticks_in_state` đóng băng) khớp code.
- **D5 Dockerfile/compose APP_URL/APP_KEY** — `Dockerfile` có ARG + ENV + comment cảnh báo
  đầy đủ 2 failure mode, không hardcode key thật (ARG trống, README dặn truyền qua `-e`);
  `docker-compose.yml` `${APP_URL:?…}` / `${APP_KEY:?…}` fail-fast. `.env.example` + README
  §Configuration ghi đủ cả hai mode + cách copy full key (`base64:` + `=` đệm). Đúng.
- **D4 favicon** — `public/favicon/favicon.svg` tự vẽ + `GET /favicon.ico` → 302 về SVG
  (`office.rs`), `<link rel="icon">` trong template. Console sạch theo Tester.
- **Cosmetic mobile/2D/seed** — `camera.js:78` `fitScale()` (portrait nhân tối đa 2.0);
  `main.js` đổi hint 2D; `simulator/mod.rs` Review-pass set `progress = 100`. Cả ba khớp
  mô tả sửa; Tester xác nhận bằng screenshot + live.

## 3. Phát hiện mới của Reviewer (không có defect chặn)

### R1 (trivial) — Năm `0000` vẫn qua deadline validation
`create_mission.rs:50`: `year = 0` → `0 % 400 == 0` → tính là năm nhuận, nên
`"0000-02-29"` (và `"0000-01-01"`) được chấp nhận. Lịch Gregory không có năm 0
(1 TCN → 1 SCN); ISO 8601 thì cho phép năm 0000. Không phải ngày người dùng thật nhập
qua `<input type="date">` (trình duyệt không cho năm 0000), không ảnh hưởng demo.
**Đề xuất (không chặn):** thêm `year >= 1` vào `deadline_is_valid()` khi nào chạm lại
file đó. Tương tự, deadline quá khứ (vd `2020-01-01`) vẫn được nhận — kế hoạch §5 chỉ
yêu cầu "chuỗi YYYY-MM-DD hợp lệ", không yêu cầu deadline phải tương lai, nên đây là
quyết định thiết kế hợp lệ, không phải lỗi.

### R2 (nhỏ) — SSE `Lagged` bỏ event im lặng, không đồng bộ lại
`src/http/controllers/events.rs:48`: `Err(RecvError::Lagged(_)) => continue` — client
lag quá 256 event (~50 giây ở 5,2 event/s) sẽ mất cập nhật mà không được snapshot lại
(snapshot chỉ gửi lúc mới kết nối; `sse.js:reconnect()` có nút bấm lại nhưng không tự
gọi khi lag). Với demo 1 tiến trình + client local thì buffer 256 là đủ rộng, thực tế
không chạm ngưỡng; HUD cũng tự hồi phục ở event tiếp theo của cùng agent/mission.
**Đề xuất (không chặn):** khi `Lagged`, gửi lại 1 snapshot (hoặc client tự `reconnect()`).
Không cần vòng sửa mới.

### R3 (nhỏ) — `.read().unwrap()` / `.write().unwrap()` trên hot path
`src/store/mod.rs:75,87,99,103,107,111,115,130,134,138,149,159,174,186` — ~14 chỗ
`unwrap()` trên `RwLock`. Nếu lock bị poison (chỉ xảy ra khi một thread panic trong lúc
giữ lock), mọi request sau đó panic theo dây chuyền. Đã soi: mọi closure trong `mutate`
chỉ làm thao tác `HashMap`/`VecDeque` không panic, và không có `panic!`/`expect` nào khác
trong `src/` (grep `unwrap()|expect(|panic!` chỉ ra các chỗ này + `seed()` `find().unwrap()`
ở `store/mod.rs:514` trên dữ liệu tĩnh an toàn). Rủi ro chỉ là lý thuyết với demo
in-memory. **Đề xuất (không chặn):** đợt sau thay bằng `unwrap_or_else(|e| e.into_inner())`
hoặc trả 500 thay vì panic.

### R4 (nhỏ) — Debug hook `window.__aotScene` / `window.__aotStore` còn sót
`public/js/main.js:89-90` — hook chỉ đọc phục vụ kiểm chứng CDP, Coder đã tự ghi trong
`thay-doi.md` là "vô hại nhưng nếu muốn sạch thì gỡ trước khi public". Đồng ý: vô hại,
không lộ secret, không ảnh hưởng người dùng. **Đề xuất:** gỡ 2 dòng này trước khi public
hoặc trước khi demo trước khách.

### R5 (nhỏ) — Marketing copy: 1/4 câu chỉ có dạng diễn đạt lại, không nguyên văn
User yêu cầu 4 câu; trong app có nguyên văn "One goal. An entire AI workforce."
(`index.html:7,39`) và bản tiếng Anh của "Giao mục tiêu…" (`index.html:88`).
Hai câu còn lại — "Từ yêu cầu đến kết quả đã kiểm chứng." và "Mỗi nhiệm vụ đều có người
chịu trách nhiệm, tiến độ và vòng QA." — chỉ được phủ bằng ý ("plan, build and verify —
live", modal/drawer hiển thị lead + progress + QA) chứ không có câu chữ tương đương
đứng riêng (vd hero sub-line). Nội dung không sai, không bịa số liệu/khách hàng — chỉ
thiếu 1 dòng copy. **Đề xuất (không chặn):** thêm 1 sub-line dưới hero, vd
"From request to verified result — every mission has an owner, live progress and a QA loop."
khi nào chạm lại template.

### R6 (nhỏ) — README chưa ghi "docker build chưa từng chạy xong"
`README.md` §Limitations (đọc hết) ghi trung thực 5 hạn chế (in-memory, rule-based không
phải AI, SSE 1 tiến trình, geometry primitive, build lần đầu lâu) — nhưng **không** ghi
2 hạn chế mà `thay-doi.md` đã ghi trung thực: (a) `docker build` chưa từng chạy xong trên
VM này (rớt ở pull image do egress, không phải lỗi Dockerfile), (b) 60 FPS desktop chưa
đo (chỉ có SwiftShader). §Deploy vẫn đưa lệnh `docker build -t aot-hq …` như hướng dẫn
bình thường, không kèm cảnh báo "chưa kiểm chứng end-to-end". Người đọc README có thể
hiểu lầm deploy đã sẵn sàng chạy ngay. **Đề xuất (không chặn):** thêm 2 dòng vào
§Limitations: "`docker build` chưa được chạy xong trên VM này (pull image bị chặn bởi
egress); 60 FPS trên GPU thật chưa đo." — sửa văn bản, không cần vòng test mới.

## 4. Đánh giá D6 — thiếu `.dockerignore` (build context 2,6 GB)

- **Xác nhận đúng:** không có file `.dockerignore`; `du -sh` repo = **2,6 GB**, hầu hết là
  `target/`; `Dockerfile` có `COPY . .` nên `docker build` sẽ gửi toàn bộ 2,6 GB làm context.
- **Không đáng chặn, vì:** (1) nó không ảnh hưởng runtime, test, hay bất kỳ gate G1–G8 nào;
  (2) `docker build` hiện tại **không chạy được trên VM này ở bước pull image** (egress chặn
  TLS, Tester thử 2 lần), tức là D6 chưa từng gây hại thực tế lần nào; (3) sửa chỉ là thêm
  1 file 3 dòng (`target/`, `.git/`, `node_modules/`) — không cần vòng test mới, làm cùng
  lúc với việc init git (xem §6). Ghi nhận là việc tiếp theo, không phải lý do giữ bản
  ở trạng thái chưa nhận.

## 5. Rủi ro còn lại (đã ghi trung thực ở `thay-doi.md` §"Chưa kiểm chứng" — Reviewer đồng ý)

1. **Docker build chưa từng thành công** (egress VM chặn pull `rust:1.99-bookworm`; các
   stage sau Dockerfile chưa được kiểm chứng). Đây là điểm mù duy nhất của G9.
2. **60 FPS desktop chưa đo** — chỉ có SwiftShader headless; GPU thật chưa đo.
3. **Deploy `example.com` / Laravel Cloud chưa làm** (Q7 — chờ user, đúng quy tắc).
4. **Chưa init git** — toàn bộ code chỉ nằm local, chưa có backup/commit nào.
5. **SSE qua reverse proxy** (`proxy_buffering off`) mới chỉ là file mẫu, chưa chạy thử sau
   Nginx/Caddy thật.
6. **Dữ liệu in-memory** — restart mất mission/history; không có DB (theo thiết kế).
7. **Simulator là 1 task duy nhất** qua `.booted()` + `OnceLock` guard — đã soi code
   (`simulator/mod.rs:spawn`): gọi 2 lần là no-op, không task leak; nhưng không có cơ chế
   dừng sạch khi shutdown (task chạy tới khi process chết — chấp nhận được cho demo,
   đã nêu trong kế hoạch R3).
8. **`State` dùng `std::sync::RwLock`, không phải `tokio::sync::RwLock`** — đã soi: lock chỉ
   giữ cho snapshot ngắn, không có `.await` trong lúc giữ lock (kiểm tra `store/mod.rs`:
   `mutate` nhận closure đồng bộ, publish diễn ra sau khi lock đã thả). Không có deadlock
   do giữ lock qua await.

Không phát hiện thêm: không hardcode secret (grep `.env` qua `.gitignore`, `Dockerfile`
ARG trống, CORS chỉ cho `APP_URL`); không URL ngoài/CDN; không React/Vue/Inertia; không
làm giả realtime (SSE thật từ broadcast bus); không tuyên bố deploy thành công ở đâu.

## 6. Việc tiếp theo đề xuất (sau khi user nhận bản)

1. **Init git + commit** (user hoặc Coder, identity toàn cục
   `KietNT <113796420+TanNhatCMS@users.noreply.github.com>` — kiểm tra `git config`
   trước khi commit): toàn bộ code hiện chỉ nằm local, chưa có backup.
2. **Thêm `.dockerignore`** (`target/`, `.git/`, `node_modules/`, `*.log`) cùng lúc commit
   trên — 1 file, không cần vòng test mới (D6).
3. **Bổ sung 2 dòng vào README §Limitations** (R6) + gỡ 2 dòng debug hook (R4) + 1 sub-line
   marketing (R5) — gộp thành 1 commit nhỏ, không cần vòng test mới.
4. **Deploy Q7 chờ user chốt host** — không tự chỉnh DNS, không tuyên bố deploy thành công
   khi chưa kiểm tra HTTP thực tế; lần đầu chạy `docker build` ở máy có egress tốt (hoặc
   kéo image bằng `crane` như quy ước VM) rồi mới kết luận Dockerfile chạy được.
5. **Đo 60 FPS trên máy có GPU thật** khi demo trước user/khách — SwiftShader không thay
   được phép đo này.
6. R1/R2/R3 để dành đợt sau — đều là cải thiện nhỏ, không ảnh hưởng bản demo hiện tại.
