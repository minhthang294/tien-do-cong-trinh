# Brief: Hallmark redesign (full) cho toàn bộ giao diện

Chạy skill **Hallmark** (`C:\Users\Thang Minh Pham\.claude\skills\hallmark\SKILL.md`): `redesign` ở độ sâu **full**, phạm vi **app** (`flow.md` § App screens, `redesign.md`), cho 4 trang: `index.html` (Tổng hợp), `du-an.html` (dashboard công trình), `nhap.html` (form nhập), `anh.html` (ảnh hiện trường). Đọc SKILL.md, `references/redesign.md`, `references/flow.md` (§ App screens, § Harnesses OpenCode) trước, rồi làm theo đúng thứ tự trong đó. Chủ dự án đã trả lời bước hỏi, nên **không hỏi lại**. Ghi các lựa chọn vào khối Picks ở đầu báo cáo cuối.

## Trả lời bước hỏi (redesign.md § The ask)

1. **Giữ lại:** làm lại toàn bộ. Không giữ màu hay bố cục cũ. Giữ nguyên nội dung và cách hoạt động (wiring): mọi link, id, field, handler, `?p=`/`?sheet=`, hàng đợi offline, tab Sơ đồ/Tin nhắn/Hướng dẫn, phần ảnh, nút Excel. Không sửa test để cho qua.
2. **Cảm giác muốn có:**
   - dễ đọc ngoài công trường: điện thoại, dưới nắng, chữ to, tương phản cao, vùng bấm ≥ 44px
   - nghiêm túc như báo cáo kỹ thuật gửi chủ đầu tư, in ra giấy đẹp (`@media print`)
   - gọn, ít chữ giải thích hơn
   - nhìn ra ngay chỗ chậm tiến độ: công trình, hạng mục hoặc công tác chậm phải nổi lên trước
3. **Vật liệu:** chỉ dùng số liệu thật từ Sheet. Không ảnh minh họa, không số bịa.

Genre gần nhất: modern-minimal / utilitarian. Chạy `theme.mjs deal`, chọn theme hợp với báo cáo kỹ thuật tương phản cao, rồi `scaffold <slug> --redesign full --scope app`. Bốn trang dùng chung một hệ (tokens.css + base.css, khóa bằng `design.md` theo `design-md.md`). Chữ tiếng Việt có dấu phải hiển thị đúng: chọn font có đủ glyph tiếng Việt, hoặc font hệ thống.

## Dashboard công trình: khôi phục thống kê của dashboard DAP cũ

Trang cũ để tham khảo: `git -C "C:\Users\Thang Minh Pham\dap-pd2-tien-do" show c2e6ef7:index.html` (hàm `renderSummary`, `renderStageBars`, `renderGroups`, `renderMap`, phần "Đang làm dở" và "Thi công xong, chưa nghiệm thu"). Làm **tổng quát cho mọi công trình**, không hard-code DAP. Logic tính đặt trong `common.js` và có test.

1. **Hàng ô số đầu trang**, mỗi ô gồm: số đã qua / tổng, thanh nhỏ, và "còn N".
   - Ô "Cấu kiện thiết kế đã qua bước X" cho các bước mốc. Mốc đọc từ khóa `Cấu hình` → `Mốc thống kê`, ví dụ `Cọc: Đục BT, tẩy gỉ, vệ sinh; Cọc: Đổ vữa; Cọc: Trám vá cổ cọc; Cọc: Sơn UV; Dầm: Đục BT, xử lý cốt thép`. Thiếu khóa này thì mặc định lấy bước đầu và bước cuối của mỗi Loại.
   - Thêm ô "Phát sinh đã thi công" (tính riêng).
   - Kèm một câu tóm tắt có số.
   - Thêm khóa `Mốc thống kê` ở trên vào README (cấu trúc Sheet). Tôi sẽ tự điền khóa này vào Sheet DAP.
2. **Tiến độ từng công tác, tách theo nhóm cấu kiện** (cọc thiết kế / dầm / phát sinh, hoặc theo Loại × Nguồn khi tổng quát). Với mỗi bước: phần đã xong (tính cả cấu kiện đã qua bước sau) và phần đang làm, trên tổng của nhóm đó.
3. **Cấu kiện thiết kế theo `Phân loại`** (Nhóm I/II/III ở DAP). Mỗi phân loại một thanh, chia theo công tác hiện tại. Chỉ hiện khi Sheet có cột `Phân loại`.
4. **Đang làm dở**: danh sách theo công tác, các mã đã `Đang làm` mà chưa `Xong`. **Xong, chưa nghiệm thu**: các mã đã `Xong` mà chưa có dòng `Nghiệm thu`, theo công tác.
5. **Sơ đồ** tô màu theo công tác hiện tại: thang màu tuần tự, bước đầu nhạt và bước cuối đậm, chưa làm màu xám. Cọc phát sinh có viền đứt. Chú thích màu rõ ràng.
6. **Sản lượng theo ngày** dạng bảng nhiệt: hàng là công tác, cột là 14 ngày gần nhất; rê/chạm vào ô thì thấy danh sách mã.
7. **Giữ** các phần hiện có: nghiệm thu, phát sinh, bảng chi tiết (có lọc), cảnh báo dòng nhật ký lỗi. Thêm cột `t (cm)` và `Phân loại` khi Sheet có.

**Chậm tiến độ** (trang Tổng hợp và dashboard): so tốc độ trung bình 7 ngày với tốc độ cần để kịp `Hạn hoàn thành`. Hạng mục hoặc công trình không kịp thì nổi lên trước bằng màu và thứ tự. Không có hạn thì nói rõ "chưa có hạn", không đoán.

## Ràng buộc

- Không build step, không framework. GitHub Pages tĩnh. SheetJS CDN chỉ dùng cho Excel như hiện nay.
- Mọi test trong `test/` phải qua, và thêm test cho các hàm thống kê mới trong `common.js`.
- Sweep: `node "C:\Users\Thang Minh Pham\.claude\skills\hallmark\scripts\sloplint.mjs" <các file> --scope app --render --kept`. `puppeteer-core` đã cài global, Chrome ở `C:\Program Files\Google\Chrome\Application\chrome.exe`. Trang cần phục vụ qua http, ví dụ `npx http-server -p 8793 -c-1 .` rồi dùng `--url`. Sửa hết FAIL.
- Không git commit. Không ghi vào Google Sheet hay Apps Script thật.
- Báo cáo cuối theo mẫu handoff của `redesign.md` (Before/After/Kept/Changed/Dropped), kèm kết quả test và đường dẫn `.hallmark/compare.html`.
