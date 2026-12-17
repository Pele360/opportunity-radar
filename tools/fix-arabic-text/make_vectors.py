#!/usr/bin/env python3
"""Build test vectors for docs/fix-arabic-text/fix.js with Python's own codecs.

The garbled forms are made here, independently of the JavaScript, the way real software
makes them (encode in one charset, decode in another). tools/fix-arabic-text/test.mjs then
checks that the page's fixText() turns every garbled form back into the original and leaves
correct and non-Arabic text alone.

  python3 tools/fix-arabic-text/make_vectors.py          # write vectors.json
  python3 tools/fix-arabic-text/make_vectors.py --check  # exit 1 if vectors.json is stale
"""
import json, pathlib, sys

HERE = pathlib.Path(__file__).resolve().parent

ARABIC = [
    "العربية",
    "مرحبا بالعالم",
    "فاتورة ضريبية رقم ١٢٣٤ بتاريخ ٢٠٢٦/١٢/١٧",
    "الاسم: محمد أحمد إبراهيم، المدينة: الرياض",
    "شركة الفيصل للتجارة والمقاولات المحدودة",
    "مُحَمَّدٌ رَسُولُ اللَّهِ",
    "هل تريد الاستمرار؟ نعم؛ لا.",
    "المبلغ: 1,250.00 ريال سعودي فقط لا غير",
    "قهوة عربية فاخرة - 250 غرام",
    "في من عن على إلى",
    "ضمان سنة كاملة «مجانًا»",
    "Order #1042 – العميل: فاطمة الزهراء – Total 99.50 SAR",
    "Name,City,Phone\nسارة,جدة,0551234567\nخالد,الدمام,0569876543",
    "گزارش فروش ماهانه پژوهش",          # Persian letters
    "پاکستان کی معیشت ہے",              # Urdu letters
    "مستشفى الملك فيصل التخصصي ومركز الأبحاث",
    "فرع ففف في الفيوم",                # many فاء (D9 81 in UTF-8)
]
LATIN = [
    "Hello world, plain ASCII 123",
    "Café crème, déjà vu, à la carte",
    "Niño, señor, mañana — ¿qué tal?",
    "AÇÃO, INFORMAÇÕES, São Paulo",
    "Größe, Übung, Straße, Ärger",
    "Çağrı, İstanbul, şehir, ölçü",
    "OÙ EST LA GARE ? Où est-il ?",
    "Ångström, Øresund, Æble, naïve",
    "Price: 5 € × 3 = 15 € (±0.5°)",
    "“Quotes” ‘single’ … • bullet ™ ©",
]

C1_UNDEF = {0x81, 0x8D, 0x8F, 0x90, 0x9D}


def dec1252(b):
    """Windows-1252 as browsers and Excel read it (undefined bytes -> U+0081 etc.)."""
    return "".join(chr(x) if x in C1_UNDEF else bytes([x]).decode("cp1252") for x in b)


def build():
    cases = []
    for s in ARABIC:
        cases.append({"kind": "T1", "garbled": dec1252(s.encode("utf-8")), "want": s})
        cases.append({"kind": "T2", "garbled": s.encode("utf-8").decode("cp1256"), "want": s})
        try:
            cases.append({"kind": "T3", "garbled": dec1252(s.encode("cp1256")), "want": s})
        except UnicodeEncodeError:
            pass  # e.g. Urdu ہ, Persian letters not in Windows-1256
        cases.append({"kind": "T1x2", "garbled": dec1252(dec1252(s.encode("utf-8")).encode("utf-8")), "want": s})
        # Editors often drop the invisible U+0081: only ف (D9 81) / ہ (DB 81) can be filled back in.
        moj = dec1252(s.encode("utf-8"))
        stripped = "".join(c for c in moj if ord(c) not in C1_UNDEF)
        if stripped != moj and all(ord(c) == 0x81 for c in moj if ord(c) in C1_UNDEF):
            cases.append({"kind": "T1-stripped", "garbled": stripped, "want": s})
        cases.append({"kind": "correct", "garbled": s, "want": s})
    for s in LATIN:
        cases.append({"kind": "latin", "garbled": s, "want": s})
        moj = dec1252(s.encode("utf-8"))
        if moj != s:
            cases.append({"kind": "latin-T1", "garbled": moj, "want": s})
    # Mixed: correct Arabic next to garbled Arabic in one text.
    a, b = ARABIC[1], ARABIC[4]
    cases.append({"kind": "mixed", "garbled": a + " | " + dec1252(b.encode("utf-8")), "want": a + " | " + b})
    cases.append({"kind": "mixed", "garbled": LATIN[1] + " " + b.encode("utf-8").decode("cp1256"), "want": LATIN[1] + " " + b})
    # Lost for good: Excel/ANSI conversions that wrote '?' for every Arabic letter.
    lost = ARABIC[1].encode("cp1252", errors="replace").decode("cp1252")
    cases.append({"kind": "lost", "garbled": lost, "want": lost})
    # Whole files: bytes as written by different programs, all must open as the same text.
    files = []
    for s in [ARABIC[12], ARABIC[3] + "\r\n" + ARABIC[4] + "\r\n"]:
        files.append({"kind": "utf8-nobom", "hex": s.encode("utf-8").hex(), "want": s, "enc": "utf-8"})
        files.append({"kind": "utf8-bom", "hex": ("\ufeff" + s).encode("utf-8").hex(), "want": s, "enc": "utf-8"})
        files.append({"kind": "1256", "hex": s.encode("cp1256").hex(), "want": s, "enc": "windows-1256"})
        files.append({"kind": "utf16le-bom", "hex": ("\ufeff" + s).encode("utf-16-le").hex(), "want": s, "enc": "utf-16le"})
        files.append({"kind": "utf8-with-mojibake", "hex": dec1252(s.encode("utf-8")).encode("utf-8").hex(), "want": s, "enc": "utf-8"})
    return {"cases": cases, "files": files}


def main():
    data = json.dumps(build(), ensure_ascii=False, indent=1) + "\n"
    path = HERE / "vectors.json"
    if "--check" in sys.argv:
        if not path.exists() or path.read_text(encoding="utf-8") != data:
            sys.exit("vectors.json is stale: run python3 tools/fix-arabic-text/make_vectors.py")
        print("vectors.json up to date")
        return
    path.write_text(data, encoding="utf-8")
    d = json.loads(data)
    print(f"wrote {len(d['cases'])} text cases, {len(d['files'])} file cases")


if __name__ == "__main__":
    main()
