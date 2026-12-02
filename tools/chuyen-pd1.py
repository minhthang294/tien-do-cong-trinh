#!/usr/bin/env python
# Chuyển báo cáo khối lượng Phân đoạn 1 (đã xong) sang JSON cho Sheet DAP.
# Chỉ ghi vào tools/private/ (đã gitignore). Không ghi lên Google Sheet.
import argparse
import csv
import json
import math
import os
import re
import sys
import unicodedata
import urllib.parse
import urllib.request

import openpyxl

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PRIVATE = os.path.join(ROOT, 'tools', 'private')
DEFAULT_SRC = os.path.join(os.path.expanduser('~'), 'Downloads', 'Bao_cao_khoi_luong_PD01_DAP (23.11).xlsx')
DEFAULT_CSV = os.path.join(PRIVATE, 'ban-ve-coc.csv')
SHEET_ID = '1ta4EN7YrD0SEErVdLJzppBIC4_SQTFYBTs4a9d1dWig'
NGAY = '2026-11-23'
NGUOI = 'Chuyển từ báo cáo KL PĐ1'
GHI_CHU = 'Phân đoạn 1 – hoàn thành (báo cáo KL 23/11)'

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
PILE_UNITS = ['m³', 'm²', 'm²', 'm³', 'm²', 'm²', 'm²']
BEAM_UNITS = ['m³', 'm²', 'm²', 'm³', 'm²', 'm²', 'm²', 'm²', 'm²']
SPECIAL_PD2 = {'F55', 'F75'}
CATALOG_HEADERS = ['Mã', 'Loại', 'Nhóm', 'Khu vực', 'Mũi', 'Vị trí', 'Nguồn', 't (cm)', 'Phân loại', 'Ghi chú']
LOG_HEADERS = ['Ngày', 'Mã cấu kiện', 'Công tác', 'Trạng thái', 'Số BBNT', 'Người nhập', 'Ghi chú', 'ID lần nhập', 'Thời điểm nhập', 'Hủy']
QTY_HEADERS = ['Mã', 'Công tác', 'Khối lượng', 'Đơn vị', 'Nguồn']
ROMAN = {2: 'II', 3: 'III'}


def norm(s):
    s = unicodedata.normalize('NFD', str(s or ''))
    s = ''.join(ch for ch in s if unicodedata.category(ch) != 'Mn')
    s = s.replace('đ', 'd').replace('Đ', 'D').lower()
    return re.sub(r'\s+', ' ', s).strip()


def num(v):
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else 0.0


def cell_text(v):
    return '' if v is None else str(v).strip()


def find_col(headers, *needles):
    for i, h in enumerate(headers):
        n = norm(h)
        if all(k in n for k in needles):
            return i
    raise KeyError('Không thấy cột: ' + ', '.join(needles))


def load_params(wb):
    ws = wb['Thong so']
    params = {}
    for r in range(1, ws.max_row + 1):
        name = cell_text(ws.cell(r, 3).value)
        value = ws.cell(r, 4).value
        if name.startswith('P_') and isinstance(value, (int, float)) and not isinstance(value, bool):
            params[name[2:]] = float(value)
    rates = {}
    for r in range(1, ws.max_row + 1):
        t = ws.cell(r, 2).value
        ratio = ws.cell(r, 3).value
        if isinstance(t, (int, float)) and isinstance(ratio, (int, float)):
            rates[float(t)] = float(ratio)
    if not rates:
        raise SystemExit('Sheet Thong so thiếu bảng tỷ lệ tẩy gỉ.')
    return params, rates


def ty_le_tay_gi(t, rates):
    keys = sorted(rates)
    if t <= keys[0]:
        return rates[keys[0]]
    if t >= keys[-1]:
        return rates[keys[-1]]
    for a, b in zip(keys, keys[1:]):
        if a <= t <= b:
            return rates[a] + (rates[b] - rates[a]) * (t - a) / (b - a)
    return rates[keys[-1]]


