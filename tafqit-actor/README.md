# Amount in Words: Arabic & English (Tafqit) for Invoices

Turn amounts into correct Arabic words, as written on invoices, cheques, receipts and contracts in Saudi Arabia, the
Gulf, Jordan and Egypt, plus the same amount in English words. Bulk: one result per amount, as JSON, CSV or Excel,
from the Apify API, on a schedule, or as a tool for AI agents over MCP.

**Price:** pay per result. Suggested: **$1 per 1,000 amounts** (event `amount-converted`). Amounts that fail are
returned with the reason and are **not charged**. The price that applies is the one shown on this Actor's Store page.

تفقيط المبالغ: حوّل أي مبلغ إلى كتابة عربية صحيحة نحويًا كما تُكتب في الفواتير والشيكات والعقود، مثل
«فقط ألف ومائتان وخمسة وثلاثون ريالًا سعوديًا وخمسون هللةً لا غير»، مع الصيغة الإنجليزية. يدعم الريال السعودي
والدرهم الإماراتي والدينار الكويتي والبحريني والأردني والريال القطري والعماني والجنيه المصري والدولار.

Try one amount free in your browser first: [Amount in Words, Arabic & English](https://pele360.github.io/opportunity-radar/amount-in-words/) (same logic, checked against this Actor in CI).

## Example

Input `1235.5` (SAR):

| Field | Value |
|---|---|
| `arabic` | فقط ألف ومائتان وخمسة وثلاثون ريالًا سعوديًا وخمسون هللةً لا غير |
| `english` | One thousand two hundred thirty-five Saudi riyals and fifty halalas only |
| `amount` | 1235.50 |

More: `2000` → «فقط ألفا ريال سعودي لا غير», `11000` → «فقط أحد عشر ألف ريال سعودي لا غير»,
`0.03` → «فقط ثلاث هللات لا غير», `1250.750 KWD` → «فقط ألف ومائتان وخمسون دينارًا كويتيًا وسبعمائة وخمسون فلسًا لا غير».

## Why not a simple lookup

Arabic numbers change with the counted noun, and most quick converters get this wrong. This Actor follows the rules:

- 1 and 2 put the noun first: «ريال واحد», «ريالان».
- 3 to 10 take the opposite gender and a plural noun: «ثلاثة ريالات» but «ثلاث هللات».
- 11 to 99 take a singular noun with tanween: «أحد عشر ريالًا», «خمسون هللةً».
- Round hundreds and thousands take a singular noun, and duals lose their nun before it: «مائتا ريال», «ألفا ريال».
- Thousands and millions follow the same rules: «ثلاثة آلاف», «أحد عشر ألفًا», «مائة ألف».
- Amounts above 100 that end in 01 or 02 are written «مائة وواحد ريال», the form used on most Gulf invoices.

## Input

```json
{
  "amounts": [1235.5, {"id": "INV-1001", "amount": "2000"}, {"id": "INV-1002", "amount": "1250.750", "currency": "KWD"}],
  "currency": "SAR",
  "addOnly": true,
  "hundredSpelling": "مائة",
  "tanween": true
}
```

- `amounts`: numbers, texts (`"1,235.50"`, Arabic digits `"١٢٣٤٫٥٠"`) or objects with `id`, `amount` and an optional
  `currency`. Up to 10,000 per run, below one trillion, no negatives.
- `currency`: SAR, AED, KWD, BHD, QAR, OMR, JOD, EGP or USD. Amounts are rounded half-up to the currency's decimals
  (3 for KWD, BHD, OMR and JOD), with a warning if that changes the value.
- `addOnly`: wrap as «فقط … لا غير» / "… only" (default on).
- `hundredSpelling`: «مائة» (default) or «مئة».
- `tanween`: turn off to write «ريالا» instead of «ريالًا».

## Output

One row per amount: `index`, `id`, `ok`, `amount`, `currency`, `main`, `sub`, `arabic`, `english`, `warnings`,
`error`. The **Overview** table view shows them side by side.

## Who it's for

- **Accountants and finance teams** filling the amount-in-words line on a batch of invoices, cheques or payment
  vouchers from a spreadsheet.
- **Developers** of invoicing, POS and ERP systems in the Gulf who need tafqit without adding a library.
- **No-code users** in Make, Zapier or n8n (via the Apify integration) and **AI agents** that would otherwise guess
  Arabic grammar.

## Limits

- Whole amounts up to 999,999,999,999 in Modern Standard Arabic, nominative case (as on invoices).
- It writes words; it doesn't check what an amount should be. Check your document's legal requirements yourself.
- Keeps no data after the run.
