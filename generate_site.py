"""Builds the public radar site in docs/: index.html, feed.xml (RSS), data.json,
sitemap.xml and robots.txt. Settings come from config.json."""
import datetime
import html
import json
import os

data = json.load(open("scan_data.json"))
cfg = json.load(open("config.json")) if os.path.exists("config.json") else {}

title = cfg.get("site_title", "Opportunity Radar")
tagline = cfg.get("tagline", "Fast-rising GitHub projects, scored for the money-making gaps around them.")
site_url = cfg.get("site_url", "https://pele360.github.io/opportunity-radar/").rstrip("/") + "/"
news = cfg.get("newsletter_url", "")
prem = cfg.get("premium_url", "")
prem_label = cfg.get("premium_label", "Get the Solo Business Skill Pack ($19)")
prem_blurb = cfg.get("premium_blurb", "")
svc = cfg.get("service_url", "")  # optional done-for-you offer shown next to the premium button
svc_label = cfg.get("service_label", "")
spons = cfg.get("sponsor_email", "")
# Optional: the same scan as a paid Apify Store Actor (pay per result, billed by Apify). Empty = no line.
actor_url = cfg.get("actor_url", "")
# Optional: always-on API + MCP server over the scan history (Apify Server Actor, pay per call). Empty = no sentence.
index_url = cfg.get("index_actor_url", "")
tools = cfg.get("tools", [])  # list of {"name": ..., "url": ...}

items = data["items"]
maxv = max([x["velocity"] for x in items] or [1])
esc = html.escape

import site_chrome  # shared header/footer/fonts; styles in docs/assets/site.css


def fmt_num(v):
    return ("{:,.0f}".format(v)) if v >= 100 else ("{:,.1f}".format(v).rstrip("0").rstrip("."))


def split_name(name):
    owner, _, repo = name.partition("/")
    return (owner, repo) if repo else ("", name)


def make_card(i, it):
    pct = max(min(it["velocity"] / maxv * 100, 100), 2)
    owner, repo = split_name(it["name"])
    ideas_html = "".join("<li>" + esc(x) + "</li>" for x in it["ideas"])
    chips = "".join("<span>" + esc(r) + "</span>" for r in it["reasons"])
    return (
        "<article class='card project' id='p" + str(i) + "'><div class='top'>"
        "<span class='rank'>#" + str(i).zfill(2) + "</span>"
        "<h3><a href='" + esc(it["url"]) + "'>" + ("<span class='owner'>" + esc(owner) + "/</span>" if owner else "")
        + esc(repo) + "</a></h3>"
        "<div class='ring' style='--p:" + str(it["score"]) + "' title='Score " + str(it["score"]) + "/100'><b>"
        + str(it["score"]) + "</b></div></div>"
        "<p class='desc'>" + esc(it["description"]) + "</p>"
        "<div class='momentum'><strong>" + fmt_num(it["velocity"]) + "</strong> stars/day"
        "<div class='track'><div class='fill' style='width:" + str(round(pct, 1)) + "%'></div></div>"
        + "{:,}".format(it["stars"]) + " total</div>"
        "<div class='chips'>" + chips + "</div>"
        "<div class='angles'><h4>Money angles</h4><ul>" + ideas_html + "</ul></div>"
        "<p class='muted'><a href='p/" + it["name"].replace("/", "--").lower() + "/'>Details and history →</a></p></article>"
    )


tp = data.get("tonight")
tp_item = next((x for x in items if x["name"] == tp), None)
tonight_html = ""
if tp_item:
    tonight_html = (
        "<section class='card feature play' aria-labelledby='tonight'><div>"
        "<span class='chip'>Tonight's best play</span>"
        "<h2 id='tonight'><a href='" + esc(tp_item["url"]) + "' style='color:inherit;text-decoration:none'>"
        + esc(tp_item["name"]) + "</a></h2>"
        "<p class='idea'>" + esc(tp_item["ideas"][0]) + "</p>"
        "<ol class='steps'><li><span>1</span>Install it</li><li><span>2</span>Get one real result</li>"
        "<li><span>3</span>Package your setup</li><li><span>4</span>Post it honestly where its users are</li></ol>"
        "</div><div class='ring lg' style='--p:" + str(tp_item["score"]) + "'><div><b>" + str(tp_item["score"])
        + "</b><small>/100</small></div></div></section>"
    )

