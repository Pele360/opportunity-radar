"""Turn Tesseract's word boxes into text lines and Markdown tables."""
from __future__ import annotations

import re
from dataclasses import dataclass
from statistics import median

DIGIT_RE = re.compile(r"\d")
ARABIC_LETTER_RE = re.compile(r"[\u0621-\u064a]")
SUSPICIOUS_CONF = 88.0
SURE_NUMBER = 0.9


@dataclass
class Word:
    text: str
    conf: float
    box: tuple[int, int, int, int]  # x0, y0, x1, y1
    line: tuple[int, int, int]      # block, paragraph, line
    number_conf: float = 0.0        # how sure the number reader was, 0 when it did not read this


def parse_tsv(tsv: str) -> tuple[list[Word], list[tuple[int, int, int, int]]]:
    """Words in reading order, and the box of every text line."""
    words, lines = [], []
    for row in tsv.splitlines()[1:]:
        c = row.split("\t")
        if len(c) < 12:
            continue
        x, y, w, h = (int(v) for v in c[6:10])
        if c[0] == "4":
            lines.append((x, y, x + w, y + h))
        elif c[0] == "5" and c[11].strip() and float(c[10]) >= 0:
            words.append(Word(c[11].strip(), float(c[10]), (x, y, x + w, y + h),
                              (int(c[2]), int(c[3]), int(c[4]))))
    return words, lines


def _height(w: Word) -> int:
    return w.box[3] - w.box[1]


def _rows(words: list[Word]) -> list[list[Word]]:
    """Group words that sit on the same printed row, across Tesseract's blocks."""
    rows: list[list[Word]] = []
    for w in sorted(words, key=lambda w: (w.box[1] + w.box[3]) / 2):
        mid = (w.box[1] + w.box[3]) / 2
        if rows:
            last = rows[-1]
            centre = sum((v.box[1] + v.box[3]) / 2 for v in last) / len(last)
            if abs(mid - centre) < 0.5 * median(_height(v) for v in last + [w]):
                last.append(w)
                continue
        rows.append([w])
    return rows


def _cells(row: list[Word], gap: float) -> list[list[Word]]:
    cells: list[list[Word]] = []
    right = 0
    for w in sorted(row, key=lambda w: w.box[0]):
        if cells and w.box[0] - right < gap:
            cells[-1].append(w)
            right = max(right, w.box[2])
        else:
            cells.append([w])
            right = w.box[2]
    return cells


def _span(cell: list[Word]) -> tuple[int, int]:
    return min(w.box[0] for w in cell), max(w.box[2] for w in cell)


def find_tables(words: list[Word]) -> list[tuple[list[Word], list[list[str]]]]:
    """Tables as (words used, rows of cell text).

    Deliberately strict, so ordinary columns of prose are left alone: 3+ consecutive rows
    with the same 2+ aligned columns, short cells, and at least one column of figures.
    """
    if not words:
        return []
    order = {id(w): i for i, w in enumerate(words)}
    gap = 1.6 * median(_height(w) for w in words)
    rows = [_cells(r, gap) for r in _rows(words)]
    tables, i = [], 0
    while i < len(rows):
        n, j = len(rows[i]), i + 1
        if n >= 2:
            spans = [_span(c) for c in rows[i]]
            while j < len(rows) and len(rows[j]) == n:
                nxt = [_span(c) for c in rows[j]]
                if any(b[0] > a[1] or b[1] < a[0] for a, b in zip(spans, nxt)):
                    break
                spans = [(min(a[0], b[0]), max(a[1], b[1])) for a, b in zip(spans, nxt)]
                if any(a[1] >= b[0] for a, b in zip(spans, spans[1:])):
                    break
                j += 1
            grid = rows[i:j]
            text = [[" ".join(w.text for w in sorted(c, key=lambda w: order[id(w)])) for c in r] for r in grid]
            figures = [sum(bool(DIGIT_RE.search(r[k])) for r in text[1:]) / max(1, len(text) - 1)
                       for k in range(n)]
            short = all(len(c) <= 45 for r in text for c in r)
            if len(grid) >= 3 and short and max(figures) >= 0.6:
                # an Arabic label column on the right means the table reads right to left
                if figures[-1] < figures[0] and any(ARABIC_LETTER_RE.search(r[-1]) for r in text):
                    text = [r[::-1] for r in text]
                tables.append(([w for r in grid for c in r for w in c], text))
                i = j
                continue
        i += 1
    return tables


def apply_numbers(words: list[Word], numbers) -> list[Word]:
    """Put the number reader's text in place of the words Tesseract saw there."""
    out = list(words)
    for n in numbers:
        x0, y0, x1, y1 = n.box
        hits = []
        for w in out:
            wx0, wy0, wx1, wy1 = w.box
            over = min(x1, wx1) - max(x0, wx0)
            if min(y1, wy1) - max(y0, wy0) > 0.4 * min(y1 - y0, wy1 - wy0) and \
                    over > 0.5 * min(x1 - x0, wx1 - wx0):
                hits.append(w)
        if not hits:
            _insert(out, n)
            continue
        main = max(hits, key=lambda w: min(x1, w.box[2]) - max(x0, w.box[0]))
        body = re.search(r"[\d٠-٩](?:.*[\d٠-٩])?", main.text)
        if not body:  # misread as letters: keep only the punctuation around them
            body = re.search(r"\w(?:.*\w)?", main.text)
        rest = (main.text[:body.start()], main.text[body.end():]) if body else ("", "")
        keep = [re.sub(r"[^.,:;،؛()\[\]]", "", r) for r in rest]
        if ARABIC_LETTER_RE.search(main.text) and main.box[2] - main.box[0] > 1.6 * (x1 - x0):
            # one Tesseract word covers the number and a neighbouring Arabic word
            keep = [rest[0], rest[1]] if DIGIT_RE.search(main.text) else [main.text + " ", ""]
        new = Word(keep[0] + n.text + keep[1], 100 * n.confidence, main.box, main.line, n.confidence)
        inside = {id(w) for w in hits if w is not main
                  and min(x1, w.box[2]) - max(x0, w.box[0]) > 0.6 * (w.box[2] - w.box[0])}
        out = [new if w is main else w for w in out if id(w) not in inside]
    return out


