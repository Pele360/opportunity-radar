"""ZATCA (Saudi e-invoicing) QR code logic: build, read and check the TLV/Base64 QR payload.

No Apify and no network here, so it can be tested offline.

The QR on a Saudi simplified tax invoice holds TLV fields (1 tag byte, 1 length byte that counts
UTF-8 BYTES, then the value), concatenated in tag order and Base64-encoded:
  1 seller name · 2 seller VAT number · 3 timestamp · 4 invoice total incl. VAT · 5 VAT total
  (Phase 1, "generation"), plus in Phase 2 ("integration"):
  6 invoice XML hash · 7 ECDSA signature · 8 public key · 9 ZATCA's signature on the key.

This module GENERATES Phase 1 payloads (tags 1-5) and READS payloads with any of tags 1-9.
It never creates or verifies the Phase 2 cryptographic stamp: that needs the taxpayer's
ZATCA-issued certificate and the signed invoice XML.
"""
from __future__ import annotations

import base64
import binascii
import datetime as dt
import re
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation

TAG_NAMES = {
    1: "sellerName",
    2: "vatNumber",
    3: "timestamp",
    4: "invoiceTotal",
    5: "vatTotal",
    6: "invoiceHash",
    7: "signature",
    8: "publicKey",
    9: "certificateSignature",
}
TEXT_TAGS = {1, 2, 3, 4, 5, 6}
STANDARD_VAT_RATE = Decimal("0.15")
MAX_ITEMS = 10_000

DEFAULTS = {
    "mode": "generate",
    "invoices": [],
    "qrCodes": [],
    "includeSvg": True,
    "timestampToUtc": True,
}


class QrError(ValueError):
    """The input can't be turned into (or read as) a ZATCA QR payload."""


# ---------- field checks ----------

def _money(value, field: str) -> Decimal:
    if isinstance(value, bool) or value is None or (isinstance(value, str) and not value.strip()):
        raise QrError(f"{field} is missing")
    try:
        d = Decimal(str(value).strip().replace(",", ""))
    except InvalidOperation:
        raise QrError(f"{field} is not a number: {value!r}") from None
    if not d.is_finite():
        raise QrError(f"{field} is not a number: {value!r}")
    if d < 0:
        raise QrError(f"{field} can't be negative")
    return d.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def parse_timestamp(value) -> tuple[dt.datetime, bool]:
    """ISO 8601 date-time → (datetime, has_timezone). Accepts a trailing Z."""
    if not isinstance(value, str) or not value.strip():
        raise QrError("timestamp is missing")
    s = value.strip()
    if not re.match(r"^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}", s):
        raise QrError(f"timestamp must be ISO 8601 like 2026-12-15T14:30:00Z, got {value!r}")
    try:
        t = dt.datetime.fromisoformat(s[:-1] + "+00:00" if s.endswith(("Z", "z")) else s)
    except ValueError:
        raise QrError(f"timestamp must be ISO 8601 like 2026-12-15T14:30:00Z, got {value!r}") from None
    return t, t.tzinfo is not None


def check_fields(f: dict) -> list[str]:
    """Warnings (not errors) about values that are valid TLV but look wrong for a Saudi invoice."""
    warnings = []
    vat = f.get("vatNumber", "")
    if re.fullmatch(r"\d{15}", vat) and not (vat.startswith("3") and vat.endswith("3")):
        warnings.append("Saudi VAT registration numbers normally start and end with 3; check the number.")
    try:
        total, vat_total = Decimal(f["invoiceTotal"]), Decimal(f["vatTotal"])
    except (KeyError, InvalidOperation):
        return warnings
    if vat_total > total:
        warnings.append("VAT total is larger than the invoice total.")
    elif total > 0:
        expected = (total * STANDARD_VAT_RATE / (1 + STANDARD_VAT_RATE)).quantize(Decimal("0.01"), ROUND_HALF_UP)
        if abs(expected - vat_total) > Decimal("0.01"):
            warnings.append(f"VAT total is not 15% of the pre-VAT amount (that would be {expected}). "
                            "Fine if the invoice has zero-rated or exempt items.")
    ts = f.get("timestamp", "")
    if ts:
        try:
            _, has_tz = parse_timestamp(ts)
            if not has_tz:
                warnings.append("Timestamp has no time zone; ZATCA examples use UTC with a trailing Z.")
        except QrError as e:
            warnings.append(str(e))
    return warnings


