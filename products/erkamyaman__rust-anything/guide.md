# Rust Anything, Hands-On: An Unofficial Field Guide to Porting One Hot Path to Rust and Proving It Still Behaves

> DRAFT for review. Suggested price $19. Buyer: Solo developers and small teams with a slow function, CLI or service in TypeScript/JavaScript, Python, Go, Ruby, Java, C, C# or PHP. They want to try a verified, piece-by-piece Rust port with the open-source rust-anything tool, and they want a tested walkthrough, ready-made prompts and a list of pitfalls instead of piecing it together from the docs..
> Source project: https://github.com/erkamyaman/rust-anything

# Rust Anything, Hands-On (Unofficial Field Guide)

> **About this guide.** This is an independent guide written by [CREATOR NAME]. It is not affiliated with or endorsed by Erkam Yaman or the Rust Anything project.
>
> - Rust Anything (`erkamyaman/rust-anything`) is free and open source under the **MIT license**, © Erkam Yaman. You do not need this guide to use it. The official docs are at https://rustanything.ai/.
> - What you pay for here is the walkthrough, the checklists and the prompts. You are not paying for the tool.
> - Steps marked **VERIFY:** are not covered by the project README. Test them on your own version before relying on them.
> - There is no Rust Anything coin or token. The README says so explicitly. Ignore anyone selling one.

---

## 0. What the tool does (and what a pass means)

Your coding agent (or you) writes Rust. Rust Anything then does three things:

- records how the original code behaves;
- replays the same inputs against the Rust port;
- shows you where the two differ.

It runs locally, with no account and no telemetry.

What the two verdicts mean, per the README:

- **`diff`** compares the port with the recording under the selected rules.
- **`gate`** passing means the port cleared the configured checks for behavior, build quality and tests. Where supported, it also tries new inputs.
- **Neither is a proof.** Check the report for accepted differences, known failures and skipped inputs. Untested inputs can still behave differently.

Keep that last point in front of you the whole time. Your recording is only as good as the inputs you chose.

---

## 1. Install

You need Cargo. Run these one at a time, inside a project you trust (ideally a copy):

```sh
cargo install rust-anything
rust-anything doctor
rust-anything analyze .
```

- **`doctor`** checks your tools. If it reports only missing agent setup, you can still run `analyze` and try the example.
- **`analyze`** ranks what to port and flags risks. It does not use a model and does not change your code.

Other install channels (npm, Homebrew, Scoop, Debian, Nix) are documented in `docs/install.md` in the repo.

- **VERIFY:** the exact command for your package manager. Copy it from `docs/install.md`, not from memory.

To connect a coding agent:

```sh
rust-anything setup
```

- **VERIFY:** which agents `setup` supports on your version. See `docs/install.md#agents`. The README names `codex` as one `--agent` value.

---

## 2. Your first real result (about 15 minutes)

### 2a. Run the official toy example first

The README walks through a TypeScript `hasAt` function:

1. A wrong port uses `starts_with('@')`.
2. `diff` reports `1/2 cases match` and shows exactly which input failed (`"a@b"`).
3. You change one line to `contains('@')`.
4. You replay the same recording: `2/2 cases match`, then the gate runs 50 fresh and 50 perturbed inputs and passes.

The repo has a version you can run from scratch without an agent: `docs/examples/first-port.md`.

- **VERIFY:** follow that file step by step and note the exact commands. This guide does not reproduce them, because the README only shows the output.

Why do this first? You see a failing diff before your own code is on the line. That teaches you to read the output: expected vs got, the path inside the value, and the input line number in `inputs.jsonl`.

### 2b. The single-unit loop on your own code

The order, per the README:

```sh
rust-anything analyze .                 # pick a unit
rust-anything bridge . <unit>           # creates the Rust crate, bindings, stubs in src/port.rs
rust-anything record <crate>            # record the original (--inputs, --from-tests, --pin-clock)
# implement src/port.rs (yourself or with an agent)
# build the crate
rust-anything diff <crate>              # compare port vs recording
rust-anything gate <crate>              # behavior, build, tests, review decisions
rust-anything bench <crate>             # does the caller actually get faster?
rust-anything report <crate>            # REPORT.md + a card for a pull request
```

Flags and steps to check against your version:

- **VERIFY:** the exact `build` invocation. The README lists `build` in the loop but not in the command table. See `docs/how-it-works.md#the-loop`.
- **VERIFY:** the expected format of the file passed to `--inputs`. The example shows an `inputs.jsonl`, but the README does not specify its schema.
- **Clocks and dates:** if your function reads the clock, use `--pin-clock`. The README lists it as a `record` flag.
- **Existing tests:** where supported, `record --from-tests` records from them.
  - **VERIFY:** whether your language supports it.

### 2c. The workload-first shortcut

If you already have a benchmark script:

```sh
rust-anything go -- node bench.mjs
```

This profiles that workload and prepares a porting task.

```sh
rust-anything go --agent codex -- node bench.mjs
```

This runs the full workflow (agent, verification, benchmarking). It can switch callers to Rust on supported projects.

