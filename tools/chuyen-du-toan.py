#!/usr/bin/env python
# Chuyển bảng giá dự thầu .xls sang dự toán dùng cho dashboard.
# Chỉ ghi vào tools/private/ (đã gitignore). Không in đơn giá/thành tiền ra màn hình.
import argparse
import json
import os
import re
import sys
import unicodedata

import xlrd

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PRIVATE = os.path.join(ROOT, 'tools', 'private')
DEFAULT_SRC = os.path.join(os.path.expanduser('~'), 'Downloads', 'chao gia DAP- SBT.xls')

PILE_STEPS = [
    'Đục BT, tẩy gỉ, vệ sinh',
    'Lăn keo epoxy, xoa cát',
    'Bọc vỏ composite',
    'Đổ vữa',
    'Trám vá cổ cọc',
    'Dán sợi carbon',
    'Sơn UV',
]
BEAM_STEPS = [
    'Đục BT, xử lý cốt thép',
    'Quét keo epoxy liên kết',
    'Lắp ván khuôn, hệ đỡ',
    'Bơm vữa',
    'Tháo ván khuôn, trám vá lỗ vữa',
    'Mài vệ sinh trước dán sợi',
    'Dán sợi',
    'Quét epoxy bảo vệ',
    'Sơn UV',
]
BONG_VO_STEPS = [
    'Đục BT om vỡ, vệ sinh',
    'Quét dính bám',
    'Trám vá vữa',
]

PILE_RULES = [
    (['bo vo composite', 'tam vo composite', 'moi noi', 'khoan lo d3,5', 'dinh vit',
      'hut nuoc', 'tho lan', 'van khuon bit day', 've sinh pham vi 5cm'], PILE_STEPS[2]),
    (['dan vai soi', 'dan soi', 'mai phan dan soi', 'tram va pham vi dan soi',
      'soi carbon', 'soi thuy tinh'], PILE_STEPS[5]),
    (['son uv'], PILE_STEPS[6]),
    (['do vua', 'vua khong co ngot'], PILE_STEPS[3]),
    (['tram va dinh coc', 'sumen motar', 'tram va coc'], PILE_STEPS[4]),
    (['quet keo hm180', 'rac cat', 'xoa cat'], PILE_STEPS[1]),
    (['pha do', 'van chuyen', 'boc xep', 'tay gi', 've sinh be mat', 'duc ha',
      've sinh bun', 'cot thep', 'khoan cay thep', 'khoan be tong', 'keo cay thep',
      'lap rap', 'lien ket han', 'bon dung nuoc', 'bon nuoc', 'van chuyen da',
      'bao tai', 'duc phan ha'], PILE_STEPS[0]),
]
BEAM_RULES = [
    (['son uv'], BEAM_STEPS[8]),
    (['epoxy bao ve', 'bao ve ket cau'], BEAM_STEPS[7]),
    (['dan vai soi', 'dan soi', 'soi carbon', 'soi thuy tinh', 'mai phan dan soi'], BEAM_STEPS[6]),
    (['thao van khuon', 'tram va', 'tram tao phang', 'sumen', 'tram lap'], BEAM_STEPS[4]),
    (['bom vua', 'do vua', 'vua khong co ngot'], BEAM_STEPS[3]),
    (['van khuon'], BEAM_STEPS[2]),
    (['quet keo epoxy lien ket', 'quet keo hm180', 'quet dinh bam', 'quet danh bam', 'rac cat'], BEAM_STEPS[1]),
    (['mai', 'mai ve sinh'], BEAM_STEPS[5]),
    (['pha do', 'van chuyen', 'boc xep', 've sinh be mat', 'tay gi', 'cot thep',
      'khoan', 'keo cay', 'lap rap', 'lien ket han', 'duc be tong', 'duc hien trang',
      'bao tai'], BEAM_STEPS[0]),
]
BONG_VO_RULES = [
    (['tram va bang vua sumen motar r', 'van chuyen da', 'van chuyen tiep 1km', 'bao tai'], BONG_VO_STEPS[2]),
    (['quet dinh bam sumen latex'], BONG_VO_STEPS[1]),
    (['duc lop be tong mat ngoai', 'van chuyen cac loai phe thai',
      'boc xep van chuyen phe thai', 've sinh be mat ket cau be tong'], BONG_VO_STEPS[0]),
]
ROMAN = {'1': 'I', '2': 'II', '3': 'III', 'i': 'I', 'ii': 'II', 'iii': 'III'}


