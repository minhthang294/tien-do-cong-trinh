// Test Apps Script độc lập bằng SpreadsheetApp giả. Chạy: node test/apps-script.test.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { buildData } = require('../common.js');

const CODE = fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Code.gs'), 'utf8');

function makeSheet(name, headers = [], rows = []) {
  const data = headers.length ? [headers.slice()] : [];
  rows.forEach(r => data.push(r.slice()));
  const sheet = {
    name, data,
    getLastRow() {
      let last = 0;
      data.forEach((r, i) => { if (r.some(v => String(v == null ? '' : v).trim() !== '')) last = i + 1; });
      return last;
    },
    getLastColumn() {
      let last = 0;
      data.forEach(r => r.forEach((v, i) => { if (String(v == null ? '' : v).trim() !== '') last = Math.max(last, i + 1); }));
      return last;
    },
    getMaxColumns() { return Math.max(26, ...data.map(r => r.length)); },
    getMaxRows() { return Math.max(1000, data.length); },
    getRange(row, col, nr = 1, nc = 1) { return makeRange(sheet, row, col, nr, nc); },
    appendRow(values) { data.push(values.slice()); },
    setFrozenRows() {},
  };
  return sheet;
}

function makeRange(sheet, row, col, nr, nc) {
  return {
    getValues() {
      const out = [];
      for (let r = 0; r < nr; r++) {
        const line = [];
        for (let c = 0; c < nc; c++) line.push((sheet.data[row - 1 + r] || [])[col - 1 + c] ?? '');
        out.push(line);
      }
      return out;
    },
    setValues(values) {
      values.forEach((line, r) => {
        const ri = row - 1 + r;
        while (sheet.data.length <= ri) sheet.data.push([]);
        line.forEach((v, c) => {
          const ci = col - 1 + c;
          while (sheet.data[ri].length <= ci) sheet.data[ri].push('');
          sheet.data[ri][ci] = v;
        });
      });
      return this;
    },
    setValue(v) { return this.setValues([[v]]); },
    getValue() { return this.getValues()[0][0]; },
    setFontWeight() { return this; },
    setBackground() { return this; },
    merge() { return this; },
    breakApart() { return this; },
    clear() { return this; },
  };
}

function makeBook(id, sheets) {
  const map = new Map(sheets.map(s => [s.name, s]));
  return {
    id,
    getName() { return id; },
    getSheetByName(name) { return map.get(name) || null; },
    insertSheet(name) { const s = makeSheet(name); map.set(name, s); return s; },
    getSheets() { return [...map.values()]; },
  };
}

function load(book) {
  const ctx = {
    SpreadsheetApp: {
      openById(id) {
        if (String(id) !== book.id) throw new Error('Không mở được Sheet ' + id);
        return book;
      },
      getActive() { return book; },
    },
    LockService: { getScriptLock() { return { waitLock() {}, releaseLock() {} }; } },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput(text) {
        return { text, setMimeType() { return this; }, getContent() { return this.text; } };
      },
    },
    Session: { getScriptTimeZone() { return 'Asia/Ho_Chi_Minh'; } },
    Utilities: { formatDate(d) { return new Date(d).toISOString().slice(0, 19).replace('T', ' '); } },
    console,
  };
  vm.createContext(ctx);
  vm.runInContext(CODE + '\n;globalThis.__api = { doPost, doGet, setupSheet, setupStructure };', ctx);
  return {
    ctx,
    ...ctx.__api,
    post(req) {
      return JSON.parse(ctx.__api.doPost({ postData: { contents: JSON.stringify(req) } }).getContent());
    },
  };
}

function headerIndex(sheet, name) {
  return sheet.data[0].findIndex(h => String(h).trim() === name);
}
function cfgValue(sheet, key) {
  const r = sheet.data.find(row => String(row[0]).trim() === key);
  return r ? r[1] : undefined;
}
function setCfgValue(sheet, key, value) {
  const i = sheet.data.findIndex(row => String(row[0]).trim() === key);
  if (i < 0) sheet.data.push([key, value]); else sheet.data[i][1] = value;
}

