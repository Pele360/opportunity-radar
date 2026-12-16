"""Amounts in words, Arabic and English (tafqit / التفقيط) for invoices, cheques and contracts.

Pure Python, no dependencies. Supports whole numbers below one trillion (10**12).

Arabic grammar followed (Modern Standard Arabic, nominative case, as written on invoices):
- 1 and 2: the counted noun comes first: "ريال واحد", "ريالان".
- 3 to 10: the number takes the opposite gender of the noun and the noun is plural:
  "ثلاثة ريالات", "ثلاث هللات".
- 11 to 99: the noun is singular with tanween (accusative): "أحد عشر ريالًا", "خمسون هللةً".
- 100, 1000, ... (last two digits 00): the noun is singular: "مائة ريال", "ألف ريال";
  a dual number before a noun drops its nun: "مائتا ريال", "ألفا ريال".
- Amounts above 100 ending in 01 or 02 use the singular noun after the number, as on most
  Saudi and Gulf invoices: "مائة وواحد ريال". (Classical style "مائة ريال وريال" is not used.)
- Thousands/millions/billions are masculine and follow the same rules: "ثلاثة آلاف",
  "أحد عشر ألفًا", "مائة ألف"; before a noun the tanween drops: "أحد عشر ألف ريال".
- Gender agreement applies to the last group (below 1000), which counts the noun itself.
"""
from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal, InvalidOperation

MAX_AMOUNT = 10**12  # exclusive
TANWEEN = "ً"  # fathatan

# ---------------------------------------------------------------- Arabic number words

_UNITS_M = ["", "واحد", "اثنان", "ثلاثة", "أربعة", "خمسة", "ستة", "سبعة", "ثمانية", "تسعة", "عشرة"]
_UNITS_F = ["", "واحدة", "اثنتان", "ثلاث", "أربع", "خمس", "ست", "سبع", "ثماني", "تسع", "عشر"]
_TENS = ["", "عشرة", "عشرون", "ثلاثون", "أربعون", "خمسون", "ستون", "سبعون", "ثمانون", "تسعون"]


def _hundreds(h: int, miah: str) -> str:
    if h == 1:
        return miah
    if h == 2:
        return miah[:-1] + "تان"  # مائتان / مئتان
    prefix = ["", "", "", "ثلاث", "أربع", "خمس", "ست", "سبع", "ثمان", "تسع"][h]
    return prefix + miah


def _below_100(n: int, feminine: bool) -> str:
    """Words for 1..99. `feminine` = the counted noun is feminine."""
    if n <= 10:
        if n <= 2:
            return (_UNITS_F if feminine else _UNITS_M)[n]
        # 3..10 take the opposite gender of the noun
        return (_UNITS_F if feminine else _UNITS_M)[n]
    if n == 11:
        return "إحدى عشرة" if feminine else "أحد عشر"
    if n == 12:
        return "اثنتا عشرة" if feminine else "اثنا عشر"
    if n < 20:
        u = n - 10
        return (_UNITS_F[u] + " عشرة") if feminine else (_UNITS_M[u] + " عشر")
    t, u = divmod(n, 10)
    if u == 0:
        return _TENS[t]
    if u == 1:
        unit = "إحدى" if feminine else "واحد"
    else:
        unit = (_UNITS_F if feminine else _UNITS_M)[u]
    return f"{unit} و{_TENS[t]}"


def _below_1000(n: int, feminine: bool, miah: str) -> list[str]:
    """Parts (to be joined with ' و') for 1..999."""
    h, r = divmod(n, 100)
    parts = []
    if h:
        parts.append(_hundreds(h, miah))
    if r:
        parts.append(_below_100(r, feminine))
    return parts


_SCALES = [
    # (value, singular, dual, plural)
    (10**9, "مليار", "ملياران", "مليارات"),
    (10**6, "مليون", "مليونان", "ملايين"),
    (10**3, "ألف", "ألفان", "آلاف"),
]


