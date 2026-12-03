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

## 3b. Lỗi cache sau mỗi lần cập nhật (đã xảy ra trên trang thật)

- **Lỗi:** GitHub Pages cho trình duyệt giữ file 10 phút (`max-age=600`). Ngay sau một lần deploy, trình duyệt có thể ghép `du-an.html` mới với `common.js` cũ đang cache. Kết quả là `areaSummary is not defined` và trang báo "Không đọc được sổ tiến độ".
- **Sửa:**
  - Mọi `<script src>` và `<link rel=stylesheet>` nội bộ trên mọi trang (`common.js`, `tokens.css`, `base.css`, `styles.css`) thêm `?v=<phiên bản>`. Phiên bản lấy từ một hằng duy nhất, cập nhật mỗi lần sửa, ví dụ ngày giờ build `2026-12-02-1`. Ghi cách bump vào README.
  - Thêm một test kiểm tra mọi trang dùng cùng một `?v=`.
  - **Phòng thủ:** nếu khi chạy thiếu một hàm của `common.js` (`typeof fn !== 'function'`), trang hiện thông báo "Trang vừa được cập nhật, đang tải lại…" và tự `location.reload()` **một lần** (chặn lặp bằng `sessionStorage`), không báo lỗi chia sẻ Sheet. Lỗi đọc Sheet thật thì vẫn báo như cũ.

## 3c. Mặt bằng đúng theo bản vẽ thiết kế (dashboard và form)

Chủ dự án báo sơ đồ hiện tại sai so với thiết kế. Phải sửa 3 điểm: **vị trí cọc theo lưới trục thật**, **vị trí Bunke**, và **vẽ mờ cả các cọc không sửa** để dễ định vị.

**Nguồn hình học.** Lấy từ bản vẽ "Mặt bằng cầu chính (2/2)" và "Mặt bằng nhóm cọc". Đơn vị là mm, gốc tọa độ là mép trái phân đoạn 1, trục X dọc cầu, trục Y từ mép trên xuống.

**Cầu chính:**
- 3 phân đoạn nối liền nhau, mỗi phân đoạn dài 55.000. Mép trái: PĐ1 = 0, PĐ2 = 55.000, PĐ3 = 110.000.
- Trục lưới trong phân đoạn có số đầu `a0` (PĐ1 = 1, PĐ2 = 49, PĐ3 = 97) gồm 16 trục, số trục `a0 + 1 + 3k` với k = 0..15. Tọa độ X = mép trái phân đoạn + 1.250 + 3.500·k. Ví dụ PĐ2: trục 50 ở 56.250, trục 95 ở 108.750.
- Cọc số n, đặt `m = n − a0`, `k = floor(m/3)`, `r = m mod 3`:
  - `r = 1`: cọc nằm ngay trên trục k. Hàng K, H, G chỉ có cọc kiểu này.
  - `r = 0`: cọc bên trái trục k, X − 600.
  - `r = 2`: cọc bên phải trục k, X + 600.
  - Hàng I và F có cọc `r = 0` và `r = 2`, tức hai cọc hai bên trục.
  - Đã kiểm với bản vẽ: I57 (phải trục 56), I67/I69 (hai bên trục 68), H53, H59, G83, F64 (trái trục 65), F73/F75 (hai bên trục 74), F76 (trái trục 77).
- Tọa độ Y của các hàng: K = 750, I = 2.750, H = 6.250, G = 9.750, F = 13.250. Mép sàn cầu chính: 0 và 14.000.
- **Cọc không sửa:** vẽ ô vuông nhỏ màu nhạt cho mọi vị trí lưới. K, H, G mỗi trục một cọc; I, F mỗi trục hai cọc. Nhờ vậy người xem đếm được trục. Cọc có trong Danh mục thì tô theo màu công tác hiện tại, như hiện nay.
- **Dầm:** vẽ thanh giữa các cọc, dùng đúng tọa độ trên.
  - `F-66-67`: dầm dọc hàng F, từ cọc 66 đến 67.
  - `I-H-92`: dầm ngang, trục chứa cọc 92, từ hàng I đến H.
  - `I-96`: một nhịp ở cọc 96.

