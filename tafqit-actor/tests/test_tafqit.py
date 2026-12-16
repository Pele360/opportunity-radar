import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from src.tafqit import (  # noqa: E402
    CURRENCIES, amount_in_words, build_rows, english_words, normalize_input, number_words,
)

# Hand-checked against Arabic number grammar (see module docstring).
NUMBERS = {
    1: "واحد", 2: "اثنان", 3: "ثلاثة", 10: "عشرة", 11: "أحد عشر", 12: "اثنا عشر", 15: "خمسة عشر",
    20: "عشرون", 21: "واحد وعشرون", 99: "تسعة وتسعون", 100: "مائة", 200: "مائتان", 300: "ثلاثمائة",
    800: "ثمانمائة", 999: "تسعمائة وتسعة وتسعون", 1000: "ألف", 2000: "ألفان", 3000: "ثلاثة آلاف",
    10000: "عشرة آلاف", 11000: "أحد عشر ألفًا", 100000: "مائة ألف", 200000: "مائتا ألف",
    103000: "مائة وثلاثة آلاف", 250000: "مائتان وخمسون ألفًا", 1000000: "مليون", 2000000: "مليونان",
    3000000: "ثلاثة ملايين", 1000000000: "مليار",
    1234567: "مليون ومائتان وأربعة وثلاثون ألفًا وخمسمائة وسبعة وستون",
}

FEMININE = {1: "واحدة", 2: "اثنتان", 3: "ثلاث", 8: "ثماني", 11: "إحدى عشرة", 12: "اثنتا عشرة",
            13: "ثلاث عشرة", 21: "إحدى وعشرون", 23: "ثلاث وعشرون", 13013: "ثلاثة عشر ألفًا وثلاث عشرة"}

SAR = {
    "1": "ريال سعودي واحد",
    "2": "ريالان سعوديان",
    "3": "ثلاثة ريالات سعودية",
    "10": "عشرة ريالات سعودية",
    "11": "أحد عشر ريالًا سعوديًا",
    "99": "تسعة وتسعون ريالًا سعوديًا",
    "100": "مائة ريال سعودي",
    "101": "مائة وواحد ريال سعودي",
    "103": "مائة وثلاثة ريالات سعودية",
    "200": "مائتا ريال سعودي",
    "1000": "ألف ريال سعودي",
    "1200": "ألف ومائتا ريال سعودي",
    "2000": "ألفا ريال سعودي",
    "3000": "ثلاثة آلاف ريال سعودي",
    "11000": "أحد عشر ألف ريال سعودي",
    "2000000": "مليونا ريال سعودي",
    "1235.50": "ألف ومائتان وخمسة وثلاثون ريالًا سعوديًا وخمسون هللةً",
    "0.01": "هللة واحدة",
    "0.02": "هللتان",
    "0.03": "ثلاث هللات",
    "0.11": "إحدى عشرة هللةً",
    "0": "صفر ريال سعودي",
}


@pytest.mark.parametrize("n,words", NUMBERS.items())
def test_numbers(n, words):
    assert number_words(n) == words


@pytest.mark.parametrize("n,words", FEMININE.items())
def test_feminine(n, words):
    assert number_words(n, feminine=True) == words


@pytest.mark.parametrize("amount,words", SAR.items())
def test_sar(amount, words):
    r = amount_in_words(amount, "SAR", only=False)
    assert r["arabic"] == words
    assert r["warnings"] == []


def test_only_wrapper_and_english():
    r = amount_in_words(1235.5, "SAR")
    assert r["arabic"] == "فقط ألف ومائتان وخمسة وثلاثون ريالًا سعوديًا وخمسون هللةً لا غير"
    assert r["english"] == "One thousand two hundred thirty-five Saudi riyals and fifty halalas only"
    assert r["amount"] == "1235.50" and r["main"] == 1235 and r["sub"] == 50


