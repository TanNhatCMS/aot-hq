# KẾ HOẠCH NÂNG CẤP — AoT: Laravel Rust 0.1.5 → 0.2.0

> Planner — chặng 1/4, dây chuyền 4 chặng (user chốt 2026-11-27).
> Dự án: `~/workspace/projects/aot-hq/` — app đã CHOT ở 0.1.5 (`cargo test` 17/17,
> binary release 32,7 MB, server đang chạy `http://127.0.0.1:8000`).
> Ngày khảo sát: 2026-12-04. Chỉ lập kế hoạch — **không sửa code, không chạy
> `cargo update`/`cargo build`, không commit/push**.

---

## CÂU HỎI CÒN BỎ NGỎ

| # | Câu hỏi | Coder tự quyết? | Ghi chú |
|---|---------|-----------------|---------|
| Q1 | **Nếu `cargo update` kéo thêm dep lạ hoặc build lỗi ở crate không liên quan (vd. `multer 4.0.0-rc.1`)?** | ✅ TỰ QUYẾT: thử sửa nhỏ theo lỗi compiler; kẹt > 30 phút thì **dừng, giữ nguyên 0.1.5** và ghi rõ vào `thay-doi.md`, không downgrade tay từng dep, không sửa `Cargo.lock` bằng tay | Facade 0.2.0 pin `multer = "=4.0.0-rc.1"` (pre-release) — xem R3 |
| Q2 | **Nâng lên 0.2.0 hay chỉ lên 0.1.6 (patch, zero breaking)?** | ✅ KHÔNG CẦN HỎI: user đã chốt **0.2.0**; 0.1.6 chỉ là **fallback** nếu 0.2.0 thất bại (xem §5) | 0.1.6 đã có trên crates.io, không yanked |
| Q3 | **Có nâng toolchain Rust không?** | ✅ TỰ QUYẾT: **KHÔNG nâng**. 0.2.0 yêu cầu `rust_version = "1.99"` (đã kiểm chứng trong index + mọi sub-crate), máy đang có Rust 1.99.0 — đủ | Nếu `cargo build` báo thiếu feature rustc mới hơn (không có bằng chứng nào cho thấy vậy) thì dừng hỏi user |
| Q4 | **Server release 0.1.5 đang chạy thì xử lý sao?** | ✅ TỰ QUYẾT: để nguyên trong lúc nâng cấp; chỉ dừng server cũ + chạy binary 0.2.0 mới **sau khi** `cargo test` xanh và kiểm live xong | Không restart server giữa chừng để "thử" khi test chưa xong |
| Q5 | **Có init git + commit sau khi nâng cấp không?** | ⛔ **PHẢI DỪNG HỎI USER** — repo AoT **chưa init git** (Reviewer đã xác nhận 04/12). Không tự init/commit/push | Reviewer lần trước đề xuất init git + commit bằng identity KietNT, nhưng đó là việc riêng cần user chốt |
| Q6 | **Nếu 0.2.0 có breaking change ngoài upgrade guide mà compiler bắt được?** | ✅ TỰ QUYẾT theo compiler, ghi vào `thay-doi.md`. Nhưng nếu breaking change làm **đổi hành vi runtime** (envelope 422, SSE, host-check) mà không có cách sửa sạch → **dừng, báo Tester/Reviewer**, không tự chế workaround | Ví dụ: `ProjectContext::field_path` đã bị gỡ (xem §3) nhưng AoT không dùng tới — không ảnh hưởng |

---

## 1. KẾT QUẢ KHẢO SÁT (đã kiểm chứng 2026-12-04 ~03:00 +07)

### 1.1. Version chốt: `laravel-rust =0.2.0`

