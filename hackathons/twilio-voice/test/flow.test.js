// Mid-booking behaviour: the two bugs found by replaying the scripted calls, and the trace shape itself.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const zlib = require('node:zlib');
const { spawn } = require('node:child_process');
const path = require('node:path');
const tracing = require('../src/tracing');
const { createLlm } = require('../src/llm');
const { DEFAULT_CLINIC } = require('../src/clinic');
const { Book } = require('../src/booking');
const { Session } = require('../src/agent');

const THURSDAY = new Date('2026-12-24T07:00:00Z'); // 10:00 in Riyadh; the clinic is closed on Friday
const session = (opts = {}) => new Session({ clinic: DEFAULT_CLINIC, book: new Book(DEFAULT_CLINIC, { file: null, now: () => THURSDAY }), from: '+966500000001', callSid: 'CAtest', lang: 'en', ...opts });
const say = async (s, lines) => { let out; for (const l of lines) out = await s.handle(l); return out; };

test('closed day: keeps the time the caller asked for', async () => {
  const out = await session().handle('book a dental check-up tomorrow at 5 pm');
  assert.match(out.replies.join(' '), /closed tomorrow/);
  assert.match(out.replies.join(' '), /Saturday I have 4:30 PM, 5 PM or 5:30 PM/);
});

test('a price question in the middle of a booking is answered, then the booking goes on', async () => {
  const s = session();
  const out = await say(s, ['book a dental check-up tomorrow at 5 pm', 'how much is a skin consultation?']);
  assert.match(out.replies[0], /250 riyals/);
  assert.match(out.replies[1], /Which time suits you/);
  assert.equal(s.stage, 'book_time');
});

test('goodbye ends the call in the middle of a booking, and nothing is booked', async () => {
  const s = session({ lang: 'ar' });
  const out = await say(s, ['ابي احجز موعد كشف اطفال بكرة الساعة خمس العصر', 'لا شكرا مع السلامة']);
  assert.equal(out.end.reason, 'completed');
  assert.equal(s.book.items.length, 0);
});

test('a question is never taken as the patient name', async () => {
  const s = session({ llm: { answer: async () => ({ text: 'Yes, there is free parking.' }) } });
  const out = await say(s, ['book general on Sunday at 2 pm', 'Do you have parking?']);
  assert.match(out.replies[0], /free parking/);
  assert.match(out.replies[1], /patient's name/);
  await say(s, ['Huda Nasser', 'yes']);
  assert.equal(s.book.items[0].name, 'Huda Nasser');
});

test('a question without a model still does not become a name', async () => {
  const s = session();
  const out = await say(s, ['book general on Sunday at 2 pm', 'do you have parking']);
  assert.match(out.replies[0], /patient's name/);
});

test('a caller who is not getting anywhere is told how to go on, then handed to staff', async () => {
  const s = session();
  tracing.clearSpans();
  await say(s, ['book a dental check-up tomorrow at 5 pm', 'hmm hmm']);
  assert.match((await s.handle('hmm hmm')).replies[0], /staff/);
  const out = await s.handle('hmm hmm');
  assert.equal(out.end.cause, 'no_progress');
  assert.equal(out.stuckTurns, 3);
  const free = tracing.recentSpans().filter((x) => x.name === 'execute_tool find_free_slots');
  assert.equal(free.length, 1, 'slots are looked up once, not on every turn');
});

test('open-weight model through an OpenAI-compatible server: text and token usage', async () => {
  tracing.clearSpans();
  let sent;
  const fetchImpl = async (url, req) => { sent = { url, body: JSON.parse(req.body) }; return { ok: true, json: async () => ({ model: 'm', choices: [{ message: { content: 'Yes.' } }], usage: { prompt_tokens: 300, completion_tokens: 3 } }) }; };
  const llm = createLlm({ env: {}, baseUrl: 'http://x/v1/', model: 'm', fetchImpl });
  assert.deepEqual(await llm.answer('parking?', 'en', DEFAULT_CLINIC), { text: 'Yes.' });
  assert.equal(sent.url, 'http://x/v1/chat/completions');
  assert.equal(sent.body.messages[0].role, 'system');
  const [span] = tracing.recentSpans();
  assert.equal(span.attributes['gen_ai.usage.input_tokens'], 300);
  assert.equal(span.attributes['gen_ai.usage.output_tokens'], 3);
});

test('in-memory spans carry the conversation id on tools too', async () => {
  tracing.clearSpans();
  const s = session();
  await tracing.invokeAgent({ callSid: 'CA9', lang: 'en', input: 'x' }, () => s.handle('book general on Sunday at 2 pm'));
  assert.ok(tracing.recentSpans().every((x) => x.attributes['gen_ai.conversation.id'] === 'CA9'));
});

test('what Sentry receives: one trace per call, a real root span, conversation id on every agent span', async () => {
  const spans = [];
  const ingest = http.createServer((q, r) => {
    const c = [];
    q.on('data', (d) => c.push(d));
    q.on('end', () => {
      let b = Buffer.concat(c);
      if (q.headers['content-encoding'] === 'gzip') b = zlib.gunzipSync(b);
      for (const line of b.toString('utf8').split('\n')) { try { const o = JSON.parse(line); if (Array.isArray(o.items)) spans.push(...o.items); } catch { /* not a JSON line */ } }
      r.writeHead(200, { 'content-type': 'application/json' }); r.end('{}');
    });
  });
  await new Promise((r) => ingest.listen(0, '127.0.0.1', r));
  const child = spawn(process.execPath, ['scripts/simulate.js', '--clock=2026-12-24T07:00:00Z', '--only=race,handoff'], {
    cwd: path.join(__dirname, '..'),
    env: { PATH: process.env.PATH, NO_PROXY: '127.0.0.1', SENTRY_DSN: `http://pub@127.0.0.1:${ingest.address().port}/1` },
  });
  await new Promise((r) => child.on('close', r));
  ingest.close();
  const agent = spans.filter((s) => (s.attributes['sentry.op']?.value || '').startsWith('gen_ai.'));
  assert.ok(agent.length > 10);
  assert.ok(agent.every((s) => s.attributes['gen_ai.conversation.id']?.value));
  assert.equal(new Set(spans.map((s) => s.trace_id)).size, 3, 'three calls, three traces');
  const ids = new Set(spans.map((s) => s.span_id));
  assert.ok(spans.every((s) => !s.parent_span_id || ids.has(s.parent_span_id)), 'no span points at a missing parent');
  assert.ok(!JSON.stringify(spans).includes('Mona'), 'names stay out unless recording is switched on');
  assert.equal(spans.filter((s) => s.attributes['error.type']?.value === 'unavailable').length, 1);
});
