#!/usr/bin/env node

// src/wait_jobs.ts
import * as fs2 from "node:fs";
import * as os from "node:os";
import * as path2 from "node:path";

// src/utils.ts
import * as fs from "node:fs";
import * as path from "node:path";
function parseIsoTimestamp(value) {
  if (typeof value !== "string") {
    return null;
  }
  let text = value.trim();
  if (!text) {
    return null;
  }
  text = text.replace(/[zZ]$/, "+00:00");
  if (/^\d{4}-\d{2}-\d{2} /.test(text)) {
    text = text.replace(" ", "T");
  }
  text = text.replace(/([+-]\d{2})(\d{2})$/, "$1:$2");
  const millis = Date.parse(text);
  if (Number.isNaN(millis)) {
    return null;
  }
  return millis / 1e3;
}
function safeRealpath(targetPath) {
  const resolved = path.resolve(targetPath);
  let current = resolved;
  const remainder = [];
  for (; ; ) {
    try {
      const real = fs.realpathSync(current);
      if (remainder.length === 0) {
        return real;
      }
      return path.join(real, ...remainder.slice().reverse());
    } catch (error) {
      const code = error.code;
      if (code !== "ENOENT" && code !== "ENOTDIR") {
        return resolved;
      }
      const parent = path.dirname(current);
      if (parent === current) {
        return resolved;
      }
      remainder.push(path.basename(current));
      current = parent;
    }
  }
}

