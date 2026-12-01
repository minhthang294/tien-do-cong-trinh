// Apps Script cho form nhập tiến độ PTSC Đình Vũ. Deploy: Web app, Execute as me, Anyone.
// Giữ nguyên cấu trúc các tab của Sheet PTSC: Danh mục, Công tác, Nhật ký, Cấu hình.

const HEADERS = {
  'Danh mục': ['Mã', 'Loại', 'Nhóm', 'Phân đoạn', 'Mũi', 'Vị trí', 'Ghi chú'],
  'Công tác': ['Nhóm', 'Thứ tự', 'Công tác'],
  'Nhật ký': ['Ngày', 'Mã cấu kiện', 'Công tác', 'Trạng thái', 'Số BBNT', 'Người nhập', 'Ghi chú'],
  'Cấu hình': ['Khóa', 'Giá trị'],
};
const ALL = 'Hoàn thành toàn bộ';
const MARK = '#nhap:';

function setup() {
  setupStructure(SpreadsheetApp.getActive());
  return 'Đã kiểm tra cấu trúc Sheet và khóa Link Apps Script.';
}

function setupStructure(ss) {
  ensureSheet(ss, 'Cấu hình', HEADERS['Cấu hình']);
  ensureSheet(ss, 'Danh mục', HEADERS['Danh mục']);
  ensureSheet(ss, 'Công tác', HEADERS['Công tác']);
  ensureSheet(ss, 'Nhật ký', HEADERS['Nhật ký']);
  ensureLink(ss);
}

