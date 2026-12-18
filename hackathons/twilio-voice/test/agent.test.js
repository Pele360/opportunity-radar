const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSession, say } = require('./helpers');
const { extractName } = require('../src/agent');

test('English caller books an appointment end to end', async () => {
  const s = makeSession({ lang: 'en' });
  let out = await s.handle('Hi, I would like to book a dental appointment tomorrow');
  assert.match(out.replies[0], /Tomorrow I have 9 AM, 9:30 AM or 10 AM/);
  out = await s.handle('4 pm please');
  assert.match(out.replies[0], /patient's name/);
  out = await s.handle('My name is sara ahmed');
  assert.match(out.replies[0], /dental check-up, tomorrow at 4 PM, for Sara Ahmed/);
  out = await s.handle('yes');
  assert.match(out.replies[0], /booked tomorrow at 4 PM. Your booking number is A 0 0 0 1/);
  assert.equal(s.book.items.length, 1);
  assert.equal(s.book.items[0].phone, '+966500000001');
  assert.ok(out.actions.some((a) => a.type === 'booked'));
});

test('Arabic caller books, and a taken slot gets the nearest alternatives', async () => {
  const s = makeSession();
  s.book.book({ date: '2027-01-14', minutes: 17 * 60, serviceId: 'general', name: 'x', lang: 'ar' });
  let out = await s.handle('السلام عليكم ابي احجز موعد كشف اطفال يوم الخميس الساعة خمس العصر');
  assert.equal(out.lang, 'ar');
  assert.match(out.replies[0], /الساعة 5 مساءً محجوزة/);
  assert.match(out.replies[0], /4:30 ظهراً أو 5:30 مساءً/);
  out = await s.handle('الأول');
  assert.match(out.replies[0], /اسم المريض/);
  out = await s.handle('اسمي محمد العتيبي');
  assert.match(out.replies[0], /كشف أطفال، يوم الخميس الساعة 4:30 ظهراً، باسم محمد العتيبي/);
  out = await s.handle('ايه أكد');
  assert.match(out.replies[0], /تم الحجز/);
  assert.equal(s.book.items[1].time, '16:30');
});

test('asks for the service, then day, and moves a Friday request to Saturday', async () => {
  const s = makeSession({ lang: 'en' });
  let out = await s.handle('I need an appointment');
  assert.match(out.replies[0], /Which service/);
  out = await s.handle('general please');
  assert.match(out.replies[0], /Which day/);
  out = await s.handle('Friday');
  assert.match(out.replies.join(' '), /We're closed Friday\. Saturday I have 9 AM/);
});

test('emergencies end the call with advice to call 997, at any stage', async () => {
  const s = makeSession({ lang: 'en' });
  await s.handle('book a dental appointment');
  const out = await s.handle('my father has chest pain right now');
  assert.match(out.replies[0], /9 9 7/);
  assert.equal(out.end.reason, 'emergency');
  const ar = makeSession();
  const o2 = await ar.handle('عندي ضيق تنفس شديد');
  assert.equal(o2.end.reason, 'emergency');
});

test('the word for diagnosis does not trigger a staff handoff, asking for a person does', async () => {
  const s = makeSession();
  let out = await s.handle('عندكم تشخيص للجلد؟');
  assert.equal(out.end, null);
  out = await s.handle('ابي اكلم موظف');
  assert.equal(out.end.reason, 'caller_request');
  assert.ok(out.end.summary.lastCallerTurns.includes('موظف'));
});

test('answers prices, hours and location from the clinic profile', async () => {
  const s = makeSession({ lang: 'en' });
  assert.match((await s.handle('how much is a dental check up?')).replies[0], /200 riyals/);
  assert.match((await s.handle('what are your opening hours')).replies[0], /Saturday to Thursday from 9 AM to 9 PM/);
  assert.match((await s.handle('where are you located')).replies[0], /King Fahd Road/);
  const a = makeSession();
  assert.match((await a.handle('متى دوامكم؟')).replies[0], /السبت إلى الخميس/);
  assert.match((await a.handle('بكم كشف الجلدية')).replies[0], /250 ريال/);
});

test('"I feel sick" is not a price question', async () => {
  const s = makeSession({ lang: 'en' });
  const out = await s.handle('I feel sick');
  assert.match(out.replies[0], /I can book or cancel/);
});

test('cancels the caller\'s next booking found by phone number', async () => {
  const s = makeSession({ lang: 'en' });
  s.book.book({ date: '2027-01-12', minutes: 600, serviceId: 'derma', name: 'Sara', phone: '+966500000001', lang: 'en' });
  let out = await s.handle('I need to cancel my appointment');
  assert.match(out.replies[0], /dermatology consultation Tuesday at 10 AM. Shall I cancel it/);
  out = await s.handle('yes please');
  assert.match(out.replies[0], /cancelled/);
  assert.equal(s.book.items[0].status, 'cancelled');
  const other = makeSession({ lang: 'en', from: '+1999' });
  assert.match((await other.handle('cancel')).replies[0], /couldn't find/);
});

test('switches language on request, by keypad, and by what the caller speaks', async () => {
  const s = makeSession();
  let out = await s.handle('English please');
  assert.equal(out.switchLang, true);
  assert.equal(out.lang, 'en');
  out = await s.dtmf('1');
  assert.equal(out.lang, 'ar');
  out = await s.handle('what time do you open on saturday');
  assert.equal(out.lang, 'en');
  out = await s.handle('ok');
  assert.equal(out.lang, 'en', 'a two-letter word does not flip the language');
});

test('offers SMS confirmation only when SMS is configured', async () => {
  const s = makeSession({ lang: 'en', smsEnabled: true });
  await say(s, 'book general tomorrow at 11 am', 'John', 'yes');
  const last = s.transcript[s.transcript.length - 1].text;
  assert.match(last, /text message/);
});

test('uses the LLM only for open questions and hands off when it is unsure', async () => {
  const calls = [];
  const llm = { answer: async (q) => { calls.push(q); return q.includes('parking') ? { text: 'Yes, free parking is behind the clinic.' } : { handoff: true }; } };
  const s = makeSession({ lang: 'en', llm });
  assert.match((await s.handle('do you have parking?')).replies[0], /parking/);
  const out = await s.handle('can my mother take ibuprofen with her pills?');
  assert.equal(out.end.reason, 'llm_unsure');
  await s.handle('how much is a dental check up?');
  assert.equal(calls.length, 2, 'known intents never reach the LLM');
});

test('extracts names from typical phrasing', () => {
  assert.equal(extractName('my name is sara ahmed.'), 'Sara Ahmed');
  assert.equal(extractName('اسمي محمد'), 'محمد');
  assert.equal(extractName('it\'s for John'), 'John');
  assert.equal(extractName('The second one'), null);
  assert.equal(extractName('الساعه 5'), null);
});

test('a slot choice is not taken as the name, and the name can be corrected at confirmation', async () => {
  const s = makeSession({ lang: 'en' });
  await say(s, 'book general tomorrow');
  let out = await s.handle('the first one');
  assert.match(out.replies[0], /patient's name/);
  out = await s.handle('the second one');
  assert.match(out.replies[0], /patient's name/);
  out = await s.handle('Sara');
  assert.match(out.replies[0], /for Sara\./);
  out = await s.handle('my name is Sarah Ali');
  assert.match(out.replies[0], /tomorrow at 9 AM, for Sarah Ali\. Shall I book it/);
});
