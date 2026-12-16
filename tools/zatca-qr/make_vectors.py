"""Test vectors for the ZATCA QR browser tool (docs/zatca-qr/zatca.js), made by the Apify Actor's
tested Python logic (zatca-qr-actor/src/zatca.py), so the two can't drift apart.

    python3 tools/zatca-qr/make_vectors.py          # rewrite tools/zatca-qr/vectors.json
    python3 tools/zatca-qr/make_vectors.py --check  # exit 1 if vectors.json is stale
    node tools/zatca-qr/test.mjs                    # check the JS against vectors.json
"""
import base64
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "zatca-qr-actor"))
from src.zatca import QrError, build_qr, decode_qr, encode_tlv, normalize_invoice  # noqa: E402

OUT = Path(__file__).with_name("vectors.json")
BASE = {"sellerName": "Bobs Records", "vatNumber": "310122393500003", "timestamp": "2022-04-25T15:30:00Z",
        "invoiceTotal": "1000.00", "vatTotal": "150.00"}

INVOICES = [
    BASE,
    {"sellerName": "شركة المثال للتجارة", "vatNumber": "300000000000003", "timestamp": "2026-12-15T17:30:00+03:00",
     "invoiceTotal": 115, "vatTotal": 15},
    {**BASE, "timestamp": "2026-12-15T17:30:00"},
    {**BASE, "timestamp": "2026-12-15 08:05:09.123456-0430"},
    {**BASE, "timestamp": "2026-01-01T00:30+03:00"},
    {**BASE, "vatNumber": " 3101 2239 3500 003 "},
    {**BASE, "vatNumber": "123456789012345"},
    {**BASE, "invoiceTotal": "1,234.565", "vatTotal": "161.025"},
    {**BASE, "invoiceTotal": "0.005", "vatTotal": "0"},
    {**BASE, "invoiceTotal": 99.994, "vatTotal": 13.04},
    {**BASE, "invoiceTotal": "100", "vatTotal": "200"},
    {**BASE, "invoiceTotal": "100", "vatTotal": "0"},
    {**BASE, "invoiceTotal": "1e3", "vatTotal": "130.43"},
    {**BASE, "sellerName": "مؤسسة " + "ب" * 120},
    # errors
    {**BASE, "vatNumber": "12345"},
    {**BASE, "sellerName": "  "},
    {**BASE, "timestamp": "15/12/2026"},
    {**BASE, "timestamp": "2026-02-30T10:00:00Z"},
    {**BASE, "timestamp": "2026-12-15T25:00:00Z"},
    {**BASE, "invoiceTotal": "abc"},
    {**BASE, "vatTotal": -1},
    {**BASE, "invoiceTotal": None},
    {**BASE, "sellerName": "x" * 256},
    {**BASE, "sellerName": "ع" * 128},
]


def tlv(*pairs):
    return encode_tlv({t: (v if isinstance(v, bytes) else v.encode()) for t, v in pairs})


def raw_b64(b):
    return base64.b64encode(b).decode()


PAYLOADS = [
    build_qr(normalize_invoice(BASE)),
    build_qr(normalize_invoice(INVOICES[1])),
    "  AQxCb2JzIFJlY29yZHMCDzMxMDEyMjM5MzUwMDAwMwMUMjAyMi0wNC0yNVQxNTozMDowMFoEBzEwMDAuMDAFBjE1MC4wMA\n",
    tlv((1, "A"), (2, "310122393500003"), (3, "2022-04-25T15:30:00Z"), (4, "100.00"), (5, "15.00"),
        (6, "aGFzaA=="), (7, b"\x30\x45\x02\x21\x00\xff"), (8, b"\x04" + bytes(range(64))), (9, b"\x30\x02\x01\x00")),
    tlv((1, "A"), (2, "310122393500003"), (3, "2022-04-25T15:30:00Z"), (4, "100.00"), (5, "15.00"), (6, "x")),
    raw_b64(bytes([2, 15]) + b"310122393500003" + bytes([1, 1]) + b"A"),
    tlv((1, "A"), (2, "3101")),
    tlv((1, "A"), (2, "310122393500003"), (3, "2026-12-15T10:00:00"), (4, "12x"), (5, "1.50")),
    tlv((1, "A"), (2, "210122393500002"), (3, "2026-12-15T10:00:00Z"), (4, "100"), (5, "10")),
    raw_b64(bytes([1, 1]) + b"A" + bytes([1, 1]) + b"B"),
    "",
    "   ",
    "not base64!!",
    raw_b64(bytes([1, 5]) + b"AB"),
    raw_b64(bytes([1, 1]) + b"A" + bytes([7])),
    raw_b64(bytes([10, 1]) + b"A"),
    raw_b64(bytes([1, 2]) + b"\xff\xfe"),
    "QUJD",
]


def run(fn, arg):
    try:
        return {"ok": fn(arg)}
    except QrError as e:
        return {"error": str(e)}


def make():
    inv = [{"input": i, "expect": run(lambda x: (lambda f: {"fields": f, "payload": build_qr(f)})(normalize_invoice(x)), i)}
           for i in INVOICES]
    dec = [{"input": p, "expect": run(decode_qr, p)} for p in PAYLOADS]
    return json.dumps({"invoices": inv, "payloads": dec}, ensure_ascii=False, indent=1) + "\n"


if __name__ == "__main__":
    text = make()
    if "--check" in sys.argv:
        if OUT.read_text(encoding="utf-8") != text:
            sys.exit("vectors.json is stale: run python3 tools/zatca-qr/make_vectors.py")
        print("vectors.json up to date")
    else:
        OUT.write_text(text, encoding="utf-8")
        print("wrote", OUT)