desc = (
    "Top " + str(len(items)) + " fast-rising GitHub projects for " + data["date"]
    + ", scored for momentum and the money-making gaps around them. Updated every 5 hours."
)
ld = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "name": title + " " + data["date"],
    "itemListElement": [
        {"@type": "ListItem", "position": i, "url": it["url"], "name": it["name"]}
        for i, it in enumerate(items, 1)
    ],
}

head = (
    "<!doctype html><html lang='en'><head><meta charset='utf-8'>"
    "<meta name='viewport' content='width=device-width, initial-scale=1'>"
    "<title>" + esc(title) + " - trending GitHub projects to build on and monetize</title>"
    "<meta name='description' content='" + esc(desc) + "'>"
    "<link rel='canonical' href='" + esc(site_url) + "'>"
    "<link rel='alternate' type='application/rss+xml' title='" + esc(title) + "' href='" + esc(site_url) + "feed.xml'>"
    "<meta property='og:type' content='website'><meta property='og:title' content='" + esc(title) + "'>"
    "<meta property='og:description' content='" + esc(desc) + "'><meta property='og:url' content='" + esc(site_url) + "'>"
    "<meta name='twitter:card' content='summary'>"
    "<link rel='icon' href='favicon.svg' type='image/svg+xml'><link rel='icon' href='favicon.ico' sizes='32x32'>"
    "<link rel='apple-touch-icon' href='apple-touch-icon.png'>"
    "<script type='application/ld+json'>" + json.dumps(ld).replace("</", "<\\/") + "</script>"
    + site_chrome.head_links("") + "</head><body>"
)

# Calls to action (labels say exactly what the visitor gets)
cta = ["<a class='btn' href='#projects'>See today's top " + str(len(items)) + "</a>"]
if news:
    cta.append("<a class='btn' href='" + esc(news) + "'>Get this weekly by email</a>")
cta.append("<a class='btn' href='feed.xml'>Follow via RSS</a>")
if spons:
    cta.append("<a class='btn' href='mailto:" + esc(spons) + "'>Sponsor this radar</a>")

top_score = max([x["score"] for x in items] or [0])
stats = (
    "<div class='stats'>"
    "<div class='stat'><div class='label'>Projects today</div><div class='value'>" + str(len(items)) + "</div></div>"
    "<div class='stat'><div class='label'>Top momentum</div><div class='value'>" + fmt_num(maxv)
    + "<span class='muted'> ★/day</span></div></div>"
    "<div class='stat'><div class='label'>Top score</div><div class='value'>" + str(top_score)
    + "<span class='muted'>/100</span></div></div>"
    "<div class='stat'><div class='label'>Rescans</div><div class='value'>5h</div></div></div>"
)
header = (
    site_chrome.header("") + "<main class='page wide'><section class='hero'>"
    "<span class='tag'>Scan " + esc(data["date"]) + " · auto-updates every 5 hours</span>"
    "<h1>Today's fastest-rising GitHub projects, <span class='grad'>scored for the money-making gaps</span></h1>"
    "<p class='lead'>Every 5 hours we find the GitHub projects gaining stars fastest, score each one for momentum, "
    "ecosystem fit and the commercial gap around it, and list concrete money angles to research.</p><div>" + "".join(cta) + "</div>" + stats + "</section>"
)
projects_html = (
    "<div class='section-head' id='projects'><h2>Today's top " + str(len(items)) + "</h2>"
    "<p>Score = momentum + ecosystem angle + commercial gap · data: public GitHub API</p></div>"
    "<div class='projects'>" + "".join(make_card(i, it) for i, it in enumerate(items, 1)) + "</div>"
)
if actor_url:
    projects_html += (
        "<p class='muted' id='actor'>Want this scan for your own topic, star threshold or time window, as JSON or CSV "
        "in your own workflows or AI agents? Run <a href='" + esc(actor_url) + "'>GitHub Breakout Repos on the Apify Store</a> "
        "(pay per repo returned, billed by Apify)."
        + (" Need an always-on API or MCP server with every scan since July 2026 (first-seen dates, stars per day)? "
           "Use <a href='" + esc(index_url) + "'>Breakout Repos Index on the Apify Store</a> (pay per call)." if index_url else "")
        + "</p>"
    )
