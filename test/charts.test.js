// Test dữ liệu biểu đồ: đường cong S, sản lượng ngày × công tác, nhân lực theo ngày.
const assert = require('node:assert/strict');
const {
  buildData, derive, sCurve, dailyByTask, manpowerByDay, buildDailyReports, dailyWorkSummary,
} = require('../common.js');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok  ' + name); }
  catch (e) { console.error('FAIL ' + name + '\n     ' + e.message); process.exitCode = 1; }
}

const TODAY = '2026-01-10';
const tables = {
  cfg: {
    headers: ['Khóa', 'Giá trị'],
    rows: [['Ngày khởi công', '2026-01-01'], ['Hạn hoàn thành', '2026-01-11']],
  },
  ct: {
    headers: ['Nhóm', 'Thứ tự', 'Công tác'],
    rows: [['Cọc', 1, 'Đục'], ['Cọc', 2, 'Đổ vữa'], ['Dầm', 1, 'Đục']],
  },
  dm: {
    headers: ['Mã', 'Loại', 'Nhóm', 'Nguồn'],
    rows: [
      ['C1', 'Cọc', 'Cọc', 'Thiết kế'],
      ['C2', 'Cọc', 'Cọc', 'Thiết kế'],
      ['D1', 'Dầm', 'Dầm', 'Thiết kế'],
    ],
  },
  nk: {
    headers: ['Ngày', 'Mã cấu kiện', 'Công tác', 'Trạng thái', 'ID lần nhập'],
    rows: [
      ['2026-01-06', 'C1', 'Đục', 'Xong', 's1'],
      ['2026-01-07', 'C1', 'Đổ vữa', 'Xong', 's2'],
      ['2026-01-08', 'C2', 'Đục', 'Xong', 's3'],
    ],
  },
};

const d = buildData(tables);
const its = derive(d.items, d.log);

test('đường cong S: lũy kế theo ngày và kế hoạch cùng ngày', () => {
  const c = sCurve(d.items, d.log, d.cfg, TODAY, null);
  assert.equal(c.dates.length, 11);
  assert.equal(c.total, 5);
  assert.equal(c.dates.find(x => x.date === '2026-01-05').actual, 0);
  assert.ok(Math.abs(c.dates.find(x => x.date === '2026-01-06').actual - 1 / 5) < 1e-9);
  assert.ok(Math.abs(c.dates.find(x => x.date === '2026-01-08').actual - 3 / 5) < 1e-9);
  assert.ok(Math.abs(c.dates.find(x => x.date === '2026-01-06').planned - 0.5) < 1e-9);
});

test('đường cong S: thiếu mốc thì không đoán kế hoạch', () => {
  const c = sCurve(its, null, new Map(), TODAY, null);
  assert.equal(c.dates.length, 5); // 06-01..10-01, từ ngày xong đầu tiên
  assert.equal(c.dates[0].planned, null);
  assert.ok(c.dates.every(x => x.planned === null));
});

test('đường cong S: thực tế dừng hôm nay, dự kiến theo tốc độ 7 ngày', () => {
  const c = sCurve(d.items, d.log, d.cfg, TODAY, null);
  assert.equal(c.dates.find(x => x.date === '2026-01-10').actual, 3 / 5);
  assert.equal(c.dates.find(x => x.date === '2026-01-11').actual, null);
  assert.equal(c.projection.speedSteps, 3);
  assert.ok(Math.abs(c.projection.speed - (3 / 7) / 5) < 1e-9);
  assert.equal(c.projection.endDate, '2026-01-11');
  assert.equal(c.projection.reaches100, false);
  assert.ok(Math.abs(c.projection.endValue - (3 / 5 + (3 / 7) / 5)) < 1e-9);
});

test('đường cong S: dự kiến chạm 100% trước hạn', () => {
  const cfg = new Map(d.cfg);
  cfg.set('han hoan thanh', '2026-01-20');
  const c = sCurve(d.items, d.log, cfg, TODAY, null);
  assert.equal(c.projection.reaches100, true);
  assert.equal(c.projection.endDate, '2026-01-15');
  assert.equal(c.projection.endValue, 1);
});

