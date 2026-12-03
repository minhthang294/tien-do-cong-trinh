# Tiến độ công trình

Bộ form nhập + dashboard dùng chung cho nhiều công trình. Mỗi công trình là một Google Sheet; trang web đọc trực tiếp qua gviz, không có build step.

- `index.html` — **Tổng hợp**: mỗi công trình một thẻ (tiến độ, hạn, ngày còn lại, cảnh báo chậm, sản lượng 14 ngày, nhân lực hôm nay, lần nhập hôm nay, báo cáo ngày) và nút **Tải Excel tổng hợp**.
- `du-an.html?p=<slug>` — dashboard một công trình: tiến độ thực tế so với kế hoạch, nhân lực hôm nay, giá trị thực hiện (cần mã), mốc thống kê, tiến độ theo hạng mục, phân loại, đang làm dở, chờ nghiệm thu, mặt bằng, sản lượng 14 ngày, hạng mục theo khu vực, nghiệm thu và bảng chi tiết. Nhận thêm `?sheet=<ID>` cho Sheet chưa có trong `projects.json`.
- `nhap.html?p=<slug>` — form nhập, 4 tab **Sơ đồ / Tin nhắn / Báo cáo ngày / Hướng dẫn**, kèm phần **Ảnh hiện trường**. Cũng nhận `?sheet=<ID>`.
- `bao-cao.html?p=<slug>` — xem lại báo cáo ngày theo ngày, nhân lực, công việc, dự kiến, ảnh và nút Copy Zalo.
- `anh.html?p=<slug>` — lưới ảnh hiện trường theo ngày, lọc theo khoảng ngày và người tải.
- `projects.json` — danh sách công trình và URL Apps Script dùng chung.
- `apps-script/Code.gs` — một bản Apps Script độc lập, không gắn với Sheet nào.
- `common.js` — đọc Sheet, tính tiến độ, kế hoạch, báo cáo ngày, giá trị dự toán, đọc tin nhắn, vị trí sơ đồ, ảnh hiện trường; dùng chung cho các trang và test.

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
- `matBang` (tùy chọn) — hình học mặt bằng đúng tỷ lệ cho dashboard và form. Đơn vị mm, gốc là mép trái phân đoạn 1, X dọc cầu, Y từ mép trên xuống. `phanDoan` khai báo `x`, `dai`, `a0`; `hang` là Y các hàng; `bunke` khai báo `khoi` theo trục và `hang`. Công trình không có khóa này giữ cách vẽ theo dữ liệu như cũ.

## Cache sau khi deploy

GitHub Pages giữ file 10 phút, nên mọi trang dùng `?v=<phiên bản>` cho `styles.css` và `common.js`; `styles.css` cũng thêm `?v=` cho `tokens.css` và `base.css`. Phiên bản duy nhất nằm ở `APP_VERSION` trong `common.js`.

Khi sửa CSS/JS: tăng `APP_VERSION` (ví dụ `2026-12-02-2`), thay cùng giá trị trong mọi URL `?v=` ở `index.html`, `du-an.html`, `nhap.html`, `bao-cao.html`, `anh.html` và hai `@import` của `styles.css`, rồi chạy `node test/cache.test.js`. Nếu trang mới mở mà thiếu hàm `common.js`, trang tự hiện “Trang vừa được cập nhật, đang tải lại…” và reload một lần; lần thứ hai vẫn thiếu thì yêu cầu tải lại, không báo lỗi chia sẻ Sheet.

## Cấu trúc Sheet chung

Đọc **theo tên tiêu đề**, không theo vị trí; cột lạ được bỏ qua. Tên tab và các cột bắt buộc:

