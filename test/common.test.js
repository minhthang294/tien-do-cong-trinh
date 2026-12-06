// Test đọc Sheet theo tên cột, tính tiến độ và tổng hợp. Chạy: node test/common.test.js
const assert = require('node:assert/strict');
const { buildData, derive, progressState, summarize, submissions, normalizeProjects, resolveProject, pageHref,
  buildPhotos, groupPhotos, photosToday, groupPace, areaSummary, apiUrlFor, filterCatalog,
  markAcceptedAreas, waitingAcceptance, acceptedAreaNames, trackedSegment, sitePlanTooltip } = require('../common.js');

const TODAY = '2026-11-30';

const ptTables = {
  cfg: {
    headers: ['Khóa', 'Giá trị'],
    rows: [['Tên công trình', 'PTSC Đình Vũ'], ['Ngày khởi công', '2026-01-01'], ['Hạn hoàn thành', '2026-12-31']],
  },
  ct: {
    headers: ['Nhóm', 'Thứ tự', 'Công tác'],
    rows: [
      ['Cọc I.1', 1, 'Đục hà, mài vệ sinh'],
      ['Cọc I.1', 2, 'Quét keo, phun cát'],
      ['Cọc I.1', 3, 'Nối tấm vỏ composite'],
      ['Dầm I.1', 1, 'Mài vệ sinh'],
      ['Dầm I.1', 2, 'Quét epoxy'],
    ],
  },
  dm: {
    headers: ['Mã', 'Loại', 'Nhóm', 'Phân đoạn', 'Mũi', 'Vị trí', 'Nguồn', 'Ghi chú'],
    rows: [
      ['C64', 'Cọc', 'Cọc I.1', '1', '1', 'A-33', 'Thiết kế', ''],
      ['C65', 'Cọc', 'Cọc I.1', '1', '1', 'A-31', 'Thiết kế', ''],
      ['H1', 'Dầm', 'Dầm I.1', '1', '1', '', 'Thiết kế', ''],
      ['C99', 'Cọc', 'Cọc I.1', '1', '1', 'A-99', 'Phát sinh', ''],
    ],
  },
  nk: {
    headers: ['Ngày', 'Mã cấu kiện', 'Công tác', 'Trạng thái', 'Số BBNT', 'Người nhập', 'Ghi chú', 'ID lần nhập', 'Thời điểm nhập', 'Hủy'],
    rows: [
      ['2026-11-20', 'C64', 'Đục hà, mài vệ sinh', 'Xong', '', 'An', '', 's1', '2026-11-20 08:00:00', ''],
      ['2026-11-24', 'C64', 'Quét keo, phun cát', 'Đang làm', '', 'An', '', 's2', '2026-11-24 09:00:00', ''],
      ['2026-11-25', 'C64', 'Đục hà, mài vệ sinh', 'Nghiệm thu', 'NT-1', 'Bình', '', 's3', '2026-11-25 10:00:00', ''],
      ['2026-11-26', 'C65', 'Đục hà, mài vệ sinh', 'Xong', '', 'An', '', 's4', '2026-11-26 07:00:00', ''],
      ['2026-11-27', 'C65', 'Quét keo, phun cát', 'Xong', '', 'An', '', 's5', '2026-11-27 07:00:00', ''],
      ['2026-11-28', 'H1', 'Mài vệ sinh', 'Xong', '', 'An', '', 's6', '2026-11-28 07:00:00', ''],
      ['2026-11-29', 'C99', 'Đục hà, mài vệ sinh', 'Xong', '', 'An', '', 's7', '2026-11-29 07:00:00', ''],
      ['2026-11-30', 'C64', 'Quét keo, phun cát', 'Hủy', '', 'An', '', 's8', '2026-11-30 07:00:00', ''],
      ['2026-11-30', 'H1', 'Quét epoxy', 'Xong', '', 'An', '', 's9', '2026-11-30 07:00:00', ''],
    ],
  },
};

