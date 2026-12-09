// Unified Native Cockpit payload facade.
//
// This module is a thin facade: the implementation lives in `./bridge/*`, while
// the cockpit payload symbols stay available from this exact path.

export type {
  BuildCockpitStateOptions,
  CockpitAttention,
  CockpitAttentionCode,
  CockpitAttentionResolvedBy,
  CockpitBrain,
  CockpitBrainHealthSummary,
  CockpitBrainState,
  CockpitContext,
  CockpitDiffScope,
  CockpitFailureCode,
  CockpitFailureDiagnostics,
  CockpitHotspot,
  CockpitNodeKind,
  CockpitPriorityState,
  CockpitPulse,
  CockpitRecentSession,
  CockpitSession,
  CockpitSessionComparison,
  CockpitSessionMainComparison,
  CockpitSessionScorecard,
  CockpitSessionScorecardExecutor,
  CockpitSessionSource,
  CockpitSessionSubagentComparison,
  CockpitState,
  CockpitTopology,
  CockpitTopologyAttempt,
  CockpitTopologyEdge,
  CockpitTopologyNode,
  CockpitUsageSummary,
} from "./bridge/types";
export type { AutoFollowTarget } from "./bridge/session_view";
export type { BrainStateInput } from "./bridge/state_builder";
export { lifecycleFor } from "./bridge/jobs_view";
export { attentionForJobs, neutralAttention } from "./bridge/attention";
export {
  buildCockpitState,
  computeBrainState,
} from "./bridge/state_builder";
export { resolveAutoFollowTarget } from "./bridge/session_view";
