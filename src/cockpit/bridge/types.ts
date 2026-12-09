// Cockpit state / option contracts shared by every bridge module.
//
// Every wire shape lives in `shared/contracts/cockpit.ts` so the backend and
// the cockpit panel cannot drift. This file is intentionally re-export-only
// apart from the backend call options, which are not part of the wire payload.

export type {
  Brain,
  BrainActivitySource,
  BrainHealthSummary,
  CockpitAttention,
  CockpitAttentionCode,
  CockpitAttentionResolvedBy,
  CockpitAttentionWire,
  CockpitBrain,
  CockpitBrainHealthSummary,
  CockpitBrainState,
  CockpitBuildInfoWire,
  CockpitCapabilitiesWire,
  CockpitChangedFileStat,
  CockpitContext,
  CockpitContextWire,
  CockpitDashboardWire,
  CockpitDiffScope,
  CockpitExecutorWire,
  CockpitFailureCode,
  CockpitFailureDiagnostics,
  CockpitHotspot,
  CockpitHotspotWire,
  CockpitJobWire,
  CockpitLifecycle,
  CockpitNodeKind,
  CockpitPriorityState,
  CockpitPulse,
  CockpitPulseWire,
  CockpitRecentSession,
  CockpitRecentSessionWire,
  CockpitSession,
  CockpitSessionComparison,
  CockpitSessionComparisonWire,
  CockpitSessionMainComparison,
  CockpitSessionMainComparisonWire,
  CockpitSessionScorecard,
  CockpitSessionScorecardExecutor,
  CockpitSessionScorecardExecutorWire,
  CockpitSessionScorecardInputsWire,
  CockpitSessionScorecardWire,
  CockpitSessionSource,
  CockpitSessionSubagentComparison,
  CockpitSessionSubagentComparisonWire,
  CockpitSessionWire,
  CockpitSettingsWire,
  CockpitState,
  CockpitStateWire,
  CockpitTopology,
  CockpitTopologyAttempt,
  CockpitTopologyAttemptWire,
  CockpitTopologyEdge,
  CockpitTopologyEdgeWire,
  CockpitTopologyNode,
  CockpitTopologyNodeWire,
  CockpitTopologyWire,
  CockpitUsageSummary,
  CockpitUsageSummaryWire,
  Dict,
  FailureCode,
  FailureDiagnostics,
} from "../../../shared/contracts/cockpit";

export interface BuildCockpitStateOptions {
  projectRoot?: string | null;
  project_root?: string | null;
  batchId?: string | null;
  batch_id?: string | null;
  window?: string | null;
  conversationId?: string | null;
  conversation_id?: string | null;
  /** Conversation id supplied by the host transport (`params._meta`). */
  hostConversationId?: string | null;
  host_conversation_id?: string | null;
  /** Side panel defaults to the current session; pass `project` to opt out. */
  scope?: "session" | "project" | null;
  limit?: number;
  selectedJobId?: string | null;
  selected_job_id?: string | null;
  /**
   * Cross-project auto-follow. When true and no explicit/host conversation is
   * pinned, resolve the globally freshest live conversation (panel tracker vs.
   * context monitor) and scope the whole cockpit to its own project.
   */
  autoFollow?: boolean;
  auto_follow?: boolean;
  /**
   * Epoch seconds when a manually opened (`+` menu) side panel started waiting
   * for an owner. While the live panel tracker has no newer activity the
   * cockpit stays `unbound` instead of leaking an older conversation.
   */
  unboundSince?: number | null;
  unbound_since?: number | null;
  /** Epoch seconds echoed back as `session.opened_at` while unbound. */
  unboundOpenedAt?: number | null;
  unbound_opened_at?: number | null;
}
