// Shared model price list for the free tools (calculator, token counter, model picker). Prices are USD per 1M tokens, standard tier.
// Checked 2026-12-13 against official pages: Anthropic pricing docs (all Claude rows); OpenAI developers pricing + model compare
// pages (all OpenAI rows; short context = prompts up to 272K tokens); Google: Gemini 4 Argon from ai.google.dev latest-model doc,
// Gemini 4 Carbon from Google's 2026-11-10 launch post (both USD 4/20 from 2026-12-01). Gemini 3.6 Flash last checked 2026-12-11
// (Google's pricing page was not reachable from the 2026-12-13 run). Every price is editable in the UI.
// size = the provider's own positioning of the model (flagship / balanced / fast); used by the model picker.
// AFTER EDITING: run `node tools/prerender/prerender.mjs` (copies the numbers into the tool pages' HTML for non-JS
// crawlers; the "Prerender check" workflow fails if you forget) and `bash chrome-extension/build.sh`.
// o200k = OpenAI model that tiktoken maps to the o200k_base encoding (GPT-5 family); only these rows get the exact count.
const PRICES_CHECKED = "2026-12-13";
const PRESETS = [
  { provider: "Anthropic", model: "Claude Fable 5.2", input: 8, output: 40, size: "flagship" },
  { provider: "Anthropic", model: "Claude Opus 5.5", input: 4, output: 20, size: "flagship" },
  { provider: "Anthropic", model: "Claude Sonnet 5.5", input: 2, output: 10, size: "balanced" },
  { provider: "Anthropic", model: "Claude Haiku 5.5 (prompts ≤100K tokens)", input: 0.1, output: 0.5, size: "fast" },
  { provider: "OpenAI", model: "GPT-6.3 Astra (prompts ≤272K tokens)", input: 8, output: 40, size: "flagship" },
  { provider: "OpenAI", model: "GPT-6.2 Sol (prompts ≤272K tokens)", input: 2, output: 10, size: "balanced" },
  { provider: "OpenAI", model: "GPT-6 Luna (prompts ≤272K tokens)", input: 0.1, output: 0.5, size: "fast" },
  { provider: "OpenAI", model: "GPT-5.5 (prompts ≤272K tokens)", input: 5, output: 30, size: "flagship", o200k: true },
  { provider: "OpenAI", model: "GPT-5.4 (prompts ≤272K tokens)", input: 2.5, output: 15, size: "balanced", o200k: true },
  { provider: "OpenAI", model: "GPT-5.4 mini", input: 0.75, output: 4.5, size: "fast", o200k: true },
  { provider: "Google", model: "Gemini 4 Carbon", input: 4, output: 20, size: "flagship" },
  { provider: "Google", model: "Gemini 4 Argon", input: 4, output: 20, size: "flagship" },
  { provider: "Google", model: "Gemini 3.6 Flash", input: 0.75, output: 3.75, size: "fast" },
];
const SOURCES = [
  ["Anthropic", "https://platform.claude.com/docs/en/about-claude/pricing"],
  ["OpenAI", "https://developers.openai.com/api/docs/pricing"],
  ["Google", "https://ai.google.dev/gemini-api/docs/pricing"],
];
