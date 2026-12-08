#!/usr/bin/env python3
"""Build private, estimate-line quantities from local design workbooks."""
from __future__ import annotations

import argparse
import csv
import json
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

from openpyxl import load_workbook
from openpyxl.utils import get_column_letter


ROOT = Path(__file__).resolve().parents[1]
PRIVATE = ROOT / "tools" / "private"
OUT = PRIVATE / "kl-thiet-ke"
SOURCE = Path.home() / "dev" / "work" / "Sua chua cau cang DAP_26.8"
PILE_FILE = "THKL Sửa chữa cọc.xlsx"
BEAM_FILE = "THKL Sửa Chữa Dầm cầu Chính, Bunke.Cảng DAP -2.xlsx"
PD1_FILE = "Bao_cao_khoi_luong_PD01_DAP_hoan_chinh_final.xlsx"
ESTIMATE_FILE = "DT Cau Cang DAP. Hai Phong.26.8.26xls.xls"
CSV_HEADERS = ["Mã", "STT dự toán", "Công tác", "Khối lượng", "Đơn vị", "Nguồn"]


def norm(value: object) -> str:
    text = unicodedata.normalize("NFD", str(value or ""))
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    return text.replace("đ", "d").replace("Đ", "D").lower().strip()


def code_key(value: object) -> str:
    return re.sub(r"\s+", "", str(value or "")).upper()


def beam_code_key(value: object) -> tuple[str, ...]:
    text = norm(value).upper().replace("CUM", "").replace("DAM", "")
    tokens = re.findall(r"[A-Z0-9]+(?:-[A-Z0-9]+)+|[A-Z]+\d+", text)
    return tuple(sorted(set(tokens)))


def decimal(value: object) -> float | None:
    if value is None:
        return None
    if isinstance(value, (int, float)):
        return float(value)
    text = str(value).strip()
    if not text or text.startswith("#"):
        return None
    if text in {"-", "–", "—"}:
        return 0.0
    text = text.replace(" ", "")
    if "," in text and "." in text:
        text = text.replace(".", "").replace(",", ".") if text.rfind(",") > text.rfind(".") else text.replace(",", "")
    else:
        text = text.replace(",", ".")
    try:
        return float(text)
    except ValueError:
        return None


def show_qty(value: float | None) -> str:
    return "" if value is None else format(value, ".12g")


def stt_num(value: object) -> int | None:
    number = decimal(value)
    return int(number) if number is not None and number.is_integer() else None


def unit_key(value: object) -> str:
    return re.sub(r"\s+", "", norm(value).replace("³", "3").replace("²", "2"))


def unit_base(value: object) -> str:
    key = unit_key(value)
    return key[1:] if key.startswith("1") and len(key) > 1 and not key[1].isdigit() else key


def unit_conversion_ok(source: object, target: object, factor: float) -> bool:
    src, dst = unit_key(source), unit_key(target)
    if src == dst and abs(factor - 1) < 1e-12:
        return True
    if unit_base(src) == unit_base(dst) and abs(factor - 1) < 1e-12:
        return True
    allowed = {
        ("kg", "100kg"): {0.01}, ("m3", "100m3"): {0.01},
        ("m3", "100m3/1km"): {0.04, 0.05}, ("m3", "10m3/1km"): {0.1},
        ("m3", "m2"): {100.0}, ("cai", "10cai"): {0.1}, ("m", "10m"): {0.1},
        ("m2", "100m2"): {0.01}, ("lo", "lokhoan"): {1.0},
        ("lo", "1lokhoan"): {1.0}, ("m2", "m3"): {0.03},
        ("m2", "100m3"): {0.0003}, ("m2", "100m3/1km"): {0.0012, 0.0015},
    }
    return any(abs(factor - expected) < 1e-12 for expected in allowed.get((src, dst), set()))


def conversion_note(source: object, target: object, factor: float) -> str:
    src, dst = unit_key(source), unit_key(target)
    if abs(factor - 1) < 1e-12 and src != dst:
        return f" — đơn vị tương đương {source} = {target} (hệ số 1)"
    return "" if abs(factor - 1) < 1e-12 else f" × {factor:g}"


def inherited_unit(sheet, row: int, col: int = 4) -> str:
    for r in range(row, 2, -1):
        value = sheet.cell(r, col).value
        if value not in (None, ""):
            return str(value)
    return ""


def self_check() -> None:
    assert code_key(" c64 ") == "C64"
    assert decimal("-") == 0
    assert decimal("#REF!") is None
    assert decimal("1.234,5") == 1234.5
    assert show_qty(None) == ""
    assert beam_code_key("Cụm F-24-25 / F-25-27 / F-27-28") == beam_code_key("F-24-25, F-25-27, F-27-28")
    assert beam_code_key("A-B-153") != beam_code_key("A-B-153, B-D-153")
    assert unit_conversion_ok("kg", "100kg", 0.01)
    assert unit_conversion_ok("m²", "m³", 0.03)
    assert unit_conversion_ok("m2", "1m2", 1)
    assert unit_conversion_ok("m3", "1m3", 1)
    assert unit_conversion_ok("m3", "m2", 100)
    assert PD1_COLUMNS["II"][9] == (19, 20)
    assert PILE_COMMON[11]
    assert PILE_SPECS["I"][15][0] == [17] and PILE_SPECS["II"][43][0] == [21, 22]
    assert len(PILE_OUT_OF_DESIGN) == 17
    assert conversion_note("m2", "1m2", 1)
    assert not unit_conversion_ok("m²", "100kg", 0.01)
    snapshot = OUT / "danh-muc-snapshot.json"
    if snapshot.exists():
        items = table_items(snapshot, None)
        keys = {code_key(item["ma"]) for item in items}
        assert items and len(keys) == len(items)
        assert all(norm(item["nguon"]) == "thiet ke" for item in items)
    f55_zero_stts = {r["stt"] for r in zero_group_rows(
        {"ma": "F55", "loai": "Cọc", "phanLoai": "Nhóm II", "drawingGroup": "I"}, budget_rows()
    )}
    assert 22 in f55_zero_stts
    assert not f55_zero_stts.intersection({31, 50})