// src/wait_jobs.ts
var TERMINAL_STATUSES = /* @__PURE__ */ new Set(["completed", "failed", "timed_out", "canceled", "interrupted"]);
var RUNNING_STATUSES = /* @__PURE__ */ new Set(["running", "queued", "pending", "starting", "in_progress"]);
var FAILURE_STATUSES = /* @__PURE__ */ new Set(["failed", "timed_out", "interrupted", "canceled"]);
var DEFAULT_EXIT_CODES = {
  all_done: 0,
  job_failed: 2,
  stall_alert: 3,
  job_finished: 0,
  wait_timeout: 4
};
var DEFAULT_DEAD_PID_GRACE_SEC = 15;
var FLOAT_RE = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
function expandUser(value) {
  if (value === "~") {
    return os.homedir();
  }
  if (value.startsWith("~/")) {
    return path2.join(os.homedir(), value.slice(2));
  }
  return value;
}
function isDict(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function cpSlice(text, end) {
  return Array.from(text).slice(0, end).join("");
}
function sleep(seconds) {
  return new Promise((resolve3) => setTimeout(resolve3, seconds * 1e3));
}
function parseTimestamp(value) {
  if (value === null || value === void 0 || typeof value === "boolean") {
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
function stateRoots(explicitStateDir, env = process.env) {
  if (explicitStateDir) {
    let candidate = expandUser(explicitStateDir);
    if (path2.basename(candidate) === "jobs") {
      candidate = path2.dirname(candidate);
    }
    return [candidate];
  }
  const candidates = [
    env.PLUGIN_DATA,
    env.GEMINIRON_STATE_DIR,
    env.LOCAL_EXECUTORS_STATE_DIR,
    path2.join(os.homedir(), ".gemini", "antigravity", "plugin_data", "geminiron"),
    path2.join(os.homedir(), ".gemini", "antigravity", "plugin_data", "local-executors"),
    path2.join(os.homedir(), ".cache", "local-executors")
  ];
  const roots = [];
  const seen = /* @__PURE__ */ new Set();
  for (const raw of candidates) {
    if (!raw || raw.includes("${")) {
      continue;
    }
    const candidate = expandUser(raw);
    const extras = path2.basename(candidate) === "jobs" ? [candidate, path2.dirname(candidate)] : [candidate];
    for (const extra of extras) {
      let key;
      try {
        key = safeRealpath(extra);
      } catch {
        key = path2.resolve(extra);
      }
      if (!seen.has(key)) {
        seen.add(key);
        roots.push(extra);
      }
    }
  }
  return roots;
}
function locateJob(argument, roots) {
  const candidate = expandUser(argument);
  const isDir = (() => {
    try {
      return fs2.statSync(candidate).isDirectory();
    } catch {
      return false;
    }
  })();
  if (isDir && isFile(path2.join(candidate, "meta.json"))) {
    return candidate;
  }
  if (isFile(candidate) && path2.basename(candidate) === "meta.json") {
    return path2.dirname(candidate);
  }
  const jobId = path2.basename(candidate) || argument;
  for (const root of roots) {
    for (const option of [path2.join(root, "jobs", jobId), path2.join(root, jobId)]) {
      if (isFile(path2.join(option, "meta.json"))) {
        return option;
      }
    }
  }
  throw new Error(`Could not locate meta.json for job '${argument}'.`);
}
function isFile(filePath) {
  try {
    return fs2.statSync(filePath).isFile();
  } catch {
    return false;
  }
}
function fileMtime(filePath) {
  try {
    return fs2.statSync(filePath).mtimeMs / 1e3;
  } catch {
    return null;
  }
}
function activityAt(jobDir, meta, metaPath) {
  const timestamps = [];
  for (const name of ["stdout.log", "stderr.log", "last_message.md"]) {
    const stamp = fileMtime(path2.join(jobDir, name));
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
  return created !== null ? created : Date.now() / 1e3;
}
function pidAlive(meta) {
  const pid = meta.pid;
  if (!Number.isInteger(pid) || pid <= 0) {
    return null;
  }
  try {
    process.kill(pid, 0);
  } catch (error) {
    const code = error.code;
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
function effectiveStatus(meta, options = {}) {
  const deadSince = options.deadSince ?? null;
  const now = options.now ?? null;
  const deadPidGraceSec = options.deadPidGraceSec ?? 0;
  const status = String(meta.status || "unknown").trim().toLowerCase();
  if (RUNNING_STATUSES.has(status) && pidAlive(meta) === false) {
    if (deadPidGraceSec > 0 && deadSince !== null && now !== null && now - deadSince < deadPidGraceSec) {
      return status;
    }
    return "interrupted";
  }
  return status;
}
function summaryPreview(jobDir) {
  const filePath = path2.join(jobDir, "last_message.md");
  let text;
  try {
    text = fs2.readFileSync(filePath, "utf8").trim();
  } catch {
    return "";
  }
  return cpSlice(text, 400);
}
function idleState(status, idleSec, warnSec, stallSec) {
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
function roundHalfEven(value, decimals = 0) {
  const factor = Math.pow(10, decimals);
  const scaled = value * factor;
  const floor = Math.floor(scaled);
  const frac = scaled - floor;
  let rounded;
  if (Math.abs(frac - 0.5) <= 1e-9) {
    rounded = floor % 2 === 0 ? floor : floor + 1;
  } else {
    rounded = Math.round(scaled);
  }
  const result = rounded / factor;
  return result === 0 ? 0 : result;
}
function snapshotJob(jobDir, meta, now, warnSec, stallSec, options = {}) {
  const status = options.statusOverride !== void 0 && options.statusOverride !== null ? options.statusOverride : effectiveStatus(meta);
  const created = parseTimestamp(meta.created_at) ?? now;
  const finished = parseTimestamp(meta.finished_at);
  const activity = activityAt(jobDir, meta, path2.join(jobDir, "meta.json"));
  const isRunning = RUNNING_STATUSES.has(status);
  const idleSec = isRunning ? roundHalfEven(Math.max(0, now - activity), 1) : 0;
  const elapsedSec = roundHalfEven(Math.max(0, (finished ?? now) - created), 1);
  const payload = {
    job_id: meta.job_id || path2.basename(jobDir),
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
    summary_preview: summaryPreview(jobDir)
  };
  return [payload, status];
}
function emit(event, jobs, error) {
  const payload = { event, jobs };
  if (error) {
    payload.error = error;
  }
  process.stdout.write(`${JSON.stringify(payload)}
`);
  if (event === "all_done") {
    return jobs.every((job) => job.status === "completed") ? 0 : 2;
  }
  return DEFAULT_EXIT_CODES[event];
}
function parseArgs(argv) {
  const parsed = {
    jobs: [],
    stateDir: null,
    pollSec: 2,
    deadPidGraceSec: DEFAULT_DEAD_PID_GRACE_SEC,
    warnIdleSec: 240,
    stallIdleSec: 1200,
    maxWaitSec: 14400,
    notifyOnAnyFinish: false,
    waitAll: false
  };
  const valueFlags = {
    "--state-dir": "stateDir",
    "--poll-sec": "pollSec",
    "--dead-pid-grace-sec": "deadPidGraceSec",
    "--warn-idle-sec": "warnIdleSec",
    "--stall-idle-sec": "stallIdleSec",
    "--max-wait-sec": "maxWaitSec"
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
    let inlineValue = null;
    if (arg.startsWith("--") && arg.includes("=")) {
      const eq = arg.indexOf("=");
      flag = arg.slice(0, eq);
      inlineValue = arg.slice(eq + 1);
    }
    const target = valueFlags[flag];
    if (target) {
      let value;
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
        parsed[target] = number;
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
async function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  const roots = stateRoots(args.stateDir);
  let jobDirs;
  try {
    jobDirs = args.jobs.map((argument) => locateJob(argument, roots));
  } catch (error) {
    return emit("job_failed", [], error instanceof Error ? error.message : String(error));
  }
  const pollSec = Math.max(0.05, args.pollSec);
  const warnSec = Math.max(0, args.warnIdleSec);
  const stallSec = Math.max(warnSec, args.stallIdleSec);
  const deadPidGraceSec = Math.max(0, args.deadPidGraceSec);
  const deadline = Date.now() / 1e3 + Math.max(0, args.maxWaitSec);
  const deadSinceByJob = /* @__PURE__ */ new Map();
  for (; ; ) {
    const now = Date.now() / 1e3;
    const snapshots = [];
    const statuses = [];
    for (const jobDir of jobDirs) {
      const metaPath = path2.join(jobDir, "meta.json");
      let meta;
      try {
        const raw = JSON.parse(fs2.readFileSync(metaPath, "utf8"));
        meta = isDict(raw) ? raw : {};
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return emit("job_failed", snapshots, `Unable to read ${metaPath}: ${message}`);
      }
      const key = jobDir;
      const rawStatus = String(meta.status || "unknown").trim().toLowerCase();
      let deadSince = null;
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
        deadPidGraceSec
      });
      const [snapshot, status] = snapshotJob(jobDir, meta, now, warnSec, stallSec, {
        statusOverride: effective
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
      (snap) => snap.timeout_reason === "loop_guard" || snap.loop_health === "tripped"
    );
    if (failed && (loopTripped || !args.waitAll)) {
      return emit("job_failed", snapshots);
    }
    const stalled = snapshots.some(
      (snap) => RUNNING_STATUSES.has(snap.status) && snap.idle_sec >= stallSec
    );
    if (stalled) {
      return emit("stall_alert", snapshots);
    }
    if (args.notifyOnAnyFinish && terminal.length > 0) {
      return emit("job_finished", snapshots);
    }
    if (Date.now() / 1e3 >= deadline) {
      return emit("wait_timeout", snapshots);
    }
    await sleep(pollSec);
  }
}
function isEntrypoint(expectedName) {
  const argv1 = process.argv[1];
  if (!argv1) {
    return false;
  }
  return path2.basename(argv1) === expectedName;
}
if (isEntrypoint("wait-jobs.mjs") || isEntrypoint("wait_jobs.mjs")) {
  main().then((code) => {
    process.exitCode = code;
  }).catch(() => {
    process.exitCode = DEFAULT_EXIT_CODES.job_failed;
  });
}
export {
  DEFAULT_DEAD_PID_GRACE_SEC,
  DEFAULT_EXIT_CODES,
  FAILURE_STATUSES,
  RUNNING_STATUSES,
  TERMINAL_STATUSES,
  activityAt,
  effectiveStatus,
  emit,
  fileMtime,
  idleState,
  locateJob,
  main,
  parseArgs,
  parseTimestamp,
  pidAlive,
  snapshotJob,
  stateRoots,
  summaryPreview
};