- `Cấu hình` — `Khóa | Giá trị`: `Tên công trình`, `Mô tả`, `Ngày khởi công`, `Hạn hoàn thành`, `Cho phép form ghi` (`Có` mới cho ghi). Tùy chọn: `Link Apps Script`, `Mốc thống kê`, `Ngưỡng đúng tiến độ` (mặc định 3 điểm), và `Khởi công <tên khu vực>` (ví dụ `Khởi công Phân đoạn 2` = `2026-11-19`). `Mốc thống kê` viết `Loại: bước; Loại: bước` (ví dụ `Cọc: Đổ vữa; Dầm: Sơn UV`); thiếu khóa thì dashboard lấy bước đầu và bước cuối phổ biến nhất của mỗi `Loại`.
- `Công tác` — `Nhóm | Thứ tự | Công tác`: chuỗi bước theo từng nhóm. Không hard-code công tác trong code.
- `Danh mục` — bắt buộc `Mã | Loại | Nhóm`. Tùy chọn: `Khu vực` **hoặc** `Phân đoạn` (coi là cùng nghĩa; số `1` hiển thị “Phân đoạn 1”), `Mũi`, `Vị trí`, `Nguồn` (`Thiết kế` / `Phát sinh`), `t (cm)`, `Phân loại`, `Ghi chú`.
  - Tiến độ % chỉ tính mục `Nguồn` không phải phát sinh. Phát sinh tổng hợp riêng.
  - `Vị trí`: cọc dạng `A-153`; dầm dạng `A-B-153` (ngang) hoặc `A-152-153` (dọc, kể cả nhiều nhịp như `F-1-11`). Không có vị trí thì không vẽ, hiện thành chip theo khu vực.
- `Nhật ký` — 7 cột đầu như PTSC: `Ngày | Mã cấu kiện | Công tác | Trạng thái | Số BBNT | Người nhập | Ghi chú`; 3 cột thêm bên phải: `ID lần nhập | Thời điểm nhập | Hủy`.
  - `Trạng thái`: `Đang làm`, `Xong`, `Nghiệm thu`. Dòng có `Hủy = Đã hủy` (hoặc dòng cũ có `Trạng thái = Hủy`) bị bỏ qua.
  - `Hoàn thành toàn bộ` vẫn là công tác đặc biệt.
  - Nghiệm thu theo từng công tác: `nghiệm thu bọc vỏ NT-31 C64 C65` ghi mỗi mã một dòng `Nghiệm thu`, đúng công tác, số BBNT NT-31. Thiếu công tác thì form báo lỗi và không lưu; nghiệm thu công tác chưa `Xong` có cảnh báo vàng.
  - Ngày bắt đầu / ngày xong từng công tác lấy từ `Đang làm` / `Xong` như DAP.
- `Ảnh` — `Ngày | Link ảnh | File ID | Người tải | Ghi chú | ID lần tải | Thời điểm tải | Hủy`. Ảnh có `Hủy = Đã hủy` bị bỏ qua khi xem. Tab do `setupSheet` tạo nếu chưa có.
- `Báo cáo ngày` — `Ngày | CHT | Kỹ thuật | Lái xe | Bảo vệ | Công nhân | Việc khác | Dự kiến | Người nhập | ID lần nhập | Thời điểm nhập | Hủy`. Đọc theo tên cột; mọi cột số nằm giữa `Kỹ thuật` và `Việc khác` là một loại nhân lực. Một ngày có thể lưu nhiều lần; dashboard lấy bản mới nhất chưa hủy. `setupSheet` tạo tab nếu thiếu.
- `Kế hoạch` — `Ngày | % kế hoạch lũy kế` (tùy chọn), hoặc thêm cột theo hạng mục: `Ngày | Cọc | Dầm | …`. Có tab thì % kế hoạch nội suy theo tab; cột hạng mục được dùng riêng cho hạng mục đó, thiếu cột thì nội suy chung. Không có tab thì nội suy tuyến tính từ `Ngày khởi công` đến `Hạn hoàn thành`. Thiếu cả hai mốc thì ghi “chưa có kế hoạch”, không đoán.
- `Hạng mục thủ công` — `Hạng mục | % đã làm | Ngày | Người nhập | ID lần nhập | Thời điểm nhập | Hủy` (chỉ %, không có tiền). Danh sách tên lấy từ `Cấu hình` → `Hạng mục thủ công`, cách nhau bởi `;`.
- `Khối lượng cấu kiện` (Sheet chi phí riêng, tùy chọn) — `Mã | Công tác | Khối lượng | Đơn vị | Nguồn`. Có dữ liệu cho một (Loại, Phân loại, Công tác) thì giá trị cấu kiện chia theo khối lượng thay vì chia đều.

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