def table_items(path: Path, table: str | None) -> list[dict[str, object]]:
    data = json.loads(path.read_text(encoding="utf-8"))
    source = data if table is None else data[table]
    if isinstance(source, dict):
        headers, values_rows = source.get("cols", source.get("headers")), source["rows"]
    else:
        headers, values_rows = source[0], source[1:]
    result = []
    for values in values_rows:
        row = values if isinstance(values, dict) else dict(zip(headers, values))
        if norm(row.get("Nguồn")) != "thiet ke":
            continue
        item = {
            "ma": str(row.get("Mã") or "").strip(),
            "loai": str(row.get("Loại") or "").strip(),
            "nhom": str(row.get("Nhóm") or "").strip(),
            "phanLoai": str(row.get("Phân loại") or "").strip(),
            "khuVuc": str(row.get("Khu vực") or "").strip(),
            "viTri": str(row.get("Vị trí") or "").strip(),
            "nguon": str(row.get("Nguồn") or "").strip(),
            "catalog": path.name,
        }
        if item["ma"] and norm(item["loai"]) in {"coc", "dam"}:
            result.append(item)
    return result


def drawing_pile_groups() -> dict[str, str]:
    with (PRIVATE / "ban-ve-coc.csv").open(encoding="utf-8-sig", newline="") as f:
        return {code_key(row["ma"]): row["nhom_con"].split(".", 1)[0].upper()
                for row in csv.DictReader(f) if row.get("ma") and row.get("nhom_con")}


def read_catalog() -> tuple[list[dict[str, object]], str]:
    items: dict[str, dict[str, object]] = {}
    local_snapshot = OUT / "danh-muc-snapshot.json"
    sources = ([(local_snapshot, None)] if local_snapshot.exists() else [
        (PRIVATE / "pd1.json", "danhMuc"),
        (PRIVATE / "pd3.json", "danhMuc"),
        (ROOT / "tools" / "out" / "dap-moi.json", "Danh mục"),
    ])
    for path, table in sources:
        for item in table_items(path, table):
            items.setdefault(code_key(item["ma"]), item)
    # The private detailed takeoff names nine damaged beams; include only codes
    # present in the last local design catalog snapshot.
    damaged = json.loads((PRIVATE / "dam-bong-vo.json").read_text(encoding="utf-8"))
    area_by_code = {code_key(row["ma"]): row for row in damaged.get("dam", [])}
    for key, item in items.items():
        if norm(item["loai"]) == "dam" and ("dam bong vo" in norm(item["nhom"]) or key in area_by_code):
            item["family"] = "broken"
        else:
            item["family"] = "beam" if norm(item["loai"]) == "dam" else "pile"
    catalog_source = "tools/private/kl-thiet-ke/danh-muc-snapshot.json" if local_snapshot.exists() else (
        "tools/private/pd1.json, tools/private/pd3.json và tools/out/dap-moi.json"
    )
    design_groups = drawing_pile_groups()
    for item in items.values():
        if norm(item["loai"]) == "coc":
            item["drawingGroup"] = design_groups.get(code_key(item["ma"]), str(item["phanLoai"]).replace("Nhóm ", "").upper())
    return sorted(items.values(), key=lambda x: (str(x["khuVuc"]), str(x["ma"]))), (
        f"Catalog lấy từ snapshot cục bộ `{catalog_source}`, không phải dữ liệu gviz trực tiếp."
    )


def budget_rows() -> list[dict[str, object]]:
    data = json.loads((PRIVATE / "du-toan.json").read_text(encoding="utf-8"))
    rows = []
    for row in data["rows"]:
        if norm(row.get("cachTinh")) != "cau kien" or norm(row.get("loai")) not in {"coc", "dam"}:
            continue
        number = stt_num(row.get("stt"))
        if number is None:
            continue
        rows.append({
            "stt": number,
            "congViec": str(row.get("congViec") or "").strip(),
            "congTac": str(row.get("congTac") or "").strip(),
            "donVi": str(row.get("donVi") or "").strip(),
            "khoiLuong": decimal(row.get("khoiLuong")),
            "loai": str(row.get("loai") or "").strip(),
            "phanLoai": str(row.get("phanLoai") or "").strip(),
        })
    return rows


def zero_group_rows(item: dict[str, object], rows: list[dict[str, object]]) -> list[dict[str, object]]:
    if norm(item["loai"]) != "coc" or norm(item["phanLoai"]) == norm(f"Nhóm {item.get('drawingGroup', '')}"):
        return []
    return [row for row in rows if norm(row["loai"]) == "coc"
            and norm(row["phanLoai"]) == norm(item["phanLoai"])
            and int(row["stt"]) not in PILE_COMMON]


def item_applies(item: dict[str, object], row: dict[str, object]) -> bool:
    if norm(item["loai"]) != norm(row["loai"]):
        return False
    stt = int(row["stt"])
    if norm(item["loai"]) == "coc":
        return norm(f"Nhóm {item.get('drawingGroup', str(item['phanLoai']).replace('Nhóm ', ''))}") == norm(row["phanLoai"])
    if 128 <= stt <= 137:
        return item["family"] == "broken"
    return item["family"] == "beam"


def split_codes(value: object) -> list[str]:
    return [part.strip().upper() for part in re.split(r"[,;\n]+", str(value or "")) if part.strip()]


