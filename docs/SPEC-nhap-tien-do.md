# Spec: form nhập tiến độ PTSC Đình Vũ (`nhap.html`)

Mục tiêu: giống form của repo tham khảo `C:\Users\Thang Minh Pham\dap-pd2-tien-do` (`nhap.html`, `common.js`, `apps-script/Code.gs`, `test/parser.test.js`, README phần form), nhưng **giữ nguyên cấu trúc Sheet PTSC** và dashboard `index.html` hiện có.

## Sheet PTSC (ID `17zurasvU-54SQCI0ZiX64AmdEGYGtky0dJecA9SoFGc`) — KHÔNG đổi cấu trúc

- `Danh mục`: Mã | Loại (Cọc/Dầm) | Nhóm | Phân đoạn (1–5) | Mũi | Vị trí | Ghi chú. ~380 dòng. Cọc có Vị trí dạng `A-33` (hàng A–G, trục 1–165); Dầm hiện chưa có Vị trí.
- `Công tác`: Nhóm | Thứ tự | Công tác. Mỗi nhóm có chuỗi bước riêng (vd Cọc I.1: Đục hà, mài vệ sinh → Quét keo, phun cát → Nối tấm vỏ composite → Ván khuôn, bịt đáy → Bơm vữa → Trám đầu cọc → Dán sợi carbon, sơn). Đọc từ Sheet, không hard-code.
- `Nhật ký`: Ngày | Mã cấu kiện | Công tác | Trạng thái | Số BBNT | Người nhập | Ghi chú. Trạng thái: `Xong`, `Đang làm`, `Hủy`. Công tác đặc biệt `Hoàn thành toàn bộ`. Xem `compute()` trong `index.html` — form phải ghi đúng định dạng mà hàm này đọc.
- `Cấu hình`: Khóa | Giá trị. Thêm khóa `Link Apps Script` (URL web app).

## Yêu cầu

1. `nhap.html` (tiếng Việt, mobile-first) có 2 tab như DAP:
   - **Tin nhắn**: gõ kiểu Zalo, nhiều công tác/nhiều mã một tin, vd `đục hà C64, C65`, `bơm vữa A-33`, `bắt đầu dán sợi C64` (Đang làm), `ngày 28/11 trám đầu cọc C1`, `nghiệm thu NT-12 C64 C65` (ghi Số BBNT). Mã nhận cả **Mã** (C64) lẫn **Vị trí** (A-33) → quy về Mã, preview hiện cả hai.
   - Tên công tác: khớp với tên trong `Công tác` theo nhóm của từng mã; kèm bảng từ viết tắt (bạn soạn, vd "đục"→Đục hà/Đục BT, "keo"/"phun cát"→Quét keo, phun cát, "vỏ"/"composite"→Nối tấm vỏ composite, "ván khuôn"/"bịt đáy", "vữa"/"bơm vữa", "trám", "sợi"/"carbon", "epoxy", "đào bùn", "bê tông"...). Từ khớp theo nhóm của mã (vd "đục" cho Dầm vỡ = Đục BT, tẩy gỉ). Công tác không thuộc nhóm của mã → cảnh báo, không lưu.
   - Preview: chip mã theo nhóm công tác, đổi Bắt đầu/Xong, cảnh báo (đã xong rồi, chưa xong bước trước), mã ngoài Danh mục màu cam chỉ lưu khi xác nhận phát sinh (khi đó thêm dòng vào `Danh mục`).
   - **Sơ đồ**: chọn công tác trước rồi chạm cọc trên mặt bằng (bố cục giống `drawMap` trong `index.html`: 5 phân đoạn, hàng G..A, trục theo phân đoạn); cọc không đủ điều kiện bị mờ. Điện thoại: chọn phân đoạn bằng tab. Dầm chưa có vị trí → hiện danh sách chip theo phân đoạn để chạm.
   - Người nhập nhớ trong localStorage, ngày mặc định hôm nay, hàng đợi offline tự gửi lại, "5 lần nhập gần nhất" có nút Hủy (ghi dòng trạng thái `Hủy` hoặc đánh dấu — chọn cách mà `compute()` bỏ qua đúng).
2. `apps-script/Code.gs`: web app doPost ghi `Nhật ký` (và `Danh mục` khi phát sinh), có khóa (LockService), chống ghi trùng (id lần gửi), `setup()` tạo khóa `Link Apps Script` trong `Cấu hình` nếu thiếu. Không đổi tiêu đề các tab.
3. Dùng chung code đọc Sheet/gviz giữa `index.html` và `nhap.html` qua `common.js` chỉ khi việc tách gọn; không viết lại dashboard. Thêm link "Nhập tiến độ" trên dashboard.
4. `test/parser.test.js` (node, không thêm dependency) cho bộ phân tích tin nhắn: mã/vị trí, nhiều công tác, bắt đầu, ngày, nghiệm thu, mã lạ.
5. README: cách dùng form + các bước deploy Apps Script (như DAP).

Không thêm thư viện, không build step. Trang chạy trên GitHub Pages.
