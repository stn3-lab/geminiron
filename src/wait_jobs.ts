// Silent background waiter for GeminIron executor jobs.
//
// 1:1 port of `server/wait_jobs.py`. Emits nothing until a terminal event so an
// orchestrating agent can sleep without polling or spending tokens. Pure helpers
// are exported for unit tests; the CLI only runs when this file is the entry
// script (built to `dist/wait-jobs.mjs`).

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { parseIsoTimestamp, safeRealpath } from "./utils";

type Dict = Record<string, any>;

export const TERMINAL_STATUSES = new Set(["completed", "failed", "timed_out", "canceled", "interrupted"]);
export const RUNNING_STATUSES = new Set(["running", "queued", "pending", "starting", "in_progress"]);
export const FAILURE_STATUSES = new Set(["failed", "timed_out", "interrupted", "canceled"]);
export const DEFAULT_EXIT_CODES: Record<string, number> = {
  all_done: 0,
  job_failed: 2,
  stall_alert: 3,
  job_finished: 0,
  wait_timeout: 4,
};
export const DEFAULT_DEAD_PID_GRACE_SEC = 15.0;

const FLOAT_RE = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

function expandUser(value: string): string {
  if (value === "~") {
    return os.homedir();
  }
  if (value.startsWith("~/")) {
    return path.join(os.homedir(), value.slice(2));
  }
  return value;
}

function isDict(value: unknown): value is Dict {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cpSlice(text: string, end: number): string {
  return Array.from(text).slice(0, end).join("");
}

function sleep(seconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, seconds * 1000));
}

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

/**
 * Resolve state roots. An explicit `--state-dir` is authoritative and never
 * falls back to ambient/legacy/cache roots.
 */
export function stateRoots(
  explicitStateDir: string | null | undefined,
  env: Record<string, string | undefined> = process.env,
): string[] {
  if (explicitStateDir) {
    let candidate = expandUser(explicitStateDir);
    if (path.basename(candidate) === "jobs") {
      candidate = path.dirname(candidate);
    }
    return [candidate];
  }

  const candidates = [
    env.PLUGIN_DATA,
    env.GEMINIRON_STATE_DIR,
    env.LOCAL_EXECUTORS_STATE_DIR,
    path.join(os.homedir(), ".gemini", "antigravity", "plugin_data", "geminiron"),
    path.join(os.homedir(), ".gemini", "antigravity", "plugin_data", "local-executors"),
    path.join(os.homedir(), ".cache", "local-executors"),
  ];
  const roots: string[] = [];
  const seen = new Set<string>();
  for (const raw of candidates) {
    if (!raw || raw.includes("${")) {
      continue;
    }
    const candidate = expandUser(raw);
    const extras = path.basename(candidate) === "jobs" ? [candidate, path.dirname(candidate)] : [candidate];
    for (const extra of extras) {
      let key: string;
      try {
        key = safeRealpath(extra);
      } catch {
        key = path.resolve(extra);
      }
      if (!seen.has(key)) {
        seen.add(key);
        roots.push(extra);
      }
    }
  }
  return roots;
}

export function locateJob(argument: string, roots: string[]): string {
  const candidate = expandUser(argument);
  const isDir = (() => {
    try {
      return fs.statSync(candidate).isDirectory();
    } catch {
      return false;
    }
  })();
  if (isDir && isFile(path.join(candidate, "meta.json"))) {
    return candidate;
  }
  if (isFile(candidate) && path.basename(candidate) === "meta.json") {
    return path.dirname(candidate);
  }

  const jobId = path.basename(candidate) || argument;
  for (const root of roots) {
    for (const option of [path.join(root, "jobs", jobId), path.join(root, jobId)]) {
      if (isFile(path.join(option, "meta.json"))) {
        return option;
      }
    }
  }
  throw new Error(`Could not locate meta.json for job '${argument}'.`);
}

function isFile(filePath: string): boolean {
  try {
    return fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
}

export function fileMtime(filePath: string): number | null {
  try {
    return fs.statSync(filePath).mtimeMs / 1000;
  } catch {
    return null;
  }
}

export function activityAt(jobDir: string, meta: Dict, metaPath: string): number {
  const timestamps: number[] = [];
  for (const name of ["stdout.log", "stderr.log", "last_message.md"]) {
    const stamp = fileMtime(path.join(jobDir, name));
    if (stamp !== null) {
      timestamps.push(stamp);
    }
  }
  const metaMtime = fileMtime(metaPath);
  if (metaMtime !== null) {
    timestamps.push(metaMtime);
  }
  for (const key of ["heartbeat_at", "last_output_at", "created_at"]) {
    const stamp = parseTimestamp(meta[key]);
    if (stamp !== null) {
      timestamps.push(stamp);
    }
  }
  if (timestamps.length) {
    return Math.max(...timestamps);
  }
  const created = parseTimestamp(meta.created_at);
  return created !== null ? created : Date.now() / 1000;
}

/** Tri-state liveness: true alive, false dead, null unknown/absent. */
export function pidAlive(meta: Dict): boolean | null {
  const pid = meta.pid;
  if (!Number.isInteger(pid) || pid <= 0) {
    return null;
  }
  try {
    process.kill(pid, 0);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ESRCH") {
      return false;
    }
    if (code === "EPERM") {
      return true;
    }
    return false;
  }
  return true;
}

