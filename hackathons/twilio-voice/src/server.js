// HTTP + WebSocket server for Twilio ConversationRelay.
//   POST /voice        Twilio voice webhook → TwiML that connects the call to ConversationRelay
//   WS   /relay        ConversationRelay WebSocket (setup / prompt / dtmf / interrupt → text / language / end)
//   POST /after-relay  <Connect action> callback: transfers to staff when the agent hands off
//   GET  /             live staff dashboard (bookings + recent calls), GET /api/bookings, /api/calls
const http = require('http');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const { loadClinic } = require('./clinic');
const { Book } = require('./booking');
const { Session } = require('./agent');
const { createLlm } = require('./llm');
const { dashboardHtml } = require('./dashboard');
const tracing = require('./tracing');

const LANG_CODES = { ar: process.env.AR_LANG_CODE || 'ar-SA', en: process.env.EN_LANG_CODE || 'en-US' };

const xmlEsc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function attrs(obj) {
  return Object.entries(obj).filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${k}="${xmlEsc(v)}"`).join(' ');
}

function voiceTwiml({ host, welcome, env = process.env }) {
  const langEl = (code, p) => `      <Language ${attrs({ code, ttsProvider: env[`${p}_TTS_PROVIDER`], voice: env[`${p}_VOICE`], transcriptionProvider: env[`${p}_STT_PROVIDER`], speechModel: env[`${p}_SPEECH_MODEL`] })}/>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect action="https://${host}/after-relay">
    <ConversationRelay ${attrs({
    url: `wss://${host}/relay`,
    welcomeGreeting: welcome,
    language: LANG_CODES.ar,
    ttsProvider: env.AR_TTS_PROVIDER,
    voice: env.AR_VOICE,
    transcriptionProvider: env.AR_STT_PROVIDER,
    interruptible: 'any',
    dtmfDetection: 'true',
  })}>
${langEl(LANG_CODES.ar, 'AR')}
${langEl(LANG_CODES.en, 'EN')}
    </ConversationRelay>
  </Connect>
</Response>`;
}

function afterRelayTwiml(form, env = process.env) {
  let data = {};
  try { data = JSON.parse(form.HandoffData || '{}'); } catch { data = {}; }
  const wantsHuman = ['caller_request', 'llm_unsure'].includes(data.reason);
  if (wantsHuman && env.STAFF_NUMBER) {
    return `<?xml version="1.0" encoding="UTF-8"?>\n<Response>\n  <Dial ${attrs({ callerId: env.TWILIO_NUMBER, timeout: 25 })}>${xmlEsc(env.STAFF_NUMBER)}</Dial>\n</Response>`;
  }
  if (wantsHuman) {
    const msg = data.lang === 'en' ? 'Our staff are busy right now. We will call you back shortly. Goodbye.' : 'الموظفين مشغولين حالياً، وبنتصل عليك قريب. مع السلامة.';
    return `<?xml version="1.0" encoding="UTF-8"?>\n<Response>\n  <Say ${attrs({ language: data.lang === 'en' ? LANG_CODES.en : LANG_CODES.ar })}>${xmlEsc(msg)}</Say>\n  <Hangup/>\n</Response>`;
  }
  return '<?xml version="1.0" encoding="UTF-8"?>\n<Response>\n  <Hangup/>\n</Response>';
}

// https://www.twilio.com/docs/usage/security#validating-requests
function validTwilioSignature(authToken, url, params, signature) {
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join('');
  const expected = crypto.createHmac('sha1', authToken).update(Buffer.from(data, 'utf8')).digest('base64');
  const a = Buffer.from(expected);
  const b = Buffer.from(String(signature || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 1e6) req.destroy(); });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

async function sendSms({ to, body }, env = process.env, fetchImpl = globalThis.fetch) {
  const { TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: token, TWILIO_NUMBER: from } = env;
  if (!sid || !token || !from) return { skipped: true };
  const res = await fetchImpl(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST',
    headers: { authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ To: to, From: from, Body: body }).toString(),
  });
  return { ok: res.ok, status: res.status };
}

// endDelay: ms to wait before ending the session so the last sentence is heard (≈380 ms per word).
function createApp({ clinic = loadClinic(), book, llm = createLlm(), env = process.env, now, log = console, SessionClass = Session,
  endDelay = (words) => Math.min(9000, 600 + words * 380) } = {}) {
  tracing.initTracing(env);
  const theBook = book || new Book(clinic, now ? { now } : {});
  const calls = []; // recent call summaries for the dashboard (newest first, capped)
  const smsEnabled = Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_NUMBER);

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const host = env.PUBLIC_HOST || req.headers.host;
    try {
      if (req.method === 'POST' && (url.pathname === '/voice' || url.pathname === '/after-relay')) {
        const form = Object.fromEntries(new URLSearchParams(await readBody(req)));
        if (env.TWILIO_AUTH_TOKEN && env.VALIDATE_SIGNATURE !== 'false'
          && !validTwilioSignature(env.TWILIO_AUTH_TOKEN, `https://${host}${url.pathname}${url.search}`, form, req.headers['x-twilio-signature'])) {
          res.writeHead(403); res.end('bad signature'); return;
        }
        const welcome = new Session({ clinic, book: theBook }).welcome();
        const xml = url.pathname === '/voice' ? voiceTwiml({ host, welcome, env }) : afterRelayTwiml(form, env);
        res.writeHead(200, { 'content-type': 'text/xml; charset=utf-8' });
        res.end(xml);
        return;
      }
      if (req.method === 'GET' && url.pathname === '/api/bookings') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify(theBook.items));
        return;
      }
      if (req.method === 'GET' && url.pathname === '/api/calls') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify(calls));
        return;
      }
      if (req.method === 'GET' && url.pathname === '/api/traces') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify(tracing.recentSpans().slice(-200)));
        return;
      }
      if (req.method === 'GET' && url.pathname === '/healthz') { res.writeHead(200); res.end('ok'); return; }
      if (req.method === 'GET' && url.pathname === '/') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end(dashboardHtml(clinic));
        return;
      }
      res.writeHead(404); res.end('not found');
    } catch (err) {
      log.error(err);
      res.writeHead(500); res.end('error');
    }
  });

  const wss = new WebSocketServer({ server, path: '/relay' });
  wss.on('connection', (ws) => {
    let session = null;
    let call = null;
    let queue = Promise.resolve(); // handle prompts strictly in order

    const send = (msg) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg)); };

    const deliver = async (out) => {
      if (out.switchLang) send({ type: 'language', ttsLanguage: LANG_CODES[out.lang], transcriptionLanguage: LANG_CODES[out.lang] });
      const text = out.replies.join(' ');
      if (text) send({ type: 'text', token: text, last: true, lang: LANG_CODES[out.lang], interruptible: true });
      for (const a of out.actions) {
        if (a.type === 'sms') sendSms(a, env).catch((e) => log.warn(`sms failed: ${e.message}`));
        if (a.type === 'log') log.warn(a.message);
      }
      if (call) { call.transcript = session.transcript; call.lang = session.lang; call.updatedAt = new Date().toISOString(); }
      if (out.end) {
        if (call) call.outcome = out.end.reason;
        // Let the final sentence play before the session ends.
        setTimeout(() => send({ type: 'end', handoffData: JSON.stringify({ ...out.end, lang: session.lang }) }), endDelay(text.split(/\s+/).length));
      }
    };

    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch { return; }
      queue = queue.then(async () => {
        if (msg.type === 'setup') {
          session = new SessionClass({ clinic, book: theBook, from: msg.from, callSid: msg.callSid, llm, smsEnabled });
          call = { callSid: msg.callSid, from: msg.from, startedAt: new Date().toISOString(), transcript: session.transcript, outcome: 'in-progress', lang: session.lang };
          calls.unshift(call);
          calls.splice(50);
          session.transcript.push({ who: 'agent', text: session.welcome(), at: new Date().toISOString() });
        } else if (!session) {
          // Messages before setup are ignored.
        } else if (msg.type === 'prompt' && msg.last !== false) {
          await deliver(await tracing.invokeAgent({ callSid: session.callSid, lang: session.lang, input: msg.voicePrompt },
            () => session.handle(msg.voicePrompt, { lang: msg.lang })));
        } else if (msg.type === 'dtmf') {
          await deliver(await tracing.invokeAgent({ callSid: session.callSid, lang: session.lang, input: `[keypad ${msg.digit}]` },
            () => session.dtmf(String(msg.digit))));
        } else if (msg.type === 'interrupt') {
          session.transcript.push({ who: 'system', text: `caller interrupted after: ${msg.utteranceUntilInterrupt || ''}`, at: new Date().toISOString() });
        } else if (msg.type === 'error') {
          log.warn(`ConversationRelay error: ${msg.description}`);
        }
      }).catch((err) => log.error(err));
    });
    ws.on('close', () => { if (call && call.outcome === 'in-progress') call.outcome = 'hung-up'; });
  });

  return { server, wss, book: theBook, calls };
}

if (require.main === module) {
  const port = Number(process.env.PORT || 8080);
  const { server } = createApp();
  for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => tracing.flush().finally(() => process.exit(0)));
  server.listen(port, () => console.log(`Clinic voice agent listening on :${port}. Twilio voice webhook: https://${process.env.PUBLIC_HOST || '<your-host>'}/voice`));
}

module.exports = { createApp, voiceTwiml, afterRelayTwiml, validTwilioSignature, sendSms };
