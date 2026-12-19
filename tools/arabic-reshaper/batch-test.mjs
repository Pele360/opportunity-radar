// Tests card 2 of docs/arabic-reshaper/ (subtitle and text files → one ZIP, free 3 / Pro 500).
// Every Arabic line in the output must equal card 1's convert() of that line; subtitle numbers, timings and
// lines without Arabic must stay byte-identical; CRLF/LF must be kept; Windows-1256 and UTF-16 files must be
// read; Chromium-layout vectors must survive inside a real .srt; Python's zipfile + csv must read the ZIP back.
//   node tools/arabic-reshaper/batch-test.mjs
import { createRequire } from "module";
import fs from "fs";
import os from "os";
import path from "path";
import { execFileSync } from "child_process";
import { fileURLToPath } from "url";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const docs = path.join(root, "docs");
const R = require(path.join(docs, "arabic-reshaper/shape.js"));
const B = require(path.join(docs, "arabic-reshaper/batch.js"));
const fix = require(path.join(docs, "fix-arabic-text/fix.js"));
const pdf = require(path.join(docs, "fix-arabic-text/pdf.js"));
const names = require(path.join(docs, "fix-arabic-text/batch.js"));
const Z = require(path.join(docs, "assets/zip.js"));
const csv = require(path.join(docs, "assets/csv.js"));
const lib = { R, fix, names };
const vec = JSON.parse(fs.readFileSync(path.join(root, "tools/fix-arabic-text/pdf-vectors.json"), "utf8")).cases
  .filter((c) => c.kind === "visual-forms");

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const enc = new TextEncoder(), dec = (u8) => new TextDecoder("utf-8").decode(u8);
const BOM = [0xef, 0xbb, 0xbf];
const date = new Date(2026, 11, 18, 19, 0, 0);
const body = (e) => { eq(Array.from(e.data.subarray(0, 3)), BOM, "BOM " + e.name); return dec(e.data.subarray(3)); };

// ---------- an .srt built from the Chromium-layout vectors (oracle: Chromium's own drawing order) ----------
ok(vec.length >= 30, "vectors present");
const cues = vec.map((c, i) => {
  const s = String(i + 1).padStart(2, "0");
  return [String(i + 1), "00:00:" + s + ",000 --> 00:00:" + s + ",900", c.expect, "Line two in English " + i];
});
const srt = cues.map((c) => c.join("\r\n")).join("\r\n\r\n") + "\r\n";
const one = B.reshapeOne(lib, "talk.srt", Uint8Array.from([...BOM, ...enc.encode(srt)]), {});
eq(one.status, "reshaped");
eq(one.arabicLines, vec.length, "one Arabic line per cue");
const outLines = one.text.split("\r\n"), inLines = srt.split("\r\n");
eq(outLines.length, inLines.length, "same number of lines, CRLF kept");
ok(!/(^|[^\r])\n/.test(one.text), "no bare LF introduced");
cues.forEach((c, i) => {
  const k = i * 5;
  eq(outLines[k], c[0], "cue number unchanged");
  eq(outLines[k + 1], c[1], "timing unchanged");
  eq(outLines[k + 2], vec[i].input, "Chromium layout " + vec[i].expect);
  eq(outLines[k + 2], R.convert(vec[i].expect).text, "= card 1");
  eq(pdf.fixPdfText(outLines[k + 2], { order: "letters" }).text, vec[i].expect, "PDF repair round trip");
  eq(outLines[k + 3], c[3], "English line unchanged");
});
eq(Buffer.from(one.bytes), Buffer.from(fix.encodeUtf8Bom(one.text)), "saved as UTF-8 + BOM");

