/**
 * scan-fingerprint v0.1.0 - CJS mirror of index.mjs (same API, same bytes out).
 * Zero dependencies. Node >=18.
 */

"use strict";

const { createHash } = require("node:crypto");

const VERSION = "0.1.0";
const DEFAULT_VOLATILE = ["checked_at", "fetched_at", "generated_at", "timestamps"];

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
  return JSON.stringify(String(value));
}

function canonicalJson(value, options) {
  const opts = options || {};
  const volatile = opts.volatile === undefined ? DEFAULT_VOLATILE : opts.volatile;
  const volatileSet = new Set(Array.isArray(volatile) ? volatile : []);
  return stableStringify(stripVolatile(value, volatileSet));
}

function fingerprint(obj, options) {
  const opts = options || {};
  const volatile = opts.volatile === undefined ? DEFAULT_VOLATILE : opts.volatile;
  const prefix = opts.prefix === undefined ? "" : opts.prefix;
  const bytes = canonicalJson(obj, { volatile: volatile });
  return prefix + createHash("sha256").update(bytes, "utf8").digest("hex");
}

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

function normalizeVerdict(verdict) {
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

const SCAN_CANONICAL_KEYS = ["url", "score", "verdict", "reasoning", "fingerprint", "error"];
const FINDING_ROW_KEYS = ["rule", "severity", "why", "tool"];

function normalizeFindingRow(row) {
  if (Array.isArray(row)) {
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

function normalizeScanResult(scan) {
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

function valuesEqual(a, b) {
  return stableStringify(a === undefined ? null : a) === stableStringify(b === undefined ? null : b);
}

function diffVerdict(a, b, options) {
  const opts = options || {};
  const volatile = opts.volatile === undefined ? DEFAULT_VOLATILE : opts.volatile;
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

function stableJson(value, options) {
  return canonicalJson(value, options);
}

module.exports = {
  VERSION,
  DEFAULT_VOLATILE,
  fingerprint,
  canonicalJson,
  normalizeVerdict,
  normalizeScanResult,
  diffVerdict,
  stableJson,
};