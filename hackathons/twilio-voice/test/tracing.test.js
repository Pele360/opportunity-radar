const test = require('node:test');
const assert = require('node:assert/strict');
const tracing = require('../src/tracing');
const { createLlm } = require('../src/llm');
const { makeSession } = require('./helpers');

const byOp = (spans, op) => spans.filter((s) => s.op === op);

test('a booking turn records invoke_agent with tool spans under it, with no phone or name in them', async () => {
  tracing.initTracing({});
  tracing.clearSpans();
  const s = makeSession({ lang: 'en' });
  for (const line of ['book a dental check-up tomorrow at 4 pm', 'Sara Ahmed', 'yes']) {
    await tracing.invokeAgent({ callSid: 'CA1', lang: s.lang, input: line }, () => s.handle(line));
  }
  const spans = tracing.recentSpans();
  const agents = byOp(spans, 'gen_ai.invoke_agent');
  assert.equal(agents.length, 3);
  assert.equal(agents[0].name, 'invoke_agent Nakheel Voice Desk');
  assert.equal(agents[0].attributes['gen_ai.operation.name'], 'invoke_agent');
  assert.equal(agents[0].attributes['agent.intent'], 'book');
  assert.equal(agents[0].attributes['gen_ai.input.messages'], undefined, 'speech is not recorded by default');
  const tools = byOp(spans, 'gen_ai.execute_tool');
  const bookSpan = tools.find((t) => t.attributes['gen_ai.tool.name'] === 'book_appointment');
  assert.ok(bookSpan);
  assert.equal(bookSpan.parentId, agents[2].id, 'tool span is a child of the turn that called it');
  assert.equal(bookSpan.status, 'ok');
  const args = JSON.parse(bookSpan.attributes['gen_ai.tool.call.arguments']);
  assert.equal(args.phone, '[redacted]');
  assert.equal(args.name, '[redacted]');
  assert.ok(tools.some((t) => t.attributes['gen_ai.tool.name'] === 'find_free_slots'));
});

test('a failed booking marks the tool span as an error', async () => {
  tracing.clearSpans();
  const s = makeSession({ lang: 'en' });
  await s.handle('book general tomorrow at 11 am');
  await s.handle('John');
  s.book.book({ date: '2027-01-11', minutes: 660, serviceId: 'general', name: 'x', lang: 'en' }); // someone else takes it
  const out = await s.handle('yes');
  assert.match(out.replies[0], /isn't available/);
  const failed = byOp(tracing.recentSpans(), 'gen_ai.execute_tool').find((t) => t.attributes['gen_ai.tool.name'] === 'book_appointment');
  assert.equal(failed.status, 'error');
  assert.equal(failed.attributes['error.type'], 'unavailable');
});

test('LLM calls record a chat span with token usage, and messages only when allowed', async () => {
  tracing.initTracing({ SENTRY_RECORD_MESSAGES: 'true' });
  tracing.clearSpans();
  const fetchImpl = async () => ({ ok: true, json: async () => ({ model: 'claude-haiku-5-5', content: [{ type: 'text', text: 'Yes, there is free parking.' }], usage: { input_tokens: 412, output_tokens: 9 } }) });
  const llm = createLlm({ apiKey: 'k', fetchImpl });
  const s = makeSession({ lang: 'en', llm });
  await tracing.invokeAgent({ callSid: 'CA2', lang: 'en', input: 'parking?' }, () => s.handle('do you have parking?'));
  const [chat] = byOp(tracing.recentSpans(), 'gen_ai.chat');
  assert.equal(chat.name, 'chat claude-haiku-5-5');
  assert.equal(chat.attributes['gen_ai.usage.input_tokens'], 412);
  assert.equal(chat.attributes['gen_ai.usage.output_tokens'], 9);
  assert.equal(chat.attributes['gen_ai.provider.name'], 'anthropic');
  const [agent] = byOp(tracing.recentSpans(), 'gen_ai.invoke_agent');
  assert.equal(chat.parentId, agent.id);
  assert.match(agent.attributes['gen_ai.output.messages'], /free parking/);
  tracing.initTracing({});
});

test('emergencies and handoffs show up as tool calls', async () => {
  tracing.clearSpans();
  const s = makeSession({ lang: 'en' });
  await s.handle('my father has chest pain');
  const names = byOp(tracing.recentSpans(), 'gen_ai.execute_tool').map((t) => t.attributes['gen_ai.tool.name']);
  assert.deepEqual(names, ['escalate_emergency']);
});
