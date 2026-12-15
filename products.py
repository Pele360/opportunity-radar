"""Standalone, separately branded sales pages, one per product, in docs/products/<slug>/.

    python products.py     # rewrite every page from PRODUCTS below

Each page is self-contained (own colors, logo, fonts and inline CSS) and links straight to where
the product is bought or run. Prices on Apify pages say "from": the live price is the one on Apify.
"""
import html
import os

esc = html.escape
SITE = "https://pele360.github.io/opportunity-radar/"
HERE = os.path.dirname(os.path.abspath(__file__))

PRODUCTS = [
    {
        "slug": "ai-support-bot",
        "brand": "AnswerDesk",
        "kicker": "Done-for-you AI support assistant",
        "title": "An AI support bot that answers your customers, set up in 48 hours",
        "sub": "We train an assistant on your FAQs and policies, test it on real questions, and install it on "
               "your website or give you a shareable link. You don't touch any code.",
        "color": "#0E9F6E", "color2": "#0B6E4F", "mark": "chat",
        "price": "From $299", "price_note": "One-time payment. Starter $299, Pro $599.",
        "cta": "Get your support bot", "url": "https://htoomee.gumroad.com/l/ai-support-bot",
        "features": [
            ("Trained on your business", "Up to 30 FAQs plus your delivery, returns, hours and contact policies (Pro: up to 100 FAQs and documents)."),
            ("Tested before you see it", "We run it on 20 real customer questions and share the results with you."),
            ("No made-up answers", "When it doesn't know, it says so and tells the customer how to reach you."),
            ("On your site or a link", "Installed on your website, or a shareable link you can send anywhere."),
            ("Two languages on Pro", "Pro answers in two languages, such as Arabic and English, and emails you hard cases."),
            ("You stay in control", "A one-page guide shows you how to update its answers yourself."),
        ],
        "plans": [
            ("Starter", "$299", ["Up to 30 FAQs and your policies", "Tested on 20 real questions", "Website install or shareable link", "One round of changes within 7 days"]),
            ("Pro", "$599", ["Everything in Starter", "Up to 100 FAQs and documents", "Escalation to your email", "Answers in two languages", "30 days of tweaks"]),
        ],
        "how": ["Fill a 15-minute intake form.", "We build and test your assistant.", "You get it live within two working days."],
        "trust": "Full refund if it isn't delivered within 7 days of your completed intake form, or if you cancel before work starts.",
    },
    {
        "slug": "solo-business-skill-pack",
        "brand": "SoloKit",
        "kicker": "AI agent skills for one-person businesses",
        "title": "Four ready-made AI skills that sell for you",
        "sub": "Drop-in skill files for Claude, ChatGPT or coding agents: a copywriter, an SEO writer, a support "
               "agent and a social media manager, each written for selling online.",
        "color": "#E8590C", "color2": "#B33F00", "mark": "spark",
        "price": "$19", "price_note": "One-time download. Use it with any AI assistant.",
        "cta": "Get the Skill Pack", "url": "https://htoomee.gumroad.com/l/leumxa",
        "features": [
            ("Copywriter", "Product pages, emails and ads written to convert."),
            ("SEO writer", "Articles and descriptions built to be found in search."),
            ("Support agent", "Clear, friendly replies to customer questions."),
            ("Social media manager", "Posts and captions in a consistent voice."),
        ],
        "how": ["Buy and download the pack.", "Add the skill files to your AI assistant.", "Ask it to write, and it follows the skill."],
    },
    {
        "slug": "arabic-text-normalizer",
        "brand": "Nuqta",
        "kicker": "Arabic text cleaning API",
        "title": "Clean Arabic text for search, AI and RAG in one call",
        "sub": "Strip tashkeel and tatweel, unify alef, ya, ta marbuta and hamza, convert Arabic-Indic digits, and add "
               "Buckwalter or Latin transliteration. Runs on Apify, by API or as an MCP tool for AI agents.",
        "ar": "نظّف النص العربي للبحث والذكاء الاصطناعي: إزالة التشكيل والتطويل، توحيد الألف والياء والتاء المربوطة والهمزة، تحويل الأرقام، والنقل الحرفي.",
        "color": "#7C3AED", "color2": "#5B21B6", "mark": "dot",
        "price": "$1 per 1,000 texts", "price_note": "Pay only for what you process. Try it free on Apify.",
        "cta": "Try it on Apify", "url": "https://apify.com/pele360/arabic-text-normalizer",
        "features": [
            ("Remove diacritics", "Tashkeel and tatweel stripped so the same word always matches."),
            ("Unify letter forms", "Alef, ya, ta marbuta and hamza variants mapped to one form, each switchable."),
            ("Digits your way", "Convert Arabic-Indic digits to Western, or the other way round."),
            ("Transliteration", "Reversible Buckwalter or readable Latin, for indexing and analytics."),
            ("Bulk and fast", "Send one text or thousands in a single run. No external services called."),
            ("Agent ready", "Works as an MCP tool, so AI agents can call it directly."),
        ],
        "how": ["Open it on Apify and paste your text.", "Pick the cleaning options you need.", "Download the results or call it from your code."],
    },
    {
        "slug": "document-to-markdown",
        "brand": "Mudawwan",
        "kicker": "Documents to AI-ready Markdown",
        "title": "Turn PDFs, scans and Office files into clean Markdown",
        "sub": "PDF, Word, Excel, PowerPoint and images become Markdown that AI agents and RAG pipelines can read. "
               "Keeps tables, reads scans with OCR, and handles Arabic right-to-left text properly.",
        "color": "#0F766E", "color2": "#115E59", "mark": "doc",
        "price": "From $3 per 1,000 documents", "price_note": "Plus a charge per page that needs OCR. Failed documents aren't charged. The live price is on Apify.",
        "cta": "Try it on Apify", "url": "https://apify.com/pele360/arabic-english-document-to-markdown",
        "features": [
            ("Every common format", "PDF, Word, Excel, PowerPoint and images in one tool."),
            ("Tables kept", "Tables come out as real Markdown tables, not jumbled text."),
            ("OCR for scans", "Scanned pages are read with OCR, in Arabic and English."),
            ("Right-to-left done right", "Arabic text keeps its reading order."),
            ("Fair billing", "Failed documents cost nothing."),
            ("Agent ready", "Works as an MCP tool for AI agents."),
        ],
        "how": ["Give it file links or uploads on Apify.", "It converts each document to Markdown.", "Feed the output to your AI or search index."],
    },
    {
        "slug": "llm-api-prices",
        "brand": "TokenTag",
        "kicker": "AI model price data",
        "title": "Compare Claude, GPT and Gemini API prices in one table",
        "sub": "Current list prices per 1M input and output tokens, sorted cheapest first, with a monthly cost "
               "estimate for your own workload. For developers, finance teams and AI agents.",
        "color": "#2563EB", "color2": "#1D4ED8", "mark": "tag",
        "price": "$2 per 1,000 results", "price_note": "One result is one model. A full run costs a few cents.",
        "cta": "Try it on Apify", "url": "https://apify.com/pele360/llm-api-prices",
        "features": [
            ("Three providers", "Claude, GPT and Gemini models side by side."),
            ("Input and output prices", "Standard list price per 1M tokens for each model."),
            ("Your monthly cost", "Enter your token volume and get an estimate per model."),
            ("Cheapest first", "Sorted so the best value is at the top."),
            ("Automate it", "Schedule it on Apify or call it from your code."),
            ("Agent ready", "Works as an MCP tool for AI agents."),
        ],
        "how": ["Open it on Apify.", "Optionally enter your monthly token volume.", "Get the price table as JSON, CSV or Excel."],
    },
    {
        "slug": "github-breakout-repos",
        "brand": "Breakout",
        "kicker": "Early signals from GitHub",
        "title": "Find fast-rising GitHub projects before they go mainstream",
        "sub": "Each repo is scored for momentum, ecosystem fit and commercial gap, with a plain reason and ideas "
               "for products or services to build around it. Filter by topics like MCP, AI agents or RAG.",
        "color": "#DB2777", "color2": "#9D174D", "mark": "rocket",
        "price": "From $3 per 1,000 repos", "price_note": "Pay only for repos returned. The live price is on Apify.",
        "cta": "Try it on Apify", "url": "https://apify.com/pele360/github-breakout-repos",
        "features": [
            ("Momentum score", "Stars per day, so you see what's rising now, not what was big last year."),
            ("Why it matters", "A short explanation for every repo."),
            ("Money ideas", "Suggested products or services to build or sell around each one."),
            ("Topic filters", "Focus on MCP, AI agents, RAG or any topic you choose."),
            ("Scheduled scans", "Run it daily on Apify and get fresh lists automatically."),
            ("Agent ready", "Works as an MCP tool for AI agents."),
        ],
        "how": ["Open it on Apify.", "Pick topics and how many repos you want.", "Get the scored list as JSON, CSV or Excel."],
    },
]