const dapTables = {
  cfg: {
    headers: ['Khóa', 'Giá trị'],
    rows: [['Tên công trình', 'DAP PD2'], ['Ngày khởi công', '2026-02-01'], ['Hạn hoàn thành', '2026-12-31']],
  },
  ct: {
    headers: ['Nhóm', 'Thứ tự', 'Công tác'],
    rows: [
      ['Cọc I', 1, 'Đục BT, tẩy gỉ, vệ sinh'],
      ['Cọc I', 2, 'Lăn keo epoxy, xoa cát'],
      ['Dầm I', 1, 'Đục BT, xử lý cốt thép'],
      ['Dầm I', 2, 'Quét keo epoxy liên kết'],
    ],
  },
  dm: {
    headers: ['Mã', 'Loại', 'Nhóm', 't (cm)', 'Khu vực', 'Nguồn', 'Ghi chú'],
    rows: [
      ['I49', 'Cọc', 'Cọc I', '80', 'Cầu chính', 'Thiết kế', ''],
      ['I55', 'Cọc', 'Cọc I', '80', 'Cầu chính', 'Thiết kế', ''],
      ['F-66-67', 'Dầm', 'Dầm I', '', 'Cầu chính', 'Thiết kế', ''],
      ['I99', 'Cọc', 'Cọc I', '80', 'Cầu chính', 'Phát sinh ngoài thiết kế', ''],
    ],
  },
  nk: {
    headers: ['ID lần nhập', 'Thời điểm nhập', 'Ngày', 'Mã', 'Loại', 'Mã CT', 'Công tác', 'Trạng thái', 'Số BBNT', 'Người nhập', 'Ghi chú', 'Hủy'],
    rows: [
      ['d1', '2026-11-20 08:00:00', '2026-11-20', 'I49', 'Cọc', 'DUC', 'Đục BT, tẩy gỉ, vệ sinh', 'Bắt đầu', '', 'An', '', ''],
      ['d2', '2026-11-21 08:00:00', '2026-11-21', 'I49', 'Cọc', 'DUC', 'Đục BT, tẩy gỉ, vệ sinh', 'Xong', '', 'An', '', ''],
      ['d3', '2026-11-22 08:00:00', '2026-11-22', 'I49', 'Cọc', 'EPOXY', 'Lăn keo epoxy, xoa cát', 'Nghiệm thu', 'NT-9', 'An', '', ''],
      ['d4', '2026-11-23 08:00:00', '2026-11-23', 'F-66-67', 'Dầm', 'DUC', 'Đục BT, xử lý cốt thép', 'Xong', '', 'Bình', '', ''],
      ['d5', '2026-11-24 08:00:00', '2026-11-24', 'I99', 'Cọc', 'DUC', 'Đục BT, tẩy gỉ, vệ sinh', 'Xong', '', 'An', '', ''],
      ['d6', '2026-11-25 08:00:00', '2026-11-25', 'I55', 'Cọc', 'DUC', 'Đục BT, tẩy gỉ, vệ sinh', 'Bắt đầu', '', 'An', '', ''],
      ['old', '2026-11-26 08:00:00', '2026-11-26', 'I49', 'Cọc', 'DUC', 'Đục BT, tẩy gỉ, vệ sinh', 'Xong', '', 'An', '', 'Đã hủy'],
    ],
  },
};

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok  ' + name); }
  catch (e) { console.error('FAIL ' + name + '\n     ' + e.message); process.exitCode = 1; }
}

test('đọc PTSC theo tên cột, giữ nhãn Phân đoạn', () => {
  const d = buildData(ptTables);
  const c64 = d.items.find(x => x.ma === 'C64');
  assert.equal(c64.khu, '1');
  assert.equal(c64.khuLabel, 'Phân đoạn 1');
  assert.equal(c64.vt, 'A-33');
  assert.equal(c64.steps.length, 3);
  assert.equal(d.log.length, 8); // dòng Hủy bị bỏ
  assert.equal(d.allLog.length, 9); // vẫn giữ để hiện "5 lần nhập gần nhất"
  assert.equal(d.allLog.some(r => r.id === 's8'), true);
});

