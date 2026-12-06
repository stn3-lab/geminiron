/**
 * GeminiIron Cockpit contract.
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
 * Everything downstream consumes only the normalized, user-facing shape below.
 * Internal Git plumbing (worktrees, branches, merges) never appears here.
 */

import { t } from "../i18n";
import { normalizeOrbState, vendorFrom } from "../orbs";
import type { OrbState, OrbVendor } from "../orbs";
import { normalizeProvider } from "../orbs";
import type { OrbModel } from "../orbFamily";
import {
  executorBadge,
  hasDispatchExecutor,
  normalizeExecutor,
} from "../executorRegistry";

export type CockpitLifecycle = "tripped" | "warn" | "running" | "done" | "idle";
export type CockpitGranularity = "coarse" | "balanced" | "fine";
export type CockpitTone = "run" | "pass" | "warn" | "fail" | "queued" | "verify";
export type CockpitGateStatus = "pass" | "fail" | "warn" | "pending" | "missing";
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

export interface CockpitGate {
  key: string;
  /** Backend check identifier (`tests`, `typecheck`, `build`, `lint`, `diff_scope`). */
  name?: string;
  label: string;
  status: CockpitGateStatus;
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
  gateStatus: CockpitGateStatus;
  diffStat: string;
  gates: CockpitGate[];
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
  gateStatus: CockpitGateStatus;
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
  gates: CockpitGate[];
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

/** Calm standalone-mode hint when no external executor CLI is available. */
export function standaloneReadinessHint(
  state: Pick<CockpitState, "lifecycle" | "capabilities">,
): string | null {
  if (state.lifecycle !== "idle") return null;
  return hasDispatchExecutor(state.capabilities)
    ? null
    : t("cockpit.standalone");
}

/** Clearer takeover copy shared by the quick action and node cards. */
export const TAKEOVER_LABEL = t("cockpit.takeoverLabel");
export const TAKEOVER_TITLE = t("cockpit.takeoverTitle");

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

/* ------------------------------------------------------------------ *
 * Defensive readers
 * ------------------------------------------------------------------ */

type Json = Record<string, unknown>;

function rec(value: unknown): Json {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Json) : {};
}

function arr(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function pick(source: Json, ...keys: string[]): unknown {
  for (const key of keys) {
    if (source[key] !== undefined && source[key] !== null) return source[key];
  }
  return undefined;
}

function str(value: unknown, fallback = ""): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return fallback;
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/** Epoch-seconds timestamp: numbers pass through, ISO strings parse to seconds. */
function stamp(value: unknown): number | null {
  const numeric = num(value);
  if (numeric !== null) return numeric;
  if (typeof value === "string" && value.trim()) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed / 1000;
  }
  return null;
}

function bool(value: unknown, fallback = false): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const normalized = value.trim();
    if (!normalized) return fallback;
    return /^(1|true|yes|on)$/i.test(normalized);
  }
  return fallback;
}

/** Accept 0..1 fractions or 0..100 percentages; always return 0..100. */
function pct(value: unknown): number | null {
  const raw = num(value);
  if (raw === null) return null;
  return raw > 0 && raw <= 1 ? raw * 100 : raw;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Accept an already-percentage 0..100 value without rescaling; clamp to 0..100. */
function pct100(value: unknown): number | null {
  const raw = num(value);
  return raw === null ? null : clamp(raw, 0, 100);
}

/**
 * The backend persists `critical >= warn + 5` within [40, 98]. Mirror that
 * exact invariant here so a partial payload can never display (or send) a
 * value that silently jumps on the next authoritative read.
 */
export const CONTEXT_WARN_MIN = 30;
export const CONTEXT_WARN_MAX = 90;
export const CONTEXT_CRITICAL_MIN = 40;
export const CONTEXT_CRITICAL_MAX = 98;
export const CONTEXT_THRESHOLD_GAP = 5;

export function clampContextThresholds(
  warnValue: number,
  criticalValue: number,
): { warn: number; critical: number } {
  const warn = clamp(
    Math.trunc(Number.isFinite(warnValue) ? warnValue : 60),
    CONTEXT_WARN_MIN,
    CONTEXT_WARN_MAX,
  );
  const minimum = Math.min(
    CONTEXT_CRITICAL_MAX,
    Math.max(CONTEXT_CRITICAL_MIN, warn + CONTEXT_THRESHOLD_GAP),
  );
  const critical = clamp(
    Math.trunc(Number.isFinite(criticalValue) ? criticalValue : CONTEXT_CRITICAL_MAX),
    minimum,
    CONTEXT_CRITICAL_MAX,
  );
  return { warn, critical };
}

function firstText(...values: unknown[]): string {
  for (const value of values) {
    const text = str(value);
    if (text) return text;
  }
  return "";
}

function normalizeGranularity(value: unknown): CockpitGranularity {
  const raw = str(value).toLowerCase();
  if (raw === "coarse" || raw === "细" || raw === "粗") return raw === "细" ? "fine" : "coarse";
  if (raw === "fine") return "fine";
  return "balanced";
}

export function normalizeFailureCode(value: unknown): CockpitFailureCode {
  const raw = str(value).toLowerCase();
  if (raw === "timed_out" || raw === "timeout") return "timed_out";
  if (raw === "idle_timeout" || raw === "idle") return "idle_timeout";
  if (raw === "loop_guard" || raw === "loop" || raw === "tripped") return "loop_guard";
  if (raw === "cancelled" || raw === "canceled" || raw === "cancel") return "cancelled";
  if (raw === "failed" || raw === "failure" || raw === "error") return "failed";
  return null;
}

function normalizeLifecycle(value: unknown): CockpitLifecycle | null {
  const raw = str(value).toLowerCase();
  if (raw === "tripped" || raw === "trip" || raw === "fault" || raw === "p0") return "tripped";
  if (raw === "warn" || raw === "warning" || raw === "stalled" || raw === "p1") return "warn";
  if (raw === "running" || raw === "busy" || raw === "p2") return "running";
  if (raw === "done" || raw === "ready" || raw === "complete" || raw === "p3") return "done";
  if (raw === "idle" || raw === "quiet" || raw === "p4") return "idle";
  return null;
}

function formatCompact(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  if (total >= 3600) return `${Math.floor(total / 3600)}h${Math.floor((total % 3600) / 60)}m`;
  if (total >= 60) return `${Math.floor(total / 60)}m${String(total % 60).padStart(2, "0")}s`;
  return `${total}s`;
}

/* ------------------------------------------------------------------ *
 * Job normalization (accepts normalized `Job` and raw snake_case records)
 * ------------------------------------------------------------------ */

interface JobCheck {
  name: string;
  label: string;
  status: string;
  detail: string;
}

interface JobView {
  id: string;
  parentJobId: string;
  rootJobId: string;
  attemptCount: number;
  attemptIndex: number | null;
  dependsOn: string[];
  title: string;
  batchId: string;
  executor: string;
  vendor: OrbVendor;
  modelProvider: string;
  model: string;
  status: string;
  stage: string;
  orbState: OrbState | null;
  loopHealth: string;
  idleSec: number;
  idleState: string;
  summary: string;
  activity: string;
  startedAt: number | null;
  finishedAt: number | null;
  checks: JobCheck[];
  gateStatus: string;
  diffStat: string;
  elapsedSec: number;
  exitCode: number | null;
  diffScope: { filesChanged: number; insertions: number; deletions: number; outside: string[] } | null;
  review: { status: string; crossReviewed: boolean; reviewer: string; summary: string } | null;
  files: CockpitFile[];
  logTail: string[];
  tokens: number;
  netNewInput: number;
  cachedTokens: number;
  inputTokens: number;
  toolCalls: number;
  turns: number;
  cost: number | null;
  cacheHit: number | null;
  effectiveCwd: string;
  projectRoot: string;
  failureCode: CockpitFailureCode;
  failureDurationSec: number | null;
  failureTouchedFiles: boolean;
  failureDetail: string | null;
}

const RUNNING_STATUSES = /running|active|executing|working|in_progress|in-progress|started|queued|pending|dispatching/;

function readChecks(value: unknown): JobCheck[] {
  return arr(value)
    .map((entry) => {
      const check = rec(entry);
      const label = firstText(pick(check, "label", "title", "name", "key", "id"));
      if (!label) return null;
      return {
        name: firstText(pick(check, "name", "key", "id"), label),
        label,
        status: str(pick(check, "status", "state"), "unknown").toLowerCase(),
        detail: firstText(pick(check, "detail", "message", "reason", "note")),
      };
    })
    .filter((check): check is JobCheck => check !== null);
}

/** Git status prefixes such as ` M `, `?? `, `A  ` that `git status --porcelain` emits. */
const GIT_STATUS_PREFIX = /^[\sMADRCU?!]{1,3}\s+/;

function normalizeFileEntry(entry: unknown): { path: string; additions: number; deletions: number; outside: boolean } | null {
  if (typeof entry === "string") {
    let path = entry.trim();
    if (!path) return null;
    path = path.replace(GIT_STATUS_PREFIX, "").trim();
    // Renames arrive as `old -> new`; the UI should reveal the final path.
    const arrow = path.includes(" -> ") ? path.split(" -> ").pop() ?? path : path;
    path = cleanStatPath(arrow.replace(/^"|"$/g, "").trim());
    return path ? { path, additions: 0, deletions: 0, outside: false } : null;
  }
  const file = rec(entry);
  const path = cleanStatPath(firstText(pick(file, "path", "file", "name")));
  if (!path) return null;
  return {
    path,
    additions: Math.max(0, num(pick(file, "additions", "added", "add", "insertions")) ?? 0),
    deletions: Math.max(0, num(pick(file, "deletions", "deleted", "del", "removed")) ?? 0),
    outside: bool(pick(file, "outside", "outside_allowed_paths")),
  };
}

function readFiles(
  value: unknown,
  outside: readonly string[],
  stats?: ReadonlyMap<string, { additions: number; deletions: number }>,
): CockpitFile[] {
  return arr(value)
    .map((entry) => {
      const file = normalizeFileEntry(entry);
      if (!file) return null;
      file.outside = file.outside || outside.includes(file.path);
      const stat = stats?.get(file.path);
      // String entries (git status lines) carry no counts; fill from numstat.
      if (stat && file.additions === 0 && file.deletions === 0) {
        file.additions = Math.max(0, stat.additions);
        file.deletions = Math.max(0, stat.deletions);
      }
      return file;
    })
    .filter((file): file is CockpitFile => file !== null);
}

/** Collapse rename notation (`old => new`, `dir/{a => b}/f`) to the new path. */
function cleanStatPath(rawPath: string): string {
  let value = rawPath.trim().replace(/^"|"$/g, "");
  if (value.includes(" => ")) {
    value = value.replace(/\{([^{}]*) => ([^{}]*)\}/g, "$2");
    if (value.includes(" => ")) value = value.split(" => ").pop() ?? value;
  }
  return value.trim();
}

/**
 * Per-file additions/deletions from `changed_file_stats` (preferred) or parsed
 * from a `git diff --stat` body. This is what fixes the `+0 -0` chips.
 */
function readFileStats(job: Json, diffStat: string): Map<string, { additions: number; deletions: number }> {
  const stats = new Map<string, { additions: number; deletions: number }>();
  const raw = pick(job, "changed_file_stats", "changedFileStats", "file_stats", "fileStats");
  for (const entry of arr(raw)) {
    const file = rec(entry);
    const path = cleanStatPath(firstText(pick(file, "path", "file", "name")));
    if (!path) continue;
    stats.set(path, {
      additions: Math.max(0, num(pick(file, "additions", "added", "add", "insertions")) ?? 0),
      deletions: Math.max(0, num(pick(file, "deletions", "deleted", "del", "removed")) ?? 0),
    });
  }
  if (stats.size === 0 && diffStat) {
    for (const line of diffStat.split(/\r?\n/)) {
      // Example: ` src/app.ts | 12 +++++-----`
      const match = /^\s*(.+?)\s*\|\s*(\d+)\s*([+-]*)\s*$/.exec(line);
      if (!match) continue;
      const path = cleanStatPath(match[1]);
      if (!path || /^\d+\s+files?\s+changed/.test(path)) continue;
      const marks = match[3] ?? "";
      stats.set(path, {
        additions: (marks.match(/\+/g) ?? []).length,
        deletions: (marks.match(/-/g) ?? []).length,
      });
    }
  }
  return stats;
}

const BENIGN_SUCCESS_LOG: readonly RegExp[] = [
  /codex_core::tools::router:\s*error=unsupported call:?\s*update_plan/i,
  /codex_core::tools::router:\s*error=failed to parse function arguments/i,
  /\[claude-code:unrecognized_model\]/i,
];

/** Fold known self-healed CLI stderr noise from successful jobs. */
export function filterBenignLogLines(lines: readonly string[], succeeded: boolean): string[] {
  if (!succeeded) return [...lines];
  return lines.filter((line) => !BENIGN_SUCCESS_LOG.some((pattern) => pattern.test(line)));
}

function logLines(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((line) => str(line)).filter(Boolean).slice(-40);
  }
  const text = str(value);
  return text ? text.split(/\r?\n/).filter(Boolean).slice(-40) : [];
}