def pile_attributes(book) -> dict[tuple[str, str], list[tuple[float | None, str, float | None, str]]]:
    result: dict[tuple[str, str], list[tuple[float | None, str, float | None, str]]] = defaultdict(list)
    specs = [
        ("I", "Bảng thống kê nhóm 1", 2, 1, 0, 5),
        ("II", "Bảng thống kê nhóm 2 (2)", 4, 3, 2, 10),
        ("III", "Bảng thống kê nhóm 3 (2)", 2, 1, 0, 8),
    ]
    for group, sheet_name, code_col, location_col, category_col, thickness_col in specs:
        sheet = book[sheet_name]
        last_category = last_location = last_l1 = last_t = None
        for r in range(3, sheet.max_row + 1):
            category = sheet.cell(r, category_col + 1).value
            location = sheet.cell(r, location_col + 1).value
            code_cell = sheet.cell(r, code_col + 1).value
            l1 = decimal(sheet.cell(r, 7 if group == "II" else 5).value) if group == "II" else (
                decimal(sheet.cell(r, 5).value) if group == "I" else decimal(sheet.cell(r, 5).value)
            )
            thickness = decimal(sheet.cell(r, thickness_col + 1).value)
            if category not in (None, ""):
                last_category = str(category)
            if location not in (None, ""):
                last_location = str(location)
            if l1 is not None:
                last_l1 = l1
            if thickness is not None:
                last_t = thickness
            if code_cell in (None, ""):
                continue
            meta = (last_l1, last_location or "", last_t, f"{sheet_name}!{get_column_letter(code_col + 1)}{r}")
            for code in split_codes(code_cell):
                result[(group, code_key(code))].append(meta)
    return result


def header_number(value: object, marker: str) -> float | None:
    if value is None:
        return None
    text = str(value).lower().replace(",", ".")
    match = re.search(rf"{marker}\s*=\s*([0-9.]+)", text)
    return float(match.group(1)) if match else decimal(value)


def location_key(value: object) -> str:
    text = norm(value)
    if "chinh" in text:
        return "cau chinh"
    if "dan" in text:
        return "cau dan"
    return text


def pile_columns(book, group: str) -> tuple[dict[tuple[float, str, float], list[tuple[str, int]]], dict[str, str]]:
    if group == "I":
        names = ["BKL nhóm 1"]
    else:
        prefix, total = ("N2", 6) if group == "II" else ("N3", 7)
        names = [f"BKL {prefix} - L{i}" for i in range(1, total + 1)]
    columns: dict[tuple[float, str, float], list[tuple[str, int]]] = defaultdict(list)
    headers = {}
    for name in names:
        sheet = book[name]
        last_col = sheet.max_column
        for c in range(5, sheet.max_column + 1):
            if "so coc" in norm(sheet.cell(2, c).value):
                last_col = c - 1
                break
        l1 = location = thickness = None
        for c in range(5, last_col + 1):
            raw_l1 = sheet.cell(3, c).value
            raw_location = sheet.cell(4, c).value
            raw_t = sheet.cell(5, c).value
            if raw_l1 is not None:
                l1 = header_number(raw_l1, "l1")
            if raw_location is not None:
                location = location_key(raw_location)
            if raw_t is not None:
                thickness = header_number(raw_t, "t")
            if l1 is not None and location and thickness is not None:
                key = (round(l1, 4), location, round(thickness, 4))
                columns[key].append((name, c))
                headers[f"{name}:{get_column_letter(c)}"] = f"L1={l1:g}, {location}, t={thickness:g}"
    return columns, headers


PILE_SPECS = {
    "I": {
        1: ([6], 1), 2: ([21], 1), 3: ([21], 1), 4: ([7], 1), 5: ([8], 1), 6: ([9], 1),
        7: ([10], 1), 8: ([11], 1), 9: ([12], 1), 10: ([13], 1), 12: ([14], 0.1),
        13: ([15], 1), 14: ([16], 1), 15: ([17], 1), 16: ([18, 19], 1), 17: ([20], 1), 18: ([6], 0.01), 19: ([6], 0.04),
        20: ([6], 0.05), 21: ([22], 1),
    },
    "II": {
        22: ([6], 1), 23: ([29], 1), 24: ([29], 1), 25: ([7], 1), 26: ([8], 1), 27: ([9], 1),
        28: ([10], 1), 29: ([11], 1), 30: ([12], 1), 32: ([13], 0.1), 33: ([14], 1),
        34: ([15], 1), 35: ([19], 1), 36: ([23], 1), 37: ([25], 1), 38: ([24], 0.1),
        39: ([16], 1), 40: ([17], 1), 41: ([18], 1), 42: ([20], 1), 43: ([21, 22], 1), 44: ([26], 1), 45: ([6], 0.01),
        46: ([6], 0.04), 47: ([6], 0.05), 48: ([27], 100), 49: ([28], 1), 50: ([30], 1), 51: ([31], 1),
    },
    "III": {
        52: ([6], 0.01), 53: ([7], 0.01), 54: ([8], 1), 55: ([34], 1), 56: ([34], 1),
        57: ([9], 1), 58: ([10], 1), 59: ([11], 1), 60: ([12], 1), 61: ([13], 1),
        62: ([14], 1), 64: ([15], 0.1), 65: ([16], 1), 66: ([17], 1), 67: ([21], 1),
        68: ([25], 1), 69: ([27], 1), 70: ([26], 0.1), 71: ([18], 1), 72: ([19], 1),
        73: ([20], 1), 74: ([22], 1), 75: ([23, 24], 1), 76: ([28], 1), 77: ([29], 1), 78: ([30], 1), 79: ([8], 0.01),
        81: ([8], 0.04), 82: ([8], 0.05), 83: ([31], 100), 84: ([32], 0.1), 85: ([33], 1),
        86: ([35], 1), 87: ([36], 1),
    },
}
PILE_COMMON = {
    11: "bồn nước không có phân bổ theo từng cọc trong bảng nguồn",
    21: "bao tải là dòng dùng chung, không phân bổ theo từng cọc",
    31: "bồn nước không có phân bổ theo từng cọc trong bảng nguồn",
    50: "bao tải là dòng dùng chung, không phân bổ theo từng cọc",
    63: "bồn nước không có phân bổ theo từng cọc trong bảng nguồn",
    86: "bao tải là dòng dùng chung, không phân bổ theo từng cọc",
}
PILE_OUT_OF_DESIGN = {code_key(code) for code in (
    "A152", "A153", "A154", "A155", "B152", "B153", "B154", "B155",
    "D152", "D153", "D156", "D157", "E152", "E153", "E154", "E155", "E156",
)}
PD1_COLUMNS = {
    "I": {6: (16,), 7: (17,), 8: (18,), 9: (28,), 10: (29,), 11: (21,), 12: (22,), 13: (23,),
          14: (24,), 15: (25,), 16: (27,), 17: (32,), 18: (33,), 19: (34,), 20: (38,), 21: (41,), 22: (42,)},
    "II": {6: (16,), 7: (17,), 8: (18,), 9: (19, 20), 10: (21,), 11: (22,), 12: (23,), 13: (24,),
           14: (25,), 15: (26,), 16: (27,), 17: (28,), 18: (29,), 19: (31,), 20: (32,), 21: (33,),
           22: (34,), 23: (35,), 24: (36,), 25: (37,), 26: (38,), 27: (39,), 28: (40,), 29: (41,),
           30: (42,), 31: (43,)},
    "III": {8: (16,), 9: (17,), 10: (18,), 11: (19, 20), 12: (21,), 13: (22,), 14: (23,), 15: (24,),
            16: (25,), 17: (26,), 18: (27,), 19: (28,), 20: (29,), 21: (31,), 22: (32,), 23: (33,),
            24: (34,), 25: (35,), 26: (36,), 27: (37,), 28: (45,), 29: (46,), 30: (38,), 31: (39,),
            32: (47,), 33: (40,), 34: (41,), 35: (42,), 36: (43,)},
}


