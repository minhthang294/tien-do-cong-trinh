#!/usr/bin/env python
# Tạo file .xlsx mẫu cho công trình mới từ 3 CSV (Cấu hình, Công tác, Danh mục).
# Chỉ ghi file .xlsx trên máy; không đọc/ghi Google Sheet.
import argparse
import csv
import json
import os
import subprocess
import sys
import tempfile
from collections import Counter

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COMMON_JS = os.path.join(ROOT, 'common.js')

# Khớp đúng HEADERS trong apps-script/Code.gs.
HEADERS = {
    'Cấu hình': ['Khóa', 'Giá trị'],
    'Công tác': ['Nhóm', 'Thứ tự', 'Công tác'],
    'Danh mục': ['Mã', 'Loại', 'Nhóm', 'Khu vực', 'Mũi', 'Vị trí', 'Nguồn', 't (cm)', 'Phân loại', 'Ghi chú'],
    'Nhật ký': ['Ngày', 'Mã cấu kiện', 'Công tác', 'Trạng thái', 'Số BBNT', 'Người nhập', 'Ghi chú', 'ID lần nhập', 'Thời điểm nhập', 'Hủy'],
    'Báo cáo ngày': ['Ngày', 'CHT', 'Kỹ thuật', 'Lái xe', 'Bảo vệ', 'Công nhân', 'Việc khác', 'Dự kiến', 'Người nhập', 'ID lần nhập', 'Thời điểm nhập', 'Hủy'],
    'Hạng mục thủ công': ['Hạng mục', '% đã làm', 'Ngày', 'Người nhập', 'ID lần nhập', 'Thời điểm nhập', 'Hủy'],
    'Ảnh': ['Ngày', 'Link ảnh', 'File ID', 'Người tải', 'Ghi chú', 'ID lần tải', 'Thời điểm tải', 'Hủy'],
}
TABS = list(HEADERS)
DM_COLUMNS = ['Mã', 'Loại', 'Nhóm', 'Khu vực', 'Mũi', 'Vị trí', 'Nguồn', 't (cm)', 'Phân loại', 'Ghi chú']


def read_csv(path):
    with open(path, newline='', encoding='utf-8-sig') as f:
        rows = list(csv.DictReader(f))
    return [{(k or '').strip(): (v or '').strip() for k, v in r.items()} for r in rows]


def read_inputs(src):
    cfg_rows = read_csv(os.path.join(src, 'cau-hinh.csv'))
    task_rows = read_csv(os.path.join(src, 'cong-tac.csv'))
    dm_rows = read_csv(os.path.join(src, 'danh-muc.csv'))
    return cfg_rows, task_rows, dm_rows


def config_values(cfg_rows):
    out = []
    seen = set()
    for r in cfg_rows:
        k = r.get('Khóa', '')
        v = r.get('Giá trị', '')
        if not k:
            continue
        out.append((k, v))
        seen.add(k)
    if 'Cho phép form ghi' not in seen:
        out.append(('Cho phép form ghi', 'Có'))
    else:
        out = [(k, 'Có' if k == 'Cho phép form ghi' else v) for k, v in out]
    return out


def task_rows_for_sheet(task_rows):
    out = []
    for i, r in enumerate(task_rows):
        nhom = r.get('Nhóm', '')
        ten = r.get('Công tác', '')
        if not nhom or not ten:
            continue
        out.append((nhom, r.get('Thứ tự', '') or i + 1, ten))
    return out


def dm_rows_for_sheet(dm_rows):
    out = []
    for r in dm_rows:
        ma = (r.get('Mã') or '').upper()
        if not ma:
            continue
        row = {
            'Mã': ma,
            'Loại': r.get('Loại', ''),
            'Nhóm': r.get('Nhóm', ''),
            'Khu vực': r.get('Khu vực', r.get('Phân đoạn', '')),
            'Mũi': r.get('Mũi', ''),
            'Vị trí': r.get('Vị trí', ''),
            'Nguồn': r.get('Nguồn', ''),
            't (cm)': r.get('t (cm)', r.get('t', '')),
            'Phân loại': r.get('Phân loại', ''),
            'Ghi chú': r.get('Ghi chú', ''),
        }
        out.append(row)
    return out


