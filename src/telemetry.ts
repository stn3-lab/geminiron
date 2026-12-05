// Bounded token/cost/health telemetry and verification gates for executor jobs.
//
// 1:1 port of `server/telemetry.py`. The parse cache is keyed by the file path
// plus `(size, mtime_ns)` so repeated dashboard polls stay a single `stat`.
// Token accounting normalizes `input_tokens` to the *total* prompt input
// (cached + cache-write + uncached).

import * as fs from "node:fs";
import { fileStatSig, pyString, roundHalfEven } from "./utils";

type Dict = Record<string, any>;

export const MAX_SCAN_BYTES = 16 * 1024 * 1024;
export const SUMMARY_SCAN_BYTES = 256 * 1024;

export const WARN_CONSECUTIVE_ERRORS = 5;
export const WARN_TURNS = 60;
export const WARN_TOTAL_TOKENS = 15_000_000;

const CHECK_LABELS: Record<string, string> = {
  tests: "单测",
  typecheck: "类型检查",
  build: "构建",
  lint: "规范检查",
  diff_scope: "改动范围",
};
const CHECK_ORDER = ["tests", "typecheck", "build", "lint"];
const ALLOWED_CHECK_STATUSES = new Set(["passed", "failed", "warning", "unknown"]);

const TESTS_RE =
  /(?:^|[\s;&|])(?:python3?\s+-m\s+)?(?:unittest|pytest|py\.test)\b|\b(?:npx\s+)?(?:vitest|jest)\b|\bgo\s+test\b|\bcargo\s+test\b|\b(?:npm|yarn|pnpm)\s+(?:run\s+)?test\b/i;
const TYPECHECK_RE = /\btsc\b|\bmypy\b|\bpyright\b/i;
const BUILD_RE =
  /\b(?:npm|yarn|pnpm)\s+run\s+build\b|\bvite\s+build\b|\bcargo\s+build\b|\bgo\s+build\b|\bmake\s+build\b/i;
const LINT_RE = /\bruff\b|\beslint\b|\b(?:npm|yarn|pnpm)\s+run\s+lint\b/i;

const SHELL_WRAPPER_RE = /^(?:\/usr)?\/bin\/(?:zsh|bash|sh)\s+-lc\s+([\s\S]*)$/;
const VERIFICATION_MARKER_RE = /VERIFICATION_JSON\s*:\s*/i;
const BLOCKING_REVIEW_RE =
  /(?:changes?\s+requested|request(?:ing)?\s+changes|blocking|rejected|cannot\s+approve|not\s+approved|不通过|需修改|无法通过|拒绝)/i;
const NO_BLOCKING_RE = /\bno\s+(?:blocking|critical|major)\s+issues?\b|\bno\s+issues?\s+found\b/i;

const RUNNING_STATUSES = new Set(["running", "queued", "pending", "starting", "in_progress"]);
const FAILED_STATUSES = new Set(["failed", "timed_out", "interrupted", "canceled", "cancelled"]);
const TERMINAL_STATUSES = new Set([...FAILED_STATUSES, "completed"]);

interface CacheEntry {
  size: number;
  mtimeNs: bigint;
  analysis: { telemetry: Dict; checks: Dict };
}
const CACHE = new Map<string, CacheEntry>();

// ---------------------------------------------------------------------------
// Normalized shapes
// ---------------------------------------------------------------------------

/** Canonical zeroed telemetry payload. */
export function emptyTelemetry(): Dict {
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
    has_data: false,
  };
}

export function notRequiredReview(): Dict {
  return {
    status: "not_required",
    cross_reviewed: false,
    reviewer_job_id: null,
    reviewer_executor: null,
    summary: null,
  };
}

function emptyAnalysis(): { telemetry: Dict; checks: Dict } {
  return { telemetry: emptyTelemetry(), checks: {} };
}

/** Drop the stat-keyed parse cache (tests and long-lived state resets). */
export function clearCache(): void {
  CACHE.clear();
}

