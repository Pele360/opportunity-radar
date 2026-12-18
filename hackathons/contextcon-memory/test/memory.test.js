const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('os');
const path = require('path');
const fs = require('fs');
const { CallerMemory, MemoryStore, FileStore, HttpContextStore, hashCaller, healthTermIn, storeFromEnv } = require('../src/memory');
const { RememberingSession } = require('../src/rememberingSession');
const { DEFAULT_CLINIC } = require('../../twilio-voice/src/clinic');
const { Book } = require('../../twilio-voice/src/booking');

const NOW = new Date('2027-01-10T07:00:00Z'); // Sunday 10:00 Riyadh
const now = () => NOW;
const PHONE = '+966500000001';

function setup() {
  const memory = new CallerMemory({ store: new MemoryStore(), salt: 't', now });
  const book = new Book(DEFAULT_CLINIC, { file: null, now });
  const call = (from = PHONE, callSid = 'CA') => new RememberingSession({ clinic: DEFAULT_CLINIC, book, from, callSid, lang: 'ar', memory });
  return { memory, book, call };
}

async function say(s, ...lines) { let out; for (const l of lines) out = await s.handle(l); return out; }

test('phone numbers are hashed with a salt, never stored raw', async () => {
  const { memory } = setup();
  assert.equal(hashCaller('+966 50 000 0001', 'a'), hashCaller('+966500000001', 'a'));
  assert.notEqual(hashCaller(PHONE, 'a'), hashCaller(PHONE, 'b'));
  await memory.remember(PHONE, { type: 'call_start' });
  const dump = JSON.stringify([...memory.store.map.entries()]);
  assert.ok(!dump.includes('500000001'));
});

test('only whitelisted events and fields are kept', async () => {
  const { memory } = setup();
  assert.equal(await memory.remember(PHONE, { type: 'diagnosis', text: 'diabetes' }), null);
  const p = await memory.remember(PHONE, { type: 'booked', name: 'Sara Ali', serviceId: 'dental', symptoms: 'tooth pain' });
  assert.deepEqual(p.names, ['Sara Ali']);
  assert.equal(p.lastServiceId, 'dental');
  assert.equal(p.symptoms, undefined);
});

test('staff notes with health data or phone numbers are refused (discernment)', async () => {
  const { memory } = setup();
  assert.equal((await memory.addStaffNote(PHONE, 'Patient is diabetic, check sugar')).reason, 'health_data');
  assert.equal((await memory.addStaffNote(PHONE, 'عنده سكر وضغط')).reason, 'health_data');
  assert.equal((await memory.addStaffNote(PHONE, 'call wife on 0501234567')).reason, 'contains_number');
  assert.equal((await memory.addStaffNote(PHONE, 'x'.repeat(300))).reason, 'too_long');
  assert.ok((await memory.addStaffNote(PHONE, 'Prefers afternoon slots, comes with two kids', 'reception')).ok);
  assert.ok((await memory.addStaffNote(PHONE, 'يفضل الدكتورة نورة')).ok);
  const mem = await memory.recall(PHONE);
  assert.equal(mem.notes.length, 2);
  assert.equal(memory.stats.refusedNotes, 3);
  assert.equal(healthTermIn('العالم جميل'), null);
});

test('forget erases the caller (right to erasure)', async () => {
  const { memory } = setup();
  await memory.remember(PHONE, { type: 'call_start' });
  await memory.addStaffNote(PHONE, 'VIP');
  await memory.forget(PHONE);
  const mem = await memory.recall(PHONE);
  assert.equal(mem.known, false);
  assert.equal(mem.notes.length, 0);
});

