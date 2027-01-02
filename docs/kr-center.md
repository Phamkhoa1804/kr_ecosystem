# KR Center — Trung tâm quản lý Hệ sinh thái KR (SketchUp)

Filmware SketchUp extension quản lý tài khoản, mã định danh `KR-XXXXXX`, key bản quyền vĩnh viễn gắn với máy, và cài đặt/cập nhật toàn bộ plugin KR — đồng bộ với máy chủ **Cloudflare Workers + D1**.

## 1. Cấu trúc

```
kr_center.rb              # Loader extension (đăng ký menu + toolbar)
kr_center/
  main.rb                 # Host HtmlDialog + cầu nối JS <-> Ruby
  core/
    store.rb              # Lưu cấu hình/phiên (%APPDATA%/KR_Center)
    api.rb                # HTTP client tới Cloudflare API
    account.rb            # machine_id, phiên đăng nhập, đồng bộ license
    license.rb            # Kích hoạt/verify key + Gate dùng chung
    catalog.rb            # Danh mục plugin (cache offline 12h)
    installer.rb          # Tải .rbz + Sketchup.install_from_archive
  ui/panel.html           # Giao diện KR Center (KR Design System)
  icons/                  # kr_center.svg + 16/24/48/128 PNG
  assets/kr_logo_led.svg  # Logo KR
```

## 2. Dữ liệu lưu trên máy

| Đường dẫn | Nội dung |
|---|---|
| `%APPDATA%/KR_Center/account.json` | Token, KR UID, hồ sơ, danh sách license, `machine_id`, `verified_at` |
| `%APPDATA%/KR_Center/settings.json` | API base, tuỳ chọn |
| `%APPDATA%/KR_Center/machine.json` | UUID cài đặt (dùng sinh `machine_id`) |
| `%APPDATA%/KR_Center/catalog.json` | Cache danh mục plugin (12 giờ) |

macOS: `~/Library/Application Support/KR_Center/`

### Mã máy (machine_id)
`SHA-256(hostname | username | install_uuid)` → 32 ký tự hex đầu.
Ổn định trên cùng một máy, **không** chứa thông tin phần cứng thô.

## 3. Luồng bản quyền

```
Đăng ký/Đăng nhập  →  nhận KR-XXXXXX + trial 3 ngày (1 máy)
        ↓
Nhập key (claim)   →  gắn key vào tài khoản
        ↓
Kích hoạt máy      →  /api/v1/activate (bind machine_id, giới hạn max_devices)
        ↓
verified_at        →  cache 24h, offline grace 7 ngày
```

## 4. Cổng bảo vệ KR Layout

`kr_layout/core/kr_gate.rb` kiểm tra theo **đúng thứ tự** sau:

| Bước | Điều kiện | Kết quả |
|---|---|---|
| 1 | Chưa cài KR Center (`account.json` không tồn tại) | Chặn — hướng dẫn cài KR Center |
| 2 | Chưa đăng nhập (thiếu token / KR UID) | Chặn — hướng dẫn đăng nhập |
| 3 | Có giấy phép **toàn hệ sinh thái** (`all` / `KREC-…`) còn hiệu lực | **Cho phép** mọi plugin KR cùng nền tảng |
| 4 | Không có `all`, nhưng có giấy phép **riêng** `kr_layout` (`KRLO-…`) | **Cho phép** |
| 5 | Không có cả hai | Chặn — thông báo cần kích hoạt key |

Khi bị chặn: hộp thoại hiện lý do + hướng dẫn 4 bước + nút **Mở KR Center** / **Mở website KR**.
Mỗi lần kiểm tra được ghi vào `%APPDATA%/KR_Center/gate.log` để hỗ trợ chẩn đoán.

`main.rb` của KR Layout gọi `KRLayout.ensure_license!` — hàm này tự nạp `kr_gate.rb`
nếu loader chưa nạp, và **không chặn** người dùng nếu gate không nạp được (tránh NameError).


## 5. API Cloudflare sử dụng

| Endpoint | Mục đích |
|---|---|
| `GET /api/health` | Kiểm tra kết nối |
| `GET /api/catalog` | Danh mục 7 plugin + `download_url`, giá, `is_free` |
| `POST /api/auth/login` | Đăng nhập (email hoặc KR UID) |
| `POST /api/auth/send-register-code` | Gửi mã xác nhận 6 số |
| `POST /api/auth/register` | Tạo tài khoản (cần mã xác nhận) |
| `GET /api/me` · `PATCH /api/me` | Hồ sơ |
| `GET /api/licenses` | Danh sách key + thiết bị |
| `POST /api/licenses/claim` | Gắn key vào tài khoản |
| `POST /api/v1/activate` | Kích hoạt key cho `machine_id` |
| `POST /api/v1/verify` | Kiểm tra key + thiết bị |

## 6. Bảng giá bản quyền vĩnh viễn

| Plugin | 1 máy | 2 máy | 5 máy |
|---|---|---|---|
| KR AI MCP | Miễn phí | — | — |
| KR Center | Miễn phí | — | — |
| KR Layout | 50.000đ | 75.000đ | 125.000đ |
| KR Architect / Build / SmartRoof / Steel Estimator | 50.000đ | 75.000đ | 125.000đ |

Tài khoản mới tự động nhận **dùng thử 3 ngày (1 máy)**.

## 7. Cài đặt bản phát hành

- KR Center: `https://kr-ecosystem.phamkhoa1804.workers.dev/files/sketchup/kr_center/1.0.0/kr_center_v1.0.0.rbz`
- KR Layout: `https://kr-ecosystem.phamkhoa1804.workers.dev/files/sketchup/kr_layout/2.5.0/kr_layout_v2.5.0.rbz`

Cài qua SketchUp → **Extensions → Extension Manager → Install Extension**.

## 8. Quy trình phát hành bản mới

```powershell
cd c:\Project\kr_ecosystem
# 1. Cập nhật version trong data/plugins.json (mục releases[0])
# 2. Đóng gói RBZ vào files/sketchup/<slug>/<version>/
# 3. Build + deploy
npm run deploy
```

`backend/build-dist.mjs` tự sinh `backend/src/catalog-data.js` từ `data/plugins.json`,
nên catalog API luôn khớp với web.
