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
  probeEnvironmentCapabilities,
  type EnvironmentCapabilities,
} from "./capabilities";
import { ContextMonitor } from "./context_monitor";
import { PACKAGE_ID, PLUGIN_ROOT, SERVER_VERSION } from "./constants";
import type { JobManager } from "./jobs";
import { roundHalfEven, safeRealpath } from "./utils";

type Dict = Record<string, any>;

export type CockpitPriorityState = "tripped" | "warn" | "running" | "done" | "idle";
export type CockpitNodeKind = "brain" | "worker" | "reviewer";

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

export interface CockpitTopologyNode {
  id: string;
  kind: CockpitNodeKind;
  title: string;
  executor: string;
  status: string;
  orb_state: string;
  activity: string;
  gate_status: string;
  checks: Dict[];
  review: Dict | null;
  changed_files: string[];
  diff_stat: string;
  summary_excerpt: string;
  elapsed_sec: number;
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

export interface CockpitState {
  generated_at: number;
  project_root: string | null;
  project_name: string | null;
  capabilities: EnvironmentCapabilities;
  delegation_granularity: string;
  priority_state: CockpitPriorityState;
  pulse: CockpitPulse;
  topology: CockpitTopology;
  context: CockpitContext;
  dashboard: Dict;
}

export interface BuildCockpitStateOptions {
  projectRoot?: string | null;
  project_root?: string | null;
  batchId?: string | null;
  batch_id?: string | null;
  window?: string | null;
  conversationId?: string | null;
  conversation_id?: string | null;
  limit?: number;
  selectedJobId?: string | null;
  selected_job_id?: string | null;
}

const CACHE_TTL_SEC = 300;
const TTL_WARN_SEC = 90;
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

function jobWarning(job: Dict): { severity: "critical" | "warning"; message: string } | null {
  const loopHealth = statusText(job.loop_health);
  if (loopHealth === "tripped" || job.timeout_reason === "loop_guard") {
    return {
      severity: "critical",
      message: asString(job.loop_warning_reason) || "循环保护已触发，任务已停止。",
    };
  }
  const idleState = statusText(job.idle_state);
  const status = statusText(job.status);
  const gateStatus = statusText(job.verification?.gate_status);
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
  if (gateStatus === "failed" || gateStatus === "warning") {
    return { severity: "warning", message: "验收项存在未通过或预警。" };
  }
  return null;
}

function priorityFor(jobs: Dict[], activeCount: number): CockpitPriorityState {
  if (
    jobs.some(
      (job) =>
        statusText(job.loop_health) === "tripped" || job.timeout_reason === "loop_guard",
    )
  ) {
    return "tripped";
  }
  if (jobs.some((job) => jobWarning(job) !== null)) {
    return "warn";
  }
  if (activeCount > 0) {
    return "running";
  }
  if (jobs.some((job) => statusText(job.status) === "completed")) {
    return "done";
  }
  return "idle";
}

function hotspotFor(jobs: Dict[]): CockpitHotspot | null {
  let best: { job: Dict; severity: "critical" | "warning"; message: string; score: number } | null =
    null;
  for (const job of jobs) {
    const warning = jobWarning(job);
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

function pulseFor(jobs: Dict[], priority: CockpitPriorityState): CockpitPulse {
  const activeCount = jobs.filter((job) => statusText(job.status) === "running").length;
  const completedCount = jobs.filter((job) => statusText(job.status) === "completed").length;
  const hotspot = hotspotFor(jobs);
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

function nodeFromJob(job: Dict): CockpitTopologyNode {
  const role = statusText(job.role);
  const verification = isDict(job.verification) ? job.verification : {};
  return {
    id: asString(job.job_id),
    kind: role === "reviewer" ? "reviewer" : "worker",
    title: asString(job.task_title) || asString(job.job_id),
    executor: asString(job.executor, "unknown"),
    status: statusText(job.status) || "unknown",
    orb_state: asString(job.orb_state, "queued"),
    activity: asString(job.activity_label) || asString(job.stage),
    gate_status: asString(verification.gate_status, "unverified"),
    checks: Array.isArray(verification.checks) ? verification.checks : [],
    review: isDict(verification.review) ? verification.review : null,
    changed_files: Array.isArray(job.changed_files) ? job.changed_files.map(String) : [],
    diff_stat: asString(job.diff_stat),
    summary_excerpt: asString(job.summary_preview),
    elapsed_sec: asNumber(job.elapsed_sec),
  };
}

function brainNode(
  jobs: Dict[],
  priority: CockpitPriorityState,
  pulse: CockpitPulse,
): CockpitTopologyNode {
  const orbState =
    priority === "tripped"
      ? "failed"
      : priority === "warn"
        ? "slow_warn"
        : priority === "running"
          ? "thinking"
          : priority === "done"
            ? "completed"
            : "queued";
  const status =
    priority === "tripped"
      ? "failed"
      : priority === "warn"
        ? "warning"
        : priority === "running"
          ? "running"
          : priority === "done"
            ? "completed"
            : "idle";
  return {
    id: "brain",
    kind: "brain",
    title: "AGY 大脑",
    executor: "agy",
    status,
    orb_state: orbState,
    activity: priority === "running" ? "调度中" : pulse.label,
    gate_status: "unverified",
    checks: [],
    review: null,
    changed_files: [],
    diff_stat: "",
    summary_excerpt: pulse.label,
    elapsed_sec: jobs.reduce((max, job) => Math.max(max, asNumber(job.elapsed_sec)), 0),
  };
}

function topologyFor(jobsInput: Dict[], batchId: string | null, priority: CockpitPriorityState, pulse: CockpitPulse): CockpitTopology {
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
  const workerNodes = jobs
    .filter((job) => statusText(job.role) !== "reviewer")
    .map(nodeFromJob);
  const reviewerNodes = jobs
    .filter((job) => statusText(job.role) === "reviewer")
    .map(nodeFromJob);
  const nodes = [brainNode(jobs, priority, pulse), ...workerNodes, ...reviewerNodes];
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

  for (const job of jobs) {
    const id = asString(job.job_id);
    if (!id) {
      continue;
    }
    const node = nodeById.get(id);
    if (!node) {
      continue;
    }
    const deps = (Array.isArray(job.depends_on) ? job.depends_on : [])
      .map(String)
      .filter((dep) => dep !== id && byId.has(dep));
    if (deps.length > 0) {
      for (const dep of deps) {
        addEdge(dep, id);
      }
      continue;
    }
    if (node.kind === "reviewer" && workerNodes.length > 0) {
      for (const worker of workerNodes) {
        addEdge(worker.id, id);
      }
    } else {
      addEdge("brain", id);
    }
  }

  return { batch_id: batchId, nodes, edges };
}

function ttlState(context: Dict): { ttl_risk: boolean; ttl_remaining_sec: number } {
  const idleSec = Math.max(0, asNumber(context.idle_sec));
  const remain = Math.max(0, CACHE_TTL_SEC - idleSec);
  const total = asNumber(context.total_used_tokens);
  return {
    ttl_risk: total >= HEAVY_CONTEXT_TOKENS && remain <= TTL_WARN_SEC,
    ttl_remaining_sec: roundHalfEven(remain, 1),
  };
}

function cockpitContext(
  monitor: ContextMonitor,
  projectRoot: string | null,
  window: string | null,
  conversationId: string | null,
  jobs: Dict[],
): CockpitContext {
  const { primary: selectedRaw, windows } = monitor.snapshotWithWindows(
    conversationId,
    window,
    projectRoot,
  );
  const selected = selectedRaw as Dict;
  const usageWindows: Record<string, CockpitUsageSummary> = windows;
  const fiveHourSummary = usageWindows["5h"] ?? compactUsage(selected);
  const sinceResetSummary = usageWindows.since_reset ?? compactUsage(selected);
  const context = isDict(selected.context) ? selected.context : {};
  const turnSummary = isDict(context.turn_summary) ? context.turn_summary : {};
  const settings = isDict(selected.settings) ? selected.settings : {};
  const ttl = ttlState(context);
  const usage = compactUsage(selected);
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
    warn_tokens: asInt(settings.compact_warn_tokens, 150_000),
    cache_hit_rate: asNumber(turnSummary.latest_cache_hit_rate),
    is_latest_cold_start: Boolean(turnSummary.latest_is_cold_start),
    idle_sec: Math.max(0, asNumber(context.idle_sec)),
    ttl_risk: ttl.ttl_risk,
    ttl_remaining_sec: ttl.ttl_remaining_sec,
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

/** Build the unified, snake_case Native Cockpit snapshot. */
export function buildCockpitState(
  jobManager: JobManager,
  contextMonitor: ContextMonitor,
  options: BuildCockpitStateOptions = {},
): CockpitState {
  const projectRoot = options.projectRoot ?? options.project_root ?? null;
  const batchId = options.batchId ?? options.batch_id ?? null;
  const window = options.window ?? null;
  const conversationId = options.conversationId ?? options.conversation_id ?? null;
  const selectedJobId = options.selectedJobId ?? options.selected_job_id ?? null;
  const dashboard = jobManager.getDashboardState({
    limit: options.limit ?? 40,
    selectedJobId,
    batchId,
    projectRoot,
  });
  const jobs: Dict[] = Array.isArray(dashboard.jobs) ? dashboard.jobs : [];
  const activeCount = jobs.filter((job) => statusText(job.status) === "running").length;
  const priority = priorityFor(jobs, activeCount);
  const pulse = pulseFor(jobs, priority);
  const activeProject = isDict(dashboard.active_project) ? dashboard.active_project : {};
  const resolvedRoot =
    typeof activeProject.project_root === "string" ? activeProject.project_root : null;
  const resolvedName =
    typeof activeProject.project_name === "string" ? activeProject.project_name : null;
  const focusBatchId =
    typeof dashboard.focus_batch_id === "string" ? dashboard.focus_batch_id : null;
  const dashboardCapabilities = isDict(dashboard.capabilities)
    ? {
        claude: dashboard.capabilities.claude === true,
        codex: dashboard.capabilities.codex === true,
        agentapi: dashboard.capabilities.agentapi === true,
      }
    : probeEnvironmentCapabilities();

  return {
    generated_at: asNumber(dashboard.generated_at, jobManager.now()),
    project_root: resolvedRoot,
    project_name: resolvedName,
    capabilities: dashboardCapabilities,
    delegation_granularity: asString(dashboard.delegation_granularity, "balanced"),
    priority_state: priority,
    pulse,
    topology: topologyFor(jobs, focusBatchId, priority, pulse),
    context: cockpitContext(contextMonitor, resolvedRoot, window, conversationId, jobs),
    dashboard,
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
      let result: Dict | string | null = null;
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
      } else if (action === "update_monitor_settings") {
        if (!isDict(body.settings)) {
          throw new Error("settings must be an object.");
        }
        result = this.contextMonitor.updateSettings(body.settings);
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
        result,
        state,
      });
    } catch (error) {
      this.sendJson(req, res, 400, {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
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
