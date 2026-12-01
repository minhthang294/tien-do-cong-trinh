# Spec: tien-do-cong-trinh — một bộ form + dashboard cho nhiều công trình

Repo này gộp `~/dap-pd2-tien-do` (DAP) và `~/ptsc-dinh-vu-tien-do` (PTSC). Code khởi điểm đã copy từ PTSC. Đọc cả hai repo trước khi làm. GitHub Pages: `https://minhthang294.github.io/tien-do-cong-trinh/`. Không build step; được dùng SheetJS qua CDN chỉ cho nút tải Excel.

## Trang

- `index.html` — **Tổng hợp**: mỗi công trình trong `projects.json` một thẻ: tên, % hoàn thành, hạn, số ngày còn lại, tô đỏ khi tốc độ trung bình 7 ngày gần nhất không kịp hạn; sản lượng (số công tác xong) theo ngày 14 ngày gần nhất; "Hôm nay ai nhập gì" (lần nhập mới nhất mọi công trình, công trình nào hôm nay chưa có lần nhập thì nêu rõ); nút **Tải Excel tổng hợp** (1 sheet tổng + 1 sheet chi tiết mỗi công trình). Một công trình đọc lỗi không làm hỏng cả trang.
- `du-an.html?p=<slug>` — dashboard một công trình (từ `index.html` hiện tại, tổng quát hóa).
- `nhap.html?p=<slug>` — form nhập (từ `nhap.html` hiện tại, giữ 3 tab Sơ đồ / Tin nhắn / Hướng dẫn).
- Thiếu/sai `p` → về trang Tổng hợp. Cũng nhận `?sheet=<ID>` cho công trình chưa có trong `projects.json`.
- `projects.json`: `[{"slug":"ptsc","ten":"PTSC Đình Vũ","sheet":"17zurasvU-54SQCI0ZiX64AmdEGYGtky0dJecA9SoFGc"},{"slug":"dap","ten":"DAP – Phân đoạn 2","sheet":"<để trống tới khi có Sheet mới>"}]`. Mục có `sheet` rỗng: hiện "Đang chuyển dữ liệu", không lỗi.

## Cấu trúc Sheet chung (mỗi công trình 1 Sheet)

Đọc cột **theo tên tiêu đề**, không theo vị trí; cột lạ được bỏ qua (dashboard có thể hiện thêm trong bảng chi tiết).

- `Cấu hình` (Khóa | Giá trị): Tên công trình, Mô tả, Ngày khởi công, Hạn hoàn thành.
- `Công tác` (Nhóm | Thứ tự | Công tác): chuỗi bước theo nhóm. Không hard-code công tác trong code.
- `Danh mục`: bắt buộc `Mã`, `Loại`, `Nhóm` (khóa sang `Công tác`); tùy chọn `Khu vực` (hoặc `Phân đoạn` — coi là cùng nghĩa, số `1` hiển thị "Phân đoạn 1"), `Mũi`, `Vị trí`, `Nguồn` (Thiết kế / Phát sinh), `t (cm)`, `Phân loại`, `Ghi chú`. Tiến độ % chỉ tính mục Nguồn ≠ Phát sinh; phát sinh tổng hợp riêng (như DAP).
- `Nhật ký`: `Ngày | Mã cấu kiện | Công tác | Trạng thái | Số BBNT | Người nhập | Ghi chú | ID lần nhập | Thời điểm nhập | Hủy`. Bảy cột đầu giữ đúng như PTSC hiện có; 3 cột sau thêm vào bên phải (setup tự thêm tiêu đề nếu thiếu). Trạng thái: `Đang làm`, `Xong`, `Nghiệm thu`. Dòng có `Hủy` = `Đã hủy` thì bỏ qua (dữ liệu cũ PTSC có Trạng thái `Hủy` cũng bỏ qua). `Hoàn thành toàn bộ` vẫn hiểu như hiện nay.
- **Nghiệm thu theo từng công tác**: `nghiệm thu bọc vỏ NT-31 C64 C65` → mỗi mã một dòng Trạng thái `Nghiệm thu`, Công tác = bọc vỏ, Số BBNT = NT-31. Thiếu công tác → preview báo lỗi, không lưu. Nghiệm thu một công tác chưa Xong → cảnh báo vàng. Dashboard hiện số công tác đã nghiệm thu và danh sách BBNT. Cập nhật tab Hướng dẫn và test.
- Theo dõi ngày bắt đầu và ngày xong từng công tác (từ `Đang làm` / `Xong`), như DAP.

## Sơ đồ (dashboard + form) tổng quát

Không hard-code trục/hàng. Vẽ từ `Vị trí` + `Khu vực`: mỗi khu vực một khối; hàng và dải trục lấy từ dữ liệu khu vực đó.
- Cọc: `A-153` (hàng A, trục 153).
- Dầm: `A-B-153` (dầm ngang giữa hàng A và B tại trục 153) hoặc `A-152-153` (dầm dọc hàng A giữa trục 152 và 153) — vẽ thanh giữa hai cọc như DAP.
- Không có Vị trí → không vẽ, hiện trong danh sách chip theo khu vực (form) / ghi chú (dashboard).
- Bố cục điện thoại/máy tính như DAP và PTSC hiện tại.

## Apps Script dùng chung (một bản deploy cho mọi công trình)

`apps-script/Code.gs` là script **độc lập** (không gắn Sheet): request có `sheet` (ID), script `SpreadsheetApp.openById`. Chỉ ghi khi Sheet đó có khóa `Cho phép form ghi` = `Có` trong `Cấu hình` (chống ghi vào Sheet khác của chủ tài khoản). Giữ LockService, chống ghi trùng theo `ID lần nhập`, hủy = điền `Đã hủy` vào cột Hủy. Hàm `setupSheet(id)` thêm cột/tab/khóa còn thiếu, không xóa gì. URL web app để trong `projects.json` (`"script"` dùng chung ở đầu file) thay vì `Cấu hình`; vẫn đọc `Link Apps Script` trong `Cấu hình` nếu có (để PTSC chạy được ngay với bản đang deploy — kiểm tra tương thích: bản cũ ghi 7 cột).

## Kiểm thử

- `test/*.test.js` chạy bằng node, không dependency: parser (giữ hết test hiện có + nghiệm thu theo công tác), tính tiến độ từ dữ liệu mẫu kiểu DAP và kiểu PTSC (đọc cột theo tên), vị trí sơ đồ, mock Apps Script.
- README tiếng Việt: các trang, cấu trúc Sheet, deploy Apps Script độc lập một lần, thêm công trình mới (copy Sheet mẫu, thêm vào `projects.json`, bật `Cho phép form ghi`).
