// Tests card 4 of docs/fix-arabic-text/ (many files → one ZIP, free 3 / Pro 500) and the shared ZIP writer
// docs/assets/zip.js. Every file in the ZIP must equal what cards 2 and 3 give for that file alone, and
// Python's zipfile + csv must read the ZIP and its report back. Runs in CI:
//   node tools/fix-arabic-text/batch-test.mjs
import { createRequire } from "module";
import fs from "fs";
import os from "os";
import path from "path";
import { execFileSync } from "child_process";
import { fileURLToPath } from "url";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const docs = path.resolve(here, "../../docs");
const fix = require(path.join(docs, "fix-arabic-text/fix.js"));
const pdf = require(path.join(docs, "fix-arabic-text/pdf.js"));
const B = require(path.join(docs, "fix-arabic-text/batch.js"));
const Z = require(path.join(docs, "assets/zip.js"));
const csv = require(path.join(docs, "assets/csv.js"));
const Zatca = require(path.join(docs, "zatca-qr/bulk.js"));
const lib = { fix, pdf };
const vec = JSON.parse(fs.readFileSync(path.join(here, "vectors.json"), "utf8"));
const pvec = JSON.parse(fs.readFileSync(path.join(here, "pdf-vectors.json"), "utf8")).cases;

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const enc = new TextEncoder(), dec = (u8) => new TextDecoder("utf-8").decode(u8);
const BOM = [0xef, 0xbb, 0xbf];
const hex = (h) => Uint8Array.from(h.match(/../g).map((x) => parseInt(x, 16)));
const date = new Date(2026, 11, 18, 12, 34, 56);

// ---------- shared ZIP writer = the ZATCA page's (byte for byte) ----------
const sample = [{ name: "a.txt", data: enc.encode("hello") }, { name: "مرحبا.csv", data: enc.encode("\uFEFFس,ص\r\n") }, { name: "empty", data: new Uint8Array(0) }];
eq(Buffer.from(Z.zip(sample, date)), Buffer.from(Zatca.zip(sample, date)), "zip.js output = zatca bulk zip()");
eq(Z.crc32(enc.encode("123456789")), 0xCBF43926, "crc32 check value");
assert.throws(() => Z.zip(new Array(Z.MAX_FILES + 1).fill({ name: "x", data: new Uint8Array(0) })), /Too many files/); n++;

// ---------- names ----------
eq(B.safeName("C:\\Users\\me\\data.csv"), "data.csv");
eq(B.safeName("../../etc/passwd"), "passwd");
eq(B.safeName('a<b>c:d"e|f?g*h.txt'), "a_b_c_d_e_f_g_h.txt");
eq(B.safeName(" .hidden. "), "hidden");
eq(B.safeName(""), "file");
eq(B.safeName("CON.txt"), "_CON.txt");
eq(B.safeName("x".repeat(300) + ".csv").length, 150);
ok(B.safeName("x".repeat(300) + ".csv").endsWith(".csv"), "long name keeps extension");
eq(B.safeName("ملف العملاء.csv"), "ملف العملاء.csv");
eq(B.outName("data.csv"), "data-fixed.csv");
eq(B.outName("README"), "README-fixed.txt");
eq(B.outName("a.b.tsv"), "a.b-fixed.tsv");
const used = {};
eq(B.uniqueName("x-fixed.csv", used), "x-fixed.csv");
eq(B.uniqueName("X-FIXED.csv", used), "X-FIXED (2).csv");
eq(B.uniqueName("x-fixed.csv", used), "x-fixed (3).csv");

// ---------- non-text files ----------
ok(/PDF file itself/.test(B.sniff(enc.encode("%PDF-1.7\n..."))), "pdf sniff");
ok(/xlsx/.test(B.sniff(Uint8Array.from([0x50, 0x4b, 0x03, 0x04, 1, 2]))), "zip sniff");
ok(/binary/.test(B.sniff(Uint8Array.from([0x41, 0x00, 0x42, 0x00]))), "NUL sniff");
eq(B.sniff(new Uint8Array(0)), "Empty file.");
eq(B.sniff(Uint8Array.from([0xff, 0xfe, 0x41, 0x00])), null, "UTF-16 with BOM is text");
eq(B.sniff(enc.encode("Name,City\nسارة,جدة")), null);
const big = B.fixOne(lib, "big.txt", new Uint8Array(B.MAX_FILE_BYTES + 1).fill(0x41), {});
eq(big.status, "error"); ok(/Larger than 50 MB/.test(big.note), "size note");

// ---------- garbled mode: every file = card 2's fixFile ----------
const files = [];
vec.files.forEach((f, i) => files.push({ name: "file-" + i + ".csv", bytes: hex(f.hex), want: f.want }));
vec.cases.slice(0, 60).forEach((c, i) => files.push({ name: "case-" + i + ".txt", bytes: enc.encode(c.garbled), want: c.want }));
const g = B.runBatch(lib, files, { mode: "garbled", limit: B.PRO_LIMIT });
eq(g.entries.length, files.length, "all files in ZIP");
eq(g.counts.error + g.counts.skipped, 0);
files.forEach((f, i) => {
  const e = g.entries[i], single = fix.fixFile(f.bytes, "auto");
  eq(Array.from(e.data.subarray(0, 3)), BOM, "BOM " + f.name);
  eq(Buffer.from(e.data), Buffer.from(single.bytes), "same bytes as card 2: " + f.name);
  eq(dec(e.data.subarray(3)).replace(/\r\n/g, "\n").replace(/\n$/, ""), f.want.replace(/\r\n/g, "\n").replace(/\n$/, ""), "repaired: " + f.name);
  eq(g.rows[i].output, e.name);
});
ok(g.counts.fixed > 0, "some repaired");

