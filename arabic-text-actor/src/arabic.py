"""Arabic text normalization, cleaning and transliteration. Pure Python, no network.

Everything here is deterministic so it can be tested offline and gives the same result on every run.
"""
from __future__ import annotations

import re
import unicodedata

# --- character sets -------------------------------------------------------------------------

# Harakat and other combining marks used in Arabic script (tashkeel), incl. Quranic annotation marks.
DIACRITICS = re.compile(
    "[ؐ-ًؚ-ٰٟۖ-ۜ۟-۪ۨ-ۭ࣓-ࣣ࣡-ࣿ]"
)
TATWEEL = "ـ"
ARABIC_LETTER = re.compile("[ء-غف-يٱ-ۓۺ-ۿ]")
ANY_LETTER = re.compile(r"[^\W\d_]", re.UNICODE)
ARABIC_PUNCT = "،؛؟٪٫٬۔"  # ، ؛ ؟ ٪ ٫ ٬ ۔

ALEF_VARIANTS = str.maketrans({"أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا"})
YA_VARIANTS = str.maketrans({"ى": "ي", "ی": "ي"})  # ى and Persian ی -> ي
KAF_VARIANTS = str.maketrans({"ک": "ك"})  # Persian ک -> ك
TA_MARBUTA = str.maketrans({"ة": "ه"})
HAMZA_CARRIERS = str.maketrans({"ؤ": "و", "ئ": "ي"})

ARABIC_INDIC = "٠١٢٣٤٥٦٧٨٩"
EASTERN_ARABIC_INDIC = "۰۱۲۳۴۵۶۷۸۹"
WESTERN = "0123456789"
TO_WESTERN = str.maketrans(ARABIC_INDIC + EASTERN_ARABIC_INDIC, WESTERN * 2)
TO_ARABIC_INDIC = str.maketrans(WESTERN + EASTERN_ARABIC_INDIC, ARABIC_INDIC * 2)

# Buckwalter transliteration (Tim Buckwalter's scheme, the standard in Arabic NLP). Reversible.
BUCKWALTER = {
    "ء": "'", "آ": "|", "أ": ">", "ؤ": "&", "إ": "<", "ئ": "}",
    "ا": "A", "ب": "b", "ة": "p", "ت": "t", "ث": "v", "ج": "j",
    "ح": "H", "خ": "x", "د": "d", "ذ": "*", "ر": "r", "ز": "z",
    "س": "s", "ش": "$", "ص": "S", "ض": "D", "ط": "T", "ظ": "Z",
    "ع": "E", "غ": "g", "ـ": "_", "ف": "f", "ق": "q", "ك": "k",
    "ل": "l", "م": "m", "ن": "n", "ه": "h", "و": "w", "ى": "Y",
    "ي": "y", "ً": "F", "ٌ": "N", "ٍ": "K", "َ": "a", "ُ": "u",
    "ِ": "i", "ّ": "~", "ْ": "o", "ٰ": "`", "ٱ": "{",
}
BUCKWALTER_REVERSE = {v: k for k, v in BUCKWALTER.items()}

# A readable Latin spelling. Arabic usually omits short vowels, so this is approximate unless the
# text carries diacritics: محمد -> mhmd, مُحَمَّد -> muhammad.
SIMPLE = {
    "ء": "'", "آ": "aa", "أ": "a", "ؤ": "'", "إ": "i", "ئ": "'",
    "ا": "a", "ب": "b", "ة": "a", "ت": "t", "ث": "th", "ج": "j",
    "ح": "h", "خ": "kh", "د": "d", "ذ": "dh", "ر": "r", "ز": "z",
    "س": "s", "ش": "sh", "ص": "s", "ض": "d", "ط": "t", "ظ": "z",
    "ع": "'", "غ": "gh", "ف": "f", "ق": "q", "ك": "k", "ل": "l",
    "م": "m", "ن": "n", "ه": "h", "و": "w", "ى": "a", "ي": "y",
    "َ": "a", "ُ": "u", "ِ": "i", "ً": "an", "ٌ": "un", "ٍ": "in",
    "ٱ": "a", "ک": "k", "ی": "y", "پ": "p", "چ": "ch", "گ": "g",
    "ڤ": "v", "،": ",", "؛": ";", "؟": "?", "۔": ".",
}
SHADDA, SUKUN = "ّ", "ْ"

DIGIT_MODES = ("keep", "western", "arabic-indic")
TRANSLIT_MODES = ("none", "buckwalter", "simple")

DEFAULTS = {
    "texts": [],
    "text": "",
    "removeDiacritics": True,
    "removeTatweel": True,
    "normalizeAlef": True,
    "normalizeYa": True,
    "normalizeTaMarbuta": False,
    "normalizeHamza": False,
    "removePunctuation": False,
    "collapseWhitespace": True,
    "digits": "western",
    "transliteration": "none",
    "maxResults": 1000,
}
MAX_TEXT_CHARS = 100_000