function readJob(value: unknown): JobView | null {
  const job = rec(value);
  const id = firstText(pick(job, "id", "job_id", "task_id", "subtask_id"));
  if (!id) return null;
  const status = str(pick(job, "status", "state"), "unknown").toLowerCase();
  const verification = rec(pick(job, "verification", "verification_gate"));
  const telemetry = rec(pick(job, "telemetry", "usage"));
  const logs = rec(job.logs);
  const diffScopeRaw = rec(pick(verification, "diff_scope", "diffScope"));
  const outside = arr(pick(diffScopeRaw, "outside_allowed_paths", "outsideAllowedPaths"))
    .map((path) => str(path))
    .filter(Boolean);
  const diffScopeFiles = num(pick(diffScopeRaw, "files_changed", "filesChanged"));
  const diffScope = diffScopeFiles !== null
    ? {
        filesChanged: diffScopeFiles,
        insertions: num(pick(diffScopeRaw, "insertions", "added")) ?? 0,
        deletions: num(pick(diffScopeRaw, "deletions", "deleted")) ?? 0,
        outside,
      }
    : null;
  const reviewRaw = rec(pick(verification, "review"));
  const reviewStatus = str(pick(reviewRaw, "status"), "not_required").toLowerCase();
  const idleSec = num(pick(job, "idle_sec", "idleSec")) ?? 0;
  const activity = firstText(
    pick(job, "activity_label", "activityLabel", "activity"),
    pick(job, "status_text", "statusText"),
  );
  const review = Object.keys(reviewRaw).length > 0
      ? {
          status: reviewStatus,
          crossReviewed: bool(pick(reviewRaw, "cross_reviewed", "crossReviewed")),
          reviewer: firstText(pick(reviewRaw, "reviewer_executor", "reviewerExecutor")),
          summary: firstText(pick(reviewRaw, "summary")),
        }
      : null;
  const baseFiles = readFiles(pick(job, "changed_files", "changedFiles", "files"), outside);
  const diffStat = firstText(pick(job, "diff_stat", "diffStat"));
  const fileStats = readFileStats(job, diffStat);
  const filesWithStats = readFiles(
    pick(job, "changed_files", "changedFiles", "files"),
    outside,
    fileStats,
  );
  // `changed_file_stats` may be the only file source in slim payloads. Keep
  // those files instead of dropping every chip just because changed_files is
  // absent (which used to surface as empty +0 -0 rows).
  const mergedFiles: CockpitFile[] = [...(filesWithStats.length ? filesWithStats : baseFiles)];
  for (const [path, stat] of fileStats) {
    const existing = mergedFiles.find((file) => file.path === path);
    if (existing) {
      if (existing.additions === 0 && existing.deletions === 0) {
        existing.additions = stat.additions;
        existing.deletions = stat.deletions;
      }
      continue;
    }
    mergedFiles.push({ path, additions: stat.additions, deletions: stat.deletions, outside: outside.includes(path) });
  }
  const exitCode = num(pick(job, "exit_code", "exitCode"));
  const succeeded = /(^|_)(done|completed|complete|success|succeeded)($|_)/.test(status) &&
    (exitCode === null || exitCode === 0);
  const rawLogTail = [
    ...logLines(pick(job, "stdout_tail", "stdoutTail")),
    ...logLines(logs.stdout),
    ...logLines(pick(job, "stderr_tail", "stderrTail")),
    ...logLines(logs.stderr),
  ].slice(-40);
  return {
    id,
    parentJobId: firstText(pick(job, "parent_job_id", "parentJobId", "parent_id", "parentId")),
    rootJobId: firstText(pick(job, "root_job_id", "rootJobId")),
    attemptCount: Math.max(1, num(pick(job, "attempt_count", "attemptCount")) ?? 1),
    attemptIndex: num(pick(job, "attempt_index", "attemptIndex")),
    dependsOn: arr(pick(job, "depends_on", "dependsOn", "dependencies"))
      .map((dependency) => {
        if (typeof dependency === "string") return dependency;
        return firstText(pick(rec(dependency), "job_id", "jobId", "id"));
      })
      .filter(Boolean),
    title: firstText(pick(job, "task_title", "taskTitle", "title"), t("cockpit.taskDefault")),
    batchId: firstText(pick(job, "batch_id", "batchId")),
    executor: (str(pick(job, "executor", "agent")) || "dsh").toLowerCase(),
    vendor: vendorFrom(str(pick(job, "vendor", "executor", "agent"))),
    modelProvider: firstText(pick(job, "model_provider", "modelProvider", "provider", "model_vendor")),
    model: firstText(pick(job, "resolved_model", "resolvedModel", "model", "model_name")),
    status,
    stage: str(pick(job, "stage"), ""),
    orbState: normalizeOrbState(str(pick(job, "orb_state", "orbState"))),
    loopHealth: str(pick(job, "loop_health", "loopHealth"), "ok").toLowerCase(),
    idleSec,
    idleState: str(pick(job, "idle_state", "idleState"), "").toLowerCase(),
    summary: firstText(
      pick(job, "summary", "summary_preview", "summaryPreview", "last_message", "lastMessage", "message"),
    ),
    activity:
      activity ||
      (status === "unknown" ? t("cockpit.waitingDispatch") : ""),
    startedAt: stamp(pick(job, "started_at", "startedAt", "created_at", "createdAt")),
    finishedAt: stamp(pick(job, "finished_at", "finishedAt", "ended_at", "endedAt")),
    checks: readChecks(verification.checks),
    gateStatus: str(pick(verification, "gate_status", "gateStatus")).toLowerCase(),
    diffStat,
    elapsedSec: Math.max(0, num(pick(job, "elapsed_sec", "elapsedSec")) ?? 0),
    exitCode,
    diffScope,
    review,
    files: mergedFiles,
    logTail: filterBenignLogLines(rawLogTail, succeeded).slice(-40),
    tokens:
      num(pick(telemetry, "total_tokens", "totalTokens")) ??
      (num(pick(telemetry, "input_tokens", "inputTokens")) ?? 0) +
        (num(pick(telemetry, "output_tokens", "outputTokens")) ?? 0),
    netNewInput: Math.max(0, num(pick(telemetry, "net_new_input_tokens", "netNewInputTokens")) ?? 0),
    cachedTokens: Math.max(0, num(pick(telemetry, "cached_input_tokens", "cachedInputTokens")) ?? 0),
    inputTokens: Math.max(0, num(pick(telemetry, "input_tokens", "inputTokens")) ?? 0),
    toolCalls: Math.max(0, num(pick(telemetry, "tool_calls", "toolCalls")) ?? 0),
    turns: num(pick(telemetry, "turns")) ?? 0,
    cost: num(pick(telemetry, "cost_usd", "costUsd")),
    cacheHit: pct(pick(telemetry, "cache_hit_rate", "cacheHitRate")),
    effectiveCwd: firstText(pick(job, "effective_cwd", "effectiveCwd", "cwd")),
    projectRoot: firstText(pick(job, "project_root", "projectRoot")),
    failureCode: normalizeFailureCode(pick(job, "failure_code", "failureCode")),
    failureDurationSec:
      num(pick(job, "failure_duration_sec", "failureDurationSec")) ??
      (num(pick(job, "elapsed_sec", "elapsedSec")) ?? null),
    failureTouchedFiles:
      pick(job, "failure_touched_files", "failureTouchedFiles") === undefined
        ? mergedFiles.length > 0
        : bool(pick(job, "failure_touched_files", "failureTouchedFiles")),
    failureDetail: firstText(pick(job, "failure_detail", "failureDetail", "failure_reason", "loop_warning_reason")) || null,
  };
}

/* ------------------------------------------------------------------ *
 * Gates / review
 * ------------------------------------------------------------------ */

const GATE_DEFS = [
  { key: "unit", name: "tests", labelKey: "cockpit.gate.unit", re: /unit|test|spec|vitest|jest|pytest|单测|测试/i },
  { key: "type", name: "typecheck", labelKey: "cockpit.gate.type", re: /type|tsc|类型/i },
  { key: "build", name: "build", labelKey: "cockpit.gate.build", re: /build|bundle|compile|构建/i },
  { key: "scope", name: "diff_scope", labelKey: "cockpit.gate.scope", re: /scope|path|diff|range|范围/i },
] as const;

function gateStatus(value: string): CockpitGateStatus {
  const raw = value.toLowerCase();
  if (raw === "passed" || raw === "pass" || raw === "ok" || raw === "success") return "pass";
  if (raw === "failed" || raw === "fail" || raw === "error") return "fail";
  if (raw === "warning" || raw === "warn") return "warn";
  if (raw === "pending" || raw === "unknown") return "pending";
  return "missing";
}

function gatesFor(job: JobView): CockpitGate[] {
  const gates: CockpitGate[] = GATE_DEFS.map((def) => {
    const match = job.checks.find((check) => def.re.test(check.name) || def.re.test(check.label));
    return {
      key: def.key,
      name: match?.name || def.name,
      label: t(def.labelKey),
      status: match ? gateStatus(match.status) : "missing",
    };
  });
  const scope = gates.find((gate) => gate.key === "scope");
  if (scope && scope.status === "missing" && job.diffScope) {
    scope.status = job.diffScope.outside.length ? "warn" : "pass";
  }
  return gates;
}

function reviewFor(job: JobView): CockpitReview | null {
  if (!job.review) return null;
  const status = job.review.status;
  const normalized: CockpitReviewStatus =
    status === "approved"
      ? "approved"
      : status === "changes_requested" || status === "rejected"
        ? "rejected"
        : status === "pending"
          ? "pending"
          : "none";
  if (normalized === "none" && !job.review?.crossReviewed && !job.review?.reviewer) return null;
  const implementer = vendorLabel(job.vendor);
  const reviewer = job.review.reviewer
    ? humanExecutor(job.review.reviewer)
    : t("cockpit.reviewer");
  return {
    status: normalized,
    summary: job.review.summary,
    implementer,
    reviewer,
    // Trust the backend flag exclusively: same-engine reviews must never be
    // upgraded to "跨审" by guessing from executor names.
    crossReviewed: job.review.crossReviewed === true,
  };
}

function humanExecutor(value: string): string {
  const raw = value.trim().toLowerCase();
  if (raw.includes("deepseek") || raw === "dsh") return executorBadge("dsh");
  if (raw.includes("claude") || raw.includes("anthropic")) return executorBadge("claude");
  if (raw.includes("codex") || raw.includes("openai") || raw.includes("gpt")) return executorBadge("codex");
  if (raw.includes("agy") || raw.includes("gemini") || raw.includes("google")) return executorBadge("agy");
  return value;
}

function vendorLabel(vendor: OrbVendor): string {
  return executorBadge(vendor);
}

/**
 * Pick the reviewer harness shown in the topology sink. Prefer the engine of a
 * real reviewer job; otherwise pick an engine different from the implementers
 * so the "cross-engine" label is always truthful (`dsh` ↔ `claude`/`codex`).
 */
function reviewerEngineFor(workers: readonly JobView[]): OrbVendor {
  const explicit = workers
    .map((job) => job.review?.reviewer)
    .find((reviewer) => Boolean(reviewer));
  if (explicit) return normalizeExecutor(explicit);
  const implementers = new Set(workers.map((job) => normalizeExecutor(job.executor)));
  if (implementers.has("dsh")) {
    return implementers.has("codex") ? "claude" : "codex";
  }
  if (implementers.has("claude")) return "codex";
  if (implementers.has("codex")) return "dsh";
  return "dsh";
}

/* ------------------------------------------------------------------ *
 * Lifecycle
 * ------------------------------------------------------------------ */

function isRunning(job: JobView): boolean {
  return RUNNING_STATUSES.test(job.status) || job.orbState === "executing" || job.orbState === "thinking" || job.orbState === "verifying";
}

function isDone(job: JobView): boolean {
  return /(^|_)(done|completed|complete|success|succeeded|passed|finished)($|_)/.test(job.status) || job.orbState === "completed";
}

function isFailed(job: JobView): boolean {
  return job.loopHealth === "tripped" || /fail|error|cancel|timeout|blocked|tripped/.test(job.status) || job.orbState === "failed";
}

/**
 * Idle/stall warning: ONLY a still-running job that explicitly reports an idle
 * warn/stalled state and a positive idle duration. A completed job can never
 * be "stalled", which kills the old bogus "已 0 秒没有新的输出" copy.
 */
function isIdleStalled(job: JobView): boolean {
  if (!isRunning(job)) return false;
  if (!(job.idleSec > 0)) return false;
  return (
    job.idleState === "warn" ||
    job.idleState === "stalled" ||
    job.idleState === "slow" ||
    job.orbState === "stalled" ||
    job.orbState === "slow_warn"
  );
}

/** Loop-health warning (consecutive errors / turn budget), independent of idle. */
function isLoopWarning(job: JobView): boolean {
  return job.loopHealth === "warning";
}

function isWarn(job: JobView): boolean {
  return isIdleStalled(job) || isLoopWarning(job);
}

function gateFailed(job: JobView): boolean {
  if (job.gateStatus === "failed" || job.review?.status === "changes_requested" || job.review?.status === "rejected") return true;
  return gatesFor(job).some((gate) => gate.status === "fail");
}

function gateWarn(job: JobView): boolean {
  if (job.gateStatus === "warning") return true;
  return gatesFor(job).some((gate) => gate.status === "warn");
}

/** Human-readable reason for a warning/failed gate, used instead of a stall tip. */
function gateDetailText(job: JobView): string {
  const check =
    job.checks.find((entry) => entry.status === "warning") ??
    job.checks.find((entry) => entry.status === "failed");
  const isScope = Boolean(check && (/scope|diff|range/i.test(check.name) || /scope|diff|range/i.test(check.label)));
  if (isScope) {
    const outside = job.diffScope?.outside ?? [];
    return outside.length
      ? t("cockpit.scopeOutside", { paths: outside.slice(0, 3).join(", ") })
      : t("cockpit.scopeConfirm");
  }
  if (check?.detail) return check.detail;
  if (job.review?.status === "rejected") return t("cockpit.reviewRejected");
  return t("cockpit.gateConfirm");
}

/**
 * Latest attempt per resume/retry chain. Historical failures must never keep a
 * chain in `tripped` once a later attempt completed cleanly (B2 regression).
 */
function latestHealthJobs(jobs: readonly JobView[]): JobView[] {
  return foldJobChains(jobs).chains.map((chain) => chain.latest);
}

function lifecycleFor(jobs: readonly JobView[]): CockpitLifecycle {
  const current = latestHealthJobs(jobs);
  if (current.some((job) => job.loopHealth === "tripped" || isFailed(job) || gateFailed(job))) return "tripped";
  if (current.some((job) => isWarn(job) || gateWarn(job))) return "warn";
  if (current.some(isRunning)) return "running";
  if (current.length > 0 && current.every(isDone)) return "done";
  return "idle";
}

/* ------------------------------------------------------------------ *
 * Topology
 * ------------------------------------------------------------------ */

const ACTIVE_TONES = new Set<CockpitTone>(["run", "verify"]);

function nodeTone(job: JobView): CockpitTone {
  if (job.loopHealth === "tripped" || isFailed(job) || gateFailed(job)) return "fail";
  if (isIdleStalled(job) || isLoopWarning(job) || gateWarn(job)) return "warn";
  if (isDone(job)) return "pass";
  if (job.orbState === "verifying" || job.stage === "verify") return "verify";
  if (isRunning(job)) return "run";
  return "queued";
}

function nodeOrbState(job: JobView): OrbState {
  if (job.orbState) return job.orbState;
  if (job.loopHealth === "tripped" || isFailed(job) || gateFailed(job)) return "failed";
  if (isIdleStalled(job)) return "stalled";
  if (isLoopWarning(job)) return "slow_warn";
  if (isDone(job)) return "completed";
  if (job.stage === "verify" || job.status.includes("verif")) return "verifying";
  if (isRunning(job)) return "executing";
  return "queued";
}

