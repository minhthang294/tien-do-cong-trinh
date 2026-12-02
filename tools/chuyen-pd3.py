#!/usr/bin/env python
# Chuyển Phân đoạn 3 (42 cọc + 6 dầm bong vỡ) và nhóm "Dầm bong vỡ" sang JSON.
# Chỉ ghi vào tools/private/ (đã gitignore). Không ghi lên Google Sheet.
import argparse
import importlib.util
import json
import os
import sys
import urllib.parse
import urllib.request

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PRIVATE = os.path.join(ROOT, 'tools', 'private')
DEFAULT_SRC = os.path.join(os.path.expanduser('~'), 'Downloads', 'Bao_cao_khoi_luong_PD01_DAP (23.11).xlsx')
DEFAULT_CSV = os.path.join(PRIVATE, 'ban-ve-coc.csv')
DEFAULT_DAM = os.path.join(PRIVATE, 'dam-bong-vo.json')
PD1_JSON = os.path.join(PRIVATE, 'pd1.json')
PD2_JSON = os.path.join(PRIVATE, 'kl-pd2.json')
SHEET_ID = '1ta4EN7YrD0SEErVdLJzppBIC4_SQTFYBTs4a9d1dWig'

KHU_VUC = 'Phân đoạn 3'
NGUON = 'Thiết kế'
GHI_CHU = 'Phân đoạn 3 – chưa thi công'
NHOM_DAM = 'Dầm bong vỡ'
CONG_TAC_HEADERS = ['Nhóm', 'Thứ tự', 'Công tác']
CONG_TAC_ROWS = [
    [NHOM_DAM, 1, 'Đục BT om vỡ, vệ sinh'],
    [NHOM_DAM, 2, 'Quét dính bám'],
    [NHOM_DAM, 3, 'Trám vá vữa'],
]
SUA_HEADERS = ['Dòng', 'Mã', 'Cột', 'Cũ', 'Mới']


