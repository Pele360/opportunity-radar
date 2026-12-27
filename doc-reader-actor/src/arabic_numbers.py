"""Read the numbers in scanned Arabic lines.

Tesseract's Arabic models rarely recognise the digits ٠-٩ (٥٧٨ comes out as "OVA"), so a
small dedicated network finds and reads the numbers in each text line. The numbers are then
repainted as Western digits, which Tesseract segments correctly, and the network's reading
is put back in place of whatever Tesseract made of them.

The model (models/arabic_numbers.onnx) was trained only on synthetic lines rendered from
free fonts; tools/arabic-ocr has the training code.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from functools import lru_cache
from itertools import groupby
from pathlib import Path

HEIGHT = 32
STRIDE = 2
# A = an Arabic word, L = a Latin word; both are only landmarks around the numbers
CHARS = "٠١٢٣٤٥٦٧٨٩0123456789.,٫٬%٪/-:AL "
MODEL = Path(__file__).resolve().parent / "models" / "arabic_numbers.onnx"
MIN_CONFIDENCE = 0.5
NUMBER_RE = re.compile(r"^[%٪]?\d+(?:[.,٫٬/:-]\d+)*[%٪]?$")
TO_WESTERN = str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789")


@dataclass
class Number:
    text: str
    box: tuple[int, int, int, int]  # x0, y0, x1, y1 on the page
    confidence: float


@lru_cache(maxsize=1)
def _session():
    import onnxruntime as ort
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 1
    return ort.InferenceSession(str(MODEL), opts, providers=["CPUExecutionProvider"])


def _prepare(img):
    import numpy as np
    from PIL import Image
    width = max(16, round(img.width * HEIGHT / img.height))
    a = np.asarray(img.resize((width, HEIGHT), Image.BILINEAR)).astype(np.float32)
    lo, hi = np.percentile(a, 1), np.percentile(a, 95)
    a = ((hi - a) / max(hi - lo, 20)).clip(-0.2, 1.2)
    return np.pad(a, ((0, 0), (0, a.shape[1] % 2)))


def read_line(img) -> list[tuple[str, list[float], float]]:
    """Tokens of one line, left to right as printed: (text, centre of each character, confidence)."""
    import numpy as np
    logits = _session().run(None, {"x": _prepare(img)[None, None].astype(np.float32)})[0][0]
    p = np.exp(logits - logits.max(0))
    p /= p.sum(0)
    best = p.argmax(0)
    scale = img.width / (p.shape[1] * STRIDE) * STRIDE
    chars, prev, start = [], 0, 0
    for t in range(len(best) + 1):
        c = best[t] if t < len(best) else 0
        if c != prev:
            if prev:
                chars.append((CHARS[prev - 1], (start + t) / 2 * scale, float(p[prev, start:t].max())))
            start, prev = t, c
    tokens, cur = [], []
    for c in chars + [(" ", 0, 1)]:
        if c[0] == " ":
            # a number printed tight against a word: "A٣٤٠" is a word, then ٣٤٠
            for word, part in groupby(cur, key=lambda x: x[0] in "AL"):
                part = list(part)
                tokens.append(("".join(x[0] for x in part), [x[1] for x in part], min(x[2] for x in part)))
            cur = []
        else:
            cur.append(c)
    return tokens


def logical_number(text: str) -> str:
    """The printed order of a percentage in Arabic text (٪١٢) to reading order (١٢٪)."""
    m = re.match(r"^([%٪])(.*\d.*)$", text)
    return m.group(2) + m.group(1) if m else text


def _components(line) -> list[tuple[int, int, int, int]]:
    """Boxes (x0, y0, x1, y1) of the connected ink shapes in a line image."""
    import numpy as np
    a = np.asarray(line).astype(float)
    lo, hi = np.percentile(a, 1), np.percentile(a, 95)
    ink = set(zip(*(v.tolist() for v in np.nonzero(a < (lo + hi) / 2))))
    boxes = []
    while ink:
        todo = [ink.pop()]
        y0 = y1 = todo[0][0]
        x0 = x1 = todo[0][1]
        while todo:
            y, x = todo.pop()
            y0, y1, x0, x1 = min(y0, y), max(y1, y), min(x0, x), max(x1, x)
            for q in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1),
                      (y - 1, x - 1), (y - 1, x + 1), (y + 1, x - 1), (y + 1, x + 1)):
                if q in ink:
                    ink.remove(q)
                    todo.append(q)
        boxes.append((x0, y0, x1 + 1, y1 + 1))
    return boxes


def _check_marks(text: str, centres: list[float], shapes: list[tuple[int, int, int, int]]):
    """Settle small marks by where their ink sits.

    A full stop after the number is printed to its left, on the baseline, and looks like a
    leading ٠, which floats at mid height. A decimal mark is a small low stroke between digits.
    """
    tall = [s for s in shapes if s[3] - s[1] > 0.6 * max(q[3] - q[1] for q in shapes)]
    top, bottom = min(s[1] for s in tall), max(s[3] for s in tall)
    height = bottom - top

    def small(s):
        return 0.08 * height < s[3] - s[1] < 0.55 * height

    def nearest(x):
        near = min(shapes, key=lambda s: abs((s[0] + s[2]) / 2 - x))
        return near if near[0] - 0.2 * height <= x <= near[2] + 0.2 * height else None

    if len(text) > 1 and text[0] == "٠" and text[1].isdigit():
        s = nearest(centres[0])
        if s and small(s) and (s[1] + s[3]) / 2 > top + 0.6 * height:
            text, centres = text[1:], centres[1:]
            shapes = [q for q in shapes if q != s]
    # without the percent sign, whose dots are small marks too
    digits = [(c, x) for c, x in zip(text, centres) if c not in "%٪"]
    if len(digits) > 1 and all("٠" <= c <= "٩" for c, _ in digits):
        # character centres are approximate, so reach a little further where no percent sign is
        lo = digits[0][1] - (0.2 if text[0] in "%٪" else 0.45) * height
        hi = digits[-1][1] + (0.2 if text[-1] in "%٪" else 0.45) * height
        inner = [s for s in shapes if lo < (s[0] + s[2]) / 2 < hi]
        dots = [s for s in inner if small(s)]
        whole = [s for s in inner if s[3] - s[1] > 0.6 * height]
        zeros = sum(c == "٠" for c, _ in digits)
        # only when every digit is one whole shape: pieces of a faded digit look like marks
        marks = [s for s in dots if s[1] > top + 0.5 * height and s[3] > top + 0.9 * height
                 and digits[0][1] < (s[0] + s[2]) / 2 < digits[-1][1]]
        if len(whole) != len(digits) - zeros or len(dots) != zeros + 1:
            marks = []
        if len(marks) == 1:
            x = (marks[0][0] + marks[0][2]) / 2
            i = sum(c < x for c in centres)
            text = text[:i] + "٫" + text[i:]
            centres = centres[:i] + [x] + centres[i:]
    return text, centres, shapes


def _segments(line, h: int) -> list[tuple[int, int]]:
    """Spans of a line separated by gaps too wide to be word spaces, such as table columns."""
    import numpy as np
    a = np.asarray(line).astype(float)
    lo, hi = np.percentile(a, 1), np.percentile(a, 95)
    cols = np.nonzero((a < (lo + hi) / 2).any(0))[0].tolist()
    spans: list[list[int]] = []
    for x in cols:
        if spans and x - spans[-1][1] < 1.2 * h:
            spans[-1][1] = x + 1
        else:
            spans.append([x, x + 1])
    pad = round(0.15 * h)
    return [(max(0, x0 - pad), min(line.width, x1 + pad)) for x0, x1 in spans if x1 - x0 > 3]


def find_numbers(gray, line_boxes: list[tuple[int, int, int, int]]) -> list[Number]:
    found = []
    for x0, y0, x1, y1 in line_boxes:
        h = y1 - y0
        if h < 8 or x1 - x0 < 4 or h > gray.height / 4:
            continue
        pad = round(h * 0.08)
        X0, Y0 = max(0, x0 - 2 * pad), max(0, y0 - pad)
        X1, Y1 = min(gray.width, x1 + 2 * pad), min(gray.height, y1 + pad)
        line = gray.crop((X0, Y0, X1, Y1))
        for s0, s1 in _segments(line, h):
            found += _numbers_in(line.crop((s0, 0, s1, line.height)), h, X0 + s0, Y0, Y1)
    return found


def _numbers_in(line, h: int, X0: int, Y0: int, Y1: int) -> list[Number]:
    found = []
    tokens = read_line(line)
    # Western digits are left to Tesseract unless the text around them is Arabic
    arabic = sum(t[0].count("A") for t in tokens) > sum(t[0].count("L") for t in tokens)
    shapes = None
    for text, centres, conf in tokens:
        eastern = any("٠" <= c <= "٩" for c in text)
        if conf < MIN_CONFIDENCE or not NUMBER_RE.match(text) or not (eastern or arabic):
            continue
        if shapes is None:
            shapes = [s for s in _components(line) if s[3] - s[1] > 0.04 * h]
        a, b = centres[0], centres[-1]
        # half a character beyond the first and last character centres
        half = max((b - a) / max(1, len(text) - 1) / 2, h * 0.08)
        mine = [s for s in shapes if s[2] > a - half * 0.6 and s[0] < b + half * 0.6]
        if not mine or max(s[2] for s in mine) - min(s[0] for s in mine) > (b - a) + 6 * half + h * 0.6:
            continue  # nothing there, or glued to a neighbouring word: leave the line as it is
        if eastern:
            text, centres, mine = _check_marks(text, centres, mine)
        left, right = min(s[0] for s in mine), max(s[2] for s in mine)
        found.append(Number(logical_number(text), (X0 + left, Y0, X0 + right, Y1), conf))
    return found


def repaint(gray, numbers: list[Number]):
    """A copy of the page with each number redrawn in plain Western digits."""
    import numpy as np
    from PIL import ImageDraw, ImageFont
    out = gray.copy()
    draw = ImageDraw.Draw(out)
    for n in numbers:
        x0, y0, x1, y1 = n.box
        paper = int(np.percentile(np.asarray(gray.crop((x0, y0, max(x1, x0 + 1), y1))), 92))
        draw.rectangle((x0 - 1, y0, x1, y1), fill=paper)
        label = re.sub(r"\D", "", n.text.translate(TO_WESTERN))
        h = y1 - y0
        size = max(8, int(h * 0.62))
        font = ImageFont.load_default(size)
        while size > 8 and draw.textlength(label, font=font) > max(x1 - x0, 1) * 1.05:
            size -= 1
            font = ImageFont.load_default(size)
        draw.text(((x0 + x1) / 2, y0 + h * 0.72), label, font=font, fill=0, anchor="ms")
    return out