def _construct(word: str) -> str:
    """Dual before a noun drops its final nun: مائتان → مائتا, ألفان → ألفا."""
    if word.endswith("ان") and (word.startswith(("مائت", "مئت")) or word in {s[2] for s in _SCALES}):
        return word[:-1]
    return word


def _scale_group(t: int, sing: str, dual: str, plural: str, miah: str, before_noun: bool) -> str:
    """Words for t (1..999) thousands/millions/billions. `before_noun`: nothing follows but the
    counted noun, so the group is in construct (idafa) with it."""
    if t == 1:
        return sing
    if t == 2:
        return dual[:-1] if before_noun else dual
    words = " و".join(_below_1000(t, False, miah))
    r = t % 100
    if 3 <= r <= 10:
        return f"{words} {plural}"
    if 11 <= r <= 99:
        return f"{words} {sing}" if before_noun else f"{words} {sing}{TANWEEN}ا"
    # r in (0, 1, 2) with t >= 100: singular (مائة ألف، مائة وواحد ألف)
    if r == 0 and t % 100 == 0 and (t // 100) == 2:
        words = _construct(words)  # مائتا ألف
    return f"{words} {sing}"


def number_words(n: int, feminine: bool = False, miah: str = "مائة", before_noun: bool = False) -> str:
    """Arabic words for 0 <= n < 10**12. `before_noun` = a counted noun follows directly."""
    if not 0 <= n < MAX_AMOUNT:
        raise ValueError("number out of range")
    if n == 0:
        return "صفر"
    parts = []
    rest = n
    for value, sing, dual, plural in _SCALES:
        t, rest = divmod(rest, value)
        if t:
            parts.append(_scale_group(t, sing, dual, plural, miah, before_noun and rest == 0))
    if rest:
        low = _below_1000(rest, feminine, miah)
        if before_noun and rest % 100 == 0:
            low[-1] = _construct(low[-1])  # مائتا ريال
        parts.extend(low)
    return " و".join(parts)


# ---------------------------------------------------------------- counted nouns

class Noun:
    """A counted noun: singular, dual, plural (3-10), feminine?, optional adjective base
    (e.g. 'سعودي' → سعودي / سعوديان / سعودية / سعوديًا)."""

    def __init__(self, sing: str, dual: str, plural: str, feminine: bool, adj: str = ""):
        self.sing, self.dual, self.plural, self.feminine, self.adj = sing, dual, plural, feminine, adj

    def _acc(self) -> str:
        # tanween fath: on ta marbuta directly (هللةً), otherwise letter + ً + alif (ريالًا)
        if self.sing.endswith("ة"):
            return self.sing + TANWEEN
        return self.sing + TANWEEN + "ا"

    def form(self, kind: str) -> str:
        noun = {"sing": self.sing, "dual": self.dual, "plural": self.plural, "acc": self._acc()}[kind]
        if not self.adj:
            return noun
        a = self.adj
        adj = {"sing": a, "dual": a + "ان", "plural": a + "ة", "acc": a + TANWEEN + "ا"}[kind]
        return f"{noun} {adj}"


def count_phrase(n: int, noun: Noun, miah: str = "مائة") -> str:
    """n (>= 1) of `noun`, e.g. 'ألف ومائتان وخمسة وثلاثون ريالًا سعوديًا'."""
    if n == 1:
        return f"{noun.form('sing')} {'واحدة' if noun.feminine else 'واحد'}"
    if n == 2:
        return noun.form("dual")
    r = n % 100
    if 3 <= r <= 10:
        return f"{number_words(n, noun.feminine, miah)} {noun.form('plural')}"
    if 11 <= r <= 99:
        return f"{number_words(n, noun.feminine, miah)} {noun.form('acc')}"
    # r == 0 (n >= 100) → construct; r in (1, 2) with n > 100 → invoice convention
    return f"{number_words(n, noun.feminine, miah, before_noun=(r == 0))} {noun.form('sing')}"


# ---------------------------------------------------------------- currencies

# code: (main noun, subunit noun, subunits per main unit, English main (sing, plural), English sub (sing, plural))
CURRENCIES: dict[str, tuple[Noun, Noun, int, tuple[str, str], tuple[str, str]]] = {
    "SAR": (Noun("ريال", "ريالان", "ريالات", False, "سعودي"), Noun("هللة", "هللتان", "هللات", True), 100,
            ("Saudi riyal", "Saudi riyals"), ("halala", "halalas")),
    "AED": (Noun("درهم", "درهمان", "دراهم", False, "إماراتي"), Noun("فلس", "فلسان", "فلوس", False), 100,
            ("UAE dirham", "UAE dirhams"), ("fils", "fils")),
    "KWD": (Noun("دينار", "ديناران", "دنانير", False, "كويتي"), Noun("فلس", "فلسان", "فلوس", False), 1000,
            ("Kuwaiti dinar", "Kuwaiti dinars"), ("fils", "fils")),
    "BHD": (Noun("دينار", "ديناران", "دنانير", False, "بحريني"), Noun("فلس", "فلسان", "فلوس", False), 1000,
            ("Bahraini dinar", "Bahraini dinars"), ("fils", "fils")),
    "QAR": (Noun("ريال", "ريالان", "ريالات", False, "قطري"), Noun("درهم", "درهمان", "دراهم", False), 100,
            ("Qatari riyal", "Qatari riyals"), ("dirham", "dirhams")),
    "OMR": (Noun("ريال", "ريالان", "ريالات", False, "عماني"), Noun("بيسة", "بيستان", "بيسات", True), 1000,
            ("Omani rial", "Omani rials"), ("baisa", "baisa")),
    "JOD": (Noun("دينار", "ديناران", "دنانير", False, "أردني"), Noun("فلس", "فلسان", "فلوس", False), 1000,
            ("Jordanian dinar", "Jordanian dinars"), ("fils", "fils")),
    "EGP": (Noun("جنيه", "جنيهان", "جنيهات", False, "مصري"), Noun("قرش", "قرشان", "قروش", False), 100,
            ("Egyptian pound", "Egyptian pounds"), ("piastre", "piastres")),
    "USD": (Noun("دولار", "دولاران", "دولارات", False, "أمريكي"), Noun("سنت", "سنتان", "سنتات", False), 100,
            ("US dollar", "US dollars"), ("cent", "cents")),
}

# ---------------------------------------------------------------- English

_EN_ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
            "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"]
