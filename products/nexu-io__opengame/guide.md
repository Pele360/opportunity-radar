# OpenGame Field Guide: From Clone to First Validated, Remixed Browser Game (Setup, Agent Wiring, QA Loop, 5 Recipes)

> DRAFT for review. Suggested price $19. Buyer: Solo developers and hobbyists who already use a local coding agent (Claude Code, Codex CLI, DeepSeek TUI/Harness, Cursor, etc.) and want OpenGame running locally, connected over MCP, and producing a remixed, validated HTML5/Three.js game or 9:16 playable ad, without spending an evening on setup..
> Source project: https://github.com/nexu-io/opengame

# OpenGame Field Guide
### From clone to your first validated, remixed browser game

> **Independent guide.** This guide is not affiliated with or endorsed by nexu-io, OpenDesign, or the OpenGame maintainers. OpenGame is open source under the **Apache License 2.0** and is free to use. You are paying for this guide, which covers setup notes, troubleshooting, and ready-to-use prompts. You are not paying for the software. Repo: https://github.com/nexu-io/opengame
>
> **How to read this guide:** Every technical claim here comes from the project README as of writing. Any step marked **VERIFY:** is something the README does not state. Test it on your machine before relying on it. The project moves fast (thousands of stars in weeks), so re-check commands against the current README.

---

## 0. What OpenGame actually is (in one paragraph)

OpenGame is a local Game Studio plus an MCP server plus agent Skills. Your existing coding agent (Claude Code, Codex, DeepSeek TUI/Harness, Gemini CLI, Cursor, and others; the README lists 22) calls OpenGame's MCP tools to do the following:

- create game projects
- write source files
- validate them
- run headless balance simulations
- playtest in headless Chrome
- capture covers
- render trailers
- package for publishing

It ships **25 playable templates** (HTML5 / Canvas / Three.js) under `templates/games/`. You can **Remix** (fork) or **Re-style** any of them. The marketing mentions Unity and Unreal. However, the README's tech stack and templates are HTML5/Canvas/Three.js (plus Cocos for some mini-game runtimes). **VERIFY:** whether any native Unity/Unreal project output exists before you plan around it.

---

## 1. Prerequisites

From the README:

- **Git**
- **Git LFS**
- **npm**
- **Node.js 22.18+** (the README notes CI pins Node.js 26.11.1)
- A local coding agent that supports MCP (stdio)

Check what you have:

```sh
git --version
git lfs version
node --version
npm --version
```

The README also lists **Puppeteer Core / Chrome** for QA and **FFmpeg** for trailer export:

- **VERIFY:** whether you must install Google Chrome / Chrome for Testing yourself for `playtest` and `capture_cover`. Puppeteer *Core* normally does not download a browser.
- **VERIFY:** whether FFmpeg must be on your `PATH` for `trailer` to work.

---

## 2. Install and run the Studio (from source)

These are the README's exact commands:

```sh
git -c filter.lfs.process= -c filter.lfs.smudge= -c filter.lfs.required=false clone --depth 1 --single-branch --branch main https://github.com/nexu-io/opengame.git
cd opengame
git lfs install --local --skip-smudge
npm ci
npm run build:studio
npm start
```

Why the odd clone flags: they skip downloading LFS assets up front. Per the README, you can browse the catalog right after startup. Playing or remixing a template downloads its assets on first use. **Tidebreaker works offline.**

- **VERIFY:** which local URL/port `npm start` prints. The README does not state it. Read the terminal output and bookmark it.
- **VERIFY:** whether first-use asset downloads need any credentials. Assume they need network access.

---

## 3. Connect your agent

### Option A: Skills CLI (entry Skill)

```sh
npx skills add https://github.com/nexu-io/opengame/tree/skills --skill opengame
```

You can also install `--skill openmotion-game` directly. Installing the Skill only copies instructions into your agent. You still need the local MCP server (Option B or C below) so the agent can actually call the tools.

### Option B: Manual stdio MCP config (any MCP client)

