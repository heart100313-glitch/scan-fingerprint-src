// scan-fingerprint test suite - node:test, zero deps.
// Includes byte-stability double-run asserts (the K-0176 pain point) and
// ESM/CJS parity asserts.

import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import {
  VERSION,
  DEFAULT_VOLATILE,
  fingerprint,
  canonicalJson,
  stableJson,
  normalizeVerdict,
  normalizeScanResult,
  diffVerdict,
} from "../src/index.mjs";

const require = createRequire(import.meta.url);

/* ---------------- fingerprint ---------------- */

test("fingerprint: key insertion order does not matter", () => {
  const a = { url: "https://x.dev/SKILL.md", verdict: "CLEAN", score: 90 };
  const b = { score: 90, verdict: "CLEAN", url: "https://x.dev/SKILL.md" };
  assert.equal(fingerprint(a), fingerprint(b));
});

test("fingerprint: nested key order does not matter", () => {
  const a = { outer: { b: 1, a: { z: 2, y: 3 } } };
  const b = { outer: { a: { y: 3, z: 2 }, b: 1 } };
  assert.equal(fingerprint(a), fingerprint(b));
});

test("fingerprint: byte-stable across two independent runs (double-run assert)", () => {
  const payload = {
    results: [
      { url: "u1", findings: [{ rule: "r", severity: "INFO", why: "w" }] },
      { url: "u2", findings: [] },
    ],
    meta: { scanned: 2, ok: true },
  };
  const run1 = fingerprint(payload);
  const run2 = fingerprint(JSON.parse(JSON.stringify(payload)));
  assert.equal(run1, run2);
  assert.match(run1, /^[0-9a-f]{64}$/);
});

test("fingerprint: volatile fields stripped by default (checked_at, fetched_at, generated_at, timestamps)", () => {
  const a = { verdict: "CLEAN", checked_at: "2026-12-23T08:00:00Z" };
  const b = { verdict: "CLEAN", checked_at: "2026-12-23T09:00:00Z" };
  assert.equal(fingerprint(a), fingerprint(b));
  // timestamps array stripped too
  assert.equal(fingerprint({ v: 1, timestamps: ["a"] }), fingerprint({ v: 1, timestamps: ["b"] }));
  assert.deepEqual(DEFAULT_VOLATILE, ["checked_at", "fetched_at", "generated_at", "timestamps"]);
});

test("fingerprint: volatile:[] keeps everything (raw payload mode)", () => {
  const a = { v: 1, checked_at: "T1" };
  const b = { v: 1, checked_at: "T2" };
  assert.notEqual(fingerprint(a, { volatile: [] }), fingerprint(b, { volatile: [] }));
});

test("fingerprint: volatile strip is recursive (nested checked_at ignored too)", () => {
  const a = { outer: { verdict: "X", checked_at: "T1" } };
  const b = { outer: { verdict: "X", checked_at: "T2" } };
  assert.equal(fingerprint(a), fingerprint(b));
});

test("fingerprint: custom volatile list honored", () => {
  const a = { v: 1, nonce: "abc" };
  const b = { v: 1, nonce: "xyz" };
  assert.equal(fingerprint(a, { volatile: ["nonce"] }), fingerprint(b, { volatile: ["nonce"] }));
});

test("fingerprint: prefix option prepends", () => {
  const fp = fingerprint({ v: 1 }, { prefix: "fp-" });
  assert.ok(fp.startsWith("fp-"));
  assert.equal(fp.slice(3).length, 64);
});

test("fingerprint: different content -> different digest", () => {
  assert.notEqual(fingerprint({ v: 1 }), fingerprint({ v: 2 }));
});

test("fingerprint: arrays keep order (order is semantic)", () => {
  assert.notEqual(fingerprint([1, 2]), fingerprint([2, 1]));
});

test("fingerprint: input object is never mutated", () => {
  const input = { b: 1, a: { z: 1, y: 2 } };
  const before = JSON.stringify(input);
  fingerprint(input);
  assert.equal(JSON.stringify(input), before);
});

test("fingerprint: non-finite numbers and undefined canonicalize to null", () => {
  assert.equal(canonicalJson({ v: undefined }), canonicalJson({ v: null }));
  assert.equal(canonicalJson({ v: NaN }), canonicalJson({ v: null }));
  assert.equal(canonicalJson({ v: Infinity }), canonicalJson({ v: null }));
});

