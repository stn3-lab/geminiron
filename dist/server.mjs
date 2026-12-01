#!/usr/bin/env node

// src/server.ts
import * as fs11 from "node:fs";
import * as path10 from "node:path";
import { fileURLToPath as fileURLToPath3 } from "node:url";
import * as readline from "node:readline";

// src/context_monitor.ts
import * as fs3 from "node:fs";
import * as os from "node:os";
import * as path2 from "node:path";
import { fileURLToPath } from "node:url";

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
function atomicWriteText(filePath, content) {
  const dir = path.dirname(filePath);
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
  return new Promise((resolve7) => setTimeout(resolve7, ms));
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
function analyzeStdout(path11, executor) {
  const signature = fileStatSig(path11);
  if (!signature) {
    return emptyAnalysis();
  }
  const key = String(path11);
  const cached = CACHE.get(key);
  if (cached && cached.size === signature.size && cached.mtimeNs === signature.mtimeNs) {
    return cached.analysis;
  }
  const text2 = readBounded(path11);
  let analysis;
  if (executor === "claude") {
    analysis = parseClaude(text2);
  } else if (executor === "codex") {
    analysis = parseCodex(text2);
  } else {
    analysis = parseGeneric();
  }
  CACHE.set(key, { size: signature.size, mtimeNs: signature.mtimeNs, analysis });
  return analysis;
}
function readTelemetry(path11, executor) {
  return { ...analyzeStdout(path11, executor).telemetry };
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
function matchesPrefix(path11, prefix) {
  const cleaned = prefix.trim().replace(/^\/+|\/+$/g, "");
  if (!cleaned || cleaned === ".") {
    return true;
  }
  return path11 === cleaned || path11.startsWith(`${cleaned}/`);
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
    for (const path11 of paths) {
      if (!prefixes.some((prefix) => matchesPrefix(path11, prefix))) {
        outside.push(path11);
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
  const reviewInfo = input.review || notRequiredReview();
  return {
    gate_status: computeGateStatus({
      status: input.status,
      checks: finalChecks,
      diffScope: input.diffScope,
      review: reviewInfo,
      loopHealth: input.loopHealth ?? "ok",
      role: input.role,
      mode: input.mode
    }),
    checks: finalChecks,
    diff_scope: input.diffScope,
    review: reviewInfo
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

// src/context_monitor.ts
var SURFACE = "context_monitor";
var DEFAULT_WINDOW = "since_reset";
var VALID_WINDOWS = ["5h", "since_reset", "today", "7d", "all"];
var DEFAULT_SETTINGS = {
  compact_warn_tokens: 15e4,
  reset_mode: "weekly",
  weekly_reset_weekday: 4,
  weekly_reset_hour: 6,
  custom_reset_iso: "",
  context_window_override: 0,
  theme: "auto"
};
var SETTINGS_BOUNDS = {
  compact_warn_tokens: [2e4, 9e5],
  weekly_reset_weekday: [0, 6],
  weekly_reset_hour: [0, 23],
  context_window_override: [0, 2e6]
};
var WEEKDAY_CN = ["\u5468\u4E00", "\u5468\u4E8C", "\u5468\u4E09", "\u5468\u56DB", "\u5468\u4E94", "\u5468\u516D", "\u5468\u65E5"];
var KNOWN_STEP_TYPES = /* @__PURE__ */ new Set([
  "USER_INPUT",
  "PLANNER_RESPONSE",
  "CHECKPOINT",
  "SYSTEM_MESSAGE",
  "GENERIC"
]);
var MODEL_TURN_TYPES = /* @__PURE__ */ new Set(["PLANNER_RESPONSE"]);
var USAGE_TYPES = /* @__PURE__ */ new Set(["PLANNER_RESPONSE", "CHECKPOINT"]);
var DEFAULT_STATIC_OVERHEAD = 12e3;
var AUTOCOMPACT_RATIO = 0.05;
var MAX_TURNS = 120;
var MAX_CONVERSATIONS = 60;
var MAX_FILES = 400;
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
function formatLocalDateTime(date) {
  return `${formatMonthDay(date)} ${String(date.getHours()).padStart(2, "0")}:${String(
    date.getMinutes()
  ).padStart(2, "0")}`;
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
  return model.toLowerCase().includes("claude") ? 2e5 : 1e6;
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
    return os.homedir();
  }
  if (value.startsWith("~/")) {
    return path2.join(os.homedir(), value.slice(2));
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
    calls.push({ name, args });
  }
  return calls;
}
function normalizeStepType(raw) {
  const value = text(raw).toUpperCase();
  return KNOWN_STEP_TYPES.has(value) ? value : "GENERIC";
}
function isDir(target) {
  try {
    return fs3.statSync(target).isDirectory();
  } catch {
    return false;
  }
}
function isFile(target) {
  try {
    return fs3.statSync(target).isFile();
  } catch {
    return false;
  }
}
function statSignature(target) {
  try {
    const stat = fs3.statSync(target, { bigint: true });
    return { mtimeNs: stat.mtimeNs, size: Number(stat.size) };
  } catch {
    return null;
  }
}
function readDirSafe(target) {
  try {
    return fs3.readdirSync(target);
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
  _transcriptCache = /* @__PURE__ */ new Map();
  _convCache = /* @__PURE__ */ new Map();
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
    const home = os.homedir();
    const managerState = options.jobManager?.stateDir instanceof URL ? fileURLToPath(options.jobManager.stateDir) : options.jobManager?.stateDir;
    this.antigravityDir = path2.resolve(
      expandUser(
        firstNonEmpty(
          options.antigravityDir,
          process.env.ANTIGRAVITY_DIR,
          path2.join(home, ".gemini", "antigravity")
        )
      )
    );
    this.pluginsDir = path2.resolve(
      expandUser(
        firstNonEmpty(
          options.pluginsDir,
          process.env.ANTIGRAVITY_PLUGINS_DIR,
          path2.join(home, ".gemini", "config", "plugins")
        )
      )
    );
    const defaultStateDir = path2.join(this.antigravityDir, "plugin_data", "geminiron");
    this.stateDir = path2.resolve(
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
  get settingsPath() {
    return path2.join(this.stateDir, "monitor_settings.json");
  }
  get settings_path() {
    return this.settingsPath;
  }
  loadSettings() {
    let raw = {};
    try {
      const data = JSON.parse(fs3.readFileSync(this.settingsPath, "utf8"));
      if (isRecord(data)) {
        raw = data;
      }
    } catch {
      raw = {};
    }
    return this._coerceSettings(raw, DEFAULT_SETTINGS);
  }
  load_settings() {
    return this.loadSettings();
  }
  _coerceSettings(raw, base) {
    const merged = { ...base };
    if (!isRecord(raw)) {
      return merged;
    }
    for (const [key, bounds] of Object.entries(SETTINGS_BOUNDS)) {
      if (!(key in raw)) {
        continue;
      }
      const value = raw[key];
      if (typeof value === "boolean" || typeof value !== "number" || !Number.isFinite(value)) {
        continue;
      }
      merged[key] = Math.max(bounds[0], Math.min(bounds[1], Math.trunc(value)));
    }
    const mode = raw.reset_mode;
    if (typeof mode === "string" && (mode === "weekly" || mode === "custom")) {
      merged.reset_mode = mode;
    }
    const custom = raw.custom_reset_iso;
    if (typeof custom === "string") {
      merged.custom_reset_iso = custom.trim();
    }
    const theme = raw.theme;
    if (theme === "auto" || theme === "light" || theme === "dark") {
      merged.theme = theme;
    }
    return merged;
  }
  updateSettings(changes) {
    const current = this.loadSettings();
    const updated = this._coerceSettings(changes ?? {}, current);
    fs3.mkdirSync(this.stateDir, { recursive: true });
    try {
      atomicWriteJson(this.settingsPath, updated);
    } catch {
    }
    return updated;
  }
  update_settings(changes) {
    return this.updateSettings(changes);
  }
  // -- transcript parsing ------------------------------------------------
  _transcriptPaths() {
    const brain = path2.join(this.antigravityDir, "brain");
    if (!isDir(brain)) {
      return [];
    }
    let conversationIds;
    try {
      conversationIds = fs3.readdirSync(brain);
    } catch {
      return [];
    }
    const paths = [];
    for (const conversationId of conversationIds) {
      const candidate = path2.join(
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
      content = fs3.readFileSync(target, "utf8");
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
        content: text(raw.content),
        content_truncated: Array.isArray(raw.truncated_fields) && raw.truncated_fields.some((entry) => text(entry) === "content"),
        thinking: text(raw.thinking),
        tool_calls: normalizeToolCalls(raw.tool_calls)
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
    const target = path2.join(this.antigravityDir, "annotations", `${conversationId}.pbtxt`);
    let content;
    try {
      content = fs3.readFileSync(target, "utf8");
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
  _inferProject(steps, jobRoots) {
    const candidates = _ContextMonitor._projectCandidates(steps);
    if (candidates.length === 0) {
      return null;
    }
    for (const candidate of candidates) {
      for (const root of jobRoots) {
        const normalized = normPath(candidate);
        if (normalized === root || normalized.startsWith(`${root}/`)) {
          return root;
        }
      }
    }
    return candidates[0];
  }
  _scanConversations(jobRoots) {
    const conversations = [];
    const livePaths = /* @__PURE__ */ new Set();
    const rootsKey = jobRoots.join("|");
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
      const conversationId = path2.basename(path2.dirname(path2.dirname(path2.dirname(target))));
      const annotationPath = path2.join(this.antigravityDir, "annotations", `${conversationId}.pbtxt`);
      const annotationSig = statSignature(annotationPath);
      const cacheKey2 = `${transcriptSig.mtimeNs}:${transcriptSig.size}:${annotationSig?.mtimeNs ?? 0n}:${annotationSig?.size ?? 0}:${rootsKey}`;
      const cachedConv = this._convCache.get(target);
      if (cachedConv && cachedConv.key === cacheKey2) {
        conversations.push(cachedConv.data);
        continue;
      }
      const cachedSteps = this._transcriptCache.get(target);
      const steps = cachedSteps && sameSignature(cachedSteps.signature, transcriptSig) ? cachedSteps.steps : this._parseTranscript(target, transcriptSig);
      if (steps.length === 0) {
        continue;
      }
      const conversation = this._buildConversation(conversationId, target, steps, jobRoots);
      if (conversation !== null) {
        this._convCache.set(target, { key: cacheKey2, data: conversation });
        conversations.push(conversation);
      }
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
  _buildConversation(conversationId, target, steps, jobRoots) {
    const userInputs = steps.filter((step) => step.type === "USER_INPUT");
    const firstUser = userInputs.length > 0 ? userInputs[0] : null;
    const annotation = this._annotationTitle(conversationId);
    const projectRoot = this._inferProject(steps, jobRoots);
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
      title = snippet(firstUser.content) || `\u5BF9\u8BDD ${path2.basename(conversationId).slice(0, 8)}`;
    } else {
      title = `\u5B50\u4EE3\u7406\u4F1A\u8BDD ${path2.basename(conversationId).slice(0, 8)}`;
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
        updatedDt = createdDt = new Date(fs3.statSync(target).mtimeMs);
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
      project_name: projectRoot ? path2.basename(projectRoot) : "",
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
      created_dt: createdDt
    };
  }
  // -- turns -------------------------------------------------------------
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
        lastUserText = snippet(step.content);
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
          return snippet(`\u8BFB\u53D6: ${path2.basename(target)}`, 60);
        }
      }
      if (["write_file", "edit_file", "replace_file_content"].includes(name)) {
        const target = argValue(args, "Path", "path", "TargetFile", "file_path");
        if (target) {
          return snippet(`\u7F16\u8F91: ${path2.basename(target)}`, 60);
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
    const root = path2.join(this.antigravityDir, "mcp");
    const rootSignature = isDir(root) ? statSignature(root) : null;
    const signature = `${root}|${rootSignature?.mtimeNs ?? 0n}`;
    if (this._mcpSig === signature) {
      return this._mcpData;
    }
    const servers = [];
    if (isDir(root)) {
      for (const serverName of sortedEntries(root, (entry) => isDir(path2.join(root, entry)))) {
        const serverDir = path2.join(root, serverName);
        const tools = [];
        const schemaNames = sortedEntries(
          serverDir,
          (entry) => entry.endsWith(".json") && isFile(path2.join(serverDir, entry))
        );
        for (const schemaName of schemaNames) {
          const schemaPath = path2.join(serverDir, schemaName);
          let data;
          try {
            data = JSON.parse(fs3.readFileSync(schemaPath, "utf8"));
          } catch {
            continue;
          }
          if (!isRecord(data)) {
            continue;
          }
          const name = text(data.name) || path2.basename(schemaName, path2.extname(schemaName));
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
    const builtin = path2.join(this.antigravityDir, "builtin", "skills");
    if (isDir(builtin)) {
      for (const name of sortedEntries(builtin, (entry) => isDir(path2.join(builtin, entry)))) {
        const candidate = path2.join(builtin, name, "SKILL.md");
        if (isFile(candidate)) {
          entries.push([candidate, "builtin"]);
        }
      }
    }
    if (isDir(this.pluginsDir)) {
      for (const pluginName of sortedEntries(
        this.pluginsDir,
        (entry) => isDir(path2.join(this.pluginsDir, entry))
      )) {
        const skillsDir = path2.join(this.pluginsDir, pluginName, "skills");
        if (!isDir(skillsDir)) {
          continue;
        }
        for (const skillName of sortedEntries(
          skillsDir,
          (entry) => isDir(path2.join(skillsDir, entry))
        )) {
          const candidate = path2.join(skillsDir, skillName, "SKILL.md");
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
        content = fs3.readFileSync(target, "utf8");
      } catch {
        continue;
      }
      const meta = _ContextMonitor._frontmatter(content);
      const name = meta.name || path2.basename(path2.dirname(target));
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
      content = fs3.readFileSync(target, "utf8");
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
        (entry) => isDir(path2.join(this.pluginsDir, entry))
      )) {
        const rulesDir = path2.join(this.pluginsDir, pluginName, "rules");
        if (!isDir(rulesDir)) {
          continue;
        }
        for (const name of sortedEntries(rulesDir, (entry) => {
          const target = path2.join(rulesDir, entry);
          return isFile(target) && [".md", ".mdc"].includes(path2.extname(target).toLowerCase());
        })) {
          add(path2.join(rulesDir, name), "rule");
        }
      }
    }
    if (projectRoot) {
      const root = expandUser(projectRoot);
      for (const name of ["AGENTS.md", "CLAUDE.md"]) {
        const candidate = path2.join(root, name);
        if (isFile(candidate)) {
          add(candidate, "workspace");
        }
      }
      const rulesDir = path2.join(root, ".gemini", "rules");
      if (isDir(rulesDir)) {
        for (const name of sortedEntries(rulesDir, (entry) => {
          const target = path2.join(rulesDir, entry);
          return entry.endsWith(".md") && isFile(target);
        })) {
          add(path2.join(rulesDir, name), "workspace");
        }
      }
    }
    const knowledge = path2.join(this.antigravityDir, "knowledge");
    if (isDir(knowledge)) {
      const found = [];
      const walk = (directory) => {
        let names;
        try {
          names = fs3.readdirSync(directory);
        } catch {
          return;
        }
        names.sort((left, right) => left < right ? -1 : left > right ? 1 : 0);
        for (const name of names) {
          const target = path2.join(directory, name);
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
      name: kind === "knowledge" ? path2.relative(knowledge, target) : path2.basename(target, path2.extname(target)),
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
    const limit = windowLimitFor("", asInt(settings.context_window_override));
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
        ["memory_files", "\u89C4\u5219\u4E0E\u8BB0\u5FC6"]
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
      turn_summary: _ContextMonitor._turnSummary([])
    };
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
      asInt(settings.context_window_override)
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
      memory_files: memoryTotal
    };
    if (totalUsed > 0) {
      const fixedKeys = ["system_prompt", "system_tools", "mcp_tools", "skills", "memory_files"];
      let fixed = fixedKeys.reduce((sum, key) => sum + bucketTokens[key], 0);
      if (fixed > totalUsed && fixed) {
        const scale = totalUsed / fixed;
        for (const key of fixedKeys) {
          bucketTokens[key] = Math.trunc(bucketTokens[key] * scale);
        }
        fixed = fixedKeys.reduce((sum, key) => sum + bucketTokens[key], 0);
      }
      bucketTokens.messages = Math.max(0, totalUsed - fixed);
    } else if (latestCheckpoint !== null) {
      totalUsed = bucketTokens.messages + bucketTokens.system_prompt + bucketTokens.system_tools + bucketTokens.mcp_tools + bucketTokens.skills + bucketTokens.memory_files;
    }
    const definitions = [
      ["messages", "\u6D88\u606F", activeSteps.length, false, false],
      ["system_prompt", "\u7CFB\u7EDF\u63D0\u793A", 0, true, false],
      ["system_tools", "\u7CFB\u7EDF\u5DE5\u5177", 0, true, false],
      ["mcp_tools", "MCP \u5DE5\u5177", mcp.loaded_count, true, true],
      ["skills", "\u6280\u80FD", skills.total_count, true, true],
      ["memory_files", "\u89C4\u5219\u4E0E\u8BB0\u5FC6", memoryItems.length, true, true]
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
      turn_summary: _ContextMonitor._turnSummary(turns)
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
    const warnTokens = asInt(settings.compact_warn_tokens, 15e4);
    const criticalLine = Math.max(warnTokens * 2, Math.trunc(limit * 0.7));
    if (totalUsed >= criticalLine || totalUsed >= 35e4) {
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
    if (totalUsed >= 1e5 && idleSec >= 240 && idleSec <= 3600) {
      const minutes = Math.trunc(idleSec / 60);
      const severity = totalUsed >= 15e4 ? "warning" : "info";
      alerts.push({
        id: "cache_ttl_risk",
        severity,
        title: `\u4E0A\u4E0B\u6587\u8F83\u91CD\u4E14\u5DF2\u9759\u9ED8 ${minutes} \u5206\u949F\uFF0C\u7F13\u5B58\u53EF\u80FD\u5373\u5C06\u5931\u6548`,
        detail: `\u5F53\u524D\u4E0A\u4E0B\u6587 ${formatCommaInt(totalUsed)} tokens\uFF0C\u8DDD\u4E0A\u4E00\u8F6E\u5DF2 ${minutes} \u5206\u949F\u3002\u7F13\u5B58 TTL \u901A\u5E38\u4E3A 5~60 \u5206\u949F\uFF0C\u8FC7\u671F\u540E\u7EE7\u7EED\u4F1A\u5168\u91CF\u91CD\u7B97\u63D0\u793A\u8BCD\u3002`,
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
    if (conversationId && conversationId !== "auto" && conversationId !== "__auto__") {
      const exact = conversations.find((conversation) => conversation.id === conversationId);
      if (exact) {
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
    if (projectRoot) {
      const matched = candidates.find(
        (conversation) => _ContextMonitor._projectMatches(conversation.project_root, projectRoot) && (now.getTime() - conversation.updated_dt.getTime()) / 1e3 <= 86400
      );
      const newest = conversations[0];
      if (newest && !newest.project_root && (now.getTime() - newest.updated_dt.getTime()) / 1e3 <= 300 && (!matched || newest.updated_dt.getTime() > matched.updated_dt.getTime())) {
        return newest;
      }
      if (matched) {
        return matched;
      }
    }
    return candidates[0];
  }
  _conversationSummaries(conversations, settings, activeContext) {
    return conversations.slice(0, MAX_CONVERSATIONS).map((conversation) => {
      const limit = windowLimitFor(
        conversation.model,
        asInt(settings.context_window_override)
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
      data = JSON.parse(fs3.readFileSync(target, "utf8"));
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
    const stdout = meta.stdout_path || path2.join(jobDir, "stdout.log");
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
    for (const jobName of sortedEntries(jobsDir, (entry) => isDir(path2.join(jobsDir, entry)))) {
      const jobDir = path2.join(jobsDir, jobName);
      let metaPath = path2.join(jobDir, "meta.json");
      if (!isFile(metaPath)) {
        metaPath = path2.join(jobDir, "job.json");
      }
      const meta = this._readJsonCached(metaPath);
      if (!meta || Object.keys(meta).length === 0) {
        continue;
      }
      const executor = text(meta.executor) || path2.basename(path2.dirname(metaPath)).split("-")[0];
      const created = epoch(meta.created_at);
      const started = epoch(meta.started_at);
      const startEpoch = started !== null ? started : created;
      jobs.push({
        job_id: text(meta.job_id) || jobName,
        executor,
        model: text(meta.resolved_model) || text(meta.model) || text(meta.requested_model),
        project_root: text(meta.project_root) || null,
        project_name: text(meta.project_name),
        status: text(meta.status),
        start_epoch: startEpoch,
        telemetry: this._jobTelemetry(jobDir, meta, executor)
      });
    }
    return jobs;
  }
  _scanJobs() {
    return this._scanJobsDir(path2.join(this.stateDir, "jobs"));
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
    if (settings.reset_mode === "custom") {
      const custom = parseIsoLocal(settings.custom_reset_iso);
      if (custom !== null) {
        return [key, custom, `\u81EA\u81EA\u5B9A\u4E49\u91CD\u7F6E\u8D77 (${formatLocalDateTime(custom)})`];
      }
    }
    const weekday = asInt(settings.weekly_reset_weekday, 4);
    const hour = asInt(settings.weekly_reset_hour, 6);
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
    const conversations = this._scanConversations(jobRoots);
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
    const conversations = this._scanConversations(jobRoots);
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
import * as fs5 from "node:fs";
import * as http from "node:http";
import * as path5 from "node:path";

// src/capabilities.ts
import * as fs4 from "node:fs";
import * as os2 from "node:os";
import * as path3 from "node:path";
var DEFAULT_CACHE_TTL_MS = 3e4;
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
  return envValue(env, "HOME", "USERPROFILE") || os2.homedir();
}
function isExecutableFile(filePath) {
  try {
    if (!fs4.statSync(filePath).isFile()) {
      return false;
    }
    fs4.accessSync(filePath, fs4.constants.X_OK);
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
function findExecutable(command, env, platform = process.platform) {
  const pathValue = envValue(env, "PATH", "Path", "path");
  if (!pathValue) {
    return null;
  }
  const pathApi = platform === "win32" ? path3.win32 : path3.posix;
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
function hasAgentapi(env, platform, homeDir) {
  const pathApi = platform === "win32" ? path3.win32 : path3.posix;
  const bundled = pathApi.join(homeDir, ".gemini", "antigravity", "bin");
  for (const name of executableNames("agentapi", platform)) {
    if (isExecutableFile(pathApi.join(bundled, name))) {
      return true;
    }
  }
  return findExecutable("agentapi", env, platform) !== null;
}
function cacheKey(env, platform, homeDir) {
  const pathValue = envValue(env, "PATH", "Path", "path");
  return `${platform}\0${homeDir}\0${pathValue}`;
}
function probeEnvironmentCapabilities(options = {}) {
  const env = options.env ?? process.env;
  const platform = options.platform ?? process.platform;
  const homeDir = options.homeDir ?? homeDirFor(env, platform);
  const cache = options.cache ?? defaultCache;
  const ttlMs = options.ttlMs ?? DEFAULT_CACHE_TTL_MS;
  const now = options.now ?? (() => Date.now());
  const key = cacheKey(env, platform, homeDir);
  const at = now();
  const cached = cache.get(key);
  if (cached && at - cached.at >= 0 && at - cached.at < ttlMs) {
    return { ...cached.value };
  }
  const value = {
    claude: findExecutable("claude", env, platform) !== null,
    codex: findExecutable("codex", env, platform) !== null,
    agentapi: hasAgentapi(env, platform, homeDir)
  };
  cache.set(key, { at, value });
  return { ...value };
}

// src/constants.ts
import * as os3 from "node:os";
import * as path4 from "node:path";
import { fileURLToPath as fileURLToPath2 } from "node:url";
var PACKAGE_ID = "com.stn3.geminiron";
var SERVER_NAME = "geminiron";
var SERVER_VERSION = "0.2.0";
var PLUGIN_ROOT = path4.resolve(path4.dirname(fileURLToPath2(import.meta.url)), "..");
function canonicalDefaultStateDir() {
  return path4.resolve(os3.homedir(), ".gemini", "antigravity", "plugin_data", "geminiron");
}
var DEFAULT_STATE_DIR = canonicalDefaultStateDir();
function conversationBindingPath(stateDir = DEFAULT_STATE_DIR) {
  return path4.join(stateDir, "active_conversation.json");
}
function conversationIdlePath(conversationId, stateDir = DEFAULT_STATE_DIR) {
  return path4.join(stateDir, "conversation_state", `${conversationId}.json`);
}

// src/cockpit_bridge.ts
var CACHE_TTL_SEC = 300;
var TTL_WARN_SEC = 90;
var HEAVY_CONTEXT_TOKENS = 1e5;
var MAX_ACTION_BODY_BYTES = 64 * 1024;
var WIDGET_RELATIVE_PATH = ["dist", "ui", "cockpit-widget.js"];
var MIN_TOKEN_LENGTH = 32;
function isDict2(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function asNumber(value, fallback = 0) {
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
  const number = asNumber(value, fallback);
  return Number.isFinite(number) ? Math.trunc(number) : fallback;
}
function asString(value, fallback = "") {
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return fallback;
}
function statusText(value) {
  return asString(value).trim().toLowerCase().replace(/-/g, "_");
}
function percent(part, total) {
  if (!(total > 0)) {
    return 0;
  }
  return roundHalfEven(part / total * 100, 1);
}
function compactUsage(payload) {
  const gemini = isDict2(payload.usage?.gemini) ? payload.usage.gemini : {};
  const executors = isDict2(payload.usage?.executors) ? payload.usage.executors : {};
  return {
    total_tokens: asInt2(gemini.total_tokens),
    input_tokens: asInt2(gemini.total_prompt_tokens),
    output_tokens: asInt2(gemini.output_tokens),
    cache_hit_rate: asNumber(gemini.cache_hit_rate),
    cold_start_count: asInt2(gemini.cold_start_count),
    local_tokens: asInt2(executors.offloaded_total_tokens),
    local_cost_usd: asNumber(executors.cost_usd),
    total_jobs: asInt2(executors.total_jobs)
  };
}
function jobWarning(job) {
  const loopHealth = statusText(job.loop_health);
  if (loopHealth === "tripped" || job.timeout_reason === "loop_guard") {
    return {
      severity: "critical",
      message: asString(job.loop_warning_reason) || "\u5FAA\u73AF\u4FDD\u62A4\u5DF2\u89E6\u53D1\uFF0C\u4EFB\u52A1\u5DF2\u505C\u6B62\u3002"
    };
  }
  const idleState2 = statusText(job.idle_state);
  const status = statusText(job.status);
  const gateStatus = statusText(job.verification?.gate_status);
  if (loopHealth === "warning") {
    return {
      severity: "warning",
      message: asString(job.loop_warning_reason) || "\u68C0\u6D4B\u5230\u91CD\u590D\u52A8\u4F5C\u6216\u9519\u8BEF\u589E\u591A\uFF0C\u5EFA\u8BAE\u5173\u6CE8\u3002"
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
  if (gateStatus === "failed" || gateStatus === "warning") {
    return { severity: "warning", message: "\u9A8C\u6536\u9879\u5B58\u5728\u672A\u901A\u8FC7\u6216\u9884\u8B66\u3002" };
  }
  return null;
}
function priorityFor(jobs, activeCount) {
  if (jobs.some(
    (job) => statusText(job.loop_health) === "tripped" || job.timeout_reason === "loop_guard"
  )) {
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
function hotspotFor(jobs) {
  let best = null;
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
    message: best.message
  };
}
function pulseFor(jobs, priority) {
  const activeCount = jobs.filter((job) => statusText(job.status) === "running").length;
  const completedCount = jobs.filter((job) => statusText(job.status) === "completed").length;
  const hotspot2 = hotspotFor(jobs);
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
function nodeFromJob(job) {
  const role = statusText(job.role);
  const verification = isDict2(job.verification) ? job.verification : {};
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
    review: isDict2(verification.review) ? verification.review : null,
    changed_files: Array.isArray(job.changed_files) ? job.changed_files.map(String) : [],
    diff_stat: asString(job.diff_stat),
    summary_excerpt: asString(job.summary_preview),
    elapsed_sec: asNumber(job.elapsed_sec)
  };
}
function brainNode(jobs, priority, pulse) {
  const orbState2 = priority === "tripped" ? "failed" : priority === "warn" ? "slow_warn" : priority === "running" ? "thinking" : priority === "done" ? "completed" : "queued";
  const status = priority === "tripped" ? "failed" : priority === "warn" ? "warning" : priority === "running" ? "running" : priority === "done" ? "completed" : "idle";
  return {
    id: "brain",
    kind: "brain",
    title: "AGY \u5927\u8111",
    executor: "agy",
    status,
    orb_state: orbState2,
    activity: priority === "running" ? "\u8C03\u5EA6\u4E2D" : pulse.label,
    gate_status: "unverified",
    checks: [],
    review: null,
    changed_files: [],
    diff_stat: "",
    summary_excerpt: pulse.label,
    elapsed_sec: jobs.reduce((max, job) => Math.max(max, asNumber(job.elapsed_sec)), 0)
  };
}
function topologyFor(jobsInput, batchId, priority, pulse) {
  const jobs = [...jobsInput].sort(
    (left, right) => asNumber(left.created_at) - asNumber(right.created_at)
  );
  const byId = /* @__PURE__ */ new Map();
  for (const job of jobs) {
    const id = asString(job.job_id);
    if (id) {
      byId.set(id, job);
    }
  }
  const workerNodes = jobs.filter((job) => statusText(job.role) !== "reviewer").map(nodeFromJob);
  const reviewerNodes = jobs.filter((job) => statusText(job.role) === "reviewer").map(nodeFromJob);
  const nodes = [brainNode(jobs, priority, pulse), ...workerNodes, ...reviewerNodes];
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
  for (const job of jobs) {
    const id = asString(job.job_id);
    if (!id) {
      continue;
    }
    const node = nodeById.get(id);
    if (!node) {
      continue;
    }
    const deps = (Array.isArray(job.depends_on) ? job.depends_on : []).map(String).filter((dep) => dep !== id && byId.has(dep));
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
function ttlState(context) {
  const idleSec = Math.max(0, asNumber(context.idle_sec));
  const remain = Math.max(0, CACHE_TTL_SEC - idleSec);
  const total = asNumber(context.total_used_tokens);
  return {
    ttl_risk: total >= HEAVY_CONTEXT_TOKENS && remain <= TTL_WARN_SEC,
    ttl_remaining_sec: roundHalfEven(remain, 1)
  };
}
function cockpitContext(monitor, projectRoot, window, conversationId, jobs) {
  const { primary: selectedRaw, windows } = monitor.snapshotWithWindows(
    conversationId,
    window,
    projectRoot
  );
  const selected = selectedRaw;
  const usageWindows = windows;
  const fiveHourSummary = usageWindows["5h"] ?? compactUsage(selected);
  const sinceResetSummary = usageWindows.since_reset ?? compactUsage(selected);
  const context = isDict2(selected.context) ? selected.context : {};
  const turnSummary = isDict2(context.turn_summary) ? context.turn_summary : {};
  const settings = isDict2(selected.settings) ? selected.settings : {};
  const ttl = ttlState(context);
  const usage = compactUsage(selected);
  const brainTokens = usage.total_tokens;
  const localTokens = usage.local_tokens;
  const brainTurns = isDict2(selected.usage?.gemini) ? asInt2(selected.usage.gemini.calls) : 0;
  const localTurns = jobs.reduce((sum, job) => {
    const telemetry = isDict2(job.telemetry) ? job.telemetry : {};
    return sum + asInt2(telemetry.turns);
  }, 0);
  const combined = brainTokens + localTokens;
  return {
    conversation_id: selected.active_conversation_id ?? null,
    total_tokens: asInt2(context.total_used_tokens),
    window_limit: asInt2(context.window_limit),
    used_pct: asNumber(context.used_pct),
    warn_tokens: asInt2(settings.compact_warn_tokens, 15e4),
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
    details: isDict2(context.details) ? context.details : {},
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
    settings
  };
}
function buildCockpitState(jobManager, contextMonitor, options = {}) {
  const projectRoot = options.projectRoot ?? options.project_root ?? null;
  const batchId = options.batchId ?? options.batch_id ?? null;
  const window = options.window ?? null;
  const conversationId = options.conversationId ?? options.conversation_id ?? null;
  const selectedJobId = options.selectedJobId ?? options.selected_job_id ?? null;
  const dashboard = jobManager.getDashboardState({
    limit: options.limit ?? 40,
    selectedJobId,
    batchId,
    projectRoot
  });
  const jobs = Array.isArray(dashboard.jobs) ? dashboard.jobs : [];
  const activeCount = jobs.filter((job) => statusText(job.status) === "running").length;
  const priority = priorityFor(jobs, activeCount);
  const pulse = pulseFor(jobs, priority);
  const activeProject = isDict2(dashboard.active_project) ? dashboard.active_project : {};
  const resolvedRoot = typeof activeProject.project_root === "string" ? activeProject.project_root : null;
  const resolvedName = typeof activeProject.project_name === "string" ? activeProject.project_name : null;
  const focusBatchId = typeof dashboard.focus_batch_id === "string" ? dashboard.focus_batch_id : null;
  const dashboardCapabilities = isDict2(dashboard.capabilities) ? {
    claude: dashboard.capabilities.claude === true,
    codex: dashboard.capabilities.codex === true,
    agentapi: dashboard.capabilities.agentapi === true
  } : probeEnvironmentCapabilities();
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
    dashboard
  };
}
function readConfig(stateDir) {
  try {
    const parsed = JSON.parse(fs5.readFileSync(path5.join(stateDir, "config.json"), "utf8"));
    return isDict2(parsed) ? parsed : {};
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
  const config = readConfig(stateDir);
  const api = isDict2(config.cockpit_api) ? config.cockpit_api : {};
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
  return new Promise((resolve7, reject) => {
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
        resolve7({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (!isDict2(parsed)) {
          throw new Error("JSON body must be an object.");
        }
        settled = true;
        resolve7(parsed);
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
    this.pluginRoot = path5.resolve(opts.pluginRoot ?? manager.pluginRoot ?? PLUGIN_ROOT);
    this.env = opts.env ?? process.env;
    this.config = resolveCockpitApiConfig(this.stateDir, this.env);
    this.apiFile = path5.join(this.stateDir, "cockpit-api.json");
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
      const previous = JSON.parse(fs5.readFileSync(this.apiFile, "utf8"));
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
        fs5.unlinkSync(this.apiFile);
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
      await new Promise((resolve7, reject) => {
        const onError = (error) => {
          server.off("listening", onListening);
          reject(error);
        };
        const onListening = () => {
          server.off("error", onError);
          resolve7();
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
      fs5.mkdirSync(this.stateDir, { recursive: true });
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
    const tempPath = path5.join(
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
      fs5.writeFileSync(tempPath, payload, { encoding: "utf8", mode: 384 });
      fs5.renameSync(tempPath, this.apiFile);
      fs5.chmodSync(this.apiFile, 384);
    } catch (error) {
      try {
        fs5.unlinkSync(tempPath);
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
      await new Promise((resolve7) => {
        server.close(() => resolve7());
        server.closeAllConnections?.();
      });
    }
    try {
      const current = JSON.parse(fs5.readFileSync(this.apiFile, "utf8"));
      if (isDict2(current) && (current.token === this.token || Number(current.pid) === process.pid)) {
        fs5.unlinkSync(this.apiFile);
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
    const widgetPath = path5.join(this.pluginRoot, ...WIDGET_RELATIVE_PATH);
    try {
      const stat = fs5.statSync(widgetPath);
      if (!stat.isFile()) {
        this.sendJson(req, res, 404, { ok: false, error: "Not found" });
        return;
      }
      const payload = await fs5.promises.readFile(widgetPath);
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
    const action = asString(body.action).trim();
    try {
      let result = null;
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
          diffMaxLines: asInt2(body.diff_max_lines, 250),
          logTailLines: asInt2(body.log_tail_lines, 80)
        });
      } else if (action === "update_monitor_settings") {
        if (!isDict2(body.settings)) {
          throw new Error("settings must be an object.");
        }
        result = this.contextMonitor.updateSettings(body.settings);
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
        result,
        state
      });
    } catch (error) {
      this.sendJson(req, res, 400, {
        ok: false,
        error: error instanceof Error ? error.message : String(error)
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
import * as fs10 from "node:fs";
import * as os5 from "node:os";
import * as path9 from "node:path";
import { spawn as spawn2 } from "node:child_process";

// src/jobs.ts
import * as fs9 from "node:fs";
import * as os4 from "node:os";
import * as path8 from "node:path";
import { spawn, spawnSync as spawnSync3 } from "node:child_process";
import { randomBytes as randomBytes2 } from "node:crypto";

// src/git_ops.ts
import { spawnSync as spawnSync2 } from "node:child_process";
import * as fs6 from "node:fs";
import * as path6 from "node:path";
function runGit(cwd, args, timeout = 3e4) {
  const result = spawnSync2("git", args, {
    cwd,
    encoding: "utf8",
    timeout,
    maxBuffer: 64 * 1024 * 1024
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
  const rel = path6.relative(base, target);
  if (rel === "") {
    return ".";
  }
  if (rel === ".." || rel.startsWith(`..${path6.sep}`) || path6.isAbsolute(rel)) {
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
  fs6.mkdirSync(path6.dirname(worktreeRoot), { recursive: true });
  const res = runGit(repoRoot, ["worktree", "add", "-b", branchName, worktreeRoot, "HEAD"]);
  if (res.returncode !== 0) {
    throw new Error(`git worktree add failed: ${res.stderr.trim() || res.stdout.trim()}`);
  }
  let effectiveCwd = safeRealpath(path6.join(worktreeRoot, relSubpath));
  if (!fs6.existsSync(effectiveCwd)) {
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
function getDiffSummary(cwd, includeDiff = false, maxLines = 250) {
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
    diff_stat: diffStat
  };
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
function applyWorktreeToRepo(worktreeRoot, targetRepoRoot) {
  if (!fs6.existsSync(worktreeRoot)) {
    return { applied: false, error: `Worktree directory not found: ${worktreeRoot}` };
  }
  const untracked = runGit(worktreeRoot, ["ls-files", "--others", "--exclude-standard"]);
  const untrackedFiles = splitLines(untracked.stdout).filter((f) => f.trim() !== "");
  if (untrackedFiles.length > 0) {
    runGit(worktreeRoot, ["add", "-N", "--", ...untrackedFiles]);
  }
  let patchBytes;
  try {
    const patchRes = spawnSync2("git", ["diff", "--binary", "HEAD"], {
      cwd: worktreeRoot,
      timeout: 3e4,
      maxBuffer: 64 * 1024 * 1024
    });
    patchBytes = patchRes.stdout ?? Buffer.alloc(0);
  } finally {
    if (untrackedFiles.length > 0) {
      runGit(worktreeRoot, ["reset", "--", ...untrackedFiles]);
    }
  }
  if (patchBytes.toString("utf8").trim() === "") {
    return { applied: false, message: "No changes found in worktree." };
  }
  const checkRes = spawnSync2("git", ["apply", "--check", "-"], {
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
  const applyRes = spawnSync2("git", ["apply", "-"], {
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
  if (fs6.existsSync(worktreeRoot)) {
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
import * as fs7 from "node:fs";
import * as path7 from "node:path";
function isDict3(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readLogTail(filePath, maxBytes = 96 * 1024) {
  try {
    const stat = fs7.statSync(filePath);
    const start = Math.max(0, stat.size - maxBytes);
    const fd = fs7.openSync(filePath, "r");
    try {
      const buffer = Buffer.alloc(stat.size - start);
      fs7.readSync(fd, buffer, 0, buffer.length, start);
      return buffer.toString("utf8");
    } finally {
      fs7.closeSync(fd);
    }
  } catch {
    return "";
  }
}
function lastAssistantText(event) {
  const message = event.message;
  if (!isDict3(message)) return null;
  const content = message.content;
  const blocks = Array.isArray(content) ? content : [];
  for (let i = blocks.length - 1; i >= 0; i -= 1) {
    const block = blocks[i];
    if (isDict3(block) && block.type === "text" && typeof block.text === "string" && block.text.trim()) {
      return block.text.trim();
    }
  }
  return null;
}
function inferOutcomeFromLog(jobDir, executor, options = {}) {
  const persistSummary = options.persistSummary !== false;
  const text2 = readLogTail(path7.join(jobDir, "stdout.log"));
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
    if (!isDict3(event)) break;
    const type = String(event.type ?? "");
    if (executor === "claude") {
      if (type === "result") {
        if (typeof event.result === "string" && event.result.trim()) {
          summary = event.result.trim();
        }
        const failed = event.is_error === true || String(event.subtype ?? "").toLowerCase().includes("error");
        return finish(failed ? { status: "failed", exitCode: 1 } : { status: "completed", exitCode: 0 });
      }
      if (type === "assistant" && !summary) {
        summary = lastAssistantText(event);
      }
      continue;
    }
    if (type === "turn.completed") {
      return finish({ status: "completed", exitCode: 0 });
    }
    if (type === "turn.failed" || type === "error") {
      return finish({ status: "failed", exitCode: 1 });
    }
    if (type === "item.completed" && isDict3(event.item)) {
      if (event.item.type === "error") {
        return finish({ status: "failed", exitCode: 1 });
      }
      if (event.item.type === "agent_message" && !summary && typeof event.item.text === "string") {
        summary = event.item.text.trim() || null;
      }
    }
    break;
  }
  return null;
  function finish(outcome) {
    if (summary && persistSummary) {
      const target = path7.join(jobDir, "last_message.md");
      try {
        if (!fs7.existsSync(target) || fs7.statSync(target).size === 0) {
          fs7.writeFileSync(target, summary, "utf8");
        }
      } catch {
      }
    }
    return outcome;
  }
}
function logQuietSec(jobDir, nowSec) {
  try {
    return nowSec - fs7.statSync(path7.join(jobDir, "stdout.log")).mtimeMs / 1e3;
  } catch {
    return null;
  }
}

// src/stream_parser.ts
import * as fs8 from "node:fs";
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
function isDict4(value) {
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
  if (eventType === "system" && event.subtype === "init") {
    return event.model;
  }
  if (eventType === "assistant") {
    const message = event.message;
    if (isDict4(message) && message.model) {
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
    fd = fs8.openSync(filePath, "r");
    const buffer = Buffer.alloc(maxBytes);
    const read = fs8.readSync(fd, buffer, 0, maxBytes, 0);
    return buffer.subarray(0, read).toString("utf8");
  } catch {
    return null;
  } finally {
    if (fd !== void 0) {
      try {
        fs8.closeSync(fd);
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
    if (!isDict4(event)) {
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
  const safeSteps = steps.filter(isDict4);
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
  if (!isDict4(toolInput)) {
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
        if (isDict4(change)) {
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
    if (isDict4(event)) {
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
    if (eventType === "turn.started") {
      this.lastEvent = "turn.started";
      this.addStep("turn", "Turn started", "in_progress", "", timestamp);
      return;
    }
    if (eventType === "item.started" || eventType === "item.completed") {
      const item = event.item;
      if (!isDict4(item)) {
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
      if (isDict4(error)) {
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
      if (isDict4(error)) {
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
      const content = isDict4(message) ? message.content : event.content;
      const blocks = Array.isArray(content) ? content : content !== null && content !== void 0 ? [content] : [];
      blocks.forEach((block, position) => {
        if (!isDict4(block)) {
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
      const content = isDict4(message) ? message.content : event.content;
      const blocks = Array.isArray(content) ? content : content !== null && content !== void 0 ? [content] : [];
      for (const block of blocks) {
        if (!isDict4(block) || block.type !== "tool_result") {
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
        if (isDict4(event)) {
          tracker.feedEvent(event);
        }
      }
    } else if (isDict4(whole)) {
      tracker.feedEvent(whole);
    }
  }
  if (!tracker.sawEvent) {
    tracker.lastText = stripped;
  }
  return tracker.snapshot();
}
function parseStdout(stdoutPath, executor) {
  void executor;
  if (!fs8.existsSync(stdoutPath)) {
    return new StreamTracker().snapshot();
  }
  let raw;
  try {
    raw = fs8.readFileSync(stdoutPath, "utf8");
  } catch {
    return new StreamTracker().snapshot();
  }
  return parseText(raw);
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

// src/jobs.ts
var VALID_EXECUTORS = ["claude", "codex"];
var VALID_ROLES = ["explorer", "implementer", "reviewer", "tester"];
var VALID_MODES = ["read_only", "workspace_write"];
var VALID_PHASES = ["explore", "plan", "execute", "review", "verify", "other"];
var VALID_DELEGATION_GRANULARITIES = ["coarse", "balanced", "fine"];
var EXECUTOR_SET = new Set(VALID_EXECUTORS);
var ROLE_SET = new Set(VALID_ROLES);
var MODE_SET = new Set(VALID_MODES);
var PHASE_SET = new Set(VALID_PHASES);
var GRANULARITY_SET = new Set(VALID_DELEGATION_GRANULARITIES);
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
function isDict5(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function delayMs(ms) {
  return new Promise((resolve7) => setTimeout(resolve7, ms));
}
function expandUser2(value) {
  if (value === "~") {
    return os4.homedir();
  }
  if (value.startsWith("~/")) {
    return path8.join(os4.homedir(), value.slice(2));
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
    fs9.mkdirSync(stateDir, { recursive: true });
    const marker = path8.join(stateDir, ".package-id");
    let current = null;
    try {
      current = fs9.readFileSync(marker, "utf8").trim();
    } catch {
      current = null;
    }
    if (current !== PACKAGE_ID) {
      fs9.writeFileSync(marker, `${PACKAGE_ID}
`, "utf8");
    }
  } catch {
  }
  return stateDir;
}
function resolveStateDir(env = process.env) {
  for (const key of ["PLUGIN_DATA", "GEMINIRON_STATE_DIR"]) {
    const value = env[key];
    if (value && !value.includes("${")) {
      return safeRealpath(expandUser2(value));
    }
  }
  return canonicalDefaultStateDir();
}
function normalizeDelegationGranularity(value) {
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (GRANULARITY_SET.has(normalized)) {
      return normalized;
    }
  }
  return null;
}
function getDelegationGranularity(stateDir, options = {}) {
  const env = options.env ?? process.env;
  const envValue2 = normalizeDelegationGranularity(env.GEMINIRON_GRANULARITY);
  if (envValue2) {
    return envValue2;
  }
  const pluginRoot = options.pluginRoot ?? PLUGIN_ROOT;
  const candidates = [path8.join(pluginRoot, "config.json"), path8.join(stateDir, "config.json")];
  const seen = /* @__PURE__ */ new Set();
  for (const configPath of candidates) {
    let resolved;
    try {
      resolved = safeRealpath(expandUser2(configPath));
    } catch {
      continue;
    }
    if (seen.has(resolved)) {
      continue;
    }
    seen.add(resolved);
    let config;
    try {
      config = JSON.parse(fs9.readFileSync(resolved, "utf8"));
    } catch {
      continue;
    }
    if (!isDict5(config)) {
      continue;
    }
    const value = normalizeDelegationGranularity(config.delegation_granularity);
    if (value) {
      return value;
    }
  }
  return "balanced";
}
function validateCwd(cwdStr) {
  if (!cwdStr || typeof cwdStr !== "string") {
    throw new Error("cwd must be a non-empty directory path.");
  }
  const resolved = safeRealpath(expandUser2(cwdStr));
  let stat;
  try {
    stat = fs9.statSync(resolved);
  } catch {
    throw new Error(`cwd does not exist or is not a directory: ${resolved}`);
  }
  if (!stat.isDirectory()) {
    throw new Error(`cwd does not exist or is not a directory: ${resolved}`);
  }
  const blocked = new Set(BLOCKED_ROOTS.map((root) => safeRealpath(root)));
  const home = safeRealpath(os4.homedir());
  if (blocked.has(resolved) || resolved === home) {
    throw new Error(`Refusing to run executor directly in protected root directory: ${resolved}`);
  }
  return resolved;
}
function gitCommonRepoRoot(cwd) {
  let result;
  try {
    result = spawnSync3("git", ["rev-parse", "--git-common-dir"], {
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
  if (!path8.isAbsolute(common)) {
    common = path8.join(cwd, common);
  }
  try {
    common = safeRealpath(common);
  } catch {
    return null;
  }
  if (path8.basename(common) === ".git") {
    try {
      if (fs9.statSync(common).isDirectory()) {
        return path8.dirname(common);
      }
    } catch {
      return null;
    }
  }
  return null;
}
function resolveProjectIdentity(cwdPath, worktreeInput) {
  const worktree = isDict5(worktreeInput) ? worktreeInput : {};
  for (const key of ["repo_root", "repository_root"]) {
    const candidate = worktree[key];
    if (typeof candidate === "string" && candidate.trim()) {
      const root2 = safeRealpath(expandUser2(candidate));
      return [root2, path8.basename(root2) || root2];
    }
  }
  const cwdText = cwdPath === null || cwdPath === void 0 ? "" : String(cwdPath).trim();
  const raw = cwdText ? expandUser2(cwdText) : process.cwd();
  if (cwdText && fs9.existsSync(raw)) {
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
      return [root2, path8.basename(root2) || root2];
    }
  }
  for (const key of ["repo_root", "repository_root", "original_cwd"]) {
    const candidate = worktree[key];
    if (typeof candidate === "string" && candidate.trim()) {
      const root2 = safeRealpath(expandUser2(candidate));
      return [root2, path8.basename(root2) || root2];
    }
  }
  const root = safeRealpath(raw);
  return [root, path8.basename(root) || root];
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
function buildCliCommand(executor, prompt, effectiveCwd, mode, lastMsgPath, model, resumeSessionId, isGit = true) {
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
  const label = executor === "claude" ? "Claude Code" : "Codex";
  const command = executor === "claude" ? "claude" : "codex";
  const install = executor === "claude" ? "npm install -g @anthropic-ai/claude-code" : "npm install -g @openai/codex";
  return `Cannot start ${label} jobs because the \`${command}\` CLI was not found on PATH. Install it (for example: ${install}), then restart Antigravity. GeminIron's Context & Usage monitor and dashboard still work standalone without external CLIs.`;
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
function extractClaudeResult(stdoutPath, lastMsgPath) {
  let raw = "";
  try {
    raw = fs9.readFileSync(stdoutPath, "utf8").trim();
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
    if (isDict5(whole)) {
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
      if (!isDict5(event)) {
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
    fs9.writeFileSync(lastMsgPath, summary, "utf8");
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
    content = fs9.readFileSync(filePath, "utf8");
  } catch {
    return "";
  }
  const split = content.split(/\r?\n/);
  if (split.length > 0 && split[split.length - 1] === "") {
    split.pop();
  }
  return split.slice(-lines).join("\n");
}
function fileSize(filePath) {
  try {
    return fs9.statSync(filePath).size;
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
        prompt = fs9.readFileSync(path8.join(path8.dirname(stdoutPath), "prompt.txt"), "utf8");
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
function safeDiffSummary(cwd, includeDiff = false, maxLines = 250) {
  if (!fs9.existsSync(cwd)) {
    return {
      is_git_repo: false,
      changed_files: [],
      changed_files_total: 0,
      diff_stat: "",
      message: "Working directory no longer exists"
    };
  }
  return getDiffSummary(cwd, includeDiff, maxLines);
}
var JobManager = class _JobManager {
  stateDir;
  jobsDir;
  worktreesDir;
  activeContextPath;
  conversationBindingPath;
  pluginRoot;
  clock;
  cliBuilder;
  usesDefaultCliBuilder;
  capabilityProbe;
  env;
  readOnly;
  procs = /* @__PURE__ */ new Map();
  doneEvents = /* @__PURE__ */ new Map();
  finalizing = /* @__PURE__ */ new Set();
  cockpitStateBuilder = null;
  constructor(stateDir, options = {}) {
    this.stateDir = safeRealpath(expandUser2(stateDir));
    this.jobsDir = path8.join(this.stateDir, "jobs");
    this.worktreesDir = path8.join(this.stateDir, "worktrees");
    this.activeContextPath = path8.join(this.stateDir, "active_context.json");
    this.conversationBindingPath = conversationBindingPath(this.stateDir);
    this.pluginRoot = options.pluginRoot ?? options.plugin_root ?? PLUGIN_ROOT;
    this.clock = options.now ?? (() => Date.now() / 1e3);
    this.cliBuilder = options.buildCliCommand ?? options.build_cli_command ?? buildCliCommand;
    this.usesDefaultCliBuilder = !(options.buildCliCommand ?? options.build_cli_command);
    this.capabilityProbe = options.probeCapabilities ?? probeEnvironmentCapabilities;
    this.env = options.env ?? process.env;
    this.readOnly = Boolean(options.readOnly);
    if (!this.readOnly) {
      ensureStateDir(this.stateDir);
      fs9.mkdirSync(this.jobsDir, { recursive: true });
      fs9.mkdirSync(this.worktreesDir, { recursive: true });
    }
  }
  /** Epoch-seconds clock (injectable). */
  now() {
    return this.clock();
  }
  /** Best-effort external CLI availability for the dashboard and dispatch. */
  capabilities() {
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
  currentConversationId() {
    try {
      const raw = JSON.parse(fs9.readFileSync(this.conversationBindingPath, "utf8"));
      if (!isDict5(raw)) {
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
    return path8.join(this.jobsDir, jobId, "meta.json");
  }
  /** Return meta paths from this manager's state dir, newest names last. */
  metaSources() {
    const sources = [];
    try {
      for (const name of fs9.readdirSync(this.jobsDir).sort()) {
        const candidate = path8.join(this.jobsDir, name, "meta.json");
        if (fs9.existsSync(candidate)) {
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
    const jobDir = path8.join(this.jobsDir, String(withIdentity.job_id));
    fs9.mkdirSync(jobDir, { recursive: true });
    const tmp = path8.join(jobDir, "meta.json.tmp");
    fs9.writeFileSync(tmp, JSON.stringify(withIdentity, null, 2), "utf8");
    fs9.renameSync(tmp, path8.join(jobDir, "meta.json"));
  }
  /** camelCase alias for the atomic meta writer. */
  saveMeta(meta) {
    this._save_meta(meta);
  }
  loadMeta(jobId) {
    const target = this.metaPath(jobId);
    if (!fs9.existsSync(target)) {
      throw new Error(`Unknown job_id: ${jobId}`);
    }
    const meta = JSON.parse(fs9.readFileSync(target, "utf8"));
    return this.ensureProjectIdentity(meta);
  }
  load_meta(jobId) {
    return this.loadMeta(jobId);
  }
  ensureProjectIdentity(meta) {
    if (!isDict5(meta)) {
      return meta;
    }
    const root = meta.project_root;
    const name = meta.project_name;
    if (typeof root === "string" && root.trim()) {
      if (typeof name !== "string" || !name.trim()) {
        meta.project_name = path8.basename(root) || root;
      }
      return meta;
    }
    const cwdValue = meta.original_cwd || meta.effective_cwd || "";
    const worktree = isDict5(meta.worktree) ? meta.worktree : {};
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
      data = JSON.parse(fs9.readFileSync(this.activeContextPath, "utf8"));
    } catch {
      return null;
    }
    if (!isDict5(data)) {
      return null;
    }
    const root = data.project_root;
    if (typeof root !== "string" || !root.trim()) {
      return null;
    }
    const name = data.project_name;
    if (typeof name !== "string" || !name.trim()) {
      data.project_name = root === ALL_PROJECTS_ROOT ? ALL_PROJECTS_NAME : path8.basename(root) || root;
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
      name = root === ALL_PROJECTS_ROOT ? ALL_PROJECTS_NAME : path8.basename(root) || root;
    }
    const payload = {
      project_root: root,
      project_name: name,
      batch_id: batchId ?? null,
      updated_at: this.clock()
    };
    fs9.mkdirSync(this.stateDir, { recursive: true });
    const tmp = path8.join(this.stateDir, "active_context.json.tmp");
    fs9.writeFileSync(tmp, JSON.stringify(payload, null, 2), "utf8");
    fs9.renameSync(tmp, this.activeContextPath);
    return payload;
  }
  save_active_context(projectRoot, projectName, batchId) {
    return this.saveActiveContext(projectRoot, projectName, batchId);
  }
  /**
   * Atomically persist the task-splitting granularity into the state-dir
   * `config.json` while preserving unrelated keys (`cockpit_api`, etc.).
   * The value is re-read from disk after the rename so callers observe the
   * committed value even when env overrides mask it in the dashboard.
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
    const configPath = path8.join(this.stateDir, "config.json");
    let existing = {};
    try {
      const raw = JSON.parse(fs9.readFileSync(configPath, "utf8"));
      if (isDict5(raw)) {
        existing = raw;
      }
    } catch {
      existing = {};
    }
    const payload = { ...existing, delegation_granularity: normalized };
    fs9.mkdirSync(this.stateDir, { recursive: true });
    const tempPath = path8.join(
      this.stateDir,
      `.config.json.${process.pid}.${Date.now()}.${randomBytes2(4).toString("hex")}.tmp`
    );
    try {
      fs9.writeFileSync(tempPath, `${JSON.stringify(payload, null, 2)}
`, "utf8");
      fs9.renameSync(tempPath, configPath);
    } catch (error) {
      try {
        fs9.unlinkSync(tempPath);
      } catch {
      }
      throw error;
    }
    const committed = JSON.parse(fs9.readFileSync(configPath, "utf8"));
    return normalizeDelegationGranularity(committed?.delegation_granularity) ?? normalized;
  }
  set_delegation_granularity(granularity) {
    return this.setDelegationGranularity(granularity);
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
    if (!isDict5(meta) || meta.status !== "running") {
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
    const quietSec = logQuietSec(path8.join(this.jobsDir, jobId), this.clock());
    if (quietSec !== null && quietSec < ORPHAN_LOG_SETTLE_SEC) {
      return latest;
    }
    const inferred = inferOutcomeFromLog(
      path8.join(this.jobsDir, jobId),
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
    const jobId = `${executor}-${hhmmss}-${randomBytes2(3).toString("hex")}`;
    const jobDir = path8.join(this.jobsDir, jobId);
    fs9.mkdirSync(jobDir, { recursive: true });
    let worktreeInfo = null;
    let effectiveCwd = baseCwd;
    if (useWorktree && !resumeSessionId) {
      const branchName = `geminiron/${jobId}`;
      const wtRoot = path8.join(this.worktreesDir, jobId);
      worktreeInfo = createWorktree(baseCwd, wtRoot, branchName);
      effectiveCwd = String(worktreeInfo.effective_cwd);
    }
    let resolvedRoot;
    let resolvedName;
    if (projectRoot) {
      resolvedRoot = safeRealpath(expandUser2(projectRoot));
      resolvedName = projectName || path8.basename(resolvedRoot) || resolvedRoot;
    } else {
      [resolvedRoot, resolvedName] = resolveProjectIdentity(baseCwd, worktreeInfo);
    }
    const isGit = isGitRepo(effectiveCwd);
    const fullPrompt = resumeSessionId ? prompt : `${ROLE_PREAMBLES[role]}

${prompt}`;
    const stdoutPath = path8.join(jobDir, "stdout.log");
    const stderrPath = path8.join(jobDir, "stderr.log");
    const lastMsgPath = path8.join(jobDir, "last_message.md");
    fs9.writeFileSync(path8.join(jobDir, "prompt.txt"), fullPrompt, "utf8");
    const [cmd, stdinText] = this.cliBuilder(
      executor,
      fullPrompt,
      effectiveCwd,
      resolvedMode,
      lastMsgPath,
      model,
      resumeSessionId,
      isGit
    );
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
    const promise = new Promise((resolve7) => {
      resolveFn = resolve7;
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
      outFd = fs9.openSync(stdoutPath, "w");
      errFd = fs9.openSync(stderrPath, "w");
    } catch {
      try {
        const meta2 = this.loadMeta(jobId);
        meta2.status = "failed";
        meta2.exit_code = 1;
        meta2.finished_at = this.clock();
        this._save_meta(meta2);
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
      const spawnResult = await new Promise((resolve7) => {
        let settled = false;
        let childProcess;
        try {
          childProcess = spawn(cmd[0], cmd.slice(1), {
            cwd: effectiveCwd,
            env: this.childEnv(),
            stdio: [stdinText !== null ? "pipe" : "ignore", outFd, errFd],
            detached: true
          });
        } catch (error) {
          resolve7({ ok: false, error });
          return;
        }
        childProcess.once("spawn", () => {
          if (!settled) {
            settled = true;
            resolve7({ ok: true, child: childProcess });
          }
        });
        childProcess.once("error", (error) => {
          if (!settled) {
            settled = true;
            resolve7({ ok: false, error });
          }
        });
      });
      if (!spawnResult.ok) {
        const message = spawnResult.error.code === "ENOENT" ? missingExecutorMessage(executor) : `Runner error: ${spawnResult.error.message}`;
        try {
          fs9.writeSync(errFd, Buffer.from(`${message}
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
        const exitPromise = new Promise((resolve7) => {
          resolveExit = resolve7;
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
              const stat = fs9.statSync(stdoutPath, { bigint: true });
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
        fs9.writeSync(errFd, Buffer.from(`Runner error: ${message}
`, "utf8"));
      } catch {
      }
      exitCode = 1;
    } finally {
      try {
        fs9.closeSync(outFd);
      } catch {
      }
      try {
        fs9.closeSync(errFd);
      } catch {
      }
    }
    this.finalizing.add(jobId);
    let parsedSessionId = null;
    try {
      if (fs9.existsSync(stdoutPath)) {
        if (executor === "claude") {
          parsedSessionId = extractClaudeResult(stdoutPath, lastMsgPath)[0];
        } else {
          const [sessionId, , fallback] = scanCodexJsonl(stdoutPath);
          parsedSessionId = sessionId;
          if (!fs9.existsSync(lastMsgPath) && fallback) {
            fs9.writeFileSync(lastMsgPath, fallback, "utf8");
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
        meta.status = "completed";
      } else {
        meta.status = "failed";
      }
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
    try {
      this._save_meta(meta);
    } catch {
    }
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
        if (fs9.existsSync(lastMsgPath)) {
          summaryText = fs9.readFileSync(lastMsgPath, "utf8").trim();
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
  wait_or_poll(jobIds, waitSeconds = 20) {
    return this.waitOrPoll(jobIds, waitSeconds);
  }
  resumeTask(arg, promptArg, optionsArg) {
    const opts = typeof arg === "string" ? { ...optionsArg ?? {}, jobId: arg, prompt: promptArg ?? "" } : arg;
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
    if (!fs9.existsSync(effCwd)) {
      throw new Error(`Job working directory no longer exists: ${effCwd}`);
    }
    const batchId = (opts.batchId ?? opts.batch_id) != null ? opts.batchId ?? opts.batch_id : prev.batch_id ?? null;
    const taskTitle = (opts.taskTitle ?? opts.task_title) != null ? opts.taskTitle ?? opts.task_title : prev.task_title ?? null;
    const phase = (opts.phase ?? null) != null ? opts.phase : prev.phase ?? null;
    const maxConsecutiveErrors = (opts.maxConsecutiveErrors ?? opts.max_consecutive_errors) != null ? opts.maxConsecutiveErrors ?? opts.max_consecutive_errors : prev.max_consecutive_errors ?? null;
    const maxTurns = (opts.maxTurns ?? opts.max_turns) != null ? opts.maxTurns ?? opts.max_turns : prev.max_turns ?? null;
    const allowedPaths = (opts.allowedPaths ?? opts.allowed_paths) != null ? opts.allowedPaths ?? opts.allowed_paths : prev.allowed_paths ?? null;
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
      originConversationId: opts.originConversationId ?? opts.origin_conversation_id ?? this.currentConversationId() ?? prev.origin_conversation_id ?? null
    });
  }
  resume_task(jobId, prompt, options) {
    return this.resumeTask(jobId, prompt, options);
  }
  // -- meta loading / chain info ------------------------------------------
  loadAllMetas() {
    const metas = [];
    const seen = /* @__PURE__ */ new Set();
    for (const source of this.metaSources()) {
      let raw;
      try {
        raw = JSON.parse(fs9.readFileSync(source, "utf8"));
      } catch {
        continue;
      }
      if (!isDict5(raw) || !raw.job_id) {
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
    const tele = { ...analysis.telemetry };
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
      if (isDict5(step) && typeof step.timestamp === "number") {
        stepTimestamps.push(step.timestamp);
      }
    }
    const activityTimestamps = [...stepTimestamps];
    if (activityTimestamps.length === 0) {
      for (const activityPath of [stdoutPath, stderrPath, lastMsgPath]) {
        try {
          activityTimestamps.push(fs9.statSync(activityPath).mtimeMs / 1e3);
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
    const worktree = isDict5(meta.worktree) ? meta.worktree : {};
    let worktreeStatus = meta.worktree_status;
    if (!worktreeStatus) {
      worktreeStatus = Object.keys(worktree).length > 0 ? "isolated" : "none";
    }
    let changedFiles = [];
    let changedFilesCount = 0;
    let diffStat = "";
    if (meta.mode === "workspace_write" || isDict5(meta.worktree) && Object.keys(meta.worktree).length > 0) {
      const diffInfo = safeDiffSummary(String(meta.effective_cwd), false);
      if (diffInfo.is_git_repo) {
        changedFiles = diffInfo.changed_files ?? [];
        changedFilesCount = diffInfo.changed_files_total ?? changedFiles.length;
        diffStat = diffInfo.diff_stat ?? "";
      }
    }
    let summaryPreview = snapshot.last_text || "";
    if (!summaryPreview && fs9.existsSync(lastMsgPath)) {
      summaryPreview = fs9.readFileSync(lastMsgPath, "utf8").trim();
    }
    const finishedAt = meta.finished_at ?? null;
    const elapsed = roundHalfEven((Number(finishedAt) || this.clock()) - Number(meta.created_at ?? this.clock()), 1);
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
      stderr_tail: readTail(stderrPath, 5)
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
      return [normalized, path8.basename(normalized) || normalized];
    }
    const context = this.loadActiveContext();
    if (context !== null) {
      const root2 = _JobManager.coerceProjectRoot(context.project_root);
      const contextUsable = root2 !== null && (root2 === ALL_PROJECTS_ROOT || fs9.existsSync(root2));
      if (contextUsable && root2 !== null) {
        if (root2 === ALL_PROJECTS_ROOT) {
          return [ALL_PROJECTS_ROOT, ALL_PROJECTS_NAME];
        }
        const name2 = context.project_name || path8.basename(root2) || root2;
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
            return [liveRoot, liveName || path8.basename(liveRoot) || liveRoot];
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
    const name = latest.project_name || path8.basename(root) || root;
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
        project_name: name || path8.basename(root) || root,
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
    const projectRootOpt = optionsObj.projectRoot ?? optionsObj.project_root ?? null;
    const limit = Math.max(1, Math.min(Math.trunc(Number(optionsObj.limit ?? 40)), 200));
    const baseMetasAll = this.loadAllMetas();
    const unfilteredMetas = baseMetasAll;
    let baseMetas = baseMetasAll;
    const [resolvedRoot, resolvedName] = this.resolveDashboardProject(projectRootOpt, baseMetasAll);
    const activeProject = { project_root: resolvedRoot, project_name: resolvedName };
    if (resolvedRoot !== null && resolvedRoot !== ALL_PROJECTS_ROOT) {
      baseMetas = baseMetas.filter(
        (meta) => _JobManager.coerceProjectRoot(meta.project_root) === resolvedRoot
      );
    }
    let allMetas = baseMetas;
    const batchScope = batchIdOpt === ALL_BATCHES ? "all" : "batch";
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
    const visibleMetas = allMetas.slice(0, limit);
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
      active_project: activeProject,
      delegation_granularity: getDelegationGranularity(this.stateDir, {
        pluginRoot: this.pluginRoot,
        env: this.env
      }),
      projects: this.dashboardProjects(unfilteredMetas, activeProject),
      focus_batch_id: finalFocusBatchId,
      batch_scope: batchScope,
      latest_batch_id: _JobManager.latestBatchId(baseMetas),
      focus_job_id: selectedJobIdOpt,
      summary,
      health_summary: healthSummary,
      project_health_summary: projectHealthSummary,
      batches: _JobManager.dashboardBatches(batchJobs),
      jobs,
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
    if (action === "get_cockpit_state") {
      const state = this.buildCockpitState({
        projectRoot: projectRootOpt,
        batchId: batchIdOpt,
        window: options.window ?? null,
        conversationId: options.conversationId ?? options.conversation_id ?? null,
        limit: options.limit ?? 40,
        selectedJobId: selectedJobIdOpt || jobIdOpt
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
        projectRoot: projectRootOpt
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
    if (action === "refresh") {
      const state = this.getDashboardState({
        limit: options.limit ?? 40,
        selectedJobId: selectedJobIdOpt || jobIdOpt,
        batchId: batchIdOpt,
        projectRoot: projectRootOpt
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
        `Invalid action '${action}'. Expected refresh, cancel, cleanup_worktree, merge_worktree, get_details, set_granularity, or get_cockpit_state.`
      );
    }
    if (isDict5(result)) {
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
    const logTailLines = options.logTailLines ?? options.log_tail_lines ?? 60;
    const meta = this.loadMeta(jobId);
    const lastMsgPath = String(meta.last_msg_path);
    const stdoutPath = String(meta.stdout_path);
    const stderrPath = String(meta.stderr_path);
    let fullMsg = fs9.existsSync(lastMsgPath) ? fs9.readFileSync(lastMsgPath, "utf8").trim() : "";
    const [truncatedMsg, msgTruncated] = truncateText(fullMsg, 6e3);
    fullMsg = truncatedMsg;
    const analysis = analyzeStdout(stdoutPath, meta.executor ?? null);
    const tele = { ...analysis.telemetry };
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
    if (meta.mode === "workspace_write" || isDict5(meta.worktree) && Object.keys(meta.worktree).length > 0) {
      const diffInfo = safeDiffSummary(String(meta.effective_cwd), false);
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
      last_message_truncated: msgTruncated,
      stdout_tail: readTail(stdoutPath, logTailLines),
      stderr_tail: readTail(stderrPath, logTailLines)
    };
    if (includeDiff) {
      details.git = safeDiffSummary(String(meta.effective_cwd), true, diffMaxLines);
    }
    return details;
  }
  get_task_details(jobId, options = {}) {
    return this.getTaskDetails(jobId, options);
  }
  mergeWorktree(jobId, cleanup = false) {
    const meta = this.loadMeta(jobId);
    if (meta.status === "running") {
      throw new Error(`Job ${jobId} is still running.`);
    }
    const wt = meta.worktree;
    if (!isDict5(wt) || Object.keys(wt).length === 0) {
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
  manageJob(action, jobId, limit = 20) {
    if (action === "list") {
      const byId = /* @__PURE__ */ new Map();
      const order = /* @__PURE__ */ new Map();
      for (const source of this.metaSources()) {
        let meta2;
        try {
          meta2 = this.reconcileLiveness(JSON.parse(fs9.readFileSync(source, "utf8")));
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
          order.set(id, fs9.statSync(source).mtimeMs / 1e3);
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
      if (!isDict5(wt) || Object.keys(wt).length === 0) {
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
    throw new Error(`Invalid action '${action}'. Expected 'list', 'cancel', or 'cleanup_worktree'.`);
  }
  manage_job(action, jobId, limit = 20) {
    return this.manageJob(action, jobId, limit);
  }
  /** Lightweight job rows for the context monitor, deduplicated by job_id. */
  listJobsForMonitor() {
    const jobs = [];
    const seen = /* @__PURE__ */ new Set();
    for (const source of this.metaSources()) {
      let meta;
      try {
        meta = JSON.parse(fs9.readFileSync(source, "utf8"));
      } catch {
        continue;
      }
      if (!isDict5(meta)) {
        continue;
      }
      const jobDir = path8.dirname(source);
      const jobId = typeof meta.job_id === "string" && meta.job_id ? meta.job_id : path8.basename(jobDir);
      if (seen.has(jobId)) {
        continue;
      }
      seen.add(jobId);
      let executor = typeof meta.executor === "string" && meta.executor ? meta.executor : jobId.split("-")[0];
      let telemetryData = {};
      try {
        const stdoutPath = typeof meta.stdout_path === "string" && meta.stdout_path ? meta.stdout_path : path8.join(jobDir, "stdout.log");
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
  "interrupted"
]);
var RUNNING_STATUSES2 = /* @__PURE__ */ new Set(["running", "queued", "pending", "starting", "in_progress"]);
var SUMMARY_MAX_CHARS = 900;
var DEFAULT_IDLE_GRACE_SEC = 8;
var DEFAULT_STOP_MAX_AGE_SEC = 600;
var DEFAULT_STOP_BUSY_MAX_AGE_SEC = 120;
var DEFAULT_MAX_MESSAGE_CHARS = 1600;
var DEFAULT_WAKE_COALESCE_SEC = 45;
function isDict6(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function expandUser3(value) {
  if (value === "~") {
    return os5.homedir();
  }
  if (value.startsWith("~/")) {
    return path9.join(os5.homedir(), value.slice(2));
  }
  return value;
}
function resolveStateDir2(env = process.env) {
  for (const key of ["PLUGIN_DATA", "GEMINIRON_STATE_DIR"]) {
    const value = env[key];
    if (value && !value.includes("${")) {
      return path9.resolve(expandUser3(value));
    }
  }
  return path9.join(os5.homedir(), ".gemini", "antigravity", "plugin_data", "geminiron");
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
    const raw = JSON.parse(fs10.readFileSync(path9.join(jobDir, "meta.json"), "utf8"));
    if (!isDict6(raw)) {
      return null;
    }
    meta = raw;
  } catch {
    return null;
  }
  const jobId = typeof meta.job_id === "string" && meta.job_id ? meta.job_id : path9.basename(jobDir);
  const worktree = isDict6(meta.worktree) ? meta.worktree : {};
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
    finished_at: typeof meta.finished_at === "number" ? meta.finished_at : null
  };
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
  return path9.join(stateDir, "wake_sent.json");
}
function lastWakeAt(stateDir, conversationId) {
  try {
    const raw = JSON.parse(fs10.readFileSync(wakeStampPath(stateDir), "utf8"));
    if (!isDict6(raw)) return null;
    const value = raw[conversationId];
    return typeof value === "number" ? value : null;
  } catch {
    return null;
  }
}
function stampWake(stateDir, conversationId, nowSec) {
  let current = {};
  try {
    const raw = JSON.parse(fs10.readFileSync(wakeStampPath(stateDir), "utf8"));
    if (isDict6(raw)) current = raw;
  } catch {
  }
  const pruned = {};
  for (const [key, value] of Object.entries(current)) {
    if (typeof value === "number" && nowSec - value < 24 * 3600) {
      pruned[key] = value;
    }
  }
  pruned[conversationId] = nowSec;
  try {
    const target = wakeStampPath(stateDir);
    fs10.mkdirSync(path9.dirname(target), { recursive: true });
    const tmp = `${target}.${process.pid}.tmp`;
    fs10.writeFileSync(tmp, `${JSON.stringify(pruned)}
`, { mode: 384 });
    fs10.renameSync(tmp, target);
  } catch {
  }
}
function transcriptIdle(transcriptPath, nowSec, graceSec = DEFAULT_IDLE_GRACE_SEC) {
  if (graceSec <= 0) {
    return true;
  }
  if (!transcriptPath) {
    return true;
  }
  try {
    const stat = fs10.statSync(transcriptPath);
    return nowSec - stat.mtimeMs / 1e3 >= graceSec;
  } catch {
    return true;
  }
}
function conversationIdle(conversationId, transcriptPath, nowSec, options) {
  const graceSec = options.graceSec ?? DEFAULT_IDLE_GRACE_SEC;
  if (graceSec <= 0) {
    return true;
  }
  try {
    const raw = JSON.parse(
      fs10.readFileSync(conversationIdlePath(conversationId, options.stateDir), "utf8")
    );
    if (isDict6(raw) && typeof raw.at === "number") {
      const age = nowSec - raw.at;
      const idle = raw.fully_idle === true;
      const maxAge = idle ? options.stopMaxAgeSec ?? DEFAULT_STOP_MAX_AGE_SEC : options.stopBusyMaxAgeSec ?? DEFAULT_STOP_BUSY_MAX_AGE_SEC;
      if (age <= maxAge) {
        return idle;
      }
    }
  } catch {
  }
  return transcriptIdle(transcriptPath, nowSec, graceSec);
}
function conversationTranscriptPath(conversationId, appDataDir = path9.join(os5.homedir(), ".gemini", "antigravity")) {
  return path9.join(
    appDataDir,
    "brain",
    conversationId,
    ".system_generated",
    "logs",
    "transcript.jsonl"
  );
}
function readHub(daemonDir = path9.join(os5.homedir(), ".gemini", "antigravity", "daemon")) {
  let names;
  try {
    names = fs10.readdirSync(daemonDir).filter((name) => name.startsWith("hub_") && name.endsWith(".json"));
  } catch {
    return null;
  }
  for (const name of names) {
    try {
      const raw = JSON.parse(fs10.readFileSync(path9.join(daemonDir, name), "utf8"));
      if (!isDict6(raw)) continue;
      const httpPort = Number(raw.httpPort);
      const csrfToken = typeof raw.csrfToken === "string" ? raw.csrfToken : "";
      if (!Number.isInteger(httpPort) || httpPort <= 0 || !csrfToken) continue;
      return { httpPort, csrfToken };
    } catch {
    }
  }
  return null;
}
function markNotified(jobDir, nowSec) {
  const metaPath = path9.join(jobDir, "meta.json");
  let meta;
  try {
    const raw = JSON.parse(fs10.readFileSync(metaPath, "utf8"));
    if (!isDict6(raw)) return false;
    meta = raw;
  } catch {
    return false;
  }
  if (typeof meta.notified_at === "number") {
    return true;
  }
  const tmp = `${metaPath}.${process.pid}.tmp`;
  try {
    fs10.writeFileSync(tmp, `${JSON.stringify({ ...meta, notified_at: nowSec }, null, 2)}
`, "utf8");
    fs10.renameSync(tmp, metaPath);
    return true;
  } catch {
    try {
      fs10.unlinkSync(tmp);
    } catch {
    }
    return false;
  }
}
var AGENTAPI_CANDIDATES = [
  path9.join(os5.homedir(), ".gemini", "antigravity", "bin", "agentapi"),
  "agentapi"
];
function agentapiCommand() {
  for (const candidate of AGENTAPI_CANDIDATES) {
    if (candidate === "agentapi") {
      return candidate;
    }
    try {
      fs10.accessSync(candidate, fs10.constants.X_OK);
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
  return await new Promise((resolve7) => {
    const child = spawn2(agentapiCommand(), ["send-message", conversationId, message], {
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
      resolve7({ ok: false, detail: error.message });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      const detail = (stderr || stdout).trim().slice(0, 400);
      resolve7({ ok: code === 0, detail: detail || `exit ${code}` });
    });
  });
}
function acquireLock(jobDir) {
  const lockPath = path9.join(jobDir, ".notify.lock");
  try {
    fs10.writeFileSync(lockPath, String(process.pid), { flag: "wx" });
    return lockPath;
  } catch {
    try {
      const age = Date.now() - fs10.statSync(lockPath).mtimeMs;
      if (age > 10 * 60 * 1e3) {
        fs10.rmSync(lockPath, { force: true });
        fs10.writeFileSync(lockPath, String(process.pid), { flag: "wx" });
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
    fs10.rmSync(lockPath, { force: true });
  } catch {
  }
}
function readSummary(jobDir, max = SUMMARY_MAX_CHARS) {
  for (const name of ["last_message.md", "last_message.txt"]) {
    try {
      const text2 = fs10.readFileSync(path9.join(jobDir, name), "utf8").trim();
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
    const size = fs10.statSync(transcriptPath).size;
    const start = Math.max(0, size - 96 * 1024);
    const fd = fs10.openSync(transcriptPath, "r");
    try {
      const buffer = Buffer.alloc(size - start);
      fs10.readSync(fd, buffer, 0, buffer.length, start);
      return buffer.toString("utf8").split("\n").some((line) => line.includes("[GeminIron]") && line.includes(jobId));
    } finally {
      fs10.closeSync(fd);
    }
  } catch {
    return false;
  }
}
function listJobDirs(stateDir) {
  const jobsDir = path9.join(stateDir, "jobs");
  try {
    return fs10.readdirSync(jobsDir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => path9.join(jobsDir, entry.name));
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
function reconcileOrphanedJob(jobDir, nowSec) {
  const metaPath = path9.join(jobDir, "meta.json");
  let meta;
  try {
    const raw = JSON.parse(fs10.readFileSync(metaPath, "utf8"));
    if (!isDict6(raw)) return false;
    meta = raw;
  } catch {
    return false;
  }
  if (!RUNNING_STATUSES2.has(String(meta.status || "").toLowerCase())) {
    return false;
  }
  const startedAt = Number(meta.created_at ?? 0);
  if (!(startedAt > 0) || nowSec - startedAt < 30) {
    return false;
  }
  if (pidAlive(Number.isInteger(meta.pid) ? Number(meta.pid) : null)) {
    return false;
  }
  const quietSec = logQuietSec(jobDir, nowSec);
  if (quietSec !== null && quietSec < ORPHAN_LOG_SETTLE_SEC) {
    return false;
  }
  const inferred = inferOutcomeFromLog(jobDir, typeof meta.executor === "string" ? meta.executor : null);
  const next = {
    ...meta,
    status: inferred ? inferred.status : "interrupted",
    exit_code: inferred ? inferred.exitCode : meta.exit_code,
    timeout_reason: inferred ? null : meta.timeout_reason ?? "worker_exited",
    finished_at: meta.finished_at ?? nowSec
  };
  const tmp = `${metaPath}.${process.pid}.tmp`;
  try {
    fs10.writeFileSync(tmp, `${JSON.stringify(next, null, 2)}
`, "utf8");
    fs10.renameSync(tmp, metaPath);
    return true;
  } catch {
    try {
      fs10.unlinkSync(tmp);
    } catch {
    }
    return false;
  }
}
function metaMtimeSec(path11) {
  try {
    return fs10.statSync(path11).mtimeMs / 1e3;
  } catch {
    return null;
  }
}
function superviseRunningJob(jobDir, nowSec) {
  const metaPath = path9.join(jobDir, "meta.json");
  let meta;
  try {
    const raw = JSON.parse(fs10.readFileSync(metaPath, "utf8"));
    if (!isDict6(raw)) return "skipped";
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
  const stdoutPath = path9.join(jobDir, "stdout.log");
  const activityAt = metaMtimeSec(stdoutPath) ?? createdAt;
  let reason = null;
  const wallSec = Number(meta.timeout_sec);
  if (Number.isFinite(wallSec) && wallSec > 0 && nowSec - createdAt >= wallSec) {
    reason = "wall_clock";
  } else {
    const idleSec = Number(meta.idle_timeout_sec);
    if (Number.isFinite(idleSec) && idleSec > 0 && nowSec - activityAt >= idleSec) {
      reason = "idle";
    }
  }
  if (reason === null) {
    const stamp = new Date(activityAt * 1e3).toISOString();
    const existing = Date.parse(String(meta.heartbeat_at ?? ""));
    const ownerIsFresh = Number.isFinite(existing) && Math.abs(existing / 1e3 - activityAt) <= 30;
    if (!ownerIsFresh && meta.last_output_at !== stamp) {
      try {
        fs10.writeFileSync(
          `${metaPath}.${process.pid}.tmp`,
          `${JSON.stringify({ ...meta, last_output_at: stamp, heartbeat_at: stamp }, null, 2)}
`,
          "utf8"
        );
        fs10.renameSync(`${metaPath}.${process.pid}.tmp`, metaPath);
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
    finished_at: nowSec,
    heartbeat_at: new Date(activityAt * 1e3).toISOString()
  };
  try {
    fs10.writeFileSync(`${metaPath}.${process.pid}.tmp`, `${JSON.stringify(next, null, 2)}
`, "utf8");
    fs10.renameSync(`${metaPath}.${process.pid}.tmp`, metaPath);
  } catch {
    return "skipped";
  }
  return "timed_out";
}
async function runNotifierTick(options = {}) {
  const stateDir = options.stateDir ?? resolveStateDir2();
  const appDataDir = options.appDataDir ?? path9.join(os5.homedir(), ".gemini", "antigravity");
  const idleGraceSec = options.idleGraceSec ?? DEFAULT_IDLE_GRACE_SEC;
  const coalesceSec = options.wakeCoalesceSec ?? DEFAULT_WAKE_COALESCE_SEC;
  const deliver = options.deliver ?? ((conversationId, message) => sendWake(conversationId, message));
  const nowSec = Date.now() / 1e3;
  const result = { sent: [], skipped: [] };
  const byConversation = /* @__PURE__ */ new Map();
  for (const jobDir of listJobDirs(stateDir)) {
    reconcileOrphanedJob(jobDir, nowSec);
    superviseRunningJob(jobDir, nowSec);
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
      markNotified(jobDir, nowSec);
      result.skipped.push({ job_id: job.job_id, reason: "already seen in transcript" });
      continue;
    }
    if (!conversationIdle(job.origin_conversation_id, transcript, nowSec, {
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
    if (previousWake !== null && nowSec - previousWake < coalesceSec) {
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
    const delivered = await deliver(conversationId, message);
    if (!delivered.ok) {
      for (const item of claimed) releaseLock(item.lock);
      result.skipped.push({
        job_id: claimed.map((item) => item.job.job_id).join(","),
        reason: `delivery failed: ${delivered.detail}`
      });
      options.log?.(`[geminiron] wake-up failed for ${conversationId}: ${delivered.detail}`);
      continue;
    }
    for (const item of claimed) {
      markNotified(item.dir, nowSec);
      releaseLock(item.lock);
    }
    stampWake(stateDir, conversationId, nowSec);
    result.sent.push({
      conversation_id: conversationId,
      job_ids: claimed.map((item) => item.job.job_id),
      message
    });
  }
  return result;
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
    enum: ["claude", "codex"],
    description: "Which local agent CLI to invoke."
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
    description: "Asynchronously dispatch a codebase exploration, implementation, testing, or code-review task to a local Claude Code (`claude -p`) or Codex CLI (`codex exec`) executor. Returns immediately with a job_id so long tasks never block or timeout.",
    inputSchema: {
      type: "object",
      properties: { ...DISPATCH_PROPERTIES, ...LOOP_PROPERTIES },
      required: ["executor", "prompt", "cwd"]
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
    description: "Inspect longer summary output, bounded log tails, and optionally a bounded git diff for a specific job on demand.",
    inputSchema: {
      type: "object",
      properties: {
        job_id: { type: "string" },
        include_diff: { type: "boolean", default: false },
        diff_max_lines: { type: "integer", default: 250 },
        log_tail_lines: { type: "integer", default: 60 }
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
    description: "List recent jobs, cancel a running job, or clean up a job's temporary worktree.",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["list", "cancel", "cleanup_worktree"]
        },
        job_id: { type: "string" },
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
            "update_monitor_settings"
          ]
        },
        job_id: { type: "string" },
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
        theme: {
          type: "string",
          enum: ["auto", "light", "dark"],
          description: "Optional persisted monitor theme for update_monitor_settings."
        },
        include_diff: { type: "boolean", default: true },
        cleanup: { type: "boolean", default: false },
        diff_max_lines: { type: "integer", default: 250 },
        log_tail_lines: { type: "integer", default: 80 },
        project_root: {
          type: "string",
          description: "Project scope for refresh; '__all__' for all projects."
        },
        batch_id: { type: "string" },
        selected_job_id: { type: "string" },
        settings: {
          type: "object",
          description: "Partial monitor settings patch for update_monitor_settings."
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
          enum: ["refresh", "update_settings"],
          description: "refresh returns a fresh payload; update_settings persists then returns one."
        },
        conversation_id: { type: "string" },
        window: {
          type: "string",
          enum: ["5h", "since_reset", "today", "7d", "all"]
        },
        project_root: { type: "string" },
        theme: {
          type: "string",
          enum: ["auto", "light", "dark"],
          description: "Optional persisted monitor theme."
        },
        settings: {
          type: "object",
          description: "Partial settings patch for update_settings."
        }
      },
      required: ["action"]
    },
    // Antigravity only registers tools whose visibility includes "model" in its
    // per-server registry, so an app-only tool is reported as disabled when the
    // UI calls it via app.callServerTool. Keep "model" alongside "app" so the
    // schema is materialized and the endpoint stays reachable from the app.
    _meta: { ui: { visibility: ["model", "app"] } }
  }
];
function resolveStateDir3() {
  return resolveStateDir(process.env);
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
  const htmlPath = override ? path10.resolve(expandHome(override)) : path10.join(PLUGIN_ROOT, "dist", "ui", "dashboard.html");
  let html = DASHBOARD_FALLBACK_HTML;
  try {
    if (fs11.statSync(htmlPath).isFile()) {
      html = fs11.readFileSync(htmlPath, "utf8");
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
    return path10.join(process.env.HOME ?? "~", value.slice(2));
  }
  return value;
}
function dashboardPayload(manager, options = {}) {
  const surface = options.surface ?? "inline";
  const projectArg = options.projectRoot || options.cwd || null;
  const state = manager.getDashboardState({
    limit: options.limit ?? 40,
    selectedJobId: options.jobId ?? null,
    batchId: options.batchId ?? null,
    projectRoot: projectArg
  });
  const activeProject = state.active_project ?? {};
  const activeRoot = activeProject.project_root;
  if (projectArg && activeRoot && activeRoot !== ALL_PROJECTS_ROOT) {
    manager.saveActiveContext(activeRoot, activeProject.project_name, state.focus_batch_id);
  }
  state.surface = surface;
  const summary = {
    dashboard: surface === "side_panel" ? SIDE_PANEL_URI : DASHBOARD_URI,
    surface,
    active_project: activeProject,
    focus_batch_id: state.focus_batch_id,
    focus_job_id: state.focus_job_id,
    jobs: state.summary.total,
    running: state.summary.running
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
function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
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
        const result = await this.callTool(name, args);
        if (result && typeof result === "object" && result._content !== null && result._content !== void 0 && result._structured !== null && result._structured !== void 0) {
          return _MCPServer.ok(reqId, {
            content: [{ type: "text", text: JSON.stringify(result._content, null, 2) }],
            structuredContent: result._structured,
            isError: false
          });
        }
        return _MCPServer.ok(reqId, {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
          isError: false
        });
      }
      return _MCPServer.err(reqId, -32601, `Method not found: ${method}`);
    } catch (error) {
      if (method === "tools/call") {
        return _MCPServer.ok(reqId, {
          content: [{ type: "text", text: `Tool error: ${errorMessage(error)}` }],
          isError: true
        });
      }
      return _MCPServer.err(reqId, -32e3, errorMessage(error));
    }
  }
  async callTool(name, args) {
    if (name === "dispatch_task") {
      return this.manager.dispatchTask({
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
        originConversationId: this.manager.currentConversationId()
      });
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
      return this.manager.getTaskDetails(args.job_id, {
        includeDiff: Boolean(args.include_diff ?? false),
        diffMaxLines: Number(args.diff_max_lines ?? 250),
        logTailLines: Number(args.log_tail_lines ?? 60)
      });
    }
    if (name === "merge_worktree") {
      return this.manager.mergeWorktree(args.job_id, Boolean(args.cleanup ?? false));
    }
    if (name === "manage_job") {
      return this.manager.manageJob(
        args.action,
        args.job_id ?? null,
        Number(args.limit ?? 20)
      );
    }
    if (name === "open_dashboard" || name === "open_side_panel") {
      return dashboardPayload(this.manager, {
        surface: name === "open_side_panel" ? "side_panel" : "inline",
        projectRoot: args.project_root ?? null,
        cwd: args.cwd ?? null,
        batchId: args.batch_id ?? null,
        jobId: args.job_id ?? null,
        limit: Number(args.limit ?? 40)
      });
    }
    if (name === "app_get_dashboard_state") {
      const state = this.manager.getDashboardState({
        limit: Number(args.limit ?? 40),
        selectedJobId: args.selected_job_id ?? null,
        batchId: args.batch_id ?? null,
        projectRoot: args.project_root ?? null
      });
      const summary = {
        generated_at: state.generated_at,
        active_project: state.active_project ?? null,
        jobs: state.summary.total,
        running: state.summary.running
      };
      return { _content: summary, _structured: state };
    }
    if (name === "app_job_action") {
      if (args.action === "get_cockpit_state") {
        const cockpitState = buildCockpitState(this.manager, this.monitor, {
          projectRoot: args.project_root ?? null,
          batchId: args.batch_id ?? null,
          window: args.window ?? null,
          conversationId: args.conversation_id ?? null,
          limit: Number(args.limit ?? 40),
          selectedJobId: args.selected_job_id ?? null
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
      if (args.action === "update_monitor_settings") {
        this.monitor.updateSettings(args.settings ?? {});
        const cockpitState = buildCockpitState(this.manager, this.monitor, {
          projectRoot: args.project_root ?? null,
          batchId: args.batch_id ?? null,
          window: args.window ?? null,
          conversationId: args.conversation_id ?? null,
          limit: Number(args.limit ?? 40),
          selectedJobId: args.selected_job_id ?? null
        });
        return {
          _content: {
            ok: true,
            action: "update_monitor_settings",
            priority_state: cockpitState.priority_state,
            jobs: cockpitState.dashboard.summary.total
          },
          _structured: cockpitState
        };
      }
      return this.manager.appJobAction({
        action: args.action,
        jobId: args.job_id ?? null,
        granularity: args.granularity ?? null,
        includeDiff: Boolean(args.include_diff ?? true),
        cleanup: Boolean(args.cleanup ?? false),
        diffMaxLines: Number(args.diff_max_lines ?? 250),
        logTailLines: Number(args.log_tail_lines ?? 80),
        surface: args.surface ?? "inline",
        projectRoot: args.project_root ?? null,
        batchId: args.batch_id ?? null,
        selectedJobId: args.selected_job_id ?? null,
        limit: Number(args.limit ?? 40),
        window: args.window ?? null,
        conversationId: args.conversation_id ?? null
      });
    }
    if (name === "app_context_monitor_action") {
      const action = args.action;
      if (action === "update_settings") {
        this.monitor.updateSettings(args.settings ?? {});
      } else if (action !== "refresh") {
        throw new Error(`Unknown context monitor action: ${action}`);
      }
      return contextMonitorPayload(this.monitor, {
        conversationId: args.conversation_id ?? null,
        window: args.window ?? null,
        projectRoot: args.project_root ?? null
      });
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
    await new Promise((resolve7) => process.stdout.once("drain", resolve7));
  }
}
async function main() {
  process.stdout.on("error", (err) => {
    if (err.code === "EPIPE") {
      process.exit(0);
    }
  });
  const manager = new JobManager(ensureStateDir(resolveStateDir3()));
  const server = new MCPServer(manager);
  const bridge = new CockpitHttpBridge(manager, server.monitor);
  let notifier = null;
  if (process.env.GEMINIRON_NOTIFIER_DISABLE !== "1") {
    notifier = startNotifier({
      stateDir: manager.stateDir,
      log: (line) => process.stderr.write(`${line}
`)
    });
  }
  let shuttingDown = false;
  const shutdown = async (code = 0) => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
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
      process.stderr.write(`[geminiron] cockpit bridge disabled: ${errorMessage(error)}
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
        error: { code: -32700, message: `Parse error: ${errorMessage(error)}` }
      };
    }
    if (response !== null) {
      await writeResponse(response);
    }
  }
  await shutdown(0);
}
function isEntrypoint() {
  const base = path10.basename(process.argv[1] ?? "");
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
  resolveStateDir3 as resolveStateDir
};
