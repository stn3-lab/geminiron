import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
  type McpUiHostCapabilities,
  type McpUiHostContext,
  type McpUiToolResultNotification,
} from "@modelcontextprotocol/ext-apps";
import { z } from "zod";
import { AGY_ROOT_ID, buildFlowGraph, mountFlowRouter } from "./flow";
import type { FlowEdge, FlowJobLike, FlowNode, FlowRouter } from "./flow";
import { normalizeEngine, normalizeStage, renderOrb } from "./orbs";
import type { OrbStage } from "./orbs";

type Json = Record<string, unknown>;
type CanvasTone = "host" | "dark";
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
}

interface DetailCache {
  status: "loading" | "ready" | "error";
  data: Json | null;
  error: string;
  fetchedAt: number;
}

interface NodeMetric {
  stage: OrbStage;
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

interface FocusSnapshot {
  selector: string;
  value: string;
  start: number | null;
  end: number | null;
}

const POLL_MS = 1500;
const DETAIL_TTL_MS = 10_000;
const ALL_PROJECTS = "__all__";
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
  hostTheme: "light" as "light" | "dark",
  tone: "dark" as CanvasTone,
  selectedProjectRoot: null as string | null,
  activeProject: { projectRoot: null, projectName: null } as ActiveProject,
  projects: [] as ProjectInfo[],
  batchScope: "current" as BatchScope,
  activeBatchId: "",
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
  moreOpen: false,
  lastDashboardSignature: "",
  notice: "",
  noticeKind: "info" as "info" | "success" | "danger",
  toolError: "",
  drawerOpen: false,
  engineeringOpen: false,
};

let flowRouter: FlowRouter | null = null;
let previousView: ViewSnapshot | null = null;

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
    executor: asString(first(job.executor, job.agent), "codex").toLowerCase(),
    role: asString(first(job.role, job.agent_role), "implementer"),
    mode: asString(first(job.mode, job.execution_mode)),
    status,
    stage,
    phase: inferPhase(job),
    activityLabel: defaultActivity(job, stage),
    stageProgress: Math.min(4, Math.max(1, asNumber(first(job.stage_progress, job.stageProgress)) ?? 1)),
    lastActivityAt: timestamp(first(job.last_activity_at, job.updated_at, job.finished_at, createdAt)),
    idleSec,
    idleState: deriveIdleState(status, idleSec, first(job.idle_state, job.idleState)),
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
        title: asString(first(batch.title, batch.name), id),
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

