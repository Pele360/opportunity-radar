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
spons = cfg.get("sponsor_email", "")
tools = cfg.get("tools", [])  # list of {"name": ..., "url": ...}

items = data["items"]
maxv = max([x["velocity"] for x in items] or [1])
esc = html.escape

CSS = (
    "body{font-family:'IBM Plex Mono',Menlo,Consolas,monospace;background:#F5F7F2;color:#101915;max-width:760px;margin:0 auto;padding:40px 20px;line-height:1.5}"
    ".card{background:#fff;border:2px solid #101915;border-radius:6px;padding:20px;margin-bottom:18px}"
    ".score{color:#2743E3;font-weight:bold;font-size:20px}"
    ".bar{height:10px;background:#D8DED6;border:1px solid #101915;border-radius:2px}"
    ".fill{height:100%;background:#2743E3}"
    "a{color:#2743E3}"
    "a.btn{display:inline-block;background:#2743E3;color:#fff;text-decoration:none;padding:10px 16px;border-radius:4px;margin:4px 8px 4px 0;font-weight:bold}"
    "a.btn.alt{background:#fff;color:#2743E3;border:2px solid #2743E3}"
    ".muted{color:#66746C;font-size:13px}"
    "footer{margin-top:30px;font-size:13px;color:#66746C}"
)

# Calls to action (labels say exactly what the buyer gets)
cta = []
if news:
    cta.append("<a class='btn' href='" + esc(news) + "'>Get this weekly by email</a>")
cta.append("<a class='btn alt' href='feed.xml'>Follow via RSS</a>")
if prem:
    cta.append("<a class='btn' href='" + esc(prem) + "'>" + esc(prem_label) + "</a>")
if spons:
    cta.append("<a class='btn alt' href='mailto:" + esc(spons) + "'>Sponsor this radar</a>")
for t in tools:
    cta.append("<a class='btn alt' href='" + esc(t["url"]) + "'>Free: " + esc(t["name"]) + "</a>")
links = "".join(cta)
blurb = ("<p class='muted'>" + esc(prem_blurb) + "</p>") if (prem and prem_blurb) else ""


def make_card(i, it):
    pct = max(min(it["velocity"] / maxv * 100, 100), 2)
    ideas_html = "".join("<li>" + esc(x) + "</li>" for x in it["ideas"])
    reasons = esc("; ".join(it["reasons"]))
    return (
        "<div class='card' id='p" + str(i) + "'><b>" + str(i).zfill(2) + "</b> <a href='" + esc(it["url"]) + "'>"
        + esc(it["name"]) + "</a> <span class='score'>" + str(it["score"]) + "/100</span><p>" + esc(it["description"])
        + "</p><div>Momentum: " + str(it["velocity"]) + " stars/day (" + str(it["stars"]) + " total)</div>"
        "<div class='bar'><div class='fill' style='width:" + str(round(pct, 1)) + "%'></div></div>"
        "<p class='muted'>" + reasons + "</p><b>Money angles</b><ul>" + ideas_html + "</ul></div>"
    )


tp = data.get("tonight")
tp_item = next((x for x in items if x["name"] == tp), None)
tonight_html = ""
if tp_item:
    tonight_html = (
        "<div class='card' style='border-color:#2743E3'><b style='color:#2743E3'>TONIGHT'S BEST PLAY</b><h2>"
        + esc(tp_item["name"]) + "</h2><p>" + esc(tp_item["ideas"][0]) + "</p>"
        "<p class='muted'>Step-by-step: install it, get one real result, package your setup, post it honestly where the "
        "project's users are.</p></div>"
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
    "<style>" + CSS + "</style></head><body>"
)
header = (
    "<div style='color:#2743E3;font-weight:bold'>Scan date " + esc(data["date"]) + " - auto-updates every 5 hours</div>"
    "<h1>" + esc(title) + "</h1><p>" + esc(tagline) + "</p>" + links + blurb
)
tools_html = ""
if tools:
    tools_html = "<p><b>Free tools:</b> " + " · ".join(
        "<a href='" + esc(t["url"]) + "'>" + esc(t["name"]) + "</a>" for t in tools) + "</p>"
footer = (
    "<footer>" + tools_html + "<p>Score = momentum + ecosystem angle + commercial gap. Data: public GitHub API. "
    "Raw data: <a href='data.json'>data.json</a> · <a href='feed.xml'>RSS</a></p>"
    "<p>Money angles are ideas to research, not income promises.</p></footer></body></html>"
)

page = head + header + tonight_html + "".join(make_card(i, it) for i, it in enumerate(items, 1)) + footer
os.makedirs("docs", exist_ok=True)
open("docs/index.html", "w").write(page)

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
    + "</urlset>"
)
open("docs/robots.txt", "w").write("User-agent: *\nAllow: /\nSitemap: " + site_url + "sitemap.xml\n")
print("Site generated: docs/ (" + str(len(items)) + " items, RSS, data.json, sitemap)")
