// Unified Native Cockpit payloads and an opt-in loopback HTTP bridge.
//
// The HTTP bridge is deliberately OFF unless explicitly enabled through
// `GEMINIRON_COCKPIT_API=1` or `config.json -> cockpit_api.enabled=true`.
// When enabled it binds exclusively to 127.0.0.1, requires a per-process bearer
// token, and never scans or probes Antigravity host processes/ports.

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as http from "node:http";
import * as path from "node:path";

import {
  executorStatusesFromCapabilities,
  probeEnvironmentCapabilities,
  probeEnvironmentCapabilitiesAsync,
  type EnvironmentCapabilities,
  type ExecutorCapability,
} from "../jobs/capabilities";
import { ContextMonitor, type SessionTokenUsage } from "./context_monitor";
import {
  dismissAttention,
  findAttentionDismissal,
  readAttentionDismissed,
} from "../wake/attention";
import { readUnifiedSettings, resetUnifiedSettings } from "../shared/settings";
import { syncAllSidebarTitles } from "./sidebar_title";
import {
  detectBrainActivitySync,
  type BrainActivitySource,
  type BrainActivityResult,
} from "./brain_state";
import { PACKAGE_ID, PLUGIN_ROOT, SERVER_VERSION } from "../shared/constants";
import type { JobManager } from "../jobs/jobs";
import {
  listPendingCompletions,
  pendingCompletionSummary,
  pruneStalePendingCompletions,
  type PendingCompletion,
} from "../wake/pending_completions";
import { roundHalfEven, safeRealpath } from "../shared/utils";
import { normalizeConversationId } from "../shared/conversation_id";
import {
  readPanelActiveSessions,
  selectPanelActiveSession,
  panelActivitySince,
  userPromptPanelSessions,
  UNBOUND_CONVERSATION_SENTINEL,
} from "../shared/panel_session";

type Dict = Record<string, any>;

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

