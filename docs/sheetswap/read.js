// Readers: file contents -> sheets [{name, rows: string[][]}]. Browser and Node 18+ (uses DecompressionStream, DOMParser).

const SEPS = [",", ";", "\t", "|"];

/** Guess the delimiter from the first lines: the one that splits them most evenly. */
export function detectSep(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 20);
  let best = ",", bestScore = -1;
  for (const sep of SEPS) {
    const counts = lines.map((l) => parseDelimited(l, sep)[0]?.length ?? 1);
    if (!counts.length || counts[0] < 2) continue;
    const same = counts.filter((c) => c === counts[0]).length;
    const score = same * 100 + counts[0];
    if (score > bestScore) { best = sep; bestScore = score; }
  }
  return best;
}

/** RFC 4180 parser: quoted fields, doubled quotes, newlines inside quotes. */
export function parseDelimited(text, sep) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  sep = sep || detectSep(text);
  const rows = [];
  let row = [], field = "", i = 0, quoted = false;
  while (i < text.length) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
        quoted = false; i++; continue;
      }
      field += ch; i++; continue;
    }
    if (ch === '"' && field === "") { quoted = true; i++; continue; }
    if (ch === sep) { row.push(field); field = ""; i++; continue; }
    if (ch === "\r" || ch === "\n") {
      row.push(field); rows.push(row); row = []; field = "";
      i += ch === "\r" && text[i + 1] === "\n" ? 2 : 1;
      continue;
    }
    field += ch; i++;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return square(rows);
}

function square(rows) {
  const width = Math.max(0, ...rows.map((r) => r.length));
  return rows.map((r) => (r.length < width ? [...r, ...Array(width - r.length).fill("")] : r));
}

/** JSON array of objects or of arrays -> rows (header from the union of keys). */
export function parseJSON(text) {
  let data = JSON.parse(text);
  if (!Array.isArray(data)) {
    const arr = data && typeof data === "object" ? Object.values(data).find(Array.isArray) : null;
    if (!arr) throw new Error("JSON must be a list of rows or objects.");
    data = arr;
  }
  if (!data.length) return [];
  const cell = (v) => (v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));
  if (data.every(Array.isArray)) return square(data.map((r) => r.map(cell)));
  const keys = [];
  for (const o of data) if (o && typeof o === "object") for (const k of Object.keys(o)) if (!keys.includes(k)) keys.push(k);
  return [keys, ...data.map((o) => keys.map((k) => cell(o?.[k])))];
}

// ---------- XLSX reader ----------

async function inflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Read a ZIP file: {name: Uint8Array}. Supports stored and deflated entries. */
export async function unzip(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("This is not a valid .xlsx file.");
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  const out = {};
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error("Damaged .xlsx file.");
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + nlen));
    const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
    const data = bytes.subarray(start, start + csize);
    if (method === 0) out[name] = data;
    else if (method === 8) out[name] = await inflateRaw(data);
    else throw new Error("Unsupported compression in .xlsx file.");
    p += 46 + nlen + xlen + clen;
  }
  return out;
}

const DATE_IDS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);

