# KIỂM LẠI NÂNG CẤP 0.2.0 (Tester, chặng 3/4 — 2026-12-04 ~10:15–10:40 +07)

> Kiểm chứng ĐỘC LẬP việc nâng Laravel Rust 0.1.5 → 0.2.0, theo gate U1–U9 trong
> `nang-cap-0.2.0.md` §6. CHỈ đọc/kiểm, KHÔNG sửa file nào trong `src/`,
> `resources/`, `public/` và KHÔNG sửa file nào trong `tests/`. Không commit/push,
> không deploy. Server 0.2.0 của Coder vẫn chạy suốt vòng (`http://127.0.0.1:8000`,
> pid 14551, binary `target/release/aot-hq` 32.713.776 byte, mtime 03:10 UTC);
> Tester chỉ khởi thêm 2 server tạm (production :8001, single-binary :8002) và
> kill đúng PID sau mỗi lần đo — không dùng `pkill -f` (bài học của Coder).
> Driver browser: `~/workspace/aot-tester/aot-cdp.mjs` + `aot-focus.mjs` (như vòng
> trước) + screenshot `aot-desktop.png` mới. Server đã `POST /api/demo/reset` về
> trạng thái seed trước khi bàn giao.

## PHÁN QUYẾT: 🟢 XANH — SANG REVIEWER ĐƯỢC

Tất cả gate U1–U9 đều PASS bằng bằng chứng live. 0 breaking change ảnh hưởng AoT
được xác nhận độc lập; ma trận D1/D3/D5 giữ nguyên hành vi 0.1.5 (kể cả phát hiện
D5 "local không kiểm host"). Không còn defect đỏ nào. Ghi chú mới duy nhất là
N1 (message 422 gộp nhiều lỗi) — hành vi mới của 0.2.0, không chặn, xem cuối mục.

| Gate | Kết quả | Bằng chứng ngắn |
|------|---------|-----------------|
| U1 version + lockfile | ✅ PASS | `Cargo.toml` `=0.2.0`; `Cargo.lock` 20 package `laravel-rust*` = 0.2.0, `multer` = `4.0.0-rc.1` |
| U2 `cargo test` | ✅ PASS | **17/17** (api_endpoints 5, mission_creation 4, orchestration 5, state_transition 3) |
| U3 fmt + clippy | ✅ PASS | `fmt --check` exit 0; clippy `-- -D warnings` exit 0, 0 warning |
| U4 build `--release` | ✅ PASS | Không build lại (binary Coder còn nguyên, 32.713.776 byte = đúng số Coder báo) |
| U5 9 endpoint live | ✅ PASS | `/up`, `/`, `/api/health`, `/api/office` (7 phòng), `/api/agents` (18), `/api/agents/atlas` 200, `/api/agents/nope` 404, `/api/missions`, `POST /api/missions` 201 |
| U6 ma trận D1/D3/D5 | ✅ PASS | D1: 4 deadline sai → 422, 2 đúng → 201; D3: `moon-base` → 422 kèm `errors.room_id`; D5: local 200 / production 400 (xem §U6) |
| U7 SSE | ✅ PASS | 65 event/10s lần 1, 44 event/10s lần 2 (~4,4–6,5/s; 0.1.5: 5,2/s — chênh do mission đang chạy) |
| U8 vòng đời mission | ✅ PASS | planning → execution → completed ~35s, progress 100, conf 0.85 |
| U9 browser smoke | ✅ PASS | Desktop CDP: ready, errors `[]`, failedReqs `[]`, HUD khớp API, drawer/modal/toast, focus đúng selector |

## 1. VERSION + GIT (U1)

```text
$ grep laravel-rust Cargo.toml
laravel-rust = { version = "=0.2.0", default-features = false, features = ["minijinja"] }
$ grep -c 'name = "laravel-rust' Cargo.lock   → 20 package laravel-rust* = 0.2.0
$ grep -A1 'name = "multer"' Cargo.lock      → multer 4.0.0-rc.1
$ git log -1
f7e72b8 KietNT <113796420+TanNhatCMS@users.noreply.github.com> 2026-12-04 03:12:48 +0000
"Nâng Laravel Rust 0.1.5 lên 0.2.0"
$ git status --short   → (trống — cây sạch)
```

- Author commit là **KietNT, không phải Jarvis** ✅ (đúng identity toàn cục).
- `git show --stat HEAD` gồm `Cargo.toml`, `Cargo.lock`, `README.md` + toàn bộ
  `.bangiao/` (kể cả `laravel-rust-0.2.0-docs/` — docs 0.2.0 đã lưu hồ sơ).
- Chưa push — đúng như Coder báo (không có remote, chờ user chốt tạo repo GitHub).

## 2. FMT / CLIPPY / TEST (U2–U3)

```text
$ cargo fmt --check            → FMT_EXIT=0 (sạch)
$ cargo clippy --all-targets -- -D warnings   → CLIPPY_EXIT=0 (0 warning, 0 error)
$ cargo test
  api_endpoints:     5 passed
  mission_creation:  4 passed
  orchestration:     5 passed
  state_transition:  3 passed
  Tổng: 17/17 pass, 0 fail. (lib/main/doc-tests: 0 test — như cũ.)
```

Không sửa test nào; test cũ chạy xanh nguyên vẹn trên runtime 0.2.0.

## 3. LIVE 9 ENDPOINT (U5)

Server 0.2.0 (port 8000, sau `POST /api/demo/reset`):

| Kiểm tra | Kết quả |
|---|---|
| `GET /up` | 200 |
| `GET /` | 200 |
| `GET /api/health` | 200 `{"status":"ok","version":"0.1.0","agents_total":18,...}` |
| `GET /api/office` | 200, 7 phòng |
| `GET /api/agents` | 200, 18 agent |
| `GET /api/agents/atlas` | 200 |
| `GET /api/agents/nope` | **404** |
| `GET /api/missions` | 200, 2 mission seed |
| `POST /api/missions` valid (engineering) | 201 (kiểm lại trong §U8) |
| `POST /api/demo/reset` | 200 `{"data":{"reset":true}}` |

## 4. MA TRẬN D1/D3/D5 (U6 — bắt buộc, chạy bằng curl live)

