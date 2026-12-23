// Conversation brain for the bilingual clinic receptionist.
// Deterministic first: intents, booking and safety rules are code, so the agent cannot invent
// prices, times or medical advice. An LLM (optional) only rephrases answers to open questions
// from the clinic profile; without a key the agent still works end to end.

const { detectLang, normalize } = require('./lang');

const letterCount = (t) => (String(t).match(/[A-Za-z\u0600-\u06FF]/g) || []).length;
const { parseDay, parseTime, fmtTime, fmtDay, localParts, dateStr } = require('./booking');
const { executeTool } = require('./tracing');

const has = (s, words) => words.some((w) => new RegExp(`(^| )${w}( |$)`).test(s));
const hasPart = (s, parts) => parts.some((p) => s.includes(p));

const KW = {
  emergency: ['chest pain', 'cant breathe', 'can\'t breathe', 'cannot breathe', 'not breathing', 'bleeding heavily', 'unconscious',
    'heart attack', 'stroke', 'overdose', 'emergency', 'الم في الصدر', 'الم بصدري', 'الم في صدري', 'ما اقدر اتنفس', 'مو قادر اتنفس',
    'ضيق تنفس', 'ضيق في التنفس', 'نزيف', 'اغمي', 'اغماء', 'فاقد الوعي', 'طوارئ', 'جلطه', 'حادث'],
  human: ['human', 'real person', 'receptionist', 'talk to someone', 'speak to someone', 'operator', 'staff', 'agent',
    'موظف', 'موظفه', 'انسان', 'شخص', 'الاستقبال', 'احد يكلمني', 'ابي اكلم احد'],
  bye: ['bye', 'goodbye', 'that\'s all', 'thats all', 'nothing else', 'no thanks', 'مع السلامه', 'في امان الله', 'بس كذا', 'لا شكرا', 'ما ابي شي'],
  cancel: ['cancel', 'الغاء', 'الغي', 'الغى', 'كنسل'],
  book: ['book', 'appointment', 'reserve', 'schedule', 'see a doctor', 'see the doctor', 'موعد', 'احجز', 'حجز', 'ابي اشوف', 'ابغى اشوف'],
  hours: ['open', 'hours', 'close', 'closing', 'working', 'دوام', 'تفتحون', 'مفتوح', 'مفتوحين', 'تسكرون', 'اوقات', 'متى تقفلون', 'ساعات'],
  location: ['where', 'address', 'location', 'located', 'directions', 'وين', 'موقع', 'عنوان', 'مكان', 'لوكيشن'],
  price: ['price', 'cost', 'how much', 'fee', 'fees', 'charge', 'كم سعر', 'سعر', 'بكم', 'تكلفه', 'كم يكلف', 'كم الكشف', 'كم قيمه'],
  insurance: ['insurance', 'insured', 'تامين', 'بوبا', 'التعاونيه'],
  services: ['services', 'what do you offer', 'departments', 'specialties', 'خدمات', 'تخصصات', 'اقسام'],
  yes: ['yes', 'yeah', 'yep', 'confirm', 'sure', 'correct', 'ok', 'okay', 'please do', 'نعم', 'ايوه', 'ايه', 'اي', 'تمام', 'اكيد', 'صح', 'اوكي', 'اكد', 'طيب', 'زين'],
  no: ['no', 'nope', 'wrong', 'change', 'not right', 'لا', 'غلط', 'غير', 'مو صحيح'],
  english: ['english', 'انجليزي', 'انقليزي'],
  arabic: ['arabic', 'عربي', 'بالعربي'],
};