def read_kl_pd2() -> dict[str, list[tuple[int, str, float, str]]]:
    data = json.loads((PRIVATE / "kl-pd2.json").read_text(encoding="utf-8"))
    details = data.get("chiTiet", {})
    result: dict[str, list[tuple[int, str, float, str]]] = defaultdict(list)
    headers = data["headers"]
    for index, row in enumerate(data["rows"], start=1):
        value = dict(zip(headers, row))
        source = str(value.get("Nguồn") or "")
        code = code_key(value.get("Mã"))
        q = decimal(value.get("Khối lượng"))
        if not code or q is None or norm(source) != "ban ve, chua co bbht":
            continue
        if "chia deu" in norm(details.get(value.get("Mã"), {}).get("cachTinh", "")):
            continue
        result[code].append((index, str(value.get("Công tác") or ""), q, str(value.get("Đơn vị") or "")))
    return result


def fallback_pile(item, row, fallback):
    stt = int(row["stt"])
    group = str(item.get("phanLoai", ""))
    group_key = "I" if "nhom i" == norm(group) else "II" if "nhom ii" == norm(group) else "III" if "nhom iii" == norm(group) else ""
    code_rows = fallback.get(code_key(item["ma"]), [])
    if not group_key or not code_rows:
        return None
    task_map = {
        "I": {
            "duc bt, tay gi, ve sinh": {1, 2, 3}, "lan keo epoxy, xoa cat": {8, 9},
            "tram va co coc": {10}, "son uv": {17},
        },
        "II": {
            "duc bt, tay gi, ve sinh": {22, 23, 24}, "lan keo epoxy, xoa cat": {28, 29},
            "boc vo composite": {35, 36}, "do vua": {39}, "tram va co coc": {30}, "son uv": {44},
        },
        "III": {
            "duc bt, tay gi, ve sinh": {54, 55, 56}, "lan keo epoxy, xoa cat": {60, 61},
            "boc vo composite": {67, 68}, "do vua": {71}, "tram va co coc": {62}, "son uv": {78},
        },
    }
    for index, category, q, source_unit in code_rows:
        if stt in task_map[group_key].get(norm(category), set()):
            if unit_key(source_unit) == unit_key(row["donVi"]):
                return q, f"tools/private/kl-pd2.json — rows[{index}] (Bản vẽ, chưa có BBHT)"
    return None


def pd1_quantity(item, row, group, source_rows, factor, report_sheet, report_rows, book):
    matches = report_rows.get(code_key(item["ma"]), [])
    if len(matches) != 1:
        return None
    report_row = matches[0]
    refs, values = [], []
    bkl_sheet = {"I": "BKL nhóm 1", "II": "BKL N2 - L1", "III": "BKL N3 - L1"}[group]
    for source_row in source_rows:
        source_unit = inherited_unit(book[bkl_sheet], source_row)
        if not unit_conversion_ok(source_unit, row["donVi"], factor):
            return None
        cols = PD1_COLUMNS.get(group, {}).get(source_row)
        if not cols:
            return None
        for col in cols:
            cell = report_sheet.cell(report_row, col)
            value = decimal(cell.value)
            refs.append(f"DGKL coc!{cell.coordinate}")
            if value is None:
                return None
            values.append(value)
    base = f"Bao_cao_khoi_luong_PD01_DAP_hoan_chinh_final.xlsx — " + "; ".join(refs) + f" (TK, mã {item['ma']})"
    return sum(values) * factor, base + conversion_note(source_unit, row["donVi"], factor), ""


