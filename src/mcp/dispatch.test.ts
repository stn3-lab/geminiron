import { test } from "vitest";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import { spawnSync } from "node:child_process";
import * as os from "node:os";
import * as path from "node:path";
import * as dsh from "../jobs/dsh";
import * as git_ops from "../jobs/git_ops";
import * as jobs from "../jobs/jobs";
import * as server from "./server";
import { jsonl, writeDshBinary, writeFile, sleepCommand } from "../../tests/helpers/fakeCli";
import { callTool, cleanup, response, structured, tmp, waitFor, initRepo } from "../../tests/helpers/serverHarness";
// Unit coverage for `dispatch_task` executor selection and DSH dispatch semantics.
//
// Drives real fake CLIs so the finalizer contract is exercised end to end:
// omitted executors default to DSH, semantic failures cannot masquerade as
// success, and AUTO_REVIEW_DENIED is classified from the actual payload.



function writeJob(mgr: jobs.JobManager, meta: any, stdout = "", summary = ""): void {
  const jobId = String(meta.job_id);
  const jobDir = path.join(mgr.jobsDir, jobId);
  fs.mkdirSync(jobDir, { recursive: true });
  const stdoutPath = path.join(jobDir, "stdout.log");
  fs.writeFileSync(stdoutPath, stdout, "utf8");
  const lastMsgPath = path.join(jobDir, "last_message.md");
  fs.writeFileSync(lastMsgPath, summary, "utf8");
  const now = Date.now() / 1000;
  meta.executor ??= "codex";
  meta.role ??= "implementer";
  meta.mode ??= "workspace_write";
  meta.status ??= "completed";
  meta.created_at ??= now;
  meta.finished_at ??= now;
  meta.exit_code ??= 0;
  meta.session_id ??= null;
  meta.effective_cwd ??= mgr.stateDir;
  meta.stdout_path ??= stdoutPath;
  meta.stderr_path ??= path.join(jobDir, "stderr.log");
  meta.last_msg_path ??= lastMsgPath;
  mgr._save_meta(meta);
}

test("omitted executor dispatches dsh and resumes with dsh", async () => {
  const stateDir = tmp();
  const projectDir = tmp();
  const binDir = tmp();
  const bin = path.join(binDir, "dsh");
  fs.writeFileSync(bin, "#!/bin/sh\necho 'dsh 0.2.2-rc.5'\nexit 0\n", { mode: 0o755 });
  fs.chmodSync(bin, 0o755);
  try {
    const manager = new jobs.JobManager(stateDir, {
      env: { PATH: binDir, HOME: binDir, GEMINIRON_DSH_BIN: bin, GEMINIRON_DISABLE_PATH_FALLBACKS: "1" },
      buildCliCommand: () => sleepCommand(0.02),
    });
    const first = manager.dispatchTask({ prompt: "default executor", cwd: projectDir });
    assert.equal(first.executor, "dsh");
    assert.ok(String(first.job_id).startsWith("dsh-"));
    await manager.waitOrPoll([first.job_id], 5);
    const meta = manager.loadMeta(first.job_id);
    meta.session_id = "session-resume";
    manager._save_meta(meta);

    const second = manager.resumeTask({ jobId: first.job_id, prompt: "continue" });
    assert.equal(second.executor, "dsh");
    assert.equal(manager.loadMeta(second.job_id).executor, "dsh");
    assert.equal(manager.loadMeta(second.job_id).session_id, "session-resume");
    await manager.waitOrPoll([second.job_id], 5);
  } finally {
    cleanup(stateDir, projectDir, binDir);
  }
});

test("default executor config selects claude when explicitly configured", async () => {
  const stateDir = tmp();
  const projectDir = tmp();
  const binDir = tmp();
  const bin = path.join(binDir, "claude");
  fs.writeFileSync(bin, "#!/bin/sh\nexit 0\n", { mode: 0o755 });
  fs.chmodSync(bin, 0o755);
  try {
    writeFile(path.join(stateDir, "config.json"), JSON.stringify({ default_executor: "claude" }));
    const manager = new jobs.JobManager(stateDir, {
      env: { PATH: binDir, HOME: binDir, GEMINIRON_DSH_BIN: "", GEMINIRON_DISABLE_PATH_FALLBACKS: "1" },
      buildCliCommand: () => sleepCommand(0.02),
    });
    const job = manager.dispatchTask({ prompt: "configured executor", cwd: projectDir });
    assert.equal(job.executor, "claude");
    await manager.waitOrPoll([job.job_id], 5);
  } finally {
    cleanup(stateDir, projectDir, binDir);
  }
});