function baseBook() {
  const cfg = makeSheet('Cấu hình', ['Khóa', 'Giá trị'], [
    ['Tên công trình', 'PTSC Đình Vũ'],
    ['Mô tả', 'Sửa chữa'],
    ['Ngày khởi công', '2026-01-01'],
    ['Hạn hoàn thành', '2026-12-31'],
  ]);
  const ct = makeSheet('Công tác', ['Nhóm', 'Thứ tự', 'Công tác'], [
    ['Cọc I.1', 1, 'Đục hà, mài vệ sinh'],
    ['Cọc I.1', 2, 'Quét keo, phun cát'],
  ]);
  const dm = makeSheet('Danh mục', ['Mã', 'Loại', 'Nhóm', 'Phân đoạn', 'Mũi', 'Vị trí', 'Ghi chú'], [
    ['C64', 'Cọc', 'Cọc I.1', '1', '1', 'A-33', ''],
  ]);
  const nk = makeSheet('Nhật ký', ['Ngày', 'Mã cấu kiện', 'Công tác', 'Trạng thái', 'Số BBNT', 'Người nhập', 'Ghi chú'], [
    ['2026-11-01', 'C64', 'Đục hà, mài vệ sinh', 'Xong', '', 'An', 'dòng cũ'],
  ]);
  return { book: makeBook('sheet-ptsc', [cfg, ct, dm, nk]), cfg, ct, dm, nk };
}

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok  ' + name); }
  catch (e) { console.error('FAIL ' + name + '\n     ' + e.message); process.exitCode = 1; }
}

test('setupSheet thêm 3 cột Nhật ký bên phải, không xóa dữ liệu', () => {
  const { book, cfg, nk } = baseBook();
  const api = load(book);
  api.setupSheet('sheet-ptsc');
  assert.deepEqual(nk.data[0].slice(0, 7), ['Ngày', 'Mã cấu kiện', 'Công tác', 'Trạng thái', 'Số BBNT', 'Người nhập', 'Ghi chú']);
  assert.equal(headerIndex(nk, 'ID lần nhập'), 7);
  assert.equal(headerIndex(nk, 'Thời điểm nhập'), 8);
  assert.equal(headerIndex(nk, 'Hủy'), 9);
  assert.equal(nk.data.length, 2);
  assert.equal(nk.data[1][6], 'dòng cũ');
  assert.equal(cfgValue(cfg, 'Cho phép form ghi'), 'Không');
  assert.equal(cfgValue(cfg, 'Tên công trình'), 'PTSC Đình Vũ');
});

test('chưa bật Cho phép form ghi thì không ghi', () => {
  const { book, nk } = baseBook();
  const api = load(book);
  api.setupSheet('sheet-ptsc');
  const before = nk.data.length;
  const res = api.post({
    action: 'add', sheet: 'sheet-ptsc', id: 'r1', nguoi: 'An',
    rows: [{ ngay: '2026-11-30', ma: 'C64', ten: 'Quét keo, phun cát', tt: 'Xong', bbnt: '' }],
    newItems: [],
  });
  assert.equal(res.ok, false);
  assert.ok(/Cho phép form ghi/.test(res.error), res.error);
  assert.equal(nk.data.length, before);
});

test('bật Cho phép form ghi = Có thì ghi đúng cột theo tên', () => {
  const { book, cfg, nk } = baseBook();
  const api = load(book);
  api.setupSheet('sheet-ptsc');
  setCfgValue(cfg, 'Cho phép form ghi', 'Có');
  const res = api.post({
    action: 'add', sheet: 'sheet-ptsc', id: 'r1', nguoi: 'An',
    rows: [{ ngay: '2026-11-30', ma: 'C64', ten: 'Quét keo, phun cát', tt: 'Xong', bbnt: '' }],
    newItems: [],
  });
  assert.equal(res.ok, true, res.error);
  const row = nk.data[nk.data.length - 1];
  assert.equal(row[headerIndex(nk, 'Ngày')], '2026-11-30');
  assert.equal(row[headerIndex(nk, 'Mã cấu kiện')], 'C64');
  assert.equal(row[headerIndex(nk, 'Công tác')], 'Quét keo, phun cát');
  assert.equal(row[headerIndex(nk, 'Trạng thái')], 'Xong');
  assert.equal(row[headerIndex(nk, 'Người nhập')], 'An');
  assert.equal(row[headerIndex(nk, 'ID lần nhập')], 'r1');
  assert.ok(row[headerIndex(nk, 'Thời điểm nhập')]);
  assert.equal(row[headerIndex(nk, 'Hủy')], '');
});

