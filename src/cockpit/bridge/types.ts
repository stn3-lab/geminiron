// Cockpit state / option contracts shared by every bridge module.
import type {
  EnvironmentCapabilities,
  ExecutorCapability,
} from "../../jobs/capabilities";
import type { BrainActivitySource } from "../brain_state";
import type { SessionTokenUsage } from "../context_monitor";

export type Dict = Record<string, any>;
export type CockpitPriorityState = "tripped" | "warn" | "running" | "done" | "idle";
export type CockpitNodeKind = "brain" | "worker" | "reviewer";
export type CockpitBrainState = "idle" | "working" | "warning" | "error";

export interface CockpitBrainHealthSummary {
  /** Main-brain prompt occupancy percentage (never a subagent signal). */
  context_used_pct: number;
  context_warn_pct: number;
  context_critical_pct: number;
  /** Cache TTL is a separate badge; it must not drive `brain.state`. */
  cache_ttl_alert: boolean;
  cache_ttl_warning_enabled: boolean;
  active_subagents: number;
  attention_open_count: number;
  pending_completions_count: number;
}

export interface CockpitBrain {
  state: CockpitBrainState;
  brain_active: boolean;
  /** Main-brain idle while delegated jobs are running (never "working"). */
  subagent_active: boolean;
  active_subagents: number;
  source: BrainActivitySource | "subagents";
  reason: string | null;
  /** Independent cache-TTL hint; deliberately separate from `state`. */
  cache_ttl_alert: boolean;
  health_summary: CockpitBrainHealthSummary;
}

export interface CockpitHotspot {
  job_id: string;
  title: string;
  severity: "critical" | "warning";
  message: string;
}

export interface CockpitPulse {
  tone: CockpitPriorityState;
  label: string;
  active_count: number;
  completed_count: number;
  total_count: number;
  hotspot: CockpitHotspot | null;
}

export type CockpitFailureCode =
  | "timed_out"
  | "idle_timeout"
  | "loop_guard"
  | "failed"
  | "cancelled"
  | null;

/** Structured, frontend-translatable terminal-failure diagnostics. */
export interface CockpitFailureDiagnostics {
  failure_code: CockpitFailureCode;
  failure_duration_sec: number | null;
  failure_touched_files: boolean;
  failure_detail: string | null;
}

/**
 * Objective diff evidence for a job: how much changed and whether any path fell
 * outside the caller's `allowed_paths`. Purely informational — it never gates a
 * job or forces a verification state.
 */
export interface CockpitDiffScope {
  files_changed: number;
  insertions: number;
  deletions: number;
  outside_allowed_paths: string[];
}

export interface CockpitTopologyAttempt {
  job_id: string;
  attempt_index: number;
  status: string;
  executor: string;
  model_provider: string;
  model: string;
  orb_state: string;
  activity: string;
  /** Objective diff facts; never a pass/fail verdict. */
  diff_scope: CockpitDiffScope;
  diff_stat: string;
  summary_excerpt: string;
  elapsed_sec: number;
  created_at: number | null;
  finished_at: number | null;
  changed_files: string[];
  changed_file_stats: Array<{ path: string; additions: number; deletions: number }>;
  failure_code: CockpitFailureCode;
  failure_duration_sec: number | null;
  failure_touched_files: boolean;
  failure_detail: string | null;
}

export type CockpitAttentionCode = "failed" | "changes_requested" | null;
export type CockpitAttentionResolvedBy =
  | "retry"
  | "downstream"
  | "superseded"
  | "dismissed"
  | "batch_progressed"
  | "brain"
  | null;

export interface CockpitAttention {
  active: boolean;
  code: CockpitAttentionCode;
  source_job_id: string | null;
  resolved: boolean;
  resolved_by: CockpitAttentionResolvedBy;
  resolved_by_job_id: string | null;
  resolved_at: number | null;
}

export interface CockpitTopologyNode {
  id: string;
  kind: CockpitNodeKind;
  title: string;
  /** Latest round's job id; `id` is the folded chain root. */
  job_id: string;
  parent_job_id: string | null;
  root_job_id: string;
  attempt_index: number;
  attempt_count: number;
  attempts: CockpitTopologyAttempt[];
  /** Folded root ids / job ids this node waits on (Star Map dependencies). */
  depends_on: string[];
  created_at: number | null;
  started_at: number | null;
  ended_at: number | null;
  batch_id: string | null;
  executor: string;
  model_provider: string;
  model: string;
  status: string;
  orb_state: string;
  activity: string;
  /** Objective diff facts; never a pass/fail verdict. */
  diff_scope: CockpitDiffScope;
  review: Dict | null;
  changed_files: string[];
  changed_file_stats: Array<{ path: string; additions: number; deletions: number }>;
  diff_stat: string;
  summary_excerpt: string;
  elapsed_sec: number;
  failure_code: CockpitFailureCode;
  failure_duration_sec: number | null;
  failure_touched_files: boolean;
  failure_detail: string | null;
  effective_cwd: string | null;
  project_root: string | null;
  attention: CockpitAttention;
}

export interface CockpitTopologyEdge {
  from: string;
  to: string;
  state: string;
}