**D1 — deadline (đúng y 0.1.5):**

| Deadline | Kết quả |
|---|---|
| `2026-13-45`, `2026-02-30`, `2026-00-10`, `2026-02-29` | 422 |
| `2024-02-29`, `2026-12-31` | 201 |
| Thiếu title (chỉ có description + priority) | 422 `{"message":"The title field is required.","errors":{"title":[...]}}` — message đơn giống hệt 0.1.5 |
| Priority `Urgent` | 422 `The selected priority is invalid.` |
| Title 121 ký tự | 422 `must not be greater than 120 characters` |

**D3 — room lạ (đúng y 0.1.5):** `room_id: "moon-base"` → 422
`{"message":"The selected room is invalid.","errors":{"room_id":["The selected room is invalid."]}}`
— envelope giữ nguyên, không đổi thứ tự/shape field.

**D5 — host-check (xác nhận phát hiện của Coder, kiểm cả 2 môi trường):**

| Môi trường | Host lạ | Host đúng | `/up` Host lạ | `/` Host lạ |
|---|---|---|---|---|
| `APP_ENV=local` (server chính :8000) | 200 | 200 | 200 | 200 |
| `APP_ENV=production` (server tạm :8001, cùng APP_URL/APP_KEY) | **400** | 200 | 200 | **400** |

Kết luận: **0.2.0 không đổi hành vi host-check** — local không kiểm host, production
kiểm đúng như 0.1.5. Cảnh báo D5 trong README/Dockerfile vẫn đúng cho deploy
(`APP_ENV=production`). Không cần sửa code hay tài liệu.

## 5. SSE + VÒNG ĐỜI MISSION (U7–U8)

```text
$ curl -s -N --max-time 10 http://127.0.0.1:8000/api/events
Lần 1: 65 dòng event  | Lần 2: 44 dòng (snapshot 1, agent-updated 23, mission-updated 20)
→ ~4,4–6,5 event/s (0.1.5 sau D2: 5,2/s). Chênh lệch do số mission đang chạy lúc đo
khác nhau, không phải hồi quy D2: mission completed vẫn không broadcast mỗi tick
(đã kiểm ở 0.1.5; hành vi này nằm trong code simulator không đổi).
```

Vòng đời mission live (poll mỗi 5s, mission `m-b936be90eee24c49b153d9ea022702c9`,
room engineering):

```text
t+5s  execution  p=0   conf=0.85
t+10s execution  p=18  conf=0.90
t+15s execution  p=33  conf=0.92
t+20s execution  p=54  conf=0.90
t+25s execution  p=75  conf=0.91
t+30s execution  p=94  conf=0.86
t+35s completed  p=100 conf=0.85  (giữ 100 tới t+60s)
```

planning → execution → completed trong ~35s, progress 100. Phase `review` (2–4s)
không kịp bắt trong khoảng poll 5s (t+30 execution → t+35 completed) — giống vòng
trước, không phải lỗi; unit test `mission_flows_planning_to_completed` bao phủ
chu trình đầy đủ.

## 6. BROWSER SMOKE (U9 — CDP, Chromium headless + SwiftShader)

`aot-cdp.mjs desktop` (lần 2, đo lại đầy đủ): `ready: true`, `errors: []`,
`failedReqs: []` — console sạch hoàn toàn, favicon không lỗi. Canvas 1440×698,
scene + 18 agent. HUD khớp API cùng thời điểm: active 2/18, running 1, done 2,
quality 90%, tick 22, conn `Live`, feed 8 dòng, 7 phòng. Theme Sunset đổi
background sang `241428`. Click agent Sentinel (raycast thật): drawer mở đầy đủ.
Modal tạo mission qua UI: 3 → 4 mission, lead `forge`, toast
`Mission assigned to Engineering.`

Lưu ý đo lường (không phải lỗi app — đã xác minh bằng `aot-focus.mjs`):
- `aot-cdp.mjs` đo `roomFocus` bằng selector `#room-list button, #room-list li`
  — lần đo đầu của script chạm `<li>` thay vì `<button>` nên target đứng yên ở
  `[0,0,0]` (lỗi script test, đã gặp ở vòng 1). Đo lại bằng đúng selector
  `button[data-room]` (`aot-focus.mjs`): target tween về đúng `(12,0,-8)`
  Engineering, Reset về `(0,0,0)`, click canvas Research về `(-12,0,-8)`.
  `camAfterReset` trong lần chạy `aot-cdp.mjs` cũng chỉ là tween chưa chạy xong
  trong 1200ms dưới SwiftShader (đã biết từ vòng 1) — `aot-focus.mjs` chờ đủ lâu
  thì reset về đúng `[0,0,0]`.

## 7. SINGLE-BINARY HỒI QUY (U4 bổ sung)

Copy binary 0.2.0 sang thư mục trống `/tmp/aot-020-iso` (chỉ binary, không
`public/`/`resources/`/`.env` file, env lấy từ `.env` của dự án, port 8002):
`/` , `/api/health`, `/api/office`, `/api/agents` (18), `/api/missions`,
`/up` đều **200**. Single-binary vẫn đúng trên 0.2.0.

## 8. GHI CHÚ MỚI (không chặn)

- **N1 (nhỏ) — message 422 gộp nhiều lỗi:** khi request thiếu 2 field cùng lúc
  (vd. thiếu cả title lẫn priority), message thành
  `"The title field is required. (and 1 more error)"` thay vì chỉ câu đầu.
  Tái hiện: `POST /api/missions {"description":"x"}` → 422,
  `{"message":"The title field is required. (and 1 more error)","errors":{"title":[...],"priority":[...]}}`.
  Khi chỉ 1 lỗi, message vẫn y hệt 0.1.5 (`"The title field is required."`).
  Đây là hành vi mới của validation 0.2.0 (error aggregation), envelope
  `{message, errors}` giữ nguyên shape, client đọc `body.message` vẫn hiển thị
  được. **Không tính là defect** — ghi nhận để Reviewer biết, sửa hay không là
  quyết định về message wording, không phải lỗi chức năng.
- `docker build` và 60 FPS desktop vẫn chưa kiểm được (giữ nguyên hạn chế cũ,
  không liên quan tới nâng cấp).
