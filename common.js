// Dùng chung cho trang Tổng hợp, dashboard một công trình, form nhập và test.
// Chạy được trong browser lẫn Node, không cần thư viện.

const ALL = 'Hoàn thành toàn bộ';
const APP_VERSION = '2026-12-06-10';

const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[đĐ]/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();

function toIso(s) {
  if (!s) return '';
  if (s instanceof Date && !isNaN(s.getTime())) {
    return `${s.getFullYear()}-${String(s.getMonth() + 1).padStart(2, '0')}-${String(s.getDate()).padStart(2, '0')}`;
  }
  s = String(s).trim();
  let m = s.match(/^Date\((\d+),(\d+),(\d+)/);
  if (m) return `${m[1]}-${String(+m[2] + 1).padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : '';
}

function cellStr(c) {
  if (!c) return '';
  if (c.f != null && /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(String(c.f))) return toIso(c.f);
  if (c.f != null && String(c.f).trim()) return String(c.f).trim();
  if (c.v == null) return '';
  if (typeof c.v === 'string' && /^Date\(/.test(c.v)) return toIso(c.v) || c.v;
  return String(c.v).trim();
}

async function gviz(sheetId, sheet) {
  const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/gviz/tq?tqx=out:json&headers=1&sheet=${encodeURIComponent(sheet)}&_=${Date.now()}`;
  const txt = await (await fetch(url, { cache: 'no-store' })).text();
  const j = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1));
  if (j.status === 'error') throw new Error('Không đọc được tab ' + sheet);
  const headers = (j.table.cols || []).map(c => String(c && c.label || '').trim());
  const rows = (j.table.rows || []).map(r => Array.from({ length: Math.max(headers.length, (r.c || []).length) }, (_, i) => cellStr((r.c || [])[i])));
  return { headers, rows };
}

async function loadAll(sheetId) {
  const [cfg, dm, ct, nk] = await Promise.all([
    gviz(sheetId, 'Cấu hình'),
    gviz(sheetId, 'Danh mục'),
    gviz(sheetId, 'Công tác'),
    gviz(sheetId, 'Nhật ký'),
  ]);
  return buildData({ cfg, dm, ct, nk });
}

function headerMap(headers) {
  const map = new Map();
  (headers || []).forEach((h, i) => {
    const k = norm(h);
    if (k && !map.has(k)) map.set(k, i);
  });
  return map;
}
const pick = (map, names) => {
  for (const n of names) {
    const i = map.get(norm(n));
    if (i != null) return i;
  }
  return -1;
};
const valueAt = (row, i) => (i >= 0 ? String((row || [])[i] == null ? '' : (row || [])[i]).trim() : '');
const areaLabel = v => {
  const s = String(v == null ? '' : v).trim();
  if (!s) return 'Chưa có khu vực';
  return /^\d+$/.test(s) ? `Phân đoạn ${s}` : s;
};
const itemIsExtra = it => !!(it && (it.phatSinh || norm(it.nguon).includes('phat sinh')));