test('tiến độ PTSC: ngày bắt đầu/xong, nghiệm thu, phát sinh', () => {
  const d = buildData(ptTables);
  const its = derive(d.items, d.log);
  const c64 = its.find(x => x.ma === 'C64');
  assert.equal(c64.level, 1);
  assert.deepEqual([...c64.done], [0]);
  assert.deepEqual([...c64.doing], [1]);
  assert.equal(c64.st[0].bd, '2026-11-20');
  assert.equal(c64.st[0].xong, '2026-11-20');
  assert.equal(c64.st[0].bbnt.has('NT-1'), true);
  assert.equal(c64.st[1].bd, '2026-11-24');
  assert.equal(c64.accepted.has(0), true);
  const c65 = its.find(x => x.ma === 'C65');
  assert.equal(c65.level, 2);
  assert.equal(c65.st[0].bd, '2026-11-26'); // Xong không có Đang làm thì BĐ = ngày xong
  assert.equal(c65.st[0].xong, '2026-11-26');
  assert.equal(c65.st[1].xong, '2026-11-27');
  const extra = its.find(x => x.ma === 'C99');
  assert.equal(extra.phatSinh, true);
  const h1 = its.find(x => x.ma === 'H1');
  assert.equal(h1.st[1].xong, '2026-11-30');
});

test('đọc DAP theo tên cột khác thứ tự, hiểu Bắt đầu như Đang làm', () => {
  const d = buildData(dapTables);
  const i49 = d.items.find(x => x.ma === 'I49');
  assert.equal(i49.loai, 'Cọc');
  assert.equal(i49.nhom, 'Cọc I');
  assert.equal(i49.khu, 'Cầu chính');
  assert.equal(i49.t, '80');
  assert.equal(d.items.find(x => x.ma === 'F-66-67').loai, 'Dầm');
  assert.equal(d.items.find(x => x.ma === 'I99').phatSinh, true);
  assert.equal(d.log.length, 6); // dòng Hủy = Đã hủy bị bỏ

  const its = derive(d.items, d.log);
  const i49s = its.find(x => x.ma === 'I49');
  assert.equal(i49s.level, 1);
  assert.equal(i49s.doing.size, 0); // Bắt đầu rồi Xong
  assert.equal(i49s.st[0].bd, '2026-11-20');
  assert.equal(i49s.st[0].xong, '2026-11-21');
  assert.equal(i49s.st[1].bbnt.has('NT-9'), true);
  assert.equal(i49s.accepted.has(1), true);

  const i55 = its.find(x => x.ma === 'I55');
  assert.deepEqual([...i55.doing], [0]);
  assert.equal(i55.st[0].bd, '2026-11-25');
  assert.equal(i55.level, 0);
});

test('tổng hợp: % chỉ tính thiết kế, phát sinh tách riêng', () => {
  const d = buildData(ptTables);
  const s = summarize(d.items, d.log, d.cfg, TODAY);
  assert.equal(s.design.length, 3);
  assert.equal(s.extra.length, 1);
  assert.equal(s.totalSteps, 8);
  assert.equal(s.doneSteps, 5);
  assert.ok(Math.abs(s.pct - 2 / 3) < 1e-9, String(s.pct));
  assert.equal(s.accepted, 1);
  assert.deepEqual(s.bbnt, ['NT-1']);
  assert.equal(s.deadline, '2026-12-31');
  assert.equal(s.daysLeft, 31);
  assert.equal(s.behind, false);
});

test('tổng hợp: sản lượng 14 ngày và lần nhập mới nhất hôm nay', () => {
  const d = buildData(ptTables);
  const s = summarize(d.items, d.log, d.cfg, TODAY);
  assert.equal(s.daily14.length, 14);
  const count = date => s.daily14.find(x => x.date === date).count;
  assert.equal(count('2026-11-20'), 1);
  assert.equal(count('2026-11-27'), 1);
  assert.equal(count('2026-11-29'), 1);
  assert.equal(count('2026-11-30'), 1);
  assert.equal(count('2026-11-18'), 0);
  assert.equal(s.latest.id, 's9');
  assert.equal(s.latest.nguoi, 'An');
  assert.equal(s.latest.ngay, '2026-11-30');
  assert.equal(s.latest.today, true);
});

test('tổng hợp DAP: phát sinh không vào % thiết kế', () => {
  const d = buildData(dapTables);
  const s = summarize(d.items, d.log, d.cfg, TODAY);
  assert.equal(s.design.length, 3);
  assert.equal(s.extra.length, 1);
  assert.equal(s.totalSteps, 6);
  assert.equal(s.doneSteps, 2);
  assert.ok(Math.abs(s.pct - 1 / 3) < 1e-9, String(s.pct));
  assert.equal(s.accepted, 1);
  assert.deepEqual(s.bbnt, ['NT-9']);
});

