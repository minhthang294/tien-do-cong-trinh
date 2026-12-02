// Apps Script dùng chung cho mọi công trình. Không gắn với Sheet nào:
// request gửi kèm `sheet` (ID), script tự SpreadsheetApp.openById.
// Deploy: Web app, Execute as me, Anyone.
// Chạy setupSheet('<ID Sheet>') một lần cho mỗi Sheet để thêm cột/tab/khóa còn thiếu.

const ALL = 'Hoàn thành toàn bộ';
const PERMISSION_KEY = 'Cho phép form ghi';

const HEADERS = {
  'Cấu hình': ['Khóa', 'Giá trị'],
  'Công tác': ['Nhóm', 'Thứ tự', 'Công tác'],
  'Danh mục': ['Mã', 'Loại', 'Nhóm', 'Khu vực', 'Mũi', 'Vị trí', 'Nguồn', 't (cm)', 'Phân loại', 'Ghi chú'],
  'Nhật ký': ['Ngày', 'Mã cấu kiện', 'Công tác', 'Trạng thái', 'Số BBNT', 'Người nhập', 'Ghi chú', 'ID lần nhập', 'Thời điểm nhập', 'Hủy'],
  'Ảnh': ['Ngày', 'Link ảnh', 'File ID', 'Người tải', 'Ghi chú', 'ID lần tải', 'Thời điểm tải', 'Hủy'],
};
const PHOTO_ROOT = 'Ảnh tiến độ';
const PHOTO_MAX = 10 * 1024 * 1024;
const PHOTO_MIMES = ['image/jpeg', 'image/png', 'image/webp'];
const HEADER_ALIASES = {
  'Danh mục': { 'Khu vực': ['Phân đoạn'], 't (cm)': ['t'] },
  'Nhật ký': { 'Mã cấu kiện': ['Mã'] },
};
const DEFAULT_CFG = {
  'Tên công trình': '',
  'Mô tả': '',
  'Ngày khởi công': '',
  'Hạn hoàn thành': '',
  'Cho phép form ghi': 'Không',
};

function setupSheet(id) {
  const sid = String(id || '').trim();
  if (!sid) throw new Error('Thiếu ID Sheet.');
  const ss = SpreadsheetApp.openById(sid);
  setupStructure(ss);
  return 'Đã kiểm tra cấu trúc Sheet ' + sid + '.';
}

function setupStructure(ss) {
  ['Cấu hình', 'Công tác', 'Danh mục', 'Nhật ký', 'Ảnh'].forEach(name => ensureSheet(ss, name));
  Object.keys(HEADERS).forEach(name => ensureHeaders(ss.getSheetByName(name), HEADERS[name], HEADER_ALIASES[name]));
  ensureDefaults(ss);
}

function ensureSheet(ss, name) {
  return ss.getSheetByName(name) || ss.insertSheet(name);
}

function normText(s) {
  return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
}

function ensureHeaders(sh, headers, aliases) {
  const lastRow = sh.getLastRow();
  if (!lastRow) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
    return;
  }
  const lastCol = Math.max(sh.getLastColumn(), 1);
  const have = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(normText);
  const missing = headers.filter(h => {
    const names = [h].concat((aliases || {})[h] || []);
    return !names.some(n => have.indexOf(normText(n)) >= 0);
  });
  if (missing.length) sh.getRange(1, lastCol + 1, 1, missing.length).setValues([missing]).setFontWeight('bold');
}

function ensureDefaults(ss) {
  const sh = ss.getSheetByName('Cấu hình');
  const h = readHeaders(sh);
  const ki = findCol(h, ['Khóa']), vi = findCol(h, ['Giá trị']);
  if (ki < 0 || vi < 0) return;
  const last = sh.getLastRow();
  const rows = last > 1 ? sh.getRange(2, 1, last - 1, Math.max(ki, vi) + 1).getValues() : [];
  const have = new Set(rows.map(r => normText(r[ki])));
  Object.keys(DEFAULT_CFG).forEach(k => {
    if (have.has(normText(k))) return;
    const row = [];
    row[ki] = k;
    row[vi] = DEFAULT_CFG[k];
    sh.appendRow(row);
  });
}

