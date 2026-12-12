import { Tiktoken } from "js-tiktoken/lite";
import o200k from "js-tiktoken/ranks/o200k_base";
import cl100k from "js-tiktoken/ranks/cl100k_base";
import fs from "fs";
const enc = { o200k: new Tiktoken(o200k), cl100k: new Tiktoken(cl100k) };
const corpus = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const words = s => s.trim().split(/\s+/).length;
const out = corpus.map(c => {
  const r = { id: c.id, label: c.label, en: c.en, ar: c.ar };
  for (const lang of ["en","ar"]) { r[lang+"_chars"] = [...c[lang]].length; r[lang+"_words"] = words(c[lang]);
    for (const k in enc) r[lang+"_"+k] = enc[k].encode(c[lang]).length; }
  return r;
});
const tot = k => out.reduce((a,r)=>a+r[k],0);
const summary = {};
for (const k in enc) summary[k] = { en: tot("en_"+k), ar: tot("ar_"+k), ratio: +(tot("ar_"+k)/tot("en_"+k)).toFixed(2) };
summary.chars = { en: tot("en_chars"), ar: tot("ar_chars") };
console.log(JSON.stringify({ samples: out, summary }, null, 1));