- **Do it on a branch.**
- Switching back is `rust-anything disable <crate>`.

---

## 3. Configuration and controls you will actually touch

| Need | What to use (from README) |
| --- | --- |
| Run the original without network, repo read-only, CPU-limited | `record --sandbox` / `app record --sandbox` (sandbox-exec on macOS, bubblewrap on Linux; `doctor` checks for it) |
| Teach every later port a behavior you corrected | `rust-anything rules <repo> --add "<rule>"` |
| Switch callers to Rust or back | `rust-anything enable <crate>` / `rust-anything disable <crate>` |
| See every switch, wire, lift and gate result | `rust-anything log <repo>` (reads `rust/audit.jsonl`) |
| See all units, crates, cases and last diff | `rust-anything map <repo>` |
| Inspect your recording quality | `rust-anything cases <crate> --stats`, `--minimize` |
| Explore states of a class | `rust-anything explore <crate> --dot` |
| Find inputs the recording missed | `rust-anything fuzz <crate>` |
| Make sure the checker itself refuses wrong ports | `rust-anything selftest` |
| Agent integration | `rust-anything mcp` (local MCP server); agent reference at https://rustanything.ai/llms.txt |

Things the README does not cover:

- **VERIFY:** where rules are stored on disk, and whether you should commit them. Check `docs/how-it-works.md#port-rules`.
- **VERIFY:** how comparison modes other than `exact` are selected. The README output shows `comparison: exact` but does not list the alternatives.

**Privacy note from the README:** the CLI, MCP server and bundled skill send none of your code anywhere. The only network traffic is what you or your agent run: Cargo, your original's package managers, and the RustSec database when `gate` runs `cargo deny` / `cargo audit`. Your agent's model provider is a separate question. Choose it deliberately.

---

## 4. Common errors and fixes

**1. `doctor` complains about agent setup.**
- If that is the only complaint, you can still run `analyze` and the example (README).
- Run `rust-anything setup` later, when you want an agent.

**2. `diff` shows `n/m cases match` with an `expected … got …` line.**
- Read the path line (e.g. `at return $ (value)`) and the input reference (e.g. `inputs.jsonl:1`).
- Fix `src/port.rs`, then replay the **same recording**.
- Do not re-record to make a diff go away. That only moves the target.

**3. Everything passes but you don't trust it.**
- The README warns that two cases can cover every line and still miss the bug.
- Add inputs that distinguish plausible wrong ports: empty strings, boundaries, unicode, error paths.
- Run `fuzz <crate>` and check `cases <crate> --stats`.
- Read the gate report's accepted differences, known failures and skipped inputs.

**4. `gate` fails after upgrading Rust Anything, mentioning `known-diffs.jsonl`.**
- Per the README: if the last gate stored only the number of `known-diffs.jsonl` entries, review those entries once.
- If you still accept them, rerun `gate` with the `--accept-known-diffs N` it prints.
- Replacing a reviewed exception requires a new review, even if the count stays the same.

**5. The Rust port is slower.**
- This is real. In the README's own results, a Maskito phone pattern ran at 0.52× and `parseDate` at 0.72×.
- Use `bench` to measure the cost of crossing the language boundary.
- For small functions, batching calls can matter more than per-call speed.
- If batching doesn't help, don't ship the port.

**6. Bench numbers look noisy.**
- `bench` names the load average and Node version and warns when either is off.
- Close other workloads and rerun.
- **VERIFY:** what thresholds trigger the warning.

**7. Recording caused side effects (emails sent, DB rows written).**
- Recording runs the original's real code. Work on a copy, and point servers at a test database (README).
- Use `--sandbox`.
- Caveats: there is no memory limit on macOS, and the README says the Linux sandbox path "has not been run yet".
- **VERIFY:** sandbox behavior on your Linux distro before trusting it.

**8. An agent's output is too big to read.**
- Use `rust-anything result <id>`. It reads part of a large result by JSON pointer, `--match` and pages; `--detail summary` or `auto` keeps it.

**9. Whole-app replay still shows fallbacks.**
- The front door may be forwarding requests to the original. Those can still match the recording.
- Only "Rust only" counts mean Rust handled them.
- Run `rust-anything obligations . --check` to see what still blocks `app lift`.

**10. Kotlin, PowerShell or Swift behaves oddly.**
- These are "Tested" (fixtures only), not "Verified" on real third-party code.
- The Kotlin Android run had 12 of 291 cases not investigated.
- Expect rough edges and file issues.

---

## 5. Five ready-to-use recipes

The prompts are for your own coding agent. Adjust names in angle brackets. None of them requires a specific model.

### Recipe 1: Triage before you port anything

```sh
rust-anything analyze .
rust-anything profile . -- <your real workload command>
```

Prompt:

> Here is the output of `rust-anything analyze` and `rust-anything profile`. List the top 3 candidate units. For each, give: (a) why it is hot under this workload, (b) the risks analyze flagged, (c) whether calls are small and frequent (batching needed) or large and few, and (d) what side effects it has (I/O, clock, randomness, globals). Recommend one unit to port first, the smallest one with clear inputs and outputs. Do not write code yet.