// ---------- shapes-only mode and wrapping = card 1 with the same settings ----------
const para = "هذا سطر عربي طويل نسبيا يحتوي على 25 كلمة تقريبا ويجب أن يلتف في البرنامج";
for (const opts of [{ reverse: false }, { wrap: 20 }, { reverse: false, wrap: 12 }, { wrap: "0" }]) {
  const r = B.reshapeText(R, "1\n00:00:01,000 --> 00:00:02,000\n" + para + "\n", { ...opts, subtitle: true });
  const want = R.convert(para, opts).text.split("\n");
  eq(r.text.split("\n"), ["1", "00:00:01,000 --> 00:00:02,000", ...want, ""], "card 1 result " + JSON.stringify(opts));
  ok(!r.text.split("\n").slice(2, -1).some((l) => l === ""), "wrapping never adds a blank line (would split the cue)");
}
eq(B.reshapeText(R, "a\rb\rمرحبا", {}).text, "a\rb\r" + R.convert("مرحبا").text, "old Mac CR kept");
eq(B.reshapeText(R, "", {}).text, "");

// ---------- subtitle tags ----------
eq(B.splitTags("{\\an8}<i>مرحبا</i> بكم"), { prefix: "{\\an8}", text: "مرحبا بكم", removed: 2 });
eq(B.splitTags("<font color=\"#ff0\">نص</font>"), { prefix: "", text: "نص", removed: 2 });
eq(B.splitTags("a < b و c > d"), { prefix: "", text: "a < b و c > d", removed: 0 }, "comparison signs are not tags");
const tagged = B.reshapeOne(lib, "t.srt", enc.encode("1\n00:00:01,000 --> 00:00:02,000\n{\\an8}<i>مرحبا بكم</i>\n"), {});
eq(tagged.text.split("\n")[2], "{\\an8}" + R.convert("مرحبا بكم").text, "position tag kept in front");
eq(tagged.tagsRemoved, 2); ok(/2 formatting tags/.test(tagged.note), "tag note");
const txtTags = B.reshapeOne(lib, "t.txt", enc.encode("<i>مرحبا</i>"), {});
eq(txtTags.text, R.convert("<i>مرحبا</i>").text, ".txt is plain text: tags are not touched");
const vtt = "WEBVTT\n\n00:01.000 --> 00:02.000 align:start\n<v Sara>أهلا</v>\n";
const v = B.reshapeOne(lib, "a.vtt", enc.encode(vtt), {});
eq(v.text.split("\n").slice(0, 3), ["WEBVTT", "", "00:01.000 --> 00:02.000 align:start"]);
eq(v.text.split("\n")[3], R.convert("أهلا").text);

// ---------- encodings ----------
const win1256 = { "م": 0xe3, "ر": 0xd1, "ح": 0xcd, "ب": 0xc8, "ا": 0xc7 };
const legacy = Uint8Array.from([...enc.encode("1\r\n00:00:01,000 --> 00:00:02,000\r\n"), ...Array.from("مرحبا", (c) => win1256[c]), 0x0d, 0x0a]);
const l = B.reshapeOne(lib, "old.srt", legacy, {});
eq(l.readAs, "Windows-1256 (Arabic Windows)"); ok(/saved as UTF-8/.test(l.note), "encoding note");
eq(l.text, "1\r\n00:00:01,000 --> 00:00:02,000\r\n" + R.convert("مرحبا").text + "\r\n");
const u16 = new Uint8Array(2 + 2 * 5); u16.set([0xff, 0xfe]);
Array.from("مرحبا").forEach((c, i) => { u16[2 + 2 * i] = c.charCodeAt(0) & 0xff; u16[3 + 2 * i] = c.charCodeAt(0) >> 8; });
eq(B.reshapeOne(lib, "w.txt", u16, {}).text, R.convert("مرحبا").text, "UTF-16 LE read");
eq(B.reshapeOne(lib, "en.srt", enc.encode("1\n00:00:01,000 --> 00:00:02,000\nHello\n"), {}).status, "no right-to-left text found");

// ---------- refused files ----------
for (const [name, re] of [["a.ass", /export the subtitles as \.srt/], ["b.SSA", /ASS\/SSA/], ["c.csv", /reverse its columns/], ["d.tsv", /TSV/]])
  ok(re.test(B.reshapeOne(lib, name, enc.encode("مرحبا"), {}).note), "refuse " + name);
