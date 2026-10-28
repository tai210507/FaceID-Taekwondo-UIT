"""An toan dinh vi o diem danh trong Google Sheet dang ma tran.

Khong tao tab, khong them dong. Xac dinh duy nhat nguoi tap va ngay;
sheet_service co the chen cot ngay neu chua co.
Ham thuan Python de kiem tra bang du lieu gia lap, khong can Google credentials.
"""
from __future__ import annotations

import re
import unicodedata
from datetime import date


class MatrixLayoutError(ValueError):
    """Cannot identify a unique destination cell: never write on this error."""


def normalized(value):
    value = unicodedata.normalize("NFD", str(value or ""))
    value = "".join(ch for ch in value if unicodedata.category(ch) != "Mn")
    value = value.casefold().replace("đ", "d")
    value = re.sub(r"\s+", " ", value).strip()
    return value


def col_number(value):
    if isinstance(value, int) and value >= 1:
        return value
    if isinstance(value, str):
        text = value.strip().upper()
        if text.isdigit() and int(text) >= 1:
            return int(text)
        if re.fullmatch(r"[A-Z]+", text):
            n = 0
            for letter in text:
                n = n * 26 + ord(letter) - ord("A") + 1
            return n
    raise MatrixLayoutError(f"Cot khong hop le: {value!r}. Dung 'A', 'B', 'C' hoac so cot tu 1.")


def col_label(n):
    s = ""
    while n:
        n, rem = divmod(n - 1, 26)
        s = chr(65 + rem) + s
    return s


def cell_at(grid, row, col):
    return str(grid[row - 1][col - 1]) if row <= len(grid) and col <= len(grid[row - 1]) else ""


def contains_today_date(text, today, cfg):
    """Recognize day-first Vietnamese dates or ISO dates, without assuming the year for day/month.

    A spreadsheet containing identical day/month columns over multiple years must be
    constrained with date_header_row (and ultimately must yield a unique column).
    """
    s = normalized(text)
    if not s:
        return False

    # tokens include dates inside header strings, e.g. 'Thu 2\n26/10/2026'.
    iso = re.findall(r"(?<!\d)(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)", s)
    dmy = re.findall(r"(?<!\d)(\d{1,2})[-/.](\d{1,2})(?:[-/.](\d{4}))?(?!\d)", s)
    if iso or dmy:
        for y, m, d in iso:
            if (int(y), int(m), int(d)) == (today.year, today.month, today.day):
                return True
        for d, m, y in dmy:
            if (int(d), int(m)) == (today.day, today.month) and (not y or int(y) == today.year):
                return True
        return False

    # '26' means the day of month only if user explicitly binds sheet to a month.
    month = str(cfg.get("day_only_month", "")).strip()
    if month == today.strftime("%Y-%m") and re.fullmatch(r"0?\d{1,2}", s):
        return int(s) == today.day
    return False


def find_date_column(grid, today: date, cfg):
    header = cfg.get("date_header_row", "auto")
    if str(header).lower() == "auto":
        rows_to_scan = range(1, min(len(grid), int(cfg.get("date_scan_rows", 15))) + 1)
    else:
        index = int(header)
        if index < 1:
            raise MatrixLayoutError("date_header_row phai >= 1 hoac 'auto'.")
        rows_to_scan = [index]
    min_col = col_number(cfg.get("date_start_column", "C"))
    matches = []
    for r in rows_to_scan:
        if r > len(grid):
            continue
        for c in range(min_col, len(grid[r - 1]) + 1):
            if contains_today_date(grid[r - 1][c - 1], today, cfg):
                matches.append((r, c))
    cols = sorted(set(c for _r, c in matches))
    if not cols:
        raise MatrixLayoutError(
            f"Khong tim thay cot ngay {today:%d/%m/%Y} trong tieu de. "
            "Kiem tra ten tab, date_header_row, date_start_column; neu header chi ghi 1..31 "
            "thi dat day_only_month theo dang YYYY-MM. Khong ghi vao Sheet."
        )
    if len(cols) != 1:
        locs = ", ".join(f"{col_label(c)}{r}" for r, c in matches[:12])
        raise MatrixLayoutError(
            f"Tim thay NHIEU cot cho ngay {today:%d/%m/%Y}: {locs}. "
            "Hay dat date_header_row/dieu chinh vung header cho ro rang. Khong ghi vao Sheet."
        )
    return cols[0]


def find_person_row(grid, student_id: str, name: str, cfg):
    min_row = int(cfg.get("name_start_row", 2))
    if min_row < 1:
        raise MatrixLayoutError("name_start_row phai >= 1")
    id_col = str(cfg.get("student_id_column", "")).strip()
    name_col = str(cfg.get("name_column", "auto")).strip()
    if id_col:
        col = col_number(id_col)
        matches = [r for r in range(min_row, len(grid) + 1)
                   if normalized(cell_at(grid, r, col)) == normalized(student_id)]
        criterion = f"MSSV {student_id}"
    elif name_col.lower() == "auto":
        matches = []
        needle = normalized(name)
        for r in range(min_row, len(grid) + 1):
            if any(normalized(cell) == needle for cell in grid[r - 1]):
                matches.append(r)
        criterion = f"ten {name}"
    else:
        col = col_number(name_col)
        matches = [r for r in range(min_row, len(grid) + 1)
                   if normalized(cell_at(grid, r, col)) == normalized(name)]
        criterion = f"ten {name} o cot {name_col}"
    if not matches:
        raise MatrixLayoutError(
            f"Khong tim thay {criterion} trong tab. "
            "Kiem tra ten trong faces.json trung voi Sheet, name_column hoac student_id_column. Khong ghi."
        )
    if len(matches) != 1:
        raise MatrixLayoutError(
            f"Co {len(matches)} dong trung {criterion}: {matches}. "
            "Can dung student_id_column/MSSV de phan biet. Khong ghi."
        )
    return matches[0]


def destination(grid, student_id, name, today, cfg):
    col = find_date_column(grid, today, cfg)
    row = find_person_row(grid, student_id, name, cfg)
    return row, col, f"{col_label(col)}{row}"
