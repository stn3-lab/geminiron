import {
  App,
  type McpUiHostCapabilities,
  type McpUiToolResultNotification,
} from "@modelcontextprotocol/ext-apps";
import { AGY_ROOT_ID, buildFlowGraph, mountFlowRouter } from "./flow";
import type { FlowEdge, FlowNode, FlowRouter } from "./flow";
import type {
  GateStatus,
  Granularity,
  HealthSummary,
  LoopHealth,
  ReviewInfo,
  Surface,
  Telemetry,
  VerificationCheck,
  VerificationCheckStatus,
  VerificationInfo,
} from "./contract";
import {
  cacheTone,
  escapeHtml,
  formatCount,
  formatElapsed,
  formatPercent,
  formatTokens,
  gateLabel,
  gateSymbol,
  normalizeRate,
  verificationChips,
} from "./format";
import {
  jobElapsed,
  jobTitle,
  orbStatusLabel,
  statusKind,
  summaryPreview,
  timeoutNote,
  vendorLabel,
} from "./labels";
import type {
  ActiveProject,
  BatchInfo,
  BatchScope,
  ChangedFile,
  DashboardState,
  ExecutorCapabilities,
  IdleState,
  Job,
  JobLogs,
  Json,
  ProjectInfo,
  StepInfo,
  WorktreeInfo,
} from "./model";
import { SidePanel } from "./sidePanel";
import type { InspectorTab, SidePanelView } from "./sidePanel";
import { normalizeCockpitState } from "./cockpit/cockpitContract";
import type { CockpitState } from "./cockpit/cockpitContract";
import { SidePanelCockpitAdapter, dashboardToCockpitPayload } from "./cockpit/sidePanelAdapter";
import {
  mountOrbs,
  normalizeOrbState,
  normalizeProvider,
  normalizeStage,
  renderOrb,
  updateOrb,
  vendorFrom,
} from "./orbs";
import type { OrbStage, OrbState } from "./orbs";

type ActionName = "cancel" | "merge_worktree" | "cleanup_worktree";
type DashboardToolName = "app_get_dashboard_state" | "open_dashboard" | "app_job_action_refresh";
type AppSurface = Surface;

interface ViewSnapshot {
  scrollX: number;
  scrollY: number;
  drawerScroll: number;
}

interface MountedNode {
  id: string;
  element: HTMLElement;
  orb: HTMLCanvasElement | null;
  statusEl: HTMLElement | null;
  metaEl: HTMLElement | null;
  gateEl: HTMLElement | null;
  loopEl: HTMLElement | null;
}

interface NodeMetric {
  orbState: OrbState;
  activityLabel: string;
  stageProgress: number;
  idleSec: number;
  lastActivityAt: number | null;
}

const POLL_MS = 2500;
const ALL_PROJECTS = "__all__";
const ALL_BATCHES = "__all__";
const PHASES = ["explore", "plan", "execute", "review", "verify"] as const;
const STAGE_LABELS: Record<OrbStage, string> = {
  idle: "待命",
  preparing: "准备开始…",
  thinking: "思考中…",
  working: "执行中…",
  verifying: "验证检查中…",
  done: "已完成",
  blocked: "需要关注",
};

const app = new App({ name: "Agent Flow", version: "0.3.0" }, {}, { autoResize: false });
const rootElement = document.querySelector<HTMLDivElement>("#app");
if (!rootElement) throw new Error("Missing #app root");
const root: HTMLDivElement = rootElement;

const state = {
  dashboard: null as DashboardState | null,
  hostCapabilities: undefined as McpUiHostCapabilities | undefined,
  surface: readInitialSurface() as AppSurface,
  sideTab: "overview" as InspectorTab,
  /** Side Panel drill-down: false renders the batch overview, true the job detail. */
  sideDetailOpen: false,
  topologyCollapsed: false,
  activeProject: { projectRoot: null, projectName: null } as ActiveProject,
  projects: [] as ProjectInfo[],
  batchScope: "current" as BatchScope,
  activeBatchId: "",
  /** True once a batch is pinned; polling then keeps it. */
  batchPinned: false,
  projectPinned: false,
  selectedJobId: "",
  conversationId: "",
  autoRefresh: true,
  polling: false,
  pendingDashboardOptions: null as { manual: boolean; force: boolean } | null,
  dashboardSeq: 0,
  cockpitPolling: false,
  pendingCockpitFetch: false,
  pendingCockpitResolvers: [] as Array<(next: CockpitState | null) => void>,
  cockpitSeq: 0,
  cockpitState: null as CockpitState | null,
  pollTool: "app_job_action_refresh" as DashboardToolName,
  pollTimer: undefined as number | undefined,
  cockpitPollTimer: undefined as number | undefined,
  connected: false,
  busyActions: new Set<string>(),
  armedAction: null as string | null,
  armTimer: undefined as number | undefined,
  lastDashboardSignature: "",
  notice: "",
  noticeKind: "info" as "info" | "success" | "danger",
  toolError: "",
  drawerOpen: false,
  cockpitView: "cockpit" as "cockpit" | "nodes",
};

let flowRouter: FlowRouter | null = null;
let sidePanel: SidePanel | null = null;
let sidePanelCockpit: SidePanelCockpitAdapter | null = null;
let renderedSurface: AppSurface | null = null;
let previousView: ViewSnapshot | null = null;
let mountedNodes = new Map<string, MountedNode>();
let topologyKey = "";
let drawerJobId = "";
let bannerHtml = "";
let sizeObserver: ResizeObserver | null = null;
let sizeFrame = 0;

function asRecord(value: unknown): Json {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Json) : {};
}

function asString(value: unknown, fallback = ""): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return fallback;
}

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function first(...values: unknown[]): unknown {
  for (const value of values) {
    if (value !== undefined && value !== null && value !== "") return value;
  }
  return undefined;
}

function timestamp(value: unknown): number | null {
  const numeric = asNumber(value);
  if (numeric !== null) return numeric > 10_000_000_000 ? numeric / 1000 : numeric;
  if (typeof value === "string" && value.trim()) {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) return parsed / 1000;
  }
  return null;
}

function parsePayload(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function parseToolResult(result: unknown): unknown {
  const record = asRecord(result);
  const structured = parsePayload(record.structuredContent);
  if (structured !== undefined && structured !== null) return structured;
  for (const content of asArray(record.content)) {
    const text = asRecord(content).text;
    if (typeof text === "string") {
      const parsed = parsePayload(text);
      if (parsed !== null) return parsed;
    }
  }
  return result;
}

function basename(path: string): string {
  return path.split(/[\\/]/).filter(Boolean).pop() ?? "";
}

function readInitialSurface(): AppSurface {
  const meta = document.querySelector('meta[name="agent-flow-surface"]')?.getAttribute("content");
  const surface = asString(meta).trim().toLowerCase();
  return surface === "side_panel" ? "side_panel" : "inline";
}

function normalizeSurface(value: unknown): AppSurface | null {
  const surface = asString(value).trim().toLowerCase();
  if (surface === "inline" || surface === "side_panel") return surface;
  return null;
}

function normalizeGranularity(value: unknown): Granularity {
  const granularity = asString(value).trim().toLowerCase();
  if (granularity === "coarse" || granularity === "fine") return granularity;
  return "balanced";
}

function normalizeLoopHealth(value: unknown, reason: string): LoopHealth {
  const health = asString(value).trim().toLowerCase();
  if (health === "warning" || health === "tripped" || health === "ok") return health;
  return reason ? "warning" : "ok";
}

function normalizeTelemetry(value: unknown): Telemetry | null {
  const telemetry = asRecord(value);
  if (Object.keys(telemetry).length === 0) return null;
  const inputTokens = asNumber(first(telemetry.input_tokens, telemetry.inputTokens)) ?? 0;
  const cachedInputTokens =
    asNumber(first(telemetry.cached_input_tokens, telemetry.cachedInputTokens, telemetry.cached_tokens)) ?? 0;
  const cacheCreationTokens =
    asNumber(first(telemetry.cache_creation_tokens, telemetry.cacheCreationTokens)) ?? 0;
  const outputTokens = asNumber(first(telemetry.output_tokens, telemetry.outputTokens)) ?? 0;
  const netNewInputTokens =
    asNumber(first(telemetry.net_new_input_tokens, telemetry.netNewInputTokens)) ?? 0;
  const totalTokens =
    asNumber(first(telemetry.total_tokens, telemetry.totalTokens)) ??
    inputTokens + outputTokens;
  const turns = asNumber(first(telemetry.turns, telemetry.total_turns)) ?? 0;
  const toolCalls = asNumber(first(telemetry.tool_calls, telemetry.toolCalls)) ?? 0;
  const totalErrors = asNumber(first(telemetry.total_errors, telemetry.totalErrors)) ?? 0;
  const consecutiveErrors =
    asNumber(first(telemetry.consecutive_errors, telemetry.consecutiveErrors)) ?? 0;
  const explicitHasData = telemetry.has_data ?? telemetry.hasData;
  const hasData =
    typeof explicitHasData === "boolean"
      ? explicitHasData
      : Boolean(
          inputTokens ||
            cachedInputTokens ||
            cacheCreationTokens ||
            outputTokens ||
            netNewInputTokens ||
            totalTokens ||
            turns ||
            toolCalls ||
            totalErrors,
        );
  return {
    inputTokens,
    cachedInputTokens,
    cacheCreationTokens,
    outputTokens,
    netNewInputTokens,
    totalTokens,
    cacheHitRate: asNumber(first(telemetry.cache_hit_rate, telemetry.cacheHitRate)),
    turns,
    toolCalls,
    totalErrors,
    consecutiveErrors,
    costUsd: asNumber(first(telemetry.cost_usd, telemetry.costUsd)),
    hasData,
  };
}

function normalizeCheckStatus(value: unknown): VerificationCheckStatus {
  const status = asString(value).trim().toLowerCase();
  if (status === "passed" || status === "failed" || status === "warning" || status === "skipped") {
    return status;
  }
  if (status === "pass" || status === "ok" || status === "success") return "passed";
  if (status === "fail" || status === "error") return "failed";
  if (status === "warn") return "warning";
  return "unknown";
}

function normalizeGateStatus(value: unknown, checks: readonly VerificationCheck[]): GateStatus {
  const status = asString(value).trim().toLowerCase();
  if (
    status === "passed" ||
    status === "warning" ||
    status === "failed" ||
    status === "pending" ||
    status === "unverified"
  ) {
    return status;
  }
  if (checks.some((check) => check.status === "failed")) return "failed";
  if (checks.some((check) => check.status === "warning")) return "warning";
  if (checks.length && checks.every((check) => check.status === "passed" || check.status === "skipped")) {
    return "passed";
  }
  // A completed job whose checklist never ran is "unverified", not a scary
  // "pending" gate. The Side Panel renders this as a calm neutral state.
  if (checks.length && checks.every((check) => check.status === "unknown")) return "unverified";
  return "pending";
}

function normalizeVerification(value: unknown): VerificationInfo | null {
  const verification = asRecord(value);
  if (Object.keys(verification).length === 0) return null;
  const checks = asArray(verification.checks)
    .map((entry): VerificationCheck | null => {
      const check = asRecord(entry);
      const name = asString(first(check.name, check.key, check.id));
      const label = asString(first(check.label, check.title), name);
      if (!name && !label) return null;
      return {
        name: name || label,
        label: label || name,
        status: normalizeCheckStatus(first(check.status, check.state)),
        detail: asString(first(check.detail, check.message, check.description)),
      };
    })
    .filter((check): check is VerificationCheck => check !== null);
  const diff = asRecord(verification.diff_scope ?? verification.diffScope);
  const diffScope = Object.keys(diff).length
    ? {
        filesChanged: asNumber(first(diff.files_changed, diff.filesChanged)) ?? 0,
        insertions: asNumber(first(diff.insertions, diff.added)) ?? 0,
        deletions: asNumber(first(diff.deletions, diff.deleted)) ?? 0,
        outsideAllowedPaths: asArray(
          first(diff.outside_allowed_paths, diff.outsideAllowedPaths),
        )
          .map((path) => asString(path))
          .filter(Boolean),
      }
    : null;
  const review = asRecord(verification.review);
  const reviewStatusValue = asString(review.status).trim().toLowerCase();
  const reviewStatus: ReviewInfo["status"] =
    reviewStatusValue === "approved" ||
    reviewStatusValue === "pending" ||
    reviewStatusValue === "changes_requested"
      ? reviewStatusValue
      : "not_required";
  const normalizedReview: ReviewInfo | null = Object.keys(review).length
    ? {
        status: reviewStatus,
        crossReviewed: Boolean(first(review.cross_reviewed, review.crossReviewed)),
        reviewerJobId: asString(first(review.reviewer_job_id, review.reviewerJobId)) || null,
        reviewerExecutor:
          asString(first(review.reviewer_executor, review.reviewerExecutor)) || null,
        summary: asString(review.summary) || null,
      }
    : null;
  return {
    gateStatus: normalizeGateStatus(first(verification.gate_status, verification.gateStatus), checks),
    checks,
    diffScope,
    review: normalizedReview,
  };
}

function normalizeHealthSummary(value: unknown): HealthSummary | null {
  const health = asRecord(value);
  if (Object.keys(health).length === 0) return null;
  return {
    totalJobs: asNumber(first(health.total_jobs, health.totalJobs)) ?? 0,
    runningJobs: asNumber(first(health.running_jobs, health.runningJobs)) ?? 0,
    completedJobs: asNumber(first(health.completed_jobs, health.completedJobs)) ?? 0,
    failedJobs: asNumber(first(health.failed_jobs, health.failedJobs)) ?? 0,
    warningJobs: asNumber(first(health.warning_jobs, health.warningJobs)) ?? 0,
    loopTrippedJobs: asNumber(first(health.loop_tripped_jobs, health.loopTrippedJobs)) ?? 0,
    inputTokens: asNumber(first(health.input_tokens, health.inputTokens)) ?? 0,
    cachedInputTokens:
      asNumber(first(health.cached_input_tokens, health.cachedInputTokens)) ?? 0,
    cacheCreationTokens:
      asNumber(first(health.cache_creation_tokens, health.cacheCreationTokens)) ?? 0,
    outputTokens: asNumber(first(health.output_tokens, health.outputTokens)) ?? 0,
    netNewInputTokens:
      asNumber(first(health.net_new_input_tokens, health.netNewInputTokens)) ?? 0,
    totalTokens: asNumber(first(health.total_tokens, health.totalTokens)) ?? 0,
    cacheHitRate: asNumber(first(health.cache_hit_rate, health.cacheHitRate)),
    totalTurns: asNumber(first(health.total_turns, health.totalTurns)) ?? 0,
    totalErrors: asNumber(first(health.total_errors, health.totalErrors)) ?? 0,
    costUsd: asNumber(first(health.cost_usd, health.costUsd)),
    gatePassedJobs: asNumber(first(health.gate_passed_jobs, health.gatePassedJobs)) ?? 0,
    gateWarningJobs: asNumber(first(health.gate_warning_jobs, health.gateWarningJobs)) ?? 0,
    gateFailedJobs: asNumber(first(health.gate_failed_jobs, health.gateFailedJobs)) ?? 0,
    gateUnverifiedJobs:
      asNumber(first(health.gate_unverified_jobs, health.gateUnverifiedJobs)) ?? 0,
    gateVerifiedTotal:
      asNumber(first(health.gate_verified_total, health.gateVerifiedTotal)) ??
      (asNumber(first(health.gate_passed_jobs, health.gatePassedJobs)) ?? 0) +
        (asNumber(first(health.gate_warning_jobs, health.gateWarningJobs)) ?? 0) +
        (asNumber(first(health.gate_failed_jobs, health.gateFailedJobs)) ?? 0),
    hotspotJobId: asString(first(health.hotspot_job_id, health.hotspotJobId)) || null,
    hotspotReason: asString(first(health.hotspot_reason, health.hotspotReason)) || null,
  };
}

function deriveHealthSummary(jobs: readonly Job[]): HealthSummary | null {
  const hasLayerOne = jobs.some(
    (job) => job.telemetry?.hasData || job.verification || job.loopHealth !== "ok",
  );
  if (!hasLayerOne) return null;
  let inputTokens = 0;
  let cachedInputTokens = 0;
  let cacheCreationTokens = 0;
  let outputTokens = 0;
  let netNewInputTokens = 0;
  let totalTokens = 0;
  let totalTurns = 0;
  let totalErrors = 0;
  let costUsd: number | null = null;
  let warningJobs = 0;
  let loopTrippedJobs = 0;
  let gatePassedJobs = 0;
  let gateWarningJobs = 0;
  let gateFailedJobs = 0;
  let gateUnverifiedJobs = 0;
  let hotspotJobId: string | null = null;
  let hotspotReason: string | null = null;
  for (const job of jobs) {
    if (job.telemetry?.hasData) {
      inputTokens += job.telemetry.inputTokens;
      cachedInputTokens += job.telemetry.cachedInputTokens;
      cacheCreationTokens += job.telemetry.cacheCreationTokens;
      outputTokens += job.telemetry.outputTokens;
      netNewInputTokens += job.telemetry.netNewInputTokens;
      totalTokens += job.telemetry.totalTokens;
      totalTurns += job.telemetry.turns;
      totalErrors += job.telemetry.totalErrors;
      if (job.telemetry.costUsd !== null) costUsd = (costUsd ?? 0) + job.telemetry.costUsd;
    }
    if (job.loopHealth === "warning") warningJobs += 1;
    if (job.loopHealth === "tripped") loopTrippedJobs += 1;
    if (job.loopHealth !== "ok" && (!hotspotJobId || job.loopHealth === "tripped")) {
      hotspotJobId = job.id;
      hotspotReason = job.loopWarningReason || (job.loopHealth === "tripped" ? "循环已熔断" : "循环预警");
    }
    if (job.verification?.gateStatus === "passed") gatePassedJobs += 1;
    if (job.verification?.gateStatus === "warning") gateWarningJobs += 1;
    if (job.verification?.gateStatus === "failed") gateFailedJobs += 1;
    if (job.verification?.gateStatus === "unverified") gateUnverifiedJobs += 1;
  }
  const cacheDenominator = cachedInputTokens + netNewInputTokens;
  return {
    totalJobs: jobs.length,
    runningJobs: jobs.filter((job) => statusKind(job.status) === "running").length,
    completedJobs: jobs.filter((job) => statusKind(job.status) === "done").length,
    failedJobs: jobs.filter((job) => statusKind(job.status) === "issues").length,
    warningJobs,
    loopTrippedJobs,
    inputTokens,
    cachedInputTokens,
    cacheCreationTokens,
    outputTokens,
    netNewInputTokens,
    totalTokens,
    cacheHitRate: cacheDenominator ? cachedInputTokens / cacheDenominator : null,
    totalTurns,
    totalErrors,
    costUsd,
    gatePassedJobs,
    gateWarningJobs,
    gateFailedJobs,
    gateUnverifiedJobs,
    gateVerifiedTotal: gatePassedJobs + gateWarningJobs + gateFailedJobs,
    hotspotJobId,
    hotspotReason,
  };
}

function logLines(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((entry) => logLines(entry));
  }
  if (typeof value === "string") {
    return value.split(/\r?\n/).filter((line, index, lines) => line.trim() || index < lines.length - 1);
  }
  return [];
}

