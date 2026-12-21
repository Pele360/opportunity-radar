"""Tell IndexNow search engines (Bing, Yandex, Seznam, Naver...) which site pages changed.

Usage: python tools/indexnow.py <path-under-docs> [...]   e.g. docs/ai-chatbot-cost/index.html
Paths are mapped to public URLs; non-HTML files are ignored. The key file lives at docs/<KEY>.txt.
The key is public by design (IndexNow just checks it is served from this site).
"""
import json, sys, urllib.request

KEY = "5e650fd0da0884f13380fecead5e1f55"
SITE = "https://pele360.github.io/opportunity-radar/"


def url_for(path):
    if not path.startswith("docs/") or not path.endswith(".html"):
        return None
    rel = path[len("docs/"):]
    return SITE + (rel[:-len("index.html")] if rel.endswith("index.html") else rel)


def main(paths):
    urls = sorted({u for u in map(url_for, paths) if u and "/control/" not in u and "/samples/" not in u})  # both are noindex
    if not urls:
        print("IndexNow: nothing to submit"); return
    body = json.dumps({"host": "pele360.github.io", "key": KEY, "keyLocation": SITE + KEY + ".txt",
                       "urlList": urls}).encode()
    req = urllib.request.Request("https://api.indexnow.org/indexnow", data=body,
                                 headers={"Content-Type": "application/json; charset=utf-8"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            print("IndexNow", r.status, "for", len(urls), "URL(s):", *urls, sep="\n  ")
    except Exception as e:  # never fail the publish over this
        print("IndexNow submit failed:", e)


if __name__ == "__main__":
    main(sys.argv[1:])
