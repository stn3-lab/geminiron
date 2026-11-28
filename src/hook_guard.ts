// PreToolUse hard guard for the GeminIron anti-context-bloat policy.
//
// 1:1 port of `scripts/hook-guard.py`. Reads an Antigravity hook payload from
// stdin and emits one JSON decision on stdout, always exiting 0. The guard fails
// open so a malformed payload never bricks the agent.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { shlexSplit } from "./utils";

type Dict = Record<string, any>;

export const CODE_EXTENSIONS = new Set([
  ".py", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".css", ".scss",
  ".html", ".vue", ".svelte", ".go", ".rs", ".java", ".kt", ".swift",
  ".c", ".cpp", ".h", ".sh", ".sql", ".json", ".yaml", ".yml", ".toml",
]);

export const READ_TOOLS = new Set(["read_file", "view_file", "readfile", "viewfile", "read", "view"]);
export const EDIT_TOOLS = new Set([
  "edit_file", "write_file", "write_to_file", "editfile", "writefile",
  "writetofile",
  "apply_patch", "replace_file_content", "multi_replace_file_content",
]);
export const RUN_TOOLS = new Set([
  "run_command", "runcommand", "run_shell_command", "bash", "shell",
  "execute_command",
]);

const PATH_KEYS = [
  "Path", "path", "AbsolutePath", "absolutePath", "absolute_path",
  "file_path", "filePath", "filepath", "target_file", "targetFile",
  "target_path", "targetPath", "file", "uri",
];
const COMMAND_KEYS = ["CommandLine", "commandLine", "command_line", "command", "cmd", "script"];

// .../jobs/<job_id>/stdout.log or stderr.log
const LOG_PATH_RE =
  /(?:^|[\s/\\])jobs[/\\][^/\\\s'"`]+[/\\](?:stdout|stderr)\.log(?![A-Za-z0-9_.])/;
const BRAIN_RE = /\/\.gemini\/antigravity[^/]*\/brain\//;
const SHELL_METACHARACTERS = [";", "&&", "||", "|", "`", "$(", "<", ">", "\n", "\r"];
const PYTHON_EXECUTABLES = new Set(["python", "python3"]);
const NODE_EXECUTABLES = new Set(["node", "agy-node"]);

function isDict(value: unknown): value is Dict {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Python truthiness (empty dict/list/str/0 are falsy). */
function pyTruthy(value: unknown): boolean {
  if (value === null || value === undefined || value === false) {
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
    return Object.keys(value as Record<string, unknown>).length > 0;
  }
  return true;
}

function firstPyTruthy(...values: unknown[]): unknown {
  for (const value of values) {
    if (pyTruthy(value)) {
      return value;
    }
  }
  return undefined;
}

function expandUserString(value: string): string {
  if (value === "~") {
    return os.homedir();
  }
  if (value.startsWith("~/")) {
    return path.join(os.homedir(), value.slice(2));
  }
  return value;
}

function deny(reason: string): Dict {
  return { decision: "deny", reason };
}

function logReason(): string {
  return (
    "Blocked raw executor log read. Do not read GeminIron " +
    "jobs/<id>/stdout.log or stderr.log directly in AGY: it floods the " +
    "context window. Use get_task_details(job_id=..., log_tail_lines=...) " +
    "for a bounded tail, or run server/wait_jobs.py <job_id> to wait for " +
    "completion with zero context cost."
  );
}

function editReason(filePath: string): string {
  return (
    `Blocked direct AGY code edit of ${filePath}. AGY must delegate all code ` +
    "and config edits to a GeminIron executor via dispatch_task (or " +
    "resume_task), then review the result. Artifact/scratch writes under " +
    "~/.gemini/antigravity/brain/ are always allowed. Emergency bypass: " +
    "GEMINIRON_DIRECT_EDIT_EMERGENCY=1 (legacy alias " +
    "AGY_DIRECT_EDIT_EMERGENCY=1)."
  );
}

function normPath(value: unknown): string {
  const text = expandUserString(String(value)).trim();
  return text.replace(/\\/g, "/");
}

function* stringValues(value: unknown): Generator<string> {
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

function firstStr(mapping: Dict, keys: string[]): string | null {
  for (const key of keys) {
    const value = mapping[key];
    if (typeof value === "string" && value.trim()) {
      return value;
    }
  }
  return null;
}

/** Collect values for known keys, falling back to all nested strings. */
function collect(args: Dict, keys: string[]): string[] {
  let out: string[] = [];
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

export function normalizeTool(name: string | null | undefined): string {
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

export function toolParts(payload: Dict): [string, Dict] {
  const rawCall = firstPyTruthy(payload.toolCall, payload.tool_call, payload.tool, {});
  const call: Dict = isDict(rawCall) ? rawCall : {};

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
    {},
  );
  const args = isDict(rawArgs) ? rawArgs : {};
  return [normalizeTool(name), args];
}

function underBrain(normalizedPath: string, payload: Dict): boolean {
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

export function isSanctionedWaiter(command: string): boolean {
  if (SHELL_METACHARACTERS.some((marker) => command.includes(marker))) {
    return false;
  }
  let parts: string[];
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

function checkCommand(args: Dict): Dict | null {
  const command = collect(args, COMMAND_KEYS).join(" ").replace(/\\/g, "/");
  if (!command.trim()) {
    return null;
  }
  // The waiter may read job metadata itself, but only as a direct invocation
  // with no shell chaining or redirection.
  if (isSanctionedWaiter(command)) {
    return null;
  }
  if (LOG_PATH_RE.test(command)) {
    return deny(logReason());
  }
  return null;
}

function checkLogRead(args: Dict): Dict | null {
  for (const filePath of collect(args, PATH_KEYS)) {
    if (LOG_PATH_RE.test(normPath(filePath))) {
      return deny(logReason());
    }
  }
  return null;
}

function checkEdit(args: Dict, payload: Dict, env: Record<string, string | undefined>): Dict | null {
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
    // Relative paths are compared by suffix, not resolved, so a scratch name
    // such as "notes.md" never collides with a protected source file.
    const suffix = path.extname(norm).toLowerCase();
    if (CODE_EXTENSIONS.has(suffix)) {
      return deny(editReason(norm));
    }
  }
  return null;
}

/** Return a deny decision for this payload, or null to allow it. */
export function decide(payload: Dict, env: Record<string, string | undefined> = process.env): Dict | null {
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

/** Fail-open hook evaluator returning an explicit decision object. */
export function evaluateHook(
  payload: unknown,
  env: Record<string, string | undefined> = process.env,
): Dict {
  try {
    const safePayload = isDict(payload) ? payload : {};
    const result = decide(safePayload, env);
    return result ?? { decision: "allow" };
  } catch {
    return { decision: "allow" };
  }
}

export function main(): number {
  let output: Dict;
  try {
    const raw = fs.readFileSync(0, "utf8");
    let payload: unknown;
    try {
      payload = raw.trim() ? JSON.parse(raw) : {};
    } catch {
      payload = {};
    }
    output = evaluateHook(payload);
  } catch {
    // Fail open: never brick AGY because a hook payload changed.
    // PreToolUse requires a "decision"; an empty {} is treated as a deny.
    output = { decision: "allow" };
  }
  process.stdout.write(`${JSON.stringify(output)}\n`);
  return 0;
}

function isEntrypoint(expectedName: string): boolean {
  const argv1 = process.argv[1];
  if (!argv1) {
    return false;
  }
  return path.basename(argv1) === expectedName;
}

if (isEntrypoint("hook-guard.mjs") || isEntrypoint("hook_guard.mjs")) {
  process.exitCode = main();
}
