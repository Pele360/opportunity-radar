#!/usr/bin/env python3
"""Vectors for old Windows code-page subtitle/text files in card 2 of docs/arabic-reshaper/.

Each case is a small .srt or .txt written by Python's own cp1255 (Hebrew Windows) or cp1256 (Arabic
Windows) codec, so the page's detector + the browser's TextDecoder are checked against an independent
encoder. tools/arabic-reshaper/legacy-test.mjs reads legacy-vectors.json and requires that every file is
read in the right code page and gives exactly the same output as the same text saved as UTF-8.

    python3 tools/arabic-reshaper/make-legacy-vectors.py          # rewrite legacy-vectors.json
    python3 tools/arabic-reshaper/make-legacy-vectors.py --check  # fail if the file is out of date
"""
import base64, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "legacy-vectors.json")


def srt(lines):
    cues = []
    for i, text in enumerate(lines, 1):
        cues.append("%d\r\n00:00:%02d,000 --> 00:00:%02d,900\r\n%s" % (i, i, i, text))
    return "\r\n\r\n".join(cues) + "\r\n"


# (name, code page, text, script expected after reading)
CASES = [
    ("hebrew-dialogue.srt", "cp1255", srt([
        "שלום, מה שלומך?",
        "אני בסדר, תודה רבה.",
        "בוא נלך הביתה לפני שיתחיל לרדת גשם.",
        "הוא אמר לי: \"אל תדאג\".",
        "זה היה ב-2024, לפני 3 שנים.",
    ]), "hebrew"),
    ("hebrew-points.srt", "cp1255", srt([
        "בְּרֵאשִׁית",
        "שָׁלוֹם עֲלֵיכֶם",
        "תּוֹדָה רַבָּה לְכֻלָּם",
    ]), "hebrew"),
    ("hebrew-short-words.txt", "cp1255", "לו\nהוא\nמה\nזה\nלא\n", "hebrew"),
    ("hebrew-one-word.txt", "cp1255", "שלום\n", "hebrew"),
    ("hebrew-in-english.srt", "cp1255", srt([
        "Welcome to the show",
        "Next week: Tel Aviv",
        "ברוכים הבאים",
        "Thanks for watching",
    ]), "hebrew"),
    ("hebrew-lf.txt", "cp1255", "כותרת ראשית\nשורה שנייה עם מספר 42\n(בסוגריים) וגם [כאן]\n", "hebrew"),
    ("arabic-dialogue.srt", "cp1256", srt([
        "مرحبا، كيف حالك؟",
        "أنا بخير، شكرا جزيلا.",
        "لنذهب إلى البيت قبل أن تمطر.",
        "قال لي: \"لا تقلق\".",
        "كان ذلك في 2024، قبل 3 سنوات.",
    ]), "arabic"),
    ("arabic-vowelled.srt", "cp1256", srt([
        "ذَهَبَ الوَلَدُ إِلَى المَدْرَسَةِ",
        "مِنْ هُنَا",
        "شُكْرًا لَكُمْ جَمِيعًا",
    ]), "arabic"),
    # words made only of letters whose cp1256 bytes are Hebrew letters in cp1255 (ل م ن ه و ى ي):
    # the hardest Arabic case for the detector
    ("arabic-short-words.txt", "cp1256", "من\nهو\nلم\nمني\nلن\nيوم\n", "arabic"),
    ("arabic-one-word.txt", "cp1256", "مرحبا\n", "arabic"),
    # Persian and Urdu as old Windows-1256 files store them (Arabic ي/ك where cp1256 has no Persian ی, and "." for the Urdu full stop)
    ("persian.srt", "cp1256", srt([
        "سلام، چطوري؟",
        "من به خانه مي‌روم.",
        "پدر و مادر گفتند: ژاله كجاست؟",
    ]), "arabic"),
    ("urdu.srt", "cp1256", srt([
        "آپ كيسے ہيں؟",
        "ميں ٹھيك ہوں، شكريہ.",
        "گاڑي بڑي ہے",
    ]), "arabic"),
    ("english-only.txt", "cp1256", "Hello\nNo Arabic or Hebrew here, cafe 100%\n", "none"),
]


def build():
    cases = []
    for name, cp, text, script in CASES:
        data = text.encode(cp)  # strict: a character the code page lacks is a bug in this list
        assert data.decode(cp) == text, name
        cases.append({"name": name, "codepage": cp, "script": script, "text": text,
                      "b64": base64.b64encode(data).decode("ascii")})
    return {"generated": "python %d.%d codecs %s" % (sys.version_info[0], sys.version_info[1], "cp1255/cp1256"),
            "cases": cases}


def main():
    doc = build()
    out = json.dumps(doc, ensure_ascii=False, indent=1) + "\n"
    if "--check" in sys.argv:
        cur = open(OUT, encoding="utf-8").read() if os.path.exists(OUT) else ""
        a, b = json.loads(cur or "{}").get("cases"), doc["cases"]
        if a != b:
            sys.exit("legacy-vectors.json is out of date: run python3 tools/arabic-reshaper/make-legacy-vectors.py")
        print("legacy vectors up to date (%d cases)" % len(b))
        return
    open(OUT, "w", encoding="utf-8").write(out)
    print("wrote %s (%d cases)" % (OUT, len(doc["cases"])))


if __name__ == "__main__":
    main()
