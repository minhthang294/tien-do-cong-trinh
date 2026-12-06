// Test báo cáo ngày, kế hoạch và giá trị thực hiện. Số tiền là số giả để test.
const assert = require('node:assert/strict');
const {
  buildData, buildDailyReports, latestReport, reportForDate, reportTypes, reportPeople,
  dailyWorkSummary, buildZaloText, plannedPercent, planPoints,
  buildManualProgress, latestManualProgress, quantityMap, valueProgress, norm,
  moneyShort, moneyFull,
} = require('../common.js');

const TODAY = '2026-11-30';

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok  ' + name); }
  catch (e) { console.error('FAIL ' + name + '\n     ' + e.message); process.exitCode = 1; }
}

const reportTable = {
  headers: ['Ngày', 'CHT', 'Kỹ thuật', 'Lái xe', 'Bảo vệ', 'Công nhân', 'Thợ hàn', 'Việc khác', 'Dự kiến', 'Người nhập', 'ID lần nhập', 'Thời điểm nhập', 'Hủy'],
  rows: [
    ['2026-11-29', 'Mr. A', 'Bình,Hán', 1, 0, 20, 2, 'Vệ sinh', 'Sơn UV', 'An', 'r1', '2026-11-29 08:00:00', ''],
    ['2026-11-30', 'Mr. A', 'Bình,Hán,Thắng', 0, 0, 24, 3, 'Hàn bổ sung cốt thép', 'Đục tẩy bê tông om vỡ cọc', 'An', 'r2', '2026-11-30 08:00:00', ''],
    ['2026-11-30', 'Mr. B', 'Tú', 9, 9, 99, 9, 'Dòng hủy', 'Dòng hủy', 'Bình', 'r3', '2026-11-30 09:00:00', 'Đã hủy'],
  ],
};

const steps = ['Đục BT, tẩy gỉ, vệ sinh', 'Lăn keo epoxy, xoa cát'];
const items = [
  { ma: 'C1', loai: 'Cọc', phanloai: 'Nhóm I', nguon: 'Thiết kế', steps },
  { ma: 'C2', loai: 'Cọc', phanloai: 'Nhóm I', nguon: 'Thiết kế', steps },
  { ma: 'C3', loai: 'Cọc', phanloai: 'Nhóm I', nguon: 'Thiết kế', steps },
  { ma: 'C4', loai: 'Cọc', phanloai: 'Nhóm I', nguon: 'Thiết kế', steps },
  { ma: 'F51', loai: 'Dầm', phanloai: '', nguon: 'Thiết kế', steps },
  { ma: 'F58', loai: 'Dầm', phanloai: '', nguon: 'Thiết kế', steps },
  { ma: 'X1', loai: 'Cọc', phanloai: 'Nhóm I', nguon: 'Phát sinh', steps },
];
const log = [
  { ngay: '2026-11-30', ma: 'C1', ten: steps[1], tt: 'Xong' },
  { ngay: '2026-11-30', ma: 'C2', ten: steps[1], tt: 'Xong' },
  { ngay: '2026-11-30', ma: 'F51', ten: steps[1], tt: 'Xong' },
  { ngay: '2026-11-30', ma: 'F58', ten: steps[1], tt: 'Đang làm' },
  { ngay: '2026-11-30', ma: 'C1', ten: steps[0], tt: 'Nghiệm thu' },
];

test('báo cáo ngày: đọc theo tên cột, mọi cột số giữa Kỹ thuật và Việc khác là nhân lực', () => {
  const reports = buildDailyReports(reportTable);
  assert.equal(reports.length, 2);
  assert.deepEqual(reportTypes(reportTable), ['Lái xe', 'Bảo vệ', 'Công nhân', 'Thợ hàn']);
  const latest = latestReport(reports);
  assert.equal(latest.id, 'r2');
  assert.equal(latest.people['Thợ hàn'], 3);
  assert.equal(latestReport(reports.filter(r => r.ngay === '2026-11-29')).people['Công nhân'], 20);
  assert.equal(reportForDate(reports, '2026-11-30').id, 'r2');
  assert.equal(reportForDate(reports, '2026-11-28'), null);
});

test('báo cáo ngày: bỏ dòng Hủy, giữ dòng Hủy = Không', () => {
  const t = {
    headers: ['Ngày', 'CHT', 'Kỹ thuật', 'Công nhân', 'Việc khác', 'Hủy'],
    rows: [['2026-11-30', 'A', 'B', 2, '', 'Không'], ['2026-11-30', 'B', 'C', 9, '', 'Đã hủy']],
  };
  const reports = buildDailyReports(t);
  assert.equal(reports.length, 1);
  assert.equal(reports[0].people['Công nhân'], 2);
});