def pile_quantity(item, row, book, attributes, columns, fallback, pd1_sheet, pd1_rows, diving_rates):
    group = "I" if norm(item["phanLoai"]) == "nhom i" else "II" if norm(item["phanLoai"]) == "nhom ii" else "III" if norm(item["phanLoai"]) == "nhom iii" else ""
    stt = int(row["stt"])
    code = code_key(item["ma"])
    if code in PILE_OUT_OF_DESIGN:
        return None, f"{PILE_FILE}; Sua chua coc DAP.pdf", "ngoài thiết kế (Bunke không có trong bản vẽ/THKL cọc)"
    group = str(item.get("drawingGroup") or group)
    base = f"{PILE_FILE} — BKL nhóm {group}"
    if stt in PILE_COMMON:
        source = f"{PILE_FILE} — dòng BKL dùng chung"
        return None, source, PILE_COMMON[stt]
    def pd1_or(source, reason):
        spec = PILE_SPECS.get(group, {}).get(stt)
        if spec:
            quantity = pd1_quantity(item, row, group, spec[0], spec[1], pd1_sheet, pd1_rows, book)
            if quantity:
                return quantity
        return None, source, reason

    meta = attributes.get((group, code), [])
    unique = list(dict.fromkeys(meta))
    if len(unique) == 1:
        l1, location, thickness, stat_ref = unique[0]
        key = (round(l1, 4), location_key(location), round(thickness, 4)) if l1 is not None and thickness is not None else None
        matches = columns.get(group, {}).get(key, []) if key else []
        if len(matches) == 1:
            sheet_name, col = matches[0]
            if stt in {51, 87}:
                rate = diving_rates.get(group)
                source_row = 31 if group == "II" else 36 if group == "III" else None
                if rate is None or source_row is None:
                    return None, f"{PILE_FILE} — BKL thợ lặn; {ESTIMATE_FILE}", "không có định mức công lặn đúng dòng"
                if unit_key(inherited_unit(book[sheet_name], source_row)) != "cong":
                    return None, f"{PILE_FILE} — {sheet_name}!{get_column_letter(col)}{source_row}", "đơn vị nguồn không phải công thợ lặn"
                cell = book[sheet_name].cell(source_row, col)
                quantity = decimal(cell.value)
                source = (
                    f"{PILE_FILE} — {sheet_name}!{cell.coordinate} (công) × {ESTIMATE_FILE} — "
                    f"Chiết tính định mức {rate[1]} (ca); quy ước 1 ca = 1 công"
                )
                if quantity is None:
                    return None, source, "ô thiết kế thợ lặn trống; không có khối lượng chính để tính"
                return quantity * rate[0], source, ""
            spec = PILE_SPECS.get(group, {}).get(stt)
            if spec:
                source_rows, factor = spec
                values, refs = [], []
                for source_row in source_rows:
                    cell = book[sheet_name].cell(source_row, col)
                    q = decimal(cell.value)
                    refs.append(f"{sheet_name}!{cell.coordinate}")
                    source_unit = inherited_unit(book[sheet_name], source_row)
                    if not unit_conversion_ok(source_unit, row["donVi"], factor):
                        return pd1_or(f"{PILE_FILE} — " + "; ".join(refs), f"đơn vị nguồn {source_unit!r} không khớp đơn vị dự toán {row['donVi']!r}")
                    if q is None:
                        return pd1_or(f"{PILE_FILE} — " + "; ".join(refs), "ô thiết kế trống; không có giá trị hoặc công thức để tính lại")
                    values.append(q)
                total = sum(values) * factor
                note = conversion_note(source_unit, row["donVi"], factor)
                return total, f"{PILE_FILE} — " + "; ".join(refs) + note, ""
            reason = "không có phép tách theo STT được xác nhận trong bảng nguồn"
            return pd1_or(f"{PILE_FILE} — {sheet_name}!{get_column_letter(col)} (BKL per cọc)", reason)
        source = f"{PILE_FILE} — {stat_ref}; BKL nhóm {group}"
        if not matches:
            if code == "F96":
                return None, source, "F96 có L1=1m, t=7cm ở cầu chính; BKL N3 - L2 chỉ có cột t=7cm ở cầu dẫn"
            return pd1_or(source, "không tìm thấy cột BKL khớp L1, khu vực và chiều dày của mã")
        return pd1_or(source, "có nhiều cột BKL cùng thông số, không chọn tùy ý")
    if len(unique) > 1:
        return pd1_or(base, "mã xuất hiện nhiều dòng thống kê với thuộc tính khác nhau")
    found = fallback_pile(item, row, fallback)
    if found:
        return found[0], found[1], ""
    direct = pd1_or(base, "")
    if direct[0] is not None:
        return direct
    fallback_reason = ""
    details = json.loads((PRIVATE / "kl-pd2.json").read_text(encoding="utf-8")).get("chiTiet", {})
    record = details.get(item["ma"], {})
    if "chia deu" in norm(record.get("cachTinh", "")):
        if "ban ve chi co nhom i" in norm(record.get("cachTinh", "")):
            fallback_reason = "catalog xếp mã vào Nhóm II nhưng BKL lưu ở Nhóm I; bản vẽ cọc không xác nhận L1/vị trí để chọn nhóm"
        else:
            fallback_reason = "bản vẽ cọc không xác nhận nhóm × L1 × cầu chính/dẫn theo mã; số PĐ2 chỉ chia đều nên đã bỏ"
    elif record:
        fallback_reason = "nguồn PĐ2 chỉ có khối lượng gộp theo công tác, không tách được dòng dự toán này"
    return None, base, fallback_reason or "không có mã trong bảng thống kê thiết kế cọc đã lưu"


def diving_rates() -> dict[str, tuple[float, str]]:
    import xlrd

    path = SOURCE / ESTIMATE_FILE
    book = xlrd.open_workbook(str(path), on_demand=True)
    sheet = book.sheet_by_name("Chiết tính")
    expected = {47: "II", 81: "III"}
    result = {}
    for r in range(sheet.nrows):
        number = stt_num(sheet.cell_value(r, 0))
        label = norm(sheet.cell_value(r, 2))
        if number not in expected or label != norm("Thợ lặn phục vụ công tác vệ sinh và lắp đặt vỏ"):
            continue
        if unit_key(sheet.cell_value(r, 3)) != "ca":
            continue
        rate = decimal(sheet.cell_value(r, 4))
        if rate is not None:
            result[expected[number]] = (rate, f"E{r + 1}")
    return result


