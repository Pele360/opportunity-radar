// A clinic call session that remembers the caller across calls and across agents.
// Wraps the tested Nakheel Voice Desk Session (../../twilio-voice) without changing it.
//
//   - greets a returning caller in their preferred language, by the name they booked under;
//   - "same as last time" / "نفس المرة الماضية" books the last service for the last patient name;
//   - staff notes (written by the front desk or another agent) are passed on at handoff;
//   - every booking, cancellation, language switch and handoff is written back to shared memory.

const { Session, T } = require('../../twilio-voice/src/agent');
const { normalize } = require('../../twilio-voice/src/lang');
const { CallerMemory } = require('./memory');

const SAME_AGAIN = ['same as last time', 'same again', 'same appointment', 'same as before', 'like last time',
  'نفس المره الماضيه', 'نفس المره اللي فاتت', 'نفس الموعد', 'نفس الحجز', 'زي المره الماضيه', 'مثل المره الماضيه', 'نفس السابق'];

const GREET = {
  ar: (name) => (name ? `هلا والله ${name}، نورتنا مرة ثانية. ` : 'هلا والله، نورتنا مرة ثانية. '),
  en: (name) => (name ? `Welcome back, ${name}. ` : 'Welcome back. '),
};
const SAME_HINT = {
  ar: 'تبي نفس الحجز السابق؟ قل "نفس المرة الماضية".',
  en: 'Want the same as last time? Just say "same as last time".',
};

class RememberingSession extends Session {
  constructor({ memory = new CallerMemory(), ...opts }) {
    super(opts);
    this.memory = memory;
    this.mem = null;
  }

  // Call once when the call connects (ConversationRelay "setup").
  async start() {
    const prior = await this.memory.recall(this.from);
    await this.memory.remember(this.from, { type: 'call_start' });
    this.mem = await this.memory.recall(this.from);
    this.mem.known = prior.known; // known = we had met this caller before this call
    if (this.mem.known && this.mem.profile.preferredLang) this.lang = this.mem.profile.preferredLang;
    return this.mem;
  }

  // Personalised first line for a returning caller; the generic welcome otherwise.
  greeting() {
    if (!this.mem || !this.mem.known) return this.welcome();
    const p = this.mem.profile;
    let line = GREET[this.lang](p.names[0] || null);
    const upcoming = this.book.upcomingForPhone(this.from)[0];
    if (!upcoming && p.lastServiceId) line += SAME_HINT[this.lang];
    else line += T[this.lang].help;
    return line;
  }

  async handle(text, opts) {
    const before = this.lang;
    const s = normalize(String(text || ''));
    let out;
    if (this.stage === 'idle' && this.mem && this.mem.known && this.mem.profile.lastServiceId
      && SAME_AGAIN.some((p) => s.includes(normalize(p)))) {
      out = await this.bookSameAgain(text);
    } else {
      out = await super.handle(text, opts);
    }
    await this.writeBack(out, before);
    return out;
  }

  async bookSameAgain(text) {
    const p = this.mem.profile;
    const out = { replies: [], switchLang: false, end: null, actions: [], lang: this.lang, intent: 'book_same_again' };
    this.transcript.push({ who: 'caller', text: String(text), at: this.now().toISOString() });
    this.stage = 'book';
    this.draft = { serviceId: p.lastServiceId, ...(p.names[0] ? { name: p.names[0] } : {}) };
    this.next(out);
    return this.finish(out);
  }

  async writeBack(out, langBefore) {
    if (out.lang && out.lang !== langBefore) await this.memory.remember(this.from, { type: 'lang', lang: out.lang });
    for (const a of out.actions || []) {
      if (a.type === 'booked') {
        await this.memory.remember(this.from, { type: 'booked', name: a.appt.name, serviceId: a.appt.serviceId });
        await this.memory.remember(this.from, { type: 'lang', lang: this.lang });
      }
      if (a.type === 'cancelled') await this.memory.remember(this.from, { type: 'cancelled' });
    }
    if (out.end) {
      if (['caller_request', 'llm_unsure'].includes(out.end.reason)) {
        await this.memory.remember(this.from, { type: 'handoff', reason: out.end.reason });
        out.end.memory = CallerMemory.contextLine(await this.memory.recall(this.from), this.clinic);
      } else {
        await this.memory.remember(this.from, { type: 'call_end', reason: out.end.reason });
      }
    }
  }
}

module.exports = { RememberingSession, SAME_AGAIN };
