# Tiến độ công trình

Bộ form nhập + dashboard dùng chung cho nhiều công trình. Mỗi công trình là một Google Sheet; trang web đọc trực tiếp qua gviz, không có build step.

- `index.html` — **Tổng hợp**: mỗi công trình một thẻ (tiến độ, hạn, ngày còn lại, cảnh báo chậm, sản lượng 14 ngày, lần nhập hôm nay) và nút **Tải Excel tổng hợp**.
- `du-an.html?p=<slug>` — dashboard một công trình: mốc thống kê, tiến độ theo hạng mục, phân loại, đang làm dở, chờ nghiệm thu, mặt bằng, sản lượng 14 ngày, hạng mục theo khu vực, nghiệm thu và bảng chi tiết. Nhận thêm `?sheet=<ID>` cho Sheet chưa có trong `projects.json`.
- `nhap.html?p=<slug>` — form nhập, 3 tab **Sơ đồ / Tin nhắn / Hướng dẫn**, kèm phần **Ảnh hiện trường**. Cũng nhận `?sheet=<ID>`.
- `anh.html?p=<slug>` — lưới ảnh hiện trường theo ngày, lọc theo khoảng ngày và người tải.
- `projects.json` — danh sách công trình và URL Apps Script dùng chung.
- `apps-script/Code.gs` — một bản Apps Script độc lập, không gắn với Sheet nào.
- `common.js` — đọc Sheet, tính tiến độ, đọc tin nhắn, vị trí sơ đồ, ảnh hiện trường; dùng chung cho các trang và test.

Thiếu hoặc sai `p` (và không có `sheet`) thì trang tự về `index.html`. Mục có `sheet` rỗng hiện **Đang chuyển dữ liệu**, không báo lỗi.

## projects.json

```json
{
  "script": "https://script.google.com/macros/s/.../exec",
  "projects": [
    { "slug": "ptsc", "ten": "PTSC Đình Vũ", "sheet": "17zurasvU-54SQCI0ZiX64AmdEGYGtky0dJecA9SoFGc" },
    { "slug": "dap", "ten": "DAP – Phân đoạn 2", "sheet": "" }
  ]
}
```

- `script` dùng chung cho mọi công trình. Nếu để trống, form đọc tiếp khóa `Link Apps Script` trong tab `Cấu hình` (để PTSC chạy được ngay với bản đang deploy).
- `slug` là phần sau `?p=`; không đổi sau khi đã chia sẻ link.
- `sheet` là ID trong URL `.../spreadsheets/d/<ID>/edit`. Để trống khi chưa có Sheet.

## Cấu trúc Sheet chung

Đọc **theo tên tiêu đề**, không theo vị trí; cột lạ được bỏ qua. Tên tab và các cột bắt buộc:

- `Cấu hình` — `Khóa | Giá trị`: `Tên công trình`, `Mô tả`, `Ngày khởi công`, `Hạn hoàn thành`, `Cho phép form ghi` (`Có` mới cho ghi). `Link Apps Script` và `Mốc thống kê` là tùy chọn. `Mốc thống kê` viết `Loại: bước; Loại: bước` (ví dụ `Cọc: Đổ vữa; Dầm: Sơn UV`); thiếu khóa thì dashboard lấy bước đầu và bước cuối phổ biến nhất của mỗi `Loại`.
- `Công tác` — `Nhóm | Thứ tự | Công tác`: chuỗi bước theo từng nhóm. Không hard-code công tác trong code.
- `Danh mục` — bắt buộc `Mã | Loại | Nhóm`. Tùy chọn: `Khu vực` **hoặc** `Phân đoạn` (coi là cùng nghĩa; số `1` hiển thị “Phân đoạn 1”), `Mũi`, `Vị trí`, `Nguồn` (`Thiết kế` / `Phát sinh`), `t (cm)`, `Phân loại`, `Ghi chú`.
  - Tiến độ % chỉ tính mục `Nguồn` không phải phát sinh. Phát sinh tổng hợp riêng.
  - `Vị trí`: cọc dạng `A-153`; dầm dạng `A-B-153` (ngang) hoặc `A-152-153` (dọc). Không có vị trí thì không vẽ, hiện thành chip theo khu vực.