function normalizeLogs(value: Json): JobLogs {
  const logs = asRecord(value.logs);
  const stdout = logLines(
    first(value.stdout_tail, value.stdoutTail, value.stdout, logs.stdout, logs.stdout_tail),
  );
  const stderr = logLines(
    first(value.stderr_tail, value.stderrTail, value.stderr, logs.stderr, logs.stderr_tail),
  );
  if (stdout.length || stderr.length) return { stdout, stderr };
  const combined = logLines(first(value.log_tail, value.logTail, value.logs));
  return { stdout: combined, stderr: [] };
}

function inferPhase(job: Json): string {
  const explicit = asString(first(job.phase, job.lane, job.workflow_phase)).toLowerCase();
  if (PHASES.includes(explicit as (typeof PHASES)[number])) return explicit;
  const role = asString(job.role).toLowerCase();
  const text = [
    job.task_title,
    job.role,
    job.prompt,
    job.summary_preview,
    job.assignment_reason,
    asRecord(job.current_step).label,
    asRecord(job.current_step).kind,
  ]
    .map((value) => asString(value).toLowerCase())
    .join(" ");
  if (/verify|verification|acceptance|check|test/.test(text) || role === "tester") return "verify";
  if (/review|critique|audit/.test(text) || role === "reviewer") return "review";
  if (/plan|design|architect|breakdown/.test(text)) return "plan";
  if (/explore|research|investigate|discover/.test(text) || role === "explorer") return "explore";
  if (/implement|execute|build|fix|edit/.test(text) || role === "implementer") return "execute";
  return "other";
}

function cleanShellText(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/^(?:\$|>)\s+(?:git|npm|pnpm|yarn|npx|bash|sh|zsh|python|node|rg|sed|cat|ls|cd)\b/i.test(trimmed)) {
    return "";
  }
  return trimmed.replace(/^`+|`+$/g, "").trim();
}