function readHeaders(sh) {
  if (!sh) return { headers: [], map: new Map() };
  const last = sh.getLastColumn();
  if (!last) return { headers: [], map: new Map() };
  const headers = sh.getRange(1, 1, 1, last).getValues()[0].map(v => String(v == null ? '' : v).trim());
  const map = new Map();
  headers.forEach((h, i) => { const k = normText(h); if (k && !map.has(k)) map.set(k, i); });
  return { headers, map };
}

function findCol(h, names) {
  for (const n of names) {
    const i = h.map.get(normText(n));
    if (i != null) return i;
  }
  return -1;
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return json({ ok: true, service: 'tien-do-cong-trinh' });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const sid = String(req.sheet || '').trim();
    if (!sid) return json({ ok: false, error: 'Thiếu sheet trong yêu cầu.' });
    const ss = SpreadsheetApp.openById(sid);

    // Chỉ ghi khi chủ Sheet đã bật rõ trong Cấu hình.
    if (!isAllowed(ss)) return json({ ok: false, error: 'Sheet chưa bật "Cho phép form ghi" = Có trong Cấu hình.' });

    setupStructure(ss);
    if (req.action === 'undo') {
      if (!req.id) return json({ ok: false, error: 'Thiếu ID lần nhập cần hủy.' });
      undo(ss, String(req.id));
      undoPhotos(ss, String(req.id));
      return json({ ok: true });
    }
    if (req.action === 'photo') return handlePhoto(ss, req);
    if (req.action === 'photo-undo') {
      if (!req.id) return json({ ok: false, error: 'Thiếu ID lần tải cần hủy.' });
      undoPhotos(ss, String(req.id));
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

function isAllowed(ss) {
  const sh = ss.getSheetByName('Cấu hình');
  if (!sh) return false;
  const h = readHeaders(sh);
  const ki = findCol(h, ['Khóa']), vi = findCol(h, ['Giá trị']);
  if (ki < 0 || vi < 0) return false;
  const last = sh.getLastRow();
  if (last < 2) return false;
  return sh.getRange(2, 1, last - 1, Math.max(ki, vi) + 1).getValues()
    .some(r => normText(r[ki]) === normText(PERMISSION_KEY) && normText(r[vi]) === 'co');
}

// ---------- đọc dữ liệu ----------
function readSteps(ss) {
  const sh = ss.getSheetByName('Công tác');
  if (!sh || sh.getLastRow() < 2) return {};
  const h = readHeaders(sh);
  const gi = findCol(h, ['Nhóm']), oi = findCol(h, ['Thứ tự']), ni = findCol(h, ['Công tác']);
  if (gi < 0 || ni < 0) return {};
  const map = {};
  sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues().forEach((r, i) => {
    const g = String(r[gi] || '').trim(), n = String(r[ni] || '').trim();
    if (!g || !n) return;
    const o = Number(r[oi]);
    (map[g] = map[g] || []).push({ o: isNaN(o) ? i + 1 : o, i, n });
  });
  Object.keys(map).forEach(g => {
    map[g] = map[g].sort((a, b) => a.o - b.o || a.i - b.i).map(x => x.n);
  });
  return map;
}

function readCatalog(ss) {
  const sh = ss.getSheetByName('Danh mục');
  if (!sh || sh.getLastRow() < 2) return [];
  const h = readHeaders(sh);
  const ma = findCol(h, ['Mã']), loai = findCol(h, ['Loại']), nhom = findCol(h, ['Nhóm']);
  if (ma < 0 || loai < 0 || nhom < 0) return [];
  const khu = findCol(h, ['Khu vực', 'Phân đoạn']);
  const mui = findCol(h, ['Mũi']), vt = findCol(h, ['Vị trí']), nguon = findCol(h, ['Nguồn']);
  const t = findCol(h, ['t (cm)', 't']), pl = findCol(h, ['Phân loại']), gc = findCol(h, ['Ghi chú']);
  return sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues()
    .filter(r => String(r[ma] || '').trim())
    .map(r => ({
      ma: String(r[ma]).trim(), loai: String(r[loai] || '').trim(), nhom: String(r[nhom] || '').trim(),
      khu: khu < 0 ? '' : String(r[khu] || '').trim(), mui: mui < 0 ? '' : String(r[mui] || '').trim(),
      vt: vt < 0 ? '' : String(r[vt] || '').trim(), nguon: nguon < 0 ? '' : String(r[nguon] || '').trim(),
      t: t < 0 ? '' : String(r[t] || '').trim(), phanloai: pl < 0 ? '' : String(r[pl] || '').trim(),
      ghichu: gc < 0 ? '' : String(r[gc] || '').trim(),
    }));
}

function normMa(s) { return String(s || '').trim().toUpperCase(); }
function validMa(ma) { return /^[A-Z][A-Z0-9-]{0,29}$/.test(ma); }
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
    news.set(ma, { ma, loai, nhom, khu: pd, mui, vt, nguon: 'Phát sinh', t: '', phanloai: '', ghichu: 'Phát sinh từ form' });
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
    if (r.tt !== 'Xong' && r.tt !== 'Đang làm' && r.tt !== 'Nghiệm thu') return at + 'trạng thái không hợp lệ.';
    if (!validDate(r.ngay)) return at + 'ngày phải có dạng yyyy-mm-dd.';
    if (String(r.bbnt || '').length > 40) return at + 'số BBNT quá dài.';
  }
  return '';
}