const T = {
  en: {
    help: 'I can book or cancel an appointment, tell you our hours, prices or location, or connect you to our staff. How can I help?',
    askService: (c) => `Which service would you like: ${listServices(c, 'en')}?`,
    askDay: 'Which day would you like?',
    closedOn: (day) => `We're closed ${day}.`,
    offer: (day, slots) => `${cap(day)} I have ${orList(slots, 'en')}. Which time suits you?`,
    taken: (t, slots) => `${t} isn't available. The closest times are ${orList(slots, 'en')}. Which one would you like?`,
    full: (day) => `${cap(day)} is fully booked.`,
    askName: 'May I have the patient\'s name, please?',
    confirm: (svc, day, t, name) => `To confirm: ${svc}, ${day} at ${t}, for ${name}. Shall I book it?`,
    booked: (id, day, t) => `Done. You're booked ${day} at ${t}. Your booking number is ${spell(id)}. Please arrive 10 minutes early. Anything else?`,
    bookedSms: ' I have also sent you a text message with the details.',
    restart: 'No problem, let\'s start again. Which service would you like?',
    hours: (c) => `We're open Saturday to Thursday from ${fmtTime(c.hours[6][0] * 60, 'en')} to ${fmtTime(c.hours[6][1] * 60, 'en')}, and closed on Friday.`,
    location: (c) => `We're at ${c.address.en}.`,
    price: (svc, c) => `A ${svc.en} costs ${svc.price} ${c.currency.en}.`,
    prices: (c) => `Our prices: ${c.services.map((s) => `${s.en} ${s.price} ${c.currency.en}`).join(', ')}.`,
    insurance: (c) => `We accept ${c.insurance.en}. Please bring your insurance card.`,
    services: (c) => `We offer ${listServices(c, 'en')}.`,
    noBooking: 'I couldn\'t find an upcoming booking for this phone number. I can connect you to our staff if you like.',
    cancelAsk: (svc, day, t) => `I found your ${svc} ${day} at ${t}. Shall I cancel it?`,
    cancelled: 'Your appointment is cancelled. Anything else?',
    kept: 'Okay, I\'ve kept your appointment. Anything else?',
    stuck: 'Sorry, I\'m not following. You can say a time, ask me a question, or say "staff" to talk to a person.',
    emergency: (c) => `This sounds like an emergency. Please hang up now and call ${spell(c.emergencyNumber)} for an ambulance, or go to the nearest emergency room.`,
    handoff: 'Sure, I\'m connecting you to our staff now. One moment please.',
    bye: 'Thank you for calling. Goodbye!',
    switched: 'Sure, let\'s continue in English. How can I help?',
  },
  ar: {
    help: 'أقدر أحجز لك موعد أو ألغيه، أو أقول لك أوقات الدوام والأسعار والموقع، أو أحوّلك للموظف. كيف أقدر أخدمك؟',
    askService: (c) => `أي خدمة تبي: ${listServices(c, 'ar')}؟`,
    askDay: 'أي يوم يناسبك؟',
    closedOn: (day) => `العيادة مغلقة ${day}.`,
    offer: (day, slots) => `${day} عندي ${orList(slots, 'ar')}. أي وقت يناسبك؟`,
    taken: (t, slots) => `الساعة ${t} محجوزة. أقرب الأوقات ${orList(slots, 'ar')}. أيها تبي؟`,
    full: (day) => `${day} المواعيد كلها محجوزة.`,
    askName: 'ممكن اسم المريض لو سمحت؟',
    confirm: (svc, day, t, name) => `للتأكيد: ${svc}، ${day} الساعة ${t}، باسم ${name}. أأكد الحجز؟`,
    booked: (id, day, t) => `تم الحجز ${day} الساعة ${t}. رقم الحجز ${spell(id)}. نرجو الحضور قبل الموعد بعشر دقائق. تبي شي ثاني؟`,
    bookedSms: ' وأرسلت لك رسالة نصية بالتفاصيل.',
    restart: 'ولا يهمك، نبدأ من جديد. أي خدمة تبي؟',
    hours: (c) => `دوامنا من السبت إلى الخميس من ${fmtTime(c.hours[6][0] * 60, 'ar')} إلى ${fmtTime(c.hours[6][1] * 60, 'ar')}، والجمعة إجازة.`,
    location: (c) => `موقعنا ${c.address.ar}.`,
    price: (svc, c) => `سعر ${svc.ar} ${svc.price} ${c.currency.ar}.`,
    prices: (c) => `أسعارنا: ${c.services.map((s) => `${s.ar} ${s.price} ${c.currency.ar}`).join('، ')}.`,
    insurance: (c) => `نقبل ${c.insurance.ar}. لا تنسى بطاقة التأمين.`,
    services: (c) => `عندنا ${listServices(c, 'ar')}.`,
    noBooking: 'ما لقيت موعد قادم مسجل على هذا الرقم. أقدر أحوّلك للموظف إذا تبي.',
    cancelAsk: (svc, day, t) => `لقيت موعدك ${svc} ${day} الساعة ${t}. ألغيه؟`,
    cancelled: 'تم إلغاء الموعد. تبي شي ثاني؟',
    kept: 'تمام، موعدك باقي. تبي شي ثاني؟',
    stuck: 'المعذرة، ما فهمت عليك. تقدر تقول لي وقت، أو تسألني، أو تقول "موظف" وأحوّلك.',
    emergency: (c) => `يبدو أنها حالة طارئة. أغلق الخط الآن واتصل على ${spell(c.emergencyNumber)} للإسعاف، أو توجه لأقرب طوارئ.`,
    handoff: 'أبشر، بحولك الحين على الموظف. لحظة من فضلك.',
    bye: 'شكراً لاتصالك. في أمان الله!',
    switched: 'أبشر، نكمل بالعربي. كيف أقدر أخدمك؟',
  },
};

