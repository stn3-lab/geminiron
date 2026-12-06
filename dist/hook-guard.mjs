#!/usr/bin/env node

// src/hook_guard.ts
import * as fs5 from "node:fs";
import * as os2 from "node:os";
import * as path6 from "node:path";

// src/utils.ts
import * as fs from "node:fs";
import * as path from "node:path";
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
function shlexSplit(input) {
  const tokens = [];
  let token = "";
  let started = false;
  let quote = null;
  const flush = () => {
    if (started) {
      tokens.push(token);
      token = "";
      started = false;
    }
  };
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (quote === "'") {
      if (ch === "'") {
        quote = null;
      } else {
        token += ch;
      }
      continue;
    }
    if (quote === '"') {
      if (ch === '"') {
        quote = null;
      } else if (ch === "\\") {
        const next = input[i + 1];
        if (next === void 0) {
          throw new Error("No escaped character");
        }
        if (next === "\n") {
        } else if (next === '"' || next === "\\" || next === "$" || next === "`") {
          token += next;
        } else {
          token += "\\" + next;
        }
        i += 1;
      } else {
        token += ch;
      }
      continue;
    }
    if (ch === "\\") {
      const next = input[i + 1];
      if (next === void 0) {
        throw new Error("No escaped character");
      }
      if (next !== "\n") {
        token += next;
        started = true;
      }
      i += 1;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      started = true;
      continue;
    }
    if (/\s/.test(ch)) {
      flush();
      continue;
    }
    token += ch;
    started = true;
  }
  if (quote !== null) {
    throw new Error("No closing quotation");
  }
  flush();
  return tokens;
}