ok(/PDF file itself/.test(B.reshapeOne(lib, "x.txt", enc.encode("%PDF-1.7"), {}).note), "pdf sniff");
eq(B.reshapeOne(lib, "big.txt", new Uint8Array(B.MAX_FILE_BYTES + 1).fill(0x41), {}).status, "error");

// ---------- names ----------
eq(B.outName(names, "talk.srt"), "talk-reshaped.srt");
eq(B.outName(names, "C:\\x\\ملف.vtt"), "ملف-reshaped.vtt");
eq(B.outName(names, "README"), "README-reshaped.txt");

// ---------- limits ----------
const five = Array.from({ length: 5 }, (_, i) => ({ name: "s" + i + ".srt", bytes: enc.encode("1\n00:00:01,000 --> 00:00:02,000\nنص " + i + "\n") }));
const free = B.runBatch(lib, five, {});
eq(free.entries.length, B.FREE_LIMIT, "default = free limit"); eq(free.counts.skipped, 2); ok(free.limited);
eq(free.rows.length, 5, "every file in the report"); ok(/free version reshapes 3 files/.test(free.rows[4].note));
const many = Array.from({ length: B.PRO_LIMIT + 1 }, (_, i) => ({ name: "m.srt", bytes: enc.encode("نص " + i) }));
const pro = B.runBatch(lib, many, { limit: B.PRO_LIMIT });
eq(pro.entries.length, B.PRO_LIMIT); eq(pro.counts.skipped, 1); ok(/Pro reshapes up to 500/.test(pro.rows[B.PRO_LIMIT].note));
eq(pro.entries[1].name, "m-reshaped (2).srt", "duplicate names made unique");
eq(body(pro.entries[7]), R.convert("نص 7").text);

// ---------- report + real ZIP read back by Python ----------
const mixed = [
  { name: "=cmd.srt", bytes: enc.encode(srt) },
  { name: "dir/reshape-report.csv.txt", bytes: enc.encode("مرحبا\n") },
  { name: "film.ass", bytes: enc.encode("[Script Info]") },
  { name: "reshape-report.csv", bytes: enc.encode("x") },
];
const built = B.build(lib, csv, Z, mixed, { limit: B.PRO_LIMIT, date });
eq(built.entries.map((e) => e.name), ["=cmd-reshaped.srt", "reshape-report.csv-reshaped.txt"]);
eq(built.counts, { reshaped: 2, same: 0, error: 2, skipped: 0 });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "reshape-"));
fs.writeFileSync(path.join(tmp, "out.zip"), built.zip);
const py = `
import zipfile, csv, io, json, sys
z = zipfile.ZipFile(sys.argv[1])
assert z.testzip() is None
rep = list(csv.reader(io.StringIO(z.read("reshape-report.csv").decode("utf-8-sig"))))
body = {n: z.read(n).decode("utf-8-sig") for n in z.namelist() if n != "reshape-report.csv"}
print(json.dumps({"names": z.namelist(), "report": rep, "body": body}, ensure_ascii=False))
`;
const out = JSON.parse(execFileSync("python3", ["-I", "-c", py, path.join(tmp, "out.zip")], { encoding: "utf8" }));
fs.rmSync(tmp, { recursive: true, force: true });
eq(out.names, ["=cmd-reshaped.srt", "reshape-report.csv-reshaped.txt", "reshape-report.csv"]);
eq(out.body["=cmd-reshaped.srt"], one.text, "ZIP holds the same text");
eq(out.report[0], ["file", "output_file", "status", "read_as", "arabic_lines", "letter_shapes", "tags_removed", "note"]);
eq(out.report.length, 5, "header + 4 files");
eq(out.report[1][0], "'=cmd.srt", "formula guard"); eq(out.report[1][4], String(vec.length));
eq(out.report[3][2], "error"); ok(/ASS\/SSA/.test(out.report[3][7]));

console.log("arabic-reshaper batch: " + n + " checks passed");
