# ĐÁNH GIÁ NÂNG CẤP — AoT: Laravel Rust 0.1.5 → 0.2.0 (chặng Reviewer 4/4)

**CHOT** — Nhận, nâng cấp xong, sang tay user được. Không còn defect chặn. Các phát hiện mới dưới đây đều ở mức nhỏ, ghi làm việc tiếp theo, không cần vòng sửa trước khi bàn giao.

> Reviewer chỉ đọc + kiểm tra, không sửa file nào của dự án, không commit/push,
> không deploy, không chạy lại test suite. Chỉ gọi thêm 2 GET đọc để xác nhận
> server còn sống: `GET /up` → 200, `GET /api/health` → `status ok`,
> `agents_total` 18, `missions_completed` 2 — khớp tuyên bố của Coder/Tester.
> Repo mới init, chỉ có 1 commit nên **không có diff giữa các commit** để chứng
> minh "không đổi code src/tests" bằng git — Reviewer dùng bằng chứng thay thế
> (mtime file + nội dung commit), xem §2.

---

## 1. Đối chiếu kế hoạch nâng cấp (nang-cap-0.2.0.md §6, gate U1–U9)

| Gate | Tester báo | Reviewer tự soi |
|---|---|---|
| U1 version + lockfile | ✅ PASS | ✅ Xác nhận: `Cargo.toml:18` pin `=0.2.0` (giữ `default-features = false, features = ["minijinja"]`); `Cargo.lock` 20 package `laravel-rust*` đều `0.2.0`, `multer 4.0.0-rc.1`. Lưu ý nhỏ: Coder ghi "25 package" trong thay-doi.md, số đếm thật là 20 (xem §3, F2) |
| U2 `cargo test` | ✅ PASS 17/17 | Không chạy lại (đúng quy tắc chặng). Kết quả Tester độc lập khớp Coder: 5+4+5+3 |
| U3 fmt + clippy | ✅ PASS | Không chạy lại; 2 vòng đo độc lập đều 0 warning |
| U4 build `--release` | ✅ PASS | Binary 32.713.776 byte khớp cả 2 vòng; server đang chạy là binary này (mtime 03:10 UTC theo Tester) |
| U5 9 endpoint live | ✅ PASS | Tự kiểm `GET /up` 200 + `/api/health` ok, 18 agent |
| U6 ma trận D1/D3/D5 | ✅ PASS | D1/D3 giữ nguyên (deadline sai lịch 422, room lạ 422 kèm `errors.room_id`); D5 kiểm cả 2 môi trường, xem §4 |
| U7 SSE | ✅ PASS | 4,4–6,5 event/s, cùng bậc với 0.1.5 (5,2/s); chênh do mission đang chạy, không phải hồi quy D2 |
| U8 vòng đời mission | ✅ PASS | planning → execution → completed ~35s, progress 100 |
| U9 browser smoke | ✅ PASS | CDP: console sạch, HUD khớp API, drawer/modal/focus đúng selector |

**Kết luận §1: nâng cấp đúng phạm vi.** Chỉ 1 dòng `Cargo.toml` đổi version,
`Cargo.lock` theo đúng, `README.md` cập nhật số version + ngày. Không scope creep:
không thêm dep, không đổi toolchain, không đổi base image Docker (`rust:1.99-bookworm`
giữ nguyên, đúng vì 0.2.0 vẫn yêu cầu Rust 1.99).

---

## 2. "Không đổi code src/tests" — kiểm chứng trong giới hạn repo 1 commit

Coder tuyên bố không sửa dòng code nào trong `src/` hay `tests/`. Git không chứng
minh được điều này (repo mới init, commit đầu tiên chứa toàn bộ cây — 132 file,
49.946 dòng thêm — nên `git diff` giữa các commit không tồn tại). Bằng chứng thay
thế Reviewer đã kiểm:

- **Mtime file:** toàn bộ file `src/` và `tests/` mang timestamp 2026-12-03
  (trước nâng cấp); chỉ `Cargo.toml` (03:02:29), `Cargo.lock` (03:02:54) và
  `README.md` (03:12:20) mang timestamp 2026-12-04. Không file code nào bị chạm
  trong ngày nâng cấp.
- **Nội dung commit:** `git show --stat HEAD` liệt kê 28 file `src/` + 4 file
  `tests/` — là nội dung gốc của app, không có dấu hiệu sửa (không thể đối chiếu
  từng dòng vì không có baseline, nhưng mtime + test xanh 17/17 nguyên vẹn là
  bằng chứng đủ mạnh cho một bản nâng cấp chỉ đổi version).
- **Hạn chế ghi nhận:** lần sau nên commit baseline trước khi nâng cấp để diff
  chứng minh được bằng git. Không phải lỗi của đợt này (repo mới init trong
  chính đợt này theo quyết định user).

---

## 3. Phát hiện mới của Reviewer

### F1 — N1 (message 422 gộp nhiều lỗi): KHÔNG ĐÁNG CHẶN — xác nhận bằng đọc code client

Tester ghi N1: thiếu 2 field cùng lúc thì message thành
`"The title field is required. (and 1 more error)"` thay vì chỉ câu đầu.
Reviewer tự soi đường xử lý lỗi ở client:

- `public/js/main.js:178-187`: khi `POST /api/missions` lỗi, client đọc
  `body?.message` rồi `throw new Error(msg)`; fallback nối các giá trị trong
  `body.errors` nếu không có message.
- `public/js/hud.js:153`: `err.textContent = ex?.message ?? "Could not assign…"`.

