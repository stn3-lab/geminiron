/**
 * Defensive payload readers and shared scalar normalizers.
 *
 * Every backend value is coerced exactly once here so the rest of the contract
 * can assume a normalized shape.
 */

import type { CockpitFailureCode, CockpitGranularity, CockpitLifecycle } from "./types";

export type Json = Record<string, unknown>;

export function rec(value: unknown): Json {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Json) : {};
}

export function arr(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function pick(source: Json, ...keys: string[]): unknown {
  for (const key of keys) {
    if (source[key] !== undefined && source[key] !== null) return source[key];
  }
  return undefined;
}

export function str(value: unknown, fallback = ""): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return fallback;
}

export function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/** Epoch-seconds timestamp: numbers pass through, ISO strings parse to seconds. */
export function stamp(value: unknown): number | null {
  const numeric = num(value);
  if (numeric !== null) return numeric;
  if (typeof value === "string" && value.trim()) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed / 1000;
  }
  return null;
}

export function bool(value: unknown, fallback = false): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const normalized = value.trim();
    if (!normalized) return fallback;
    return /^(1|true|yes|on)$/i.test(normalized);
  }
  return fallback;
}

/** Accept 0..1 fractions or 0..100 percentages; always return 0..100. */
export function pct(value: unknown): number | null {
  const raw = num(value);
  if (raw === null) return null;
  return raw > 0 && raw <= 1 ? raw * 100 : raw;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Accept an already-percentage 0..100 value without rescaling; clamp to 0..100. */
export function pct100(value: unknown): number | null {
  const raw = num(value);
  return raw === null ? null : clamp(raw, 0, 100);
}

/**
 * The backend persists `critical >= warn + 5` within [40, 98]. Mirror that
 * exact invariant here so a partial payload can never display (or send) a
 * value that silently jumps on the next authoritative read.
 */
export const CONTEXT_WARN_MIN = 30;
export const CONTEXT_WARN_MAX = 90;
export const CONTEXT_CRITICAL_MIN = 40;
export const CONTEXT_CRITICAL_MAX = 98;
export const CONTEXT_THRESHOLD_GAP = 5;

export function clampContextThresholds(
  warnValue: number,
  criticalValue: number,
): { warn: number; critical: number } {
  const warn = clamp(
    Math.trunc(Number.isFinite(warnValue) ? warnValue : 60),
    CONTEXT_WARN_MIN,
    CONTEXT_WARN_MAX,
  );
  const minimum = Math.min(
    CONTEXT_CRITICAL_MAX,
    Math.max(CONTEXT_CRITICAL_MIN, warn + CONTEXT_THRESHOLD_GAP),
  );
  const critical = clamp(
    Math.trunc(Number.isFinite(criticalValue) ? criticalValue : CONTEXT_CRITICAL_MAX),
    minimum,
    CONTEXT_CRITICAL_MAX,
  );
  return { warn, critical };
}

export function firstText(...values: unknown[]): string {
  for (const value of values) {
    const text = str(value);
    if (text) return text;
  }
  return "";
}

export function normalizeGranularity(value: unknown): CockpitGranularity {
  const raw = str(value).toLowerCase();
  if (raw === "coarse" || raw === "细" || raw === "粗") return raw === "细" ? "fine" : "coarse";
  if (raw === "fine") return "fine";
  return "balanced";
}

export function normalizeFailureCode(value: unknown): CockpitFailureCode {
  const raw = str(value).toLowerCase();
  if (raw === "timed_out" || raw === "timeout") return "timed_out";
  if (raw === "idle_timeout" || raw === "idle") return "idle_timeout";
  if (raw === "loop_guard" || raw === "loop" || raw === "tripped") return "loop_guard";
  if (raw === "cancelled" || raw === "canceled" || raw === "cancel") return "cancelled";
  if (raw === "failed" || raw === "failure" || raw === "error") return "failed";
  return null;
}

export function normalizeLifecycle(value: unknown): CockpitLifecycle | null {
  const raw = str(value).toLowerCase();
  if (raw === "tripped" || raw === "trip" || raw === "fault" || raw === "p0") return "tripped";
  if (raw === "warn" || raw === "warning" || raw === "stalled" || raw === "p1") return "warn";
  if (raw === "running" || raw === "busy" || raw === "p2") return "running";
  if (raw === "done" || raw === "ready" || raw === "complete" || raw === "p3") return "done";
  if (raw === "idle" || raw === "quiet" || raw === "p4") return "idle";
  return null;
}

export function formatCompact(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  if (total >= 3600) return `${Math.floor(total / 3600)}h${Math.floor((total % 3600) / 60)}m`;
  if (total >= 60) return `${Math.floor(total / 60)}m${String(total % 60).padStart(2, "0")}s`;
  return `${total}s`;
}
