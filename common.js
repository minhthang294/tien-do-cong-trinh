// Dùng chung cho trang Tổng hợp, dashboard một công trình, form nhập và test.
// Chạy được trong browser lẫn Node, không cần thư viện.

const ALL = 'Hoàn thành toàn bộ';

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
  let m = /^([A-Z])-([A-Z])-(\d{1,3})$/.exec(s);
  if (m) return { kind: 'beam', r1: m[1], c1: +m[3], r2: m[2], c2: +m[3] };
  m = /^([A-Z])-(\d{1,3})-(\d{1,3})$/.exec(s);
  if (m) return { kind: 'beam', r1: m[1], c1: +m[2], r2: m[1], c2: +m[3] };
  m = /^([A-Z])-(\d{1,3})$/.exec(s);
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
        piles: [], beams: [], unplaced: [],
      });
    }
    const b = blocks.get(khu);
    const p = parsePosition(it.vt);
    if (!p) { b.unplaced.push(it); return; }
    if (p.kind === 'pile') {
      b.rowSet.add(p.row); b.axisSet.add(p.axis);
      b.piles.push({ item: it, row: p.row, axis: p.axis });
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
      rows: [...b.rowSet].sort().reverse(), axes,
      piles: b.piles, beams: b.beams, unplaced: b.unplaced,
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
    const key = norm(it.loai) + '|' + norm(source);
    if (!sections.has(key)) sections.set(key, {
      loai: it.loai, source, title: `${it.loai} ${source === 'Thiết kế' ? 'thiết kế' : 'phát sinh'}`,
      items: [], steps: [], seen: new Set(),
    });
    const sec = sections.get(key);
    sec.items.push(it);
    (it.steps || []).forEach(s => {
      const k = norm(s);
      if (!sec.seen.has(k)) { sec.seen.add(k); sec.steps.push(s); }
    });
  });
  return [...sections.values()].map(sec => {
    const total = sec.items.length;
    const steps = sec.steps.map(name => {
      const done = sec.items.filter(it => passedStep(it, stepIndex(it, name))).length;
      const doing = sec.items.filter(it => {
        const idx = stepIndex(it, name);
        return idx >= 0 && it.doing.has(idx) && it.level <= idx;
      }).length;
      return { name, done, doing, remaining: Math.max(0, total - done - doing) };
    });
    return {
      loai: sec.loai, source: sec.source, title: sec.title, total,
      completed: sec.items.filter(it => it.level >= it.steps.length).length,
      pct: total ? sec.items.reduce((s, it) => s + it.pct, 0) / total : 0,
      steps,
    };
  }).sort((a, b) => (a.source === b.source ? a.loai.localeCompare(b.loai, 'vi') : a.source === 'Thiết kế' ? -1 : 1));
}

// Hạng mục (cùng nhóm với stageBars) có kịp hạn không, để xếp chậm lên trước.
function groupPace(its, today, deadline) {
  const daysLeft = deadline && today ? daysBetween(today, deadline) : null;
  const sections = stageBars(its);
  return sections.map(sec => {
    const items = (its || []).filter(it => norm(it.loai) === norm(sec.loai)
      && (isExtra(it) ? 'Phát sinh' : 'Thiết kế') === sec.source);
    const remaining = items.reduce((s, it) => s + Math.max(0, it.steps.length - it.level), 0);
    const from = addDays(today, -6), to = today;
    const recent7 = items.reduce((s, it) => s + it.st.filter(x => !x.chuyen && x.xong >= from && x.xong <= to).length, 0);
    return { ...sec, pace: paceOf(remaining, recent7, daysLeft) };
  }).sort((a, b) => {
    const rank = x => x.pace.status === 'late' ? 0 : x.pace.status === 'no-deadline' ? 1 : x.pace.status === 'on-track' ? 2 : 3;
    return rank(a) - rank(b) || a.title.localeCompare(b.title, 'vi');
  });
}

