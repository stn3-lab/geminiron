// Unified Native Cockpit payloads and an opt-in loopback HTTP bridge.
//
// The HTTP bridge is deliberately OFF unless explicitly enabled through
// `GEMINIRON_COCKPIT_API=1` or `config.json -> cockpit_api.enabled=true`.
// When enabled it binds exclusively to 127.0.0.1, requires a per-process bearer
// token, and never scans or probes Antigravity host processes/ports.
//
// This module is a thin facade: the implementation lives in `./bridge/*`, while
// every previously exported symbol stays available from this exact path.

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
export type {
  CockpitApiConfig,
  CockpitApiRuntimeInfo,
  CockpitBridgeOptions,
} from "./bridge/http_bridge";
export { lifecycleFor } from "./bridge/jobs_view";
export { attentionForJobs, neutralAttention } from "./bridge/attention";
export {
  buildCockpitState,
  computeBrainState,
} from "./bridge/state_builder";
export { resolveAutoFollowTarget } from "./bridge/session_view";
export {
  CockpitHttpBridge,
  resolveCockpitApiConfig,
} from "./bridge/http_bridge";