test("end-to-end dsh dispatch finalizes session, summary, and dsh executor", async () => {
  const stateDir = tmp();
  const projectDir = tmp();
  const binDir = tmp();
  const bin = path.join(binDir, "dsh");
  const payload = jsonl(
    { type: "session", sessionId: "session-e2e", cwd: projectDir },
    { type: "status", phase: "turn_start", turn: 1 },
    { type: "status", phase: "step_start", turn: 1, step: 1 },
    { type: "thinking", text: "Working" },
    { type: "tool_call", callId: "c1", tool: "bash", input: { command: "npm test" } },
    { type: "tool_result", callId: "c1", status: "completed", result: "10 tests passed" },
    { type: "text", text: "Implemented the requested change." },
    {
      type: "status",
      phase: "step_end",
      turn: 1,
      step: 1,
      usage: { inputTokens: 57, outputTokens: 56, totalTokens: 6001, cacheReadTokens: 5888 },
    },
    { type: "status", phase: "turn_end", turn: 1, reason: { kind: "completed" } },
    {
      type: "final",
      sessionId: "session-e2e",
      reason: { kind: "completed" },
      text: "Implemented the requested change.",
    },
  );
  writeFile(path.join(binDir, "payload.ndjson"), payload);
  const script = [
    "#!/bin/sh",
    'if [ "$1" = "--version" ]; then echo "dsh 0.2.2-rc.5"; exit 0; fi',
    "cat >/dev/null",
    'cat "$(dirname "$0")/payload.ndjson"',
  ].join("\n");
  fs.writeFileSync(bin, `${script}\n`, { mode: 0o755 });
  fs.chmodSync(bin, 0o755);
  try {
    const manager = new jobs.JobManager(stateDir, {
      env: {
        PATH: [binDir, "/bin", "/usr/bin"].join(path.delimiter),
        HOME: binDir,
        GEMINIRON_DISABLE_PATH_FALLBACKS: "1",
        GEMINIRON_DSH_BIN: bin,
      },
    });
    const job = manager.dispatchTask({
      executor: "dsh",
      prompt: "change it",
      cwd: projectDir,
      taskTitle: "dsh e2e",
    });
    const [polled] = await manager.waitOrPoll([job.job_id], 5);
    const meta = manager.loadMeta(job.job_id);
    assert.equal(meta.status, "completed");
    assert.equal(meta.executor, "dsh");
    assert.equal(meta.session_id, "session-e2e");
    assert.equal(polled.session_id, "session-e2e");
    assert.equal(polled.summary, "Implemented the requested change.");
    assert.equal(
      fs.readFileSync(path.join(manager.jobsDir, job.job_id, "last_message.md"), "utf8"),
      "Implemented the requested change.",
    );
    assert.equal(meta.telemetry.input_tokens, 5945);
    assert.equal(meta.telemetry.cached_input_tokens, 5888);
    assert.equal(meta.telemetry.total_tokens, 6001);
    assert.equal(meta.telemetry.cost_usd, null);
    const dashboard = manager.getDashboardState();
    assert.equal(dashboard.summary.dsh_count, 1);
    assert.equal(dashboard.default_executor, "dsh");
  } finally {
    cleanup(stateDir, projectDir, binDir);
  }
});

test("dsh semantic failure is finalized as failed despite exit code 0", async () => {
  const stateDir = tmp();
  const projectDir = tmp();
  const binDir = tmp();
  try {
    const bin = writeDshBinary(
      binDir,
      `${jsonl(
        { type: "session", sessionId: "session-semantic-fail", cwd: projectDir },
        { type: "status", phase: "turn_end", turn: 1, reason: { kind: "error" } },
        { type: "final", sessionId: "session-semantic-fail", reason: { kind: "error" }, text: "executor failed" },
      )}\n`,
    );
    const manager = new jobs.JobManager(stateDir, {
      env: { PATH: [binDir, "/bin", "/usr/bin"].join(path.delimiter), HOME: binDir, GEMINIRON_DISABLE_PATH_FALLBACKS: "1", GEMINIRON_DSH_BIN: bin },
    });
    const job = manager.dispatchTask({ executor: "dsh", prompt: "fail", cwd: projectDir, taskTitle: "semantic fail" });
    const [polled] = await manager.waitOrPoll([job.job_id], 5);
    const meta = manager.loadMeta(job.job_id);
    assert.equal(meta.exit_code, 0);
    assert.equal(meta.status, "failed");
    assert.equal(polled.status, "failed");
    assert.match(String(meta.failure_reason), /final:error/);
    assert.equal(meta.session_id, "session-semantic-fail");
  } finally {
    cleanup(stateDir, projectDir, binDir);
  }
});

