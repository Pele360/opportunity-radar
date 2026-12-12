# Hot Path, Verified: An Unofficial Field Guide to fast-anything (Setup, First Port, CI Gate + 5 Recipes)

> DRAFT for review. Suggested price $19. Buyer: Solo developers and small-team engineers with a slow, CPU-bound Python, Node/TypeScript, Ruby, PHP, Go, Java or .NET job who already use Claude Code or Codex. They want one verified speedup they can ship in a PR without rewriting the app..
> Source project: https://github.com/EL4CTEO/fast-anything

# Hot Path, Verified
### An unofficial field guide to fast-anything

> **Read this first.** This is an independent guide written by [CREATOR NAME]. It is not affiliated with or endorsed by the fast-anything project. The tool itself is free and open source, by EL4CTEO, licensed under **MIT or Apache-2.0** at your option. Get it from https://github.com/EL4CTEO/fast-anything or the official site, https://fastanything.com. The README warns that `fast-anything[.]com` (with a hyphen) is **not affiliated** with the project, so do not download anything from it. If the tool saves you time, consider sponsoring the maintainer: https://github.com/sponsors/EL4CTEO.
>
> This guide covers how to use the tool well. Technical claims come from the project README. Any step marked **VERIFY:** is not covered by the README, so test it on your own setup before relying on it. The tool moves fast, so check the README for anything that has changed.

---

## 0. What fast-anything actually does (in one paragraph)

Most of an app's runtime sits in a few functions. fast-anything:

1. Profiles your app and ranks functions by time and portability.
2. Records real calls to the function you pick.
3. Has your coding agent port *only that function* to Rust, as a one-function crate with a `TASK.md`.
4. Replays the recorded calls against the port. Per the README, this means up to 500 real calls plus edge cases such as NaN, ±infinity, -0.0, empty, non-ASCII and bigger inputs. Every 5th call is held out from the agent.
5. Lets you switch the port in or out, one function at a time.

Two safety rules from the README:

- Nothing is enabled until all cases match.
- A port that is slower per call stays off.

---

## 1. Prerequisites