tools_html = ""
if tools:
    tools_html = (
        "<div class='section-head' id='tools'><h2>Free AI cost tools</h2>"
        "<p>Run in your browser · nothing uploaded · prices checked monthly</p></div><div class='tools'>"
        + "".join(
            "<a class='tool' href='" + esc(t["url"]) + "'><span class='ico'>" + esc(t.get("icon", "→")) + "</span>"
            "<b>" + esc(t["name"]) + "</b><span>" + esc(t.get("blurb", "")) + "</span><span class='go'>Open tool →</span></a>"
            for t in tools)
        + "</div>"
    )
band = ""
if prem:
    band = (
        "<section class='band'><h2>Put these trends to work this week</h2><p>" + esc(prem_blurb or prem_label) + "</p>"
        "<a class='btn' href='" + esc(prem) + "'>" + esc(prem_label) + "</a>"
        + ("<a class='btn' href='" + esc(svc) + "'>" + esc(svc_label) + "</a>" if svc and svc_label else "")
        + ("<a class='btn' href='#tools'>Browse the free tools</a>" if tools else "") + "</section>"
    )
footer = (
    "<p class='muted' style='margin-top:28px'>Money angles are ideas to research, not income promises.</p></main>"
    + site_chrome.footer("") + "</body></html>"
)

page = head + header + tonight_html + projects_html + tools_html + band + footer
os.makedirs("docs", exist_ok=True)
open("docs/index.html", "w").write(page)

# Project pages: one page per project ever spotted, kept across scans (docs/p/<owner>--<repo>/).
# Each scan updates the projects it sees; older ones stay as an archive. Index of all: docs/p/index.json.
P_DIR = "docs/p"
os.makedirs(P_DIR, exist_ok=True)
p_index_path = os.path.join(P_DIR, "index.json")
p_index = json.load(open(p_index_path)) if os.path.exists(p_index_path) else {}
for it in items:
    rec = p_index.get(it["name"], {"first_seen": data["date"]})
    rec.update({k: it[k] for k in ("score", "stars", "velocity", "description", "reasons", "ideas", "url")})
    rec["last_seen"] = data["date"]
    p_index[it["name"]] = rec
json.dump(p_index, open(p_index_path, "w"), indent=1, sort_keys=True)


def slug(name):
    return name.replace("/", "--").lower()


def full_desc(d):
    # The scanner keeps the first 200 characters of GitHub's description: mark the cut.
    return d.rstrip() + "…" if len(d) >= 200 else d


def offer_band(prefix):
    out = ""
    if prem:
        out += "<a class='btn' href='" + esc(prem) + "'>" + esc(prem_label) + "</a>"
    if svc and svc_label:
        out += "<a class='btn' href='" + esc(svc) + "'>" + esc(svc_label) + "</a>"
    return ("<section class='band'><h2>Put it to work</h2><p>" + esc(prem_blurb or prem_label) + "</p>" + out
            + "<a class='btn' href='" + prefix + "#tools'>Free AI cost tools</a></section>") if out else ""


