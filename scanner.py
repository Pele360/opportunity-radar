import requests, datetime, time, sys, json, os

HEADERS = {"Accept": "application/vnd.github+json"}
if os.environ.get("GITHUB_TOKEN"): HEADERS["Authorization"] = "Bearer " + os.environ["GITHUB_TOKEN"]

ECOSYSTEM_KEYWORDS = ["agent", "skill", "mcp", "claude", "template", "workflow", "automation", "llm", "assistant", "plugin", "framework", "no-code"]

def days_ago(n): return (datetime.date.today() - datetime.timedelta(days=n)).isoformat()

def search(query, per_page=15):
    r = requests.get("https://api.github.com/search/repositories", headers=HEADERS, params={"q": query, "sort": "stars", "order": "desc", "per_page": per_page}, timeout=30)
    r.raise_for_status()
    return r.json().get("items", [])

def velocity_of(repo):
    created = datetime.datetime.fromisoformat(repo["created_at"].replace("Z", "+00:00"))
    age_days = max((datetime.datetime.now(datetime.timezone.utc) - created).days, 1)
    return repo["stargazers_count"] / age_days, age_days

def score_repo(repo):
    vel, age_days = velocity_of(repo)
    stars = repo["stargazers_count"]
    score = 0
    reasons = []
    if vel >= 200: score += 40; reasons.append("explosive growth (" + str(round(vel)) + " stars/day)")
    elif vel >= 50: score += 30; reasons.append("very fast growth (" + str(round(vel)) + " stars/day)")
    elif vel >= 10: score += 20; reasons.append("strong growth (" + str(round(vel)) + " stars/day)")
    elif vel >= 3: score += 10; reasons.append("steady growth (" + str(round(vel,1)) + " stars/day)")
    text = " ".join(filter(None, [repo.get("description") or "", " ".join(repo.get("topics", [])), repo["name"]])).lower()
    hits = [k for k in ECOSYSTEM_KEYWORDS if k in text]
    if len(hits) >= 3: score += 30; reasons.append("rich ecosystem angle (" + ", ".join(hits[:4]) + ")")
    elif len(hits) >= 1: score += 15; reasons.append("ecosystem angle (" + ", ".join(hits) + ")")
    if age_days <= 60: score += 10; reasons.append("very new (early-mover window)")
    if not repo.get("homepage"): score += 10; reasons.append("no official site yet (gap for guides/tools)")
    if stars >= 5000: score += 10
    elif stars >= 1000: score += 5
    return score, vel, reasons

PLAYBOOK = [
    (["pentest", "penetration", "security", "vuln", "exploit"], [
        "Sell a $29 'Run it safely on your own lab' setup guide + hardened config (Gumroad)",
        "Offer $300-$1,500 fixed-price 'AI pentest report for your own app' service (authorized targets only)"]),
    (["3d", "blender", "pixel", "art", "effect", "image", "video"], [
        "Sell a $15-$39 asset/effect pack made with it",
        "Offer custom asset commissions on Fiverr using the tool"]),
    (["rust", "rewrite", "port", "profile", "slow", "fast"], [
        "Offer a $500-$2,000 fixed-price 'speed up your hot path' audit using the tool (Upwork / X DMs)",
        "Publish a before/after benchmark case study and sell the prompts/workflow as a $19 pack"]),
    (["skill", "claude", "mcp", "plugin"], [
        "Sell a $19-$49 pack of ready-made skills/configs built on it (Gumroad)",
        "Offer $150-$500 'install + customize for your team' setup service"]),
    (["agent", "assistant", "llm", "autonomous"], [
        "Sell a $29 'zero to working agent in 30 minutes' setup guide with tested configs",
        "Offer $200-$1,000 done-for-you setup on a client's machine or server"]),
    (["android", "phone", "widget", "desk", "panel"], [
        "Sell $9-$19 premium template/widget packs for a specific niche (traders, streamers, devs)",
        "Make a TikTok/YouTube Shorts build video and link the pack"]),
    (["template", "boilerplate", "starter"], [
        "Build 3 premium template variants for one niche and sell as a $29 bundle"]),
    (["office", "editor", "document", "spreadsheet", "pdf"], [
        "Offer migration help for small businesses leaving paid office suites ($200-$800/job)",
        "Sell a $19 template pack (invoices, proposals, trackers) for it"]),
]

