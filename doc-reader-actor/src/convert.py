"""Turn documents (PDF, Word, Excel, PowerPoint, images, text) into clean Markdown.

Pure functions with no Apify dependency, so they can be tested offline.
Arabic is a first-class language: presentation-form glyphs are normalized, scanned
pages are read with Tesseract OCR (Arabic + English by default), and pages whose
embedded text is broken are re-read with OCR in "auto" mode.
"""
from __future__ import annotations

import csv
import io
import re
import unicodedata
from dataclasses import dataclass, field

try:
    from .arabic_numbers import find_numbers, repaint
    from .ocr_layout import (Word, apply_numbers, assemble, parse_tsv, prefer_arabic, suspicious,
                             unsure_numbers)
except ImportError:  # imported as a plain module (tests)
    from arabic_numbers import find_numbers, repaint
    from ocr_layout import (Word, apply_numbers, assemble, parse_tsv, prefer_arabic, suspicious,
                            unsure_numbers)

ARABIC_RE = re.compile(r"[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]")
LATIN_RE = re.compile(r"[A-Za-z]")
PRESENTATION_RE = re.compile(r"[\uFB50-\uFDFF\uFE70-\uFEFF]")
# invisible direction marks that PDF tools and OCR insert around mixed Arabic/English text
PUA_RE = re.compile(r"[\ue000-\uf8ff]")
BIDI_CONTROLS_RE = re.compile(r"[\u200e\u200f\u202a-\u202e\u2066-\u2069\u061c]")

IMAGE_EXT = {"png", "jpg", "jpeg", "tif", "tiff", "bmp", "webp", "gif"}
TEXT_EXT = {"txt", "md", "markdown"}

SIGNATURES = [
    (b"%PDF", "pdf"),
    (b"\x89PNG", "image"),
    (b"\xff\xd8\xff", "image"),
    (b"II*\x00", "image"),
    (b"MM\x00*", "image"),
    (b"GIF8", "image"),
    (b"BM", "image"),
]


class UnsupportedFile(ValueError):
    pass


@dataclass
class Result:
    file_type: str
    markdown: str = ""
    pages: list[dict] = field(default_factory=list)  # [{"page": n, "markdown": str, "ocr": bool}]
    page_count: int = 0
    ocr_page_count: int = 0
    table_count: int = 0
    truncated: bool = False
    warnings: list[str] = field(default_factory=list)


# ---------- detection ----------

def detect_type(data: bytes, file_name: str = "", content_type: str = "") -> str:
    head = data[:8]
    for sig, kind in SIGNATURES:
        if head.startswith(sig):
            return kind
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image"
    ext = file_name.rsplit(".", 1)[-1].lower() if "." in file_name else ""
    ct = (content_type or "").split(";")[0].strip().lower()
    if data[:2] == b"PK":  # Office Open XML (zip)
        if ext in {"docx", "xlsx", "pptx"}:
            return ext
        import zipfile
        try:
            names = zipfile.ZipFile(io.BytesIO(data)).namelist()
        except zipfile.BadZipFile:
            raise UnsupportedFile("The file looks like a broken zip archive.")
        if any(n.startswith("word/") for n in names):
            return "docx"
        if any(n.startswith("xl/") for n in names):
            return "xlsx"
        if any(n.startswith("ppt/") for n in names):
            return "pptx"
        raise UnsupportedFile("Zip archives other than .docx, .xlsx and .pptx are not supported.")
    if ext in IMAGE_EXT or ct.startswith("image/"):
        return "image"
    if ext == "csv" or ct == "text/csv":
        return "csv"
    if ext in TEXT_EXT or ct in {"text/plain", "text/markdown"}:
        return "text"
    if ext in {"doc", "xls", "ppt"}:
        raise UnsupportedFile(f"Old .{ext} files are not supported; save as .{ext}x first.")
    if ct == "text/html" or data.lstrip()[:15].lower().startswith((b"<!doctype html", b"<html")):
        raise UnsupportedFile("This link returned a web page, not a document file.")
    try:
        data.decode("utf-8")
        return "text"
    except UnicodeDecodeError:
        raise UnsupportedFile("Unknown file type. Supported: PDF, DOCX, XLSX, PPTX, images, CSV, TXT, MD.")


