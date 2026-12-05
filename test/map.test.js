// Test vị trí sơ đồ và bố cục theo khu vực. Chạy: node test/map.test.js
const assert = require('node:assert/strict');
const { parsePosition, positionPd, positionMui, layoutMap, matBangPile, matBangBeam, sitePlanGeometry, segmentLabel,
  matBangKhoiPile, matBangKhoiBeam, matBangKhoiGeometry, matBangKhoiAreas, isKhoiMatBang,
  khoiLabelFonts, khoiSpreadLabels } = require('../common.js');
const projects = require('../projects.json');
const DAP_PROJECT = projects.projects.find(x => x.slug === 'dap');
const DAP_MAT_BANG = DAP_PROJECT.matBang;
const DAP_ITEM = (ma, vt) => ({ ma, loai: 'Cọc', khu: 'Bunke', khuLabel: 'Bunke', nguon: 'Thiết kế', steps: ['a'], vt });

// Hai khối cùng tên trục/hàng, khối cầu dẫn xoay 30 độ.
const KHOI_MAT_BANG = {
  donVi: 'mm',
  khoi: [
    { ten: 'Cầu chính', khuVuc: ['Cầu chính'], goc: [0, 0], xoay: 0,
      truc: { '1': 0, '2': 4000 }, hang: { A: 0, B: 3000 } },
    { ten: 'Cầu dẫn', khuVuc: ['Cầu dẫn'], goc: [10000, 1000], xoay: 30,
      truc: { '1': 0, '2': 4000 }, hang: { A: 0, B: 3000 } },
  ],
};
const khoiItem = (ma, khu, vt, loai) => ({
  ma, loai: loai || 'Cọc', khu, khuLabel: khu, nguon: 'Thiết kế', steps: ['a'], vt,
});
const near = (a, b) => Math.abs(a - b) < 1e-6;
const pickXY = p => p ? [p.x, p.y] : null;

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

test('khoang bản mặt cầu: A-B-3-4 → giữa hàng A–B, trục 3–4', () => {
  assert.deepEqual(parsePosition('A-B-3-4'), { kind: 'bay', r1: 'A', c1: 3, r2: 'B', c2: 4 });
  assert.deepEqual(parsePosition(' b - a - 10 - 12 '), { kind: 'bay', r1: 'B', c1: 10, r2: 'A', c2: 12 });
  assert.deepEqual(parsePosition('1-2-3-4'), { kind: 'bay', r1: '1', c1: 3, r2: '2', c2: 4 });
});

test('hàng là số vẫn đọc được', () => {
  assert.deepEqual(parsePosition('1-10'), { kind: 'pile', row: '1', axis: 10 });
  assert.deepEqual(parsePosition('1-2-3'), { kind: 'beam', r1: '1', c1: 2, r2: '1', c2: 3 });
});

