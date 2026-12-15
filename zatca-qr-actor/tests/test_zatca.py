"""Offline tests for the ZATCA QR Actor logic (no Apify, no network).

Run:  python3 -m pytest zatca-qr-actor/tests
"""
import base64
import json
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from src.zatca import (  # noqa: E402
    QrError, build_qr, build_rows, decode_qr, encode_tlv, normalize_input, normalize_invoice,
)

# Widely published ZATCA example (used by many open-source libraries' READMEs).
BOBS = {"sellerName": "Bobs Records", "vatNumber": "310122393500003", "timestamp": "2022-04-25T15:30:00Z",
        "invoiceTotal": "1000.00", "vatTotal": "150.00"}
BOBS_QR = "AQxCb2JzIFJlY29yZHMCDzMxMDEyMjM5MzUwMDAwMwMUMjAyMi0wNC0yNVQxNTozMDowMFoEBzEwMDAuMDAFBjE1MC4wMA=="
ARABIC = {"sellerName": "شركة التوريدات", "vatNumber": "300000000000003",
          "timestamp": "2026-12-15T17:30:00+03:00", "invoiceTotal": 115, "vatTotal": 15}


def test_known_example_vector():
    assert build_qr(normalize_invoice(BOBS)) == BOBS_QR


def test_length_counts_utf8_bytes_not_characters():
    f = normalize_invoice(ARABIC)
    raw = base64.b64decode(build_qr(f))
    assert raw[0] == 1
    assert raw[1] == len("شركة التوريدات".encode("utf-8")) == 27  # 14 characters, 27 bytes
    assert raw[2:2 + 27].decode("utf-8") == "شركة التوريدات"


def test_round_trip_and_utc_conversion():
    f = normalize_invoice(ARABIC)
    assert f["timestamp"] == "2026-12-15T14:30:00Z"
    assert f["invoiceTotal"] == "115.00" and f["vatTotal"] == "15.00"
    d = decode_qr(build_qr(f))
    assert d["fields"] == f and d["tags"] == [1, 2, 3, 4, 5] and d["phase"] == 1 and d["warnings"] == []


def test_timestamp_without_zone_kept_with_warning():
    f = normalize_invoice({**ARABIC, "timestamp": "2026-12-15T17:30:00"})
    assert f["timestamp"] == "2026-12-15T17:30:00"
    assert any("time zone" in w for w in decode_qr(build_qr(f))["warnings"])


@pytest.mark.parametrize("bad, msg", [
    ({"vatNumber": "12345"}, "15-digit"),
    ({"sellerName": "  "}, "sellerName"),
    ({"timestamp": "15/12/2026"}, "ISO 8601"),
    ({"invoiceTotal": "abc"}, "not a number"),
    ({"vatTotal": -1}, "negative"),
    ({"invoiceTotal": None}, "missing"),
    ({"sellerName": "x" * 256}, "255 bytes"),
])
def test_invalid_invoices(bad, msg):
    with pytest.raises(QrError, match=msg):
        normalize_invoice({**ARABIC, **bad})


def test_vat_warnings():
    d = decode_qr(build_qr(normalize_invoice({**ARABIC, "vatNumber": "123456789012345"})))
    assert any("start and end with 3" in w for w in d["warnings"])
    d = decode_qr(build_qr(normalize_invoice({**ARABIC, "vatTotal": 20})))
    assert any("not 15%" in w and "15.00" in w for w in d["warnings"])
    d = decode_qr(build_qr(normalize_invoice({**ARABIC, "vatTotal": 200})))
    assert any("larger than the invoice total" in w for w in d["warnings"])


def test_amounts_rounded_and_commas_accepted():
    f = normalize_invoice({**ARABIC, "invoiceTotal": "1,150.005", "vatTotal": 150})
    assert f["invoiceTotal"] == "1150.01"