function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function spell(id) { return String(id).split('').join(' '); }
function orList(items, lang) {
  if (items.length <= 1) return items.join('');
  const sep = lang === 'ar' ? ' أو ' : ' or ';
  return `${items.slice(0, -1).join(lang === 'ar' ? '، ' : ', ')}${sep}${items[items.length - 1]}`;
}
function listServices(c, lang) { return orList(c.services.map((s) => s[lang]), lang); }

// Specific services first, so "كشف أطفال" or "dental check up" never fall into the general one.
function findService(clinic, s) {
  const ordered = [...clinic.services].sort((x, y) => Number(Boolean(x.fallback)) - Number(Boolean(y.fallback)));
  return ordered.find((svc) => svc.keywords.some((k) => new RegExp(`(^| |ال|و)${k}`).test(s))) || null;
}

// Speech-to-text often drops the question mark, so question words count too.
const QUESTION_START = /^(what|whats|when|where|which|who|why|how|is|are|do|does|did|can|could|will|would|should|any|كم|بكم|وين|متى|هل|ايش|وش|كيف|ليش|ليه|فيه|عندكم|تقبلون|يوجد)( |$)/;
function isQuestion(raw, s) { return /[?؟]/.test(raw) || QUESTION_START.test(s); }

const NAME_FILLERS = /^(my name is|the name is|name is|it'?s|this is|i am|i'm|for|patient is|اسمي|اسم المريض|الاسم|انا|باسم|اسمه|اسمها)\s+/i;

// Words that mean the caller answered something else (a slot choice, yes/no), not a name.
const NOT_NAME = /(^| )(the|one|first|second|third|last|yes|no|ok|okay|time|appointment|book|tomorrow|today|am|pm|الاول|الثاني|الاخير|نعم|لا|اي|ايه|تمام|موعد|بكره|اليوم|الساعه)( |$)/;

function extractName(raw) {
  let s = String(raw || '').trim().replace(/[.!?؟،,]+$/g, '');
  for (let i = 0; i < 3; i += 1) s = s.replace(NAME_FILLERS, '');
  s = s.split(/\s+/).slice(0, 3).join(' ');
  if (!s || s.length > 40 || /\d/.test(s) || NOT_NAME.test(normalize(s))) return null;
  return s.replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
}

class Session {
  constructor({ clinic, book, from = null, callSid = null, lang = 'ar', llm = null, smsEnabled = false }) {
    Object.assign(this, { clinic, book, from, callSid, lang, llm, smsEnabled });
    this.stage = 'idle';
    this.draft = {};
    this.offered = [];
    this.stuckTurns = 0;
    this.transcript = [];
    this.ended = null;
  }

  now() { return this.book.now(); }
  t() { return T[this.lang]; }
  dayLabel(ds) { return fmtDay(ds, this.lang, this.now(), this.clinic.timezoneOffsetMinutes); }
  svcLabel(id) { return this.clinic.services.find((s) => s.id === id)[this.lang]; }