test('gửi trùng ID lần nhập không ghi thêm', () => {
  const { book, cfg, nk } = baseBook();
  const api = load(book);
  api.setupSheet('sheet-ptsc');
  setCfgValue(cfg, 'Cho phép form ghi', 'Có');
  const req = {
    action: 'add', sheet: 'sheet-ptsc', id: 'r1', nguoi: 'An',
    rows: [{ ngay: '2026-11-30', ma: 'C64', ten: 'Quét keo, phun cát', tt: 'Xong', bbnt: '' }],
    newItems: [],
  };
  assert.equal(api.post(req).ok, true);
  const before = nk.data.length;
  const res = api.post(req);
  assert.equal(res.ok, true);
  assert.equal(res.dup, true);
  assert.equal(nk.data.length, before);
});

test('hủy điền Đã hủy vào cột Hủy', () => {
  const { book, cfg, nk } = baseBook();
  const api = load(book);
  api.setupSheet('sheet-ptsc');
  setCfgValue(cfg, 'Cho phép form ghi', 'Có');
  api.post({
    action: 'add', sheet: 'sheet-ptsc', id: 'r1', nguoi: 'An',
    rows: [{ ngay: '2026-11-30', ma: 'C64', ten: 'Quét keo, phun cát', tt: 'Xong', bbnt: '' }],
    newItems: [],
  });
  const res = api.post({ action: 'undo', sheet: 'sheet-ptsc', id: 'r1' });
  assert.equal(res.ok, true, res.error);
  const row = nk.data[nk.data.length - 1];
  assert.equal(row[headerIndex(nk, 'Hủy')], 'Đã hủy');
});

test('nhận Trạng thái Nghiệm thu và ghi Số BBNT', () => {
  const { book, cfg, nk } = baseBook();
  const api = load(book);
  api.setupSheet('sheet-ptsc');
  setCfgValue(cfg, 'Cho phép form ghi', 'Có');
  const res = api.post({
    action: 'add', sheet: 'sheet-ptsc', id: 'r2', nguoi: 'An',
    rows: [{ ngay: '2026-11-30', ma: 'C64', ten: 'Đục hà, mài vệ sinh', tt: 'Nghiệm thu', bbnt: 'NT-31' }],
    newItems: [],
  });
  assert.equal(res.ok, true, res.error);
  const row = nk.data[nk.data.length - 1];
  assert.equal(row[headerIndex(nk, 'Trạng thái')], 'Nghiệm thu');
  assert.equal(row[headerIndex(nk, 'Số BBNT')], 'NT-31');
});

test('xác nhận mã phát sinh thì thêm dòng vào Danh mục', () => {
  const { book, cfg, dm, nk } = baseBook();
  const api = load(book);
  api.setupSheet('sheet-ptsc');
  setCfgValue(cfg, 'Cho phép form ghi', 'Có');
  const res = api.post({
    action: 'add', sheet: 'sheet-ptsc', id: 'r3', nguoi: 'An',
    rows: [{ ngay: '2026-11-30', ma: 'C999', ten: 'Đục hà, mài vệ sinh', tt: 'Xong', bbnt: '' }],
    newItems: [{ ma: 'C999', loai: 'Cọc', nhom: 'Cọc I.1', pd: '1', mui: '1', vt: 'A-99' }],
  });
  assert.equal(res.ok, true, res.error);
  const row = dm.data[dm.data.length - 1];
  assert.equal(row[headerIndex(dm, 'Mã')], 'C999');
  assert.equal(row[headerIndex(dm, 'Nhóm')], 'Cọc I.1');
  assert.equal(nk.data[nk.data.length - 1][headerIndex(nk, 'Mã cấu kiện')], 'C999');
});

