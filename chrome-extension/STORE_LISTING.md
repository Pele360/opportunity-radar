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
volume) and shortlists the cheapest model in the right size class with its monthly cost. Every price is editable, the
extension works offline, collects no data and needs no permissions.

**Privacy:** No data collected. No permissions requested.

## Owner upload steps (~10 min, once)
1. Register a Chrome Web Store developer account (one-time registration fee) at
   https://chrome.google.com/webstore/devconsole
2. Upload `docs/llm-cost-calculator/llm-cost-calculator-extension.zip` from this repo.
3. Paste the listing text above, add the 128px icon (`chrome-extension/icons/128.png`) and the three ready-made
   1280x800 screenshots in `chrome-extension/store-assets/` (1-cost-calculator, 2-token-counter, 3-model-picker),
   submit for review. Regenerate the screenshots after a popup or price change: see `tools/store-shots/shots.js`.

Keep prices current: prices live in `docs/prices.js` (shared with the web calculator and token counter).
After changing them, run `bash chrome-extension/build.sh --firefox` (copies prices.js and rebuilds both zips) and bump
`version` in manifest.json before re-uploading. Current version: 1.2.7 (price list adds Claude Opus 5.6, Sonnet 5.6 and Mythos 5.2, 19 models; 1.2.6 price list adds GPT-6.1 Terra, Gemini 4 Neon and Gemini 4 Hydrogen, 16 models; 1.2.5 price list carries announced price changes as data only, no visible change; 1.2.4 tables built with DOM calls instead of innerHTML, same output, so Firefox review passes; Firefox zip added. 1.2.3 Arabic-script token rate 2.5 chars/token; 1.2.2 13-model price list; 1.2.0 added the Model picker tab, 1.1.0 the Token counter tab).

## Edge Add-ons (no developer fee)
Same zip as Chrome: `docs/llm-cost-calculator/llm-cost-calculator-extension.zip`. Free Microsoft Partner Center
developer account (Individual), then upload the zip with the listing text and screenshots above.

## Firefox Add-ons (addons.mozilla.org, free)
1. Sign in at https://addons.mozilla.org/developers/ with a free Mozilla account.
2. Submit a new add-on, "On this site", upload `docs/llm-cost-calculator/llm-cost-calculator-firefox.zip`
   (built by `bash chrome-extension/build.sh --firefox`; add-on id `llm-cost-calculator@pele360.github.io`,
   Firefox 142+, declares no data collection). Source code upload is not needed: nothing is minified or bundled.
3. Category: Web Development (closest to Developer Tools). Paste the listing text above; same 3 screenshots.
`web-ext lint` on the unzipped Firefox build: 0 errors, 0 warnings, 0 notices (web-ext 8.10.0, 2026-12-14).