test('nhân lực: tổng gồm CHT, kỹ thuật và các cột số', () => {
  const latest = latestReport(buildDailyReports(reportTable));
  const people = reportPeople(latest);
  assert.equal(people.find(x => x.label === 'CHT').count, 1);
  assert.equal(people.find(x => x.label === 'Kỹ thuật').count, 3);
  assert.equal(people.find(x => x.label === 'Công nhân').count, 24);
});

test('công việc trong ngày: nhóm theo công tác, kèm mã, bỏ nghiệm thu', () => {
  const work = dailyWorkSummary(items, log, '2026-11-30');
  assert.deepEqual(work.map(x => x.ten), [steps[1]]);
  assert.equal(work[0].text, 'Lăn keo epoxy, xoa cát: C1, C2, F51, F58 (2 cọc, 2 dầm)');
  assert.equal(dailyWorkSummary(items, log, '2026-11-28').length, 0);
});

test('văn bản Zalo đúng mẫu', () => {
  const report = latestReport(buildDailyReports(reportTable));
  const work = dailyWorkSummary(items, log, '2026-11-30');
  const text = buildZaloText({
    ten: 'Công trình mẫu', ngay: '2026-11-30', report,
    work, other: 'Hàn bổ sung cốt thép', plan: 'Đục tẩy bê tông om vỡ cọc',
    photoUrl: 'https://x/anh.html?p=mau',
  });
  assert.equal(text, [
    'Báo cáo công việc Công trình mẫu 30/11/2026',
    '1. Nhân lực:',
    '- CHT : Mr. A',
    '- Kỹ thuật: Bình, Hán, Thắng',
    '- Lái xe: 0',
    '- Bảo vệ : 0',
    '- Công nhân: 24',
    '- Thợ hàn: 3',
    '2. Công việc thực hiện',
    '- Lăn keo epoxy, xoa cát: C1, C2, F51, F58 (2 cọc, 2 dầm)',
    '- Hàn bổ sung cốt thép',
    'Dự kiến công việc ngày 1/12/2026',
    '- Đục tẩy bê tông om vỡ cọc',
    'Ảnh hiện trường: https://x/anh.html?p=mau',
  ].join('\n'));
});

test('kế hoạch: nội suy tuyến tính, thiếu mốc thì null', () => {
  assert.equal(plannedPercent('2026-01-01', '2026-01-11', '2026-01-06'), 0.5);
  assert.equal(plannedPercent('', '2026-01-11', '2026-01-06'), null);
  assert.equal(plannedPercent('2026-01-01', '', '2026-01-06'), null);
  assert.equal(plannedPercent('2026-01-01', '2026-01-11', '2026-01-20'), 1);
});

test('kế hoạch: theo tab Kế hoạch, nội suy giữa hai mốc', () => {
  const table = {
    headers: ['Ngày', '% kế hoạch lũy kế'],
    rows: [['2026-01-01', '0%'], ['2026-01-11', '50%'], ['2026-01-21', '100%']],
  };
  const plan = planPoints(table);
  assert.equal(plan.length, 3);
  assert.equal(plannedPercent('', '', '2026-01-06', plan), 0.25);
  assert.equal(plannedPercent('', '', '2026-01-16', plan), 0.75);
  assert.equal(plannedPercent('', '', '2025-12-01', table), 0);
});

test('hạng mục thủ công: lấy bản mới nhất chưa hủy', () => {
  const table = {
    headers: ['Hạng mục', '% đã làm', 'Ngày', 'Người nhập', 'ID lần nhập', 'Thời điểm nhập', 'Hủy'],
    rows: [
      ['Đào bùn', '20', '2026-11-29', 'An', 'm1', '2026-11-29 08:00:00', ''],
      ['Đào bùn', '40', '2026-11-30', 'An', 'm2', '2026-11-30 08:00:00', ''],
      ['Đào bùn', '90', '2026-12-01', 'An', 'm3', '2026-12-01 08:00:00', 'Đã hủy'],
    ],
  };
  const latest = latestManualProgress(buildManualProgress(table));
  assert.equal(latest.get('dao bun').pct, 40);
});