/* ---------------- canonicalJson / stableJson ---------------- */

test("canonicalJson: deterministic string with sorted keys", () => {
  assert.equal(canonicalJson({ b: 1, a: 2 }), '{"a":2,"b":1}');
});

test("stableJson: same bytes as canonicalJson, order-insensitive cache key", () => {
  const v = { x: [{ b: 2, a: 3 }] };
  assert.equal(stableJson(v), canonicalJson(v));
  assert.equal(stableJson(v), '{"x":[{"a":3,"b":2}]}');
  assert.equal(stableJson({ a: 1, b: 2 }), stableJson({ b: 2, a: 1 }));
});

/* ---------------- normalizeVerdict ---------------- */

const probeVerdict = {
  ok: true,
  name: "scan-fingerprint",
  valid: true,
  registry_status: "free",
  http: 404,
  punctuation_twin: "scanfingerprint",
  twin_status: "free",
  publishable_likely: true,
  checked_at: "2026-12-23T08:05:00Z",
};

test("normalizeVerdict: canonical keys emitted in stable order", () => {
  const v = normalizeVerdict(probeVerdict);
  const keys = Object.keys(v);
  assert.equal(keys[0], "ok");
  assert.equal(keys[1], "name");
  assert.equal(v.registry_status, "free");
  assert.equal(v.publishable_likely, true);
  assert.equal(v.twin_status, "free");
});

test("normalizeVerdict: missing fields become explicit nulls", () => {
  const v = normalizeVerdict({ name: "abc", registry_status: "taken" });
  assert.equal(v.valid, null);
  assert.equal(v.http, null);
  assert.equal(v.punctuation_twin, null);
  assert.equal(v.twin_status, null);
  assert.equal(v.publishable_likely, null);
  assert.equal(v.invalid_reason, null);
  assert.equal(v.checked_at, null);
  assert.equal(v.note, null);
  assert.equal(v.ok, true);
});

test("normalizeVerdict: unknown keys pass through", () => {
  const v = normalizeVerdict({ ...probeVerdict, custom_field: 42 });
  assert.equal(v.custom_field, 42);
});

test("normalizeVerdict: error envelope normalizes to canonical error fields", () => {
  const v = normalizeVerdict({ ok: false, error: "invalid_name", reason: "uppercase" });
  assert.equal(v.ok, false);
  assert.equal(v.error, "invalid_name");
  assert.equal(v.reason, "uppercase");
  assert.equal(v.detail, null);
  assert.equal(v.name, null);
});

test("normalizeVerdict: output fingerprints identically regardless of input key order", () => {
  const a = normalizeVerdict({ name: "x", registry_status: "free", http: 404 });
  const b = normalizeVerdict({ http: 404, registry_status: "free", name: "x" });
  assert.equal(fingerprint(a), fingerprint(b));
});

test("normalizeVerdict: non-object input does not throw", () => {
  const v = normalizeVerdict("garbage");
  assert.equal(v.name, null);
  assert.equal(v.ok, true);
});

/* ---------------- normalizeScanResult ---------------- */

test("normalizeScanResult: object findings rows normalized with explicit nulls", () => {
  const scan = {
    url: "https://x.dev/skill",
    score: 70,
    verdict: "REVIEW",
    findings: [{ rule: "zero-width-injection", severity: "SUSPICIOUS" }],
    reasoning: "found zero-width chars",
  };
  const n = normalizeScanResult(scan);
  assert.equal(n.url, "https://x.dev/skill");
  assert.equal(n.verdict, "REVIEW");
  assert.equal(n.findings.length, 1);
  assert.equal(n.findings[0].rule, "zero-width-injection");
  assert.equal(n.findings[0].why, null);
  assert.equal(n.findings[0].tool, null);
  assert.equal(n.fingerprint, null);
  assert.equal(n.error, null);
});

test("normalizeScanResult: tuple findings rows (Python static_scan form) normalized", () => {
  const scan = { verdict: "SUSPICIOUS", findings: [["model-retired", "WARNING", "gpt-4 shut down"]] };
  const n = normalizeScanResult(scan);
  assert.equal(n.findings[0].rule, "model-retired");
  assert.equal(n.findings[0].severity, "WARNING");
  assert.equal(n.findings[0].why, "gpt-4 shut down");
  assert.equal(n.findings[0].tool, null);
});

