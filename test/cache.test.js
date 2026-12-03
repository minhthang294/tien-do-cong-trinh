// Test cache-busting: mọi script/CSS nội bộ dùng cùng một ?v=APP_VERSION.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { APP_VERSION } = require('../common.js');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok  ' + name); }
  catch (e) { console.error('FAIL ' + name + '\n     ' + e.message); process.exitCode = 1; }
}

const root = path.join(__dirname, '..');
const pages = ['index.html', 'du-an.html', 'nhap.html', 'bao-cao.html', 'anh.html'];
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const urls = html => [...html.matchAll(/(?:<script[^>]+src|<link[^>]+href)="([^"]+)"/g)].map(m => m[1]);
const internal = url => !/^https?:|^data:|^#/.test(url);

test('APP_VERSION là một hằng duy nhất trong common.js', () => {
  assert.match(APP_VERSION, /^\d{4}-\d{2}-\d{2}-\d+$/);
  const common = read('common.js');
  assert.match(common, new RegExp(`const APP_VERSION = '${APP_VERSION.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}'`));
});

test('mọi trang dùng cùng ?v=APP_VERSION cho script và stylesheet nội bộ', () => {
  pages.forEach(page => {
    const html = read(page);
    urls(html).filter(internal).forEach(url => {
      assert.ok(url.includes(`?v=${APP_VERSION}`), `${page}: ${url} thiếu ?v=${APP_VERSION}`);
    });
    assert.ok(html.includes(`styles.css?v=${APP_VERSION}`), `${page} thiếu styles.css có phiên bản`);
    assert.ok(html.includes(`common.js?v=${APP_VERSION}`), `${page} thiếu common.js có phiên bản`);
  });
});

test('styles.css phiên bản hóa tokens.css và base.css', () => {
  const css = read('styles.css');
  assert.ok(css.includes(`@import url("./tokens.css?v=${APP_VERSION}")`));
  assert.ok(css.includes(`@import url("./base.css?v=${APP_VERSION}")`));
});

console.log(`\n${passed} test xong.`);