def design_quantities(params, rates, L1, L2, t, nX=2, nY=2):
    B = params['B']
    BV = params['BV']
    BT = params['BT']
    HT = params['HT']
    MI = params['MI']
    BM = params['BM']
    HSOI = params['HSOI']
    TV = params['TV']
    maikd = params.get('SW_MAIKD', 1)
    L = float(L1 or 0)
    L2 = float(L2 or 0)
    t = float(t or 0) / 100
    core = (B - nX * t) * (B - nY * t)
    cut = B * B - core
    duc = cut * L
    wash = (nX * (B - nY * t) + nY * (B - nX * t)) * L
    flat_l2 = 4 * B * L2
    flat_other = maikd * B * L * (4 - nX - nY)
    epoxy = wash + flat_l2 + flat_other
    patch = BT * BT - core
    grout = (BV * BV - core) * (L - HT) + (BV * BV - B * B) * L2
    mat = BM * BM - BV * BV
    shell = (4 * BV + 2 * MI) * (L + L2 - HT)
    fiber = 4 * BV * HSOI + (4 * BV + MI) * HSOI / 2 + 4 * BM * HSOI / 2
    paint = BM * BM - BV * BV + 4 * B * HSOI / 2
    return {
        'duc': duc, 'epoxy': epoxy, 'shell': shell, 'grout': grout,
        'patch': patch, 'fiber': fiber, 'paint': paint,
        'tay_gi': wash * ty_le_tay_gi(float(t or 0) * 100, rates),
        'mat': mat,
    }


def position_for_pile(ma):
    m = re.match(r'^([A-Za-z]+)(\d+)$', cell_text(ma))
    return '%s-%d' % (m.group(1).upper(), int(m.group(2))) if m else ''


def position_for_beam(ma):
    s = cell_text(ma)
    if norm(s).startswith('cum '):
        return 'F-24-28'
    return s


def read_ds_coc(wb):
    ws = wb['DS coc']
    out = []
    for r in range(6, ws.max_row + 1):
        ma = cell_text(ws.cell(r, 2).value)
        if not ma:
            continue
        nhom = ws.cell(r, 3).value
        loai_ho_so = cell_text(ws.cell(r, 4).value)
        if loai_ho_so not in ('Thiết kế', 'Ngoài TK'):
            continue
        out.append({
            'ma': ma, 'nhom': int(nhom) if isinstance(nhom, (int, float)) else None,
            'loai_ho_so': loai_ho_so,
            'L1': num(ws.cell(r, 6).value), 'L2': num(ws.cell(r, 7).value),
            't': num(ws.cell(r, 8).value),
        })
    return out


def read_kl(wb):
    ws = wb['KL theo coc']
    headers = [ws.cell(6, c).value for c in range(1, ws.max_column + 1)]
    cols = {
        'duc': find_col(headers, 'duc be tong om vo'),
        'epoxy': find_col(headers, 'quet epoxy lien ket'),
        'shell': find_col(headers, 'vo composite tien che'),
        'grout': find_col(headers, 'vua khong co ngot'),
        'patch': find_col(headers, 'tram va dau coc'),
        'fiber1': find_col(headers, 'soi carbon 1 mm', 'tam t1'),
        'fiber2': find_col(headers, 'soi carbon 1 mm', 'tam t2'),
        'fiber3': find_col(headers, 'soi carbon 1 mm', 'tam t3'),
        'paint': find_col(headers, 'he son bao ve'),
    }
    rows = []
    for r in range(7, ws.max_row + 1):
        ma = cell_text(ws.cell(r, 2).value)
        if not ma or norm(ma) == 'cong' or norm(ma).startswith('cong '):
            continue
        g = lambda k: num(ws.cell(r, cols[k] + 1).value)
        rows.append({
            'ma': ma, 'loai_ho_so': cell_text(ws.cell(r, 4).value),
            'qty': [g('duc'), g('epoxy'), g('shell'), g('grout'), g('patch'),
                    g('fiber1') + g('fiber2') + g('fiber3'), g('paint')],
        })
    return rows, cols


