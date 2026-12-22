# GitHub Breakout Repos: Momentum & Monetization Scores

Find fast-rising GitHub projects **before** everyone else builds on them. This Actor scans GitHub for
repositories gaining stars fast, scores each one for momentum, ecosystem angle and commercial gap, and
tells you concrete ways to build on or monetize it.

**Price:** you pay only per repo returned: $5 per 1,000 repos on the free Apify plan, less on paid plans.
A default run returns 25 repos, so it costs about 13 cents. New Apify accounts get free monthly credit to try it.

**Quick start:** press Start with the defaults, or narrow it to your niche:
```json
{ "topic": "mcp", "daysWindow": 30, "minStars": 200, "maxResults": 25 }
```

## Who it's for
- Indie hackers and agencies looking for the next tool, template or service to sell
- Developer-tool investors and scouts tracking breakout open-source projects
- Content creators who want first-mover topics (guides, tutorials, videos)
- Product teams watching their ecosystem (MCP, agents, RAG, plugins, your keyword)

## What you get (one row per opportunity)
`repo`, `url`, `score` (0–100), `starsPerDay`, `stars`, `createdAt`, `language`, `topics`,
`hasHomepage`, `description`, `whyItScored`, `moneyAngles`, `scannedAt`.

## How it differs from GitHub trending scrapers
Trending scrapers copy the trending page. This Actor ranks repos by **stars per day since creation**,
adds an ecosystem/commercial-gap score (no official site yet, agent/MCP/skill fit, very new), and
explains *why* each one scored and *what you could build or sell around it*.

## Use cases
- Weekly "what to build next" list for an indie hacker or agency (schedule it, send to Slack/Sheets)
- Topic watch: set `topic` to `mcp`, `shopify`, `voice agent`… and get only breakouts in your niche
- Content calendar: first-mover tutorial/video topics before a project gets a docs site
- Scouting feed for dev-tool investors (momentum + homepage gap as a signal)

## Sample output (real run, 2026-12-11, `maxResults: 5`, defaults otherwise)
| repo | score | starsPerDay | stars | language | first money angle |
|---|---|---|---|---|---|
| nexu-io/opengame | 100 | 442.9 | 6,643 | TypeScript | Sell an asset/effect pack made with it |
| DeadInternetStudios/100x-engineer-skill | 100 | 357.7 | 6,081 | JavaScript | Sell a pack of ready-made skills/configs built on it |
| INK-Q/agy-fast | 100 | 241.8 | 5,320 | TypeScript | Offer a fixed-price performance audit using the tool |
| erkamyaman/rust-anything | 90 | 666.8 | 16,004 | Rust | Offer a fixed-price performance audit using the tool |
| microsoft/FreeHand | 90 | 432.4 | 9,945 | Python | Sell a 'zero to working agent in 30 minutes' setup guide with tested configs |

One full row:
```json
{
  "repo": "DeadInternetStudios/100x-engineer-skill",
  "url": "https://github.com/DeadInternetStudios/100x-engineer-skill",
  "score": 100,
  "starsPerDay": 357.7,
  "stars": 6081,
  "createdAt": "2026-11-23T11:06:07Z",
  "language": "JavaScript",
  "hasHomepage": false,
  "whyItScored": [
    "explosive growth (358 stars/day)",
    "rich ecosystem angle (agent, skill, claude)",
    "very new (early-mover window)",
    "no official site yet"
  ],
  "moneyAngles": [
    "Sell a pack of ready-made skills/configs built on it",
    "Offer an 'install + customize for your team' setup service",
    "Sell a 'zero to working agent in 30 minutes' setup guide with tested configs"
  ]
}
```

## Input
| Field | Default | Notes |
|---|---|---|
| daysWindow | 30 | Only repos created in this window |
| minStars | 300 | Minimum stars |
| topic | — | Optional focus, e.g. `mcp`, `voice agent`, `shopify` |
| maxResults | 25 | Up to 100 |
| minScore | 0 | Filter weak opportunities |
| ecosystemKeywords | agent, mcp, skill… | Words that raise the score |
| githubToken | — | Optional; raises GitHub rate limits |

## Scheduling
Run it daily with an Apify Schedule and send results to Slack, email, Google Sheets or a webhook via
Apify integrations.

## Notes
Uses only the public GitHub search API. "Money angles" are ideas to research, not income promises.

## Use it from AI agents (MCP)
Any MCP client (Claude, Cursor, VS Code and others) can call this Actor as a tool through the Apify MCP server:
```
https://mcp.apify.com/?tools=pele360/github-breakout-repos
```
Ask your agent something like *"find breakout MCP repos from the last two weeks and suggest what I could sell around them"*.
The output fields are documented in the dataset schema, so agents know what each column means.

## Automate it
- **Schedule:** run it weekly from Apify Schedules and get a fresh list every Monday.
- **Send results anywhere:** use Apify's integrations for Google Sheets, Slack, email, Zapier, Make or n8n to push new rows where you work.
- **API:** call it from any language with the Apify API or client libraries.

## FAQ
**Do I need a GitHub token?** No. A token is optional and only raises GitHub's search rate limit.

**Is it a GitHub trending scraper?** No. It ranks repos by stars per day since creation and adds an opportunity score with reasons and money angles.

**What if GitHub search is down?** The run fails with a clear message and nothing is charged.

## More Actors by pele360

- [LLM API Prices](https://apify.com/pele360/llm-api-prices): official Claude, GPT and Gemini token prices, ranked by your monthly cost.
- [Arabic Text Normalizer](https://apify.com/pele360/arabic-text-normalizer): removes tashkeel and tatweel, unifies letter forms, for search and RAG.
- [Document to Markdown with Arabic OCR](https://apify.com/pele360/arabic-english-document-to-markdown): PDF, Word, Excel and scans to clean Markdown for LLMs.
