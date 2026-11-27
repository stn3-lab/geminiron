export type Surface = "inline" | "side_panel";
export type Granularity = "balanced" | "coarse" | "fine";
export type LoopHealth = "ok" | "warning" | "tripped";
export type GateStatus = "passed" | "warning" | "failed" | "pending" | "unverified";
export type VerificationCheckStatus = "passed" | "failed" | "warning" | "skipped" | "unknown";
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

export interface VerificationCheck {
  name: string;
  label: string;
  status: VerificationCheckStatus;
  detail: string;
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

export interface VerificationInfo {
  gateStatus: GateStatus;
  checks: VerificationCheck[];
  diffScope: DiffScope | null;
  review: ReviewInfo | null;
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
  gatePassedJobs: number;
  gateWarningJobs: number;
  gateFailedJobs: number;
  gateUnverifiedJobs: number;
  gateVerifiedTotal: number;
  hotspotJobId: string | null;
  hotspotReason: string | null;
}
