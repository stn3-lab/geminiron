import type {
  GateStatus,
  ReviewStatus,
  Telemetry,
  VerificationCheckStatus,
  VerificationInfo,
} from "./contract";
import { t } from "./i18n";

export interface GateChip {
  key: string;
  label: string;
  status: VerificationCheckStatus | GateStatus;
}

const GATE_ORDER = ["unit", "type", "build", "scope", "review"] as const;
type GateKey = (typeof GATE_ORDER)[number];

function gateKeyLabel(key: GateKey): string {
  return t(`format.gate${key.charAt(0).toUpperCase()}${key.slice(1)}`);
}

const GATE_MATCHERS: Record<GateKey, RegExp> = {
  unit: /unit|test|pytest|vitest|jest|spec|单测|测试/i,
  type: /type|tsc|mypy|pyright|类型/i,
  build: /build|bundle|compile|构建/i,
  scope: /scope|path|diff|range|范围/i,
  review: /review|cross|审查|评审/i,
};

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function compact(value: number, divisor: number, suffix: string): string {
  const scaled = value / divisor;
  const digits = Math.abs(scaled) >= 100 ? 0 : 1;
  return `${scaled.toFixed(digits).replace(/\.0+$/, "")}${suffix}`;
}

export function formatTokens(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const absolute = Math.abs(value);
  if (absolute >= 1_000_000_000) return compact(value, 1_000_000_000, "B");
  if (absolute >= 1_000_000) return compact(value, 1_000_000, "M");
  if (absolute >= 1_000) return compact(value, 1_000, "K");
  return Math.max(0, Math.round(value)).toLocaleString("en-US");
}

export function formatCount(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return Math.max(0, Math.round(value)).toLocaleString("en-US");
}

/** Accept either 0..1 fractions or 0..100 percentages from older payloads. */
export function normalizeRate(value: number | null | undefined): number | null {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  if (value > 1 && value <= 100) return value / 100;
  return Math.min(1, Math.max(0, value));
}

export function formatPercent(value: number | null | undefined, digits = 1): string {
  const rate = normalizeRate(value);
  if (rate === null) return "—";
  return `${(rate * 100).toFixed(digits).replace(/\.0+$/, "")}%`;
}

export function formatCost(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  if (value === 0) return "$0";
  if (value < 0.01) return `$${value.toFixed(4)}`;
  if (value < 1) return `$${value.toFixed(3)}`;
  return `$${value.toFixed(2)}`;
}

export function formatElapsed(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours) return `${hours}h ${minutes}m`;
  if (minutes) return `${minutes}m ${secs}s`;
  return `${secs}s`;
}

/** Serene, compact elapsed label for the side panel (`18m`, `1h 4m`, `42s`). */
export function formatElapsedCompact(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (hours) return `${hours}h ${minutes}m`;
  if (minutes) return `${minutes}m`;
  return `${total % 60}s`;
}

export function cacheTone(value: number | null | undefined): "good" | "warn" | "bad" | "muted" {
  const rate = normalizeRate(value);
  if (rate === null) return "muted";
  if (rate >= 0.85) return "good";
  if (rate >= 0.6) return "warn";
  return "bad";
}

export function telemetrySummary(telemetry: Telemetry | null): string {
  if (!telemetry?.hasData) return t("format.noTelemetry");
  return t("format.telemetrySummary", {
    tokens: formatTokens(telemetry.totalTokens),
    cache: formatPercent(telemetry.cacheHitRate),
    turns: formatCount(telemetry.turns),
    errors: formatCount(telemetry.totalErrors),
  });
}

export function gateSymbol(status: VerificationCheckStatus | GateStatus): string {
  if (status === "passed") return "✓";
  if (status === "failed") return "✕";
  if (status === "warning") return "!";
  if (status === "pending") return "·";
  return "–";
}

export function gateLabel(status: VerificationCheckStatus | GateStatus): string {
  if (status === "passed") return t("format.gate.passed");
  if (status === "failed") return t("format.gate.failed");
  if (status === "warning") return t("format.gate.warning");
  if (status === "skipped") return t("format.gate.skipped");
  if (status === "pending") return t("format.gate.pending");
  if (status === "unverified") return t("format.gate.unverified");
  return t("format.gate.unknown");
}

export function reviewLabel(status: ReviewStatus): string {
  if (status === "approved") return t("format.review.approved");
  if (status === "changes_requested") return t("format.review.changesRequested");
  if (status === "pending") return t("format.review.pending");
  return t("format.review.none");
}

function normalizedCheckStatus(value: string): VerificationCheckStatus {
  if (value === "passed" || value === "failed" || value === "warning" || value === "skipped") return value;
  return "unknown";
}

/**
 * Collapse a verification payload into the five gate chips used by the compact
 * task rows. Known checks win; scope/review are synthesized when the backend
 * only supplied structured diff/review data.
 */
export function verificationChips(verification: VerificationInfo | null, limit = 5): GateChip[] {
  if (!verification) return [];
  const byKey = new Map<GateKey, GateChip>();
  for (const check of verification.checks) {
    const match = GATE_ORDER.find(
      (key) => GATE_MATCHERS[key].test(check.name) || GATE_MATCHERS[key].test(check.label),
    );
    const key = match ?? `check:${check.name || check.label}`;
    if (byKey.has(key as GateKey)) continue;
    byKey.set(key as GateKey, {
      key,
      label: match ? gateKeyLabel(match) : (check.label || check.name).slice(0, 6),
      status: normalizedCheckStatus(check.status),
    });
  }
  if (!byKey.has("scope") && verification.diffScope) {
    byKey.set("scope", {
      key: "scope",
      label: gateKeyLabel("scope"),
      status: verification.diffScope.outsideAllowedPaths.length ? "warning" : "passed",
    });
  }
  if (!byKey.has("review") && verification.review && verification.review.status !== "not_required") {
    const status =
      verification.review.status === "approved"
        ? "passed"
        : verification.review.status === "changes_requested"
          ? "failed"
          : "warning";
    byKey.set("review", { key: "review", label: gateKeyLabel("review"), status });
  }
  const ordered = [...byKey.values()].sort((left, right) => {
    const leftIndex = GATE_ORDER.indexOf(left.key as GateKey);
    const rightIndex = GATE_ORDER.indexOf(right.key as GateKey);
    return (leftIndex === -1 ? 99 : leftIndex) - (rightIndex === -1 ? 99 : rightIndex);
  });
  return ordered.slice(0, limit);
}