// src/conversation_id.ts
var CONVERSATION_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// src/constants.ts
import * as os from "node:os";
import * as path2 from "node:path";
import { fileURLToPath } from "node:url";
var PLUGIN_ROOT = path2.resolve(path2.dirname(fileURLToPath(import.meta.url)), "..");
function canonicalDefaultStateDir() {
  return path2.resolve(os.homedir(), ".gemini", "antigravity", "plugin_data", "geminiron");
}
var DEFAULT_STATE_DIR = canonicalDefaultStateDir();
function conversationBindingPath(stateDir = DEFAULT_STATE_DIR) {
  return path2.join(stateDir, "active_conversation.json");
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
import * as fs2 from "node:fs";
import * as path3 from "node:path";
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
function isDict(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readJsonObject(target) {
  let raw;
  try {
    raw = fs2.readFileSync(target, "utf8");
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
    if (!isDict(parsed)) {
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
      const stat = fs2.statSync(target);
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

// src/brain_state.ts
import * as fs3 from "node:fs";
import * as path4 from "node:path";
var BRAIN_STATE_FILE = "brain_state.json";
var BRAIN_HOOK_FRESH_SEC = 10 * 60;
function isDict2(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function asString(value) {
  return typeof value === "string" ? value.trim() : "";
}
function brainStatePath(stateDir) {
  return path4.join(stateDir, BRAIN_STATE_FILE);
}
function readJsonObject2(target) {
  try {
    const parsed = JSON.parse(fs3.readFileSync(target, "utf8"));
    return isDict2(parsed) ? parsed : {};
  } catch {
    return {};
  }
}
function writeBrainHookState(stateDir, conversationId, status, now) {
  const id = asString(conversationId);
  if (!id) {
    return false;
  }
  const target = brainStatePath(stateDir);
  const updatedAt = typeof now === "number" && Number.isFinite(now) ? now : Date.now() / 1e3;
  try {
    fs3.mkdirSync(path4.dirname(target), { recursive: true });
    const existing = readJsonObject2(target);
    const conversations = isDict2(existing.conversations) ? { ...existing.conversations } : {};
    const record = {
      conversation_id: id,
      status,
      updated_at: updatedAt
    };
    conversations[id] = record;
    const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
    fs3.writeFileSync(
      tmp,
      `${JSON.stringify({ version: 1, ...record, conversations })}
`,
      { mode: 384 }
    );
    fs3.renameSync(tmp, target);
    return true;
  } catch {
    return false;
  }
}
function recordBrainRunning(stateDir, conversationId, now) {
  return writeBrainHookState(stateDir, conversationId, "running", now);
}
function recordBrainIdle(stateDir, conversationId, now) {
  return writeBrainHookState(stateDir, conversationId, "idle", now);
}

// src/panel_session.ts
import * as fs4 from "node:fs";
import * as path5 from "node:path";
var EMPTY_STATE = { latest: null, by_project: {} };
var PANEL_OPEN_INTENT_TTL_SEC = 15;
function panelActiveSessionPath(stateDir) {
  return path5.join(stateDir, "panel_active_session.json");
}
function panelOpenIntentPath(stateDir) {
  return path5.join(stateDir, "panel_open_intent.json");
}
function isDict3(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function normalizeRoot(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed === "__all__") return null;
  return path5.resolve(trimmed).replace(/\\/g, "/").replace(/\/+$/, "");
}
function readEntry(value) {
  if (!isDict3(value)) return null;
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
function readPanelActiveSessions(stateDir) {
  let raw;
  try {
    raw = JSON.parse(fs4.readFileSync(panelActiveSessionPath(stateDir), "utf8"));
  } catch {
    return { ...EMPTY_STATE, by_project: {} };
  }
  if (!isDict3(raw)) return { ...EMPTY_STATE, by_project: {} };
  const latest = readEntry(raw.latest) ?? readEntry(raw);
  const byProject = {};
  if (isDict3(raw.by_project)) {
    for (const [root, value] of Object.entries(raw.by_project)) {
      const entry = readEntry(value);
      const key = normalizeRoot(root);
      if (entry && key) byProject[key] = entry;
    }
  }
  return { latest, by_project: byProject };
}
function recordPanelActiveSession(stateDir, options) {
  const conversationId = (options.conversationId ?? options.conversation_id ?? "").trim();
  if (!conversationId) return null;
  const projectRoot = normalizeRoot(options.projectRoot ?? options.project_root ?? null);
  const entry = {
    conversation_id: conversationId,
    project_root: projectRoot,
    updated_at: typeof options.now === "number" && Number.isFinite(options.now) ? options.now : Math.floor(Date.now() / 1e3),
    source: options.source ?? "hook",
    // Direct callers (hooks that already gated on a real user prompt) default
    // to the eligible cause. Background writers must pass an explicit cause.
    cause: options.cause ?? "user_prompt"
  };
  const current = readPanelActiveSessions(stateDir);
  const next = {
    latest: entry,
    by_project: { ...current.by_project }
  };
  if (projectRoot) next.by_project[projectRoot] = entry;
  const target = panelActiveSessionPath(stateDir);
  try {
    fs4.mkdirSync(path5.dirname(target), { recursive: true });
    const tmp = `${target}.${process.pid}.tmp`;
    fs4.writeFileSync(
      tmp,
      `${JSON.stringify({ version: 1, latest: entry, by_project: next.by_project })}
`,
      { mode: 384 }
    );
    fs4.renameSync(tmp, target);
    return entry;
  } catch {
    return null;
  }
}
var PANEL_OPEN_INTENT_MAX_ENTRIES = 8;
function readOpenIntent(value) {
  if (!isDict3(value)) return null;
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
    raw = JSON.parse(fs4.readFileSync(panelOpenIntentPath(stateDir), "utf8"));
  } catch {
    return [];
  }
  if (Array.isArray(raw)) {
    return raw.map(readOpenIntent).filter((entry) => entry !== null);
  }
  if (isDict3(raw) && Array.isArray(raw.intents)) {
    return raw.intents.map(readOpenIntent).filter((entry) => entry !== null);
  }
  const legacy = readOpenIntent(raw);
  return legacy ? [legacy] : [];
}
function writeOpenIntentEntries(stateDir, entries) {
  const target = panelOpenIntentPath(stateDir);
  fs4.mkdirSync(path5.dirname(target), { recursive: true });
  const tmp = `${target}.${process.pid}.tmp`;
  fs4.writeFileSync(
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
  fs4.renameSync(tmp, target);
}
function pruneOpenIntentEntries(entries, now, ttlSec) {
  const ttl = Math.max(0, ttlSec);
  const fresh = entries.filter(
    (entry) => entry.updated_at > 0 && now - entry.updated_at <= ttl
  );
  fresh.sort((left, right) => right.updated_at - left.updated_at);
  return fresh.slice(0, PANEL_OPEN_INTENT_MAX_ENTRIES);
}
function recordPanelOpenIntent(stateDir, options) {
  const conversationId = (options.conversationId ?? options.conversation_id ?? "").trim();
  if (!conversationId) return null;
  const now = typeof options.now === "number" && Number.isFinite(options.now) ? options.now : Math.floor(Date.now() / 1e3);
  const batchIdRaw = options.batchId ?? options.batch_id ?? null;
  const entry = {
    conversation_id: conversationId,
    project_root: normalizeRoot(options.projectRoot ?? options.project_root ?? null),
    batch_id: typeof batchIdRaw === "string" && batchIdRaw.trim() ? batchIdRaw.trim() : null,
    updated_at: now
  };
  try {
    const target = panelOpenIntentPath(stateDir);
    const write = () => {
      const fresh = pruneOpenIntentEntries(
        readOpenIntentEntries(stateDir),
        now,
        PANEL_OPEN_INTENT_TTL_SEC
      );
      const next = fresh.filter(
        (existing) => existing.conversation_id !== entry.conversation_id
      );
      next.unshift(entry);
      writeOpenIntentEntries(stateDir, next.slice(0, PANEL_OPEN_INTENT_MAX_ENTRIES));
    };
    if (options.lock === false) {
      write();
    } else {
      withFileLock(target, write);
    }
    return entry;
  } catch {
    return null;
  }
}
var WAKE_INFLIGHT_TTL_SEC = 30;
function wakeInflightPath(stateDir) {
  return path5.join(stateDir, "wake_inflight.json");
}
function readWakeInflightEntries(stateDir) {
  let raw;
  try {
    raw = JSON.parse(fs4.readFileSync(wakeInflightPath(stateDir), "utf8"));
  } catch {
    return [];
  }
  if (!isDict3(raw)) return [];
  const list = Array.isArray(raw.entries) ? raw.entries : [];
  const entries = [];
  for (const value of list) {
    if (!isDict3(value)) continue;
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
  fs4.mkdirSync(path5.dirname(target), { recursive: true });
  const tmp = `${target}.${process.pid}.tmp`;
  fs4.writeFileSync(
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
  fs4.renameSync(tmp, target);
}
function pruneWakeInflightEntries(entries, now) {
  return entries.filter(
    (entry) => entry.ts > 0 && entry.expires_at > now
  );
}
function consumeWakeInflight(stateDir, conversationId, nowSec) {
  const id = typeof conversationId === "string" ? conversationId.trim() : "";
  if (!id) return false;
  const now = typeof nowSec === "number" && Number.isFinite(nowSec) && nowSec > 0 ? nowSec : Date.now() / 1e3;
  try {
    let consumed = false;
    withFileLock(wakeInflightPath(stateDir), () => {
      const entries = readWakeInflightEntries(stateDir);
      const fresh = pruneWakeInflightEntries(entries, now);
      const index = fresh.findIndex((entry) => entry.conversation_id === id);
      if (index >= 0) {
        consumed = true;
        fresh.splice(index, 1);
      }
      if (entries.length > 0) writeWakeInflightEntries(stateDir, fresh);
    });
    return consumed;
  } catch {
    return false;
  }
}

// src/hook_guard.ts
var CODE_EXTENSIONS = /* @__PURE__ */ new Set([
  ".py",
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".css",
  ".scss",
  ".html",
  ".vue",
  ".svelte",
  ".go",
  ".rs",
  ".java",
  ".kt",
  ".swift",
  ".c",
  ".cpp",
  ".h",
  ".sh",
  ".sql",
  ".json",
  ".yaml",
  ".yml",
  ".toml"
]);
var READ_TOOLS = /* @__PURE__ */ new Set(["read_file", "view_file", "readfile", "viewfile", "read", "view"]);
var EDIT_TOOLS = /* @__PURE__ */ new Set([
  "edit_file",
  "write_file",
  "write_to_file",
  "editfile",
  "writefile",
  "writetofile",
  "apply_patch",
  "replace_file_content",
  "multi_replace_file_content"
]);
var RUN_TOOLS = /* @__PURE__ */ new Set([
  "run_command",
  "runcommand",
  "run_shell_command",
  "bash",
  "shell",
  "execute_command"
]);
var SCHEDULE_TOOLS = /* @__PURE__ */ new Set(["schedule"]);
var MCP_CALL_TOOLS = /* @__PURE__ */ new Set([
  "call_mcp_tool",
  "callmcptool",
  "call_mcp",
  "mcp_call",
  "mcp_tool_call",
  "usemcptool"
]);
var RUNNING_STATUS_SET = /* @__PURE__ */ new Set(["running", "queued", "pending", "starting", "in_progress"]);
var POLL_PROMPT_RE = /wait_or_poll|wait-or-poll|get_task_details|dashboard_state|app_job_action|\b(?:dsh|claude|codex|gemini|job)-\d{6}-[0-9a-f]{4,}\b|\bpoll(?:ing)?\b|\b(?:check|checking|watch|watch(?:ing)?|monitor|monitoring)\b[^.\n]{0,80}\b(?:job|jobs|batch|batches|worktree|worktrees)\b|\bonce\s+(?:it\s+)?(?:is\s+)?(?:completed|finished|done)\b/i;
var SCHEDULE_PROMPT_KEYS = ["Prompt", "prompt", "Message", "message", "Text", "text"];
var JOB_ID_RE = /\b(?:dsh|claude|codex|gemini|job)-\d{6}-[0-9a-f]{4,}\b/g;
var JOB_ID_EXACT_RE = /^(?:dsh|claude|codex|gemini|job)-\d{6}-[0-9a-f]{4,}$/;
var RUNNING_STATUSES = /* @__PURE__ */ new Set(["running", "queued", "pending", "starting", "in_progress"]);
var POLL_WINDOW_SEC = 900;
var MAX_POLLS_PER_SIGNATURE = 1;
var DETAIL_REPEAT_COOLDOWN_SEC = 180;
var PATH_KEYS = [
  "Path",
  "path",
  "AbsolutePath",
  "absolutePath",
  "absolute_path",
  "file_path",
  "filePath",
  "filepath",
  "target_file",
  "targetFile",
  "target_path",
  "targetPath",
  "file",
  "uri"
];
var COMMAND_KEYS = ["CommandLine", "commandLine", "command_line", "command", "cmd", "script"];
var LOG_PATH_RE = /(?:^|[\s/\\])jobs[/\\][^/\\\s'"`]+[/\\](?:stdout|stderr)\.log(?![A-Za-z0-9_.])/;
var BRAIN_RE = /\/\.gemini\/antigravity[^/]*\/brain\//;
var SHELL_METACHARACTERS = [";", "&&", "||", "|", "`", "$(", "<", ">", "\n", "\r"];
var PYTHON_EXECUTABLES = /* @__PURE__ */ new Set(["python", "python3"]);
var NODE_EXECUTABLES = /* @__PURE__ */ new Set(["node", "agy-node"]);
function isDict4(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function pyTruthy(value) {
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
function firstPyTruthy(...values) {
  for (const value of values) {
    if (pyTruthy(value)) {
      return value;
    }
  }
  return void 0;
}
function expandUserString(value) {
  if (value === "~") {
    return os2.homedir();
  }
  if (value.startsWith("~/")) {
    return path6.join(os2.homedir(), value.slice(2));
  }
  return value;
}
function deny(reason) {
  return { decision: "deny", reason };
}
var CONVERSATION_ID_RE = CONVERSATION_UUID_RE;
var GEMINIRON_TOOL_RE = /^(?:dispatch_task|dispatch_tasks|wait_or_poll|get_task_details|resume_task|merge_worktree|open_dashboard|open_side_panel|manage_job|set_delegation_granularity)$/;
var PANEL_RECORD_TOOL_RE = /^(?:dispatch_task|dispatch_tasks|resume_task|merge_worktree|manage_job|set_delegation_granularity|open_dashboard|open_side_panel)$/;
function panelToolName(tool, args) {
  if (PANEL_RECORD_TOOL_RE.test(tool)) return tool;
  const nested = firstPyTruthy(
    args.ToolName,
    args.toolName,
    args.tool_name,
    args.name
  );
  return typeof nested === "string" ? plainString(nested) : "";
}
var PANEL_OPEN_TOOL_RE = /^(?:open_dashboard|open_side_panel)$/;
function isGeminironMcpCall(tool, args) {
  if (!MCP_CALL_TOOLS.has(tool)) {
    return false;
  }
  const server = firstPyTruthy(args.ServerName, args.serverName, args.server_name, args.server);
  if (typeof server === "string" && /geminiron/i.test(plainString(server))) {
    return true;
  }
  const nested = firstPyTruthy(args.ToolName, args.toolName, args.tool_name, args.name);
  return typeof nested === "string" && GEMINIRON_TOOL_RE.test(plainString(nested));
}
function recordConversation(payload, env, tool, args) {
  if (!isGeminironMcpCall(tool, args)) {
    return;
  }
  if (PANEL_OPEN_TOOL_RE.test(panelToolName(tool, args))) {
    return;
  }
  const raw = firstPyTruthy(payload.conversationId, payload.conversation_id);
  const conversationId = typeof raw === "string" ? raw.trim() : "";
  if (!CONVERSATION_ID_RE.test(conversationId)) {
    return;
  }
  const target = conversationBindingPath(resolveStateDir(env));
  try {
    fs5.mkdirSync(path6.dirname(target), { recursive: true });
    const tmp = `${target}.${process.pid}.tmp`;
    fs5.writeFileSync(
      tmp,
      `${JSON.stringify({ conversation_id: conversationId, at: Math.floor(Date.now() / 1e3) })}
`,
      { mode: 384 }
    );
    fs5.renameSync(tmp, target);
  } catch {
  }
}
function hookConversationId(payload) {
  const raw = firstPyTruthy(
    payload.conversationId,
    payload.conversation_id,
    payload.sessionId,
    payload.session_id,
    payload.cascadeId,
    payload.cascade_id
  );
  return typeof raw === "string" ? raw.trim() : "";
}
function mcpArgumentBody(args) {
  const raw = firstPyTruthy(
    args.Arguments,
    args.arguments,
    args.Params,
    args.params,
    args.Input,
    args.input
  );
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return isDict4(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return isDict4(raw) ? raw : {};
}
function isArtifactDirectoryPath(value) {
  const normalized = value.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
  return /(?:^|\/)\.gemini\/antigravity[^/]*\/brain(?:\/|$)/.test(normalized);
}
function hookProjectRoot(payload) {
  const candidates = [
    payload.projectRoot,
    payload.project_root,
    payload.workspaceRoot,
    payload.workspace_root,
    payload.repositoryRoot,
    payload.repository_root,
    payload.repoRoot,
    payload.repo_root,
    payload.workspacePath,
    payload.workspace_path,
    payload.workingDirectory,
    payload.working_directory,
    payload.projectPath,
    payload.project_path,
    payload.cwd,
    payload.workspace
  ];
  const workspaces = firstPyTruthy(
    payload.workspacePaths,
    payload.workspace_paths,
    payload.workspaces
  );
  if (Array.isArray(workspaces)) candidates.push(...workspaces);
  for (const value of candidates) {
    if (typeof value !== "string") continue;
    const trimmed = value.trim();
    if (!trimmed || isArtifactDirectoryPath(trimmed)) continue;
    return trimmed;
  }
  return null;
}
function recordPanelSession(payload, env, options = {}) {
  const conversationId = typeof options.conversationId === "string" && options.conversationId.trim() ? options.conversationId.trim() : hookConversationId(payload);
  if (!conversationId) return false;
  const entry = recordPanelActiveSession(resolveStateDir(env), {
    conversationId,
    projectRoot: typeof options.projectRoot === "string" && options.projectRoot.trim() && !isArtifactDirectoryPath(options.projectRoot) ? options.projectRoot : hookProjectRoot(payload),
    source: options.source ?? "hook",
    cause: options.cause ?? "user_prompt"
  });
  return entry !== null;
}
var WAKE_HEADER = "[GeminIron]";
var WAKE_FIRST_LINE_RE = /^\[GeminIron\]\s+\S/;
function hookPromptTexts(payload, depth = 0) {
  if (depth > 3) return [];
  const texts = [];
  const keys = [
    "prompt",
    "Prompt",
    "message",
    "Message",
    "text",
    "Text",
    "content",
    "Content",
    "userPrompt",
    "user_prompt",
    "input",
    "Input",
    "invocation",
    "Invocation",
    "args",
    "Args"
  ];
  for (const key of keys) {
    if (!(key in payload)) continue;
    const value = payload[key];
    if (typeof value === "string") {
      if (value.trim()) texts.push(value);
    } else if (isDict4(value)) {
      texts.push(...hookPromptTexts(value, depth + 1));
    }
  }
  return texts;
}
function isWakePromptPayload(payload) {
  for (const text of hookPromptTexts(payload)) {
    const trimmed = text.trimStart();
    if (!trimmed) continue;
    const firstLine = trimmed.split(/\r?\n/, 1)[0]?.trim() ?? "";
    if (WAKE_FIRST_LINE_RE.test(firstLine)) return true;
  }
  return false;
}
function logReason() {
  return "Blocked raw executor log read. Do not read GeminIron jobs/<id>/stdout.log or stderr.log directly in AGY: it floods the context window. Use get_task_details(job_id=..., log_tail_lines=...) for a bounded tail, or run dist/wait-jobs.mjs <job_id> to wait for completion with zero context cost.";
}
function editReason(filePath) {
  return `Blocked direct AGY code edit of ${filePath} because strict delegation is on by default. Dispatch the edit to \`dsh\` (the default executor) via dispatch_task (or resume_task for a follow-up), then review the result. Artifact/scratch writes under ~/.gemini/antigravity/brain/ are always allowed. Explicit opt-out: GEMINIRON_STRICT_DELEGATE=0 (also false/off/no). Emergency bypass: GEMINIRON_DIRECT_EDIT_EMERGENCY=1 (alias AGY_DIRECT_EDIT_EMERGENCY=1).`;
}
function readHookGuardConfig(env = process.env) {
  let stateDir = "";
  let config = {};
  try {
    stateDir = resolveStateDir(env);
    if (normalizeBooleanSetting(env.GEMINIRON_STRICT_DELEGATE) === null || normalizeBooleanSetting(env.GEMINIRON_POLL_GUARD_DISABLE) === null) {
      config = readConfig(stateDir);
    }
  } catch {
    config = {};
  }
  const strictEnv = normalizeBooleanSetting(env.GEMINIRON_STRICT_DELEGATE);
  const strict = strictEnv !== null ? strictEnv : typeof config.strict_delegate === "boolean" ? config.strict_delegate : DEFAULT_UNIFIED_SETTINGS.strict_delegate;
  const disableEnv = normalizeBooleanSetting(env.GEMINIRON_POLL_GUARD_DISABLE);
  const pollGuard = disableEnv !== null ? !disableEnv : typeof config.poll_guard_enabled === "boolean" ? config.poll_guard_enabled : DEFAULT_UNIFIED_SETTINGS.poll_guard_enabled;
  return {
    strict_delegate: strict,
    poll_guard_enabled: pollGuard,
    state_dir: stateDir
  };
}
function strictDelegationEnabled(env) {
  return readHookGuardConfig(env).strict_delegate;
}
function pollGuardEnabled(env) {
  if (env.GEMINIRON_DIRECT_EDIT_EMERGENCY === "1" || env.AGY_DIRECT_EDIT_EMERGENCY === "1") {
    return false;
  }
  return readHookGuardConfig(env).poll_guard_enabled;
}
function normPath(value) {
  const text = expandUserString(String(value)).trim();
  return text.replace(/\\/g, "/");
}
function* stringValues(value) {
  if (typeof value === "string") {
    yield value;
  } else if (isDict4(value)) {
    for (const item of Object.values(value)) {
      yield* stringValues(item);
    }
  } else if (Array.isArray(value)) {
    for (const item of value) {
      yield* stringValues(item);
    }
  }
}
function firstStr(mapping, keys) {
  for (const key of keys) {
    const value = mapping[key];
    if (typeof value === "string" && value.trim()) {
      return value;
    }
  }
  return null;
}
function plainString(value) {
  if (typeof value !== "string") {
    return "";
  }
  let text = value.trim();
  if (text.length >= 2 && text.startsWith('"') && text.endsWith('"')) {
    try {
      const parsed = JSON.parse(text);
      if (typeof parsed === "string") {
        text = parsed.trim();
      }
    } catch {
      text = text.slice(1, -1).trim();
    }
  }
  return text;
}
function collect(args, keys) {
  let out = [];
  for (const key of keys) {
    if (!(key in args)) {
      continue;
    }
    const value = args[key];
    if (typeof value === "string") {
      out.push(value);
    } else if (Array.isArray(value)) {
      for (const item of value) {
        if (["string", "number", "boolean"].includes(typeof item)) {
          out.push(String(item));
        }
      }
    } else if (isDict4(value)) {
      out.push(...stringValues(value));
    }
  }
  if (out.length === 0) {
    out = [...stringValues(args)];
  }
  return out;
}
function normalizeTool(name) {
  if (!name) {
    return "";
  }
  let tool = plainString(String(name)).toLowerCase();
  for (const prefix of ["cortex_step_type_", "cortex_step_"]) {
    if (tool.startsWith(prefix)) {
      tool = tool.slice(prefix.length);
    }
  }
  return tool;
}
function toolParts(payload) {
  const rawCall = firstPyTruthy(payload.toolCall, payload.tool_call, payload.tool, {});
  const call = isDict4(rawCall) ? rawCall : {};
  let name = firstStr(call, ["name", "toolName", "tool_name"]);
  if (name === null) {
    name = firstStr(payload, ["toolName", "tool_name", "name", "tool"]);
  }
  const rawArgs = firstPyTruthy(
    call.args,
    call.arguments,
    call.input,
    call.parameters,
    payload.toolInput,
    payload.tool_input,
    payload.toolArgs,
    payload.args,
    payload.arguments,
    payload.input,
    {}
  );
  const args = isDict4(rawArgs) ? rawArgs : {};
  return [normalizeTool(name), args];
}
function underBrain(normalizedPath, payload) {
  const norm = normPath(normalizedPath).replace(/\/+$/, "");
  if (BRAIN_RE.test(`/${norm.replace(/^\/+/, "")}/`)) {
    return true;
  }
  const artifact = firstPyTruthy(payload.artifactDirectoryPath, payload.artifact_directory_path);
  if (typeof artifact === "string" && artifact.trim()) {
    const art = normPath(artifact).replace(/\/+$/, "");
    if (norm === art || norm.startsWith(`${art}/`)) {
      return true;
    }
  }
  return false;
}
function isSanctionedWaiter(command) {
  if (SHELL_METACHARACTERS.some((marker) => command.includes(marker))) {
    return false;
  }
  let parts;
  try {
    parts = shlexSplit(command);
  } catch {
    return false;
  }
  if (parts.length < 2) {
    return false;
  }
  const executable = path6.basename(parts[0]).toLowerCase();
  const script = parts[1].replace(/\\/g, "/");
  if (NODE_EXECUTABLES.has(executable)) {
    return script.endsWith("dist/wait-jobs.mjs") || script.endsWith("wait-jobs.mjs");
  }
  if (PYTHON_EXECUTABLES.has(executable)) {
    return script.endsWith("wait_jobs.py");
  }
  return false;
}
function checkCommand(args, env) {
  if (!pollGuardEnabled(env)) {
    return null;
  }
  const command = collect(args, COMMAND_KEYS).join(" ").replace(/\\/g, "/");
  if (!command.trim()) {
    return null;
  }
  if (isSanctionedWaiter(command)) {
    return null;
  }
  if (LOG_PATH_RE.test(command)) {
    return deny(logReason());
  }
  return null;
}
function checkLogRead(args, env) {
  if (!pollGuardEnabled(env)) {
    return null;
  }
  for (const filePath of collect(args, PATH_KEYS)) {
    if (LOG_PATH_RE.test(normPath(filePath))) {
      return deny(logReason());
    }
  }
  return null;
}
function checkEdit(args, payload, env) {
  if (!strictDelegationEnabled(env)) {
    return null;
  }
  if (env.GEMINIRON_DIRECT_EDIT_EMERGENCY === "1" || env.AGY_DIRECT_EDIT_EMERGENCY === "1") {
    return null;
  }
  for (const rawPath of collect(args, PATH_KEYS)) {
    const norm = normPath(rawPath);
    if (!norm) {
      continue;
    }
    if (underBrain(norm, payload)) {
      continue;
    }
    const suffix = path6.extname(norm).toLowerCase();
    if (CODE_EXTENSIONS.has(suffix)) {
      return deny(editReason(norm));
    }
  }
  return null;
}
function scheduleReason(sample) {
  const snippet = sample.replace(/\s+/g, " ").trim().slice(0, 120);
  return "Blocked polling via the built-in `schedule` tool" + (snippet ? ` (prompt: "${snippet}")` : "") + ". A schedule wake-up replays the whole conversation, so a 90-180s timer loop costs far more tokens than the work it watches. Jobs you dispatch through GeminIron now wake this conversation by themselves when they reach a terminal state. End the turn now; do not schedule, poll, or wait for progress. For a live view use `open_side_panel` (the Agent Flow canvas refreshes itself and costs no model tokens).";
}
function checkSchedule(args, stateDir) {
  const prompts = collect(args, SCHEDULE_PROMPT_KEYS);
  if (prompts.length === 0 || !hasRunningJobs(stateDir)) {
    return null;
  }
  for (const prompt of prompts) {
    if (POLL_PROMPT_RE.test(prompt)) {
      return deny(scheduleReason(prompt));
    }
  }
  return null;
}
function hasRunningJobs(stateDir) {
  const jobsDir = path6.join(stateDir, "jobs");
  let entries;
  try {
    entries = fs5.readdirSync(jobsDir, { withFileTypes: true });
  } catch {
    return false;
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue;
    }
    try {
      const meta = JSON.parse(fs5.readFileSync(path6.join(jobsDir, entry.name, "meta.json"), "utf8"));
      if (isDict4(meta) && RUNNING_STATUSES.has(String(meta.status || "").toLowerCase())) {
        return true;
      }
    } catch {
    }
  }
  return false;
}
function isWaitOrPoll(args) {
  const nested = firstPyTruthy(args.ToolName, args.toolName, args.tool_name, args.name);
  const candidates = [nested, args.Tool, args.tool].filter(
    (value) => typeof value === "string"
  );
  return candidates.some((value) => /(^|[^a-z0-9])wait_or_poll$/i.test(plainString(value)));
}
function isGetTaskDetails(args) {
  const nested = firstPyTruthy(args.ToolName, args.toolName, args.tool_name, args.name);
  const candidates = [nested, args.Tool, args.tool].filter(
    (value) => typeof value === "string"
  );
  return candidates.some((value) => /(^|[^a-z0-9])get_task_details$/i.test(plainString(value)));
}
function pollSignature(args) {
  const raw = firstPyTruthy(
    args.Arguments,
    args.arguments,
    args.Params,
    args.params,
    args.Input,
    args.input
  );
  let body = {};
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      body = isDict4(parsed) ? parsed : {};
    } catch {
      body = {};
    }
  } else if (isDict4(raw)) {
    body = raw;
  }
  const ids = firstPyTruthy(body.job_ids, body.jobIds, args.job_ids, args.jobIds);
  const list = Array.isArray(ids) ? ids.map((value) => String(value).trim().toLowerCase()).filter(Boolean) : [];
  list.sort();
  if (list.length > 0) {
    return `jobs:${list.join(",")}`;
  }
  const text = `${JSON.stringify(args)}`.toLowerCase();
  const found = text.match(JOB_ID_RE);
  return found && found.length > 0 ? `jobs:${[...new Set(found)].sort().join(",")}` : "";
}
function pollStatePath(env) {
  const override = env.GEMINIRON_POLL_GUARD_STATE;
  if (override && override.trim()) {
    return override;
  }
  return path6.join(os2.tmpdir(), "geminiron-agy-guard", "polls.json");
}
function loadPollLog(target, nowSec) {
  try {
    const raw = JSON.parse(fs5.readFileSync(target, "utf8"));
    if (isDict4(raw)) {
      const pruned = {};
      for (const [key, value] of Object.entries(raw)) {
        if (isDict4(value) && typeof value.at === "number" && nowSec - value.at < POLL_WINDOW_SEC) {
          pruned[key] = value;
        }
      }
      return pruned;
    }
  } catch {
  }
  return {};
}
function checkWaitOrPoll(args, env) {
  if (!pollGuardEnabled(env)) {
    return null;
  }
  const signature = pollSignature(args);
  const nowSec = Math.floor(Date.now() / 1e3);
  const target = pollStatePath(env);
  const seen = loadPollLog(target, nowSec);
  const key = signature || `jobs:*:${nowSec}`;
  const record = isDict4(seen[key]) ? seen[key] : {};
  const count = typeof record.count === "number" ? Number(record.count) : 0;
  if (count >= MAX_POLLS_PER_SIGNATURE) {
    return deny(
      "Blocked repeated `wait_or_poll` for the same job set. `wait_or_poll` only blocks 15-30 seconds, so polling it in a loop repeats the whole conversation and burns quota without making progress. Replace it with a single `node <plugin>/dist/wait-jobs.mjs <job_id ...>` background call, end the turn, and let the zero-token waiter wake you once when the jobs finish. Use `open_side_panel` to watch live progress without model calls."
    );
  }
  seen[key] = { count: count + 1, at: nowSec };
  try {
    fs5.mkdirSync(path6.dirname(target), { recursive: true });
    const tmp = `${target}.${process.pid}.tmp`;
    fs5.writeFileSync(tmp, `${JSON.stringify(seen)}
`, { mode: 384 });
    fs5.renameSync(tmp, target);
  } catch {
  }
  return null;
}
function detailJobId(args) {
  const raw = firstPyTruthy(
    args.Arguments,
    args.arguments,
    args.Params,
    args.params,
    args.Input,
    args.input
  );
  let body = args;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      body = isDict4(parsed) ? parsed : {};
    } catch {
      body = {};
    }
  } else if (isDict4(raw)) {
    body = raw;
  }
  for (const candidate of [body.job_id, body.jobId, args.job_id, args.jobId]) {
    if (typeof candidate === "string" && JOB_ID_EXACT_RE.test(candidate.trim().toLowerCase())) {
      return candidate.trim().toLowerCase();
    }
  }
  return null;
}
function jobStatus(stateDir, jobId) {
  try {
    const meta = JSON.parse(fs5.readFileSync(path6.join(stateDir, "jobs", jobId, "meta.json"), "utf8"));
    return isDict4(meta) && typeof meta.status === "string" ? meta.status.toLowerCase() : null;
  } catch {
    return null;
  }
}
function checkGetTaskDetails(args, env) {
  if (!pollGuardEnabled(env)) {
    return null;
  }
  const jobId = detailJobId(args);
  if (!jobId) {
    return null;
  }
  const stateDir = resolveStateDir(env);
  const status = jobStatus(stateDir, jobId);
  if (status !== null && !RUNNING_STATUS_SET.has(status)) {
    return null;
  }
  const nowSec = Math.floor(Date.now() / 1e3);
  const target = pollStatePath(env);
  const seen = loadPollLog(target, nowSec);
  const key = `details:${jobId}`;
  const record = isDict4(seen[key]) ? seen[key] : {};
  const lastAt = typeof record.at === "number" ? Number(record.at) : 0;
  if (lastAt > 0 && nowSec - lastAt < DETAIL_REPEAT_COOLDOWN_SEC) {
    return deny(
      `Blocked a repeated \`get_task_details\` for ${jobId} while it is still running. Its status and tail do not change between model turns, and each call replays the whole conversation. End this turn and let the completion notifier wake you; use \`open_side_panel\` if you want live progress without spending tokens.`
    );
  }
  seen[key] = { count: (typeof record.count === "number" ? Number(record.count) : 0) + 1, at: nowSec };
  try {
    fs5.mkdirSync(path6.dirname(target), { recursive: true });
    const tmp = `${target}.${process.pid}.tmp`;
    fs5.writeFileSync(tmp, `${JSON.stringify(seen)}
`, { mode: 384 });
    fs5.renameSync(tmp, target);
  } catch {
  }
  return null;
}
function isWakeInvocation(payload, env = process.env) {
  const conversationId = hookConversationId(payload);
  const consumed = consumeWakeInflight(resolveStateDir(env), conversationId);
  return consumed || isWakePromptPayload(payload);
}
function decide(payload, env = process.env) {
  if (isStopHook(payload)) {
    recordStopState(payload, env);
    recordBrainLifecycle(payload, "idle", env);
    return null;
  }
  if (isPreInvocationHook(payload)) {
    recordBrainLifecycle(payload, "running", env);
    if (!isWakeInvocation(payload, env)) {
      recordPanelSession(payload, env, { source: "hook", cause: "user_prompt" });
    }
    return null;
  }
  const [tool, args] = toolParts(payload);
  if (!tool) {
    return null;
  }
  recordConversation(payload, env, tool, args);
  const explicitArgs = mcpArgumentBody(args);
  const explicitConversation = firstPyTruthy(
    explicitArgs.conversation_id,
    explicitArgs.conversationId,
    explicitArgs.cascade_id,
    explicitArgs.cascadeId,
    explicitArgs.session_id,
    explicitArgs.sessionId
  );
  if (PANEL_OPEN_TOOL_RE.test(panelToolName(tool, args))) {
    const hookConversation = hookConversationId(payload);
    const intentConversation = typeof explicitConversation === "string" && explicitConversation.trim() || hookConversation;
    if (intentConversation) {
      recordPanelOpenIntent(resolveStateDir(env), {
        conversationId: intentConversation,
        projectRoot: typeof explicitArgs.project_root === "string" && explicitArgs.project_root || typeof explicitArgs.projectRoot === "string" && explicitArgs.projectRoot || typeof explicitArgs.cwd === "string" && explicitArgs.cwd || hookProjectRoot(payload),
        batchId: typeof explicitArgs.batch_id === "string" && explicitArgs.batch_id || typeof explicitArgs.batchId === "string" && explicitArgs.batchId || null
      });
    }
  }
  if (SCHEDULE_TOOLS.has(tool)) {
    if (!pollGuardEnabled(env)) {
      return null;
    }
    return checkSchedule(args, resolveStateDir(env));
  }
  if (MCP_CALL_TOOLS.has(tool) && isWaitOrPoll(args)) {
    return checkWaitOrPoll(args, env);
  }
  if (MCP_CALL_TOOLS.has(tool) && isGetTaskDetails(args)) {
    return checkGetTaskDetails(args, env);
  }
  if (RUN_TOOLS.has(tool)) {
    return checkCommand(args, env);
  }
  if (READ_TOOLS.has(tool)) {
    return checkLogRead(args, env);
  }
  if (EDIT_TOOLS.has(tool)) {
    return checkEdit(args, payload, env);
  }
  return null;
}
function isPreInvocationHook(payload) {
  const name = firstPyTruthy(payload.hookEventName, payload.hook_event_name, payload.hookEvent);
  if (typeof name === "string" && /^pre[_-]?invocation$/i.test(name.trim())) {
    return true;
  }
  return false;
}
function recordBrainLifecycle(payload, status, env = process.env) {
  const raw = firstPyTruthy(
    payload.conversationId,
    payload.conversation_id,
    payload.session_id
  );
  const conversationId = typeof raw === "string" ? raw.trim() : "";
  if (!CONVERSATION_ID_RE.test(conversationId)) {
    return false;
  }
  const stateDir = resolveStateDir(env);
  return status === "running" ? recordBrainRunning(stateDir, conversationId) : recordBrainIdle(stateDir, conversationId);
}
function isStopHook(payload) {
  const name = firstPyTruthy(payload.hookEventName, payload.hook_event_name, payload.hookEvent);
  if (typeof name === "string" && /^stop$/i.test(name.trim())) {
    return true;
  }
  return typeof payload.fullyIdle === "boolean" || typeof payload.fully_idle === "boolean";
}
function recordStopState(payload, env = process.env) {
  const raw = firstPyTruthy(payload.conversationId, payload.conversation_id, payload.session_id);
  const conversationId = typeof raw === "string" ? raw.trim() : "";
  if (!CONVERSATION_ID_RE.test(conversationId)) {
    return false;
  }
  const fullyIdle = payload.fullyIdle === true || payload.fully_idle === true;
  const target = conversationIdlePath(conversationId, resolveStateDir(env));
  try {
    fs5.mkdirSync(path6.dirname(target), { recursive: true });
    const tmp = `${target}.${process.pid}.tmp`;
    fs5.writeFileSync(
      tmp,
      `${JSON.stringify({
        conversation_id: conversationId,
        fully_idle: fullyIdle,
        term: firstPyTruthy(payload.terminationReason, payload.termination_reason) ?? null,
        execution_num: payload.executionNum ?? payload.execution_num ?? null,
        at: Date.now() / 1e3
      })}
`,
      { mode: 384 }
    );
    fs5.renameSync(tmp, target);
    return true;
  } catch {
    return false;
  }
}
function evaluateHook(payload, env = process.env) {
  try {
    const safePayload = isDict4(payload) ? payload : {};
    if (isStopHook(safePayload) || isPreInvocationHook(safePayload)) {
      decide(safePayload, env);
      return {};
    }
    const result = decide(safePayload, env);
    return result ?? { decision: "allow" };
  } catch {
    return { decision: "allow" };
  }
}
function main() {
  let output;
  try {
    const raw = fs5.readFileSync(0, "utf8");
    let payload;
    try {
      payload = raw.trim() ? JSON.parse(raw) : {};
    } catch {
      payload = {};
    }
    if (isDict4(payload) && isStopHook(payload)) {
      recordStopState(payload);
      recordBrainLifecycle(payload, "idle");
      output = {};
    } else if (isDict4(payload) && isPreInvocationHook(payload)) {
      recordBrainLifecycle(payload, "running");
      if (!isWakeInvocation(payload)) {
        recordPanelSession(payload, process.env, {
          source: "hook",
          cause: "user_prompt"
        });
      }
      output = {};
    } else {
      output = evaluateHook(payload);
    }
  } catch {
    output = { decision: "allow" };
  }
  process.stdout.write(`${JSON.stringify(output)}
`);
  return 0;
}
function isEntrypoint(expectedName) {
  const argv1 = process.argv[1];
  if (!argv1) {
    return false;
  }
  return path6.basename(argv1) === expectedName;
}
if (isEntrypoint("hook-guard.mjs") || isEntrypoint("hook_guard.mjs")) {
  process.exitCode = main();
}
export {
  CODE_EXTENSIONS,
  EDIT_TOOLS,
  MCP_CALL_TOOLS,
  READ_TOOLS,
  RUN_TOOLS,
  SCHEDULE_TOOLS,
  WAKE_FIRST_LINE_RE,
  WAKE_HEADER,
  decide,
  evaluateHook,
  isPreInvocationHook,
  isSanctionedWaiter,
  isStopHook,
  isWakeInvocation,
  isWakePromptPayload,
  main,
  normalizeTool,
  plainString,
  readHookGuardConfig,
  recordBrainLifecycle,
  recordStopState,
  toolParts
};
