// Process bootstrap for the stdio MCP server: service assembly, signal
// handling, the read loop, and the long-running process safety net.
//
// Startup and runtime failures are deliberately kept apart:
//   * startup  - service assembly runs inside `main()`; any failure rejects and
//                the entrypoint logs it and sets `process.exitCode = 1`, so a
//                half-initialized process never pretends to be healthy.
//   * runtime  - guards are installed only after core assembly finished and the
//                stdio loop is listening. `unhandledRejection` is recoverable
//                (log and stay resident); `uncaughtException` is fatal (log,
//                mark exit code 1, then shut down through the normal cleanup
//                path, because in-process state may be corrupt).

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

/** Describe a thrown value for stderr without assuming it is an `Error`. */
function describeError(error: unknown): string {
  if (error instanceof Error) {
    return error.stack && error.stack.length > 0 ? error.stack : error.message;
  }
  return errorMessage(error);
}

/** Log a top-level failure without letting logging throw from the handler. */
function logProcessFailure(kind: string, error: unknown): void {
  try {
    process.stderr.write(`[geminiron] ${kind}: ${describeError(error)}\n`);
  } catch {
    // The process is already failing; a broken stderr must not rethrow.
  }
}

/**
 * Report a rejected `main()` from the stdio entrypoint.
 *
 * Kept separate from the runtime guards: on a startup failure `main()` had not
 * finished assembly, so there is no listener to route this through and no
 * cleanup to run. The label still distinguishes the two cases, because a
 * rejection can also surface after the stdio loop started (for example a closed
 * stdout during a write).
 */
export function logStartupFailure(error: unknown): void {
  logProcessFailure(runtimeGuardsInstalled() ? "fatal" : "startup failed", error);
}

/** True for the disconnected-client write error that is safe to ignore. */
function isBrokenPipe(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException | null | undefined)?.code;
  return code === "EPIPE";
}

export interface RuntimeGuardHandlers {
  /** Graceful teardown; the fatal path always requests exit code 1. */
  shutdown: (code: number) => Promise<void> | void;
}

export interface RuntimeGuardHandle {
  /** True when this call added the listeners, false when already installed. */
  readonly installed: boolean;
  /** Remove this guard's listeners (graceful teardown / tests). */
  dispose(): void;
}

interface ActiveRuntimeGuard {
  dispose: () => void;
}

export type RuntimeFailureKind = "uncaughtException" | "unhandledRejection";

let activeRuntimeGuard: ActiveRuntimeGuard | null = null;

/**
 * Install the resident-process safety net exactly once.
 *
 * Idempotent: repeated calls never stack duplicate listeners. Returns a handle
 * whose `dispose()` removes the guard installed *here*; if a guard is already
 * active, `installed` is false and disposing the returned handle is a no-op for
 * the existing guard.
 */
export function installRuntimeGuards(handlers: RuntimeGuardHandlers): RuntimeGuardHandle {
  if (activeRuntimeGuard !== null) {
    return { installed: false, dispose: () => {} };
  }

  const onUncaughtException = (error: unknown): void => {
    handleRuntimeFailure("uncaughtException", error, handlers);
  };

  const onUnhandledRejection = (reason: unknown): void => {
    handleRuntimeFailure("unhandledRejection", reason, handlers);
  };

  process.on("uncaughtException", onUncaughtException);
  process.on("unhandledRejection", onUnhandledRejection);

  const guard: ActiveRuntimeGuard = {
    dispose: () => {
      process.removeListener("uncaughtException", onUncaughtException);
      process.removeListener("unhandledRejection", onUnhandledRejection);
      if (activeRuntimeGuard === guard) {
        activeRuntimeGuard = null;
      }
    },
  };
  activeRuntimeGuard = guard;

  return { installed: true, dispose: guard.dispose };
}

