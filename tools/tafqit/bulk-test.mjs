// Tests the CSV part of the Amount in Words page (docs/amount-in-words/bulk.js + docs/assets/csv.js):
// amount/currency parsing in cells, decimal-comma refusal, column guesses, free/Pro row limits, and that every
// word cell equals what the single-amount box gives (tafqit.js, itself checked against the Actor's Python by test.mjs).
// The written CSV is read back with Python's csv module.
//   node tools/tafqit/bulk-test.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const docs = path.resolve(here, "../../docs");
const T = require(path.join(docs, "amount-in-words/tafqit.js"));
const B = require(path.join(docs, "amount-in-words/bulk.js"));
const C = require(path.join(docs, "assets/csv.js"));
let n = 0;
const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const ok = (c, m) => { assert.ok(c, m); n++; };
const W = (v, cur = "SAR", o = {}) => T.amountInWords(v, cur, o.miah || "مائة", o.only ?? true, o.tanween ?? true);
const CFG = { currencyCol: -1, currency: "SAR", miah: "مائة", only: true, tanween: true, limit: 100 };

// ---------- currency marks ----------
for (const [s, code] of [["SAR", "SAR"], ["sar", "SAR"], [" aed ", "AED"], ["ر.س", "SAR"], ["ر. س", "SAR"], ["\uFDFC", "SAR"], ["SR", "SAR"],
  ["د.إ", "AED"], ["د.ك", "KWD"], ["د.ب", "BHD"], ["ر.ق", "QAR"], ["ر.ع", "OMR"], ["د.أ", "JOD"], ["ج.م", "EGP"], ["$", "USD"], ["US$", "USD"], ["", ""]])
  eq(B.currencyOf(T, s), code, "currency mark " + JSON.stringify(s));
eq(B.currencyOf(T, "EUR"), null, "unknown code");
eq(B.currencyOf(T, "ريال"), null, "ambiguous word (Saudi/Qatari/Omani) is not guessed");

// ---------- cells → number + currency ----------
const S = (c) => B.splitAmount(T, c);
eq(S("1,200.50 ر.س"), { number: "1,200.50", currency: "SAR" });
eq(S("ر.س 100"), { number: "100", currency: "SAR" });
eq(S("SAR\u00A01,200"), { number: "1,200", currency: "SAR" }, "no-break space");
eq(S("\u200F٣٥٠٠٫٢٥ د.إ"), { number: "٣٥٠٠٫٢٥", currency: "AED" }, "RLM + Arabic digits");
eq(S("US$ 7.25"), { number: "7.25", currency: "USD" });
eq(S("1 200.50"), { number: "1200.50", currency: "" }, "space as thousands separator");
eq(S("EUR 5"), { number: "EUR5", currency: "" }, "unknown mark left for tafqit to reject");
eq(S("  "), { number: "", currency: "" });

// ---------- decimal-comma guard ----------
for (const good of ["1,200", "1,234,567.50", "12,000.5", "١٢٬٠٠٠٫٥٠", "999", "1200.50"]) eq(B.commaProblem(good), "", "ok " + good);
for (const bad of ["1200,50", "5,5", "1,20", "12,00,000", "1,2345", ",5"]) ok(B.commaProblem(bad).includes("decimal comma"), "refused " + bad);