test("dsh AUTO_REVIEW_DENIED is finalized as failed despite a completed final", async () => {
  const stateDir = tmp();
  const projectDir = tmp();
  const binDir = tmp();
  try {
    const bin = writeDshBinary(
      binDir,
      `${jsonl(
        { type: "session", sessionId: "session-review-denied", cwd: projectDir },
        { type: "tool_result", callId: "review", status: "completed", result: "AUTO_REVIEW_DENIED: policy mismatch" },
        { type: "status", phase: "turn_end", turn: 1, reason: { kind: "completed" } },
        { type: "final", sessionId: "session-review-denied", reason: { kind: "completed" }, text: "reported done" },
      )}\n`,
    );
    const manager = new jobs.JobManager(stateDir, {
      env: { PATH: [binDir, "/bin", "/usr/bin"].join(path.delimiter), HOME: binDir, GEMINIRON_DISABLE_PATH_FALLBACKS: "1", GEMINIRON_DSH_BIN: bin },
    });
    const job = manager.dispatchTask({ executor: "dsh", prompt: "denied", cwd: projectDir, taskTitle: "review denied" });
    await manager.waitOrPoll([job.job_id], 5);
    const meta = manager.loadMeta(job.job_id);
    assert.equal(meta.exit_code, 0);
    assert.equal(meta.status, "failed");
    assert.equal(meta.failure_reason, "AUTO_REVIEW_DENIED");
  } finally {
    cleanup(stateDir, projectDir, binDir);
  }
});

test("dsh finalizes completed when tool output merely contains AUTO_REVIEW_DENIED", async () => {
  const stateDir = tmp();
  const projectDir = tmp();
  const binDir = tmp();
  try {
    const bin = writeDshBinary(
      binDir,
      `${jsonl(
        { type: "session", sessionId: "session-denial-string", cwd: projectDir },
        {
          type: "tool_result",
          callId: "tests",
          status: "completed",
          result:
            "$ npm test\n" +
            "src/dsh.ts uses AUTO_REVIEW_DENIED as a marker; tests passed\n" +
            "ok 42 tests passed",
        },
        { type: "status", phase: "turn_end", turn: 1, reason: { kind: "completed" } },
        { type: "final", sessionId: "session-denial-string", reason: { kind: "completed" }, text: "all green" },
      )}\n`,
    );
    const manager = new jobs.JobManager(stateDir, {
      env: { PATH: [binDir, "/bin", "/usr/bin"].join(path.delimiter), HOME: binDir, GEMINIRON_DISABLE_PATH_FALLBACKS: "1", GEMINIRON_DSH_BIN: bin },
    });
    const job = manager.dispatchTask({ executor: "dsh", prompt: "run tests", cwd: projectDir, taskTitle: "string in output" });
    const [polled] = await manager.waitOrPoll([job.job_id], 5);
    const meta = manager.loadMeta(job.job_id);
    assert.equal(meta.exit_code, 0);
    assert.equal(meta.status, "completed", String(meta.failure_reason));
    assert.equal(polled.status, "completed");
    assert.equal(meta.failure_reason ?? null, null);
  } finally {
    cleanup(stateDir, projectDir, binDir);
  }
});