  // One caller turn → { replies: [text], lang, switchLang: bool, end: null | {reason,...}, actions: [] }
  async handle(text, { lang: sttLang } = {}) {
    const raw = String(text || '').trim();
    const s = normalize(raw);
    const out = { replies: [], switchLang: false, end: null, actions: [] };
    this.transcript.push({ who: 'caller', text: raw, at: this.now().toISOString() });

    // Language: explicit request, else follow the script of what the caller said.
    let want = this.lang;
    if (has(s, KW.english) && s.split(' ').length <= 4) want = 'en';
    else if (has(s, KW.arabic) && s.split(' ').length <= 4) want = 'ar';
    else if (raw && letterCount(raw) >= 6) want = detectLang(raw, sttLang && sttLang.startsWith('ar') ? 'ar' : this.lang);
    if (want !== this.lang) { this.lang = want; out.switchLang = true; }
    out.lang = this.lang;
    const say = (msg) => out.replies.push(msg);
    const L = this.t();

    if (out.switchLang && s.split(' ').length <= 4 && (has(s, KW.english) || has(s, KW.arabic))) {
      say(L.switched);
      out.intent = 'switch_language';
      return this.finish(out);
    }

    // Safety and escalation always win, whatever stage we are in.
    if (has(s, KW.emergency)) {
      executeTool('escalate_emergency', { lang: this.lang }, () => ({ ok: true, advised: this.clinic.emergencyNumber }),
        'Tell the caller to call the ambulance number and end the AI session');
      say(L.emergency(this.clinic));
      out.intent = 'emergency';
      out.end = { reason: 'emergency' };
      return this.finish(out);
    }
    if (has(s, KW.human)) {
      executeTool('transfer_to_staff', { reason: 'caller_request' }, () => ({ ok: true }), 'End the AI session; Twilio dials the front desk');
      say(L.handoff);
      out.intent = 'human_handoff';
      out.end = { reason: 'caller_request', summary: this.summary() };
      return this.finish(out);
    }

    if (this.stage !== 'idle') {
      return this.finish(await this.flowTurn(s, raw, out));
    }

    if (has(s, KW.cancel) || hasPart(s, KW.cancel)) { out.intent = 'cancel'; this.startCancel(out); return this.finish(out); }
    if (hasPart(s, KW.book)) { out.intent = 'book'; this.startBooking(s, out); return this.finish(out); }

    if (this.answerFromProfile(s, out)) return this.finish(out);
    if (this.isGoodbye(s)) { this.goodbye(out); return this.finish(out); }
    if (findService(this.clinic, s) || parseDay(s, this.now(), this.clinic.timezoneOffsetMinutes)) { out.intent = 'book'; this.startBooking(s, out); return this.finish(out); }

    if (raw && await this.answerFromModel(raw, out)) return this.finish(out);
    out.intent = 'open_question';
    say(L.help);
    return this.finish(out);
  }

  isGoodbye(s) { return has(s, KW.bye) || hasPart(s, ['bye', 'مع السلامه']); }

  goodbye(out) {
    out.intent = 'goodbye';
    out.replies.push(this.t().bye);
    out.end = { reason: 'completed' };
  }

  // Prices, hours, location, insurance and services come from the clinic profile, never from a model.
  answerFromProfile(s, out) {
    const L = this.t();
    const c = this.clinic;
    const svc = findService(c, s);
    const answer = (intent, text) => { out.intent = intent; out.replies.push(text); return true; };
    if (has(s, KW.price)) return answer('faq_price', svc ? L.price(svc, c) : L.prices(c));
    if (hasPart(s, KW.hours)) return answer('faq_hours', L.hours(c));
    if (hasPart(s, KW.location)) return answer('faq_location', L.location(c));
    if (hasPart(s, KW.insurance)) return answer('faq_insurance', L.insurance(c));
    if (hasPart(s, KW.services)) return answer('faq_services', L.services(c));
    return false;
  }

