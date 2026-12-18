// Tests for the demo support assistant on docs/services/demo/ (bot.js). Run: node tools/support-demo/test.mjs
// Checks: questions in English, Gulf Arabic and Modern Standard Arabic reach the right FAQ answer; medical
// questions, complaints, refunds and requests for a person are always handed over (even when they also match an
// FAQ); questions the FAQ can't answer are handed over, never guessed; replies come in the asker's language;
// and every suggestion chip on the page gives the answer its label promises.
import { createRequire } from "module";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import path from "path";

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const bot = require(path.join(root, "docs/services/demo/bot.js"));

let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) pass++; else { fail++; console.error("FAIL " + name + (detail ? " :: " + detail : "")); }
}

// [question, expected kind, expected ids (in order), expected language]
const CASES = [
  // English FAQ
  ["What time do you open on Friday?", "faq", ["hours"], "en"],
  ["What are your opening hours?", "faq", ["hours"], "en"],
  ["Are you closed on Saturday?", "faq", ["hours"], "en"],
  ["Where are you located?", "faq", ["location"], "en"],
  ["Can you send me the address", "faq", ["location"], "en"],
  ["Can I book an appointment for tomorrow?", "faq", ["booking"], "en"],
  ["I'd like to make a booking", "faq", ["booking"], "en"],
  ["I need to cancel my appointment", "faq", ["reschedule"], "en"],
  ["Can I reschedule to next week?", "faq", ["reschedule"], "en"],
  ["How much is teeth whitening?", "faq", ["prices"], "en"],
  ["What are your prices", "faq", ["prices"], "en"],
  ["Do you accept insurance?", "faq", ["insurance"], "en"],
  ["Is my insurance card accepted", "faq", ["insurance"], "en"],
  ["Can I pay with Apple Pay?", "faq", ["payment"], "en"],
  ["Do you take cash or mada", "faq", ["payment"], "en"],
  ["Do you treat kids?", "faq", ["children"], "en"],
  ["Is there a female dentist?", "faq", ["doctors"], "en"],
  ["I broke a tooth, it's urgent", "faq", ["emergency"], "en"],
  ["Do you speak English?", "faq", ["languages"], "en"],
  ["Are you open Friday and how much is cleaning?", "faq", ["prices", "hours"], "en"],
  // Arabic FAQ (Gulf + MSA, with and without hamza / ta marbuta / tashkeel)
  ["متى تفتحون؟", "faq", ["hours"], "ar"],
  ["ما هي أوقات الدوام؟", "faq", ["hours"], "ar"],
  ["وين موقعكم", "faq", ["location"], "ar"],
  ["أين العيادة؟ أرسلوا لي العنوان", "faq", ["location"], "ar"],
  ["ابغى احجز موعد بكرة", "faq", ["booking"], "ar"],
  ["أريد حجز موعد", "faq", ["booking"], "ar"],
  ["ابي الغي موعدي", "faq", ["reschedule"], "ar"],
  ["هل يمكن تأجيل الموعد؟", "faq", ["reschedule"], "ar"],
  ["كم سعر التنظيف", "faq", ["prices"], "ar"],
  ["بكم التبييض؟", "faq", ["prices"], "ar"],
  ["تقبلون التأمين؟", "faq", ["insurance"], "ar"],
  ["هل الدفع بمدى متاح", "faq", ["payment"], "ar"],
  ["تستقبلون الأطفال؟", "faq", ["children"], "ar"],
  ["عندكم دكتورة؟", "faq", ["doctors"], "ar"],
  ["عندي حالة طارئة", "faq", ["emergency"], "ar"],
  ["تتكلمون انجليزي؟", "faq", ["languages"], "ar"],
  ["مَتَى تَفْتَحُونَ", "faq", ["hours"], "ar"],
  // Always handed to a person, even when an FAQ also matches
  ["My tooth hurts, can I book today?", "handover", ["medical"], "en"],
  ["Should I take antibiotics before cleaning?", "handover", ["medical"], "en"],
  ["My gum is swollen and bleeding", "handover", ["medical"], "en"],
  ["Can pregnant women get whitening?", "handover", ["medical"], "en"],
  ["عندي ألم في ضرسي", "handover", ["medical"], "ar"],
  ["هل آخذ مسكن قبل الموعد؟", "handover", ["medical"], "ar"],
  ["I want a refund", "handover", ["complaint"], "en"],
  ["I want to make a complaint about my visit", "handover", ["complaint"], "en"],
  ["أبي أسترجع فلوسي", "handover", ["complaint"], "ar"],
  ["عندي شكوى", "handover", ["complaint"], "ar"],
  ["Can I talk to a real person?", "handover", ["human"], "en"],
  ["ابي اكلم موظف", "handover", ["human"], "ar"],
  // Not in the FAQ: never guessed
  ["Do you do braces?", "handover", ["unknown"], "en"],
  ["Do you sell toothbrushes?", "handover", ["unknown"], "en"],
  ["What's the weather like?", "handover", ["unknown"], "en"],
  ["هل تسوون تقويم أسنان؟", "handover", ["unknown"], "ar"],
  ["هل عندكم زراعة أسنان؟", "handover", ["unknown"], "ar"],
  // one weak word ("when", "time", "متى") is not enough to answer: still handed over
  ["When is the next football match?", "handover", ["unknown"], "en"],
  ["Is it a good time to visit Riyadh?", "handover", ["unknown"], "en"],
  ["متى رمضان؟", "handover", ["unknown"], "ar"],
  // Small talk
  ["Hi", "smalltalk", ["greeting"], "en"],
  ["السلام عليكم", "smalltalk", ["greeting"], "ar"],
  ["thank you!", "smalltalk", ["thanks"], "en"],
  ["شكرا لك", "smalltalk", ["thanks"], "ar"],
  ["   ", "empty", [], "en"],
];

