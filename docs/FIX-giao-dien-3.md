# Sửa giao diện vòng 3 (làm cùng `FIX-pd-tab.md`)

Chủ dự án nhận xét dashboard DAP (2026-12-03). Giữ hệ giao diện hiện có (`design.md`, `tokens.css`, `styles.css`) và các quy tắc của skill dataviz (`C:\Users\Thang Minh Pham\AppData\Local\Temp\claude\bundled-skills\2.1.333\ac192841860d4c903e3d42346ef44a0b\dataviz\`). Phần này **thay thế** mọi chỗ mâu thuẫn trong `FIX-chi-phi.md`.

## 1. Mọi báo cáo trên dashboard chia theo phân đoạn

- Đầu trang vẫn là tiến độ chung toàn cầu chính: thanh tiến độ, kế hoạch, nhanh/chậm, đường cong S, nhân lực, giá trị.
- Ngay dưới là ô chọn **PĐ1 · PĐ2 · PĐ3**, mặc định lấy theo khóa `Phân đoạn đang theo dõi`. Lựa chọn lưu vào `&pd=`.
- **Toàn bộ phần còn lại** đều lọc theo phân đoạn đang chọn:
  - mốc thống kê
  - tiến độ từng công tác
  - phân loại
  - đang làm dở
  - xong chưa nghiệm thu
  - mặt bằng
  - sản lượng ngày
  - nghiệm thu
  - phát sinh
  - bảng chi tiết
- **Không còn khu vực "Bunke" riêng.** Mỗi cọc bunke thuộc phân đoạn chứa **tọa độ X của nó** trên mặt bằng, tính từ `matBang` trong `projects.json`. Ví dụ:
  - khối 150–152 vắt qua ranh: trục 150 và 151 thuộc PĐ1, trục 152 thuộc PĐ2
  - khối 153–155 và 156–158 thuộc PĐ2
  - các mã A/C/E theo trục cầu chính thuộc phân đoạn của trục đó
- Bỏ ánh xạ `"Bunke": "Phân đoạn 2"` nếu vòng trước đã thêm. Không sửa Sheet.
- Trong mỗi phân đoạn, bunke chỉ là một nhóm con nhỏ trong bảng chi tiết, có thể lọc. Không phải một khu vực riêng.
- Test: gán phân đoạn cho `A150`, `B151`, `A152`, `E155`, `A158`, `A2`, `E14`.

## 1b. Mốc thống kê theo phân đoạn, mỗi ô một màu

- Các ô mốc (`Mốc thống kê` trong Cấu hình, cùng ô "Phát sinh đã thi công") tính **theo phân đoạn đang chọn**. Ví dụ "Cọc qua bước Đổ vữa 37/57" là của PĐ2.
- **Mỗi ô một màu riêng, theo màu của công tác mà ô đó đo**, dùng đúng bảng màu phân loại các bước ở mục 3:
  - viền trên hoặc dải màu bên trái ô
  - thanh tiến độ trong ô
  - nền ô tint rất nhạt cùng hue
- Chữ và số vẫn dùng màu chữ, không dùng màu series. Đủ tương phản.
- Ô "Phát sinh" dùng màu trung tính riêng, không trùng màu bước nào.
- PĐ1: các ô hiện đầy và có nhãn "Hoàn thành".

## 2. Không để trang dài ngoằng

- Mỗi khối có danh sách dài (đang làm dở, xong chưa nghiệm thu, phát sinh, bảng chi tiết, nghiệm thu) đặt trong một **khung cao tối đa khoảng 420px trên máy tính, 360px trên điện thoại**, cuộn bên trong. Tiêu đề khung và tiêu đề bảng giữ cố định (sticky).
- **"Xong, chưa nghiệm thu"** và **"Đang làm dở"**:
  - Mặc định chỉ hiện mỗi công tác một dòng: tên công tác, số cấu kiện, và một thanh nhỏ.
  - Bấm vào dòng thì mở danh sách chip mã của công tác đó (accordion), mỗi lúc chỉ mở một công tác.
  - Hai khối đặt cạnh nhau, cao bằng nhau.
- Mặt bằng: một phân đoạn mỗi lần, đúng tỷ lệ, cuộn ngang trên điện thoại.

## 3. Phân loại: các công tác phải phân biệt được

- Hiện các bước dùng thang tuần tự một hue nên gần như cùng màu. Chuyển sang **bảng màu phân loại cho các bước** (7 bước cọc, 9 bước dầm, 3 bước dầm bong vỡ). Mỗi bước một hue khác nhau, theo thứ tự cố định, **dùng cùng màu ở mọi nơi**: phân loại, tiến độ công tác, mặt bằng, sản lượng ngày.
- **Chạy `validate_palette.js`** với các cặp liền kề, nền sáng (và nền tối nếu có). Sửa đến khi hết FAIL, rồi ghi kết quả vào báo cáo cuối.
- Thanh phân loại có chú giải. Mỗi đoạn đủ rộng thì ghi số trực tiếp bên trong; hover/chạm hiện "Nhóm II · Bọc vỏ composite: 12 cọc".
- Chưa thi công: xám nhạt. Hoàn thành: màu bước cuối kèm dấu ✓ trong chú giải.

## 4. Sản lượng theo ngày: quay lại dạng bảng như bản cũ

- Dùng lại dạng **bảng nhiệt** của dashboard DAP cũ (`git -C "C:\Users\Thang Minh Pham\dap-pd2-tien-do" show c2e6ef7:index.html`, phần "Sản lượng theo ngày"):
  - hàng là công tác, cột là 14 ngày (dd/mm)
  - ô ghi số mã Xong; ô đậm hơn là nhiều hơn; ô trống là 0
  - dấu `*` đánh dấu có cọc phát sinh
  - hover/chạm hiện danh sách mã
  - có cột tổng theo hàng và hàng tổng theo ngày
- Bỏ biểu đồ cột xếp chồng hiện tại, hoặc đưa xuống dạng "xem biểu đồ" thu gọn. Mặc định hiện bảng.
- Màu ô theo thang tuần tự một hue. Chữ trong ô dùng màu chữ, đủ tương phản.

## 5. Animation tinh tế

- **Khi biểu đồ vào màn hình lần đầu** (dùng IntersectionObserver), chạy một lần:
  - thanh tiến độ và thanh ngang mọc ra bằng `transform: scaleX()` từ gốc trái
  - đường cong S vẽ dần bằng `stroke-dashoffset`
  - con số lớn đếm từ 0 lên giá trị, khoảng 600ms
  - ô bảng nhiệt hiện dần bằng `opacity`, lệch nhẹ theo cột
- **Thời lượng:** 400–800ms, easing `cubic-bezier(.2,.7,.2,1)`. Khi đổi tab phân đoạn thì chuyển nhanh khoảng 200ms.
- **Ràng buộc (Hallmark floor):**
  - chỉ animate `transform`, `opacity`, `stroke-dashoffset`
  - không `transition: all`
  - không animate `width`, `height`, `top`, `left`
  - có `prefers-reduced-motion: reduce` thì bỏ hết animation
  - nội dung luôn hiện đủ khi không có JS
- **Hover:** thanh/ô sáng lên nhẹ, tooltip hiện ngay. Không có hiệu ứng nảy hay xoay.

## 6. Ràng buộc chung

- Giữ mọi wiring. Mọi test phải qua. Thêm test cho gán phân đoạn của bunke, lọc theo phân đoạn, và dữ liệu bảng nhiệt.
- Chạy Hallmark sloplint `--scope app --render --kept`, sửa hết FAIL.
- Chụp Chrome headless `du-an.html?p=dap&pd=2`, `&pd=1`, `&pd=3` và `?p=ptsc`, mỗi trang ở 1366 và 390. Tự xem ảnh. Console không có lỗi. Trang ở 1366 không được dài quá khoảng 6 màn hình.
- Không commit. Không ghi Sheet/Drive thật. Không có số tiền thật trong file được commit.

## 7. Nhân lực: không dùng biểu đồ cột

Chủ dự án chê biểu đồ cột nhân lực xấu. Đổi theo `references/choosing-a-form.md` của dataviz (con số chính kèm xu hướng):

- **Con số lớn** "28 người" (tổng hôm nay) và ngày của báo cáo.
- **Một thanh ngang xếp chồng** thể hiện thành phần hôm nay: CHT · Kỹ thuật · Công nhân · Lái xe · Bảo vệ. Loại nào bằng 0 thì ẩn khỏi thanh nhưng vẫn ghi trong chú giải. Mỗi đoạn có nhãn trực tiếp (ví dụ "Công nhân 24"). Tên CHT và kỹ thuật hiện dưới dạng chip nhỏ.
- **Xu hướng 14 ngày** là một đường/area mảnh (sparkline lớn, cao khoảng 80px): vạch hôm nay, chấm ở điểm cuối, tooltip theo ngày (tổng và từng loại). Ngày không có báo cáo để trống, không nối qua.
- Bỏ hẳn cột xếp chồng nhân lực.

## 8. Làm đẹp toàn trang, trang trí nhẹ theo chủ đề công trường

Mục tiêu là trông như một bản vẽ kỹ thuật / bảng tin công trường được thiết kế cẩn thận, tinh tế, không màu mè. Chỉ dùng chi tiết **có nghĩa với ngành xây dựng**, vẽ bằng CSS/SVG nhẹ, màu dùng token.

- **Header:** nền lưới bản vẽ rất mờ (grid 8/40px, độ mờ khoảng 4–6%) chỉ ở dải header. Góc phải có ô "khung tên" kiểu bản vẽ: Công trình · Chủ đầu tư · Ngày báo cáo · Hạn, viền mảnh.
- **Đường chia khối:** dùng "đường kích thước" của bản vẽ, tức một vạch mảnh có hai mũi chặn ├────┤, thay cho `<hr>` trơn. Tiêu đề khối có số thứ tự kiểu bản vẽ: `01 Tiến độ chung`, `02 Phân đoạn`…
- **Trạng thái chậm:** dải sọc an toàn vàng/đen chéo rất mảnh (4px) ở cạnh trái nhãn "Chậm". Chỉ dùng cho cảnh báo, không dùng làm trang trí chỗ khác.
- **Mặt bằng:** ký hiệu trục trong vòng tròn (như bản vẽ: (50) (53) …), mũi tên chỉ hướng Bắc nhỏ, thước tỷ lệ "0 — 5 — 10 m".
- **Icon nét mảnh, đồng bộ, inline SVG** (không emoji, không thư viện ngoài): mũ bảo hộ cho nhân lực, cẩu cho tiến độ, cọc/dầm cho hạng mục, máy ảnh cho ảnh, cờ cho mốc. Mỗi icon đi kèm chữ, không đứng một mình.
- **Footer:** dạng khung tên bản vẽ: tên công trình, nguồn số liệu, thời điểm tải, link Sheet.
- **Nhịp khoảng trắng đều.** Thẻ bo góc nhỏ, đồng nhất. Không lồng card trong card, không gradient tím/xanh, không ảnh minh họa vẽ tay hay ảnh stock (Hallmark floor).
- Animation như mục 5.
- Ghi các chi tiết trang trí mới vào `design.md` để các trang sau dùng chung. Áp dụng cho cả `index.html`, `du-an.html`, `nhap.html`, `bao-cao.html`, `anh.html`.
- Sau khi làm, chạy sloplint. Gate về hình minh họa vẽ tay (80) và texture chỉ được waive kèm lý do ghi trên stamp: "trang trí theo yêu cầu chủ dự án, chi tiết ngành bản vẽ kỹ thuật".

## 9. Trang Tổng hợp: bấm tên dự án để mở dashboard

- Trên mỗi thẻ công trình ở `index.html`, **tên công trình** là một link tới `du-an.html?p=<slug>`, kèm `&pd=` của phân đoạn đang theo dõi nếu có.
- Toàn bộ vùng tiêu đề thẻ bấm được, vùng bấm ≥ 44px.
- Hover có gạch chân hoặc đổi màu nhẹ. Có `:focus-visible`.
- Các link phụ (Nhập tiến độ, Ảnh, Báo cáo ngày) vẫn giữ.
- Không bọc cả thẻ trong một link, vì trong thẻ còn các link khác.

## 10. Biểu đồ tiến độ lũy kế (đường cong S)

- **Bỏ chữ "Đường cong S".** Khối này gắn vào phần tiến độ chung, không cần tiêu đề riêng. Nếu cần nhãn để truy cập thì dùng `aria-label` "Tiến độ lũy kế thực tế và kế hoạch".
- **Đường thực tế dừng ở hôm nay.** Không vẽ tiếp đường ngang phẳng cho các ngày tương lai.
- **Từ hôm nay đến hạn, vẽ đường dự kiến bằng nét đứt**, cùng màu với đường thực tế:
  - xuất phát từ điểm hôm nay
  - tốc độ là tốc độ trung bình 7 ngày gần nhất, tính theo % toàn dự án/ngày, bỏ các dòng `CHUYEN-`
  - kéo đến khi chạm 100% hoặc đến ngày hạn, cái nào tới trước
- **Nhãn cuối đường dự kiến:**
  - Chạm 100% trước hạn: "Dự kiến xong dd/mm".
  - Không kịp: "Đến hạn dự kiến đạt X%", màu trạng thái chậm kèm ký hiệu ▼.
- **Đường kế hoạch** giữ nét liền màu khác, kèm chú giải 3 mục: Thực tế · Dự kiến · Kế hoạch.
- **Tooltip:** ngày quá khứ hiện cả thực tế và kế hoạch; ngày tương lai hiện dự kiến và kế hoạch.
- **Animation:** đường thực tế vẽ dần trước, sau đó đường dự kiến hiện mờ dần.
- **Test** cho hàm tính đường dự kiến: tốc độ 7 ngày, chạm 100% trước hạn, không kịp hạn, tốc độ bằng 0 (khi đó vẽ phẳng và ghi "Chưa có sản lượng 7 ngày gần nhất").
