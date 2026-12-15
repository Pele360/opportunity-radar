"""Offline tests for the Arabic Text Normalizer logic (no Apify, no network).

Run:  python3 arabic-text-actor/tests/test_arabic.py
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from src.arabic import (  # noqa: E402
    DEFAULTS, build_rows, from_buckwalter, normalize_input, to_buckwalter, to_simple,
)


def run(**kw):
    return build_rows(normalize_input(kw))


def test_schemas_parse_and_match_code():
    for p in (ROOT / ".actor").glob("*.json"):
        json.loads(p.read_text(encoding="utf-8"))
    schema = json.loads((ROOT / ".actor/input_schema.json").read_text(encoding="utf-8"))
    for name, prop in schema["properties"].items():
        assert name in DEFAULTS, name
        assert prop.get("description"), name
        if "default" in prop:
            assert prop["default"] == DEFAULTS[name], name
        if "enum" in prop:
            assert DEFAULTS[name] in prop["enum"], name


def test_default_cleaning():
    [r] = run(text="مُحَمَّدٌ  رَسُولُ  اللّٰهِ ١٢٣")
    assert r["normalized"] == "محمد رسول الله 123"
    assert r["diacriticsRemoved"] > 5
    assert r["isArabic"] is True
    assert r["words"] == 4


def test_tatweel_alef_ya():
    [r] = run(text="محـــمد أحمد إبراهيم آمنة مصطفى")
    assert r["normalized"] == "محمد احمد ابراهيم امنة مصطفي"


def test_optional_folds_off_by_default_then_on():
    [r] = run(text="مدرسة مسؤول رئيس")
    assert r["normalized"] == "مدرسة مسؤول رئيس"
    [r] = run(text="مدرسة مسؤول رئيس", normalizeTaMarbuta=True, normalizeHamza=True)
    assert r["normalized"] == "مدرسه مسوول رييس"


def test_digits_modes():
    assert run(text="رقم ٤٥ و۶", digits="western")[0]["normalized"] == "رقم 45 و6"
    assert run(text="رقم 45", digits="arabic-indic")[0]["normalized"] == "رقم ٤٥"
    assert run(text="رقم ٤٥", digits="keep")[0]["normalized"] == "رقم ٤٥"


def test_punctuation():
    [r] = run(text="مرحبا، كيف حالك؟ تمام!", removePunctuation=True)
    assert r["normalized"] == "مرحبا كيف حالك تمام"


def test_buckwalter_round_trip():
    s = "السَّلامُ عَلَيْكُمْ"
    assert from_buckwalter(to_buckwalter(s)) == s
    [r] = run(text="كتاب", transliteration="buckwalter")
    assert r["transliteration"] == "ktAb" and r["transliterationScheme"] == "buckwalter"


def test_simple_transliteration():
    assert to_simple("مُحَمَّد") == "muhammad"
    [r] = run(text="شكرا", transliteration="simple")
    assert r["transliteration"] == "shkra"


def test_many_texts_and_limit():
    rows = run(text="أ", texts=["ب", " ", "ج"], maxResults=3)
    assert [r["index"] for r in rows] == [1, 2]  # blank text skipped, limit applied to input order
    assert [r["normalized"] for r in rows] == ["ا", "ب"]


def test_non_arabic_flagged():
    [r] = run(text="Hello world")
    assert r["isArabic"] is False and r["normalized"] == "Hello world"


def test_keep_diacritics():
    [r] = run(text="مُحَمَّد", removeDiacritics=False, transliteration="simple")
    assert r["normalized"] == "مُحَمَّد" and r["diacriticsRemoved"] == 0
    assert r["transliteration"] == "muhammad"


def test_bad_input():
    for bad in ({}, {"text": "  "}, {"text": "x", "digits": "roman"}, {"texts": "x", "foo": 1},
                {"text": "x", "maxResults": 0}, {"text": "x", "removeDiacritics": "yes"}):
        try:
            normalize_input(bad)
        except ValueError:
            continue
        raise AssertionError(f"accepted {bad}")


if __name__ == "__main__":
    fns = [v for k, v in dict(globals()).items() if k.startswith("test_")]
    for f in fns:
        f()
    print(f"{len(fns)} passed")
