# XIRR, IRR & NPV Calculator: Investment Returns from Cash Flows

Work out the annual return of any investment from its cash flows: **XIRR** for dated cash flows, **IRR** for one
amount per period, plus **NPV**, **money multiple (MOIC)** and **payback**. One investment or thousands per run, with
the same results as Excel's `XIRR`, `XNPV` and `IRR`. As JSON, CSV or Excel, from the Apify API or as a tool for AI
agents over MCP.

**Price:** pay per result. Suggested: **$2 per 1,000 results** (one result = one investment analyzed). Investments
that can't be read are returned with an error and never charged. The price that applies is the one shown on this
Actor's Store page.

## What it does

- **XIRR** for irregular, dated cash flows (365-day year, like Excel and Google Sheets).
- **IRR** for a plain list of amounts, one per period (yearly, quarterly, monthly...), with the annual equivalent.
- **NPV / XNPV** at a discount rate you choose (default 10% a year).
- **MOIC** (total returned / total invested), total invested, total returned and net cash.
- **Payback:** when the running total first gets back to zero, as a date and in years.
- **Multiple-IRR warning:** when cash flows change sign more than once, more than one IRR can be true. The Actor
  says so, finds the candidates and shows the one nearest 10% (Excel's default guess), instead of silently picking one.
- **Bulk:** up to 10,000 investments per run, from JSON or pasted CSV (`name,date,amount`).

Pure maths, no external services, no API keys. A run finishes in seconds.

## Who it's for

- **AI agents and chat assistants.** Language models can't reliably solve for IRR, which needs an iterative root
  search. One tool call returns the exact figure.
- **Investors, fund managers and analysts** comparing deals, funds, rental properties or portfolio positions.
- **Finance and real estate teams** that need returns for many projects at once, on a schedule, outside a spreadsheet.
- **Developers** who want an XIRR endpoint without writing and testing a solver.

## Input

Money paid in is negative, money received is positive.

```json
{
  "investments": [
    {
      "name": "Rental flat",
      "cashflows": [
        { "date": "2021-03-01", "amount": -250000 },
        { "date": "2022-03-01", "amount": 14000 },
        { "date": "2023-03-01", "amount": 14500 },
        { "date": "2024-03-01", "amount": 15000 },
        { "date": "2025-09-15", "amount": 290000 }
      ]
    },
    { "name": "Machine upgrade (yearly)", "cashflows": [-70000, 12000, 15000, 18000, 21000, 26000] }
  ],
  "discountRatePercent": 8
}
```

Or paste from a spreadsheet:

```json
{ "cashflowsCsv": "name,date,amount\nFund A,2021-01-01,-1000\nFund A,2022-01-01,1100" }
```

| Field | Default | What it does |
|---|---|---|
| `investments` | none | List of `{ "name", "cashflows" }`. Cash flows are `{ "date": "YYYY-MM-DD", "amount": n }` (XIRR) or plain numbers, one per period (IRR). Optional per investment: `discountRatePercent`, `periodsPerYear`. |
| `cashflowsCsv` | none | Lines of `name,date,amount` or `date,amount`. A header line is fine. Accounting negatives like `"(1,000)"` work. |
| `discountRatePercent` | `10` | Annual rate for NPV. Set it to `null` on one investment to skip NPV there. |
| `periodsPerYear` | `1` | Spacing of plain lists: 1, 2, 4, 12, 52 or 365. |
| `maxResults` | `1000` | Most investments to analyze. |

## Output

One row per investment (the first example above, with `discountRatePercent: 8`):

```json
{
  "index": 1,
  "name": "Rental flat",
  "status": "ok",
  "error": null,
  "dated": true,
  "cashflowCount": 5,
  "firstDate": "2021-03-01",
  "lastDate": "2025-09-15",
  "periodsPerYear": null,
  "years": 4.5452,
  "totalInvested": 250000.0,
  "totalReturned": 333500.0,
  "netCashflow": 83500.0,
  "moic": 1.334,
  "xirrPercent": 7.1252,
  "irrPerPeriodPercent": null,
  "irrAnnualPercent": 7.1252,
  "discountRatePercent": 8,
  "npv": -8300.99,
  "paybackDate": "2025-09-15",
  "paybackYears": 4.5452,
  "signChanges": 1,
  "multipleIrrPossible": false,
  "note": null
}
```

An investment that can't be read comes back as `"status": "error"` with the reason in `error`, and is not charged.

## Use it from AI agents (MCP)

This Actor works as a tool in any MCP client (Claude, Cursor, VS Code and others) through Apify's hosted MCP server.
Add this server URL to your client and sign in with your Apify account when asked:

```
https://mcp.apify.com/?tools=pele360/xirr-irr-npv-calculator
```

Claude Code:

```bash
claude mcp add --transport http apify "https://mcp.apify.com/?tools=pele360/xirr-irr-npv-calculator"
```

Then ask, for example: "I put in $50,000 on 15 March 2022, added $20,000 on 1 June 2023 and sold for $98,000 on
30 November 2025. What was my annual return?" The agent fills in the cash flows and gets the XIRR back.

## Automate it

```bash
curl -s -X POST "https://api.apify.com/v2/acts/pele360~xirr-irr-npv-calculator/run-sync-get-dataset-items" \
  -H "Authorization: Bearer $APIFY_TOKEN" -H "Content-Type: application/json" \
  -d '{"investments":[{"name":"Deal","cashflows":[-1000,300,400,500]}]}'
```

## Notes

- XIRR counts days between dates and divides by 365, as Excel does. IRR on an undated list puts the first amount at
  time 0. Excel's `NPV()` discounts the first amount too; to match it, divide this Actor's NPV by (1 + rate).
- Rates are searched from -99.99% to +1,000,000%. If no rate in that range zeroes the NPV, the row says so.
- Results are rounded to 4 decimals (percentages and multiples) and 2 decimals (money).
- Results are maths on the numbers you give, not investment advice.

Open source: [github.com/Pele360/opportunity-radar](https://github.com/Pele360/opportunity-radar/tree/main/xirr-calculator-actor).
