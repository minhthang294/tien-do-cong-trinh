// Test Apps Script độc lập bằng SpreadsheetApp giả. Chạy: node test/apps-script.test.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { buildData, valueProgress, quantityMap } = require('../common.js');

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

function load(book, extraBooks = {}) {
  const books = new Map([[book.id, book], ...Object.entries(extraBooks).map(([id, b]) => [id, b])]);
  const props = new Map();
  const cache = new Map();
  const driveFiles = [];
  const topFolders = new Map();
  function makeFolder(name, path) {
    const children = new Map();
    const files = [];
    const folder = {
      name, path, files, children,
      getFoldersByName(n) {
        const list = [...children.values()].filter(x => x.name === n);
        let i = 0;
        return { hasNext() { return i < list.length; }, next() { return list[i++]; } };
      },
      createFolder(n) {
        const f = makeFolder(n, path + '/' + n);
        children.set(n, f);
        return f;
      },
      createFile(blob) {
        const file = {
          id: 'file-' + (driveFiles.length + 1), name: blob.name, mime: blob.mime, bytes: blob.data, folder, sharing: null,
          getUrl() { return 'https://drive.google.com/file/d/' + this.id + '/view'; },
          getId() { return this.id; },
          setSharing(access, permission) { this.sharing = { access, permission }; return this; },
        };
        files.push(file);
        driveFiles.push(file);
        return file;
      },
    };
    return folder;
  }
  const driveApp = {
    getFoldersByName(n) {
      const list = [...topFolders.values()].filter(x => x.name === n);
      let i = 0;
      return { hasNext() { return i < list.length; }, next() { return list[i++]; } };
    },
    createFolder(n) {
      const f = makeFolder(n, n);
      topFolders.set(n, f);
      return f;
    },
    Access: { ANYONE_WITH_LINK: 'anyone' },
    Permission: { VIEW: 'view' },
  };
  const ctx = {
    SpreadsheetApp: {
      openById(id) {
        const b = books.get(String(id));
        if (!b) throw new Error('Không mở được Sheet ' + id);
        return b;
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
    Utilities: {
      formatDate(d) { return new Date(d).toISOString().slice(0, 19).replace('T', ' '); },
      base64Decode(s) { return Array.from(Buffer.from(String(s), 'base64')); },
      newBlob(data, mime, name) { return { data, mime, name }; },
      computeDigest(alg, text) {
        return Array.from(crypto.createHash('sha256').update(String(text)).digest());
      },
      DigestAlgorithm: { SHA_256: 'sha256' },
    },
    PropertiesService: {
      getScriptProperties() {
        return {
          getProperty(k) { return props.get(k) || null; },
          setProperty(k, v) { props.set(k, String(v)); },
        };
      },
    },
    CacheService: {
      getScriptCache() {
        return {
          get(k) {
            const x = cache.get(k);
            if (!x) return null;
            if (x.until && x.until < Date.now()) { cache.delete(k); return null; }
            return x.value;
          },
          put(k, v, seconds) { cache.set(k, { value: String(v), until: Date.now() + (seconds || 0) * 1000 }); },
          remove(k) { cache.delete(k); },
        };
      },
    },
    DriveApp: driveApp,
    Buffer,
    console,
  };
  vm.createContext(ctx);
  vm.runInContext(CODE + '\n;globalThis.__api = { doPost, doGet, setupSheet, setupStructure, setupChiPhi, ganSheetChiPhi };', ctx);
  return {
    ctx,
    ...ctx.__api,
    drive: { files: driveFiles, topFolders },
    props,
    cache,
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

const b64 = s => Buffer.from(s).toString('base64');
const photoReq = (id = 'p1') => ({
  action: 'photo', sheet: 'sheet-ptsc', id, ngay: '2026-11-30', nguoi: 'An', ghichu: 'mặt bằng',
  ten: 'anh 1.jpg', mime: 'image/jpeg', data: 'data:image/jpeg;base64,' + b64('hello'),
});

test('setupSheet tạo tab Ảnh đúng cột', () => {
  const { book } = baseBook();
  const api = load(book);
  api.setupSheet('sheet-ptsc');
  const sh = book.getSheetByName('Ảnh');
  assert.ok(sh);
  assert.deepEqual(sh.data[0], ['Ngày', 'Link ảnh', 'File ID', 'Người tải', 'Ghi chú', 'ID lần tải', 'Thời điểm tải', 'Hủy']);
});

test('photo lưu Drive đúng thư mục, quyền xem và ghi tab Ảnh', () => {
  const { book, cfg } = baseBook();
  const api = load(book);
  api.setupSheet('sheet-ptsc');
  setCfgValue(cfg, 'Cho phép form ghi', 'Có');
  const res = api.post(photoReq());
  assert.equal(res.ok, true, res.error);
  assert.equal(api.drive.files.length, 1);
  const file = api.drive.files[0];
  assert.equal(file.name, 'anh 1.jpg');
  assert.equal(file.mime, 'image/jpeg');
  assert.equal(file.folder.path, 'Ảnh tiến độ/PTSC Đình Vũ/2026-11-30');
  assert.deepEqual(file.sharing, { access: 'anyone', permission: 'view' });

  const sh = book.getSheetByName('Ảnh');
  assert.equal(sh.data.length, 2);
  const row = sh.data[1];
  assert.equal(row[headerIndex(sh, 'Ngày')], '2026-11-30');
  assert.equal(row[headerIndex(sh, 'Link ảnh')], file.getUrl());
  assert.equal(row[headerIndex(sh, 'File ID')], file.id);
  assert.equal(row[headerIndex(sh, 'Người tải')], 'An');
  assert.equal(row[headerIndex(sh, 'Ghi chú')], 'mặt bằng');
  assert.equal(row[headerIndex(sh, 'ID lần tải')], 'p1');
  assert.ok(row[headerIndex(sh, 'Thời điểm tải')]);
  assert.equal(row[headerIndex(sh, 'Hủy')], '');
});

test('photo trùng ID lần tải không tạo thêm file hay dòng', () => {
  const { book, cfg } = baseBook();
  const api = load(book);
  api.setupSheet('sheet-ptsc');
  setCfgValue(cfg, 'Cho phép form ghi', 'Có');
  assert.equal(api.post(photoReq()).ok, true);
  const res = api.post(photoReq());
  assert.equal(res.ok, true, res.error);
  assert.equal(res.dup, true);
  assert.equal(api.drive.files.length, 1);
  assert.equal(book.getSheetByName('Ảnh').data.length, 2);
});

test('photo sai loại file bị từ chối', () => {
  const { book, cfg } = baseBook();
  const api = load(book);
  api.setupSheet('sheet-ptsc');
  setCfgValue(cfg, 'Cho phép form ghi', 'Có');
  const req = photoReq();
  req.mime = 'text/plain';
  req.data = b64('hello');
  const res = api.post(req);
  assert.equal(res.ok, false);
  assert.ok(/JPEG, PNG hoặc WebP/.test(res.error), res.error);
  assert.equal(api.drive.files.length, 0);
  assert.equal(book.getSheetByName('Ảnh').data.length, 1);
});

test('photo quá 10 MB bị từ chối', () => {
  const { book, cfg } = baseBook();
  const api = load(book);
  api.setupSheet('sheet-ptsc');
  setCfgValue(cfg, 'Cho phép form ghi', 'Có');
  const req = photoReq();
  req.data = 'A'.repeat(14 * 1024 * 1024);
  const res = api.post(req);
  assert.equal(res.ok, false);
  assert.ok(/10 MB/.test(res.error), res.error);
  assert.equal(api.drive.files.length, 0);
});

test('photo khi Sheet chưa bật quyền ghi thì không tạo file', () => {
  const { book } = baseBook();
  const api = load(book);
  api.setupSheet('sheet-ptsc');
  const res = api.post(photoReq());
  assert.equal(res.ok, false);
  assert.ok(/Cho phép form ghi/.test(res.error), res.error);
  assert.equal(api.drive.files.length, 0);
});

test('hủy ảnh điền Đã hủy, không xóa file Drive', () => {
  const { book, cfg } = baseBook();
  const api = load(book);
  api.setupSheet('sheet-ptsc');
  setCfgValue(cfg, 'Cho phép form ghi', 'Có');
  assert.equal(api.post(photoReq()).ok, true);
  const res = api.post({ action: 'undo', sheet: 'sheet-ptsc', id: 'p1' });
  assert.equal(res.ok, true, res.error);
  const sh = book.getSheetByName('Ảnh');
  assert.equal(sh.data[1][headerIndex(sh, 'Hủy')], 'Đã hủy');
  assert.equal(api.drive.files.length, 1);
});

test('photo-undo cũng hủy được ảnh', () => {
  const { book, cfg } = baseBook();
  const api = load(book);
  api.setupSheet('sheet-ptsc');
  setCfgValue(cfg, 'Cho phép form ghi', 'Có');
  assert.equal(api.post(photoReq('p2')).ok, true);
  const res = api.post({ action: 'photo-undo', sheet: 'sheet-ptsc', id: 'p2' });
  assert.equal(res.ok, true, res.error);
  const sh = book.getSheetByName('Ảnh');
  assert.equal(sh.data[1][headerIndex(sh, 'Hủy')], 'Đã hủy');
});

test('setupSheet tạo tab Báo cáo ngày, Kế hoạch, Hạng mục thủ công', () => {
  const { book } = baseBook();
  const api = load(book);
  api.setupSheet('sheet-ptsc');
  const report = book.getSheetByName('Báo cáo ngày');
  assert.ok(report);
  assert.deepEqual(report.data[0], ['Ngày', 'CHT', 'Kỹ thuật', 'Lái xe', 'Bảo vệ', 'Công nhân', 'Việc khác', 'Dự kiến', 'Người nhập', 'ID lần nhập', 'Thời điểm nhập', 'Hủy']);
  assert.deepEqual(book.getSheetByName('Kế hoạch').data[0], ['Ngày', '% kế hoạch lũy kế']);
  assert.deepEqual(book.getSheetByName('Hạng mục thủ công').data[0], ['Hạng mục', '% đã làm', 'Ngày', 'Người nhập', 'ID lần nhập', 'Thời điểm nhập', 'Hủy']);
});

test('report ghi báo cáo ngày và hạng mục thủ công, chống trùng, hủy được', () => {
  const { book, cfg } = baseBook();
  const api = load(book);
  api.setupSheet('sheet-ptsc');
  setCfgValue(cfg, 'Cho phép form ghi', 'Có');
  const reportSheet = book.getSheetByName('Báo cáo ngày');
  reportSheet.data[0].splice(6, 0, 'Thợ hàn');
  const req = {
    action: 'report', sheet: 'sheet-ptsc', id: 'rep1', ngay: '2026-11-30', nguoi: 'An',
    cht: 'Mr. Đồng', kyThuat: 'Bình,Hán,Thắng',
    people: { 'Lái xe': 1, 'Bảo vệ': 0, 'Công nhân': 24, 'Thợ hàn': 2 },
    viecKhac: 'Hàn bổ sung cốt thép', duKien: 'Đục tẩy bê tông',
    manual: [{ hangMuc: 'Đào bùn', pct: 30 }],
  };
  const res = api.post(req);
  assert.equal(res.ok, true, res.error);
  const sh = book.getSheetByName('Báo cáo ngày');
  const row = sh.data[sh.data.length - 1];
  assert.equal(row[headerIndex(sh, 'CHT')], 'Mr. Đồng');
  assert.equal(row[headerIndex(sh, 'Kỹ thuật')], 'Bình,Hán,Thắng');
  assert.equal(row[headerIndex(sh, 'Công nhân')], 24);
  assert.equal(row[headerIndex(sh, 'Thợ hàn')], 2);
  assert.equal(row[headerIndex(sh, 'Việc khác')], 'Hàn bổ sung cốt thép');
  assert.equal(row[headerIndex(sh, 'ID lần nhập')], 'rep1');
  const manual = book.getSheetByName('Hạng mục thủ công');
  assert.equal(manual.data.length, 2);
  assert.equal(manual.data[1][headerIndex(manual, 'Hạng mục')], 'Đào bùn');
  assert.equal(manual.data[1][headerIndex(manual, '% đã làm')], 30);

  assert.equal(api.post(req).dup, true);
  assert.equal(sh.data.length, 2);
  assert.equal(manual.data.length, 2);

  assert.equal(api.post({ action: 'undo', sheet: 'sheet-ptsc', id: 'rep1' }).ok, true);
  assert.equal(sh.data[1][headerIndex(sh, 'Hủy')], 'Đã hủy');
  assert.equal(manual.data[1][headerIndex(manual, 'Hủy')], 'Đã hủy');
});

test('manualProgress ghi % hạng mục, chống trùng', () => {
  const { book, cfg } = baseBook();
  const api = load(book);
  api.setupSheet('sheet-ptsc');
  setCfgValue(cfg, 'Cho phép form ghi', 'Có');
  const req = { action: 'manualProgress', sheet: 'sheet-ptsc', id: 'm1', ngay: '2026-11-30', nguoi: 'An', rows: [{ hangMuc: 'Đào bùn', pct: 40 }] };
  assert.equal(api.post(req).ok, true);
  const sh = book.getSheetByName('Hạng mục thủ công');
  assert.equal(sh.data.length, 2);
  assert.equal(api.post(req).dup, true);
  assert.equal(sh.data.length, 2);
});

function costBook(factor = 0.9, contract = 2700) {
  const cfg = makeSheet('Cấu hình', ['Khóa', 'Giá trị'], []);
  const duToan = makeSheet('Dự toán', ['Hạng mục', 'Nhóm dự toán', 'STT', 'Công việc', 'Đơn vị', 'Khối lượng', 'Đơn giá', 'Thành tiền', 'Loại', 'Phân loại', 'Công tác', 'Cách tính'], [
    ['I. Sửa chữa cọc', 'Nhóm 1', 1, 'Đục hà', 'm3', 1, 1000, 1000, 'Cọc', '', 'Đục hà, mài vệ sinh', 'Cấu kiện'],
    ['Đào bùn', '', 2, 'Đào bùn', 'm3', 1, 2000, 2000, '', '', '', 'Thủ công'],
  ]);
  const rows = [['Hệ số trước thuế', 0.9], ['Tổng giá dự thầu', 3000]];
  if (factor != null) rows.push(['Hệ số hợp đồng', factor]);
  if (contract != null) rows.push(['Giá trị hợp đồng', contract]);
  const heSo = makeSheet('Hệ số', ['Khóa', 'Giá trị'], rows);
  const quantities = makeSheet('Khối lượng cấu kiện', ['Mã', 'STT dự toán', 'Công tác', 'Khối lượng', 'Đơn vị', 'Nguồn'], [
    ['C64', 1, 'Đục hà, mài vệ sinh', 1, 'm3', 'Thiết kế'],
  ]);
  return makeBook('cost-1', [cfg, duToan, heSo, quantities]);
}

function quantityCostBook(withStt) {
  const cfg = makeSheet('Cấu hình', ['Khóa', 'Giá trị'], []);
  const duToan = makeSheet('Dự toán', ['Hạng mục', 'Nhóm dự toán', 'STT', 'Công việc', 'Đơn vị', 'Khối lượng', 'Đơn giá', 'Thành tiền', 'Loại', 'Phân loại', 'Công tác', 'Cách tính'], [
    ['Sửa cọc', '', 1, 'Đục', 'm3', 0.3, 100, 30, 'Cọc', '', 'Đục hà, mài vệ sinh', 'Cấu kiện'],
    ['Sửa cọc', '', 2, 'Vệ sinh', 'm2', 30, 5, 150, 'Cọc', '', 'Đục hà, mài vệ sinh', 'Cấu kiện'],
  ]);
  const heSo = makeSheet('Hệ số', ['Khóa', 'Giá trị'], []);
  const headers = withStt
    ? ['Mã', 'STT dự toán', 'Công tác', 'Khối lượng', 'Đơn vị', 'Nguồn']
    : ['Mã', 'Công tác', 'Khối lượng', 'Đơn vị', 'Nguồn'];
  const rows = withStt
    ? [['C64', 1, 'Đục hà, mài vệ sinh', '0.2', 'm3', 'Thiết kế'], ['C65', 1, 'Đục hà, mài vệ sinh', 0.1, 'm3', 'Thiết kế'], ['C64', 2, 'Đục hà, mài vệ sinh', 10, 'm2', 'Thiết kế']]
    : [['C64', 'Đục hà, mài vệ sinh', '0.2', 'm3', 'Thiết kế'], ['C65', 'Đục hà, mài vệ sinh', 0.1, 'm3', 'Thiết kế'], ['C64', 'Đục hà, mài vệ sinh', 10, 'm2', 'Thiết kế'], ['C65', 'Đục hà, mài vệ sinh', 20, 'm2', 'Thiết kế']];
  return makeBook('cost-1', [cfg, duToan, heSo, makeSheet('Khối lượng cấu kiện', headers, rows)]);
}

function chungCostBook(loai = 'Cọc') {
  const cfg = makeSheet('Cấu hình', ['Khóa', 'Giá trị'], []);
  const duToan = makeSheet('Dự toán', ['Hạng mục', 'Nhóm dự toán', 'STT', 'Công việc', 'Đơn vị', 'Khối lượng', 'Đơn giá', 'Thành tiền', 'Loại', 'Phân loại', 'Công tác', 'Cách tính'], [
    ['I. Sửa chữa cọc', '', 1, 'Chi phí chung', '', 0, 0, 200, loai, '', '', ' Chung '],
  ]);
  return makeBook('cost-1', [cfg, duToan, makeSheet('Hệ số', ['Khóa', 'Giá trị'], []), makeSheet('Khối lượng cấu kiện', ['Mã', 'STT dự toán', 'Công tác', 'Khối lượng', 'Đơn vị', 'Nguồn'], [])]);
}

test('chiPhi dòng chung chưa tính khi còn bước cấu kiện chưa xong', () => {
  const { book } = baseBook();
  const api = load(book, { 'cost-1': chungCostBook() });
  api.ganSheetChiPhi('sheet-ptsc', 'cost-1');
  const res = api.post({ action: 'chiPhi', sheet: 'sheet-ptsc' });
  assert.equal(res.daLam.sauThue, 0);
  assert.deepEqual(res.dongChung, [{ hangMuc: 'I. Sửa chữa cọc', xong: false }]);
  assert.deepEqual(res.thieuKhoiLuong, []);
});

test('chiPhi dòng chung tính đủ khi mọi bước cấu kiện đã xong', () => {
  const { book, nk } = baseBook();
  nk.data.push(['2026-11-02', 'C64', 'Quét keo, phun cát', 'Xong', '', 'An', '']);
  const api = load(book, { 'cost-1': chungCostBook() });
  api.ganSheetChiPhi('sheet-ptsc', 'cost-1');
  const res = api.post({ action: 'chiPhi', sheet: 'sheet-ptsc' });
  assert.equal(res.daLam.sauThue, 200);
  assert.deepEqual(res.dongChung, [{ hangMuc: 'I. Sửa chữa cọc', xong: true }]);
});

test('chiPhi dòng chung không tính khi nhóm cấu kiện rỗng', () => {
  const { book } = baseBook();
  const api = load(book, { 'cost-1': chungCostBook('Dầm') });
  api.ganSheetChiPhi('sheet-ptsc', 'cost-1');
  const res = api.post({ action: 'chiPhi', sheet: 'sheet-ptsc' });
  assert.equal(res.daLam.sauThue, 0);
  assert.deepEqual(res.dongChung, [{ hangMuc: 'I. Sửa chữa cọc', xong: false }]);
});

test('chiPhi dòng chung không có Loại lấy cấu kiện từ các dòng cấu kiện cùng hạng mục', () => {
  const { book, nk } = baseBook();
  nk.data.push(['2026-11-02', 'C64', 'Quét keo, phun cát', 'Xong', '', 'An', '']);
  const cost = chungCostBook('');
  cost.getSheetByName('Dự toán').data.push(['I. Sửa chữa cọc', '', 2, 'Đục hà', 'm3', 1, 100, 100, 'Cọc', '', 'Đục hà, mài vệ sinh', 'Cấu kiện']);
  const api = load(book, { 'cost-1': cost });
  api.ganSheetChiPhi('sheet-ptsc', 'cost-1');
  const res = api.post({ action: 'chiPhi', sheet: 'sheet-ptsc' });
  assert.deepEqual(res.dongChung, [{ hangMuc: 'I. Sửa chữa cọc', xong: true }]);
});

test('chiPhi cấu kiện khác Phân loại được tính khi có khóa khối lượng đúng STT', () => {
  const run = withQuantity => {
    const { book, dm } = baseBook();
    dm.data[0].push('Phân loại');
    dm.data[1].push('Nhóm II');
    const cost = quantityCostBook(true);
    const budget = cost.getSheetByName('Dự toán');
    budget.data.splice(2);
    budget.data[1][9] = 'Nhóm I';
    const quantities = cost.getSheetByName('Khối lượng cấu kiện');
    quantities.data.splice(2);
    if (!withQuantity) quantities.data.splice(1);
    const api = load(book, { 'cost-1': cost });
    api.ganSheetChiPhi('sheet-ptsc', 'cost-1');
    return api.post({ action: 'chiPhi', sheet: 'sheet-ptsc' });
  };
  assert.equal(run(true).daLam.sauThue, 20);
  assert.equal(run(false).daLam.sauThue, 0);
});

test('chiPhi khóa khối lượng theo Mã + STT dự toán, báo cấu kiện thiếu', () => {
  const { book, dm } = baseBook();
  dm.data.push(['C65', 'Cọc', 'Cọc I.1', '1', '1', 'A-34', '']);
  const api = load(book, { 'cost-1': quantityCostBook(true) });
  api.ganSheetChiPhi('sheet-ptsc', 'cost-1');
  const res = api.post({ action: 'chiPhi', sheet: 'sheet-ptsc' });
  assert.ok(Math.abs(res.daLam.sauThue - 70) < 1e-9);
  assert.deepEqual(res.thieuKhoiLuong, ['C65']);
});

test('chiPhi bỏ qua cấu kiện không có công tác của dòng dự toán', () => {
  const { book, ct, dm } = baseBook();
  ct.data.push(['Cọc I.2', 1, 'Khoan kiểm tra']);
  dm.data.push(['C65', 'Cọc', 'Cọc I.2', '1', '1', 'A-34', '']);
  const cost = quantityCostBook(true);
  cost.getSheetByName('Khối lượng cấu kiện').data.push(['C65', 2, 'Đục hà, mài vệ sinh', 0.1, 'm3', 'Thiết kế']);
  const api = load(book, { 'cost-1': cost });
  api.ganSheetChiPhi('sheet-ptsc', 'cost-1');
  const res = api.post({ action: 'chiPhi', sheet: 'sheet-ptsc' });
  assert.ok(Math.abs(res.daLam.sauThue - 70) < 1e-9);
  assert.deepEqual(res.thieuKhoiLuong, []);
});

test('chiPhi vẫn đọc bảng khối lượng cũ và tách đơn vị', () => {
  const { book, dm } = baseBook();
  dm.data.push(['C65', 'Cọc', 'Cọc I.1', '1', '1', 'A-34', '']);
  const api = load(book, { 'cost-1': quantityCostBook(false) });
  api.ganSheetChiPhi('sheet-ptsc', 'cost-1');
  const res = api.post({ action: 'chiPhi', sheet: 'sheet-ptsc' });
  assert.ok(Math.abs(res.daLam.sauThue - 70) < 1e-9);
  assert.deepEqual(res.thieuKhoiLuong, []);
});

test('ganSheetChiPhi gắn Sheet chi phí, bỏ qua tham số mã cũ', () => {
  const { book } = baseBook();
  const cost = costBook();
  const api = load(book, { 'cost-1': cost });
  const res = api.ganSheetChiPhi('sheet-ptsc', 'cost-1', 'abc');
  assert.ok(/Đã gắn/.test(res), res);
  assert.equal(api.props.get('chiPhi:sheet-ptsc'), 'cost-1');
  assert.equal(cfgValue(cost.getSheetByName('Cấu hình'), 'Mã xem chi phí'), undefined);
  assert.equal(cost.getSheetByName('Dự toán').data.length, 3);
});

test('tienDoGiaTri chỉ trả ok, coDuToan, pct và không lộ tiền', () => {
  const { book, cfg } = baseBook();
  const cost = costBook();
  const api = load(book, { 'cost-1': cost });
  api.setupSheet('sheet-ptsc');
  setCfgValue(cfg, 'Cho phép form ghi', 'Có');
  api.ganSheetChiPhi('sheet-ptsc', 'cost-1');
  const res = api.post({ action: 'tienDoGiaTri', sheet: 'sheet-ptsc' });
  assert.deepEqual(Object.keys(res).sort(), ['coDuToan', 'ok', 'pct']);
  assert.equal(res.ok, true);
  assert.equal(res.coDuToan, true);
  assert.ok(Math.abs(res.pct - 1 / 3) < 1e-9);
  assert.equal(JSON.stringify(res).includes('1000'), false);
});

test('chiPhi: không cần mã, áp Hệ số hợp đồng, không trả đơn giá hay từng dòng', () => {
  const { book, cfg } = baseBook();
  const cost = costBook();
  const api = load(book, { 'cost-1': cost });
  api.setupSheet('sheet-ptsc');
  setCfgValue(cfg, 'Cho phép form ghi', 'Có');
  api.ganSheetChiPhi('sheet-ptsc', 'cost-1');
  api.post({ action: 'manualProgress', sheet: 'sheet-ptsc', id: 'm2', ngay: '2026-11-30', nguoi: 'An', rows: [{ hangMuc: 'Đào bùn', pct: 30 }] });
  const res = api.post({ action: 'chiPhi', sheet: 'sheet-ptsc' });
  assert.equal(res.ok, true, res.error);
  assert.equal(res.heSoHopDong, true);
  assert.equal(res.giaTriHopDong, 2700);
  assert.ok(Math.abs(res.giaTriHopDongTruocThue - 2430) < 1e-9);
  assert.ok(Math.abs(res.daLam.sauThue - 1440) < 1e-9);
  assert.ok(Math.abs(res.daLam.truocThue - 1296) < 1e-9);
  assert.ok(Math.abs(res.conLai.sauThue - 1260) < 1e-9);
  assert.ok(Math.abs(res.conLai.truocThue - 1134) < 1e-9);
  assert.ok(Math.abs(res.pct - 1440 / 2700) < 1e-9);
  assert.equal(res.manual[0].pct, 30);
  assert.equal(res.extras.count, 0);
  assert.equal('total' in res, false);
  assert.equal('rows' in res, false);
  assert.equal(JSON.stringify(res).includes('donGia'), false);
  assert.equal(JSON.stringify(res).includes('thanhTien'), false);
  assert.equal(JSON.stringify(res).includes('khoiLuong'), false);
});

test('chiPhi: thiếu Hệ số hợp đồng dùng 1 và trả cờ false', () => {
  const { book, cfg } = baseBook();
  const cost = costBook(null, null);
  const api = load(book, { 'cost-1': cost });
  api.setupSheet('sheet-ptsc');
  setCfgValue(cfg, 'Cho phép form ghi', 'Có');
  api.ganSheetChiPhi('sheet-ptsc', 'cost-1');
  const res = api.post({ action: 'chiPhi', sheet: 'sheet-ptsc' });
  assert.equal(res.ok, true, res.error);
  assert.equal(res.heSoHopDong, false);
  assert.equal(res.giaTriHopDong, 3000);
  assert.ok(Math.abs(res.daLam.sauThue - 1000) < 1e-9);
});

test('chiPhi khớp valueProgress của common.js', () => {
  const { book, cfg, nk } = baseBook();
  const cost = costBook();
  const api = load(book, { 'cost-1': cost });
  api.setupSheet('sheet-ptsc');
  setCfgValue(cfg, 'Cho phép form ghi', 'Có');
  api.ganSheetChiPhi('sheet-ptsc', 'cost-1');
  api.post({ action: 'report', sheet: 'sheet-ptsc', id: 'rep2', ngay: '2026-11-30', nguoi: 'An', people: {}, manual: [{ hangMuc: 'Đào bùn', pct: 30 }] });
  const d = buildData({
    cfg: { headers: cfg.data[0], rows: cfg.data.slice(1) },
    ct: { headers: book.getSheetByName('Công tác').data[0], rows: book.getSheetByName('Công tác').data.slice(1) },
    dm: { headers: book.getSheetByName('Danh mục').data[0], rows: book.getSheetByName('Danh mục').data.slice(1) },
    nk: { headers: nk.data[0], rows: nk.data.slice(1) },
  });
  const budget = cost.getSheetByName('Dự toán').data.slice(1).map(r => ({
    hangMuc: r[0], stt: r[2], donVi: r[4], donGia: r[6], thanhTien: r[7], loai: r[8], phanLoai: r[9], congTac: r[10], cachTinh: r[11],
  }));
  const qsh = cost.getSheetByName('Khối lượng cấu kiện');
  const quantities = quantityMap({ headers: qsh.data[0], rows: qsh.data.slice(1) });
  const local = valueProgress(d.items, d.log, { rows: budget, heSo: { truocThue: 0.9, hopDong: 0.9, giaTriHopDong: 2700 } }, { manual: [{ hangMuc: 'Đào bùn', pct: 30 }], quantities });
  const res = api.post({ action: 'chiPhi', sheet: 'sheet-ptsc' });
  assert.equal(res.giaTriHopDong, local.giaTriHopDong);
  assert.equal(res.heSoHopDong, local.heSoHopDong);
  assert.ok(Math.abs(res.daLam.sauThue - local.daLam.sauThue) < 1e-9);
  assert.ok(Math.abs(res.pct - local.pct) < 1e-9);
  assert.ok(Math.abs(res.daLam.truocThue - local.daLam.truocThue) < 1e-9);
  assert.ok(Math.abs(res.conLai.sauThue - local.conLai.sauThue) < 1e-9);
  assert.deepEqual(res.byHangMuc.map(x => x.ten), local.byHangMuc.map(x => x.ten));
});

test('chưa gắn Sheet chi phí: tienDoGiaTri báo chưa có dự toán, chiPhi trả dòng trống', () => {
  const { book } = baseBook();
  const api = load(book);
  const res = api.post({ action: 'tienDoGiaTri', sheet: 'sheet-ptsc' });
  assert.deepEqual(res, { ok: true, coDuToan: false, pct: null });
  const cp = api.post({ action: 'chiPhi', sheet: 'sheet-ptsc' });
  assert.deepEqual(cp, { ok: true, coDuToan: false, pct: null });
});

console.log(`\n${passed} test xong.`);