function diffScopeFor(job: Dict): CockpitDiffScope {
  const verification = isDict(job.verification) ? job.verification : {};
  const scope = isDict(job.diff_scope)
    ? job.diff_scope
    : isDict(verification.diff_scope)
      ? verification.diff_scope
      : {};
  return {
    files_changed: asInt(scope.files_changed),
    insertions: asInt(scope.insertions),
    deletions: asInt(scope.deletions),
    outside_allowed_paths: (Array.isArray(scope.outside_allowed_paths)
      ? scope.outside_allowed_paths
      : []
    )
      .map(String)
      .filter(Boolean),
  };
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

const HEAVY_CONTEXT_TOKENS = 100_000;
const MAX_ACTION_BODY_BYTES = 64 * 1024;
const WIDGET_RELATIVE_PATH = ["dist", "ui", "cockpit-widget.js"];
const MIN_TOKEN_LENGTH = 32;

function isDict(value: unknown): value is Dict {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return fallback;
}

function asInt(value: unknown, fallback = 0): number {
  const number = asNumber(value, fallback);
  return Number.isFinite(number) ? Math.trunc(number) : fallback;
}

function asString(value: unknown, fallback = ""): string {
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return fallback;
}

function statusText(value: unknown): string {
  return asString(value).trim().toLowerCase().replace(/-/g, "_");
}

function percent(part: number, total: number): number {
  if (!(total > 0)) {
    return 0;
  }
  return roundHalfEven((part / total) * 100, 1);
}

function compactUsage(payload: Dict): CockpitUsageSummary {
  const gemini = isDict(payload.usage?.gemini) ? payload.usage.gemini : {};
  const executors = isDict(payload.usage?.executors) ? payload.usage.executors : {};
  return {
    total_tokens: asInt(gemini.total_tokens),
    input_tokens: asInt(gemini.total_prompt_tokens),
    output_tokens: asInt(gemini.output_tokens),
    cache_hit_rate: asNumber(gemini.cache_hit_rate),
    cold_start_count: asInt(gemini.cold_start_count),
    local_tokens: asInt(executors.offloaded_total_tokens),
    local_cost_usd: asNumber(executors.cost_usd),
    total_jobs: asInt(executors.total_jobs),
  };
}

function jobWarning(
  job: Dict,
  suppressed: boolean = false,
): { severity: "critical" | "warning"; message: string } | null {
  if (suppressed) {
    // A retried/downstream-fixed/dismissed chain is history, not a live alert.
    // This check must precede loop-health so a resolved `loop_guard` trip no
    // longer pins the lifecycle/hotspot to "tripped".
    return null;
  }
  const loopHealth = statusText(job.loop_health);
  if (loopHealth === "tripped" || job.timeout_reason === "loop_guard") {
    return {
      severity: "critical",
      message: asString(job.loop_warning_reason) || "循环保护已触发，任务已停止。",
    };
  }
  const idleState = statusText(job.idle_state);
  const status = statusText(job.status);
  const reviewStatus = reviewStatusFor(job);
  if (loopHealth === "warning") {
    return {
      severity: "warning",
      message: asString(job.loop_warning_reason) || "检测到重复动作或错误增多，建议关注。",
    };
  }
  if (idleState === "stalled") {
    return { severity: "warning", message: "任务长时间无新输出，可能已卡住。" };
  }
  if (idleState === "warn") {
    return { severity: "warning", message: "任务输出变慢，建议留意。" };
  }
  if (["failed", "timed_out", "timeout", "interrupted"].includes(status)) {
    return { severity: "warning", message: "任务未正常完成，需要检查日志。" };
  }
  if (reviewStatus === "changes_requested" || reviewStatus === "rejected") {
    return { severity: "warning", message: "评审要求修改，需要处理反馈。" };
  }
  return null;
}

/**
 * Session lifecycle, ignoring failures that were already resolved by a retry,
 * a downstream fix job, or an explicit dismissal.
 */
export function lifecycleFor(
  jobsOrState: Dict[] | Dict,
  attention?: ReadonlyMap<string, CockpitAttention> | Record<string, CockpitAttention> | null,
  activeCount?: number,
): CockpitPriorityState {
  let jobs: Dict[];
  let attentionMap: ReadonlyMap<string, CockpitAttention> | null = null;
  if (attention instanceof Map) {
    attentionMap = attention;
  } else if (attention && typeof attention === "object") {
    attentionMap = new Map(
      Object.entries(attention as Record<string, CockpitAttention>),
    );
  }
  if (Array.isArray(jobsOrState)) {
    jobs = jobsOrState;
  } else {
    const state = jobsOrState;
    jobs = Array.isArray(state.dashboard?.jobs)
      ? state.dashboard.jobs
      : Array.isArray(state.jobs)
        ? state.jobs
        : [];
    if (attentionMap === null && Array.isArray(state.topology?.nodes)) {
      const derived = new Map<string, CockpitAttention>();
      for (const node of state.topology.nodes) {
        const id = asString(node?.id);
        if (id && isDict(node.attention)) {
          derived.set(id, node.attention as CockpitAttention);
        }
      }
      attentionMap = derived;
    }
  }
  const running =
    activeCount ??
    jobs.filter((job) => statusText(job.status) === "running").length;
  if (
    jobs.some(
      (job) =>
        (statusText(job.loop_health) === "tripped" ||
          job.timeout_reason === "loop_guard") &&
        !attentionResolvedForJob(job, attentionMap),
    )
  ) {
    return "tripped";
  }
  if (
    jobs.some(
      (job) =>
        jobWarning(job, attentionResolvedForJob(job, attentionMap)) !== null,
    )
  ) {
    return "warn";
  }
  if (running > 0) {
    return "running";
  }
  if (jobs.some((job) => statusText(job.status) === "completed")) {
    return "done";
  }
  return "idle";
}

function priorityFor(
  jobs: Dict[],
  activeCount: number,
  attention?: ReadonlyMap<string, CockpitAttention> | null,
): CockpitPriorityState {
  return lifecycleFor(jobs, attention, activeCount);
}

function hotspotFor(
  jobs: Dict[],
  attention?: ReadonlyMap<string, CockpitAttention> | null,
): CockpitHotspot | null {
  let best: { job: Dict; severity: "critical" | "warning"; message: string; score: number } | null =
    null;
  for (const job of jobs) {
    const warning = jobWarning(job, attentionResolvedForJob(job, attention));
    if (warning === null) {
      continue;
    }
    const score = warning.severity === "critical" ? 2 : 1;
    if (best === null || score > best.score) {
      best = { job, ...warning, score };
    }
  }
  if (best === null) {
    return null;
  }
  return {
    job_id: asString(best.job.job_id),
    title: asString(best.job.task_title) || asString(best.job.job_id),
    severity: best.severity,
    message: best.message,
  };
}

function pulseFor(
  jobs: Dict[],
  priority: CockpitPriorityState,
  attention?: ReadonlyMap<string, CockpitAttention> | null,
): CockpitPulse {
  const activeCount = jobs.filter((job) => statusText(job.status) === "running").length;
  const completedCount = jobs.filter((job) => statusText(job.status) === "completed").length;
  const hotspot = hotspotFor(jobs, attention);
  let label: string;
  if (priority === "tripped") {
    label = hotspot ? `已熔断 · ${hotspot.title}` : "异常熔断";
  } else if (priority === "warn") {
    label = hotspot ? `需关注 · ${hotspot.title}` : "有任务需要关注";
  } else if (priority === "running") {
    label = `${activeCount} 并行中`;
  } else if (priority === "done") {
    label = `本轮 ${completedCount} 项已完成`;
  } else {
    label = "GeminIron 就绪";
  }
  return {
    tone: priority,
    label,
    active_count: activeCount,
    completed_count: completedCount,
    total_count: jobs.length,
    hotspot,
  };
}

function changedFileStats(job: Dict): Array<{ path: string; additions: number; deletions: number }> {
  return Array.isArray(job.changed_file_stats)
    ? job.changed_file_stats
        .map((stat) => {
          const item = isDict(stat) ? stat : {};
          return {
            path: asString(item.path),
            additions: asInt(item.additions),
            deletions: asInt(item.deletions),
          };
        })
        .filter((stat) => stat.path)
    : [];
}

/**
 * Normalize a verification review payload. `cross_reviewed` must always be a
 * real boolean: only different implementer/reviewer engines count as a cross
 * review, so same-engine self-review is never labelled as one by the UI.
 */
function reviewInfo(job: Dict): Dict | null {
  const verification = isDict(job.verification) ? job.verification : {};
  if (!isDict(verification.review)) {
    return null;
  }
  const review = { ...verification.review };
  review.cross_reviewed = review.cross_reviewed === true;
  return review;
}

function nullableTimestamp(value: unknown): number | null {
  const number = asNumber(value, Number.NaN);
  return Number.isFinite(number) ? number : null;
}

const FAILURE_CODES = new Set<CockpitFailureCode>([
  "timed_out",
  "idle_timeout",
  "loop_guard",
  "failed",
  "cancelled",
]);
const FAILURE_DETAIL_MAX = 240;

/** Keep only the first meaningful, non-stack line of an error string. */
function conciseFailureDetail(value: unknown): string | null {
  const raw = asString(value);
  if (!raw.trim()) {
    return null;
  }
  for (const line of raw.replace(/\r/g, "").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (/^(at\s|traceback\b|file\s+"|caused by:)/i.test(trimmed)) continue;
    const flattened = trimmed.replace(/\s+/g, " ");
    return flattened.length > FAILURE_DETAIL_MAX
      ? `${flattened.slice(0, FAILURE_DETAIL_MAX - 1)}…`
      : flattened;
  }
  return null;
}

function normalizeFailureCode(value: unknown): CockpitFailureCode {
  const text = statusText(value);
  return FAILURE_CODES.has(text as CockpitFailureCode)
    ? (text as CockpitFailureCode)
    : null;
}

function derivedFailureCode(job: Dict): CockpitFailureCode {
  const status = statusText(job.status);
  const timeoutReason = statusText(job.timeout_reason);
  const loopHealth = statusText(job.loop_health);
  if (
    status === "loop_guard" ||
    loopHealth === "tripped" ||
    timeoutReason === "loop_guard"
  ) {
    return "loop_guard";
  }
  if (status === "idle_timeout" || timeoutReason === "idle_timeout") {
    return "idle_timeout";
  }
  if (status === "timed_out" || status === "timeout") {
    return timeoutReason === "idle" ? "idle_timeout" : "timed_out";
  }
  if (status === "cancelled" || status === "canceled") {
    return "cancelled";
  }
  if (["failed", "interrupted", "error"].includes(status)) {
    return "failed";
  }
  return null;
}

/**
 * Structured terminal-failure metadata for a cockpit node / task item.
 *
 * The frontend uses `failure_code` + `failure_duration_sec` +
 * `failure_touched_files` to render a bilingual human sentence, and
 * `failure_detail` only for a short expandable reason (never a raw stack dump).
 */
function failureDiagnosticsFor(job: Dict): CockpitFailureDiagnostics {
  const code = derivedFailureCode(job) ?? normalizeFailureCode(job.failure_code);
  if (code === null) {
    return {
      failure_code: null,
      failure_duration_sec: null,
      failure_touched_files: false,
      failure_detail: null,
    };
  }
  const durationRaw = asNumber(job.failure_duration_sec, Number.NaN);
  const elapsedRaw = asNumber(job.elapsed_sec, Number.NaN);
  const duration = Number.isFinite(durationRaw)
    ? Math.max(0, durationRaw)
    : Number.isFinite(elapsedRaw)
      ? Math.max(0, elapsedRaw)
      : null;
  const verification = isDict(job.verification) ? job.verification : {};
  const diffScope = isDict(job.diff_scope)
    ? job.diff_scope
    : isDict(verification.diff_scope)
      ? verification.diff_scope
      : {};
  const touched =
    typeof job.failure_touched_files === "boolean"
      ? job.failure_touched_files
      : asInt(job.changed_files_count) > 0 ||
        asInt(job.files_changed) > 0 ||
        asInt(diffScope.files_changed) > 0 ||
        (Array.isArray(job.changed_files) && job.changed_files.length > 0) ||
        (Array.isArray(diffScope.changed_files) && diffScope.changed_files.length > 0);
  const detail =
    conciseFailureDetail(job.failure_detail) ??
    conciseFailureDetail(job.failure_reason) ??
    conciseFailureDetail(job.loop_warning_reason) ??
    conciseFailureDetail(job.stderr_tail) ??
    conciseFailureDetail(job.error) ??
    null;
  return {
    failure_code: code,
    failure_duration_sec: duration === null ? null : roundHalfEven(duration, 1),
    failure_touched_files: touched,
    failure_detail: detail,
  };
}

function attemptFromJob(job: Dict, fallbackIndex: number): CockpitTopologyAttempt {
  const attemptIndex = asNumber(job.attempt_index, Number.NaN);
  return {
    job_id: asString(job.job_id),
    attempt_index: Number.isFinite(attemptIndex) ? Math.max(0, Math.trunc(attemptIndex)) : fallbackIndex,
    status: statusText(job.status) || "unknown",
    executor: asString(job.executor, "unknown"),
    model_provider: asString(job.model_provider),
    model: asString(job.resolved_model),
    orb_state: asString(job.orb_state, "queued"),
    activity: asString(job.activity_label) || asString(job.stage),
    diff_scope: diffScopeFor(job),
    diff_stat: asString(job.diff_stat),
    summary_excerpt: asString(job.summary_preview),
    elapsed_sec: asNumber(job.elapsed_sec),
    created_at: (() => {
      const value = asNumber(job.created_at, Number.NaN);
      return Number.isFinite(value) ? value : null;
    })(),
    finished_at: (() => {
      const value = asNumber(job.finished_at, Number.NaN);
      return Number.isFinite(value) ? value : null;
    })(),
    changed_files: Array.isArray(job.changed_files) ? job.changed_files.map(String) : [],
    changed_file_stats: changedFileStats(job),
    ...failureDiagnosticsFor(job),
  };
}

function nodeFromJob(
  job: Dict,
  overrides: {
    id?: string;
    attemptIndex?: number;
    attemptCount?: number;
    attempts?: CockpitTopologyAttempt[];
  } = {},
): CockpitTopologyNode {
  const role = statusText(job.role);
  return {
    id: overrides.id || asString(job.job_id),
    kind: role === "reviewer" ? "reviewer" : "worker",
    title: asString(job.task_title) || asString(job.job_id),
    job_id: asString(job.job_id),
    parent_job_id: asString(job.parent_job_id) || null,
    root_job_id: asString(job.root_job_id) || asString(job.job_id),
    attempt_index: overrides.attemptIndex ?? Math.max(0, asInt(job.attempt_index)),
    attempt_count: Math.max(1, overrides.attemptCount ?? asInt(job.attempt_count, 1)),
    attempts: overrides.attempts ?? [attemptFromJob(job, 0)],
    depends_on: (Array.isArray(job.depends_on) ? job.depends_on : [])
      .map(String)
      .filter(Boolean),
    created_at: nullableTimestamp(job.created_at),
    started_at: nullableTimestamp(job.started_at),
    ended_at: nullableTimestamp(job.ended_at ?? job.finished_at),
    batch_id: asString(job.batch_id) || null,
    executor: asString(job.executor, "unknown"),
    model_provider: asString(job.model_provider),
    model: asString(job.resolved_model),
    status: statusText(job.status) || "unknown",
    orb_state: asString(job.orb_state, "queued"),
    activity: asString(job.activity_label) || asString(job.stage),
    diff_scope: diffScopeFor(job),
    review: reviewInfo(job),
    changed_files: Array.isArray(job.changed_files) ? job.changed_files.map(String) : [],
    changed_file_stats: changedFileStats(job),
    diff_stat: asString(job.diff_stat),
    summary_excerpt: asString(job.summary_preview),
    elapsed_sec: asNumber(job.elapsed_sec),
    ...failureDiagnosticsFor(job),
    effective_cwd: asString(job.effective_cwd) || asString(job.project_root) || null,
    project_root: asString(job.project_root) || null,
    attention: neutralAttention(),
  };
}

function brainNode(
  jobs: Dict[],
  priority: CockpitPriorityState,
  pulse: CockpitPulse,
  brain: CockpitBrain,
): CockpitTopologyNode {
  // The Brain Orb follows the Main Brain only. A failed/timed-out/loop-guarded
  // subagent is rendered on its worker node; it must not tint this node crimson.
  const orbState =
    brain.state === "error"
      ? "failed"
      : brain.state === "warning"
        ? "slow_warn"
        : brain.state === "working"
          ? "thinking"
          : "queued";
  const status =
    brain.state === "error"
      ? "failed"
      : brain.state === "warning"
        ? "warning"
        : brain.state === "working"
          ? "running"
          : "idle";
  const activity =
    brain.state === "working"
      ? brain.brain_active
        ? "思考中 · 0 Token"
        : pulse.label
      : pulse.label;
  return {
    id: "brain",
    kind: "brain",
    title: "AGY 大脑",
    job_id: "",
    parent_job_id: null,
    root_job_id: "brain",
    attempt_index: 0,
    attempt_count: 1,
    attempts: [],
    depends_on: [],
    created_at: null,
    started_at: null,
    ended_at: null,
    batch_id: null,
    executor: "agy",
    model_provider: "google",
    model: "gemini",
    status,
    orb_state: orbState,
    activity,
    diff_scope: { files_changed: 0, insertions: 0, deletions: 0, outside_allowed_paths: [] },
    review: null,
    changed_files: [],
    changed_file_stats: [],
    diff_stat: "",
    summary_excerpt: pulse.label,
    elapsed_sec: jobs.reduce((max, job) => Math.max(max, asNumber(job.elapsed_sec)), 0),
    effective_cwd: null,
    project_root: null,
    attention: neutralAttention(),
    ...failureDiagnosticsFor({}),
  };
}

function chainRootId(job: Dict, byId: ReadonlyMap<string, Dict>): string {
  const startId = asString(job.job_id);
  let current = job;
  const seen = new Set<string>([startId]);
  while (true) {
    const parentId = asString(current.parent_job_id);
    if (!parentId || seen.has(parentId)) break;
    const parent = byId.get(parentId);
    if (!parent) break;
    seen.add(parentId);
    current = parent;
  }
  const explicit = asString(current.root_job_id) || asString(job.root_job_id);
  return explicit && byId.has(explicit) ? explicit : asString(current.job_id);
}

export function neutralAttention(): CockpitAttention {
  return {
    active: false,
    code: null,
    source_job_id: null,
    resolved: false,
    resolved_by: null,
    resolved_by_job_id: null,
    resolved_at: null,
  };
}

const FAILED_ATTENTION_STATUSES = new Set([
  "failed",
  "timed_out",
  "timeout",
  "interrupted",
  "canceled",
  "cancelled",
]);
const NON_TERMINAL_ATTENTION_STATUSES = new Set([
  "running",
  "queued",
  "pending",
  "starting",
  "in_progress",
]);

function isTerminalJob(job: Dict): boolean {
  return !NON_TERMINAL_ATTENTION_STATUSES.has(statusText(job.status));
}

function reviewStatusFor(job: Dict): string {
  const verification = isDict(job.verification) ? job.verification : {};
  const review = isDict(verification.review)
    ? verification.review
    : isDict(job.review)
      ? job.review
      : {};
  return statusText(review.status);
}

/**
 * Attention code for a job that failed or whose review requested changes.
 *
 * There is deliberately no `gate_failed` code: verification is evidence, not a
 * mandatory pass/fail gate, so a job is never escalated purely because a
 * heuristic check flipped.
 */
function failureCodeFor(job: Dict): CockpitAttentionCode {
  if (FAILED_ATTENTION_STATUSES.has(statusText(job.status))) {
    return "failed";
  }
  const review = reviewStatusFor(job);
  if (review === "changes_requested" || review === "rejected") {
    return "changes_requested";
  }
  return null;
}

/** A completed attempt whose exit code and review did not block. */
function isCleanTerminal(job: Dict): boolean {
  if (statusText(job.status) !== "completed") {
    return false;
  }
  const exitCode = asNumber(job.exit_code, Number.NaN);
  if (Number.isFinite(exitCode) && exitCode !== 0) {
    return false;
  }
  const review = reviewStatusFor(job);
  if (review === "changes_requested" || review === "rejected") {
    return false;
  }
  return true;
}

function attentionTimestamp(job: Dict, fallback: number): number {
  const finished = asNumber(job.finished_at, Number.NaN);
  if (Number.isFinite(finished)) {
    return finished;
  }
  const created = asNumber(job.created_at, Number.NaN);
  return Number.isFinite(created) ? created : fallback;
}

/** Earliest start/create timestamp for one job, or null when unavailable. */
function batchFirstTimestamp(job: Dict): number | null {
  const values = [job.created_at, job.started_at]
    .map((value) => asNumber(value, Number.NaN))
    .filter((value) => Number.isFinite(value));
  return values.length > 0 ? Math.min(...values) : null;
}

/** Latest end/update timestamp for one job, or null when unavailable. */
function batchLatestTimestamp(job: Dict): number | null {
  const endValues = [job.finished_at, job.updated_at, job.ended_at]
    .map((value) => asNumber(value, Number.NaN))
    .filter((value) => Number.isFinite(value));
  if (endValues.length > 0) {
    return Math.max(...endValues);
  }
  return batchFirstTimestamp(job);
}

function attentionRoot(job: Dict, byId: ReadonlyMap<string, Dict>): string {
  const id = asString(job.job_id);
  return id ? chainRootId(job, byId) : "";
}

function dependsOnAny(job: Dict, ids: ReadonlySet<string>): boolean {
  const deps = Array.isArray(job.depends_on) ? job.depends_on : [];
  return deps.some((value) => ids.has(asString(value)));
}

function resolvedByRetryAttention(
  earlier: Dict,
  latest: Dict,
  code: CockpitAttentionCode,
  fallbackAt: number,
): CockpitAttention {
  return {
    active: false,
    code,
    source_job_id: asString(earlier.job_id) || null,
    resolved: true,
    resolved_by: "retry",
    resolved_by_job_id: asString(latest.job_id) || null,
    resolved_at: attentionTimestamp(latest, fallbackAt),
  };
}

/**
 * True when a job was pure read-only exploration that touched nothing.
 *
 * Only an `explorer` failure may be auto-resolved by later same-batch progress.
 * A `reviewer` is read-only too, but its verdict is the batch's safety gate:
 * silently clearing a failed review because a later implementer wrote files is
 * exactly the failure mode this rule must not create. Readers/other read-only
 * roles are likewise excluded. An explorer that produced a diff is no longer
 * throwaway recon either.
 */
function isReadOnlyExploration(job: Dict): boolean {
  if (statusText(job.role) !== "explorer") return false;
  if (statusText(job.mode) !== "read_only") return false;
  if (asInt(job.changed_files_count) > 0) return false;
  if (asInt(job.files_changed) > 0) return false;
  if (Array.isArray(job.changed_files) && job.changed_files.length > 0) return false;
  const diffScope = isDict(job.diff_scope) ? job.diff_scope : {};
  if (asInt(diffScope.files_changed) > 0) return false;
  if (Array.isArray(diffScope.changed_files) && diffScope.changed_files.length > 0) {
    return false;
  }
  return true;
}

/** A completed write/implementation job that proves its batch moved forward. */
function isCompletedImplementation(job: Dict): boolean {
  if (statusText(job.status) !== "completed") return false;
  const role = statusText(job.role);
  const phase = statusText(job.phase);
  const mode = statusText(job.mode);
  return role === "implementer" || phase === "execute" || mode === "workspace_write";
}

/** Later-of(created_at, finished_at) for a job, used to order batch progress. */
function batchProgressTimestamp(job: Dict): number {
  const values = [job.created_at, job.finished_at, job.updated_at]
    .map((value) => asNumber(value, Number.NaN))
    .filter((value) => Number.isFinite(value));
  return values.length > 0 ? Math.max(...values) : 0;
}

/**
 * Classify attention for every folded chain.
 *
 * A chain only becomes active while its latest attempt is genuinely blocked.
 * Historical failures are marked resolved when a later retry succeeded, when a
 * later clean job transitively depends on the failing attempt (Brain-dispatched
 * fix), when a newer batch superseded an older one, or when the user explicitly
 * dismissed the node.
 */
export function attentionForJobs(
  jobsInput: Dict[],
  options: {
    stateDir?: string | null;
    conversationId?: string | null;
    now?: number;
  } = {},
): Map<string, CockpitAttention> {
  const jobs = [...jobsInput].sort(
    (left, right) => asNumber(left.created_at) - asNumber(right.created_at),
  );
  const now = asNumber(options.now, Date.now() / 1000);
  const byId = new Map<string, Dict>();
  for (const job of jobs) {
    const id = asString(job.job_id);
    if (id) {
      byId.set(id, job);
    }
  }

  const chains = new Map<string, Dict[]>();
  const originalToNode = new Map<string, string>();
  for (const job of jobs) {
    const id = asString(job.job_id);
    if (!id) continue;
    const root = attentionRoot(job, byId);
    const chain = chains.get(root) ?? [];
    chain.push(job);
    chains.set(root, chain);
    originalToNode.set(id, root);
  }

  const orderedChains = new Map<string, Dict[]>();
  const latestByRoot = new Map<string, Dict>();
  for (const [root, chain] of chains) {
    const ordered = [...chain].sort((left, right) => {
      const leftIndex = asNumber(left.attempt_index, -1);
      const rightIndex = asNumber(right.attempt_index, -1);
      if (leftIndex !== rightIndex) return leftIndex - rightIndex;
      return asNumber(left.created_at) - asNumber(right.created_at);
    });
    orderedChains.set(root, ordered);
    if (ordered.length > 0) {
      latestByRoot.set(root, ordered[ordered.length - 1] as Dict);
    }
  }

  // Directed dependency graph between *folded* nodes: an edge `dependency ->
  // dependent` means any round of the dependent chain listed the dependency in
  // `depends_on`. Using every round (not just the latest) keeps edges alive
  // when a retry is resumed without repeating the original dependency list.
  const descendants = new Map<string, Set<string>>();
  for (const [root, chain] of orderedChains) {
    for (const attempt of chain) {
      const deps = Array.isArray(attempt.depends_on) ? attempt.depends_on : [];
      for (const rawDep of deps) {
        const dep = originalToNode.get(asString(rawDep)) ?? asString(rawDep);
        if (!dep || dep === root || !latestByRoot.has(dep)) {
          continue;
        }
        const children = descendants.get(dep) ?? new Set<string>();
        children.add(root);
        descendants.set(dep, children);
      }
    }
  }

  let dismissedStore = null;
  try {
    dismissedStore = options.stateDir
      ? readAttentionDismissed(options.stateDir)
      : null;
  } catch {
    dismissedStore = null;
  }

  // `superseded` needs ordered, non-overlapping batches. A batch is eligible
  // when it has at least one cleanly completed or currently running job;
  // failures from any strictly earlier batch are history, not live work.
  // Unbatched ad-hoc jobs are deliberately absent: they can never supersede an
  // explicit batch, and they cannot supersede each other.
  const batchInfo = new Map<
    string,
    {
      key: string;
      first_at: number;
      latest_at: number;
      latest_job: Dict | null;
      eligible: boolean;
    }
  >();
  for (const job of jobs) {
    const key = asString(job.batch_id).trim();
    if (!key) continue;
    const firstAt = batchFirstTimestamp(job);
    const latestAt = batchLatestTimestamp(job);
    const current = batchInfo.get(key) ?? {
      key,
      first_at: Number.POSITIVE_INFINITY,
      latest_at: Number.NEGATIVE_INFINITY,
      latest_job: null,
      eligible: false,
    };
    if (firstAt !== null && firstAt < current.first_at) {
      current.first_at = firstAt;
    }
    if (latestAt !== null && latestAt >= current.latest_at) {
      current.latest_at = latestAt;
      current.latest_job = job;
    }
    if (statusText(job.status) === "running" || isCleanTerminal(job)) {
      current.eligible = true;
    }
    batchInfo.set(key, current);
  }

  const result = new Map<string, CockpitAttention>();
  for (const [root, ordered] of orderedChains) {
    const latest = ordered[ordered.length - 1];
    if (!isTerminalJob(latest)) {
      result.set(root, neutralAttention());
      continue;
    }
    const latestFailure = failureCodeFor(latest);
    // Main Brain owns explicit resolution. `manage_job(action: "resolve")`
    // persists `resolved_by_brain` on the terminal attempt; that verdict wins
    // over every deterministic rule below.
    const brainResolved = ordered.some((job) => job.resolved_by_brain === true);
    if (brainResolved && latestFailure !== null) {
      const resolver = [...ordered]
        .reverse()
        .find((job) => job.resolved_by_brain === true) as Dict;
      const resolvedAt = asNumber(resolver.resolved_at, Number.NaN);
      result.set(root, {
        active: false,
        code: latestFailure,
        source_job_id: asString(latest.job_id) || null,
        resolved: true,
        resolved_by: "brain",
        resolved_by_job_id: asString(resolver.job_id) || null,
        resolved_at: Number.isFinite(resolvedAt) ? resolvedAt : attentionTimestamp(latest, now),
      });
      continue;
    }
    const earlierFailure =
      latestFailure === null
        ? [...ordered.slice(0, -1)].reverse().find((job) => failureCodeFor(job) !== null) ?? null
        : null;
    if (latestFailure === null) {
      if (earlierFailure !== null && isCleanTerminal(latest)) {
        result.set(
          root,
          resolvedByRetryAttention(
            earlierFailure,
            latest,
            failureCodeFor(earlierFailure),
            now,
          ),
        );
      } else {
        result.set(root, neutralAttention());
      }
      continue;
    }

    const chainIds = new Set(ordered.map((job) => asString(job.job_id)).filter(Boolean));
    chainIds.add(root);
    const source = latest;
    const sourceAt = attentionTimestamp(source, now);

    // Same-batch progress: a read-only exploration failure is superseded by a
    // later completed implementation job *in the same batch*. The explorer was
    // a throwaway recon step; once the batch's real write work landed, its
    // failure is history. Failed write/implementer jobs are NEVER auto-resolved
    // this way — a broken write still needs the Brain or a human.
    if (isReadOnlyExploration(source)) {
      const batchKey = asString(source.batch_id).trim();
      if (batchKey) {
        const sourceAtBatch = attentionTimestamp(source, now);
        const progressedInto = jobs.find(
          (candidate) =>
            asString(candidate.batch_id).trim() === batchKey &&
            asString(candidate.job_id) !== asString(source.job_id) &&
            isCompletedImplementation(candidate) &&
            batchProgressTimestamp(candidate) > sourceAtBatch,
        );
        if (progressedInto) {
          result.set(root, {
            active: false,
            code: latestFailure,
            source_job_id: asString(source.job_id) || null,
            resolved: true,
            resolved_by: "batch_progressed",
            resolved_by_job_id: asString(progressedInto.job_id) || null,
            resolved_at: batchProgressTimestamp(progressedInto),
          });
          continue;
        }
      }
    }

    // Transitive downstream: a failure is resolved when *any* descendant (1+
    // hops via depends_on) later completed cleanly. BFS also handles the
    // A fails -> B fails -> C succeeds shape: both A and B point at C.
    let downstream: Dict | null = null;
    const visited = new Set<string>([root]);
    const queue = [...(descendants.get(root) ?? [])];
    while (queue.length > 0) {
      const nodeId = queue.shift() as string;
      if (visited.has(nodeId)) continue;
      visited.add(nodeId);
      const nodeLatest = latestByRoot.get(nodeId);
      if (nodeLatest) {
        if (
          isCleanTerminal(nodeLatest) &&
          attentionTimestamp(nodeLatest, now) + 1e-9 >= sourceAt &&
          (downstream === null ||
            asNumber(nodeLatest.created_at) < asNumber(downstream.created_at))
        ) {
          downstream = nodeLatest;
        }
        for (const child of descendants.get(nodeId) ?? []) {
          if (!visited.has(child)) queue.push(child);
        }
      }
    }
    if (downstream !== null) {
      result.set(root, {
        active: false,
        code: latestFailure,
        source_job_id: asString(source.job_id) || null,
        resolved: true,
        resolved_by: "downstream",
        resolved_by_job_id: asString(downstream.job_id) || null,
        resolved_at: attentionTimestamp(downstream, now),
      });
      continue;
    }

    // Cross-batch superseding: an unresolved failure in an older explicit
    // batch is no longer a live alert once a newer explicit batch has clean or
    // running work. Batches must progress sequentially: the later batch's
    // earliest start must be strictly after the earlier batch's latest
    // end/update. Overlapping concurrent batches never supersede each other.
    const sourceBatchKey = asString(source.batch_id).trim();
    const sourceBatch = sourceBatchKey ? batchInfo.get(sourceBatchKey) : null;
    if (sourceBatch) {
      let supersedingBatch: {
        key: string;
        first_at: number;
        latest_at: number;
        latest_job: Dict | null;
        eligible: boolean;
      } | null = null;
      for (const batch of batchInfo.values()) {
        if (!batch.eligible || batch.key === sourceBatch.key) continue;
        // `first_at`/`latest_at` can be non-finite when a batch has no usable
        // timestamps; without real bounds no sequential order is provable.
        if (
          !Number.isFinite(batch.first_at) ||
          !Number.isFinite(sourceBatch.latest_at)
        ) {
          continue;
        }
        if (!(batch.first_at > sourceBatch.latest_at)) continue;
        if (
          supersedingBatch === null ||
          batch.latest_at > supersedingBatch.latest_at ||
          (batch.latest_at === supersedingBatch.latest_at &&
            batch.first_at > supersedingBatch.first_at)
        ) {
          supersedingBatch = batch;
        }
      }
      if (supersedingBatch !== null) {
        const representative = supersedingBatch.latest_job;
        result.set(root, {
          active: false,
          code: latestFailure,
          source_job_id: asString(source.job_id) || null,
          resolved: true,
          resolved_by: "superseded",
          resolved_by_job_id: representative ? asString(representative.job_id) || null : null,
          resolved_at: supersedingBatch.latest_at,
        });
        continue;
      }
    }

    const dismissed =
      dismissedStore === null
        ? null
        : findAttentionDismissal(
            String(options.stateDir),
            {
              conversationId: options.conversationId ?? null,
              nodeId: root,
              jobIds: chainIds,
            },
            dismissedStore,
          );
    if (dismissed !== null) {
      result.set(root, {
        active: false,
        code: latestFailure,
        source_job_id: asString(source.job_id) || null,
        resolved: true,
        resolved_by: "dismissed",
        resolved_by_job_id: dismissed.job_id || null,
        resolved_at: dismissed.dismissed_at || now,
      });
      continue;
    }

    result.set(root, {
      active: true,
      code: latestFailure,
      source_job_id: asString(source.job_id) || null,
      resolved: false,
      resolved_by: null,
      resolved_by_job_id: null,
      resolved_at: null,
    });
  }
  return result;
}

function attentionResolvedForJob(
  job: Dict,
  attention: ReadonlyMap<string, CockpitAttention> | null | undefined,
): boolean {
  if (!attention) {
    return false;
  }
  const root = asString(job.root_job_id) || asString(job.job_id);
  const entry = attention.get(root);
  return Boolean(entry && entry.resolved && !entry.active);
}

function topologyFor(
  jobsInput: Dict[],
  batchId: string | null,
  priority: CockpitPriorityState,
  pulse: CockpitPulse,
  attention: ReadonlyMap<string, CockpitAttention> | null,
  brain: CockpitBrain,
): CockpitTopology {
  const jobs = [...jobsInput].sort(
    (left, right) => asNumber(left.created_at) - asNumber(right.created_at),
  );
  const byId = new Map<string, Dict>();
  for (const job of jobs) {
    const id = asString(job.job_id);
    if (id) {
      byId.set(id, job);
    }
  }

  // Fold every resume/retry chain (`parent_job_id`) into one logical node so a
  // resumed task does not appear twice. The latest round owns the visible data.
  const chains = new Map<string, Dict[]>();
  const originalToNode = new Map<string, string>();
  for (const job of jobs) {
    const id = asString(job.job_id);
    if (!id) continue;
    const root = chainRootId(job, byId);
    const chain = chains.get(root) ?? [];
    chain.push(job);
    chains.set(root, chain);
  }
  for (const [root, attempts] of chains) {
    for (const attempt of attempts) originalToNode.set(asString(attempt.job_id), root);
  }

  const workerNodes: CockpitTopologyNode[] = [];
  const reviewerNodes: CockpitTopologyNode[] = [];
  const foldedJobs = new Map<string, Dict>();
  for (const [root, chain] of chains) {
    const ordered = [...chain].sort((left, right) => {
      const leftIndex = asNumber(left.attempt_index, -1);
      const rightIndex = asNumber(right.attempt_index, -1);
      if (leftIndex !== rightIndex) return leftIndex - rightIndex;
      return asNumber(left.created_at) - asNumber(right.created_at);
    });
    const latest = ordered[ordered.length - 1] as Dict;
    const explicitCount = ordered.reduce((maximum, attempt) => Math.max(maximum, asInt(attempt.attempt_count, 1)), 1);
    const attemptCount = Math.max(ordered.length, explicitCount, 1);
    const attempts = ordered.map((attempt, index) => attemptFromJob(attempt, index));
    const node = nodeFromJob(latest, { id: root, attemptIndex: ordered.length - 1, attemptCount, attempts });
    node.depends_on = [
      ...new Set(
        (Array.isArray(latest.depends_on) ? latest.depends_on : [])
          .map(String)
          .map((dep) => originalToNode.get(dep) ?? dep)
          .filter((dep) => dep !== root),
      ),
    ];
    const attentionEntry = attention?.get(root);
    if (attentionEntry) {
      node.attention = { ...attentionEntry };
    }
    foldedJobs.set(root, latest);
    if (node.kind === "reviewer") reviewerNodes.push(node);
    else workerNodes.push(node);
  }

  const nodes = [brainNode(jobs, priority, pulse, brain), ...workerNodes, ...reviewerNodes];
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const edges: CockpitTopologyEdge[] = [];
  const seenEdges = new Set<string>();
  const addEdge = (from: string, to: string): void => {
    if (!from || !to || from === to || !nodeById.has(from) || !nodeById.has(to)) {
      return;
    }
    const key = `${from}\u0000${to}`;
    if (seenEdges.has(key)) {
      return;
    }
    seenEdges.add(key);
    edges.push({
      from,
      to,
      state: nodeById.get(to)?.status ?? "unknown",
    });
  };

  for (const [root, latest] of foldedJobs) {
    const node = nodeById.get(root);
    if (!node) continue;
    const deps = [
      ...new Set(
        (Array.isArray(latest.depends_on) ? latest.depends_on : [])
          .map(String)
          .map((dep) => originalToNode.get(dep) ?? dep)
          .filter((dep) => dep !== root && nodeById.has(dep)),
      ),
    ];
    if (deps.length > 0) {
      for (const dep of deps) addEdge(dep, root);
      continue;
    }
    if (node.kind === "reviewer" && workerNodes.length > 0) {
      for (const worker of workerNodes) {
        addEdge(worker.id, root);
      }
    } else {
      addEdge("brain", root);
    }
  }

  return { batch_id: batchId, nodes, edges };
}

function ttlState(
  context: Dict,
  settings: Dict,
): {
  ttl_risk: boolean;
  ttl_remaining_sec: number;
  ttl_window_sec: number;
  ttl_warning_enabled: boolean;
} {
  const idleSec = Math.max(0, asNumber(context.idle_sec));
  const ttlMinutes = Math.max(1, Math.min(30, asInt(settings.ttl_warning_minutes, 5)));
  const ttlWindowSec = ttlMinutes * 60;
  const ttlWarnSec = Math.min(90, ttlWindowSec * 0.35);
  const remain = Math.max(0, ttlWindowSec - idleSec);
  const total = asNumber(context.total_used_tokens);
  const enabled = settings.ttl_warning_enabled !== false;
  return {
    ttl_risk: enabled && total >= HEAVY_CONTEXT_TOKENS && remain <= ttlWarnSec,
    ttl_remaining_sec: roundHalfEven(remain, 1),
    ttl_window_sec: ttlWindowSec,
    ttl_warning_enabled: enabled,
  };
}

function cockpitContext(
  monitor: ContextMonitor,
  projectRoot: string | null,
  window: string | null,
  conversationId: string | null,
  jobs: Dict[],
  precomputed?: {
    primary: unknown;
    windows: Record<string, CockpitUsageSummary>;
  },
): CockpitContext {
  const snapshot = precomputed ?? monitor.snapshotWithWindows(
    conversationId,
    window,
    projectRoot,
  );
  const selected = snapshot.primary as Dict;
  const windows = snapshot.windows;
  const usageWindows: Record<string, CockpitUsageSummary> = windows;
  const fiveHourSummary = usageWindows["5h"] ?? compactUsage(selected);
  const sinceResetSummary = usageWindows.since_reset ?? compactUsage(selected);
  const context = isDict(selected.context) ? selected.context : {};
  const turnSummary = isDict(context.turn_summary) ? context.turn_summary : {};
  const settings = isDict(selected.settings) ? selected.settings : {};
  const ttl = ttlState(context, settings);
  const usage = compactUsage(selected);
  const warnPct = Math.max(
    30,
    Math.min(90, asInt(settings.context_warn_pct ?? context.warn_pct, 60)),
  );
  const criticalPct = Math.max(
    Math.max(warnPct + 5, 40),
    Math.min(98, asInt(settings.context_critical_pct ?? context.critical_pct, 80)),
  );
  const windowLimit = asInt(context.window_limit);
  const sessionUsage: SessionTokenUsage =
    isDict(context.session_usage)
      ? {
          uncached_input_tokens: asInt(context.session_usage.uncached_input_tokens),
          cached_tokens: asInt(context.session_usage.cached_tokens),
          output_tokens: asInt(context.session_usage.output_tokens),
          input_total_tokens: asInt(context.session_usage.input_total_tokens),
          total_tokens: asInt(context.session_usage.total_tokens),
          cache_hit_rate:
            context.session_usage.cache_hit_rate === null
              ? null
              : asNumber(context.session_usage.cache_hit_rate),
          calls: asInt(context.session_usage.calls),
          has_data: context.session_usage.has_data === true,
        }
      : {
          uncached_input_tokens: 0,
          cached_tokens: 0,
          output_tokens: 0,
          input_total_tokens: 0,
          total_tokens: 0,
          cache_hit_rate: null,
          calls: 0,
          has_data: false,
        };
  const brainTokens = usage.total_tokens;
  const localTokens = usage.local_tokens;
  const brainTurns = isDict(selected.usage?.gemini) ? asInt(selected.usage.gemini.calls) : 0;
  const localTurns = jobs.reduce((sum, job) => {
    const telemetry = isDict(job.telemetry) ? job.telemetry : {};
    return sum + asInt(telemetry.turns);
  }, 0);
  const combined = brainTokens + localTokens;

  return {
    conversation_id: selected.active_conversation_id ?? null,
    total_tokens: asInt(context.total_used_tokens),
    window_limit: asInt(context.window_limit),
    used_pct: asNumber(context.used_pct),
    // Derived from the live percentage threshold; the retired
    // `compact_warn_tokens` legacy setting is never consulted.
    warn_tokens:
      windowLimit > 0
        ? Math.max(0, roundHalfEven(windowLimit * (warnPct / 100)))
        : 0,
    cache_hit_rate: asNumber(turnSummary.latest_cache_hit_rate),
    is_latest_cold_start: Boolean(turnSummary.latest_is_cold_start),
    idle_sec: Math.max(0, asNumber(context.idle_sec)),
    ttl_risk: ttl.ttl_risk,
    ttl_remaining_sec: ttl.ttl_remaining_sec,
    ttl_warning_enabled: ttl.ttl_warning_enabled,
    ttl_window_sec: ttl.ttl_window_sec,
    warn_pct: warnPct,
    critical_pct: criticalPct,
    active_project_root:
      asString(context.active_project_root) ||
      (projectRoot && projectRoot !== "__all__" ? projectRoot : null),
    session_usage: sessionUsage,
    main_session_usage: sessionUsage,
    buckets: Array.isArray(context.buckets) ? context.buckets : [],
    recent_turns: Array.isArray(context.turns) ? context.turns.slice(-12) : [],
    turns: Array.isArray(context.turns) ? context.turns : [],
    turn_summary: turnSummary,
    deferred: Array.isArray(context.deferred) ? context.deferred : [],
    details: isDict(context.details) ? context.details : {},
    conversations: Array.isArray(selected.conversations) ? selected.conversations : [],
    alerts: Array.isArray(selected.alerts) ? selected.alerts : [],
    usage_5h: fiveHourSummary,
    usage_since_reset: sinceResetSummary,
    usage_windows: usageWindows,
    usage_window: asString(selected.window, "since_reset"),
    usage_window_label: asString(selected.window_label),
    usage_window_start_iso: asString(selected.window_start_iso),
    brain_tokens: brainTokens,
    brain_turns: brainTurns,
    local_tokens: localTokens,
    local_turns: localTurns,
    local_cost_usd: usage.local_cost_usd,
    offload_pct: percent(localTokens, combined),
    saved_tokens_estimate: Math.max(0, localTokens - brainTokens),
    settings,
  };
}

/**
 * Session-level "token-saving report card".
 *
 * Every number is derived from job telemetry / the live context payload; the
 * only estimate is `estimated_brain_tokens_saved`, deliberately defined as the
 * subagents' *net-new input tokens* (a measurable lower bound of tokens the
 * brain did not have to ingest) and documented in `_basis`.
 */
function sessionScorecardFor(
  jobs: Dict[],
  context: CockpitContext,
  pendingCount: number,
  measuredAt: number,
): CockpitSessionScorecard {
  const running = new Set(["running", "queued", "pending", "starting", "in_progress"]);
  const failed = new Set(["failed", "timed_out", "timeout", "interrupted", "canceled", "cancelled"]);
  let completedCount = 0;
  let runningCount = 0;
  let failedCount = 0;
  let tokensTotal = 0;
  let cachedTokens = 0;
  let inputTokens = 0;
  let outputTokens = 0;
  let toolCalls = 0;
  let wallMs = 0;
  let netNewInput = 0;
  const byExecutor: Record<string, { tasks: number; tokens: number; token_share: number }> = {
    dsh: { tasks: 0, tokens: 0, token_share: 0 },
    claude: { tasks: 0, tokens: 0, token_share: 0 },
    codex: { tasks: 0, tokens: 0, token_share: 0 },
  };

  for (const job of jobs) {
    const status = statusText(job.status);
    if (status === "completed") completedCount += 1;
    else if (running.has(status)) runningCount += 1;
    else if (failed.has(status)) failedCount += 1;

    const telemetry = isDict(job.telemetry) ? job.telemetry : {};
    const tokens = Math.max(0, asInt(telemetry.total_tokens));
    const cached = Math.max(0, asInt(telemetry.cached_input_tokens));
    const input = Math.max(0, asInt(telemetry.input_tokens));
    const output = Math.max(0, asInt(telemetry.output_tokens));
    const netNew = Math.max(0, asInt(telemetry.net_new_input_tokens));
    tokensTotal += tokens;
    cachedTokens += cached;
    inputTokens += input;
    outputTokens += output;
    netNewInput += netNew;
    toolCalls += Math.max(0, asInt(telemetry.tool_calls));
    wallMs += Math.max(0, Math.round(asNumber(job.elapsed_sec) * 1000));

    const executor = statusText(job.executor);
    if (executor === "dsh" || executor === "claude" || executor === "codex") {
      byExecutor[executor].tasks += 1;
      byExecutor[executor].tokens += tokens;
    }
  }

  for (const key of Object.keys(byExecutor)) {
    byExecutor[key].token_share = percent(byExecutor[key].tokens, tokensTotal);
  }

  const brainTokens = Math.max(0, asInt(context.total_tokens));
  const brainLimit = Math.max(0, asInt(context.window_limit));
  const combined = tokensTotal + brainTokens;
  const mainUsage = context.session_usage;
  const subagentTotal = inputTokens + outputTokens;
  const comparison: CockpitSessionComparison = {
    main: {
      uncached_input_tokens: mainUsage.uncached_input_tokens,
      cached_tokens: mainUsage.cached_tokens,
      output_tokens: mainUsage.output_tokens,
      input_total_tokens: mainUsage.input_total_tokens,
      total_tokens: mainUsage.total_tokens,
      cache_hit_rate: mainUsage.cache_hit_rate,
      calls: mainUsage.calls,
      has_data: mainUsage.has_data,
    },
    subagents: {
      // `telemetry.input_tokens` already includes cached tokens, so uncached is
      // read from `net_new_input_tokens` rather than subtracting again.
      uncached_input_tokens: netNewInput,
      cached_tokens: cachedTokens,
      output_tokens: outputTokens,
      total_tokens: subagentTotal,
      cache_hit_rate:
        inputTokens > 0 ? roundHalfEven(cachedTokens / inputTokens, 4) : null,
      job_count: jobs.length,
      tool_calls: toolCalls,
      has_data: jobs.length > 0 && subagentTotal > 0,
    },
  };

  return {
    tasks_total: jobs.length,
    tasks_completed: completedCount,
    tasks_running: runningCount,
    tasks_failed: failedCount,
    subagent_tokens_total: tokensTotal,
    subagent_cached_tokens: cachedTokens,
    subagent_cache_hit_rate:
      inputTokens > 0 ? roundHalfEven(cachedTokens / inputTokens, 4) : 0,
    subagent_tool_calls: toolCalls,
    subagent_wall_ms: wallMs,
    by_executor: {
      dsh: { ...byExecutor.dsh },
      claude: { ...byExecutor.claude },
      codex: { ...byExecutor.codex },
    },
    brain_context_tokens: brainTokens,
    brain_context_limit: brainLimit,
    brain_used_pct: asNumber(context.used_pct),
    offload_ratio: percent(tokensTotal, combined),
    offload_ratio_basis:
      "子代理总 token / (子代理总 token + 当前会话主脑上下文 token)，单位百分比。",
    estimated_brain_tokens_saved: netNewInput,
    estimated_brain_tokens_saved_basis:
      "保守下限：子代理遥测中的净新增输入 token 合计（不含输出与主脑重放成本）；" +
      "实际节省通常更高，因此只作为可追溯的下限估算。",
    pending_completions_count: pendingCount,
    comparison,
    inputs: {
      brain_tokens_in_window: Math.max(0, asInt(context.brain_tokens)),
      subagent_net_new_input_tokens: netNewInput,
      measured_at: measuredAt,
    },
  };
}

/** Build the unified, snake_case Native Cockpit snapshot. */
export interface BrainStateInput {
  activity: BrainActivityResult;
  active_subagents: number;
  attention_open_count: number;
  context_used_pct: number;
  context_warn_pct: number;
  /** Defaults to 80 when older callers omit it. */
  context_critical_pct?: number;
  ttl_risk: boolean;
  ttl_warning_enabled: boolean;
  pending_completions_count: number;
  /** Explicit main-brain fault (never derived from a subagent failure). */
  main_brain_fault?: boolean;
}

/**
 * Collapse the live main-brain signal into the cockpit's orb state.
 *
 * The Brain Orb reflects ONLY the Main Brain itself. Subagent failures,
 * timeouts, attention items and pending completions stay visible on their own
 * nodes / badges, but must never turn the orb crimson. A low cache TTL is a
 * separate `cache_ttl_alert` hint and must never turn it yellow either.
 *
 * Precedence: context critical (`error`) > context warning (`warning`) >
 * actively thinking (`working`) > calm `idle`.
 */
export function computeBrainState(input: BrainStateInput): CockpitBrain {
  const brainActive = input.activity.brain_active === true;
  const activeSubagents = Math.max(0, asInt(input.active_subagents));
  const attentionCount = Math.max(0, asInt(input.attention_open_count));
  const pendingCount = Math.max(0, asInt(input.pending_completions_count));
  const usedPct = Math.max(0, asNumber(input.context_used_pct));
  const warnPct = Math.max(0, asNumber(input.context_warn_pct, 60));
  const criticalPct = Math.max(
    warnPct,
    asNumber(input.context_critical_pct, 80),
  );
  const cacheTtlAlert =
    input.ttl_warning_enabled !== false && input.ttl_risk === true;
  const source: CockpitBrain["source"] = brainActive
    ? input.activity.source
    : activeSubagents > 0
      ? "subagents"
      : input.activity.source;
  const healthSummary: CockpitBrainHealthSummary = {
    context_used_pct: usedPct,
    context_warn_pct: warnPct,
    context_critical_pct: criticalPct,
    cache_ttl_alert: cacheTtlAlert,
    cache_ttl_warning_enabled: input.ttl_warning_enabled !== false,
    active_subagents: activeSubagents,
    attention_open_count: attentionCount,
    pending_completions_count: pendingCount,
  };

  if (input.main_brain_fault === true) {
    return {
      state: "error",
      brain_active: brainActive,
      active_subagents: activeSubagents,
      source,
      reason: "main_brain_fault",
      cache_ttl_alert: cacheTtlAlert,
      health_summary: healthSummary,
    };
  }
  if (usedPct >= criticalPct) {
    return {
      state: "error",
      brain_active: brainActive,
      active_subagents: activeSubagents,
      source,
      reason: `context:${usedPct}%>=${criticalPct}%`,
      cache_ttl_alert: cacheTtlAlert,
      health_summary: healthSummary,
    };
  }
  if (usedPct >= warnPct) {
    return {
      state: "warning",
      brain_active: brainActive,
      active_subagents: activeSubagents,
      source,
      reason: `context:${usedPct}%>=${warnPct}%`,
      cache_ttl_alert: cacheTtlAlert,
      health_summary: healthSummary,
    };
  }
  if (brainActive) {
    return {
      state: "working",
      brain_active: true,
      active_subagents: activeSubagents,
      source,
      reason: input.activity.reason ?? "brain_active",
      cache_ttl_alert: cacheTtlAlert,
      health_summary: healthSummary,
    };
  }
  return {
    state: "idle",
    brain_active: false,
    active_subagents: activeSubagents,
    source,
    reason: null,
    cache_ttl_alert: cacheTtlAlert,
    health_summary: healthSummary,
  };
}

function timestampSeconds(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value > 1e11 ? value / 1000 : value;
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed / 1000;
  }
  return 0;
}

function normalizedRoot(value: string | null): string | null {
  if (!value || value === "__all__") return null;
  const resolved = safeRealpath(value).replace(/\\/g, "/").replace(/\/+$/, "");
  return resolved || null;
}

function projectMatches(left: unknown, right: string | null): boolean {
  const leftRoot = normalizedRoot(typeof left === "string" ? left : null);
  const rightRoot = normalizedRoot(right);
  if (!leftRoot || !rightRoot) return false;
  return (
    leftRoot === rightRoot ||
    leftRoot.startsWith(`${rightRoot}/`) ||
    rightRoot.startsWith(`${leftRoot}/`)
  );
}

interface MonitorConversationCandidate {
  conversation_id: string;
  title: string | null;
  updated_at: number;
  project_root: string | null;
  project_name: string | null;
  turns_count: number;
}

function monitorConversationCandidate(value: unknown): MonitorConversationCandidate | null {
  if (!isDict(value)) return null;
  const conversationId = normalizeConversationId(value.id ?? value.conversation_id);
  if (!conversationId) return null;
  return {
    conversation_id: conversationId,
    title: typeof value.title === "string" && value.title.trim() ? value.title.trim() : null,
    updated_at: timestampSeconds(value.updated_at ?? value.updatedAt),
    project_root: typeof value.project_root === "string" ? value.project_root : null,
    project_name:
      typeof value.project_name === "string" && value.project_name.trim()
        ? value.project_name.trim()
        : null,
    turns_count: asInt(value.turns_count ?? value.turnsCount),
  };
}

/**
 * Newest monitor conversation for the target project.
 *
 * `conversations` is already sorted newest-first. A brand-new 0-message
 * conversation has no inferred project yet, so it may win only when it is
 * demonstrably tied to the target project (panel tracker / project job) or
 * when the project has no conversation of its own at all. An unprojected
 * conversation from another project must never override the target's session.
 */
function pickMonitorConversation(
  conversations: unknown[],
  projectRoot: string | null,
  linkedConversationIds: ReadonlySet<string> = new Set(),
): MonitorConversationCandidate | null {
  const list = conversations
    .map(monitorConversationCandidate)
    .filter((entry): entry is MonitorConversationCandidate => entry !== null)
    .sort((left, right) => right.updated_at - left.updated_at);
  const newest = list[0] ?? null;
  if (!newest) return null;
  if (!projectRoot || projectRoot === "__all__") return newest;

  const matches = list.filter((entry) => projectMatches(entry.project_root, projectRoot));
  const bestMatch = matches[0] ?? null;
  const unprojectedNewest = !newest.project_root;
  const newestIsLinked = linkedConversationIds.has(newest.conversation_id);
  if (
    unprojectedNewest &&
    (newestIsLinked || newest.turns_count > 0) &&
    (!bestMatch || newest.updated_at >= bestMatch.updated_at)
  ) {
    return newest;
  }
  if (bestMatch) return bestMatch;
  // No project-owned transcript exists: only a conversation explicitly tied to
  // this project (tracker or job origin) may be followed. Returning an
  // arbitrary unprojected newest would leak another project's blank session.
  if (unprojectedNewest && (newestIsLinked || newest.turns_count > 0)) return newest;
  return null;
}

const RECENT_SESSIONS_LIMIT = 10;

interface RecentSessionCandidate {
  conversation_id: string;
  title: string | null;
  updated_at: number;
  project_root: string | null;
  project_name: string | null;
  job_count: number;
}

/**
 * Merge panel-tracker, monitor-transcript, and job-origin sessions into one
 * newest-first switcher list. The tag needs a project root/name on every entry.
 *
 * With `allProjects` false the caller is a strict project-scoped API read, so a
 * foreign conversation may only appear when it is the explicitly resolved one.
 */
function recentSessionsFor(
  conversations: unknown[],
  resolvedId: string | null,
  projectRoot: string | null,
  jobCounts: ReadonlyMap<string, number>,
  options: {
    allProjects?: boolean;
    panelState?: ReturnType<typeof readPanelActiveSessions> | null;
    jobManager?: JobManager | null;
  } = {},
): CockpitRecentSession[] {
  const allProjects =
    options.allProjects === true || !projectRoot || projectRoot === "__all__";
  const scoped = (entry: { conversation_id: string; project_root: string | null }): boolean => {
    if (allProjects) return true;
    if (entry.conversation_id === resolvedId) return true;
    return projectMatches(entry.project_root, projectRoot);
  };
  const merged = new Map<string, RecentSessionCandidate>();
  const add = (candidate: RecentSessionCandidate): void => {
    if (!candidate.conversation_id || !scoped(candidate)) return;
    const existing = merged.get(candidate.conversation_id);
    if (!existing) {
      merged.set(candidate.conversation_id, candidate);
      return;
    }
    // Fill gaps rather than letting a later, poorer source erase metadata.
    if (!existing.title && candidate.title) existing.title = candidate.title;
    if (!existing.project_root && candidate.project_root) {
      existing.project_root = candidate.project_root;
    }
    if (!existing.project_name && candidate.project_name) {
      existing.project_name = candidate.project_name;
    }
    existing.updated_at = Math.max(existing.updated_at, candidate.updated_at);
    existing.job_count = Math.max(existing.job_count, candidate.job_count);
  };

  for (const raw of conversations) {
    const entry = monitorConversationCandidate(raw);
    if (!entry) continue;
    add({
      conversation_id: entry.conversation_id,
      title: entry.title,
      updated_at: entry.updated_at,
      project_root: entry.project_root,
      project_name:
        entry.project_name ??
        (entry.project_root ? path.basename(entry.project_root) || null : null),
      job_count: jobCounts.get(entry.conversation_id) ?? 0,
    });
  }

  const panelState = options.panelState;
  if (panelState) {
    const panelEntries = [
      ...Object.values(panelState.by_project ?? {}),
      ...(panelState.latest ? [panelState.latest] : []),
    ];
    for (const entry of panelEntries) {
      add({
        conversation_id: entry.conversation_id,
        title: null,
        updated_at: entry.updated_at,
        project_root: entry.project_root,
        project_name: entry.project_root
          ? path.basename(entry.project_root) || null
          : null,
        job_count: jobCounts.get(entry.conversation_id) ?? 0,
      });
    }
  }

  const jobManager = options.jobManager;
  if (jobManager) {
    for (const job of jobManager._load_all_metas()) {
      const conversationId = normalizeConversationId(job.origin_conversation_id);
      if (!conversationId) continue;
      const root =
        typeof job.project_root === "string" && job.project_root.trim()
          ? job.project_root.trim()
          : null;
      add({
        conversation_id: conversationId,
        title:
          typeof job.task_title === "string" && job.task_title.trim()
            ? job.task_title.trim()
            : null,
        updated_at: timestampSeconds(
          job.finished_at ?? job.updated_at ?? job.created_at ?? 0,
        ),
        project_root: root,
        project_name:
          typeof job.project_name === "string" && job.project_name.trim()
            ? job.project_name.trim()
            : root
              ? path.basename(root) || null
              : null,
        job_count: jobCounts.get(conversationId) ?? 0,
      });
    }
  }

  // The resolved session may not have a transcript yet; keep it visible even
  // when it has no timestamp of its own.
  if (resolvedId && !merged.has(resolvedId)) {
    merged.set(resolvedId, {
      conversation_id: resolvedId,
      title: null,
      updated_at: 0,
      project_root: allProjects ? null : projectRoot,
      project_name: allProjects ? null : projectRoot ? path.basename(projectRoot) || null : null,
      job_count: jobCounts.get(resolvedId) ?? 0,
    });
  }

  return [...merged.values()]
    .sort((left, right) => right.updated_at - left.updated_at)
    .slice(0, RECENT_SESSIONS_LIMIT)
    .map((entry) => ({
      conversation_id: entry.conversation_id,
      title: entry.title,
      updated_at: entry.updated_at,
      job_count: entry.job_count,
      active: entry.conversation_id === resolvedId,
      project_root: entry.project_root,
      project_name: entry.project_name,
    }));
}

function conversationJobCounts(jobManager: JobManager): Map<string, number> {
  const counts = new Map<string, number>();
  for (const job of jobManager._load_all_metas()) {
    const conversationId = normalizeConversationId(job.origin_conversation_id);
    if (!conversationId) continue;
    counts.set(conversationId, (counts.get(conversationId) ?? 0) + 1);
  }
  return counts;
}

export interface AutoFollowTarget {
  conversationId: string | null;
  projectRoot: string | null;
  projectName: string | null;
  updatedAt: number;
  source: CockpitSessionSource;
}

interface PanelCandidate {
  conversation_id: string;
  project_root: string | null;
  updated_at: number;
}

function freshestPanelCandidate(
  panelState: ReturnType<typeof readPanelActiveSessions>,
): PanelCandidate | null {
  // Auto-follow must only ever chase genuine human-prompt activity. Wake-ups,
  // Stop hooks, and model tool calls never qualify.
  return userPromptPanelSessions(panelState)[0] ?? null;
}

function projectRootForConversation(
  jobManager: JobManager,
  conversationId: string,
): { root: string | null; name: string | null; updatedAt: number } {
  let best: { root: string | null; name: string | null; updatedAt: number } = {
    root: null,
    name: null,
    updatedAt: 0,
  };
  for (const job of jobManager._load_all_metas()) {
    if (normalizeConversationId(job.origin_conversation_id) !== conversationId) continue;
    const updated = timestampSeconds(
      job.finished_at ?? job.updated_at ?? job.created_at ?? 0,
    );
    if (updated < best.updatedAt && best.root) continue;
    const root =
      typeof job.project_root === "string" && job.project_root.trim()
        ? job.project_root.trim()
        : null;
    if (!root) continue;
    best = {
      root,
      name:
        typeof job.project_name === "string" && job.project_name.trim()
          ? job.project_name.trim()
          : path.basename(root) || null,
      updatedAt: updated,
    };
  }
  return best;
}

/**
 * Resolve the globally freshest live conversation for Auto-follow.
 *
 * This deliberately ignores any sticky `project_root` the side panel displayed
 * last: the panel tracker's newest hook write and the context monitor's newest
 * transcript compete on timestamp, and only then may the wake binding act as a
 * last-resort fallback. The winning conversation's own project (tracker,
 * monitor metadata, or its jobs) becomes the scope for the whole cockpit.
 */
export function resolveAutoFollowTarget(
  jobManager: JobManager,
  contextMonitor: ContextMonitor,
  options: {
    fallbackProjectRoot?: string | null;
    window?: string | null;
  } = {},
): AutoFollowTarget {
  const panelState = readPanelActiveSessions(jobManager.stateDir);
  const panel = freshestPanelCandidate(panelState);
  const snapshot = contextMonitor.snapshotWithWindows(
    null,
    options.window ?? null,
    null,
  );
  const monitorCandidates = (snapshot.primary.conversations as unknown[])
    .map(monitorConversationCandidate)
    .filter((entry): entry is MonitorConversationCandidate => entry !== null)
    .sort((left, right) => right.updated_at - left.updated_at);
  const monitorNewest = monitorCandidates[0] ?? null;
  const binding = jobManager.boundConversationBinding();

  let conversationId: string | null = null;
  let updatedAt = 0;
  let source: CockpitSessionSource = "none";
  if (panel && (!monitorNewest || panel.updated_at >= monitorNewest.updated_at)) {
    conversationId = panel.conversation_id;
    updatedAt = panel.updated_at;
    source = "hook_active";
  } else if (monitorNewest) {
    conversationId = monitorNewest.conversation_id;
    updatedAt = monitorNewest.updated_at;
    source = "monitor";
  }
  // `active_conversation.json` is the WAKE-ROUTING binding. It is written by
  // background MCP tool calls (e.g. dispatch) and is never human-prompt
  // activity. When any genuine user_prompt panel candidate exists, auto-follow
  // must follow that human session even if a tool call in another conversation
  // updated the binding afterwards. Only use the binding as a last resort when
  // there is no human-prompt candidate at all.
  if (!panel && binding && (!conversationId || binding.updatedAt > updatedAt)) {
    conversationId = binding.conversationId;
    updatedAt = binding.updatedAt;
    source = "bound";
  }

  const panelForConversation = conversationId
    ? [...Object.values(panelState.by_project ?? {}), ...(panelState.latest ? [panelState.latest] : [])]
        .find((entry) => entry.conversation_id === conversationId) ?? null
    : null;
  const monitorForConversation = conversationId
    ? monitorCandidates.find((entry) => entry.conversation_id === conversationId) ?? null
    : null;
  const jobProject = conversationId
    ? projectRootForConversation(jobManager, conversationId)
    : { root: null, name: null, updatedAt: 0 };
  const projectRoot =
    panelForConversation?.project_root ??
    monitorForConversation?.project_root ??
    jobProject.root ??
    normalizedRoot(options.fallbackProjectRoot ?? null);
  return {
    conversationId,
    projectRoot,
    projectName:
      monitorForConversation?.project_name ??
      jobProject.name ??
      (projectRoot ? path.basename(projectRoot) || null : null),
    updatedAt,
    source,
  };
}

/**
 * Conversations demonstrably tied to a project even when the monitor could not
 * infer a `project_root` yet: the project's panel tracker and every job the
 * project dispatched from that conversation.
 */
function linkedProjectConversationIds(
  jobManager: JobManager,
  projectRoot: string | null,
  panelSession: { conversation_id: string } | null,
): Set<string> {
  const linked = new Set<string>();
  if (!projectRoot || projectRoot === "__all__") return linked;
  if (panelSession) linked.add(panelSession.conversation_id);
  for (const job of jobManager._load_all_metas()) {
    if (!projectMatches(job.project_root, projectRoot)) continue;
    const conversationId = normalizeConversationId(job.origin_conversation_id);
    if (conversationId) linked.add(conversationId);
  }
  return linked;
}

export function buildCockpitState(
  jobManager: JobManager,
  contextMonitor: ContextMonitor,
  options: BuildCockpitStateOptions = {},
): CockpitState {
  const projectRoot = options.projectRoot ?? options.project_root ?? null;
  const batchId = options.batchId ?? options.batch_id ?? null;
  const window = options.window ?? null;
  const autoFollow = options.autoFollow === true || options.auto_follow === true;
  const explicitConversationId = normalizeConversationId(
    options.conversationId ?? options.conversation_id ?? null,
  );
  // Auto-follow must resolve the globally freshest session. A host-derived
  // _meta conversation would otherwise pin this read to its originating
  // conversation even though the caller only asked to follow the live panel.
  // Host metadata still applies when auto-follow is off.
  const hostConversationId =
    autoFollow && !explicitConversationId
      ? null
      : normalizeConversationId(
          options.hostConversationId ?? options.host_conversation_id ?? null,
        );
  const binding = jobManager.boundConversationBinding();
  const panelState = readPanelActiveSessions(jobManager.stateDir);
  // Any genuine human prompt makes the wake-routing binding ineligible to
  // override the followed session; the binding is only a last-resort fallback.
  const hasUserPromptCandidate = userPromptPanelSessions(panelState).length > 0;
  // A manually opened (`+` menu) side panel must never leak another session's
  // scorecard/Star Map/Git Graph. Until the live hook tracker reports activity
  // strictly after the open, the whole cockpit stays in an explicit `unbound`
  // state (zero jobs) and only advertises recent sessions for a manual pick.
  const unboundSinceRaw = options.unboundSince ?? options.unbound_since ?? null;
  const unboundSince =
    typeof unboundSinceRaw === "number" && Number.isFinite(unboundSinceRaw)
      ? unboundSinceRaw
      : null;
  const openedAtRaw =
    options.unboundOpenedAt ?? options.unbound_opened_at ?? null;
  const requestIsUnbound =
    unboundSince !== null && !explicitConversationId && !hostConversationId;
  // Auto-follow ignores the sticky project the panel displayed last. It resolves
  // the globally freshest conversation first, then derives that conversation's
  // own project so the whole payload follows Project B immediately.
  const autoTarget =
    !requestIsUnbound && autoFollow && !explicitConversationId
      ? resolveAutoFollowTarget(jobManager, contextMonitor, {
          fallbackProjectRoot: projectRoot,
          window,
        })
      : null;
  // Once the panel registry shows genuinely newer activity, that conversation
  // owns the manual panel immediately; the card upgrades to a pinned session.
  const boundByProgress = requestIsUnbound
    ? panelActivitySince(jobManager.stateDir, unboundSince)
    : null;
  const unbound = requestIsUnbound && boundByProgress === null;
  const openedAt =
    typeof openedAtRaw === "number" && Number.isFinite(openedAtRaw)
      ? openedAtRaw
      : unboundSince;
  const boundConversationId = boundByProgress?.conversation_id ?? null;
  const effectiveProjectRoot =
    boundByProgress?.project_root ?? autoTarget?.projectRoot ?? projectRoot;
  const panelSession = unbound
    ? null
    : boundByProgress
      ? boundByProgress
      : autoTarget?.conversationId
        ? [...Object.values(panelState.by_project ?? {}), ...(panelState.latest ? [panelState.latest] : [])]
            .find((entry) => entry.conversation_id === autoTarget.conversationId) ?? null
        : selectPanelActiveSession(panelState, effectiveProjectRoot);
  const linkedConversationIds = linkedProjectConversationIds(
    jobManager,
    effectiveProjectRoot,
    panelSession,
  );
  // Unbound: scope to a sentinel that matches no job, so no other session's
  // work is ever visible while the panel waits for its owner.
  const queryConversationId = unbound
    ? UNBOUND_CONVERSATION_SENTINEL
    : boundConversationId;
  // One context scan resolves both the active conversation and the context
  // cards. The discovery scan is always needed to compare monitor freshness,
  // even when an explicit/host conversation was supplied.
  const discoverySnapshot = contextMonitor.snapshotWithWindows(
    unbound
      ? null
      : explicitConversationId ??
        hostConversationId ??
        queryConversationId ??
        autoTarget?.conversationId ??
        panelSession?.conversation_id ??
        null,
    window,
    // Auto-follow resolves an explicit conversation by id; filtering the
    // discovery scan by the previous project could reject it and paint the old
    // project's context. Project scoping happens later on the dashboard.
    autoFollow ? null : effectiveProjectRoot,
  );
  const monitorSession = unbound
    ? null
    : pickMonitorConversation(
        discoverySnapshot.primary.conversations,
        effectiveProjectRoot,
        linkedConversationIds,
      );

  let resolvedConversationId: string | null = null;
  let sessionSource: CockpitSessionSource = "none";
  if (explicitConversationId) {
    resolvedConversationId = explicitConversationId;
    sessionSource = "explicit";
  } else if (hostConversationId) {
    resolvedConversationId = hostConversationId;
    sessionSource = "host";
  } else if (boundConversationId) {
    // A manual panel that finally saw live activity binds as a host session.
    resolvedConversationId = boundConversationId;
    sessionSource = "host";
  } else if (unbound) {
    // No owner yet: never fall through to the wake binding or the monitor, or
    // the manual panel would show another conversation's work.
    resolvedConversationId = null;
    sessionSource = "unbound";
  } else if (autoTarget?.conversationId) {
    // Already the globally freshest live conversation across every project.
    resolvedConversationId = autoTarget.conversationId;
    sessionSource = autoTarget.source;
  } else {
    const candidates: Array<{
      conversation_id: string;
      updated_at: number;
      source: "hook_active" | "monitor";
    }> = [];
    if (panelSession) {
      candidates.push({
        conversation_id: panelSession.conversation_id,
        updated_at: panelSession.updated_at,
        source: "hook_active",
      });
    }
    if (monitorSession) {
      candidates.push({
        conversation_id: monitorSession.conversation_id,
        updated_at: monitorSession.updated_at,
        source: "monitor",
      });
    }
    const freshest = candidates.reduce<(typeof candidates)[number] | null>(
      (best, candidate) =>
        !best || candidate.updated_at > best.updated_at ? candidate : best,
      null,
    );
    // The wake-routing binding is the lowest fallback. It intentionally has no
    // TTL, so it must never outrank a fresher hook-active or monitor session.
    if (freshest && (!binding || freshest.updated_at >= binding.updatedAt)) {
      resolvedConversationId = freshest.conversation_id;
      sessionSource = freshest.source;
    } else if (binding && !hasUserPromptCandidate) {
      resolvedConversationId = binding.conversationId;
      sessionSource = "bound";
    } else if (freshest) {
      resolvedConversationId = freshest.conversation_id;
      sessionSource = freshest.source;
    }
  }

  const discoveryInputId =
    unbound
      ? null
      : explicitConversationId ??
        hostConversationId ??
        boundConversationId ??
        autoTarget?.conversationId ??
        panelSession?.conversation_id ??
        null;
  const pinnedSession = sessionSource === "explicit" || sessionSource === "host";
  const shouldRescan =
    !unbound &&
    Boolean(resolvedConversationId) &&
    (resolvedConversationId !== discoveryInputId ||
      // The discovery scan was project-filtered; a pinned session may belong to
      // another project, so re-read it by id alone.
      (pinnedSession && projectRoot !== null));
  const contextSnapshot = shouldRescan
    ? contextMonitor.snapshotWithWindows(
        resolvedConversationId,
        window,
        pinnedSession ? null : effectiveProjectRoot,
      )
    : discoverySnapshot;
  const primary = contextSnapshot.primary as Dict;
  const activeConversation = unbound
    ? null
    : typeof primary.active_conversation_id === "string"
      ? primary.active_conversation_id
      : null;
  // Explicit/host ids are authoritative even when the monitor has no transcript
  // for them yet; auto-follow resolves above.
  const conversationId = unbound
    ? null
    : resolvedConversationId ?? activeConversation;
  const primaryContext = isDict(primary.context) ? primary.context : {};
  const conversationTitle =
    typeof primaryContext.title === "string" && primaryContext.title.trim()
      ? primaryContext.title.trim()
      : null;
  const requestedScope = options.scope ?? null;
  // Explicit `session` always wins. When the caller omits scope, an explicit
  // project/batch hint keeps the legacy project behaviour; a bare side-panel
  // poll (no hints) defaults to the whole conversation.
  const scope: "session" | "project" = autoFollow
    ? "session"
    : requestedScope === "project"
      ? "project"
      : requestedScope === "session"
        ? "session"
        : projectRoot || batchId
          ? "project"
          : "session";

  const dashboard = jobManager.getDashboardState({
    limit: options.limit ?? 40,
    selectedJobId: options.selectedJobId ?? options.selected_job_id ?? null,
    // `scope: "session"` spans every batch in the conversation, so forwarding a
    // batch hint here would only encourage a single-batch regression.
    batchId: scope === "session" ? null : batchId,
    projectRoot: effectiveProjectRoot,
    scope,
    // The sentinel keeps an unbound panel's job list empty: it can never equal
    // a real `origin_conversation_id`, so no other session leaks in.
    conversationId: unbound ? UNBOUND_CONVERSATION_SENTINEL : conversationId,
    conversationTitle,
  });
  if (unbound && isDict(dashboard.session)) {
    dashboard.session.conversation_id = null;
    dashboard.session.scoped = true;
    dashboard.session.title = null;
  }
  const jobs: Dict[] = Array.isArray(dashboard.jobs) ? dashboard.jobs : [];
  // `jobs` is the display window (limit). Session scorecard and attention must
  // aggregate the entire active scope so a short page limit cannot hide work.
  const allJobs: Dict[] = Array.isArray(dashboard.all_jobs) ? dashboard.all_jobs : jobs;
  const activeCount = allJobs.filter((job) => statusText(job.status) === "running").length;
  const attention = attentionForJobs(allJobs, {
    stateDir: jobManager.stateDir,
    conversationId,
    now: asNumber(dashboard.generated_at, jobManager.now()),
  });
  const attentionOpenCount = [...attention.values()].filter((entry) => entry.active).length;
  const priority = priorityFor(allJobs, activeCount, attention);
  const pulse = pulseFor(allJobs, priority, attention);
  const activeProject = isDict(dashboard.active_project) ? dashboard.active_project : {};
  const resolvedRoot =
    typeof activeProject.project_root === "string" ? activeProject.project_root : null;
  const resolvedName =
    typeof activeProject.project_name === "string" ? activeProject.project_name : null;
  const focusBatchId =
    typeof dashboard.focus_batch_id === "string" ? dashboard.focus_batch_id : null;
  const rawCapabilities = isDict(dashboard.capabilities)
    ? dashboard.capabilities
    : probeEnvironmentCapabilities({
        stateDir: jobManager.stateDir,
        pluginRoot: jobManager.pluginRoot,
        env: jobManager.environment(),
      });
  const dashboardCapabilities: EnvironmentCapabilities = {
    dsh: rawCapabilities.dsh === true,
    claude: rawCapabilities.claude === true,
    codex: rawCapabilities.codex === true,
    agentapi: rawCapabilities.agentapi === true,
    ...(Array.isArray(rawCapabilities.executors)
      ? { executors: rawCapabilities.executors }
      : {}),
  };
  // Persisted unified settings are the single source of truth for these two
  // controls. The dashboard payload is a derived view: never let a stale
  // dashboard/manifest default overwrite a fresh user click.
  const unifiedSettings = readUnifiedSettings(jobManager.stateDir, {
    pluginRoot: jobManager.pluginRoot,
    env: jobManager.environment(),
  });
  const settings: Dict = { ...unifiedSettings };
  const defaultExecutor = asString(settings.default_executor, "dsh");
  const delegationGranularity = asString(
    settings.delegation_granularity,
    "balanced",
  );
  dashboard.default_executor = defaultExecutor;
  dashboard.delegation_granularity = delegationGranularity;
  if (isDict(dashboard.settings)) {
    dashboard.settings = {
      ...dashboard.settings,
      default_executor: defaultExecutor,
      delegation_granularity: delegationGranularity,
    };
  }
  const executors = executorStatusesFromCapabilities(
    rawCapabilities,
    defaultExecutor,
  );
  const sessionInfo = isDict(dashboard.session) ? dashboard.session : {};
  const scopedConversationId =
    conversationId ?? (asString(sessionInfo.conversation_id) || null);
  const context = cockpitContext(
    contextMonitor,
    resolvedRoot,
    window,
    scopedConversationId,
    jobs,
    contextSnapshot,
  );
  // Lazy hygiene: a newer batch in this conversation supersedes stale inbox
  // entries from a previous session (e.g. v6-hotfix after v6-hotfix-3 started).
  pruneStalePendingCompletions(jobManager.stateDir, scopedConversationId);
  const pending: PendingCompletion[] = listPendingCompletions(
    jobManager.stateDir,
    scopedConversationId,
  );
  if (scopedConversationId && sessionSource === "none") {
    sessionSource = "monitor";
  }
  const resolvedRecentSessions = recentSessionsFor(
    primary.conversations,
    unbound ? null : scopedConversationId,
    effectiveProjectRoot,
    conversationJobCounts(jobManager),
    {
      // Auto-follow is cross-project by definition; an unbound manual panel must
      // also list every project so the user can pick any recent session. Strict
      // project-scoped reads keep the B2 isolation guarantee.
      allProjects: unbound || autoFollow || !effectiveProjectRoot,
      panelState,
      jobManager,
    },
  );
  const session: CockpitSession = {
    conversation_id: unbound ? null : scopedConversationId,
    title: unbound ? null : conversationTitle ?? (asString(sessionInfo.title) || null),
    scoped: sessionInfo.scoped === true,
    source: sessionSource,
    pinned: sessionSource === "explicit" || sessionSource === "host",
    unbound,
    opened_at: unbound ? openedAt : null,
    recent_sessions: resolvedRecentSessions,
  };
  if (isDict(context.settings)) {
    // Keep the nested context card and the top-level settings object identical
    // for the unified keys (including manager-env read overrides).
    context.settings = { ...context.settings, ...settings };
  }
  const brainActivity: BrainActivityResult = detectBrainActivitySync({
    stateDir: jobManager.stateDir,
    conversationId: scopedConversationId,
    antigravityDir: contextMonitor.antigravity_dir,
    env: jobManager.environment(),
    now: asNumber(dashboard.generated_at, jobManager.now()),
  });
  const brain = computeBrainState({
    activity: brainActivity,
    active_subagents: activeCount,
    attention_open_count: attentionOpenCount,
    context_used_pct: asNumber(context.used_pct),
    context_warn_pct: asNumber(settings.context_warn_pct, 60),
    context_critical_pct: asNumber(
      settings.context_critical_pct ?? context.critical_pct,
      80,
    ),
    ttl_risk: context.ttl_risk === true,
    ttl_warning_enabled: settings.ttl_warning_enabled !== false,
    pending_completions_count: pending.length,
  });
  const topology = topologyFor(
    jobs,
    focusBatchId,
    priority,
    pulse,
    attention,
    brain,
  );

  return {
    generated_at: asNumber(dashboard.generated_at, jobManager.now()),
    project_root: resolvedRoot,
    project_name: resolvedName,
    capabilities: dashboardCapabilities,
    executors,
    settings,
    default_executor: defaultExecutor,
    delegation_granularity: delegationGranularity,
    lifecycle: priority,
    attention_open_count: attentionOpenCount,
    priority_state: priority,
    brain,
    pulse,
    topology,
    context,
    dashboard,
    session,
    pending_completions: pendingCompletionSummary(pending),
    pending_completions_count: pending.length,
    session_scorecard: sessionScorecardFor(
      allJobs,
      context,
      pending.length,
      asNumber(dashboard.generated_at, jobManager.now()),
    ),
  };
}

export interface CockpitApiConfig {
  enabled: boolean;
  port: number;
  allow_null_origin: boolean;
}

export interface CockpitBridgeOptions {
  jobManager?: JobManager;
  contextMonitor?: ContextMonitor;
  stateDir?: string;
  pluginRoot?: string;
  env?: Record<string, string | undefined>;
}

export interface CockpitApiRuntimeInfo {
  url: string;
  port: number;
  token: string;
  pid: number;
  started_at: string;
}

function readConfig(stateDir: string): Dict {
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(stateDir, "config.json"), "utf8"));
    return isDict(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function validPort(value: unknown): number | null {
  if (typeof value === "boolean" || value === null || value === undefined) {
    return null;
  }
  const text = String(value).trim();
  if (!/^\d+$/.test(text)) {
    return null;
  }
  const port = Number.parseInt(text, 10);
  return port >= 1024 && port <= 65_535 ? port : null;
}

/** Resolve opt-in bridge configuration without opening any socket. */
export function resolveCockpitApiConfig(
  stateDir: string,
  env: Record<string, string | undefined> = process.env,
): CockpitApiConfig {
  const config = readConfig(stateDir);
  const api = isDict(config.cockpit_api) ? config.cockpit_api : {};
  const enabled = env.GEMINIRON_COCKPIT_API === "1" || api.enabled === true;
  const envPort = validPort(env.GEMINIRON_COCKPIT_PORT);
  const configPort = validPort(api.port);
  return {
    enabled,
    port: envPort ?? configPort ?? 0,
    allow_null_origin: api.allow_null_origin === true,
  };
}

function bearerToken(header: string | undefined): string | null {
  if (!header) {
    return null;
  }
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

function tokensEqual(expected: string, received: string | null): boolean {
  // Refuse to compare against a missing/undersized runtime token: an empty
  // expected value must never authenticate a request.
  if (received === null || expected.length < MIN_TOKEN_LENGTH) {
    return false;
  }
  const left = Buffer.from(expected, "utf8");
  const right = Buffer.from(received, "utf8");
  if (left.length !== right.length) {
    return false;
  }
  return crypto.timingSafeEqual(left, right);
}

function originAllowed(origin: string | undefined, allowNull: boolean): boolean {
  if (!origin) {
    return false;
  }
  if (origin === "null") {
    return allowNull;
  }
  return /^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(origin);
}

class BodyTooLargeError extends Error {}
class InvalidJsonError extends Error {}

function readJsonBody(req: http.IncomingMessage): Promise<Dict> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let settled = false;
    const fail = (error: Error): void => {
      if (settled) {
        return;
      }
      settled = true;
      reject(error);
    };
    req.on("data", (chunk: Buffer | string) => {
      if (settled) {
        return;
      }
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += buffer.length;
      if (size > MAX_ACTION_BODY_BYTES) {
        fail(new BodyTooLargeError("Request body exceeds 64 KB."));
        req.resume();
        return;
      }
      chunks.push(buffer);
    });
    req.on("end", () => {
      if (settled) {
        return;
      }
      const raw = Buffer.concat(chunks).toString("utf8").trim();
      if (!raw) {
        settled = true;
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (!isDict(parsed)) {
          throw new Error("JSON body must be an object.");
        }
        settled = true;
        resolve(parsed);
      } catch {
        fail(new InvalidJsonError("Invalid JSON body."));
      }
    });
    req.on("error", (error) => fail(error));
  });
}

