// Chuyển dữ liệu Sheet DAP cũ sang JSON theo schema chung.
// Chỉ đọc gviz (GET), không ghi lên bất kỳ Sheet nào.
const fs = require('fs');
const path = require('path');

const SHEET_ID = '1iNGqhFO9pOiI1bonv1xwJd6KA9c-5ouiHQ4qN7wF9QA';
const OUT = path.join(__dirname, 'out', 'dap-moi.json');
const OLD_COMMON = process.env.DAP_OLD_COMMON
  || path.join(__dirname, '..', '..', 'dap-pd2-tien-do', 'common.js');
const old = require(OLD_COMMON);
const ours = require(path.join(__dirname, '..', 'common.js'));

const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[đĐ]/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();

function toIso(s) {
  if (!s) return '';
  s = String(s).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return s.slice(0, 10);
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : '';
}

// Giữ cách đọc ô giống common.js của repo DAP cũ.
function cellText(c) {
  if (!c) return '';
  if (typeof c.v === 'string' && /^Date\(/.test(c.v)) {
    const m = c.v.match(/Date\((\d+),(\d+),(\d+)/);
    if (m) return `${m[1]}-${String(+m[2] + 1).padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  }
  if (c.v != null && c.f != null && /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(String(c.f))) return toIso(c.f);
  if (c.f != null) return String(c.f).trim();
  return c.v == null ? '' : String(c.v).trim();
}

async function gviz(sheet) {
  const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&headers=1&sheet=${encodeURIComponent(sheet)}&_=${Date.now()}`;
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Không tải được tab ${sheet} (HTTP ${res.status})`);
  const txt = await res.text();
  const j = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1));
  if (j.status === 'error') throw new Error(`Không đọc được tab ${sheet}`);
  const headers = (j.table.cols || []).map(c => String((c && c.label) || '').trim());
  const width = Math.max(headers.length, ...(j.table.rows || []).map(r => (r.c || []).length), 0);
  const rows = (j.table.rows || []).map(r =>
    Array.from({ length: width }, (_, i) => cellText((r.c || [])[i])));
  return { headers, rows };
}

function columns(headers) {
  const map = new Map();
  headers.forEach((h, i) => {
    const k = norm(h);
    if (k && !map.has(k)) map.set(k, i);
  });
  return (row, ...names) => {
    for (const n of names) {
      const i = map.get(norm(n));
      if (i != null) return row[i] || '';
    }
    return '';
  };
}

function dateText(v) {
  if (!v) return '';
  const iso = toIso(v);
  if (!iso) throw new Error(`Ngày không hợp lệ: ${v}`);
  return iso;
}

// Dùng đúng pilePos/beamPos của DAP cũ, đổi sang dạng parsePosition() của repo mới đọc được.
function position(loai, ma) {
  let vt = '';
  if (loai === 'Cọc') {
    const p = old.pilePos(ma);
    if (p) vt = `${p.row}-${p.num}`;
  } else {
    const p = old.beamPos(ma);
    if (p) {
      if (p.r1 !== p.r2 && p.c1 !== p.c2) {
        throw new Error(`Danh mục ${ma}: dầm chéo ${p.r1}-${p.r2}-${p.c1}-${p.c2} chưa có dạng vị trí chung`);
      }
      vt = p.r1 !== p.r2 ? `${p.r1}-${p.r2}-${p.c1}` : `${p.r1}-${p.c1}-${p.c2}`;
    }
  }
  if (vt) {
    const q = ours.parsePosition(vt);
    const kind = loai === 'Cọc' ? 'pile' : 'beam';
    if (!q || q.kind !== kind) throw new Error(`Danh mục ${ma}: vị trí "${vt}" không đọc được`);
  }
  return vt;
}

async function main() {
  const [cfg, dm, nk] = await Promise.all([
    gviz('Cấu hình'),
    gviz('Danh mục'),
    gviz('Nhật ký'),
  ]);

  const cfgCol = columns(cfg.headers);
  const cfgRows = [['Khóa', 'Giá trị']];
  for (const r of cfg.rows) {
    const k = cfgCol(r, 'Khóa').trim();
    if (k) cfgRows.push([k, cfgCol(r, 'Giá trị')]);
  }
  const allow = cfgRows.find(r => norm(r[0]) === norm('Cho phép form ghi'));
  if (allow) allow[1] = 'Có';
  else cfgRows.push(['Cho phép form ghi', 'Có']);

  const ctRows = [['Nhóm', 'Thứ tự', 'Công tác']];
  for (const [nhom, stages] of Object.entries(old.STAGES)) {
    stages.forEach(([, name], i) => ctRows.push([nhom, i + 1, name]));
  }

  const dmCol = columns(dm.headers);
  const dmRows = [['Mã', 'Loại', 'Nhóm', 'Phân loại', 't (cm)', 'Khu vực', 'Vị trí', 'Nguồn', 'Ghi chú']];
  for (const r of dm.rows) {
    const ma = dmCol(r, 'Mã').trim();
    if (!ma) continue;
    const loai = dmCol(r, 'Loại').trim();
    if (!old.STAGES[loai]) throw new Error(`Danh mục ${ma}: Loại "${loai}" không có trong STAGES`);
    dmRows.push([
      ma, loai, loai, dmCol(r, 'Nhóm'), dmCol(r, 't (cm)'), dmCol(r, 'Khu vực'),
      position(loai, ma), dmCol(r, 'Nguồn'), dmCol(r, 'Ghi chú'),
    ]);
  }

  const nkCol = columns(nk.headers);
  const nkRows = [['Ngày', 'Mã cấu kiện', 'Công tác', 'Trạng thái', 'Số BBNT', 'Người nhập',
    'Ghi chú', 'ID lần nhập', 'Thời điểm nhập', 'Hủy']];
  for (const r of nk.rows) {
    const ma = nkCol(r, 'Mã').trim();
    if (!ma) continue;
    const loai = nkCol(r, 'Loại').trim();
    const code = nkCol(r, 'Mã CT').trim();
    const stage = (old.STAGES[loai] || []).find(([k]) => k === code);
    if (!stage) throw new Error(`Nhật ký: ${ma} có Loại "${loai}" / Mã CT "${code}" không khớp STAGES`);
    const tt = nkCol(r, 'Trạng thái').trim();
    nkRows.push([
      dateText(nkCol(r, 'Ngày')),
      ma,
      stage[1],
      tt === 'Bắt đầu' ? 'Đang làm' : tt,
      nkCol(r, 'Số BBNT'),
      nkCol(r, 'Người nhập'),
      nkCol(r, 'Ghi chú'),
      nkCol(r, 'ID lần nhập'),
      dateText(nkCol(r, 'Thời điểm nhập')),
      nkCol(r, 'Hủy'),
    ]);
  }

  if (dmRows.length < 2) throw new Error('Tab Danh mục không có dòng nào.');
  if (nkRows.length < 2) throw new Error('Tab Nhật ký không có dòng nào.');

  const out = {
    'Cấu hình': cfgRows,
    'Công tác': ctRows,
    'Danh mục': dmRows,
    'Nhật ký': nkRows,
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(out, null, 2) + '\n', 'utf8');

  const cancelled = nkRows.slice(1).filter(r => r[9]).length;
  const active = nkRows.length - 1 - cancelled;
  const noPos = dmRows.slice(1).filter(r => !r[6]).length;
  console.log(`Đã ghi ${OUT}`);
  console.log(`Cấu hình: ${cfgRows.length - 1} khóa`);
  console.log(`Công tác: ${ctRows.length - 1} bước`);
  console.log(`Danh mục: ${dmRows.length - 1} cấu kiện (${noPos} không có vị trí)`);
  console.log(`Nhật ký: ${nkRows.length - 1} dòng (${active} hiệu lực, ${cancelled} đã hủy)`);
}

main().catch(e => {
  console.error(e.stack || e);
  process.exit(1);
});
