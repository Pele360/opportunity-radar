"""Test vectors for the free Remove Tashkeel browser tool (docs/remove-tashkeel/normalize.js), made by the
Arabic Text Normalizer Apify Actor's tested Python logic (arabic-text-actor/src/arabic.py), so the two
can't drift apart.

    python3 tools/arabic-text/make_vectors.py          # rewrite tools/arabic-text/vectors.json
    python3 tools/arabic-text/make_vectors.py --check  # exit 1 if vectors.json is stale
    node tools/arabic-text/test.mjs                    # check the JS against vectors.json

Readable vectors: real-world texts under every option set (full rows as the Actor outputs them).
Exhaustive vectors: every code point in the Latin, Greek, Cyrillic, Hebrew, Arabic, Arabic Supplement,
Arabic Extended-A, General Punctuation and Arabic Presentation Forms blocks, alone and between Arabic
letters, under each option set, stored as SHA-256 digests (on a mismatch, test.mjs names the block).
Blocks are limited to ones whose characters were all assigned by Unicode 14, so Python and Node builds
with different Unicode versions still agree.
"""
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "arabic-text-actor"))
from src.arabic import DEFAULTS, from_buckwalter, process, to_buckwalter, to_simple  # noqa: E402

OUT = Path(__file__).with_name("vectors.json")

BASE = {k: v for k, v in DEFAULTS.items() if k not in ("texts", "text", "maxResults")}
OPTION_SETS = [
    {},  # Actor defaults
    {"removeTatweel": False, "normalizeAlef": False, "normalizeYa": False, "digits": "keep",
     "collapseWhitespace": False},  # tashkeel only
    {"normalizeTaMarbuta": True, "normalizeHamza": True, "removePunctuation": True},  # fuzzy search
    {"removeDiacritics": False, "transliteration": "simple"},
    {"transliteration": "buckwalter", "digits": "arabic-indic"},
    {"transliteration": "simple"},
    {"removeDiacritics": False, "removeTatweel": False, "normalizeAlef": False, "normalizeYa": False,
     "digits": "keep", "collapseWhitespace": False, "transliteration": "buckwalter"},  # nothing changed
]

TEXTS = [
    "مُحَمَّدٌ رَسُولُ اللّٰهِ ١٢٣",
    "محـــمد أحمد إبراهيم آمنة مصطفى",
    "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ",
    "ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ",
    "ذَٰلِكَ ٱلْكِتَٰبُ لَا رَيْبَ ۛ فِيهِ ۛ هُدًى لِّلْمُتَّقِينَ",
    "مدرسة، مكتبة؛ هل جاء؟ نعم! (نعم) «اقتباس» 50٪ ٣٫١٤ ١٬٠٠٠",
    "سؤال مسؤول رئيس هيئة شاطئ",
    "کتاب فارسی ی ک پ چ گ ڤ ۱۲۳۴",
    "  مسافات\t\tكثيرة\n\nوأسطر  \u00a0 ",
    "Hello, world! 2026 — mixed النص 123",
    "Café naïve résumé",
    "شَدَّة بعد الحركة: مُحَمَّّد شدّة قبل: محمّد",
    "تَنْوِين: كتابٌ كتابًا كتابٍ",
    "إِنَّ مَعَ ٱلْعُسْرِ يُسْرًا",
    "\u0627\u0654 \u0648\u0654 \u064a\u0654 decomposed hamza",
    "ـــ",
    "١٢٣٤٥٦٧٨٩٠ ۱۲۳۴۵۶۷۸۹۰ 1234567890",
    "e-mail: test_user@example.com #tag",
    "الإمارات العربية المتحدة - دبي",
    "😀 emoji ✓ ‏علامة‎",
    "A",
    "123",
    "ب abcdefghijklmno",  # 1/16 Arabic letters: ratio 0.0625 is an exact tie, Python rounds to even
    "بتث abcdefghijklm",  # 3/16 = 0.1875
]

# Unicode blocks fully assigned by Unicode 14 (start, end inclusive)
BLOCKS = {
    "Basic Latin + Latin-1": (0x0000, 0x00FF),
    "Latin Extended + IPA + Greek + Cyrillic + Armenian + Hebrew": (0x0100, 0x05FF),
    "Arabic": (0x0600, 0x06FF),
    "Arabic Supplement": (0x0750, 0x077F),
    "Arabic Extended-A": (0x08A0, 0x08FF),
    "General Punctuation": (0x2000, 0x206F),
    "Arabic Presentation Forms-A": (0xFB50, 0xFDFF),
    "Arabic Presentation Forms-B": (0xFE70, 0xFEFF),
}


def opts_for(extra):
    return {**BASE, **extra}


def row_line(row):
    return json.dumps(row, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def digest(lines):
    return hashlib.sha256("\n".join(lines).encode("utf-8")).hexdigest()


def char_line(text, opts):
    r = process(text, opts)
    # ratio as text so float formatting can't differ between languages
    return "\t".join([r["normalized"], str(r["characters"]), str(r["words"]), f"{r['arabicLetterRatio']:.3f}",
                      str(r["isArabic"]).lower(), str(r["diacriticsRemoved"]), r["transliteration"] or ""])


def build():
    rows = []
    for extra in OPTION_SETS:
        opts = opts_for(extra)
        for t in TEXTS:
            rows.append({"text": t, "options": extra, "expect": process(t, opts)})
    bw = [{"text": t, "buckwalter": to_buckwalter(t), "back": from_buckwalter(to_buckwalter(t))} for t in TEXTS]
    simple = [{"text": t, "simple": to_simple(t)} for t in TEXTS]

    digests = {}
    for name, (lo, hi) in BLOCKS.items():
        cps = [c for c in range(lo, hi + 1) if not 0xD800 <= c <= 0xDFFF]
        for i, extra in enumerate(OPTION_SETS):
            opts = opts_for(extra)
            alone = [char_line(chr(c), opts) for c in cps]
            between = [char_line("ب" + chr(c) + "ب", opts) for c in cps]
            digests[f"{name} / options {i}"] = digest(alone + between)
    return {"options": OPTION_SETS, "rows": rows, "buckwalter": bw, "simple": simple,
            "blocks": {k: list(v) for k, v in BLOCKS.items()}, "digests": digests}


def main():
    text = json.dumps(build(), ensure_ascii=False, indent=1) + "\n"
    if "--check" in sys.argv:
        if not OUT.exists() or OUT.read_text(encoding="utf-8") != text:
            print("tools/arabic-text/vectors.json is stale: run python3 tools/arabic-text/make_vectors.py")
            sys.exit(1)
        print("vectors.json up to date")
        return
    OUT.write_text(text, encoding="utf-8")
    print(f"wrote {OUT} ({len(text) // 1024} KB)")


if __name__ == "__main__":
    main()