# ---------- text helpers ----------

def normalize_text(text: str) -> str:
    """NFKC turns Arabic presentation forms (ﻣﺮﺣﺒﺎ) into normal letters (مرحبا)."""
    if PRESENTATION_RE.search(text):
        text = unicodedata.normalize("NFKC", text)
    text = BIDI_CONTROLS_RE.sub(" ", text)
    text = PUA_RE.sub("", text)  # private-use glyphs such as Word bullet symbols
    text = text.replace("\u00a0", " ").replace("\ufffd", "")
    # Arabic percent written in visual order (٪١٢ -> ١٢٪)
    text = re.sub(r"٪\s?([٠-٩][٠-٩٬٫]*)", r"\1٪", text)
    text = re.sub(r"[ \t]{2,}", " ", text)
    text = "\n".join(l.strip() for l in text.split("\n"))
    text = re.sub(r"[ \t]+\n", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def language_mix(text: str) -> dict:
    ar = len(ARABIC_RE.findall(text))
    la = len(LATIN_RE.findall(text))
    total = ar + la
    if total == 0:
        return {"arabicShare": 0.0, "mainLanguage": "unknown"}
    share = round(ar / total, 3)
    main = "arabic" if share >= 0.6 else "english" if share <= 0.1 else "mixed"
    return {"arabicShare": share, "mainLanguage": main}


def text_looks_broken(text: str) -> bool:
    """True when embedded PDF text is unusable and OCR should be tried."""
    stripped = re.sub(r"\s", "", text)
    if len(stripped) < 25:
        return True
    if "(cid:" in text or text.count("\ufffd") > 5:
        return True
    # mostly symbols / private-use glyphs, few letters or digits
    good = sum(1 for c in stripped if c.isalnum())
    if good / len(stripped) < 0.5:
        return True
    pua = sum(1 for c in stripped if "\ue000" <= c <= "\uf8ff")
    return pua / len(stripped) > 0.1


def md_cell(v) -> str:
    if v is None:
        return ""
    s = str(v)
    if isinstance(v, float) and v.is_integer():
        s = str(int(v))
    return normalize_text(s).replace("|", "\\|").replace("\n", "<br>")


def md_table(rows: list[list]) -> str:
    rows = [r for r in rows if any(str(c).strip() for c in r if c is not None)]
    if not rows:
        return ""
    width = max(len(r) for r in rows)
    rows = [list(r) + [""] * (width - len(r)) for r in rows]
    # drop columns that are empty everywhere
    keep = [i for i in range(width) if any(md_cell(r[i]) for r in rows)]
    rows = [[r[i] for i in keep] for r in rows]
    if not keep:
        return ""
    header, body = rows[0], rows[1:]
    out = ["| " + " | ".join(md_cell(c) for c in header) + " |",
           "| " + " | ".join("---" for _ in header) + " |"]
    out += ["| " + " | ".join(md_cell(c) for c in r) + " |" for r in body]
    return "\n".join(out)


# ---------- OCR ----------

LOW_CONFIDENCE = 75.0


def _tesseract(img, languages: str) -> tuple[list[Word], list[tuple[int, int, int, int]]]:
    """Words in reading order, and the box of each text line."""
    import pytesseract
    words, lines = parse_tsv(pytesseract.image_to_data(img, lang=languages))
    for w in words:
        w.text = BIDI_CONTROLS_RE.sub("", w.text)
    return [w for w in words if w.text], lines


def _confidence(words: list[Word]) -> float:
    return sum(w.conf for w in words) / len(words) if words else 0.0


def _line_list(words: list[Word], known: list[tuple[int, int, int, int]]) -> list[tuple[str, float]]:
    """Each line's text and confidence; 0 for lines that `known` boxes already cover."""
    lines: dict[tuple, list[Word]] = {}
    for w in words:
        lines.setdefault(w.line, []).append(w)
    return [(" ".join(w.text for w in ws),
             0.0 if 2 * sum(_covered(w.box, known) for w in ws) > len(ws) else _confidence(ws))
            for ws in lines.values()]


WORD_RE = re.compile(r"\w{2,}")
LARGE_TEXT_SCALE = 0.4
LARGE_TEXT_MIN_CONF = 80.0


def _words(text: str) -> list[str]:
    return WORD_RE.findall(normalize_text(text))


def _add_missed_lines(text: str, extra: list[tuple[str, float]]) -> str:
    """Insert confident lines from a second reading that the first reading lacks,
    keeping them in place relative to the lines both readings share."""
    main = text.splitlines()
    main_words = set(_words(text))
    line_words = [set(_words(l)) for l in main]
    inserts: dict[int, list[str]] = {}
    pos = 0
    for line, conf in extra:
        ws = _words(line)
        if not ws:
            continue
        if sum(w in main_words for w in ws) / len(ws) >= 0.5:
            # shared line: move the anchor to just after its best match
            best, score = pos, 0
            for i in range(pos, len(main)):
                o = len(line_words[i] & set(ws))
                if o > score:
                    best, score = i, o
            if score:
                pos = best + 1
        elif conf >= LARGE_TEXT_MIN_CONF and len(ws) >= 2:
            inserts.setdefault(pos, []).append(line.strip())
    if not inserts:
        return text
    out: list[str] = []
    for i in range(len(main) + 1):
        for l in inserts.get(i, []):
            out += [l, ""]
        if i < len(main):
            out.append(main[i])
    return "\n".join(out)


def even_lighting(img):
    """Grayscale page with shadows and uneven light divided out.

    Tesseract can find no text at all in a photo that is darker on one side. The divisor is
    kept above half of the page's own white, so dark banners with light text survive."""
    import numpy as np
    from PIL import Image, ImageFilter
    gray = img.convert("L")
    small = gray.resize((max(1, gray.width // 16), max(1, gray.height // 16)), Image.BOX)
    light = small.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(3))
    light = np.asarray(light.resize(gray.size, Image.BILINEAR)).astype(np.float32)
    light = np.maximum(light, max(np.percentile(light, 90) / 2, 1))
    return Image.fromarray((np.asarray(gray) / light * 255).clip(0, 255).astype(np.uint8))


@dataclass
class OcrPage:
    text: str
    tables: list[str]
    unsure: list[str]  # numbers worth checking against the scan


def ocr_image(img, languages: str) -> OcrPage:
    """OCR a page and return its Markdown, the tables in it and any doubtful numbers.

    A noisy or blurry scan gets a second, cleaned-up pass; the more confident reading wins.
    Clean pages skip it (cleaning can erase Arabic dots). In Arabic pages the numbers are
    read by a dedicated network, because Tesseract does not know the digits ٠-٩.
    A reduced copy is also read to catch very large text such as titles."""
    from PIL import ImageFilter, ImageOps
    # Coloured headings (e.g. a blue Arabic title) can drop out of Tesseract's own
    # thresholding. A contrast-stretched grayscale copy keeps more of them.
    gray = even_lighting(img)
    page = ImageOps.autocontrast(gray)
    words, lines = _tesseract(page, languages)
    if _confidence(words) < LOW_CONFIDENCE:
        cleaned = ImageOps.autocontrast(gray.filter(ImageFilter.MedianFilter(5)))
        words2, lines2 = _tesseract(cleaned, languages)
        if _confidence(words2) > _confidence(words):
            page, words, lines = cleaned, words2, lines2
    # Tesseract can skip a line at full size, above all very tall text (a 300 dpi title),
    # and still read it cleanly at 40% size. Those lines are merged in at the end.
    reduced, reduced_lines = _reduced_reading(page, languages)
    unsure: list[str] = []
    # Persian and Urdu write 4, 5 and 6 differently, so the number reader is Arabic only.
    langs = set(languages.split("+"))
    if "ara" in langs and not langs & {"fas", "urd"}:
        skipped = [b for b in reduced_lines if not _covered(b, lines)]
        numbers = find_numbers(page, lines)
        skipped_numbers = find_numbers(page, skipped)
        if numbers or skipped_numbers:
            page = repaint(page, numbers + skipped_numbers)
            words, lines = _tesseract(page, languages)
        if skipped_numbers:
            reduced = apply_numbers(_reduced_reading(page, languages)[0], skipped_numbers)
        words = apply_numbers(words, numbers + [n for n in skipped_numbers if _covered(n.box, lines)])
        if len(langs) > 1 and any(ARABIC_RE.search(w.text) for w in words) and suspicious(words):
            words = prefer_arabic(words, _tesseract(page, "ara")[0])
        unsure = unsure_numbers(words)
    text, tables = assemble(words, md_table)
    # lines already read at full size only serve as anchors for the ones that were skipped
    text = _add_missed_lines(text, _line_list(reduced, lines))
    return OcrPage(normalize_text(text), tables, unsure)


def _reduced_reading(page, languages: str):
    """The page read at 40% size, with boxes in full-size coordinates."""
    small = page.resize((max(1, int(page.width * LARGE_TEXT_SCALE)),
                         max(1, int(page.height * LARGE_TEXT_SCALE))))
    words, lines = _tesseract(small, languages)

    def full(box):
        return tuple(round(v / LARGE_TEXT_SCALE) for v in box)

    for w in words:
        w.box = full(w.box)
    return words, [full(b) for b in lines]


def _covered(box, lines) -> bool:
    """Whether the middle of a box lies inside one of the text lines."""
    mid = (box[1] + box[3]) / 2
    return any(l[1] < mid < l[3] and l[0] < box[2] and box[0] < l[2] for l in lines)


def ocr_bytes(data: bytes, languages: str) -> OcrPage:
    from PIL import Image, ImageOps
    img = Image.open(io.BytesIO(data))
    img = ImageOps.exif_transpose(img)
    if img.mode not in ("RGB", "L"):
        img = img.convert("RGB")
    # small screenshots read better when enlarged; a slight enlargement would only blur them
    scale = 1500 / max(img.size)
    if scale >= 1.2:
        img = img.resize((int(img.width * scale), int(img.height * scale)), Image.LANCZOS)
    return ocr_image(img, languages)


def _warn_unsure(res: Result, unsure: list[str], page_no: int) -> None:
    if unsure:
        shown = ", ".join(unsure[:10]) + (" ..." if len(unsure) > 10 else "")
        res.warnings.append(f"Page {page_no}: check these scanned numbers, the reading is uncertain: {shown}")


# ---------- converters ----------

def convert_pdf(data: bytes, ocr_mode: str, languages: str, max_pages: int,
                ocr_budget: int | None) -> Result:
    import pymupdf
    res = Result("pdf")
    try:
        doc = pymupdf.open(stream=data, filetype="pdf")
    except Exception as e:  # noqa: BLE001
        raise UnsupportedFile(f"Could not open the PDF ({e}).")
    if doc.needs_pass:
        raise UnsupportedFile("The PDF is password-protected.")
    res.page_count = doc.page_count
    n = min(doc.page_count, max_pages)
    if doc.page_count > max_pages:
        res.truncated = True
        res.warnings.append(f"Only the first {max_pages} of {doc.page_count} pages were read.")
    pdf_path = None
    for i in range(n):
        page = doc[i]
        if ARABIC_RE.search(page.get_text("text")):
            # MuPDF returns right-to-left table cells and numbers in visual order;
            # Poppler's layout mode keeps Arabic in reading order and columns aligned.
            if pdf_path is None:
                pdf_path = _temp_pdf(data)
            md, tables = poppler_page_markdown(pdf_path, i + 1)
            fixes = ligature_fixes(page)
            if fixes:
                md = apply_word_fixes(md, fixes)
                tables = [apply_word_fixes(t, fixes) for t in tables]
        else:
            md, tables = pdf_page_markdown(page)
        use_ocr = ocr_mode == "always" or (ocr_mode == "auto" and text_looks_broken(md))
        if use_ocr and ocr_budget is not None and res.ocr_page_count >= ocr_budget:
            use_ocr = False
            if "OCR budget" not in " ".join(res.warnings):
                res.warnings.append("OCR budget reached; remaining pages use embedded text only.")
        if use_ocr:
            pix = page.get_pixmap(dpi=300)
            from PIL import Image
            img = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
            read = ocr_image(img, languages)
            ocr_text = read.text
            _warn_unsure(res, read.unsure, i + 1)
            res.ocr_page_count += 1
            # keep embedded tables if OCR replaced the text
            if tables and ocr_mode == "auto":
                ocr_text = ocr_text + "\n\n" + "\n\n".join(tables)
                res.table_count += len(tables)
            else:
                res.table_count += len(read.tables)
            md = ocr_text
        else:
            res.table_count += len(tables)
        res.pages.append({"page": i + 1, "markdown": md, "ocr": use_ocr})
    if pdf_path:
        import os
        os.unlink(pdf_path)
    res.markdown = "\n\n".join(
        f"<!-- page {p['page']} -->\n{p['markdown']}" if n > 1 else p["markdown"] for p in res.pages)
    return res


ALEFS = set("اأإآ")
LAM = "ل"


def ligature_fixes(page) -> dict[str, str]:
    """Words whose lam-alef ligature (لا لأ لإ لآ) came out of the PDF reversed.

    Many Arabic PDFs map the ligature glyph to alef + a zero-width lam (or the other way
    round), so text tools print خالل for خلال and اإليرادات for الإيرادات. The glyph
    positions show which pairs came from one ligature, so only those are swapped.
    Returns {wrong word: fixed word} for this page.
    """
    fixes: dict[str, str] = {}
    try:
        raw = page.get_text("rawdict")
    except Exception:  # noqa: BLE001
        return fixes
    for b in raw.get("blocks", []):
        for l in b.get("lines", []):
            chars = [c for s in l.get("spans", []) for c in s.get("chars", [])]
            word: list[dict] = []
            for c in chars + [{"c": " ", "bbox": (0, 0, 0, 0)}]:
                # PDFs often omit the space between a word and a number or English text
                if c["c"].isspace() or c["c"].isdigit() or LATIN_RE.match(c["c"]):
                    if word:
                        _fix_word(word, fixes)
                    word = []
                else:
                    word.append(c)
    return fixes


def _fix_word(word: list[dict], fixes: dict[str, str]) -> None:
    text = [c["c"] for c in word]
    changed = False
    i = 0
    while i < len(word) - 1:
        a, b = word[i], word[i + 1]
        pair = {a["c"], b["c"]}
        if LAM in pair and pair & ALEFS and len(pair) == 2:
            zero = any(abs(c["bbox"][2] - c["bbox"][0]) < 0.01 for c in (a, b))
            if zero and text[i] in ALEFS:  # alef printed first: swap to lam + alef
                text[i], text[i + 1] = text[i + 1], text[i]
                changed = True
                i += 2
                continue
        i += 1
    if changed:
        wrong = normalize_text("".join(c["c"] for c in word))
        right = normalize_text("".join(text))
        if wrong and wrong != right:
            fixes[wrong] = right


def apply_word_fixes(text: str, fixes: dict[str, str]) -> str:
    if not fixes:
        return text
    pattern = re.compile(r"(?<!\w)(" + "|".join(map(re.escape, sorted(fixes, key=len, reverse=True))) + r")(?!\w)")
    return pattern.sub(lambda m: fixes[m.group(1)], text)


def _temp_pdf(data: bytes) -> str:
    import tempfile
    f = tempfile.NamedTemporaryFile(suffix=".pdf", delete=False)
    f.write(data)
    f.close()
    return f.name


COL_GAP_RE = re.compile(r"\s{3,}")


def poppler_page_markdown(path: str, page_no: int) -> tuple[str, list[str]]:
    import subprocess
    out = subprocess.run(["pdftotext", "-layout", "-enc", "UTF-8", "-f", str(page_no), "-l", str(page_no),
                          path, "-"], capture_output=True, timeout=120)
    if out.returncode != 0:
        raise UnsupportedFile("Could not read the PDF text.")
    return layout_to_markdown(out.stdout.decode("utf-8", "replace"))


# Poppler wraps left-to-right runs inside a right-to-left line in LRE ... PDF marks and
# writes each run as it looks on the page, so punctuation at its edges is misplaced:
# "الفقرة 1: حققت" comes out as "الفقرة <LRE> :1<PDF>حققت".
LTR_RUN_RE = re.compile("\u202a([^\u202a-\u202e]*)\u202c")
RUN_EDGES_RE = re.compile(r"^([\s.,:;!?،؛؟()\[\]{}]*)(.*?)([\s.,:;!?،؛؟()\[\]{}]*)$", re.S)
OPENING = str.maketrans(")]}", "([{")
CLOSING = str.maketrans("([{", ")]}")
VISUAL_PERCENT_RE = re.compile(r"^([%٪])([0-9٠-٩][0-9٠-٩.,٬٫]*)(-?)$")


def _face_core(edge: str, toward, away) -> str:
    """Brackets touching the core enclose it; those past a space belong to the other side.

    PDFs differ on whether a mirrored bracket is stored as drawn or as typed, so the
    direction is set from its position. `edge` is ordered from the core outwards.
    """
    n = next((i for i, c in enumerate(edge) if c.isspace()), len(edge))
    return edge[:n].translate(toward) + edge[n:].translate(away)


def _logical_run(m: re.Match) -> str:
    run = m.group(1)
    lead, core, tail = RUN_EDGES_RE.match(run).groups()
    if not core:
        return run[::-1]
    # %8.5 and %5- are how 8.5% and -5% are drawn inside Arabic text
    core = VISUAL_PERCENT_RE.sub(r"\3\2\1", core)
    if tail.strip() and not tail[0].isspace() and tail[0] not in "()[]{}":
        # Punctuation directly after the run ("Acme Inc.") was laid out left to right
        # already. When it belongs to the Arabic before the run, a space comes first.
        before, after = run[:len(run) - len(run.lstrip())], run[len(run.rstrip()):]
        return after + lead.strip() + core + tail.strip() + before
    return (_face_core(tail, OPENING, CLOSING)[::-1] + core
            + _face_core(lead[::-1], CLOSING, OPENING))


def fix_ltr_runs(line: str) -> str:
    """Put punctuation around numbers and English words in an Arabic line in reading order."""
    body = line.strip()
    # Lines with wide gaps may be table rows, whose column spacing must not move.
    if not body.startswith("\u202b") or COL_GAP_RE.search(BIDI_CONTROLS_RE.sub("", body).strip()):
        return line
    return LTR_RUN_RE.sub(_logical_run, body)


def layout_to_markdown(text: str) -> tuple[str, list[str]]:
    """Turn column-aligned text into paragraphs plus Markdown tables.

    A run of 3+ lines that split into the same number (2+) of short columns,
    allowing single blank lines between rows, becomes a table.
    """
    text = text.replace("\f", "")
    lines = [fix_ltr_runs(l.rstrip()) for l in text.split("\n")]

    def blank(l: str) -> bool:
        return not BIDI_CONTROLS_RE.sub("", l).strip()

    cells = [None if blank(l) else [c.strip() for c in COL_GAP_RE.split(l.strip())] for l in lines]

    blocks: list[tuple[str, object]] = []  # ("p", [lines]) or ("t", [rows])
    i = 0
    while i < len(lines):
        c = cells[i]
        if c and len(c) >= 2:
            rows, j, gap = [c], i + 1, 0
            while j < len(lines):
                cj = cells[j]
                if cj is None:
                    gap += 1
                    if gap > 1:
                        break
                elif len(cj) == len(c):
                    rows.append(cj)
                    gap = 0
                else:
                    break
                j += 1
            avg = sum(len(x) for r in rows for x in r) / max(1, sum(len(r) for r in rows))
            if len(rows) >= 3 and avg <= 40:
                blocks.append(("t", rows))
                i = j
                continue
        if c is None:
            blocks.append(("p", []))
        else:
            line = " ".join(x for x in c if x)
            if blocks and blocks[-1][0] == "p":
                blocks[-1][1].append(line)
            else:
                blocks.append(("p", [line]))
        i += 1

    parts, tables = [], []
    for kind, val in blocks:
        if kind == "t":
            md = md_table(val)
            if md:
                parts.append(md)
                tables.append(md)
        elif val:
            parts.append(normalize_text("\n".join(val)))
    return "\n\n".join(p for p in parts if p), tables


def pdf_page_markdown(page) -> tuple[str, list[str]]:
    """Text blocks in reading order, with detected tables rendered as Markdown."""
    tables_md, boxes = [], []
    try:
        found = page.find_tables()
        for t in found.tables:
            rows = t.extract()
            if len(rows) >= 2 and max(len(r) for r in rows) >= 2:
                md = md_table(rows)
                if md:
                    tables_md.append(md)
                    boxes.append(t.bbox)
    except Exception:  # noqa: BLE001 - table detection is best effort
        pass

    def inside(b):
        x0, y0, x1, y1 = b
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        return any(bx0 <= cx <= bx1 and by0 <= cy <= by1 for bx0, by0, bx1, by1 in boxes)

    parts: list[tuple[float, str]] = []
    data = page.get_text("dict", sort=True)
    sizes = [s["size"] for b in data["blocks"] if b.get("type") == 0
             for l in b["lines"] for s in l["spans"] if s["text"].strip()]
    body = sorted(sizes)[len(sizes) // 2] if sizes else 0
    for b in data["blocks"]:
        if b.get("type") != 0 or inside(b["bbox"]):
            continue
        lines = []
        for l in b["lines"]:
            t = "".join(s["text"] for s in l["spans"])
            if t.strip():
                lines.append(t)
        if not lines:
            continue
        text = normalize_text("\n".join(lines))
        if not text:
            continue
        bsize = max(s["size"] for l in b["lines"] for s in l["spans"])
        if body and bsize >= body * 1.35 and len(text) < 150 and "\n" not in text:
            text = ("# " if bsize >= body * 1.8 else "## ") + text
        parts.append((b["bbox"][1], text))
    for md, box in zip(tables_md, boxes):
        parts.append((box[1], md))
    parts.sort(key=lambda p: p[0])
    return "\n\n".join(p[1] for p in parts), tables_md


def convert_docx(data: bytes) -> Result:
    import docx
    from docx.table import Table
    from docx.text.paragraph import Paragraph
    res = Result("docx")
    d = docx.Document(io.BytesIO(data))
    out = []
    for el in d.element.body.iterchildren():
        tag = el.tag.rsplit("}", 1)[-1]
        if tag == "p":
            p = Paragraph(el, d)
            text = normalize_text(p.text)
            if not text:
                continue
            style = (p.style.name or "").lower() if p.style is not None else ""
            m = re.match(r"heading (\d)", style)
            if m:
                text = "#" * min(int(m.group(1)), 6) + " " + text
            elif style == "title":
                text = "# " + text
            elif "list" in style:
                text = ("1. " if "number" in style else "- ") + text
            out.append(text)
        elif tag == "tbl":
            t = Table(el, d)
            rows = [[c.text for c in r.cells] for r in t.rows]
            md = md_table(dedupe_merged(rows))
            if md:
                out.append(md)
                res.table_count += 1
    res.markdown = "\n\n".join(out)
    res.page_count = 1
    return res


def dedupe_merged(rows: list[list[str]]) -> list[list[str]]:
    """python-docx repeats merged cells; blank the repeats so tables read cleanly."""
    out = []
    for r in rows:
        nr, prev = [], None
        for c in r:
            nr.append("" if c == prev and c else c)
            prev = c
        out.append(nr)
    return out


def convert_xlsx(data: bytes, max_rows: int = 2000) -> Result:
    import openpyxl
    res = Result("xlsx")
    wb = openpyxl.load_workbook(io.BytesIO(data), read_only=True, data_only=True)
    out = []
    for ws in wb.worksheets:
        rows = []
        for i, r in enumerate(ws.iter_rows(values_only=True)):
            if i >= max_rows:
                res.truncated = True
                res.warnings.append(f"Sheet '{ws.title}' cut at {max_rows} rows.")
                break
            rows.append(list(r))
        md = md_table(rows)
        if md:
            out.append(f"## {ws.title}\n\n{md}")
            res.table_count += 1
    res.page_count = len(wb.worksheets)
    res.markdown = "\n\n".join(out)
    return res


def convert_pptx(data: bytes) -> Result:
    from pptx import Presentation
    res = Result("pptx")
    prs = Presentation(io.BytesIO(data))
    out = []
    for n, slide in enumerate(prs.slides, 1):
        parts = [f"## Slide {n}"]
        shapes = sorted(slide.shapes, key=lambda s: ((s.top or 0), (s.left or 0)))
        for sh in shapes:
            if sh.has_text_frame:
                t = normalize_text(sh.text_frame.text)
                if t:
                    parts.append(t)
            if getattr(sh, "has_table", False) and sh.has_table:
                rows = [[c.text for c in r.cells] for r in sh.table.rows]
                md = md_table(rows)
                if md:
                    parts.append(md)
                    res.table_count += 1
        if slide.has_notes_slide:
            notes = normalize_text(slide.notes_slide.notes_text_frame.text)
            if notes:
                parts.append(f"> Notes: {notes}")
        out.append("\n\n".join(parts))
        res.pages.append({"page": n, "markdown": "\n\n".join(parts[1:]), "ocr": False})
    res.page_count = len(prs.slides)
    res.markdown = "\n\n".join(out)
    return res


def convert_csv(data: bytes) -> Result:
    res = Result("csv")
    text = decode_text(data)
    try:
        dialect = csv.Sniffer().sniff(text[:4096], delimiters=",;\t|")
    except csv.Error:
        dialect = csv.excel
    rows = list(csv.reader(io.StringIO(text), dialect))
    if len(rows) > 2000:
        rows = rows[:2000]
        res.truncated = True
        res.warnings.append("CSV cut at 2000 rows.")
    res.markdown = md_table(rows)
    res.table_count = 1 if res.markdown else 0
    res.page_count = 1
    return res


def decode_text(data: bytes) -> str:
    for enc in ("utf-8-sig", "cp1256", "latin-1"):
        try:
            return data.decode(enc)
        except UnicodeDecodeError:
            continue
    return data.decode("utf-8", "replace")


def convert(data: bytes, file_name: str = "", content_type: str = "", *, ocr_mode: str = "auto",
            languages: str = "ara+eng", max_pages: int = 200, ocr_budget: int | None = None) -> Result:
    kind = detect_type(data, file_name, content_type)
    if kind == "pdf":
        return convert_pdf(data, ocr_mode, languages, max_pages, ocr_budget)
    if kind == "docx":
        return convert_docx(data)
    if kind == "xlsx":
        return convert_xlsx(data)
    if kind == "pptx":
        return convert_pptx(data)
    if kind == "csv":
        return convert_csv(data)
    if kind == "image":
        res = Result("image", page_count=1)
        if ocr_mode == "never":
            res.warnings.append("Image skipped because OCR is turned off.")
            return res
        if ocr_budget is not None and ocr_budget < 1:
            res.warnings.append("OCR budget reached; image not read.")
            return res
        read = ocr_bytes(data, languages)
        res.markdown = read.text
        res.table_count = len(read.tables)
        _warn_unsure(res, read.unsure, 1)
        res.ocr_page_count = 1
        res.pages.append({"page": 1, "markdown": res.markdown, "ocr": True})
        return res
    res = Result("text", page_count=1)
    res.markdown = normalize_text(decode_text(data))
    return res
