"""Shared site chrome (fonts, stylesheet link, header, footer) for the radar homepage and the
free tool pages. Styles live in docs/assets/site.css.

    python site_chrome.py          # restyle every tool page listed in config.json "tools"

generate_site.py imports head_links/header/footer for the homepage. On tool pages the chrome is
wrapped in <!-- chrome:* --> markers, so re-running this script only refreshes those blocks
(e.g. after adding a tool to config.json); page content and prerendered numbers are untouched.
After running it, run: node tools/prerender/prerender.mjs --check
"""
import html
import json
import os
import re

esc = html.escape
HERE = os.path.dirname(os.path.abspath(__file__))
CFG = json.load(open(os.path.join(HERE, "config.json")))
TOOLS = CFG.get("tools", [])
PREMIUM = CFG.get("premium_url", "")
SERVICES_URL = "services/"  # docs/services/: WhatsApp assistant + website support bot, set up for the buyer
SERVICES_BLURB = "Answers your customers in Arabic and English from your own FAQs. From $449, live demo first"
FINDER_URL = "buy-online-business/"  # tools/deal-finder: has its own design, so it is linked here and not listed in config.json "tools"
CSS_VERSION = "4"  # bump when docs/assets/site.css changes, to refresh browser caches

def logo(gid):
    return (
    "<svg viewBox='0 0 64 64' aria-hidden='true'><defs><linearGradient id='" + gid + "' x1='0' y1='0' x2='1' y2='1'>"
    "<stop offset='0' stop-color='#2743E3'/><stop offset='1' stop-color='#6247F0'/></linearGradient></defs>"
    "<rect width='64' height='64' rx='14' fill='url(#" + gid + ")'/>"
    "<circle cx='32' cy='32' r='20' fill='none' stroke='#fff' stroke-width='4'/>"
    "<circle cx='32' cy='32' r='9' fill='none' stroke='#fff' stroke-width='3' opacity='.7'/>"
    "<path d='M32 32 L47 19' stroke='#fff' stroke-width='4' stroke-linecap='round'/>"
    "<circle cx='32' cy='32' r='3.5' fill='#fff'/></svg>"
)


def head_links(prefix):
    return (
        "<link rel='preconnect' href='https://fonts.googleapis.com'>"
        "<link rel='preconnect' href='https://fonts.gstatic.com' crossorigin>"
        "<link rel='stylesheet' href='https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600"
        "&family=IBM+Plex+Sans:wght@400;500;600;700&family=IBM+Plex+Sans+Arabic:wght@400;600&display=swap'>"
        "<link rel='stylesheet' href='" + prefix + "assets/site.css?v=" + CSS_VERSION + "'>"
        "<meta name='theme-color' content='#2743E3'>"
    )


def header(prefix, current=""):
    """current: tool url (e.g. 'token-counter/') or '' for the homepage."""
    items = "".join(
        "<a href='" + prefix + esc(t["url"]) + "'" + (" aria-current='page'" if t["url"] == current else "") + ">"
        + esc(t["name"]) + ("<small>" + esc(t["blurb"]) + "</small>" if t.get("blurb") else "") + "</a>"
        for t in TOOLS
    )
    cta = ("<a class='cta' href='" + esc(PREMIUM) + "'>Skill Pack $19</a>") if PREMIUM else ""
    if PREMIUM:
        items += ("<a class='menu-cta' href='" + esc(PREMIUM) + "'>Solo Business Skill Pack ($19)"
                  "<small>4 ready-made AI agent skills for Claude, ChatGPT or coding agents</small></a>")
    # The paid, done-for-you services (the only offers on sale today) get a menu entry on every page,
    # so phone visitors (who don't see the nav link below) can reach them too.
    items = ("<a class='menu-cta menu-top' href='" + prefix + SERVICES_URL + "'>WhatsApp AI assistant, set up for you"
             "<small>" + esc(SERVICES_BLURB) + "</small></a>"
             "<a href='" + prefix + FINDER_URL + "'>Online businesses for sale"
             "<small>Find one that fits your budget and weekly hours</small></a>") + items
    return (
        "<header class='site-header'><div class='bar'>"
        "<a class='brand' href='" + (prefix or "./") + "'>" + logo("lg-h") + "<span>Opportunity Radar</span>"
        "<span class='live'>live</span></a>"
        "<nav class='nav' aria-label='Site'>"
        "<a class='hide-sm' href='" + (prefix or "./") + "#projects'" + ("" if current else " aria-current='page'") + ">Radar</a>"
        "<a href='" + prefix + SERVICES_URL + "'" + (" aria-current='page'" if current == SERVICES_URL else "") + ">Services</a>"
        "<details><summary>Free tools</summary><div class='menu'>" + items + "</div></details>"
        + cta + "</nav></div></header>"
    )