function colIndex(ref) {
  let n = 0;
  for (const ch of ref.replace(/\d+$/, "")) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

function excelDate(serial, withTime) {
  if (serial < 1 && withTime) return new Date(Math.round(serial * 86400000)).toISOString().slice(11, 19);
  const ms = Math.round((serial - 25569) * 86400000); // 1900 date system
  const iso = new Date(ms).toISOString();
  return withTime && serial % 1 ? iso.slice(0, 19).replace("T", " ") : iso.slice(0, 10);
}

function texts(el) {
  // shared string / inline string: join <t> runs, skip phonetic runs
  return [...el.getElementsByTagName("t")].filter((t) => t.parentNode?.localName !== "rPh").map((t) => t.textContent).join("");
}

/** .xlsx bytes -> [{name, rows}] */
export async function readXLSX(bytes) {
  const files = await unzip(bytes);
  const dec = new TextDecoder();
  const parse = (path) => (files[path] ? new DOMParser().parseFromString(dec.decode(files[path]), "application/xml") : null);
  const wb = parse("xl/workbook.xml");
  if (!wb) throw new Error("This .xlsx file has no workbook.");
  const rels = parse("xl/_rels/workbook.xml.rels");
  const target = {};
  for (const r of rels ? [...rels.getElementsByTagName("Relationship")] : []) {
    let t = r.getAttribute("Target");
    t = t.startsWith("/") ? t.slice(1) : "xl/" + t;
    target[r.getAttribute("Id")] = t;
  }
  const ss = parse("xl/sharedStrings.xml");
  const shared = ss ? [...ss.getElementsByTagName("si")].map(texts) : [];
  // which cell styles are dates
  const dateStyle = [];
  const st = parse("xl/styles.xml");
  if (st) {
    const custom = {};
    for (const f of st.getElementsByTagName("numFmt")) custom[f.getAttribute("numFmtId")] = f.getAttribute("formatCode") || "";
    const xfs = st.getElementsByTagName("cellXfs")[0];
    for (const xf of xfs ? [...xfs.getElementsByTagName("xf")] : []) {
      const id = Number(xf.getAttribute("numFmtId") || 0);
      const code = (custom[id] || "").replace(/"[^"]*"|\[[^\]]*\]/g, "");
      const isDate = DATE_IDS.has(id) || /[dyhs]/i.test(code) || (/m/i.test(code) && !/[0#]/.test(code));
      const hasTime = [18, 19, 20, 21, 22, 45, 46, 47].includes(id) || /[hs]/i.test(code);
      dateStyle.push(isDate ? (hasTime ? "datetime" : "date") : null);
    }
  }
  const sheets = [];
  for (const s of wb.getElementsByTagName("sheet")) {
    const rid = s.getAttribute("r:id") || s.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
    const doc = parse(target[rid] || "");
    if (!doc) continue;
    const rows = [];
    for (const row of doc.getElementsByTagName("row")) {
      const ri = Number(row.getAttribute("r")) - 1 || rows.length;
      const out = (rows[ri] ||= []);
      let next = 0;
      for (const c of row.getElementsByTagName("c")) {
        const ref = c.getAttribute("r");
        const ci = ref ? colIndex(ref) : next;
        next = ci + 1;
        const t = c.getAttribute("t");
        const v = c.getElementsByTagName("v")[0]?.textContent ?? "";
        let val;
        if (t === "s") val = shared[Number(v)] ?? "";
        else if (t === "inlineStr") val = texts(c);
        else if (t === "b") val = v === "1" ? "TRUE" : "FALSE";
        else if (t === "str" || t === "e") val = v;
        else {
          const kind = dateStyle[Number(c.getAttribute("s") || 0)];
          val = kind && v !== "" && !isNaN(Number(v)) ? excelDate(Number(v), kind === "datetime") : v;
        }
        out[ci] = val;
      }
    }
    const filled = Array.from(rows, (r) => Array.from(r || [], (v) => v ?? ""));
    sheets.push({ name: s.getAttribute("name"), rows: square(filled) });
  }
  return sheets;
}

/** Any supported file -> [{name, rows}] */
export async function readFile(name, bytes) {
  const lower = name.toLowerCase();
  const base = name.replace(/\.[^.]+$/, "") || "Sheet1";
  if (lower.endsWith(".xlsx") || lower.endsWith(".xlsm")) return readXLSX(bytes);
  if (lower.endsWith(".xls")) throw new Error("Old .xls files aren't supported. Save it as .xlsx first.");
  const text = new TextDecoder().decode(bytes);
  if (lower.endsWith(".json")) return [{ name: base, rows: parseJSON(text) }];
  return [{ name: base, rows: parseDelimited(text, lower.endsWith(".tsv") ? "\t" : undefined) }];
}