def read_beams(wb):
    ws = wb['DGKL dam TK']
    headers = [ws.cell(6, c).value for c in range(1, ws.max_column + 1)]
    cut = [
        find_col(headers, 'duc be tong om vo dai canh/suon'),
        find_col(headers, 'duc be tong om vo dai day'),
        find_col(headers, 'duc bt kt100'),
    ]
    epoxy = [
        find_col(headers, 'quet keo epoxy hm-180c3p 0,8'),
        find_col(headers, 'quet keo epoxy hm-180c3p 0,6'),
    ]
    patch = [
        find_col(headers, 'tram tao phang day dam'),
        find_col(headers, 'tram va lo do'),
        find_col(headers, 'tram va sumendur 80 (20%'),
        find_col(headers, 'tram va sumendur 80 (5%'),
    ]
    fiber = [
        find_col(headers, 'tam soi thuy tinh', 'lop 1'),
        find_col(headers, 'tam soi thuy tinh', 'lop 2'),
    ]
    cols = {
        'cut': cut, 'epoxy': epoxy, 'form': find_col(headers, 'van khuon'),
        'grout': find_col(headers, 'vua khong co ngot'), 'patch': patch,
        'grind': find_col(headers, 'mai ve sinh be mat be tong (pham vi dan soi)'),
        'fiber': fiber, 'protect': find_col(headers, 'quet keo hm-180c3p 0,6', 'bao ve'),
        'paint': find_col(headers, 'he son bao ve be tong va frp'),
    }
    totals_row = None
    for r in range(7, ws.max_row + 1):
        if norm(ws.cell(r, 2).value) == 'cong':
            totals_row = r
            break
    out = []
    stop = totals_row if totals_row else ws.max_row + 1
    for r in range(7, stop):
        ma = cell_text(ws.cell(r, 2).value)
        if not ma:
            continue
        g = lambda i: num(ws.cell(r, i + 1).value)
        q = [
            sum(g(i) for i in cut), sum(g(i) for i in epoxy), g(cols['form']),
            g(cols['grout']), sum(g(i) for i in patch), g(cols['grind']),
            sum(g(i) for i in fiber), g(cols['protect']), g(cols['paint']),
        ]
        out.append({'ma': ma, 'qty': q})
    expected = None
    if totals_row:
        g = lambda i: num(ws.cell(totals_row, i + 1).value)
        expected = [
            sum(g(i) for i in cut), sum(g(i) for i in epoxy), g(cols['form']),
            g(cols['grout']), sum(g(i) for i in patch), g(cols['grind']),
            sum(g(i) for i in fiber), g(cols['protect']), g(cols['paint']),
        ]
    return out, expected


def thkl_actual(wb):
    ws = wb['THKL']
    header_row = 9
    headers = [ws.cell(header_row, c).value for c in range(1, ws.max_column + 1)]
    col = find_col(headers, 'khoi luong thuc hien') + 1
    def value(label, contains=False):
        for r in range(header_row + 1, ws.max_row + 1):
            text = norm(ws.cell(r, 2).value)
            if (label in text) if contains else (text == norm(label)):
                return num(ws.cell(r, col).value)
        return 0.0
    fiber = sum(num(ws.cell(r, col).value) for r in range(header_row + 1, ws.max_row + 1)
                if 'dan tam soi carbon' in norm(ws.cell(r, 2).value))
    return {
        'duc': value('duc be tong coc bi om vo', True),
        'epoxy': value('quet keo epoxy lien ket', True),
        'shell': value('vo composite tien che', True),
        'grout': value('vua khong co ngot', True),
        'patch': value('tram va dau coc', True),
        'fiber': fiber,
        'paint': value('son bao ve be tong va lop frp', True),
    }


def read_dgkl_pile_tk(wb):
    ws = wb['DGKL coc']
    out = {}
    for r in range(7, ws.max_row + 1):
        if cell_text(ws.cell(r, 3).value) == 'TK':
            ma = cell_text(ws.cell(r, 2).value)
            if not ma:
                continue
            out[ma] = {
                'duc': num(ws.cell(r, 16).value), 'epoxy': num(ws.cell(r, 21).value),
                'shell': num(ws.cell(r, 31).value), 'grout': num(ws.cell(r, 27).value),
                'patch': num(ws.cell(r, 23).value),
                'fiber': num(ws.cell(r, 32).value) + num(ws.cell(r, 33).value) + num(ws.cell(r, 34).value),
                'paint': num(ws.cell(r, 38).value),
            }
    return out