### Recipe 2: Build an input set that can catch a wrong port

Prompt:

> Here is the source of `<unit>`. Write inputs that would make each of these plausible wrong Rust ports fail: off-by-one on boundaries, `starts_with` vs `contains`-style mistakes, byte vs char length on non-ASCII text, integer overflow and float formatting, error/exception paths, and empty or null-like values. Output one JSON object per line for an inputs file. For each line add a one-line comment, kept separately, saying which wrong port it catches.

- **VERIFY:** the exact `--inputs` JSONL schema for your language before saving the file.
- Then run `rust-anything record <crate> --inputs <file>`.
- Then run `rust-anything cases <crate> --minimize` to drop inputs that add nothing new.

### Recipe 3: Port one unit, with guardrails

Prompt:

> Implement `src/port.rs` in `<crate>` so it matches the recorded behavior of the original `<unit>`. Rules:
> 1. Edit only `src/port.rs` unless I approve otherwise.
> 2. Never re-record, delete recorded cases or add known-diff exceptions to make checks pass.
> 3. After each change run the build, then `rust-anything diff <crate>`, and paste the first failing case with your hypothesis.
> 4. When diff passes, run `rust-anything gate <crate>` and summarize any accepted differences, known failures and skipped inputs.
> 5. Stop and ask me before proposing any exception.

When the agent fixes a behavior you had to point out, persist it:

```sh
rust-anything rules . --add "<the behavior, stated plainly>"
```

### Recipe 4: Is it actually faster for the caller?

```sh
rust-anything bench <crate>
```

Prompt:

> Here is the `rust-anything bench` output, including the bridge cost. Tell me: (a) the per-call speedup or slowdown, (b) whether boundary crossing dominates, (c) whether a batched API (one call over N items) would help, judging from how callers use `<unit>`, and (d) a go/no-go recommendation. Flag any warnings about load average or runtime version.

**Rule of thumb from the README's own data:** some units got faster and some got slower. Decide on your numbers, not on the headline numbers.

### Recipe 5: Move one route of a CLI or server

The whole-app commands from the README are `app record`, `app front-door`, `app replay`, `obligations --check` and `app lift`.

1. Record real interactions on a copy with a test DB: `rust-anything app record --sandbox`. Include the side effects you care about (webhooks, mail, DB changes).
   - **VERIFY:** the exact arguments; see `docs/whole-apps.md`.
2. Put the Rust front door in place for one route only, forwarding the rest: `app front-door`.
   - **VERIFY:** the arguments.
3. Test the kill switch before any traffic moves. See `docs/rollout.md`.
4. Track matches and fallbacks with `rust-anything app replay`.
5. Run `rust-anything obligations . --check` and have a human review any proposed waivers.
6. Only when replay shows zero fallbacks and each unit passes its gate, consider `app lift`.

Prompt for the review step:

> Here is the `app replay` and `obligations --check` output. List every remaining fallback and every proposed waiver. For each, say what behavior would change for a real user if we accepted it, and what evidence would let us remove it instead.

---

## 6. Where it fits

- A specific, measurable hot path (parsing, formatting, fuzzy search, validation) in one of the Verified languages: TS/JS, Python, Go, Ruby, Java, C, C#, PHP.
- Code whose behavior you can capture as inputs to outputs, errors and stdout. Golden files and integration tests help a lot.
- CLI startup-bound tools. The README attributes most of the Prettier CLI gain to avoiding Node startup.
- Teams that want an audit trail. `log`, `report` and gate results go into PRs.
- Incremental migrations where you can roll back one slice at a time.

## 7. Where it does not fit (or needs extra care)

- **Code that isn't slow, or whose callers make tiny, frequent calls you can't batch.** The boundary cost can wipe out the gain.
- **Behavior that depends on undefined behavior.** The ffmpeg run skipped 467 calls for that reason.
- **Heavy side effects you can't isolate** in a sandbox or test environment.
- **Kotlin, PowerShell and Swift** if you need proven results. These are fixtures-only so far.
- **Teams expecting "gate passed" to mean "identical forever."** Untested inputs can still behave differently. Keep shadowing and a rollback.
- **Anyone wanting a no-review, fully automatic rewrite.** The README's own checklist says a person should review generated code, unexplained differences and exceptions.

## 8. A note on the Shopify story

The README cites Shopify's Ruby-to-Rust Storefront Renderer rewrite as the same approach. It also states plainly that **Shopify did not use Rust Anything**. Don't repeat it as a customer story.

- **VERIFY:** the article link and date yourself before citing it. The README lists it as December 2026.

## 9. If you help others with ports

If you use this workflow for client work, a few things stay the same:

- Measure with `bench` on their workload.
- Show the gate report, including skipped inputs and accepted differences.
- Promise only what the evidence shows.
- The author of Rust Anything also offers migration consulting (hello@rustanything.ai). Your service is yours, not the project's.

---

*Rust Anything is © Erkam Yaman, MIT licensed. This guide is © [CREATOR NAME]. Command names and quoted results come from the project README as of [DATE]. Re-check them against the current release.*