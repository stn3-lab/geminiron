import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { handleRuntimeFailure, installLifecycleListeners, installRuntimeGuards, logStartupFailure, main, runtimeGuardsInstalled } from "./bootstrap";
import * as server from "./server";


// Co-located unit tests for the stdio MCP process bootstrap.
//
// Two behaviours matter here and both are easy to regress:
//   1. the runtime safety net installs at most once, so repeated wiring can
//      never stack duplicate `uncaughtException` / `unhandledRejection`
//      listeners (or grow them across reloads);
//   2. startup failures are loud - `main()` rejects, the entrypoint exits
//      non-zero, and nothing pretends the process is healthy.



function captureStderr<T>(fn: () => T): { result: T; output: string } {
  const chunks: string[] = [];
  const original = process.stderr.write.bind(process.stderr);
  (process.stderr as any).write = (chunk: any): boolean => {
    chunks.push(typeof chunk === "string" ? chunk : String(chunk));
    return true;
  };
  try {
    return { result: fn(), output: chunks.join("") };
  } finally {
    (process.stderr as any).write = original;
  }
}

function tmpDir(prefix = "geminiron-bootstrap-"): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function listenerCounts(): { uncaught: number; rejection: number } {
  return {
    uncaught: process.listenerCount("uncaughtException"),
    rejection: process.listenerCount("unhandledRejection"),
  };
}