def project_page(name, r):
    owner, repo = split_name(name)
    url = site_url + "p/" + slug(name) + "/"
    t = repo + " by " + owner + ": growth, what it does and ways to build on it"
    d = (repo + " (" + name + ") is gaining " + fmt_num(r["velocity"]) + " GitHub stars a day. What it does, why it is "
         "rising and concrete ways to build on or monetize it. Spotted " + r["first_seen"] + ".")
    ld = {"@context": "https://schema.org", "@type": "SoftwareSourceCode", "name": repo, "codeRepository": r["url"],
          "description": r["description"], "author": {"@type": "Person" if owner else "Organization", "name": owner}}
    stale = r["last_seen"] != data["date"]
    return (
        "<!doctype html><html lang='en'><head><meta charset='utf-8'>"
        "<meta name='viewport' content='width=device-width, initial-scale=1'>"
        "<title>" + esc(t) + "</title><meta name='description' content='" + esc(d) + "'>"
        "<link rel='canonical' href='" + esc(url) + "'>"
        "<meta property='og:type' content='article'><meta property='og:title' content='" + esc(t) + "'>"
        "<meta property='og:description' content='" + esc(d) + "'><meta property='og:url' content='" + esc(url) + "'>"
        "<meta name='twitter:card' content='summary'>"
        "<link rel='icon' href='../../favicon.svg' type='image/svg+xml'><link rel='icon' href='../../favicon.ico' sizes='32x32'>"
        "<script type='application/ld+json'>" + json.dumps(ld).replace("</", "<\\/") + "</script>"
        + site_chrome.head_links("../../") + "</head><body>" + site_chrome.header("../../")
        + "<main class='page'><section class='hero'><span class='tag'>Spotted " + esc(r["first_seen"])
        + (" · last seen " + esc(r["last_seen"]) if stale else " · in today's radar") + "</span>"
        "<h1>" + esc(repo) + "</h1><p class='muted'>by " + esc(owner) + "</p>"
        "<p class='lead'>" + esc(full_desc(r["description"])) + "</p>"
        "<a class='btn' href='" + esc(r["url"]) + "'>View on GitHub</a></section>"
        "<div class='stats'><div class='stat'><div class='label'>Stars/day</div><div class='value'>" + fmt_num(r["velocity"])
        + "</div></div><div class='stat'><div class='label'>Stars</div><div class='value'>" + "{:,}".format(r["stars"])
        + "</div></div><div class='stat'><div class='label'>Radar score</div><div class='value'>" + str(r["score"])
        + "<span class='muted'>/100</span></div></div></div>"
        "<section class='card'><h2>Why it scored</h2><div class='chips'>"
        + "".join("<span>" + esc(x) + "</span>" for x in r["reasons"]) + "</div></section>"
        "<section class='card'><h2>Ways to build on it</h2><ul>" + "".join("<li>" + esc(x) + "</li>" for x in r["ideas"])
        + "</ul><p class='muted'>Ideas to research, not income promises. Check the project's license before selling "
        "anything built on it.</p></section>"
        + offer_band("../../")
        + "<p class='muted'>Numbers are from the public GitHub API on the date shown. "
        "<a href='../'>All tracked projects</a> · <a href='../../'>Today's radar</a></p></main>"
        + site_chrome.footer("../../") + "</body></html>"
    )


for name, r in p_index.items():
    os.makedirs(os.path.join(P_DIR, slug(name)), exist_ok=True)
    open(os.path.join(P_DIR, slug(name), "index.html"), "w").write(project_page(name, r))