def normalize_invoice(inv: dict, to_utc: bool = True) -> dict:
    """Validate one invoice's Phase 1 fields and return them as the exact strings that go in the QR."""
    if not isinstance(inv, dict):
        raise QrError("each invoice must be an object")
    name = str(inv.get("sellerName") or "").strip()
    if not name:
        raise QrError("sellerName is missing")
    vat = re.sub(r"\s", "", str(inv.get("vatNumber") or ""))
    if not re.fullmatch(r"\d{15}", vat):
        raise QrError(f"vatNumber must be the 15-digit VAT registration number, got {inv.get('vatNumber')!r}")
    t, has_tz = parse_timestamp(inv.get("timestamp"))
    if has_tz and to_utc:
        ts = t.astimezone(dt.timezone.utc).replace(microsecond=0).strftime("%Y-%m-%dT%H:%M:%SZ")
    else:
        ts = str(inv.get("timestamp")).strip()
    total = _money(inv.get("invoiceTotal"), "invoiceTotal")
    vat_total = _money(inv.get("vatTotal"), "vatTotal")
    fields = {"sellerName": name, "vatNumber": vat, "timestamp": ts,
              "invoiceTotal": f"{total:.2f}", "vatTotal": f"{vat_total:.2f}"}
    for tag in range(1, 6):
        if len(fields[TAG_NAMES[tag]].encode("utf-8")) > 255:
            raise QrError(f"{TAG_NAMES[tag]} is longer than 255 bytes in UTF-8")
    return fields


# ---------- TLV ----------

def encode_tlv(values: dict[int, bytes]) -> str:
    out = bytearray()
    for tag in sorted(values):
        v = values[tag]
        if len(v) > 255:
            raise QrError(f"tag {tag} is longer than 255 bytes")
        out += bytes([tag, len(v)]) + v
    return base64.b64encode(bytes(out)).decode("ascii")


def build_qr(fields: dict) -> str:
    """Phase 1 payload (tags 1-5) from normalize_invoice() output."""
    return encode_tlv({tag: fields[TAG_NAMES[tag]].encode("utf-8") for tag in range(1, 6)})


def decode_qr(payload: str) -> dict:
    """Read a Base64 TLV payload. Returns {"fields": {...}, "tags": [...], "phase": 1|2, "warnings": [...]}."""
    if not isinstance(payload, str) or not payload.strip():
        raise QrError("QR payload is empty")
    s = re.sub(r"\s", "", payload)
    try:
        raw = base64.b64decode(s + "=" * (-len(s) % 4), validate=True)
    except (binascii.Error, ValueError):
        raise QrError("QR payload is not valid Base64") from None
    fields, tags, warnings = {}, [], []
    i = 0
    while i < len(raw):
        if i + 2 > len(raw):
            raise QrError(f"payload ends in the middle of a tag header at byte {i}")
        tag, length = raw[i], raw[i + 1]
        value = raw[i + 2:i + 2 + length]
        if len(value) != length:
            raise QrError(f"tag {tag} says {length} bytes but only {len(value)} are left")
        if tag not in TAG_NAMES:
            raise QrError(f"unknown tag {tag} at byte {i}; this is not a ZATCA QR payload")
        if tag in TEXT_TAGS:
            try:
                fields[TAG_NAMES[tag]] = value.decode("utf-8")
            except UnicodeDecodeError:
                raise QrError(f"tag {tag} ({TAG_NAMES[tag]}) is not valid UTF-8 text") from None
        else:
            fields[TAG_NAMES[tag]] = base64.b64encode(value).decode("ascii")
        tags.append(tag)
        i += 2 + length
    if len(set(tags)) != len(tags):
        warnings.append("A tag appears more than once.")
    if tags != sorted(tags):
        warnings.append("Tags are not in order 1, 2, 3 …; ZATCA requires the fixed order.")
    missing = [TAG_NAMES[t] for t in range(1, 6) if t not in tags]
    if missing:
        warnings.append("Missing required field(s): " + ", ".join(missing) + ".")
    phase2 = [t for t in tags if t >= 6]
    if phase2 and sorted(phase2) != [6, 7, 8, 9]:
        warnings.append("Only some Phase 2 tags (6-9) are present; a Phase 2 QR has all four.")
    for k in ("invoiceTotal", "vatTotal"):
        if k in fields:
            try:
                Decimal(fields[k])
            except InvalidOperation:
                warnings.append(f"{k} is not a number: {fields[k]!r}.")
    if "vatNumber" in fields and not re.fullmatch(r"\d{15}", fields["vatNumber"]):
        warnings.append("vatNumber is not 15 digits.")
    warnings += check_fields(fields)
    return {"fields": fields, "tags": tags, "phase": 2 if phase2 else 1, "warnings": warnings}


