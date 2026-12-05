// Test trạng thái nhanh / đúng / chậm, ngưỡng và kế hoạch theo hạng mục.
const assert = require('node:assert/strict');
const {
  statusPace, thresholdOf, plannedForLoai, projectStatus, loaiStatus, norm,
  segmentGroups, pickSegment, sCurve,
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
  assert.match(statusPace(0.70, 0.74, 3).label, /^▼ Chậm 4,0% so với kế hoạch$/);
  assert.match(statusPace(0.70, 0.60, 3).label, /^▲ Nhanh 10,0% so với kế hoạch$/);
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

test('kế hoạch toàn dự án; bỏ khóa Khởi công từng khu vực', () => {
  const p = projectStatus(items, cfg, '2026-11-30', null);
  assert.ok(Math.abs(p.planned - 49 / 80) < 1e-9, String(p.planned));
  loaiStatus(items, cfg, '2026-11-30', null).forEach(x => {
    assert.ok(Math.abs(x.planned - 49 / 80) < 1e-9, `${x.loai}: ${x.planned}`);
  });
});

test('chưa có ngày khởi công và hạn: Chưa có kế hoạch, không vẽ đường kế hoạch', () => {
  const empty = new Map();
  const p = projectStatus(items, empty, '2026-11-30', null);
  assert.equal(p.key, 'none');
  assert.equal(p.label, 'Chưa có kế hoạch');
  assert.equal(p.planned, null);
  const c = sCurve(items, [], empty, '2026-11-30', null);
  assert.ok(c.dates.length > 0);
  assert.ok(c.dates.every(d => d.planned == null));
});

test('phân đoạn: bunke theo tọa độ X, mặc định lấy Phân đoạn đang theo dõi', () => {
  const dap = require('../projects.json').projects.find(x => x.slug === 'dap');
  const segItems = [
    { ma: 'A1', loai: 'Cọc', khu: 'Phân đoạn 1', khuLabel: 'Phân đoạn 1', vt: 'A-2', nguon: 'Thiết kế', steps: ['a', 'b'], level: 2, pct: 1, last: '2026-11-01' },
    { ma: 'B1', loai: 'Cọc', khu: 'Phân đoạn 2', khuLabel: 'Phân đoạn 2', vt: 'K-50', nguon: 'Thiết kế', steps: ['a', 'b'], level: 1, pct: 0.5, last: '2026-11-30' },
    { ma: 'C1', loai: 'Cọc', khu: 'Phân đoạn 3', khuLabel: 'Phân đoạn 3', vt: 'K-100', nguon: 'Thiết kế', steps: ['a', 'b'], level: 0, pct: 0, last: '' },
    { ma: 'D1', loai: 'Cọc', khu: 'Bunke', khuLabel: 'Bunke', vt: 'A-152', nguon: 'Thiết kế', steps: ['a', 'b'], level: 1, pct: 0.5, last: '2026-11-20' },
  ];
  const cfg = new Map([[norm('Khu vực đã nghiệm thu'), 'Phân đoạn 1']]);
  const groups = segmentGroups(segItems, dap, cfg);
  assert.deepEqual(groups.map(g => g.title), ['PĐ1', 'PĐ2', 'PĐ3']);
  assert.deepEqual(groups.map(g => g.key), ['1', '2', '3']);
  assert.deepEqual(groups[1].design.map(x => x.ma).sort(), ['B1', 'D1']);
  assert.deepEqual(groups[1].bunke.map(x => x.ma), ['D1']);
  assert.equal(groups[0].complete, true);
  assert.equal(groups[0].accepted, true);
  assert.equal(groups[1].accepted, false);
  assert.equal('planned' in groups[0], false);
  assert.equal('status' in groups[0], false);
  assert.equal(pickSegment(groups, '2').key, '2');
  assert.equal(pickSegment(groups, '', '').key, '2');
  assert.equal(pickSegment(groups, '9', 'Phân đoạn 3').key, '3');
  assert.equal(pickSegment(groups, '1', 'Phân đoạn 3').key, '1');
  const noPd2 = segmentGroups(segItems.filter(x => x.ma !== 'B1' && x.ma !== 'D1'), dap, cfg);
  assert.equal(pickSegment(noPd2, '', 'Phân đoạn 1').key, '1');
});

test('trạng thái dự án và hạng mục dùng chung ngưỡng', () => {
  const p = projectStatus(items, cfg, '2026-11-30', null);
  assert.equal(p.actual, 3 / 8);
  assert.equal(p.key, 'slow');
  assert.ok(p.required > 0);
  const loais = loaiStatus(items, cfg, '2026-11-30', null);
  assert.equal(loais[0].loai, 'Cọc');
  assert.equal(norm(loais[1].loai), 'dam');
});
