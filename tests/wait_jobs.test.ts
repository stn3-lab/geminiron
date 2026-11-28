// Port of tests/test_wait_jobs.py to node:test.
//
// Exercises the real bundled `dist/wait-jobs.mjs` through child processes, plus
// the exported pure helpers.

import { before, test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import * as waiter from "../src/wait_jobs";

const PLUGIN_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const WAITER = path.join(PLUGIN_DIR, "dist", "wait-jobs.mjs");

before(() => {
  if (!fs.existsSync(WAITER)) {
    const result = spawnSync(process.execPath, [path.join(PLUGIN_DIR, "scripts", "build.mjs")], {
      cwd: PLUGIN_DIR,
      encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr);
  }
});

function tmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "geminiron-wait-"));
}

interface WriteJobOptions {
  status: string;
  createdAt: number;
  stdout?: string;
  summary?: string;
  pid?: number | null;
  timeoutReason?: string | null;
}

function writeJob(stateRoot: string, jobId: string, options: WriteJobOptions): string {
  const jobDir = path.join(stateRoot, "jobs", jobId);
  fs.mkdirSync(jobDir, { recursive: true });
  fs.writeFileSync(path.join(jobDir, "stdout.log"), options.stdout ?? "", "utf8");
  fs.writeFileSync(path.join(jobDir, "stderr.log"), "", "utf8");
  fs.writeFileSync(path.join(jobDir, "last_message.md"), options.summary ?? "", "utf8");
  const meta: Record<string, unknown> = {
    job_id: jobId,
    task_title: `Task ${jobId}`,
    executor: "codex",
    role: "implementer",
    status: options.status,
    created_at: options.createdAt,
    finished_at: null,
    exit_code: null,
    timeout_reason: options.timeoutReason ?? null,
    stdout_path: path.join(jobDir, "stdout.log"),
    stderr_path: path.join(jobDir, "stderr.log"),
    last_msg_path: path.join(jobDir, "last_message.md"),
  };
  if (options.pid !== undefined && options.pid !== null) {
    meta.pid = options.pid;
  }
  fs.writeFileSync(path.join(jobDir, "meta.json"), JSON.stringify(meta), "utf8");
  return jobDir;
}

function deadPid(): number {
  const result = spawnSync(process.execPath, ["-e", "process.exit(0)"]);
  assert.ok(typeof result.pid === "number" && result.pid > 0, "spawnSync should report a pid");
  return result.pid as number;
}

function cleanEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  delete env.PLUGIN_DATA;
  delete env.GEMINIRON_STATE_DIR;
  delete env.LOCAL_EXECUTORS_STATE_DIR;
  return env;
}

function runWaiter(...args: string[]): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync(
    process.execPath,
    [WAITER, ...args, "--poll-sec", "0.05", "--max-wait-sec", "2"],
    { encoding: "utf8", timeout: 5000, env: cleanEnv() },
  );
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

// ---------------------------------------------------------------------------
// Parser defaults and pure helpers
// ---------------------------------------------------------------------------

test("default stall idle is 1200 seconds", () => {
  assert.equal(waiter.parseArgs(["job-id"]).stallIdleSec, 1200.0);
});

test("default dead pid grace is 15 seconds", () => {
  assert.equal(waiter.parseArgs(["job-id"]).deadPidGraceSec, 15.0);
});

test("dead pid grace keeps running then interrupts", () => {
  const meta = { status: "running", pid: deadPid() };
  assert.equal(waiter.pidAlive(meta), false);
  assert.equal(
    waiter.effectiveStatus(meta, { deadSince: 100.0, now: 110.0, deadPidGraceSec: 15.0 }),
    "running",
  );
  assert.equal(
    waiter.effectiveStatus(meta, { deadSince: 100.0, now: 116.0, deadPidGraceSec: 15.0 }),
    "interrupted",
  );
  assert.equal(waiter.effectiveStatus(meta), "interrupted");
});