def parse_positions(positions):
    """Trả về list kết quả parsePosition của common.js, hoặc None nếu không chạy được node."""
    if not positions:
        return []
    script = ("const {parsePosition}=require(process.argv[1]);"
              "const list=JSON.parse(process.argv[2]);"
              "console.log(JSON.stringify(list.map(v=>parsePosition(v))));")
    try:
        run = subprocess.run(
            ['node', '-e', script, COMMON_JS, json.dumps(positions)],
            capture_output=True, text=True, encoding='utf-8', timeout=30,
        )
    except (FileNotFoundError, subprocess.TimeoutExpired):
        return None
    if run.returncode != 0:
        return None
    try:
        return json.loads(run.stdout)
    except ValueError:
        return None


def validate(task_rows, dm_rows, cfg_rows):
    errors, warnings = [], []
    groups = {r.get('Nhóm', '') for r in task_rows if r.get('Nhóm')}
    seen = set()
    for r in dm_rows:
        ma = (r.get('Mã') or '').upper()
        if not ma:
            continue
        if ma in seen:
            errors.append('Mã trùng: ' + ma)
        seen.add(ma)
        nhom = r.get('Nhóm', '')
        if nhom not in groups:
            errors.append(f'{ma}: nhóm "{nhom}" không có trong Công tác.')
    positions = [((r.get('Mã') or '').upper(), r.get('Vị trí', '')) for r in dm_rows if r.get('Vị trí')]
    parsed = parse_positions([vt for _, vt in positions])
    if parsed is None:
        warnings.append('Không chạy được kiểm tra Vị trí bằng common.js (thiếu node).')
    else:
        for (ma, vt), p in zip(positions, parsed):
            if p is None:
                warnings.append(f'{ma}: Vị trí "{vt}" không parse được, vẫn giữ nguyên trong Danh mục.')
    return errors, warnings


def summary(dm_rows):
    counts = Counter(
        (r.get('Loại', '') or '—', r.get('Phân loại', '') or '—', r.get('Khu vực', '') or '—')
        for r in dm_rows
    )
    return counts


def write_workbook(out, cfg_rows, task_rows, dm_rows):
    wb = Workbook()
    wb.remove(wb.active)
    for name in TABS:
        ws = wb.create_sheet(name)
        ws.append(HEADERS[name])
        ws.freeze_panes = 'A2'
        for cell in ws[1]:
            cell.font = Font(bold=True)
    cfg = wb['Cấu hình']
    for k, v in config_values(cfg_rows):
        cfg.append([k, v])
    ct = wb['Công tác']
    for row in task_rows_for_sheet(task_rows):
        ct.append(list(row))
    dm = wb['Danh mục']
    for row in dm_rows_for_sheet(dm_rows):
        dm.append([row[c] for c in DM_COLUMNS])
    parent = os.path.dirname(os.path.abspath(out))
    os.makedirs(parent, exist_ok=True)
    wb.save(out)


def build(src, out):
    cfg_rows, task_rows, dm_rows = read_inputs(src)
    errors, warnings = validate(task_rows, dm_rows, cfg_rows)
    for w in warnings:
        print('cảnh báo: ' + w)
    if errors:
        for e in errors:
            print('lỗi: ' + e)
        return 1
    print('Tóm tắt theo Loại × Phân loại × Khu vực:')
    for (loai, phanloai, khu), n in sorted(summary(dm_rows).items()):
        print(f'  {loai} / {phanloai} / {khu}: {n}')
    write_workbook(out, cfg_rows, task_rows, dm_rows)
    print('Đã ghi ' + out)
    return 0


