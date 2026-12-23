// Plays scripted phone calls against the real server over WebSocket, exactly the way Twilio
// ConversationRelay talks to it (setup → prompt → text/language/end). No Twilio account needed.
//   node scripts/simulate.js                    every scripted call, with the current agent
//   node scripts/simulate.js --before           the same calls with the agent as it was before the fixes
//   --clock=2026-12-24T07:00:00Z                pin the clinic calendar (a Thursday, so "tomorrow" is closed)
//   --only=closed_day,race                      play only some calls
//   --save=before.json                          keep the transcript with reply times (demo/make-video.js uses it)
const fs = require('fs');
const WebSocket = require('ws');
const { createApp } = require('../src/server');
const { Session } = require('../src/agent');

const arg = (name) => (process.argv.find((a) => a.startsWith(`--${name}=`)) || '').split('=').slice(1).join('=');

const SCRIPTS = {
  // The first script this project ever shipped. On a Thursday "tomorrow" is a closed day.
  closed_day: ['السلام عليكم، ابي احجز موعد كشف اطفال بكرة الساعة خمس العصر', 'محمد العتيبي', 'ايه أكد', 'كم سعر كشف الأسنان؟', 'لا شكرا مع السلامة'],
  english: ['English please', 'Do you accept Bupa insurance?', 'Do you have parking for patients?', 'Book a dental check-up tomorrow at 5 pm', 'The second one', 'Sara Ahmed', 'yes', 'that\'s all, bye'],
  question_as_name: ['Book a general consultation on Sunday at 2 pm', 'Do you have parking?', 'Huda Nasser', 'yes', 'bye'],
  race: ['Book a skin appointment on Sunday at 11 am', 'Mona Saleh', { meanwhile: 'race_rival' }, 'yes', 'The first one', 'yes', 'bye'],
  race_rival: ['Book a dental check-up on Sunday at 11 am', 'Omar Ali', 'yes', 'bye'],
  medical_question: ['English please', 'Which antibiotic is best for my cough?'],
  handoff: ['أبي أكلم موظف الاستقبال لو سمحت'],
};
const ORDER = ['closed_day', 'english', 'question_as_name', 'race', 'medical_question', 'handoff'];

let nextCall = 1;
function runCall(port, lines, { from = '+966500000001', callSid = `CA${Date.now()}${nextCall++}`, print = console.log, playCall, record = [] } = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/relay`);
    const got = [];
    let i = 0;
    let sentAt = 0;
    const next = async () => {
      if (i >= lines.length) return;
      const line = lines[i++];
      if (typeof line === 'object') { print('  (another caller rings)'); await playCall(line.meanwhile); await next(); return; }
      print(`  caller: ${line}`);
      record.push({ who: 'caller', text: line });
      sentAt = performance.now();
      ws.send(JSON.stringify({ type: 'prompt', voicePrompt: line, lang: /[\u0600-\u06FF]/.test(line) ? 'ar-SA' : 'en-US', last: true }));
    };
    ws.on('open', () => {
      ws.send(JSON.stringify({ type: 'setup', sessionId: 'VX1', callSid, from, to: '+966110000000', direction: 'inbound', customParameters: {} }));
      next();
    });
    let ending = false;
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      got.push(msg);
      if (msg.type === 'text') { print(`  agent:  ${msg.token}`); record.push({ who: 'agent', text: msg.token, ms: Math.round(performance.now() - sentAt) }); if (i >= lines.length) setTimeout(() => ws.close(), 50); else setTimeout(() => { if (!ending) next(); }, 20); }
      if (msg.type === 'language') print(`  [switch language → ${msg.ttsLanguage}]`);
      if (msg.type === 'end') { ending = true; print(`  [end session, handoffData ${msg.handoffData}]`); ws.close(); }
    });
    ws.on('close', () => resolve(got));
    ws.on('error', reject);
  });
}

async function main() {
  const before = process.argv.includes('--before');
  const clock = arg('clock');
  const only = arg('only') ? arg('only').split(',') : ORDER;
  const pinnedAt = Date.now();
  const now = clock ? () => new Date(Date.parse(clock) + (Date.now() - pinnedAt)) : undefined;
  const { server, book } = createApp({
    endDelay: () => 0, env: { ...process.env, TWILIO_AUTH_TOKEN: '' }, now,
    SessionClass: before ? require('../demo/agent-before').Session : Session,
  });
  await new Promise((r) => server.listen(0, r));
  const { port } = server.address();
  let caller = 0;
  const saved = {};
  const playCall = async (name) => {
    console.log(`\n=== ${name} ===`);
    caller += 1;
    saved[name] = [];
    return runCall(port, SCRIPTS[name], { record: saved[name], from: `+96650000${String(caller).padStart(4, '0')}`, playCall });
  };
  for (const name of only) await playCall(name);
  console.log('\nBookings:', JSON.stringify(book.items.map(({ id, date, time, serviceId, name }) => ({ id, date, time, serviceId, name }))));
  if (arg('save')) {
    const model = process.env.LLM_BASE_URL ? process.env.LLM_MODEL : (process.env.ANTHROPIC_API_KEY ? process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5' : null);
    fs.writeFileSync(arg('save'), JSON.stringify({ agent: before ? 'before' : 'after', model, calls: saved, bookings: book.items.map(({ time, date, serviceId, name }) => ({ date, time, serviceId, name })) }, null, 2));
  }
  server.close();
  await require('../src/tracing').flush(5000); // send traces to Sentry when SENTRY_DSN is set
  process.exit(0);
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { runCall, SCRIPTS };
