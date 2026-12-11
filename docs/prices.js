// Shared model price list for the free tools (calculator, token counter). Prices are USD per 1M tokens, standard tier, checked 2026-12-11
// against each provider's official pricing page. Every price is editable in the UI.
const PRICES_CHECKED = "2026-12-11";
const PRESETS = [
  { provider: "Anthropic", model: "Claude Fable 5.2", input: 8, output: 40 },
  { provider: "Anthropic", model: "Claude Opus 5.5", input: 4, output: 20 },
  { provider: "Anthropic", model: "Claude Sonnet 5.5", input: 2, output: 10 },
  { provider: "Anthropic", model: "Claude Haiku 5.5 (prompts ≤100K tokens)", input: 0.1, output: 0.5 },
  { provider: "OpenAI", model: "GPT-5.5 (<270K context)", input: 5, output: 30 },
  { provider: "OpenAI", model: "GPT-5.4 (<270K context)", input: 2.5, output: 15 },
  { provider: "OpenAI", model: "GPT-5.4 mini (<270K context)", input: 0.75, output: 4.5 },
  { provider: "Google", model: "Gemini 3.6 Flash", input: 0.75, output: 3.75 },
];
const SOURCES = [
  ["Anthropic", "https://platform.claude.com/docs/en/about-claude/pricing"],
  ["OpenAI", "https://openai.com/api/pricing/"],
  ["Google", "https://ai.google.dev/gemini-api/docs/pricing"],
];
