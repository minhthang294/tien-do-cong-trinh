// Test thống kê dashboard: mốc, tiến độ công tác, phân loại, danh sách, nhiệt, tốc độ.
const assert = require('node:assert/strict');
const {
  buildData, derive, paceOf, milestoneSummary, stageBars, groupPace,
  classificationBars, classLabel, doingTasks, waitingAcceptance, dailyByTask,
} = require('../common.js');

const TODAY = '2026-12-02';

const tables = {
  cfg: {
    headers: ['Khóa', 'Giá trị'],
    rows: [
      ['Tên công trình', 'Công trình mẫu'],
      ['Ngày khởi công', '2026-01-01'],
      ['Hạn hoàn thành', '2026-12-31'],
    ],
  },
  ct: {
    headers: ['Nhóm', 'Thứ tự', 'Công tác'],
    rows: [
      ['Cọc I', 1, 'Đục BT'],
      ['Cọc I', 2, 'Đổ vữa'],
      ['Cọc I', 3, 'Trám đầu cọc'],
      ['Cọc I', 4, 'Sơn UV'],
      ['Dầm I', 1, 'Đục BT'],
      ['Dầm I', 2, 'Sơn UV'],
    ],
  },
  dm: {
    headers: ['Mã', 'Loại', 'Nhóm', 't (cm)', 'Phân loại', 'Nguồn', 'Vị trí'],
    rows: [
      ['C1', 'Cọc', 'Cọc I', '80', 'Nhóm I', 'Thiết kế', 'A-1'],
      ['C2', 'Cọc', 'Cọc I', '80', 'Nhóm I', 'Thiết kế', 'A-2'],
      ['C3', 'Cọc', 'Cọc I', '80', 'Nhóm II', 'Thiết kế', 'A-3'],
      ['D1', 'Dầm', 'Dầm I', '', 'Nhóm I', 'Thiết kế', 'A-B-3'],
      ['X1', 'Cọc', 'Cọc I', '80', 'Nhóm II', 'Phát sinh', 'A-4'],
    ],
  },
  nk: {
    headers: ['Ngày', 'Mã cấu kiện', 'Công tác', 'Trạng thái', 'Số BBNT', 'Người nhập', 'Ghi chú', 'ID lần nhập', 'Thời điểm nhập', 'Hủy'],
    rows: [
      ['2026-11-20', 'C1', 'Đục BT', 'Xong', '', 'An', '', 's1', '2026-11-20 08:00:00', ''],
      ['2026-11-20', 'C1', 'Đục BT', 'Nghiệm thu', 'NT-1', 'An', '', 's2', '2026-11-20 09:00:00', ''],
      ['2026-12-01', 'C1', 'Đổ vữa', 'Xong', '', 'An', '', 's3', '2026-12-01 08:00:00', ''],
      ['2026-12-02', 'C1', 'Trám đầu cọc', 'Đang làm', '', 'An', '', 's4', '2026-12-02 08:00:00', ''],
      ['2026-11-30', 'C2', 'Đục BT', 'Xong', '', 'An', '', 's5', '2026-11-30 08:00:00', ''],
      ['2026-11-29', 'D1', 'Đục BT', 'Xong', '', 'An', '', 's6', '2026-11-29 08:00:00', ''],
      ['2026-11-30', 'X1', 'Đục BT', 'Xong', '', 'An', '', 's7', '2026-11-30 08:00:00', ''],
    ],
  },
};

const d = buildData(tables);
const its = derive(d.items, d.log);
const byMa = ma => its.find(x => x.ma === ma);

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok  ' + name); }
  catch (e) { console.error('FAIL ' + name + '\n     ' + e.message); process.exitCode = 1; }
}

test('buildData báo cột t và Phân loại khi Sheet có', () => {
  assert.equal(d.columns.t, true);
  assert.equal(d.columns.phanloai, true);
  assert.equal(byMa('C1').t, '80');
  assert.equal(byMa('C1').phanloai, 'Nhóm I');
});