test('giá trị: khối lượng thiếu đóng góp 0, thủ công theo %, bỏ phát sinh', () => {
  const budget = {
    rows: [
      { hangMuc: 'I. Sửa chữa cọc', loai: 'Cọc', phanLoai: 'Nhóm I', congTac: steps[1], thanhTien: 1000, cachTinh: 'Cấu kiện' },
      { hangMuc: 'Đào bùn', thanhTien: 2000, cachTinh: 'Thủ công' },
    ],
    heSo: { truocThue: 1.1, hopDong: 1.2 },
  };
  const v = valueProgress(items, log, budget, { manual: [{ hangMuc: 'Đào bùn', pct: 25 }] });
  assert.equal(v.coDuToan, true);
  assert.equal(v.heSoHopDong, true);
  assert.equal(v.giaTriHopDong, 3600);
  assert.ok(Math.abs(v.giaTriHopDongTruocThue - 3960) < 1e-9);
  assert.ok(Math.abs(v.pct - 1 / 6) < 1e-9);
  assert.ok(Math.abs(v.daLam.sauThue - 600) < 1e-9);
  assert.ok(Math.abs(v.daLam.truocThue - 660) < 1e-9);
  assert.ok(Math.abs(v.conLai.sauThue - 3000) < 1e-9);
  assert.equal(v.extras.count, 1);
  assert.equal(v.extras.codes[0], 'X1');
  assert.equal(v.byHangMuc.find(x => x.ten === 'I. Sửa chữa cọc').pct, 0);
  assert.equal(v.byHangMuc.find(x => x.ten === 'Đào bùn').pct, 0.25);
  assert.equal(JSON.stringify(v).includes('thanhTien'), false);
  assert.equal(JSON.stringify(v).includes('donGia'), false);
});

test('giá trị: thiếu Hệ số hợp đồng dùng 1 và bật cờ false', () => {
  const budget = { rows: [{ hangMuc: 'I', thanhTien: 1000, cachTinh: 'Thủ công' }] };
  const v = valueProgress(items, [], budget, { manual: [{ hangMuc: 'I', pct: 50 }] });
  assert.equal(v.heSoHopDong, false);
  assert.equal(v.giaTriHopDong, 1000);
  assert.equal(v.daLam.sauThue, 500);
  assert.ok(Math.abs(v.pct - 0.5) < 1e-9);
});

test('định dạng tiền ngắn: tỷ, triệu, số đầy đủ cho tooltip', () => {
  assert.equal(moneyShort(12350000000), '12,35 tỷ');
  assert.equal(moneyShort(850000000), '850 triệu');
  assert.equal(moneyShort(2500000), '2,5 triệu');
  assert.equal(moneyShort(null), '—');
  assert.equal(moneyFull(12350000000), '12.350.000.000 đ');
});

test('giá trị: tính giá trị đã làm theo khối lượng từng cấu kiện', () => {
  const budget = {
    rows: [{ hangMuc: 'I', stt: 1, donVi: 'm²', loai: 'Cọc', phanLoai: 'Nhóm I', congTac: steps[1], donGia: 1000 / 60, thanhTien: 1000, cachTinh: 'Cấu kiện' }],
  };
  const qty = quantityMap({
    headers: ['Mã', 'Công tác', 'Khối lượng', 'Đơn vị', 'Nguồn'],
    rows: [['C1', steps[1], 30, 'm²', 'Bản vẽ'], ['C2', steps[1], 10, 'm²', 'Bản vẽ'], ['C3', steps[1], 10, 'm²', 'Bản vẽ'], ['C4', steps[1], 10, 'm²', 'Bản vẽ']],
  });
  const v = valueProgress(items, log, budget, { quantities: qty });
  assert.ok(Math.abs(v.daLam.sauThue - 1000 * 40 / 60) < 1e-9);
});

test('giá trị: mã thiếu khối lượng đóng góp 0 và có trong cảnh báo', () => {
  const budget = {
    rows: [{ hangMuc: 'I', stt: 1, donVi: 'm²', loai: 'Cọc', phanLoai: 'Nhóm I', congTac: steps[1], donGia: 10, thanhTien: 1000, cachTinh: 'Cấu kiện' }],
  };
  const qty = quantityMap({
    headers: ['Mã', 'Công tác', 'Khối lượng', 'Đơn vị', 'Nguồn'],
    rows: [['C1', steps[1], 30, 'm²', 'Bản vẽ'], ['C2', steps[1], 10, 'm²', 'Bản vẽ']],
  });
  const v = valueProgress(items, log, budget, { quantities: qty });
  assert.equal(v.daLam.sauThue, 400);
  assert.deepEqual(v.thieuKhoiLuong, ['C3', 'C4']);
});

test('khối lượng cấu kiện: giữ cả khối lượng 0 đã biết', () => {
  const qty = quantityMap({
    headers: ['Mã', 'STT dự toán', 'Công tác', 'Khối lượng', 'Đơn vị', 'Nguồn'],
    rows: [['C1', 1, steps[1], 12.5, 'm²', 'Bản vẽ'], ['C2', 1, steps[1], 0, 'm²', 'Bản vẽ']],
  });
  assert.equal(qty.get('c1|#|1|m²'), 12.5);
  assert.equal(qty.get('c2|#|1|m²'), 0);
});

test('giá trị: chưa có dự toán thì pct null', () => {
  const v = valueProgress(items, log, [], {});
  assert.equal(v.coDuToan, false);
  assert.equal(v.pct, null);
  assert.equal(v.giaTriHopDong, 0);
});

console.log(`\n${passed} test xong.`);
