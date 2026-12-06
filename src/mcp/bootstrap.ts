// Process bootstrap for the stdio MCP server: service assembly, signal
// handling, the read loop, and the long-running process safety net.

import * as readline from "node:readline";

import { CockpitHttpBridge } from "../cockpit/cockpit_bridge";
import {
  startSidebarTitleReconciler,
  type SidebarTitleReconcilerHandle,
} from "../cockpit/sidebar_title";
import { normalizeBooleanSetting } from "../shared/settings";
import {
  startNotifier,
  type NotifierHandle,
} from "../wake/notifier";
import {
  ensureStateDir,
  JobManager,
  resolveStateDir as resolveJobStateDir,
} from "../jobs/jobs";
import { errorMessage, type Dict } from "./payloads";
import { MCPServer, parseRequestLine, writeResponse } from "./transport";

/** Resolve the persisted state directory, honouring explicit overrides. */
export function resolveStateDir(): string {
  return resolveJobStateDir(process.env);
}

/** Create the state dir and stamp its package id when it is writable. */
export function ensureServerStateDir(stateDir: string): string {
  return ensureStateDir(stateDir);
}

/**
 * Start the idle sidebar-title reconciler with the manager's scoped
 * environment (never bare `process.env`). Returns null when explicitly
 * disabled via `GEMINIRON_SIDEBAR_TITLE_RECONCILE_DISABLE=1`.
 */
export function startManagedSidebarTitleReconciler(
  manager: JobManager,
): SidebarTitleReconcilerHandle | null {
  const env = manager.environment();
  if (env.GEMINIRON_SIDEBAR_TITLE_RECONCILE_DISABLE === "1") return null;
  return startSidebarTitleReconciler(manager.stateDir, { env });
}

/** Log a top-level failure without letting logging throw from the handler. */
function logProcessFailure(kind: string, error: unknown): void {
  try {
    process.stderr.write(`[geminiron] ${kind}: ${errorMessage(error)}\n`);
  } catch {
    // The process is already failing; a broken stderr must not rethrow.
  }
}

/**
 * Keep the resident MCP process alive across isolated async failures.
 *
 * Installed only from `main()` so importing the module in unit tests never
 * changes the harness's process-level error policy.
 */
function installProcessGuards(): void {
  process.on("uncaughtException", (error) => {
    logProcessFailure("uncaughtException", error);
  });
  process.on("unhandledRejection", (reason) => {
    logProcessFailure("unhandledRejection", reason);
  });
}

export async function main(): Promise<void> {
  installProcessGuards();

  // A disconnected client closes stdout before the next write lands; exit
  // quietly instead of crashing the process with an unhandled EPIPE.
  process.stdout.on("error", (err) => {
    if ((err as NodeJS.ErrnoException).code === "EPIPE") {
      process.exit(0);
    }
  });

  const manager = new JobManager(ensureStateDir(resolveStateDir()));
  const server = new MCPServer(manager);
  const bridge = new CockpitHttpBridge(manager, server.monitor);
  let notifier: NotifierHandle | null = null;
  // Same boolean vocabulary as the hook guard (`1/true/on/yes` vs
  // `0/false/off/no`); an unparsable value keeps the notifier enabled.
  if (normalizeBooleanSetting(process.env.GEMINIRON_NOTIFIER_DISABLE) !== true) {
    notifier = startNotifier({
      stateDir: manager.stateDir,
      log: (line) => process.stderr.write(`${line}\n`),
    });
  }
  // Idle reconciliation (兜底巡检): the startup pass repairs stale persisted
  // `⚡ `/`🔴 `/`🔔 ` prefixes left by a crash, and the periodic loop retries
  // dirty conversations once the language server is reachable again.
  const sidebarReconciler = startManagedSidebarTitleReconciler(manager);
  let shuttingDown = false;
  const shutdown = async (code = 0): Promise<void> => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    sidebarReconciler?.stop();
    notifier?.stop();
    try {
      await bridge.stop();
    } catch {
      // Shutdown must never mask the original exit path.
    }
    process.exit(code);
  };
  process.once("SIGINT", () => {
    void shutdown(0);
  });
  process.once("SIGTERM", () => {
    void shutdown(0);
  });
  if (bridge.enabled) {
    try {
      await bridge.start();
    } catch (error) {
      process.stderr.write(`[geminiron] cockpit bridge disabled: ${errorMessage(error)}\n`);
    }
  }
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  for await (const rawLine of rl) {
    const line = rawLine.trim();
    if (!line) {
      continue;
    }
    let response: Dict | null;
    try {
      const req = parseRequestLine(line);
      response = await server.handleRequest(req);
    } catch (error) {
      response = {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: `Parse error: ${errorMessage(error)}` },
      };
    }
    if (response !== null) {
      await writeResponse(response);
    }
  }

  // stdin reached EOF and every queued request has resolved. Exit explicitly so
  // a lingering background job timer cannot keep the plugin process alive after
  // Antigravity disables or reloads it. Only the CLI stdio entrypoint reaches
  // this line; tests call `handleRequest` directly and never run `main()`.
  await shutdown(0);
}
