# KR Ecosystem

Website tĩnh để giới thiệu và quản lý danh mục plugin SketchUp thuộc hệ sinh thái KR. Trang có thể triển khai bằng GitHub Pages. Hiện tại repository lưu giao diện và dữ liệu sản phẩm; các tệp cài đặt sẽ được bổ sung sau.

## Chạy thử

Mở repository bằng VS Code và chạy `index.html` qua extension Live Server (hoặc một máy chủ HTTP tĩnh). Do trình duyệt chặn `fetch()` với đường dẫn JSON trên `file://`, không mở trực tiếp bằng cách nhấp đúp file HTML.

## Cập nhật thư viện

Chỉnh sửa `data/plugins.json`. Mỗi mục dùng các trường `id`, `name`, `slug`, `category`, `categoryLabel`, `description`, `status`, `symbol`, `tone`, `tags` và `archive`. `archive.packages` và `archive.documents` là các danh sách tệp (hiện để trống); mỗi mục tệp có thể dùng `label`, `href` và `download`. Các giá trị category hiện dùng: `architecture`, `roofing`, `structure`, `building`, `automation`.

Khi thêm biểu tượng mới, bổ sung SVG tương ứng trong `iconMarkup` của `app.js`. Danh mục hỗ trợ tìm kiếm không dấu, lọc lĩnh vực, sắp xếp theo tên, xem dạng lưới/danh sách và mở thông tin kèm khu vực lưu tệp.

## Thiết kế & chuyển động

Giao diện tuân theo KR Design System. Skill [UI UX Pro Max](.agents/skills/ui-ux-pro-max/SKILL.md) được lưu trong repository để tham khảo khi tiếp tục phát triển; mã nguồn skill đến từ [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) (MIT). Các hướng dẫn về icon SVG, khả năng truy cập, motion nhẹ và reduced-motion đã được áp dụng. Lucian UX/UI Prompt được dùng làm nguồn tham khảo cho cách tạo micro-interaction; website không sao chép code từ thư viện đó.

## Triển khai GitHub Pages

Workflow trong `.github/workflows/pages.yml` triển khai từ nhánh mặc định. Sau khi đẩy repository lên GitHub, vào **Settings → Pages**, chọn **GitHub Actions** làm nguồn triển khai nếu repository chưa tự nhận workflow.

## Cấu trúc

- `index.html` — trang thư viện
- `styles.css` — giao diện responsive theo KR Design System
- `app.js` — tìm kiếm, bộ lọc, menu và hộp thông tin
- `data/plugins.json` — dữ liệu danh mục
- `assets/kr-khoareal-mark.svg` — logo KR dùng cho giao diện
- `.agents/skills/ui-ux-pro-max/` — skill và dữ liệu thiết kế tham khảo
- `skills-lock.json` — nguồn và phiên bản skill đã cài
- `.github/copilot-instructions.md` — hướng dẫn Copilot theo KR và dữ liệu archive
- `.github/workflows/pages.yml` — tự động xuất bản GitHub Pages