def test_decode_phase2_binary_tags():
    vals = {t: normalize_invoice(BOBS)[k].encode() for t, k in
            [(1, "sellerName"), (2, "vatNumber"), (3, "timestamp"), (4, "invoiceTotal"), (5, "vatTotal")]}
    vals.update({6: b"aGFzaA==", 7: bytes(range(70)), 8: bytes([0x30, 0x56]) + bytes(86), 9: bytes(71)})
    d = decode_qr(encode_tlv(vals))
    assert d["phase"] == 2 and d["tags"] == list(range(1, 10))
    assert base64.b64decode(d["fields"]["signature"]) == bytes(range(70))
    assert d["fields"]["invoiceHash"] == "aGFzaA=="


@pytest.mark.parametrize("payload, msg", [
    ("", "empty"),
    ("not base64!!", "Base64"),
    (base64.b64encode(bytes([1, 10]) + b"abc").decode(), "only 3 are left"),
    (base64.b64encode(bytes([42, 1, 65])).decode(), "unknown tag 42"),
    (base64.b64encode(bytes([1])).decode(), "tag header"),
])
def test_decode_errors(payload, msg):
    with pytest.raises(QrError, match=msg):
        decode_qr(payload)


def test_decode_flags_order_and_missing():
    p = encode_tlv({2: b"300000000000003", 1: b"A"})  # encode_tlv sorts, so build a wrong order by hand
    raw = base64.b64decode(p)
    swapped = raw[3:] + raw[:3]
    d = decode_qr(base64.b64encode(swapped).decode())
    assert any("not in order" in w for w in d["warnings"])
    assert any("Missing required" in w and "timestamp" in w for w in d["warnings"])


def test_decode_ignores_whitespace_and_missing_padding():
    assert decode_qr(" " + BOBS_QR.rstrip("=")[:40] + "\n" + BOBS_QR.rstrip("=")[40:])["fields"] == BOBS


def test_rows_generate_charges_only_ok_rows():
    opts = normalize_input({"invoices": [{**ARABIC, "invoiceNumber": "A1"}, {**ARABIC, "vatNumber": "1"}]})
    rows = build_rows(opts)
    assert [r["ok"] for r in rows] == [True, False]
    assert rows[0]["invoiceNumber"] == "A1" and rows[0]["qrSvg"].lstrip().startswith("<svg")
    assert rows[1]["error"] and rows[1]["qrPayload"] is None


def test_svg_encodes_the_payload():
    segno = pytest.importorskip("segno")
    payload = build_qr(normalize_invoice(ARABIC))
    q = segno.make(payload, error="m")
    assert q.designator  # payload fits a standard QR version
    rows = build_rows(normalize_input({"invoices": [ARABIC], "includeSvg": False}))
    assert "qrSvg" not in rows[0]


def test_rows_decode():
    rows = build_rows(normalize_input({"mode": "decode", "qrCodes": [BOBS_QR, "@@@"]}))
    assert rows[0]["ok"] and rows[0]["fields"]["sellerName"] == "Bobs Records"
    assert not rows[1]["ok"] and "Base64" in rows[1]["error"]


@pytest.mark.parametrize("raw, msg", [
    ({"mode": "x", "invoices": [ARABIC]}, "mode"),
    ({"invoices": []}, "at least one invoice"),
    ({"mode": "decode"}, "at least one QR"),
    ({"invoices": "nope"}, "must be a list"),
])
def test_bad_input(raw, msg):
    with pytest.raises(ValueError, match=msg):
        normalize_input(raw)


def test_input_prefills_run_clean():
    schema = json.loads((ROOT / ".actor/input_schema.json").read_text(encoding="utf-8"))
    gen = build_rows(normalize_input({"invoices": schema["properties"]["invoices"]["prefill"]}))
    dec = build_rows(normalize_input({"mode": "decode", "qrCodes": schema["properties"]["qrCodes"]["prefill"]}))
    assert all(r["ok"] for r in gen + dec)
    assert gen[0]["warnings"] == []


def test_actor_json_files_parse():
    for f in (ROOT / ".actor").glob("*.json"):
        json.loads(f.read_text(encoding="utf-8"))