def test_three_decimal_currencies():
    r = amount_in_words("1250.750", "KWD", only=False)
    assert r["arabic"] == "ألف ومائتان وخمسون دينارًا كويتيًا وسبعمائة وخمسون فلسًا"
    assert r["english"] == "One thousand two hundred fifty Kuwaiti dinars and seven hundred fifty fils"
    r = amount_in_words("3.003", "OMR", only=False)
    assert r["arabic"] == "ثلاثة ريالات عمانية وثلاث بيسات"


def test_arabic_digits_and_separators():
    r = amount_in_words("١٢٣٤٫٥٠", "AED", only=False)
    assert r["amount"] == "1234.50"
    assert r["arabic"] == "ألف ومائتان وأربعة وثلاثون درهمًا إماراتيًا وخمسون فلسًا"
    assert amount_in_words("1,500", "EGP", only=False)["arabic"] == "ألف وخمسمائة جنيه مصري"


def test_rounding_warns():
    r = amount_in_words("10.555", "SAR", only=False)
    assert r["amount"] == "10.56"
    assert r["arabic"] == "عشرة ريالات سعودية وست وخمسون هللةً"
    assert r["warnings"] and "rounded" in r["warnings"][0]


def test_float_input_is_exact():
    assert amount_in_words(0.1, "SAR")["sub"] == 10
    assert amount_in_words(19.99, "USD")["sub"] == 99


def test_options():
    r = amount_in_words(150, "SAR", miah="مئة", tanween=False)
    assert r["arabic"] == "فقط مئة وخمسون ريالا سعوديا لا غير"
    assert amount_in_words(200, "SAR", miah="مئة", only=False)["arabic"] == "مئتا ريال سعودي"


def test_english_words():
    assert english_words(0) == "zero"
    assert english_words(21) == "twenty-one"
    assert english_words(1001) == "one thousand one"
    assert english_words(999999999999).startswith("nine hundred ninety-nine billion")
    assert amount_in_words(1, "OMR", only=False)["english"] == "One Omani rial"
    assert amount_in_words("0.05", "USD", only=False)["english"] == "Five cents"


@pytest.mark.parametrize("bad", [-1, "abc", "", None, True, "1e12", "nan", "1e30", "1e999",
                                 "99999999999999999999999999999", 1e300])
def test_bad_amounts(bad):
    with pytest.raises(ValueError):
        amount_in_words(bad, "SAR")


def test_huge_amount_is_a_row_error_not_a_crash():
    # Decimal.quantize raised InvalidOperation past 28 digits, which build_rows didn't catch,
    # so one huge amount stopped the whole run (found 16 Dec while porting to JavaScript).
    rows = build_rows(normalize_input({"amounts": ["1e999", 5]}))
    assert [r["ok"] for r in rows] == [False, True]
    assert rows[0]["error"] == "amount must be below 1,000,000,000,000"


def test_unknown_currency():
    with pytest.raises(ValueError):
        amount_in_words(1, "XYZ")


def test_every_currency_works():
    for code in CURRENCIES:
        for v in ("1", "2", "7", "15", "100", "2000", "123456.78"):
            r = amount_in_words(v, code)
            assert r["arabic"].startswith("فقط ") and r["english"].endswith(" only")


def test_build_rows_mixed():
    opts = normalize_input({"amounts": [100, {"id": "INV-7", "amount": "5.25", "currency": "AED"}, "oops"],
                            "currency": "SAR"})
    rows = build_rows(opts)
    assert [r["ok"] for r in rows] == [True, True, False]
    assert rows[0]["arabic"] == "فقط مائة ريال سعودي لا غير"
    assert rows[1]["id"] == "INV-7" and rows[1]["currency"] == "AED"
    assert rows[1]["arabic"] == "فقط خمسة دراهم إماراتية وخمسة وعشرون فلسًا لا غير"
    assert rows[2]["error"] and rows[2]["arabic"] is None


@pytest.mark.parametrize("raw", [None, {}, {"amounts": []}, {"amounts": "5"}, {"amounts": [1], "currency": "XYZ"},
                                 {"amounts": [1], "hundredSpelling": "مية"}])
def test_bad_input(raw):
    with pytest.raises(ValueError):
        normalize_input(raw)