function deriveBatches(jobs: readonly Job[]): BatchInfo[] {
  const grouped = new Map<string, Job[]>();
  for (const job of jobs) grouped.set(job.batchId, [...(grouped.get(job.batchId) ?? []), job]);
  return [...grouped.entries()].map(([id, batchJobs]) => ({
    id,
    title: batchJobs.find((job) => job.taskTitle)?.taskTitle ?? id,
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
  return [...byId.entries()]
    .map(([id, batchJobs]) => {
      const server = metadata.get(id);
      return {
        id,
        title: server?.title || batchJobs.find((job) => job.taskTitle)?.taskTitle || id,
        projectRoot: batchJobs[0]?.projectRoot ?? server?.projectRoot ?? "",
        running: batchJobs.filter((job) => statusKind(job.status) === "running").length,
        completed: batchJobs.filter((job) => statusKind(job.status) === "done").length,
        failed: batchJobs.filter((job) => statusKind(job.status) === "issues").length,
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
  return (state.dashboard?.jobs ?? []).find((job) => job.id === state.selectedJobId) ?? null;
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

function engineLabel(job: Job): string {
  const engine = normalizeEngine(job.executor);
  if (engine === "claude") return "Claude";
  if (engine === "agy") return "AGY";
  return "Codex";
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
        stage: job.stage,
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
  const jobTitle = nodes.find((node) => node.latest.taskTitle)?.latest.taskTitle;
  return jobTitle || state.activeProject.projectName || selectedProjectName() || "当前协作";
}

function topbarMarkup(): string {
  const live = state.autoRefresh && state.connected;
  return `
    <header class="topbar">
      <div class="topbar-left">
        <button class="context-trigger" id="context-trigger" type="button" aria-haspopup="dialog" aria-expanded="${state.contextOpen}">
          <span class="ctx-dot" aria-hidden="true"></span>
          <span class="ctx-project">${escapeHtml(selectedProjectName())}</span>
          <span class="ctx-chevron" aria-hidden="true">▾</span>
        </button>
        ${state.contextOpen ? contextPopoverMarkup() : ""}
      </div>
      <div class="topbar-right">
        <button class="live-status${live ? " is-live" : ""}" id="live-status" type="button" aria-pressed="${state.autoRefresh}" aria-label="${state.autoRefresh ? "实时刷新已开启" : "实时刷新已暂停"}" title="${state.autoRefresh ? "实时刷新已开启" : "实时刷新已暂停"}" data-live-toggle>
          <span aria-hidden="true"></span>
        </button>
        <div class="more-wrap">
          <button class="more-button" id="more-toggle" type="button" aria-haspopup="menu" aria-expanded="${state.moreOpen}" aria-label="更多选项" title="更多选项">···</button>
          ${state.moreOpen ? moreMenuMarkup() : ""}
        </div>
      </div>
    </header>`;
}

function contextPopoverMarkup(): string {
  const batches = scopedBatches().slice(0, 8);
  const projects = [...state.projects].sort(
    (left, right) => Number(right.running > 0) - Number(left.running > 0) || left.projectName.localeCompare(right.projectName),
  );
  return `
    <div class="context-popover" id="context-popover" role="dialog" aria-label="项目与协作轮次">
      <section class="popover-section">
        <div class="popover-label">项目</div>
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
      </section>
      <section class="popover-section">
        <div class="popover-label">本项目的协作轮次</div>
        <div class="popover-list">
          <button class="popover-row${state.batchScope === "current" ? " is-selected" : ""}" type="button" data-batch-current>
            <span class="round-state" aria-hidden="true"></span>
            <span class="popover-row-title">当前轮次</span>
            <span class="popover-row-note">${escapeHtml(activeBatch()?.title ?? "自动跟随")}</span>
          </button>
          ${batches
            .map(
              (batch) => `
                <button class="popover-row batch-row${state.batchScope === "current" && batch.id === state.activeBatchId ? " is-selected" : ""}" type="button" data-batch-id="${escapeHtml(batch.id)}">
                  <span class="batch-state${batch.running ? " is-running" : ""}" aria-hidden="true"></span>
                  <span class="popover-row-title">${escapeHtml(batch.title || batch.id)}</span>
                  <span class="row-check" aria-hidden="true">${state.batchScope === "current" && batch.id === state.activeBatchId ? "✓" : ""}</span>
                </button>`,
            )
            .join("")}
          <button class="popover-row${state.batchScope === "all" ? " is-selected" : ""}" type="button" data-batch-all>
            <span class="round-state hollow" aria-hidden="true"></span>
            <span class="popover-row-title">全部轮次</span>
            <span class="row-check" aria-hidden="true">${state.batchScope === "all" ? "✓" : ""}</span>
          </button>
        </div>
      </section>
    </div>`;
}

function moreMenuMarkup(): string {
  return `
    <div class="more-menu" id="more-menu" role="menu" aria-label="画布设置">
      <button class="menu-row" type="button" role="menuitem" data-tone-toggle>
        <span>${state.tone === "dark" ? "深色画布" : "跟随主题"}</span>
        <span class="menu-state">${state.tone === "dark" ? "●" : "○"}</span>
      </button>
      <button class="menu-row" type="button" role="menuitem" data-refresh-toggle>
        <span>${state.autoRefresh ? "实时刷新" : "暂停刷新"}</span>
        <span class="menu-state">${state.autoRefresh ? "●" : "○"}</span>
      </button>
      <button class="menu-row" type="button" role="menuitem" data-refresh-now>
        <span>立即刷新</span>
        <span class="menu-hint">↻</span>
      </button>
    </div>`;
}

function originMarkup(nodes: readonly FlowNode<Job>[]): string {
  const running = nodes.filter((node) => node.latest.status === "running").length;
  const stage: OrbStage = running > 0 ? "working" : nodes.some((node) => node.stage === "verifying") ? "verifying" : "idle";
  return `
    <div class="origin" data-flow-node="${AGY_ROOT_ID}">
      <span class="flow-anchor origin-exit" data-port-node="${AGY_ROOT_ID}" data-port-kind="exit" aria-hidden="true"></span>
      <div class="origin-orb">${renderOrb(stage, "agy", { size: 40 })}</div>
      <div class="origin-copy">
        <span class="origin-title">${escapeHtml(batchName(nodes))}</span>
        ${running ? `<span class="origin-whisper">${running} 位正在执行</span>` : ""}
      </div>
    </div>`;
}

function workerCardMarkup(node: FlowNode<Job>): string {
  const job = node.latest;
  const kind = statusKind(job.status);
  const engine = normalizeEngine(job.executor);
  const title = job.taskTitle || "协作任务";
  const idleState = job.idleState ?? deriveIdleState(job.status, node.idleSec, null);
  const slow = idleState === "warn" || idleState === "stalled";
  const stalled = idleState === "stalled";
  const activity = idleActivityLabel(idleState, node.idleSec) || friendlyActivity(job);
  if (kind === "done") {
    return `
      <article class="worker-pill done-pill" data-flow-node="${escapeHtml(node.id)}" data-job-id="${escapeHtml(job.id)}" tabindex="0" role="button" aria-label="查看 ${escapeHtml(title)}">
        <span class="flow-anchor anchor-entry" data-port-node="${escapeHtml(node.id)}" data-port-kind="entry" aria-hidden="true"></span>
        <span class="flow-anchor anchor-exit" data-port-node="${escapeHtml(node.id)}" data-port-kind="exit" aria-hidden="true"></span>
        ${renderOrb("done", engine, { size: 18 })}
        <span class="pill-title">${escapeHtml(title)}</span>
        <span class="pill-check" aria-hidden="true">✓</span>
      </article>`;
  }
  if (kind === "other") {
    return `
      <article class="worker-pill idle-pill" data-flow-node="${escapeHtml(node.id)}" data-job-id="${escapeHtml(job.id)}" tabindex="0" role="button" aria-label="查看 ${escapeHtml(title)}">
        <span class="flow-anchor anchor-entry" data-port-node="${escapeHtml(node.id)}" data-port-kind="entry" aria-hidden="true"></span>
        <span class="flow-anchor anchor-exit" data-port-node="${escapeHtml(node.id)}" data-port-kind="exit" aria-hidden="true"></span>
        ${renderOrb(node.stage, engine, { size: 18 })}
        <span class="pill-title">${escapeHtml(title)}</span>
        <span class="pill-note">待命</span>
      </article>`;
  }
  return `
    <article class="worker-card state-${kind}${slow ? " is-slow" : ""}${stalled ? " is-stalled" : ""}" data-flow-node="${escapeHtml(node.id)}" data-job-id="${escapeHtml(job.id)}" tabindex="0" role="button" aria-label="查看 ${escapeHtml(title)}">
      <span class="flow-anchor anchor-entry" data-port-node="${escapeHtml(node.id)}" data-port-kind="entry" aria-hidden="true"></span>
      <span class="flow-anchor anchor-exit" data-port-node="${escapeHtml(node.id)}" data-port-kind="exit" aria-hidden="true"></span>
      <div class="worker-orb">${renderOrb(node.stage, engine, { size: 34, slow })}</div>
      <div class="worker-copy">
        <div class="worker-heading">
          <h3>${escapeHtml(title)}</h3>
          <span class="engine-tag">${escapeHtml(engineLabel(job))}</span>
        </div>
        <span class="activity-capsule">
          <span class="capsule-dot" aria-hidden="true"></span>
          <span class="capsule-label">${escapeHtml(activity)}</span>
          <span class="capsule-time" data-live-elapsed="${job.status === "running" ? `node:${escapeHtml(node.id)}` : ""}">· ${escapeHtml(formatElapsed(nodeElapsed(node)))}</span>
        </span>
      </div>
    </article>`;
}

function nodeColumns(nodes: readonly FlowNode<Job>[]): string {
  const byDepth = new Map<number, FlowNode<Job>[]>();
  for (const node of nodes) byDepth.set(node.depth, [...(byDepth.get(node.depth) ?? []), node]);
  return [...byDepth.entries()]
    .sort(([left], [right]) => left - right)
    .map(
      ([depth, column]) => `
        <section class="flow-column" data-depth="${depth}" aria-label="协作节点">
          ${column.map(workerCardMarkup).join("")}
        </section>`,
    )
    .join("");
}

function workspaceMarkup(): string {
  const { nodes } = graph();
  return `
    <main class="canvas-stage" id="canvas-stage">
      <svg class="flow-lines" aria-hidden="true" preserveAspectRatio="none"></svg>
      ${
        nodes.length
          ? `<div class="flow-layout">
              ${originMarkup(nodes)}
              <section class="worker-map" aria-label="Agent 协作节点">${nodeColumns(nodes)}</section>
            </div>`
          : `<div class="canvas-empty">
              <div class="empty-orb">${renderOrb("idle", "agy", { size: 56 })}</div>
              <p>随时说说你的想法</p>
            </div>`
      }
    </main>`;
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
    return `<button class="follow-up-trigger" type="button" id="follow-up-open">继续与 ${escapeHtml(engineLabel(job))} 对话 <span>↗</span></button>`;
  }
  return `
    <div class="follow-up-composer">
      <input id="follow-up-input" type="text" value="${escapeHtml(state.followUpDraft)}" placeholder="补充要求或追问这次执行…" aria-label="继续对话" autocomplete="off" />
      <button class="send-follow-up" type="button" id="follow-up-send" ${state.followUpSending ? "disabled" : ""}>${state.followUpSending ? "发送中" : "发送"}</button>
      <button class="cancel-follow-up" type="button" id="follow-up-cancel" aria-label="关闭输入">×</button>
    </div>`;
}

function drawerMarkup(): string {
  const job = selectedJob();
  if (!state.drawerOpen || !job) return "";
  const engine = normalizeEngine(job.executor);
  const title = job.taskTitle || "协作任务";
  const idleState = job.idleState ?? deriveIdleState(job.status, job.idleSec, null);
  const slow = idleState === "warn" || idleState === "stalled";
  const stalled = idleState === "stalled";
  return `
    <div class="drawer-layer" data-drawer-layer>
      <button class="drawer-backdrop" type="button" data-close-drawer aria-label="关闭详情"></button>
      <aside class="detail-drawer" id="detail-drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
        <div class="drawer-grabber" aria-hidden="true"></div>
        <header class="drawer-head">
          <div class="drawer-orb">${renderOrb(job.stage, engine, { size: 44, slow })}</div>
          <div class="drawer-heading">
            <div class="drawer-eyebrow">${escapeHtml(engineLabel(job))} · ${escapeHtml(roleLabel(job))} · ${escapeHtml(formatElapsed(jobElapsed(job)))}</div>
            <h2 id="drawer-title">${escapeHtml(title)}</h2>
            <span class="drawer-activity${slow ? " is-slow" : ""}${stalled ? " is-stalled" : ""}"><span class="capsule-dot" aria-hidden="true"></span>${escapeHtml(idleActivityLabel(idleState, job.idleSec) || friendlyActivity(job))}</span>
          </div>
          <button class="drawer-close" type="button" data-close-drawer aria-label="关闭详情">×</button>
        </header>
        <div class="drawer-scroll" id="drawer-scroll">
          <section class="drawer-section intent-section">
            <span class="section-label">调度意图</span>
            <p>${escapeHtml(job.assignmentReason || "由 AGY 根据当前任务上下文分配。")}</p>
          </section>
          <section class="drawer-section">
            <div class="section-heading"><span class="section-label">里程碑</span><span class="section-count">${job.steps.length}</span></div>
            ${timelineMarkup(job)}
          </section>
          <section class="drawer-section">
            <div class="section-heading"><span class="section-label">变更文件</span><span class="section-count">${detailFileList(job).length}</span></div>
            ${changedFilesMarkup(job)}
          </section>
          <details class="engineering-details"${state.engineeringOpen ? " open" : ""}>
            <summary><span>工程详情与干预</span><span class="summary-chevron" aria-hidden="true">＋</span></summary>
            <div class="engineering-body">
              ${detailTabsMarkup(job, state.detailCache.has(job.id))}
              <div class="intervention-row">${actionMarkup(job)}</div>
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

function render(): void {
  saveView();
  const focus = captureFocus();
  flowRouter?.dispose();
  flowRouter = null;
  root.innerHTML = `
    <div class="app-shell">
      ${topbarMarkup()}
      ${bannerMarkup()}
      ${workspaceMarkup()}
    </div>
    ${drawerMarkup()}`;
  document.documentElement.dataset.agentFlowTone = state.tone === "dark" ? "dark" : state.hostTheme;
  restoreView();
  restoreFocus(focus);
  const stage = root.querySelector<HTMLElement>("#canvas-stage");
  if (stage) flowRouter = mountFlowRouter(stage, graph().edges);
}

function applyHostContext(context: McpUiHostContext | undefined): void {
  if (!context) return;
  if (context.theme) {
    state.hostTheme = context.theme === "dark" ? "dark" : "light";
    applyDocumentTheme(context.theme);
  }
  if (context.styles?.variables) applyHostStyleVariables(context.styles.variables);
}

function setNotice(text: string, kind: "info" | "success" | "danger" = "info"): void {
  state.notice = text;
  state.noticeKind = kind;
  state.toolError = "";
  render();
  window.setTimeout(() => {
    if (state.notice === text) {
      state.notice = "";
      render();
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
    if (dashboard.activeProject.projectRoot) state.selectedProjectRoot = dashboard.activeProject.projectRoot;
  }

  const batches = scopedBatches();
  if (state.batchScope === "all") {
    state.activeBatchId = "";
  } else if (!batches.some((batch) => batch.id === state.activeBatchId)) {
    state.activeBatchId = batches.find((batch) => batch.running > 0)?.id ?? batches[0]?.id ?? "";
  }
  if (!dashboard.jobs.some((job) => job.id === state.selectedJobId)) {
    state.selectedJobId = "";
    state.drawerOpen = false;
  }
  if (changed) render();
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
  state.pollTimer = state.autoRefresh ? window.setInterval(() => void fetchDashboard(), POLL_MS) : undefined;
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
  render();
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
  if (state.drawerOpen && state.selectedJobId === job.id) render();
}

function disarmAction(refresh = true): void {
  if (state.armTimer !== undefined) window.clearTimeout(state.armTimer);
  state.armTimer = undefined;
  if (!state.armedAction) return;
  state.armedAction = null;
  if (refresh) render();
}

function requestJobAction(action: ActionName, job: Job): void {
  const key = `${job.id}:${action}`;
  if (state.busyActions.has(key)) return;
  if (state.armedAction !== key) {
    if (state.armTimer !== undefined) window.clearTimeout(state.armTimer);
    state.armedAction = key;
    render();
    state.armTimer = window.setTimeout(() => {
      if (state.armedAction === key) {
        state.armedAction = null;
        state.armTimer = undefined;
        render();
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
  render();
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
    render();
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
  state.contextOpen = false;
  state.moreOpen = false;
  state.followUpOpen = false;
  state.followUpDraft = "";
  state.detailTab = "summary";
  state.engineeringOpen = false;
  render();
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
  render();
  root.querySelector<HTMLElement>(`[data-job-id="${CSS.escape(jobId)}"]`)?.focus({ preventScroll: true });
}

function selectProject(projectRoot: string): void {
  state.selectedProjectRoot = projectRoot === ALL_PROJECTS ? ALL_PROJECTS : projectRoot;
  state.batchScope = "current";
  state.activeBatchId = "";
  state.contextOpen = false;
  state.selectedJobId = "";
  state.drawerOpen = false;
  render();
  void fetchDashboard();
}

function selectCurrentBatch(): void {
  const batches = scopedBatches();
  state.batchScope = "current";
  state.activeBatchId = batches.find((batch) => batch.running > 0)?.id ?? batches[0]?.id ?? "";
  state.contextOpen = false;
  state.drawerOpen = false;
  state.selectedJobId = "";
  render();
}

async function sendFollowUp(): Promise<void> {
  const job = selectedJob();
  const text = state.followUpDraft.trim();
  if (!job || !state.hostCapabilities?.message || !text || state.followUpSending) return;
  state.followUpSending = true;
  render();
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
    render();
  }
}

root.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (target.closest("#context-trigger")) {
    state.contextOpen = !state.contextOpen;
    state.moreOpen = false;
    render();
    return;
  }
  if (target.closest("#more-toggle")) {
    state.moreOpen = !state.moreOpen;
    state.contextOpen = false;
    render();
    return;
  }
  if (target.closest("[data-tone-toggle]")) {
    state.tone = state.tone === "dark" ? "host" : "dark";
    state.moreOpen = false;
    render();
    return;
  }
  if (target.closest("[data-refresh-toggle]") || target.closest("[data-live-toggle]")) {
    state.autoRefresh = !state.autoRefresh;
    state.moreOpen = false;
    schedulePolling();
    if (state.autoRefresh) void fetchDashboard();
    render();
    return;
  }
  if (target.closest("[data-refresh-now]")) {
    state.moreOpen = false;
    render();
    void fetchDashboard({ manual: true });
    return;
  }
  const projectButton = target.closest<HTMLButtonElement>("[data-project-root]");
  if (projectButton?.dataset.projectRoot) {
    selectProject(projectButton.dataset.projectRoot);
    return;
  }
  const batchButton = target.closest<HTMLButtonElement>("[data-batch-id]");
  if (batchButton?.dataset.batchId) {
    state.batchScope = "current";
    state.activeBatchId = batchButton.dataset.batchId;
    state.contextOpen = false;
    state.drawerOpen = false;
    state.selectedJobId = "";
    render();
    return;
  }
  if (target.closest("[data-batch-current]")) {
    selectCurrentBatch();
    return;
  }
  if (target.closest("[data-batch-all]")) {
    state.batchScope = "all";
    state.activeBatchId = "";
    state.contextOpen = false;
    state.drawerOpen = false;
    state.selectedJobId = "";
    render();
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
  const file = target.closest<HTMLButtonElement>("[data-file-path]");
  if (file?.dataset.filePath) {
    void openFile(file.dataset.filePath);
    return;
  }
  const tab = target.closest<HTMLButtonElement>("[data-detail-tab]");
  if (tab?.dataset.detailTab) {
    state.detailTab = tab.dataset.detailTab as DetailTab;
    render();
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
    render();
    root.querySelector<HTMLInputElement>("#follow-up-input")?.focus({ preventScroll: true });
    return;
  }
  if (target.closest("#follow-up-cancel")) {
    state.followUpOpen = false;
    state.followUpDraft = "";
    render();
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
    render();
    return;
  }
  if (state.moreOpen && !target.closest("#more-menu")) {
    state.moreOpen = false;
    render();
  }
});

root.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (state.drawerOpen) {
      event.preventDefault();
      if (state.followUpOpen) {
        state.followUpOpen = false;
        state.followUpDraft = "";
        render();
      } else {
        closeDrawer();
      }
      return;
    }
    if (state.contextOpen || state.moreOpen) {
      event.preventDefault();
      state.contextOpen = false;
      state.moreOpen = false;
      render();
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

function tick(): void {
  if (document.hidden) return;
  for (const node of graph().nodes) {
    const element = root.querySelector<HTMLElement>(`[data-live-elapsed="node:${CSS.escape(node.id)}"]`);
    if (element) element.textContent = `· ${formatElapsed(nodeElapsed(node))}`;
  }
}

function looksLikeDashboard(value: unknown): boolean {
  const data = asRecord(value);
  return (
    Array.isArray(data.jobs) ||
    Array.isArray(data.batches) ||
    Array.isArray(data.projects) ||
    data.active_project !== undefined ||
    data.summary !== undefined
  );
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
  app.onhostcontextchanged = (context) => {
    applyHostContext(context);
    if (context.theme) render();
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
  applyHostContext(app.getHostContext());
  render();
  if (state.hostCapabilities?.serverTools) {
    await fetchDashboard();
    schedulePolling();
  }
  window.setInterval(tick, 1000);
}

void boot();
