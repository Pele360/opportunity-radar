# GitHub Opportunity Radar

Find fast-rising GitHub projects **before** everyone else builds on them. This Actor scans GitHub for
repositories gaining stars fast, scores each one for momentum, ecosystem angle and commercial gap, and
tells you concrete ways to build on or monetize it.

## Who it's for
- Indie hackers and agencies looking for the next tool, template or service to sell
- Developer-tool investors and scouts tracking breakout open-source projects
- Content creators who want first-mover topics (guides, tutorials, videos)
- Product teams watching their ecosystem (MCP, agents, RAG, plugins, your keyword)

## What you get (one row per opportunity)
`repo`, `url`, `score` (0–100), `starsPerDay`, `stars`, `createdAt`, `language`, `topics`,
`hasHomepage`, `description`, `whyItScored`, `moneyAngles`, `scannedAt`.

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

---

## Owner publishing checklist (Pele, ~15 min, one time)
1. Create an Apify account and complete identity verification (needed for paid Actors).
2. Apify Console → Actors → Create new → **Link Git repository** → `Pele360/opportunity-radar`,
   folder `apify-actor`, branch `main`. Build.
3. Run once with defaults to confirm output.
4. Publication → fill title/description from this README → Monetization → **Pay per event**,
   event name `opportunity` (one per result row). Suggested starting price: USD 0.01–0.02 per
   opportunity; adjust after the first users.
5. Publish to Apify Store.
