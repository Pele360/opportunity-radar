// Shared caller memory for the clinic voice desk (ContextCon entry).
//
// One memory, many agents: the phone agent, the WhatsApp agent and the front-desk staff all read and
// write the same caller context, so a returning caller never has to repeat themselves.
//
// Discernment is built in, because a clinic phone line hears health details:
//   - callers are keyed by a salted SHA-256 of the phone number, never the number itself;
//   - only whitelisted, non-medical facts are kept (language, names booked, last service, visits);
//   - staff notes that mention symptoms, diagnoses or medicines are refused with a reason;
//   - forget(phone) erases everything for that caller (PDPL / GDPR right to erasure).
//
// Storage is pluggable: MemoryStore (tests), FileStore (single server), HttpContextStore (a shared
// context engine such as Meko over HTTP; set MEKO_* env vars, see README).

const crypto = require('crypto');
const fs = require('fs');

const MAX_NAMES = 5;
const MAX_NOTES = 10;
const MAX_NOTE_CHARS = 280;

// Words that make a staff note health data. Normalised Arabic (no hamza / taa marbuta) + English.
const HEALTH_TERMS = [
  'diagnos', 'diabet', 'cancer', 'pregnan', 'hiv', 'depress', 'anxiety', 'medication', 'medicine', 'prescri', 'symptom',
  'blood pressure', 'asthma', 'allerg', 'surgery', 'disease', 'infection', 'pain',
  'سكري', 'سكر', 'ضغط', 'سرطان', 'حامل', 'حمل', 'اكتئاب', 'قلق', 'دواء', 'ادويه', 'علاج', 'وصفه', 'اعراض', 'حساسيه',
  'ربو', 'عمليه', 'مرض', 'التهاب', 'الم', 'تشخيص',
];

function normalizeText(s) {
  return String(s || '').toLowerCase()
    .replace(/[إأآا]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[ؤئ]/g, 'ء')
    .replace(/[\u064B-\u0652]/g, '')
    .replace(/\s+/g, ' ').trim();
}

function hashCaller(phone, salt) {
  if (!phone) return null;
  const digits = String(phone).replace(/[^\d+]/g, '');
  return crypto.createHash('sha256').update(`${salt}:${digits}`).digest('hex').slice(0, 32);
}

function healthTermIn(text) {
  const s = ` ${normalizeText(text)} `;
  return HEALTH_TERMS.find((t) => (/^[a-z]/.test(t) ? s.includes(t) : new RegExp(`(^| |ال|و|ب)${t}( |$)`).test(s))) || null;
}

// ---------- stores: get / put / delete on (namespace, key) → JSON value ----------

class MemoryStore {
  constructor() { this.map = new Map(); }
  async get(ns, key) { const v = this.map.get(`${ns}/${key}`); return v === undefined ? null : JSON.parse(v); }
  async put(ns, key, value) { this.map.set(`${ns}/${key}`, JSON.stringify(value)); }
  async delete(ns, key) { this.map.delete(`${ns}/${key}`); }
}

class FileStore extends MemoryStore {
  constructor(file) {
    super();
    this.file = file;
    if (fs.existsSync(file)) this.map = new Map(Object.entries(JSON.parse(fs.readFileSync(file, 'utf8'))));
  }
  flush() { fs.writeFileSync(this.file, JSON.stringify(Object.fromEntries(this.map), null, 2)); }
  async put(ns, key, value) { await super.put(ns, key, value); this.flush(); }
  async delete(ns, key) { await super.delete(ns, key); this.flush(); }
}

// Generic HTTP key/value adapter for a shared context engine. Paths are templates so they can be matched
// to the engine's real API without code changes: {ns} and {key} are URL-encoded.
// Defaults: GET/PUT/DELETE {base}/v1/context/{ns}/{key} with a Bearer key. Verify against the Meko docs.
class HttpContextStore {
  constructor({ baseUrl, apiKey, pathTemplate = '/v1/context/{ns}/{key}', fetchImpl = globalThis.fetch }) {
    if (!baseUrl) throw new Error('HttpContextStore needs baseUrl');
    Object.assign(this, { baseUrl: baseUrl.replace(/\/$/, ''), apiKey, pathTemplate, fetchImpl });
  }
  url(ns, key) {
    return this.baseUrl + this.pathTemplate.replace('{ns}', encodeURIComponent(ns)).replace('{key}', encodeURIComponent(key));
  }
  headers(extra = {}) { return { ...(this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {}), ...extra }; }
  async get(ns, key) {
    const r = await this.fetchImpl(this.url(ns, key), { headers: this.headers() });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`context get ${r.status}`);
    const body = await r.json();
    return body && Object.prototype.hasOwnProperty.call(body, 'value') ? body.value : body;
  }
  async put(ns, key, value) {
    const r = await this.fetchImpl(this.url(ns, key), {
      method: 'PUT', headers: this.headers({ 'content-type': 'application/json' }), body: JSON.stringify({ value }),
    });
    if (!r.ok) throw new Error(`context put ${r.status}`);
  }
  async delete(ns, key) {
    const r = await this.fetchImpl(this.url(ns, key), { method: 'DELETE', headers: this.headers() });
    if (!r.ok && r.status !== 404) throw new Error(`context delete ${r.status}`);
  }
}