function cleanStepLabel(value: string): string {
  const cleaned = cleanShellText(value)
    .replace(/^git\s+/i, "")
    .replace(/^[•·▸\-\s]+/, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length > 78 ? `${cleaned.slice(0, 76)}…` : cleaned;
}

function normalizeStep(value: unknown, fallbackIndex: number): StepInfo | null {
  if (typeof value === "string") {
    const label = cleanStepLabel(value);
    return label
      ? { index: fallbackIndex, kind: "step", label, status: "active", detail: "", timestamp: null }
      : null;
  }
  const step = asRecord(value);
  if (Object.keys(step).length === 0) return null;
  const rawLabel = asString(first(step.label, step.title, step.name, step.message, step.kind), `步骤 ${fallbackIndex + 1}`);
  return {
    index: asNumber(first(step.index, step.step_index, step.id)) ?? fallbackIndex,
    kind: asString(first(step.kind, step.type), "step"),
    label: cleanStepLabel(rawLabel) || `步骤 ${fallbackIndex + 1}`,
    status: asString(first(step.status, step.state), "pending"),
    detail: cleanShellText(asString(first(step.detail, step.description, step.output, step.text))),
    timestamp: timestamp(first(step.timestamp, step.created_at, step.time, step.started_at)),
  };
}

function parseChangedFiles(value: unknown): ChangedFile[] {
  return asArray(value)
    .map((entry) => {
      if (typeof entry === "string") {
        const raw = entry.trim();
        if (!raw) return null;
        const prefixed = raw.match(/^([ MARCUD?!]{1,2})\s+(.+)$/);
        const status = prefixed ? prefixed[1].trim() : "";
        let path = prefixed ? prefixed[2].trim() : raw;
        const rename = path.match(/^(.*?)\s+->\s+(.+)$/);
        if (rename?.[2]) path = rename[2].trim();
        return { path, additions: null, deletions: null, status };
      }
      const file = asRecord(entry);
      const path = asString(first(file.path, file.file, file.filename, file.name));
      if (!path) return null;
      return {
        path,
        additions: asNumber(first(file.additions, file.added, file.insertions)),
        deletions: asNumber(first(file.deletions, file.deleted, file.removals)),
        status: asString(first(file.status, file.state)),
      };
    })
    .filter((file): file is ChangedFile => file !== null);
}

function parseChangedFilesFromDiff(info: Json): ChangedFile[] {
  const direct = parseChangedFiles(first(info.changed_files, info.files, info.diff_files));
  if (direct.length) return direct;
  const git = asRecord(info.git);
  return parseChangedFiles(first(git.changed_files, git.files));
}

function normalizeWorktree(value: unknown): WorktreeInfo | null {
  const worktree = asRecord(value);
  if (Object.keys(worktree).length === 0) return null;
  return {
    branch: asString(first(worktree.branch, worktree.worktree_branch)),
    root: asString(first(worktree.worktree_root, worktree.root, worktree.path)),
    repoRoot: asString(first(worktree.repo_root, worktree.repository)),
    status: asString(first(worktree.status, worktree.worktree_status), "active"),
  };
}

function deriveStage(job: Json, status: string): OrbStage {
  const explicit = asString(job.stage);
  if (explicit.trim()) return normalizeStage(explicit);
  const kind = statusKind(status);
  if (kind === "done") return "done";
  if (kind === "issues") return "blocked";
  if (kind !== "running") return "idle";
  const current = asString(first(asRecord(job.current_step).kind, job.phase, job.role)).toLowerCase();
  if (/verif|test|check/.test(current)) return "verifying";
  if (/think|plan|reason/.test(current)) return "thinking";
  if (/prepar|start|queue/.test(current)) return "preparing";
  return "working";
}

function deriveIdleState(status: string, idleSec: number, explicit: unknown): IdleState {
  if (statusKind(status) !== "running") return null;
  const normalized = asString(explicit).trim().toLowerCase();
  if (normalized === "active" || normalized === "warn" || normalized === "stalled") {
    return normalized;
  }
  if (idleSec >= 900) return "stalled";
  if (idleSec >= 180) return "warn";
  return "active";
}


function defaultActivity(job: Json, stage: OrbStage): string {
  const explicit = asString(first(job.activity_label, job.activityLabel));
  if (explicit.trim()) return explicit;
  return STAGE_LABELS[stage];
}

function normalizeJob(value: unknown): Job | null {
  const job = asRecord(value);
  const id = asString(first(job.job_id, job.id, job.task_id, job.subtask_id));
  if (!id) return null;
  const status = asString(first(job.status, job.state), "unknown").toLowerCase();
  const stage = deriveStage(job, status);
  const currentStep = normalizeStep(first(job.current_step, job.active_step), 0);
  const steps = asArray(first(job.steps, job.timeline))
    .map((step, index) => normalizeStep(step, index))
    .filter((step): step is StepInfo => step !== null);
  if (currentStep && !steps.some((step) => step.label === currentStep.label && step.index === currentStep.index)) {
    steps.push(currentStep);
  }
  const nestedWorktree = normalizeWorktree(first(job.worktree, job.worktree_info));
  const effectiveCwd = asString(first(job.effective_cwd, job.cwd, job.working_directory));
  const originalCwd = asString(job.original_cwd);
  const projectRoot = asString(first(job.project_root, job.projectRoot, originalCwd, effectiveCwd));
  const projectName = asString(
    first(job.project_name, job.projectName),
    projectRoot === ALL_PROJECTS ? "全部项目" : basename(projectRoot) || "当前项目",
  );
  const worktree =
    nestedWorktree ??
    (Boolean(job.use_worktree)
      ? {
          branch: asString(job.worktree_branch),
          root: asString(first(job.worktree_root, effectiveCwd, job.cwd)),
          repoRoot: asString(first(job.repo_root, job.repository)),
          status: asString(job.worktree_status, "isolated"),
        }
      : null);
  const dependsOn = asArray(first(job.depends_on, job.dependencies))
    .map((dependency) => {
      if (typeof dependency === "string") return dependency;
      const record = asRecord(dependency);
      return asString(first(record.job_id, record.id));
    })
    .filter(Boolean);
  const createdAt = timestamp(first(job.created_at, job.created));
  const idleSec = asNumber(first(job.idle_sec, job.idleSec)) ?? 0;
  const executor = asString(first(job.executor, job.agent), "codex").toLowerCase();
  const vendor = vendorFrom(asString(first(job.vendor, executor)));
  const modelProvider = normalizeProvider(
    asString(first(job.model_provider, job.provider, job.model_vendor, job.model)),
  );
  const idleState = deriveIdleState(status, idleSec, first(job.idle_state, job.idleState));
  const loopWarningReason = asString(
    first(job.loop_warning_reason, job.loopWarningReason, job.loop_reason),
  );
  const hasTopLevelTelemetry = [
    "input_tokens",
    "cached_input_tokens",
    "cache_creation_tokens",
    "output_tokens",
    "net_new_input_tokens",
    "total_tokens",
  ].some((key) => job[key] !== undefined);
  const telemetry =
    normalizeTelemetry(first(job.telemetry, job.usage)) ??
    (hasTopLevelTelemetry ? normalizeTelemetry(job) : null);
  const verification = normalizeVerification(first(job.verification, job.verification_gate));
  const summary = asString(first(job.summary, job.last_message, job.message, job.summary_preview));
  return {
    id,
    parentJobId: asString(first(job.parent_job_id, job.parent_id)),
    rootJobId: asString(job.root_job_id),
    dependsOn,
    attemptCount: asNumber(first(job.attempt_count, job.attemptCount)),
    taskTitle: asString(first(job.task_title, job.title)),
    batchId: asString(first(job.batch_id, job.batch, job.group_id), "临时任务"),
    projectRoot,
    projectName,
    executor,
    role: asString(first(job.role, job.agent_role), "implementer"),
    mode: asString(first(job.mode, job.execution_mode)),
    status,
    stage,
    orbState: deriveOrbState(job, status, stage, idleState),
    vendor,
    modelProvider,
    modelLabel: resolveModelLabel(job, modelProvider),
    statusText: asString(first(job.orb_status_text, job.orbStatusText)),
    phase: inferPhase(job),
    activityLabel: defaultActivity(job, stage),
    stageProgress: Math.min(4, Math.max(1, asNumber(first(job.stage_progress, job.stageProgress)) ?? 1)),
    lastActivityAt: timestamp(first(job.last_activity_at, job.updated_at, job.finished_at, createdAt)),
    idleSec,
    idleState,
    prompt: asString(first(job.prompt, job.task, job.description)),
    summary,
    effectiveCwd,
    originalCwd,
    assignmentReason: asString(first(job.assignment_reason, job.reason, job.routing_reason)),
    createdAt,
    startedAt: timestamp(first(job.started_at, job.started)),
    finishedAt: timestamp(first(job.finished_at, job.finished, job.ended_at)),
    elapsedSec: asNumber(first(job.elapsed_sec, job.elapsed, job.duration_sec)),
    currentStep,
    steps,
    changedFiles: parseChangedFilesFromDiff(job),
    worktree,
    worktreeStatus: asString(first(job.worktree_status, worktree?.status), "none"),
    timeoutSec: asNumber(first(job.timeout_sec, job.timeout)),
    timeoutReason: asString(job.timeout_reason).toLowerCase(),
    exitCode: asNumber(job.exit_code),
    sessionId: asString(first(job.session_id, job.thread_id)),
    model: asString(first(job.model, job.model_name)),
    telemetry,
    loopHealth: normalizeLoopHealth(first(job.loop_health, job.loopHealth), loopWarningReason),
    loopWarningReason,
    verification,
    logs: normalizeLogs(job),
    raw: job,
  };
}

function collectJobCandidates(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  const data = asRecord(value);
  const direct = first(data.jobs, data.tasks, data.subtasks, data.items, data.jobs_list);
  if (Array.isArray(direct)) return direct;
  const batches = asArray(first(data.batches, data.groups));
  if (!batches.length) {
    return first(data.job_id, data.id, data.task_id, data.subtask_id) ? [data] : [];
  }
  return batches.flatMap((batch) => {
    const record = asRecord(batch);
    const batchId = asString(first(record.batch_id, record.id, record.name));
    return asArray(first(record.jobs, record.tasks, record.subtasks, record.items)).map((job) => {
      const candidate = asRecord(job);
      return { ...candidate, batch_id: first(candidate.batch_id, candidate.batch, batchId) };
    });
  });
}

function normalizeBatches(value: unknown, jobs: readonly Job[]): BatchInfo[] {
  const jobsById = new Map(jobs.map((job) => [job.id, job]));
  const fromServer = asArray(value)
    .map((entry) => {
      const batch = asRecord(entry);
      const id = asString(first(batch.batch_id, batch.id, batch.name));
      if (!id) return null;
      const jobIds = asArray(batch.job_ids).map((jobId) => asString(jobId));
      const related = jobIds.map((jobId) => jobsById.get(jobId)).filter((job): job is Job => Boolean(job));
      return {
        id,
        title: asString(first(batch.title, batch.name), "") || deriveBatchTitle(id, related),
        projectRoot: asString(first(batch.project_root, related[0]?.projectRoot)),
        running: asNumber(batch.running) ?? related.filter((job) => statusKind(job.status) === "running").length,
        completed: asNumber(batch.completed) ?? related.filter((job) => statusKind(job.status) === "done").length,
        failed: asNumber(batch.failed) ?? related.filter((job) => statusKind(job.status) === "issues").length,
        createdAt: timestamp(batch.created_at),
        updatedAt: timestamp(batch.updated_at),
      };
    })
    .filter((batch): batch is BatchInfo => batch !== null);
  if (fromServer.length) return fromServer;
  return deriveBatches(jobs);
}

function deriveBatchTitle(id: string, batchJobs: readonly Job[]): string {
  const titled = batchJobs
    .map(jobTitle)
    .find((title) => title && title !== "协作任务");
  return titled || id;
}

function deriveBatches(jobs: readonly Job[]): BatchInfo[] {
  const grouped = new Map<string, Job[]>();
  for (const job of jobs) grouped.set(job.batchId, [...(grouped.get(job.batchId) ?? []), job]);
  return [...grouped.entries()].map(([id, batchJobs]) => ({
    id,
    title: deriveBatchTitle(id, batchJobs),
    projectRoot: batchJobs[0]?.projectRoot ?? "",
    running: batchJobs.filter((job) => statusKind(job.status) === "running").length,
    completed: batchJobs.filter((job) => statusKind(job.status) === "done").length,
    failed: batchJobs.filter((job) => statusKind(job.status) === "issues").length,
    createdAt: Math.min(...batchJobs.map((job) => job.createdAt ?? Number.POSITIVE_INFINITY)),
    updatedAt: Math.max(...batchJobs.map((job) => job.lastActivityAt ?? job.createdAt ?? 0)),
  }));
}

function normalizeProjects(value: unknown, jobs: readonly Job[]): ProjectInfo[] {
  const projects = new Map<string, ProjectInfo>();
  for (const entry of asArray(value)) {
    const project = asRecord(entry);
    const projectRoot = asString(first(project.project_root, project.root, project.path));
    if (!projectRoot) continue;
    projects.set(projectRoot, {
      projectRoot,
      projectName: asString(first(project.project_name, project.name), basename(projectRoot) || "当前项目"),
      running: asNumber(project.running) ?? 0,
      total: asNumber(project.total) ?? 0,
      updatedAt: timestamp(project.updated_at),
    });
  }
  return projects.size ? [...projects.values()] : deriveProjects(jobs);
}

function deriveProjects(jobs: readonly Job[]): ProjectInfo[] {
  const grouped = new Map<string, Job[]>();
  for (const job of jobs) {
    if (!job.projectRoot) continue;
    grouped.set(job.projectRoot, [...(grouped.get(job.projectRoot) ?? []), job]);
  }
  return [...grouped.entries()].map(([projectRoot, projectJobs]) => ({
    projectRoot,
    projectName: projectJobs[0]?.projectName || basename(projectRoot) || "当前项目",
    running: projectJobs.filter((job) => statusKind(job.status) === "running").length,
    total: projectJobs.length,
    updatedAt: Math.max(...projectJobs.map((job) => job.lastActivityAt ?? job.createdAt ?? 0)),
  }));
}

function normalizeActiveProject(value: unknown): ActiveProject {
  const active = asRecord(value);
  return {
    projectRoot: asString(active.project_root) || null,
    projectName: asString(active.project_name) || null,
  };
}

function normalizeCapabilities(value: unknown): ExecutorCapabilities | null {
  const data = asRecord(value);
  if (Object.keys(data).length === 0) return null;
  return {
    claude: data.claude === true,
    codex: data.codex === true,
    agentapi: data.agentapi === true,
  };
}

function normalizeDashboard(value: unknown): DashboardState {
  const data = asRecord(value);
  const nested = asRecord(first(data.dashboard, data.state, data.data));
  const joined = Object.keys(nested).length ? { ...data, ...nested } : data;
  const jobs = collectJobCandidates(joined)
    .map(normalizeJob)
    .filter((job): job is Job => job !== null);
  const selectedJobId = asString(first(joined.selected_job_id, joined.selectedJobId, joined.focus_job_id));
  const detailValue = first(joined.selected_job_detail, joined.selectedJobDetail, joined.selected_details);
  const detailRecord = asRecord(detailValue);
  if (
    Object.keys(detailRecord).length &&
    !first(detailRecord.job_id, detailRecord.id) &&
    selectedJobId
  ) {
    detailRecord.job_id = selectedJobId;
  }
  const selectedJobDetail = normalizeJob(detailValue);
  if (selectedJobDetail) {
    const base = jobs.find((job) => job.id === selectedJobDetail.id);
    if (base) {
      if (!base.telemetry?.hasData && selectedJobDetail.telemetry?.hasData) {
        base.telemetry = selectedJobDetail.telemetry;
      }
      if (!base.verification && selectedJobDetail.verification) {
        base.verification = selectedJobDetail.verification;
      }
      if (base.loopHealth === "ok" && selectedJobDetail.loopHealth !== "ok") {
        base.loopHealth = selectedJobDetail.loopHealth;
        base.loopWarningReason = selectedJobDetail.loopWarningReason;
      }
      if (!base.summary && selectedJobDetail.summary) base.summary = selectedJobDetail.summary;
      if (!base.changedFiles.length && selectedJobDetail.changedFiles.length) {
        base.changedFiles = selectedJobDetail.changedFiles;
      }
      if (selectedJobDetail.logs.stdout.length || selectedJobDetail.logs.stderr.length) {
        base.logs = selectedJobDetail.logs;
      }
    }
  }
  const explicitHealth = normalizeHealthSummary(
    first(joined.health_summary, joined.healthSummary),
  );
  return {
    jobs,
    batches: normalizeBatches(first(joined.batches, joined.groups), jobs).sort(
      (left, right) => (right.updatedAt ?? right.createdAt ?? 0) - (left.updatedAt ?? left.createdAt ?? 0),
    ),
    projects: normalizeProjects(joined.projects, jobs),
    activeProject: normalizeActiveProject(joined.active_project),
    capabilities: normalizeCapabilities(joined.capabilities),
    focusBatchId: asString(joined.focus_batch_id),
    batchScope: asString(joined.batch_scope) === "all" ? "all" : "current",
    healthSummary: explicitHealth ?? deriveHealthSummary(jobs),
    projectHealthSummary: normalizeHealthSummary(
      first(joined.project_health_summary, joined.projectHealthSummary),
    ),
    // Agent Flow dashboards only ever render the inline or side-panel surfaces.
    surface: (() => {
      const surface = normalizeSurface(first(joined.surface, data.surface));
      return surface === "side_panel" || surface === "inline" ? surface : null;
    })(),
    granularity: normalizeGranularity(
      first(joined.delegation_granularity, joined.delegationGranularity, joined.granularity),
    ),
    selectedJobDetail,
    selectedJobId,
  };
}

function projectJobs(): Job[] {
  return state.dashboard?.jobs ?? [];
}

function scopedBatches(): BatchInfo[] {
  const jobs = projectJobs();
  const byId = new Map<string, Job[]>();
  for (const job of jobs) byId.set(job.batchId, [...(byId.get(job.batchId) ?? []), job]);
  const metadata = new Map((state.dashboard?.batches ?? []).map((batch) => [batch.id, batch]));
  for (const batch of state.dashboard?.batches ?? []) {
    if (!byId.has(batch.id)) byId.set(batch.id, []);
  }
  return [...byId.entries()]
    .map(([id, batchJobs]) => {
      const server = metadata.get(id);
      return {
        id,
        title: server?.title || deriveBatchTitle(id, batchJobs),
        projectRoot: batchJobs[0]?.projectRoot ?? server?.projectRoot ?? "",
        running: batchJobs.filter((job) => statusKind(job.status) === "running").length || server?.running || 0,
        completed:
          batchJobs.filter((job) => statusKind(job.status) === "done").length || server?.completed || 0,
        failed: batchJobs.filter((job) => statusKind(job.status) === "issues").length || server?.failed || 0,
        createdAt:
          server?.createdAt ?? Math.min(...batchJobs.map((job) => job.createdAt ?? Number.POSITIVE_INFINITY)),
        updatedAt: Math.max(
          server?.updatedAt ?? 0,
          ...batchJobs.map((job) => job.lastActivityAt ?? job.createdAt ?? 0),
        ),
      };
    })
    .sort((left, right) => (right.updatedAt ?? right.createdAt ?? 0) - (left.updatedAt ?? left.createdAt ?? 0));
}

function visibleJobs(): Job[] {
  const jobs = projectJobs();
  if (state.batchScope === "all" || !state.activeBatchId) return jobs;
  return jobs.filter((job) => job.batchId === state.activeBatchId);
}

/** Resolve the batch filter used by backend dashboard and telemetry requests. */
function activeBatchScopeId(): string | null {
  if (state.batchScope === "all" || !state.activeBatchId) return null;
  return state.activeBatchId;
}

function selectedJob(): Job | null {
  const jobs = state.dashboard?.jobs ?? [];
  const found = jobs.find((job) => job.id === state.selectedJobId);
  if (found) return found;
  // The focused selection may be omitted from `jobs[]` (e.g. filtered by project
  // or batch). The backend still ships `selected_job_detail`, so honour it rather
  // than dropping the Side Panel inspector.
  const detail = state.dashboard?.selectedJobDetail;
  if (detail && detail.id === state.selectedJobId) return detail;
  // A focused batch may hide the previously selected job; fall back to the visible set.
  return visibleJobs().find((job) => job.id === state.selectedJobId) ?? null;
}

function resolveModelLabel(job: Json, provider: string): string {
  const raw = asString(first(job.resolved_model, job.model, job.model_name)).trim();
  if (raw) return raw;
  const defaults: Record<string, string> = {
    deepseek: "deepseek-v4.1",
    google: "gemini",
    openai: "gpt",
    anthropic: "claude",
  };
  return defaults[provider] || "default";
}

function deriveOrbState(job: Json, status: string, stage: OrbStage, idleState: IdleState): OrbState {
  const explicit = normalizeOrbState(asString(first(job.orb_state, job.orbState)));
  if (explicit) return explicit;
  const normalized = status.toLowerCase();
  if (normalized === "queued" || normalized === "pending" || normalized === "starting" || normalized === "created") {
    return "queued";
  }
  const kind = statusKind(status);
  if (kind === "issues") {
    return /timeout|timed_out|time_out/.test(normalized) ? "stalled" : "failed";
  }
  if (kind === "done") return "completed";
  if (kind === "other") return "queued";
  if (idleState === "stalled") return "stalled";
  if (idleState === "warn") return "slow_warn";
  if (stage === "verifying") return "verifying";
  if (stage === "thinking" || stage === "preparing") return "thinking";
  if (stage === "working") return "executing";
  const role = asString(job.role).toLowerCase();
  if (role === "explorer" || role === "reviewer") return "thinking";
  return "executing";
}

function nodeElapsed(node: FlowNode<Job>): number {
  return node.attempts.reduce((total, attempt) => total + jobElapsed(attempt), 0);
}

function metricMap(): Map<string, NodeMetric> {
  return new Map(
    (state.dashboard?.jobs ?? []).map((job) => [
      job.id,
      {
        orbState: job.orbState,
        activityLabel: job.activityLabel,
        stageProgress: job.stageProgress,
        idleSec: job.idleSec,
        lastActivityAt: job.lastActivityAt,
      },
    ]),
  );
}

function graph(): { nodes: FlowNode<Job>[]; edges: FlowEdge[] } {
  return buildFlowGraph(visibleJobs(), metricMap());
}

function originOrbState(nodes: readonly FlowNode<Job>[]): OrbState {
  const states = nodes.map((node) => node.orbState);
  if (states.includes("stalled")) return "stalled";
  if (states.includes("failed")) return "failed";
  if (states.includes("slow_warn")) return "slow_warn";
  if (states.includes("executing")) return "executing";
  if (states.includes("thinking")) return "thinking";
  if (states.length && states.every((value) => value === "completed")) return "completed";
  if (states.includes("queued")) return "queued";
  return "completed";
}

function originMarkup(nodes: readonly FlowNode<Job>[]): string {
  return `
    <div class="origin-node" data-flow-node="${AGY_ROOT_ID}" data-vendor="agy" aria-label="AGY 调度器">
      <span class="flow-port port-exit" data-port-node="${AGY_ROOT_ID}" data-port-kind="exit" aria-hidden="true"></span>
      <div class="origin-orb">${renderOrb({ state: originOrbState(nodes), vendor: "agy", size: 40, key: "__agy_root__" })}</div>
      <span class="origin-title mono">AGY</span>
    </div>`;
}

function inlineGateState(job: Job): GateStatus | null {
  if (statusKind(job.status) !== "done" || !job.verification) return null;
  return job.verification.gateStatus;
}

function workerCardMarkup(node: FlowNode<Job>): string {
  const job = node.latest;
  const kind = statusKind(job.status);
  const idleState = job.idleState ?? deriveIdleState(job.status, node.idleSec, null);
  const title = jobTitle(job);
  const stateClass = job.orbState.replaceAll("_", "-");
  const gate = inlineGateState(job);
  const gateMarkup = gate
    ? `<span class="pill-gate is-${gate}" data-pill-gate title="验收${gateLabel(gate)}">${gateSymbol(gate)}</span>`
    : `<span class="pill-gate" data-pill-gate hidden></span>`;
  const loopMarkup =
    job.loopHealth === "ok"
      ? `<span class="pill-loop" data-pill-loop hidden></span>`
      : `<span class="pill-loop is-${job.loopHealth}" data-pill-loop>${job.loopHealth === "tripped" ? "熔断" : "循环"}</span>`;
  return `
    <article class="worker-pill orb-${stateClass} state-${kind}${idleState === "warn" ? " is-slow" : ""}${idleState === "stalled" ? " is-stalled" : ""}" data-flow-node="${escapeHtml(node.id)}" data-job-id="${escapeHtml(job.id)}" data-vendor="${job.vendor}" data-orb-state="${job.orbState}" tabindex="0" role="button" aria-label="查看 ${escapeHtml(title)}" title="${escapeHtml(title)}">
      <span class="flow-port port-entry" data-port-node="${escapeHtml(node.id)}" data-port-kind="entry" aria-hidden="true"></span>
      <span class="flow-port port-exit" data-port-node="${escapeHtml(node.id)}" data-port-kind="exit" aria-hidden="true"></span>
      <div class="pill-orb">${renderOrb({ state: job.orbState, vendor: job.vendor, provider: job.modelProvider, size: 38, key: job.id })}</div>
      <div class="pill-copy">
        <span class="pill-status mono"><i class="status-dot" aria-hidden="true"></i><span data-pill-status-text>${escapeHtml(orbStatusLabel(job))}</span></span>
        <span class="pill-meta mono"><span data-pill-vendor>${escapeHtml(vendorLabel(job.vendor))}</span><span class="pill-sep" aria-hidden="true"> · </span><span data-live-elapsed="node:${escapeHtml(node.id)}">${escapeHtml(formatElapsed(nodeElapsed(node)))}</span></span>
      </div>
      <span class="pill-flags">${gateMarkup}${loopMarkup}</span>
    </article>`;
}

function nodeTiers(nodes: readonly FlowNode<Job>[]): string {
  const byDepth = new Map<number, FlowNode<Job>[]>();
  for (const node of nodes) byDepth.set(node.depth, [...(byDepth.get(node.depth) ?? []), node]);
  return [...byDepth.entries()]
    .sort(([left], [right]) => left - right)
    .map(
      ([depth, column]) => `
        <section class="flow-tier" data-depth="${depth}" aria-label="协作层 ${depth + 1}">
          <div class="tier-grid">${column.map(workerCardMarkup).join("")}</div>
        </section>`,
    )
    .join("");
}

function emptyMarkup(): string {
  return `
    <div class="canvas-empty">
      <div class="empty-orb">${renderOrb({ state: "queued", vendor: "agy", size: 64, key: "__empty__" })}</div>
      <p class="empty-title">暂无协作任务</p>
      <span class="empty-hint mono">AGY · standby</span>
    </div>`;
}

function flowScrollMarkup(nodes: readonly FlowNode<Job>[]): string {
  return `
    <div class="flow-scroll">
      ${originMarkup(nodes)}
      <div class="flow-tiers" aria-label="Agent 协作节点">${nodeTiers(nodes)}</div>
    </div>`;
}

/** Ordered, structural identity of what is mounted; changes here require a rebuild. */
function topologyKeyFor(nodes: readonly FlowNode<Job>[], edges: readonly FlowEdge[]): string {
  return `${nodes.map((node) => `${node.id}:${node.depth}`).join(",")}|${edges.map((edge) => `${edge.id}:${edge.kind}`).join(",")}`;
}

function changedFileCount(job: Job): number {
  return job.changedFiles.length;
}

function actionMarkup(job: Job): string {
  const buttons: string[] = [];
  const button = (action: ActionName, label: string, quiet = false) => {
    const key = `${job.id}:${action}`;
    const armed = state.armedAction === key;
    const busy = state.busyActions.has(key);
    return `<button class="drawer-action${quiet ? " quiet" : ""}${armed ? " armed" : ""}" type="button" data-action="${action}" data-job-id="${escapeHtml(job.id)}" ${busy ? "disabled" : ""}>${busy ? "处理中…" : armed ? "再次确认" : label}</button>`;
  };
  const kind = statusKind(job.status);
  if (kind === "running") buttons.push(button("cancel", "取消任务", true));
  if (job.worktreeStatus === "isolated" && (kind === "done" || kind === "issues")) {
    if (kind === "done") buttons.push(button("merge_worktree", "合并分支"));
    buttons.push(button("cleanup_worktree", "清理工作树", true));
  }
  return buttons.join("");
}

function crossReviewMarkup(job: Job): string {
  const kind = statusKind(job.status);
  if (kind !== "done" || job.role.toLowerCase() !== "implementer") return "";
  if (job.verification?.review?.crossReviewed || !state.hostCapabilities?.message) return "";
  const busy = state.busyActions.has(`${job.id}:cross_review`);
  return `<button class="drawer-action" type="button" data-request-review="${escapeHtml(job.id)}" ${busy ? "disabled" : ""}>${busy ? "请求中…" : "请求交叉审查"}</button>`;
}

function drawerGateChipsMarkup(job: Job): string {
  return (
    verificationChips(job.verification)
      .map(
        (chip) =>
          `<span class="gate-chip is-${chip.status}" title="${escapeHtml(chip.label)} · ${escapeHtml(gateLabel(chip.status))}"><i aria-hidden="true">${gateSymbol(chip.status)}</i>${escapeHtml(chip.label)}</span>`,
      )
      .join("") || `<span class="gate-chip is-muted"><i aria-hidden="true">–</i>暂无验收</span>`
  );
}

function drawerHealthMarkup(job: Job): string {
  const telemetry = job.telemetry;
  const gate = job.verification?.gateStatus;
  const chips = drawerGateChipsMarkup(job);
  return `
    <section class="drawer-section drawer-health" data-drawer-health>
      <div class="drawer-health-head">
        <span class="section-label">Health &amp; Verification</span>
        <span class="gate-status${gate ? ` is-${gate}` : ""}" data-drawer-gate${gate ? "" : " hidden"}>${gate ? `${gateSymbol(gate)} ${escapeHtml(gateLabel(gate))}` : ""}</span>
      </div>
      <div class="drawer-health-grid mono">
        <div><span>Tokens</span><strong data-drawer-tel="tokens">${telemetry?.hasData ? formatTokens(telemetry.totalTokens) : "—"}</strong></div>
        <div><span>Cache</span><strong class="tone-${cacheTone(telemetry?.cacheHitRate ?? null)}" data-drawer-tel="cache">${telemetry?.hasData ? formatPercent(telemetry.cacheHitRate) : "—"}</strong></div>
        <div><span>Turns</span><strong data-drawer-tel="turns">${telemetry?.hasData ? formatCount(telemetry.turns) : "—"}</strong></div>
        <div><span>Errors</span><strong data-drawer-tel="errors">${telemetry?.hasData ? formatCount(telemetry.totalErrors) : "—"}</strong></div>
      </div>
      <div class="drawer-gatechips" data-drawer-gatechips>${chips}</div>
      <div class="drawer-loop ${job.loopHealth === "tripped" ? "is-tripped" : "is-warning"}" data-drawer-loop ${job.loopHealth === "ok" ? "hidden" : ""}>${escapeHtml(job.loopWarningReason || (job.loopHealth === "tripped" ? "循环已熔断" : "循环预警"))}</div>
    </section>`;
}

function retryMarkup(job: Job): string {
  if (statusKind(job.status) === "running") return "";
  if (!state.hostCapabilities?.message) return "";
  const busy = state.busyActions.has(`${job.id}:retry`);
  return `<button class="drawer-action" type="button" data-retry-job="${escapeHtml(job.id)}" ${busy ? "disabled" : ""}>${busy ? "重试中…" : "重试"}</button>`;
}

function drawerMarkup(): string {
  const job = selectedJob();
  if (!state.drawerOpen || !job) return "";
  const title = jobTitle(job);
  const stateClass = job.orbState.replaceAll("_", "-");
  const files = changedFileCount(job);
  const idleText = job.status === "running" ? `${formatElapsed(job.idleSec)} idle` : "—";
  const note = timeoutNote(job);
  const actions = `${actionMarkup(job)}${crossReviewMarkup(job)}${retryMarkup(job)}`;
  return `
    <div class="drawer-layer" data-drawer-layer>
      <button class="drawer-backdrop" type="button" data-close-drawer aria-label="关闭详情"></button>
      <aside class="detail-drawer" id="detail-drawer" role="dialog" aria-modal="false" aria-labelledby="drawer-title">
        <header class="drawer-head">
          <div class="drawer-orb">${renderOrb({ state: job.orbState, vendor: job.vendor, provider: job.modelProvider, size: 40, key: `drawer:${job.id}` })}</div>
          <div class="drawer-heading">
            <div class="drawer-eyebrow mono" data-drawer-eyebrow>${escapeHtml(vendorLabel(job.vendor))} · ${escapeHtml(job.modelLabel)}</div>
            <h2 id="drawer-title" data-drawer-title>${escapeHtml(title)}</h2>
            <span class="drawer-badge mono orb-${stateClass}" data-drawer-badge>${escapeHtml(orbStatusLabel(job))}</span>
          </div>
          <button class="drawer-close" type="button" data-close-drawer aria-label="关闭详情">×</button>
        </header>
        <div class="drawer-scroll" id="drawer-scroll">
          <div class="drawer-meta-grid mono">
            <div class="meta-cell"><span class="meta-label">Orb</span><span class="meta-value" data-meta="state">${escapeHtml(job.orbState.replaceAll("_", " "))}</span></div>
            <div class="meta-cell"><span class="meta-label">Elapsed</span><span class="meta-value" data-meta="elapsed">${escapeHtml(formatElapsed(jobElapsed(job)))}</span></div>
            <div class="meta-cell"><span class="meta-label">Idle</span><span class="meta-value" data-meta="idle">${escapeHtml(idleText)}</span></div>
            <div class="meta-cell"><span class="meta-label">Files</span><span class="meta-value" data-meta="files">${files}</span></div>
          </div>
          ${drawerHealthMarkup(job)}
          <div class="drawer-note" data-drawer-note${note ? "" : " hidden"}>${escapeHtml(note)}</div>
          <section class="drawer-section">
            <span class="section-label">Summary</span>
            <p class="detail-prose drawer-summary-preview" data-drawer-summary>${escapeHtml(summaryPreview(job))}</p>
          </section>
          <div class="intervention-row" data-actions>${actions}</div>
        </div>
      </aside>
    </div>`;
}

function bannerMarkup(): string {
  if (state.toolError) return `<div class="canvas-banner danger" role="alert">${escapeHtml(state.toolError)}</div>`;
  if (state.notice) return `<div class="canvas-banner ${state.noticeKind}" role="status">${escapeHtml(state.notice)}</div>`;
  return "";
}

function captureFocus(): FocusSnapshot | null {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !root.contains(active)) return null;
  if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) {
    return {
      selector: active.id ? `#${CSS.escape(active.id)}` : "",
      value: active.value,
      start: active.selectionStart,
      end: active.selectionEnd,
    };
  }
  return active.id ? { selector: `#${CSS.escape(active.id)}`, value: "", start: null, end: null } : null;
}

