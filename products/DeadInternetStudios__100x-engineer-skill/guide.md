# 100x Engineer Skill, Field Guide: Your First Verified Run Without Wasting Your Plan (unofficial)

> DRAFT for review. Suggested price $29. Buyer: Solo developers and small-team leads already using Claude Code, Cursor, Codex, Pi, OpenCode or Grok. They want to try the open-source 100x skill on a real feature without misreading the install docs, picking the wrong mode or burning a usage plan on a job that is too small..
> Source project: https://github.com/DeadInternetStudios/100x-engineer-skill

# 100x Engineer Skill: Field Guide (unofficial)

> **What this is:** my own setup-and-use notes for the open-source project **DeadInternetStudios/100x-engineer-skill** (https://github.com/DeadInternetStudios/100x-engineer-skill).
> - The project is MIT-licensed, free and built by one person. It credits pstack by Lauren Tan (MIT).
> - This guide is not affiliated with or endorsed by the project. You are paying for my notes, recipes and testing, not for 100x.
> - The project README calls its status **beta** and its release **0.1.8**. Things will change, so check the official docs before you trust any command here.
>
> **How to read this guide:** steps marked **VERIFY:** are not stated in the README. Test them on your machine before relying on them.

---

## 0. What 100x is, in one paragraph

100x is a set of `SKILL.md` skills, called modes, plus a `100x` command-line tool. You give your coding agent one job. 100x then works through these steps:

1. It writes a detailed prompt with goal, rules, the riskiest part and how each ask is checked.
2. It builds the riskiest part first.
3. It builds and polishes the rest.
4. It tests the one thing that must not break, after first showing that the test can catch a mistake.
5. A second model reviews the work in rounds.
6. `100x finish` writes a report from saved evidence and refuses claims that have no evidence.

By default it also writes down properties for small blocks of code and checks them. A row for each property goes in `verify/ledger.tsv`.

**What 'verified' means here.** The README is careful about this word, so be careful too:
- **Exhaustive** means every state of the model was visited. The property holds for that model and its bounds.
- **Bounded** means the search hit a limit. It is not a proof.
- **Sampled** means chosen or random cases. It is good at finding bugs and says nothing about the rest.

Layout and copy get a recorded waiver instead of a proof. Do not tell your boss or client the whole app is formally proven.

---

## 1. Before you install: checklist

- [ ] An agent that loads `SKILL.md` skills. The README names Claude Code, Cursor, Codex, Pi, OpenCode and Grok, and says the installer knows 73 apps.
- [ ] Node.js 22 or newer. Check with `node --version`.
- [ ] A plan with headroom. The README says 'a normal run takes hours' and 'uses a good part of your plan'.
- [ ] Ideally, access to a second model for review. Without one, the run still finishes but is marked UNREVIEWED.
- [ ] A git repo for the project. The ledger lives at `verify/ledger.tsv` in your repo, and run state goes in `.100x/`, which the README says git ignores.

---

## 2. Install

The README deliberately contains **no install commands of its own**. The pinned-release commands download one version, check its SHA-256 and only then install. They live in the project's `docs/install.md`, under 'Install a pinned release', with versions for macOS, Linux and Windows.

### Step 1: Install the `100x` tool from the pinned release

1. Open `docs/install.md#install-a-pinned-release` in the repo.
2. Run the commands for your OS exactly as written. Do not copy them from blogs or from this guide, because a stale copy skips the checksum check.
3. The last command is `100x install`. It links the skills into `~/.agents/skills`, which the README says 23 apps read.

### Step 2: Link your agent's own folder if it has one

Look up your app in `docs/harnesses.md`.
- If it reads `~/.agents/skills`, you are done.
- If not, run `100x install --also <id>`.
- To link every app whose folder exists on this machine, run `100x install --also all`.
- For OpenCode, `100x install --also opencode` adds its own folder as well.

### Step 3 (optional): Get the skills through skills.sh instead

Install the tool via the pinned release first, then run:

```bash
npx skills add DeadInternetStudios/100x-engineer-skill --skill '*' -g
100x install
```

Update later with `npx skills update -g`. The `skills` tool copies the skills only; the `100x` tool still comes from the release.

### Step 4: Cloud or sandboxed agents

Run `100x install --project` to put a copy at `<dir>/.agents/skills`. If the app reads its own folder in a checkout, add `--project --project-apps <id>`.

### Step 5: Install from a clone (the maintainer's test path)

```bash
./scripts/install.sh --dry-run   # preview
./scripts/install.sh
```

Uninstall with `./scripts/install.sh --uninstall`. The README says the installer only creates symlinks, a few small files and their folders, and never overwrites a real file.

### Step 6: Check the install

- Run `100x doctor`.
- If screenshots will be needed and Playwright is missing, run `100x browsers`.
- **VERIFY:** what a healthy `100x doctor` output looks like on your OS. The README does not show it, so screenshot yours for reference.

---

## 3. Setup inside your agent

The call form depends on the app:

| App | Setup | Run a job |
|---|---|---|
| Claude Code, Cursor, Grok, Gemini CLI, GitHub Copilot | `/100x-setup` | `/100x ...` |
| Codex | `$100x-setup` | `$100x ...` |
| Pi | `/skill:100x-setup` | `/skill:100x ...` |
| OpenCode, Windsurf | **VERIFY:** the README only gives `@100x`; confirm the setup call form in `docs/harnesses.md` | `@100x ...` |

`/100x-setup` asks which plan you are on (Claude Pro, Max or Ultra, or OpenAI Go, Plus or Pro). It then picks which model builds and which one judges.

Per the README, setup does not change your model, effort level or sign-in. It only writes 100x's own settings.

---

## 4. Your first real result (low-risk path)

Do not start with an overnight run. Use this order:

1. **Pick a small but real feature** in a repo you can throw away or branch. It should have one clear 'must not break' behaviour.
2. **Start with a mockup**, for example `/100x-mockup Add a CSV export button to the invoices table`. The README says this takes about 15 minutes, skips review and labels the result UNREVIEWED.
3. **Read what it understood.** Each run starts by listing the number phrases it recognized, so you can spot a misread.
4. **Promote to a normal run** if the mockup's key moment looks right, for example `/100x Add a CSV export to the invoices table`.
5. **Read the report.**
   - The report is at `.100x/REPORT.html` in the project, and a gallery of finished runs is in `~/.100x`.
   - Look at the verdict (Ready to ship / Fine / Needs work), the 'Must not break' line and the review counts (flagged / fixed / rejected / deferred).
   - Check any red (problem found) or amber (check missing) blockers.
6. **Check the ledger.**
   - Run `100x verify status`. Rows go stale when the covered code changes.
   - Run `100x verify run` to re-check.
   - Use `100x verify mutate` to plant bugs and see how many the checks notice.

**VERIFY:** the exact command to 'sync' a stale ledger row after reviewing a change. The README says rows must be synced but does not name the command. See `docs/cli.md`.

---

## 5. Configuration that matters

- **Smaller plan:** `100x config preset lite --global` runs 1 polish pass and 2 review rounds instead of 3 and 5. The proof checks stay.
- **Turn verification off:** say `no verification` in the brief, or run `100x config set verify.enabled false`. The report will then say nothing was verified.
- **Number phrases.** These work with `/100x` and `/100x-overnight`:
  - `3 versions` builds several and finishes the best.
  - `for 10 hours`, `for 2 days` or `until 6am` uses all of that time, and the run will not finish early.
  - `5 rounds of judging` sets the number of review rounds.
  - `max 5 subagents` caps parallel subagents. The default is 1.
  - Words like 'fast' or 'quick' do nothing.
- **Modes are picked by name only.** `/100x an overnight oats app` builds an oats app; it does not switch to overnight mode.
- **Every config key** is listed in `docs/settings.md`. **VERIFY:** keys beyond `verify.enabled` and the `lite` preset before you use them.

---

## 6. Common errors and fixes

| Symptom | Likely cause | Fix |
|---|---|---|
| Install fails or the tool will not run | Node older than 22 | Upgrade Node, then rerun the release install. **VERIFY:** the exact error text |
| Agent does not see `/100x` | App reads its own skills folder | Look up its id in `docs/harnesses.md`, run `100x install --also <id>`, then `100x doctor` |
| `/100x` does nothing in Codex, Pi or OpenCode | Wrong call form | Codex uses `$100x`, Pi uses `/skill:100x`, OpenCode and Windsurf use `@100x` |
| Cloud or sandboxed agent cannot find the skills | No access to your home folder | `100x install --project` (plus `--project-apps <id>` if needed) |
| No screenshots | Playwright missing | `100x browsers` |
| Report says UNREVIEWED | No second model available, or you used mockup/solo mode | Rerun `/100x-setup` and set a judge model. On a single plan, a smaller model from the same company can judge |
| Run stopped mid-way | Usage limit | When the limit resets, type `/100x-continue` in the same folder. Progress is in `.100x/STATE.md` |
| `100x finish` refuses to write the report | An ask has no evidence, or a property is stale, broken or never failed | Read which ask or check it names. Rerun `100x verify run`; for stale rows, review the change and sync (**VERIFY:** sync command) |
| `100x verify cover` says `NO RULE` | The code being touched has no covering property | This is expected: it starts the procedure to write one. Let the run handle it, or add a waiver for layout/copy |
| Run 'misread' your options | You used words instead of number phrases | Check the phrase list printed at the start of the run |
| Burned your plan on a tiny change | 100x is overkill for one-liners | Ask your agent directly for small fixes |

---

## 7. Five ready-to-use recipes

Replace the bracketed parts with your own project details. Use your app's call form from section 3.

### Recipe 1: Feature with a hard test

Template:

```text
/100x Add [feature] to [page/module]. The one thing that must not break: [concrete rule, e.g. totals always equal the sum of line items to the cent]. Edge case the reviewer should press on: [e.g. empty cart, refunds, a currency with no decimals].
```

Why it works: the README's run writes a prompt with a 'hard test' and a risk. Naming them up front points the test and the reviewer at what you actually care about.

### Recipe 2: Cheap first look before committing usage

```text
/100x-mockup [one-sentence idea]
```

Then, only if the key moment works:

```text
/100x [same idea], 3 rounds of judging
```

### Recipe 3: Overnight exploration

```text
/100x-overnight 3 versions of [idea], until 7am, max 3 subagents
```

All of these number phrases appear in the README. Check the phrase list the run prints before you walk away.

### Recipe 4: Harden something you already built

Start with a review only:

```text
/100x-judge [what to review, e.g. the checkout flow in src/checkout]
```

If it needs work, run:

```text
/100x-grind [same scope]
```

Per the README, grind stops after three reviews in a row find nothing better, at 15 rounds, or when time runs out.

### Recipe 5: Turn a vague idea into a plan first

```text
/100x-adhd [loose idea]
```

This asks one question at a time and builds nothing until you say go. Then run `/100x` with the plan.

**Bonus, during any run:**
- `/100x-status` shows progress in six lines or fewer.
- `/100x-report` lists finished runs, best first.
- `/100x-wrapup` is for deadlines: it makes the main path work and hides the rest.

---

## 8. Where it fits, and where it does not

**Good fit:**
- A feature or small app that deserves a plan, a test and a review.
- Logic with exact rules you can state, such as money math, state machines or data transforms.
- Work you want to hand off and read a report about later.

**Poor fit:**
- One-line fixes or questions. The README itself says to ask your agent directly.
- Tight usage plans. Use `lite` or mockup mode, or expect a run to eat a lot of your quota.
- Pure layout and copy work. Verification waives it; you mainly get review and screenshots.
- Anything where you need a whole-system proof. Results are per model and bounds, and bounded or sampled results are not proofs.
- Production-critical use without your own review. The project is beta (0.1.8 per the README).

**Safety notes from the README:**
- It will not put your project online unless you say so.
- It does not switch your model or settings.
- It touches only the files listed in `docs/cli.md`.
- See the project's `SECURITY.md` for how to verify a release.

---

## 9. Credits and license

- 100x is © its authors under the MIT License. It builds on pstack by Lauren Tan (MIT); see the project's LICENSE, NOTICE.md and UPSTREAM.md.
- This guide is my original writing about using it.
- If 100x helps you, the maintainer asks for sponsors (numbers@deadinternet.com) and for bug reports via GitHub issues.