- `Nhật ký` — 7 cột đầu như PTSC: `Ngày | Mã cấu kiện | Công tác | Trạng thái | Số BBNT | Người nhập | Ghi chú`; 3 cột thêm bên phải: `ID lần nhập | Thời điểm nhập | Hủy`.
  - `Trạng thái`: `Đang làm`, `Xong`, `Nghiệm thu`. Dòng có `Hủy = Đã hủy` (hoặc dòng cũ có `Trạng thái = Hủy`) bị bỏ qua.
  - `Hoàn thành toàn bộ` vẫn là công tác đặc biệt.
  - Nghiệm thu theo từng công tác: `nghiệm thu bọc vỏ NT-31 C64 C65` ghi mỗi mã một dòng `Nghiệm thu`, đúng công tác, số BBNT NT-31. Thiếu công tác thì form báo lỗi và không lưu; nghiệm thu công tác chưa `Xong` có cảnh báo vàng.
  - Ngày bắt đầu / ngày xong từng công tác lấy từ `Đang làm` / `Xong` như DAP.
- `Ảnh` — `Ngày | Link ảnh | File ID | Người tải | Ghi chú | ID lần tải | Thời điểm tải | Hủy`. Ảnh có `Hủy = Đã hủy` bị bỏ qua khi xem. Tab do `setupSheet` tạo nếu chưa có.

Sheet kiểu DAP (thứ tự cột Nhật ký khác, có `ID lần nhập`/`Thời điểm nhập`/`Hủy`) vẫn đọc được vì code dò theo tên cột.

## Deploy Apps Script dùng chung (một lần)

1. Mở https://script.google.com → **New project** (project độc lập, không cần tạo từ Sheet).
2. Dán toàn bộ `apps-script/Code.gs`, bấm **Lưu**.
3. Trong editor, tạo tạm một hàm để chạy setup cho từng Sheet:
   ```js
   function setupOnce() {
     setupSheet('17zurasvU-54SQCI0ZiX64AmdEGYGtky0dJecA9SoFGc');
   }
   ```
   Chọn `setupOnce` → **Run**, cấp quyền. Hàm này thêm tab/cột/khóa còn thiếu, không xóa dữ liệu. Chạy lại cho từng Sheet mới. Xóa hàm tạm sau khi xong.
4. **Deploy → New deployment → Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Copy **Web app URL** dạng `https://script.google.com/macros/s/.../exec`.
5. Dán URL vào `projects.json` → `script` (dùng chung), hoặc dán vào `Cấu hình` → `Link Apps Script` của từng Sheet.
6. Trong `Cấu hình` của từng Sheet, đặt `Cho phép form ghi` = `Có`. Script chỉ ghi khi đúng khóa này, để không ghi nhầm sang Sheet khác của chủ tài khoản.
7. Mở form, nhập thử một tin, kiểm tra tab `Nhật ký`. Thêm một ảnh, kiểm tra thư mục `Ảnh tiến độ` trên Drive và tab `Ảnh` (lần đầu sẽ cần cấp quyền Drive).

Khi sửa `Code.gs`: **Deploy → Manage deployments → bút → New version → Deploy** để giữ URL.

Tương thích bản PTSC cũ: form vẫn gửi `id`, `nguoi`, `rows` với `ma/ten/tt/bbnt/ngay`; bản cũ ghi 7 cột và đánh dấu `#nhap:<id>` trong `Ghi chú`. Bản mới đọc được cả hai kiểu. Muốn dùng `Nghiệm thu` và cột `Hủy` riêng thì cần deploy bản mới.

## Ảnh hiện trường