def read_csv_params(path):
    out = {}
    with open(path, encoding='utf-8', newline='') as f:
        for row in csv.DictReader(f):
            ma = cell_text(row.get('ma'))
            if not ma:
                continue
            def fnum(key):
                raw = cell_text(row.get(key))
                return float(raw) if raw else None
            out[ma] = {
                'nhom_con': cell_text(row.get('nhom_con')), 'L1': fnum('L1'),
                'L2': fnum('L2'), 't': fnum('t'),
            }
    return out


def gviz_catalog():
    url = ('https://docs.google.com/spreadsheets/d/' + SHEET_ID +
           '/gviz/tq?tqx=out:json&headers=1&sheet=' + urllib.parse.quote('Danh mục'))
    req = urllib.request.Request(url, headers={'User-Agent': 'tien-do-cong-trinh/1.0'})
    txt = urllib.request.urlopen(req, timeout=30).read().decode('utf-8')
    j = json.loads(txt[txt.index('{'):txt.rindex('}') + 1])
    headers = [cell_text(c.get('label')) for c in (j.get('table', {}).get('cols') or [])]
    rows = []
    for r in (j.get('table', {}).get('rows') or []):
        cells = [cell_text(c.get('v')) if c else '' for c in (r.get('c') or [])]
        rec = {h: (cells[i] if i < len(cells) else '') for i, h in enumerate(headers) if h}
        if rec.get('Mã'):
            rows.append(rec)
    return headers, rows


def natural_key(s):
    return [int(x) if x.isdigit() else x.lower() for x in re.split(r'(\d+)', cell_text(s))]


def build_pd1(wb, params, rates, ds, kl_rows, kl_cols, beams, beam_expected):
    design = [x for x in ds if x['loai_ho_so'] == 'Thiết kế']
    if len(design) != 84:
        raise SystemExit('Số cọc thiết kế không phải 84: %d' % len(design))
    if len(beams) != 10:
        raise SystemExit('Số dầm thiết kế không phải 10: %d' % len(beams))

    by_ma = {x['ma']: x for x in kl_rows}
    catalog, log, qty = [], [], []
    for pile in design:
        ma = pile['ma']
        catalog.append([ma, 'Cọc', 'Cọc', 'Phân đoạn 1', '', position_for_pile(ma),
                        'Thiết kế', pile['t'], 'Nhóm ' + ROMAN.get(pile['nhom'], ''),
                        GHI_CHU])
        row = by_ma.get(ma)
        if not row:
            raise SystemExit('KL theo coc thiếu cọc ' + ma)
        for i, step in enumerate(PILE_STEPS):
            log.append([NGAY, ma, step, 'Xong', '', NGUOI, '', 'CHUYEN-PD1', '', ''])
            qty.append([ma, step, round(row['qty'][i], 6), PILE_UNITS[i], 'KL theo coc'])

    for beam in beams:
        ma = beam['ma']
        catalog.append([ma, 'Dầm', 'Dầm', 'Phân đoạn 1', '', position_for_beam(ma),
                        'Thiết kế', '', '', GHI_CHU])
        for i, step in enumerate(BEAM_STEPS):
            log.append([NGAY, ma, step, 'Xong', '', NGUOI, '', 'CHUYEN-PD1', '', ''])
            qty.append([ma, step, round(beam['qty'][i], 6), BEAM_UNITS[i], 'DGKL dam TK'])

    # Đối chiếu tổng với cột tổng của file (tổng theo bước).
    source_totals = [sum(x['qty'][i] for x in kl_rows) for i in range(7)]
    known = {x['ma'] for x in kl_rows}
    for pile in ds:
        if pile['ma'] in known or pile['loai_ho_so'] == 'Thiết kế':
            continue
        q = design_quantities(params, rates, pile['L1'], pile['L2'], pile['t'])
        keys = ['duc', 'epoxy', 'shell', 'grout', 'patch', 'fiber', 'paint']
        for i, k in enumerate(keys):
            source_totals[i] += q[k]
    file_totals = thkl_actual(wb)
    keys = ['duc', 'epoxy', 'shell', 'grout', 'patch', 'fiber', 'paint']
    pile_check = []
    for i, k in enumerate(keys):
        file_v = file_totals[k]
        pile_check.append({
            'buoc': PILE_STEPS[i], 'tong': round(source_totals[i], 6),
            'doiChung': round(file_v, 6), 'khop': abs(source_totals[i] - file_v) < 1e-6,
        })

    beam_totals = [sum(x['qty'][i] for x in beams) for i in range(9)]
    beam_check = []
    for i, v in enumerate(beam_totals):
        expected = beam_expected[i] if beam_expected else None
        beam_check.append({
            'buoc': BEAM_STEPS[i], 'tong': round(v, 6),
            'doiChung': round(expected, 6) if expected is not None else None,
            'khop': expected is not None and abs(v - expected) < 1e-6,
        })

    # Tái hiện công thức DGKL coc cho 84 cọc thiết kế (dùng thông số DS coc).
    expected_tk = read_dgkl_pile_tk(wb)
    formula_bad = []
    for pile in design:
        q = design_quantities(params, rates, pile['L1'], pile['L2'], pile['t'])
        e = expected_tk.get(pile['ma'])
        if not e:
            formula_bad.append({'ma': pile['ma'], 'loi': 'thiếu dòng TK'})
            continue
        for k in ('duc', 'epoxy', 'shell', 'grout', 'patch', 'fiber', 'paint'):
            if abs(q[k] - e[k]) > 1e-9:
                formula_bad.append({'ma': pile['ma'], 'buoc': k, 'tinh': round(q[k], 9), 'file': round(e[k], 9)})

    return {
        'danhMuc': {'headers': CATALOG_HEADERS, 'rows': catalog},
        'nhatKy': {'headers': LOG_HEADERS, 'rows': log},
        'khoiLuong': {'headers': QTY_HEADERS, 'rows': qty},
        'kiemTra': {
            'soCoc': len(design), 'soDam': len(beams),
            'soDongNhatKy': len(log), 'soDongKhoiLuong': len(qty),
            'tongTheoBuoc': {'Cọc': pile_check, 'Dầm': beam_check},
            'khopTong': all(x['khop'] for x in pile_check + beam_check),
            'congThucDGKL': {'soCap': len(design), 'soKhop': len(design) - len({x['ma'] for x in formula_bad}), 'khac': formula_bad},
        },
    }