for (const [q, kind, ids, lang] of CASES) {
  const r = bot.answer(q);
  const got = r.kind + " " + r.ids.join(",") + " " + r.lang;
  check(JSON.stringify(q), r.kind === kind && r.ids.join(",") === ids.join(",") && r.lang === lang,
    "want " + kind + " " + ids.join(",") + " " + lang + ", got " + got);
  // replies are in the question's language
  for (const rep of r.replies) {
    const arabic = /[\u0621-\u064A]/.test(rep.text.replace(/Apple Pay|SAR|mada|Visa|Mastercard/g, ""));
    check("reply language " + JSON.stringify(q), lang === "ar" ? arabic : !arabic, rep.text.slice(0, 40));
    check("reply has text " + JSON.stringify(q), rep.text.length > 20);
  }
}

// Every entry has a complete answer in both languages and a topic label.
for (const e of [...bot.FAQ, ...bot.GUARDS]) {
  check(e.id + " has en+ar text", e.en.length > 20 && e.ar.length > 20 && /[\u0621-\u064A]/.test(e.ar) && !/[\u0621-\u064A]/.test(e.en));
  check(e.id + " has topics", !!(e.topic && e.topic.en && e.topic.ar));
  check(e.id + " has keys", e.keys.length >= 3 && e.keys.every((k) => typeof k[0] === "string" && k[1] >= 1));
}
// Medical safety line is in every handover that can involve health.
for (const id of ["medical"]) {
  const g = bot.GUARDS.find((x) => x.id === id);
  check(id + " sends emergencies to hospital (en)", /emergency department/.test(g.en));
  check(id + " sends emergencies to hospital (ar)", /طوارئ مستشفى/.test(g.ar));
  check(id + " gives no advice", !/take|rinse|apply/i.test(g.en));
}
// Normalisation: hamza, ta marbuta, alef maqsura, tashkeel, tatweel, Arabic-Indic digits.
check("norm hamza/ta", bot.norm("أسعار التأمين") === bot.norm("اسعار التامين"));
check("norm tashkeel+tatweel", bot.norm("مَـوْعِد") === "موعد");
check("norm digits", bot.norm("٥ مساءً") === "5 مساء");
check("forms strip prefix+suffix", bot.forms("بمواعيدكم").includes("مواعيد"));

// Suggestion chips on the page: data-q must give the answer named by data-expect.
const html = readFileSync(path.join(root, "docs/services/demo/index.html"), "utf8");
const chips = [...html.matchAll(/data-q="([^"]+)" data-expect="([^"]+)"/g)];
check("page has suggestion chips", chips.length >= 8, String(chips.length));
for (const [, q, expect] of chips) {
  const text = q.replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"');
  const r = bot.answer(text);
  check("chip " + text, r.ids.join(",") === expect, "got " + r.ids.join(","));
}
check("page says it is a made-up business", /made-up/.test(html) && /نموذجي|تجريبي/.test(html));
check("page loads bot.js", /<script src="bot\.js"><\/script>/.test(html));

console.log((fail ? "FAILED " : "ok ") + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
