# Freehand, Set Up Safely: An Unofficial 30-Minute Field Guide (install, first result, configs, fixes, 5 recipes)

> DRAFT for review. Suggested price $29. Buyer: Developers on macOS, Linux or WSL2 who are comfortable in a terminal, already pay for a frontier model (ChatGPT Plus/Pro, an OpenAI or Anthropic API key, Bedrock, Azure or Vertex), and want a tested, safety-first path to a working Freehand agent without piecing it together from the docs..
> Source project: https://github.com/microsoft/FreeHand

# Freehand, Set Up Safely: An Unofficial 30-Minute Field Guide

> **Read this first.** This is an independent guide written by [CREATOR NAME]. It is **not affiliated with or endorsed by Microsoft** or the Freehand authors. Freehand (`microsoft/FreeHand`) is open source under the **MIT License** and is free to install and use. You are paying for this guide's structure, tested steps and recipes, not for the software. Benchmark numbers quoted here are the project's own published claims; I have not reproduced them.
>
> **Creator note:** every line starting with **VERIFY:** is something the project README does not state. Test it on a clean machine and either confirm it, fix it, or delete it before you sell this guide.

---

## 0. Is Freehand right for you? (2 minutes)

Freehand is an agent harness with a deliberately tiny model-facing side: a runtime description of about 200 words, **one `bash` tool**, and a model that manages its own context. After each turn the model sees a meter: context size, tokens (with cached share), cost and elapsed time.

The README is explicit about who it is for:

- **Use it with a frontier model.** The project reports Freehand beating first-party harnesses with top-tier models, but **with lower-tier models the order reverses** (for example, on Terminal-Bench 4 the first-party harness scored higher with smaller models). If you plan to run a small or cheap model, that model's own harness may serve you better.
- **It is alpha software.**
- **There is no sandbox and no approval prompt.** Commands run as you, with your files, network, credentials and environment variables. Nothing asks before it runs.

If that last point makes you uneasy, good. Section 2 sets up a safe boundary before your first run.

### Platform check

| Platform | Status per README |
|---|---|
| macOS | Supported (CLI, web, desktop beta) |
| Linux | Supported (CLI, web, desktop beta on x64) |
| Windows via WSL2 | CLI and web interface run under WSL2 |
| Native Windows | Not supported yet ("coming soon") |

---

## 1. Install (5 minutes)

Pick **one** option.

### Option A: install script (macOS/Linux)

```bash
curl -LsSf https://raw.githubusercontent.com/microsoft/FreeHand/main/install.sh | sh
```

The script installs `uv` if it is missing, then installs Freehand with its own Python 3.12. If you want to read a script before piping it to your shell (recommended), download it first, read it, then run it.

### Option B: you already use uv

```bash
uv tool install --python 3.12 git+https://github.com/microsoft/FreeHand
# or, from PyPI:
uv tool install freehand-ai
```

### Option C: pip (Python 3.10+)

```bash
pip install freehand-ai
```

### Updating

- `freehand update` upgrades a **uv tool** installation (options A and B).
- VERIFY: for a pip install, upgrade with `pip install -U freehand-ai`.

### Confirm it installed

- VERIFY: `freehand --version` or `freehand --help` prints output. (The README does not list a version flag; check `docs/usage.md`.)

### Optional extras

- Google Vertex AI: `pip install 'freehand-ai[vertex]'`
- GitHub Copilot (experimental): needs an optional SDK; see `docs/copilot.md` in the repo.

---

## 2. Draw your safety boundary (5 minutes, do not skip)

Because Freehand has no sandbox, **you** decide where it can act. Three levels, pick one:

1. **Lowest effort:** only run it in a throwaway folder or a Git repo with everything committed, on a machine with no credentials you would mind an agent touching.
2. **Better:** run it in a container. The project documents this in `docs/container.md`.
   - VERIFY: copy the exact container commands from `docs/container.md` into this section after testing them. The README links to the doc but does not reproduce the commands.
3. **Strongest:** a dedicated VM or cloud box with scoped API keys.

Other facts from the README worth knowing:

- Repository content is treated as untrusted input. `AGENTS.md` and project skills **only load in folders you have trusted**.
- No telemetry. Freehand talks only to the model service and any MCP servers you configure. In the web and desktop interfaces, public links in replies load favicons from Google's favicon service (details in `docs/security.md`).
- Read `docs/security.md` once. It covers undo, local files and the browser interface.

Practical habit (general advice, not from the README): before each session run `git status` and commit or stash, so any change the model makes is easy to inspect with `git diff` and revert.

---

## 3. Sign in (3 minutes)