interface FocusSnapshot {
  selector: string;
  value: string;
  start: number | null;
  end: number | null;
}

function restoreFocus(focus: FocusSnapshot | null): void {
  if (!focus?.selector) return;
  const element = root.querySelector<HTMLElement>(focus.selector);
  if (!element) return;
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    if (element.value !== focus.value) element.value = focus.value;
    element.focus({ preventScroll: true });
    if (focus.start !== null && focus.end !== null) element.setSelectionRange(focus.start, focus.end);
  } else {
    element.focus({ preventScroll: true });
  }
}

function saveView(): void {
  previousView = {
    scrollX: window.scrollX,
    scrollY: window.scrollY,
    drawerScroll: root.querySelector<HTMLElement>("#drawer-scroll")?.scrollTop ?? 0,
  };
}

function restoreView(): void {
  if (!previousView) return;
  window.scrollTo(previousView.scrollX, previousView.scrollY);
  const drawer = root.querySelector<HTMLElement>("#drawer-scroll");
  if (drawer) drawer.scrollTop = previousView.drawerScroll;
}

function setText(element: Element | null, text: string): void {
  if (element && element.textContent !== text) element.textContent = text;
}

function setClass(element: Element | null, className: string): void {
  if (element && element.className !== className) element.className = className;
}