ordered = sorted(p_index.items(), key=lambda kv: (kv[1]["last_seen"], kv[1]["velocity"]), reverse=True)
hub_t = "Every fast-rising GitHub project " + title + " has tracked"
open(os.path.join(P_DIR, "index.html"), "w").write(
    "<!doctype html><html lang='en'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width, initial-scale=1'>"
    "<title>" + esc(hub_t) + "</title><meta name='description' content='" + esc(str(len(p_index)) + " fast-rising GitHub "
    "projects spotted by " + title + ", with growth, what each does and ways to build on it.") + "'>"
    "<link rel='canonical' href='" + esc(site_url + "p/") + "'>"
    "<link rel='icon' href='../favicon.svg' type='image/svg+xml'>" + site_chrome.head_links("../") + "</head><body>"
    + site_chrome.header("../") + "<main class='page'><section class='hero'><h1>All tracked projects</h1>"
    "<p class='lead'>" + str(len(p_index)) + " fast-rising GitHub projects, newest sightings first.</p></section>"
    "<section class='card'><ul>" + "".join(
        "<li><a href='" + slug(n) + "/'>" + esc(n) + "</a> <span class='muted'>· " + fmt_num(r["velocity"])
        + " stars/day · last seen " + esc(r["last_seen"]) + "</span></li>" for n, r in ordered)
    + "</ul></section>" + offer_band("../") + "</main>" + site_chrome.footer("../") + "</body></html>"
)

# RSS feed: one entry per scan, so readers get each new edition
now = datetime.datetime.now(datetime.timezone.utc)
pub = now.strftime("%a, %d %b %Y %H:%M:%S +0000")
top5 = "".join(
    "<p><b>" + esc(it["name"]) + "</b> (" + str(it["score"]) + "/100, " + str(it["velocity"]) + " stars/day): "
    + esc(it["description"]) + "<br>Money angle: " + esc(it["ideas"][0]) + "</p>"
    for it in items[:5]
)
if prem:
    top5 += "<p><a href='" + esc(prem) + "'>" + esc(prem_label) + "</a></p>"
rss = (
    "<?xml version='1.0' encoding='UTF-8'?><rss version='2.0'><channel>"
    "<title>" + esc(title) + "</title><link>" + esc(site_url) + "</link>"
    "<description>" + esc(tagline) + "</description><lastBuildDate>" + pub + "</lastBuildDate>"
    "<item><title>" + esc(title + " - " + data["date"] + " - top pick: " + (tp or items[0]["name"] if items else ""))
    + "</title><link>" + esc(site_url) + "</link><guid isPermaLink='false'>radar-" + now.strftime("%Y%m%d%H") + "</guid>"
    "<pubDate>" + pub + "</pubDate><description>" + esc(top5) + "</description></item>"
    "</channel></rss>"
)
open("docs/feed.xml", "w").write(rss)

json.dump({"date": data["date"], "generated_utc": now.isoformat(), "tonight": tp, "items": items},
          open("docs/data.json", "w"), indent=2)
open("docs/sitemap.xml", "w").write(
    "<?xml version='1.0' encoding='UTF-8'?><urlset xmlns='http://www.sitemaps.org/schemas/sitemap/0.9'>"
    "<url><loc>" + esc(site_url) + "</loc><lastmod>" + now.date().isoformat() + "</lastmod><changefreq>hourly</changefreq></url>"
    + "".join("<url><loc>" + esc(site_url + t["url"]) + "</loc></url>" for t in tools if not t["url"].startswith("http"))
    + "<url><loc>" + esc(site_url) + "p/</loc></url>"
    + "".join("<url><loc>" + esc(site_url + u) + "</loc></url>" for u in ("services/", "order/", "buy-online-business/", "buy-online-business/amazon-businesses/", "buy-online-business/youtube-channels/", "buy-online-business/content-websites/", "buy-online-business/online-stores/", "buy-online-business/software-businesses/", "buy-online-business/under-100k/", "buy-online-business/five-hours-a-week/", "services/demo/", "services/arabic-policy-assistant/"))
    + "".join("<url><loc>" + esc(site_url + "p/" + slug(n) + "/") + "</loc><lastmod>" + esc(r["last_seen"])
              + "</lastmod></url>" for n, r in p_index.items())
    + "</urlset>"
)
open("docs/robots.txt", "w").write("User-agent: *\nAllow: /\nSitemap: " + site_url + "sitemap.xml\n")
print("Site generated: docs/ (" + str(len(items)) + " items, RSS, data.json, sitemap)")