MARKS = {
    "chat": "<path d='M16 18h32a6 6 0 0 1 6 6v14a6 6 0 0 1-6 6H30l-10 8v-8h-4a6 6 0 0 1-6-6V24a6 6 0 0 1 6-6z' fill='#fff'/>"
            "<circle cx='24' cy='31' r='3' fill='C'/><circle cx='32' cy='31' r='3' fill='C'/><circle cx='40' cy='31' r='3' fill='C'/>",
    "spark": "<path d='M32 10l5 15 15 5-15 5-5 15-5-15-15-5 15-5z' fill='#fff'/><circle cx='48' cy='48' r='4' fill='#fff' opacity='.8'/>",
    "dot": "<path d='M14 38c6 8 30 8 36 0' stroke='#fff' stroke-width='5' fill='none' stroke-linecap='round'/>"
           "<circle cx='32' cy='22' r='6' fill='#fff'/>",
    "doc": "<path d='M20 10h18l10 10v34H20z' fill='#fff'/><path d='M38 10v10h10' fill='none' stroke='C' stroke-width='3'/>"
           "<path d='M26 32h16M26 39h16M26 46h10' stroke='C' stroke-width='3' stroke-linecap='round'/>",
    "tag": "<path d='M12 14h22l18 18-20 20-20-20z' fill='#fff'/><circle cx='22' cy='24' r='4' fill='C'/>",
    "rocket": "<path d='M32 8c10 6 14 18 10 30H22C18 26 22 14 32 8z' fill='#fff'/><circle cx='32' cy='24' r='4' fill='C'/>"
              "<path d='M22 38l-8 8h10zM42 38l8 8H40z' fill='#fff' opacity='.85'/><path d='M28 42h8l-4 12z' fill='#fff' opacity='.7'/>",
}


