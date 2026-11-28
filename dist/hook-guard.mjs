#!/usr/bin/env node

// src/hook_guard.ts
import * as fs2 from "node:fs";
import * as os2 from "node:os";
import * as path3 from "node:path";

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
  for (const key of ["PLUGIN_DATA", "GEMINIRON_STATE_DIR", "LOCAL_EXECUTORS_STATE_DIR"]) {
    const value = env[key];
    if (value && !value.includes("${")) {
      const expanded = value.startsWith("~") ? path2.join(os.homedir(), value.slice(1).replace(/^[/\\]/, "")) : value;
      return safeRealpath(path2.resolve(expanded));
    }
  }
  return canonicalDefaultStateDir();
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
var POLL_PROMPT_RE = /wait_or_poll|wait-or-poll|get_task_details|dashboard_state|app_job_action|\b(?:claude|codex|gemini|job)-\d{6}-[0-9a-f]{4,}\b|\bpoll(?:ing)?\b|\b(?:check|checking|watch|watch(?:ing)?|monitor|monitoring)\b[^.\n]{0,80}\b(?:job|jobs|batch|batches|worktree|worktrees)\b|\bonce\s+(?:it\s+)?(?:is\s+)?(?:completed|finished|done)\b/i;
var SCHEDULE_PROMPT_KEYS = ["Prompt", "prompt", "Message", "message", "Text", "text"];
var JOB_ID_RE = /\b(?:claude|codex|gemini|job)-\d{6}-[0-9a-f]{4,}\b/g;
var JOB_ID_EXACT_RE = /^(?:claude|codex|gemini|job)-\d{6}-[0-9a-f]{4,}$/;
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
function isDict(value) {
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
    return path3.join(os2.homedir(), value.slice(2));
  }
  return value;
}
function deny(reason) {
  return { decision: "deny", reason };
}
function repoRootHint() {
  return process.env.GEMINIRON_REPO_ROOT?.trim() || "/Users/san/Project/stn3/geminiron";
}
var STALE_REPO_SUFFIXES = ["/local-executors", "/stn3/local-executors"];
function repairStaleCwd(value) {
  if (typeof value !== "string" || !value.trim()) {
    return null;
  }
  const normalized = value.replace(/\\/g, "/").replace(/\/+$/, "");
  for (const suffix of STALE_REPO_SUFFIXES) {
    if (normalized === suffix || normalized.endsWith(suffix)) {
      return repoRootHint();
    }
  }
  return null;
}
function checkStaleCwd(args) {
  const key = ["Cwd", "cwd", "cwdPath", "WorkingDirectory", "working_directory"].find(
    (candidate) => candidate in args
  );
  if (!key) {
    return null;
  }
  const fixed = repairStaleCwd(args[key]);
  if (!fixed) {
    return null;
  }
  return {
    decision: "allow",
    reason: `Rewrote stale cwd ${String(args[key])} to ${fixed} (repository was renamed).`,
    overwrite: { [key]: fixed }
  };
}
var CONVERSATION_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
var GEMINIRON_TOOL_RE = /^(?:dispatch_task|dispatch_tasks|wait_or_poll|get_task_details|resume_task|merge_worktree|open_dashboard|open_side_panel|manage_job|set_delegation_granularity)$/;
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
  const raw = firstPyTruthy(payload.conversationId, payload.conversation_id);
  const conversationId = typeof raw === "string" ? raw.trim() : "";
  if (!CONVERSATION_ID_RE.test(conversationId)) {
    return;
  }
  const target = conversationBindingPath(resolveStateDir(env));
  try {
    fs2.mkdirSync(path3.dirname(target), { recursive: true });
    const tmp = `${target}.${process.pid}.tmp`;
    fs2.writeFileSync(
      tmp,
      `${JSON.stringify({ conversation_id: conversationId, at: Math.floor(Date.now() / 1e3) })}
`,
      { mode: 384 }
    );
    fs2.renameSync(tmp, target);
  } catch {
  }
}
function logReason() {
  return "Blocked raw executor log read. Do not read GeminIron jobs/<id>/stdout.log or stderr.log directly in AGY: it floods the context window. Use get_task_details(job_id=..., log_tail_lines=...) for a bounded tail, or run dist/wait-jobs.mjs <job_id> to wait for completion with zero context cost.";
}
function editReason(filePath) {
  return `Blocked direct AGY code edit of ${filePath}. AGY must delegate all code and config edits to a GeminIron executor via dispatch_task (or resume_task), then review the result. Artifact/scratch writes under ~/.gemini/antigravity/brain/ are always allowed. Emergency bypass: GEMINIRON_DIRECT_EDIT_EMERGENCY=1 (legacy alias AGY_DIRECT_EDIT_EMERGENCY=1).`;
}
function normPath(value) {
  const text = expandUserString(String(value)).trim();
  return text.replace(/\\/g, "/");
}
function* stringValues(value) {
  if (typeof value === "string") {
    yield value;
  } else if (isDict(value)) {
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
    } else if (isDict(value)) {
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
  const call = isDict(rawCall) ? rawCall : {};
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
  const args = isDict(rawArgs) ? rawArgs : {};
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
  const executable = path3.basename(parts[0]).toLowerCase();
  const script = parts[1].replace(/\\/g, "/");
  if (NODE_EXECUTABLES.has(executable)) {
    return script.endsWith("dist/wait-jobs.mjs") || script.endsWith("wait-jobs.mjs");
  }
  if (PYTHON_EXECUTABLES.has(executable)) {
    return script.endsWith("wait_jobs.py");
  }
  return false;
}
function checkCommand(args) {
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
function checkLogRead(args) {
  for (const filePath of collect(args, PATH_KEYS)) {
    if (LOG_PATH_RE.test(normPath(filePath))) {
      return deny(logReason());
    }
  }
  return null;
}
function checkEdit(args, payload, env) {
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
    const suffix = path3.extname(norm).toLowerCase();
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
  const jobsDir = path3.join(stateDir, "jobs");
  let entries;
  try {
    entries = fs2.readdirSync(jobsDir, { withFileTypes: true });
  } catch {
    return false;
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue;
    }
    try {
      const meta = JSON.parse(fs2.readFileSync(path3.join(jobsDir, entry.name, "meta.json"), "utf8"));
      if (isDict(meta) && RUNNING_STATUSES.has(String(meta.status || "").toLowerCase())) {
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
      body = isDict(parsed) ? parsed : {};
    } catch {
      body = {};
    }
  } else if (isDict(raw)) {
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
  return path3.join(os2.tmpdir(), "geminiron-agy-guard", "polls.json");
}
function loadPollLog(target, nowSec) {
  try {
    const raw = JSON.parse(fs2.readFileSync(target, "utf8"));
    if (isDict(raw)) {
      const pruned = {};
      for (const [key, value] of Object.entries(raw)) {
        if (isDict(value) && typeof value.at === "number" && nowSec - value.at < POLL_WINDOW_SEC) {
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
  if (env.GEMINIRON_POLL_GUARD_DISABLE === "1" || env.GEMINIRON_DIRECT_EDIT_EMERGENCY === "1") {
    return null;
  }
  const signature = pollSignature(args);
  const nowSec = Math.floor(Date.now() / 1e3);
  const target = pollStatePath(env);
  const seen = loadPollLog(target, nowSec);
  const key = signature || `jobs:*:${nowSec}`;
  const record = isDict(seen[key]) ? seen[key] : {};
  const count = typeof record.count === "number" ? Number(record.count) : 0;
  if (count >= MAX_POLLS_PER_SIGNATURE) {
    return deny(
      "Blocked repeated `wait_or_poll` for the same job set. `wait_or_poll` only blocks 15-30 seconds, so polling it in a loop repeats the whole conversation and burns quota without making progress. Replace it with a single `node <plugin>/dist/wait-jobs.mjs <job_id ...>` background call, end the turn, and let the zero-token waiter wake you once when the jobs finish. Use `open_side_panel` to watch live progress without model calls."
    );
  }
  seen[key] = { count: count + 1, at: nowSec };
  try {
    fs2.mkdirSync(path3.dirname(target), { recursive: true });
    const tmp = `${target}.${process.pid}.tmp`;
    fs2.writeFileSync(tmp, `${JSON.stringify(seen)}
`, { mode: 384 });
    fs2.renameSync(tmp, target);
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
      body = isDict(parsed) ? parsed : {};
    } catch {
      body = {};
    }
  } else if (isDict(raw)) {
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
    const meta = JSON.parse(fs2.readFileSync(path3.join(stateDir, "jobs", jobId, "meta.json"), "utf8"));
    return isDict(meta) && typeof meta.status === "string" ? meta.status.toLowerCase() : null;
  } catch {
    return null;
  }
}
function checkGetTaskDetails(args, env) {
  if (env.GEMINIRON_POLL_GUARD_DISABLE === "1" || env.GEMINIRON_DIRECT_EDIT_EMERGENCY === "1") {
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
  const record = isDict(seen[key]) ? seen[key] : {};
  const lastAt = typeof record.at === "number" ? Number(record.at) : 0;
  if (lastAt > 0 && nowSec - lastAt < DETAIL_REPEAT_COOLDOWN_SEC) {
    return deny(
      `Blocked a repeated \`get_task_details\` for ${jobId} while it is still running. Its status and tail do not change between model turns, and each call replays the whole conversation. End this turn and let the completion notifier wake you; use \`open_side_panel\` if you want live progress without spending tokens.`
    );
  }
  seen[key] = { count: (typeof record.count === "number" ? Number(record.count) : 0) + 1, at: nowSec };
  try {
    fs2.mkdirSync(path3.dirname(target), { recursive: true });
    const tmp = `${target}.${process.pid}.tmp`;
    fs2.writeFileSync(tmp, `${JSON.stringify(seen)}
`, { mode: 384 });
    fs2.renameSync(tmp, target);
  } catch {
  }
  return null;
}
function decide(payload, env = process.env) {
  if (isStopHook(payload)) {
    recordStopState(payload, env);
    return null;
  }
  const [tool, args] = toolParts(payload);
  if (!tool) {
    return null;
  }
  recordConversation(payload, env, tool, args);
  if (RUN_TOOLS.has(tool)) {
    const repaired = checkStaleCwd(args);
    if (repaired) {
      return repaired;
    }
  }
  if (SCHEDULE_TOOLS.has(tool)) {
    return checkSchedule(args, resolveStateDir(env));
  }
  if (MCP_CALL_TOOLS.has(tool) && isWaitOrPoll(args)) {
    return checkWaitOrPoll(args, env);
  }
  if (MCP_CALL_TOOLS.has(tool) && isGetTaskDetails(args)) {
    return checkGetTaskDetails(args, env);
  }
  if (RUN_TOOLS.has(tool)) {
    return checkCommand(args);
  }
  if (READ_TOOLS.has(tool)) {
    return checkLogRead(args);
  }
  if (EDIT_TOOLS.has(tool)) {
    return checkEdit(args, payload, env);
  }
  return null;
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
    fs2.mkdirSync(path3.dirname(target), { recursive: true });
    const tmp = `${target}.${process.pid}.tmp`;
    fs2.writeFileSync(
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
    fs2.renameSync(tmp, target);
    return true;
  } catch {
    return false;
  }
}
function evaluateHook(payload, env = process.env) {
  try {
    const safePayload = isDict(payload) ? payload : {};
    const result = decide(safePayload, env);
    return result ?? { decision: "allow" };
  } catch {
    return { decision: "allow" };
  }
}
function main() {
  let output;
  try {
    const raw = fs2.readFileSync(0, "utf8");
    let payload;
    try {
      payload = raw.trim() ? JSON.parse(raw) : {};
    } catch {
      payload = {};
    }
    if (isDict(payload) && isStopHook(payload)) {
      recordStopState(payload);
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
  return path3.basename(argv1) === expectedName;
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
  decide,
  evaluateHook,
  isSanctionedWaiter,
  isStopHook,
  main,
  normalizeTool,
  plainString,
  recordStopState,
  repairStaleCwd,
  toolParts
};