export function effectiveStatus(
  meta: Dict,
  options: { deadSince?: number | null; now?: number | null; deadPidGraceSec?: number } = {},
): string {
  const deadSince = options.deadSince ?? null;
  const now = options.now ?? null;
  const deadPidGraceSec = options.deadPidGraceSec ?? 0.0;
  const status = String(meta.status || "unknown").trim().toLowerCase();
  if (RUNNING_STATUSES.has(status) && pidAlive(meta) === false) {
    if (
      deadPidGraceSec > 0 &&
      deadSince !== null &&
      now !== null &&
      now - deadSince < deadPidGraceSec
    ) {
      return status;
    }
    return "interrupted";
  }
  return status;
}

export function summaryPreview(jobDir: string): string {
  const filePath = path.join(jobDir, "last_message.md");
  let text: string;
  try {
    text = fs.readFileSync(filePath, "utf8").trim();
  } catch {
    return "";
  }
  return cpSlice(text, 400);
}

export function idleState(status: string, idleSec: number, warnSec: number, stallSec: number): string | null {
  if (!RUNNING_STATUSES.has(status)) {
    return null;
  }
  if (idleSec >= stallSec) {
    return "stalled";
  }
  if (idleSec >= warnSec) {
    return "warn";
  }
  return "active";
}

function roundHalfEven(value: number, decimals = 0): number {
  const factor = Math.pow(10, decimals);
  const scaled = value * factor;
  const floor = Math.floor(scaled);
  const frac = scaled - floor;
  let rounded: number;
  if (Math.abs(frac - 0.5) <= 1e-9) {
    rounded = floor % 2 === 0 ? floor : floor + 1;
  } else {
    rounded = Math.round(scaled);
  }
  const result = rounded / factor;
  return result === 0 ? 0 : result;
}

export function snapshotJob(
  jobDir: string,
  meta: Dict,
  now: number,
  warnSec: number,
  stallSec: number,
  options: { statusOverride?: string | null } = {},
): [Dict, string] {
  const status =
    options.statusOverride !== undefined && options.statusOverride !== null
      ? options.statusOverride
      : effectiveStatus(meta);
  const created = parseTimestamp(meta.created_at) ?? now;
  const finished = parseTimestamp(meta.finished_at);
  const activity = activityAt(jobDir, meta, path.join(jobDir, "meta.json"));
  const isRunning = RUNNING_STATUSES.has(status);
  const idleSec = isRunning ? roundHalfEven(Math.max(0.0, now - activity), 1) : 0.0;
  const elapsedSec = roundHalfEven(Math.max(0.0, (finished ?? now) - created), 1);
  const payload: Dict = {
    job_id: meta.job_id || path.basename(jobDir),
    task_title: meta.task_title ?? null,
    executor: meta.executor ?? null,
    role: meta.role ?? null,
    status,
    exit_code: meta.exit_code ?? null,
    timeout_reason: meta.timeout_reason ?? null,
    elapsed_sec: elapsedSec,
    idle_sec: idleSec,
    idle_state: idleState(status, idleSec, warnSec, stallSec),
    loop_health: meta.loop_health ?? null,
    loop_warning_reason: meta.loop_warning_reason ?? null,
    summary_preview: summaryPreview(jobDir),
  };
  return [payload, status];
}

export function emit(event: string, jobs: Dict[], error?: string | null): number {
  const payload: Dict = { event, jobs };
  if (error) {
    payload.error = error;
  }
  process.stdout.write(`${JSON.stringify(payload)}\n`);
  if (event === "all_done") {
    return jobs.every((job) => job.status === "completed") ? 0 : 2;
  }
  return DEFAULT_EXIT_CODES[event];
}

export interface ParsedArgs {
  jobs: string[];
  stateDir: string | null;
  pollSec: number;
  deadPidGraceSec: number;
  warnIdleSec: number;
  stallIdleSec: number;
  maxWaitSec: number;
  notifyOnAnyFinish: boolean;
  waitAll: boolean;
}