- Trong lúc chạy vòng này có 1 lần `cd ~/workspace/projects/aot-hq` báo "No such
  file or directory" rồi ngay sau đó thư mục lại tồn tại — thoáng qua, không tái
  hiện, không ảnh hưởng kết quả (server vẫn sống, `/up` 200 liên tục).

## 9. TRẠNG THÁI BÀN GIAO

- Server 0.2.0 (pid 14551) vẫn chạy tại `http://127.0.0.1:8000`, đã reset về seed.
- 2 server tạm (:8001 production, :8002 single-binary) đã kill đúng PID.
- Không file nào của dự án bị Tester sửa. Driver test + screenshot mới nằm ở
  `~/workspace/aot-tester/` (ngoài repo).

---

# VÒNG KIỂM LẠI SAU SỬA (Tester, 2026-12-04 ~02:45–03:20 +07)

> Kiểm lại NGẮN sau khi Coder sửa D1–D5 + 3 cosmetic. Chỉ đọc code, KHÔNG sửa
> file nào trong `src/`, `resources/`, `public/`; cũng KHÔNG sửa file trong
> `tests/`. Không commit/push, không deploy. Server release của Coder (pid 3076)
> vẫn chạy khi Tester bắt đầu — KHÔNG phải khởi động lại.
> Driver browser: `~/workspace/aot-tester/aot-cdp.mjs`, `aot-focus.mjs`,
> `aot-retest.mjs` (như vòng trước) + screenshot `aot-mobile390.png` mới.

## PHÁN QUYẾT: 🟢 XANH — SANG REVIEWER ĐƯỢC

Cả 5 defect D1–D5 đều PASS với bằng chứng live. Không còn defect đỏ nào.
Một ghi chú mới duy nhất: **D6 (nhỏ, không chặn)** — thiếu `.dockerignore`,
build context 2,6 GB (gồm `target/`); nên thêm, nhưng `docker build` vẫn chưa
tới được bước COPY vì rớt ở pull image (giới hạn egress VM, như vòng trước).

| Defect | Kết quả | Bằng chứng ngắn |
|--------|---------|-----------------|
| D1 deadline sai lịch → 201 | ✅ **PASS** | 4 ngày sai → 422; 2 ngày đúng → 201; thêm 1900-02-29 → 422, 2000-02-29 → 201 |
| D5 Dockerfile/compose thiếu APP_URL/APP_KEY | ✅ **PASS** | Dockerfile có ARG+ENV + comment cảnh báo; compose `${VAR:?}` fail-fast; `docker compose config -q` exit 0; README + `.env.example` ghi đủ 2 failure mode |
| D3 envelope 422 lệch (room lạ) | ✅ **PASS** | `moon-base` → 422 `{"errors":{"room_id":[...]}}` |
| D2 SSE ồn ~10,6 event/s | ✅ **PASS** | 52 event/10s ≈ **5,2/s** (mission-updated 50 → 11); mission completed: 0 mission-updated, `ticks_in_state` đóng băng ở 0 |
| D4 thiếu favicon → 404 console | ✅ **PASS** | `/favicon.ico` 302, svg 200, `<link rel="icon">` có; desktop CDP `errors: []`, `failedReqs: []` |
| Cosmetic mobile 390px cắt mép phải | ✅ **PASS** | Screenshot mới: toàn bộ 7 phòng vừa khung, nhãn Engineering không còn bị cắt |
| Cosmetic hint 2D sai | ✅ **PASS** | `main.js:100-101` đổi thành "2D tactical map · Click a room…"; nhánh fallback đã chạy thật (nowebgl) |
| Cosmetic seed completed progress 88% | ✅ **PASS** | Live: cả 2 seed completed với progress **100**, `ticks_in_state` 0 |

### G3 — ✅ PASS (chi tiết)

```text
POST /api/missions deadline 2026-13-45 → 422 {"message":"The deadline is not a valid date.","errors":{"deadline":[...]}}
POST deadline 2026-02-30  → 422 (cùng envelope)
POST deadline 2026-00-10  → 422
POST deadline 2026-02-29  → 422 (2026 không nhuận)
POST deadline 2024-02-29  → 201 (lead atlas, status planning)
POST deadline 2026-12-31  → 201
Edge thêm (không có trong yêu cầu, Tester tự soi): 1900-02-29 → 422 (1900 không
nhuận — luật thế kỷ đúng), 2000-02-29 → 201 (2000 nhuận), 2026-04-31 → 422,
2026-01-00 → 422. Hàm kiểm lịch của Coder đúng cả luật nhuận thế kỷ.
POST room_id moon-base     → 422 {"message":"The selected room is invalid.","errors":{"room_id":["The selected room is invalid."]}}
POST thiếu title / priority Urgent / title 121 ký tự → vẫn 422 như vòng trước.
```

### G9 — ⚠️ PASS MỘT PHẦN (như vòng trước, phần code đã xong)

- `docker compose config -q` → exit 0. Dockerfile: `ARG APP_URL`
  (mặc định `http://127.0.0.1:8000`) + `ARG APP_KEY` (trống) → `ENV APP_URL/
  APP_KEY`, kèm comment cảnh báo đầy đủ 2 failure mode (400 toàn bộ trừ `/up`
  khi APP_URL lệch Host; 500 ở `/` khi APP_KEY thiếu/cắt ngắn), không hardcode
  key thật. Compose: `APP_URL: "${APP_URL:?…}"`, `APP_KEY: "${APP_KEY:?…}"`
  (fail fast). README §Deploy + `.env.example` ghi rõ cả hai mode + cách sinh
  key đầy đủ (`base64:` + `=` đệm cuối).
- **Single-binary kiểm lại độc lập** (binary mới 32.710.816 byte, copy sang
  `/tmp/aot-iso2` chỉ có binary, env từ `.env`): `/`, `/up`, `/api/health`,
  `/api/agents`, `/api/missions`, `/api/office`, `/vendor/three/*`,
  `/vendor/css/*`, `/vendor/js/*`, `/vendor/favicon/*` đều **200**; agents 18.