test('khu vực đã nghiệm thu: bước đã Xong coi như đã nghiệm thu, không còn chờ', () => {
  const d = buildData(ptTables);
  const cfg = new Map([
    [ 'khu vuc da nghiem thu', 'Phân đoạn 1; Phân đoạn 9' ],
    [ 'phan doan dang theo doi', 'Phân đoạn 2' ],
  ]);
  assert.deepEqual(acceptedAreaNames(cfg), ['Phân đoạn 1', 'Phân đoạn 9']);
  assert.equal(trackedSegment(cfg), 'Phân đoạn 2');
  const its = markAcceptedAreas(derive(d.items, d.log), cfg);
  const c65 = its.find(x => x.ma === 'C65');
  assert.deepEqual([...c65.accepted].sort(), [0, 1]);
  assert.equal(waitingAcceptance(its).length, 0);
  const s = summarize(d.items, d.log, cfg, TODAY);
  assert.equal(s.accepted, 6); // C64 bước 0, C65 hai bước, H1 hai bước, C99 phát sinh một bước
});

test('lần nhập: gom theo ID, lấy mới nhất, đánh dấu hôm nay', () => {
  const d = buildData(ptTables);
  const groups = submissions(d.log, TODAY);
  assert.equal(groups.length, 8);
  const latest = groups.find(g => g.id === 's9');
  assert.equal(latest.rows.length, 1);
  assert.equal(latest.today, true);
});

test('PTSC cũ 7 cột: ID trong Ghi chú, Trạng thái Hủy bị bỏ qua', () => {
  const old = {
    cfg: ptTables.cfg, ct: ptTables.ct, dm: ptTables.dm,
    nk: {
      headers: ['Ngày', 'Mã cấu kiện', 'Công tác', 'Trạng thái', 'Số BBNT', 'Người nhập', 'Ghi chú'],
      rows: [
        ['2026-11-20', 'C64', 'Đục hà, mài vệ sinh', 'Xong', '', 'An', '#nhap:legacy1'],
        ['2026-11-21', 'C65', 'Đục hà, mài vệ sinh', 'Hủy', '', 'An', ''],
        ['2026-11-22', 'C65', 'Đục hà, mài vệ sinh', 'Xong', '', 'An', '#nhap:legacy2'],
      ],
    },
  };
  const d = buildData(old);
  assert.equal(d.log.length, 2);
  assert.equal(d.allLog.length, 3);
  assert.deepEqual(d.log.map(r => r.id), ['legacy1', 'legacy2']);
  assert.equal(d.allLog[1].tt, 'Hủy');
  assert.equal(d.log.find(r => r.ma === 'C65').ngay, '2026-11-22');
});

test('tiến độ không đổi khi có dòng Hủy ở cột Hủy', () => {
  const d = buildData(ptTables);
  const clean = d.log.filter(r => r.id !== 's9');
  const its = derive(d.items, clean);
  assert.equal(its.find(x => x.ma === 'H1').level, 1);
});

test('progressState trả level/doing/done giữ tương thích parser', () => {
  const d = buildData(ptTables);
  const st = progressState(d.items, d.log);
  const c64 = st.get('c64');
  assert.equal(c64.level, 1);
  assert.deepEqual([...c64.doing], [1]);
  assert.deepEqual([...c64.done], [0]);
});

test('projects.json: nhận object có script dùng chung hoặc mảng cũ', () => {
  const a = normalizeProjects({ script: 'https://x', projects: [{ slug: 'a', sheet: 's1' }] });
  assert.equal(a.script, 'https://x');
  assert.equal(a.projects.length, 1);
  const b = normalizeProjects([{ slug: 'b', sheet: 's2' }]);
  assert.equal(b.script, '');
  assert.equal(b.projects[0].slug, 'b');
});

test('chọn công trình theo p hoặc sheet; thiếu/sai p thì không có', () => {
  const projects = [{ slug: 'ptsc', ten: 'PTSC', sheet: 's1' }, { slug: 'dap', ten: 'DAP', sheet: '' }];
  assert.equal(resolveProject(projects, '?p=ptsc').sheet, 's1');
  assert.equal(resolveProject(projects, '?p=missing'), null);
  assert.equal(resolveProject(projects, '?p=missing&sheet=s9').direct, true);
  assert.equal(resolveProject(projects, '?sheet=s9').sheet, 's9');
  assert.equal(pageHref('du-an.html', projects[0]), 'du-an.html?p=ptsc');
  assert.equal(pageHref('nhap.html', { slug: '', sheet: 's9', direct: true }), 'nhap.html?sheet=s9');
});