def logo(p, size=40):
    inner = MARKS[p["mark"]].replace("'C'", "'" + p["color"] + "'")
    gid = "g-" + p["slug"]
    return ("<svg width='" + str(size) + "' height='" + str(size) + "' viewBox='0 0 64 64' aria-hidden='true'>"
            "<defs><linearGradient id='" + gid + "' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='" + p["color"]
            + "'/><stop offset='1' stop-color='" + p["color2"] + "'/></linearGradient></defs>"
            "<rect width='64' height='64' rx='16' fill='url(#" + gid + ")'/>" + inner + "</svg>")


def favicon(p):
    import urllib.parse
    return "data:image/svg+xml," + urllib.parse.quote(logo(p, 64))


CSS = """*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;font-family:'Inter',system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#0f172a;background:#fff;line-height:1.6}
a{color:inherit}.wrap{max-width:1040px;margin:0 auto;padding:0 20px}
nav{display:flex;align-items:center;justify-content:space-between;padding:18px 0}
.brand{display:flex;align-items:center;gap:10px;font-weight:800;font-size:20px;letter-spacing:-.02em;text-decoration:none}
.btn{display:inline-block;background:var(--c);color:#fff;text-decoration:none;font-weight:700;padding:14px 26px;border-radius:12px;
box-shadow:0 8px 24px -8px var(--c);transition:transform .15s}.btn:hover{transform:translateY(-2px)}
.btn.sm{padding:9px 16px;font-size:14px;box-shadow:none}
.hero{background:radial-gradient(1200px 500px at 80% -10%,var(--t),transparent),linear-gradient(180deg,var(--t2),#fff);padding:30px 0 70px}
.kicker{display:inline-block;color:var(--c2);background:#fff;border:1px solid var(--t);font-weight:600;font-size:13px;padding:6px 12px;border-radius:99px}
h1{font-size:clamp(32px,5vw,54px);line-height:1.08;letter-spacing:-.035em;margin:18px 0 16px;max-width:820px}
.sub{font-size:19px;color:#334155;max-width:720px;margin:0 0 28px}
.ar{direction:rtl;font-family:'IBM Plex Sans Arabic',sans-serif;font-size:18px;color:#334155;max-width:720px;margin:-10px 0 28px}
.pricebox{display:flex;align-items:center;gap:18px;flex-wrap:wrap}.price{font-size:26px;font-weight:800;color:var(--c2)}
.note{color:#64748b;font-size:14px;margin-top:10px}
section{padding:64px 0}h2{font-size:30px;letter-spacing:-.02em;margin:0 0 28px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:18px}
.card{border:1px solid #e2e8f0;border-radius:16px;padding:22px;background:#fff}
.card h3{margin:0 0 6px;font-size:17px}.card p{margin:0;color:#475569;font-size:15px}
.card .dot{width:10px;height:10px;border-radius:99px;background:var(--c);margin-bottom:14px}
.plans .card{padding:28px}.plans .amt{font-size:36px;font-weight:800;color:var(--c2);margin:4px 0 14px}
.plans ul{margin:0 0 22px;padding:0;list-style:none}.plans li{padding:6px 0 6px 26px;position:relative;color:#334155}
.plans li:before{content:'';position:absolute;left:0;top:13px;width:14px;height:8px;border-left:3px solid var(--c);border-bottom:3px solid var(--c);transform:rotate(-45deg)}
.steps{counter-reset:s;display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:18px}
.step{background:var(--t2);border-radius:16px;padding:22px}.step:before{counter-increment:s;content:counter(s);display:inline-grid;place-items:center;
width:34px;height:34px;border-radius:10px;background:var(--c);color:#fff;font-weight:800;margin-bottom:10px}
.trust{border-left:4px solid var(--c);background:var(--t2);padding:16px 20px;border-radius:8px;color:#334155;margin-top:26px}
.final{background:linear-gradient(135deg,var(--c),var(--c2));color:#fff;border-radius:24px;padding:48px 32px;text-align:center}
.final h2{color:#fff;margin-bottom:10px}.final p{opacity:.9;margin:0 0 24px}.final .btn{background:#fff;color:var(--c2)}
footer{padding:30px 0 50px;color:#94a3b8;font-size:13px;text-align:center}
@media(max-width:600px){section{padding:44px 0}.hero{padding-bottom:50px}}"""


