# Arabic Text Normalizer: Remove Tashkeel, Unify Letters, Transliterate

Clean Arabic text so search, deduplication, embeddings and AI agents treat the same word the same way.
Arabic is written many ways: with or without diacritics (tashkeel), with stretched letters (tatweel),
with four kinds of alef, two kinds of final ya, and two digit systems. This Actor folds all of that into
one consistent form, in bulk, in milliseconds.

| Before | After (defaults) |
|---|---|
| مُحَمَّدٌ رَسُولُ اللّٰهِ ١٢٣ | محمد رسول الله 123 |
| محـــمد أحمد إبراهيم آمنة مصطفى | محمد احمد ابراهيم امنة مصطفي |

## What it does

- **Removes diacritics (tashkeel):** fatha, damma, kasra, tanween, shadda, sukun, dagger alef, Quranic marks.
- **Removes tatweel:** محـــمد becomes محمد.
- **Unifies letters:** أ إ آ ٱ to ا; ى and Persian ی to ي; Persian ک to ك.
- **Optional folds for fuzzy search:** ة to ه, ؤ to و, ئ to ي.
- **Digits:** ٠-٩ and ۰-۹ to 0-9, or 0-9 to ٠-٩, or keep.
- **Punctuation and spaces:** remove Arabic and Latin punctuation, collapse whitespace.
- **Transliteration:** Buckwalter (exact and reversible, the standard in Arabic NLP) or a simple readable Latin spelling.
- **Stats per text:** word count, share of Arabic letters, and how many marks were removed.

Runs fully offline: no external services, no API keys, nothing leaves the Actor.

## Who it's for

- **RAG and search:** normalize documents and queries the same way so "أحمد" matches "احمد".
- **AI agents and MCP clients:** a single tool call that cleans user text before it reaches a model.
- **Data teams:** deduplicate customer names, addresses and product titles from Gulf and MENA markets.
- **NLP research:** Buckwalter transliteration for tokenizers and corpora.

## Input

```json
{
  "texts": ["مُحَمَّدٌ رَسُولُ اللّٰهِ", "محـــمد أحمد"],
  "normalizeTaMarbuta": false,
  "digits": "western",
  "transliteration": "buckwalter"
}
```

Every field is optional except the text. See the Input tab for all options.

## Output

One row per text:

```json
{
  "index": 1,
  "text": "مُحَمَّدٌ رَسُولُ اللّٰهِ ١٢٣",
  "normalized": "محمد رسول الله 123",
  "transliteration": "mHmd rswl Allh 123",
  "transliterationScheme": "buckwalter",
  "characters": 29,
  "words": 4,
  "arabicLetterRatio": 1.0,
  "isArabic": true,
  "diacriticsRemoved": 11
}
```

## Pricing

Pay per text processed. Blank texts and invalid input are never charged. Set a spending limit on any run and
the Actor stops when it is reached.

## Notes

- Simple Latin transliteration is approximate, because written Arabic usually leaves out short vowels:
  محمد becomes "mhmd". Turn off "Remove diacritics" for vowelled text to get "muhammad".
- Texts up to 100,000 characters each; up to 10,000 texts per run.

Try it free in your browser first: [Remove Tashkeel: Arabic Diacritics Remover](https://pele360.github.io/opportunity-radar/remove-tashkeel/) (same rules, one text at a time).

Open source: [github.com/Pele360/opportunity-radar](https://github.com/Pele360/opportunity-radar/tree/main/arabic-text-actor).

## More Actors by pele360

- [LLM API Prices](https://apify.com/pele360/llm-api-prices): official Claude, GPT and Gemini token prices, ranked by your monthly cost.
- [GitHub Breakout Repos](https://apify.com/pele360/github-breakout-repos): fast-rising GitHub projects scored for momentum and money-making gaps.
- [Document to Markdown with Arabic OCR](https://apify.com/pele360/arabic-english-document-to-markdown): PDF, Word, Excel and scans to clean Markdown for LLMs.
