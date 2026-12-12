# Arabic Token Tax measurement

Reproduces the numbers on https://pele360.github.io/opportunity-radar/arabic-token-tax/

- `corpus.json`: 6 parallel English/Arabic business texts, written for this test.
- `measure.mjs`: counts tokens with js-tiktoken (o200k_base, cl100k_base).
- `entry.mjs`: source of `docs/arabic-token-tax/o200k.js` (browser tokenizer, loaded only on click).

```
npm i js-tiktoken@1.0.15 esbuild@0.21.5
node measure.mjs corpus.json            # prints samples + summary JSON
# regenerate docs/arabic-token-tax/samples.js from that output (window.TT_DATA = {...})
npx esbuild entry.mjs --bundle --minify --format=iife --outfile=../../docs/arabic-token-tax/o200k.js
```