def build_pd2(catalog_rows, csv_params, pd1_codes, params, rates):
    design = [r for r in catalog_rows
              if cell_text(r.get('Loại')) == 'Cọc'
              and cell_text(r.get('Mã')) not in pd1_codes
              and 'phat sinh' not in norm(r.get('Nguồn'))]
    computed, detail = {}, {}
    for r in design:
        ma = cell_text(r.get('Mã'))
        c = csv_params.get(ma)
        if ma in SPECIAL_PD2 or not c:
            continue
        L1, L2 = c['L1'], c['L2'] if c['L2'] is not None else 0
        t = r.get('t (cm)') or c['t']
        if L1 is None or t is None:
            continue
        try:
            computed[ma] = design_quantities(params, rates, L1, L2, float(t))
            detail[ma] = {'nhom': cell_text(r.get('Phân loại')), 'cachTinh': 'Bản vẽ', 'coBanVe': True}
        except (KeyError, ValueError):
            continue

    groups = {}
    for ma, q in computed.items():
        key = norm(detail[ma]['nhom']) or 'khac'
        groups.setdefault(key, []).append(q)
    avg = {}
    keys = ['duc', 'epoxy', 'shell', 'grout', 'patch', 'fiber', 'paint']
    for key, qs in groups.items():
        avg[key] = {k: sum(q[k] for q in qs) / len(qs) for k in keys}
    all_q = list(computed.values())
    overall = {k: sum(q[k] for q in all_q) / len(all_q) for k in keys} if all_q else {k: 0 for k in keys}

    assigned = {}
    for r in design:
        ma = cell_text(r.get('Mã'))
        nhom = cell_text(r.get('Phân loại'))
        key = norm(nhom) or 'khac'
        if ma in computed:
            assigned[ma] = computed[ma]
            continue
        q = avg.get(key, overall)
        assigned[ma] = q
        why = 'Chia đều trong nhóm'
        if ma in SPECIAL_PD2:
            why = 'Chia đều trong nhóm (Sheet xếp Nhóm II, bản vẽ chỉ có Nhóm I)'
        elif not csv_params.get(ma):
            why = 'Chia đều trong nhóm (không có trong bản vẽ cọc)'
        detail[ma] = {'nhom': nhom, 'cachTinh': why, 'coBanVe': False}

    group_totals = {}
    for ma, q in assigned.items():
        key = norm((detail.get(ma) or {}).get('nhom')) or 'khac'
        group_totals.setdefault(key, []).append(q)
    equal = {}
    for key, qs in group_totals.items():
        equal[key] = {k: sum(q[k] for q in qs) / len(qs) for k in keys}

    rows, chi_tiet, khac = [], {}, 0
    for ma in sorted(assigned, key=natural_key):
        d = detail[ma]
        key = norm(d['nhom']) or 'khac'
        q = assigned[ma]
        diff = sum(1 for k in keys if abs(q[k] - equal[key][k]) > 1e-9)
        if diff:
            khac += 1
        chi_tiet[ma] = {'nhom': d['nhom'], 'cachTinh': d['cachTinh'], 'coBanVe': d['coBanVe'],
                        'buocKhacChiaDeu': diff}
        source = 'Bản vẽ, chưa có BBHT' if d['coBanVe'] else 'Chia đều trong nhóm, chưa có BBHT'
        for i, step in enumerate(PILE_STEPS):
            rows.append([ma, step, round(q[keys[i]], 6), PILE_UNITS[i], source])

    return {
        'headers': QTY_HEADERS,
        'rows': rows,
        'chiTiet': chi_tiet,
        'kiemTra': {
            'soCoc': len(assigned), 'tinhTuBanVe': len(computed),
            'chiaDeu': len(assigned) - len(computed), 'khacChiaDeu': khac,
            'theoNhom': {k: len(v) for k, v in sorted(group_totals.items())},
        },
    }