| You have | Command |
|---|---|
| ChatGPT Plus or Pro (default provider) | `freehand login` |
| OpenAI API key | `freehand login openai` |
| Anthropic API key | `freehand login anthropic`, then run with `freehand --provider anthropic` |
| Amazon Bedrock | `freehand login bedrock` (Claude) or `freehand login bedrock-openai` (needs a Bedrock API key and region) |
| Azure OpenAI / Claude in Microsoft Foundry | `freehand login azure` or `freehand login azure-claude` (API key, resource, deployment) |
| Google Vertex AI | install the `[vertex]` extra, run `gcloud auth application-default login`, then `freehand login vertex` (Gemini) or `freehand login vertex-claude` (needs the project) |
| GitHub Copilot (experimental) | install the optional SDK (`docs/copilot.md`), then `freehand login copilot` |
| Any OpenAI-compatible Chat Completions API | `freehand --provider openai-chat --api-base <url> --api-key-env <VAR>` |
| Several providers behind one key | a gateway such as LiteLLM; see `docs/gateway.md` |

Reminder: if your only option is a small or local model, re-read Section 0. The README's own results say Freehand is not the best choice there.

- VERIFY: where credentials are stored after `freehand login`, and how to log out or remove them. The README does not say.

---

## 4. Your first real result (10 minutes)

This mirrors the README's desktop demo (adding a `word_count` function with tests), done from the terminal so you can see everything.

### 4.1 Make a scratch project

```bash
mkdir textkit && cd textkit
git init
cat > textkit.py <<'EOF'
def shout(s: str) -> str:
    return s.upper()
EOF
git add . && git commit -m "start"
```

### 4.2 Run it headless

```bash
freehand -p "Add a word_count function to textkit.py, with tests. Run the tests and tell me the result."
```

Per the README, in headless mode (`-p`) **activity goes to stderr and the final summary goes to stdout**. That means you can capture just the summary:

```bash
freehand -p "..." 2>activity.log >summary.txt
```

### 4.3 Check what it did

```bash
git status
git diff
```

- VERIFY: whether the model installs a test runner (e.g. pytest) on its own if none is present. Note what happened on your test machine so buyers know what to expect.

### 4.4 Go interactive

```bash
freehand        # interactive session in the current directory
freehand -c     # continue the last session in this directory
freehand web    # the same sessions in a browser window
```

The human-facing side includes streaming Markdown, interrupt, sessions and resume, per-turn undo, model switching, cost and context display, and HTML export.

- VERIFY: the exact key or slash command for interrupt, undo and HTML export. The README says these exist; `docs/usage.md` has the specifics.

### 4.5 Desktop app (optional, beta)

Unsigned preview installers are on the GitHub Releases page (macOS Apple Silicon `.dmg`/`.zip`, Linux `.AppImage`, `.deb`, `.rpm`). On macOS, drag **Freehand.app** into **Applications**, then clear the quarantine attribute once:

```bash
xattr -cr /Applications/Freehand.app
```

Only do this if you are comfortable running an unsigned build. The desktop app shares sessions and settings with the terminal, so a session started in one continues in the other.

---

## 5. Configuration that matters

Full reference: `docs/usage.md` and `docs/config.md` in the repo. The settings worth knowing on day one:

### Switch models mid-session

`/model` switches the model (and the provider with it) in a running session.

### Context compaction (off by default)

Freehand lets the model manage its own context. Automatic compaction exists but is **off by default**. While it is off, a last-resort fallback summarizes only when the context would no longer fit the model's window. To turn compaction on: **Settings → Context**, or in `config.json` (see `docs/config.md#optional-context-compaction`).

- VERIFY: the path of `config.json` on macOS and Linux, and the exact key name for compaction. Paste a tested snippet here.

### Project instructions

`AGENTS.md` and project skills load only in trusted folders.

- VERIFY: how to mark a folder as trusted (prompt, command or setting).

### Editors and other clients

`freehand acp` exposes the same agent over ACP v1. See `docs/acp.md`.

- VERIFY: one tested editor connection, written step by step.

### Gateways

If you want GPT, Claude and Gemini behind one key, follow `docs/gateway.md` (LiteLLM is the example named in the README).

---

## 6. Common errors and fixes