function providerFor(source: { vendor: OrbVendor; modelProvider: string; model: string }): OrbModel {
  const explicit = normalizeProvider(`${source.modelProvider} ${source.model}`);
  if (explicit === "anthropic" || explicit === "openai" || explicit === "google" || explicit === "deepseek") {
    return explicit;
  }
  const harness = normalizeExecutor(source.vendor);
  if (harness === "claude") return "anthropic";
  if (harness === "agy") return "google";
  if (harness === "dsh") return "deepseek";
  return "openai";
}

function nodeProvider(job: JobView): OrbModel {
  return providerFor(job);
}

function providerFromValues(provider: string, model: string, executor: string): OrbModel {
  return providerFor({
    vendor: vendorFrom(executor),
    modelProvider: provider,
    model,
  });
}

function brainPillFor(lifecycle: CockpitLifecycle): string {
  return t(`cockpit.brainPill.${lifecycle}`);
}

function nodePill(job: JobView): string {
  if (job.loopHealth === "tripped") return t("cockpit.nodePill.tripped");
  if (isFailed(job)) return t("cockpit.nodePill.failed");
  if (gateFailed(job)) return t("cockpit.nodePill.gateFailed");
  if (isIdleStalled(job)) return t("cockpit.nodePill.stalled");
  if (isLoopWarning(job)) return t("cockpit.nodePill.loopWarn");
  if (gateWarn(job)) return t("cockpit.nodePill.gateWarn");
  if (isDone(job)) return t("cockpit.nodePill.passed");
  if (job.orbState === "verifying" || job.stage === "verify") {
    return t("cockpit.nodePill.verifying");
  }
  if (isRunning(job)) return t("cockpit.nodePill.running");
  return t("cockpit.nodePill.queued");
}

function nodeActivity(job: JobView): string {
  if (job.activity) return job.activity;
  if (job.loopHealth === "tripped") return t("cockpit.nodeActivity.tripped");
  if (isIdleStalled(job)) {
    return t("cockpit.nodeActivity.stalled", { idle: formatCompact(job.idleSec) });
  }
  if (isLoopWarning(job)) return t("cockpit.nodeActivity.loopWarn");
  if (gateFailed(job)) {
    return t("cockpit.nodeActivity.gateFailed", { detail: gateDetailText(job) });
  }
  if (gateWarn(job)) {
    return t("cockpit.nodeActivity.gateWarn", { detail: gateDetailText(job) });
  }
  if (isDone(job)) return t("cockpit.nodeActivity.done");
  if (isRunning(job)) return t("cockpit.nodeActivity.running");
  return t("cockpit.nodeActivity.waiting");
}

/** Chronological rounds of one resume/retry chain. */
interface FoldedJobChain {
  root: string;
  attempts: JobView[];
  latest: JobView;
  attemptCount: number;
}

function chainRootFor(job: JobView, byId: ReadonlyMap<string, JobView>): string {
  let current = job;
  const seen = new Set<string>([job.id]);
  while (current.parentJobId && !seen.has(current.parentJobId)) {
    const parent = byId.get(current.parentJobId);
    if (!parent) break;
    seen.add(parent.id);
    current = parent;
  }
  // A complete parent chain wins; root_job_id is the fallback for payloads
  // that only carry the explicit root (older hosts, partial job windows).
  const explicit = current.rootJobId || job.rootJobId;
  return explicit && byId.has(explicit) ? explicit : current.id;
}

function sortAttempts(attempts: readonly JobView[]): JobView[] {
  return [...attempts].sort((left, right) => {
    const leftIndex = left.attemptIndex ?? -1;
    const rightIndex = right.attemptIndex ?? -1;
    if (leftIndex !== rightIndex) return leftIndex - rightIndex;
    const createdDiff = (left.startedAt ?? 0) - (right.startedAt ?? 0);
    if (createdDiff !== 0) return createdDiff;
    return left.id.localeCompare(right.id);
  });
}

/**
 * Fold every job sharing a parent_job_id chain into one logical node. The
 * latest round supplies the visible status/executor/output, while all rounds
 * remain available for the detail panel.
 */
function foldJobChains(jobs: readonly JobView[]): {
  chains: FoldedJobChain[];
  originalToRoot: Map<string, string>;
} {
  const byId = new Map(jobs.map((job) => [job.id, job]));
  const groups = new Map<string, JobView[]>();
  for (const job of jobs) {
    const root = chainRootFor(job, byId);
    const group = groups.get(root) ?? [];
    group.push(job);
    groups.set(root, group);
  }
  const chains: FoldedJobChain[] = [];
  const originalToRoot = new Map<string, string>();
  for (const [root, group] of groups) {
    const attempts = sortAttempts(group);
    const latest = attempts[attempts.length - 1] as JobView;
    const explicit = attempts.reduce((maximum, attempt) => Math.max(maximum, attempt.attemptCount), 0);
    for (const attempt of attempts) originalToRoot.set(attempt.id, root);
    chains.push({
      root,
      attempts,
      latest,
      attemptCount: Math.max(attempts.length, explicit, 1),
    });
  }
  return { chains, originalToRoot };
}

function attemptFromJob(job: JobView, fallbackIndex: number): CockpitAttempt {
  return {
    jobId: job.id,
    attemptIndex: job.attemptIndex ?? fallbackIndex,
    status: job.status,
    tone: nodeTone(job),
    pill: nodePill(job),
    orbState: nodeOrbState(job),
    vendor: job.vendor,
    provider: nodeProvider(job),
    model: job.model,
    elapsedSec: job.elapsedSec,
    startedAt: job.startedAt,
    finishedAt: job.finishedAt,
    activity: nodeActivity(job),
    summary: job.summary,
    gateStatus: gateStatus(job.gateStatus),
    diffStat: job.diffStat,
    gates: gatesFor(job),
    review: reviewFor(job),
    files: job.files,
    logTail: job.logTail.slice(-8),
    tokens: job.tokens,
    cacheHit: job.cacheHit,
    failure_code: job.failureCode,
    failure_duration_sec: job.failureDurationSec,
    failure_touched_files: job.failureTouchedFiles,
    failure_detail: job.failureDetail,
  };
}

function attemptsFromChain(chain: FoldedJobChain | undefined): CockpitAttempt[] {
  if (!chain) return [];
  return chain.attempts.map((job, index) => attemptFromJob(job, index));
}

function buildNodes(jobs: readonly JobView[], lifecycle: CockpitLifecycle): { nodes: CockpitNode[]; edges: CockpitEdge[] } {
  if (jobs.length === 0) return { nodes: [], edges: [] };
  const { chains, originalToRoot } = foldJobChains(jobs);
  const workers = chains
    .slice()
    .sort((left, right) => {
      const rank = (chain: FoldedJobChain): number => {
        const job = chain.latest;
        return isFailed(job) || isWarn(job) ? 0 : isRunning(job) ? 1 : 2;
      };
      return rank(left) - rank(right);
    })
    .slice(0, 4);
  const workerIds = new Set(workers.map((chain) => chain.root));
  const brainOrb: OrbState =
    lifecycle === "tripped"
      ? "failed"
      : lifecycle === "warn"
        ? "stalled"
        // Workers are executing; the brain has yielded at 0 tokens, so keep it
        // calm instead of competing for visual motion with the active orbs.
        : lifecycle === "running"
          ? "queued"
          : lifecycle === "done"
            ? "completed"
            : "queued";
  const brainTone: CockpitTone =
    lifecycle === "tripped" ? "fail" : lifecycle === "warn" ? "warn" : lifecycle === "running" ? "queued" : lifecycle === "done" ? "pass" : "queued";
  const brainPill = brainPillFor(lifecycle);
  const nodes: CockpitNode[] = [
    {
      id: "brain",
      title: t("cockpit.brainTitle"),
      subtitle: t("cockpit.brainSubtitle"),
      vendor: "agy",
      provider: "google",
      model: "gemini",
      orbState: brainOrb,
      tone: brainTone,
      pill: brainPill,
      col: 0,
      row: 0,
      jobId: "",
      status: lifecycle,
      gateStatus: "missing",
      diffStat: "",
      elapsedSec: 0,
      tokens: 0,
      cacheHit: null,
      attemptCount: 1,
      attempts: [],
      activity: "",
      note: t(`cockpit.brainDetail.${lifecycle}`),
      gates: [],
      review: null,
      files: [],
      logTail: [],
      summary: "",
      effectiveCwd: "",
      projectRoot: "",
      attention: neutralAttention(),
      dependsOn: [],
      createdAt: null,
      startedAt: null,
      finishedAt: null,
      endedAt: null,
      batchId: "",
      failure_code: null,
      failure_duration_sec: null,
      failure_touched_files: false,
      failure_detail: null,
    },
  ];
  workers.forEach((chain, index) => {
    const job = chain.latest;
    const attempts = attemptsFromChain(chain);
    nodes.push({
      id: chain.root,
      title: `${vendorLabel(job.vendor)} · ${job.title}`,
      subtitle: executorBadge(job.executor),
      vendor: job.vendor,
      provider: nodeProvider(job),
      model: job.model,
      orbState: nodeOrbState(job),
      tone: nodeTone(job),
      pill: nodePill(job),
      col: 1,
      row: index,
      jobId: job.id,
      status: job.status,
      gateStatus: gateStatus(job.gateStatus),
      diffStat: job.diffStat,
      elapsedSec: job.elapsedSec,
      tokens: job.tokens,
      cacheHit: job.cacheHit,
      attemptCount: chain.attemptCount,
      attempts,
      activity: nodeActivity(job),
      note: "",
      gates: gatesFor(job),
      review: reviewFor(job),
      files: job.files,
      logTail: job.logTail.length ? job.logTail.slice(-8) : [],
      summary: job.summary,
      effectiveCwd: job.effectiveCwd,
      projectRoot: job.projectRoot,
      attention: attentionFromJob(job),
      dependsOn: job.dependsOn,
      createdAt: job.startedAt,
      startedAt: job.startedAt,
      finishedAt: job.finishedAt,
      endedAt: job.finishedAt,
      batchId: job.batchId || "",
      failure_code: job.failureCode,
      failure_duration_sec: job.failureDurationSec,
      failure_touched_files: job.failureTouchedFiles,
      failure_detail: job.failureDetail,
    });
  });
  const reviews = workers.map((chain) => reviewFor(chain.latest));
  const hasReview = reviews.some((review) => review !== null);
  let reviewTone: CockpitTone = "queued";
  let reviewPill = t("cockpit.reviewPill.pending");
  let reviewOrb: OrbState = "queued";
  if (hasReview) {
    const rejected = reviews.some((review) => review?.status === "rejected");
    const pending = reviews.some((review) => review?.status === "pending");
    const approved = reviews.every((review) => review === null || review.status === "approved");
    if (rejected) {
      reviewTone = "fail";
      reviewPill = t("cockpit.reviewPill.rejected");
      reviewOrb = "failed";
    } else if (pending) {
      reviewTone = "verify";
      reviewPill = t("cockpit.reviewPill.reviewing");
      reviewOrb = "verifying";
    } else if (approved) {
      reviewTone = "pass";
      reviewPill = t("cockpit.reviewPill.approved");
      reviewOrb = "completed";
    }
    const reviewerEngine = reviewerEngineFor(workers.map((chain) => chain.latest));
    const crossReviewed = reviews.some((review) => review?.crossReviewed === true);
    nodes.push({
      id: "review",
      title: crossReviewed
        ? t("cockpit.review.title.cross")
        : t("cockpit.review.title.single"),
      subtitle: crossReviewed
        ? t("cockpit.review.subtitle.cross")
        : t("cockpit.review.subtitle.single"),
      vendor: reviewerEngine,
      provider: providerFor({ vendor: reviewerEngine, modelProvider: "", model: "" }),
      model: "",
      orbState: reviewOrb,
      tone: reviewTone,
      pill: reviewPill,
      col: 2,
      row: 0,
      jobId: "",
      status: "review",
      gateStatus: "missing",
      diffStat: "",
      elapsedSec: 0,
      tokens: 0,
      cacheHit: null,
      attemptCount: 1,
      attempts: [],
      activity: "",
      note:
        reviews.find((review) => review?.summary)?.summary || t("cockpit.review.note"),
      gates: [],
      review: null,
      files: [],
      logTail: [],
      summary: "",
      effectiveCwd: workers[0]?.latest.effectiveCwd ?? "",
      projectRoot: workers[0]?.latest.projectRoot ?? "",
      attention: neutralAttention(),
      dependsOn: workers.map((chain) => chain.root),
      createdAt: null,
      startedAt: null,
      finishedAt: null,
      endedAt: null,
      batchId: "",
      failure_code: null,
      failure_duration_sec: null,
      failure_touched_files: false,
      failure_detail: null,
    });
  }
  const edges: CockpitEdge[] = [];
  const seen = new Set<string>();
  const addEdge = (from: string, to: string, tone: CockpitTone): void => {
    if (!from || !to || from === to) return;
    const key = `${from}\u0000${to}`;
    if (seen.has(key)) return;
    seen.add(key);
    edges.push({ from, to, tone });
  };
  for (const chain of workers) {
    const node = nodes.find((candidate) => candidate.id === chain.root);
    if (!node) continue;
    const dependencies = [
      ...new Set(
        chain.latest.dependsOn
          .map((dependency) => originalToRoot.get(dependency) ?? dependency)
          .filter((dependency) => dependency !== node.id && workerIds.has(dependency)),
      ),
    ];
    if (dependencies.length === 0) addEdge("brain", node.id, node.tone);
    for (const dependency of dependencies) {
      const source = nodes.find((candidate) => candidate.id === dependency);
      addEdge(dependency, node.id, source?.tone === "fail" ? "fail" : node.tone);
    }
    if (hasReview) addEdge(node.id, "review", reviewTone);
  }
  return { nodes, edges };
}

/**
 * Derive edges from node columns when the payload omits them: brain (col 0) fans
 * out to every worker (col 1), and each worker feeds the downstream review node
 * (col 2). Tone always follows the *target* node so a failed review reddens the
 * incoming edge.
 */
function edgesForNodes(nodes: readonly CockpitNode[]): CockpitEdge[] {
  const byCol = new Map<number, CockpitNode[]>();
  for (const node of nodes) {
    const list = byCol.get(node.col) ?? [];
    list.push(node);
    byCol.set(node.col, list);
  }
  const edges: CockpitEdge[] = [];
  const sources = byCol.get(0) ?? [];
  const workers = byCol.get(1) ?? [];
  const sinks = byCol.get(2) ?? [];
  for (const worker of workers) {
    for (const source of sources) edges.push({ from: source.id, to: worker.id, tone: worker.tone });
    for (const sink of sinks) edges.push({ from: worker.id, to: sink.id, tone: sink.tone });
  }
  return edges;
}