function inlineBatchTitle(): string {
  if (state.batchScope === "all") return "全部批次";
  return (
    scopedBatches().find((batch) => batch.id === state.activeBatchId)?.title ||
    state.activeProject.projectName ||
    "Agent Flow"
  );
}

function inlineHealthMicro(): { text: string; tone: "good" | "warn" | "bad" | "muted" } {
  const health = state.dashboard?.healthSummary;
  if (!health) return { text: "", tone: "muted" };
  if (health.loopTrippedJobs > 0) {
    return { text: `已熔断 · ${health.loopTrippedJobs}`, tone: "bad" };
  }
  if (health.warningJobs > 0) {
    return { text: `循环预警 · ${health.warningJobs}`, tone: "warn" };
  }
  const rate = normalizeRate(health.cacheHitRate);
  if (health.totalTokens > 0) {
    return {
      text: `缓存 ${formatPercent(rate)} · ${formatTokens(health.totalTokens)}`,
      tone: cacheTone(rate),
    };
  }
  return { text: `共 ${formatCount(health.totalJobs)} 任务`, tone: "good" };
}

function inlineHeaderMarkup(): string {
  const health = inlineHealthMicro();
  return `
    <header class="inline-header">
      <span class="inline-batch-title" data-inline-title title="${escapeHtml(inlineBatchTitle())}">${escapeHtml(inlineBatchTitle())}</span>
      <span class="granularity-pill mono" data-inline-granularity>${escapeHtml(state.dashboard?.granularity ?? "balanced")}</span>
      <span class="inline-health tone-${health.tone}" data-inline-health${health.text ? "" : " hidden"}>${escapeHtml(health.text)}</span>
    </header>`;
}

function patchInlineHeader(shell: HTMLElement): void {
  const title = inlineBatchTitle();
  const titleEl = shell.querySelector<HTMLElement>("[data-inline-title]");
  if (titleEl) {
    setText(titleEl, title);
    if (titleEl.getAttribute("title") !== title) titleEl.setAttribute("title", title);
  }
  setText(shell.querySelector("[data-inline-granularity]"), state.dashboard?.granularity ?? "balanced");
  const health = inlineHealthMicro();
  const healthEl = shell.querySelector<HTMLElement>("[data-inline-health]");
  if (healthEl) {
    healthEl.hidden = !health.text;
    setText(healthEl, health.text);
    setClass(healthEl, `inline-health tone-${health.tone}`);
  }
}

function ensureShell(): { shell: HTMLElement; stage: HTMLElement } {
  let shell = root.querySelector<HTMLElement>(".app-shell");
  if (!shell) {
    root.innerHTML = `<div class="app-shell">${inlineHeaderMarkup()}<button class="refresh-btn" type="button" data-refresh-now aria-label="刷新" title="刷新">↻</button><div class="canvas-banner-slot"></div><main class="aux-stage" id="canvas-stage"><svg class="flow-lines" aria-hidden="true" preserveAspectRatio="none"></svg></main><div id="drawer-mount"></div></div>`;
    shell = root.querySelector<HTMLElement>(".app-shell");
  }
  const stage = root.querySelector<HTMLElement>("#canvas-stage");
  if (!shell || !stage) throw new Error("Agent Flow shell could not be mounted");
  if (!flowRouter) flowRouter = mountFlowRouter(stage, []);
  observeShell(shell);
  patchInlineHeader(shell);
  return { shell, stage };
}

/** Keep the inline iframe exactly as tall as the card. No viewport math, no scrollbars. */
function observeShell(shell: HTMLElement): void {
  if (!sizeObserver) sizeObserver = new ResizeObserver(() => scheduleSizeSync());
  sizeObserver.disconnect();
  sizeObserver.observe(shell);
  scheduleSizeSync();
}

function scheduleSizeSync(): void {
  if (sizeFrame !== 0) return;
  sizeFrame = window.requestAnimationFrame(() => {
    sizeFrame = 0;
    if (!state.connected || state.surface === "side_panel") return;
    const shell = root.querySelector<HTMLElement>(".app-shell");
    if (!shell) return;
    const height = Math.ceil(shell.getBoundingClientRect().height + 6);
    const width = Math.max(1, Math.ceil(document.documentElement.clientWidth));
    void app.sendSizeChanged({ width, height }).catch(() => undefined);
  });
}

function patchBanner(shell: HTMLElement): void {
  const slot = shell.querySelector<HTMLElement>(".canvas-banner-slot");
  if (!slot) return;
  const markup = bannerMarkup();
  if (bannerHtml !== markup) {
    bannerHtml = markup;
    slot.innerHTML = markup;
  }
}

function nodeClassFor(node: FlowNode<Job>): string {
  const job = node.latest;
  const kind = statusKind(job.status);
  const idleState = job.idleState ?? deriveIdleState(job.status, node.idleSec, null);
  const stateClass = job.orbState.replaceAll("_", "-");
  return `worker-pill orb-${stateClass} state-${kind}${idleState === "warn" ? " is-slow" : ""}${idleState === "stalled" ? " is-stalled" : ""}`;
}