- **`docker build -t aot-hq:retest` thử lại 1 lần → FAIL ở pull image, do hạ
  tầng.** Dockerd 29.9.2 khởi động lại được qua `~/workspace/devtools/docker/
  start.sh` (socket `devtools/docker/docker.sock`; lưu ý: `start.sh` báo "chưa
  lên sau 30s" nhưng log cho thấy daemon đã init xong + API listen — check
  readiness của script dùng socket mặc định `/var/run/docker.sock`, đó là lỗi
  của script, không phải của app). Build rớt y hệt vòng trước:
  `error pulling image configuration: download failed after attempts=6:
  net/http: TLS handshake timeout` (image `rust:1.99-bookworm`, không có trong
  cache local — `docker images` chỉ có `hello-world` + `redis:7-alpine`).
  Các stage sau của Dockerfile **vẫn chưa được kiểm chứng** — giữ nguyên kết
  luận vòng trước, không đổ lỗi code.
- **D6 (mới, nhỏ, không chặn): thiếu `.dockerignore`.** `du -sh` repo = 2,6 GB
  (chủ yếu `target/`); `docker build` gửi toàn bộ context này. Dockerfile có
  `COPY . .` nên image build cũng mang thừa. Nên thêm `.dockerignore` với
  `target/`, `.git/`, `node_modules/` trước khi deploy thật. Không tính là
  defect chặn vì build chưa tới bước COPY, và không ảnh hưởng runtime.

### G5 — ✅ PASS (SSE đã bớt ồn)

```text
Sau POST /api/demo/reset, curl -N --max-time 10 /api/events:
  HTTP 200, text/event-stream, 52 event / 10s ≈ 5,2 event/s (trước: 106 / 10,6/s)
  snapshot 1, agent-updated 39, mission-updated 11, feed 1
Sau khi cả 2 seed mission completed (đợi ~50s, poll xác nhận completed/progress 100):
  5 event / 10s — snapshot 1 + agent-updated 4 (agent chuyển về idle, thay đổi
  thật), mission-updated 0. ticks_in_state của mission completed đóng băng ở 0,
  không còn trôi theo tick. D2 đã sửa đúng gốc.
```

### G6/G7 soi nhanh — ✅ PASS (kể cả favicon + mobile fit)

- **Desktop CDP** (1440×900): `errors: []`, `failedReqs: []` — **console sạch
  hoàn toàn, lỗi favicon 404 đã hết**. HUD khớp API (active/running/done/
  quality/tick/conn `Live`, feed 4 dòng, 7 phòng); canvas 1440×698, 18 agent;
  theme Sunset đổi background `241428`; click Sentinel mở drawer đầy đủ;
  modal tạo mission thật qua UI (2 → 3 mission, lead `forge`, toast
  `Mission assigned to Engineering.`).
- **Focus phòng:** lưu ý đo: `aot-cdp.mjs` đo `roomFocus` vẫn ra [0,0,0] →
  [0,0,0] — ĐÓ LÀ LỖI CỦA SCRIPT TEST (selector `#room-list button, #room-list
  li` + `.find(textContent)` trúng `<li>` trước `<button>`, đúng bẫy vòng
  trước đã ghi). Đo lại bằng `aot-focus.mjs` với đúng selector
  `button[data-room="engineering"]`: target tween dần
  [6.35,0,-4.24] → [9.94,0,-6.63] → [11.56,0,-7.7] → **[12,0,-8]** chính xác;
  click sàn phòng Research cũng về (-12,0,-8); Reset view về [0,0,0]. ✅
- **Mobile 390px** (`aot-retest.mjs`): `docW == winW == 390` (không tràn),
  canvas 390×439, SSE `Live`, `errors: []`. Screenshot `aot-mobile390.png` đã
  xem trực tiếp: toàn bộ văn phòng vừa trong khung, nhãn Engineering hiện đủ
  ở mép phải — cosmetic vòng trước đã sửa xong (fitScale ×1,41 ở 390×439).
- **Reduced-motion:** click Research → target nhảy tức thì (-12,0,-8),
  `tween: null`, `matchMedia` true. ✅
- **Fallback 2D** (`aot-cdp.mjs nowebgl`): canvas ẩn, `#map2d` hiện, đủ 7 phòng
  + 18 chip agent, toast đúng, click chip Sentinel mở drawer; `errors: []`,
  `failedReqs: []`. Hint text mới chỉ kiểm bằng code (`main.js:100-101`) +
  nhánh fallback đã chạy thật — chấp nhận, vì text được set trong cùng nhánh
  với `renderMap2D` vừa chạy.

### Hồi quy nhanh — ✅ PASS

```text
$ cargo fmt --check                                  → exit 0 (sạch)
$ cargo clippy --all-targets -- -D warnings          → 0 warning, 0 error
$ cargo test                                          → 17/17 pass
    api_endpoints 5, mission_creation 4, orchestration 5, state_transition 3
$ GET /up → 200; GET /api/health → 200 (status ok, tick tăng)
$ GET /api/agents → 18 agent
$ Vòng đời 1 mission live: POST engineering → 201 planning/forge → sau ~45s
  completed, progress 100, confidence 0.90
$ Server đã POST /api/demo/reset về trạng thái seed trước khi bàn giao
  (2 mission seed: m-seed-market execution, m-seed-homepage review).
```

### Ghi chú cho Reviewer

1. Hạn chế còn lại từ vòng trước vẫn giữ nguyên: 60 FPS desktop chưa đo được
   (chỉ có SwiftShader); deploy `example.com` / Laravel Cloud chưa làm;
   chưa init git; SSE qua reverse proxy chưa chạy thử sau Nginx/Caddy thật;
   dữ liệu in-memory (restart mất mission/history).
2. `docker build` vẫn là điểm mù duy nhất của G9 — do egress VM chặn pull
   image, không phải do Dockerfile. D6 (`.dockerignore`) là gợi ý cải thiện
   nhỏ, Reviewer/Coder có thể thêm sau mà không cần vòng test mới.

---

# KẾT QUẢ TEST — AoT: AGENT OF THINGS (chặng Tester 3/4)

