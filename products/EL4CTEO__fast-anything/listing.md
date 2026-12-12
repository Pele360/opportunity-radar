# Gumroad listing (paste after you test the guide)

# Hot Path, Verified: An Unofficial Field Guide to fast-anything

**Price:** $19

**Summary:** A practical, unofficial setup-and-use guide for fast-anything. It covers how to profile a slow function, port it to Rust with your coding agent, check it against real calls, and gate it in CI.

---

## Description

fast-anything is a free, open-source tool by EL4CTEO. It profiles your app, records real calls to a hot function, has your coding agent (Claude Code, Codex, or any stdin-reading command) port just that function to Rust, and replays the recorded calls before anything is switched in.

This guide walks you through using it on your own code, based on the project README. Steps the README does not cover are clearly marked **VERIFY:** so you know to test them on your setup first.

### What you get

A Markdown/PDF field guide with:

- **Prerequisites and supported runtimes**, taken from the README. These include Python 3.10+, Node 22+, Ruby 3.3+, Java 22+, Go 1.22+, PHP 8.1+, .NET 8+ and more.
- **Install and setup:** npm or cargo, `doctor`, `languages`, and the optional Claude Code / Codex / MCP hookups.
- **A first-result walkthrough.** It covers both the one-command `go` path and the step-by-step `scan → port → verify → enable → bench → report` path, with notes on reading each stage.
- **A configuration reference:** `scan` flags, `--json` output, the kill switch, language-specific invocations, and the `check` CI gate with its fail and inconclusive conditions.
- **A common errors and fixes table:** symptoms, likely causes and what to do next.
- **5 ready-to-use recipes:**
  1. A prompt to triage scan results with your agent.
  2. A refactor prompt to make a hot spot portable.
  3. A prompt to fix a failed verify.
  4. A GitHub Actions CI gate sketch (marked VERIFY).
  5. A prompt for an honest PR write-up.
- **Bonus:** notes on a custom `--agent` wrapper (marked VERIFY).
- **Where it fits and where it does not.** Plain guidance on I/O-bound apps, Android, short JVM programs and tiny functions.

### Who it is for

Solo developers and small-team engineers who:

- have a slow, CPU-bound job in Python, Node/TypeScript, Ruby, PHP, Go, Java or .NET,
- already use Claude Code or Codex, and
- want one reversible, per-function speedup they can put in a PR without rewriting the app.

### What it is not

- **Not the tool.** fast-anything is free. Install it from https://github.com/EL4CTEO/fast-anything or https://fastanything.com. Do not use `fast-anything[.]com` (with a hyphen); the README says it is not affiliated with the project.
- **Not a promise of a speedup.** Results depend on your workload, core count and runtime. I/O-bound code will not get faster.
- **Not tested or verified by the author.** The guide is written from the README. Steps it does not cover are marked VERIFY: for you to check. The tool changes quickly, so check the README for updates.
- **Not support from the maintainers.**

### Unofficial guide notice

This is an independent guide by [CREATOR NAME]. It is not affiliated with or endorsed by the fast-anything project or EL4CTEO. fast-anything is licensed under MIT or Apache-2.0, at your option. This product is the author's own written guide and does not redistribute the tool. If fast-anything helps you, consider sponsoring the maintainer: https://github.com/sponsors/EL4CTEO

---

**Tags:** rust, performance, claude-code, developer-tools, profiling

**Refund policy:** If the guide isn't useful to you, email within 30 days of purchase for a full refund. No questions asked.