  // Open question: the model answers strictly from the clinic profile, or hands the call to staff.
  async answerFromModel(raw, out) {
    if (!this.llm) return false;
    out.intent = 'open_question';
    try {
      const answer = await this.llm.answer(raw, this.lang, this.clinic);
      if (answer && answer.handoff) { out.intent = 'llm_handoff'; out.replies.push(this.t().handoff); out.end = { reason: 'llm_unsure', summary: this.summary() }; return true; }
      if (answer && answer.text) { out.replies.push(answer.text); return true; }
    } catch (err) {
      out.actions.push({ type: 'log', level: 'warn', message: `llm failed: ${err.message}` });
    }
    return false;
  }

  // A turn in the middle of a booking or cancellation. The caller may leave or ask something else.
  async flowTurn(s, raw, out) {
    const before = this.stage;
    if (this.isGoodbye(s)) { this.stage = 'idle'; this.draft = {}; this.goodbye(out); return out; }
    const picksSomething = before === 'book_time' && (this.pickOffered(s) ?? parseTime(s)) !== null;
    if (isQuestion(raw, s) && !picksSomething && before !== 'book_service' && !parseDay(s, this.now(), this.clinic.timezoneOffsetMinutes)) {
      if (this.answerFromProfile(s, out) || await this.answerFromModel(raw, out)) {
        this.stuckTurns = 0;
        if (!out.end) out.replies.push(this.reprompt()); // then go back to where we were
        return out;
      }
    }
    const known = Object.keys(this.draft).length;
    out.intent = `continue_${before}`;
    await this.continueFlow(s, raw, out);
    const moved = this.stage !== before || Object.keys(this.draft).length > known;
    this.stuckTurns = moved ? 0 : this.stuckTurns + 1;
    out.stuckTurns = this.stuckTurns;
    if (this.stuckTurns === 2) out.replies = [this.t().stuck];
    if (this.stuckTurns >= 3) {
      executeTool('transfer_to_staff', { reason: 'no_progress' }, () => ({ ok: true }), 'End the AI session; Twilio dials the front desk');
      out.replies = [this.t().handoff];
      out.end = { reason: 'caller_request', cause: 'no_progress', summary: this.summary() };
    }
    return out;
  }

  // The question the caller still has to answer, without calling any tool again.
  reprompt() {
    const L = this.t();
    const d = this.draft;
    switch (this.stage) {
      case 'book_service': return L.askService(this.clinic);
      case 'book_day': return L.askDay;
      case 'book_time': return L.offer(this.dayLabel(d.date), this.offered.map((m) => fmtTime(m, this.lang)));
      case 'book_name': return L.askName;
      case 'book_confirm': return L.confirm(this.svcLabel(d.serviceId), this.dayLabel(d.date), fmtTime(d.minutes, this.lang), d.name);
      case 'cancel_confirm': {
        const a = this.book.items.find((x) => x.id === this.cancelId);
        return L.cancelAsk(this.svcLabel(a.serviceId), this.dayLabel(a.date), fmtTime(a.minutes, this.lang));
      }
      default: return '';
    }
  }

  finish(out) {
    out.stage = this.stage;
    for (const r of out.replies) this.transcript.push({ who: 'agent', text: r, at: this.now().toISOString() });
    if (out.end) this.ended = out.end;
    return out;
  }

  // DTMF: 1 Arabic, 2 English, 0 staff.
  async dtmf(digit) {
    if (digit === '1') return this.handle('عربي');
    if (digit === '2') return this.handle('English');
    if (digit === '0') return this.handle(this.lang === 'ar' ? 'موظف' : 'staff');
    return { replies: [], switchLang: false, end: null, actions: [], lang: this.lang };
  }

  startBooking(s, out) {
    this.stage = 'book';
    this.draft = {};
    const svc = findService(this.clinic, s);
    if (svc) this.draft.serviceId = svc.id;
    const day = parseDay(s, this.now(), this.clinic.timezoneOffsetMinutes);
    if (day) this.draft.date = day;
    const time = this.draft.date ? parseTime(s) : null;
    if (time !== null) this.draft.wanted = time;
    this.next(out);
  }