BEAM_SPECS = {
    96: ([3], 0.01), 97: ([4], 0.01), 98: ([5], 1), 99: ([6, 7, 8], 1),
    100: ([21], 1), 101: ([21], 1), 102: ([9], 1), 103: ([10], 1),
    104: ([11], 1), 105: ([12], 1), 106: ([13], 1), 107: ([14], 1),
    108: ([15], 1), 109: ([16], 1), 110: ([17], 1), 111: ([18], 1),
    112: ([19], 1), 113: ([20], 1), 114: ([6, 7, 8], 0.01),
    115: ([6, 7, 8], 0.04), 116: ([6, 7, 8], 0.05), 117: ([22], 1),
    118: ([23], 1), 119: ([24], 1), 120: ([25], 1), 121: ([26], 1),
    122: ([27], 1), 123: ([28], 1), 124: ([29], 1), 125: ([30], 1),
    126: ([31], 0.1), 127: ([32], 0.01),
}


def row_value(sheet, row: int, col: int, filename: str, formula_sheet=None):
    cell = sheet.cell(row, col)
    formula = formula_sheet.cell(row, col).value if formula_sheet else None
    return decimal(cell.value), f"{filename} — {sheet.title}!{cell.coordinate}", formula


def matrix_quantity(item, row, beam_sheet, beam_columns, formula_sheet):
    stt = int(row["stt"])
    key = beam_code_key(item["ma"])
    if key in {beam_code_key("A-B-153"), beam_code_key("B-D-153")}:
        return None, f"{BEAM_FILE} — cột gộp A-B-153 / B-D-153", "không có kích thước/diện tích riêng từng dầm trong THKL hoặc bản vẽ"
    columns = beam_columns.get(key, [])
    if len(columns) != 1:
        return None, f"{BEAM_FILE} — THKL!{item['ma']}", (
            "không có cột đúng mã" if not columns else "mã trùng ở nhiều cột, không chọn tùy ý"
        )
    col = columns[0]
    spec = BEAM_SPECS.get(stt)
    if not spec:
        return None, f"{BEAM_FILE} — THKL!{get_column_letter(col)}", "không có phép tách theo STT được xác nhận"
    source_rows, factor = spec
    values, refs = [], []
    header = str(beam_sheet.cell(2, col).value or "").replace("\n", " ").strip()
    grouped = beam_code_key(header) != key
    for source_row in source_rows:
        q, ref, formula = row_value(beam_sheet, source_row, col, BEAM_FILE, formula_sheet)
        refs.append(ref)
        source_unit = inherited_unit(beam_sheet, source_row)
        if not unit_conversion_ok(source_unit, row["donVi"], factor):
            return None, "; ".join(refs), f"đơn vị nguồn {source_unit!r} không khớp đơn vị dự toán {row['donVi']!r}"
        if q is None:
            reason = "ô trống, không có công thức trong workbook nguồn" if formula is None else "công thức không có giá trị lưu và không hỗ trợ tính lại"
            return None, "; ".join(refs), reason
        values.append(q)
    group_note = f" — cột nhóm {header} (các đoạn thuộc mã {item['ma']})" if grouped else ""
    return sum(values) * factor, "; ".join(refs) + group_note + conversion_note(source_unit, row["donVi"], factor), ""


def broken_beam_quantities(sheet, workbook_name: str) -> dict[str, tuple[float | None, str]]:
    result = {}
    for r in range(5, sheet.max_row + 1):
        code = sheet.cell(r, 2).value
        if not code:
            continue
        value, source, _ = row_value(sheet, r, 6, workbook_name)
        result[code_key(code)] = (value, source)
    return result


def quantity_for(item, row, sources):
    stt = int(row["stt"])
    if norm(item["loai"]) == "coc":
        return pile_quantity(item, row, *sources["pile"])
    if stt <= 127:
        return matrix_quantity(item, row, sources["beamSheet"], sources["beamColumns"], sources["beamFormulaSheet"])
    if stt == 137:
        return None, "THKL Dam trám vá — bao tải dùng chung", "bao tải là dòng dùng chung, không phân bổ theo từng dầm"
    area = sources["broken"].get(code_key(item["ma"]))
    if not area:
        return None, "THKL Dam trám vá — cột tên dầm/khối lượng", "không có dòng trám vá riêng cho mã"
    q, source = area
    if q is None:
        return None, source, "ô diện tích thiết kế trống hoặc lỗi công thức"
    if stt == 128:
        return q, source, ""
    if stt in {129, 130, 134, 135, 136}:
        factor = 0.03 if stt in {129, 130} else 0.0003 if stt == 134 else 0.0012 if stt == 135 else 0.0015
        return q * factor, source + f" × {factor:g} (chiều dày 3 cm; vận chuyển theo 1/4/5 km)", ""
    if stt in {131, 132, 133}:
        return q, source, ""
    return None, source, "không có số bao tải theo mã trong bảng thiết kế"


