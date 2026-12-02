# Spec: ảnh hiện trường

Làm sau khi xong `SPEC-chung.md`. Ảnh tải chung theo ngày và công trình, **không gắn mã cấu kiện hay công tác**. Ảnh đã có dấu ngày giờ do app chụp ảnh đóng sẵn, nên không đóng dấu thêm.

- **Form** (`nhap.html`): thêm phần "Ảnh hiện trường": chọn hoặc chụp nhiều ảnh, Ngày (mặc định ngày đang chọn), Ghi chú tùy chọn. Ảnh được thu nhỏ trên máy trước khi gửi (canvas, cạnh dài 1600px, JPEG chất lượng 0.8). Gửi **từng ảnh một**, có thanh tiến trình. Ảnh lỗi thì thử lại được, và ảnh chưa gửi nằm trong hàng đợi offline (IndexedDB, vì localStorage không đủ chỗ). Tải ảnh lên không bắt buộc phải nhập tiến độ.
- **Apps Script** (script dùng chung): `action: 'photo'`, gồm sheet ID, ngày, người, ghi chú, tên file và dữ liệu base64.
  - Lưu ảnh vào Drive của chủ tài khoản, trong thư mục `Ảnh tiến độ/<Tên công trình>/<yyyy-mm-dd>/`, tạo thư mục nếu chưa có. Cho file quyền "Anyone with the link: Viewer".
  - Ghi một dòng vào tab `Ảnh` của Sheet công trình: `Ngày | Link ảnh | File ID | Người tải | Ghi chú | ID lần tải | Thời điểm tải | Hủy`. Tạo tab nếu chưa có.
  - Chống ghi trùng theo `ID lần tải`. Vẫn áp dụng điều kiện `Cho phép form ghi = Có`. Mỗi ảnh tối đa 10 MB, chỉ nhận image/jpeg, png, webp.
  - Hủy ảnh: điền `Đã hủy` vào cột Hủy. Không xóa file trên Drive.
- **Trang xem ảnh** `anh.html?p=<slug>`: lưới ảnh nhóm theo ngày, mới nhất trước, lọc theo khoảng ngày và người tải. Ảnh thu nhỏ dùng `https://drive.google.com/thumbnail?id=<FileID>&sz=w400`, bấm vào thì xem ảnh lớn (`sz=w1600`, có nút trước/sau) và có link mở file gốc. Dùng lazy-load. Có link tới trang này từ dashboard công trình, từ form, và từ mỗi thẻ ở trang Tổng hợp (kèm số ảnh hôm nay).
- **Kiểm thử**: mock Apps Script cho `photo` (tạo thư mục, ghi trùng, sai loại file, Sheet chưa bật quyền ghi), và hàm nhóm ảnh theo ngày. Cập nhật README và tab Hướng dẫn.
