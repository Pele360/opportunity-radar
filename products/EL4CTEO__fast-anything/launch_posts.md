# Launch post drafts (review before posting)

## X post

fast-anything (EL4CTEO, MIT/Apache-2.0) profiles your app, has your coding agent port only the hot function to Rust, and refuses to enable it unless replayed real calls match.

I wrote an unofficial field guide to it, covering setup, first port, a CI gate, common errors, and 5 prompts. $19.

The tool is free: github.com/EL4CTEO/fast-anything

Guide: [LINK]

---

## Reddit post

*(Before posting, read the subreddit's self-promotion rules. Many subs, such as r/Python and r/rust, limit or ban promo posts. If unsure, message the mods or skip the guide link and post only the notes.)*

**Title:** Notes from trying fast-anything: port only the hot function to Rust, verified by replaying real calls

I've been working through fast-anything (github.com/EL4CTEO/fast-anything, MIT or Apache-2.0, not my project). A few practical things that weren't obvious to me at first:

- **Check `scan` before porting anything.** If a function's own code is under 2% of the run, scan marks it "time is in callees/I/O". A Rust port can't speed up DB or network calls.
- **It only ports top-level, deterministic functions that take plain data.** If your hot loop lives in a method touching objects, extract it into a plain function first. Keep the whole loop inside it, so the app crosses into Rust once instead of per item.
- **`verify` replays up to 500 recorded calls plus edge cases** (NaN, -0.0, empty, non-ASCII), and holds out every 5th call from the agent. A port that fails, or is slower per call, stays off.
- **For servers, use `scan --duration 30`.** For Python scripts that exit non-zero, there's `--keep-failed`.
- **For CI, there's `fast-anything check --runs 5 --max-slowdown 3`.** It reports "inconclusive" when the gain is within the A/A noise band or the original's output varies.
- **Speedups depend on your workload and thread count** (ports are multithreaded). The README's Java example is 11× on the function but 3× whole-app, because of JVM startup.

I wrote these up into a longer unofficial guide with prompts and a CI sketch. It's paid ($19) and here if it's useful: [LINK]. Everything above is free and in the project README. If the tool helps you, the maintainer accepts GitHub Sponsors.

Happy to answer questions here.

---

## GitHub Discussions reply

*(Help first. Only add the last line if the repo's discussion guidelines allow it; otherwise leave it out.)*

> "My function ranks #1 in scan but it says 'time is in callees/I/O'. Why won't it help to port it?"

That label means the function's own code, plus the helpers a port would cover, is under 2% of the run. The time is in what it calls: database, network, or library calls. A Rust port only replaces your function's own code, so the total wouldn't move.

A few things that usually help:

1. **Look at self time, not total time,** in the scan table. Find the function lower down that does the actual CPU work.
2. **If that work is inside a method that takes objects,** extract the loop into a top-level function that takes and returns plain data (lists, maps, strings, numbers). Keep the loop inside it, so it's called once rather than per item. Then re-run `scan`.
3. **If everything really is I/O,** fast-anything isn't the right tool for this path. Batching or caching the calls is.
4. **`scan --explain`** checks the setup without running. **`--calibrate`** shows profiler overhead, if you suspect it's skewing small functions.

If you post `scan --json` output (redact anything private), I'm happy to take a look.

*(Disclosure: I wrote an unofficial paid guide on this workflow; [LINK]. Not affiliated with the project.)*