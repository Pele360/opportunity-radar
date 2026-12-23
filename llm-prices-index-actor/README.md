# LLM Prices Index: Instant Claude, GPT & Gemini Price API + MCP

An always-on index of the official list prices for Claude (Anthropic), GPT (OpenAI) and Gemini (Google) API models,
in US dollars per 1M input and output tokens. It keeps a fresh copy of the price list in memory, so each request is
answered in milliseconds, with no Actor run to start and no dataset to read. Call it over plain HTTP or add it to an
AI agent as an MCP server.

**Price:** pay per call. Each successful call to a charged endpoint is one `api-call` event, at the price shown on
this Actor's Store page, however many models it returns. Errors and calls where no model matches are free.

## Why this one

- **Instant.** A Server Actor that stays awake: no run start, no waiting for a dataset. Built for agents and apps
  that ask about prices on every request.
- **Official prices.** Every row is the provider's own list price, checked against Anthropic's, OpenAI's and
  Google's pricing pages, with a link to that page and the date it was checked.
- **One price per call, not per row.** Ask for every model, ranked for your workload, and pay for one call.
- **Price changes as data.** `/changes` lists changes the providers have announced, with the date they start, and
  the changes this index has seen in the price list since it went live.
- **Native MCP.** `/mcp` is an MCP server (streamable HTTP) with four tools, so Claude, Cursor, VS Code and other
  clients can pick a model on cost with today's prices.

## Endpoints

Base URL: `https://pele360--llm-prices-index.apify.actor`. Send your Apify API token as
`Authorization: Bearer <YOUR_APIFY_TOKEN>`.

| Endpoint | Charged | What it returns |
|---|---|---|
| `GET /prices` | yes | Models filtered and ranked cheapest first, with cost per request and per month |
| `GET /cheapest` | yes | The single cheapest model for your filters and workload |
| `GET /model?id=anthropic/claude-sonnet-5-5` | yes | One model by id |
| `GET /changes` | yes | Announced price changes and changes the index has seen, newest first |
| `POST /mcp` | each tool call | MCP server: `get_llm_prices`, `cheapest_llm_model`, `get_llm_model_price`, `get_llm_price_changes` |
| `GET /health` | no | Price list date, number of models, last refresh |

`/prices` and `/cheapest` take the same fields as the LLM API Prices Actor, as URL parameters:

| Parameter | Default | What it does |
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
| `maxResults` | 50 | Most models to return (`/prices` only). |

Unknown parameters are rejected with a `400` and nothing is charged, so a typo never costs you.

## Quick start

```bash
curl -s "https://pele360--llm-prices-index.apify.actor/cheapest?provider=Anthropic,Google&inputTokensPerRequest=3000&outputTokensPerRequest=800&requestsPerMonth=200000" \
  -H "Authorization: Bearer $APIFY_TOKEN"
```

```json
{
  "pricesCheckedOn": "2026-12-22",
  "source": "live",
  "refreshedAt": "2026-12-23T12:00:00+00:00",
  "currency": "USD",
  "unit": "per 1M tokens",
  "result": {
    "rank": 1,
    "id": "anthropic/claude-haiku-5-5",
    "provider": "Anthropic",
    "model": "Claude Haiku 5.5",
    "sizeClass": "fast",
    "note": "prompts ≤100K tokens",
    "inputUsdPer1M": 0.1,
    "outputUsdPer1M": 0.5,
    "costPerRequestUsd": 0.0007,
    "estimatedMonthlyCostUsd": 140.0,
    "officialPricingUrl": "https://platform.claude.com/docs/en/about-claude/pricing"
  }
}
```

(Shortened; every row also has `currency`, `workload`, `pricesCheckedOn`, `source` and `fetchedAt`.)

Python:

```python
import os, requests

r = requests.get(
    "https://pele360--llm-prices-index.apify.actor/prices",
    params={"sizeClass": "fast", "requestsPerMonth": 0},
    headers={"Authorization": f"Bearer {os.environ['APIFY_TOKEN']}"},
    timeout=30,
)
for row in r.json()["results"]:
    print(row["model"], row["inputUsdPer1M"], row["outputUsdPer1M"])
```

## Use it from AI agents (MCP)

Add this MCP server URL to your client, with your Apify token as a Bearer header:

```
https://pele360--llm-prices-index.apify.actor/mcp
```

Claude Code:

```bash
claude mcp add --transport http llm-prices https://pele360--llm-prices-index.apify.actor/mcp \
  --header "Authorization: Bearer $APIFY_TOKEN"
```

Then ask, for example: "Which model is cheapest for 3,000 input and 800 output tokens per request at 200,000
requests a month, Anthropic or Google only?"

## Normal runs

You can also run the Actor like any other, with the same input as the LLM API Prices Actor. The matching models go
to the run's dataset, and the run is charged one `api-call` event.

## FAQ

**Where do the prices come from?**
They are copied by hand from each provider's official pricing page (linked in `officialPricingUrl`) into a public
price list. The index re-reads that list every 10 minutes. `pricesCheckedOn` is the date it was last checked against
the official pages. Always confirm on the official page before you commit spend.

**What do `source` values mean?**
`live` is the published list, `cache` is the last list the index saved, and `bundled` is the copy built into the
Actor, used only if neither of the others can be read.

**Are batch, cached or long-context prices included?**
No. The list has standard per-token prices only. The `note` field flags conditions, such as a prompt-size limit
above which a higher price applies, or a dated price change.

**Is the raw price list available for free?**
Yes, as a free JSON file at https://pele360.github.io/opportunity-radar/api/llm-prices.json. This index adds
filtering, workload estimates, ranking, a change log, an always-on API and an MCP server.

**Does it send my data anywhere?**
No. Your parameters are used to answer your request and are not stored. The only outbound request the index makes
is a plain GET of the public price list.

## More Actors by pele360

- [LLM API Prices](https://apify.com/pele360/llm-api-prices): the same prices as a normal Actor run, priced per model returned.
- [GitHub Breakout Repos](https://apify.com/pele360/github-breakout-repos): fast-rising GitHub projects scored for momentum and money-making gaps.
- [Arabic Text Normalizer](https://apify.com/pele360/arabic-text-normalizer): removes tashkeel and tatweel, unifies letter forms, for search and RAG.
- [Document to Markdown with Arabic OCR](https://apify.com/pele360/arabic-english-document-to-markdown): PDF, Word, Excel and scans to clean Markdown for LLMs.
