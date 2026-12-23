// Agent tracing (Sentry AI Agent monitoring conventions: gen_ai.invoke_agent, gen_ai.chat,
// gen_ai.execute_tool). With SENTRY_DSN set, spans go to Sentry. Without it, spans are kept in
// memory (last 500) so tests and the local dashboard can show the same trace tree.
//
// Caller speech and replies are only attached when SENTRY_RECORD_MESSAGES=true, because a
// clinic call can contain names and health details.

const AGENT_NAME = 'Nakheel Voice Desk';

let sentry = null;
let recordMessages = false;
let currentCall = null; // in-memory mode only: conversation id for the turn being recorded
const recorded = [];
const stack = [];
let nextId = 1;

function initTracing(env = process.env, sentryOptions = {}) {
  recordMessages = env.SENTRY_RECORD_MESSAGES === 'true';
  if (env.SENTRY_DSN && !sentry) {
    sentry = require('@sentry/node');
    sentry.init({
      dsn: env.SENTRY_DSN,
      environment: env.SENTRY_ENVIRONMENT || 'demo',
      tracesSampleRate: 1.0,
      sendDefaultPii: false,
      ...sentryOptions,
    });
  }
  return { sentry: Boolean(sentry), recordMessages };
}

function recordingSpan(opts) {
  const span = {
    id: nextId++,
    parentId: stack.length ? stack[stack.length - 1].id : null,
    op: opts.op,
    name: opts.name,
    attributes: { ...(currentCall ? { 'gen_ai.conversation.id': currentCall } : {}), ...(opts.attributes || {}) },
    status: 'ok',
    startMs: Date.now(),
    endMs: null,
    setAttribute(k, v) { this.attributes[k] = v; },
    setAttributes(o) { Object.assign(this.attributes, o); },
    setStatus(s) { this.status = s && s.code === 2 ? 'error' : 'ok'; },
  };
  return span;
}

function finish(span) {
  span.endMs = Date.now();
  stack.splice(stack.indexOf(span), 1);
  const { setAttribute, setAttributes, setStatus, ...plain } = span;
  recorded.push(plain);
  if (recorded.length > 500) recorded.shift();
}

// Works for sync and async callbacks, like Sentry.startSpan.
function startSpan(opts, fn) {
  if (sentry) return sentry.startSpan(opts, fn);
  const span = recordingSpan(opts);
  stack.push(span);
  let out;
  try {
    out = fn(span);
  } catch (err) {
    span.setStatus({ code: 2 });
    finish(span);
    throw err;
  }
  if (out && typeof out.then === 'function') {
    return out.then((v) => { finish(span); return v; }, (e) => { span.setStatus({ code: 2 }); finish(span); throw e; });
  }
  finish(span);
  return out;
}

// Sentry message format: [{ role, parts: [{ type: 'text', content }] }]
const textMessage = (role, content) => ({ role, parts: [{ type: 'text', content: String(content) }] });

// One phone call = one trace and one conversation. Each caller turn runs in its own isolation scope
// that carries the call's trace and conversation id, so tool and model spans inherit both.
const callTraces = new Map();
function inCall(callSid, fn) {
  if (!sentry) {
    const previous = currentCall;
    currentCall = callSid;
    return Promise.resolve(fn()).finally(() => { currentCall = previous; });
  }
  return sentry.withIsolationScope(() => {
    sentry.setConversationId(callSid);
    const known = callTraces.get(callSid);
    if (known) return sentry.continueTrace(known, fn);
    // First turn: open the call's own trace with a short root span that every turn hangs from.
    const headers = sentry.startNewTrace(() => sentry.startSpan({ op: 'voice.call', name: 'incoming call' }, () => sentry.getTraceData()));
    callTraces.set(callSid, { sentryTrace: headers['sentry-trace'], baggage: headers.baggage });
    if (callTraces.size > 500) callTraces.delete(callTraces.keys().next().value);
    return sentry.continueTrace(callTraces.get(callSid), fn);
  });
}

function invokeAgent(turn, fn) {
  return inCall(turn.callSid || 'unknown', () => invokeAgentSpan(turn, fn));
}

