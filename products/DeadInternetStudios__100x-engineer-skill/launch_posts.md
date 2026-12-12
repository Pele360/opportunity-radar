# Launch post drafts (review before posting)

# Launch post drafts

## X post

I wrote an unofficial field guide for the open-source 100x skill (DeadInternetStudios/100x-engineer-skill, MIT) for Claude Code / Cursor / Codex.

It covers:
- the pinned-release install
- the right call form per agent
- a mockup-first path so you don't burn your plan
- a fix table
- 5 recipes

The skill is free. The guide is $29. [link]

---

## Reddit post

> **Before posting:** read the subreddit's rules on self-promotion and paid products. Many subs ban paid links or require a ratio of non-promotional activity. If links are not allowed, post the free tips only and skip the link. Use the sub's promo flair if one exists.

**Title:** Notes from setting up the 100x skill (open source, MIT) for Claude Code / Cursor / Codex: what tripped me up

**Body:**

100x (github.com/DeadInternetStudios/100x-engineer-skill) is a free, MIT-licensed skill plus CLI. It plans a job, builds it, has a second model review it and writes a report from saved evidence. A few things worth knowing before you try it:

- **The README has no install commands on purpose.** Use `docs/install.md` ('Install a pinned release'), which checks a SHA-256 before installing. You need Node 22+.
- **Call forms differ by agent.** It is `/100x` in Claude Code and Cursor, `$100x` in Codex, `/skill:100x` in Pi and `@100x` in OpenCode.
- **Runs are expensive.** The README says a normal run takes hours and a good part of your plan. Start with `/100x-mockup` (about 15 minutes, unreviewed). On smaller plans, use `100x config preset lite --global`.
- **Mode is picked by name only.** Options are number phrases like `3 versions`, `until 6am` or `max 3 subagents`. Words like 'fast' do nothing.
- **If you hit a usage limit,** run `/100x-continue` in the same folder.
- **Read 'verified' carefully.** Exhaustive, bounded and sampled mean different things, and layout gets a waiver, not a proof.

I turned my notes into a longer guide: a fix table, 5 prompt recipes and a fits/doesn't-fit section. It is a paid unofficial guide ($29) and not affiliated with the project: [link, only if the sub allows]. The tips above are the useful core, though. Happy to answer setup questions here.

---

## GitHub Discussions reply

> **VERIFY:** that the repo has Discussions enabled. If not, only reply in issues when directly relevant, and never drop a sales link in issues.

**Example question:** 'Installed 100x but my agent doesn't see the skill.'

**Reply:**

A few things to check, in order:

1. **Is your app reading the shared folder?** Look up your app in `docs/harnesses.md`. If it reads `~/.agents/skills`, plain `100x install` is enough. If it has its own folder, run `100x install --also <id>`, or `100x install --also all` to link every app folder on the machine.
2. **Run `100x doctor`** to check the links.
3. **Is it a cloud or sandboxed agent?** Use `100x install --project`, and add `--project-apps <id>` if the app reads its own folder in the checkout.
4. **Are you using the right call form?** It is `$100x-setup` in Codex, `/skill:100x-setup` in Pi and `@100x` in OpenCode or Windsurf. In Claude Code and Cursor it is `/100x-setup`.
5. **Check your Node version.** You need Node 22 or newer.

If none of that works, posting your OS, agent app, `node --version` and the `100x doctor` output would help the maintainer narrow it down.

(Disclosure, only if the community norms allow it, and only at the end: I keep an unofficial setup guide with a longer fix table. It's in my profile, not affiliated with the project.)