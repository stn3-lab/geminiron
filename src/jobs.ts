// Asynchronous job orchestration for local Claude Code and Codex CLI executors.
//
// 1:1 port of `server/jobs.py`. Wire-visible field names stay snake_case so the
// existing dashboard, waiters, and MCP tool schemas keep working unchanged.
// Monitoring runs on async timers (setTimeout) and never blocks the event loop.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";

import * as git_ops from "./git_ops";
import {
  probeEnvironmentCapabilities,
  type CapabilityProbeOptions,
  type EnvironmentCapabilities,
} from "./capabilities";
import { inferOutcomeFromLog, logQuietSec } from "./outcome";
import * as stream_parser from "./stream_parser";
import * as telemetry from "./telemetry";
import {
  PLUGIN_ROOT,
  PACKAGE_ID,
  canonicalDefaultStateDir,
  conversationBindingPath,
} from "./constants";
import {
  WALL_TIMEOUT_DEFAULT_SEC,
  WALL_TIMEOUT_MIN_SEC,
  WALL_TIMEOUT_MAX_SEC,
  IDLE_TIMEOUT_DEFAULT_SEC,
  IDLE_TIMEOUT_MIN_SEC,
  IDLE_TIMEOUT_MAX_SEC,
  LOOP_MAX_CONSECUTIVE_ERRORS_DEFAULT,
  LOOP_MAX_TURNS_DEFAULT,
  normalizeAllowedPaths,
  normalizeMaxConsecutiveErrors,
  normalizeMaxTurns,
} from "./limits";
import {
  isPidAlive,
  parseIsoTimestamp,
  roundHalfEven,
  safeRealpath,
  terminateProcessGroup as terminatePidGroup,
} from "./utils";

type Dict = Record<string, any>;

export const VALID_EXECUTORS = ["claude", "codex"] as const;
export const VALID_ROLES = ["explorer", "implementer", "reviewer", "tester"] as const;
export const VALID_MODES = ["read_only", "workspace_write"] as const;
export const VALID_PHASES = ["explore", "plan", "execute", "review", "verify", "other"] as const;
export const VALID_DELEGATION_GRANULARITIES = ["coarse", "balanced", "fine"] as const;

const EXECUTOR_SET = new Set<string>(VALID_EXECUTORS);
const ROLE_SET = new Set<string>(VALID_ROLES);
const MODE_SET = new Set<string>(VALID_MODES);
const PHASE_SET = new Set<string>(VALID_PHASES);
const GRANULARITY_SET = new Set<string>(VALID_DELEGATION_GRANULARITIES);

export const ALL_PROJECTS_ROOT = "__all__";
export const ALL_PROJECTS_NAME = "全部项目";
export const ALL_BATCHES = "__all__";

export const ROLE_TITLES: Record<string, string> = {
  explorer: "代码探索",
  implementer: "实现任务",
  reviewer: "代码审校",
  tester: "验证任务",
};

export const IDLE_POLL_INTERVAL_SEC = 1.0;
export const OUTPUT_HEARTBEAT_INTERVAL_SEC = 15.0;
export const IDLE_STATE_WARN_SEC = 180;
export const IDLE_STATE_STALL_SEC = 900;
// A worker that just exited may still be flushing its last JSONL event. Wait
// for stdout.log to settle before reading a verdict from it, otherwise a
// finished job gets recorded as `interrupted` and the orchestrator redoes it.
export const ORPHAN_LOG_SETTLE_SEC = 3;
export const LOOP_CHECK_INTERVAL_SEC = 10.0;

export const BLOCKED_ROOTS = ["/", "/System", "/usr", "/bin", "/sbin", "/etc", "/var", "/Library", "/Applications"];

export const ROLE_PREAMBLES: Record<string, string> = {
  explorer:
    "[Role: Read-Only Codebase Explorer]\n" +
    "Inspect the codebase and answer concisely. Cite exact file paths, symbol names, " +
    "and line numbers where relevant. Keep your final summary under 400 words. Do not edit files.",
  reviewer:
    "[Role: Independent Code Reviewer]\n" +
    "Review the specified code or changes critically for bugs, edge cases, security risks, " +
    "and missing tests. Cite exact files/lines and prioritize findings by severity.",
  tester:
    "[Role: Test & Verification Engineer]\n" +
    "Write or run tests and verification checks. Report exact commands executed and pass/fail counts concisely.",
  implementer:
    "[Role: Focused Implementer]\n" +
    "Complete the requested implementation cleanly, run relevant verification tests, " +
    "and end with a concise summary of changed files and test results.",
};

const SIGNAL_NUMBERS: Record<string, number> = {
  SIGHUP: 1,
  SIGINT: 2,
  SIGQUIT: 3,
  SIGKILL: 9,
  SIGPIPE: 13,
  SIGALRM: 14,
  SIGUSR1: 10,
  SIGUSR2: 12,
  SIGTERM: 15,
};

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function isDict(value: unknown): value is Dict {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function expandUser(value: string): string {
  if (value === "~") {
    return os.homedir();
  }
  if (value.startsWith("~/")) {
    return path.join(os.homedir(), value.slice(2));
  }
  return value;
}

/** Python `len(str)` counts Unicode code points; JS `.length` counts UTF-16 units. */
function cpLength(text: string): number {
  return Array.from(text).length;
}

function cpSlice(text: string, start: number, end?: number): string {
  return Array.from(text).slice(start, end).join("");
}

const FLOAT_RE = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** How long a hook-written conversation binding stays authoritative. */
const CONVERSATION_BINDING_TTL_SEC = 2 * 60 * 60;

/** Python `float(value)` / `datetime.fromisoformat(value)` dual parse. */
export function parseTimestamp(value: unknown): number | null {
  if (value === null || value === undefined || typeof value === "boolean") {
    return null;
  }
  if (typeof value === "number") {
    return value;
  }
  if (typeof value !== "string" || !value.trim()) {
    return null;
  }
  const trimmed = value.trim();
  if (FLOAT_RE.test(trimmed)) {
    return Number.parseFloat(trimmed);
  }
  return parseIsoTimestamp(trimmed);
}

/** Python `shlex.quote`. */
export function shellQuote(value: string): string {
  if (value === "") {
    return "''";
  }
  if (/^[A-Za-z0-9_@%+=:,./-]+$/.test(value)) {
    return value;
  }
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

function isoNow(epochSeconds: number): string {
  return new Date(Math.floor(epochSeconds * 1000)).toISOString().replace(/\.\d{3}Z$/, "+00:00");
}

function signalNumber(signal: string | null | undefined): number | null {
  if (!signal) {
    return null;
  }
  return SIGNAL_NUMBERS[signal] ?? null;
}

function toReturnCode(code: number | null | undefined, signal: string | null | undefined): number {
  if (code !== null && code !== undefined) {
    return code;
  }
  const number = signalNumber(signal);
  return number === null ? -1 : -number;
}

/** Create the state dir and stamp its package id when it is writable. */
export function ensureStateDir(stateDir: string): string {
  try {
    fs.mkdirSync(stateDir, { recursive: true });
    const marker = path.join(stateDir, ".package-id");
    let current: string | null = null;
    try {
      current = fs.readFileSync(marker, "utf8").trim();
    } catch {
      current = null;
    }
    if (current !== PACKAGE_ID) {
      fs.writeFileSync(marker, `${PACKAGE_ID}\n`, "utf8");
    }
  } catch {
    // Read-only state dirs (tests, shared mounts) must never abort startup.
  }
  return stateDir;
}

// ---------------------------------------------------------------------------
// State directory / granularity resolution
// ---------------------------------------------------------------------------

/** Resolve the persisted state directory honouring `PLUGIN_DATA > GEMINIRON_STATE_DIR`. */
export function resolveStateDir(env: Record<string, string | undefined> = process.env): string {
  for (const key of ["PLUGIN_DATA", "GEMINIRON_STATE_DIR"]) {
    const value = env[key];
    if (value && !value.includes("${")) {
      return safeRealpath(expandUser(value));
    }
  }
  return canonicalDefaultStateDir();
}

export function normalizeDelegationGranularity(value: unknown): string | null {
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (GRANULARITY_SET.has(normalized)) {
      return normalized;
    }
  }
  return null;
}

/** Resolve task-splitting granularity from env, plugin config, or state config. */
export function getDelegationGranularity(
  stateDir: string,
  options: { pluginRoot?: string; env?: Record<string, string | undefined> } = {},
): string {
  const env = options.env ?? process.env;
  // A malformed explicit value falls through to config, matching the reference
  // implementation's normalization behavior.
  const envValue = normalizeDelegationGranularity(env.GEMINIRON_GRANULARITY);
  if (envValue) {
    return envValue;
  }

  const pluginRoot = options.pluginRoot ?? PLUGIN_ROOT;
  const candidates = [path.join(pluginRoot, "config.json"), path.join(stateDir, "config.json")];
  const seen = new Set<string>();
  for (const configPath of candidates) {
    let resolved: string;
    try {
      resolved = safeRealpath(expandUser(configPath));
    } catch {
      continue;
    }
    if (seen.has(resolved)) {
      continue;
    }
    seen.add(resolved);
    let config: unknown;
    try {
      config = JSON.parse(fs.readFileSync(resolved, "utf8"));
    } catch {
      continue;
    }
    if (!isDict(config)) {
      continue;
    }
    const value = normalizeDelegationGranularity(config.delegation_granularity);
    if (value) {
      return value;
    }
  }
  return "balanced";
}

// ---------------------------------------------------------------------------
// cwd / project identity
// ---------------------------------------------------------------------------

/** Ensure the requested working directory exists and is not a sensitive root. */
export function validateCwd(cwdStr: unknown): string {
  if (!cwdStr || typeof cwdStr !== "string") {
    throw new Error("cwd must be a non-empty directory path.");
  }
  const resolved = safeRealpath(expandUser(cwdStr));
  let stat: fs.Stats;
  try {
    stat = fs.statSync(resolved);
  } catch {
    throw new Error(`cwd does not exist or is not a directory: ${resolved}`);
  }
  if (!stat.isDirectory()) {
    throw new Error(`cwd does not exist or is not a directory: ${resolved}`);
  }
  const blocked = new Set(BLOCKED_ROOTS.map((root) => safeRealpath(root)));
  const home = safeRealpath(os.homedir());
  if (blocked.has(resolved) || resolved === home) {
    throw new Error(`Refusing to run executor directly in protected root directory: ${resolved}`);
  }
  return resolved;
}

/** Return the main repository root when `cwd` lives inside a linked Git worktree. */
function gitCommonRepoRoot(cwd: string): string | null {
  let result: ReturnType<typeof spawnSync>;
  try {
    result = spawnSync("git", ["rev-parse", "--git-common-dir"], {
      cwd,
      encoding: "utf8",
      timeout: 10_000,
    });
  } catch {
    return null;
  }
  if (result.status !== 0) {
    return null;
  }
  const raw = String(result.stdout ?? "").trim();
  if (!raw) {
    return null;
  }
  let common = expandUser(raw);
  if (!path.isAbsolute(common)) {
    common = path.join(cwd, common);
  }
  try {
    common = safeRealpath(common);
  } catch {
    return null;
  }
  if (path.basename(common) === ".git") {
    try {
      if (fs.statSync(common).isDirectory()) {
        return path.dirname(common);
      }
    } catch {
      return null;
    }
  }
  return null;
}

/** Resolve the stable project root/name used to isolate Agent Flow project views. */
export function resolveProjectIdentity(
  cwdPath: string | null | undefined,
  worktreeInput?: Dict | null,
): [string, string] {
  const worktree = isDict(worktreeInput) ? worktreeInput : {};

  for (const key of ["repo_root", "repository_root"]) {
    const candidate = worktree[key];
    if (typeof candidate === "string" && candidate.trim()) {
      const root = safeRealpath(expandUser(candidate));
      return [root, path.basename(root) || root];
    }
  }

  const cwdText = cwdPath === null || cwdPath === undefined ? "" : String(cwdPath).trim();
  const raw = cwdText ? expandUser(cwdText) : process.cwd();
  if (cwdText && fs.existsSync(raw)) {
    let top: string | null = null;
    try {
      top = git_ops.getRepoRoot(raw);
    } catch {
      top = null;
    }
    if (top !== null) {
      const normalized = gitCommonRepoRoot(top);
      const rootPath = normalized ?? top;
      const root = safeRealpath(expandUser(rootPath));
      return [root, path.basename(root) || root];
    }
  }

  for (const key of ["repo_root", "repository_root", "original_cwd"]) {
    const candidate = worktree[key];
    if (typeof candidate === "string" && candidate.trim()) {
      const root = safeRealpath(expandUser(candidate));
      return [root, path.basename(root) || root];
    }
  }

  const root = safeRealpath(raw);
  return [root, path.basename(root) || root];
}

export function inferMode(role: string, mode?: string | null): string {
  if (mode) {
    if (!MODE_SET.has(mode)) {
      throw new Error(`Invalid mode '${mode}'. Expected one of ${JSON.stringify(VALID_MODES)}.`);
    }
    return mode;
  }
  return role === "explorer" || role === "reviewer" ? "read_only" : "workspace_write";
}

// ---------------------------------------------------------------------------
// CLI command construction
// ---------------------------------------------------------------------------

/** Construct the CLI command array and optional stdin payload for Claude Code or Codex. */
export function buildCliCommand(
  executor: string,
  prompt: string,
  effectiveCwd: string,
  mode: string,
  lastMsgPath: string,
  model?: string | null,
  resumeSessionId?: string | null,
  isGit = true,
): [string[], string | null] {
  if (executor === "claude") {
    const effectivePrompt = prompt.startsWith("-") ? `Task:\n${prompt}` : prompt;
    const cmd = ["claude", "-p", effectivePrompt, "--output-format", "stream-json", "--verbose"];
    if (resumeSessionId) {
      cmd.push("--resume", resumeSessionId);
    }
    if (model) {
      cmd.push("--model", model);
    }
    if (mode === "read_only") {
      cmd.push(
        "--permission-mode",
        "dontAsk",
        "--tools",
        "Read,Glob,Grep",
        "--allowedTools",
        "Read,Glob,Grep",
        "--disallowedTools",
        "Edit,Write,MultiEdit,NotebookEdit,Bash,WebFetch,WebSearch",
      );
    } else {
      cmd.push(
        "--permission-mode",
        "acceptEdits",
        "--allowedTools",
        "Read,Edit,Write,MultiEdit,Glob,Grep,Bash",
        "--disallowedTools",
        "Bash(rm -rf /*),Bash(rm -rf ~*),Bash(git push --force*),Bash(git reset --hard*)",
      );
    }
    return [cmd, null];
  }

  if (executor === "codex") {
    const sandbox = mode === "read_only" ? "read-only" : "workspace-write";
    let cmd: string[];
    if (resumeSessionId) {
      cmd = ["codex", "-a", "never", "exec", "resume", resumeSessionId, "--json", "-o", lastMsgPath];
    } else {
      cmd = [
        "codex",
        "-a",
        "never",
        "exec",
        "-C",
        effectiveCwd,
        "-s",
        sandbox,
        "--json",
        "-o",
        lastMsgPath,
      ];
    }
    if (!isGit) {
      cmd.push("--skip-git-repo-check");
    }
    if (model) {
      cmd.push("-m", model);
    }
    cmd.push("-");
    return [cmd, prompt];
  }

  throw new Error(`Unsupported executor '${executor}'. Expected one of ${JSON.stringify(VALID_EXECUTORS)}.`);
}

/** Actionable, product-facing error for a missing external executor CLI. */
export function missingExecutorMessage(executor: string): string {
  const label = executor === "claude" ? "Claude Code" : "Codex";
  const command = executor === "claude" ? "claude" : "codex";
  const install =
    executor === "claude"
      ? "npm install -g @anthropic-ai/claude-code"
      : "npm install -g @openai/codex";
  return (
    `Cannot start ${label} jobs because the \`${command}\` CLI was not found on PATH. ` +
    `Install it (for example: ${install}), then restart Antigravity. ` +
    "GeminIron's Context & Usage monitor and dashboard still work standalone without external CLIs."
  );
}

// ---------------------------------------------------------------------------
// Pure text / limit helpers
// ---------------------------------------------------------------------------

function truncateText(text: string, limit: number): [string, boolean] {
  if (cpLength(text) <= limit) {
    return [text, false];
  }
  return [
    cpSlice(text, 0, limit) + `\n... [truncated ${cpLength(text) - limit} chars; full output saved to log]`,
    true,
  ];
}

/** Extract session id + summary from a Claude Code stream log, writing last_message.md. */
export function extractClaudeResult(stdoutPath: string, lastMsgPath: string): [string | null, string] {
  let raw = "";
  try {
    raw = fs.readFileSync(stdoutPath, "utf8").trim();
  } catch {
    raw = "";
  }
  if (!raw) {
    return [null, ""];
  }

  const snapshot = stream_parser.parseText(raw);
  let sessionId: string | null = snapshot.session_id ?? null;
  let summary: string = snapshot.last_text || "";

  let whole: unknown;
  let parsedWhole = false;
  try {
    whole = JSON.parse(raw);
    parsedWhole = true;
  } catch {
    parsedWhole = false;
  }

  if (parsedWhole) {
    if (isDict(whole)) {
      sessionId = whole.session_id || whole.sessionId || sessionId;
      if (typeof whole.result === "string") {
        summary = whole.result;
      } else if (whole.error) {
        summary = String(whole.error);
      }
    }
  } else {
    const lines = raw.split(/\r?\n/);
    for (let i = lines.length - 1; i >= 0; i -= 1) {
      let event: unknown;
      try {
        event = JSON.parse(lines[i]);
      } catch {
        continue;
      }
      if (!isDict(event)) {
        continue;
      }
      if (typeof event.result === "string") {
        summary = event.result;
        sessionId = event.session_id || event.sessionId || sessionId;
        break;
      }
      if (typeof event.error === "string" && !summary) {
        summary = event.error;
      }
    }
  }

  if (!summary) {
    summary = raw;
  }
  if (summary) {
    fs.writeFileSync(lastMsgPath, summary, "utf8");
  }
  return [sessionId, summary];
}

/** Extract thread_id, last event label, and fallback text from Codex JSONL. */
export function scanCodexJsonl(stdoutPath: string): [string | null, string | null, string] {
  const snapshot = stream_parser.parseStdout(stdoutPath, "codex");
  return [
    snapshot.session_id ?? null,
    snapshot.last_event ?? null,
    snapshot.last_text ?? "",
  ];
}

function readTail(filePath: string, lines: number): string {
  let content: string;
  try {
    content = fs.readFileSync(filePath, "utf8");
  } catch {
    return "";
  }
  const split = content.split(/\r?\n/);
  if (split.length > 0 && split[split.length - 1] === "") {
    split.pop();
  }
  return split.slice(-lines).join("\n");
}

function fileSize(filePath: string): number {
  try {
    return fs.statSync(filePath).size;
  } catch {
    return 0;
  }
}

export function normalizeTimeout(value?: number | null): number {
  if (value === null || value === undefined) {
    return WALL_TIMEOUT_DEFAULT_SEC;
  }
  const seconds = coerceInt(value, "timeout_sec must be an integer number of seconds.");
  return Math.max(WALL_TIMEOUT_MIN_SEC, Math.min(seconds, WALL_TIMEOUT_MAX_SEC));
}

export function normalizeIdleTimeout(value?: number | null): number {
  if (value === null || value === undefined) {
    return IDLE_TIMEOUT_DEFAULT_SEC;
  }
  const seconds = coerceInt(value, "idle_timeout_sec must be an integer number of seconds.");
  if (seconds < 0) {
    throw new Error("idle_timeout_sec must be 0 or a positive number of seconds.");
  }
  if (seconds === 0) {
    return 0;
  }
  return Math.max(IDLE_TIMEOUT_MIN_SEC, Math.min(seconds, IDLE_TIMEOUT_MAX_SEC));
}

function coerceInt(value: unknown, message: string): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.trunc(value);
  }
  if (typeof value === "boolean") {
    return value ? 1 : 0;
  }
  if (typeof value === "string" && /^[+-]?\d+$/.test(value.trim())) {
    return Number.parseInt(value.trim(), 10);
  }
  throw new Error(message);
}

