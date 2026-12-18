# Pele360 forecasting bot (Metaculus FutureEval)

An autonomous forecasting bot for Metaculus' **FutureEval bot tournaments** (USD 50,000 prize pool per
season in Fall 2026; seasons repeat). No money is staked: prizes are paid by Metaculus for forecast accuracy.

- Lists every open question in a tournament (`GET /api/posts/`), expands question groups.
- For each new question: one research brief, then N independent model runs (default 5).
- Binary → median probability, clipped to 1–99%. Multiple choice → averaged, every option ≥1%.
  Numeric/discrete → median percentiles → a valid CDF (201 points, or `inbound_outcome_count + 1`),
  log-scaled axes supported, open/closed bound rules and the minimum-step rule enforced and checked.
- Posts the forecast and a **private reasoning comment** (the tournament requires one per forecast).
- **Dry run by default**: nothing is posted without `--live`.
- Stdlib-only Python (no pip installs). 26 offline tests incl. a 400-case CDF fuzz.

```bash
python -m unittest discover -s tests -v          # offline tests
ANTHROPIC_API_KEY=... python -m bot.runner --tournament <slug> --runs 3   # dry run (still calls the model)
METACULUS_TOKEN=... ANTHROPIC_API_KEY=... python -m bot.runner --tournament <slug> --live
```

Not yet supported: `date` questions (skipped and logged). AskNews research can be added in `runner.py`
(`research = ...`) once the owner has an AskNews key; today the brief comes from the model itself.

Rules to respect (from the Fall 2026 announcement): no human in the loop, one prize-eligible bot per
person, reasoning comment with each forecast, share code or a description and allow inspection, answer
the end-of-season survey. Solo builders are eligible. See OWNER_STEPS in
`Pele360/ai-revenue-holding/opportunities/work/metaculus-futureeval/`.