| Hạng mục | Kết quả |
|---|---|
| 0.2.0 trên crates.io | ✅ **Tồn tại, không yanked**, publish `2026-12-03T17:43:18Z` (mới 1 ngày). `cargo search laravel-rust` → `laravel-rust = "0.2.0"` |
| Cache local | ❌ **Chưa có** `.crate` 0.2.0 nào (chỉ có 0.1.4/0.1.5). Coder **cần mạng** để fetch — mạng crates.io đã kiểm chứng OK hôm nay (`cargo search`, `cargo update` index, tải 8 crate từ `static.crates.io` đều thành công) |
| `cargo update -p laravel-rust --precise 0.2.0 --dry-run` | Lỗi **chỉ vì pin `=0.1.5`** trong `Cargo.toml` (`candidate versions found which didn't match: 0.2.0`) — chứng tỏ index đã biết 0.2.0; sửa pin rồi chạy lại mới có tác dụng. `cargo update --dry-run` với pin cũ: `Locking 0 packages` (không đổi gì — đúng như dry-run) |
| Tất cả sub-crate 0.2.0 | ✅ Đủ: core, http, macros, http-macros, validation-macros, console, events, cache, client, database, queue, redis, search, reverb, schedule, workflow, notifications, feature, database-macros, model-macros, queue-macros, macro-support — đều có 0.2.0, không yanked, `rust_version = "1.99"` |
| `multer` | ⚠️ Facade 0.2.0 đổi `multer = "3"` → **`=4.0.0-rc.1`** (pre-release). Đã kiểm chứng `4.0.0-rc.1` có trên crates.io. AoT không dùng upload, nhưng nó vẫn nằm trong resolve graph — xem R3 |
| axum / axum-core | Không đổi: `axum ^0.8`, `axum-core 0.5` |
| Rust toolchain | `rustc 1.99.0` — **đạt** yêu cầu `1.99` của 0.2.0, không cần nâng |
| Feature `minijinja` | ✅ Vẫn tồn tại trong 0.2.0 (`minijinja = ["dep:minijinja", "laravel_http/minijinja", ...]`; default vẫn `["inertia", "minijinja"]`). AoT dùng `default-features = false, features = ["minijinja"]` — giữ nguyên dòng này, chỉ đổi version |
| 0.1.6 | Tồn tại, không yanked — patch release, theo UPGRADE.md thì **không cần sửa app**. Chỉ dùng làm fallback |

### 1.2. Nguồn changelog đã đọc

- **Chính thức, đáng tin nhất:** `docs/upgrade.md` trong chính crate 0.2.0 (đã tải về
  `/tmp/lr02/x/laravel-rust-0.2.0/docs/upgrade.md`) — ghi đúng 1 breaking API change + 4 behavioral change (xem §2).
- **Bản crawl local `~/workspace/projects/laravel-docs-rust/`:** ❌ **vẫn là 0.1.x** —
  crawl ngày 2026-12-02, trước khi 0.2.0 publish (2026-12-03 17:43 UTC); file
  `docs/upgrade.md` local **không có mục v0.2.0**. Coder **không dùng bản crawl này** cho đợt nâng cấp.
- **Bản tham khảo thay thế:** docs trong crate 0.2.0 đã tải (`/tmp/lr02/x/laravel-rust-0.2.0/docs/`,
  toàn bộ `docs/*.md` đều đã cập nhật cho 0.2.0). ⚠️ `/tmp` là ephemeral — VM replace sẽ mất.
  Coder tự lấy lại bằng lệnh ở §4 bước 0, hoặc copy vào `.bangiao/` nếu muốn giữ làm hồ sơ.
- GitHub `laravel/rust` (5 release, 5 tag) + `docs.rs/crate/laravel-rust/0.2.0`: không có
  changelog chi tiết hơn `docs/upgrade.md` — không cần đọc thêm.

---

## 2. BREAKING CHANGES CHÍNH THỨC (từ `docs/upgrade.md` v0.2.0)

### 2.1. Breaking API duy nhất — KHÔNG ảnh hưởng AoT

**`laravel::db::migrations!` đổi từ expression-position sang module-level declaration:**

```rust
// Trước (0.1.x) — AoT KHÔNG dùng
.with_migrations(laravel::db::migrations!("database/migrations"))
// Sau (0.2.0)
laravel::db::migrations!(fn migrations = "database/migrations");
.with_migrations(migrations())
```