function idleState(status: string, idleSec: number): string | null {
  if (status !== "running") {
    return null;
  }
  if (idleSec >= IDLE_STATE_STALL_SEC) {
    return "stalled";
  }
  if (idleSec >= IDLE_STATE_WARN_SEC) {
    return "warn";
  }
  return "active";
}

export function vendor(executor?: string | null): string {
  return stream_parser.vendor(executor);
}

export function modelProvider(resolvedModel?: string | null, vendorName = "other"): string {
  return stream_parser.modelProvider(resolvedModel, vendorName);
}

/** Python positional wrapper around `stream_parser.orbState`. */
export function _orb_state(
  status: string | null | undefined,
  idle_state?: string | null,
  stage?: string | null,
  phase?: string | null,
  role?: string | null,
  loop_health?: string | null,
): string {
  return stream_parser.orbState(status, {
    idleState: idle_state ?? null,
    stage: stage ?? null,
    phase: phase ?? null,
    role: role ?? null,
    loopHealth: loop_health ?? null,
  });
}

/** Python positional wrapper around `stream_parser.orbStatusText`. */
export function _orb_status_text(
  orb_state: string,
  status?: string | null,
  idle_sec?: number | null,
  stage?: string | null,
  phase?: string | null,
  loop_health?: string | null,
): string {
  return stream_parser.orbStatusText(orb_state, {
    status: status ?? null,
    idleSec: idle_sec ?? null,
    stage: stage ?? null,
    phase: phase ?? null,
    loopHealth: loop_health ?? null,
  });
}

function clipText(text: string, limit: number): string {
  const trimmed = text.trim();
  if (cpLength(trimmed) <= limit) {
    return trimmed;
  }
  return cpSlice(trimmed, 0, Math.max(0, limit - 3)) + "...";
}