- Trong form `nhap.html`, phần **Ảnh hiện trường** cho chọn hoặc chụp nhiều ảnh, chọn ngày (mặc định ngày đang chọn) và ghi chú. Ảnh được thu nhỏ trên máy bằng canvas (cạnh dài 1600px, JPEG chất lượng 0.8) rồi gửi **từng ảnh một**, có thanh tiến trình. Ảnh chưa gửi nằm trong hàng chờ IndexedDB trên máy và tự gửi lại khi có mạng; ảnh lỗi có nút **Thử lại**. Tải ảnh không cần nhập tiến độ.
- Apps Script dùng chung nhận `action: 'photo'` với `sheet`, `id`, `ngay`, `nguoi`, `ghichu`, `ten`, `mime`, `data` (base64). Ảnh lưu vào Drive của chủ tài khoản tại `Ảnh tiến độ/<Tên công trình>/<yyyy-mm-dd>/`, file được đặt quyền **Anyone with the link: Viewer**, và ghi một dòng vào tab `Ảnh`. Mỗi ảnh tối đa 10 MB, chỉ nhận JPEG/PNG/WebP. Gửi trùng `ID lần tải` không tạo thêm file/dòng. Vẫn cần `Cho phép form ghi = Có`.
- Hủy ảnh bằng `action: 'photo-undo'` (hoặc `action: 'undo'` với cùng `id`): ghi `Đã hủy` vào cột `Hủy`, không xóa file trên Drive.
- Trang `anh.html?p=<slug>` nhóm ảnh theo ngày, mới nhất trước; lọc theo khoảng ngày và người tải. Ảnh nhỏ dùng `drive.google.com/thumbnail?...&sz=w400` và tải lười; bấm vào xem lớn (`sz=w1600`), có nút trước/sau và link mở file gốc. Trang này có link từ dashboard, từ form và từ mỗi thẻ ở trang Tổng hợp (kèm số ảnh hôm nay).

## Thêm công trình mới

1. Mở Sheet mẫu → **File → Make a copy**.
2. Chạy `setupSheet('<ID Sheet mới>')` như trên, rồi đặt `Cho phép form ghi` = `Có`.
3. Điền `Tên công trình`, `Mô tả`, `Ngày khởi công`, `Hạn hoàn thành` trong `Cấu hình`; nhập `Công tác` và `Danh mục`.
4. Chia sẻ Sheet: **Bất kỳ ai có đường liên kết → Người xem**.
5. Thêm một mục vào `projects.json`:
   ```json
   { "slug": "cong-trinh-moi", "ten": "Tên công trình", "sheet": "<ID Sheet>" }
   ```
6. Mở `index.html`, `du-an.html?p=cong-trinh-moi`, `nhap.html?p=cong-trinh-moi`, `anh.html?p=cong-trinh-moi`.

## Kiểm thử

Không cần cài dependency:

```
node test/stats.test.js
node test/parser.test.js
node test/common.test.js
node test/map.test.js
node test/apps-script.test.js
```

`test/stats.test.js` kiểm tra mốc thống kê, tốc độ, phân loại, danh sách đang làm/chờ nghiệm thu và sản lượng theo ngày. `test/apps-script.test.js` dùng SpreadsheetApp và DriveApp giả, không ghi lên Google Sheet hay Drive thật; test này cũng kiểm tra `action: 'photo'` (tạo thư mục, ghi trùng, sai loại file, quá 10 MB, chưa bật quyền ghi, hủy ảnh). `test/common.test.js` kiểm tra hàm nhóm ảnh theo ngày.

## Ghi chú

- Không thêm thư viện; chỉ SheetJS qua CDN cho nút tải Excel. Nút Excel cần mạng.
- Dashboard đọc trực tiếp mỗi lần mở; tải lại trang để lấy số liệu mới.
- `Phát sinh` không tính vào % tiến độ chính; dashboard và Excel hiển thị riêng.
