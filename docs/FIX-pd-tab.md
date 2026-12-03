# Bổ sung sau `FIX-chi-phi.md`: phân đoạn đang theo dõi, PĐ1 đã nghiệm thu

Chủ dự án nhắc lại (2026-12-03):
- Chia dashboard theo phân đoạn, có chỗ chọn phân đoạn để theo dõi. Hiện chỉ theo dõi **Phân đoạn 2**.
- Tiến độ (thực tế, kế hoạch, nhanh/chậm, đường cong S) tính **chung toàn cầu chính**, vì hiện chỉ có hạn của cầu chính.
- **Phân đoạn 1 đã hoàn thành và đã nghiệm thu.**

Hai khóa mới trong `Cấu hình` của Sheet DAP:

1. `Phân đoạn đang theo dõi` = `Phân đoạn 2`
   - Dashboard và form mặc định mở tab này. Nếu URL có `&pd=` thì theo URL.
   - Ô chọn phân đoạn (tab hoặc select) luôn thấy được ngay dưới phần tiến độ chung, kể cả trên điện thoại.
2. `Khu vực đã nghiệm thu` = `Phân đoạn 1` (nhiều khu vực thì cách nhau bởi `;`)
   - Mọi cấu kiện thuộc khu vực này coi như **đã nghiệm thu mọi công tác đã Xong**, không cần dòng Nghiệm thu trong Nhật ký.
   - Vì vậy chúng không xuất hiện trong "Xong, chưa nghiệm thu".
   - Số nghiệm thu được cộng vào thống kê nghiệm thu.
   - Tab PĐ1 ghi "Hoàn thành · Đã nghiệm thu".

Test cho cả hai khóa. Không sửa Sheet thật, không commit.
