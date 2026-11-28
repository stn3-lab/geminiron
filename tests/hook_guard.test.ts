// Port of tests/test_hook_guard.py to node:test.
//
// Exercises the real bundled `dist/hook-guard.mjs` through child processes,
// including the sanctioned zero-token waiter whitelist for both the new Node
// bundle and the legacy Python helper.

import { before, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const PLUGIN_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const GUARD = path.join(PLUGIN_DIR, "dist", "hook-guard.mjs");
const PROJECT_ROOT = "/srv/work/example-project";
const JOBS_LOG =
  path.join(os.homedir(), ".gemini", "antigravity", "plugin_data", "geminiron", "jobs") +
  "/claude-101010-abcdef/stdout.log";
const LEGACY_JOBS_LOG =
  path.join(os.homedir(), ".gemini", "antigravity", "plugin_data", "local-executors", "jobs") +
  "/codex-101010-fedcba/stderr.log";
const ARTIFACT =
  "/home/tester/.gemini/antigravity/brain/" +
  "0f1e2d3c-aaaa-bbbb-cccc-ddddeeeeffff/scratch/fix.py";

before(() => {
  if (!fs.existsSync(GUARD)) {
    const result = spawnSync(process.execPath, [path.join(PLUGIN_DIR, "scripts", "build.mjs")], {
      cwd: PLUGIN_DIR,
      encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr);
  }
});

function payload(tool: string, args: Record<string, unknown>): Record<string, unknown> {
  return {
    toolCall: { id: "toolu_01", name: tool, args },
    hookEventName: "PreToolUse",
  };
}

function runHook(
  rawInput: string,
  envOverrides?: Record<string, string>,
): { status: number | null; output: Record<string, any>; stderr: string } {
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env.AGY_DIRECT_EDIT_EMERGENCY;
  delete env.GEMINIRON_DIRECT_EDIT_EMERGENCY;
  if (envOverrides) {
    Object.assign(env, envOverrides);
  }
  const proc = spawnSync(process.execPath, [GUARD], {
    input: rawInput,
    encoding: "utf8",
    timeout: 20000,
    env,
  });
  let output: Record<string, any>;
  try {
    output = JSON.parse(proc.stdout || "{}");
  } catch {
    output = { _unparsable: proc.stdout };
  }
  return { status: proc.status, output, stderr: proc.stderr };
}

function runPayload(
  value: Record<string, unknown>,
  envOverrides?: Record<string, string>,
): { status: number | null; output: Record<string, any>; stderr: string } {
  return runHook(JSON.stringify(value), envOverrides);
}

function assertDenied(
  value: Record<string, unknown>,
  envOverrides?: Record<string, string>,
): Record<string, any> {
  const result = runPayload(value, envOverrides);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.output.decision, "deny", JSON.stringify(result.output));
  assert.ok(result.output.reason, JSON.stringify(result.output));
  return result.output;
}

function assertAllowed(
  value: Record<string, unknown>,
  envOverrides?: Record<string, string>,
): Record<string, any> {
  const result = runPayload(value, envOverrides);
  assert.equal(result.status, 0, result.stderr);
  assert.notEqual(result.output.decision, "deny", JSON.stringify(result.output));
  return result.output;
}

test("denies read_file of stdout log", () => {
  const output = assertDenied(payload("read_file", { Path: JOBS_LOG }));
  assert.ok(String(output.reason).includes("get_task_details"));
  assert.ok(String(output.reason).includes("dist/wait-jobs.mjs"));
  assert.ok(String(output.reason).includes("GeminIron"));
});

test("denies view_file of stderr log camel case", () => {
  assertDenied(payload("view_file", { path: LEGACY_JOBS_LOG }));
});

test("denies cat stdout log via run_command", () => {
  const output = assertDenied(payload("run_command", { CommandLine: `cat ${JOBS_LOG}` }));
  assert.ok(String(output.reason).includes("stdout.log"));
});

test("denies tail legacy log via run_command camel case", () => {
  assertDenied(payload("run_command", { commandLine: `tail -n 200 ${LEGACY_JOBS_LOG}` }));
});

test("denies edit_file on python source", () => {
  const output = assertDenied(
    payload("edit_file", { Path: path.join(PROJECT_ROOT, "server", "jobs.py") }),
  );
  assert.ok(String(output.reason).includes("dispatch_task"));
});

test("denies write_file on typescript source", () => {
  assertDenied(payload("write_file", { path: path.join(PROJECT_ROOT, "ui", "src", "flow.ts") }));
});

test("denies write_to_file on typescript source", () => {
  assertDenied(payload("write_to_file", { path: path.join(PROJECT_ROOT, "ui", "src", "flow.ts") }));
});

test("denies normalized write_to_file tool name", () => {
  assertDenied(payload("WriteToFile", { path: path.join(PROJECT_ROOT, "server", "wait_jobs.py") }));
});

test("allows artifact writes under brain", () => {
  assertAllowed(payload("write_file", { Path: ARTIFACT }));
  assertAllowed(payload("edit_file", { path: ARTIFACT }));
});

test("allows antigravity cli brain artifacts", () => {
  const artifact = ARTIFACT.replace("/antigravity/brain/", "/antigravity-cli/brain/");
  assertAllowed(payload("write_to_file", { path: artifact }));
});

test("denies chained command that mentions wait_jobs", () => {
  assertDenied(payload("run_command", { CommandLine: "cat jobs/x/stdout.log; echo wait_jobs.py" }));
});

test("denies unlisted reader of stdout log", () => {
  assertDenied(payload("run_command", { CommandLine: "jq . jobs/x/stdout.log" }));
});

test("allows wait_jobs waiter in run_command", () => {
  assertAllowed(
    payload("run_command", {
      CommandLine:
        "python3 ~/.gemini/config/plugins/geminiron/" + "server/wait_jobs.py claude-101010-abcdef",
    }),
  );
});

test("allows ordinary source read", () => {
  assertAllowed(payload("read_file", { Path: path.join(PROJECT_ROOT, "README.md") }));
});

test("edit emergency env bypasses edit guard", () => {
  for (const key of ["GEMINIRON_DIRECT_EDIT_EMERGENCY", "AGY_DIRECT_EDIT_EMERGENCY"]) {
    assertAllowed(
      payload("edit_file", { Path: path.join(PROJECT_ROOT, "server", "jobs.py") }),
      { [key]: "1" },
    );
  }
});

test("fails open on malformed json", () => {
  const result = runHook("{this is not json");
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.output, { decision: "allow" });
});

