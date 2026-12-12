# Launch post drafts (review before posting)

# Launch post drafts

## X post

I spent [N] days learning rust-anything, the MIT-licensed tool by @erkamyaman_ng that records how your original code behaves and checks a Rust port against it.

What I learned:
- a passing diff is only as good as your inputs
- some ports get slower; run `bench` before you ship
- `rust-anything analyze .` uses no model and changes nothing, so it's a good first step

I wrote it up as a $19 unofficial guide with 5 prompts/recipes and the errors I hit: [link]

The tool itself is free: github.com/erkamyaman/rust-anything

---

## Reddit post

> **Before posting:** read the target subreddit's rules on self-promotion and links to paid products. Many subs (r/rust included) restrict or ban them, or require a high ratio of non-promotional participation. If paid links aren't allowed, post only the free notes below and leave the guide out. Disclose that you're the guide's author either way.

**Title:** Notes from trying rust-anything (record original behavior, diff the Rust port): what a "pass" does and doesn't mean

I've been testing rust-anything (MIT, by Erkam Yaman). It records how a function or app in TS/JS/Python/Go/Ruby/etc. behaves, replays the same inputs against a Rust port, and shows the differences. It runs locally with no account or telemetry.

Some things that weren't obvious to me at first:

1. **Your inputs matter more than your coverage.** The README's own example: two cases cover every line of a tiny function, yet a wrong port (`starts_with` instead of `contains`) passes if you pick the wrong input. I now write inputs specifically to break plausible wrong ports.
2. **Read the gate report, not just "Gate passed."** It lists accepted differences, known failures and skipped inputs.
3. **Not everything gets faster.** The project's own results include a phone-mask pattern at 0.52× and `parseDate` at 0.72×. `bench` includes the bridge cost. For small functions, batching mattered more than raw speed.
4. **Recording runs the real code.** Use a copy, a test DB, and `--sandbox`. The README notes there's no memory limit on macOS and that the Linux sandbox path hasn't been run yet.
5. **For whole apps, watch fallbacks.** A Rust front door can forward a request to the original and still "match", so track the Rust-only count.

Safe first command: `rust-anything analyze .`. It ranks what to port and flags risks without a model or code changes.

Disclosure: I wrote an unofficial paid guide ($19) with prompts and an error/fix list: [link, only if the sub allows it]. Everything above is free and comes from the project README and my own testing. Happy to answer questions here.

---

## GitHub Discussions reply

> Answer the question fully. Do not link the paid guide unless the maintainer allows it or the person asks for more material.

**Example thread:** "Gate fails after upgrading, something about known-diffs. Did I break my port?"

Probably not. This looks like the upgrade change described in the README under *Upgrading an existing port*.

If your last `gate` run stored only the **number** of entries in `known-diffs.jsonl`, the new version wants you to review those entries once. Here's what to do:

1. Open `known-diffs.jsonl` for the crate and read each entry. Check that it's still a difference you actually accept.
2. If you still accept all of them, rerun `rust-anything gate <crate>` with the `--accept-known-diffs N` flag that the failing gate output prints.
3. If you *replace* an exception, it needs a fresh review even if the count stays the same. That's intentional.

While you're in there, two more checks:

- `rust-anything diff <crate>` confirms the port still matches the recording, separately from the exception bookkeeping.
- `rust-anything log <repo>` shows the history of gate results from `rust/audit.jsonl`, in case you want to see when it last passed.

If it still fails after accepting the reviewed count, could you paste the gate output (redact anything sensitive)? Please include your version and language too. That will help narrow it down.