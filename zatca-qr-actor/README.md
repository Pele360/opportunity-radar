# ZATCA QR Code Generator & Reader (Saudi E-Invoice)

Make the QR code that Saudi simplified tax invoices must carry, or read any ZATCA e-invoice QR back into plain fields.
Arabic seller names work. One result per invoice or QR, as JSON, CSV or Excel, from the Apify API, on a schedule, or as
a tool for AI agents over MCP.

**Price:** pay per result. Suggested: **$1 per 1,000 QR codes** (event `qr-processed`). Invoices or payloads that fail
are returned with the reason and are **not charged**. The price that applies is the one shown on this Actor's Store page.

مولّد وقارئ رمز الاستجابة السريعة (QR) للفواتير الإلكترونية حسب متطلبات هيئة الزكاة والضريبة والجمارك: أنشئ رمز
الفاتورة المبسطة (الحقول ١ إلى ٥) مع صورة SVG، أو اقرأ أي رمز فاتورة إلى اسم البائع والرقم الضريبي والوقت والإجمالي
والضريبة، مع تنبيه عند وجود أخطاء.

## What it does

**Generate** (`mode: "generate"`): for each invoice you give (seller name, VAT number, time, total incl. VAT, VAT
total) it returns

- `qrPayload`: the Base64 text to put in the QR (TLV fields 1-5, lengths counted in UTF-8 bytes, fixed tag order),
- `qrSvg`: the QR code as an SVG image, ready to place on the invoice,
- `warnings`: things that are valid but look wrong, such as VAT that isn't 15% of the pre-VAT amount, a VAT number
  that doesn't start and end with 3, or a time with no time zone.

Times with a zone (e.g. `+03:00` Riyadh time) are written in UTC with a trailing `Z`, as in ZATCA's examples.

**Read** (`mode: "decode"`): for each Base64 payload (what a phone QR scanner shows when you scan an invoice) it returns
the seller name, VAT number, time, total and VAT, the Phase 2 fields if present (invoice hash, signature, public key,
ZATCA's key signature, as Base64), whether it is a Phase 1 or Phase 2 QR, and problems such as tags out of order,
missing fields, broken lengths or bad Base64.

## What it does not do

- It does **not** create the Phase 2 ("integration") cryptographic stamp (tags 6-9), and it does **not** verify
  signatures. Those need your ZATCA-issued certificate, the signed invoice XML and ZATCA's onboarding (Fatoora portal).
- It doesn't send anything to ZATCA and keeps no data after the run.
- It is a developer tool, not tax advice. Check your obligations (and your integration wave) with ZATCA or your adviser.

## Who it's for

- **Developers** adding a ZATCA QR to an invoice, POS or store system, without adding a library to their stack.
- **Accountants and auditors** checking a batch of supplier invoices' QR payloads in a spreadsheet.
- **AI agents** that need to make or read a Saudi invoice QR correctly (byte lengths, tag order) instead of guessing.

## Quick start

Generate:

```json
{
  "mode": "generate",
  "invoices": [
    { "invoiceNumber": "INV-1001", "sellerName": "شركة المثال للتجارة", "vatNumber": "300000000000003",
      "timestamp": "2026-12-15T17:30:00+03:00", "invoiceTotal": 115, "vatTotal": 15 }
  ]
}
```

Read:

```json
{
  "mode": "decode",
  "qrCodes": ["AQxCb2JzIFJlY29yZHMCDzMxMDEyMjM5MzUwMDAwMwMUMjAyMi0wNC0yNVQxNTozMDowMFoEBzEwMDAuMDAFBjE1MC4wMA=="]
}
```

That payload is the widely published example (seller "Bobs Records"); this Actor generates exactly the same text from
the same fields, which the tests check.

## Output (one row per invoice or payload)

| Field | Meaning |
|---|---|
| `ok` | `true` = processed and charged; `false` = failed, see `error`, not charged |
| `phase` | `1` = tags 1-5; `2` = also has tags 6-9 |
| `qrPayload` | Base64 text in the QR |
| `fields` | `sellerName`, `vatNumber`, `timestamp`, `invoiceTotal`, `vatTotal` (+ Phase 2 fields when reading) |
| `warnings` | Valid but suspicious values |
| `qrSvg` | QR image (generate mode, `includeSvg: true`) |

## Limits

Up to 10,000 invoices or payloads per run. Each text field must fit in 255 bytes of UTF-8 (the TLV length byte).

## How it was checked

30 offline tests: the published example vector, Arabic byte lengths, UTC conversion, Phase 2 payloads with binary tags,
broken payloads, input errors. The generated image was scanned back with OpenCV's QR reader and matched the payload.