export interface CockpitTopology {
  batch_id: string | null;
  nodes: CockpitTopologyNode[];
  edges: CockpitTopologyEdge[];
}

export interface CockpitUsageSummary {
  total_tokens: number;
  input_tokens: number;
  output_tokens: number;
  cache_hit_rate: number;
  cold_start_count: number;
  local_tokens: number;
  local_cost_usd: number;
  total_jobs: number;
}

export interface CockpitContext {
  conversation_id: string | null;
  total_tokens: number;
  window_limit: number;
  used_pct: number;
  warn_tokens: number;
  cache_hit_rate: number;
  is_latest_cold_start: boolean;
  idle_sec: number;
  ttl_risk: boolean;
  ttl_remaining_sec: number;
  ttl_warning_enabled: boolean;
  ttl_window_sec: number;
  warn_pct: number;
  critical_pct: number;
  active_project_root: string | null;
  session_usage: SessionTokenUsage;
  main_session_usage: SessionTokenUsage;
  buckets: Dict[];
  recent_turns: Dict[];
  turns: Dict[];
  turn_summary: Dict;
  deferred: Dict[];
  details: Dict;
  conversations: Dict[];
  alerts: Dict[];
  usage_5h: CockpitUsageSummary;
  usage_since_reset: CockpitUsageSummary;
  usage_windows: Record<string, CockpitUsageSummary>;
  usage_window: string;
  usage_window_label: string;
  usage_window_start_iso: string;
  brain_tokens: number;
  brain_turns: number;
  local_tokens: number;
  local_turns: number;
  local_cost_usd: number;
  offload_pct: number;
  saved_tokens_estimate: number;
  settings: Dict;
}

export type CockpitSessionSource =
  | "explicit"
  | "host"
  | "hook_active"
  | "monitor"
  | "bound"
  | "unbound"
  | "none";

export interface CockpitRecentSession {
  conversation_id: string;
  title: string | null;
  updated_at: number;
  job_count: number;
  active: boolean;
  /** Project that owns this conversation, so the switcher can tag it. */
  project_root: string | null;
  project_name: string | null;
}

export interface CockpitSession {
  conversation_id: string | null;
  title: string | null;
  scoped: boolean;
  source: CockpitSessionSource;
  pinned: boolean;
  /**
   * True while a manually opened (`+` menu) panel has no owning conversation
   * yet. The panel must then paint a "waiting to bind" card instead of another
   * session's scorecard/Star Map/Git Graph.
   */
  unbound: boolean;
  /** Epoch seconds when the manual open happened (drives `unbound_since`). */
  opened_at: number | null;
  recent_sessions: CockpitRecentSession[];
}

export interface CockpitSessionScorecardExecutor {
  tasks: number;
  tokens: number;
  token_share: number;
}

export interface CockpitSessionMainComparison {
  uncached_input_tokens: number;
  cached_tokens: number;
  output_tokens: number;
  input_total_tokens: number;
  total_tokens: number;
  cache_hit_rate: number | null;
  calls: number;
  has_data: boolean;
}

export interface CockpitSessionSubagentComparison {
  uncached_input_tokens: number;
  cached_tokens: number;
  output_tokens: number;
  total_tokens: number;
  cache_hit_rate: number | null;
  job_count: number;
  tool_calls: number;
  has_data: boolean;
}

export interface CockpitSessionComparison {
  main: CockpitSessionMainComparison;
  subagents: CockpitSessionSubagentComparison;
}

export interface CockpitSessionScorecard {
  tasks_total: number;
  tasks_completed: number;
  tasks_running: number;
  tasks_failed: number;
  subagent_tokens_total: number;
  subagent_cached_tokens: number;
  subagent_cache_hit_rate: number;
  subagent_tool_calls: number;
  subagent_wall_ms: number;
  by_executor: {
    dsh: CockpitSessionScorecardExecutor;
    claude: CockpitSessionScorecardExecutor;
    codex: CockpitSessionScorecardExecutor;
  };
  brain_context_tokens: number;
  brain_context_limit: number;
  brain_used_pct: number;
  offload_ratio: number;
  offload_ratio_basis: string;
  estimated_brain_tokens_saved: number;
  estimated_brain_tokens_saved_basis: string;
  pending_completions_count: number;
  /** Equal-scale main-session vs subagent token/cache comparison. */
  comparison: CockpitSessionComparison;
  /** Real inputs used for the estimates, so the numbers stay traceable. */
  inputs: {
    brain_tokens_in_window: number;
    subagent_net_new_input_tokens: number;
    measured_at: number;
  };
}

export interface CockpitState {
  generated_at: number;
  project_root: string | null;
  project_name: string | null;
  capabilities: EnvironmentCapabilities;
  executors: ExecutorCapability[];
  settings: Dict;
  default_executor: string;
  delegation_granularity: string;
  lifecycle: CockpitPriorityState;
  attention_open_count: number;
  priority_state: CockpitPriorityState;
  brain: CockpitBrain;
  pulse: CockpitPulse;
  topology: CockpitTopology;
  context: CockpitContext;
  dashboard: Dict;
  session: CockpitSession;
  pending_completions: Array<Record<string, any>>;
  pending_completions_count: number;
  session_scorecard: CockpitSessionScorecard;
}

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