export class CockpitHttpBridge {
  readonly jobManager: JobManager;
  readonly contextMonitor: ContextMonitor;
  readonly stateDir: string;
  readonly pluginRoot: string;
  readonly env: Record<string, string | undefined>;
  readonly config: CockpitApiConfig;
  readonly apiFile: string;

  private server: http.Server | null = null;
  private token = "";
  private runtimeInfo: CockpitApiRuntimeInfo | null = null;
  private starting: Promise<CockpitApiRuntimeInfo | null> | null = null;

  constructor(
    managerOrOptions: JobManager | CockpitBridgeOptions,
    monitor?: ContextMonitor | null,
    options?: CockpitBridgeOptions,
  ) {
    let opts: CockpitBridgeOptions;
    let manager: JobManager | undefined;
    let contextMonitor: ContextMonitor | undefined;
    if (typeof (managerOrOptions as JobManager)?.getDashboardState === "function") {
      manager = managerOrOptions as JobManager;
      contextMonitor = monitor ?? undefined;
      opts = options ?? {};
    } else {
      opts = managerOrOptions as CockpitBridgeOptions;
      manager = opts.jobManager;
      contextMonitor = opts.contextMonitor;
    }
    if (!manager) {
      throw new Error("CockpitHttpBridge requires a JobManager.");
    }
    this.jobManager = manager;
    this.stateDir = safeRealpath(opts.stateDir ?? manager.stateDir);
    this.contextMonitor =
      contextMonitor ?? new ContextMonitor({ stateDir: this.stateDir });
    this.pluginRoot = path.resolve(opts.pluginRoot ?? manager.pluginRoot ?? PLUGIN_ROOT);
    this.env = opts.env ?? (process.env as Record<string, string | undefined>);
    this.config = resolveCockpitApiConfig(this.stateDir, this.env);
    this.apiFile = path.join(this.stateDir, "cockpit-api.json");
  }