function invokeAgentSpan({ callSid, lang, input }, fn) {
  const attributes = {
    'gen_ai.operation.name': 'invoke_agent',
    'gen_ai.agent.name': AGENT_NAME,
    'gen_ai.conversation.id': callSid || 'unknown',
    'caller.language': lang,
  };
  if (recordMessages && input) attributes['gen_ai.input.messages'] = JSON.stringify([textMessage('user', input)]);
  return startSpan({ op: 'gen_ai.invoke_agent', name: `invoke_agent ${AGENT_NAME}`, attributes }, async (span) => {
    const out = await fn(span);
    span.setAttributes({
      'agent.intent': out.intent || 'unknown',
      'agent.stage': out.stage || 'idle',
      'agent.ended': out.end ? out.end.reason : 'no',
      'agent.language_switched': Boolean(out.switchLang),
    });
    // Caller turns in a row that did not move the booking forward.
    if (out.stuckTurns !== undefined) span.setAttribute('agent.stuck_turns', out.stuckTurns);
    if (recordMessages) span.setAttribute('gen_ai.output.messages', JSON.stringify([textMessage('assistant', out.replies.join(' '))]));
    return out;
  });
}

// A tool the agent calls (find_slots, book_appointment, ...). Sync or async.
function executeTool(name, args, fn, description) {
  return startSpan({
    op: 'gen_ai.execute_tool',
    name: `execute_tool ${name}`,
    attributes: {
      'gen_ai.operation.name': 'execute_tool',
      'gen_ai.agent.name': AGENT_NAME,
      'gen_ai.tool.name': name,
      ...(description ? { 'gen_ai.tool.description': description } : {}),
      'gen_ai.tool.call.arguments': JSON.stringify(redact(args)),
    },
  }, (span) => {
    const done = (result) => {
      span.setAttribute('gen_ai.tool.call.result', JSON.stringify(redact(result)).slice(0, 1000));
      if (result && result.ok === false) { span.setStatus({ code: 2, message: 'internal_error' }); span.setAttribute('error.type', result.reason || 'ToolFailed'); }
      return result;
    };
    const out = fn();
    return out && typeof out.then === 'function' ? out.then(done) : done(out);
  });
}

function chat({ model, provider = 'anthropic', messages }, fn) {
  const attributes = {
    'gen_ai.operation.name': 'chat',
    'gen_ai.request.model': model,
    'gen_ai.provider.name': provider,
    'gen_ai.agent.name': AGENT_NAME,
  };
  if (recordMessages && messages) attributes['gen_ai.input.messages'] = JSON.stringify(messages.map((m) => textMessage(m.role, m.content)));
  return startSpan({ op: 'gen_ai.chat', name: `chat ${model}`, attributes }, async (span) => {
    const res = await fn();
    span.setAttributes({
      'gen_ai.response.model': res.model || model,
      'gen_ai.usage.input_tokens': res.usage?.input_tokens ?? 0,
      'gen_ai.usage.output_tokens': res.usage?.output_tokens ?? 0,
      'gen_ai.usage.total_tokens': (res.usage?.input_tokens ?? 0) + (res.usage?.output_tokens ?? 0),
    });
    if (recordMessages && res.text) span.setAttribute('gen_ai.output.messages', JSON.stringify([textMessage('assistant', res.text)]));
    if (res.usage?.cache_read_input_tokens) span.setAttribute('gen_ai.usage.cache_read.input_tokens', res.usage.cache_read_input_tokens);
    return res;
  });
}

// Phone numbers and patient names never leave the server in tool spans.
function redact(v) {
  if (v === null || v === undefined) return v;
  if (Array.isArray(v)) return v.map(redact);
  if (typeof v === 'object') {
    const o = {};
    for (const [k, x] of Object.entries(v)) {
      if (['phone', 'from', 'to', 'name', 'callSid'].includes(k)) o[k] = x ? '[redacted]' : x;
      else o[k] = redact(x);
    }
    return o;
  }
  return v;
}

function recentSpans() { return recorded.slice(); }
function clearSpans() { recorded.length = 0; }
async function flush(ms = 2000) { if (sentry) await sentry.flush(ms); }

module.exports = { initTracing, startSpan, invokeAgent, executeTool, chat, recentSpans, clearSpans, flush, redact, AGENT_NAME };
