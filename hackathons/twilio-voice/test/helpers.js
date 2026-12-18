const { DEFAULT_CLINIC } = require('../src/clinic');
const { Book } = require('../src/booking');
const { Session } = require('../src/agent');

// Sunday 10 Jan 2027, 10:00 in Riyadh (07:00 UTC). Friday 15 Jan is the clinic's day off.
const NOW = new Date('2027-01-10T07:00:00Z');
const now = () => NOW;

function makeSession(opts = {}) {
  const book = opts.book || new Book(DEFAULT_CLINIC, { file: null, now });
  return new Session({ clinic: DEFAULT_CLINIC, book, from: '+966500000001', callSid: 'CA1', lang: 'ar', ...opts });
}

async function say(session, ...lines) {
  let out;
  for (const l of lines) out = await session.handle(l);
  return out;
}

module.exports = { NOW, now, makeSession, say, DEFAULT_CLINIC, Book };