def norm(s):
    s = unicodedata.normalize('NFD', str(s or ''))
    s = ''.join(ch for ch in s if unicodedata.category(ch) != 'Mn')
    s = s.replace('đ', 'd').replace('Đ', 'D').lower()
    return re.sub(r'\s+', ' ', s).strip()


def num(v):
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else 0.0


def pick(text, rules):
    t = norm(text)
    for keys, value in rules:
        if any(k in t for k in keys):
            return value
    return ''


def section_of(text):
    t = norm(text)
    if t.startswith('i. sua chua coc'):
        return 'pile'
    if t.startswith('iii. dam cau chinh'):
        return 'beam'
    return 'manual'


def classify(desc, section, subgroup):
    if section == 'pile':
        return 'Cọc', 'Nhóm ' + ROMAN.get(norm(subgroup).replace('nhom ', ''), ''), pick(desc, PILE_RULES), 'Cấu kiện'
    if section == 'beam':
        if norm(subgroup) == 'tram va dam':
            return 'Dầm', '', pick(desc, BONG_VO_RULES), 'Cấu kiện'
        return 'Dầm', '', pick(desc, BEAM_RULES), 'Cấu kiện'
    return '', '', '', 'Thủ công'


def read_gia_thau(path):
    book = xlrd.open_workbook(path)
    sh = book.sheet_by_name('gia thau')
    rows, unassigned = [], []
    section, subgroup = '', ''
    for r in range(4, sh.nrows):
        a = str(sh.cell_value(r, 0)).strip()
        b = str(sh.cell_value(r, 1)).strip()
        c = str(sh.cell_value(r, 2)).strip()
        d = str(sh.cell_value(r, 3)).strip()
        e = sh.cell_value(r, 4)
        price = sh.cell_value(r, 5)
        amount = sh.cell_value(r, 6)
        if not b:
            continue
        if not a:
            if re.match(r'^(I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII)\s*[\.\-]', b, re.I):
                section, subgroup = b, ''
            else:
                # "Nhóm 1" và phân mục con như "Trám vá dầm".
                subgroup = b
            continue
        if norm(b).startswith('giam gia') or norm(b).startswith('gia tri hop dong'):
            continue
        if not isinstance(amount, (int, float)) or not isinstance(e, (int, float)):
            continue
        kind = section_of(section)
        loai, phan_loai, cong_tac, cach_tinh = classify(b, kind, subgroup)
        row = {
            'hangMuc': section or 'Khác',
            'nhomDuToan': subgroup,
            'stt': a,
            'congViec': b,
            'yeuCau': c,
            'donVi': d,
            'khoiLuong': num(e),
            'donGia': num(price),
            'thanhTien': num(amount),
            'loai': loai,
            'phanLoai': phan_loai,
            'congTac': cong_tac,
            'cachTinh': cach_tinh,
        }
        rows.append(row)
        if cach_tinh == 'Cấu kiện' and not cong_tac:
            unassigned.append({'stt': a, 'congViec': b, 'hangMuc': section})
    return rows, unassigned


def thkp(path):
    sh = xlrd.open_workbook(path).sheet_by_name('THKP hạng mục')

    def h(row):
        v = sh.cell_value(row - 1, 7)
        return num(v)

    direct = h(7)
    before = h(19)
    after = h(21)
    total = h(23)
    rounded = h(24)
    pct = {
        'Chi phí chung': sh.cell_value(15, 6),
        'Chi phí không xác định khối lượng': sh.cell_value(16, 6),
        'Thu nhập chịu thuế': sh.cell_value(17, 6),
        'VAT': sh.cell_value(19, 6),
        'Chi phí nhà tạm': sh.cell_value(21, 6),
    }
    return {
        'direct': direct, 'before': before, 'after': after,
        'total': total, 'rounded': rounded, 'pct': pct,
    }


def summary_rows(rows):
    """Tổng theo từng mục La Mã, không dùng dòng tổng của file."""
    out = {}
    for row in rows:
        out[row['hangMuc']] = out.get(row['hangMuc'], 0.0) + row['thanhTien']
    return out


def coefficients(direct):
    """Giá trong "gia thau" là giá cuối cùng (đã gồm VAT và nhà tạm)."""
    total = direct['total'] or 0
    return {
        'Hệ số trước thuế': direct['before'] / total if total else 1,
        'Hệ số sau thuế': 1,
    }