def load_pd1_tool():
    path = os.path.join(ROOT, 'tools', 'chuyen-pd1.py')
    spec = importlib.util.spec_from_file_location('chuyen_pd1', path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def read_json(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def dam_cua(dam_data, khu):
    return [d for d in dam_data['dam'] if d.get('khuVuc') == khu]


def gviz_table(tab):
    url = ('https://docs.google.com/spreadsheets/d/' + SHEET_ID +
           '/gviz/tq?tqx=out:json&headers=1&sheet=' + urllib.parse.quote(tab))
    req = urllib.request.Request(url, headers={'User-Agent': 'tien-do-cong-trinh/1.0'})
    txt = urllib.request.urlopen(req, timeout=30).read().decode('utf-8')
    j = json.loads(txt[txt.index('{'):txt.rindex('}') + 1])
    headers = [str(c.get('label') or '').strip() for c in (j.get('table', {}).get('cols') or [])]
    rows = []
    for r in (j.get('table', {}).get('rows') or []):
        vals = []
        for c in (r.get('c') or []):
            v = c.get('v') if c else None
            vals.append('' if v is None else str(v).strip())
        rows.append(vals)
    return headers, rows


def col_index(headers, name, fallback=None):
    for i, h in enumerate(headers):
        if h.strip().lower() == name.strip().lower():
            return i
    if fallback is not None:
        return fallback
    raise KeyError('Không thấy cột ' + name)


def nhom_tu_con(nhom_con):
    return 'Nhóm ' + str(nhom_con or '').split('.')[0].strip().upper()


def find_row(rows, ma, ma_col=0):
    for i, row in enumerate(rows):
        if len(row) > ma_col and row[ma_col] == ma:
            return i + 2  # gviz: dòng 1 là tiêu đề
    return None


def build_pd3(csv_rows, pd1_codes, existing_codes, params, rates, pd1_tool, dam_data):
    rest = [r for r in csv_rows if r['ma'] not in pd1_codes and r['ma'] not in existing_codes]
    rest.sort(key=lambda r: pd1_tool.natural_key(r['ma']))
    if len(rest) != 42:
        raise SystemExit('Số cọc PĐ3 không phải 42: %d' % len(rest))

    catalog = []
    for r in rest:
        ma = r['ma']
        if r['L1'] is None or r['t'] is None:
            raise SystemExit('Thiếu thông số bản vẽ cho cọc ' + ma)
        catalog.append([ma, 'Cọc', 'Cọc', KHU_VUC, '', pd1_tool.position_for_pile(ma),
                        NGUON, r['t'], nhom_tu_con(r['nhom_con']), GHI_CHU])
    for d in dam_cua(dam_data, KHU_VUC):
        catalog.append([d['ma'], 'Dầm', NHOM_DAM, KHU_VUC, '', d['ma'], NGUON, '', 'Nhóm II', GHI_CHU])

    qty = []
    for r in rest:
        q = pd1_tool.design_quantities(
            params, rates, r['L1'], r['L2'] if r['L2'] is not None else 0, r['t'])
        for i, step in enumerate(pd1_tool.PILE_STEPS):
            qty.append([r['ma'], step, round(q[_QTY_KEYS[i]], 6),
                        pd1_tool.PILE_UNITS[i], 'Bản vẽ, chưa có BBHT'])
    for d in dam_data['dam']:
        for step in [x[2] for x in CONG_TAC_ROWS]:
            qty.append([d['ma'], step, d['dienTich'], 'm²', 'Bản vẽ trang 61, chưa có BBHT'])

    return rest, catalog, qty


_QTY_KEYS = ['duc', 'epoxy', 'shell', 'grout', 'patch', 'fiber', 'paint']


def build_edits(catalog_headers, catalog_rows, log_headers, log_rows, dam_data):
    dma = col_index(catalog_headers, 'Mã')
    dnhom = col_index(catalog_headers, 'Nhóm')
    lma = col_index(log_headers, 'Mã cấu kiện')
    lct = col_index(log_headers, 'Công tác')
    danh_muc, nhat_ky = [], []
    for d in dam_cua(dam_data, 'Cầu chính'):
        ma = d['ma']
        row_no = find_row(catalog_rows, ma, dma)
        if not row_no:
            continue
        old = catalog_rows[row_no - 2][dnhom]
        if old != NHOM_DAM:
            danh_muc.append([row_no, ma, 'Nhóm', old, NHOM_DAM])
    for i, row in enumerate(log_rows):
        if len(row) <= max(lma, lct):
            continue
        if row[lma] not in ('G-F-89', 'H-G-89'):
            continue
        if row[lct] != 'Đục BT, xử lý cốt thép':
            continue
        nhat_ky.append([i + 2, row[lma], 'Công tác', row[lct], 'Đục BT om vỡ, vệ sinh'])
    return {
        'ghiChu': 'Số dòng đọc từ Sheet hiện tại; chạy lại script nếu đã thêm PĐ1 vào Danh mục.',
        'danhMuc': {'headers': SUA_HEADERS, 'rows': danh_muc},
        'nhatKy': {'headers': SUA_HEADERS, 'rows': nhat_ky},
    }


def self_test(dam_path):
    assert nhom_tu_con('II.3') == 'Nhóm II'
    assert nhom_tu_con('III.5') == 'Nhóm III'
    assert len(CONG_TAC_ROWS) == 3
    assert [x[2] for x in CONG_TAC_ROWS] == ['Đục BT om vỡ, vệ sinh', 'Quét dính bám', 'Trám vá vữa']
    if not os.path.exists(dam_path):
        print('bỏ qua: không có tools/private/dam-bong-vo.json')
        return
    dam_data = read_json(dam_path)
    assert len(dam_cua(dam_data, KHU_VUC)) == 6
    assert len(dam_cua(dam_data, 'Cầu chính')) == 3
    assert len({d['ma'] for d in dam_data['dam']}) == 9
    total = sum(d['dienTich'] for d in dam_data['dam'])
    assert abs(total - dam_data['tongDienTich']) < 1e-9, total
    print('ok  tự kiểm tra nhóm cọc, 3 bước dầm bong vỡ và tổng diện tích trám vá %s m²' % (
        ('%.3f' % total).replace('.', ',')))


def main():
    ap = argparse.ArgumentParser(description='Chuyển PĐ3 và nhóm Dầm bong vỡ sang tools/private/.')
    ap.add_argument('--src', default=DEFAULT_SRC)
    ap.add_argument('--csv', default=DEFAULT_CSV)
    ap.add_argument('--dam', default=DEFAULT_DAM)
    ap.add_argument('--skip-gviz', action='store_true')
    ap.add_argument('--self-test', action='store_true')
    args = ap.parse_args()
    if args.self_test:
        self_test(args.dam)
        return
    if not os.path.exists(args.src):
        raise SystemExit('Không thấy file: ' + args.src)
    os.makedirs(PRIVATE, exist_ok=True)

    pd1_tool = load_pd1_tool()
    import openpyxl
    wb = openpyxl.load_workbook(args.src, data_only=True)
    params, rates = pd1_tool.load_params(wb)
    csv_rows = list(pd1_tool.read_csv_params(args.csv).items())
    csv_rows = [dict(r, ma=ma) for ma, r in csv_rows]
    pd1 = read_json(PD1_JSON)
    pd1_codes = {row[0] for row in pd1['danhMuc']['rows']}
    dam_data = read_json(args.dam)

    existing, gviz_error = set(), ''
    catalog_headers, catalog_rows = [], []
    log_headers, log_rows = [], []
    if not args.skip_gviz:
        try:
            catalog_headers, catalog_rows = gviz_table('Danh mục')
            log_headers, log_rows = gviz_table('Nhật ký')
            existing |= {row[0] for row in catalog_rows if row}
        except Exception as e:
            gviz_error = str(e)
    if not existing and os.path.exists(PD2_JSON):
        existing |= set(read_json(PD2_JSON).get('chiTiet', {}))

    piles, catalog, qty = build_pd3(csv_rows, pd1_codes, existing, params, rates, pd1_tool, dam_data)
    edits = build_edits(catalog_headers, catalog_rows, log_headers, log_rows, dam_data) if catalog_rows and log_rows else {
        'danhMuc': {'headers': SUA_HEADERS, 'rows': []},
        'nhatKy': {'headers': SUA_HEADERS, 'rows': []},
    }

    ma_moi = [row[0] for row in catalog]
    trung = sorted(set(ma_moi) & (pd1_codes | existing))
    so_dam_pd3 = len(dam_cua(dam_data, KHU_VUC))
    tong_dien_tich = sum(d['dienTich'] for d in dam_data['dam'])
    kiem_tra = {
        'soCoc': len(piles),
        'soDam': so_dam_pd3,
        'soDamBongVo': len(dam_data['dam']),
        'soDongDanhMuc': len(catalog),
        'soDongCongTac': len(CONG_TAC_ROWS),
        'soDongKhoiLuong': len(qty),
        'trungMa': trung,
        'tongDienTichTramVa': round(tong_dien_tich, 6),
        'khopDienTich': abs(tong_dien_tich - dam_data['tongDienTich']) < 1e-9,
        'gviz': {'soMaHienCo': len(existing), 'loi': gviz_error},
    }
    if (len(piles) != 42 or so_dam_pd3 != 6 or len(dam_data['dam']) != 9
            or trung or not kiem_tra['khopDienTich']):
        raise SystemExit('Kiểm tra PĐ3 không đạt: ' + json.dumps(kiem_tra, ensure_ascii=False))

    data = {
        'danhMuc': {'headers': pd1_tool.CATALOG_HEADERS, 'rows': catalog},
        'congTac': {'headers': CONG_TAC_HEADERS, 'rows': CONG_TAC_ROWS},
        'sua': edits,
        'khoiLuong': {'headers': pd1_tool.QTY_HEADERS, 'rows': qty},
        'kiemTra': kiem_tra,
    }
    out = os.path.join(PRIVATE, 'pd3.json')
    with open(out, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

    print('Đã ghi tools/private/pd3.json')
    print('PĐ3: %d cọc, %d dầm, %d dòng Công tác, %d dòng Danh mục, %d dòng khối lượng' % (
        kiem_tra['soCoc'], kiem_tra['soDam'], kiem_tra['soDongCongTac'],
        kiem_tra['soDongDanhMuc'], kiem_tra['soDongKhoiLuong']))
    print('9 dầm bong vỡ: tổng diện tích trám vá %.3f m² (%s)' % (
        tong_dien_tich, 'khớp' if kiem_tra['khopDienTich'] else 'KHÔNG khớp'))
    print('Sửa Danh mục: %d dòng; sửa Nhật ký: %d dòng' % (
        len(edits['danhMuc']['rows']), len(edits['nhatKy']['rows'])))
    print('Trùng mã có sẵn: %d%s' % (len(trung), (' (' + ', '.join(trung) + ')') if trung else ''))
    if gviz_error:
        print('Không đọc được gviz: ' + gviz_error)


if __name__ == '__main__':
    main()
