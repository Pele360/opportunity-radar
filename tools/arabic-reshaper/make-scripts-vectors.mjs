// Build test vectors for the Persian, Urdu and Hebrew support of docs/arabic-reshaper/shape.js.
// Needs Playwright's Chromium and Python + Pillow, so it runs locally, not in CI; CI runs
// scripts-test.mjs on the committed scripts-vectors.json.
//
//   node tools/arabic-reshaper/make-scripts-vectors.mjs
//
// Two oracles that do not use our reordering or our letter-joining rules:
//   1. ORDER: our shapes-only output (reading order) is laid out by CHROMIUM in a right-to-left
//      paragraph; sorting its characters by x position (brackets drawn mirrored) gives the display
//      order. Our reversed output must equal it character for character.
//   2. PIXELS: the original line drawn by Chromium (HarfBuzz joins the letters itself, right to
//      left) and our output drawn strictly left to right with NO shaping help (unicode-bidi:
//      bidi-override) must give the same picture in the same font. This checks the letter shapes
//      (initial / medial / final / isolated) that the order oracle cannot see.
// A line is written to the vectors only if both oracles agree; otherwise the script fails.
import { createRequire } from "module";
import { execFileSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const R = require(path.join(root, "docs/arabic-reshaper/shape.js"));
const { chromium } = require("playwright");

// script → font with every needed glyph on this machine (DejaVu Sans lacks the Urdu ہ ے ۓ forms).
export const CORPUS = [
  ["fa", "DejaVu Sans", "سلام، حال شما چطور است؟"],
  ["fa", "DejaVu Sans", "می\u200cخواهم یک کتاب فارسی بخرم"],
  ["fa", "DejaVu Sans", "گزارش ماهانه فروش ۱۴۰۵"],
  ["fa", "DejaVu Sans", "پژوهشگاه زبان و ادبیات"],
  ["fa", "DejaVu Sans", "خانه\u200cی ما در تهران است"],
  ["fa", "DejaVu Sans", "قیمت ۲۵۰ هزار تومان (با تخفیف)"],
  ["fa", "DejaVu Sans", "نام کاربری: Pele360"],
  ["fa", "DejaVu Sans", "چگونه ژاکت گرم بخریم"],
  ["fa", "DejaVu Sans", "برنامه\u200cنویسی با پایتون ۳"],
  ["fa", "DejaVu Sans", "کیف پول گوشی"],
  ["fa", "FreeSerif", "پیشنهاد ویژه برای مشتریان"],
  ["ur", "FreeSerif", "پاکستان میں خوش آمدید"],
  ["ur", "FreeSerif", "آپ کا شکریہ"],
  ["ur", "FreeSerif", "یہ کتاب بہت اچھی ہے"],
  ["ur", "FreeSerif", "ٹرین لاہور سے کراچی جائے گی"],
  ["ur", "FreeSerif", "بڑا گھر اور چھوٹا باغ"],
  ["ur", "FreeSerif", "اردو زبان ۲۰۲۶"],
  ["ur", "FreeSerif", "ڈاک خانہ کہاں ہے؟"],
  ["ur", "FreeSerif", "ہم نے نیا کام شروع کیا"],
  ["he", "DejaVu Sans", "שלום עולם"],
  ["he", "DejaVu Sans", "שָׁלוֹם עֲלֵיכֶם"],
  ["he", "DejaVu Sans", "המחיר הוא 120 ש״ח"],
  ["he", "DejaVu Sans", "פגישה ב-10:30 (חדר ישיבות)"],
  ["he", "DejaVu Sans", "ברוכים הבאים ל-Pele360"],
  ["he", "DejaVu Sans", "תודה רבה!"],
  ["he", "DejaVu Sans", "ספר בראשית, פרק א׳"],
  ["he", "DejaVu Sans", "בְּרֵאשִׁית בָּרָא אֱלֹהִים"],
  ["ar", "DejaVu Sans", "ذهبت إلى المستشفى"],
  ["ar", "DejaVu Sans", "السلام عليكم ورحمة الله"],
];

// Every joined shape → the isolated shape of the same letter (what a reshaper that forgets joining gives).
const pdf = require(path.join(root, "docs/fix-arabic-text/pdf.js"));
const ISO = new Map();
for (const [cp, tag] of pdf.FORM) if (tag === "isolated") { const b = String.fromCodePoint(cp).normalize("NFKC"); if (!ISO.has(b)) ISO.set(b, String.fromCodePoint(cp)); }
const isolated = (s) => Array.from(s).map((ch) => (pdf.FORM.has(ch.codePointAt(0)) && ISO.get(ch.normalize("NFKC"))) || ch).join("");
const MIRROR = { "(": ")", ")": "(", "[": "]", "]": "[", "\u00ab": "\u00bb", "\u00bb": "\u00ab" };
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "rsvec-"));
  const cases = [], pairs = [];
  let bad = 0;
  for (let n = 0; n < CORPUS.length; n++) {
    const [lang, font, line] = CORPUS[n];
    const shapes = R.convert(line, { reverse: false }).text, display = R.convert(line).text;
    // 1) Chromium's display order of our shapes-only output
    const chars = await page.evaluate((s) => {
      document.body.innerHTML = "";
      const p = document.createElement("p"); p.dir = "rtl"; p.style.whiteSpace = "pre"; p.style.font = "20px 'DejaVu Sans'"; p.textContent = s;
      document.body.appendChild(p);
      const node = p.firstChild, out = []; let off = 0;
      Array.from(s).forEach((c, i) => {
        const r = document.createRange(); r.setStart(node, off); r.setEnd(node, off + c.length); off += c.length;
        const rect = r.getClientRects()[0] || r.getBoundingClientRect();
        out.push({ c, i, x: Math.round((rect.left + rect.right) * 50) / 100 });
      });
      return out;
    }, shapes);
    // A mark has its letter's box (Hebrew points may get a zero-width box at the letter's edge):
    // order by the letter, keep marks right after it.
    const isMark = (c) => /[\u0591-\u05c7\u0610-\u061a\u064b-\u065f\u0670]/.test(c);
    const units = [];
    chars.forEach((o) => { if (isMark(o.c) && units.length) units[units.length - 1].s += o.c; else units.push({ s: o.c, x: o.x, i: o.i }); });
    const oracle = units.slice().sort((a, b) => a.x - b.x || a.i - b.i).map((u) => (MIRROR[u.s] || u.s)).join("");
    const orderOk = oracle === display;
    // 2) pixels: original in a right-to-left paragraph vs our output forced left to right
    await page.setContent(`<html><head><meta charset="utf-8"><style>body{margin:0;background:#fff}
      span{display:inline-block;padding:6px 10px;font:36px '${font}';color:#000;white-space:pre;font-kerning:none}</style></head><body>
      <div><span id="a" dir="rtl" lang="${lang}">${esc(line)}</span></div>
      <div><span id="b" dir="ltr" style="unicode-bidi:bidi-override;direction:ltr">${esc(display)}</span></div>
      <div><span id="c" dir="ltr" style="unicode-bidi:bidi-override;direction:ltr">${esc(isolated(display))}</span></div></body></html>`);
    const a = path.join(tmp, n + "a.png"), b = path.join(tmp, n + "b.png"), c = path.join(tmp, n + "c.png");
    await page.locator("#a").screenshot({ path: a });
    await page.locator("#b").screenshot({ path: b });
    await page.locator("#c").screenshot({ path: c });
    pairs.push([a, b, c]);
    cases.push({ lang, font, input: line, shapes, expect: display, orderOk });
  }
  await browser.close();
  // Pixel comparison in Python (Pillow): ink pixels that differ / ink pixels.
  // Ink = dark pixels. A pixel counts as different only if the other picture has no ink within 1 px
  // (HarfBuzz may place a letter a fraction of a pixel differently; a wrong letter SHAPE differs by far
  // more). Sensitivity check: the same line with every letter in its isolated (unjoined) shape must
  // differ clearly, or the comparison proves nothing for that line.
  const py = `
import sys, json
from PIL import Image, ImageChops, ImageFilter
def ink(path, w, h):
    I = Image.open(path).convert("L"); C = Image.new("L", (w, h), 255); C.paste(I, (0, 0))
    return C.point(lambda p: 255 if p < 128 else 0)
def miss(X, Y):  # ink of X with no ink of Y within 1 px
    return sum(1 for v in ImageChops.subtract(X, Y.filter(ImageFilter.MaxFilter(3))).tobytes() if v)
out = []
for a, b, c in json.load(sys.stdin):
    ws = [Image.open(p).width for p in (a, b, c)]; hs = [Image.open(p).height for p in (a, b, c)]
    w, h = max(ws), max(hs)
    A, B, C = ink(a, w, h), ink(b, w, h), ink(c, w, h)
    n = sum(1 for v in A.tobytes() if v) or 1
    out.append([miss(A, B) + miss(B, A), n, abs(ws[0] - ws[1]), miss(A, C) + miss(C, A)])
print(json.dumps(out))`;
  const px = JSON.parse(execFileSync("python3", ["-c", py], { input: JSON.stringify(pairs), encoding: "utf8" }));
  cases.forEach((c, i) => {
    const [diff, ink, wd, unjoined] = px[i];
    c.pixels = { differ: diff, ink, unjoinedDiffer: unjoined };
    // ≤4% (Chromium draws a few marks, e.g. the madda of آ, a pixel or two off its spot in our forms)
    // and at least 10 times less than the unjoined version differs.
    const pixOk = diff / ink <= 0.04 && wd <= 2;
    const sensitive = c.lang === "he" || (unjoined / ink >= 0.05 && unjoined >= 10 * diff); // Hebrew has no joined shapes
    if (!c.orderOk || !pixOk || !sensitive) { bad++; console.error("DISAGREE", c.lang, c.input, "order", c.orderOk, "pixels", diff + "/" + ink, "width", wd, "unjoined", unjoined, pairs[i].join(" ")); }
    delete c.orderOk;
  });
  if (bad) { console.error(bad + " line(s) failed; vectors NOT written"); process.exit(1); }
  const out = { generated: "node tools/arabic-reshaper/make-scripts-vectors.mjs (Chromium " + (await chromiumVersion()) + "; order = Chromium layout, shapes = pixel match vs Chromium's own RTL drawing)", cases };
  fs.writeFileSync(path.join(here, "scripts-vectors.json"), JSON.stringify(out, null, 1) + "\n");
  console.log("wrote", cases.length, "cases; worst pixel difference", Math.max(...cases.map((c) => c.pixels.differ / c.pixels.ink)).toFixed(4));
}
async function chromiumVersion() { const b = await chromium.launch(); const v = b.version(); await b.close(); return v; }
main().catch((e) => { console.error(e); process.exit(1); });
