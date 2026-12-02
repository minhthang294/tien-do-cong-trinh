// Test vị trí sơ đồ và bố cục theo khu vực. Chạy: node test/map.test.js
const assert = require('node:assert/strict');
const { parsePosition, positionPd, positionMui, layoutMap } = require('../common.js');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok  ' + name); }
  catch (e) { console.error('FAIL ' + name + '\n     ' + e.message); process.exitCode = 1; }
}

test('cọc: A-153 → hàng A, trục 153', () => {
  assert.deepEqual(parsePosition('A-153'), { kind: 'pile', row: 'A', axis: 153 });
});

test('dầm ngang: A-B-153 → nối A-153 với B-153', () => {
  assert.deepEqual(parsePosition('A-B-153'), { kind: 'beam', r1: 'A', c1: 153, r2: 'B', c2: 153 });
});

test('dầm dọc: A-152-153 → nối A-152 với A-153', () => {
  assert.deepEqual(parsePosition('A-152-153'), { kind: 'beam', r1: 'A', c1: 152, r2: 'A', c2: 153 });
});

test('chữ thường và khoảng trắng vẫn đọc được', () => {
  assert.deepEqual(parsePosition(' b - 31 '), { kind: 'pile', row: 'B', axis: 31 });
  assert.deepEqual(parsePosition('a - b - 153'), { kind: 'beam', r1: 'A', c1: 153, r2: 'B', c2: 153 });
});

test('vị trí không hợp lệ → null', () => {
  assert.equal(parsePosition('Vị trí 1'), null);
  assert.equal(parsePosition('A'), null);
  assert.equal(parsePosition('A-'), null);
  assert.equal(parsePosition('A-B-C'), null);
});

test('dầm dọc nhiều nhịp: F-1-11 → nối F-1 với F-11', () => {
  assert.deepEqual(parsePosition('F-1-11'), { kind: 'beam', r1: 'F', c1: 1, r2: 'F', c2: 11 });
  assert.deepEqual(parsePosition('F-28'), { kind: 'pile', row: 'F', axis: 28 });
  assert.deepEqual(parsePosition('F-24-28'), { kind: 'beam', r1: 'F', c1: 24, r2: 'F', c2: 28 });
});

test('dầm bong vỡ PĐ3: I-H-134, H-135-136, H-137-140 đọc đúng', () => {
  assert.deepEqual(parsePosition('I-H-134'), { kind: 'beam', r1: 'I', c1: 134, r2: 'H', c2: 134 });
  assert.deepEqual(parsePosition('H-G-134'), { kind: 'beam', r1: 'H', c1: 134, r2: 'G', c2: 134 });
  assert.deepEqual(parsePosition('H-135-136'), { kind: 'beam', r1: 'H', c1: 135, r2: 'H', c2: 136 });
  assert.deepEqual(parsePosition('G-135-136'), { kind: 'beam', r1: 'G', c1: 135, r2: 'G', c2: 136 });
  assert.deepEqual(parsePosition('H-137-140'), { kind: 'beam', r1: 'H', c1: 137, r2: 'H', c2: 140 });
  assert.deepEqual(parsePosition('I-H-137'), { kind: 'beam', r1: 'I', c1: 137, r2: 'H', c2: 137 });
});

test('phân đoạn và mũi suy từ trục', () => {
  assert.equal(positionPd('A-1'), '1');
  assert.equal(positionPd('A-33'), '1');
  assert.equal(positionPd('A-34'), '2');
  assert.equal(positionPd('A-165'), '5');
  assert.equal(positionPd('A-B-153'), '5');
  assert.equal(positionPd('A-152-153'), '5');
  assert.equal(positionMui('1'), '1');
  assert.equal(positionMui('3'), '1');
  assert.equal(positionMui('4'), '2');
  assert.equal(positionMui('5'), '2');
});

const items = [
  { ma: 'C64', loai: 'Cọc', khu: '1', khuLabel: 'Phân đoạn 1', vt: 'A-33' },
  { ma: 'C65', loai: 'Cọc', khu: '1', khuLabel: 'Phân đoạn 1', vt: 'A-31' },
  { ma: 'H1', loai: 'Dầm', khu: '1', khuLabel: 'Phân đoạn 1', vt: 'A-B-33' },
  { ma: 'H2', loai: 'Dầm', khu: '1', khuLabel: 'Phân đoạn 1', vt: 'A-31-33' },
  { ma: 'X1', loai: 'Cọc', khu: '1', khuLabel: 'Phân đoạn 1', vt: '' },
  { ma: 'M8', loai: 'Cọc', khu: '2', khuLabel: 'Phân đoạn 2', vt: 'E-15' },
  { ma: 'DT1', loai: 'Đệm tàu', khu: '', khuLabel: '', vt: 'Vị trí 1' },
];

test('mỗi khu vực một khối, hàng/trục lấy từ dữ liệu', () => {
  const blocks = layoutMap(items);
  assert.equal(blocks.length, 3);
  const b1 = blocks.find(b => b.khu === '1');
  assert.equal(b1.label, 'Phân đoạn 1');
  assert.deepEqual(b1.rows, ['B', 'A']);
  assert.deepEqual(b1.axes, [31, 32, 33]);
  assert.deepEqual(b1.piles.map(p => p.item.ma).sort(), ['C64', 'C65']);
  assert.deepEqual(b1.beams.map(p => p.item.ma).sort(), ['H1', 'H2']);
  assert.deepEqual(b1.unplaced.map(x => x.ma), ['X1']);

  const b2 = blocks.find(b => b.khu === '2');
  assert.deepEqual(b2.rows, ['E']);
  assert.deepEqual(b2.axes, [15]);

  const b3 = blocks.find(b => b.khu === '');
  assert.equal(b3.label, 'Chưa có khu vực');
  assert.deepEqual(b3.unplaced.map(x => x.ma), ['DT1']);
});

test('không có vị trí thì không vẽ, nằm trong danh sách chip', () => {
  const b1 = layoutMap(items).find(b => b.khu === '1');
  assert.equal(b1.piles.some(p => p.item.ma === 'X1'), false);
  assert.equal(b1.unplaced.length, 1);
});

test('dầm nối đúng hai đầu trong lưới hàng/trục', () => {
  const b1 = layoutMap(items).find(b => b.khu === '1');
  const h1 = b1.beams.find(x => x.item.ma === 'H1');
  assert.equal(h1.r1, 'A'); assert.equal(h1.c1, 33);
  assert.equal(h1.r2, 'B'); assert.equal(h1.c2, 33);
  const h2 = b1.beams.find(x => x.item.ma === 'H2');
  assert.equal(h2.c1, 31); assert.equal(h2.c2, 33);
});

console.log(`\n${passed} test xong.`);