Khi sửa `Code.gs` (kể cả thêm báo cáo ngày/chi phí): **Deploy → Manage deployments → bút chì → New version → Deploy** để giữ nguyên URL. Không tạo deployment mới nếu muốn giữ URL cũ trong `projects.json`.

Tương thích bản PTSC cũ: form vẫn gửi `id`, `nguoi`, `rows` với `ma/ten/tt/bbnt/ngay`; bản cũ ghi 7 cột và đánh dấu `#nhap:<id>` trong `Ghi chú`. Bản mới đọc được cả hai kiểu. Muốn dùng `Nghiệm thu` và cột `Hủy` riêng thì cần deploy bản mới.

## Ảnh hiện trường

- Trong form `nhap.html`, phần **Ảnh hiện trường** cho chọn hoặc chụp nhiều ảnh, chọn ngày (mặc định ngày đang chọn) và ghi chú. Ảnh được thu nhỏ trên máy bằng canvas (cạnh dài 1600px, JPEG chất lượng 0.8) rồi gửi **từng ảnh một**, có thanh tiến trình. Ảnh chưa gửi nằm trong hàng chờ IndexedDB trên máy và tự gửi lại khi có mạng; ảnh lỗi có nút **Thử lại**. Tải ảnh không cần nhập tiến độ.
- Apps Script dùng chung nhận `action: 'photo'` với `sheet`, `id`, `ngay`, `nguoi`, `ghichu`, `ten`, `mime`, `data` (base64). Ảnh lưu vào Drive của chủ tài khoản tại `Ảnh tiến độ/<Tên công trình>/<yyyy-mm-dd>/`, file được đặt quyền **Anyone with the link: Viewer**, và ghi một dòng vào tab `Ảnh`. Mỗi ảnh tối đa 10 MB, chỉ nhận JPEG/PNG/WebP. Gửi trùng `ID lần tải` không tạo thêm file/dòng. Vẫn cần `Cho phép form ghi = Có`.
- Hủy ảnh bằng `action: 'photo-undo'` (hoặc `action: 'undo'` với cùng `id`): ghi `Đã hủy` vào cột `Hủy`, không xóa file trên Drive.
- Trang `anh.html?p=<slug>` nhóm ảnh theo ngày, mới nhất trước; lọc theo khoảng ngày và người tải. Ảnh nhỏ dùng `drive.google.com/thumbnail?...&sz=w400` và tải lười; bấm vào xem lớn (`sz=w1600`), có nút trước/sau và link mở file gốc. Trang này có link từ dashboard, từ form và từ mỗi thẻ ở trang Tổng hợp (kèm số ảnh hôm nay).

## Báo cáo ngày

- Trong `nhap.html`, tab **Báo cáo ngày** điền sẵn nhân lực theo báo cáo gần nhất: CHT và kỹ thuật là ô chữ, các loại còn lại là số có nút − / +. Công việc thực hiện tự tổng hợp từ `Nhật ký` của ngày đang chọn, nhóm theo công tác và kèm mã.
- Ô **Việc khác** và **Dự kiến công việc ngày mai** mỗi dòng một việc. Khối **Hạng mục khác** lấy tên từ `Cấu hình` → `Hạng mục thủ công` và lưu % vào tab `Hạng mục thủ công`.
- Lưu bằng `action: 'report'` (kèm `manual`), có chống ghi trùng theo `ID lần nhập`, hàng chờ offline và hủy như các loại lưu khác. Lưu riêng % hạng mục bằng `action: 'manualProgress'`.
- **Copy báo cáo Zalo** tạo văn bản đúng mẫu báo cáo hiện tại: tiêu đề từ `Tên công trình` và ngày, nhân lực, công việc thực hiện (tiến độ + việc khác), dự kiến ngày mai; thêm link `anh.html?p=…` nếu ngày đó có ảnh.
- `bao-cao.html?p=<slug>` xem lại theo ngày, có Copy Zalo và Hủy báo cáo của ngày. Trang Tổng hợp báo công trình nào hôm nay chưa có báo cáo ngày.

