// Đối chiếu tiến độ: derive() của repo DAP cũ trên dữ liệu cũ
// với derive() của repo này trên tools/out/dap-moi.json.
const fs = require('fs');
const path = require('path');

const OLD_COMMON = process.env.DAP_OLD_COMMON
  || path.join(__dirname, '..', '..', 'dap-pd2-tien-do', 'common.js');
const old = require(OLD_COMMON);
const ours = require(path.join(__dirname, '..', 'common.js'));
const JSON_PATH = path.join(__dirname, 'out', 'dap-moi.json');

const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[đĐ]/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();

const table = rows => ({ headers: (rows && rows[0]) || [], rows: (rows || []).slice(1) });

function stageList(it) {
  return old.STAGES[it.loai] || [];
}

function oldDone(it) {
  const out = new Map();
  for (const [code, name] of stageList(it)) {
    const s = it.st && it.st[code];
    if (s && s.done) {
      out.set(code, {
        name,
        bd: s.bd || '',
        xong: s.xong || '',
        bbnt: String(s.bbnt || '').trim(),
      });
    }
  }
  return out;
}

function newDone(it, byName) {
  const out = new Map();
  for (const s of it.st || []) {
    if (!s.done) continue;
    const hit = byName.get(norm(s.ten));
    if (!hit) continue;
    out.set(hit.code, {
      name: hit.name,
      bd: s.bd || '',
      xong: s.xong || '',
      bbnt: [...(s.bbnt || [])].join(', '),
    });
  }
  return out;
}

async function main() {
  const oldData = await old.loadAll();
  const oldItems = old.derive(oldData.items, oldData.log);

  const raw = JSON.parse(fs.readFileSync(JSON_PATH, 'utf8'));
  for (const tab of ['Cấu hình', 'Công tác', 'Danh mục', 'Nhật ký']) {
    if (!Array.isArray(raw[tab])) throw new Error(`JSON thiếu tab ${tab}`);
  }
  const data = ours.buildData({
    cfg: table(raw['Cấu hình']),
    ct: table(raw['Công tác']),
    dm: table(raw['Danh mục']),
    nk: table(raw['Nhật ký']),
  });
  const newItems = ours.derive(data.items, data.log);

  const diffs = [];
  const oldBy = new Map(oldItems.map(it => [it.ma, it]));
  const newBy = new Map(newItems.map(it => [it.ma, it]));

  for (const ma of oldBy.keys()) if (!newBy.has(ma)) diffs.push(`${ma}: thiếu trong JSON mới`);
  for (const ma of newBy.keys()) if (!oldBy.has(ma)) diffs.push(`${ma}: thừa trong JSON mới`);

  for (const [ma, a] of oldBy) {
    const b = newBy.get(ma);
    if (!b) continue;
    if (a.loai !== b.loai) diffs.push(`${ma}: loại cũ "${a.loai}" ≠ mới "${b.loai}"`);

    const stages = stageList(a);
    const expected = stages.map(([, name]) => name);
    const actual = b.steps || [];
    if (expected.join('\u0000') !== actual.join('\u0000')) {
      diffs.push(`${ma}: chuỗi công tác khác\n      cũ:  ${expected.join(' → ')}\n      mới: ${actual.join(' → ')}`);
    }

    const byName = new Map(stages.map(([code, name]) => [norm(name), { code, name }]));
    const od = oldDone(a);
    const nd = newDone(b, byName);

    for (const [code, s] of od) {
      const t = nd.get(code);
      if (!t) { diffs.push(`${ma} · ${s.name}: cũ Xong, mới chưa`); continue; }
      if (s.xong !== t.xong) diffs.push(`${ma} · ${s.name}: ngày xong cũ ${s.xong || '(trống)'} ≠ mới ${t.xong || '(trống)'}`);
      if (s.bd !== t.bd) diffs.push(`${ma} · ${s.name}: ngày bắt đầu cũ ${s.bd || '(trống)'} ≠ mới ${t.bd || '(trống)'}`);
      if (s.bbnt !== t.bbnt) diffs.push(`${ma} · ${s.name}: BBNT cũ "${s.bbnt}" ≠ mới "${t.bbnt}"`);
    }
    for (const [code, t] of nd) {
      if (!od.has(code)) diffs.push(`${ma} · ${t.name}: mới Xong, cũ chưa`);
    }

    if ((a.lastDate || '') !== (b.last || '')) {
      diffs.push(`${ma}: ngày cuối cũ ${a.lastDate || '(trống)'} ≠ mới ${b.last || '(trống)'}`);
    }
    if (a.buoc !== b.level) diffs.push(`${ma}: bước cũ ${a.buoc} ≠ mới ${b.level}`);
  }

  const oldDoneTotal = oldItems.reduce((n, it) => n + oldDone(it).size, 0);
  const newDoneTotal = newItems.reduce((n, it) => n + (it.st || []).filter(s => s.done).length, 0);
  const oldNtTotal = oldItems.reduce((n, it) => {
    let c = 0;
    for (const [code] of stageList(it)) {
      const s = it.st && it.st[code];
      if (s && String(s.bbnt || '').trim()) c++;
    }
    return n + c;
  }, 0);
  const newNtTotal = newItems.reduce((n, it) => n + it.accepted.size, 0);
  const cancelled = data.allLog.length - data.log.length;
  const ok = (a, b) => (a === b ? 'OK' : 'LỆCH');

  console.log('Đối chiếu DAP cũ → JSON mới\n');
  if (diffs.length) {
    console.log(`Sai lệch (${diffs.length}):`);
    diffs.forEach(d => console.log('  - ' + d));
  } else {
    console.log('Không có sai lệch theo từng cấu kiện.');
  }

  console.log('\nTổng hợp:');
  console.log(`  Cấu kiện:      ${oldItems.length} = ${newItems.length}  ${ok(oldItems.length, newItems.length)}`);
  console.log(`  Dòng nhật ký:  ${oldData.log.length} = ${data.log.length}  ${ok(oldData.log.length, data.log.length)}`
    + `  (JSON ${data.allLog.length} dòng, ${cancelled} đã hủy)`);
  console.log(`  Công tác xong: ${oldDoneTotal} = ${newDoneTotal}  ${ok(oldDoneTotal, newDoneTotal)}`);
  console.log(`  Nghiệm thu:    ${oldNtTotal} = ${newNtTotal}  ${ok(oldNtTotal, newNtTotal)}`);

  console.log(`\nKết luận: ${diffs.length ? 'LỆCH' : 'KHỚP'}`);
  if (diffs.length) process.exitCode = 1;
}

main().catch(e => {
  console.error(e.stack || e);
  process.exit(1);
});
