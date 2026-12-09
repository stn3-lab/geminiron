/**
 * Cockpit wire-contract types.
 *
 * Pure declarations only: the normalized payload has exactly one definition, and
 * every consumer imports these shapes from here.
 */

import type { OrbModel } from "../../orbFamily";
import type { OrbState } from "../../orbs";
import type { OrbVendor } from "../../orbs";

export type CockpitLifecycle = "tripped" | "warn" | "running" | "done" | "idle";
export type CockpitGranularity = "coarse" | "balanced" | "fine";
export type CockpitTone = "run" | "pass" | "warn" | "fail" | "queued" | "verify";
export type CockpitReviewStatus = "none" | "pending" | "approved" | "rejected";
export type CockpitUsageWindow = "5h" | "reset";
/** Top-level live brain signal shared by the orb, graph and gating UI. */
export type CockpitBrainState = "idle" | "working" | "warning" | "error";

export interface CockpitBrainHealthSummary {
  context_used_pct: number;
  context_warn_pct: number;
  context_critical_pct: number;
  cache_ttl_alert: boolean;
  cache_ttl_warning_enabled: boolean;
  active_subagents: number;
  attention_open_count: number;
  pending_completions_count: number;
}

export interface CockpitBrain {
  state: CockpitBrainState;
  /** Backend-compatible snake_case flag (the payload emits `brain_active`). */
  brain_active: boolean;
  brainActive: boolean;
  subagent_active: boolean;
  subagentActive: boolean;
  active_subagents: number;
  activeSubagents: number;
  source: string;
  reason: string | null;
  /** Independent cache-TTL hint; never drives `state` or the orb color. */
  cache_ttl_alert: boolean;
  health_summary: CockpitBrainHealthSummary;
}

export type CockpitFailureCode =
  | "timed_out"
  | "idle_timeout"
  | "loop_guard"
  | "failed"
  | "cancelled"
  | null;

export interface CockpitFailureDiagnostics {
  failure_code: CockpitFailureCode;
  failure_duration_sec: number | null;
  failure_touched_files: boolean;
  failure_detail: string | null;
}

export interface CockpitFile {
  path: string;
  additions: number;
  deletions: number;
  outside: boolean;
}

export interface CockpitReview {
  status: CockpitReviewStatus;
  summary: string;
  implementer: string;
  reviewer: string;
  /** True only when the backend recorded a genuinely cross-engine review. */
  crossReviewed: boolean;
}

export interface CockpitRecentSession {
  conversationId: string;
  title: string;
  updatedAt: number;
  jobCount: number;
  active: boolean;
  /** Project that owns the conversation; used for the cross-project tag. */
  projectRoot: string;
  projectName: string;
}

export interface CockpitSession {
  conversationId: string;
  title: string;
  scoped: boolean;
  source:
    | "explicit"
    | "host"
    | "hook_active"
    | "monitor"
    | "bound"
    | "unbound"
    | "none";
  /** True only for an explicit/host-pinned session; inferred ids stay false. */
  pinned: boolean;
  /**
   * True while a manually opened (`+` menu) panel has no owning conversation.
   * The panel then paints a "waiting to bind" card instead of another
   * session's scorecard / Star Map / Git Graph.
   */
  unbound: boolean;
  /** Epoch seconds when the manual open happened (drives `unbound_since`). */
  openedAt: number | null;
  recentSessions: CockpitRecentSession[];
}

export interface CockpitPendingCompletion {
  id: string;
  jobId: string;
  title: string;
  executor: string;
  completedAt: number | null;
  wakeDeferredAt: number | null;
}

export interface CockpitAttention {
  active: boolean;
  code: string;
  sourceJobId: string;
  resolved: boolean;
  resolvedBy: string;
  resolvedByJobId: string;
  resolvedAt: number | null;
}

export interface CockpitExecutorStatus {
  name: string;
  available: boolean;
  path: string;
  version: string;
  isDefault: boolean;
}

export interface CockpitComparisonMain {
  totalTokens: number;
  cachedTokens: number;
  uncachedInputTokens: number;
  outputTokens: number;
  cacheHitRate: number | null;
  calls: number;
  hasData: boolean;
}

export interface CockpitComparisonSubagents {
  totalTokens: number;
  cachedTokens: number;
  uncachedInputTokens: number;
  outputTokens: number;
  cacheHitRate: number | null;
  jobCount: number;
  toolCalls: number;
  hasData: boolean;
}

export interface CockpitSessionComparison {
  main: CockpitComparisonMain;
  subagents: CockpitComparisonSubagents;
}

export interface CockpitSessionScorecardExecutor {
  tasks: number;
  tokens: number;
  tokenShare: number;
}