def opportunity_ideas(repo):
    text = " ".join([repo.get("description") or "", repo["name"], " ".join(repo.get("topics", []))]).lower()
    ideas = []
    for keys, plays in PLAYBOOK:
        if any(k in text for k in keys):
            for p in plays:
                if p not in ideas: ideas.append(p)
        if len(ideas) >= 3: break
    if not ideas: ideas.append("Write a $19 practical guide or build a small complementary tool and sell it on Gumroad")
    if not repo.get("homepage"): ideas.append("No official site: launch an SEO guide/docs site and capture search traffic")
    return ideas[:3]

def tonight_pick(results):
    """Best play to ship in one evening: favor skill/agent-ecosystem repos that are new and have no site."""
    def evening_score(r):
        s, vel, repo, reasons, label = r
        text = ((repo.get("description") or "") + " " + repo["name"]).lower()
        bonus = 15 if any(k in text for k in ["skill", "claude", "mcp", "template"]) else 0
        bonus += 10 if not repo.get("homepage") else 0
        return s + bonus + min(vel / 100, 10)
    return max(results, key=evening_score) if results else None

def run():
    today = datetime.date.today().isoformat()
    queries = [(f"created:>{days_ago(30)} stars:>300", "New repos, last 30 days"), (f"created:>{days_ago(90)} stars:>1000 topic:ai", "AI repos, last 90 days"), (f"created:>{days_ago(90)} stars:>500 agent OR mcp OR skill in:name,description", "Agent/MCP ecosystem")]
    seen = set()
    results = []
    for q, label in queries:
        try:
            for repo in search(q):
                if repo["full_name"] in seen: continue
                seen.add(repo["full_name"])
                s, vel, reasons = score_repo(repo)
                results.append((s, vel, repo, reasons, label))
            time.sleep(3)
        except Exception as e:
            print("warn: query failed (" + label + "): " + str(e), file=sys.stderr)
    if not results:
        # Every query failed (rate limit, outage): keep the last good scan instead of publishing an empty site.
        print("error: no results from any query; keeping previous scan_data.json", file=sys.stderr)
        sys.exit(1)
    results.sort(key=lambda x: -x[0])
    lines =["# GitHub Opportunity Report - " + today, "", "Score = momentum + ecosystem angle + commercial gap. 60+ is worth a close look.", ""]
    for s, vel, repo, reasons, label in results[:12]:
        desc = (repo.get("description") or "No description")[:160]
        lines.append("## " + repo["full_name"] + " - Score: " + str(s) + "/100")
        lines.append("- Stars: " + str(repo["stargazers_count"]) + " | " + str(round(vel,1)) + " stars/day | Found via: " + label)
        lines.append("- What it is: " + desc)
        lines.append("- Why it scored: " + "; ".join(reasons))
        lines.append("- Money angles: " + "; ".join(opportunity_ideas(repo)))
        lines.append("- Link: " + repo["html_url"])
        lines.append("")
    pick = tonight_pick(results[:12])
    if pick:
        p = pick[2]
        lines += ["## Tonight's best play: " + p["full_name"], "1. Install it and get one real result working (screenshot it).", "2. Package your working setup + notes as: " + opportunity_ideas(p)[0], "3. Post the screenshot + link in the repo's Discussions, on X and Reddit, and in relevant Discords (follow each community's rules).", "4. Reply to every GitHub issue you can answer and link your guide where it truly helps.", ""]
    report = "\n".join(lines)
    open("opportunity_report.md", "w").write(report)
    data = {"date": today, "tonight": (pick[2]["full_name"] if pick else None), "items": [{"name": repo["full_name"], "score": s, "stars": repo["stargazers_count"], "velocity": round(vel,1), "description": (repo.get("description") or "No description")[:200], "reasons": reasons, "ideas": opportunity_ideas(repo), "url": repo["html_url"], "found_via": label} for s, vel, repo, reasons, label in results[:12]]}
    json.dump(data, open("scan_data.json", "w"), indent=2)
    # Every repo found (not only the top 12) goes into the history the Breakout Repos Index Actor serves.
    try:
        import breakout_history
        history = breakout_history.load()
        now = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat()
        breakout_history.add_scan(history, now, breakout_history.items_from_scan(results))
        breakout_history.save(history)
    except Exception as e:
        print("warn: breakout history not updated: " + str(e), file=sys.stderr)
    print(report)

run()