test("dsh recovers from a failing tool result and finalizes completed", async () => {
  const stateDir = tmp();
  const projectDir = tmp();
  const binDir = tmp();
  try {
    const bin = writeDshBinary(
      binDir,
      `${jsonl(
        { type: "session", sessionId: "session-recovered", cwd: projectDir },
        { type: "tool_call", callId: "c1", tool: "bash", input: { command: "false" } },
        { type: "tool_result", callId: "c1", status: "completed", result: "[exit code: 1]\n" },
        { type: "text", text: "Fixed the failing test." },
        { type: "status", phase: "turn_end", turn: 1, reason: { kind: "completed" } },
        { type: "final", sessionId: "session-recovered", reason: { kind: "completed" }, text: "Fixed the failing test." },
      )}\n`,
    );
    const manager = new jobs.JobManager(stateDir, {
      env: { PATH: [binDir, "/bin", "/usr/bin"].join(path.delimiter), HOME: binDir, GEMINIRON_DISABLE_PATH_FALLBACKS: "1", GEMINIRON_DSH_BIN: bin },
    });
    const job = manager.dispatchTask({ executor: "dsh", prompt: "recover", cwd: projectDir, taskTitle: "recovered" });
    await manager.waitOrPoll([job.job_id], 5);
    const meta = manager.loadMeta(job.job_id);
    assert.equal(meta.exit_code, 0);
    assert.equal(meta.status, "completed");
    assert.equal(meta.failure_reason ?? null, null);
  } finally {
    cleanup(stateDir, projectDir, binDir);
  }
});