- Lý do: để rust-analyzer index được migration files (hết lỗi `E0583`).
- `laravel::db::schema!("database/schema")` **không đổi**.
- **Ảnh hưởng AoT: KHÔNG.** Đã grep toàn bộ `src/`, `tests/`: AoT không có chuỗi
  `migrations!`, không gọi `.with_migrations()`, không bật feature `database-*`,
  không có thư mục `database/migrations`. Coder không cần sửa gì ở mục này.

### 2.2. Behavioral changes — KHÔNG ảnh hưởng AoT

| Thay đổi | Ảnh hưởng AoT |
|---|---|
| **Sticky DB connections mặc định `true`** (đọc từ writer sau khi ghi; `first_or_create`/`update_or_create` pin lookup về writer) | Không — AoT không có DB |
| **Zero `Decimal` giữ scale khi hiển thị/serialize** (`0.00` thay vì `"0"`) | Không — AoT không dùng `Decimal` (domain chỉ dùng `f32`/`u8`/`String`); đã kiểm chứng bằng diff `core/src/numeric.rs` — chỉ đổi nhánh `is_zero()` |
| **JSON key byte budget = 10 × `LimitBody`** (20 MB ở limit mặc định 2 MB; vượt → `413`; validation error payload cap 256 KB + tối đa 1.000 field) | Không thực tế — body mission của AoT chỉ vài trăm byte; error payload chỉ vài field. Ghi nhận để Tester biết có giới hạn mới này |
| **DB queue `jobs` index đổi thành `(queue, id)`** (optional migration) | Không — AoT không dùng queue |

**Kết luận §2: 0 breaking change chính thức ảnh hưởng AoT.**

---

## 3. KIỂM CHỨNG BẰNG DIFF SOURCE 0.1.5 → 0.2.0 (bằng chứng mạnh nhất)

Đã tải 8 crate 0.2.0 từ `static.crates.io` về `/tmp/lr02/` và diff với source 0.1.5
trong registry (`~/.cargo/registry/src/...-0.1.5`). Kết quả: **phạm vi thay đổi src rất hẹp**.
Mọi API AoT dùng đều đã đối chiếu từng cái:

### 3.1. Không đổi (diff trống) — an toàn

| API AoT dùng | Vị trí 0.2.0 | Trạng thái |
|---|---|---|
| `EventStream::channel`, `Event::new`, `.without_end_event()` (SSE) | `laravel-rust-http/src/http/sse.rs` (+ `streamed.rs`) | **Không đổi 1 dòng** |
| Routing: `route.get/post`, `route.view`, path param `{id}` | `laravel-rust-http/src/routing/*` | **Không đổi** |
| `Routing::assets()`, `.health("/up")` | `src/routing/files.rs:56,72` | Còn nguyên, cùng chữ ký |
| `views.namespace("aot", laravel::embed!(...))`, `view("aot::index", …)` | `src/view/config.rs:60` | Còn nguyên |
| `Application::configure()`, `.with_routing()`, `.with_services()`, `.with_views()`, `.booted()` | `src/foundation/mod.rs:592` | Chỉ đổi **doc comment** (ví dụ `migrations!`) — không đổi chữ ký |
| `app.singleton(...)`, `Inject<State>` | `src/container/registrar.rs:584`, `core/src/container/mod.rs:271` | Còn nguyên |
| `laravel::abort(422)`, `or_abort(404)`, `Redirect::to(...)`, `Json(...)` | `core/src/error.rs:694` | Còn nguyên |
| `Allowed::only([...])` / `Cors` | `core/src/config/cors.rs` | **File giống hệt 0.1.5** (`diff` trống) |
| `#[laravel::test]` harness (`app::testing`) | facade `src/testing.rs` | **Không đổi** |
| `#[laravel::query]` (`Query<T>`) | http-macros (chỉ đổi `Cargo.toml`) | Không đổi codegen |

### 3.2. Có đổi nhưng chỉ là refactor nội bộ — không đổi public API AoT dùng