test('công trình chưa có Sheet vẫn chọn được, không báo lỗi', () => {
  const { projects } = normalizeProjects({ projects: [
    { slug: 'moi', ten: 'CSB – Công trình mới', sheet: '' },
    { slug: 'co', ten: 'Có Sheet', sheet: 'abc' },
  ] });
  const p = resolveProject(projects, '?p=moi');
  assert.ok(p);
  assert.equal(p.sheet, '');
  assert.match(p.ten, /^CSB/);
  // projects.json thật: CSB có mặt, tên đúng.
  const real = normalizeProjects(require('../projects.json')).projects;
  ['hd21', 'hd301'].forEach(slug => assert.match(resolveProject(real, '?p=' + slug).ten, /^CSB/));
});

test('URL Apps Script: project.script → projects.json script → Link Apps Script', () => {
  const cfg = { 'Link Apps Script': 'https://config' };
  assert.equal(apiUrlFor({ script: 'https://project' }, 'https://shared', cfg), 'https://project');
  assert.equal(apiUrlFor({}, 'https://shared', cfg), 'https://shared');
  assert.equal(apiUrlFor({}, '', cfg), 'https://config');
  assert.equal(apiUrlFor({}, '', {}), '');
});

test('ảnh: bỏ ảnh đã hủy, nhóm theo ngày mới nhất trước', () => {
  const photos = buildPhotos({
    headers: ['Ngày', 'Link ảnh', 'File ID', 'Người tải', 'Ghi chú', 'ID lần tải', 'Thời điểm tải', 'Hủy'],
    rows: [
      ['2026-11-29', 'https://a', 'f1', 'An', '', 'p1', '2026-11-29 08:00:00', ''],
      ['2026-11-30', 'https://b', 'f2', 'Bình', 'mặt bằng', 'p2', '2026-11-30 09:00:00', ''],
      ['2026-11-30', 'https://c', 'f3', 'An', '', 'p3', '2026-11-30 10:00:00', ''],
      ['2026-11-28', 'https://d', 'f4', 'An', '', 'p4', '2026-11-28 07:00:00', 'Đã hủy'],
      ['2026-11-30', 'https://e', 'f5', 'An', '', 'p5', '2026-11-30 08:00:00', 'Không'],
    ],
  });
  assert.equal(photos.length, 4);
  const groups = groupPhotos(photos);
  assert.deepEqual(groups.map(g => g.ngay), ['2026-11-30', '2026-11-29']);
  assert.deepEqual(groups[0].photos.map(p => p.id), ['p3', 'p2', 'p5']);
  assert.equal(photosToday(photos, '2026-11-30'), 3);
  assert.equal(photosToday(photos, '2026-11-27'), 0);
});

test('ảnh: thiếu tab hoặc bảng rỗng trả về rỗng', () => {
  assert.deepEqual(buildPhotos(null), []);
  assert.deepEqual(buildPhotos({ headers: ['Ngày'], rows: [] }), []);
});

test('dòng CHUYEN- vẫn tính tiến độ nhưng không vào sản lượng ngày và tốc độ 7 ngày', () => {
  const tables = {
    cfg: {
      headers: ['Khóa', 'Giá trị'],
      rows: [['Ngày khởi công', '2026-11-01'], ['Hạn hoàn thành', '2026-12-31']],
    },
    ct: {
      headers: ['Nhóm', 'Thứ tự', 'Công tác'],
      rows: [['Cọc I', 1, 'Đục'], ['Cọc I', 2, 'Quét keo']],
    },
    dm: {
      headers: ['Mã', 'Loại', 'Nhóm', 'Khu vực', 'Nguồn'],
      rows: [
        ['P1', 'Cọc', 'Cọc I', 'Phân đoạn 1', 'Thiết kế'],
        ['P2', 'Cọc', 'Cọc I', 'Phân đoạn 1', 'Thiết kế'],
      ],
    },
    nk: {
      headers: ['Ngày', 'Mã cấu kiện', 'Công tác', 'Trạng thái', 'ID lần nhập'],
      rows: [
        ['2026-11-25', 'P1', 'Đục', 'Xong', 'CHUYEN-PD1'],
        ['2026-11-26', 'P2', 'Đục', 'Xong', 'real-1'],
      ],
    },
  };
  const d = buildData(tables);
  const s = summarize(d.items, d.log, d.cfg, '2026-11-30');
  assert.equal(s.doneSteps, 2);
  assert.equal(s.daily14.find(x => x.date === '2026-11-25').count, 0);
  assert.equal(s.daily14.find(x => x.date === '2026-11-26').count, 1);
  assert.ok(Math.abs(s.speed7 - 1 / 7) < 1e-9);
  const pace = groupPace(derive(d.items, d.log), '2026-11-30', '2026-12-31');
  assert.ok(Math.abs(pace[0].pace.actual - 1 / 7) < 1e-9);
});