## Giá trị thực hiện so với dự toán

Đây là **giá trị khối lượng đã thi công** (công tác đã Xong × đơn giá dự toán), không phải tab kế toán theo tháng. Số tiền và đơn giá không nằm trong Sheet công khai, repo hay output Apps Script khi chưa có mã đúng.

### Chuyển file dự toán (chạy trên máy)

1. Đặt file `.xls` (sheet `gia thau`) ở đường dẫn mặc định, hoặc truyền `--src`.
2. Chạy `python -I tools/chuyen-du-toan.py`. Script đọc bằng `xlrd` và ghi `.xlsx` bằng `openpyxl` (cài thêm `python -m pip install openpyxl` nếu thiếu), ghi vào `tools/private/` (đã gitignore, **không commit**):
   - `du-toan.json` — dữ liệu cho kiểm tra/đối chiếu;
   - `du-toan.xlsx` — tab `Dự toán` (đúng cột `Hạng mục | Nhóm dự toán | STT | Công việc | Đơn vị | Khối lượng | Đơn giá | Thành tiền | Loại | Phân loại | Công tác | Cách tính`) và tab `Hệ số`;
   - `bao-cao.md` — tổng đối chiếu tiền, thuế và danh sách dòng không gán được.
3. Script in ra số dòng, trạng thái khớp dòng `GIA DỰ THẦU`, cảnh báo thuế và danh sách dòng không gán được. `python -I tools/chuyen-du-toan.py --self-test` chạy kiểm tra bằng số giả.
4. Tab `Hệ số` ghi `Hệ số sau thuế = 1` (giá `gia thau` là giá cuối cùng, đã gồm chi phí chung, thu nhập chịu thuế, VAT và nhà tạm) và `Hệ số trước thuế = Gxdtt / TỔNG CỘNG` đọc từ `THKP hạng mục`.

### Sheet chi phí riêng

1. Tạo một Google Sheet riêng trên Drive, **không chia sẻ**. Nhập `du-toan.xlsx` vào (hoặc tạo tab `Dự toán`, `Hệ số` rồi dán dữ liệu).
2. Chạy `setupChiPhi('<ID Sheet chi phí>', '<mã xem>')` một lần trong Apps Script để tạo tab `Cấu hình` và lưu SHA-256 của mã. Có thể thêm tab tùy chọn `Khối lượng cấu kiện`: `Mã | Công tác | Khối lượng | Đơn vị | Nguồn`.
3. Chạy `ganSheetChiPhi('<ID Sheet công khai>', '<ID Sheet chi phí>', '<mã xem>')` để lưu ánh xạ trong Script Properties. Hàm này chỉ chạy trong trình soạn Apps Script, không cần đưa lên web.

### Apps Script

- `action: 'tienDoGiaTri'` (không cần mã) chỉ trả `{ ok, coDuToan, pct }`; dashboard dùng cho thanh tiến độ đầu trang. Lỗi hoặc chưa có dự toán thì quay về % theo số bước và ghi rõ cách tính.
- `action: 'chiPhi'` (cần mã) trả tổng dự toán, đã làm, còn lại (trước thuế và sau hệ số), theo hạng mục, theo công tác, hạng mục thủ công và phát sinh chưa có đơn giá. Mã đúng được giữ trong `sessionStorage` của tab; mã sai báo “Mã không đúng”; sai 5 lần trong 15 phút thì khóa 15 phút.
- Cùng quy tắc tính với `common.js`; test đối chiếu hai bên bằng số giả.
- Excel tổng hợp ở trang Tổng hợp **không** chứa tiền.

