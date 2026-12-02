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

  return { cfg, items, stepsByGroup, log, allLog, warnings };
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
      st: steps.map(n => ({ ten: n, bd: '', xong: '', done: false, bbnt: new Set() })),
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

function summarize(items, log, cfg, today) {
  const its = derive(items, log);
  const isExtra = it => it.phatSinh || norm(it.nguon).includes('phat sinh');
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
    if (s.xong) daily.set(s.xong, (daily.get(s.xong) || 0) + 1);
  }));
  const daily14 = Array.from({ length: 14 }, (_, i) => {
    const date = addDays(today, i - 13);
    return { date, count: daily.get(date) || 0 };
  });
  const speed7 = daily14.slice(-7).reduce((s, d) => s + d.count, 0) / 7;
  const remaining = Math.max(0, totalSteps - doneSteps);
  const behind = !!(deadline && daysLeft != null && remaining > 0
    && (daysLeft < 0 || speed7 <= 0 || remaining / speed7 > daysLeft));

  return {
    items: its, design, extra, totalSteps, doneSteps, pct,
    deadline, start, daysLeft, behind, speed7, daily14, accepted, bbnt,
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
        warnings.push(`Vị trí ${raw.toUpperCase()} trùng ${vs.map(x => x.ma).join(', ')} — hãy gõ mã cấu kiện.`);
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

if (typeof module !== 'undefined') {
  module.exports = {
    ALL, norm, toIso, cellStr, gviz, loadAll, buildData, cfgGet,
    buildPhotos, groupPhotos, photosToday, loadPhotos,
    derive, progressState, summarize, submissions, latestSubmission,
    parseMessage, matchSteps, resolveHint, tokenize, inferLoai,
    parsePosition, positionPd, positionMui, layoutMap,
    normalizeProjects, resolveProject, pageHref, loadProjects,
  };
}