  get enabled(): boolean {
    return this.config.enabled;
  }

  get info(): CockpitApiRuntimeInfo | null {
    return this.runtimeInfo;
  }

  /** Start only when opt-in is enabled; otherwise this is a no-op. */
  start(): Promise<CockpitApiRuntimeInfo | null> {
    if (!this.enabled) {
      return Promise.resolve(null);
    }
    if (this.runtimeInfo !== null) {
      return Promise.resolve(this.runtimeInfo);
    }
    if (this.starting !== null) {
      return this.starting;
    }
    this.starting = this.startEnabled();
    return this.starting;
  }

  private async startEnabled(): Promise<CockpitApiRuntimeInfo | null> {
    this.token = crypto.randomBytes(32).toString("hex");
    // A previous hard-killed process can leave a stale discovery file. Remove it
    // only when its PID is no longer alive; never touch a live bridge's record.
    try {
      const previous = JSON.parse(fs.readFileSync(this.apiFile, "utf8"));
      const pid = Number(previous?.pid);
      let alive = false;
      if (Number.isInteger(pid) && pid > 0) {
        try {
          process.kill(pid, 0);
          alive = true;
        } catch (error) {
          alive = (error as NodeJS.ErrnoException).code === "EPERM";
        }
      }
      if (!alive) {
        fs.unlinkSync(this.apiFile);
      }
    } catch {
      // No stale record, or it cannot be inspected; the atomic write follows.
    }
    const server = http.createServer((req, res) => {
      void this.handleRequest(req, res).catch((error: unknown) => {
        if (!res.headersSent) {
          this.sendJson(req, res, 500, {
            ok: false,
            error: error instanceof Error ? error.message : String(error),
          });
        } else {
          res.end();
        }
      });
    });
    this.server = server;

    try {
      await new Promise<void>((resolve, reject) => {
        const onError = (error: Error): void => {
          server.off("listening", onListening);
          reject(error);
        };
        const onListening = (): void => {
          server.off("error", onError);
          resolve();
        };
        server.once("error", onError);
        server.once("listening", onListening);
        server.listen(this.config.port, "127.0.0.1");
      });
      const address = server.address();
      if (address === null || typeof address === "string") {
        throw new Error("Cockpit bridge did not receive a TCP address.");
      }
      const runtime: CockpitApiRuntimeInfo = {
        url: `http://127.0.0.1:${address.port}`,
        port: address.port,
        token: this.token,
        pid: process.pid,
        started_at: new Date().toISOString(),
      };
      fs.mkdirSync(this.stateDir, { recursive: true });
      this.writeApiFile(runtime);
      this.runtimeInfo = runtime;
      return runtime;
    } catch (error) {
      this.server = null;
      try {
        server.close();
      } catch {
        // ignore
      }
      throw error;
    } finally {
      this.starting = null;
    }
  }

