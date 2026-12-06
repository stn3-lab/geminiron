/**
 * GeminIron Cockpit contract — thin public facade.
 *
 * Implementation lives in `./contract/`:
 *
 *   types.ts      wire-contract interfaces/types (pure declarations)
 *   labels.ts     takeover + segment labels (reads i18n)
 *   schemas.ts    defensive readers and shared scalar normalizers
 *   jobs.ts       job-view normalization, diff stats, resume-chain folding
 *   lifecycle.ts  tripped/warn/run/done predicates, review/attention rules
 *   topology.ts   node/attempt/edge contract transformation
 *   context.ts    context segments, turns, buckets and comparisons
 *   settings.ts   unified settings, env overrides, brain priority, executors
 *   usage.ts      ledger and usage windows
 *   pulse.ts      brain pulse, hotspot and progress copy
 *   session.ts    session scope and deferred completions
 *   scorecard.ts  session scorecard normalization/derivation
 *   state.ts      top-level `CockpitState` normalization
 *
 * The cockpit accepts two payload shapes defensively:
 *
 * 1. The unified `CockpitState` JSON emitted by the scheduler
 *    (`priority_state` / `pulse` / `topology` / `context` / `dashboard` /
 *    `delegation_granularity`).
 * 2. The legacy `DashboardState` payload (a `jobs` array plus health summaries),
 *    so the official Agent Flow side panel keeps working before the scheduler
 *    starts emitting the unified payload.
 *
 * Everything downstream consumes only the normalized, user-facing shape defined
 * in `./contract/types`. Internal Git plumbing (worktrees, branches, merges)
 * never appears here.
 */

export type {
  CockpitAdapter,
  CockpitAttempt,
  CockpitAttention,
  CockpitBrain,
  CockpitBrainHealthSummary,
  CockpitBrainState,
  CockpitCapabilities,
  CockpitComparisonMain,
  CockpitComparisonSubagents,
  CockpitContext,
  CockpitContextBucket,
  CockpitEdge,
  CockpitEnvOverrides,
  CockpitExecutorStatus,
  CockpitFailureCode,
  CockpitFailureDiagnostics,
  CockpitFile,
  CockpitGranularity,
  CockpitHotspot,
  CockpitJobDetails,
  CockpitLedger,
  CockpitLifecycle,
  CockpitNode,
  CockpitPendingCompletion,
  CockpitRecentSession,
  CockpitReview,
  CockpitReviewStatus,
  CockpitSegment,
  CockpitSegmentKey,
  CockpitSession,
  CockpitSessionComparison,
  CockpitSessionScorecard,
  CockpitSessionScorecardExecutor,
  CockpitSettingsSaveResult,
  CockpitState,
  CockpitTone,
  CockpitTurn,
  CockpitUiSettings,
  CockpitUsage,
  CockpitUsageBucket,
  CockpitUsageWindow,
} from "./contract/types";

export {
  COCKPIT_SEGMENT_LABELS,
  standaloneReadinessHint,
  TAKEOVER_LABEL,
  TAKEOVER_TITLE,
} from "./contract/state";
export {
  clampContextThresholds,
  CONTEXT_CRITICAL_MAX,
  CONTEXT_CRITICAL_MIN,
  CONTEXT_THRESHOLD_GAP,
  CONTEXT_WARN_MAX,
  CONTEXT_WARN_MIN,
  normalizeFailureCode,
} from "./contract/schemas";
export { filterBenignLogLines } from "./contract/jobs";
// Trust the backend flag exclusively: `crossReviewed: job.review.crossReviewed === true`.
// Same-engine reviews must never be upgraded to "跨审" by guessing executor names.
export { neutralAttention, readAttention } from "./contract/lifecycle";
export {
  normalizeBrain,
  normalizeExecutorStatuses,
  normalizeSettingsPatch,
} from "./contract/settings";
export { normalizeCockpitState } from "./contract/state";
