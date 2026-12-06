// Canonical GeminIron identifiers, state paths, and environment resolution.
//
// Mirrors `server/__init__.py`, `server/server.py`, and `server/jobs.py` so the
// Node runtime can share the same on-disk layout as the Python bridge.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import { safeRealpath } from "./utils";

export const PACKAGE_ID = "com.stn3.geminiron";
export const PLUGIN_ID = "geminiron";
export const DISPLAY_NAME = "GeminIron";
export const SERVER_NAME = "geminiron";
export const SERVER_VERSION = "0.2.0";

/**
 * Resolve the plugin root without assuming a fixed directory depth.
 *
 * `constants.ts` sits at `src/shared/constants.ts` in the source tree, is inlined
 * into the single-file `dist/*.mjs` bundles at the plugin root, and is also
 * inlined into `.test-dist/**\/*.test.mjs` bundles nested arbitrarily deep. A
 * fixed `..` walk is therefore wrong in at least one of those layouts, so walk
 * up until the `plugin.json` manifest is found and fall back to the bundled
 * layout (`dist/` -> root) when no manifest is reachable.
 */
function resolvePluginRoot(): string {
  const moduleDir = path.dirname(fileURLToPath(import.meta.url));
  let current = moduleDir;
  for (;;) {
    if (fs.existsSync(path.join(current, "plugin.json"))) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  // Published bundles live in `<pluginRoot>/dist/`; source files are one level
  // down in `src/<area>/`, so `dist/` detection keeps the runtime correct even
  // when the manifest read is blocked by the filesystem sandbox.
  return path.basename(moduleDir) === "dist" ? path.resolve(moduleDir, "..") : path.resolve(moduleDir, "..", "..");
}

export const PLUGIN_ROOT = resolvePluginRoot();

/** Canonical state root used by the published default install. */
export function canonicalDefaultStateDir(): string {
  return path.resolve(os.homedir(), ".gemini", "antigravity", "plugin_data", "geminiron");
}

export const DEFAULT_STATE_DIR = canonicalDefaultStateDir();

/** File the PreToolUse hook rewrites with the conversation that just called a tool. */
export function conversationBindingPath(stateDir: string = DEFAULT_STATE_DIR): string {
  return path.join(stateDir, "active_conversation.json");
}

/**
 * Persistent inbox for completion summaries that were intentionally *not*
 * injected into the conversation because the user moved on to a new topic.
 *
 * Writing here instead of waking the brain prevents Antigravity from folding a
 * new user message and our system wake-up into one "Worked for Xm" turn.
 */
export function pendingCompletionsPath(stateDir: string = DEFAULT_STATE_DIR): string {
  return path.join(stateDir, "pending_completions.json");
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
 * `resolveEnv("GEMINIRON_GRANULARITY", "GEMINIRON_GRANULARITY_FALLBACK")`
 * prefers the primary variable and may consult an optional fallback. Values
 * that still contain an unexpanded `${...}` placeholder are ignored.
 */
export function resolveEnv(primary: string, fallback?: string | null): string | null {
  for (const key of [primary, fallback]) {
    if (!key) continue;
    const value = process.env[key];
    if (value && !value.includes("${")) {
      return value;
    }
  }
  return null;
}

/** Resolve the persisted state directory, honouring explicit overrides. */
export function resolveStateDir(env: Record<string, string | undefined> = process.env): string {
  for (const key of ["PLUGIN_DATA", "GEMINIRON_STATE_DIR"]) {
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