function storeFromEnv(env = process.env) {
  if (env.MEKO_BASE_URL) {
    return new HttpContextStore({ baseUrl: env.MEKO_BASE_URL, apiKey: env.MEKO_API_KEY, pathTemplate: env.MEKO_PATH_TEMPLATE || undefined });
  }
  if (env.MEMORY_FILE) return new FileStore(env.MEMORY_FILE);
  return new MemoryStore();
}

// ---------- caller memory ----------

const emptyProfile = () => ({ preferredLang: null, names: [], lastServiceId: null, visits: 0, calls: 0, lastCallAt: null, lastOutcome: null });

class CallerMemory {
  constructor({ store = new MemoryStore(), salt = process.env.MEMORY_SALT || 'dev-salt', now = () => new Date() } = {}) {
    Object.assign(this, { store, salt, now });
    this.stats = { reads: 0, writes: 0, refusedNotes: 0 };
  }

  key(phone) { return hashCaller(phone, this.salt); }

  async recall(phone) {
    const k = this.key(phone);
    if (!k) return { known: false, profile: emptyProfile(), notes: [] };
    this.stats.reads += 1;
    const [profile, notes] = await Promise.all([this.store.get('profile', k), this.store.get('notes', k)]);
    return { known: Boolean(profile && profile.calls), profile: { ...emptyProfile(), ...(profile || {}) }, notes: notes || [] };
  }

  // Events from any agent. Only whitelisted fields survive.
  async remember(phone, event) {
    const k = this.key(phone);
    if (!k) return null;
    const p = { ...emptyProfile(), ...((await this.store.get('profile', k)) || {}) };
    const at = this.now().toISOString();
    switch (event.type) {
      case 'call_start': p.calls += 1; p.lastCallAt = at; break;
      case 'lang': if (['ar', 'en'].includes(event.lang)) p.preferredLang = event.lang; break;
      case 'booked': {
        const name = String(event.name || '').trim().slice(0, 40);
        if (name && !p.names.includes(name)) p.names = [name, ...p.names].slice(0, MAX_NAMES);
        if (event.serviceId) p.lastServiceId = String(event.serviceId);
        p.visits += 1;
        p.lastOutcome = 'booked';
        break;
      }
      case 'cancelled': p.lastOutcome = 'cancelled'; break;
      case 'handoff': p.lastOutcome = `handoff:${event.reason || 'unknown'}`; break;
      case 'call_end': if (event.reason && !p.lastOutcome) p.lastOutcome = event.reason; break;
      default: return null;
    }
    this.stats.writes += 1;
    await this.store.put('profile', k, p);
    return p;
  }

  async addStaffNote(phone, text, author = 'staff') {
    const k = this.key(phone);
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!k || !clean) return { ok: false, reason: 'empty' };
    if (clean.length > MAX_NOTE_CHARS) return { ok: false, reason: 'too_long' };
    const term = healthTermIn(clean);
    if (term) { this.stats.refusedNotes += 1; return { ok: false, reason: 'health_data', term }; }
    if (/\+?\d[\d\s-]{7,}/.test(clean)) { this.stats.refusedNotes += 1; return { ok: false, reason: 'contains_number' }; }
    const notes = (await this.store.get('notes', k)) || [];
    const note = { text: clean, author: String(author).slice(0, 30), at: this.now().toISOString() };
    await this.store.put('notes', k, [note, ...notes].slice(0, MAX_NOTES));
    this.stats.writes += 1;
    return { ok: true, note };
  }

  async forget(phone) {
    const k = this.key(phone);
    if (!k) return false;
    await Promise.all([this.store.delete('profile', k), this.store.delete('notes', k)]);
    return true;
  }

  // Compact context for an LLM prompt or a staff handoff: a few hundred characters instead of whole transcripts.
  static contextLine(mem, clinic) {
    if (!mem || !mem.known) return 'new caller';
    const p = mem.profile;
    const svc = p.lastServiceId && clinic ? (clinic.services.find((s) => s.id === p.lastServiceId) || {}).en : p.lastServiceId;
    const parts = [`returning caller (${p.calls} calls, ${p.visits} bookings)`];
    if (p.preferredLang) parts.push(`prefers ${p.preferredLang === 'ar' ? 'Arabic' : 'English'}`);
    if (p.names.length) parts.push(`patients: ${p.names.join(', ')}`);
    if (svc) parts.push(`last service: ${svc}`);
    if (p.lastOutcome) parts.push(`last outcome: ${p.lastOutcome}`);
    if (mem.notes.length) parts.push(`staff notes: ${mem.notes.slice(0, 3).map((n) => n.text).join(' / ')}`);
    return parts.join('; ');
  }
}

module.exports = {
  CallerMemory, MemoryStore, FileStore, HttpContextStore, storeFromEnv, hashCaller, healthTermIn, normalizeText,
};