function findSubmission(sheet, id) {
  const last = sheet.getLastRow();
  if (last < 2) return false;
  const h = readHeaders(sheet);
  const idCol = findCol(h, ['ID lần nhập']), noteCol = findCol(h, ['Ghi chú']);
  if (idCol >= 0) {
    const vals = sheet.getRange(2, idCol + 1, last - 1, 1).getValues();
    if (vals.some(r => String(r[0] || '') === id)) return true;
  }
  if (noteCol >= 0) {
    const needle = '#nhap:' + id;
    const vals = sheet.getRange(2, noteCol + 1, last - 1, 1).getValues();
    if (vals.some(r => String(r[0] || '').indexOf(needle) >= 0)) return true;
  }
  return false;
}

function rowValues(headers, values) {
  return headers.map(h => {
    const k = normText(h);
    for (const name of Object.keys(values)) if (normText(name) === k) return values[name];
    if (k === normText('Khu vực') && values['Phân đoạn'] != null) return values['Phân đoạn'];
    if (k === normText('Phân đoạn') && values['Khu vực'] != null) return values['Khu vực'];
    if (k === normText('Mã cấu kiện') && values['Mã'] != null) return values['Mã'];
    if (k === normText('Mã') && values['Mã cấu kiện'] != null) return values['Mã cấu kiện'];
    if (k === normText('t (cm)') && values.t != null) return values.t;
    return '';
  });
}

function addNewItems(ss, newItems) {
  if (!Array.isArray(newItems) || !newItems.length) return;
  const sh = ss.getSheetByName('Danh mục');
  const h = readHeaders(sh);
  const last = sh.getLastRow();
  const have = new Set(last > 1 ? sh.getRange(2, 1, last - 1, sh.getLastColumn()).getValues().map(r => normMa(r[findCol(h, ['Mã']) ])) : []);
  newItems.forEach(n => {
    const ma = normMa(n && n.ma);
    if (!ma || have.has(ma)) return;
    have.add(ma);
    const row = rowValues(h.headers, {
      'Mã': ma, 'Loại': String(n.loai || '').trim(), 'Nhóm': String(n.nhom || '').trim(),
      'Khu vực': String(n.khu || n.pd || '').trim(), 'Phân đoạn': String(n.pd || n.khu || '').trim(),
      'Mũi': String(n.mui || '').trim(), 'Vị trí': String(n.vt || '').trim(),
      'Nguồn': String(n.nguon || 'Phát sinh').trim(), 't (cm)': String(n.t || '').trim(),
      'Phân loại': String(n.phanloai || '').trim(), 'Ghi chú': String(n.ghichu || 'Phát sinh từ form').trim(),
    });
    sh.getRange(sh.getLastRow() + 1, 1, 1, Math.max(row.length, 1)).setValues([row]);
  });
}

