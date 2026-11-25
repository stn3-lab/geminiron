import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
  type McpUiHostCapabilities,
  type McpUiHostContext,
  type McpUiToolResultNotification,
} from "@modelcontextprotocol/ext-apps";
import { z } from "zod";

type Json = Record<string, unknown>;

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

interface Job {
  id: string;
  taskTitle: string;
  batchId: string;
  parentJobId: string;
  dependsOn: string[];
  executor: string;
  role: string;
  mode: string;
  status: string;
  phase: string;
  prompt: string;
  summary: string;
  effectiveCwd: string;
  originalCwd: string;
  assignmentReason: string;
  createdAt: number | null;
  startedAt: number | null;
  finishedAt: number | null;
  elapsedSec: number | null;
  currentStep: StepInfo | null;
  steps: StepInfo[];
  changedFiles: ChangedFile[];
  worktree: WorktreeInfo | null;
  worktreeStatus: string;
  timeoutSec: number | null;
  exitCode: number | null;
  sessionId: string;
  model: string;
  raw: Json;
}

interface DashboardState {
  jobs: Job[];
  batches: string[];
  counts: {
    running: number;
    claude: number;
    codex: number;
    worktrees: number;
  };
  fetchedAt: number;
}

interface DetailCache {
  status: "loading" | "ready" | "error";
  data: Json | null;
  error: string;
  fetchedAt: number;
}

type StatusFilter = "all" | "running" | "done" | "issues";
type DetailTab = "summary" | "logs" | "diff";
type ActionName = "cancel" | "merge_worktree" | "cleanup_worktree";
type DashboardToolName = "app_get_dashboard_state" | "open_dashboard";

const PHASES = ["explore", "plan", "execute", "review", "verify"] as const;
const POLL_MS = 1500;
const DONE_STATUSES = new Set(["done", "completed", "success", "succeeded"]);
const RUNNING_STATUSES = new Set(["running", "active", "queued", "pending", "starting", "in_progress"]);
const ISSUE_STATUSES = new Set(["failed", "error", "canceled", "cancelled", "timed_out", "timeout", "blocked"]);
const VOLATILE_PAYLOAD_KEYS = new Set(["fetchedAt", "fetched_at", "generatedAt", "generated_at"]);

const app = new App({ name: "Local Executors Dashboard", version: "0.1.0" }, {});

const rootElement = document.querySelector<HTMLDivElement>("#app");
if (!rootElement) throw new Error("Missing #app root");
const root: HTMLDivElement = rootElement;

const state = {
  dashboard: null as DashboardState | null,
  hostCapabilities: undefined as McpUiHostCapabilities | undefined,
  statusFilter: "all" as StatusFilter,
  batchFilter: "",
  selectedJobId: "",
  autoRefresh: true,
  polling: false,
  pollTool: "open_dashboard" as DashboardToolName,
  pollNoticeKey: "",
  pollStatus: "",
  pollTimer: undefined as number | undefined,
  detailTab: "summary" as DetailTab,
  detailCache: new Map<string, DetailCache>(),
  busyActions: new Set<string>(),
  actionToolBlocked: false,
  armedAction: null as string | null,
  armTimer: undefined as number | undefined,
  followUpOpen: false,
  followUpDraft: "",
  followUpSending: false,
  lastDashboardSignature: "",
  notice: "",
  noticeKind: "info" as "info" | "success" | "danger",
  lastUpdated: 0,
  connected: false,
  toolError: "",
};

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
  if (typeof value === "string") {
    try {
      return JSON.parse(value);
    } catch {
      return null;
    }
  }
  return value;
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

function statusClass(status: string): "running" | "done" | "issues" | "other" {
  const normalized = status.toLowerCase().replaceAll(" ", "_");
  if (RUNNING_STATUSES.has(normalized)) return "running";
  if (DONE_STATUSES.has(normalized)) return "done";
  if (ISSUE_STATUSES.has(normalized) || normalized.includes("fail") || normalized.includes("cancel")) return "issues";
  return "other";
}

function statusLabel(status: string): string {
  const clean = status.replaceAll("_", " ").trim();
  return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : "Unknown";
}

function inferPhase(job: Json): string {
  const explicit = asString(first(job.phase, job.lane, job.workflow_phase, job.stage)).toLowerCase();
  if (PHASES.includes(explicit as (typeof PHASES)[number])) return explicit;
  const text = [
    job.job_id,
    job.role,
    job.prompt,
    job.summary,
    job.assignment_reason,
    asRecord(job.current_step).label,
    asRecord(job.current_step).kind,
  ]
    .map((value) => asString(value).toLowerCase())
    .join(" ");
  const role = asString(job.role).toLowerCase();
  if (/verify|verification|acceptance|check/.test(text) || role === "tester") return "verify";
  if (/review|critique|audit/.test(text) || role === "reviewer") return "review";
  if (/plan|design|architect|breakdown/.test(text)) return "plan";
  if (/explore|research|investigate|discover/.test(text) || role === "explorer") return "explore";
  if (/implement|execute|build|fix|edit/.test(text) || role === "implementer") return "execute";
  return "execute";
}

function normalizeStep(value: unknown, fallbackIndex: number): StepInfo | null {
  if (typeof value === "string") {
    const label = value.trim();
    if (!label) return null;
    return { index: fallbackIndex, kind: "step", label, status: "active", detail: "", timestamp: null };
  }
  const step = asRecord(value);
  if (Object.keys(step).length === 0) return null;
  return {
    index: asNumber(first(step.index, step.step_index, step.id)) ?? fallbackIndex,
    kind: asString(first(step.kind, step.type), "step"),
    label: asString(first(step.label, step.title, step.name, step.message, step.kind), `Step ${fallbackIndex + 1}`),
    status: asString(first(step.status, step.state), "pending"),
    detail: asString(first(step.detail, step.description, step.output, step.text)),
    timestamp: timestamp(first(step.timestamp, step.created_at, step.time, step.started_at)),
  };
}