| You need | For |
|---|---|
| Your app's normal runtime | Scanning |
| Rust via [rustup](https://rustup.rs) | Porting |
| A coding agent: `claude`, `codex`, or any command that reads a prompt on stdin | `go` / porting |
| Node (for npm install) **or** cargo | Installing the CLI |

Supported runtimes (from the README):

| Language | Supported versions / how it's run |
|---|---|
| Python | 3.10+ |
| Node | 22+, `bun`, `deno run -A` |
| Ruby | 3.3+ |
| Java | 22+ |
| Kotlin/JVM | JDK 22+ |
| Go | 1.22+ |
| PHP | 8.1+ (FFI extension) |
| C / C++ | gcc / clang / icx / icpx |
| CUDA host code | nvcc |
| Swift | 6+ |
| .NET | 8+ |
| R | 4.0+ |
| PowerShell | 7+ / Windows PowerShell 5.1 |

## 2. Install

```sh
npm i -g @el4cteo/fast-anything
# or
cargo install fast-anything
```

Then confirm your setup:

```sh
fast-anything doctor      # checks your app runtime and Rust
fast-anything languages   # what it speaks, what's installed here, and the roadmap
```

If `doctor` reports that Rust is missing, install it via rustup before you try to port. Scanning still works without Rust.

### Hooking up your agent (optional, from the README)

- **Claude Code:** `/plugin marketplace add EL4CTEO/fast-anything`, then `/plugin install fast-anything@fast-anything`
- **Codex:** `codex plugin marketplace add EL4CTEO/fast-anything`
- **MCP server (any client):** `claude mcp add fast-anything -- fast-anything mcp`
- **Skill file:** `skills/fast-anything/SKILL.md` in the repo teaches any agent the loop.

---

## 3. Your first real result

### 3.1 Prepare a repeatable workload

The best first target is a script that:

- does CPU-heavy work, such as string matching, scoring, parsing or numeric loops,
- runs for a few seconds, and
- **exits on its own**.

The README's own examples are fuzzy dedupe jobs, which makes them a good model. If your app is a server, see the `--duration` flag in section 4.

> Tip: copy one of the repo's `examples/` and run the whole loop on it first. That way you know your toolchain works before you point the tool at your own code.

### 3.2 The one-command path

```sh
fast-anything go --agent claude -- python app.py
```

Replace `python app.py` with the command you normally use, for example `node app.ts`, `go run .`, `gradle run`, `dotnet run` or `pwsh app.ps1`.

### 3.3 The step-by-step path (recommended the first time)

Going step by step lets you see what each stage decides.

```sh
fast-anything scan -- python app.py   # rank functions by time + portability
fast-anything port <id>                # record real calls, create the Rust crate + TASK.md
fast-anything verify                   # build the port, replay every recorded call
fast-anything enable                   # switch the Rust in
fast-anything bench                    # whole app, original vs Rust, with an A/A noise control
fast-anything report                   # markdown + SVG card for your PR
fast-anything status                   # where things stand
```

Notes on reading each step:

- **Reading `scan`:** the table shows total time and self time for each function. A function whose own code (plus the helpers a port would cover) is under 2% of the run is marked **"time is in callees/I/O"**. Skip those. A port cannot speed up database, network or library calls.
- **VERIFY:** the exact format of `<id>` and where `port` writes the crate and `TASK.md`. The README does not specify either. Run `fast-anything status` or `port --json` and note the paths.
- **VERIFY:** whether `port` invokes your agent itself, or whether you hand it `TASK.md` manually when you are not using `go`. Test this on your setup.
- **To undo:** `fast-anything disable` switches a port back out. Setting `FAST_ANYTHING_DISABLE=1` runs the original at any time.

### 3.4 What "done" looks like

You are done when all three of these hold:

1. `verify` passes with all cases matching.
2. `bench` shows a gain outside the A/A noise band.
3. You have a `report` to paste into your PR.

Keep your expectations honest. The README's numbers range from 116× (Python fuzzy dedupe) down to 2.7× (C++). Java showed 3× whole-app, because JVM startup dominates even though the function itself got 11× faster. Ports are multithreaded and use `available_parallelism`, so your result depends on your core count and on your workload.

---

## 4. Configuration reference

### `scan` flags (from the README)

| Flag | Use it when |
|---|---|
| `--duration 30` | Your app is a server or GUI that doesn't exit |
| `--calibrate` | You want to measure the profiler's overhead |
| `--explain` | You want to check the setup without running the app |
| `--keep-failed` | **Python only.** Your run exits non-zero; this ranks it anyway, with a warning, instead of aborting |

### Machine-readable output

`--json` works on: `scan`, `port`, `verify`, `enable`, `disable`, `bench`, `check`, `import`, `report`, `status`, `doctor`, `languages`.

### Kill switch

`FAST_ANYTHING_DISABLE=1` runs the original code.

### Language-specific invocations (from the README)

```sh
fast-anything scan -- swift run -c release SwiftHost   # run from the SwiftPM package root
fast-anything scan -- xcodebuild -project SwiftHost.xcodeproj -scheme SwiftHost
fast-anything scan -- nvcc -O2 -std=c++17 -arch=sm_86 app.cu
fast-anything scan --android com.example.app --duration 10
```

- **Android:** ranking only, via simpleperf over adb. You need a debuggable or profileable build. Android code is not ported.
- **CUDA:** host functions only. `cuda-device` and `cuda-trace` are marked experimental.

### CI gate

```sh
fast-anything check --runs 5 --max-slowdown 3
```

This rebuilds and replays each enabled port, then benchmarks the app.

It **fails** on any of these:

- an outdated recorded source,
- a failed replay (which also switches that port back to the original),
- a stable output mismatch,
- a slowdown above both the A/A noise band and your percentage budget.

It returns **inconclusive** (exit success, unless another check fails) when:

- timing falls inside the noise band, or
- the original's output varies between runs.

---

## 5. Common errors and fixes

| Symptom | Likely cause | Fix |
|---|---|---|
| `doctor` flags Rust | Rust not installed | Install via rustup. Scanning still works without it. |
| Your top function says "time is in callees/I/O" | The time is spent in DB, network or library calls | Don't port it. Look further down the list, or fix the I/O itself (batching, caching). |
| `scan` says a function can't move | It isn't top-level, isn't deterministic, or takes non-plain data | Read the reason `scan` prints. See Recipe 2. |
| Scan never finishes on a server | The app doesn't exit | Add `--duration 30` and drive realistic traffic during the window. |
| Python run exits non-zero and scan aborts | Your script errors at the end | Fix the script, or use `--keep-failed` (Python only). |
| `verify` fails | The port differs on a recorded call or an edge case | The port stays off by design. Feed the failing case back to your agent (Recipe 3). Do not force-enable. |
| `verify` passes but the port stays off | The port is slower per call | Usually the function is too small, so crossing into Rust costs more than it saves. Port the outer loop instead. The README says the tool tries to port the outermost loop it can. |
| `bench` / `check` is "inconclusive" | The gain is within noise, or the original's output varies | Use a bigger or longer workload. Make the original deterministic, for example by seeding RNGs and sorting dict or set output. |
| Speedup much smaller than the README table | Fewer threads, a different workload, or startup-dominated runtime (JVM) | Expected. Report your own numbers, not the README's. |
| Downloaded a binary from fast-anything[.]com | Wrong, unaffiliated site | Delete it. Use npm, crates.io, GitHub or fastanything.com only. |
| Node / Java / Ruby version errors | Below minimum version | Node 22+, Java 22+, Ruby 3.3+, Python 3.10+, Go 1.22+, PHP 8.1+, .NET 8+. |

**VERIFY:** the exact error message text for each case. The README does not list error strings. Collect them as you test and add them to this table.

---

## 6. Five ready-to-use recipes

### Recipe 1: Triage a scan with your agent (prompt)

Run `fast-anything scan --json -- <your cmd> > scan.json`, then give your agent this prompt:

```text
Here is scan.json from fast-anything. For the top 10 functions:
1) Mark any whose time is mostly in callees/I/O. We will not port those.
2) For the rest, say whether the function is top-level, deterministic,
   and takes only plain data (numbers, strings, lists, maps, arrays).
3) Recommend ONE function to port first: high self time, already portable,
   and called from a loop we could move into it.
Do not modify code. Output a short table plus your recommendation.
```

### Recipe 2: Make a hot spot portable (refactor prompt)

The README says it ports top-level, deterministic functions that take plain data. When the hot code lives in a method or touches objects, ask your agent to extract it first:

```text
The hot path is <Class.method> in <file>. Without changing behavior:
- Extract the CPU-heavy loop into a new top-level function that takes only
  plain data (lists/dicts/strings/numbers) and returns plain data.
- Move object access, I/O, logging, randomness and time calls OUT of it.
- Make the whole loop live inside the new function, so it is called once,
  not once per item.
- Keep the old method as a thin wrapper that calls the new function.
Run the existing tests. Show me the diff only.
```

Then re-run `scan`. **VERIFY:** that the new function now shows as portable.

### Recipe 3: Fix a failed verify (prompt)

```text
fast-anything verify failed for the port described in TASK.md.
Here is the verify --json output: <paste>.
Rules:
- Match the ORIGINAL's behavior exactly, including NaN, ±infinity, -0.0,
  empty input, non-ASCII strings, and float formatting/rounding.
- Do not special-case specific inputs; some calls are held out.
- Do not change the function signature.
Explain the root cause in one sentence, then fix the Rust code.
```

Then run `fast-anything verify` again.

### Recipe 4: CI gate (GitHub Actions sketch)

**VERIFY** this whole file in your own repo. The README gives the `check` command, but not a CI install recipe.

```yaml
name: fast-anything-check
on: [pull_request]
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22 }
      - uses: dtolnay/rust-toolchain@stable
      # set up your app runtime here (python/go/java/...)
      - run: npm i -g @el4cteo/fast-anything
      - run: fast-anything doctor
      - run: fast-anything check --runs 5 --max-slowdown 3 --json > check.json
      - uses: actions/upload-artifact@v4
        with: { name: fast-anything-check, path: check.json }
```

**VERIFY:** whether `check` needs the recorded calls and port crates committed to the repo, and where they live. The README does not say.

### Recipe 5: An honest PR write-up (prompt)

```text
Using the output of `fast-anything report` and `fast-anything bench --json`,
write a PR description with:
- which function was ported and why (self time from scan)
- verification: number of replayed cases, edge cases, result
- whole-app timing: original, A/A control, enabled; machine + thread count
- how to roll back: `fast-anything disable` or FAST_ANYTHING_DISABLE=1
No adjectives like 'blazing'. If the result is inside the noise band, say so.
```

**Bonus: a custom agent wrapper.** `--agent` accepts any command that reads a prompt on stdin. You can point it at a script that prepends your team's coding rules before calling your agent:

```sh
fast-anything go --agent ./my-agent.sh -- python app.py
```

**VERIFY:** what the tool expects the command to do with the prompt, and what output it expects back. Test with a trivial port first.

---

## 7. Where it fits and where it does not

**Good fit:**

- CPU-bound, deterministic hot loops: string similarity, dedupe, scoring, parsing, numeric kernels.
- Plain-data inputs and outputs.
- Teams that want a reversible, per-function change with evidence attached, instead of a rewrite.

**Poor fit or not supported:**

- **I/O-bound apps.** If your time is in the DB, network or library calls, a port won't help. The README says this directly.
- **Non-deterministic or object-heavy code.** Functions that take objects or rely on state, randomness or time won't port until refactored (Recipe 2).
- **Android apps.** Ranking only; no porting.
- **Short JVM programs.** Startup can dominate, as in the README's Java result: 11× on the function, 3× whole-app.
- **Tiny functions called millions of times** from outside. The boundary cost can make the port slower, and the tool will keep it off.
- **Anywhere you can't run the app with a realistic, repeatable workload.** Verification depends on recorded real calls.

**Licensing note:** fast-anything is MIT OR Apache-2.0. This guide is the author's own work and does not redistribute the tool. Install it from the official sources.