| Symptom | Likely cause | Fix |
|---|---|---|
| Install fails on native Windows | Not supported yet | Use WSL2 for the CLI and web interface |
| `pip install freehand-ai` refuses to install | Python older than 3.10 | Use the install script (brings its own Python 3.12) or `uv tool install --python 3.12 ...` |
| macOS refuses to open Freehand.app | Unsigned, quarantined preview build | `xattr -cr /Applications/Freehand.app` (only if you accept unsigned builds) |
| Desktop build from source fails | Node too old | Use Node 22.12 or later, and have `freehand` installed first |
| Vertex login fails or is missing | Extra not installed / no ADC | `pip install 'freehand-ai[vertex]'`, then `gcloud auth application-default login`, then `freehand login vertex` |
| `freehand login copilot` not working | Optional SDK missing; Copilot support is experimental | Follow `docs/copilot.md` |
| Anthropic key set but OpenAI still used | OpenAI is the default provider | Run `freehand --provider anthropic`, or use `/model` in-session |
| `AGENTS.md` instructions ignored | Folder not trusted | Trust the folder (VERIFY how) |
| Poor results with a cheaper model | Expected per the project's own results | Use a frontier model, or that model's first-party harness |
| Long sessions with a smaller-window model stop or degrade | Model managing context poorly | Turn on optional compaction (Section 5) |
| `freehand update` does nothing for you | You installed with pip | VERIFY: `pip install -U freehand-ai` |
| Model changed files you did not expect | No sandbox, no approval prompt (by design) | `git diff` / per-turn undo; move work into a container (Section 2) |

- VERIFY: run each fix once on a clean machine; add the exact error text you saw for each row so buyers can search for it.

---

## 7. Five ready-to-use recipes

Freehand's prompt is descriptive, not prescriptive, and the model chooses its own approach. These prompts state the goal and the definition of done, then leave the method to the model. Results depend on the model and your project; review every diff.

### Recipe 1: Fix a failing test (headless, scriptable)

```bash
freehand -p "The test suite has a failure. Find it, fix the root cause in the source (not the test, unless the test is wrong, in which case explain why), rerun the full suite, and summarize what changed." > fix-summary.txt
```

Why headless: the summary lands on stdout, so you can save it or paste it into a PR.

### Recipe 2: Orient yourself in an unfamiliar repo (read-only intent)

```text
Do not modify any tracked files. Read this repository and write ONBOARDING.md covering: what it does, how to build and test it, the main modules and how they connect, and three places a new contributor could start. Verify the build/test commands by running them, and note any that fail.
```

Note: "do not modify" is an instruction, not an enforced permission. Run this in a container or check `git status` afterwards.

### Recipe 3: Long-running job without babysitting

The README says the model sets each command's timeout and can run jobs detached. Use that:

```text
Run the full test suite (it can take a while). Run it in the background, check on it periodically, and when it finishes, give me a table of failures grouped by likely cause. Keep your context lean: don't paste full logs, summarize them.
```

### Recipe 4: Feature with tests, cost-aware

The model sees its own cost and elapsed-time meter after each turn, so you can state a budget in plain words:

```text
Add [FEATURE] to [FILE], with tests covering normal input, empty input and one edge case you choose. Run the tests. Aim to finish in roughly $[X] of model cost; if you think it needs more, stop and tell me why before continuing.
```

- VERIFY: whether the model actually respects a stated budget with your model choice. Record what you observed.

### Recipe 5: Dependency upgrade in a container

Run this only inside a container or VM (Section 2):

```text
Upgrade [PACKAGE] to the latest version. Read its changelog for breaking changes, update our code accordingly, run the tests, and produce a short report: what changed, what you fixed, and anything you could not resolve.
```

---

## 8. Where Freehand fits, and where it does not

**Good fit**

- You use a frontier model and want an agent that is not boxed in by preset workflows.
- Terminal-heavy work: builds, tests, scripts, refactors, repo exploration.
- Scripting agent runs: `-p` gives a clean stdout summary.
- You want one session across terminal, browser (`freehand web`) and desktop app.
- You want no telemetry and control over which services it talks to.

**Poor fit**

- Small, cheap or lower-tier models. The project's own results show first-party harnesses doing better there.
- Anyone who needs an approval step before each command. Freehand has none by design.
- Untrusted code on a machine with real credentials, unless you containerize it.
- Native Windows (not yet supported).
- Production-critical workflows where alpha software is not acceptable.

---

## 9. Licensing and credits

Freehand is © Microsoft and contributors, released under the MIT License (see `LICENSE` in the repository). Freehand is not affiliated with OpenAI, Anthropic or Google; product names are their owners' trademarks. This guide is an independent work and does not imply Microsoft sponsorship. If you use Freehand in research, the authors ask you to cite their paper (arXiv:2612.02442).

---

## Creator pre-publish checklist (delete before selling)

- [ ] Every VERIFY: line tested on a clean macOS and a clean Linux/WSL2 machine, then confirmed or rewritten
- [ ] Container commands copied from `docs/container.md` and tested
- [ ] `config.json` path and compaction key confirmed from `docs/config.md`
- [ ] Each recipe run at least once; note model, date and Freehand version used
- [ ] Real error messages captured for Section 6
- [ ] No Microsoft logo used; title and cover clearly say "unofficial"
- [ ] Refund policy written