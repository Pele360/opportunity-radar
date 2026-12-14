# Chrome Web Store listing (owner uploads)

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
After changing them, run `bash chrome-extension/build.sh` (copies prices.js and rebuilds the zip) and bump
`version` in manifest.json before re-uploading. Current version: 1.2.3 (Arabic-script token rate 2.5 chars/token; 1.2.2 13-model price list; 1.2.0 added the Model picker tab, 1.1.0 the Token counter tab).