test('mốc thống kê đọc Cấu hình, tính cấu kiện đã qua bước', () => {
  const cfg = new Map([['moc thong ke', 'Cọc: Đổ vữa; Cọc: Sơn UV; Dầm: Đục BT']]);
  const m = milestoneSummary(its, cfg);
  const vua = m.milestones.find(x => x.loai === 'Cọc' && x.step === 'Đổ vữa');
  assert.equal(vua.done, 1); // C1 đã qua Đổ vữa; C2 chưa; C3 chưa
  assert.equal(vua.total, 3);
  assert.equal(vua.remaining, 2);
  const uv = m.milestones.find(x => x.loai === 'Cọc' && x.step === 'Sơn UV');
  assert.equal(uv.done, 0);
  const dam = m.milestones.find(x => x.loai === 'Dầm' && x.step === 'Đục BT');
  assert.equal(dam.done, 1);
  assert.equal(m.extra.done, 1);
  assert.equal(m.extra.total, 1);
  assert.match(m.sentence, /Phát sinh đã thi công 1\/1/);
});

test('mốc thống kê thiếu khóa thì lấy bước đầu và bước cuối mỗi Loại', () => {
  const m = milestoneSummary(its, new Map());
  const labels = m.milestones.map(x => x.loai + '|' + x.step);
  assert.deepEqual(labels, [
    'Cọc|Đục BT', 'Cọc|Sơn UV', 'Dầm|Đục BT', 'Dầm|Sơn UV',
  ]);
});

test('mốc thống kê cảnh báo khi bước không có trong Công tác', () => {
  const cfg = new Map([['moc thong ke', 'Cọc: Bước không tồn tại']]);
  const m = milestoneSummary(its, cfg);
  assert.equal(m.milestones.length, 0);
  assert.match(m.warnings[0], /không có bước/);
});

test('tiến độ công tác: đã qua bước sau tính cho bước trước, tách thiết kế và phát sinh', () => {
  const bars = stageBars(its);
  const coc = bars.find(x => x.title === 'Cọc I thiết kế');
  assert.equal(coc.total, 3);
  assert.equal(coc.steps.find(x => x.name === 'Đục BT').done, 2);
  assert.equal(coc.steps.find(x => x.name === 'Đổ vữa').done, 1);
  const tram = coc.steps.find(x => x.name === 'Trám đầu cọc');
  assert.equal(tram.done, 0);
  assert.equal(tram.doing, 1);
  assert.equal(tram.remaining, 2);
  const dam = bars.find(x => x.title === 'Dầm thiết kế');
  assert.equal(dam.steps.find(x => x.name === 'Đục BT').done, 1);
  const extra = bars.find(x => x.title === 'Cọc I phát sinh');
  assert.equal(extra.total, 1);
  assert.equal(extra.steps.find(x => x.name === 'Đục BT').done, 1);
});

test('tiến độ gộp các nhóm Dầm theo Loại và phân biệt bước bong vỡ', () => {
  const bong = stageBars([
    { ma: 'D1', loai: 'Dầm', nhom: 'Dầm', steps: ['Đục BT', 'Sơn UV'], level: 1, pct: 1 / 2, nguon: 'Thiết kế', doing: new Set(), done: new Set([0]), st: [] },
    { ma: 'G-F-89', loai: 'Dầm', nhom: 'Dầm bong vỡ', steps: ['Đục BT om vỡ', 'Quét dính bám', 'Trám vá vữa'], level: 1, pct: 1 / 3, nguon: 'Thiết kế', doing: new Set(), done: new Set([0]), st: [] },
  ]);
  assert.equal(bong.length, 1);
  assert.equal(bong[0].title, 'Dầm thiết kế');
  assert.equal(bong[0].total, 2);
  assert.equal(bong[0].totalSteps, 5);
  assert.deepEqual(bong[0].steps.map(s => [s.name, s.total]), [
    ['Đục BT', 1], ['Sơn UV', 1], ['Đục BT om vỡ (bong vỡ)', 1],
    ['Quét dính bám (bong vỡ)', 1], ['Trám vá vữa (bong vỡ)', 1],
  ]);
});