test('tổng hợp theo khu vực: Phân đoạn 1, Cầu chính, Bunke xếp trước', () => {
  const d = buildData(dapTables);
  const areas = areaSummary(derive(d.items, d.log));
  assert.deepEqual(areas.map(x => x.label), ['Cầu chính']);
  assert.equal(areas[0].count, 3);
  assert.ok(Math.abs(areas[0].pct - 1 / 3) < 1e-9);
  const custom = areaSummary(derive([
    { ma: 'A1', loai: 'Cọc', khu: '2', khuLabel: 'Cầu chính', steps: ['a', 'b'], nguon: 'Thiết kế' },
    { ma: 'B1', loai: 'Cọc', khu: '3', khuLabel: 'Bunke', steps: ['a', 'b'], nguon: 'Thiết kế' },
    { ma: 'C1', loai: 'Cọc', khu: '1', khuLabel: 'Phân đoạn 1', steps: ['a', 'b'], nguon: 'Thiết kế' },
  ], [
    { ngay: '2026-11-20', ma: 'A1', ten: 'a', tt: 'Xong' },
    { ngay: '2026-11-20', ma: 'B1', ten: 'a', tt: 'Xong' },
    { ngay: '2026-11-20', ma: 'B1', ten: 'b', tt: 'Xong' },
    { ngay: '2026-11-20', ma: 'C1', ten: 'a', tt: 'Xong' },
    { ngay: '2026-11-20', ma: 'C1', ten: 'b', tt: 'Xong' },
  ]));
  assert.deepEqual(custom.map(x => x.label), ['Phân đoạn 1', 'Cầu chính', 'Bunke']);
  assert.deepEqual(custom.map(x => x.count), [1, 1, 1]);
  assert.ok(Math.abs(custom[0].pct - 1) < 1e-9);
  assert.ok(Math.abs(custom[2].pct - 1) < 1e-9);
});

test('tìm mã ở sơ đồ: lọc ngay, không dấu, theo Loại/Nhóm/Khu vực', () => {
  const list = [
    { ma: 'CC23', loai: 'Cọc', nhom: 'Cọc I', khu: 'Cầu chính', khuLabel: 'Cầu chính', vt: 'A-1' },
    { ma: 'BD1', loai: 'Dầm', nhom: 'Dầm II', khu: 'Cầu dẫn', khuLabel: 'Cầu dẫn', vt: 'A-B-1' },
    { ma: 'DDD16', loai: 'Cọc', nhom: 'Cọc II', khu: 'Cầu dẫn', khuLabel: 'Cầu dẫn', vt: 'B-2' },
  ];
  assert.deepEqual(filterCatalog(list, 'cc23').map(x => x.ma), ['CC23']);
  assert.deepEqual(filterCatalog(list, 'b-2').map(x => x.ma), ['DDD16']);
  assert.deepEqual(filterCatalog(list, '', { loai: 'Dầm' }).map(x => x.ma), ['BD1']);
  assert.deepEqual(filterCatalog(list, '', { nhom: 'Cọc II' }).map(x => x.ma), ['DDD16']);
  assert.deepEqual(filterCatalog(list, '', { khu: 'cau dan' }).map(x => x.ma), ['BD1', 'DDD16']);
  assert.deepEqual(filterCatalog(list, '', { loai: 'Cọc', khu: 'Cầu dẫn' }).map(x => x.ma), ['DDD16']);
  assert.deepEqual(filterCatalog(list, 'khong-co'), []);
});

