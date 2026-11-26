import {
  App,
  type McpUiHostCapabilities,
  type McpUiToolResultNotification,
} from "@modelcontextprotocol/ext-apps";
import { z } from "zod";
import { AGY_ROOT_ID, buildFlowGraph, mountFlowRouter } from "./flow";
import type { FlowEdge, FlowJobLike, FlowNode, FlowRouter } from "./flow";
import {
  mountOrbs,
  normalizeOrbState,
  normalizeProvider,
  normalizeStage,
  renderOrb,
  updateOrb,
  vendorFrom,
} from "./orbs";
import type { OrbStage, OrbState, OrbVendor } from "./orbs";

type Json = Record<string, unknown>;
type BatchScope = "current" | "all";
type DetailTab = "summary" | "logs" | "diff";
type ActionName = "cancel" | "merge_worktree" | "cleanup_worktree";
type DashboardToolName = "app_get_dashboard_state" | "open_dashboard";
type StatusKind = "running" | "done" | "issues" | "other";
type IdleState = "active" | "warn" | "stalled" | null;

interface StepInfo {
  index: number;
  kind: string;
  label: string;
  status: string;
  detail: string;
  timestamp: number | null;
}

interface ChangedFile {
  path: string;
  additions: number | null;
  deletions: number | null;
  status: string;
}

interface WorktreeInfo {
  branch: string;
  root: string;
  repoRoot: string;
  status: string;
}

interface Job extends FlowJobLike {
  taskTitle: string;
  batchId: string;
  projectRoot: string;
  projectName: string;
  executor: string;
  role: string;
  mode: string;
  stage: OrbStage;
  orbState: OrbState;
  vendor: OrbVendor;
  modelProvider: string;
  modelLabel: string;
  statusText: string;
  phase: string;
  activityLabel: string;
  stageProgress: number;
  lastActivityAt: number | null;
  idleSec: number;
  prompt: string;
  summary: string;
  effectiveCwd: string;
  originalCwd: string;
  assignmentReason: string;
  startedAt: number | null;
  finishedAt: number | null;
  currentStep: StepInfo | null;
  steps: StepInfo[];
  changedFiles: ChangedFile[];
  worktree: WorktreeInfo | null;
  worktreeStatus: string;
  timeoutSec: number | null;
  timeoutReason: string;
  idleState: IdleState;
  exitCode: number | null;
  sessionId: string;
  model: string;
  raw: Json;
}

interface BatchInfo {
  id: string;
  title: string;
  projectRoot: string;
  running: number;
  completed: number;
  failed: number;
  createdAt: number | null;
  updatedAt: number | null;
}

interface ProjectInfo {
  projectRoot: string;
  projectName: string;
  running: number;
  total: number;
  updatedAt: number | null;
}

interface ActiveProject {
  projectRoot: string | null;
  projectName: string | null;
}

interface DashboardState {
  jobs: Job[];
  batches: BatchInfo[];
  projects: ProjectInfo[];
  activeProject: ActiveProject;
  focusBatchId: string;
  batchScope: BatchScope;
}

interface DetailCache {
  status: "loading" | "ready" | "error";
  data: Json | null;
  error: string;
  fetchedAt: number;
}

interface NodeMetric {
  orbState: OrbState;
  activityLabel: string;
  stageProgress: number;
  idleSec: number;
  lastActivityAt: number | null;
}

interface ViewSnapshot {
  scrollX: number;
  scrollY: number;
  drawerScroll: number;
}

interface MountedNode {
  id: string;
  element: HTMLElement;
  orb: HTMLCanvasElement | null;
  titleEl: HTMLElement | null;
  statusEl: HTMLElement | null;
  metaEl: HTMLElement | null;
}

const POLL_MS = 2500;
const DETAIL_TTL_MS = 10_000;
const ALL_PROJECTS = "__all__";
const ALL_BATCHES = "__all__";
const DONE_STATUSES = new Set(["done", "completed", "success", "succeeded"]);
const RUNNING_STATUSES = new Set(["running", "active", "queued", "pending", "starting", "in_progress"]);
const ISSUE_STATUSES = new Set([
  "failed",
  "error",
  "canceled",
  "cancelled",
  "timed_out",
  "timeout",
  "blocked",
  "interrupted",
]);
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

const app = new App({ name: "Agent Flow", version: "0.2.0" }, {});
const rootElement = document.querySelector<HTMLDivElement>("#app");
if (!rootElement) throw new Error("Missing #app root");
const root: HTMLDivElement = rootElement;

const state = {
  dashboard: null as DashboardState | null,
  hostCapabilities: undefined as McpUiHostCapabilities | undefined,
  selectedProjectRoot: null as string | null,
  activeProject: { projectRoot: null, projectName: null } as ActiveProject,
  projects: [] as ProjectInfo[],
  batchScope: "current" as BatchScope,
  activeBatchId: "",
  /** True once the user (or host) explicitly chose a batch; polling then keeps it. */
  batchPinned: false,
  selectedJobId: "",
  autoRefresh: true,
  polling: false,
  pollTool: "open_dashboard" as DashboardToolName,
  pollTimer: undefined as number | undefined,
  connected: false,
  detailTab: "summary" as DetailTab,
  detailCache: new Map<string, DetailCache>(),
  busyActions: new Set<string>(),
  armedAction: null as string | null,
  armTimer: undefined as number | undefined,
  followUpOpen: false,
  followUpDraft: "",
  followUpSending: false,
  contextOpen: false,
  lastDashboardSignature: "",
  notice: "",
  noticeKind: "info" as "info" | "success" | "danger",
  toolError: "",
  drawerOpen: false,
  engineeringOpen: false,
};

let flowRouter: FlowRouter | null = null;
let previousView: ViewSnapshot | null = null;
let mountedNodes = new Map<string, MountedNode>();
let topologyKey = "";
let drawerJobId = "";
let headerHtml = "";
let bannerHtml = "";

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