def reconcile(path, rows, unassigned):
    sh = xlrd.open_workbook(path).sheet_by_name('gia thau')
    bid_total = contract = discount = 0.0
    for r in range(sh.nrows):
        a = str(sh.cell_value(r, 0)).strip()
        b = str(sh.cell_value(r, 1)).strip()
        g = sh.cell_value(r, 6)
        if norm(a).startswith('gia du thau') and isinstance(g, (int, float)):
            bid_total = num(g)
        if norm(b).startswith('giam gia') and isinstance(g, (int, float)):
            discount = num(g)
        if norm(b).startswith('gia tri hop dong') and isinstance(g, (int, float)):
            contract = num(g)
    line_sum = sum(row['thanhTien'] for row in rows)
    sections = summary_rows(rows)
    direct = thkp(path)
    checks = [
        ('Chi phí trực tiếp', direct['direct']),
        ('Trước thuế', direct['before']),
        ('Sau thuế', direct['after']),
        ('Tổng cộng', direct['total']),
        ('Làm tròn', direct['rounded']),
    ]
    closest = None
    for name, value in checks:
        if not value:
            continue
        diff = abs(line_sum - value)
        rel = diff / value
        if closest is None or rel < closest['rel']:
            closest = {'ten': name, 'value': value, 'rel': rel}
    if closest:
        tax_note = (
            'Giá trong "gia thau" là giá cuối cùng, đã gồm chi phí chung, thu nhập chịu thuế, '
            'VAT và chi phí nhà tạm: tổng các dòng gần dòng TỔNG CỘNG của "THKP hạng mục" '
            '(dòng gần nhất: %s, lệch %s%%).'
            % (closest['ten'], round(closest['rel'] * 100, 3))
        )
    else:
        tax_note = 'Không đọc được dòng tổng của "THKP hạng mục" để đối chiếu thuế.'
    return {
        'lineSum': line_sum,
        'bidTotal': bid_total,
        'bidMatchesLines': bool(bid_total and abs(line_sum - bid_total) < 1e-6),
        'sectionSum': sections,
        'contractValue': contract,
        'discount': discount,
        'thkp': direct,
        'closest': closest,
        'taxNote': tax_note,
        'coefficients': coefficients(direct),
        'unassigned': unassigned,
    }


def write_xlsx(rows, coefficients, out):
    try:
        from openpyxl import Workbook
    except ImportError:
        raise SystemExit('Cần cài openpyxl để ghi du-toan.xlsx: python -m pip install openpyxl')

    wb = Workbook()
    ws = wb.active
    ws.title = 'Dự toán'
    headers = ['Hạng mục', 'Nhóm dự toán', 'STT', 'Công việc', 'Đơn vị', 'Khối lượng',
               'Đơn giá', 'Thành tiền', 'Loại', 'Phân loại', 'Công tác', 'Cách tính']
    ws.append(headers)
    for row in rows:
        ws.append([row['hangMuc'], row['nhomDuToan'], row['stt'], row['congViec'], row['donVi'],
                   row['khoiLuong'], row['donGia'], row['thanhTien'], row['loai'],
                   row['phanLoai'], row['congTac'], row['cachTinh']])
    ws.freeze_panes = 'A2'
    hs = wb.create_sheet('Hệ số')
    hs.append(['Khóa', 'Giá trị'])
    for key, value in coefficients.items():
        hs.append([key, value])
    wb.save(out)


def write_report(rec, rows, out):
    lines = [
        '# Báo cáo chuyển dự toán',
        '',
        '- Số dòng dự toán: %d' % len(rows),
        '- Tổng Thành tiền các dòng: %s' % rec['lineSum'],
        '- Tổng dòng "GIA DỰ THẦU" trong file: %s' % rec['bidTotal'],
        '- Khớp tổng dòng: %s' % ('có' if rec['bidMatchesLines'] else 'không'),
        '- Giá trị hợp đồng trong file: %s' % rec['contractValue'],
        '- Giảm giá thương thảo: %s' % rec['discount'],
        '- Tổng cộng THKP hạng mục: %s' % rec['thkp']['total'],
        '- Làm tròn THKP hạng mục: %s' % rec['thkp']['rounded'],
        '- Dòng THKP gần nhất: %s (lệch tương đối %s)' % (
            rec['closest']['ten'] if rec['closest'] else 'không có',
            rec['closest']['rel'] if rec['closest'] else ''),
        '- Thuế: %s' % rec['taxNote'],
        '',
        '## Hệ số',
        '',
    ]
    for key, value in rec['coefficients'].items():
        lines.append('- %s: %s' % (key, value))
    lines += ['', '## Tổng theo mục La Mã', '']
    for name, value in rec['sectionSum'].items():
        lines.append('- %s: %s' % (name, value))
    lines += ['', '## Dòng không gán được', '']
    if rec['unassigned']:
        for row in rec['unassigned']:
            lines.append('- %s | %s | %s' % (row['hangMuc'], row['stt'], row['congViec']))
    else:
        lines.append('- Không có')
    with open(out, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines) + '\n')


