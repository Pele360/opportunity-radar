"""GitHub Opportunity Radar Actor.

Finds fast-rising GitHub repositories, scores each for momentum, ecosystem angle and
commercial gap, and returns concrete money angles. Pay-per-event: one "opportunity"
event per result row (configure the price in Apify Console > Publication > Monetization).
"""
import asyncio
import datetime
import os

import httpx
from apify import Actor

DEFAULT_KEYWORDS = ["agent", "skill", "mcp", "claude", "template", "workflow", "automation",
                    "llm", "assistant", "plugin", "framework", "no-code"]

PLAYBOOK = [
    (["pentest", "penetration", "security", "vuln"], [
        "Sell a 'run it safely in your own lab' setup guide + hardened config",
        "Offer a fixed-price AI security review service for clients' own apps (authorized targets only)"]),
    (["3d", "blender", "pixel", "art", "effect", "image", "video"], [
        "Sell an asset/effect pack made with it",
        "Offer custom asset commissions using the tool"]),
    (["rust", "rewrite", "port", "profile", "fast"], [
        "Offer a fixed-price performance audit using the tool",
        "Publish a before/after benchmark and sell the workflow as a pack"]),
    (["skill", "claude", "mcp", "plugin"], [
        "Sell a pack of ready-made skills/configs built on it",
        "Offer an 'install + customize for your team' setup service"]),
    (["agent", "assistant", "llm", "autonomous"], [
        "Sell a 'zero to working agent in 30 minutes' setup guide with tested configs",
        "Offer done-for-you setup on a client's machine or server"]),
    (["template", "boilerplate", "starter"], [
        "Build premium template variants for one niche and sell them as a bundle"]),
    (["office", "editor", "document", "spreadsheet", "pdf"], [
        "Offer migration help for small businesses leaving paid office suites",
        "Sell a template pack (invoices, proposals, trackers) for it"]),
]


def days_ago(n: int) -> str:
    return (datetime.date.today() - datetime.timedelta(days=n)).isoformat()


def velocity(repo: dict) -> tuple[float, int]:
    created = datetime.datetime.fromisoformat(repo["created_at"].replace("Z", "+00:00"))
    age = max((datetime.datetime.now(datetime.timezone.utc) - created).days, 1)
    return repo["stargazers_count"] / age, age


def score(repo: dict, keywords: list[str]) -> tuple[int, float, list[str]]:
    vel, age = velocity(repo)
    s, why = 0, []
    if vel >= 200:
        s += 40; why.append(f"explosive growth ({round(vel)} stars/day)")
    elif vel >= 50:
        s += 30; why.append(f"very fast growth ({round(vel)} stars/day)")
    elif vel >= 10:
        s += 20; why.append(f"strong growth ({round(vel)} stars/day)")
    elif vel >= 3:
        s += 10; why.append(f"steady growth ({round(vel, 1)} stars/day)")
    text = " ".join([repo.get("description") or "", " ".join(repo.get("topics", [])), repo["name"]]).lower()
    hits = [k for k in keywords if k.lower() in text]
    if len(hits) >= 3:
        s += 30; why.append("rich ecosystem angle (" + ", ".join(hits[:4]) + ")")
    elif hits:
        s += 15; why.append("ecosystem angle (" + ", ".join(hits) + ")")
    if age <= 60:
        s += 10; why.append("very new (early-mover window)")
    if not repo.get("homepage"):
        s += 10; why.append("no official site yet")
    stars = repo["stargazers_count"]
    s += 10 if stars >= 5000 else 5 if stars >= 1000 else 0
    return s, vel, why


def ideas(repo: dict) -> list[str]:
    text = " ".join([repo.get("description") or "", repo["name"], " ".join(repo.get("topics", []))]).lower()
    out: list[str] = []
    for keys, plays in PLAYBOOK:
        if any(k in text for k in keys):
            out += [p for p in plays if p not in out]
        if len(out) >= 3:
            break
    if not out:
        out.append("Write a practical guide or build a small complementary tool")
    if not repo.get("homepage"):
        out.append("No official site: launch a docs/guide site and capture search traffic")
    return out[:3]


async def main() -> None:
    async with Actor:
        inp = await Actor.get_input() or {}
        window = int(inp.get("daysWindow", 30))
        min_stars = int(inp.get("minStars", 300))
        max_results = max(1, min(int(inp.get("maxResults", 25)), 100))
        min_score = int(inp.get("minScore", 0))
        topic = (inp.get("topic") or "").strip()
        keywords = inp.get("ecosystemKeywords") or DEFAULT_KEYWORDS
        # User token first; otherwise the owner's token set as a secret env var in Actor settings,
        # so runs from shared Apify IPs don't hit GitHub's anonymous search limit.
        token = inp.get("githubToken") or os.environ.get("GITHUB_TOKEN")

        headers = {"Accept": "application/vnd.github+json", "User-Agent": "opportunity-radar-actor"}
        if token:
            headers["Authorization"] = "Bearer " + token

        queries = [f"created:>{days_ago(window)} stars:>{min_stars}"]
        if topic:
            queries.append(f"created:>{days_ago(window)} stars:>{max(min_stars // 2, 50)} {topic} in:name,description,topics")
        else:
            queries.append(f"created:>{days_ago(max(window, 90))} stars:>{max(min_stars, 500)} agent OR mcp OR skill in:name,description")

        seen, rows, ok = set(), [], 0
        async with httpx.AsyncClient(timeout=30, headers=headers) as client:
            for q in queries:
                r = await client.get("https://api.github.com/search/repositories",
                                     params={"q": q, "sort": "stars", "order": "desc", "per_page": 50})
                if r.status_code != 200:
                    Actor.log.warning(f"GitHub search failed ({r.status_code}) for: {q}")
                    continue
                ok += 1
                for repo in r.json().get("items", []):
                    if repo["full_name"] in seen:
                        continue
                    seen.add(repo["full_name"])
                    s, vel, why = score(repo, keywords)
                    if s < min_score:
                        continue
                    rows.append({
                        "repo": repo["full_name"],
                        "url": repo["html_url"],
                        "score": s,
                        "starsPerDay": round(vel, 1),
                        "stars": repo["stargazers_count"],
                        "createdAt": repo["created_at"],
                        "language": repo.get("language"),
                        "topics": repo.get("topics", []),
                        "hasHomepage": bool(repo.get("homepage")),
                        "description": (repo.get("description") or "")[:300],
                        "whyItScored": why,
                        "moneyAngles": ideas(repo),
                        "scannedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
                    })
                await asyncio.sleep(2)

        if ok == 0:
            await Actor.fail(status_message="GitHub search was unavailable (rate limit or outage). Nothing was charged. Add a GitHub token in the input or try again in a few minutes.")
            return

        rows.sort(key=lambda x: -x["score"])
        rows = rows[:max_results]
        for row in rows:
            result = await Actor.push_data(row, charged_event_name="opportunity")
            if result is not None and result.event_charge_limit_reached:
                Actor.log.info("Spending limit reached; stopping.")
                break
        Actor.log.info(f"Returned {len(rows)} opportunities.")


if __name__ == "__main__":
    asyncio.run(main())
