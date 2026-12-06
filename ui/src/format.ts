import type { ReviewStatus, Telemetry, VerificationInfo } from "./contract";
import { t } from "./i18n";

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

export function reviewLabel(status: ReviewStatus): string {
  if (status === "approved") return t("format.review.approved");
  if (status === "changes_requested") return t("format.review.changesRequested");
  if (status === "pending") return t("format.review.pending");
  return t("format.review.none");
}

/**
 * One-line, factual diff summary for a job: how many files changed, how many
 * lines were added/removed, and whether anything landed outside the caller's
 * allowed paths. Never a pass/fail verdict.
 */
export function diffScopeSummary(verification: VerificationInfo | null): string {
  const scope = verification?.diffScope;
  if (!scope) return "";
  const files = formatCount(scope.filesChanged);
  const outside = scope.outsideAllowedPaths.length
    ? t("format.outsideScope", { paths: scope.outsideAllowedPaths.slice(0, 3).join(", ") })
    : "";
  return t("format.diffScope", {
    files,
    insertions: formatCount(scope.insertions),
    deletions: formatCount(scope.deletions),
    outside,
  });
}

/** Reviewer engine + verdict, or "" when no review was linked. */
export function reviewSummary(verification: VerificationInfo | null): string {
  const review = verification?.review;
  if (!review || review.status === "not_required") return "";
  const reviewer = review.reviewerExecutor || "AGY";
  return `${reviewer} · ${reviewLabel(review.status)}`;
}
