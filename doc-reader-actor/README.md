# Document to Markdown with Arabic OCR: PDF, Word, Excel, Scans

Turn PDFs, scanned pages, photos of documents, Word, Excel and PowerPoint files into clean Markdown that AI agents,
chatbots and RAG pipelines can use straight away. Tables stay tables. Scans are read with OCR. Arabic right-to-left
text comes out in the right order, which most PDF tools get wrong.

**Price:** pay per result. One charge per document converted, plus one per page that needs OCR. Failed documents are
not charged. The prices that apply are the ones shown on this Actor's Store page.

## Why this one

Most PDF-to-text tools were built for English. On Arabic PDFs they typically:

- print words backwards inside tables (ةنيدملا instead of المدينة),
- break the lam-alef ligature, so الإيرادات comes out as اإليرادات and خلال as خالل,
- move numbers and percent signs to the wrong place (٪١٢ instead of ١٢٪),
- leave invisible direction marks in the text that break search and embeddings.

This Actor fixes all four, keeps tables as Markdown tables, and falls back to OCR (Arabic + English by default) only
on pages that need it, so born-digital PDFs stay fast and cheap.

## What it reads

| Input | How |
|---|---|
| PDF with text | Embedded text, headings and tables. Arabic pages use a right-to-left aware reader. |
| Scanned PDF, or PDF with garbled text | OCR, page by page (`ocrMode: auto`). Blurry or noisy scans get a second, cleaned-up pass. |
| Images (PNG, JPG, TIFF, WEBP, GIF, BMP) | OCR |
| Word (.docx) | Headings, lists and tables |
| Excel (.xlsx) | One Markdown table per sheet (up to 2,000 rows each) |
| PowerPoint (.pptx) | Text, tables and speaker notes, slide by slide |
| CSV, TXT, MD | Tables and text (Arabic Windows-1256 files are decoded too) |

Up to 50 MB per file. Old binary .doc, .xls and .ppt files are not supported.

## Quick start

```json
{
  "documentUrls": [
    { "url": "https://example.com/annual-report-ar.pdf" },
    { "url": "https://example.com/invoice-scan.jpg" }
  ],
  "ocrMode": "auto",
  "ocrLanguages": ["ara", "eng"]
}
```

Each document becomes one dataset item:

```json
{
  "url": "https://example.com/annual-report-ar.pdf",
  "fileName": "annual-report-ar.pdf",
  "fileType": "pdf",
  "status": "ok",
  "markdown": "التقرير السنوي ...\n\n| البند | 2024 | 2025 | التغير |\n| --- | --- | --- | --- |\n| الإيرادات | 120.5 | 130.7 | 8.5% |",
  "pageCount": 2,
  "ocrPageCount": 0,
  "tableCount": 2,
  "arabicShare": 0.71,
  "mainLanguage": "arabic",
  "truncated": false,
  "warnings": []
}
```

Turn on `includePages` to also get the Markdown of each page, for citing page numbers.

## Input

| Field | Default | What it does |
|---|---|---|
| `documentUrls` | (required) | Direct links to the files. |
| `ocrMode` | `auto` | `auto`: OCR only scanned or garbled pages. `always`: OCR every page. `never`: embedded text only. |
| `ocrLanguages` | `["ara","eng"]` | Any of Arabic, English, French, Urdu, Persian. Fewer is faster and more accurate. |
| `maxPagesPerDocument` | `200` | Longer PDFs are cut and marked `truncated`. |
| `includePages` | `false` | Adds a `pages` list with per-page Markdown and whether OCR was used. |
| `maxConcurrency` | `3` | Parallel downloads. |

## For AI agents (MCP)

Add the Actor to the Apify MCP server and an agent can call it with a list of document links and read the
`markdown` field. The output is small, structured and ready to chunk for retrieval.

## Spending limits

If you set a maximum charge for a run, the Actor checks it before every OCR page and stops cleanly when the limit is
reached, so a long scanned PDF never costs more than you allowed.

## Limits

- OCR quality depends on the scan. Arabic-Indic digits (٠-٩) are read by a dedicated model. In our test on 45
  simulated Arabic scans (clean, fax and phone photo; not real customer documents) 96% of numbers were right.
  Numbers it is unsure of are listed in `warnings`: check those against the scan before relying on them.
- Complex multi-column layouts are read top to bottom; tables without borders in Arabic PDFs are detected from column
  alignment.
- Password-protected PDFs are not supported.

## More Actors by pele360

- [LLM API Prices](https://apify.com/pele360/llm-api-prices): official Claude, GPT and Gemini token prices, ranked by your monthly cost.
- [GitHub Breakout Repos](https://apify.com/pele360/github-breakout-repos): fast-rising GitHub projects scored for momentum and money-making gaps.
- [Arabic Text Normalizer](https://apify.com/pele360/arabic-text-normalizer): removes tashkeel and tatweel, unifies letter forms, for search and RAG.
