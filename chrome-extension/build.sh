#!/usr/bin/env bash
# Rebuild the browser extension zips. Copies the shared price list from docs/prices.js so the
# extension, the web calculator and the web token counter always show the same prices.
# Run from anywhere:
#   bash chrome-extension/build.sh             Chrome / Edge zip (manifest.json as is)
#   bash chrome-extension/build.sh --firefox   also the Firefox (addons.mozilla.org) zip
# Bump "version" in manifest.json before re-uploading to any store.
#
# The Firefox zip uses the same files plus a gecko block in its manifest copy (add-on id, minimum
# Firefox version, data_collection_permissions: none required, authenticationInfo optional for the Pro license
# check). Chrome warns about that block, so it is
# added only to the Firefox copy. Lint it with: npx web-ext lint -s <unzipped folder>
# The add-on id below is permanent once the add-on is listed on AMO: never change it.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
files=(manifest.json popup.html prices.js calc.js tokens.js picker.js pro-core.js pro.js icons)
cp "$here/../docs/prices.js" "$here/prices.js"
version="$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['version'])" "$here/manifest.json")"

out="$here/../docs/llm-cost-calculator/llm-cost-calculator-extension.zip"
rm -f "$out"
(cd "$here" && zip -q -X -r "$out" "${files[@]}")
echo "built $out (version $version)"

if [[ "${1:-}" == "--firefox" ]]; then
  ffout="$here/../docs/llm-cost-calculator/llm-cost-calculator-firefox.zip"
  tmp="$(mktemp -d)"
  trap 'rm -rf "$tmp"' EXIT
  (cd "$here" && cp -r "${files[@]}" "$tmp/")
  python3 - "$tmp/manifest.json" <<'PY'
import json, sys
p = sys.argv[1]
m = json.load(open(p, encoding="utf-8"))
m["browser_specific_settings"] = {"gecko": {
    "id": "llm-cost-calculator@pele360.github.io",
    "strict_min_version": "142.0",
    # Pro (1.3.0+): the license key goes to api.gumroad.com only when the user activates Pro, so it is
    # optional data collection that pro.js asks for with permissions.request() on the Activate click.
    "data_collection_permissions": {"required": ["none"], "optional": ["authenticationInfo"]},
}}
json.dump(m, open(p, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
PY
  rm -f "$ffout"
  (cd "$tmp" && zip -q -X -r "$ffout" "${files[@]}")
  echo "built $ffout (version $version)"
fi
