export type Surface = "inline" | "side_panel";
export type Granularity = "balanced" | "coarse" | "fine";
export type LoopHealth = "ok" | "warning" | "tripped";
export type ReviewStatus = "not_required" | "pending" | "approved" | "changes_requested";

export interface Telemetry {
  inputTokens: number;
  cachedInputTokens: number;
  cacheCreationTokens: number;
  outputTokens: number;
  netNewInputTokens: number;
  totalTokens: number;
  cacheHitRate: number | null;
  turns: number;
  toolCalls: number;
  totalErrors: number;
  consecutiveErrors: number;
  costUsd: number | null;
  hasData: boolean;
}

export interface DiffScope {
  filesChanged: number;
  insertions: number;
  deletions: number;
  outsideAllowedPaths: string[];
}

export interface ReviewInfo {
  status: ReviewStatus;
  crossReviewed: boolean;
  reviewerJobId: string | null;
  reviewerExecutor: string | null;
  summary: string | null;
}

/**
 * Objective verification evidence for one job.
 *
 * There is intentionally no `gateStatus` and no per-check pass/fail list: this
 * is the diff the job produced plus optional cross-engine review linkage. The
 * authoritative outcome stays `status` + `exitCode` + `summary`.
 */
export interface VerificationInfo {
  diffScope: DiffScope | null;
  review: ReviewInfo | null;
  /** Paths outside the caller's `allowed_paths`; informational only. */
  outsideAllowedPaths: string[];
}

export interface HealthSummary {
  totalJobs: number;
  runningJobs: number;
  completedJobs: number;
  failedJobs: number;
  warningJobs: number;
  loopTrippedJobs: number;
  inputTokens: number;
  cachedInputTokens: number;
  cacheCreationTokens: number;
  outputTokens: number;
  netNewInputTokens: number;
  totalTokens: number;
  cacheHitRate: number | null;
  totalTurns: number;
  totalErrors: number;
  costUsd: number | null;
  hotspotJobId: string | null;
  hotspotReason: string | null;
}
