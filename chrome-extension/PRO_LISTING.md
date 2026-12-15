# Gumroad listing draft: LLM Cost Calculator Pro

Draft only: nothing here is published. Create the product on Gumroad yourself, then put its product ID and URL into
`GUMROAD_PRODUCT_ID` / `GUMROAD_PRODUCT_URL` at the top of `chrome-extension/pro.js` (see STORE_LISTING.md).

## Product settings
- **Name:** LLM Cost Calculator Pro
- **Type:** Digital product, one-time payment (not a membership: the extension treats an ended membership as invalid,
  and a one-time price matches "works offline, no account").
- **Price:** $12 (see "Price" below). Optionally "Pay what you want" with $12 as the minimum.
- **Content tab:** turn on "Generate a unique license key per sale". The product ID shown in that License key block is
  what goes into `GUMROAD_PRODUCT_ID`.
- **Receipt / content text:** "Your license key is above. Open the LLM Cost Calculator extension, go to the Pro tab,
  paste the key and press Activate. One key works on all your own browsers."
- **Summary line:** Saved scenarios, budget alerts, CSV export and your own models for the LLM Cost Calculator
  browser extension.
- **Cover / thumbnail:** reuse `chrome-extension/store-assets/1-cost-calculator.png` until a Pro screenshot exists
  (regenerate the store shots with the Pro card visible: `tools/store-shots/shots.js`).

## Description (paste into Gumroad)

**Know your AI bill before it arrives, for every feature you ship.**

LLM Cost Calculator is a free browser extension that turns tokens and request volume into a cost per request, day,
month and year, and compares Claude, GPT and Gemini models side by side. Pro adds the tools you need once you are
planning real spend:

- **Saved scenarios.** Name each feature ("Support bot", "Nightly summaries", "RAG search") with its tokens, volume,
  model and prices, and reload it in one click. No more re-typing numbers before every cost review.
- **Monthly budget alert.** Set a monthly budget and see, live, what share a workload uses, how many requests per day
  the budget allows, and which models still fit when you are over. Your saved scenarios are added up too, and the
  toolbar icon shows a badge when the total goes over.
- **CSV export.** Export the full comparison for your workload (every model, cost per request, day, month and year,
  % of budget) and drop it into a spreadsheet, a pull request or a finance review.
- **Your own models.** Add fine-tuned, self-hosted, reseller or negotiated enterprise prices and compare them with
  every listed model.

One-time purchase, no subscription, no account. Pro works offline: the extension checks your key with Gumroad when
you activate it and about once a week when you are online, and keeps working for up to 30 days offline.

**Privacy:** your prompts, workloads and scenarios never leave your browser. The only thing ever sent anywhere is
your license key, to Gumroad, to check it.

Works in Chrome and Edge (and Firefox once the Firefox build is listed). Requires LLM Cost Calculator 1.3.0 or later.
Prices in the extension are list prices checked against the providers' official pages; every price is editable.
Not affiliated with Anthropic, OpenAI or Google.

**Refunds:** (suggested policy, edit or remove before publishing) if Pro doesn't help you, ask within 30 days for a
full refund. (A refunded key stops working at the next
weekly check.)

## Price: $12 one-time (range considered: $9 to $19)

- **Who buys:** individual developers and small teams who already use the free calculator. For them this is a small
  utility, so the price has to be an easy "yes" without asking a manager. $12 stays well under the level where
  people stop to compare alternatives, and it is easy to expense.
- **Why not $9:** Gumroad takes a percentage plus payment processing on every sale (check the current fee page), which
  bites hardest on very low prices; $9 also signals "toy". The extra $3 costs little in conversion for a dev tool.
- **Why not $19:** your Solo Business Skill Pack, linked from the same popup, is $19. Pricing Pro below it keeps the
  two from competing and makes buying both easy. The four Pro features save time but don't unlock anything the
  user couldn't do in a spreadsheet, so $19 would be harder to justify.
- **Launch option:** a Gumroad offer code for $9 for the first weeks (announce it in the extension's store
  description or your site), then $12. Raise to $15 later if people buy without hesitation, or once more Pro
  features are added (batch token counting of several prompts is the natural next one).
- **One-time, not monthly:** the features run offline on data already in the extension and cost you nothing to
  serve, so a subscription would be hard to justify and would hurt conversion.

## Notes for the owner
- One key per purchase. Gumroad counts each activation ("uses"); the extension adds a use only on activation, not on
  weekly re-checks, so a key with a very high use count is probably being shared. You can disable a key on Gumroad;
  the extension then turns Pro off at its next check.
- The unlocked state lives in the user's browser storage, so a determined user could fake it. That is normal for a
  low-priced offline tool; it is not worth a server.