def self_test():
    rows = [
        {'hangMuc': 'I. Sửa chữa cọc', 'thanhTien': 100.0},
        {'hangMuc': 'I. Sửa chữa cọc', 'thanhTien': 200.0},
        {'hangMuc': 'III. Dầm cầu chính', 'thanhTien': 300.0},
    ]
    sums = summary_rows(rows)
    assert sums['I. Sửa chữa cọc'] == 300.0
    assert sums['III. Dầm cầu chính'] == 300.0
    assert sum(sums.values()) == sum(r['thanhTien'] for r in rows)
    assert classify('Phá dỡ kết cấu bê tông', 'pile', 'Nhóm 1')[2] == PILE_STEPS[0]
    assert classify('Dán vải sợi carbon', 'pile', 'Nhóm 2')[2] == PILE_STEPS[5]
    assert classify('Sơn UV bảo vệ sợi', 'beam', '')[2] == BEAM_STEPS[8]
    assert classify('Đào bùn', 'manual', '')[3] == 'Thủ công'
    assert classify('Đục lớp bê tông mặt ngoài bằng máy khoan', 'beam', 'Trám vá dầm')[2] == 'Đục BT om vỡ, vệ sinh'
    assert classify('Quét dính bám Sumen Latex phần dầm', 'beam', 'Trám vá dầm')[2] == 'Quét dính bám'
    assert classify('Trám vá bằng vữa Sumen Motar R', 'beam', 'Trám vá dầm')[2] == 'Trám vá vữa'
    assert classify('Vận chuyển đá bằng ôtô tự đổ', 'beam', 'Trám vá dầm')[2] == 'Trám vá vữa'
    assert classify('Vận chuyển tiếp 1km trong phạm vi <= 5km, đá hỗn hợp', 'beam', 'Trám vá dầm')[2] == 'Trám vá vữa'
    assert classify('Bao tải', 'beam', 'Trám vá dầm')[2] == 'Trám vá vữa'
    assert classify('Vệ sinh bề mặt kết cấu bê tông', 'beam', 'Trám vá dầm')[2] == 'Đục BT om vỡ, vệ sinh'
    c = coefficients({'before': 80.0, 'after': 90.0, 'total': 100.0})
    assert c == {'Hệ số trước thuế': 0.8, 'Hệ số sau thuế': 1}
    print('ok  tự kiểm tra cộng tổng, gán công tác và hệ số thuế')


def main():
    ap = argparse.ArgumentParser(description='Chuyển file dự toán .xls sang tools/private/.')
    ap.add_argument('--src', default=DEFAULT_SRC)
    ap.add_argument('--self-test', action='store_true')
    args = ap.parse_args()
    if args.self_test:
        self_test()
        return
    if not os.path.exists(args.src):
        raise SystemExit('Không thấy file: ' + args.src)
    os.makedirs(PRIVATE, exist_ok=True)
    rows, unassigned = read_gia_thau(args.src)
    if not rows:
        raise SystemExit('Không đọc được dòng dự toán nào.')
    rec = reconcile(args.src, rows, unassigned)
    data = {'rows': rows, 'heSo': rec['coefficients'], 'reconcile': rec}
    with open(os.path.join(PRIVATE, 'du-toan.json'), 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    write_xlsx(rows, rec['coefficients'], os.path.join(PRIVATE, 'du-toan.xlsx'))
    write_report(rec, rows, os.path.join(PRIVATE, 'bao-cao.md'))
    print('Đã ghi tools/private/du-toan.json, du-toan.xlsx, bao-cao.md')
    print('Số dòng: %d; không gán được: %d' % (len(rows), len(unassigned)))
    print('Tổng dòng khớp dòng GIA DỰ THẦU: %s' % ('có' if rec['bidMatchesLines'] else 'không'))
    print('Thuế: %s' % rec['taxNote'])
    if unassigned:
        print('Dòng không gán được:')
        for row in unassigned:
            print('  - %s | %s | %s' % (row['hangMuc'], row['stt'], row['congViec']))


if __name__ == '__main__':
    main()