test('đường cong S: tốc độ 7 ngày bằng 0 thì vẽ phẳng và ghi chú', () => {
  const cfg = new Map(d.cfg);
  cfg.set('han hoan thanh', '2026-03-20');
  const c = sCurve(d.items, d.log, cfg, '2026-03-01', null);
  assert.equal(c.projection.speedSteps, 0);
  assert.equal(c.projection.note, 'Chưa có sản lượng 7 ngày gần nhất.');
  assert.equal(c.projection.endDate, '2026-03-20');
  assert.equal(c.projection.endValue, 3 / 5);
  assert.equal(c.projection.reaches100, false);
});

test('đường cong S: bỏ dòng CHUYEN- khỏi tốc độ 7 ngày', () => {
  const t = { ...tables, nk: { ...tables.nk, rows: [...tables.nk.rows, ['2026-01-09', 'C2', 'Đổ vữa', 'Xong', 'CHUYEN-9']] } };
  const x = buildData(t);
  const c = sCurve(x.items, x.log, x.cfg, TODAY, null);
  assert.equal(c.projection.speedSteps, 3);
  assert.equal(c.dates.find(d => d.date === '2026-01-10').actual, 4 / 5);
});

test('sản lượng ngày × công tác: gom đúng mã theo từng ngày', () => {
  const heat = dailyByTask(its, TODAY, 7);
  assert.equal(heat.dates.length, 7);
  assert.equal(heat.dates[6], TODAY);
  const duc = heat.rows.find(x => x.ten === 'Đục');
  assert.deepEqual(duc.cells.find(x => x.date === '2026-01-06').codes, ['C1']);
  assert.deepEqual(duc.cells.find(x => x.date === '2026-01-08').codes, ['C2']);
  assert.equal(heat.max, 1);
});

test('bảng nhiệt: đánh dấu phát sinh, tổng hàng và tổng ngày', () => {
  const extra = {
    ma: 'X9', loai: 'Cọc', phatSinh: true, steps: ['Đục'], level: 1,
    st: [{ ten: 'Đục', done: true, xong: '2026-01-08', chuyen: false }],
  };
  const heat = dailyByTask([...its, extra], TODAY, 7);
  const duc = heat.rows.find(x => x.ten === 'Đục');
  const cell = duc.cells.find(x => x.date === '2026-01-08');
  assert.deepEqual(cell.codes, ['C2', 'X9']);
  assert.equal(cell.extra, 1);
  assert.equal(duc.total, 3);
  assert.equal(heat.dayTotals[4], 2);
  assert.equal(heat.dayTotals[2], 1);
  assert.equal(heat.dayTotals[3], 1);
  assert.equal(heat.grandTotal, 4);
  assert.deepEqual(duc.cells.map(cell => cell.codes.length), [0, 0, 1, 0, 2, 0, 0]);
});

test('nhân lực theo ngày: đủ ngày, đúng thứ tự loại cố định', () => {
  const table = {
    headers: ['Ngày', 'CHT', 'Kỹ thuật', 'Công nhân', 'Thợ hàn', 'Việc khác'],
    rows: [
      ['2026-01-09', 'An', 'Bình,Hán', 20, 2, ''],
      ['2026-01-10', 'An', 'Bình', 24, 3, ''],
    ],
  };
  const reports = buildDailyReports(table);
  const m = manpowerByDay(reports, TODAY, 7);
  assert.deepEqual(m.series.map(x => x.label), ['CHT', 'Kỹ thuật', 'Công nhân', 'Thợ hàn']);
  assert.deepEqual(m.series.find(x => x.label === 'CHT').counts.slice(-2), [1, 1]);
  assert.deepEqual(m.series.find(x => x.label === 'Kỹ thuật').counts.slice(-2), [2, 1]);
  assert.deepEqual(m.series.find(x => x.label === 'Công nhân').counts.slice(-2), [20, 24]);
  assert.deepEqual(m.series.find(x => x.label === 'Thợ hàn').counts.slice(-2), [2, 3]);
  assert.equal(m.totalByDate[4], 0);
  assert.equal(m.totalByDate[6], 29);
});

test('công việc trong ngày có tiến độ mini theo công tác', () => {
  const work = dailyWorkSummary(d.items, d.log, '2026-01-06');
  assert.equal(work.length, 1);
  assert.equal(work[0].done, 1);
  assert.equal(work[0].total, 1);
  assert.equal(work[0].pct, 1);
});