/**
 * Apply the runtime failure policy for one event.
 *
 * Split out from the listener registration so the policy is directly testable
 * without emitting real process-level events (which the test runner observes).
 *
 *   * `unhandledRejection` is recoverable: log it to stderr and stay resident.
 *   * `uncaughtException` is fatal: in-process state may be corrupt, so log,
 *     mark exit code 1, and unwind through the normal shutdown/cleanup path.
 *     `EPIPE` is the one safe-to-ignore case (a client closed stdout).
 */
export function handleRuntimeFailure(
  kind: RuntimeFailureKind,
  error: unknown,
  handlers: RuntimeGuardHandlers,
): void {
  logProcessFailure(kind, error);
  if (kind !== "uncaughtException") {
    // Recoverable: one isolated async failure must not kill a resident server.
    return;
  }
  // A client that already closed stdout is a disconnect, not corruption.
  if (isBrokenPipe(error)) {
    return;
  }
  // Stop claiming to be healthy, then clean up before the process exits.
  process.exitCode = 1;
  void Promise.resolve()
    .then(() => handlers.shutdown(1))
    .catch((shutdownError: unknown) => {
      logProcessFailure("shutdown failed", shutdownError);
      process.exit(1);
    });
}

/** True when the runtime safety net is currently installed. */
export function runtimeGuardsInstalled(): boolean {
  return activeRuntimeGuard !== null;
}

/** Teardown of the most recently started `main()`, used by the signal hooks. */
let activeShutdown: ((code: number) => Promise<void> | void) | null = null;
let lifecycleListenersInstalled = false;

/**
 * Install the signal + stdout lifecycle listeners exactly once.
 *
 * Idempotent for the same reason as the runtime guards: `main()` must be safe
 * to call again in-process (tests, embedding hosts) without stacking duplicate
 * `SIGINT`/`SIGTERM`/`stdout` listeners that would double-run teardown.
 */
export function installLifecycleListeners(): void {
  if (lifecycleListenersInstalled) {
    return;
  }
  lifecycleListenersInstalled = true;
  // A disconnected client closes stdout before the next write lands; exit
  // quietly instead of crashing the process with an unhandled EPIPE.
  process.stdout.on("error", (err) => {
    if (isBrokenPipe(err)) {
      process.exit(0);
    }
  });
  process.once("SIGINT", () => {
    void activeShutdown?.(0);
  });
  process.once("SIGTERM", () => {
    void activeShutdown?.(0);
  });
}

export async function main(): Promise<void> {
  // -- startup phase -----------------------------------------------------
  // Any throw here rejects `main()`; the entrypoint logs it and sets exit
  // code 1 instead of leaving a half-wired process running.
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
  let runtimeGuard: RuntimeGuardHandle | null = null;
  let shuttingDown = false;
  let requestedExitCode = 0;
  const shutdown = async (code = 0): Promise<void> => {
    // A fatal runtime error can arrive while a graceful teardown is already in
    // flight; remember the worse code so the in-flight call exits with it.
    if (code !== 0) {
      requestedExitCode = code;
    }
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    // Detach the safety net first: teardown errors must not re-enter the fatal
    // handler that asked for this shutdown.
    runtimeGuard?.dispose();
    runtimeGuard = null;
    sidebarReconciler?.stop();
    notifier?.stop();
    try {
      await bridge.stop();
    } catch {
      // Shutdown must never mask the original exit path.
    }
    process.exit(requestedExitCode !== 0 ? requestedExitCode : code);
  };

  activeShutdown = shutdown;
  installLifecycleListeners();

  if (bridge.enabled) {
    try {
      await bridge.start();
    } catch (error) {
      process.stderr.write(`[geminiron] cockpit bridge disabled: ${errorMessage(error)}\n`);
    }
  }

  // -- runtime phase -----------------------------------------------------
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  // Installed only once assembly finished and stdin is being consumed, so an
  // import or a failed startup never changes the host's error policy.
  runtimeGuard = installRuntimeGuards({ shutdown });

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
