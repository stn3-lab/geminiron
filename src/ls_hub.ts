// Antigravity Language Server discovery shared by the notifier and the
// conversation-title sync. The running LS writes a loopback hub descriptor
// (`daemon/hub_*.json`) containing its HTTP port and CSRF token; environment
// variables remain an explicit override for tests and advanced launches.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

export interface LsHubInfo {
  httpPort: number;
  csrfToken: string;
}

export interface LsConnection {
  address: string;
  token: string;
}

export const LS_RPC_TIMEOUT_MS = 2000;

function isDict(value: unknown): value is Record<string, any> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Default Antigravity daemon directory (`~/.gemini/antigravity/daemon`). */
export function defaultDaemonDir(): string {
  return path.join(os.homedir(), ".gemini", "antigravity", "daemon");
}

/** Read the running language server's loopback hub descriptor. */
export function readHub(daemonDir = defaultDaemonDir()): LsHubInfo | null {
  let names: string[];
  try {
    names = fs
      .readdirSync(daemonDir)
      .filter((name) => name.startsWith("hub_") && name.endsWith(".json"));
  } catch {
    return null;
  }
  for (const name of names) {
    try {
      const raw = JSON.parse(fs.readFileSync(path.join(daemonDir, name), "utf8"));
      if (!isDict(raw)) continue;
      const httpPort = Number(raw.httpPort);
      const csrfToken = typeof raw.csrfToken === "string" ? raw.csrfToken : "";
      if (!Number.isInteger(httpPort) || httpPort <= 0 || !csrfToken) continue;
      return { httpPort, csrfToken };
    } catch {
      // A half-written descriptor is retried on the next tick.
    }
  }
  return null;
}

/**
 * Resolve the LS connection from explicit env vars first, then the hub file.
 * Returns `null` when no server is reachable — callers must silently no-op.
 */
export function resolveLsConnection(
  env: Record<string, string | undefined> = process.env,
  daemonDir?: string,
): LsConnection | null {
  const address = asString(env.ANTIGRAVITY_LS_ADDRESS);
  const token = asString(env.ANTIGRAVITY_CSRF_TOKEN);
  if (address && token) return { address, token };
  const hub = readHub(daemonDir);
  if (!hub) return null;
  return {
    address: `http://127.0.0.1:${hub.httpPort}`,
    token: hub.csrfToken,
  };
}

/** Build a Connect/JSON endpoint URL for the product ConversationService. */
export function conversationServiceUrl(address: string, method: string): string {
  const trimmed = address.trim().replace(/\/+$/, "");
  const base = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  return `${base}/product.v1.ConversationService/${method}`;
}
