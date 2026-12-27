# Breakout Repos Index: Fast-Rising GitHub Repos API + MCP

An always-on index of GitHub repositories that are gaining stars fast. A scanner checks GitHub about every 5 hours
and has kept every snapshot since July 2026, so this index can answer in milliseconds what is breaking out right
now, how fast each repo grew over the last week, and when it first showed up. Call it over plain HTTP or add it to
an AI agent as an MCP server.

**Price:** pay per call. Each successful call to a charged endpoint is one `api-call` event, at the price shown on
this Actor's Store page, however many repos it returns. Errors and calls where nothing matches are free.

## Why this one

- **Instant.** A Server Actor that stays awake between calls: no GitHub search to wait for, no rate limits, no
  GitHub token needed.
- **History, not just a snapshot.** Every repo comes with its first-seen date and stars per day over the last
  7 days of scans, so you can tell a repo that is still accelerating from one that has peaked.
- **Scored for opportunity.** Each repo has a 0-100 score for momentum, ecosystem fit (agents, MCP, skills and
  similar) and commercial gap (for example no official site yet), with the reasons spelled out.
- **Native MCP.** `/mcp` is an MCP server with two tools, so AI agents can ask "what's new in MCP this week?"

## Endpoints

Base URL: `https://pele360--breakout-repos-index.apify.actor`. Send your Apify API token as
`Authorization: Bearer <YOUR_APIFY_TOKEN>`.

| Endpoint | Charged | What it returns |
|---|---|---|
| `GET /breakouts` | yes | Fast-rising repos, filtered and ranked |
| `GET /repo?name=owner/name` | yes | One repo with its score and stars at every scan |
| `POST /mcp` | each tool call | MCP server: `find_breakout_repos`, `get_repo_history` |
| `GET /health` | no | Latest scan, number of repos tracked, last refresh |

`/breakouts` parameters:

| Parameter | Default | What it does |
|---|---|---|
| `topic` | all | Keep repos whose name, description or topics contain this text, e.g. `mcp`, `agent`, `rag`. |
| `language` | all | Main language, e.g. `Python`, `TypeScript`, `Rust`. |
| `minScore` | 0 | Lowest breakout score, 0-100. 60 or more is worth a close look. |
| `minStars` | 0 | Lowest star count. |
| `seenWithinDays` | 3 | Only repos seen in a scan within this many days. Use 180 to search the whole history. |
| `newWithinDays` | none | Only repos first seen within this many days, e.g. `2` for brand-new breakouts. |
| `sortBy` | `score` | `score`, `recentStarsPerDay`, `stars` or `firstSeen`, highest first. |
| `maxResults` | 25 | Most repos to return, up to 200. |

Unknown parameters are rejected with a `400` and nothing is charged.

## Quick start

```bash
curl -s "https://pele360--breakout-repos-index.apify.actor/breakouts?topic=agent&sortBy=recentStarsPerDay&maxResults=5" \
  -H "Authorization: Bearer $APIFY_TOKEN"
```

Each result has `rank`, `repo`, `url`, `description`, `language`, `topics`, `hasHomepage`, `createdAt`, `score`,
`stars`, `starsPerDay` (since creation), `recentStarsPerDay` (over about the last 7 days of scans, `null` after a
single scan), `whyItScored`, `firstSeen`, `lastSeen`, `scansSeen` and `inLatestScan`.

## Use it from AI agents (MCP)

```
https://pele360--breakout-repos-index.apify.actor/mcp
```

Claude Code:

```bash
claude mcp add --transport http breakout-repos https://pele360--breakout-repos-index.apify.actor/mcp \
  --header "Authorization: Bearer $APIFY_TOKEN"
```

Then ask, for example: "Which new MCP repos took off in the last two days, and how fast are they growing?"

## Normal runs

You can also run the Actor like any other, with the `/breakouts` parameters as input. The matching repos go to the
run's dataset, and the run is charged one `api-call` event.

## FAQ

**How is a repo found?**
Every scan searches GitHub for new repositories with many stars, AI repositories from the last 90 days, and
agent, MCP and skill projects, then scores each one. The history keeps every repo a scan returned.

**How fresh is it?**
Scans run about every 5 hours, and the index re-reads the history every 10 minutes. `latestScan` in every answer
says when the newest scan ran.

**Is the history available for free?**
Yes, the raw file is public at https://pele360.github.io/opportunity-radar/api/breakout-history.json. This index
adds filtering, ranking, growth figures, an always-on API and an MCP server.

**Does it send my data anywhere?**
No. Your parameters are used to answer your request and are not stored.

## More Actors by pele360

- [GitHub Breakout Repos](https://apify.com/pele360/github-breakout-repos): runs a fresh GitHub search with your own filters and adds money angles.
- [LLM API Prices](https://apify.com/pele360/llm-api-prices): official Claude, GPT and Gemini prices per 1M tokens, ranked for your workload.
- [Arabic Text Normalizer](https://apify.com/pele360/arabic-text-normalizer): removes tashkeel and tatweel, unifies letter forms, for search and RAG.
- [Document to Markdown with Arabic OCR](https://apify.com/pele360/arabic-english-document-to-markdown): PDF, Word, Excel and scans to clean Markdown for LLMs.