test('Sheet kiểu DAP có thứ tự cột khác vẫn ghi đúng theo tên', () => {
  const cfg = makeSheet('Cấu hình', ['Khóa', 'Giá trị'], [['Cho phép form ghi', 'Có']]);
  const ct = makeSheet('Công tác', ['Nhóm', 'Thứ tự', 'Công tác'], [['Cọc I', 1, 'Đục BT, tẩy gỉ, vệ sinh']]);
  const dm = makeSheet('Danh mục', ['Mã', 'Loại', 'Nhóm', 't (cm)', 'Khu vực', 'Nguồn', 'Ghi chú'], [['I49', 'Cọc', 'Cọc I', '80', 'Cầu chính', 'Thiết kế', '']]);
  const nk = makeSheet('Nhật ký', ['ID lần nhập', 'Thời điểm nhập', 'Ngày', 'Mã', 'Loại', 'Mã CT', 'Công tác', 'Trạng thái', 'Số BBNT', 'Người nhập', 'Ghi chú', 'Hủy'], []);
  const book = makeBook('sheet-dap', [cfg, ct, dm, nk]);
  const api = load(book);
  api.setupSheet('sheet-dap');
  const res = api.post({
    action: 'add', sheet: 'sheet-dap', id: 'd1', nguoi: 'An',
    rows: [{ ngay: '2026-11-30', ma: 'I49', ten: 'Đục BT, tẩy gỉ, vệ sinh', tt: 'Đang làm', bbnt: '' }],
    newItems: [],
  });
  assert.equal(res.ok, true, res.error);
  const row = nk.data[nk.data.length - 1];
  assert.equal(row[headerIndex(nk, 'ID lần nhập')], 'd1');
  assert.equal(row[headerIndex(nk, 'Ngày')], '2026-11-30');
  assert.equal(row[headerIndex(nk, 'Mã')], 'I49');
  assert.equal(row[headerIndex(nk, 'Công tác')], 'Đục BT, tẩy gỉ, vệ sinh');
  assert.equal(row[headerIndex(nk, 'Trạng thái')], 'Đang làm');
});

test('dữ liệu sau khi ghi đọc lại được bằng buildData', () => {
  const { book, cfg, ct, dm, nk } = baseBook();
  const api = load(book);
  api.setupSheet('sheet-ptsc');
  setCfgValue(cfg, 'Cho phép form ghi', 'Có');
  api.post({
    action: 'add', sheet: 'sheet-ptsc', id: 'r4', nguoi: 'An',
    rows: [{ ngay: '2026-11-30', ma: 'C64', ten: 'Quét keo, phun cát', tt: 'Nghiệm thu', bbnt: 'NT-7' }],
    newItems: [],
  });
  const d = buildData({
    cfg: { headers: cfg.data[0], rows: cfg.data.slice(1) },
    ct: { headers: ct.data[0], rows: ct.data.slice(1) },
    dm: { headers: dm.data[0], rows: dm.data.slice(1) },
    nk: { headers: nk.data[0], rows: nk.data.slice(1) },
  });
  const item = d.items.find(x => x.ma === 'C64');
  assert.equal(item.steps.length, 2);
  assert.equal(item.vt, 'A-33');
  assert.equal(d.log.length, 2);
  const accepted = d.log.find(r => r.tt === 'Nghiệm thu');
  assert.equal(accepted.bbnt, 'NT-7');
  assert.equal(accepted.id, 'r4');
});

test('thiếu sheet trong request → lỗi', () => {
  const { book } = baseBook();
  const api = load(book);
  const res = api.post({ action: 'add', id: 'x', rows: [], newItems: [] });
  assert.equal(res.ok, false);
  assert.ok(/sheet/i.test(res.error), res.error);
});

console.log(`\n${passed} test xong.`);