/** Minimal argparse-compatible parser for the waiter CLI. */
export function parseArgs(argv: string[]): ParsedArgs {
  const parsed: ParsedArgs = {
    jobs: [],
    stateDir: null,
    pollSec: 2.0,
    deadPidGraceSec: DEFAULT_DEAD_PID_GRACE_SEC,
    warnIdleSec: 240.0,
    stallIdleSec: 1200.0,
    maxWaitSec: 14400.0,
    notifyOnAnyFinish: false,
    waitAll: false,
  };

  const valueFlags: Record<string, keyof ParsedArgs> = {
    "--state-dir": "stateDir",
    "--poll-sec": "pollSec",
    "--dead-pid-grace-sec": "deadPidGraceSec",
    "--warn-idle-sec": "warnIdleSec",
    "--stall-idle-sec": "stallIdleSec",
    "--max-wait-sec": "maxWaitSec",
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--notify-on-any-finish") {
      parsed.notifyOnAnyFinish = true;
      continue;
    }
    if (arg === "--wait-all") {
      parsed.waitAll = true;
      continue;
    }

    let flag = arg;
    let inlineValue: string | null = null;
    if (arg.startsWith("--") && arg.includes("=")) {
      const eq = arg.indexOf("=");
      flag = arg.slice(0, eq);
      inlineValue = arg.slice(eq + 1);
    }

    const target = valueFlags[flag];
    if (target) {
      let value: string;
      if (inlineValue !== null) {
        value = inlineValue;
      } else {
        if (i + 1 >= argv.length) {
          throw new Error(`argument ${flag}: expected one argument`);
        }
        i += 1;
        value = argv[i];
      }
      if (target === "stateDir") {
        parsed.stateDir = value;
      } else {
        const number = Number(value);
        if (Number.isNaN(number)) {
          throw new Error(`argument ${flag}: invalid float value: '${value}'`);
        }
        (parsed[target] as number) = number;
      }
      continue;
    }

    if (arg.startsWith("--")) {
      throw new Error(`unrecognized arguments: ${arg}`);
    }
    parsed.jobs.push(arg);
  }

  return parsed;
}

export async function main(argv: string[] = process.argv.slice(2)): Promise<number> {
  const args = parseArgs(argv);
  const roots = stateRoots(args.stateDir);
  let jobDirs: string[];
  try {
    jobDirs = args.jobs.map((argument) => locateJob(argument, roots));
  } catch (error) {
    return emit("job_failed", [], error instanceof Error ? error.message : String(error));
  }

  const pollSec = Math.max(0.05, args.pollSec);
  const warnSec = Math.max(0.0, args.warnIdleSec);
  const stallSec = Math.max(warnSec, args.stallIdleSec);
  const deadPidGraceSec = Math.max(0.0, args.deadPidGraceSec);
  const deadline = Date.now() / 1000 + Math.max(0.0, args.maxWaitSec);
  const deadSinceByJob = new Map<string, number>();

  for (;;) {
    const now = Date.now() / 1000;
    const snapshots: Dict[] = [];
    const statuses: string[] = [];
    for (const jobDir of jobDirs) {
      const metaPath = path.join(jobDir, "meta.json");
      let meta: Dict;
      try {
        const raw = JSON.parse(fs.readFileSync(metaPath, "utf8"));
        meta = isDict(raw) ? raw : {};
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return emit("job_failed", snapshots, `Unable to read ${metaPath}: ${message}`);
      }
      const key = jobDir;
      const rawStatus = String(meta.status || "unknown").trim().toLowerCase();
      let deadSince: number | null = null;
      if (RUNNING_STATUSES.has(rawStatus) && pidAlive(meta) === false) {
        if (!deadSinceByJob.has(key)) {
          deadSinceByJob.set(key, now);
        }
        deadSince = deadSinceByJob.get(key) ?? now;
      } else {
        deadSinceByJob.delete(key);
        deadSince = null;
      }
      const effective = effectiveStatus(meta, {
        deadSince,
        now,
        deadPidGraceSec,
      });
      const [snapshot, status] = snapshotJob(jobDir, meta, now, warnSec, stallSec, {
        statusOverride: effective,
      });
      snapshots.push(snapshot);
      statuses.push(status);
    }

    const running = statuses.filter((status) => RUNNING_STATUSES.has(status));
    const terminal = statuses.filter((status) => !RUNNING_STATUSES.has(status));
    if (running.length === 0) {
      return emit("all_done", snapshots);
    }

    const failed = terminal.some((status) => FAILURE_STATUSES.has(status));
    const loopTripped = snapshots.some(
      (snap) => snap.timeout_reason === "loop_guard" || snap.loop_health === "tripped",
    );
    if (failed && (loopTripped || !args.waitAll)) {
      return emit("job_failed", snapshots);
    }

    const stalled = snapshots.some(
      (snap) => RUNNING_STATUSES.has(snap.status) && snap.idle_sec >= stallSec,
    );
    if (stalled) {
      return emit("stall_alert", snapshots);
    }

    if (args.notifyOnAnyFinish && terminal.length > 0) {
      return emit("job_finished", snapshots);
    }

    if (Date.now() / 1000 >= deadline) {
      return emit("wait_timeout", snapshots);
    }
    await sleep(pollSec);
  }
}

function isEntrypoint(expectedName: string): boolean {
  const argv1 = process.argv[1];
  if (!argv1) {
    return false;
  }
  return path.basename(argv1) === expectedName;
}

if (isEntrypoint("wait-jobs.mjs") || isEntrypoint("wait_jobs.mjs")) {
  main()
    .then((code) => {
      process.exitCode = code;
    })
    .catch(() => {
      // Fail open like the Python CLI: never emit an unparseable crash.
      process.exitCode = DEFAULT_EXIT_CODES.job_failed;
    });
}