function appendLog(ss, req) {
  const sh = ss.getSheetByName('Nhật ký');
  const h = readHeaders(sh);
  const items = readCatalog(ss);
  const known = new Map(items.map(it => [normMa(it.ma), it]));
  const news = new Map((req.newItems || []).map(n => [normMa(n.ma), n]));
  const nguoi = String(req.nguoi || '').slice(0, 100);
  const ghichu = String(req.ghichu || '').slice(0, 400);
  const stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
  const rows = req.rows.map(r => {
    const ma = normMa(r.ma);
    const it = known.get(ma) || news.get(ma) || { ma, loai: r.loai || '', nhom: '' };
    return rowValues(h.headers, {
      'Ngày': r.ngay,
      'Mã cấu kiện': it.ma || ma,
      'Mã': it.ma || ma,
      'Loại': it.loai || r.loai || '',
      'Công tác': String(r.ten || '').trim(),
      'Trạng thái': r.tt,
      'Số BBNT': String(r.bbnt || '').slice(0, 40),
      'Người nhập': nguoi,
      'Ghi chú': ghichu,
      'ID lần nhập': String(req.id),
      'Thời điểm nhập': stamp,
      'Hủy': '',
    });
  });
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, Math.max(h.headers.length, 1)).setValues(rows);
}

function undo(ss, id) {
  const sh = ss.getSheetByName('Nhật ký');
  const last = sh.getLastRow();
  if (last < 2) return;
  const h = readHeaders(sh);
  const idCol = findCol(h, ['ID lần nhập']), noteCol = findCol(h, ['Ghi chú']), huyCol = findCol(h, ['Hủy']);
  if (huyCol < 0) return;
  const width = sh.getLastColumn();
  sh.getRange(2, 1, last - 1, width).getValues().forEach((r, i) => {
    const match = (idCol >= 0 && String(r[idCol] || '') === id)
      || (noteCol >= 0 && String(r[noteCol] || '').indexOf('#nhap:' + id) >= 0);
    if (match && !String(r[huyCol] || '').trim()) sh.getRange(i + 2, huyCol + 1).setValue('Đã hủy');
  });
}

// ---------- ảnh hiện trường ----------
function cfgValue(ss, key) {
  const sh = ss.getSheetByName('Cấu hình');
  if (!sh) return '';
  const h = readHeaders(sh);
  const ki = findCol(h, ['Khóa']), vi = findCol(h, ['Giá trị']);
  if (ki < 0 || vi < 0 || sh.getLastRow() < 2) return '';
  const row = sh.getRange(2, 1, sh.getLastRow() - 1, Math.max(ki, vi) + 1).getValues()
    .find(r => normText(r[ki]) === normText(key));
  return row ? String(row[vi] || '').trim() : '';
}

function stripDataUrl(s) {
  return String(s || '').replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
}

function base64Bytes(s) {
  const clean = String(s || '').replace(/\s+/g, '');
  const pad = (clean.match(/=+$/) || [''])[0].length;
  return Math.floor(clean.length * 3 / 4) - pad;
}

function photoName(name, mime) {
  const ext = mime === 'image/png' ? '.png' : mime === 'image/webp' ? '.webp' : '.jpg';
  let n = String(name || '').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!n) n = 'anh-' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd-HHmmss');
  return n.replace(/\.[a-z0-9]{2,5}$/i, '') + ext;
}

