// Tests the "many invoices → one Excel file" part of the ZATCA QR page (docs/zatca-qr/scan.js):
// payload → row (fields must equal decodeQr, which is checked against the Actor's Python vectors),
// Riyadh time, duplicate check, exact sums, and that the XLSX opens in Python's openpyxl with
// VAT numbers kept as text, Arabic intact and numbers as numbers.
//   node tools/zatca-qr/scan-test.mjs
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
const Z = require(path.join(docs, "zatca-qr/zatca.js"));
const Sc = require(path.join(docs, "zatca-qr/scan.js"));
const Zip = require(path.join(docs, "assets/zip.js"));
let n = 0;
const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const ok = (c, m) => { assert.ok(c, m); n++; };

const qr = (seller, vat, ts, total, vatTotal) =>
  Z.buildQr(Z.normalizeInvoice({ sellerName: seller, vatNumber: vat, timestamp: ts, invoiceTotal: total, vatTotal: vatTotal }, true));

// ---------- exact money ----------
eq(Sc.toCents("1150.00"), 115000n); eq(Sc.toCents("0.1"), 10n); eq(Sc.toCents("7"), 700n);
eq(Sc.toCents("1,234.56"), 123456n); eq(Sc.toCents("2.345"), 235n, "half-up on 3rd decimal"); eq(Sc.toCents("2.344"), 234n);
eq(Sc.toCents("abc"), null); eq(Sc.toCents(""), null); eq(Sc.centsStr(5n), "0.05"); eq(Sc.centsStr(115000n), "1150.00");

// ---------- payload → row ----------
const p1 = qr("شركة المثال للتجارة", "300000000000003", "2026-12-15T17:30:00+03:00", "115.00", "15.00");
const r1 = Sc.rowFromPayload(Z, { file: "a.jpg", page: 0 }, p1);
eq(r1.status, "ok"); eq(r1.fields, Z.decodeQr(p1).fields, "same fields as the single-invoice reader");
eq(r1.fields.sellerName, "شركة المثال للتجارة"); eq(r1.fields.timestamp, "2026-12-15T14:30:00Z"); eq(r1.warnings, []);
const none = Sc.rowFromPayload(Z, { file: "b.jpg" }, null);
eq(none.status, "no-qr"); ok(/image/.test(none.error));
eq(Sc.rowFromPayload(Z, { file: "c.pdf", page: 2 }, "").error, "No QR code found on this page.");
const url = Sc.rowFromPayload(Z, { file: "d.png" }, "https://example.com/menu");
eq(url.status, "not-zatca"); ok(/not a ZATCA/.test(url.error));
// the widely published sample (VAT not 15% inside the total) keeps its warning
const sample = "AQxCb2JzIFJlY29yZHMCDzMxMDEyMjM5MzUwMDAwMwMUMjAyMi0wNC0yNVQxNTozMDowMFoEBzEwMDAuMDAFBjE1MC4wMA==";
const rs = Sc.rowFromPayload(Z, { file: "s.png" }, sample);
eq(rs.status, "ok"); eq(rs.fields.sellerName, "Bobs Records"); ok(rs.warnings.some((w) => /15%/.test(w)));
// every decodable vector from the Actor: same fields and warnings as decodeQr
const V = JSON.parse(fs.readFileSync(path.join(here, "vectors.json"), "utf8"));
let vk = 0;
for (const v of V.payloads) {
  const r = Sc.rowFromPayload(Z, { file: "v" }, v.input);
  if (v.expect.ok) { eq(r.status, "ok"); eq(r.fields, v.expect.ok.fields); eq(r.warnings, v.expect.ok.warnings); eq(r.phase, v.expect.ok.phase); vk++; }
  else eq(r.status, String(v.input).trim() ? "not-zatca" : "no-qr", "Actor rejects it, so the sheet says Not a ZATCA QR (empty = no QR)");
}
ok(vk >= 5, "Actor decode vectors used: " + vk);

// ---------- Riyadh time ----------
eq(Sc.riyadhTime(Z, "2026-12-15T14:30:00Z"), "2026-12-15 17:30");
eq(Sc.riyadhTime(Z, "2026-12-31T22:10:00Z"), "2027-01-01 01:10", "crosses midnight and year");
eq(Sc.riyadhTime(Z, "2026-12-15T09:00:00+05:00"), "2026-12-15 07:00");
eq(Sc.riyadhTime(Z, "2026-12-15T09:00:00"), "2026-12-15 09:00", "no zone: as written");
eq(Sc.riyadhTime(Z, "garbage"), ""); eq(Sc.riyadhTime(Z, ""), "");