function attemptTone(
  rawTone: string,
  orbState: OrbState | null,
  source: JobView | undefined,
): CockpitTone {
  if (rawTone === "pass" || rawTone === "run" || rawTone === "warn" || rawTone === "fail" || rawTone === "queued" || rawTone === "verify") {
    return rawTone;
  }
  if (orbState === "failed") return "fail";
  if (orbState === "completed") return "pass";
  if (orbState === "stalled" || orbState === "slow_warn") return "warn";
  if (orbState === "verifying") return "verify";
  if (orbState === "executing" || orbState === "thinking") return "run";
  if (source) return nodeTone(source);
  return "queued";
}

function readFailureDiagnostics(entry: Json, source?: JobView): CockpitFailureDiagnostics {
  const code =
    normalizeFailureCode(pick(entry, "failure_code", "failureCode")) ??
    source?.failureCode ??
    null;
  if (code === null) {
    return {
      failure_code: null,
      failure_duration_sec: null,
      failure_touched_files: false,
      failure_detail: null,
    };
  }
  return {
    failure_code: code,
    failure_duration_sec:
      num(pick(entry, "failure_duration_sec", "failureDurationSec")) ??
      source?.failureDurationSec ??
      null,
    failure_touched_files:
      pick(entry, "failure_touched_files", "failureTouchedFiles") === undefined
        ? (source?.failureTouchedFiles ?? false)
        : bool(pick(entry, "failure_touched_files", "failureTouchedFiles")),
    failure_detail:
      firstText(pick(entry, "failure_detail", "failureDetail")) ||
      source?.failureDetail ||
      null,
  };
}

function readTopologyAttempt(
  entry: Json,
  source: JobView | undefined,
  fallbackIndex: number,
): CockpitAttempt | null {
  const jobId = firstText(
    pick(entry, "job_id", "jobId", "id"),
    source?.id,
  );
  if (!jobId) return null;
  const rawOrbState = normalizeOrbState(str(pick(entry, "orb_state", "orbState", "state")));
  const orbState = rawOrbState ?? (source ? nodeOrbState(source) : "queued");
  const tone = attemptTone(str(pick(entry, "tone")).toLowerCase(), rawOrbState, source);
  const status = firstText(pick(entry, "status", "state"), source?.status, "unknown");
  const diffStat = firstText(pick(entry, "diff_stat", "diffStat"), source?.diffStat);
  const outside = source?.diffScope?.outside ?? [];
  const nodeFiles = readFiles(
    pick(entry, "changed_files", "changedFiles", "files"),
    outside,
    readFileStats(entry, diffStat),
  );
  const files = nodeFiles.length ? nodeFiles : (source?.files ?? []);
  const attemptIndex = num(pick(entry, "attempt_index", "attemptIndex"));
  const providerRaw = firstText(pick(entry, "model_provider", "modelProvider", "provider"));
  const model = firstText(pick(entry, "resolved_model", "model", "model_name"), source?.model);
  const vendor = vendorFrom(firstText(pick(entry, "vendor", "executor"), source?.executor));
  return {
    jobId,
    attemptIndex: attemptIndex ?? fallbackIndex,
    status,
    tone,
    pill: firstText(pick(entry, "pill", "status_label", "statusLabel"), source ? nodePill(source) : ""),
    orbState,
    vendor,
    provider: source
      ? nodeProvider(source)
      : providerFromValues(providerRaw, model, firstText(pick(entry, "vendor", "executor"))),
    model,
    elapsedSec: Math.max(0, num(pick(entry, "elapsed_sec", "elapsedSec")) ?? source?.elapsedSec ?? 0),
    startedAt: stamp(pick(entry, "started_at", "startedAt", "created_at", "createdAt")) ?? source?.startedAt ?? null,
    finishedAt: stamp(pick(entry, "finished_at", "finishedAt", "ended_at", "endedAt")) ?? source?.finishedAt ?? null,
    activity: firstText(pick(entry, "activity"), source?.activity),
    summary: firstText(pick(entry, "summary", "summary_excerpt", "summaryExcerpt"), source?.summary),
    gateStatus: gateStatus(firstText(pick(entry, "gate_status", "gateStatus"), source?.gateStatus)),
    diffStat,
    gates: source ? gatesFor(source) : [],
    review: source ? reviewFor(source) : null,
    files,
    logTail: (() => {
      const emitted = logLines(pick(entry, "log_tail", "logTail")).slice(-8);
      return emitted.length ? emitted : (source?.logTail.slice(-8) ?? []);
    })(),
    tokens: source?.tokens ?? Math.max(0, num(pick(entry, "tokens", "total_tokens")) ?? 0),
    cacheHit: source?.cacheHit ?? pct(pick(entry, "cache_hit_rate", "cacheHitRate")),
    ...readFailureDiagnostics(entry, source),
  };
}

function readTopologyNodes(value: unknown, jobs: readonly JobView[], lifecycle: CockpitLifecycle): CockpitNode[] {
  const { chains, originalToRoot } = foldJobChains(jobs);
  const chainByRoot = new Map(chains.map((chain) => [chain.root, chain]));
  return arr(value)
    .map((entry): CockpitNode | null => {
      const node = rec(entry);
      const id = firstText(pick(node, "id", "node_id", "key"));
      if (!id) return null;
      const rawJobId = firstText(pick(node, "job_id", "jobId"));
      const reserved = id === "brain" || id === "review";
      // `buildCockpitState()` emits the latest job id on a folded node and uses
      // the chain root as the node id; recover whichever source is available.
      const fallbackId = id.startsWith("job:") ? id.slice(4) : id;
      const sourceCandidate = reserved
        ? undefined
        : jobs.find((job) => job.id === rawJobId) ?? jobs.find((job) => job.id === fallbackId);
      const chain = reserved
        ? undefined
        : (sourceCandidate ? chainByRoot.get(originalToRoot.get(sourceCandidate.id) ?? sourceCandidate.id) : undefined) ??
          chainByRoot.get(id);
      const source = chain?.latest ?? sourceCandidate;
      const canonicalId = chain?.root ?? id;
      const jobId = source?.id ?? rawJobId;
      const rawState = str(pick(node, "state", "orb_state", "orbState"));
      const colRaw = num(pick(node, "col", "column"));
      const kind = str(pick(node, "kind")).toLowerCase();
      const col: 0 | 1 | 2 =
        colRaw === 0
          ? 0
          : colRaw === 1
            ? 1
            : colRaw === 2
              ? 2
              : kind === "brain" || canonicalId === "brain"
                ? 0
                : kind === "reviewer"
                  ? 2
                  : 1;
      const rawTone = str(pick(node, "tone")).toLowerCase();
      const orbState = normalizeOrbState(rawState);
      const tone = attemptTone(rawTone, orbState, source);
      const providedFiles = readFiles(
        pick(node, "changed_files", "changedFiles", "files"),
        source?.diffScope?.outside ?? [],
        readFileStats(node, firstText(pick(node, "diff_stat", "diffStat"), source?.diffStat)),
      );
      const nodeFiles = providedFiles.length ? providedFiles : (source?.files ?? []);
      const isBrainNode = canonicalId === "brain" || (kind === "brain" && col === 0);
      const calmBrain = isBrainNode && lifecycle === "running";
      const effectiveOrbState: OrbState = calmBrain ? "queued" : orbState ?? (source ? nodeOrbState(source) : "queued");
      const effectiveTone: CockpitTone = calmBrain ? "queued" : tone;
      const rawAttempts = arr(pick(node, "attempts"));
      const attempts = rawAttempts.length
        ? rawAttempts
            .map((attempt, index) => {
              const attemptRaw = rec(attempt);
              const attemptJobId = firstText(pick(attemptRaw, "job_id", "jobId", "id"));
              const attemptSource = jobs.find((job) => job.id === attemptJobId) ?? undefined;
              return readTopologyAttempt(attemptRaw, attemptSource, index);
            })
            .filter((attempt): attempt is CockpitAttempt => attempt !== null)
        : attemptsFromChain(chain);
      const explicitAttempts = num(pick(node, "attempt_count", "attemptCount"));
      const attemptCount = Math.max(1, attempts.length, explicitAttempts ?? 0, chain?.attemptCount ?? 0);
      return {
        id: canonicalId,
        title: firstText(
      pick(node, "title", "name"),
      source?.title,
      t("cockpit.nodeDefault"),
    ),
        subtitle: firstText(pick(node, "subtitle", "cap"), source ? vendorLabel(source.vendor) : firstText(pick(node, "executor"), "")),
        vendor: vendorFrom(firstText(pick(node, "vendor"), pick(node, "executor"), source?.executor)),
        provider: source
          ? nodeProvider(source)
          : providerFromValues(
              firstText(pick(node, "model_provider", "modelProvider", "provider")),
              firstText(pick(node, "model"), pick(node, "resolved_model")),
              firstText(pick(node, "vendor"), pick(node, "executor")),
            ),
        model: firstText(pick(node, "resolved_model", "model", "model_name"), source?.model),
        orbState: effectiveOrbState,
        tone: effectiveTone,
        pill: isBrainNode
          ? brainPillFor(lifecycle)
          : firstText(
              pick(node, "pill", "status_label", "statusLabel"),
              source ? nodePill(source) : "",
            ),
        col,
        row: num(pick(node, "row")) ?? 0,
        jobId,
        status: firstText(pick(node, "status"), source?.status),
        gateStatus: gateStatus(
          firstText(pick(node, "gate_status", "gateStatus"), source?.gateStatus),
        ),
        diffStat: firstText(pick(node, "diff_stat", "diffStat"), source?.diffStat),
        elapsedSec: Math.max(
          0,
          num(pick(node, "elapsed_sec", "elapsedSec")) ?? source?.elapsedSec ?? 0,
        ),
        tokens: source?.tokens ?? Math.max(0, num(pick(node, "tokens", "total_tokens")) ?? 0),
        cacheHit: source?.cacheHit ?? pct(pick(node, "cache_hit_rate", "cacheHitRate")),
        attemptCount,
        attempts,
        activity: calmBrain
          ? t("cockpit.brainActivity.working")
          : firstText(pick(node, "activity"), source?.activity),
        note: firstText(pick(node, "note", "detail"), ""),
        gates: source ? gatesFor(source) : [],
        review: source ? reviewFor(source) : null,
        files: nodeFiles,
        summary: firstText(
          pick(node, "summary"),
          source?.summary,
          pick(node, "summary_excerpt", "summaryExcerpt"),
        ),
        logTail: (() => {
          const emitted = logLines(pick(node, "log_tail", "logTail")).slice(-8);
          return emitted.length ? emitted : (source?.logTail.slice(-8) ?? []);
        })(),
        effectiveCwd: firstText(
          pick(node, "effective_cwd", "effectiveCwd", "cwd"),
          source?.effectiveCwd,
        ),
        projectRoot: firstText(pick(node, "project_root", "projectRoot"), source?.projectRoot),
        attention: isBrainNode
          ? neutralAttention()
          : pick(node, "attention") !== undefined
            ? readAttention(pick(node, "attention"))
            : attentionFromJob(source),
        dependsOn: (() => {
          const raw = arr(pick(node, "depends_on", "dependsOn", "dependencies"))
            .map((dependency) => typeof dependency === "string" ? dependency : firstText(pick(rec(dependency), "job_id", "jobId", "id")))
            .filter(Boolean);
          return raw.length ? raw : (source?.dependsOn ?? []);
        })(),
        createdAt: stamp(pick(node, "created_at", "createdAt")) ?? source?.startedAt ?? null,
        startedAt: stamp(pick(node, "started_at", "startedAt")) ?? source?.startedAt ?? null,
        finishedAt: stamp(pick(node, "finished_at", "finishedAt", "ended_at", "endedAt")) ?? source?.finishedAt ?? null,
        endedAt: stamp(pick(node, "ended_at", "endedAt", "finished_at", "finishedAt")) ?? source?.finishedAt ?? null,
        batchId: firstText(pick(node, "batch_id", "batchId"), source?.batchId ?? ""),
        ...readFailureDiagnostics(node, source),
      };
    })
    .filter((node): node is CockpitNode => node !== null);
}

/**
 * Defensive second pass: old hosts may still emit one topology node per
 * resume attempt. Merge those duplicates by chain root and remap every edge.
 */
function foldTopologyNodes(
  nodes: readonly CockpitNode[],
  jobs: readonly JobView[],
): { nodes: CockpitNode[]; alias: Map<string, string> } {
  const { chains, originalToRoot } = foldJobChains(jobs);
  const chainByRoot = new Map(chains.map((chain) => [chain.root, chain]));
  const alias = new Map<string, string>();
  for (const job of jobs) {
    const root = originalToRoot.get(job.id) ?? job.id;
    alias.set(job.id, root);
    alias.set(`job:${job.id}`, root);
  }
  const groups = new Map<string, CockpitNode[]>();
  for (const node of nodes) {
    const reserved = node.id === "brain" || node.id === "review";
    const canonical = reserved
      ? node.id
      : alias.get(node.jobId) ?? chainByRoot.get(node.id)?.root ?? node.id;
    alias.set(node.id, canonical);
    const group = groups.get(canonical) ?? [];
    group.push(node);
    groups.set(canonical, group);
  }
  const folded: CockpitNode[] = [];
  for (const [id, group] of groups) {
    const chain = chainByRoot.get(id);
    const latestJobId = chain?.latest.id;
    const base = group.find((node) => node.jobId === latestJobId) ?? group[group.length - 1] as CockpitNode;
    const byJob = new Map<string, CockpitAttempt>();
    for (const node of group) {
      for (const attempt of node.attempts) byJob.set(attempt.jobId, attempt);
    }
    if (byJob.size === 0) {
      for (const attempt of attemptsFromChain(chain)) byJob.set(attempt.jobId, attempt);
    }
    const attempts = [...byJob.values()].sort((left, right) => {
      if (left.attemptIndex !== right.attemptIndex) return left.attemptIndex - right.attemptIndex;
      return (left.startedAt ?? 0) - (right.startedAt ?? 0);
    });
    folded.push({
      ...base,
      id,
      attemptCount: Math.max(1, base.attemptCount, attempts.length, group.length, chain?.attemptCount ?? 0),
      attempts,
    });
  }
  return { nodes: folded, alias };
}

/* ------------------------------------------------------------------ *
 * Context & savings
 * ------------------------------------------------------------------ */

