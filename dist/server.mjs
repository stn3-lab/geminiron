#!/usr/bin/env node

// src/server.ts
import * as fs21 from "node:fs";
import * as path19 from "node:path";
import { fileURLToPath as fileURLToPath3 } from "node:url";
import * as readline from "node:readline";

// src/context_monitor.ts
import * as fs5 from "node:fs";
import * as os2 from "node:os";
import * as path4 from "node:path";
import { fileURLToPath as fileURLToPath2 } from "node:url";

// src/telemetry.ts
import * as fs2 from "node:fs";

// src/utils.ts
import * as fs from "node:fs";
import * as path from "node:path";
import { spawnSync } from "node:child_process";
function roundHalfEven(value, decimals = 0) {
  if (!Number.isFinite(value)) {
    return value;
  }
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
function formatLocalIso(date = /* @__PURE__ */ new Date()) {
  const pad = (n) => String(Math.abs(n)).padStart(2, "0");
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hour = pad(date.getHours());
  const minute = pad(date.getMinutes());
  const second = pad(date.getSeconds());
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const offsetHour = pad(Math.floor(Math.abs(offsetMinutes) / 60));
  const offsetMinute = pad(Math.abs(offsetMinutes) % 60);
  return `${year}-${month}-${day}T${hour}:${minute}:${second}${sign}${offsetHour}:${offsetMinute}`;
}
function parseIsoTimestamp(value) {
  if (typeof value !== "string") {
    return null;
  }
  let text2 = value.trim();
  if (!text2) {
    return null;
  }
  text2 = text2.replace(/[zZ]$/, "+00:00");
  if (/^\d{4}-\d{2}-\d{2} /.test(text2)) {
    text2 = text2.replace(" ", "T");
  }
  text2 = text2.replace(/([+-]\d{2})(\d{2})$/, "$1:$2");
  const millis = Date.parse(text2);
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
var sleepCell = new Int32Array(new SharedArrayBuffer(4));
function sleepSync(milliseconds) {
  Atomics.wait(sleepCell, 0, 0, milliseconds);
}
function withFileLock(filePath, action) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const lockPath = `${filePath}.lock`;
  const staleMs = 5e3;
  const deadline = Date.now() + 1e4;
  for (; ; ) {
    try {
      const fd = fs.openSync(lockPath, "wx");
      try {
        fs.writeFileSync(fd, `${process.pid}
${Date.now()}
`, "utf8");
      } finally {
        fs.closeSync(fd);
      }
      break;
    } catch (error) {
      if (error.code !== "EEXIST") {
        throw error;
      }
      try {
        const stat = fs.statSync(lockPath);
        if (Date.now() - stat.mtimeMs > staleMs) {
          fs.unlinkSync(lockPath);
          continue;
        }
      } catch {
        continue;
      }
      if (Date.now() >= deadline) {
        throw new Error(`Timed out waiting for file lock: ${lockPath}`);
      }
      sleepSync(10);
    }
  }
  try {
    return action();
  } finally {
    try {
      fs.unlinkSync(lockPath);
    } catch {
    }
  }
}
function atomicWriteText(filePath, content) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tempPath = path.join(
    dir,
    `.${path.basename(filePath)}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`
  );
  try {
    fs.writeFileSync(tempPath, content, "utf8");
    fs.renameSync(tempPath, filePath);
  } catch (error) {
    try {
      fs.unlinkSync(tempPath);
    } catch {
    }
    throw error;
  }
}
function atomicWriteJson(filePath, data) {
  atomicWriteText(filePath, `${JSON.stringify(data, null, 2)}
`);
}
function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}
function sleep(ms) {
  return new Promise((resolve8) => setTimeout(resolve8, ms));
}
function signalGroup(pid, signal) {
  try {
    process.kill(-pid, signal);
  } catch {
    try {
      process.kill(pid, signal);
    } catch {
    }
  }
}
async function terminateProcessGroup(pid, graceMs = 5e3) {
  if (!Number.isInteger(pid) || pid <= 0) {
    return;
  }
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/pid", String(pid), "/T", "/F"], { stdio: "ignore" });
    return;
  }
  signalGroup(pid, "SIGTERM");
  const deadline = Date.now() + Math.max(0, graceMs);
  while (Date.now() < deadline) {
    if (!isPidAlive(pid)) {
      return;
    }
    await sleep(25);
  }
  signalGroup(pid, "SIGKILL");
}
function formatCommaInt(n) {
  const negative = n < 0;
  const digits = Math.trunc(Math.abs(n)).toString();
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return negative ? `-${grouped}` : grouped;
}
function fileStatSig(filePath) {
  try {
    const stat = fs.statSync(filePath, { bigint: true });
    return { size: Number(stat.size), mtimeNs: stat.mtimeNs };
  } catch {
    return null;
  }
}
function readTailBytes(filePath, maxBytes) {
  const signature = fileStatSig(filePath);
  if (!signature) {
    return null;
  }
  const start = Math.max(0, signature.size - Math.max(0, maxBytes));
  const length = signature.size - start;
  if (length <= 0) {
    return { text: "", truncatedFromStart: 0 };
  }
  let fd;
  try {
    fd = fs.openSync(filePath, "r");
    const buffer = Buffer.alloc(length);
    let offset = 0;
    while (offset < length) {
      const read = fs.readSync(fd, buffer, offset, length - offset, start + offset);
      if (read <= 0) {
        break;
      }
      offset += read;
    }
    let text2 = buffer.subarray(0, offset).toString("utf8");
    let truncatedFromStart = start;
    if (start > 0) {
      const newline = text2.indexOf("\n");
      if (newline >= 0) {
        truncatedFromStart += Buffer.byteLength(text2.slice(0, newline + 1));
        text2 = text2.slice(newline + 1);
      }
    }
    return { text: text2, truncatedFromStart };
  } catch {
    return null;
  } finally {
    if (fd !== void 0) {
      try {
        fs.closeSync(fd);
      } catch {
      }
    }
  }
}
function pyStringify(value) {
  if (value === null || value === void 0) {
    return "null";
  }
  const type = typeof value;
  if (type === "string") {
    return JSON.stringify(value);
  }
  if (type === "boolean") {
    return value ? "true" : "false";
  }
  if (type === "number") {
    if (!Number.isFinite(value)) {
      return String(value);
    }
    return String(value);
  }
  if (type === "bigint") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => pyStringify(item)).join(", ")}]`;
  }
  if (type === "object") {
    const record = value;
    const keys = Object.keys(record).sort();
    const body = keys.map((key) => `${JSON.stringify(key)}: ${pyStringify(record[key])}`).join(", ");
    return `{${body}}`;
  }
  return String(value);
}
function pyString(value) {
  if (value === null || value === void 0) {
    return "";
  }
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "boolean") {
    return value ? "True" : "False";
  }
  if (typeof value === "number" || typeof value === "bigint") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => pyString(item)).filter((part) => part !== "").join("\n");
  }
  if (typeof value === "object") {
    try {
      return pyStringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

// src/telemetry.ts
var MAX_SCAN_BYTES = 16 * 1024 * 1024;
var SUMMARY_SCAN_BYTES = 256 * 1024;
var WARN_CONSECUTIVE_ERRORS = 5;
var WARN_TURNS = 60;
var WARN_TOTAL_TOKENS = 15e6;
var CHECK_LABELS = {
  tests: "\u5355\u6D4B",
  typecheck: "\u7C7B\u578B\u68C0\u67E5",
  build: "\u6784\u5EFA",
  lint: "\u89C4\u8303\u68C0\u67E5",
  diff_scope: "\u6539\u52A8\u8303\u56F4"
};
var CHECK_ORDER = ["tests", "typecheck", "build", "lint"];
var ALLOWED_CHECK_STATUSES = /* @__PURE__ */ new Set(["passed", "failed", "warning", "unknown"]);
var TESTS_RE = /(?:^|[\s;&|])(?:python3?\s+-m\s+)?(?:unittest|pytest|py\.test)\b|\b(?:npx\s+)?(?:vitest|jest)\b|\bgo\s+test\b|\bcargo\s+test\b|\b(?:npm|yarn|pnpm)\s+(?:run\s+)?test\b/i;
var TYPECHECK_RE = /\btsc\b|\bmypy\b|\bpyright\b/i;
var BUILD_RE = /\b(?:npm|yarn|pnpm)\s+run\s+build\b|\bvite\s+build\b|\bcargo\s+build\b|\bgo\s+build\b|\bmake\s+build\b/i;
var LINT_RE = /\bruff\b|\beslint\b|\b(?:npm|yarn|pnpm)\s+run\s+lint\b/i;
var SHELL_WRAPPER_RE = /^(?:\/usr)?\/bin\/(?:zsh|bash|sh)\s+-lc\s+([\s\S]*)$/;
var VERIFICATION_MARKER_RE = /VERIFICATION_JSON\s*:\s*/i;
var BLOCKING_REVIEW_RE = /(?:changes?\s+requested|request(?:ing)?\s+changes|blocking|rejected|cannot\s+approve|not\s+approved|不通过|需修改|无法通过|拒绝)/i;
var NO_BLOCKING_RE = /\bno\s+(?:blocking|critical|major)\s+issues?\b|\bno\s+issues?\s+found\b/i;
var RUNNING_STATUSES = /* @__PURE__ */ new Set(["running", "queued", "pending", "starting", "in_progress"]);
var FAILED_STATUSES = /* @__PURE__ */ new Set(["failed", "timed_out", "interrupted", "canceled", "cancelled"]);
var TERMINAL_STATUSES = /* @__PURE__ */ new Set([...FAILED_STATUSES, "completed"]);
var CACHE = /* @__PURE__ */ new Map();
function emptyTelemetry() {
  return {
    input_tokens: 0,
    cached_input_tokens: 0,
    cache_creation_tokens: 0,
    output_tokens: 0,
    net_new_input_tokens: 0,
    total_tokens: 0,
    cache_hit_rate: null,
    turns: 0,
    tool_calls: 0,
    total_errors: 0,
    consecutive_errors: 0,
    cost_usd: null,
    has_data: false
  };
}
function notRequiredReview() {
  return {
    status: "not_required",
    cross_reviewed: false,
    reviewer_job_id: null,
    reviewer_executor: null,
    summary: null
  };
}
function emptyAnalysis() {
  return { telemetry: emptyTelemetry(), checks: {} };
}
function readBounded(filePath, maxBytes = MAX_SCAN_BYTES) {
  let fd;
  try {
    const stat = fs2.statSync(filePath);
    const size = stat.size;
    fd = fs2.openSync(filePath, "r");
    const length = Math.min(size, maxBytes);
    const start = size > maxBytes ? size - maxBytes : 0;
    const buffer = Buffer.alloc(length);
    let offset = 0;
    while (offset < length) {
      const read = fs2.readSync(fd, buffer, offset, length - offset, start + offset);
      if (read <= 0) {
        break;
      }
      offset += read;
    }
    return buffer.subarray(0, offset).toString("utf8");
  } catch {
    return "";
  } finally {
    if (fd !== void 0) {
      try {
        fs2.closeSync(fd);
      } catch {
      }
    }
  }
}
function analyzeStdout(path20, executor) {
  const signature = fileStatSig(path20);
  if (!signature) {
    return emptyAnalysis();
  }
  const key = String(path20);
  const cached = CACHE.get(key);
  if (cached && cached.size === signature.size && cached.mtimeNs === signature.mtimeNs) {
    return cached.analysis;
  }
  const text2 = readBounded(path20);
  let analysis;
  if (executor === "claude") {
    analysis = parseClaude(text2);
  } else if (executor === "dsh") {
    analysis = parseDsh(text2);
  } else if (executor === "codex") {
    analysis = parseCodex(text2);
  } else {
    analysis = parseGeneric();
  }
  CACHE.set(key, { size: signature.size, mtimeNs: signature.mtimeNs, analysis });
  return analysis;
}
function readTelemetry(path20, executor) {
  return { ...analyzeStdout(path20, executor).telemetry };
}
function isDict(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isPyTruthy(value) {
  if (value === null || value === void 0 || value === false) return false;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") return value.length > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "object") return Object.keys(value).length > 0;
  return true;
}
function firstTruthy(...values) {
  for (const value of values) {
    if (isPyTruthy(value)) return value;
  }
  return void 0;
}
function toInt(value) {
  if (typeof value === "boolean") {
    return 0;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return 0;
    return Math.max(0, Math.trunc(value));
  }
  if (typeof value === "string" && /^[+-]?\d+$/.test(value.trim())) {
    return Math.max(0, Number.parseInt(value.trim(), 10));
  }
  return 0;
}
function oneLine(value, limit = 160) {
  const text2 = pyString(value).split(/\s+/).filter(Boolean).join(" ");
  if (text2.length <= limit) {
    return text2;
  }
  return `${text2.slice(0, Math.max(0, limit - 3))}...`;
}
function unwrapCommand(command) {
  const text2 = pyString(command).trim();
  const match = SHELL_WRAPPER_RE.exec(text2);
  if (!match) {
    return text2;
  }
  let payload = (match[1] ?? "").trim();
  if (payload.length >= 2 && payload[0] === payload[payload.length - 1] && ["'", '"'].includes(payload[0])) {
    payload = payload.slice(1, -1);
  }
  return payload.trim();
}
function classifyCommand(command) {
  if (!command) {
    return null;
  }
  if (TESTS_RE.test(command)) return "tests";
  if (TYPECHECK_RE.test(command)) return "typecheck";
  if (BUILD_RE.test(command)) return "build";
  if (LINT_RE.test(command)) return "lint";
  return null;
}
function failureDetail(output, command) {
  for (const line of output.split(/\r?\n/)) {
    if (/\b(failed|failure|error|traceback|not found|expected)\b/i.test(line)) {
      return oneLine(line, 140);
    }
  }
  return oneLine(command, 140) || "check failed";
}
function successDetail(name, output, command) {
  if (name === "tests") {
    let match = /(\d+)\s+(?:tests?|specs?)\s+passed/i.exec(output);
    if (!match) match = /Ran\s+(\d+)\s+tests?/i.exec(output);
    if (!match) match = /(\d+)\s+passed/i.exec(output);
    if (match) {
      return `${match[1]} tests passed`;
    }
  }
  return oneLine(command, 140);
}
function recordCheck(checks, command, success, output) {
  const name = classifyCommand(command);
  if (name === null) {
    return;
  }
  const detail = success ? successDetail(name, output, command) : failureDetail(output, command);
  checks[name] = { status: success ? "passed" : "failed", detail };
}
var Accumulator = class {
  telemetry = emptyTelemetry();
  checks = {};
  liveUncached = 0;
  liveCached = 0;
  liveCreation = 0;
  liveOutput = 0;
  liveTurns = 0;
  finalUsage = null;
  finalTurns = null;
  costUsd = null;
  markData() {
    this.telemetry.has_data = true;
  }
  addClaudeUsage(usage, final) {
    this.markData();
    const uncached = toInt(usage.input_tokens);
    const cached = toInt(usage.cache_read_input_tokens);
    const creation = toInt(usage.cache_creation_input_tokens);
    const output = toInt(usage.output_tokens);
    if (final) {
      this.finalUsage = { uncached, cached, creation, output };
      return;
    }
    this.liveUncached += uncached;
    this.liveCached += cached;
    this.liveCreation += creation;
    this.liveOutput += output;
  }
  addCodexUsage(usage) {
    this.markData();
    this.telemetry.input_tokens += toInt(usage.input_tokens);
    const cached = "cached_input_tokens" in usage ? usage.cached_input_tokens : usage.cache_read_input_tokens;
    this.telemetry.cached_input_tokens += toInt(cached);
    this.telemetry.output_tokens += toInt(usage.output_tokens);
  }
  finalizeClaude() {
    const tele = this.telemetry;
    let uncached;
    let cached;
    let creation;
    let output;
    if (this.finalUsage !== null) {
      uncached = this.finalUsage.uncached;
      cached = this.finalUsage.cached;
      creation = this.finalUsage.creation;
      output = this.finalUsage.output;
    } else {
      uncached = this.liveUncached;
      cached = this.liveCached;
      creation = this.liveCreation;
      output = this.liveOutput;
    }
    tele.input_tokens = uncached + cached + creation;
    tele.cached_input_tokens = cached;
    tele.cache_creation_tokens = creation;
    tele.output_tokens = output;
    tele.turns = this.finalTurns !== null ? this.finalTurns : this.liveTurns;
    tele.cost_usd = this.costUsd;
    return finalizeTelemetry(tele);
  }
  finalizeCodex(turns) {
    this.telemetry.turns = turns;
    return finalizeTelemetry(this.telemetry);
  }
};
function finalizeTelemetry(tele) {
  const inputTokens = tele.input_tokens;
  const cached = tele.cached_input_tokens;
  tele.net_new_input_tokens = Math.max(0, inputTokens - cached);
  tele.total_tokens = inputTokens + tele.output_tokens;
  tele.cache_hit_rate = inputTokens > 0 ? roundHalfEven(cached / inputTokens, 4) : null;
  return tele;
}
function* iterEvents(text2) {
  for (const rawLine of text2.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith("{")) {
      continue;
    }
    let event;
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }
    if (isDict(event)) {
      yield event;
    }
  }
}
function contentBlocks(message, fallback) {
  const content = isDict(message) ? message.content : fallback;
  if (Array.isArray(content)) {
    return content;
  }
  if (content === null || content === void 0) {
    return [];
  }
  return [content];
}
function parseClaude(text2) {
  const acc = new Accumulator();
  const toolCommands = /* @__PURE__ */ new Map();
  for (const event of iterEvents(text2)) {
    const eventType = event.type;
    if (eventType === "assistant") {
      acc.liveTurns += 1;
      acc.markData();
      const message = event.message;
      if (isDict(message)) {
        const usage = message.usage;
        if (isDict(usage)) {
          acc.addClaudeUsage(usage, false);
        }
      }
      for (const block of contentBlocks(message, event.content)) {
        if (!isDict(block) || block.type !== "tool_use") {
          continue;
        }
        acc.telemetry.tool_calls += 1;
        const toolInput = block.input;
        let command = isDict(toolInput) ? toolInput.command : null;
        command = command ? unwrapCommand(command) : "";
        if (command) {
          const toolId = String(firstTruthy(block.id, ""));
          if (toolId) {
            toolCommands.set(toolId, command);
          }
        }
      }
    } else if (eventType === "user") {
      const message = event.message;
      for (const block of contentBlocks(message, event.content)) {
        if (!isDict(block) || block.type !== "tool_result") {
          continue;
        }
        acc.markData();
        const isError = Boolean(block.is_error);
        const toolUseId = String(firstTruthy(block.tool_use_id, ""));
        const output = pyString(block.content);
        const command = toolCommands.get(toolUseId);
        if (command) {
          recordCheck(acc.checks, command, !isError, output);
        }
        if (isError) {
          acc.telemetry.total_errors += 1;
          acc.telemetry.consecutive_errors += 1;
        } else {
          acc.telemetry.consecutive_errors = 0;
        }
      }
    } else if (eventType === "result") {
      acc.markData();
      const usage = event.usage;
      if (isDict(usage)) {
        acc.addClaudeUsage(usage, true);
      }
      const numTurns = event.num_turns;
      if (typeof numTurns === "number" && Number.isInteger(numTurns) && numTurns >= 0) {
        acc.finalTurns = numTurns;
      }
      const cost = event.total_cost_usd;
      if (typeof cost === "number" && Number.isFinite(cost)) {
        acc.costUsd = cost;
      }
    }
  }
  return { telemetry: acc.finalizeClaude(), checks: acc.checks };
}
function parseCodex(text2) {
  const acc = new Accumulator();
  let turnCompleted = 0;
  let turnStarted = 0;
  for (const event of iterEvents(text2)) {
    const eventType = event.type;
    if (eventType === "turn.started") {
      turnStarted += 1;
      acc.markData();
      continue;
    }
    if (eventType === "turn.completed") {
      turnCompleted += 1;
      acc.markData();
      const usage = event.usage;
      if (isDict(usage)) {
        acc.addCodexUsage(usage);
      }
      continue;
    }
    if (eventType === "turn.failed" || eventType === "error") {
      acc.markData();
      acc.telemetry.total_errors += 1;
      acc.telemetry.consecutive_errors += 1;
      continue;
    }
    if (eventType !== "item.started" && eventType !== "item.completed") {
      continue;
    }
    const item = event.item;
    if (!isDict(item)) {
      continue;
    }
    acc.markData();
    const itemType = String(firstTruthy(item.type, ""));
    const status = String(firstTruthy(item.status, "")).trim().toLowerCase();
    if (eventType === "item.completed" && (itemType === "command_execution" || itemType === "mcp_tool_call")) {
      acc.telemetry.tool_calls += 1;
    }
    if (itemType === "error" || ["failed", "error", "cancelled", "canceled"].includes(status)) {
      acc.telemetry.total_errors += 1;
      acc.telemetry.consecutive_errors += 1;
      continue;
    }
    if (itemType === "command_execution" && eventType === "item.completed") {
      const command = unwrapCommand(item.command);
      const output = pyString(firstTruthy(item.aggregated_output, item.output, item.text));
      const exitCode = item.exit_code;
      if (typeof exitCode === "number" && Number.isInteger(exitCode)) {
        const success = exitCode === 0;
        recordCheck(acc.checks, command, success, output);
        if (success) {
          acc.telemetry.consecutive_errors = 0;
        } else {
          acc.telemetry.total_errors += 1;
          acc.telemetry.consecutive_errors += 1;
        }
      } else if (["completed", "success", "succeeded"].includes(status)) {
        acc.telemetry.consecutive_errors = 0;
      }
    }
    if (itemType === "mcp_tool_call" && eventType === "item.completed") {
      if (["completed", "success", "succeeded"].includes(status) || item.error === null || item.error === void 0) {
        acc.telemetry.consecutive_errors = 0;
      }
    }
  }
  const turns = turnCompleted ? turnCompleted : turnStarted;
  return { telemetry: acc.finalizeCodex(turns), checks: acc.checks };
}
function dshToolResultFailed(event) {
  const status = String(firstTruthy(event.status, "")).trim().toLowerCase();
  const resultText = pyString(firstTruthy(event.result, event.output, event.text, ""));
  return status !== "" && !["completed", "success", "ok"].includes(status) || Boolean(firstTruthy(event.isError, event.is_error, event.error)) || /\[exit code:\s*[1-9]\d*\]/i.test(resultText);
}
function parseDsh(text2) {
  const acc = new Accumulator();
  const toolCommands = /* @__PURE__ */ new Map();
  let turnStarted = 0;
  let turnEnded = 0;
  for (const event of iterEvents(text2)) {
    const eventType = event.type;
    if (eventType === "status") {
      const phase = String(firstTruthy(event.phase, "")).trim().toLowerCase();
      if (phase === "turn_start") {
        turnStarted += 1;
        acc.markData();
      } else if (phase === "turn_end") {
        turnEnded += 1;
        acc.markData();
        const reason = isDict(event.reason) ? event.reason.kind : event.reason;
        const kind = String(firstTruthy(reason, "")).trim().toLowerCase();
        if (kind && !["completed", "success", "ok"].includes(kind)) {
          acc.telemetry.total_errors += 1;
          acc.telemetry.consecutive_errors += 1;
        }
      } else if (phase === "step_end") {
        acc.markData();
        const usage = event.usage;
        if (isDict(usage)) {
          const uncached = toInt(firstTruthy(usage.inputTokens, usage.input_tokens, 0));
          const cached = toInt(
            firstTruthy(usage.cacheReadTokens, usage.cache_read_tokens, usage.cached_input_tokens, 0)
          );
          const creation = toInt(
            firstTruthy(
              usage.cacheWriteTokens,
              usage.cache_write_tokens,
              usage.cacheCreationTokens,
              usage.cache_creation_input_tokens,
              usage.cache_creation_tokens,
              0
            )
          );
          const output = toInt(firstTruthy(usage.outputTokens, usage.output_tokens, 0));
          acc.liveUncached += uncached;
          acc.liveCached += cached;
          acc.liveCreation += creation;
          acc.liveOutput += output;
        }
      }
      continue;
    }
    if (eventType === "tool_call") {
      acc.markData();
      acc.telemetry.tool_calls += 1;
      const callId = String(firstTruthy(event.callId, event.call_id, event.id, ""));
      const tool = String(firstTruthy(event.tool, event.name, "")).trim().toLowerCase();
      const input = event.input;
      const command = isDict(input) ? input.command : null;
      if (callId && command && ["bash", "shell", "pwsh"].includes(tool)) {
        toolCommands.set(callId, unwrapCommand(command));
      }
      continue;
    }
    if (eventType === "tool_result") {
      acc.markData();
      const callId = String(firstTruthy(event.callId, event.call_id, event.id, ""));
      const output = pyString(firstTruthy(event.result, event.output, event.text, ""));
      const failed = dshToolResultFailed(event);
      const command = toolCommands.get(callId);
      if (command) {
        recordCheck(acc.checks, command, !failed, output);
      }
      if (failed) {
        acc.telemetry.total_errors += 1;
        acc.telemetry.consecutive_errors += 1;
      } else {
        acc.telemetry.consecutive_errors = 0;
      }
      continue;
    }
    if (eventType === "error") {
      acc.markData();
      acc.telemetry.total_errors += 1;
      acc.telemetry.consecutive_errors += 1;
    }
  }
  const tele = acc.telemetry;
  tele.input_tokens = acc.liveUncached + acc.liveCached + acc.liveCreation;
  tele.cached_input_tokens = acc.liveCached;
  tele.cache_creation_tokens = acc.liveCreation;
  tele.output_tokens = acc.liveOutput;
  tele.turns = turnEnded > 0 ? turnEnded : turnStarted;
  tele.cost_usd = null;
  return { telemetry: finalizeTelemetry(tele), checks: acc.checks };
}
function parseGeneric() {
  return { telemetry: emptyTelemetry(), checks: {} };
}
function normalizeCheckStatus(value) {
  if (typeof value !== "string") {
    return null;
  }
  let status = value.trim().toLowerCase();
  const aliases = {
    pass: "passed",
    passing: "passed",
    success: "passed",
    ok: "passed",
    green: "passed",
    fail: "failed",
    failing: "failed",
    error: "failed",
    red: "failed",
    warn: "warning",
    warnings: "warning",
    skip: "unknown",
    skipped: "unknown",
    not_run: "unknown"
  };
  status = aliases[status] ?? status;
  return ALLOWED_CHECK_STATUSES.has(status) ? status : null;
}
function rawDecode(text2) {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = 0; i < text2.length; i += 1) {
    const ch = text2[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === "{" || ch === "[") {
      depth += 1;
    } else if (ch === "}" || ch === "]") {
      depth -= 1;
      if (depth === 0) {
        try {
          return JSON.parse(text2.slice(0, i + 1));
        } catch {
          return void 0;
        }
      }
    }
  }
  return void 0;
}
function extractVerificationJson(summaryText) {
  if (!summaryText || !summaryText.toLowerCase().includes("verification_json")) {
    return {};
  }
  const match = VERIFICATION_MARKER_RE.exec(summaryText);
  if (!match || match.index === void 0) {
    return {};
  }
  const tail = summaryText.slice(match.index + match[0].length);
  const start = tail.indexOf("{");
  if (start < 0) {
    return {};
  }
  const payload = rawDecode(tail.slice(start));
  if (!isDict(payload)) {
    return {};
  }
  return flattenVerificationPayload(payload);
}
function flattenVerificationPayload(payload) {
  const result = {};
  const absorb = (name, value) => {
    if (typeof name !== "string" || !(name in CHECK_LABELS)) {
      return;
    }
    let status = null;
    let detail = "";
    if (typeof value === "string") {
      status = normalizeCheckStatus(value);
    } else if (isDict(value)) {
      status = normalizeCheckStatus(value.status);
      detail = oneLine(firstTruthy(value.detail, ""), 160);
    }
    if (status) {
      result[name] = { status, detail };
    }
  };
  const checks = payload.checks;
  if (Array.isArray(checks)) {
    for (const entry of checks) {
      if (isDict(entry)) {
        absorb(entry.name, entry);
      }
    }
  }
  for (const name of Object.keys(CHECK_LABELS)) {
    if (name in payload) {
      absorb(name, payload[name]);
    }
  }
  return result;
}
function buildChecks(detected, summaryText = "") {
  const merged = {};
  for (const [name, value] of Object.entries(detected ?? {})) {
    if (name in CHECK_LABELS && isDict(value)) {
      const status = normalizeCheckStatus(value.status);
      if (status) {
        merged[name] = { status, detail: oneLine(firstTruthy(value.detail, ""), 160) };
      }
    }
  }
  Object.assign(merged, extractVerificationJson(summaryText));
  const checks = [];
  for (const name of CHECK_ORDER) {
    if (name === "lint" && !(name in merged)) {
      continue;
    }
    const entry = merged[name] ?? { status: "unknown", detail: "" };
    checks.push({
      name,
      label: CHECK_LABELS[name],
      status: entry.status,
      detail: entry.detail
    });
  }
  return checks;
}
function normalizeChangedPath(line) {
  let text2 = line.replace(/\s+$/, "").replace(/^"+|"+$/g, "");
  if (text2.length >= 3 && " MADRCU?!".includes(text2[0]) && " MADRCU?!".includes(text2[1]) && text2[2] === " ") {
    text2 = text2.slice(3);
  }
  text2 = text2.trim().replace(/^"+|"+$/g, "");
  const arrow = text2.indexOf(" -> ");
  if (arrow >= 0) {
    text2 = text2.slice(arrow + 4).trim();
  }
  return text2;
}
function diffScopePaths(changedFiles) {
  const paths = [];
  for (const line of changedFiles) {
    if (typeof line !== "string" || !line.trim()) {
      continue;
    }
    const changedPath = normalizeChangedPath(line);
    if (changedPath && !paths.includes(changedPath)) {
      paths.push(changedPath);
    }
  }
  return paths;
}
function matchesPrefix(path20, prefix) {
  const cleaned = prefix.trim().replace(/^\/+|\/+$/g, "");
  if (!cleaned || cleaned === ".") {
    return true;
  }
  return path20 === cleaned || path20.startsWith(`${cleaned}/`);
}
function buildDiffScope(changedFiles, filesChanged, diffStat, allowedPaths) {
  const paths = diffScopePaths(changedFiles ?? []);
  const stat = diffStat || "";
  const statFiles = /(\d+)\s+files?\s+changed/.exec(stat);
  const insertions = /(\d+)\s+insertions?\(\+\)/.exec(stat);
  const deletions = /(\d+)\s+deletions?\(-\)/.exec(stat);
  let fileCount = filesChanged;
  if (fileCount === null || fileCount === void 0 || fileCount < 0) {
    fileCount = paths.length;
  }
  if (statFiles) {
    fileCount = Math.max(fileCount, Number.parseInt(statFiles[1], 10));
  }
  const outside = [];
  const prefixes = (allowedPaths ?? []).filter((p) => typeof p === "string" && p.trim());
  if (prefixes.length > 0) {
    for (const path20 of paths) {
      if (!prefixes.some((prefix) => matchesPrefix(path20, prefix))) {
        outside.push(path20);
      }
    }
  }
  return {
    files_changed: fileCount,
    insertions: insertions ? Number.parseInt(insertions[1], 10) : 0,
    deletions: deletions ? Number.parseInt(deletions[1], 10) : 0,
    outside_allowed_paths: outside
  };
}
function diffCheck(diffScope) {
  const outside = diffScope.outside_allowed_paths || [];
  const filesChanged = Number(diffScope.files_changed || 0);
  let status;
  let detail;
  if (outside.length > 0) {
    status = "warning";
    detail = `outside scope: ${outside.slice(0, 3).join(", ")}`;
  } else if (filesChanged > 0) {
    status = "passed";
    detail = `${filesChanged} files (+${diffScope.insertions || 0} / -${diffScope.deletions || 0})`;
  } else {
    status = "unknown";
    detail = "";
  }
  return { name: "diff_scope", label: CHECK_LABELS.diff_scope, status, detail };
}
function computeGateStatus(input) {
  const normalized = String(input.status ?? "").trim().toLowerCase().replace(/-/g, "_");
  const review = input.review || notRequiredReview();
  const checks = input.checks;
  const diffScope = input.diffScope;
  if (FAILED_STATUSES.has(normalized)) {
    return "failed";
  }
  if (checks.some((check) => String(check.status) === "failed")) {
    return "failed";
  }
  if (review.status === "changes_requested") {
    return "failed";
  }
  if (input.loopHealth === "warning" || input.loopHealth === "tripped") {
    return "warning";
  }
  if ((diffScope.outside_allowed_paths || []).length > 0) {
    return "warning";
  }
  const realChecks = checks.filter((check) => check.name !== "diff_scope");
  if (realChecks.some((check) => String(check.status) === "warning")) {
    return "warning";
  }
  const hasPassedCheck = realChecks.some((check) => String(check.status) === "passed");
  if (RUNNING_STATUSES.has(normalized) || review.status === "pending") {
    return "pending";
  }
  if (normalized === "completed") {
    if (hasPassedCheck) {
      return "passed";
    }
    if (input.role === "explorer" || input.role === "reviewer") {
      return "passed";
    }
    return "unverified";
  }
  return "pending";
}
function buildVerification(input) {
  const finalChecks = input.checks.map((check) => ({ ...check }));
  finalChecks.push(diffCheck(input.diffScope));
  const reviewInfo2 = input.review || notRequiredReview();
  return {
    gate_status: computeGateStatus({
      status: input.status,
      checks: finalChecks,
      diffScope: input.diffScope,
      review: reviewInfo2,
      loopHealth: input.loopHealth ?? "ok",
      role: input.role,
      mode: input.mode
    }),
    checks: finalChecks,
    diff_scope: input.diffScope,
    review: reviewInfo2
  };
}
function peerSummary(meta) {
  const rawPath = meta.last_msg_path;
  if (typeof rawPath !== "string" || !rawPath) {
    return "";
  }
  return readBounded(rawPath, SUMMARY_SCAN_BYTES).trim();
}
function reviewIsBlocking(summary) {
  if (!summary) {
    return false;
  }
  if (NO_BLOCKING_RE.test(summary)) {
    return false;
  }
  return BLOCKING_REVIEW_RE.test(summary);
}
function computeReview(jobMeta, peers) {
  const jobId = jobMeta.job_id;
  const batchId = jobMeta.batch_id;
  const candidates = [];
  for (const peer of peers ?? []) {
    if (!isDict(peer) || peer.job_id === jobId) {
      continue;
    }
    if (peer.role !== "reviewer") {
      continue;
    }
    const dependsOn = peer.depends_on || [];
    if (!Array.isArray(dependsOn) || !dependsOn.includes(jobId)) {
      continue;
    }
    const peerBatch = peer.batch_id;
    if (batchId && peerBatch && peerBatch !== batchId) {
      continue;
    }
    candidates.push(peer);
  }
  if (candidates.length === 0) {
    return notRequiredReview();
  }
  const createdAt = (item) => {
    const value = Number(item.created_at || 0);
    return Number.isFinite(value) ? value : 0;
  };
  let reviewer = candidates[0];
  for (const candidate of candidates.slice(1)) {
    if (createdAt(candidate) > createdAt(reviewer)) {
      reviewer = candidate;
    }
  }
  const reviewerStatus = String(reviewer.status ?? "").trim().toLowerCase().replace(/-/g, "_");
  const summary = peerSummary(reviewer);
  const exitCode = reviewer.exit_code;
  const exitedNonzero = typeof exitCode === "number" && Number.isInteger(exitCode) && exitCode !== 0;
  let status;
  if (RUNNING_STATUSES.has(reviewerStatus)) {
    status = "pending";
  } else if (reviewerStatus === "completed") {
    status = exitedNonzero || reviewIsBlocking(summary) ? "changes_requested" : "approved";
  } else if (FAILED_STATUSES.has(reviewerStatus)) {
    status = "changes_requested";
  } else {
    status = "pending";
  }
  const reviewerExecutor = reviewer.executor;
  return {
    status,
    cross_reviewed: Boolean(
      reviewerExecutor && jobMeta.executor && reviewerExecutor !== jobMeta.executor
    ),
    reviewer_job_id: reviewer.job_id ?? null,
    reviewer_executor: reviewerExecutor ?? null,
    summary: oneLine(summary, 300) || null
  };
}
function evaluateLoopHealth(telemetry, options = {}) {
  if (options.timeoutReason === "loop_guard" || options.persisted === "tripped") {
    return ["tripped", "\u5FAA\u73AF\u7194\u65AD\uFF1A\u8FBE\u5230\u786C\u6027\u5FAA\u73AF/\u9884\u7B97\u4E0A\u9650"];
  }
  const tele = telemetry || {};
  const normalized = String(options.status ?? "").trim().toLowerCase().replace(/-/g, "_");
  const consecutive = toInt(tele.consecutive_errors);
  const turns = toInt(tele.turns);
  const totalTokens = toInt(tele.total_tokens);
  if (TERMINAL_STATUSES.has(normalized)) {
    if (normalized !== "completed" && consecutive >= WARN_CONSECUTIVE_ERRORS) {
      return ["warning", `\u8FDE\u7EED\u5DE5\u5177\u9519\u8BEF ${consecutive} \u6B21\uFF0C\u4EFB\u52A1\u672A\u6B63\u5E38\u5B8C\u6210`];
    }
    return ["ok", null];
  }
  const reasons = [];
  if (consecutive >= WARN_CONSECUTIVE_ERRORS) {
    reasons.push(`\u8FDE\u7EED\u5DE5\u5177\u9519\u8BEF ${consecutive} \u6B21\uFF0C\u53EF\u80FD\u5728\u53CD\u590D\u8BD5\u9519`);
  }
  if (turns >= WARN_TURNS) {
    reasons.push(`\u8F6E\u6B21\u504F\u591A\uFF08${turns} \u8F6E\uFF09`);
  }
  if (totalTokens >= WARN_TOTAL_TOKENS) {
    reasons.push(`token \u6D88\u8017\u504F\u9AD8\uFF08\u7EA6 ${(totalTokens / 1e6).toFixed(1)}M\uFF09`);
  }
  if (reasons.length > 0) {
    return ["warning", `${reasons.join("\uFF1B")}\uFF0C\u5EFA\u8BAE\u5173\u6CE8\u6216\u9002\u65F6\u5E72\u9884`];
  }
  return ["ok", null];
}
function telemetryOf(job) {
  return isDict(job.telemetry) ? job.telemetry : emptyTelemetry();
}
function verificationOf(job) {
  return isDict(job.verification) ? job.verification : {};
}
function hotspot(jobs) {
  let best = null;
  let bestScore = 0;
  let bestReason = null;
  for (const job of jobs) {
    const loopHealth = String(job.loop_health ?? "");
    const status = String(job.status ?? "").trim().toLowerCase().replace(/-/g, "_");
    const idleState2 = String(job.idle_state ?? "");
    const tele = telemetryOf(job);
    const consecutive = toInt(tele.consecutive_errors);
    const totalErrors = toInt(tele.total_errors);
    let reason = null;
    let score = 0;
    if (loopHealth === "tripped" || job.timeout_reason === "loop_guard") {
      score = 4;
      reason = "loop_guard";
    } else if (loopHealth === "warning") {
      score = 3;
      reason = "loop_warning";
    } else if (idleState2 === "stalled") {
      score = 3;
      reason = "stalled";
    } else if (idleState2 === "warn") {
      score = 2;
      reason = "idle_warning";
    } else if (status === "failed") {
      score = 2;
      reason = "job_failed";
    } else if (status === "running" && (consecutive > 0 || totalErrors > 0)) {
      score = 1;
      reason = "job_errors";
    }
    if (score > bestScore) {
      best = job;
      bestScore = score;
      bestReason = reason;
    }
  }
  if (best === null) {
    return [null, null];
  }
  return [best.job_id ?? null, bestReason];
}
function summarizeHealth(jobs) {
  const totals = {
    input_tokens: 0,
    cached_input_tokens: 0,
    cache_creation_tokens: 0,
    output_tokens: 0,
    net_new_input_tokens: 0,
    total_tokens: 0,
    total_turns: 0,
    total_errors: 0
  };
  const costs = [];
  const counts = {
    running_jobs: 0,
    completed_jobs: 0,
    failed_jobs: 0,
    warning_jobs: 0,
    loop_tripped_jobs: 0,
    gate_passed_jobs: 0,
    gate_warning_jobs: 0,
    gate_failed_jobs: 0,
    gate_unverified_jobs: 0
  };
  for (const job of jobs) {
    const tele = telemetryOf(job);
    for (const key of Object.keys(totals)) {
      const source = key === "total_turns" ? "turns" : key;
      totals[key] += toInt(tele[source]);
    }
    const cost = tele.cost_usd;
    if (typeof cost === "number" && Number.isFinite(cost)) {
      costs.push(cost);
    }
    const status = String(job.status ?? "").trim().toLowerCase();
    if (status === "running") {
      counts.running_jobs += 1;
    } else if (status === "completed") {
      counts.completed_jobs += 1;
    } else if (status === "failed") {
      counts.failed_jobs += 1;
    }
    const loopHealth = String(job.loop_health ?? "");
    if (loopHealth === "warning") {
      counts.warning_jobs += 1;
    }
    if (loopHealth === "tripped" || job.timeout_reason === "loop_guard") {
      counts.loop_tripped_jobs += 1;
    }
    const gate = String(verificationOf(job).gate_status ?? "");
    if (gate === "passed") {
      counts.gate_passed_jobs += 1;
    } else if (gate === "warning") {
      counts.gate_warning_jobs += 1;
    } else if (gate === "failed") {
      counts.gate_failed_jobs += 1;
    } else if (gate === "unverified") {
      counts.gate_unverified_jobs += 1;
    }
  }
  const inputTokens = totals.input_tokens;
  const [hotspotJobId, hotspotReason] = hotspot(jobs);
  return {
    total_jobs: jobs.length,
    ...counts,
    gate_verified_total: counts.gate_passed_jobs + counts.gate_warning_jobs + counts.gate_failed_jobs,
    ...totals,
    cache_hit_rate: inputTokens > 0 ? roundHalfEven(totals.cached_input_tokens / inputTokens, 4) : null,
    cost_usd: costs.length > 0 ? roundHalfEven(costs.reduce((sum, value) => sum + value, 0), 6) : null,
    hotspot_job_id: hotspotJobId,
    hotspot_reason: hotspotReason
  };
}

// src/agy_timing.ts
import * as fs3 from "node:fs";
import { createRequire } from "node:module";
var require2 = createRequire(import.meta.url);
function emptyTable() {
  return { steps: /* @__PURE__ */ new Map(), signature: null };
}
var sqliteModule;
var sqliteWarningShown = false;
var timingCache = /* @__PURE__ */ new Map();
var TIMING_CACHE_LIMIT = 32;
function loadSqlite() {
  if (sqliteModule !== void 0) {
    return sqliteModule;
  }
  try {
    sqliteModule = require2("node:sqlite");
  } catch {
    sqliteModule = null;
    if (!sqliteWarningShown) {
      sqliteWarningShown = true;
      process.emitWarning(
        "node:sqlite unavailable; AGY step timing will fall back to transcript timestamps"
      );
    }
  }
  return sqliteModule;
}
function readVarint(buffer, offset) {
  let value = 0;
  let shift = 0;
  let index = offset;
  while (index < buffer.length) {
    const byte = buffer[index];
    index += 1;
    value += (byte & 127) * 2 ** shift;
    if ((byte & 128) === 0) {
      return [value, index];
    }
    shift += 7;
    if (shift > 49) {
      return null;
    }
  }
  return null;
}
function scanFields(buffer) {
  const fields = [];
  let offset = 0;
  while (offset < buffer.length) {
    const tag = readVarint(buffer, offset);
    if (tag === null) return null;
    const key = tag[0];
    offset = tag[1];
    const field = Math.floor(key / 8);
    if (field <= 0) return null;
    const wire = key % 8;
    if (wire === 0) {
      const varint = readVarint(buffer, offset);
      if (varint === null) return null;
      fields.push({
        number: field,
        wire,
        value: varint[0],
        start: offset,
        end: varint[1]
      });
      offset = varint[1];
    } else if (wire === 2) {
      const length = readVarint(buffer, offset);
      if (length === null) return null;
      const start = length[1];
      const end = start + length[0];
      if (end > buffer.length) return null;
      fields.push({ number: field, wire, value: length[0], start, end });
      offset = end;
    } else if (wire === 1) {
      offset += 8;
    } else if (wire === 5) {
      offset += 4;
    } else {
      return null;
    }
    if (offset > buffer.length) return null;
  }
  return fields;
}
function timestampMs(buffer) {
  const fields = scanFields(buffer);
  if (fields === null) return null;
  let seconds = null;
  let nanos = null;
  for (const field of fields) {
    if (field.wire !== 0) continue;
    if (field.number === 1) seconds = field.value;
    if (field.number === 2) nanos = field.value;
  }
  if (seconds === null || seconds <= 0) return null;
  return seconds * 1e3 + Math.floor((nanos ?? 0) / 1e6);
}
function usageFrom(buffer) {
  const fields = scanFields(buffer);
  if (fields === null) return null;
  const values = /* @__PURE__ */ new Map();
  for (const field of fields) {
    if (field.wire !== 0) continue;
    values.set(field.number, field.value);
  }
  const output = values.get(3) ?? 0;
  const text2 = values.get(10) ?? 0;
  const thinking = values.get(9) ?? 0;
  if (output <= 0 && (values.get(2) ?? 0) <= 0) {
    return null;
  }
  return {
    input_tokens: values.get(2) ?? 0,
    output_tokens: output,
    cache_read_tokens: values.get(5) ?? 0,
    text_tokens: text2,
    thinking_tokens: thinking
  };
}
function decodeStepMetadata(metadata) {
  let started = null;
  let firstToken = null;
  let finished = null;
  let usage = null;
  const top = scanFields(metadata);
  if (top === null) return null;
  for (const field of top) {
    if (field.wire !== 2) continue;
    const payload = metadata.subarray(field.start, field.end);
    if (field.number === 1) started = timestampMs(payload);
    else if (field.number === 6) firstToken = timestampMs(payload);
    else if (field.number === 7) finished = timestampMs(payload);
    else if (field.number === 9) usage = usageFrom(payload);
  }
  if (started === null) return null;
  return {
    // A partial write can leave a timestamp pair out of order; never surface
    // a negative span.
    started_ms: started,
    first_token_ms: firstToken !== null && firstToken >= started ? firstToken : null,
    finished_ms: finished !== null && finished >= started ? finished : null,
    usage
  };
}
function timingSignature(dbPath) {
  try {
    const stat = fs3.statSync(dbPath);
    return `${stat.mtimeMs}:${stat.size}`;
  } catch {
    return null;
  }
}
function readAgyTiming(dbPath) {
  const signature = timingSignature(dbPath);
  if (signature === null) return emptyTable();
  const cached = timingCache.get(dbPath);
  if (cached !== void 0 && cached.signature === signature) {
    return cached;
  }
  const sqlite = loadSqlite();
  if (sqlite === null) return emptyTable();
  let db = null;
  try {
    db = new sqlite.DatabaseSync(dbPath, { readOnly: true });
    const rows = db.prepare("SELECT idx, metadata FROM steps WHERE metadata IS NOT NULL").all();
    const steps = /* @__PURE__ */ new Map();
    for (const row of rows) {
      if (row.metadata === null || row.metadata === void 0) continue;
      const index = Number(row.idx);
      if (!Number.isFinite(index)) continue;
      const decoded = decodeStepMetadata(
        Buffer.isBuffer(row.metadata) ? row.metadata : Buffer.from(row.metadata)
      );
      if (decoded !== null) steps.set(index, decoded);
    }
    const table = { steps, signature };
    if (timingCache.size >= TIMING_CACHE_LIMIT) {
      const oldest = timingCache.keys().next().value;
      if (oldest !== void 0) timingCache.delete(oldest);
    }
    timingCache.set(dbPath, table);
    return table;
  } catch {
    return emptyTable();
  } finally {
    try {
      db?.close();
    } catch {
    }
  }
}

// src/settings.ts
import * as fs4 from "node:fs";
import * as path3 from "node:path";

// src/constants.ts
import * as os from "node:os";
import * as path2 from "node:path";
import { fileURLToPath } from "node:url";
var PACKAGE_ID = "com.stn3.geminiron";
var SERVER_NAME = "geminiron";
var SERVER_VERSION = "0.2.0";
var PLUGIN_ROOT = path2.resolve(path2.dirname(fileURLToPath(import.meta.url)), "..");
function canonicalDefaultStateDir() {
  return path2.resolve(os.homedir(), ".gemini", "antigravity", "plugin_data", "geminiron");
}
var DEFAULT_STATE_DIR = canonicalDefaultStateDir();
function conversationBindingPath(stateDir = DEFAULT_STATE_DIR) {
  return path2.join(stateDir, "active_conversation.json");
}
function pendingCompletionsPath(stateDir = DEFAULT_STATE_DIR) {
  return path2.join(stateDir, "pending_completions.json");
}
function conversationIdlePath(conversationId, stateDir = DEFAULT_STATE_DIR) {
  return path2.join(stateDir, "conversation_state", `${conversationId}.json`);
}
function resolveStateDir(env = process.env) {
  for (const key of ["PLUGIN_DATA", "GEMINIRON_STATE_DIR"]) {
    const value = env[key];
    if (value && !value.includes("${")) {
      const expanded = value.startsWith("~") ? path2.join(os.homedir(), value.slice(1).replace(/^[/\\]/, "")) : value;
      return safeRealpath(path2.resolve(expanded));
    }
  }
  return canonicalDefaultStateDir();
}

// src/settings.ts
var EXECUTOR_NAMES = ["dsh", "claude", "codex"];
var GRANULARITIES = ["coarse", "balanced", "fine"];
var LANGUAGES = ["auto", "zh", "en"];
var DEFAULT_UNIFIED_SETTINGS = {
  delegation_granularity: "balanced",
  default_executor: "dsh",
  strict_delegate: true,
  poll_guard_enabled: true,
  context_warn_pct: 60,
  context_critical_pct: 80,
  ttl_warning_enabled: true,
  ttl_warning_minutes: 5,
  language: "auto",
  developer_tools_enabled: false,
  sidebar_title_status: true,
  env_overrides: {}
};
var SETTINGS_LIMITS = {
  context_warn_pct: [30, 90],
  context_critical_pct: [40, 98],
  ttl_warning_minutes: [1, 30]
};
var EXECUTOR_SET = new Set(EXECUTOR_NAMES);
var GRANULARITY_SET = new Set(GRANULARITIES);
var LANGUAGE_SET = new Set(LANGUAGES);
var REPORTED_WARNINGS = /* @__PURE__ */ new Set();
function reportWarning(signature, message) {
  if (REPORTED_WARNINGS.has(signature)) return;
  if (REPORTED_WARNINGS.size > 128) REPORTED_WARNINGS.clear();
  REPORTED_WARNINGS.add(signature);
  try {
    console.error(`[geminiron] ${message}`);
  } catch {
  }
}
function isDict2(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function clampInt(value, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, Math.trunc(value)));
}
function readJsonObject(target) {
  let raw;
  try {
    raw = fs4.readFileSync(target, "utf8");
  } catch (error) {
    if (error?.code !== "ENOENT") {
      reportWarning(
        `read:${target}:${error?.message ?? ""}`,
        `could not read ${target}: ${error?.message ?? String(error)}; using safe defaults`
      );
    }
    return {};
  }
  try {
    const parsed = JSON.parse(raw);
    if (!isDict2(parsed)) {
      reportWarning(
        `shape:${target}:${raw.length}`,
        `${target} must contain a JSON object; using safe defaults`
      );
      return {};
    }
    return parsed;
  } catch (error) {
    let stamp = "";
    try {
      const stat = fs4.statSync(target);
      stamp = `${stat.mtimeMs}:${stat.size}`;
    } catch {
      stamp = String(raw.length);
    }
    reportWarning(
      `parse:${target}:${stamp}`,
      `${target} is not valid JSON (${error?.message ?? String(error)}); using safe defaults`
    );
    return {};
  }
}
function configPath(stateDir) {
  return path3.join(stateDir, "config.json");
}
function readConfig(stateDir) {
  return readJsonObject(configPath(stateDir));
}
function normalizeExecutor(value) {
  if (typeof value !== "string") {
    return null;
  }
  const normalized = value.trim().toLowerCase();
  return EXECUTOR_SET.has(normalized) ? normalized : null;
}
function normalizeGranularity(value) {
  if (typeof value !== "string") {
    return null;
  }
  const normalized = value.trim().toLowerCase();
  return GRANULARITY_SET.has(normalized) ? normalized : null;
}
function normalizeLanguage(value) {
  if (typeof value !== "string") {
    return null;
  }
  const normalized = value.trim().toLowerCase();
  return LANGUAGE_SET.has(normalized) ? normalized : null;
}
var TRUTHY_ENV = /* @__PURE__ */ new Set(["1", "true", "yes", "on"]);
var FALSY_ENV = /* @__PURE__ */ new Set(["0", "false", "no", "off"]);
function normalizeBooleanSetting(value) {
  if (typeof value === "boolean") return value;
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  if (TRUTHY_ENV.has(normalized)) return true;
  if (FALSY_ENV.has(normalized)) return false;
  return null;
}
function readPluginConfig(pluginRoot) {
  if (!pluginRoot) {
    return {};
  }
  try {
    return readJsonObject(safeRealpath(path3.join(pluginRoot, "config.json")));
  } catch {
    return {};
  }
}
function resolveGranularity(stateDir, options = {}) {
  const env = options.env ?? process.env;
  const envValue2 = normalizeGranularity(env.GEMINIRON_GRANULARITY);
  if (envValue2) {
    return envValue2;
  }
  const stateValue = normalizeGranularity(
    readConfig(stateDir).delegation_granularity
  );
  if (stateValue) {
    return stateValue;
  }
  const pluginValue = normalizeGranularity(
    readPluginConfig(options.pluginRoot ?? PLUGIN_ROOT).delegation_granularity
  );
  if (pluginValue) {
    return pluginValue;
  }
  return DEFAULT_UNIFIED_SETTINGS.delegation_granularity;
}
function resolveDefaultExecutor(pluginRoot = PLUGIN_ROOT, stateDir, env = process.env) {
  const explicit = typeof env.GEMINIRON_DEFAULT_EXECUTOR === "string" ? env.GEMINIRON_DEFAULT_EXECUTOR.trim().toLowerCase() : "";
  if (explicit) {
    if (EXECUTOR_SET.has(explicit)) {
      return explicit;
    }
    throw new Error(
      `Invalid default executor '${explicit}' from GEMINIRON_DEFAULT_EXECUTOR. Expected one of ${JSON.stringify(EXECUTOR_NAMES)}.`
    );
  }
  if (stateDir) {
    const stateValue = normalizeExecutor(readConfig(stateDir).default_executor);
    if (stateValue) {
      return stateValue;
    }
  }
  const pluginValue = normalizeExecutor(readPluginConfig(pluginRoot).default_executor);
  if (pluginValue) {
    return pluginValue;
  }
  return "dsh";
}
function resolveDefaultExecutorSafe(pluginRoot = PLUGIN_ROOT, stateDir, env = process.env) {
  try {
    return resolveDefaultExecutor(pluginRoot, stateDir, env);
  } catch (error) {
    reportWarning(
      `env:GEMINIRON_DEFAULT_EXECUTOR:${String(env.GEMINIRON_DEFAULT_EXECUTOR ?? "")}`,
      `${error?.message ?? String(error)} Falling back to the persisted/default executor.`
    );
    const sanitized = { ...env };
    delete sanitized.GEMINIRON_DEFAULT_EXECUTOR;
    try {
      return resolveDefaultExecutor(pluginRoot, stateDir, sanitized);
    } catch {
      return "dsh";
    }
  }
}
function resolveStrictDelegate(stateDir, options = {}) {
  const env = options.env ?? process.env;
  const envValue2 = normalizeBooleanSetting(env.GEMINIRON_STRICT_DELEGATE);
  if (envValue2 !== null) return envValue2;
  const stateValue = readConfig(stateDir).strict_delegate;
  return typeof stateValue === "boolean" ? stateValue : DEFAULT_UNIFIED_SETTINGS.strict_delegate;
}
function resolvePollGuardEnabled(stateDir, options = {}) {
  const env = options.env ?? process.env;
  const disable = normalizeBooleanSetting(env.GEMINIRON_POLL_GUARD_DISABLE);
  if (disable !== null) return !disable;
  const stateValue = readConfig(stateDir).poll_guard_enabled;
  return typeof stateValue === "boolean" ? stateValue : DEFAULT_UNIFIED_SETTINGS.poll_guard_enabled;
}
function resolveSidebarTitleStatus(stateDir, options = {}) {
  const env = options.env ?? process.env;
  const envValue2 = normalizeBooleanSetting(env.GEMINIRON_SIDEBAR_TITLE_STATUS);
  if (envValue2 !== null) return envValue2;
  const stateValue = readConfig(stateDir).sidebar_title_status;
  return typeof stateValue === "boolean" ? stateValue : DEFAULT_UNIFIED_SETTINGS.sidebar_title_status;
}
function settingsEnvOverrides(env = process.env) {
  const overrides = {};
  if (normalizeGranularity(env.GEMINIRON_GRANULARITY)) {
    overrides.delegation_granularity = "GEMINIRON_GRANULARITY";
  }
  if (normalizeExecutor(env.GEMINIRON_DEFAULT_EXECUTOR) !== null) {
    overrides.default_executor = "GEMINIRON_DEFAULT_EXECUTOR";
  }
  if (normalizeBooleanSetting(env.GEMINIRON_STRICT_DELEGATE) !== null) {
    overrides.strict_delegate = "GEMINIRON_STRICT_DELEGATE";
  }
  if (normalizeBooleanSetting(env.GEMINIRON_POLL_GUARD_DISABLE) !== null) {
    overrides.poll_guard_enabled = "GEMINIRON_POLL_GUARD_DISABLE";
  }
  if (normalizeBooleanSetting(env.GEMINIRON_SIDEBAR_TITLE_STATUS) !== null) {
    overrides.sidebar_title_status = "GEMINIRON_SIDEBAR_TITLE_STATUS";
  }
  return overrides;
}
function readThresholds(config) {
  const warnRaw = config.context_warn_pct;
  const warn = typeof warnRaw === "number" && Number.isFinite(warnRaw) ? clampInt(warnRaw, ...SETTINGS_LIMITS.context_warn_pct) : DEFAULT_UNIFIED_SETTINGS.context_warn_pct;
  const criticalRaw = config.context_critical_pct;
  const minimum = Math.max(
    warn + 5,
    SETTINGS_LIMITS.context_critical_pct[0]
  );
  const maximum = SETTINGS_LIMITS.context_critical_pct[1];
  const candidate = typeof criticalRaw === "number" && Number.isFinite(criticalRaw) ? Math.trunc(criticalRaw) : DEFAULT_UNIFIED_SETTINGS.context_critical_pct;
  const critical = Math.min(maximum, Math.max(minimum, candidate));
  return {
    warn: Math.min(
      SETTINGS_LIMITS.context_warn_pct[1],
      Math.max(SETTINGS_LIMITS.context_warn_pct[0], warn)
    ),
    critical
  };
}
function readUnifiedSettings(stateDir, options = {}) {
  const config = readConfig(stateDir);
  const { warn, critical } = readThresholds(config);
  const ttlMinutesRaw = config.ttl_warning_minutes;
  const ttlMinutes = typeof ttlMinutesRaw === "number" && Number.isFinite(ttlMinutesRaw) ? clampInt(
    ttlMinutesRaw,
    SETTINGS_LIMITS.ttl_warning_minutes[0],
    SETTINGS_LIMITS.ttl_warning_minutes[1]
  ) : DEFAULT_UNIFIED_SETTINGS.ttl_warning_minutes;
  return {
    delegation_granularity: resolveGranularity(stateDir, options),
    // A malformed GEMINIRON_DEFAULT_EXECUTOR must never break a dashboard or
    // cockpit poll: report it once, then use the persisted/default executor.
    default_executor: resolveDefaultExecutorSafe(
      options.pluginRoot ?? PLUGIN_ROOT,
      stateDir,
      options.env ?? process.env
    ),
    strict_delegate: resolveStrictDelegate(stateDir, options),
    poll_guard_enabled: resolvePollGuardEnabled(stateDir, options),
    context_warn_pct: warn,
    context_critical_pct: critical,
    ttl_warning_enabled: typeof config.ttl_warning_enabled === "boolean" ? config.ttl_warning_enabled : DEFAULT_UNIFIED_SETTINGS.ttl_warning_enabled,
    ttl_warning_minutes: ttlMinutes,
    language: normalizeLanguage(config.language) ?? DEFAULT_UNIFIED_SETTINGS.language,
    developer_tools_enabled: typeof config.developer_tools_enabled === "boolean" ? config.developer_tools_enabled : DEFAULT_UNIFIED_SETTINGS.developer_tools_enabled,
    sidebar_title_status: resolveSidebarTitleStatus(stateDir, options),
    env_overrides: settingsEnvOverrides(options.env ?? process.env)
  };
}
var UNIFIED_KEYS = /* @__PURE__ */ new Set([
  "delegation_granularity",
  "default_executor",
  "strict_delegate",
  "poll_guard_enabled",
  "context_warn_pct",
  "context_critical_pct",
  "ttl_warning_enabled",
  "ttl_warning_minutes",
  "language",
  "developer_tools_enabled",
  "sidebar_title_status"
]);
var ENV_LOCKED_KEYS = {
  delegation_granularity: "delegation_granularity",
  default_executor: "default_executor",
  strict_delegate: "strict_delegate",
  poll_guard_enabled: "poll_guard_enabled",
  sidebar_title_status: "sidebar_title_status"
};
function pickUnifiedSettingsPatch(patch) {
  if (!isDict2(patch)) {
    throw new Error("settings must be an object.");
  }
  const picked = {};
  for (const key of Object.keys(patch)) {
    if (UNIFIED_KEYS.has(key)) {
      picked[key] = patch[key];
    }
  }
  return picked;
}
function requireNumber(value, key) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${key} must be a finite number.`);
  }
  return value;
}
function requireBoolean(value, key) {
  if (typeof value !== "boolean") {
    throw new Error(`${key} must be a boolean.`);
  }
  return value;
}
function requireIntegerInRange(value, key, minimum, maximum) {
  const number = requireNumber(value, key);
  if (!Number.isInteger(number)) {
    throw new Error(`${key} must be an integer.`);
  }
  if (number < minimum || number > maximum) {
    throw new Error(`${key} must be between ${minimum} and ${maximum}.`);
  }
  return number;
}
function validateSettingsPatch(patch, current = DEFAULT_UNIFIED_SETTINGS) {
  const updated = {};
  if ("delegation_granularity" in patch) {
    const value = normalizeGranularity(patch.delegation_granularity);
    if (value === null) {
      throw new Error(
        `Invalid granularity '${String(patch.delegation_granularity)}'. Expected one of ${JSON.stringify(GRANULARITIES)}.`
      );
    }
    updated.delegation_granularity = value;
  }
  if ("default_executor" in patch) {
    const value = normalizeExecutor(patch.default_executor);
    if (value === null) {
      throw new Error(
        `Invalid default executor '${String(patch.default_executor)}'. Expected one of ${JSON.stringify(EXECUTOR_NAMES)}.`
      );
    }
    updated.default_executor = value;
  }
  if ("strict_delegate" in patch) {
    updated.strict_delegate = requireBoolean(patch.strict_delegate, "strict_delegate");
  }
  if ("poll_guard_enabled" in patch) {
    updated.poll_guard_enabled = requireBoolean(
      patch.poll_guard_enabled,
      "poll_guard_enabled"
    );
  }
  let warn = current.context_warn_pct;
  let critical = current.context_critical_pct;
  const touchesWarn = "context_warn_pct" in patch;
  const touchesCritical = "context_critical_pct" in patch;
  if (touchesWarn) {
    warn = requireIntegerInRange(
      patch.context_warn_pct,
      "context_warn_pct",
      SETTINGS_LIMITS.context_warn_pct[0],
      SETTINGS_LIMITS.context_warn_pct[1]
    );
  }
  if (touchesCritical) {
    critical = requireIntegerInRange(
      patch.context_critical_pct,
      "context_critical_pct",
      SETTINGS_LIMITS.context_critical_pct[0],
      SETTINGS_LIMITS.context_critical_pct[1]
    );
  }
  if (touchesWarn || touchesCritical) {
    const coherentCritical = Math.min(
      SETTINGS_LIMITS.context_critical_pct[1],
      Math.max(critical, warn + 5)
    );
    updated.context_warn_pct = warn;
    updated.context_critical_pct = coherentCritical;
  }
  if ("ttl_warning_enabled" in patch) {
    updated.ttl_warning_enabled = requireBoolean(
      patch.ttl_warning_enabled,
      "ttl_warning_enabled"
    );
  }
  if ("ttl_warning_minutes" in patch) {
    updated.ttl_warning_minutes = requireIntegerInRange(
      patch.ttl_warning_minutes,
      "ttl_warning_minutes",
      SETTINGS_LIMITS.ttl_warning_minutes[0],
      SETTINGS_LIMITS.ttl_warning_minutes[1]
    );
  }
  if ("language" in patch) {
    const value = normalizeLanguage(patch.language);
    if (value === null) {
      throw new Error(
        `Invalid language '${String(patch.language)}'. Expected one of ${JSON.stringify(
          LANGUAGES
        )}.`
      );
    }
    updated.language = value;
  }
  if ("developer_tools_enabled" in patch) {
    updated.developer_tools_enabled = requireBoolean(
      patch.developer_tools_enabled,
      "developer_tools_enabled"
    );
  }
  if ("sidebar_title_status" in patch) {
    updated.sidebar_title_status = requireBoolean(
      patch.sidebar_title_status,
      "sidebar_title_status"
    );
  }
  return updated;
}
function updateUnifiedSettings(stateDir, patch, options = {}) {
  return withFileLock(configPath(stateDir), () => {
    const current = readUnifiedSettings(stateDir, options);
    const validated = validateSettingsPatch(patch, current);
    if (Object.keys(validated).length > 0) {
      const existing = readConfig(stateDir);
      fs4.mkdirSync(stateDir, { recursive: true });
      atomicWriteJson(configPath(stateDir), { ...existing, ...validated });
    }
    return readUnifiedSettings(stateDir, options);
  });
}
function resetUnifiedSettings(stateDir, options = {}) {
  return withFileLock(configPath(stateDir), () => {
    const existing = readConfig(stateDir);
    const overrides = settingsEnvOverrides(options.env ?? process.env);
    const next = { ...existing };
    for (const key of UNIFIED_KEYS) {
      const overrideKey = ENV_LOCKED_KEYS[key];
      if (overrideKey && overrides[overrideKey]) {
        continue;
      }
      next[key] = DEFAULT_UNIFIED_SETTINGS[key];
    }
    fs4.mkdirSync(stateDir, { recursive: true });
    atomicWriteJson(configPath(stateDir), next);
    return readUnifiedSettings(stateDir, options);
  });
}
function setDefaultExecutor(stateDir, executor, options = {}) {
  const normalized = normalizeExecutor(executor);
  if (normalized === null) {
    throw new Error(
      `Invalid default executor '${String(executor)}'. Expected one of ${JSON.stringify(EXECUTOR_NAMES)}.`
    );
  }
  updateUnifiedSettings(
    stateDir,
    { default_executor: normalized },
    { ...options, env: options.env ?? {} }
  );
  return normalizeExecutor(readConfig(stateDir).default_executor) ?? normalized;
}
function setDelegationGranularity(stateDir, granularity, options = {}) {
  const normalized = normalizeGranularity(granularity);
  if (normalized === null) {
    throw new Error(
      `Invalid granularity '${String(granularity)}'. Expected one of ${JSON.stringify(GRANULARITIES)}.`
    );
  }
  updateUnifiedSettings(
    stateDir,
    { delegation_granularity: normalized },
    { ...options, env: options.env ?? {} }
  );
  return normalizeGranularity(readConfig(stateDir).delegation_granularity) ?? normalized;
}

// src/context_monitor.ts
var SURFACE = "context_monitor";
var DEFAULT_WINDOW = "since_reset";
var VALID_WINDOWS = ["5h", "since_reset", "today", "7d", "all"];
var DEFAULT_SETTINGS = {
  delegation_granularity: DEFAULT_UNIFIED_SETTINGS.delegation_granularity,
  default_executor: DEFAULT_UNIFIED_SETTINGS.default_executor,
  strict_delegate: DEFAULT_UNIFIED_SETTINGS.strict_delegate,
  poll_guard_enabled: DEFAULT_UNIFIED_SETTINGS.poll_guard_enabled,
  context_warn_pct: DEFAULT_UNIFIED_SETTINGS.context_warn_pct,
  context_critical_pct: DEFAULT_UNIFIED_SETTINGS.context_critical_pct,
  ttl_warning_enabled: DEFAULT_UNIFIED_SETTINGS.ttl_warning_enabled,
  ttl_warning_minutes: DEFAULT_UNIFIED_SETTINGS.ttl_warning_minutes,
  language: DEFAULT_UNIFIED_SETTINGS.language,
  developer_tools_enabled: DEFAULT_UNIFIED_SETTINGS.developer_tools_enabled,
  sidebar_title_status: DEFAULT_UNIFIED_SETTINGS.sidebar_title_status
};
var INTERNAL_RESET_WEEKDAY = 4;
var INTERNAL_RESET_HOUR = 6;
var INTERNAL_WINDOW_OVERRIDE = 0;
var WEEKDAY_CN = ["\u5468\u4E00", "\u5468\u4E8C", "\u5468\u4E09", "\u5468\u56DB", "\u5468\u4E94", "\u5468\u516D", "\u5468\u65E5"];
var KNOWN_STEP_TYPES = /* @__PURE__ */ new Set([
  "USER_INPUT",
  "PLANNER_RESPONSE",
  "CHECKPOINT",
  "SYSTEM_MESSAGE",
  "GENERIC",
  "ERROR_MESSAGE"
]);
var MODEL_TURN_TYPES = /* @__PURE__ */ new Set(["PLANNER_RESPONSE"]);
var USAGE_TYPES = /* @__PURE__ */ new Set(["PLANNER_RESPONSE", "CHECKPOINT"]);
var DEFAULT_STATIC_OVERHEAD = 12e3;
var DEFAULT_CONTEXT_WINDOW = 512e3;
var CLAUDE_CONTEXT_WINDOW = 2e5;
var AUTOCOMPACT_RATIO = 0.05;
var MAX_TURNS = 120;
var MAX_CONVERSATIONS = 60;
var MAX_FILES = 400;
var UUID_CONVERSATION_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
var TRAJECTORY_DEFAULT_LIMIT = 160;
var TRAJECTORY_MAX_LIMIT = 800;
var TRAJECTORY_MAX_CALLS = 40;
var TRAJECTORY_DETAIL_CHARS = 12e4;
var TRAJECTORY_DETAIL_FIELD_CHARS = 6e4;
var TRAJECTORY_MAX_ACTIVITY_GAP_MS = 10 * 6e4;
var CJK_RE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uac00-\ud7af]/gu;
var FILE_URI_RE = /file:\/\/([^"'\\\s\]\},]+)/g;
var TITLE_RE = /title:\s*"((?:\\.|[^"\\])*)"/;
function nowLocal() {
  return /* @__PURE__ */ new Date();
}
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value) && !(value instanceof Date);
}
function asInt(value, fallback = 0) {
  if (typeof value === "boolean" || value === null || value === void 0) {
    return fallback;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? Math.trunc(value) : fallback;
  }
  if (typeof value === "bigint") {
    return Number(value);
  }
  if (typeof value === "string") {
    const text2 = value.trim();
    if (/^[+-]?\d+$/.test(text2)) {
      return Number.parseInt(text2, 10);
    }
  }
  return fallback;
}
function text(value) {
  if (value === null || value === void 0) {
    return "";
  }
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "boolean") {
    return value ? "True" : "False";
  }
  if (typeof value === "number" || typeof value === "bigint") {
    return String(value);
  }
  try {
    return pyStringify(value);
  } catch {
    return String(value);
  }
}
function pyJsonDumps(value) {
  if (value === null || value === void 0) {
    return "null";
  }
  if (typeof value === "string") {
    return JSON.stringify(value);
  }
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }
  if (typeof value === "number" || typeof value === "bigint") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((entry) => pyJsonDumps(entry)).join(", ")}]`;
  }
  if (typeof value === "object") {
    const body = Object.entries(value).map(([key, entry]) => `${JSON.stringify(key)}: ${pyJsonDumps(entry)}`).join(", ");
    return `{${body}}`;
  }
  return String(value);
}
function pyStripChars(value, chars) {
  let start = 0;
  let end = value.length;
  while (start < end && chars.includes(value[start])) {
    start += 1;
  }
  while (end > start && chars.includes(value[end - 1])) {
    end -= 1;
  }
  return value.slice(start, end);
}
function formatMonthDay(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
function formatLocalDateKey(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
function formatLocalIsoMinutes(date) {
  const iso2 = formatLocalIso(date);
  return `${iso2.slice(0, 16)}${iso2.slice(19)}`;
}
function iso(date) {
  return date === null || date === void 0 ? null : formatLocalIso(date);
}
function parseIsoLocal(value) {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    const parsed = new Date(value * 1e3);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  if (typeof value !== "string") {
    return null;
  }
  let source = value.trim();
  if (!source) {
    return null;
  }
  if (/[zZ]$/.test(source)) {
    source = `${source.slice(0, -1)}+00:00`;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,9}))?)?)?(Z|[+-]\d{2}:?\d{2})?$/.exec(
    source
  );
  if (match) {
    const [, yearText, monthText, dayText, hourText, minuteText, secondText, fraction, zone] = match;
    const year = Number(yearText);
    const month = Number(monthText);
    const day = Number(dayText);
    const hour = Number(hourText ?? "0");
    const minute = Number(minuteText ?? "0");
    const second = Number(secondText ?? "0");
    const millis = fraction ? Math.trunc(Number(`0.${fraction}`) * 1e3) : 0;
    let offsetMs = 0;
    if (zone) {
      if (zone !== "Z") {
        const zoneMatch = /^([+-])(\d{2}):?(\d{2})$/.exec(zone);
        const offsetMinutes = Number(zoneMatch[2]) * 60 + Number(zoneMatch[3]);
        offsetMs = (zoneMatch[1] === "-" ? -offsetMinutes : offsetMinutes) * 6e4;
      }
    }
    const wallClock = new Date(
      Date.UTC(year, month - 1, day, hour, minute, second, millis)
    );
    if (wallClock.getUTCFullYear() !== year || wallClock.getUTCMonth() !== month - 1 || wallClock.getUTCDate() !== day || wallClock.getUTCHours() !== hour || wallClock.getUTCMinutes() !== minute || wallClock.getUTCSeconds() !== second) {
      return null;
    }
    if (zone) {
      return new Date(wallClock.getTime() - offsetMs);
    }
    return new Date(
      year,
      month - 1,
      day,
      hour,
      minute,
      second,
      millis
    );
  }
  let normalized = source;
  if (/^\d{4}-\d{2}-\d{2} /.test(normalized)) {
    normalized = normalized.replace(" ", "T");
  }
  normalized = normalized.replace(/([+-]\d{2})(\d{2})$/, "$1:$2");
  normalized = normalized.replace(/\.(\d+)([+-]\d{2}:?\d{2})$/, (_match, digits, zone) => {
    const trimmed = digits.length > 3 ? digits.slice(0, 3) : digits.padEnd(3, "0");
    return `.${trimmed}${zone}`;
  });
  const epochSeconds = parseIsoTimestamp(normalized);
  if (epochSeconds === null) {
    return null;
  }
  return new Date(epochSeconds * 1e3);
}
function epoch(value) {
  if (typeof value === "boolean" || value === null || value === void 0) {
    return null;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  const parsed = parseIsoLocal(value);
  return parsed ? parsed.getTime() / 1e3 : null;
}
function estimateTokens(value) {
  const source = text(value);
  if (!source) {
    return 0;
  }
  const cjk = source.match(CJK_RE)?.length ?? 0;
  const other = Array.from(source).length - cjk;
  return Math.max(1, roundHalfEven(cjk * 0.75 + other * 0.26));
}
function snippet(value, limit = 60) {
  let cleaned = text(value).replace(/<[^>]{1,200}>/g, " ");
  cleaned = cleaned.replace(/\s+/g, " ").trim();
  const chars = Array.from(cleaned);
  if (chars.length <= limit) {
    return cleaned;
  }
  return `${chars.slice(0, Math.max(0, limit - 3)).join("").replace(/\s+$/, "")}...`;
}
function modelTier(model) {
  const name = model.toLowerCase();
  if (name.includes("flash")) {
    return "flash";
  }
  if (["high", "pro", "opus", "ultra", "xhigh"].some((token) => name.includes(token))) {
    return "high";
  }
  if (["medium", "sonnet", "haiku", "mini", "low"].some((token) => name.includes(token))) {
    return "medium";
  }
  return "other";
}
function windowLimitFor(model, override) {
  if (override > 0) {
    return Math.trunc(override);
  }
  return model.toLowerCase().includes("claude") ? CLAUDE_CONTEXT_WINDOW : DEFAULT_CONTEXT_WINDOW;
}
var CONTEXT_FIXED_BUCKET_KEYS = [
  "system_prompt",
  "system_tools",
  "mcp_tools",
  "skills",
  "memory_files"
];
function reconcileContextBuckets(bucketTokens, totalUsed) {
  const target = Math.max(
    0,
    Math.trunc(Number.isFinite(totalUsed) ? totalUsed : 0)
  );
  const keys = ["messages", "host_context", ...CONTEXT_FIXED_BUCKET_KEYS];
  for (const key of keys) {
    const value = bucketTokens[key];
    bucketTokens[key] = Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
  }
  const fixedSum = () => CONTEXT_FIXED_BUCKET_KEYS.reduce((sum2, key) => sum2 + bucketTokens[key], 0);
  let fixed = fixedSum();
  if (fixed > target) {
    const scale = target / fixed;
    for (const key of CONTEXT_FIXED_BUCKET_KEYS) {
      bucketTokens[key] = Math.floor(bucketTokens[key] * scale);
    }
    fixed = fixedSum();
    bucketTokens.messages = 0;
    bucketTokens.host_context = Math.max(0, target - fixed);
  } else {
    const messageBudget = Math.max(0, target - fixed);
    bucketTokens.messages = Math.min(bucketTokens.messages, messageBudget);
    bucketTokens.host_context = Math.max(
      0,
      messageBudget - bucketTokens.messages
    );
  }
  let sum = keys.reduce((total, key) => total + bucketTokens[key], 0);
  if (sum > target) {
    let excess = sum - target;
    for (const key of ["messages", "host_context", ...CONTEXT_FIXED_BUCKET_KEYS]) {
      const trim = Math.min(bucketTokens[key], excess);
      bucketTokens[key] -= trim;
      excess -= trim;
      if (excess === 0) break;
    }
  } else if (sum < target) {
    bucketTokens.host_context += target - sum;
  }
  sum = keys.reduce((total, key) => total + bucketTokens[key], 0);
  return sum;
}
function sessionUsageFromSteps(steps) {
  let uncached = 0;
  let cached = 0;
  let output = 0;
  let calls = 0;
  for (const step of steps) {
    if (step.type !== "PLANNER_RESPONSE") {
      continue;
    }
    const stepInput = Math.max(0, asInt(step.input_tokens));
    const stepCached = Math.max(0, asInt(step.cache_read_tokens));
    const stepOutput = Math.max(0, asInt(step.output_tokens));
    const explicit = step.has_token_data === true || stepInput > 0 || stepCached > 0 || stepOutput > 0;
    if (!explicit) {
      continue;
    }
    calls += 1;
    uncached += stepInput;
    cached += stepCached;
    output += stepOutput;
  }
  const inputTotal = uncached + cached;
  const total = inputTotal + output;
  return {
    uncached_input_tokens: uncached,
    cached_tokens: cached,
    output_tokens: output,
    input_total_tokens: inputTotal,
    total_tokens: total,
    cache_hit_rate: inputTotal > 0 ? roundHalfEven(cached / inputTotal, 4) : null,
    calls,
    has_data: calls > 0
  };
}
function average(values) {
  if (values.length === 0) {
    return 0;
  }
  return roundHalfEven(values.reduce((sum, value) => sum + value, 0) / values.length, 4);
}
function rate(part, total) {
  if (total <= 0) {
    return 0;
  }
  return roundHalfEven(part / total, 4);
}
function unescapePbtxt(source) {
  const out = [];
  const escapes = {
    n: "\n",
    t: "	",
    r: "\r",
    '"': '"',
    "\\": "\\"
  };
  let index = 0;
  while (index < source.length) {
    const char = source[index];
    if (char === "\\" && index + 1 < source.length) {
      const next = source[index + 1];
      if (next in escapes) {
        out.push(escapes[next]);
        index += 2;
        continue;
      }
      if (next === "u" && index + 6 <= source.length) {
        const digits = source.slice(index + 2, index + 6);
        if (/^[0-9a-fA-F]{4}$/.test(digits)) {
          const codePoint = Number.parseInt(digits, 16);
          out.push(String.fromCharCode(codePoint));
          index += 6;
          continue;
        }
      }
      out.push(next);
      index += 2;
      continue;
    }
    out.push(char);
    index += 1;
  }
  return out.join("");
}
function unquote(value) {
  const source = text(value).trim();
  if (source.length >= 2 && source[0] === source[source.length - 1] && (source[0] === '"' || source[0] === "'")) {
    if (source[0] === '"') {
      try {
        const parsed = JSON.parse(source);
        return typeof parsed === "string" ? parsed : source.slice(1, -1);
      } catch {
        return source.slice(1, -1);
      }
    }
    return source.slice(1, -1);
  }
  return source;
}
function argValue(args, ...names) {
  const lowered = {};
  for (const [key, value] of Object.entries(args)) {
    lowered[String(key).toLowerCase()] = value;
  }
  for (const name of names) {
    const key = name.toLowerCase();
    if (key in lowered) {
      const value = unquote(lowered[key]);
      if (value) {
        return value;
      }
    }
  }
  return "";
}
function expandUser(value) {
  if (value === "~") {
    return os2.homedir();
  }
  if (value.startsWith("~/")) {
    return path4.join(os2.homedir(), value.slice(2));
  }
  return value;
}
function firstNonEmpty(...values) {
  for (const value of values) {
    if (value instanceof URL) {
      return value.toString();
    }
    if (typeof value === "string" && value) {
      return value;
    }
  }
  return void 0;
}
function decodeUriBestEffort(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value.replace(/(?:%[0-9a-fA-F]{2})+/g, (sequence) => {
      const bytes = sequence.slice(1).split("%").map((hex) => Number.parseInt(hex, 16));
      return Buffer.from(bytes).toString("utf8");
    });
  }
}
function normPath(value) {
  const source = unquote(value);
  if (!source) {
    return "";
  }
  try {
    return safeRealpath(expandUser(source));
  } catch {
    return source;
  }
}
function normalizeToolCalls(value) {
  let items = value;
  if (typeof items === "string") {
    try {
      items = JSON.parse(items);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(items)) {
    return [];
  }
  const calls = [];
  for (const item of items) {
    if (!isRecord(item)) {
      continue;
    }
    const name = text(item.name);
    let args = item.args;
    if (typeof args === "string") {
      try {
        args = JSON.parse(args);
      } catch {
        args = { _raw: args };
      }
    }
    if (!isRecord(args)) {
      args = {};
    }
    const subCalls = item.sub_calls ?? item.subCalls ?? item.subtools ?? item.children;
    calls.push({
      name,
      args,
      call_id: text(item.call_id ?? item.callId ?? item.id) || null,
      status: text(item.status),
      sub_calls: normalizeToolCalls(subCalls)
    });
  }
  return calls;
}
function normalizeStepType(raw) {
  const value = text(raw).toUpperCase();
  return KNOWN_STEP_TYPES.has(value) ? value : "GENERIC";
}
function isDir(target) {
  try {
    return fs5.statSync(target).isDirectory();
  } catch {
    return false;
  }
}
function isFile(target) {
  try {
    return fs5.statSync(target).isFile();
  } catch {
    return false;
  }
}
function statSignature(target) {
  try {
    const stat = fs5.statSync(target, { bigint: true });
    return { mtimeNs: stat.mtimeNs, size: Number(stat.size) };
  } catch {
    return null;
  }
}
function readDirSafe(target) {
  try {
    return fs5.readdirSync(target);
  } catch {
    return [];
  }
}
function sortedEntries(target, predicate) {
  return readDirSafe(target).filter(predicate).sort((left, right) => left < right ? -1 : left > right ? 1 : 0);
}
function sameSignature(left, right) {
  return Boolean(
    left && right && left.mtimeNs === right.mtimeNs && left.size === right.size
  );
}
var ContextMonitor = class _ContextMonitor {
  antigravityDir;
  pluginsDir;
  stateDir;
  _clock;
  _analyzeStdout;
  _agyTimingReader;
  _transcriptCache = /* @__PURE__ */ new Map();
  _convCache = /* @__PURE__ */ new Map();
  /**
   * Projected trajectory turns and stats keyed by the conversation object.
   *
   * `_convCache` reuses the same object while the transcript signature is
   * unchanged, so a WeakMap hit means the projection is still valid. Both the
   * trajectory and stats tabs read this, which removes a repeated full
   * re-projection of every transcript row on each tab switch.
   */
  static _trajectoryProjectionCache = /* @__PURE__ */ new WeakMap();
  /**
   * On-disk mirror of the projection cache. A transcript is append-only, so
   * when its signature is unchanged the projected turns are still valid across
   * process restarts. Only the conversation currently being rebuilt is
   * serialized, and a corrupt or stale file falls back to a fresh projection.
   */
  _trajectoryDiskCache = /* @__PURE__ */ new Map();
  _trajectoryDiskCacheDir;
  _jobMetaCache = /* @__PURE__ */ new Map();
  _stdoutCache = /* @__PURE__ */ new Map();
  _mcpSig = null;
  _mcpData = [];
  _skillsSig = null;
  _skillsData = [];
  _fileTokenCache = /* @__PURE__ */ new Map();
  constructor(options, pluginsDir, stateDir, clock) {
    if (typeof options === "string" || options === null || options === void 0) {
      options = {
        antigravityDir: options ?? void 0,
        pluginsDir,
        stateDir,
        clock
      };
    }
    const home = os2.homedir();
    const managerState = options.jobManager?.stateDir instanceof URL ? fileURLToPath2(options.jobManager.stateDir) : options.jobManager?.stateDir;
    this.antigravityDir = path4.resolve(
      expandUser(
        firstNonEmpty(
          options.antigravityDir,
          process.env.ANTIGRAVITY_DIR,
          path4.join(home, ".gemini", "antigravity")
        )
      )
    );
    this.pluginsDir = path4.resolve(
      expandUser(
        firstNonEmpty(
          options.pluginsDir,
          process.env.ANTIGRAVITY_PLUGINS_DIR,
          path4.join(home, ".gemini", "config", "plugins")
        )
      )
    );
    const defaultStateDir = path4.join(this.antigravityDir, "plugin_data", "geminiron");
    this.stateDir = path4.resolve(
      expandUser(
        firstNonEmpty(
          options.stateDir,
          managerState,
          process.env.PLUGIN_DATA,
          process.env.GEMINIRON_STATE_DIR,
          defaultStateDir
        )
      )
    );
    const clockFn = options.clock ?? options.now ?? nowLocal;
    this._clock = () => {
      const value = clockFn();
      if (value instanceof Date) {
        return value;
      }
      if (Number.isFinite(value)) {
        return new Date(Math.abs(value) < 1e11 ? value * 1e3 : value);
      }
      return new Date(Number.NaN);
    };
    this._analyzeStdout = options.analyzeStdout ?? analyzeStdout;
    this._agyTimingReader = options.agyTiming ?? null;
    this._trajectoryDiskCacheDir = path4.join(this.stateDir, "trajectory-cache");
  }
  // -- settings ----------------------------------------------------------
  get antigravity_dir() {
    return this.antigravityDir;
  }
  get plugins_dir() {
    return this.pluginsDir;
  }
  get state_dir() {
    return this.stateDir;
  }
  /**
   * Retained for wire/back-compat with older callers. User settings no longer
   * live here; `<stateDir>/config.json` is the single source of truth.
   */
  get settingsPath() {
    return path4.join(this.stateDir, "config.json");
  }
  get settings_path() {
    return this.settingsPath;
  }
  /** Effective settings from `config.json` (env overrides applied). */
  loadSettings(options = {}) {
    let unified;
    try {
      unified = readUnifiedSettings(this.stateDir, options);
    } catch {
      unified = readUnifiedSettings(this.stateDir, {
        ...options,
        env: {}
      });
    }
    const { env_overrides: _envOverrides, ...settings } = unified;
    return { ...settings };
  }
  load_settings(options = {}) {
    return this.loadSettings(options);
  }
  /**
   * Persist a validated partial patch to `<stateDir>/config.json` and return
   * the effective settings. Unknown keys (legacy monitor fields) are ignored —
   * never written into `monitor_settings.json`, which is no longer authoritative.
   */
  updateSettings(changes) {
    const patch = changes ?? {};
    const unifiedPatch = pickUnifiedSettingsPatch(patch);
    if (Object.keys(unifiedPatch).length > 0) {
      updateUnifiedSettings(this.stateDir, unifiedPatch, { env: {} });
    }
    return this.loadSettings();
  }
  update_settings(changes) {
    return this.updateSettings(changes);
  }
  /** Restore every non-env-locked unified setting to its built-in default. */
  resetSettings(options = {}) {
    resetUnifiedSettings(this.stateDir, {
      env: options.env ?? process.env,
      pluginRoot: options.pluginRoot
    });
    return this.loadSettings(options);
  }
  reset_settings(options = {}) {
    return this.resetSettings(options);
  }
  // -- transcript parsing ------------------------------------------------
  _agyTiming(conversationId) {
    if (this._agyTimingReader !== null) {
      return this._agyTimingReader(conversationId);
    }
    return readAgyTiming(
      path4.join(this.antigravityDir, "conversations", `${conversationId}.db`)
    );
  }
  _agyTimingSignature(conversationId) {
    return timingSignature(
      path4.join(this.antigravityDir, "conversations", `${conversationId}.db`)
    ) ?? "missing";
  }
  _brainConversationDirs() {
    const brain = path4.join(this.antigravityDir, "brain");
    if (!isDir(brain)) return [];
    let conversationIds;
    try {
      conversationIds = fs5.readdirSync(brain);
    } catch {
      return [];
    }
    const entries = [];
    for (const conversationId of conversationIds) {
      const dir = path4.join(brain, conversationId);
      if (!isDir(dir)) continue;
      const transcript = path4.join(dir, ".system_generated", "logs", "transcript.jsonl");
      let mtimeMs = 0;
      try {
        mtimeMs = fs5.statSync(dir).mtimeMs;
      } catch {
        continue;
      }
      const transcriptSig = statSignature(transcript);
      if (transcriptSig) {
        mtimeMs = Math.max(mtimeMs, Number(transcriptSig.mtimeNs / 1000000n));
      }
      entries.push({ id: conversationId, dir, transcript, mtimeMs });
    }
    return entries.sort((left, right) => right.mtimeMs - left.mtimeMs);
  }
  _transcriptPaths() {
    const brain = path4.join(this.antigravityDir, "brain");
    if (!isDir(brain)) {
      return [];
    }
    let conversationIds;
    try {
      conversationIds = fs5.readdirSync(brain);
    } catch {
      return [];
    }
    const paths = [];
    for (const conversationId of conversationIds) {
      const candidate = path4.join(
        brain,
        conversationId,
        ".system_generated",
        "logs",
        "transcript.jsonl"
      );
      if (isFile(candidate)) {
        paths.push(candidate);
      }
    }
    return paths.map((target, index) => {
      const signature = statSignature(target);
      return { target, index, mtimeNs: signature?.mtimeNs ?? 0n };
    }).sort((left, right) => {
      if (left.mtimeNs > right.mtimeNs) return -1;
      if (left.mtimeNs < right.mtimeNs) return 1;
      return left.index - right.index;
    }).map((entry) => entry.target);
  }
  _parseTranscript(target, signature) {
    let content;
    try {
      content = fs5.readFileSync(target, "utf8");
    } catch {
      return [];
    }
    const steps = [];
    const lines = content.split(/\r\n|\n|\r/);
    for (let offset = 0; offset < lines.length; offset += 1) {
      const line = lines[offset].trim();
      if (!line) {
        continue;
      }
      let raw;
      try {
        raw = JSON.parse(line);
      } catch {
        continue;
      }
      if (!isRecord(raw)) {
        continue;
      }
      steps.push({
        step_index: asInt(raw.step_index, offset),
        source: text(raw.source),
        type: normalizeStepType(raw.type),
        created_at: parseIsoLocal(raw.created_at),
        model: text(raw.model),
        input_tokens: Math.max(0, asInt(raw.input_tokens)),
        cache_read_tokens: Math.max(0, asInt(raw.cache_read_tokens)),
        output_tokens: Math.max(0, asInt(raw.output_tokens)),
        has_token_data: "input_tokens" in raw || "cache_read_tokens" in raw || "output_tokens" in raw,
        content: text(raw.content),
        content_truncated: Array.isArray(raw.truncated_fields) && raw.truncated_fields.some((entry) => text(entry) === "content"),
        thinking: text(raw.thinking),
        tool_calls: normalizeToolCalls(raw.tool_calls),
        error: text(raw.error)
      });
    }
    let model = "";
    for (const step of steps) {
      if (step.model) {
        model = step.model;
      } else if (step.type === "CHECKPOINT") {
        step.model = model;
      }
    }
    this._transcriptCache.set(target, { signature, steps });
    return steps;
  }
  _loadTranscript(target) {
    const signature = statSignature(target);
    if (!signature) {
      this._transcriptCache.delete(target);
      return [];
    }
    const cached = this._transcriptCache.get(target);
    if (cached && sameSignature(cached.signature, signature)) {
      return cached.steps;
    }
    return this._parseTranscript(target, signature);
  }
  _annotationTitle(conversationId) {
    const target = path4.join(this.antigravityDir, "annotations", `${conversationId}.pbtxt`);
    let content;
    try {
      content = fs5.readFileSync(target, "utf8");
    } catch {
      return "";
    }
    const match = TITLE_RE.exec(content);
    return match ? unescapePbtxt(match[1]).trim() : "";
  }
  static _projectCandidates(steps) {
    const candidates = [];
    const scanStep = (step) => {
      FILE_URI_RE.lastIndex = 0;
      let match;
      while ((match = FILE_URI_RE.exec(step.content)) !== null) {
        let candidate = match[1].replace(/[/.,;]+$/, "");
        if (!candidate.startsWith("/")) {
          continue;
        }
        candidate = decodeUriBestEffort(candidate);
        if (candidate.includes("/.gemini/antigravity")) {
          continue;
        }
        if (!candidates.includes(candidate)) {
          candidates.push(candidate);
        }
      }
    };
    for (const step of steps) {
      if (step.type === "CHECKPOINT" || step.type === "SYSTEM_MESSAGE") {
        scanStep(step);
      }
    }
    if (candidates.length === 0) {
      for (const step of steps.slice(0, 6)) {
        if (step.type === "USER_INPUT") {
          scanStep(step);
        }
      }
    }
    return candidates;
  }
  _inferProject(steps, jobRoots, conversationId, jobs = []) {
    if (conversationId) {
      const related = jobs.filter(
        (job) => text(job.origin_conversation_id) === conversationId && text(job.project_root)
      ).sort((left, right) => asInt(right.start_epoch) - asInt(left.start_epoch));
      const live = related.find((job) => isDir(normPath(job.project_root)));
      if (live) {
        return normPath(live.project_root);
      }
    }
    const candidates = _ContextMonitor._projectCandidates(steps);
    if (candidates.length === 0) {
      return null;
    }
    const rootFor = (candidate) => {
      const normalized = normPath(candidate);
      for (const root of jobRoots) {
        if (normalized === root || normalized.startsWith(`${root}/`)) {
          return root;
        }
      }
      return null;
    };
    for (const candidate of candidates) {
      const root = rootFor(candidate);
      if (root !== null && isDir(root)) {
        return root;
      }
    }
    for (const candidate of candidates) {
      if (!isDir(candidate) && !isFile(candidate)) {
        continue;
      }
      const root = rootFor(candidate);
      return root ?? candidate;
    }
    for (const candidate of candidates) {
      const root = rootFor(candidate);
      if (root !== null) {
        return root;
      }
    }
    return candidates[0];
  }
  _scanConversations(jobRoots, jobs = []) {
    const conversations = [];
    const seenConversationIds = /* @__PURE__ */ new Set();
    const livePaths = /* @__PURE__ */ new Set();
    const rootsKey = [
      ...jobRoots,
      ...jobs.filter((job) => job.origin_conversation_id).map(
        (job) => `${text(job.origin_conversation_id)}:${text(job.project_root)}:${asInt(
          job.start_epoch
        )}`
      )
    ].join("|");
    for (const target of this._transcriptPaths()) {
      livePaths.add(target);
      if (conversations.length >= MAX_CONVERSATIONS * 2) {
        break;
      }
      const transcriptSig = statSignature(target);
      if (!transcriptSig) {
        this._transcriptCache.delete(target);
        this._convCache.delete(target);
        continue;
      }
      const conversationId = path4.basename(path4.dirname(path4.dirname(path4.dirname(target))));
      const annotationPath = path4.join(this.antigravityDir, "annotations", `${conversationId}.pbtxt`);
      const annotationSig = statSignature(annotationPath);
      const timingSig = this._agyTimingSignature(conversationId);
      const cacheKey2 = `${transcriptSig.mtimeNs}:${transcriptSig.size}:${annotationSig?.mtimeNs ?? 0n}:${annotationSig?.size ?? 0}:${timingSig}:${rootsKey}`;
      const cachedConv = this._convCache.get(target);
      if (cachedConv && cachedConv.key === cacheKey2) {
        conversations.push(cachedConv.data);
        seenConversationIds.add(conversationId);
        continue;
      }
      const cachedSteps = this._transcriptCache.get(target);
      const steps = cachedSteps && sameSignature(cachedSteps.signature, transcriptSig) ? cachedSteps.steps : this._parseTranscript(target, transcriptSig);
      if (steps.length === 0) {
        continue;
      }
      const conversation = this._buildConversation(
        conversationId,
        target,
        steps,
        jobRoots,
        jobs
      );
      if (conversation !== null) {
        conversation._trajectoryCacheKey = `${transcriptSig.mtimeNs}:${transcriptSig.size}:${timingSig}`;
        this._convCache.set(target, { key: cacheKey2, data: conversation });
        conversations.push(conversation);
        seenConversationIds.add(conversationId);
      }
    }
    for (const entry of this._brainConversationDirs()) {
      if (seenConversationIds.has(entry.id)) continue;
      if (!UUID_CONVERSATION_RE.test(entry.id)) continue;
      const conversation = this._buildConversation(entry.id, entry.transcript, [], jobRoots, jobs);
      if (!conversation) continue;
      const updated = new Date(entry.mtimeMs);
      conversation.updated_dt = updated;
      conversation.created_dt = updated;
      conversation.turns_count = 0;
      conversation.title = this._annotationTitle(entry.id) || `\u65B0\u4F1A\u8BDD ${path4.basename(entry.id).slice(0, 8)}`;
      conversations.push(conversation);
      seenConversationIds.add(entry.id);
    }
    for (const cachedPath of [...this._transcriptCache.keys()]) {
      if (!livePaths.has(cachedPath)) {
        this._transcriptCache.delete(cachedPath);
      }
    }
    for (const cachedPath of [...this._convCache.keys()]) {
      if (!livePaths.has(cachedPath)) {
        this._convCache.delete(cachedPath);
      }
    }
    conversations.sort((left, right) => right.updated_dt.getTime() - left.updated_dt.getTime());
    return conversations;
  }
  _buildConversation(conversationId, target, steps, jobRoots, jobs) {
    const userInputs = steps.filter((step) => step.type === "USER_INPUT");
    const firstUser = userInputs.length > 0 ? userInputs[0] : null;
    const annotation = this._annotationTitle(conversationId);
    const projectRoot = this._inferProject(steps, jobRoots, conversationId, jobs);
    let model = "";
    for (const step of steps) {
      if (step.type === "PLANNER_RESPONSE" && step.model) {
        model = step.model;
      }
    }
    if (!model) {
      for (let index = steps.length - 1; index >= 0; index -= 1) {
        if (steps[index].model) {
          model = steps[index].model;
          break;
        }
      }
    }
    let title;
    if (annotation) {
      title = annotation;
    } else if (firstUser !== null) {
      title = snippet(firstUser.content) || `\u5BF9\u8BDD ${path4.basename(conversationId).slice(0, 8)}`;
    } else if (steps.length === 0) {
      title = `\u65B0\u4F1A\u8BDD ${path4.basename(conversationId).slice(0, 8)}`;
    } else {
      title = `\u5B50\u4EE3\u7406\u4F1A\u8BDD ${path4.basename(conversationId).slice(0, 8)}`;
      for (const step of steps.slice(0, 8)) {
        if (step.type === "PLANNER_RESPONSE" && step.content) {
          const summarized = snippet(step.content);
          if (summarized) {
            title = `[\u5B50\u4EE3\u7406] ${summarized}`;
            break;
          }
        }
      }
    }
    const timestamps = steps.map((step) => step.created_at).filter((value) => value instanceof Date);
    let updatedDt;
    let createdDt;
    if (timestamps.length > 0) {
      updatedDt = new Date(Math.max(...timestamps.map((value) => value.getTime())));
      createdDt = new Date(Math.min(...timestamps.map((value) => value.getTime())));
    } else {
      try {
        updatedDt = createdDt = new Date(fs5.statSync(target).mtimeMs);
      } catch {
        updatedDt = createdDt = this._clock();
      }
    }
    const turns = this._buildTurns(steps);
    const latestUsage = _ContextMonitor._latestUsageStep(steps);
    const latestTurn = [...turns].reverse().find((turn) => turn.kind === "turn" && turn.in_active_window) ?? null;
    return {
      id: conversationId,
      path: target,
      title,
      project_root: projectRoot,
      project_name: projectRoot ? path4.basename(projectRoot) : "",
      model,
      model_tier: modelTier(model),
      steps,
      turns,
      latest_turn: latestTurn,
      latest_usage_step: latestUsage,
      total_used: latestUsage ? latestUsage.input_tokens + latestUsage.cache_read_tokens : 0,
      latest_cache_hit_rate: latestTurn ? latestTurn.cache_hit_rate : 0,
      turns_count: turns.filter((turn) => turn.kind === "turn").length,
      updated_dt: updatedDt,
      created_dt: createdDt,
      _agyTiming: this._agyTiming(conversationId)
    };
  }
  // -- turns -------------------------------------------------------------
  _jobRoots(jobs) {
    const roots = [];
    const seen = /* @__PURE__ */ new Set();
    for (const job of jobs) {
      if (!job.project_root) {
        continue;
      }
      const normalized = normPath(job.project_root);
      if (normalized && !seen.has(normalized)) {
        seen.add(normalized);
        roots.push(normalized);
      }
    }
    return roots;
  }
  static _trajectoryStepKind(step) {
    if (step.type === "USER_INPUT") return "user";
    if (step.type === "CHECKPOINT") return "compaction";
    if (step.type === "SYSTEM_MESSAGE") return "system";
    if (step.type === "ERROR_MESSAGE") return "error";
    if (step.type === "GENERIC") return step.status === "ERROR" ? "error" : "tool";
    if (step.status === "ERROR") return "error";
    return "assistant";
  }
  static _trajectoryCallParts(call) {
    const name = text(call.name);
    const args = isRecord(call.args) ? call.args : {};
    if (name === "call_mcp_tool") {
      const server = argValue(args, "ServerName", "server");
      const tool = argValue(args, "ToolName", "tool_name");
      const label = [server, tool].filter(Boolean).join(".") || "MCP \u5DE5\u5177";
      return { name, label, server: server || null, tool: tool || null };
    }
    return {
      name,
      label: _ContextMonitor._toolLabel({ tool_calls: [call] }) || name || "\u5DE5\u5177",
      server: null,
      tool: null
    };
  }
  static _trajectoryArgsPreview(call, limit = 160) {
    const args = isRecord(call.args) ? call.args : {};
    const name = text(call.name);
    const primary = name === "call_mcp_tool" ? argValue(args, "Arguments", "arguments") : argValue(
      args,
      "CommandLine",
      "command",
      "Path",
      "path",
      "TargetFile",
      "file_path",
      "Query",
      "query",
      "Prompt",
      "prompt"
    );
    const source = primary || (Object.keys(args).length ? pyJsonDumps(args) : "");
    return snippet(source, limit);
  }
  static _trajectoryUsage(step) {
    if (!USAGE_TYPES.has(step.type)) {
      return null;
    }
    const input = Math.max(0, asInt(step.input_tokens));
    const cacheRead = Math.max(0, asInt(step.cache_read_tokens));
    const output = Math.max(0, asInt(step.output_tokens));
    const prompt = input + cacheRead;
    return {
      input_tokens: input,
      cache_read_tokens: cacheRead,
      output_tokens: output,
      total_prompt_tokens: prompt,
      cache_hit_rate: rate(cacheRead, prompt)
    };
  }
  static _trajectoryCallId(step, call, index) {
    return text(call.call_id) || `s${asInt(step.step_index)}-c${index}`;
  }
  /** Strip AGY's Created/Completed banner from a tool result payload. */
  static _trajectoryResultText(step) {
    return text(step.content).replace(
      /^(?:Created At:[^\n]*\nCompleted At:[^\n]*\n)+/,
      ""
    ).trim();
  }
  /**
   * Read the first explicit tool span from a GENERIC payload.
   *
   * AGY writes `Created At` / `Completed At` into the result body. The row's
   * own `created_at` is the start of that span, not its completion, so using
   * it as an end boundary overstates every tool. Some payloads repeat the
   * pair; only the first pair belongs to this call.
   */
  static _trajectoryResultSpan(step) {
    const match = /(?:^|\n)Created At:\s*([^\n]+)\nCompleted At:\s*([^\n]+)/.exec(
      text(step.content)
    );
    if (!match) {
      return { start: null, end: null };
    }
    const start = parseIsoLocal(match[1].trim());
    const end = parseIsoLocal(match[2].trim());
    if (start === null || end === null || end.getTime() < start.getTime()) {
      return { start, end: null };
    }
    return { start, end };
  }
  static _trajectoryToolCallValue(step, call, index, result, startedAt, completedAt, parentCallId, depth) {
    const parts = _ContextMonitor._trajectoryCallParts(call);
    const callId = _ContextMonitor._trajectoryCallId(step, call, index);
    const created = startedAt ?? (result === null ? null : _ContextMonitor._trajectoryResultSpan(result).start) ?? (step.created_at instanceof Date ? step.created_at : null);
    const ended = completedAt ?? (result === null ? null : _ContextMonitor._trajectoryResultSpan(result).end) ?? null;
    const rawDuration = created !== null && ended !== null ? Math.max(0, ended.getTime() - created.getTime()) : null;
    const duration = rawDuration !== null && rawDuration > 0 && rawDuration <= TRAJECTORY_MAX_ACTIVITY_GAP_MS ? rawDuration : null;
    const subCalls = Array.isArray(call.sub_calls) ? call.sub_calls : [];
    return {
      name: parts.name,
      label: parts.label,
      server: parts.server,
      tool: parts.tool,
      args_preview: _ContextMonitor._trajectoryArgsPreview(call),
      has_detail: true,
      call_id: callId,
      call_index: index,
      parent_call_id: parentCallId,
      depth,
      status: text(result?.status) || text(call.status) || text(step.status),
      result_step_index: result !== null && Number.isFinite(asInt(result.step_index, Number.NaN)) ? asInt(result.step_index) : null,
      result_preview: result === null ? "" : text(result.status) === "ERROR" ? _ContextMonitor._trajectoryPreview(result, "error") : snippet(_ContextMonitor._trajectoryResultText(result), 120),
      // Nested dispatch has no independent start/end pair in AGY; copying the
      // parent span onto it would invent a measurement.
      duration_ms: depth > 0 ? null : duration,
      duration_estimated: depth > 0 ? false : duration !== null,
      subtools: subCalls.slice(0, TRAJECTORY_MAX_CALLS).map(
        (sub, subIndex) => _ContextMonitor._trajectoryToolCallValue(
          step,
          sub,
          subIndex,
          null,
          null,
          null,
          callId,
          depth + 1
        )
      )
    };
  }
  static _trajectoryTools(step, results = []) {
    const calls = Array.isArray(step.tool_calls) ? step.tool_calls : [];
    return calls.slice(0, TRAJECTORY_MAX_CALLS).map(
      (call, index) => _ContextMonitor._trajectoryToolCallValue(
        step,
        call,
        index,
        results[index] ?? null,
        null,
        null,
        null,
        0
      )
    );
  }
  static _trajectoryStepLabel(step, kind) {
    if (kind === "user") {
      return _ContextMonitor._trajectoryUserLabel(step);
    }
    if (kind === "compaction") {
      return "\u4E0A\u4E0B\u6587\u538B\u7F29";
    }
    if (kind === "system") {
      return "\u7CFB\u7EDF\u6D88\u606F";
    }
    if (kind === "tool") {
      const content = _ContextMonitor._trajectoryResultText(step) || text(step.content);
      const firstLine = content.split(/\r?\n/).find((line) => line.trim());
      return snippet(firstLine || "\u5DE5\u5177\u7ED3\u679C", 80);
    }
    if (kind === "error") {
      return snippet(step.error || step.content, 80) || "\u6267\u884C\u5931\u8D25";
    }
    const tools = _ContextMonitor._toolLabel(step);
    return tools || snippet(step.content, 80) || step.model || "\u6A21\u578B\u54CD\u5E94";
  }
  static _trajectoryRowLabel(seed) {
    if (seed.call === null) {
      return _ContextMonitor._trajectoryStepLabel(seed.source, seed.kind);
    }
    const parts = _ContextMonitor._trajectoryCallParts(seed.call);
    return parts.label || parts.name || "\u5DE5\u5177";
  }
  static _trajectoryUserText(step) {
    let source = text(step.content).replace(/<ADDITIONAL_METADATA>[\s\S]*?<\/ADDITIONAL_METADATA>/gi, " ").replace(/The current local time is:[^\n]*/gi, " ");
    const request = /<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/i.exec(source);
    if (request) {
      source = request[1];
    }
    return source.replace(/<\/?USER_REQUEST>/gi, " ").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  }
  static _trajectoryUserLabel(step) {
    return snippet(_ContextMonitor._trajectoryUserText(step), 80) || "\u7528\u6237\u8F93\u5165";
  }
  static _trajectoryTurnLabel(step) {
    return snippet(_ContextMonitor._trajectoryUserText(step), 48) || "\u7528\u6237\u8F93\u5165";
  }
  static _trajectoryPreview(step, kind) {
    if (kind === "error") {
      return snippet(step.error || step.content || "\u6267\u884C\u5931\u8D25", 160);
    }
    if (kind === "tool") {
      const firstLine = (_ContextMonitor._trajectoryResultText(step) || text(step.content)).split(/\r?\n/).map((line) => line.trim()).find(Boolean);
      return snippet(firstLine || "\u65E0\u8F93\u51FA", 120);
    }
    const source = text(step.content) || text(step.thinking);
    return snippet(source, 160);
  }
  /**
   * Project one ledger row. Message/ledger rows come straight from a
   * transcript row; tool rows are one call each, with the following GENERIC
   * rows bound to calls by index.
   */
  static _trajectorySeedStep(seed, position, previousBoundary, parentStepIndex, nativeTiming) {
    const step = seed.source;
    const kind = seed.kind;
    const created = step.created_at instanceof Date ? step.created_at : null;
    const resultSpan = seed.result === null ? { start: null, end: null } : _ContextMonitor._trajectoryResultSpan(seed.result);
    const resultEnd = seed.activityEnd ?? resultSpan.end;
    const startedAt = kind === "tool" && seed.call !== null ? seed.activityStart : kind === "assistant" || kind === "error" ? previousBoundary : null;
    const endedAt = kind === "tool" && seed.call !== null ? resultEnd : created;
    const rawDuration = startedAt !== null && endedAt !== null ? Math.max(0, endedAt.getTime() - startedAt.getTime()) : null;
    const duration = rawDuration !== null && rawDuration > 0 && rawDuration <= TRAJECTORY_MAX_ACTIVITY_GAP_MS ? rawDuration : null;
    const content = text(step.content);
    const thinking = text(step.thinking);
    const hasTools = Array.isArray(step.tool_calls) && step.tool_calls.length > 0;
    const native = kind === "assistant" && seed.call === null ? nativeTiming : null;
    const nativeStart = native?.started_ms ?? null;
    const nativeFirst = native?.first_token_ms ?? null;
    const nativeFinish = native?.finished_ms ?? null;
    const positiveSpan = (start, end) => start !== null && end !== null && end > start ? end - start : null;
    const nativeTtft = hasTools ? null : positiveSpan(nativeStart, nativeFirst);
    const nativeDecode = hasTools ? null : positiveSpan(nativeFirst, nativeFinish);
    const nativeModel = hasTools ? positiveSpan(nativeStart, nativeFirst) : positiveSpan(nativeStart, nativeFinish);
    const nativeTokens = native?.usage?.output_tokens ?? 0;
    const timingNative = native !== null && (nativeModel !== null || nativeTtft !== null);
    const calls = seed.call === null ? [] : [
      _ContextMonitor._trajectoryToolCallValue(
        step,
        seed.call,
        seed.callIndex ?? 0,
        seed.result,
        startedAt,
        resultEnd,
        seed.parentCallId,
        seed.depth
      )
    ];
    const label = _ContextMonitor._trajectoryRowLabel(seed);
    const preview = seed.result !== null ? snippet(_ContextMonitor._trajectoryResultText(seed.result), 160) : seed.call !== null ? _ContextMonitor._trajectoryArgsPreview(seed.call) : _ContextMonitor._trajectoryPreview(step, kind);
    return {
      step_index: position,
      kind,
      type: text(step.type),
      source: text(step.source),
      label,
      preview,
      created_at: timingNative && nativeStart !== null ? iso(new Date(nativeStart)) ?? "" : iso(duration !== null ? startedAt : created) ?? "",
      ended_at: timingNative && nativeStart !== null && nativeModel !== null ? iso(new Date(nativeStart + nativeModel)) : duration !== null ? iso(endedAt) : null,
      // AGY only persists a completion timestamp. For a model row, the span to
      // the next row covers inference plus tool dispatch; for an output row it
      // covers the tool itself. The UI must show the estimate marker.
      duration_ms: seed.kind === "subtool" ? null : timingNative && nativeModel !== null ? nativeModel : duration,
      // Every duration here is inferred from adjacent timestamps, including
      // tool outputs; none of them is a native start/end pair.
      duration_estimated: seed.kind === "subtool" ? false : timingNative && nativeModel !== null ? false : duration !== null,
      ttft_ms: nativeTtft,
      model_ms: timingNative && nativeModel !== null ? nativeModel : null,
      decode_ms: timingNative ? nativeDecode : null,
      decode_tokens: timingNative && nativeDecode !== null ? nativeTokens : 0,
      timing_native: timingNative,
      model: text(step.model),
      status: kind === "error" || seed.result !== null && text(seed.result.status) === "ERROR" ? "ERROR" : text(step.status),
      usage: seed.call === null ? _ContextMonitor._trajectoryUsage(step) : null,
      tool_calls: calls,
      text_len: seed.call === null ? content.length : 0,
      thinking_len: thinking.length,
      has_detail: Boolean(
        seed.call !== null || content || thinking || step.error
      ),
      source_step_index: Number.isFinite(asInt(step.step_index, Number.NaN)) ? asInt(step.step_index) : null,
      parent_step_index: parentStepIndex,
      depth: seed.call === null ? 0 : seed.depth + 1,
      call_id: seed.callId,
      call_index: seed.callIndex
    };
  }
  static _emptyUsage() {
    return {
      input_tokens: 0,
      cache_read_tokens: 0,
      output_tokens: 0,
      total_prompt_tokens: 0,
      cache_hit_rate: 0
    };
  }
  static _addUsage(total, step) {
    const usage = _ContextMonitor._trajectoryUsage(step);
    if (usage === null) {
      return;
    }
    total.input_tokens += usage.input_tokens;
    total.cache_read_tokens += usage.cache_read_tokens;
    total.output_tokens += usage.output_tokens;
    total.total_prompt_tokens += usage.total_prompt_tokens;
  }
  static _trajectoryStepDetail(turn, step) {
    const usage = step.usage;
    const directCalls = turn.steps.filter(
      (entry) => entry.kind === "tool" && entry.parent_step_index === step.step_index
    );
    const toolCounts = /* @__PURE__ */ new Map();
    for (const call of directCalls) {
      const name = call.tool_calls[0]?.label || call.label;
      toolCounts.set(name, (toolCounts.get(name) ?? 0) + 1);
    }
    const isModel = step.kind === "assistant";
    const modelMs = isModel ? step.model_ms ?? step.duration_ms : null;
    const output = usage?.output_tokens ?? 0;
    const decodeMs = isModel ? step.decode_ms : null;
    const decodeTokens = isModel ? step.decode_tokens : 0;
    const toolMs = step.kind === "tool" || step.kind === "error" ? step.duration_ms : null;
    return {
      step_index: step.step_index,
      kind: step.kind,
      label: step.label,
      detail: step.preview,
      status: step.status,
      started_at: step.created_at,
      context_tokens: usage?.total_prompt_tokens ?? 0,
      output_tokens: output,
      cache_read_tokens: usage?.cache_read_tokens ?? 0,
      cache_hit_rate: usage?.cache_hit_rate ?? 0,
      ttft_ms: isModel ? step.ttft_ms : null,
      model_ms: modelMs,
      decode_ms: decodeMs,
      decode_tokens: decodeTokens,
      tps: decodeMs !== null && decodeMs >= 20 && decodeTokens > 0 ? roundHalfEven(decodeTokens / decodeMs * 1e3, 1) : null,
      timing_native: step.timing_native,
      tool_ms: toolMs,
      wall_ms: step.duration_ms,
      tool_calls: [...toolCounts.entries()].map(([name, count]) => ({ name, count })),
      tool_errors: directCalls.filter(
        (call) => (call.tool_calls[0]?.status ?? "").toUpperCase() === "ERROR"
      ).length,
      tool_pending: directCalls.filter(
        (call) => (call.tool_calls[0]?.result_step_index ?? null) === null
      ).length
    };
  }
  /**
   * Flatten transcript rows into DSH-shaped cells.
   *
   * AGY records an assistant row with `tool_calls`, then one `GENERIC` row per
   * dispatched call. DSH renders one tool row per call, so bind those results
   * by index and drop the now-consumed result rows. A nested dispatch is only
   * emitted when the transcript itself carries `sub_calls`; no call hierarchy
   * is invented for ordinary tools.
   */
  static _trajectorySeeds(steps) {
    const seeds = [];
    let index = 0;
    const makeSeed = (kind, source, sourceIndex, options = {}) => ({
      kind,
      source,
      sourceIndex,
      call: options.call ?? null,
      callIndex: options.callIndex ?? null,
      result: options.result ?? null,
      activityStart: options.activityStart ?? null,
      activityEnd: options.activityEnd ?? null,
      callId: options.callId ?? null,
      parentCallId: options.parentCallId ?? null,
      depth: options.depth ?? 0,
      parent: options.parent ?? null
    });
    while (index < steps.length) {
      const step = steps[index];
      const kind = _ContextMonitor._trajectoryStepKind(step);
      if (kind !== "assistant") {
        seeds.push(makeSeed(kind, step, index));
        index += 1;
        continue;
      }
      seeds.push(makeSeed(kind, step, index));
      const assistantSeed = seeds[seeds.length - 1];
      let cursor = index + 1;
      const results = [];
      while (cursor < steps.length && steps[cursor].type === "GENERIC") {
        results.push(steps[cursor]);
        cursor += 1;
      }
      const calls = (Array.isArray(step.tool_calls) ? step.tool_calls : []).slice(
        0,
        TRAJECTORY_MAX_CALLS
      );
      let previousResult = step.created_at instanceof Date ? step.created_at : null;
      calls.forEach((call, callIndex) => {
        const result = results[callIndex] ?? null;
        const span = result === null ? { start: null, end: null } : _ContextMonitor._trajectoryResultSpan(result);
        const activityStart = span.start ?? previousResult;
        const callId = _ContextMonitor._trajectoryCallId(step, call, callIndex);
        const seed = makeSeed("tool", step, index, {
          call,
          callIndex,
          result,
          callId,
          parent: assistantSeed,
          activityStart,
          activityEnd: span.end
        });
        seeds.push(seed);
        const subCalls = Array.isArray(call.sub_calls) ? call.sub_calls : [];
        subCalls.slice(0, TRAJECTORY_MAX_CALLS).forEach((sub, subIndex) => {
          seeds.push(
            makeSeed("subtool", step, index, {
              call: sub,
              callIndex: subIndex,
              callId: _ContextMonitor._trajectoryCallId(step, sub, subIndex),
              parentCallId: callId,
              depth: 1,
              parent: seed
            })
          );
        });
        if (span.end !== null) {
          previousResult = span.end;
        }
      });
      for (let extra = calls.length; extra < results.length; extra += 1) {
        seeds.push(
          makeSeed(
            _ContextMonitor._trajectoryStepKind(results[extra]),
            results[extra],
            cursor - results.length + extra
          )
        );
      }
      index = cursor;
    }
    return seeds;
  }
  /**
   * Group AGY transcript rows into DSH-shaped turns.
   *
   * AGY writes a `USER_INPUT` row, then one `PLANNER_RESPONSE` per model step.
   * The `GENERIC` rows that follow a planner step are tool results, so they
   * belong to that step's turn rather than opening a new one. A `CHECKPOINT`
   * is a compaction boundary: rows before it stay in the ledger, but only rows
   * from the checkpoint onward sit in the live context window.
   */
  static _trajectoryTurns(steps, timing) {
    const turns = [];
    const seeds = _ContextMonitor._trajectorySeeds(steps);
    const parentIndexes = /* @__PURE__ */ new Map();
    const stepObjects = [];
    const seedByObject = /* @__PURE__ */ new Map();
    let previousBoundary = null;
    for (const [projected, seed] of seeds.entries()) {
      const parent = seed.parent === null ? null : parentIndexes.get(seed.parent) ?? null;
      const sourceIndex = asInt(seed.source.step_index, Number.NaN);
      const nativeTiming = timing !== null && Number.isFinite(sourceIndex) ? timing.steps.get(sourceIndex) ?? null : null;
      const step = _ContextMonitor._trajectorySeedStep(
        seed,
        projected,
        previousBoundary,
        parent,
        nativeTiming
      );
      parentIndexes.set(seed, step.step_index);
      stepObjects.push(step);
      seedByObject.set(step, seed);
      const resultEnd = seed.activityEnd ?? (seed.result === null ? null : _ContextMonitor._trajectoryResultSpan(seed.result).end);
      const sourceCreated = seed.source.created_at instanceof Date ? seed.source.created_at : null;
      if (seed.kind !== "subtool") {
        if (seed.kind === "tool" && seed.call !== null) {
          if (resultEnd !== null) previousBoundary = resultEnd;
        } else if (seed.kind === "tool") {
          if (sourceCreated !== null) previousBoundary = sourceCreated;
        } else if (sourceCreated !== null) {
          previousBoundary = sourceCreated;
        }
      }
    }
    let current = null;
    let turnNumber = 0;
    let pendingLabel = "";
    const openTurn = (label, kind, at) => {
      turnNumber = kind === "turn" ? turnNumber + 1 : turnNumber;
      const turn = {
        id: kind === "turn" ? `turn-${turnNumber}` : `between-${turnNumber || 0}-${turns.length}`,
        turn_number: turnNumber,
        kind,
        label,
        started_at: at,
        ended_at: at,
        steps: [],
        usage: _ContextMonitor._emptyUsage(),
        llm_ms: 0,
        tool_ms: 0,
        step_count: 0,
        wall_ms: null
      };
      turns.push(turn);
      return turn;
    };
    const stepEnd = (step) => step.ended_at || step.created_at;
    stepObjects.forEach((step) => {
      const kind = step.kind;
      if (kind === "compaction") {
        if (current === null) {
          current = openTurn("\u4E0A\u4E0B\u6587\u538B\u7F29", "between", step.created_at);
        }
        current.steps.push(step);
        current.ended_at = stepEnd(step) || current.started_at;
        current.step_count = current.steps.length;
        return;
      }
      if (kind === "user") {
        pendingLabel = _ContextMonitor._trajectoryTurnLabel(
          seedByObject.get(step)?.source ?? {}
        ) || "\u7528\u6237\u8F93\u5165";
        current = openTurn(pendingLabel, "turn", step.created_at);
        current.steps.push(step);
        current.ended_at = step.created_at || current.started_at;
        current.step_count = current.steps.length;
        return;
      }
      if (kind === "assistant") {
        if (current === null) {
          current = openTurn(pendingLabel || "\u6A21\u578B\u8C03\u7528", "turn", step.created_at);
        }
        current.steps.push(step);
        const seed = seedByObject.get(step);
        if (seed) {
          _ContextMonitor._addUsage(current.usage, seed.source);
        }
        current.ended_at = stepEnd(step) || current.ended_at;
        current.step_count = current.steps.length;
        return;
      }
      if (current === null) {
        current = openTurn(kind === "system" ? "\u7CFB\u7EDF\u6D88\u606F" : "\u5DE5\u5177\u8F93\u51FA", "between", step.created_at);
      }
      current.steps.push(step);
      current.ended_at = stepEnd(step) || current.ended_at;
      current.step_count = current.steps.length;
    });
    for (const turn of turns) {
      const startedMs = Date.parse(turn.started_at);
      const endedMs = Date.parse(turn.ended_at);
      turn.wall_ms = Number.isFinite(startedMs) && Number.isFinite(endedMs) ? Math.max(0, endedMs - startedMs) : null;
      turn.usage.cache_hit_rate = rate(
        turn.usage.cache_read_tokens,
        turn.usage.total_prompt_tokens
      );
      for (const step of turn.steps) {
        if (step.kind === "assistant") {
          turn.llm_ms += step.model_ms ?? step.duration_ms ?? 0;
        } else if ((step.kind === "tool" || step.kind === "subtool" || step.kind === "error") && step.duration_ms !== null) {
          turn.tool_ms += step.duration_ms;
        }
      }
    }
    return turns;
  }
  /**
   * Project one conversation into turns plus whole-conversation stats.
   *
   * A transcript only ever grows, so the projection is keyed on the transcript
   * signature: the in-memory WeakMap covers repeat tab switches, and the
   * on-disk mirror survives a plugin restart. Both are skipped the moment the
   * transcript grows.
   */
  _trajectoryProjection(conversation) {
    const cached = _ContextMonitor._trajectoryProjectionCache.get(conversation);
    if (cached !== void 0) return cached;
    const projection = this._readTrajectoryDiskCache(conversation) ?? (() => {
      const timing = conversation._agyTiming ?? null;
      const turns = _ContextMonitor._trajectoryTurns(
        conversation.steps,
        timing
      );
      return { turns, stats: _ContextMonitor._trajectoryStats(turns) };
    })();
    _ContextMonitor._trajectoryProjectionCache.set(conversation, projection);
    this._writeTrajectoryDiskCache(conversation, projection);
    return projection;
  }
  _trajectoryDiskCachePath(conversation) {
    const id = text(conversation.id);
    if (!id) return null;
    return path4.join(this._trajectoryDiskCacheDir, `${id.replace(/[^\w.-]/g, "_")}.json`);
  }
  _readTrajectoryDiskCache(conversation) {
    const key = text(conversation._trajectoryCacheKey);
    const target = this._trajectoryDiskCachePath(conversation);
    if (!key || target === null) return null;
    try {
      const cached = this._trajectoryDiskCache.get(target);
      if (cached && cached.key === key) {
        return { turns: cached.turns, stats: cached.stats };
      }
      const parsed = JSON.parse(fs5.readFileSync(target, "utf8"));
      if (parsed.v !== 2 || parsed.key !== key || !Array.isArray(parsed.turns)) {
        return null;
      }
      const entry = {
        key,
        turns: parsed.turns,
        stats: parsed.stats
      };
      this._trajectoryDiskCache.set(target, entry);
      return { turns: entry.turns, stats: entry.stats };
    } catch {
      return null;
    }
  }
  _writeTrajectoryDiskCache(conversation, projection) {
    const key = text(conversation._trajectoryCacheKey);
    const target = this._trajectoryDiskCachePath(conversation);
    if (!key || target === null) return;
    try {
      fs5.mkdirSync(this._trajectoryDiskCacheDir, { recursive: true });
      atomicWriteText(target, `${JSON.stringify({ v: 2, key, ...projection })}
`);
      this._trajectoryDiskCache.set(target, { key, ...projection });
      this._pruneTrajectoryDiskCache();
    } catch {
    }
  }
  /** Keep the cache bounded; the newest files survive. */
  _pruneTrajectoryDiskCache() {
    const limit = 24;
    try {
      const entries = fs5.readdirSync(this._trajectoryDiskCacheDir, { withFileTypes: true }).filter((entry) => entry.isFile() && entry.name.endsWith(".json")).map((entry) => {
        const file = path4.join(this._trajectoryDiskCacheDir, entry.name);
        try {
          return { file, mtimeMs: fs5.statSync(file).mtimeMs };
        } catch {
          return null;
        }
      }).filter((entry) => entry !== null).sort((left, right) => right.mtimeMs - left.mtimeMs);
      for (const entry of entries.slice(limit)) {
        try {
          fs5.unlinkSync(entry.file);
          this._trajectoryDiskCache.delete(entry.file);
        } catch {
        }
      }
    } catch {
    }
  }
  static _trajectoryStats(turns) {
    const totals = _ContextMonitor._emptyUsage();
    const byKind = {};
    const byTurn = [];
    let steps = 0;
    let llmMs = 0;
    let toolMs = 0;
    let decodeMs = 0;
    let decodeTokens = 0;
    let ttftMs = 0;
    let ttftSteps = 0;
    let nativeTiming = false;
    let countedTurns = 0;
    for (const turn of turns) {
      if (turn.kind === "turn") {
        countedTurns += 1;
      }
      for (const step of turn.steps) {
        if (step.kind === "assistant") {
          steps += 1;
          if (step.timing_native) {
            nativeTiming = true;
          }
        }
        byKind[step.kind] = (byKind[step.kind] ?? 0) + 1;
      }
      const startedMs = turn.started_at && Number.isFinite(Date.parse(turn.started_at)) ? Date.parse(turn.started_at) : null;
      const endedMs = turn.ended_at && Number.isFinite(Date.parse(turn.ended_at)) ? Date.parse(turn.ended_at) : null;
      const turnWall = startedMs !== null && endedMs !== null ? Math.max(0, endedMs - startedMs) : null;
      totals.input_tokens += turn.usage.input_tokens;
      totals.cache_read_tokens += turn.usage.cache_read_tokens;
      totals.output_tokens += turn.usage.output_tokens;
      totals.total_prompt_tokens += turn.usage.total_prompt_tokens;
      llmMs += turn.llm_ms;
      toolMs += turn.tool_ms;
      const modelSteps = turn.steps.filter(
        (step) => step.kind === "assistant" && step.usage !== null
      );
      const turnDecodeMs = modelSteps.reduce(
        (sum, step) => step.decode_ms !== null && step.decode_ms >= 20 ? sum + step.decode_ms : sum,
        0
      );
      const turnDecodeTokens = modelSteps.reduce(
        (sum, step) => step.decode_ms !== null && step.decode_ms >= 20 ? sum + step.decode_tokens : sum,
        0
      );
      const turnTtftMs = modelSteps.reduce(
        (sum, step) => sum + (step.ttft_ms ?? 0),
        0
      );
      const turnTtftSteps = modelSteps.filter(
        (step) => step.ttft_ms !== null
      ).length;
      decodeMs += turnDecodeMs;
      decodeTokens += turnDecodeTokens;
      ttftMs += turnTtftMs;
      ttftSteps += turnTtftSteps;
      const directCalls = turn.steps.filter(
        (step) => step.kind === "tool" || step.kind === "subtool"
      );
      const toolCounts = /* @__PURE__ */ new Map();
      for (const call of directCalls) {
        const name = call.tool_calls[0]?.label || call.label || "\u5DE5\u5177";
        toolCounts.set(name, (toolCounts.get(name) ?? 0) + 1);
      }
      const visibleContext = modelSteps.reduce(
        (last, step) => step.usage?.total_prompt_tokens ?? last,
        0
      );
      byTurn.push({
        turn_number: turn.turn_number,
        kind: turn.kind,
        label: turn.label,
        started_at: turn.started_at,
        ended_at: turn.ended_at,
        wall_ms: turnWall,
        steps: turn.steps.length,
        context_tokens: visibleContext,
        context_cumulative_tokens: turn.usage.total_prompt_tokens,
        input_tokens: turn.usage.input_tokens,
        cache_read_tokens: turn.usage.cache_read_tokens,
        output_tokens: turn.usage.output_tokens,
        total_prompt_tokens: turn.usage.total_prompt_tokens,
        cache_hit_rate: turn.usage.cache_hit_rate,
        llm_ms: turn.llm_ms,
        tool_ms: turn.tool_ms,
        ttft_ms: turnTtftSteps > 0 ? turnTtftMs : null,
        ttft_steps: turnTtftSteps,
        decode_ms: turnDecodeMs > 0 ? turnDecodeMs : null,
        decode_tokens: turnDecodeTokens,
        tps: turnDecodeMs > 0 && turnDecodeTokens > 0 ? roundHalfEven(turnDecodeTokens / turnDecodeMs * 1e3, 1) : null,
        tool_calls: [...toolCounts.entries()].map(([name, count]) => ({ name, count })),
        tool_errors: directCalls.filter(
          (call) => (call.tool_calls[0]?.status ?? "").toUpperCase() === "ERROR"
        ).length,
        events: turn.steps.filter(
          (step) => step.kind === "compaction" || step.kind === "system" || step.kind === "error"
        ).map((step) => _ContextMonitor._trajectoryStepDetail(turn, step)),
        step_details: turn.steps.filter((step) => step.kind === "assistant").map((step) => _ContextMonitor._trajectoryStepDetail(turn, step))
      });
    }
    totals.cache_hit_rate = rate(totals.cache_read_tokens, totals.total_prompt_tokens);
    return {
      turns: countedTurns,
      steps,
      llm_ms: llmMs,
      tool_ms: toolMs,
      ttft_ms: ttftSteps > 0 ? ttftMs : null,
      ttft_steps: ttftSteps,
      decode_ms: decodeMs > 0 ? decodeMs : null,
      decode_tokens: decodeTokens,
      input_tokens: totals.input_tokens,
      cache_read_tokens: totals.cache_read_tokens,
      output_tokens: totals.output_tokens,
      total_prompt_tokens: totals.total_prompt_tokens,
      cache_hit_rate: totals.cache_hit_rate,
      estimated: !nativeTiming,
      by_kind: byKind,
      by_turn: byTurn
    };
  }
  static _latestUsageStep(steps) {
    for (let index = steps.length - 1; index >= 0; index -= 1) {
      const step = steps[index];
      if (step.type === "CHECKPOINT") {
        return null;
      }
      if (MODEL_TURN_TYPES.has(step.type) && step.input_tokens + step.cache_read_tokens > 0) {
        return step;
      }
    }
    return null;
  }
  _buildTurns(steps) {
    let lastCheckpointPos = -1;
    steps.forEach((step, position) => {
      if (step.type === "CHECKPOINT") {
        lastCheckpointPos = position;
      }
    });
    const turns = [];
    let turnNumber = 0;
    let previousModelDt = null;
    let lastUserPos = -1;
    let lastUserText = "";
    let previousModelPos = -1;
    steps.forEach((step, position) => {
      if (step.type === "USER_INPUT") {
        lastUserPos = position;
        lastUserText = _ContextMonitor._trajectoryTurnLabel(step);
        return;
      }
      if (!USAGE_TYPES.has(step.type)) {
        return;
      }
      const created = step.created_at;
      const isCheckpoint = step.type === "CHECKPOINT";
      let kind;
      let label;
      let number;
      if (isCheckpoint) {
        kind = "checkpoint";
        label = "\u4E0A\u4E0B\u6587\u538B\u7F29\u68C0\u67E5\u70B9";
        number = turnNumber;
      } else {
        kind = "turn";
        number = turnNumber + 1;
        turnNumber = number;
        const triggered = Boolean(lastUserText) && lastUserPos > previousModelPos;
        label = triggered ? lastUserText : _ContextMonitor._toolLabel(step) || snippet(step.content) || step.model || "\u6A21\u578B\u8C03\u7528";
      }
      const inputTokens = step.input_tokens;
      const cacheTokens = step.cache_read_tokens;
      const promptTokens = inputTokens + cacheTokens;
      let gap = null;
      if (previousModelDt !== null && created !== null) {
        gap = roundHalfEven(
          Math.max(0, (created.getTime() - previousModelDt.getTime()) / 1e3),
          1
        );
      }
      turns.push({
        step_index: step.step_index,
        turn_number: number,
        kind,
        created_at: iso(created),
        model: step.model,
        model_tier: modelTier(step.model),
        label,
        input_tokens: inputTokens,
        cache_read_tokens: cacheTokens,
        output_tokens: step.output_tokens,
        total_prompt_tokens: promptTokens,
        cache_hit_rate: rate(cacheTokens, promptTokens),
        is_cold_start: Boolean(
          kind === "turn" && number > 1 && cacheTokens === 0 && inputTokens >= 15e3
        ),
        gap_sec: gap,
        in_active_window: position >= lastCheckpointPos,
        dt: created
      });
      if (created !== null) {
        previousModelDt = created;
      }
      previousModelPos = position;
    });
    return turns;
  }
  static _toolLabel(step) {
    for (const call of step.tool_calls) {
      const name = call.name;
      const args = call.args;
      if (name === "call_mcp_tool") {
        const server = argValue(args, "ServerName", "server");
        const tool = argValue(args, "ToolName", "tool_name");
        if (server || tool) {
          return snippet(`MCP: ${[server, tool].filter(Boolean).join(".")}`, 60);
        }
      }
      if (["read_file", "read", "view_file", "open_file"].includes(name)) {
        const target = argValue(args, "Path", "path", "TargetFile", "file_path");
        if (target) {
          return snippet(`\u8BFB\u53D6: ${path4.basename(target)}`, 60);
        }
      }
      if (["write_file", "edit_file", "replace_file_content"].includes(name)) {
        const target = argValue(args, "Path", "path", "TargetFile", "file_path");
        if (target) {
          return snippet(`\u7F16\u8F91: ${path4.basename(target)}`, 60);
        }
      }
      if (["run_command", "bash", "shell"].includes(name)) {
        const command = argValue(args, "CommandLine", "command", "cmd");
        if (command) {
          return snippet(`\u8FD0\u884C: ${command}`, 60);
        }
      }
      if (name && !["update_focus", "update_steps", "send_message"].includes(name)) {
        return snippet(name, 60);
      }
    }
    return "";
  }
  // -- MCP tools ---------------------------------------------------------
  _scanMcp() {
    const root = path4.join(this.antigravityDir, "mcp");
    const rootSignature = isDir(root) ? statSignature(root) : null;
    const signature = `${root}|${rootSignature?.mtimeNs ?? 0n}`;
    if (this._mcpSig === signature) {
      return this._mcpData;
    }
    const servers = [];
    if (isDir(root)) {
      for (const serverName of sortedEntries(root, (entry) => isDir(path4.join(root, entry)))) {
        const serverDir = path4.join(root, serverName);
        const tools = [];
        const schemaNames = sortedEntries(
          serverDir,
          (entry) => entry.endsWith(".json") && isFile(path4.join(serverDir, entry))
        );
        for (const schemaName of schemaNames) {
          const schemaPath = path4.join(serverDir, schemaName);
          let data;
          try {
            data = JSON.parse(fs5.readFileSync(schemaPath, "utf8"));
          } catch {
            continue;
          }
          if (!isRecord(data)) {
            continue;
          }
          const name = text(data.name) || path4.basename(schemaName, path4.extname(schemaName));
          const tokens = Math.max(25, estimateTokens(pyJsonDumps(data))) + 12;
          tools.push({ name, tokens, path: schemaPath });
        }
        if (tools.length > 0) {
          servers.push({ server: serverName, tools });
        }
      }
    }
    servers.sort((left, right) => {
      if (left.tools.length !== right.tools.length) {
        return right.tools.length - left.tools.length;
      }
      return left.server < right.server ? -1 : left.server > right.server ? 1 : 0;
    });
    this._mcpSig = signature;
    this._mcpData = servers;
    return servers;
  }
  _mcpContext(servers, activeSteps) {
    const [loadedNames, loadedPaths] = _ContextMonitor._loadedReferences(activeSteps);
    const detailServers = [];
    let loadedTotal = 0;
    let deferredTotal = 0;
    let loadedCount = 0;
    let deferredCount = 0;
    let totalCount = 0;
    for (const server of servers) {
      const toolsDetail = [];
      let serverLoaded = 0;
      let serverLoadedTokens = 0;
      let serverDeferredTokens = 0;
      for (const tool of server.tools) {
        totalCount += 1;
        const name = tool.name;
        const schemaPath = normPath(tool.path);
        const loaded = loadedNames.has(name.toLowerCase()) || loadedPaths.has(schemaPath) || [...loadedPaths].some((loadedPath) => loadedPath.endsWith(`/${server.server}/${name}.json`));
        const tokens = tool.tokens;
        if (loaded) {
          serverLoaded += 1;
          serverLoadedTokens += tokens;
          loadedCount += 1;
          loadedTotal += tokens;
        } else {
          serverDeferredTokens += tokens;
          deferredCount += 1;
          deferredTotal += tokens;
        }
        toolsDetail.push({ name, loaded, tokens });
      }
      detailServers.push({
        server: server.server,
        total_tools: server.tools.length,
        loaded_tools: serverLoaded,
        loaded_tokens: serverLoadedTokens,
        deferred_tokens: serverDeferredTokens,
        tools: toolsDetail.slice(0, 80)
      });
    }
    return {
      total_count: totalCount,
      loaded_count: loadedCount,
      deferred_count: deferredCount,
      loaded_tokens: loadedTotal,
      deferred_tokens: deferredTotal,
      servers: detailServers
    };
  }
  static _loadedReferences(activeSteps) {
    const names = /* @__PURE__ */ new Set();
    const paths = /* @__PURE__ */ new Set();
    for (const step of activeSteps) {
      for (const call of step.tool_calls) {
        const toolName = call.name.toLowerCase();
        const args = call.args;
        if (["call_mcp_tool", "mcp_tool", "invoke_mcp_tool"].includes(toolName)) {
          const name = argValue(args, "ToolName", "tool_name", "tool", "name");
          if (name) {
            names.add(name.toLowerCase());
          }
        }
        if (["read_file", "read", "view_file", "open_file", "read_text_file"].includes(toolName)) {
          const target = argValue(args, "Path", "path", "TargetFile", "file_path");
          if (target) {
            paths.add(normPath(target));
          }
        }
      }
    }
    return [names, paths];
  }
  // -- Skills ------------------------------------------------------------
  _skillPaths() {
    const entries = [];
    const builtin = path4.join(this.antigravityDir, "builtin", "skills");
    if (isDir(builtin)) {
      for (const name of sortedEntries(builtin, (entry) => isDir(path4.join(builtin, entry)))) {
        const candidate = path4.join(builtin, name, "SKILL.md");
        if (isFile(candidate)) {
          entries.push([candidate, "builtin"]);
        }
      }
    }
    if (isDir(this.pluginsDir)) {
      for (const pluginName of sortedEntries(
        this.pluginsDir,
        (entry) => isDir(path4.join(this.pluginsDir, entry))
      )) {
        const skillsDir = path4.join(this.pluginsDir, pluginName, "skills");
        if (!isDir(skillsDir)) {
          continue;
        }
        for (const skillName of sortedEntries(
          skillsDir,
          (entry) => isDir(path4.join(skillsDir, entry))
        )) {
          const candidate = path4.join(skillsDir, skillName, "SKILL.md");
          if (isFile(candidate)) {
            entries.push([candidate, "plugin"]);
          }
        }
      }
    }
    return entries;
  }
  _scanSkills() {
    const entries = this._skillPaths();
    const signature = entries.map(([target, source]) => {
      const stat = statSignature(target);
      return `${target}\0${source}\0${stat?.mtimeNs ?? -1n}\0${stat?.size ?? -1}`;
    }).join("");
    if (this._skillsSig === signature) {
      return this._skillsData;
    }
    const skills = [];
    for (const [target, source] of entries) {
      let content;
      try {
        content = fs5.readFileSync(target, "utf8");
      } catch {
        continue;
      }
      const meta = _ContextMonitor._frontmatter(content);
      const name = meta.name || path4.basename(path4.dirname(target));
      const description = meta.description || "";
      skills.push({
        name,
        description,
        source,
        path: normPath(target),
        tokens: Math.max(1, estimateTokens(content))
      });
    }
    this._skillsSig = signature;
    this._skillsData = skills;
    return skills;
  }
  static _frontmatter(content) {
    if (!content.startsWith("---")) {
      return {};
    }
    const end = content.indexOf("\n---", 3);
    if (end === -1) {
      return {};
    }
    const block = content.slice(3, end);
    const meta = {};
    let key = null;
    for (const line of block.split(/\r\n|\n|\r/)) {
      if (!line.trim()) {
        continue;
      }
      if (/^[A-Za-z0-9_-]+\s*:/.test(line)) {
        const [name, ...rest] = line.split(":");
        key = name.trim();
        meta[key] = pyStripChars(
          pyStripChars(rest.join(":").trim(), '"'),
          "'"
        );
      } else if (key && (line.startsWith(" ") || line.startsWith("	"))) {
        const continuation = line.trim();
        if (continuation) {
          meta[key] = `${meta[key] ?? ""} ${continuation}`.trim();
        }
      }
    }
    return meta;
  }
  _skillsContext(skills, activeSteps) {
    const [, loadedPaths] = _ContextMonitor._loadedReferences(activeSteps);
    const items = [];
    let indexTokens = 0;
    let loadedTokens = 0;
    let deferredTokens = 0;
    let loadedCount = 0;
    for (const skill of skills) {
      const catalog = `- ${skill.name}: ${skill.description}`.trim();
      indexTokens += estimateTokens(catalog);
      const loaded = loadedPaths.has(skill.path);
      if (loaded) {
        loadedCount += 1;
        loadedTokens += skill.tokens;
      } else {
        deferredTokens += skill.tokens;
      }
      items.push({
        name: skill.name,
        source: skill.source,
        loaded,
        tokens: skill.tokens,
        path: skill.path
      });
    }
    return {
      total_count: skills.length,
      loaded_count: loadedCount,
      index_tokens: indexTokens,
      loaded_tokens: loadedTokens,
      deferred_tokens: deferredTokens,
      items: items.slice(0, 300)
    };
  }
  // -- Memory / rules ----------------------------------------------------
  _cachedFileTokens(target) {
    const signature = statSignature(target);
    if (!signature) {
      return 0;
    }
    const cached = this._fileTokenCache.get(target);
    if (cached && sameSignature(cached, signature)) {
      return cached.tokens;
    }
    let content;
    try {
      content = fs5.readFileSync(target, "utf8");
    } catch {
      return 0;
    }
    const tokens = Math.max(1, estimateTokens(content));
    this._fileTokenCache.set(target, { ...signature, tokens });
    return tokens;
  }
  _memoryFiles(projectRoot) {
    const entries = [];
    const seen = /* @__PURE__ */ new Set();
    const add = (target, kind) => {
      const key = normPath(target);
      if (!key || seen.has(key)) {
        return;
      }
      seen.add(key);
      entries.push([target, kind]);
    };
    if (isDir(this.pluginsDir)) {
      for (const pluginName of sortedEntries(
        this.pluginsDir,
        (entry) => isDir(path4.join(this.pluginsDir, entry))
      )) {
        const rulesDir = path4.join(this.pluginsDir, pluginName, "rules");
        if (!isDir(rulesDir)) {
          continue;
        }
        for (const name of sortedEntries(rulesDir, (entry) => {
          const target = path4.join(rulesDir, entry);
          return isFile(target) && [".md", ".mdc"].includes(path4.extname(target).toLowerCase());
        })) {
          add(path4.join(rulesDir, name), "rule");
        }
      }
    }
    if (projectRoot) {
      const root = expandUser(projectRoot);
      for (const name of ["AGENTS.md", "CLAUDE.md"]) {
        const candidate = path4.join(root, name);
        if (isFile(candidate)) {
          add(candidate, "workspace");
        }
      }
      const rulesDir = path4.join(root, ".gemini", "rules");
      if (isDir(rulesDir)) {
        for (const name of sortedEntries(rulesDir, (entry) => {
          const target = path4.join(rulesDir, entry);
          return entry.endsWith(".md") && isFile(target);
        })) {
          add(path4.join(rulesDir, name), "workspace");
        }
      }
    }
    const knowledge = path4.join(this.antigravityDir, "knowledge");
    if (isDir(knowledge)) {
      const found = [];
      const walk = (directory) => {
        let names;
        try {
          names = fs5.readdirSync(directory);
        } catch {
          return;
        }
        names.sort((left, right) => left < right ? -1 : left > right ? 1 : 0);
        for (const name of names) {
          const target = path4.join(directory, name);
          if (isDir(target)) {
            walk(target);
          } else if (name.endsWith(".md") && isFile(target)) {
            found.push(target);
          }
        }
      };
      walk(knowledge);
      for (const target of found.sort((left, right) => left < right ? -1 : left > right ? 1 : 0).slice(0, MAX_FILES)) {
        add(target, "knowledge");
      }
    }
    return entries.map(([target, kind]) => ({
      name: kind === "knowledge" ? path4.relative(knowledge, target) : path4.basename(target, path4.extname(target)),
      kind,
      tokens: this._cachedFileTokens(target),
      path: normPath(target)
    }));
  }
  // -- contexts ----------------------------------------------------------
  static _measureMessages(activeSteps, latestCheckpoint) {
    let total = 0;
    for (const step of activeSteps) {
      if (step.type === "USER_INPUT") {
        total += estimateTokens(step.content);
      } else if (step.type === "PLANNER_RESPONSE") {
        total += estimateTokens(step.content);
        total += estimateTokens(step.thinking);
        if (step.tool_calls.length > 0) {
          total += estimateTokens(pyJsonDumps(step.tool_calls));
        }
      } else if (step.type === "GENERIC" || step.type === "SYSTEM_MESSAGE") {
        total += estimateTokens(step.content);
      }
    }
    if (latestCheckpoint !== null && activeSteps.length > 0 && activeSteps[0] === latestCheckpoint) {
      const summaryTokens = Math.max(
        estimateTokens(latestCheckpoint.content),
        Math.max(0, asInt(latestCheckpoint.output_tokens))
      );
      total += summaryTokens > 0 ? summaryTokens : 2e3;
    }
    return total;
  }
  _emptyContext(settings) {
    const limit = windowLimitFor("", INTERNAL_WINDOW_OVERRIDE);
    const ttlWindowSec = Math.max(1, asInt(settings.ttl_warning_minutes, 5)) * 60;
    return {
      conversation_id: null,
      title: "",
      project_name: "",
      model: "",
      model_tier: "other",
      total_used_tokens: 0,
      window_limit: limit,
      used_pct: 0,
      autocompact_buffer_tokens: roundHalfEven(limit * AUTOCOMPACT_RATIO),
      autocompact_buffer_pct: roundHalfEven(AUTOCOMPACT_RATIO * 100, 2),
      free_space_tokens: limit,
      free_space_pct: 100,
      compaction_count: 0,
      last_compaction_at: null,
      last_activity_at: null,
      idle_sec: 0,
      buckets: [
        ["messages", "\u6D88\u606F"],
        ["system_prompt", "\u7CFB\u7EDF\u63D0\u793A"],
        ["system_tools", "\u7CFB\u7EDF\u5DE5\u5177"],
        ["mcp_tools", "MCP \u5DE5\u5177"],
        ["skills", "\u6280\u80FD"],
        ["memory_files", "\u89C4\u5219\u4E0E\u8BB0\u5FC6"],
        ["host_context", "\u5BBF\u4E3B\u4E0A\u4E0B\u6587"]
      ].map(([key, label]) => ({
        key,
        label,
        tokens: 0,
        pct: 0,
        estimated: key !== "messages",
        expandable: ["mcp_tools", "skills", "memory_files"].includes(key),
        count: 0
      })),
      deferred: [
        { key: "mcp_tools_deferred", label: "MCP \u5DE5\u5177 (\u5EF6\u8FDF\u52A0\u8F7D)", tokens: 0, count: 0 },
        { key: "skills_unloaded", label: "\u6280\u80FD (\u672A\u52A0\u8F7D)", tokens: 0, count: 0 }
      ],
      details: {
        mcp_tools: { total_count: 0, loaded_count: 0, servers: [] },
        skills: { total_count: 0, loaded_count: 0, items: [] },
        memory_files: { total_count: 0, items: [] }
      },
      turns: [],
      turn_summary: _ContextMonitor._turnSummary([]),
      warn_pct: settings.context_warn_pct,
      critical_pct: settings.context_critical_pct,
      ttl_warning_enabled: settings.ttl_warning_enabled,
      ttl_window_sec: ttlWindowSec,
      ttl_remaining_sec: ttlWindowSec,
      ttl_risk: false,
      active_project_root: null,
      session_usage: sessionUsageFromSteps([]),
      main_session_usage: sessionUsageFromSteps([])
    };
  }
  /** Exact session-cumulative main-session usage for one conversation. */
  sessionUsage(conversationId) {
    const id = typeof conversationId === "string" ? conversationId.trim() : "";
    if (id) {
      const target = path4.join(
        this.antigravityDir,
        "brain",
        id,
        ".system_generated",
        "logs",
        "transcript.jsonl"
      );
      return sessionUsageFromSteps(this._loadTranscript(target));
    }
    const now = this._clock();
    const jobs = this._scanJobs();
    const conversations = this._scanConversations(this._jobRoots(jobs), jobs);
    const active = this._selectActive(conversations, null, null, now);
    return sessionUsageFromSteps(active ? active.steps : []);
  }
  session_usage(conversationId) {
    return this.sessionUsage(conversationId);
  }
  _buildContext(conversation, settings, now) {
    if (conversation === null) {
      return this._emptyContext(settings);
    }
    const steps = conversation.steps;
    let latestCheckpointPos = -1;
    let latestCheckpoint = null;
    for (let position = 0; position < steps.length; position += 1) {
      const step = steps[position];
      if (step.type === "CHECKPOINT") {
        latestCheckpointPos = position;
        latestCheckpoint = step;
      }
    }
    const activeSteps = latestCheckpointPos >= 0 ? steps.slice(latestCheckpointPos) : steps;
    const latestUsage = conversation.latest_usage_step;
    let totalUsed = latestUsage ? latestUsage.input_tokens + latestUsage.cache_read_tokens : 0;
    const limit = windowLimitFor(
      conversation.model,
      INTERNAL_WINDOW_OVERRIDE
    );
    const autocompactBuffer = roundHalfEven(limit * AUTOCOMPACT_RATIO);
    const mcp = this._mcpContext(this._scanMcp(), activeSteps);
    const skills = this._skillsContext(this._scanSkills(), activeSteps);
    const memoryItems = this._memoryFiles(conversation.project_root);
    const memoryTotal = memoryItems.reduce((sum, item) => sum + item.tokens, 0);
    const skillsTotal = skills.index_tokens + skills.loaded_tokens;
    const mcpLoaded = mcp.loaded_tokens;
    const firstModel = steps.find(
      (step) => step.type === "PLANNER_RESPONSE" && step.input_tokens + step.cache_read_tokens > 0
    ) ?? null;
    const firstUser = steps.find((step) => step.type === "USER_INPUT") ?? null;
    let staticOverhead;
    if (firstModel === null) {
      staticOverhead = DEFAULT_STATIC_OVERHEAD;
    } else {
      const firstPrompt = firstModel.input_tokens + firstModel.cache_read_tokens;
      const firstUserTokens = firstUser ? estimateTokens(firstUser.content) : 0;
      const residual = firstPrompt - firstUserTokens - skillsTotal - memoryTotal - mcpLoaded;
      staticOverhead = Math.max(
        2e3,
        Math.min(residual, Math.max(2e3, Math.min(firstPrompt, 2e5)))
      );
    }
    if (totalUsed === 0 && latestCheckpoint !== null && Boolean(firstUser?.content_truncated)) {
      staticOverhead = Math.min(staticOverhead, 25e3);
    }
    const systemPrompt = roundHalfEven(staticOverhead * 0.55);
    const systemTools = staticOverhead - systemPrompt;
    const rawMessages = _ContextMonitor._measureMessages(activeSteps, latestCheckpoint);
    const bucketTokens = {
      messages: rawMessages,
      system_prompt: systemPrompt,
      system_tools: systemTools,
      mcp_tools: mcpLoaded,
      skills: skillsTotal,
      memory_files: memoryTotal,
      host_context: 0
    };
    if (totalUsed > 0) {
      totalUsed = reconcileContextBuckets(bucketTokens, totalUsed);
    } else if (latestCheckpoint !== null) {
      totalUsed = bucketTokens.messages + bucketTokens.system_prompt + bucketTokens.system_tools + bucketTokens.mcp_tools + bucketTokens.skills + bucketTokens.memory_files + bucketTokens.host_context;
    } else {
      for (const key of Object.keys(bucketTokens)) {
        bucketTokens[key] = 0;
      }
    }
    const definitions = [
      ["messages", "\u6D88\u606F", activeSteps.length, false, false],
      ["system_prompt", "\u7CFB\u7EDF\u63D0\u793A", 0, true, false],
      ["system_tools", "\u7CFB\u7EDF\u5DE5\u5177", 0, true, false],
      ["mcp_tools", "MCP \u5DE5\u5177", mcp.loaded_count, true, true],
      ["skills", "\u6280\u80FD", skills.total_count, true, true],
      ["memory_files", "\u89C4\u5219\u4E0E\u8BB0\u5FC6", memoryItems.length, true, true],
      ["host_context", "\u5BBF\u4E3B\u4E0A\u4E0B\u6587", 0, true, false]
    ];
    const buckets = definitions.map(([key, label, count, estimated, expandable]) => ({
      key,
      label,
      tokens: bucketTokens[key],
      pct: limit > 0 ? roundHalfEven(bucketTokens[key] / limit * 100, 2) : 0,
      estimated,
      expandable,
      count
    }));
    const deferred = [
      {
        key: "mcp_tools_deferred",
        label: "MCP \u5DE5\u5177 (\u5EF6\u8FDF\u52A0\u8F7D)",
        tokens: mcp.deferred_tokens,
        count: mcp.deferred_count
      },
      {
        key: "skills_unloaded",
        label: "\u6280\u80FD (\u672A\u52A0\u8F7D)",
        tokens: skills.deferred_tokens,
        count: Math.max(0, skills.total_count - skills.loaded_count)
      }
    ];
    const turns = conversation.turns;
    const publicTurns = turns.slice(-MAX_TURNS).map(_ContextMonitor._publicTurn);
    const lastActivity = conversation.updated_dt;
    const idleSec = Math.max(0, (now.getTime() - lastActivity.getTime()) / 1e3);
    const freeTokens = Math.max(0, limit - totalUsed - autocompactBuffer);
    const ttlWindowSec = Math.max(1, asInt(settings.ttl_warning_minutes, 5)) * 60;
    const ttlWarnSec = Math.min(90, ttlWindowSec * 0.35);
    const ttlRemainingSec = Math.max(0, ttlWindowSec - idleSec);
    const ttlRisk = settings.ttl_warning_enabled !== false && totalUsed >= 1e5 && ttlRemainingSec <= ttlWarnSec;
    return {
      conversation_id: conversation.id,
      title: conversation.title,
      project_name: conversation.project_name,
      model: conversation.model,
      model_tier: conversation.model_tier,
      total_used_tokens: totalUsed,
      window_limit: limit,
      used_pct: limit > 0 ? roundHalfEven(totalUsed / limit * 100, 2) : 0,
      autocompact_buffer_tokens: autocompactBuffer,
      autocompact_buffer_pct: limit > 0 ? roundHalfEven(autocompactBuffer / limit * 100, 2) : 0,
      free_space_tokens: freeTokens,
      free_space_pct: limit > 0 ? roundHalfEven(freeTokens / limit * 100, 2) : 0,
      compaction_count: steps.filter((step) => step.type === "CHECKPOINT").length,
      last_compaction_at: latestCheckpoint ? iso(latestCheckpoint.created_at) : null,
      last_activity_at: iso(lastActivity),
      idle_sec: roundHalfEven(idleSec, 1),
      buckets,
      deferred,
      details: {
        mcp_tools: {
          total_count: mcp.total_count,
          loaded_count: mcp.loaded_count,
          servers: mcp.servers
        },
        skills: {
          total_count: skills.total_count,
          loaded_count: skills.loaded_count,
          items: skills.items
        },
        memory_files: {
          total_count: memoryItems.length,
          items: memoryItems
        }
      },
      turns: publicTurns,
      turn_summary: _ContextMonitor._turnSummary(turns),
      warn_pct: settings.context_warn_pct,
      critical_pct: settings.context_critical_pct,
      ttl_warning_enabled: settings.ttl_warning_enabled !== false,
      ttl_window_sec: ttlWindowSec,
      ttl_remaining_sec: roundHalfEven(ttlRemainingSec, 1),
      ttl_risk: ttlRisk,
      active_project_root: conversation.project_root ?? null,
      session_usage: sessionUsageFromSteps(steps),
      main_session_usage: sessionUsageFromSteps(steps)
    };
  }
  static _publicTurn(turn) {
    return {
      step_index: turn.step_index,
      turn_number: turn.turn_number,
      kind: turn.kind,
      created_at: turn.created_at,
      model: turn.model,
      model_tier: turn.model_tier,
      label: turn.label,
      input_tokens: turn.input_tokens,
      cache_read_tokens: turn.cache_read_tokens,
      output_tokens: turn.output_tokens,
      total_prompt_tokens: turn.total_prompt_tokens,
      cache_hit_rate: turn.cache_hit_rate,
      is_cold_start: turn.is_cold_start,
      gap_sec: turn.gap_sec,
      in_active_window: turn.in_active_window
    };
  }
  static _turnSummary(turns) {
    const modelTurns = turns.filter((turn) => turn.kind === "turn");
    const active = modelTurns.filter((turn) => turn.in_active_window);
    const allCold = modelTurns.filter((turn) => turn.is_cold_start);
    const latest = active.length > 0 ? active[active.length - 1] : null;
    return {
      active_turns: active.length,
      active_avg_cache_hit_rate: average(active.map((turn) => turn.cache_hit_rate)),
      active_cold_starts: active.filter((turn) => turn.is_cold_start).length,
      all_turns: modelTurns.length,
      all_avg_cache_hit_rate: average(modelTurns.map((turn) => turn.cache_hit_rate)),
      all_cold_starts: allCold.length,
      all_cold_start_tokens: allCold.reduce((sum, turn) => sum + turn.input_tokens, 0),
      latest_cache_hit_rate: latest ? latest.cache_hit_rate : 0,
      latest_is_cold_start: Boolean(latest && latest.is_cold_start)
    };
  }
  // -- alerts ------------------------------------------------------------
  _buildAlerts(conversation, context, settings, now) {
    const alerts = [];
    if (conversation === null) {
      return alerts;
    }
    const totalUsed = context.total_used_tokens;
    const limit = context.window_limit;
    const warnPct = Math.max(30, Math.min(90, asInt(settings.context_warn_pct, 60)));
    const criticalPct = Math.max(
      Math.max(warnPct + 5, 40),
      Math.min(98, asInt(settings.context_critical_pct, 80))
    );
    const warnTokens = Math.max(0, roundHalfEven(limit * (warnPct / 100)));
    const criticalLine = Math.max(0, roundHalfEven(limit * (criticalPct / 100)));
    if (totalUsed >= criticalLine && criticalLine > 0) {
      alerts.push({
        id: "context_critical",
        severity: "critical",
        title: "\u4E0A\u4E0B\u6587\u8FC7\u9AD8\uFF0C\u5F3A\u70C8\u5EFA\u8BAE /compact",
        detail: `\u5F53\u524D\u4E0A\u4E0B\u6587 ${formatCommaInt(totalUsed)} tokens\uFF0C\u5DF2\u8D85\u8FC7\u4E25\u91CD\u9608\u503C (${formatCommaInt(criticalLine)})\u3002\u7EE7\u7EED\u957F\u4EFB\u52A1\u53EF\u80FD\u89E6\u53D1\u5F3A\u5236\u538B\u7F29\u6216\u7F13\u5B58\u5931\u6548\u3002`,
        action_hint: "\u5C3D\u5FEB\u6267\u884C /compact\uFF0C\u6216\u62C6\u5206\u4E3A\u5B50\u4EFB\u52A1\u540E\u7EE7\u7EED\u3002"
      });
    } else if (totalUsed >= warnTokens) {
      alerts.push({
        id: "context_warning",
        severity: "warning",
        title: "\u4E0A\u4E0B\u6587\u5DF2\u8D85\u8FC7\u9884\u8B66\u7EBF\uFF0C\u5EFA\u8BAE\u9636\u6BB5\u5B8C\u6210\u540E /compact",
        detail: `\u5F53\u524D\u4E0A\u4E0B\u6587 ${formatCommaInt(totalUsed)} tokens\uFF0C\u5DF2\u8D85\u8FC7\u9884\u8B66\u7EBF ${formatCommaInt(
          warnTokens
        )} tokens\u3002`,
        action_hint: "\u5F53\u524D\u9636\u6BB5\u5B8C\u6210\u540E\u6267\u884C /compact\uFF0C\u907F\u514D\u4E0A\u4E0B\u6587\u8FC7\u9AD8\u5F71\u54CD\u63A8\u7406\u8D28\u91CF\u3002"
      });
    }
    const turns = conversation.turns;
    const latestTurn = [...turns].reverse().find((turn) => turn.kind === "turn" && turn.in_active_window) ?? null;
    if (latestTurn !== null && latestTurn.is_cold_start) {
      alerts.push({
        id: "cold_start_latest",
        severity: "warning",
        title: "\u4E0A\u4E00\u8F6E\u53D1\u751F\u7F13\u5B58\u51B7\u542F\u52A8",
        detail: `\u4E0A\u4E00\u8F6E\u7F13\u5B58\u8BFB\u53D6\u4E3A 0\uFF0C${formatCommaInt(
          latestTurn.input_tokens
        )} tokens \u9700\u6309\u65B0\u8F93\u5165\u91CD\u65B0\u8BA1\u8D39\u3002`,
        action_hint: "\u4FDD\u6301\u8FDE\u7EED\u5BF9\u8BDD\u8282\u594F\uFF0C\u907F\u514D\u957F\u65F6\u95F4\u9759\u9ED8\u540E\u7EE7\u7EED\u540C\u4E00\u4F1A\u8BDD\u3002"
      });
    }
    let idleSec = context.idle_sec;
    if (latestTurn !== null && latestTurn.dt instanceof Date) {
      idleSec = Math.max(0, (this._clock().getTime() - latestTurn.dt.getTime()) / 1e3);
    }
    const ttlWindowSec = Math.max(1, asInt(settings.ttl_warning_minutes, 5)) * 60;
    const ttlWarnSec = Math.min(90, ttlWindowSec * 0.35);
    const ttlRemainingSec = Math.max(0, ttlWindowSec - idleSec);
    if (settings.ttl_warning_enabled !== false && totalUsed >= 1e5 && idleSec >= 240 && idleSec <= 3600 && ttlRemainingSec <= ttlWarnSec) {
      const minutes = Math.trunc(idleSec / 60);
      const severity = totalUsed >= 15e4 ? "warning" : "info";
      alerts.push({
        id: "cache_ttl_risk",
        severity,
        title: `\u4E0A\u4E0B\u6587\u8F83\u91CD\u4E14\u5DF2\u9759\u9ED8 ${minutes} \u5206\u949F\uFF0C\u7F13\u5B58\u53EF\u80FD\u5373\u5C06\u5931\u6548`,
        detail: `\u5F53\u524D\u4E0A\u4E0B\u6587 ${formatCommaInt(totalUsed)} tokens\uFF0C\u8DDD\u4E0A\u4E00\u8F6E\u5DF2 ${minutes} \u5206\u949F\u3002\u4F30\u7B97\u7F13\u5B58 TTL \u7A97\u53E3\u4E3A ${Math.round(ttlWindowSec / 60)} \u5206\u949F\uFF0C\u5269\u4F59\u7EA6 ${Math.round(
          ttlRemainingSec
        )} \u79D2\u3002`,
        action_hint: "\u7EE7\u7EED\u524D\u5EFA\u8BAE /compact\uFF0C\u6216\u5728\u7F13\u5B58\u8FC7\u671F\u540E\u91CD\u65B0\u5F00\u59CB\u4EFB\u52A1\u3002"
      });
    }
    return alerts;
  }
  // -- conversations list & selection -----------------------------------
  static _projectMatches(left, right) {
    if (!left || !right) {
      return false;
    }
    const leftNorm = normPath(left);
    const rightNorm = normPath(right);
    if (!leftNorm || !rightNorm) {
      return false;
    }
    return leftNorm === rightNorm || leftNorm.startsWith(`${rightNorm}/`) || rightNorm.startsWith(`${leftNorm}/`);
  }
  _selectActive(conversations, conversationId, projectRoot, now) {
    const wantsAllProjects = projectRoot === "__all__";
    const requestedId = conversationId && conversationId !== "auto" && conversationId !== "__auto__" ? conversationId : null;
    if (!wantsAllProjects && requestedId) {
      const exact = conversations.find((conversation) => conversation.id === requestedId);
      if (exact && // An explicitly requested id is authoritative even before the monitor
      // has inferred its project (a brand-new 0-message conversation).
      (!projectRoot || !exact.project_root || _ContextMonitor._projectMatches(exact.project_root, projectRoot))) {
        return exact;
      }
    }
    let candidates = conversations.filter((conversation) => conversation.turns_count > 0);
    if (candidates.length === 0) {
      candidates = conversations;
    }
    if (candidates.length === 0) {
      return null;
    }
    if (projectRoot && projectRoot !== "__all__") {
      const matching = candidates.filter(
        (conversation) => _ContextMonitor._projectMatches(conversation.project_root, projectRoot)
      );
      const matched = matching.find(
        (conversation) => (now.getTime() - conversation.updated_dt.getTime()) / 1e3 <= 86400
      );
      const newest = conversations[0];
      const unprojectedAllowed = newest && !newest.project_root && (newest.turns_count > 0 || requestedId && newest.id === requestedId || !requestedId && matching.length === 0);
      if (unprojectedAllowed && (now.getTime() - newest.updated_dt.getTime()) / 1e3 <= 300 && (!matched || newest.updated_dt.getTime() > matched.updated_dt.getTime())) {
        return newest;
      }
      if (matched) {
        return matched;
      }
      if (matching.length) {
        return matching[0];
      }
      return null;
    }
    return candidates[0];
  }
  _conversationSummaries(conversations, settings, activeContext) {
    return conversations.slice(0, MAX_CONVERSATIONS).map((conversation) => {
      const limit = windowLimitFor(
        conversation.model,
        INTERNAL_WINDOW_OVERRIDE
      );
      let total = conversation.total_used;
      if (activeContext && activeContext.conversation_id === conversation.id) {
        total = activeContext.total_used_tokens;
      } else if (total === 0) {
        let hasCheckpoint = false;
        for (let i = 0; i < conversation.steps.length; i += 1) {
          if (conversation.steps[i].type === "CHECKPOINT") {
            hasCheckpoint = true;
            break;
          }
        }
        if (hasCheckpoint) {
          total = this._buildContext(conversation, settings, this._clock()).total_used_tokens;
        }
      }
      return {
        id: conversation.id,
        title: conversation.title,
        project_name: conversation.project_name,
        project_root: conversation.project_root,
        model: conversation.model,
        total_used_tokens: total,
        window_limit: limit,
        used_pct: limit > 0 ? roundHalfEven(total / limit * 100, 2) : 0,
        latest_cache_hit_rate: conversation.latest_cache_hit_rate,
        turns_count: conversation.turns_count,
        updated_at: iso(conversation.updated_dt)
      };
    });
  }
  // -- job aggregation ---------------------------------------------------
  _readJsonCached(target) {
    const signature = statSignature(target);
    if (!signature) {
      this._jobMetaCache.delete(target);
      return null;
    }
    const cached = this._jobMetaCache.get(target);
    if (cached && sameSignature(cached.signature, signature)) {
      return cached.data;
    }
    let data;
    try {
      data = JSON.parse(fs5.readFileSync(target, "utf8"));
    } catch {
      return null;
    }
    if (!isRecord(data)) {
      return null;
    }
    this._jobMetaCache.set(target, { signature, data });
    return data;
  }
  _jobTelemetry(jobDir, meta, executor) {
    const tele = meta.telemetry;
    if (isRecord(tele)) {
      return tele;
    }
    const stdout = meta.stdout_path || path4.join(jobDir, "stdout.log");
    const target = String(stdout);
    const signature = statSignature(target);
    if (!signature) {
      return {};
    }
    const cached = this._stdoutCache.get(target);
    if (cached && sameSignature(cached.signature, signature)) {
      return cached.telemetry;
    }
    let telemetryData = {};
    try {
      const analysis = this._analyzeStdout(target, executor || null);
      telemetryData = analysis.telemetry || {};
    } catch {
      telemetryData = {};
    }
    this._stdoutCache.set(target, { signature, telemetry: telemetryData });
    return telemetryData;
  }
  _scanJobsDir(jobsDir) {
    if (!isDir(jobsDir)) {
      return [];
    }
    const jobs = [];
    for (const jobName of sortedEntries(jobsDir, (entry) => isDir(path4.join(jobsDir, entry)))) {
      const jobDir = path4.join(jobsDir, jobName);
      let metaPath = path4.join(jobDir, "meta.json");
      if (!isFile(metaPath)) {
        metaPath = path4.join(jobDir, "job.json");
      }
      const meta = this._readJsonCached(metaPath);
      if (!meta || Object.keys(meta).length === 0) {
        continue;
      }
      const executor = text(meta.executor) || path4.basename(path4.dirname(metaPath)).split("-")[0];
      const created = epoch(meta.created_at);
      const started = epoch(meta.started_at);
      const startEpoch = started !== null ? started : created;
      jobs.push({
        job_id: text(meta.job_id) || jobName,
        executor,
        model: text(meta.resolved_model) || text(meta.model) || text(meta.requested_model),
        project_root: text(meta.project_root) || null,
        project_name: text(meta.project_name),
        origin_conversation_id: text(meta.origin_conversation_id) || null,
        status: text(meta.status),
        start_epoch: startEpoch,
        telemetry: this._jobTelemetry(jobDir, meta, executor)
      });
    }
    return jobs;
  }
  _scanJobs() {
    return this._scanJobsDir(path4.join(this.stateDir, "jobs"));
  }
  // -- usage -------------------------------------------------------------
  static _weeklyReset(now, weekday, hour) {
    const candidate = new Date(now);
    candidate.setHours(hour, 0, 0, 0);
    const pythonWeekday = (now.getDay() + 6) % 7;
    const delta = (pythonWeekday - weekday + 7) % 7;
    candidate.setDate(candidate.getDate() - delta);
    if (candidate.getTime() > now.getTime()) {
      candidate.setDate(candidate.getDate() - 7);
    }
    return candidate;
  }
  _resolveWindow(window, settings, conversations, jobs, now) {
    const key = VALID_WINDOWS.includes(window) ? window : DEFAULT_WINDOW;
    if (key === "5h") {
      return [key, new Date(now.getTime() - 5 * 36e5), "\u8FD1 5 \u5C0F\u65F6"];
    }
    if (key === "today") {
      const start2 = new Date(now);
      start2.setHours(0, 0, 0, 0);
      return [key, start2, "\u4ECA\u5929"];
    }
    if (key === "7d") {
      return [key, new Date(now.getTime() - 7 * 864e5), "\u8FD1 7 \u5929"];
    }
    if (key === "all") {
      let earliest = null;
      for (const conversation of conversations) {
        const candidate = conversation.created_dt;
        if (earliest === null || candidate.getTime() < earliest.getTime()) {
          earliest = candidate;
        }
      }
      for (const job of jobs) {
        if (job.start_epoch === null) {
          continue;
        }
        const candidate = new Date(job.start_epoch * 1e3);
        if (earliest === null || candidate.getTime() < earliest.getTime()) {
          earliest = candidate;
        }
      }
      return [key, earliest ?? now, "\u5168\u90E8\u65F6\u95F4"];
    }
    const weekday = INTERNAL_RESET_WEEKDAY;
    const hour = INTERNAL_RESET_HOUR;
    const start = _ContextMonitor._weeklyReset(now, weekday, hour);
    return [
      key,
      start,
      `\u81EA\u91CD\u7F6E\u8D77 (${WEEKDAY_CN[weekday]} ${String(hour).padStart(2, "0")}:00)`
    ];
  }
  static _inWindow(turn, start, end) {
    const created = turn.dt;
    if (created === null || !(created instanceof Date)) {
      return false;
    }
    return start.getTime() <= created.getTime() && created.getTime() <= end.getTime();
  }
  _buildUsage(conversations, jobs, start, end, windowKey) {
    let calls = 0;
    let uncached = 0;
    let cached = 0;
    let output = 0;
    let coldStartCount = 0;
    let coldStartTokens = 0;
    const byModel = /* @__PURE__ */ new Map();
    const byConversation = [];
    const timelineRecords = [];
    for (const conversation of conversations) {
      let convCalls = 0;
      let convUncached = 0;
      let convCached = 0;
      let convOutput = 0;
      let convCold = 0;
      let convLast = null;
      for (const turn of conversation.turns) {
        if (!_ContextMonitor._inWindow(turn, start, end)) {
          continue;
        }
        timelineRecords.push(turn);
        if (turn.kind === "checkpoint") {
          convCalls += 1;
          calls += 1;
          convUncached += turn.input_tokens;
          uncached += turn.input_tokens;
          convCached += turn.cache_read_tokens;
          cached += turn.cache_read_tokens;
          convOutput += turn.output_tokens;
          output += turn.output_tokens;
          if (convLast === null || turn.dt.getTime() > convLast.getTime()) {
            convLast = turn.dt;
          }
          continue;
        }
        convCalls += 1;
        calls += 1;
        convUncached += turn.input_tokens;
        uncached += turn.input_tokens;
        convCached += turn.cache_read_tokens;
        cached += turn.cache_read_tokens;
        convOutput += turn.output_tokens;
        output += turn.output_tokens;
        if (convLast === null || turn.dt.getTime() > convLast.getTime()) {
          convLast = turn.dt;
        }
        if (turn.is_cold_start) {
          coldStartCount += 1;
          coldStartTokens += turn.input_tokens;
          convCold += 1;
        }
        const modelKey = turn.model || "unknown";
        let entry = byModel.get(modelKey);
        if (!entry) {
          entry = {
            model: modelKey,
            tier: turn.model_tier,
            calls: 0,
            uncached_input_tokens: 0,
            cached_input_tokens: 0,
            output_tokens: 0
          };
          byModel.set(modelKey, entry);
        }
        entry.calls += 1;
        entry.uncached_input_tokens += turn.input_tokens;
        entry.cached_input_tokens += turn.cache_read_tokens;
        entry.output_tokens += turn.output_tokens;
      }
      if (convCalls) {
        byConversation.push({
          conversation_id: conversation.id,
          title: conversation.title,
          project_name: conversation.project_name,
          calls: convCalls,
          uncached_input_tokens: convUncached,
          cached_input_tokens: convCached,
          output_tokens: convOutput,
          cache_hit_rate: rate(convCached, convUncached + convCached),
          cold_start_count: convCold,
          last_active_at: iso(convLast)
        });
      }
    }
    const modelRows = [];
    for (const entry of byModel.values()) {
      const prompt = entry.uncached_input_tokens + entry.cached_input_tokens;
      modelRows.push({
        ...entry,
        cache_hit_rate: rate(entry.cached_input_tokens, prompt)
      });
    }
    modelRows.sort((left, right) => right.uncached_input_tokens - left.uncached_input_tokens);
    byConversation.sort((left, right) => right.uncached_input_tokens - left.uncached_input_tokens);
    const totalPrompt = uncached + cached;
    const span = end.getTime() - start.getTime();
    const hourly = ["5h", "today", "since_reset"].includes(windowKey) && span <= 72 * 36e5;
    const timeline = _ContextMonitor._buildTimeline(timelineRecords, start, end, hourly);
    const daily = _ContextMonitor._buildDailyCalendar(conversations, jobs, end);
    return {
      gemini: {
        calls,
        uncached_input_tokens: uncached,
        cached_input_tokens: cached,
        output_tokens: output,
        total_prompt_tokens: totalPrompt,
        total_tokens: totalPrompt + output,
        cache_hit_rate: rate(cached, totalPrompt),
        cold_start_count: coldStartCount,
        cold_start_tokens: coldStartTokens,
        cold_start_share: rate(coldStartTokens, uncached),
        by_model: modelRows,
        by_conversation: byConversation.slice(0, 20),
        timeline,
        daily
      },
      executors: _ContextMonitor._executorUsage(jobs, start, end)
    };
  }
  static _buildDailyCalendar(conversations, jobs, end, daysCount = 35) {
    const endDay = new Date(end);
    endDay.setHours(0, 0, 0, 0);
    const startDay = new Date(endDay);
    startDay.setDate(startDay.getDate() - (daysCount - 1));
    const map = /* @__PURE__ */ new Map();
    for (let offset = 0; offset < daysCount; offset += 1) {
      const day = new Date(startDay);
      day.setDate(day.getDate() + offset);
      const key = formatLocalDateKey(day);
      map.set(key, {
        date_key: key,
        label: formatMonthDay(day),
        weekday: (day.getDay() + 6) % 7,
        uncached_input_tokens: 0,
        cached_input_tokens: 0,
        output_tokens: 0,
        cold_start_tokens: 0,
        cold_start_count: 0,
        calls: 0,
        executor_tokens: 0,
        executor_uncached_tokens: 0
      });
    }
    for (const conversation of conversations) {
      for (const turn of conversation.turns) {
        const dt = turn.dt;
        if (!(dt instanceof Date)) continue;
        const day = new Date(dt);
        day.setHours(0, 0, 0, 0);
        const bucket = map.get(formatLocalDateKey(day));
        if (!bucket) continue;
        bucket.calls += 1;
        bucket.uncached_input_tokens += turn.input_tokens;
        bucket.cached_input_tokens += turn.cache_read_tokens;
        bucket.output_tokens += turn.output_tokens;
        if (turn.kind === "turn" && turn.is_cold_start) {
          bucket.cold_start_count += 1;
          bucket.cold_start_tokens += turn.input_tokens;
        }
      }
    }
    for (const job of jobs) {
      if (typeof job.start_epoch !== "number" || !Number.isFinite(job.start_epoch)) continue;
      const day = new Date(job.start_epoch * 1e3);
      day.setHours(0, 0, 0, 0);
      const bucket = map.get(formatLocalDateKey(day));
      if (!bucket) continue;
      const tele = isRecord(job.telemetry) ? job.telemetry : {};
      const jobIn = asInt(tele.input_tokens);
      const jobCached = asInt(tele.cached_input_tokens);
      const jobOut = asInt(tele.output_tokens);
      const jobTotal = asInt(tele.total_tokens) || jobIn + jobOut;
      bucket.executor_tokens += jobTotal;
      bucket.executor_uncached_tokens += Math.max(0, jobIn - jobCached);
    }
    return [...map.values()];
  }
  static _buildTimeline(records, start, end, hourly) {
    const bucketOf = (created) => {
      if (hourly) {
        const floored = new Date(created);
        floored.setMinutes(0, 0, 0);
        return [formatLocalIsoMinutes(floored), `${String(floored.getHours()).padStart(2, "0")}:00`, floored];
      }
      const day = new Date(created);
      day.setHours(0, 0, 0, 0);
      return [formatLocalDateKey(day), formatMonthDay(day), day];
    };
    const buckets = /* @__PURE__ */ new Map();
    for (const record of records) {
      const created = record.dt;
      if (!(created instanceof Date)) {
        continue;
      }
      const [key, label, floored] = bucketOf(created);
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = {
          bucket_key: key,
          label,
          uncached_input_tokens: 0,
          cached_input_tokens: 0,
          output_tokens: 0,
          cold_start_tokens: 0,
          calls: 0,
          _start: floored
        };
        buckets.set(key, bucket);
      }
      bucket.calls += 1;
      bucket.uncached_input_tokens += record.input_tokens;
      bucket.cached_input_tokens += record.cache_read_tokens;
      bucket.output_tokens += record.output_tokens;
      if (record.is_cold_start) {
        bucket.cold_start_tokens += record.input_tokens;
      }
    }
    const [, , first] = bucketOf(start);
    const [, , last] = bucketOf(end);
    const stepMs = hourly ? 36e5 : 864e5;
    const expected = [];
    let cursor = first;
    let guard = 0;
    while (cursor.getTime() <= last.getTime() && guard < 400) {
      expected.push(bucketOf(cursor));
      cursor = new Date(cursor.getTime() + stepMs);
      guard += 1;
    }
    let ordered;
    if (guard >= 400) {
      ordered = [...buckets.values()].sort(
        (left, right) => left._start.getTime() - right._start.getTime()
      );
    } else {
      ordered = expected.map(([key, label, floored]) => {
        return buckets.get(key) ?? {
          bucket_key: key,
          label,
          uncached_input_tokens: 0,
          cached_input_tokens: 0,
          output_tokens: 0,
          cold_start_tokens: 0,
          calls: 0,
          _start: floored
        };
      });
    }
    return ordered.map((bucket) => {
      const { _start, ...publicBucket } = bucket;
      return publicBucket;
    });
  }
  static _executorUsage(jobs, start, end) {
    const startEpoch = start.getTime() / 1e3;
    const endEpoch = end.getTime() / 1e3;
    const selected = jobs.filter((job) => {
      const value = job.start_epoch;
      return value !== null && startEpoch <= value && value <= endEpoch;
    });
    let inputTokens = 0;
    let cachedTokens = 0;
    let creationTokens = 0;
    let uncachedTokens = 0;
    let outputTokens = 0;
    let totalTokens = 0;
    let cost = 0;
    let hasCost = false;
    const byExecutor = /* @__PURE__ */ new Map();
    const byModel = /* @__PURE__ */ new Map();
    for (const job of selected) {
      const tele = isRecord(job.telemetry) ? job.telemetry : {};
      const jobInput = asInt(tele.input_tokens);
      const jobCached = asInt(tele.cached_input_tokens);
      const jobCreation = asInt(tele.cache_creation_tokens);
      const jobUncached = Math.max(0, jobInput - jobCached - jobCreation);
      const jobOutput = asInt(tele.output_tokens);
      const jobTotal = asInt(tele.total_tokens) || jobInput + jobOutput;
      inputTokens += jobInput;
      cachedTokens += jobCached;
      creationTokens += jobCreation;
      uncachedTokens += jobUncached;
      outputTokens += jobOutput;
      totalTokens += jobTotal;
      const jobCost = tele.cost_usd;
      const hasJobCost = typeof jobCost === "number" && Number.isFinite(jobCost);
      if (hasJobCost) {
        cost += jobCost;
        hasCost = true;
      }
      const executor = job.executor || "unknown";
      let entry = byExecutor.get(executor);
      if (!entry) {
        entry = {
          executor,
          jobs: 0,
          input_tokens: 0,
          uncached_input_tokens: 0,
          cache_creation_tokens: 0,
          total_tokens: 0,
          cached_input_tokens: 0,
          output_tokens: 0,
          cost_usd: 0
        };
        byExecutor.set(executor, entry);
      }
      entry.jobs += 1;
      entry.input_tokens += jobInput;
      entry.uncached_input_tokens += jobUncached;
      entry.cache_creation_tokens += jobCreation;
      entry.total_tokens += jobTotal;
      entry.cached_input_tokens += jobCached;
      entry.output_tokens += jobOutput;
      if (hasJobCost) {
        entry.cost_usd += jobCost;
      }
      const modelName = text(job.model) || text(tele.model) || executor;
      const modelKey = `${executor}:${modelName}`;
      let modelEntry = byModel.get(modelKey);
      if (!modelEntry) {
        modelEntry = {
          model: modelName,
          executor,
          jobs: 0,
          input_tokens: 0,
          uncached_input_tokens: 0,
          cache_creation_tokens: 0,
          cached_input_tokens: 0,
          output_tokens: 0,
          total_tokens: 0,
          cost_usd: 0
        };
        byModel.set(modelKey, modelEntry);
      }
      modelEntry.jobs += 1;
      modelEntry.input_tokens += jobInput;
      modelEntry.uncached_input_tokens += jobUncached;
      modelEntry.cache_creation_tokens += jobCreation;
      modelEntry.cached_input_tokens += jobCached;
      modelEntry.output_tokens += jobOutput;
      modelEntry.total_tokens += jobTotal;
      if (hasJobCost) {
        modelEntry.cost_usd += jobCost;
      }
    }
    const executors = [...byExecutor.values()].map((entry) => ({
      executor: entry.executor,
      jobs: entry.jobs,
      input_tokens: entry.input_tokens,
      uncached_input_tokens: entry.uncached_input_tokens,
      cache_creation_tokens: entry.cache_creation_tokens,
      total_tokens: entry.total_tokens,
      cached_input_tokens: entry.cached_input_tokens,
      output_tokens: entry.output_tokens,
      cache_hit_rate: rate(entry.cached_input_tokens, entry.input_tokens),
      cost_usd: roundHalfEven(entry.cost_usd, 2)
    }));
    executors.sort((left, right) => right.total_tokens - left.total_tokens);
    const executorModels = [...byModel.values()].map((entry) => ({
      model: entry.model,
      executor: entry.executor,
      jobs: entry.jobs,
      input_tokens: entry.input_tokens,
      uncached_input_tokens: entry.uncached_input_tokens,
      cache_creation_tokens: entry.cache_creation_tokens,
      cached_input_tokens: entry.cached_input_tokens,
      output_tokens: entry.output_tokens,
      total_tokens: entry.total_tokens,
      cache_hit_rate: rate(entry.cached_input_tokens, entry.input_tokens),
      cost_usd: roundHalfEven(entry.cost_usd, 2)
    }));
    executorModels.sort((left, right) => right.total_tokens - left.total_tokens);
    return {
      total_jobs: selected.length,
      offloaded_total_tokens: totalTokens,
      input_tokens: inputTokens,
      uncached_input_tokens: uncachedTokens,
      cache_creation_tokens: creationTokens,
      cached_input_tokens: cachedTokens,
      output_tokens: outputTokens,
      cache_hit_rate: rate(cachedTokens, inputTokens),
      cost_usd: hasCost ? roundHalfEven(cost, 2) : 0,
      by_executor: executors,
      by_model: executorModels
    };
  }
  // -- public snapshot ---------------------------------------------------
  static _trajectoryConversationRefs(conversations) {
    return conversations.slice(0, MAX_CONVERSATIONS).map((conversation) => ({
      id: text(conversation.id),
      title: text(conversation.title),
      project_name: text(conversation.project_name),
      updated_at: iso(conversation.updated_dt) ?? "",
      turns_count: asInt(conversation.turns_count)
    }));
  }
  /**
   * Local executor jobs are the second half of the loop: the AGY transcript
   * says what the product agent decided, job stdout/stderr says what the
   * worker actually did. Keep the list shallow; full logs load on demand.
   */
  _trajectoryExecutors(projectRoot) {
    const jobsDir = path4.join(this.stateDir, "jobs");
    if (!isDir(jobsDir)) {
      return [];
    }
    const out = [];
    const names = sortedEntries(jobsDir, (entry) => isDir(path4.join(jobsDir, entry))).reverse();
    for (const name of names) {
      if (out.length >= 40) break;
      const jobDir = path4.join(jobsDir, name);
      let metaPath = path4.join(jobDir, "meta.json");
      if (!isFile(metaPath)) metaPath = path4.join(jobDir, "job.json");
      const meta = this._readJsonCached(metaPath);
      if (!meta || Object.keys(meta).length === 0) continue;
      const jobRoot = text(meta.project_root) || null;
      if (projectRoot && projectRoot !== "__all__" && !_ContextMonitor._projectMatches(jobRoot, projectRoot)) {
        continue;
      }
      const telemetry = this._jobTelemetry(jobDir, meta, text(meta.executor));
      const stdoutPath = text(meta.stdout_path) || path4.join(jobDir, "stdout.log");
      const stderrPath = text(meta.stderr_path) || path4.join(jobDir, "stderr.log");
      const stdout = _ContextMonitor._readLogTail(stdoutPath, 4e3);
      const stderr = _ContextMonitor._readLogTail(stderrPath, 2e3);
      const created = epoch(meta.created_at);
      const finished = epoch(meta.finished_at);
      const duration = created !== null && finished !== null ? Math.max(0, Math.round((finished - created) * 1e3)) : null;
      const events = stdout.split(/\r?\n/).filter((line) => line.trim().startsWith("{")).length;
      out.push({
        job_id: text(meta.job_id) || name,
        title: text(meta.task_title) || text(meta.title) || name,
        executor: text(meta.executor) || name.split("-")[0],
        model: text(meta.resolved_model) || text(meta.model) || "",
        status: text(meta.status),
        project_name: text(meta.project_name) || (jobRoot ? path4.basename(jobRoot) : ""),
        project_root: jobRoot,
        created_at: created !== null ? iso(new Date(created * 1e3)) ?? "" : "",
        finished_at: finished !== null ? iso(new Date(finished * 1e3)) ?? "" : "",
        duration_ms: duration,
        exit_code: typeof meta.exit_code === "number" ? meta.exit_code : null,
        input_tokens: asInt(telemetry.input_tokens),
        cache_read_tokens: asInt(telemetry.cached_input_tokens) || asInt(telemetry.cache_read_tokens),
        cache_creation_tokens: asInt(telemetry.cache_creation_tokens),
        output_tokens: asInt(telemetry.output_tokens),
        total_tokens: asInt(telemetry.total_tokens) || asInt(telemetry.input_tokens) + asInt(telemetry.output_tokens) + asInt(telemetry.cached_input_tokens),
        stdout_preview: snippet(stdout, 180),
        stderr_preview: snippet(stderr, 160),
        stdout_lines: stdout ? _ContextMonitor._countLines(stdoutPath) : 0,
        stderr_lines: stderr ? _ContextMonitor._countLines(stderrPath) : 0,
        event_count: events
      });
    }
    return out;
  }
  static _countLines(target) {
    try {
      const content = fs5.readFileSync(target, "utf8");
      return content ? content.split(/\r?\n/).length - (content.endsWith("\n") ? 1 : 0) : 0;
    } catch {
      return 0;
    }
  }
  static _readLogTail(target, limit) {
    try {
      const content = fs5.readFileSync(target, "utf8");
      if (content.length <= limit) return content;
      return content.slice(content.length - limit);
    } catch {
      return "";
    }
  }
  static _readWholeLog(target) {
    try {
      return fs5.readFileSync(target, "utf8");
    } catch {
      return "";
    }
  }
  trajectoryExecutorDetail(jobId, maxChars = TRAJECTORY_DETAIL_CHARS) {
    const jobsDir = path4.join(this.stateDir, "jobs");
    const jobDir = path4.join(jobsDir, jobId);
    if (!jobId || !isDir(jobDir)) return null;
    let metaPath = path4.join(jobDir, "meta.json");
    if (!isFile(metaPath)) metaPath = path4.join(jobDir, "job.json");
    const meta = this._readJsonCached(metaPath);
    if (!meta) return null;
    const limit = Math.max(1e3, Math.min(maxChars, TRAJECTORY_DETAIL_CHARS * 2));
    const stdoutPath = text(meta.stdout_path) || path4.join(jobDir, "stdout.log");
    const stderrPath = text(meta.stderr_path) || path4.join(jobDir, "stderr.log");
    const stdout = _ContextMonitor._clipTrajectoryDetail(
      _ContextMonitor._readWholeLog(stdoutPath),
      limit
    );
    const stderr = _ContextMonitor._clipTrajectoryDetail(
      _ContextMonitor._readWholeLog(stderrPath),
      limit
    );
    return {
      surface: "trajectory_executor",
      job_id: jobId,
      stdout: stdout.text,
      stderr: stderr.text,
      truncated: stdout.truncated || stderr.truncated
    };
  }
  static _trajectoryPaginate(turns, limit, beforeStep) {
    const entries = [];
    for (const turn of turns) {
      for (const step of turn.steps) {
        if (beforeStep !== null && step.step_index >= beforeStep) {
          continue;
        }
        entries.push({ turn, step });
      }
    }
    const selected = entries.slice(Math.max(0, entries.length - limit));
    const grouped = /* @__PURE__ */ new Map();
    for (const entry of selected) {
      let turn = grouped.get(entry.turn.id);
      if (!turn) {
        turn = { ...entry.turn, steps: [] };
        grouped.set(entry.turn.id, turn);
      }
      turn.steps.push(entry.step);
    }
    const paginated = [];
    for (const turn of turns) {
      const subset = grouped.get(turn.id);
      if (!subset || subset.steps.length === 0) {
        continue;
      }
      subset.step_count = subset.steps.length;
      const lastStep = subset.steps[subset.steps.length - 1];
      subset.ended_at = lastStep.ended_at || lastStep.created_at || turn.ended_at;
      subset.usage = _ContextMonitor._emptyUsage();
      subset.llm_ms = 0;
      subset.tool_ms = 0;
      for (const step of subset.steps) {
        if (step.usage !== null) {
          subset.usage.input_tokens += step.usage.input_tokens;
          subset.usage.cache_read_tokens += step.usage.cache_read_tokens;
          subset.usage.output_tokens += step.usage.output_tokens;
          subset.usage.total_prompt_tokens += step.usage.total_prompt_tokens;
        }
        if (step.kind === "assistant" && step.duration_ms !== null) {
          subset.llm_ms += step.duration_ms;
        } else if ((step.kind === "tool" || step.kind === "subtool" || step.kind === "error") && step.duration_ms !== null) {
          subset.tool_ms += step.duration_ms;
        }
      }
      subset.usage.cache_hit_rate = rate(
        subset.usage.cache_read_tokens,
        subset.usage.total_prompt_tokens
      );
      paginated.push(subset);
    }
    return { turns: paginated, returned: selected.length };
  }
  /**
   * DSH-shaped trajectory projection over the AGY transcript.
   *
   * `stats` always folds the whole conversation so paging never changes the
   * numbers. `turns` is the paged slice used for rendering.
   */
  trajectorySnapshot(options = {}) {
    const conversationId = options.conversationId ?? options.conversation_id ?? null;
    const projectRoot = options.projectRoot ?? options.project_root ?? null;
    const requestedLimit = Math.trunc(Number(options.limit ?? TRAJECTORY_DEFAULT_LIMIT));
    const limit = Number.isFinite(requestedLimit) ? Math.min(TRAJECTORY_MAX_LIMIT, Math.max(1, requestedLimit)) : TRAJECTORY_DEFAULT_LIMIT;
    const rawBefore = options.beforeStep ?? options.before_step ?? null;
    const beforeStep = rawBefore === null || rawBefore === void 0 || !Number.isFinite(Number(rawBefore)) ? null : Math.trunc(Number(rawBefore));
    const now = this._clock();
    const jobs = this._scanJobs();
    const conversations = this._scanConversations(this._jobRoots(jobs), jobs);
    const active = this._selectActive(conversations, conversationId, projectRoot, now);
    if (active === null) {
      return {
        surface: "trajectory",
        generated_at: iso(now),
        conversation_id: null,
        title: "",
        project_name: "",
        project_root: null,
        model: "",
        total_steps: 0,
        returned_steps: 0,
        truncated: false,
        turns: [],
        stats: _ContextMonitor._trajectoryStats([]),
        conversations: _ContextMonitor._trajectoryConversationRefs(conversations),
        executors: this._trajectoryExecutors(projectRoot)
      };
    }
    const { turns, stats } = this._trajectoryProjection(active);
    const totalSteps = turns.reduce((total, turn) => total + turn.steps.length, 0);
    const paged = _ContextMonitor._trajectoryPaginate(turns, limit, beforeStep);
    return {
      surface: "trajectory",
      generated_at: iso(now),
      conversation_id: text(active.id),
      title: text(active.title),
      project_name: text(active.project_name),
      project_root: active.project_root ? text(active.project_root) : null,
      model: text(active.model),
      total_steps: totalSteps,
      returned_steps: paged.returned,
      truncated: paged.returned < totalSteps,
      turns: paged.turns,
      stats,
      conversations: _ContextMonitor._trajectoryConversationRefs(conversations),
      executors: this._trajectoryExecutors(active.project_root ? text(active.project_root) : projectRoot)
    };
  }
  static _clipTrajectoryDetail(value, limit) {
    if (value.length <= limit) {
      return { text: value, truncated: false };
    }
    return { text: value.slice(0, Math.max(0, limit)), truncated: true };
  }
  /**
   * Full text, thinking, tool arguments and adjacent tool results for one row.
   * Kept out of the list payload so the main session never pays for it.
   */
  trajectoryStepDetail(conversationId, stepIndex, maxChars = TRAJECTORY_DETAIL_CHARS) {
    const now = this._clock();
    const jobs = this._scanJobs();
    const conversations = this._scanConversations(this._jobRoots(jobs), jobs);
    const conversation = conversations.find((entry) => text(entry.id) === conversationId);
    if (!conversation) {
      return null;
    }
    const rawSteps = conversation.steps;
    const projected = this._trajectoryProjection(conversation).turns;
    let step = null;
    for (const turn of projected) {
      step = turn.steps.find((entry) => entry.step_index === stepIndex) ?? null;
      if (step !== null) break;
    }
    if (step === null) {
      return null;
    }
    const kind = step.kind;
    const fieldLimit = Math.max(1e3, Math.min(maxChars, TRAJECTORY_DETAIL_FIELD_CHARS));
    const sourceIndex = step.source_step_index;
    const source = sourceIndex === null ? null : rawSteps.find((entry) => asInt(entry.step_index, Number.NaN) === sourceIndex) ?? null;
    const body = _ContextMonitor._clipTrajectoryDetail(
      step.kind === "assistant" || step.kind === "user" || step.kind === "system" || step.kind === "error" || step.kind === "compaction" ? text(source?.content) || text(source?.error) : step.preview,
      fieldLimit
    );
    const thinking = _ContextMonitor._clipTrajectoryDetail(
      text(source?.thinking),
      fieldLimit
    );
    let resultRow = null;
    if (step.call_id !== null && step.call_index !== null && source !== null) {
      let cursor = rawSteps.indexOf(source) + 1;
      for (let resultIndex = 0; cursor < rawSteps.length && rawSteps[cursor].type === "GENERIC"; resultIndex += 1, cursor += 1) {
        if (resultIndex === step.call_index) {
          resultRow = rawSteps[cursor];
        }
      }
    }
    const toolCalls = [];
    if (step.tool_calls.length > 0 && source !== null) {
      const calls = Array.isArray(source.tool_calls) ? source.tool_calls : [];
      for (const callInfo of step.tool_calls) {
        const callIndex = step.call_index ?? calls.findIndex(
          (call2, index) => _ContextMonitor._trajectoryCallId(source, call2, index) === callInfo.call_id
        );
        const call = calls[callIndex] ?? null;
        if (call === null) continue;
        const parts = _ContextMonitor._trajectoryCallParts(call);
        const args = isRecord(call.args) ? call.args : {};
        const argsText = Object.keys(args).length ? pyJsonDumps(args) : "";
        const clippedArgs = _ContextMonitor._clipTrajectoryDetail(argsText, fieldLimit);
        const resultText = resultRow !== null ? _ContextMonitor._trajectoryResultText(resultRow) : callInfo.result_preview;
        const clippedResult = _ContextMonitor._clipTrajectoryDetail(resultText, fieldLimit);
        toolCalls.push({
          name: parts.name,
          server: parts.server,
          tool: parts.tool,
          args,
          args_text: clippedArgs.text,
          args_truncated: clippedArgs.truncated,
          result_text: clippedResult.text,
          result_truncated: clippedResult.truncated,
          error: resultRow !== null && text(resultRow.status) === "ERROR" ? text(resultRow.error) || text(resultRow.content) : null,
          duration_ms: callInfo.duration_ms,
          duration_estimated: callInfo.duration_estimated,
          subtools: callInfo.subtools.map((sub) => ({
            name: sub.name,
            server: sub.server,
            tool: sub.tool,
            args: {},
            args_text: sub.args_preview,
            args_truncated: false,
            result_text: sub.result_preview,
            result_truncated: false,
            error: sub.status === "ERROR" ? sub.result_preview : null,
            duration_ms: sub.duration_ms,
            duration_estimated: sub.duration_estimated,
            subtools: []
          }))
        });
      }
    }
    return {
      surface: "trajectory_step",
      conversation_id: conversationId,
      step_index: step.step_index,
      kind,
      type: step.type,
      label: step.label,
      created_at: step.created_at,
      duration_ms: step.duration_ms,
      duration_estimated: step.duration_estimated,
      model: step.model || text(conversation.model),
      status: step.status,
      usage: step.usage,
      text: body.text,
      text_truncated: body.truncated,
      thinking: thinking.text,
      thinking_truncated: thinking.truncated,
      tool_calls: toolCalls,
      has_more: stepIndex + 1 < projected.reduce((total, turn) => total + turn.steps.length, 0),
      source_step_index: step.source_step_index,
      parent_step_index: step.parent_step_index,
      depth: step.depth,
      call_id: step.call_id
    };
  }
  snapshot(conversationId = null, window = null, projectRoot = null) {
    if (conversationId !== null && typeof conversationId === "object") {
      const options = conversationId;
      conversationId = options.conversationId ?? options.conversation_id ?? null;
      window = options.window ?? null;
      projectRoot = options.projectRoot ?? options.project_root ?? null;
    }
    const settings = this.loadSettings();
    const now = this._clock();
    const jobs = this._scanJobs();
    const jobRoots = [];
    const seenRoots = /* @__PURE__ */ new Set();
    for (const job of jobs) {
      if (job.project_root) {
        const normalized = normPath(job.project_root);
        if (normalized && !seenRoots.has(normalized)) {
          seenRoots.add(normalized);
          jobRoots.push(normalized);
        }
      }
    }
    const conversations = this._scanConversations(jobRoots, jobs);
    const active = this._selectActive(conversations, conversationId, projectRoot, now);
    const context = this._buildContext(active, settings, now);
    const alerts = this._buildAlerts(active, context, settings, now);
    const [windowKey, windowStart, windowLabel] = this._resolveWindow(
      window,
      settings,
      conversations,
      jobs,
      now
    );
    const usage = this._buildUsage(conversations, jobs, windowStart, now, windowKey);
    return {
      surface: SURFACE,
      generated_at: iso(now),
      window: windowKey,
      window_label: windowLabel,
      window_start_iso: iso(windowStart),
      active_conversation_id: active ? active.id : null,
      conversations: this._conversationSummaries(conversations, settings, context),
      context,
      alerts,
      usage,
      settings: { ...settings }
    };
  }
  /**
   * Single-scan variant used by the unified cockpit: avoids repeating the
   * transcript/job directory scan across every usage window preset.
   */
  snapshotWithWindows(conversationId = null, window = null, projectRoot = null) {
    if (conversationId !== null && typeof conversationId === "object") {
      const options = conversationId;
      conversationId = options.conversationId ?? options.conversation_id ?? null;
      window = options.window ?? null;
      projectRoot = options.projectRoot ?? options.project_root ?? null;
    }
    const settings = this.loadSettings();
    const now = this._clock();
    const jobs = this._scanJobs();
    const jobRoots = [];
    const seenRoots = /* @__PURE__ */ new Set();
    for (const job of jobs) {
      if (job.project_root) {
        const normalized = normPath(job.project_root);
        if (normalized && !seenRoots.has(normalized)) {
          seenRoots.add(normalized);
          jobRoots.push(normalized);
        }
      }
    }
    const conversations = this._scanConversations(jobRoots, jobs);
    const active = this._selectActive(conversations, conversationId, projectRoot, now);
    const context = this._buildContext(active, settings, now);
    const alerts = this._buildAlerts(active, context, settings, now);
    const [windowKey, windowStart, windowLabel] = this._resolveWindow(
      window,
      settings,
      conversations,
      jobs,
      now
    );
    const usage = this._buildUsage(conversations, jobs, windowStart, now, windowKey);
    const primary = {
      surface: SURFACE,
      generated_at: iso(now),
      window: windowKey,
      window_label: windowLabel,
      window_start_iso: iso(windowStart),
      active_conversation_id: active ? active.id : null,
      conversations: this._conversationSummaries(conversations, settings, context),
      context,
      alerts,
      usage,
      settings: { ...settings }
    };
    const windows = {};
    const summarizeWindow = (u) => {
      const gem = isRecord(u.gemini) ? u.gemini : {};
      const exec = isRecord(u.executors) ? u.executors : {};
      return {
        total_tokens: asInt(gem.total_tokens),
        input_tokens: asInt(gem.total_prompt_tokens),
        output_tokens: asInt(gem.output_tokens),
        cache_hit_rate: typeof gem.cache_hit_rate === "number" ? gem.cache_hit_rate : 0,
        cold_start_count: asInt(gem.cold_start_count),
        local_tokens: asInt(exec.offloaded_total_tokens),
        local_cost_usd: typeof exec.cost_usd === "number" && Number.isFinite(exec.cost_usd) ? exec.cost_usd : 0,
        total_jobs: asInt(exec.total_jobs)
      };
    };
    windows[windowKey] = summarizeWindow(usage);
    for (const key of VALID_WINDOWS) {
      if (key === windowKey) {
        continue;
      }
      const [, winStart] = this._resolveWindow(key, settings, conversations, jobs, now);
      let geminiUncached = 0;
      let geminiCached = 0;
      let geminiOutput = 0;
      let coldStarts = 0;
      for (const conversation of conversations) {
        for (const turn of conversation.turns) {
          if (_ContextMonitor._inWindow(turn, winStart, now)) {
            geminiUncached += turn.input_tokens;
            geminiCached += turn.cache_read_tokens;
            geminiOutput += turn.output_tokens;
            if (turn.kind !== "checkpoint" && turn.is_cold_start) {
              coldStarts += 1;
            }
          }
        }
      }
      const totalPrompt = geminiUncached + geminiCached;
      const exec = _ContextMonitor._executorUsage(jobs, winStart, now);
      windows[key] = {
        total_tokens: totalPrompt + geminiOutput,
        input_tokens: totalPrompt,
        output_tokens: geminiOutput,
        cache_hit_rate: rate(geminiCached, totalPrompt),
        cold_start_count: coldStarts,
        local_tokens: asInt(exec.offloaded_total_tokens),
        local_cost_usd: typeof exec.cost_usd === "number" && Number.isFinite(exec.cost_usd) ? exec.cost_usd : 0,
        total_jobs: asInt(exec.total_jobs)
      };
    }
    return { primary, windows };
  }
};

// src/cockpit_bridge.ts
import * as crypto from "node:crypto";
import * as fs14 from "node:fs";
import * as http from "node:http";
import * as path13 from "node:path";

// src/capabilities.ts
import { spawn, spawnSync as spawnSync3 } from "node:child_process";
import * as fs7 from "node:fs";
import * as os4 from "node:os";
import * as path6 from "node:path";

// src/dsh.ts
import * as fs6 from "node:fs";
import * as os3 from "node:os";
import * as path5 from "node:path";
import { spawnSync as spawnSync2 } from "node:child_process";
function trimmedEnv(env, key) {
  const value = env[key];
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed || null;
}
function isExecutableFile(filePath) {
  try {
    if (!fs6.statSync(filePath).isFile()) {
      return false;
    }
    fs6.accessSync(filePath, fs6.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}
function executableNames(command, platform) {
  if (platform !== "win32") {
    return [command];
  }
  return [command, `${command}.exe`, `${command}.cmd`, `${command}.bat`];
}
function findOnPath(command, env, platform) {
  const pathValue = env.PATH ?? env.Path ?? env.path ?? "";
  if (!pathValue) {
    return null;
  }
  const pathApi = platform === "win32" ? path5.win32 : path5.posix;
  const delimiter = platform === "win32" ? ";" : ":";
  for (const rawDir of pathValue.split(delimiter)) {
    const dir = rawDir.trim();
    if (!dir) {
      continue;
    }
    for (const name of executableNames(command, platform)) {
      const candidate = pathApi.join(dir, name);
      if (isExecutableFile(candidate)) {
        return candidate;
      }
    }
  }
  return null;
}
function dshBundleCandidates(homeDir = os3.homedir()) {
  return [
    "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh",
    path5.join(
      homeDir,
      "Applications",
      "DeepSeek Harness.app",
      "Contents",
      "Resources",
      "runtime",
      "cli",
      "bin",
      "dsh"
    )
  ];
}
function resolveDshBin(options = {}) {
  const env = options.env ?? process.env;
  const platform = options.platform ?? process.platform;
  const homeDir = options.homeDir ?? env.HOME ?? env.USERPROFILE ?? os3.homedir();
  for (const key of ["GEMINIRON_DSH_BIN", "DSH_BIN"]) {
    const override = trimmedEnv(env, key);
    if (override) {
      return isExecutableFile(override) ? override : null;
    }
  }
  const onPath = findOnPath("dsh", env, platform);
  if (onPath) {
    return onPath;
  }
  if (platform === "darwin") {
    for (const candidate of dshBundleCandidates(homeDir)) {
      if (isExecutableFile(candidate)) {
        return candidate;
      }
    }
  }
  return null;
}
function resolveDshProfile(options = {}) {
  const env = options.env ?? process.env;
  return trimmedEnv(env, "GEMINIRON_DSH_PROFILE") ?? "headless";
}
function resolveDshPatch(options = {}) {
  const env = options.env ?? process.env;
  return trimmedEnv(env, "GEMINIRON_DSH_PATCH");
}
function parseDshModel(value) {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  const separator = trimmed.indexOf("::");
  if (separator > 0) {
    const provider = trimmed.slice(0, separator).trim();
    const model = trimmed.slice(separator + 2).trim();
    if (provider && model) {
      return { provider, model };
    }
  }
  return { provider: null, model: trimmed };
}
function yamlDoubleQuote(value) {
  return JSON.stringify(value);
}
function buildDshModelPatch(model) {
  const parsed = parseDshModel(model);
  if (!parsed) {
    return null;
  }
  const lines = [
    "- id: agent-default-model",
    "  config:"
  ];
  if (parsed.provider) {
    lines.push(`    provider: ${yamlDoubleQuote(parsed.provider)}`);
  }
  lines.push(`    model: ${yamlDoubleQuote(parsed.model)}`);
  return `${lines.join("\n")}
`;
}
function writeDshModelPatch(outputPath, model) {
  if (!model || !model.trim()) {
    return null;
  }
  const patch = buildDshModelPatch(model);
  if (patch === null) {
    return null;
  }
  fs6.mkdirSync(path5.dirname(outputPath), { recursive: true });
  fs6.writeFileSync(outputPath, patch, "utf8");
  return outputPath;
}
function physicalPath(value) {
  try {
    return fs6.realpathSync(value);
  } catch {
    return safeRealpath(value);
  }
}
function isInside(parent, child) {
  const relative4 = path5.relative(parent, child);
  return relative4 === "" || relative4 !== ".." && !relative4.startsWith(`..${path5.sep}`) && !path5.isAbsolute(relative4);
}
function resolveGitCommonDir(cwd) {
  const effective = physicalPath(cwd);
  let result;
  try {
    result = spawnSync2("git", ["rev-parse", "--git-common-dir"], {
      cwd: effective,
      encoding: "utf8",
      timeout: 1e4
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
  const common = physicalPath(
    path5.isAbsolute(raw) ? raw : path5.join(effective, raw)
  );
  let topLevel = "";
  try {
    const top = spawnSync2("git", ["rev-parse", "--show-toplevel"], {
      cwd: effective,
      encoding: "utf8",
      timeout: 1e4
    });
    if (top.status === 0) {
      topLevel = physicalPath(String(top.stdout ?? "").trim());
    }
  } catch {
    topLevel = "";
  }
  let gitPointer = false;
  if (topLevel) {
    try {
      const dotGit = path5.join(topLevel, ".git");
      const stat = fs6.lstatSync(dotGit);
      gitPointer = stat.isFile();
    } catch {
      gitPointer = false;
    }
  }
  const commonOutside = !isInside(effective, common);
  if (!gitPointer && !commonOutside) {
    return null;
  }
  return common;
}
function asDict(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value : null;
}
function eventText(event) {
  const text2 = event.text ?? event.result;
  return typeof text2 === "string" && text2.trim() ? text2 : null;
}
function reasonKind(value) {
  const reason = asDict(value);
  if (!reason) {
    return null;
  }
  const kind = reason.kind;
  return typeof kind === "string" ? kind.trim().toLowerCase() : null;
}
var COMPLETED_REASON_KINDS = /* @__PURE__ */ new Set(["completed", "success", "ok"]);
function isCompletedKind(kind) {
  return kind === null || COMPLETED_REASON_KINDS.has(kind);
}
var DENIAL_DECISION_RE = /^(?:denied|deny|rejected|reject|auto_review_denied|auto_review_failed)$/i;
var DENIAL_MARKER_RE = /^(AUTO_REVIEW_DENIED|AUTO_REVIEW_FAILED)\b/;
function reviewDenialReason(event) {
  if (event.type !== "tool_result") {
    return null;
  }
  const review = asDict(event.review);
  const code = review ? String(review.code ?? review.reason_code ?? review.marker ?? "").trim() : "";
  if (code === "AUTO_REVIEW_DENIED" || code === "AUTO_REVIEW_FAILED") {
    return code;
  }
  if (review) {
    const decision = String(
      review.decision ?? review.status ?? review.verdict ?? ""
    ).trim().toLowerCase();
    if (DENIAL_DECISION_RE.test(decision)) {
      if (/auto_review_failed|failed/.test(decision)) {
        return "AUTO_REVIEW_FAILED";
      }
      return "AUTO_REVIEW_DENIED";
    }
  }
  const raw = typeof event.result === "string" ? event.result : typeof event.text === "string" ? event.text : "";
  const match = DENIAL_MARKER_RE.exec(raw.trimStart());
  return match ? match[1] : null;
}
function classifyDshEvents(events) {
  let sessionId = null;
  let summary = "";
  let lastText = "";
  let errorText = "";
  let sawTopLevelError = false;
  let fatalTopLevelError = false;
  let anyFinalFailed = false;
  let finalFailureReason = null;
  let cleanFinalCompleted = false;
  let lastTurnEndFailed = false;
  let lastTurnEndReason = null;
  let reviewFailure = null;
  let sawRecoverableDenial = false;
  for (const event of events) {
    const candidateSession = typeof event.sessionId === "string" ? event.sessionId : typeof event.session_id === "string" ? event.session_id : "";
    if (candidateSession.trim()) {
      sessionId = candidateSession.trim();
    }
    const type = typeof event.type === "string" ? event.type : "";
    if (type === "error") {
      sawTopLevelError = true;
      if (event.fatal === true) {
        fatalTopLevelError = true;
      }
      const text2 = eventText(event);
      if (text2) {
        errorText = text2;
      }
      continue;
    }
    if (type === "status" && event.phase === "turn_end") {
      const kind = reasonKind(event.reason);
      lastTurnEndFailed = !isCompletedKind(kind);
      lastTurnEndReason = lastTurnEndFailed ? `turn_end:${kind ?? "error"}` : null;
      continue;
    }
    if (type === "final") {
      const kind = reasonKind(event.reason);
      const failed2 = event.is_error === true || !isCompletedKind(kind);
      cleanFinalCompleted = !failed2;
      if (failed2) {
        anyFinalFailed = true;
        const label = event.is_error === true ? "is_error" : kind ?? "error";
        finalFailureReason = `final:${label}`;
      }
      const text2 = eventText(event);
      if (text2) {
        summary = text2;
      }
      continue;
    }
    if (type === "tool_result") {
      if (String(event.status ?? "").trim().toLowerCase() === "denied") {
        sawRecoverableDenial = true;
      }
      const denial = reviewDenialReason(event);
      if (denial) {
        reviewFailure = denial;
      }
      continue;
    }
    if (type === "text") {
      const text2 = eventText(event);
      if (text2) {
        lastText = text2;
      }
    }
  }
  if (!summary) {
    summary = lastText || errorText;
  }
  let failed = false;
  let failureReason = null;
  if (reviewFailure) {
    failed = true;
    failureReason = reviewFailure;
  } else if (anyFinalFailed) {
    failed = true;
    failureReason = finalFailureReason;
  } else if (fatalTopLevelError) {
    failed = true;
    failureReason = errorText ? `error:${errorText}` : "error";
  } else if (lastTurnEndFailed) {
    failed = true;
    failureReason = lastTurnEndReason;
  } else if (sawTopLevelError && !cleanFinalCompleted) {
    failed = true;
    failureReason = errorText ? `error:${errorText}` : "error";
  } else if (sawRecoverableDenial && !cleanFinalCompleted) {
    failed = true;
    failureReason = "AUTO_REVIEW_DENIED";
  }
  return { sessionId, summary, failed, failureReason };
}
var FULL_READ_LIMIT_BYTES = 2 * 1024 * 1024;
var HEAD_READ_BYTES = 128 * 1024;
var TAIL_READ_BYTES = 512 * 1024;
function readExact(fd, start, length) {
  const buffer = Buffer.alloc(length);
  let offset = 0;
  while (offset < length) {
    const read = fs6.readSync(fd, buffer, offset, length - offset, start + offset);
    if (read <= 0) {
      break;
    }
    offset += read;
  }
  return offset === length ? buffer : buffer.subarray(0, offset);
}
function keepCompleteHeadLines(text2) {
  const index = text2.lastIndexOf("\n");
  return index >= 0 ? text2.slice(0, index + 1) : "";
}
function dropPartialFirstLine(text2) {
  const index = text2.indexOf("\n");
  return index >= 0 ? text2.slice(index + 1) : "";
}
function readDshLog(stdoutPath) {
  let size;
  try {
    size = fs6.statSync(stdoutPath).size;
  } catch {
    return "";
  }
  if (size <= FULL_READ_LIMIT_BYTES) {
    try {
      return fs6.readFileSync(stdoutPath, "utf8");
    } catch {
      return "";
    }
  }
  let fd;
  try {
    fd = fs6.openSync(stdoutPath, "r");
  } catch {
    return "";
  }
  try {
    const tailStart = Math.max(0, size - TAIL_READ_BYTES);
    const headLength = Math.min(HEAD_READ_BYTES, tailStart);
    const head = keepCompleteHeadLines(
      readExact(fd, 0, headLength).toString("utf8")
    );
    const tail = dropPartialFirstLine(
      readExact(fd, tailStart, size - tailStart).toString("utf8")
    );
    return `${head}${tail}`;
  } catch {
    return "";
  } finally {
    try {
      fs6.closeSync(fd);
    } catch {
    }
  }
}
function scanDshResult(stdoutPath) {
  const raw = readDshLog(stdoutPath);
  if (!raw) {
    return { sessionId: null, summary: "", failed: false, failureReason: null };
  }
  const events = [];
  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith("{")) {
      continue;
    }
    try {
      const event = asDict(JSON.parse(line));
      if (event) {
        events.push(event);
      }
    } catch {
      continue;
    }
  }
  return classifyDshEvents(events);
}
function extractDshResultDetailed(stdoutPath, lastMsgPath) {
  const result = scanDshResult(stdoutPath);
  if (lastMsgPath && result.summary) {
    try {
      fs6.mkdirSync(path5.dirname(lastMsgPath), { recursive: true });
      fs6.writeFileSync(lastMsgPath, result.summary, "utf8");
    } catch {
    }
  }
  return result;
}
function extractDshResult(stdoutPath, lastMsgPath) {
  const result = extractDshResultDetailed(stdoutPath, lastMsgPath);
  return [result.sessionId, result.summary];
}

// src/capabilities.ts
var DEFAULT_CACHE_TTL_MS = 3e4;
var VERSION_PROBE_TIMEOUT_MS = 2e3;
var defaultCache = /* @__PURE__ */ new Map();
function envValue(env, ...keys) {
  for (const key of keys) {
    const value = env[key];
    if (typeof value === "string" && value) {
      return value;
    }
  }
  return "";
}
function homeDirFor(env, platform) {
  return envValue(env, "HOME", "USERPROFILE") || os4.homedir();
}
function isExecutableFile2(filePath) {
  try {
    if (!fs7.statSync(filePath).isFile()) {
      return false;
    }
    fs7.accessSync(filePath, fs7.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}
function executableNames2(command, platform) {
  if (platform !== "win32") {
    return [command];
  }
  return [command, `${command}.exe`, `${command}.cmd`, `${command}.bat`];
}
function findExecutable(command, env, platform = process.platform) {
  const pathValue = envValue(env, "PATH", "Path", "path");
  if (!pathValue) {
    return null;
  }
  const pathApi = platform === "win32" ? path6.win32 : path6.posix;
  const delimiter = platform === "win32" ? ";" : ":";
  for (const rawDir of pathValue.split(delimiter)) {
    const dir = rawDir.trim();
    if (!dir) {
      continue;
    }
    for (const name of executableNames2(command, platform)) {
      const candidate = pathApi.join(dir, name);
      if (isExecutableFile2(candidate)) {
        return candidate;
      }
    }
  }
  return null;
}
function hasAgentapi(env, platform, homeDir) {
  const pathApi = platform === "win32" ? path6.win32 : path6.posix;
  const bundled = pathApi.join(homeDir, ".gemini", "antigravity", "bin");
  for (const name of executableNames2("agentapi", platform)) {
    if (isExecutableFile2(pathApi.join(bundled, name))) {
      return true;
    }
  }
  return findExecutable("agentapi", env, platform) !== null;
}
function resolveExecutorPath(name, env, platform, homeDir) {
  if (name === "dsh") {
    return resolveDshBin({ env, platform, homeDir });
  }
  return findExecutable(name, env, platform);
}
function firstVersionLine(stdout, stderr) {
  for (const line of `${stdout}
${stderr}`.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed) {
      return trimmed.slice(0, 200);
    }
  }
  return null;
}
function probeVersionSync(bin, env) {
  try {
    const result = spawnSync3(bin, ["--version"], {
      env,
      encoding: "utf8",
      timeout: VERSION_PROBE_TIMEOUT_MS
    });
    return {
      ok: result.status === 0,
      version: firstVersionLine(String(result.stdout ?? ""), String(result.stderr ?? ""))
    };
  } catch {
    return { ok: false, version: null };
  }
}
function probeVersionAsync(bin, env) {
  return new Promise((resolve8) => {
    let stdout = "";
    let stderr = "";
    let settled = false;
    let timer = null;
    const finish2 = (ok) => {
      if (settled) {
        return;
      }
      settled = true;
      if (timer !== null) {
        clearTimeout(timer);
      }
      resolve8({ ok, version: firstVersionLine(stdout, stderr) });
    };
    let child;
    try {
      child = spawn(bin, ["--version"], {
        env,
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"]
      });
    } catch {
      resolve8({ ok: false, version: null });
      return;
    }
    timer = setTimeout(() => {
      try {
        child.kill("SIGKILL");
      } catch {
      }
      finish2(false);
    }, VERSION_PROBE_TIMEOUT_MS);
    child.stdout?.on("data", (chunk) => {
      if (stdout.length < 4e3) {
        stdout += String(chunk);
      }
    });
    child.stderr?.on("data", (chunk) => {
      if (stderr.length < 4e3) {
        stderr += String(chunk);
      }
    });
    child.on("error", () => finish2(false));
    child.on("close", (code) => finish2(code === 0));
  });
}
function executorSpecs(env, platform, homeDir) {
  return EXECUTOR_NAMES.map((name) => ({
    name,
    path: resolveExecutorPath(name, env, platform, homeDir)
  }));
}
function defaultExecutorFor(options, env) {
  const explicit = typeof options.defaultExecutor === "string" ? options.defaultExecutor.trim().toLowerCase() : "";
  if (EXECUTOR_NAMES.includes(explicit)) {
    return explicit;
  }
  return resolveDefaultExecutorSafe(
    options.pluginRoot,
    options.stateDir ?? resolveStateDir(env),
    env
  );
}
function buildCapabilities(statuses, env, platform, homeDir) {
  const byName = new Map(statuses.map((status) => [status.name, status]));
  return {
    claude: byName.get("claude")?.available === true,
    codex: byName.get("codex")?.available === true,
    dsh: byName.get("dsh")?.available === true,
    agentapi: hasAgentapi(env, platform, homeDir),
    executors: statuses.map((status) => ({ ...status }))
  };
}
function cacheKey(env, platform, homeDir, defaultExecutor) {
  const pathValue = envValue(env, "PATH", "Path", "path");
  const overrides = [
    envValue(env, "GEMINIRON_DSH_BIN"),
    envValue(env, "DSH_BIN")
  ].join("\0");
  return `${platform}\0${homeDir}\0${pathValue}\0${overrides}\0${defaultExecutor}`;
}
function cachedValue(cache, key, options) {
  if (options.forceRefresh === true) {
    return null;
  }
  const ttlMs = options.ttlMs ?? DEFAULT_CACHE_TTL_MS;
  const now = options.now ?? (() => Date.now());
  const at = now();
  const cached = cache.get(key);
  if (cached && at - cached.at >= 0 && at - cached.at < ttlMs) {
    return { ...cached.value, executors: cached.value.executors?.map((item) => ({ ...item })) };
  }
  return null;
}
function cloneCapabilities(value) {
  return {
    ...value,
    executors: value.executors?.map((item) => ({ ...item }))
  };
}
function storeValue(cache, key, value, options) {
  const now = options.now ?? (() => Date.now());
  cache.set(key, { at: now(), value: cloneCapabilities(value) });
}
function probeEnvironmentCapabilities(options = {}) {
  const env = options.env ?? process.env;
  const platform = options.platform ?? process.platform;
  const homeDir = options.homeDir ?? homeDirFor(env, platform);
  const cache = options.cache ?? defaultCache;
  const defaultExecutor = defaultExecutorFor(options, env);
  const key = cacheKey(env, platform, homeDir, defaultExecutor);
  const cached = cachedValue(cache, key, options);
  if (cached) {
    return cached;
  }
  const statuses = executorSpecs(env, platform, homeDir).map(
    (spec) => {
      if (!spec.path) {
        return {
          name: spec.name,
          available: false,
          path: null,
          version: null,
          is_default: spec.name === defaultExecutor
        };
      }
      const probe = probeVersionSync(spec.path, env);
      const available = spec.name === "dsh" ? probe.ok : true;
      return {
        name: spec.name,
        available,
        path: spec.path,
        version: probe.version,
        is_default: spec.name === defaultExecutor
      };
    }
  );
  const value = buildCapabilities(statuses, env, platform, homeDir);
  storeValue(cache, key, value, options);
  return cloneCapabilities(value);
}
async function probeEnvironmentCapabilitiesAsync(options = {}) {
  const env = options.env ?? process.env;
  const platform = options.platform ?? process.platform;
  const homeDir = options.homeDir ?? homeDirFor(env, platform);
  const cache = options.cache ?? defaultCache;
  const defaultExecutor = defaultExecutorFor(options, env);
  const key = cacheKey(env, platform, homeDir, defaultExecutor);
  const cached = cachedValue(cache, key, options);
  if (cached) {
    return cached;
  }
  const statuses = await Promise.all(
    executorSpecs(env, platform, homeDir).map(async (spec) => {
      if (!spec.path) {
        return {
          name: spec.name,
          available: false,
          path: null,
          version: null,
          is_default: spec.name === defaultExecutor
        };
      }
      const probe = await probeVersionAsync(spec.path, env);
      return {
        name: spec.name,
        available: spec.name === "dsh" ? probe.ok : true,
        path: spec.path,
        version: probe.version,
        is_default: spec.name === defaultExecutor
      };
    })
  );
  const value = buildCapabilities(statuses, env, platform, homeDir);
  storeValue(cache, key, value, options);
  return cloneCapabilities(value);
}
function executorStatusesFromCapabilities(capabilities, defaultExecutor = "dsh") {
  if (Array.isArray(capabilities?.executors)) {
    return capabilities.executors.map((item) => ({
      ...item,
      is_default: item.name === defaultExecutor
    }));
  }
  const fallback = capabilities ?? {};
  return EXECUTOR_NAMES.map((name) => ({
    name,
    available: fallback[name] === true,
    path: null,
    version: null,
    is_default: name === defaultExecutor
  }));
}

// src/attention.ts
import * as fs8 from "node:fs";
import * as path7 from "node:path";
function attentionDismissedPath(stateDir) {
  return path7.join(stateDir, "attention_dismissed.json");
}
function isDict3(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function asString(value) {
  return typeof value === "string" ? value.trim() : "";
}
function asNumber(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
function emptyStore() {
  return { version: 1, items: {} };
}
function readAttentionDismissed(stateDir) {
  let raw;
  try {
    raw = JSON.parse(fs8.readFileSync(attentionDismissedPath(stateDir), "utf8"));
  } catch {
    return emptyStore();
  }
  if (!isDict3(raw)) {
    return emptyStore();
  }
  const candidates = isDict3(raw.items) ? raw.items : raw;
  const items = {};
  for (const [key, value] of Object.entries(candidates)) {
    if (key === "version" || !isDict3(value)) {
      continue;
    }
    const nodeId = asString(value.node_id) || key;
    const jobId = asString(value.job_id) || nodeId;
    const dismissedAt = asNumber(value.dismissed_at) ?? asNumber(value.at) ?? 0;
    items[key] = {
      node_id: nodeId,
      job_id: jobId,
      conversation_id: asString(value.conversation_id) || null,
      dismissed_at: dismissedAt
    };
  }
  return { version: 1, items };
}
function storeKey(conversationId, nodeId) {
  return `${conversationId || "_"}:${nodeId}`;
}
function dismissAttention(stateDir, input) {
  const jobId = asString(input.jobId ?? input.job_id);
  if (!jobId) {
    throw new Error("job_id is required for dismiss_attention.");
  }
  const nodeId = asString(input.nodeId ?? input.node_id) || jobId;
  const conversationId = asString(input.conversationId ?? input.conversation_id) || null;
  const dismissedAt = asNumber(input.dismissedAt ?? input.dismissed_at) ?? Math.floor(Date.now() / 1e3);
  const record = {
    node_id: nodeId,
    job_id: jobId,
    conversation_id: conversationId,
    dismissed_at: dismissedAt
  };
  const target = attentionDismissedPath(stateDir);
  return withFileLock(target, () => {
    const store = readAttentionDismissed(stateDir);
    store.items[storeKey(conversationId, nodeId)] = record;
    if (nodeId !== jobId) {
      store.items[storeKey(conversationId, jobId)] = record;
    }
    fs8.mkdirSync(stateDir, { recursive: true });
    atomicWriteJson(target, store);
    return record;
  });
}
function findAttentionDismissal(stateDir, lookup, store = readAttentionDismissed(stateDir)) {
  const conversationId = asString(lookup.conversationId ?? lookup.conversation_id) || null;
  const nodeId = asString(lookup.nodeId ?? lookup.node_id);
  const jobIds = /* @__PURE__ */ new Set();
  for (const id of lookup.jobIds ?? lookup.job_ids ?? []) {
    const value = asString(id);
    if (value) {
      jobIds.add(value);
    }
  }
  if (nodeId) {
    jobIds.add(nodeId);
  }
  const keys = /* @__PURE__ */ new Set();
  for (const id of jobIds) {
    if (conversationId) {
      keys.add(storeKey(conversationId, id));
    }
    keys.add(storeKey(null, id));
  }
  for (const key of keys) {
    const record = store.items[key];
    if (record) {
      return record;
    }
  }
  for (const record of Object.values(store.items)) {
    const sameConversation = !conversationId || !record.conversation_id || record.conversation_id === conversationId;
    const jobMatch = jobIds.has(record.job_id);
    const nodeMatch = jobIds.has(record.node_id);
    if (!sameConversation && !jobMatch) {
      continue;
    }
    if (jobMatch || nodeMatch) {
      return record;
    }
  }
  return null;
}

// src/sidebar_title.ts
import * as fs11 from "node:fs";
import * as path10 from "node:path";

// src/ls_hub.ts
import * as fs9 from "node:fs";
import * as os5 from "node:os";
import * as path8 from "node:path";
function isDict4(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function asString2(value) {
  return typeof value === "string" ? value.trim() : "";
}
function defaultDaemonDir() {
  return path8.join(os5.homedir(), ".gemini", "antigravity", "daemon");
}
function readHub(daemonDir = defaultDaemonDir()) {
  let names;
  try {
    names = fs9.readdirSync(daemonDir).filter((name) => name.startsWith("hub_") && name.endsWith(".json"));
  } catch {
    return null;
  }
  for (const name of names) {
    try {
      const raw = JSON.parse(fs9.readFileSync(path8.join(daemonDir, name), "utf8"));
      if (!isDict4(raw)) continue;
      const httpPort = Number(raw.httpPort);
      const csrfToken = typeof raw.csrfToken === "string" ? raw.csrfToken : "";
      if (!Number.isInteger(httpPort) || httpPort <= 0 || !csrfToken) continue;
      return { httpPort, csrfToken };
    } catch {
    }
  }
  return null;
}
function resolveLsConnection(env = process.env, daemonDir) {
  const address = asString2(env.ANTIGRAVITY_LS_ADDRESS);
  const token = asString2(env.ANTIGRAVITY_CSRF_TOKEN);
  if (address && token) return { address, token };
  const hub = readHub(daemonDir);
  if (!hub) return null;
  return {
    address: `http://127.0.0.1:${hub.httpPort}`,
    token: hub.csrfToken
  };
}
function conversationServiceUrl(address, method) {
  const trimmed = address.trim().replace(/\/+$/, "");
  const base = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  return `${base}/product.v1.ConversationService/${method}`;
}

// src/pending_completions.ts
import * as fs10 from "node:fs";
import * as path9 from "node:path";
import { randomBytes } from "node:crypto";
function isRecord2(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function asString3(value, fallback = "") {
  return typeof value === "string" ? value : fallback;
}
function normalizeItem(raw) {
  if (!isRecord2(raw)) return null;
  const jobId = asString3(raw.job_id) || asString3(raw.id);
  const conversationId = asString3(raw.conversation_id);
  if (!jobId || !conversationId) return null;
  const created = Number(raw.created_at);
  const deferred = Number(raw.wake_deferred_at);
  return {
    id: asString3(raw.id) || jobId,
    job_id: jobId,
    conversation_id: conversationId,
    batch_id: typeof raw.batch_id === "string" ? raw.batch_id : null,
    task_title: typeof raw.task_title === "string" ? raw.task_title : null,
    status: asString3(raw.status, "completed"),
    summary: typeof raw.summary === "string" ? raw.summary : null,
    message: asString3(raw.message),
    created_at: Number.isFinite(created) ? created : Number.isFinite(deferred) ? deferred : 0,
    wake_deferred_at: Number.isFinite(deferred) ? deferred : 0,
    wake_deferred_reason: asString3(raw.wake_deferred_reason, "user_moved_on"),
    confirmed_at: typeof raw.confirmed_at === "number" && Number.isFinite(raw.confirmed_at) ? raw.confirmed_at : null,
    confirmed_by: raw.confirmed_by === "reported" || raw.confirmed_by === "dismissed" ? raw.confirmed_by : null
  };
}
function readPendingCompletions(stateDir = DEFAULT_STATE_DIR) {
  let raw;
  try {
    raw = JSON.parse(fs10.readFileSync(pendingCompletionsPath(stateDir), "utf8"));
  } catch {
    return [];
  }
  const items = isRecord2(raw) && Array.isArray(raw.items) ? raw.items : Array.isArray(raw) ? raw : [];
  const result = [];
  for (const item of items) {
    const normalized = normalizeItem(item);
    if (normalized) result.push(normalized);
  }
  return result;
}
function writePendingCompletions(stateDir, items) {
  const target = pendingCompletionsPath(stateDir);
  const payload = { version: 1, items };
  fs10.mkdirSync(path9.dirname(target), { recursive: true });
  const tmp = `${target}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`;
  try {
    fs10.writeFileSync(tmp, `${JSON.stringify(payload, null, 2)}
`, { encoding: "utf8", mode: 384 });
    fs10.renameSync(tmp, target);
  } catch (error) {
    try {
      fs10.rmSync(tmp, { force: true });
    } catch {
    }
    throw error;
  }
}
var PENDING_LOCK_STALE_MS = 10 * 60 * 1e3;
var PENDING_LOCK_WAIT_MS = 5e3;
var PENDING_LOCK_RETRY_MS = 20;
var LOCK_SLEEP = new Int32Array(new SharedArrayBuffer(4));
function pendingCompletionsLockPath(stateDir = DEFAULT_STATE_DIR) {
  return `${pendingCompletionsPath(stateDir)}.lock`;
}
function releasePendingLock(lockPath) {
  try {
    fs10.rmSync(lockPath, { force: true });
  } catch {
  }
}
function acquirePendingLock(stateDir, waitMs = PENDING_LOCK_WAIT_MS) {
  const lockPath = pendingCompletionsLockPath(stateDir);
  fs10.mkdirSync(path9.dirname(lockPath), { recursive: true });
  const deadline = Date.now() + Math.max(0, waitMs);
  for (; ; ) {
    try {
      fs10.writeFileSync(lockPath, `${process.pid}
`, {
        encoding: "utf8",
        mode: 384,
        flag: "wx"
      });
      return lockPath;
    } catch {
      let stale = false;
      try {
        stale = Date.now() - fs10.statSync(lockPath).mtimeMs > PENDING_LOCK_STALE_MS;
      } catch {
      }
      if (stale) {
        const claimPath = `${lockPath}.stale-claim`;
        let claimed = false;
        try {
          fs10.writeFileSync(claimPath, `${process.pid}
`, {
            encoding: "utf8",
            mode: 384,
            flag: "wx"
          });
          claimed = true;
        } catch {
          try {
            if (Date.now() - fs10.statSync(claimPath).mtimeMs > PENDING_LOCK_STALE_MS) {
              fs10.rmSync(claimPath, { force: true });
            }
          } catch {
          }
        }
        if (claimed) {
          try {
            let stillStale = false;
            try {
              stillStale = Date.now() - fs10.statSync(lockPath).mtimeMs > PENDING_LOCK_STALE_MS;
            } catch {
            }
            if (stillStale) {
              const tomb = `${lockPath}.stale.${process.pid}.${randomBytes(4).toString("hex")}`;
              try {
                fs10.renameSync(lockPath, tomb);
                fs10.rmSync(tomb, { force: true });
              } catch {
              }
            }
          } finally {
            try {
              fs10.rmSync(claimPath, { force: true });
            } catch {
            }
          }
        }
        if (Date.now() >= deadline) {
          return null;
        }
        Atomics.wait(LOCK_SLEEP, 0, 0, PENDING_LOCK_RETRY_MS);
        continue;
      }
      if (Date.now() >= deadline) {
        return null;
      }
      Atomics.wait(LOCK_SLEEP, 0, 0, PENDING_LOCK_RETRY_MS);
    }
  }
}
function withPendingLock(stateDir, fn) {
  const lock = acquirePendingLock(stateDir);
  if (lock === null) {
    throw new Error("Timed out waiting for the pending completions lock");
  }
  try {
    return fn();
  } finally {
    releasePendingLock(lock);
  }
}
var changeListeners = /* @__PURE__ */ new Set();
function onPendingCompletionsChanged(listener) {
  changeListeners.add(listener);
  return () => changeListeners.delete(listener);
}
function notifyPendingChange(stateDir, conversationIds) {
  const ids = [...new Set(conversationIds.map((id) => asString3(id).trim()).filter(Boolean))];
  if (ids.length === 0) return;
  for (const listener of changeListeners) {
    try {
      listener(stateDir, ids);
    } catch {
    }
  }
}
function addPendingCompletion(stateDir, item) {
  const result = withPendingLock(stateDir, () => {
    const items = readPendingCompletions(stateDir);
    const index = items.findIndex(
      (entry) => entry.id === item.id || entry.job_id === item.job_id
    );
    if (index >= 0) {
      const existing = items[index];
      if (existing.confirmed_at !== null) {
        return { stored: existing, changed: false };
      }
      items[index] = { ...item, confirmed_at: null, confirmed_by: null };
    } else {
      items.push({ ...item, confirmed_at: null, confirmed_by: null });
    }
    writePendingCompletions(stateDir, items);
    return {
      stored: items.find((entry) => entry.id === item.id || entry.job_id === item.job_id) ?? item,
      changed: true
    };
  });
  if (result.changed) notifyPendingChange(stateDir, [result.stored.conversation_id]);
  return result.stored;
}
function listPendingCompletions(stateDir, conversationId) {
  const id = typeof conversationId === "string" ? conversationId.trim() : "";
  if (!id) return [];
  return readPendingCompletions(stateDir).filter((item) => item.confirmed_at === null && item.conversation_id === id).sort((left, right) => right.created_at - left.created_at);
}
function readConversationJobMetas(stateDir, conversationId) {
  const jobsDir = path9.join(stateDir, "jobs");
  let names;
  try {
    names = fs10.readdirSync(jobsDir);
  } catch {
    return [];
  }
  const metas = [];
  for (const name of names) {
    try {
      const raw = JSON.parse(fs10.readFileSync(path9.join(jobsDir, name, "meta.json"), "utf8"));
      if (!isRecord2(raw)) continue;
      if (asString3(raw.origin_conversation_id).trim() !== conversationId) continue;
      const batch = asString3(raw.batch_id).trim();
      const created = Number(raw.created_at);
      if (!batch || !Number.isFinite(created)) continue;
      metas.push({
        job_id: asString3(raw.job_id),
        conversation_id: conversationId,
        batch_id: batch,
        created_at: created
      });
    } catch {
    }
  }
  return metas;
}
function earliestBatchTimes(jobs) {
  const earliest = /* @__PURE__ */ new Map();
  for (const job of jobs) {
    const previous = earliest.get(job.batch_id);
    if (previous === void 0 || job.created_at < previous) {
      earliest.set(job.batch_id, job.created_at);
    }
  }
  return earliest;
}
function pruneStalePendingCompletions(stateDir, conversationIdOrOptions, maybeOptions = {}) {
  const options = conversationIdOrOptions !== null && typeof conversationIdOrOptions === "object" ? conversationIdOrOptions : maybeOptions;
  const conversationId = typeof conversationIdOrOptions === "string" ? conversationIdOrOptions.trim() : asString3(options.conversationId).trim();
  if (conversationIdOrOptions !== void 0 && !conversationId) return [];
  const items = conversationId ? listPendingCompletions(stateDir, conversationId) : readPendingCompletions(stateDir).filter((item) => item.confirmed_at === null);
  if (items.length === 0) return [];
  const groups = /* @__PURE__ */ new Map();
  for (const item of items) {
    const key = item.conversation_id;
    if (!key) continue;
    const list = groups.get(key) ?? [];
    list.push(item);
    groups.set(key, list);
  }
  const pruned = [];
  for (const [id, group] of groups) {
    const provided = Array.isArray(options.jobs) ? options.jobs : null;
    const source = provided ?? readConversationJobMetas(stateDir, id);
    const jobs = [];
    for (const raw of source) {
      if (!isRecord2(raw)) continue;
      const batch = asString3(raw.batch_id).trim();
      const created = Number(raw.created_at);
      const origin = asString3(raw.origin_conversation_id).trim();
      if (!batch || !Number.isFinite(created) || origin && origin !== id) continue;
      jobs.push({
        job_id: asString3(raw.job_id),
        conversation_id: id,
        batch_id: batch,
        created_at: created
      });
    }
    if (jobs.length === 0) continue;
    const batches = earliestBatchTimes(jobs);
    const staleIds = [];
    for (const item of group) {
      const itemBatch = asString3(item.batch_id).trim();
      if (!itemBatch) continue;
      const watermark = Number.isFinite(item.wake_deferred_at) && item.wake_deferred_at > 0 ? item.wake_deferred_at : item.created_at;
      if (!Number.isFinite(watermark) || watermark <= 0) continue;
      for (const [batch, earliest] of batches) {
        if (batch === itemBatch) continue;
        if (earliest > watermark) {
          staleIds.push(item.id);
          break;
        }
      }
    }
    if (staleIds.length === 0) continue;
    pruned.push(
      ...confirmPendingCompletions(stateDir, {
        conversationId: id,
        ids: staleIds,
        confirmedBy: "dismissed"
      })
    );
  }
  return pruned;
}
function autoConfirmPendingForJob(stateDir, jobId, confirmedBy = "reported") {
  const id = asString3(jobId).trim();
  if (!id) return [];
  const present = readPendingCompletions(stateDir).some(
    (item) => item.confirmed_at === null && (item.id === id || item.job_id === id)
  );
  if (!present) return [];
  return confirmPendingCompletions(stateDir, {
    id,
    jobId: id,
    confirmedBy
  });
}
function confirmPendingCompletions(stateDir, options) {
  const id = typeof options.id === "string" && options.id ? options.id : null;
  const jobId = typeof options.jobId === "string" && options.jobId ? options.jobId : null;
  const ids = new Set(
    (Array.isArray(options.ids) ? options.ids : []).map((value) => String(value ?? "").trim()).filter(Boolean)
  );
  const conversationId = typeof options.conversationId === "string" && options.conversationId.trim() ? options.conversationId.trim() : null;
  if (!id && !jobId && ids.size === 0 && !conversationId) {
    throw new Error(
      "Refusing to clear the pending-completions inbox without a conversation or explicit id/ids"
    );
  }
  const nowSec2 = options.nowSec ?? Date.now() / 1e3;
  const confirmed = withPendingLock(stateDir, () => {
    const items = readPendingCompletions(stateDir);
    const cleared = [];
    const remaining = [];
    for (const item of items) {
      if (item.confirmed_at !== null) continue;
      if (conversationId && item.conversation_id !== conversationId) {
        remaining.push(item);
        continue;
      }
      if (id || jobId || ids.size > 0) {
        const matchesId = id !== null && (item.id === id || item.job_id === id);
        const matchesJob = jobId !== null && item.job_id === jobId;
        const matchesIds = ids.has(item.id) || ids.has(item.job_id);
        if (!matchesId && !matchesJob && !matchesIds) {
          remaining.push(item);
          continue;
        }
      }
      item.confirmed_at = nowSec2;
      item.confirmed_by = options.confirmedBy;
      cleared.push({ ...item });
    }
    if (cleared.length > 0) {
      writePendingCompletions(stateDir, remaining);
    }
    return cleared;
  });
  if (confirmed.length > 0) {
    notifyPendingChange(
      stateDir,
      confirmed.map((item) => item.conversation_id)
    );
  }
  return confirmed;
}
function pendingCompletionSummary(items) {
  return items.map((item) => ({
    id: item.id,
    job_id: item.job_id,
    conversation_id: item.conversation_id,
    batch_id: item.batch_id,
    task_title: item.task_title,
    status: item.status,
    summary: item.summary ? item.summary.slice(0, 280) : null,
    created_at: item.created_at,
    wake_deferred_at: item.wake_deferred_at,
    wake_deferred_reason: item.wake_deferred_reason
  }));
}

// src/sidebar_title.ts
var SIDEBAR_TITLES_FILE = "sidebar_titles.json";
var SIDEBAR_RUNNING_PREFIX = "\u26A1 ";
var SIDEBAR_ATTENTION_PREFIX = "\u{1F534} ";
var SIDEBAR_PENDING_PREFIX = "\u{1F514} ";
var SIDEBAR_TITLE_RPC_TIMEOUT_MS = 2e3;
var SIDEBAR_TITLE_RETRY_DELAYS_MS = [1e3, 3e3, 8e3, 2e4];
var SIDEBAR_TITLE_RECONCILE_INTERVAL_MS = 3e4;
var MANAGED_PREFIX_RE = /^(?:⚡|🔴|🔔)[\uFE0E\uFE0F]?\s+/;
var ACTIVE_STATUSES = /* @__PURE__ */ new Set([
  "running",
  "queued",
  "pending",
  "starting",
  "in_progress"
]);
function logSidebarTitleDiagnostic(diagnostic) {
  try {
    console.error(`[geminiron] sidebar_title ${JSON.stringify(diagnostic)}`);
  } catch {
  }
}
function isDict5(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function asString4(value) {
  return typeof value === "string" ? value : "";
}
function errorMessage(error) {
  if (error instanceof Error) return error.message;
  return String(error ?? "unknown error");
}
function classifyTransportError(error) {
  const name = isDict5(error) ? asString4(error.name) : "";
  const message = errorMessage(error).toLowerCase();
  if (name === "TimeoutError" || name === "AbortError") return "timeout";
  if (message.includes("timeout") || message.includes("timed out") || message.includes("aborted")) {
    return "timeout";
  }
  return "exception";
}
function sidebarTitlesPath(stateDir) {
  return path10.join(stateDir, SIDEBAR_TITLES_FILE);
}
function stripManagedPrefix(title) {
  let current = asString4(title);
  while (MANAGED_PREFIX_RE.test(current)) {
    current = current.replace(MANAGED_PREFIX_RE, "");
  }
  return current;
}
function readSidebarTitles(stateDir) {
  try {
    const parsed = JSON.parse(fs11.readFileSync(sidebarTitlesPath(stateDir), "utf8"));
    if (!isDict5(parsed) || !isDict5(parsed.entries)) {
      return { version: 1, entries: {} };
    }
    const entries = {};
    for (const [id, raw] of Object.entries(parsed.entries)) {
      if (!isDict5(raw)) continue;
      const prefix = asString4(raw.prefix);
      entries[id] = {
        prefix,
        had_custom_title: raw.had_custom_title === true,
        base_title: asString4(raw.base_title),
        updated_at: typeof raw.updated_at === "number" && Number.isFinite(raw.updated_at) ? raw.updated_at : 0
      };
    }
    return { version: 1, entries };
  } catch {
    return { version: 1, entries: {} };
  }
}
function writeSidebarTitles(stateDir, store) {
  try {
    fs11.mkdirSync(stateDir, { recursive: true });
    atomicWriteJson(sidebarTitlesPath(stateDir), {
      version: 1,
      entries: store.entries
    });
  } catch {
  }
}
function persistEntry(stateDir, conversationId, entry) {
  try {
    withFileLock(sidebarTitlesPath(stateDir), () => {
      const store = readSidebarTitles(stateDir);
      store.entries[conversationId] = entry;
      writeSidebarTitles(stateDir, store);
    });
  } catch {
  }
}
function conversationJobs(stateDir, conversationId) {
  const id = asString4(conversationId).trim();
  if (!id) return [];
  const jobsDir = path10.join(stateDir, "jobs");
  let names;
  try {
    names = fs11.readdirSync(jobsDir);
  } catch {
    return [];
  }
  const jobs = [];
  for (const name of names) {
    try {
      const raw = JSON.parse(fs11.readFileSync(path10.join(jobsDir, name, "meta.json"), "utf8"));
      if (!isDict5(raw)) continue;
      if (asString4(raw.origin_conversation_id).trim() !== id) continue;
      jobs.push(raw);
    } catch {
    }
  }
  return jobs;
}
function isActiveJob(job) {
  return ACTIVE_STATUSES.has(asString4(job.status).trim().toLowerCase());
}
function computeDesiredSidebarPrefix(jobs, options = {}) {
  if (jobs.some(isActiveJob)) return SIDEBAR_RUNNING_PREFIX;
  const attention = attentionForJobs([...jobs], {
    stateDir: options.stateDir ?? null,
    conversationId: options.conversationId ?? null,
    now: options.now
  });
  for (const value of attention.values()) {
    if (value?.active === true) return SIDEBAR_ATTENTION_PREFIX;
  }
  const stateDir = asString4(options.stateDir).trim();
  const conversationId = asString4(options.conversationId).trim();
  if (stateDir && conversationId) {
    try {
      pruneStalePendingCompletions(stateDir, conversationId, { jobs });
      if (listPendingCompletions(stateDir, conversationId).length > 0) {
        return SIDEBAR_PENDING_PREFIX;
      }
    } catch {
    }
  }
  return "";
}
function desiredPrefixFor(stateDir, conversationId, options, nowSec2) {
  let enabled;
  if (options.enabled !== void 0) {
    enabled = options.enabled;
  } else {
    try {
      enabled = resolveSidebarTitleStatus(stateDir, { env: options.env ?? process.env });
    } catch {
      enabled = true;
    }
  }
  if (!enabled) return "";
  return computeDesiredSidebarPrefix(conversationJobs(stateDir, conversationId), {
    stateDir,
    conversationId,
    now: nowSec2
  });
}
function decideSidebarTitle(currentTitle, summary, prior, desiredPrefix, nowSec2) {
  const current = asString4(currentTitle);
  const summaryText = asString4(summary).trim();
  const strippedCurrent = stripManagedPrefix(current);
  const prefix = desiredPrefix === SIDEBAR_ATTENTION_PREFIX || desiredPrefix === SIDEBAR_RUNNING_PREFIX || desiredPrefix === SIDEBAR_PENDING_PREFIX ? desiredPrefix : "";
  if (!current.trim() && !summaryText) {
    return {
      skip: true,
      target: current,
      changed: false,
      entry: {
        prefix: "",
        had_custom_title: prior?.had_custom_title ?? false,
        base_title: stripManagedPrefix(asString4(prior?.base_title)),
        updated_at: nowSec2
      }
    };
  }
  let hadCustomTitle;
  let baseTitle;
  if (prior) {
    hadCustomTitle = prior.had_custom_title;
    baseTitle = stripManagedPrefix(asString4(prior.base_title));
    if (current.trim()) {
      const priorBase = stripManagedPrefix(asString4(prior.base_title)).trim();
      if (strippedCurrent !== priorBase) {
        const summaryOnlyRename = !hadCustomTitle && Boolean(summaryText) && strippedCurrent === summaryText;
        if (!summaryOnlyRename) {
          hadCustomTitle = true;
          baseTitle = strippedCurrent;
        } else {
          baseTitle = summaryText;
        }
      }
    }
  } else if (!current.trim()) {
    hadCustomTitle = false;
    baseTitle = summaryText;
  } else if (summaryText && strippedCurrent === summaryText) {
    hadCustomTitle = false;
    baseTitle = summaryText;
  } else {
    hadCustomTitle = true;
    baseTitle = strippedCurrent;
  }
  let target;
  if (prefix) {
    target = hadCustomTitle ? prefix + (strippedCurrent || baseTitle || summaryText) : prefix + (summaryText || strippedCurrent || baseTitle);
  } else if (hadCustomTitle) {
    target = strippedCurrent || baseTitle;
  } else if (strippedCurrent === baseTitle) {
    target = "";
  } else {
    target = strippedCurrent;
  }
  if (!prefix) target = stripManagedPrefix(target);
  return {
    skip: false,
    target,
    changed: target !== current,
    entry: {
      prefix,
      had_custom_title: hadCustomTitle,
      base_title: baseTitle,
      updated_at: nowSec2
    }
  };
}
function conversationAnnotations(payload) {
  if (!isDict5(payload)) return {};
  const conversation = isDict5(payload.conversation) ? payload.conversation : payload;
  return isDict5(conversation.annotations) ? { ...conversation.annotations } : {};
}
function conversationTitleParts(payload) {
  if (!isDict5(payload)) return { title: "", summary: "" };
  const conversation = isDict5(payload.conversation) ? payload.conversation : payload;
  const annotations = conversationAnnotations(conversation);
  const state = isDict5(conversation.state) ? conversation.state : {};
  return {
    title: asString4(annotations.title),
    summary: asString4(state.summary)
  };
}
function timeoutSignal(timeoutMs) {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    return AbortSignal.timeout(timeoutMs);
  }
  return void 0;
}
function connectionFor(options) {
  if (options.connection !== void 0) return options.connection;
  return resolveLsConnection(options.env ?? process.env, options.daemonDir);
}
async function postConversation(method, body, options) {
  let connection;
  try {
    connection = connectionFor(options);
  } catch (error) {
    return {
      ok: false,
      reason: "service_discovery_failed",
      phase: "connection",
      detail: errorMessage(error)
    };
  }
  if (!connection) {
    return {
      ok: false,
      reason: "service_unavailable",
      phase: "connection",
      detail: "no reachable ConversationService (LS hub/env missing)"
    };
  }
  const fetchImpl = options.fetchImpl ?? fetch;
  if (typeof fetchImpl !== "function") {
    return {
      ok: false,
      reason: "fetch_unavailable",
      phase: "connection",
      detail: "no fetch implementation"
    };
  }
  const timeoutMs = typeof options.timeoutMs === "number" && options.timeoutMs > 0 ? options.timeoutMs : SIDEBAR_TITLE_RPC_TIMEOUT_MS;
  try {
    const response = await fetchImpl(
      conversationServiceUrl(connection.address, method),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Connect-Protocol-Version": "1",
          "x-antigravity-csrf-token": connection.token
        },
        body: JSON.stringify(body),
        signal: timeoutSignal(timeoutMs)
      }
    );
    if (!response.ok) {
      return {
        ok: false,
        reason: response.status === 409 ? "concurrency_conflict" : "http_error",
        phase: "response",
        status: response.status,
        detail: `${method} HTTP ${response.status}`
      };
    }
    const requireJson = method !== "UpdateConversation";
    let text2;
    try {
      text2 = await response.text();
    } catch (error) {
      if (!requireJson) return { ok: true, payload: null };
      return {
        ok: false,
        reason: "malformed_response",
        phase: "response",
        detail: `${method} body could not be read: ${errorMessage(error)}`
      };
    }
    if (!text2.trim()) {
      if (!requireJson) return { ok: true, payload: null };
      return {
        ok: false,
        reason: "malformed_response",
        phase: "response",
        detail: `${method} returned an empty body`
      };
    }
    try {
      return { ok: true, payload: JSON.parse(text2) };
    } catch (error) {
      if (!requireJson) return { ok: true, payload: null };
      return {
        ok: false,
        reason: "malformed_response",
        phase: "response",
        detail: `${method} returned invalid JSON: ${errorMessage(error)}`
      };
    }
  } catch (error) {
    return {
      ok: false,
      reason: classifyTransportError(error),
      phase: "transport",
      detail: errorMessage(error)
    };
  }
}
function failureFromRpc(prefix, result) {
  return {
    ok: false,
    phase: prefix,
    reason: result.reason,
    status: result.status,
    detail: result.detail
  };
}
async function runSync(stateDir, conversationId, options) {
  const id = asString4(conversationId).trim();
  if (!id) return { ok: true, changed: false, skipped: true };
  const nowSec2 = typeof options.now === "number" && Number.isFinite(options.now) ? options.now : Date.now() / 1e3;
  let desiredPrefix;
  try {
    desiredPrefix = desiredPrefixFor(stateDir, id, options, nowSec2);
  } catch (error) {
    return {
      ok: false,
      phase: "settings",
      reason: "settings_resolution_failed",
      detail: errorMessage(error)
    };
  }
  let payload = null;
  if (options.conversation !== void 0) {
    if (options.conversation === null) {
      return { ok: true, changed: false, skipped: true };
    }
    if (!isDict5(options.conversation)) {
      return {
        ok: false,
        phase: "get",
        reason: "malformed_response",
        detail: "conversation payload is not an object"
      };
    }
    payload = options.conversation;
  } else if (options.getConversation) {
    try {
      const result = await options.getConversation(id);
      if (!isDict5(result)) {
        return {
          ok: false,
          phase: "get",
          reason: "malformed_response",
          detail: "getConversation returned no conversation object"
        };
      }
      payload = result;
    } catch (error) {
      return {
        ok: false,
        phase: "get",
        reason: classifyTransportError(error),
        detail: errorMessage(error)
      };
    }
  } else {
    const result = await postConversation("GetConversation", { conversationId: id }, options);
    if (!result.ok) return failureFromRpc("get", result);
    if (!isDict5(result.payload)) {
      return {
        ok: false,
        phase: "get",
        reason: "malformed_response",
        detail: "GetConversation payload is not an object"
      };
    }
    payload = result.payload;
  }
  const parts = conversationTitleParts(payload);
  const store = readSidebarTitles(stateDir);
  const decision = decideSidebarTitle(
    parts.title,
    parts.summary,
    store.entries[id] ?? null,
    desiredPrefix,
    nowSec2
  );
  if (decision.skip) {
    if (store.entries[id] && store.entries[id].prefix !== "") {
      persistEntry(stateDir, id, {
        ...store.entries[id],
        prefix: "",
        updated_at: nowSec2
      });
    }
    return { ok: true, changed: false, skipped: true };
  }
  if (decision.changed) {
    if (options.updateConversation) {
      let updated;
      try {
        updated = await options.updateConversation(id, decision.target);
      } catch (error) {
        return {
          ok: false,
          phase: "update",
          reason: classifyTransportError(error),
          detail: errorMessage(error)
        };
      }
      if (updated !== true) {
        return {
          ok: false,
          phase: "update",
          reason: "update_rejected",
          detail: "updateConversation returned false"
        };
      }
    } else {
      const result = await postConversation(
        "UpdateConversation",
        {
          conversationId: id,
          annotations: {
            ...conversationAnnotations(payload),
            title: decision.target
          }
        },
        options
      );
      if (!result.ok) return failureFromRpc("update", result);
    }
  }
  persistEntry(stateDir, id, decision.entry);
  return { ok: true, changed: decision.changed, skipped: false };
}
var runtimeStates = /* @__PURE__ */ new Map();
function runtimeKey(stateDir, conversationId) {
  return `${stateDir}\0${conversationId}`;
}
function getRuntime(stateDir, conversationId) {
  const key = runtimeKey(stateDir, conversationId);
  let state = runtimeStates.get(key);
  if (!state) {
    state = {
      key,
      stateDir,
      conversationId,
      inFlight: false,
      pendingResync: false,
      latestOptions: {},
      retryOptions: {},
      waiters: [],
      retryTimer: null,
      retryAttempt: 0,
      dirty: false,
      lastReason: null
    };
    runtimeStates.set(key, state);
  }
  return state;
}
function retryOptionsFrom(options) {
  const { conversation: _ignored, ...rest } = options;
  return { ...rest };
}
function retryDelays(options) {
  const raw = options.retryDelaysMs;
  if (Array.isArray(raw)) {
    return raw.filter((value) => Number.isFinite(value) && value >= 0);
  }
  return SIDEBAR_TITLE_RETRY_DELAYS_MS;
}
function cancelRetry(state) {
  if (state.retryTimer !== null) {
    clearTimeout(state.retryTimer);
    state.retryTimer = null;
  }
}
function scheduleRetry(state, failure) {
  if (!failure.ok) state.lastReason = failure.reason;
  const delays = retryDelays(state.retryOptions);
  const exhausted = state.retryAttempt >= delays.length;
  const delayMs2 = exhausted ? void 0 : delays[state.retryAttempt];
  logSidebarTitleDiagnostic({
    event: "sync_failed",
    conversation_id: state.conversationId,
    phase: !failure.ok ? failure.phase : void 0,
    reason: !failure.ok ? failure.reason : void 0,
    status: !failure.ok ? failure.status : void 0,
    detail: !failure.ok ? failure.detail : void 0,
    attempt: state.retryAttempt + 1,
    will_retry: !exhausted,
    retry_in_ms: delayMs2,
    pending_resync: state.pendingResync
  });
  if (state.retryTimer !== null) return;
  if (exhausted || delayMs2 === void 0) {
    logSidebarTitleDiagnostic({
      event: "retry_exhausted",
      conversation_id: state.conversationId,
      phase: !failure.ok ? failure.phase : void 0,
      reason: !failure.ok ? failure.reason : void 0,
      attempt: state.retryAttempt,
      will_retry: false,
      detail: "awaiting idle reconciliation sweep"
    });
    return;
  }
  state.retryAttempt += 1;
  const timer = setTimeout(() => {
    if (state.retryTimer !== timer) return;
    state.retryTimer = null;
    if (state.inFlight) {
      state.pendingResync = true;
      return;
    }
    void enqueueSync(state, state.retryOptions).catch(() => void 0);
  }, delayMs2);
  timer.unref?.();
  state.retryTimer = timer;
}
async function drainRuntime(state) {
  while (state.pendingResync) {
    state.pendingResync = false;
    const options = state.latestOptions;
    const result = await runSync(state.stateDir, state.conversationId, options);
    if (result.ok) {
      state.dirty = false;
      state.lastReason = null;
      state.retryAttempt = 0;
      cancelRetry(state);
    } else {
      state.dirty = true;
      state.retryOptions = retryOptionsFrom(options);
      scheduleRetry(state, result);
    }
  }
}
function kickRuntime(state) {
  if (state.inFlight) return;
  state.inFlight = true;
  void drainRuntime(state).catch((error) => {
    logSidebarTitleDiagnostic({
      event: "sync_failed",
      conversation_id: state.conversationId,
      phase: "sync",
      reason: "unexpected_exception",
      detail: errorMessage(error)
    });
    state.dirty = true;
  }).finally(() => {
    state.inFlight = false;
    if (state.pendingResync) {
      kickRuntime(state);
      return;
    }
    const waiters = state.waiters;
    state.waiters = [];
    for (const resolve8 of waiters) {
      try {
        resolve8();
      } catch {
      }
    }
    if (!state.dirty && state.retryTimer === null) {
      runtimeStates.delete(state.key);
    }
  });
}
function enqueueSync(state, options) {
  state.latestOptions = options;
  cancelRetry(state);
  state.pendingResync = true;
  const settled = new Promise((resolve8) => {
    state.waiters.push(resolve8);
  });
  kickRuntime(state);
  return settled;
}
function syncSidebarTitle(stateDir, conversationId, options = {}) {
  const id = asString4(conversationId).trim();
  if (!id) return Promise.resolve();
  const state = getRuntime(stateDir, id);
  return enqueueSync(state, options);
}
function scheduleSidebarTitleSync(stateDir, conversationId, options = {}) {
  const id = asString4(conversationId).trim();
  if (!id) return;
  void syncSidebarTitle(stateDir, id, options).catch(() => void 0);
}
function syncSidebarTitleForConversation(stateDir, conversationId, options = {}) {
  const id = asString4(conversationId).trim();
  if (!id) return Promise.resolve();
  return syncSidebarTitle(stateDir, id, options);
}
onPendingCompletionsChanged((stateDir, conversationIds) => {
  for (const id of conversationIds) {
    void syncSidebarTitleForConversation(stateDir, id);
  }
});
async function syncAllSidebarTitles(stateDir, options = {}) {
  const ids = new Set(Object.keys(readSidebarTitles(stateDir).entries));
  const jobsDir = path10.join(stateDir, "jobs");
  try {
    for (const name of fs11.readdirSync(jobsDir)) {
      try {
        const raw = JSON.parse(fs11.readFileSync(path10.join(jobsDir, name, "meta.json"), "utf8"));
        const id = isDict5(raw) ? asString4(raw.origin_conversation_id).trim() : "";
        if (id) ids.add(id);
      } catch {
      }
    }
  } catch {
  }
  await Promise.all(
    [...ids].map((id) => syncSidebarTitle(stateDir, id, options).catch(() => void 0))
  );
}
function nowSeconds(options) {
  return typeof options.now === "number" && Number.isFinite(options.now) ? options.now : Date.now() / 1e3;
}
function activeJobConversationIds(stateDir) {
  const ids = /* @__PURE__ */ new Set();
  const jobsDir = path10.join(stateDir, "jobs");
  let names;
  try {
    names = fs11.readdirSync(jobsDir);
  } catch {
    return ids;
  }
  for (const name of names) {
    try {
      const raw = JSON.parse(fs11.readFileSync(path10.join(jobsDir, name, "meta.json"), "utf8"));
      if (!isDict5(raw) || !isActiveJob(raw)) continue;
      const id = asString4(raw.origin_conversation_id).trim();
      if (id) ids.add(id);
    } catch {
    }
  }
  return ids;
}
async function reconcileSidebarTitles(stateDir, options = {}) {
  const store = readSidebarTitles(stateDir);
  const candidateIds = /* @__PURE__ */ new Set();
  const nowSec2 = nowSeconds(options);
  for (const state of runtimeStates.values()) {
    if (state.stateDir !== stateDir) continue;
    if (state.dirty || state.pendingResync || state.retryTimer !== null) {
      candidateIds.add(state.conversationId);
    }
  }
  const trackedIds = /* @__PURE__ */ new Set([
    ...Object.keys(store.entries),
    ...activeJobConversationIds(stateDir)
  ]);
  for (const id of trackedIds) {
    const trackedPrefix = store.entries[id]?.prefix ?? "";
    let desired;
    try {
      desired = desiredPrefixFor(stateDir, id, options, nowSec2);
    } catch {
      continue;
    }
    if (desired !== trackedPrefix) candidateIds.add(id);
  }
  let synced = 0;
  await Promise.all(
    [...candidateIds].map(async (id) => {
      const runtime = runtimeStates.get(runtimeKey(stateDir, id));
      const syncOptions = runtime && (runtime.dirty || runtime.retryTimer !== null) ? { ...options, ...runtime.retryOptions } : options;
      await syncSidebarTitle(stateDir, id, syncOptions).catch(() => void 0);
      synced += 1;
    })
  );
  let failures = 0;
  for (const state of runtimeStates.values()) {
    if (state.stateDir === stateDir && state.dirty) failures += 1;
  }
  return {
    candidates: candidateIds.size,
    synced,
    failures,
    checked: trackedIds.size
  };
}
var activeReconcilerTimer = null;
function startSidebarTitleReconciler(stateDir, options = {}) {
  stopSidebarTitleReconciler();
  let stopped = false;
  const intervalMs = typeof options.reconcileIntervalMs === "number" ? Math.max(0, Math.trunc(options.reconcileIntervalMs)) : SIDEBAR_TITLE_RECONCILE_INTERVAL_MS;
  const runSweep = async () => {
    try {
      return await reconcileSidebarTitles(stateDir, options);
    } catch (error) {
      logSidebarTitleDiagnostic({
        event: "reconcile_failed",
        reason: "unexpected_exception",
        detail: errorMessage(error)
      });
      return { candidates: 0, synced: 0, failures: 0, checked: 0 };
    }
  };
  let inFlightSweep = null;
  const sweep = () => {
    if (stopped) {
      return Promise.resolve({ candidates: 0, synced: 0, failures: 0, checked: 0 });
    }
    if (inFlightSweep !== null) return inFlightSweep;
    const current = runSweep().finally(() => {
      if (inFlightSweep === current) inFlightSweep = null;
    });
    inFlightSweep = current;
    return current;
  };
  void sweep();
  let timer = null;
  if (intervalMs > 0) {
    timer = setInterval(() => {
      void sweep();
    }, intervalMs);
    timer.unref?.();
    activeReconcilerTimer = timer;
  }
  return {
    stop: () => {
      if (stopped) return;
      stopped = true;
      if (timer !== null) {
        clearInterval(timer);
        if (activeReconcilerTimer === timer) activeReconcilerTimer = null;
      }
    },
    sweep
  };
}
function stopSidebarTitleReconciler() {
  if (activeReconcilerTimer !== null) {
    clearInterval(activeReconcilerTimer);
    activeReconcilerTimer = null;
  }
}

// src/brain_state.ts
import { spawnSync as spawnSync4 } from "node:child_process";
import * as fs12 from "node:fs";
import * as path11 from "node:path";
var BRAIN_STATE_FILE = "brain_state.json";
var BRAIN_HOOK_FRESH_SEC = 10 * 60;
var BRAIN_TRANSCRIPT_FRESH_SEC = 180;
var BRAIN_RPC_TIMEOUT_MS = 400;
var BRAIN_RPC_CACHE_MS = 1500;
var rpcCache = null;
function isDict6(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function asString5(value) {
  return typeof value === "string" ? value.trim() : "";
}
function asTimestamp(value, fallback = 0) {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return parsed > 1e11 ? parsed / 1e3 : parsed;
}
function nowSec(options) {
  const value = options.now;
  return typeof value === "number" && Number.isFinite(value) ? value : Date.now() / 1e3;
}
function brainStatePath(stateDir) {
  return path11.join(stateDir, BRAIN_STATE_FILE);
}
function readJsonObject2(target) {
  try {
    const parsed = JSON.parse(fs12.readFileSync(target, "utf8"));
    return isDict6(parsed) ? parsed : {};
  } catch {
    return {};
  }
}
function normalizeHookState(raw, conversationId) {
  if (!isDict6(raw)) {
    return null;
  }
  const id = asString5(raw.conversation_id ?? raw.conversationId);
  if (!id || conversationId && id !== conversationId) {
    return null;
  }
  const statusText2 = asString5(raw.status).toLowerCase();
  if (statusText2 !== "running" && statusText2 !== "idle") {
    return null;
  }
  return {
    conversation_id: id,
    status: statusText2,
    updated_at: asTimestamp(raw.updated_at ?? raw.updatedAt ?? raw.at)
  };
}
function readBrainHookState(stateDir, conversationId) {
  const id = asString5(conversationId) || null;
  const document = readJsonObject2(brainStatePath(stateDir));
  const direct = normalizeHookState(document, id);
  if (direct) {
    return direct;
  }
  if (isDict6(document.conversations)) {
    if (id && isDict6(document.conversations[id])) {
      return normalizeHookState(document.conversations[id], id);
    }
    let latest = null;
    for (const value of Object.values(document.conversations)) {
      const candidate = normalizeHookState(value, null);
      if (candidate && (latest === null || candidate.updated_at > latest.updated_at)) {
        latest = candidate;
      }
    }
    if (latest) {
      return latest;
    }
  }
  if (id && isDict6(document[id])) {
    const candidate = normalizeHookState(
      { conversation_id: id, ...document[id] },
      id
    );
    if (candidate) {
      return candidate;
    }
  }
  return null;
}
function defaultTranscriptPath(conversationId, antigravityDir) {
  return path11.join(
    antigravityDir,
    "brain",
    conversationId,
    ".system_generated",
    "logs",
    "transcript.jsonl"
  );
}
function readTranscriptTail(transcriptPath, now, maxBytes = 256 * 1024) {
  const fallbackNow = typeof now === "number" && Number.isFinite(now) ? now : Date.now() / 1e3;
  let stat;
  try {
    stat = fs12.statSync(transcriptPath);
  } catch {
    return { last: null, mtime: 0, age_sec: Number.POSITIVE_INFINITY, pending: false, reason: null };
  }
  const mtime = stat.mtimeMs / 1e3;
  let content = "";
  try {
    const start = Math.max(0, stat.size - Math.max(1024, maxBytes));
    const fd = fs12.openSync(transcriptPath, "r");
    try {
      const buffer = Buffer.alloc(stat.size - start);
      fs12.readSync(fd, buffer, 0, buffer.length, start);
      content = buffer.toString("utf8");
    } finally {
      fs12.closeSync(fd);
    }
  } catch {
    return { last: null, mtime, age_sec: fallbackNow - mtime, pending: false, reason: null };
  }
  const lines = content.split(/\r?\n/);
  let last = null;
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const line = lines[index].trim();
    if (!line) continue;
    try {
      const parsed = JSON.parse(line);
      if (isDict6(parsed)) {
        last = parsed;
        break;
      }
    } catch {
    }
  }
  const evaluation = evaluateTranscriptEntry(last);
  return {
    last,
    mtime,
    age_sec: fallbackNow - mtime,
    pending: evaluation.pending,
    reason: evaluation.reason
  };
}
function transciptType(entry) {
  const value = entry.type ?? entry.step_type ?? entry.stepType;
  return asString5(value).toUpperCase();
}
function evaluateTranscriptEntry(entry) {
  if (!entry) {
    return { pending: false, reason: null };
  }
  const type = transciptType(entry);
  if (type === "USER_INPUT") {
    return { pending: true, reason: "USER_INPUT" };
  }
  const status = asString5(entry.status).toUpperCase();
  if (["RUNNING", "IN_PROGRESS", "INPROGRESS", "PENDING", "STARTING"].includes(status)) {
    return { pending: true, reason: `${type || "STEP"}:${status}` };
  }
  if (type === "PLANNER_RESPONSE") {
    const calls = Array.isArray(entry.tool_calls) ? entry.tool_calls : [];
    if (calls.length > 0) {
      return { pending: true, reason: "PENDING_TOOL_CALL" };
    }
  }
  if (type === "TOOL_CALL" || type === "TOOL_USE" || type === "TOOLCALL") {
    if (entry.result === void 0 && entry.result_text === void 0) {
      return { pending: true, reason: "PENDING_TOOL_CALL" };
    }
  }
  return { pending: false, reason: null };
}
function resolveTranscript(options, conversationId) {
  const explicit = asString5(options.transcriptPath ?? options.transcript_path);
  const antigravityDir = asString5(
    options.antigravityDir ?? options.antigravity_dir
  );
  let target = explicit;
  if (!target && conversationId) {
    const root = antigravityDir || path11.join(
      process.env.HOME || process.env.USERPROFILE || "",
      ".gemini",
      "antigravity"
    );
    target = defaultTranscriptPath(conversationId, root);
  }
  if (!target) {
    return { tail: null };
  }
  return {
    tail: readTranscriptTail(target, nowSec(options))
  };
}
function rpcUrl(address) {
  const trimmed = address.trim().replace(/\/+$/, "");
  const base = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  return `${base}/product.v1.ConversationService/GetConversation`;
}
function rpcConfig(env) {
  const address = asString5(env.ANTIGRAVITY_LS_ADDRESS);
  const token = asString5(env.ANTIGRAVITY_CSRF_TOKEN);
  if (!address || !token) {
    return null;
  }
  return { url: rpcUrl(address), token, key: `${address}|${token}` };
}
function runStateFromPayload(payload) {
  if (!isDict6(payload)) {
    return null;
  }
  const runState = asString5(payload.state?.runState ?? payload.runState ?? payload.state);
  if (runState === "RUN_STATE_RUNNING") {
    return true;
  }
  if (runState === "RUN_STATE_IDLE") {
    return false;
  }
  return null;
}
function cacheRpc(key, value, nowMs) {
  rpcCache = { key, at: nowMs, value };
}
function cachedRpc(key, nowMs) {
  if (!rpcCache || rpcCache.key !== key) {
    return void 0;
  }
  if (nowMs - rpcCache.at > BRAIN_RPC_CACHE_MS) {
    return void 0;
  }
  return rpcCache.value;
}
var SYNC_RPC_SCRIPT = `
const http = require("node:http");
const https = require("node:https");
const fs = require("node:fs");
let input = "";
try { input = fs.readFileSync(0, "utf8"); } catch { process.exit(0); }
let request;
try { request = JSON.parse(input); } catch { process.exit(0); }
const body = JSON.stringify({ conversationId: request.conversationId });
const target = new URL(request.url);
const transport = target.protocol === "https:" ? https : http;
const req = transport.request(target, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "Connect-Protocol-Version": "1",
    "x-antigravity-csrf-token": request.token,
    "Content-Length": Buffer.byteLength(body),
  },
  timeout: request.timeoutMs || 400,
}, (res) => {
  let raw = "";
  res.setEncoding("utf8");
  res.on("data", (chunk) => { raw += chunk; });
  res.on("end", () => {
    if (res.statusCode < 200 || res.statusCode >= 300) process.exit(0);
    try {
      const parsed = JSON.parse(raw);
      const state = parsed && parsed.state;
      const runState = (state && state.runState) || (parsed && parsed.runState);
      process.stdout.write(JSON.stringify({ runState: runState || null }));
    } catch {}
  });
});
req.on("timeout", () => { try { req.destroy(); } catch {} });
req.on("error", () => {});
req.end(body);
`;
function syncRpcProbe(conversationId, config) {
  const nowMs = Date.now();
  const cached = cachedRpc(`${config.key}|${conversationId}`, nowMs);
  if (cached !== void 0) {
    return cached;
  }
  let value = null;
  try {
    const result = spawnSync4(process.execPath, ["-e", SYNC_RPC_SCRIPT], {
      input: JSON.stringify({
        url: config.url,
        token: config.token,
        conversationId,
        timeoutMs: BRAIN_RPC_TIMEOUT_MS
      }),
      encoding: "utf8",
      timeout: BRAIN_RPC_TIMEOUT_MS + 200,
      maxBuffer: 64 * 1024,
      windowsHide: true
    });
    if (result.status === 0 && result.stdout) {
      value = runStateFromPayload(JSON.parse(result.stdout));
    }
  } catch {
    value = null;
  }
  cacheRpc(`${config.key}|${conversationId}`, value, Date.now());
  return value;
}
function hookVerdict(stateDir, conversationId, transcript, now) {
  if (!stateDir) {
    return null;
  }
  const hook = readBrainHookState(stateDir, conversationId);
  if (!hook || hook.conversation_id !== conversationId) {
    return null;
  }
  const age = now - hook.updated_at;
  if (!Number.isFinite(hook.updated_at) || age < -5) {
    return null;
  }
  const transcriptAge = transcript?.age_sec ?? Number.POSITIVE_INFINITY;
  if (hook.status === "running") {
    if (age > BRAIN_HOOK_FRESH_SEC && transcriptAge > BRAIN_HOOK_FRESH_SEC) {
      return null;
    }
    if (transcript && transcript.mtime > hook.updated_at + 1 && !transcript.pending) {
      return null;
    }
    return { status: "running", reason: "hook:PreInvocation" };
  }
  if (transcript && transcript.mtime > hook.updated_at + 1) {
    return null;
  }
  return { status: "idle", reason: "hook:Stop" };
}
function finish(brainActive, source, reason) {
  return { brain_active: brainActive, source, reason };
}
function detectFromSyncSources(options, rpcResult, now) {
  const env = options.env ?? process.env;
  const conversationId = asString5(
    options.conversationId ?? options.conversation_id
  );
  const stateDir = asString5(options.stateDir) || resolveStateDir(env);
  if (rpcResult !== null) {
    return rpcResult ? finish(true, "ls_rpc", "RUN_STATE_RUNNING") : finish(false, "ls_rpc", "RUN_STATE_IDLE");
  }
  if (!conversationId) {
    return finish(false, "none", "no_conversation");
  }
  const transcript = resolveTranscript(options, conversationId).tail;
  const hook = hookVerdict(stateDir, conversationId, transcript, now);
  if (hook?.status === "running") {
    return finish(true, "hook", hook.reason);
  }
  if (hook?.status === "idle") {
    return finish(false, "hook", hook.reason);
  }
  if (transcript && transcript.pending && transcript.age_sec <= BRAIN_TRANSCRIPT_FRESH_SEC) {
    return finish(
      true,
      "transcript",
      transcript.reason ?? "transcript_pending"
    );
  }
  if (transcript) {
    return finish(
      false,
      "transcript",
      transcript.age_sec > BRAIN_TRANSCRIPT_FRESH_SEC ? "transcript_stale" : "transcript_idle"
    );
  }
  return finish(false, "none", "no_signal");
}
function detectBrainActivitySync(options = {}) {
  const now = nowSec(options);
  const conversationId = asString5(
    options.conversationId ?? options.conversation_id
  );
  const env = options.env ?? process.env;
  let rpcResult = null;
  if (options.rpcResult !== void 0) {
    rpcResult = options.rpcResult;
  } else if (conversationId) {
    const config = rpcConfig(env);
    if (config) {
      try {
        rpcResult = syncRpcProbe(conversationId, config);
      } catch {
        rpcResult = null;
      }
    }
  }
  return detectFromSyncSources(options, rpcResult, now);
}

// src/conversation_id.ts
var CONVERSATION_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
var SAFE_CONVERSATION_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
function isSafeConversationId(value) {
  if (typeof value !== "string") return false;
  const id = value.trim();
  if (!id || id.length > 128) return false;
  if (id === "." || id === ".." || id.includes("..")) return false;
  if (id.includes("/") || id.includes("\\") || id.includes("\0")) return false;
  return CONVERSATION_UUID_RE.test(id) || SAFE_CONVERSATION_ID_RE.test(id);
}
function normalizeConversationId(value) {
  if (!isSafeConversationId(value)) return null;
  const id = value.trim();
  if (id === "auto" || id === "__auto__") return null;
  return id;
}

// src/panel_session.ts
import * as fs13 from "node:fs";
import * as path12 from "node:path";
var EMPTY_STATE = { latest: null, by_project: {} };
var PANEL_OPEN_INTENT_TTL_SEC = 15;
function panelActiveSessionPath(stateDir) {
  return path12.join(stateDir, "panel_active_session.json");
}
function panelOpenIntentPath(stateDir) {
  return path12.join(stateDir, "panel_open_intent.json");
}
function isDict7(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function normalizeRoot(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed === "__all__") return null;
  return path12.resolve(trimmed).replace(/\\/g, "/").replace(/\/+$/, "");
}
function readEntry(value) {
  if (!isDict7(value)) return null;
  const conversationId = typeof value.conversation_id === "string" ? value.conversation_id.trim() : "";
  if (!conversationId) return null;
  const updatedAt = Number(value.updated_at);
  const source = value.source === "hook" || value.source === "mcp" || value.source === "host" ? value.source : "hook";
  const cause = value.cause === "user_prompt" ? "user_prompt" : void 0;
  return {
    conversation_id: conversationId,
    project_root: normalizeRoot(value.project_root),
    updated_at: Number.isFinite(updatedAt) ? updatedAt : 0,
    source,
    ...cause ? { cause } : {}
  };
}
function isUserPromptPanelSession(entry) {
  return entry?.cause === "user_prompt";
}
function readPanelActiveSessions(stateDir) {
  let raw;
  try {
    raw = JSON.parse(fs13.readFileSync(panelActiveSessionPath(stateDir), "utf8"));
  } catch {
    return { ...EMPTY_STATE, by_project: {} };
  }
  if (!isDict7(raw)) return { ...EMPTY_STATE, by_project: {} };
  const latest = readEntry(raw.latest) ?? readEntry(raw);
  const byProject = {};
  if (isDict7(raw.by_project)) {
    for (const [root, value] of Object.entries(raw.by_project)) {
      const entry = readEntry(value);
      const key = normalizeRoot(root);
      if (entry && key) byProject[key] = entry;
    }
  }
  return { latest, by_project: byProject };
}
function selectPanelActiveSession(state, projectRoot) {
  const target = normalizeRoot(projectRoot);
  if (target) {
    const scoped = state.by_project[target];
    if (isUserPromptPanelSession(scoped)) return scoped;
    for (const [root, entry] of Object.entries(state.by_project)) {
      if (!isUserPromptPanelSession(entry)) continue;
      if (root.startsWith(`${target}/`) || target.startsWith(`${root}/`)) return entry;
    }
  }
  const latest = state.latest;
  if (!isUserPromptPanelSession(latest)) return null;
  if (!target) return latest;
  if (!latest.project_root) return null;
  const latestRoot = latest.project_root;
  return latestRoot === target || latestRoot.startsWith(`${target}/`) || target.startsWith(`${latestRoot}/`) ? latest : null;
}
var PANEL_OPEN_INTENT_MAX_ENTRIES = 8;
function readOpenIntent(value) {
  if (!isDict7(value)) return null;
  const conversationId = typeof value.conversation_id === "string" ? value.conversation_id.trim() : "";
  if (!conversationId) return null;
  const updatedAt = Number(value.updated_at);
  const batchId = typeof value.batch_id === "string" && value.batch_id.trim() ? value.batch_id.trim() : null;
  return {
    conversation_id: conversationId,
    project_root: normalizeRoot(value.project_root),
    batch_id: batchId,
    updated_at: Number.isFinite(updatedAt) ? updatedAt : 0
  };
}
function readOpenIntentEntries(stateDir) {
  let raw;
  try {
    raw = JSON.parse(fs13.readFileSync(panelOpenIntentPath(stateDir), "utf8"));
  } catch {
    return [];
  }
  if (Array.isArray(raw)) {
    return raw.map(readOpenIntent).filter((entry) => entry !== null);
  }
  if (isDict7(raw) && Array.isArray(raw.intents)) {
    return raw.intents.map(readOpenIntent).filter((entry) => entry !== null);
  }
  const legacy = readOpenIntent(raw);
  return legacy ? [legacy] : [];
}
function writeOpenIntentEntries(stateDir, entries) {
  const target = panelOpenIntentPath(stateDir);
  fs13.mkdirSync(path12.dirname(target), { recursive: true });
  const tmp = `${target}.${process.pid}.tmp`;
  fs13.writeFileSync(
    tmp,
    `${JSON.stringify({
      version: 2,
      intents: entries.map((entry) => ({
        conversation_id: entry.conversation_id,
        project_root: entry.project_root,
        batch_id: entry.batch_id,
        updated_at: entry.updated_at
      }))
    })}
`,
    { mode: 384 }
  );
  fs13.renameSync(tmp, target);
}
function pruneOpenIntentEntries(entries, now, ttlSec) {
  const ttl = Math.max(0, ttlSec);
  const fresh = entries.filter(
    (entry) => entry.updated_at > 0 && now - entry.updated_at <= ttl
  );
  fresh.sort((left, right) => right.updated_at - left.updated_at);
  return fresh.slice(0, PANEL_OPEN_INTENT_MAX_ENTRIES);
}
function projectMatches(intentRoot, targetRoot) {
  if (!targetRoot || !intentRoot) return true;
  return intentRoot === targetRoot || intentRoot.startsWith(`${targetRoot}/`) || targetRoot.startsWith(`${intentRoot}/`);
}
function freshPanelOpenIntent(stateDir, options = {}) {
  const now = typeof options.now === "number" && Number.isFinite(options.now) ? options.now : Math.floor(Date.now() / 1e3);
  const ttl = Math.max(
    0,
    typeof options.ttlSec === "number" && Number.isFinite(options.ttlSec) ? options.ttlSec : PANEL_OPEN_INTENT_TTL_SEC
  );
  const targetRoot = normalizeRoot(options.projectRoot ?? null);
  const targetBatch = typeof options.batchId === "string" && options.batchId.trim() ? options.batchId.trim() : null;
  const consume = options.consume ?? Boolean(targetRoot || targetBatch);
  const select = (entries) => {
    const eligible = entries.filter(
      (entry) => entry.updated_at > 0 && now - entry.updated_at <= ttl && projectMatches(entry.project_root, targetRoot)
    );
    if (eligible.length === 0) return null;
    const score = (entry) => {
      if (targetBatch && entry.batch_id === targetBatch) return 2;
      if (targetBatch && entry.batch_id !== null) return -1;
      if (targetRoot && entry.project_root) return 1;
      return 0;
    };
    return eligible.reduce((best, entry) => {
      const entryScore = score(entry);
      if (entryScore < 0) return best;
      if (!best) return entry;
      const bestScore = score(best);
      if (entryScore !== bestScore) return entryScore > bestScore ? entry : best;
      return entry.updated_at > best.updated_at ? entry : best;
    }, null);
  };
  try {
    if (!consume) return select(readOpenIntentEntries(stateDir));
    const target = panelOpenIntentPath(stateDir);
    let claimed = null;
    withFileLock(target, () => {
      const entries = readOpenIntentEntries(stateDir);
      claimed = select(entries);
      const remaining = pruneOpenIntentEntries(
        entries.filter(
          (entry) => !(claimed !== null && entry.conversation_id === claimed.conversation_id && entry.updated_at === claimed.updated_at && entry.project_root === claimed.project_root)
        ),
        now,
        ttl
      );
      writeOpenIntentEntries(stateDir, remaining);
    });
    return claimed;
  } catch {
    return null;
  }
}
var UNBOUND_CONVERSATION_SENTINEL = "__unbound__";
function userPromptPanelSessions(state) {
  const byConversation = /* @__PURE__ */ new Map();
  const candidates = [
    ...state.latest ? [state.latest] : [],
    ...Object.values(state.by_project ?? {})
  ];
  for (const entry of candidates) {
    if (!isUserPromptPanelSession(entry)) continue;
    const existing = byConversation.get(entry.conversation_id);
    if (!existing || entry.updated_at > existing.updated_at) {
      byConversation.set(entry.conversation_id, entry);
    }
  }
  return [...byConversation.values()].sort(
    (left, right) => right.updated_at - left.updated_at
  );
}
function panelActivity(stateDir) {
  const entries = userPromptPanelSessions(readPanelActiveSessions(stateDir));
  return entries[0] ?? null;
}
function panelActivitySince(stateDir, since) {
  if (typeof since !== "number" || !Number.isFinite(since)) return null;
  const candidate = panelActivity(stateDir);
  if (!candidate || candidate.updated_at <= since) return null;
  return candidate;
}
var WAKE_INFLIGHT_TTL_SEC = 30;
var WAKE_INFLIGHT_MAX_ENTRIES = 16;
var WAKE_INFLIGHT_MAX_TOTAL = 64;
function wakeInflightPath(stateDir) {
  return path12.join(stateDir, "wake_inflight.json");
}
function readWakeInflightEntries(stateDir) {
  let raw;
  try {
    raw = JSON.parse(fs13.readFileSync(wakeInflightPath(stateDir), "utf8"));
  } catch {
    return [];
  }
  if (!isDict7(raw)) return [];
  const list = Array.isArray(raw.entries) ? raw.entries : [];
  const entries = [];
  for (const value of list) {
    if (!isDict7(value)) continue;
    const conversationId = typeof value.conversation_id === "string" ? value.conversation_id.trim() : "";
    if (!conversationId) continue;
    const legacy = Number(value.recorded_at);
    const tsRaw = Number(value.ts);
    const ts = Number.isFinite(tsRaw) ? tsRaw : Number.isFinite(legacy) ? legacy : 0;
    const expiresRaw = Number(value.expires_at);
    const expiresAt = Number.isFinite(expiresRaw) ? expiresRaw : ts + WAKE_INFLIGHT_TTL_SEC;
    entries.push({
      conversation_id: conversationId,
      token: typeof value.token === "string" ? value.token : "",
      ts: Number.isFinite(ts) ? ts : 0,
      expires_at: Number.isFinite(expiresAt) ? expiresAt : 0
    });
  }
  return entries;
}
function writeWakeInflightEntries(stateDir, entries) {
  const target = wakeInflightPath(stateDir);
  fs13.mkdirSync(path12.dirname(target), { recursive: true });
  const tmp = `${target}.${process.pid}.tmp`;
  fs13.writeFileSync(
    tmp,
    `${JSON.stringify({
      version: 2,
      entries: entries.map((entry) => ({
        conversation_id: entry.conversation_id,
        token: entry.token,
        ts: entry.ts,
        expires_at: entry.expires_at
      }))
    })}
`,
    { mode: 384 }
  );
  fs13.renameSync(tmp, target);
}
function pruneWakeInflightEntries(entries, now) {
  return entries.filter(
    (entry) => entry.ts > 0 && entry.expires_at > now
  );
}
function capWakeInflightEntries(entries) {
  const perConversation = /* @__PURE__ */ new Map();
  const keep = /* @__PURE__ */ new Set();
  for (let index = entries.length - 1; index >= 0; index -= 1) {
    const entry = entries[index];
    if (!entry) continue;
    const count = perConversation.get(entry.conversation_id) ?? 0;
    if (count >= WAKE_INFLIGHT_MAX_ENTRIES) continue;
    perConversation.set(entry.conversation_id, count + 1);
    keep.add(entry);
  }
  const capped = entries.filter((entry) => keep.has(entry));
  return capped.length <= WAKE_INFLIGHT_MAX_TOTAL ? capped : capped.slice(capped.length - WAKE_INFLIGHT_MAX_TOTAL);
}
function beginWakeInflight(stateDir, conversationId, nowSec2) {
  const id = typeof conversationId === "string" ? conversationId.trim() : "";
  if (!id) return null;
  const now = typeof nowSec2 === "number" && Number.isFinite(nowSec2) && nowSec2 > 0 ? nowSec2 : Date.now() / 1e3;
  const token = `${process.pid}-${Math.random().toString(36).slice(2, 10)}-${Math.floor(now * 1e3)}`;
  try {
    withFileLock(wakeInflightPath(stateDir), () => {
      const entries = capWakeInflightEntries(
        pruneWakeInflightEntries(readWakeInflightEntries(stateDir), now)
      );
      entries.push({
        conversation_id: id,
        token,
        ts: now,
        expires_at: now + WAKE_INFLIGHT_TTL_SEC
      });
      writeWakeInflightEntries(stateDir, capWakeInflightEntries(entries));
    });
    return token;
  } catch {
    return null;
  }
}
function cancelWakeInflight(stateDir, conversationId, token) {
  const id = typeof conversationId === "string" ? conversationId.trim() : "";
  const exact = typeof token === "string" ? token.trim() : "";
  if (!id || !exact) return false;
  try {
    let removed = false;
    withFileLock(wakeInflightPath(stateDir), () => {
      const entries = readWakeInflightEntries(stateDir);
      const remaining = entries.filter((entry) => {
        if (entry.conversation_id !== id || entry.token !== exact) return true;
        removed = true;
        return false;
      });
      if (removed) writeWakeInflightEntries(stateDir, remaining);
    });
    return removed;
  } catch {
    return false;
  }
}

// src/cockpit_bridge.ts
var HEAVY_CONTEXT_TOKENS = 1e5;
var MAX_ACTION_BODY_BYTES = 64 * 1024;
var WIDGET_RELATIVE_PATH = ["dist", "ui", "cockpit-widget.js"];
var MIN_TOKEN_LENGTH = 32;
function isDict8(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function asNumber2(value, fallback = 0) {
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
function asInt2(value, fallback = 0) {
  const number = asNumber2(value, fallback);
  return Number.isFinite(number) ? Math.trunc(number) : fallback;
}
function asString6(value, fallback = "") {
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return fallback;
}
function statusText(value) {
  return asString6(value).trim().toLowerCase().replace(/-/g, "_");
}
function percent(part, total) {
  if (!(total > 0)) {
    return 0;
  }
  return roundHalfEven(part / total * 100, 1);
}
function compactUsage(payload) {
  const gemini = isDict8(payload.usage?.gemini) ? payload.usage.gemini : {};
  const executors = isDict8(payload.usage?.executors) ? payload.usage.executors : {};
  return {
    total_tokens: asInt2(gemini.total_tokens),
    input_tokens: asInt2(gemini.total_prompt_tokens),
    output_tokens: asInt2(gemini.output_tokens),
    cache_hit_rate: asNumber2(gemini.cache_hit_rate),
    cold_start_count: asInt2(gemini.cold_start_count),
    local_tokens: asInt2(executors.offloaded_total_tokens),
    local_cost_usd: asNumber2(executors.cost_usd),
    total_jobs: asInt2(executors.total_jobs)
  };
}
function jobWarning(job, suppressed = false) {
  if (suppressed) {
    return null;
  }
  const loopHealth = statusText(job.loop_health);
  if (loopHealth === "tripped" || job.timeout_reason === "loop_guard") {
    return {
      severity: "critical",
      message: asString6(job.loop_warning_reason) || "\u5FAA\u73AF\u4FDD\u62A4\u5DF2\u89E6\u53D1\uFF0C\u4EFB\u52A1\u5DF2\u505C\u6B62\u3002"
    };
  }
  const idleState2 = statusText(job.idle_state);
  const status = statusText(job.status);
  const verification = isDict8(job.verification) ? job.verification : {};
  const gateStatus = statusText(verification.gate_status ?? job.gate_status);
  const reviewStatus = reviewStatusFor(job);
  if (loopHealth === "warning") {
    return {
      severity: "warning",
      message: asString6(job.loop_warning_reason) || "\u68C0\u6D4B\u5230\u91CD\u590D\u52A8\u4F5C\u6216\u9519\u8BEF\u589E\u591A\uFF0C\u5EFA\u8BAE\u5173\u6CE8\u3002"
    };
  }
  if (idleState2 === "stalled") {
    return { severity: "warning", message: "\u4EFB\u52A1\u957F\u65F6\u95F4\u65E0\u65B0\u8F93\u51FA\uFF0C\u53EF\u80FD\u5DF2\u5361\u4F4F\u3002" };
  }
  if (idleState2 === "warn") {
    return { severity: "warning", message: "\u4EFB\u52A1\u8F93\u51FA\u53D8\u6162\uFF0C\u5EFA\u8BAE\u7559\u610F\u3002" };
  }
  if (["failed", "timed_out", "timeout", "interrupted"].includes(status)) {
    return { severity: "warning", message: "\u4EFB\u52A1\u672A\u6B63\u5E38\u5B8C\u6210\uFF0C\u9700\u8981\u68C0\u67E5\u65E5\u5FD7\u3002" };
  }
  if (reviewStatus === "changes_requested" || reviewStatus === "rejected") {
    return { severity: "warning", message: "\u8BC4\u5BA1\u8981\u6C42\u4FEE\u6539\uFF0C\u9700\u8981\u5904\u7406\u53CD\u9988\u3002" };
  }
  if (gateStatus === "failed" || gateStatus === "warning") {
    return { severity: "warning", message: "\u9A8C\u6536\u9879\u5B58\u5728\u672A\u901A\u8FC7\u6216\u9884\u8B66\u3002" };
  }
  return null;
}
function lifecycleFor(jobsOrState, attention, activeCount) {
  let jobs;
  let attentionMap = null;
  if (attention instanceof Map) {
    attentionMap = attention;
  } else if (attention && typeof attention === "object") {
    attentionMap = new Map(
      Object.entries(attention)
    );
  }
  if (Array.isArray(jobsOrState)) {
    jobs = jobsOrState;
  } else {
    const state = jobsOrState;
    jobs = Array.isArray(state.dashboard?.jobs) ? state.dashboard.jobs : Array.isArray(state.jobs) ? state.jobs : [];
    if (attentionMap === null && Array.isArray(state.topology?.nodes)) {
      const derived = /* @__PURE__ */ new Map();
      for (const node of state.topology.nodes) {
        const id = asString6(node?.id);
        if (id && isDict8(node.attention)) {
          derived.set(id, node.attention);
        }
      }
      attentionMap = derived;
    }
  }
  const running = activeCount ?? jobs.filter((job) => statusText(job.status) === "running").length;
  if (jobs.some(
    (job) => (statusText(job.loop_health) === "tripped" || job.timeout_reason === "loop_guard") && !attentionResolvedForJob(job, attentionMap)
  )) {
    return "tripped";
  }
  if (jobs.some(
    (job) => jobWarning(job, attentionResolvedForJob(job, attentionMap)) !== null
  )) {
    return "warn";
  }
  if (running > 0) {
    return "running";
  }
  if (jobs.some((job) => statusText(job.status) === "completed")) {
    return "done";
  }
  return "idle";
}
function priorityFor(jobs, activeCount, attention) {
  return lifecycleFor(jobs, attention, activeCount);
}
function hotspotFor(jobs, attention) {
  let best = null;
  for (const job of jobs) {
    const warning = jobWarning(job, attentionResolvedForJob(job, attention));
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
    job_id: asString6(best.job.job_id),
    title: asString6(best.job.task_title) || asString6(best.job.job_id),
    severity: best.severity,
    message: best.message
  };
}
function pulseFor(jobs, priority, attention) {
  const activeCount = jobs.filter((job) => statusText(job.status) === "running").length;
  const completedCount = jobs.filter((job) => statusText(job.status) === "completed").length;
  const hotspot2 = hotspotFor(jobs, attention);
  let label;
  if (priority === "tripped") {
    label = hotspot2 ? `\u5DF2\u7194\u65AD \xB7 ${hotspot2.title}` : "\u5F02\u5E38\u7194\u65AD";
  } else if (priority === "warn") {
    label = hotspot2 ? `\u9700\u5173\u6CE8 \xB7 ${hotspot2.title}` : "\u6709\u4EFB\u52A1\u9700\u8981\u5173\u6CE8";
  } else if (priority === "running") {
    label = `${activeCount} \u5E76\u884C\u4E2D`;
  } else if (priority === "done") {
    label = `\u672C\u8F6E ${completedCount} \u9879\u5DF2\u5B8C\u6210`;
  } else {
    label = "GeminIron \u5C31\u7EEA";
  }
  return {
    tone: priority,
    label,
    active_count: activeCount,
    completed_count: completedCount,
    total_count: jobs.length,
    hotspot: hotspot2
  };
}
function changedFileStats(job) {
  return Array.isArray(job.changed_file_stats) ? job.changed_file_stats.map((stat) => {
    const item = isDict8(stat) ? stat : {};
    return {
      path: asString6(item.path),
      additions: asInt2(item.additions),
      deletions: asInt2(item.deletions)
    };
  }).filter((stat) => stat.path) : [];
}
function reviewInfo(job) {
  const verification = isDict8(job.verification) ? job.verification : {};
  if (!isDict8(verification.review)) {
    return null;
  }
  const review = { ...verification.review };
  review.cross_reviewed = review.cross_reviewed === true;
  return review;
}
function nullableTimestamp(value) {
  const number = asNumber2(value, Number.NaN);
  return Number.isFinite(number) ? number : null;
}
var FAILURE_CODES = /* @__PURE__ */ new Set([
  "timed_out",
  "idle_timeout",
  "loop_guard",
  "failed",
  "cancelled"
]);
var FAILURE_DETAIL_MAX = 240;
function conciseFailureDetail(value) {
  const raw = asString6(value);
  if (!raw.trim()) {
    return null;
  }
  for (const line of raw.replace(/\r/g, "").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (/^(at\s|traceback\b|file\s+"|caused by:)/i.test(trimmed)) continue;
    const flattened = trimmed.replace(/\s+/g, " ");
    return flattened.length > FAILURE_DETAIL_MAX ? `${flattened.slice(0, FAILURE_DETAIL_MAX - 1)}\u2026` : flattened;
  }
  return null;
}
function normalizeFailureCode(value) {
  const text2 = statusText(value);
  return FAILURE_CODES.has(text2) ? text2 : null;
}
function derivedFailureCode(job) {
  const status = statusText(job.status);
  const timeoutReason = statusText(job.timeout_reason);
  const loopHealth = statusText(job.loop_health);
  if (status === "loop_guard" || loopHealth === "tripped" || timeoutReason === "loop_guard") {
    return "loop_guard";
  }
  if (status === "idle_timeout" || timeoutReason === "idle_timeout") {
    return "idle_timeout";
  }
  if (status === "timed_out" || status === "timeout") {
    return timeoutReason === "idle" ? "idle_timeout" : "timed_out";
  }
  if (status === "cancelled" || status === "canceled") {
    return "cancelled";
  }
  if (["failed", "interrupted", "error"].includes(status)) {
    return "failed";
  }
  return null;
}
function failureDiagnosticsFor(job) {
  const code = derivedFailureCode(job) ?? normalizeFailureCode(job.failure_code);
  if (code === null) {
    return {
      failure_code: null,
      failure_duration_sec: null,
      failure_touched_files: false,
      failure_detail: null
    };
  }
  const durationRaw = asNumber2(job.failure_duration_sec, Number.NaN);
  const elapsedRaw = asNumber2(job.elapsed_sec, Number.NaN);
  const duration = Number.isFinite(durationRaw) ? Math.max(0, durationRaw) : Number.isFinite(elapsedRaw) ? Math.max(0, elapsedRaw) : null;
  const verification = isDict8(job.verification) ? job.verification : {};
  const diffScope = isDict8(job.diff_scope) ? job.diff_scope : isDict8(verification.diff_scope) ? verification.diff_scope : {};
  const touched = typeof job.failure_touched_files === "boolean" ? job.failure_touched_files : asInt2(job.changed_files_count) > 0 || asInt2(job.files_changed) > 0 || asInt2(diffScope.files_changed) > 0 || Array.isArray(job.changed_files) && job.changed_files.length > 0 || Array.isArray(diffScope.changed_files) && diffScope.changed_files.length > 0;
  const detail = conciseFailureDetail(job.failure_detail) ?? conciseFailureDetail(job.failure_reason) ?? conciseFailureDetail(job.loop_warning_reason) ?? conciseFailureDetail(job.stderr_tail) ?? conciseFailureDetail(job.error) ?? null;
  return {
    failure_code: code,
    failure_duration_sec: duration === null ? null : roundHalfEven(duration, 1),
    failure_touched_files: touched,
    failure_detail: detail
  };
}
function attemptFromJob(job, fallbackIndex) {
  const verification = isDict8(job.verification) ? job.verification : {};
  const attemptIndex = asNumber2(job.attempt_index, Number.NaN);
  return {
    job_id: asString6(job.job_id),
    attempt_index: Number.isFinite(attemptIndex) ? Math.max(0, Math.trunc(attemptIndex)) : fallbackIndex,
    status: statusText(job.status) || "unknown",
    executor: asString6(job.executor, "unknown"),
    model_provider: asString6(job.model_provider),
    model: asString6(job.resolved_model),
    orb_state: asString6(job.orb_state, "queued"),
    activity: asString6(job.activity_label) || asString6(job.stage),
    gate_status: asString6(verification.gate_status, "unverified"),
    diff_stat: asString6(job.diff_stat),
    summary_excerpt: asString6(job.summary_preview),
    elapsed_sec: asNumber2(job.elapsed_sec),
    created_at: (() => {
      const value = asNumber2(job.created_at, Number.NaN);
      return Number.isFinite(value) ? value : null;
    })(),
    finished_at: (() => {
      const value = asNumber2(job.finished_at, Number.NaN);
      return Number.isFinite(value) ? value : null;
    })(),
    changed_files: Array.isArray(job.changed_files) ? job.changed_files.map(String) : [],
    changed_file_stats: changedFileStats(job),
    ...failureDiagnosticsFor(job)
  };
}
function nodeFromJob(job, overrides = {}) {
  const role = statusText(job.role);
  const verification = isDict8(job.verification) ? job.verification : {};
  return {
    id: overrides.id || asString6(job.job_id),
    kind: role === "reviewer" ? "reviewer" : "worker",
    title: asString6(job.task_title) || asString6(job.job_id),
    job_id: asString6(job.job_id),
    parent_job_id: asString6(job.parent_job_id) || null,
    root_job_id: asString6(job.root_job_id) || asString6(job.job_id),
    attempt_index: overrides.attemptIndex ?? Math.max(0, asInt2(job.attempt_index)),
    attempt_count: Math.max(1, overrides.attemptCount ?? asInt2(job.attempt_count, 1)),
    attempts: overrides.attempts ?? [attemptFromJob(job, 0)],
    depends_on: (Array.isArray(job.depends_on) ? job.depends_on : []).map(String).filter(Boolean),
    created_at: nullableTimestamp(job.created_at),
    started_at: nullableTimestamp(job.started_at),
    ended_at: nullableTimestamp(job.ended_at ?? job.finished_at),
    batch_id: asString6(job.batch_id) || null,
    executor: asString6(job.executor, "unknown"),
    model_provider: asString6(job.model_provider),
    model: asString6(job.resolved_model),
    status: statusText(job.status) || "unknown",
    orb_state: asString6(job.orb_state, "queued"),
    activity: asString6(job.activity_label) || asString6(job.stage),
    gate_status: asString6(verification.gate_status, "unverified"),
    checks: Array.isArray(verification.checks) ? verification.checks : [],
    review: reviewInfo(job),
    changed_files: Array.isArray(job.changed_files) ? job.changed_files.map(String) : [],
    changed_file_stats: changedFileStats(job),
    diff_stat: asString6(job.diff_stat),
    summary_excerpt: asString6(job.summary_preview),
    elapsed_sec: asNumber2(job.elapsed_sec),
    ...failureDiagnosticsFor(job),
    effective_cwd: asString6(job.effective_cwd) || asString6(job.project_root) || null,
    project_root: asString6(job.project_root) || null,
    attention: neutralAttention()
  };
}
function brainNode(jobs, priority, pulse, brain) {
  const orbState2 = brain.state === "error" ? "failed" : brain.state === "warning" ? "slow_warn" : brain.state === "working" ? "thinking" : "queued";
  const status = brain.state === "error" ? "failed" : brain.state === "warning" ? "warning" : brain.state === "working" ? "running" : "idle";
  const activity = brain.state === "working" ? brain.brain_active ? "\u601D\u8003\u4E2D \xB7 0 Token" : pulse.label : pulse.label;
  return {
    id: "brain",
    kind: "brain",
    title: "AGY \u5927\u8111",
    job_id: "",
    parent_job_id: null,
    root_job_id: "brain",
    attempt_index: 0,
    attempt_count: 1,
    attempts: [],
    depends_on: [],
    created_at: null,
    started_at: null,
    ended_at: null,
    batch_id: null,
    executor: "agy",
    model_provider: "google",
    model: "gemini",
    status,
    orb_state: orbState2,
    activity,
    gate_status: "unverified",
    checks: [],
    review: null,
    changed_files: [],
    changed_file_stats: [],
    diff_stat: "",
    summary_excerpt: pulse.label,
    elapsed_sec: jobs.reduce((max, job) => Math.max(max, asNumber2(job.elapsed_sec)), 0),
    effective_cwd: null,
    project_root: null,
    attention: neutralAttention(),
    ...failureDiagnosticsFor({})
  };
}
function chainRootId(job, byId) {
  const startId = asString6(job.job_id);
  let current = job;
  const seen = /* @__PURE__ */ new Set([startId]);
  while (true) {
    const parentId = asString6(current.parent_job_id);
    if (!parentId || seen.has(parentId)) break;
    const parent = byId.get(parentId);
    if (!parent) break;
    seen.add(parentId);
    current = parent;
  }
  const explicit = asString6(current.root_job_id) || asString6(job.root_job_id);
  return explicit && byId.has(explicit) ? explicit : asString6(current.job_id);
}
function neutralAttention() {
  return {
    active: false,
    code: null,
    source_job_id: null,
    resolved: false,
    resolved_by: null,
    resolved_by_job_id: null,
    resolved_at: null
  };
}
var FAILED_ATTENTION_STATUSES = /* @__PURE__ */ new Set([
  "failed",
  "timed_out",
  "timeout",
  "interrupted",
  "canceled",
  "cancelled"
]);
var NON_TERMINAL_ATTENTION_STATUSES = /* @__PURE__ */ new Set([
  "running",
  "queued",
  "pending",
  "starting",
  "in_progress"
]);
function isTerminalJob(job) {
  return !NON_TERMINAL_ATTENTION_STATUSES.has(statusText(job.status));
}
function reviewStatusFor(job) {
  const verification = isDict8(job.verification) ? job.verification : {};
  const review = isDict8(verification.review) ? verification.review : isDict8(job.review) ? job.review : {};
  return statusText(review.status);
}
function gateStatusFor(job) {
  const verification = isDict8(job.verification) ? job.verification : {};
  return statusText(verification.gate_status ?? job.gate_status);
}
function failureCodeFor(job) {
  if (FAILED_ATTENTION_STATUSES.has(statusText(job.status))) {
    return "failed";
  }
  const review = reviewStatusFor(job);
  if (review === "changes_requested" || review === "rejected") {
    return "changes_requested";
  }
  if (gateStatusFor(job) === "failed") {
    return "gate_failed";
  }
  return null;
}
function isCleanTerminal(job) {
  if (statusText(job.status) !== "completed") {
    return false;
  }
  const exitCode = asNumber2(job.exit_code, Number.NaN);
  if (Number.isFinite(exitCode) && exitCode !== 0) {
    return false;
  }
  const review = reviewStatusFor(job);
  if (review === "changes_requested" || review === "rejected") {
    return false;
  }
  return gateStatusFor(job) !== "failed";
}
function attentionTimestamp(job, fallback) {
  const finished = asNumber2(job.finished_at, Number.NaN);
  if (Number.isFinite(finished)) {
    return finished;
  }
  const created = asNumber2(job.created_at, Number.NaN);
  return Number.isFinite(created) ? created : fallback;
}
function batchFirstTimestamp(job) {
  const values = [job.created_at, job.started_at].map((value) => asNumber2(value, Number.NaN)).filter((value) => Number.isFinite(value));
  return values.length > 0 ? Math.min(...values) : null;
}
function batchLatestTimestamp(job) {
  const endValues = [job.finished_at, job.updated_at, job.ended_at].map((value) => asNumber2(value, Number.NaN)).filter((value) => Number.isFinite(value));
  if (endValues.length > 0) {
    return Math.max(...endValues);
  }
  return batchFirstTimestamp(job);
}
function attentionRoot(job, byId) {
  const id = asString6(job.job_id);
  return id ? chainRootId(job, byId) : "";
}
function resolvedByRetryAttention(earlier, latest, code, fallbackAt) {
  return {
    active: false,
    code,
    source_job_id: asString6(earlier.job_id) || null,
    resolved: true,
    resolved_by: "retry",
    resolved_by_job_id: asString6(latest.job_id) || null,
    resolved_at: attentionTimestamp(latest, fallbackAt)
  };
}
function isReadOnlyExploration(job) {
  if (statusText(job.role) !== "explorer") return false;
  if (statusText(job.mode) !== "read_only") return false;
  if (asInt2(job.changed_files_count) > 0) return false;
  if (asInt2(job.files_changed) > 0) return false;
  if (Array.isArray(job.changed_files) && job.changed_files.length > 0) return false;
  const diffScope = isDict8(job.diff_scope) ? job.diff_scope : {};
  if (asInt2(diffScope.files_changed) > 0) return false;
  if (Array.isArray(diffScope.changed_files) && diffScope.changed_files.length > 0) {
    return false;
  }
  return true;
}
function isCompletedImplementation(job) {
  if (statusText(job.status) !== "completed") return false;
  const role = statusText(job.role);
  const phase = statusText(job.phase);
  const mode = statusText(job.mode);
  return role === "implementer" || phase === "execute" || mode === "workspace_write";
}
function batchProgressTimestamp(job) {
  const values = [job.created_at, job.finished_at, job.updated_at].map((value) => asNumber2(value, Number.NaN)).filter((value) => Number.isFinite(value));
  return values.length > 0 ? Math.max(...values) : 0;
}
function attentionForJobs(jobsInput, options = {}) {
  const jobs = [...jobsInput].sort(
    (left, right) => asNumber2(left.created_at) - asNumber2(right.created_at)
  );
  const now = asNumber2(options.now, Date.now() / 1e3);
  const byId = /* @__PURE__ */ new Map();
  for (const job of jobs) {
    const id = asString6(job.job_id);
    if (id) {
      byId.set(id, job);
    }
  }
  const chains = /* @__PURE__ */ new Map();
  const originalToNode = /* @__PURE__ */ new Map();
  for (const job of jobs) {
    const id = asString6(job.job_id);
    if (!id) continue;
    const root = attentionRoot(job, byId);
    const chain = chains.get(root) ?? [];
    chain.push(job);
    chains.set(root, chain);
    originalToNode.set(id, root);
  }
  const orderedChains = /* @__PURE__ */ new Map();
  const latestByRoot = /* @__PURE__ */ new Map();
  for (const [root, chain] of chains) {
    const ordered = [...chain].sort((left, right) => {
      const leftIndex = asNumber2(left.attempt_index, -1);
      const rightIndex = asNumber2(right.attempt_index, -1);
      if (leftIndex !== rightIndex) return leftIndex - rightIndex;
      return asNumber2(left.created_at) - asNumber2(right.created_at);
    });
    orderedChains.set(root, ordered);
    if (ordered.length > 0) {
      latestByRoot.set(root, ordered[ordered.length - 1]);
    }
  }
  const descendants = /* @__PURE__ */ new Map();
  for (const [root, chain] of orderedChains) {
    for (const attempt of chain) {
      const deps = Array.isArray(attempt.depends_on) ? attempt.depends_on : [];
      for (const rawDep of deps) {
        const dep = originalToNode.get(asString6(rawDep)) ?? asString6(rawDep);
        if (!dep || dep === root || !latestByRoot.has(dep)) {
          continue;
        }
        const children = descendants.get(dep) ?? /* @__PURE__ */ new Set();
        children.add(root);
        descendants.set(dep, children);
      }
    }
  }
  let dismissedStore = null;
  try {
    dismissedStore = options.stateDir ? readAttentionDismissed(options.stateDir) : null;
  } catch {
    dismissedStore = null;
  }
  const batchInfo = /* @__PURE__ */ new Map();
  for (const job of jobs) {
    const key = asString6(job.batch_id).trim();
    if (!key) continue;
    const firstAt = batchFirstTimestamp(job);
    const latestAt = batchLatestTimestamp(job);
    const current = batchInfo.get(key) ?? {
      key,
      first_at: Number.POSITIVE_INFINITY,
      latest_at: Number.NEGATIVE_INFINITY,
      latest_job: null,
      eligible: false
    };
    if (firstAt !== null && firstAt < current.first_at) {
      current.first_at = firstAt;
    }
    if (latestAt !== null && latestAt >= current.latest_at) {
      current.latest_at = latestAt;
      current.latest_job = job;
    }
    if (statusText(job.status) === "running" || isCleanTerminal(job)) {
      current.eligible = true;
    }
    batchInfo.set(key, current);
  }
  const result = /* @__PURE__ */ new Map();
  for (const [root, ordered] of orderedChains) {
    const latest = ordered[ordered.length - 1];
    if (!isTerminalJob(latest)) {
      result.set(root, neutralAttention());
      continue;
    }
    const latestFailure = failureCodeFor(latest);
    const brainResolved = ordered.some((job) => job.resolved_by_brain === true);
    if (brainResolved && latestFailure !== null) {
      const resolver = [...ordered].reverse().find((job) => job.resolved_by_brain === true);
      const resolvedAt = asNumber2(resolver.resolved_at, Number.NaN);
      result.set(root, {
        active: false,
        code: latestFailure,
        source_job_id: asString6(latest.job_id) || null,
        resolved: true,
        resolved_by: "brain",
        resolved_by_job_id: asString6(resolver.job_id) || null,
        resolved_at: Number.isFinite(resolvedAt) ? resolvedAt : attentionTimestamp(latest, now)
      });
      continue;
    }
    const earlierFailure = latestFailure === null ? [...ordered.slice(0, -1)].reverse().find((job) => failureCodeFor(job) !== null) ?? null : null;
    if (latestFailure === null) {
      if (earlierFailure !== null && isCleanTerminal(latest)) {
        result.set(
          root,
          resolvedByRetryAttention(
            earlierFailure,
            latest,
            failureCodeFor(earlierFailure),
            now
          )
        );
      } else {
        result.set(root, neutralAttention());
      }
      continue;
    }
    const chainIds = new Set(ordered.map((job) => asString6(job.job_id)).filter(Boolean));
    chainIds.add(root);
    const source = latest;
    const sourceAt = attentionTimestamp(source, now);
    if (isReadOnlyExploration(source)) {
      const batchKey = asString6(source.batch_id).trim();
      if (batchKey) {
        const sourceAtBatch = attentionTimestamp(source, now);
        const progressedInto = jobs.find(
          (candidate) => asString6(candidate.batch_id).trim() === batchKey && asString6(candidate.job_id) !== asString6(source.job_id) && isCompletedImplementation(candidate) && batchProgressTimestamp(candidate) > sourceAtBatch
        );
        if (progressedInto) {
          result.set(root, {
            active: false,
            code: latestFailure,
            source_job_id: asString6(source.job_id) || null,
            resolved: true,
            resolved_by: "batch_progressed",
            resolved_by_job_id: asString6(progressedInto.job_id) || null,
            resolved_at: batchProgressTimestamp(progressedInto)
          });
          continue;
        }
      }
    }
    let downstream = null;
    const visited = /* @__PURE__ */ new Set([root]);
    const queue = [...descendants.get(root) ?? []];
    while (queue.length > 0) {
      const nodeId = queue.shift();
      if (visited.has(nodeId)) continue;
      visited.add(nodeId);
      const nodeLatest = latestByRoot.get(nodeId);
      if (nodeLatest) {
        if (isCleanTerminal(nodeLatest) && attentionTimestamp(nodeLatest, now) + 1e-9 >= sourceAt && (downstream === null || asNumber2(nodeLatest.created_at) < asNumber2(downstream.created_at))) {
          downstream = nodeLatest;
        }
        for (const child of descendants.get(nodeId) ?? []) {
          if (!visited.has(child)) queue.push(child);
        }
      }
    }
    if (downstream !== null) {
      result.set(root, {
        active: false,
        code: latestFailure,
        source_job_id: asString6(source.job_id) || null,
        resolved: true,
        resolved_by: "downstream",
        resolved_by_job_id: asString6(downstream.job_id) || null,
        resolved_at: attentionTimestamp(downstream, now)
      });
      continue;
    }
    const sourceBatchKey = asString6(source.batch_id).trim();
    const sourceBatch = sourceBatchKey ? batchInfo.get(sourceBatchKey) : null;
    if (sourceBatch) {
      let supersedingBatch = null;
      for (const batch of batchInfo.values()) {
        if (!batch.eligible || batch.key === sourceBatch.key) continue;
        if (!Number.isFinite(batch.first_at) || !Number.isFinite(sourceBatch.latest_at)) {
          continue;
        }
        if (!(batch.first_at > sourceBatch.latest_at)) continue;
        if (supersedingBatch === null || batch.latest_at > supersedingBatch.latest_at || batch.latest_at === supersedingBatch.latest_at && batch.first_at > supersedingBatch.first_at) {
          supersedingBatch = batch;
        }
      }
      if (supersedingBatch !== null) {
        const representative = supersedingBatch.latest_job;
        result.set(root, {
          active: false,
          code: latestFailure,
          source_job_id: asString6(source.job_id) || null,
          resolved: true,
          resolved_by: "superseded",
          resolved_by_job_id: representative ? asString6(representative.job_id) || null : null,
          resolved_at: supersedingBatch.latest_at
        });
        continue;
      }
    }
    const dismissed = dismissedStore === null ? null : findAttentionDismissal(
      String(options.stateDir),
      {
        conversationId: options.conversationId ?? null,
        nodeId: root,
        jobIds: chainIds
      },
      dismissedStore
    );
    if (dismissed !== null) {
      result.set(root, {
        active: false,
        code: latestFailure,
        source_job_id: asString6(source.job_id) || null,
        resolved: true,
        resolved_by: "dismissed",
        resolved_by_job_id: dismissed.job_id || null,
        resolved_at: dismissed.dismissed_at || now
      });
      continue;
    }
    result.set(root, {
      active: true,
      code: latestFailure,
      source_job_id: asString6(source.job_id) || null,
      resolved: false,
      resolved_by: null,
      resolved_by_job_id: null,
      resolved_at: null
    });
  }
  return result;
}
function attentionResolvedForJob(job, attention) {
  if (!attention) {
    return false;
  }
  const root = asString6(job.root_job_id) || asString6(job.job_id);
  const entry = attention.get(root);
  return Boolean(entry && entry.resolved && !entry.active);
}
function topologyFor(jobsInput, batchId, priority, pulse, attention, brain) {
  const jobs = [...jobsInput].sort(
    (left, right) => asNumber2(left.created_at) - asNumber2(right.created_at)
  );
  const byId = /* @__PURE__ */ new Map();
  for (const job of jobs) {
    const id = asString6(job.job_id);
    if (id) {
      byId.set(id, job);
    }
  }
  const chains = /* @__PURE__ */ new Map();
  const originalToNode = /* @__PURE__ */ new Map();
  for (const job of jobs) {
    const id = asString6(job.job_id);
    if (!id) continue;
    const root = chainRootId(job, byId);
    const chain = chains.get(root) ?? [];
    chain.push(job);
    chains.set(root, chain);
  }
  for (const [root, attempts] of chains) {
    for (const attempt of attempts) originalToNode.set(asString6(attempt.job_id), root);
  }
  const workerNodes = [];
  const reviewerNodes = [];
  const foldedJobs = /* @__PURE__ */ new Map();
  for (const [root, chain] of chains) {
    const ordered = [...chain].sort((left, right) => {
      const leftIndex = asNumber2(left.attempt_index, -1);
      const rightIndex = asNumber2(right.attempt_index, -1);
      if (leftIndex !== rightIndex) return leftIndex - rightIndex;
      return asNumber2(left.created_at) - asNumber2(right.created_at);
    });
    const latest = ordered[ordered.length - 1];
    const explicitCount = ordered.reduce((maximum, attempt) => Math.max(maximum, asInt2(attempt.attempt_count, 1)), 1);
    const attemptCount = Math.max(ordered.length, explicitCount, 1);
    const attempts = ordered.map((attempt, index) => attemptFromJob(attempt, index));
    const node = nodeFromJob(latest, { id: root, attemptIndex: ordered.length - 1, attemptCount, attempts });
    node.depends_on = [
      ...new Set(
        (Array.isArray(latest.depends_on) ? latest.depends_on : []).map(String).map((dep) => originalToNode.get(dep) ?? dep).filter((dep) => dep !== root)
      )
    ];
    const attentionEntry = attention?.get(root);
    if (attentionEntry) {
      node.attention = { ...attentionEntry };
    }
    foldedJobs.set(root, latest);
    if (node.kind === "reviewer") reviewerNodes.push(node);
    else workerNodes.push(node);
  }
  const nodes = [brainNode(jobs, priority, pulse, brain), ...workerNodes, ...reviewerNodes];
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const edges = [];
  const seenEdges = /* @__PURE__ */ new Set();
  const addEdge = (from, to) => {
    if (!from || !to || from === to || !nodeById.has(from) || !nodeById.has(to)) {
      return;
    }
    const key = `${from}\0${to}`;
    if (seenEdges.has(key)) {
      return;
    }
    seenEdges.add(key);
    edges.push({
      from,
      to,
      state: nodeById.get(to)?.status ?? "unknown"
    });
  };
  for (const [root, latest] of foldedJobs) {
    const node = nodeById.get(root);
    if (!node) continue;
    const deps = [
      ...new Set(
        (Array.isArray(latest.depends_on) ? latest.depends_on : []).map(String).map((dep) => originalToNode.get(dep) ?? dep).filter((dep) => dep !== root && nodeById.has(dep))
      )
    ];
    if (deps.length > 0) {
      for (const dep of deps) addEdge(dep, root);
      continue;
    }
    if (node.kind === "reviewer" && workerNodes.length > 0) {
      for (const worker of workerNodes) {
        addEdge(worker.id, root);
      }
    } else {
      addEdge("brain", root);
    }
  }
  return { batch_id: batchId, nodes, edges };
}
function ttlState(context, settings) {
  const idleSec = Math.max(0, asNumber2(context.idle_sec));
  const ttlMinutes = Math.max(1, Math.min(30, asInt2(settings.ttl_warning_minutes, 5)));
  const ttlWindowSec = ttlMinutes * 60;
  const ttlWarnSec = Math.min(90, ttlWindowSec * 0.35);
  const remain = Math.max(0, ttlWindowSec - idleSec);
  const total = asNumber2(context.total_used_tokens);
  const enabled = settings.ttl_warning_enabled !== false;
  return {
    ttl_risk: enabled && total >= HEAVY_CONTEXT_TOKENS && remain <= ttlWarnSec,
    ttl_remaining_sec: roundHalfEven(remain, 1),
    ttl_window_sec: ttlWindowSec,
    ttl_warning_enabled: enabled
  };
}
function cockpitContext(monitor, projectRoot, window, conversationId, jobs, precomputed) {
  const snapshot = precomputed ?? monitor.snapshotWithWindows(
    conversationId,
    window,
    projectRoot
  );
  const selected = snapshot.primary;
  const windows = snapshot.windows;
  const usageWindows = windows;
  const fiveHourSummary = usageWindows["5h"] ?? compactUsage(selected);
  const sinceResetSummary = usageWindows.since_reset ?? compactUsage(selected);
  const context = isDict8(selected.context) ? selected.context : {};
  const turnSummary = isDict8(context.turn_summary) ? context.turn_summary : {};
  const settings = isDict8(selected.settings) ? selected.settings : {};
  const ttl = ttlState(context, settings);
  const usage = compactUsage(selected);
  const warnPct = Math.max(
    30,
    Math.min(90, asInt2(settings.context_warn_pct ?? context.warn_pct, 60))
  );
  const criticalPct = Math.max(
    Math.max(warnPct + 5, 40),
    Math.min(98, asInt2(settings.context_critical_pct ?? context.critical_pct, 80))
  );
  const windowLimit = asInt2(context.window_limit);
  const sessionUsage = isDict8(context.session_usage) ? {
    uncached_input_tokens: asInt2(context.session_usage.uncached_input_tokens),
    cached_tokens: asInt2(context.session_usage.cached_tokens),
    output_tokens: asInt2(context.session_usage.output_tokens),
    input_total_tokens: asInt2(context.session_usage.input_total_tokens),
    total_tokens: asInt2(context.session_usage.total_tokens),
    cache_hit_rate: context.session_usage.cache_hit_rate === null ? null : asNumber2(context.session_usage.cache_hit_rate),
    calls: asInt2(context.session_usage.calls),
    has_data: context.session_usage.has_data === true
  } : {
    uncached_input_tokens: 0,
    cached_tokens: 0,
    output_tokens: 0,
    input_total_tokens: 0,
    total_tokens: 0,
    cache_hit_rate: null,
    calls: 0,
    has_data: false
  };
  const brainTokens = usage.total_tokens;
  const localTokens = usage.local_tokens;
  const brainTurns = isDict8(selected.usage?.gemini) ? asInt2(selected.usage.gemini.calls) : 0;
  const localTurns = jobs.reduce((sum, job) => {
    const telemetry = isDict8(job.telemetry) ? job.telemetry : {};
    return sum + asInt2(telemetry.turns);
  }, 0);
  const combined = brainTokens + localTokens;
  return {
    conversation_id: selected.active_conversation_id ?? null,
    total_tokens: asInt2(context.total_used_tokens),
    window_limit: asInt2(context.window_limit),
    used_pct: asNumber2(context.used_pct),
    // Derived from the live percentage threshold; the retired
    // `compact_warn_tokens` legacy setting is never consulted.
    warn_tokens: windowLimit > 0 ? Math.max(0, roundHalfEven(windowLimit * (warnPct / 100))) : 0,
    cache_hit_rate: asNumber2(turnSummary.latest_cache_hit_rate),
    is_latest_cold_start: Boolean(turnSummary.latest_is_cold_start),
    idle_sec: Math.max(0, asNumber2(context.idle_sec)),
    ttl_risk: ttl.ttl_risk,
    ttl_remaining_sec: ttl.ttl_remaining_sec,
    ttl_warning_enabled: ttl.ttl_warning_enabled,
    ttl_window_sec: ttl.ttl_window_sec,
    warn_pct: warnPct,
    critical_pct: criticalPct,
    active_project_root: asString6(context.active_project_root) || (projectRoot && projectRoot !== "__all__" ? projectRoot : null),
    session_usage: sessionUsage,
    main_session_usage: sessionUsage,
    buckets: Array.isArray(context.buckets) ? context.buckets : [],
    recent_turns: Array.isArray(context.turns) ? context.turns.slice(-12) : [],
    turns: Array.isArray(context.turns) ? context.turns : [],
    turn_summary: turnSummary,
    deferred: Array.isArray(context.deferred) ? context.deferred : [],
    details: isDict8(context.details) ? context.details : {},
    conversations: Array.isArray(selected.conversations) ? selected.conversations : [],
    alerts: Array.isArray(selected.alerts) ? selected.alerts : [],
    usage_5h: fiveHourSummary,
    usage_since_reset: sinceResetSummary,
    usage_windows: usageWindows,
    usage_window: asString6(selected.window, "since_reset"),
    usage_window_label: asString6(selected.window_label),
    usage_window_start_iso: asString6(selected.window_start_iso),
    brain_tokens: brainTokens,
    brain_turns: brainTurns,
    local_tokens: localTokens,
    local_turns: localTurns,
    local_cost_usd: usage.local_cost_usd,
    offload_pct: percent(localTokens, combined),
    saved_tokens_estimate: Math.max(0, localTokens - brainTokens),
    settings
  };
}
function sessionScorecardFor(jobs, context, pendingCount, measuredAt) {
  const running = /* @__PURE__ */ new Set(["running", "queued", "pending", "starting", "in_progress"]);
  const failed = /* @__PURE__ */ new Set(["failed", "timed_out", "timeout", "interrupted", "canceled", "cancelled"]);
  let completedCount = 0;
  let runningCount = 0;
  let failedCount = 0;
  let tokensTotal = 0;
  let cachedTokens = 0;
  let inputTokens = 0;
  let outputTokens = 0;
  let toolCalls = 0;
  let wallMs = 0;
  let netNewInput = 0;
  const byExecutor = {
    dsh: { tasks: 0, tokens: 0, token_share: 0 },
    claude: { tasks: 0, tokens: 0, token_share: 0 },
    codex: { tasks: 0, tokens: 0, token_share: 0 }
  };
  for (const job of jobs) {
    const status = statusText(job.status);
    if (status === "completed") completedCount += 1;
    else if (running.has(status)) runningCount += 1;
    else if (failed.has(status)) failedCount += 1;
    const telemetry = isDict8(job.telemetry) ? job.telemetry : {};
    const tokens = Math.max(0, asInt2(telemetry.total_tokens));
    const cached = Math.max(0, asInt2(telemetry.cached_input_tokens));
    const input = Math.max(0, asInt2(telemetry.input_tokens));
    const output = Math.max(0, asInt2(telemetry.output_tokens));
    const netNew = Math.max(0, asInt2(telemetry.net_new_input_tokens));
    tokensTotal += tokens;
    cachedTokens += cached;
    inputTokens += input;
    outputTokens += output;
    netNewInput += netNew;
    toolCalls += Math.max(0, asInt2(telemetry.tool_calls));
    wallMs += Math.max(0, Math.round(asNumber2(job.elapsed_sec) * 1e3));
    const executor = statusText(job.executor);
    if (executor === "dsh" || executor === "claude" || executor === "codex") {
      byExecutor[executor].tasks += 1;
      byExecutor[executor].tokens += tokens;
    }
  }
  for (const key of Object.keys(byExecutor)) {
    byExecutor[key].token_share = percent(byExecutor[key].tokens, tokensTotal);
  }
  const brainTokens = Math.max(0, asInt2(context.total_tokens));
  const brainLimit = Math.max(0, asInt2(context.window_limit));
  const combined = tokensTotal + brainTokens;
  const mainUsage = context.session_usage;
  const subagentTotal = inputTokens + outputTokens;
  const comparison = {
    main: {
      uncached_input_tokens: mainUsage.uncached_input_tokens,
      cached_tokens: mainUsage.cached_tokens,
      output_tokens: mainUsage.output_tokens,
      input_total_tokens: mainUsage.input_total_tokens,
      total_tokens: mainUsage.total_tokens,
      cache_hit_rate: mainUsage.cache_hit_rate,
      calls: mainUsage.calls,
      has_data: mainUsage.has_data
    },
    subagents: {
      // `telemetry.input_tokens` already includes cached tokens, so uncached is
      // read from `net_new_input_tokens` rather than subtracting again.
      uncached_input_tokens: netNewInput,
      cached_tokens: cachedTokens,
      output_tokens: outputTokens,
      total_tokens: subagentTotal,
      cache_hit_rate: inputTokens > 0 ? roundHalfEven(cachedTokens / inputTokens, 4) : null,
      job_count: jobs.length,
      tool_calls: toolCalls,
      has_data: jobs.length > 0 && subagentTotal > 0
    }
  };
  return {
    tasks_total: jobs.length,
    tasks_completed: completedCount,
    tasks_running: runningCount,
    tasks_failed: failedCount,
    subagent_tokens_total: tokensTotal,
    subagent_cached_tokens: cachedTokens,
    subagent_cache_hit_rate: inputTokens > 0 ? roundHalfEven(cachedTokens / inputTokens, 4) : 0,
    subagent_tool_calls: toolCalls,
    subagent_wall_ms: wallMs,
    by_executor: {
      dsh: { ...byExecutor.dsh },
      claude: { ...byExecutor.claude },
      codex: { ...byExecutor.codex }
    },
    brain_context_tokens: brainTokens,
    brain_context_limit: brainLimit,
    brain_used_pct: asNumber2(context.used_pct),
    offload_ratio: percent(tokensTotal, combined),
    offload_ratio_basis: "\u5B50\u4EE3\u7406\u603B token / (\u5B50\u4EE3\u7406\u603B token + \u5F53\u524D\u4F1A\u8BDD\u4E3B\u8111\u4E0A\u4E0B\u6587 token)\uFF0C\u5355\u4F4D\u767E\u5206\u6BD4\u3002",
    estimated_brain_tokens_saved: netNewInput,
    estimated_brain_tokens_saved_basis: "\u4FDD\u5B88\u4E0B\u9650\uFF1A\u5B50\u4EE3\u7406\u9065\u6D4B\u4E2D\u7684\u51C0\u65B0\u589E\u8F93\u5165 token \u5408\u8BA1\uFF08\u4E0D\u542B\u8F93\u51FA\u4E0E\u4E3B\u8111\u91CD\u653E\u6210\u672C\uFF09\uFF1B\u5B9E\u9645\u8282\u7701\u901A\u5E38\u66F4\u9AD8\uFF0C\u56E0\u6B64\u53EA\u4F5C\u4E3A\u53EF\u8FFD\u6EAF\u7684\u4E0B\u9650\u4F30\u7B97\u3002",
    pending_completions_count: pendingCount,
    comparison,
    inputs: {
      brain_tokens_in_window: Math.max(0, asInt2(context.brain_tokens)),
      subagent_net_new_input_tokens: netNewInput,
      measured_at: measuredAt
    }
  };
}
function computeBrainState(input) {
  const brainActive = input.activity.brain_active === true;
  const activeSubagents = Math.max(0, asInt2(input.active_subagents));
  const attentionCount = Math.max(0, asInt2(input.attention_open_count));
  const pendingCount = Math.max(0, asInt2(input.pending_completions_count));
  const usedPct = Math.max(0, asNumber2(input.context_used_pct));
  const warnPct = Math.max(0, asNumber2(input.context_warn_pct, 60));
  const criticalPct = Math.max(
    warnPct,
    asNumber2(input.context_critical_pct, 80)
  );
  const cacheTtlAlert = input.ttl_warning_enabled !== false && input.ttl_risk === true;
  const source = brainActive ? input.activity.source : activeSubagents > 0 ? "subagents" : input.activity.source;
  const healthSummary = {
    context_used_pct: usedPct,
    context_warn_pct: warnPct,
    context_critical_pct: criticalPct,
    cache_ttl_alert: cacheTtlAlert,
    cache_ttl_warning_enabled: input.ttl_warning_enabled !== false,
    active_subagents: activeSubagents,
    attention_open_count: attentionCount,
    pending_completions_count: pendingCount
  };
  if (input.main_brain_fault === true) {
    return {
      state: "error",
      brain_active: brainActive,
      active_subagents: activeSubagents,
      source,
      reason: "main_brain_fault",
      cache_ttl_alert: cacheTtlAlert,
      health_summary: healthSummary
    };
  }
  if (usedPct >= criticalPct) {
    return {
      state: "error",
      brain_active: brainActive,
      active_subagents: activeSubagents,
      source,
      reason: `context:${usedPct}%>=${criticalPct}%`,
      cache_ttl_alert: cacheTtlAlert,
      health_summary: healthSummary
    };
  }
  if (usedPct >= warnPct) {
    return {
      state: "warning",
      brain_active: brainActive,
      active_subagents: activeSubagents,
      source,
      reason: `context:${usedPct}%>=${warnPct}%`,
      cache_ttl_alert: cacheTtlAlert,
      health_summary: healthSummary
    };
  }
  if (brainActive) {
    return {
      state: "working",
      brain_active: true,
      active_subagents: activeSubagents,
      source,
      reason: input.activity.reason ?? "brain_active",
      cache_ttl_alert: cacheTtlAlert,
      health_summary: healthSummary
    };
  }
  return {
    state: "idle",
    brain_active: false,
    active_subagents: activeSubagents,
    source,
    reason: null,
    cache_ttl_alert: cacheTtlAlert,
    health_summary: healthSummary
  };
}
function timestampSeconds(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value > 1e11 ? value / 1e3 : value;
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed / 1e3;
  }
  return 0;
}
function normalizedRoot(value) {
  if (!value || value === "__all__") return null;
  const resolved = safeRealpath(value).replace(/\\/g, "/").replace(/\/+$/, "");
  return resolved || null;
}
function projectMatches2(left, right) {
  const leftRoot = normalizedRoot(typeof left === "string" ? left : null);
  const rightRoot = normalizedRoot(right);
  if (!leftRoot || !rightRoot) return false;
  return leftRoot === rightRoot || leftRoot.startsWith(`${rightRoot}/`) || rightRoot.startsWith(`${leftRoot}/`);
}
function monitorConversationCandidate(value) {
  if (!isDict8(value)) return null;
  const conversationId = normalizeConversationId(value.id ?? value.conversation_id);
  if (!conversationId) return null;
  return {
    conversation_id: conversationId,
    title: typeof value.title === "string" && value.title.trim() ? value.title.trim() : null,
    updated_at: timestampSeconds(value.updated_at ?? value.updatedAt),
    project_root: typeof value.project_root === "string" ? value.project_root : null,
    project_name: typeof value.project_name === "string" && value.project_name.trim() ? value.project_name.trim() : null,
    turns_count: asInt2(value.turns_count ?? value.turnsCount)
  };
}
function pickMonitorConversation(conversations, projectRoot, linkedConversationIds = /* @__PURE__ */ new Set()) {
  const list = conversations.map(monitorConversationCandidate).filter((entry) => entry !== null).sort((left, right) => right.updated_at - left.updated_at);
  const newest = list[0] ?? null;
  if (!newest) return null;
  if (!projectRoot || projectRoot === "__all__") return newest;
  const matches = list.filter((entry) => projectMatches2(entry.project_root, projectRoot));
  const bestMatch = matches[0] ?? null;
  const unprojectedNewest = !newest.project_root;
  const newestIsLinked = linkedConversationIds.has(newest.conversation_id);
  if (unprojectedNewest && (newestIsLinked || newest.turns_count > 0) && (!bestMatch || newest.updated_at >= bestMatch.updated_at)) {
    return newest;
  }
  if (bestMatch) return bestMatch;
  if (unprojectedNewest && (newestIsLinked || newest.turns_count > 0)) return newest;
  return null;
}
var RECENT_SESSIONS_LIMIT = 10;
function recentSessionsFor(conversations, resolvedId, projectRoot, jobCounts, options = {}) {
  const allProjects = options.allProjects === true || !projectRoot || projectRoot === "__all__";
  const scoped = (entry) => {
    if (allProjects) return true;
    if (entry.conversation_id === resolvedId) return true;
    return projectMatches2(entry.project_root, projectRoot);
  };
  const merged = /* @__PURE__ */ new Map();
  const add = (candidate) => {
    if (!candidate.conversation_id || !scoped(candidate)) return;
    const existing = merged.get(candidate.conversation_id);
    if (!existing) {
      merged.set(candidate.conversation_id, candidate);
      return;
    }
    if (!existing.title && candidate.title) existing.title = candidate.title;
    if (!existing.project_root && candidate.project_root) {
      existing.project_root = candidate.project_root;
    }
    if (!existing.project_name && candidate.project_name) {
      existing.project_name = candidate.project_name;
    }
    existing.updated_at = Math.max(existing.updated_at, candidate.updated_at);
    existing.job_count = Math.max(existing.job_count, candidate.job_count);
  };
  for (const raw of conversations) {
    const entry = monitorConversationCandidate(raw);
    if (!entry) continue;
    add({
      conversation_id: entry.conversation_id,
      title: entry.title,
      updated_at: entry.updated_at,
      project_root: entry.project_root,
      project_name: entry.project_name ?? (entry.project_root ? path13.basename(entry.project_root) || null : null),
      job_count: jobCounts.get(entry.conversation_id) ?? 0
    });
  }
  const panelState = options.panelState;
  if (panelState) {
    const panelEntries = [
      ...Object.values(panelState.by_project ?? {}),
      ...panelState.latest ? [panelState.latest] : []
    ];
    for (const entry of panelEntries) {
      add({
        conversation_id: entry.conversation_id,
        title: null,
        updated_at: entry.updated_at,
        project_root: entry.project_root,
        project_name: entry.project_root ? path13.basename(entry.project_root) || null : null,
        job_count: jobCounts.get(entry.conversation_id) ?? 0
      });
    }
  }
  const jobManager = options.jobManager;
  if (jobManager) {
    for (const job of jobManager._load_all_metas()) {
      const conversationId = normalizeConversationId(job.origin_conversation_id);
      if (!conversationId) continue;
      const root = typeof job.project_root === "string" && job.project_root.trim() ? job.project_root.trim() : null;
      add({
        conversation_id: conversationId,
        title: typeof job.task_title === "string" && job.task_title.trim() ? job.task_title.trim() : null,
        updated_at: timestampSeconds(
          job.finished_at ?? job.updated_at ?? job.created_at ?? 0
        ),
        project_root: root,
        project_name: typeof job.project_name === "string" && job.project_name.trim() ? job.project_name.trim() : root ? path13.basename(root) || null : null,
        job_count: jobCounts.get(conversationId) ?? 0
      });
    }
  }
  if (resolvedId && !merged.has(resolvedId)) {
    merged.set(resolvedId, {
      conversation_id: resolvedId,
      title: null,
      updated_at: 0,
      project_root: allProjects ? null : projectRoot,
      project_name: allProjects ? null : projectRoot ? path13.basename(projectRoot) || null : null,
      job_count: jobCounts.get(resolvedId) ?? 0
    });
  }
  return [...merged.values()].sort((left, right) => right.updated_at - left.updated_at).slice(0, RECENT_SESSIONS_LIMIT).map((entry) => ({
    conversation_id: entry.conversation_id,
    title: entry.title,
    updated_at: entry.updated_at,
    job_count: entry.job_count,
    active: entry.conversation_id === resolvedId,
    project_root: entry.project_root,
    project_name: entry.project_name
  }));
}
function conversationJobCounts(jobManager) {
  const counts = /* @__PURE__ */ new Map();
  for (const job of jobManager._load_all_metas()) {
    const conversationId = normalizeConversationId(job.origin_conversation_id);
    if (!conversationId) continue;
    counts.set(conversationId, (counts.get(conversationId) ?? 0) + 1);
  }
  return counts;
}
function freshestPanelCandidate(panelState) {
  return userPromptPanelSessions(panelState)[0] ?? null;
}
function projectRootForConversation(jobManager, conversationId) {
  let best = {
    root: null,
    name: null,
    updatedAt: 0
  };
  for (const job of jobManager._load_all_metas()) {
    if (normalizeConversationId(job.origin_conversation_id) !== conversationId) continue;
    const updated = timestampSeconds(
      job.finished_at ?? job.updated_at ?? job.created_at ?? 0
    );
    if (updated < best.updatedAt && best.root) continue;
    const root = typeof job.project_root === "string" && job.project_root.trim() ? job.project_root.trim() : null;
    if (!root) continue;
    best = {
      root,
      name: typeof job.project_name === "string" && job.project_name.trim() ? job.project_name.trim() : path13.basename(root) || null,
      updatedAt: updated
    };
  }
  return best;
}
function resolveAutoFollowTarget(jobManager, contextMonitor, options = {}) {
  const panelState = readPanelActiveSessions(jobManager.stateDir);
  const panel = freshestPanelCandidate(panelState);
  const snapshot = contextMonitor.snapshotWithWindows(
    null,
    options.window ?? null,
    null
  );
  const monitorCandidates = snapshot.primary.conversations.map(monitorConversationCandidate).filter((entry) => entry !== null).sort((left, right) => right.updated_at - left.updated_at);
  const monitorNewest = monitorCandidates[0] ?? null;
  const binding = jobManager.boundConversationBinding();
  let conversationId = null;
  let updatedAt = 0;
  let source = "none";
  if (panel && (!monitorNewest || panel.updated_at >= monitorNewest.updated_at)) {
    conversationId = panel.conversation_id;
    updatedAt = panel.updated_at;
    source = "hook_active";
  } else if (monitorNewest) {
    conversationId = monitorNewest.conversation_id;
    updatedAt = monitorNewest.updated_at;
    source = "monitor";
  }
  if (!panel && binding && (!conversationId || binding.updatedAt > updatedAt)) {
    conversationId = binding.conversationId;
    updatedAt = binding.updatedAt;
    source = "bound";
  }
  const panelForConversation = conversationId ? [...Object.values(panelState.by_project ?? {}), ...panelState.latest ? [panelState.latest] : []].find((entry) => entry.conversation_id === conversationId) ?? null : null;
  const monitorForConversation = conversationId ? monitorCandidates.find((entry) => entry.conversation_id === conversationId) ?? null : null;
  const jobProject = conversationId ? projectRootForConversation(jobManager, conversationId) : { root: null, name: null, updatedAt: 0 };
  const projectRoot = panelForConversation?.project_root ?? monitorForConversation?.project_root ?? jobProject.root ?? normalizedRoot(options.fallbackProjectRoot ?? null);
  return {
    conversationId,
    projectRoot,
    projectName: monitorForConversation?.project_name ?? jobProject.name ?? (projectRoot ? path13.basename(projectRoot) || null : null),
    updatedAt,
    source
  };
}
function linkedProjectConversationIds(jobManager, projectRoot, panelSession) {
  const linked = /* @__PURE__ */ new Set();
  if (!projectRoot || projectRoot === "__all__") return linked;
  if (panelSession) linked.add(panelSession.conversation_id);
  for (const job of jobManager._load_all_metas()) {
    if (!projectMatches2(job.project_root, projectRoot)) continue;
    const conversationId = normalizeConversationId(job.origin_conversation_id);
    if (conversationId) linked.add(conversationId);
  }
  return linked;
}
function buildCockpitState(jobManager, contextMonitor, options = {}) {
  const projectRoot = options.projectRoot ?? options.project_root ?? null;
  const batchId = options.batchId ?? options.batch_id ?? null;
  const window = options.window ?? null;
  const autoFollow = options.autoFollow === true || options.auto_follow === true;
  const explicitConversationId = normalizeConversationId(
    options.conversationId ?? options.conversation_id ?? null
  );
  const hostConversationId = autoFollow && !explicitConversationId ? null : normalizeConversationId(
    options.hostConversationId ?? options.host_conversation_id ?? null
  );
  const binding = jobManager.boundConversationBinding();
  const panelState = readPanelActiveSessions(jobManager.stateDir);
  const hasUserPromptCandidate = userPromptPanelSessions(panelState).length > 0;
  const unboundSinceRaw = options.unboundSince ?? options.unbound_since ?? null;
  const unboundSince = typeof unboundSinceRaw === "number" && Number.isFinite(unboundSinceRaw) ? unboundSinceRaw : null;
  const openedAtRaw = options.unboundOpenedAt ?? options.unbound_opened_at ?? null;
  const requestIsUnbound = unboundSince !== null && !explicitConversationId && !hostConversationId;
  const autoTarget = !requestIsUnbound && autoFollow && !explicitConversationId ? resolveAutoFollowTarget(jobManager, contextMonitor, {
    fallbackProjectRoot: projectRoot,
    window
  }) : null;
  const boundByProgress = requestIsUnbound ? panelActivitySince(jobManager.stateDir, unboundSince) : null;
  const unbound = requestIsUnbound && boundByProgress === null;
  const openedAt = typeof openedAtRaw === "number" && Number.isFinite(openedAtRaw) ? openedAtRaw : unboundSince;
  const boundConversationId = boundByProgress?.conversation_id ?? null;
  const effectiveProjectRoot = boundByProgress?.project_root ?? autoTarget?.projectRoot ?? projectRoot;
  const panelSession = unbound ? null : boundByProgress ? boundByProgress : autoTarget?.conversationId ? [...Object.values(panelState.by_project ?? {}), ...panelState.latest ? [panelState.latest] : []].find((entry) => entry.conversation_id === autoTarget.conversationId) ?? null : selectPanelActiveSession(panelState, effectiveProjectRoot);
  const linkedConversationIds = linkedProjectConversationIds(
    jobManager,
    effectiveProjectRoot,
    panelSession
  );
  const queryConversationId = unbound ? UNBOUND_CONVERSATION_SENTINEL : boundConversationId;
  const discoverySnapshot = contextMonitor.snapshotWithWindows(
    unbound ? null : explicitConversationId ?? hostConversationId ?? queryConversationId ?? autoTarget?.conversationId ?? panelSession?.conversation_id ?? null,
    window,
    // Auto-follow resolves an explicit conversation by id; filtering the
    // discovery scan by the previous project could reject it and paint the old
    // project's context. Project scoping happens later on the dashboard.
    autoFollow ? null : effectiveProjectRoot
  );
  const monitorSession = unbound ? null : pickMonitorConversation(
    discoverySnapshot.primary.conversations,
    effectiveProjectRoot,
    linkedConversationIds
  );
  let resolvedConversationId = null;
  let sessionSource = "none";
  if (explicitConversationId) {
    resolvedConversationId = explicitConversationId;
    sessionSource = "explicit";
  } else if (hostConversationId) {
    resolvedConversationId = hostConversationId;
    sessionSource = "host";
  } else if (boundConversationId) {
    resolvedConversationId = boundConversationId;
    sessionSource = "host";
  } else if (unbound) {
    resolvedConversationId = null;
    sessionSource = "unbound";
  } else if (autoTarget?.conversationId) {
    resolvedConversationId = autoTarget.conversationId;
    sessionSource = autoTarget.source;
  } else {
    const candidates = [];
    if (panelSession) {
      candidates.push({
        conversation_id: panelSession.conversation_id,
        updated_at: panelSession.updated_at,
        source: "hook_active"
      });
    }
    if (monitorSession) {
      candidates.push({
        conversation_id: monitorSession.conversation_id,
        updated_at: monitorSession.updated_at,
        source: "monitor"
      });
    }
    const freshest = candidates.reduce(
      (best, candidate) => !best || candidate.updated_at > best.updated_at ? candidate : best,
      null
    );
    if (freshest && (!binding || freshest.updated_at >= binding.updatedAt)) {
      resolvedConversationId = freshest.conversation_id;
      sessionSource = freshest.source;
    } else if (binding && !hasUserPromptCandidate) {
      resolvedConversationId = binding.conversationId;
      sessionSource = "bound";
    } else if (freshest) {
      resolvedConversationId = freshest.conversation_id;
      sessionSource = freshest.source;
    }
  }
  const discoveryInputId = unbound ? null : explicitConversationId ?? hostConversationId ?? boundConversationId ?? autoTarget?.conversationId ?? panelSession?.conversation_id ?? null;
  const pinnedSession = sessionSource === "explicit" || sessionSource === "host";
  const shouldRescan = !unbound && Boolean(resolvedConversationId) && (resolvedConversationId !== discoveryInputId || // The discovery scan was project-filtered; a pinned session may belong to
  // another project, so re-read it by id alone.
  pinnedSession && projectRoot !== null);
  const contextSnapshot = shouldRescan ? contextMonitor.snapshotWithWindows(
    resolvedConversationId,
    window,
    pinnedSession ? null : effectiveProjectRoot
  ) : discoverySnapshot;
  const primary = contextSnapshot.primary;
  const activeConversation = unbound ? null : typeof primary.active_conversation_id === "string" ? primary.active_conversation_id : null;
  const conversationId = unbound ? null : resolvedConversationId ?? activeConversation;
  const primaryContext = isDict8(primary.context) ? primary.context : {};
  const conversationTitle = typeof primaryContext.title === "string" && primaryContext.title.trim() ? primaryContext.title.trim() : null;
  const requestedScope = options.scope ?? null;
  const scope = autoFollow ? "session" : requestedScope === "project" ? "project" : requestedScope === "session" ? "session" : projectRoot || batchId ? "project" : "session";
  const dashboard = jobManager.getDashboardState({
    limit: options.limit ?? 40,
    selectedJobId: options.selectedJobId ?? options.selected_job_id ?? null,
    // `scope: "session"` spans every batch in the conversation, so forwarding a
    // batch hint here would only encourage a single-batch regression.
    batchId: scope === "session" ? null : batchId,
    projectRoot: effectiveProjectRoot,
    scope,
    // The sentinel keeps an unbound panel's job list empty: it can never equal
    // a real `origin_conversation_id`, so no other session leaks in.
    conversationId: unbound ? UNBOUND_CONVERSATION_SENTINEL : conversationId,
    conversationTitle
  });
  if (unbound && isDict8(dashboard.session)) {
    dashboard.session.conversation_id = null;
    dashboard.session.scoped = true;
    dashboard.session.title = null;
  }
  const jobs = Array.isArray(dashboard.jobs) ? dashboard.jobs : [];
  const allJobs = Array.isArray(dashboard.all_jobs) ? dashboard.all_jobs : jobs;
  const activeCount = allJobs.filter((job) => statusText(job.status) === "running").length;
  const attention = attentionForJobs(allJobs, {
    stateDir: jobManager.stateDir,
    conversationId,
    now: asNumber2(dashboard.generated_at, jobManager.now())
  });
  const attentionOpenCount = [...attention.values()].filter((entry) => entry.active).length;
  const priority = priorityFor(allJobs, activeCount, attention);
  const pulse = pulseFor(allJobs, priority, attention);
  const activeProject = isDict8(dashboard.active_project) ? dashboard.active_project : {};
  const resolvedRoot = typeof activeProject.project_root === "string" ? activeProject.project_root : null;
  const resolvedName = typeof activeProject.project_name === "string" ? activeProject.project_name : null;
  const focusBatchId = typeof dashboard.focus_batch_id === "string" ? dashboard.focus_batch_id : null;
  const rawCapabilities = isDict8(dashboard.capabilities) ? dashboard.capabilities : probeEnvironmentCapabilities({
    stateDir: jobManager.stateDir,
    pluginRoot: jobManager.pluginRoot,
    env: jobManager.environment()
  });
  const dashboardCapabilities = {
    dsh: rawCapabilities.dsh === true,
    claude: rawCapabilities.claude === true,
    codex: rawCapabilities.codex === true,
    agentapi: rawCapabilities.agentapi === true,
    ...Array.isArray(rawCapabilities.executors) ? { executors: rawCapabilities.executors } : {}
  };
  const unifiedSettings = readUnifiedSettings(jobManager.stateDir, {
    pluginRoot: jobManager.pluginRoot,
    env: jobManager.environment()
  });
  const settings = { ...unifiedSettings };
  const defaultExecutor = asString6(settings.default_executor, "dsh");
  const delegationGranularity = asString6(
    settings.delegation_granularity,
    "balanced"
  );
  dashboard.default_executor = defaultExecutor;
  dashboard.delegation_granularity = delegationGranularity;
  if (isDict8(dashboard.settings)) {
    dashboard.settings = {
      ...dashboard.settings,
      default_executor: defaultExecutor,
      delegation_granularity: delegationGranularity
    };
  }
  const executors = executorStatusesFromCapabilities(
    rawCapabilities,
    defaultExecutor
  );
  const sessionInfo = isDict8(dashboard.session) ? dashboard.session : {};
  const scopedConversationId = conversationId ?? (asString6(sessionInfo.conversation_id) || null);
  const context = cockpitContext(
    contextMonitor,
    resolvedRoot,
    window,
    scopedConversationId,
    jobs,
    contextSnapshot
  );
  pruneStalePendingCompletions(jobManager.stateDir, scopedConversationId);
  const pending = listPendingCompletions(
    jobManager.stateDir,
    scopedConversationId
  );
  if (scopedConversationId && sessionSource === "none") {
    sessionSource = "monitor";
  }
  const resolvedRecentSessions = recentSessionsFor(
    primary.conversations,
    unbound ? null : scopedConversationId,
    effectiveProjectRoot,
    conversationJobCounts(jobManager),
    {
      // Auto-follow is cross-project by definition; an unbound manual panel must
      // also list every project so the user can pick any recent session. Strict
      // project-scoped reads keep the B2 isolation guarantee.
      allProjects: unbound || autoFollow || !effectiveProjectRoot,
      panelState,
      jobManager
    }
  );
  const session = {
    conversation_id: unbound ? null : scopedConversationId,
    title: unbound ? null : conversationTitle ?? (asString6(sessionInfo.title) || null),
    scoped: sessionInfo.scoped === true,
    source: sessionSource,
    pinned: sessionSource === "explicit" || sessionSource === "host",
    unbound,
    opened_at: unbound ? openedAt : null,
    recent_sessions: resolvedRecentSessions
  };
  if (isDict8(context.settings)) {
    context.settings = { ...context.settings, ...settings };
  }
  const brainActivity = detectBrainActivitySync({
    stateDir: jobManager.stateDir,
    conversationId: scopedConversationId,
    antigravityDir: contextMonitor.antigravity_dir,
    env: jobManager.environment(),
    now: asNumber2(dashboard.generated_at, jobManager.now())
  });
  const brain = computeBrainState({
    activity: brainActivity,
    active_subagents: activeCount,
    attention_open_count: attentionOpenCount,
    context_used_pct: asNumber2(context.used_pct),
    context_warn_pct: asNumber2(settings.context_warn_pct, 60),
    context_critical_pct: asNumber2(
      settings.context_critical_pct ?? context.critical_pct,
      80
    ),
    ttl_risk: context.ttl_risk === true,
    ttl_warning_enabled: settings.ttl_warning_enabled !== false,
    pending_completions_count: pending.length
  });
  const topology = topologyFor(
    jobs,
    focusBatchId,
    priority,
    pulse,
    attention,
    brain
  );
  return {
    generated_at: asNumber2(dashboard.generated_at, jobManager.now()),
    project_root: resolvedRoot,
    project_name: resolvedName,
    capabilities: dashboardCapabilities,
    executors,
    settings,
    default_executor: defaultExecutor,
    delegation_granularity: delegationGranularity,
    lifecycle: priority,
    attention_open_count: attentionOpenCount,
    priority_state: priority,
    brain,
    pulse,
    topology,
    context,
    dashboard,
    session,
    pending_completions: pendingCompletionSummary(pending),
    pending_completions_count: pending.length,
    session_scorecard: sessionScorecardFor(
      allJobs,
      context,
      pending.length,
      asNumber2(dashboard.generated_at, jobManager.now())
    )
  };
}
function readConfig2(stateDir) {
  try {
    const parsed = JSON.parse(fs14.readFileSync(path13.join(stateDir, "config.json"), "utf8"));
    return isDict8(parsed) ? parsed : {};
  } catch {
    return {};
  }
}
function validPort(value) {
  if (typeof value === "boolean" || value === null || value === void 0) {
    return null;
  }
  const text2 = String(value).trim();
  if (!/^\d+$/.test(text2)) {
    return null;
  }
  const port = Number.parseInt(text2, 10);
  return port >= 1024 && port <= 65535 ? port : null;
}
function resolveCockpitApiConfig(stateDir, env = process.env) {
  const config = readConfig2(stateDir);
  const api = isDict8(config.cockpit_api) ? config.cockpit_api : {};
  const enabled = env.GEMINIRON_COCKPIT_API === "1" || api.enabled === true;
  const envPort = validPort(env.GEMINIRON_COCKPIT_PORT);
  const configPort = validPort(api.port);
  return {
    enabled,
    port: envPort ?? configPort ?? 0,
    allow_null_origin: api.allow_null_origin === true
  };
}
function bearerToken(header) {
  if (!header) {
    return null;
  }
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}
function tokensEqual(expected, received) {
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
function originAllowed(origin, allowNull) {
  if (!origin) {
    return false;
  }
  if (origin === "null") {
    return allowNull;
  }
  return /^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(origin);
}
var BodyTooLargeError = class extends Error {
};
var InvalidJsonError = class extends Error {
};
function readJsonBody(req) {
  return new Promise((resolve8, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;
    const fail = (error) => {
      if (settled) {
        return;
      }
      settled = true;
      reject(error);
    };
    req.on("data", (chunk) => {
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
        resolve8({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (!isDict8(parsed)) {
          throw new Error("JSON body must be an object.");
        }
        settled = true;
        resolve8(parsed);
      } catch {
        fail(new InvalidJsonError("Invalid JSON body."));
      }
    });
    req.on("error", (error) => fail(error));
  });
}
var CockpitHttpBridge = class {
  jobManager;
  contextMonitor;
  stateDir;
  pluginRoot;
  env;
  config;
  apiFile;
  server = null;
  token = "";
  runtimeInfo = null;
  starting = null;
  constructor(managerOrOptions, monitor, options) {
    let opts;
    let manager;
    let contextMonitor;
    if (typeof managerOrOptions?.getDashboardState === "function") {
      manager = managerOrOptions;
      contextMonitor = monitor ?? void 0;
      opts = options ?? {};
    } else {
      opts = managerOrOptions;
      manager = opts.jobManager;
      contextMonitor = opts.contextMonitor;
    }
    if (!manager) {
      throw new Error("CockpitHttpBridge requires a JobManager.");
    }
    this.jobManager = manager;
    this.stateDir = safeRealpath(opts.stateDir ?? manager.stateDir);
    this.contextMonitor = contextMonitor ?? new ContextMonitor({ stateDir: this.stateDir });
    this.pluginRoot = path13.resolve(opts.pluginRoot ?? manager.pluginRoot ?? PLUGIN_ROOT);
    this.env = opts.env ?? process.env;
    this.config = resolveCockpitApiConfig(this.stateDir, this.env);
    this.apiFile = path13.join(this.stateDir, "cockpit-api.json");
  }
  get enabled() {
    return this.config.enabled;
  }
  get info() {
    return this.runtimeInfo;
  }
  /** Start only when opt-in is enabled; otherwise this is a no-op. */
  start() {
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
  async startEnabled() {
    this.token = crypto.randomBytes(32).toString("hex");
    try {
      const previous = JSON.parse(fs14.readFileSync(this.apiFile, "utf8"));
      const pid = Number(previous?.pid);
      let alive = false;
      if (Number.isInteger(pid) && pid > 0) {
        try {
          process.kill(pid, 0);
          alive = true;
        } catch (error) {
          alive = error.code === "EPERM";
        }
      }
      if (!alive) {
        fs14.unlinkSync(this.apiFile);
      }
    } catch {
    }
    const server = http.createServer((req, res) => {
      void this.handleRequest(req, res).catch((error) => {
        if (!res.headersSent) {
          this.sendJson(req, res, 500, {
            ok: false,
            error: error instanceof Error ? error.message : String(error)
          });
        } else {
          res.end();
        }
      });
    });
    this.server = server;
    try {
      await new Promise((resolve8, reject) => {
        const onError = (error) => {
          server.off("listening", onListening);
          reject(error);
        };
        const onListening = () => {
          server.off("error", onError);
          resolve8();
        };
        server.once("error", onError);
        server.once("listening", onListening);
        server.listen(this.config.port, "127.0.0.1");
      });
      const address = server.address();
      if (address === null || typeof address === "string") {
        throw new Error("Cockpit bridge did not receive a TCP address.");
      }
      const runtime = {
        url: `http://127.0.0.1:${address.port}`,
        port: address.port,
        token: this.token,
        pid: process.pid,
        started_at: (/* @__PURE__ */ new Date()).toISOString()
      };
      fs14.mkdirSync(this.stateDir, { recursive: true });
      this.writeApiFile(runtime);
      this.runtimeInfo = runtime;
      return runtime;
    } catch (error) {
      this.server = null;
      try {
        server.close();
      } catch {
      }
      throw error;
    } finally {
      this.starting = null;
    }
  }
  writeApiFile(runtime) {
    const tempPath = path13.join(
      this.stateDir,
      `.cockpit-api.json.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString("hex")}.tmp`
    );
    const payload = JSON.stringify(
      {
        url: runtime.url,
        port: runtime.port,
        token: runtime.token,
        pid: runtime.pid,
        started_at: runtime.started_at
      },
      null,
      2
    ) + "\n";
    try {
      fs14.writeFileSync(tempPath, payload, { encoding: "utf8", mode: 384 });
      fs14.renameSync(tempPath, this.apiFile);
      fs14.chmodSync(this.apiFile, 384);
    } catch (error) {
      try {
        fs14.unlinkSync(tempPath);
      } catch {
      }
      throw error;
    }
  }
  async stop() {
    const server = this.server;
    this.server = null;
    this.runtimeInfo = null;
    this.starting = null;
    if (server !== null) {
      await new Promise((resolve8) => {
        server.close(() => resolve8());
        server.closeAllConnections?.();
      });
    }
    try {
      const current = JSON.parse(fs14.readFileSync(this.apiFile, "utf8"));
      if (isDict8(current) && (current.token === this.token || Number(current.pid) === process.pid)) {
        fs14.unlinkSync(this.apiFile);
      }
    } catch {
    }
  }
  applyCors(req, res) {
    const origin = req.headers.origin;
    res.setHeader("Vary", "Origin");
    if (typeof origin === "string" && originAllowed(origin, this.config.allow_null_origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
    }
  }
  sendJson(req, res, status, body) {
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
  sendUnauthorized(req, res) {
    if (!res.headersSent) {
      res.setHeader("WWW-Authenticate", "Bearer");
    }
    this.sendJson(req, res, 401, { ok: false, error: "Unauthorized" });
  }
  async handleRequest(req, res) {
    let url;
    try {
      url = new URL(req.url ?? "/", "http://127.0.0.1");
    } catch {
      this.sendJson(req, res, 400, { ok: false, error: "Invalid URL" });
      return;
    }
    const pathname = url.pathname;
    const protectedPath = pathname.startsWith("/api/") || pathname === "/widget.js";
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
        package_id: PACKAGE_ID
      });
      return;
    }
    if (pathname === "/api/state" && req.method === "GET") {
      const state = buildCockpitState(this.jobManager, this.contextMonitor, {
        projectRoot: url.searchParams.get("project_root"),
        batchId: url.searchParams.get("batch_id"),
        window: url.searchParams.get("window"),
        conversationId: url.searchParams.get("conversation_id"),
        scope: url.searchParams.get("scope") === "project" ? "project" : "session",
        limit: validLimit(url.searchParams.get("limit")) ?? void 0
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
  async serveWidget(req, res) {
    const widgetPath = path13.join(this.pluginRoot, ...WIDGET_RELATIVE_PATH);
    try {
      const stat = fs14.statSync(widgetPath);
      if (!stat.isFile()) {
        this.sendJson(req, res, 404, { ok: false, error: "Not found" });
        return;
      }
      const payload = await fs14.promises.readFile(widgetPath);
      this.applyCors(req, res);
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/javascript; charset=utf-8");
      res.setHeader("Content-Length", payload.length);
      res.end(payload);
    } catch {
      this.sendJson(req, res, 404, { ok: false, error: "Not found" });
    }
  }
  stateOptions(body) {
    return {
      projectRoot: body.project_root ?? body.projectRoot ?? null,
      batchId: body.batch_id ?? body.batchId ?? null,
      window: body.window ?? null,
      conversationId: body.conversation_id ?? body.conversationId ?? null,
      scope: body.scope === "project" ? "project" : "session",
      limit: validLimit(body.limit) ?? void 0,
      selectedJobId: body.selected_job_id ?? body.selectedJobId ?? null
    };
  }
  async handleAction(req, res) {
    let body;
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
    const action = asString6(body.action).trim();
    try {
      let result = null;
      if (action === "set_granularity") {
        result = this.jobManager.setDelegationGranularity(asString6(body.granularity));
      } else if (action === "cancel") {
        const jobId = asString6(body.job_id);
        if (!jobId) {
          throw new Error("job_id is required for cancel.");
        }
        result = this.jobManager.manageJob("cancel", jobId);
      } else if (action === "get_details") {
        const jobId = asString6(body.job_id);
        if (!jobId) {
          throw new Error("job_id is required for get_details.");
        }
        result = this.jobManager.getTaskDetails(jobId, {
          includeDiff: Boolean(body.include_diff ?? false),
          diffMaxLines: asInt2(body.diff_max_lines, 250),
          logTailLines: asInt2(body.log_tail_lines, 80)
        });
      } else if (action === "update_settings" || action === "update_monitor_settings" || action === "reset_settings") {
        if ("reset" in body && typeof body.reset !== "boolean") {
          throw new Error("reset must be a boolean.");
        }
        const wantsReset = action === "reset_settings" || body.reset === true || isDict8(body.settings) && body.settings.reset === true;
        if (!wantsReset && !isDict8(body.settings)) {
          throw new Error("settings must be an object.");
        }
        if (wantsReset) {
          resetUnifiedSettings(this.jobManager.stateDir, {
            env: this.jobManager.environment(),
            pluginRoot: this.pluginRoot
          });
          result = this.contextMonitor.loadSettings();
        } else {
          result = this.contextMonitor.updateSettings(body.settings);
        }
        if (wantsReset || isDict8(body.settings) && "sidebar_title_status" in body.settings) {
          void syncAllSidebarTitles(this.jobManager.stateDir, {
            env: this.jobManager.environment()
          }).catch(() => void 0);
        }
      } else if (action === "probe_executors") {
        const capabilities = await probeEnvironmentCapabilitiesAsync({
          forceRefresh: true,
          env: this.jobManager.environment(),
          stateDir: this.jobManager.stateDir,
          pluginRoot: this.jobManager.pluginRoot,
          defaultExecutor: this.jobManager.getDefaultExecutor()
        });
        const executors = capabilities.executors ?? [];
        result = executors;
        const state2 = buildCockpitState(
          this.jobManager,
          this.contextMonitor,
          this.stateOptions(body)
        );
        state2.executors = executors;
        state2.capabilities = capabilities;
        this.sendJson(req, res, 200, {
          ok: true,
          action,
          result,
          executors: result,
          capabilities,
          state: state2
        });
        return;
      } else if (action === "dismiss_attention") {
        const jobId = asString6(body.job_id ?? body.jobId);
        if (!jobId) {
          throw new Error("job_id is required for dismiss_attention.");
        }
        result = dismissAttention(this.jobManager.stateDir, {
          jobId,
          nodeId: asString6(body.node_id ?? body.nodeId) || null,
          conversationId: asString6(body.conversation_id ?? body.conversationId) || this.jobManager.boundConversationId(),
          dismissedAt: this.jobManager.now()
        });
      } else if (action === "refresh") {
        result = null;
      } else {
        this.sendJson(req, res, 400, {
          ok: false,
          error: `Unknown action: ${action || "(missing)"}`
        });
        return;
      }
      const state = buildCockpitState(
        this.jobManager,
        this.contextMonitor,
        this.stateOptions(body)
      );
      this.sendJson(req, res, 200, {
        ok: true,
        action,
        ...action === "update_settings" || action === "update_monitor_settings" || action === "reset_settings" ? {
          settings: state.settings,
          reset: action === "reset_settings" || body.reset === true || isDict8(body.settings) && body.settings.reset === true
        } : {},
        ...action === "dismiss_attention" ? { dismissed: result } : {},
        result,
        state
      });
    } catch (error) {
      this.sendJson(req, res, 400, {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
        _isError: true
      });
    }
  }
};
function validLimit(value) {
  if (value === null || value === void 0 || value === "") {
    return null;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  return Math.max(1, Math.min(Math.trunc(parsed), 200));
}

// src/notifier.ts
import * as fs20 from "node:fs";
import * as os9 from "node:os";
import * as path18 from "node:path";
import { spawn as spawn3 } from "node:child_process";

// src/jobs.ts
import * as fs19 from "node:fs";
import * as os8 from "node:os";
import * as path17 from "node:path";
import { spawn as spawn2, spawnSync as spawnSync6 } from "node:child_process";
import { randomBytes as randomBytes3 } from "node:crypto";

// src/git_ops.ts
import { spawnSync as spawnSync5 } from "node:child_process";
import * as fs15 from "node:fs";
import * as os6 from "node:os";
import * as path14 from "node:path";
function runGit(cwd, args, timeout = 3e4, env) {
  const result = spawnSync5("git", ["-c", "core.quotePath=false", ...args], {
    cwd,
    encoding: "utf8",
    timeout,
    maxBuffer: 64 * 1024 * 1024,
    env: env ?? process.env
  });
  return {
    returncode: result.status ?? 1,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? ""
  };
}
function splitLines(text2) {
  if (text2 === "") {
    return [];
  }
  const lines = text2.split("\n");
  if (lines[lines.length - 1] === "") {
    lines.pop();
  }
  return lines.map((line) => line.endsWith("\r") ? line.slice(0, -1) : line);
}
function getRepoRoot(cwd) {
  const res = runGit(cwd, ["rev-parse", "--show-toplevel"]);
  if (res.returncode !== 0) {
    return null;
  }
  const top = res.stdout.trim();
  return top ? safeRealpath(top) : null;
}
function isGitRepo(cwd) {
  return getRepoRoot(cwd) !== null;
}
function relativeInside(base, target) {
  const rel = path14.relative(base, target);
  if (rel === "") {
    return ".";
  }
  if (rel === ".." || rel.startsWith(`..${path14.sep}`) || path14.isAbsolute(rel)) {
    return null;
  }
  return rel;
}
function createWorktree(cwd, worktreeRoot, branchName) {
  const repoRoot = getRepoRoot(cwd);
  if (repoRoot === null) {
    throw new Error(`Cannot create worktree: ${cwd} is not inside a Git repository.`);
  }
  const resolvedCwd = safeRealpath(cwd);
  const relSubpath = relativeInside(repoRoot, resolvedCwd) ?? ".";
  fs15.mkdirSync(path14.dirname(worktreeRoot), { recursive: true });
  const res = runGit(repoRoot, ["worktree", "add", "-b", branchName, worktreeRoot, "HEAD"]);
  if (res.returncode !== 0) {
    throw new Error(`git worktree add failed: ${res.stderr.trim() || res.stdout.trim()}`);
  }
  let effectiveCwd = safeRealpath(path14.join(worktreeRoot, relSubpath));
  if (!fs15.existsSync(effectiveCwd)) {
    effectiveCwd = safeRealpath(worktreeRoot);
  }
  const dirtyCheck = runGit(repoRoot, ["status", "--porcelain"]);
  const hasUncommittedInSource = dirtyCheck.stdout.trim().length > 0;
  return {
    repo_root: repoRoot,
    worktree_root: safeRealpath(worktreeRoot),
    effective_cwd: effectiveCwd,
    branch: branchName,
    source_had_uncommitted_changes: hasUncommittedInSource
  };
}
var DIFF_CACHE = /* @__PURE__ */ new Map();
var DIFF_CACHE_LIMIT = 256;
function invalidateDiffCache(cwd) {
  if (cwd === void 0 || cwd === "") {
    DIFF_CACHE.clear();
    INCREMENTAL_CACHE.clear();
    return;
  }
  DIFF_CACHE.delete(cwd);
  let resolved = cwd;
  try {
    resolved = fs15.realpathSync(cwd);
    if (resolved !== cwd) {
      DIFF_CACHE.delete(resolved);
    }
  } catch {
  }
  const prefixes = /* @__PURE__ */ new Set([`${cwd}\0`, `${resolved}\0`]);
  for (const key of INCREMENTAL_CACHE.keys()) {
    if ([...prefixes].some((prefix) => key.startsWith(prefix))) {
      INCREMENTAL_CACHE.delete(key);
    }
  }
}
function cheapLineCount(absPath, maxBytes = 256 * 1024) {
  try {
    const stat = fs15.statSync(absPath);
    if (!stat.isFile() || stat.size === 0 || stat.size > maxBytes) return null;
    const buffer = fs15.readFileSync(absPath);
    if (buffer.includes(0)) return null;
    let lines = 0;
    for (let index = 0; index < buffer.length; index += 1) {
      if (buffer[index] === 10) lines += 1;
    }
    if (buffer.length > 0 && buffer[buffer.length - 1] !== 10) lines += 1;
    return lines;
  } catch {
    return null;
  }
}
function numstatPath(rawPath) {
  let value = rawPath.trim().replace(/^"|"$/g, "");
  if (value.includes(" => ")) {
    value = value.replace(/\{([^{}]*) => ([^{}]*)\}/g, "$2");
    if (value.includes(" => ")) value = value.split(" => ").pop() ?? value;
  }
  return value.trim();
}
var MAX_STAT_UNTRACKED_FILES = 60;
var MAX_STAT_UNTRACKED_BYTES = 2 * 1024 * 1024;
function collectChangedFileStats(repoRoot) {
  const stats = /* @__PURE__ */ new Map();
  let numstat = runGit(repoRoot, ["diff", "--numstat", "HEAD"]);
  if (numstat.returncode !== 0) {
    const unstaged = runGit(repoRoot, ["diff", "--numstat"]);
    const staged = runGit(repoRoot, ["diff", "--cached", "--numstat"]);
    numstat = {
      returncode: 0,
      stdout: [unstaged.stdout, staged.stdout].filter(Boolean).join("\n"),
      stderr: ""
    };
  }
  for (const line of splitLines(numstat.stdout)) {
    const parts = line.split("	");
    if (parts.length < 3) continue;
    const path20 = numstatPath(parts.slice(2).join("	"));
    if (!path20) continue;
    const additions = parts[0] === "-" ? 0 : Number.parseInt(parts[0], 10) || 0;
    const deletions = parts[1] === "-" ? 0 : Number.parseInt(parts[1], 10) || 0;
    const existing = stats.get(path20);
    if (existing) {
      existing.additions += additions;
      existing.deletions += deletions;
    } else {
      stats.set(path20, { path: path20, additions, deletions });
    }
  }
  const untracked = runGit(repoRoot, ["ls-files", "--others", "--exclude-standard"]);
  let scannedBytes = 0;
  let scannedFiles = 0;
  for (const rawPath of splitLines(untracked.stdout)) {
    if (scannedFiles >= MAX_STAT_UNTRACKED_FILES || scannedBytes >= MAX_STAT_UNTRACKED_BYTES) break;
    const entry = rawPath.trim();
    if (!entry || stats.has(entry)) continue;
    const absPath = path14.isAbsolute(entry) ? entry : path14.join(repoRoot, entry);
    let size = 0;
    try {
      size = fs15.statSync(absPath).size;
    } catch {
      continue;
    }
    if (size > 256 * 1024) continue;
    scannedFiles += 1;
    scannedBytes += size;
    const lines = cheapLineCount(absPath);
    if (lines === null) continue;
    stats.set(entry, { path: entry, additions: lines, deletions: 0 });
  }
  return [...stats.values()].sort((left, right) => left.path.localeCompare(right.path));
}
function cloneDiffSummary(value) {
  return {
    ...value,
    changed_files: [...value.changed_files],
    changed_file_stats: (value.changed_file_stats ?? []).map((stat) => ({ ...stat }))
  };
}
function getDiffSummary(cwd, includeDiff = false, maxLines = 250, cacheTtlMs = 0) {
  if (!includeDiff && cacheTtlMs > 0) {
    const cached = DIFF_CACHE.get(cwd);
    if (cached && Date.now() - cached.at < cacheTtlMs) {
      return cloneDiffSummary(cached.value);
    }
  }
  const repoRoot = getRepoRoot(cwd);
  if (repoRoot === null) {
    return { is_git_repo: false, changed_files: [], diff_stat: "" };
  }
  const statusRes = runGit(repoRoot, ["status", "--short"]);
  const changedFiles = splitLines(statusRes.stdout).filter((line) => line.trim() !== "");
  let statRes = runGit(repoRoot, ["diff", "HEAD", "--stat"]);
  let diffStat = statRes.stdout.trim();
  if (!diffStat) {
    statRes = runGit(repoRoot, ["diff", "--stat"]);
    diffStat = statRes.stdout.trim();
  }
  const result = {
    is_git_repo: true,
    changed_files: changedFiles.slice(0, 80),
    changed_files_total: changedFiles.length,
    changed_file_stats: collectChangedFileStats(repoRoot),
    diff_stat: diffStat
  };
  if (!includeDiff && cacheTtlMs > 0) {
    if (DIFF_CACHE.size >= DIFF_CACHE_LIMIT) {
      const oldest = DIFF_CACHE.keys().next();
      if (!oldest.done) {
        DIFF_CACHE.delete(oldest.value);
      }
    }
    DIFF_CACHE.set(cwd, { at: Date.now(), value: result });
  }
  if (includeDiff) {
    let patchText = runGit(repoRoot, ["diff", "HEAD"]).stdout;
    if (!patchText) {
      patchText = runGit(repoRoot, ["diff"]).stdout;
    }
    const lines = splitLines(patchText);
    if (lines.length > maxLines) {
      result.diff = `${lines.slice(0, maxLines).join("\n")}
... [truncated ${lines.length - maxLines} lines]`;
      result.diff_truncated = true;
    } else {
      result.diff = patchText;
      result.diff_truncated = false;
    }
  }
  return result;
}
var INCREMENTAL_CACHE = /* @__PURE__ */ new Map();
function incrementalCacheKey(cwd, baselineTree) {
  return `${cwd}\0${baselineTree}`;
}
function captureWorkspaceTree(cwd) {
  const repoRoot = getRepoRoot(cwd);
  if (repoRoot === null) {
    return null;
  }
  let tempDir;
  try {
    tempDir = fs15.mkdtempSync(path14.join(os6.tmpdir(), "geminiron-index-"));
  } catch {
    return null;
  }
  const env = {
    ...process.env,
    GIT_INDEX_FILE: path14.join(tempDir, "index"),
    // Read-only snapshot: never take optional locks the user could observe.
    GIT_OPTIONAL_LOCKS: "0"
  };
  try {
    const head = runGit(repoRoot, ["rev-parse", "--verify", "HEAD"], 3e4, env);
    if (head.returncode === 0) {
      const readTree = runGit(repoRoot, ["read-tree", "HEAD"], 3e4, env);
      if (readTree.returncode !== 0) {
        return null;
      }
    }
    const add = runGit(repoRoot, ["add", "-A"], 12e4, env);
    if (add.returncode !== 0) {
      return null;
    }
    const writeTree = runGit(repoRoot, ["write-tree"], 3e4, env);
    if (writeTree.returncode !== 0) {
      return null;
    }
    const tree = writeTree.stdout.trim();
    return /^[0-9a-f]{40,64}$/i.test(tree) ? tree : null;
  } finally {
    try {
      fs15.rmSync(tempDir, { recursive: true, force: true });
    } catch {
    }
  }
}
function treeExists(repoRoot, tree) {
  if (!/^[0-9a-f]{40,64}$/i.test(tree)) {
    return false;
  }
  return runGit(repoRoot, ["cat-file", "-e", `${tree}^{tree}`]).returncode === 0;
}
function diffTrees(repoRoot, baselineTree, endTree, includeDiff, maxLines) {
  const numstat = runGit(repoRoot, [
    "diff",
    "--numstat",
    "-M",
    "--no-ext-diff",
    baselineTree,
    endTree
  ]);
  if (numstat.returncode !== 0) {
    return null;
  }
  const stats = /* @__PURE__ */ new Map();
  const changedFiles = [];
  let insertions = 0;
  let deletions = 0;
  for (const line of splitLines(numstat.stdout)) {
    const parts = line.split("	");
    if (parts.length < 3) continue;
    const filePath = numstatPath(parts.slice(2).join("	"));
    if (!filePath) continue;
    const additions = parts[0] === "-" ? 0 : Number.parseInt(parts[0], 10) || 0;
    const removed = parts[1] === "-" ? 0 : Number.parseInt(parts[1], 10) || 0;
    insertions += additions;
    deletions += removed;
    if (!changedFiles.includes(filePath)) {
      changedFiles.push(filePath);
    }
    const existing = stats.get(filePath);
    if (existing) {
      existing.additions += additions;
      existing.deletions += removed;
    } else {
      stats.set(filePath, { path: filePath, additions, deletions: removed });
    }
  }
  const diffStat = runGit(repoRoot, [
    "diff",
    "--stat",
    "-M",
    "--no-ext-diff",
    baselineTree,
    endTree
  ]).stdout.trim();
  const result = {
    is_git_repo: true,
    baseline_tree: baselineTree,
    end_tree: endTree,
    changed_files: changedFiles.slice(0, 200),
    changed_files_total: changedFiles.length,
    changed_file_stats: [...stats.values()].sort(
      (left, right) => left.path.localeCompare(right.path)
    ),
    insertions,
    deletions,
    diff_stat: diffStat
  };
  if (includeDiff) {
    const patchText = runGit(repoRoot, [
      "diff",
      "-M",
      "--no-ext-diff",
      baselineTree,
      endTree
    ]).stdout;
    const lines = splitLines(patchText);
    if (lines.length > maxLines) {
      result.diff = `${lines.slice(0, maxLines).join("\n")}
... [truncated ${lines.length - maxLines} lines]`;
      result.diff_truncated = true;
    } else {
      result.diff = patchText;
      result.diff_truncated = false;
    }
  }
  return result;
}
function getIncrementalDiffSummary(cwd, baselineTree, includeDiff = false, maxLines = 250, cacheTtlMs = 0) {
  if (!baselineTree) {
    return null;
  }
  const repoRoot = getRepoRoot(cwd);
  if (repoRoot === null || !treeExists(repoRoot, baselineTree)) {
    return null;
  }
  const cacheKey2 = incrementalCacheKey(repoRoot, baselineTree);
  if (!includeDiff && cacheTtlMs > 0) {
    const cached = INCREMENTAL_CACHE.get(cacheKey2);
    if (cached && Date.now() - cached.at < cacheTtlMs) {
      return cloneDiffSummary(cached.value);
    }
  }
  const endTree = captureWorkspaceTree(cwd);
  if (endTree === null) {
    return null;
  }
  const result = diffTrees(repoRoot, baselineTree, endTree, includeDiff, maxLines);
  if (result === null) {
    return null;
  }
  if (!includeDiff && cacheTtlMs > 0) {
    if (INCREMENTAL_CACHE.size >= DIFF_CACHE_LIMIT) {
      const oldest = INCREMENTAL_CACHE.keys().next();
      if (!oldest.done) {
        INCREMENTAL_CACHE.delete(oldest.value);
      }
    }
    INCREMENTAL_CACHE.set(cacheKey2, { at: Date.now(), value: result });
  }
  return result;
}
function getTreeRangeDiffSummary(cwd, baselineTree, endTree, includeDiff = false, maxLines = 250) {
  if (!baselineTree || !endTree) {
    return null;
  }
  const repoRoot = getRepoRoot(cwd);
  if (repoRoot === null || !treeExists(repoRoot, baselineTree) || !treeExists(repoRoot, endTree)) {
    return null;
  }
  return diffTrees(repoRoot, baselineTree, endTree, includeDiff, maxLines);
}
function applyWorktreeToRepo(worktreeRoot, targetRepoRoot) {
  if (!fs15.existsSync(worktreeRoot)) {
    return { applied: false, error: `Worktree directory not found: ${worktreeRoot}` };
  }
  const untracked = runGit(worktreeRoot, ["ls-files", "--others", "--exclude-standard"]);
  const untrackedFiles = splitLines(untracked.stdout).filter((f) => f.trim() !== "");
  if (untrackedFiles.length > 0) {
    runGit(worktreeRoot, ["add", "-N", "--", ...untrackedFiles]);
  }
  let patchBytes;
  try {
    const patchRes = spawnSync5(
      "git",
      ["-c", "core.quotePath=false", "diff", "--binary", "HEAD"],
      {
        cwd: worktreeRoot,
        timeout: 3e4,
        maxBuffer: 64 * 1024 * 1024
      }
    );
    patchBytes = patchRes.stdout ?? Buffer.alloc(0);
  } finally {
    if (untrackedFiles.length > 0) {
      runGit(worktreeRoot, ["reset", "--", ...untrackedFiles]);
    }
  }
  if (patchBytes.toString("utf8").trim() === "") {
    return { applied: false, message: "No changes found in worktree." };
  }
  const checkRes = spawnSync5("git", ["apply", "--check", "-"], {
    cwd: targetRepoRoot,
    input: patchBytes,
    timeout: 3e4,
    maxBuffer: 64 * 1024 * 1024
  });
  if ((checkRes.status ?? 1) !== 0) {
    const err = Buffer.isBuffer(checkRes.stderr) ? checkRes.stderr.toString("utf8").trim() : String(checkRes.stderr ?? "").trim();
    return {
      applied: false,
      error: "Patch conflict detected during git apply --check; target repo left untouched.",
      details: err
    };
  }
  const applyRes = spawnSync5("git", ["apply", "-"], {
    cwd: targetRepoRoot,
    input: patchBytes,
    timeout: 3e4,
    maxBuffer: 64 * 1024 * 1024
  });
  if ((applyRes.status ?? 1) !== 0) {
    const err = Buffer.isBuffer(applyRes.stderr) ? applyRes.stderr.toString("utf8").trim() : String(applyRes.stderr ?? "").trim();
    return { applied: false, error: `git apply failed: ${err}` };
  }
  const summary = getDiffSummary(targetRepoRoot, false);
  return {
    applied: true,
    target_repo: targetRepoRoot,
    changed_files: summary.changed_files ?? [],
    diff_stat: summary.diff_stat ?? ""
  };
}
function removeWorktree(repoRoot, worktreeRoot, branchName = null) {
  const messages = [];
  if (fs15.existsSync(worktreeRoot)) {
    const res = runGit(repoRoot, ["worktree", "remove", "--force", worktreeRoot]);
    if (res.returncode === 0) {
      messages.push(`Removed worktree ${worktreeRoot}`);
    } else {
      messages.push(`Worktree remove warning: ${res.stderr.trim()}`);
    }
  } else {
    runGit(repoRoot, ["worktree", "prune"]);
    messages.push("Worktree already absent; pruned metadata.");
  }
  if (branchName) {
    const bres = runGit(repoRoot, ["branch", "-D", branchName]);
    if (bres.returncode === 0) {
      messages.push(`Deleted branch ${branchName}`);
    }
  }
  return { cleaned: true, messages };
}

// src/outcome.ts
import * as fs16 from "node:fs";
import * as path15 from "node:path";
function isDict9(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readLogTail(filePath, maxBytes = 96 * 1024) {
  try {
    const stat = fs16.statSync(filePath);
    const start = Math.max(0, stat.size - maxBytes);
    const fd = fs16.openSync(filePath, "r");
    try {
      const buffer = Buffer.alloc(stat.size - start);
      fs16.readSync(fd, buffer, 0, buffer.length, start);
      return buffer.toString("utf8");
    } finally {
      fs16.closeSync(fd);
    }
  } catch {
    return "";
  }
}
function lastAssistantText(event) {
  const message = event.message;
  if (!isDict9(message)) return null;
  const content = message.content;
  const blocks = Array.isArray(content) ? content : [];
  for (let i = blocks.length - 1; i >= 0; i -= 1) {
    const block = blocks[i];
    if (isDict9(block) && block.type === "text" && typeof block.text === "string" && block.text.trim()) {
      return block.text.trim();
    }
  }
  return null;
}
function inferOutcomeFromLog(jobDir, executor, options = {}) {
  const persistSummary = options.persistSummary !== false;
  const text2 = readLogTail(path15.join(jobDir, "stdout.log"));
  if (!text2.trim()) {
    return null;
  }
  const lines = text2.split("\n");
  let summary = null;
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i].trim();
    if (!line.startsWith("{")) continue;
    let event;
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }
    if (!isDict9(event)) break;
    const type = String(event.type ?? "");
    if (executor === "claude") {
      if (type === "result") {
        if (typeof event.result === "string" && event.result.trim()) {
          summary = event.result.trim();
        }
        const failed = event.is_error === true || String(event.subtype ?? "").toLowerCase().includes("error");
        return finish2(failed ? { status: "failed", exitCode: 1 } : { status: "completed", exitCode: 0 });
      }
      if (type === "assistant" && !summary) {
        summary = lastAssistantText(event);
      }
      continue;
    }
    if (executor === "dsh") {
      const events = [];
      let lastEvent = null;
      for (const tailLine of lines) {
        const trimmed = tailLine.trim();
        if (!trimmed.startsWith("{")) continue;
        let ev;
        try {
          ev = JSON.parse(trimmed);
        } catch {
          continue;
        }
        if (!isDict9(ev)) continue;
        events.push(ev);
        lastEvent = ev;
      }
      if (!lastEvent) break;
      const lastType = String(lastEvent.type ?? "");
      const terminal = lastType === "final" || lastType === "error" || lastType === "status" && lastEvent.phase === "turn_end";
      if (!terminal) break;
      const classified = classifyDshEvents(events);
      if (classified.summary) {
        summary = classified.summary;
      }
      return finish2(
        classified.failed ? { status: "failed", exitCode: 1 } : { status: "completed", exitCode: 0 }
      );
    }
    if (type === "turn.completed") {
      return finish2({ status: "completed", exitCode: 0 });
    }
    if (type === "turn.failed" || type === "error") {
      return finish2({ status: "failed", exitCode: 1 });
    }
    if (type === "item.completed" && isDict9(event.item)) {
      if (event.item.type === "error") {
        return finish2({ status: "failed", exitCode: 1 });
      }
      if (event.item.type === "agent_message" && !summary && typeof event.item.text === "string") {
        summary = event.item.text.trim() || null;
      }
    }
    break;
  }
  return null;
  function finish2(outcome) {
    if (summary && persistSummary) {
      const target = path15.join(jobDir, "last_message.md");
      try {
        if (!fs16.existsSync(target) || fs16.statSync(target).size === 0) {
          fs16.writeFileSync(target, summary, "utf8");
        }
      } catch {
      }
    }
    return outcome;
  }
}
function logQuietSec(jobDir, nowSec2) {
  try {
    return nowSec2 - fs16.statSync(path15.join(jobDir, "stdout.log")).mtimeMs / 1e3;
  } catch {
    return null;
  }
}

// src/stream_parser.ts
import * as fs17 from "node:fs";
var MAX_STEPS = 40;
var DETAIL_LIMIT = 240;
var MODEL_SCAN_BYTES = 64 * 1024;
var MODEL_PREFIXES = ["auto/", "group/"];
var MODEL_SUFFIX_RE = /\[[0-9]+[mM]\]$/;
var SHELL_WRAPPER_RE2 = /^(?:\/usr)?\/bin\/(?:zsh|bash|sh)\s+-lc\s+([\s\S]*)$/;
var THINKING_TOOL_RE = /\b(?:Read|Glob|Grep)\b/i;
var VERIFY_KEYWORDS = ["unittest", "pytest", "test", "tsc", "typecheck", "lint", "build"];
var ACTIVITY_LABELS = {
  preparing: "\u51C6\u5907\u73AF\u5883\u4E2D\u2026",
  thinking: "\u68B3\u7406\u65B9\u6848\u4E0E\u4EE3\u7801\u2026",
  working: "\u7F16\u5199\u5B9E\u73B0\u4E2D\u2026",
  verifying: "\u9A8C\u8BC1\u68C0\u67E5\u4E2D\u2026",
  done: "\u5DF2\u5B8C\u6210"
};
var BLOCKED_LABELS = {
  failed: "\u9047\u5230\u963B\u585E",
  timed_out: "\u6267\u884C\u8D85\u65F6",
  canceled: "\u5DF2\u53D6\u6D88",
  interrupted: "\u5DF2\u4E2D\u65AD"
};
function isPyTruthy2(value) {
  if (value === null || value === void 0 || value === false) {
    return false;
  }
  if (typeof value === "number") {
    return value !== 0;
  }
  if (typeof value === "string") {
    return value.length > 0;
  }
  if (Array.isArray(value)) {
    return value.length > 0;
  }
  if (typeof value === "object") {
    return Object.keys(value).length > 0;
  }
  return true;
}
function firstTruthy2(...values) {
  for (const value of values) {
    if (isPyTruthy2(value)) {
      return value;
    }
  }
  return void 0;
}
function isDict10(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function toStr(value) {
  return String(isPyTruthy2(value) ? value : "");
}
function pyTitle(text2) {
  return text2.replace(/[A-Za-z]+/g, (word) => word[0].toUpperCase() + word.slice(1).toLowerCase());
}
function normalizeModelName(value) {
  if (typeof value !== "string") {
    return null;
  }
  let text2 = value.trim();
  if (!text2) {
    return null;
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const prefix of MODEL_PREFIXES) {
      if (text2.startsWith(prefix)) {
        text2 = text2.slice(prefix.length).trim();
        changed = true;
      }
    }
  }
  text2 = text2.replace(MODEL_SUFFIX_RE, "").trim();
  return text2 || null;
}
function eventModel(event) {
  const eventType = event.type;
  if (eventType === "model" || eventType === "session" || eventType === "status" && (event.phase === "turn_start" || event.phase === "session_start")) {
    return event.model ?? event.modelId ?? event.model_id;
  }
  if (eventType === "system" && event.subtype === "init") {
    return event.model;
  }
  if (eventType === "assistant") {
    const message = event.message;
    if (isDict10(message) && message.model) {
      return message.model;
    }
  }
  const model = event.model;
  if (typeof model === "string" && model.trim()) {
    return model;
  }
  return null;
}
function readPrefix(filePath, maxBytes) {
  let fd;
  try {
    fd = fs17.openSync(filePath, "r");
    const buffer = Buffer.alloc(maxBytes);
    const read = fs17.readSync(fd, buffer, 0, maxBytes, 0);
    return buffer.subarray(0, read).toString("utf8");
  } catch {
    return null;
  } finally {
    if (fd !== void 0) {
      try {
        fs17.closeSync(fd);
      } catch {
      }
    }
  }
}
function extractModel(stdoutPath, executor) {
  void executor;
  const raw = readPrefix(stdoutPath, MODEL_SCAN_BYTES);
  if (raw === null) {
    return null;
  }
  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith("{")) {
      continue;
    }
    let event;
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }
    if (!isDict10(event)) {
      continue;
    }
    const model = normalizeModelName(eventModel(event));
    if (model) {
      return model;
    }
  }
  return null;
}
function stepKind(step) {
  return toStr(firstTruthy2(step.kind, step.type)).trim().toLowerCase();
}
function stepLabel(step) {
  return toStr(firstTruthy2(step.label, step.title, step.name));
}
function stepText(step) {
  return `${stepLabel(step)} ${toStr(firstTruthy2(step.detail))}`.trim().toLowerCase();
}
function isPreparingStep(step) {
  const kind = stepKind(step);
  if (["system", "init", "session", "startup"].includes(kind)) {
    return true;
  }
  if (kind === "turn") {
    const status = toStr(firstTruthy2(step.status)).trim().toLowerCase();
    return stepLabel(step).toLowerCase().includes("started") || ["in_progress", "pending", "active", "running"].includes(status);
  }
  return false;
}
function isThinkingStep(step) {
  const kind = stepKind(step);
  if (["thinking", "reasoning", "analysis"].includes(kind)) {
    return true;
  }
  if (["tool_use", "tool", "tool_call"].includes(kind)) {
    return THINKING_TOOL_RE.test(stepLabel(step));
  }
  return false;
}
function isVerifyingStep(step) {
  const text2 = stepText(step);
  return VERIFY_KEYWORDS.some((keyword) => text2.includes(keyword));
}
function runningStage(steps) {
  if (steps.length === 0 || steps.every((step) => isPreparingStep(step))) {
    return "preparing";
  }
  const latest = steps[steps.length - 1];
  if (isThinkingStep(latest)) {
    return "thinking";
  }
  if (isVerifyingStep(latest)) {
    return "verifying";
  }
  return "working";
}
function stageProgressForSteps(steps) {
  const stage = runningStage(steps);
  if (stage === "preparing") {
    return 1;
  }
  if (stage === "verifying") {
    return 3;
  }
  return 2;
}
function summarizeActivity(status, steps, lastEvent) {
  void lastEvent;
  let normalized = toStr(status).trim().toLowerCase().replace(/-/g, "_");
  if (normalized === "cancelled") normalized = "canceled";
  if (normalized === "timeout") normalized = "timed_out";
  if (normalized === "error") normalized = "failed";
  const safeSteps = steps.filter(isDict10);
  if (normalized === "completed") {
    return {
      stage: "done",
      activity_label: ACTIVITY_LABELS.done,
      stage_progress: 4
    };
  }
  if (normalized in BLOCKED_LABELS || normalized === "blocked") {
    return {
      stage: "blocked",
      activity_label: BLOCKED_LABELS[normalized] ?? "\u9047\u5230\u963B\u585E",
      stage_progress: stageProgressForSteps(safeSteps)
    };
  }
  if (["queued", "pending", "starting", "created"].includes(normalized)) {
    return {
      stage: "preparing",
      activity_label: ACTIVITY_LABELS.preparing,
      stage_progress: 1
    };
  }
  const stage = runningStage(safeSteps);
  return {
    stage,
    activity_label: ACTIVITY_LABELS[stage],
    stage_progress: stageProgressForSteps(safeSteps)
  };
}
function clip(text2, limit = DETAIL_LIMIT) {
  const trimmed = text2.trim();
  if (trimmed.length <= limit) {
    return trimmed;
  }
  if (limit <= 3) {
    return trimmed.slice(0, limit);
  }
  return `${trimmed.slice(0, limit - 3)}...`;
}
function oneLine2(value, limit = 120) {
  const text2 = pyString(value).split(/\s+/).filter(Boolean).join(" ");
  return clip(text2, limit);
}
function unwrapCommand2(command) {
  const text2 = pyString(command).trim();
  const match = SHELL_WRAPPER_RE2.exec(text2);
  if (!match) {
    return text2;
  }
  let payload = (match[1] ?? "").trim();
  if (payload.length >= 2 && payload[0] === payload[payload.length - 1] && ["'", '"'].includes(payload[0])) {
    payload = payload.slice(1, -1);
  }
  return payload.trim();
}
function eventTimestamp(event) {
  for (const key of ["timestamp", "created_at", "time"]) {
    const value = event[key];
    if (typeof value === "number" && !Number.isNaN(value)) {
      return value;
    }
    if (typeof value === "string" && value.trim()) {
      const parsed = parseIsoTimestamp(value.trim());
      if (parsed !== null) {
        return parsed;
      }
    }
  }
  return Date.now() / 1e3;
}
function toolTarget(toolInput) {
  if (!isDict10(toolInput)) {
    return "";
  }
  for (const key of ["command", "file_path", "path", "pattern", "query", "url"]) {
    const value = toolInput[key];
    if (typeof value === "string" && value.trim()) {
      const target = key === "command" ? unwrapCommand2(value) : value;
      return oneLine2(target, 80);
    }
  }
  return "";
}
function itemStatus(eventType, item) {
  const status = toStr(firstTruthy2(item.status)).toLowerCase();
  if (["failed", "error", "cancelled", "canceled"].includes(status)) {
    return "failed";
  }
  if (item.type === "command_execution") {
    const exitCode = item.exit_code;
    if (eventType === "item.completed" && typeof exitCode === "number" && Number.isInteger(exitCode) && exitCode !== 0) {
      return "failed";
    }
  }
  if (["completed", "complete", "success", "succeeded"].includes(status)) {
    return "completed";
  }
  if (eventType === "item.completed") {
    return "completed";
  }
  return "in_progress";
}
function codexItemFields(item, status) {
  const itemType = toStr(firstTruthy2(item.type, "item"));
  if (itemType === "reasoning") {
    const detail2 = pyString(firstTruthy2(item.text, item.reasoning, item.summary));
    return ["reasoning", "Reasoning", detail2];
  }
  if (itemType === "agent_message") {
    const detail2 = pyString(firstTruthy2(item.text, item.message));
    return ["agent_message", "Message", detail2];
  }
  if (itemType === "command_execution") {
    const command = unwrapCommand2(item.command);
    let detail2 = command;
    const exitCode = item.exit_code;
    if (status === "completed" && exitCode !== null && exitCode !== void 0) {
      detail2 = `${command} (exit ${exitCode})`;
    }
    return ["command_execution", `Command: ${oneLine2(command, 100)}`, detail2];
  }
  if (itemType === "file_change") {
    const changes = item.changes;
    let detail2;
    if (Array.isArray(changes)) {
      const rendered = [];
      for (const change of changes) {
        if (isDict10(change)) {
          const kind = firstTruthy2(change.kind, change.type, "change");
          const filePath = firstTruthy2(change.path, change.file, "");
          rendered.push(`${kind} ${filePath}`.trim());
        } else {
          rendered.push(pyString(change));
        }
      }
      detail2 = rendered.join("\n");
    } else {
      detail2 = pyString(firstTruthy2(changes, item.path));
    }
    return ["file_change", "File change", detail2];
  }
  if (itemType === "mcp_tool_call") {
    const server = firstTruthy2(item.server, item.server_name, "");
    const tool = firstTruthy2(item.tool, item.tool_name, "");
    const label2 = [String(server), String(tool)].filter(Boolean).join(".") || "tool";
    const detail2 = pyString(item.arguments);
    return ["mcp_tool_call", `MCP: ${oneLine2(label2, 100)}`, detail2];
  }
  const detail = pyString(firstTruthy2(item.text, item.message, item.error, item));
  const label = oneLine2(pyTitle(itemType.replace(/_/g, " ")), 100);
  return [itemType, label, detail];
}
var StreamTracker = class {
  steps = [];
  stepsTotal = 0;
  toolSteps = /* @__PURE__ */ new Map();
  toolDetails = /* @__PURE__ */ new Map();
  codexItems = /* @__PURE__ */ new Map();
  claudeBlocks = /* @__PURE__ */ new Map();
  sessionId = null;
  lastEvent = null;
  lastText = "";
  isError = false;
  sawEvent = false;
  addStep(kind, label, status, detail, timestamp) {
    const step = {
      index: this.stepsTotal,
      kind,
      label: oneLine2(label, DETAIL_LIMIT),
      status,
      detail: clip(pyString(detail)),
      timestamp
    };
    this.stepsTotal += 1;
    this.steps.push(step);
    if (this.steps.length > MAX_STEPS) {
      this.steps.shift();
    }
    return step;
  }
  updateStep(step, options) {
    if (options.status !== null && options.status !== void 0) {
      step.status = options.status;
    }
    if (options.detail !== null && options.detail !== void 0) {
      step.detail = clip(pyString(options.detail));
    }
    if (options.timestamp !== null && options.timestamp !== void 0) {
      step.timestamp = options.timestamp;
    }
  }
  feedLine(line) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("{")) {
      return;
    }
    let event;
    try {
      event = JSON.parse(trimmed);
    } catch {
      return;
    }
    if (isDict10(event)) {
      this.feedEvent(event);
    }
  }
  feedEvent(event) {
    this.sawEvent = true;
    const eventType = event.type;
    const subtype = event.subtype;
    const timestamp = eventTimestamp(event);
    const sessionId = firstTruthy2(event.session_id, event.sessionId, event.thread_id);
    if (typeof sessionId === "string") {
      this.sessionId = sessionId;
    }
    if (eventType === "thread.started") {
      this.lastEvent = "thread.started";
      if (typeof event.thread_id === "string") {
        this.sessionId = event.thread_id;
      }
      return;
    }
    if (eventType === "session") {
      this.lastEvent = "session";
      if (typeof event.sessionId === "string" && event.sessionId.trim()) {
        this.sessionId = event.sessionId.trim();
      }
      this.addStep(
        "system",
        "Session started",
        "completed",
        firstTruthy2(event.cwd, event.model, ""),
        timestamp
      );
      return;
    }
    if (eventType === "status") {
      const phase = toStr(event.phase).trim().toLowerCase();
      this.lastEvent = `status:${phase || "unknown"}`;
      if (phase === "turn_start") {
        this.addStep(
          "turn",
          `Turn ${toStr(event.turn) || "?"} started`,
          "in_progress",
          "",
          timestamp
        );
      } else if (phase === "step_start") {
        const detail = [event.turn, event.step].filter((value) => value !== null && value !== void 0 && value !== "").join(".");
        this.addStep(
          "step",
          `Step ${toStr(event.step) || "?"} started`,
          "in_progress",
          detail ? `turn ${detail}` : "",
          timestamp
        );
      } else if (phase === "step_end") {
        this.addStep("step", "Step completed", "completed", "", timestamp);
      } else if (phase === "turn_end") {
        const reason = toStr(firstTruthy2(isDict10(event.reason) ? event.reason.kind : null)).toLowerCase();
        const failed = Boolean(reason) && !["completed", "success", "ok"].includes(reason);
        this.addStep(
          failed ? "error" : "turn",
          failed ? "Turn failed" : "Turn completed",
          failed ? "failed" : "completed",
          failed ? reason : "",
          timestamp
        );
      } else {
        this.addStep("status", pyTitle(phase || "Status"), "completed", "", timestamp);
      }
      return;
    }
    if (eventType === "thinking") {
      this.lastEvent = "thinking";
      const thinking = firstTruthy2(event.text, event.thinking, "");
      this.addStep("thinking", "Thinking", "completed", thinking, timestamp);
      return;
    }
    if (eventType === "tool_call") {
      const toolName = toStr(firstTruthy2(event.tool, event.name, "tool"));
      const toolId = String(firstTruthy2(event.callId, event.call_id, event.id, ""));
      const toolInput = event.input;
      const target = toolTarget(toolInput);
      const label = `Tool: ${toolName}${target ? ` (${target})` : ""}`;
      this.lastEvent = "tool_call";
      let step = toolId ? this.toolSteps.get(toolId) : void 0;
      if (!step) {
        step = this.addStep("tool_use", label, "in_progress", toolInput, timestamp);
        if (toolId) {
          this.toolSteps.set(toolId, step);
          this.toolDetails.set(toolId, clip(pyString(toolInput)));
        }
      } else {
        this.updateStep(step, { detail: toolInput, timestamp });
        step.label = oneLine2(label, DETAIL_LIMIT);
      }
      return;
    }
    if (eventType === "tool_result") {
      const toolId = String(firstTruthy2(event.callId, event.call_id, event.id, ""));
      const resultText = firstTruthy2(event.result, event.text, event.output, "");
      const resultStatus = toStr(event.status).trim().toLowerCase();
      const failed = resultStatus !== "" && !["completed", "success", "ok"].includes(resultStatus) || Boolean(event.isError) || Boolean(event.is_error) || Boolean(event.error) || /\[exit code:\s*[1-9]\d*\]/i.test(pyString(resultText));
      this.lastEvent = "tool_result";
      const status = failed ? "failed" : "completed";
      const step = toolId ? this.toolSteps.get(toolId) : void 0;
      if (step) {
        const prefix = toolId ? this.toolDetails.get(toolId) ?? "" : "";
        const combined = prefix ? `${prefix} | result: ${pyString(resultText)}` : resultText;
        this.updateStep(step, { status, detail: combined, timestamp });
      } else {
        this.addStep("tool_result", "Tool result", status, resultText, timestamp);
      }
      return;
    }
    if (eventType === "text") {
      const text2 = toStr(event.text);
      this.lastEvent = "text";
      if (text2.trim()) {
        this.lastText = text2;
      }
      this.addStep("text", "Assistant message", "completed", text2, timestamp);
      return;
    }
    if (eventType === "final") {
      this.lastEvent = "final";
      const reason = toStr(firstTruthy2(isDict10(event.reason) ? event.reason.kind : null)).toLowerCase();
      this.isError = Boolean(reason) && !["completed", "success", "ok"].includes(reason);
      const text2 = toStr(firstTruthy2(event.text, event.result, ""));
      if (text2.trim()) {
        this.lastText = text2;
      }
      this.addStep(
        "result",
        "Final result",
        this.isError ? "failed" : "completed",
        text2 || reason,
        timestamp
      );
      return;
    }
    if (eventType === "turn.started") {
      this.lastEvent = "turn.started";
      this.addStep("turn", "Turn started", "in_progress", "", timestamp);
      return;
    }
    if (eventType === "item.started" || eventType === "item.completed") {
      const item = event.item;
      if (!isDict10(item)) {
        return;
      }
      const itemType = toStr(firstTruthy2(item.type, "item"));
      this.lastEvent = `${eventType}:${itemType}`;
      const itemId = toStr(item.id);
      const status = itemStatus(String(eventType), item);
      const [kind, label, detail] = codexItemFields(item, status);
      let step = itemId ? this.codexItems.get(itemId) : void 0;
      if (!step) {
        step = this.addStep(kind, label, status, detail, timestamp);
        if (itemId) {
          this.codexItems.set(itemId, step);
        }
      } else {
        this.updateStep(step, { status, detail, timestamp });
        step.kind = kind;
        step.label = oneLine2(label, DETAIL_LIMIT);
      }
      if (itemType === "agent_message") {
        const text2 = firstTruthy2(item.text, item.message);
        if (typeof text2 === "string" && text2.trim()) {
          this.lastText = text2;
        }
      }
      if (status === "failed") {
        void firstTruthy2(item.error, item.message);
      }
      return;
    }
    if (eventType === "turn.completed") {
      this.lastEvent = "turn.completed";
      this.addStep("turn", "Turn completed", "completed", "", timestamp);
      return;
    }
    if (eventType === "turn.failed") {
      this.lastEvent = "turn.failed";
      this.isError = true;
      let error = event.error;
      if (isDict10(error)) {
        error = firstTruthy2(error.message, error);
      }
      if (error) {
        this.lastText = pyString(error);
      }
      this.addStep("error", "Turn failed", "failed", error || "Turn failed", timestamp);
      return;
    }
    if (eventType === "error") {
      this.lastEvent = "error";
      this.isError = true;
      let error = event.error;
      if (isDict10(error)) {
        error = firstTruthy2(error.message, error);
      }
      const message = firstTruthy2(error, event.message, "Error");
      if (typeof message === "string") {
        this.lastText = message;
      }
      this.addStep("error", "Error", "failed", message, timestamp);
      return;
    }
    if (eventType === "system") {
      this.lastEvent = subtype ? `system:${subtype}` : "system";
      if (subtype === "init") {
        const detail = firstTruthy2(event.model, event.cwd, "");
        this.addStep("system", "Session initialized", "completed", detail, timestamp);
      }
      return;
    }
    if (eventType === "assistant") {
      const message = event.message;
      const content = isDict10(message) ? message.content : event.content;
      const blocks = Array.isArray(content) ? content : content !== null && content !== void 0 ? [content] : [];
      blocks.forEach((block, position) => {
        if (!isDict10(block)) {
          if (typeof block === "string" && block.trim()) {
            this.lastEvent = "assistant:text";
            this.lastText = block;
            this.addStep("text", "Assistant message", "completed", block, timestamp);
          }
          return;
        }
        const blockType = toStr(firstTruthy2(block.type, "text"));
        const blockId = toStr(block.id);
        if (blockType === "thinking") {
          const text2 = firstTruthy2(block.thinking, block.text, "");
          this.lastEvent = "assistant:thinking";
          this.addStep("thinking", "Thinking", "completed", text2, timestamp);
        } else if (blockType === "tool_use") {
          const toolName = toStr(firstTruthy2(block.name, "tool"));
          const toolId = String(
            firstTruthy2(block.id, blockId, `claude-tool-${this.stepsTotal}-${position}`)
          );
          const toolInput = block.input;
          const target = toolTarget(toolInput);
          const label = `Tool: ${toolName}${target ? ` (${target})` : ""}`;
          const detail = toolInput;
          let step = this.toolSteps.get(toolId);
          if (!step) {
            step = this.addStep("tool_use", label, "in_progress", detail, timestamp);
            this.toolSteps.set(toolId, step);
            this.toolDetails.set(toolId, clip(pyString(detail)));
          } else {
            this.updateStep(step, { detail, timestamp });
            step.label = oneLine2(label, DETAIL_LIMIT);
          }
          this.lastEvent = "assistant:tool_use";
        } else if (blockType === "text") {
          const text2 = toStr(block.text);
          this.lastEvent = "assistant:text";
          if (text2.trim()) {
            this.lastText = text2;
          }
          this.addStep("text", "Assistant message", "completed", text2, timestamp);
        } else {
          this.lastEvent = `assistant:${blockType}`;
          this.addStep(blockType, oneLine2(pyTitle(blockType.replace(/_/g, " "))), "completed", block, timestamp);
        }
      });
      return;
    }
    if (eventType === "user") {
      const message = event.message;
      const content = isDict10(message) ? message.content : event.content;
      const blocks = Array.isArray(content) ? content : content !== null && content !== void 0 ? [content] : [];
      for (const block of blocks) {
        if (!isDict10(block) || block.type !== "tool_result") {
          continue;
        }
        const toolUseId = toStr(block.tool_use_id);
        const isError = Boolean(block.is_error);
        const resultText = block.content;
        const status = isError ? "failed" : "completed";
        const step = this.toolSteps.get(toolUseId);
        if (step) {
          const prefix = this.toolDetails.get(toolUseId) ?? "";
          const combined = prefix ? `${prefix} | result: ${pyString(resultText)}` : resultText;
          this.updateStep(step, { status, detail: combined, timestamp });
        } else {
          this.addStep("tool_result", "Tool result", status, resultText, timestamp);
        }
        this.lastEvent = "user:tool_result";
      }
      return;
    }
    if (eventType === "result" || typeof event.result === "string" && eventType !== "item.started" && eventType !== "item.completed") {
      this.lastEvent = "result";
      const resultText = event.result;
      if (typeof resultText === "string") {
        this.lastText = resultText;
      }
      this.isError = Boolean(event.is_error) || ["error", "error_during_execution", "error_max_turns"].includes(toStr(subtype));
      const status = this.isError ? "failed" : "completed";
      let detail = typeof resultText === "string" ? resultText : event.error;
      if (!detail) {
        const errors = event.errors;
        detail = errors ? pyString(errors) : "";
      }
      this.addStep("result", "Result", status, detail, timestamp);
      return;
    }
    if (typeof eventType === "string") {
      this.lastEvent = eventType;
    }
  }
  snapshot() {
    const steps = this.steps.map((step) => ({ ...step }));
    const currentStep = steps.length ? steps[steps.length - 1].label : null;
    return {
      steps,
      steps_total: this.stepsTotal,
      current_step: currentStep,
      session_id: this.sessionId,
      last_event: this.lastEvent,
      last_text: this.lastText,
      is_error: this.isError
    };
  }
};
function parseText(raw) {
  const tracker = new StreamTracker();
  const stripped = raw.trim();
  if (!stripped) {
    return tracker.snapshot();
  }
  let whole;
  let parsedWhole = true;
  try {
    whole = JSON.parse(stripped);
  } catch {
    parsedWhole = false;
    for (const line of stripped.split(/\r?\n/)) {
      tracker.feedLine(line);
    }
  }
  if (parsedWhole) {
    if (Array.isArray(whole)) {
      for (const event of whole) {
        if (isDict10(event)) {
          tracker.feedEvent(event);
        }
      }
    } else if (isDict10(whole)) {
      tracker.feedEvent(whole);
    }
  }
  if (!tracker.sawEvent) {
    tracker.lastText = stripped;
  }
  return tracker.snapshot();
}
var SNAPSHOT_CACHE = /* @__PURE__ */ new Map();
var SNAPSHOT_CACHE_LIMIT = 512;
function cloneSnapshot(snapshot) {
  return { ...snapshot, steps: snapshot.steps.map((step) => ({ ...step })) };
}
function parseStdout(stdoutPath, executor) {
  void executor;
  const signature = fileStatSig(stdoutPath);
  if (!signature) {
    return new StreamTracker().snapshot();
  }
  const cached = SNAPSHOT_CACHE.get(stdoutPath);
  if (cached && cached.size === signature.size && cached.mtimeNs === signature.mtimeNs) {
    return cloneSnapshot(cached.value);
  }
  let raw;
  try {
    raw = fs17.readFileSync(stdoutPath, "utf8");
  } catch {
    return new StreamTracker().snapshot();
  }
  const snapshot = parseText(raw);
  if (SNAPSHOT_CACHE.size >= SNAPSHOT_CACHE_LIMIT) {
    const oldest = SNAPSHOT_CACHE.keys().next();
    if (!oldest.done) {
      SNAPSHOT_CACHE.delete(oldest.value);
    }
  }
  SNAPSHOT_CACHE.set(stdoutPath, {
    size: signature.size,
    mtimeNs: signature.mtimeNs,
    value: snapshot
  });
  return cloneSnapshot(snapshot);
}
var ORB_THINKING_STAGES = /* @__PURE__ */ new Set(["explore", "plan", "thinking", "searching", "reading"]);
var ORB_VERIFYING_STAGES = /* @__PURE__ */ new Set(["verify", "review", "testing"]);
var ORB_QUEUED_STATUSES = /* @__PURE__ */ new Set(["pending", "queued", "starting", "created"]);
var ORB_FAILED_STATUSES = /* @__PURE__ */ new Set([
  "failed",
  "error",
  "timed_out",
  "timeout",
  "interrupted",
  "canceled",
  "cancelled",
  "blocked"
]);
var ORB_SEARCH_STAGES = /* @__PURE__ */ new Set(["searching", "reading", "explore"]);
function vendor(executor) {
  const normalized = toStr(executor).trim().toLowerCase();
  if (normalized === "dsh" || normalized === "deepseek") return "deepseek";
  if (normalized === "claude") return "anthropic";
  if (normalized === "codex") return "openai";
  if (normalized === "agy" || normalized === "gemini") return "google";
  return "other";
}
function modelProvider(resolvedModel, vendorName = "other") {
  const model = toStr(resolvedModel).trim().toLowerCase();
  if (model.includes("deepseek")) return "deepseek";
  if (model.includes("claude")) return "anthropic";
  if (["gpt", "o1", "o3", "o4", "codex"].some((marker) => model.includes(marker))) return "openai";
  if (model.includes("gemini")) return "google";
  return vendorName;
}
function orbState(status, options = {}) {
  const normalized = toStr(status).trim().toLowerCase().replace(/-/g, "_");
  const { idleState: idleState2 = null, stage = null, phase = null, role = null, loopHealth = null } = options;
  if (loopHealth === "tripped") {
    return "failed";
  }
  if (normalized === "completed") {
    return "completed";
  }
  if (ORB_FAILED_STATUSES.has(normalized)) {
    return "failed";
  }
  if (ORB_QUEUED_STATUSES.has(normalized)) {
    return "queued";
  }
  if (normalized !== "running") {
    return "queued";
  }
  if (loopHealth === "warning") {
    return "slow_warn";
  }
  if (idleState2 === "warn") {
    return "slow_warn";
  }
  if (idleState2 === "stalled") {
    return "stalled";
  }
  const markers = /* @__PURE__ */ new Set([toStr(stage).trim().toLowerCase(), toStr(phase).trim().toLowerCase()]);
  const normalizedRole = toStr(role).trim().toLowerCase();
  if (hasIntersection(markers, ORB_THINKING_STAGES) || normalizedRole === "explorer") {
    return "thinking";
  }
  if (hasIntersection(markers, ORB_VERIFYING_STAGES) || normalizedRole === "reviewer" || normalizedRole === "tester") {
    return "verifying";
  }
  return "executing";
}
function hasIntersection(left, right) {
  for (const value of left) {
    if (right.has(value)) {
      return true;
    }
  }
  return false;
}
function durationLabel(seconds) {
  const total = Math.trunc(Math.max(0, Number(seconds ?? 0)));
  if (total >= 3600) return `${Math.floor(total / 3600)}h`;
  if (total >= 60) return `${Math.floor(total / 60)}m`;
  return `${total}s`;
}
function orbStatusText(state, options = {}) {
  const { status = null, idleSec = null, stage = null, phase = null, loopHealth = null } = options;
  if (loopHealth === "tripped") {
    return "\u5FAA\u73AF\u7194\u65AD";
  }
  if (state === "queued") {
    return "Queued";
  }
  if (state === "slow_warn") {
    if (loopHealth === "warning") {
      return "\u5FAA\u73AF\u9884\u8B66";
    }
    return `Slow \xB7 ${durationLabel(idleSec)}`;
  }
  if (state === "stalled") {
    return `Stalled \xB7 ${durationLabel(idleSec)}`;
  }
  if (state === "thinking") {
    const markers = /* @__PURE__ */ new Set([toStr(stage).trim().toLowerCase(), toStr(phase).trim().toLowerCase()]);
    if (hasIntersection(markers, ORB_SEARCH_STAGES)) {
      return "Searching...";
    }
    return "Reasoning...";
  }
  if (state === "verifying") {
    return "Verifying...";
  }
  if (state === "executing") {
    return "Editing...";
  }
  if (state === "completed") {
    return "Done";
  }
  const normalized = toStr(status).trim().toLowerCase().replace(/-/g, "_");
  if (normalized === "timed_out" || normalized === "timeout") {
    return "Timed Out";
  }
  if (normalized === "canceled" || normalized === "cancelled") {
    return "Canceled";
  }
  if (normalized === "interrupted") {
    return "Interrupted";
  }
  return "Failed";
}

// src/limits.ts
var WALL_TIMEOUT_DEFAULT_SEC = 14400;
var WALL_TIMEOUT_MIN_SEC = 30;
var WALL_TIMEOUT_MAX_SEC = 86400;
var IDLE_TIMEOUT_DEFAULT_SEC = 1080;
var IDLE_TIMEOUT_MIN_SEC = 60;
var IDLE_TIMEOUT_MAX_SEC = 7200;
var LOOP_MAX_CONSECUTIVE_ERRORS_DEFAULT = 12;
var LOOP_MAX_CONSECUTIVE_ERRORS_MAX = 100;
var LOOP_MAX_TURNS_DEFAULT = 0;
var LOOP_MAX_TURNS_MAX = 1e3;
function coerceInt(value, message) {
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
function normalizeMaxConsecutiveErrors(value) {
  if (value === null || value === void 0) {
    return LOOP_MAX_CONSECUTIVE_ERRORS_DEFAULT;
  }
  const count = coerceInt(value, "max_consecutive_errors must be an integer.");
  return Math.max(0, Math.min(count, LOOP_MAX_CONSECUTIVE_ERRORS_MAX));
}
function normalizeMaxTurns(value) {
  if (value === null || value === void 0) {
    return LOOP_MAX_TURNS_DEFAULT;
  }
  const turns = coerceInt(value, "max_turns must be an integer.");
  return Math.max(0, Math.min(turns, LOOP_MAX_TURNS_MAX));
}
function normalizeAllowedPaths(value) {
  if (value === null || value === void 0) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw new Error("allowed_paths must be a list of repo-relative path prefixes.");
  }
  const paths = [];
  for (const item of value) {
    if (typeof item !== "string" || !item.trim()) {
      continue;
    }
    let cleaned = item.trim().replace(/\\/g, "/");
    while (cleaned.startsWith("./")) {
      cleaned = cleaned.slice(2);
    }
    cleaned = cleaned.replace(/^\/+|\/+$/g, "");
    if (cleaned && !paths.includes(cleaned)) {
      paths.push(cleaned);
    }
  }
  return paths;
}

// src/wake_anchor.ts
import * as fs18 from "node:fs";
import * as os7 from "node:os";
import * as path16 from "node:path";
var CACHE_LIMIT = 128;
var CACHE2 = /* @__PURE__ */ new Map();
function antigravityDataDir() {
  return path16.join(os7.homedir(), ".gemini", "antigravity");
}
function wakeTranscriptPath(conversationId, appDataDir = antigravityDataDir()) {
  return path16.join(
    appDataDir,
    "brain",
    conversationId,
    ".system_generated",
    "logs",
    "transcript.jsonl"
  );
}
function asRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value : null;
}
function stepTimestamp(raw) {
  for (const key of ["created_at", "createdAt", "timestamp", "time"]) {
    const value = raw[key];
    if (typeof value === "number" && Number.isFinite(value)) {
      return value > 1e10 ? value / 1e3 : value;
    }
    if (typeof value === "string" && value.trim()) {
      const parsed = parseIsoTimestamp(value);
      if (parsed !== null) {
        return parsed;
      }
    }
  }
  return null;
}
function stepType(raw) {
  const value = raw.type ?? raw.step_type ?? raw.stepType;
  return typeof value === "string" ? value.trim().toUpperCase() : "";
}
function countAnchor(lines) {
  let userTurns = 0;
  let lastUserTs = null;
  let stepCount = 0;
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      continue;
    }
    const raw = asRecord(parsed);
    if (!raw) continue;
    stepCount += 1;
    if (stepType(raw) !== "USER_INPUT") continue;
    userTurns += 1;
    const stamp = stepTimestamp(raw);
    if (stamp !== null && (lastUserTs === null || stamp > lastUserTs)) {
      lastUserTs = stamp;
    }
  }
  return { user_turns: userTurns, last_user_ts: lastUserTs, step_count: stepCount };
}
function readWakeAnchor(conversationId, options = {}) {
  const id = typeof conversationId === "string" ? conversationId.trim() : "";
  if (!id) {
    return null;
  }
  const nowSec2 = options.nowSec ?? Date.now() / 1e3;
  const target = options.transcriptPath ?? wakeTranscriptPath(id, options.appDataDir ?? antigravityDataDir());
  let size = 0;
  let mtimeMs = 0;
  try {
    const stat = fs18.statSync(target);
    size = stat.size;
    mtimeMs = stat.mtimeMs;
  } catch {
    return null;
  }
  const cacheEnabled = options.cache !== false;
  if (cacheEnabled) {
    const cached = CACHE2.get(target);
    if (cached && cached.size === size && cached.mtimeMs === mtimeMs) {
      return { ...cached.anchor, captured_at: nowSec2 };
    }
  }
  let lines;
  try {
    lines = fs18.readFileSync(target, "utf8").split(/\r?\n/);
  } catch {
    return null;
  }
  const counts = countAnchor(lines);
  const anchor = { ...counts, captured_at: nowSec2, reliable: true };
  if (cacheEnabled) {
    if (CACHE2.size >= CACHE_LIMIT) {
      const oldest = CACHE2.keys().next();
      if (!oldest.done) CACHE2.delete(oldest.value);
    }
    CACHE2.set(target, { size, mtimeMs, anchor });
  }
  return { ...anchor };
}
function wakeAnchorAdvanced(baseline, current) {
  if (!baseline || !current) {
    return false;
  }
  if (baseline.reliable === false || current.reliable === false) {
    return false;
  }
  const baselineTurns = Number(baseline.user_turns) || 0;
  const currentTurns = Number(current.user_turns) || 0;
  if (currentTurns > baselineTurns) {
    return true;
  }
  const baselineTs = typeof baseline.last_user_ts === "number" && Number.isFinite(baseline.last_user_ts) ? baseline.last_user_ts : null;
  const currentTs = typeof current.last_user_ts === "number" && Number.isFinite(current.last_user_ts) ? current.last_user_ts : null;
  if (baselineTs !== null && currentTs !== null && currentTs > baselineTs + 1e-3) {
    return true;
  }
  return false;
}

// src/jobs.ts
var VALID_EXECUTORS = ["dsh", "claude", "codex"];
var VALID_ROLES = ["explorer", "implementer", "reviewer", "tester"];
var VALID_MODES = ["read_only", "workspace_write"];
var VALID_PHASES = ["explore", "plan", "execute", "review", "verify", "other"];
var VALID_DELEGATION_GRANULARITIES = ["coarse", "balanced", "fine"];
var EXECUTOR_SET2 = new Set(VALID_EXECUTORS);
var ROLE_SET = new Set(VALID_ROLES);
var MODE_SET = new Set(VALID_MODES);
var PHASE_SET = new Set(VALID_PHASES);
var TERMINAL_RESOLVABLE_STATUSES = /* @__PURE__ */ new Set([
  "failed",
  "timed_out",
  "timeout",
  "interrupted",
  "canceled",
  "cancelled"
]);
var ALL_PROJECTS_ROOT = "__all__";
var ALL_PROJECTS_NAME = "\u5168\u90E8\u9879\u76EE";
var ALL_BATCHES = "__all__";
var ROLE_TITLES = {
  explorer: "\u4EE3\u7801\u63A2\u7D22",
  implementer: "\u5B9E\u73B0\u4EFB\u52A1",
  reviewer: "\u4EE3\u7801\u5BA1\u6821",
  tester: "\u9A8C\u8BC1\u4EFB\u52A1"
};
var IDLE_POLL_INTERVAL_SEC = 1;
var OUTPUT_HEARTBEAT_INTERVAL_SEC = 15;
var IDLE_STATE_WARN_SEC = 180;
var IDLE_STATE_STALL_SEC = 900;
var ORPHAN_LOG_SETTLE_SEC = 3;
var LOOP_CHECK_INTERVAL_SEC = 10;
var BLOCKED_ROOTS = ["/", "/System", "/usr", "/bin", "/sbin", "/etc", "/var", "/Library", "/Applications"];
var ROLE_PREAMBLES = {
  explorer: "[Role: Read-Only Codebase Explorer]\nInspect the codebase and answer concisely. Cite exact file paths, symbol names, and line numbers where relevant. Keep your final summary under 400 words. Do not edit files.",
  reviewer: "[Role: Independent Code Reviewer]\nReview the specified code or changes critically for bugs, edge cases, security risks, and missing tests. Cite exact files/lines and prioritize findings by severity.",
  tester: "[Role: Test & Verification Engineer]\nWrite or run tests and verification checks. Report exact commands executed and pass/fail counts concisely.",
  implementer: "[Role: Focused Implementer]\nComplete the requested implementation cleanly, run relevant verification tests, and end with a concise summary of changed files and test results."
};
var SIGNAL_NUMBERS = {
  SIGHUP: 1,
  SIGINT: 2,
  SIGQUIT: 3,
  SIGKILL: 9,
  SIGPIPE: 13,
  SIGALRM: 14,
  SIGUSR1: 10,
  SIGUSR2: 12,
  SIGTERM: 15
};
function isDict11(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function delayMs(ms) {
  return new Promise((resolve8) => setTimeout(resolve8, ms));
}
function expandUser2(value) {
  if (value === "~") {
    return os8.homedir();
  }
  if (value.startsWith("~/")) {
    return path17.join(os8.homedir(), value.slice(2));
  }
  return value;
}
function cpLength(text2) {
  return Array.from(text2).length;
}
function cpSlice(text2, start, end) {
  return Array.from(text2).slice(start, end).join("");
}
var FLOAT_RE = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
var UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
var CONVERSATION_BINDING_TTL_SEC = 2 * 60 * 60;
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
function isoNow(epochSeconds) {
  return new Date(Math.floor(epochSeconds * 1e3)).toISOString().replace(/\.\d{3}Z$/, "+00:00");
}
function signalNumber(signal) {
  if (!signal) {
    return null;
  }
  return SIGNAL_NUMBERS[signal] ?? null;
}
function toReturnCode(code, signal) {
  if (code !== null && code !== void 0) {
    return code;
  }
  const number = signalNumber(signal);
  return number === null ? -1 : -number;
}
function ensureStateDir(stateDir) {
  try {
    fs19.mkdirSync(stateDir, { recursive: true });
    const marker = path17.join(stateDir, ".package-id");
    let current = null;
    try {
      current = fs19.readFileSync(marker, "utf8").trim();
    } catch {
      current = null;
    }
    if (current !== PACKAGE_ID) {
      fs19.writeFileSync(marker, `${PACKAGE_ID}
`, "utf8");
    }
  } catch {
  }
  return stateDir;
}
function resolveStateDir2(env = process.env) {
  for (const key of ["PLUGIN_DATA", "GEMINIRON_STATE_DIR"]) {
    const value = env[key];
    if (value && !value.includes("${")) {
      return safeRealpath(expandUser2(value));
    }
  }
  return canonicalDefaultStateDir();
}
function normalizeDelegationGranularity(value) {
  return normalizeGranularity(value);
}
function getDelegationGranularity(stateDir, options = {}) {
  return resolveGranularity(stateDir, {
    pluginRoot: options.pluginRoot ?? PLUGIN_ROOT,
    env: options.env ?? process.env
  });
}
function resolveDefaultExecutorSafe2(pluginRoot = PLUGIN_ROOT, stateDir, env = process.env) {
  return resolveDefaultExecutorSafe(pluginRoot, stateDir, env);
}
function resolveDefaultExecutor2(pluginRoot = PLUGIN_ROOT, stateDir, env = process.env) {
  return resolveDefaultExecutor(pluginRoot, stateDir, env);
}
function validateCwd(cwdStr) {
  if (!cwdStr || typeof cwdStr !== "string") {
    throw new Error("cwd must be a non-empty directory path.");
  }
  const resolved = safeRealpath(expandUser2(cwdStr));
  let stat;
  try {
    stat = fs19.statSync(resolved);
  } catch {
    throw new Error(`cwd does not exist or is not a directory: ${resolved}`);
  }
  if (!stat.isDirectory()) {
    throw new Error(`cwd does not exist or is not a directory: ${resolved}`);
  }
  const blocked = new Set(BLOCKED_ROOTS.map((root) => safeRealpath(root)));
  const home = safeRealpath(os8.homedir());
  if (blocked.has(resolved) || resolved === home) {
    throw new Error(`Refusing to run executor directly in protected root directory: ${resolved}`);
  }
  return resolved;
}
function gitCommonRepoRoot(cwd) {
  let result;
  try {
    result = spawnSync6("git", ["rev-parse", "--git-common-dir"], {
      cwd,
      encoding: "utf8",
      timeout: 1e4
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
  let common = expandUser2(raw);
  if (!path17.isAbsolute(common)) {
    common = path17.join(cwd, common);
  }
  try {
    common = safeRealpath(common);
  } catch {
    return null;
  }
  if (path17.basename(common) === ".git") {
    try {
      if (fs19.statSync(common).isDirectory()) {
        return path17.dirname(common);
      }
    } catch {
      return null;
    }
  }
  return null;
}
function resolveProjectIdentity(cwdPath, worktreeInput) {
  const worktree = isDict11(worktreeInput) ? worktreeInput : {};
  for (const key of ["repo_root", "repository_root"]) {
    const candidate = worktree[key];
    if (typeof candidate === "string" && candidate.trim()) {
      const root2 = safeRealpath(expandUser2(candidate));
      return [root2, path17.basename(root2) || root2];
    }
  }
  const cwdText = cwdPath === null || cwdPath === void 0 ? "" : String(cwdPath).trim();
  const raw = cwdText ? expandUser2(cwdText) : process.cwd();
  if (cwdText && fs19.existsSync(raw)) {
    let top = null;
    try {
      top = getRepoRoot(raw);
    } catch {
      top = null;
    }
    if (top !== null) {
      const normalized = gitCommonRepoRoot(top);
      const rootPath = normalized ?? top;
      const root2 = safeRealpath(expandUser2(rootPath));
      return [root2, path17.basename(root2) || root2];
    }
  }
  for (const key of ["repo_root", "repository_root", "original_cwd"]) {
    const candidate = worktree[key];
    if (typeof candidate === "string" && candidate.trim()) {
      const root2 = safeRealpath(expandUser2(candidate));
      return [root2, path17.basename(root2) || root2];
    }
  }
  const root = safeRealpath(raw);
  return [root, path17.basename(root) || root];
}
function inferMode(role, mode) {
  if (mode) {
    if (!MODE_SET.has(mode)) {
      throw new Error(`Invalid mode '${mode}'. Expected one of ${JSON.stringify(VALID_MODES)}.`);
    }
    return mode;
  }
  return role === "explorer" || role === "reviewer" ? "read_only" : "workspace_write";
}
function buildCliCommand(executor, prompt, effectiveCwd, mode, lastMsgPath, model, resumeSessionId, isGit = true, worktreePath, env = process.env) {
  if (executor === "dsh") {
    const dshBin = resolveDshBin({ env });
    if (!dshBin) {
      throw new Error(missingExecutorMessage("dsh"));
    }
    const profile = resolveDshProfile({ env });
    const cmd = [dshBin, "--profile", profile];
    if (model) {
      const patchPath = path17.join(path17.dirname(lastMsgPath), "dsh-model-patch.yml");
      if (writeDshModelPatch(patchPath, model)) {
        cmd.push("--patch", patchPath);
      }
    }
    const extraPatch = resolveDshPatch({ env });
    if (extraPatch) {
      cmd.push("--patch", extraPatch);
    }
    cmd.push(
      "--json",
      "--permission-mode",
      mode === "read_only" ? "read-only" : "workspace-write",
      "--approval-policy",
      "never"
    );
    if (resumeSessionId) {
      cmd.push("--session-id", resumeSessionId);
    }
    if (mode === "workspace_write") {
      const addDirs = /* @__PURE__ */ new Set();
      const common = resolveGitCommonDir(effectiveCwd);
      if (common) {
        addDirs.add(common);
      }
      if (worktreePath && worktreePath !== effectiveCwd) {
        try {
          if (fs19.existsSync(worktreePath)) {
            addDirs.add(fs19.realpathSync(worktreePath));
          }
        } catch {
        }
      }
      for (const dir of addDirs) {
        cmd.push("--add-dir", dir);
      }
    }
    cmd.push("-");
    return [cmd, prompt];
  }
  if (executor === "claude") {
    const effectivePrompt = prompt.startsWith("-") ? `Task:
${prompt}` : prompt;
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
        "Edit,Write,MultiEdit,NotebookEdit,Bash,WebFetch,WebSearch"
      );
    } else {
      cmd.push(
        "--permission-mode",
        "acceptEdits",
        "--allowedTools",
        "Read,Edit,Write,MultiEdit,Glob,Grep,Bash",
        "--disallowedTools",
        "Bash(rm -rf /*),Bash(rm -rf ~*),Bash(git push --force*),Bash(git reset --hard*)"
      );
    }
    return [cmd, null];
  }
  if (executor === "codex") {
    const sandbox = mode === "read_only" ? "read-only" : "workspace-write";
    let cmd;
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
        lastMsgPath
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
function missingExecutorMessage(executor) {
  const label = executor === "dsh" ? "DeepSeek Harness" : executor === "claude" ? "Claude Code" : "Codex";
  const command = executor === "dsh" ? "dsh" : executor === "claude" ? "claude" : "codex";
  const install = executor === "dsh" ? "install DeepSeek Harness, or set GEMINIRON_DSH_BIN / DSH_BIN" : executor === "claude" ? "npm install -g @anthropic-ai/claude-code" : "npm install -g @openai/codex";
  return `Cannot start ${label} jobs because the \`${command}\` CLI was not found on PATH. Install it (${install}), then restart Antigravity. GeminIron's Context & Usage monitor and dashboard still work standalone without external CLIs.`;
}
function truncateText(text2, limit) {
  if (cpLength(text2) <= limit) {
    return [text2, false];
  }
  return [
    cpSlice(text2, 0, limit) + `
... [truncated ${cpLength(text2) - limit} chars; full output saved to log]`,
    true
  ];
}
var SUMMARY_READ_BYTES = 256 * 1024;
function readSummaryText(filePath, limit = 6e3) {
  const head = readTailBytes(filePath, SUMMARY_READ_BYTES);
  if (head === null) {
    return "";
  }
  if (head.truncatedFromStart > 0) {
    return `[truncated ${head.truncatedFromStart} bytes from start]
${head.text.trim()}`;
  }
  return head.text.trim().slice(0, Math.max(limit * 4, limit));
}
function extractClaudeResult(stdoutPath, lastMsgPath) {
  let raw = "";
  try {
    raw = fs19.readFileSync(stdoutPath, "utf8").trim();
  } catch {
    raw = "";
  }
  if (!raw) {
    return [null, ""];
  }
  const snapshot = parseText(raw);
  let sessionId = snapshot.session_id ?? null;
  let summary = snapshot.last_text || "";
  let whole;
  let parsedWhole = false;
  try {
    whole = JSON.parse(raw);
    parsedWhole = true;
  } catch {
    parsedWhole = false;
  }
  if (parsedWhole) {
    if (isDict11(whole)) {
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
      let event;
      try {
        event = JSON.parse(lines[i]);
      } catch {
        continue;
      }
      if (!isDict11(event)) {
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
    fs19.writeFileSync(lastMsgPath, summary, "utf8");
  }
  return [sessionId, summary];
}
function scanCodexJsonl(stdoutPath) {
  const snapshot = parseStdout(stdoutPath, "codex");
  return [
    snapshot.session_id ?? null,
    snapshot.last_event ?? null,
    snapshot.last_text ?? ""
  ];
}
function readTail(filePath, lines) {
  let content;
  try {
    content = fs19.readFileSync(filePath, "utf8");
  } catch {
    return "";
  }
  const split = content.split(/\r?\n/);
  if (split.length > 0 && split[split.length - 1] === "") {
    split.pop();
  }
  return split.slice(-lines).join("\n");
}
var LOG_LINE_CHAR_CAP = 600;
var STDOUT_TOTAL_BYTE_CAP = 8 * 1024;
var STDERR_TOTAL_BYTE_CAP = 4 * 1024;
function readBoundedTail(filePath, lines, totalByteCap) {
  const raw = readTail(filePath, lines);
  if (!raw) return { text: "", truncated: false };
  let truncated = false;
  const clipped = raw.split(/\r?\n/).map((line) => {
    if (line.length <= LOG_LINE_CHAR_CAP) return line;
    truncated = true;
    return `${line.slice(0, LOG_LINE_CHAR_CAP)}\u2026 [line truncated]`;
  });
  let text2 = clipped.join("\n");
  if (Buffer.byteLength(text2, "utf8") > totalByteCap) {
    truncated = true;
    let slice = text2.slice(-totalByteCap);
    while (Buffer.byteLength(slice, "utf8") > totalByteCap && slice.length > 0) {
      slice = slice.slice(Math.ceil(slice.length * 0.05));
    }
    text2 = `... [earlier output truncated]
${slice}`;
  }
  return { text: text2, truncated };
}
var BENIGN_SUCCESS_STDERR = [
  /codex_core::tools::router:\s*error=unsupported call:?\s*update_plan/i,
  /codex_core::tools::router:\s*error=failed to parse function arguments/i,
  /\[claude-code:unrecognized_model\]/i
];
function isBenignStderrLine(line) {
  return BENIGN_SUCCESS_STDERR.some((pattern) => pattern.test(line));
}
function filterBenignStderr(text2, succeeded) {
  if (!succeeded || !text2) return text2;
  return text2.split(/\r?\n/).filter((line) => !isBenignStderrLine(line)).join("\n").trim();
}
function fileSize(filePath) {
  try {
    return fs19.statSync(filePath).size;
  } catch {
    return 0;
  }
}
function normalizeTimeout(value) {
  if (value === null || value === void 0) {
    return WALL_TIMEOUT_DEFAULT_SEC;
  }
  const seconds = coerceInt2(value, "timeout_sec must be an integer number of seconds.");
  return Math.max(WALL_TIMEOUT_MIN_SEC, Math.min(seconds, WALL_TIMEOUT_MAX_SEC));
}
function normalizeIdleTimeout(value) {
  if (value === null || value === void 0) {
    return IDLE_TIMEOUT_DEFAULT_SEC;
  }
  const seconds = coerceInt2(value, "idle_timeout_sec must be an integer number of seconds.");
  if (seconds < 0) {
    throw new Error("idle_timeout_sec must be 0 or a positive number of seconds.");
  }
  if (seconds === 0) {
    return 0;
  }
  return Math.max(IDLE_TIMEOUT_MIN_SEC, Math.min(seconds, IDLE_TIMEOUT_MAX_SEC));
}
function coerceInt2(value, message) {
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
function idleState(status, idleSec) {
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
function vendor2(executor) {
  return vendor(executor);
}
function modelProvider2(resolvedModel, vendorName = "other") {
  return modelProvider(resolvedModel, vendorName);
}
function _orb_state(status, idle_state, stage, phase, role, loop_health) {
  return orbState(status, {
    idleState: idle_state ?? null,
    stage: stage ?? null,
    phase: phase ?? null,
    role: role ?? null,
    loopHealth: loop_health ?? null
  });
}
function _orb_status_text(orb_state, status, idle_sec, stage, phase, loop_health) {
  return orbStatusText(orb_state, {
    status: status ?? null,
    idleSec: idle_sec ?? null,
    stage: stage ?? null,
    phase: phase ?? null,
    loopHealth: loop_health ?? null
  });
}
function clipText(text2, limit) {
  const trimmed = text2.trim();
  if (cpLength(trimmed) <= limit) {
    return trimmed;
  }
  return cpSlice(trimmed, 0, Math.max(0, limit - 3)) + "...";
}
var FAILURE_DETAIL_MAX2 = 240;
function conciseFailureDetail2(value) {
  if (typeof value !== "string" || !value.trim()) {
    return null;
  }
  for (const line of value.replace(/\r/g, "").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (/^(at\s|traceback\b|file\s+"|caused by:)/i.test(trimmed)) continue;
    return clipText(trimmed.replace(/\s+/g, " "), FAILURE_DETAIL_MAX2);
  }
  return null;
}
function failureCodeFor2(status, meta, loopHealth) {
  const statusText2 = String(status ?? "").trim().toLowerCase().replace(/-/g, "_");
  const timeoutReason = String(meta.timeout_reason ?? "").trim().toLowerCase();
  const loop = String(loopHealth ?? meta.loop_health ?? "").trim().toLowerCase();
  if (statusText2 === "loop_guard" || loop === "tripped" || timeoutReason === "loop_guard") {
    return "loop_guard";
  }
  if (statusText2 === "idle_timeout" || timeoutReason === "idle_timeout") {
    return "idle_timeout";
  }
  if (statusText2 === "timed_out" || statusText2 === "timeout") {
    return timeoutReason === "idle" ? "idle_timeout" : "timed_out";
  }
  if (statusText2 === "cancelled" || statusText2 === "canceled") {
    return "cancelled";
  }
  if (["failed", "interrupted", "error"].includes(statusText2)) {
    return "failed";
  }
  return null;
}
function conciseTitleFromPrompt(prompt) {
  let text2 = prompt.replace(/^\s+/, "");
  if (text2.startsWith("[Role:")) {
    const parts = text2.split("\n\n");
    text2 = parts.length > 1 ? parts.slice(1).join("\n\n") : "";
  }
  for (const rawLine of text2.split(/\r?\n/)) {
    let line = rawLine.trim();
    if (!line || line.startsWith("[Role:")) {
      continue;
    }
    line = line.replace(/^[#>\-*0-9. \t]+/, "").replace(/`/g, "").trim();
    if (line) {
      return clipText(line, 52);
    }
  }
  return "";
}
function jobTitle(meta) {
  const explicit = meta.task_title;
  if (typeof explicit === "string" && explicit.trim()) {
    return explicit.trim();
  }
  let prompt = meta.prompt;
  if (typeof prompt !== "string" || !prompt.trim()) {
    const stdoutPath = meta.stdout_path;
    if (typeof stdoutPath === "string" && stdoutPath) {
      try {
        prompt = fs19.readFileSync(path17.join(path17.dirname(stdoutPath), "prompt.txt"), "utf8");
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
  return ROLE_TITLES[role] ?? "\u534F\u4F5C\u4EFB\u52A1";
}
var FINISHED_DIFF_TTL_MS = 6e4;
var RUNNING_DIFF_TTL_MS = 5e3;
function safeDiffSummary(cwd, includeDiff = false, maxLines = 250, cacheTtlMs = 0) {
  if (!fs19.existsSync(cwd)) {
    return {
      is_git_repo: false,
      changed_files: [],
      changed_files_total: 0,
      diff_stat: "",
      message: "Working directory no longer exists"
    };
  }
  return getDiffSummary(cwd, includeDiff, maxLines, cacheTtlMs);
}
function resolvedTelemetry(meta, stdoutPath) {
  const analysis = analyzeStdout(stdoutPath, meta.executor ?? null);
  if (analysis.telemetry.has_data === true || !isDict11(meta.telemetry)) {
    return { ...analysis.telemetry };
  }
  return { ...meta.telemetry };
}
function workspaceBaselineTree(meta) {
  const baseline = isDict11(meta.workspace_baseline) ? meta.workspace_baseline : null;
  const tree = typeof baseline?.tree === "string" ? baseline.tree.trim() : "";
  return tree || null;
}
function normalizeFinalDiffSummary(value) {
  if (!isDict11(value)) {
    return null;
  }
  const changedFiles = Array.isArray(value.changed_files) ? value.changed_files.map((item) => String(item)) : [];
  const stats = Array.isArray(value.changed_file_stats) ? value.changed_file_stats.filter(isDict11).map((item) => ({
    path: String(item.path ?? ""),
    additions: Math.max(0, Math.trunc(Number(item.additions) || 0)),
    deletions: Math.max(0, Math.trunc(Number(item.deletions) || 0))
  })).filter((item) => item.path) : [];
  return {
    is_git_repo: true,
    changed_files: changedFiles,
    changed_files_total: Number.isFinite(Number(value.changed_files_total)) && Number(value.changed_files_total) >= 0 ? Math.trunc(Number(value.changed_files_total)) : changedFiles.length,
    changed_file_stats: stats,
    insertions: Math.max(0, Math.trunc(Number(value.insertions) || 0)),
    deletions: Math.max(0, Math.trunc(Number(value.deletions) || 0)),
    diff_stat: typeof value.diff_stat === "string" ? value.diff_stat : "",
    baseline_tree: typeof value.baseline_tree === "string" ? value.baseline_tree : void 0,
    end_tree: typeof value.end_tree === "string" ? value.end_tree : void 0,
    captured_at: Number.isFinite(Number(value.captured_at)) ? Number(value.captured_at) : null
  };
}
function diffSummaryForMeta(meta, status, includeDiff = false, maxLines = 250, cacheTtlMs = 0) {
  const terminal = status !== "" && status !== "running";
  if (terminal) {
    const frozen = normalizeFinalDiffSummary(meta.final_diff_summary);
    if (frozen !== null) {
      if (includeDiff) {
        const cwd2 = String(meta.effective_cwd ?? "");
        const baseline2 = typeof frozen.baseline_tree === "string" && frozen.baseline_tree || workspaceBaselineTree(meta);
        const frozenEndTree = typeof frozen.end_tree === "string" && frozen.end_tree ? frozen.end_tree : null;
        let incremental = null;
        if (baseline2 && frozenEndTree && fs19.existsSync(cwd2)) {
          incremental = getTreeRangeDiffSummary(
            cwd2,
            baseline2,
            frozenEndTree,
            true,
            maxLines
          );
        } else if (baseline2 && fs19.existsSync(cwd2)) {
          incremental = getIncrementalDiffSummary(
            cwd2,
            baseline2,
            true,
            maxLines,
            0
          );
        }
        if (incremental !== null) {
          frozen.diff = incremental.diff;
          frozen.diff_truncated = incremental.diff_truncated;
          frozen.end_tree = incremental.end_tree;
        }
      }
      return frozen;
    }
  }
  const cwd = String(meta.effective_cwd ?? "");
  const baseline = workspaceBaselineTree(meta);
  if (baseline !== null && fs19.existsSync(cwd)) {
    const incremental = getIncrementalDiffSummary(
      cwd,
      baseline,
      includeDiff,
      maxLines,
      cacheTtlMs
    );
    if (incremental !== null) {
      return incremental;
    }
  }
  return safeDiffSummary(cwd, includeDiff, maxLines, cacheTtlMs);
}
var JobManager = class _JobManager {
  stateDir;
  jobsDir;
  worktreesDir;
  activeContextPath;
  conversationBindingPath;
  pluginRoot;
  appDataDir;
  clock;
  cliBuilder;
  usesDefaultCliBuilder;
  capabilityProbe;
  env;
  readOnly;
  procs = /* @__PURE__ */ new Map();
  doneEvents = /* @__PURE__ */ new Map();
  finalizing = /* @__PURE__ */ new Set();
  /** meta.json parsed values keyed by path, invalidated by (size, mtime). */
  metaCache = /* @__PURE__ */ new Map();
  cockpitStateBuilder = null;
  constructor(stateDir, options = {}) {
    this.stateDir = safeRealpath(expandUser2(stateDir));
    this.jobsDir = path17.join(this.stateDir, "jobs");
    this.worktreesDir = path17.join(this.stateDir, "worktrees");
    this.activeContextPath = path17.join(this.stateDir, "active_context.json");
    this.conversationBindingPath = conversationBindingPath(this.stateDir);
    this.pluginRoot = options.pluginRoot ?? options.plugin_root ?? PLUGIN_ROOT;
    this.appDataDir = options.appDataDir ?? options.app_data_dir ?? antigravityDataDir();
    this.clock = options.now ?? (() => Date.now() / 1e3);
    this.cliBuilder = options.buildCliCommand ?? options.build_cli_command ?? buildCliCommand;
    this.usesDefaultCliBuilder = !(options.buildCliCommand ?? options.build_cli_command);
    this.capabilityProbe = options.probeCapabilities ?? probeEnvironmentCapabilities;
    this.env = options.env ?? process.env;
    this.readOnly = Boolean(options.readOnly);
    if (!this.readOnly) {
      ensureStateDir(this.stateDir);
      fs19.mkdirSync(this.jobsDir, { recursive: true });
      fs19.mkdirSync(this.worktreesDir, { recursive: true });
    }
  }
  /** Epoch-seconds clock (injectable). */
  now() {
    return this.clock();
  }
  /** Best-effort external CLI availability for the dashboard and dispatch. */
  capabilities() {
    const defaultExecutor = resolveDefaultExecutorSafe2(
      this.pluginRoot,
      this.stateDir,
      this.env
    );
    return this.capabilityProbe({
      env: this.env,
      stateDir: this.stateDir,
      pluginRoot: this.pluginRoot,
      defaultExecutor
    });
  }
  /**
   * Conversation that most recently invoked a GeminIron tool.
   *
   * Antigravity's MCP transport does not tell the server which conversation a
   * `tools/call` came from, but every PreToolUse hook payload carries
   * `conversationId`. The guard writes it here, so a dispatch can record where
   * to deliver the completion wake-up.
   */
  currentConversationId() {
    try {
      const raw = JSON.parse(fs19.readFileSync(this.conversationBindingPath, "utf8"));
      if (!isDict11(raw)) {
        return null;
      }
      const id = typeof raw.conversation_id === "string" ? raw.conversation_id.trim() : "";
      const at = typeof raw.at === "number" ? raw.at : 0;
      if (!id || !UUID_RE.test(id)) {
        return null;
      }
      if (this.clock() - at > CONVERSATION_BINDING_TTL_SEC) {
        return null;
      }
      return id;
    } catch {
      return null;
    }
  }
  /**
   * Conversation id from `active_conversation.json` without the wake TTL.
   *
   * The side panel wants to keep showing the session the user opened even if
   * they paused long enough for auto-wake delivery to expire. `updatedAt` is
   * the hook write time (epoch seconds) so session resolution can compare it
   * with the hook-active tracker and transcript freshness.
   */
  boundConversationBinding() {
    try {
      const raw = JSON.parse(fs19.readFileSync(this.conversationBindingPath, "utf8"));
      if (!isDict11(raw)) {
        return null;
      }
      const id = typeof raw.conversation_id === "string" ? raw.conversation_id.trim() : "";
      if (!id || !UUID_RE.test(id)) {
        return null;
      }
      const at = typeof raw.at === "number" && Number.isFinite(raw.at) ? raw.at : 0;
      return { conversationId: id, updatedAt: at };
    } catch {
      return null;
    }
  }
  boundConversationId() {
    return this.boundConversationBinding()?.conversationId ?? null;
  }
  /**
   * Resolve the side panel's auto-follow conversation without ever using the
   * wake-routing binding as the first choice.
   *
   * Order: panel-active tracker for the target project, then the freshest job
   * dispatched from that project, and only then the wake binding as the
   * lowest-priority legacy fallback. `active_conversation.json` stays the
   * exclusive wake-routing source; this helper only reads it.
   */
  resolveAutoFollowConversation(projectRoot = null) {
    const panel = selectPanelActiveSession(
      readPanelActiveSessions(this.stateDir),
      projectRoot
    );
    const binding = this.boundConversationBinding();
    if (panel && (!binding || panel.updated_at >= binding.updatedAt)) {
      return panel.conversation_id;
    }
    const target = projectRoot && projectRoot !== ALL_PROJECTS_ROOT ? _JobManager.coerceProjectRoot(projectRoot) : null;
    if (target) {
      let bestId = null;
      let bestAt = Number.NEGATIVE_INFINITY;
      for (const meta of this.loadAllMetas()) {
        if (_JobManager.coerceProjectRoot(meta.project_root) !== target) continue;
        const id = typeof meta.origin_conversation_id === "string" ? meta.origin_conversation_id.trim() : "";
        if (!id) continue;
        const created = Number(meta.created_at ?? meta.updated_at ?? 0);
        if (Number.isFinite(created) && created > bestAt) {
          bestAt = created;
          bestId = id;
        }
      }
      if (bestId && (!binding || bestAt >= binding.updatedAt)) return bestId;
    }
    return binding?.conversationId ?? panel?.conversation_id ?? null;
  }
  /**
   * Cross-project auto-follow without a context-monitor scan.
   *
   * The side panel's hook tracker and recent job origins compete globally on
   * timestamp, so a newer Project B session cannot be trapped by the Project A
   * root the panel displayed on its previous poll.
   */
  resolveGlobalAutoFollowTarget(fallbackProjectRoot) {
    const panel = userPromptPanelSessions(readPanelActiveSessions(this.stateDir))[0] ?? null;
    let jobCandidate = null;
    for (const meta of this.loadAllMetas()) {
      const conversationId2 = typeof meta.origin_conversation_id === "string" ? meta.origin_conversation_id.trim() : "";
      if (!conversationId2) continue;
      const updatedAt2 = Number(meta.finished_at ?? meta.updated_at ?? meta.created_at ?? 0);
      if (jobCandidate && updatedAt2 <= jobCandidate.updatedAt) continue;
      jobCandidate = {
        conversationId: conversationId2,
        projectRoot: typeof meta.project_root === "string" ? meta.project_root : null,
        projectName: typeof meta.project_name === "string" ? meta.project_name : null,
        updatedAt: Number.isFinite(updatedAt2) ? updatedAt2 : 0
      };
    }
    const binding = this.boundConversationBinding();
    let conversationId = null;
    let projectRoot = null;
    let projectName = null;
    let source = "monitor";
    let updatedAt = 0;
    if (panel && (!jobCandidate || panel.updated_at >= jobCandidate.updatedAt)) {
      conversationId = panel.conversation_id;
      projectRoot = panel.project_root;
      updatedAt = panel.updated_at;
      source = "hook_active";
    } else if (jobCandidate) {
      conversationId = jobCandidate.conversationId;
      projectRoot = jobCandidate.projectRoot;
      projectName = jobCandidate.projectName;
      updatedAt = jobCandidate.updatedAt;
      source = "monitor";
    }
    if (!panel && binding && (!conversationId || binding.updatedAt > updatedAt)) {
      conversationId = binding.conversationId;
      projectRoot = null;
      projectName = null;
      updatedAt = binding.updatedAt;
      source = "bound";
    }
    if (conversationId && !projectRoot) {
      for (const meta of this.loadAllMetas()) {
        if (meta.origin_conversation_id !== conversationId) continue;
        if (typeof meta.project_root !== "string" || !meta.project_root) continue;
        projectRoot = meta.project_root;
        projectName = typeof meta.project_name === "string" ? meta.project_name : null;
        break;
      }
    }
    const fallback = this.normalizeProjectRoot(fallbackProjectRoot);
    const root = projectRoot ?? (fallback === ALL_PROJECTS_ROOT ? null : fallback);
    return {
      conversationId,
      projectRoot: root,
      projectName: projectName ?? (root ? path17.basename(root) || null : null),
      source,
      updatedAt
    };
  }
  childEnv() {
    if (this.env === process.env) {
      return process.env;
    }
    const merged = { ...process.env };
    for (const [key, value] of Object.entries(this.env)) {
      if (value === void 0) {
        delete merged[key];
      } else {
        merged[key] = value;
      }
    }
    return merged;
  }
  metaPath(jobId) {
    return path17.join(this.jobsDir, jobId, "meta.json");
  }
  /**
   * Parse a meta.json without re-parsing unchanged files.
   *
   * The dashboard re-reads every job on each poll; meta.json is only written
   * by this process or the executor's own writer, both of which replace the
   * file atomically, so (size, mtime) is a safe freshness key.
   */
  readMetaFile(source) {
    const signature = fileStatSig(source);
    if (!signature) {
      this.metaCache.delete(source);
      return null;
    }
    const cached = this.metaCache.get(source);
    if (cached && cached.size === signature.size && cached.mtimeNs === signature.mtimeNs) {
      return { ...cached.value };
    }
    let raw;
    try {
      raw = JSON.parse(fs19.readFileSync(source, "utf8"));
    } catch {
      this.metaCache.delete(source);
      return null;
    }
    if (!isDict11(raw)) {
      this.metaCache.delete(source);
      return null;
    }
    this.metaCache.set(source, { size: signature.size, mtimeNs: signature.mtimeNs, value: raw });
    return { ...raw };
  }
  /** Return meta paths from this manager's state dir, newest names last. */
  metaSources() {
    const sources = [];
    try {
      for (const name of fs19.readdirSync(this.jobsDir).sort()) {
        const candidate = path17.join(this.jobsDir, name, "meta.json");
        if (fs19.existsSync(candidate)) {
          sources.push(candidate);
        }
      }
    } catch {
    }
    return sources;
  }
  _save_meta(meta) {
    if (this.readOnly) {
      throw new Error("JobManager is in read-only mode.");
    }
    const withIdentity = this.ensureProjectIdentity(meta);
    const jobDir = path17.join(this.jobsDir, String(withIdentity.job_id));
    fs19.mkdirSync(jobDir, { recursive: true });
    const tmp = path17.join(jobDir, "meta.json.tmp");
    fs19.writeFileSync(tmp, JSON.stringify(withIdentity, null, 2), "utf8");
    fs19.renameSync(tmp, path17.join(jobDir, "meta.json"));
    this.metaCache.delete(path17.join(jobDir, "meta.json"));
  }
  /** camelCase alias for the atomic meta writer. */
  saveMeta(meta) {
    this._save_meta(meta);
  }
  loadMeta(jobId) {
    const target = this.metaPath(jobId);
    if (!fs19.existsSync(target)) {
      throw new Error(`Unknown job_id: ${jobId}`);
    }
    const meta = this.readMetaFile(target);
    if (meta === null) {
      throw new Error(`Invalid meta for job_id: ${jobId}`);
    }
    return this.ensureProjectIdentity(meta);
  }
  load_meta(jobId) {
    return this.loadMeta(jobId);
  }
  ensureProjectIdentity(meta) {
    if (!isDict11(meta)) {
      return meta;
    }
    const root = meta.project_root;
    const name = meta.project_name;
    if (typeof root === "string" && root.trim()) {
      if (typeof name !== "string" || !name.trim()) {
        meta.project_name = path17.basename(root) || root;
      }
      return meta;
    }
    const cwdValue = meta.original_cwd || meta.effective_cwd || "";
    const worktree = isDict11(meta.worktree) ? meta.worktree : {};
    const fallbackWorktree = { ...worktree };
    for (const key of ["repo_root", "repository_root", "original_cwd"]) {
      if (meta[key]) {
        if (fallbackWorktree[key] === void 0) {
          fallbackWorktree[key] = meta[key];
        }
      }
    }
    const [projectRoot, projectName] = resolveProjectIdentity(cwdValue, fallbackWorktree);
    meta.project_root = projectRoot;
    meta.project_name = projectName;
    return meta;
  }
  loadActiveContext() {
    let data;
    try {
      data = JSON.parse(fs19.readFileSync(this.activeContextPath, "utf8"));
    } catch {
      return null;
    }
    if (!isDict11(data)) {
      return null;
    }
    const root = data.project_root;
    if (typeof root !== "string" || !root.trim()) {
      return null;
    }
    const name = data.project_name;
    if (typeof name !== "string" || !name.trim()) {
      data.project_name = root === ALL_PROJECTS_ROOT ? ALL_PROJECTS_NAME : path17.basename(root) || root;
    }
    return data;
  }
  load_active_context() {
    return this.loadActiveContext();
  }
  saveActiveContext(projectRoot, projectName, batchId) {
    if (this.readOnly || !projectRoot) {
      return null;
    }
    const root = String(projectRoot);
    let name = projectName;
    if (!name) {
      name = root === ALL_PROJECTS_ROOT ? ALL_PROJECTS_NAME : path17.basename(root) || root;
    }
    const payload = {
      project_root: root,
      project_name: name,
      batch_id: batchId ?? null,
      updated_at: this.clock()
    };
    fs19.mkdirSync(this.stateDir, { recursive: true });
    const tmp = path17.join(this.stateDir, "active_context.json.tmp");
    fs19.writeFileSync(tmp, JSON.stringify(payload, null, 2), "utf8");
    fs19.renameSync(tmp, this.activeContextPath);
    return payload;
  }
  save_active_context(projectRoot, projectName, batchId) {
    return this.saveActiveContext(projectRoot, projectName, batchId);
  }
  /** Public environment used for read overrides and child processes. */
  environment() {
    return this.env;
  }
  /** Effective unified settings (env overrides applied, persisted choices clamped). */
  getSettings() {
    return readUnifiedSettings(this.stateDir, {
      pluginRoot: this.pluginRoot,
      env: this.env
    });
  }
  get_settings() {
    return this.getSettings();
  }
  /**
   * Persist a partial settings patch into `<stateDir>/config.json` while
   * preserving unrelated keys (`cockpit_api`, user annotations, …).
   */
  updateSettings(patch) {
    const updated = updateUnifiedSettings(this.stateDir, patch, {
      pluginRoot: this.pluginRoot,
      env: this.env
    });
    if ("sidebar_title_status" in patch) {
      void syncAllSidebarTitles(this.stateDir, { env: this.env }).catch(() => void 0);
    }
    return updated;
  }
  update_settings(patch) {
    return this.updateSettings(patch);
  }
  /**
   * Atomically persist the task-splitting granularity. The committed value is
   * returned even when an env override masks it in the dashboard.
   */
  setDelegationGranularity(granularity) {
    const normalized = normalizeDelegationGranularity(granularity);
    if (normalized === null) {
      throw new Error(
        `Invalid granularity '${String(granularity)}'. Expected one of ${JSON.stringify(
          VALID_DELEGATION_GRANULARITIES
        )}.`
      );
    }
    const settings = setDelegationGranularity(this.stateDir, normalized, {
      pluginRoot: this.pluginRoot,
      env: {}
    });
    return normalizeDelegationGranularity(readConfig(this.stateDir).delegation_granularity) ?? settings;
  }
  set_delegation_granularity(granularity) {
    return this.setDelegationGranularity(granularity);
  }
  /** Dedicated writer for the unified default executor. */
  setDefaultExecutor(executor) {
    const normalized = normalizeExecutor(executor);
    if (normalized === null) {
      throw new Error(
        `Invalid default executor '${String(executor)}'. Expected one of ${JSON.stringify(
          VALID_EXECUTORS
        )}.`
      );
    }
    setDefaultExecutor(this.stateDir, normalized, {
      pluginRoot: this.pluginRoot,
      env: {}
    });
    return normalizeExecutor(readConfig(this.stateDir).default_executor) ?? normalized;
  }
  set_default_executor(executor) {
    return this.setDefaultExecutor(executor);
  }
  /** Read-only default executor; a malformed env typo never breaks a snapshot. */
  getDefaultExecutor() {
    return resolveDefaultExecutorSafe2(this.pluginRoot, this.stateDir, this.env);
  }
  get_default_executor() {
    return this.getDefaultExecutor();
  }
  /** Register the cockpit payload builder to avoid a jobs -> bridge import cycle. */
  setCockpitStateBuilder(builder) {
    this.cockpitStateBuilder = builder;
  }
  buildCockpitState(options) {
    if (this.cockpitStateBuilder === null) {
      throw new Error("Cockpit state builder is not configured.");
    }
    return this.cockpitStateBuilder(options);
  }
  reconcileLiveness(meta) {
    if (!isDict11(meta) || meta.status !== "running") {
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
    let latest;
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
    const quietSec = logQuietSec(path17.join(this.jobsDir, jobId), this.clock());
    if (quietSec !== null && quietSec < ORPHAN_LOG_SETTLE_SEC) {
      return latest;
    }
    const inferred = inferOutcomeFromLog(
      path17.join(this.jobsDir, jobId),
      typeof latest.executor === "string" ? latest.executor : null,
      { persistSummary: !this.readOnly }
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
      }
    }
    return latest;
  }
  _reconcile_liveness(meta) {
    return this.reconcileLiveness(meta);
  }
  dispatchTask(arg, promptArg, cwdArg, optionsArg) {
    const opts = typeof arg === "string" ? { ...optionsArg ?? {}, executor: arg, prompt: promptArg ?? "", cwd: cwdArg ?? "" } : arg;
    const requestedExecutor = typeof opts.executor === "string" && opts.executor.trim() ? opts.executor.trim().toLowerCase() : void 0;
    const executor = requestedExecutor ?? resolveDefaultExecutor2(this.pluginRoot, this.stateDir, this.env);
    const prompt = opts.prompt;
    const role = opts.role ?? "implementer";
    if (!EXECUTOR_SET2.has(executor)) {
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
      opts.maxConsecutiveErrors ?? opts.max_consecutive_errors
    );
    const maxTurns = normalizeMaxTurns(opts.maxTurns ?? opts.max_turns);
    const allowedPaths = normalizeAllowedPaths(opts.allowedPaths ?? opts.allowed_paths);
    const originConversationId = opts.originConversationId ?? opts.origin_conversation_id ?? null;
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
    if (this.usesDefaultCliBuilder && !this.capabilities()[executor]) {
      throw new Error(missingExecutorMessage(executor));
    }
    const stamp = new Date(this.clock() * 1e3);
    const hhmmss = String(stamp.getHours()).padStart(2, "0") + String(stamp.getMinutes()).padStart(2, "0") + String(stamp.getSeconds()).padStart(2, "0");
    const jobId = `${executor}-${hhmmss}-${randomBytes3(3).toString("hex")}`;
    const jobDir = path17.join(this.jobsDir, jobId);
    fs19.mkdirSync(jobDir, { recursive: true });
    let worktreeInfo = null;
    let effectiveCwd = baseCwd;
    if (useWorktree && !resumeSessionId) {
      const branchName = `geminiron/${jobId}`;
      const wtRoot = path17.join(this.worktreesDir, jobId);
      worktreeInfo = createWorktree(baseCwd, wtRoot, branchName);
      effectiveCwd = String(worktreeInfo.effective_cwd);
    }
    let resolvedRoot;
    let resolvedName;
    if (projectRoot) {
      resolvedRoot = safeRealpath(expandUser2(projectRoot));
      resolvedName = projectName || path17.basename(resolvedRoot) || resolvedRoot;
    } else {
      [resolvedRoot, resolvedName] = resolveProjectIdentity(baseCwd, worktreeInfo);
    }
    const isGit = isGitRepo(effectiveCwd);
    const fullPrompt = resumeSessionId ? prompt : `${ROLE_PREAMBLES[role]}

${prompt}`;
    const stdoutPath = path17.join(jobDir, "stdout.log");
    const stderrPath = path17.join(jobDir, "stderr.log");
    const lastMsgPath = path17.join(jobDir, "last_message.md");
    fs19.writeFileSync(path17.join(jobDir, "prompt.txt"), fullPrompt, "utf8");
    const [cmd, stdinText] = this.cliBuilder(
      executor,
      fullPrompt,
      effectiveCwd,
      resolvedMode,
      lastMsgPath,
      model,
      resumeSessionId,
      isGit,
      worktreeInfo ? String(worktreeInfo.worktree_root) : null,
      this.env
    );
    let workspaceBaseline = opts.workspaceBaseline ?? opts.workspace_baseline ?? null;
    if (!workspaceBaseline && !worktreeInfo) {
      const tree = captureWorkspaceTree(effectiveCwd);
      if (tree) {
        workspaceBaseline = { tree, captured_at: this.clock() };
      }
    }
    const wakeAnchor = originConversationId ? readWakeAnchor(originConversationId, {
      nowSec: this.clock(),
      appDataDir: this.appDataDir
    }) : null;
    const meta = {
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
      workspace_baseline: workspaceBaseline,
      wake_anchor: wakeAnchor,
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
      command: cmd.slice(0, 4)
    };
    this._save_meta(meta);
    try {
      pruneStalePendingCompletions(this.stateDir, originConversationId);
    } catch {
    }
    scheduleSidebarTitleSync(this.stateDir, originConversationId, { env: this.env });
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
      maxTurns
    );
    const resp = {
      job_id: jobId,
      status: "running",
      executor,
      role,
      mode: resolvedMode,
      effective_cwd: effectiveCwd,
      log_dir: jobDir,
      end_your_turn: true,
      next_step: "End this turn now. GeminIron wakes this conversation automatically when the job reaches a terminal state; do not schedule, poll, or wait for progress."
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
        resp.warning = "Source repo has uncommitted changes; worktree started from HEAD without those uncommitted edits.";
      }
    }
    resp.worktree_status = meta.worktree_status;
    return resp;
  }
  dispatch_task(executor, prompt, cwd, options) {
    return this.dispatchTask(executor, prompt, cwd, options);
  }
  createDoneEvent(jobId) {
    let resolveFn;
    const promise = new Promise((resolve8) => {
      resolveFn = resolve8;
    });
    const event = { promise, resolve: resolveFn, done: false };
    this.doneEvents.set(jobId, event);
    return event;
  }
  completeDone(jobId) {
    const event = this.doneEvents.get(jobId);
    if (event && !event.done) {
      event.done = true;
      event.resolve();
    }
  }
  // -- subprocess lifecycle ------------------------------------------------
  async spawnWorker(jobId, executor, cmd, stdinText, effectiveCwd, stdoutPath, stderrPath, lastMsgPath, timeoutSec, idleTimeoutSec, maxConsecutiveErrors, maxTurns) {
    let outFd;
    let errFd;
    try {
      outFd = fs19.openSync(stdoutPath, "w");
      errFd = fs19.openSync(stderrPath, "w");
    } catch {
      try {
        const meta2 = this.loadMeta(jobId);
        meta2.status = "failed";
        meta2.exit_code = 1;
        meta2.finished_at = this.clock();
        this._save_meta(meta2);
        scheduleSidebarTitleSync(
          this.stateDir,
          typeof meta2.origin_conversation_id === "string" ? meta2.origin_conversation_id : null,
          { env: this.env }
        );
      } catch {
      }
      this.completeDone(jobId);
      return;
    }
    let exitCode = 1;
    let timedOut = false;
    let timeoutReason = null;
    let loopWarningReason = null;
    let child = null;
    try {
      const spawnResult = await new Promise((resolve8) => {
        let settled = false;
        let childProcess;
        try {
          childProcess = spawn2(cmd[0], cmd.slice(1), {
            cwd: effectiveCwd,
            env: this.childEnv(),
            stdio: [stdinText !== null ? "pipe" : "ignore", outFd, errFd],
            detached: true
          });
        } catch (error) {
          resolve8({ ok: false, error });
          return;
        }
        childProcess.once("spawn", () => {
          if (!settled) {
            settled = true;
            resolve8({ ok: true, child: childProcess });
          }
        });
        childProcess.once("error", (error) => {
          if (!settled) {
            settled = true;
            resolve8({ ok: false, error });
          }
        });
      });
      if (!spawnResult.ok) {
        const message = spawnResult.error.code === "ENOENT" ? missingExecutorMessage(executor) : `Runner error: ${spawnResult.error.message}`;
        try {
          fs19.writeSync(errFd, Buffer.from(`${message}
`, "utf8"));
        } catch {
        }
        exitCode = spawnResult.error.code === "ENOENT" ? 127 : 1;
      } else {
        child = spawnResult.child;
        const pid = child.pid ?? -1;
        let shouldCancel = false;
        try {
          const latest = this.loadMeta(jobId);
          latest.pid = pid;
          this._save_meta(latest);
          shouldCancel = latest.status === "canceled";
        } catch {
        }
        this.procs.set(jobId, child);
        if (shouldCancel) {
          void this.terminateProcessGroup(child);
        }
        if (stdinText !== null && child.stdin) {
          child.stdin.on("error", () => {
          });
          try {
            child.stdin.write(stdinText, "utf8");
            child.stdin.end();
          } catch {
          }
        }
        let exitInfo = null;
        let resolveExit;
        const exitPromise = new Promise((resolve8) => {
          resolveExit = resolve8;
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
        let lastHeartbeatSaved = 0;
        let lastLoopCheck = 0;
        let signature = null;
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
            let currentSignature = signature;
            try {
              const stat = fs19.statSync(stdoutPath, { bigint: true });
              currentSignature = { size: Number(stat.size), mtimeNs: stat.mtimeNs };
            } catch {
              currentSignature = signature;
            }
            if (currentSignature !== null && (signature === null || currentSignature.size !== signature.size || currentSignature.mtimeNs !== signature.mtimeNs)) {
              signature = currentSignature;
              const loopTelemetry = readTelemetry(stdoutPath, executor);
              const consecutive = Math.trunc(Number(loopTelemetry.consecutive_errors || 0));
              const turns = Math.trunc(Number(loopTelemetry.turns || 0));
              if (maxConsecutiveErrors > 0 && consecutive >= maxConsecutiveErrors) {
                timeoutReason = "loop_guard";
                loopWarningReason = `\u5FAA\u73AF\u7194\u65AD\uFF1A\u8FDE\u7EED\u5DE5\u5177\u9519\u8BEF ${consecutive} \u6B21\uFF0C\u8FBE\u5230\u4E0A\u9650 ${maxConsecutiveErrors} (loop guard: consecutive_errors=${consecutive}, max=${maxConsecutiveErrors})`;
              } else if (maxTurns > 0 && turns >= maxTurns) {
                timeoutReason = "loop_guard";
                loopWarningReason = `\u5FAA\u73AF\u7194\u65AD\uFF1A\u8F6E\u6B21 ${turns} \u8FBE\u5230\u4E0A\u9650 ${maxTurns} (loop guard: turns=${turns}, max=${maxTurns})`;
              }
            }
            if (timeoutReason === "loop_guard") {
              timedOut = true;
              break;
            }
          }
          await Promise.race([delayMs(IDLE_POLL_INTERVAL_SEC * 1e3), exitPromise]);
        }
        if (timedOut) {
          await this.terminateProcessGroup(child);
          exitCode = await this.waitForExit(child, 5e3);
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      try {
        fs19.writeSync(errFd, Buffer.from(`Runner error: ${message}
`, "utf8"));
      } catch {
      }
      exitCode = 1;
    } finally {
      try {
        fs19.closeSync(outFd);
      } catch {
      }
      try {
        fs19.closeSync(errFd);
      } catch {
      }
    }
    this.finalizing.add(jobId);
    let parsedSessionId = null;
    let dshFailed = false;
    let dshFailureReason = null;
    try {
      if (fs19.existsSync(stdoutPath)) {
        if (executor === "claude") {
          parsedSessionId = extractClaudeResult(stdoutPath, lastMsgPath)[0];
        } else if (executor === "dsh") {
          const dshResult = extractDshResultDetailed(stdoutPath, lastMsgPath);
          parsedSessionId = dshResult.sessionId;
          dshFailed = dshResult.failed;
          dshFailureReason = dshResult.failureReason;
        } else {
          const [sessionId, , fallback] = scanCodexJsonl(stdoutPath);
          parsedSessionId = sessionId;
          if (!fs19.existsSync(lastMsgPath) && fallback) {
            fs19.writeFileSync(lastMsgPath, fallback, "utf8");
          }
        }
      }
    } catch {
      parsedSessionId = null;
    }
    let meta;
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
        if (executor === "dsh" && dshFailed) {
          meta.status = "failed";
          meta.failure_reason = dshFailureReason ?? "dsh_semantic_failure";
        } else {
          meta.status = "completed";
        }
      } else {
        meta.status = "failed";
        if (executor === "dsh" && dshFailureReason) {
          meta.failure_reason = dshFailureReason;
        }
      }
    }
    try {
      const effectiveCwdValue = typeof meta.effective_cwd === "string" ? meta.effective_cwd : "";
      if (effectiveCwdValue) {
        invalidateDiffCache(effectiveCwdValue);
      }
      const originalCwdValue = typeof meta.original_cwd === "string" ? meta.original_cwd : "";
      if (originalCwdValue && originalCwdValue !== effectiveCwdValue) {
        invalidateDiffCache(originalCwdValue);
      }
    } catch {
    }
    if (parsedSessionId) {
      meta.session_id = parsedSessionId;
    }
    const analysis = analyzeStdout(stdoutPath, executor);
    const tele = analysis.telemetry;
    meta.telemetry = tele;
    if (meta.loop_health !== "tripped") {
      const [health, reason] = evaluateLoopHealth(tele, {
        status: meta.status,
        timeoutReason: meta.timeout_reason,
        persisted: null
      });
      meta.loop_health = health;
      meta.loop_warning_reason = reason;
    } else if (!meta.loop_warning_reason) {
      meta.loop_warning_reason = loopWarningReason;
    }
    const baselineTree = workspaceBaselineTree(meta);
    if (baselineTree !== null) {
      try {
        const effectiveCwdValue = typeof meta.effective_cwd === "string" ? meta.effective_cwd : "";
        const finalDiff = effectiveCwdValue ? getIncrementalDiffSummary(effectiveCwdValue, baselineTree) : null;
        if (finalDiff !== null) {
          meta.final_diff_summary = {
            is_git_repo: true,
            baseline_tree: finalDiff.baseline_tree,
            end_tree: finalDiff.end_tree,
            changed_files: finalDiff.changed_files,
            changed_files_total: finalDiff.changed_files_total,
            changed_file_stats: finalDiff.changed_file_stats,
            insertions: finalDiff.insertions,
            deletions: finalDiff.deletions,
            diff_stat: finalDiff.diff_stat,
            captured_at: finishedAt
          };
        }
      } catch {
      }
    }
    try {
      this._save_meta(meta);
    } catch {
    }
    scheduleSidebarTitleSync(
      this.stateDir,
      typeof meta.origin_conversation_id === "string" ? meta.origin_conversation_id : null,
      { env: this.env }
    );
    this.procs.delete(jobId);
    this.finalizing.delete(jobId);
    this.completeDone(jobId);
  }
  persistOutputHeartbeat(jobId) {
    let latest;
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
    }
  }
  async terminateProcessGroup(child) {
    if (!child.pid || child.pid <= 0) {
      return;
    }
    await terminateProcessGroup(child.pid);
  }
  async waitForExit(child, timeoutMs) {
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
  async waitOrPoll(jobIds, waitSeconds = 20) {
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
    const results = [];
    for (const jobId of jobIds) {
      const meta = this.reconcileLiveness(this.loadMeta(jobId));
      const elapsed = roundHalfEven((meta.finished_at || this.clock()) - meta.created_at, 1);
      const item = {
        job_id: jobId,
        executor: meta.executor,
        role: meta.role,
        status: meta.status,
        elapsed_sec: elapsed,
        exit_code: meta.exit_code ?? null,
        session_id: meta.session_id ?? null
      };
      const stdoutPath = String(meta.stdout_path);
      const stderrPath = String(meta.stderr_path);
      const lastMsgPath = String(meta.last_msg_path);
      if (meta.status === "running") {
        const snapshot = parseStdout(stdoutPath, meta.executor);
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
        if (fs19.existsSync(lastMsgPath)) {
          summaryText = readSummaryText(lastMsgPath, 2400);
        } else if (meta.executor === "claude") {
          [, summaryText] = extractClaudeResult(stdoutPath, lastMsgPath);
        } else if (meta.executor === "dsh") {
          [, summaryText] = extractDshResult(stdoutPath, lastMsgPath);
        }
        if (!summaryText) {
          summaryText = readTail(stderrPath, 25) || readTail(stdoutPath, 25);
        }
        const [summary, truncated] = truncateText(summaryText, 2400);
        item.summary = summary;
        if (truncated) {
          item.summary_truncated = true;
        }
        const diffInfo = diffSummaryForMeta(meta, String(meta.status ?? ""));
        if (diffInfo.is_git_repo) {
          item.changed_files = diffInfo.changed_files ?? [];
          item.changed_files_count = diffInfo.changed_files_total ?? item.changed_files.length;
          item.changed_file_stats = diffInfo.changed_file_stats ?? [];
          item.diff_stat = diffInfo.diff_stat ?? "";
        }
      }
      results.push(item);
    }
    return results;
  }
  wait_or_poll(jobIds, waitSeconds = 20) {
    return this.waitOrPoll(jobIds, waitSeconds);
  }
  resumeTask(arg, promptArg, optionsArg) {
    const opts = typeof arg === "string" ? { ...optionsArg ?? {}, jobId: arg, prompt: promptArg ?? "" } : arg;
    const jobId = opts.jobId ?? opts.job_id ?? "";
    const prev = this.loadMeta(jobId);
    try {
      autoConfirmPendingForJob(this.stateDir, jobId);
    } catch {
    }
    if (prev.status === "running") {
      throw new Error(`Job ${jobId} is still running; wait for completion or cancel before resuming.`);
    }
    const sessionId = prev.session_id;
    if (!sessionId) {
      throw new Error(`Job ${jobId} has no recorded session_id; cannot resume.`);
    }
    const effCwd = String(prev.effective_cwd);
    if (!fs19.existsSync(effCwd)) {
      throw new Error(`Job working directory no longer exists: ${effCwd}`);
    }
    const batchId = (opts.batchId ?? opts.batch_id) != null ? opts.batchId ?? opts.batch_id : prev.batch_id ?? null;
    const taskTitle = (opts.taskTitle ?? opts.task_title) != null ? opts.taskTitle ?? opts.task_title : prev.task_title ?? null;
    const phase = (opts.phase ?? null) != null ? opts.phase : prev.phase ?? null;
    const maxConsecutiveErrors = (opts.maxConsecutiveErrors ?? opts.max_consecutive_errors) != null ? opts.maxConsecutiveErrors ?? opts.max_consecutive_errors : prev.max_consecutive_errors ?? null;
    const maxTurns = (opts.maxTurns ?? opts.max_turns) != null ? opts.maxTurns ?? opts.max_turns : prev.max_turns ?? null;
    const allowedPaths = (opts.allowedPaths ?? opts.allowed_paths) != null ? opts.allowedPaths ?? opts.allowed_paths : prev.allowed_paths ?? null;
    const inheritedBaseline = this.chainRootBaseline(prev);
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
      originConversationId: opts.originConversationId ?? opts.origin_conversation_id ?? this.currentConversationId() ?? prev.origin_conversation_id ?? null,
      workspaceBaseline: inheritedBaseline
    });
  }
  /** Walk `parent_job_id` to the chain root and return its workspace baseline. */
  chainRootBaseline(meta) {
    const seen = /* @__PURE__ */ new Set();
    let current = meta;
    while (current) {
      const jobId = typeof current.job_id === "string" ? current.job_id : "";
      if (jobId) {
        if (seen.has(jobId)) break;
        seen.add(jobId);
      }
      const baseline = isDict11(current.workspace_baseline) ? current.workspace_baseline : null;
      if (typeof baseline?.tree === "string" && baseline.tree) {
        return {
          tree: baseline.tree,
          captured_at: Number(baseline.captured_at) || this.clock()
        };
      }
      const parentId = typeof current.parent_job_id === "string" ? current.parent_job_id : "";
      if (!parentId) break;
      try {
        current = this.loadMeta(parentId);
      } catch {
        current = null;
      }
    }
    return null;
  }
  resume_task(jobId, prompt, options) {
    return this.resumeTask(jobId, prompt, options);
  }
  // -- meta loading / chain info ------------------------------------------
  loadAllMetas() {
    const metas = [];
    const seen = /* @__PURE__ */ new Set();
    for (const source of this.metaSources()) {
      const raw = this.readMetaFile(source);
      if (raw === null) {
        continue;
      }
      if (!raw.job_id) {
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
        }
      }
      metas.push(this.reconcileLiveness(meta));
    }
    metas.sort((a, b) => Number(b.created_at || 0) - Number(a.created_at || 0));
    return metas;
  }
  _load_all_metas() {
    return this.loadAllMetas();
  }
  static jobChainInfo(metas) {
    const byId = /* @__PURE__ */ new Map();
    for (const meta of metas) {
      if (meta.job_id) {
        byId.set(meta.job_id, meta);
      }
    }
    const roots = {};
    const depths = {};
    for (const jobId of byId.keys()) {
      const chain = [];
      const seen = /* @__PURE__ */ new Set();
      let current = jobId;
      while (current && !seen.has(current)) {
        seen.add(current);
        chain.push(current);
        const parent = byId.get(current)?.parent_job_id;
        current = typeof parent === "string" && byId.has(parent) ? parent : null;
      }
      chain.reverse();
      roots[jobId] = chain[0];
      depths[jobId] = chain.length - 1;
    }
    const counts = /* @__PURE__ */ new Map();
    for (const root of Object.values(roots)) {
      counts.set(root, (counts.get(root) ?? 0) + 1);
    }
    const info = {};
    for (const [jobId, rootJobId] of Object.entries(roots)) {
      info[jobId] = {
        root_job_id: rootJobId,
        attempt_index: depths[jobId],
        attempt_count: counts.get(rootJobId) ?? 0
      };
    }
    return info;
  }
  _job_chain_info(metas) {
    return _JobManager.jobChainInfo(metas);
  }
  // -- dashboard job projection -------------------------------------------
  _dashboardJob(metaInput, options = {}) {
    let meta = this.ensureProjectIdentity(metaInput);
    meta = this.reconcileLiveness(meta);
    let rootJobId = options.rootJobId;
    let attemptIndex = options.attemptIndex;
    let attemptCount = options.attemptCount;
    if (rootJobId === void 0 || rootJobId === null || attemptIndex === void 0 || attemptIndex === null || attemptCount === void 0 || attemptCount === null) {
      const chainInfo = _JobManager.jobChainInfo(this.loadAllMetas())[String(meta.job_id ?? "")];
      if (chainInfo) {
        rootJobId = rootJobId ?? chainInfo.root_job_id;
        attemptIndex = attemptIndex === void 0 || attemptIndex === null ? chainInfo.attempt_index : attemptIndex;
        attemptCount = attemptCount === void 0 || attemptCount === null ? chainInfo.attempt_count : attemptCount;
      }
    }
    const stdoutPath = String(meta.stdout_path);
    const stderrPath = String(meta.stderr_path);
    const lastMsgPath = String(meta.last_msg_path);
    const analysis = analyzeStdout(stdoutPath, meta.executor ?? null);
    const tele = resolvedTelemetry(meta, stdoutPath);
    const [loopHealthRaw, loopWarningRaw] = evaluateLoopHealth(tele, {
      status: meta.status ?? null,
      timeoutReason: meta.timeout_reason ?? null,
      persisted: meta.loop_health ?? null
    });
    const loopHealth = loopHealthRaw;
    let loopWarningReason = loopWarningRaw;
    if (meta.loop_health === "tripped") {
      loopWarningReason = meta.loop_warning_reason || loopWarningReason;
    }
    const snapshot = parseStdout(stdoutPath, meta.executor ?? null);
    const activity = summarizeActivity(
      String(meta.status ?? ""),
      snapshot.steps,
      snapshot.last_event
    );
    const stepTimestamps = [];
    for (const step of snapshot.steps) {
      if (isDict11(step) && typeof step.timestamp === "number") {
        stepTimestamps.push(step.timestamp);
      }
    }
    const activityTimestamps = [...stepTimestamps];
    if (activityTimestamps.length === 0) {
      for (const activityPath of [stdoutPath, stderrPath, lastMsgPath]) {
        try {
          activityTimestamps.push(fs19.statSync(activityPath).mtimeMs / 1e3);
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
    const lastActivityAt = activityTimestamps.length ? Math.max(...activityTimestamps) : Number(meta.created_at || this.clock());
    const status = String(meta.status ?? "").trim().toLowerCase();
    const idleSec = status === "running" ? roundHalfEven(Math.max(0, this.clock() - lastActivityAt), 1) : 0;
    const currentIdleState = idleState(status, idleSec);
    const vendorName = vendor2(meta.executor ?? null);
    let resolvedModel = normalizeModelName(meta.model ?? null);
    if (!resolvedModel) {
      resolvedModel = extractModel(stdoutPath, meta.executor ?? null);
    }
    const provider = modelProvider2(resolvedModel, vendorName);
    const orb = _orb_state(
      status,
      currentIdleState,
      activity.stage,
      meta.phase ?? null,
      meta.role ?? null,
      loopHealth
    );
    const orbText = _orb_status_text(
      orb,
      status,
      idleSec,
      activity.stage,
      meta.phase ?? null,
      loopHealth
    );
    const worktree = isDict11(meta.worktree) ? meta.worktree : {};
    let worktreeStatus = meta.worktree_status;
    if (!worktreeStatus) {
      worktreeStatus = Object.keys(worktree).length > 0 ? "isolated" : "none";
    }
    let changedFiles = [];
    let changedFilesCount = 0;
    let changedFileStats2 = [];
    let diffStat = "";
    if (meta.mode === "workspace_write" || isDict11(meta.worktree) && Object.keys(meta.worktree).length > 0) {
      const diffInfo = diffSummaryForMeta(
        meta,
        status,
        false,
        250,
        status === "running" ? RUNNING_DIFF_TTL_MS : FINISHED_DIFF_TTL_MS
      );
      if (diffInfo.is_git_repo) {
        changedFiles = diffInfo.changed_files ?? [];
        changedFilesCount = diffInfo.changed_files_total ?? changedFiles.length;
        changedFileStats2 = Array.isArray(diffInfo.changed_file_stats) ? diffInfo.changed_file_stats : [];
        diffStat = diffInfo.diff_stat ?? "";
      }
    }
    if (changedFiles.length === 0 && Array.isArray(meta.changed_files)) {
      changedFiles = meta.changed_files.map(String);
      changedFilesCount = Math.max(changedFilesCount, changedFiles.length);
    }
    if (changedFilesCount === 0) {
      const persistedCount = Number(meta.changed_files_count);
      if (Number.isFinite(persistedCount) && persistedCount > 0) {
        changedFilesCount = Math.trunc(persistedCount);
      }
    }
    let summaryPreview = snapshot.last_text || "";
    if (!summaryPreview && fs19.existsSync(lastMsgPath)) {
      summaryPreview = readSummaryText(lastMsgPath);
    }
    const finishedAt = meta.finished_at ?? null;
    const elapsed = roundHalfEven((Number(finishedAt) || this.clock()) - Number(meta.created_at ?? this.clock()), 1);
    const stderrTail = readTail(stderrPath, 5);
    const failureCode = failureCodeFor2(status, meta, loopHealth);
    const failureDetail2 = failureCode === null ? null : conciseFailureDetail2(meta.failure_reason) ?? conciseFailureDetail2(meta.loop_warning_reason) ?? conciseFailureDetail2(stderrTail) ?? null;
    const diffScope = buildDiffScope(changedFiles, changedFilesCount, diffStat, meta.allowed_paths ?? null);
    const checks = buildChecks(analysis.checks, summaryPreview);
    const review = computeReview(meta, options.peers ?? []);
    const verification = buildVerification({
      checks,
      diffScope,
      review,
      status: meta.status ?? null,
      role: meta.role ?? null,
      mode: meta.mode ?? null,
      loopHealth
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
      attempt_index: attemptIndex === void 0 || attemptIndex === null ? 0 : attemptIndex,
      attempt_count: attemptCount === void 0 || attemptCount === null ? 1 : attemptCount,
      assignment_reason: meta.assignment_reason ?? null,
      origin_conversation_id: meta.origin_conversation_id ?? null,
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
      updated_at: meta.updated_at ?? null,
      started_at: meta.started_at ?? null,
      ended_at: meta.ended_at ?? null,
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
      changed_file_stats: changedFileStats2,
      diff_stat: diffStat,
      workspace_baseline: meta.workspace_baseline ?? null,
      final_diff_summary: meta.final_diff_summary ?? null,
      wake_anchor: meta.wake_anchor ?? null,
      wake_deferred_at: meta.wake_deferred_at ?? null,
      wake_deferred_reason: meta.wake_deferred_reason ?? null,
      current_step: snapshot.steps.length ? snapshot.steps[snapshot.steps.length - 1] : null,
      steps_total: snapshot.steps_total ?? 0,
      steps: snapshot.steps ?? [],
      summary_preview: clipText(summaryPreview, 600),
      stderr_tail: stderrTail,
      failure_code: failureCode,
      failure_duration_sec: failureCode === null ? null : elapsed,
      failure_touched_files: failureCode !== null && changedFilesCount > 0,
      failure_detail: failureDetail2,
      // Persisted Main-Brain resolution. `cockpit_bridge` reads these to clear
      // attention (resolved_by = "brain") on every later poll.
      resolved_by_brain: meta.resolved_by_brain === true,
      resolved_reason: typeof meta.resolved_reason === "string" ? meta.resolved_reason : null,
      resolved_at: typeof meta.resolved_at === "number" ? meta.resolved_at : null
    };
  }
  _dashboard_job(metaInput, rootJobId, attemptIndex, attemptCount, peers) {
    return this._dashboardJob(metaInput, { rootJobId, attemptIndex, attemptCount, peers });
  }
  static dashboardBatches(jobs) {
    const grouped = /* @__PURE__ */ new Map();
    for (const job of jobs) {
      const batchId = job.batch_id;
      if (batchId) {
        const key = String(batchId);
        const list = grouped.get(key) ?? [];
        list.push(job);
        grouped.set(key, list);
      }
    }
    const batches = [];
    for (const [batchId, batchJobs] of grouped) {
      const titleCounts = /* @__PURE__ */ new Map();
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
        new Set(batchJobs.filter((job) => job.phase).map((job) => String(job.phase)))
      ).sort();
      const createdValues = batchJobs.filter((job) => job.created_at).map((job) => job.created_at);
      const updatedValues = batchJobs.map((job) => job.finished_at || job.created_at).filter((value) => value);
      batches.push({
        batch_id: batchId,
        title,
        created_at: createdValues.length ? Math.min(...createdValues) : null,
        updated_at: updatedValues.length ? Math.max(...updatedValues) : null,
        running: batchJobs.filter((job) => job.status === "running").length,
        completed: batchJobs.filter((job) => job.status === "completed").length,
        failed: batchJobs.filter((job) => job.status === "failed").length,
        job_ids: batchJobs.map((job) => job.job_id),
        phases
      });
    }
    batches.sort((a, b) => Number(b.created_at || 0) - Number(a.created_at || 0));
    return batches;
  }
  static coerceProjectRoot(projectRoot) {
    if (projectRoot === null || projectRoot === void 0) {
      return null;
    }
    const raw = String(projectRoot).trim();
    if (!raw) {
      return null;
    }
    if (raw === ALL_PROJECTS_ROOT) {
      return ALL_PROJECTS_ROOT;
    }
    return safeRealpath(expandUser2(raw));
  }
  normalizeProjectRoot(projectRoot) {
    const cleaned = _JobManager.coerceProjectRoot(projectRoot);
    if (cleaned === null || cleaned === ALL_PROJECTS_ROOT) {
      return cleaned;
    }
    const [root] = resolveProjectIdentity(cleaned);
    return root;
  }
  static projectsWithRunningJobs(metas) {
    const grouped = /* @__PURE__ */ new Map();
    for (const meta of metas) {
      if (String(meta.status ?? "").trim().toLowerCase() !== "running") {
        continue;
      }
      const root = _JobManager.coerceProjectRoot(meta.project_root);
      if (root === null || root === ALL_PROJECTS_ROOT) {
        continue;
      }
      const list = grouped.get(root) ?? [];
      list.push(meta);
      grouped.set(root, list);
    }
    return grouped;
  }
  static projectActivityStamp(metas) {
    const stamps = [];
    for (const meta of metas) {
      for (const key of ["finished_at", "created_at"]) {
        const value = meta[key];
        if (typeof value === "number") {
          stamps.push(value);
        }
      }
    }
    return stamps.length ? Math.max(...stamps) : 0;
  }
  resolveDashboardProject(projectRoot, metas) {
    const normalized = this.normalizeProjectRoot(projectRoot);
    if (normalized === ALL_PROJECTS_ROOT) {
      return [ALL_PROJECTS_ROOT, ALL_PROJECTS_NAME];
    }
    if (normalized !== null) {
      return [normalized, path17.basename(normalized) || normalized];
    }
    const context = this.loadActiveContext();
    if (context !== null) {
      const root2 = _JobManager.coerceProjectRoot(context.project_root);
      const contextUsable = root2 !== null && (root2 === ALL_PROJECTS_ROOT || fs19.existsSync(root2));
      if (contextUsable && root2 !== null) {
        if (root2 === ALL_PROJECTS_ROOT) {
          return [ALL_PROJECTS_ROOT, ALL_PROJECTS_NAME];
        }
        const name2 = context.project_name || path17.basename(root2) || root2;
        const running = _JobManager.projectsWithRunningJobs(metas);
        if (!running.has(root2) && running.size > 0) {
          let liveRoot = null;
          let liveMetas = [];
          let bestKey2 = [-1, -1];
          for (const [candidateRoot, candidateMetas] of running) {
            const key = [
              candidateMetas.length,
              _JobManager.projectActivityStamp(candidateMetas)
            ];
            if (liveRoot === null || key[0] > bestKey2[0] || key[0] === bestKey2[0] && key[1] > bestKey2[1]) {
              liveRoot = candidateRoot;
              liveMetas = candidateMetas;
              bestKey2 = key;
            }
          }
          if (liveRoot !== null) {
            const liveName = liveMetas.find((meta) => meta.project_name)?.project_name ?? null;
            return [liveRoot, liveName || path17.basename(liveRoot) || liveRoot];
          }
        }
        return [root2, name2];
      }
    }
    if (metas.length === 0) {
      return [null, null];
    }
    let latest = metas[0];
    let bestKey = [-1, -1];
    for (const meta of metas) {
      const isRunning = meta.status === "running" ? 1 : 0;
      let stamp = meta.finished_at || meta.created_at || 0;
      const numeric = Number(stamp);
      stamp = Number.isNaN(numeric) ? 0 : numeric;
      const key = [isRunning, stamp];
      if (key[0] > bestKey[0] || key[0] === bestKey[0] && key[1] > bestKey[1]) {
        bestKey = key;
        latest = meta;
      }
    }
    const root = _JobManager.coerceProjectRoot(latest.project_root);
    if (root === null) {
      return [null, null];
    }
    if (root === ALL_PROJECTS_ROOT) {
      return [ALL_PROJECTS_ROOT, ALL_PROJECTS_NAME];
    }
    const name = latest.project_name || path17.basename(root) || root;
    return [root, name];
  }
  dashboardProjects(metas, activeProject) {
    const grouped = /* @__PURE__ */ new Map();
    for (const meta of metas) {
      const root = _JobManager.coerceProjectRoot(meta.project_root);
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
    const projects = [];
    for (const [root, projectMetas] of grouped) {
      const running = projectMetas.filter((meta) => meta.status === "running").length;
      const timestamps = [];
      for (const meta of projectMetas) {
        const stamp = meta.finished_at || meta.created_at;
        if (typeof stamp === "number") {
          timestamps.push(stamp);
        }
      }
      const name = root === activeRoot ? activeProject.project_name : projectMetas.find((meta) => meta.project_name)?.project_name ?? null;
      projects.push({
        project_root: root,
        project_name: name || path17.basename(root) || root,
        running,
        total: projectMetas.length,
        updated_at: timestamps.length ? Math.max(...timestamps) : null
      });
    }
    projects.sort((a, b) => {
      const aKey = [a.running > 0 ? 1 : 0, Number(a.updated_at || 0)];
      const bKey = [b.running > 0 ? 1 : 0, Number(b.updated_at || 0)];
      if (aKey[0] !== bKey[0]) {
        return bKey[0] - aKey[0];
      }
      return bKey[1] - aKey[1];
    });
    return projects;
  }
  static latestBatchId(metas) {
    let bestBatch = null;
    let bestKey = null;
    for (const meta of metas) {
      const batch = meta.batch_id;
      if (typeof batch !== "string" || !batch.trim()) {
        continue;
      }
      let created = Number(meta.created_at || 0);
      if (Number.isNaN(created)) {
        created = 0;
      }
      const key = [meta.status === "running" ? 1 : 0, created];
      if (bestKey === null || key[0] > bestKey[0] || key[0] === bestKey[0] && key[1] > bestKey[1]) {
        bestKey = key;
        bestBatch = batch;
      }
    }
    return bestBatch;
  }
  // -- dashboard -----------------------------------------------------------
  getDashboardState(options, selectedJobIdArg, batchIdArg, projectRootArg) {
    let optionsObj;
    if (typeof options === "number" || options === void 0) {
      optionsObj = {
        limit: typeof options === "number" ? options : void 0,
        selectedJobId: selectedJobIdArg ?? null,
        batchId: batchIdArg ?? null,
        projectRoot: projectRootArg ?? null
      };
    } else {
      optionsObj = options;
    }
    const selectedJobIdOpt = optionsObj.selectedJobId ?? optionsObj.selected_job_id ?? null;
    const batchIdOpt = optionsObj.batchId ?? optionsObj.batch_id ?? null;
    const autoFollow = optionsObj.autoFollow === true || optionsObj.auto_follow === true;
    let projectRootOpt = optionsObj.projectRoot ?? optionsObj.project_root ?? null;
    const requestedScope = autoFollow || optionsObj.scope === "session" ? "session" : "project";
    let conversationId = optionsObj.conversationId ?? optionsObj.conversation_id ?? null;
    if (typeof conversationId === "string") {
      conversationId = conversationId.trim() || null;
    } else {
      conversationId = null;
    }
    const baseMetasAll = this.loadAllMetas();
    if (!conversationId && autoFollow) {
      const target = this.resolveGlobalAutoFollowTarget(projectRootOpt);
      conversationId = target.conversationId;
      if (target.projectRoot) projectRootOpt = target.projectRoot;
    } else if (!conversationId && requestedScope === "session") {
      conversationId = this.resolveAutoFollowConversation(projectRootOpt);
    }
    const sessionScoped = requestedScope === "session" && Boolean(conversationId);
    const conversationTitle = optionsObj.conversationTitle ?? optionsObj.conversation_title ?? null;
    const limit = Math.max(1, Math.min(Math.trunc(Number(optionsObj.limit ?? 40)), 200));
    const unfilteredMetas = baseMetasAll;
    let baseMetas = baseMetasAll;
    const [resolvedRoot, resolvedName] = this.resolveDashboardProject(projectRootOpt, baseMetasAll);
    const activeProject = { project_root: resolvedRoot, project_name: resolvedName };
    if (sessionScoped) {
      baseMetas = baseMetasAll.filter(
        (meta) => typeof meta.origin_conversation_id === "string" && meta.origin_conversation_id === conversationId
      );
    } else if (resolvedRoot !== null && resolvedRoot !== ALL_PROJECTS_ROOT) {
      baseMetas = baseMetas.filter(
        (meta) => _JobManager.coerceProjectRoot(meta.project_root) === resolvedRoot
      );
    }
    let allMetas = baseMetas;
    const batchScope = sessionScoped ? "all" : batchIdOpt === ALL_BATCHES ? "all" : "batch";
    let focusBatchId = batchScope === "batch" ? batchIdOpt : null;
    if (batchScope === "batch") {
      if (!focusBatchId && resolvedRoot !== ALL_PROJECTS_ROOT) {
        focusBatchId = _JobManager.latestBatchId(baseMetas);
      }
      if (focusBatchId) {
        allMetas = baseMetas.filter((meta) => meta.batch_id === focusBatchId);
      }
    }
    const selectedMeta = selectedJobIdOpt ? baseMetas.find((meta) => meta.job_id === selectedJobIdOpt) ?? null : null;
    const visibleMetas = sessionScoped ? allMetas : allMetas.slice(0, limit);
    if (selectedMeta && !visibleMetas.some((meta) => meta.job_id === selectedMeta.job_id)) {
      visibleMetas.push(selectedMeta);
    }
    const chainInfo = _JobManager.jobChainInfo(baseMetas);
    const buildJob = (meta) => {
      const info = chainInfo[String(meta.job_id)] ?? {
        root_job_id: meta.job_id,
        attempt_index: 0,
        attempt_count: 1
      };
      return this._dashboardJob(meta, { ...info, peers: baseMetas });
    };
    const jobs = visibleMetas.map((meta) => buildJob(meta));
    let allJobs = jobs;
    if (visibleMetas.length !== allMetas.length) {
      allJobs = allMetas.map((meta) => buildJob(meta));
    }
    const batchJobs = focusBatchId ? baseMetas.map((meta) => buildJob(meta)) : allJobs;
    const healthSummary = summarizeHealth(allJobs);
    const projectHealthSummary = summarizeHealth(batchJobs);
    const statusCounts = /* @__PURE__ */ new Map();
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
      dsh_count: allJobs.filter((job) => job.executor === "dsh").length,
      active_worktrees: allJobs.filter((job) => job.worktree_status === "isolated").length
    };
    let selectedDetails = null;
    if (selectedJobIdOpt && selectedMeta !== null) {
      selectedDetails = this.getTaskDetails(selectedJobIdOpt, { includeDiff: false, logTailLines: 20 });
      const info = chainInfo[selectedJobIdOpt];
      if (info && selectedDetails !== null) {
        Object.assign(selectedDetails, info);
      }
    }
    let finalFocusBatchId = batchScope === "batch" ? focusBatchId : null;
    if (batchScope === "batch" && !finalFocusBatchId && selectedMeta) {
      finalFocusBatchId = selectedMeta.batch_id ?? null;
    }
    return {
      generated_at: this.clock(),
      capabilities: this.capabilities(),
      default_executor: resolveDefaultExecutorSafe2(this.pluginRoot, this.stateDir, this.env),
      active_project: activeProject,
      delegation_granularity: getDelegationGranularity(this.stateDir, {
        pluginRoot: this.pluginRoot,
        env: this.env
      }),
      settings: this.getSettings(),
      projects: this.dashboardProjects(unfilteredMetas, activeProject),
      session: {
        conversation_id: conversationId,
        title: conversationTitle ?? null,
        scoped: sessionScoped
      },
      focus_batch_id: finalFocusBatchId,
      batch_scope: batchScope,
      latest_batch_id: _JobManager.latestBatchId(baseMetas),
      focus_job_id: selectedJobIdOpt,
      summary,
      health_summary: healthSummary,
      project_health_summary: projectHealthSummary,
      batches: _JobManager.dashboardBatches(batchJobs),
      jobs,
      // Untruncated jobs for the active scope. The display list is capped by
      // `limit`, but scorecard/attention totals must cover the whole scope.
      ...allJobs !== jobs ? { all_jobs: allJobs } : {},
      selected_details: selectedDetails,
      selected_job_detail: selectedDetails
    };
  }
  get_dashboard_state(options, selectedJobIdArg, batchIdArg, projectRootArg) {
    return this.getDashboardState(options, selectedJobIdArg, batchIdArg, projectRootArg);
  }
  appJobAction(options) {
    const surface = options.surface === "side_panel" ? "side_panel" : "inline";
    const action = options.action;
    const jobIdOpt = options.jobId ?? options.job_id ?? null;
    const projectRootOpt = options.projectRoot ?? options.project_root ?? null;
    const batchIdOpt = options.batchId ?? options.batch_id ?? null;
    const selectedJobIdOpt = options.selectedJobId ?? options.selected_job_id ?? null;
    const autoFollow = options.autoFollow === true || options.auto_follow === true;
    if (action === "get_cockpit_state") {
      const state = this.buildCockpitState({
        projectRoot: projectRootOpt,
        batchId: batchIdOpt,
        window: options.window ?? null,
        conversationId: options.conversationId ?? options.conversation_id ?? null,
        scope: options.scope ?? null,
        limit: options.limit ?? 40,
        selectedJobId: selectedJobIdOpt || jobIdOpt,
        autoFollow,
        unboundSince: options.unboundSince ?? options.unbound_since ?? null
      });
      const summary2 = {
        action,
        surface,
        priority_state: state.priority_state,
        jobs: state.dashboard?.summary?.total ?? 0,
        running: state.dashboard?.summary?.running ?? 0
      };
      return { _content: summary2, _structured: state };
    }
    if (action === "set_granularity") {
      const granularity = this.setDelegationGranularity(String(options.granularity ?? ""));
      const state = this.getDashboardState({
        limit: options.limit ?? 40,
        selectedJobId: selectedJobIdOpt || jobIdOpt,
        batchId: batchIdOpt,
        projectRoot: projectRootOpt,
        scope: options.scope ?? null,
        conversationId: options.conversationId ?? options.conversation_id ?? null
      });
      state.surface = surface;
      const summary2 = {
        action,
        surface,
        granularity,
        active_project: state.active_project,
        focus_batch_id: state.focus_batch_id,
        jobs: state.summary.total,
        running: state.summary.running
      };
      return { _content: summary2, _structured: state };
    }
    if (action === "update_settings") {
      try {
        if (!isDict11(options.settings)) {
          throw new Error("settings must be an object.");
        }
        const settings = this.updateSettings(options.settings);
        let state;
        try {
          state = this.buildCockpitState({
            projectRoot: projectRootOpt,
            batchId: batchIdOpt,
            window: options.window ?? null,
            conversationId: options.conversationId ?? options.conversation_id ?? null,
            scope: options.scope ?? null,
            limit: options.limit ?? 40,
            selectedJobId: selectedJobIdOpt || jobIdOpt
          });
        } catch {
          state = this.getDashboardState({
            limit: options.limit ?? 40,
            selectedJobId: selectedJobIdOpt || jobIdOpt,
            batchId: batchIdOpt,
            projectRoot: projectRootOpt,
            scope: options.scope ?? null,
            conversationId: options.conversationId ?? options.conversation_id ?? null
          });
        }
        state.surface = surface;
        return {
          ok: true,
          action,
          settings,
          _content: {
            action,
            surface,
            ok: true,
            settings,
            default_executor: settings.default_executor,
            delegation_granularity: settings.delegation_granularity
          },
          _structured: state
        };
      } catch (error) {
        return {
          ok: false,
          action,
          error: error instanceof Error ? error.message : String(error),
          _isError: true
        };
      }
    }
    if (action === "probe_executors") {
      const capabilities = probeEnvironmentCapabilities({
        env: this.env,
        stateDir: this.stateDir,
        pluginRoot: this.pluginRoot,
        defaultExecutor: this.getDefaultExecutor(),
        forceRefresh: true
      });
      const executors = capabilities.executors ?? [];
      return {
        ok: true,
        action,
        executors,
        capabilities,
        _content: {
          action,
          surface,
          ok: true,
          executors,
          capabilities
        },
        _structured: { ...capabilities, executors }
      };
    }
    if (action === "dismiss_attention") {
      try {
        const conversationId = options.conversationId ?? options.conversation_id ?? this.resolveAutoFollowConversation(projectRootOpt);
        const dismissed = dismissAttention(this.stateDir, {
          jobId: jobIdOpt,
          nodeId: options.nodeId ?? options.node_id ?? null,
          conversationId,
          dismissedAt: this.clock()
        });
        scheduleSidebarTitleSync(this.stateDir, conversationId, { env: this.env });
        let state;
        try {
          state = this.buildCockpitState({
            projectRoot: projectRootOpt,
            batchId: batchIdOpt,
            window: options.window ?? null,
            conversationId,
            scope: options.scope ?? null,
            limit: options.limit ?? 40,
            selectedJobId: selectedJobIdOpt || jobIdOpt
          });
        } catch {
          state = this.getDashboardState({
            limit: options.limit ?? 40,
            selectedJobId: selectedJobIdOpt || jobIdOpt,
            batchId: batchIdOpt,
            projectRoot: projectRootOpt,
            scope: options.scope ?? null,
            conversationId: options.conversationId ?? options.conversation_id ?? null
          });
        }
        state.surface = surface;
        return {
          ok: true,
          action,
          dismissed,
          attention_open_count: state.attention_open_count,
          _content: {
            action,
            surface,
            ok: true,
            dismissed,
            attention_open_count: state.attention_open_count
          },
          _structured: state
        };
      } catch (error) {
        return {
          ok: false,
          action,
          error: error instanceof Error ? error.message : String(error),
          _isError: true
        };
      }
    }
    if (action === "refresh") {
      const state = this.getDashboardState({
        limit: options.limit ?? 40,
        selectedJobId: selectedJobIdOpt || jobIdOpt,
        batchId: batchIdOpt,
        projectRoot: projectRootOpt,
        scope: options.scope ?? null,
        conversationId: options.conversationId ?? options.conversation_id ?? null,
        autoFollow
      });
      const activeProject = state.active_project ?? {};
      const activeRoot = activeProject.project_root;
      if (!this.readOnly && projectRootOpt && activeRoot && activeRoot !== ALL_PROJECTS_ROOT) {
        this.saveActiveContext(activeRoot, activeProject.project_name, state.focus_batch_id);
      }
      state.surface = surface;
      const summary2 = {
        action,
        surface,
        active_project: activeProject,
        focus_batch_id: state.focus_batch_id,
        focus_job_id: state.focus_job_id,
        jobs: state.summary.total,
        running: state.summary.running
      };
      return { _content: summary2, _structured: state };
    }
    if (!jobIdOpt) {
      throw new Error(`job_id is required for action '${action}'.`);
    }
    let result;
    let summary;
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
        cleanup
      };
    } else if (action === "get_details") {
      result = this.getTaskDetails(jobIdOpt, {
        includeDiff: options.includeDiff ?? options.include_diff ?? true,
        diffMaxLines: options.diffMaxLines ?? options.diff_max_lines ?? 250,
        logTailLines: options.logTailLines ?? options.log_tail_lines ?? 80
      });
      summary = { action, job_id: jobIdOpt, status: result.status };
    } else {
      throw new Error(
        `Invalid action '${action}'. Expected refresh, cancel, cleanup_worktree, merge_worktree, get_details, set_granularity, update_settings, probe_executors, dismiss_attention, or get_cockpit_state.`
      );
    }
    if (isDict11(result)) {
      result.surface = surface;
    }
    summary.surface = surface;
    return { _content: summary, _structured: result };
  }
  app_job_action(action, jobId, options) {
    return this.appJobAction({ ...options ?? {}, action, jobId: jobId ?? null });
  }
  // -- details / merge / manage -------------------------------------------
  getTaskDetails(jobId, options = {}) {
    const includeDiff = options.includeDiff ?? options.include_diff ?? false;
    const diffMaxLines = options.diffMaxLines ?? options.diff_max_lines ?? 250;
    const includeLogs = options.includeLogs ?? options.include_logs ?? false;
    const explicitTail = options.logTailLines ?? options.log_tail_lines;
    const withLogs = includeLogs || explicitTail !== void 0 && Number(explicitTail) > 0;
    const logTailLines = Math.max(1, Math.trunc(Number(explicitTail ?? (includeLogs ? 60 : 0))) || 60);
    const meta = this.loadMeta(jobId);
    const lastMsgPath = String(meta.last_msg_path);
    const stdoutPath = String(meta.stdout_path);
    const stderrPath = String(meta.stderr_path);
    let fullMsg = fs19.existsSync(lastMsgPath) ? readSummaryText(lastMsgPath, 6e3) : "";
    const [truncatedMsg, msgTruncated] = truncateText(fullMsg, 6e3);
    fullMsg = truncatedMsg;
    const analysis = analyzeStdout(stdoutPath, meta.executor ?? null);
    const tele = resolvedTelemetry(meta, stdoutPath);
    const [loopHealth, loopWarningBase] = evaluateLoopHealth(tele, {
      status: meta.status ?? null,
      timeoutReason: meta.timeout_reason ?? null,
      persisted: meta.loop_health ?? null
    });
    let loopWarningReason = loopWarningBase;
    if (meta.loop_health === "tripped") {
      loopWarningReason = meta.loop_warning_reason || loopWarningReason;
    }
    let diffScope = buildDiffScope([], 0, "", meta.allowed_paths ?? null);
    if (meta.mode === "workspace_write" || isDict11(meta.worktree) && Object.keys(meta.worktree).length > 0) {
      const diffInfo = diffSummaryForMeta(meta, String(meta.status ?? ""));
      if (diffInfo.is_git_repo) {
        diffScope = buildDiffScope(
          diffInfo.changed_files ?? [],
          diffInfo.changed_files_total ?? 0,
          diffInfo.diff_stat ?? "",
          meta.allowed_paths ?? null
        );
      }
    }
    const verification = buildVerification({
      checks: buildChecks(analysis.checks, fullMsg),
      diffScope,
      review: computeReview(meta, this.loadAllMetas()),
      status: meta.status ?? null,
      role: meta.role ?? null,
      mode: meta.mode ?? null,
      loopHealth
    });
    const details = {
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
      last_message_truncated: msgTruncated
    };
    const normalizedStatus = String(meta.status ?? "").toLowerCase();
    const succeeded = normalizedStatus === "completed" && (meta.exit_code === 0 || meta.exit_code === null || meta.exit_code === void 0);
    const failed = /fail|timed_out|timeout|interrupt|cancel|error|tripped/.test(normalizedStatus);
    if (withLogs) {
      const stdoutTail = readBoundedTail(stdoutPath, logTailLines, STDOUT_TOTAL_BYTE_CAP);
      const stderrTail = readBoundedTail(stderrPath, Math.min(logTailLines, 40), STDERR_TOTAL_BYTE_CAP);
      details.stdout_tail = stdoutTail.text;
      details.stderr_tail = filterBenignStderr(stderrTail.text, succeeded);
      if (stdoutTail.truncated) details.stdout_tail_truncated = true;
      if (stderrTail.truncated) details.stderr_tail_truncated = true;
    } else {
      details.stdout_tail = "";
      const stderrHint = failed ? readBoundedTail(stderrPath, 5, 1024).text : "";
      details.stderr_tail = filterBenignStderr(stderrHint, succeeded);
    }
    if (includeDiff) {
      details.git = diffSummaryForMeta(
        meta,
        String(meta.status ?? ""),
        true,
        diffMaxLines
      );
    }
    return details;
  }
  get_task_details(jobId, options = {}) {
    try {
      autoConfirmPendingForJob(this.stateDir, jobId);
    } catch {
    }
    return this.getTaskDetails(jobId, options);
  }
  mergeWorktree(jobId, cleanup = false) {
    const meta = this.loadMeta(jobId);
    if (meta.status === "running") {
      throw new Error(`Job ${jobId} is still running.`);
    }
    const wt = meta.worktree;
    if (!isDict11(wt) || Object.keys(wt).length === 0) {
      throw new Error(`Job ${jobId} did not use an isolated worktree; edits are already in ${meta.effective_cwd}.`);
    }
    const wtRoot = String(wt.worktree_root);
    const repoRoot = String(wt.repo_root);
    const result = applyWorktreeToRepo(wtRoot, repoRoot);
    if (result.applied && cleanup) {
      result.cleanup = removeWorktree(repoRoot, wtRoot, wt.branch ?? null);
    }
    if (result.applied) {
      const latest = this.loadMeta(jobId);
      latest.worktree_status = cleanup && result.cleanup && result.cleanup.cleaned ? "cleaned" : "merged";
      this._save_meta(latest);
    }
    return result;
  }
  merge_worktree(jobId, cleanup = false) {
    return this.mergeWorktree(jobId, cleanup);
  }
  manageJob(action, jobId, limit = 20, options = {}) {
    if (action === "list") {
      const byId = /* @__PURE__ */ new Map();
      const order = /* @__PURE__ */ new Map();
      for (const source of this.metaSources()) {
        let meta2;
        try {
          meta2 = this.reconcileLiveness(JSON.parse(fs19.readFileSync(source, "utf8")));
        } catch {
          continue;
        }
        const id = meta2.job_id;
        if (!id || byId.has(id)) {
          continue;
        }
        byId.set(id, {
          job_id: id,
          executor: meta2.executor ?? null,
          role: meta2.role ?? null,
          status: meta2.status ?? null,
          effective_cwd: meta2.effective_cwd ?? null,
          session_id: meta2.session_id ?? null
        });
        try {
          order.set(id, fs19.statSync(source).mtimeMs / 1e3);
        } catch {
          order.set(id, 0);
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
      let canceled;
      if (latest.status === "running") {
        latest.status = "canceled";
        this._save_meta(latest);
        canceled = true;
      } else {
        canceled = latest.status === "canceled";
      }
      scheduleSidebarTitleSync(
        this.stateDir,
        typeof latest.origin_conversation_id === "string" ? latest.origin_conversation_id : null,
        { env: this.env }
      );
      if (proc && proc.exitCode === null && proc.signalCode === null) {
        void this.terminateProcessGroup(proc);
      } else if (canceled) {
        const pid = Number(latest.pid);
        if (Number.isInteger(pid) && pid > 0) {
          void terminateProcessGroup(pid);
        }
      }
      return { job_id: jobId, status: canceled ? "canceled" : latest.status };
    }
    if (action === "cleanup_worktree") {
      const wt = meta.worktree;
      if (!isDict11(wt) || Object.keys(wt).length === 0) {
        return { job_id: jobId, cleaned: false, message: "Job has no worktree." };
      }
      if (meta.status === "running") {
        throw new Error("Cannot cleanup worktree while job is running; cancel it first.");
      }
      const result = removeWorktree(
        String(wt.repo_root),
        String(wt.worktree_root),
        wt.branch ?? null
      );
      if (result.cleaned) {
        const latest = this.loadMeta(jobId);
        latest.worktree_status = "cleaned";
        this._save_meta(latest);
      }
      return result;
    }
    if (action === "resolve") {
      if (!TERMINAL_RESOLVABLE_STATUSES.has(String(meta.status ?? "").trim().toLowerCase())) {
        throw new Error(
          `Cannot resolve job ${jobId} while its status is '${meta.status ?? "unknown"}'; only failed, timed_out, interrupted, or canceled jobs can be resolved.`
        );
      }
      const reasonRaw = options.reason;
      const reason = typeof reasonRaw === "string" && reasonRaw.trim() ? reasonRaw.trim() : null;
      const latest = this.loadMeta(jobId);
      latest.resolved_by_brain = true;
      latest.resolved_reason = reason;
      latest.resolved_at = this.clock();
      if (!latest.resolved_by) latest.resolved_by = "brain";
      this._save_meta(latest);
      scheduleSidebarTitleSync(
        this.stateDir,
        typeof latest.origin_conversation_id === "string" ? latest.origin_conversation_id : null,
        { env: this.env }
      );
      return {
        job_id: jobId,
        status: latest.status,
        resolved: true,
        resolved_by_brain: true,
        resolved_reason: reason,
        resolved_at: latest.resolved_at
      };
    }
    throw new Error(
      `Invalid action '${action}'. Expected 'list', 'cancel', 'cleanup_worktree', or 'resolve'.`
    );
  }
  manage_job(action, jobId, limit = 20, options = {}) {
    return this.manageJob(action, jobId, limit, options);
  }
  /** Lightweight job rows for the context monitor, deduplicated by job_id. */
  listJobsForMonitor() {
    const jobs = [];
    const seen = /* @__PURE__ */ new Set();
    for (const source of this.metaSources()) {
      let meta;
      try {
        meta = JSON.parse(fs19.readFileSync(source, "utf8"));
      } catch {
        continue;
      }
      if (!isDict11(meta)) {
        continue;
      }
      const jobDir = path17.dirname(source);
      const jobId = typeof meta.job_id === "string" && meta.job_id ? meta.job_id : path17.basename(jobDir);
      if (seen.has(jobId)) {
        continue;
      }
      seen.add(jobId);
      let executor = typeof meta.executor === "string" && meta.executor ? meta.executor : jobId.split("-")[0];
      let telemetryData = {};
      try {
        const stdoutPath = typeof meta.stdout_path === "string" && meta.stdout_path ? meta.stdout_path : path17.join(jobDir, "stdout.log");
        telemetryData = analyzeStdout(stdoutPath, executor || null).telemetry;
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
        telemetry: telemetryData
      });
    }
    return jobs;
  }
  list_jobs_for_monitor() {
    return this.listJobsForMonitor();
  }
};

// src/notifier.ts
var TERMINAL_STATUSES2 = /* @__PURE__ */ new Set([
  "completed",
  "failed",
  "timed_out",
  "canceled",
  "cancelled",
  "interrupted"
]);
var RUNNING_STATUSES2 = /* @__PURE__ */ new Set(["running", "queued", "pending", "starting", "in_progress"]);
var ABNORMAL_TERMINAL_STATUSES = /* @__PURE__ */ new Set([
  "failed",
  "timed_out",
  "timeout",
  "idle_timeout",
  "loop_guard",
  "error"
]);
var SUMMARY_MAX_CHARS = 900;
var DEFAULT_IDLE_GRACE_SEC = 8;
var DEFAULT_STOP_MAX_AGE_SEC = 600;
var DEFAULT_STOP_BUSY_MAX_AGE_SEC = 120;
var DEFAULT_MAX_MESSAGE_CHARS = 1600;
var DEFAULT_WAKE_COALESCE_SEC = 45;
function isDict12(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function expandUser3(value) {
  if (value === "~") {
    return os9.homedir();
  }
  if (value.startsWith("~/")) {
    return path18.join(os9.homedir(), value.slice(2));
  }
  return value;
}
function resolveStateDir3(env = process.env) {
  for (const key of ["PLUGIN_DATA", "GEMINIRON_STATE_DIR"]) {
    const value = env[key];
    if (value && !value.includes("${")) {
      return path18.resolve(expandUser3(value));
    }
  }
  return path18.join(os9.homedir(), ".gemini", "antigravity", "plugin_data", "geminiron");
}
function clip2(text2, max) {
  const flat = text2.replace(/\r/g, "").trim();
  if (flat.length <= max) {
    return flat;
  }
  return `${flat.slice(0, max - 1)}\u2026`;
}
function readJobSnapshot(jobDir) {
  let meta;
  try {
    const raw = JSON.parse(fs20.readFileSync(path18.join(jobDir, "meta.json"), "utf8"));
    if (!isDict12(raw)) {
      return null;
    }
    meta = raw;
  } catch {
    return null;
  }
  const jobId = typeof meta.job_id === "string" && meta.job_id ? meta.job_id : path18.basename(jobDir);
  const worktree = isDict12(meta.worktree) ? meta.worktree : {};
  const notified = typeof meta.notified_at === "number" ? meta.notified_at : null;
  return {
    job_id: jobId,
    status: String(meta.status || "unknown").toLowerCase(),
    task_title: typeof meta.task_title === "string" && meta.task_title.trim() ? meta.task_title.trim() : null,
    exit_code: typeof meta.exit_code === "number" ? meta.exit_code : null,
    summary: null,
    worktree_branch: typeof worktree.branch === "string" && worktree.branch ? worktree.branch : null,
    batch_id: typeof meta.batch_id === "string" && meta.batch_id ? meta.batch_id : null,
    origin_conversation_id: typeof meta.origin_conversation_id === "string" && meta.origin_conversation_id ? meta.origin_conversation_id : null,
    notified_at: notified,
    pid: Number.isInteger(meta.pid) ? Number(meta.pid) : null,
    finished_at: typeof meta.finished_at === "number" ? meta.finished_at : null,
    wake_anchor: isDict12(meta.wake_anchor) ? {
      user_turns: Number(meta.wake_anchor.user_turns) || 0,
      last_user_ts: typeof meta.wake_anchor.last_user_ts === "number" ? meta.wake_anchor.last_user_ts : null,
      step_count: Number(meta.wake_anchor.step_count) || 0,
      captured_at: Number(meta.wake_anchor.captured_at) || 0,
      ...meta.wake_anchor.reliable === false ? { reliable: false } : {}
    } : null,
    wake_deferred_at: typeof meta.wake_deferred_at === "number" ? meta.wake_deferred_at : null,
    wake_deferred_reason: typeof meta.wake_deferred_reason === "string" ? meta.wake_deferred_reason : null,
    loop_health: typeof meta.loop_health === "string" ? meta.loop_health.toLowerCase() : null,
    timeout_reason: typeof meta.timeout_reason === "string" ? meta.timeout_reason.toLowerCase() : null
  };
}
function isAbnormalTerminalJob(job) {
  const status = String(job.status ?? "").trim().toLowerCase();
  if (ABNORMAL_TERMINAL_STATUSES.has(status)) {
    return true;
  }
  if (String(job.loop_health ?? "").trim().toLowerCase() === "tripped") {
    return true;
  }
  return String(job.timeout_reason ?? "").trim().toLowerCase() === "loop_guard";
}
function statusWord(status) {
  switch (status) {
    case "completed":
      return "\u5B8C\u6210";
    case "failed":
      return "\u5931\u8D25";
    case "timed_out":
      return "\u8D85\u65F6";
    case "canceled":
      return "\u5DF2\u53D6\u6D88";
    case "cancelled":
      return "\u5DF2\u53D6\u6D88";
    case "interrupted":
      return "\u5DF2\u4E2D\u65AD";
    default:
      return status;
  }
}
function buildNotification(jobs, options = {}) {
  const maxChars = options.maxChars ?? DEFAULT_MAX_MESSAGE_CHARS;
  const lines = [];
  if (jobs.length === 1) {
    const job = jobs[0];
    const title = job.task_title ? `\u300C${job.task_title}\u300D` : job.job_id;
    const exit = job.exit_code === null ? "" : `\uFF0Cexit ${job.exit_code}`;
    lines.push(`[GeminIron] ${title} ${statusWord(job.status)}\uFF08${job.job_id}${exit}\uFF09`);
  } else {
    lines.push(`[GeminIron] ${jobs.length} \u4E2A\u5B50\u4EFB\u52A1\u5DF2\u7ED3\u675F\uFF1A`);
    for (const job of jobs) {
      const title = job.task_title ? `\u300C${job.task_title}\u300D` : job.job_id;
      const exit = job.exit_code === null ? "" : ` exit ${job.exit_code}`;
      lines.push(`- ${title}\uFF1A${statusWord(job.status)}\uFF08${job.job_id}${exit}\uFF09`);
    }
  }
  for (const job of jobs) {
    if (job.summary) {
      lines.push(`${job.job_id}: ${clip2(job.summary, SUMMARY_MAX_CHARS)}`);
    }
  }
  const branches = jobs.filter((job) => job.worktree_branch).map((job) => `${job.job_id}=${job.worktree_branch}`);
  if (branches.length > 0) {
    lines.push(`worktree: ${branches.join(", ")}`);
  }
  lines.push(
    "\u4E0B\u4E00\u6B65\uFF1A\u4E0A\u9762\u7684 summary \u901A\u5E38\u591F\u7528\uFF0C\u76F4\u63A5\u7EE7\u7EED\u4E0B\u4E00\u9636\u6BB5\uFF1B\u53EA\u6709\u7F3A\u5173\u952E\u7EC6\u8282\u65F6\u624D\u8C03\u7528\u4E00\u6B21 get_task_details\u3002\u4E0D\u8981\u518D schedule / wait_or_poll \u8F6E\u8BE2\u3002"
  );
  return clip2(lines.join("\n"), maxChars);
}
function wakeStampPath(stateDir) {
  return path18.join(stateDir, "wake_sent.json");
}
function lastWakeAt(stateDir, conversationId) {
  try {
    const raw = JSON.parse(fs20.readFileSync(wakeStampPath(stateDir), "utf8"));
    if (!isDict12(raw)) return null;
    const value = raw[conversationId];
    return typeof value === "number" ? value : null;
  } catch {
    return null;
  }
}
function stampWake(stateDir, conversationId, nowSec2) {
  let current = {};
  try {
    const raw = JSON.parse(fs20.readFileSync(wakeStampPath(stateDir), "utf8"));
    if (isDict12(raw)) current = raw;
  } catch {
  }
  const pruned = {};
  for (const [key, value] of Object.entries(current)) {
    if (typeof value === "number" && nowSec2 - value < 24 * 3600) {
      pruned[key] = value;
    }
  }
  pruned[conversationId] = nowSec2;
  try {
    const target = wakeStampPath(stateDir);
    fs20.mkdirSync(path18.dirname(target), { recursive: true });
    const tmp = `${target}.${process.pid}.tmp`;
    fs20.writeFileSync(tmp, `${JSON.stringify(pruned)}
`, { mode: 384 });
    fs20.renameSync(tmp, target);
  } catch {
  }
}
function transcriptIdle(transcriptPath, nowSec2, graceSec = DEFAULT_IDLE_GRACE_SEC) {
  if (graceSec <= 0) {
    return true;
  }
  if (!transcriptPath) {
    return true;
  }
  try {
    const stat = fs20.statSync(transcriptPath);
    return nowSec2 - stat.mtimeMs / 1e3 >= graceSec;
  } catch {
    return true;
  }
}
function conversationIdle(conversationId, transcriptPath, nowSec2, options) {
  const graceSec = options.graceSec ?? DEFAULT_IDLE_GRACE_SEC;
  if (graceSec <= 0) {
    return true;
  }
  try {
    const raw = JSON.parse(
      fs20.readFileSync(conversationIdlePath(conversationId, options.stateDir), "utf8")
    );
    if (isDict12(raw) && typeof raw.at === "number") {
      const age = nowSec2 - raw.at;
      const idle = raw.fully_idle === true;
      const maxAge = idle ? options.stopMaxAgeSec ?? DEFAULT_STOP_MAX_AGE_SEC : options.stopBusyMaxAgeSec ?? DEFAULT_STOP_BUSY_MAX_AGE_SEC;
      if (age <= maxAge) {
        return idle;
      }
    }
  } catch {
  }
  return transcriptIdle(transcriptPath, nowSec2, graceSec);
}
function conversationTranscriptPath(conversationId, appDataDir = path18.join(os9.homedir(), ".gemini", "antigravity")) {
  return path18.join(
    appDataDir,
    "brain",
    conversationId,
    ".system_generated",
    "logs",
    "transcript.jsonl"
  );
}
function markNotified(jobDir, nowSec2) {
  const metaPath = path18.join(jobDir, "meta.json");
  let meta;
  try {
    const raw = JSON.parse(fs20.readFileSync(metaPath, "utf8"));
    if (!isDict12(raw)) return false;
    meta = raw;
  } catch {
    return false;
  }
  if (typeof meta.notified_at === "number") {
    return true;
  }
  const tmp = `${metaPath}.${process.pid}.tmp`;
  try {
    fs20.writeFileSync(tmp, `${JSON.stringify({ ...meta, notified_at: nowSec2 }, null, 2)}
`, "utf8");
    fs20.renameSync(tmp, metaPath);
    return true;
  } catch {
    try {
      fs20.unlinkSync(tmp);
    } catch {
    }
    return false;
  }
}
function markWakeDeferred(jobDir, nowSec2, reason = "user_moved_on") {
  const metaPath = path18.join(jobDir, "meta.json");
  let meta;
  try {
    const raw = JSON.parse(fs20.readFileSync(metaPath, "utf8"));
    if (!isDict12(raw)) return false;
    meta = raw;
  } catch {
    return false;
  }
  const next = {
    ...meta,
    notified_at: typeof meta.notified_at === "number" ? meta.notified_at : nowSec2,
    wake_deferred_at: nowSec2,
    wake_deferred_reason: reason
  };
  const tmp = `${metaPath}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs20.writeFileSync(tmp, `${JSON.stringify(next, null, 2)}
`, "utf8");
    fs20.renameSync(tmp, metaPath);
    return true;
  } catch {
    try {
      fs20.rmSync(tmp, { force: true });
    } catch {
    }
    return false;
  }
}
function deferCompletion(stateDir, jobDir, job, message, nowSec2) {
  try {
    const summary = readSummary(jobDir);
    const item = {
      id: job.job_id,
      job_id: job.job_id,
      conversation_id: job.origin_conversation_id ?? "",
      batch_id: job.batch_id,
      task_title: job.task_title,
      status: job.status,
      summary,
      message,
      created_at: job.finished_at ?? nowSec2,
      wake_deferred_at: nowSec2,
      wake_deferred_reason: "user_moved_on",
      confirmed_at: null,
      confirmed_by: null
    };
    if (!item.conversation_id) return null;
    const stored = addPendingCompletion(stateDir, item);
    syncSidebarTitleForConversation(stateDir, stored.conversation_id);
    return stored;
  } catch {
    return null;
  }
}
var AGENTAPI_CANDIDATES = [
  path18.join(os9.homedir(), ".gemini", "antigravity", "bin", "agentapi"),
  "agentapi"
];
function agentapiCommand() {
  for (const candidate of AGENTAPI_CANDIDATES) {
    if (candidate === "agentapi") {
      return candidate;
    }
    try {
      fs20.accessSync(candidate, fs20.constants.X_OK);
      return candidate;
    } catch {
    }
  }
  return "agentapi";
}
async function sendWake(conversationId, message, options = {}) {
  const env = options.env ?? process.env;
  const hub = readHub();
  if (!hub) {
    return { ok: false, detail: "language server hub descriptor not found" };
  }
  const childEnv = {
    ...process.env,
    ANTIGRAVITY_LS_ADDRESS: `http://127.0.0.1:${hub.httpPort}`,
    ANTIGRAVITY_CSRF_TOKEN: hub.csrfToken
  };
  if (env.PATH) {
    childEnv.PATH = env.PATH;
  }
  return await new Promise((resolve8) => {
    const child = spawn3(agentapiCommand(), ["send-message", conversationId, message], {
      env: childEnv,
      stdio: ["ignore", "pipe", "pipe"]
    });
    let stdout = "";
    let stderr = "";
    child.stdout?.on("data", (chunk) => {
      stdout += String(chunk);
    });
    child.stderr?.on("data", (chunk) => {
      stderr += String(chunk);
    });
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
    }, options.timeoutMs ?? 15e3);
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve8({ ok: false, detail: error.message });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      const detail = (stderr || stdout).trim().slice(0, 400);
      resolve8({ ok: code === 0, detail: detail || `exit ${code}` });
    });
  });
}
function acquireLock(jobDir) {
  const lockPath = path18.join(jobDir, ".notify.lock");
  try {
    fs20.writeFileSync(lockPath, String(process.pid), { flag: "wx" });
    return lockPath;
  } catch {
    try {
      const age = Date.now() - fs20.statSync(lockPath).mtimeMs;
      if (age > 10 * 60 * 1e3) {
        fs20.rmSync(lockPath, { force: true });
        fs20.writeFileSync(lockPath, String(process.pid), { flag: "wx" });
        return lockPath;
      }
    } catch {
    }
    return null;
  }
}
function releaseLock(lockPath) {
  if (!lockPath) return;
  try {
    fs20.rmSync(lockPath, { force: true });
  } catch {
  }
}
function readSummary(jobDir, max = SUMMARY_MAX_CHARS) {
  for (const name of ["last_message.md", "last_message.txt"]) {
    try {
      const text2 = fs20.readFileSync(path18.join(jobDir, name), "utf8").trim();
      if (text2) {
        return clip2(text2, max);
      }
    } catch {
    }
  }
  return null;
}
function alreadyAcknowledged(transcriptPath, jobId) {
  if (!transcriptPath) return false;
  try {
    const size = fs20.statSync(transcriptPath).size;
    const start = Math.max(0, size - 96 * 1024);
    const fd = fs20.openSync(transcriptPath, "r");
    try {
      const buffer = Buffer.alloc(size - start);
      fs20.readSync(fd, buffer, 0, buffer.length, start);
      return buffer.toString("utf8").split("\n").some((line) => line.includes("[GeminIron]") && line.includes(jobId));
    } finally {
      fs20.closeSync(fd);
    }
  } catch {
    return false;
  }
}
function listJobDirs(stateDir) {
  const jobsDir = path18.join(stateDir, "jobs");
  try {
    return fs20.readdirSync(jobsDir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => path18.join(jobsDir, entry.name));
  } catch {
    return [];
  }
}
function pidAlive(pid) {
  if (!Number.isInteger(pid) || (pid ?? 0) <= 0) {
    return false;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}
function reconcileOrphanedJob(jobDir, nowSec2) {
  const metaPath = path18.join(jobDir, "meta.json");
  let meta;
  try {
    const raw = JSON.parse(fs20.readFileSync(metaPath, "utf8"));
    if (!isDict12(raw)) return false;
    meta = raw;
  } catch {
    return false;
  }
  if (!RUNNING_STATUSES2.has(String(meta.status || "").toLowerCase())) {
    return false;
  }
  const startedAt = Number(meta.created_at ?? 0);
  if (!(startedAt > 0) || nowSec2 - startedAt < 30) {
    return false;
  }
  if (pidAlive(Number.isInteger(meta.pid) ? Number(meta.pid) : null)) {
    return false;
  }
  const quietSec = logQuietSec(jobDir, nowSec2);
  if (quietSec !== null && quietSec < ORPHAN_LOG_SETTLE_SEC) {
    return false;
  }
  const inferred = inferOutcomeFromLog(jobDir, typeof meta.executor === "string" ? meta.executor : null);
  const next = {
    ...meta,
    status: inferred ? inferred.status : "interrupted",
    exit_code: inferred ? inferred.exitCode : meta.exit_code,
    timeout_reason: inferred ? null : meta.timeout_reason ?? "worker_exited",
    finished_at: meta.finished_at ?? nowSec2
  };
  const tmp = `${metaPath}.${process.pid}.tmp`;
  try {
    fs20.writeFileSync(tmp, `${JSON.stringify(next, null, 2)}
`, "utf8");
    fs20.renameSync(tmp, metaPath);
    return true;
  } catch {
    try {
      fs20.unlinkSync(tmp);
    } catch {
    }
    return false;
  }
}
function metaMtimeSec(path20) {
  try {
    return fs20.statSync(path20).mtimeMs / 1e3;
  } catch {
    return null;
  }
}
function superviseRunningJob(jobDir, nowSec2) {
  const metaPath = path18.join(jobDir, "meta.json");
  let meta;
  try {
    const raw = JSON.parse(fs20.readFileSync(metaPath, "utf8"));
    if (!isDict12(raw)) return "skipped";
    meta = raw;
  } catch {
    return "skipped";
  }
  if (!RUNNING_STATUSES2.has(String(meta.status || "").toLowerCase())) {
    return "skipped";
  }
  const pid = Number(meta.pid);
  if (!pidAlive(Number.isInteger(pid) ? pid : null)) {
    return "skipped";
  }
  const createdAt = Number(meta.created_at ?? 0);
  if (!(createdAt > 0)) {
    return "skipped";
  }
  const stdoutPath = path18.join(jobDir, "stdout.log");
  const activityAt = metaMtimeSec(stdoutPath) ?? createdAt;
  let reason = null;
  const wallSec = Number(meta.timeout_sec);
  if (Number.isFinite(wallSec) && wallSec > 0 && nowSec2 - createdAt >= wallSec) {
    reason = "wall_clock";
  } else {
    const idleSec = Number(meta.idle_timeout_sec);
    if (Number.isFinite(idleSec) && idleSec > 0 && nowSec2 - activityAt >= idleSec) {
      reason = "idle";
    }
  }
  if (reason === null) {
    const stamp = new Date(activityAt * 1e3).toISOString();
    const existing = Date.parse(String(meta.heartbeat_at ?? ""));
    const ownerIsFresh = Number.isFinite(existing) && Math.abs(existing / 1e3 - activityAt) <= 30;
    if (!ownerIsFresh && meta.last_output_at !== stamp) {
      try {
        fs20.writeFileSync(
          `${metaPath}.${process.pid}.tmp`,
          `${JSON.stringify({ ...meta, last_output_at: stamp, heartbeat_at: stamp }, null, 2)}
`,
          "utf8"
        );
        fs20.renameSync(`${metaPath}.${process.pid}.tmp`, metaPath);
      } catch {
      }
    }
    return "ok";
  }
  try {
    process.kill(-pid, "SIGTERM");
  } catch {
    try {
      process.kill(pid, "SIGTERM");
    } catch {
    }
  }
  const next = {
    ...meta,
    status: "timed_out",
    timeout_reason: reason,
    finished_at: nowSec2,
    heartbeat_at: new Date(activityAt * 1e3).toISOString()
  };
  try {
    fs20.writeFileSync(`${metaPath}.${process.pid}.tmp`, `${JSON.stringify(next, null, 2)}
`, "utf8");
    fs20.renameSync(`${metaPath}.${process.pid}.tmp`, metaPath);
  } catch {
    return "skipped";
  }
  return "timed_out";
}
async function runNotifierTick(options = {}) {
  const stateDir = options.stateDir ?? resolveStateDir3();
  const appDataDir = options.appDataDir ?? path18.join(os9.homedir(), ".gemini", "antigravity");
  const idleGraceSec = options.idleGraceSec ?? DEFAULT_IDLE_GRACE_SEC;
  const coalesceSec = options.wakeCoalesceSec ?? DEFAULT_WAKE_COALESCE_SEC;
  const deliver = options.deliver ?? ((conversationId, message) => sendWake(conversationId, message));
  const nowSec2 = Date.now() / 1e3;
  const result = { sent: [], skipped: [] };
  const byConversation = /* @__PURE__ */ new Map();
  for (const jobDir of listJobDirs(stateDir)) {
    reconcileOrphanedJob(jobDir, nowSec2);
    superviseRunningJob(jobDir, nowSec2);
    const job = readJobSnapshot(jobDir);
    if (!job) continue;
    if (!TERMINAL_STATUSES2.has(job.status)) continue;
    if (job.notified_at !== null) continue;
    if (!job.origin_conversation_id) {
      result.skipped.push({ job_id: job.job_id, reason: "no origin conversation" });
      continue;
    }
    const transcript = conversationTranscriptPath(job.origin_conversation_id, appDataDir);
    if (alreadyAcknowledged(transcript, job.job_id)) {
      markNotified(jobDir, nowSec2);
      result.skipped.push({ job_id: job.job_id, reason: "already seen in transcript" });
      continue;
    }
    const currentAnchor = readWakeAnchor(job.origin_conversation_id, {
      appDataDir,
      nowSec: nowSec2
    });
    const abnormal = isAbnormalTerminalJob(job);
    if (!abnormal && wakeAnchorAdvanced(job.wake_anchor ?? null, currentAnchor)) {
      const lock = acquireLock(jobDir);
      if (!lock) {
        result.skipped.push({ job_id: job.job_id, reason: "notification lock held" });
        continue;
      }
      let deferred = false;
      try {
        const summary = readSummary(jobDir);
        const message = buildNotification([{ ...job, summary }], {
          maxChars: options.maxMessageChars
        });
        deferred = deferCompletion(stateDir, jobDir, job, message, nowSec2) !== null;
        if (deferred) {
          markWakeDeferred(jobDir, nowSec2, "user_moved_on");
        }
      } finally {
        releaseLock(lock);
      }
      result.skipped.push({
        job_id: job.job_id,
        reason: deferred ? "user_moved_on; deferred to inbox" : "deferral failed"
      });
      continue;
    }
    if (!conversationIdle(job.origin_conversation_id, transcript, nowSec2, {
      stateDir,
      graceSec: idleGraceSec
    })) {
      result.skipped.push({ job_id: job.job_id, reason: "conversation busy" });
      continue;
    }
    const bucket = byConversation.get(job.origin_conversation_id) ?? [];
    bucket.push({ dir: jobDir, job });
    byConversation.set(job.origin_conversation_id, bucket);
  }
  for (const [conversationId, entries] of byConversation) {
    const previousWake = lastWakeAt(stateDir, conversationId);
    if (previousWake !== null && nowSec2 - previousWake < coalesceSec) {
      result.skipped.push({
        job_id: entries.map((item) => item.job.job_id).join(","),
        reason: "recent wake-up; coalescing"
      });
      continue;
    }
    const claimed = [];
    for (const entry of entries) {
      const lock = acquireLock(entry.dir);
      if (!lock) continue;
      const summary = readSummary(entry.dir);
      claimed.push({ ...entry, job: { ...entry.job, summary }, lock });
    }
    if (claimed.length === 0) {
      continue;
    }
    const message = buildNotification(
      claimed.map((item) => item.job),
      { maxChars: options.maxMessageChars }
    );
    const wakeToken = beginWakeInflight(stateDir, conversationId);
    let delivered;
    try {
      delivered = await deliver(conversationId, message);
    } catch (error) {
      cancelWakeInflight(stateDir, conversationId, wakeToken);
      for (const item of claimed) releaseLock(item.lock);
      result.skipped.push({
        job_id: claimed.map((item) => item.job.job_id).join(","),
        reason: `delivery failed: ${error instanceof Error ? error.message : String(error)}`
      });
      continue;
    }
    if (!delivered.ok) {
      cancelWakeInflight(stateDir, conversationId, wakeToken);
      for (const item of claimed) releaseLock(item.lock);
      result.skipped.push({
        job_id: claimed.map((item) => item.job.job_id).join(","),
        reason: `delivery failed: ${delivered.detail}`
      });
      options.log?.(`[geminiron] wake-up failed for ${conversationId}: ${delivered.detail}`);
      continue;
    }
    for (const item of claimed) {
      markNotified(item.dir, nowSec2);
      releaseLock(item.lock);
    }
    stampWake(stateDir, conversationId, nowSec2);
    result.sent.push({
      conversation_id: conversationId,
      job_ids: claimed.map((item) => item.job.job_id),
      message
    });
  }
  return result;
}
async function reportPendingCompletions(options) {
  const conversationId = options.conversationId;
  if (!conversationId) {
    return { ok: false, reported: [], detail: "no active conversation" };
  }
  const id = options.id ?? options.jobId ?? null;
  const targetIds = new Set(
    (Array.isArray(options.ids) ? options.ids : []).map((value) => String(value ?? "").trim()).filter(Boolean)
  );
  let items = listPendingCompletions(options.stateDir, conversationId);
  if (id || targetIds.size > 0) {
    items = items.filter(
      (item) => id !== null && (item.id === id || item.job_id === id) || targetIds.has(item.id) || targetIds.has(item.job_id)
    );
  }
  if (items.length === 0) {
    return { ok: true, reported: [], detail: "no pending completions" };
  }
  const deliveredIds = items.map((item) => item.id);
  const message = items.map((item) => item.message).filter(Boolean).join("\n\n");
  const deliver = options.deliver ?? ((conversation, text2) => sendWake(conversation, text2));
  const wakeToken = beginWakeInflight(options.stateDir, conversationId);
  let delivered;
  try {
    delivered = await deliver(conversationId, message);
  } catch (error) {
    cancelWakeInflight(options.stateDir, conversationId, wakeToken);
    return {
      ok: false,
      reported: [],
      detail: error instanceof Error ? error.message : String(error)
    };
  }
  if (!delivered.ok) {
    cancelWakeInflight(options.stateDir, conversationId, wakeToken);
    return { ok: false, reported: [], detail: delivered.detail };
  }
  const nowSec2 = options.nowSec ?? Date.now() / 1e3;
  const confirmed = confirmPendingCompletions(options.stateDir, {
    conversationId,
    ids: deliveredIds,
    confirmedBy: "reported",
    nowSec: nowSec2
  });
  if (confirmed.length > 0) {
    syncSidebarTitleForConversation(options.stateDir, conversationId);
  }
  return { ok: true, reported: confirmed, detail: "reported" };
}
function startNotifier(options = {}) {
  let stopped = false;
  let running = false;
  const intervalMs = options.intervalMs ?? 2e3;
  const tick = async () => {
    if (stopped || running) return;
    running = true;
    try {
      await runNotifierTick(options);
    } catch (error) {
      options.log?.(`[geminiron] notifier error: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      running = false;
    }
  };
  const timer = setInterval(() => {
    void tick();
  }, intervalMs);
  timer.unref?.();
  void tick();
  return {
    stop: () => {
      stopped = true;
      clearInterval(timer);
    }
  };
}

// src/server.ts
var DEFAULT_PROTOCOL_VERSION = "2024-11-05";
var DASHBOARD_URI = "ui://geminiron/dashboard.html";
var SIDE_PANEL_URI = "ui://geminiron/side-panel.html";
var DASHBOARD_MIME_TYPE = "text/html;profile=mcp-app";
var SIDE_PANEL_META = {
  ui: { resourceUri: SIDE_PANEL_URI },
  "com.google.antigravity/ui": {
    entrypoints: [{ type: "aux_pane", title: "Agent Flow" }]
  }
};
var LOOP_PROPERTIES = {
  max_consecutive_errors: {
    type: "integer",
    default: 12,
    minimum: 0,
    maximum: 100,
    description: "Hard circuit breaker on consecutive tool/command errors (default 12; 0 disables). Trips with timeout_reason='loop_guard' when reached."
  },
  max_turns: {
    type: "integer",
    default: 0,
    minimum: 0,
    maximum: 1e3,
    description: "Optional hard cap on assistant turns (default 0 = no cap). Trips loop guard when reached."
  },
  allowed_paths: {
    type: "array",
    items: { type: "string" },
    description: "Optional repo-relative path prefixes; changes outside them warn the diff-scope check."
  }
};
var UNIFIED_SETTINGS_SCHEMA_PROPERTIES = {
  delegation_granularity: { type: "string", enum: ["coarse", "balanced", "fine"] },
  default_executor: { type: "string", enum: ["dsh", "claude", "codex"] },
  strict_delegate: {
    type: "boolean",
    default: true,
    description: "Hook guard: deny direct AGY code edits outside Brain artifacts (default true). Hot-reloaded by dist/hook-guard.mjs; env GEMINIRON_STRICT_DELEGATE wins."
  },
  poll_guard_enabled: {
    type: "boolean",
    default: true,
    description: "Hook guard: block raw executor log reads and poll loops (default true). Hot-reloaded by dist/hook-guard.mjs; env GEMINIRON_POLL_GUARD_DISABLE wins (inverted)."
  },
  context_warn_pct: { type: "integer", minimum: 30, maximum: 90 },
  context_critical_pct: { type: "integer", minimum: 40, maximum: 98 },
  ttl_warning_enabled: { type: "boolean" },
  ttl_warning_minutes: { type: "integer", minimum: 1, maximum: 30 },
  language: { type: "string", enum: ["auto", "zh", "en"] },
  developer_tools_enabled: {
    type: "boolean",
    default: false,
    description: "Expose developer-only cockpit controls (default false; persisted in config.json)."
  },
  sidebar_title_status: {
    type: "boolean",
    default: true,
    description: "Show live job-status prefixes (\u26A1/\u{1F534}/\u{1F514}) on left-sidebar conversation titles."
  },
  reset: {
    type: "boolean",
    default: false,
    description: "When true, restore every non-env-locked setting to its default instead of applying the patch."
  }
};
var DASHBOARD_FALLBACK_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Agent Flow</title>
  <style>
    body { margin: 0; font: 14px/1.5 system-ui, sans-serif; color: #e5e7eb; background: #111827; }
    main { max-width: 640px; margin: 48px auto; padding: 24px; border: 1px solid #374151; border-radius: 12px; }
    h1 { margin: 0 0 8px; font-size: 20px; }
    p { margin: 0; color: #9ca3af; }
  </style>
</head>
<body>
  <main>
    <h1>Agent Flow</h1>
    <p>The dashboard UI bundle is not installed yet. Re-run the plugin publish step to build <code>dist/ui/dashboard.html</code>.</p>
  </main>
</body>
</html>
`;
var DISPATCH_PROPERTIES = {
  executor: {
    type: "string",
    enum: ["dsh", "claude", "codex"],
    default: "dsh",
    description: "Which local agent CLI to invoke. Defaults to DeepSeek Harness (`dsh`) when omitted; `claude` and `codex` remain available."
  },
  prompt: {
    type: "string",
    description: "Self-contained task specification with goal, constraints, and acceptance checks."
  },
  cwd: {
    type: "string",
    description: "Absolute path to the target project or subdirectory."
  },
  role: {
    type: "string",
    enum: ["explorer", "implementer", "reviewer", "tester"],
    default: "implementer",
    description: "Task role. 'explorer' and 'reviewer' default to read_only mode."
  },
  mode: {
    type: "string",
    enum: ["read_only", "workspace_write"],
    description: "Optional explicit sandbox override."
  },
  use_worktree: {
    type: "boolean",
    default: false,
    description: "Run in an isolated Git worktree to prevent conflicts during parallel execution."
  },
  timeout_sec: {
    type: "integer",
    default: 14400,
    minimum: 30,
    maximum: 86400,
    description: "Hard wall-clock timeout in seconds (30..86400; default 4 hours)."
  },
  idle_timeout_sec: {
    type: "integer",
    default: 1080,
    minimum: 0,
    maximum: 7200,
    description: "Idle-output timeout in seconds (default 1080 / 18 minutes; 60..7200, or 0 to disable). Terminates the job when stdout/stderr stop growing for this long."
  },
  model: {
    type: "string",
    description: "Optional model override; omit to use the CLI's configured default model."
  },
  task_title: {
    type: "string",
    description: "Short human-readable title shown in the scheduler dashboard."
  },
  batch_id: {
    type: "string",
    description: "Optional scheduler batch/group identifier shared by related jobs."
  },
  phase: {
    type: "string",
    enum: ["explore", "plan", "execute", "review", "verify", "other"],
    description: "Workflow phase for scheduler grouping."
  },
  depends_on: {
    type: "array",
    items: { type: "string" },
    description: "Job IDs this task depends on."
  },
  assignment_reason: {
    type: "string",
    description: "Why this executor/role was chosen for the task."
  }
};
var TOOL_DEFINITIONS = [
  {
    name: "dispatch_task",
    description: "Asynchronously dispatch a codebase exploration, implementation, testing, or code-review task to a local DeepSeek Harness (`dsh`, default), Claude Code, or Codex CLI executor. Returns immediately with a job_id so long tasks never block or timeout.",
    inputSchema: {
      type: "object",
      properties: { ...DISPATCH_PROPERTIES, ...LOOP_PROPERTIES },
      required: ["prompt", "cwd"]
    }
  },
  {
    name: "wait_or_poll",
    description: "Wait up to 30 seconds for one or more dispatched jobs and return compact status, concise summary, changed files, and diffstat.",
    inputSchema: {
      type: "object",
      properties: {
        job_ids: {
          type: "array",
          items: { type: "string" },
          description: "List of job IDs to check."
        },
        wait_seconds: {
          type: "integer",
          default: 20,
          description: "Max seconds to block waiting for any running job to finish (0..30)."
        }
      },
      required: ["job_ids"]
    }
  },
  {
    name: "resume_task",
    description: "Continue a completed or failed job using its recorded session_id/thread_id so the local executor keeps full prior context without re-explaining background.",
    inputSchema: {
      type: "object",
      properties: {
        job_id: { type: "string", description: "Previous job_id to continue." },
        prompt: { type: "string", description: "Follow-up instruction or fix request." },
        timeout_sec: {
          type: "integer",
          default: 14400,
          minimum: 30,
          maximum: 86400,
          description: "Hard wall-clock timeout in seconds (30..86400; default 4 hours)."
        },
        idle_timeout_sec: {
          type: "integer",
          default: 1080,
          minimum: 0,
          maximum: 7200,
          description: "Idle-output timeout in seconds (default 1080 / 18 minutes; 60..7200, or 0 to disable). Terminates the job when stdout/stderr stop growing for this long."
        },
        ...LOOP_PROPERTIES
      },
      required: ["job_id", "prompt"]
    }
  },
  {
    name: "get_task_details",
    description: "Inspect bounded structured details for a job: status, telemetry, verification gates, diff scope, and the last message. `include_logs` (default false) or an explicit `log_tail_lines > 0` opts into capped log tails (600 chars/line, ~8KB stdout / ~4KB stderr).",
    inputSchema: {
      type: "object",
      properties: {
        job_id: { type: "string" },
        include_diff: { type: "boolean", default: false },
        diff_max_lines: { type: "integer", default: 250 },
        include_logs: {
          type: "boolean",
          default: false,
          description: "Include bounded stdout/stderr tails (default false to keep the payload small)."
        },
        log_tail_lines: {
          type: "integer",
          default: 0,
          description: "Explicit >0 also enables bounded log tails (capped per line and in total)."
        }
      },
      required: ["job_id"]
    }
  },
  {
    name: "merge_worktree",
    description: "Check and apply changes from a finished worktree job cleanly back onto the target repository without altering git commit history.",
    inputSchema: {
      type: "object",
      properties: {
        job_id: { type: "string" },
        cleanup: {
          type: "boolean",
          default: false,
          description: "If true and apply succeeds, remove the temporary worktree and branch."
        }
      },
      required: ["job_id"]
    }
  },
  {
    name: "manage_job",
    description: "List recent jobs, cancel a running job, clean up a job's temporary worktree, or resolve a terminal failure. `resolve` is Main-Brain-only: it marks a failed/timed-out job as resolved in job metadata so the cockpit stops raising its attention (no manual user dismiss button).",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["list", "cancel", "cleanup_worktree", "resolve"]
        },
        job_id: { type: "string" },
        reason: {
          type: "string",
          description: "Only for action='resolve': why the failure is considered handled. Persisted on the job."
        },
        limit: { type: "integer", default: 20 }
      },
      required: ["action"]
    }
  },
  {
    name: "open_dashboard",
    description: 'Open the Agent Flow scheduler dashboard focused on a project. Pass project_root with the current workspace root so the dashboard switches to and isolates that project. Pass project_root="__all__" for the cross-project view, or omit it to keep the last active project.',
    inputSchema: {
      type: "object",
      properties: {
        project_root: {
          type: "string",
          description: "Absolute path of the project to focus, or '__all__' for all projects."
        },
        cwd: {
          type: "string",
          description: "Alias for project_root; absolute path of the current workspace root."
        },
        batch_id: {
          type: "string",
          description: "Optional scheduler batch to focus. Omit to focus the most recent batch; pass '__all__' to show every batch in the project."
        },
        job_id: { type: "string", description: "Optional job to select." },
        limit: { type: "integer", default: 40 }
      }
    },
    // Omitting `entrypoints` renders the app inline in the chat conversation with
    // automatic height resizing instead of opening a separate aux-pane tab.
    _meta: { ui: { resourceUri: DASHBOARD_URI } }
  },
  {
    name: "open_side_panel",
    description: "Open the unified Agent Flow side panel (aux pane) focused on a project or batch. This is the single Side Panel cockpit, combining the scheduling topology with live Context & Usage telemetry: conversations, component breakdown, alerts, per-turn cache, and historical cost/usage windows. Every argument is optional, so the side pane's `+` menu can launch it with `{}`; use open_dashboard only for the inline card.",
    inputSchema: {
      type: "object",
      properties: {
        project_root: {
          type: "string",
          description: "Absolute path of the project to focus, or '__all__' for all projects."
        },
        cwd: {
          type: "string",
          description: "Alias for project_root; absolute path of the current workspace root."
        },
        batch_id: {
          type: "string",
          description: "Optional scheduler batch to focus; '__all__' shows every batch."
        },
        job_id: { type: "string", description: "Optional job to select." },
        conversation_id: {
          type: "string",
          description: "Optional conversation to pin the panel to. Omit to auto-follow the active conversation."
        },
        auto_follow: {
          type: "boolean",
          description: "Follow the globally freshest conversation across every project. Ignore the sticky project_root filter."
        },
        limit: { type: "integer", default: 40 }
      }
    },
    _meta: SIDE_PANEL_META
  },
  {
    name: "app_get_dashboard_state",
    description: "App-only dashboard data endpoint for the Agent Flow UI.",
    inputSchema: {
      type: "object",
      properties: {
        limit: { type: "integer", default: 40, description: "Maximum number of jobs to return." },
        selected_job_id: { type: "string", description: "Optional job ID to include details for." },
        batch_id: { type: "string", description: "Optional scheduler batch ID filter." },
        project_root: {
          type: "string",
          description: "Absolute path of the project to focus, or '__all__' for all projects."
        },
        scope: {
          type: "string",
          enum: ["session", "project"],
          description: "Session scope shows every task from one conversation across batches; project keeps legacy batch behaviour."
        },
        conversation_id: {
          type: "string",
          description: "Conversation to scope to when scope='session'."
        },
        auto_follow: {
          type: "boolean",
          description: "Follow the globally freshest live conversation across projects and scope to its project."
        }
      }
    },
    _meta: { ui: { visibility: ["model", "app"] } }
  },
  {
    name: "app_job_action",
    description: "App-only dashboard action endpoint for unified cockpit state, 0-token granularity changes, job details, cancellation, and worktree operations.",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: [
            "refresh",
            "cancel",
            "cleanup_worktree",
            "merge_worktree",
            "get_details",
            "set_granularity",
            "get_cockpit_state",
            "update_monitor_settings",
            "update_settings",
            "reset_settings",
            "probe_executors",
            "dismiss_attention",
            "report_pending",
            "dismiss_pending"
          ]
        },
        job_id: { type: "string" },
        pending_id: {
          type: "string",
          description: "Pending completion id (usually the job id) for report_pending/dismiss_pending; omit to act on the whole current session."
        },
        pending_ids: {
          type: "array",
          items: { type: "string" },
          description: "Exact pending completion ids to report/dismiss in one merged wake-up. Omit to act on the whole current session."
        },
        granularity: {
          type: "string",
          enum: ["coarse", "balanced", "fine"],
          description: "Task-splitting granularity for set_granularity (0 Gemini tokens)."
        },
        window: {
          type: "string",
          enum: ["5h", "since_reset", "today", "7d", "all"],
          description: "Context usage window for get_cockpit_state or update_monitor_settings."
        },
        conversation_id: {
          type: "string",
          description: "Optional conversation to focus for get_cockpit_state."
        },
        scope: {
          type: "string",
          enum: ["session", "project"],
          description: "Scope for cockpit/dashboard state. Side panel defaults to the current session."
        },
        reset: {
          type: "boolean",
          default: false,
          description: "When true, update_settings restores every non-env-locked default instead of saving a patch."
        },
        include_diff: { type: "boolean", default: true },
        cleanup: { type: "boolean", default: false },
        diff_max_lines: { type: "integer", default: 250 },
        log_tail_lines: { type: "integer", default: 80 },
        project_root: {
          type: "string",
          description: "Project scope for refresh; '__all__' for all projects."
        },
        auto_follow: {
          type: "boolean",
          description: "Follow the globally freshest live conversation across projects and scope to its project."
        },
        batch_id: { type: "string" },
        selected_job_id: { type: "string" },
        settings: {
          type: "object",
          description: "Partial unified settings patch for update_settings/update_monitor_settings, including developer_tools_enabled.",
          properties: UNIFIED_SETTINGS_SCHEMA_PROPERTIES,
          additionalProperties: true
        },
        node_id: {
          type: "string",
          description: "Optional folded topology node id for dismiss_attention."
        },
        force_refresh: {
          type: "boolean",
          default: true,
          description: "Bypass the capability cache for probe_executors."
        },
        limit: { type: "integer", default: 40 },
        surface: {
          type: "string",
          enum: ["inline", "side_panel"],
          default: "inline",
          description: "Which surface issued the action; echoed back so refreshes keep their surface."
        }
      },
      required: ["action"]
    },
    _meta: { ui: { visibility: ["model", "app"] } }
  },
  {
    name: "app_context_monitor_action",
    description: "App-only Context & Usage telemetry endpoint for the unified Agent Flow side panel: refresh and save settings with an optional conversation/window focus. It has no side-panel entrypoint of its own; the panel always opens through open_side_panel.",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["refresh", "update_settings", "reset_settings"],
          description: "refresh returns a fresh payload; update_settings persists then returns one; reset_settings restores every non-env-locked default."
        },
        conversation_id: { type: "string" },
        window: {
          type: "string",
          enum: ["5h", "since_reset", "today", "7d", "all"]
        },
        project_root: { type: "string" },
        reset: {
          type: "boolean",
          default: false,
          description: "When true, restore every non-env-locked default instead of saving a patch."
        },
        settings: {
          type: "object",
          description: "Partial settings patch for update_settings, including developer_tools_enabled.",
          properties: UNIFIED_SETTINGS_SCHEMA_PROPERTIES,
          additionalProperties: true
        }
      },
      required: ["action"]
    },
    // Antigravity only registers tools whose visibility includes "model" in its
    // per-server registry, so an app-only tool is reported as disabled when the
    // UI calls it via app.callServerTool. Keep "model" alongside "app" so the
    // schema is materialized and the endpoint stays reachable from the app.
    _meta: { ui: { visibility: ["model", "app"] } }
  },
  {
    name: "app_trajectory_action",
    description: "App-only Trajectory and Statistics endpoint for the GeminIron side panel. refresh returns the turn/step ledger plus whole-conversation stats read from the AGY transcript; step_detail returns one row's text, thinking, tool args and result on demand so the list payload stays small.",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["refresh", "step_detail", "executor_detail"],
          description: "refresh returns the paged ledger, stats and executor jobs; step_detail returns one row; executor_detail returns one job's stdout/stderr."
        },
        conversation_id: { type: "string" },
        project_root: { type: "string" },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 800,
          default: 160
        },
        before_step: {
          type: "integer",
          description: "Return rows older than this step_index; used by load-earlier paging."
        },
        step_index: {
          type: "integer",
          description: "Required for action=step_detail."
        },
        job_id: {
          type: "string",
          description: "Required for action=executor_detail."
        }
      },
      required: ["action"]
    },
    _meta: { ui: { visibility: ["model", "app"] } }
  }
];
function resolveStateDir4() {
  return resolveStateDir2(process.env);
}
function ensureServerStateDir(stateDir) {
  return ensureStateDir(stateDir);
}
function injectSurfaceMeta(html, surface) {
  const tag = `<meta name="agent-flow-surface" content="${surface}">`;
  const existing = /<meta\s+name=["']agent-flow-surface["'][^>]*>/i.exec(html);
  if (existing) {
    return html.slice(0, existing.index) + tag + html.slice(existing.index + existing[0].length);
  }
  const head = /<head[^>]*>/i.exec(html);
  if (head) {
    return html.slice(0, head.index + head[0].length) + tag + html.slice(head.index + head[0].length);
  }
  return tag + html;
}
function loadDashboardHtml(surface = "inline") {
  const override = process.env.GEMINIRON_DASHBOARD_HTML;
  const htmlPath = override ? path19.resolve(expandHome(override)) : path19.join(PLUGIN_ROOT, "dist", "ui", "dashboard.html");
  let html = DASHBOARD_FALLBACK_HTML;
  try {
    if (fs21.statSync(htmlPath).isFile()) {
      html = fs21.readFileSync(htmlPath, "utf8");
    }
  } catch {
  }
  return injectSurfaceMeta(html, surface);
}
function expandHome(value) {
  if (value === "~") {
    return process.env.HOME ?? value;
  }
  if (value.startsWith("~/")) {
    return path19.join(process.env.HOME ?? "~", value.slice(2));
  }
  return value;
}
function dashboardPayload(manager, options = {}) {
  const surface = options.surface ?? "inline";
  const projectArg = options.projectRoot || options.cwd || null;
  const conversationSource = options.conversationSource;
  const unbound = options.unbound === true;
  const pinnedScope = options.scope === null || options.scope === void 0 ? conversationSource === "explicit" || conversationSource === "host" ? "session" : null : options.scope;
  const state = manager.getDashboardState({
    limit: options.limit ?? 40,
    selectedJobId: options.jobId ?? null,
    batchId: options.batchId ?? null,
    projectRoot: projectArg,
    scope: pinnedScope,
    // The sentinel matches no real `origin_conversation_id`, so an unbound
    // panel's job list is genuinely empty rather than another session's work.
    conversationId: unbound ? UNBOUND_CONVERSATION_SENTINEL : options.conversationId ?? null,
    autoFollow: options.autoFollow === true
  });
  const activeProject = state.active_project ?? {};
  const activeRoot = activeProject.project_root;
  if (projectArg && activeRoot && activeRoot !== ALL_PROJECTS_ROOT) {
    manager.saveActiveContext(activeRoot, activeProject.project_name, state.focus_batch_id);
  }
  state.surface = surface;
  const conversationId = unbound ? "" : state.session?.conversation_id ?? manager.currentConversationId();
  const resolvedSource = unbound ? "unbound" : conversationSource ?? (options.conversationId ? "explicit" : conversationId ? "bound" : "none");
  if (state.session && typeof state.session === "object") {
    state.session.source = resolvedSource;
    state.session.pinned = !unbound && (resolvedSource === "explicit" || resolvedSource === "host");
    state.session.unbound = unbound;
    state.session.opened_at = unbound ? options.openedAt ?? manager.now() : null;
    if (unbound) {
      state.session.conversation_id = null;
      state.session.title = null;
    }
    if (!Array.isArray(state.session.recent_sessions)) {
      state.session.recent_sessions = [];
    }
  }
  pruneStalePendingCompletions(manager.stateDir, conversationId);
  const pending = pendingCompletionSummary(
    listPendingCompletions(manager.stateDir, conversationId)
  );
  state.pending_completions = pending;
  state.pending_completions_count = pending.length;
  const summary = {
    dashboard: surface === "side_panel" ? SIDE_PANEL_URI : DASHBOARD_URI,
    surface,
    active_project: activeProject,
    focus_batch_id: state.focus_batch_id,
    focus_job_id: state.focus_job_id,
    session: state.session ?? null,
    jobs: state.summary.total,
    running: state.summary.running,
    pending_completions: pending
  };
  return { _content: summary, _structured: state };
}
function contextMonitorPayload(monitor, options = {}) {
  const payload = monitor.snapshot(
    options.conversationId ?? null,
    options.window ?? null,
    options.projectRoot ?? null
  );
  const context = payload.context;
  const summary = {
    surface: payload.surface,
    conversation_id: payload.active_conversation_id,
    title: context.title,
    total_used_tokens: context.total_used_tokens,
    window_limit: context.window_limit,
    used_pct: context.used_pct,
    free_space_tokens: context.free_space_tokens,
    alerts: payload.alerts.length,
    window: payload.window
  };
  return { _content: summary, _structured: payload };
}
function trajectoryPayload(monitor, options = {}) {
  const payload = monitor.trajectorySnapshot({
    conversationId: options.conversationId ?? null,
    projectRoot: options.projectRoot ?? null,
    limit: options.limit,
    beforeStep: options.beforeStep ?? null
  });
  return {
    _content: {
      surface: payload.surface,
      conversation_id: payload.conversation_id,
      title: payload.title,
      total_steps: payload.total_steps,
      returned_steps: payload.returned_steps,
      truncated: payload.truncated,
      turns: payload.stats.turns,
      steps: payload.stats.steps,
      llm_ms: payload.stats.llm_ms,
      tool_ms: payload.stats.tool_ms,
      estimated: payload.stats.estimated,
      executors: payload.executors.length
    },
    _structured: payload
  };
}
function errorMessage2(error) {
  return error instanceof Error ? error.message : String(error);
}
var HOST_CONVERSATION_KEYS = [
  "conversation_id",
  "conversationId",
  "cascade_id",
  "cascadeId",
  "session_id",
  "sessionId"
];
function isRecord3(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function metaConversationId(meta, depth = 0) {
  if (!isRecord3(meta) || depth > 4) return null;
  for (const key of HOST_CONVERSATION_KEYS) {
    const value = meta[key];
    const id = normalizeConversationId(value);
    if (id) return id;
  }
  for (const value of Object.values(meta)) {
    if (isRecord3(value)) {
      const nested = metaConversationId(value, depth + 1);
      if (nested) return nested;
    }
  }
  return null;
}
function toolCallMeta(req, params) {
  const merged = {};
  for (const source of [req._meta, req.extra, params._meta, params.meta, params.extra]) {
    if (isRecord3(source)) Object.assign(merged, source);
  }
  return merged;
}
function conversationFromArgs(args) {
  for (const key of HOST_CONVERSATION_KEYS) {
    const id = normalizeConversationId(args[key]);
    if (id) return id;
  }
  return null;
}
function resolvePanelConversation(args, meta) {
  const explicit = conversationFromArgs(args);
  const host = explicit ? null : metaConversationId(meta);
  return { explicit, host };
}
function hasPanelOpenArguments(args) {
  for (const key of [
    "project_root",
    "projectRoot",
    "cwd",
    "batch_id",
    "batchId",
    "job_id",
    "jobId",
    "conversation_id",
    "conversationId",
    "cascade_id",
    "cascadeId",
    "session_id",
    "sessionId"
  ]) {
    const value = args[key];
    if (typeof value === "string" && value.trim()) return true;
  }
  return args.auto_follow === true || args.autoFollow === true;
}
function resolveOpenPanelOwner(manager, args, explicit, host) {
  if (explicit) return { conversationId: explicit, source: "explicit" };
  if (host) return { conversationId: host, source: "host" };
  if (!hasPanelOpenArguments(args)) {
    return { conversationId: null, source: "none" };
  }
  const intent = freshPanelOpenIntent(manager.stateDir, {
    now: manager.now(),
    projectRoot: args.project_root ?? args.projectRoot ?? args.cwd ?? null,
    batchId: args.batch_id ?? args.batchId ?? null
  });
  if (intent) return { conversationId: intent.conversation_id, source: "host" };
  return { conversationId: null, source: "none" };
}
function resolvePanelSession(args, meta) {
  return resolvePanelConversation(args, meta);
}
function startManagedSidebarTitleReconciler(manager) {
  const env = manager.environment();
  if (env.GEMINIRON_SIDEBAR_TITLE_RECONCILE_DISABLE === "1") return null;
  return startSidebarTitleReconciler(manager.stateDir, { env });
}
var MCPServer = class _MCPServer {
  manager;
  monitor;
  constructor(manager, monitor) {
    this.manager = manager;
    this.monitor = monitor ?? new ContextMonitor({ stateDir: manager.stateDir });
    this.manager.setCockpitStateBuilder(
      (options) => buildCockpitState(this.manager, this.monitor, options)
    );
  }
  /**
   * A sidebar-title toggle must take effect immediately: fire a background
   * re-sync of every tracked conversation after the setting is persisted.
   *
   * The manager's own environment (not the bare process env) is authoritative
   * so tests and embedded hosts observe their configured state dir/env.
   */
  syncSidebarTitlesIfPatched(patch) {
    if (!isRecord3(patch)) return;
    if (!("sidebar_title_status" in patch) && patch.reset !== true) return;
    void syncAllSidebarTitles(this.manager.stateDir, {
      env: this.manager.environment()
    }).catch(() => void 0);
  }
  /** Build the effective settings summary echoed by update_settings. */
  settingsSummary(settings) {
    return {
      delegation_granularity: settings.delegation_granularity,
      default_executor: settings.default_executor,
      strict_delegate: settings.strict_delegate,
      poll_guard_enabled: settings.poll_guard_enabled,
      context_warn_pct: settings.context_warn_pct,
      context_critical_pct: settings.context_critical_pct,
      ttl_warning_enabled: settings.ttl_warning_enabled,
      ttl_warning_minutes: settings.ttl_warning_minutes,
      language: settings.language,
      developer_tools_enabled: settings.developer_tools_enabled,
      sidebar_title_status: settings.sidebar_title_status,
      env_overrides: settings.env_overrides ?? {}
    };
  }
  async handleRequest(req) {
    const reqId = req.id ?? null;
    const method = typeof req.method === "string" ? req.method : "";
    const params = req.params && typeof req.params === "object" ? req.params : {};
    if (reqId === null || reqId === void 0) {
      return null;
    }
    try {
      if (method === "initialize") {
        const clientProto = params.protocolVersion || DEFAULT_PROTOCOL_VERSION;
        return _MCPServer.ok(reqId, {
          protocolVersion: clientProto,
          capabilities: { tools: {}, resources: {} },
          serverInfo: { name: SERVER_NAME, version: SERVER_VERSION }
        });
      }
      if (method === "ping") {
        return _MCPServer.ok(reqId, {});
      }
      if (method === "tools/list") {
        return _MCPServer.ok(reqId, { tools: TOOL_DEFINITIONS });
      }
      if (method === "resources/list") {
        return _MCPServer.ok(reqId, {
          resources: [
            {
              uri: DASHBOARD_URI,
              name: "Agent Flow",
              description: "Agent Flow living canvas for local executor jobs and batches.",
              mimeType: DASHBOARD_MIME_TYPE,
              _meta: { ui: { prefersBorder: false } }
            },
            {
              uri: SIDE_PANEL_URI,
              name: "Agent Flow Side Panel",
              description: "Unified Agent Flow cockpit: scheduling topology plus live Context & Usage telemetry.",
              mimeType: DASHBOARD_MIME_TYPE,
              _meta: { ui: { prefersBorder: false } }
            }
          ]
        });
      }
      if (method === "resources/read") {
        const uri = params.uri;
        let surface;
        if (uri === DASHBOARD_URI) {
          surface = "inline";
        } else if (uri === SIDE_PANEL_URI) {
          surface = "side_panel";
        } else {
          return _MCPServer.err(reqId, -32002, `Resource not found: ${uri}`);
        }
        return _MCPServer.ok(reqId, {
          contents: [
            {
              uri,
              mimeType: DASHBOARD_MIME_TYPE,
              text: loadDashboardHtml(surface),
              _meta: { ui: { prefersBorder: false } }
            }
          ]
        });
      }
      if (method === "prompts/list") {
        return _MCPServer.ok(reqId, { prompts: [] });
      }
      if (method === "tools/call") {
        const name = params.name ?? "";
        const args = params.arguments && typeof params.arguments === "object" ? params.arguments : {};
        const result = await this.callTool(name, args, toolCallMeta(req, params));
        if (result && typeof result === "object" && result._content !== null && result._content !== void 0 && result._structured !== null && result._structured !== void 0) {
          return _MCPServer.ok(reqId, {
            content: [{ type: "text", text: JSON.stringify(result._content, null, 2) }],
            structuredContent: result._structured,
            isError: result._isError === true
          });
        }
        return _MCPServer.ok(reqId, {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
          isError: result && typeof result === "object" && result._isError === true
        });
      }
      return _MCPServer.err(reqId, -32601, `Method not found: ${method}`);
    } catch (error) {
      if (method === "tools/call") {
        return _MCPServer.ok(reqId, {
          content: [{ type: "text", text: `Tool error: ${errorMessage2(error)}` }],
          isError: true
        });
      }
      return _MCPServer.err(reqId, -32e3, errorMessage2(error));
    }
  }
  async callTool(name, args, meta = {}) {
    const { explicit: explicitConversationId, host: hostMetaConversationId } = resolvePanelSession(args, meta);
    const autoFollow = args.auto_follow === true || args.autoFollow === true;
    const hostConversationId = autoFollow && !explicitConversationId ? null : hostMetaConversationId;
    const requestedConversationId = explicitConversationId ?? hostConversationId;
    if (name === "dispatch_task") {
      const result = this.manager.dispatchTask({
        executor: args.executor,
        prompt: args.prompt,
        cwd: args.cwd,
        role: args.role ?? "implementer",
        mode: args.mode ?? null,
        useWorktree: Boolean(args.use_worktree ?? false),
        timeoutSec: Number(args.timeout_sec ?? 14400),
        model: args.model ?? null,
        taskTitle: args.task_title ?? null,
        batchId: args.batch_id ?? null,
        phase: args.phase ?? null,
        dependsOn: args.depends_on ?? null,
        assignmentReason: args.assignment_reason ?? null,
        idleTimeoutSec: args.idle_timeout_sec !== null && args.idle_timeout_sec !== void 0 ? Number(args.idle_timeout_sec) : null,
        maxConsecutiveErrors: args.max_consecutive_errors ?? null,
        maxTurns: args.max_turns ?? null,
        allowedPaths: args.allowed_paths ?? null,
        // Only an explicit tool argument may claim the wake origin. Host
        // transport metadata is used for panel focus, never for wake routing.
        originConversationId: explicitConversationId ?? this.manager.currentConversationId()
      });
      const pending = pendingCompletionSummary(
        listPendingCompletions(
          this.manager.stateDir,
          explicitConversationId ?? this.manager.currentConversationId()
        )
      );
      if (pending.length > 0) {
        result.pending_completions = pending;
      }
      return result;
    }
    if (name === "wait_or_poll") {
      const jobs = await this.manager.waitOrPoll(args.job_ids, args.wait_seconds ?? 20);
      return { jobs };
    }
    if (name === "resume_task") {
      return this.manager.resumeTask({
        jobId: args.job_id,
        prompt: args.prompt,
        timeoutSec: Number(args.timeout_sec ?? 14400),
        taskTitle: args.task_title ?? null,
        batchId: args.batch_id ?? null,
        phase: args.phase ?? null,
        idleTimeoutSec: args.idle_timeout_sec !== null && args.idle_timeout_sec !== void 0 ? Number(args.idle_timeout_sec) : null,
        maxConsecutiveErrors: args.max_consecutive_errors ?? null,
        maxTurns: args.max_turns ?? null,
        allowedPaths: args.allowed_paths ?? null,
        originConversationId: this.manager.currentConversationId()
      });
    }
    if (name === "get_task_details") {
      return this.manager.get_task_details(args.job_id, {
        includeDiff: Boolean(args.include_diff ?? false),
        diffMaxLines: Number(args.diff_max_lines ?? 250),
        includeLogs: Boolean(args.include_logs ?? false),
        logTailLines: args.log_tail_lines !== void 0 && args.log_tail_lines !== null ? Number(args.log_tail_lines) : void 0
      });
    }
    if (name === "merge_worktree") {
      return this.manager.mergeWorktree(args.job_id, Boolean(args.cleanup ?? false));
    }
    if (name === "manage_job") {
      return this.manager.manageJob(
        args.action,
        args.job_id ?? null,
        Number(args.limit ?? 20),
        { reason: args.reason ?? null }
      );
    }
    if (name === "open_dashboard" || name === "open_side_panel") {
      const sidePanel = name === "open_side_panel";
      const owner = sidePanel ? resolveOpenPanelOwner(
        this.manager,
        args,
        explicitConversationId,
        hostConversationId
      ) : {
        conversationId: requestedConversationId,
        source: explicitConversationId ? "explicit" : hostConversationId ? "host" : "none"
      };
      const unbound = sidePanel && owner.conversationId === null;
      const openedAt = unbound ? this.manager.now() : null;
      return dashboardPayload(this.manager, {
        surface: sidePanel ? "side_panel" : "inline",
        projectRoot: args.project_root ?? null,
        cwd: args.cwd ?? null,
        batchId: args.batch_id ?? null,
        jobId: args.job_id ?? null,
        scope: sidePanel || owner.conversationId ? "session" : args.scope ?? null,
        conversationId: owner.conversationId,
        conversationSource: owner.source,
        unbound,
        openedAt,
        // A bare manual open must not leak the sticky project's jobs either: the
        // scope is the unbound sentinel, and auto-follow only starts after the
        // user picks a session or turns on "Follow active session".
        autoFollow: unbound ? false : autoFollow,
        limit: Number(args.limit ?? 40)
      });
    }
    if (name === "app_get_dashboard_state") {
      const unboundSinceRaw = args.unbound_since;
      const unboundSince = typeof unboundSinceRaw === "number" && Number.isFinite(unboundSinceRaw) ? unboundSinceRaw : null;
      const requestIsUnbound = unboundSince !== null && !requestedConversationId;
      const boundPanel = requestIsUnbound ? panelActivitySince(this.manager.stateDir, unboundSince) : null;
      const unbound = requestIsUnbound && boundPanel === null;
      const dashboardSource = explicitConversationId ? "explicit" : hostConversationId || boundPanel ? "host" : null;
      const autoTarget = !unbound && autoFollow && !requestedConversationId ? resolveAutoFollowTarget(this.manager, this.monitor, {
        fallbackProjectRoot: args.project_root ?? null
      }) : null;
      const effectiveConversationId = unbound ? null : requestedConversationId ?? boundPanel?.conversation_id ?? autoTarget?.conversationId ?? null;
      const effectiveProjectRoot = unbound ? args.project_root ?? null : boundPanel?.project_root ?? autoTarget?.projectRoot ?? args.project_root ?? null;
      const state = this.manager.getDashboardState({
        limit: Number(args.limit ?? 40),
        selectedJobId: args.selected_job_id ?? null,
        batchId: args.batch_id ?? null,
        // Auto-follow ignores the sticky project filter; the resolved session's
        // own project scopes the jobs/project header instead.
        projectRoot: effectiveProjectRoot,
        scope: args.scope ?? (dashboardSource || effectiveConversationId || autoFollow || unbound ? "session" : null),
        conversationId: unbound ? UNBOUND_CONVERSATION_SENTINEL : effectiveConversationId,
        autoFollow: !unbound && autoFollow && !effectiveConversationId
      });
      if (unbound && state.session && typeof state.session === "object") {
        state.session.conversation_id = null;
        state.session.title = null;
      }
      if (state.session && typeof state.session === "object") {
        state.session.source = unbound ? "unbound" : dashboardSource ?? autoTarget?.source ?? (state.session.conversation_id ? "bound" : "none");
        state.session.pinned = !unbound && dashboardSource !== null;
        state.session.unbound = unbound;
        state.session.opened_at = unbound ? unboundSince : null;
        state.session.auto_follow = !unbound && autoFollow && dashboardSource === null;
        state.session.project_root = effectiveProjectRoot;
        if (!Array.isArray(state.session.recent_sessions)) {
          state.session.recent_sessions = [];
        }
      }
      if ((autoFollow || unbound) && dashboardSource === null) {
        const cockpit = buildCockpitState(this.manager, this.monitor, {
          projectRoot: args.project_root ?? null,
          conversationId: requestedConversationId,
          hostConversationId,
          scope: "session",
          limit: Number(args.limit ?? 40),
          autoFollow: unbound ? false : true,
          unboundSince: unbound ? unboundSince : null
        });
        if (state.session && typeof state.session === "object") {
          state.session.recent_sessions = cockpit.session.recent_sessions;
        }
      }
      const summary = {
        generated_at: state.generated_at,
        active_project: state.active_project ?? null,
        jobs: state.summary.total,
        running: state.summary.running
      };
      return { _content: summary, _structured: state };
    }
    if (name === "app_job_action") {
      if (args.action === "report_pending" || args.action === "dismiss_pending") {
        const rawConversationId = requestedConversationId ?? this.manager.currentConversationId();
        const conversationId = typeof rawConversationId === "string" && rawConversationId.trim() ? rawConversationId.trim() : null;
        const rawPendingId = args.pending_id ?? args.pendingId ?? args.job_id ?? null;
        const pendingId = typeof rawPendingId === "string" && rawPendingId.trim() ? rawPendingId.trim() : null;
        const rawPendingIds = args.pending_ids ?? args.pendingIds;
        const pendingIds = Array.isArray(rawPendingIds) ? rawPendingIds.map((value) => String(value ?? "").trim()).filter(Boolean) : [];
        let outcome;
        try {
          if (args.action === "report_pending") {
            const reported = await reportPendingCompletions({
              stateDir: this.manager.stateDir,
              conversationId,
              id: pendingId,
              ids: pendingIds
            });
            outcome = {
              ok: reported.ok,
              reported: pendingCompletionSummary(reported.reported),
              detail: reported.detail
            };
          } else {
            if (!conversationId && !pendingId && pendingIds.length === 0) {
              outcome = {
                ok: false,
                confirmed: [],
                detail: "conversation_id or pending_id/pending_ids is required to dismiss pending completions"
              };
            } else {
              const confirmed = confirmPendingCompletions(this.manager.stateDir, {
                conversationId,
                id: pendingId,
                ids: pendingIds,
                confirmedBy: "dismissed"
              });
              if (confirmed.length > 0) {
                void syncSidebarTitleForConversation(
                  this.manager.stateDir,
                  conversationId,
                  { env: this.manager.environment() }
                );
              }
              outcome = {
                ok: true,
                confirmed: pendingCompletionSummary(confirmed),
                detail: confirmed.length ? "dismissed" : "no pending completions"
              };
            }
          }
        } catch (error) {
          outcome = { ok: false, detail: errorMessage2(error) };
        }
        const cockpitState = buildCockpitState(this.manager, this.monitor, {
          projectRoot: args.project_root ?? null,
          batchId: args.batch_id ?? null,
          window: args.window ?? null,
          conversationId: explicitConversationId,
          hostConversationId,
          limit: Number(args.limit ?? 40),
          selectedJobId: args.selected_job_id ?? null
        });
        return {
          _content: {
            ...outcome,
            ok: outcome.ok,
            action: args.action,
            conversation_id: conversationId,
            pending_ids: pendingIds
          },
          _structured: cockpitState,
          _isError: outcome.ok !== true
        };
      }
      if (args.action === "get_cockpit_state") {
        const unboundSinceRaw2 = args.unbound_since;
        const unboundSince2 = typeof unboundSinceRaw2 === "number" && Number.isFinite(unboundSinceRaw2) ? unboundSinceRaw2 : null;
        const cockpitState = buildCockpitState(this.manager, this.monitor, {
          projectRoot: args.project_root ?? null,
          batchId: args.batch_id ?? null,
          window: args.window ?? null,
          conversationId: explicitConversationId,
          hostConversationId,
          scope: args.scope ?? null,
          limit: Number(args.limit ?? 40),
          selectedJobId: args.selected_job_id ?? null,
          autoFollow,
          unboundSince: unboundSince2 !== null && !explicitConversationId && !hostConversationId ? unboundSince2 : null
        });
        return {
          _content: {
            ok: true,
            priority_state: cockpitState.priority_state,
            jobs: cockpitState.dashboard.summary.total
          },
          _structured: cockpitState
        };
      }
      if (args.action === "update_settings" || args.action === "update_monitor_settings" || args.action === "reset_settings") {
        const settingsPatch = args.settings;
        const wantsReset = args.reset === true || args.action === "reset_settings" || isRecord3(settingsPatch) && settingsPatch.reset === true;
        if (!wantsReset && (typeof settingsPatch !== "object" || settingsPatch === null || Array.isArray(settingsPatch))) {
          return {
            ok: false,
            action: args.action,
            error: "settings must be an object.",
            _isError: true
          };
        }
        try {
          const effectivePatch = isRecord3(settingsPatch) ? settingsPatch : {};
          let savedSettings;
          if (wantsReset) {
            resetUnifiedSettings(this.manager.stateDir, {
              env: this.manager.environment(),
              pluginRoot: this.manager.pluginRoot
            });
            savedSettings = this.monitor.loadSettings({
              env: this.manager.environment(),
              pluginRoot: this.manager.pluginRoot
            });
          } else {
            savedSettings = this.monitor.updateSettings(effectivePatch);
          }
          this.syncSidebarTitlesIfPatched(
            wantsReset ? { ...effectivePatch, reset: true } : effectivePatch
          );
          const cockpitState = buildCockpitState(this.manager, this.monitor, {
            projectRoot: args.project_root ?? null,
            batchId: args.batch_id ?? null,
            window: args.window ?? null,
            conversationId: explicitConversationId,
            hostConversationId,
            scope: args.scope ?? null,
            limit: Number(args.limit ?? 40),
            selectedJobId: args.selected_job_id ?? null
          });
          const settings = { ...cockpitState.settings };
          for (const key of Object.keys(effectivePatch)) {
            if (!(key in settings) && key in savedSettings) {
              settings[key] = savedSettings[key];
            }
          }
          cockpitState.settings = settings;
          if (cockpitState.context && typeof cockpitState.context === "object") {
            cockpitState.context.settings = {
              ...cockpitState.context.settings ?? {},
              ...settings
            };
          }
          cockpitState.default_executor = String(settings.default_executor ?? "dsh");
          cockpitState.delegation_granularity = String(
            settings.delegation_granularity ?? "balanced"
          );
          const settingsSummary = this.settingsSummary(settings);
          return {
            ok: true,
            action: args.action,
            reset: wantsReset,
            settings,
            settings_summary: settingsSummary,
            _content: {
              ok: true,
              action: args.action,
              reset: wantsReset,
              settings,
              settings_summary: settingsSummary,
              default_executor: cockpitState.default_executor,
              delegation_granularity: cockpitState.delegation_granularity,
              priority_state: cockpitState.priority_state,
              jobs: cockpitState.dashboard.summary.total
            },
            _structured: cockpitState
          };
        } catch (error) {
          return {
            ok: false,
            action: args.action,
            error: errorMessage2(error),
            _isError: true
          };
        }
      }
      if (args.action === "probe_executors") {
        try {
          const capabilities = await probeEnvironmentCapabilitiesAsync({
            forceRefresh: args.force_refresh !== false,
            env: this.manager.environment(),
            stateDir: this.manager.stateDir,
            pluginRoot: this.manager.pluginRoot,
            defaultExecutor: this.manager.getDefaultExecutor()
          });
          const cockpitState = buildCockpitState(this.manager, this.monitor, {
            projectRoot: args.project_root ?? null,
            batchId: args.batch_id ?? null,
            window: args.window ?? null,
            conversationId: explicitConversationId,
            hostConversationId,
            scope: args.scope ?? null,
            limit: Number(args.limit ?? 40),
            selectedJobId: args.selected_job_id ?? null
          });
          cockpitState.executors = capabilities.executors ?? [];
          cockpitState.capabilities = capabilities;
          return {
            ok: true,
            action: "probe_executors",
            executors: capabilities.executors ?? [],
            capabilities,
            _content: {
              ok: true,
              action: "probe_executors",
              executors: capabilities.executors ?? [],
              capabilities
            },
            _structured: cockpitState
          };
        } catch (error) {
          return {
            ok: false,
            action: "probe_executors",
            error: errorMessage2(error),
            _isError: true
          };
        }
      }
      if (args.action === "dismiss_attention") {
        const jobId = String(args.job_id ?? "").trim();
        if (!jobId) {
          return {
            ok: false,
            action: "dismiss_attention",
            error: "job_id is required for dismiss_attention.",
            _isError: true
          };
        }
        try {
          const conversationId = requestedConversationId ?? this.manager.resolveAutoFollowConversation(args.project_root ?? null);
          const dismissed = dismissAttention(this.manager.stateDir, {
            jobId,
            nodeId: args.node_id ?? null,
            conversationId,
            dismissedAt: this.manager.now()
          });
          const cockpitState = buildCockpitState(this.manager, this.monitor, {
            projectRoot: args.project_root ?? null,
            batchId: args.batch_id ?? null,
            window: args.window ?? null,
            conversationId,
            scope: args.scope ?? null,
            limit: Number(args.limit ?? 40),
            selectedJobId: args.selected_job_id ?? null
          });
          return {
            ok: true,
            action: "dismiss_attention",
            dismissed,
            attention_open_count: cockpitState.attention_open_count,
            _content: {
              ok: true,
              action: "dismiss_attention",
              dismissed,
              attention_open_count: cockpitState.attention_open_count
            },
            _structured: cockpitState
          };
        } catch (error) {
          return {
            ok: false,
            action: "dismiss_attention",
            error: errorMessage2(error),
            _isError: true
          };
        }
      }
      const unboundSinceRaw = args.unbound_since;
      const unboundSince = typeof unboundSinceRaw === "number" && Number.isFinite(unboundSinceRaw) ? unboundSinceRaw : null;
      const requestIsUnbound = unboundSince !== null && !requestedConversationId;
      const boundPanel = requestIsUnbound ? panelActivitySince(this.manager.stateDir, unboundSince) : null;
      const unbound = requestIsUnbound && boundPanel === null;
      const autoTarget = !unbound && autoFollow && !requestedConversationId && args.action === "refresh" ? resolveAutoFollowTarget(this.manager, this.monitor, {
        fallbackProjectRoot: args.project_root ?? null,
        window: args.window ?? null
      }) : null;
      const effectiveProjectRoot = boundPanel?.project_root ?? autoTarget?.projectRoot ?? args.project_root ?? null;
      const effectiveConversationId = unbound ? UNBOUND_CONVERSATION_SENTINEL : requestedConversationId ?? boundPanel?.conversation_id ?? autoTarget?.conversationId ?? null;
      const result = this.manager.appJobAction({
        action: args.action,
        jobId: args.job_id ?? null,
        granularity: args.granularity ?? null,
        includeDiff: Boolean(args.include_diff ?? true),
        cleanup: Boolean(args.cleanup ?? false),
        diffMaxLines: Number(args.diff_max_lines ?? 250),
        logTailLines: Number(args.log_tail_lines ?? 80),
        surface: args.surface ?? "inline",
        projectRoot: effectiveProjectRoot,
        batchId: args.batch_id ?? null,
        selectedJobId: args.selected_job_id ?? null,
        limit: Number(args.limit ?? 40),
        window: args.window ?? null,
        conversationId: effectiveConversationId,
        scope: args.scope ?? null,
        settings: args.settings ?? null,
        nodeId: args.node_id ?? null,
        forceRefresh: args.force_refresh !== false,
        autoFollow: !unbound && autoFollow && !effectiveConversationId,
        unboundSince: unbound ? unboundSince : null
      });
      if (isRecord3(result?._structured)) {
        const dashboardState = result._structured;
        if (isRecord3(dashboardState.session)) {
          if (unbound) {
            dashboardState.session.conversation_id = null;
            dashboardState.session.title = null;
            dashboardState.session.source = "unbound";
            dashboardState.session.pinned = false;
            dashboardState.session.unbound = true;
            dashboardState.session.opened_at = unboundSince;
          } else {
            dashboardState.session.unbound = false;
            dashboardState.session.opened_at = null;
            if (boundPanel) {
              dashboardState.session.conversation_id = boundPanel.conversation_id;
              dashboardState.session.source = "host";
              dashboardState.session.pinned = true;
            }
          }
        }
      }
      return result;
    }
    if (name === "app_context_monitor_action") {
      const action = args.action;
      if (action === "update_settings") {
        if (args.reset === true || isRecord3(args.settings) && args.settings.reset === true) {
          resetUnifiedSettings(this.manager.stateDir, {
            env: this.manager.environment(),
            pluginRoot: this.manager.pluginRoot
          });
          this.syncSidebarTitlesIfPatched({ reset: true });
        } else {
          this.monitor.updateSettings(args.settings ?? {});
          this.syncSidebarTitlesIfPatched(args.settings);
        }
      } else if (action === "reset_settings") {
        resetUnifiedSettings(this.manager.stateDir, {
          env: this.manager.environment(),
          pluginRoot: this.manager.pluginRoot
        });
        this.syncSidebarTitlesIfPatched({ reset: true });
      } else if (action !== "refresh") {
        throw new Error(`Unknown context monitor action: ${action}`);
      }
      return contextMonitorPayload(this.monitor, {
        conversationId: requestedConversationId,
        window: args.window ?? null,
        projectRoot: args.project_root ?? null
      });
    }
    if (name === "app_trajectory_action") {
      const action = args.action;
      if (action === "refresh") {
        return trajectoryPayload(this.monitor, {
          conversationId: requestedConversationId,
          projectRoot: args.project_root ?? null,
          limit: Number(args.limit ?? 160),
          beforeStep: args.before_step === null || args.before_step === void 0 ? null : Number(args.before_step)
        });
      }
      if (action === "step_detail") {
        const conversationId = String(requestedConversationId ?? "");
        const stepIndex = Number(args.step_index);
        if (!conversationId) {
          throw new Error("step_detail requires conversation_id");
        }
        if (!Number.isFinite(stepIndex)) {
          throw new Error("step_detail requires step_index");
        }
        const detail = this.monitor.trajectoryStepDetail(conversationId, Math.trunc(stepIndex));
        if (detail === null) {
          throw new Error(`Unknown trajectory step: ${conversationId}#${stepIndex}`);
        }
        return {
          _content: {
            surface: detail.surface,
            conversation_id: detail.conversation_id,
            step_index: detail.step_index,
            kind: detail.kind,
            label: detail.label,
            text_len: detail.text.length,
            thinking_len: detail.thinking.length,
            tool_calls: detail.tool_calls.length
          },
          _structured: detail
        };
      }
      if (action === "executor_detail") {
        const jobId = String(args.job_id ?? "");
        if (!jobId) {
          throw new Error("executor_detail requires job_id");
        }
        const detail = this.monitor.trajectoryExecutorDetail(jobId);
        if (detail === null) {
          throw new Error(`Unknown executor job: ${jobId}`);
        }
        return {
          _content: {
            surface: detail.surface,
            job_id: detail.job_id,
            stdout_len: detail.stdout.length,
            stderr_len: detail.stderr.length,
            truncated: detail.truncated
          },
          _structured: detail
        };
      }
      throw new Error(`Unknown trajectory action: ${action}`);
    }
    throw new Error(`Unknown tool: ${name}`);
  }
  static ok(reqId, result) {
    return { jsonrpc: "2.0", id: reqId, result };
  }
  static err(reqId, code, message) {
    return { jsonrpc: "2.0", id: reqId, error: { code, message } };
  }
};
async function writeResponse(response) {
  const payload = `${JSON.stringify(response)}
`;
  if (!process.stdout.write(payload)) {
    await new Promise((resolve8) => process.stdout.once("drain", resolve8));
  }
}
async function main() {
  process.stdout.on("error", (err) => {
    if (err.code === "EPIPE") {
      process.exit(0);
    }
  });
  const manager = new JobManager(ensureStateDir(resolveStateDir4()));
  const server = new MCPServer(manager);
  const bridge = new CockpitHttpBridge(manager, server.monitor);
  let notifier = null;
  if (normalizeBooleanSetting(process.env.GEMINIRON_NOTIFIER_DISABLE) !== true) {
    notifier = startNotifier({
      stateDir: manager.stateDir,
      log: (line) => process.stderr.write(`${line}
`)
    });
  }
  const sidebarReconciler = startManagedSidebarTitleReconciler(manager);
  let shuttingDown = false;
  const shutdown = async (code = 0) => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    sidebarReconciler?.stop();
    notifier?.stop();
    try {
      await bridge.stop();
    } catch {
    }
    process.exit(code);
  };
  process.once("SIGINT", () => {
    void shutdown(0);
  });
  process.once("SIGTERM", () => {
    void shutdown(0);
  });
  if (bridge.enabled) {
    try {
      await bridge.start();
    } catch (error) {
      process.stderr.write(`[geminiron] cockpit bridge disabled: ${errorMessage2(error)}
`);
    }
  }
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  for await (const rawLine of rl) {
    const line = rawLine.trim();
    if (!line) {
      continue;
    }
    let response;
    try {
      const req = JSON.parse(line);
      response = await server.handleRequest(req);
    } catch (error) {
      response = {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: `Parse error: ${errorMessage2(error)}` }
      };
    }
    if (response !== null) {
      await writeResponse(response);
    }
  }
  await shutdown(0);
}
function isEntrypoint() {
  const base = path19.basename(process.argv[1] ?? "");
  return base === "server.mjs" && fileURLToPath3(import.meta.url).endsWith("server.mjs");
}
if (isEntrypoint()) {
  void main();
}
export {
  DASHBOARD_FALLBACK_HTML,
  DASHBOARD_MIME_TYPE,
  DASHBOARD_URI,
  DEFAULT_PROTOCOL_VERSION,
  JobManager,
  MCPServer,
  SERVER_NAME,
  SERVER_VERSION,
  SIDE_PANEL_META,
  SIDE_PANEL_URI,
  TOOL_DEFINITIONS,
  ensureServerStateDir,
  loadDashboardHtml,
  main,
  metaConversationId,
  resolveStateDir4 as resolveStateDir,
  startManagedSidebarTitleReconciler
};
