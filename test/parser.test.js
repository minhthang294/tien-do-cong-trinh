// Test bộ đọc tin trong common.js. Chạy: node test/parser.test.js
const assert = require('node:assert/strict');
const { ALL, parseMessage, progressState } = require('../common.js');

const TODAY = '2026-11-30';

const STEPS = {
  'Cọc I.1': ['Đục hà, mài vệ sinh', 'Quét keo, phun cát', 'Nối tấm vỏ composite', 'Ván khuôn, bịt đáy', 'Bơm vữa', 'Trám đầu cọc', 'Dán sợi carbon, sơn'],
  'Cọc II.1': ['Đào bùn', 'Đục hà, mài vệ sinh', 'Nối tấm vỏ composite', 'Ván khuôn, bịt đáy', 'Bơm vữa', 'Trám đầu cọc', 'Dán sợi carbon, sơn'],
  'Dầm I.1': ['Mài vệ sinh', 'Quét epoxy'],
  'Dầm I.3': ['Mài vệ sinh', 'Đục BT, tẩy gỉ', 'Quét epoxy, rắc cát', 'Ván khuôn, đổ vữa', 'Dán sợi thủy tinh, sơn UV', 'Quét epoxy'],
  'Dầm vỡ': ['Đục BT, tẩy gỉ', 'Trám vá', 'Mài hoàn thiện'],
  'Đệm tàu': ['Đục BT, tẩy gỉ', 'Cốt thép, ván khuôn', 'Đổ bê tông'],
};

const catalog = [
  ['C64', 'Cọc', 'Cọc I.1', '1', '1', 'A-33'],
  ['C65', 'Cọc', 'Cọc I.1', '1', '1', 'A-31'],
  ['C1', 'Cọc', 'Cọc I.1', '1', '1', 'A-1'],
  ['M8', 'Cọc', 'Cọc II.1', '1', '1', 'E-15'],
  ['H1', 'Dầm', 'Dầm I.1', '1', '1', ''],
  ['H3', 'Dầm', 'Dầm I.3', '1', '1', ''],
  ['H93', 'Dầm', 'Dầm vỡ', '1', '1', ''],
  ['DT1', 'Đệm tàu', 'Đệm tàu', '', '', 'Vị trí 1'],
  ['F-66-67', 'Dầm', 'Dầm I.3', '1', '1', 'A-B-153'],
].map(([ma, loai, nhom, pd, mui, vt]) => ({ ma, loai, nhom, pd, mui, vt, steps: STEPS[nhom] }));

const log = [
  { ma: 'C64', ten: 'Đục hà, mài vệ sinh', tt: 'Xong', ngay: '2026-11-20' },
  { ma: 'H1', ten: 'Mài vệ sinh', tt: 'Xong', ngay: '2026-11-20' },
];
const state = progressState(catalog, log);
const parse = (text, today = TODAY) => parseMessage(text, catalog, today, state);
const rows = r => r.rows.map(x => `${x.ma}|${x.ten}|${x.tt}${x.bbnt ? '|' + x.bbnt : ''}`).sort();

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok  ' + name); }
  catch (e) { console.error('FAIL ' + name + '\n     ' + e.message); process.exitCode = 1; }
}

test('đục hà C64, C65', () => {
  assert.deepEqual(rows(parse('đục hà C64, C65')),
    ['C64|Đục hà, mài vệ sinh|Xong', 'C65|Đục hà, mài vệ sinh|Xong']);
});

test('bơm vữa A-33 quy về mã C64, giữ vị trí', () => {
  const r = parse('bơm vữa A-33');
  assert.deepEqual(rows(r), ['C64|Bơm vữa|Xong']);
  assert.equal(r.rows[0].vt, 'A-33');
});

test('một mã, hai công tác', () => {
  assert.deepEqual(rows(parse('đục hà, quét keo C65')),
    ['C65|Quét keo, phun cát|Xong', 'C65|Đục hà, mài vệ sinh|Xong']);
});

test('bắt đầu dán sợi C65 → Đang làm', () => {
  assert.deepEqual(rows(parse('bắt đầu dán sợi C65')), ['C65|Dán sợi carbon, sơn|Đang làm']);
});

test('ngày 28/11 trám đầu cọc C1', () => {
  const r = parse('ngày 28/11 trám đầu cọc C1');
  assert.equal(r.date, '2026-11-28');
  assert.deepEqual(rows(r), ['C1|Trám đầu cọc|Xong']);
});

test('nghiệm thu thiếu công tác → lỗi, không lưu', () => {
  const r = parse('nghiệm thu NT-12 C64 C65');
  assert.deepEqual(r.rows, []);
  assert.ok(r.errors.some(w => /công tác/i.test(w)), r.errors.join(' / '));
});