> Tester kiểm chứng ĐỘC LẬP lại toàn bộ tuyên bố của Coder, không tin lời Coder.
> Thời gian test: 2026-12-04 ~00:27–01:00 +07 (tức 2026-12-03 17:27–18:00 UTC).
> Quy tắc chặng đã tuân thủ: CHỈ đọc code, KHÔNG sửa file nào trong `src/`,
> `resources/`, `public/`; cũng KHÔNG sửa file nào trong `tests/`
> (kiểm chứng bằng mtime: mọi file `src/` + `tests/` đều giữ nguyên giờ của Coder,
> không file nào mới hơn 2026-12-03 18:00 UTC). Không commit/push, không deploy.
> Driver kiểm thử browser (CDP, tự viết, không dùng code dự án) đặt ngoài repo:
> `~/workspace/aot-tester/aot-cdp.mjs`, `aot-focus.mjs`, `aot-retest.mjs`,
> `qa-watch.sh` + screenshot `aot-desktop.png`, `aot-2d.png`, `aot-mobile390.png`.

## PHÁN QUYẾT: 🔴 ĐỎ — DỪNG, CODER PHẢI SỬA

Hai gate không đạt trọn vẹn, trong đó có **1 lỗi chức năng thật ở API validation
(D1)** và **1 lỗi cấu hình deploy (D5)**. Cả hai đều nhỏ, sửa nhanh được, nhưng
không thể ghi XANH khi gate G3 ("invalid → 422") đã bị bác bỏ bằng bằng chứng live.
Coder sửa xong D1 + D3 + D4 + D5 (mục "Danh sách lỗi" bên dưới) rồi Tester chạy lại
vòng ngắn (chỉ G3 + G9) là đủ — không cần test lại toàn bộ.

| Gate | Kết quả | Ghi chú ngắn |
|------|---------|--------------|
| G1 `cargo run` → `/up` 200 | ✅ PASS | |
| G2 `cargo test` seed 18 agent / 7 phòng | ✅ PASS | 17/17, đúng từng file |
| G3 POST mission 201 + orchestration; 422 | ❌ **FAIL** | D1: deadline `2026-13-45` → **201**; D3: envelope 422 không nhất quán |
| G4 state transition + QA loop | ✅ PASS | QA rework kích được **live** (xem §G4) |
| G5 SSE `text/event-stream` thật | ✅ PASS | Nhưng ồn: **~10,6 event/s** (D2), gấp đôi Coder ước tính |
| G6 browser desktop | ✅ PASS | HUD khớp API, modal, focus phòng, drawer, theme; chỉ còn favicon 404 (D4) |
| G7 mobile + reduced-motion + fallback 2D | ✅ PASS | Cả 3 điểm Coder "chưa kiểm chứng" nay đã kiểm live và **đều pass** |
| G8 `cargo fmt --check`, clippy | ✅ PASS | 0 diff, 0 warning |
| G9 build `--release` + docker build | ⚠️ **PASS MỘT PHẦN** | Binary + single-binary ✅; `docker build` ❌ (hạ tầng, xem §G9); D5: Dockerfile thiếu APP_URL/APP_KEY |

---

## 1. KIỂM TRA LẠI TỪ ĐẦU (fmt / clippy / test / build)

```text
$ cargo fmt --check            → FMT_EXIT=0 (sạch)
$ cargo clippy --all-targets -- -D warnings   → CLIPPY_EXIT=0 (0 warning, 0 error)
$ cargo test
  api_endpoints:     5 passed (health_reports_engine_metrics, office_page_renders,
                               up_returns_200, seed_has_seven_rooms_and_eighteen_agents,
                               agents_list_and_detail)
  mission_creation:  4 passed (valid_mission_is_created_and_orchestrated,
                               auto_orchestration_picks_room_from_keywords,
                               invalid_mission_is_rejected, demo_reset_restores_seed_state)
  orchestration:     5 passed (orchestrate_auto_picks_room_from_keywords,
                               orchestrate_picks_the_room_lead,
                               critical_mission_adds_a_second_specialist_and_atlas,
                               keyword_routing_maps_to_the_right_room,
                               unknown_room_falls_back_to_keyword_room)
  state_transition:  3 passed (planning_advances_to_execution_within_a_few_ticks,
                               low_confidence_mission_reworks_then_blocks,
                               mission_flows_planning_to_completed)
  Tổng: 17/17 pass, 0 fail. (lib/main/doc-tests: 0 test — đúng như Coder báo.)
$ cargo build --release        → Finished in 3.52s (incremental, không đổi code)
  ./target/release/aot-hq = 32.684.456 byte, timestamp Dec 3 17:24 — khớp đúng số Coder báo.
```

## 2. KIỂM TRA LIVE BẰNG CURL (server release, port 8000)

Server của Coder (pid 37728) **chết giữa chừng** trong lúc test — tra log
`server-final.log` không có panic, không có dòng shutdown; kiểm tra sau đó cho thấy
**VM bị replace lúc ~17:35 UTC** (`uptime` chỉ 3 phút, `/tmp` bị dọn sạch, dockerd
chết theo). Đây là sự cố hạ tầng, KHÔNG phải lỗi app. Tester khởi động lại chính
binary release đó (`setsid nohup ./target/release/aot-hq`, pid 1803) và toàn bộ
kiểm tra dưới đây chạy trên instance này; server chạy ổn định từ đó, chịu được
probe 20 curl song song (20× 200, xem §G1).

