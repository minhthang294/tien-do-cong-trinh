# Tiến độ công trình

Bộ form nhập + dashboard dùng chung cho nhiều công trình. Mỗi công trình là một Google Sheet; trang web đọc trực tiếp qua gviz, không có build step.

- `index.html` — **Tổng hợp**: mỗi công trình một thẻ (tiến độ, hạn, ngày còn lại, cảnh báo chậm, sản lượng 14 ngày, nhân lực hôm nay, lần nhập hôm nay, báo cáo ngày) và nút **Tải Excel tổng hợp**.
- `du-an.html?p=<slug>` — dashboard một công trình: tiến độ toàn dự án so với kế hoạch, nhân lực hôm nay, giá trị thực hiện công khai, mốc thống kê, tiến độ theo hạng mục, phân loại, rồi các tab **PĐ1 · PĐ2 · PĐ3** (tiến độ từng công tác, mặt bằng, đang làm dở, chờ nghiệm thu, sản lượng 14 ngày, bảng chi tiết lọc sẵn). Nhận thêm `?sheet=<ID>` cho Sheet chưa có trong `projects.json`.
- `nhap.html?p=<slug>` — form nhập, 4 tab **Sơ đồ / Tin nhắn / Báo cáo ngày / Hướng dẫn**, kèm phần **Ảnh hiện trường**. Cũng nhận `?sheet=<ID>`.
- `bao-cao.html?p=<slug>` — xem lại báo cáo ngày theo ngày, nhân lực, công việc, dự kiến, ảnh và nút Copy Zalo.
- `anh.html?p=<slug>` — lưới ảnh hiện trường theo ngày, lọc theo khoảng ngày và người tải.
- `projects.json` — danh sách công trình và URL Apps Script dùng chung.
- `apps-script/Code.gs` — một bản Apps Script độc lập, không gắn với Sheet nào.
- `common.js` — đọc Sheet, tính tiến độ, kế hoạch, báo cáo ngày, giá trị dự toán, đọc tin nhắn, vị trí sơ đồ, ảnh hiện trường; dùng chung cho các trang và test.

Thiếu hoặc sai `p` (và không có `sheet`) thì trang tự về `index.html`. Mục có `sheet` rỗng hiện **Đang chuẩn bị dữ liệu**, không báo lỗi.

## projects.json

```json
{
  "script": "https://script.google.com/macros/s/.../exec",
  "projects": [
    { "slug": "ptsc", "ten": "PTSC Đình Vũ", "sheet": "17zurasvU-54SQCI0ZiX64AmdEGYGtky0dJecA9SoFGc" },
    { "slug": "dap", "ten": "DAP – Phân đoạn 2", "sheet": "", "khuVucThuoc": { "Bunke": "Phân đoạn 2" } }
  ]
}
```

- `script` dùng chung cho mọi công trình. Thứ tự lấy URL Apps Script, giống nhau ở mọi trang: `script` của công trình trong `projects.json` → `script` dùng chung → khóa `Link Apps Script` trong tab `Cấu hình`. Hàm chung là `apiUrlFor()` trong `common.js`.
- `slug` là phần sau `?p=`; không đổi sau khi đã chia sẻ link.
- `sheet` là ID trong URL `.../spreadsheets/d/<ID>/edit`. Để trống khi chưa có Sheet.
- `khuVucThuoc` (tùy chọn) — ánh xạ tên khu vực sang phân đoạn mà không sửa Sheet, ví dụ `{ "Bunke": "Phân đoạn 2" }`. Cọc bunke vẫn nằm đúng vị trí dưới cầu chính trên mặt bằng.
- `matBang` (tùy chọn) — hình học mặt bằng đúng tỷ lệ cho dashboard và form. Đơn vị mm, gốc là mép trái phân đoạn 1, X dọc cầu, Y từ mép trên xuống. `phanDoan` khai báo `x`, `dai`, `a0`; `hang` là Y các hàng; `bunke` khai báo `khoi` theo trục và `hang`. Công trình không có khóa này giữ cách vẽ theo dữ liệu như cũ.
- `matBang.khoi` (tùy chọn) — mặt bằng nhiều khối cho công trình CSB: `{ "khoi": [{ "ten", "khuVuc": ["Cầu chính"], "goc": [x, y], "xoay": 0, "truc": { "1": 0, ... }, "hang": { "A": 0, ... } }] }`. Mỗi khối vẽ tại `goc`, xoay theo `xoay`; cấu kiện được chọn khối theo `Khu vực` rồi tra trục/hàng trong lưới của khối đó.

