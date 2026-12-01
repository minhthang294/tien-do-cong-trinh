// Dùng chung cho form nhập (nhap.html) và test bộ đọc tin. Dashboard index.html giữ nguyên code riêng.
// Chạy được trong browser lẫn Node, không cần thư viện.

const SHEET_ID = '17zurasvU-54SQCI0ZiX64AmdEGYGtky0dJecA9SoFGc';
const ALL = 'Hoàn thành toàn bộ';

const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[đĐ]/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();

function toIso(s) {
  if (!s) return '';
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

async function gviz(sheet, cols, head) {
  const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&headers=1&sheet=${encodeURIComponent(sheet)}&_=${Date.now()}`;
  const txt = await (await fetch(url, { cache: 'no-store' })).text();
  const j = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1));
  if (j.status === 'error') throw new Error('Không đọc được tab ' + sheet);
  // gviz trả tab đầu tiên nếu sai tên, nên kiểm tra tiêu đề
  if (head && norm(j.table.cols[0] && j.table.cols[0].label) !== norm(head)) {
    throw new Error(`Tab "${sheet}" thiếu hoặc đã đổi tiêu đề cột`);
  }
  return j.table.rows.map(r => Array.from({ length: cols }, (_, i) => cellStr(r.c && r.c[i])));
}

async function loadAll() {
  const [cfgRows, dm, ct, nk] = await Promise.all([
    gviz('Cấu hình', 2, 'Khóa'),
    gviz('Danh mục', 7, 'Mã'),
    gviz('Công tác', 3, 'Nhóm'),
    gviz('Nhật ký', 7, 'Ngày'),
  ]);
  const byGroup = new Map();
  ct.forEach(([g, o, n], i) => {
    if (!g || !n) return;
    if (!byGroup.has(g)) byGroup.set(g, []);
    byGroup.get(g).push([Number(o) || i + 1, n, i]);
  });
  const stepsByGroup = new Map([...byGroup].map(([g, a]) =>
    [g, a.sort((x, y) => x[0] - y[0] || x[2] - y[2]).map(x => x[1])]));
  const items = dm.filter(r => r[0] && stepsByGroup.has(r[2])).map(([ma, loai, nhom, pd, mui, vt, ghichu]) =>
    ({ ma, loai, nhom, pd, mui, vt, ghichu, steps: stepsByGroup.get(nhom) }));
  const log = nk.filter(r => r[1]).map(([ngay, ma, ten, tt, bbnt, nguoi, ghichu]) =>
    ({ ngay: toIso(ngay) || ngay, ma, ten, tt, bbnt, nguoi, ghichu }));
  const cfg = new Map(cfgRows.filter(r => r[0]).map(r => [norm(r[0]), r[1]]));
  return { cfg, items, stepsByGroup, log };
}

const cfgGet = (cfg, key) => (cfg instanceof Map ? cfg.get(norm(key)) : (cfg || {})[key]) || '';

// Trạng thái từng mã từ Nhật ký: level = số bước đã xong cao nhất (0 = chưa làm).
function progressState(items, log) {
  const byMa = new Map(items.map(it => [norm(it.ma), it]));
  const st = new Map(items.map(it => [norm(it.ma), { level: 0, doing: new Set(), done: new Set(), last: '' }]));
  (log || []).forEach(r => {
    const tt = norm(r.tt);
    if (tt === 'huy' || tt !== 'xong' && tt !== 'dang lam') return;
    const date = toIso(r.ngay) || r.ngay || '';
    String(r.ma || '').split(/[,;\n]+/).map(s => s.trim()).filter(Boolean).forEach(code => {
      const it = byMa.get(norm(code)), s = st.get(norm(code));
      if (!it || !s) return;
      const idx = norm(r.ten) === norm(ALL) ? it.steps.length - 1 : it.steps.findIndex(n => norm(n) === norm(r.ten));
      if (idx < 0) return;
      if (date > s.last) s.last = date;
      if (tt === 'dang lam') { s.doing.add(idx); return; }
      s.done.add(idx);
      s.level = Math.max(s.level, idx + 1);
    });
  });
  return st;
}

// [regex trên chữ đã bỏ dấu, mã gợi ý]. Thứ tự quyết định khi trùng vị trí.
const TASK_ALIASES = [
  [/\b(?:hoan thanh toan bo|xong toan bo|hoan thanh)\b/g, 'all'],
  [/\bdao bun\b/g, 'daobun'],
  [/\bbom keo(?: vet nut)?\b|\bvet nut\b/g, 'bomkeo'],
  [/\b(?:quet|lan) (?:keo )?epoxy(?: bao ve)?\b|\bepoxy\b/g, 'epoxy'],
  [/\b(?:noi tam )?vo(?: composite)?\b|\bcomposite\b/g, 'vo'],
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
  epoxy: 'epoxy', bomkeo: 'bơm keo', vo: 'vỏ composite', vankhuon: 'ván khuôn', vua: 'vữa',
  tram: 'trám', soi: 'dán sợi', son: 'sơn', thep: 'cốt thép', betong: 'đổ bê tông',
};

const STEP_MATCH = {
  daobun: /\bdao bun\b/,
  bomkeo: /\bbom keo\b|\bvet nut\b/,
  epoxy: /\b(?:quet|lan)\b.*\bepoxy\b|\bepoxy\b/,
  vo: /\bvo\b|\bcomposite\b/,
  vankhuon: /\bvan khuon\b|\bbit day\b/,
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
  return idx;
}

const resolveHint = (steps, hint) => {
  if (hint === 'all') return ALL;
  const i = matchSteps(steps || [], hint)[0];
  return i == null ? '' : steps[i];
};

const CODE_RE = /\b(?:[a-z]{1,3}-\d{1,3}(?:-[a-z])?|[a-z]{1,3}\d{1,3}[a-z]?(?:-[a-z])?)\b/g;
const tokenize = seg => [...String(seg || '').matchAll(CODE_RE)].map(m => m[0]);

function inferLoai(ma) {
  const s = String(ma || '').toUpperCase();
  if (/^DT/.test(s)) return 'Đệm tàu';
  if (/-B$/.test(s)) return 'Bản';
  if (/^[HL]/.test(s)) return 'Dầm';
  return 'Cọc';
}

const PD_RANGES = { 1: [1, 33], 2: [34, 65], 3: [66, 98], 4: [99, 132], 5: [133, 165] };
function positionPd(vt) {
  const m = /^([A-G])-(\d+)$/i.exec(String(vt || ''));
  if (!m) return '';
  for (const [pd, [a, b]] of Object.entries(PD_RANGES)) if (+m[2] >= a && +m[2] <= b) return pd;
  return '';
}
const positionMui = pd => (+pd >= 1 && +pd <= 3 ? '1' : +pd === 4 || +pd === 5 ? '2' : '');

// text: tin nhắn; items: danh mục (có steps); today: yyyy-mm-dd; state: progressState().
// Trả về {date, rows:[{ma,loai,nhom,vt,ten,tt,bbnt,known,warn}], warnings:[]}
function parseMessage(text, items, today, state) {
  const warnings = [], rows = [], st = state || new Map();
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
      return { it: null, ma, vt: /^[a-g]-\d+$/.test(key) ? ma : '', loai: inferLoai(ma) };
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
    if (!isNT) {
      warnings.push('Không thấy tên công tác nào (đục, quét keo, vỏ composite, ván khuôn, vữa, trám, dán sợi, sơn…).');
      return { date, rows, warnings };
    }
    const codes = codesIn(t);
    if (!codes.length) { warnings.push('Nghiệm thu nhưng chưa có mã cấu kiện.'); return { date, rows, warnings }; }
    add(codes, [{ hint: 'all' }], 'Xong');
    return { date, rows, warnings };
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
    add(codes, batch, isNT ? 'Xong' : pendingStart ? 'Đang làm' : 'Xong');
  });
  return { date, rows, warnings };
}

if (typeof module !== 'undefined') {
  module.exports = {
    SHEET_ID, ALL, norm, toIso, gviz, loadAll, cfgGet, progressState,
    parseMessage, matchSteps, resolveHint, tokenize, inferLoai, positionPd, positionMui,
  };
}
