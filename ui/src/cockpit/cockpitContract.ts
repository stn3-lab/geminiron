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

import { normalizeOrbState, vendorFrom } from "../orbs";
import type { OrbState, OrbVendor } from "../orbs";

export type CockpitLifecycle = "tripped" | "warn" | "running" | "done" | "idle";
export type CockpitGranularity = "coarse" | "balanced" | "fine";
export type CockpitTone = "run" | "pass" | "warn" | "fail" | "queued" | "verify";
export type CockpitGateStatus = "pass" | "fail" | "warn" | "pending" | "missing";
export type CockpitReviewStatus = "none" | "pending" | "approved" | "rejected";
export type CockpitUsageWindow = "5h" | "reset";

export interface CockpitGate {
  key: string;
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
}

export interface CockpitNode {
  id: string;
  title: string;
  subtitle: string;
  vendor: OrbVendor;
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
  activity: string;
  note: string;
  gates: CockpitGate[];
  review: CockpitReview | null;
  files: CockpitFile[];
  logTail: string[];
  summary: string;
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
}

/** Calm standalone-mode hint when no external executor CLI is available. */
export function standaloneReadinessHint(
  state: Pick<CockpitState, "lifecycle" | "capabilities">,
): string | null {
  if (state.lifecycle !== "idle") return null;
  return state.capabilities.claude === false && state.capabilities.codex === false
    ? "仅上下文监控 · 未检测到 claude / codex CLI"
    : null;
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
  openFileDiff?(path: string): Promise<void>;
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

function bool(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") return /^(1|true|yes|on)$/i.test(value.trim());
  return false;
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
}

interface JobView {
  id: string;
  title: string;
  batchId: string;
  executor: string;
  vendor: OrbVendor;
  status: string;
  stage: string;
  orbState: OrbState | null;
  loopHealth: string;
  idleSec: number;
  summary: string;
  activity: string;
  startedAt: number | null;
  finishedAt: number | null;
  checks: JobCheck[];
  gateStatus: string;
  diffStat: string;
  elapsedSec: number;
  diffScope: { filesChanged: number; insertions: number; deletions: number; outside: string[] } | null;
  review: { status: string; crossReviewed: boolean; reviewer: string; summary: string } | null;
  files: CockpitFile[];
  logTail: string[];
  tokens: number;
  turns: number;
  cost: number | null;
  cacheHit: number | null;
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
    path = arrow.replace(/^"|"$/g, "").trim();
    return path ? { path, additions: 0, deletions: 0, outside: false } : null;
  }
  const file = rec(entry);
  const path = firstText(pick(file, "path", "file", "name"));
  if (!path) return null;
  return {
    path,
    additions: Math.max(0, num(pick(file, "additions", "added", "add", "insertions")) ?? 0),
    deletions: Math.max(0, num(pick(file, "deletions", "deleted", "del", "removed")) ?? 0),
    outside: bool(pick(file, "outside", "outside_allowed_paths")),
  };
}

