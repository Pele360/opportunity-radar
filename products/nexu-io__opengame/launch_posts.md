# Launch post drafts (review before posting)

# Launch post drafts

## X post

I got OpenGame (nexu-io/opengame, Apache-2.0) running with Claude Code and wrote up what tripped me up:

- Node 22.18+ is required
- MCP needs absolute paths
- tools show as opendesign_* by default
- keep MOTION_DATA_DIR outside the repo

The free tool is on GitHub. My $19 setup guide plus 5 ready-to-use prompts: <link>

---

## Reddit post

**Before posting:** read the target subreddit's self-promotion rules. Many game-dev subs ban paid links or only allow them on specific days or threads, and some cap self-promo at roughly 1 in 10 posts. If paid links aren't allowed, post only the free notes and leave out the last paragraph. Candidate subs to check: r/aigamedev, r/IndieDev, r/ClaudeAI. Avoid r/gamedev for this unless the rules clearly allow it.

**Title:** Notes from setting up OpenGame (open-source AI game agent) with a local coding agent: what broke and how I fixed it

OpenGame (github.com/nexu-io/opengame, Apache-2.0) is a local Game Studio plus an MCP server. It lets agents like Claude Code, Codex, or DeepSeek TUI remix and QA browser games from 25 built-in HTML5/Three.js templates. I spent some time getting it working. Here's what I'd tell past me:

1. **Use Node 22.18+.** The MCP server runs `mcp.ts` with `--experimental-strip-types`. Point your MCP config at the exact node binary you'll use. If you use nvm, use the absolute path to that binary.
2. **Use the README's clone command exactly.** It skips LFS smudge on purpose. Template assets download the first time you play or remix. Tidebreaker works offline, so use it to check that your build works.
3. **Expect different tool names.** After connecting, tools may be listed as `opendesign_*` instead of `openmotion_game_*`. That's the default Kernel v2. Only set `OPENDESIGN_MCP_KERNEL=legacy` if your client needs the old names.
4. **Keep your data outside the repo.** Put `MOTION_DATA_DIR` outside the checkout, or a reset or pull can mess with your games and keys.
5. **Run the QA tools; they're the real value.** validate (50-tick smoke test), simulate (the reference route should win, idle should lose), and playtest (headless Chrome at 390x844). Run them after every remix.
6. **Know what it isn't.** The output I've seen is HTML5/Three.js, not native Unity/Unreal projects, even though the tagline mentions both. Check this yourself if it matters to you.
7. **Things I haven't confirmed yet.** I'm still testing whether you need Chrome and FFmpeg installed yourself for playtest and trailers. Happy to hear from anyone who knows.

Not affiliated with the project. I wrote a longer setup guide with an error/fix table and 5 copy-paste prompts (rebranding Rooftop Roast, a 9:16 playable ad, a QA-only pass, etc.). It's $19 here: <link>. Everything above is free and the tool itself is free.

---

## GitHub Discussions reply

Help first. Only post this if it answers the actual question. Example question: 'Agent doesn't see any OpenGame tools'.

> Hit this too. A few things to check, roughly in order:
>
> 1. **Absolute paths everywhere** in the stdio config: both the node binary and `mcp.ts`. Relative paths and `~` silently fail in some clients.
>    ```json
>    "command": "/absolute/path/to/node",
>    "args": ["--experimental-strip-types", "/absolute/path/to/opengame/mcp.ts"]
>    ```
> 2. **The node binary must be 22.18+.** If you use nvm, the `node` on your shell PATH can differ from the one your agent launches. Run `which node` with the right version active and paste that path.
> 3. **Restart the agent fully** after editing the config. In Claude Code, `/mcp` should then list the server.
> 4. **Check the tool names.** If you see `opendesign_*` tools rather than `openmotion_game_*`, it's working. Source checkouts default to Kernel v2. Add `"OPENDESIGN_MCP_KERNEL": "legacy"` under `env` only if your client needs the legacy names.
> 5. **Check `MOTION_DATA_DIR`.** It should be an absolute path outside the repo.
>
> If it still fails, posting your config (with keys removed) plus your OS and `node --version` would help the maintainers narrow it down.

Optional final line. Include it only if the forum's rules allow it and it's relevant:

> (Disclosure: I wrote an independent setup guide covering this and other errors. Happy to share it if useful, but everything needed to fix this is above.)
