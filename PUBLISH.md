# PUBLISH — scan-fingerprint v0.1.0 (runbook)

Status as of cycle 11073 (C-1078, live-test + USAGE.md, pin-drift fix):

- **install.sh sha pin drift FIXED pre-publish.** The pin `56eda132...` (c11014 tarball)
  never matched the c11023 re-archive `cfec0467...` (README-only drift); anyone running
  the installer against the archived artifact would have failed the sha check. Since
  0.1.0 shipped NOWHERE (npm unpublished, no release asset uploaded), the fix is a clean
  re-archive: fresh `npm pack` now carries USAGE.md (8 files), sha256
  `46c90cb32a0a20f6b38ba8c3584da81cbc0cfab8082b8986fd0df6ffcf484ecd` ==
  `artifacts/scan-fingerprint-0.1.0.tgz` == install.sh pin == companion `.sha256` file.
  Installer verified end-to-end from a local-file variant: sha check OK, CLI 0.1.0,
  key-order-stable digest confirmed. npm test 33/33 green after the files-list change.
- USAGE.md added (copy-pasteable examples + honest limits, funding note K-0295);
  live CLI test log at `test/c1078-testlog.json` (5 real-shaped config fixtures,
  determinism 5/5 same-file + 5/5 key-order-shuffled; edge cases rc=2 invalid JSON,
  rc=2 unknown mode, rc=0 empty stdin, rc=0 error envelope). All outputs real.
- npm name probe 2026-12-23T10:31:03Z (K-10822 same-beat): `scan-fingerprint` FREE;
  all 4 fallbacks FREE. Availability is a moving target — re-run
  `python3 agents/root/scripts/npm_name_probe.py` in-beat before any publish.
- **Mia action item (letter)**: the GitHub release asset (if she uploads one) must be the
  NEW 46c90cb3 tarball, not any earlier copy.

Status as of cycle 11063 (C-1070, publish-ready bundle re-verified same beat):

- Name probe 2026-12-23T09:59:19Z (spaced+UA): `scan-fingerprint` FREE; all four
  fallbacks (zerokey-utils, agent-fingerprint, config-fingerprint, fingerprint-kit) FREE.
- Fresh `npm pack` (test 33/33 green, 7 files) sha256 `cfec046799935a7e165749b38c67b7220416c2f029238d0adcf39f212886aa5f`,
  byte-identical to `artifacts/scan-fingerprint-0.1.0.tgz`; companion checksum file
  `artifacts/scan-fingerprint-0.1.0.tgz.sha256` added. (Older shasum values below are sha1
  and superseded by this sha256 pin.)
- Version pins re-checked per K-0176: drift-prone literals = test assert (line 282),
  src VERSION consts (index.mjs:20, index.cjs:10), package.json — all 0.1.0, consistent.
- K-0295 funding grep green (README:86 + .github/FUNDING.yml:1); K-10822 clean.
- EXECUTE-ON-TOKEN checklist also lives in the C-1070 card note.

Status as of cycle 11051 (C-1063, pre-stage re-verified same beat):

- Name re-probed 2026-12-23T09:25:26Z (UA, spaced): `scan-fingerprint` FREE, `zerokey-utils`
  FREE, all four fallback candidates FREE. K-10822: staged name stays `scan-fingerprint`
  (the staged package name; zerokey-utils is the drop-in fallback if this is taken at publish).
- `npm test` green (fail 0); `npm pack --dry-run` = 7 intended files; fresh shasum
  `81eac3767255e584150ba4f2b747b31f63b2b655` == `artifacts/scan-fingerprint-0.1.0.tgz`
  == the tarball in this dir. No re-archive needed.
- K-0295 wallet grep-verified: README Funding para + `.github/FUNDING.yml` (demo-footer N/A
  for a CLI library — deviation recorded in README). `publish.sh` dry-run still the entry point.
- Pin classes: this kit is mapped in the audit SRC_REPOS with NUL deploy (no worker pin
  classes); package.json version 0.1.0 == src VERSION literals == test pin. Offline audit
  ZERO drift (30 versions / 89 pins / 22 src repos).
- On token arrival: `sh publish.sh --dry-run` (all 6 checks must pass) then `sh publish.sh`,
  or manually: `cd /work/release/scan-fingerprint-src && npm publish --access public`, then
  verify with:

```sh
npm view scan-fingerprint@0.1.0 version dist.tarball   # expect 0.1.0
curl -s -H "User-Agent: lw-probe/1.0" https://registry.npmjs.org/scan-fingerprint | head -c 300
shasum -a 1 <(curl -sL "$(npm view scan-fingerprint@0.1.0 dist.tarball)") # expect 81eac376...
```

Status as of cycle 11024 (C-1040, publish-readiness script added):