// ---------- conversion: same words as the single-amount box ----------
const rows = [["id", "customer", "Amount"], ["1", "شركة أ", "1235.50"], ["2", "B", "SAR 2,000"], ["3", "C", "99.999"], ["4", "D", ""],
  ["5", "E", "abc"], ["6", "F", "1200,50"], ["7", "G", "AED 10"], ["8", "H", "-5"], ["9", "I", "١٠١"]];
{
  const r = B.convertRows(T, rows, { ...CFG, amountCol: 2 });
  eq(r.rows[0], ["id", "customer", "Amount", "Amount_arabic", "Amount_english", "Amount_note"], "header");
  eq(r.rows[1], ["1", "شركة أ", "1235.50", W("1235.50").arabic, W("1235.50").english, ""], "row 1");
  eq(r.rows[1][3], "فقط ألف ومائتان وخمسة وثلاثون ريالًا سعوديًا وخمسون هللةً لا غير", "known words");
  eq(r.rows[2].slice(3, 5), [W("2000").arabic, W("2000").english], "SAR mark stripped");
  eq(r.rows[3].slice(3), [W("99.999").arabic, W("99.999").english, "rounded 99.999 to 100.00 (2 decimals for SAR)"], "rounding note");
  eq(r.rows[4].slice(3), ["", "", ""], "empty cell left empty");
  eq(r.rows[5][3] + r.rows[5][4], "", "unreadable → no words");
  ok(r.rows[5][5].startsWith("not a number"), "unreadable → reason");
  ok(r.rows[6][5].includes("decimal comma"), "decimal comma refused, not read as 120050");
  ok(r.rows[7][5].includes("the cell says AED but the currency from box 1 is SAR"), "currency clash");
  eq(r.rows[8][5], "negative amounts are not supported");
  eq(r.rows[9][3], W("101").arabic, "Arabic-Indic digits");
  eq([r.total, r.done, r.limited, r.converted, r.failed, r.rounded, r.empty], [9, 9, false, 4, 4, 1, 1], "counts");
}
// options from box 1 are passed through
{
  const o = { miah: "مئة", only: false, tanween: false };
  const r = B.convertRows(T, [["a"], ["250"], ["1250.750"]], { ...CFG, ...o, currency: "KWD", amountCol: 0 });
  eq(r.rows[1].slice(1, 3), [W("250", "KWD", o).arabic, W("250", "KWD", o).english]);
  eq(r.rows[2].slice(1, 3), [W("1250.750", "KWD", o).arabic, W("1250.750", "KWD", o).english], "3-decimal currency");
  ok(!r.rows[1][1].includes("فقط") && !r.rows[1][1].includes("\u064B"), "only/tanween off");
}
// a currency column per row
{
  const data = [["amount", "currency"], ["10", "aed"], ["10", "KWD"], ["10", ""], ["10", "EUR"], ["$10", "USD"], ["$10", "SAR"]];
  const r = B.convertRows(T, data, { ...CFG, amountCol: 0, currencyCol: 1 });
  eq(r.rows[0], ["amount", "amount_arabic", "amount_english", "amount_note", "currency"]);
  eq(r.rows[1][1], W("10", "AED").arabic, "lower-case code");
  eq(r.rows[2][2], W("10", "KWD").english);
  eq(r.rows[3][1], W("10", "SAR").arabic, "empty currency cell → box 1's currency");
  ok(r.rows[4][3].startsWith("unknown currency \"EUR\""), "unknown currency in column");
  eq(r.rows[5][2], W("10", "USD").english, "$ matches USD column");
  ok(r.rows[6][3].includes("the cell says USD but the currency from the currency column is SAR"));
  eq(B.convertRows(T, data, { ...CFG, amountCol: 0, currencyCol: 0 }).error, "The currency column can't be the amount column.");
}
// errors, ragged rows
{
  eq(B.convertRows(T, [], { ...CFG, amountCol: 0 }).error, "The file is empty.");
  eq(B.convertRows(T, rows, { ...CFG, amountCol: 9 }).error, "Pick the column that holds the amounts.");
  eq(B.convertRows(T, rows, { ...CFG, amountCol: -1 }).error, "Pick the column that holds the amounts.");
  const r = B.convertRows(T, [["a"], ["x", "5"], ["y"]], { ...CFG, amountCol: 1 });
  eq(r.rows, [["a", "", "column 2_arabic", "column 2_english", "column 2_note"], ["x", "5", W("5").arabic, W("5").english, ""], ["y", "", "", "", ""]]);
}
// formula guard on produced cells only (error text quoting a user's "=..." cell)
{
  const r = B.convertRows(T, [["a"], ["=1+1"]], { ...CFG, amountCol: 0 });
  eq(r.rows[1][0], "=1+1", "user's cell untouched");
  ok(r.rows[1][3].startsWith("not a number"), "note does not start with =");
}