const SEGMENT_LABEL_KEYS: Record<CockpitSegmentKey, string> = {
  system: "cockpit.system",
  tools: "cockpit.tools",
  mcp: "cockpit.mcp",
  rules: "cockpit.rules",
  history: "cockpit.history",
};

function segmentLabel(key: CockpitSegmentKey): string {
  return t(SEGMENT_LABEL_KEYS[key]);
}

const SEGMENT_ORDER: CockpitSegmentKey[] = ["system", "tools", "mcp", "rules", "history"];

function segmentKey(rawKey: string, rawLabel: string): CockpitSegmentKey | null {
  const text = `${rawKey} ${rawLabel}`.toLowerCase();
  if (/system[_\s-]*prompt|系统提示|系统指令/.test(text)) return "system";
  if (/system[_\s-]*tool|内置工具|工具定义/.test(text)) return "tools";
  if (/mcp|skill|工具服务|技能/.test(text)) return "mcp";
  if (/memor|rule|规则|记忆|memory[_\s-]*file/.test(text)) return "rules";
  if (/message|history|conversation|对话|历史/.test(text)) return "history";
  return null;
}

function mergeSegments(items: readonly CockpitSegment[]): CockpitSegment[] {
  const merged = new Map<CockpitSegmentKey, CockpitSegment>();
  for (const item of items) {
    const existing = merged.get(item.key);
    if (existing) {
      existing.pct += item.pct;
      existing.tokens += item.tokens;
    } else {
      merged.set(item.key, { ...item });
    }
  }
  return SEGMENT_ORDER.map((key) => merged.get(key)).filter((segment): segment is CockpitSegment => segment !== undefined);
}

function readSegments(context: Json, tokens: number, windowLimit: number): CockpitSegment[] {
  const items: CockpitSegment[] = [];
  for (const entry of arr(context.buckets)) {
    const bucket = rec(entry);
    const key = segmentKey(str(pick(bucket, "key")), str(pick(bucket, "label")));
    if (!key) continue;
    const bucketTokens = num(pick(bucket, "tokens")) ?? 0;
    const pctValue = pct100(pick(bucket, "pct")) ?? (windowLimit > 0 ? (bucketTokens / windowLimit) * 100 : 0);
    items.push({ key, label: segmentLabel(key), pct: pctValue, tokens: bucketTokens });
  }
  const legacy = rec(pick(context, "segments", "segs"));
  if (items.length === 0 && Object.keys(legacy).length > 0) {
    const mapping: Record<string, CockpitSegmentKey> = {
      sys: "system",
      system: "system",
      tools: "tools",
      mcp: "mcp",
      rules: "rules",
      history: "history",
    };
    for (const [rawKey, rawValue] of Object.entries(legacy)) {
      const key = mapping[rawKey.toLowerCase()];
      if (!key) continue;
      const pctValue = pct(rawValue) ?? 0;
      items.push({ key, label: segmentLabel(key), pct: pctValue, tokens: Math.round((tokens * pctValue) / 100) });
    }
  }
  if (items.length === 0 && tokens > 0) {
    items.push({ key: "history", label: segmentLabel("history"), pct: windowLimit > 0 ? (tokens / windowLimit) * 100 : 0, tokens });
  }
  return mergeSegments(items);
}

function readSessionTurns(context: Json): CockpitTurn[] {
  return arr(context.turns)
    .map((entry): CockpitTurn | null => {
      const turn = rec(entry);
      if (str(turn.kind).toLowerCase() === "checkpoint") {
        return {
          hit: 0,
          gapSec: num(pick(turn, "gap_sec", "gapSec")),
          newTokens: 0,
          cold: false,
          expected: true,
          label: firstText(pick(turn, "label"), t("cockpit.checkpoint")),
        };
      }
      const hit = pct(pick(turn, "cache_hit_rate", "cacheHitRate", "hit"));
      if (hit === null) return null;
      const kind = str(turn.kind).toLowerCase();
      const cachedRead = num(pick(turn, "cache_read_tokens", "cacheReadTokens")) ?? 0;
      // `input_tokens` is defined by the backend as *uncached* input. Legacy
      // payloads that only carry `total_prompt_tokens` can derive uncached as
      // total prompt minus cache reads; never subtract cache from input again.
      const uncachedInput = num(pick(turn, "input_tokens", "inputTokens"));
      const sortedPrompt = num(pick(turn, "total_prompt_tokens", "totalPromptTokens"));
      return {
        hit: clamp(hit, 0, 100),
        gapSec: num(pick(turn, "gap_sec", "gapSec")),
        newTokens: Math.max(
          0,
          uncachedInput ?? (sortedPrompt === null ? 0 : sortedPrompt - cachedRead),
        ),
        cold: bool(pick(turn, "is_cold_start", "isColdStart")),
        expected: kind === "checkpoint" || bool(pick(turn, "expected")),
        label: firstText(
          pick(turn, "label"),
          t("cockpit.turn", { n: num(pick(turn, "turn_number", "turnNumber")) ?? 0 }),
        ),
      };
    })
    .filter((turn): turn is CockpitTurn => turn !== null)
    .slice(-12);
}

function executorTurns(jobs: readonly JobView[]): CockpitTurn[] {
  return jobs
    .filter((job) => job.cacheHit !== null && job.turns > 0)
    .slice(0, 12)
    .reverse()
    .map((job) => ({
      hit: clamp(job.cacheHit ?? 0, 0, 100),
      gapSec: null,
      newTokens: job.tokens,
      cold: false,
      expected: false,
      label: job.title,
    }));
}

/** Token-weighted cache hit across executor jobs, used when context data is thin. */
function weightedCacheHit(jobs: readonly JobView[]): number | null {
  let weighted = 0;
  let total = 0;
  for (const job of jobs) {
    if (job.cacheHit === null || job.tokens <= 0) continue;
    weighted += job.cacheHit * job.tokens;
    total += job.tokens;
  }
  return total > 0 ? weighted / total : null;
}

function compactCheckpoint(context: Json): number | null {
  const explicit = num(pick(context, "compact_at", "compactAt", "checkpoint_index"));
  if (explicit !== null) return explicit;
  const checkpoint = arr(context.turns).findIndex((entry) => str(rec(entry).kind).toLowerCase() === "checkpoint");
  if (checkpoint >= 0) {
    const length = arr(context.turns).length;
    if (length <= 12) return checkpoint;
  }
  return null;
}

/* ------------------------------------------------------------------ *
 * Phase 2 additive payload: attention, comparison, settings, executors
 * ------------------------------------------------------------------ */

export function neutralAttention(): CockpitAttention {
  return {
    active: false,
    code: "",
    sourceJobId: "",
    resolved: false,
    resolvedBy: "",
    resolvedByJobId: "",
    resolvedAt: null,
  };
}

export function readAttention(value: unknown): CockpitAttention {
  const attention = rec(value);
  const rawCode = firstText(pick(attention, "code", "reason", "kind"));
  return {
    active: bool(pick(attention, "active", "open", "unresolved")),
    code: rawCode,
    sourceJobId: firstText(pick(attention, "source_job_id", "sourceJobId", "job_id", "jobId")),
    resolved: bool(pick(attention, "resolved")),
    resolvedBy: firstText(pick(attention, "resolved_by", "resolvedBy")),
    resolvedByJobId: firstText(pick(attention, "resolved_by_job_id", "resolvedByJobId")),
    resolvedAt: num(pick(attention, "resolved_at", "resolvedAt")),
  };
}

function attentionFromJob(job: JobView | undefined): CockpitAttention {
  if (!job) return neutralAttention();
  const failed = isFailed(job) || gateFailed(job);
  return {
    active: failed && !isDone(job),
    code: failed ? job.loopHealth === "tripped" ? "loop" : "failed" : "",
    sourceJobId: failed ? job.id : "",
    resolved: false,
    resolvedBy: "",
    resolvedByJobId: "",
    resolvedAt: null,
  };
}

function readContextBucket(value: unknown): CockpitContextBucket | null {
  const bucket = rec(value);
  if (Object.keys(bucket).length === 0) return null;
  const key = firstText(pick(bucket, "key", "id", "kind"));
  const label = firstText(pick(bucket, "label", "name", "title"), key);
  if (!key && !label) return null;
  return {
    key: key || label,
    label: label || key,
    tokens: Math.max(0, num(pick(bucket, "tokens", "token_count", "tokenCount")) ?? 0),
    pct: clamp(pct100(pick(bucket, "pct", "percent")) ?? 0, 0, 100),
    kind: firstText(pick(bucket, "kind", "type"), "bucket"),
  };
}

function readComparisonMain(value: unknown): CockpitComparisonMain {
  const main = rec(value);
  const total = Math.max(0, num(pick(main, "total_tokens", "totalTokens")) ?? 0);
  const cached = Math.max(0, num(pick(main, "cached_tokens", "cachedTokens")) ?? 0);
  const uncached = Math.max(
    0,
    num(pick(main, "uncached_input_tokens", "uncachedInputTokens")) ?? Math.max(0, total - cached),
  );
  const output = Math.max(0, num(pick(main, "output_tokens", "outputTokens")) ?? Math.max(0, total - cached - uncached));
  const calls = Math.max(0, num(pick(main, "calls", "call_count", "callCount")) ?? 0);
  const hit = pct(pick(main, "cache_hit_rate", "cacheHitRate"));
  const inputTotal = cached + uncached;
  return {
    totalTokens: total || cached + uncached + output,
    cachedTokens: cached,
    uncachedInputTokens: uncached,
    outputTokens: output,
    cacheHitRate: hit ?? (inputTotal > 0 ? (cached / inputTotal) * 100 : null),
    calls,
    hasData: bool(pick(main, "has_data", "hasData")) || total > 0 || calls > 0,
  };
}

function readComparisonSubagents(value: unknown): CockpitComparisonSubagents {
  const sub = rec(value);
  const total = Math.max(0, num(pick(sub, "total_tokens", "totalTokens")) ?? 0);
  const cached = Math.max(0, num(pick(sub, "cached_tokens", "cachedTokens")) ?? 0);
  const uncached = Math.max(
    0,
    num(pick(sub, "uncached_input_tokens", "uncachedInputTokens")) ?? Math.max(0, total - cached),
  );
  const output = Math.max(0, num(pick(sub, "output_tokens", "outputTokens")) ?? Math.max(0, total - cached - uncached));
  const hit = pct(pick(sub, "cache_hit_rate", "cacheHitRate"));
  const inputTotal = cached + uncached;
  return {
    totalTokens: total || cached + uncached + output,
    cachedTokens: cached,
    uncachedInputTokens: uncached,
    outputTokens: output,
    cacheHitRate: hit ?? (inputTotal > 0 ? (cached / inputTotal) * 100 : null),
    jobCount: Math.max(0, num(pick(sub, "job_count", "jobCount")) ?? 0),
    toolCalls: Math.max(0, num(pick(sub, "tool_calls", "toolCalls")) ?? 0),
    hasData: bool(pick(sub, "has_data", "hasData")) || total > 0,
  };
}

function emptyComparisonMain(): CockpitComparisonMain {
  return {
    totalTokens: 0,
    cachedTokens: 0,
    uncachedInputTokens: 0,
    outputTokens: 0,
    cacheHitRate: null,
    calls: 0,
    hasData: false,
  };
}


function readEnvOverrides(source: Json, settings: Json): CockpitEnvOverrides {
  const raw = rec(pick(settings, "env_overrides", "envOverrides"));
  const fallback = rec(pick(source, "env_overrides", "envOverrides"));
  const value = Object.keys(raw).length > 0 ? raw : fallback;
  const granularity = firstText(
    pick(value, "delegation_granularity", "delegationGranularity"),
  );
  const executor = firstText(pick(value, "default_executor", "defaultExecutor"));
  const strictDelegate = firstText(
    pick(value, "strict_delegate", "strictDelegate"),
  );
  const pollGuard = firstText(
    pick(value, "poll_guard_enabled", "pollGuardEnabled"),
  );
  const sidebar = firstText(
    pick(value, "sidebar_title_status", "sidebarTitleStatus"),
  );
  return {
    ...(granularity ? { delegationGranularity: granularity } : {}),
    ...(executor ? { defaultExecutor: executor } : {}),
    ...(strictDelegate ? { strictDelegate } : {}),
    ...(pollGuard ? { pollGuardEnabled: pollGuard } : {}),
    ...(sidebar ? { sidebarTitleStatus: sidebar } : {}),
  };
}

function normalizeSettings(source: Json, context: CockpitContext): CockpitUiSettings {
  const raw = rec(pick(source, "settings"));
  const warnRaw = num(pick(raw, "context_warn_pct", "contextWarnPct")) ?? context.warnPct;
  const warnPct = clamp(warnRaw > 0 && warnRaw <= 1 ? warnRaw * 100 : warnRaw, 30, 90);
  const criticalRaw = num(pick(raw, "context_critical_pct", "contextCriticalPct")) ?? context.criticalPct;
  const thresholds = clampContextThresholds(
    warnPct,
    criticalRaw > 0 && criticalRaw <= 1 ? criticalRaw * 100 : criticalRaw,
  );
  const ttlMinutesRaw = num(pick(raw, "ttl_warning_minutes", "ttlWarningMinutes")) ?? 5;
  const languageRaw = str(pick(raw, "language")).toLowerCase();
  const themeRaw = str(pick(raw, "theme")).toLowerCase();
  return {
    delegationGranularity: normalizeGranularity(
      pick(raw, "delegation_granularity", "delegationGranularity") ??
        pick(source, "delegation_granularity", "delegationGranularity", "granularity"),
    ),
    defaultExecutor:
      firstText(pick(raw, "default_executor", "defaultExecutor"), pick(source, "default_executor", "defaultExecutor"), "dsh").toLowerCase(),
    strictDelegate: raw.strict_delegate === undefined ? true : bool(pick(raw, "strict_delegate", "strictDelegate"), true),
    pollGuardEnabled: raw.poll_guard_enabled === undefined ? true : bool(pick(raw, "poll_guard_enabled", "pollGuardEnabled"), true),
    contextWarnPct: Math.round(thresholds.warn),
    contextCriticalPct: Math.round(thresholds.critical),
    ttlWarningEnabled: raw.ttl_warning_enabled === undefined ? true : bool(pick(raw, "ttl_warning_enabled", "ttlWarningEnabled")),
    ttlWarningMinutes: Math.round(clamp(ttlMinutesRaw, 1, 30)),
    language: languageRaw === "zh" || languageRaw === "en" ? languageRaw : "auto",
    theme: themeRaw === "light" || themeRaw === "dark" ? themeRaw : "auto",
    developerToolsEnabled:
      raw.developer_tools_enabled === undefined
        ? bool(pick(source, "developer_tools_enabled", "developerToolsEnabled"))
        : bool(pick(raw, "developer_tools_enabled", "developerToolsEnabled")),
    sidebarTitleStatus:
      raw.sidebar_title_status === undefined
        ? bool(
            pick(
              source,
              "sidebar_title_status",
              "sidebarTitleStatus",
            ),
            true,
          )
        : bool(
            pick(raw, "sidebar_title_status", "sidebarTitleStatus"),
            true,
          ),
    envOverrides: readEnvOverrides(source, raw),
  };
}

