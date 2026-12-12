# Launch post drafts (review before posting)

# Launch post drafts

## X post

I wrote an unofficial setup guide for Freehand (microsoft/FreeHand, MIT), the agent harness with one bash tool and a ~200-word prompt.

What's in it: install on macOS/Linux/WSL2, sign-in per provider, a container-first safety setup (Freehand has no sandbox or approval prompt), a first real task, a fixes table, 5 prompts.

Worth knowing before you try it: the project's own results say it's built for frontier models; with smaller models, first-party harnesses did better.

The tool is free. The guide is $29: [LINK]
Not affiliated with Microsoft.

---

## Reddit post

> **Before posting:** read the subreddit's rules on self-promotion and links to paid products. Many subs ban it outright or require a ratio of non-promotional participation. If paid links aren't allowed, post only the free notes below and leave the link out. Consider asking the mods first.

**Title:** Notes from setting up Freehand (Microsoft's one-bash-tool agent harness): what to know before you run it

Freehand (github.com/microsoft/FreeHand, MIT license) is getting a lot of attention, so here's what I found useful when setting it up. All of this is from the README unless marked.

**1. It has no sandbox and no approval prompt.** Commands run as you, with your credentials and env vars. The project recommends a container or VM for untrusted code (docs/container.md). I'd at least commit everything before each session so `git diff` shows exactly what changed.

**2. Model choice matters more than usual.** The authors report it beating first-party harnesses with frontier models, but on Terminal-Bench 4 the order reversed with lower-tier models. If you're on a smaller model, you may be better off with that model's own harness.

**3. Headless mode is nice for scripting.** `freehand -p "fix the failing test"` puts activity on stderr and the final summary on stdout, so `2>log.txt >summary.txt` works cleanly.

**4. Compaction is off by default.** The model manages its own context; there's a last-resort fallback when it won't fit the window. You can turn compaction on in Settings → Context or config.json.

**5. Platforms:** macOS and Linux; CLI and web UI work under WSL2; native Windows isn't supported yet. On macOS the desktop preview is unsigned, and the README gives `xattr -cr /Applications/Freehand.app` to clear quarantine.

I turned my notes into a longer unofficial guide (fixes table, container setup, 5 ready-to-use prompts). It's paid ($29) and not affiliated with Microsoft; the tool itself is free: [LINK]. Happy to answer setup questions here either way.

---

## GitHub Discussions reply

> **Note:** give the help in full. Don't add a link to the paid guide unless the repo's discussion guidelines clearly allow it; the default here is no link.

*Example reply to a question like "Freehand keeps editing files I didn't expect / how do I make it safer?"*

This is by design, per the README: Freehand has no sandbox and no approval prompt, and commands run with your permissions. A few things that help:

1. **Container or VM for anything you don't fully trust.** The project documents this in `docs/container.md`.
2. **Commit before each session.** Then `git diff` shows every change, and you can revert. The interfaces also support per-turn undo (see `docs/usage.md` for the exact command).
3. **Check which folders are trusted.** `AGENTS.md` and project skills only load in trusted folders, so if your project instructions (e.g. "never touch /migrations") seem ignored, that's the first thing to check.
4. **Put constraints in the prompt, but don't rely on them as security.** "Don't modify tracked files" is guidance to the model, not an enforced permission.
5. **Check the model.** The README notes Freehand is built for frontier models; with lower-tier models, results were worse than first-party harnesses, which can show up as more erratic edits.

`docs/security.md` covers the full model, including undo and the browser interface. If you can share the provider/model and the command you ran, I'm happy to help narrow it down.