export interface CockpitSessionScorecard {
  tasksTotal: number;
  tasksCompleted: number;
  tasksRunning: number;
  tasksFailed: number;
  subagentTokensTotal: number;
  subagentCachedTokens: number;
  subagentCacheHitRate: number;
  subagentToolCalls: number;
  subagentWallMs: number;
  byExecutor: {
    dsh: CockpitSessionScorecardExecutor;
    claude: CockpitSessionScorecardExecutor;
    codex: CockpitSessionScorecardExecutor;
  };
  brainContextTokens: number;
  brainContextLimit: number;
  brainUsedPct: number;
  offloadRatio: number;
  offloadRatioBasis: string;
  estimatedBrainTokensSaved: number;
  estimatedBrainTokensSavedBasis: string;
  pendingCompletionsCount: number;
  /** Equal-scale main-session vs subagent token/cache comparison. */
  comparison: CockpitSessionComparison;
}

/** One round of a resume/retry chain folded into a single topology node. */
export interface CockpitAttempt extends CockpitFailureDiagnostics {
  jobId: string;
  /** 0-based position of this round in the chain (backend `attempt_index`). */
  attemptIndex: number;
  status: string;
  tone: CockpitTone;
  pill: string;
  orbState: OrbState;
  vendor: OrbVendor;
  provider: OrbModel;
  model: string;
  elapsedSec: number;
  startedAt: number | null;
  finishedAt: number | null;
  activity: string;
  summary: string;
  diffStat: string;
  review: CockpitReview | null;
  files: CockpitFile[];
  logTail: string[];
  tokens: number;
  cacheHit: number | null;
}

export interface CockpitNode extends CockpitFailureDiagnostics {
  id: string;
  title: string;
  subtitle: string;
  vendor: OrbVendor;
  /** Normalized model vendor: anthropic | openai | google | deepseek. */
  provider: OrbModel;
  /** Resolved model id shown in the tooltip and node card. */
  model: string;
  orbState: OrbState;
  tone: CockpitTone;
  pill: string;
  col: 0 | 1 | 2;
  row: number;
  jobId: string;
  status: string;
  diffStat: string;
  elapsedSec: number;
  tokens: number;
  cacheHit: number | null;
  /** Total rounds in this resume/retry chain (1 for a normal job). */
  attemptCount: number;
  /** Chronological rounds; the last entry is the latest attempt. */
  attempts: CockpitAttempt[];
  activity: string;
  note: string;
  review: CockpitReview | null;
  files: CockpitFile[];
  logTail: string[];
  summary: string;
  /** Resolved working directory for native file links. */
  effectiveCwd: string;
  projectRoot: string;
  attention: CockpitAttention;
  /** Direct upstream task ids preserved from the backend lineage. */
  dependsOn: string[];
  /** Epoch seconds (or ISO parsed to seconds); used to order the Git Graph. */
  createdAt: number | null;
  startedAt: number | null;
  finishedAt: number | null;
  /** Alias of `finishedAt` matching the backend `ended_at` field. */
  endedAt: number | null;
  batchId: string;
}

export interface CockpitEdge {
  from: string;
  to: string;
  tone: CockpitTone;
}

export interface CockpitTurn {
  hit: number;
  gapSec: number | null;
  newTokens: number;
  cold: boolean;
  expected: boolean;
  label: string;
}

export type CockpitSegmentKey = "system" | "tools" | "mcp" | "rules" | "history";

export interface CockpitSegment {
  key: CockpitSegmentKey;
  label: string;
  pct: number;
  tokens: number;
}

export interface CockpitContext {
  conversationId: string;
  hasData: boolean;
  tokens: number;
  windowLimit: number;
  usedPct: number;
  warnLine: number;
  reservePct: number;
  cacheHit: number | null;
  cacheDrop: boolean;
  latestColdStart: boolean;
  ttlRisk: boolean;
  ttlLeftSec: number;
  idleSec: number | null;
  segments: CockpitSegment[];
  turns: CockpitTurn[];
  turnSource: "session" | "executors" | "none";
  compactAt: number | null;
  compactionCount: number;
  settings: Record<string, unknown>;
  /** Raw telemetry conserved for the Brain Context Popover. */
  totalUsedTokens: number;
  buckets: CockpitContextBucket[];
  turnSummary: Record<string, unknown>;
  ttlWarningEnabled: boolean;
  ttlWindowSec: number;
  ttlRemainingSec: number;
  warnPct: number;
  criticalPct: number;
  activeProjectRoot: string;
  sessionUsage: CockpitComparisonMain;
  mainSessionUsage: CockpitComparisonMain;
}

export interface CockpitContextBucket {
  key: string;
  label: string;
  tokens: number;
  pct: number;
  kind: string;
}

export interface CockpitEnvOverrides {
  /** Env var name that currently locks the granularity control. */
  delegationGranularity?: string;
  /** Env var name that currently locks the default-executor control. */
  defaultExecutor?: string;
  /** Env var name that currently locks the strict-delegation guard. */
  strictDelegate?: string;
  /** Env var name that currently locks the poll guard. */
  pollGuardEnabled?: string;
  /** Env var name that currently locks the sidebar-title-status control. */
  sidebarTitleStatus?: string;
}