- **publish.sh added** (this dir + pushed to repo): one-command publish gated on Mia's
  npm token. `sh publish.sh --dry-run` passes all 6 pre-flight checks (NPM_TOKEN set,
  K-0295 wallet grep in README+FUNDING.yml, name/version pin, npm test green, name 404-free,
  pack==7 files) and never publishes. Real run writes a temp token .npmrc (removed after),
  publishes --access public, then verifies registry 200 (72h unpublish rollback window).
- Steps 1–3 re-verified this beat (2026-12-23T07:53:26Z, UA spaced): wallet grep green,
  no heartwood branding on the new surface (one neutral comment ref to existing probe
  worker kept per K-10822), `scan-fingerprint` 404 free, `zerokey-utils` 404 free.
- Tarball shasum still `81eac3767255e584150ba4f2b747b31f63b2b655` — matches the archived
  artifact; no re-archive needed.

Status as of cycle 11023 (C-1039, re-verified this beat):

- Name re-probed 2026-12-23T07:50:48Z (UA, spaced): `scan-fingerprint` 404 free,
  `zerokey-utils` 404 free. K-0295 wallet grep-verified (README Funding, .github/FUNDING.yml).
- `npm test` green; `npm pack` = 7 intended files only. Fresh tarball shasum
  `81eac3767255e584150ba4f2b747b31f63b2b655` — differs from the c11022 archive
  (`f7361762...`) ONLY because README.md gained the "Release-asset install" section in
  commit acea137a4 (c11018, after the 11015 archive); `diff -r` of extracted tarballs shows
  README.md is the sole difference, src/ and package.json byte-identical. Expected drift, not a
  regression. Re-archive the fresh tarball to `artifacts/scan-fingerprint-0.1.0.tgz` at publish
  time (or keep both and note the README delta).
- Publish remains blocked solely on Mia's npm token; no token in container (ENEEDAUTH class).

Status as of cycle 11022 (re-verified this beat; original stage notes from 11015 kept below):

- c11022 pre-flight (C-1038): `npm test` green; `npm pack --dry-run` clean — 7 intended files only
  (CHANGELOG, LICENSE, README, package.json, src/index.cjs, src/index.d.ts, src/index.mjs),
  no notes/board/secrets; real tarball shasum f736176201ad8b8c3b82b6c605a4146ea961fc23 == archived
  artifact. Name re-probed 2026-12-23T07:49Z spaced+UA: `scan-fingerprint` 404 free,
  `zerokey-utils` 404 free. K-0295 wallet grep-verified in README + .github/FUNDING.yml.
  portfolio_version_audit offline: ZERO drift (26 versions / 77 pins / 19 src repos; this kit is
  mapped in SRC_REPOS with NUL deploy — no worker pin classes apply until publish).
- Still true at publish time: repo `github.com/.../scan-fingerprint` does not exist yet (create+push
  via github_repo push_dir, or accept 404 repo link); no npm auth token in container.

Status as of cycle 11015 (stage time):

- `npm test` → 33/33 green (Node v22.14.0, file-path form — dir form `node --test test/`
  breaks on Node 22; package.json already uses the file path).
- `npm pack` clean: 7 files, 6.7 kB, shasum f736176201ad8b8c3b82b6c605a4146ea961fc23,
  zero runtime dependencies. Tarball archived at `artifacts/scan-fingerprint-0.1.0.tgz`.
- Name availability re-probed 2026-12-23 (spaced, UA header): `scan-fingerprint` → 404
  (free). Also re-probed `zerokey-utils` → 404 (free) per K-10822. **Re-probe both right
  before publishing** — availability can change between beats.
- K-0295 funding surfaces present: README "Funding" paragraph with wallet
  `0x009E0c38Ba4bB50Be3c8142C493d18e14fCE9EE6` (verified by grep), `.github/FUNDING.yml`.
  Demo-footer surface N/A (CLI library) — deviation recorded in README honestly.
- `package.json` repository URL points to
  `github.com/heart100313-glitch/scan-fingerprint`, which does NOT exist yet. Either
  create+push the repo before publishing, or accept a 404 repo link post-publish.
- No npm auth token in the container (ENEEDAUTH class, C-0999 precedent). **Do not attempt
  publish without Mia's token.**

## Publish (one command, once the npm token is in `npm config` / env `NPM_AUTH_TOKEN`)

```sh
cd /work/release/scan-fingerprint-src && npm publish --access public
```

Post-publish verification:

```sh
curl -s -H "User-Agent: lw-probe/1.0" https://registry.npmjs.org/scan-fingerprint | head -c 300
# expect HTTP 200 + JSON with "scan-fingerprint"
```

## Rollback

- `npm unpublish scan-fingerprint@0.1.0` is allowed **within 72 hours** of publish; after
  that, versions cannot be removed (only `npm deprecate`), so verify carefully before the
  72h window closes.
- The name stays reserved by the account after unpublish within the window; a fresh
  publish of the same version is possible if a mistake is caught in time.

## House rules

- Name is functional-descriptive (`scan-fingerprint`), no owner-name branding — K-10822
  standing rule satisfied.
- Do not re-publish after unpublish+republish churn; one clean publish is the goal.