/**
 * Normalize an arbitrary settings response (snake_case or camelCase) into the
 * cockpit's `CockpitUiSettings` shape. Unknown/raw keys are dropped so a bridge
 * or reset response can never pollute the strongly-typed UI settings object.
 */
export function normalizeSettingsPatch(value: unknown): Partial<CockpitUiSettings> {
  const raw = rec(value);
  const out: Partial<CockpitUiSettings> = {};
  const granularity = str(pick(raw, "delegation_granularity", "delegationGranularity"));
  if (granularity === "coarse" || granularity === "balanced" || granularity === "fine") {
    out.delegationGranularity = granularity;
  }
  const executor = firstText(pick(raw, "default_executor", "defaultExecutor"));
  if (executor) out.defaultExecutor = executor.toLowerCase();
  const strict = pick(raw, "strict_delegate", "strictDelegate");
  if (typeof strict === "boolean") out.strictDelegate = strict;
  const pollGuard = pick(raw, "poll_guard_enabled", "pollGuardEnabled");
  if (typeof pollGuard === "boolean") out.pollGuardEnabled = pollGuard;
  const warn = num(pick(raw, "context_warn_pct", "contextWarnPct"));
  if (warn !== null) out.contextWarnPct = Math.round(warn);
  const critical = num(pick(raw, "context_critical_pct", "contextCriticalPct"));
  if (critical !== null) out.contextCriticalPct = Math.round(critical);
  const ttlEnabled = pick(raw, "ttl_warning_enabled", "ttlWarningEnabled");
  if (typeof ttlEnabled === "boolean") out.ttlWarningEnabled = ttlEnabled;
  const ttlMinutes = num(pick(raw, "ttl_warning_minutes", "ttlWarningMinutes"));
  if (ttlMinutes !== null) out.ttlWarningMinutes = Math.round(ttlMinutes);
  const language = str(pick(raw, "language"));
  if (language === "auto" || language === "zh" || language === "en") out.language = language;
  const developer = pick(raw, "developer_tools_enabled", "developerToolsEnabled");
  if (typeof developer === "boolean") out.developerToolsEnabled = developer;
  const sidebar = pick(raw, "sidebar_title_status", "sidebarTitleStatus");
  if (typeof sidebar === "boolean") out.sidebarTitleStatus = sidebar;
  const theme = str(pick(raw, "theme"));
  if (theme === "auto" || theme === "light" || theme === "dark") out.theme = theme;
  return out;
}

const BRAIN_STATES = new Set<CockpitBrainState>(["idle", "working", "warning", "error"]);

/**
 * Read the top-level brain signal. Old hosts that predate Backend Phase 1 are
 * upgraded from the same inputs the backend uses, so the orb is never stuck on
 * a stale hardcoded palette.
 */
export function normalizeBrain(
  source: Json,
  fallback: {
    lifecycle: CockpitLifecycle;
    activeSubagents: number;
    usedPct: number;
    warnPct: number;
    ttlRisk: boolean;
    pendingCount: number;
    attentionOpenCount: number;
  },
): CockpitBrain {
  const raw = rec(pick(source, "brain", "brain_state", "brainState"));
  const rawState = str(pick(raw, "state")).toLowerCase();
  const explicit = BRAIN_STATES.has(rawState as CockpitBrainState) ? (rawState as CockpitBrainState) : null;
  const brainActive = raw.brain_active !== undefined
    ? bool(pick(raw, "brain_active", "brainActive"))
    : fallback.lifecycle === "running";
  const activeSubagents = Math.max(
    0,
    num(pick(raw, "active_subagents", "activeSubagents")) ?? fallback.activeSubagents,
  );
  // Phase 1 decouples the Brain Orb from subagent failures/attention and from
  // cache-TTL expiry: only main-brain activity or main context pressure moves
  // the state. Those other signals get their own badges/pills.
  const derived: CockpitBrainState =
    brainActive || activeSubagents > 0
      ? "working"
      : fallback.usedPct >= fallback.warnPct
        ? "warning"
        : "idle";
  // Working always wins: either the main brain or any active subagent keeps
  // the orb in the luminous indigo state, even if an older payload says idle.
  const state: CockpitBrainState =
    brainActive || activeSubagents > 0 ? "working" : explicit ?? derived;
  const cacheTtlAlert =
    pick(raw, "cache_ttl_alert", "cacheTtlAlert") === undefined
      ? fallback.ttlRisk
      : bool(pick(raw, "cache_ttl_alert", "cacheTtlAlert"));
  const healthRaw = rec(pick(raw, "health_summary", "healthSummary"));
  const health_summary: CockpitBrainHealthSummary = {
    context_used_pct:
      num(pick(healthRaw, "context_used_pct", "contextUsedPct")) ?? fallback.usedPct,
    context_warn_pct:
      num(pick(healthRaw, "context_warn_pct", "contextWarnPct")) ?? fallback.warnPct,
    context_critical_pct:
      num(pick(healthRaw, "context_critical_pct", "contextCriticalPct")) ?? fallback.warnPct,
    cache_ttl_alert: cacheTtlAlert,
    cache_ttl_warning_enabled:
      pick(healthRaw, "cache_ttl_warning_enabled", "cacheTtlWarningEnabled") === undefined
        ? true
        : bool(pick(healthRaw, "cache_ttl_warning_enabled", "cacheTtlWarningEnabled")),
    active_subagents:
      num(pick(healthRaw, "active_subagents", "activeSubagents")) ?? activeSubagents,
    attention_open_count:
      num(pick(healthRaw, "attention_open_count", "attentionOpenCount")) ?? fallback.attentionOpenCount,
    pending_completions_count:
      num(pick(healthRaw, "pending_completions_count", "pendingCompletionsCount")) ?? fallback.pendingCount,
  };
  return {
    state,
    brain_active: brainActive,
    brainActive,
    active_subagents: activeSubagents,
    activeSubagents,
    source: firstText(pick(raw, "source"), brainActive ? "brain_active" : activeSubagents > 0 ? "subagents" : "idle"),
    reason: firstText(pick(raw, "reason")) || null,
    cache_ttl_alert: cacheTtlAlert,
    health_summary,
  };
}

export function normalizeExecutorStatuses(value: unknown, defaultExecutor: string): CockpitExecutorStatus[] {
  const fallback = defaultExecutor || "dsh";
  return arr(value)
    .map((entry): CockpitExecutorStatus | null => {
      const executor = rec(entry);
      const name = firstText(pick(executor, "name", "executor", "id")).toLowerCase();
      if (!name) return null;
      return {
        name,
        available: bool(pick(executor, "available", "ok", "found")),
        path: firstText(pick(executor, "path", "bin", "binary")),
        version: firstText(pick(executor, "version", "ver")),
        isDefault:
          bool(pick(executor, "is_default", "isDefault", "default")) ||
          (name === fallback && !arr(value).some((candidate) => bool(pick(rec(candidate), "is_default", "isDefault", "default")))),
      };
    })
    .filter((executor): executor is CockpitExecutorStatus => executor !== null);
}

function normalizeContext(contextRaw: unknown, source: Json, jobs: readonly JobView[]): CockpitContext {
  const context = rec(contextRaw);
  const settings = rec(pick(context, "settings"));
  const windowLimit = Math.max(1, num(pick(context, "window_limit", "windowLimit", "context_window", "contextWindow")) ?? 512_000);
  const tokens = Math.max(
    0,
    num(pick(context, "total_tokens", "totalTokens", "total_used_tokens", "totalUsedTokens", "used_tokens", "usedTokens", "tokens")) ?? 0,
  );
  const usedPct = pct100(pick(context, "used_pct", "usedPct")) ?? clamp((tokens / windowLimit) * 100, 0, 100);
  const warnLine = Math.max(
    1,
    num(
      pick(
        context,
        "warn_tokens",
        "warnTokens",
        "warn_line",
        "warnLine",
        "compact_warn_tokens",
        "compactWarnTokens",
      ),
    ) ??
      num(pick(settings, "compact_warn_tokens", "compactWarnTokens")) ??
      150_000,
  );
  const reservePct = clamp(pct100(pick(context, "autocompact_buffer_pct", "autocompactBufferPct", "reserve_pct", "reservePct")) ?? 5, 0, 40);
  const turnSummary = rec(pick(context, "turn_summary", "turnSummary"));
  const cacheHitRaw =
    pct(pick(context, "cache_hit_rate", "cacheHitRate")) ??
    pct(pick(turnSummary, "latest_cache_hit_rate", "latestCacheHitRate")) ??
    weightedCacheHit(jobs);
  const sessionTurns = readSessionTurns({
    ...context,
    turns: pick(context, "turns", "recent_turns", "recentTurns"),
  });
  const fallbackTurns = sessionTurns.length === 0 ? executorTurns(jobs) : [];
  const turns = sessionTurns.length > 0 ? sessionTurns : fallbackTurns;
  const idleSec = num(pick(context, "idle_sec", "idleSec"));
  const latestColdStart = bool(pick(context, "is_latest_cold_start", "isLatestColdStart"));
  const ttlRisk =
    bool(pick(context, "ttl_risk", "ttlRisk", "cache_ttl_risk", "cacheTtlRisk")) ||
    bool(pick(source, "ttl_risk", "ttlRisk"));
  const ttlLeftRaw = num(
    pick(context, "ttl_remaining_sec", "ttlRemainingSec", "ttl_left_sec", "ttlLeftSec", "ttl_left", "ttlLeft"),
  );
  const fallbackTtl = ttlRisk && idleSec !== null ? Math.max(0, 300 - idleSec) : 0;
  const ttlLeftSec = ttlLeftRaw ?? fallbackTtl;
  const cacheDrop =
    bool(pick(context, "cache_drop", "cacheDrop")) ||
    (bool(pick(turnSummary, "latest_is_cold_start", "latestIsColdStart")) &&
      bool(pick(context, "unexpected_drop", "unexpectedDrop")));
  const hasSegments =
    arr(context.buckets).length > 0 || Object.keys(rec(pick(context, "segments", "segs"))).length > 0;
  const buckets = arr(context.buckets)
    .map(readContextBucket)
    .filter((bucket): bucket is CockpitContextBucket => bucket !== null);
  const warnPctRaw = num(pick(context, "warn_pct", "warnPct", "context_warn_pct", "contextWarnPct"));
  const criticalPctRaw = num(pick(context, "critical_pct", "criticalPct", "context_critical_pct", "contextCriticalPct"));
  const thresholds = clampContextThresholds(
    clamp(pct100(warnPctRaw) ?? 60, CONTEXT_WARN_MIN, CONTEXT_WARN_MAX),
    pct100(criticalPctRaw) ?? 80,
  );
  const warnPct = thresholds.warn;
  const criticalPct = thresholds.critical;
  const ttlWarningEnabled = context.ttl_warning_enabled === undefined
    ? true
    : bool(pick(context, "ttl_warning_enabled", "ttlWarningEnabled"));
  const ttlWindowSec = Math.max(60, num(pick(context, "ttl_window_sec", "ttlWindowSec")) ?? 300);
  const ttlRemainingSec = Math.max(
    0,
    num(pick(context, "ttl_remaining_sec", "ttlRemainingSec")) ?? Math.max(0, ttlWindowSec - (idleSec ?? 0)),
  );
  const mainSessionUsage = readComparisonMain(
    pick(context, "main_session_usage", "mainSessionUsage", "session_usage", "sessionUsage"),
  );
  const sessionUsage = readComparisonMain(pick(context, "session_usage", "sessionUsage"));
  return {
    conversationId: firstText(pick(context, "conversation_id", "conversationId")),
    hasData: tokens > 0 || hasSegments || sessionTurns.length > 0 || jobs.length > 0,
    tokens,
    windowLimit,
    usedPct,
    warnLine,
    reservePct,
    cacheHit: cacheHitRaw,
    cacheDrop,
    latestColdStart,
    ttlRisk,
    ttlLeftSec,
    idleSec,
    segments: readSegments(context, tokens, windowLimit),
    turns,
    turnSource: sessionTurns.length > 0 ? "session" : fallbackTurns.length > 0 ? "executors" : "none",
    compactAt: turns === sessionTurns ? compactCheckpoint(context) : null,
    compactionCount: Math.max(0, num(pick(context, "compaction_count", "compactionCount")) ?? 0),
    settings,
    totalUsedTokens: Math.max(0, num(pick(context, "total_used_tokens", "totalUsedTokens")) ?? tokens),
    buckets,
    turnSummary,
    ttlWarningEnabled,
    ttlWindowSec,
    ttlRemainingSec,
    warnPct,
    criticalPct,
    activeProjectRoot: firstText(pick(context, "active_project_root", "activeProjectRoot")),
    sessionUsage: sessionUsage.hasData ? sessionUsage : mainSessionUsage,
    mainSessionUsage,
  };
}