export interface CockpitUiSettings {
  delegationGranularity: CockpitGranularity;
  defaultExecutor: string;
  /** Hook guard: deny direct AGY code edits while delegating (default true). */
  strictDelegate: boolean;
  /** Hook guard: block raw executor log reads and poll loops (default true). */
  pollGuardEnabled: boolean;
  contextWarnPct: number;
  contextCriticalPct: number;
  ttlWarningEnabled: boolean;
  ttlWarningMinutes: number;
  language: "auto" | "zh" | "en";
  theme: "auto" | "light" | "dark";
  /** Developer Tools gate for Trajectory/Statistics; defaults to false. */
  developerToolsEnabled: boolean;
  /** Live job-status prefix on left-sidebar conversation titles; default true. */
  sidebarTitleStatus: boolean;
  /** Explicit read-only env overrides, so settings controls can lock visibly. */
  envOverrides: CockpitEnvOverrides;
}

/** Result returned by `updateSettings`, consumed without any extra refresh. */
export interface CockpitSettingsSaveResult {
  settings?: Partial<CockpitUiSettings>;
  state?: CockpitState | null;
}

export interface CockpitLedger {
  brainTokens: number | null;
  brainTurns: number | null;
  localTokens: number;
  localTurns: number;
  localCost: number | null;
  offloadPct: number | null;
  savedTokens: number | null;
  savedNote: string;
}

export interface CockpitUsageBucket {
  tokens: number;
  cost: number | null;
  inputTokens?: number;
  outputTokens?: number;
  cacheHitRate?: number | null;
  coldStartCount?: number;
  localTokens?: number;
  localCost?: number | null;
  totalJobs?: number;
}

export interface CockpitUsage {
  fiveHour: CockpitUsageBucket;
  sinceReset: CockpitUsageBucket;
}

export interface CockpitHotspot {
  jobId: string;
  danger: boolean;
  text: string;
  title: string;
}

export interface CockpitCapabilities {
  dsh: boolean;
  claude: boolean;
  codex: boolean;
  agentapi: boolean;
}

export interface CockpitState {
  lifecycle: CockpitLifecycle;
  pulseText: string;
  pulseTip: string;
  granularity: CockpitGranularity;
  projectName: string;
  progress: string;
  capabilities: CockpitCapabilities;
  nodes: CockpitNode[];
  edges: CockpitEdge[];
  hotspot: CockpitHotspot | null;
  context: CockpitContext;
  ledger: CockpitLedger;
  usage: CockpitUsage;
  degraded: boolean;
  session: CockpitSession;
  pendingCompletions: CockpitPendingCompletion[];
  pendingCompletionsCount: number;
  scorecard: CockpitSessionScorecard;
  /** Live brain priority signal (idle/working/warning/error). */
  brain: CockpitBrain;
  /** Unified Phase 2 settings + executor probe + attention summary. */
  settings: CockpitUiSettings;
  executors: CockpitExecutorStatus[];
  attentionOpenCount: number;
  projectRoot: string;
}

export interface CockpitJobDetails {
  summary?: string;
  stdout_tail?: string;
  stderr_tail?: string;
  changed_files?: string[];
}

/** Actions the cockpit can perform without spending a brain turn. */
export interface CockpitAdapter {
  fetchState(): Promise<CockpitState | null>;
  setGranularity(g: CockpitGranularity): Promise<void>;
  cancelJob(jobId: string): Promise<void>;
  getJobDetails(jobId: string): Promise<CockpitJobDetails | null>;
  updateMonitorSettings(patch: Record<string, unknown>): Promise<void>;
  /** Forward deferred completions to the brain / dismiss them (0-Token actions). */
  reportPending?(ids: readonly string[]): Promise<void>;
  dismissPending?(ids: readonly string[]): Promise<void>;
  openFileDiff?(path: string): Promise<void>;
  /** Open a changed file in the host's native auxiliary pane. */
  openFile?(path: string, cwd?: string | null): Promise<void>;
  /** Persist a partial unified settings patch (`update_settings`). */
  updateSettings?(patch: Record<string, unknown>): Promise<CockpitSettingsSaveResult | void>;
  /** Restore every non-env-locked default (`reset_settings`). */
  resetSettings?(): Promise<CockpitSettingsSaveResult | void>;
  /** Bypass the capability cache and refresh local agent status. */
  probeExecutors?(): Promise<CockpitExecutorStatus[]>;
  /** Dismiss an unresolved attention item (`dismiss_attention`). */
  dismissAttention?(jobId: string): Promise<void>;
  prefillOrSendPrompt?(text: string): Promise<void>;
  openFullPanel?(target: "agent_flow"): void;
}