  // Ask for whatever the booking still needs.
  next(out) {
    const L = this.t();
    const d = this.draft;
    const say = (m) => out.replies.push(m);
    if (!d.serviceId) { this.stage = 'book_service'; say(L.askService(this.clinic)); return; }
    if (!d.date) { this.stage = 'book_day'; say(L.askDay); return; }
    if (d.minutes === undefined) {
      const free = executeTool('find_free_slots', { date: d.date, serviceId: d.serviceId }, () => this.book.freeSlots(d.date),
        'List free appointment times on a clinic day');
      if (!free.length) {
        const nextDay = executeTool('find_next_open_day', { from: d.date }, () => this.book.nextOpenDay(d.date));
        const msg = this.book.openingHours(d.date) ? L.full(this.dayLabel(d.date)) : L.closedOn(this.dayLabel(d.date));
        if (!nextDay) { delete d.date; say(msg); return this.next(out); }
        d.date = nextDay;
        say(msg);
        if (d.wanted === undefined) return this.next(out);
        // Keep the time the caller asked for, but let them agree to the new day first.
        this.offered = executeTool('suggest_nearest_slots', { date: nextDay, wanted: d.wanted }, () => this.book.nearestSlots(nextDay, d.wanted, 3),
          'Find the free times closest to the one the caller asked for');
        delete d.wanted;
        this.stage = 'book_time';
        say(L.offer(this.dayLabel(nextDay), this.offered.map((m) => fmtTime(m, this.lang))));
        return;
      }
      if (d.wanted !== undefined) {
        if (free.includes(d.wanted)) { d.minutes = d.wanted; return this.next(out); }
        this.offered = executeTool('suggest_nearest_slots', { date: d.date, wanted: d.wanted }, () => this.book.nearestSlots(d.date, d.wanted, 2),
          'The asked time is taken: find the two closest free times');
        this.stage = 'book_time';
        say(L.taken(fmtTime(d.wanted, this.lang), this.offered.map((m) => fmtTime(m, this.lang))));
        delete d.wanted;
        return;
      }
      this.offered = free.slice(0, 3);
      this.stage = 'book_time';
      say(L.offer(this.dayLabel(d.date), this.offered.map((m) => fmtTime(m, this.lang))));
      return;
    }
    if (!d.name) { this.stage = 'book_name'; say(L.askName); return; }
    this.stage = 'book_confirm';
    say(L.confirm(this.svcLabel(d.serviceId), this.dayLabel(d.date), fmtTime(d.minutes, this.lang), d.name));
  }

  pickOffered(s) {
    if (!this.offered.length) return null;
    if (/(first|earlier|earliest|الاول|اول|الاولى|الابكر)/.test(s)) return this.offered[0];
    if (/(second|الثاني|الثانيه|ثاني)/.test(s)) return this.offered[1] ?? null;
    if (/(last|later|latest|third|الاخير|الثالث|المتاخر)/.test(s)) return this.offered[this.offered.length - 1];
    return null;
  }

