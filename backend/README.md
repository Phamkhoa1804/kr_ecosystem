# KR Account & License API (Cloudflare Workers + D1)

Backend miễn phí cho hệ sinh thái **KR Ecosystem**: quản lý tài khoản người dùng, mã định danh `KR-XXXXXX`, gói dùng thử tự động (**3 ngày / 1 máy**), key kích hoạt (`<PREFIX>-XXXX-XXXX-XXXX`), và bảng quản trị Admin.

## 1. Triển khai miễn phí lên Cloudflare (khoảng 5 phút)

Yêu cầu: cài sẵn Node.js (v18+) và có tài khoản miễn phí tại [dash.cloudflare.com](https://dash.cloudflare.com).

```powershell
cd c:\Project\kr_ecosystem\backend
npm install
npx wrangler login
```

### Bước 2: Tạo cơ sở dữ liệu D1
```powershell
npx wrangler d1 create kr-ecosystem-db
```
Copy giá trị `database_id` trong kết quả in ra, dán vào `database_id` trong file `backend/wrangler.toml`.

### Bước 3: Khởi tạo các bảng dữ liệu
```powershell
npm run db:init:remote
```

### Bước 4: Tạo khóa bí mật ký JWT (lưu trên Cloudflare, KHÔNG lưu trong Git)
```powershell
npx wrangler secret put JWT_SECRET
```
Nhập một chuỗi ngẫu nhiên dài (ít nhất 32 ký tự, ví dụ tự tạo bằng `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).

### Bước 5: Deploy Worker
```powershell
npm run deploy
```
Cloudflare sẽ cấp URL dạng:
`https://kr-account-api.<ten-subdomain>.workers.dev`

Mở file `../api-config.js` ở thư mục gốc `kr_ecosystem`, dán URL này vào `window.KR_API_BASE` rồi `git push` lên GitHub.

---

## 2. Nâng quyền tài khoản đầu tiên lên Admin

1. Truy cập trang **Tài khoản** (`account.html`) trên web và đăng ký tài khoản của bạn.
2. Chạy lệnh sau để nâng email của bạn lên quyền `admin`:
```powershell
npx wrangler d1 execute kr-ecosystem-db --remote --command "UPDATE users SET role = 'admin' WHERE email = 'email_cua_ban@example.com';"
```
3. Đăng xuất và đăng nhập lại → nút **Quản trị (Admin)** sẽ xuất hiện để truy cập `admin.html`.

---

## 3. Chạy thử cục bộ (Local Dev)

```powershell
cd c:\Project\kr_ecosystem\backend
npm run db:init:local
# Tạo file .dev.vars (đã được .gitignore bỏ qua) chứa:
# JWT_SECRET=dev-local-secret-change-me-32-chars-minimum
npm run dev
```
API chạy tại `http://127.0.0.1:8787`.

---

## 4. Định dạng mã & quy tắc mặc định

- **Mã định danh tài khoản (`kr_uid`):** `KR-XXXXXX` (6 ký tự sạch, loại bỏ `0, O, 1, I, L`).
- **Key kích hoạt (`license_key`):** `<PREFIX>-XXXX-XXXX-XXCC` (`CC` là 2 ký tự checksum chống gõ nhầm):
  - `KREC-...`: Toàn bộ hệ sinh thái KR (`all`)
  - `KRAI-...`: `KR AI MCP`
  - `KRAR-...`: `KR Architect`
  - `KRBD-...`: `KR Build`
  - `KRSR-...`: `KR SmartRoof`
  - `KRSE-...`: `KR Steel Estimator`
- **Dùng thử tự động khi đăng ký:** 3 ngày, 1 thiết bị, không cho tự gỡ máy để tránh lạm dụng.
- **Tích hợp plugin SketchUp sau này:** Sẵn sàng 2 endpoint `POST /api/v1/activate` và `POST /api/v1/verify`.
