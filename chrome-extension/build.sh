#!/usr/bin/env bash
# Rebuild the Chrome extension zip. Copies the shared price list from docs/prices.js so the
# extension, the web calculator and the web token counter always show the same prices.
# Run from anywhere:  bash chrome-extension/build.sh   (then bump "version" in manifest.json before re-uploading)
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
cp "$here/../docs/prices.js" "$here/prices.js"
out="$here/../docs/llm-cost-calculator/llm-cost-calculator-extension.zip"
rm -f "$out"
(cd "$here" && zip -q -r "$out" manifest.json popup.html prices.js calc.js tokens.js picker.js icons)
echo "built $out (version $(python3 -c "import json;print(json.load(open('$here/manifest.json'))['version'])"))"