## Cache sau khi deploy

GitHub Pages giữ file 10 phút, nên mọi trang dùng `?v=<phiên bản>` cho `styles.css` và `common.js`; `styles.css` cũng thêm `?v=` cho `tokens.css` và `base.css`. Phiên bản duy nhất nằm ở `APP_VERSION` trong `common.js`.

Khi sửa CSS/JS: tăng `APP_VERSION` (ví dụ `2026-12-02-2`), thay cùng giá trị trong mọi URL `?v=` ở `index.html`, `du-an.html`, `nhap.html`, `bao-cao.html`, `anh.html` và hai `@import` của `styles.css`, rồi chạy `node test/cache.test.js`. Nếu trang mới mở mà thiếu hàm `common.js`, trang tự hiện “Trang vừa được cập nhật, đang tải lại…” và reload một lần; lần thứ hai vẫn thiếu thì yêu cầu tải lại, không báo lỗi chia sẻ Sheet.

## Cấu trúc Sheet chung

Đọc **theo tên tiêu đề**, không theo vị trí; cột lạ được bỏ qua. Tên tab và các cột bắt buộc:

- `Cấu hình` — `Khóa | Giá trị`: `Tên công trình`, `Mô tả`, `Ngày khởi công`, `Hạn hoàn thành`, `Cho phép form ghi` (`Có` mới cho ghi). Tùy chọn: `Link Apps Script`, `Mốc thống kê`, `Ngưỡng đúng tiến độ` (mặc định 3 điểm). Kế hoạch tính chung toàn dự án từ `Ngày khởi công` đến `Hạn hoàn thành`; không còn dùng khóa `Khởi công <tên khu vực>`. `Mốc thống kê` viết `Loại: bước; Loại: bước` (ví dụ `Cọc: Đổ vữa; Dầm: Sơn UV`); thiếu khóa thì dashboard lấy bước đầu và bước cuối phổ biến nhất của mỗi `Loại`.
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
- `Kế hoạch` — `Ngày | % kế hoạch lũy kế` (tùy chọn), hoặc thêm cột theo hạng mục: `Ngày | Cọc | Dầm | …`. Có tab thì % kế hoạch nội suy theo tab; cột hạng mục được dùng riêng cho hạng mục đó, thiếu cột thì nội suy chung. Không có tab thì nội suy tuyến tính từ `Ngày khởi công` đến `Hạn hoàn thành`. Kế hoạch và nhãn nhanh/đúng/chậm chỉ tính cho toàn dự án và từng hạng mục Cọc/Dầm, không tính riêng từng phân đoạn. Thiếu mốc thì ghi “chưa có kế hoạch”, không đoán.
- `Hạng mục thủ công` — `Hạng mục | % đã làm | Ngày | Người nhập | ID lần nhập | Thời điểm nhập | Hủy` (chỉ %, không có tiền). Danh sách tên lấy từ `Cấu hình` → `Hạng mục thủ công`, cách nhau bởi `;`.
- `Khối lượng cấu kiện` (Sheet chi phí riêng, tùy chọn) — `Mã | Công tác | Khối lượng | Đơn vị | Nguồn`. Có dữ liệu cho một (Loại, Phân loại, Công tác) thì giá trị cấu kiện chia theo khối lượng thay vì chia đều.

Sheet kiểu DAP (thứ tự cột Nhật ký khác, có `ID lần nhập`/`Thời điểm nhập`/`Hủy`) vẫn đọc được vì code dò theo tên cột.

## Phân đoạn

