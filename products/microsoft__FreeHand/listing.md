# Gumroad listing (paste after you test the guide)

# Gumroad Listing

**Name**
Freehand, Set Up Safely: An Unofficial Field Guide

**Price**
$29

**Summary**
An independent, safety-first guide to installing, configuring and using the open-source Freehand agent harness, with fixes for common problems and 5 ready-to-use prompts.

**Description**

Freehand (`microsoft/FreeHand`) is an open-source agent harness. It gives a model a single `bash` tool, a short runtime description and a meter showing context, tokens, cost and time. It is free under the MIT License. Its README also states plainly that it is alpha software with **no sandbox and no approval prompt**: commands run as you, with your files and credentials.

This guide covers that setup in one place, starting with where to draw a safety boundary before your first run.

**What you get**

- A single guide in nine sections, written to be followed in about 30 minutes:
  - A quick "is this right for you?" check, including platform support and the project's own note that it does better with frontier models than with lower-tier ones
  - Install options: install script, uv or pip, plus updating and optional extras
  - Three levels of safety boundary: a throwaway repo, a container or a dedicated VM
  - Sign-in commands for each provider the README lists: ChatGPT, OpenAI, Anthropic, Bedrock, Azure, Vertex, Copilot (experimental) and OpenAI-compatible APIs
  - A first real result: a small scratch project run headless, then reviewed with `git diff`
  - The configuration settings that matter on day one: model switching, optional context compaction, trusted folders, ACP and gateways
  - A table of common errors with likely causes and fixes
  - 5 ready-to-use recipes:
    - fixing a failing test
    - onboarding to an unfamiliar repo
    - long-running jobs
    - cost-aware feature work
    - a dependency upgrade in a container
  - An honest "where it fits / where it does not" section
- Every claim is based on the project's README. Where the README is silent, the guide says so and points you to the relevant doc in the repo.

**Who it is for**

- Developers on macOS, Linux or WSL2 who are comfortable in a terminal
- People who already have access to a frontier model, such as ChatGPT Plus/Pro, an OpenAI or Anthropic API key, Bedrock, Azure or Vertex
- People who want a structured, safety-conscious starting point instead of piecing one together from the docs

**What it is not**

- **Not the software.** Freehand is free and open source under the MIT License. You can install it without buying anything. You are paying only for this guide's structure, explanations and prompts.
- Not a sandbox or a security product. The guide explains how to limit risk, but you remain responsible for where you run an agent with no approval step.
- Not a guarantee of results. Outcomes depend on your model, your project and the current Freehand version, which is alpha and may change.
- Not for native Windows, which the project does not support yet, or for people who mainly plan to use small or cheap models.
- Not a source of new benchmark results. Any numbers mentioned are the project's own published claims and have not been reproduced by the author.

**Unofficial guide notice**

This is an independent guide by [CREATOR NAME]. It is **not affiliated with, sponsored by or endorsed by Microsoft** or the Freehand authors. Freehand is © Microsoft and contributors and is released under the MIT License. OpenAI, Anthropic, Google and other product names are trademarks of their respective owners.

**Tags**
freehand, ai-agents, developer-tools, command-line, llm

**Refund policy**
If the guide isn't useful to you, email [CREATOR EMAIL] within 30 days of purchase for a full refund. No questions asked.

---

*Note to creator (not part of the listing):* The guide draft still says "tested" in two places: the buyer line ("a tested, safety-first path") and "Read this first" ("tested steps and recipes"). Change both before publishing so they don't contradict this listing.