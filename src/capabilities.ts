// Lightweight detection of the external CLIs GeminIron can orchestrate.
//
// The MCP server, Context Monitor, dashboard, and waiter all work without any
// external CLI installed. Dispatch and wake-ups are the only features that
// need `claude`, `codex`, or `agentapi`, so probes are cached briefly and never
// spawn a process.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

export interface EnvironmentCapabilities {
  claude: boolean;
  codex: boolean;
  agentapi: boolean;
}

export interface CapabilityProbeOptions {
  env?: Record<string, string | undefined>;
  platform?: NodeJS.Platform;
  homeDir?: string;
  /** Injectable cache for tests or long-lived callers. */
  cache?: Map<string, { at: number; value: EnvironmentCapabilities }>;
  ttlMs?: number;
  now?: () => number;
}

const DEFAULT_CACHE_TTL_MS = 30_000;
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

function cacheKey(
  env: Record<string, string | undefined>,
  platform: NodeJS.Platform,
  homeDir: string,
): string {
  const pathValue = envValue(env, "PATH", "Path", "path");
  return `${platform}\u0000${homeDir}\u0000${pathValue}`;
}

/**
 * Probe for external CLIs without spawning processes.
 *
 * Results are cached for a short window because the dashboard and cockpit poll
 * this on every refresh. Tests can inject their own cache and clock.
 */
export function probeEnvironmentCapabilities(
  options: CapabilityProbeOptions = {},
): EnvironmentCapabilities {
  const env = options.env ?? (process.env as Record<string, string | undefined>);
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
  const value: EnvironmentCapabilities = {
    claude: findExecutable("claude", env, platform) !== null,
    codex: findExecutable("codex", env, platform) !== null,
    agentapi: hasAgentapi(env, platform, homeDir),
  };
  cache.set(key, { at, value });
  return { ...value };
}

/** Clear the process-wide probe cache (used by tests and environment reloads). */
export function clearCapabilityCache(): void {
  defaultCache.clear();
}