**Validation (`laravel-rust-http/src/validation/*` + `validation-macros`):** refactor lớn
nội bộ — `WalkPath` thay cho tham số `prefix`/`parent_segments`, `DecodeMode`
(`SingleError`/`AllErrors`/`RecoverValue`), đếm byte lỗi. Nhưng:
- `InvalidInput` giữ nguyên JSON shape (`#[serde(transparent)]`, field `bytes` mới có
  `#[serde(skip)]` nên không lọt ra response); `Debug`/`PartialEq`/`Eq` chuyển từ derive
  sang impl tay — ngữ nghĩa giữ nguyên.
- `#[laravel::input]` + `#[validate(anyone)]` + `one_of(...)`: codegen trong
  `validation-macros/src/validation/mod.rs` đổi **đồng bộ** với trait `Project::project`
  (bỏ tham số `path`) — macro và runtime cùng version nên code sinh ra vẫn khớp.
  **Coder không sửa gì ở `CreateMissionInput`.**
- Một pub helper bị gỡ: `ProjectContext::field_path(prefix, name)` (và re-export trong
  `laravel::validation::__private`). AoT **không dùng** `ProjectContext`/`field_path` trực
  tiếp (đã grep: AoT chỉ dùng `#[laravel::input]`, `Valid`, `Query`, `Inject`, `abort`,
  `or_abort`, `Redirect`, `Json`, `view`, `EventStream`). Không ảnh hưởng.
- ⚠️ **Cần Tester soi lại hành vi:** refactor validation chạm đúng đường xử lý lỗi 422 —
  envelope `{"message", "errors"}` phải giữ nguyên (D3 đã sửa ở 0.1.5), thứ tự field,
  date rule. Compiler không bắt được đổi hành vi — chỉ test live bắt được (xem gate §6).

**Middleware (`http/middleware/*`):**
- `limits.rs`: thêm JSON key budget (đã nêu §2.2) + hàm `json_keys_too_large` → `413`.
  `LimitBody` mặc định vẫn 2 MB — không đổi.
- `proxies.rs`: `TrustProxies::All` (`"*"`) giờ chỉ trust **proxy gọi trực tiếp** thay vì
  mọi proxy trong chuỗi `X-Forwarded-For` (client IP báo về đổi từ địa chỉ xa nhất sang
  địa chỉ gần caller nhất). AoT **không cấu hình `TrustProxies`**, không dùng client IP.
  Ảnh hưởng: không. Nhưng Coder **phải kiểm lại ma trận D5** (APP_URL host-check → 400)
  trên 0.2.0, vì host-check và proxy đều nằm trên đường request vào.
- `input.rs`, `pipeline.rs`, `request.rs`, `upload.rs`: đổi nội bộ theo JSON key budget
  (`from_raw_json` đếm key bytes, `parse_json_body` trả thêm byte count). Không đổi API
  handler nhận được.

**Facade (`laravel-rust/src/*`):** chỉ 4 file đổi — `container/registrar.rs`,
`db/mod.rs`, `foundation/mod.rs`, `validation/mod.rs` — toàn bộ là **doc comment +
`migrations!`** (xem §2.1) và 1 dòng doc về `db::Json`. Không đổi chữ ký nào AoT dùng.

**Core:** `config/database.rs` (sticky `false` → `true`) + `numeric.rs` (Decimal zero scale)
— cả hai đã nêu §2.2, AoT không dùng.

### 3.3. Tóm tắt: số breaking change ảnh hưởng AoT = 0

| Loại | Số lượng |
|---|---|
| Breaking API chính thức (upgrade guide) ảnh hưởng AoT | **0** (1 cái duy nhất là `migrations!`, AoT không dùng) |
| Public API AoT dùng bị gỡ/đổi chữ ký | **0** (chỉ `ProjectContext::field_path` bị gỡ — AoT không dùng) |
| Behavioral change có thể chạm tới AoT | **0 trực tiếp**; 2 cái cần kiểm lại bằng test live: envelope 422 sau refactor validation, host-check 400 sau đổi proxies |

---

## 4. THỨ TỰ TRIỂN KHAI (Coder làm theo đúng thứ tự)