function safeFolderName(s) {
  return String(s || '').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 100) || 'Chưa đặt tên';
}

function getOrCreateFolder(parent, name) {
  const found = parent.getFoldersByName(name);
  return found.hasNext() ? found.next() : parent.createFolder(name);
}

function photoFolder(ss, ngay) {
  const root = getOrCreateFolder(DriveApp, PHOTO_ROOT);
  const project = getOrCreateFolder(root, safeFolderName(cfgValue(ss, 'Tên công trình')));
  return getOrCreateFolder(project, ngay);
}

function validatePhoto(req) {
  if (!req.id || typeof req.id !== 'string' || req.id.length > 100) return 'ID lần tải không hợp lệ.';
  if (!validDate(String(req.ngay || ''))) return 'Ngày phải có dạng yyyy-mm-dd.';
  const mime = String(req.mime || '').trim().toLowerCase();
  if (PHOTO_MIMES.indexOf(mime) < 0) return 'Chỉ nhận ảnh JPEG, PNG hoặc WebP.';
  const data = stripDataUrl(req.data);
  if (!data) return 'Thiếu dữ liệu ảnh.';
  if (base64Bytes(data) > PHOTO_MAX) return 'Mỗi ảnh tối đa 10 MB.';
  if (String(req.ten || '').length > 200) return 'Tên file quá dài.';
  if (String(req.nguoi || '').length > 100) return 'Tên người tải quá dài.';
  if (String(req.ghichu || '').length > 400) return 'Ghi chú quá dài.';
  return '';
}

function findPhoto(sh, id) {
  if (!sh || sh.getLastRow() < 2) return false;
  const h = readHeaders(sh);
  const idCol = findCol(h, ['ID lần tải']);
  if (idCol < 0) return false;
  return sh.getRange(2, idCol + 1, sh.getLastRow() - 1, 1).getValues()
    .some(r => String(r[0] || '') === id);
}

function handlePhoto(ss, req) {
  const err = validatePhoto(req);
  if (err) return json({ ok: false, error: err });
  const id = String(req.id);
  const sh = ss.getSheetByName('Ảnh');
  if (findPhoto(sh, id)) return json({ ok: true, dup: true });

  const mime = String(req.mime).trim().toLowerCase();
  const ngay = String(req.ngay);
  const bytes = Utilities.base64Decode(stripDataUrl(req.data));
  if (bytes.length > PHOTO_MAX) return json({ ok: false, error: 'Mỗi ảnh tối đa 10 MB.' });

  const folder = photoFolder(ss, ngay);
  const file = folder.createFile(Utilities.newBlob(bytes, mime, photoName(req.ten, mime)));
  try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}

  const h = readHeaders(sh);
  const row = rowValues(h.headers, {
    'Ngày': ngay,
    'Link ảnh': file.getUrl(),
    'File ID': file.getId(),
    'Người tải': String(req.nguoi || '').slice(0, 100),
    'Ghi chú': String(req.ghichu || '').slice(0, 400),
    'ID lần tải': id,
    'Thời điểm tải': Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss'),
    'Hủy': '',
  });
  sh.getRange(sh.getLastRow() + 1, 1, 1, Math.max(h.headers.length, 1)).setValues([row]);
  return json({ ok: true, link: file.getUrl(), fileId: file.getId() });
}

function undoPhotos(ss, id) {
  const sh = ss.getSheetByName('Ảnh');
  if (!sh || sh.getLastRow() < 2) return;
  const h = readHeaders(sh);
  const idCol = findCol(h, ['ID lần tải']), huyCol = findCol(h, ['Hủy']);
  if (idCol < 0 || huyCol < 0) return;
  const width = sh.getLastColumn();
  sh.getRange(2, 1, sh.getLastRow() - 1, width).getValues().forEach((r, i) => {
    if (String(r[idCol] || '') === id && !String(r[huyCol] || '').trim()) {
      sh.getRange(i + 2, huyCol + 1).setValue('Đã hủy');
    }
  });
}