test('vị trí không hợp lệ → null', () => {
  assert.equal(parsePosition('Vị trí 1'), null);
  assert.equal(parsePosition('A'), null);
  assert.equal(parsePosition('A-'), null);
  assert.equal(parsePosition('A-B-C'), null);
  assert.equal(parsePosition('A-B-C-4'), null);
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

test('khoang bản mặt cầu: một ô giữa 4 cọc, cầu chính và cầu dẫn hai khối riêng', () => {
  const bay = (ma, khu, vt) => ({ ma, loai: 'Khoang đáy bản mặt cầu', khu, khuLabel: khu, nguon: 'Thiết kế', steps: ['a'], vt });
  const items = [
    { ma: 'CC1', loai: 'Cọc', khu: 'Cầu chính', khuLabel: 'Cầu chính', nguon: 'Thiết kế', steps: ['a'], vt: 'A-3' },
    { ma: 'CC2', loai: 'Cọc', khu: 'Cầu chính', khuLabel: 'Cầu chính', nguon: 'Thiết kế', steps: ['a'], vt: 'A-4' },
    { ma: 'CC3', loai: 'Cọc', khu: 'Cầu chính', khuLabel: 'Cầu chính', nguon: 'Thiết kế', steps: ['a'], vt: 'B-3' },
    { ma: 'CC4', loai: 'Cọc', khu: 'Cầu chính', khuLabel: 'Cầu chính', nguon: 'Thiết kế', steps: ['a'], vt: 'B-4' },
    bay('K1', 'Cầu chính', 'A-B-3-4'),
    { ma: 'CD1', loai: 'Cọc', khu: 'Cầu dẫn', khuLabel: 'Cầu dẫn', nguon: 'Thiết kế', steps: ['a'], vt: '1-10' },
    bay('K2', 'Cầu dẫn', '1-2-10-11'),
  ];
  const blocks = layoutMap(items);
  assert.deepEqual(blocks.map(b => b.label), ['Cầu chính', 'Cầu dẫn']);
  const main = blocks.find(b => b.khu === 'Cầu chính');
  assert.equal(main.bays.length, 1);
  assert.equal(main.bays[0].item.ma, 'K1');
  assert.deepEqual([main.bays[0].r1, main.bays[0].c1, main.bays[0].r2, main.bays[0].c2], ['A', 3, 'B', 4]);
  assert.deepEqual(main.axes, [3, 4]);
  assert.deepEqual(main.unplaced, []);
  const lead = blocks.find(b => b.khu === 'Cầu dẫn');
  assert.equal(lead.bays[0].item.ma, 'K2');
  assert.deepEqual(lead.rows, ['2', '1']);
  assert.deepEqual(lead.axes, [10, 11]);
  assert.deepEqual(lead.piles.map(p => p.item.ma), ['CD1']);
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

test('mặt bằng đúng bản vẽ: cọc I/F hai bên trục, K/H/G trên trục', () => {
  const xy = (row, axis) => matBangPile(DAP_MAT_BANG, row, axis);
  assert.deepEqual([xy('I', 57).x, xy('I', 57).y], [63850, 2750]);
  assert.deepEqual([xy('I', 67).x, xy('I', 69).x], [76650, 77850]);
  assert.deepEqual([xy('H', 53).x, xy('H', 59).x], [59750, 66750]);
  assert.deepEqual([xy('G', 83).x, xy('G', 83).y], [94750, 9750]);
  assert.deepEqual([xy('F', 64).x, xy('F', 73).x, xy('F', 75).x, xy('F', 76).x], [73150, 83650, 84850, 87150]);
  assert.equal(xy('K', 50).x, 56250);
});

test('mặt bằng: bunke A153/E155, khối 150–152 vắt ranh PĐ1/PĐ2', () => {
  const a = matBangPile(DAP_MAT_BANG, 'A', 153);
  const e = matBangPile(DAP_MAT_BANG, 'E', 155);
  assert.deepEqual([a.x, a.y, a.corner], [72950, 24000, true]);
  assert.deepEqual([e.x, e.y, e.corner], [78950, 15000, true]);
  assert.ok(a.x > 55000 - 6700);
  const block = DAP_MAT_BANG.bunke.khoi.find(x => x.truc[0] === 150);
  assert.ok(block.x < 55000 && block.x + DAP_MAT_BANG.bunke.rong > 55000);
  assert.ok(matBangPile(DAP_MAT_BANG, 'A', 150).x < 55000);
  assert.ok(matBangPile(DAP_MAT_BANG, 'A', 152).x > 55000);
});

test('bunke thuộc phân đoạn chứa tọa độ X của nó', () => {
  const expect = {
    A150: 'Phân đoạn 1', B151: 'Phân đoạn 1', A152: 'Phân đoạn 2',
    E155: 'Phân đoạn 2', A158: 'Phân đoạn 2', A2: 'Phân đoạn 1', E14: 'Phân đoạn 1',
  };
  Object.entries(expect).forEach(([ma, pd]) => {
    assert.equal(segmentLabel(DAP_ITEM(ma, ma[0] + '-' + ma.slice(1)), DAP_PROJECT), pd, ma);
  });
  assert.equal(segmentLabel({ ...DAP_ITEM('A-B-153', 'A-B-153'), loai: 'Dầm' }, DAP_PROJECT), 'Phân đoạn 2');
  assert.ok(matBangPile(DAP_MAT_BANG, 'A', 150).x < 55000);
  assert.ok(matBangPile(DAP_MAT_BANG, 'A', 152).x > 55000);
});

test('mặt bằng: dầm F-79-84 đúng hai đầu', () => {
  const b = matBangBeam(DAP_MAT_BANG, 'F', 79, 'F', 84);
  assert.deepEqual([b.x1, b.y1, b.x2, b.y2], [90650, 13250, 95350, 13250]);
});

test('sitePlanGeometry: có lưới cọc không sửa, cọc thật và dầm', () => {
  const items = [
    { ma: 'A153', loai: 'Cọc', vt: 'A-153' },
    { ma: 'E155', loai: 'Cọc', vt: 'E-155' },
    { ma: 'F-79-84', loai: 'Dầm', vt: 'F-79-84' },
  ];
  const plan = sitePlanGeometry(DAP_MAT_BANG, items);
  assert.equal(plan.width, 165000);
  assert.ok(plan.grid.length > 200);
  assert.equal(plan.grid.filter(x => x.row === 'I').length, 3 * 16 * 2);
  assert.equal(plan.grid.filter(x => x.row === 'F').length, 3 * 16 * 2);
  assert.equal(plan.piles.find(x => x.item.ma === 'A153').x, 72950);
  assert.equal(plan.piles.find(x => x.item.ma === 'E155').y, 15000);
  const beam = plan.beams.find(x => x.item.ma === 'F-79-84');
  assert.deepEqual([beam.x1, beam.x2], [90650, 95350]);
  assert.equal(plan.unplaced.length, 0);
});

test('mặt bằng khối xoay 0: cọc, khoang, dầm đúng toạ độ', () => {
  const main = 'Cầu chính';
  assert.deepEqual(pickXY(matBangKhoiPile(KHOI_MAT_BANG, main, 'B', '2')), [4000, 3000]);
  const bay = matBangKhoiGeometry(KHOI_MAT_BANG, [khoiItem('K1', main, 'A-B-1-2', 'Khoang đáy bản mặt cầu')])
    .bays.find(x => x.item.ma === 'K1');
  assert.deepEqual([bay.x1, bay.y1, bay.x2, bay.y2], [0, 0, 4000, 3000]);
  assert.deepEqual(bay.points.map(p => [p.x, p.y]), [[0, 0], [4000, 0], [4000, 3000], [0, 3000]]);
  const beam = matBangKhoiBeam(KHOI_MAT_BANG, main, 'A', 1, 'B', 1);
  assert.deepEqual([beam.x1, beam.y1, beam.x2, beam.y2], [0, 0, 0, 3000]);
});

test('mặt bằng khối xoay 30: cọc, khoang, dầm xoay quanh gốc khối', () => {
  const lead = 'Cầu dẫn', a = Math.PI / 6;
  const p = matBangKhoiPile(KHOI_MAT_BANG, lead, 'B', '2');
  assert.ok(near(p.x, 10000 + 4000 * Math.cos(a) - 3000 * Math.sin(a)), String(p.x));
  assert.ok(near(p.y, 1000 + 4000 * Math.sin(a) + 3000 * Math.cos(a)), String(p.y));
  const plan = matBangKhoiGeometry(KHOI_MAT_BANG, [
    khoiItem('CC3', lead, 'A-1'),
    khoiItem('K2', lead, 'A-B-1-2', 'Khoang đáy bản mặt cầu'),
    khoiItem('D2', lead, 'A-B-1', 'Dầm'),
  ]);
  const pile = plan.piles.find(x => x.item.ma === 'CC3');
  assert.ok(near(pile.x, 10000) && near(pile.y, 1000));
  const bay = plan.bays.find(x => x.item.ma === 'K2');
  assert.ok(near(bay.x2, 10000 + 4000 * Math.cos(a) - 3000 * Math.sin(a)));
  assert.ok(near(bay.y2, 1000 + 4000 * Math.sin(a) + 3000 * Math.cos(a)));
  assert.equal(bay.points.length, 4);
  const beam = plan.beams.find(x => x.item.ma === 'D2');
  assert.ok(near(beam.x2, 10000 - 3000 * Math.sin(a)));
  assert.ok(near(beam.y2, 1000 + 3000 * Math.cos(a)));
});

test('hai khối cùng tên trục không lẫn nhau; lọc theo khu vực', () => {
  const items = [
    khoiItem('CC1', 'Cầu chính', 'A-1'),
    khoiItem('CC3', 'Cầu dẫn', 'A-1'),
  ];
  const all = matBangKhoiGeometry(KHOI_MAT_BANG, items);
  const p1 = all.piles.find(x => x.item.ma === 'CC1');
  const p3 = all.piles.find(x => x.item.ma === 'CC3');
  assert.deepEqual([p1.x, p1.y], [0, 0]);
  assert.ok(near(p3.x, 10000) && near(p3.y, 1000));
  assert.equal(p1.block, 'Cầu chính');
  assert.equal(p3.block, 'Cầu dẫn');
  assert.deepEqual(matBangKhoiAreas(KHOI_MAT_BANG).map(x => x.label), ['Cầu chính', 'Cầu dẫn']);
  const only = matBangKhoiGeometry(KHOI_MAT_BANG, items, { khu: 'Cầu dẫn' });
  assert.equal(only.blocks.length, 1);
  assert.deepEqual(only.piles.map(x => x.item.ma), ['CC3']);
  assert.equal(only.unplaced.length, 0);
});

test('DAP vẫn dùng mặt bằng phanDoan/bunke, không chuyển sang nhánh khoi', () => {
  assert.equal(isKhoiMatBang(DAP_MAT_BANG), false);
  assert.equal(isKhoiMatBang(KHOI_MAT_BANG), true);
  assert.equal(matBangPile(DAP_MAT_BANG, 'A', 153).x, 72950);
});

const CLOSE_MAT_BANG = {
  donVi: 'mm',
  khoi: [{ ten: 'Thử', khuVuc: ['Thử'], goc: [0, 0], xoay: 0,
    truc: { 1: 0, 2: 1000, 3: 5000 }, hang: { A: 0, B: 3000, C: 5900, D: 6100, E: 9200, E2: 9400 } }],
};
const boxHit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test('khoiSpreadLabels: nhãn sau dời sang trái/xuống khi quá sát, xa thì giữ nguyên', () => {
  const rows = khoiSpreadLabels([{ x: 0, y: 0, label: 'C' }, { x: 0, y: 200, label: 'D' }, { x: 0, y: 6000, label: 'F' }], 'row', 900);
  assert.equal(rows[0].x, 0);
  assert.ok(rows[1].x < 0);
  assert.ok(rows[1].box.x + rows[1].box.w <= rows[0].box.x);
  assert.equal(rows[2].x, 0);
  const axes = khoiSpreadLabels([{ x: 0, y: 0, label: '1' }, { x: 700, y: 0, label: '2' }, { x: 6000, y: 0, label: '9' }], 'axis', 700);
  assert.equal(axes[0].y, 0);
  assert.ok(axes[1].y > 0);
  assert.ok(axes[1].box.y >= axes[0].box.y + axes[0].box.h);
  assert.equal(axes[2].y, 0);
  assert.ok(khoiLabelFonts(50000).row >= 900);
});

test('mặt bằng khối: nhãn hàng/trục không đè nhau và nằm trọn trong lề', () => {
  const plan = matBangKhoiGeometry(CLOSE_MAT_BANG, []);
  const marks = plan.rowMarks.concat(plan.axisMarks);
  assert.ok(marks.length > 0);
  for (let i = 0; i < marks.length; i++) {
    for (let j = i + 1; j < marks.length; j++) {
      assert.equal(boxHit(marks[i].box, marks[j].box), false, `${marks[i].label} đè ${marks[j].label}`);
    }
    const b = marks[i].box;
    assert.ok(b.x >= plan.bounds.minX && b.y >= plan.bounds.minY
      && b.x + b.w <= plan.bounds.maxX && b.y + b.h <= plan.bounds.maxY, `nhãn ${marks[i].label} lệch lề`);
  }
});

console.log(`\n${passed} test xong.`);

test('khoiParse: tên hàng/trục dạng chữ+số theo khối', () => {
  const C = require('../common.js');
  const b = { hang: { M1: 0, A: 1, B: 2, E2: 3 }, truc: { C1: 0, C2: 1, D16: 2 } };
  assert.deepEqual(C.khoiParse(b, 'E2-C2'), { kind: 'pile', row: 'E2', axis: 'C2' });
  assert.equal(C.khoiParse(b, 'M1-A-C1-C2').kind, 'bay');
  assert.deepEqual(C.khoiParse(b, 'A-B-D16'), { kind: 'beam', r1: 'A', c1: 'D16', r2: 'B', c2: 'D16' });
  assert.deepEqual(C.khoiParse(b, 'A-C1-C2'), { kind: 'beam', r1: 'A', c1: 'C1', r2: 'A', c2: 'C2' });
  assert.equal(C.khoiParse(b, 'A-X9'), null);
});
