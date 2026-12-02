# Sửa giao diện vòng 2: thêm biểu đồ, progress bar, ít chữ, nhiều màu hơn

Chủ dự án nhận xét giao diện hiện tại: "nhìn như này xấu", thiếu biểu đồ, nhiều chữ, màu đơn điệu. Làm trong hệ giao diện đang có (`design.md`, `tokens.css`, `base.css`, `styles.css`). Được phép mở rộng hệ màu, nhưng phải ghi phần mở rộng vào `design.md` và `tokens.css`.

**Bắt buộc đọc và làm theo skill dataviz** trước khi viết dòng code biểu đồ đầu tiên. Skill nằm ở `C:\Users\Thang Minh Pham\AppData\Local\Temp\claude\bundled-skills\2.1.333\ac192841860d4c903e3d42346ef44a0b\dataviz\`: `SKILL.md` và mọi file trong `references/`. Làm theo đúng thứ tự trong đó: chọn dạng → gán màu theo vai trò → **chạy `scripts/validate_palette.js`** → mark spec → hover → kiểm tra truy cập → render và tự nhìn.

## 1. Thứ tự và lượng chữ (mọi trang)

- **Cấu kiện thiết kế luôn đứng trước.** Mọi phần về phát sinh (ô "Phát sinh", bảng phát sinh, chip phát sinh, cọc phát sinh trong bảng tiến độ công tác) dồn xuống **cuối trang**, ngay trên bảng chi tiết, trong một khối riêng tên "Phát sinh ngoài thiết kế".
- **Ít chữ:**
  - Mỗi khối chỉ giữ tiêu đề và tối đa một dòng phụ ngắn.
  - Bỏ các đoạn giải thích cách tính. Cần giữ thì đưa vào `<details><summary>Cách tính</summary>…`.
  - Câu tóm tắt dài ở mốc thống kê thì bỏ, để con số và thanh tự nói.
- **Tiến độ hiển thị bằng progress bar** ở mọi nơi có tỷ lệ: mốc thống kê, hạng mục, khu vực, từng công tác, phân loại, thẻ công trình ở trang Tổng hợp. Mỗi thanh có:
  - nhãn ngắn
  - số `x/y` và `%` bằng số dạng bảng
  - phần đã xong đậm, phần đang làm nhạt
  - hover/chạm hiện chi tiết

## 2. Biểu đồ cần có (SVG tự vẽ, không thêm thư viện)

### Dashboard công trình (`du-an.html`)

1. **Đường cong S**: % lũy kế thực tế so với kế hoạch theo ngày, từ ngày khởi công đến hạn. Hai đường, một trục; có vạch hôm nay. Crosshair và tooltip.
2. **Thanh tiến độ tổng**: thực tế, kèm vạch kế hoạch hôm nay. Nhãn nhanh/chậm dùng màu trạng thái, có chữ và ký hiệu đi kèm, không chỉ dựa vào màu.
3. **Tiến độ theo công tác**: thanh ngang cho từng bước, tách Cọc thiết kế và Dầm thiết kế (phát sinh ở khối cuối). Màu theo bước dùng thang tuần tự một hue, bước đầu nhạt, bước cuối đậm. Dùng **cùng thang màu này** cho mặt bằng và phân loại.
4. **Theo khu vực** (Phân đoạn 1 / Cầu chính / Bunke khi có): thanh ngang xếp chồng theo trạng thái.
5. **Sản lượng 14 ngày**: cột xếp chồng theo công tác, kèm tooltip danh sách mã. Bảng nhiệt hiện tại giữ lại làm "Xem dạng bảng".
6. **Nhân lực 14 ngày**: cột xếp chồng theo loại (CHT, kỹ thuật, công nhân…). Màu phân loại theo thứ tự cố định.
7. **Giá trị thực hiện** (sau khi nhập mã): thanh ngang dự toán so với đã làm theo hạng mục, và theo công tác.

### Trang khác

- **Trang Tổng hợp**: mỗi công trình có progress bar thực tế với vạch kế hoạch, sparkline đường cong S nhỏ, nhân lực hôm nay. Công trình chậm thì nổi lên đầu.
- **Báo cáo ngày** (`bao-cao.html`): cột nhân lực của ngày đó; công việc dạng danh sách có progress mini theo công tác.

## 2b. Trạng thái nhanh / đúng / chậm tiến độ (chủ dự án yêu cầu rõ)

- **Áp dụng cho:**
  - cả dự án
  - từng hạng mục: Cọc thiết kế, Dầm thiết kế
  - từng khu vực khi có: Phân đoạn 1, Cầu chính, Bunke
  - mỗi thẻ công trình ở trang Tổng hợp
- **Cách tính:** chênh lệch = % thực tế − % kế hoạch đến hôm nay.
  - **Nhanh** nếu chênh lệch > +3 điểm
  - **Đúng tiến độ** nếu chênh lệch trong khoảng ±3
  - **Chậm** nếu chênh lệch < −3
  - Ngưỡng đọc từ khóa `Cấu hình` → `Ngưỡng đúng tiến độ` (mặc định 3).
- **Hạn 31/12 là hạn của toàn bộ cầu chính**, không riêng Phân đoạn 2. Kế hoạch cả dự án tính tuyến tính từ `Ngày khởi công` (2026-10-12) đến hạn.
  - Khu vực có khóa `Khởi công <tên khu vực>` trong Cấu hình (ví dụ `Khởi công Phân đoạn 2` = 2026-11-19) thì kế hoạch của khu vực đó bắt đầu từ ngày này.
  - Khu vực đã xong 100% thì ghi "Hoàn thành" thay cho nhãn nhanh/chậm.
- **% kế hoạch của từng hạng mục:**
  - Nếu tab `Kế hoạch` có cột cho hạng mục đó (`Ngày | Cọc | Dầm | …`) thì lấy theo tab.
  - Nếu không, nội suy tuyến tính chung từ ngày khởi công đến hạn.
- **Hiển thị:** một nhãn ngay cạnh progress bar, gồm chữ và ký hiệu chữ, ví dụ `▲ Nhanh 9,6 điểm`, `● Đúng tiến độ`, `▼ Chậm 5,2 điểm`. Màu theo bảng trạng thái, không chỉ dựa vào màu.
  - Chậm: thêm một dòng "cần X bước/ngày để kịp hạn".
  - Hạng mục chậm được đẩy lên đầu danh sách.
- **Thiếu dữ liệu:** không có ngày khởi công hoặc không có hạn thì ghi "Chưa có kế hoạch", không đoán.
- **Test** cho cách phân loại 3 trạng thái, ngưỡng, và kế hoạch theo từng hạng mục.

## 3. Màu sắc

- **Màu thương hiệu**: giữ nền giấy trắng và mực xanh đậm.
- **Thêm** các nhóm màu sau, đặt trong `tokens.css` theo vai trò:
  - một **thang tuần tự** cho các bước công tác
  - một **bảng màu phân loại** cho loại nhân lực, khu vực và đường thực tế/kế hoạch
  - **bốn màu trạng thái** good / warning / serious / critical, mỗi màu đi kèm icon dạng chữ hoặc nhãn
- Dùng `references/palette.md` của dataviz làm điểm xuất phát, chỉnh cho hợp hệ Blueprint.
- **Kiểm tra màu:**
  - Chạy `node <dataviz>/scripts/validate_palette.js "<hex,...>" --mode light` với nền chart của trang. Sửa hết FAIL.
  - Ghi kết quả chạy vào báo cáo cuối.
  - Có dark mode thì validate riêng.
- Chữ luôn dùng màu chữ, không dùng màu của series. Màu đỏ của "chậm" chỉ dùng cho trạng thái.

## 4. Ràng buộc

- Giữ nguyên mọi wiring: id, link, field, handler, hàng đợi offline, các action Apps Script.
- Mọi test trong `test/` phải qua. Thêm test cho hàm tính dữ liệu biểu đồ: đường cong S lũy kế, gom sản lượng theo ngày × công tác, gom nhân lực theo ngày.
- Chạy sloplint của Hallmark: `--scope app --render --kept`, sửa hết FAIL.
- Chụp bằng Chrome headless `du-an.html?p=dap` và `?p=ptsc` ở 1366px và 390px, cùng `index.html`. Tự nhìn ảnh, sửa chữ chồng nhau và tràn. Console không được có lỗi.
- Không git commit. Không ghi Sheet/Drive thật. Không đưa số tiền thật vào file được commit.
