# Chrome Web Store listing (owner uploads)

**Name:** LLM Cost Calculator: Claude, GPT, Gemini
**Category:** Developer Tools
**Short description:** Estimate AI API costs per request, day, month and year, and compare Claude, GPT and Gemini for your workload.

**Detailed description:**
Know what your AI feature will cost before you ship it. Enter input tokens, output tokens and
requests per day to get cost per request, per day, per month and per year, plus a side-by-side
comparison of popular Claude, GPT and Gemini models, cheapest first. Every price is editable, the
extension works offline, collects no data and needs no permissions.

**Privacy:** No data collected. No permissions requested.

## Owner upload steps (~10 min, once)
1. Register a Chrome Web Store developer account (one-time registration fee) at
   https://chrome.google.com/webstore/devconsole
2. Upload `docs/llm-cost-calculator/llm-cost-calculator-extension.zip` from this repo.
3. Paste the listing text above, add the 128px icon and one screenshot of the popup, submit for review.

Keep prices current: when `docs/llm-cost-calculator/calc.js` changes, copy it here and bump
`version` in manifest.json before re-uploading.
