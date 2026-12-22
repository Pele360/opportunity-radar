# LLM API Prices: Compare Claude, GPT & Gemini Token Costs

Get current list prices per 1M input and output tokens for Claude (Anthropic), GPT (OpenAI) and Gemini (Google) API
models, sorted cheapest first, with an estimated monthly cost for your own workload. One row per model, as JSON, CSV
or Excel, from the Apify API or as a tool for AI agents over MCP.

**Price:** pay per result (one result = one model), as shown on this Actor's Store page. A run that returns every
model in the list (19 today) costs a few cents.

## Why this one

- **Official prices, not a reseller's.** Every row is the provider's own list price, checked against Anthropic's,
  OpenAI's and Google's pricing pages, with a link to that page in each row. Aggregator lists show what a reseller
  charges, which can differ.
- **Announced price changes come with a date.** When a provider has announced a change (for example Gemini 3.8
  Flash doubling on 2027-01-01), the row's `note` says so, and the free JSON list carries it as data, so your
  budget doesn't get a surprise.
- **Your workload, ranked.** Give tokens per request and requests per month, and every model comes back with its
  cost per request and per month, cheapest first.

## What it does

- Returns the standard (non-batch, non-cached) list price per 1M input tokens and per 1M output tokens for each model.
- Filters by provider, model name, size class (flagship, balanced, fast) and maximum input or output price.
- Estimates cost per request and per month for a workload you describe (input tokens, output tokens, requests per
  month), and ranks models by that estimate, cheapest first.
- Says where each price comes from: every row has the provider's official pricing page and the date the prices were
  last checked against it (`pricesCheckedOn`).
- Needs no API key, login or proxy. A run finishes in seconds.

## Who it's for

- **AI agents** that need to pick or justify a model on cost, using today's prices instead of what the model
  remembers from training.
- **Developers and teams** budgeting an LLM feature or comparing providers before they commit.
- **FinOps and analysts** who want a scheduled feed of LLM API list prices in a spreadsheet or database.

## Quick start

Input (every field is optional):

```json
{
  "provider": "Anthropic, OpenAI",
  "maxInputPricePer1M": 3,
  "inputTokensPerRequest": 2000,
  "outputTokensPerRequest": 500,
  "requestsPerMonth": 50000,
  "maxResults": 5
}
```

An empty input `{}` returns every model, priced for 1,000 input + 500 output tokens per request at 10,000 requests
a month. Set `requestsPerMonth` to `0` for prices only.

Example output with `{}` (prices checked 2026-12-22; your run returns the current list):

| # | Provider | Model | Input $/1M | Output $/1M | $/month (est.) |
|---|---|---|---|---|---|
| 1 | Anthropic | Claude Haiku 5.5 | 0.10 | 0.50 | 3.50 |
| 2 | OpenAI | GPT-6 Luna | 0.10 | 0.50 | 3.50 |
| 3 | Google | Gemini 3.8 Flash | 0.75 | 3.75 | 26.25 |
| 4 | OpenAI | GPT-5.4 mini | 0.75 | 4.50 | 30.00 |
| 5 | OpenAI | GPT-6.1 Terra | 1.00 | 5.00 | 35.00 |

One full row:

```json
{
  "rank": 1,
  "id": "anthropic/claude-haiku-5-5",
  "provider": "Anthropic",
  "model": "Claude Haiku 5.5",
  "sizeClass": "fast",
  "note": "prompts ≤100K tokens",
  "inputUsdPer1M": 0.1,
  "outputUsdPer1M": 0.5,
  "currency": "USD",
  "costPerRequestUsd": 0.00045,
  "estimatedMonthlyCostUsd": 22.5,
  "workload": { "inputTokensPerRequest": 2000, "outputTokensPerRequest": 500, "requestsPerMonth": 50000 },
  "officialPricingUrl": "https://platform.claude.com/docs/en/about-claude/pricing",
  "pricesCheckedOn": "2026-12-22",
  "source": "live",
  "fetchedAt": "2026-12-22T12:00:00+00:00"
}
```

## Input

| Field | Default | What it does |
|---|---|---|
| `provider` | all | `Anthropic`, `OpenAI` or `Google`; comma-separate several. Case-insensitive. |
| `modelContains` | all | Keep models whose name or id contains this text, e.g. `claude`, `gpt-5`, `flash`. |
| `sizeClass` | `any` | `flagship`, `balanced`, `fast` or `any`. |
| `maxInputPricePer1M` | none | Drop models above this input price (USD per 1M tokens). |
| `maxOutputPricePer1M` | none | Drop models above this output price (USD per 1M tokens). |
| `inputTokensPerRequest` | 1000 | Average prompt size per request. |
| `outputTokensPerRequest` | 500 | Average response size per request. |
| `requestsPerMonth` | 10000 | Requests per month. `0` skips the estimate. |
| `sortBy` | `monthlyCost` | `monthlyCost`, `inputPrice` or `outputPrice`, always cheapest first. |
| `maxResults` | 50 | Most models to return. You pay per model returned. |