function readFiles(value: unknown, outside: readonly string[]): CockpitFile[] {
  return arr(value)
    .map((entry) => {
      const file = normalizeFileEntry(entry);
      if (!file) return null;
      file.outside = file.outside || outside.includes(file.path);
      return file;
    })
    .filter((file): file is CockpitFile => file !== null);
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
  const review =
    Object.keys(reviewRaw).length > 0
      ? {
          status: reviewStatus,
          crossReviewed: bool(pick(reviewRaw, "cross_reviewed", "crossReviewed")),
          reviewer: firstText(pick(reviewRaw, "reviewer_executor", "reviewerExecutor")),
          summary: firstText(pick(reviewRaw, "summary")),
        }
      : null;
  const files = readFiles(pick(job, "changed_files", "changedFiles", "files"), outside);
  const idleSec = num(pick(job, "idle_sec", "idleSec")) ?? 0;
  const activity = firstText(
    pick(job, "activity_label", "activityLabel", "activity"),
    pick(job, "status_text", "statusText"),
  );
  return {
    id,
    title: firstText(pick(job, "task_title", "taskTitle", "title"), "执行任务"),
    batchId: firstText(pick(job, "batch_id", "batchId")),
    executor: str(pick(job, "executor", "agent"), "codex").toLowerCase(),
    vendor: vendorFrom(str(pick(job, "vendor", "executor", "agent"))),
    status,
    stage: str(pick(job, "stage"), ""),
    orbState: normalizeOrbState(str(pick(job, "orb_state", "orbState"))),
    loopHealth: str(pick(job, "loop_health", "loopHealth"), "ok").toLowerCase(),
    idleSec,
    summary: firstText(
      pick(job, "summary", "summary_preview", "summaryPreview", "last_message", "lastMessage", "message"),
    ),
    activity:
      activity ||
      (status === "unknown" ? "等待调度" : ""),
    startedAt: num(pick(job, "started_at", "startedAt")),
    finishedAt: num(pick(job, "finished_at", "finishedAt")),
    checks: readChecks(verification.checks),
    gateStatus: str(pick(verification, "gate_status", "gateStatus")).toLowerCase(),
    diffStat: firstText(pick(job, "diff_stat", "diffStat")),
    elapsedSec: Math.max(0, num(pick(job, "elapsed_sec", "elapsedSec")) ?? 0),
    diffScope,
    review,
    files,
    logTail: [
      ...logLines(pick(job, "stdout_tail", "stdoutTail")),
      ...logLines(logs.stdout),
      ...logLines(pick(job, "stderr_tail", "stderrTail")),
      ...logLines(logs.stderr),
    ].slice(-40),
    tokens:
      num(pick(telemetry, "total_tokens", "totalTokens")) ??
      (num(pick(telemetry, "input_tokens", "inputTokens")) ?? 0) +
        (num(pick(telemetry, "output_tokens", "outputTokens")) ?? 0),
    turns: num(pick(telemetry, "turns")) ?? 0,
    cost: num(pick(telemetry, "cost_usd", "costUsd")),
    cacheHit: pct(pick(telemetry, "cache_hit_rate", "cacheHitRate")),
  };
}

/* ------------------------------------------------------------------ *
 * Gates / review
 * ------------------------------------------------------------------ */

const GATE_DEFS = [
  { key: "unit", label: "单测", re: /unit|test|spec|vitest|jest|pytest|单测|测试/i },
  { key: "type", label: "类型检查", re: /type|tsc|类型/i },
  { key: "build", label: "构建", re: /build|bundle|compile|构建/i },
  { key: "scope", label: "范围", re: /scope|path|diff|range|范围/i },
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
    return { key: def.key, label: def.label, status: match ? gateStatus(match.status) : "missing" };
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
  if (normalized === "none" && !job.review.crossReviewed) return null;
  return {
    status: normalized,
    summary: job.review.summary,
    implementer: vendorLabel(job.vendor),
    reviewer: job.review.reviewer ? humanExecutor(job.review.reviewer) : "跨引擎审查",
  };
}

function humanExecutor(value: string): string {
  const raw = value.toLowerCase();
  if (raw.includes("claude") || raw.includes("anthropic")) return "Claude";
  if (raw.includes("codex") || raw.includes("openai") || raw.includes("gpt")) return "Codex";
  if (raw.includes("agy") || raw.includes("gemini") || raw.includes("google")) return "AGY";
  return value;
}

