# A/B Test Significance & Sample Size Calculator

Find out whether an A/B test result is real. Give visitors and conversions for each variant and get the conversion
rates, lift, confidence interval, p-value, a clear winner (or "none yet"), the probability to beat control and a
sample-ratio-mismatch check, for one test or thousands at once. Or plan a test: get the visitors and days you need to
detect a given lift. As JSON, CSV or Excel, from the Apify API or as a tool for AI agents over MCP.

**Price:** pay per result. Suggested: **$1.50 per 1,000 results** (one result = one variant compared with its control,
or one sample-size plan). Rows that can't be computed are returned with an error and never charged. The price that
applies is the one shown on this Actor's Store page.

## What it does

- **Significance:** two-sided two-proportion z-test (the method most A/B tools and calculators use), p-value and
  z-score, at the confidence level you choose (default 95%).
- **Effect size:** absolute difference in percentage points, relative lift, and a confidence interval for both.
- **Several variants:** A/B/n tests with up to 20 variants; each is compared with the control, with an optional
  Bonferroni correction (on by default) so a 4-variant test doesn't hand you false winners.
- **Probability to beat control:** Bayesian estimate with uniform priors, for teams that report it that way.
- **Sample-ratio mismatch (SRM):** flags tests whose traffic split is off from the plan (chi-square, p < 0.001),
  the most common sign of a broken experiment. Works with unequal planned splits such as 90/10.
- **Sample size:** visitors per variant, total visitors and days needed for each lift you want to detect, at your
  confidence level and power.

Pure maths, no external services, no API keys. A run finishes in seconds.

## Who it's for

- **AI agents and analytics assistants.** Language models are unreliable at statistics; one tool call returns the
  correct p-value and interval, and the SRM and small-sample warnings an agent would otherwise miss.
- **Growth, CRO and product teams** checking experiments from any tool (Google Analytics, Optimizely, VWO,
  in-house) in one consistent way, or in bulk from a spreadsheet export.
- **Agencies** reporting many clients' tests on a schedule.

## Input: analyze results

Control first, then one or more variants:

```json
{
  "tests": [
    {
      "name": "Checkout button",
      "variants": [
        { "name": "Control", "visitors": 10000, "conversions": 520 },
        { "name": "Green button", "visitors": 10050, "conversions": 601 }
      ]
    }
  ],
  "confidenceLevel": 95
}
```

For one test you can pass just `"variants": [...]`. Add `"expectedSplit": [90, 10]` to a test whose traffic is not
split evenly.

## Input: plan a test

```json
{
  "mode": "sampleSize",
  "baselineRatePercent": 3.5,
  "minimumDetectableEffects": [5, 10, 20],
  "power": 80,
  "dailyVisitors": 4000
}
```

| Field | Default | What it does |
|---|---|---|
| `mode` | `analyze` | `analyze` (results you have) or `sampleSize` (plan a test). |
| `tests` | none | List of `{ "name", "variants": [{ "name", "visitors", "conversions" }], "expectedSplit" }`. |
| `variants` | none | Shortcut for a single test. |
| `confidenceLevel` | `95` | Confidence needed to call a result significant. |
| `correction` | `bonferroni` | `bonferroni` or `none`, for tests with more than one variant. |
| `baselineRatePercent` | none | Current conversion rate, for `sampleSize`. |
| `minimumDetectableEffects` | `[5, 10, 20]` | Relative lifts to plan for, in %. One row each. |
| `power` | `80` | Chance of detecting a real lift, for `sampleSize`. |
| `variantCount` | `2` | Variants incl. control, for `sampleSize`. |
| `dailyVisitors` | none | Daily traffic into the test, to estimate days. |
| `maxResults` | `1000` | Most result rows. |

## Output

One row per variant compared with its control (first example above):

```json
{
  "rowType": "comparison",
  "status": "ok",
  "testName": "Checkout button",
  "controlName": "Control",
  "variantName": "Green button",
  "controlRatePercent": 5.2,
  "variantRatePercent": 5.9801,
  "absoluteDifferencePp": 0.7801,
  "relativeLiftPercent": 15.0019,
  "differenceCiLowPp": 0.1443,
  "differenceCiHighPp": 1.4159,
  "relativeLiftCiLowPercent": 2.7744,
  "relativeLiftCiHighPercent": 27.2294,
  "zScore": 2.4039,
  "pValue": 0.016219,
  "significanceLevel": 0.05,
  "significant": true,
  "winner": "variant",
  "probabilityToBeatControlPercent": 99.19,
  "srmPValue": 0.724004,
  "srmWarning": false,
  "note": null
}
```

A sample-size row (second example, +10% lift):

```json
{
  "rowType": "sampleSize",
  "status": "ok",
  "testName": "+10% relative",
  "baselineRatePercent": 3.5,
  "minimumDetectableEffectPercent": 10,
  "targetRatePercent": 3.85,
  "powerPercent": 80.0,
  "variantCount": 2,
  "visitorsPerVariant": 45362,
  "totalVisitors": 90724,
  "daysNeeded": 23
}
```

Every row has the same fields (unused ones are `null`), so results line up in a table or spreadsheet. Rows that
can't be computed come back as `"status": "error"` with the reason in `error`, and are not charged.

## Use it from AI agents (MCP)

This Actor works as a tool in any MCP client (Claude, Cursor, VS Code and others) through Apify's hosted MCP server.
Add this server URL to your client and sign in with your Apify account when asked:

```
https://mcp.apify.com/?tools=pele360/ab-test-significance-calculator
```

Claude Code:

```bash
claude mcp add --transport http apify "https://mcp.apify.com/?tools=pele360/ab-test-significance-calculator"
```

Then ask, for example: "Our new pricing page got 412 sign-ups from 9,870 visitors; the old one got 371 from 9,910.
Is that significant, and is the traffic split OK?"

## Automate it

```bash
curl -s -X POST "https://api.apify.com/v2/acts/pele360~ab-test-significance-calculator/run-sync-get-dataset-items" \
  -H "Authorization: Bearer $APIFY_TOKEN" -H "Content-Type: application/json" \
  -d '{"variants":[{"visitors":1000,"conversions":100},{"visitors":1000,"conversions":130}]}'
```

## Notes

- Results are for conversion-style metrics (did a visitor convert or not). Revenue per visitor and other continuous
  metrics need a different test.
- The z-test is a normal approximation. With fewer than 5 conversions (or non-conversions) in a group, the row says
  the result is rough.
- Checking results again and again and stopping as soon as p < 0.05 inflates false winners. Plan the sample size
  first, then analyze once it is reached.
- The sample size uses the standard formula for two proportions (two-sided). Other calculators that use a different
  variant of the formula may differ by a few percent.

Open source: [github.com/Pele360/opportunity-radar](https://github.com/Pele360/opportunity-radar/tree/main/ab-test-actor).