_EN_TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"]


def _en_below_1000(n: int) -> str:
    h, r = divmod(n, 100)
    out = []
    if h:
        out.append(f"{_EN_ONES[h]} hundred")
    if r:
        if r < 20:
            out.append(_EN_ONES[r])
        else:
            t, u = divmod(r, 10)
            out.append(_EN_TENS[t] + (f"-{_EN_ONES[u]}" if u else ""))
    return " ".join(out)


def english_words(n: int) -> str:
    if not 0 <= n < MAX_AMOUNT:
        raise ValueError("number out of range")
    if n == 0:
        return "zero"
    out = []
    for value, name in ((10**9, "billion"), (10**6, "million"), (10**3, "thousand")):
        t, n = divmod(n, value)
        if t:
            out.append(f"{_en_below_1000(t)} {name}")
    if n:
        out.append(_en_below_1000(n))
    return " ".join(out)


# ---------------------------------------------------------------- amounts

def parse_amount(value) -> Decimal:
    if isinstance(value, bool) or value is None:
        raise ValueError("amount is missing")
    if isinstance(value, float):
        value = repr(value)
    text = str(value).strip().replace(",", "").replace("٬", "").replace("٫", ".")
    # Arabic-Indic and Persian digits → ASCII
    text = text.translate(str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789"))
    if not text:
        raise ValueError("amount is empty")
    try:
        d = Decimal(text)
    except InvalidOperation:
        raise ValueError(f"not a number: {value!r}") from None
    if not d.is_finite():
        raise ValueError(f"not a number: {value!r}")
    if d < 0:
        raise ValueError("negative amounts are not supported")
    return d


def amount_in_words(value, currency: str = "SAR", miah: str = "مائة", only: bool = True,
                    tanween: bool = True) -> dict:
    """Returns {'amount', 'currency', 'main', 'sub', 'arabic', 'english', 'warnings'}."""
    code = (currency or "SAR").strip().upper()
    if code not in CURRENCIES:
        raise ValueError(f"unsupported currency {currency!r}; use one of {', '.join(CURRENCIES)}")
    main_noun, sub_noun, per, en_main, en_sub = CURRENCIES[code]
    d = parse_amount(value)
    decimals = len(str(per)) - 1
    if d >= MAX_AMOUNT:  # checked before quantize(), which raises InvalidOperation past 28 digits
        raise ValueError("amount must be below 1,000,000,000,000")
    q = d.quantize(Decimal(1).scaleb(-decimals), rounding=ROUND_HALF_UP)
    warnings = []
    if q != d:
        warnings.append(f"rounded {d} to {q} ({decimals} decimals for {code})")
    main = int(q)
    sub = int((q - main) * per)
    if main >= MAX_AMOUNT:
        raise ValueError("amount must be below 1,000,000,000,000")

    # Arabic
    if main == 0 and sub == 0:
        ar = f"صفر {main_noun.form('sing')}"
    else:
        pieces = []
        if main:
            pieces.append(count_phrase(main, main_noun, miah))
        if sub:
            pieces.append(count_phrase(sub, sub_noun, miah))
        ar = " و".join(pieces)
    if only:
        ar = f"فقط {ar} لا غير"
    if not tanween:
        ar = ar.replace(TANWEEN, "")

    # English
    def en(n, names):
        return f"{english_words(n)} {names[0] if n == 1 else names[1]}"

    if main == 0 and sub == 0:
        en_text = en(0, en_main)
    elif main and sub:
        en_text = f"{en(main, en_main)} and {en(sub, en_sub)}"
    else:
        en_text = en(main, en_main) if main else en(sub, en_sub)
    en_text = en_text[0].upper() + en_text[1:]
    if only:
        en_text += " only"

    return {
        "amount": f"{q:.{decimals}f}",
        "currency": code,
        "main": main,
        "sub": sub,
        "arabic": ar,
        "english": en_text,
        "warnings": warnings,
    }


# ---------------------------------------------------------------- Actor input/rows

MAX_ITEMS = 10000


def normalize_input(raw: dict | None) -> dict:
    raw = raw or {}
    items = raw.get("amounts")
    if items is None:
        items = []
    if not isinstance(items, list):
        raise ValueError("'amounts' must be a list")
    if not items:
        raise ValueError("give at least one amount in 'amounts'")
    if len(items) > MAX_ITEMS:
        raise ValueError(f"at most {MAX_ITEMS} amounts per run")
    currency = str(raw.get("currency") or "SAR").strip().upper()
    if currency not in CURRENCIES:
        raise ValueError(f"unsupported currency {currency!r}; use one of {', '.join(CURRENCIES)}")
    spelling = raw.get("hundredSpelling", "مائة")
    if spelling not in ("مائة", "مئة"):
        raise ValueError("hundredSpelling must be 'مائة' or 'مئة'")
    return {
        "amounts": items,
        "currency": currency,
        "miah": spelling,
        "only": bool(raw.get("addOnly", True)),
        "tanween": bool(raw.get("tanween", True)),
    }


def build_rows(opts: dict) -> list[dict]:
    rows = []
    for i, item in enumerate(opts["amounts"], start=1):
        ref = None
        cur = opts["currency"]
        value = item
        if isinstance(item, dict):
            value = item.get("amount")
            ref = item.get("id")
            cur = item.get("currency") or cur
        row = {"index": i, "id": None if ref is None else str(ref), "ok": False}
        try:
            row.update(amount_in_words(value, cur, opts["miah"], opts["only"], opts["tanween"]))
            row["ok"] = True
            row["error"] = None
        except ValueError as e:
            row.update({"amount": None if value is None else str(value), "currency": str(cur).upper(),
                        "arabic": None, "english": None, "warnings": [], "error": str(e)})
        rows.append(row)
    return rows