test('khu vực: PĐ1 hoàn thành, PĐ2, PĐ3, Bunke; % chung trên toàn cầu chính', () => {
  const its = [
    { ma: 'A', loai: 'Cọc', khu: '1', khuLabel: 'Phân đoạn 1', steps: ['a'], nguon: 'Thiết kế', level: 1, pct: 1 },
    { ma: 'B', loai: 'Cọc', khu: 'Cầu chính', khuLabel: 'Cầu chính', steps: ['a'], nguon: 'Thiết kế', level: 0, pct: 0 },
    { ma: 'C', loai: 'Cọc', khu: 'Phân đoạn 3', khuLabel: 'Phân đoạn 3', steps: ['a'], nguon: 'Thiết kế', level: 0, pct: 0 },
    { ma: 'D', loai: 'Cọc', khu: 'Bunke', khuLabel: 'Bunke', steps: ['a'], nguon: 'Thiết kế', level: 1, pct: 1 },
  ];
  const areas = areaSummary(its);
  assert.deepEqual(areas.map(a => a.label), ['Phân đoạn 1', 'Cầu chính', 'Phân đoạn 3', 'Bunke']);
  assert.deepEqual(areas.map(a => a.title), ['Phân đoạn 1', 'Phân đoạn 2 (Cầu chính)', 'Phân đoạn 3', 'Bunke']);
  assert.equal(areas[0].complete, true);
  assert.equal(areas[2].complete, false);
  const s = summarize(its, [
    { ma: 'A', ten: 'a', tt: 'Xong' },
    { ma: 'D', ten: 'a', tt: 'Xong' },
  ], {}, '2026-11-30');
  assert.ok(Math.abs(s.pct - 0.5) < 1e-9, String(s.pct));
});

test('tooltip mặt bằng: bước xong có ngày, bước đang làm, còn lại và nghiệm thu', () => {
  const [item] = derive([{
    ma: 'A157', loai: 'Cọc', nhom: 'Nhóm II', vt: 'A-15',
    steps: ['Đục BT, tẩy gỉ, vệ sinh', 'Lăn keo epoxy, xoa cát', 'Đổ vữa', 'Dán sợi carbon'],
  }], [
    { ma: 'A157', ten: 'Đục BT, tẩy gỉ, vệ sinh', tt: 'Xong', ngay: '2026-11-12' },
    { ma: 'A157', ten: 'Lăn keo epoxy, xoa cát', tt: 'Xong', ngay: '2026-11-14' },
    { ma: 'A157', ten: 'Đổ vữa', tt: 'Đang làm', ngay: '2026-11-20' },
    { ma: 'A157', ten: 'Đục BT, tẩy gỉ, vệ sinh', tt: 'Nghiệm thu', bbnt: 'BBNT-12' },
  ]);
  assert.equal(sitePlanTooltip(item), [
    'A157 · Cọc Nhóm II · trục A-15',
    '✓ Đục BT, tẩy gỉ, vệ sinh    12/11',
    '✓ Lăn keo epoxy, xoa cát    14/11',
    '◐ Đổ vữa: đang làm (từ 20/11)',
    '○ còn 1 bước: Dán sợi carbon',
    'Nghiệm thu: BBNT số BBNT-12',
  ].join('\n'));
});

test('tooltip mặt bằng: không ngày, không bước đang làm, chưa nghiệm thu', () => {
  const item = { ma: 'C1', loai: 'Cọc', nhom: '', vt: '', steps: ['Đào bùn'],
    st: [{ ten: 'Đào bùn', done: false }], accepted: new Set(), bbnt: new Set() };
  assert.equal(sitePlanTooltip(item), 'C1 · Cọc\n○ còn 1 bước: Đào bùn\nNghiệm thu: chưa nghiệm thu');
});

test('tooltip mặt bằng: bỏ tên loại lặp, ghi vị trí dầm và rút gọn bước còn lại', () => {
  const item = { ma: 'E153', loai: 'Dầm', nhom: 'Dầm', vt: 'A-B-153',
    st: ['Đục', 'Lắp ván khuôn', 'Đổ vữa', 'Sơn'].map(ten => ({ ten, done: false })),
    accepted: new Set(), bbnt: new Set() };
  assert.equal(sitePlanTooltip(item), 'E153 · Dầm · vị trí A-B-153\n○ còn 4 bước: Đục + 3 bước nữa\nNghiệm thu: chưa nghiệm thu');
});

console.log(`\n${passed} test xong.`);