test('a booking on call 1 is remembered on call 2: greeting, language and "same as last time"', async () => {
  const { call, memory } = setup();
  const c1 = call(PHONE, 'CA1');
  await c1.start();
  assert.equal(c1.greeting(), c1.welcome());
  await say(c1, 'English please', 'Book a dental check-up tomorrow at 5 pm', 'Sara Ali', 'yes');
  await say(c1, 'bye');

  const p = (await memory.recall(PHONE)).profile;
  assert.equal(p.preferredLang, 'en');
  assert.equal(p.lastServiceId, 'dental');

  // Next call: the appointment is cancelled first, so the agent offers "same as last time".
  const c2 = call(PHONE, 'CA2');
  await c2.start();
  assert.equal(c2.lang, 'en');
  assert.match(c2.greeting(), /Welcome back, Sara Ali\./);
  const cancel = await say(c2, 'cancel my appointment', 'yes');
  assert.match(cancel.replies[0], /cancelled/);
  const c3 = call(PHONE, 'CA3');
  await c3.start();
  assert.match(c3.greeting(), /same as last time/);
  const out = await say(c3, 'same as last time please');
  assert.equal(out.intent, 'book_same_again');
  assert.match(out.replies.join(' '), /day would you like/);
  const done = await say(c3, 'Tuesday', 'the first one', 'yes');
  assert.match(done.replies[0], /booked/);
  assert.equal(done.actions.find((a) => a.type === 'booked').appt.name, 'Sara Ali');
  assert.equal((await memory.recall(PHONE)).profile.visits, 2);
});

test('Arabic caller: greeted in Arabic by name and staff notes travel with the handoff', async () => {
  const { call, memory } = setup();
  const c1 = call();
  await c1.start();
  await say(c1, 'ابي احجز كشف اطفال بكرة الساعة خمس العصر', 'محمد العتيبي', 'ايه أكد');
  await memory.addStaffNote(PHONE, 'Prefers Dr. Noura; father usually calls', 'reception');
  const c2 = call(PHONE, 'CA2');
  await c2.start();
  assert.match(c2.greeting(), /^هلا والله محمد العتيبي/);
  const out = await say(c2, 'ابي اكلم موظف');
  assert.equal(out.end.reason, 'caller_request');
  assert.match(out.end.memory, /returning caller/);
  assert.match(out.end.memory, /Prefers Dr\. Noura/);
  assert.match(out.end.memory, /last service: children's consultation/);
  assert.ok(out.end.memory.length < 400, 'context stays compact');
});

test('different callers never see each other\'s memory', async () => {
  const { call } = setup();
  const a = call('+966500000001');
  await a.start();
  await say(a, 'Book a dental check-up tomorrow at 5 pm', 'Sara Ali', 'yes');
  const b = call('+966500000002', 'CB');
  await b.start();
  assert.equal(b.mem.known, false);
  assert.equal(b.greeting(), b.welcome());
  const out = await say(b, 'same as last time');
  assert.notEqual(out.intent, 'book_same_again');
});

test('FileStore persists across restarts', async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mem-')), 'm.json');
  const m1 = new CallerMemory({ store: new FileStore(file), salt: 's', now });
  await m1.remember(PHONE, { type: 'call_start' });
  const m2 = new CallerMemory({ store: new FileStore(file), salt: 's', now });
  assert.equal((await m2.recall(PHONE)).profile.calls, 1);
});

test('HttpContextStore talks to a shared context engine over HTTP', async () => {
  const db = new Map();
  const calls = [];
  const fetchImpl = async (url, opts = {}) => {
    calls.push({ url, method: opts.method || 'GET', auth: opts.headers && opts.headers.authorization });
    const key = new URL(url).pathname;
    if ((opts.method || 'GET') === 'PUT') { db.set(key, JSON.parse(opts.body).value); return { ok: true, status: 200 }; }
    if (opts.method === 'DELETE') { db.delete(key); return { ok: true, status: 204 }; }
    if (!db.has(key)) return { ok: false, status: 404 };
    return { ok: true, status: 200, json: async () => ({ value: db.get(key) }) };
  };
  const store = new HttpContextStore({ baseUrl: 'https://ctx.example.com/', apiKey: 'k', fetchImpl });
  const memory = new CallerMemory({ store, salt: 's', now });
  await memory.remember(PHONE, { type: 'call_start' });
  assert.equal((await memory.recall(PHONE)).profile.calls, 1);
  assert.match(calls[0].url, /^https:\/\/ctx\.example\.com\/v1\/context\/profile\/[0-9a-f]{32}$/);
  assert.equal(calls[0].auth, 'Bearer k');
  await memory.forget(PHONE);
  assert.equal((await memory.recall(PHONE)).known, false);
});

test('storeFromEnv picks the backend from configuration', () => {
  assert.ok(storeFromEnv({}) instanceof MemoryStore);
  assert.ok(storeFromEnv({ MEKO_BASE_URL: 'https://x.example' }) instanceof HttpContextStore);
});
