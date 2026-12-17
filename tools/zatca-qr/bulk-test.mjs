// Tests the bulk part of the ZATCA QR page (docs/zatca-qr/bulk.js): CSV reading, column mapping,
// rows → QR payloads (must equal the single-invoice path, which is checked against the Actor's Python
// vectors), the free/Pro limits, results.csv, and that the ZIP opens in Python's zipfile.
//   node tools/zatca-qr/bulk-test.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const docs = path.resolve(here, "../../docs/zatca-qr");
const Z = require(path.join(docs, "zatca.js"));
const B = require(path.join(docs, "bulk.js"));
const V = JSON.parse(fs.readFileSync(path.join(here, "vectors.json"), "utf8"));
let n = 0;
const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const ok = (c, m) => { assert.ok(c, m); n++; };

// ---------- CSV reader ----------
eq(B.parseCsv("a,b\r\n1,2\r\n"), [["a", "b"], ["1", "2"]]);
eq(B.parseCsv("\uFEFFa;b\n1;2"), [["a", "b"], ["1", "2"]], "BOM + semicolon");
eq(B.parseCsv("a\tb\n1\t2\n\n\n"), [["a", "b"], ["1", "2"]], "tab + trailing blank lines");
eq(B.parseCsv('a,b\n"x, ""y""\nz",2'), [["a", "b"], ['x, "y"\nz', "2"]], "quotes, comma and newline in a cell");
eq(B.parseCsv('"a;b",c\n1,2'), [["a;b", "c"], ["1", "2"]], "delimiter inside quotes is ignored when detecting");
eq(B.parseCsv(""), []);
eq(B.parseCsv("a,b\n,\n1,2"), [["a", "b"], ["1", "2"]], "empty rows dropped");

// ---------- columns ----------
eq(B.mapHeader(B.TEMPLATE_HEADER).missing, []);
eq(B.mapHeader(["رقم الفاتورة", "اسم البائع", "الرقم الضريبي", "التاريخ", "الإجمالي", "الضريبة"]).missing, [], "Arabic headers");
eq(B.mapHeader(["Seller Name", "VAT Number", "Invoice Date", "Total", "VAT Amount"]).missing, [], "spaced English headers");
eq(B.mapHeader(["seller_name", "timestamp"]).missing, ["vatNumber", "invoiceTotal", "vatTotal"]);
ok(/Missing column/.test(B.buildRows(Z, [["seller_name"], ["x"]], 5).error));
eq(B.buildRows(Z, [], 5).error, "The file is empty.");