test("completed job refreshes a diff cached while it was running", async () => {
  const stateDir = tmp();
  const projectDir = initRepo(tmp(), "diff-cache-job");
  const binDir = tmp();
  try {
    const marker = path.join(stateDir, "started.marker");
    const go = path.join(stateDir, "continue.marker");
    const payload = `${jsonl(
      { type: "session", sessionId: "session-diff", cwd: projectDir },
      { type: "status", phase: "turn_end", turn: 1, reason: { kind: "completed" } },
      { type: "final", sessionId: "session-diff", reason: { kind: "completed" }, text: "done" },
    )}\n`;
    const bin = path.join(binDir, "dsh");
    writeFile(path.join(binDir, "payload.ndjson"), payload);
    const script = [
      "#!/bin/sh",
      'if [ "$1" = "--version" ]; then echo "dsh 0.2.2-rc.5"; exit 0; fi',
      "cat >/dev/null",
      'echo "one" > probe.txt',
      `touch '${marker}'`,
      `while [ ! -f '${go}' ]; do sleep 0.02; done`,
      'echo "two" >> probe.txt',
      'cat "$(dirname "$0")/payload.ndjson"',
      "exit 0",
    ].join("\n");
    fs.writeFileSync(bin, `${script}\n`, { mode: 0o755 });
    fs.chmodSync(bin, 0o755);

    const manager = new jobs.JobManager(stateDir, {
      env: { PATH: [binDir, "/bin", "/usr/bin"].join(path.delimiter), HOME: binDir, GEMINIRON_DISABLE_PATH_FALLBACKS: "1", GEMINIRON_DSH_BIN: bin },
    });
    const job = manager.dispatchTask({
      executor: "dsh",
      prompt: "edit",
      cwd: projectDir,
      mode: "workspace_write",
      role: "implementer",
      taskTitle: "diff cache",
    });

    const deadline = Date.now() + 5_000;
    while (!fs.existsSync(marker) && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    assert.ok(fs.existsSync(marker), "fake dsh never reported readiness");

    const whileRunning = manager._dashboardJob(manager.loadMeta(job.job_id));
    assert.equal(whileRunning.status, "running");
    assert.equal(whileRunning.changed_file_stats?.[0]?.path, "probe.txt");
    assert.equal(whileRunning.changed_file_stats?.[0]?.additions, 1);

    fs.writeFileSync(go, "go", "utf8");
    await manager.waitOrPoll([job.job_id], 5);

    const finished = manager._dashboardJob(manager.loadMeta(job.job_id));
    assert.equal(finished.status, "completed");
    assert.equal(finished.changed_file_stats?.[0]?.path, "probe.txt");
    assert.equal(finished.changed_file_stats?.[0]?.additions, 2);
  } finally {
    cleanup(stateDir, projectDir, binDir);
  }
});

function writeFakeClaude(binDir: string): string {
  const bin = path.join(binDir, "claude");
  fs.writeFileSync(bin, "#!/bin/sh\nexit 0\n", { mode: 0o755 });
  fs.chmodSync(bin, 0o755);
  return bin;
}

test("omitted executor falls back from dsh to claude when dsh is missing", async () => {
  const stateDir = tmp();
  const projectDir = tmp();
  const binDir = tmp();
  try {
    writeFakeClaude(binDir);
    const manager = new jobs.JobManager(stateDir, {
      env: {
        PATH: binDir,
        HOME: binDir,
        GEMINIRON_DISABLE_PATH_FALLBACKS: "1",
        GEMINIRON_DSH_BIN: path.join(binDir, "missing-dsh"),
      },
    });
    const job = manager.dispatchTask({ prompt: "fallback", cwd: projectDir });
    assert.equal(job.executor, "claude");
    assert.equal(job.executor_requested, "dsh");
    assert.deepEqual(job.executor_fallback, { requested: "dsh", selected: "claude" });
    const meta = manager.loadMeta(job.job_id);
    assert.equal(meta.executor, "claude");
    assert.equal(meta.executor_requested, "dsh");
    assert.deepEqual(meta.executor_fallback, { requested: "dsh", selected: "claude" });
    await manager.waitOrPoll([job.job_id], 5);
  } finally {
    cleanup(stateDir, projectDir, binDir);
  }
});

test("explicit executor is never silently replaced by a fallback", () => {
  const stateDir = tmp();
  const projectDir = tmp();
  const binDir = tmp();
  try {
    writeFakeClaude(binDir);
    const manager = new jobs.JobManager(stateDir, {
      env: {
        PATH: binDir,
        HOME: binDir,
        GEMINIRON_DISABLE_PATH_FALLBACKS: "1",
        GEMINIRON_DSH_BIN: path.join(binDir, "missing-dsh"),
      },
    });
    assert.throws(
      () => manager.dispatchTask({ executor: "dsh", prompt: "x", cwd: projectDir }),
      /`dsh` CLI was not found on PATH/,
    );
    assert.deepEqual(fs.readdirSync(manager.jobsDir), []);
  } finally {
    cleanup(stateDir, projectDir, binDir);
  }
});

test("an env-pinned default executor fails instead of falling back", () => {
  const stateDir = tmp();
  const projectDir = tmp();
  const binDir = tmp();
  try {
    writeFakeClaude(binDir);
    const manager = new jobs.JobManager(stateDir, {
      env: {
        PATH: binDir,
        HOME: binDir,
        GEMINIRON_DISABLE_PATH_FALLBACKS: "1",
        GEMINIRON_DEFAULT_EXECUTOR: "dsh",
        GEMINIRON_DSH_BIN: path.join(binDir, "missing-dsh"),
      },
    });
    assert.throws(
      () => manager.dispatchTask({ prompt: "x", cwd: projectDir }),
      /`dsh` CLI was not found on PATH/,
    );
    assert.deepEqual(fs.readdirSync(manager.jobsDir), []);
  } finally {
    cleanup(stateDir, projectDir, binDir);
  }
});

test("failed worktree creation leaves no empty job directory", () => {
  const stateDir = tmp();
  const repo = tmp();
  try {
    spawnSync("git", ["init", "-q"], { cwd: repo });
    fs.writeFileSync(path.join(repo, "first.txt"), "first\n", "utf8");
    const manager = new jobs.JobManager(stateDir, {
      buildCliCommand: () => sleepCommand(0.02),
    });
    assert.throws(
      () =>
        manager.dispatchTask({
          prompt: "needs a worktree",
          cwd: repo,
          useWorktree: true,
        }),
      /no commits yet|unborn HEAD/i,
    );
    assert.deepEqual(fs.readdirSync(manager.jobsDir), []);
  } finally {
    cleanup(stateDir, repo);
  }
});

test("omitted executor with no installed CLI lists every supported option", () => {
  const stateDir = tmp();
  const projectDir = tmp();
  const binDir = tmp();
  try {
    const manager = new jobs.JobManager(stateDir, {
      env: {
        PATH: binDir,
        HOME: binDir,
        GEMINIRON_DISABLE_PATH_FALLBACKS: "1",
        GEMINIRON_DSH_BIN: path.join(binDir, "missing-dsh"),
      },
    });
    assert.throws(
      () => manager.dispatchTask({ prompt: "x", cwd: projectDir }),
      (error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        assert.match(message, /none of the supported executor CLIs/i);
        assert.match(message, /`dsh`/);
        assert.match(message, /`claude`/);
        assert.match(message, /`codex`/);
        return true;
      },
    );
    assert.deepEqual(fs.readdirSync(manager.jobsDir), []);
  } finally {
    cleanup(stateDir, projectDir, binDir);
  }
});

// ---------------------------------------------------------------------------
// Delegation granularity
// ---------------------------------------------------------------------------

function granularity(stateDir: string, pluginRoot: string, env: Record<string, string> = {}): string {
  return jobs.getDelegationGranularity(stateDir, { pluginRoot, env });
}