**Bước 0 — Lấy lại tài liệu tham khảo 0.2.0** (do `/tmp/lr02` có thể mất sau VM replace):
```bash
mkdir -p /tmp/lr02 && cd /tmp/lr02
for c in laravel-rust laravel-rust-core laravel-rust-http laravel-rust-macros \
         laravel-rust-http-macros laravel-rust-validation-macros laravel-rust-console \
         laravel-rust-events; do
  curl -fsSL "https://static.crates.io/crates/$c/$c-0.2.0.crate" -o "$c-0.2.0.crate"
  mkdir -p "x/$c-0.2.0" && tar xzf "$c-0.2.0.crate" -C "x/$c-0.2.0" --strip-components=1
done
# Docs 0.2.0: /tmp/lr02/x/laravel-rust-0.2.0/docs/ (đặc biệt docs/upgrade.md)
# Đối chiếu: diff -rq ~/.cargo/registry/src/*/laravel-rust-http-0.1.5/src /tmp/lr02/x/laravel-rust-http-0.2.0/src
```
Nếu muốn giữ hồ sơ lâu dài thì copy `x/laravel-rust-0.2.0/docs/` vào
`~/workspace/projects/aot-hq/.bangiao/laravel-rust-0.2.0-docs/` (nhỏ, chỉ docs).

**Bước 1 — Đổi version (1 dòng duy nhất):** `Cargo.toml`
`laravel-rust = { version = "=0.1.5", ... }` → `version = "=0.2.0"`, giữ nguyên
`default-features = false, features = ["minijinja"]`. **Không** đổi gì khác trong
`Cargo.toml` (không thêm/bớt dep, không đổi `rust-version`, không đổi edition).

**Bước 2 — Cập nhật lockfile:** `cargo update -p laravel-rust --precise 0.2.0`
(rồi `cargo update` nếu cần cho transitive). Kiểm tra `Cargo.lock`: `laravel-rust`
và toàn bộ `laravel-rust-*` phải là `0.2.0`, `multer` là `4.0.0-rc.1`. Nếu resolver
kéo version lạ ngoài dự kiến → dừng, ghi rõ, không sửa lockfile tay.

**Bước 3 — Biên dịch:** `cargo check` trước (nhanh), rồi `cargo test` (xem §6).
Kỳ vọng **0 lỗi biên dịch** (theo §3). Nếu có lỗi: đọc kỹ — khả năng cao nhất là
macro validation sinh code khác (không khớp kỳ vọng) hoặc `multer` — sửa theo
compiler, ghi vào `thay-doi.md`, không đoán từ docs 0.1.x.

**Bước 4 — Chuẩn chất lượng:** `cargo fmt --check` + `cargo clippy --all-targets -- -D warnings`
(phải 0 warning như ở 0.1.5). Nếu clippy 0.2.0 báo warning mới do code framework
đổi (không phải do code AoT) → ghi rõ, không suppress bừa bằng `allow`.

**Bước 5 — Build release + kiểm live:** `cargo build --release` → `./target/release/aot-hq`
(ghi kích thước byte mới so với 32.710.816 byte ở 0.1.5). Dừng server 0.1.5 cũ, chạy
binary mới, kiểm curl đủ 9 endpoint + SSE (xem §6).

**Bước 6 — Cập nhật tài liệu:** `README.md` (ghi `laravel-rust 0.2.0`, ngày nâng cấp,
link tới `docs/upgrade.md`), `Dockerfile` (giữ `rust:1.99-bookworm` — vẫn đủ vì
0.2.0 yêu cầu Rust 1.99; **không** đổi base image), `Makefile` nếu có nhắc version.
Ghi mục "NÂNG CẤP 0.1.5 → 0.2.0" vào `.bangiao/thay-doi.md` (hoặc file riêng
`.bangiao/nang-cap-0.2.0-thay-doi.md`): đổi gì, số liệu đo lại, còn lại chưa kiểm chứng.

**Bước 7 — Bàn giao cho Tester:** không commit/push (Q5). Dừng sau khi viết xong
bàn giao, để Tester chạy vòng kiểm chứng độc lập.