function applyNodeState(node: FlowNode<Job>): void {
  const job = node.latest;
  const mounted = mountedNodes.get(node.id);
  if (!mounted) return;
  const element = mounted.element;
  const title = jobTitle(job);
  const className = nodeClassFor(node);
  if (element.className !== className) element.className = className;
  if (element.dataset.jobId !== job.id) element.dataset.jobId = job.id;
  if (element.dataset.vendor !== job.vendor) element.dataset.vendor = job.vendor;
  if (element.dataset.orbState !== job.orbState) element.dataset.orbState = job.orbState;
  const aria = `查看 ${title}`;
  if (element.getAttribute("aria-label") !== aria) element.setAttribute("aria-label", aria);
  if (element.getAttribute("title") !== title) element.setAttribute("title", title);
  setText(mounted.statusEl, orbStatusLabel(job));
  if (mounted.metaEl) setText(mounted.metaEl, vendorLabel(job.vendor));
  setText(element.querySelector<HTMLElement>("[data-live-elapsed]"), formatElapsed(nodeElapsed(node)));
  const gate = inlineGateState(job);
  if (mounted.gateEl) {
    mounted.gateEl.hidden = !gate;
    mounted.gateEl.className = gate ? `pill-gate is-${gate}` : "pill-gate";
    mounted.gateEl.textContent = gate ? gateSymbol(gate) : "";
    if (gate) mounted.gateEl.setAttribute("title", `验收${gateLabel(gate)}`);
  }
  if (mounted.loopEl) {
    mounted.loopEl.hidden = job.loopHealth === "ok";
    mounted.loopEl.className =
      job.loopHealth === "tripped"
        ? "pill-loop is-tripped"
        : job.loopHealth === "warning"
          ? "pill-loop is-warning"
          : "pill-loop";
    mounted.loopEl.textContent =
      job.loopHealth === "tripped" ? "熔断" : job.loopHealth === "warning" ? "循环" : "";
  }
  if (mounted.orb) {
    updateOrb(mounted.orb, {
      orbState: job.orbState,
      vendor: job.vendor,
      modelProvider: job.modelProvider,
    });
  }
}

function rebuildStage(stage: HTMLElement, nodes: readonly FlowNode<Job>[]): void {
  const scroll = stage.querySelector<HTMLElement>(".flow-scroll");
  if (scroll) scroll.remove();
  stage.querySelectorAll(".canvas-empty").forEach((element) => element.remove());
  mountedNodes = new Map();
  if (!nodes.length) {
    stage.insertAdjacentHTML("beforeend", emptyMarkup());
    mountOrbs(stage);
    return;
  }
  stage.insertAdjacentHTML("beforeend", flowScrollMarkup(nodes));
  const origin = stage.querySelector<HTMLElement>(".origin-node");
  if (origin) {
    mountedNodes.set(AGY_ROOT_ID, {
      id: AGY_ROOT_ID,
      element: origin,
      orb: origin.querySelector<HTMLCanvasElement>("canvas[data-orb]"),
      statusEl: null,
      metaEl: null,
      gateEl: null,
      loopEl: null,
    });
  }
  for (const node of nodes) {
    const card = stage.querySelector<HTMLElement>(`[data-flow-node="${CSS.escape(node.id)}"]`);
    if (!(card instanceof HTMLElement)) continue;
    mountedNodes.set(node.id, {
      id: node.id,
      element: card,
      orb: card.querySelector<HTMLCanvasElement>("canvas[data-orb]"),
      statusEl: card.querySelector<HTMLElement>("[data-pill-status-text]"),
      metaEl: card.querySelector<HTMLElement>("[data-pill-vendor]"),
      gateEl: card.querySelector<HTMLElement>("[data-pill-gate]"),
      loopEl: card.querySelector<HTMLElement>("[data-pill-loop]"),
    });
  }
  mountOrbs(stage);
}

function patchOrigin(nodes: readonly FlowNode<Job>[]): void {
  const origin = mountedNodes.get(AGY_ROOT_ID);
  if (!origin?.orb) return;
  updateOrb(origin.orb, { orbState: originOrbState(nodes), vendor: "agy" });
}

function syncStage(stage: HTMLElement, nodes: readonly FlowNode<Job>[], edges: readonly FlowEdge[]): void {
  const nextTopology = topologyKeyFor(nodes, edges);
  // Rebuild only when the visible node/edge identity changes. Container resizes and
  // orbital state changes are handled by the ResizeObserver and in-place patching,
  // so a poll tick can never tear down a canvas or an SVG path.
  if (nextTopology !== topologyKey) {
    topologyKey = nextTopology;
    rebuildStage(stage, nodes);
    flowRouter?.dispose();
    flowRouter = mountFlowRouter(stage, edges);
    return;
  }
  // Zero-flicker path: patch every visible node in place, then patch edge states.
  patchOrigin(nodes);
  for (const node of nodes) applyNodeState(node);
  flowRouter?.update(edges);
}

function renderDrawer(): void {
  // The drawer is absolutely positioned inside the shell, so it never changes card height.
  const mountPoint = root.querySelector("#drawer-mount") ?? root;
  const existing = root.querySelector<HTMLElement>("[data-drawer-layer]");
  const job = selectedJob();
  if (!state.drawerOpen || !job) {
    if (existing) existing.remove();
    drawerJobId = "";
    return;
  }
  const drawer = existing?.querySelector<HTMLElement>(".detail-drawer");
  if (existing && drawer && drawerJobId === job.id) {
    // Same job: patch fields in place, keeping the live orb canvas and scroll offset.
    const stateClass = job.orbState.replaceAll("_", "-");
    const files = changedFileCount(job);
    setText(drawer.querySelector("[data-drawer-eyebrow]"), `${vendorLabel(job.vendor)} · ${job.modelLabel}`);
    setText(drawer.querySelector("[data-drawer-title]"), jobTitle(job));
    const badge = drawer.querySelector<HTMLElement>("[data-drawer-badge]");
    setClass(badge, `drawer-badge mono orb-${stateClass}`);
    setText(badge, orbStatusLabel(job));
    setText(drawer.querySelector('[data-meta="state"]'), job.orbState.replaceAll("_", " "));
    setText(drawer.querySelector('[data-meta="elapsed"]'), formatElapsed(jobElapsed(job)));
    setText(
      drawer.querySelector('[data-meta="idle"]'),
      job.status === "running" ? `${formatElapsed(job.idleSec)} idle` : "—",
    );
    setText(drawer.querySelector('[data-meta="files"]'), String(files));
    const note = timeoutNote(job);
    const noteEl = drawer.querySelector<HTMLElement>("[data-drawer-note]");
    if (noteEl) {
      noteEl.hidden = !note;
      setText(noteEl, note);
    }
    setText(drawer.querySelector("[data-drawer-summary]"), summaryPreview(job));
    const telemetry = job.telemetry;
    setText(
      drawer.querySelector('[data-drawer-tel="tokens"]'),
      telemetry?.hasData ? formatTokens(telemetry.totalTokens) : "—",
    );
    const cacheEl = drawer.querySelector<HTMLElement>('[data-drawer-tel="cache"]');
    if (cacheEl) {
      setText(cacheEl, telemetry?.hasData ? formatPercent(telemetry.cacheHitRate) : "—");
      setClass(cacheEl, `tone-${cacheTone(telemetry?.cacheHitRate ?? null)}`);
    }
    setText(
      drawer.querySelector('[data-drawer-tel="turns"]'),
      telemetry?.hasData ? formatCount(telemetry.turns) : "—",
    );
    setText(
      drawer.querySelector('[data-drawer-tel="errors"]'),
      telemetry?.hasData ? formatCount(telemetry.totalErrors) : "—",
    );
    const gate = job.verification?.gateStatus;
    const gateEl = drawer.querySelector<HTMLElement>("[data-drawer-gate]");
    if (gateEl) {
      gateEl.hidden = !gate;
      gateEl.className = gate ? `gate-status is-${gate}` : "gate-status";
      setText(gateEl, gate ? `${gateSymbol(gate)} ${gateLabel(gate)}` : "");
    }
    const chipsHtml = drawerGateChipsMarkup(job);
    const chipsEl = drawer.querySelector<HTMLElement>("[data-drawer-gatechips]");
    if (chipsEl && chipsEl.innerHTML !== chipsHtml) chipsEl.innerHTML = chipsHtml;
    const loopEl = drawer.querySelector<HTMLElement>("[data-drawer-loop]");
    if (loopEl) {
      loopEl.hidden = job.loopHealth === "ok";
      loopEl.className =
        job.loopHealth === "tripped" ? "drawer-loop is-tripped" : "drawer-loop is-warning";
      setText(
        loopEl,
        job.loopWarningReason || (job.loopHealth === "tripped" ? "循环已熔断" : "循环预警"),
      );
    }
    const actionsEl = drawer.querySelector("[data-actions]");
    const actionsHtml = `${actionMarkup(job)}${crossReviewMarkup(job)}${retryMarkup(job)}`;
    if (actionsEl && actionsEl.innerHTML !== actionsHtml) actionsEl.innerHTML = actionsHtml;
    const orb = drawer.querySelector<HTMLCanvasElement>("canvas[data-orb]");
    if (orb) updateOrb(orb, { orbState: job.orbState, vendor: job.vendor, modelProvider: job.modelProvider });
    return;
  }
  root.querySelectorAll("[data-drawer-layer]").forEach((element) => element.remove());
  mountPoint.insertAdjacentHTML("beforeend", drawerMarkup());
  drawerJobId = job.id;
  mountOrbs(root.querySelector<HTMLElement>("[data-drawer-layer]") ?? root);
}

/**
 * Build the embedded cockpit adapter once. It re-reads live state through the
 * closures below, so background polling never needs to rebuild it.
 */
function cockpitAdapter(): SidePanelCockpitAdapter {
  if (!sidePanelCockpit) {
    sidePanelCockpit = new SidePanelCockpitAdapter({
      app,
      dashboard: () => state.dashboard,
      scope: () => ({
        projectRoot: state.activeProject.projectRoot,
        batchId: activeBatchScopeId(),
        selectedJobId: state.selectedJobId,
        conversationId: state.conversationId,
        window: "5h",
        limit: 40,
      }),
      cockpitState: () => state.cockpitState,
      applyCockpitState: (next) => {
        state.cockpitState = next;
        if (next.context.conversationId) state.conversationId = next.context.conversationId;
      },
      hostCapabilities: () => state.hostCapabilities,
      refresh: () => refreshTelemetryAndDashboard(),
      notify: (message, kind) => setNotice(message, kind ?? "info"),
      openFullPanel: () => {
        state.cockpitView = "nodes";
        state.sideDetailOpen = false;
        refreshView();
      },
      refreshDashboard: () => refreshTelemetryAndDashboard(),
      applyPayload: (payload) => commitDashboard(payload, true),
    });
  }
  return sidePanelCockpit;
}

/** Normalize local dashboard state while preserving the latest backend telemetry. */
function cockpitStateFromDashboard(): CockpitState {
  if (state.cockpitState) return state.cockpitState;
  return normalizeCockpitState(dashboardToCockpitPayload(state.dashboard));
}

function sidePanelView(): SidePanelView {
  return {
    jobs: state.dashboard?.jobs ?? [],
    visibleJobs: visibleJobs(),
    projects: state.projects,
    batches: scopedBatches(),
    activeProject: state.activeProject,
    projectRoot: state.activeProject.projectRoot,
    projectPinned: state.projectPinned,
    batchScope: state.batchScope,
    activeBatchId: state.activeBatchId,
    granularity: state.dashboard?.granularity ?? "balanced",
    health: state.dashboard?.healthSummary ?? null,
    projectHealth: state.dashboard?.projectHealthSummary ?? null,
    graph: graph(),
    selectedJob: state.sideDetailOpen ? selectedJob() : null,
    selectedTab: state.sideTab,
    topologyCollapsed: state.topologyCollapsed,
    hostCanMessage: Boolean(state.hostCapabilities?.message),
    busyActions: state.busyActions,
    armedAction: state.armedAction,
    notice: state.notice,
    noticeKind: state.noticeKind,
    toolError: state.toolError,
    cockpitState: state.dashboard || state.cockpitState ? cockpitStateFromDashboard() : null,
    cockpitAdapter: cockpitAdapter(),
    cockpitView: state.cockpitView,
    onCockpitViewChange: (view) => {
      state.cockpitView = view;
      refreshView();
    },
    app,
    onRefresh: () => {
      void refreshTelemetryAndDashboard();
    },
  };
}

/** Full remount: only for shell-level structure changes (first render, surface switch). */
function render(): void {
  saveView();
  const focus = captureFocus();
  document.body.dataset.surface = state.surface;
  flowRouter?.dispose();
  flowRouter = null;
  sidePanel?.dispose();
  sidePanel = null;
  mountedNodes = new Map();
  topologyKey = "";
  drawerJobId = "";
  bannerHtml = "";
  renderedSurface = state.surface;
  root.innerHTML = "";
  if (state.surface === "side_panel") {
    root.classList.remove("drawer-open");
    sidePanel = new SidePanel(root);
    sidePanel.update(sidePanelView());
    return;
  }
  ensureShell();
  const shell = root.querySelector<HTMLElement>(".app-shell");
  const stage = root.querySelector<HTMLElement>("#canvas-stage");
  if (!shell || !stage) return;
  patchBanner(shell);
  const { nodes, edges } = graph();
  syncStage(stage, nodes, edges);
  renderDrawer();
  syncDrawerClass();
  restoreView();
  restoreFocus(focus);
}

