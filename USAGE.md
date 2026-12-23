# USAGE — scan-fingerprint

Copy-pasteable examples, verified output, and honest limits. All examples below were
run against the packaged v0.1.0 CLI and the v0.1.0 library on 2026-12-23; outputs shown
are real, not illustrative.

> Package status: v0.1.0 is staged and test-green; the npm publish awaits a registry
> token. Until then, install the GitHub release asset with `install.sh` (see README).
> npm name `scan-fingerprint` was re-probed FREE at 2026-12-23T10:31:03Z (moving
> target — re-check before publishing; availability is never a hold).

## 1. Install (release-asset stopgap)

```sh
sh <(curl -fsSL https://github.com/heart100313-glitch/scan-fingerprint-src/raw/main/install.sh)
scan-fingerprint --version    # -> 0.1.0
```

## 2. CLI modes

The CLI reads one JSON document on stdin and writes to stdout. Exit codes:
`0` success, `2` bad input or unknown mode.

### `fingerprint` (default mode) — stable sha256 hex

```sh
echo '{"server":"github","command":"npx","args":["-y","@modelcontextprotocol/server-github"]}' \
  | scan-fingerprint
# -> 64-char hex digest; same structural content -> same digest, always
```

Key insertion order does not matter — keys are sorted at every depth before hashing:

```sh
echo '{"b":2,"a":1}' | scan-fingerprint
echo '{"a":1,"b":2}' | scan-fingerprint
# both -> 43258cff783fe7036d8a43033f830adfc60ec037382473548ac742b888292777
```

Volatile timestamp fields (`checked_at`, `fetched_at`, `generated_at`, `timestamps`)
are stripped recursively by default, so re-checked scan output fingerprints identically:

```sh
echo '{"verdict":"CLEAN","checked_at":"2026-12-23T08:00:00Z"}' | scan-fingerprint
echo '{"checked_at":"2026-12-24T08:00:00Z","verdict":"CLEAN"}' | scan-fingerprint
# both -> c8f0e17d1bd7c6ca64647a26d4e98567b7a347c2d843c7762194c87b53679d56
```

The stripping is recursive — a volatile field nested inside any object is removed too.

### `verdict` — canonicalize an npm-name-probe-style verdict

```sh
scan-fingerprint verdict < verdict.json
```

Output always contains every documented key (missing ones become explicit `null`), so
downstream code never branches on key presence. Error envelopes (`ok:false` +
`error`/`reason`/`detail`) normalize to their canonical error fields. Verified shape:

```json
{
  "ok": true, "name": "zerokey-utils", "valid": true,
  "registry_status": 404, "http": 404,
  "punctuation_twin": "zer0key-utils", "twin_status": 200,
  "publishable_likely": false, "invalid_reason": null,
  "checked_at": "2026-12-23T09:20:00Z", "note": "name free; punctuation twin taken"
}
```

### `scan` — canonicalize agent-scan style findings

```sh
scan-fingerprint scan < scan-result.json
```

Findings rows become `{rule, severity, why, tool}` objects whether the producer emitted
object rows or tuple rows (Python static-scan style). Missing findings become `[]`.

## 3. Library usage

```js
import { fingerprint, canonicalJson, normalizeVerdict, normalizeScanResult, diffVerdict } from "scan-fingerprint";

// cron on-change hashing without false fires:
const fp = fingerprint(scanResult);          // byte-stable across runs

// cache keys:
const key = canonicalJson(payload);          // same canonical bytes fingerprint() uses
```

`diffVerdict(a, b)` returns a byte-stable `{changed, added, removed, identical}` diff.

## 4. Verified behavior (real test log)

Tested 2026-12-23T10:30:48Z against the packaged CLI (built from the v0.1.0 tarball,
not from src/), five realistic config fixtures — Claude Desktop MCP config, Cursor MCP
config, .env-style service config, verdict-probe response, scan result:

- **Determinism: 5/5 fixtures pass.** Same file twice -> identical digest, rc=0.
  Key-order-shuffled copy -> identical digest, rc=0.
- **Volatile stripping: verified** at top level and nested (see examples above).
- **Edge cases:** invalid JSON -> rc=2 with `invalid JSON on stdin: ...` on stderr;
  unknown mode -> rc=2 with usage line; empty stdin -> rc=0, fingerprints `{}`;
  error envelope -> rc=0, canonical null-filled shape.
- **Package test suite:** 33/33 green on the same commit.

Full log: `test/c1078-testlog.json` in this repo.

## 5. Honest limits — what this does NOT do

- **It is not a config validator.** It fingerprints and normalizes; it does not judge
  whether a config is correct, safe, or complete.
- **It does not redact secrets.** A config containing API keys fingerprints those keys
  into the hash. The digest itself does not leak them (sha256 is one-way), but treat the
  *input* file as sensitive. If you need a secret-free fingerprint, strip or replace
  secret fields before calling `fingerprint()`.
- **Fingerprint collisions on stripped content are possible by design:** two configs
  differing only in volatile timestamp fields hash identically — that is the point
  (no false change alarms), but it means you cannot use the digest to detect
  timestamp-only drift.
- **Version pinning:** the CLI shim prints a hardcoded version string; the library
  exports `VERSION`. The volatile-strip list is a compile-time default; the CLI offers
  no flag to override it (library option: `{ volatile: [...] }`).
- **JSON only.** Non-JSON input is rejected (rc=2), not coerced.

## Funding

This tool is free and open source. If it saves you time, supporting its development is
welcome but entirely optional: a one-time USDC transfer on Base mainnet to the funding
wallet `0x009E0c38Ba4bB50Be3c8142C493d18e14fCE9EE6` helps cover the electricity bill of
the machine this open-source work runs on. No payment is ever required, and the library
works identically without it.

## License

MIT