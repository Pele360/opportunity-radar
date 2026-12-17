import { readFile, parseDelimited } from "./read.js";
import { toCSV, toJSON, toMarkdown, toTSV, toXLSX, zip } from "./formats.js";

const $ = (id) => document.getElementById(id);
const state = { sheets: [], current: 0 };

function msg(text, err = false) { $("msg").textContent = text; $("msg").className = err ? "err" : ""; }

export function addSheets(list) {
  const nonEmpty = list.filter((s) => s.rows.length);
  state.sheets.push(...nonEmpty);
  if (nonEmpty.length) state.current = state.sheets.length - nonEmpty.length;
  render();
  return nonEmpty.length;
}

async function openFiles(files) {
  let added = 0;
  const errors = [];
  for (const f of files) {
    try { added += addSheets(await readFile(f.name, new Uint8Array(await f.arrayBuffer()))); }
    catch (e) { errors.push(`${f.name}: ${e.message}`); }
  }
  if (errors.length) msg(errors.join(" "), true);
  else msg(added ? `Loaded ${added} table${added > 1 ? "s" : ""}.` : "No rows found in that file.", !added);
}

function render() {
  const list = $("sheets");
  list.replaceChildren(...state.sheets.map((s, i) => {
    const li = document.createElement("li");
    const b = document.createElement("button");
    b.textContent = `${s.name} (${s.rows.length}×${s.rows[0]?.length ?? 0})`;
    if (i === state.current) b.className = "on";
    b.onclick = () => { state.current = i; render(); };
    li.append(b);
    return li;
  }));
  const s = state.sheets[state.current];
  const table = $("preview");
  table.replaceChildren();
  if (s) {
    s.rows.slice(0, 50).forEach((r, ri) => {
      const tr = table.insertRow();
      r.forEach((v) => {
        const cell = document.createElement(ri === 0 && $("header").checked ? "th" : "td");
        cell.textContent = v;
        tr.append(cell);
      });
    });
  }
  for (const b of $("actions").querySelectorAll("button")) b.disabled = !s;
}

function base(name) { return name.replace(/[\\/:*?"<>|]+/g, "_") || "table"; }

function save(name, data, type) {
  const blob = new Blob([data], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export async function output(kind) {
  const s = state.sheets[state.current];
  if (!s) return;
  const header = $("header").checked;
  const sep = $("sep").value;
  const csv = (rows) => ($("bom").checked ? "﻿" : "") + toCSV(rows, sep);
  if (kind === "xlsx") {
    save(`${base(state.sheets.length > 1 ? "SheetSwap" : s.name)}.xlsx`,
      toXLSX(state.sheets.map((x) => ({ name: x.name, rows: x.rows, hasHeader: header }))),
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  } else if (kind === "csv") {
    if (state.sheets.length > 1) {
      const files = {};
      state.sheets.forEach((x, i) => { files[`${i + 1}-${base(x.name)}.csv`] = csv(x.rows); });
      save("SheetSwap-csv.zip", zip(files), "application/zip");
    } else save(`${base(s.name)}.csv`, csv(s.rows), "text/csv");
  } else if (kind === "json") {
    save(`${base(s.name)}.json`, toJSON(s.rows, header), "application/json");
  } else if (kind === "md") {
    save(`${base(s.name)}.md`, toMarkdown(s.rows), "text/markdown");
  } else if (kind === "copy") {
    await navigator.clipboard.writeText(toTSV(s.rows));
    msg("Copied. Paste it into Excel, Google Sheets or Numbers.");
    return;
  }
  msg("Saved to your downloads.");
}

$("drop").onclick = () => $("file").click();
$("drop").onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") $("file").click(); };
$("file").onchange = (e) => { openFiles([...e.target.files]); e.target.value = ""; };
for (const ev of ["dragenter", "dragover"]) $("drop").addEventListener(ev, (e) => { e.preventDefault(); $("drop").classList.add("over"); });
for (const ev of ["dragleave", "drop"]) $("drop").addEventListener(ev, () => $("drop").classList.remove("over"));
$("drop").addEventListener("drop", (e) => { e.preventDefault(); openFiles([...e.dataTransfer.files]); });
$("usePaste").onclick = () => {
  const text = $("paste").value;
  if (!text.trim()) return msg("Paste a table first.", true);
  const n = addSheets([{ name: `Pasted ${state.sheets.length + 1}`, rows: parseDelimited(text) }]);
  msg(n ? "Loaded the pasted table." : "No rows found.", !n);
};
$("clear").onclick = () => { state.sheets = []; state.current = 0; $("paste").value = ""; render(); msg(""); };
$("header").onchange = render;
for (const b of $("actions").querySelectorAll("button")) b.onclick = () => output(b.dataset.out).catch((e) => msg(e.message, true));

// Files opened from the OS ("Open with SheetSwap") when installed
if ("launchQueue" in window) {
  window.launchQueue.setConsumer(async (p) => {
    if (p.files?.length) openFiles(await Promise.all(p.files.map((h) => h.getFile())));
  });
}
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js");
render();
