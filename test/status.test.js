// Test trạng thái nhanh / đúng / chậm, ngưỡng và kế hoạch theo hạng mục.
const assert = require('node:assert/strict');
const {
  statusPace, thresholdOf, plannedForLoai, areaStatus, projectStatus, loaiStatus, norm,
} = require('../common.js');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok  ' + name); }
  catch (e) { console.error('FAIL ' + name + '\n     ' + e.message); process.exitCode = 1; }
}

const cfg = new Map([
  [norm('Ngày khởi công'), '2026-10-12'],
  [norm('Hạn hoàn thành'), '2026-12-31'],
  [norm('Khởi công Phân đoạn 2'), '2026-11-19'],
]);

const steps = ['Đục', 'Đổ vữa'];
const items = [
  { ma: 'C1', loai: 'Cọc', khu: '1', khuLabel: 'Phân đoạn 1', nguon: 'Thiết kế', steps, level: 2, pct: 1 },
  { ma: 'C2', loai: 'Cọc', khu: '1', khuLabel: 'Phân đoạn 1', nguon: 'Thiết kế', steps, level: 0, pct: 0 },
  { ma: 'D1', loai: 'Dầm', khu: 'Cầu chính', khuLabel: 'Cầu chính', nguon: 'Thiết kế', steps, level: 1, pct: 0.5 },
  { ma: 'D2', loai: 'Dầm', khu: 'Cầu chính', khuLabel: 'Cầu chính', nguon: 'Thiết kế', steps, level: 0, pct: 0 },
];

test('ngưỡng: nhanh > +3, đúng trong ±3, chậm < −3', () => {
  assert.equal(statusPace(0.70, 0.60, 3).key, 'fast');
  assert.equal(statusPace(0.70, 0.68, 3).key, 'ontime');
  assert.equal(statusPace(0.70, 0.74, 3).key, 'slow');
  assert.equal(statusPace(0.70, 0.67, 3).key, 'ontime'); // đúng +3
  assert.equal(statusPace(0.70, 0.73, 3).key, 'ontime'); // đúng −3
  assert.equal(statusPace(0.70, 0.731, 3).key, 'slow');
  assert.match(statusPace(0.70, 0.74, 3).label, /^▼ Chậm 4,0 điểm$/);
  assert.match(statusPace(0.70, 0.60, 3).label, /^▲ Nhanh 10,0 điểm$/);
  assert.equal(statusPace(1, 0.8, 3).key, 'done');
  assert.equal(statusPace(0.5, null, 3).key, 'none');
});

test('ngưỡng đọc từ Cấu hình, mặc định 3', () => {
  assert.equal(thresholdOf(new Map([[norm('Ngưỡng đúng tiến độ'), '5']])), 5);
  assert.equal(thresholdOf({ 'Ngưỡng đúng tiến độ': '5%' }), 5);
  assert.equal(thresholdOf({ 'Ngưỡng đúng tiến độ': '5,5' }), 5.5);
  assert.equal(thresholdOf(new Map()), 3);
});

test('kế hoạch theo hạng mục: tab Kế hoạch có cột Cọc/Dầm', () => {
  const table = {
    headers: ['Ngày', 'Cọc', 'Dầm'],
    rows: [['2026-01-01', '0%', '0%'], ['2026-01-11', '50%', '100%']],
  };
  assert.ok(Math.abs(plannedForLoai('', '', '2026-01-06', table, 'Cọc') - 0.25) < 1e-9);
  assert.ok(Math.abs(plannedForLoai('', '', '2026-01-06', table, 'Dầm') - 0.5) < 1e-9);
  assert.ok(Math.abs(plannedForLoai('2026-01-01', '2026-01-11', '2026-01-06', table, 'Bản') - 0.5) < 1e-9);
});

test('kế hoạch dự án tuyến tính từ Ngày khởi công; khu vực có ngày khởi công riêng', () => {
  const areas = areaStatus(items, cfg, '2026-11-30', null);
  const pd1 = areas.find(a => a.label === 'Phân đoạn 1');
  const pd2 = areas.find(a => a.label === 'Cầu chính');
  assert.ok(Math.abs(pd1.planned - 49 / 80) < 1e-9, String(pd1.planned));
  assert.ok(Math.abs(pd2.planned - 11 / 42) < 1e-9, String(pd2.planned));
});

test('trạng thái dự án, hạng mục và khu vực dùng chung ngưỡng', () => {
  const p = projectStatus(items, cfg, '2026-11-30', null);
  assert.equal(p.actual, 3 / 8);
  assert.equal(p.key, 'slow');
  assert.ok(p.required > 0);
  const loais = loaiStatus(items, cfg, '2026-11-30', null);
  assert.equal(loais[0].loai, 'Cọc');
  const areas = areaStatus(items, cfg, '2026-11-30', null);
  assert.equal(areas[0].label, 'Phân đoạn 1');
  assert.equal(norm(areas[1].label), 'cau chinh');
});
