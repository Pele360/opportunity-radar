#!/usr/bin/env bash
# Rebuild on Apify each public Actor whose folder changed, so the Store page and the code buyers run
# match main without a manual "Build" in Apify Console. Called by the build-on-apify job in
# .github/workflows/actor-tests.yml, only after every Actor's tests pass on main.
#
#   APIFY_TOKEN  repo secret: a scoped Apify token with Read + Build on these Actors (never a full token)
#   BEFORE       commit main was at before the push ("" or all zeros = rebuild every Actor below)
#   ALL=1        rebuild every Actor below (manual run of the workflow)
#
# No token -> prints a notice and exits 0, so the workflow stays green until the secret is added.
# To add an Actor: one line "folder apify-username~actor-name" in MAP.
set -euo pipefail

MAP="llm-prices-actor pele360~llm-api-prices
apify-actor pele360~github-breakout-repos
arabic-text-actor pele360~arabic-text-normalizer
doc-reader-actor pele360~arabic-english-document-to-markdown"

API="${APIFY_API:-https://api.apify.com/v2}"

if [ -z "${APIFY_TOKEN:-}" ]; then
  echo "::notice::APIFY_TOKEN secret is not set, so no Actor was rebuilt on Apify."
  exit 0
fi

zeros="0000000000000000000000000000000000000000"
if [ "${ALL:-}" = "1" ] || [ -z "${BEFORE:-}" ] || [ "${BEFORE}" = "$zeros" ] || ! git cat-file -e "${BEFORE}^{commit}" 2>/dev/null; then
  changed="ALL"
else
  changed="$(git diff --name-only "$BEFORE" HEAD)"
fi

auth=(-H "Authorization: Bearer ${APIFY_TOKEN}")
field() { python3 -c "import json,sys; print(json.load(sys.stdin)['data'][sys.argv[1]])" "$1"; }

failed=0
built=0
while read -r folder actor; do
  [ -n "$folder" ] || continue
  if [ "$changed" != "ALL" ] && ! printf '%s\n' "$changed" | grep -q "^${folder}/"; then
    echo "skip  $folder (no change)"
    continue
  fi
  echo "build $folder -> $actor"
  if ! resp="$(curl -sS --fail-with-body -X POST "${auth[@]}" "$API/acts/$actor/builds?version=0.0&tag=latest&waitForFinish=60")"; then
    echo "::error::Apify refused the build for $actor: $resp"; failed=1; continue
  fi
  id="$(printf '%s' "$resp" | field id)"
  status="$(printf '%s' "$resp" | field status)"
  for _ in $(seq 1 60); do
    case "$status" in SUCCEEDED|FAILED|ABORTED|TIMED-OUT) break ;; esac
    sleep 10
    status="$(curl -sS --fail-with-body "${auth[@]}" "$API/actor-builds/$id" | field status)"
  done
  echo "      build $id: $status"
  if [ "$status" = "SUCCEEDED" ]; then built=$((built + 1)); else echo "::error::Apify build $id for $actor ended $status"; failed=1; fi
done <<< "$MAP"

echo "$built Actor(s) rebuilt on Apify."
exit "$failed"
