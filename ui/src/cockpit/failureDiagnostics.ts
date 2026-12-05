/**
 * Bilingual, human-readable terminal-failure diagnostics.
 *
 * The backend emits structured `failure_code` / `failure_duration_sec` /
 * `failure_touched_files` / `failure_detail`; the UI turns those into one
 * sentence instead of leaking raw CLI errors. The detail (already sanitized
 * and length-limited by the backend) is shown as a secondary line only.
 */

import { escapeHtml } from "../format";
import { t } from "../i18n";
import type {
  CockpitFailureCode,
  CockpitFailureDiagnostics,
} from "./cockpitContract";

export function failureDurationText(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) return "";
  const total = Math.max(0, Math.round(seconds));
  if (total >= 3600) {
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    return t("failure.duration.hour", { h: hours, m: minutes });
  }
  if (total >= 60) return t("failure.duration.min", { n: Math.floor(total / 60) });
  return t("failure.duration.sec", { n: total });
}

const FAILURE_KEYS: Record<Exclude<CockpitFailureCode, null>, string> = {
  timed_out: "failure.timedOut",
  idle_timeout: "failure.idleTimeout",
  loop_guard: "failure.loopGuard",
  failed: "failure.failed",
  cancelled: "failure.cancelled",
};

/** The reason line without the recommendation, exported for tests. */
export function failureReasonText(node: CockpitFailureDiagnostics): string {
  const code = node.failure_code;
  if (!code) return "";
  const key = FAILURE_KEYS[code];
  if (!key) return "";
  const duration = failureDurationText(node.failure_duration_sec);
  const reason = t(key, { duration });
  const touched = t(
    node.failure_touched_files ? "failure.touchedFiles" : "failure.noTouchedFiles",
  );
  return t("failure.headline", { reason, touched });
}

export function failureBannerMarkup(
  node: CockpitFailureDiagnostics,
  variant: "popover" | "graph" = "popover",
): string {
  const code = node.failure_code;
  if (!code) return "";
  const reason = failureReasonText(node);
  if (!reason) return "";
  const hint = t(variant === "graph" ? "failure.graphHint" : "failure.hint");
  const detail = node.failure_detail
    ? `<div class="gi-failure-detail">${escapeHtml(node.failure_detail)}</div>`
    : "";
  return `<div class="gi-failure-banner is-${code}" data-failure-code="${code}" role="status">
    <div class="gi-failure-head"><span class="gi-failure-icon" aria-hidden="true">!</span><strong>${escapeHtml(reason)}</strong></div>
    <div class="gi-failure-hint">${escapeHtml(hint)}</div>
    ${detail}
  </div>`;
}