Kết luận: envelope `{message, errors}` giữ nguyên shape, client hiển thị
`message` nguyên văn — chuỗi mới hiển thị được bình thường, thậm chí **thông tin
hơn** câu cũ (báo cho user biết còn 1 lỗi nữa thay vì im lặng). Khi chỉ 1 lỗi,
message y hệt 0.1.5 (Tester đã đo). Đây là hành vi mới của validation 0.2.0
(error aggregation), không phải lỗi chức năng, không cần sửa. Nếu muốn wording
đẹp hơn (vd. liệt kê đủ tên field) thì là việc polish riêng, không chặn bàn giao.

### F2 — Số package trong thay-doi.md lệch (nhỏ, chỉ là ghi chép)

Coder ghi "`laravel-rust` + toàn bộ `laravel-rust-*` (25 package) → `0.2.0`".
Đếm thật trong `Cargo.lock`: `grep -c 'name = "laravel-rust'` → **20**.
Tester đếm đúng 20. Không ảnh hưởng chức năng (cả 20 đều 0.2.0, `multer`
đúng 4.0.0-rc.1), chỉ cần sửa con số khi chạm lại file — không cần vòng sửa riêng.

### F3 — README chưa ghi nuance "local không kiểm host" (nhỏ, nên bổ sung 1 dòng)

Coder phát hiện framework **không kiểm tra Host ở `APP_ENV=local`/`testing`**,
chỉ kiểm ở production — đã kiểm chứng bằng diff `hosts.rs` trống + đo live cả
2 môi trường (Tester xác nhận độc lập). Nhưng `README.md` §Configuration
(dòng ~126-130) chỉ viết "APP_URL sai → 400 mọi route trừ `/up`" mà **không
nói rõ chỉ đúng khi deploy/production**. Người đọc test local với Host lạ sẽ
thấy 200 và tưởng host-check hỏng — đúng hiểu lầm Coder từng gặp lúc đầu.
`Dockerfile:30` đã set `APP_ENV=production` nên cảnh báo deploy vẫn đúng;
thiếu chỉ là 1 dòng giải thích cho người chạy local. Đề xuất bổ sung cùng
commit nhỏ sau (xem §5), không chặn.

### F4 — Commit đầu tiên chứa cả thư mục docs 0.2.0 đã vendor (ghi nhận, không sai)

`git show --stat HEAD`: 132 file, trong đó 76 file thuộc `.bangiao/` — gồm toàn
bộ `laravel-rust-0.2.0-docs/` (docs framework copy từ crate). Việc lưu hồ sơ này
đã có trong kế hoạch (§4 bước 0: "copy vào `.bangiao/` nếu muốn giữ làm hồ sơ")
nên không phải lỗi; chỉ ghi nhận là commit đầu hơi nặng và docs framework sẽ
lỗi thời khi lên 0.2.x sau — lần sau có thể để docs ở ngoài repo hoặc chỉ giữ
`upgrade.md`.

---

## 4. Commit f7e72b8 — kiểm tra sạch

- **Identity đúng:** `f7e72b85147be9253100328a2f0d7970bd32b6bb`, author
  **KietNT <113796420+TanNhatCMS@users.noreply.github.com>** — đúng identity
  toàn cục, không phải Jarvis. Message tiếng Việt, mô tả đúng nội dung nâng cấp.
- **Không lọt secret/target:** `git ls-files | grep -E '(^\.env$|target/|\.log$|\.pem$|\.key$)'`
  → không có kết quả. `.gitignore` chặn `/target`, `.env`, `node_modules/`,
  `*.log`. Chỉ `.env.example` (template) được track — đúng.
- **Chưa push — đúng:** không có remote, Coder không tự tạo repo/thêm remote.
- **Còn 1 file chưa commit:** `git status --short` → `M .bangiao/ket-qua-test.md`
  (phần Tester thêm sau commit — mục kiểm lại nâng cấp 0.2.0). Đây là công việc
  của Tester, không phải lỗi Coder; đưa vào commit tiếp theo trước khi push
  (xem §5).

---

## 5. Hạn chế cũ — KHÔNG bị nhận vơ là đã xong

- `docker build` vẫn chưa chạy được trên VM (TLS timeout khi pull image) — cả
  Coder và Tester đều ghi rõ giữ nguyên hạn chế, không đổ lỗi, không tuyên bố
  Dockerfile đã kiểm chứng. Đúng.
- 60 FPS desktop vẫn chưa đo — ghi rõ ở cả 2 file bàn giao. Đúng.
- Browser smoke U9 lần này Tester đã chạy (CDP, console sạch) — khác với vòng
  Coder trước đó chưa chạy; không có gì bị bỏ sót.

---

## 6. Việc tiếp theo đề xuất

1. **Commit nhỏ (Coder hoặc user, không cần vòng test mới):** thêm
   `M .bangiao/ket-qua-test.md` (mục kiểm lại của Tester) + 1 dòng vào
   `README.md` §Configuration về nuance local/production của host-check (F3) +
   sửa "25 package" → "20 package" trong `thay-doi.md` (F2). Sau đó
   `git log` sẽ có 2 commit sạch trước khi push.
2. **Push lên GitHub public `TanNhatCMS/aot-hq`:** repo chưa tạo được qua MCP
   (403) — user tự tạo trên web hoặc nhờ browser; sau đó `git remote add origin`
   + push commit đầu. Nhớ kiểm tra lại `.gitignore` trước khi push (đã sạch ở §4).
3. **Không cần làm gì thêm cho đợt nâng cấp này:** không cần vòng Tester mới
   sau commit nhỏ ở (1) vì không đổi code; các hạn chế docker build / 60 FPS
   giữ nguyên cho đợt sau.
