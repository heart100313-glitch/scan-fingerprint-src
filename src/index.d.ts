export declare const VERSION: string;
export declare const DEFAULT_VOLATILE: string[];

export interface FingerprintOptions {
  /** Field names to strip before hashing (default: DEFAULT_VOLATILE). Pass [] for raw payload. */
  volatile?: string[];
  /** Prepended to the hex digest, e.g. "fp-". */
  prefix?: string;
}

export declare function fingerprint(obj: unknown, options?: FingerprintOptions): string;
export declare function canonicalJson(value: unknown, options?: FingerprintOptions): string;
export declare function stableJson(value: unknown, options?: FingerprintOptions): string;

export interface Verdict {
  ok?: boolean;
  name?: string | null;
  valid?: boolean | null;
  registry_status?: string | null;
  http?: number | null;
  punctuation_twin?: string | null;
  twin_status?: string | null;
  publishable_likely?: boolean | null;
  invalid_reason?: string | null;
  checked_at?: string | null;
  note?: string | null;
  error?: string | null;
  reason?: string | null;
  detail?: string | null;
  [key: string]: unknown;
}

export declare function normalizeVerdict(verdict: unknown): Verdict;

export interface FindingRow {
  rule: string | null;
  severity: string | null;
  why: string | null;
  tool: string | null;
  [key: string]: unknown;
}

export interface ScanResult {
  url: string | null;
  score: number | null;
  verdict: string | null;
  findings: FindingRow[];
  reasoning: string | null;
  fingerprint: string | null;
  error: unknown;
  [key: string]: unknown;
}

export declare function normalizeScanResult(scan: unknown): ScanResult;

export interface DiffEntry {
  key: string;
  from: unknown;
  to: unknown;
}

export interface DiffResult {
  changed: DiffEntry[];
  added: DiffEntry[];
  removed: DiffEntry[];
  identical: boolean;
}

export declare function diffVerdict(a: unknown, b: unknown, options?: FingerprintOptions): DiffResult;