// Build test vectors for docs/fix-arabic-text/pdf.js ("Fix Arabic copied from a PDF").
// Needs Playwright's Chromium and poppler's pdftotext, so it runs locally, not in CI; CI runs
// pdf-test.mjs on the committed pdf-vectors.json.
//
//   node tools/fix-arabic-text/make-pdf-vectors.mjs
//
// Ground truth = the Arabic lines in CORPUS (normal letters, reading order). Broken inputs are
// made WITHOUT the page's own reordering code:
//   pdftotext / pdftotext-raw  a real PDF printed by Chromium from the corpus, extracted by
//                              poppler's pdftotext (reading order + direction marks; -raw: words
//                              last-to-first, each word in its own right-to-left mark). Both copy
//                              the lam-alef ligature as ال (السلام → السالم).
//   visual-forms               the corpus shaped into presentation forms, then put in display
//                              order by CHROMIUM's own layout (x position of every character),
//                              brackets drawn mirrored: what old PDF makers store and copy gives.
//   visual-letters             the same with normal letters (forms already undone).
//   logical-forms              presentation forms in reading order (must only be un-shaped).
//   logical                    the corpus itself (must come back unchanged).
import { createRequire } from "module";
import { execFileSync, spawnSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const pdf = require(path.join(root, "docs/fix-arabic-text/pdf.js"));
const { chromium } = require("playwright");

export const CORPUS = [
  "السلام عليكم ورحمة الله وبركاته",
  "تعلم اللغة العربية مجانا على الإنترنت",
  "فاتورة رقم 1042 بتاريخ 2026/12/18",
  "المبلغ الإجمالي 1,250.50 ريال سعودي",
  "خصم 15% على جميع المنتجات حتى نهاية الشهر",
  "الشركة العربية Pele360 Studio للبرمجيات",
  "رقم الهاتف 0501234567 والبريد info@example.com",
  "لا إله إلا الله",
  "الإسلام دين السلام",
  "لأن الطلاب لا يحضرون خلال العطلة",
  "علاقة العمل بين الطرفين مستمرة",
  "قال المدير إن النتائج ممتازة هذا العام",
  "مدينة الرياض عاصمة المملكة العربية السعودية",
  "الدرس الأول (مقدمة) والدرس الثاني (تطبيق)",
  "قال: «الصبر مفتاح الفرج»",
  "هل تريد المتابعة؟ نعم، بالتأكيد",
  "تاريخ الإصدار ١٤٤٨/٠٦/٢٧ هـ",
  "عدد الموظفين ٢٥٠ موظفا في ٣ فروع",
  "بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ",
  "الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ",
  "نظام إدارة المحتوى WordPress الإصدار 6.5",
  "سعر السهم ارتفع إلى 45.20 دولارا اليوم",
  "يبدأ الاجتماع الساعة 10:30 صباحا",
  "المادة 5 من نظام العمل",
  "تم إرسال الطلب بنجاح إلى العميل",
  "الصفحة 12 من 40",
  "مرحبا بكم في متجرنا الإلكتروني الجديد",
  "شروط الاستخدام وسياسة الخصوصية",
  "يرجى مراجعة البريد الإلكتروني لتأكيد الحساب",
  "ضريبة القيمة المضافة 15 بالمئة",
  "الاتصال بالدعم الفني متاح على مدار الساعة",
  "القاهرة ودبي والدوحة وعمّان",
];

// ---- presentation-form shaper (reading order), from the Unicode form table in pdf.js ----
const SHAPES = new Map(); // base letter(s) -> { isolated, final, initial, medial }
for (const [cp, tag] of pdf.FORM) {
  if (cp < 0xfe80) continue; // the FE80-FEFC block covers the Arabic alphabet and lam-alef
  const base = String.fromCodePoint(cp).normalize("NFKC");
  if (!SHAPES.has(base)) SHAPES.set(base, {});
  const s = SHAPES.get(base);
  if (!s[tag]) s[tag] = String.fromCodePoint(cp);
}
const isMark = (c) => /[\u064b-\u065f\u0670]/.test(c);
const dual = (c) => !!(SHAPES.get(c) && SHAPES.get(c).initial) || c === "\u0640";
const joins = (c) => !!(SHAPES.get(c) && SHAPES.get(c).final) || c === "\u0640";
function shape(text) {
  const ch = Array.from(text), out = [];
  for (let i = 0; i < ch.length; i++) {
    let c = ch[i];
    if (!SHAPES.has(c)) { out.push(c); continue; }
    let j = i + 1, marks = "";
    while (j < ch.length && isMark(ch[j])) marks += ch[j++];
    if (c === "\u0644" && !marks && j < ch.length && SHAPES.has("\u0644" + ch[j])) { c = "\u0644" + ch[j]; i = j; j++; while (j < ch.length && isMark(ch[j])) marks += ch[j++]; }
    let p = out.length - 1; while (p >= 0 && isMark(out[p])) p--;
    const prevBase = p >= 0 ? out[p].normalize("NFKC").slice(-1) : "";
    const joinPrev = p >= 0 && dual(prevBase) && joins(c[0]) && out[p].normalize("NFKC") !== "\u0644\u0627" && !/^\u0644./.test(out[p].normalize("NFKC"));
    let k = j; const next = ch[k];
    const joinNext = c.length === 1 && dual(c) && next && joins(next);
    const s = SHAPES.get(c);
    const form = joinPrev && joinNext ? s.medial : joinPrev ? s.final : joinNext ? s.initial : s.isolated;
    // the previous letter learned only now that it joins forward: fix its shape
    if (joinPrev && p >= 0) {
      const pb = out[p].normalize("NFKC"), ps = SHAPES.get(pb), pp = FORM_OF(out[p]);
      if (ps) out[p] = pp === "final" || pp === "medial" ? ps.medial || out[p] : ps.initial || out[p];
    }
    out.push(form || c);
    for (const m of marks) out.push(m);
    i = j - 1;
  }
  return out.join("");
}
function FORM_OF(c) { return pdf.FORM.get(c.codePointAt(0)); }

// pdftotext puts harakat (shadda, fatha …) of fully voweled lines on lines of their own, so voweled
// lines are only used for the display-order cases.
const PDF_LINES = CORPUS.filter((l) => !/[\u064b-\u0652]/.test(l));

// Display order with normal letters: every form → its letter; a lam-alef ligature drawn in display
// order reads alef first (ﻻ → ال), as when the whole line is simply stored backwards.
const lettersOf = (v) => Array.from(v).map((c) => { const n = c.normalize("NFKC"); return /^\u0644./.test(n) && n.length === 2 ? n[1] + n[0] : pdf.FORM.has(c.codePointAt(0)) ? n : c; }).join("");

const MIRROR = { "(": ")", ")": "(", "[": "]", "]": "[", "\u00ab": "\u00bb", "\u00bb": "\u00ab" };

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const html = `<html><head><meta charset="utf-8"><style>body{font:20px "DejaVu Sans",sans-serif}p{white-space:pre;margin:0 0 8px}</style></head><body>` +
    PDF_LINES.map((l) => `<p dir="rtl" lang="ar">${l.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</p>`).join("") + `</body></html>`;

  // 1) real PDF → pdftotext
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pdfvec-"));
  await page.setContent(html);
  await page.pdf({ path: path.join(tmp, "c.pdf"), width: "1400px", height: "2400px" });
  const pt = (args) => execFileSync("pdftotext", [...args, path.join(tmp, "c.pdf"), "-"], { encoding: "utf8" }).replace(/\f/g, "").split("\n").filter((l) => l.trim());
  const def = pt([]), raw = pt(["-raw"]);
  if (def.length !== PDF_LINES.length || raw.length !== PDF_LINES.length) throw new Error(`pdftotext gave ${def.length}/${raw.length} lines for ${PDF_LINES.length}`);

  // 2) display order from Chromium's layout of the shaped text
  const shaped = CORPUS.map(shape);
  const visual = await page.evaluate((lines) => {
    document.body.innerHTML = "";
    return lines.map((line) => {
      const p = document.createElement("p"); p.dir = "rtl"; p.style.whiteSpace = "pre"; p.textContent = line;
      document.body.appendChild(p);
      const node = p.firstChild, chars = Array.from(line), out = [];
      let off = 0;
      chars.forEach((c, i) => {
        const r = document.createRange(); r.setStart(node, off); r.setEnd(node, off + c.length); off += c.length;
        const rect = r.getClientRects()[0] || r.getBoundingClientRect();
        out.push({ c, i, x: Math.round((rect.left + rect.right) * 50) / 100 });
      });
      return out;
    });
  }, shaped);
  const vis = visual.map((chars) => {
    // marks share their letter's box: keep them right after it
    const sorted = chars.slice().sort((a, b) => a.x - b.x || a.i - b.i);
    return sorted.map((o) => MIRROR[o.c] || o.c).join("");
  });
  await browser.close();

  const cases = [];
  CORPUS.forEach((l, i) => {
    cases.push({ kind: "logical", input: l, expect: l, order: "keep" });
    cases.push({ kind: "logical-forms", input: shaped[i], expect: l, order: "keep" });
    cases.push({ kind: "visual-forms", input: vis[i], expect: l, order: "letters" });
    cases.push({ kind: "visual-letters", input: lettersOf(vis[i]), expect: l, order: "letters" });
  });
  PDF_LINES.forEach((l, i) => {
    cases.push({ kind: "pdftotext", input: def[i], expect: l, order: "keep" });
    cases.push({ kind: "pdftotext-raw", input: raw[i], expect: l, order: "words" });
  });
  // whole documents (how people paste): auto-detection sees all lines at once
  cases.push({ kind: "doc-pdftotext", input: def.join("\n"), expect: PDF_LINES.join("\n"), order: "keep" });
  cases.push({ kind: "doc-pdftotext-raw", input: raw.join("\n"), expect: PDF_LINES.join("\n"), order: "words" });
  cases.push({ kind: "doc-visual-forms", input: vis.join("\n"), expect: CORPUS.join("\n"), order: "letters" });
  cases.push({ kind: "doc-visual-letters", input: vis.map(lettersOf).join("\n"), expect: CORPUS.join("\n"), order: "letters" });
  const out = { generated: "node tools/fix-arabic-text/make-pdf-vectors.mjs (Chromium " + (await chromiumVersion()) + ", " + spawnSync("pdftotext", ["-v"], { encoding: "utf8" }).stderr.split("\n")[0] + ")", cases };
  fs.writeFileSync(path.join(here, "pdf-vectors.json"), JSON.stringify(out, null, 1) + "\n");
  console.log("wrote", cases.length, "cases to tools/fix-arabic-text/pdf-vectors.json");
}
async function chromiumVersion() { const b = await chromium.launch(); const v = b.version(); await b.close(); return v; }
main().catch((e) => { console.error(e); process.exit(1); });