## Output fields

`rank`, `id`, `provider`, `model`, `sizeClass`, `note` (a condition on the price, such as a prompt-size limit or a
scheduled price change), `inputUsdPer1M`, `outputUsdPer1M`, `currency`, `costPerRequestUsd`,
`estimatedMonthlyCostUsd`, `workload`, `officialPricingUrl`, `pricesCheckedOn`, `source` and `fetchedAt`.

The estimate is `(input tokens x input price + output tokens x output price) / 1,000,000 x requests per month`.
It does not include batch or prompt-caching discounts, long-context surcharges, taxes or free tiers.

## Use it from AI agents (MCP)

This Actor works as a tool in any MCP client (Claude, Cursor, VS Code and others) through Apify's hosted MCP server.
Add this server URL to your client and sign in with your Apify account when asked:

```
https://mcp.apify.com/?tools=pele360/llm-api-prices
```

Claude Code:

```bash
claude mcp add --transport http apify "https://mcp.apify.com/?tools=pele360/llm-api-prices"
```

Then ask, for example: "Which model is cheapest for 3,000 input and 800 output tokens per request at 200,000
requests a month, Anthropic or Google only?" The agent fills in the input and gets ranked rows back.

## Automate it

- **API, one call:** run it and get the rows back in the same request.

  ```bash
  curl -s -X POST "https://api.apify.com/v2/acts/pele360~llm-api-prices/run-sync-get-dataset-items" \
    -H "Authorization: Bearer $APIFY_TOKEN" -H "Content-Type: application/json" \
    -d '{"provider":"Google","requestsPerMonth":0}'
  ```

- **Python:**

  ```python
  from apify_client import ApifyClient

  client = ApifyClient("<YOUR_APIFY_TOKEN>")
  run = client.actor("pele360/llm-api-prices").call(run_input={"sizeClass": "fast"})
  for row in client.dataset(run["defaultDatasetId"]).iterate_items():
      print(row["model"], row["inputUsdPer1M"], row["outputUsdPer1M"])
  ```

- **Schedule:** run it daily or weekly with an Apify Schedule and send the rows to Google Sheets, Slack, email or a
  webhook with Apify integrations, to see when a price changes.

## FAQ

**Where do the prices come from?**
They are copied by hand from each provider's official pricing page (linked in `officialPricingUrl`) into a public
price list. At run time the Actor reads the current version of that list; `pricesCheckedOn` is the date it was last
checked against the official pages.

**How fresh is the data?**
As fresh as the date in `pricesCheckedOn`. If the published list can't be reached, the Actor uses the copy built
into it and marks every row `"source": "bundled"`. Always confirm on the official page before you commit spend.

**Which models are included?**
Current Claude, GPT and Gemini API models, 19 at the moment, including Claude Opus 5.6, Sonnet 5.6 and Mythos 5.2.
Run with `{}` to see the full list.

**Are batch, cached or long-context prices included?**
No. The list has standard per-token prices only. A `note` field flags conditions, such as a prompt-size limit
above which a higher price applies, or a dated price change.

**Is the raw price list available for free?**
Yes. The same list is published as a free JSON file at
https://pele360.github.io/opportunity-radar/api/llm-prices.json. This Actor adds filtering, workload cost estimates,
ranking, and use from the Apify API, schedules, integrations and MCP.

**What does a run cost?**
The per-result price on this page times the number of models returned. Filters and `maxResults` lower it. If no
model matches, nothing is returned and no results are charged.

**Does it need an API key or send my data anywhere?**
No key is needed. The only network request is a plain GET of the public price list. Your input stays in your Apify
run.

## More Actors by pele360

- [GitHub Breakout Repos](https://apify.com/pele360/github-breakout-repos): fast-rising GitHub projects scored for momentum and money-making gaps.
- [Arabic Text Normalizer](https://apify.com/pele360/arabic-text-normalizer): removes tashkeel and tatweel, unifies letter forms, for search and RAG.
- [Document to Markdown with Arabic OCR](https://apify.com/pele360/arabic-english-document-to-markdown): PDF, Word, Excel and scans to clean Markdown for LLMs.
