const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'du-an.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');

assert.match(html, /class="heat-cell \$\{cls\(c\.codes\.length\)\}"[^>]*>\$\{c\.codes\.length \?/);
assert.doesNotMatch(css, /\.anim\.heat-frame\s+\.heat-cell\s*\{\s*opacity:\s*0/);
assert.ok(html.includes('style="width:${pct * 100}%"'), 'thanh tiến độ phải dùng tỷ lệ đã chuẩn hóa');
assert.match(html, /view = segIndex < 0\s*\? \{ x: -1500, y: -5000,/,
  'mặt bằng DAP chừa khoảng trống phía trên mép cầu cho vòng trục');
assert.match(html, /site-axis-ring" cx="\$\{m\.x\}" cy="-3500"/,
  'vòng tên trục nằm phía trên mép cầu');
assert.match(html, /const ly = side === 'far-above' \? p\.y - 2100 : side === 'above' \? p\.y - 720/,
  'nhãn cọc hàng E nằm sát ô cọc');
assert.match(html, /label: 'Phát sinh đã hoàn thành'[\s\S]*?hint: `\$\{done\}\/\$\{list\.length\} xong · \$\{list\.length - done\} đang làm`/,
  'thanh phát sinh ghi rõ số đã xong và đang làm');
assert.match(css, /\.titleblock:not\(\.titleblock--footer\)\s*\{[^}]*grid-template-columns:\s*repeat\(3,/,
  'khung tên đầu trang dùng ba cột');
assert.doesNotMatch(html, /s-curve__proj-label|const projLabel/,
  'nhãn dự báo không còn nằm trong SVG');
assert.match(html, /Theo tốc độ 7 ngày gần nhất, \$\{proj\.reaches100 \? `dự kiến xong \$\{esc\(fd\(proj\.endDate\)\.slice\(0, 5\)\)\}` : `đến hạn dự kiến đạt <strong>/,
  'caption ghi ngày hoàn tất hoặc phần trăm dự kiến đến hạn');
assert.match(html, /chart__caption\$\{projPath && !proj\.reaches100 \? ' is-slow' : ''\}/,
  'caption dự báo chậm dùng trạng thái cảnh báo');
assert.match(html, /todayAnchor === 'end' \? -4 : 4\).*text-anchor="\$\{todayAnchor\}"/,
  'nhãn hôm nay chuyển sang trái khi gần mép phải');
console.log('ok  hiển thị ô sản lượng và thanh tỷ lệ đúng dữ liệu');
