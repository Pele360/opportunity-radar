"""Arabic text normalisation, light stemming and Saudi-colloquial query expansion.

Stdlib only. The same normalisation runs on documents and questions, so retrieval
does not depend on hamza forms, tashkeel, tatweel, alef maqsura, ta marbuta or digit style.
"""
import re
import unicodedata

DIACRITICS = re.compile("[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed]")
TATWEEL = "\u0640"
CHAR_MAP = str.maketrans({
    "أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا",
    "ى": "ي", "ئ": "ي", "ؤ": "و", "ة": "ه",
    "ک": "ك", "ی": "ي",
    "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4",
    "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
    "٬": ",", "،": " ", "؟": " ", "؛": " ",
})

# Function words that carry no retrieval signal (already normalised spelling).
STOPWORDS = {
    "في", "من", "الي", "علي", "عن", "مع", "او", "ثم", "هل", "ما", "ماذا", "كم", "كيف", "متي",
    "اين", "وش", "ايش", "هو", "هي", "هم", "انا", "انت", "لي", "لك", "له", "عندكم", "عندي",
    "اذا", "ان", "الا", "لا", "قد", "كل", "هذا", "هذه", "ذلك", "التي", "الذي", "بعد", "قبل",
    "خلال", "يكون", "تكون", "صار", "تصير", "لازم", "ابي", "ابغي", "اقدر", "يمكن", "يجوز",
    "عشان", "علشان", "بس", "الجايه", "مسموح", "حتي", "اي", "وإلا", "والا", "كنت",
}

# Saudi / Gulf colloquial words -> the policy's formal wording (normalised spelling).
SYNONYMS = {
    "دوام": ["عمل", "دوام"],
    "الدوام": ["عمل", "دوام"],
    "اشتغل": ["عمل"],
    "الشغل": ["عمل"],
    "للشغل": ["عمل"],
    "شغل": ["عمل"],
    "البيت": ["منزل"],
    "اوفر": [],
    "ينحسب": ["يحسب"],
    "تنحسب": ["تحسب"],
    "ابلغ": ["ابلاغ"],
    "تايم": ["عمل", "اضافي"],
    "راتب": ["اجر"],
    "براتب": ["اجر"],
    "الراتب": ["اجر"],
    "عيالي": ["ابناء"],
    "عيال": ["ابناء"],
    "مريض": ["مرضيه"],
    "مرضت": ["مرضيه"],
    "ارحل": ["ترحيل"],
    "بستقيل": ["استقاله"],
    "استقيل": ["استقاله"],
    "الفندق": ["سكن", "فندق"],
    "فندق": ["سكن", "فندق"],
    "جاني": [],
    "chatgpt": ["ادوات", "ذكاء", "اصطناعي"],
    "pmp": ["شهادات", "مهنيه"],
    "شهاده": ["شهادات"],
    "الجايه": [],
}

PREFIXES = ("وبال", "وال", "بال", "كال", "فال", "لل", "ال", "و", "ف", "ب", "ل", "ك")
SUFFIXES = ("هما", "تين", "ات", "ون", "ين", "ان", "ها", "هم", "كم", "نا", "يه", "ه", "ي", "ا")


def normalize(text: str) -> str:
    s = unicodedata.normalize("NFKC", text)
    s = DIACRITICS.sub("", s).replace(TATWEEL, "")
    s = s.translate(CHAR_MAP).lower()
    return re.sub(r"\s+", " ", s).strip()


# Ta marbuta before a pronoun is written ت (اجازتي = اجازه + ي): restore it so both forms meet.
CONSTRUCT = ("تهما", "تكم", "تهم", "تها", "تنا", "تي", "تك", "ته")


def stem(word: str) -> str:
    """Light stemmer: strip one prefix and one suffix while keeping a 3-letter stem."""
    w = word
    for p in PREFIXES:
        # one-letter prefixes (و ف ب ل ك) only on longer words, so فتره / فندق keep their first letter
        if w.startswith(p) and len(w) - len(p) >= (3 if len(p) > 1 else 4):
            w = w[len(p):]
            break
    for c in CONSTRUCT:
        if w.endswith(c) and len(w) - len(c) >= 3:
            w = w[: -len(c)] + "ه"
            break
    for s in SUFFIXES:
        if w.endswith(s) and len(w) - len(s) >= 3:
            w = w[: -len(s)]
            break
    return w


def raw_tokens(text: str) -> list[str]:
    return re.findall(r"[0-9]+(?:[.,:][0-9]+)*%?|[\w]+", normalize(text))


def tokens(text: str, expand: bool = False) -> list[str]:
    out = []
    for t in raw_tokens(text):
        if t in STOPWORDS:
            continue
        if expand:
            key = t if t in SYNONYMS else (t[2:] if t.startswith("ال") and t[2:] in SYNONYMS else None)
            if key is not None:
                out.extend(stem(x) for x in SYNONYMS[key])
                continue
        out.append(stem(t))
    return out
