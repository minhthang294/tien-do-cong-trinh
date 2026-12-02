// Test bộ chuyển dự toán bằng dữ liệu giả, không đọc file thật.
// Chạy: node test/estimate.test.js
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok  ' + name); }
  catch (e) { console.error('FAIL ' + name + '\n     ' + e.message); process.exitCode = 1; }
}

test('chuyển dự toán: tự kiểm tra cộng tổng, gán công tác và hệ số thuế', () => {
  const py = spawnSync('python', ['-I', path.join(__dirname, '..', 'tools', 'chuyen-du-toan.py'), '--self-test'], {
    encoding: 'utf8',
  });
  if (py.error && py.error.code === 'ENOENT') {
    console.log('bỏ qua: không có python trên máy này');
    return;
  }
  assert.equal(py.status, 0, py.stderr || py.stdout);
  assert.match(py.stdout, /ok/);
});

test('chuyển PD3: tự kiểm tra diện tích trám vá và nhóm dầm bong vỡ', () => {
  const py = spawnSync('python', ['-I', path.join(__dirname, '..', 'tools', 'chuyen-pd3.py'), '--self-test'], {
    encoding: 'utf8',
  });
  if (py.error && py.error.code === 'ENOENT') {
    console.log('bỏ qua: không có python trên máy này');
    return;
  }
  assert.equal(py.status, 0, py.stderr || py.stdout);
  assert.match(py.stdout, /ok|bỏ qua/);
});

test('chuyển PD1: tự kiểm tra công thức DGKL coc và vị trí', () => {
  const py = spawnSync('python', ['-I', path.join(__dirname, '..', 'tools', 'chuyen-pd1.py'), '--self-test'], {
    encoding: 'utf8',
  });
  if (py.error && py.error.code === 'ENOENT') {
    console.log('bỏ qua: không có python trên máy này');
    return;
  }
  assert.equal(py.status, 0, py.stderr || py.stdout);
  assert.match(py.stdout, /ok/);
});

console.log(`\n${passed} test xong.`);