test('phân loại: tách theo loại cấu kiện, mỗi nhóm một thanh theo công tác hiện tại', () => {
  const bars = classificationBars(its);
  // C1, C2 là cọc Nhóm I; D1 là dầm Nhóm I; C3 là cọc Nhóm II; X1 phát sinh bị bỏ.
  assert.deepEqual(bars.map(b => b.label).sort(), ['Cọc Nhóm I', 'Cọc Nhóm II', 'Dầm Nhóm I']);
  const total = l => bars.find(x => x.label === l).total;
  assert.equal(total('Cọc Nhóm I'), 2);
  assert.equal(total('Dầm Nhóm I'), 1);
  assert.equal(total('Cọc Nhóm II'), 1);
  bars.forEach(b => assert.equal(b.segments.reduce((n, x) => n + x.count, 0), b.total));
  assert.equal(bars.find(x => x.label === 'Cọc Nhóm II').segments.find(x => x.name === 'Chưa làm').count, 1);
  assert.deepEqual(classificationBars(its.map(x => ({ ...x, phanloai: '' }))), []);
  assert.equal(classLabel({ loai: 'Cọc', phanloai: '' }), 'Cọc Chưa phân loại');
});

test('đang làm dở và xong chưa nghiệm thu theo công tác', () => {
  const doing = doingTasks(its);
  assert.equal(doing.length, 1);
  assert.equal(doing[0].ten, 'Trám đầu cọc');
  assert.deepEqual(doing[0].codes, ['C1']);

  const wait = waitingAcceptance(its);
  const duc = wait.find(x => x.ten === 'Đục BT');
  assert.deepEqual(duc.codes, ['C2', 'D1', 'X1']); // C1 đã nghiệm thu nên không còn
  const vua = wait.find(x => x.ten === 'Đổ vữa');
  assert.deepEqual(vua.codes, ['C1']);
});

test('renderQueue: đang làm và xong chưa nghiệm thu trả items để vẽ chip', () => {
  // Đúng đường groupHtml trong du-an.html dùng: g.items.map(it => ...)
  const chips = g => g.items.map(it => it.ma);
  const doing = doingTasks(its), wait = waitingAcceptance(its);
  assert.deepEqual(doing.map(chips), [['C1']]);
  assert.deepEqual(wait.map(chips), [['C2', 'D1', 'X1'], ['C1']]);
  assert.equal(doing[0].items.length, doing[0].count);
  assert.equal(wait[0].items.length, wait[0].count);
});

test('sản lượng theo ngày: hàng công tác, cột ngày, ô có mã', () => {
  const heat = dailyByTask(its, TODAY, 14);
  assert.equal(heat.dates.length, 14);
  assert.equal(heat.dates[13], TODAY);
  const duc = heat.rows.find(x => x.ten === 'Đục BT');
  assert.deepEqual(duc.cells.find(c => c.date === '2026-11-20').codes, ['C1']);
  assert.deepEqual(duc.cells.find(c => c.date === '2026-11-30').codes, ['C2', 'X1']);
  assert.equal(heat.max, 2);
  assert.equal(heat.rows.some(x => x.ten === 'Sơn UV'), false);
});

test('tốc độ: không có hạn thì nói rõ chưa có hạn, không đoán', () => {
  const p = paceOf(10, 7, null);
  assert.equal(p.status, 'no-deadline');
  assert.equal(p.required, null);
  assert.equal(paceOf(0, 0, null).status, 'done');
});

test('tốc độ: chậm khi sản lượng 7 ngày dưới tốc độ cần', () => {
  const p = paceOf(10, 1, 10); // cần 1/ngày, thực tế 0,1/ngày
  assert.equal(p.status, 'late');
  assert.equal(p.actual, 1 / 7);
  assert.equal(p.required, 1);
  assert.equal(p.daysNeeded, 70);
  const q = paceOf(10, 70, 10); // thực tế 10/ngày
  assert.equal(q.status, 'on-track');
  assert.equal(paceOf(5, 0, -1).status, 'late');
});

test('hạng mục chậm được xếp trước, hạn đọc từ Cấu hình', () => {
  const sections = groupPace(its, TODAY, '2026-12-31');
  assert.equal(sections[0].pace.status, 'late');
  assert.equal(sections[0].title, 'Cọc I thiết kế');
  assert.ok(sections[0].pace.required > sections[0].pace.actual);
  const dam = sections.find(x => x.title === 'Dầm thiết kế');
  assert.equal(dam.pace.status, 'on-track');
  assert.equal(groupPace(its, TODAY, '').every(x => x.pace.status === 'no-deadline' || x.pace.status === 'done'), true);
});

console.log(`\n${passed} test xong.`);
