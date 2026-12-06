# Tonight's money plan (realistic version)

Nobody makes $1M overnight. A $1M business is roughly 50,000 sales at $20,
or 1,000 clients at $1,000. The way there is to ship something small that
people pay for tonight, then repeat it every week. This repo already finds the
"what": fast-growing GitHub projects with no paid layer around them yet.

## Tonight (3-4 hours)
1. **Pick one** project: the "Tonight's best play" at the bottom of
   `opportunity_report.md`, or `heydamir/unslop` (a Claude skill with 26k+ stars
   and no official site).
2. **Get it working** on your machine and save 2-3 before/after screenshots.
3. **Package it** as a $19-$29 Gumroad product: your tested config, install
   steps, common errors and fixes, and 5 ready-to-use prompts or templates.
4. **Post it once, honestly**: a screenshot + what you learned + the link, on X,
   one relevant subreddit and the project's Discussions tab. Follow each
   community's self-promotion rules.
5. **Offer a service** in the same post: "I'll set this up for your team, $150."
   Services make money faster than products.

## This week
- Put a real email capture on the radar site (set `newsletter_url` in
  `config.json`, e.g. a free Beehiiv/Buttondown/Substack page). Email list =
  long-term asset.
- Make sure the Gumroad link in `config.json` (`premium_url`) sells something
  real: a weekly deep-dive on the top 3 picks.
- Set `sponsor_email` in `config.json`. Once you have a few hundred
  subscribers, tool makers will pay to be featured.

## Scaling toward big numbers
- Products that sell ($19 guides) -> recurring ($9/mo premium radar) -> services
  ($500+ setups) -> your own tool built in the biggest gap you keep seeing.
- Track: visitors, email signups, sales. Double down on whatever converts.

Avoid: anything promising guaranteed returns, crypto "signals", and posting the
same link in many places (that gets you banned).

## Automation (runs every 5 hours)
GitHub Actions rescans GitHub, rebuilds the site, and the launch agent
(`agents/launch_agent.py`) drafts a guide product + launch posts for up to 5
new top picks into `products/` (index: `products/README.md`).
- Turn it on: add an `ANTHROPIC_API_KEY` secret (repo Settings -> Secrets and
  variables -> Actions). Without it, drafting is skipped.
- Cost: only new repos get drafted, so it's roughly 0-5 API calls per run.
- You still test each guide, upload it to Gumroad, and post the drafts
  yourself. Auto-posting promo links gets accounts banned.