function ensureSheet(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (headers && headers.length && sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function ensureLink(ss) {
  const sh = ss.getSheetByName('Cấu hình');
  const last = sh.getLastRow();
  const url = getWebAppUrl();
  if (last > 1) {
    const vals = sh.getRange(2, 1, last - 1, 2).getValues();
    for (let i = 0; i < vals.length; i++) {
      if (String(vals[i][0]).trim() === 'Link Apps Script') {
        if (!vals[i][1] && url) sh.getRange(i + 2, 2).setValue(url);
        return;
      }
    }
  }
  sh.appendRow(['Link Apps Script', url]);
}

function getWebAppUrl() {
  try { return ScriptApp.getService().getUrl() || ''; } catch (e) { return ''; }
}

function doGet() {
  return json({ ok: true, service: 'nhap-tien-do-ptsc' });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const ss = SpreadsheetApp.getActive();
    setupStructure(ss);

    if (req.action === 'undo') {
      if (!req.id) return json({ ok: false, error: 'Thiếu ID lần nhập cần hủy.' });
      undo(ss, String(req.id));
      return json({ ok: true });
    }
    if (req.action !== 'add') return json({ ok: false, error: 'action không hợp lệ.' });

    const err = validateAdd(ss, req);
    if (err) return json({ ok: false, error: err });

    const nk = ss.getSheetByName('Nhật ký');
    if (findSubmission(nk, String(req.id))) return json({ ok: true, dup: true });

    addNewItems(ss, req.newItems);
    appendLog(ss, req);
    return json({ ok: true });
  } catch (err) {
    return json({ ok: false, error: String(err && err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ---------- đọc dữ liệu ----------
function readSteps(ss) {
  const sh = ss.getSheetByName('Công tác');
  if (!sh || sh.getLastRow() < 2) return {};
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 3).getValues();
  const map = {};
  rows.forEach((r, i) => {
    const g = String(r[0] || '').trim(), n = String(r[2] || '').trim();
    if (!g || !n) return;
    const o = Number(r[1]);
    (map[g] = map[g] || []).push({ o: isNaN(o) ? i : o, i, n });
  });
  Object.keys(map).forEach(g => {
    map[g] = map[g].sort((a, b) => a.o - b.o || a.i - b.i).map(x => x.n);
  });
  return map;
}

function readCatalog(ss) {
  const sh = ss.getSheetByName('Danh mục');
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 7).getValues()
    .filter(r => String(r[0] || '').trim())
    .map(r => ({
      ma: String(r[0]).trim(), loai: String(r[1] || '').trim(), nhom: String(r[2] || '').trim(),
      pd: String(r[3] || '').trim(), mui: String(r[4] || '').trim(), vt: String(r[5] || '').trim(),
    }));
}

function normMa(s) { return String(s || '').trim().toUpperCase(); }
function validMa(ma) { return /^[A-Z][A-Z0-9-]{1,20}$/.test(ma); }
function validDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
function groupLoai(nhom, items) {
  const it = items.find(x => x.nhom === nhom);
  if (it) return it.loai;
  if (/^Cọc/i.test(nhom)) return 'Cọc';
  if (/^Dầm/i.test(nhom)) return 'Dầm';
  if (/^Bản/i.test(nhom)) return 'Bản';
  if (/^Đệm/i.test(nhom)) return 'Đệm tàu';
  return '';
}
function isTask(steps, ten) { return ten === ALL || (steps || []).indexOf(ten) >= 0; }

// ---------- kiểm tra + ghi ----------
function validateAdd(ss, req) {
  if (!req.id || typeof req.id !== 'string' || req.id.length > 100) return 'ID lần nhập không hợp lệ.';
  if (!Array.isArray(req.rows) || !req.rows.length) return 'Không có dòng nào để lưu.';
  if (req.rows.length > 500) return 'Tối đa 500 dòng mỗi lần nhập.';

  const steps = readSteps(ss), items = readCatalog(ss);
  const known = new Map(items.map(it => [normMa(it.ma), it]));
  const news = new Map();
  (Array.isArray(req.newItems) ? req.newItems : []).forEach(n => {
    const ma = normMa(n && n.ma), nhom = String(n && n.nhom || '').trim();
    if (!validMa(ma)) throw new Error('Mã mới không hợp lệ: ' + ma);
    if (!steps[nhom]) throw new Error('Nhóm của mã mới không có trong tab Công tác: ' + nhom);
    const loai = groupLoai(nhom, items);
    if (!loai) throw new Error('Không xác định được loại của nhóm ' + nhom + '.');
    if (n.loai && n.loai !== loai) throw new Error('Loại của mã ' + ma + ' không khớp nhóm ' + nhom + '.');
    if (known.has(ma)) return;
    const pd = String(n.pd || '').trim(), mui = String(n.mui || '').trim(), vt = String(n.vt || '').trim();
    if (pd && !/^[1-5]$/.test(pd)) throw new Error('Phân đoạn của mã mới không hợp lệ: ' + ma);
    if (mui && !/^[1-2]$/.test(mui)) throw new Error('Mũi của mã mới không hợp lệ: ' + ma);
    if (vt.length > 40) throw new Error('Vị trí của mã mới quá dài: ' + ma);
    news.set(ma, { ma, loai, nhom, pd, mui, vt });
  });

  for (let i = 0; i < req.rows.length; i++) {
    const r = req.rows[i] || {}, at = 'Dòng ' + (i + 1) + ': ';
    const ma = normMa(r.ma);
    if (!validMa(ma)) return at + 'mã không hợp lệ.';
    const it = known.get(ma) || news.get(ma);
    if (!it) return at + 'mã ' + ma + ' chưa được xác nhận là phát sinh.';
    if (r.loai && r.loai !== it.loai) return at + 'mã ' + ma + ' đang là ' + it.loai + '.';
    const ten = String(r.ten || '').trim();
    if (!isTask(steps[it.nhom], ten)) return at + 'công tác "' + ten + '" không thuộc nhóm ' + it.nhom + '.';
    if (r.tt !== 'Xong' && r.tt !== 'Đang làm') return at + 'trạng thái phải là Xong hoặc Đang làm.';
    if (!validDate(r.ngay)) return at + 'ngày phải có dạng yyyy-mm-dd.';
    if (String(r.bbnt || '').length > 40) return at + 'số BBNT quá dài.';
  }
  return '';
}

function findSubmission(sheet, id) {
  const last = sheet.getLastRow();
  if (last < 2) return false;
  const needle = MARK + id;
  const vals = sheet.getRange(2, 7, last - 1, 1).getValues();
  return vals.some(r => String(r[0] || '').indexOf(needle) >= 0);
}

function addNewItems(ss, newItems) {
  if (!Array.isArray(newItems) || !newItems.length) return;
  const sh = ss.getSheetByName('Danh mục');
  const last = sh.getLastRow();
  const have = new Set(last > 1 ? sh.getRange(2, 1, last - 1, 1).getValues().map(r => normMa(r[0])) : []);
  newItems.forEach(n => {
    const ma = normMa(n && n.ma);
    if (!ma || have.has(ma)) return;
    have.add(ma);
    sh.appendRow([ma, String(n.loai || '').trim(), String(n.nhom || '').trim(),
      String(n.pd || '').trim(), String(n.mui || '').trim(), String(n.vt || '').trim(), 'Phát sinh từ form']);
  });
}

function appendLog(ss, req) {
  const sh = ss.getSheetByName('Nhật ký');
  const items = readCatalog(ss);
  const known = new Map(items.map(it => [normMa(it.ma), it]));
  const news = new Map((req.newItems || []).map(n => [normMa(n.ma), n]));
  const nguoi = String(req.nguoi || '').slice(0, 100);
  const ghi = MARK + String(req.id) + (req.ghichu ? ' ' + String(req.ghichu).slice(0, 400) : '');
  const rows = req.rows.map(r => {
    const ma = normMa(r.ma);
    const it = known.get(ma) || news.get(ma) || { ma, nhom: '' };
    return [r.ngay, it.ma || ma, String(r.ten || '').trim(), r.tt, String(r.bbnt || '').slice(0, 40), nguoi, ghi];
  });
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, 7).setValues(rows);
}

function undo(ss, id) {
  const sh = ss.getSheetByName('Nhật ký');
  const last = sh.getLastRow();
  if (last < 2) return;
  const needle = MARK + id;
  const vals = sh.getRange(2, 7, last - 1, 1).getValues();
  for (let i = 0; i < vals.length; i++) {
    if (String(vals[i][0] || '').indexOf(needle) >= 0) sh.getRange(i + 2, 4).setValue('Hủy');
  }
}