// ---------- column guesses ----------
eq(B.guessAmountColumn(T, rows), 2, "column named Amount");
eq(B.guessAmountColumn(T, [["id", "qty", "x"], ["1", "5", "a"], ["2", "7", "b"]]), 1, "no amount name → rightmost numeric column");
eq(B.guessAmountColumn(T, [["رقم", "المبلغ", "ملاحظة"], ["1", "١٬٢٠٠", "x"], ["2", "300 ر.س", ""]]), 1, "Arabic header المبلغ");
eq(B.guessAmountColumn(T, [["name"], ["x"]]), -1, "no numeric column");
eq(B.guessAmountColumn(T, [["a"]]), -1, "header only");
eq(B.guessCurrencyColumn(T, [["amount", "العملة"], ["1", "SAR"]]), 1, "named العملة");
eq(B.guessCurrencyColumn(T, [["amount", "c"], ["1", "SAR"], ["2", "د.إ"], ["3", ""]]), 1, "values are codes");
eq(B.guessCurrencyColumn(T, rows), -1, "none");

// ---------- limits: free 100 rows, Pro 100,000 ----------
{
  const big = [["amount"]].concat(Array.from({ length: 250 }, (_, i) => [String(i * 7 + 0.25)]));
  const f = B.convertRows(T, big, { ...CFG, amountCol: 0, limit: B.FREE_LIMIT });
  eq([B.FREE_LIMIT, f.done, f.total, f.limited, f.rows.length], [100, 100, 250, true, 101], "free limit");
  const p = B.convertRows(T, big, { ...CFG, amountCol: 0, limit: B.PRO_LIMIT });
  eq([B.PRO_LIMIT, p.done, p.limited, p.converted], [100000, 250, false, 250], "Pro limit");
  for (let i = 1; i <= 250; i++) if (p.rows[i][1] !== W(big[i][0]).arabic || p.rows[i][2] !== W(big[i][0]).english) assert.fail("row " + i);
  n += 250;
}

// ---------- end to end: bytes in → CSV out → Python's csv module reads it ----------
{
  const src = "\uFEFFرقم;العميل;الإجمالي;العملة\r\n1;\"شركة; أ\";1,250.750;KWD\r\n2;B;٣٥٠٠٫٢٥ د.إ;\r\n3;C;1200,50;SAR\r\n";
  const dec = C.decodeBytes(new TextEncoder().encode(src)), p = C.parseCsv(dec.text);
  eq(p.delimiter, ";");
  const a = B.guessAmountColumn(T, p.rows), c = B.guessCurrencyColumn(T, p.rows);
  eq([a, c], [2, 3], "guesses on a semicolon file");
  const r = B.convertRows(T, p.rows, { ...CFG, currency: "AED", amountCol: a, currencyCol: c });
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "tf-")), "out.csv");
  fs.writeFileSync(file, C.writeCsv(r.rows, p.delimiter), "utf8");
  const py = JSON.parse(execFileSync("python3", ["-I", "-c",
    "import csv,json,sys\nwith open(sys.argv[1], encoding='utf-8-sig', newline='') as f: print(json.dumps(list(csv.reader(f, delimiter=';')), ensure_ascii=False))", file], { encoding: "utf8" }));
  eq(py[0], ["رقم", "العميل", "الإجمالي", "الإجمالي_arabic", "الإجمالي_english", "الإجمالي_note", "العملة"]);
  eq(py[1], ["1", "شركة; أ", "1,250.750", W("1250.750", "KWD").arabic, W("1250.750", "KWD").english, "", "KWD"]);
  eq(py[2].slice(3, 5), [W("3500.25", "AED").arabic, W("3500.25", "AED").english], "empty currency cell → default AED");
  ok(py[3][5].includes("decimal comma"), "decimal comma row explained in the file");
}

console.log("amount-in-words CSV bulk: " + n + " checks OK");