def load_sources():
    pile_path = SOURCE / PILE_FILE
    beam_path = SOURCE / BEAM_FILE
    pd1_path = SOURCE / PD1_FILE
    estimate_path = SOURCE / ESTIMATE_FILE
    if not pile_path.exists() or not beam_path.exists() or not pd1_path.exists() or not estimate_path.exists():
        missing = [p.name for p in (pile_path, beam_path, pd1_path, estimate_path) if not p.exists()]
        raise FileNotFoundError("Thiếu workbook nguồn: " + ", ".join(missing))
    pile_book = load_workbook(pile_path, data_only=True, read_only=True)
    beam_book = load_workbook(beam_path, data_only=True, read_only=True)
    beam_formula_book = load_workbook(beam_path, data_only=False, read_only=True)
    pd1_book = load_workbook(pd1_path, data_only=True, read_only=True)
    beam_sheet = next(beam_book[name] for name in beam_book.sheetnames if name.strip() == "THKL")
    beam_formula_sheet = next(beam_formula_book[name] for name in beam_formula_book.sheetnames if name.strip() == "THKL")
    beam_columns: dict[tuple[str, ...], list[int]] = defaultdict(list)
    for c in range(5, beam_sheet.max_column + 1):
        header = beam_sheet.cell(2, c).value
        key = beam_code_key(header)
        if key:
            beam_columns[key].append(c)
            if set(key) == {"F-24-25", "F-25-27", "F-27-28"}:
                beam_columns[beam_code_key("F-24-28")].append(c)
    pd1_sheet = pd1_book["DGKL coc"]
    pd1_rows: dict[str, list[int]] = defaultdict(list)
    for r in range(7, pd1_sheet.max_row + 1):
        code = code_key(pd1_sheet.cell(r, 2).value)
        if code and str(pd1_sheet.cell(r, 3).value or "").strip().upper() == "TK":
            pd1_rows[code].append(r)
    return {
        "pile": (pile_book, pile_attributes(pile_book), {
            group: pile_columns(pile_book, group)[0] for group in ("I", "II", "III")
        }, read_kl_pd2(), pd1_sheet, pd1_rows, diving_rates()),
        "beamSheet": beam_sheet,
        "beamFormulaSheet": beam_formula_sheet,
        "beamColumns": beam_columns,
        "broken": broken_beam_quantities(beam_book["THKL Dam trám vá"], BEAM_FILE),
    }


def generate(items, rows, sources):
    output, missing = [], []
    totals_by_stt: dict[int, dict[str, float | int]] = defaultdict(lambda: {"sum": 0.0, "known": 0, "missing": 0})
    for item in items:
        for row in zero_group_rows(item, rows):
            output.append({
                "ma": str(item["ma"]), "stt": int(row["stt"]), "congTac": str(row["congTac"]),
                "khoiLuong": 0, "donVi": str(row["donVi"]),
                "nguon": f"phát sinh (thiết kế Nhóm {item['drawingGroup']}, tăng chiều dài)",
                "congViec": str(row["congViec"]), "loai": str(item["loai"]),
                "khuVuc": str(item["khuVuc"] or "Chưa rõ"), "lyDo": "", "cachTinh": "",
            })
            totals_by_stt[int(row["stt"])]["known"] += 1
        for row in rows:
            if not item_applies(item, row):
                continue
            quantity, source, reason = quantity_for(item, row, sources)
            if code_key(item["ma"]) in PILE_OUT_OF_DESIGN:
                quantity, source, reason = 0, "ngoài thiết kế (Bunke)", ""
            record = {
                "ma": str(item["ma"]), "stt": int(row["stt"]), "congTac": str(row["congTac"]),
                "khoiLuong": quantity, "donVi": str(row["donVi"]), "nguon": source,
                "congViec": str(row["congViec"]), "loai": str(item["loai"]),
                "khuVuc": str(item["khuVuc"] or "Chưa rõ"), "lyDo": reason,
                "cachTinh": "chung" if int(row["stt"]) in PILE_COMMON or int(row["stt"]) == 137 else "",
            }
            output.append(record)
            tally = totals_by_stt[int(row["stt"])]
            if quantity is None:
                tally["missing"] += 1
                missing.append(record)
            else:
                tally["known"] += 1
                tally["sum"] += quantity
    return output, missing, totals_by_stt


def write_csv(records) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    with (OUT / "khoi-luong.csv").open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(CSV_HEADERS)
        for row in records:
            writer.writerow([row["ma"], row["stt"], row["congTac"], show_qty(row["khoiLuong"]), row["donVi"], row["nguon"]])