test('nghiệm thu kèm công tác → Trạng thái Nghiệm thu', () => {
  assert.deepEqual(rows(parse('nghiệm thu trám đầu cọc NT-12 C65')),
    ['C65|Trám đầu cọc|Nghiệm thu|NT-12']);
});

test('nghiệm thu bọc vỏ NT-31 C64 C65 → mỗi mã một dòng Nghiệm thu', () => {
  assert.deepEqual(rows(parse('nghiệm thu bọc vỏ NT-31 C64 C65')),
    ['C64|Nối tấm vỏ composite|Nghiệm thu|NT-31', 'C65|Nối tấm vỏ composite|Nghiệm thu|NT-31']);
});

test('nghiệm thu công tác chưa Xong → cảnh báo vàng', () => {
  const r = parse('nghiệm thu bọc vỏ NT-31 C64');
  assert.ok(r.rows[0].warn.includes('chưa ghi thi công xong'), r.rows[0].warn);
});

test('nghiệm thu công tác đã Xong → không cảnh báo', () => {
  const done = progressState(catalog, log.concat([
    { ma: 'C64', ten: 'Nối tấm vỏ composite', tt: 'Xong', ngay: '2026-11-29' },
  ]));
  const r = parseMessage('nghiệm thu bọc vỏ NT-31 C64', catalog, TODAY, done);
  assert.equal(r.rows[0].warn, '');
});

test('từ khớp theo nhóm của từng mã', () => {
  assert.deepEqual(rows(parse('đục C64 H3')),
    ['C64|Đục hà, mài vệ sinh|Xong', 'H3|Đục BT, tẩy gỉ|Xong']);
});

test('ván khuôn theo nhóm Dầm I.3', () => {
  assert.deepEqual(rows(parse('ván khuôn H3')), ['H3|Ván khuôn, đổ vữa|Xong']);
});

test('epoxy theo nhóm Dầm I.1', () => {
  assert.deepEqual(rows(parse('epoxy H1')), ['H1|Quét epoxy|Xong']);
});

test('đào bùn đúng nhóm Cọc II.1', () => {
  assert.deepEqual(rows(parse('đào bùn M8')), ['M8|Đào bùn|Xong']);
});

test('bê tông ở nhóm Đệm tàu là Đổ bê tông', () => {
  assert.deepEqual(rows(parse('bê tông DT1')), ['DT1|Đổ bê tông|Xong']);
});

test('đục bê tông chỉ là một công tác', () => {
  const r = parse('đục bê tông C64');
  assert.deepEqual(rows(r), ['C64|Đục hà, mài vệ sinh|Xong']);
  assert.equal(r.warnings.length, 0, r.warnings.join(' / '));
});

test('công tác không thuộc nhóm mã → cảnh báo, không lưu', () => {
  const r = parse('đào bùn C64');
  assert.deepEqual(rows(r), []);
  assert.ok(r.warnings.some(w => /không thuộc nhóm/.test(w)), r.warnings.join(' / '));
});

test('mã ngoài danh mục → known=false', () => {
  const r = parse('đục hà C999');
  assert.deepEqual(r.rows.map(x => x.ma), ['C999']);
  assert.equal(r.rows[0].known, false);
});

test('vị trí ngoài danh mục giữ được vị trí', () => {
  const r = parse('đục hà A-99');
  assert.equal(r.rows[0].known, false);
  assert.equal(r.rows[0].vt, 'A-99');
});

test('mã dầm có gạch vẫn đọc được', () => {
  const r = parse('đục F-66-67');
  assert.deepEqual(rows(r), ['F-66-67|Đục BT, tẩy gỉ|Xong']);
  assert.equal(r.rows[0].known, true);
});

test('vị trí dầm A-B-153 quy về mã dầm', () => {
  const r = parse('đục A-B-153');
  assert.deepEqual(rows(r), ['F-66-67|Đục BT, tẩy gỉ|Xong']);
  assert.equal(r.rows[0].vt, 'A-B-153');
});

test('vị trí dầm ngoài danh mục suy ra loại Dầm', () => {
  const r = parse('đục A-152-153');
  assert.equal(r.rows[0].known, false);
  assert.equal(r.rows[0].loai, 'Dầm');
});

test('xong toàn bộ', () => {
  assert.deepEqual(rows(parse('xong toàn bộ C65')), [`C65|${ALL}|Xong`]);
});

test('cảnh báo đã ghi xong', () => {
  const r = parse('đục hà C64');
  assert.ok(r.rows[0].warn.includes('đã xong'), r.rows[0].warn);
});

test('cảnh báo chưa xong bước trước', () => {
  const r = parse('dán sợi C65');
  assert.ok(r.rows[0].warn.includes('chưa xong bước trước'), r.rows[0].warn);
});

