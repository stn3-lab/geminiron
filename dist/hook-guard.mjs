#!/usr/bin/env node

// src/hook_guard.ts
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

// src/utils.ts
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
    return os.homedir();
  }
  if (value.startsWith("~/")) {
    return path.join(os.homedir(), value.slice(2));
  }
  return value;
}
function deny(reason) {
  return { decision: "deny", reason };
}
function logReason() {
  return "Blocked raw executor log read. Do not read GeminIron jobs/<id>/stdout.log or stderr.log directly in AGY: it floods the context window. Use get_task_details(job_id=..., log_tail_lines=...) for a bounded tail, or run server/wait_jobs.py <job_id> to wait for completion with zero context cost.";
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
  let tool = String(name).trim().toLowerCase();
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
  const executable = path.basename(parts[0]).toLowerCase();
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
    const suffix = path.extname(norm).toLowerCase();
    if (CODE_EXTENSIONS.has(suffix)) {
      return deny(editReason(norm));
    }
  }
  return null;
}
function decide(payload, env = process.env) {
  const [tool, args] = toolParts(payload);
  if (!tool) {
    return null;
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
    const raw = fs.readFileSync(0, "utf8");
    let payload;
    try {
      payload = raw.trim() ? JSON.parse(raw) : {};
    } catch {
      payload = {};
    }
    output = evaluateHook(payload);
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
  return path.basename(argv1) === expectedName;
}
if (isEntrypoint("hook-guard.mjs") || isEntrypoint("hook_guard.mjs")) {
  process.exitCode = main();
}
export {
  CODE_EXTENSIONS,
  EDIT_TOOLS,
  READ_TOOLS,
  RUN_TOOLS,
  decide,
  evaluateHook,
  isSanctionedWaiter,
  main,
  normalizeTool,
  toolParts
};