  async continueFlow(s, raw, out) {
    const L = this.t();
    const d = this.draft;
    const offset = this.clinic.timezoneOffsetMinutes;
    switch (this.stage) {
      case 'book_service': {
        const svc = findService(this.clinic, s);
        if (!svc) { out.replies.push(L.askService(this.clinic)); return; }
        d.serviceId = svc.id;
        const day = parseDay(s, this.now(), offset);
        if (day) d.date = day;
        return this.next(out);
      }
      case 'book_day': {
        const day = parseDay(s, this.now(), offset);
        if (!day) { out.replies.push(L.askDay); return; }
        d.date = day;
        const time = parseTime(s);
        if (time !== null) d.wanted = time;
        return this.next(out);
      }
      case 'book_time': {
        const day = parseDay(s, this.now(), offset);
        if (day && day !== d.date) { d.date = day; this.offered = []; }
        const picked = this.pickOffered(s);
        const time = picked ?? parseTime(s);
        if (time === null && this.offered.length) { out.replies.push(this.reprompt()); return; }
        if (time === null) return this.next(out);
        d.wanted = time;
        return this.next(out);
      }
      case 'book_name': {
        const name = extractName(raw);
        if (!name || isQuestion(raw, s)) { out.replies.push(L.askName); return; }
        d.name = name;
        return this.next(out);
      }
      case 'book_confirm': {
        if (has(s, KW.yes) || hasPart(s, ['yes', 'نعم', 'اكد'])) {
          const res = executeTool('book_appointment', { ...d, phone: this.from, lang: this.lang },
            () => this.book.book({ ...d, phone: this.from, lang: this.lang, callSid: this.callSid }), 'Write the appointment to the clinic calendar');
          if (!res.ok) {
            d.wanted = d.minutes; // someone took the slot meanwhile: offer the nearest ones
            delete d.minutes;
            return this.next(out);
          }
          this.stage = 'idle';
          const dayTxt = this.dayLabel(res.appt.date);
          const timeTxt = fmtTime(res.appt.minutes, this.lang);
          let msg = L.booked(res.appt.id, dayTxt, timeTxt);
          if (this.smsEnabled && this.from) {
            msg = msg.replace(/(Anything else\?|تبي شي ثاني؟)$/, `${L.bookedSms.trim()} $1`);
            out.actions.push({ type: 'sms', to: this.from, body: this.smsBody(res.appt) });
          }
          out.actions.push({ type: 'booked', appt: res.appt });
          out.replies.push(msg);
          this.draft = {};
          return;
        }
        if (NAME_FILLERS.test(raw.trim()) && extractName(raw)) { d.name = extractName(raw); return this.next(out); }
        if (has(s, KW.no)) { this.draft = {}; this.stage = 'book_service'; out.replies.push(L.restart); return; }
        out.replies.push(L.confirm(this.svcLabel(d.serviceId), this.dayLabel(d.date), fmtTime(d.minutes, this.lang), d.name));
        return;
      }
      case 'cancel_confirm': {
        if (has(s, KW.yes) || hasPart(s, ['yes', 'نعم'])) {
          const a = executeTool('cancel_appointment', { id: this.cancelId }, () => this.book.cancel(this.cancelId));
          this.stage = 'idle';
          if (a) out.actions.push({ type: 'cancelled', appt: a });
          out.replies.push(L.cancelled);
          return;
        }
        this.stage = 'idle';
        out.replies.push(L.kept);
        return;
      }
      default:
        this.stage = 'idle';
        out.replies.push(L.help);
    }
  }

  startCancel(out) {
    const L = this.t();
    const [a] = executeTool('lookup_caller_bookings', { phone: this.from }, () => this.book.upcomingForPhone(this.from),
      'Find the caller\'s upcoming appointments by phone number');
    if (!a) { out.replies.push(L.noBooking); return; }
    this.cancelId = a.id;
    this.stage = 'cancel_confirm';
    out.replies.push(L.cancelAsk(this.svcLabel(a.serviceId), this.dayLabel(a.date), fmtTime(a.minutes, this.lang)));
  }

  smsBody(a) {
    const c = this.clinic;
    const svc = c.services.find((x) => x.id === a.serviceId);
    if (a.lang === 'ar') return `${c.name.ar}: تم حجز ${svc.ar} يوم ${a.date} الساعة ${fmtTime(a.minutes, 'ar')}. رقم الحجز ${a.id}. ${c.address.ar}`;
    return `${c.name.en}: ${svc.en} booked on ${a.date} at ${fmtTime(a.minutes, 'en')}. Booking ${a.id}. ${c.address.en}`;
  }

  summary() {
    const last = this.transcript.filter((x) => x.who === 'caller').slice(-3).map((x) => x.text).join(' | ');
    return { lang: this.lang, stage: this.stage, draft: this.draft, from: this.from, lastCallerTurns: last };
  }

  welcome() {
    const c = this.clinic;
    return `${c.name.ar} ترحب بك. معك المساعد الصوتي، كيف أقدر أخدمك؟ For English, say English or press 2.`;
  }

  todayStr() { return dateStr(localParts(this.now(), this.clinic.timezoneOffsetMinutes)); }
}

module.exports = { Session, extractName, findService, T };