// ---------------------------------------------------------------------------
// Bounded, cached log analysis
// ---------------------------------------------------------------------------

function readBounded(filePath: string, maxBytes = MAX_SCAN_BYTES): string {
  let fd: number | undefined;
  try {
    const stat = fs.statSync(filePath);
    const size = stat.size;
    fd = fs.openSync(filePath, "r");
    const length = Math.min(size, maxBytes);
    const start = size > maxBytes ? size - maxBytes : 0;
    const buffer = Buffer.alloc(length);
    let offset = 0;
    while (offset < length) {
      const read = fs.readSync(fd, buffer, offset, length - offset, start + offset);
      if (read <= 0) {
        break;
      }
      offset += read;
    }
    return buffer.subarray(0, offset).toString("utf8");
  } catch {
    return "";
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore
      }
    }
  }
}

/** Return cached `{telemetry, checks}` for a stdout log. */
export function analyzeStdout(path: string, executor: string | null | undefined): { telemetry: Dict; checks: Dict } {
  const signature = fileStatSig(path);
  if (!signature) {
    return emptyAnalysis();
  }
  const key = String(path);
  const cached = CACHE.get(key);
  if (cached && cached.size === signature.size && cached.mtimeNs === signature.mtimeNs) {
    return cached.analysis;
  }

  const text = readBounded(path);
  let analysis: { telemetry: Dict; checks: Dict };
  if (executor === "claude") {
    analysis = parseClaude(text);
  } else if (executor === "dsh") {
    analysis = parseDsh(text);
  } else if (executor === "codex") {
    analysis = parseCodex(text);
  } else {
    analysis = parseGeneric();
  }
  CACHE.set(key, { size: signature.size, mtimeNs: signature.mtimeNs, analysis });
  return analysis;
}

export function readTelemetry(path: string, executor: string | null | undefined): Dict {
  return { ...analyzeStdout(path, executor).telemetry };
}

export function readChecks(path: string, executor: string | null | undefined): Dict {
  const checks = analyzeStdout(path, executor).checks;
  const copy: Dict = {};
  for (const [name, value] of Object.entries(checks)) {
    copy[name] = { ...(value as Dict) };
  }
  return copy;
}

// ---------------------------------------------------------------------------
// Parsing helpers
// ---------------------------------------------------------------------------