def self_test():
    params = {
        'B': 0.4, 'BV': 0.45, 'BT': 0.55, 'HT': 0.05, 'MI': 0.1, 'BM': 0.8,
        'HSOI': 0.35, 'TV': 0.05, 'SW_MAIKD': 1,
    }
    rates = {1: 0.05, 2: 0.1, 3: 0.15, 4: 0.325, 5: 0.5, 6: 0.5, 7: 0.5, 10: 0.5}
    q = design_quantities(params, rates, 1.1, 0.1, 3)
    assert abs(q['duc'] - 0.04884) < 1e-9
    assert abs(q['epoxy'] - 1.656) < 1e-9
    assert abs(q['shell'] - 2.3) < 1e-9
    assert abs(q['grout'] - 0.095495) < 1e-9
    assert abs(q['patch'] - 0.1869) < 1e-9
    assert abs(q['fiber'] - 1.5225) < 1e-9
    assert abs(q['paint'] - 0.7175) < 1e-9
    assert position_for_pile('I3') == 'I-3'
    assert position_for_beam('F-1-11') == 'F-1-11'
    assert position_for_beam('Cụm F-24-25 / F-25-27 / F-27-28') == 'F-24-28'
    assert ty_le_tay_gi(4, rates) == 0.325
    assert ty_le_tay_gi(3, rates) == 0.15
    print('ok  tự kiểm tra công thức DGKL coc, vị trí và bảng tỷ lệ tẩy gỉ')