function normalizeLedger(source: Json, jobs: readonly JobView[], context: CockpitContext): CockpitLedger {
  const ledger = rec(pick(source, "ledger", "savings_ledger", "savingsLedger"));
  const contextRaw = rec(pick(source, "context"));
  const localTokens =
    num(pick(ledger, "local_tokens", "localTokens", "executor_tokens", "executorTokens")) ??
    num(pick(contextRaw, "local_tokens", "localTokens")) ??
    jobs.reduce((total, job) => total + job.tokens, 0);
  const localTurns =
    num(pick(ledger, "local_turns", "localTurns", "executor_turns", "executorTurns")) ??
    num(pick(contextRaw, "local_turns", "localTurns")) ??
    jobs.reduce((total, job) => total + job.turns, 0);
  const costValues = jobs.map((job) => job.cost).filter((cost): cost is number => cost !== null);
  const localCost =
    num(pick(ledger, "local_cost_usd", "localCostUsd", "executor_cost_usd", "executorCostUsd")) ??
    num(pick(contextRaw, "local_cost_usd", "localCostUsd")) ??
    (costValues.length ? costValues.reduce((total, cost) => total + cost, 0) : null);
  const brainTokens =
    num(pick(ledger, "brain_tokens", "brainTokens", "antigravity_tokens", "antigravityTokens")) ??
    num(pick(contextRaw, "brain_tokens", "brainTokens")) ??
    num(pick(source, "brain_tokens", "brainTokens")) ??
    (context.hasData ? context.tokens : null);
  const brainTurns =
    num(pick(ledger, "brain_turns", "brainTurns", "antigravity_turns", "antigravityTurns")) ??
    num(pick(contextRaw, "brain_turns", "brainTurns")) ??
    num(pick(rec(contextRaw.turn_summary), "all_turns", "allTurns")) ??
    null;
  const offloadPct =
    pct(pick(ledger, "offload_pct", "offloadPct")) ??
    pct(pick(contextRaw, "offload_pct", "offloadPct")) ??
    null;
  const savedTokens =
    num(pick(ledger, "saved_tokens_estimate", "savedTokensEstimate", "saved_tokens", "savedTokens")) ??
    num(pick(contextRaw, "saved_tokens_estimate", "savedTokensEstimate", "saved_tokens", "savedTokens")) ??
    null;
  const providedNote = firstText(pick(ledger, "saved_note", "savedNote", "callout"));
  let savedNote = providedNote;
  if (!savedNote) {
    if (brainTokens !== null && localTokens > 0 && brainTokens + localTokens > 0) {
      const share = Math.round((localTokens / (brainTokens + localTokens)) * 100);
      savedNote = t("cockpit.savedShare", { share });
    } else {
      savedNote = t("cockpit.savedLocal");
    }
  }
  return {
    brainTokens,
    brainTurns,
    localTokens,
    localTurns,
    localCost,
    offloadPct,
    savedTokens,
    savedNote,
  };
}

function usageBucket(value: unknown): CockpitUsageBucket {
  const bucket = rec(value);
  return {
    tokens: Math.max(0, num(pick(bucket, "tok", "tokens", "total_tokens", "totalTokens")) ?? 0),
    cost: num(pick(bucket, "cost", "cost_usd", "costUsd", "local_cost_usd", "localCostUsd")),
    inputTokens: num(pick(bucket, "input_tokens", "inputTokens")) ?? undefined,
    outputTokens: num(pick(bucket, "output_tokens", "outputTokens")) ?? undefined,
    cacheHitRate: pct(pick(bucket, "cache_hit_rate", "cacheHitRate")),
    coldStartCount: num(pick(bucket, "cold_start_count", "coldStartCount")) ?? undefined,
    localTokens: num(pick(bucket, "local_tokens", "localTokens")) ?? undefined,
    localCost: num(pick(bucket, "local_cost_usd", "localCostUsd")) ?? undefined,
    totalJobs: num(pick(bucket, "total_jobs", "totalJobs")) ?? undefined,
  };
}

function normalizeUsage(source: Json, contextRaw: Json, jobs: readonly JobView[]): CockpitUsage {
  const usage = rec(pick(source, "usage", "usage_windows", "usageWindows")) || rec(pick(contextRaw, "usage"));
  const fiveHour = usageBucket(pick(usage, "5h", "five_hour", "fiveHour"));
  const sinceReset = usageBucket(pick(usage, "reset", "since_reset", "sinceReset"));
  const contextFiveHour = usageBucket(pick(contextRaw, "usage_5h", "usage5h"));
  const contextSinceReset = usageBucket(pick(contextRaw, "usage_since_reset", "usageSinceReset"));
  const totalTokens = jobs.reduce((total, job) => total + job.tokens, 0);
  const costValues = jobs.map((job) => job.cost).filter((cost): cost is number => cost !== null);
  const totalCost = costValues.length ? costValues.reduce((total, cost) => total + cost, 0) : null;
  const hasContextFiveHour = pick(contextRaw, "usage_5h", "usage5h") !== undefined;
  const hasContextSinceReset = pick(contextRaw, "usage_since_reset", "usageSinceReset") !== undefined;
  return {
    fiveHour:
      hasContextFiveHour
        ? contextFiveHour
        : fiveHour.tokens || fiveHour.cost !== null
          ? fiveHour
          : { tokens: totalTokens, cost: totalCost },
    sinceReset:
      hasContextSinceReset
        ? contextSinceReset
        : sinceReset.tokens || sinceReset.cost !== null
          ? sinceReset
          : { tokens: totalTokens, cost: totalCost },
  };
}

/* ------------------------------------------------------------------ *
 * Pulse / hotspot / progress
 * ------------------------------------------------------------------ */

function pulseFor(lifecycle: CockpitLifecycle, jobs: readonly JobView[], nodes: readonly CockpitNode[]): { text: string; tip: string } {
  const workers = nodes.filter((node) => node.col === 1);
  const first = jobs.find((job) => job.loopHealth === "tripped") ?? jobs.find(isFailed) ?? jobs.find(isIdleStalled) ?? jobs.find(isLoopWarning) ?? jobs.find(gateWarn) ?? jobs[0];
  const name = first ? `${vendorLabel(first.vendor)} · ${first.title}` : "";
  if (lifecycle === "tripped") {
    const count = Math.max(1, jobs.filter((job) => job.loopHealth === "tripped" || isFailed(job) || gateFailed(job)).length);
    return {
      text: t("cockpit.pulse.failureText", {
        n: count,
        name: name ? ` · ${first?.title ?? ""}` : "",
      }),
      tip: t("cockpit.pulse.failureTip", { name }),
    };
  }
  if (lifecycle === "warn") {
    const stalled = jobs.filter(isIdleStalled);
    if (stalled.length > 0) {
      const target = stalled[0];
      const idle = formatCompact(target.idleSec);
      return {
        text: t("cockpit.pulse.stalledText", {
          n: stalled.length,
          idle,
          target: target ? ` · ${target.title}` : "",
        }),
        tip: t("cockpit.pulse.stalledTip", {
          vendor: vendorLabel(target.vendor),
          title: target.title,
          idle,
        }),
      };
    }
    const loopWarn = jobs.filter(isLoopWarning);
    if (loopWarn.length > 0) {
      const target = loopWarn[0];
      return {
        text: t("cockpit.pulse.loopText", {
          n: loopWarn.length,
          target: target ? ` · ${target.title}` : "",
        }),
        tip: t("cockpit.pulse.loopTip", {
          vendor: vendorLabel(target.vendor),
          title: target.title,
        }),
      };
    }
    const gateJobs = jobs.filter(gateWarn);
    const count = Math.max(1, gateJobs.length);
    const target = gateJobs[0] ?? first;
    return {
      text: t("cockpit.pulse.gateText", {
        n: count,
        target: target ? ` · ${target.title}` : "",
      }),
      tip: target
        ? t("cockpit.pulse.gateTip", { detail: gateDetailText(target) })
        : t("cockpit.pulse.gateTipNone"),
    };
  }
  if (lifecycle === "running") {
    const running = jobs.filter(isRunning).length || workers.length;
    return {
      text: t("cockpit.pulse.runningText", { n: running }),
      tip: t("cockpit.pulse.runningTip", { n: running }),
    };
  }
  if (lifecycle === "done") {
    const passed = jobs.filter(isDone).length || workers.length;
    return {
      text: t("cockpit.pulse.doneText", { n: passed }),
      tip: t("cockpit.pulse.doneTip"),
    };
  }
  return { text: t("cockpit.pulse.idleText"), tip: t("cockpit.pulse.idleTip") };
}

function hotspotFor(jobs: readonly JobView[], nodes?: readonly CockpitNode[]): CockpitHotspot | null {
  const current = latestHealthJobs(jobs);
  let candidates = current;
  if (nodes && nodes.length > 0) {
    const byId = new Map(jobs.map((job) => [job.id, job]));
    const nodeFor = (job: JobView): CockpitNode | undefined => {
      const root = chainRootFor(job, byId);
      return nodes.find((node) => node.id === root || node.jobId === job.id);
    };
    // Only surface a hotspot while its folded chain still has open attention.
    candidates = current.filter((job) => nodeFor(job)?.attention.active !== false);
  }
  const failed =
    candidates.find((job) => job.loopHealth === "tripped") ??
    candidates.find(isFailed) ??
    candidates.find(gateFailed);
  if (failed) {
    const reason =
      failed.loopHealth === "tripped"
        ? t("cockpit.failureReason.tripped")
        : gateFailed(failed)
          ? t("cockpit.failureReason.gate", { detail: gateDetailText(failed) })
          : t("cockpit.failureReason.failed");
    return {
      jobId: failed.id,
      danger: true,
      title: failed.title,
      text: t("cockpit.failureTip.failed", {
        vendor: vendorLabel(failed.vendor),
        title: failed.title,
        reason,
      }),
    };
  }
  const stalled = candidates.find(isIdleStalled);
  if (stalled) {
    return {
      jobId: stalled.id,
      danger: false,
      title: stalled.title,
      text: t("cockpit.failureTip.stalled", {
        vendor: vendorLabel(stalled.vendor),
        title: stalled.title,
        idle: formatCompact(stalled.idleSec),
      }),
    };
  }
  const loopWarn = candidates.find(isLoopWarning);
  if (loopWarn) {
    return {
      jobId: loopWarn.id,
      danger: false,
      title: loopWarn.title,
      text: t("cockpit.failureTip.loop", {
        vendor: vendorLabel(loopWarn.vendor),
        title: loopWarn.title,
      }),
    };
  }
  const gateJob = candidates.find(gateWarn);
  if (gateJob) {
    return {
      jobId: gateJob.id,
      danger: false,
      title: gateJob.title,
      text: t("cockpit.failureTip.gate", {
        vendor: vendorLabel(gateJob.vendor),
        title: gateJob.title,
        detail: gateDetailText(gateJob),
      }),
    };
  }
  return null;
}

function hotspotFromPayload(
  pulse: Json,
  jobs: readonly JobView[],
  nodes?: readonly CockpitNode[],
): CockpitHotspot | null {
  const hotspot = rec(pick(pulse, "hotspot"));
  const jobId = firstText(pick(hotspot, "job_id", "jobId"));
  if (!jobId) return hotspotFor(jobs, nodes);
  const node = nodes?.find((candidate) => candidate.id === jobId || candidate.jobId === jobId);
  if (node && node.attention.resolved && !node.attention.active) {
    // A stale payload hotspot must not outlive a retry/downstream/dismissed fix.
    return hotspotFor(jobs, nodes);
  }
  const title = firstText(pick(hotspot, "title"), jobs.find((job) => job.id === jobId)?.title, jobId);
  const severity = str(pick(hotspot, "severity")).toLowerCase();
  return {
    jobId,
    danger: severity === "critical" || severity === "danger",
    title,
    text: firstText(pick(hotspot, "message", "text", "detail")),
  };
}

function progressFor(lifecycle: CockpitLifecycle, nodes: readonly CockpitNode[]): string {
  const workers = nodes.filter((node) => node.col === 1);
  if (workers.length === 0) return t("cockpit.progress.none");
  const passed = workers.filter((node) => node.tone === "pass").length;
  const running = workers.filter((node) => ACTIVE_TONES.has(node.tone)).length;
  if (lifecycle === "done") {
    return t("cockpit.progress.done", { count: workers.length });
  }
  if (lifecycle === "tripped") {
    return t("cockpit.progress.tripped", {
      count: workers.length,
      bad: workers.length - passed,
    });
  }
  return running
    ? t("cockpit.progress.parallel", { passed, count: workers.length, running })
    : t("cockpit.progress.running", { passed, count: workers.length });
}

function normalizeSession(source: Json, context: CockpitContext): CockpitSession {
  const session = rec(pick(source, "session"));
  const conversationId = firstText(
    pick(session, "conversation_id", "conversationId"),
    context.conversationId,
  );
  const title = firstText(
    pick(session, "title"),
    pick(rec(pick(source, "context")), "title"),
  );
  const rawSource = str(pick(session, "source")).toLowerCase();
  const resolvedSource: CockpitSession["source"] =
    rawSource === "explicit" ||
    rawSource === "host" ||
    rawSource === "hook_active" ||
    rawSource === "monitor" ||
    rawSource === "bound" ||
    rawSource === "unbound"
      ? rawSource
      : "none";
  const unbound =
    bool(pick(session, "unbound")) || resolvedSource === "unbound";
  const recentSessions = arr(pick(session, "recent_sessions", "recentSessions"))
    .map((entry): CockpitRecentSession | null => {
      const item = rec(entry);
      const id = firstText(pick(item, "conversation_id", "conversationId", "id"));
      if (!id) return null;
      return {
        conversationId: id,
        title: firstText(pick(item, "title"), id.slice(0, 8)),
        updatedAt: stamp(pick(item, "updated_at", "updatedAt")) ?? 0,
        jobCount: Math.max(0, num(pick(item, "job_count", "jobCount")) ?? 0),
        active: bool(pick(item, "active")),
        projectRoot: firstText(pick(item, "project_root", "projectRoot")),
        projectName: firstText(pick(item, "project_name", "projectName")),
      };
    })
    .filter((entry): entry is CockpitRecentSession => entry !== null)
    .slice(0, 10);
  return {
    conversationId: unbound ? "" : conversationId,
    title: unbound ? "" : title,
    scoped: session.scoped === true,
    source: resolvedSource,
    pinned:
      !unbound &&
      (bool(pick(session, "pinned")) ||
        resolvedSource === "explicit" ||
        resolvedSource === "host"),
    unbound,
    openedAt: unbound ? stamp(pick(session, "opened_at", "openedAt")) : null,
    recentSessions,
  };
}

function normalizePendingCompletions(source: Json): CockpitPendingCompletion[] {
  return arr(pick(source, "pending_completions", "pendingCompletions"))
    .map((entry): CockpitPendingCompletion | null => {
      const item = rec(entry);
      const jobId = firstText(pick(item, "job_id", "jobId", "id"));
      if (!jobId) return null;
      return {
        id: firstText(pick(item, "id"), jobId),
        jobId,
        title: firstText(
          pick(item, "task_title", "taskTitle", "title"),
          t("cockpit.completedTask"),
        ),
        executor: firstText(pick(item, "executor", "agent")),
        completedAt: num(pick(item, "completed_at", "completedAt", "finished_at", "finishedAt")),
        wakeDeferredAt: num(pick(item, "wake_deferred_at", "wakeDeferredAt")),
      };
    })
    .filter((item): item is CockpitPendingCompletion => item !== null);
}

function scorecardExecutor(value: unknown): CockpitSessionScorecardExecutor {
  const entry = rec(value);
  return {
    tasks: Math.max(0, num(pick(entry, "tasks", "count")) ?? 0),
    tokens: Math.max(0, num(pick(entry, "tokens", "tok")) ?? 0),
    tokenShare: pct(pick(entry, "token_share", "tokenShare", "share")) ?? 0,
  };
}

