// Optional LLM for open questions (e.g. "do you have parking?"). It may only answer from the
// clinic profile; when the profile does not cover the question it must ask for a handoff.
// Enabled when LLM_BASE_URL or ANTHROPIC_API_KEY is set.

const { chat } = require('./tracing');

function clinicFacts(c) {
  const hours = Object.entries(c.hours).map(([d, h]) => `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]}: ${h ? `${h[0]}:00-${h[1]}:00` : 'closed'}`).join('; ');
  return [
    `Clinic: ${c.name.en} / ${c.name.ar}`,
    `Address: ${c.address.en}`,
    `Hours: ${hours}`,
    `Services and prices (${c.currency.en}): ${c.services.map((s) => `${s.en} ${s.price}`).join('; ')}`,
    `Insurance accepted: ${c.insurance.en}`,
    ...(c.extraFacts || []),
  ].join('\n');
}

function systemPrompt(c, lang) {
  return `You are the phone receptionist of a medical clinic. Reply in ${lang === 'ar' ? 'Saudi Arabic (polite, short)' : 'English'}.
Use ONLY these facts:
${clinicFacts(c)}
Rules: at most two short sentences, no lists, no markdown, nothing that sounds odd when spoken aloud.
Never give medical advice, diagnoses or medication guidance. Never invent facts, prices or times.
If the facts do not answer the question, or the caller needs medical advice, reply exactly: HANDOFF`;
}

// Two back ends, same interface: any OpenAI-compatible server (LLM_BASE_URL, e.g. an open-weight
// model on Ollama) or the Anthropic API (ANTHROPIC_API_KEY).
async function callOpenAiCompatible({ baseUrl, model, system, messages, timeoutMs, fetchImpl }) {
  const res = await fetchImpl(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model, max_tokens: 150, temperature: 0, messages: [{ role: 'system', content: system }, ...messages] }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`llm ${res.status}`);
  const data = await res.json();
  return {
    model: data.model || model,
    text: (data.choices?.[0]?.message?.content || '').trim(),
    usage: { input_tokens: data.usage?.prompt_tokens, output_tokens: data.usage?.completion_tokens },
  };
}

async function callAnthropic({ apiKey, model, system, messages, timeoutMs, fetchImpl }) {
  const res = await fetchImpl('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model, max_tokens: 150, system, messages }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`anthropic ${res.status}`);
  const data = await res.json();
  return { model: data.model, usage: data.usage, text: (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join(' ').trim() };
}

function createLlm({ env = process.env, apiKey = env.ANTHROPIC_API_KEY, baseUrl = env.LLM_BASE_URL,
  model = baseUrl ? env.LLM_MODEL : (env.ANTHROPIC_MODEL || 'claude-haiku-5-5'),
  timeoutMs = Number(env.LLM_TIMEOUT_MS || 6000), fetchImpl = globalThis.fetch } = {}) {
  if (!apiKey && !baseUrl) return null;
  if (!model) throw new Error('LLM_BASE_URL needs LLM_MODEL');
  return {
    async answer(question, lang, clinic) {
      const messages = [{ role: 'user', content: question }];
      const system = systemPrompt(clinic, lang);
      const provider = baseUrl ? (env.LLM_PROVIDER || 'ollama') : 'anthropic';
      const { text } = await chat({ model, provider, messages }, () => (baseUrl
        ? callOpenAiCompatible({ baseUrl, model, system, messages, timeoutMs, fetchImpl })
        : callAnthropic({ apiKey, model, system, messages, timeoutMs, fetchImpl })));
      if (!text || /HANDOFF/.test(text)) return { handoff: true };
      return { text };
    },
  };
}

module.exports = { createLlm, systemPrompt, clinicFacts };