| Kiểm tra | Kết quả |
|---|---|
| `GET /up` | 200 |
| `GET /` | 200, 5031 byte; HTML chỉ tham chiếu `/vendor/css/app.css` + `/vendor/js/main.js`, **không có URL ngoài nào** (không CDN) |
| `GET /api/health` | 200: `{"status":"ok","version":"0.1.0","uptime_s":…,"tick":…,"agents_total":18,"agents_active":…,"missions_running":…,"missions_completed":…,"avg_quality":0.9}` |
| `GET /api/office` | 200, đủ 7 phòng (research/command/engineering/creative/growth/qa/operations), mỗi phòng có màu + tọa độ + số agent (3/1/3/4/3/2/2 = 18) |
| `GET /api/agents` | 200, đúng 18 agent |
| `GET /api/agents/atlas` | 200: Atlas, Chief Coordinator, room `command`, status `idle` |
| `GET /api/agents/no-such-agent` | **404** |
| `GET /api/missions` | 200, 2 mission seed (`m-seed-market`, `m-seed-homepage`) |
| `POST /api/missions` valid "Build the checkout API" (room engineering) | **201**, lead `forge`, specialist `[orbit]`, status `planning` |
| `POST /api/missions` valid "Design the new brand kit" (auto) | **201**, room `creative`, lead `pixel`, specialist `[echo]` — auto-orchestration đúng |
| `POST` thiếu title | 422 `{"message":"The title field is required.","errors":{"title":[...]}}` |
| `POST` priority `Urgent` | 422 `The selected priority is invalid.` |
| `POST` room `moon-base` | 422, nhưng body chỉ `{"message":"Unprocessable Content"}` — xem D3 |
| `POST` deadline `tomorrow-ish` (12 ký tự) | 422 (do `max_length(10)`) |
| `POST` title rỗng `""` | 422 |
| `POST` title 121 ký tự | 422 `must not be greater than 120 characters` |
| `POST` deadline **`2026-13-45`** | ❌ **201 — mission được tạo, room `qa`, lead `sentinel`** — xem D1 |
| `POST /api/demo/reset` | 200 `{"data":{"reset":true}}`; missions về lại 2 seed; `uptime_s`/`tick` reset về ~2 |

### G1 — PASS. G2 — PASS.

### G3 — ❌ FAIL (D1 + D3)

**D1 — Deadline chỉ validate hình dạng, không validate lịch (lỗi chức năng).**
Tái hiện:
```bash
curl -s -w '\nHTTP %{http_code}\n' -X POST http://127.0.0.1:8000/api/missions \
  -H 'Content-Type: application/json' \
  -d '{"title":"Test","description":"x","priority":"Normal","deadline":"2026-13-45"}'
# → HTTP 201, mission tạo thành công với deadline "2026-13-45" (tháng 13, ngày 45)
```
Nguyên nhân (đọc code, không sửa): `CreateMissionInput::deadline_is_valid()`
(`src/http/requests/create_mission.rs`) chỉ kiểm tra độ dài 10 + dấu `-` ở vị trí
4, 7 + còn lại là chữ số — tháng 13 / ngày 45 vẫn qua. Handler
(`src/http/controllers/missions.rs`) CÓ gọi hàm này, nhưng hàm không đủ mạnh.
Ke-hoach §5 yêu cầu deadline là chuỗi `YYYY-MM-DD` được validate — `2026-13-45`
không phải ngày hợp lệ. Tuyên bố "invalid deadline → 422" của Coder chỉ đúng với
trường hợp deadline dài quá 10 ký tự, chưa bao quát ngày sai lịch. **Sửa gợi ý:**
trong `deadline_is_valid()` kiểm tra thêm tháng 01–12, ngày 01–31 (tốt nhất kiểm tra
số ngày theo tháng, gồm cả 2026-02-30).

**D3 — Envelope lỗi 422 không nhất quán (nhỏ).**
Room không tồn tại trả `{"message":"Unprocessable Content"}` (do `laravel::abort(422)`
không kèm body), trong khi các lỗi validation khác trả
`{"message":…,"errors":{…}}`. Client (modal trong `hud.js`) đọc `body.message`
trước nên vẫn hiển thị được, nhưng envelope lệch chuẩn chung. **Sửa gợi ý:** trả
422 kèm `errors: {room_id: [...]}` giống các lỗi kia (hoặc chấp nhận và ghi rõ).

### G4 — ✅ PASS (state transition + QA loop, cả unit lẫn live)

Vòng đời mission live (1 mission, poll mỗi 5s):
```text
t+5s  execution  p=9   conf=0.84
t+15s execution  p=41  conf=0.84
t+30s execution  p=84  conf=0.94
t+35s review     p=100 conf=0.95
t+40s completed  p=100 conf=0.95
```
planning → execution → review → completed trong ~40s, đúng thiết kế.

**QA loop kích được live** (8 mission Normal cùng lúc, 7 phòng + 1 trùng):
- `QA probe design gamma` (Creative, Pixel): review lần 1 confidence < 0.75 →
  feed xuất hiện đúng câu `{"kind":"qa_flag","message":"Sentinel asked for fixes
  on QA probe design gamma (rework round 1)."}` → quay lại execution → review
  lần 2 → completed với `rework_rounds: 1`, `confidence: 0.75` (đúng ngưỡng
  `>= 0.75` thì pass). 7 mission còn lại completed `rework_rounds: 0`.
- Nhánh "rework 2 vòng → blocked" KHÔNG kích được live (hiếm theo thiết kế) —
  chỉ có unit test `low_confidence_mission_reworks_then_blocks` bao phủ; chấp nhận
  được, ghi nhận rõ ở đây chứ không bịa là đã kích live.
- Trong lúc chạy: `agents_active` lên tới 14, `missions_running` 9 — HUD/health
  phản ánh đúng.

### G5 — ✅ PASS (SSE thật, nhưng ồn — D2)

```text
$ curl -s -N --max-time 10 http://127.0.0.1:8000/api/events
HTTP 200, content-type text/event-stream, 318 dòng / 10s = 106 event
  event: snapshot         1
  event: agent-updated   54
  event: mission-updated 50
  event: feed             1
```
Snapshot đầu chứa đủ 18 agent + missions + feed; sau đó event đổi trạng thái thật
từ broadcast bus (đã thấy Forge/Pixel `working`, progress tăng 8 → 14 trong
snapshot). **D2 — SSE ồn hơn Coder báo:** đo được **~10,6 event/s**, không phải
"~2–5 event/s". Nguyên nhân (đọc code `simulator/mod.rs` + `store/mod.rs`):
`tick_once` gọi `update_mission()` cho MỌI mission mỗi tick, kể cả mission đã
`completed`/`blocked` (chỉ tăng `ticks_in_state` + `updated_at`), và
`update_mission` luôn `publish(MissionUpdated)`. Bằng chứng: mission completed vẫn
có `ticks_in_state` tăng (87 → 130) và `updated_at` trôi theo từng giây. Client xử
lý được (HUD vẫn mượt), nhưng đây là lãng phí băng thông + render thừa. **Sửa gợi
ý:** chỉ publish `MissionUpdated` khi `status`/`progress`/`confidence` đổi đáng kể
(hoặc bỏ qua mission completed/blocked ở `tick_once`).