def tint(hexc, a):
    h = hexc.lstrip("#")
    r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
    return "rgba(%d,%d,%d,%s)" % (r, g, b, a)


def page(p):
    url = SITE + "products/" + p["slug"] + "/"
    title = p["brand"] + ": " + p["title"]
    feats = "".join("<div class='card'><div class='dot'></div><h3>" + esc(h) + "</h3><p>" + esc(t) + "</p></div>"
                    for h, t in p["features"])
    plans = ""
    if p.get("plans"):
        plans = ("<section class='plans'><div class='wrap'><h2>Pick your plan</h2><div class='grid'>"
                 + "".join("<div class='card'><h3>" + esc(n) + "</h3><div class='amt'>" + esc(a) + "</div><ul>"
                           + "".join("<li>" + esc(i) + "</li>" for i in items) + "</ul><a class='btn' href='"
                           + esc(p["url"]) + "'>Choose " + esc(n) + "</a></div>" for n, a, items in p["plans"])
                 + "</div></div></section>")
    how = "".join("<div class='step'>" + esc(s) + "</div>" for s in p["how"])
    trust = ("<div class='trust'>" + esc(p["trust"]) + "</div>") if p.get("trust") else ""
    ar = ("<p class='ar' lang='ar'>" + esc(p["ar"]) + "</p>") if p.get("ar") else ""
    style = ":root{--c:%s;--c2:%s;--t:%s;--t2:%s}" % (p["color"], p["color2"], tint(p["color"], .18), tint(p["color"], .06))
    return ("<!doctype html><html lang='en'><head><meta charset='utf-8'>"
            "<meta name='viewport' content='width=device-width,initial-scale=1'>"
            "<title>" + esc(title) + "</title><meta name='description' content='" + esc(p["sub"]) + "'>"
            "<link rel='canonical' href='" + url + "'><meta property='og:type' content='product'>"
            "<meta property='og:title' content='" + esc(title) + "'><meta property='og:description' content='" + esc(p["sub"]) + "'>"
            "<meta property='og:url' content='" + url + "'><meta name='twitter:card' content='summary'>"
            "<meta name='theme-color' content='" + p["color"] + "'><link rel='icon' href=\"" + favicon(p) + "\">"
            "<link rel='preconnect' href='https://fonts.googleapis.com'><link rel='preconnect' href='https://fonts.gstatic.com' crossorigin>"
            "<link rel='stylesheet' href='https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800"
            "&family=IBM+Plex+Sans+Arabic:wght@400;600&display=swap'>"
            "<style>" + style + CSS + "</style></head><body>"
            "<div class='hero'><div class='wrap'><nav><a class='brand' href='./'>" + logo(p) + esc(p["brand"]) + "</a>"
            "<a class='btn sm' href='" + esc(p["url"]) + "'>" + esc(p["cta"]) + "</a></nav>"
            "<span class='kicker'>" + esc(p["kicker"]) + "</span><h1>" + esc(p["title"]) + "</h1>"
            "<p class='sub'>" + esc(p["sub"]) + "</p>" + ar +
            "<div class='pricebox'><a class='btn' href='" + esc(p["url"]) + "'>" + esc(p["cta"]) + "</a>"
            "<span class='price'>" + esc(p["price"]) + "</span></div><p class='note'>" + esc(p["price_note"]) + "</p>"
            "</div></div>"
            "<section><div class='wrap'><h2>What you get</h2><div class='grid'>" + feats + "</div></div></section>"
            + plans +
            "<section><div class='wrap'><h2>How it works</h2><div class='steps'>" + how + "</div>" + trust + "</div></section>"
            "<section><div class='wrap'><div class='final'><h2>" + esc(p["brand"]) + "</h2><p>" + esc(p["kicker"]) + ". "
            + esc(p["price"]) + ".</p><a class='btn' href='" + esc(p["url"]) + "'>" + esc(p["cta"]) + "</a></div></div></section>"
            "<footer>&copy; 2026 " + esc(p["brand"]) + ". All rights reserved.</footer></body></html>\n")


if __name__ == "__main__":
    for p in PRODUCTS:
        d = os.path.join(HERE, "docs", "products", p["slug"])
        os.makedirs(d, exist_ok=True)
        open(os.path.join(d, "index.html"), "w").write(page(p))
        print("wrote docs/products/" + p["slug"] + "/")
