# KR Ecosystem

Website tĩnh để giới thiệu thư viện plugin KR theo ứng dụng. SketchUp là danh mục đang hoạt động; manifest đã có trạng thái chờ cho Inventor và AutoCAD để mở rộng mà không sửa bộ dựng giao diện. Trang có thể triển khai bằng GitHub Pages.

## Chạy thử

Mở repository bằng VS Code và chạy `index.html` qua extension Live Server (hoặc một máy chủ HTTP tĩnh). Do trình duyệt chặn `fetch()` với đường dẫn JSON trên `file://`, không mở trực tiếp bằng cách nhấp đúp file HTML.

## Thêm ứng dụng, plugin và phiên bản

1. Tạo catalog JSON cho ứng dụng (ví dụ `data/plugins/inventor.json`) với danh sách plugin.
2. Thêm một mục vào `data/applications.json`: `id`, `name`, `shortName`, `available: true`, `description`, `catalog` và `assetRoot`.
3. Với mỗi plugin, giữ metadata trong catalog: `id`, `name`, `slug`, `category`, `categoryLabel`, `description`, `status`, `symbol`, `tone`, `tags` và danh sách `releases`.
4. Đặt gói công khai tại `files/<application-id>/<plugin-slug>/<version>/<package-file>` rồi ghi đường dẫn tương đối trong `releases[].packages[].href`. Có thể thêm `download`, `label`, `meta`, `compatibility`, `notes` và `documents`.
5. Thêm phiên bản mới bằng một đối tượng `releases` mới. Giao diện tự chọn phiên bản số mới nhất theo thứ tự ngữ nghĩa và đưa các bản còn lại vào mục “Tải bản cũ hơn”. Không sắp xếp theo thứ tự mảng.

Danh mục bộ lọc được tạo từ category có trong catalog; icon không biết trước sẽ dùng icon mặc định. Vì vậy, thêm ứng dụng, sản phẩm, category và phiên bản không cần sửa renderer. Chỉ cần commit/push để workflow GitHub Pages tự triển khai.

Catalog SketchUp hiện dùng đường dẫn cũ `data/plugins.json`, được khai báo rõ trong applications manifest. Các catalog mới có thể đặt dưới `data/plugins/<application-id>.json`.

## Tài khoản và bảo mật (Supabase)

Mã đăng ký/đăng nhập email-mật khẩu và cập nhật hồ sơ đã sẵn sàng tích hợp với Supabase Auth; dịch vụ chưa hoạt động cho đến khi cấu hình project URL/key. Mã định danh tài khoản là UUID của Auth. Hồ sơ riêng tư, hoạt hóa và lịch sử tải dùng các bảng có Row Level Security (RLS); trình duyệt không nhận service-role key.

Để bật hệ thống:

1. Tạo project Supabase.
2. Chạy `supabase/migrations/001_accounts.sql` trong Supabase SQL Editor.
3. Điền Project URL và `anon`/publishable key vào `data/auth-config.json`. Đây là khóa dành cho client; không đặt service-role key ở đây.
4. Trong Supabase Auth, đặt Site URL và URL redirect cho domain GitHub Pages của repository (và localhost nếu thử cục bộ); giữ xác minh email bật.
5. Triển khai lại website qua GitHub Pages, rồi thử đăng ký, xác minh email, đăng nhập và lưu hồ sơ.

Email đăng nhập được quản lý bởi Supabase Auth; tên và số điện thoại ở bảng `profiles`. Người dùng chỉ đọc/sửa profile của mình và chỉ đọc lịch sử/hoạt hóa gắn với UUID của chính họ. Việc ghi lịch sử tải và gán mã hoạt hóa bị khóa khỏi client; cần thêm API/Edge Function tin cậy để ghi các mục đó. Không thể ghi thông tin riêng tư an toàn vào JSON hoặc repository công khai.

Các gói nằm trong repository công khai vẫn tải được công khai. Muốn bắt buộc đăng nhập/giấy phép trước khi tải, cần chuyển gói sang kho lưu trữ riêng tư và phát URL tải có thời hạn từ server/Edge Function. Giao diện đăng nhập tự nó không bảo vệ URL file công khai.

## Thiết kế & chuyển động

Giao diện tuân theo KR Design System. Skill [UI UX Pro Max](.agents/skills/ui-ux-pro-max/SKILL.md) được lưu trong repository để tham khảo khi tiếp tục phát triển; mã nguồn skill đến từ [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) (MIT). Các hướng dẫn về icon SVG, khả năng truy cập, motion nhẹ và reduced-motion đã được áp dụng. Lucian UX/UI Prompt được dùng làm nguồn tham khảo cho cách tạo micro-interaction; website không sao chép code từ thư viện đó.

## Triển khai GitHub Pages

Workflow trong `.github/workflows/pages.yml` triển khai từ nhánh mặc định. Sau khi đẩy repository lên GitHub, vào **Settings → Pages**, chọn **GitHub Actions** làm nguồn triển khai nếu repository chưa tự nhận workflow.

## Cấu trúc

- `index.html` — trang thư viện
- `styles.css` — giao diện responsive theo KR Design System
- `app.js` — tìm kiếm, bộ lọc và chuyển đến trang chi tiết plugin
- `plugin.html`, `plugin-detail.js` — trang chi tiết plugin dựng từ catalog
- `data/applications.json` — registry ứng dụng và đường dẫn catalog
- `data/plugins.json` — catalog SketchUp hiện tại, metadata và releases
- `data/auth-config.json` — Supabase project URL và client anon key (không bao giờ đặt service-role key)
- `account-auth.js` — đăng ký/đăng nhập, hồ sơ, UUID, hoạt hóa và lịch sử tài khoản
- `supabase/migrations/001_accounts.sql` — schema riêng tư với RLS
- `files/<application>/<plugin>/<version>/` — quy ước lưu gói plugin công khai
- `files/README.md` — hướng dẫn bố trí package
- `assets/kr-khoareal-mark.svg` — logo KR dùng cho giao diện
- `.agents/skills/ui-ux-pro-max/` — skill và dữ liệu thiết kế tham khảo
- `skills-lock.json` — nguồn và phiên bản skill đã cài
- `.github/copilot-instructions.md` — hướng dẫn Copilot theo KR và dữ liệu archive
- `.github/workflows/pages.yml` — tự động xuất bản GitHub Pages