### G6 — ✅ PASS (browser desktop, Chromium headless + SwiftShader, CDP)

Công cụ: Chrome `chromium-1234` (Playwright cache) + script CDP tự viết
(`~/workspace/aot-tester/aot-cdp.mjs`), viewport 1440×900. Kết quả:
- App ready, canvas 1440×698, `__aotScene` tồn tại, 18 agent trong store.
- HUD khớp API cùng thời điểm: active `0/18`, running `0`, done `2`, quality
  `90%`, tick `108` (API tick `112` sau đó 4s — khớp), conn `Live`, feed 6 dòng,
  7 phòng. Screenshot `aot-desktop.png` đã xem trực tiếp: văn phòng isometric
  sạch, 7 phòng có màu + biển tên + bàn/màn hình, HUD 2 bên gọn.
- Theme Sunset: `scene.background` đổi sang `241428` ✅; về Night lại bình thường.
- Click agent (Sentinel) bằng tọa độ màn hình tính từ camera (đường raycast thật):
  drawer mở, đầy đủ tên/vai trò/trạng thái/tiến độ/quality/confidence/phòng/task/ID.
- Modal "Assign mission" mở, điền form qua UI, submit → mission mới tạo thật
  (2 → 3 mission, lead `forge`), toast `Mission assigned to Engineering.`,
  camera focus về phía Engineering.
- Nút Reset view: camera quay về home (target → `[0,0,0]`).
- Focus phòng qua nút room-list: target tween về đúng `(12, 0, -8)` = tâm phòng
  Engineering; click trực tiếp lên sàn phòng Research trong canvas cũng focus đúng
  về `(-12, 0, -8)` (đường raycast thật). Lưu ý: lần đo đầu của Tester click nhầm
  `<li>` thay vì `<button data-room>` nên target đứng yên — đó là lỗi của script
  test, KHÔNG phải lỗi app; đo lại bằng đúng selector thì pass (xem
  `aot-focus.mjs`).
- Tween camera chậm hơn 0,9s danh nghĩa khi chạy SwiftShader: do `dt` bị clamp
  `Math.min(getDelta(), 0.05)` trong `scene.js` — trên máy thật 60 FPS thì đủ
  0,9s; đây là hành vi có chủ đích (chống nhảy khung), không tính là lỗi.
- Console: **chỉ 1 lỗi duy nhất — `favicon.ico` 404** (xem D4). Không có page
  exception, không có request 4xx/5xx nào khác.

**D4 — Thiếu favicon (nhỏ, nhưng phá mục tiêu "0 lỗi console").**
`GET /favicon.ico` → 404, hiện thành `LOG.ERROR` trong console ở mọi lần tải trang.
**Sửa gợi ý:** thêm file favicon (SVG inline hoặc file tĩnh) + `<link rel="icon">`.

### G7 — ✅ PASS (cả 3 điểm Coder thừa nhận chưa kiểm chứng, nay kiểm live xong)

- **Mobile 390px** (emulation thật qua `Emulation.setDeviceMetricsOverride`,
  vì headless Chrome kẹp chiều rộng cửa sổ tối thiểu 500px):
  `documentElement.scrollWidth == innerWidth == 390`, không tràn ngang; canvas
  390×439 render 3D; SSE `Live`. Screenshot `aot-mobile390.png` đã xem: layout
  xếp dọc gọn. Cosmetic: ở 390px khung camera mặc định cắt mất mép phải văn phòng
  (nhãn Engineering bị cắt nửa) — nên zoom-out/fit khung mặc định trên màn hẹp
  (xem "Cosmetic" cuối file).
- **Fallback 2D** (ép `getContext('webgl2'/'webgl')` trả `null` trước khi app load):
  canvas ẩn, `#map2d` hiện, đủ **7 phòng + 18 chip agent**, toast
  `3D is unavailable here — showing the 2D tactical map.`; click chip Sentinel mở
  drawer đầy đủ. Screenshot `aot-2d.png` đã xem. ✅ (Lần đầu fallback được kích
  hoạt thật.)
- **prefers-reduced-motion** (Chrome `--force-prefers-reduced-motion`):
  `matchMedia` = true; `__aotScene.reducedMotion`, `cameraRig.reducedMotion`,
  `agents.reducedMotion` đều true; click nút Research → camera **nhảy tức thì**
  tới `(-12, 0, -8)` với `tween: null` (không tween). ✅

### G8 — ✅ PASS. G9 — ⚠️ PASS MỘT PHẦN

- `cargo build --release`: xong (3,52s incremental), binary 32.684.456 byte.
- **Single-binary: XÁC NHẬN ĐÚNG** (kiểm độc lập, thư mục trống `/tmp/aot-iso`
  chỉ chứa binary, không `public/`, không `resources/`, không `.env`):
  với env đầy đủ (`APP_URL` + `APP_KEY` đầy đủ) → `/`, `/vendor/three/*`,
  `/vendor/css/*`, `/vendor/js/*`, `/api/health`, `/api/agents` (18),
  `/api/missions`, `/api/office` đều 200. Lưu ý: lần thử đầu của Tester bị 400
  toàn bộ do tự cắt ngắn APP_KEY (lấy bằng `cut -d= -f2` làm mất ký tự `=` đệm
  cuối base64 — key 51 ký tự bị cắt còn 50) — đó là lỗi của phép thử, không phải
  lỗi app; đã cô lập biến số và xác nhận lại (xem D5).