// tables: {cfg:{headers,rows}, dm, ct, nk} — đọc cột theo tên, bỏ qua cột lạ.
function buildData(tables) {
  const warnings = [];
  const cfg = new Map();
  const cfgTable = tables && tables.cfg;
  if (cfgTable) {
    const h = headerMap(cfgTable.headers);
    const ki = pick(h, ['Khóa']) >= 0 ? pick(h, ['Khóa']) : 0;
    const vi = pick(h, ['Giá trị']) >= 0 ? pick(h, ['Giá trị']) : 1;
    (cfgTable.rows || []).forEach(r => {
      const k = valueAt(r, ki), v = valueAt(r, vi);
      if (k) cfg.set(norm(k), v);
    });
  }

  const ctTable = tables && tables.ct;
  if (!ctTable) throw new Error('Thiếu tab Công tác.');
  const ch = headerMap(ctTable.headers);
  const cg = pick(ch, ['Nhóm']), co = pick(ch, ['Thứ tự']), cn = pick(ch, ['Công tác']);
  if (cg < 0 || cn < 0) throw new Error('Tab Công tác thiếu cột Nhóm hoặc Công tác.');
  const byGroup = new Map();
  (ctTable.rows || []).forEach((r, i) => {
    const g = valueAt(r, cg), n = valueAt(r, cn);
    if (!g || !n) return;
    if (!byGroup.has(g)) byGroup.set(g, []);
    byGroup.get(g).push([Number(valueAt(r, co)) || i + 1, n, i]);
  });
  const stepsByGroup = new Map([...byGroup].map(([g, a]) =>
    [g, a.sort((x, y) => x[0] - y[0] || x[2] - y[2]).map(x => x[1])]));

  const dmTable = tables && tables.dm;
  if (!dmTable) throw new Error('Thiếu tab Danh mục.');
  const dh = headerMap(dmTable.headers);
  const dma = pick(dh, ['Mã']), dloai = pick(dh, ['Loại']), dnhom = pick(dh, ['Nhóm']);
  if (dma < 0 || dloai < 0 || dnhom < 0) throw new Error('Tab Danh mục thiếu cột Mã, Loại hoặc Nhóm.');
  const dkhu = pick(dh, ['Khu vực', 'Phân đoạn']);
  const dmui = pick(dh, ['Mũi']);
  const dvt = pick(dh, ['Vị trí']);
  const dnguon = pick(dh, ['Nguồn']);
  const dt = pick(dh, ['t (cm)', 't']);
  const dpl = pick(dh, ['Phân loại']);
  const dgc = pick(dh, ['Ghi chú']);
  const items = [];
  (dmTable.rows || []).forEach(r => {
    const ma = valueAt(r, dma);
    if (!ma) return;
    const nhom = valueAt(r, dnhom);
    const steps = stepsByGroup.get(nhom);
    if (!steps) { warnings.push(`${ma}: nhóm "${nhom}" không có trong tab Công tác.`); return; }
    const khu = valueAt(r, dkhu);
    const nguon = valueAt(r, dnguon);
    items.push({
      ma, loai: valueAt(r, dloai), nhom, khu, khuLabel: areaLabel(khu),
      mui: valueAt(r, dmui), vt: valueAt(r, dvt), nguon,
      t: valueAt(r, dt), phanloai: valueAt(r, dpl), ghichu: valueAt(r, dgc),
      phatSinh: norm(nguon).includes('phat sinh'), steps,
    });
  });

  const nkTable = tables && tables.nk;
  if (!nkTable) throw new Error('Thiếu tab Nhật ký.');
  const nh = headerMap(nkTable.headers);
  const nngay = pick(nh, ['Ngày']);
  const nma = pick(nh, ['Mã cấu kiện', 'Mã']);
  const nten = pick(nh, ['Công tác']);
  const ntt = pick(nh, ['Trạng thái']);
  const nbb = pick(nh, ['Số BBNT']);
  const nnguoi = pick(nh, ['Người nhập']);
  const ngc = pick(nh, ['Ghi chú']);
  const nid = pick(nh, ['ID lần nhập']);
  const nat = pick(nh, ['Thời điểm nhập']);
  const nhuy = pick(nh, ['Hủy']);
  if (nngay < 0 || nma < 0 || nten < 0 || ntt < 0) {
    throw new Error('Tab Nhật ký thiếu cột Ngày, Mã cấu kiện, Công tác hoặc Trạng thái.');
  }
  const log = [], allLog = [];
  (nkTable.rows || []).forEach(r => {
    const cancel = norm(valueAt(r, nhuy));
    const status = valueAt(r, ntt);
    const st = norm(status);
    const ma = valueAt(r, nma), ten = valueAt(r, nten);
    if (!ma && !ten) return;
    const rawDate = valueAt(r, nngay);
    const note = valueAt(r, ngc);
    const idMatch = note.match(/#nhap:([^\s]+)/);
    const rec = {
      ngay: toIso(rawDate) || rawDate, ma, ten, tt: status,
      bbnt: valueAt(r, nbb), nguoi: valueAt(r, nnguoi), ghichu: note,
      id: valueAt(r, nid) || (idMatch ? idMatch[1] : ''),
      at: valueAt(r, nat), huy: valueAt(r, nhuy),
    };
    allLog.push(rec);
    if (cancel && cancel !== 'khong') return;
    if (st === 'huy' || st === 'da huy') return;
    log.push(rec);
  });

  return {
    cfg, items, stepsByGroup, log, allLog, warnings,
    columns: { t: dt >= 0, phanloai: dpl >= 0 },
  };
}

const cfgGet = (cfg, key) => {
  if (cfg instanceof Map) return cfg.get(norm(key)) || '';
  const c = cfg || {};
  if (Object.prototype.hasOwnProperty.call(c, key)) return c[key] || '';
  const k = Object.keys(c).find(x => norm(x) === norm(key));
  return k ? c[k] || '' : '';
};
function investorOf(cfg) {
  const own = String(cfgGet(cfg || {}, 'Chủ đầu tư') || '').trim();
  if (own) return own;
  const m = /Chủ đầu tư\s*:\s*([^·\n]+)/i.exec(String(cfgGet(cfg || {}, 'Mô tả') || ''));
  return m ? m[1].trim() : '';
}

// Trạng thái từng mã từ Nhật ký. level = số bước đã xong cao nhất (0 = chưa làm).
function derive(items, log) {
  const out = (items || []).map(it => {
    const steps = Array.isArray(it.steps) ? it.steps : [];
    return {
      ...it, steps,
      st: steps.map(n => ({ ten: n, bd: '', xong: '', done: false, chuyen: false, bbnt: new Set() })),
      level: 0, doing: new Set(), done: new Set(), last: '',
      accepted: new Set(), bbnt: new Set(),
    };
  });
  const byMa = new Map(out.map(it => [norm(it.ma), it]));
  (log || []).forEach(r => {
    const raw = norm(r.tt);
    const doing = raw === 'dang lam' || raw === 'bat dau';
    const done = raw === 'xong';
    const accepted = raw === 'nghiem thu';
    if (!doing && !done && !accepted) return;
    const date = toIso(r.ngay) || r.ngay || '';
    String(r.ma || '').split(/[,;\n]+/).map(s => s.trim()).filter(Boolean).forEach(code => {
      const it = byMa.get(norm(code));
      if (!it) return;
      const idx = norm(r.ten) === norm(ALL) ? it.steps.length - 1 : it.steps.findIndex(n => norm(n) === norm(r.ten));
      if (idx < 0) return;
      const s = it.st[idx];
      if (date > it.last) it.last = date;
      if (doing) {
        if (date && (!s.bd || date < s.bd)) s.bd = date;
        it.doing.add(idx);
        return;
      }
      if (accepted) {
        const bb = String(r.bbnt || '').trim() || 'Đã NT';
        s.bbnt.add(bb);
        it.accepted.add(idx);
        it.bbnt.add(bb);
        return;
      }
      const chuyen = /^CHUYEN-/i.test(String(r.id || '').trim());
      // Dòng nhập lịch sử CHUYEN- vẫn tính tiến độ nhưng không tính sản lượng ngày.
      s.chuyen = s.done ? (s.chuyen && chuyen) : chuyen;
      s.done = true;
      if (date && date > s.xong) s.xong = date;
      if (!s.bd) s.bd = s.xong || date;
      it.doing.delete(idx);
      it.done.add(idx);
      it.level = Math.max(it.level, idx + 1);
    });
  });
  out.forEach(it => { it.pct = it.steps.length ? it.level / it.steps.length : 0; });
  return out;
}

function sitePlanTooltip(item) {
  const st = item && Array.isArray(item.st) ? item.st : [];
  const identity = [item && item.loai, item && item.nhom].filter((value, index, values) => value && !values.slice(0, index).some(previous => norm(previous) === norm(value))).join(' ');
  const where = item && item.vt ? `${norm(item.loai).includes('coc') ? 'trục' : 'vị trí'} ${item.vt}` : '';
  const lines = [[item && item.ma, identity, where].filter(Boolean).join(' · ')];
  st.filter(s => s.done).forEach(s => {
    const date = /^\d{4}-\d{2}-\d{2}/.test(s.xong || '') ? `${s.xong.slice(8, 10)}/${s.xong.slice(5, 7)}` : '';
    lines.push(`✓ ${s.ten}${date ? `    ${date}` : ''}`);
  });
  st.filter(s => !s.done && s.bd).forEach(s => {
    const date = /^\d{4}-\d{2}-\d{2}/.test(s.bd) ? `${s.bd.slice(8, 10)}/${s.bd.slice(5, 7)}` : s.bd;
    lines.push(`◐ ${s.ten}: đang làm (từ ${date})`);
  });
  const remaining = st.filter(s => !s.done && !s.bd).map(s => s.ten);
  if (remaining.length) lines.push(`○ còn ${remaining.length} bước: ${remaining[0]}${remaining.length > 1 ? ` + ${remaining.length - 1} bước nữa` : ''}`);
  const bbnt = [...(item && item.bbnt || [])].filter(x => x && norm(x) !== 'da nt');
  const accepted = item && item.accepted && item.accepted.size;
  lines.push(`Nghiệm thu: ${bbnt.length ? `BBNT số ${bbnt.join(', ')}` : accepted ? 'đã nghiệm thu' : 'chưa nghiệm thu'}`);
  return lines.join('\n');
}

function progressState(items, log) {
  const map = new Map();
  derive(items, log).forEach(it => {
    map.set(norm(it.ma), {
      level: it.level, doing: it.doing, done: it.done, last: it.last,
      st: it.st, accepted: it.accepted, bbnt: it.bbnt,
    });
  });
  return map;
}

// ---------- vị trí sơ đồ ----------
function parsePosition(vt) {
  const s = String(vt == null ? '' : vt).trim().toUpperCase().replace(/\s+/g, '');
  const ROW = '([A-Z]+|\\d{1,3})';
  let m = new RegExp(`^${ROW}-${ROW}-(\\d{1,3})-(\\d{1,3})$`).exec(s);
  if (m) return { kind: 'bay', r1: m[1], c1: +m[3], r2: m[2], c2: +m[4] };
  // shortcut: hàng số chỉ dùng cho cọc/khoang; dầm hai hàng số trùng dạng dầm dọc nên chỉ nhận hàng chữ.
  m = new RegExp(`^${ROW}-([A-Z]+)-(\\d{1,3})$`).exec(s);
  if (m) return { kind: 'beam', r1: m[1], c1: +m[3], r2: m[2], c2: +m[3] };
  m = new RegExp(`^${ROW}-(\\d{1,3})-(\\d{1,3})$`).exec(s);
  if (m) return { kind: 'beam', r1: m[1], c1: +m[2], r2: m[1], c2: +m[3] };
  m = new RegExp(`^${ROW}-(\\d{1,3})$`).exec(s);
  if (m) return { kind: 'pile', row: m[1], axis: +m[2] };
  return null;
}

const PD_RANGES = { 1: [1, 33], 2: [34, 65], 3: [66, 98], 4: [99, 132], 5: [133, 165] };
function positionPd(vt) {
  const p = parsePosition(vt);
  if (!p) return '';
  const axes = p.kind === 'pile' ? [p.axis] : [p.c1, p.c2];
  for (const axis of axes) {
    for (const [pd, [a, b]] of Object.entries(PD_RANGES)) if (axis >= a && axis <= b) return pd;
  }
  return '';
}
const positionMui = pd => (+pd >= 1 && +pd <= 3 ? '1' : +pd === 4 || +pd === 5 ? '2' : '');

function layoutMap(items) {
  const blocks = new Map();
  (items || []).forEach(it => {
    const khu = String(it.khu == null ? '' : it.khu).trim();
    if (!blocks.has(khu)) {
      blocks.set(khu, {
        khu, label: it.khuLabel || areaLabel(khu), rowSet: new Set(), axisSet: new Set(),
        piles: [], beams: [], bays: [], unplaced: [],
      });
    }
    const b = blocks.get(khu);
    const p = parsePosition(it.vt);
    if (!p) { b.unplaced.push(it); return; }
    if (p.kind === 'pile') {
      b.rowSet.add(p.row); b.axisSet.add(p.axis);
      b.piles.push({ item: it, row: p.row, axis: p.axis });
    } else if (p.kind === 'bay') {
      b.rowSet.add(p.r1); b.rowSet.add(p.r2); b.axisSet.add(p.c1); b.axisSet.add(p.c2);
      b.bays.push({ item: it, r1: p.r1, c1: p.c1, r2: p.r2, c2: p.c2 });
    } else {
      b.rowSet.add(p.r1); b.rowSet.add(p.r2); b.axisSet.add(p.c1); b.axisSet.add(p.c2);
      b.beams.push({ item: it, r1: p.r1, c1: p.c1, r2: p.r2, c2: p.c2 });
    }
  });
  return [...blocks.values()].map(b => {
    const axisNums = [...b.axisSet].sort((a, c) => a - c);
    const axes = axisNums.length
      ? Array.from({ length: axisNums[axisNums.length - 1] - axisNums[0] + 1 }, (_, i) => axisNums[0] + i)
      : [];
    return {
      khu: b.khu, label: b.label,
      rows: [...b.rowSet].sort((x, y) => y.localeCompare(x, 'vi', { numeric: true })), axes,
      piles: b.piles, beams: b.beams, bays: b.bays, unplaced: b.unplaced,
    };
  });
}

// ---------- ảnh hiện trường ----------
function buildPhotos(table) {
  if (!table) return [];
  const h = headerMap(table.headers);
  const ngay = pick(h, ['Ngày']);
  const link = pick(h, ['Link ảnh']);
  const fid = pick(h, ['File ID']);
  const nguoi = pick(h, ['Người tải']);
  const ghichu = pick(h, ['Ghi chú']);
  const id = pick(h, ['ID lần tải']);
  const at = pick(h, ['Thời điểm tải']);
  const huy = pick(h, ['Hủy']);
  const out = [];
  (table.rows || []).forEach(r => {
    const cancel = norm(valueAt(r, huy));
    if (cancel && cancel !== 'khong') return;
    const fileId = valueAt(r, fid), url = valueAt(r, link);
    if (!fileId && !url) return;
    out.push({
      ngay: toIso(valueAt(r, ngay)) || valueAt(r, ngay),
      link: url, fileId, nguoi: valueAt(r, nguoi), ghichu: valueAt(r, ghichu),
      id: valueAt(r, id), at: valueAt(r, at),
    });
  });
  return out;
}

// Nhóm theo ngày, ngày mới nhất trước; trong ngày mới tải trước.
function groupPhotos(photos) {
  const map = new Map();
  (photos || []).forEach(p => {
    const k = p.ngay || '';
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(p);
  });
  return [...map.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([ngay, list]) => ({
      ngay,
      photos: list.map((p, i) => ({ p, i }))
        .sort((a, b) => String(b.p.at || '').localeCompare(String(a.p.at || '')) || b.i - a.i)
        .map(x => x.p),
    }));
}

const photosToday = (photos, today) => (photos || []).filter(p => p.ngay === today).length;

async function loadPhotos(sheetId) {
  try { return buildPhotos(await gviz(sheetId, 'Ảnh')); }
  catch (e) { return []; }
}

// ---------- tổng hợp ----------
const addDays = (iso, n) => {
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const daysBetween = (from, to) => Math.round((new Date(to + 'T00:00:00') - new Date(from + 'T00:00:00')) / 864e5);

function submissions(log, today) {
  const groups = new Map();
  (log || []).forEach((r, i) => {
    const key = r.id || ('row:' + i);
    if (!groups.has(key)) groups.set(key, { id: r.id || '', nguoi: '', ngay: '', at: '', rows: [], sort: '', _i: i });
    const g = groups.get(key);
    g.rows.push(r);
    if (!g.nguoi && r.nguoi) g.nguoi = r.nguoi;
    if (r.ngay && r.ngay > g.ngay) g.ngay = r.ngay;
    const stamp = r.at || r.ngay || '';
    if (stamp > g.sort) g.sort = stamp;
    if (stamp && (!g.at || stamp > g.at)) g.at = stamp;
    g._i = i;
  });
  return [...groups.values()].map(g => {
    const todayFlag = !!today && g.rows.some(r => r.ngay === today || String(r.at || '').slice(0, 10) === today);
    return {
      id: g.id, nguoi: g.nguoi, ngay: g.ngay, at: g.at, rows: g.rows,
      today: todayFlag, sort: g.sort || g.ngay || '', _i: g._i,
    };
  });
}

function latestSubmission(log, today) {
  const list = submissions(log, today);
  list.sort((a, b) => (b.sort || '').localeCompare(a.sort || '') || b._i - a._i);
  return list[0] || null;
}

// Tốc độ 7 ngày so với tốc độ cần để kịp hạn. Không có hạn thì không đoán.
function paceOf(remaining, recent7, daysLeft) {
  const actual = (Number(recent7) || 0) / 7;
  if (remaining <= 0) return { status: 'done', remaining: 0, actual, required: 0, daysNeeded: 0, daysLeft };
  if (daysLeft == null || !Number.isFinite(daysLeft)) {
    return { status: 'no-deadline', remaining, actual, required: null, daysNeeded: null, daysLeft: null };
  }
  const required = daysLeft > 0 ? remaining / daysLeft : Infinity;
  const daysNeeded = actual > 0 ? remaining / actual : Infinity;
  const status = daysLeft <= 0 || actual + 1e-9 < required ? 'late' : 'on-track';
  return { status, remaining, actual, required, daysNeeded, daysLeft };
}

const isExtra = it => !!(it && (it.phatSinh || norm(it.nguon).includes('phat sinh')));
const areaTitle = label => label === 'Cầu chính' ? 'Phân đoạn 2 (Cầu chính)' : label;
const areaRank = label => label === 'Phân đoạn 1' ? 0
  : label === 'Cầu chính' || label === 'Phân đoạn 2' ? 1
    : label === 'Phân đoạn 3' ? 2 : label === 'Bunke' ? 3 : 4;
function areaSummary(its) {
  const map = new Map();
  (its || []).filter(it => !isExtra(it)).forEach(it => {
    const label = it.khuLabel || areaLabel(it.khu);
    if (!map.has(label)) map.set(label, { label, title: areaTitle(label), count: 0, totalSteps: 0, doneSteps: 0, pct: 0 });
    const x = map.get(label);
    const pct = Number.isFinite(it.pct) ? it.pct : ((it.steps || []).length ? (it.level || 0) / it.steps.length : 0);
    x.count++; x.totalSteps += (it.steps || []).length; x.doneSteps += it.level; x.pct += pct;
  });
  return [...map.values()].map(x => ({
    ...x, pct: x.count ? x.pct / x.count : 0,
    complete: x.totalSteps > 0 && x.doneSteps >= x.totalSteps,
  })).sort((a, b) => areaRank(a.label) - areaRank(b.label) || a.label.localeCompare(b.label, 'vi'));
}
// ---------- phân đoạn ----------
function segmentKey(label) {
  const m = /^(?:phan doan|pd)\s*(\d+)$/.exec(norm(label));
  return m ? m[1] : norm(label);
}
function segmentShort(label) {
  return /^\d+$/.test(segmentKey(label)) ? 'PĐ' + segmentKey(label) : String(label || '');
}
const areaList = v => String(v == null ? '' : v).split(';').map(s => s.trim()).filter(Boolean);
const acceptedAreaNames = cfg => areaList(cfgGet(cfg || {}, 'Khu vực đã nghiệm thu'));
const trackedSegment = cfg => String(cfgGet(cfg || {}, 'Phân đoạn đang theo dõi') || '').trim();

// Cọc bunke thuộc phân đoạn chứa tọa độ X của nó trên mặt bằng, không theo khu vực trong Sheet.
function bunkePosition(it, project) {
  const mb = project && project.matBang;
  if (!mb) return null;
  const p = parsePosition(it && it.vt);
  if (!p) return null;
  if (p.kind === 'beam') {
    const a = matBangPile(mb, p.r1, p.c1), b = matBangPile(mb, p.r2, p.c2);
    if (!a || !b || (a.kind !== 'bunke' && b.kind !== 'bunke')) return null;
    return { x: (a.x + b.x) / 2, kind: 'bunke' };
  }
  const xy = matBangPile(mb, p.row, p.axis);
  return xy && xy.kind === 'bunke' ? xy : null;
}
function segmentLabel(it, project) {
  const map = (project && project.khuVucThuoc) || {};
  const raw = String(it && (it.khu || it.khuLabel) || '').trim();
  let target = '';
  Object.keys(map).forEach(k => {
    if (!target && norm(k) === norm(raw)) target = String(map[k] || '');
  });
  if (target) return areaLabel(target);
  const xy = bunkePosition(it, project);
  if (xy) {
    const segs = (project.matBang && project.matBang.phanDoan) || [];
    const hit = segs.find(s => xy.x >= s.x && xy.x < s.x + s.dai)
      || segs.slice().reverse().find(s => xy.x >= s.x && xy.x <= s.x + s.dai);
    if (hit) return areaLabel(hit.ten);
  }
  return (it && it.khuLabel) || areaLabel(it && it.khu);
}
function isAcceptedItem(it, labels, project) {
  if (!labels || !labels.length) return false;
  const seg = segmentLabel(it, project);
  const raw = String(it && (it.khuLabel || it.khu) || '').trim();
  return labels.some(l => segmentKey(l) === segmentKey(seg) || norm(l) === norm(raw) || norm(l) === norm(seg));
}
// Khu vực đã nghiệm thu: mọi bước đã Xong coi như đã nghiệm thu, không cần dòng Nhật ký.
function markAcceptedAreas(its, cfg, project) {
  const labels = acceptedAreaNames(cfg);
  if (!labels.length) return its || [];
  (its || []).forEach(it => {
    if (!isAcceptedItem(it, labels, project)) return;
    it.st.forEach((s, idx) => {
      if (s.done) it.accepted.add(idx);
    });
  });
  return its;
}
// Gom cấu kiện theo phân đoạn; bunke lấy theo tọa độ X trong matBang.
function segmentGroups(items, project, cfg) {
  const map = new Map();
  const labels = acceptedAreaNames(cfg);
  (items || []).forEach(it => {
    const label = segmentLabel(it, project);
    if (!map.has(label)) map.set(label, { label, key: segmentKey(label), items: [] });
    map.get(label).items.push(it);
  });
  return [...map.values()].map(g => {
    const design = g.items.filter(it => !isExtra(it));
    const total = design.reduce((s, it) => s + (it.steps || []).length, 0);
    const done = design.reduce((s, it) => s + Math.min(it.level || 0, (it.steps || []).length), 0);
    return {
      ...g, title: segmentShort(g.label), design,
      bunke: design.filter(it => !!bunkePosition(it, project)),
      accepted: design.length > 0 && design.every(it => isAcceptedItem(it, labels, project)),
      total, done, pct: total ? done / total : 0, complete: total > 0 && done >= total,
    };
  }).sort((a, b) => {
    const na = /^\d+$/.test(a.key) ? +a.key : 999, nb = /^\d+$/.test(b.key) ? +b.key : 999;
    return na - nb || a.label.localeCompare(b.label, 'vi');
  });
}
// URL & Cấu hình thắng; cuối cùng PĐ2, rồi phân đoạn có nhật ký gần nhất.
function pickSegment(groups, requested, preferred) {
  const list = groups || [];
  if (!list.length) return null;
  const find = value => {
    const want = String(value || '').trim();
    if (!want) return null;
    return list.find(g => g.key === segmentKey(want) || norm(g.label) === norm(want) || norm(g.title) === norm(want)) || null;
  };
  const asked = find(requested);
  if (asked) return asked;
  const prefer = find(preferred);
  if (prefer) return prefer;
  const pd2 = list.find(g => g.key === '2');
  if (pd2) return pd2;
  const last = g => g.items.reduce((m, x) => String(x.last || '') > m ? String(x.last || '') : m, '');
  return list.slice().sort((a, b) => last(b).localeCompare(last(a)))[0] || list[0];
}

// Tiền dạng ngắn cho thẻ số; số đầy đủ dùng cho tooltip.
function moneyShort(n) {
  if (n == null || !Number.isFinite(Number(n))) return '—';
  const v = Number(n), abs = Math.abs(v);
  const fmt = x => x.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
  if (abs >= 1e9) return fmt(v / 1e9) + ' tỷ';
  if (abs >= 1e6) return fmt(v / 1e6) + ' triệu';
  if (abs >= 1e3) return fmt(v / 1e3) + ' nghìn';
  return fmt(v) + ' đ';
}
function moneyFull(n) {
  return n == null || !Number.isFinite(Number(n))
    ? 'chưa có' : Number(n).toLocaleString('vi-VN', { maximumFractionDigits: 0 }) + ' đ';
}

const stepIndex = (it, name) => {
  const k = norm(name);
  return (it.steps || []).findIndex(s => norm(s) === k);
};
const passedStep = (it, idx) => idx >= 0 && it.level > idx;
const naturalCode = (a, b) => String(a).localeCompare(String(b), 'vi', { numeric: true });
const uniqueSteps = list => {
  const out = [], seen = new Set();
  list.forEach(it => (it.steps || []).forEach(s => {
    const k = norm(s);
    if (!seen.has(k)) { seen.add(k); out.push(s); }
  }));
  return out;
};

// Bảng màu phân loại cho các bước, cố định theo thứ tự; 9 slot đã qua validate_palette.js.
const STEP_SLOT_MAX = 9;
function stepSlot(name, steps) {
  const i = (steps || []).findIndex(s => norm(s) === norm(name));
  return Math.max(0, Math.min(STEP_SLOT_MAX - 1, i < 0 ? 0 : i));
}
const stepColor = (name, steps) => `var(--stepcat-${stepSlot(name, steps) + 1})`;
const stepInk = (name, steps) => [1, 5, 6, 7, 8].includes(stepSlot(name, steps)) ? 'var(--color-paper)' : 'var(--color-ink)';
const stepColorAt = slot => `var(--stepcat-${Math.max(0, Math.min(STEP_SLOT_MAX - 1, Number(slot) || 0)) + 1})`;
const stepInkAt = slot => [1, 5, 6, 7, 8].includes(Number(slot) || 0) ? 'var(--color-paper)' : 'var(--color-ink)';

// Mốc thống kê trong Cấu hình: "Cọc: Sơn UV; Dầm: Đục BT". Thiếu khóa thì lấy bước đầu và cuối mỗi Loại.
function milestoneSummary(its, cfg) {
  const all = its || [];
  const design = all.filter(it => !isExtra(it));
  const extra = all.filter(isExtra);
  const warnings = [];
  const raw = cfgGet(cfg, 'Mốc thống kê');
  let defs = [];
  if (String(raw || '').trim()) {
    defs = String(raw).split(';').map(s => s.trim()).filter(Boolean).map(entry => {
      const at = entry.indexOf(':');
      if (at < 0) return null;
      return { loai: entry.slice(0, at).trim(), step: entry.slice(at + 1).trim() };
    }).filter(x => x && x.loai && x.step);
  } else {
    const byLoai = new Map();
    design.forEach(it => {
      if (!byLoai.has(it.loai)) byLoai.set(it.loai, []);
      byLoai.get(it.loai).push(it);
    });
    byLoai.forEach((list, loai) => {
      const first = new Map(), last = new Map();
      list.forEach(it => {
        if (!it.steps || !it.steps.length) return;
        first.set(it.steps[0], (first.get(it.steps[0]) || 0) + 1);
        const end = it.steps[it.steps.length - 1];
        last.set(end, (last.get(end) || 0) + 1);
      });
      const most = map => {
        let best = '', n = 0;
        map.forEach((v, k) => { if (v > n) { n = v; best = k; } });
        return best;
      };
      const a = most(first), b = most(last);
      if (a) defs.push({ loai, step: a });
      if (b && b !== a) defs.push({ loai, step: b });
    });
  }

  const seen = new Set();
  const milestones = [];
  defs.forEach(({ loai, step }) => {
    const key = norm(loai) + '|' + norm(step);
    if (seen.has(key)) return;
    seen.add(key);
    const list = design.filter(it => norm(it.loai) === norm(loai));
    if (!list.length) return;
    const has = list.some(it => stepIndex(it, step) >= 0);
    if (!has) { warnings.push(`${loai}: không có bước "${step}" trong tab Công tác.`); return; }
    const done = list.filter(it => passedStep(it, stepIndex(it, step))).length;
    milestones.push({
      loai, step, done, total: list.length, remaining: list.length - done,
    });
  });

  const extraDone = extra.filter(it => it.level > 0 || it.doing.size > 0).length;
  const sentenceParts = milestones.map(m => `${m.loai}: ${m.done}/${m.total} qua ${m.step}`);
  if (extra.length) sentenceParts.push(`Phát sinh đã thi công ${extraDone}/${extra.length}`);
  return {
    milestones,
    extra: { done: extraDone, total: extra.length, remaining: extra.length - extraDone },
    warnings,
    sentence: sentenceParts.join('; ') + (sentenceParts.length ? '.' : ''),
  };
}

// Mỗi nhóm Loại × Nguồn một khối; một bước đã qua tính cả cấu kiện đã qua bước sau.
function stageBars(its) {
  const sections = new Map();
  (its || []).forEach(it => {
    const source = isExtra(it) ? 'Phát sinh' : 'Thiết kế';
    const nhom = String(it.nhom || it.loai || 'Khác').trim();
    const gopTheoLoai = norm(it.loai) === norm('Dầm');
    const key = norm(gopTheoLoai ? it.loai : nhom) + '|' + norm(source);
    if (!sections.has(key)) sections.set(key, {
      loai: it.loai, nhom: gopTheoLoai ? it.loai : nhom, gopTheoLoai, source,
      title: `${gopTheoLoai ? it.loai : nhom} ${source === 'Thiết kế' ? 'thiết kế' : 'phát sinh'}`,
      items: [], steps: [], seen: new Map(),
    });
    const sec = sections.get(key);
    sec.items.push(it);
    (it.steps || []).forEach(s => {
      const suffix = sec.gopTheoLoai ? nhom.slice(String(it.loai || '').length).trim().replace(/^[IVXLCDM\d.]+\s*/i, '') : '';
      const label = suffix ? `${s} (${suffix.toLocaleLowerCase('vi')})` : s;
      const k = norm(label);
      if (!sec.seen.has(k)) {
        const step = { name: label, raw: s, items: [] };
        sec.seen.set(k, step);
        sec.steps.push(step);
      }
      if (!sec.seen.get(k).items.includes(it)) sec.seen.get(k).items.push(it);
    });
  });
  return [...sections.values()].map(sec => {
    const total = sec.items.length;
    const steps = sec.steps.map(({ name, raw, items }) => {
      const done = items.filter(it => passedStep(it, stepIndex(it, raw))).length;
      const doing = items.filter(it => {
        const idx = stepIndex(it, raw);
        return idx >= 0 && it.doing.has(idx) && it.level <= idx;
      }).length;
      return { name, done, doing, total: items.length, remaining: Math.max(0, items.length - done - doing) };
    });
    return {
      loai: sec.loai, nhom: sec.nhom, gopTheoLoai: sec.gopTheoLoai, source: sec.source, title: sec.title, total,
      totalSteps: sec.items.reduce((n, it) => n + (it.steps || []).length, 0),
      completed: sec.items.filter(it => it.level >= it.steps.length).length,
      pct: total ? sec.items.reduce((s, it) => s + it.pct, 0) / total : 0,
      steps,
    };
  }).sort((a, b) => (a.source === b.source
    ? (a.loai === b.loai ? a.nhom.localeCompare(b.nhom, 'vi') : a.loai.localeCompare(b.loai, 'vi'))
    : a.source === 'Thiết kế' ? -1 : 1));
}

// Hạng mục (cùng nhóm với stageBars) có kịp hạn không, để xếp chậm lên trước.
function groupPace(its, today, deadline, cfg, plan) {
  const daysLeft = deadline && today ? daysBetween(today, deadline) : null;
  const start = toIso(cfgGet(cfg || {}, 'Ngày khởi công')) || '';
  const sections = stageBars(its);
  return sections.map(sec => {
    const items = (its || []).filter(it => norm(sec.gopTheoLoai ? it.loai : (it.nhom || it.loai)) === norm(sec.nhom)
      && (isExtra(it) ? 'Phát sinh' : 'Thiết kế') === sec.source);
    const remaining = items.reduce((s, it) => s + Math.max(0, it.steps.length - it.level), 0);
    const from = addDays(today, -6), to = today;
    const recent7 = items.reduce((s, it) => s + it.st.filter(x => !x.chuyen && x.xong >= from && x.xong <= to).length, 0);
    const pace = paceOf(remaining, recent7, daysLeft);
    const planned = sec.source === 'Thiết kế' ? plannedForLoai(start, deadline, today, plan, sec.loai) : null;
    return {
      ...sec, pace,
      status: statusPace(sec.pct, planned, thresholdOf(cfg || {})),
      planned,
    };
  }).sort((a, b) => {
    const rank = x => x.pace.status === 'late' ? 0 : x.pace.status === 'no-deadline' ? 1 : x.pace.status === 'on-track' ? 2 : 3;
    const stateRank = x => ({ slow: 0, none: 1, ontime: 2, fast: 3, done: 4 }[x.status && x.status.key] ?? 5);
    return stateRank(a) - stateRank(b) || rank(a) - rank(b) || a.title.localeCompare(b.title, 'vi');
  });
}

// Nhãn phân loại tách theo loại cấu kiện, để dầm Nhóm I không lẫn với cọc Nhóm I.
function classLabel(it) {
  const pl = String(it && it.phanloai || '').trim() || 'Chưa phân loại';
  const loai = String(it && it.loai || '').trim();
  return loai ? loai + ' ' + pl : pl;
}

function classificationBars(its) {
  const design = (its || []).filter(it => !isExtra(it));
  if (!design.some(it => String(it.phanloai || '').trim())) return [];
  const groups = new Map();
  design.forEach(it => {
    const label = classLabel(it);
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(it);
  });
  const currentOf = it => {
    if (it.level >= it.steps.length) return { name: 'Hoàn thành', idx: it.steps.length };
    if (it.doing.size) {
      const idx = Math.min(...it.doing);
      if (idx >= it.level) return { name: it.steps[idx], idx };
    }
    if (it.level > 0) return { name: it.steps[Math.min(it.level, it.steps.length - 1)], idx: Math.min(it.level, it.steps.length - 1) };
    return { name: 'Chưa làm', idx: 0 };
  };
  return [...groups.entries()].map(([label, items]) => {
    const segs = new Map();
    items.forEach(it => {
      const cur = currentOf(it);
      const key = norm(it.nhom || it.loai) + '|' + norm(cur.name) + '|' + cur.idx;
      if (!segs.has(key)) segs.set(key, { name: cur.name, idx: cur.idx, loai: it.loai, nhom: it.nhom || it.loai, count: 0, done: it.level >= it.steps.length });
      segs.get(key).count++;
    });
    return {
      label, total: items.length, loai: items[0] ? items[0].loai : '',
      steps: uniqueSteps(items),
      stepCount: Math.max(1, ...items.map(it => (it.steps || []).length)),
      segments: [...segs.values()].sort((a, b) => a.nhom.localeCompare(b.nhom, 'vi') || a.idx - b.idx || a.name.localeCompare(b.name, 'vi')),
    };
  }).sort((a, b) => a.label.localeCompare(b.label, 'vi', { numeric: true }));
}

function doingTasks(its) {
  const groups = new Map();
  (its || []).forEach(it => {
    (it.steps || []).forEach((name, idx) => {
      if (!it.doing.has(idx) || it.done.has(idx)) return;
      const key = norm(name);
      if (!groups.has(key)) groups.set(key, { ten: name, codes: [], items: [] });
      groups.get(key).codes.push(it.ma);
      groups.get(key).items.push(it);
    });
  });
  return [...groups.values()].map(g => ({
    ten: g.ten,
    codes: [...new Set(g.codes)].sort(naturalCode),
    count: new Set(g.codes).size,
    phatSinh: g.items.filter(isExtra).length,
    items: g.items,
  })).sort((a, b) => b.count - a.count || a.ten.localeCompare(b.ten, 'vi'));
}

function waitingAcceptance(its) {
  const groups = new Map();
  (its || []).forEach(it => {
    (it.steps || []).forEach((name, idx) => {
      if (!it.done.has(idx) || it.accepted.has(idx)) return;
      const key = norm(name);
      if (!groups.has(key)) groups.set(key, { ten: name, codes: [], items: [] });
      groups.get(key).codes.push(it.ma);
      groups.get(key).items.push(it);
    });
  });
  return [...groups.values()].map(g => ({
    ten: g.ten,
    codes: [...new Set(g.codes)].sort(naturalCode),
    count: new Set(g.codes).size,
    phatSinh: g.items.filter(isExtra).length,
    items: g.items,
  })).sort((a, b) => b.count - a.count || a.ten.localeCompare(b.ten, 'vi'));
}

function dailyByTask(its, today, days) {
  const n = days || 14;
  const dates = Array.from({ length: n }, (_, i) => addDays(today, i - n + 1));
  const rows = new Map();
  const extra = new Set((its || []).filter(isExtra).map(it => norm(it.ma)));
  (its || []).forEach(it => {
    (it.steps || []).forEach((name, idx) => {
      const s = it.st[idx];
      if (!s || !s.done || !s.xong || s.chuyen || !dates.includes(s.xong)) return;
      const key = norm(name);
      if (!rows.has(key)) rows.set(key, { ten: name, cells: new Map() });
      const row = rows.get(key);
      if (!row.cells.has(s.xong)) row.cells.set(s.xong, []);
      row.cells.get(s.xong).push(it.ma);
    });
  });
  const out = [...rows.values()].map(r => {
    const cells = dates.map(date => {
      const codes = [...new Set(r.cells.get(date) || [])].sort(naturalCode);
      return { date, codes, extra: codes.filter(ma => extra.has(norm(ma))).length };
    });
    return { ten: r.ten, cells, total: cells.reduce((s, c) => s + c.codes.length, 0) };
  }).sort((a, b) => b.total - a.total || a.ten.localeCompare(b.ten, 'vi'));
  const dayTotals = dates.map((_, i) => out.reduce((s, r) => s + r.cells[i].codes.length, 0));
  return {
    dates, rows: out,
    max: Math.max(1, ...out.flatMap(r => r.cells.map(c => c.codes.length))),
    dayTotals,
    grandTotal: dayTotals.reduce((s, n) => s + n, 0),
  };
}

function summarize(items, log, cfg, today, project) {
  const its = markAcceptedAreas(derive(items, log), cfg, project);
  const design = its.filter(it => !isExtra(it));
  const extra = its.filter(isExtra);
  const scope = design.length ? design : its;
  const totalSteps = scope.reduce((s, it) => s + it.steps.length, 0);
  const doneSteps = scope.reduce((s, it) => s + it.level, 0);
  const pct = scope.length ? scope.reduce((s, it) => s + it.pct, 0) / scope.length : 0;
  const accepted = its.reduce((s, it) => s + it.accepted.size, 0);
  const bbnt = [...new Set(its.flatMap(it => [...it.bbnt]))];
  const deadline = toIso(cfgGet(cfg, 'Hạn hoàn thành')) || cfgGet(cfg, 'Hạn hoàn thành');
  const start = toIso(cfgGet(cfg, 'Ngày khởi công')) || cfgGet(cfg, 'Ngày khởi công');
  const daysLeft = deadline && today ? daysBetween(today, deadline) : null;

  const daily = new Map();
  its.forEach(it => it.st.forEach(s => {
    if (s.xong && !s.chuyen) daily.set(s.xong, (daily.get(s.xong) || 0) + 1);
  }));
  const daily14 = Array.from({ length: 14 }, (_, i) => {
    const date = addDays(today, i - 13);
    return { date, count: daily.get(date) || 0 };
  });
  const speed7 = daily14.slice(-7).reduce((s, d) => s + d.count, 0) / 7;
  const remaining = Math.max(0, totalSteps - doneSteps);
  const pace = paceOf(remaining, speed7 * 7, daysLeft);
  const behind = pace.status === 'late';

  return {
    items: its, design, extra, totalSteps, doneSteps, pct,
    deadline, start, daysLeft, behind, pace, speed7, daily14, accepted, bbnt,
    latest: latestSubmission(log, today), cfg,
  };
}

// ---------- bộ đọc tin nhắn ----------
// [regex trên chữ đã bỏ dấu, mã gợi ý]. Thứ tự quyết định khi trùng vị trí.
const TASK_ALIASES = [
  [/\b(?:hoan thanh toan bo|xong toan bo|hoan thanh)\b/g, 'all'],
  [/\bthao(?: do)?(?: van)?(?: khuon)?\b/g, 'thaovk'],
  [/\b(?:quet|lan) (?:keo )?epoxy bao ve\b|\bepoxy bao ve\b|\bbao ve\b/g, 'epoxybv'],
  [/\bdao bun\b/g, 'daobun'],
  [/\bbom keo(?: vet nut)?\b|\bvet nut\b/g, 'bomkeo'],
  [/\b(?:quet|lan) (?:keo )?epoxy(?: bao ve)?\b|\bepoxy\b/g, 'epoxy'],
  [/\b(?:noi tam )?vo(?: composite)?\b|\bcomposite\b|\bboc vo\b/g, 'vo'],
  [/\b(?:van khuon|bit day|coppha)\b/g, 'vankhuon'],
  [/\b(?:bom|do) vua\b|\bvua\b/g, 'vua'],
  [/\btram(?: dau coc| va)?\b/g, 'tram'],
  [/\b(?:dan )?soi(?: carbon|cacbon| thuy tinh)?\b|\bcarbon\b|\bcacbon\b/g, 'soi'],
  [/\b(?:son uv|son|uv)\b/g, 'son'],
  [/\b(?:do be tong|do bt|be tong|bt)\b/g, 'betong'],
  [/\bduc\b/g, 'duc'],
  [/\bmai(?: ve sinh| hoan thien)?\b/g, 'mai'],
  [/\b(?:quet|lan) keo(?: epoxy)?\b|\bkeo\b|\bphun cat\b|\bxoa cat\b|\brac cat\b/g, 'keo'],
  [/\bcot thep\b|\bthep\b/g, 'thep'],
];

const HINT_LABEL = {
  all: 'hoàn thành toàn bộ', daobun: 'đào bùn', duc: 'đục', mai: 'mài', keo: 'quét keo',
  epoxy: 'epoxy', epoxybv: 'epoxy bảo vệ', bomkeo: 'bơm keo', vo: 'vỏ composite',
  vankhuon: 'ván khuôn', thaovk: 'tháo ván khuôn', vua: 'vữa',
  tram: 'trám', soi: 'dán sợi', son: 'sơn', thep: 'cốt thép', betong: 'đổ bê tông',
};

const STEP_MATCH = {
  daobun: /\bdao bun\b/,
  bomkeo: /\bbom keo\b|\bvet nut\b/,
  epoxy: /\b(?:quet|lan)\b.*\bepoxy\b|\bepoxy\b/,
  epoxybv: /\bepoxy bao ve\b|\bbao ve\b/,
  vo: /\bvo\b|\bcomposite\b/,
  vankhuon: /\bvan khuon\b|\bbit day\b/,
  thaovk: /\bthao\b.*\bvan khuon\b|\bthao van khuon\b/,
  vua: /\bvua\b/,
  tram: /\btram\b/,
  soi: /\bsoi\b|\bcarbon\b/,
  son: /\bson\b|\buv\b/,
  duc: /\bduc\b/,
  mai: /\bmai\b/,
  keo: /\b(?:quet|lan)\b.*\b(?:keo|epoxy)\b|\bkeo\b|\bphun cat\b|\bxoa cat\b|\brac cat\b/,
  thep: /\bcot thep\b|\bthep\b/,
  betong: /\bdo be tong\b|\bdo bt\b|\bduc bt\b/,
};

function findHits(t) {
  const hits = [];
  TASK_ALIASES.forEach(([re, hint], order) => {
    for (const m of t.matchAll(re)) hits.push({ s: m.index, e: m.index + m[0].length, hint, order });
  });
  hits.sort((a, b) => a.s - b.s || (b.e - b.s) - (a.e - a.s) || a.order - b.order);
  const out = [];
  let end = -1;
  for (const h of hits) {
    if (h.s < end) continue;
    const prev = out[out.length - 1];
    // "đục bê tông" là một công tác, không phải đục + đổ bê tông
    if (prev && prev.hint === 'duc' && h.hint === 'betong' && /^[\s,;]*$/.test(t.slice(prev.e, h.s))) continue;
    out.push(h); end = h.e;
  }
  return out;
}

function matchSteps(steps, hint) {
  const re = STEP_MATCH[hint];
  if (!re) return [];
  let idx = steps.map((n, i) => (re.test(norm(n)) ? i : -1)).filter(i => i >= 0);
  // "keo"/"epoxy" ưu tiên bước quét/lăn khi nhóm có cả bơm keo
  if ((hint === 'keo' || hint === 'epoxy') && idx.length > 1) {
    const q = idx.filter(i => /\b(?:quet|lan)\b/.test(norm(steps[i])));
    if (q.length) idx = q;
  }
  // "bê tông" ưu tiên bước đổ bê tông nếu nhóm có cả đục BT
  if (hint === 'betong' && idx.length > 1) {
    const q = idx.filter(i => /\b(?:do be tong|do bt)\b/.test(norm(steps[i])));
    if (q.length) idx = q;
  }
  // "dán sợi" không chọn nhầm bước "Mài vệ sinh trước dán sợi"
  if (hint === 'soi' && idx.length > 1) {
    const q = idx.filter(i => {
      const n = norm(steps[i]);
      return !/\bmai\b/.test(n) && (/(^| )dan (?:soi|vai)\b/.test(n) || /\b(?:carbon|cacbon|thuy tinh)\b/.test(n));
    });
    if (q.length) idx = q;
  }
  // "epoxy" chung không chọn nhầm bước "epoxy bảo vệ"
  if (hint === 'epoxy' && idx.length > 1) {
    const q = idx.filter(i => !/\bbao ve\b/.test(norm(steps[i])));
    if (q.length) idx = q;
  }
  // "ván khuôn" chung ưu tiên bước lắp, không chọn nhầm bước tháo
  if (hint === 'vankhuon' && idx.length > 1) {
    const q = idx.filter(i => !/\bthao\b/.test(norm(steps[i])));
    if (q.length) idx = q;
  }
  return idx;
}

const resolveHint = (steps, hint) => {
  if (hint === 'all') return ALL;
  const i = matchSteps(steps || [], hint)[0];
  return i == null ? '' : steps[i];
};

const CODE_RE = /\b(?:[a-z]{1,3}-[a-z]{1,3}-\d{1,3}|[a-z]{1,3}(?:-\d{1,3}){1,2}(?:-[a-z])?|[a-z]{1,3}\d{1,3}[a-z]?(?:-[a-z])?)\b/g;
const tokenize = seg => [...String(seg || '').matchAll(CODE_RE)].map(m => m[0]);

function inferLoai(ma) {
  const s = String(ma || '').toUpperCase();
  const p = parsePosition(s);
  if (p && p.kind === 'beam') return 'Dầm';
  if (/^DT/.test(s)) return 'Đệm tàu';
  if (/-B$/.test(s)) return 'Bản';
  if (/^[HL]/.test(s)) return 'Dầm';
  return 'Cọc';
}

// text: tin nhắn; items: danh mục (có steps); today: yyyy-mm-dd; state: progressState().
// Trả về {date, rows:[{ma,loai,nhom,vt,ten,tt,bbnt,known,warn}], warnings:[], errors:[]}
function parseMessage(text, items, today, state) {
  const warnings = [], errors = [], rows = [], st = state || new Map();
  let t = ' ' + norm(text) + ' ';
  let date = '';

  t = t.replace(/(?:ngay\s*)?\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/g, (m, d, mo, y) => {
    if (!date && +mo >= 1 && +mo <= 12 && +d >= 1 && +d <= 31) {
      date = `${y ? (y.length === 2 ? '20' + y : y) : today.slice(0, 4)}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
    return ' ';
  });
  if (!date && /\bhom qua\b/.test(t)) {
    const d = new Date(today + 'T00:00:00');
    d.setDate(d.getDate() - 1);
    date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  date = date || today;

  let ntNo = '', isNT = false;
  t = t.replace(/\b(?:bb\s*)?nt\s*[-.#:]?\s*(\d{1,4})\b/g, (m, n) => {
    isNT = true;
    if (!ntNo) ntNo = 'NT-' + n;
    return ' ';
  });
  if (/\bnghiem thu\b/.test(t)) { isNT = true; t = t.replace(/\bnghiem thu\b/g, ' '); }
  if (isNT && !ntNo) warnings.push('Nghiệm thu nhưng thiếu số BBNT.');

  t = t.replace(/[,;:+&\n\r\t()]/g, ' ').replace(/\s*(?:->|~|–|—)\s*/g, ' - ').replace(/\s+/g, ' ').trim();

  const byMa = new Map(items.map(it => [norm(it.ma), it]));
  const byVt = new Map();
  items.forEach(it => {
    if (!it.vt) return;
    const k = norm(it.vt);
    if (!byVt.has(k)) byVt.set(k, []);
    byVt.get(k).push(it);
  });

  function codesIn(seg) {
    return tokenize(seg).map(raw => {
      const key = norm(raw);
      const it = byMa.get(key);
      if (it) return { it, ma: it.ma, vt: it.vt };
      const vs = byVt.get(key) || [];
      if (vs.length === 1) return { it: vs[0], ma: vs[0].ma, vt: vs[0].vt };
      if (vs.length > 1) {
        warnings.push(`Vị trí ${raw.toUpperCase()} trùng ${vs.map(x => x.ma).join(', ')}, hãy gõ mã cấu kiện.`);
        return null;
      }
      const ma = raw.toUpperCase();
      return { it: null, ma, vt: parsePosition(raw) ? ma : '', loai: inferLoai(ma) };
    }).filter(Boolean);
  }

  function add(codes, hints, tt) {
    const nt = isNT, bbnt = isNT ? ntNo : '';
    const seen = new Set();
    codes.forEach(c => {
      hints.forEach(h => {
        const hint = h.hint;
        let ma, loai, nhom, vt, ten, idx = -1, warn = '';
        if (c.it) {
          ma = c.it.ma; vt = c.it.vt; loai = c.it.loai; nhom = c.it.nhom;
          if (hint === 'all') { idx = c.it.steps.length - 1; ten = ALL; }
          else {
            const found = matchSteps(c.it.steps, hint);
            if (!found.length) {
              warnings.push(`${ma}: "${HINT_LABEL[hint]}" không thuộc nhóm ${nhom}.`);
              return;
            }
            idx = found[0]; ten = c.it.steps[idx];
          }
          const s = st.get(norm(ma));
          if (s) {
            if (nt) {
              if (hint === 'all' && s.level < c.it.steps.length) warn = 'chưa ghi xong toàn bộ';
              else if (hint !== 'all' && s.level <= idx) warn = 'chưa ghi thi công xong bước này';
            } else if (s.level > idx) warn = 'đã xong rồi';
            else if (idx > s.level) warn = `chưa xong bước trước (${c.it.steps[idx - 1]})`;
          }
        } else {
          ma = c.ma; vt = c.vt || ''; loai = c.loai; nhom = '';
          ten = hint === 'all' ? ALL : HINT_LABEL[hint];
        }
        const key = ma + '|' + (hint === 'all' ? 'all' : idx >= 0 ? idx : hint);
        if (seen.has(key)) return;
        seen.add(key);
        rows.push({ ma, loai, nhom, vt, idx, ten, hint, tt, bbnt, known: !!c.it, warn });
      });
    });
  }

  const hits = findHits(t);
  if (!hits.length) {
    if (isNT) {
      errors.push('Nghiệm thu phải kèm công tác, ví dụ: nghiệm thu bọc vỏ NT-31 C64 C65.');
      return { date, rows, warnings, errors };
    }
    warnings.push('Không thấy tên công tác nào (đục, quét keo, vỏ composite, ván khuôn, vữa, trám, dán sợi, sơn…).');
    return { date, rows, warnings, errors };
  }

  if (codesIn(t.slice(0, hits[0].s)).length) {
    warnings.push('Có mã viết trước tên công tác, hãy viết công tác trước: "đục C64, C65".');
  }

  let pending = [], chainStart = 0, pendingStart = false;
  const START = /\b(?:bat dau|dang lam|dang thi cong)\b/;
  hits.forEach((k, i) => {
    const lead = t.slice(i === 0 ? 0 : hits[i - 1].e, k.s);
    if (!pending.length) { chainStart = i === 0 ? 0 : hits[i - 1].e; pendingStart = false; }
    if (START.test(lead)) pendingStart = true;
    pending.push(k);
    const nextStart = i + 1 < hits.length ? hits[i + 1].s : t.length;
    const codes = codesIn(t.slice(k.e, nextStart));
    if (!codes.length && i + 1 < hits.length) return; // công tác chưa có mã: gộp với công tác kế tiếp
    const chain = t.slice(chainStart, nextStart).trim();
    const batch = pending;
    pending = [];
    if (!codes.length) { warnings.push(`"${chain}": chưa có mã cấu kiện.`); return; }
    add(codes, batch, isNT ? 'Nghiệm thu' : pendingStart ? 'Đang làm' : 'Xong');
  });
  return { date, rows, warnings, errors };
}

// ---------- projects.json ----------
function normalizeProjects(raw) {
  if (Array.isArray(raw)) return { script: '', projects: raw };
  return {
    script: String(raw && raw.script || '').trim(),
    projects: Array.isArray(raw && raw.projects) ? raw.projects : [],
  };
}

function resolveProject(projects, search) {
  const p = typeof search === 'string' ? new URLSearchParams(search) : search;
  const sheet = String(p && p.get ? p.get('sheet') || '' : '').trim();
  const slug = String(p && p.get ? p.get('p') || '' : '').trim();
  const found = (projects || []).find(x => x.slug === slug) || null;
  if (sheet) return { ...(found || {}), sheet, slug: found ? found.slug : '', direct: !found, ten: found ? found.ten : '' };
  if (found) return { ...found, direct: false };
  return null;
}

function pageHref(page, project) {
  if (!project) return page;
  if (project.slug && !project.direct) return `${page}?p=${encodeURIComponent(project.slug)}`;
  if (project.sheet) return `${page}?sheet=${encodeURIComponent(project.sheet)}`;
  return page;
}

// Thứ tự URL Apps Script dùng chung cho mọi trang.
function apiUrlFor(project, sharedScript, cfg) {
  const own = String(project && project.script || '').trim();
  if (own) return own;
  const shared = String(sharedScript || '').trim();
  if (shared) return shared;
  return String(cfgGet(cfg || {}, 'Link Apps Script') || '').trim();
}

async function loadProjects() {
  const res = await fetch('projects.json', { cache: 'no-store' });
  if (!res.ok) throw new Error('Không đọc được projects.json');
  return normalizeProjects(await res.json());
}

// ---------- báo cáo ngày ----------
const REPORT_NUMERIC = ['Lái xe', 'Bảo vệ', 'Công nhân'];

// Đọc theo tên cột. Mọi cột số nằm giữa Kỹ thuật và Việc khác đều là một loại nhân lực.
function dailyReportColumns(table) {
  if (!table) return null;
  const h = headerMap(table.headers);
  const ky = pick(h, ['Kỹ thuật']);
  const other = pick(h, ['Việc khác']);
  const stopAt = [other, pick(h, ['Dự kiến'])].filter(i => i >= 0);
  const start = ky >= 0 ? ky : 1;
  const end = stopAt.length ? Math.min(...stopAt) : (table.headers || []).length;
  const numeric = [];
  for (let i = start + 1; i < end; i++) {
    const name = String((table.headers || [])[i] || '').trim();
    if (name && norm(name) !== norm('Việc khác')) numeric.push({ name, i });
  }
  if (!numeric.length) REPORT_NUMERIC.forEach(name => numeric.push({ name, i: -1 }));
  return {
    h, ngay: pick(h, ['Ngày']), cht: pick(h, ['CHT']), kyThuat: ky,
    viecKhac: other, duKien: pick(h, ['Dự kiến']), nguoi: pick(h, ['Người nhập']),
    id: pick(h, ['ID lần nhập']), at: pick(h, ['Thời điểm nhập']), huy: pick(h, ['Hủy']),
    numeric,
  };
}

function buildDailyReports(table) {
  const c = dailyReportColumns(table);
  if (!c) return [];
  const out = [];
  (table.rows || []).forEach((r, i) => {
    const cancel = norm(valueAt(r, c.huy));
    if (cancel && cancel !== 'khong') return;
    const ngay = toIso(valueAt(r, c.ngay)) || valueAt(r, c.ngay);
    if (!ngay) return;
    const people = {};
    c.numeric.forEach(t => { people[t.name] = Number(valueAt(r, t.i)) || 0; });
    out.push({
      ngay, cht: valueAt(r, c.cht), kyThuat: valueAt(r, c.kyThuat),
      people, viecKhac: valueAt(r, c.viecKhac), duKien: valueAt(r, c.duKien),
      nguoi: valueAt(r, c.nguoi), id: valueAt(r, c.id), at: valueAt(r, c.at),
      _i: i,
    });
  });
  return out;
}

const reportSort = r => [r.at || '', r.ngay || '', r._i || 0];
function latestReport(reports) {
  return (reports || []).slice().sort((a, b) => {
    const x = reportSort(a), y = reportSort(b);
    return y[0].localeCompare(x[0]) || y[1].localeCompare(x[1]) || y[2] - x[2];
  })[0] || null;
}
const reportForDate = (reports, date) => latestReport((reports || []).filter(r => r.ngay === date));

function reportTypes(table) {
  const c = dailyReportColumns(table);
  return c ? c.numeric.map(t => t.name) : REPORT_NUMERIC.slice();
}

function reportPeople(report) {
  const text = s => String(s || '').split(/[,;]+/).map(x => x.trim()).filter(Boolean);
  const cht = text(report && report.cht), ky = text(report && report.kyThuat);
  const out = [
    { label: 'CHT', value: cht.join(', ') || '0', count: cht.length },
    { label: 'Kỹ thuật', value: ky.join(', ') || '0', count: ky.length },
  ];
  const people = (report && report.people) || {};
  const labels = REPORT_NUMERIC.concat(Object.keys(people).filter(k => !REPORT_NUMERIC.some(n => norm(n) === norm(k))));
  labels.forEach(label => {
    const key = Object.keys(people).find(k => norm(k) === norm(label)) || label;
    out.push({ label, value: String(Number(people[key]) || 0), count: Number(people[key]) || 0 });
  });
  return out;
}
const reportTotal = report => reportPeople(report).reduce((s, p) => s + p.count, 0);

function reportForDisplay(report, types) {
  const list = types && types.length ? types : REPORT_NUMERIC;
  const people = (report && report.people) || {};
  return list.map(label => ({ label, value: Number(people[label]) || 0 }));
}

function parseLines(text) {
  return String(text || '').split(/\r?\n/).map(s => s.replace(/^\s*[-*]\s*/, '').trim()).filter(Boolean);
}

const zaloDate = iso => {
  if (!iso) return '';
  const p = String(iso).split('-');
  return p.length === 3 ? `${+p[2]}/${+p[1]}/${p[0]}` : String(iso);
};
const nextDay = iso => iso ? addDays(iso, 1) : '';

// Công việc thực hiện trong ngày, gom theo công tác, kèm mã.
function dailyWorkSummary(items, log, date) {
  const byMa = new Map((items || []).map(it => [norm(it.ma), it]));
  const state = progressState(items, log);
  const groups = new Map();
  (log || []).forEach(r => {
    if (r.ngay !== date) return;
    const tt = norm(r.huy ? 'huy' : r.tt);
    if (r.huy && norm(r.huy) !== 'khong') return;
    if (tt !== 'xong' && tt !== 'dang lam' && tt !== 'bat dau') return;
    const ten = String(r.ten || '').trim();
    if (!ten) return;
    const key = norm(ten);
    if (!groups.has(key)) groups.set(key, { ten, codes: new Set(), loai: new Map() });
    const g = groups.get(key);
    String(r.ma || '').split(/[,;\n]+/).map(s => s.trim()).filter(Boolean).forEach(ma => {
      if (g.codes.has(ma)) return;
      g.codes.add(ma);
      const it = byMa.get(norm(ma));
      const loai = it ? it.loai : inferLoai(ma);
      g.loai.set(loai, (g.loai.get(loai) || 0) + 1);
    });
  });
  return [...groups.values()].map(g => {
    const codes = [...g.codes].sort(naturalCode);
    const unit = [...g.loai.entries()].map(([loai, n]) => `${n} ${unitOf(loai)}`).join(', ');
    let done = 0, doing = 0, total = 0;
    codes.forEach(ma => {
      const it = byMa.get(norm(ma)), s = state.get(norm(ma));
      if (!it || !s) return;
      const idx = stepIndex(it, g.ten);
      if (idx < 0) return;
      total++;
      if (s.done.has(idx) || s.level > idx) done++;
      else if (s.doing.has(idx)) doing++;
    });
    return {
      ten: g.ten, codes, count: codes.length, done, doing, total,
      pct: total ? done / total : 0,
      text: `${g.ten}: ${codes.join(', ')}${unit ? ` (${unit})` : ''}`,
    };
  }).sort((a, b) => a.ten.localeCompare(b.ten, 'vi'));
}

const unitOf = loai => {
  const k = norm(loai);
  if (k === 'coc') return 'cọc';
  if (k === 'dam') return 'dầm';
  if (k === 'ban') return 'bản';
  if (k.includes('dem tau')) return 'đệm tàu';
  return 'cấu kiện';
};

function buildZaloText({ ten, ngay, report, work, other, plan, photoUrl }) {
  const name = String(ten || 'Công trình').trim();
  const date = ngay || (report && report.ngay) || '';
  const lines = [`Báo cáo công việc ${name} ${zaloDate(date)}`, '1. Nhân lực:'];
  reportPeople(report).forEach(p => {
    const sep = p.label === 'CHT' || p.label === 'Bảo vệ' ? ' : ' : ': ';
    lines.push(`- ${p.label}${sep}${p.value}`);
  });
  lines.push('2. Công việc thực hiện');
  const done = (work || []).map(x => typeof x === 'string' ? x : x.text).filter(Boolean)
    .concat(parseLines(other));
  if (done.length) done.forEach(x => lines.push(`- ${x}`));
  else lines.push('- Không có');
  const planLines = parseLines(plan);
  lines.push(`Dự kiến công việc ngày ${zaloDate(nextDay(date))}`);
  if (planLines.length) planLines.forEach(x => lines.push(`- ${x}`));
  else lines.push('- Không có');
  if (photoUrl) lines.push(`Ảnh hiện trường: ${photoUrl}`);
  return lines.join('\n');
}

// ---------- kế hoạch ----------
function planPoints(table) {
  if (!table) return [];
  const h = headerMap(table.headers);
  const ngay = pick(h, ['Ngày']);
  const pct = pick(h, ['% kế hoạch lũy kế', '% kế hoạch', 'Kế hoạch']);
  if (ngay < 0 || pct < 0) return [];
  return (table.rows || []).map(r => {
    const date = toIso(valueAt(r, ngay));
    const raw = String(valueAt(r, pct)).trim();
    let p = Number(raw.replace('%', '').replace(',', '.'));
    if (!date || raw === '' || !Number.isFinite(p)) return null;
    if (raw.includes('%') || p > 1) p /= 100;
    return { ngay: date, pct: Math.max(0, Math.min(1, p)) };
  }).filter(Boolean).sort((a, b) => a.ngay.localeCompare(b.ngay));
}

// Cột % trong tab Kế hoạch; đọc được cả 50 và 50%.
function planColumnPoints(table, ngay, col) {
  if (!table || ngay < 0 || col < 0) return [];
  return (table.rows || []).map(r => {
    const date = toIso(valueAt(r, ngay));
    const raw = String(valueAt(r, col)).trim();
    let p = Number(raw.replace('%', '').replace(',', '.'));
    if (!date || raw === '' || !Number.isFinite(p)) return null;
    if (raw.includes('%') || p > 1) p /= 100;
    return { ngay: date, pct: Math.max(0, Math.min(1, p)) };
  }).filter(Boolean).sort((a, b) => a.ngay.localeCompare(b.ngay));
}
function planColumns(table) {
  const out = new Map();
  if (!table || !table.headers) return out;
  const h = headerMap(table.headers);
  const ngay = pick(h, ['Ngày']);
  if (ngay < 0) return out;
  (table.headers || []).forEach((name, i) => {
    if (i === ngay) return;
    const key = norm(name);
    if (!key || key === 'ngay') return;
    const points = planColumnPoints(table, ngay, i);
    if (points.length) out.set(key, points);
  });
  return out;
}
function planData(plan) {
  if (!plan) return { points: [], columns: new Map() };
  if (Array.isArray(plan)) return { points: plan, columns: new Map() };
  if (plan.points && plan.columns) return plan;
  return { points: planPoints(plan), columns: planColumns(plan) };
}
function percentAtPoints(points, today) {
  if (!points.length) return null;
  if (today <= points[0].ngay) return points[0].pct;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    if (today <= b.ngay) {
      const span = daysBetween(a.ngay, b.ngay);
      return span ? a.pct + (b.pct - a.pct) * daysBetween(a.ngay, today) / span : b.pct;
    }
  }
  return points[points.length - 1].pct;
}
// % kế hoạch: theo tab Kế hoạch nếu có, không thì nội suy tuyến tính. Thiếu mốc thì null.
function plannedPercent(start, deadline, today, plan) {
  const points = planData(plan).points;
  if (points.length) return percentAtPoints(points, today);
  const from = toIso(start) || start, to = toIso(deadline) || deadline;
  if (!from || !to) return null;
  if (today <= from) return 0;
  if (today >= to) return 1;
  const total = daysBetween(from, to);
  return total > 0 ? Math.max(0, Math.min(1, daysBetween(from, today) / total)) : 1;
}
function plannedForLoai(start, deadline, today, plan, loai) {
  const data = planData(plan);
  const key = [...data.columns.keys()].find(k => k === norm(loai));
  if (key) return percentAtPoints(data.columns.get(key), today);
  return plannedPercent(start, deadline, today, data);
}

// ---------- hạng mục thủ công, khối lượng cấu kiện ----------
function buildManualProgress(table) {
  if (!table) return [];
  const h = headerMap(table.headers);
  const ten = pick(h, ['Hạng mục', 'Hạng mục thủ công']);
  const pct = pick(h, ['% đã làm', '%', 'Phần trăm']);
  if (ten < 0 || pct < 0) return [];
  const out = [];
  (table.rows || []).forEach((r, i) => {
    const cancel = norm(valueAt(r, pick(h, ['Hủy'])));
    if (cancel && cancel !== 'khong') return;
    const hangMuc = valueAt(r, ten);
    const rawPct = valueAt(r, pct);
    const p = Number(String(rawPct).replace('%', '').replace(',', '.'));
    if (!hangMuc || rawPct === '' || !Number.isFinite(p)) return;
    out.push({
      hangMuc, pct: Math.max(0, Math.min(100, p)), ngay: toIso(valueAt(r, pick(h, ['Ngày']))),
      nguoi: valueAt(r, pick(h, ['Người nhập'])), id: valueAt(r, pick(h, ['ID lần nhập'])),
      at: valueAt(r, pick(h, ['Thời điểm nhập'])), _i: i,
    });
  });
  return out;
}
function latestManualProgress(list) {
  const map = new Map();
  (list || []).forEach(r => {
    const key = norm(r.hangMuc);
    const old = map.get(key);
    const a = String(r.at || r.ngay || ''), b = old ? String(old.at || old.ngay || '') : '';
    if (!old || a > b || (a === b && (r._i || 0) > (old._i || 0))) map.set(key, r);
  });
  return map;
}

function quantityMap(table) {
  const map = new Map();
  map.hasEstimate = false;
  if (!table) return map;
  const h = headerMap(table.headers);
  const ma = pick(h, ['Mã']), stt = pick(h, ['STT dự toán']);
  const ct = pick(h, ['Công tác']), kl = pick(h, ['Khối lượng']), dv = pick(h, ['Đơn vị']);
  if (ma < 0 || ct < 0 || kl < 0) return map;
  (table.rows || []).forEach(r => {
    const code = valueAt(r, ma), task = valueAt(r, ct), raw = valueAt(r, kl);
    const estimate = stt >= 0 ? norm(valueAt(r, stt)).replace(/\.0+$/, '') : '';
    const unit = dv >= 0 ? norm(valueAt(r, dv)) : '';
    const qty = typeof raw === 'number' ? raw : Number(String(raw).replace(',', '.'));
    if (!code || !task || raw === '' || !Number.isFinite(qty) || qty < 0) return;
    const key = estimate
      ? norm(code) + '|#|' + estimate + '|' + unit
      : norm(code) + '|legacy|' + norm(task) + '|' + unit;
    if (estimate) map.hasEstimate = true;
    map.set(key, qty);
  });
  return map;
}

// ---------- giá trị thực hiện so với dự toán ----------
const budgetVal = (row, names) => {
  for (const n of names) {
    if (row && row[n] != null && row[n] !== '') return row[n];
    const k = Object.keys(row || {}).find(x => norm(x) === norm(n));
    if (k && row[k] != null && row[k] !== '') return row[k];
  }
  return '';
};
const budgetNum = (row, names) => {
  const raw = budgetVal(row, names);
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  const v = String(raw).trim().replace(/\./g, '').replace(',', '.');
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

function valueProgress(items, log, budget, opts) {
  const its = log ? derive(items, log) : (items || []);
  const rows = Array.isArray(budget) ? budget : (budget && budget.rows) || [];
  const heSo = (budget && budget.heSo) || (opts && opts.heSo) || {};
  const hasHeSo = names => budgetVal(heSo, names) !== '';
  const heSoNum = (names, fallback) => {
    const v = budgetVal(heSo, names);
    return v === '' ? fallback : (Number(v) || fallback);
  };
  const truocThue = heSoNum(['truocThue', 'Hệ số trước thuế'], 1);
  const hopDongSet = hasHeSo(['hopDong', 'Hệ số hợp đồng']);
  const hopDongFactor = hopDongSet ? heSoNum(['hopDong', 'Hệ số hợp đồng'], 1) : 1;
  const contractRaw = heSoNum(['giaTriHopDong', 'Giá trị hợp đồng'], 0);
  const manualSource = opts && opts.manual;
  const manualMap = manualSource instanceof Map
    ? new Map([...manualSource].map(([k, v]) => [norm(k), v]))
    : latestManualProgress(manualSource);
  const qtySource = opts && opts.quantities;
  let qty;
  if (qtySource instanceof Map) {
    qty = new Map([...qtySource].map(([k, v]) => {
      const parts = String(k).split('|').map(norm);
      if (parts[1] === '#') parts[2] = String(parts[2] || '').replace(/\.0+$/, '');
      return [parts.join('|'), v];
    }));
    qty.hasEstimate = !!qtySource.hasEstimate;
  } else qty = quantityMap(qtySource);
  const design = its.filter(it => !isExtra(it));
  const extra = its.filter(isExtra);
  const byHangMuc = new Map(), byCongTac = new Map(), manualRows = new Map();
  const missingQty = new Set();
  let total = 0, done = 0;

  const add = (map, key, t, d) => {
    if (!map.has(key)) map.set(key, { ten: key, total: 0, done: 0 });
    const x = map.get(key);
    x.total += t; x.done += d;
  };

  rows.forEach(row => {
    const amount = budgetNum(row, ['Thành tiền', 'thanhTien']);
    const hangMuc = String(budgetVal(row, ['Hạng mục', 'hangMuc']) || 'Khác');
    const loai = String(budgetVal(row, ['Loại', 'loai']) || '').trim();
    const phanLoai = String(budgetVal(row, ['Phân loại', 'phanLoai']) || '').trim();
    const congTac = String(budgetVal(row, ['Công tác', 'congTac']) || '').trim();
    const cachTinh = norm(budgetVal(row, ['Cách tính', 'cachTinh']));
    let value = 0;
    if (cachTinh === 'cau kien') {
      const group = design.filter(it => norm(it.loai) === norm(loai)
        && (!phanLoai || norm(it.phanloai) === norm(phanLoai)));
      const idx = group.map(it => stepIndex(it, congTac));
      const doneFlags = group.map((it, i) => idx[i] >= 0 && it.level > idx[i]);
      const stt = norm(budgetVal(row, ['STT', 'stt'])).replace(/\.0+$/, '');
      const unit = norm(budgetVal(row, ['Đơn vị', 'donVi']));
      const rate = budgetNum(row, ['Đơn giá', 'donGia']);
      group.forEach((it, i) => {
        const prefix = norm(it.ma);
        const q = (stt && qty.get(prefix + '|#|' + stt + '|' + unit))
          ?? (!qty.hasEstimate && qty.get(prefix + '|legacy|' + norm(congTac) + '|' + unit));
        if (q == null) missingQty.add(it.ma);
        else if (doneFlags[i]) value += Number(q) * rate;
      });
    } else if (cachTinh === 'thu cong') {
      const rec = manualMap.get(norm(hangMuc));
      const pct = rec == null ? 0 : Number(rec.pct != null ? rec.pct : rec);
      value = amount * Math.max(0, Math.min(100, pct)) / 100;
      const key = norm(hangMuc);
      if (!manualRows.has(key)) manualRows.set(key, { ten: hangMuc, pct: Math.max(0, Math.min(100, pct)), total: 0, done: 0 });
      const m = manualRows.get(key);
      m.total += amount; m.done += value;
    }
    total += amount; done += value;
    add(byHangMuc, hangMuc, amount, value);
    add(byCongTac, congTac || 'Thủ công', amount, value);
  });

  const contract = contractRaw > 0 ? contractRaw : total * hopDongFactor;
  const doneContract = done * hopDongFactor;
  const leftContract = contract - doneContract;
  const before = n => n * truocThue;
  return {
    coDuToan: rows.length > 0, pct: contract ? doneContract / contract : null,
    heSoHopDong: hopDongSet,
    heSo: { truocThue, hopDong: hopDongFactor },
    giaTriHopDong: contract,
    giaTriHopDongTruocThue: before(contract),
    daLam: { sauThue: doneContract, truocThue: before(doneContract) },
    conLai: { sauThue: leftContract, truocThue: before(leftContract) },
    byHangMuc: [...byHangMuc.values()].map(x => ({ ...x, total: x.total * hopDongFactor, done: x.done * hopDongFactor, pct: x.total ? x.done / x.total : 0 })),
    byCongTac: [...byCongTac.values()].map(x => ({ ...x, total: x.total * hopDongFactor, done: x.done * hopDongFactor, pct: x.total ? x.done / x.total : 0 })),
    manual: [...manualRows.values()].map(x => ({ ten: x.ten, pct: x.pct })),
    extras: { count: extra.length, done: extra.filter(it => it.level > 0 || it.doing.size > 0).length, codes: extra.map(it => it.ma) },
    thieuKhoiLuong: [...missingQty],
  };
}

// ---------- trạng thái nhanh / đúng / chậm và dữ liệu biểu đồ ----------
const DEFAULT_THRESHOLD = 3;

function thresholdOf(cfg) {
  const raw = String(cfgGet(cfg || {}, 'Ngưỡng đúng tiến độ') || '').trim();
  if (!raw) return DEFAULT_THRESHOLD;
  const n = Number(raw.replace('%', '').replace(',', '.').replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) && n >= 0 ? n : DEFAULT_THRESHOLD;
}

function pointText(n) {
  return (Math.round(n * 10) / 10).toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

// actual/planned là tỷ lệ 0..1; ngưỡng tính bằng điểm phần trăm.
function statusPace(actual, planned, threshold) {
  const th = threshold == null || !Number.isFinite(Number(threshold)) ? DEFAULT_THRESHOLD : Math.abs(Number(threshold));
  if (actual == null || !Number.isFinite(Number(actual)) || planned == null || !Number.isFinite(Number(planned))) {
    return { key: 'none', icon: '', label: 'Chưa có kế hoạch', text: 'Chưa có kế hoạch', delta: null };
  }
  const a = Number(actual), p = Number(planned);
  const delta = (a - p) * 100;
  if (a >= 1 - 1e-9) return { key: 'done', icon: '✓', label: 'Hoàn thành', text: 'Hoàn thành', delta };
  if (delta > th + 1e-9) return { key: 'fast', icon: '▲', label: `▲ Nhanh ${pointText(delta)}% so với kế hoạch`, text: `Nhanh ${pointText(delta)}% so với kế hoạch`, delta };
  if (delta < -th - 1e-9) return { key: 'slow', icon: '▼', label: `▼ Chậm ${pointText(Math.abs(delta))}% so với kế hoạch`, text: `Chậm ${pointText(Math.abs(delta))}% so với kế hoạch`, delta };
  return { key: 'ontime', icon: '●', label: '● Đúng tiến độ', text: 'Đúng tiến độ', delta };
}

const statusOrder = { slow: 0, none: 1, ontime: 2, fast: 3, done: 4 };
const planStart = cfg => toIso(cfgGet(cfg || {}, 'Ngày khởi công')) || '';
const planDeadline = cfg => toIso(cfgGet(cfg || {}, 'Hạn hoàn thành')) || '';
const stepTotals = list => (list || []).reduce((o, it) => {
  const total = (it.steps || []).length;
  const done = Math.max(0, Math.min(total, it.level || 0));
  o.total += total; o.done += done; o.remaining += total - done;
  return o;
}, { total: 0, done: 0, remaining: 0 });

function projectStatus(items, cfg, today, plan, actualPct) {
  const design = (items || []).filter(it => !isExtra(it));
  const o = stepTotals(design);
  const actual = actualPct != null && Number.isFinite(Number(actualPct)) ? Number(actualPct) : (o.total ? o.done / o.total : 0);
  const start = planStart(cfg), deadline = planDeadline(cfg);
  const planned = plannedPercent(start, deadline, today, plan);
  const daysLeft = deadline && today ? daysBetween(today, deadline) : null;
  return {
    actual, planned, daysLeft, remaining: o.remaining,
    required: daysLeft > 0 ? o.remaining / daysLeft : null,
    ...statusPace(actual, planned, thresholdOf(cfg)),
  };
}

function loaiStatus(items, cfg, today, plan) {
  const design = (items || []).filter(it => !isExtra(it));
  const byLoai = new Map();
  design.forEach(it => {
    const key = it.loai || 'Khác';
    if (!byLoai.has(key)) byLoai.set(key, []);
    byLoai.get(key).push(it);
  });
  const start = planStart(cfg), deadline = planDeadline(cfg);
  const daysLeft = deadline && today ? daysBetween(today, deadline) : null;
  return [...byLoai.entries()].map(([loai, list]) => {
    const o = stepTotals(list);
    const actual = o.total ? o.done / o.total : 0;
    const planned = plannedForLoai(start, deadline, today, plan, loai);
    return {
      loai, title: `${loai} thiết kế`, total: o.total, done: o.done, remaining: o.remaining,
      pct: actual, planned, daysLeft, required: daysLeft > 0 ? o.remaining / daysLeft : null,
      ...statusPace(actual, planned, thresholdOf(cfg)),
    };
  }).sort((a, b) => statusOrder[a.key] - statusOrder[b.key] || a.title.localeCompare(b.title, 'vi'));
}

// Đường cong S lũy kế: ngày → tỷ lệ bước thiết kế đã xong, kèm kế hoạch và dự kiến 7 ngày.
function sCurve(items, log, cfg, today, plan) {
  const its = Array.isArray(log) ? derive(items, log) : (items || []);
  const design = its.filter(it => !isExtra(it));
  const start = planStart(cfg), deadline = planDeadline(cfg);
  const total = design.reduce((s, it) => s + (it.steps || []).length, 0);
  const doneBy = new Map();
  design.forEach(it => it.st.forEach(s => {
    if (s.done && s.xong) doneBy.set(s.xong, (doneBy.get(s.xong) || 0) + 1);
  }));
  let from = start, to = deadline;
  if (!from || !to) {
    const dates = [...doneBy.keys()].sort();
    from = from || dates[0] || today;
    to = to || today;
  }
  if (!from || !to || to < from) return { dates: [], start, deadline, total, done: 0, projection: null };
  let span = daysBetween(from, to);
  // shortcut: dự án nhiều năm vẫn vẽ được; giới hạn 800 điểm để SVG không quá nặng
  if (span > 800) { to = addDays(from, 800); span = 800; }
  const todayIso = toIso(today) || today;
  let cum = 0;
  doneBy.forEach((n, d) => { if (d < from) cum += n; });
  const dates = [];
  let todayIndex = -1, actualToday = 0;
  for (let i = 0; i <= span; i++) {
    const date = addDays(from, i);
    cum += doneBy.get(date) || 0;
    const past = !todayIso || date <= todayIso;
    if (past) { todayIndex = i; actualToday = total ? cum / total : 0; }
    dates.push({
      date,
      actual: past ? (total ? cum / total : 0) : null,
      planned: plannedPercent(start, deadline, date, plan),
      projected: null,
    });
  }
  const from7 = todayIso ? addDays(todayIso, -6) : '';
  const speedSteps = todayIso ? design.reduce((n, it) => n + it.st.filter(s => s.done && !s.chuyen && s.xong && s.xong >= from7 && s.xong <= todayIso).length, 0) : 0;
  const speed = total ? (speedSteps / 7) / total : 0;
  const projection = {
    speed, speedSteps, startIndex: todayIndex, endIndex: todayIndex,
    endValue: todayIndex >= 0 ? actualToday : null, endDate: todayIndex >= 0 ? dates[todayIndex].date : '',
    reaches100: false, slow: false, note: speedSteps ? '' : 'Chưa có sản lượng 7 ngày gần nhất.',
  };
  if (todayIso && deadline && todayIso < deadline && todayIndex >= 0 && actualToday < 1) {
    let v = actualToday;
    for (let i = todayIndex + 1; i < dates.length; i++) {
      v = Math.min(1, v + speed);
      dates[i].projected = v;
      projection.endIndex = i; projection.endValue = v; projection.endDate = dates[i].date;
      if (v >= 1) { projection.reaches100 = true; break; }
    }
    projection.slow = !projection.reaches100;
  }
  return { dates, start, deadline, total, done: cum, projection };
}

const MANPOWER_ORDER = ['CHT', 'Kỹ thuật', 'Công nhân', 'Lái xe', 'Bảo vệ'];
function manpowerByDay(reports, today, days) {
  const n = days || 14;
  const dates = Array.from({ length: n }, (_, i) => addDays(today, i - n + 1));
  const labels = [];
  (reports || []).forEach(r => reportPeople(r).forEach(p => {
    if (!labels.some(x => norm(x) === norm(p.label))) labels.push(p.label);
  }));
  const rank = label => {
    const i = MANPOWER_ORDER.findIndex(x => norm(x) === norm(label));
    return i < 0 ? MANPOWER_ORDER.length : i;
  };
  labels.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, 'vi'));
  const kept = labels.slice(0, 7);
  const folded = labels.slice(7);
  const series = kept.map(label => ({ label, counts: dates.map(() => 0) }));
  if (folded.length) series.push({ label: 'Khác', counts: dates.map(() => 0) });
  dates.forEach((date, di) => {
    const report = reportForDate(reports, date);
    if (!report) return;
    reportPeople(report).forEach(p => {
      const i = kept.findIndex(x => norm(x) === norm(p.label));
      const row = i >= 0 ? series[i] : series[series.length - 1];
      if (row && row.label === 'Khác' && i < 0) row.counts[di] += p.count;
      else if (row) row.counts[di] += p.count;
    });
  });
  const present = series.filter(s => s.counts.some(n => n > 0));
  const max = Math.max(1, ...present.flatMap(s => s.counts));
  return {
    dates, series: present, max,
    has: dates.map(date => !!reportForDate(reports, date)),
    totalByDate: dates.map((_, i) => present.reduce((s, x) => s + x.counts[i], 0)),
  };
}

// ---------- mặt bằng đúng tỷ lệ ----------
function matBangPile(matBang, row, axis) {
  if (!matBang) return null;
  const r = String(row == null ? '' : row).trim();
  const a = Number(axis);
  if (!r || !Number.isFinite(a)) return null;
  const mainRows = matBang.hang || {};
  const segs = matBang.phanDoan || [];
  const seg = segs.find(s => a >= s.a0 && a <= s.a0 + 47);
  if (Object.prototype.hasOwnProperty.call(mainRows, r.toUpperCase()) && seg) {
    const m = a - seg.a0, k = Math.floor(m / 3), rem = ((m % 3) + 3) % 3;
    const xAxis = seg.x + (matBang.cot == null ? 1250 : matBang.cot) + (matBang.buoc == null ? 3500 : matBang.buoc) * k;
    const x = rem === 1 ? xAxis : rem === 0 ? xAxis - (matBang.lech == null ? 600 : matBang.lech) : xAxis + (matBang.lech == null ? 600 : matBang.lech);
    return { x, y: mainRows[r.toUpperCase()], row: r.toUpperCase(), axis: a, kind: 'main', segment: seg.ten };
  }
  const b = matBang.bunke;
  if (!b) return null;
  const lower = r.toLowerCase();
  const bunkeRows = b.hang || {};
  if (!Object.prototype.hasOwnProperty.call(bunkeRows, lower)) return null;
  if (seg) {
    const m = a - seg.a0, k = Math.floor(m / 3);
    const x = seg.x + (matBang.cot == null ? 1250 : matBang.cot) + (matBang.buoc == null ? 3500 : matBang.buoc) * k;
    const chinh = b.chinh;
    const corner = !!(chinh && chinh.truc && (lower === 'a' || lower === 'e')
      && (a === chinh.truc[0] || a === chinh.truc[chinh.truc.length - 1]));
    return { x, y: bunkeRows[lower], row: lower, axis: a, kind: 'bunke', segment: seg.ten, corner };
  }
  const blocks = b.khoi || [];
  let block = blocks.find(x => (x.truc || []).includes(a));
  let idx = block ? block.truc.indexOf(a) : -1;
  if (!block && blocks.length) {
    block = blocks.slice().sort((u, v) =>
      Math.min(...(u.truc || [a]).map(t => Math.abs(t - a))) - Math.min(...(v.truc || [a]).map(t => Math.abs(t - a))))[0];
    idx = a - block.truc[0];
  }
  if (!block) return null;
  const x = block.x + (b.leTruc == null ? 350 : b.leTruc) + idx * (b.buocTruc == null ? 3000 : b.buocTruc);
  const corner = (idx === 0 || idx === block.truc.length - 1) && (lower === 'a' || lower === 'e');
  return { x, y: bunkeRows[lower], row: lower, axis: a, kind: 'bunke', block: block.truc.join('-'), corner };
}
function matBangBeam(matBang, r1, c1, r2, c2) {
  const a = matBangPile(matBang, r1, c1), b = matBangPile(matBang, r2, c2);
  return a && b ? { x1: a.x, y1: a.y, x2: b.x, y2: b.y } : null;
}
function sitePlanGeometry(matBang, items) {
  if (!matBang) return null;
  const list = items || [];
  const mainRows = matBang.hang || {};
  const b = matBang.bunke || {};
  const bunkeRowsAll = b.hang || {};
  const hasC = list.some(it => {
    const p = parsePosition(it.vt);
    return p && p.kind === 'pile' && String(p.row).toUpperCase() === 'C';
  });
  const bunkeRows = ['e', 'd', ...(hasC ? ['c'] : []), 'b', 'a'].filter(r => bunkeRowsAll[r] != null);
  const grid = [];
  (matBang.phanDoan || []).forEach(seg => {
    for (let k = 0; k < 16; k++) {
      const axis = seg.a0 + 1 + 3 * k;
      const x = seg.x + (matBang.cot == null ? 1250 : matBang.cot) + (matBang.buoc == null ? 3500 : matBang.buoc) * k;
      ['K', 'H', 'G'].forEach(row => grid.push({ x, y: mainRows[row], row, axis, kind: 'main' }));
      ['I', 'F'].forEach(row => {
        grid.push({ x: x - (matBang.lech == null ? 600 : matBang.lech), y: mainRows[row], row, axis, kind: 'main' });
        grid.push({ x: x + (matBang.lech == null ? 600 : matBang.lech), y: mainRows[row], row, axis, kind: 'main' });
      });
    }
  });
  const chinh = b.chinh;
  if (chinh && chinh.truc && chinh.hang) {
    chinh.truc.forEach(axis => chinh.hang.forEach(row => {
      const p = matBangPile(matBang, row, axis);
      if (p) grid.push({ ...p, row, axis, kind: 'bunke', block: 'chinh' });
    }));
  }
  (b.khoi || []).forEach(block => {
    (block.truc || []).forEach(axis => bunkeRows.forEach(row => {
      const p = matBangPile(matBang, row, axis);
      if (p) grid.push({ ...p, row, axis, kind: 'bunke', block: block.truc.join('-') });
    }));
  });
  const piles = [], beams = [], unplaced = [];
  list.forEach(it => {
    const p = parsePosition(it.vt);
    if (!p) { unplaced.push(it); return; }
    if (p.kind === 'pile') {
      const xy = matBangPile(matBang, p.row, p.axis);
      if (xy) piles.push({ item: it, ...xy });
      else unplaced.push(it);
    } else {
      const beam = matBangBeam(matBang, p.r1, p.c1, p.r2, p.c2);
      if (beam) beams.push({ item: it, ...beam });
      else unplaced.push(it);
    }
  });
  const last = (matBang.phanDoan || []).slice(-1)[0];
  const width = Math.max(
    last ? last.x + last.dai : 0,
    ...(b.khoi || []).map(k => k.x + (b.rong == null ? 6700 : b.rong)),
    0,
  );
  const height = Math.max(...Object.values(mainRows), ...Object.values(bunkeRowsAll), 14000) + 2500;
  return {
    width, height, segments: matBang.phanDoan || [], blocks: b.khoi || [],
    rows: mainRows, bunkeRows, grid, piles, beams, unplaced,
  };
}

// ---------- mặt bằng theo khối (matBang.khoi) ----------
function isKhoiMatBang(matBang) {
  return !!(matBang && Array.isArray(matBang.khoi) && matBang.khoi.length);
}
const khoiKhuList = block => {
  const raw = block && block.khuVuc;
  const list = Array.isArray(raw) ? raw : String(raw == null ? '' : raw).split(';');
  return list.map(x => String(x == null ? '' : x).trim()).filter(Boolean);
};
const khoiKey = value => norm(areaLabel(value));
function matBangKhoiAreas(matBang) {
  const out = [], seen = new Set();
  (isKhoiMatBang(matBang) ? matBang.khoi : []).forEach(block => khoiKhuList(block).forEach(k => {
    const label = areaLabel(k), key = norm(label);
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ khu: k, label });
  }));
  return out;
}
function khoiHasKhu(block, khu) {
  const targets = Array.isArray(khu) ? khu : [khu];
  const keys = targets.map(khoiKey).filter(Boolean);
  if (!keys.length) return false;
  return khoiKhuList(block).some(k => keys.includes(khoiKey(k)));
}
function khoiFindBlock(blocks, khu) {
  const targets = Array.isArray(khu) ? khu : [khu];
  return (blocks || []).find(b => khoiHasKhu(b, targets)) || null;
}
function matBangKhoiBlock(matBang, khu) {
  return isKhoiMatBang(matBang) ? khoiFindBlock(matBang.khoi, khu) : null;
}
function khoiEntry(obj, key) {
  if (!obj) return null;
  if (Object.prototype.hasOwnProperty.call(obj, key)) {
    const v = Number(obj[key]);
    return Number.isFinite(v) ? v : null;
  }
  const hit = Object.keys(obj).find(k => norm(k) === norm(key));
  const v = hit == null ? NaN : Number(obj[hit]);
  return Number.isFinite(v) ? v : null;
}
function khoiLocal(block, row, axis) {
  if (!block) return null;
  const x = khoiEntry(block.truc, String(axis));
  const y = khoiEntry(block.hang, String(row));
  return x == null || y == null ? null : { x, y };
}
function khoiToScene(block, x, y) {
  const goc = block && Array.isArray(block.goc) ? block.goc : [0, 0];
  const a = (Number(block && block.xoay) || 0) * Math.PI / 180;
  const cos = Math.cos(a), sin = Math.sin(a);
  return {
    x: (Number(goc[0]) || 0) + x * cos - y * sin,
    y: (Number(goc[1]) || 0) + x * sin + y * cos,
  };
}
// Vị trí theo tên hàng/trục của khối (cho phép tên dạng C1, D16, M1, E2):
// 2 phần = cọc, 4 phần = khoang, 3 phần = dầm ngang (hàng-hàng-trục) hoặc dầm dọc (hàng-trục-trục).
function khoiParse(block, vt) {
  const t = String(vt == null ? '' : vt).trim().toUpperCase().replace(/\s+/g, '').split('-').filter(Boolean);
  const rows = new Set(Object.keys(block.hang || {}).map(k => k.toUpperCase()));
  const axes = new Set(Object.keys(block.truc || {}).map(k => k.toUpperCase()));
  const R = x => rows.has(x), A = x => axes.has(x);
  if (t.length === 2 && R(t[0]) && A(t[1])) return { kind: 'pile', row: t[0], axis: t[1] };
  if (t.length === 4 && R(t[0]) && R(t[1]) && A(t[2]) && A(t[3])) return { kind: 'bay', r1: t[0], r2: t[1], c1: t[2], c2: t[3] };
  if (t.length === 3 && R(t[0]) && R(t[1]) && A(t[2])) return { kind: 'beam', r1: t[0], c1: t[2], r2: t[1], c2: t[2] };
  if (t.length === 3 && R(t[0]) && A(t[1]) && A(t[2])) return { kind: 'beam', r1: t[0], c1: t[1], r2: t[0], c2: t[2] };
  return null;
}

function khoiPileIn(block, row, axis) {
  const l = khoiLocal(block, row, axis);
  if (!l) return null;
  const p = khoiToScene(block, l.x, l.y);
  return {
    x: p.x, y: p.y, localX: l.x, localY: l.y,
    row: String(row), axis: String(axis), block: block.ten || '',
  };
}
function khoiBeamIn(block, r1, c1, r2, c2) {
  const a = khoiLocal(block, r1, c1), b = khoiLocal(block, r2, c2);
  if (!a || !b) return null;
  const p = khoiToScene(block, a.x, a.y), q = khoiToScene(block, b.x, b.y);
  return {
    x1: p.x, y1: p.y, x2: q.x, y2: q.y,
    local: { x1: a.x, y1: a.y, x2: b.x, y2: b.y }, block: block.ten || '',
  };
}
function khoiBayIn(block, r1, c1, r2, c2) {
  const a = khoiLocal(block, r1, c1), b = khoiLocal(block, r1, c2);
  const c = khoiLocal(block, r2, c2), d = khoiLocal(block, r2, c1);
  if (!a || !b || !c || !d) return null;
  const pa = khoiToScene(block, a.x, a.y), pb = khoiToScene(block, b.x, b.y);
  const pc = khoiToScene(block, c.x, c.y), pd = khoiToScene(block, d.x, d.y);
  return {
    x1: pa.x, y1: pa.y, x2: pc.x, y2: pc.y, points: [pa, pb, pc, pd],
    local: {
      x: Math.min(a.x, d.x), y: Math.min(a.y, b.y),
      w: Math.abs(b.x - a.x), h: Math.abs(c.y - a.y),
    },
    block: block.ten || '',
  };
}
// Cỡ chữ ước lượng theo bề rộng mặt bằng, khớp font() trong du-an.html/nhap.html
// (lề 3000 mỗi bên, tối thiểu hệ số 1).
function khoiLabelFonts(planWidth) {
  const s = Math.max(1, ((Number(planWidth) || 0) + 6000) / 90000);
  return { row: 900 * s, axis: 700 * s, title: 1100 * s };
}
// Hộp chữ thật (toạ độ bản vẽ) để dời nhãn và tính lề, không phụ thuộc phông máy.
function khoiLabelBox(mark, kind, font) {
  const f = Number(font) || 900;
  const n = String(mark && mark.label == null ? '' : mark.label).length + (kind === 'axis' ? 2 : 0);
  const w = Math.max(f * 0.6, n * f * (kind === 'axis' ? 0.62 : 0.9));
  const baseline = (Number(mark && mark.y) || 0) + 250;
  return {
    x: kind === 'axis' ? (Number(mark && mark.x) || 0) - w / 2 : (Number(mark && mark.x) || 0) - w,
    y: baseline - f * 1.12, w, h: f * 1.44,
  };
}
const khoiBoxHit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
// Nhãn trục dời xuống, nhãn hàng dời sang trái để không đè khi hàng/trục quá sát.
function khoiSpreadLabels(marks, kind, font) {
  const out = (marks || []).map(m => ({ ...m }));
  const f = Number(font) || 900;
  const pad = f * 0.2;
  const step = kind === 'row'
    ? Math.max(...out.map(m => khoiLabelBox(m, kind, f).w), f * 0.6) + pad
    : f * 1.44 + pad;
  const order = out.map((m, i) => i).sort((i, j) => kind === 'row'
    ? (out[i].y - out[j].y) || (out[i].x - out[j].x)
    : (out[i].x - out[j].x) || (out[i].y - out[j].y));
  const placed = [];
  order.forEach(i => {
    const m = out[i], x0 = m.x, y0 = m.y;
    for (let k = 0; k < 12; k++) {
      m.x = kind === 'row' ? x0 - step * k : x0;
      m.y = kind === 'axis' ? y0 + step * k : y0;
      m.box = khoiLabelBox(m, kind, f);
      if (!placed.some(b => khoiBoxHit(b, m.box))) { placed.push(m.box); return; }
    }
  });
  return out;
}
function matBangKhoiPile(matBang, khu, row, axis, khuLabel) {
  const block = matBangKhoiBlock(matBang, [khu, khuLabel]);
  return block ? khoiPileIn(block, row, axis) : null;
}
function matBangKhoiBeam(matBang, khu, r1, c1, r2, c2, khuLabel) {
  const block = matBangKhoiBlock(matBang, [khu, khuLabel]);
  return block ? khoiBeamIn(block, r1, c1, r2, c2) : null;
}
function matBangKhoiGeometry(matBang, items, opts) {
  const all = isKhoiMatBang(matBang) ? matBang.khoi : [];
  const filter = opts && opts.khu;
  const blocks = filter ? all.filter(b => khoiHasKhu(b, filter)) : all.slice();
  const out = {
    blocks: [], piles: [], beams: [], bays: [], grid: [],
    axisMarks: [], rowMarks: [], unplaced: [],
    width: 0, height: 0, bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 },
  };
  const extents = [];
  blocks.forEach(block => {
    const axes = Object.entries(block.truc || {}).map(([name, v]) => ({ name: String(name), x: Number(v) }))
      .filter(e => Number.isFinite(e.x)).sort((a, b) => a.x - b.x);
    const rows = Object.entries(block.hang || {}).map(([name, v]) => ({ name: String(name), y: Number(v) }))
      .filter(e => Number.isFinite(e.y)).sort((a, b) => a.y - b.y);
    if (!axes.length || !rows.length) return;
    const minX = axes[0].x, maxX = axes[axes.length - 1].x;
    const minY = rows[0].y, maxY = rows[rows.length - 1].y;
    const corners = [[minX, minY], [maxX, minY], [maxX, maxY], [minX, maxY]]
      .map(([x, y]) => khoiToScene(block, x, y));
    corners.forEach(p => extents.push(p));
    const gap = Math.max(1200, Math.min(2000, Math.max(maxX - minX, maxY - minY) / 6 || 1200));
    const info = {
      ten: block.ten || '', khuVuc: khoiKhuList(block), goc: block.goc || [0, 0],
      xoay: Number(block.xoay) || 0, axes, rows, corners,
      local: { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY },
    };
    const title = khoiToScene(block, minX, minY - gap * 1.5);
    info.label = title;
    extents.push(title);
    out.blocks.push(info);
    axes.forEach(a => rows.forEach(r => {
      const p = khoiToScene(block, a.x, r.y);
      out.grid.push({ x: p.x, y: p.y, row: r.name, axis: a.name, block: info.ten });
    }));
    axes.forEach(a => {
      const p = khoiToScene(block, a.x, maxY + gap);
      out.axisMarks.push({ x: p.x, y: p.y, label: a.name, kind: 'truc', block: info.ten });
      extents.push(p);
    });
    rows.forEach(r => {
      const p = khoiToScene(block, minX - gap, r.y);
      out.rowMarks.push({ x: p.x, y: p.y, label: r.name, kind: 'hang', block: info.ten });
      extents.push(p);
    });
  });
  (items || []).forEach(it => {
    const block = khoiFindBlock(all, [it.khu, it.khuLabel]);
    if (!block) { out.unplaced.push(it); return; }
    if (!blocks.includes(block)) return;
    const p = parsePosition(it.vt) || khoiParse(block, it.vt);
    if (!p) { out.unplaced.push(it); return; }
    if (p.kind === 'pile') {
      const shape = khoiPileIn(block, p.row, p.axis);
      if (shape) out.piles.push({ item: it, ...shape });
      else out.unplaced.push(it);
    } else if (p.kind === 'bay') {
      const shape = khoiBayIn(block, p.r1, p.c1, p.r2, p.c2);
      if (shape) out.bays.push({ item: it, ...shape });
      else out.unplaced.push(it);
    } else {
      const shape = khoiBeamIn(block, p.r1, p.c1, p.r2, p.c2);
      if (shape) out.beams.push({ item: it, ...shape });
      else out.unplaced.push(it);
    }
  });
  if (extents.length) {
    const pre = (() => {
      const xs = extents.map(p => p.x), ys = extents.map(p => p.y);
      return { width: Math.max(...xs) - Math.min(...xs) };
    })();
    const fonts = khoiLabelFonts(pre.width);
    out.rowMarks = khoiSpreadLabels(out.rowMarks, 'row', fonts.row);
    out.axisMarks = khoiSpreadLabels(out.axisMarks, 'axis', fonts.axis);
    out.blocks.forEach(b => {
      const tw = String(b.ten || '').length * fonts.title * 0.62;
      extents.push({ x: b.label.x, y: b.label.y - fonts.title * 1.12 });
      extents.push({ x: b.label.x + tw, y: b.label.y + fonts.title * 0.32 });
    });
    out.rowMarks.concat(out.axisMarks).forEach(m => {
      extents.push({ x: m.box.x, y: m.box.y });
      extents.push({ x: m.box.x + m.box.w, y: m.box.y + m.box.h });
    });
    const xs = extents.map(p => p.x), ys = extents.map(p => p.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    out.bounds = { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
    out.width = out.bounds.width;
    out.height = out.bounds.height;
  }
  return out;
}

// Lọc danh mục cho ô tìm mã ở sơ đồ; so khớp không dấu, không phân biệt hoa thường.
function filterCatalog(items, query, filters) {
  const q = norm(query);
  const f = filters || {};
  const loai = norm(f.loai), nhom = norm(f.nhom), khu = norm(f.khu);
  return (items || []).filter(it => {
    if (q && !norm(it.ma).includes(q) && !norm(it.vt).includes(q)) return false;
    if (loai && norm(it.loai) !== loai) return false;
    if (nhom && norm(it.nhom) !== nhom) return false;
    if (khu && norm(it.khu) !== khu && norm(it.khuLabel) !== khu) return false;
    return true;
  });
}

// Đọc tab tùy chọn; gviz trả tab đầu khi tab không tồn tại nên phải kiểm tra tiêu đề.
async function loadOptional(sheetId, tab, valid) {
  try {
    const t = await gviz(sheetId, tab);
    return valid(t) ? t : null;
  } catch (e) { return null; }
}
const loadPlan = sheetId => loadOptional(sheetId, 'Kế hoạch', t => {
  const p = planData(t);
  return p.points.length > 0 || p.columns.size > 0;
});
const loadReportTable = sheetId => loadOptional(sheetId, 'Báo cáo ngày', t => {
  const c = dailyReportColumns(t);
  return !!(c && c.ngay >= 0 && c.kyThuat >= 0 && c.numeric.length);
});
const loadManualTable = sheetId => loadOptional(sheetId, 'Hạng mục thủ công', t => {
  const h = headerMap(t.headers);
  return pick(h, ['Hạng mục']) >= 0 && pick(h, ['% đã làm', '%']) >= 0;
});

if (typeof window !== 'undefined') window.APP_VERSION = APP_VERSION;

if (typeof module !== 'undefined') {
  module.exports = {
    ALL, APP_VERSION, norm, toIso, cellStr, gviz, loadAll, buildData, cfgGet, filterCatalog,
    buildPhotos, groupPhotos, photosToday, loadPhotos,
    derive, progressState, summarize, submissions, latestSubmission,
    sitePlanTooltip,
    khoiParse, paceOf, milestoneSummary, stageBars, groupPace, classificationBars, classLabel,
    doingTasks, waitingAcceptance, dailyByTask, areaSummary,
    parseMessage, matchSteps, resolveHint, tokenize, inferLoai,
    parsePosition, positionPd, positionMui, layoutMap,
    normalizeProjects, resolveProject, pageHref, apiUrlFor, loadProjects,
    dailyReportColumns, buildDailyReports, latestReport, reportForDate, reportTypes,
    reportPeople, reportTotal, reportForDisplay, dailyWorkSummary, buildZaloText, unitOf,
    parseLines, zaloDate, nextDay,
    planPoints, planColumns, planData, plannedPercent, plannedForLoai,
    buildManualProgress, latestManualProgress,
    quantityMap, valueProgress, loadOptional, loadPlan, loadReportTable, loadManualTable,
    thresholdOf, statusPace, projectStatus, loaiStatus, sCurve, manpowerByDay,
    segmentKey, segmentShort, segmentLabel, segmentGroups, pickSegment, moneyShort, moneyFull,
    areaList, acceptedAreaNames, trackedSegment, bunkePosition, isAcceptedItem, markAcceptedAreas,
    stepSlot, stepColor, stepInk, stepColorAt, stepInkAt, investorOf,
    matBangPile, matBangBeam, sitePlanGeometry,
    isKhoiMatBang, matBangKhoiAreas, matBangKhoiPile, matBangKhoiBeam, matBangKhoiGeometry,
    khoiLabelFonts, khoiLabelBox, khoiSpreadLabels,
  };
}