async function withEnv<T>(
  values: Record<string, string | undefined>,
  fn: () => Promise<T> | T,
): Promise<T> {
  const saved: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(values)) {
    saved[key] = process.env[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    return await fn();
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

// ---------------------------------------------------------------------------
// Runtime guard idempotency
// ---------------------------------------------------------------------------

test("runtime guards install once and never stack duplicate listeners", () => {
  assert.equal(runtimeGuardsInstalled(), false, "guards must start uninstalled");
  const before = listenerCounts();
  const first = installRuntimeGuards({ shutdown: () => {} });
  try {
    assert.equal(first.installed, true);
    assert.equal(runtimeGuardsInstalled(), true);
    const afterFirst = listenerCounts();
    assert.equal(afterFirst.uncaught, before.uncaught + 1);
    assert.equal(afterFirst.rejection, before.rejection + 1);

    // Repeated wiring must be a no-op, not another pair of listeners.
    for (let index = 0; index < 5; index += 1) {
      const repeated = installRuntimeGuards({ shutdown: () => {} });
      assert.equal(repeated.installed, false);
      repeated.dispose();
    }
    const afterRepeats = listenerCounts();
    assert.equal(afterRepeats.uncaught, before.uncaught + 1);
    assert.equal(afterRepeats.rejection, before.rejection + 1);

    // Disposing the redundant handles must not remove the active guard.
    assert.equal(runtimeGuardsInstalled(), true);
  } finally {
    first.dispose();
  }
  assert.equal(runtimeGuardsInstalled(), false);
  const afterDispose = listenerCounts();
  assert.equal(afterDispose.uncaught, before.uncaught);
  assert.equal(afterDispose.rejection, before.rejection);

  // A disposed guard can be installed again (reload / second main()).
  const again = installRuntimeGuards({ shutdown: () => {} });
  try {
    assert.equal(again.installed, true);
    assert.equal(listenerCounts().uncaught, before.uncaught + 1);
  } finally {
    again.dispose();
  }
  assert.equal(runtimeGuardsInstalled(), false);
});

test("lifecycle listeners install once and stay single", () => {
  const before = {
    sigint: process.listenerCount("SIGINT"),
    sigterm: process.listenerCount("SIGTERM"),
    stdoutError: process.stdout.listenerCount("error"),
  };
  for (let index = 0; index < 5; index += 1) {
    installLifecycleListeners();
  }
  assert.equal(process.listenerCount("SIGINT"), before.sigint + 1);
  assert.equal(process.listenerCount("SIGTERM"), before.sigterm + 1);
  assert.equal(process.stdout.listenerCount("error"), before.stdoutError + 1);
});

test("installed guards route failures through the shared runtime policy", () => {
  const shutdownCalls: number[] = [];
  const installed = installRuntimeGuards({ shutdown: (code) => void shutdownCalls.push(code) });
  const savedExitCode = process.exitCode;
  try {
    const { output } = captureStderr(() => {
      handleRuntimeFailure("unhandledRejection", new Error("isolated async failure"), {
        shutdown: (code) => void shutdownCalls.push(code),
      });
    });
    assert.match(output, /unhandledRejection: Error: isolated async failure/);
    assert.equal(shutdownCalls.length, 0, "a recoverable rejection must not shut the server down");

    const fatal = captureStderr(() => {
      handleRuntimeFailure("uncaughtException", new Error("corrupt state"), {
        shutdown: (code) => void shutdownCalls.push(code),
      });
    });
    assert.match(fatal.output, /uncaughtException: Error: corrupt state/);
    assert.equal(process.exitCode, 1, "a fatal failure must stop the process claiming success");
  } finally {
    process.exitCode = savedExitCode;
    installed.dispose();
  }
});

test("EPIPE is safe to ignore and never forces a shutdown", async () => {
  const shutdownCalls: number[] = [];
  const savedExitCode = process.exitCode;
  try {
    const { output } = captureStderr(() => {
      handleRuntimeFailure(
        "uncaughtException",
        Object.assign(new Error("write EPIPE"), { code: "EPIPE" }),
        { shutdown: (code) => void shutdownCalls.push(code) },
      );
    });
    // Still logged, but treated as a client disconnect rather than corruption.
    assert.match(output, /uncaughtException: Error: write EPIPE/);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(shutdownCalls.length, 0);
    assert.notEqual(process.exitCode, 1);
  } finally {
    process.exitCode = savedExitCode;
  }
});

test("fatal failures request exit code 1 and the graceful cleanup path", async () => {
  const shutdownCalls: number[] = [];
  const savedExitCode = process.exitCode;
  try {
    captureStderr(() => {
      handleRuntimeFailure("uncaughtException", new Error("boom"), {
        shutdown: (code) => void shutdownCalls.push(code),
      });
    });
    assert.equal(process.exitCode, 1);
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(shutdownCalls, [1], "cleanup must run once with the failing exit code");
  } finally {
    process.exitCode = savedExitCode;
  }
});

// ---------------------------------------------------------------------------
// Startup failures are loud
// ---------------------------------------------------------------------------

test("logStartupFailure reports the cause on stderr", () => {
  const { output } = captureStderr(() => logStartupFailure(new Error("state dir unusable")));
  assert.match(output, /^\[geminiron\] startup failed: Error: state dir unusable/);
});

test("main rejects when core assembly cannot start and installs no runtime guard", async () => {
  const base = tmpDir();
  const blocker = path.join(base, "not-a-directory");
  fs.writeFileSync(blocker, "x", "utf8");
  const savedExitCode = process.exitCode;
  try {
    await withEnv(
      { PLUGIN_DATA: path.join(blocker, "state"), GEMINIRON_STATE_DIR: undefined },
      async () => {
        await assert.rejects(
          () => main(),
          (error: NodeJS.ErrnoException) => {
            assert.equal(error.code, "ENOTDIR");
            return true;
          },
          "a startup failure must reject instead of resolving half-initialized",
        );
        assert.equal(
          runtimeGuardsInstalled(),
          false,
          "guards belong to the running process, never to a failed startup",
        );
      },
    );
  } finally {
    process.exitCode = savedExitCode;
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test("the stdio entrypoint exits non-zero and logs a startup failure", (t) => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  // Tests run from `.test-dist/src/mcp`, so the repo root is three levels up.
  const repoRoot = path.resolve(here, "..", "..", "..");
  const serverPath = path.join(repoRoot, "dist", "server.mjs");
  if (!fs.existsSync(serverPath)) {
    t.skip("dist/server.mjs is built by `npm test`; run the full suite");
    return;
  }
  const base = tmpDir();
  const blocker = path.join(base, "not-a-directory");
  fs.writeFileSync(blocker, "x", "utf8");
  try {
    const result = spawnSync(process.execPath, [serverPath], {
      input: "",
      encoding: "utf8",
      timeout: 30000,
      env: {
        ...process.env,
        PLUGIN_DATA: path.join(blocker, "state"),
        GEMINIRON_STATE_DIR: "",
        GEMINIRON_COCKPIT_API: "",
      },
    });
    assert.equal(result.status, 1, `expected exit 1, got ${result.status}: ${result.stderr}`);
    assert.match(result.stderr, /startup failed/);
    assert.match(result.stderr, /ENOTDIR/);
    assert.equal(result.stdout.trim(), "", "a failed startup must not emit protocol frames");
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});
