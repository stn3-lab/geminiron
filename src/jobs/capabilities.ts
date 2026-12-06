// Lightweight detection of the external CLIs GeminIron can orchestrate.
//
// The MCP server, Context Monitor, dashboard, and waiter all work without any
// external CLI installed. Dispatch and wake-ups are the only features that
// need `claude`, `codex`, `dsh`, or `agentapi`. Probes are cached briefly, and
// `dsh` is confirmed with `--version` so a stale override cannot look healthy.
//
// Phase 2 exposes a per-executor status list (`executors`) in addition to the
// legacy booleans. Version probes are best-effort, capped at 2 s per CLI, and a
// missing/broken executable never fails the whole probe.

import { spawn, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { resolveStateDir } from "../shared/constants";
import { resolveDshBin } from "./dsh";
import {
  EXECUTOR_NAMES,
  resolveDefaultExecutorSafe,
  type ExecutorName,
} from "../shared/settings";

export interface ExecutorCapability {
  name: ExecutorName;
  available: boolean;
  path: string | null;
  version: string | null;
  is_default: boolean;
}

export interface EnvironmentCapabilities {
  claude: boolean;
  codex: boolean;
  dsh: boolean;
  agentapi: boolean;
  /**
   * Detailed executor status. Optional so injected probes in tests / embedding
   * hosts can keep returning the historical booleans-only shape.
   */
  executors?: ExecutorCapability[];
}

export interface CapabilityProbeOptions {
  env?: Record<string, string | undefined>;
  platform?: NodeJS.Platform;
  homeDir?: string;
  /** Injectable cache for tests or long-lived callers. */
  cache?: Map<string, { at: number; value: EnvironmentCapabilities }>;
  ttlMs?: number;
  now?: () => number;
  /** Ignore the 30 s cache and re-run every CLI probe. */
  forceRefresh?: boolean;
  /** State root used to resolve the persisted default executor. */
  stateDir?: string;
  pluginRoot?: string;
  /** Explicit default executor (wins over env/config resolution). */
  defaultExecutor?: string | null;
}

const DEFAULT_CACHE_TTL_MS = 30_000;
const VERSION_PROBE_TIMEOUT_MS = 2_000;
const defaultCache = new Map<string, { at: number; value: EnvironmentCapabilities }>();

function envValue(env: Record<string, string | undefined>, ...keys: string[]): string {
  for (const key of keys) {
    const value = env[key];
    if (typeof value === "string" && value) {
      return value;
    }
  }
  return "";
}

function homeDirFor(env: Record<string, string | undefined>, platform: NodeJS.Platform): string {
  return envValue(env, "HOME", "USERPROFILE") || os.homedir();
}

function isExecutableFile(filePath: string): boolean {
  try {
    if (!fs.statSync(filePath).isFile()) {
      return false;
    }
    fs.accessSync(filePath, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function executableNames(command: string, platform: NodeJS.Platform): string[] {
  if (platform !== "win32") {
    return [command];
  }
  return [command, `${command}.exe`, `${command}.cmd`, `${command}.bat`];
}

export function findExecutable(
  command: string,
  env: Record<string, string | undefined>,
  platform: NodeJS.Platform = process.platform,
): string | null {
  const pathValue = envValue(env, "PATH", "Path", "path");
  if (!pathValue) {
    return null;
  }
  const pathApi = platform === "win32" ? path.win32 : path.posix;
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

function hasAgentapi(
  env: Record<string, string | undefined>,
  platform: NodeJS.Platform,
  homeDir: string,
): boolean {
  const pathApi = platform === "win32" ? path.win32 : path.posix;
  const bundled = pathApi.join(homeDir, ".gemini", "antigravity", "bin");
  for (const name of executableNames("agentapi", platform)) {
    if (isExecutableFile(pathApi.join(bundled, name))) {
      return true;
    }
  }
  return findExecutable("agentapi", env, platform) !== null;
}

function resolveExecutorPath(
  name: ExecutorName,
  env: Record<string, string | undefined>,
  platform: NodeJS.Platform,
  homeDir: string,
): string | null {
  if (name === "dsh") {
    return resolveDshBin({ env, platform, homeDir });
  }
  return findExecutable(name, env, platform);
}

function firstVersionLine(stdout: string, stderr: string): string | null {
  for (const line of `${stdout}\n${stderr}`.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed) {
      return trimmed.slice(0, 200);
    }
  }
  return null;
}

function probeVersionSync(
  bin: string,
  env: Record<string, string | undefined>,
): { ok: boolean; version: string | null } {
  try {
    const result = spawnSync(bin, ["--version"], {
      env: env as NodeJS.ProcessEnv,
      encoding: "utf8",
      timeout: VERSION_PROBE_TIMEOUT_MS,
    });
    return {
      ok: result.status === 0,
      version: firstVersionLine(String(result.stdout ?? ""), String(result.stderr ?? "")),
    };
  } catch {
    return { ok: false, version: null };
  }
}

function probeVersionAsync(
  bin: string,
  env: Record<string, string | undefined>,
): Promise<{ ok: boolean; version: string | null }> {
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let settled = false;
    let timer: NodeJS.Timeout | null = null;
    const finish = (ok: boolean): void => {
      if (settled) {
        return;
      }
      settled = true;
      if (timer !== null) {
        clearTimeout(timer);
      }
      resolve({ ok, version: firstVersionLine(stdout, stderr) });
    };
    let child;
    try {
      child = spawn(bin, ["--version"], {
        env: env as NodeJS.ProcessEnv,
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch {
      resolve({ ok: false, version: null });
      return;
    }
    timer = setTimeout(() => {
      try {
        child.kill("SIGKILL");
      } catch {
        // best effort
      }
      finish(false);
    }, VERSION_PROBE_TIMEOUT_MS);
    child.stdout?.on("data", (chunk) => {
      if (stdout.length < 4_000) {
        stdout += String(chunk);
      }
    });
    child.stderr?.on("data", (chunk) => {
      if (stderr.length < 4_000) {
        stderr += String(chunk);
      }
    });
    child.on("error", () => finish(false));
    child.on("close", (code) => finish(code === 0));
  });
}

function executorSpecs(
  env: Record<string, string | undefined>,
  platform: NodeJS.Platform,
  homeDir: string,
): Array<{ name: ExecutorName; path: string | null }> {
  return EXECUTOR_NAMES.map((name) => ({
    name,
    path: resolveExecutorPath(name, env, platform, homeDir),
  }));
}

function defaultExecutorFor(
  options: CapabilityProbeOptions,
  env: Record<string, string | undefined>,
): ExecutorName {
  const explicit =
    typeof options.defaultExecutor === "string"
      ? options.defaultExecutor.trim().toLowerCase()
      : "";
  if ((EXECUTOR_NAMES as readonly string[]).includes(explicit)) {
    return explicit as ExecutorName;
  }
  return resolveDefaultExecutorSafe(
    options.pluginRoot,
    options.stateDir ?? resolveStateDir(env),
    env,
  );
}

function buildCapabilities(
  statuses: ExecutorCapability[],
  env: Record<string, string | undefined>,
  platform: NodeJS.Platform,
  homeDir: string,
): EnvironmentCapabilities {
  const byName = new Map(statuses.map((status) => [status.name, status]));
  return {
    claude: byName.get("claude")?.available === true,
    codex: byName.get("codex")?.available === true,
    dsh: byName.get("dsh")?.available === true,
    agentapi: hasAgentapi(env, platform, homeDir),
    executors: statuses.map((status) => ({ ...status })),
  };
}

function cacheKey(
  env: Record<string, string | undefined>,
  platform: NodeJS.Platform,
  homeDir: string,
  defaultExecutor: ExecutorName,
): string {
  const pathValue = envValue(env, "PATH", "Path", "path");
  const overrides = [
    envValue(env, "GEMINIRON_DSH_BIN"),
    envValue(env, "DSH_BIN"),
  ].join("\u0000");
  return `${platform}\u0000${homeDir}\u0000${pathValue}\u0000${overrides}\u0000${defaultExecutor}`;
}

function cachedValue(
  cache: Map<string, { at: number; value: EnvironmentCapabilities }>,
  key: string,
  options: CapabilityProbeOptions,
): EnvironmentCapabilities | null {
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

function cloneCapabilities(value: EnvironmentCapabilities): EnvironmentCapabilities {
  return {
    ...value,
    executors: value.executors?.map((item) => ({ ...item })),
  };
}

function storeValue(
  cache: Map<string, { at: number; value: EnvironmentCapabilities }>,
  key: string,
  value: EnvironmentCapabilities,
  options: CapabilityProbeOptions,
): void {
  const now = options.now ?? (() => Date.now());
  cache.set(key, { at: now(), value: cloneCapabilities(value) });
}

/**
 * Probe all three CLI executors synchronously.
 *
 * Results are cached for a short window because the dashboard and cockpit poll
 * this on every refresh. Tests can inject their own cache and clock. Callers
 * that must never block should use `probeEnvironmentCapabilitiesAsync`.
 */
export function probeEnvironmentCapabilities(
  options: CapabilityProbeOptions = {},
): EnvironmentCapabilities {
  const env = options.env ?? (process.env as Record<string, string | undefined>);
  const platform = options.platform ?? process.platform;
  const homeDir = options.homeDir ?? homeDirFor(env, platform);
  const cache = options.cache ?? defaultCache;
  const defaultExecutor = defaultExecutorFor(options, env);
  const key = cacheKey(env, platform, homeDir, defaultExecutor);
  const cached = cachedValue(cache, key, options);
  if (cached) {
    return cached;
  }
  const statuses: ExecutorCapability[] = executorSpecs(env, platform, homeDir).map(
    (spec) => {
      if (!spec.path) {
        return {
          name: spec.name,
          available: false,
          path: null,
          version: null,
          is_default: spec.name === defaultExecutor,
        };
      }
      const probe = probeVersionSync(spec.path, env);
      // `dsh` requires a successful `--version` (stale overrides are common);
      // claude/codex only need an executable on PATH.
      const available = spec.name === "dsh" ? probe.ok : true;
      return {
        name: spec.name,
        available,
        path: spec.path,
        version: probe.version,
        is_default: spec.name === defaultExecutor,
      };
    },
  );
  const value = buildCapabilities(statuses, env, platform, homeDir);
  storeValue(cache, key, value, options);
  return cloneCapabilities(value);
}

/**
 * Async variant that probes all three CLIs concurrently with `Promise.all`.
 * Each child is bounded to ~2 s and failures are isolated per executor.
 */
export async function probeEnvironmentCapabilitiesAsync(
  options: CapabilityProbeOptions = {},
): Promise<EnvironmentCapabilities> {
  const env = options.env ?? (process.env as Record<string, string | undefined>);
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
          is_default: spec.name === defaultExecutor,
        } satisfies ExecutorCapability;
      }
      const probe = await probeVersionAsync(spec.path, env);
      return {
        name: spec.name,
        available: spec.name === "dsh" ? probe.ok : true,
        path: spec.path,
        version: probe.version,
        is_default: spec.name === defaultExecutor,
      } satisfies ExecutorCapability;
    }),
  );
  const value = buildCapabilities(statuses, env, platform, homeDir);
  storeValue(cache, key, value, options);
  return cloneCapabilities(value);
}

/** Derive a status list from a legacy booleans-only capability object. */
export function executorStatusesFromCapabilities(
  capabilities: Partial<EnvironmentCapabilities> | null | undefined,
  defaultExecutor: string = "dsh",
): ExecutorCapability[] {
  if (Array.isArray(capabilities?.executors)) {
    return capabilities!.executors!.map((item) => ({
      ...item,
      is_default: item.name === defaultExecutor,
    }));
  }
  const fallback = (capabilities ?? {}) as Partial<Record<ExecutorName, unknown>>;
  return EXECUTOR_NAMES.map((name) => ({
    name,
    available: fallback[name] === true,
    path: null,
    version: null,
    is_default: name === defaultExecutor,
  }));
}

/** Clear the process-wide probe cache (used by tests and environment reloads). */
export function clearCapabilityCache(): void {
  defaultCache.clear();
}