function deriveScorecard(
  jobs: readonly JobView[],
  context: CockpitContext,
  pendingCount: number,
): CockpitSessionScorecard {
  let completed = 0;
  let running = 0;
  let failed = 0;
  let tokens = 0;
  let cached = 0;
  let input = 0;
  let toolCalls = 0;
  let wallMs = 0;
  let netNew = 0;
  const byExecutor = {
    dsh: { tasks: 0, tokens: 0, tokenShare: 0 },
    claude: { tasks: 0, tokens: 0, tokenShare: 0 },
    codex: { tasks: 0, tokens: 0, tokenShare: 0 },
  };
  for (const job of jobs) {
    if (isDone(job)) completed += 1;
    else if (isRunning(job)) running += 1;
    else if (isFailed(job) || gateFailed(job)) failed += 1;
    tokens += job.tokens;
    cached += job.cachedTokens;
    input += job.inputTokens;
    toolCalls += job.toolCalls;
    wallMs += Math.round(job.elapsedSec * 1000);
    netNew += job.netNewInput;
    if (job.executor === "dsh" || job.executor === "claude" || job.executor === "codex") {
      byExecutor[job.executor].tasks += 1;
      byExecutor[job.executor].tokens += job.tokens;
    }
  }
  for (const key of Object.keys(byExecutor) as Array<keyof typeof byExecutor>) {
    byExecutor[key].tokenShare = tokens > 0 ? Math.round((byExecutor[key].tokens / tokens) * 1000) / 10 : 0;
  }
  const combined = tokens + context.tokens;
  return {
    tasksTotal: jobs.length,
    tasksCompleted: completed,
    tasksRunning: running,
    tasksFailed: failed,
    subagentTokensTotal: tokens,
    subagentCachedTokens: cached,
    subagentCacheHitRate: input > 0 ? Math.round((cached / input) * 10_000) / 100 : 0,
    subagentToolCalls: toolCalls,
    subagentWallMs: wallMs,
    byExecutor,
    brainContextTokens: context.tokens,
    brainContextLimit: context.windowLimit,
    brainUsedPct: context.usedPct,
    offloadRatio: combined > 0 ? Math.round((tokens / combined) * 1000) / 10 : 0,
    offloadRatioBasis:
      t("cockpit.savedBasisShare"),
    estimatedBrainTokensSaved: netNew,
    estimatedBrainTokensSavedBasis:
      t("cockpit.savedBasisNet"),
    pendingCompletionsCount: pendingCount,
    comparison: {
      // Never fabricate a main-session row from subagent telemetry. When the
      // backend has no main-session usage, render an explicit empty brain row
      // (zeros / null cache rate) instead of mixing subagent cached tokens in.
      main: context.mainSessionUsage.hasData
        ? { ...context.mainSessionUsage }
        : emptyComparisonMain(),
      subagents: {
        totalTokens: tokens,
        cachedTokens: cached,
        uncachedInputTokens: Math.max(0, input - cached),
        outputTokens: Math.max(0, tokens - input),
        cacheHitRate: input > 0 ? Math.round((cached / input) * 10_000) / 100 : null,
        jobCount: jobs.length,
        toolCalls,
        hasData: jobs.length > 0 && tokens > 0,
      },
    },
  };
}

function normalizeScorecard(
  source: Json,
  jobs: readonly JobView[],
  context: CockpitContext,
  pendingCount: number,
): CockpitSessionScorecard {
  const fallback = deriveScorecard(jobs, context, pendingCount);
  const raw = rec(pick(source, "session_scorecard", "sessionScorecard", "scorecard"));
  if (Object.keys(raw).length === 0) return fallback;
  const byExecutorRaw = rec(pick(raw, "by_executor", "byExecutor"));
  return {
    tasksTotal: Math.max(0, num(pick(raw, "tasks_total", "tasksTotal")) ?? fallback.tasksTotal),
    tasksCompleted: Math.max(0, num(pick(raw, "tasks_completed", "tasksCompleted")) ?? fallback.tasksCompleted),
    tasksRunning: Math.max(0, num(pick(raw, "tasks_running", "tasksRunning")) ?? fallback.tasksRunning),
    tasksFailed: Math.max(0, num(pick(raw, "tasks_failed", "tasksFailed")) ?? fallback.tasksFailed),
    subagentTokensTotal:
      num(pick(raw, "subagent_tokens_total", "subagentTokensTotal")) ?? fallback.subagentTokensTotal,
    subagentCachedTokens:
      num(pick(raw, "subagent_cached_tokens", "subagentCachedTokens")) ?? fallback.subagentCachedTokens,
    subagentCacheHitRate:
      pct(pick(raw, "subagent_cache_hit_rate", "subagentCacheHitRate")) ?? fallback.subagentCacheHitRate,
    subagentToolCalls:
      num(pick(raw, "subagent_tool_calls", "subagentToolCalls")) ?? fallback.subagentToolCalls,
    subagentWallMs: num(pick(raw, "subagent_wall_ms", "subagentWallMs")) ?? fallback.subagentWallMs,
    byExecutor: {
      dsh: Object.keys(rec(pick(byExecutorRaw, "dsh"))).length
        ? scorecardExecutor(pick(byExecutorRaw, "dsh"))
        : fallback.byExecutor.dsh,
      claude: Object.keys(rec(pick(byExecutorRaw, "claude"))).length
        ? scorecardExecutor(pick(byExecutorRaw, "claude"))
        : fallback.byExecutor.claude,
      codex: Object.keys(rec(pick(byExecutorRaw, "codex"))).length
        ? scorecardExecutor(pick(byExecutorRaw, "codex"))
        : fallback.byExecutor.codex,
    },
    brainContextTokens:
      num(pick(raw, "brain_context_tokens", "brainContextTokens")) ?? fallback.brainContextTokens,
    brainContextLimit:
      num(pick(raw, "brain_context_limit", "brainContextLimit")) ?? fallback.brainContextLimit,
    brainUsedPct: pct100(pick(raw, "brain_used_pct", "brainUsedPct")) ?? fallback.brainUsedPct,
    offloadRatio: pct100(pick(raw, "offload_ratio", "offloadRatio")) ?? fallback.offloadRatio,
    offloadRatioBasis:
      firstText(pick(raw, "offload_ratio_basis", "offloadRatioBasis")) || fallback.offloadRatioBasis,
    estimatedBrainTokensSaved:
      num(pick(raw, "estimated_brain_tokens_saved", "estimatedBrainTokensSaved")) ??
      fallback.estimatedBrainTokensSaved,
    estimatedBrainTokensSavedBasis:
      firstText(pick(raw, "estimated_brain_tokens_saved_basis", "estimatedBrainTokensSavedBasis")) ||
      fallback.estimatedBrainTokensSavedBasis,
    pendingCompletionsCount:
      num(pick(raw, "pending_completions_count", "pendingCompletionsCount")) ?? pendingCount,
    comparison: (() => {
      const comparison = rec(pick(raw, "comparison"));
      if (Object.keys(comparison).length === 0) return fallback.comparison;
      return {
        main: Object.keys(rec(pick(comparison, "main"))).length
          ? readComparisonMain(pick(comparison, "main"))
          : fallback.comparison.main,
        subagents: Object.keys(rec(pick(comparison, "subagents"))).length
          ? readComparisonSubagents(pick(comparison, "subagents"))
          : fallback.comparison.subagents,
      };
    })(),
  };
}

/* ------------------------------------------------------------------ *
 * Public normalizer
 * ------------------------------------------------------------------ */

export function normalizeCockpitState(raw: unknown): CockpitState {
  const root = rec(raw);
  const nested = rec(pick(root, "dashboard_state", "dashboardState", "dashboard", "state", "data"));
  // Nested dashboard payloads act as *defaults*: explicit top-level cockpit keys
  // (`context`, `topology`, `priority_state`, …) always win.
  const source: Json = Object.keys(nested).length ? { ...nested, ...root } : root;
  const jobs = arr(pick(source, "jobs", "tasks", "workers"))
    .map(readJob)
    .filter((job): job is JobView => job !== null);
  const scopeBatchId = firstText(
    pick(source, "focus_batch_id", "focusBatchId"),
    pick(rec(pick(source, "topology")), "batch_id", "batchId"),
  );
  // The server scopes the payload to the focused batch; retain that id so
  // read-only actions (details/cancel) can still identify their job.
  for (const job of jobs) {
    if (!job.batchId) job.batchId = scopeBatchId;
  }

  const priority = rec(pick(source, "priority_state", "priorityState"));
  const priorityLifecycle =
    normalizeLifecycle(pick(source, "priority_state", "priorityState")) ??
    normalizeLifecycle(pick(priority, "lifecycle", "state", "tone", "level")) ??
    normalizeLifecycle(pick(source, "lifecycle", "status"));
  const lifecycle = priorityLifecycle ?? lifecycleFor(jobs);

  const topology = rec(pick(source, "topology", "topology_state", "topologyState"));
  const parsedProvidedNodes = readTopologyNodes(topology.nodes, jobs, lifecycle);
  const foldedProvided = foldTopologyNodes(parsedProvidedNodes, jobs);
  const providedNodes = foldedProvided.nodes;
  const derived = buildNodes(jobs, lifecycle);
  const nodes = providedNodes.length > 0 ? providedNodes : derived.nodes;
  const rawEdges = arr(topology.edges);
  let edges: CockpitEdge[];
  if (rawEdges.length) {
    const seen = new Set<string>();
    edges = [];
    for (const entry of rawEdges) {
      const edge = rec(entry);
      const rawFrom = firstText(pick(edge, "from", "source", "source_id", "sourceId"));
      const rawTo = firstText(pick(edge, "to", "target", "target_id", "targetId"));
      if (!rawFrom || !rawTo) continue;
      const from = foldedProvided.alias.get(rawFrom) ?? rawFrom;
      const to = foldedProvided.alias.get(rawTo) ?? rawTo;
      if (from === to) continue;
      const key = `${from}\u0000${to}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const rawTone = str(pick(edge, "tone", "state")).toLowerCase();
      const tone: CockpitTone =
        rawTone === "pass" || rawTone === "run" || rawTone === "warn" || rawTone === "fail" || rawTone === "queued" || rawTone === "verify"
          ? rawTone
          : nodes.find((node) => node.id === to)?.tone ?? "queued";
      edges.push({ from, to, tone });
    }
  } else if (providedNodes.length > 0) {
    edges = edgesForNodes(nodes);
  } else {
    edges = derived.edges;
  }

  const pulseRaw = pick(source, "pulse", "priority_pulse", "priorityPulse");
  const pulseObject = rec(pulseRaw);
  const computedPulse = pulseFor(lifecycle, jobs, nodes);
  // Derive the status strip from the actual job states. A stale backend pulse
  // label used to show a scary triangle while merely running (or hide the real
  // warning), which is exactly the false-alarm behaviour we must avoid.
  const pulseText = computedPulse.text;
  const pulseTip = computedPulse.tip;

  const contextRaw = rec(pick(source, "context", "context_breakdown", "contextBreakdown"));
  const context = normalizeContext(contextRaw, source, jobs);
  const ledger = normalizeLedger(source, jobs, context);
  const session = normalizeSession(source, context);
  const pendingCompletions = normalizePendingCompletions(source);
  const pendingCompletionsCount =
    Math.max(0, num(pick(source, "pending_completions_count", "pendingCompletionsCount")) ?? pendingCompletions.length);
  const scorecard = normalizeScorecard(source, jobs, context, pendingCompletionsCount);
  const settings = normalizeSettings(source, context);
  const brain = normalizeBrain(source, {
    lifecycle,
    activeSubagents: nodes.filter((node) => node.id !== "brain" && node.tone === "run").length,
    usedPct: context.usedPct,
    warnPct: context.warnPct,
    ttlRisk: context.ttlRisk,
    pendingCount: pendingCompletionsCount,
    attentionOpenCount: Math.max(
      num(pick(source, "attention_open_count", "attentionOpenCount")) ?? 0,
      nodes.filter((node) => node.attention.active).length,
    ),
  });
  const executors = normalizeExecutorStatuses(
    pick(source, "executors"),
    firstText(pick(source, "default_executor", "defaultExecutor"), settings.defaultExecutor),
  );
  const attentionOpenCount =
    num(pick(source, "attention_open_count", "attentionOpenCount")) ??
    nodes.filter((node) => node.attention.active).length;

  const projectRaw = rec(pick(source, "active_project", "activeProject", "project"));
  const projectName =
    firstText(
      pick(projectRaw, "project_name", "projectName"),
      pick(source, "project_name", "projectName"),
    ) || t("cockpit.currentProject");
  const capabilitiesRaw = rec(pick(source, "capabilities"));
  const hasCapabilities = Object.keys(capabilitiesRaw).length > 0;
  const capabilities: CockpitCapabilities = {
    dsh: hasCapabilities ? bool(pick(capabilitiesRaw, "dsh")) : true,
    claude: hasCapabilities ? bool(pick(capabilitiesRaw, "claude")) : true,
    codex: hasCapabilities ? bool(pick(capabilitiesRaw, "codex")) : true,
    agentapi: hasCapabilities ? bool(pick(capabilitiesRaw, "agentapi")) : true,
  };

  return {
    lifecycle,
    pulseText,
    pulseTip,
    granularity: normalizeGranularity(pick(source, "delegation_granularity", "delegationGranularity", "granularity")),
    projectName,
    progress: firstText(pick(source, "progress"), progressFor(lifecycle, nodes)),
    capabilities,
    nodes,
    edges,
    hotspot: hotspotFromPayload(pulseObject, jobs, nodes),
    context,
    ledger,
    usage: normalizeUsage(source, contextRaw, jobs),
    degraded: bool(pick(source, "degraded", "offline")),
    session,
    pendingCompletions,
    pendingCompletionsCount,
    scorecard,
    brain,
    settings,
    executors,
    attentionOpenCount: Math.max(0, attentionOpenCount),
    projectRoot: firstText(pick(source, "project_root", "projectRoot"), context.activeProjectRoot),
  };
}

export const COCKPIT_SEGMENT_LABELS: Record<CockpitSegmentKey, string> = {
  system: t("cockpit.system"),
  tools: t("cockpit.tools"),
  mcp: t("cockpit.mcp"),
  rules: t("cockpit.rules"),
  history: t("cockpit.history"),
};
export const GATE_LABELS = GATE_DEFS.map((def) => ({
  key: def.key,
  label: t(def.labelKey),
}));