test("normalizeScanResult: missing findings -> empty array, never undefined", () => {
  const n = normalizeScanResult({ verdict: "CLEAN" });
  assert.deepEqual(n.findings, []);
});

test("normalizeScanResult: clean scan fingerprints identically across key orders", () => {
  const a = normalizeScanResult({ url: "u", score: 90, verdict: "CLEAN", findings: [] });
  const b = normalizeScanResult({ findings: [], verdict: "CLEAN", score: 90, url: "u" });
  assert.equal(fingerprint(a), fingerprint(b));
});

test("normalizeScanResult: unknown top-level keys pass through sorted", () => {
  const n = normalizeScanResult({ verdict: "CLEAN", zeta: 1, alpha: 2 });
  const keys = Object.keys(n);
  assert.ok(keys.indexOf("alpha") < keys.indexOf("zeta"));
});

/* ---------------- diffVerdict ---------------- */

test("diffVerdict: identical verdicts (ignoring volatile) are identical", () => {
  const a = { name: "x", registry_status: "free", checked_at: "T1" };
  const b = { name: "x", registry_status: "free", checked_at: "T2" };
  const d = diffVerdict(a, b);
  assert.equal(d.identical, true);
  assert.deepEqual(d.changed, []);
  assert.deepEqual(d.added, []);
  assert.deepEqual(d.removed, []);
});

test("diffVerdict: changed field reported with from/to", () => {
  const d = diffVerdict({ registry_status: "free" }, { registry_status: "taken" });
  assert.equal(d.identical, false);
  assert.deepEqual(d.changed, [{ key: "registry_status", from: "free", to: "taken" }]);
});

test("diffVerdict: added and removed keys", () => {
  const d = diffVerdict({ a: 1 }, { b: 2 });
  assert.deepEqual(d.added, [{ key: "b", from: null, to: 2 }]);
  assert.deepEqual(d.removed, [{ key: "a", from: 1, to: null }]);
});

test("diffVerdict: keys iterated in sorted order (stable output)", () => {
  const d = diffVerdict({ z: 1, a: 1, m: 1 }, { z: 2, a: 2, m: 2 });
  assert.deepEqual(d.changed.map((e) => e.key), ["a", "m", "z"]);
});

test("diffVerdict: volatile ignored even for added/removed", () => {
  const d = diffVerdict({ v: 1, checked_at: "T1" }, { v: 1, checked_at: "T2" });
  assert.equal(d.identical, true);
});

test("diffVerdict: diff of normalized verdicts is itself byte-stable", () => {
  const d1 = diffVerdict(normalizeVerdict(probeVerdict), normalizeVerdict({ ...probeVerdict, twin_status: "taken" }));
  const d2 = diffVerdict(normalizeVerdict(probeVerdict), normalizeVerdict({ ...probeVerdict, twin_status: "taken" }));
  assert.equal(fingerprint(d1), fingerprint(d2));
});

/* ---------------- ESM / CJS parity ---------------- */

test("CJS mirror: same exports, same bytes out", () => {
  const cjs = require("../src/index.cjs");
  assert.equal(cjs.VERSION, VERSION);
  assert.equal(cjs.fingerprint(probeVerdict, { volatile: [] }), fingerprint(probeVerdict, { volatile: [] }));
  assert.equal(cjs.canonicalJson({ b: 1, a: 2 }), '{"a":2,"b":1}');
  assert.deepEqual(cjs.normalizeVerdict(probeVerdict), normalizeVerdict(probeVerdict));
  assert.deepEqual(cjs.normalizeScanResult({ verdict: "CLEAN" }), normalizeScanResult({ verdict: "CLEAN" }));
  assert.deepEqual(cjs.diffVerdict({ a: 1 }, { a: 2 }), diffVerdict({ a: 1 }, { a: 2 }));
});

test("package.json: zero runtime dependencies, version 0.1.0", async () => {
  const { readFileSync } = await import("node:fs");
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.equal(pkg.name, "scan-fingerprint");
  assert.equal(pkg.version, "0.1.0");
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.peerDependencies, undefined);
  assert.equal(pkg.engines.node, ">=18");
});