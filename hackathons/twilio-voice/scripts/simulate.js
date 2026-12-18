// Plays a scripted phone call against the real server over WebSocket, exactly the way Twilio
// ConversationRelay talks to it (setup → prompt → text/language/end). No Twilio account needed.
//   node scripts/simulate.js            Arabic call, then an English call, then a handoff
const WebSocket = require('ws');
const { createApp } = require('../src/server');

const SCRIPTS = {
  arabic: ['السلام عليكم، ابي احجز موعد كشف اطفال بكرة الساعة خمس العصر', 'محمد العتيبي', 'ايه أكد', 'كم سعر كشف الأسنان؟', 'لا شكرا مع السلامة'],
  english: ['English please', 'Do you accept Bupa insurance?', 'Do you have parking for patients?', 'Book a dental check-up tomorrow at 5 pm', 'The second one', 'Sara Ahmed', 'yes', 'that\'s all, bye'],
  handoff: ['أبي أكلم موظف الاستقبال لو سمحت'],
};

function runCall(port, lines, { from = '+966500000001', callSid = `CA${Date.now()}`, print = console.log } = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/relay`);
    const got = [];
    let i = 0;
    const next = () => {
      if (i >= lines.length) return;
      const line = lines[i++];
      print(`  caller: ${line}`);
      ws.send(JSON.stringify({ type: 'prompt', voicePrompt: line, lang: /[\u0600-\u06FF]/.test(line) ? 'ar-SA' : 'en-US', last: true }));
    };
    ws.on('open', () => {
      ws.send(JSON.stringify({ type: 'setup', sessionId: 'VX1', callSid, from, to: '+966110000000', direction: 'inbound', customParameters: {} }));
      next();
    });
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      got.push(msg);
      if (msg.type === 'text') { print(`  agent:  ${msg.token}`); if (i >= lines.length) setTimeout(() => ws.close(), 50); else next(); }
      if (msg.type === 'language') print(`  [switch language → ${msg.ttsLanguage}]`);
      if (msg.type === 'end') { print(`  [end session, handoffData ${msg.handoffData}]`); ws.close(); }
    });
    ws.on('close', () => resolve(got));
    ws.on('error', reject);
  });
}

async function main() {
  const { server, book } = createApp({ endDelay: () => 0, env: { ...process.env, TWILIO_AUTH_TOKEN: '' } });
  await new Promise((r) => server.listen(0, r));
  const { port } = server.address();
  for (const [name, lines] of Object.entries(SCRIPTS)) {
    console.log(`\n=== ${name} call ===`);
    await runCall(port, lines, { from: name === 'english' ? '+966500000002' : '+966500000001' });
  }
  console.log('\nBookings:', JSON.stringify(book.items.map(({ id, date, time, serviceId, name }) => ({ id, date, time, serviceId, name }))));
  server.close();
  await require('../src/tracing').flush(5000); // send traces to Sentry when SENTRY_DSN is set
  process.exit(0);
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { runCall, SCRIPTS };