// ---------- pdf mode: every file = card 3's fixPdfText ----------
const pfiles = pvec.slice(0, 80).map((c, i) => ({ name: "pdf-" + i + ".txt", bytes: enc.encode(c.input), c }));
const p = B.runBatch(lib, pfiles, { mode: "pdf", order: "auto", limit: B.PRO_LIMIT });
eq(p.entries.length, pfiles.length);
pfiles.forEach((f, i) => {
  const want = pdf.fixPdfText(f.c.input, { order: "auto" }).text;
  eq(dec(p.entries[i].data.subarray(3)), want, "same text as card 3: " + f.name);
  eq(p.rows[i].status, want !== f.c.input ? "fixed" : "re-saved as UTF-8", "status " + f.name);
});
// forced order is passed through
const forced = B.fixOne(lib, "x.txt", enc.encode("ةيبرعلا"), { mode: "pdf", order: "letters" });
eq(forced.text, pdf.fixPdfText("ةيبرعلا", { order: "letters" }).text);
ok(/chosen: letters/.test(forced.note), "forced order noted");
// a UTF-8+BOM file that needs nothing
const clean = B.fixOne(lib, "ok.txt", Uint8Array.from([...BOM, ...enc.encode("السلام عليكم")]), { mode: "garbled" });
eq(clean.status, "no repair needed");

// ---------- limits ----------
const five = files.slice(0, 5);
const free = B.runBatch(lib, five, { mode: "garbled", limit: B.FREE_LIMIT });
eq(free.entries.length, 3); eq(free.counts.skipped, 2); ok(free.limited, "limited flag");
eq(free.rows.length, 5, "every file in the report");
ok(/free version fixes 3 files/.test(free.rows[4].note), "free note");
eq(B.runBatch(lib, five, { mode: "garbled" }).entries.length, B.FREE_LIMIT, "default = free limit");
const many = Array.from({ length: B.PRO_LIMIT + 2 }, (_, i) => ({ name: "m" + i + ".txt", bytes: enc.encode("ÇáÚÑÈíÉ " + i) }));
const pro = B.runBatch(lib, many, { mode: "garbled", limit: B.PRO_LIMIT });
eq(pro.entries.length, B.PRO_LIMIT); eq(pro.counts.skipped, 2); ok(/Pro fixes up to 500/.test(pro.rows[B.PRO_LIMIT].note), "pro note");
eq(dec(pro.entries[7].data.subarray(3)), "العربية 7", "1256-as-1252 repaired");

// ---------- errors, duplicates, report, real ZIP ----------
const mixed = [
  { name: "=HYPERLINK(1).csv", bytes: enc.encode("Ø§Ù„Ø¹Ø±Ø¨ÙŠØ©") },
  { name: "dir/report.csv", bytes: enc.encode("ط§ظ„ط¹ط±ط¨ظٹط©") },
  { name: "other/REPORT.csv", bytes: enc.encode("ÇáÚÑÈíÉ") },
  { name: "scan.pdf", bytes: enc.encode("%PDF-1.4 x") },
  { name: "fix-report.csv", bytes: enc.encode("ok") },
];
const built = B.build(lib, csv, Z, mixed, { mode: "garbled", limit: B.PRO_LIMIT, date });
eq(built.entries.map((e) => e.name), ["=HYPERLINK(1)-fixed.csv", "report-fixed.csv", "REPORT-fixed (2).csv", "fix-report-fixed.csv"]);
eq(built.counts.error, 1);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "batch-"));
fs.writeFileSync(path.join(tmp, "out.zip"), built.zip);
const py = `
import zipfile, csv, io, json, sys
z = zipfile.ZipFile(sys.argv[1])
assert z.testzip() is None
names = z.namelist()
rep = list(csv.reader(io.StringIO(z.read("fix-report.csv").decode("utf-8-sig"))))
body = {n: z.read(n).decode("utf-8-sig") for n in names if n != "fix-report.csv"}
print(json.dumps({"names": names, "report": rep, "body": body}, ensure_ascii=False))
`;
const out = JSON.parse(execFileSync("python3", ["-I", "-c", py, path.join(tmp, "out.zip")], { encoding: "utf8" }));
eq(out.names, ["=HYPERLINK(1)-fixed.csv", "report-fixed.csv", "REPORT-fixed (2).csv", "fix-report-fixed.csv", "fix-report.csv"]);
eq(out.body["=HYPERLINK(1)-fixed.csv"], "العربية");
eq(out.body["report-fixed.csv"], "العربية");
eq(out.body["REPORT-fixed (2).csv"], "العربية");
eq(out.report[0], ["file", "output_file", "status", "read_as", "repairs", "letters_guessed", "lost_characters", "note"]);
eq(out.report.length, 6, "header + 5 files");
eq(out.report[1][0], "'=HYPERLINK(1).csv", "formula guard on file name");
eq(out.report[1][1], "'=HYPERLINK(1)-fixed.csv", "formula guard on output name");
eq(out.report[4][2], "error"); ok(/PDF file itself/.test(out.report[4][7]), "pdf error in report");
eq(out.report[2][3], "UTF-8"); eq(out.report[2][2], "fixed");
fs.rmSync(tmp, { recursive: true, force: true });

console.log("fix-arabic-text batch: " + n + " checks passed");