def self_test():
    with tempfile.TemporaryDirectory() as tmp:
        src = os.path.join(tmp, 'src')
        os.makedirs(src)
        with open(os.path.join(src, 'cau-hinh.csv'), 'w', encoding='utf-8', newline='') as f:
            f.write('Khóa,Giá trị\nTên công trình,CSB – Giả\nNgày khởi công,\nHạn hoàn thành,\n')
        with open(os.path.join(src, 'cong-tac.csv'), 'w', encoding='utf-8', newline='') as f:
            f.write('Nhóm,Thứ tự,Công tác\nCọc I.1,1,Đục hà\nCọc I.1,2,Bơm vữa\nKhoang I.1,1,Vệ sinh\nDầm I.1,1,Mài\n')
        with open(os.path.join(src, 'danh-muc.csv'), 'w', encoding='utf-8', newline='') as f:
            f.write('Mã,Loại,Nhóm,Phân loại,Khu vực,Vị trí,Nguồn,Ghi chú,t (cm)\n'
                    'CC1,Cọc,Cọc I.1,I,Cầu chính,A-3,Thiết kế,,40\n'
                    'CC2,Cọc,Cọc I.1,I,Cầu chính,A-4,Thiết kế,,\n'
                    'CD1,Cọc,Cọc I.1,I,Cầu dẫn,1-10,Thiết kế,,\n'
                    'K1,Khoang đáy bản mặt cầu,Khoang I.1,I,Cầu chính,A-B-3-4,Thiết kế,,\n'
                    'D1,Dầm,Dầm I.1,I,Cầu chính,A-B-3,Thiết kế,,\n')
        out = os.path.join(tmp, 'cong-trinh.xlsx')
        assert build(src, out) == 0
        wb = load_workbook(out)
        assert wb.sheetnames == TABS, wb.sheetnames
        for name in TABS:
            assert [c.value for c in wb[name][1]] == HEADERS[name], name
        cfg = {r[0].value: r[1].value for r in wb['Cấu hình'].iter_rows(min_row=2)}
        assert cfg['Cho phép form ghi'] == 'Có'
        assert cfg['Tên công trình'] == 'CSB – Giả'
        assert wb['Nhật ký'].max_row == 1
        dm = [ ['' if c.value is None else str(c.value) for c in r] for r in wb['Danh mục'].iter_rows(min_row=2) ]
        assert dm[0] == ['CC1', 'Cọc', 'Cọc I.1', 'Cầu chính', '', 'A-3', 'Thiết kế', '40', 'I', '']
        assert [r[0] for r in dm] == ['CC1', 'CC2', 'CD1', 'K1', 'D1']

        # Mã trùng và nhóm lạ phải chặn trước khi ghi file.
        bad_src = os.path.join(tmp, 'bad')
        os.makedirs(bad_src)
        for name in ('cau-hinh.csv', 'cong-tac.csv'):
            with open(os.path.join(src, name), 'rb') as a, open(os.path.join(bad_src, name), 'wb') as b:
                b.write(a.read())
        with open(os.path.join(bad_src, 'danh-muc.csv'), 'w', encoding='utf-8', newline='') as f:
            f.write('Mã,Loại,Nhóm,Vị trí\nCC1,Cọc,Cọc I.1,A-3\nCC1,Cọc,Cọc I.1,A-4\nX9,Cọc,Nhóm lạ,A-9\n')
        bad_out = os.path.join(tmp, 'bad.xlsx')
        assert build(bad_src, bad_out) == 1
        assert not os.path.exists(bad_out)

        # Vị trí sai chỉ cảnh báo, vẫn ghi file.
        warn_src = os.path.join(tmp, 'warn')
        os.makedirs(warn_src)
        for name in ('cau-hinh.csv', 'cong-tac.csv'):
            with open(os.path.join(src, name), 'rb') as a, open(os.path.join(warn_src, name), 'wb') as b:
                b.write(a.read())
        with open(os.path.join(warn_src, 'danh-muc.csv'), 'w', encoding='utf-8', newline='') as f:
            f.write('Mã,Loại,Nhóm,Vị trí\nCC1,Cọc,Cọc I.1,Vị trí 1\n')
        warn_out = os.path.join(tmp, 'warn.xlsx')
        assert build(warn_src, warn_out) == 0
        assert os.path.exists(warn_out)
    print('ok')


def main(argv=None):
    p = argparse.ArgumentParser(description='Tạo Sheet .xlsx cho công trình mới từ CSV.')
    p.add_argument('src', nargs='?', help='Thư mục chứa cau-hinh.csv, cong-tac.csv, danh-muc.csv')
    p.add_argument('--src', dest='src_opt', help='Thư mục dữ liệu (thay cho tham số vị trí)')
    p.add_argument('--out', help='File .xlsx đầu ra (mặc định <src>/cong-trinh.xlsx)')
    p.add_argument('--self-test', action='store_true', help='Chạy kiểm tra bằng dữ liệu giả')
    args = p.parse_args(argv)
    if args.self_test:
        self_test()
        return 0
    src = args.src_opt or args.src
    if not src:
        p.error('thiếu thư mục dữ liệu')
    out = args.out or os.path.join(src, 'cong-trinh.xlsx')
    return build(src, out)


if __name__ == '__main__':
    sys.exit(main())