def normalize_input(raw: dict | None) -> dict:
    raw = dict(raw or {})
    opts = {**DEFAULTS, **{k: v for k, v in raw.items() if v is not None}}
    unknown = set(raw) - set(DEFAULTS)
    if unknown:
        raise ValueError(f"unknown input field(s): {', '.join(sorted(unknown))}")

    texts = opts["texts"]
    if isinstance(texts, str):
        texts = [texts]
    if not isinstance(texts, list) or not all(isinstance(t, str) for t in texts):
        raise ValueError("texts must be a list of strings")
    if not isinstance(opts["text"], str):
        raise ValueError("text must be a string")
    texts = [t for t in ([opts["text"]] if opts["text"] else []) + texts]
    if not any(t.strip() for t in texts):
        raise ValueError("give at least one text in 'text' or 'texts'")
    too_long = [i for i, t in enumerate(texts) if len(t) > MAX_TEXT_CHARS]
    if too_long:
        raise ValueError(f"text #{too_long[0] + 1} is longer than {MAX_TEXT_CHARS:,} characters; split it first")
    opts["texts"] = texts

    for key in ("removeDiacritics", "removeTatweel", "normalizeAlef", "normalizeYa", "normalizeTaMarbuta",
                "normalizeHamza", "removePunctuation", "collapseWhitespace"):
        if not isinstance(opts[key], bool):
            raise ValueError(f"{key} must be true or false")
    if opts["digits"] not in DIGIT_MODES:
        raise ValueError(f"digits must be one of {', '.join(DIGIT_MODES)}")
    if opts["transliteration"] not in TRANSLIT_MODES:
        raise ValueError(f"transliteration must be one of {', '.join(TRANSLIT_MODES)}")
    mr = opts["maxResults"]
    if isinstance(mr, bool) or not isinstance(mr, int) or not 1 <= mr <= 10_000:
        raise ValueError("maxResults must be a whole number from 1 to 10000")
    return opts


def count_diacritics(text: str) -> int:
    return len(DIACRITICS.findall(text))


def normalize(text: str, opts: dict) -> str:
    s = unicodedata.normalize("NFC", text)
    if opts["removeDiacritics"]:
        s = DIACRITICS.sub("", s)
    if opts["removeTatweel"]:
        s = s.replace(TATWEEL, "")
    if opts["normalizeAlef"]:
        s = s.translate(ALEF_VARIANTS)
    if opts["normalizeYa"]:
        s = s.translate(YA_VARIANTS).translate(KAF_VARIANTS)
    if opts["normalizeTaMarbuta"]:
        s = s.translate(TA_MARBUTA)
    if opts["normalizeHamza"]:
        s = s.translate(HAMZA_CARRIERS)
    if opts["digits"] == "western":
        s = s.translate(TO_WESTERN)
    elif opts["digits"] == "arabic-indic":
        s = s.translate(TO_ARABIC_INDIC)
    if opts["removePunctuation"]:
        s = "".join(" " if (unicodedata.category(c).startswith("P") or c in ARABIC_PUNCT) else c for c in s)
    if opts["collapseWhitespace"]:
        s = re.sub(r"\s+", " ", s).strip()
    return s


def to_buckwalter(text: str) -> str:
    return "".join(BUCKWALTER.get(c, c) for c in text)


def from_buckwalter(text: str) -> str:
    return "".join(BUCKWALTER_REVERSE.get(c, c) for c in text)


def to_simple(text: str) -> str:
    out: list[str] = []
    last_letter = -1  # index in out of the last Arabic letter, for shadda (which may follow its vowel)
    for c in text:
        if c == SHADDA:
            if last_letter >= 0:
                out.insert(last_letter + 1, out[last_letter])  # doubled consonant
                last_letter = -1
            continue
        if c == SUKUN or c == TATWEEL:
            continue
        if DIACRITICS.match(c) and c not in SIMPLE:
            continue
        latin = SIMPLE.get(c, c)
        out.append(latin)
        if ARABIC_LETTER.match(c):
            last_letter = len(out) - 1
        elif not DIACRITICS.match(c):
            last_letter = -1
    s = "".join(out)
    s = s.translate(TO_WESTERN)
    return re.sub(r"\s+", " ", s).strip()


def stats(original: str, normalized: str) -> dict:
    letters = ANY_LETTER.findall(original)
    arabic = ARABIC_LETTER.findall(original)
    ratio = round(len(arabic) / len(letters), 3) if letters else 0.0
    return {
        "characters": len(original),
        "words": len(normalized.split()),
        "arabicLetterRatio": ratio,
        "isArabic": ratio >= 0.5,
        "diacriticsRemoved": count_diacritics(original) if normalized != original else 0,
    }


def process(text: str, opts: dict) -> dict:
    out = normalize(text, opts)
    row = {"text": text, "normalized": out, **stats(text, out)}
    if not opts["removeDiacritics"]:
        row["diacriticsRemoved"] = 0
    translit = opts["transliteration"]
    if translit == "buckwalter":
        row["transliteration"] = to_buckwalter(out)
    elif translit == "simple":
        row["transliteration"] = to_simple(out)
    else:
        row["transliteration"] = None
    row["transliterationScheme"] = None if translit == "none" else translit
    return row


def build_rows(opts: dict) -> list[dict]:
    rows = []
    for i, t in enumerate(opts["texts"][: opts["maxResults"]], start=1):
        if not t.strip():
            continue
        rows.append({"index": i, **process(t, opts)})
    return rows
