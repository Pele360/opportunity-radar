# Gumroad listing (paste after you test the guide)

# Gumroad Listing

**Name:**
OpenGame Field Guide: Setup, Agent Wiring, QA Loop and 5 Recipes (Unofficial)

**Price:**
$19

**Summary:**
An independent, step-by-step guide to running OpenGame locally, connecting it to your coding agent over MCP, and getting a first remixed, validated browser game.

**Description:**

OpenGame is a free, open-source local Game Studio, MCP server and agent Skills project (Apache License 2.0). This guide explains how to set it up and use it. It does not include the software. You get the software free from the project's own repo: https://github.com/nexu-io/opengame

**What you get**

A Markdown/PDF field guide with:

- **Prerequisites and install.** These are the README's clone, build and start commands, with notes on why the Git LFS flags matter.
- **Agent wiring.**
  - Skills CLI install
  - A manual stdio MCP config with absolute paths and `MOTION_DATA_DIR` kept outside the checkout
  - A per-agent summary for Claude Code, Codex CLI, DeepSeek TUI/Harness and WorkBuddy
  - Why your tools may show up as `opendesign_*` instead of `openmotion_game_*`
- **A first-result path in about 3 steps:** play the offline template, confirm the agent sees the tools, then remix a template end to end.
- **The QA loop explained:** what validate, simulate, playtest and capture_cover check before a game counts as ready.
- **Configuration notes:** BYOK model keys, zero-key procedural fallbacks, and write limits.
- **A common errors and fixes table** with 11 symptoms, likely causes and fixes.
- **5 ready-to-use prompt recipes:**
  - Rebrand a promo mini-game
  - Build a 9:16 playable ad prototype
  - Re-style a game without breaking its mechanics
  - Run a QA-only pass
  - Create launch assets (cover, trailer, metadata)
- **Where it fits and where it doesn't,** plus a license and attribution checklist for shipping remixed games.

**How the guide is built**

Every technical claim is based on the project README at the time of writing. Where the README is silent, the step is marked **VERIFY:** so you know to check it on your machine. Examples include Chrome/FFmpeg requirements, the local port, and per-client config file locations. The prompts and steps have not been tested on every setup. The project changes quickly, so compare commands against the current README.

**Who it is for**

Solo developers and hobbyists who already use a local coding agent with MCP support. Examples include Claude Code, Codex CLI, DeepSeek TUI/Harness and Cursor. It suits anyone who wants OpenGame running and producing an HTML5/Three.js game or playable-ad prototype without piecing the setup together from scratch.

**What it is not**

- Not the OpenGame software, and not a license to it. OpenGame is free under Apache-2.0.
- Not official documentation, and not support from the maintainers. Report project bugs on the project's GitHub issues.
- Not a guide to native Unity or Unreal output. The README documents HTML5/Canvas/Three.js.
- Not a promise of income, sales, or approval on any game platform or ad network.
- Not legal advice on asset or model-provider licensing.

**Unofficial guide notice**

This is an independent guide. It is not affiliated with, endorsed by, or sponsored by nexu-io, OpenDesign, or the OpenGame maintainers. "OpenGame" and related names belong to their respective owners and are used only to describe what this guide covers. OpenGame is licensed under the Apache License 2.0. You are paying only for the author's own written guide.

**Tags:**
opengame, mcp, html5-games, ai-coding-agents, game-dev-guide

**Refund policy:**
If the guide isn't useful to you, email within 14 days of purchase for a full refund. No questions asked.