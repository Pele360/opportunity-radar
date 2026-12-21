#!/usr/bin/env python3
"""Contact-free copies of the two live demos, for proposals on freelance marketplaces.

Freelancer.com's User Agreement (section 13) bans contact details, and other marketplaces have similar rules.
The /services/ demos carry an email address, shop buttons and the site menu, so linking them in a bid is a risk.
These copies keep the demo and drop everything that sells or links out. Scripts are loaded from the originals.

  python3 tools/samples/make_samples.py            # write docs/samples/*/index.html
  python3 tools/samples/make_samples.py --check    # fail if a copy is stale (CI)
"""
import re
import sys
from pathlib import Path

DOCS = Path(__file__).resolve().parents[2] / "docs"
PAGES = {"arabic-policy-assistant": "arabic-policy", "demo": "support-chat"}
BANNED = ("mailto:", "gumroad", "@gmail", "apify.com", "github.com", "$", "whatsapp", "<header", "<footer")


def cut(html, pattern, count, what):
    out, n = re.subn(pattern, "", html, flags=re.S)
    assert n == count, f"{what}: expected {count}, found {n}. The original page changed, update this script."
    return out


def build(src):
    h = (DOCS / "services" / src / "index.html").read_text(encoding="utf-8")
    h = cut(h, r"<header class='site-header'>.*?</header>\n?", 1, "header")
    h = cut(h, r"<footer class='site-footer'>.*?</footer>\n?", 1, "footer")
    h = cut(h, r"<section class='card'>\n<h2 style='margin-top:0'>Want this (?:(?!</section>).)*</section>\n+", 1, "sales card")
    h = cut(h, r"<section class='card ar'(?:(?!</section>).)*</section>\n+", 1, "Arabic sales card")
    h = cut(h, r"<link rel='canonical'[^>]*>", 1, "canonical")
    h = h.replace("<meta name='viewport'", "<meta name='robots' content='noindex'><meta name='viewport'", 1)
    h = re.sub(r"<a href='https://github\.com/[^']*'>(.*?)</a>", r"\1", h)
    h = re.sub(r'<script src="([\w.]+)"></script>', rf'<script src="../../services/{src}/\1"></script>', h)
    low = h.lower()
    for word in BANNED:
        assert word not in low, f"{src}: '{word}' is still on the contact-free copy"
    assert "<a " not in low, f"{src}: a link is still on the contact-free copy"
    return h


def main():
    stale = []
    for src, name in PAGES.items():
        out, html = DOCS / "samples" / name / "index.html", build(src)
        if "--check" in sys.argv:
            if not out.is_file() or out.read_text(encoding="utf-8") != html:
                stale.append(name)
        else:
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_text(html, encoding="utf-8")
    if stale:
        sys.exit(f"Stale: {', '.join(stale)}. Run python3 tools/samples/make_samples.py")
    print("samples OK:", ", ".join(PAGES.values()))


if __name__ == "__main__":
    main()