function classificationBars(its) {
  const design = (its || []).filter(it => !isExtra(it));
  if (!design.some(it => String(it.phanloai || '').trim())) return [];
  const groups = new Map();
  design.forEach(it => {
    const label = String(it.phanloai || '').trim() || 'Chưa phân loại';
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
      const key = norm(cur.name) + '|' + cur.idx;
      if (!segs.has(key)) segs.set(key, { name: cur.name, idx: cur.idx, count: 0, done: it.level >= it.steps.length });
      segs.get(key).count++;
    });
    return {
      label, total: items.length,
      stepCount: Math.max(1, ...items.map(it => (it.steps || []).length)),
      segments: [...segs.values()].sort((a, b) => a.idx - b.idx || a.name.localeCompare(b.name, 'vi')),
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
  const out = [...rows.values()].map(r => ({
    ten: r.ten,
    cells: dates.map(date => ({ date, codes: [...new Set(r.cells.get(date) || [])].sort(naturalCode) })),
  })).sort((a, b) => {
    const an = a.cells.reduce((s, c) => s + c.codes.length, 0);
    const bn = b.cells.reduce((s, c) => s + c.codes.length, 0);
    return bn - an || a.ten.localeCompare(b.ten, 'vi');
  });
  return { dates, rows: out, max: Math.max(1, ...out.flatMap(r => r.cells.map(c => c.codes.length))) };
}

function summarize(items, log, cfg, today) {
  const its = derive(items, log);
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
    return {
      ten: g.ten, codes, count: codes.length,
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

// % kế hoạch: theo tab Kế hoạch nếu có, không thì nội suy tuyến tính. Thiếu mốc thì null.
function plannedPercent(start, deadline, today, plan) {
  const points = Array.isArray(plan) ? plan : planPoints(plan);
  if (points.length) {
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
  const from = toIso(start) || start, to = toIso(deadline) || deadline;
  if (!from || !to) return null;
  if (today <= from) return 0;
  if (today >= to) return 1;
  const total = daysBetween(from, to);
  return total > 0 ? Math.max(0, Math.min(1, daysBetween(from, today) / total)) : 1;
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
  if (!table) return map;
  const h = headerMap(table.headers);
  const ma = pick(h, ['Mã']), ct = pick(h, ['Công tác']), kl = pick(h, ['Khối lượng']);
  if (ma < 0 || ct < 0 || kl < 0) return map;
  (table.rows || []).forEach(r => {
    const code = valueAt(r, ma), task = valueAt(r, ct), qty = Number(valueAt(r, kl));
    if (code && task && Number.isFinite(qty) && qty > 0) map.set(norm(code) + '|' + norm(task), qty);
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
  const heSoNum = (names, fallback) => {
    const v = budgetVal(heSo, names);
    return v === '' ? fallback : (Number(v) || fallback);
  };
  const truocThue = heSoNum(['truocThue', 'Hệ số trước thuế'], 1);
  const sauHeSo = heSoNum(['sauHeSo', 'sauThue', 'Hệ số sau thuế', 'Hệ số tổng cộng'], truocThue);
  const manualSource = opts && opts.manual;
  const manualMap = manualSource instanceof Map
    ? new Map([...manualSource].map(([k, v]) => [norm(k), v]))
    : latestManualProgress(manualSource);
  const qtySource = opts && opts.quantities;
  const qty = qtySource instanceof Map
    ? new Map([...qtySource].map(([k, v]) => [k.split('|').map(norm).join('|'), v]))
    : quantityMap(qtySource);
  const design = its.filter(it => !isExtra(it));
  const extra = its.filter(isExtra);
  const byHangMuc = new Map(), byCongTac = new Map(), manualRows = new Map();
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
      const qs = group.map(it => qty.get(norm(it.ma) + '|' + norm(congTac)) || 0);
      const hasQty = qs.some(x => x > 0);
      let share = 0;
      if (group.length) {
        if (hasQty) {
          const avg = qs.filter(x => x > 0).reduce((s, x) => s + x, 0) / qs.filter(x => x > 0).length;
          const weights = qs.map(x => x > 0 ? x : avg);
          const totalW = weights.reduce((s, x) => s + x, 0);
          const doneW = weights.reduce((s, x, i) => s + (doneFlags[i] ? x : 0), 0);
          share = totalW ? doneW / totalW : 0;
        } else {
          share = doneFlags.filter(Boolean).length / group.length;
        }
      }
      value = amount * share;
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

  const result = {
    coDuToan: rows.length > 0, pct: total ? done / total : null,
    total, done, remaining: total - done,
    truocThue: { total: total * truocThue, done: done * truocThue, remaining: (total - done) * truocThue },
    sauHeSo: { total: total * sauHeSo, done: done * sauHeSo, remaining: (total - done) * sauHeSo },
    heSo: { truocThue, sauHeSo },
    byHangMuc: [...byHangMuc.values()].map(x => ({ ...x, pct: x.total ? x.done / x.total : 0 })),
    byCongTac: [...byCongTac.values()].map(x => ({ ...x, pct: x.total ? x.done / x.total : 0 })),
    manual: [...manualRows.values()],
    extras: { count: extra.length, done: extra.filter(it => it.level > 0 || it.doing.size > 0).length, codes: extra.map(it => it.ma) },
  };
  return result;
}

// Đọc tab tùy chọn; gviz trả tab đầu khi tab không tồn tại nên phải kiểm tra tiêu đề.
async function loadOptional(sheetId, tab, valid) {
  try {
    const t = await gviz(sheetId, tab);
    return valid(t) ? t : null;
  } catch (e) { return null; }
}
const loadPlan = sheetId => loadOptional(sheetId, 'Kế hoạch', t => planPoints(t).length > 0);
const loadReportTable = sheetId => loadOptional(sheetId, 'Báo cáo ngày', t => {
  const c = dailyReportColumns(t);
  return !!(c && c.ngay >= 0 && c.kyThuat >= 0 && c.numeric.length);
});
const loadManualTable = sheetId => loadOptional(sheetId, 'Hạng mục thủ công', t => {
  const h = headerMap(t.headers);
  return pick(h, ['Hạng mục']) >= 0 && pick(h, ['% đã làm', '%']) >= 0;
});

if (typeof module !== 'undefined') {
  module.exports = {
    ALL, norm, toIso, cellStr, gviz, loadAll, buildData, cfgGet,
    buildPhotos, groupPhotos, photosToday, loadPhotos,
    derive, progressState, summarize, submissions, latestSubmission,
    paceOf, milestoneSummary, stageBars, groupPace, classificationBars,
    doingTasks, waitingAcceptance, dailyByTask, areaSummary,
    parseMessage, matchSteps, resolveHint, tokenize, inferLoai,
    parsePosition, positionPd, positionMui, layoutMap,
    normalizeProjects, resolveProject, pageHref, loadProjects,
    dailyReportColumns, buildDailyReports, latestReport, reportForDate, reportTypes,
    reportPeople, reportTotal, reportForDisplay, dailyWorkSummary, buildZaloText,
    parseLines, zaloDate, nextDay,
    planPoints, plannedPercent, buildManualProgress, latestManualProgress,
    quantityMap, valueProgress, loadOptional, loadPlan, loadReportTable, loadManualTable,
  };
}