- **Phần đầu dashboard** (thanh tiến độ, % kế hoạch, nhãn nhanh/đúng/chậm, đường cong S, nhân lực, giá trị thực hiện) tính cho **toàn dự án**. Hai hạng mục Cọc và Dầm cũng nhận nhãn nhanh/chậm theo kế hoạch chung.
- **Tab PĐ1 · PĐ2 · PĐ3** nằm ngay dưới phần toàn dự án. Mặc định mở PĐ2; nếu không có PĐ2 thì mở phân đoạn có nhật ký gần nhất. Lựa chọn được ghi vào URL dạng `&pd=2`.
- Mỗi tab chỉ hiện khối lượng đã làm của phân đoạn: % hoàn thành (không có kế hoạch riêng), tiến độ từng công tác, mặt bằng đúng vị trí, đang làm dở, xong chưa nghiệm thu, sản lượng 14 ngày và bảng chi tiết lọc sẵn. PĐ1 đã xong vẫn xem được chi tiết và tab ghi “Hoàn thành”.
- `khuVucThuoc` trong `projects.json` gom khu vực vào phân đoạn. DAP ánh xạ `Bunke` → `Phân đoạn 2`; trong tab PĐ2, Bunke hiện thành nhóm con và trên mặt bằng nằm ngay dưới vị trí thật.
- `nhap.html` cũng có tab sơ đồ PĐ1 · PĐ2 · PĐ3, mặc định PĐ2; PĐ1 mờ vì đã hoàn thành.
- Khối **Phát sinh ngoài thiết kế** ở cuối trang lọc theo phân đoạn đang chọn.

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

## Giá trị thực hiện so với giá trị hợp đồng

Đây là **giá trị khối lượng đã thi công** (công tác đã Xong × đơn giá dự toán), nhân với `Hệ số hợp đồng`, không phải tab kế toán theo tháng.

**Số tiền tổng hợp là công khai**: dashboard hiện ngay, không cần mã, không có ô nhập mã hay `sessionStorage`. Đơn giá, khối lượng dự toán và từng dòng dự toán vẫn **không** nằm trong Sheet công khai, repo hay output Apps Script; Apps Script chỉ trả số tổng hợp và bảng theo hạng mục/công tác.

### Chuyển file dự toán (chạy trên máy)

1. Đặt file `.xls` (sheet `gia thau`) ở đường dẫn mặc định, hoặc truyền `--src`.
2. Chạy `python -I tools/chuyen-du-toan.py`. Script đọc bằng `xlrd` và ghi `.xlsx` bằng `openpyxl` (cài thêm `python -m pip install openpyxl` nếu thiếu), ghi vào `tools/private/` (đã gitignore, **không commit**):
   - `du-toan.json` — dữ liệu cho kiểm tra/đối chiếu;
   - `du-toan.xlsx` — tab `Dự toán` (đúng cột `Hạng mục | Nhóm dự toán | STT | Công việc | Đơn vị | Khối lượng | Đơn giá | Thành tiền | Loại | Phân loại | Công tác | Cách tính`) và tab `Hệ số`;
   - `bao-cao.md` — tổng đối chiếu tiền, thuế và danh sách dòng không gán được.
3. Script in ra số dòng, trạng thái khớp dòng `GIA DỰ THẦU`, cảnh báo thuế và danh sách dòng không gán được. `python -I tools/chuyen-du-toan.py --self-test` chạy kiểm tra bằng số giả.
4. Tab `Hệ số` ghi `Hệ số sau thuế = 1` (giá `gia thau` là giá cuối cùng, đã gồm chi phí chung, thu nhập chịu thuế, VAT và nhà tạm) và `Hệ số trước thuế = Gxdtt / TỔNG CỘNG` đọc từ `THKP hạng mục`. Chủ dự án thêm ba khóa: `Giá trị hợp đồng` (sau thuế), `Tổng giá dự thầu`, `Hệ số hợp đồng` = giá trị hợp đồng / tổng giá dự thầu.

### Sheet chi phí riêng

1. Tạo một Google Sheet riêng trên Drive, **không chia sẻ**. Nhập `du-toan.xlsx` vào (hoặc tạo tab `Dự toán`, `Hệ số` rồi dán dữ liệu). Thêm `Giá trị hợp đồng`, `Tổng giá dự thầu`, `Hệ số hợp đồng` vào tab `Hệ số`. Có thể thêm tab tùy chọn `Khối lượng cấu kiện`: `Mã | Công tác | Khối lượng | Đơn vị | Nguồn`.
2. Chạy `setupChiPhi('<ID Sheet chi phí>')` một lần trong Apps Script để tạo các tab còn thiếu. Không cần mã xem.
3. Chạy lệnh sau trong trình soạn Apps Script để lưu ánh xạ trong Script Properties (không cần đưa lên web). DAP:
   ```js
   ganSheetChiPhi('1ta4EN7YrD0SEErVdLJzppBIC4_SQTFYBTs4a9d1dWig', '1znDTV--LTFGpePGEeJorzvDnfjxiO1TGSudg0T7fNsk')
   ```