function parseChangedFiles(value: unknown): ChangedFile[] {
  return asArray(value)
    .map((entry) => {
      if (typeof entry === "string") {
        const raw = entry.trim();
        if (!raw) return null;
        const prefixed = raw.match(/^([ MARCUD?!]{2})\s+(.+)$/);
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
  const files = parseChangedFiles(first(info.changed_files, info.files, info.diff_files));
  if (files.length) return files;
  const git = asRecord(info.git);
  return parseChangedFiles(first(git.changed_files, git.files));
}

function normalizeWorktree(value: unknown): WorktreeInfo | null {
  if (!value || typeof value !== "object") return null;
  const worktree = asRecord(value);
  if (Object.keys(worktree).length === 0) return null;
  return {
    branch: asString(first(worktree.branch, worktree.worktree_branch)),
    root: asString(first(worktree.worktree_root, worktree.root, worktree.path)),
    repoRoot: asString(first(worktree.repo_root, worktree.repository)),
    status: asString(first(worktree.status, worktree.worktree_status), "active"),
  };
}

function normalizeJob(value: unknown): Job | null {
  const job = asRecord(value);
  const id = asString(first(job.job_id, job.id, job.task_id, job.subtask_id));
  if (!id) return null;
  const currentStep = normalizeStep(first(job.current_step, job.active_step), 0);
  const steps = asArray(first(job.steps, job.timeline))
    .map((step, index) => normalizeStep(step, index))
    .filter((step): step is StepInfo => step !== null);
  if (currentStep && !steps.some((step) => step.label === currentStep.label && step.index === currentStep.index)) {
    steps.push(currentStep);
  }
  const nestedWorktree = normalizeWorktree(first(job.worktree, job.worktree_info));
  const usesWorktree = Boolean(job.use_worktree);
  const worktree =
    nestedWorktree ??
    (usesWorktree
      ? {
          branch: asString(job.worktree_branch),
          root: asString(first(job.worktree_root, job.effective_cwd, job.cwd)),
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
  return {
    id,
    taskTitle: asString(first(job.task_title, job.title)),
    batchId: asString(first(job.batch_id, job.batch, job.group_id), "Ad-hoc"),
    parentJobId: asString(first(job.parent_job_id, job.parent_id)),
    dependsOn,
    executor: asString(first(job.executor, job.agent), "unknown").toLowerCase(),
    role: asString(first(job.role, job.agent_role), "implementer"),
    mode: asString(first(job.mode, job.execution_mode)),
    status: asString(first(job.status, job.state), "unknown").toLowerCase(),
    phase: inferPhase(job),
    prompt: asString(first(job.prompt, job.task, job.description)),
    summary: asString(first(job.summary, job.last_message, job.message)),
    effectiveCwd: asString(first(job.effective_cwd, job.cwd, job.working_directory)),
    originalCwd: asString(job.original_cwd),
    assignmentReason: asString(first(job.assignment_reason, job.reason, job.routing_reason)),
    createdAt: timestamp(first(job.created_at, job.created)),
    startedAt: timestamp(first(job.started_at, job.started)),
    finishedAt: timestamp(first(job.finished_at, job.finished, job.ended_at)),
    elapsedSec: asNumber(first(job.elapsed_sec, job.elapsed, job.duration_sec)),
    currentStep,
    steps,
    changedFiles: parseChangedFilesFromDiff(job),
    worktree,
    worktreeStatus: asString(first(job.worktree_status, worktree?.status), "none"),
    timeoutSec: asNumber(first(job.timeout_sec, job.timeout)),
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
  if (batches.length) {
    return batches.flatMap((batch) => {
      const record = asRecord(batch);
      const batchId = asString(first(record.batch_id, record.id, record.name));
      return asArray(first(record.jobs, record.tasks, record.subtasks, record.items)).map((job) => {
        const candidate = asRecord(job);
        return { ...candidate, batch_id: first(candidate.batch_id, candidate.batch, batchId) };
      });
    });
  }
  return first(data.job_id, data.id, data.task_id, data.subtask_id) ? [data] : [];
}

function normalizeDashboard(value: unknown): DashboardState {
  const data = asRecord(value);
  const nested = asRecord(first(data.dashboard, data.state, data.data));
  const joined = Object.keys(nested).length ? { ...data, ...nested } : data;
  const jobs = collectJobCandidates(joined)
    .map(normalizeJob)
    .filter((job): job is Job => job !== null);
  const counts = asRecord(first(joined.counts, joined.kpis, joined.stats));
  return {
    jobs,
    batches: [...new Set(jobs.map((job) => job.batchId))].sort((a, b) => a.localeCompare(b)),
    counts: {
      running: asNumber(counts.running) ?? jobs.filter((job) => statusClass(job.status) === "running").length,
      claude: asNumber(counts.claude) ?? jobs.filter((job) => job.executor === "claude").length,
      codex: asNumber(counts.codex) ?? jobs.filter((job) => job.executor === "codex").length,
      worktrees:
        asNumber(first(counts.worktrees, counts.active_worktrees)) ??
        jobs.filter((job) => job.worktree !== null || job.worktreeStatus !== "none").length,
    },
    fetchedAt: Date.now(),
  };
}

function matchesFilter(job: Job): boolean {
  if (state.batchFilter && job.batchId !== state.batchFilter) return false;
  const kind = statusClass(job.status);
  if (state.statusFilter === "running") return kind === "running";
  if (state.statusFilter === "done") return kind === "done";
  if (state.statusFilter === "issues") return kind === "issues";
  return true;
}

function filteredJobs(): Job[] {
  return (state.dashboard?.jobs ?? [])
    .filter(matchesFilter)
    .sort((a, b) => {
      const runningDiff = Number(statusClass(b.status) === "running") - Number(statusClass(a.status) === "running");
      return runningDiff || (b.createdAt ?? 0) - (a.createdAt ?? 0);
    });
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

function shortJobId(id: string): string {
  return id.length > 24 ? `${id.slice(0, 21)}…` : id;
}

function relativeTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
    : `${minutes}:${String(secs).padStart(2, "0")}`;
}

function jobElapsed(job: Job): number {
  if (job.elapsedSec !== null) return job.elapsedSec;
  const start = job.startedAt ?? job.createdAt;
  if (start === null) return 0;
  return Math.max(0, (job.finishedAt ?? Date.now() / 1000) - start);
}

function formatClock(value: number | null): string {
  return value === null ? "—" : new Date(value * 1000).toLocaleTimeString();
}

function statusChip(status: string): string {
  const kind = statusClass(status);
  return `<span class="status-chip ${kind}"><span class="status-dot ${kind}"></span>${escapeHtml(statusLabel(status))}</span>`;
}

function badgeClass(value: string, kind: string): string {
  if (kind === "executor" && (value === "claude" || value === "codex")) return `badge exec-${value}`;
  return `badge ${kind}`;
}

function stepBadge(step: StepInfo | null): string {
  if (!step) return "";
  const label = step.label.length > 38 ? `${step.label.slice(0, 36)}…` : step.label;
  return `<span class="badge step" title="${escapeHtml(step.label)}">${escapeHtml(label)}</span>`;
}

function kpiMarkup(): string {
  const counts = state.dashboard?.counts ?? { running: 0, claude: 0, codex: 0, worktrees: 0 };
  return `
    <div class="kpis" aria-label="Job counts">
      <div class="kpi info"><div class="label">Running</div><div class="value">${counts.running}</div></div>
      <div class="kpi"><div class="label">Claude</div><div class="value">${counts.claude}</div></div>
      <div class="kpi"><div class="label">Codex</div><div class="value">${counts.codex}</div></div>
      <div class="kpi warning"><div class="label">Worktrees</div><div class="value">${counts.worktrees}</div></div>
    </div>`;
}

function batchOptions(): string {
  return [
    `<option value="">All batches</option>`,
    ...(state.dashboard?.batches ?? []).map(
      (batch) =>
        `<option value="${escapeHtml(batch)}"${state.batchFilter === batch ? " selected" : ""}>${escapeHtml(batch)}</option>`,
    ),
  ].join("");
}

function headerMarkup(): string {
  const updated = state.lastUpdated ? `Updated ${new Date(state.lastUpdated).toLocaleTimeString()}` : "";
  const status = state.pollStatus || updated || (state.connected ? "Waiting for dashboard data" : "Connecting to host…");
  return `
    <header class="topbar">
      <div class="brand">
        <div class="logo" aria-hidden="true">LE</div>
        <div><h1>Local Executors</h1><p class="sub">${escapeHtml(status)}</p></div>
      </div>
      <div class="controls">
        <button class="toggle ${state.autoRefresh ? "on" : ""}" id="auto-toggle" type="button" aria-pressed="${state.autoRefresh}">
          <span class="switch" aria-hidden="true"></span>${state.autoRefresh ? "Auto · 1.5s" : "Paused"}
        </button>
        <button class="btn" id="refresh" type="button" ${state.hostCapabilities?.serverTools ? "" : "disabled"}>Refresh</button>
        <label class="select-wrap">
          <span class="sr-only">Filter by batch</span>
          <select id="batch-filter">${batchOptions()}</select>
        </label>
      </div>
    </header>`;
}

function filtersMarkup(): string {
  const jobs = state.dashboard?.jobs ?? [];
  const counts = {
    all: jobs.length,
    running: jobs.filter((job) => statusClass(job.status) === "running").length,
    done: jobs.filter((job) => statusClass(job.status) === "done").length,
    issues: jobs.filter((job) => statusClass(job.status) === "issues").length,
  };
  const labels: Array<[StatusFilter, string]> = [
    ["all", "All"],
    ["running", "Running"],
    ["done", "Done"],
    ["issues", "Issues"],
  ];
  return `
    <div class="filter-row">
      <div class="pills" role="group" aria-label="Filter jobs by status">
        ${labels
          .map(
            ([key, label]) =>
              `<button class="pill${state.statusFilter === key ? " active" : ""}" data-status-filter="${key}" type="button">${label}<span class="n">${counts[key]}</span></button>`,
          )
          .join("")}
      </div>
      <span class="shown">${filteredJobs().length} shown</span>
    </div>`;
}

function allocationCard(job: Job): string {
  const title = job.taskTitle || job.id;
  const dependencies = job.dependsOn.length
    ? `<span class="badge dep" title="${escapeHtml(job.dependsOn.join(", "))}">depends ${escapeHtml(shortJobId(job.dependsOn[0] ?? ""))}${job.dependsOn.length > 1 ? ` +${job.dependsOn.length - 1}` : ""}</span>`
    : "";
  const parent = job.parentJobId
    ? `<span class="badge dep" title="${escapeHtml(job.parentJobId)}">parent ${escapeHtml(shortJobId(job.parentJobId))}</span>`
    : "";
  return `
    <article class="alloc-card ${statusClass(job.status)}${state.selectedJobId === job.id ? " is-selected" : ""}" data-job-id="${escapeHtml(job.id)}" tabindex="0" role="button" aria-label="Inspect ${escapeHtml(title)}">
      <div class="alloc-top">
        <span class="task-title" title="${escapeHtml(title)}">${escapeHtml(title)}</span>
        ${statusChip(job.status)}
      </div>
      <div class="job-id secondary" title="${escapeHtml(job.id)}">${escapeHtml(shortJobId(job.id))}</div>
      <div class="alloc-meta">${escapeHtml(job.role)} · ${escapeHtml(job.mode || "auto")}</div>
      <div class="alloc-badges">
        <span class="${badgeClass(job.executor, "executor")}">${escapeHtml(job.executor)}</span>
        <span class="badge wt${job.worktreeStatus === "none" ? " none" : ""}">wt ${escapeHtml(job.worktreeStatus)}</span>
        ${dependencies}${parent}
      </div>
      ${stepBadge(job.currentStep)}
      ${job.assignmentReason ? `<div class="reason" title="${escapeHtml(job.assignmentReason)}">${escapeHtml(job.assignmentReason)}</div>` : ""}
    </article>`;
}

function allocationMarkup(): string {
  const grouped = new Map<string, Job[]>();
  for (const job of filteredJobs()) {
    grouped.set(job.batchId, [...(grouped.get(job.batchId) ?? []), job]);
  }
  if (!grouped.size) return `<div class="empty">No jobs match the current filters.</div>`;
  return [...grouped.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([batch, jobs]) => {
      const lanes = PHASES.map((phase) => {
        const laneJobs = jobs.filter((job) => job.phase === phase);
        return `
          <section class="lane${laneJobs.length ? " has-jobs" : ""}" aria-label="${phase} phase">
            <div class="lane-head"><span class="dot"></span>${phase}<span class="lane-count">${laneJobs.length}</span></div>
            <div class="lane-body">${laneJobs.length ? laneJobs.map(allocationCard).join("") : `<div class="lane-empty">—</div>`}</div>
          </section>`;
      }).join("");
      return `
        <section class="batch">
          <div class="batch-head">
            <div class="batch-name">${escapeHtml(batch)}</div>
            <div class="batch-meta">${jobs.length} jobs · ${jobs.filter((job) => statusClass(job.status) === "running").length} running</div>
          </div>
          <div class="lanes">${lanes}</div>
        </section>`;
    })
    .join("");
}

function actionMarkup(job: Job, compact: boolean): string {
  const small = compact ? " small" : "";
  const buttons: string[] = [];
  const busy = (action: ActionName) => state.busyActions.has(`${job.id}:${action}`);
  const button = (action: ActionName, label: string, ghost = false) => {
    const key = `${job.id}:${action}`;
    const armed = state.armedAction === key;
    return `<button class="btn${ghost ? " ghost" : ""}${small}${armed ? " armed" : ""}" data-action="${action}" data-job-id="${escapeHtml(job.id)}" aria-label="${armed ? `Confirm ${label.toLowerCase()}` : label}" ${busy(action) ? "disabled" : ""}>${busy(action) ? `${label}…` : armed ? "Confirm?" : label}</button>`;
  };
  if (statusClass(job.status) === "running") buttons.push(button("cancel", "Cancel", true));
  const kind = statusClass(job.status);
  if (job.worktreeStatus === "isolated" && ["done", "issues"].includes(kind)) buttons.push(button("merge_worktree", "Merge"));
  if (["isolated", "merged"].includes(job.worktreeStatus) && kind !== "running") buttons.push(button("cleanup_worktree", "Cleanup", true));
  return buttons.join("");
}

function jobRow(job: Job): string {
  const running = statusClass(job.status) === "running";
  const fileCount = detailChangedFiles(job).length;
  const elapsed = relativeTime(jobElapsed(job));
  const title = job.taskTitle || job.id;
  const elapsedMarkup = running
    ? `<span class="elapsed live" data-elapsed-start="${job.startedAt ?? job.createdAt ?? Date.now() / 1000}">${elapsed}</span>`
    : `<span class="elapsed">${elapsed}</span>`;
  return `
    <article class="job-row ${statusClass(job.status)}${state.selectedJobId === job.id ? " is-selected" : ""}" data-job-id="${escapeHtml(job.id)}" tabindex="0" role="button" aria-label="Inspect ${escapeHtml(title)}">
      <span class="status-dot ${statusClass(job.status)}" aria-hidden="true"></span>
      <div class="job-main">
        <div class="job-line1">
          <span class="task-title" title="${escapeHtml(title)}">${escapeHtml(title)}</span>
          <span class="job-id secondary" title="${escapeHtml(job.id)}">${escapeHtml(shortJobId(job.id))}</span>
          <span class="${badgeClass(job.executor, "executor")}">${escapeHtml(job.executor)}</span>
          <span class="badge">${escapeHtml(job.role)}</span>
          ${statusChip(job.status)}
          ${elapsedMarkup}
        </div>
        <div class="job-line2">
          <span>${escapeHtml(job.phase)}</span><span class="sep">·</span>
          <span>${escapeHtml(job.batchId)}</span><span class="sep">·</span>
          <span class="files-count">${fileCount} file${fileCount === 1 ? "" : "s"}</span>
        </div>
        ${job.currentStep ? `<div class="step-banner" title="${escapeHtml(job.currentStep.detail || job.currentStep.label)}">▸ ${escapeHtml(job.currentStep.label)}</div>` : ""}
      </div>
      <div class="job-actions">${actionMarkup(job, true)}</div>
    </article>`;
}

function jobsMarkup(): string {
  return filteredJobs().map(jobRow).join("") || `<div class="empty">No subtasks to display.</div>`;
}

function detailText(job: Job): string {
  const cache = state.detailCache.get(job.id);
  if (cache?.status === "ready" && cache.data) {
    return asString(first(cache.data.last_message, cache.data.summary, cache.data.output), job.summary || "No summary available yet.");
  }
  return "Loading summary…";
}

function detailChangedFiles(job: Job): ChangedFile[] {
  const cache = state.detailCache.get(job.id);
  if (cache?.status === "ready" && cache.data) {
    const files = parseChangedFilesFromDiff(cache.data);
    if (files.length) return files;
  }
  return job.changedFiles;
}

function logsMarkup(data: Json | null): string {
  if (!data) return `<div class="empty">No log data.</div>`;
  const blocks = [
    ["stdout", asString(first(data.stdout_tail, data.stdout, data.logs))],
    ["stderr", asString(first(data.stderr_tail, data.stderr, data.errors))],
  ].filter(([, text]) => Boolean(text));
  if (!blocks.length) return `<div class="empty">No logs returned.</div>`;
  return blocks
    .map(
      ([label, text]) => `
        <div class="log-block">
          <h3>${escapeHtml(label)}</h3>
          <pre class="code-block">${escapeHtml(text)}</pre>
        </div>`,
    )
    .join("");
}

function diffMarkup(data: Json | null): string {
  if (!data) return `<div class="empty">No diff data.</div>`;
  const diff = asString(first(data.diff, data.patch, data.git_diff, asRecord(data.git).diff));
  if (!diff) return `<div class="empty">No diff available for this job.</div>`;
  const highlighted = escapeHtml(diff)
    .split("\n")
    .map((line) => {
      if (line.startsWith("+") && !line.startsWith("+++")) return `<span class="add">${line}</span>`;
      if (line.startsWith("-") && !line.startsWith("---")) return `<span class="del">${line}</span>`;
      if (line.startsWith("@@")) return `<span class="hunk">${line}</span>`;
      return line;
    })
    .join("\n");
  return `<pre class="diff">${highlighted}</pre>`;
}

function tabBody(job: Job): string {
  const cache = state.detailCache.get(job.id);
  if (cache?.status === "loading") {
    return `<div class="loading"><span class="spinner" aria-hidden="true"></span>Loading job details…</div>`;
  }
  if (cache?.status === "error") {
    const fallback = state.detailTab === "summary" ? `<div class="prose">${escapeHtml(job.summary || job.prompt || "No summary available.")}</div>` : "";
    return `<div class="banner">${escapeHtml(cache.error)}</div>${fallback}`;
  }
  if (state.detailTab === "summary") return `<div class="prose">${escapeHtml(detailText(job))}</div>`;
  return state.detailTab === "logs" ? logsMarkup(cache?.data ?? null) : diffMarkup(cache?.data ?? null);
}

function timelineMarkup(job: Job): string {
  if (!job.steps.length) return `<div class="empty">No step timeline reported yet.</div>`;
  return `
    <ol class="timeline">
      ${job.steps
        .map((step) => {
          const kind = step.kind.toLowerCase().replaceAll(" ", "_");
          return `
            <li class="tl-step kind-${escapeHtml(kind)}">
              <span class="tl-icon" aria-hidden="true">${escapeHtml(String(step.index + 1))}</span>
              <div class="tl-body">
                <div class="tl-head"><span class="tl-label">${escapeHtml(step.label)}</span><time>${escapeHtml(formatClock(step.timestamp))}</time></div>
                <div class="job-line2">${statusChip(step.status)}<span class="badge">${escapeHtml(step.kind)}</span></div>
                ${step.detail ? `<div class="tl-detail">${escapeHtml(step.detail)}</div>` : ""}
              </div>
            </li>`;
        })
        .join("")}
    </ol>`;
}

function fileLinks(job: Job): string {
  const changedFiles = detailChangedFiles(job);
  if (!changedFiles.length) return "";
  const worktreeGone =
    (job.worktreeStatus === "cleaned" || job.worktreeStatus === "merged") && Boolean(job.originalCwd);
  const base = worktreeGone ? job.originalCwd : job.effectiveCwd || job.worktree?.root || "";
  return `
    <div class="file-strip" aria-label="Changed files">
      ${changedFiles
        .map((file) => {
          const absolute = file.path.startsWith("/")
            ? file.path
            : `${base}/${file.path}`.replace(/\/+/g, "/");
          const additions = file.additions !== null ? `<span class="add">+${file.additions}</span>` : "";
          const deletions = file.deletions !== null ? `<span class="del">−${file.deletions}</span>` : "";
          return `<button class="file-link" type="button" data-file-path="${escapeHtml(absolute)}" title="Open ${escapeHtml(file.path)}">${escapeHtml(file.path)}<span class="stat">${additions}${deletions}</span></button>`;
        })
        .join("")}
    </div>`;
}

function metadataMarkup(job: Job): string {
  const rows: Array<[string, string]> = [
    ["Batch", job.batchId],
    ["Phase", job.phase],
    ["Executor", job.executor],
    ["Role", job.role],
    ["Mode", job.mode || "auto"],
    ["Status", job.status],
    ["Worktree", job.worktree ? `${job.worktreeStatus}${job.worktree.branch ? ` · ${job.worktree.branch}` : ""}` : job.worktreeStatus],
    ["Parent", job.parentJobId || "—"],
    ["Depends on", job.dependsOn.join(", ") || "—"],
    ["Command", asString(first(job.raw.command), "—")],
    ["Model", job.model || "default"],
    ["CWD", job.effectiveCwd || job.worktree?.root || "—"],
    ["Session", job.sessionId || "—"],
    ["Created", formatClock(job.createdAt)],
    ["Finished", formatClock(job.finishedAt)],
    ["Timeout", job.timeoutSec !== null ? `${job.timeoutSec}s` : "—"],
    ["Exit code", job.exitCode !== null ? String(job.exitCode) : "—"],
  ];
  return `
    <dl class="meta-grid">
      ${rows
        .map(
          ([label, value]) =>
            `<dt>${escapeHtml(label)}</dt><dd title="${escapeHtml(value)}">${escapeHtml(value)}</dd>`,
        )
        .join("")}
    </dl>
    ${job.assignmentReason ? `<div class="reason-full"><strong>Assignment</strong>${escapeHtml(job.assignmentReason)}</div>` : ""}`;
}

function inspectorMarkup(): string {
  const job = selectedJob();
  if (!job) {
    return `
      <aside class="panel inspector" aria-label="Job details">
        <div class="panel-head"><h2>Step Timeline &amp; Details</h2></div>
        <div class="empty">Select a task to inspect its steps, changed files, logs, and diff.</div>
      </aside>`;
  }
  const tabs: Array<[DetailTab, string]> = [
    ["summary", "Summary"],
    ["logs", "Logs"],
    ["diff", "Diff"],
  ];
  const followUp = Boolean(state.hostCapabilities?.message)
    ? `<button class="btn ghost small${state.followUpOpen ? " active" : ""}" id="follow-up" type="button" aria-expanded="${state.followUpOpen}">Ask follow-up</button>`
    : "";
  const followUpBar =
    state.followUpOpen && Boolean(state.hostCapabilities?.message)
      ? `
      <div class="follow-up-bar">
        <input id="follow-up-input" type="text" value="${escapeHtml(state.followUpDraft)}" placeholder="Ask about ${escapeHtml(job.taskTitle || job.id)}…" aria-label="Follow-up message" autocomplete="off" />
        <button class="btn small" id="follow-up-send" type="button" ${state.followUpSending ? "disabled" : ""}>${state.followUpSending ? "Sending…" : "Send"}</button>
        <button class="btn ghost small" id="follow-up-cancel" type="button">Cancel</button>
      </div>`
      : "";
  const title = job.taskTitle || job.id;
  return `
    <aside class="panel inspector" aria-label="Job details">
      <div class="insp-head">
        <div class="insp-title">
          <div class="task-title" title="${escapeHtml(title)}">${escapeHtml(title)}</div>
          <div class="job-id secondary" title="${escapeHtml(job.id)}">${escapeHtml(job.id)}</div>
          <div class="meta">
            <span class="${badgeClass(job.executor, "executor")}">${escapeHtml(job.executor)}</span>
            <span class="badge">${escapeHtml(job.role)}</span>
            ${statusChip(job.status)}${stepBadge(job.currentStep)}
          </div>
        </div>
        <div class="insp-actions">
          ${actionMarkup(job, false)}
          <button class="btn ghost small" id="refresh-details" type="button">Reload</button>
          ${followUp}
        </div>
      </div>
      ${followUpBar}
      ${fileLinks(job)}
      ${metadataMarkup(job)}
      <div class="panel-head inspector-subhead"><h2>Step Timeline</h2><span class="hint">${job.steps.length} steps</span></div>
      ${timelineMarkup(job)}
      <div class="tabs" role="tablist" aria-label="Details">
        ${tabs
          .map(
            ([key, label]) =>
              `<button class="tab${state.detailTab === key ? " active" : ""}" data-detail-tab="${key}" role="tab" aria-selected="${state.detailTab === key}" type="button">${label}</button>`,
          )
          .join("")}
      </div>
      <div class="tab-body" role="tabpanel">${tabBody(job)}</div>
    </aside>`;
}

const SCROLL_SELECTORS = [".job-list", ".inspector", ".tab-body"] as const;

function render(): void {
  const scrollPositions = new Map(
    SCROLL_SELECTORS.map((selector) => [selector, root.querySelector<HTMLElement>(selector)?.scrollTop ?? 0]),
  );
  const notice = state.notice
    ? `<div class="banner ${state.noticeKind}" role="status">${escapeHtml(state.notice)}</div>`
    : "";
  const toolError = state.toolError ? `<div class="banner" role="alert">${escapeHtml(state.toolError)}</div>` : "";
  root.innerHTML = `
    ${headerMarkup()}${notice}${toolError}${kpiMarkup()}${filtersMarkup()}
    <section class="panel" aria-label="Scheduler allocation and phase view">
      <div class="panel-head"><h2>Scheduler Allocation &amp; Phase View</h2><span class="hint">explore → plan → execute → review → verify</span></div>
      <div class="batches">${allocationMarkup()}</div>
    </section>
    <div class="workspace">
      <section class="panel" aria-label="Active and recent subtasks">
        <div class="panel-head"><h2>Active &amp; Recent Subtasks</h2><span class="hint">${filteredJobs().length} jobs</span></div>
        <div class="job-list">${jobsMarkup()}</div>
      </section>
      ${inspectorMarkup()}
    </div>
    <footer class="foot">Local Executors · host-themed MCP App</footer>`;
  for (const selector of SCROLL_SELECTORS) {
    const element = root.querySelector<HTMLElement>(selector);
    if (element) element.scrollTop = scrollPositions.get(selector) ?? 0;
  }
}

function applyHostContext(context: McpUiHostContext | undefined): void {
  if (!context) return;
  if (context.theme) applyDocumentTheme(context.theme);
  if (context.styles?.variables) applyHostStyleVariables(context.styles.variables);
}

function setNotice(text: string, kind: "info" | "success" | "danger" = "info"): void {
  state.notice = text;
  state.noticeKind = kind;
  render();
  window.setTimeout(() => {
    if (state.notice === text) {
      state.notice = "";
      render();
    }
  }, 4000);
}

function setToolError(text: string): void {
  state.toolError = text;
  render();
}

function dashboardSignature(value: unknown): string {
  try {
    return JSON.stringify(value, (key, entry) => (VOLATILE_PAYLOAD_KEYS.has(key) ? undefined : entry));
  } catch {
    return "";
  }
}

function isEditingControl(): boolean {
  const active = document.activeElement as HTMLElement | null;
  return Boolean(active?.closest("select, input, textarea"));
}

function commitDashboard(value: unknown): void {
  const signature = dashboardSignature(value);
  state.dashboard = normalizeDashboard(value);
  state.lastUpdated = Date.now();
  state.toolError = "";
  const jobs = state.dashboard.jobs;
  if (!jobs.some((job) => job.id === state.selectedJobId)) {
    state.selectedJobId = jobs.find((job) => statusClass(job.status) === "running")?.id ?? jobs[0]?.id ?? "";
  }
  const selected = selectedJob();
  if (selected) void loadDetails(selected, state.detailTab);
  const unchanged = signature !== "" && signature === state.lastDashboardSignature;
  state.lastDashboardSignature = signature;
  if (unchanged || isEditingControl()) return;
  render();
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
  const text = parts.join(" ").trim();
  if (text) return text;
  try {
    return JSON.stringify(result);
  } catch {
    return String(result);
  }
}

function isHostPolicyBlocked(message: string): boolean {
  const lower = message.toLowerCase();
  return lower.includes("disabled") || lower.includes("permission_denied");
}

function describeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return toolResultMessage(error) || String(error);
}

function retainDashboardWithNotice(text: string, key: string): void {
  if (!state.dashboard) {
    state.pollStatus = "";
    setToolError(text);
    return;
  }
  state.pollStatus = text;
  if (state.pollNoticeKey === key) return;
  state.pollNoticeKey = key;
  setNotice(text);
}

async function requestDashboard(tool: DashboardToolName): Promise<{ ok: boolean; payload: unknown; message: string }> {
  try {
    const result = await app.callServerTool({
      name: tool,
      arguments:
        tool === "open_dashboard"
          ? { limit: 40, job_id: state.selectedJobId, batch_id: state.batchFilter }
          : { limit: 40, selected_job_id: state.selectedJobId, batch_id: state.batchFilter },
    });
    if (result.isError) return { ok: false, payload: null, message: toolResultMessage(result) || "tool error" };
    return { ok: true, payload: parseToolResult(result), message: "" };
  } catch (error) {
    return { ok: false, payload: null, message: describeError(error) };
  }
}

async function fetchDashboard(): Promise<void> {
  if (!state.connected || state.polling) return;
  if (!state.hostCapabilities?.serverTools) {
    retainDashboardWithNotice(
      "This host does not expose server tools. Showing the dashboard snapshot provided by the host.",
      "no-server-tools",
    );
    return;
  }
  state.polling = true;
  try {
    const primaryTool = state.pollTool;
    const primary = await requestDashboard(primaryTool);
    if (primary.ok) {
      const hadStatus = state.pollStatus !== "";
      state.pollNoticeKey = "";
      state.pollStatus = "";
      commitDashboard(primary.payload);
      if (hadStatus) render();
      return;
    }
    if (isHostPolicyBlocked(primary.message)) {
      const fallbackTool: DashboardToolName =
        primaryTool === "open_dashboard" ? "app_get_dashboard_state" : "open_dashboard";
      const fallback = await requestDashboard(fallbackTool);
      if (fallback.ok) {
        state.pollTool = fallbackTool;
        const hadStatus = state.pollStatus !== "";
        state.pollNoticeKey = "";
        state.pollStatus = "";
        commitDashboard(fallback.payload);
        if (hadStatus) render();
        return;
      }
      retainDashboardWithNotice(
        "Live refresh unavailable; showing the last dashboard snapshot.",
        "dashboard-fallback-failed",
      );
      return;
    }
    retainDashboardWithNotice(
      "Dashboard state request failed. Check the MCP server connection.",
      "dashboard-request-failed",
    );
  } finally {
    state.polling = false;
  }
}

function schedulePolling(): void {
  if (state.pollTimer) window.clearInterval(state.pollTimer);
  state.pollTimer = state.autoRefresh ? window.setInterval(() => void fetchDashboard(), POLL_MS) : undefined;
}

async function loadDetails(job: Job, _tab: DetailTab, force = false): Promise<void> {
  const existing = state.detailCache.get(job.id);
  if (!force && (existing?.status === "loading" || (existing?.status === "ready" && Date.now() - existing.fetchedAt < 10_000))) return;
  if (state.actionToolBlocked && !force) {
    if (state.selectedJobId === job.id) {
      state.detailCache.set(job.id, {
        status: "error",
        data: existing?.data ?? null,
        error: "Details are unavailable: the action tool is disabled by host policy.",
        fetchedAt: Date.now(),
      });
      if (!isEditingControl()) render();
    }
    return;
  }
  state.detailCache.set(job.id, { status: "loading", data: existing?.data ?? null, error: "", fetchedAt: existing?.fetchedAt ?? 0 });
  if (!isEditingControl()) render();
  try {
    const result = await app.callServerTool({
      name: "app_job_action",
      arguments: { action: "get_details", job_id: job.id, include_diff: true },
    });
    if (result.isError) throw new Error("The server returned an error for job details.");
    const payload = asRecord(parseToolResult(result));
    const data = asRecord(first(payload.details, payload.data, payload));
    state.detailCache.set(job.id, { status: "ready", data, error: "", fetchedAt: Date.now() });
  } catch (error) {
    const message = describeError(error);
    if (isHostPolicyBlocked(message)) {
      state.actionToolBlocked = true;
      state.detailCache.set(job.id, {
        status: "error",
        data: existing?.data ?? null,
        error: "Details are unavailable: the action tool is disabled by host policy.",
        fetchedAt: Date.now(),
      });
      setNotice("Job details are unavailable: the action tool is disabled by host policy.", "danger");
    } else {
      state.detailCache.set(job.id, {
        status: "error",
        data: existing?.data ?? null,
        error: `Details unavailable: ${message}`,
        fetchedAt: Date.now(),
      });
    }
  }
  if (state.selectedJobId === job.id && !isEditingControl()) render();
}

function disarmAction(refresh = true): void {
  if (state.armTimer !== undefined) window.clearTimeout(state.armTimer);
  state.armTimer = undefined;
  if (!state.armedAction) return;
  state.armedAction = null;
  if (refresh) render();
}

function armAction(action: ActionName, job: Job): void {
  const key = `${job.id}:${action}`;
  if (state.armTimer !== undefined) window.clearTimeout(state.armTimer);
  state.armedAction = key;
  render();
  state.armTimer = window.setTimeout(() => {
    if (state.armedAction === key) {
      state.armedAction = null;
      state.armTimer = undefined;
      render();
    }
  }, 4000);
}

function requestJobAction(action: ActionName, job: Job): void {
  const key = `${job.id}:${action}`;
  if (state.busyActions.has(key)) return;
  if (state.armedAction !== key) {
    armAction(action, job);
    return;
  }
  disarmAction(false);
  void runJobAction(action, job);
}

async function runJobAction(action: ActionName, job: Job): Promise<void> {
  const key = `${job.id}:${action}`;
  if (state.busyActions.has(key)) return;
  if (state.actionToolBlocked) {
    setNotice("Actions are unavailable: the app_job_action tool is disabled by host policy.", "danger");
    return;
  }
  state.busyActions.add(key);
  render();
  try {
    const result = await app.callServerTool({
      name: "app_job_action",
      arguments: action === "cancel" ? { action: "cancel", job_id: job.id } : { action, job_id: job.id, include_diff: false },
    });
    if (result.isError) throw new Error("The server reported an action error.");
    const payload = asRecord(parseToolResult(result));
    if (payload.error || payload.applied === false || payload.cleaned === false) {
      setNotice(asString(first(payload.error, payload.message), "The server did not apply the requested action."), "danger");
      await fetchDashboard();
      return;
    }
    const fallback = action === "cancel" ? "Cancelled" : action === "merge_worktree" ? "Merged" : "Cleaned up";
    setNotice(asString(first(payload.message, payload.error), `${fallback} ${shortJobId(job.id)}`), "success");
    await fetchDashboard();
  } catch (error) {
    const message = describeError(error);
    if (isHostPolicyBlocked(message)) state.actionToolBlocked = true;
    setNotice(
      isHostPolicyBlocked(message)
        ? "Actions are unavailable: the app_job_action tool is disabled by host policy, so this action was not applied."
        : `Action failed: ${message}`,
      "danger",
    );
  } finally {
    state.busyActions.delete(key);
    render();
  }
}

async function openFile(path: string): Promise<void> {
  try {
    await app.request(
      {
        method: "com.google.antigravity/toggle-aux-pane",
        params: { tabType: "fileView", uri: `file://${path}` },
      },
      z.object({ isError: z.boolean().optional() }).passthrough(),
    );
    setNotice(`Opened ${path.split("/").pop() ?? path}`, "success");
  } catch (error) {
    setNotice(
      `Could not open file in this view. ${error instanceof Error ? error.message : ""} Open the path in your editor: ${path}`,
      "danger",
    );
  }
}

function toggleFollowUp(): void {
  const job = selectedJob();
  if (!job || !state.hostCapabilities?.message) return;
  state.followUpOpen = !state.followUpOpen;
  if (!state.followUpOpen) state.followUpDraft = "";
  render();
  if (state.followUpOpen) root.querySelector<HTMLInputElement>("#follow-up-input")?.focus();
}

function closeFollowUp(): void {
  state.followUpOpen = false;
  state.followUpDraft = "";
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
    if (result.isError) throw new Error("The host rejected the message.");
    state.followUpOpen = false;
    state.followUpDraft = "";
    setNotice("Follow-up sent to chat.", "success");
  } catch (error) {
    setNotice(`Unable to send follow-up: ${error instanceof Error ? error.message : String(error)}`, "danger");
  } finally {
    state.followUpSending = false;
    render();
  }
}

function selectJob(id: string): void {
  if (!id) return;
  state.selectedJobId = id;
  render();
  const job = selectedJob();
  if (job) void loadDetails(job, state.detailTab);
}

root.addEventListener("click", (event) => {
  const target = event.target as HTMLElement;
  const actionButton = target.closest<HTMLButtonElement>("[data-action]");
  if (actionButton) {
    event.stopPropagation();
    const job = state.dashboard?.jobs.find((candidate) => candidate.id === actionButton.dataset.jobId);
    const action = actionButton.dataset.action as ActionName | undefined;
    if (job && action) requestJobAction(action, job);
    return;
  }
  const fileButton = target.closest<HTMLButtonElement>("[data-file-path]");
  if (fileButton?.dataset.filePath) {
    disarmAction(false);
    void openFile(fileButton.dataset.filePath);
    return;
  }
  const jobCard = target.closest<HTMLElement>("[data-job-id]");
  if (jobCard?.dataset.jobId) {
    disarmAction(false);
    selectJob(jobCard.dataset.jobId);
    return;
  }
  const filterButton = target.closest<HTMLButtonElement>("[data-status-filter]");
  if (filterButton?.dataset.statusFilter) {
    disarmAction(false);
    state.statusFilter = filterButton.dataset.statusFilter as StatusFilter;
    render();
    return;
  }
  const tabButton = target.closest<HTMLButtonElement>("[data-detail-tab]");
  if (tabButton?.dataset.detailTab) {
    disarmAction(false);
    state.detailTab = tabButton.dataset.detailTab as DetailTab;
    render();
    const job = selectedJob();
    if (job) void loadDetails(job, state.detailTab);
    return;
  }
  if (target.closest("#auto-toggle")) {
    disarmAction(false);
    state.autoRefresh = !state.autoRefresh;
    schedulePolling();
    if (state.autoRefresh) void fetchDashboard();
    render();
    return;
  }
  if (target.closest("#refresh")) {
    disarmAction(false);
    void fetchDashboard();
    return;
  }
  if (target.closest("#refresh-details")) {
    disarmAction(false);
    const job = selectedJob();
    if (job) {
      state.detailCache.delete(job.id);
      void loadDetails(job, state.detailTab, true);
    }
    return;
  }
  if (target.closest("#follow-up")) {
    disarmAction(false);
    toggleFollowUp();
    return;
  }
  if (target.closest("#follow-up-send")) {
    disarmAction(false);
    void sendFollowUp();
    return;
  }
  if (target.closest("#follow-up-cancel")) {
    disarmAction(false);
    closeFollowUp();
    return;
  }
  disarmAction();
});

root.addEventListener("keydown", (event) => {
  if (event.target instanceof HTMLInputElement && event.target.id === "follow-up-input") {
    if (event.key === "Enter") {
      event.preventDefault();
      void sendFollowUp();
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      closeFollowUp();
      return;
    }
  }
  if (event.key !== "Enter" && event.key !== " ") return;
  const target = event.target as HTMLElement;
  if (target.matches("button, select, input, textarea")) return;
  const jobCard = target.closest<HTMLElement>("[data-job-id]");
  if (jobCard?.dataset.jobId) {
    event.preventDefault();
    selectJob(jobCard.dataset.jobId);
  }
});

root.addEventListener("change", (event) => {
  const target = event.target as HTMLSelectElement;
  if (target.id === "batch-filter") {
    state.batchFilter = target.value;
    render();
  }
});

root.addEventListener("input", (event) => {
  const target = event.target;
  if (target instanceof HTMLInputElement && target.id === "follow-up-input") {
    state.followUpDraft = target.value;
  }
});

app.ontoolinput = () => {
  state.toolError = "";
};

app.ontoolresult = (params: McpUiToolResultNotification["params"]) => {
  if (params.isError) {
    state.toolError = "The host reported a tool error.";
    render();
    return;
  }
  const payload = parseToolResult(params);
  if (payload !== null && typeof payload === "object") {
    commitDashboard(payload);
  }
};

app.ontoolcancelled = (params) => {
  setNotice(params.reason ?? "Tool cancelled by host.", "danger");
};

app.onhostcontextchanged = (context) => {
  applyHostContext(context);
  if (context.containerDimensions || context.displayMode) render();
};

async function boot(): Promise<void> {
  render();
  try {
    await app.connect();
  } catch (error) {
    state.toolError = `Could not connect to the host: ${error instanceof Error ? error.message : String(error)}`;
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
  } else {
    retainDashboardWithNotice(
      "This host does not expose server tools. Showing the dashboard snapshot provided by the host.",
      "no-server-tools",
    );
  }
  window.setInterval(() => {
    document.querySelectorAll<HTMLElement>("[data-elapsed-start]").forEach((element) => {
      const start = Number(element.dataset.elapsedStart);
      if (Number.isFinite(start)) element.textContent = relativeTime(Date.now() / 1000 - start);
    });
  }, 1000);
}

void boot();
