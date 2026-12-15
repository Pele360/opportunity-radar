# Store listing: Chrome Web Store, Edge Add-ons, Firefox Add-ons (owner uploads)

**Name:** LLM Cost Calculator: Claude, GPT, Gemini
**Category:** Developer Tools
**Short description:** Estimate AI API costs, count prompt tokens and pick a model. Compare Claude, GPT and Gemini.

**Detailed description:**
Know what your AI feature will cost before you ship it. Enter input tokens, output tokens and
requests per day to get cost per request, per day, per month and per year, plus a side-by-side
comparison of popular Claude, GPT and Gemini models, cheapest first. The Token counter tab estimates
the tokens in any pasted prompt or document (English and other scripts such as Arabic) and drops the
count straight into the calculator. The Model picker tab asks 4 questions (job, priority, provider,
volume) and shortlists the cheapest model in the right size class with its monthly cost. Every price is editable and
the extension works offline.

All of the above is free. LLM Cost Calculator Pro, a one-time upgrade, adds:
- Saved scenarios: name and keep each feature's workload and prices, reload them in one click.
- Monthly budget alert: see what share of your monthly budget a workload uses, the most requests per day it allows,
  which models fit, and a toolbar badge when your saved scenarios together go over budget.
- CSV export of the full model comparison for your workload, ready for a spreadsheet or a cost review.
- Your own models: add fine-tuned, self-hosted or negotiated prices and compare them with every listed model.
Pro is unlocked with the license key from your Gumroad receipt and keeps working offline.

**Permissions (1.3.0+) and why:**
- `storage`: keeps your Pro license status, saved scenarios, budget and your own models in this browser
  (chrome.storage.local). Nothing is synced or uploaded.
- Host permission `https://api.gumroad.com/*` only: used for one thing, checking a Pro license key with Gumroad's
  license API (POST /v2/licenses/verify) when you activate Pro, and again about once a week when you open the
  extension online. No other site is contacted. Chrome shows this at install as access to your data on
  api.gumroad.com; the extension never reads or changes any page you visit.

**Privacy:** No analytics, no tracking, no ads, nothing you type or paste leaves your browser. The only data that ever
leaves it is the Pro license key, and only if you enter one: it is sent only to Gumroad (api.gumroad.com) to check it.
Gumroad's answer (valid or not, and the purchase email) is kept in this browser only. Free users send nothing.

Chrome Web Store "Privacy practices" tab (owner fills in at upload):
- Single purpose: estimate and compare LLM API costs.
- Justify `storage` and the api.gumroad.com host permission with the two lines above.
- Data usage: tick "Authentication information" (the license key, sent to Gumroad to verify a purchase). Nothing else.
  Certify: not sold, not used for anything unrelated, not used for credit decisions.
- A privacy policy URL is required once any user data is handled: publish the Privacy paragraph above as a page
  (for example next to `docs/tablegrab/privacy.html`) and paste its URL.

## Before uploading 1.3.0: set up Pro (~15 min, once)
1. On Gumroad, create the product "LLM Cost Calculator Pro" (draft listing: `chrome-extension/PRO_LISTING.md`),
   and turn on "Generate a unique license key per sale" in its Content tab.
2. Copy the product ID from the License key block on that Content page into `GUMROAD_PRODUCT_ID` at the top of
   `chrome-extension/pro.js`, and the product page URL into `GUMROAD_PRODUCT_URL`. Until then the Pro tab's button
   opens the Gumroad store page and no key can be activated; every free feature works.
3. Buy it once yourself (or use a test purchase), load the unpacked extension, paste the key in the Pro tab and check
   it activates. Then refund/disable that key in Gumroad and confirm the next re-check turns Pro off (to force a
   re-check sooner, remove the license from the Pro tab and add it again).
4. Run `bash chrome-extension/build.sh --firefox` and upload the zips.

Tests for the Pro logic (CSV, budget maths, license decisions): `node --test chrome-extension/tests/*.test.js`.

## Owner upload steps (~10 min, once)
1. Register a Chrome Web Store developer account (one-time registration fee) at
   https://chrome.google.com/webstore/devconsole
2. Upload `docs/llm-cost-calculator/llm-cost-calculator-extension.zip` from this repo.
3. Paste the listing text above, add the 128px icon (`chrome-extension/icons/128.png`) and the three ready-made
   1280x800 screenshots in `chrome-extension/store-assets/` (1-cost-calculator, 2-token-counter, 3-model-picker),
   submit for review. Regenerate the screenshots after a popup or price change: see `tools/store-shots/shots.js`.

Keep prices current: prices live in `docs/prices.js` (shared with the web calculator and token counter).
After changing them, run `bash chrome-extension/build.sh --firefox` (copies prices.js and rebuilds both zips) and bump
`version` in manifest.json before re-uploading. Current version: 1.3.0 (Pro upgrade via Gumroad license: saved
scenarios, monthly budget alert, CSV export, your own models; new `storage` permission and api.gumroad.com host
permission; free features unchanged. Regenerate the store screenshots: the Cost calculator tab now has a Pro card and
there is a 4th tab, Pro). 1.2.6 (price list adds GPT-6.1 Terra, Gemini 4 Neon and Gemini 4 Hydrogen, 16 models; 1.2.5 price list carries announced price changes as data only, no visible change; 1.2.4 tables built with DOM calls instead of innerHTML, same output, so Firefox review passes; Firefox zip added. 1.2.3 Arabic-script token rate 2.5 chars/token; 1.2.2 13-model price list; 1.2.0 added the Model picker tab, 1.1.0 the Token counter tab).

## Edge Add-ons (no developer fee)
Same zip as Chrome: `docs/llm-cost-calculator/llm-cost-calculator-extension.zip`. Free Microsoft Partner Center
developer account (Individual), then upload the zip with the listing text and screenshots above.

## Firefox Add-ons (addons.mozilla.org, free)
1. Sign in at https://addons.mozilla.org/developers/ with a free Mozilla account.
2. Submit a new add-on, "On this site", upload `docs/llm-cost-calculator/llm-cost-calculator-firefox.zip`
   (built by `bash chrome-extension/build.sh --firefox`; add-on id `llm-cost-calculator@pele360.github.io`,
   Firefox 142+; from 1.3.0 it declares no required data collection and "authenticationInfo" as optional, which Firefox
   asks the user to allow the first time they activate a Pro key). Source code upload is not needed: nothing is
   minified or bundled.
3. Category: Web Development (closest to Developer Tools). Paste the listing text above; same 3 screenshots.
`web-ext lint` on the unzipped Firefox build: 0 errors, 0 warnings, 0 notices (web-ext 8.10.0, 2026-12-15, version
1.3.0 with GUMROAD_PRODUCT_ID still empty).