function statusKind(status: string): StatusKind {
  const normalized = status.toLowerCase().replaceAll(" ", "_");
  if (RUNNING_STATUSES.has(normalized)) return "running";
  if (DONE_STATUSES.has(normalized)) return "done";
  if (ISSUE_STATUSES.has(normalized) || normalized.includes("fail") || normalized.includes("cancel")) {
    return "issues";
  }
  return "other";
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

function idleActivityLabel(idleState: IdleState, idleSec: number): string {
  if (idleState === "stalled") return `静默 ${Math.floor(Math.max(0, idleSec) / 60)}m，可能卡死`;
  if (idleState === "warn") return `静默 ${Math.floor(Math.max(0, idleSec) / 60)}m，仍在执行`;
  return "";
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
    summary: asString(first(job.summary, job.last_message, job.message, job.summary_preview)),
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

function normalizeDashboard(value: unknown): DashboardState {
  const data = asRecord(value);
  const nested = asRecord(first(data.dashboard, data.state, data.data));
  const joined = Object.keys(nested).length ? { ...data, ...nested } : data;
  const jobs = collectJobCandidates(joined)
    .map(normalizeJob)
    .filter((job): job is Job => job !== null);
  return {
    jobs,
    batches: normalizeBatches(first(joined.batches, joined.groups), jobs).sort(
      (left, right) => (right.updatedAt ?? right.createdAt ?? 0) - (left.updatedAt ?? left.createdAt ?? 0),
    ),
    projects: normalizeProjects(joined.projects, jobs),
    activeProject: normalizeActiveProject(joined.active_project),
    focusBatchId: asString(joined.focus_batch_id),
    batchScope: asString(joined.batch_scope) === "all" ? "all" : "current",
  };
}

function selectedProjectName(): string {
  if (state.selectedProjectRoot === ALL_PROJECTS) return "全部项目";
  if (state.selectedProjectRoot) {
    return (
      state.projects.find((project) => project.projectRoot === state.selectedProjectRoot)?.projectName ||
      basename(state.selectedProjectRoot) ||
      "当前项目"
    );
  }
  return state.activeProject.projectName || "local-executors";
}

function projectJobs(): Job[] {
  const jobs = state.dashboard?.jobs ?? [];
  if (!state.selectedProjectRoot || state.selectedProjectRoot === ALL_PROJECTS) return jobs;
  return jobs.filter((job) => job.projectRoot === state.selectedProjectRoot);
}

function scopedBatches(): BatchInfo[] {
  const jobs = projectJobs();
  const byId = new Map<string, Job[]>();
  for (const job of jobs) byId.set(job.batchId, [...(byId.get(job.batchId) ?? []), job]);
  const metadata = new Map((state.dashboard?.batches ?? []).map((batch) => [batch.id, batch]));
  // Server batch summaries are the source of truth for the selector: when the card is
  // scoped to one batch, this is the only place the other batches still appear.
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

function activeBatch(): BatchInfo | null {
  if (state.batchScope === "all") return null;
  return scopedBatches().find((batch) => batch.id === state.activeBatchId) ?? null;
}

function visibleJobs(): Job[] {
  const jobs = projectJobs();
  if (state.batchScope === "all" || !state.activeBatchId) return jobs;
  return jobs.filter((job) => job.batchId === state.activeBatchId);
}

function selectedJob(): Job | null {
  const jobs = state.dashboard?.jobs ?? [];
  const found = jobs.find((job) => job.id === state.selectedJobId);
  if (found) return found;
  // A focused batch may hide the previously selected job; fall back to the visible set.
  return visibleJobs().find((job) => job.id === state.selectedJobId) ?? null;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function roleLabel(job: Job): string {
  const role = job.role.toLowerCase();
  if (role === "explorer") return "探索";
  if (role === "reviewer") return "代码审校";
  if (role === "tester") return "验证";
  if (role === "implementer") return "架构实现";
  return "协作";
}

/**
 * Title shown on every worker pill / drawer. Never collapse multiple distinct jobs
 * into one generic label: a job without an explicit `task_title` falls back to a
 * concise slice of its own prompt, then to its role, and only then to "协作任务".
 */
function jobTitle(job: Job): string {
  const explicit = job.taskTitle.trim();
  if (explicit) return explicit;
  for (const rawLine of job.prompt.split("\n")) {
    const line = rawLine
      .trim()
      .replace(/^\[Role:[^\]]*\]\s*/i, "")
      .replace(/^[#>*\-\d.\s]+/, "")
      .replace(/`/g, "")
      .trim();
    if (!line) continue;
    return line.length > 46 ? `${line.slice(0, 44)}…` : line;
  }
  const role = job.role.toLowerCase();
  if (role === "explorer") return "代码探索";
  if (role === "reviewer") return "代码审校";
  if (role === "tester") return "验证任务";
  if (role === "implementer") return "实现任务";
  return "协作任务";
}

function vendorLabel(vendor: OrbVendor): string {
  if (vendor === "claude") return "Claude";
  if (vendor === "agy") return "AGY";
  return "Codex";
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

function orbStatusLabel(job: Job): string {
  if (job.statusText) return job.statusText;
  switch (job.orbState) {
    case "queued":
      return "Queued";
    case "thinking": {
      const activity = cleanStepLabel(job.activityLabel).toLowerCase();
      if (/search|explore|research|grep|find|scan/.test(activity)) return "Searching...";
      return "Reasoning...";
    }
    case "executing":
      return "Editing...";
    case "verifying":
      return "Verifying...";
    case "slow_warn":
      return `Slow · ${Math.floor(Math.max(0, job.idleSec) / 60)}m`;
    case "stalled":
      return `Stalled · ${Math.floor(Math.max(0, job.idleSec) / 60)}m`;
    case "failed":
      return /timeout|timed_out/.test(job.status) ? "Timed out" : "Failed";
    case "completed":
      return "Done";
    default:
      return "Queued";
  }
}

function friendlyActivity(job: Job): string {
  if (job.status === "timed_out" || job.status === "timeout") {
    return job.timeoutReason === "idle" ? "静默超时终止" : "运行超时终止";
  }
  const label = cleanStepLabel(job.activityLabel);
  if (!label || /^(running|completed|unknown|step|agent)$/i.test(label)) {
    return STAGE_LABELS[job.stage];
  }
  if (/完成|失败|受阻|待命|需要/.test(label)) return label;
  return label.endsWith("…") ? label : `${label}…`;
}

function jobElapsed(job: Job): number {
  if (job.status === "running") {
    const start = job.startedAt ?? job.createdAt;
    return start === null ? (job.elapsedSec ?? 0) : Math.max(0, Date.now() / 1000 - start);
  }
  return job.elapsedSec ?? 0;
}

function nodeElapsed(node: FlowNode<Job>): number {
  return node.attempts.reduce((total, attempt) => total + jobElapsed(attempt), 0);
}

function formatElapsed(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours) return `${hours}h ${minutes}m`;
  if (minutes) return `${minutes}m ${secs}s`;
  return `${secs}s`;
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

function batchName(nodes: readonly FlowNode<Job>[]): string {
  if (state.batchScope === "all") return "全部协作轮次";
  const batch = activeBatch();
  if (batch?.title) return batch.title;
  const nodeTitle = nodes.map((node) => jobTitle(node.latest)).find((title) => title !== "协作任务");
  return nodeTitle || state.activeProject.projectName || selectedProjectName() || "当前协作";
}

function topbarMarkup(): string {
  const running = visibleJobs().filter((job) => statusKind(job.status) === "running").length;
  const batches = scopedBatches();
  const selected = state.batchScope === "all" ? "__all__" : state.activeBatchId;
  return `
    <header class="overview-head">
      <div class="project-wrap">
        <button class="project-pill" id="context-trigger" type="button" aria-haspopup="dialog" aria-expanded="${state.contextOpen}">
          <span class="ctx-dot${running ? " is-live" : ""}" aria-hidden="true"></span>
          <span class="ctx-project">${escapeHtml(selectedProjectName())}</span>
          <span class="ctx-chevron" aria-hidden="true">▾</span>
        </button>
        ${state.contextOpen ? contextPopoverMarkup() : ""}
      </div>
      <div class="head-tools">
        <span class="run-indicator mono${running ? " is-live" : ""}" title="${running} 个任务正在运行">
          <i class="run-pulse" aria-hidden="true"></i><span class="run-count">${running}</span><span class="run-word">running</span>
        </span>
        ${
          batches.length > 1
            ? `<select class="batch-select mono" id="batch-select" aria-label="任务批次" title="${escapeHtml(batchName(graph().nodes))}">
                ${batches
                  .map(
                    (batch) =>
                      `<option value="${escapeHtml(batch.id)}"${batch.id === selected ? " selected" : ""}>${escapeHtml(batch.title || batch.id)}</option>`,
                  )
                  .join("")}
                <option value="__all__"${selected === "__all__" ? " selected" : ""}>全部轮次</option>
              </select>`
            : ""
        }
        <button class="refresh-btn" type="button" data-refresh-now aria-label="立即刷新" title="立即刷新">↻</button>
      </div>
    </header>`;
}

function contextPopoverMarkup(): string {
  const projects = [...state.projects].sort(
    (left, right) => Number(right.running > 0) - Number(left.running > 0) || left.projectName.localeCompare(right.projectName),
  );
  return `
    <div class="context-popover" id="context-popover" role="dialog" aria-label="选择项目">
      <div class="popover-label mono">Projects</div>
      <div class="popover-list">
        ${projects
          .map(
            (project) => `
              <button class="popover-row project-row${project.projectRoot === state.selectedProjectRoot ? " is-selected" : ""}" type="button" data-project-root="${escapeHtml(project.projectRoot)}">
                <span class="project-state${project.running ? " is-running" : ""}" aria-hidden="true"></span>
                <span class="popover-row-title">${escapeHtml(project.projectName)}</span>
                <span class="row-check" aria-hidden="true">${project.projectRoot === state.selectedProjectRoot ? "✓" : ""}</span>
              </button>`,
          )
          .join("")}
        <button class="popover-row all-projects-row${state.selectedProjectRoot === ALL_PROJECTS ? " is-selected" : ""}" type="button" data-project-root="${ALL_PROJECTS}">
          <span class="project-state all" aria-hidden="true"></span>
          <span class="popover-row-title">全部项目</span>
          <span class="row-check" aria-hidden="true">${state.selectedProjectRoot === ALL_PROJECTS ? "✓" : ""}</span>
        </button>
      </div>
    </div>`;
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
  const running = nodes.filter((node) => node.latest.status === "running").length;
  return `
    <div class="origin-node" data-flow-node="${AGY_ROOT_ID}" data-vendor="agy">
      <div class="origin-orb">${renderOrb({ state: originOrbState(nodes), vendor: "agy", size: 56, key: "__agy_root__" })}</div>
      <div class="origin-copy">
        <span class="origin-title mono">AGY · Gemini</span>
        <span class="origin-sub">${running ? `${running} running · ${escapeHtml(batchName(nodes))}` : escapeHtml(batchName(nodes))}</span>
      </div>
      <span class="flow-port port-exit" data-port-node="${AGY_ROOT_ID}" data-port-kind="exit" aria-hidden="true"></span>
    </div>`;
}

function workerCardMarkup(node: FlowNode<Job>): string {
  const job = node.latest;
  const kind = statusKind(job.status);
  const idleState = job.idleState ?? deriveIdleState(job.status, node.idleSec, null);
  const title = jobTitle(job);
  const stateClass = job.orbState.replaceAll("_", "-");
  const live = `node:${escapeHtml(node.id)}`;
  return `
    <article class="worker-pill orb-${stateClass} state-${kind}${idleState === "warn" ? " is-slow" : ""}${idleState === "stalled" ? " is-stalled" : ""}" data-flow-node="${escapeHtml(node.id)}" data-job-id="${escapeHtml(job.id)}" data-vendor="${job.vendor}" data-orb-state="${job.orbState}" tabindex="0" role="button" aria-label="查看 ${escapeHtml(title)}">
      <span class="flow-port port-entry" data-port-node="${escapeHtml(node.id)}" data-port-kind="entry" aria-hidden="true"></span>
      <span class="flow-port port-exit" data-port-node="${escapeHtml(node.id)}" data-port-kind="exit" aria-hidden="true"></span>
      <div class="pill-orb">${renderOrb({ state: job.orbState, vendor: job.vendor, provider: job.modelProvider, size: 44, key: job.id })}</div>
      <div class="pill-copy">
        <span class="pill-title" data-pill-title>${escapeHtml(title)}</span>
        <span class="pill-status mono" data-pill-status><i class="status-dot" aria-hidden="true"></i><span data-pill-status-text>${escapeHtml(orbStatusLabel(job))}</span></span>
        <span class="pill-meta mono" data-pill-meta>
          <span class="vendor-chip" data-pill-vendor>${escapeHtml(vendorLabel(job.vendor))} · ${escapeHtml(job.modelLabel)}</span>
          <span class="pill-time" data-live-elapsed="${live}">· ${escapeHtml(formatElapsed(nodeElapsed(node)))}</span>
        </span>
      </div>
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

function detailFileList(job: Job): ChangedFile[] {
  const cache = state.detailCache.get(job.id);
  if (cache?.status === "ready" && cache.data) {
    const files = parseChangedFilesFromDiff(cache.data);
    if (files.length) return files;
  }
  return job.changedFiles;
}

function changedFilesMarkup(job: Job): string {
  const files = detailFileList(job);
  if (!files.length) return `<p class="drawer-muted">尚无已变更文件。</p>`;
  const worktreeGone = (job.worktreeStatus === "cleaned" || job.worktreeStatus === "merged") && job.originalCwd;
  const base = worktreeGone ? job.originalCwd : job.effectiveCwd || job.worktree?.root || job.originalCwd;
  return `
    <div class="changed-file-list">
      ${files
        .slice(0, 24)
        .map((file) => {
          const absolute = file.path.startsWith("/") ? file.path : `${base}/${file.path}`.replace(/\/+/g, "/");
          const stat =
            file.additions !== null || file.deletions !== null
              ? `<span class="file-stat"><span class="plus">+${file.additions ?? 0}</span><span class="minus">−${file.deletions ?? 0}</span></span>`
              : "";
          return `<button class="changed-file" type="button" data-file-path="${escapeHtml(absolute)}" title="${escapeHtml(file.path)}"><span class="file-glyph" aria-hidden="true"></span><span class="file-name">${escapeHtml(file.path)}</span>${stat}</button>`;
        })
        .join("")}
    </div>`;
}

function timelineMarkup(job: Job): string {
  const steps = job.steps.slice(-6);
  if (!steps.length) return `<p class="drawer-muted">时间线将在 Agent 开始输出后出现。</p>`;
  return `
    <ol class="milestone-list">
      ${steps
        .map((step) => {
          const kind = statusKind(step.status);
          const time =
            step.timestamp === null
              ? ""
              : new Date(step.timestamp * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
          return `<li class="milestone ${kind}">
            <span class="milestone-node" aria-hidden="true"></span>
            <span class="milestone-copy">${escapeHtml(cleanStepLabel(step.label) || "推进任务")}</span>
            <time>${escapeHtml(time)}</time>
          </li>`;
        })
        .join("")}
    </ol>`;
}

function summaryText(job: Job): string {
  const cache = state.detailCache.get(job.id);
  if (cache?.status === "ready" && cache.data) {
    return asString(first(cache.data.last_message, cache.data.summary, cache.data.output), job.summary || "暂无摘要。");
  }
  if (cache?.status === "loading") return "正在载入执行摘要…";
  if (cache?.status === "error") return cache.error;
  return job.summary || "暂无摘要，展开工程详情可加载完整输出。";
}

function logsMarkup(data: Json | null): string {
  if (!data) return `<p class="drawer-muted">暂无日志。</p>`;
  const blocks = [
    ["STDOUT", asString(first(data.stdout_tail, data.stdout, data.logs))],
    ["STDERR", asString(first(data.stderr_tail, data.stderr, data.errors))],
  ].filter(([, text]) => Boolean(text));
  if (!blocks.length) return `<p class="drawer-muted">暂无日志输出。</p>`;
  return blocks
    .map(([label, text]) => `<section class="log-section"><h4>${label}</h4><pre class="detail-pre">${escapeHtml(text)}</pre></section>`)
    .join("");
}

function diffMarkup(data: Json | null): string {
  if (!data) return `<p class="drawer-muted">暂无 Diff。</p>`;
  const git = asRecord(data.git);
  const diff = asString(first(data.diff, data.patch, data.git_diff, git.diff));
  if (!diff) return `<p class="drawer-muted">这个任务没有可展示的代码差异。</p>`;
  const highlighted = escapeHtml(diff)
    .split("\n")
    .map((line) => {
      if (line.startsWith("+") && !line.startsWith("+++")) return `<span class="diff-add">${line}</span>`;
      if (line.startsWith("-") && !line.startsWith("---")) return `<span class="diff-del">${line}</span>`;
      if (line.startsWith("@@")) return `<span class="diff-hunk">${line}</span>`;
      return line;
    })
    .join("\n");
  return `<pre class="detail-pre diff-pre">${highlighted}</pre>`;
}

function detailBody(job: Job): string {
  const cache = state.detailCache.get(job.id);
  if (state.detailTab === "summary") return `<p class="detail-prose">${escapeHtml(summaryText(job))}</p>`;
  return state.detailTab === "logs" ? logsMarkup(cache?.data ?? null) : diffMarkup(cache?.data ?? null);
}

function detailPlaceholder(job: Job): string {
  const files = detailFileList(job).length;
  return `<div class="detail-lazy">
    <span class="lazy-orbit" aria-hidden="true"></span>
    <span>按需载入摘要、日志与 Diff${files ? ` · ${files} 个变更文件已就绪` : ""}</span>
    <button class="load-detail" type="button" id="load-detail">载入工程详情</button>
  </div>`;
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
    buttons.push(button("merge_worktree", "合并改动"));
  }
  if ((job.worktreeStatus === "isolated" || job.worktreeStatus === "merged") && kind !== "running") {
    buttons.push(button("cleanup_worktree", "清理工作区", true));
  }
  return buttons.join("") || `<span class="drawer-muted">当前无需人工干预。</span>`;
}

function detailTabsMarkup(job: Job, loaded: boolean): string {
  const tabs: Array<[DetailTab, string]> = [
    ["summary", "摘要"],
    ["logs", "日志"],
    ["diff", "Diff"],
  ];
  const cache = state.detailCache.get(job.id);
  return `
    <div class="detail-tabs" role="tablist" aria-label="工程详情">
      ${tabs
        .map(
          ([key, label]) =>
            `<button class="detail-tab${state.detailTab === key ? " active" : ""}" type="button" data-detail-tab="${key}" role="tab" aria-selected="${state.detailTab === key}">${label}</button>`,
        )
        .join("")}
      ${loaded ? `<button class="reload-detail" type="button" id="reload-detail" title="重新载入" aria-label="重新载入详情">↻</button>` : ""}
    </div>
    ${
      !loaded
        ? detailPlaceholder(job)
        : cache?.status === "loading"
          ? `<div class="detail-loading"><span class="loading-orb"></span>正在载入 ${state.detailTab}…</div>`
          : cache?.status === "error" && state.detailTab !== "summary"
            ? `<p class="detail-error">${escapeHtml(cache.error)}</p>`
            : `<div class="detail-body" role="tabpanel">${detailBody(job)}</div>`
    }`;
}

function followUpMarkup(job: Job): string {
  if (!state.hostCapabilities?.message) return "";
  if (!state.followUpOpen) {
    return `<button class="follow-up-trigger" type="button" id="follow-up-open">继续与 ${escapeHtml(vendorLabel(job.vendor))} 对话 <span>↗</span></button>`;
  }
  return `
    <div class="follow-up-composer">
      <input id="follow-up-input" type="text" value="${escapeHtml(state.followUpDraft)}" placeholder="补充要求或追问这次执行…" aria-label="继续对话" autocomplete="off" />
      <button class="send-follow-up" type="button" id="follow-up-send" ${state.followUpSending ? "disabled" : ""}>${state.followUpSending ? "发送中" : "发送"}</button>
      <button class="cancel-follow-up" type="button" id="follow-up-cancel" aria-label="关闭输入">×</button>
    </div>`;
}

function timeoutNote(job: Job): string {
  const reason = job.timeoutReason;
  if (!reason) return "";
  return reason === "idle" ? "Idle timeout · 静默超时" : "Runtime timeout · 运行超时";
}

function retryMarkup(job: Job): string {
  if (statusKind(job.status) === "running") return "";
  if (!state.hostCapabilities?.message) return "";
  const busy = state.busyActions.has(`${job.id}:retry`);
  return `<button class="drawer-action" type="button" data-retry-job="${escapeHtml(job.id)}" ${busy ? "disabled" : ""}>${busy ? "重试中…" : "重试任务"}</button>`;
}

function drawerMarkup(): string {
  const job = selectedJob();
  if (!state.drawerOpen || !job) return "";
  const title = jobTitle(job);
  const idleState = job.idleState ?? deriveIdleState(job.status, job.idleSec, null);
  const stateClass = job.orbState.replaceAll("_", "-");
  const files = detailFileList(job).length;
  const idleText = job.status === "running" ? `${formatElapsed(job.idleSec)} idle` : "—";
  const note = timeoutNote(job);
  return `
    <div class="drawer-layer" data-drawer-layer>
      <button class="drawer-backdrop" type="button" data-close-drawer aria-label="关闭详情"></button>
      <aside class="detail-drawer" id="detail-drawer" role="dialog" aria-modal="false" aria-labelledby="drawer-title">
        <div class="drawer-grabber" aria-hidden="true"></div>
        <header class="drawer-head">
          <div class="drawer-orb">${renderOrb({ state: job.orbState, vendor: job.vendor, provider: job.modelProvider, size: 48, key: `drawer:${job.id}` })}</div>
          <div class="drawer-heading">
            <div class="drawer-eyebrow mono" data-drawer-eyebrow>${escapeHtml(vendorLabel(job.vendor))} · ${escapeHtml(job.modelLabel)} · ${escapeHtml(roleLabel(job))}</div>
            <h2 id="drawer-title" data-drawer-title>${escapeHtml(title)}</h2>
            <span class="drawer-badge mono orb-${stateClass}" data-drawer-badge>${escapeHtml(orbStatusLabel(job))}</span>
            <span class="drawer-activity${idleState === "warn" ? " is-slow" : ""}${idleState === "stalled" ? " is-stalled" : ""}" data-drawer-activity>${escapeHtml(idleActivityLabel(idleState, job.idleSec) || friendlyActivity(job))}</span>
          </div>
          <button class="drawer-close" type="button" data-close-drawer aria-label="关闭详情">×</button>
        </header>
        <div class="drawer-scroll" id="drawer-scroll">
          <div class="drawer-meta-grid mono">
            <div class="meta-cell"><span class="meta-label">State</span><span class="meta-value" data-meta="state">${escapeHtml(orbStatusLabel(job))}</span></div>
            <div class="meta-cell"><span class="meta-label">Elapsed</span><span class="meta-value" data-meta="elapsed">${escapeHtml(formatElapsed(jobElapsed(job)))}</span></div>
            <div class="meta-cell"><span class="meta-label">Idle</span><span class="meta-value" data-meta="idle">${escapeHtml(idleText)}</span></div>
            <div class="meta-cell"><span class="meta-label">Files</span><span class="meta-value" data-meta="files">${files}</span></div>
          </div>
          <div class="drawer-note" data-drawer-note${note ? "" : " hidden"}>${escapeHtml(note)}</div>
          <section class="drawer-section">
            <div class="section-heading"><span class="section-label">摘要</span><span class="section-count mono">preview</span></div>
            <p class="detail-prose drawer-summary-preview" data-drawer-summary>${escapeHtml(summaryText(job))}</p>
          </section>
          <section class="drawer-section intent-section">
            <span class="section-label">调度意图</span>
            <p data-drawer-intent>${escapeHtml(job.assignmentReason || "由 AGY 根据当前任务上下文分配。")}</p>
          </section>
          <section class="drawer-section">
            <div class="section-heading"><span class="section-label">里程碑</span><span class="section-count mono" data-milestone-count>${job.steps.length}</span></div>
            <div data-milestones>${timelineMarkup(job)}</div>
          </section>
          <section class="drawer-section">
            <div class="section-heading"><span class="section-label">变更文件</span><span class="section-count mono" data-file-count>${files}</span></div>
            <div data-files>${changedFilesMarkup(job)}</div>
          </section>
          <div class="intervention-row" data-actions>${actionMarkup(job)}${retryMarkup(job)}</div>
          <details class="engineering-details"${state.engineeringOpen ? " open" : ""}>
            <summary><span>工程详情与干预</span><span class="summary-chevron" aria-hidden="true">＋</span></summary>
            <div class="engineering-body" data-engineering>
              ${detailTabsMarkup(job, state.detailCache.has(job.id))}
              ${followUpMarkup(job)}
            </div>
          </details>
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

function ensureShell(): { shell: HTMLElement; stage: HTMLElement } {
  let shell = root.querySelector<HTMLElement>(".app-shell");
  if (!shell) {
    root.innerHTML = `<div class="app-shell"><header class="overview-head"></header><div class="canvas-banner-slot"></div><main class="aux-stage" id="canvas-stage"><svg class="flow-lines" aria-hidden="true" preserveAspectRatio="none"></svg></main></div><div id="drawer-mount"></div>`;
    shell = root.querySelector<HTMLElement>(".app-shell");
  }
  const stage = root.querySelector<HTMLElement>("#canvas-stage");
  if (!shell || !stage) throw new Error("Agent Flow shell could not be mounted");
  if (!flowRouter) flowRouter = mountFlowRouter(stage, []);
  return { shell, stage };
}

function patchHeader(shell: HTMLElement): void {
  const header = shell.querySelector<HTMLElement>(".overview-head");
  if (!header) return;
  const markup = topbarMarkup();
  const holder = document.createElement("div");
  holder.innerHTML = markup.trim();
  const next = holder.firstElementChild;
  if (!next) return;
  const nextHtml = next.innerHTML;
  if (headerHtml !== nextHtml) {
    // Header is cheap and stateless: patch via HTML, but keep the shell and stage alive.
    // A header re-render detaches focused controls inside it, so restore focus after.
    const activeId = document.activeElement instanceof HTMLElement ? document.activeElement.id : "";
    const drawerWasFocused =
      document.activeElement instanceof HTMLElement &&
      Boolean(document.activeElement.closest("[data-drawer-layer]"));
    headerHtml = nextHtml;
    header.innerHTML = nextHtml;
    if (activeId && !drawerWasFocused) {
      root.querySelector<HTMLElement>(`#${CSS.escape(activeId)}`)?.focus({ preventScroll: true });
    }
  }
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
  setText(mounted.titleEl, title);
  setText(mounted.statusEl, orbStatusLabel(job));
  const metaText = `${vendorLabel(job.vendor)} · ${job.modelLabel}`;
  if (mounted.metaEl && mounted.metaEl.textContent !== metaText) mounted.metaEl.textContent = metaText;
  const timeEl = element.querySelector<HTMLElement>("[data-live-elapsed]");
  if (timeEl) setText(timeEl, `· ${formatElapsed(nodeElapsed(node))}`);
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
      titleEl: origin.querySelector<HTMLElement>(".origin-sub"),
      statusEl: null,
      metaEl: null,
    });
  }
  for (const node of nodes) {
    const card = stage.querySelector<HTMLElement>(`[data-flow-node="${CSS.escape(node.id)}"]`);
    if (!(card instanceof HTMLElement)) continue;
    mountedNodes.set(node.id, {
      id: node.id,
      element: card,
      orb: card.querySelector<HTMLCanvasElement>("canvas[data-orb]"),
      titleEl: card.querySelector<HTMLElement>("[data-pill-title]"),
      statusEl: card.querySelector<HTMLElement>("[data-pill-status-text]"),
      metaEl: card.querySelector<HTMLElement>("[data-pill-vendor]"),
    });
  }
  mountOrbs(stage);
}

function patchOrigin(nodes: readonly FlowNode<Job>[]): void {
  const origin = mountedNodes.get(AGY_ROOT_ID);
  if (!origin) return;
  const running = nodes.filter((node) => node.latest.status === "running").length;
  const label = batchName(nodes);
  setText(origin.titleEl, running ? `${running} running · ${label}` : label);
  if (origin.orb) {
    updateOrb(origin.orb, { orbState: originOrbState(nodes), vendor: "agy" });
  }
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
  // Keep the drawer outside the card so it never inflates the inline card's height.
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
    const idleState = job.idleState ?? deriveIdleState(job.status, job.idleSec, null);
    const stateClass = job.orbState.replaceAll("_", "-");
    const files = detailFileList(job).length;
    setText(drawer.querySelector("[data-drawer-eyebrow]"), `${vendorLabel(job.vendor)} · ${job.modelLabel} · ${roleLabel(job)}`);
    setText(drawer.querySelector("[data-drawer-title]"), jobTitle(job));
    const badge = drawer.querySelector<HTMLElement>("[data-drawer-badge]");
    setClass(badge, `drawer-badge mono orb-${stateClass}`);
    setText(badge, orbStatusLabel(job));
    setText(
      drawer.querySelector("[data-drawer-activity]"),
      idleActivityLabel(idleState, job.idleSec) || friendlyActivity(job),
    );
    setText(drawer.querySelector('[data-meta="state"]'), orbStatusLabel(job));
    setText(drawer.querySelector('[data-meta="elapsed"]'), formatElapsed(jobElapsed(job)));
    setText(
      drawer.querySelector('[data-meta="idle"]'),
      job.status === "running" ? `${formatElapsed(job.idleSec)} idle` : "—",
    );
    setText(drawer.querySelector('[data-meta="files"]'), String(files));
    setText(drawer.querySelector("[data-file-count]"), String(files));
    const note = timeoutNote(job);
    const noteEl = drawer.querySelector<HTMLElement>("[data-drawer-note]");
    if (noteEl) {
      noteEl.hidden = !note;
      setText(noteEl, note);
    }
    setText(drawer.querySelector("[data-drawer-summary]"), summaryText(job));
    setText(
      drawer.querySelector("[data-drawer-intent]"),
      job.assignmentReason || "由 AGY 根据当前任务上下文分配。",
    );
    setText(drawer.querySelector("[data-milestone-count]"), String(job.steps.length));
    const milestones = drawer.querySelector("[data-milestones]");
    const milestoneHtml = timelineMarkup(job);
    if (milestones && milestones.innerHTML !== milestoneHtml) milestones.innerHTML = milestoneHtml;
    const filesEl = drawer.querySelector("[data-files]");
    const filesHtml = changedFilesMarkup(job);
    if (filesEl && filesEl.innerHTML !== filesHtml) filesEl.innerHTML = filesHtml;
    const actionsEl = drawer.querySelector("[data-actions]");
    const actionsHtml = `${actionMarkup(job)}${retryMarkup(job)}`;
    if (actionsEl && actionsEl.innerHTML !== actionsHtml) actionsEl.innerHTML = actionsHtml;
    // The engineering pane can hold a focused input; never re-render while it is being used.
    const engineering = drawer.querySelector<HTMLElement>("[data-engineering]");
    const typing =
      document.activeElement instanceof HTMLInputElement &&
      Boolean(drawer.contains(document.activeElement)) &&
      (state.followUpOpen || state.detailCache.get(job.id)?.status === "loading");
    const engineeringHtml = `${detailTabsMarkup(job, state.detailCache.has(job.id))}${followUpMarkup(job)}`;
    if (engineering && !typing && engineering.dataset.rendered !== engineeringHtml) {
      engineering.dataset.rendered = engineeringHtml;
      engineering.innerHTML = engineeringHtml;
    }
    const details = drawer.querySelector<HTMLDetailsElement>("details.engineering-details");
    if (details && details.open !== state.engineeringOpen) details.open = state.engineeringOpen;
    const orb = drawer.querySelector<HTMLCanvasElement>("canvas[data-orb]");
    if (orb) updateOrb(orb, { orbState: job.orbState, vendor: job.vendor, modelProvider: job.modelProvider });
    return;
  }
  root.querySelectorAll("[data-drawer-layer]").forEach((element) => element.remove());
  mountPoint.insertAdjacentHTML("beforeend", drawerMarkup());
  drawerJobId = job.id;
  const engineering = root.querySelector<HTMLElement>("[data-engineering]");
  if (engineering) {
    engineering.dataset.rendered = `${detailTabsMarkup(job, state.detailCache.has(job.id))}${followUpMarkup(job)}`;
  }
  mountOrbs(root.querySelector<HTMLElement>("[data-drawer-layer]") ?? root);
}

/** Full remount: only for shell-level structure changes (first render, project switch). */
function render(): void {
  saveView();
  const focus = captureFocus();
  flowRouter?.dispose();
  flowRouter = null;
  mountedNodes = new Map();
  topologyKey = "";
  drawerJobId = "";
  headerHtml = "";
  bannerHtml = "";
  root.innerHTML = "";
  ensureShell();
  const shell = root.querySelector<HTMLElement>(".app-shell");
  const stage = root.querySelector<HTMLElement>("#canvas-stage");
  if (!shell || !stage) return;
  patchHeader(shell);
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
  const focus = captureFocus();
  const { shell, stage } = ensureShell();
  patchHeader(shell);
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
      focus_batch_id: joined.focus_batch_id,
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

function commitDashboard(value: unknown, fromHost = false): void {
  const signature = dashboardSignature(value);
  const dashboard = normalizeDashboard(value);
  const changed = state.dashboard === null || signature !== state.lastDashboardSignature;
  state.dashboard = dashboard;
  state.lastDashboardSignature = signature;
  state.activeProject = dashboard.activeProject.projectRoot ? dashboard.activeProject : state.activeProject;
  mergeProjects([...dashboard.projects, ...deriveProjects(dashboard.jobs)]);

  if (fromHost && dashboard.focusBatchId) {
    state.batchScope = "current";
    state.activeBatchId = dashboard.focusBatchId;
    state.batchPinned = true;
    if (dashboard.activeProject.projectRoot) state.selectedProjectRoot = dashboard.activeProject.projectRoot;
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
    state.selectedJobId = "";
    state.drawerOpen = false;
  }
  if (changed) refreshView();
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

function isHostPolicyBlocked(message: string): boolean {
  const lower = message.toLowerCase();
  return lower.includes("disabled") || lower.includes("permission_denied");
}

function describeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return toolResultMessage(error);
}

async function requestDashboard(tool: DashboardToolName): Promise<{ ok: boolean; payload: unknown; message: string }> {
  try {
    const args: Json = { limit: 80 };
    if (state.selectedProjectRoot !== null) args.project_root = state.selectedProjectRoot;
    if (state.batchScope === "all") args.batch_id = ALL_BATCHES;
    else if (state.batchPinned && state.activeBatchId) args.batch_id = state.activeBatchId;
    const result = await app.callServerTool({ name: tool, arguments: args });
    if (result.isError) return { ok: false, payload: null, message: toolResultMessage(result) };
    return { ok: true, payload: parseToolResult(result), message: "" };
  } catch (error) {
    return { ok: false, payload: null, message: describeError(error) };
  }
}

async function fetchDashboard(options: { manual?: boolean } = {}): Promise<void> {
  if (!state.connected || state.polling || !state.hostCapabilities?.serverTools) return;
  state.polling = true;
  try {
    const primary = await requestDashboard(state.pollTool);
    if (primary.ok) {
      state.toolError = "";
      commitDashboard(primary.payload);
      return;
    }
    const fallbackTool: DashboardToolName =
      state.pollTool === "open_dashboard" ? "app_get_dashboard_state" : "open_dashboard";
    const fallback = await requestDashboard(fallbackTool);
    if (fallback.ok) {
      state.pollTool = fallbackTool;
      state.toolError = "";
      commitDashboard(fallback.payload);
      return;
    }
    if (options.manual) setNotice("暂时无法连接到调度器，正在保留当前画布。", "danger");
  } finally {
    state.polling = false;
  }
}

function schedulePolling(): void {
  if (state.pollTimer) window.clearInterval(state.pollTimer);
  const shouldPoll =
    state.autoRefresh && visibleJobs().some((job) => statusKind(job.status) === "running");
  state.pollTimer = shouldPoll ? window.setInterval(() => void pollTick(), POLL_MS) : undefined;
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

async function loadDetails(job: Job, force = false): Promise<void> {
  const existing = state.detailCache.get(job.id);
  if (
    !force &&
    (existing?.status === "loading" ||
      (existing?.status === "ready" && Date.now() - existing.fetchedAt < DETAIL_TTL_MS))
  ) {
    return;
  }
  state.detailCache.set(job.id, {
    status: "loading",
    data: existing?.data ?? null,
    error: "",
    fetchedAt: existing?.fetchedAt ?? 0,
  });
  refreshView();
  try {
    const result = await app.callServerTool({
      name: "app_job_action",
      arguments: { action: "get_details", job_id: job.id, include_diff: true },
    });
    if (result.isError) throw new Error(toolResultMessage(result));
    const payload = asRecord(parseToolResult(result));
    const data = asRecord(first(payload.details, payload.data, payload));
    state.detailCache.set(job.id, { status: "ready", data, error: "", fetchedAt: Date.now() });
  } catch (error) {
    const message = describeError(error);
    state.detailCache.set(job.id, {
      status: "error",
      data: existing?.data ?? null,
      error: isHostPolicyBlocked(message) ? "此视图暂不允许加载工程详情。" : `详情载入失败：${message}`,
      fetchedAt: Date.now(),
    });
  }
  if (state.drawerOpen && state.selectedJobId === job.id) refreshView();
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
          ? { action: "cancel", job_id: job.id }
          : { action, job_id: job.id, include_diff: false },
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

async function openFile(path: string): Promise<void> {
  try {
    await app.request(
      { method: "com.google.antigravity/toggle-aux-pane", params: { tabType: "fileView", uri: `file://${path}` } },
      z.object({ isError: z.boolean().optional() }).passthrough(),
    );
    setNotice(`已打开 ${path.split("/").pop() ?? "文件"}`, "success");
  } catch (error) {
    setNotice(`无法在当前视图打开文件：${path}${error instanceof Error ? `（${error.message}）` : ""}`, "danger");
  }
}

function openDrawer(jobId: string): void {
  state.selectedJobId = jobId;
  state.drawerOpen = true;
  // Pin the visible batch so live polling cannot swap the stage out from under the
  // drawer the user is reading.
  if (state.activeBatchId && state.batchScope === "current") state.batchPinned = true;
  state.contextOpen = false;
  state.followUpOpen = false;
  state.followUpDraft = "";
  state.detailTab = "summary";
  state.engineeringOpen = false;
  refreshView();
  window.setTimeout(() => root.querySelector<HTMLElement>(".drawer-close")?.focus({ preventScroll: true }), 0);
}

function closeDrawer(): void {
  if (!state.drawerOpen) return;
  const jobId = state.selectedJobId;
  state.drawerOpen = false;
  state.followUpOpen = false;
  state.followUpDraft = "";
  state.engineeringOpen = false;
  disarmAction(false);
  refreshView();
  root.querySelector<HTMLElement>(`[data-job-id="${CSS.escape(jobId)}"]`)?.focus({ preventScroll: true });
}

function selectProject(projectRoot: string): void {
  state.selectedProjectRoot = projectRoot === ALL_PROJECTS ? ALL_PROJECTS : projectRoot;
  state.batchScope = "current";
  state.activeBatchId = "";
  state.batchPinned = false;
  state.contextOpen = false;
  state.selectedJobId = "";
  state.drawerOpen = false;
  render();
  void fetchDashboard().then(() => schedulePolling());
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

async function sendFollowUp(): Promise<void> {
  const job = selectedJob();
  const text = state.followUpDraft.trim();
  if (!job || !state.hostCapabilities?.message || !text || state.followUpSending) return;
  state.followUpSending = true;
  refreshView();
  try {
    const result = await app.sendMessage({ role: "user", content: [{ type: "text", text }] });
    if (result.isError) throw new Error("Host rejected the follow-up.");
    state.followUpOpen = false;
    state.followUpDraft = "";
    setNotice("已发送到会话。", "success");
  } catch (error) {
    setNotice(`发送失败：${describeError(error)}`, "danger");
  } finally {
    state.followUpSending = false;
    refreshView();
  }
}

root.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (target.closest("#context-trigger")) {
    state.contextOpen = !state.contextOpen;
    refreshView();
    return;
  }
  if (target.closest("[data-refresh-now]")) {
    refreshView();
    void fetchDashboard({ manual: true }).then(() => schedulePolling());
    return;
  }
  const projectButton = target.closest<HTMLButtonElement>("[data-project-root]");
  if (projectButton?.dataset.projectRoot) {
    selectProject(projectButton.dataset.projectRoot);
    return;
  }
  if (target.closest("[data-close-drawer]")) {
    closeDrawer();
    return;
  }
  const action = target.closest<HTMLButtonElement>("[data-action]");
  if (action?.dataset.action && action.dataset.jobId) {
    const job = state.dashboard?.jobs.find((candidate) => candidate.id === action.dataset.jobId);
    if (job) requestJobAction(action.dataset.action as ActionName, job);
    return;
  }
  const retry = target.closest<HTMLButtonElement>("[data-retry-job]");
  if (retry?.dataset.retryJob) {
    const job = state.dashboard?.jobs.find((candidate) => candidate.id === retry.dataset.retryJob);
    if (job) void runRetry(job);
    return;
  }
  const file = target.closest<HTMLButtonElement>("[data-file-path]");
  if (file?.dataset.filePath) {
    void openFile(file.dataset.filePath);
    return;
  }
  const tab = target.closest<HTMLButtonElement>("[data-detail-tab]");
  if (tab?.dataset.detailTab) {
    state.detailTab = tab.dataset.detailTab as DetailTab;
    refreshView();
    const job = selectedJob();
    if (job) void loadDetails(job);
    return;
  }
  if (target.closest("#reload-detail") || target.closest("#load-detail")) {
    const job = selectedJob();
    if (job) void loadDetails(job, true);
    return;
  }
  if (target.closest("#follow-up-open")) {
    state.followUpOpen = true;
    refreshView();
    root.querySelector<HTMLInputElement>("#follow-up-input")?.focus({ preventScroll: true });
    return;
  }
  if (target.closest("#follow-up-cancel")) {
    state.followUpOpen = false;
    state.followUpDraft = "";
    refreshView();
    return;
  }
  if (target.closest("#follow-up-send")) {
    void sendFollowUp();
    return;
  }
  const card = target.closest<HTMLElement>("[data-job-id]");
  if (card?.dataset.jobId && !target.closest("[data-drawer-layer]")) {
    openDrawer(card.dataset.jobId);
    return;
  }
  if (state.contextOpen && !target.closest("#context-popover")) {
    state.contextOpen = false;
    refreshView();
  }
});

root.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (state.drawerOpen) {
      event.preventDefault();
      if (state.followUpOpen) {
        state.followUpOpen = false;
        state.followUpDraft = "";
        refreshView();
      } else {
        closeDrawer();
      }
      return;
    }
    if (state.contextOpen) {
      event.preventDefault();
      state.contextOpen = false;
      refreshView();
      return;
    }
  }
  const input = event.target;
  if (input instanceof HTMLInputElement && input.id === "follow-up-input" && event.key === "Enter") {
    event.preventDefault();
    void sendFollowUp();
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

root.addEventListener("toggle", (event) => {
  const target = event.target;
  if (target instanceof HTMLDetailsElement && target.classList.contains("engineering-details")) {
    if (target.open === state.engineeringOpen) return;
    state.engineeringOpen = target.open;
    if (target.open) {
      const job = selectedJob();
      if (job) void loadDetails(job);
    }
  }
}, true);

root.addEventListener("input", (event) => {
  const target = event.target;
  if (target instanceof HTMLInputElement && target.id === "follow-up-input") {
    state.followUpDraft = target.value;
  }
});

root.addEventListener("change", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLSelectElement) || target.id !== "batch-select") return;
  if (target.value === "__all__") {
    state.batchScope = "all";
    state.activeBatchId = "";
    state.batchPinned = false;
  } else {
    state.batchScope = "current";
    state.activeBatchId = target.value;
    state.batchPinned = true;
  }
  state.contextOpen = false;
  state.drawerOpen = false;
  state.selectedJobId = "";
  refreshView();
  void fetchDashboard().then(() => schedulePolling());
});

function tick(): void {
  if (document.hidden) return;
  for (const node of graph().nodes) {
    const element = root.querySelector<HTMLElement>(`[data-live-elapsed="node:${CSS.escape(node.id)}"]`);
    if (element) element.textContent = `· ${formatElapsed(nodeElapsed(node))}`;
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
  try {
    await app.connect();
  } catch (error) {
    state.toolError = `无法连接宿主：${error instanceof Error ? error.message : String(error)}`;
    render();
    return;
  }
  state.connected = true;
  state.hostCapabilities = app.getHostCapabilities();
  render();
  if (state.hostCapabilities?.serverTools) {
    await fetchDashboard();
    schedulePolling();
  }
  window.setInterval(tick, 1000);
}

void boot();