// ---------- every all-text vector from the Actor: bulk = single path = Python ----------
const head = ["seller_name", "vat_number", "timestamp", "invoice_total", "vat_total"];
const textVectors = V.invoices.filter((v) => Object.values(v.input).every((x) => typeof x === "string"));
ok(textVectors.length >= 20, "enough vectors");
const rows = [head, ...textVectors.map((v) => [v.input.sellerName, v.input.vatNumber, v.input.timestamp, v.input.invoiceTotal, v.input.vatTotal])];
const res = B.buildRows(Z, rows, 1000);
textVectors.forEach((v, i) => {
  const it = res.items[i];
  if (v.expect.ok) { eq(it.payload, v.expect.ok.payload, "payload row " + (i + 2)); eq(it.fields, v.expect.ok.fields); }
  else eq(it.error, v.expect.error, "error row " + (i + 2));
});
// round trip through a real CSV text (quoting Arabic, commas) gives the same payloads
const csvText = B.resultsCsv([]).slice(0, 1) + rows.map((r) => r.map((c) => /[",\r\n;\t]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c).join(",")).join("\r\n");
const res2 = B.buildRows(Z, B.parseCsv(csvText), 1000);
eq(res2.items.map((x) => x.payload || x.error), res.items.map((x) => x.payload || x.error), "CSV text round trip");

// ---------- template, names, limits, Excel hints ----------
const tpl = B.buildRows(Z, B.parseCsv(B.template()), 5);
eq(tpl.items.map((x) => x.file), ["INV-1001.png", "INV-1002.png", "INV-1003.png"]);
ok(tpl.items.every((x) => !x.error && x.payload), "template rows all valid");
eq(Z.decodeQr(tpl.items[0].payload).fields.sellerName, "شركة المثال للتجارة");
eq(tpl.items[0].fields.timestamp, "2026-12-15T14:30:00Z", "+03:00 written in UTC");
const base = ["Shop", "300000000000003", "2026-12-15T10:00:00Z", "115.00", "15.00"];
const many = [["invoice_number", ...head], ...Array.from({ length: 12 }, (_, i) => [i < 3 ? "A/1" : i === 5 ? "" : "N" + i, ...base])];
const free = B.buildRows(Z, many, B.FREE_LIMIT);
eq(free.items.length, 5); eq(free.total, 12); ok(free.limited);
eq(free.items.map((x) => x.file), ["A_1.png", "A_1-2.png", "A_1-3.png", "N3.png", "N4.png"], "unique safe names");
const pro = B.buildRows(Z, many, B.PRO_LIMIT);
eq(pro.items.length, 12); ok(!pro.limited);
eq(pro.items[5].file, "row-0007.png", "no invoice number → spreadsheet row number");
const sci = B.buildRows(Z, [head, ["Shop", "3E+14", "2026-12-15T10:00:00Z", "115.00", "15.00"]], 5);
ok(/scientific notation/.test(sci.items[0].error), "Excel 3E+14 hint");
eq(B.FREE_LIMIT, 5); eq(B.PRO_LIMIT, 1000);

// ---------- results.csv ----------
const rc = B.resultsCsv([...free.items, { row: 9, invoiceNumber: "=cmd", error: "bad, \"quoted\"" }]);
ok(rc.startsWith("\uFEFF"), "BOM for Excel");
const back = B.parseCsv(rc);
eq(back[0], ["row", "invoice_number", "status", "qr_file", "warnings", "error", "qr_payload_base64"]);
eq(back[1].slice(0, 4), ["2", "A/1", "ok", "A_1.png"]);
eq(back[1][6], free.items[0].payload);
eq(back[6].slice(1, 3), ["'=cmd", "error"], "formula defused");
eq(back[6][5], 'bad, "quoted"');

// ---------- ZIP: opens in Python's zipfile with the same names and bytes ----------
eq(B.crc32(new TextEncoder().encode("123456789")), 0xCBF43926, "CRC-32 check value");
const entries = [
  { name: "INV-1001.png", data: new Uint8Array([137, 80, 78, 71, 1, 2, 3]) },
  { name: "results.csv", data: new TextEncoder().encode(rc) },
  { name: "empty.txt", data: new Uint8Array(0) },
];
const zipBytes = B.zip(entries, new Date(2026, 11, 17, 7, 30, 10));
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "zq-")), "t.zip");
fs.writeFileSync(tmp, zipBytes);
const py = execFileSync("python3", ["-I", "-c", `
import zipfile, sys, json, hashlib
z = zipfile.ZipFile(sys.argv[1])
assert z.testzip() is None
print(json.dumps([[i.filename, i.file_size, hashlib.sha256(z.read(i)).hexdigest(), list(i.date_time)] for i in z.infolist()]))
`, tmp]).toString();
const info = JSON.parse(py);
const sha = (u8) => require("node:crypto").createHash("sha256").update(u8).digest("hex");
eq(info.map((x) => x[0]), entries.map((e) => e.name));
eq(info.map((x) => x[1]), entries.map((e) => e.data.length));
eq(info.map((x) => x[2]), entries.map((e) => sha(e.data)));
eq(info[0][3], [2026, 12, 17, 7, 30, 10]);
console.log("zatca bulk: " + n + " checks passed");