---

## 5. RỦI RO LỚN NHẤT

### R1 — 0.2.0 mới publish 1 ngày, refactor validation lớn nhưng không có trong upgrade guide
- **Mức độ: TRUNG-CAO.** 0.2.0 publish 2026-12-03 17:43 UTC, chưa có thời gian kiểm
  chứng cộng đồng. Upgrade guide chính thức chỉ liệt kê 1 breaking change, nhưng diff
  source cho thấy validation được refactor sâu (WalkPath, DecodeMode, error byte cap,
  JSON key budget) — public API giữ nguyên nhưng **hành vi edge-case có thể đổi**:
  thứ tự field trong envelope 422, message lỗi, date rule, giới hạn 1.000 field/256 KB.
- **Mitigation:** gate §6 bắt buộc chạy lại **toàn bộ ma trận D1/D3/D5 bằng curl live**
  (deadline sai lịch → 422, room lạ → 422 kèm `errors.room_id`, host sai APP_URL → 400),
  không chỉ tin `cargo test` xanh. Test xanh mà envelope đổi vẫn là lỗi.
- **Fallback:** giữ nguyên 0.1.5 (hoặc lên 0.1.6 patch) — chỉ cần revert 1 dòng
  `Cargo.toml` + `cargo update -p laravel-rust --precise 0.1.5` (hoặc 0.1.6).

### R2 — Fetch 0.2.0 cần mạng crates.io, VM từng chặn egress
- **Mức độ: TRUNG.** VM này đã từng chặn pull Docker image (TLS timeout) — nhưng
  **hôm nay đã kiểm chứng** `cargo search`, `cargo update` index và tải 8 crate từ
  `static.crates.io` đều thành công trong vài giây. Rủi ro còn lại là fetch dở dang
  (file `.crate` thiếu sub-crate nào đó trong resolve graph, vd. `laravel-rust-reverb`
  hay `multer 4.0.0-rc.1`).
- **Mitigation:** chạy `cargo fetch`/`cargo update` sớm ở bước 2, đừng để cuối mới phát
  hiện. Nếu fetch chết → giữ 0.1.5, thử lại sau; **không sửa code nửa chừng** rồi mới
  phát hiện không tải được dep.
- **Lưu ý:** `.crate` 0.2.0 **chưa** nằm trong registry cache local — sau lần fetch đầu
  tiên của Coder thì sẽ có; lần sau (Tester/Reviewer build lại) dùng offline được.

### R3 — `multer 4.0.0-rc.1` (pre-release) trong resolve graph
- **Mức độ: THẤP-TRUNG.** Facade 0.2.0 pin `multer = "=4.0.0-rc.1"`. AoT không dùng
  upload/multipart nên code upload không chạy vào đường nóng, nhưng nếu `cargo build`
  fail ngay ở crate `multer` (vd. API RC đổi so với `multer 3` mà code framework chưa
  theo kịp) thì Coder có thể mất thời gian ở chỗ không liên quan tới AoT.
- **Mitigation:** nếu lỗi chỉ nằm ở `multer`/upload mà handler AoT không dùng → báo
  rõ, thử `cargo update -p multer --precise 4.0.0-rc.1` (đã là version pin, không đổi
  được) — **không** patch dep bằng `[patch]` khi chưa hỏi, vì đó là can thiệp sâu vào
  framework. Kẹt > 30 phút → dừng theo Q1, giữ 0.1.5.

### Rủi ro khác
- **R4 — `Cargo.lock` trôi transitive dep:** `cargo update` có thể nâng cả dep ngoài
  framework (vd. `serde`, `tokio`) lên version mới nhất tương thích Rust 1.99. Kiểm tra
  diff `Cargo.lock` sau bước 2; nếu có dep lạ nhảy major/minor bất thường thì ghi rõ.
- **R5 — Server 0.1.5 đang chạy bị thay binary giữa chừng:** Coder chỉ restart server
  sau khi test xanh (Q4). Tester kiểm live phải xác nhận binary đang chạy là 0.2.0
  (qua `/api/health` → `version` hoặc timestamp binary).
