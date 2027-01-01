# LLM API Prices — MCP server

Ask your AI assistant what a workload will cost on Claude, GPT or Gemini, and which model is cheapest, using
current list prices instead of whatever the model remembers from training.

- **3 tools:** `list_models` (prices per 1M input/output tokens), `estimate_cost` (one model, per request and in total),
  `compare_costs` (every model ranked for the same workload, cheapest first; filter by provider or size class).
- **Zero dependencies.** One file, Node 18+, stdio transport. Works with any MCP client (Claude Desktop, Claude Code,
  Cursor, VS Code, and others).
- **Prices stay current without updating the server.** It reads the public price list behind the free
  [LLM API Cost Calculator](https://pele360.github.io/opportunity-radar/llm-cost-calculator/)
  ([JSON](https://pele360.github.io/opportunity-radar/api/llm-prices.json), [API docs](https://pele360.github.io/opportunity-radar/api/)) at most every 6 hours and falls back to the
  snapshot bundled with it when offline. Every answer says the date the prices were checked against the providers'
  official pricing pages.
- **Announced price changes apply on their date.** When a provider has announced a new price (for example
  Gemini 3.8 Flash's move to $1.50/$7.50 on 2027-01-01), the list carries it as `scheduled_change`; until then answers
  mention it, and from that UTC date on every tool uses the new price, even from an old cached list or the bundled
  snapshot.
- Read-only. It sends no data anywhere; the only network request is a plain GET of the price list.
  Set `LLM_PRICES_OFFLINE=1` to use the bundled snapshot only.

## Install

**Claude Code (plugin, one step, no clone):**

```
/plugin install llm-prices --marketplace Pele360/opportunity-radar
```

On Claude Code versions before 2.1.275, run `/plugin marketplace add Pele360/opportunity-radar` first, then
`/plugin install llm-prices@pele360`. The plugin runs this same file with your local `node` (18+).

**Any other MCP client:** download this folder (or clone the repository) and point your client at `llm-prices-mcp.mjs`:

```bash
git clone --depth 1 https://github.com/Pele360/opportunity-radar.git
node opportunity-radar/mcp-server/llm-prices-mcp.mjs   # waits for an MCP client on stdin; Ctrl+C to stop
```

**Claude Desktop** (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "llm-prices": { "command": "node", "args": ["/full/path/to/opportunity-radar/mcp-server/llm-prices-mcp.mjs"] }
  }
}
```

**Claude Code without the plugin:** `claude mcp add llm-prices -- node /full/path/to/opportunity-radar/mcp-server/llm-prices-mcp.mjs`

An npm package (`npx -y llm-prices-mcp`) is planned.

## Example

> *"We send 30,000 support chats a month, about 2,000 tokens in and 300 out each. Which fast model is cheapest?"*

`compare_costs {"input_tokens": 2000, "output_tokens": 300, "requests": 30000, "size": "fast"}` returns every fast
model ranked by monthly cost, with the date the prices were checked.

## Notes

- Standard (non-batch, non-cached) list prices in USD. Batch, caching, long-context and regional prices differ:
  confirm on the official pages before you commit spend.
- Model ids look like `anthropic/claude-sonnet-5-5`; `estimate_cost` also accepts part of a name (`"sonnet"`) when it
  matches exactly one model.
- Test: `node test.mjs` (spawns the server and checks every tool, error path and the offline fallback).

More free tools: [Token Counter](https://pele360.github.io/opportunity-radar/token-counter/) ·
[Model Picker](https://pele360.github.io/opportunity-radar/model-picker/) ·
[AI Chatbot Cost Calculator](https://pele360.github.io/opportunity-radar/ai-chatbot-cost/) ·
[Opportunity Radar](https://pele360.github.io/opportunity-radar/).
Building with AI agents? The [Solo Business Skill Pack](https://htoomee.gumroad.com/l/leumxa) has 4 ready-to-use skills ($19).

## License

MIT (see [LICENSE](LICENSE)). Prices are list prices copied from the providers' official pages; check them before you rely on them.