def main():
    ap = argparse.ArgumentParser(description='Chuyển báo cáo KL PĐ1 sang tools/private/.')
    ap.add_argument('--src', default=DEFAULT_SRC)
    ap.add_argument('--csv', default=DEFAULT_CSV)
    ap.add_argument('--self-test', action='store_true')
    ap.add_argument('--skip-gviz', action='store_true')
    args = ap.parse_args()
    if args.self_test:
        self_test()
        return
    if not os.path.exists(args.src):
        raise SystemExit('Không thấy file: ' + args.src)
    os.makedirs(PRIVATE, exist_ok=True)

    wb = openpyxl.load_workbook(args.src, data_only=True)
    params, rates = load_params(wb)
    ds = read_ds_coc(wb)
    kl_rows, kl_cols = read_kl(wb)
    beams, beam_expected = read_beams(wb)
    pd1 = build_pd1(wb, params, rates, ds, kl_rows, kl_cols, beams, beam_expected)

    trung = []
    catalog_rows = []
    gviz_error = ''
    if not args.skip_gviz:
        try:
            _, catalog_rows = gviz_catalog()
        except Exception as e:
            gviz_error = str(e)
    existing = {cell_text(r.get('Mã')) for r in catalog_rows}
    trung = sorted({row[0] for row in pd1['danhMuc']['rows'] if row[0] in existing})
    pd1['kiemTra']['trungMa'] = trung
    pd1['kiemTra']['gviz'] = {'soMaHienCo': len(existing), 'loi': gviz_error}

    csv_params = read_csv_params(args.csv)
    pd1_codes = {row[0] for row in pd1['danhMuc']['rows'] if row[1] == 'Cọc'}
    ban_ve_khac = []
    for ma, c in csv_params.items():
        pile = next((x for x in ds if x['ma'] == ma and x['loai_ho_so'] == 'Thiết kế'), None)
        if not pile:
            continue
        sheet = (pile['L1'], pile['L2'], pile['t'])
        drawing = (c['L1'], c['L2'] if c['L2'] is not None else 0, c['t'])
        if any(a is None or b is None or abs(float(a) - float(b)) > 1e-9 for a, b in zip(sheet, drawing)):
            ban_ve_khac.append({'ma': ma, 'sheet': sheet, 'banVe': drawing})
    pd1['kiemTra']['banVeVsSheet'] = {'soCap': sum(1 for ma in csv_params if ma in pd1_codes), 'khac': ban_ve_khac}

    pd2 = None
    if catalog_rows:
        pd2 = build_pd2(catalog_rows, csv_params, pd1_codes, params, rates)

    with open(os.path.join(PRIVATE, 'pd1.json'), 'w', encoding='utf-8') as f:
        json.dump({'ngay': NGAY, **pd1}, f, ensure_ascii=False, indent=2)
    if pd2:
        with open(os.path.join(PRIVATE, 'kl-pd2.json'), 'w', encoding='utf-8') as f:
            json.dump(pd2, f, ensure_ascii=False, indent=2)

    k = pd1['kiemTra']
    print('Đã ghi tools/private/pd1.json' + (' và kl-pd2.json' if pd2 else ''))
    print('PD1: %d cọc, %d dầm, %d dòng nhật ký, %d dòng khối lượng' % (
        k['soCoc'], k['soDam'], k['soDongNhatKy'], k['soDongKhoiLuong']))
    print('Trùng mã với Danh mục: %d%s' % (len(trung), (' (' + ', '.join(trung) + ')') if trung else ''))
    print('Tổng theo bước khớp cột tổng của file: %s' % ('có' if k['khopTong'] else 'KHÔNG'))
    print('Công thức DGKL coc: %d/%d cọc khớp' % (k['congThucDGKL']['soKhop'], k['congThucDGKL']['soCap']))
    print('Bản vẽ khác Sheet (lấy theo Sheet): %d mã' % len(ban_ve_khac))
    if pd2:
        print('PD2: %d cọc (%d tính từ bản vẽ, %d chia đều trong nhóm); khác chia đều: %d cọc' % (
            pd2['kiemTra']['soCoc'], pd2['kiemTra']['tinhTuBanVe'],
            pd2['kiemTra']['chiaDeu'], pd2['kiemTra']['khacChiaDeu']))
    if gviz_error:
        print('Không đọc được gviz: ' + gviz_error)
    for kind in ('Cọc', 'Dầm'):
        for row in k['tongTheoBuoc'][kind]:
            if not row['khop']:
                print('  lệch tổng:', kind, row['buoc'])
    for row in k['congThucDGKL']['khac'][:10]:
        print('  lệch công thức:', row)
    for row in ban_ve_khac:
        print('  bản vẽ khác Sheet:', row['ma'])


if __name__ == '__main__':
    main()