function isDict(value: unknown): value is Dict {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPyTruthy(value: unknown): boolean {
  if (value === null || value === undefined || value === false) return false;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") return value.length > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "object") return Object.keys(value as Record<string, unknown>).length > 0;
  return true;
}

function firstTruthy(...values: unknown[]): unknown {
  for (const value of values) {
    if (isPyTruthy(value)) return value;
  }
  return undefined;
}

/** Python `int(value)` with the project's non-negative clamp. */
function toInt(value: unknown): number {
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

function oneLine(value: unknown, limit = 160): string {
  const text = pyString(value).split(/\s+/).filter(Boolean).join(" ");
  if (text.length <= limit) {
    return text;
  }
  return `${text.slice(0, Math.max(0, limit - 3))}...`;
}

/** Display shell commands without Codex's `/bin/zsh -lc` wrapper. */
export function unwrapCommand(command: unknown): string {
  const text = pyString(command).trim();
  const match = SHELL_WRAPPER_RE.exec(text);
  if (!match) {
    return text;
  }
  let payload = (match[1] ?? "").trim();
  if (payload.length >= 2 && payload[0] === payload[payload.length - 1] && ["'", '"'].includes(payload[0])) {
    payload = payload.slice(1, -1);
  }
  return payload.trim();
}

/** Map a shell command to a verification check name, or null. */
export function classifyCommand(command: string): string | null {
  if (!command) {
    return null;
  }
  if (TESTS_RE.test(command)) return "tests";
  if (TYPECHECK_RE.test(command)) return "typecheck";
  if (BUILD_RE.test(command)) return "build";
  if (LINT_RE.test(command)) return "lint";
  return null;
}

function failureDetail(output: string, command: string): string {
  for (const line of output.split(/\r?\n/)) {
    if (/\b(failed|failure|error|traceback|not found|expected)\b/i.test(line)) {
      return oneLine(line, 140);
    }
  }
  return oneLine(command, 140) || "check failed";
}

function successDetail(name: string, output: string, command: string): string {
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

function recordCheck(checks: Dict, command: string, success: boolean, output: string): void {
  const name = classifyCommand(command);
  if (name === null) {
    return;
  }
  const detail = success ? successDetail(name, output, command) : failureDetail(output, command);
  checks[name] = { status: success ? "passed" : "failed", detail };
}

class Accumulator {
  telemetry: Dict = emptyTelemetry();
  checks: Dict = {};
  liveUncached = 0;
  liveCached = 0;
  liveCreation = 0;
  liveOutput = 0;
  liveTurns = 0;
  finalUsage: Dict | null = null;
  finalTurns: number | null = null;
  costUsd: number | null = null;

  markData(): void {
    this.telemetry.has_data = true;
  }

  addClaudeUsage(usage: Dict, final: boolean): void {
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

  addCodexUsage(usage: Dict): void {
    this.markData();
    this.telemetry.input_tokens += toInt(usage.input_tokens);
    const cached = "cached_input_tokens" in usage ? usage.cached_input_tokens : usage.cache_read_input_tokens;
    this.telemetry.cached_input_tokens += toInt(cached);
    this.telemetry.output_tokens += toInt(usage.output_tokens);
  }

  finalizeClaude(): Dict {
    const tele = this.telemetry;
    let uncached: number;
    let cached: number;
    let creation: number;
    let output: number;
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

  finalizeCodex(turns: number): Dict {
    this.telemetry.turns = turns;
    return finalizeTelemetry(this.telemetry);
  }
}

function finalizeTelemetry(tele: Dict): Dict {
  const inputTokens = tele.input_tokens;
  const cached = tele.cached_input_tokens;
  tele.net_new_input_tokens = Math.max(0, inputTokens - cached);
  tele.total_tokens = inputTokens + tele.output_tokens;
  tele.cache_hit_rate = inputTokens > 0 ? roundHalfEven(cached / inputTokens, 4) : null;
  return tele;
}

function* iterEvents(text: string): Generator<Dict> {
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith("{")) {
      continue;
    }
    let event: unknown;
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

function contentBlocks(message: unknown, fallback?: unknown): unknown[] {
  const content = isDict(message) ? message.content : fallback;
  if (Array.isArray(content)) {
    return content;
  }
  if (content === null || content === undefined) {
    return [];
  }
  return [content];
}

function parseClaude(text: string): { telemetry: Dict; checks: Dict } {
  const acc = new Accumulator();
  const toolCommands = new Map<string, string>();

  for (const event of iterEvents(text)) {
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

function parseCodex(text: string): { telemetry: Dict; checks: Dict } {
  const acc = new Accumulator();
  let turnCompleted = 0;
  let turnStarted = 0;

  for (const event of iterEvents(text)) {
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
      if (["completed", "success", "succeeded"].includes(status) || item.error === null || item.error === undefined) {
        acc.telemetry.consecutive_errors = 0;
      }
    }
  }

  const turns = turnCompleted ? turnCompleted : turnStarted;
  return { telemetry: acc.finalizeCodex(turns), checks: acc.checks };
}

function dshToolResultFailed(event: Dict): boolean {
  const status = String(firstTruthy(event.status, "")).trim().toLowerCase();
  const resultText = pyString(firstTruthy(event.result, event.output, event.text, ""));
  return (
    (status !== "" && !["completed", "success", "ok"].includes(status)) ||
    Boolean(firstTruthy(event.isError, event.is_error, event.error)) ||
    /\[exit code:\s*[1-9]\d*\]/i.test(resultText)
  );
}

function parseDsh(text: string): { telemetry: Dict; checks: Dict } {
  const acc = new Accumulator();
  const toolCommands = new Map<string, string>();
  let turnStarted = 0;
  let turnEnded = 0;

  for (const event of iterEvents(text)) {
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
            firstTruthy(usage.cacheReadTokens, usage.cache_read_tokens, usage.cached_input_tokens, 0),
          );
          const creation = toInt(
            firstTruthy(
              usage.cacheWriteTokens,
              usage.cache_write_tokens,
              usage.cacheCreationTokens,
              usage.cache_creation_input_tokens,
              usage.cache_creation_tokens,
              0,
            ),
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

function parseGeneric(): { telemetry: Dict; checks: Dict } {
  return { telemetry: emptyTelemetry(), checks: {} };
}

// ---------------------------------------------------------------------------
// Verification extraction
// ---------------------------------------------------------------------------

function normalizeCheckStatus(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  let status = value.trim().toLowerCase();
  const aliases: Record<string, string> = {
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
    not_run: "unknown",
  };
  status = aliases[status] ?? status;
  return ALLOWED_CHECK_STATUSES.has(status) ? status : null;
}

function rawDecode(text: string): unknown {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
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
          return JSON.parse(text.slice(0, i + 1));
        } catch {
          return undefined;
        }
      }
    }
  }
  return undefined;
}

function extractVerificationJson(summaryText: string): Dict {
  if (!summaryText || !summaryText.toLowerCase().includes("verification_json")) {
    return {};
  }
  const match = VERIFICATION_MARKER_RE.exec(summaryText);
  if (!match || match.index === undefined) {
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

function flattenVerificationPayload(payload: Dict): Dict {
  const result: Dict = {};

  const absorb = (name: unknown, value: unknown): void => {
    if (typeof name !== "string" || !(name in CHECK_LABELS)) {
      return;
    }
    let status: string | null = null;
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

interface CheckRow {
  name: string;
  label: string;
  status: string;
  detail: string;
}

/** Materialize the full test/typecheck/build/lint checklist (unknown is honest). */
export function buildChecks(detected: Dict | null | undefined, summaryText = ""): CheckRow[] {
  const merged: Dict = {};
  for (const [name, value] of Object.entries(detected ?? {})) {
    if (name in CHECK_LABELS && isDict(value)) {
      const status = normalizeCheckStatus(value.status);
      if (status) {
        merged[name] = { status, detail: oneLine(firstTruthy(value.detail, ""), 160) };
      }
    }
  }
  Object.assign(merged, extractVerificationJson(summaryText));

  const checks: CheckRow[] = [];
  for (const name of CHECK_ORDER) {
    if (name === "lint" && !(name in merged)) {
      continue;
    }
    const entry = merged[name] ?? { status: "unknown", detail: "" };
    checks.push({
      name,
      label: CHECK_LABELS[name],
      status: entry.status,
      detail: entry.detail,
    });
  }
  return checks;
}

function normalizeChangedPath(line: string): string {
  let text = line.replace(/\s+$/, "").replace(/^"+|"+$/g, "");
  if (
    text.length >= 3 &&
    " MADRCU?!".includes(text[0]) &&
    " MADRCU?!".includes(text[1]) &&
    text[2] === " "
  ) {
    text = text.slice(3);
  }
  text = text.trim().replace(/^"+|"+$/g, "");
  const arrow = text.indexOf(" -> ");
  if (arrow >= 0) {
    text = text.slice(arrow + 4).trim();
  }
  return text;
}

function diffScopePaths(changedFiles: string[]): string[] {
  const paths: string[] = [];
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

function matchesPrefix(path: string, prefix: string): boolean {
  const cleaned = prefix.trim().replace(/^\/+|\/+$/g, "");
  if (!cleaned || cleaned === ".") {
    return true;
  }
  return path === cleaned || path.startsWith(`${cleaned}/`);
}

export interface DiffScope {
  files_changed: number;
  insertions: number;
  deletions: number;
  outside_allowed_paths: string[];
}

export function buildDiffScope(
  changedFiles: string[] | null | undefined,
  filesChanged: number | null | undefined,
  diffStat: string,
  allowedPaths: string[] | null | undefined,
): DiffScope {
  const paths = diffScopePaths(changedFiles ?? []);
  const stat = diffStat || "";
  const statFiles = /(\d+)\s+files?\s+changed/.exec(stat);
  const insertions = /(\d+)\s+insertions?\(\+\)/.exec(stat);
  const deletions = /(\d+)\s+deletions?\(-\)/.exec(stat);

  let fileCount = filesChanged;
  if (fileCount === null || fileCount === undefined || fileCount < 0) {
    fileCount = paths.length;
  }
  if (statFiles) {
    fileCount = Math.max(fileCount, Number.parseInt(statFiles[1], 10));
  }

  const outside: string[] = [];
  const prefixes = (allowedPaths ?? []).filter((p) => typeof p === "string" && p.trim());
  if (prefixes.length > 0) {
    for (const path of paths) {
      if (!prefixes.some((prefix) => matchesPrefix(path, prefix))) {
        outside.push(path);
      }
    }
  }

  return {
    files_changed: fileCount,
    insertions: insertions ? Number.parseInt(insertions[1], 10) : 0,
    deletions: deletions ? Number.parseInt(deletions[1], 10) : 0,
    outside_allowed_paths: outside,
  };
}

function diffCheck(diffScope: DiffScope): CheckRow {
  const outside = diffScope.outside_allowed_paths || [];
  const filesChanged = Number(diffScope.files_changed || 0);
  let status: string;
  let detail: string;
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

export interface GateStatusInput {
  status: string | null | undefined;
  checks: CheckRow[];
  diffScope: DiffScope;
  review: Dict | null | undefined;
  loopHealth: string;
  role: string | null | undefined;
  mode: string | null | undefined;
}

export function computeGateStatus(input: GateStatusInput): string {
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

export interface BuildVerificationInput {
  checks: CheckRow[];
  diffScope: DiffScope;
  review: Dict | null | undefined;
  status: string | null | undefined;
  role: string | null | undefined;
  mode: string | null | undefined;
  loopHealth?: string;
}

export function buildVerification(input: BuildVerificationInput): Dict {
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
      mode: input.mode,
    }),
    checks: finalChecks,
    diff_scope: input.diffScope,
    review: reviewInfo,
  };
}

// ---------------------------------------------------------------------------
// Cross-review linkage
// ---------------------------------------------------------------------------

function peerSummary(meta: Dict): string {
  const rawPath = meta.last_msg_path;
  if (typeof rawPath !== "string" || !rawPath) {
    return "";
  }
  return readBounded(rawPath, SUMMARY_SCAN_BYTES).trim();
}

function reviewIsBlocking(summary: string): boolean {
  if (!summary) {
    return false;
  }
  if (NO_BLOCKING_RE.test(summary)) {
    return false;
  }
  return BLOCKING_REVIEW_RE.test(summary);
}

/** Resolve whether a reviewer job in the same batch approved this job. */
export function computeReview(jobMeta: Dict, peers: Dict[] | null | undefined): Dict {
  const jobId = jobMeta.job_id;
  const batchId = jobMeta.batch_id;
  const candidates: Dict[] = [];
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

  const createdAt = (item: Dict): number => {
    const value = Number(item.created_at || 0);
    return Number.isFinite(value) ? value : 0;
  };

  // Python max() keeps the first maximal item; a strict `>` preserves that.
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

  let status: string;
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
      reviewerExecutor && jobMeta.executor && reviewerExecutor !== jobMeta.executor,
    ),
    reviewer_job_id: reviewer.job_id ?? null,
    reviewer_executor: reviewerExecutor ?? null,
    summary: oneLine(summary, 300) || null,
  };
}

// ---------------------------------------------------------------------------
// Loop health and rollups
// ---------------------------------------------------------------------------

export interface LoopHealthOptions {
  status?: string | null;
  timeoutReason?: string | null;
  persisted?: string | null;
}

/** Return `[loop_health, loop_warning_reason]` from telemetry + persisted state. */
export function evaluateLoopHealth(
  telemetry: Dict | null | undefined,
  options: LoopHealthOptions = {},
): [string, string | null] {
  if (options.timeoutReason === "loop_guard" || options.persisted === "tripped") {
    return ["tripped", "循环熔断：达到硬性循环/预算上限"];
  }

  const tele = telemetry || {};
  const normalized = String(options.status ?? "").trim().toLowerCase().replace(/-/g, "_");
  const consecutive = toInt(tele.consecutive_errors);
  const turns = toInt(tele.turns);
  const totalTokens = toInt(tele.total_tokens);

  if (TERMINAL_STATUSES.has(normalized)) {
    if (normalized !== "completed" && consecutive >= WARN_CONSECUTIVE_ERRORS) {
      return ["warning", `连续工具错误 ${consecutive} 次，任务未正常完成`];
    }
    return ["ok", null];
  }

  const reasons: string[] = [];
  if (consecutive >= WARN_CONSECUTIVE_ERRORS) {
    reasons.push(`连续工具错误 ${consecutive} 次，可能在反复试错`);
  }
  if (turns >= WARN_TURNS) {
    reasons.push(`轮次偏多（${turns} 轮）`);
  }
  if (totalTokens >= WARN_TOTAL_TOKENS) {
    reasons.push(`token 消耗偏高（约 ${(totalTokens / 1_000_000).toFixed(1)}M）`);
  }
  if (reasons.length > 0) {
    return ["warning", `${reasons.join("；")}，建议关注或适时干预`];
  }
  return ["ok", null];
}

function telemetryOf(job: Dict): Dict {
  return isDict(job.telemetry) ? job.telemetry : emptyTelemetry();
}

function verificationOf(job: Dict): Dict {
  return isDict(job.verification) ? job.verification : {};
}

function hotspot(jobs: Dict[]): [string | null, string | null] {
  let best: Dict | null = null;
  let bestScore = 0;
  let bestReason: string | null = null;
  for (const job of jobs) {
    const loopHealth = String(job.loop_health ?? "");
    const status = String(job.status ?? "").trim().toLowerCase().replace(/-/g, "_");
    const idleState = String(job.idle_state ?? "");
    const tele = telemetryOf(job);
    const consecutive = toInt(tele.consecutive_errors);
    const totalErrors = toInt(tele.total_errors);
    let reason: string | null = null;
    let score = 0;
    if (loopHealth === "tripped" || job.timeout_reason === "loop_guard") {
      score = 4;
      reason = "loop_guard";
    } else if (loopHealth === "warning") {
      score = 3;
      reason = "loop_warning";
    } else if (idleState === "stalled") {
      score = 3;
      reason = "stalled";
    } else if (idleState === "warn") {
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

/** Aggregate telemetry, loop, and verification gates across jobs. */
export function summarizeHealth(jobs: Dict[]): Dict {
  const totals: Dict = {
    input_tokens: 0,
    cached_input_tokens: 0,
    cache_creation_tokens: 0,
    output_tokens: 0,
    net_new_input_tokens: 0,
    total_tokens: 0,
    total_turns: 0,
    total_errors: 0,
  };
  const costs: number[] = [];
  const counts: Dict = {
    running_jobs: 0,
    completed_jobs: 0,
    failed_jobs: 0,
    warning_jobs: 0,
    loop_tripped_jobs: 0,
    gate_passed_jobs: 0,
    gate_warning_jobs: 0,
    gate_failed_jobs: 0,
    gate_unverified_jobs: 0,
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
    gate_verified_total:
      counts.gate_passed_jobs + counts.gate_warning_jobs + counts.gate_failed_jobs,
    ...totals,
    cache_hit_rate: inputTokens > 0 ? roundHalfEven(totals.cached_input_tokens / inputTokens, 4) : null,
    cost_usd: costs.length > 0 ? roundHalfEven(costs.reduce((sum, value) => sum + value, 0), 6) : null,
    hotspot_job_id: hotspotJobId,
    hotspot_reason: hotspotReason,
  };
}
