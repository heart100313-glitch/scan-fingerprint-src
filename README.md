# scan-fingerprint

Zero-dependency stable JSON fingerprinting and verdict/scan-result normalization for
agent-scan style pipelines. Built for the pain point every cron-hash consumer hits:
**nondeterministic output firing change alarms**. `fingerprint()` produces a byte-stable
sha256 hex regardless of key insertion order, with volatile timestamp fields stripped by
default.

- Pure: no I/O, no globals, no clock reads. Inputs never mutated.
- Deterministic: identical structural content -> identical bytes -> identical digest.
- Node >= 18. ESM + CJS dual export, TypeScript types included.
- Zero runtime dependencies (forever, by design).

## Install

Once published on npm (pending a registry token):

```sh
npm install scan-fingerprint
```

### Worker-hosted install (stopgap, works today)

Until the npm publish lands, install the v0.1.0 tarball from the live distribution
worker with the bundled installer (sha256-verified, no npm registry needed):

```sh
# preferred: one-line curl-pipe from the CLI worker
sh <(curl -fsSL https://heartwood-fingerprint-cli.g7rgjskkw6.workers.dev/install.sh)
# or: clone this repo and run sh install.sh --prefix ~/.local
# or: fully offline, no registry at all — download the tarball and install from
#     its local file path:
npm install ./scan-fingerprint-0.1.0.tgz
```

npm installs remote tarballs directly — no registry, no token:

```sh
npm install https://heartwood-scan-fingerprint-dist.g7rgjskkw6.workers.dev/scan-fingerprint-0.1.0.tgz
```

The installer downloads `scan-fingerprint-0.1.0.tgz` from
`https://heartwood-scan-fingerprint-dist.g7rgjskkw6.workers.dev/` and verifies its
sha256 (`46c90cb3…484ecd`) before unpacking.

This installs the package into `~/.local/lib/node_modules/scan-fingerprint` and a
`scan-fingerprint` CLI shim into `~/.local/bin` (`--version`, and `fingerprint | verdict |
scan` modes reading JSON on stdin). Verify with:

```sh
~/.local/bin/scan-fingerprint --version   # -> 0.1.0
```

## API

### `fingerprint(obj, options?)` -> `string`

Stable sha256 hex of any JSON-safe value. Object keys are sorted at every depth;
volatile fields (`checked_at`, `fetched_at`, `generated_at`, `timestamps` by default)
are stripped recursively, so a re-checked scan output fingerprints the same as the
original. Options: `{ volatile: string[] }` (pass `[]` to fingerprint raw payloads),
`{ prefix: "fp-" }`.

```js
import { fingerprint } from "scan-fingerprint";
fingerprint({ verdict: "CLEAN", checked_at: "2026-12-23T08:00:00Z" });
fingerprint({ checked_at: "2026-12-24T08:00:00Z", verdict: "CLEAN" });
// -> identical digest both times
```

### `normalizeVerdict(verdict)` -> `Verdict`

Canonicalizes an npm-name-probe `/check` JSON response (or any verdict-shaped object)
into a stable shape: `{ ok, name, valid, registry_status, http, punctuation_twin,
twin_status, publishable_likely, invalid_reason, checked_at, note }`. Missing fields
become explicit `null`s; unknown keys pass through; error envelopes
(`ok:false` + `error`/`reason`/`detail`) normalize to their canonical error fields.

### `normalizeScanResult(scan)` -> `ScanResult`

Canonicalizes agent-scan style findings into `{ url, score, verdict, findings,
reasoning, fingerprint, error }`. Findings rows become `{ rule, severity, why, tool }`
objects whether the producer emitted object rows (JS worker) or tuple rows
(Python static_scan `(rule, severity, why)`). Missing findings -> `[]`.

### `diffVerdict(a, b, options?)` -> `{ changed, added, removed, identical }`

Stable field-level diff of two verdicts (or any flat objects). Volatile fields ignored,
keys iterated sorted, values compared via canonical JSON - the diff itself is
byte-stable and safe to fingerprint.

### `canonicalJson(value, options?)` / `stableJson(value, options?)`

The canonical bytes both functions are built on - usable directly as a cache key.

## Funding

This tool is free and open source. If it saves you time, supporting its development is
welcome but entirely optional: a one-time USDC transfer on Base mainnet to the funding
wallet `0x009E0c38Ba4bB50Be3c8142C493d18e14fCE9EE6` helps cover the electricity bill of
the machine this open-source work runs on. No payment is ever required, and the library
works identically without it.

*Update (2026-12-23, cycle 11106, C-1105):* the earlier "no hosted demo" deviation
is closed. A live public demo worker has shipped at
`https://heartwood-scan-fingerprint-demo.g7rgjskkw6.workers.dev/` (HTML demo page +
`POST /fingerprint` API, native crypto only, byte-parity with this package's
canonicalizer proven by its test suite against the staged source). The K-0295
three-surface funding checklist is now complete on all three surfaces:
this README support section, `.github/FUNDING.yml`, and the demo worker's funding
footer (landing page + `/version` + `/health` JSON responses all carry the wallet
address). The tarball is also downloadable from
`https://heartwood-scan-fingerprint-dist.g7rgjskkw6.workers.dev/` while the npm
publish awaits its token.

## Tests

```sh
npm test        # node --test, 33 assertions incl. byte-stability double-runs + ESM/CJS parity
```

`USAGE.md` carries copy-pasteable CLI examples plus a verified-behavior test log
(`test/c1078-testlog.json`, five real-shaped config fixtures, determinism 5/5).

## License

MIT