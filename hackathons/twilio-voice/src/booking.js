// Appointment book with clinic-local time handling and bilingual day/time parsing.
// Storage is in memory with optional JSON persistence (BOOKINGS_FILE) so a demo survives restarts.

const fs = require('fs');
const { normalize } = require('./lang');

const DAY_NAMES = {
  en: ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'],
  ar: ['الاحد', 'الاثنين', 'الثلاثاء', 'الاربعاء', 'الخميس', 'الجمعه', 'السبت'],
};
const DAY_NAMES_DISPLAY_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const DAY_NAMES_DISPLAY_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const pad = (n) => String(n).padStart(2, '0');

// Clinic-local calendar date for a JS Date.
function localParts(now, offsetMinutes) {
  const t = new Date(now.getTime() + offsetMinutes * 60000);
  return {
    y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(),
    weekday: t.getUTCDay(), minutes: t.getUTCHours() * 60 + t.getUTCMinutes(),
  };
}

function dateStr(p) { return `${p.y}-${pad(p.m)}-${pad(p.d)}`; }

function addDays(ds, n) {
  const [y, m, d] = ds.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

function weekdayOf(ds) {
  const [y, m, d] = ds.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

// Returns 'YYYY-MM-DD' (clinic-local) or null.
function parseDay(text, now, offsetMinutes) {
  const s = ` ${normalize(text)} `;
  const today = dateStr(localParts(now, offsetMinutes));
  if (/ (day after tomorrow|بعد بكره|بعد بكرا|بعد غد|بعد الغد) /.test(s)) return addDays(today, 2);
  if (/ (tomorrow|بكره|بكرا|غدا|غدوه|الغد|باكر) /.test(s)) return addDays(today, 1);
  if (/ (today|tonight|this evening|اليوم|الليله|هالحين|الحين) /.test(s)) return today;
  const wd = weekdayOf(today);
  for (const lang of ['en', 'ar']) {
    for (let i = 0; i < 7; i += 1) {
      const name = DAY_NAMES[lang][i];
      // Arabic day names need "ال" or "يوم" in front, so the number "اثنين" (two) is not Monday.
      const re = lang === 'en' ? new RegExp(` ${name} `) : new RegExp(` (ال|يوم ال|يوم )${name.replace(/^ال/, '')} `);
      if (re.test(s)) {
        let diff = (i - wd + 7) % 7;
        if (diff === 0) diff = 7; // "Sunday" said on a Sunday means next Sunday
        return addDays(today, diff);
      }
    }
  }
  return null;
}

// Returns minutes since local midnight or null. Bare hours 1-8 are read as afternoon/evening,
// because the clinic opens at 9.
function parseTime(text) {
  const s = ` ${normalize(text)} `;
  if (/ (noon|midday|الظهر|الظهر) /.test(s) && !/\d/.test(s)) return 12 * 60;
  const m = s.match(/(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?/);
  if (!m) {
    const half = /(half past|ونص)/.test(s);
    const words = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
      واحده: 1, ثنتين: 2, اثنين: 2, ثلاث: 3, ثلاثه: 3, اربع: 4, اربعه: 4, خمس: 5, خمسه: 5, ست: 6, سته: 6, سبع: 7, سبعه: 7, ثمان: 8, ثمانيه: 8, تسع: 9, تسعه: 9, عشر: 10, عشره: 10 };
    for (const [w, h] of Object.entries(words)) {
      if (new RegExp(`(^| |الساعه )${w}( |$)`).test(s) && /(o'?clock|الساعه|at|pm|am|مساء|العصر|الصباح|صباحا|المغرب|العشا)/.test(s)) {
        return adjust(h, half ? 30 : 0, s, null);
      }
    }
    return null;
  }
  const h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : (/(ونص|half)/.test(s) ? 30 : 0);
  if (h > 23 || min > 59) return null;
  return adjust(h, min, s, m[3]);
}

function adjust(h, min, s, ampm) {
  let hour = h;
  const pm = (ampm && ampm.startsWith('p')) || /(مساء|المساء|العصر|المغرب|العشا|بالليل|evening|afternoon|tonight)/.test(s);
  const am = (ampm && ampm.startsWith('a')) || /(صباحا|الصباح|الصبح|morning)/.test(s);
  if (pm && hour < 12) hour += 12;
  else if (!am && hour >= 1 && hour <= 8) hour += 12;
  if (am && hour === 12) hour = 0;
  return hour * 60 + min;
}

function fmtTime(minutes, lang) {
  const h24 = Math.floor(minutes / 60);
  const mm = minutes % 60;
  const h12 = ((h24 + 11) % 12) + 1;
  if (lang === 'ar') {
    const part = h24 < 12 ? 'صباحاً' : (h24 < 15 ? 'ظهراً' : (h24 < 17 ? 'عصراً' : 'مساءً'));
    return `${h12}${mm ? `:${pad(mm)}` : ''} ${part}`;
  }
  return `${h12}${mm ? `:${pad(mm)}` : ''} ${h24 < 12 ? 'AM' : 'PM'}`;
}

function fmtDay(ds, lang, now, offsetMinutes) {
  const today = dateStr(localParts(now, offsetMinutes));
  if (ds === today) return lang === 'ar' ? 'اليوم' : 'today';
  if (ds === addDays(today, 1)) return lang === 'ar' ? 'بكرة' : 'tomorrow';
  const wd = weekdayOf(ds);
  return lang === 'ar' ? `يوم ${DAY_NAMES_DISPLAY_AR[wd]}` : DAY_NAMES_DISPLAY_EN[wd];
}

class Book {
  constructor(clinic, { file = process.env.BOOKINGS_FILE, now = () => new Date() } = {}) {
    this.clinic = clinic;
    this.file = file;
    this.now = now;
    this.items = [];
    if (file && fs.existsSync(file)) this.items = JSON.parse(fs.readFileSync(file, 'utf8'));
  }

  save() { if (this.file) fs.writeFileSync(this.file, JSON.stringify(this.items, null, 2)); }

  openingHours(ds) { return this.clinic.hours[weekdayOf(ds)] || null; }

  // Free slot start times (minutes) on a day, skipping the past and taken slots.
  freeSlots(ds) {
    const hrs = this.openingHours(ds);
    if (!hrs) return [];
    const nowP = localParts(this.now(), this.clinic.timezoneOffsetMinutes);
    const isToday = ds === dateStr(nowP);
    const taken = new Set(this.items.filter((a) => a.date === ds && a.status === 'booked').map((a) => a.minutes));
    const out = [];
    for (let t = hrs[0] * 60; t + this.clinic.slotMinutes <= hrs[1] * 60; t += this.clinic.slotMinutes) {
      if (isToday && t <= nowP.minutes + 15) continue;
      if (!taken.has(t)) out.push(t);
    }
    return out;
  }

  nearestSlots(ds, wanted, n = 2) {
    return this.freeSlots(ds)
      .sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted) || a - b)
      .slice(0, n)
      .sort((a, b) => a - b);
  }

  // Next open day (from ds inclusive) that still has a free slot.
  nextOpenDay(ds, maxDays = 14) {
    for (let i = 0; i < maxDays; i += 1) {
      const d = addDays(ds, i);
      if (this.freeSlots(d).length) return d;
    }
    return null;
  }

  book({ date, minutes, serviceId, name, phone, lang, callSid }) {
    if (!this.freeSlots(date).includes(minutes)) return { ok: false, reason: 'unavailable' };
    const appt = {
      id: `A${String(this.items.length + 1).padStart(4, '0')}`,
      date, minutes, time: `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`,
      serviceId, name, phone: phone || null, lang, callSid: callSid || null,
      status: 'booked', createdAt: this.now().toISOString(),
    };
    this.items.push(appt);
    this.save();
    return { ok: true, appt };
  }

  upcomingForPhone(phone) {
    if (!phone) return [];
    const today = dateStr(localParts(this.now(), this.clinic.timezoneOffsetMinutes));
    return this.items.filter((a) => a.phone === phone && a.status === 'booked' && a.date >= today)
      .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  }

  cancel(id) {
    const a = this.items.find((x) => x.id === id && x.status === 'booked');
    if (!a) return null;
    a.status = 'cancelled';
    a.cancelledAt = this.now().toISOString();
    this.save();
    return a;
  }
}

module.exports = { Book, parseDay, parseTime, fmtTime, fmtDay, localParts, dateStr, addDays, weekdayOf };