// ---------- duplicates + sums ----------
const p2 = qr("مؤسسة النخيل", "310122393500003", "2026-12-16T09:00:00Z", "57.50", "7.50");
const p3 = qr("Example Trading Co.", "300000000000003", "2026-12-17T10:00:00Z", "0.10", "0.05");
const rows = Sc.markDuplicates([
  Sc.rowFromPayload(Z, { file: "1.jpg" }, p1), Sc.rowFromPayload(Z, { file: "2.pdf", page: 1 }, p2),
  Sc.rowFromPayload(Z, { file: "3.jpg" }, p1), Sc.rowFromPayload(Z, { file: "4.jpg" }, null),
  Sc.rowFromPayload(Z, { file: "5.png" }, "hello"), Sc.rowFromPayload(Z, { file: "6.png" }, p3)]);
ok(rows[2].warnings.some((w) => /invoice #1/.test(w)), "third file = first invoice twice");
eq(rows[0].warnings, []); eq(rows[1].warnings, []);
const s = Sc.summarise(rows);
eq([s.files, s.ok, s.noQr, s.notZatca], [6, 4, 1, 1]);
eq(s.total, 11500n + 5750n + 11500n + 10n, "exact sum, duplicates still counted (flagged, not dropped)");
eq(s.vat, 1500n + 750n + 1500n + 5n);
eq(s.sellers.map((x) => [x.vatNumber, x.count, x.total]), [["300000000000003", 3, 23010n], ["310122393500003", 1, 5750n]]);
eq(s.withWarnings, 2, "duplicate + 0.05 VAT on 0.10 (not 15%) flagged");

// ---------- sheets + XLSX ----------
const sh = Sc.sheets(Z, rows);
eq(sh.map((x) => x.name), ["Invoices", "By seller", "Summary"]);
eq(sh[0].rows.length, 7); eq(sh[0].rows[1][5], { t: "s", v: "300000000000003" }, "VAT number is a text cell");
eq(sh[0].rows[1][8], { t: "n", v: "115.00" }); eq(sh[0].rows[1][10], { t: "n", v: "100.00" }, "excl. VAT");
eq(sh[0].rows[4][3].v, "No QR found"); eq(sh[0].rows[4][8].v, "", "no amount for a missing QR");
const bytes = Sc.xlsx(Zip.zip, sh, new Date(2026, 11, 22, 8, 0, 0));
ok(bytes[0] === 0x50 && bytes[1] === 0x4b, "zip magic");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "zscan-"));
const file = path.join(tmp, "t.xlsx");
fs.writeFileSync(file, bytes);
const py = `
import json, sys, openpyxl
wb = openpyxl.load_workbook(sys.argv[1])
out = {}
for ws in wb.worksheets:
    out[ws.title] = [[c.value for c in r] for r in ws.iter_rows()]
out["_types"] = [type(c.value).__name__ for c in wb["Invoices"][2]]
out["_fmt"] = wb["Invoices"]["I2"].number_format
print(json.dumps(out, ensure_ascii=False))
`;
const got = JSON.parse(execFileSync("python3", ["-c", py, file], { encoding: "utf8" }));
eq(Object.keys(got).slice(0, 3), ["Invoices", "By seller", "Summary"]);
const inv = got.Invoices;
eq(inv[1][1], "1.jpg"); eq(inv[1][4], "شركة المثال للتجارة"); eq(inv[1][5], "300000000000003");
eq(inv[1][6], "2026-12-15 17:30"); eq(inv[1][8], 115); eq(inv[1][9], 15); eq(inv[1][10], 100);
eq(inv[2][2], 1, "PDF page number"); eq(inv[2][4], "مؤسسة النخيل");
eq(got._types[5], "str", "VAT number read back as text"); eq(got._types[8], "float");
eq(got._fmt, "#,##0.00");
ok(/invoice #1/.test(inv[3][12]), "duplicate note in the sheet");
eq(inv[4][3], "No QR found"); eq(inv[5][3], "Not a ZATCA QR");
const sumSheet = Object.fromEntries(got.Summary.slice(1, 9).map((r) => [r[0], r[1]]));
eq(sumSheet["Invoices with a ZATCA QR · فواتير برمز صالح"], 4);
eq(sumSheet["Total incl. VAT · الإجمالي شامل الضريبة"], 287.6);
eq(sumSheet["VAT shown on the invoices · الضريبة الظاهرة"], 37.55);
eq(got["By seller"][1].slice(0, 3), ["شركة المثال للتجارة", "300000000000003", 3]);
// XML-unsafe characters in a file name do not break the workbook
const odd = Sc.sheets(Z, [Sc.rowFromPayload(Z, { file: 'a<b>&"c\u0001.jpg' }, p1)]);
fs.writeFileSync(file, Sc.xlsx(Zip.zip, odd));
const got2 = JSON.parse(execFileSync("python3", ["-c", py, file], { encoding: "utf8" }));
eq(got2.Invoices[1][1], 'a<b>&"c.jpg');
fs.rmSync(tmp, { recursive: true, force: true });

console.log("scan-test: " + n + " checks passed");