## Phân đoạn 1 đã xong

`tools/chuyen-pd1.py` chuyển báo cáo khối lượng Phân đoạn 1 (đã hoàn thành) vào `tools/private/pd1.json`: 84 cọc thiết kế, 10 dầm thiết kế, nhật ký `CHUYEN-PD1` ngày `2026-11-23` và khối lượng từng cấu kiện. Chạy:

```
python -I tools/chuyen-pd1.py
```

Script đọc file báo cáo mặc định trong `Downloads` (hoặc `--src`), đọc `tools/private/ban-ve-coc.csv` để tính khối lượng thiết kế PĐ2, và kiểm tra:

- không trùng mã với tab `Danh mục` hiện có (đọc gviz, chỉ đọc);
- tổng khối lượng theo từng bước khớp cột tổng của file;
- công thức `DGKL coc` tái hiện đúng cho 84 cọc PĐ1.

Kết quả phụ: `tools/private/kl-pd2.json` là khối lượng thiết kế PĐ2 tính từ bản vẽ; cọc thiếu thông số hoặc 17 cọc Bunke được chia đều trong nhóm. Chỗ Sheet và bản vẽ lệch nhau thì lấy theo Sheet.

Sau khi kiểm tra, dán `pd1.json` vào tab `Danh mục`, `Nhật ký` của Sheet công khai và tab `Khối lượng cấu kiện` của Sheet chi phí. Dòng nhật ký có ID bắt đầu bằng `CHUYEN-` vẫn tính tiến độ nhưng **không** vào sản lượng theo ngày và tốc độ 7 ngày trên dashboard.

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
node test/report.test.js
node test/status.test.js
node test/charts.test.js
node test/cache.test.js
node test/estimate.test.js
node test/apps-script.test.js
```

Mọi test dùng số tiền giả, không đọc dữ liệu thật. `test/stats.test.js` kiểm tra mốc thống kê, tốc độ, phân loại, danh sách đang làm/chờ nghiệm thu và sản lượng theo ngày. `test/report.test.js` kiểm tra % kế hoạch, tổng hợp công việc, văn bản Zalo, nhân lực theo tên cột và giá trị đã làm (chia đều, theo khối lượng, thủ công, bỏ phát sinh). `test/status.test.js` kiểm tra nhãn nhanh/đúng/chậm, ngưỡng ±3 và kế hoạch theo hạng mục/khu vực. `test/charts.test.js` kiểm tra dữ liệu đường cong S, sản lượng ngày × công tác và nhân lực theo ngày. `test/cache.test.js` kiểm tra mọi trang dùng cùng `?v=APP_VERSION`. `test/estimate.test.js` chạy tự kiểm tra của bộ chuyển dự toán và bộ chuyển PĐ1. `test/apps-script.test.js` dùng SpreadsheetApp, DriveApp, PropertiesService và CacheService giả, không ghi lên Google Sheet hay Drive thật; test này kiểm tra thêm `report`, `manualProgress`, `tienDoGiaTri`, `chiPhi` (mã đúng, mã sai, khóa sau 5 lần, không lộ tiền khi không có mã) và đối chiếu kết quả với `common.js`. `test/common.test.js` kiểm tra hàm nhóm ảnh theo ngày, dòng `CHUYEN-` và tổng hợp theo khu vực.

## Ghi chú

- Không thêm thư viện; chỉ SheetJS qua CDN cho nút tải Excel. Nút Excel cần mạng.
- Dashboard đọc trực tiếp mỗi lần mở; tải lại trang để lấy số liệu mới.
- `Phát sinh` không tính vào % tiến độ chính; dashboard và Excel hiển thị riêng.
