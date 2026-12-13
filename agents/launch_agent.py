"""Launch agent: for top radar picks without a draft yet, writes a sellable
guide draft + launch-post drafts into products/<owner>__<repo>/.

Needs ANTHROPIC_API_KEY (skips cleanly without it). Drafts are for a human to
review, test and publish; this agent never posts or sells anything itself.
"""
import base64, datetime, json, os, sys
import anthropic, requests

MODEL = "claude-opus-5-5"
MAX_NEW = int(os.environ.get("MAX_NEW_DRAFTS", "5"))
OUT = os.environ.get("DRAFTS_DIR", "products")

SCHEMA = {
    "type": "object",
    "properties": {
        "product_title": {"type": "string"},
        "price_usd": {"type": "integer"},
        "target_buyer": {"type": "string"},
        "guide_markdown": {"type": "string"},
        "launch_posts_markdown": {"type": "string"},
        "listing_markdown": {"type": "string"},
    },
    "required": ["product_title", "price_usd", "target_buyer", "guide_markdown", "launch_posts_markdown", "listing_markdown"],
    "additionalProperties": False,
}

SYSTEM = """You turn a fast-growing open-source project into a small, honest paid product draft for a solo creator.
Write a practical setup-and-use guide (install, first real result, configuration, common errors and fixes,
5 ready-to-use recipes or prompts, where it fits and where it does not). Base every technical claim on the
README provided; where the README is silent, write "VERIFY:" before the step so the creator tests it.
Then write launch post drafts: one X post, one Reddit post (note: check the subreddit's self-promo rules),
one GitHub Discussions reply that gives real help first. Then write a Gumroad listing ready to paste: Name, Price, a one-line Summary, a Description
(what the buyer gets, who it is for, what it is not, a clear unofficial-guide notice), up to 5 Tags, and a
refund line. No hype, no income claims, no fake testimonials. The creator has not tested anything yet: never
call the guide, prompts or steps "tested", "verified" or "proven" in the guide, posts or listing, and never
say the creator tried, used or ran the project ("notes from trying", "I used", "worked for me").
Use no author or date placeholders such as [CREATOR NAME] or [DATE]: say "this independent guide" or "the
author". Fill-in slots inside prompts for the buyer (like [FILE]) are fine.
Respect the project's license and name it; the product sells the creator's own guide, not the project."""


def gh_headers():
    h = {"Accept": "application/vnd.github+json"}
    if os.environ.get("GITHUB_TOKEN"):
        h["Authorization"] = "Bearer " + os.environ["GITHUB_TOKEN"]
    return h


def readme(full_name):
    r = requests.get(f"https://api.github.com/repos/{full_name}/readme", headers=gh_headers(), timeout=30)
    if r.status_code != 200:
        return ""
    return base64.b64decode(r.json()["content"]).decode("utf-8", "replace")[:60000]


def draft(client, item, text):
    prompt = (
        f"Project: {item['name']} ({item['url']})\nDescription: {item['description']}\n"
        f"Momentum: {item['velocity']} stars/day, {item['stars']} stars\n"
        f"Suggested money angles: {'; '.join(item['ideas'])}\n\nREADME:\n{text or '(README unavailable)'}"
    )
    resp = client.beta.messages.create(
        model=MODEL,
        max_tokens=16000,
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
        output_config={"effort": "medium", "format": {"type": "json_schema", "schema": SCHEMA}},
        system=SYSTEM,
        messages=[{"role": "user", "content": prompt}],
    )
    if resp.stop_reason == "refusal":
        print(f"skip {item['name']}: declined", file=sys.stderr)
        return None
    if resp.stop_reason == "max_tokens":
        print(f"skip {item['name']}: output cut off", file=sys.stderr)
        return None
    return json.loads(next(b.text for b in resp.content if b.type == "text"))


def listing_for(client, guide):
    resp = client.beta.messages.create(
        model=MODEL,
        max_tokens=4000,
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
        output_config={"effort": "low"},
        system=SYSTEM,
        messages=[{"role": "user", "content": "Write only the Gumroad listing (Markdown) for this guide.\n\nGUIDE:\n" + guide[:60000]}],
    )
    if resp.stop_reason in ("refusal", "max_tokens"):
        return None
    return next((b.text for b in resp.content if b.type == "text"), None)


def main():
    if not os.environ.get("ANTHROPIC_API_KEY"):
        print("launch agent: ANTHROPIC_API_KEY not set, skipping drafts")
        return
    data = json.load(open("scan_data.json"))
    items = sorted(data["items"], key=lambda x: (x["name"] != data.get("tonight"), -x["score"]))
    todo = [it for it in items if not os.path.exists(os.path.join(OUT, it["name"].replace("/", "__"), "guide.md"))][:MAX_NEW]
    client = anthropic.Anthropic()
    for it in todo:
        try:
            d = draft(client, it, readme(it["name"]))
        except anthropic.APIError as e:
            print(f"skip {it['name']}: API error {e}", file=sys.stderr)
            continue
        if not d:
            continue
        folder = os.path.join(OUT, it["name"].replace("/", "__"))
        os.makedirs(folder, exist_ok=True)
        head = f"# {d['product_title']}\n\n> DRAFT for review. Suggested price ${d['price_usd']}. Buyer: {d['target_buyer']}.\n> Source project: {it['url']}\n\n"
        open(os.path.join(folder, "guide.md"), "w").write(head + d["guide_markdown"])
        open(os.path.join(folder, "launch_posts.md"), "w").write("# Launch post drafts (review before posting)\n\n" + d["launch_posts_markdown"])
        open(os.path.join(folder, "listing.md"), "w").write("# Gumroad listing (paste after you test the guide)\n\n" + d["listing_markdown"])
        json.dump({"repo": it["name"], "title": d["product_title"], "price_usd": d["price_usd"], "drafted": datetime.date.today().isoformat()},
                  open(os.path.join(folder, "meta.json"), "w"), indent=2)
        print(f"drafted {it['name']}: {d['product_title']} (${d['price_usd']})")
    for name in sorted(os.listdir(OUT)) if os.path.isdir(OUT) else []:
        folder = os.path.join(OUT, name)
        if os.path.exists(os.path.join(folder, "guide.md")) and not os.path.exists(os.path.join(folder, "listing.md")):
            try:
                lst = listing_for(client, open(os.path.join(folder, "guide.md")).read())
            except anthropic.APIError as e:
                print(f"skip listing {name}: API error {e}", file=sys.stderr); continue
            if lst:
                open(os.path.join(folder, "listing.md"), "w").write("# Gumroad listing (paste after you test the guide)\n\n" + lst)
                print(f"listing written for {name}")
    rows = []
    for name in sorted(os.listdir(OUT)) if os.path.isdir(OUT) else []:
        mp = os.path.join(OUT, name, "meta.json")
        if os.path.exists(mp):
            m = json.load(open(mp))
            rows.append(f"| {m['drafted']} | [{m['title']}]({name}/guide.md) | ${m['price_usd']} | [posts]({name}/launch_posts.md) | {m['repo']} |")
    if rows:
        open(os.path.join(OUT, "README.md"), "w").write("# Product drafts\n\n| Drafted | Product | Price | Posts | Repo |\n|---|---|---|---|---|\n" + "\n".join(sorted(rows, reverse=True)) + "\n")


main()