def write_upload_csv(records) -> None:
    with (OUT / "kl-upload.csv").open("w", encoding="utf-8", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(CSV_HEADERS)
        for row in records:
            quantity = show_qty(row["khoiLuong"]).replace(".", ",")
            writer.writerow([row["ma"], row["stt"], row["congTac"], quantity, row["donVi"], row["nguon"]])


def write_reconciliation(records, rows, totals, catalog_note) -> Counter[str]:
    counts: Counter[str] = Counter()
    budget_by_stt = {int(row["stt"]): row for row in rows}
    lines = [
        "# Đối chiếu khối lượng thiết kế với dự toán",
        "",
        "Chỉ dùng trường khối lượng, đơn vị và thông tin công việc; không đưa đơn giá/thành tiền vào báo cáo.",
        catalog_note,
        "",
        "`Tổng đã có` chỉ cộng các ô có số thiết kế riêng. Ô trống không được bù hoặc chia đều.",
        "",
        "| STT | Công việc | Đơn vị | Khối lượng dự toán | Tổng đã có | Mã có số | Mã thiếu | Kết quả | Lý do |",
        "|---:|---|---|---:|---:|---:|---:|---|---|",
    ]
    for stt, tally in sorted(totals.items()):
        row = budget_by_stt[stt]
        target = row["khoiLuong"]
        known = float(tally["sum"])
        missing = int(tally["missing"])
        if missing:
            status = "Thiếu dữ liệu"
            reason = "còn ô khối lượng trống; tổng đã có chưa đại diện đủ cấu kiện"
        elif target is not None and abs(known - target) <= max(0.01, abs(target) * 0.005):
            status = "Khớp"
            reason = "tổng theo thiết kế nằm trong sai số 0,5% hoặc 0,01 đơn vị"
        else:
            status = "Lệch"
            reason = "tổng thiết kế khác khối lượng dòng dự toán; cần kiểm tra phát sinh, phạm vi và làm tròn"
        counts[status] += 1
        lines.append(
            f"| {stt} | {row['congViec']} | {row['donVi']} | {show_qty(target)} | {show_qty(known)} | "
            f"{int(tally['known'])} | {missing} | {status} | {reason} |"
        )
    lines.extend([
        "",
        "## Giới hạn nguồn",
        "",
        "- Workbook dầm cầu dẫn có danh sách riêng; chỉ thêm mã nếu khớp catalog snapshot cục bộ. Các mã chưa khớp không tự thêm vào CSV.",
        "- Dầm cầu chính/Bunke lấy cột đúng mã trong THKL. Riêng F-24-28 khớp nhóm ba đoạn ghi trong catalog; không chia cột gộp A-B-153/B-D-153 giữa hai mã.",
        "- Với 27 mã PĐ1 thiếu thống kê, số lấy riêng từ dòng `TK` cùng mã trong `DGKL coc`; bỏ dòng hiện trường/phát sinh. Mã khác lấy BKL theo L1/khu vực/t.",
        "- Sợi cọc lấy T1 cho lớp đầu và T2+T3 cho lớp tiếp theo; Sơn UV chỉ lấy khi BKL có số theo cột. Bồn nước và bao tải dùng chung vẫn để trống.",
        "- Thợ lặn lấy khối lượng công theo mã trong BKL nhân định mức cùng dòng Chiết tính; quy ước 1 ca = 1 công.",
        "",
    ])
    (OUT / "doi-chieu.md").write_text("\n".join(lines), encoding="utf-8")
    return counts


def read_missing_counts() -> Counter[str]:
    path = OUT / "thieu.md"
    if not path.exists():
        return Counter()
    lines = path.read_text(encoding="utf-8").splitlines()
    in_summary = False
    baseline: Counter[str] = Counter()
    for line in lines:
        if line.startswith("| Lý do | Trước lượt"):
            in_summary = True
            continue
        if in_summary and line.startswith("## "):
            break
        if in_summary and line.startswith("| ") and not line.startswith("|---"):
            cells = [cell.strip().strip("*") for cell in line.strip("|").split("|")]
            if len(cells) == 3 and cells[0] not in {"Lý do", "Tổng"}:
                try:
                    baseline[cells[0]] = int(cells[1])
                except ValueError:
                    pass
    if baseline:
        return baseline
    counts: Counter[str] = Counter()
    in_details = False
    for line in lines:
        if line.startswith("| Mã | STT |"):
            in_details = True
            continue
        if in_details and line.startswith("## "):
            break
        if not in_details or not line.startswith("| ") or line.startswith("|---"):
            continue
        cells = [cell.strip() for cell in line.strip("|").split("|")]
        if len(cells) >= 6 and cells[0] != "—":
            counts[cells[-1]] += 1
    return counts


def write_missing(records, catalog_note, before_counts) -> Counter[str]:
    after_counts = Counter(row["lyDo"] for row in records)
    lines = [
        "# Thiếu khối lượng thiết kế",
        "",
        "## Tóm tắt số ô trống theo lý do",
        "",
        "| Lý do | Trước lượt 2 | Sau lượt 3 |",
        "|---|---:|---:|",
    ]
    for reason in sorted(r for r in set(before_counts) | set(after_counts) if before_counts.get(r) or after_counts.get(r)):
        lines.append(f"| {reason} | {before_counts.get(reason, 0)} | {after_counts.get(reason, 0)} |")
    lines.append(f"| **Tổng** | **{sum(before_counts.values())}** | **{len(records)}** |")
    lines.extend(["", catalog_note, "", "Các dòng dưới đây giữ trống trong `khoi-luong.csv`; không lấy số trung bình, chia đều hoặc điền số hiện trường."])

    def append_table(title, rows):
        lines.extend(["", f"## {title}", "", "| Mã | STT | Công việc | Đơn vị | Nguồn đã dò | Cách tính | Lý do |", "|---|---:|---|---|---|---|---|"])
        for row in rows:
            lines.append(
                f"| {row['ma']} | {row['stt']} | {row['congViec']} | {row['donVi']} | {row['nguon']} | {row['cachTinh']} | {row['lyDo']} |"
            )
        if not rows:
            lines.append("| — | — | — | — | — | — | Không còn dòng thiếu. |")

    outside_design = [row for row in records if code_key(row["ma"]) in PILE_OUT_OF_DESIGN]
    append_table("Chi tiết còn thiếu", [row for row in records if code_key(row["ma"]) not in PILE_OUT_OF_DESIGN])
    if outside_design:
        append_table("Cọc ngoài thiết kế", outside_design)
    lines.extend([
        "",
        "## Nguồn ngoài catalog chưa xác minh",
        "",
        "Workbook `THKL Sửa chữa dầm cầu Dẫn DAP.xlsx` có bảng mã dầm cầu dẫn và bảng khối lượng theo nhóm. Các mã chưa khớp catalog snapshot cục bộ cần được xác nhận trước khi thêm dòng CSV.",
        "",
    ])
    (OUT / "thieu.md").write_text("\n".join(lines), encoding="utf-8")
    return after_counts


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser()
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    self_check()
    if args.self_test:
        print("self-check passed")
        return 0
    items, catalog_note = read_catalog()
    rows = budget_rows()
    sources = load_sources()
    before_counts = read_missing_counts()
    records, missing, totals = generate(items, rows, sources)
    write_csv(records)
    write_upload_csv(records)
    assert len(records) == 7312
    counts = write_reconciliation(records, rows, totals, catalog_note)
    after_counts = write_missing(missing, catalog_note, before_counts)
    print(f"CSV: {len(records) - len(missing)} có số, {len(missing)} ô trống; danh mục {len(items)} mã.")
    print("Ô trống theo lý do (trước → sau):")
    for reason in sorted(r for r in set(before_counts) | set(after_counts) if before_counts.get(r) or after_counts.get(r)):
        print(f"- {reason}: {before_counts.get(reason, 0)} → {after_counts.get(reason, 0)}")
    print(f"Reconciliation: {counts.get('Khớp', 0)} matched, {counts.get('Lệch', 0)} different, {counts.get('Thiếu dữ liệu', 0)} incomplete.")
    print(f"Danh sách còn thiếu: {OUT / 'thieu.md'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
