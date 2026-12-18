// Optional LLM for open questions (e.g. "do you have parking?"). It may only answer from the
// clinic profile; when the profile does not cover the question it must ask for a handoff.
// Enabled when ANTHROPIC_API_KEY is set. Uses the Anthropic Messages API over fetch.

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

function createLlm({ apiKey = process.env.ANTHROPIC_API_KEY, model = process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5', fetchImpl = globalThis.fetch } = {}) {
  if (!apiKey) return null;
  return {
    async answer(question, lang, clinic) {
      const messages = [{ role: 'user', content: question }];
      const data = await chat({ model, messages }, async () => {
        const res = await fetchImpl('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
          body: JSON.stringify({ model, max_tokens: 150, system: systemPrompt(clinic, lang), messages }),
          signal: AbortSignal.timeout(6000),
        });
        if (!res.ok) throw new Error(`anthropic ${res.status}`);
        return res.json();
      });
      const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join(' ').trim();
      if (!text || /HANDOFF/.test(text)) return { handoff: true };
      return { text };
    },
  };
}

module.exports = { createLlm, systemPrompt, clinicFacts };