test("fails open on empty input", () => {
  const result = runHook("");
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.output, { decision: "allow" });
});

// ---------------------------------------------------------------------------
// Node waiter whitelist (new during the Python -> Node transition)
// ---------------------------------------------------------------------------

test("allows node dist wait-jobs waiter in run_command", () => {
  assertAllowed(
    payload("run_command", {
      CommandLine:
        "node ~/.gemini/config/plugins/geminiron/dist/wait-jobs.mjs claude-101010-abcdef --state-dir /tmp/state",
    }),
  );
});

test("allows agy-node wait-jobs waiter with bare script name", () => {
  assertAllowed(
    payload("run_command", {
      CommandLine: "agy-node /opt/geminiron/dist/wait-jobs.mjs codex-101010-fedcba",
    }),
  );
  assertAllowed(payload("run_command", { CommandLine: "node /opt/geminiron/wait-jobs.mjs job-id" }));
});

test("denies chained node waiter that also reads a log", () => {
  assertDenied(
    payload("run_command", {
      CommandLine:
        "node ~/.gemini/config/plugins/geminiron/dist/wait-jobs.mjs job-id; cat jobs/x/stdout.log",
    }),
  );
});

test("denies node script that is not the waiter and reads a log", () => {
  assertDenied(payload("run_command", { CommandLine: "node tools/cat.js jobs/x/stderr.log" }));
});
