import type { Job, StatusKind } from "./model";
import type { OrbVendor } from "./orbs";
import { formatElapsed } from "./format";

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
  if (role === "explorer") return "代码探索";
  if (role === "reviewer") return "代码审校";
  if (role === "tester") return "验证任务";
  if (role === "implementer") return "实现任务";
  return "协作任务";
}

export function vendorLabel(vendor: OrbVendor): string {
  if (vendor === "claude") return "Claude";
  if (vendor === "agy") return "AGY";
  return "Codex";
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
  if (phase === "explore") return "探索";
  if (phase === "plan") return "规划";
  if (phase === "execute") return "执行";
  if (phase === "review") return "审查";
  if (phase === "verify") return "验证";
  return "协作";
}

export function summaryPreview(job: Job): string {
  return job.summary.trim() || "暂无摘要，任务仍在执行中。";
}

export function timeoutNote(job: Job): string {
  const reason = job.timeoutReason;
  if (!reason) return "";
  return reason === "idle" ? "Idle timeout · 静默超时" : "Runtime timeout · 运行超时";
}