### Apps Script

- `action: 'tienDoGiaTri'` (không cần mã) chỉ trả `{ ok, coDuToan, pct }`; dashboard dùng cho thanh tiến độ đầu trang. Lỗi hoặc chưa có dự toán thì quay về % theo số bước và ghi rõ cách tính.
- `action: 'chiPhi'` **không cần mã**. Trả:
  - `giaTriHopDong` (sau thuế) và `giaTriHopDongTruocThue` (= sau thuế × `Hệ số trước thuế`);
  - `daLam` và `conLai`, mỗi số có `sauThue` và `truocThue`;
  - `pct` = đã làm / giá trị hợp đồng;
  - `byHangMuc`, `byCongTac`, `manual` (hạng mục thủ công kèm %);
  - `heSoHopDong`: `false` khi thiếu `Hệ số hợp đồng` (khi đó dùng 1).
  - Không trả đơn giá, khối lượng dự toán hay từng dòng.
- Cùng quy tắc tính với `common.js`; test đối chiếu hai bên bằng số giả.
- Excel tổng hợp ở trang Tổng hợp **không** chứa tiền. Thẻ DAP ở trang Tổng hợp hiện thêm “Đã thực hiện X / Y tỷ”.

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
   Có thể tạo sẵn file `.xlsx` từ 3 CSV (`cau-hinh.csv`, `cong-tac.csv`, `danh-muc.csv`) bằng `python -I tools/tao-cong-trinh.py --src <thư mục> --out <file.xlsx>` (cần `openpyxl`, như bộ chuyển dự toán). Tool kiểm tra mã trùng, nhóm thiếu trong `Công tác` và cảnh báo `Vị trí` không parse được bằng `common.js`; không ghi Google Sheet.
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
node test/tao-cong-trinh.test.js
node test/apps-script.test.js
```

Mọi test dùng số tiền giả, không đọc dữ liệu thật. `test/stats.test.js` kiểm tra mốc thống kê, tốc độ, phân loại, danh sách đang làm/chờ nghiệm thu và sản lượng theo ngày. `test/report.test.js` kiểm tra % kế hoạch, tổng hợp công việc, văn bản Zalo, nhân lực theo tên cột, giá trị đã làm (chia đều, theo khối lượng, thủ công, bỏ phát sinh), hệ số hợp đồng và định dạng tỷ/triệu. `test/status.test.js` kiểm tra nhãn nhanh/đúng/chậm, ngưỡng ±3, kế hoạch toàn dự án (bỏ `Khởi công <khu vực>`) và gom phân đoạn kèm ánh xạ Bunke → PĐ2. `test/charts.test.js` kiểm tra dữ liệu đường cong S, sản lượng ngày × công tác và nhân lực theo ngày. `test/cache.test.js` kiểm tra mọi trang dùng cùng `?v=APP_VERSION`. `test/estimate.test.js` chạy tự kiểm tra của bộ chuyển dự toán và bộ chuyển PĐ1. `test/tao-cong-trinh.test.js` chạy tự kiểm tra của công cụ tạo `.xlsx` bằng CSV giả: đủ tab, đúng tiêu đề, chặn mã trùng/nhóm lạ và cảnh báo vị trí sai. `test/apps-script.test.js` dùng SpreadsheetApp, DriveApp và PropertiesService giả, không ghi lên Google Sheet hay Drive thật; test này kiểm tra thêm `report`, `manualProgress`, `tienDoGiaTri`, `chiPhi` (không cần mã, áp Hệ số hợp đồng, không trả đơn giá hay từng dòng) và đối chiếu kết quả với `common.js`. `test/common.test.js` kiểm tra hàm nhóm ảnh theo ngày, dòng `CHUYEN-`, tổng hợp theo khu vực và thứ tự URL Apps Script `project.script → script dùng chung → Link Apps Script`.

## Ghi chú

- Không thêm thư viện; chỉ SheetJS qua CDN cho nút tải Excel. Nút Excel cần mạng.
- Dashboard đọc trực tiếp mỗi lần mở; tải lại trang để lấy số liệu mới.
- `Phát sinh` không tính vào % tiến độ chính; dashboard và Excel hiển thị riêng.