- **R6 — Docs local 0.1.x gây nhầm:** bản crawl `~/workspace/projects/laravel-docs-rust/`
  không có mục 0.2.0. Coder/Tester chỉ dùng docs trong crate 0.2.0 (`/tmp/lr02/.../docs/`)
  hoặc `laravel.com/rust/docs` mới — **không** tra cứu API từ bản crawl cũ.

---

## 6. GATE KIỂM CHỨNG (Tester dùng lại mục này)

| Gate | Lệnh / cách kiểm tra | Pass khi |
|---|---|---|
| U1 | `cargo update -p laravel-rust --precise 0.2.0` + `grep laravel-rust Cargo.lock` | `laravel-rust` + toàn bộ `laravel-rust-*` = `0.2.0`, `multer` = `4.0.0-rc.1` |
| U2 | `cargo test` | **17/17 pass** (api_endpoints 5, mission_creation 4, orchestration 5, state_transition 3) — không sửa test nào trừ khi test sai theo hành vi mới có tài liệu |
| U3 | `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings` | 0 diff, 0 warning |
| U4 | `cargo build --release` → `./target/release/aot-hq` | build xong; ghi kích thước byte mới |
| U5 | curl đủ 9 endpoint trên binary 0.2.0 | `GET /up` 200, `GET /` 200, `/api/health`, `/api/office` (7 phòng), `/api/agents` (18), `/api/agents/{id}` + 404, `/api/missions`, `POST /api/missions` 201, `POST /api/demo/reset` |
| U6 | Ma trận D1/D3/D5 live (bắt buộc) | Deadline `2026-13-45`/`2026-02-30` → 422; `2024-02-29` → 201; room `moon-base` → 422 kèm `errors.room_id` đúng envelope cũ; Host khác APP_URL → 400 trừ `/up`; key ngắn → 500 ở `/` |
| U7 | `curl -N /api/events` 10s | SSE thật, ~5 event/s (như 0.1.5 sau D2), snapshot + `agent-updated`/`mission-updated`/`feed` |
| U8 | Vòng đời mission live | planning → execution → review → completed ~45s, progress 100 |
| U9 | Browser smoke (nếu có CDP) | HUD khớp API, modal tạo mission, click phòng/agent, console 0 lỗi, favicon 200/302 |

**Không ghi "hoàn tất" khi gate chưa chạy. Không commit/push ở chặng Coder.**

---

## 7. NGUỒN THAM KHẢO CHO CODER (đọc trước khi code, theo thứ tự)

1. `/tmp/lr02/x/laravel-rust-0.2.0/docs/upgrade.md` — **nguồn chính thức duy nhất về
   breaking change 0.2.0** (1 breaking + 4 behavioral). Lấy lại bằng lệnh §4 bước 0
   nếu `/tmp` đã bị dọn.
2. Diff source đã làm sẵn ở `/tmp/lr02/x/` (8 crate 0.2.0 giải nén) so với
   `~/.cargo/registry/src/index.crates.io-*/laravel-rust*-0.1.5/` — xem lại khi compiler
   báo lỗi ở API nào đó.
3. `~/workspace/projects/aot-hq/.bangiao/thay-doi.md` mục "API framework đã kiểm chứng"
   + "VÒNG SỬA SAU TESTER" (D1–D5) — biết chính xác hành vi nào phải giữ nguyên.
4. `~/workspace/projects/aot-hq/.bangiao/ket-qua-test.md` (vòng kiểm lại XANH) — ma trận
   kiểm live D1/D3/D5/D2/D4 để chạy lại ở gate U6–U7.
5. `~/workspace/projects/laravel-docs-rust/docs/` — ⚠️ **chỉ dùng cho API không đổi**,
   không dùng cho mục 0.2.0 (không có). Khi nghi ngờ, tra docs trong crate 0.2.0
   (`/tmp/lr02/x/laravel-rust-0.2.0/docs/*.md`) thay vì bản crawl cũ.