```json
{
  "mcpServers": {
    "openmotion": {
      "command": "/absolute/path/to/node",
      "args": ["--experimental-strip-types", "/absolute/path/to/opengame/mcp.ts"],
      "env": {
        "MOTION_DATA_DIR": "/absolute/path/to/opengame-data"
      }
    }
  }
}
```

Rules from the README:

- Use **absolute paths**.
- Keep `MOTION_DATA_DIR` **outside** the git checkout. This keeps your games, generated assets, and provider keys separate from repo updates.

Other notes:

- **VERIFY:** the absolute node path. On macOS/Linux, `which node` usually gives it. If you use nvm/fnm, point at the exact Node 22.18+ binary.
- **VERIFY:** where your specific client stores this JSON. The README does not give per-client file locations except WorkBuddy's `mcp.json`.

### Option C: Agent-specific shortcuts (from the README)

| Agent | What the README says |
|---|---|
| **Claude Code** | Add the stdio MCP entry above, install the `openmotion-game` skill, then run `/mcp` to verify the tools are active. |
| **Codex CLI** | Run `bash scripts/install-motion.command` from the checkout. It registers the plugin and MCP server. |
| **DeepSeek TUI / Harness** | Install the `openmotion-game` skill and connect via Cordis configuration, or run `node integrations/dsh/install.ts` from the checkout. See `docs/agent-adapters.md#deepseek-harness`. |
| **WorkBuddy** | Import the connector or paste the `mcp.json` config. See `docs/agent-adapters.md#workbuddy`. |
| **Everything else** | Use the manual stdio config. |

### One-prompt alternative

The README also suggests pasting this into your agent:

```text
Follow https://github.com/nexu-io/opengame/blob/main/docs/opengame-setup.md to connect OpenGame to this agent and open the Game Studio template gallery.
```

This is convenient, but read what the agent runs before approving shell commands.

### Tool names: read this before you panic

The README documents 12 `openmotion_game_*` tools. It also says source checkouts **default to the 15-tool OpenDesign Kernel v2** (`opendesign_*` names), and the server still accepts legacy `openmotion_*` calls. So `/mcp` may list `opendesign_*` tools. That is expected.

If an older client needs legacy names in `tools/list`, add this inside `env`:

```json
"OPENDESIGN_MCP_KERNEL": "legacy"
```

---

## 4. Your first real result (about 3 steps)

**Step 1: Prove the Studio works.**
Open the Studio and play **Tidebreaker**. It is the template the README says works offline. If it plays, your build is fine.

**Step 2: Prove the agent can reach OpenGame.**
Ask your agent:

```text
List the OpenGame / openmotion MCP tools you can call, then read the openmotion-game workflow skill and summarize the required verification steps before a game can be marked ready.
```

You should see the validate, simulate, playtest, cover, and trailer stages described.

**Step 3: Remix one template, end to end.**
This is the README's own example. It is a good first run because it keeps proven physics:

```text
Use openmotion-game to remix the "Lantern Hop" template into a cyberpunk rain-city cat runner. Keep the double-jump physics and endless scoring loop, replace the fox and lanterns with a neon cyber-cat and holo-batteries, generate new key art and synthwave BGM, then validate, playtest, and capture a fresh cover.
```

With no model keys configured, the README says OpenGame falls back to procedural Canvas/SVG sprites and Web Audio music. You still get a playable result at zero API cost.

A game is in good shape when it passes these checks:

1. **validate**: `index.html`, CDN/asset policy, deterministic exports, and a 50-tick smoke test at under 5 ms per tick.
2. **simulate**: a `reference` route wins, a weak route struggles, and an `idle` route loses within 2500 ticks.
3. **playtest**: headless Chrome, a 390×844 layout check, and zero console or network errors.
4. **capture_cover**: writes `assets/cover.png` at 1280×720 (or 720×1280 for portrait).

---

## 5. Configuration that matters

- **`MOTION_DATA_DIR`**: where your games, assets, and keys live. Back this folder up. It is your work.
- **Model keys (BYOK)**: enter provider keys in **Model Settings** in the Studio. See `docs/model-gateway.md` and the catalog in `gateway/catalog.ts`. The README lists support for:
  - Images: GPT Image, Seedream, Nano Banana 2, FLUX, Codex Image
  - Music: ElevenLabs Music, Suno
  - Voice: ElevenLabs, BytePlus TTS, Kokoro
  - Video: Wan, Seedance
