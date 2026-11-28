// Canonical GeminIron identifiers, state paths, and environment resolution.
//
// Mirrors `server/__init__.py`, `server/server.py`, and `server/jobs.py` so the
// Node runtime can share the same on-disk layout as the Python bridge.

import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import { safeRealpath } from "./utils";

export const PACKAGE_ID = "com.stn3.geminiron";
export const PLUGIN_ID = "geminiron";
export const DISPLAY_NAME = "GeminIron";
export const SERVER_NAME = "geminiron";
export const SERVER_VERSION = "0.2.0";

export const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Canonical state root used by the published default install. */
export function canonicalDefaultStateDir(): string {
  return path.resolve(os.homedir(), ".gemini", "antigravity", "plugin_data", "geminiron");
}

/** State root of the pre-rebrand `local-executors` install. */
export function canonicalLegacyStateDir(): string {
  return path.resolve(os.homedir(), ".gemini", "antigravity", "plugin_data", "local-executors");
}

/** Cache root used by the legacy `wait_jobs` helper. */
export function canonicalLegacyCacheDir(): string {
  return path.resolve(os.homedir(), ".cache", "local-executors");
}

export const DEFAULT_STATE_DIR = canonicalDefaultStateDir();

/** File the PreToolUse hook rewrites with the conversation that just called a tool. */
export function conversationBindingPath(stateDir: string = DEFAULT_STATE_DIR): string {
  return path.join(stateDir, "active_conversation.json");
}

/**
 * Per-conversation record written by the AGY `Stop` hook.
 *
 * `fullyIdle` is Antigravity's own answer to "is this conversation actually
 * done?", which is far more reliable than guessing from transcript mtime.
 */
export function conversationIdlePath(
  conversationId: string,
  stateDir: string = DEFAULT_STATE_DIR,
): string {
  return path.join(stateDir, "conversation_state", `${conversationId}.json`);
}

/**
 * Resolve the first non-empty value between two environment variable names.
 *
 * `resolveEnv("GEMINIRON_GRANULARITY", "LOCAL_EXECUTORS_GRANULARITY")` prefers the
 * rebranded variable and falls back to the legacy one, matching the Python
 * `os.environ.get(primary) or os.environ.get(legacy)` idiom. Values that still
 * contain an unexpanded `${...}` placeholder are ignored, as in server.py.
 */
export function resolveEnv(primary: string, legacy?: string | null): string | null {
  for (const key of [primary, legacy]) {
    if (!key) continue;
    const value = process.env[key];
    if (value && !value.includes("${")) {
      return value;
    }
  }
  return null;
}

/** Resolve the persisted state directory, honouring legacy overrides. */
export function resolveStateDir(env: Record<string, string | undefined> = process.env): string {
  for (const key of ["PLUGIN_DATA", "GEMINIRON_STATE_DIR", "LOCAL_EXECUTORS_STATE_DIR"]) {
    const value = env[key];
    if (value && !value.includes("${")) {
      const expanded = value.startsWith("~")
        ? path.join(os.homedir(), value.slice(1).replace(/^[/\\]/, ""))
        : value;
      return safeRealpath(path.resolve(expanded));
    }
  }
  return canonicalDefaultStateDir();
}