test("dead pid grace observes completed meta", async () => {
  const state = tmpDir();
  try {
    const jobDir = writeJob(state, "finalizing", {
      status: "running",
      createdAt: Date.now() / 1000,
      pid: deadPid(),
    });

    const child = spawn(
      process.execPath,
      [
        WAITER,
        "finalizing",
        "--state-dir",
        state,
        "--poll-sec",
        "0.05",
        "--max-wait-sec",
        "5",
        "--dead-pid-grace-sec",
        "30",
      ],
      { env: cleanEnv() },
    );
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    const exited = new Promise<number | null>((resolve) => {
      child.once("close", (code) => resolve(code));
    });

    await new Promise((resolve) => setTimeout(resolve, 400));
    const meta = JSON.parse(fs.readFileSync(path.join(jobDir, "meta.json"), "utf8"));
    meta.status = "completed";
    meta.finished_at = Date.now() / 1000;
    meta.exit_code = 0;
    fs.writeFileSync(path.join(jobDir, "meta.json"), JSON.stringify(meta), "utf8");

    const code = await exited;
    assert.equal(code, 0, stderr);
    const payload = JSON.parse(stdout);
    assert.equal(payload.event, "all_done");
    assert.equal(payload.jobs[0].status, "completed");
  } finally {
    fs.rmSync(state, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// CLI behaviour
// ---------------------------------------------------------------------------

test("all_done", () => {
  const state = tmpDir();
  try {
    const now = Date.now() / 1000;
    writeJob(state, "done-a", { status: "completed", createdAt: now - 5 });
    writeJob(state, "done-b", { status: "completed", createdAt: now - 3 });

    const result = runWaiter("done-a", "done-b", "--state-dir", state);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim().split("\n").length, 1);
    const payload = JSON.parse(result.stdout);
    assert.equal(payload.event, "all_done");
    assert.deepEqual(new Set(payload.jobs.map((job: Record<string, unknown>) => job.status)), new Set(["completed"]));
  } finally {
    fs.rmSync(state, { recursive: true, force: true });
  }
});

test("job_failed while other still runs", () => {
  const state = tmpDir();
  try {
    const now = Date.now() / 1000;
    writeJob(state, "still-running", { status: "running", createdAt: now, pid: process.pid });
    writeJob(state, "failed-job", { status: "failed", createdAt: now - 10 });

    const result = runWaiter("still-running", "failed-job", "--state-dir", state);
    assert.equal(result.status, 2, result.stderr);
    const payload = JSON.parse(result.stdout);
    assert.equal(payload.event, "job_failed");
    const statuses: Record<string, string> = {};
    for (const job of payload.jobs) {
      statuses[job.job_id] = job.status;
    }
    assert.deepEqual(statuses, { "still-running": "running", "failed-job": "failed" });
  } finally {
    fs.rmSync(state, { recursive: true, force: true });
  }
});

test("stall_alert", () => {
  const state = tmpDir();
  try {
    const old = Date.now() / 1000 - 300;
    const jobDir = writeJob(state, "silent-runner", {
      status: "running",
      createdAt: old,
      pid: process.pid,
    });
    for (const name of fs.readdirSync(jobDir)) {
      fs.utimesSync(path.join(jobDir, name), old, old);
    }

    const result = runWaiter(
      "silent-runner",
      "--state-dir",
      state,
      "--warn-idle-sec",
      "30",
      "--stall-idle-sec",
      "60",
    );
    assert.equal(result.status, 3, result.stderr);
    const payload = JSON.parse(result.stdout);
    assert.equal(payload.event, "stall_alert");
    assert.equal(payload.jobs[0].idle_state, "stalled");
  } finally {
    fs.rmSync(state, { recursive: true, force: true });
  }
});

test("state dir lookup without plugin data", () => {
  const state = tmpDir();
  try {
    writeJob(state, "bare-id", { status: "completed", createdAt: Date.now() / 1000 });
    const result = runWaiter("bare-id", "--state-dir", state);
    assert.equal(result.status, 0, result.stderr);
    const payload = JSON.parse(result.stdout);
    assert.equal(payload.event, "all_done");
    assert.equal(payload.jobs[0].job_id, "bare-id");
  } finally {
    fs.rmSync(state, { recursive: true, force: true });
  }
});

test("loop guard failure wakes even with wait_all", () => {
  const state = tmpDir();
  try {
    const now = Date.now() / 1000;
    writeJob(state, "still-running", { status: "running", createdAt: now, pid: process.pid });
    writeJob(state, "loop-tripped", {
      status: "failed",
      createdAt: now - 10,
      timeoutReason: "loop_guard",
    });

    const result = runWaiter("still-running", "loop-tripped", "--state-dir", state, "--wait-all");
    assert.equal(result.status, 2, result.stderr);
    const payload = JSON.parse(result.stdout);
    assert.equal(payload.event, "job_failed");
    const tripped = payload.jobs.find((job: Record<string, unknown>) => job.job_id === "loop-tripped");
    assert.equal(tripped.timeout_reason, "loop_guard");
  } finally {
    fs.rmSync(state, { recursive: true, force: true });
  }
});

test("stdout log is never leaked", () => {
  const state = tmpDir();
  try {
    const secret = "STDOUT_SECRET_SHOULD_NEVER_APPEAR";
    const summary = "safe last message ".repeat(40);
    writeJob(state, "quiet-complete", {
      status: "completed",
      createdAt: Date.now() / 1000,
      stdout: `${secret}\n${secret}\n`,
      summary,
    });

    const result = runWaiter("quiet-complete", "--state-dir", state);
    assert.equal(result.status, 0, result.stderr);
    assert.ok(!result.stdout.includes(secret));
    const payload = JSON.parse(result.stdout);
    const preview = payload.jobs[0].summary_preview as string;
    assert.ok(Array.from(preview).length <= 400);
    assert.ok(preview.startsWith("safe last message"));
  } finally {
    fs.rmSync(state, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// State root selection
// ---------------------------------------------------------------------------

test("explicit state dir is exclusive", () => {
  assert.deepEqual(waiter.stateRoots("/tmp/geminiron-explicit-state", {}), [
    "/tmp/geminiron-explicit-state",
  ]);
});

test("explicit jobs dir is normalized to root", () => {
  assert.deepEqual(waiter.stateRoots("/tmp/geminiron-explicit-state/jobs", {}), [
    "/tmp/geminiron-explicit-state",
  ]);
});

test("explicit state dir does not include ambient roots", () => {
  const env = {
    PLUGIN_DATA: "/tmp/plugin-data-should-be-ignored",
    GEMINIRON_STATE_DIR: "/tmp/geminiron-env-should-be-ignored",
    LOCAL_EXECUTORS_STATE_DIR: "/tmp/legacy-env-should-be-ignored",
  };
  assert.deepEqual(waiter.stateRoots("/tmp/explicit-only", env), ["/tmp/explicit-only"]);
});

test("default mode searches geminiron then legacy", () => {
  const roots = waiter.stateRoots(null, {
    PLUGIN_DATA: "",
    GEMINIRON_STATE_DIR: "",
    LOCAL_EXECUTORS_STATE_DIR: "",
  });
  const geminiron = path.join(os.homedir(), ".gemini", "antigravity", "plugin_data", "geminiron");
  const legacy = path.join(os.homedir(), ".gemini", "antigravity", "plugin_data", "local-executors");
  assert.ok(roots.includes(geminiron));
  assert.ok(roots.includes(legacy));
  assert.ok(roots.indexOf(geminiron) < roots.indexOf(legacy));
});

test("explicit state dir resolves only that root at runtime", () => {
  const tmp = tmpDir();
  try {
    const explicit = path.join(tmp, "explicit");
    const other = path.join(tmp, "other");
    writeJob(other, "elsewhere", { status: "running", createdAt: Date.now() / 1000, pid: process.pid });

    const result = runWaiter("elsewhere", "--state-dir", explicit);
    assert.equal(result.status, 2, result.stderr);
    const payload = JSON.parse(result.stdout);
    assert.equal(payload.event, "job_failed");
    assert.ok(String(payload.error ?? "").includes("Could not locate"));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// Bundle hygiene
// ---------------------------------------------------------------------------

test("wait-jobs bundle has zero npm runtime dependencies", () => {
  assert.ok(fs.existsSync(WAITER), "dist/wait-jobs.mjs must exist");
  const source = fs.readFileSync(WAITER, "utf8");
  const imports = Array.from(source.matchAll(/from\s+"([^"]+)"/g)).map((match) => match[1]);
  for (const specifier of imports) {
    assert.ok(specifier.startsWith("node:"), `unexpected runtime import: ${specifier}`);
  }
  assert.ok(!source.includes("node_modules"), "bundle must not reference node_modules");
  assert.ok(!/\brequire\(/.test(source), "bundle must not use CommonJS require()");
});