/** In-place update used by polling: never touches shell/scroll unless topology changed. */
function refreshView(): void {
  if (renderedSurface !== state.surface) {
    render();
    return;
  }
  if (state.surface === "side_panel") {
    if (!sidePanel) {
      render();
      return;
    }
    sidePanel.update(sidePanelView());
    return;
  }
  const focus = captureFocus();
  const { shell, stage } = ensureShell();
  patchBanner(shell);
  const { nodes, edges } = graph();
  syncStage(stage, nodes, edges);
  renderDrawer();
  syncDrawerClass();
  restoreFocus(focus);
}

/** Mark the shell while the inline drawer is open so the flow area can contract. */
function syncDrawerClass(): void {
  root.classList.toggle("drawer-open", state.drawerOpen && Boolean(selectedJob()));
}

function setNotice(text: string, kind: "info" | "success" | "danger" = "info"): void {
  state.notice = text;
  state.noticeKind = kind;
  state.toolError = "";
  refreshView();
  window.setTimeout(() => {
    if (state.notice === text) {
      state.notice = "";
      refreshView();
    }
  }, 4500);
}

function applyHostTheme(value?: unknown): void {
  const theme = asString(value ?? app.getHostContext()?.theme).trim().toLowerCase();
  if (theme === "light" || theme === "dark") {
    document.documentElement.dataset.theme = theme;
  } else {
    delete document.documentElement.dataset.theme;
  }
}

function dashboardSignature(value: unknown): string {
  const data = asRecord(value);
  const nested = asRecord(first(data.dashboard, data.state, data.data));
  const joined = Object.keys(nested).length ? { ...data, ...nested } : data;
  const jobs = collectJobCandidates(joined).map((entry) => {
    const job = asRecord(entry);
    return {
      job_id: job.job_id,
      root_job_id: job.root_job_id,
      parent_job_id: job.parent_job_id,
      attempt_count: job.attempt_count,
      task_title: job.task_title,
      project_root: job.project_root,
      project_name: job.project_name,
      batch_id: job.batch_id,
      phase: job.phase,
      depends_on: job.depends_on,
      executor: job.executor,
      role: job.role,
      status: job.status,
      stage: job.stage,
      orb_state: job.orb_state,
      orb_status_text: job.orb_status_text,
      vendor: job.vendor,
      resolved_model: job.resolved_model,
      model_provider: job.model_provider,
      activity_label: job.activity_label,
      stage_progress: job.stage_progress,
      idle_sec: job.idle_sec,
      idle_state: job.idle_state,
      timeout_reason: job.timeout_reason,
      idle_level: deriveIdleState(asString(job.status), asNumber(job.idle_sec) ?? 0, job.idle_state),
      created_at: job.created_at,
      finished_at: job.finished_at,
      changed_files: job.changed_files,
      steps: job.steps,
      current_step: job.current_step,
      summary: first(job.summary, job.last_message, job.message, job.summary_preview),
      telemetry: job.telemetry,
      loop_health: job.loop_health,
      loop_warning_reason: job.loop_warning_reason,
      verification: job.verification,
      stdout_tail: job.stdout_tail,
      stderr_tail: job.stderr_tail,
      logs: job.logs,
    };
  });
  const batches = asArray(joined.batches).map((entry) => {
    const batch = asRecord(entry);
    return {
      batch_id: batch.batch_id,
      title: batch.title,
      project_root: batch.project_root,
      running: batch.running,
      completed: batch.completed,
      failed: batch.failed,
      created_at: batch.created_at,
      updated_at: batch.updated_at,
    };
  });
  try {
    return JSON.stringify({
      jobs,
      batches,
      projects: joined.projects,
      active_project: joined.active_project,
      capabilities: joined.capabilities,
      focus_batch_id: joined.focus_batch_id,
      focus_job_id: joined.focus_job_id,
      selected_job_id: joined.selected_job_id,
      selected_job_detail: first(joined.selected_job_detail, joined.selected_details),
      health_summary: joined.health_summary,
      project_health_summary: joined.project_health_summary,
      delegation_granularity: joined.delegation_granularity,
      surface: joined.surface,
    });
  } catch {
    return "";
  }
}

function mergeProjects(projects: readonly ProjectInfo[]): void {
  const merged = new Map(state.projects.map((project) => [project.projectRoot, project]));
  for (const project of projects) merged.set(project.projectRoot, project);
  state.projects = [...merged.values()].sort(
    (left, right) => Number(right.running > 0) - Number(left.running > 0) || left.projectName.localeCompare(right.projectName),
  );
}

/** Switch project scope and drop telemetry that belongs to the previous conversation. */
function applyActiveProject(next: ActiveProject): void {
  const changed = next.projectRoot !== state.activeProject.projectRoot;
  state.activeProject = next;
  if (changed) {
    state.conversationId = "";
    state.cockpitState = null;
  }
}

function commitDashboard(value: unknown, fromHost = false): void {
  const signature = dashboardSignature(value);
  const dashboard = normalizeDashboard(value);
  const changed = state.dashboard === null || signature !== state.lastDashboardSignature;
  const surface =
    dashboard.surface && dashboard.surface !== state.surface
      ? (dashboard.surface as AppSurface)
      : null;
  if (surface) {
    state.surface = surface;
    document.body.dataset.surface = surface;
  }
  state.dashboard = dashboard;
  state.lastDashboardSignature = signature;
  if (dashboard.activeProject.projectRoot && (!state.projectPinned || fromHost)) {
    applyActiveProject(dashboard.activeProject);
  }
  mergeProjects([...dashboard.projects, ...deriveProjects(dashboard.jobs)]);

  if (fromHost && dashboard.focusBatchId) {
    state.batchScope = "current";
    state.activeBatchId = dashboard.focusBatchId;
    state.batchPinned = true;
  } else if (fromHost && dashboard.batchScope === "all") {
    state.batchScope = "all";
    state.activeBatchId = "";
    state.batchPinned = false;
  } else if (!state.batchPinned && dashboard.focusBatchId) {
    // Follow the scheduler's default (most recent batch) until the user pins one.
    state.batchScope = "current";
    state.activeBatchId = dashboard.focusBatchId;
  }

  const batches = scopedBatches();
  if (state.batchScope === "all") {
    state.activeBatchId = "";
  } else if (!batches.some((batch) => batch.id === state.activeBatchId)) {
    // Default to the most recent batch, not an arbitrary historical one.
    state.activeBatchId =
      batches.find((batch) => batch.running > 0)?.id ?? batches[0]?.id ?? "";
  }
  if (!dashboard.jobs.some((job) => job.id === state.selectedJobId)) {
    state.selectedJobId = dashboard.selectedJobId || "";
    state.drawerOpen = false;
  }
  // The Side Panel starts on the batch overview (View A); drilling into a job is
  // always an explicit user action and must survive background polling.
  if (surface) {
    render();
  } else if (changed) {
    refreshView();
  }
  schedulePolling();
}

function toolResultMessage(result: unknown): string {
  const record = asRecord(result);
  const parts: string[] = [];
  for (const content of asArray(record.content)) {
    const text = asRecord(content).text;
    if (typeof text === "string") parts.push(text);
  }
  for (const key of ["error", "message"] as const) {
    const value = record[key];
    if (typeof value === "string") parts.push(value);
  }
  return parts.join(" ").trim() || "请求未成功完成";
}


function describeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return toolResultMessage(error);
}

async function requestDashboard(tool: DashboardToolName): Promise<{ ok: boolean; payload: unknown; message: string }> {
  try {
    const args: Json = { limit: 80 };
    if (state.batchScope === "all") args.batch_id = ALL_BATCHES;
    else if (state.activeBatchId) args.batch_id = state.activeBatchId;
    if (state.activeProject.projectRoot) args.project_root = state.activeProject.projectRoot;
    if (tool === "app_job_action_refresh") {
      args.action = "refresh";
      args.surface = state.surface;
      if (state.selectedJobId) {
        args.selected_job_id = state.selectedJobId;
        args.job_id = state.selectedJobId;
      }
      const result = await app.callServerTool({ name: "app_job_action", arguments: args });
      if (result.isError) return { ok: false, payload: null, message: toolResultMessage(result) };
      return { ok: true, payload: parseToolResult(result), message: "" };
    }
    if (tool === "open_dashboard" && state.selectedJobId) args.job_id = state.selectedJobId;
    if (tool === "app_get_dashboard_state" && state.selectedJobId) {
      args.selected_job_id = state.selectedJobId;
    }
    const result = await app.callServerTool({ name: tool, arguments: args });
    if (result.isError) return { ok: false, payload: null, message: toolResultMessage(result) };
    return { ok: true, payload: parseToolResult(result), message: "" };
  } catch (error) {
    return { ok: false, payload: null, message: describeError(error) };
  }
}

async function fetchDashboard(options: { manual?: boolean; force?: boolean } = {}): Promise<void> {
  if (!state.connected || !state.hostCapabilities?.serverTools) return;
  const manual = Boolean(options.manual);
  const force = Boolean(options.force || manual);
  if (force) {
    state.dashboardSeq += 1;
    if (state.polling) {
      state.pendingDashboardOptions = {
        force: true,
        manual: Boolean(state.pendingDashboardOptions?.manual || manual),
      };
      return;
    }
  } else if (state.polling) {
    return;
  }
  const reqSeq = state.dashboardSeq;
  state.polling = true;
  try {
    const primary = await requestDashboard(state.pollTool);
    if (reqSeq !== state.dashboardSeq) return;
    if (primary.ok && looksLikeDashboard(primary.payload)) {
      state.toolError = "";
      commitDashboard(primary.payload);
      return;
    }
    const fallbackTool: DashboardToolName =
      state.pollTool === "open_dashboard" ? "app_get_dashboard_state" : "open_dashboard";
    const fallback = await requestDashboard(fallbackTool);
    if (reqSeq !== state.dashboardSeq) return;
    if (fallback.ok && looksLikeDashboard(fallback.payload)) {
      state.pollTool = fallbackTool;
      state.toolError = "";
      commitDashboard(fallback.payload);
      return;
    }
    if (manual) setNotice("暂时无法连接到调度器，正在保留当前画布。", "danger");
  } finally {
    state.polling = false;
    if (state.pendingDashboardOptions) {
      const nextOpts = state.pendingDashboardOptions;
      state.pendingDashboardOptions = null;
      void fetchDashboard(nextOpts);
    }
  }
}

function readCachedCockpit(): CockpitState | null {
  try {
    const raw = window.localStorage?.getItem("geminiron:cockpit:v1");
    if (!raw) return null;
    return JSON.parse(raw) as CockpitState;
  } catch {
    return null;
  }
}

function writeCachedCockpit(cockpitState: CockpitState): void {
  try {
    window.localStorage?.setItem("geminiron:cockpit:v1", JSON.stringify(cockpitState));
  } catch {
    /* ignore sandboxed storage errors */
  }
}

function cockpitRequestArgs(): Json {
  const args: Json = {
    action: "get_cockpit_state",
    window: "5h",
    limit: 40,
  };
  if (state.projectPinned && state.activeProject.projectRoot) args.project_root = state.activeProject.projectRoot;
  const batchId = activeBatchScopeId();
  if (batchId) args.batch_id = batchId;
  if (state.selectedJobId) args.selected_job_id = state.selectedJobId;
  return args;
}

/** Fetch and cache the real cockpit snapshot, keeping the live dashboard attached. */
async function fetchCockpitState(options: { force?: boolean } = {}): Promise<CockpitState | null> {
  if (!state.connected || !state.hostCapabilities?.serverTools) return state.cockpitState;
  if (options.force) {
    state.cockpitSeq += 1;
    if (state.cockpitPolling) {
      state.pendingCockpitFetch = true;
      return new Promise<CockpitState | null>((resolve) => {
        state.pendingCockpitResolvers.push(resolve);
      });
    }
  } else if (state.cockpitPolling) {
    return state.cockpitState;
  }
  const reqSeq = state.cockpitSeq;
  const activeResolvers = state.pendingCockpitResolvers.splice(0);
  state.cockpitPolling = true;
  let resultState: CockpitState | null = state.cockpitState;
  try {
    const result = await app.callServerTool({
      name: "app_job_action",
      arguments: cockpitRequestArgs(),
    });
    if (reqSeq !== state.cockpitSeq) return state.cockpitState;
    if (result.isError) return state.cockpitState;
    const payload = asRecord(parseToolResult(result));
    const raw = asRecord(first(payload.cockpit_state, payload.cockpit, payload.state, payload));
    if (Object.keys(raw).length === 0) return state.cockpitState;
    const normalized = normalizeCockpitState(
      state.dashboard ? { ...raw, dashboard: state.dashboard } : raw,
    );
    state.cockpitState = normalized;
    writeCachedCockpit(normalized);
    resultState = normalized;
    return normalized;
  } catch {
    return state.cockpitState;
  } finally {
    state.cockpitPolling = false;
    if (state.pendingCockpitFetch) {
      state.pendingCockpitFetch = false;
      void fetchCockpitState({ force: true }).then((next) => {
        for (const resolve of activeResolvers) resolve(next);
        if (next) refreshView();
      });
    } else {
      for (const resolve of activeResolvers) resolve(resultState);
    }
  }
}