function vendorLabel(vendor: OrbVendor): string {
  if (vendor === "claude") return "Claude";
  if (vendor === "agy") return "AGY";
  return "Codex";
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

function isWarn(job: JobView): boolean {
  return job.loopHealth === "warning" || job.orbState === "stalled" || job.orbState === "slow_warn" || job.idleSec >= 180;
}

function gateFailed(job: JobView): boolean {
  if (job.gateStatus === "failed" || job.review?.status === "changes_requested" || job.review?.status === "rejected") return true;
  return gatesFor(job).some((gate) => gate.status === "fail");
}

function gateWarn(job: JobView): boolean {
  if (job.gateStatus === "warning") return true;
  return gatesFor(job).some((gate) => gate.status === "warn");
}

function lifecycleFor(jobs: readonly JobView[]): CockpitLifecycle {
  if (jobs.some((job) => job.loopHealth === "tripped" || isFailed(job) || gateFailed(job))) return "tripped";
  if (jobs.some((job) => isWarn(job) || gateWarn(job))) return "warn";
  if (jobs.some(isRunning)) return "running";
  if (jobs.length > 0 && jobs.every(isDone)) return "done";
  return "idle";
}

/* ------------------------------------------------------------------ *
 * Topology
 * ------------------------------------------------------------------ */

const ACTIVE_TONES = new Set<CockpitTone>(["run", "verify"]);

function nodeTone(job: JobView): CockpitTone {
  if (job.loopHealth === "tripped" || isFailed(job)) return "fail";
  if (isWarn(job)) return "warn";
  if (isDone(job)) return "pass";
  if (job.orbState === "verifying" || job.stage === "verify") return "verify";
  if (isRunning(job)) return "run";
  return "queued";
}

function nodeOrbState(job: JobView): OrbState {
  if (job.orbState) return job.orbState;
  if (job.loopHealth === "tripped" || isFailed(job)) return "failed";
  if (isWarn(job)) return "stalled";
  if (isDone(job)) return "completed";
  if (job.stage === "verify" || job.status.includes("verif")) return "verifying";
  if (isRunning(job)) return "executing";
  return "queued";
}

function nodePill(job: JobView): string {
  if (job.loopHealth === "tripped") return "已熔断";
  if (isFailed(job)) return "失败";
  if (isWarn(job)) return "卡顿";
  if (isDone(job)) return "✓ 已通过";
  if (job.orbState === "verifying" || job.stage === "verify") return "验证中";
  if (isRunning(job)) return "执行中";
  return "排队中";
}

function nodeActivity(job: JobView): string {
  if (job.activity) return job.activity;
  if (job.loopHealth === "tripped") return "连续多轮没有进展，已停止并等待处理。";
  if (isWarn(job) && job.idleSec > 0) return `已 ${formatCompact(job.idleSec)} 没有新的输出，正在等待下一步。`;
  if (isDone(job)) return "全部验收项通过，结果已交回大脑汇总。";
  if (isRunning(job)) return "正在执行，进度会自动刷新。";
  return "等待上游任务完成后开始。";
}

function buildNodes(jobs: readonly JobView[], lifecycle: CockpitLifecycle): { nodes: CockpitNode[]; edges: CockpitEdge[] } {
  if (jobs.length === 0) return { nodes: [], edges: [] };
  const workers = jobs
    .slice()
    .sort((left, right) => {
      const rank = (job: JobView): number => (isFailed(job) || isWarn(job) ? 0 : isRunning(job) ? 1 : 2);
      return rank(left) - rank(right);
    })
    .slice(0, 4);
  const brainOrb: OrbState =
    lifecycle === "tripped" ? "failed" : lifecycle === "warn" ? "stalled" : lifecycle === "running" ? "thinking" : lifecycle === "done" ? "completed" : "queued";
  const brainTone: CockpitTone =
    lifecycle === "tripped" ? "fail" : lifecycle === "warn" ? "warn" : lifecycle === "running" ? "run" : lifecycle === "done" ? "pass" : "queued";
  const brainPill =
    lifecycle === "tripped"
      ? "熔断止损"
      : lifecycle === "warn"
        ? "等待决策"
        : lifecycle === "running"
          ? "调度中"
          : lifecycle === "done"
            ? "本轮已汇总"
            : "待命";
  const nodes: CockpitNode[] = [
    {
      id: "brain",
      title: "AGY 大脑",
      subtitle: "规划与汇总",
      vendor: "agy",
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
      activity: "",
      note:
        lifecycle === "running"
          ? "产品规划与调度中枢 · 零 Token 后台等待批次结果。"
          : lifecycle === "tripped"
            ? "已停止派发新任务 · 等待你决定是否接管修复。"
            : lifecycle === "done"
              ? "本轮结果已汇总 · 随时可以开始下一批需求。"
              : "产品规划与调度中枢 · 随时待命。",
      gates: [],
      review: null,
      files: [],
      logTail: [],
      summary: "",
    },
  ];
  workers.forEach((job, index) => {
    nodes.push({
      id: `job:${job.id}`,
      title: `${vendorLabel(job.vendor)} · ${job.title}`,
      subtitle: job.executor,
      vendor: job.vendor,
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
      activity: nodeActivity(job),
      note: "",
      gates: gatesFor(job),
      review: reviewFor(job),
      files: job.files,
      logTail: job.logTail.length ? job.logTail.slice(-8) : [],
      summary: job.summary,
    });
  });
  const reviews = workers.map(reviewFor);
  const hasReview = reviews.some((review) => review !== null);
  let reviewTone: CockpitTone = "queued";
  let reviewPill = "待审查";
  let reviewOrb: OrbState = "queued";
  if (hasReview) {
    const rejected = reviews.some((review) => review?.status === "rejected");
    const pending = reviews.some((review) => review?.status === "pending");
    const approved = reviews.every((review) => review === null || review.status === "approved");
    if (rejected) {
      reviewTone = "fail";
      reviewPill = "打回";
      reviewOrb = "failed";
    } else if (pending) {
      reviewTone = "verify";
      reviewPill = "审查中";
      reviewOrb = "verifying";
    } else if (approved) {
      reviewTone = "pass";
      reviewPill = "✓ 已通过";
      reviewOrb = "completed";
    }
    nodes.push({
      id: "review",
      title: "跨引擎审查",
      subtitle: "独立复核",
      vendor: "claude",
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
      activity: "",
      note: reviews.find((review) => review?.summary)?.summary || "由另一执行器独立复核实现正确性与回归风险。",
      gates: [],
      review: null,
      files: [],
      logTail: [],
      summary: "",
    });
  }
  const edges: CockpitEdge[] = [];
  for (const node of nodes.filter((candidate) => candidate.col === 1)) {
    edges.push({ from: "brain", to: node.id, tone: node.tone });
    if (hasReview) edges.push({ from: node.id, to: "review", tone: reviewTone });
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

function readTopologyNodes(value: unknown, jobs: readonly JobView[]): CockpitNode[] {
  return arr(value)
    .map((entry): CockpitNode | null => {
      const node = rec(entry);
      const id = firstText(pick(node, "id", "node_id", "key"));
      if (!id) return null;
      const rawJobId = firstText(pick(node, "job_id", "jobId"));
      // `buildCockpitState()` emits job ids as the node id and omits a separate
      // `job_id`; recover the source job so gates/files/reviews stay intact.
      const jobId = rawJobId || (id !== "brain" && id !== "review" && jobs.some((job) => job.id === id) ? id : "");
      const source = jobs.find((job) => job.id === jobId);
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
              : kind === "brain" || id === "brain"
                ? 0
                : kind === "reviewer"
                  ? 2
                  : 1;
      const rawTone = str(pick(node, "tone")).toLowerCase();
      const orbState = normalizeOrbState(rawState);
      const toneFromState: CockpitTone =
        orbState === "failed"
          ? "fail"
          : orbState === "completed"
            ? "pass"
            : orbState === "stalled" || orbState === "slow_warn"
              ? "warn"
              : orbState === "verifying"
                ? "verify"
                : orbState === "executing" || orbState === "thinking"
                  ? "run"
                  : "queued";
      const tone: CockpitTone =
        rawTone === "pass" || rawTone === "run" || rawTone === "warn" || rawTone === "fail" || rawTone === "queued" || rawTone === "verify"
          ? rawTone
          : source
            ? nodeTone(source)
            : toneFromState;
      const nodeFiles = source?.files.length
        ? source.files
        : readFiles(
            pick(node, "changed_files", "changedFiles", "files"),
            source?.diffScope?.outside ?? [],
          );
      return {
        id,
        title: firstText(pick(node, "title", "name"), source?.title, "执行节点"),
        subtitle: firstText(pick(node, "subtitle", "cap"), source ? vendorLabel(source.vendor) : firstText(pick(node, "executor"), "")),
        vendor: vendorFrom(firstText(pick(node, "vendor"), pick(node, "executor"), source?.executor)),
        orbState: orbState ?? (source ? nodeOrbState(source) : "queued"),
        tone,
        pill: firstText(pick(node, "pill", "status_label", "statusLabel"), source ? nodePill(source) : ""),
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
        activity: firstText(pick(node, "activity"), source?.activity),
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
      };
    })
    .filter((node): node is CockpitNode => node !== null);
}

/* ------------------------------------------------------------------ *
 * Context & savings
 * ------------------------------------------------------------------ */

const SEGMENT_LABELS: Record<CockpitSegmentKey, string> = {
  system: "系统提示",
  tools: "内置工具",
  mcp: "MCP & Skills",
  rules: "规则与记忆",
  history: "对话历史",
};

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
    items.push({ key, label: SEGMENT_LABELS[key], pct: pctValue, tokens: bucketTokens });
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
      items.push({ key, label: SEGMENT_LABELS[key], pct: pctValue, tokens: Math.round((tokens * pctValue) / 100) });
    }
  }
  if (items.length === 0 && tokens > 0) {
    items.push({ key: "history", label: SEGMENT_LABELS.history, pct: windowLimit > 0 ? (tokens / windowLimit) * 100 : 0, tokens });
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
          label: firstText(pick(turn, "label"), "压缩检查点"),
        };
      }
      const hit = pct(pick(turn, "cache_hit_rate", "cacheHitRate", "hit"));
      if (hit === null) return null;
      const kind = str(turn.kind).toLowerCase();
      return {
        hit: clamp(hit, 0, 100),
        gapSec: num(pick(turn, "gap_sec", "gapSec")),
        newTokens: Math.max(
          0,
          (num(pick(turn, "input_tokens", "inputTokens", "total_prompt_tokens", "totalPromptTokens")) ?? 0) -
            (num(pick(turn, "cache_read_tokens", "cacheReadTokens")) ?? 0),
        ),
        cold: bool(pick(turn, "is_cold_start", "isColdStart")),
        expected: kind === "checkpoint" || bool(pick(turn, "expected")),
        label: firstText(pick(turn, "label"), `第 ${num(pick(turn, "turn_number", "turnNumber")) ?? 0} 轮`),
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

function normalizeContext(contextRaw: unknown, source: Json, jobs: readonly JobView[]): CockpitContext {
  const context = rec(contextRaw);
  const settings = rec(pick(context, "settings"));
  const windowLimit = Math.max(1, num(pick(context, "window_limit", "windowLimit", "context_window", "contextWindow")) ?? 1_000_000);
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
      savedNote = `本地执行器已承接 ${share}% 执行期读写上下文，主会话仅保留决策与验收。`;
    } else {
      savedNote = "本地执行器在隔离环境中完成读写与测试，主会话只接收验收结论。";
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
  const first = jobs.find((job) => job.loopHealth === "tripped") ?? jobs.find(isFailed) ?? jobs.find(isWarn) ?? jobs[0];
  const name = first ? `${vendorLabel(first.vendor)} · ${first.title}` : "";
  if (lifecycle === "tripped") {
    const count = Math.max(1, jobs.filter((job) => job.loopHealth === "tripped" || isFailed(job) || gateFailed(job)).length);
    return {
      text: `▲ ${count} 异常熔断${name ? ` · ${first?.title ?? ""}` : ""}`,
      tip: `${name} 已停止，验收项未通过。可以查看日志尾，或让大脑接管修复。`,
    };
  }
  if (lifecycle === "warn") {
    const count = Math.max(1, jobs.filter((job) => isWarn(job) || gateWarn(job)).length);
    const idle = first?.idleSec ? formatCompact(first.idleSec) : "";
    return {
      text: `▲ ${count} 卡顿${idle ? ` ${idle}` : ""}${first ? ` · ${first.title}` : ""}`,
      tip: first ? `${name} 已 ${idle || "一段时间"} 没有新的输出，建议查看日志尾。` : "有任务需要关注。",
    };
  }
  if (lifecycle === "running") {
    const running = jobs.filter(isRunning).length || workers.length;
    const titles = workers
      .filter((node) => node.tone === "run" || node.tone === "verify")
      .slice(0, 2)
      .map((node) => node.title.split(" · ").slice(1).join(" · ") || node.title);
    return {
      text: `${running} 并行中${titles.length ? ` · ${titles.join("、")}` : ""}`,
      tip: `正在执行 ${running} 个节点；完成后会自动汇总门禁与审查结果。`,
    };
  }
  if (lifecycle === "done") {
    const passed = jobs.filter(isDone).length || workers.length;
    return {
      text: `✓ 本轮 ${passed} 项已验收通过`,
      tip: "全部节点完成并通过验收，结果已交回大脑汇总。",
    };
  }
  return { text: "◇ GeminIron 就绪", tip: "提出需求后会按当前粒度自动拆解并派发执行器。" };
}

function hotspotFor(jobs: readonly JobView[]): CockpitHotspot | null {
  const failed =
    jobs.find((job) => job.loopHealth === "tripped") ?? jobs.find(isFailed) ?? jobs.find(gateFailed);
  if (failed) {
    const reason = failed.loopHealth === "tripped"
      ? "连续多轮没有进展，已停止执行"
      : gateFailed(failed)
        ? "验收未通过，需要你确认下一步"
        : "执行失败或验收未通过";
    return {
      jobId: failed.id,
      danger: true,
      title: failed.title,
      text: `${vendorLabel(failed.vendor)}（${failed.title}）${reason}；可以查看日志尾，或让大脑接管修复。`,
    };
  }
  const warn = jobs.find(isWarn);
  if (warn) {
    const idle = warn.idleSec > 0 ? `${formatCompact(warn.idleSec)} 没有新的输出` : "响应明显变慢";
    return {
      jobId: warn.id,
      danger: false,
      title: warn.title,
      text: `${vendorLabel(warn.vendor)}（${warn.title}）已 ${idle}，建议查看日志尾确认是否卡住。`,
    };
  }
  return null;
}

function hotspotFromPayload(pulse: Json, jobs: readonly JobView[]): CockpitHotspot | null {
  const hotspot = rec(pick(pulse, "hotspot"));
  const jobId = firstText(pick(hotspot, "job_id", "jobId"));
  if (!jobId) return hotspotFor(jobs);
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
  if (workers.length === 0) return "本轮暂无活跃节点 · 随时待命";
  const passed = workers.filter((node) => node.tone === "pass").length;
  const running = workers.filter((node) => ACTIVE_TONES.has(node.tone)).length;
  if (lifecycle === "done") return `本轮 ${workers.length} 个节点 · 全部验收通过`;
  if (lifecycle === "tripped") return `本轮 ${workers.length} 个节点 · ${workers.length - passed} 个需要处理`;
  return `本轮进度：${passed}/${workers.length} 已通过${running ? ` · ${running} 并行中` : ""}`;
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
  const providedNodes = readTopologyNodes(topology.nodes, jobs);
  const derived = buildNodes(jobs, lifecycle);
  const nodes = providedNodes.length > 0 ? providedNodes : derived.nodes;
  const edges = arr(topology.edges).length
    ? arr(topology.edges)
        .map((entry): CockpitEdge | null => {
          const edge = rec(entry);
          const from = firstText(pick(edge, "from", "source", "source_id", "sourceId"));
          const to = firstText(pick(edge, "to", "target", "target_id", "targetId"));
          if (!from || !to) return null;
          const rawTone = str(pick(edge, "tone", "state")).toLowerCase();
          const tone: CockpitTone =
            rawTone === "pass" || rawTone === "run" || rawTone === "warn" || rawTone === "fail" || rawTone === "queued" || rawTone === "verify"
              ? rawTone
              : nodes.find((node) => node.id === to)?.tone ?? "queued";
          return { from, to, tone };
        })
        .filter((edge): edge is CockpitEdge => edge !== null)
    : providedNodes.length > 0
      ? edgesForNodes(nodes)
      : derived.edges;

  const pulseRaw = pick(source, "pulse", "priority_pulse", "priorityPulse");
  const pulseObject = rec(pulseRaw);
  const computedPulse = pulseFor(lifecycle, jobs, nodes);
  const pulseText = firstText(
    typeof pulseRaw === "string" ? pulseRaw : undefined,
    pick(pulseObject, "text", "label", "title"),
    computedPulse.text,
  );
  const pulseTip = firstText(pick(pulseObject, "tip", "detail", "hint"), computedPulse.tip);

  const contextRaw = rec(pick(source, "context", "context_breakdown", "contextBreakdown"));
  const context = normalizeContext(contextRaw, source, jobs);
  const ledger = normalizeLedger(source, jobs, context);

  const projectRaw = rec(pick(source, "active_project", "activeProject", "project"));
  const projectName =
    firstText(pick(projectRaw, "project_name", "projectName"), pick(source, "project_name", "projectName")) || "当前项目";
  const capabilitiesRaw = rec(pick(source, "capabilities"));
  const hasCapabilities = Object.keys(capabilitiesRaw).length > 0;
  const capabilities: CockpitCapabilities = {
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
    hotspot: hotspotFromPayload(pulseObject, jobs),
    context,
    ledger,
    usage: normalizeUsage(source, contextRaw, jobs),
    degraded: bool(pick(source, "degraded", "offline")),
  };
}

export const COCKPIT_SEGMENT_LABELS = SEGMENT_LABELS;
export const GATE_LABELS = GATE_DEFS.map((def) => ({ key: def.key, label: def.label }));
