// Plays three calls from the same number plus a front-desk note, printing what the agent says and
// what shared memory holds. No Twilio or Meko account needed (set MEKO_BASE_URL to use a real engine).
const { CallerMemory, storeFromEnv } = require('../src/memory');
const { RememberingSession } = require('../src/rememberingSession');
const { DEFAULT_CLINIC } = require('../../twilio-voice/src/clinic');
const { Book } = require('../../twilio-voice/src/booking');

const now = () => new Date('2027-01-10T07:00:00Z');
const memory = new CallerMemory({ store: storeFromEnv(), now });
const book = new Book(DEFAULT_CLINIC, { file: null, now });
const PHONE = '+966500000001';

async function call(title, lines) {
  console.log(`\n=== ${title}`);
  const s = new RememberingSession({ clinic: DEFAULT_CLINIC, book, from: PHONE, callSid: title, lang: 'ar', memory });
  await s.start();
  console.log(`agent:  ${s.greeting()}`);
  for (const l of lines) {
    const out = await s.handle(l);
    console.log(`caller: ${l}`);
    for (const r of out.replies) console.log(`agent:  ${r}`);
    if (out.end && out.end.memory) console.log(`        [handoff to staff with context] ${out.end.memory}`);
  }
}

(async () => {
  await call('Call 1 (new caller)', ['English please', 'Book a dental check-up tomorrow at 5 pm', 'Sara Ali', 'yes', 'bye']);
  console.log('\n=== Front desk adds notes (another agent / staff app, same memory)');
  for (const n of ['Prefers afternoon slots, usually brings two kids', 'Diabetic, check sugar first']) {
    const r = await memory.addStaffNote(PHONE, n, 'reception');
    console.log(`note "${n}" -> ${r.ok ? 'saved' : `REFUSED (${r.reason}${r.term ? `: ${r.term}` : ''})`}`);
  }
  await call('Call 2 (returning: cancels)', ['cancel my appointment', 'yes', 'bye']);
  await call('Call 3 (returning: same again, then wants a human)', ['same as last time', 'Tuesday', 'the first one', 'yes', 'can I talk to a receptionist']);
  console.log('\nmemory stats:', memory.stats);
})();