async function refreshTelemetryAndDashboard(): Promise<void> {
  await Promise.all([fetchDashboard({ manual: true, force: true }), fetchCockpitState({ force: true })]);
  refreshView();
  schedulePolling();
}

function schedulePolling(): void {
  if (state.pollTimer) window.clearInterval(state.pollTimer);
  const shouldPoll =
    state.autoRefresh && visibleJobs().some((job) => statusKind(job.status) === "running");
  state.pollTimer = shouldPoll ? window.setInterval(() => void pollTick(), POLL_MS) : undefined;
}

function scheduleCockpitPolling(): void {
  if (state.cockpitPollTimer) window.clearInterval(state.cockpitPollTimer);
  const shouldPoll =
    state.autoRefresh &&
    state.surface === "side_panel" &&
    state.connected &&
    Boolean(state.hostCapabilities?.serverTools);
  state.cockpitPollTimer = shouldPoll
    ? window.setInterval(() => void cockpitPollTick(), POLL_MS)
    : undefined;
}

/** Poll only while the focused batch still has work; terminal batches stop the timer. */
async function pollTick(): Promise<void> {
  if (!state.autoRefresh || visibleJobs().every((job) => statusKind(job.status) !== "running")) {
    schedulePolling();
    return;
  }
  await fetchDashboard();
  schedulePolling();
}

async function cockpitPollTick(): Promise<void> {
  if (!state.autoRefresh || document.hidden) return;
  const next = await fetchCockpitState();
  if (next) refreshView();
}

function disarmAction(refresh = true): void {
  if (state.armTimer !== undefined) window.clearTimeout(state.armTimer);
  state.armTimer = undefined;
  if (!state.armedAction) return;
  state.armedAction = null;
  if (refresh) refreshView();
}

function requestJobAction(action: ActionName, job: Job): void {
  const key = `${job.id}:${action}`;
  if (state.busyActions.has(key)) return;
  if (state.armedAction !== key) {
    if (state.armTimer !== undefined) window.clearTimeout(state.armTimer);
    state.armedAction = key;
    refreshView();
    state.armTimer = window.setTimeout(() => {
      if (state.armedAction === key) {
        state.armedAction = null;
        state.armTimer = undefined;
        refreshView();
      }
    }, 4500);
    return;
  }
  disarmAction(false);
  void runJobAction(action, job);
}

async function runJobAction(action: ActionName, job: Job): Promise<void> {
  const key = `${job.id}:${action}`;
  if (state.busyActions.has(key)) return;
  state.busyActions.add(key);
  refreshView();
  try {
    const result = await app.callServerTool({
      name: "app_job_action",
      arguments:
        action === "cancel"
          ? { action: "cancel", job_id: job.id, surface: state.surface }
          : { action, job_id: job.id, include_diff: false, surface: state.surface },
    });
    if (result.isError) throw new Error(toolResultMessage(result));
    const payload = asRecord(parseToolResult(result));
    if (payload.error || payload.applied === false || payload.cleaned === false) {
      setNotice(asString(first(payload.error, payload.message), "调度器没有应用这次操作。"), "danger");
    } else {
      const label = action === "cancel" ? "任务已取消" : action === "merge_worktree" ? "改动已合并" : "工作区已清理";
      setNotice(label, "success");
    }
    await fetchDashboard({ manual: true });
  } catch (error) {
    setNotice(`操作失败：${describeError(error)}`, "danger");
  } finally {
    state.busyActions.delete(key);
    refreshView();
  }
}

function openDrawer(jobId: string): void {
  const changedJob = state.selectedJobId !== jobId;
  state.selectedJobId = jobId;
  if (changedJob) state.sideTab = "overview";
  if (state.surface === "side_panel") {
    state.drawerOpen = false;
    state.sideDetailOpen = true;
    refreshView();
    void fetchDashboard({ manual: true }).then(() => schedulePolling());
    return;
  }
  state.drawerOpen = true;
  // Pin the visible batch so live polling cannot swap the stage out from under the
  // drawer the user is reading.
  if (state.activeBatchId && state.batchScope === "current") state.batchPinned = true;
  refreshView();
  window.setTimeout(() => root.querySelector<HTMLElement>(".drawer-close")?.focus({ preventScroll: true }), 0);
}

function closeDrawer(): void {
  if (!state.drawerOpen) return;
  const jobId = state.selectedJobId;
  state.drawerOpen = false;
  disarmAction(false);
  refreshView();
  root.querySelector<HTMLElement>(`[data-job-id="${CSS.escape(jobId)}"]`)?.focus({ preventScroll: true });
}

async function runRetry(job: Job): Promise<void> {
  const key = `${job.id}:retry`;
  if (state.busyActions.has(key) || !state.hostCapabilities?.message) return;
  state.busyActions.add(key);
  refreshView();
  try {
    const result = await app.sendMessage({
      role: "user",
      content: [
        {
          type: "text",
          text: `请重试任务「${jobTitle(job)}」，保持目标与约束不变，并说明上次失败的原因。`,
        },
      ],
    });
    if (result.isError) throw new Error("Host rejected the retry request.");
    setNotice("已请求重新执行该任务。", "success");
  } catch (error) {
    setNotice(`重试失败：${describeError(error)}`, "danger");
  } finally {
    state.busyActions.delete(key);
    refreshView();
  }
}

async function requestCrossReview(job: Job): Promise<void> {
  const key = `${job.id}:cross_review`;
  if (state.busyActions.has(key) || !state.hostCapabilities?.message) return;
  if (statusKind(job.status) !== "done" || job.role.toLowerCase() !== "implementer") return;
  state.busyActions.add(key);
  refreshView();
  try {
    const result = await app.sendMessage({
      role: "user",
      content: [
        {
          type: "text",
          text: `请由 AGY 调度一个与 ${vendorLabel(job.vendor)} 不同的执行器，对已完成任务「${jobTitle(job)}」（job_id: ${job.id}）进行独立交叉审查。请重点检查实现正确性、回归风险、验收证据与改动范围，并回传结构化 review 结论。`,
        },
      ],
    });
    if (result.isError) throw new Error("Host rejected the cross-review request.");
    setNotice("已请求 AGY 调度独立交叉审查。", "success");
  } catch (error) {
    setNotice(`交叉审查请求失败：${describeError(error)}`, "danger");
  } finally {
    state.busyActions.delete(key);
    refreshView();
  }
}

root.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (target.closest("[data-refresh-now]")) {
    void refreshTelemetryAndDashboard();
    return;
  }
  if (target.closest("[data-close-drawer]")) {
    closeDrawer();
    return;
  }
  if (target.closest("[data-back-overview]")) {
    state.sideDetailOpen = false;
    state.sideTab = "overview";
    refreshView();
    return;
  }
  if (target.closest("[data-toggle-topology]")) {
    state.topologyCollapsed = !state.topologyCollapsed;
    refreshView();
    return;
  }
  const inspectorTab = target.closest<HTMLButtonElement>("[data-inspector-tab]");
  if (inspectorTab?.dataset.inspectorTab) {
    const tab = inspectorTab.dataset.inspectorTab;
    if (tab === "overview" || tab === "files" || tab === "logs") {
      state.sideTab = tab;
      refreshView();
    }
    return;
  }
  const action = target.closest<HTMLButtonElement>("[data-action]");
  if (action?.dataset.action && action.dataset.jobId) {
    const job = state.dashboard?.jobs.find((candidate) => candidate.id === action.dataset.jobId);
    if (job) requestJobAction(action.dataset.action as ActionName, job);
    return;
  }
  const review = target.closest<HTMLButtonElement>("[data-request-review]");
  if (review?.dataset.requestReview) {
    const job = state.dashboard?.jobs.find((candidate) => candidate.id === review.dataset.requestReview);
    if (job) void requestCrossReview(job);
    return;
  }
  const retry = target.closest<HTMLButtonElement>("[data-retry-job]");
  if (retry?.dataset.retryJob) {
    const job = state.dashboard?.jobs.find((candidate) => candidate.id === retry.dataset.retryJob);
    if (job) void runRetry(job);
    return;
  }
  const selectJobTarget = target.closest<HTMLElement>("[data-select-job]");
  if (selectJobTarget?.dataset.selectJob) {
    openDrawer(selectJobTarget.dataset.selectJob);
    return;
  }
  const card = target.closest<HTMLElement>("[data-job-id]");
  if (card?.dataset.jobId && !target.closest("[data-drawer-layer]")) {
    openDrawer(card.dataset.jobId);
  }
});

root.addEventListener("change", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLSelectElement)) return;
  if (target.matches("[data-project-select]")) {
    const rootPath = target.value;
    const label = target.selectedOptions[0]?.text.split(" · ")[0] ?? rootPath;
    applyActiveProject({
      projectRoot: rootPath,
      projectName: rootPath === ALL_PROJECTS ? "全部项目" : label,
    });
    state.projectPinned = true;
    state.batchPinned = false;
    state.batchScope = "current";
    state.activeBatchId = "";
    state.sideDetailOpen = false;
    void refreshTelemetryAndDashboard();
    return;
  }
  if (target.matches("[data-batch-select]")) {
    if (target.value === ALL_BATCHES) {
      state.batchScope = "all";
      state.activeBatchId = "";
    } else {
      state.batchScope = "current";
      state.activeBatchId = target.value;
    }
    state.batchPinned = true;
    state.sideDetailOpen = false;
    void refreshTelemetryAndDashboard();
  }
});

root.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && state.surface === "side_panel" && state.sideDetailOpen) {
    event.preventDefault();
    state.sideDetailOpen = false;
    state.sideTab = "overview";
    refreshView();
    return;
  }
  if (event.key === "Escape" && state.drawerOpen) {
    event.preventDefault();
    closeDrawer();
    return;
  }
  if (event.key !== "Enter" && event.key !== " ") return;
  const target = event.target as HTMLElement;
  if (target.matches("button, input, select, textarea, summary, a")) return;
  const card = target.closest<HTMLElement>("[data-job-id]");
  if (card?.dataset.jobId) {
    event.preventDefault();
    openDrawer(card.dataset.jobId);
  }
});

function tick(): void {
  if (document.hidden) return;
  for (const node of graph().nodes) {
    const element = root.querySelector<HTMLElement>(`[data-live-elapsed="node:${CSS.escape(node.id)}"]`);
    if (element) element.textContent = formatElapsed(nodeElapsed(node));
  }
}

function looksLikeDashboard(value: unknown): boolean {
  const data = asRecord(value);
  // Only commit payloads that actually carry job/batch collections. The compact
  // `open_dashboard` summary shares `active_project` but has no `jobs` array; treating
  // it as dashboard state used to wipe task titles and leave a blank stage.
  const nested = asRecord(first(data.dashboard, data.state, data.data));
  const source = Object.keys(nested).length ? { ...data, ...nested } : data;
  return Array.isArray(source.jobs) || Array.isArray(source.batches) || Array.isArray(source.projects);
}

async function boot(): Promise<void> {
  const cachedCockpit = readCachedCockpit();
  if (cachedCockpit && !state.cockpitState) {
    state.cockpitState = cachedCockpit;
  }
  render();
  app.ontoolinput = () => {
    state.toolError = "";
  };
  app.ontoolresult = (params: McpUiToolResultNotification["params"]) => {
    if (params.isError) return;
    const payload = parseToolResult(params);
    if (looksLikeDashboard(payload)) commitDashboard(payload, true);
  };
  app.ontoolcancelled = () => {
    state.toolError = "";
  };
  app.onhostcontextchanged = (context) => applyHostTheme(context.theme);
  try {
    await app.connect();
  } catch (error) {
    state.toolError = `无法连接宿主：${error instanceof Error ? error.message : String(error)}`;
    render();
    return;
  }
  state.connected = true;
  state.hostCapabilities = app.getHostCapabilities();
  applyHostTheme();
  render();
  if (state.hostCapabilities?.serverTools) {
    await Promise.all([fetchDashboard(), fetchCockpitState()]);
    refreshView();
    schedulePolling();
    scheduleCockpitPolling();
  }
  window.setInterval(tick, 1000);
}

void boot();