def footer(prefix):
    links = ("<a href='" + prefix + FINDER_URL + "'>Online businesses for sale</a>"
             + "".join("<a href='" + prefix + esc(t["url"]) + "'>" + esc(t["name"]) + "</a>" for t in TOOLS))
    return (
        "<footer class='site-footer'><div class='inner'><div>"
        "<a class='brand' href='" + (prefix or "./") + "'>" + logo("lg-f") + "<span>Opportunity Radar</span></a>"
        "<p>Fast-rising GitHub projects, scored for the money-making gaps around them, plus free AI cost tools. "
        "Rescans itself every 5 hours.</p>"
        "<p><a href='" + prefix + "data.json'>data.json</a> · <a href='" + prefix + "feed.xml'>RSS feed</a>"
        + (" · <a href='" + esc(PREMIUM) + "'>Solo Business Skill Pack</a>" if PREMIUM else "") + "</p>"
        "<p><b>Done for you:</b> <a href='" + prefix + SERVICES_URL + "'>WhatsApp AI assistant &amp; website support bot</a>"
        " · <a href='" + prefix + SERVICES_URL + "demo/'>live demo</a></p>"
        + "</div><div><h4>Free tools</h4><div class='links'>" + links + "</div></div></div>"
        "<div class='legal'>Estimates and ideas to research, not income promises or financial advice. "
        "Not affiliated with GitHub, Anthropic, OpenAI or Google.</div></footer>"
    )


# ---------- tool pages ----------
def _block(name, body):
    return "<!-- chrome:" + name + " -->" + body + "<!-- /chrome:" + name + " -->"


def _replace_block(src, name, body):
    pat = re.compile(r"<!-- chrome:" + name + r" -->.*?<!-- /chrome:" + name + r" -->", re.S)
    if not pat.search(src):
        raise ValueError("missing chrome block " + name)
    return pat.sub(lambda m: _block(name, body), src, count=1)


def restyle(path, url):
    src = open(path, encoding="utf-8").read()
    prefix = "../"
    if "<!-- chrome:header -->" in src:  # already converted: refresh chrome only
        src = _replace_block(src, "head", head_links(prefix))
        src = _replace_block(src, "header", header(prefix, url))
        src = _replace_block(src, "footer", footer(prefix))
        return src
    # 1. old inline stylesheet -> shared fonts + stylesheet
    src, n = re.subn(r"<style>.*?</style>\s*", "", src, count=1, flags=re.S)
    if n != 1:
        raise ValueError(path + ": no <style> block")
    src = src.replace("</head>", _block("head", head_links(prefix)) + "\n</head>", 1)
    # 2. header + main wrapper; the intro (tag, h1, lead paragraphs) becomes the hero
    m = re.search(r"<body>\s*(<div class=\"tag\">.*?)(?=<div class=\"card)", src, re.S)
    if not m:
        raise ValueError(path + ": intro not found")
    hero = "<section class=\"hero\">\n" + m.group(1).rstrip() + "\n</section>\n\n"
    src = src[:m.start()] + "<body>\n" + _block("header", header(prefix, url)) + "\n<main class=\"page\">\n" + hero + src[m.end():]
    # 3. footer before the first script after <main>, closing the wrapper
    i = src.index("<script src=", src.index("<main"))
    src = src[:i] + "</main>\n" + _block("footer", footer(prefix)) + "\n" + src[i:]
    # 4. tables that scroll sideways on phones
    out, pos = [], 0
    for t in re.finditer(r"<table\b.*?</table>", src, re.S):
        out.append(src[pos:t.start()])
        before = src[max(0, t.start() - 40):t.start()]
        out.append(t.group(0) if 'class="tablewrap">' in before else "<div class=\"tablewrap\">" + t.group(0) + "</div>")
        pos = t.end()
    out.append(src[pos:])
    return "".join(out)


if __name__ == "__main__":
    for t in TOOLS:
        if t["url"].startswith("http"):
            continue
        p = os.path.join(HERE, "docs", t["url"], "index.html")
        new = restyle(p, t["url"])
        if new != open(p, encoding="utf-8").read():
            open(p, "w", encoding="utf-8").write(new)
            print("restyled", t["url"])
        else:
            print("same    ", t["url"])
    # Hand-written service pages: swap their header/footer for the current ones (content untouched).
    for rel, prefix in (("services/index.html", "../"), ("order/index.html", "../"), ("services/demo/index.html", "../../"),
                        ("services/arabic-policy-assistant/index.html", "../../")):
        p = os.path.join(HERE, "docs", rel)
        src = open(p, encoding="utf-8").read()
        new = re.sub(r"<header class='site-header'>.*?</header>", lambda m: header(prefix, SERVICES_URL), src, count=1, flags=re.S)
        new = re.sub(r"<footer class='site-footer'>.*?</footer>", lambda m: footer(prefix), new, count=1, flags=re.S)
        if new != src:
            open(p, "w", encoding="utf-8").write(new)
            print("restyled", rel)
        else:
            print("same    ", rel)
