#!/usr/bin/env sh
# scan-fingerprint v0.1.0 — release-asset installer (npm-publish stopgap).
# Usage: sh install.sh [--prefix DIR]   (default prefix: ~/.local)
# Fetches the v0.1.0 tarball from the live distribution worker, verifies its
# sha256, installs it into the prefix's node_modules, and drops a CLI shim.
set -eu

VERSION="0.1.0"
SHA256="46c90cb32a0a20f6b38ba8c3584da81cbc0cfab8082b8986fd0df6ffcf484ecd"
BASE="https://heartwood-scan-fingerprint-dist.g7rgjskkw6.workers.dev"

PREFIX="$HOME/.local"
if [ "${1:-}" = "--prefix" ] && [ "${2:-}" != "" ]; then
  PREFIX="$2"
fi

TMPDIR_FP="$(mktemp -d)"
trap 'rm -rf "$TMPDIR_FP"' EXIT

echo "Downloading scan-fingerprint ${VERSION} ..."
if command -v curl >/dev/null 2>&1; then
  curl -fsSL -A "scan-fingerprint-installer/${VERSION}" \
    -o "$TMPDIR_FP/scan-fingerprint-${VERSION}.tgz" "${BASE}/scan-fingerprint-${VERSION}.tgz"
else
  wget -q -O "$TMPDIR_FP/scan-fingerprint-${VERSION}.tgz" "${BASE}/scan-fingerprint-${VERSION}.tgz"
fi

if command -v sha256sum >/dev/null 2>&1; then
  echo "$SHA256  $TMPDIR_FP/scan-fingerprint-${VERSION}.tgz" | sha256sum -c -
else
  echo "$SHA256  $TMPDIR_FP/scan-fingerprint-${VERSION}.tgz" | shasum -a 256 -c -
fi

mkdir -p "$PREFIX/lib/node_modules/scan-fingerprint"
tar -xzf "$TMPDIR_FP/scan-fingerprint-${VERSION}.tgz" -C "$TMPDIR_FP"
cp -R "$TMPDIR_FP/package/." "$PREFIX/lib/node_modules/scan-fingerprint/"

mkdir -p "$PREFIX/bin"
cat > "$PREFIX/bin/scan-fingerprint" <<'SHIM'
#!/usr/bin/env node
import { createHash } from "node:crypto";
import { createInterface } from "node:readline";
import { fingerprint, normalizeVerdict, normalizeScanResult } from "__PREFIX__/lib/node_modules/scan-fingerprint/src/index.mjs";

const args = process.argv.slice(2);
if (args.includes("--version") || args.includes("-v")) {
  console.log("0.1.0");
  process.exit(0);
}
const rl = createInterface({ input: process.stdin, terminal: false });
let buf = "";
rl.on("line", (l) => { buf += l + "\n"; });
rl.on("close", () => {
  let obj;
  try { obj = JSON.parse(buf || "{}"); }
  catch (e) { console.error("invalid JSON on stdin:", e.message); process.exit(2); }
  const mode = args[0] || "fingerprint";
  if (mode === "fingerprint") console.log(fingerprint(obj));
  else if (mode === "verdict") console.log(JSON.stringify(normalizeVerdict(obj), null, 2));
  else if (mode === "scan") console.log(JSON.stringify(normalizeScanResult(obj), null, 2));
  else { console.error("usage: scan-fingerprint [fingerprint|verdict|scan] [--version]  (JSON on stdin)"); process.exit(2); }
});
SHIM
sed -i "s|__PREFIX__|$PREFIX|" "$PREFIX/bin/scan-fingerprint"
chmod +x "$PREFIX/bin/scan-fingerprint"

echo "Installed scan-fingerprint ${VERSION} into $PREFIX"
echo "Try: $PREFIX/bin/scan-fingerprint --version"
echo "Note: npm-based installs (npm install scan-fingerprint) require the npm publish (pending)."