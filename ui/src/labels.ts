import type { Job, StatusKind } from "./model";
import type { Granularity } from "./contract";
import type { OrbVendor } from "./orbs";
import { formatElapsed } from "./format";
import { executorBadge } from "./executorRegistry";
import { t } from "./i18n";

export const DONE_STATUSES = new Set(["done", "completed", "success", "succeeded"]);
export const RUNNING_STATUSES = new Set(["running", "active", "queued", "pending", "starting", "in_progress"]);
export const ISSUE_STATUSES = new Set([
  "failed",
  "error",
  "canceled",
  "cancelled",
  "timed_out",
  "timeout",
  "blocked",
  "interrupted",
]);

export function statusKind(status: string): StatusKind {
  const normalized = status.toLowerCase().replaceAll(" ", "_");
  if (RUNNING_STATUSES.has(normalized)) return "running";
  if (DONE_STATUSES.has(normalized)) return "done";
  if (ISSUE_STATUSES.has(normalized) || normalized.includes("fail") || normalized.includes("cancel")) {
    return "issues";
  }
  return "other";
}

/**
 * Never collapse distinct jobs into one generic label: fall back to a concise
 * slice of the job's own prompt, then its role, and only then to "协作任务".
 */
export function jobTitle(job: Job): string {
  const explicit = job.taskTitle.trim();
  if (explicit) return explicit;
  for (const rawLine of job.prompt.split("\n")) {
    const line = rawLine
      .trim()
      .replace(/^\[Role:[^\]]*\]\s*/i, "")
      .replace(/^[#>*\-\d.\s]+/, "")
      .replace(/`/g, "")
      .trim();
    if (!line) continue;
    return line.length > 46 ? `${line.slice(0, 44)}…` : line;
  }
  const role = job.role.toLowerCase();
  if (role === "explorer") return t("labels.role.explorer");
  if (role === "reviewer") return t("labels.role.reviewer");
  if (role === "tester") return t("labels.role.tester");
  if (role === "implementer") return t("labels.role.implementer");
  return t("labels.role.default");
}

export function vendorLabel(vendor: OrbVendor): string {
  return executorBadge(vendor);
}

export function orbStatusLabel(job: Job): string {
  if (job.statusText) return job.statusText;
  switch (job.orbState) {
    case "queued":
      return "Queued";
    case "thinking": {
      const activity = job.activityLabel.toLowerCase();
      if (/search|explore|research|grep|find|scan/.test(activity)) return "Searching...";
      return "Reasoning...";
    }
    case "executing":
      return "Editing...";
    case "verifying":
      return "Verifying...";
    case "slow_warn":
    case "stalled":
      return "Slow";
    case "failed":
      return /timeout|timed_out/.test(job.status) ? "Timed Out" : "Failed";
    case "completed":
      return "Done";
    default:
      return "Queued";
  }
}

/**
 * Natural Chinese status copy for the Side Panel. Never expose raw internal
 * slugs; loop protection wins over the transport status because it is the more
 * actionable state for the reader.
 */
export function sideStatusLabel(job: Job): string {
  if (job.loopHealth === "tripped") return t("labels.loopTripped");
  if (job.loopHealth === "warning") return t("labels.loopWarning");
  const kind = statusKind(job.status);
  if (kind === "done") return t("labels.done");
  if (kind === "issues") {
    return /timeout|timed_out|time_out/.test(job.status.toLowerCase())
      ? t("labels.timedOut")
      : t("labels.failed");
  }
  if (kind === "running") {
    switch (job.orbState) {
      case "thinking":
        return t("labels.thinking");
      case "verifying":
        return t("labels.verifying");
      case "executing":
        return t("labels.executing");
      case "slow_warn":
        return t("labels.slow");
      case "stalled":
        return t("labels.stalled");
      case "failed":
        return t("labels.failed");
      case "completed":
        return t("labels.done");
      default:
        return t("labels.queued");
    }
  }
  return t("labels.pending");
}

export function granularityLabel(granularity: Granularity): string {
  if (granularity === "coarse") return t("labels.granularity.coarse");
  if (granularity === "fine") return t("labels.granularity.fine");
  return t("labels.granularity.balanced");
}

export function jobElapsed(job: Job): number {
  if (statusKind(job.status) === "running") {
    const start = job.startedAt ?? job.createdAt;
    return start === null ? (job.elapsedSec ?? 0) : Math.max(0, Date.now() / 1000 - start);
  }
  return job.elapsedSec ?? 0;
}

export function elapsedLabel(job: Job): string {
  return formatElapsed(jobElapsed(job));
}

export function phaseLabel(phase: string): string {
  if (phase === "explore") return t("labels.phase.explore");
  if (phase === "plan") return t("labels.phase.plan");
  if (phase === "execute") return t("labels.phase.execute");
  if (phase === "review") return t("labels.phase.review");
  if (phase === "verify") return t("labels.phase.verify");
  return t("labels.phase.default");
}

export function summaryPreview(job: Job): string {
  return job.summary.trim() || t("labels.noSummary");
}

export function timeoutNote(job: Job): string {
  const reason = job.timeoutReason;
  if (!reason) return "";
  return reason === "idle" ? t("labels.idleTimeout") : t("labels.runtimeTimeout");
}
