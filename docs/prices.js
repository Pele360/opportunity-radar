// Shared model price list for the free tools (calculator, token counter, model picker). Prices are USD per 1M tokens, standard tier.
// Checked 2026-12-13 against official pages: Anthropic pricing docs (all Claude rows); OpenAI developers pricing + model compare
// pages (all OpenAI rows; short context = prompts up to 272K tokens); Google:
// Re-checked 2026-12-15: Claude rows unchanged (Anthropic pricing docs); GPT-6.x rows unchanged and GPT-6.1 Terra added
// (USD 1/5, OpenAI pricing page + 'Introducing GPT-6.1 Terra', which calls it fast and efficient; no context tier stated);
// GPT-5.x rows not re-checked (not in the pricing page's standard table any more). Google: Gemini 4 Argon from ai.google.dev latest-model doc,
// Gemini 4 Carbon from Google's 2026-11-10 launch post (both USD 4/20 from 2026-12-01). Gemini 3.8 Flash checked 2026-12-13 on
// Google Cloud's Vertex AI pricing page (global endpoint): USD 0.75/3.75 through 2026-12-31, USD 1.50/7.50 from 2027-01-01
// (same for 3.6 and 3.7 Flash; 3.8 replaced the 3.6 row). Row updated on 2027-01-01. Gemini 4 Neon (USD 3/15, launched
// 2026-11-18, Google's mid-size model) and Gemini 4 Hydrogen (USD 1.50/7.50) added 2026-12-15 from the same Vertex AI page
// (global endpoint). Third-party trackers report Gemini 4 Argon retiring on 2026-12-15; Google's pages don't say so yet, so
// the row stays until an official source confirms. Every price is editable in the UI.
// Re-checked 2026-12-22: Claude rows unchanged; Claude Opus 5.6 (USD 4/20), Sonnet 5.6 (USD 2/10) and Mythos 5.2 (USD 8/40)
// added from Anthropic's pricing docs. GPT-6.x rows unchanged (OpenAI pricing page). Gemini 3.8 Flash, 4 Carbon, Neon and
// Hydrogen unchanged on Google's pricing page (Flash still doubles on 2027-01-01); Gemini 4 Argon not re-checked.
// size = the provider's own positioning of the model (flagship / balanced / fast); used by the model picker.
// AFTER EDITING: run `node tools/prerender/prerender.mjs` (copies the numbers into the tool pages' HTML for non-JS
// crawlers; the "Prerender check" workflow fails if you forget), `node tools/api/build-api.mjs` (public JSON price
// list + MCP server snapshot; also checked in CI) and `bash chrome-extension/build.sh`.
// next = a price change the provider has announced: { from: "YYYY-MM-DD" (UTC), input, output }. The web tools keep
// showing the current price; the JSON API publishes it as models[].scheduled_change and the MCP server switches to it
// by itself on that date (so stale snapshots stay right). When the date passes, move the new price into input/output
// and delete next.
// o200k = OpenAI model that tiktoken maps to the o200k_base encoding (GPT-5 family); only these rows get the exact count.
// Re-checked 2027-01-01: Gemini 3.8 Flash moved to its standard price USD 1.50/7.50 (Google Cloud's Vertex AI pricing page,
// global endpoint: "Starting January 1, 2027, standard pricing of $1.5 / $7.5 per 1M tokens"); next field removed.
// Other rows not re-checked on this date (monthly re-check due ~2027-01-11).
const PRICES_CHECKED = "2027-01-01";
const PRESETS = [
  { provider: "Anthropic", model: "Claude Fable 5.2", input: 8, output: 40, size: "flagship" },
  { provider: "Anthropic", model: "Claude Opus 5.5", input: 4, output: 20, size: "flagship" },
  { provider: "Anthropic", model: "Claude Sonnet 5.5", input: 2, output: 10, size: "balanced" },
  { provider: "Anthropic", model: "Claude Haiku 5.5 (prompts ≤100K tokens)", input: 0.1, output: 0.5, size: "fast" },
  { provider: "OpenAI", model: "GPT-6.3 Astra (prompts ≤272K tokens)", input: 8, output: 40, size: "flagship" },
  { provider: "OpenAI", model: "GPT-6.2 Sol (prompts ≤272K tokens)", input: 2, output: 10, size: "balanced" },
  { provider: "OpenAI", model: "GPT-6.1 Terra", input: 1, output: 5, size: "fast" },
  { provider: "OpenAI", model: "GPT-6 Luna (prompts ≤272K tokens)", input: 0.1, output: 0.5, size: "fast" },
  { provider: "OpenAI", model: "GPT-5.5 (prompts ≤272K tokens)", input: 5, output: 30, size: "flagship", o200k: true },
  { provider: "OpenAI", model: "GPT-5.4 (prompts ≤272K tokens)", input: 2.5, output: 15, size: "balanced", o200k: true },
  { provider: "OpenAI", model: "GPT-5.4 mini", input: 0.75, output: 4.5, size: "fast", o200k: true },
  { provider: "Google", model: "Gemini 4 Carbon", input: 4, output: 20, size: "flagship" },
  { provider: "Google", model: "Gemini 4 Argon", input: 4, output: 20, size: "flagship" },
  { provider: "Google", model: "Gemini 4 Neon", input: 3, output: 15, size: "balanced" },
  { provider: "Google", model: "Gemini 4 Hydrogen", input: 1.5, output: 7.5, size: "fast" },
  { provider: "Google", model: "Gemini 3.8 Flash", input: 1.5, output: 7.5, size: "fast" },
  // Added 2026-12-22 from Anthropic's pricing docs. Appended at the end so the pages' default preset indexes stay the same.
  { provider: "Anthropic", model: "Claude Opus 5.6", input: 4, output: 20, size: "flagship" },
  { provider: "Anthropic", model: "Claude Sonnet 5.6", input: 2, output: 10, size: "balanced" },
  { provider: "Anthropic", model: "Claude Mythos 5.2", input: 8, output: 40, size: "flagship" },
];
const SOURCES = [
  ["Anthropic", "https://platform.claude.com/docs/en/about-claude/pricing"],
  ["OpenAI", "https://developers.openai.com/api/docs/pricing"],
  ["Google", "https://ai.google.dev/gemini-api/docs/pricing"],
];