function conciseTitleFromPrompt(prompt: string): string {
  let text = prompt.replace(/^\s+/, "");
  if (text.startsWith("[Role:")) {
    const parts = text.split("\n\n");
    text = parts.length > 1 ? parts.slice(1).join("\n\n") : "";
  }
  for (const rawLine of text.split(/\r?\n/)) {
    let line = rawLine.trim();
    if (!line || line.startsWith("[Role:")) {
      continue;
    }
    line = line
      .replace(/^[#>\-*0-9. \t]+/, "")
      .replace(/`/g, "")
      .trim();
    if (line) {
      return clipText(line, 52);
    }
  }
  return "";
}

function jobTitle(meta: Dict): string {
  const explicit = meta.task_title;
  if (typeof explicit === "string" && explicit.trim()) {
    return explicit.trim();
  }

  let prompt = meta.prompt;
  if (typeof prompt !== "string" || !prompt.trim()) {
    const stdoutPath = meta.stdout_path;
    if (typeof stdoutPath === "string" && stdoutPath) {
      try {
        prompt = fs.readFileSync(path.join(path.dirname(stdoutPath), "prompt.txt"), "utf8");
      } catch {
        prompt = "";
      }
    } else {
      prompt = "";
    }
  }
  const label = conciseTitleFromPrompt(typeof prompt === "string" ? prompt : "");
  if (label) {
    return label;
  }

  const role = String(meta.role ?? "").trim().toLowerCase();
  return ROLE_TITLES[role] ?? "协作任务";
}

function safeDiffSummary(cwd: string, includeDiff = false, maxLines = 250): Dict {
  if (!fs.existsSync(cwd)) {
    return {
      is_git_repo: false,
      changed_files: [],
      changed_files_total: 0,
      diff_stat: "",
      message: "Working directory no longer exists",
    };
  }
  return git_ops.getDiffSummary(cwd, includeDiff, maxLines) as Dict;
}

// ---------------------------------------------------------------------------
// JobManager
// ---------------------------------------------------------------------------

export interface JobManagerOptions {
  /** Epoch-seconds clock injectable for tests. */
  now?: () => number;
  pluginRoot?: string;
  /** snake_case alias accepted for parity with Python kwargs. */
  plugin_root?: string;
  buildCliCommand?: typeof buildCliCommand;
  /** snake_case alias accepted for parity with Python kwargs. */
  build_cli_command?: typeof buildCliCommand;
  /** Environment used for state/granularity resolution and merged into children. */
  env?: Record<string, string | undefined>;
  /** Injectable capability probe for tests or embedding hosts. */
  probeCapabilities?: (options?: CapabilityProbeOptions) => EnvironmentCapabilities;
  /** Disables all state directory / metadata writes (used by read-only workbenches). */
  readOnly?: boolean;
}

export interface DispatchTaskOptions {
  executor: string;
  prompt: string;
  cwd: string;
  role?: string;
  mode?: string | null;
  useWorktree?: boolean;
  use_worktree?: boolean;
  timeoutSec?: number | null;
  timeout_sec?: number | null;
  model?: string | null;
  parentJobId?: string | null;
  parent_job_id?: string | null;
  resumeSessionId?: string | null;
  resume_session_id?: string | null;
  taskTitle?: string | null;
  task_title?: string | null;
  batchId?: string | null;
  batch_id?: string | null;
  phase?: string | null;
  dependsOn?: string[] | null;
  depends_on?: string[] | null;
  assignmentReason?: string | null;
  assignment_reason?: string | null;
  idleTimeoutSec?: number | null;
  idle_timeout_sec?: number | null;
  projectRoot?: string | null;
  project_root?: string | null;
  projectName?: string | null;
  project_name?: string | null;
  maxConsecutiveErrors?: number | null;
  max_consecutive_errors?: number | null;
  maxTurns?: number | null;
  max_turns?: number | null;
  allowedPaths?: string[] | null;
  allowed_paths?: string[] | null;
  originConversationId?: string | null;
  origin_conversation_id?: string | null;
}

export interface ResumeTaskOptions {
  jobId: string;
  job_id?: string;
  prompt: string;
  timeoutSec?: number | null;
  timeout_sec?: number | null;
  taskTitle?: string | null;
  task_title?: string | null;
  batchId?: string | null;
  batch_id?: string | null;
  phase?: string | null;
  idleTimeoutSec?: number | null;
  idle_timeout_sec?: number | null;
  maxConsecutiveErrors?: number | null;
  max_consecutive_errors?: number | null;
  maxTurns?: number | null;
  max_turns?: number | null;
  allowedPaths?: string[] | null;
  allowed_paths?: string[] | null;
  originConversationId?: string | null;
  origin_conversation_id?: string | null;
}

export interface DashboardOptions {
  limit?: number;
  selectedJobId?: string | null;
  selected_job_id?: string | null;
  batchId?: string | null;
  batch_id?: string | null;
  projectRoot?: string | null;
  project_root?: string | null;
}

export interface AppJobActionOptions {
  action: string;
  jobId?: string | null;
  job_id?: string | null;
  granularity?: string | null;
  includeDiff?: boolean;
  include_diff?: boolean;
  cleanup?: boolean;
  diffMaxLines?: number;
  diff_max_lines?: number;
  logTailLines?: number;
  log_tail_lines?: number;
  surface?: string;
  projectRoot?: string | null;
  project_root?: string | null;
  batchId?: string | null;
  batch_id?: string | null;
  selectedJobId?: string | null;
  selected_job_id?: string | null;
  limit?: number;
  window?: string | null;
  conversationId?: string | null;
  conversation_id?: string | null;
}

interface DoneEvent {
  promise: Promise<void>;
  resolve: () => void;
  done: boolean;
}

export class JobManager {
  readonly stateDir: string;
  readonly jobsDir: string;
  readonly worktreesDir: string;
  readonly activeContextPath: string;
  readonly conversationBindingPath: string;
  readonly pluginRoot: string;

  private readonly clock: () => number;
  private readonly cliBuilder: typeof buildCliCommand;
  private readonly usesDefaultCliBuilder: boolean;
  private readonly capabilityProbe: (options?: CapabilityProbeOptions) => EnvironmentCapabilities;
  private readonly env: Record<string, string | undefined>;
  readonly readOnly: boolean;
  private readonly procs = new Map<string, ChildProcess>();
  private readonly doneEvents = new Map<string, DoneEvent>();
  private readonly finalizing = new Set<string>();
  private cockpitStateBuilder: ((options: Dict) => Dict) | null = null;

  constructor(stateDir: string, options: JobManagerOptions = {}) {
    this.stateDir = safeRealpath(expandUser(stateDir));
    this.jobsDir = path.join(this.stateDir, "jobs");
    this.worktreesDir = path.join(this.stateDir, "worktrees");
    this.activeContextPath = path.join(this.stateDir, "active_context.json");
    this.conversationBindingPath = conversationBindingPath(this.stateDir);
    this.pluginRoot = options.pluginRoot ?? options.plugin_root ?? PLUGIN_ROOT;
    this.clock = options.now ?? (() => Date.now() / 1000);
    this.cliBuilder = options.buildCliCommand ?? options.build_cli_command ?? buildCliCommand;
    this.usesDefaultCliBuilder = !(options.buildCliCommand ?? options.build_cli_command);
    this.capabilityProbe = options.probeCapabilities ?? probeEnvironmentCapabilities;
    this.env = options.env ?? (process.env as Record<string, string | undefined>);
    this.readOnly = Boolean(options.readOnly);
    if (!this.readOnly) {
      ensureStateDir(this.stateDir);
      fs.mkdirSync(this.jobsDir, { recursive: true });
      fs.mkdirSync(this.worktreesDir, { recursive: true });
    }
  }

  /** Epoch-seconds clock (injectable). */
  now(): number {
    return this.clock();
  }

  /** Best-effort external CLI availability for the dashboard and dispatch. */
  capabilities(): EnvironmentCapabilities {
    return this.capabilityProbe({ env: this.env });
  }

  /**
   * Conversation that most recently invoked a GeminIron tool.
   *
   * Antigravity's MCP transport does not tell the server which conversation a
   * `tools/call` came from, but every PreToolUse hook payload carries
   * `conversationId`. The guard writes it here, so a dispatch can record where
   * to deliver the completion wake-up.
   */
  currentConversationId(): string | null {
    try {
      const raw = JSON.parse(fs.readFileSync(this.conversationBindingPath, "utf8"));
      if (!isDict(raw)) {
        return null;
      }
      const id = typeof raw.conversation_id === "string" ? raw.conversation_id.trim() : "";
      const at = typeof raw.at === "number" ? raw.at : 0;
      if (!id || !UUID_RE.test(id)) {
        return null;
      }
      // A stale binding from an abandoned session must not receive wake-ups.
      if (this.clock() - at > CONVERSATION_BINDING_TTL_SEC) {
        return null;
      }
      return id;
    } catch {
      return null;
    }
  }

  private childEnv(): NodeJS.ProcessEnv {
    if (this.env === process.env) {
      return process.env;
    }
    const merged: NodeJS.ProcessEnv = { ...process.env };
    for (const [key, value] of Object.entries(this.env)) {
      if (value === undefined) {
        delete merged[key];
      } else {
        merged[key] = value;
      }
    }
    return merged;
  }

  private metaPath(jobId: string): string {
    return path.join(this.jobsDir, jobId, "meta.json");
  }

  /** Return meta paths from this manager's state dir, newest names last. */
  private metaSources(): string[] {
    const sources: string[] = [];
    try {
      for (const name of fs.readdirSync(this.jobsDir).sort()) {
        const candidate = path.join(this.jobsDir, name, "meta.json");
        if (fs.existsSync(candidate)) {
          sources.push(candidate);
        }
      }
    } catch {
      // ignore
    }
    return sources;
  }

  _save_meta(meta: Dict): void {
    if (this.readOnly) {
      throw new Error("JobManager is in read-only mode.");
    }
    const withIdentity = this.ensureProjectIdentity(meta);
    const jobDir = path.join(this.jobsDir, String(withIdentity.job_id));
    fs.mkdirSync(jobDir, { recursive: true });
    const tmp = path.join(jobDir, "meta.json.tmp");
    fs.writeFileSync(tmp, JSON.stringify(withIdentity, null, 2), "utf8");
    fs.renameSync(tmp, path.join(jobDir, "meta.json"));
  }

  /** camelCase alias for the atomic meta writer. */
  saveMeta(meta: Dict): void {
    this._save_meta(meta);
  }

  loadMeta(jobId: string): Dict {
    const target = this.metaPath(jobId);
    if (!fs.existsSync(target)) {
      throw new Error(`Unknown job_id: ${jobId}`);
    }
    const meta = JSON.parse(fs.readFileSync(target, "utf8"));
    return this.ensureProjectIdentity(meta);
  }

  load_meta(jobId: string): Dict {
    return this.loadMeta(jobId);
  }

  private ensureProjectIdentity(meta: Dict): Dict {
    if (!isDict(meta)) {
      return meta;
    }
    const root = meta.project_root;
    const name = meta.project_name;
    if (typeof root === "string" && root.trim()) {
      if (typeof name !== "string" || !name.trim()) {
        meta.project_name = path.basename(root) || root;
      }
      return meta;
    }

    const cwdValue = meta.original_cwd || meta.effective_cwd || "";
    const worktree = isDict(meta.worktree) ? meta.worktree : {};
    const fallbackWorktree: Dict = { ...worktree };
    for (const key of ["repo_root", "repository_root", "original_cwd"]) {
      if (meta[key]) {
        if (fallbackWorktree[key] === undefined) {
          fallbackWorktree[key] = meta[key];
        }
      }
    }
    const [projectRoot, projectName] = resolveProjectIdentity(cwdValue, fallbackWorktree);
    meta.project_root = projectRoot;
    meta.project_name = projectName;
    return meta;
  }

  loadActiveContext(): Dict | null {
    let data: unknown;
    try {
      data = JSON.parse(fs.readFileSync(this.activeContextPath, "utf8"));
    } catch {
      return null;
    }
    if (!isDict(data)) {
      return null;
    }
    const root = data.project_root;
    if (typeof root !== "string" || !root.trim()) {
      return null;
    }
    const name = data.project_name;
    if (typeof name !== "string" || !name.trim()) {
      data.project_name = root === ALL_PROJECTS_ROOT ? ALL_PROJECTS_NAME : path.basename(root) || root;
    }
    return data;
  }

  load_active_context(): Dict | null {
    return this.loadActiveContext();
  }

  saveActiveContext(
    projectRoot: string | null | undefined,
    projectName?: string | null,
    batchId?: string | null,
  ): Dict | null {
    if (this.readOnly || !projectRoot) {
      return null;
    }
    const root = String(projectRoot);
    let name = projectName;
    if (!name) {
      name = root === ALL_PROJECTS_ROOT ? ALL_PROJECTS_NAME : path.basename(root) || root;
    }
    const payload = {
      project_root: root,
      project_name: name,
      batch_id: batchId ?? null,
      updated_at: this.clock(),
    };
    fs.mkdirSync(this.stateDir, { recursive: true });
    const tmp = path.join(this.stateDir, "active_context.json.tmp");
    fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), "utf8");
    fs.renameSync(tmp, this.activeContextPath);
    return payload;
  }

  save_active_context(
    projectRoot: string | null | undefined,
    projectName?: string | null,
    batchId?: string | null,
  ): Dict | null {
    return this.saveActiveContext(projectRoot, projectName, batchId);
  }

  /**
   * Atomically persist the task-splitting granularity into the state-dir
   * `config.json` while preserving unrelated keys (`cockpit_api`, etc.).
   * The value is re-read from disk after the rename so callers observe the
   * committed value even when env overrides mask it in the dashboard.
   */
  setDelegationGranularity(granularity: string): string {
    const normalized = normalizeDelegationGranularity(granularity);
    if (normalized === null) {
      throw new Error(
        `Invalid granularity '${String(granularity)}'. Expected one of ${JSON.stringify(
          VALID_DELEGATION_GRANULARITIES,
        )}.`,
      );
    }
    const configPath = path.join(this.stateDir, "config.json");
    let existing: Dict = {};
    try {
      const raw = JSON.parse(fs.readFileSync(configPath, "utf8"));
      if (isDict(raw)) {
        existing = raw;
      }
    } catch {
      existing = {};
    }
    const payload = { ...existing, delegation_granularity: normalized };
    fs.mkdirSync(this.stateDir, { recursive: true });
    const tempPath = path.join(
      this.stateDir,
      `.config.json.${process.pid}.${Date.now()}.${randomBytes(4).toString("hex")}.tmp`,
    );
    try {
      fs.writeFileSync(tempPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
      fs.renameSync(tempPath, configPath);
    } catch (error) {
      try {
        fs.unlinkSync(tempPath);
      } catch {
        // best-effort temp cleanup
      }
      throw error;
    }
    const committed = JSON.parse(fs.readFileSync(configPath, "utf8"));
    return normalizeDelegationGranularity(committed?.delegation_granularity) ?? normalized;
  }

  set_delegation_granularity(granularity: string): string {
    return this.setDelegationGranularity(granularity);
  }

  /** Register the cockpit payload builder to avoid a jobs -> bridge import cycle. */
  setCockpitStateBuilder(builder: ((options: Dict) => Dict) | null): void {
    this.cockpitStateBuilder = builder;
  }

  private buildCockpitState(options: Dict): Dict {
    if (this.cockpitStateBuilder === null) {
      throw new Error("Cockpit state builder is not configured.");
    }
    return this.cockpitStateBuilder(options);
  }

  private reconcileLiveness(meta: Dict): Dict {
    if (!isDict(meta) || meta.status !== "running") {
      return meta;
    }
    const jobId = meta.job_id;
    if (!jobId || this.procs.has(jobId) || this.finalizing.has(jobId)) {
      return meta;
    }
    const pid = meta.pid;
    if (!Number.isInteger(pid) || pid <= 0) {
      return meta;
    }
    if (isPidAlive(pid)) {
      return meta;
    }

    let latest: Dict;
    try {
      latest = this.loadMeta(jobId);
    } catch {
      latest = { ...meta };
    }
    if (latest.status !== "running") {
      return latest;
    }
    if (this.procs.has(jobId) || this.finalizing.has(jobId)) {
      return latest;
    }
    // The pid being gone is not proof of a crash: the worker can exit a moment
    // before `finalize` runs, and a stale `CLOCK_SKEW`-free exit would otherwise
    // be reported as `interrupted`. Ask the log first, and only decide once it
    // has stopped changing.
    const quietSec = logQuietSec(path.join(this.jobsDir, jobId), this.clock());
    if (quietSec !== null && quietSec < ORPHAN_LOG_SETTLE_SEC) {
      return latest;
    }
    const inferred = inferOutcomeFromLog(
      path.join(this.jobsDir, jobId),
      typeof latest.executor === "string" ? latest.executor : null,
      { persistSummary: !this.readOnly },
    );
    latest.status = "interrupted";
    if (inferred) {
      latest.status = inferred.status;
      latest.exit_code = inferred.exitCode;
    }
    if (!latest.finished_at) {
      latest.finished_at = this.clock();
    }
    if (!this.readOnly) {
      try {
        this._save_meta(latest);
      } catch {
        // best effort
      }
    }
    return latest;
  }

  _reconcile_liveness(meta: Dict): Dict {
    return this.reconcileLiveness(meta);
  }

  // -- dispatch ------------------------------------------------------------

  dispatchTask(options: DispatchTaskOptions): Dict;
  dispatchTask(
    executor: string,
    prompt: string,
    cwd: string,
    options?: Partial<Omit<DispatchTaskOptions, "executor" | "prompt" | "cwd">>,
  ): Dict;
  dispatchTask(
    arg: DispatchTaskOptions | string,
    promptArg?: string,
    cwdArg?: string,
    optionsArg?: Partial<Omit<DispatchTaskOptions, "executor" | "prompt" | "cwd">>,
  ): Dict {
    const opts: DispatchTaskOptions =
      typeof arg === "string"
        ? { ...(optionsArg ?? {}), executor: arg, prompt: promptArg ?? "", cwd: cwdArg ?? "" }
        : arg;

    const executor = opts.executor;
    const prompt = opts.prompt;
    const role = opts.role ?? "implementer";
    if (!EXECUTOR_SET.has(executor)) {
      throw new Error(`Invalid executor '${executor}'. Expected one of ${JSON.stringify(VALID_EXECUTORS)}.`);
    }
    if (!ROLE_SET.has(role)) {
      throw new Error(`Invalid role '${role}'. Expected one of ${JSON.stringify(VALID_ROLES)}.`);
    }
    const phase = opts.phase ?? null;
    if (phase !== null && !PHASE_SET.has(phase)) {
      throw new Error(`Invalid phase '${phase}'. Expected one of ${JSON.stringify(VALID_PHASES)}.`);
    }
    const resolvedMode = inferMode(role, opts.mode);
    const timeoutSec = normalizeTimeout(opts.timeoutSec ?? opts.timeout_sec);
    const idleTimeoutSec = normalizeIdleTimeout(opts.idleTimeoutSec ?? opts.idle_timeout_sec);
    const maxConsecutiveErrors = normalizeMaxConsecutiveErrors(
      opts.maxConsecutiveErrors ?? opts.max_consecutive_errors,
    );
    const maxTurns = normalizeMaxTurns(opts.maxTurns ?? opts.max_turns);
    const allowedPaths = normalizeAllowedPaths(opts.allowedPaths ?? opts.allowed_paths);
    const originConversationId =
      opts.originConversationId ?? opts.origin_conversation_id ?? null;
    const normalizedDependsOn = (opts.dependsOn ?? opts.depends_on ?? []).map((item) => String(item));
    const resumeSessionId = opts.resumeSessionId ?? opts.resume_session_id ?? null;
    const useWorktree = Boolean(opts.useWorktree ?? opts.use_worktree);
    const model = opts.model ?? null;
    const parentJobId = opts.parentJobId ?? opts.parent_job_id ?? null;
    const taskTitle = opts.taskTitle ?? opts.task_title ?? null;
    const batchId = opts.batchId ?? opts.batch_id ?? null;
    const assignmentReason = opts.assignmentReason ?? opts.assignment_reason ?? null;
    const projectRoot = opts.projectRoot ?? opts.project_root ?? null;
    const projectName = opts.projectName ?? opts.project_name ?? null;

    const baseCwd = validateCwd(opts.cwd);
    if (this.usesDefaultCliBuilder && !this.capabilities()[executor as "claude" | "codex"]) {
      throw new Error(missingExecutorMessage(executor));
    }
    const stamp = new Date(this.clock() * 1000);
    const hhmmss =
      String(stamp.getHours()).padStart(2, "0") +
      String(stamp.getMinutes()).padStart(2, "0") +
      String(stamp.getSeconds()).padStart(2, "0");
    const jobId = `${executor}-${hhmmss}-${randomBytes(3).toString("hex")}`;
    const jobDir = path.join(this.jobsDir, jobId);
    fs.mkdirSync(jobDir, { recursive: true });

    let worktreeInfo: Dict | null = null;
    let effectiveCwd = baseCwd;
    if (useWorktree && !resumeSessionId) {
      const branchName = `geminiron/${jobId}`;
      const wtRoot = path.join(this.worktreesDir, jobId);
      worktreeInfo = git_ops.createWorktree(baseCwd, wtRoot, branchName) as Dict;
      effectiveCwd = String(worktreeInfo.effective_cwd);
    }

    let resolvedRoot: string;
    let resolvedName: string;
    if (projectRoot) {
      resolvedRoot = safeRealpath(expandUser(projectRoot));
      resolvedName = projectName || path.basename(resolvedRoot) || resolvedRoot;
    } else {
      [resolvedRoot, resolvedName] = resolveProjectIdentity(baseCwd, worktreeInfo);
    }
    const isGit = git_ops.isGitRepo(effectiveCwd);
    const fullPrompt = resumeSessionId ? prompt : `${ROLE_PREAMBLES[role]}\n\n${prompt}`;

    const stdoutPath = path.join(jobDir, "stdout.log");
    const stderrPath = path.join(jobDir, "stderr.log");
    const lastMsgPath = path.join(jobDir, "last_message.md");
    fs.writeFileSync(path.join(jobDir, "prompt.txt"), fullPrompt, "utf8");

    const [cmd, stdinText] = this.cliBuilder(
      executor,
      fullPrompt,
      effectiveCwd,
      resolvedMode,
      lastMsgPath,
      model,
      resumeSessionId,
      isGit,
    );

    const meta: Dict = {
      job_id: jobId,
      parent_job_id: parentJobId,
      task_title: taskTitle,
      batch_id: batchId,
      phase,
      depends_on: normalizedDependsOn,
      assignment_reason: assignmentReason,
      executor,
      role,
      mode: resolvedMode,
      project_root: resolvedRoot,
      project_name: resolvedName,
      original_cwd: baseCwd,
      effective_cwd: effectiveCwd,
      worktree: worktreeInfo,
      worktree_status: worktreeInfo ? "isolated" : "none",
      timeout_sec: timeoutSec,
      idle_timeout_sec: idleTimeoutSec,
      timeout_reason: null,
      max_consecutive_errors: maxConsecutiveErrors,
      max_turns: maxTurns,
      allowed_paths: allowedPaths,
      origin_conversation_id: originConversationId,
      loop_health: "ok",
      loop_warning_reason: null,
      last_output_at: null,
      model,
      status: "running",
      created_at: this.clock(),
      finished_at: null,
      exit_code: null,
      session_id: resumeSessionId,
      stdout_path: stdoutPath,
      stderr_path: stderrPath,
      last_msg_path: lastMsgPath,
      command: cmd.slice(0, 4),
    };

    this._save_meta(meta);
    this.createDoneEvent(jobId);
    this.saveActiveContext(resolvedRoot, resolvedName, batchId);

    void this.spawnWorker(
      jobId,
      executor,
      cmd,
      stdinText,
      effectiveCwd,
      stdoutPath,
      stderrPath,
      lastMsgPath,
      timeoutSec,
      idleTimeoutSec === 0 ? null : idleTimeoutSec,
      maxConsecutiveErrors,
      maxTurns,
    );

    const resp: Dict = {
      job_id: jobId,
      status: "running",
      executor,
      role,
      mode: resolvedMode,
      effective_cwd: effectiveCwd,
      log_dir: jobDir,
      end_your_turn: true,
      next_step:
        "End this turn now. GeminIron wakes this conversation automatically when " +
        "the job reaches a terminal state; do not schedule, poll, or wait for progress.",
    };
    if (batchId) {
      resp.batch_id = batchId;
    }
    if (taskTitle) {
      resp.task_title = taskTitle;
    }
    if (worktreeInfo) {
      resp.worktree_root = worktreeInfo.worktree_root;
      resp.worktree_branch = worktreeInfo.branch;
      if (worktreeInfo.source_had_uncommitted_changes) {
        resp.warning =
          "Source repo has uncommitted changes; worktree started from HEAD without those uncommitted edits.";
      }
    }
    resp.worktree_status = meta.worktree_status;
    return resp;
  }

  dispatch_task(
    executor: string,
    prompt: string,
    cwd: string,
    options?: Partial<Omit<DispatchTaskOptions, "executor" | "prompt" | "cwd">>,
  ): Dict {
    return this.dispatchTask(executor, prompt, cwd, options);
  }

  private createDoneEvent(jobId: string): DoneEvent {
    let resolveFn!: () => void;
    const promise = new Promise<void>((resolve) => {
      resolveFn = resolve;
    });
    const event: DoneEvent = { promise, resolve: resolveFn, done: false };
    this.doneEvents.set(jobId, event);
    return event;
  }

  private completeDone(jobId: string): void {
    const event = this.doneEvents.get(jobId);
    if (event && !event.done) {
      event.done = true;
      event.resolve();
    }
  }

  // -- subprocess lifecycle ------------------------------------------------

  private async spawnWorker(
    jobId: string,
    executor: string,
    cmd: string[],
    stdinText: string | null,
    effectiveCwd: string,
    stdoutPath: string,
    stderrPath: string,
    lastMsgPath: string,
    timeoutSec: number,
    idleTimeoutSec: number | null,
    maxConsecutiveErrors: number,
    maxTurns: number,
  ): Promise<void> {
    let outFd: number;
    let errFd: number;
    try {
      outFd = fs.openSync(stdoutPath, "w");
      errFd = fs.openSync(stderrPath, "w");
    } catch {
      // Cannot even open logs: record a failed meta and bail.
      try {
        const meta = this.loadMeta(jobId);
        meta.status = "failed";
        meta.exit_code = 1;
        meta.finished_at = this.clock();
        this._save_meta(meta);
      } catch {
        // ignore
      }
      this.completeDone(jobId);
      return;
    }

    let exitCode = 1;
    let timedOut = false;
    let timeoutReason: string | null = null;
    let loopWarningReason: string | null = null;
    let child: ChildProcess | null = null;

    try {
      const spawnResult = await new Promise<
        { ok: true; child: ChildProcess } | { ok: false; error: NodeJS.ErrnoException }
      >((resolve) => {
        let settled = false;
        let childProcess: ChildProcess;
        try {
          childProcess = spawn(cmd[0], cmd.slice(1), {
            cwd: effectiveCwd,
            env: this.childEnv(),
            stdio: [stdinText !== null ? "pipe" : "ignore", outFd, errFd],
            detached: true,
          });
        } catch (error) {
          resolve({ ok: false, error: error as NodeJS.ErrnoException });
          return;
        }
        childProcess.once("spawn", () => {
          if (!settled) {
            settled = true;
            resolve({ ok: true, child: childProcess });
          }
        });
        childProcess.once("error", (error) => {
          if (!settled) {
            settled = true;
            resolve({ ok: false, error: error as NodeJS.ErrnoException });
          }
        });
      });

      if (!spawnResult.ok) {
        const message = spawnResult.error.code === "ENOENT"
          ? missingExecutorMessage(executor)
          : `Runner error: ${spawnResult.error.message}`;
        try {
          fs.writeSync(errFd, Buffer.from(`${message}\n`, "utf8"));
        } catch {
          // ignore
        }
        exitCode = spawnResult.error.code === "ENOENT" ? 127 : 1;
      } else {
        child = spawnResult.child;
        const pid = child.pid ?? -1;

        // Cancel-while-spawning race guard: cancel may have landed before the
        // process became visible.
        let shouldCancel = false;
        try {
          const latest = this.loadMeta(jobId);
          latest.pid = pid;
          this._save_meta(latest);
          shouldCancel = latest.status === "canceled";
        } catch {
          // ignore
        }
        this.procs.set(jobId, child);
        if (shouldCancel) {
          void this.terminateProcessGroup(child);
        }

        if (stdinText !== null && child.stdin) {
          child.stdin.on("error", () => {
            // BrokenPipe equivalent: cancellation can close stdin first.
          });
          try {
            child.stdin.write(stdinText, "utf8");
            child.stdin.end();
          } catch {
            // ignore
          }
        }

        let exitInfo: { code: number | null; signal: string | null } | null = null;
        let resolveExit!: () => void;
        const exitPromise = new Promise<void>((resolve) => {
          resolveExit = resolve;
        });
        child.once("exit", (code, signal) => {
          exitInfo = { code, signal };
          resolveExit();
        });
        if (child.exitCode !== null || child.signalCode !== null) {
          exitInfo = { code: child.exitCode, signal: child.signalCode };
          resolveExit();
        }

        const startedAt = this.clock();
        let lastGrowthAt = startedAt;
        let stdoutSize = fileSize(stdoutPath);
        let stderrSize = fileSize(stderrPath);
        let lastHeartbeatSaved = 0.0;
        let lastLoopCheck = 0.0;
        let signature: { size: number; mtimeNs: bigint } | null = null;

        while (true) {
          if (exitInfo) {
            exitCode = toReturnCode(exitInfo.code, exitInfo.signal);
            break;
          }

          const now = this.clock();
          const currentStdoutSize = fileSize(stdoutPath);
          const currentStderrSize = fileSize(stderrPath);
          if (currentStdoutSize !== stdoutSize || currentStderrSize !== stderrSize) {
            stdoutSize = currentStdoutSize;
            stderrSize = currentStderrSize;
            lastGrowthAt = now;
            if (now - lastHeartbeatSaved >= OUTPUT_HEARTBEAT_INTERVAL_SEC) {
              this.persistOutputHeartbeat(jobId);
              lastHeartbeatSaved = now;
            }
          }

          if (now - startedAt >= timeoutSec) {
            timedOut = true;
            timeoutReason = "wall_clock";
            break;
          }
          if (idleTimeoutSec !== null && now - lastGrowthAt >= idleTimeoutSec) {
            timedOut = true;
            timeoutReason = "idle";
            break;
          }

          if ((maxConsecutiveErrors > 0 || maxTurns > 0) && now - lastLoopCheck >= LOOP_CHECK_INTERVAL_SEC) {
            lastLoopCheck = now;
            let currentSignature: { size: number; mtimeNs: bigint } | null = signature;
            try {
              const stat = fs.statSync(stdoutPath, { bigint: true });
              currentSignature = { size: Number(stat.size), mtimeNs: stat.mtimeNs };
            } catch {
              currentSignature = signature;
            }
            if (
              currentSignature !== null &&
              (signature === null ||
                currentSignature.size !== signature.size ||
                currentSignature.mtimeNs !== signature.mtimeNs)
            ) {
              signature = currentSignature;
              const loopTelemetry = telemetry.readTelemetry(stdoutPath, executor);
              const consecutive = Math.trunc(Number(loopTelemetry.consecutive_errors || 0));
              const turns = Math.trunc(Number(loopTelemetry.turns || 0));
              if (maxConsecutiveErrors > 0 && consecutive >= maxConsecutiveErrors) {
                timeoutReason = "loop_guard";
                loopWarningReason =
                  `循环熔断：连续工具错误 ${consecutive} 次，达到上限 ` +
                  `${maxConsecutiveErrors} (loop guard: consecutive_errors=` +
                  `${consecutive}, max=${maxConsecutiveErrors})`;
              } else if (maxTurns > 0 && turns >= maxTurns) {
                timeoutReason = "loop_guard";
                loopWarningReason =
                  `循环熔断：轮次 ${turns} 达到上限 ${maxTurns} ` +
                  `(loop guard: turns=${turns}, max=${maxTurns})`;
              }
            }
            if (timeoutReason === "loop_guard") {
              timedOut = true;
              break;
            }
          }

          await Promise.race([delayMs(IDLE_POLL_INTERVAL_SEC * 1000), exitPromise]);
        }

        if (timedOut) {
          await this.terminateProcessGroup(child);
          exitCode = await this.waitForExit(child, 5000);
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      try {
        fs.writeSync(errFd, Buffer.from(`Runner error: ${message}\n`, "utf8"));
      } catch {
        // ignore
      }
      exitCode = 1;
    } finally {
      try {
        fs.closeSync(outFd);
      } catch {
        // ignore
      }
      try {
        fs.closeSync(errFd);
      } catch {
        // ignore
      }
    }

    this.finalizing.add(jobId);

    let parsedSessionId: string | null = null;
    try {
      if (fs.existsSync(stdoutPath)) {
        if (executor === "claude") {
          parsedSessionId = extractClaudeResult(stdoutPath, lastMsgPath)[0];
        } else {
          const [sessionId, , fallback] = scanCodexJsonl(stdoutPath);
          parsedSessionId = sessionId;
          if (!fs.existsSync(lastMsgPath) && fallback) {
            fs.writeFileSync(lastMsgPath, fallback, "utf8");
          }
        }
      }
    } catch {
      parsedSessionId = null;
    }

    let meta: Dict | null;
    try {
      meta = this.loadMeta(jobId);
    } catch {
      meta = null;
    }
    if (meta === null) {
      this.procs.delete(jobId);
      this.finalizing.delete(jobId);
      this.completeDone(jobId);
      return;
    }

    const finishedAt = this.clock();
    if (meta.status === "canceled") {
      meta.exit_code = exitCode;
      meta.finished_at = finishedAt;
    } else {
      meta.exit_code = exitCode;
      meta.finished_at = finishedAt;
      if (timedOut) {
        meta.status = "timed_out";
        meta.timeout_reason = timeoutReason ?? "wall_clock";
        if (timeoutReason === "loop_guard") {
          meta.status = "failed";
          meta.loop_health = "tripped";
          meta.loop_warning_reason = loopWarningReason;
        }
      } else if (exitCode === 0) {
        meta.status = "completed";
      } else {
        meta.status = "failed";
      }
    }

    if (parsedSessionId) {
      meta.session_id = parsedSessionId;
    }

    const analysis = telemetry.analyzeStdout(stdoutPath, executor);
    const tele = analysis.telemetry;
    meta.telemetry = tele;
    if (meta.loop_health !== "tripped") {
      const [health, reason] = telemetry.evaluateLoopHealth(tele, {
        status: meta.status,
        timeoutReason: meta.timeout_reason,
        persisted: null,
      });
      meta.loop_health = health;
      meta.loop_warning_reason = reason;
    } else if (!meta.loop_warning_reason) {
      meta.loop_warning_reason = loopWarningReason;
    }

    try {
      this._save_meta(meta);
    } catch {
      // best effort
    }
    this.procs.delete(jobId);
    this.finalizing.delete(jobId);
    this.completeDone(jobId);
  }

  private persistOutputHeartbeat(jobId: string): void {
    let latest: Dict;
    try {
      latest = this.loadMeta(jobId);
    } catch {
      return;
    }
    const stamp = isoNow(this.clock());
    latest.last_output_at = stamp;
    latest.heartbeat_at = stamp;
    try {
      this._save_meta(latest);
    } catch {
      // best effort
    }
  }

  private async terminateProcessGroup(child: ChildProcess): Promise<void> {
    if (!child.pid || child.pid <= 0) {
      return;
    }
    await terminatePidGroup(child.pid);
  }

  private async waitForExit(child: ChildProcess, timeoutMs: number): Promise<number> {
    const deadline = Date.now() + Math.max(0, timeoutMs);
    while (Date.now() < deadline) {
      if (child.exitCode !== null || child.signalCode !== null) {
        break;
      }
      await delayMs(50);
    }
    return toReturnCode(child.exitCode, child.signalCode);
  }

  // -- polling -------------------------------------------------------------

  async waitOrPoll(jobIds: string[], waitSeconds = 20): Promise<Dict[]> {
    const wait = Math.max(0, Math.min(Math.trunc(Number(waitSeconds)), 30));
    const deadline = this.clock() + wait;

    while (this.clock() < deadline) {
      const metas = jobIds.map((jobId) => this.reconcileLiveness(this.loadMeta(jobId)));
      const running = metas.filter((meta) => meta.status === "running").map((meta) => meta.job_id);
      if (running.length === 0) {
        break;
      }
      const finishedAny = running.some((jobId) => this.doneEvents.get(jobId)?.done === true);
      if (finishedAny) {
        break;
      }
      await delayMs(500);
    }

    const results: Dict[] = [];
    for (const jobId of jobIds) {
      const meta = this.reconcileLiveness(this.loadMeta(jobId));
      const elapsed = roundHalfEven((meta.finished_at || this.clock()) - meta.created_at, 1);
      const item: Dict = {
        job_id: jobId,
        executor: meta.executor,
        role: meta.role,
        status: meta.status,
        elapsed_sec: elapsed,
        exit_code: meta.exit_code ?? null,
        session_id: meta.session_id ?? null,
      };
      const stdoutPath = String(meta.stdout_path);
      const stderrPath = String(meta.stderr_path);
      const lastMsgPath = String(meta.last_msg_path);

      if (meta.status === "running") {
        const snapshot = stream_parser.parseStdout(stdoutPath, meta.executor);
        if (snapshot.session_id) {
          item.session_id = snapshot.session_id;
        }
        if (snapshot.last_event) {
          item.last_event = snapshot.last_event;
        }
        if (snapshot.current_step) {
          item.current_step = snapshot.current_step;
        }
        item.steps_total = snapshot.steps_total;
        const errTail = readTail(stderrPath, 5);
        if (errTail) {
          item.stderr_tail = errTail;
        }
      } else {
        let summaryText = "";
        if (fs.existsSync(lastMsgPath)) {
          summaryText = fs.readFileSync(lastMsgPath, "utf8").trim();
        } else if (meta.executor === "claude") {
          [, summaryText] = extractClaudeResult(stdoutPath, lastMsgPath);
        }
        if (!summaryText) {
          summaryText = readTail(stderrPath, 25) || readTail(stdoutPath, 25);
        }
        const [summary, truncated] = truncateText(summaryText, 2400);
        item.summary = summary;
        if (truncated) {
          item.summary_truncated = true;
        }

        const diffInfo = safeDiffSummary(String(meta.effective_cwd), false);
        if (diffInfo.is_git_repo) {
          item.changed_files = diffInfo.changed_files ?? [];
          item.diff_stat = diffInfo.diff_stat ?? "";
        }
      }

      results.push(item);
    }
    return results;
  }

  wait_or_poll(jobIds: string[], waitSeconds = 20): Promise<Dict[]> {
    return this.waitOrPoll(jobIds, waitSeconds);
  }

  // -- resume --------------------------------------------------------------

  resumeTask(options: ResumeTaskOptions): Dict;
  resumeTask(
    jobId: string,
    prompt: string,
    options?: Partial<Omit<ResumeTaskOptions, "jobId" | "prompt">>,
  ): Dict;
  resumeTask(
    arg: ResumeTaskOptions | string,
    promptArg?: string,
    optionsArg?: Partial<Omit<ResumeTaskOptions, "jobId" | "prompt">>,
  ): Dict {
    const opts: ResumeTaskOptions =
      typeof arg === "string"
        ? { ...(optionsArg ?? {}), jobId: arg, prompt: promptArg ?? "" }
        : arg;

    const jobId = opts.jobId ?? opts.job_id ?? "";
    const prev = this.loadMeta(jobId);
    if (prev.status === "running") {
      throw new Error(`Job ${jobId} is still running; wait for completion or cancel before resuming.`);
    }
    const sessionId = prev.session_id;
    if (!sessionId) {
      throw new Error(`Job ${jobId} has no recorded session_id; cannot resume.`);
    }

    const effCwd = String(prev.effective_cwd);
    if (!fs.existsSync(effCwd)) {
      throw new Error(`Job working directory no longer exists: ${effCwd}`);
    }

    const batchId =
      (opts.batchId ?? opts.batch_id) != null
        ? (opts.batchId ?? opts.batch_id)
        : prev.batch_id ?? null;
    const taskTitle =
      (opts.taskTitle ?? opts.task_title) != null
        ? (opts.taskTitle ?? opts.task_title)
        : prev.task_title ?? null;
    const phase =
      (opts.phase ?? null) != null ? opts.phase : prev.phase ?? null;
    const maxConsecutiveErrors =
      (opts.maxConsecutiveErrors ?? opts.max_consecutive_errors) != null
        ? (opts.maxConsecutiveErrors ?? opts.max_consecutive_errors)
        : prev.max_consecutive_errors ?? null;
    const maxTurns =
      (opts.maxTurns ?? opts.max_turns) != null
        ? (opts.maxTurns ?? opts.max_turns)
        : prev.max_turns ?? null;
    const allowedPaths =
      (opts.allowedPaths ?? opts.allowed_paths) != null
        ? (opts.allowedPaths ?? opts.allowed_paths)
        : prev.allowed_paths ?? null;

    return this.dispatchTask({
      executor: prev.executor,
      prompt: opts.prompt,
      cwd: effCwd,
      role: prev.role,
      mode: prev.mode,
      useWorktree: false,
      timeoutSec: opts.timeoutSec ?? opts.timeout_sec,
      model: prev.model ?? null,
      parentJobId: jobId,
      resumeSessionId: sessionId,
      batchId,
      taskTitle,
      phase,
      idleTimeoutSec: opts.idleTimeoutSec ?? opts.idle_timeout_sec,
      projectRoot: prev.project_root ?? null,
      projectName: prev.project_name ?? null,
      maxConsecutiveErrors,
      maxTurns,
      allowedPaths,
      originConversationId:
        opts.originConversationId ??
        opts.origin_conversation_id ??
        this.currentConversationId() ??
        prev.origin_conversation_id ??
        null,
    });
  }

  resume_task(
    jobId: string,
    prompt: string,
    options?: Partial<Omit<ResumeTaskOptions, "jobId" | "prompt">>,
  ): Dict {
    return this.resumeTask(jobId, prompt, options);
  }

  // -- meta loading / chain info ------------------------------------------

  private loadAllMetas(): Dict[] {
    const metas: Dict[] = [];
    const seen = new Set<string>();
    for (const source of this.metaSources()) {
      let raw: unknown;
      try {
        raw = JSON.parse(fs.readFileSync(source, "utf8"));
      } catch {
        continue;
      }
      if (!isDict(raw) || !raw.job_id) {
        continue;
      }
      const jobId = String(raw.job_id);
      if (seen.has(jobId)) {
        continue;
      }
      seen.add(jobId);
      const hadIdentity = typeof raw.project_root === "string" && Boolean(raw.project_root);
      const meta = this.ensureProjectIdentity(raw);
      if (!hadIdentity && !this.readOnly) {
        try {
          this._save_meta(meta);
        } catch {
          // ignore
        }
      }
      metas.push(this.reconcileLiveness(meta));
    }
    metas.sort((a, b) => Number(b.created_at || 0) - Number(a.created_at || 0));
    return metas;
  }

  _load_all_metas(): Dict[] {
    return this.loadAllMetas();
  }

  private static jobChainInfo(metas: Dict[]): Record<string, Dict> {
    const byId = new Map<string, Dict>();
    for (const meta of metas) {
      if (meta.job_id) {
        byId.set(meta.job_id, meta);
      }
    }
    const roots: Record<string, string> = {};
    const depths: Record<string, number> = {};
    for (const jobId of byId.keys()) {
      const chain: string[] = [];
      const seen = new Set<string>();
      let current: string | null = jobId;
      while (current && !seen.has(current)) {
        seen.add(current);
        chain.push(current);
        const parent: unknown = byId.get(current)?.parent_job_id;
        current = typeof parent === "string" && byId.has(parent) ? parent : null;
      }
      chain.reverse();
      roots[jobId] = chain[0];
      depths[jobId] = chain.length - 1;
    }

    const counts = new Map<string, number>();
    for (const root of Object.values(roots)) {
      counts.set(root, (counts.get(root) ?? 0) + 1);
    }
    const info: Record<string, Dict> = {};
    for (const [jobId, rootJobId] of Object.entries(roots)) {
      info[jobId] = {
        root_job_id: rootJobId,
        attempt_index: depths[jobId],
        attempt_count: counts.get(rootJobId) ?? 0,
      };
    }
    return info;
  }

  _job_chain_info(metas: Dict[]): Record<string, Dict> {
    return JobManager.jobChainInfo(metas);
  }

  // -- dashboard job projection -------------------------------------------

  _dashboardJob(
    metaInput: Dict,
    options: {
      rootJobId?: string | null;
      attemptIndex?: number | null;
      attemptCount?: number | null;
      peers?: Dict[] | null;
    } = {},
  ): Dict {
    let meta = this.ensureProjectIdentity(metaInput);
    meta = this.reconcileLiveness(meta);
    let rootJobId = options.rootJobId;
    let attemptIndex = options.attemptIndex;
    let attemptCount = options.attemptCount;
    if (rootJobId === undefined || rootJobId === null || attemptIndex === undefined || attemptIndex === null || attemptCount === undefined || attemptCount === null) {
      const chainInfo = JobManager.jobChainInfo(this.loadAllMetas())[String(meta.job_id ?? "")];
      if (chainInfo) {
        rootJobId = rootJobId ?? chainInfo.root_job_id;
        attemptIndex = attemptIndex === undefined || attemptIndex === null ? chainInfo.attempt_index : attemptIndex;
        attemptCount = attemptCount === undefined || attemptCount === null ? chainInfo.attempt_count : attemptCount;
      }
    }

    const stdoutPath = String(meta.stdout_path);
    const stderrPath = String(meta.stderr_path);
    const lastMsgPath = String(meta.last_msg_path);
    const analysis = telemetry.analyzeStdout(stdoutPath, meta.executor ?? null);
    const tele = { ...analysis.telemetry };
    const [loopHealthRaw, loopWarningRaw] = telemetry.evaluateLoopHealth(tele, {
      status: meta.status ?? null,
      timeoutReason: meta.timeout_reason ?? null,
      persisted: meta.loop_health ?? null,
    });
    const loopHealth = loopHealthRaw;
    let loopWarningReason = loopWarningRaw;
    if (meta.loop_health === "tripped") {
      loopWarningReason = meta.loop_warning_reason || loopWarningReason;
    }

    const snapshot = stream_parser.parseStdout(stdoutPath, meta.executor ?? null);
    const activity = stream_parser.summarizeActivity(
      String(meta.status ?? ""),
      snapshot.steps,
      snapshot.last_event,
    );

    const stepTimestamps: number[] = [];
    for (const step of snapshot.steps) {
      if (isDict(step) && typeof step.timestamp === "number") {
        stepTimestamps.push(step.timestamp);
      }
    }
    const activityTimestamps = [...stepTimestamps];
    if (activityTimestamps.length === 0) {
      for (const activityPath of [stdoutPath, stderrPath, lastMsgPath]) {
        try {
          activityTimestamps.push(fs.statSync(activityPath).mtimeMs / 1000);
        } catch {
          continue;
        }
      }
    }
    for (const heartbeatKey of ["last_output_at", "heartbeat_at", "created_at"]) {
      const parsed = parseTimestamp(meta[heartbeatKey]);
      if (parsed !== null) {
        activityTimestamps.push(parsed);
      }
    }
    const lastActivityAt = activityTimestamps.length
      ? Math.max(...activityTimestamps)
      : Number(meta.created_at || this.clock());

    const status = String(meta.status ?? "").trim().toLowerCase();
    const idleSec = status === "running" ? roundHalfEven(Math.max(0, this.clock() - lastActivityAt), 1) : 0.0;
    const currentIdleState = idleState(status, idleSec);
    const vendorName = vendor(meta.executor ?? null);
    let resolvedModel = stream_parser.normalizeModelName(meta.model ?? null);
    if (!resolvedModel) {
      resolvedModel = stream_parser.extractModel(stdoutPath, meta.executor ?? null);
    }
    const provider = modelProvider(resolvedModel, vendorName);
    const orb = _orb_state(
      status,
      currentIdleState,
      activity.stage,
      meta.phase ?? null,
      meta.role ?? null,
      loopHealth,
    );
    const orbText = _orb_status_text(
      orb,
      status,
      idleSec,
      activity.stage,
      meta.phase ?? null,
      loopHealth,
    );

    const worktree = isDict(meta.worktree) ? meta.worktree : {};
    let worktreeStatus = meta.worktree_status;
    if (!worktreeStatus) {
      worktreeStatus = Object.keys(worktree).length > 0 ? "isolated" : "none";
    }

    let changedFiles: string[] = [];
    let changedFilesCount = 0;
    let diffStat = "";
    if (meta.mode === "workspace_write" || (isDict(meta.worktree) && Object.keys(meta.worktree).length > 0)) {
      const diffInfo = safeDiffSummary(String(meta.effective_cwd), false);
      if (diffInfo.is_git_repo) {
        changedFiles = diffInfo.changed_files ?? [];
        changedFilesCount = diffInfo.changed_files_total ?? changedFiles.length;
        diffStat = diffInfo.diff_stat ?? "";
      }
    }

    let summaryPreview = snapshot.last_text || "";
    if (!summaryPreview && fs.existsSync(lastMsgPath)) {
      summaryPreview = fs.readFileSync(lastMsgPath, "utf8").trim();
    }

    const finishedAt = meta.finished_at ?? null;
    const elapsed = roundHalfEven((Number(finishedAt) || this.clock()) - Number(meta.created_at ?? this.clock()), 1);

    const diffScope = telemetry.buildDiffScope(changedFiles, changedFilesCount, diffStat, meta.allowed_paths ?? null);
    const checks = telemetry.buildChecks(analysis.checks, summaryPreview);
    const review = telemetry.computeReview(meta, options.peers ?? []);
    const verification = telemetry.buildVerification({
      checks,
      diffScope,
      review,
      status: meta.status ?? null,
      role: meta.role ?? null,
      mode: meta.mode ?? null,
      loopHealth,
    });

    return {
      job_id: meta.job_id,
      task_title: jobTitle(meta),
      project_root: meta.project_root ?? null,
      project_name: meta.project_name ?? null,
      batch_id: meta.batch_id ?? null,
      phase: meta.phase ?? null,
      depends_on: meta.depends_on ?? [],
      parent_job_id: meta.parent_job_id ?? null,
      root_job_id: rootJobId || meta.job_id,
      attempt_index: attemptIndex === undefined || attemptIndex === null ? 0 : attemptIndex,
      attempt_count: attemptCount === undefined || attemptCount === null ? 1 : attemptCount,
      assignment_reason: meta.assignment_reason ?? null,
      executor: meta.executor ?? null,
      role: meta.role ?? null,
      mode: meta.mode ?? null,
      model: meta.model ?? null,
      vendor: vendorName,
      resolved_model: resolvedModel,
      model_provider: provider,
      status: meta.status ?? null,
      stage: activity.stage,
      activity_label: activity.activity_label,
      stage_progress: activity.stage_progress,
      orb_state: orb,
      orb_status_text: orbText,
      last_activity_at: lastActivityAt,
      idle_sec: idleSec,
      idle_state: currentIdleState,
      timeout_sec: meta.timeout_sec ?? null,
      idle_timeout_sec: meta.idle_timeout_sec ?? null,
      timeout_reason: meta.timeout_reason ?? null,
      max_consecutive_errors: meta.max_consecutive_errors ?? null,
      max_turns: meta.max_turns ?? null,
      allowed_paths: meta.allowed_paths ?? [],
      loop_health: loopHealth,
      loop_warning_reason: loopWarningReason,
      telemetry: tele,
      verification,
      last_output_at: meta.last_output_at ?? null,
      created_at: meta.created_at ?? null,
      finished_at: finishedAt,
      elapsed_sec: elapsed,
      exit_code: meta.exit_code ?? null,
      session_id: snapshot.session_id || meta.session_id || null,
      original_cwd: meta.original_cwd ?? null,
      effective_cwd: meta.effective_cwd ?? null,
      use_worktree: Object.keys(worktree).length > 0,
      worktree_branch: worktree.branch ?? null,
      worktree_status: worktreeStatus,
      changed_files: changedFiles,
      changed_files_count: changedFilesCount,
      diff_stat: diffStat,
      current_step: snapshot.steps.length ? snapshot.steps[snapshot.steps.length - 1] : null,
      steps_total: snapshot.steps_total ?? 0,
      steps: snapshot.steps ?? [],
      summary_preview: clipText(summaryPreview, 600),
      stderr_tail: readTail(stderrPath, 5),
    };
  }

  _dashboard_job(
    metaInput: Dict,
    rootJobId?: string | null,
    attemptIndex?: number | null,
    attemptCount?: number | null,
    peers?: Dict[] | null,
  ): Dict {
    return this._dashboardJob(metaInput, { rootJobId, attemptIndex, attemptCount, peers });
  }

  private static dashboardBatches(jobs: Dict[]): Dict[] {
    const grouped = new Map<string, Dict[]>();
    for (const job of jobs) {
      const batchId = job.batch_id;
      if (batchId) {
        const key = String(batchId);
        const list = grouped.get(key) ?? [];
        list.push(job);
        grouped.set(key, list);
      }
    }

    const batches: Dict[] = [];
    for (const [batchId, batchJobs] of grouped) {
      const titleCounts = new Map<string, number>();
      for (const job of batchJobs) {
        if (job.task_title) {
          const key = String(job.task_title);
          titleCounts.set(key, (titleCounts.get(key) ?? 0) + 1);
        }
      }
      let title = batchId;
      let best = -1;
      for (const [candidate, count] of titleCounts) {
        if (count > best) {
          best = count;
          title = candidate;
        }
      }
      const phases = Array.from(
        new Set(batchJobs.filter((job) => job.phase).map((job) => String(job.phase))),
      ).sort();
      const createdValues = batchJobs
        .filter((job) => job.created_at)
        .map((job) => job.created_at as number);
      const updatedValues = batchJobs
        .map((job) => job.finished_at || job.created_at)
        .filter((value) => value);
      batches.push({
        batch_id: batchId,
        title,
        created_at: createdValues.length ? Math.min(...createdValues) : null,
        updated_at: updatedValues.length ? Math.max(...updatedValues) : null,
        running: batchJobs.filter((job) => job.status === "running").length,
        completed: batchJobs.filter((job) => job.status === "completed").length,
        failed: batchJobs.filter((job) => job.status === "failed").length,
        job_ids: batchJobs.map((job) => job.job_id),
        phases,
      });
    }
    batches.sort((a, b) => Number(b.created_at || 0) - Number(a.created_at || 0));
    return batches;
  }

  private static coerceProjectRoot(projectRoot: string | null | undefined): string | null {
    if (projectRoot === null || projectRoot === undefined) {
      return null;
    }
    const raw = String(projectRoot).trim();
    if (!raw) {
      return null;
    }
    if (raw === ALL_PROJECTS_ROOT) {
      return ALL_PROJECTS_ROOT;
    }
    return safeRealpath(expandUser(raw));
  }

  private normalizeProjectRoot(projectRoot: string | null | undefined): string | null {
    const cleaned = JobManager.coerceProjectRoot(projectRoot);
    if (cleaned === null || cleaned === ALL_PROJECTS_ROOT) {
      return cleaned;
    }
    const [root] = resolveProjectIdentity(cleaned);
    return root;
  }

  private static projectsWithRunningJobs(metas: Dict[]): Map<string, Dict[]> {
    const grouped = new Map<string, Dict[]>();
    for (const meta of metas) {
      if (String(meta.status ?? "").trim().toLowerCase() !== "running") {
        continue;
      }
      const root = JobManager.coerceProjectRoot(meta.project_root);
      if (root === null || root === ALL_PROJECTS_ROOT) {
        continue;
      }
      const list = grouped.get(root) ?? [];
      list.push(meta);
      grouped.set(root, list);
    }
    return grouped;
  }

  private static projectActivityStamp(metas: Dict[]): number {
    const stamps: number[] = [];
    for (const meta of metas) {
      for (const key of ["finished_at", "created_at"]) {
        const value = meta[key];
        if (typeof value === "number") {
          stamps.push(value);
        }
      }
    }
    return stamps.length ? Math.max(...stamps) : 0.0;
  }

  private resolveDashboardProject(
    projectRoot: string | null | undefined,
    metas: Dict[],
  ): [string | null, string | null] {
    const normalized = this.normalizeProjectRoot(projectRoot);
    if (normalized === ALL_PROJECTS_ROOT) {
      return [ALL_PROJECTS_ROOT, ALL_PROJECTS_NAME];
    }
    if (normalized !== null) {
      return [normalized, path.basename(normalized) || normalized];
    }

    const context = this.loadActiveContext();
    if (context !== null) {
      const root = JobManager.coerceProjectRoot(context.project_root);
      const contextUsable = root !== null && (root === ALL_PROJECTS_ROOT || fs.existsSync(root));
      if (contextUsable && root !== null) {
        if (root === ALL_PROJECTS_ROOT) {
          return [ALL_PROJECTS_ROOT, ALL_PROJECTS_NAME];
        }
        const name = context.project_name || path.basename(root) || root;
        const running = JobManager.projectsWithRunningJobs(metas);
        if (!running.has(root) && running.size > 0) {
          let liveRoot: string | null = null;
          let liveMetas: Dict[] = [];
          let bestKey: [number, number] = [-1, -1];
          for (const [candidateRoot, candidateMetas] of running) {
            const key: [number, number] = [
              candidateMetas.length,
              JobManager.projectActivityStamp(candidateMetas),
            ];
            if (
              liveRoot === null ||
              key[0] > bestKey[0] ||
              (key[0] === bestKey[0] && key[1] > bestKey[1])
            ) {
              liveRoot = candidateRoot;
              liveMetas = candidateMetas;
              bestKey = key;
            }
          }
          if (liveRoot !== null) {
            const liveName = liveMetas.find((meta) => meta.project_name)?.project_name ?? null;
            return [liveRoot, liveName || path.basename(liveRoot) || liveRoot];
          }
        }
        return [root, name];
      }
    }

    if (metas.length === 0) {
      return [null, null];
    }

    let latest = metas[0];
    let bestKey: [number, number] = [-1, -1];
    for (const meta of metas) {
      const isRunning = meta.status === "running" ? 1 : 0;
      let stamp = meta.finished_at || meta.created_at || 0;
      const numeric = Number(stamp);
      stamp = Number.isNaN(numeric) ? 0.0 : numeric;
      const key: [number, number] = [isRunning, stamp];
      if (key[0] > bestKey[0] || (key[0] === bestKey[0] && key[1] > bestKey[1])) {
        bestKey = key;
        latest = meta;
      }
    }
    const root = JobManager.coerceProjectRoot(latest.project_root);
    if (root === null) {
      return [null, null];
    }
    if (root === ALL_PROJECTS_ROOT) {
      return [ALL_PROJECTS_ROOT, ALL_PROJECTS_NAME];
    }
    const name = latest.project_name || path.basename(root) || root;
    return [root, name];
  }

  private dashboardProjects(metas: Dict[], activeProject: Dict): Dict[] {
    const grouped = new Map<string, Dict[]>();
    for (const meta of metas) {
      const root = JobManager.coerceProjectRoot(meta.project_root);
      if (root === null || root === ALL_PROJECTS_ROOT) {
        continue;
      }
      const list = grouped.get(root) ?? [];
      list.push(meta);
      grouped.set(root, list);
    }

    const activeRoot = activeProject.project_root;
    if (typeof activeRoot === "string" && activeRoot && activeRoot !== ALL_PROJECTS_ROOT && !grouped.has(activeRoot)) {
      grouped.set(activeRoot, []);
    }

    const projects: Dict[] = [];
    for (const [root, projectMetas] of grouped) {
      const running = projectMetas.filter((meta) => meta.status === "running").length;
      const timestamps: number[] = [];
      for (const meta of projectMetas) {
        const stamp = meta.finished_at || meta.created_at;
        if (typeof stamp === "number") {
          timestamps.push(stamp);
        }
      }
      const name = root === activeRoot
        ? activeProject.project_name
        : projectMetas.find((meta) => meta.project_name)?.project_name ?? null;
      projects.push({
        project_root: root,
        project_name: name || path.basename(root) || root,
        running,
        total: projectMetas.length,
        updated_at: timestamps.length ? Math.max(...timestamps) : null,
      });
    }

    projects.sort((a, b) => {
      const aKey = [a.running > 0 ? 1 : 0, Number(a.updated_at || 0.0)];
      const bKey = [b.running > 0 ? 1 : 0, Number(b.updated_at || 0.0)];
      if (aKey[0] !== bKey[0]) {
        return bKey[0] - aKey[0];
      }
      return bKey[1] - aKey[1];
    });
    return projects;
  }

  private static latestBatchId(metas: Dict[]): string | null {
    let bestBatch: string | null = null;
    let bestKey: [number, number] | null = null;
    for (const meta of metas) {
      const batch = meta.batch_id;
      if (typeof batch !== "string" || !batch.trim()) {
        continue;
      }
      let created = Number(meta.created_at || 0.0);
      if (Number.isNaN(created)) {
        created = 0.0;
      }
      const key: [number, number] = [meta.status === "running" ? 1 : 0, created];
      if (
        bestKey === null ||
        key[0] > bestKey[0] ||
        (key[0] === bestKey[0] && key[1] > bestKey[1])
      ) {
        bestKey = key;
        bestBatch = batch;
      }
    }
    return bestBatch;
  }

  // -- dashboard -----------------------------------------------------------

  getDashboardState(options?: DashboardOptions | number, selectedJobIdArg?: string | null, batchIdArg?: string | null, projectRootArg?: string | null): Dict {
    let optionsObj: DashboardOptions;
    if (typeof options === "number" || options === undefined) {
      optionsObj = {
        limit: typeof options === "number" ? options : undefined,
        selectedJobId: selectedJobIdArg ?? null,
        batchId: batchIdArg ?? null,
        projectRoot: projectRootArg ?? null,
      };
    } else {
      optionsObj = options;
    }

    const selectedJobIdOpt = optionsObj.selectedJobId ?? optionsObj.selected_job_id ?? null;
    const batchIdOpt = optionsObj.batchId ?? optionsObj.batch_id ?? null;
    const projectRootOpt = optionsObj.projectRoot ?? optionsObj.project_root ?? null;
    const limit = Math.max(1, Math.min(Math.trunc(Number(optionsObj.limit ?? 40)), 200));
    const baseMetasAll = this.loadAllMetas();
    const unfilteredMetas = baseMetasAll;
    let baseMetas = baseMetasAll;
    const [resolvedRoot, resolvedName] = this.resolveDashboardProject(projectRootOpt, baseMetasAll);
    const activeProject = { project_root: resolvedRoot, project_name: resolvedName };
    if (resolvedRoot !== null && resolvedRoot !== ALL_PROJECTS_ROOT) {
      baseMetas = baseMetas.filter(
        (meta) => JobManager.coerceProjectRoot(meta.project_root) === resolvedRoot,
      );
    }
    let allMetas = baseMetas;
    const batchScope = batchIdOpt === ALL_BATCHES ? "all" : "batch";
    let focusBatchId: string | null = batchScope === "batch" ? batchIdOpt : null;
    if (batchScope === "batch") {
      if (!focusBatchId && resolvedRoot !== ALL_PROJECTS_ROOT) {
        focusBatchId = JobManager.latestBatchId(baseMetas);
      }
      if (focusBatchId) {
        allMetas = baseMetas.filter((meta) => meta.batch_id === focusBatchId);
      }
    }
    const selectedMeta = selectedJobIdOpt
      ? baseMetas.find((meta) => meta.job_id === selectedJobIdOpt) ?? null
      : null;
    const visibleMetas = allMetas.slice(0, limit);
    if (selectedMeta && !visibleMetas.some((meta) => meta.job_id === selectedMeta.job_id)) {
      visibleMetas.push(selectedMeta);
    }

    const chainInfo = JobManager.jobChainInfo(baseMetas);

    const buildJob = (meta: Dict): Dict => {
      const info = chainInfo[String(meta.job_id)] ?? {
        root_job_id: meta.job_id,
        attempt_index: 0,
        attempt_count: 1,
      };
      return this._dashboardJob(meta, { ...info, peers: baseMetas });
    };

    const jobs = visibleMetas.map((meta) => buildJob(meta));
    let allJobs = jobs;
    if (visibleMetas.length !== allMetas.length) {
      allJobs = allMetas.map((meta) => buildJob(meta));
    }
    const batchJobs = focusBatchId ? baseMetas.map((meta) => buildJob(meta)) : allJobs;
    const healthSummary = telemetry.summarizeHealth(allJobs);
    const projectHealthSummary = telemetry.summarizeHealth(batchJobs);
    const statusCounts = new Map<string, number>();
    for (const job of allJobs) {
      statusCounts.set(job.status, (statusCounts.get(job.status) ?? 0) + 1);
    }
    const summary = {
      total: allJobs.length,
      running: statusCounts.get("running") ?? 0,
      completed: statusCounts.get("completed") ?? 0,
      failed: statusCounts.get("failed") ?? 0,
      timed_out: statusCounts.get("timed_out") ?? 0,
      canceled: statusCounts.get("canceled") ?? 0,
      interrupted: statusCounts.get("interrupted") ?? 0,
      claude_count: allJobs.filter((job) => job.executor === "claude").length,
      codex_count: allJobs.filter((job) => job.executor === "codex").length,
      active_worktrees: allJobs.filter((job) => job.worktree_status === "isolated").length,
    };

    let selectedDetails: Dict | null = null;
    if (selectedJobIdOpt && selectedMeta !== null) {
      selectedDetails = this.getTaskDetails(selectedJobIdOpt, { includeDiff: false, logTailLines: 20 });
      const info = chainInfo[selectedJobIdOpt];
      if (info && selectedDetails !== null) {
        Object.assign(selectedDetails, info);
      }
    }

    let finalFocusBatchId: string | null = batchScope === "batch" ? focusBatchId : null;
    if (batchScope === "batch" && !finalFocusBatchId && selectedMeta) {
      finalFocusBatchId = selectedMeta.batch_id ?? null;
    }
    return {
      generated_at: this.clock(),
      capabilities: this.capabilities(),
      active_project: activeProject,
      delegation_granularity: getDelegationGranularity(this.stateDir, {
        pluginRoot: this.pluginRoot,
        env: this.env,
      }),
      projects: this.dashboardProjects(unfilteredMetas, activeProject),
      focus_batch_id: finalFocusBatchId,
      batch_scope: batchScope,
      latest_batch_id: JobManager.latestBatchId(baseMetas),
      focus_job_id: selectedJobIdOpt,
      summary,
      health_summary: healthSummary,
      project_health_summary: projectHealthSummary,
      batches: JobManager.dashboardBatches(batchJobs),
      jobs,
      selected_details: selectedDetails,
      selected_job_detail: selectedDetails,
    };
  }

  get_dashboard_state(options?: DashboardOptions | number, selectedJobIdArg?: string | null, batchIdArg?: string | null, projectRootArg?: string | null): Dict {
    return this.getDashboardState(options, selectedJobIdArg, batchIdArg, projectRootArg);
  }

  appJobAction(options: AppJobActionOptions): Dict {
    const surface = options.surface === "side_panel" ? "side_panel" : "inline";
    const action = options.action;
    const jobIdOpt = options.jobId ?? options.job_id ?? null;
    const projectRootOpt = options.projectRoot ?? options.project_root ?? null;
    const batchIdOpt = options.batchId ?? options.batch_id ?? null;
    const selectedJobIdOpt = options.selectedJobId ?? options.selected_job_id ?? null;

    if (action === "get_cockpit_state") {
      const state = this.buildCockpitState({
        projectRoot: projectRootOpt,
        batchId: batchIdOpt,
        window: options.window ?? null,
        conversationId: options.conversationId ?? options.conversation_id ?? null,
        limit: options.limit ?? 40,
        selectedJobId: selectedJobIdOpt || jobIdOpt,
      });
      const summary = {
        action,
        surface,
        priority_state: state.priority_state,
        jobs: state.dashboard?.summary?.total ?? 0,
        running: state.dashboard?.summary?.running ?? 0,
      };
      return { _content: summary, _structured: state };
    }

    if (action === "set_granularity") {
      const granularity = this.setDelegationGranularity(String(options.granularity ?? ""));
      const state = this.getDashboardState({
        limit: options.limit ?? 40,
        selectedJobId: selectedJobIdOpt || jobIdOpt,
        batchId: batchIdOpt,
        projectRoot: projectRootOpt,
      });
      state.surface = surface;
      const summary = {
        action,
        surface,
        granularity,
        active_project: state.active_project,
        focus_batch_id: state.focus_batch_id,
        jobs: state.summary.total,
        running: state.summary.running,
      };
      return { _content: summary, _structured: state };
    }

    if (action === "refresh") {
      const state = this.getDashboardState({
        limit: options.limit ?? 40,
        selectedJobId: selectedJobIdOpt || jobIdOpt,
        batchId: batchIdOpt,
        projectRoot: projectRootOpt,
      });
      const activeProject = state.active_project ?? {};
      const activeRoot = activeProject.project_root;
      if (!this.readOnly && projectRootOpt && activeRoot && activeRoot !== ALL_PROJECTS_ROOT) {
        this.saveActiveContext(activeRoot, activeProject.project_name, state.focus_batch_id);
      }
      state.surface = surface;
      const summary = {
        action,
        surface,
        active_project: activeProject,
        focus_batch_id: state.focus_batch_id,
        focus_job_id: state.focus_job_id,
        jobs: state.summary.total,
        running: state.summary.running,
      };
      return { _content: summary, _structured: state };
    }

    if (!jobIdOpt) {
      throw new Error(`job_id is required for action '${action}'.`);
    }

    let result: Dict;
    let summary: Dict;
    if (action === "cancel") {
      result = this.manageJob("cancel", jobIdOpt);
      summary = { action, job_id: jobIdOpt, status: result.status };
    } else if (action === "cleanup_worktree") {
      result = this.manageJob("cleanup_worktree", jobIdOpt);
      summary = { action, job_id: jobIdOpt, cleaned: Boolean(result.cleaned) };
    } else if (action === "merge_worktree") {
      const cleanup = options.cleanup ?? false;
      result = this.mergeWorktree(jobIdOpt, cleanup);
      summary = {
        action,
        job_id: jobIdOpt,
        applied: Boolean(result.applied),
        cleanup,
      };
    } else if (action === "get_details") {
      result = this.getTaskDetails(jobIdOpt, {
        includeDiff: options.includeDiff ?? options.include_diff ?? true,
        diffMaxLines: options.diffMaxLines ?? options.diff_max_lines ?? 250,
        logTailLines: options.logTailLines ?? options.log_tail_lines ?? 80,
      });
      summary = { action, job_id: jobIdOpt, status: result.status };
    } else {
      throw new Error(
        `Invalid action '${action}'. Expected refresh, cancel, cleanup_worktree, merge_worktree, ` +
          "get_details, set_granularity, or get_cockpit_state.",
      );
    }

    if (isDict(result)) {
      result.surface = surface;
    }
    summary.surface = surface;
    return { _content: summary, _structured: result };
  }

  app_job_action(
    action: string,
    jobId?: string | null,
    options?: Omit<AppJobActionOptions, "action" | "jobId">,
  ): Dict {
    return this.appJobAction({ ...(options ?? {}), action, jobId: jobId ?? null });
  }

  // -- details / merge / manage -------------------------------------------

  getTaskDetails(
    jobId: string,
    options: {
      includeDiff?: boolean;
      include_diff?: boolean;
      diffMaxLines?: number;
      diff_max_lines?: number;
      logTailLines?: number;
      log_tail_lines?: number;
    } = {},
  ): Dict {
    const includeDiff = options.includeDiff ?? options.include_diff ?? false;
    const diffMaxLines = options.diffMaxLines ?? options.diff_max_lines ?? 250;
    const logTailLines = options.logTailLines ?? options.log_tail_lines ?? 60;

    const meta = this.loadMeta(jobId);
    const lastMsgPath = String(meta.last_msg_path);
    const stdoutPath = String(meta.stdout_path);
    const stderrPath = String(meta.stderr_path);

    let fullMsg = fs.existsSync(lastMsgPath) ? fs.readFileSync(lastMsgPath, "utf8").trim() : "";
    const [truncatedMsg, msgTruncated] = truncateText(fullMsg, 6000);
    fullMsg = truncatedMsg;

    const analysis = telemetry.analyzeStdout(stdoutPath, meta.executor ?? null);
    const tele = { ...analysis.telemetry };
    const [loopHealth, loopWarningBase] = telemetry.evaluateLoopHealth(tele, {
      status: meta.status ?? null,
      timeoutReason: meta.timeout_reason ?? null,
      persisted: meta.loop_health ?? null,
    });
    let loopWarningReason = loopWarningBase;
    if (meta.loop_health === "tripped") {
      loopWarningReason = meta.loop_warning_reason || loopWarningReason;
    }

    let diffScope = telemetry.buildDiffScope([], 0, "", meta.allowed_paths ?? null);
    if (meta.mode === "workspace_write" || (isDict(meta.worktree) && Object.keys(meta.worktree).length > 0)) {
      const diffInfo = safeDiffSummary(String(meta.effective_cwd), false);
      if (diffInfo.is_git_repo) {
        diffScope = telemetry.buildDiffScope(
          diffInfo.changed_files ?? [],
          diffInfo.changed_files_total ?? 0,
          diffInfo.diff_stat ?? "",
          meta.allowed_paths ?? null,
        );
      }
    }
    const verification = telemetry.buildVerification({
      checks: telemetry.buildChecks(analysis.checks, fullMsg),
      diffScope,
      review: telemetry.computeReview(meta, this.loadAllMetas()),
      status: meta.status ?? null,
      role: meta.role ?? null,
      mode: meta.mode ?? null,
      loopHealth,
    });

    const details: Dict = {
      job_id: jobId,
      parent_job_id: meta.parent_job_id ?? null,
      executor: meta.executor,
      role: meta.role,
      mode: meta.mode,
      status: meta.status,
      session_id: meta.session_id ?? null,
      effective_cwd: meta.effective_cwd,
      worktree: meta.worktree ?? null,
      telemetry: tele,
      loop_health: loopHealth,
      loop_warning_reason: loopWarningReason,
      verification,
      last_message: fullMsg,
      last_message_truncated: msgTruncated,
      stdout_tail: readTail(stdoutPath, logTailLines),
      stderr_tail: readTail(stderrPath, logTailLines),
    };
    if (includeDiff) {
      details.git = safeDiffSummary(String(meta.effective_cwd), true, diffMaxLines);
    }
    return details;
  }

  get_task_details(
    jobId: string,
    options: {
      includeDiff?: boolean;
      include_diff?: boolean;
      diffMaxLines?: number;
      diff_max_lines?: number;
      logTailLines?: number;
      log_tail_lines?: number;
    } = {},
  ): Dict {
    return this.getTaskDetails(jobId, options);
  }

  mergeWorktree(jobId: string, cleanup = false): Dict {
    const meta = this.loadMeta(jobId);
    if (meta.status === "running") {
      throw new Error(`Job ${jobId} is still running.`);
    }
    const wt = meta.worktree;
    if (!isDict(wt) || Object.keys(wt).length === 0) {
      throw new Error(`Job ${jobId} did not use an isolated worktree; edits are already in ${meta.effective_cwd}.`);
    }

    const wtRoot = String(wt.worktree_root);
    const repoRoot = String(wt.repo_root);
    const result = git_ops.applyWorktreeToRepo(wtRoot, repoRoot) as Dict;
    if (result.applied && cleanup) {
      result.cleanup = git_ops.removeWorktree(repoRoot, wtRoot, wt.branch ?? null) as Dict;
    }
    if (result.applied) {
      const latest = this.loadMeta(jobId);
      latest.worktree_status =
        cleanup && result.cleanup && result.cleanup.cleaned ? "cleaned" : "merged";
      this._save_meta(latest);
    }
    return result;
  }

  merge_worktree(jobId: string, cleanup = false): Dict {
    return this.mergeWorktree(jobId, cleanup);
  }

  manageJob(action: string, jobId?: string | null, limit = 20): Dict {
    if (action === "list") {
      const byId = new Map<string, Dict>();
      const order = new Map<string, number>();
      for (const source of this.metaSources()) {
        let meta: Dict;
        try {
          meta = this.reconcileLiveness(JSON.parse(fs.readFileSync(source, "utf8")));
        } catch {
          continue;
        }
        const id = meta.job_id;
        if (!id || byId.has(id)) {
          continue;
        }
        byId.set(id, {
          job_id: id,
          executor: meta.executor ?? null,
          role: meta.role ?? null,
          status: meta.status ?? null,
          effective_cwd: meta.effective_cwd ?? null,
          session_id: meta.session_id ?? null,
        });
        try {
          order.set(id, fs.statSync(source).mtimeMs / 1000);
        } catch {
          order.set(id, 0.0);
        }
      }
      const ranked = Array.from(byId.keys()).sort((a, b) => (order.get(b) ?? 0) - (order.get(a) ?? 0));
      return { jobs: ranked.slice(0, limit).map((id) => byId.get(id)) };
    }

    if (!jobId) {
      throw new Error(`job_id is required for action '${action}'.`);
    }
    const meta = this.loadMeta(jobId);

    if (action === "cancel") {
      const proc = this.procs.get(jobId);
      const latest = this.loadMeta(jobId);
      let canceled: boolean;
      if (latest.status === "running") {
        latest.status = "canceled";
        this._save_meta(latest);
        canceled = true;
      } else {
        canceled = latest.status === "canceled";
      }
      if (proc && proc.exitCode === null && proc.signalCode === null) {
        void this.terminateProcessGroup(proc);
      } else if (canceled) {
        // No handle here means the server restarted mid-job; the worker pid in
        // meta.json still points at the detached executor. Without this, cancel
        // only flipped meta.json and left the executor spending quota unseen.
        const pid = Number(latest.pid);
        if (Number.isInteger(pid) && pid > 0) {
          void terminatePidGroup(pid);
        }
      }
      return { job_id: jobId, status: canceled ? "canceled" : latest.status };
    }

    if (action === "cleanup_worktree") {
      const wt = meta.worktree;
      if (!isDict(wt) || Object.keys(wt).length === 0) {
        return { job_id: jobId, cleaned: false, message: "Job has no worktree." };
      }
      if (meta.status === "running") {
        throw new Error("Cannot cleanup worktree while job is running; cancel it first.");
      }
      const result = git_ops.removeWorktree(
        String(wt.repo_root),
        String(wt.worktree_root),
        wt.branch ?? null,
      ) as Dict;
      if (result.cleaned) {
        const latest = this.loadMeta(jobId);
        latest.worktree_status = "cleaned";
        this._save_meta(latest);
      }
      return result;
    }

    throw new Error(`Invalid action '${action}'. Expected 'list', 'cancel', or 'cleanup_worktree'.`);
  }

  manage_job(action: string, jobId?: string | null, limit = 20): Dict {
    return this.manageJob(action, jobId, limit);
  }

  /** Lightweight job rows for the context monitor, deduplicated by job_id. */
  listJobsForMonitor(): Dict[] {
    const jobs: Dict[] = [];
    const seen = new Set<string>();
    for (const source of this.metaSources()) {
      let meta: Dict;
      try {
        meta = JSON.parse(fs.readFileSync(source, "utf8"));
      } catch {
        continue;
      }
      if (!isDict(meta)) {
        continue;
      }
      const jobDir = path.dirname(source);
      const jobId =
        typeof meta.job_id === "string" && meta.job_id ? meta.job_id : path.basename(jobDir);
      if (seen.has(jobId)) {
        continue;
      }
      seen.add(jobId);

      let executor =
        typeof meta.executor === "string" && meta.executor
          ? meta.executor
          : jobId.split("-")[0];
      let telemetryData: Dict = {};
      try {
        const stdoutPath =
          typeof meta.stdout_path === "string" && meta.stdout_path
            ? meta.stdout_path
            : path.join(jobDir, "stdout.log");
        telemetryData = telemetry.analyzeStdout(stdoutPath, executor || null).telemetry;
      } catch {
        telemetryData = {};
      }
      const created = parseTimestamp(meta.created_at);
      const started = parseTimestamp(meta.started_at);
      jobs.push({
        job_id: jobId,
        executor,
        project_root: typeof meta.project_root === "string" && meta.project_root ? meta.project_root : null,
        project_name: typeof meta.project_name === "string" ? meta.project_name : "",
        status: typeof meta.status === "string" ? meta.status : "",
        start_epoch: started ?? created,
        telemetry: telemetryData,
      });
    }
    return jobs;
  }

  list_jobs_for_monitor(): Dict[] {
    return this.listJobsForMonitor();
  }
}

// Snake_case aliases for parity with the Python module surface.
export const _extract_claude_result = extractClaudeResult;
export const _scan_codex_jsonl = scanCodexJsonl;
export const _normalize_timeout = normalizeTimeout;
export const _normalize_idle_timeout = normalizeIdleTimeout;
export const _parse_timestamp = parseTimestamp;
export const _validate_cwd = validateCwd;
export const _resolve_project_identity = resolveProjectIdentity;
export const _vendor = vendor;
export const _model_provider = modelProvider;
export const _get_delegation_granularity = getDelegationGranularity;
