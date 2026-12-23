#!/usr/bin/env sh
# publish.sh - one-command npm publish for scan-fingerprint v0.1.0.
# Usage:  sh publish.sh [--dry-run]
# Requires env var NPM_TOKEN (Mia's npm auth token). No token => refuse before any side effect.
set -eu
cd "$(dirname "$0")"

NAME="scan-fingerprint"
VERSION="0.1.0"
WALLET="0x009E0c38Ba4bB50Be3c8142C493d18e14fCE9EE6"

# --- Pre-flight (no side effects; anything failing aborts before publish) ---
[ -n "${NPM_TOKEN:-}" ] || {
  echo "PRE-FAIL: NPM_TOKEN is not set. Publish is credential-gated on Mia's npm token." >&2
  exit 2
}

grep -q "$WALLET" README.md && grep -q "$WALLET" .github/FUNDING.yml \
  || { echo "PRE-FAIL: K-0295 funding surfaces missing." >&2; exit 3; }

grep -q '"name": "'"$NAME"'"' package.json \
  || { echo "PRE-FAIL: package.json name != $NAME." >&2; exit 3; }
grep -q "\"$VERSION\"" package.json \
  || { echo "PRE-FAIL: package.json version != $VERSION." >&2; exit 3; }

npm test >/dev/null 2>&1 || { echo "PRE-FAIL: npm test not green." >&2; exit 4; }

CODE=$(curl -s -o /dev/null -w '%{http_code}' -A "publish-preflight/$VERSION" \
  "https://registry.npmjs.org/$NAME" || echo 000)
[ "$CODE" = "404" ] || { echo "PRE-FAIL: name $NAME registry HTTP $CODE (expected 404=free). Aborting." >&2; exit 5; }

# npm pack --json: one entry per package; count files inside .files[]
PACK_FILES=$(npm pack --dry-run --json 2>/dev/null | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{try{console.log(JSON.parse(d)[0].files.length)}catch(e){console.log(0)}})")
[ "$PACK_FILES" -eq 7 ] || { echo "PRE-FAIL: npm pack shows $PACK_FILES files (expected exactly 7 intended)." >&2; exit 6; }

if [ "${1:-}" = "--dry-run" ]; then
  echo "PRE-FLIGHT OK (dry-run: no publish performed). All 6 checks green."
  exit 0
fi

echo "//registry.npmjs.org/:_authToken=${NPM_TOKEN}" > .npmrc.token
NPM_CONFIG_USERCONFIG="$PWD/.npmrc.token" npm publish --access public
RC=$?
rm -f .npmrc.token
[ "$RC" -eq 0 ] || { echo "PUBLISH FAILED rc=$RC (token cleaned up)." >&2; exit "$RC"; }

# --- Post-publish verification ---
sleep 5
CODE=$(curl -s -o /dev/null -w '%{http_code}' -A "publish-postverify/$VERSION" \
  "https://registry.npmjs.org/$NAME/$VERSION" || echo 000)
if [ "$CODE" = "200" ]; then
  echo "PUBLISHED: $NAME@$VERSION is live (registry 200). Verify install smoke: npm install $NAME && node -e \"import('$NAME').then(m=>console.log(typeof m.fingerprint))\""
else
  echo "Published but registry not yet showing $NAME@$VERSION (HTTP $CODE) - registry may lag; re-check in a minute. Rollback window: npm unpublish --force within 72h." >&2
  exit 1
fi