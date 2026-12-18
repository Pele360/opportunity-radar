const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { createApp, voiceTwiml, afterRelayTwiml, validTwilioSignature } = require('../src/server');
const { runCall } = require('../scripts/simulate');
const { now } = require('./helpers');

test('voice webhook TwiML connects ConversationRelay with Arabic and English', () => {
  const xml = voiceTwiml({ host: 'demo.example.com', welcome: 'مرحبا & welcome', env: { AR_TTS_PROVIDER: 'Google', AR_VOICE: 'ar-XA-Wavenet-B' } });
  assert.match(xml, /<Connect action="https:\/\/demo.example.com\/after-relay">/);
  assert.match(xml, /url="wss:\/\/demo.example.com\/relay"/);
  assert.match(xml, /welcomeGreeting="مرحبا &amp; welcome"/);
  assert.match(xml, /language="ar-SA"/);
  assert.match(xml, /dtmfDetection="true"/);
  assert.match(xml, /<Language code="ar-SA" ttsProvider="Google" voice="ar-XA-Wavenet-B"\/>/);
  assert.match(xml, /<Language code="en-US"\/>/);
});

test('after-relay transfers to staff only when the agent handed off', () => {
  const env = { STAFF_NUMBER: '+966110001111', TWILIO_NUMBER: '+966110000000' };
  assert.match(afterRelayTwiml({ HandoffData: JSON.stringify({ reason: 'caller_request' }) }, env), /<Dial callerId="\+966110000000" timeout="25">\+966110001111<\/Dial>/);
  assert.match(afterRelayTwiml({ HandoffData: JSON.stringify({ reason: 'caller_request', lang: 'en' }) }, {}), /staff are busy/);
  assert.match(afterRelayTwiml({ HandoffData: JSON.stringify({ reason: 'emergency' }) }, env), /<Hangup\/>/);
  assert.match(afterRelayTwiml({}, env), /<Hangup\/>/);
});

test('Twilio request signatures are checked', () => {
  const url = 'https://demo.example.com/voice';
  const params = { CallSid: 'CA1', From: '+966500000001' };
  const sig = crypto.createHmac('sha1', 'tok').update(url + 'CallSidCA1From+966500000001').digest('base64');
  assert.equal(validTwilioSignature('tok', url, params, sig), true);
  assert.equal(validTwilioSignature('tok', url, { ...params, From: '+1' }, sig), false);
  assert.equal(validTwilioSignature('tok', url, params, undefined), false);
});

test('full calls over the ConversationRelay WebSocket book appointments and hand off', async () => {
  const { server, calls } = createApp({ endDelay: () => 0, llm: null, now, env: { STAFF_NUMBER: '+966110001111' }, log: { warn() {}, error() {} } });
  await new Promise((r) => server.listen(0, r));
  const { port } = server.address();
  try {
    const quiet = { print: () => {} };
    const ar = await runCall(port, ['ابي احجز موعد كشف اطفال بكرة الساعة خمس العصر', 'محمد', 'نعم'], quiet);
    const texts = ar.filter((m) => m.type === 'text');
    assert.equal(texts.length, 3);
    assert.ok(texts.every((m) => m.last === true && m.lang === 'ar-SA'));
    assert.match(texts[2].token, /تم الحجز/);

    const en = await runCall(port, ['English', 'book dental tomorrow at 10 am', 'Sara', 'yes'], { ...quiet, from: '+966500000002' });
    assert.deepEqual(en.find((m) => m.type === 'language'), { type: 'language', ttsLanguage: 'en-US', transcriptionLanguage: 'en-US' });
    assert.match(en.filter((m) => m.type === 'text').pop().token, /booked tomorrow at 10 AM/);

    const h = await runCall(port, ['ابي اكلم موظف'], quiet);
    const end = h.find((m) => m.type === 'end');
    assert.ok(end, 'session ended for the transfer');
    assert.equal(JSON.parse(end.handoffData).reason, 'caller_request');

    const bookings = await (await fetch(`http://127.0.0.1:${port}/api/bookings`)).json();
    assert.deepEqual(bookings.map((b) => [b.serviceId, b.time, b.name]), [['pediatrics', '17:00', 'محمد'], ['dental', '10:00', 'Sara']]);
    assert.equal(calls.length, 3);
    assert.equal(calls[0].outcome, 'caller_request');
    const page = await (await fetch(`http://127.0.0.1:${port}/`)).text();
    assert.match(page, /Appointments booked by the voice agent/);

    const res = await fetch(`http://127.0.0.1:${port}/voice`, { method: 'POST', headers: { host: 'demo.example.com' }, body: 'CallSid=CA9' });
    assert.equal(res.status, 200);
    assert.match(await res.text(), /<ConversationRelay/);
  } finally {
    server.close();
  }
});

test('webhooks reject requests without a valid Twilio signature when a token is set', async () => {
  const { server } = createApp({ endDelay: () => 0, llm: null, now, env: { TWILIO_AUTH_TOKEN: 'tok', PUBLIC_HOST: 'demo.example.com' }, log: { warn() {}, error() {} } });
  await new Promise((r) => server.listen(0, r));
  const { port } = server.address();
  try {
    const bad = await fetch(`http://127.0.0.1:${port}/voice`, { method: 'POST', body: 'CallSid=CA1' });
    assert.equal(bad.status, 403);
    const sig = crypto.createHmac('sha1', 'tok').update('https://demo.example.com/voiceCallSidCA1').digest('base64');
    const good = await fetch(`http://127.0.0.1:${port}/voice`, { method: 'POST', body: 'CallSid=CA1', headers: { 'x-twilio-signature': sig } });
    assert.equal(good.status, 200);
  } finally {
    server.close();
  }
});
