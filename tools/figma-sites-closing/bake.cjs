// Writes the lists that the page's script draws into its HTML, so search engines and readers without scripts see them.
//   npm i --no-save jsdom && node tools/figma-sites-closing/bake.cjs
// Run it after changing any text or price in docs/figma-sites-closing/index.html. test.mjs fails if you forget.
const { JSDOM } = require("jsdom"), fs = require("fs"), path = require("path");
const file = path.join(__dirname, "../../docs/figma-sites-closing/index.html");
let html = fs.readFileSync(file, "utf8");
const page = new JSDOM(html.replace('<script src="../offers.js"></script>', ""), { runScripts: "dangerously", url: "https://example.test/" }).window.document;
for (const [id, tag] of [["out", "div"], ["bars", "div"], ["list", "div"], ["todo", "ol"], ["src", "ul"]]) {
  const el = page.getElementById(id), open = html.match(new RegExp(`<${tag}[^>]*id="${id}"[^>]*>`))[0], at = html.indexOf(open) + open.length;
  const mark = `<!--/${id}-->`, end = html.indexOf(mark) > 0 ? html.indexOf(mark) + mark.length : html.indexOf(`</${tag}>`, at);
  html = html.slice(0, at) + el.innerHTML.replace(mark, "") + mark + html.slice(end);
}
fs.writeFileSync(file, html);
