/**
 * scan-fingerprint v0.1.0
 * Zero-dependency stable JSON fingerprinting + verdict/scan-result normalization.
 *
 * Design invariants (verified by the test suite):
 *  - Byte-stable: fingerprint(obj) returns the same sha256 hex across runs,
 *    regardless of key insertion order. Volatile timestamp fields are stripped
 *    by default so scan output can feed cron on-change hashes without
 *    spurious fires (see the tree-wide K-0176 lesson).
 *  - Pure: no I/O, no globals, no clock reads. Inputs are never mutated.
 *  - Explicit nulls: normalize* functions always emit every documented key,
 *    with null for absent/unknown fields - downstream code never branches on
 *    key presence.
 *
 * Node >=18, ESM. A CJS mirror lives in index.cjs (same API).
 */

import { createHash } from "node:crypto";

export const VERSION = "0.1.0";

/** Default volatile-field names stripped by fingerprint() and canonical(). */
export const DEFAULT_VOLATILE = ["checked_at", "fetched_at", "generated_at", "timestamps"];

/* ------------------------------------------------------------------ */
/* Internal: canonical JSON with recursively sorted keys                */
/* ------------------------------------------------------------------ */

function isPlainObject(v) {
  if (v === null || typeof v !== "object") return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

function stripVolatile(value, volatileSet) {
  if (Array.isArray(value)) return value.map((v) => stripVolatile(v, volatileSet));
  if (!isPlainObject(value)) return value;
  const out = {};
  for (const key of Object.keys(value).sort()) {
    if (volatileSet.has(key)) continue;
    if (value[key] === undefined) { out[key] = null; continue; } // undefined == null for fingerprinting
    out[key] = stripVolatile(value[key], volatileSet);
  }
  return out;
}

/**
 * Serialize any JSON-safe value to canonical bytes: object keys sorted at
 * every depth, undefined omitted, deterministic number formatting via JSON.
 */
export function canonicalJson(value, { volatile = DEFAULT_VOLATILE } = {}) {
  const volatileSet = new Set(Array.isArray(volatile) ? volatile : []);
  const stripped = stripVolatile(value, volatileSet);
  return stableStringify(stripped);
}

function stableStringify(value) {
  if (value === undefined) return "null";
  if (value === null || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") return Number.isFinite(value) ? JSON.stringify(value) : "null";
  if (typeof value === "string") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(stableStringify).join(",") + "]";
  if (isPlainObject(value)) {
    const parts = [];
    for (const key of Object.keys(value).sort()) {
      const v = value[key];
      if (v === undefined) continue;
      parts.push(JSON.stringify(key) + ":" + stableStringify(v));
    }
    return "{" + parts.join(",") + "}";
  }
  // functions, symbols, bigint: not JSON-safe -> represent honestly
  return JSON.stringify(String(value));
}

/* ------------------------------------------------------------------ */
/* fingerprint                                                          */
/* ------------------------------------------------------------------ */

/**
 * Stable sha256 hex fingerprint of any JSON-safe value.
 * Object keys are sorted at every depth and volatile timestamp fields
 * (checked_at, fetched_at, generated_at, timestamps by default) are stripped,
 * so two structurally identical payloads fingerprint identically regardless
 * of key order or freshness stamps.
 *
 * Options:
 *   volatile: string[]  field names to strip (default DEFAULT_VOLATILE);
 *                       pass [] to fingerprint raw payloads.
 *   prefix:   string    prepended to the hex digest (e.g. "fp-").
 */
export function fingerprint(obj, { volatile = DEFAULT_VOLATILE, prefix = "" } = {}) {
  const bytes = canonicalJson(obj, { volatile });
  return prefix + createHash("sha256").update(bytes, "utf8").digest("hex");
}

/* ------------------------------------------------------------------ */
/* normalizeVerdict                                                     */
/* ------------------------------------------------------------------ */

// Canonical verdict shape emitted by the heartwood-npm-name-probe /check route
// (buildVerdict in worker index.js). Canonical keys first; unknown keys pass
// through, sorted; missing fields become explicit nulls.
const VERDICT_CANONICAL_KEYS = [
  "name",
  "valid",
  "registry_status",
  "http",
  "punctuation_twin",
  "twin_status",
  "publishable_likely",
  "invalid_reason",
  "checked_at",
];

function pick(src, key) {
  return src[key] === undefined ? null : src[key];
}

/**
 * Canonicalize an npm-name-probe verdict (the /check JSON response body, or
 * a bare verdict object) into a stable shape:
 *   { ok, name, valid, registry_status, http, punctuation_twin, twin_status,
 *     publishable_likely, invalid_reason, checked_at, note }
 * with explicit nulls for absent fields and unknown keys passed through in
 * sorted order. `ok` defaults to true only when the input is not an error
 * envelope; error bodies (ok:false + error/reason) normalize to their
 * canonical error fields.
 */
export function normalizeVerdict(verdict) {
  const src = isPlainObject(verdict) ? verdict : {};
  const out = {};
  if (src.ok === false) {
    out.ok = false;
    out.error = pick(src, "error");
    out.reason = pick(src, "reason");
    out.detail = pick(src, "detail");
  } else {
    out.ok = src.ok === undefined ? true : src.ok;
  }
  for (const key of VERDICT_CANONICAL_KEYS) {
    if (key === "ok") continue;
    out[key] = pick(src, key);
  }
  out.note = pick(src, "note");
  const known = new Set([...Object.keys(out), "ok"]);
  for (const key of Object.keys(src).sort()) {
    if (known.has(key)) continue;
    out[key] = src[key];
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* normalizeScanResult                                                  */
/* ------------------------------------------------------------------ */

const SCAN_CANONICAL_KEYS = [
  "url",
  "score",
  "verdict",
  "reasoning",
  "fingerprint",
  "error",
];

const FINDING_ROW_KEYS = ["rule", "severity", "why", "tool"];

/** Normalize one finding row ({rule, severity, why} or tuple form). */
function normalizeFindingRow(row) {
  if (Array.isArray(row)) {
    // tuple form used by the Python static_scan engine: (rule, severity, why)
    const out = { rule: null, severity: null, why: null, tool: null };
    out.rule = row[0] === undefined ? null : row[0];
    out.severity = row[1] === undefined ? null : row[1];
    out.why = row[2] === undefined ? null : row[2];
    for (let i = 3; i < row.length; i++) {
      if (!("extra_" + i in out)) out["extra_" + i] = row[i];
    }
    return out;
  }
  if (!isPlainObject(row)) {
    return { rule: null, severity: null, why: null, tool: null, raw: row === undefined ? null : row };
  }
  const out = { rule: null, severity: null, why: null, tool: null };
  for (const key of FINDING_ROW_KEYS) out[key] = pick(row, key);
  const known = new Set(FINDING_ROW_KEYS);
  for (const key of Object.keys(row).sort()) {
    if (known.has(key)) continue;
    out[key] = row[key];
  }
  return out;
}

/**
 * Canonicalize an agent-scan style scan result into a stable shape:
 *   { url, score, verdict, findings: [...normalized rows...], reasoning, fingerprint, error }
 * Findings become objects {rule, severity, why, tool, ...passthrough} regardless
 * of whether the producer emitted object rows or tuple rows. Unknown top-level
 * keys pass through sorted. Deterministic: identical input -> identical output.
 */
export function normalizeScanResult(scan) {
  const src = isPlainObject(scan) ? scan : {};
  const out = {};
  for (const key of SCAN_CANONICAL_KEYS) out[key] = pick(src, key);
  const findings = Array.isArray(src.findings) ? src.findings : [];
  out.findings = findings.map(normalizeFindingRow);
  const known = new Set(SCAN_CANONICAL_KEYS);
  known.add("findings");
  for (const key of Object.keys(src).sort()) {
    if (known.has(key)) continue;
    out[key] = src[key];
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* diffVerdict                                                          */
/* ------------------------------------------------------------------ */

function valuesEqual(a, b) {
  return stableStringify(a === undefined ? null : a) === stableStringify(b === undefined ? null : b);
}

/**
 * Stable field-level diff of two verdicts (or any two flat objects).
 * Returns { changed: [...], added: [...], removed: [...], identical: bool }
 * where each entry is { key, from, to } - values compared via canonical
 * JSON, keys iterated in sorted order. `volatile` names (default
 * DEFAULT_VOLATILE) are ignored so timestamp churn never registers as a diff.
 */
export function diffVerdict(a, b, { volatile = DEFAULT_VOLATILE } = {}) {
  const volatileSet = new Set(Array.isArray(volatile) ? volatile : []);
  const left = isPlainObject(a) ? a : {};
  const right = isPlainObject(b) ? b : {};
  const keys = [...new Set([...Object.keys(left), ...Object.keys(right)])].sort();
  const changed = [];
  const added = [];
  const removed = [];
  for (const key of keys) {
    if (volatileSet.has(key)) continue;
    const inLeft = key in left;
    const inRight = key in right;
    if (inLeft && !inRight) removed.push({ key, from: left[key], to: null });
    else if (!inLeft && inRight) added.push({ key, from: null, to: right[key] });
    else if (!valuesEqual(left[key], right[key])) changed.push({ key, from: left[key], to: right[key] });
  }
  return { changed, added, removed, identical: changed.length === 0 && added.length === 0 && removed.length === 0 };
}

/* ------------------------------------------------------------------ */
/* stableJson                                                          */
/* ------------------------------------------------------------------ */

/**
 * Canonical bytes of any JSON-safe value (same canonicalization fingerprint()
 * uses, exposed for logging / caching keyed on content).
 */
export function stableJson(value, options = {}) {
  return canonicalJson(value, options);
}