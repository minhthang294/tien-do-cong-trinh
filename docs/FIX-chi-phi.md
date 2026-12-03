# Sửa phần giá trị thực hiện: so với giá trị hợp đồng, xem công khai

Chủ dự án quyết định (2026-12-02):
- So giá trị đã làm với **giá trị hợp đồng**, không so với tổng giá dự thầu.
- **Hiện số tiền cho mọi người xem**, không cần mã. Bỏ hẳn ô nhập mã, `sessionStorage`, chống dò mã và hash.
- Vẫn **không** để đơn giá hay từng dòng dự toán trong Sheet công khai hoặc trong repo. Apps Script chỉ trả về số tổng hợp.

## Sheet chi phí riêng (đã tạo, chủ tài khoản sở hữu, không chia sẻ)

- ID: `1znDTV--LTFGpePGEeJorzvDnfjxiO1TGSudg0T7fNsk`.
- Các tab:
  - `Dự toán`: 12 cột như `tools/private/du-toan.xlsx`.
  - `Hệ số` (Khóa | Giá trị). Thêm 3 khóa mới:
    - `Giá trị hợp đồng`
    - `Tổng giá dự thầu`
    - `Hệ số hợp đồng` = giá trị hợp đồng / tổng giá dự thầu
  - `Khối lượng cấu kiện`: Mã | Công tác | Khối lượng | Đơn vị | Nguồn, gồm PĐ1, PĐ2, PĐ3.
  - `Cấu hình`.

## Sửa code

1. **Apps Script**
   - `ganSheetChiPhi(congKhaiId, chiPhiId)`: bỏ tham số mã; vẫn nhận tham số thứ ba nếu có để tương thích, nhưng bỏ qua.
   - `action: 'chiPhi'` không cần mã. Trả về:
     - `giaTriHopDong` (sau thuế) và `giaTriHopDongTruocThue` (= sau thuế × `Hệ số trước thuế`)
     - `daLam` và `conLai`, mỗi số có bản sau thuế và trước thuế. Mọi số tiền dự thầu nhân với `Hệ số hợp đồng`.
     - `pct` = đã làm / tổng
     - theo hạng mục La Mã, theo công tác, các hạng mục thủ công kèm %
   - Không trả về đơn giá, khối lượng dự toán hay từng dòng.
   - `tienDoGiaTri` giữ nguyên.
   - Thiếu `Hệ số hợp đồng` thì dùng 1, và trả thêm cờ `heSoHopDong: false`.
2. **Dashboard**
   - Khối "Giá trị thực hiện" hiện ngay, không có nút.
   - **Tiêu đề số:** "Giá trị hợp đồng", "Đã thực hiện", "Còn lại", và % đã thực hiện.
   - **Biểu đồ:**
     - thanh ngang đã làm so với giá trị hợp đồng
     - bảng/biểu đồ theo hạng mục
     - bảng/biểu đồ theo công tác
   - **Định dạng tiền:** dạng `12,35 tỷ` / `850 triệu`; tooltip hiện số đầy đủ. Dòng phụ ghi giá trị trước thuế.
   - Đang tải: skeleton. Lỗi hoặc chưa gắn Sheet chi phí: một dòng "Chưa có số liệu giá trị", không báo lỗi to.
   - Trang Tổng hợp: thẻ DAP thêm "Đã thực hiện X / Y tỷ".
3. **Test**
   - Mock Apps Script: `chiPhi` không cần mã; áp hệ số hợp đồng; kết quả không chứa đơn giá.
   - Định dạng tỷ/triệu.
   - Dùng số giả.
4. **README**
   - Bỏ phần mã xem.
   - Ghi rõ số tiền tổng hợp là công khai.
   - Ghi cách chạy `ganSheetChiPhi('1ta4EN7YrD0SEErVdLJzppBIC4_SQTFYBTs4a9d1dWig', '1znDTV--LTFGpePGEeJorzvDnfjxiO1TGSudg0T7fNsk')`.

## Ràng buộc

- Giữ hệ giao diện và biểu đồ của vòng `FIX-giao-dien-2.md`, gồm skill dataviz và `validate_palette.js`.
- Không đưa số tiền thật vào file được commit.
- Không commit. Không ghi vào Sheet thật.
- Mọi test phải qua, Chrome headless không có lỗi console.

## Bổ sung: tách theo phân đoạn (chủ dự án yêu cầu 2026-12-02)

- **Tách riêng PĐ1, PĐ2, PĐ3** để dễ theo dõi. Hiện đang thi công **PĐ2**.
- **Phần đầu trang tính cho toàn dự án** (toàn cầu chính) và đứng trên các tab phân đoạn:
  - thanh tiến độ, % kế hoạch, nhãn nhanh/đúng/chậm
  - đường cong S
  - nhân lực
  - giá trị thực hiện
  - Kế hoạch dùng `Ngày khởi công` → `Hạn hoàn thành` của cả dự án.
  - Nhãn nhanh/chậm cho từng hạng mục Cọc / Dầm cũng tính trên toàn dự án.
- **Không tính kế hoạch hay nhãn nhanh/chậm riêng cho từng phân đoạn.** Bỏ việc dùng khóa `Khởi công <khu vực>`.
- **Tab phân đoạn** (`PĐ1 · PĐ2 · PĐ3`), đặt ngay dưới phần toàn dự án:
  - Mặc định mở **PĐ2**, hoặc phân đoạn có nhật ký gần nhất. Lưu lựa chọn vào URL (`&pd=2`).
  - Mỗi tab gồm: % hoàn thành của phân đoạn (không có kế hoạch), tiến độ từng công tác, mặt bằng phân đoạn đó (bunke bên dưới đúng vị trí), đang làm dở, xong chưa nghiệm thu, sản lượng 14 ngày của phân đoạn, bảng chi tiết lọc sẵn theo phân đoạn.
  - PĐ1 đã xong: tab ghi "Hoàn thành" và vẫn xem được chi tiết.
- **Bunke:**
  - Cọc bunke trục 152–158, đang có Khu vực `Bunke`, thuộc PĐ2. Hiện trong tab PĐ2 thành nhóm con "Bunke".
  - Cọc bunke của PĐ1 (trục 145–151 và các mã A/C/E theo trục cầu chính) đã ở PĐ1.
  - Làm bằng cách ánh xạ trong `projects.json` (ví dụ `"khuVucThuoc": {"Bunke": "Phân đoạn 2"}`), **không sửa Sheet**.
- **Form nhập** (`nhap.html`): tab Sơ đồ cũng có `PĐ1 · PĐ2 · PĐ3`, mặc định PĐ2. PĐ1 mờ vì đã xong.
- **Phát sinh** vẫn ở khối cuối trang, có lọc theo phân đoạn.
- **Test**: chọn tab mặc định, gom dữ liệu theo phân đoạn kèm ánh xạ Bunke → PĐ2, và nhãn nhanh/chậm chỉ tính cho toàn dự án.

## Bổ sung: thứ tự URL Apps Script

`du-an.html` dòng ~1172 đang ưu tiên `Link Apps Script` trong Cấu hình trước script dùng chung. Sheet PTSC còn link script cũ (gắn Sheet) nên sẽ gọi nhầm. Sửa cho **mọi trang** (`du-an.html`, `bao-cao.html`, `nhap.html`, `anh.html`, `index.html`) dùng cùng một thứ tự, đặt trong một hàm chung ở `common.js`: `project.script` → `projects.json` `script` dùng chung → `Link Apps Script` trong Cấu hình. Có test cho thứ tự này.