def suspicious(words: list[Word]) -> set[int]:
    """Positions of words that are probably misread Arabic: short uncertain Latin or symbols,
    or digits in an Arabic line where the number reader saw no number."""
    arabic = {w.line for w in words if ARABIC_LETTER_RE.search(w.text)}
    return {i for i, w in enumerate(words) if not w.number_conf and (
        (w.conf < SUSPICIOUS_CONF and not ARABIC_LETTER_RE.search(w.text)
         and re.search(r"[^\W\d_]|[<>«»{}|\\~=]", w.text))
        or (w.line in arabic and DIGIT_RE.search(w.text)))}


def prefer_arabic(words: list[Word], arabic: list[Word]) -> list[Word]:
    """Replace suspicious words with an Arabic-only reading of the same spot when it is surer.

    One Arabic word can also have been broken into pieces, which are then replaced together."""
    out: list[Word | None] = list(words)
    for i in sorted(suspicious(words)):
        w = out[i]
        if w is None:
            continue
        if re.fullmatch(r"[1I][5S][0O]", w.text.strip(".,،")):
            # "ISO" in an Arabic line; the number reader saw no number here
            out[i] = Word(re.sub(r"[1I][5S][0O]", "ISO", w.text), w.conf, w.box, w.line)
            continue
        best = max(arabic, key=lambda a: _inside(w, a), default=None)
        if not best or _inside(w, best) < 0.7 or not re.fullmatch(r"[\u0621-\u0652]{2,}[.,،:؛]?", best.text):
            continue
        pieces = [k for k, v in enumerate(out) if v and v.line == w.line and _inside(v, best) >= 0.7]
        covered = sum(out[k].box[2] - out[k].box[0] for k in pieces) / (best.box[2] - best.box[0])
        surer = 0 if DIGIT_RE.search(w.text) else 3
        if covered < 0.6 or any(out[k].number_conf for k in pieces) or best.conf <= w.conf + surer:
            continue
        for k in pieces:
            out[k] = None
        out[pieces[0]] = Word(best.text, best.conf, best.box, w.line)
    return [w for w in out if w]


def _inside(a: Word, b: Word) -> float:
    """The share of a's box that lies in b's."""
    w = min(a.box[2], b.box[2]) - max(a.box[0], b.box[0])
    h = min(a.box[3], b.box[3]) - max(a.box[1], b.box[1])
    return w * h / max((a.box[2] - a.box[0]) * (a.box[3] - a.box[1]), 1) if w > 0 and h > 0 else 0.0


def _insert(words: list[Word], n) -> None:
    """Tesseract saw nothing where the number is: add it after its right-hand neighbour."""
    x0, y0, x1, y1 = n.box
    row = [w for w in words if min(y1, w.box[3]) - max(y0, w.box[1]) > 0.5 * min(y1 - y0, _height(w))]
    right = [w for w in row if w.box[0] >= x1 - 3]
    if right:
        near = min(right, key=lambda w: w.box[0])
        words.insert(words.index(near) + 1, Word(n.text, 100 * n.confidence, n.box, near.line, n.confidence))
    elif row:
        near = max(row, key=lambda w: w.box[2])
        words.insert(words.index(near), Word(n.text, 100 * n.confidence, n.box, near.line, n.confidence))
    else:
        words.append(Word(n.text, 100 * n.confidence, n.box, (10**6 + y0, 0, 0), n.confidence))


def unsure_numbers(words: list[Word]) -> list[str]:
    """Numbers in Arabic lines that the number reader missed or was not sure about."""
    arabic = {w.line for w in words if ARABIC_LETTER_RE.search(w.text)}
    return [w.text for w in words if w.line in arabic and DIGIT_RE.search(w.text)
            and w.number_conf < SURE_NUMBER]


def assemble(words: list[Word], render_table) -> tuple[str, list[str]]:
    """Text in reading order, with tables rendered in place."""
    tables = find_tables(words)
    owner = {id(w): k for k, (used, _) in enumerate(tables) for w in used}
    rendered = [render_table(rows) for _, rows in tables]
    lines: list[str] = []
    done, current, line_id = set(), [], None

    def flush():
        if current:
            lines.append(" ".join(current))
            current.clear()

    for w in words:
        k = owner.get(id(w))
        if k is not None:
            if k not in done:
                flush()
                lines += ["", rendered[k], ""]
                done.add(k)
            line_id = None
            continue
        if w.line != line_id:
            flush()
            if line_id is not None and w.line[:2] != line_id[:2]:
                lines.append("")
            line_id = w.line
        current.append(w.text)
    flush()
    return "\n".join(lines), rendered
