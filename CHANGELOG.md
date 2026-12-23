# Changelog

## 0.1.0 (2026-12-23)

Initial release.

- `fingerprint(obj)` - byte-stable sha256 hex; recursive key sorting; volatile
  timestamp fields (`checked_at`, `fetched_at`, `generated_at`, `timestamps`) stripped
  recursively by default; `undefined` canonicalizes to `null`; inputs never mutated.
- `normalizeVerdict(verdict)` - canonical shape for npm-name-probe `/check` verdicts
  with explicit nulls and sorted passthrough of unknown keys; error envelopes supported.
- `normalizeScanResult(scan)` - agent-scan style findings normalized to sorted stable
  rows; accepts both object rows (JS worker) and tuple rows (Python static_scan).
- `diffVerdict(a, b)` - stable field-level diff (added/removed/changed), volatile
  fields ignored, output itself byte-stable.
- `canonicalJson` / `stableJson` - the canonical serialization both built on.
- ESM + CJS dual export, TypeScript types, Node >= 18, zero runtime dependencies.
- 33-test suite incl. byte-stability double-run asserts and ESM/CJS parity.