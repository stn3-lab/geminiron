// Python-parity helpers shared by the Node runtime.
//
// These mirror the semantics the Python bridge relied on (banker's rounding,
// local-time ISO timestamps, `os.path.realpath` for not-yet-created paths,
// `shlex.split`, atomic writes, and process-group termination) so behavior does
// not drift across the migration.

import * as fs from "node:fs";
import * as path from "node:path";
import { spawnSync } from "node:child_process";

/** Python `round()`: correctly rounded, ties to even. */
export function roundHalfEven(value: number, decimals = 0): number {
  if (!Number.isFinite(value)) {
    return value;
  }
  const factor = Math.pow(10, decimals);
  const scaled = value * factor;
  const floor = Math.floor(scaled);
  const frac = scaled - floor;
  let rounded: number;
  // Tolerance absorbs binary representation error (e.g. 267.49999999999997).
  if (Math.abs(frac - 0.5) <= 1e-9) {
    rounded = floor % 2 === 0 ? floor : floor + 1;
  } else {
    rounded = Math.round(scaled);
  }
  const result = rounded / factor;
  return result === 0 ? 0 : result; // normalize -0 to 0
}

/** Python `datetime.now().astimezone().isoformat(timespec="seconds")`. */
export function formatLocalIso(date: Date = new Date()): string {
  const pad = (n: number): string => String(Math.abs(n)).padStart(2, "0");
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

/** Parse an ISO-8601 timestamp to epoch seconds, or null when invalid. */
export function parseIsoTimestamp(value: string): number | null {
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
  // Python accepts a compact `+0800` offset; Date.parse wants `+08:00`.
  text = text.replace(/([+-]\d{2})(\d{2})$/, "$1:$2");
  const millis = Date.parse(text);
  if (Number.isNaN(millis)) {
    return null;
  }
  return millis / 1000;
}

/**
 * Python `os.path.realpath` even when the leaf does not exist: resolve the
 * nearest existing ancestor and re-append the missing tail.
 */
export function safeRealpath(targetPath: string): string {
  const resolved = path.resolve(targetPath);
  let current = resolved;
  const remainder: string[] = [];
  for (;;) {
    try {
      const real = fs.realpathSync(current);
      if (remainder.length === 0) {
        return real;
      }
      return path.join(real, ...remainder.slice().reverse());
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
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

const sleepCell = new Int32Array(new SharedArrayBuffer(4));

/** Synchronous short sleep used by the cross-process file lock. */
function sleepSync(milliseconds: number): void {
  Atomics.wait(sleepCell, 0, 0, milliseconds);
}

/**
 * Serialize a read-modify-write across processes with an exclusive sibling
 * lock file. The lock is released even when `action` throws; a lock older than
 * five seconds (crashed writer) is reclaimed instead of blocking forever.
 */
export function withFileLock<T>(filePath: string, action: () => T): T {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const lockPath = `${filePath}.lock`;
  const staleMs = 5_000;
  const deadline = Date.now() + 10_000;
  for (;;) {
    try {
      const fd = fs.openSync(lockPath, "wx");
      try {
        fs.writeFileSync(fd, `${process.pid}\n${Date.now()}\n`, "utf8");
      } finally {
        fs.closeSync(fd);
      }
      break;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") {
        throw error;
      }
      try {
        const stat = fs.statSync(lockPath);
        if (Date.now() - stat.mtimeMs > staleMs) {
          fs.unlinkSync(lockPath);
          continue;
        }
      } catch {
        // Lock vanished between open and stat: retry immediately.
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
      // Another reader may have reclaimed a stale lock; never mask the result.
    }
  }
}

/** Write text atomically via a unique sibling temp file + rename. */
export function atomicWriteText(filePath: string, content: string): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tempPath = path.join(
    dir,
    `.${path.basename(filePath)}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`,
  );
  try {
    fs.writeFileSync(tempPath, content, "utf8");
    fs.renameSync(tempPath, filePath);
  } catch (error) {
    try {
      fs.unlinkSync(tempPath);
    } catch {
      // best effort cleanup
    }
    throw error;
  }
}

/** Write JSON atomically with Python-like indentation and trailing newline. */
export function atomicWriteJson(filePath: string, data: unknown): void {
  atomicWriteText(filePath, `${JSON.stringify(data, null, 2)}\n`);
}

/**
 * POSIX-compatible `shlex.split` for the subset this project needs.
 * Handles single/double quotes and backslash escapes; throws on unclosed quotes
 * or a dangling escape.
 */
export function shlexSplit(input: string): string[] {
  const tokens: string[] = [];
  let token = "";
  let started = false;
  let quote: "'" | '"' | null = null;

  const flush = (): void => {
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
        if (next === undefined) {
          throw new Error("No escaped character");
        }
        if (next === "\n") {
          // line continuation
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
      if (next === undefined) {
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

/** `process.kill(pid, 0)`, treating EPERM as alive and ESRCH as dead. */
export function isPidAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function signalGroup(pid: number, signal: NodeJS.Signals): void {
  try {
    process.kill(-pid, signal);
  } catch {
    try {
      process.kill(pid, signal);
    } catch {
      // process already gone
    }
  }
}

/** Terminate a POSIX process group with a grace period before SIGKILL. */
export async function terminateProcessGroup(pid: number, graceMs = 5000): Promise<void> {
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

/** Python `f"{n:,}"` ASCII comma grouping. */
export function formatCommaInt(n: number): string {
  const negative = n < 0;
  const digits = Math.trunc(Math.abs(n)).toString();
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return negative ? `-${grouped}` : grouped;
}

/** Stat signature used by the telemetry parse cache. */
export function fileStatSig(filePath: string): { size: number; mtimeNs: bigint } | null {
  try {
    const stat = fs.statSync(filePath, { bigint: true });
    return { size: Number(stat.size), mtimeNs: stat.mtimeNs };
  } catch {
    return null;
  }
}

/**
 * Read at most `maxBytes` from the end of a file.
 *
 * Executor `last_message` files are sometimes raw stream-json (tens of
 * megabytes) even though callers only ever keep a few thousand characters.
 * Reading the tail avoids materializing the whole log just to truncate it.
 * When the file is larger than the window the result is prefixed with
 * `truncatedFromStart` characters omitted so callers can label the cut.
 */
export function readTailBytes(
  filePath: string,
  maxBytes: number,
): { text: string; truncatedFromStart: number } | null {
  const signature = fileStatSig(filePath);
  if (!signature) {
    return null;
  }
  const start = Math.max(0, signature.size - Math.max(0, maxBytes));
  const length = signature.size - start;
  if (length <= 0) {
    return { text: "", truncatedFromStart: 0 };
  }
  let fd: number | undefined;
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
    let text = buffer.subarray(0, offset).toString("utf8");
    let truncatedFromStart = start;
    if (start > 0) {
      // Drop the partial first line/character boundary.
      const newline = text.indexOf("\n");
      if (newline >= 0) {
        truncatedFromStart += Buffer.byteLength(text.slice(0, newline + 1));
        text = text.slice(newline + 1);
      }
    }
    return { text, truncatedFromStart };
  } catch {
    return null;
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

/** Python `json.dumps(value, ensure_ascii=False, sort_keys=True)` for plain data. */
export function pyStringify(value: unknown): string {
  if (value === null || value === undefined) {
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
    if (!Number.isFinite(value as number)) {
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
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    const body = keys
      .map((key) => `${JSON.stringify(key)}: ${pyStringify(record[key])}`)
      .join(", ");
    return `{${body}}`;
  }
  return String(value);
}

/**
 * Python `str(value)` semantics for the values that flow through parser details.
 * Booleans become "True"/"False"; lists join with newlines; dicts use sorted JSON.
 */
export function pyString(value: unknown): string {
  if (value === null || value === undefined) {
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
    return value
      .map((item) => pyString(item))
      .filter((part) => part !== "")
      .join("\n");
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