- **D5 — Dockerfile thiếu APP_URL/APP_KEY, deploy sẽ 400/500 (lỗi cấu hình).**
  Bằng chứng cô lập trên binary tách biệt:
  - Đủ key (51 ký tự) + KHÔNG có APP_URL → mọi route (kể cả `/api/health`) **400
    Bad Request** trần, không kèm message; chỉ `/up` còn 200.
  - Đủ key + `APP_URL=http://127.0.0.1:8001` → tất cả 200.
  - Key cắt ngắn (50 ký tự) + đủ APP_URL → `/api/health` 200 nhưng `/` **500**.
  - Host khác APP_URL (`Host: example.com`, `Host: example.com`) → **400**.
  Kết luận: framework kiểm tra Host theo APP_URL. `Dockerfile` hiện chỉ set
  `APP_ENV/SERVER_HOST/SERVER_PORT`, KHÔNG set APP_URL/APP_KEY; `docker-compose.yml`
  lấy `.env` (trong đó `APP_URL=http://127.0.0.1:8000`) — container chạy với env
  đó sẽ 400 mọi request có Host khác `127.0.0.1:8000`, tức là cả domain thật
  `example.com` lẫn `localhost:8000` qua reverse proxy. **Sửa gợi ý (Coder):**
  thêm `APP_URL` (trỏ đúng host public khi deploy) + `APP_KEY` vào `Dockerfile`
  (dạng `ARG`/`ENV` có giá trị mặc định an toàn hoặc ghi rõ bắt buộc truyền qua
  `docker run -e` / compose `environment:`), và ghi rõ trong README + `.env.example`
  rằng thiếu/sai APP_URL thì app 400 toàn bộ trừ `/up`.
- **`docker build`: FAIL — do hạ tầng, không phải do code.**
  Đã thử 2 lần (trước và sau VM restart), dockerd 29.9.2 tự khởi động được (cần
  thêm `~/workspace/devtools/docker` vào PATH để có `runc`, nếu không dockerd
  chết ở bước init buildkit). Cả 2 lần đều rớt ở bước pull base image:
  `error pulling image configuration: download failed after attempts=6:
  net/http: TLS handshake timeout` (image `rust:1.99-bookworm`, không có trong
  cache local — `docker images` chỉ có `hello-world` + `redis:7-alpine`).
  Thử `crane pull` cũng chết giữa chừng (file tar dừng ở 304MB rồi mất khi VM
  restart). Đây là giới hạn egress đã biết của VM, không kết luận được gì về
  chất lượng Dockerfile ngoài bước pull; các stage sau của Dockerfile
  **chưa được kiểm chứng**. Ghi nhận đúng như vậy, không đổ lỗi cho Coder.

---

## 3. DANH SÁCH LỖI (Coder sửa — theo thứ tự ưu tiên)

| # | Mức | Lỗi | Tái hiện | Sửa gợi ý |
|---|-----|-----|----------|-----------|
| D1 | **Chặn** | Deadline ngày sai lịch vẫn được tạo mission (`2026-13-45` → 201) | `POST /api/missions` với `"deadline":"2026-13-45"` | `deadline_is_valid()` kiểm tra tháng 01–12, ngày hợp lệ theo tháng (gồm 29/02) |
| D5 | **Chặn (deploy)** | Dockerfile/compose không set APP_URL/APP_KEY → container 400 toàn bộ (trừ `/up`) hoặc 500 ở `/` | Chạy binary tách biệt không có APP_URL, hoặc `Host` khác APP_URL | Thêm APP_URL + APP_KEY vào Dockerfile/compose + ghi rõ trong README/`.env.example` |
| D3 | Nhỏ | Envelope 422 lệch nhau: room lạ chỉ có `{"message":"Unprocessable Content"}` | `POST` với `"room_id":"moon-base"` | Trả 422 kèm `errors.room_id` như các lỗi validation khác |
| D2 | Nhỏ | SSE ~10,6 event/s; mission completed vẫn broadcast mỗi tick | `curl -N /api/events` 10s → 106 event; `ticks_in_state` của mission completed vẫn tăng | Chỉ publish khi status/progress/confidence đổi đáng kể; bỏ qua mission completed/blocked trong `tick_once` |
| D4 | Nhỏ | Thiếu favicon → 404 + 1 lỗi console mỗi lần tải trang | Mở `/` trong browser, xem console | Thêm favicon + `<link rel="icon">` |
| — | Cosmetic | Mobile 390px: khung camera mặc định cắt mép phải văn phòng | Screenshot `aot-mobile390.png` | Fit/zoom-out camera mặc định khi viewport hẹp |
| — | Cosmetic | Ở chế độ fallback 2D, thanh hint vẫn ghi "Drag to orbit · Scroll to zoom" | Screenshot `aot-2d.png` | Đổi hint theo chế độ 2D |
| — | Cosmetic | Mission seed "Homepage refresh QA pass" completed nhưng progress chỉ 88% | `GET /api/missions` sau reset | Seed progress = 100 cho mission completed (hoặc ghi chú là cố ý) |

## 4. NHỮNG GÌ ĐÃ ĐƯỢC XÁC NHẬN THÊM (đóng các mục "chưa kiểm chứng" của Coder)

1. Fallback 2D: kích hoạt thật và dùng được (G7 ✅).
2. prefers-reduced-motion: bật thật, pulse/tween tắt, focus nhảy tức thì (G7 ✅).
3. Docker build: đã thử chạy 2 lần — rớt ở pull image do TLS timeout của VM,
   không phải do Dockerfile sai cú pháp (G9, xem §G9).
4. Single-binary: xác nhận đúng với env đầy đủ; đồng thời phát hiện D5.
5. SSE ồn: đo thật 10,6 event/s (D2), cao hơn con số "~2–5/s" Coder ước tính.
6. 60 FPS desktop: **chưa đo được** — chỉ có SwiftShader (software GL) trong
   headless; trên máy có GPU thật vẫn chưa đo. Giữ nguyên là hạn chế.
7. Deploy `example.com` / Laravel Cloud: chưa làm (đúng Q7 — chờ user).

## 5. TRẠNG THÁI BÀN GIAO

- Server release Tester khởi động lại (pid 1803) vẫn đang chạy tại
  `http://127.0.0.1:8000`, đã `POST /api/demo/reset` về trạng thái seed trước khi
  viết file này (2 mission seed đang chạy lại vòng đời).
- Dockerd 29.9.2 vẫn đang chạy (socket
  `~/workspace/devtools/docker/docker.sock`); image `aot-hq:test` chưa build được.
- Không file nào của dự án bị Tester sửa (xem đầu file). Driver test + log +
  screenshot của Tester nằm ở `~/workspace/aot-tester/` (ngoài repo).