**Bunke** (trụ đỡ bunke, nằm phía dưới hàng F, ngoài mép sàn Y = 14.000):
- Mỗi khối rộng 6.700, gồm 3 trục bunke cách nhau 3.000. Trục đầu cách mép trái khối 350.
- Hàng bunke theo Y: e = 15.000, d = 18.000, b = 21.000, a = 24.000. Hàng c = 19.500 chỉ dùng nếu có mã hàng C.
- Mép trái các khối (ước từ bản vẽ scan, sai số khoảng ±300):
  - trục 147–149: X ≈ 27.600
  - trục 150–152: X ≈ 50.000 (khối nằm vắt qua ranh PĐ1/PĐ2)
  - trục 153–155: X ≈ 72.600 (dưới trục 65–67 của PĐ2, đúng bản vẽ dầm 2/60)
  - trục 156–158: X ≈ 87.100
- **Bunke phải nằm ngay dưới cầu chính, đúng vị trí X**, không tách thành dải riêng phía trên. Cọc góc khối vẽ hình thoi, các cọc giữa vẽ ô vuông, giống ký hiệu bản vẽ.
- Mã cọc `A152` nghĩa là hàng a, trục bunke 152. Mã bunke trong PĐ1 kiểu `A2`, `C5`, `E14` theo trục cầu chính (khối lớn dưới trục 2–14 của PĐ1): đặt X theo trục cầu chính, Y theo hàng a/c/e.

**Hiển thị:**
- Toàn bộ mặt bằng là một SVG theo đúng tỷ lệ mét: 3 phân đoạn nối nhau, bunke treo bên dưới.
- Máy tính: xem toàn cảnh, có tab hoặc nút phóng đến từng phân đoạn.
- Điện thoại: tab chọn phân đoạn, cuộn ngang được. Bunke luôn hiện cùng phân đoạn chứa nó.
- Nhãn mã chỉ ghi cho cọc trong Danh mục. Tránh chồng nhãn: cặp cọc I/F gần nhau thì một nhãn đặt trên, một nhãn đặt dưới.
- Cấu hình hình học đặt trong `projects.json` (khóa `matBang` của DAP) để code không hard-code. Công trình không có khóa này (PTSC) giữ cách vẽ hiện tại.
- **Test:** tọa độ của các mã đã kiểm ở trên, cọc bunke `A153` / `E155`, khối 150–152 vắt ranh phân đoạn, và dầm `F-79-84`.

## 4. Ràng buộc

- Giữ nguyên mọi wiring: id, link, field, handler, hàng đợi offline, các action Apps Script.
- Mọi test trong `test/` phải qua. Thêm test cho hàm tính dữ liệu biểu đồ: đường cong S lũy kế, gom sản lượng theo ngày × công tác, gom nhân lực theo ngày.
- Chạy sloplint của Hallmark: `--scope app --render --kept`, sửa hết FAIL.
- Chụp bằng Chrome headless `du-an.html?p=dap` và `?p=ptsc` ở 1366px và 390px, cùng `index.html`. Tự nhìn ảnh, sửa chữ chồng nhau và tràn. Console không được có lỗi.
- Không git commit. Không ghi Sheet/Drive thật. Không đưa số tiền thật vào file được commit.

## 5. Dữ liệu DAP đã cập nhật trên Sheet (để biết khi kiểm tra)

- Sheet DAP hiện có 249 cấu kiện và 957 dòng nhật ký hiệu lực.
- Khu vực: `Phân đoạn 1` (đã xong), `Phân đoạn 2` (trước đây là "Cầu chính"), `Phân đoạn 3`, `Bunke`. Không còn khu vực tên "Cầu chính", nên bỏ mọi chỗ code đổi nhãn "Cầu chính" thành "Phân đoạn 2 (Cầu chính)".
- Tên công trình đã đổi thành "Báo cáo tiến độ thi công – Cầu chính cảng DAP". Sửa `projects.json` cho DAP thành `"ten": "DAP – Cầu chính"`.
- Mã dầm cụm của PĐ1 là `F-24-28` (Ghi chú: Cụm F-24-25 / F-25-27 / F-27-28). Trong `tools/private/pd1.json` mã cụm này đang viết dài, cần đổi khóa sang `F-24-28`.