  private writeApiFile(runtime: CockpitApiRuntimeInfo): void {
    const tempPath = path.join(
      this.stateDir,
      `.cockpit-api.json.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString("hex")}.tmp`,
    );
    const payload =
      JSON.stringify(
        {
          url: runtime.url,
          port: runtime.port,
          token: runtime.token,
          pid: runtime.pid,
          started_at: runtime.started_at,
        },
        null,
        2,
      ) + "\n";
    try {
      fs.writeFileSync(tempPath, payload, { encoding: "utf8", mode: 0o600 });
      fs.renameSync(tempPath, this.apiFile);
      fs.chmodSync(this.apiFile, 0o600);
    } catch (error) {
      try {
        fs.unlinkSync(tempPath);
      } catch {
        // best effort
      }
      throw error;
    }
  }

  async stop(): Promise<void> {
    const server = this.server;
    this.server = null;
    this.runtimeInfo = null;
    this.starting = null;
    if (server !== null) {
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections?.();
      });
    }
    try {
      const current = JSON.parse(fs.readFileSync(this.apiFile, "utf8"));
      if (
        isDict(current) &&
        (current.token === this.token || Number(current.pid) === process.pid)
      ) {
        fs.unlinkSync(this.apiFile);
      }
    } catch {
      // Missing or foreign file: leave it alone.
    }
  }

  private applyCors(req: http.IncomingMessage, res: http.ServerResponse): void {
    const origin = req.headers.origin;
    res.setHeader("Vary", "Origin");
    if (typeof origin === "string" && originAllowed(origin, this.config.allow_null_origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
    }
  }

  private sendJson(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    status: number,
    body: Dict,
  ): void {
    if (res.headersSent) {
      res.end();
      return;
    }
    this.applyCors(req, res);
    const payload = JSON.stringify(body);
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Length", Buffer.byteLength(payload));
    res.end(payload);
  }

  private sendUnauthorized(req: http.IncomingMessage, res: http.ServerResponse): void {
    if (!res.headersSent) {
      res.setHeader("WWW-Authenticate", "Bearer");
    }
    this.sendJson(req, res, 401, { ok: false, error: "Unauthorized" });
  }

  private async handleRequest(
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ): Promise<void> {
    let url: URL;
    try {
      url = new URL(req.url ?? "/", "http://127.0.0.1");
    } catch {
      this.sendJson(req, res, 400, { ok: false, error: "Invalid URL" });
      return;
    }
    const pathname = url.pathname;
    const protectedPath = pathname.startsWith("/api/") || pathname === "/widget.js";
    // CORS preflights never carry credentials (the browser strips them), so they
    // must be answered before the bearer check or every cross-origin fetch from
    // a loopback page fails with a 401. The preflight only echoes an allowed
    // loopback origin and grants no data access.
    if (req.method === "OPTIONS" && protectedPath) {
      this.applyCors(req, res);
      res.statusCode = 204;
      res.end();
      return;
    }
    if (protectedPath && !tokensEqual(this.token, bearerToken(req.headers.authorization))) {
      this.sendUnauthorized(req, res);
      return;
    }

    if (pathname === "/widget.js" && req.method === "GET") {
      await this.serveWidget(req, res);
      return;
    }
    if (pathname === "/api/health" && req.method === "GET") {
      this.sendJson(req, res, 200, {
        ok: true,
        version: SERVER_VERSION,
        package_id: PACKAGE_ID,
      });
      return;
    }
    if (pathname === "/api/state" && req.method === "GET") {
      const state = buildCockpitState(this.jobManager, this.contextMonitor, {
        projectRoot: url.searchParams.get("project_root"),
        batchId: url.searchParams.get("batch_id"),
        window: url.searchParams.get("window"),
        conversationId: url.searchParams.get("conversation_id"),
        scope: url.searchParams.get("scope") === "project" ? "project" : "session",
        limit: validLimit(url.searchParams.get("limit")) ?? undefined,
      });
      this.sendJson(req, res, 200, state);
      return;
    }
    if (pathname === "/api/action" && req.method === "POST") {
      await this.handleAction(req, res);
      return;
    }
    this.sendJson(req, res, 404, { ok: false, error: "Not found" });
  }

  private async serveWidget(
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ): Promise<void> {
    const widgetPath = path.join(this.pluginRoot, ...WIDGET_RELATIVE_PATH);
    try {
      const stat = fs.statSync(widgetPath);
      if (!stat.isFile()) {
        this.sendJson(req, res, 404, { ok: false, error: "Not found" });
        return;
      }
      const payload = await fs.promises.readFile(widgetPath);
      this.applyCors(req, res);
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/javascript; charset=utf-8");
      res.setHeader("Content-Length", payload.length);
      res.end(payload);
    } catch {
      this.sendJson(req, res, 404, { ok: false, error: "Not found" });
    }
  }

  private stateOptions(body: Dict): BuildCockpitStateOptions {
    return {
      projectRoot: body.project_root ?? body.projectRoot ?? null,
      batchId: body.batch_id ?? body.batchId ?? null,
      window: body.window ?? null,
      conversationId: body.conversation_id ?? body.conversationId ?? null,
      scope: body.scope === "project" ? "project" : "session",
      limit: validLimit(body.limit) ?? undefined,
      selectedJobId: body.selected_job_id ?? body.selectedJobId ?? null,
    };
  }

  private async handleAction(
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ): Promise<void> {
    let body: Dict;
    try {
      body = await readJsonBody(req);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        this.sendJson(req, res, 413, { ok: false, error: error.message });
        return;
      }
      if (error instanceof InvalidJsonError) {
        this.sendJson(req, res, 400, { ok: false, error: error.message });
        return;
      }
      this.sendJson(req, res, 400, { ok: false, error: "Unable to read request body" });
      return;
    }

    const action = asString(body.action).trim();
    try {
      let result: Dict | string | null | ExecutorCapability[] = null;
      if (action === "set_granularity") {
        result = this.jobManager.setDelegationGranularity(asString(body.granularity));
      } else if (action === "cancel") {
        const jobId = asString(body.job_id);
        if (!jobId) {
          throw new Error("job_id is required for cancel.");
        }
        result = this.jobManager.manageJob("cancel", jobId);
      } else if (action === "get_details") {
        const jobId = asString(body.job_id);
        if (!jobId) {
          throw new Error("job_id is required for get_details.");
        }
        result = this.jobManager.getTaskDetails(jobId, {
          includeDiff: Boolean(body.include_diff ?? false),
          diffMaxLines: asInt(body.diff_max_lines, 250),
          logTailLines: asInt(body.log_tail_lines, 80),
        });
      } else if (
        action === "update_settings" ||
        action === "update_monitor_settings" ||
        action === "reset_settings"
      ) {
        if ("reset" in body && typeof body.reset !== "boolean") {
          throw new Error("reset must be a boolean.");
        }
        const wantsReset =
          action === "reset_settings" ||
          body.reset === true ||
          (isDict(body.settings) && body.settings.reset === true);
        if (!wantsReset && !isDict(body.settings)) {
          throw new Error("settings must be an object.");
        }
        if (wantsReset) {
          resetUnifiedSettings(this.jobManager.stateDir, {
            env: this.jobManager.environment(),
            pluginRoot: this.pluginRoot,
          });
          result = this.contextMonitor.loadSettings();
        } else {
          result = this.contextMonitor.updateSettings(body.settings);
        }
        // A sidebar-title toggle (or a reset that clears it) must take effect
        // immediately; pass the bridge's manager env, not bare process.env.
        if (wantsReset || (isDict(body.settings) && "sidebar_title_status" in body.settings)) {
          void syncAllSidebarTitles(this.jobManager.stateDir, {
            env: this.jobManager.environment(),
          }).catch(() => undefined);
        }
      } else if (action === "probe_executors") {
        const capabilities = await probeEnvironmentCapabilitiesAsync({
          forceRefresh: true,
          env: this.jobManager.environment(),
          stateDir: this.jobManager.stateDir,
          pluginRoot: this.jobManager.pluginRoot,
          defaultExecutor: this.jobManager.getDefaultExecutor(),
        });
        const executors = capabilities.executors ?? [];
        result = executors;
        const state = buildCockpitState(
          this.jobManager,
          this.contextMonitor,
          this.stateOptions(body),
        );
        state.executors = executors;
        state.capabilities = capabilities;
        this.sendJson(req, res, 200, {
          ok: true,
          action,
          result,
          executors: result,
          capabilities,
          state,
        });
        return;
      } else if (action === "dismiss_attention") {
        const jobId = asString(body.job_id ?? body.jobId);
        if (!jobId) {
          throw new Error("job_id is required for dismiss_attention.");
        }
        result = dismissAttention(this.jobManager.stateDir, {
          jobId,
          nodeId: asString(body.node_id ?? body.nodeId) || null,
          conversationId:
            asString(body.conversation_id ?? body.conversationId) ||
            this.jobManager.boundConversationId(),
          dismissedAt: this.jobManager.now(),
        });
      } else if (action === "refresh") {
        result = null;
      } else {
        this.sendJson(req, res, 400, {
          ok: false,
          error: `Unknown action: ${action || "(missing)"}`,
        });
        return;
      }
      const state = buildCockpitState(
        this.jobManager,
        this.contextMonitor,
        this.stateOptions(body),
      );
      this.sendJson(req, res, 200, {
        ok: true,
        action,
        ...(action === "update_settings" ||
        action === "update_monitor_settings" ||
        action === "reset_settings"
          ? {
              settings: state.settings,
              reset:
                action === "reset_settings" ||
                body.reset === true ||
                (isDict(body.settings) && body.settings.reset === true),
            }
          : {}),
        ...(action === "dismiss_attention" ? { dismissed: result } : {}),
        result,
        state,
      });
    } catch (error) {
      this.sendJson(req, res, 400, {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
        _isError: true,
      });
    }
  }
}

function validLimit(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  return Math.max(1, Math.min(Math.trunc(parsed), 200));
}
