# Chrome Web Store listing (owner uploads)

**Name:** LLM Cost Calculator: Claude, GPT, Gemini
**Category:** Developer Tools
**Short description:** Estimate AI API costs and count prompt tokens. Compare Claude, GPT and Gemini per request, day, month and year.

**Detailed description:**
Know what your AI feature will cost before you ship it. Enter input tokens, output tokens and
requests per day to get cost per request, per day, per month and per year, plus a side-by-side
comparison of popular Claude, GPT and Gemini models, cheapest first. The Token counter tab estimates
the tokens in any pasted prompt or document (English and other scripts such as Arabic) and drops the
count straight into the calculator. Every price is editable, the
extension works offline, collects no data and needs no permissions.

**Privacy:** No data collected. No permissions requested.

## Owner upload steps (~10 min, once)
1. Register a Chrome Web Store developer account (one-time registration fee) at
   https://chrome.google.com/webstore/devconsole
2. Upload `docs/llm-cost-calculator/llm-cost-calculator-extension.zip` from this repo.
3. Paste the listing text above, add the 128px icon and two screenshots (calculator tab, token counter tab), submit for review.

Keep prices current: prices live in `docs/prices.js` (shared with the web calculator and token counter).
After changing them, run `bash chrome-extension/build.sh` (copies prices.js and rebuilds the zip) and bump
`version` in manifest.json before re-uploading. Current version: 1.1.0 (adds the Token counter tab).
