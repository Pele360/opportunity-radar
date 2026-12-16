"""Test vectors for the free Amount in Words browser tool (docs/amount-in-words/tafqit.js), made by the
tafqit Apify Actor's tested Python logic (tafqit-actor/src/tafqit.py), so the two can't drift apart.

    python3 tools/tafqit/make_vectors.py          # rewrite tools/tafqit/vectors.json
    python3 tools/tafqit/make_vectors.py --check  # exit 1 if vectors.json is stale
    node tools/tafqit/test.mjs                    # check the JS against vectors.json

Readable vectors cover amounts, currencies, options and errors. Exhaustive ranges (every number
0-20,000 in each grammar mode, plus a fixed random sample up to 10**12) are stored as SHA-256 digests
to keep the file small; on a digest mismatch, test.mjs names the range.
"""
import hashlib
import json
import random
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tafqit-actor"))
from src.tafqit import CURRENCIES, amount_in_words, english_words, number_words  # noqa: E402

OUT = Path(__file__).with_name("vectors.json")

AMOUNTS = [
    "0", "0.01", "0.02", "0.03", "0.10", "0.11", "0.99", "1", "2", "3", "10", "11", "12", "19", "20", "21", "22",
    "99", "100", "101", "102", "103", "110", "111", "200", "201", "300", "999", "1000", "1001", "1002", "1200",
    "2000", "2002", "3000", "10000", "11000", "100000", "101000", "102000", "200000", "250000", "1000000",
    "2000000", "3000000", "11000000", "1000000000", "2000000000", "999999999999.99", "1235.50", "1235.5",
    "1,235.50", "١٢٣٥٫٥٠", "۱۲۳۵", "١٬٢٣٥", " 42 ", "+7", "5.", ".5", "1e3", "1E-2", "1.2345e2",
    "12.345", "12.355", "12.3449", "0.005", "0.004", "0.0000001234", "1.230", "999999999999.995",
]
OPTIONS = [
    {"currency": "SAR"},
    {"currency": "SAR", "miah": "مئة"},
    {"currency": "SAR", "only": False},
    {"currency": "SAR", "tanween": False},
]
ERRORS = ["", "   ", "abc", "1.2.3", "-5", "-0.01", "Infinity", "NaN", ".", "1e", "1e12", "1000000000000",
          "999999999999.996", "1e999"]


def run(value, currency="SAR", miah="مائة", only=True, tanween=True):
    try:
        return {"ok": amount_in_words(value, currency, miah, only, tanween)}
    except ValueError as e:
        return {"error": str(e)}


def digest(lines):
    return hashlib.sha256("\n".join(lines).encode("utf-8")).hexdigest()


def build():
    amounts = []
    for opts in OPTIONS:
        for a in AMOUNTS:
            amounts.append({"input": a, **opts, "expect": run(a, opts["currency"], opts.get("miah", "مائة"),
                                                               opts.get("only", True), opts.get("tanween", True))})
    for code in CURRENCIES:
        for a in ["1", "2", "3", "11", "100", "101", "1250.75", "0.001", "0.003", "0.011", "1.5", "12.3456",
                  "2000.002", "0.5"]:
            amounts.append({"input": a, "currency": code, "expect": run(a, code)})
    for a in ERRORS + [None, True, 1235, 0, 1235.5]:
        amounts.append({"input": a, "currency": "SAR", "expect": run(a)})
    amounts.append({"input": "5", "currency": "xyz", "expect": run("5", "xyz")})
    amounts.append({"input": "5", "currency": " kwd ", "expect": run("5", " kwd ")})

    ranges = {}
    for fem in (False, True):
        for miah in ("مائة", "مئة"):
            for before in (False, True):
                key = f"number_words 0-20000 feminine={fem} miah={miah} before_noun={before}"
                ranges[key] = digest(number_words(n, fem, miah, before) for n in range(20001))
    ranges["english_words 0-20000"] = digest(english_words(n) for n in range(20001))
    rng = random.Random(20261216)
    sample = sorted({rng.randrange(10 ** rng.randint(1, 12)) for _ in range(4000)})
    ranges["sample"] = {"numbers": sample}
    ranges["sample number_words"] = digest(number_words(n) for n in sample)
    ranges["sample number_words before_noun"] = digest(number_words(n, False, "مائة", True) for n in sample)
    ranges["sample english_words"] = digest(english_words(n) for n in sample)
    for code in CURRENCIES:
        per = CURRENCIES[code][2]
        vals = [f"{n}.{(n * 7919) % per:0{len(str(per)) - 1}d}" for n in sample[::8]]
        ranges[f"sample amounts {code}"] = {"inputs": vals, "sha256": digest(
            json.dumps(run(v, code), ensure_ascii=False, sort_keys=True) for v in vals)}
    return {"amounts": amounts, "digests": ranges}


def main():
    text = json.dumps(build(), ensure_ascii=False, indent=1) + "\n"
    if "--check" in sys.argv:
        if not OUT.exists() or OUT.read_text(encoding="utf-8") != text:
            print("tools/tafqit/vectors.json is stale: run python3 tools/tafqit/make_vectors.py")
            sys.exit(1)
        print("vectors.json up to date")
        return
    OUT.write_text(text, encoding="utf-8")
    print(f"wrote {OUT} ({len(text) // 1024} KB)")


if __name__ == "__main__":
    main()