def qr_svg(payload: str) -> str:
    """SVG image of the QR (needs the pure-Python 'segno' package)."""
    import io

    import segno
    buf = io.BytesIO()
    segno.make(payload, error="m").save(buf, kind="svg", scale=4, border=4, xmldecl=False)
    return buf.getvalue().decode("utf-8")


# ---------- Actor input → rows ----------

def normalize_input(raw) -> dict:
    opts = dict(DEFAULTS)
    if raw:
        if not isinstance(raw, dict):
            raise ValueError("input must be a JSON object")
        opts.update({k: v for k, v in raw.items() if k in DEFAULTS and v is not None})
    if opts["mode"] not in ("generate", "decode"):
        raise ValueError('mode must be "generate" or "decode"')
    for k in ("invoices", "qrCodes"):
        if not isinstance(opts[k], list):
            raise ValueError(f"{k} must be a list")
        if len(opts[k]) > MAX_ITEMS:
            raise ValueError(f"at most {MAX_ITEMS} {k} per run")
    items = opts["invoices"] if opts["mode"] == "generate" else opts["qrCodes"]
    if not items:
        raise ValueError("add at least one invoice" if opts["mode"] == "generate" else "add at least one QR payload")
    opts["includeSvg"] = bool(opts["includeSvg"])
    opts["timestampToUtc"] = bool(opts["timestampToUtc"])
    return opts


def build_rows(opts: dict) -> list[dict]:
    """One row per input item. Rows with ok=False are reported but must not be charged."""
    rows = []
    if opts["mode"] == "generate":
        for n, inv in enumerate(opts["invoices"], 1):
            ref = inv.get("invoiceNumber") if isinstance(inv, dict) else None
            try:
                fields = normalize_invoice(inv, opts["timestampToUtc"])
                payload = build_qr(fields)
                row = {"index": n, "invoiceNumber": ref, "ok": True, "mode": "generate", "phase": 1,
                       "qrPayload": payload, "fields": fields, "warnings": check_fields(fields), "error": None}
                if opts["includeSvg"]:
                    row["qrSvg"] = qr_svg(payload)
            except QrError as e:
                row = {"index": n, "invoiceNumber": ref, "ok": False, "mode": "generate", "phase": None,
                       "qrPayload": None, "fields": None, "warnings": [], "error": str(e)}
            rows.append(row)
    else:
        for n, payload in enumerate(opts["qrCodes"], 1):
            try:
                d = decode_qr(payload)
                rows.append({"index": n, "ok": True, "mode": "decode", "phase": d["phase"], "qrPayload": payload,
                             "fields": d["fields"], "tags": d["tags"], "warnings": d["warnings"], "error": None})
            except QrError as e:
                rows.append({"index": n, "ok": False, "mode": "decode", "phase": None,
                             "qrPayload": payload if isinstance(payload, str) else None,
                             "fields": None, "tags": None, "warnings": [], "error": str(e)})
    return rows