test('bước kế tiếp không cảnh báo', () => {
  assert.equal(parse('quét keo C64').rows[0].warn, '');
});

test('không có ngày thì lấy hôm nay', () => {
  assert.equal(parse('đục hà C65').date, TODAY);
});

test('mã viết trước công tác → cảnh báo', () => {
  const r = parse('C65 đục hà');
  assert.ok(r.warnings.some(w => /mã viết trước/.test(w)), r.warnings.join(' / '));
});

// Mỗi ví dụ trong tab Hướng dẫn phải thật sự đọc được.
test('hướng dẫn: đục hà C64, C65', () => {
  assert.deepEqual(rows(parse('đục hà C64, C65')),
    ['C64|Đục hà, mài vệ sinh|Xong', 'C65|Đục hà, mài vệ sinh|Xong']);
});

test('hướng dẫn: quét keo C64', () => {
  assert.deepEqual(rows(parse('quét keo C64')), ['C64|Quét keo, phun cát|Xong']);
});

test('hướng dẫn: bắt đầu dán sợi C65', () => {
  assert.deepEqual(rows(parse('bắt đầu dán sợi C65')), ['C65|Dán sợi carbon, sơn|Đang làm']);
});

test('hướng dẫn: quét epoxy H1', () => {
  assert.deepEqual(rows(parse('quét epoxy H1')), ['H1|Quét epoxy|Xong']);
});

test('hướng dẫn: đào bùn M8', () => {
  assert.deepEqual(rows(parse('đào bùn M8')), ['M8|Đào bùn|Xong']);
});

test('hướng dẫn: đục hà A-31 quy về C65', () => {
  const r = parse('đục hà A-31');
  assert.deepEqual(rows(r), ['C65|Đục hà, mài vệ sinh|Xong']);
  assert.equal(r.rows[0].vt, 'A-31');
});

test('hướng dẫn: ngày 28/11 đục hà C1', () => {
  const r = parse('ngày 28/11 đục hà C1');
  assert.equal(r.date, '2026-11-28');
  assert.deepEqual(rows(r), ['C1|Đục hà, mài vệ sinh|Xong']);
});

test('hướng dẫn: hôm qua đục hà C1', () => {
  const r = parse('hôm qua đục hà C1');
  assert.equal(r.date, '2026-11-29');
  assert.deepEqual(rows(r), ['C1|Đục hà, mài vệ sinh|Xong']);
});

test('hướng dẫn: nghiệm thu bọc vỏ NT-31 C64 C65', () => {
  assert.deepEqual(rows(parse('nghiệm thu bọc vỏ NT-31 C64 C65')),
    ['C64|Nối tấm vỏ composite|Nghiệm thu|NT-31', 'C65|Nối tấm vỏ composite|Nghiệm thu|NT-31']);
});

test('hướng dẫn: đục hà C999 là mã ngoài danh mục', () => {
  const r = parse('đục hà C999');
  assert.deepEqual(r.rows.map(x => x.ma), ['C999']);
  assert.equal(r.rows[0].known, false);
});

test('hướng dẫn: gõ không dấu', () => {
  assert.deepEqual(rows(parse('duc ha C65')), ['C65|Đục hà, mài vệ sinh|Xong']);
});

const dapBeam = {
  ma: 'F-66-67', loai: 'Dầm', nhom: 'Dầm', vt: '',
  steps: ['Đục BT, xử lý cốt thép', 'Quét keo epoxy liên kết', 'Lắp ván khuôn, hệ đỡ', 'Bơm vữa',
    'Tháo ván khuôn, trám vá lỗ vữa', 'Mài vệ sinh trước dán sợi', 'Dán sợi', 'Quét epoxy bảo vệ', 'Sơn UV'],
};
const parseDap = text => parseMessage(text, [dapBeam], TODAY);

test('DAP: dán sợi chọn bước Dán sợi, không chọn Mài vệ sinh trước dán sợi', () => {
  assert.equal(parseDap('dán sợi F-66-67').rows[0].ten, 'Dán sợi');
});

test('DAP: tháo ván khuôn chọn đúng bước tháo', () => {
  assert.equal(parseDap('tháo ván khuôn F-66-67').rows[0].ten, 'Tháo ván khuôn, trám vá lỗ vữa');
});

test('DAP: epoxy bảo vệ chọn đúng bước bảo vệ', () => {
  assert.equal(parseDap('epoxy bảo vệ F-66-67').rows[0].ten, 'Quét epoxy bảo vệ');
  assert.equal(parseDap('quét epoxy bảo vệ F-66-67').rows[0].ten, 'Quét epoxy bảo vệ');
});

console.log(`\n${passed} test xong.`);