- **Zero-key mode**: every asset layer has a procedural fallback, per the README table. SFX are always synthesized via the Web Audio API.
- **OpenDesign Go**: an optional paid model subscription from the same team. It is not required. The README states the local open-source stack has no software subscription.
- **Write limits**: `write_files` accepts up to 100 text files / 8 MiB per owned game.
- **Kernel mode**: `OPENDESIGN_MCP_KERNEL=legacy` only if needed (see section 3).

---

## 6. Common errors and fixes

| Symptom | Likely cause | Fix |
|---|---|---|
| `npm ci` or start fails on syntax / `--experimental-strip-types` | Node older than 22.18 | Install Node 22.18+ (CI uses 26.11.1). Confirm with `node --version`. Make sure your MCP `command` points to that same binary. |
| Clone errors mentioning LFS / smudge | Clone run without the README's flags | Re-clone with the exact README command, then run `git lfs install --local --skip-smudge`. |
| Template shows in catalog but won't play / art missing | Assets download on first use | Connect to the network and retry. Test with Tidebreaker, which works offline, to isolate the problem. **VERIFY:** where downloaded assets are cached. |
| Agent says it has no OpenGame tools | Relative paths, wrong node binary, or client not restarted | Use absolute paths for node and `mcp.ts`. Restart the agent. In Claude Code, run `/mcp`. |
| Tools appear as `opendesign_*`, not `openmotion_game_*` | Default Kernel v2 | This is expected. Set `OPENDESIGN_MCP_KERNEL=legacy` only if your client needs the old names. |
| Games vanish after `git pull` / repo reset | `MOTION_DATA_DIR` inside the checkout | Move it outside the repo, as the README recommends. |
| `playtest` / `capture_cover` fail to launch a browser | Chrome not found by Puppeteer Core | **VERIFY:** install Chrome or Chrome for Testing and check the docs for a path setting. |
| `trailer` fails at MP4 render | FFmpeg missing | **VERIFY:** install FFmpeg and confirm `ffmpeg -version` works. |
| `simulate` fails: reference route doesn't win | A remix broke balance or win logic | Ask the agent to read `design/verification.md` and `logic.js`, restore the win milestone, then re-run simulate. |
| `playtest` reports console errors | Bad asset URL or CDN not allowed by policy | Re-run validate. Ask the agent to vendor the asset locally instead of using a CDN. |
| TapTap export pauses | H5 zip exceeds 64 MiB | The agent advises compression, per the README. Compress textures and audio, then rebuild. |

---

## 7. Five ready-to-use recipes

Paste these into your connected agent. Each one ends with the QA loop so you get a verified result, not just files.

### Recipe 1: Rebrand a promo mini-game for a local business (Rooftop Roast)

The README says this template is rebranded by editing one `SHOP` object.

```text
Use openmotion-game to remix the "Rooftop Roast" template. Only change the SHOP object to: name "<SHOP NAME>", palette <#hex1, #hex2>, tagline "<TAGLINE>". Do not touch gameplay logic. Then run validate, simulate, playtest at 390x844, and capture a new cover. Report any failing check with the exact error.
```

**Use it for:** a client demo or a café promo. Make sure you have the business's permission to use their name and logo.

### Recipe 2: 9:16 playable ad prototype

Adapted from the README example:

```text
Use openmotion-game to create a portrait 9:16 playable ad (playableAd: true) for a <GENRE> mobile game: instant first-frame interaction with a hand tutorial, a 25-second core loop, and an end card with an App Store / Google Play CTA. Validate, simulate, playtest at 390x844, and bundle as a single-file HTML.
```

Then open the Publish panel and pick a network tile (AppLovin, Google Ads, Unity, Meta, TikTok/Pangle, Mintegral, Moloco, Liftoff, or MRAID).

**VERIFY:** each network's current file-size and spec limits in their own docs before submitting.

### Recipe 3: Re-style without breaking mechanics (Merge Bakery)

```text
Use openmotion-game to remix "Merge Bakery" into a <THEME, e.g. potion workshop>. Keep merge rules, order timers, and win/loss conditions identical. Update design/style.md and design/assets.csv to the new theme first, then swap sprites, palette, and copy. Use procedural sprites if no image model is configured. Run validate and simulate and confirm the reference/weak/idle outcomes match the original template.
```

### Recipe 4: QA-only pass on a game you already have

```text
Using the OpenGame tools, open my game <GAME ID>. Read its design/verification.md. Run validate, then simulate, then playtest with 2 clients at 390x844. Do not change any files. Give me a table of every check, pass/fail, and the smallest fix for each failure. Then wait for my approval before editing.
```

This is the safest recipe for learning what the quality gates actually check.

### Recipe 5: Launch assets (cover + trailer + localized metadata)

```text
For my game <GAME ID>, capture the cover, then record the gameplay trailer. Update meta with a 1-line title, a 2-sentence description, the controls list, and a zh-CN localization. Then publish to the local Game Studio catalog. Show me the output file paths.
```

Two notes on this recipe:

- Per the README, the trailer is three real 5-second gameplay clips composed into an editable trailer of about 19 seconds.
- **VERIFY:** where the trailer MP4 is written inside `MOTION_DATA_DIR`.

---

## 8. Where it fits and where it doesn't

**Good fit:**

- Browser / HTML5 / Three.js prototypes and game jams
- Remixing a proven loop (runner, match-3, merge, pull-the-pin, wave defense) into a new theme
- 9:16 playable-ad prototypes
- Learning game feel from the 18 reference handbooks in `skills/openmotion-game/references/`
- Getting automated QA (simulation, headless playtests) instead of hoping AI code runs
- Packaging for itch.io, CrazyGames, TapTap H5, and WeChat Mini Games. The README lists these with automated packaging or preflight; check each platform's flow in its linked guide.

**Not a fit, or be careful:**

- **Native Unity / Unreal projects:** the README body documents HTML5/Canvas/Three.js output. **VERIFY:** before promising Unity/Unreal deliverables to anyone.
- **Large, content-heavy commercial games:** templates are short-session games. The README notes `write_files` caps at 100 files / 8 MiB per owned game.
- **Guaranteed revenue:** none exists. The README's "$100K game" is the project's slogan, not a forecast. Platform agreements, qualifications, and final review submission stay with you, per the README's TapTap notes.
- **Roadmap features:** multi-network batch export, Poki, the multi-model arena, and the "Top 100 Profitable Templates" are listed as **in progress**. Don't plan around them yet.
- **Unvetted asset licensing:** generated images, music, and voice are subject to your model provider's terms. Bundled third-party kits have their own licenses, including KayKit (CC0), Three.js (MIT), GameFactory-3A (Apache-2.0), and Higgsfield-derived handbooks (MIT). **VERIFY:** the license or terms for any template you remix before selling the result. Community showcase games are links only and belong to their creators.

---

## 9. License and attribution checklist

- OpenGame is **Apache-2.0**. If you redistribute OpenGame code (including inside a remixed game you ship), keep the license text and any NOTICE files. Mark files you changed.
- Keep third-party license files that ship with vendored code (for example `templates/game-kits/vendor/LICENSE-three.txt` and `NOTICE-GameFactory-3A.md`).
- Don't imply endorsement by OpenGame, OpenDesign, or nexu-io in your game or store page.
- This guide is my own work and is sold separately from the project.

---

## 10. Quick reference

```sh
# run studio
cd opengame && npm start

# update (VERIFY: re-run build after pulling)
git pull && npm ci && npm run build:studio
```

Key docs:

- `docs/opengame-setup.md`
- `docs/agent-adapters.md`
- `docs/model-gateway.md`
- `docs/mcp-phase1-tools.md`
- `docs/usage.md`
- `skills/openmotion-game/SKILL.md`

Community: the project Discord is linked from the README. Report bugs to the project at https://github.com/nexu-io/opengame/issues, not to me.
