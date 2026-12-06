// Port of tests/test_server.py to node:test.
//
// Covers command construction, delegation granularity, stream/model parsing,
// the MCP protocol, async dispatch/poll, scheduler metadata, dashboard tools,
// timeouts, Git worktrees, cancellation races, project isolation, smart
// default selection, batch scoping, and a live stdio end-to-end smoke test.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { execFile, spawn, spawnSync } from "node:child_process";

import * as jobs from "../src/jobs/jobs";
import * as dsh from "../src/jobs/dsh";
import * as git_ops from "../src/jobs/git_ops";
import * as stream_parser from "../src/telemetry/stream_parser";
import * as server from "../src/mcp/server";
import { ContextMonitor } from "../src/cockpit/context_monitor";
import * as pending from "../src/wake/pending_completions";
import { safeRealpath } from "../src/shared/utils";

type Dict = Record<string, any>;

function jsonl(...events: Dict[]): string {
  return events.map((event) => JSON.stringify(event)).join("\n");
}

function tmp(prefix = "geminiron-srv-"): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

/** macOS `/var` is a symlink to `/private/var`; compare canonical paths. */
function real(target: string, ...segments: string[]): string {
  return fs.realpathSync(path.resolve(target, ...segments));
}

function writeFile(filePath: string, text: string): string {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, text, "utf8");
  return filePath;
}

/** Python `sys.executable -c <code>` equivalent that writes literal stdout. */
function fakeCommand(payload: string): [string[], string | null] {
  return [[process.execPath, "-e", `process.stdout.write(${JSON.stringify(payload)})`], null];
}

function sleepCommand(seconds = 0.05): [string[], string | null] {
  return [[process.execPath, "-e", `setTimeout(() => {}, ${Math.round(seconds * 1000)})`], null];
}

function withEnv<T>(values: Record<string, string | undefined>, fn: () => T): T {
  const saved: Record<string, string | undefined> = {};
  for (const key of Object.keys(values)) {
    saved[key] = process.env[key];
    if (values[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = values[key];
    }
  }
  try {
    return fn();
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
}

async function withEnvAsync<T>(values: Record<string, string | undefined>, fn: () => Promise<T>): Promise<T> {
  const saved: Record<string, string | undefined> = {};
  for (const key of Object.keys(values)) {
    saved[key] = process.env[key];
    if (values[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = values[key];
    }
  }
  try {
    return await fn();
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
}

/** Build a fake `dsh` executable that replays a fixed NDJSON payload, exit 0. */
function writeDshBinary(binDir: string, payload: string): string {
  const bin = path.join(binDir, "dsh");
  writeFile(path.join(binDir, "payload.ndjson"), payload);
  const script = [
    "#!/bin/sh",
    'if [ "$1" = "--version" ]; then echo "dsh 0.2.2-rc.5"; exit 0; fi',
    "cat >/dev/null",
    'cat "$(dirname "$0")/payload.ndjson"',
    "exit 0",
  ].join("\n");
  fs.writeFileSync(bin, `${script}\n`, { mode: 0o755 });
  fs.chmodSync(bin, 0o755);
  return bin;
}

function response(result: Dict | null): Dict {
  assert.ok(result !== null, "expected a JSON-RPC response");
  return result;
}

function structured(result: Dict | null): Dict {
  const resp = response(result);
  assert.equal(resp.result.isError, false, JSON.stringify(resp.result));
  return resp.result.structuredContent;
}

function content(result: Dict | null): Dict {
  return JSON.parse(response(result).result.content[0].text);
}

async function callTool(srv: server.MCPServer, name: string, args: Dict = {}): Promise<Dict> {
  return response(
    await srv.handleRequest({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name, arguments: args },
    }),
  );
}

function writeJob(mgr: jobs.JobManager, meta: Dict, stdout = "", summary = ""): void {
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

async function waitFor(predicate: () => boolean, timeoutMs = 5000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.ok(predicate(), "timed out waiting for condition");
}

function initRepo(root: string, name = "repo"): string {
  const repo = path.join(root, name);
  fs.mkdirSync(repo, { recursive: true });
  const git = (...args: string[]) =>
    spawnSync("git", args, { cwd: repo, encoding: "utf8" });
  assert.equal(git("init").status, 0);
  assert.equal(git("config", "user.email", "test@example.com").status, 0);
  assert.equal(git("config", "user.name", "Tester").status, 0);
  fs.writeFileSync(path.join(repo, "app.txt"), "v1\n", "utf8");
  assert.equal(git("add", "app.txt").status, 0);
  assert.equal(git("commit", "-m", "init").status, 0);
  return repo;
}

function cleanup(...dirs: string[]): void {
  for (const dir of dirs) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
}

/** Run a bundled entrypoint with all stdio captured and hard-cleaned up. */
async function runEntrypoint(
  args: string[],
  stdin: string,
  env: Record<string, string | undefined> = {},
  timeoutMs = 20000,
): Promise<{ stdout: string; stderr: string; code: number | null }> {
  const saved: Record<string, string | undefined> = {};
  for (const key of Object.keys(env)) {
    saved[key] = process.env[key];
    if (env[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = env[key];
    }
  }
  try {
    return await new Promise((resolve, reject) => {
      const child = execFile(
        process.execPath,
        args,
        {
          timeout: timeoutMs,
          maxBuffer: 16 * 1024 * 1024,
          env: process.env,
          encoding: "utf8",
        },
        (error, stdout, stderr) => {
          if (error && (error as NodeJS.ErrnoException).code === "ETIMEDOUT") {
            reject(new Error(`entrypoint timed out: ${args.join(" ")}`));
            return;
          }
          resolve({ stdout, stderr, code: error ? (error.code as number) ?? null : 0 });
        },
      );
      child.stdin?.on("error", () => {
        // EPIPE is expected when the child exits before consuming stdin.
      });
      child.stdin?.end(stdin);
    });
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Command and validation
// ---------------------------------------------------------------------------

test("validate cwd blocks protected roots", () => {
  assert.throws(() => jobs.validateCwd("/"), /sensitive|root|refus/i);
  assert.throws(() => jobs.validateCwd(os.homedir()), /sensitive|root|refus/i);
});

test("infer mode defaults", () => {
  assert.equal(jobs.inferMode("explorer", null), "read_only");
  assert.equal(jobs.inferMode("reviewer", null), "read_only");
  assert.equal(jobs.inferMode("implementer", null), "workspace_write");
  assert.equal(jobs.inferMode("explorer", "workspace_write"), "workspace_write");
});

test("build cli command claude and codex", () => {
  const dir = tmp();
  try {
    const lastMsg = path.join(dir, "last.md");
    const [cCmd, cStdin] = jobs.buildCliCommand(
      "claude",
      "-leading dash prompt",
      dir,
      "read_only",
      lastMsg,
      "claude-sonnet",
      "sess-123",
    );
    assert.equal(cStdin, null);
    assert.ok(cCmd.includes("stream-json"));
    assert.ok(cCmd.includes("--verbose"));
    assert.notEqual(cCmd[cCmd.indexOf("--output-format") + 1], "json");
    assert.ok(!cCmd.includes("--restricted"));
    assert.ok(cCmd.includes("--resume"));
    assert.ok(cCmd.includes("sess-123"));
    assert.ok(cCmd.includes("--model"));
    assert.ok(cCmd.includes("--permission-mode"));
    assert.ok(cCmd.includes("--tools"));
    assert.equal(cCmd[cCmd.indexOf("--tools") + 1], "Read,Glob,Grep");
    assert.equal(cCmd[cCmd.indexOf("--allowedTools") + 1], "Read,Glob,Grep");
    assert.equal(
      cCmd[cCmd.indexOf("--disallowedTools") + 1],
      "Edit,Write,MultiEdit,NotebookEdit,Bash,WebFetch,WebSearch",
    );
    assert.ok(cCmd.some((arg) => arg.startsWith("Task:\n-")));

    const [cwCmd] = jobs.buildCliCommand("claude", "edit", dir, "workspace_write", lastMsg);
    assert.ok(cwCmd.includes("acceptEdits"));
    assert.ok(cwCmd.includes("--allowedTools"));
    assert.ok(cwCmd.includes("--disallowedTools"));

    const [xCmd, xStdin] = jobs.buildCliCommand("codex", "fix bug", dir, "workspace_write", lastMsg, null, null, false);
    assert.equal(xStdin, "fix bug");
    assert.deepEqual(xCmd.slice(0, 4), ["codex", "-a", "never", "exec"]);
    assert.ok(xCmd.includes("workspace-write"));
    assert.ok(xCmd.includes("--skip-git-repo-check"));
    assert.equal(xCmd[xCmd.length - 1], "-");

    const [xrCmd, xrStdin] = jobs.buildCliCommand(
      "codex",
      "follow up",
      dir,
      "workspace_write",
      lastMsg,
      null,
      "thread-999",
      true,
    );
    assert.equal(xrStdin, "follow up");
    assert.deepEqual(xrCmd.slice(0, 6), ["codex", "-a", "never", "exec", "resume", "thread-999"]);
    assert.ok(!xrCmd.includes("-C"));
  } finally {
    cleanup(dir);
  }
});

test("build dsh cli command modes, stdin, session, patches, and worktree", () => {
  const dir = tmp();
  const repo = initRepo(dir, "dsh-repo");
  const subdir = path.join(repo, "sub");
  fs.mkdirSync(subdir, { recursive: true });
  fs.writeFileSync(path.join(subdir, "app.txt"), "sub\n", "utf8");
  assert.equal(spawnSync("git", ["add", "sub"], { cwd: repo, encoding: "utf8" }).status, 0);
  assert.equal(
    spawnSync("git", ["commit", "-m", "sub"], { cwd: repo, encoding: "utf8" }).status,
    0,
  );
  const worktreeParent = tmp("geminiron-dsh-wt-");
  const worktreePath = path.join(worktreeParent, "wt");
  let created: ReturnType<typeof git_ops.createWorktree> | null = null;
  try {
    const bin = path.join(dir, "fake-dsh");
    fs.writeFileSync(bin, "#!/bin/sh\nexit 0\n", { mode: 0o755 });
    fs.chmodSync(bin, 0o755);
    const lastMsg = path.join(dir, "job", "last_message.md");
    fs.mkdirSync(path.dirname(lastMsg), { recursive: true });
    const env = {
      ...process.env,
      GEMINIRON_DSH_BIN: bin,
      GEMINIRON_DSH_PROFILE: "headless",
      GEMINIRON_DSH_PATCH: "/tmp/user-patch.yml",
    } as Record<string, string | undefined>;

    const [readCmd, readStdin] = jobs.buildCliCommand(
      "dsh",
      "-read prompt",
      repo,
      "read_only",
      lastMsg,
      null,
      null,
      true,
      null,
      env,
    );
    assert.equal(readStdin, "-read prompt");
    assert.equal(readCmd[0], bin);
    assert.deepEqual(readCmd.slice(1, 3), ["--profile", "headless"]);
    assert.equal(readCmd[readCmd.indexOf("--permission-mode") + 1], "read-only");
    assert.equal(readCmd[readCmd.indexOf("--approval-policy") + 1], "never");
    assert.ok(readCmd.includes("--json"));
    assert.equal(readCmd[readCmd.length - 1], "-");
    assert.ok(!readCmd.includes("--add-dir"));

    const [writeCmd, writeStdin] = jobs.buildCliCommand(
      "dsh",
      "edit",
      repo,
      "workspace_write",
      lastMsg,
      "magpie::deepseek-v4.1-flash",
      "session-123",
      true,
      null,
      env,
    );
    assert.equal(writeStdin, "edit");
    assert.equal(writeCmd[3], "--patch");
    const modelPatch = writeCmd[4];
    assert.equal(modelPatch, path.join(path.dirname(lastMsg), "dsh-model-patch.yml"));
    const patchText = fs.readFileSync(modelPatch, "utf8");
    assert.match(patchText, /provider: "magpie"/);
    assert.match(patchText, /model: "deepseek-v4\.1-flash"/);
    assert.ok(writeCmd.includes("/tmp/user-patch.yml"));
    assert.equal(writeCmd[writeCmd.indexOf("--permission-mode") + 1], "workspace-write");
    assert.equal(writeCmd[writeCmd.indexOf("--session-id") + 1], "session-123");

    const [plainModelCmd] = jobs.buildCliCommand(
      "dsh",
      "edit",
      repo,
      "read_only",
      path.join(dir, "job2", "last_message.md"),
      "deepseek-v4.1-flash",
      null,
      true,
      null,
      { ...env, GEMINIRON_DSH_PATCH: "" },
    );
    const plainPatch = fs.readFileSync(plainModelCmd[4], "utf8");
    assert.match(plainPatch, /model: "deepseek-v4\.1-flash"/);
    assert.ok(!plainPatch.includes("provider:"));

    created = git_ops.createWorktree(subdir, worktreePath, `geminiron/dsh-${Date.now()}`);
    const [wtCmd] = jobs.buildCliCommand(
      "dsh",
      "edit",
      created.effective_cwd,
      "workspace_write",
      lastMsg,
      null,
      null,
      true,
      created.worktree_root,
      { ...env, GEMINIRON_DSH_PATCH: "" },
    );
    const common = dsh.resolveGitCommonDir(created.effective_cwd);
    assert.ok(common);
    const addDirs: string[] = [];
    for (let index = 0; index < wtCmd.length; index += 1) {
      if (wtCmd[index] === "--add-dir") {
        addDirs.push(wtCmd[index + 1]);
      }
    }
    assert.ok(addDirs.includes(fs.realpathSync(common as string)));
    assert.ok(addDirs.includes(fs.realpathSync(created.worktree_root)));
  } finally {
    if (created) {
      git_ops.removeWorktree(created.repo_root, created.worktree_root, created.branch);
    }
    cleanup(dir, worktreeParent);
  }
});

test("dsh model patch preserves a bare model provider", () => {
  const patch = dsh.buildDshModelPatch("deepseek-v4.1-flash");
  assert.ok(patch);
  assert.match(patch, /^- id: agent-default-model/m);
  assert.match(patch, /  config:/);
  assert.match(patch, /    model: "deepseek-v4\.1-flash"/);
  assert.ok(!patch.includes("provider"));
});

test("dsh model patch quotes provider and model safely", () => {
  const patch = dsh.buildDshModelPatch('magpie::deepseek-"quoted"');
  assert.ok(patch);
  assert.match(patch, /provider: "magpie"/);
  assert.match(patch, /model: "deepseek-\\"quoted\\""/);
});

test("dispatch_task schema defaults to dsh and requires only prompt and cwd", () => {
  const tool = server.TOOL_DEFINITIONS.find((item) => item.name === "dispatch_task");
  assert.ok(tool);
  const schema = tool.inputSchema;
  assert.deepEqual(schema.properties.executor.enum, ["dsh", "claude", "codex"]);
  assert.equal(schema.properties.executor.default, "dsh");
  assert.deepEqual(schema.required, ["prompt", "cwd"]);
  assert.match(tool.description, /DeepSeek Harness/);
  assert.match(tool.description, /Claude Code/);
  assert.match(tool.description, /Codex CLI/);
});

test("omitted executor dispatches dsh and resumes with dsh", async () => {
  const stateDir = tmp();
  const projectDir = tmp();
  const binDir = tmp();
  const bin = path.join(binDir, "dsh");
  fs.writeFileSync(bin, "#!/bin/sh\necho 'dsh 0.2.2-rc.5'\nexit 0\n", { mode: 0o755 });
  fs.chmodSync(bin, 0o755);
  try {
    const manager = new jobs.JobManager(stateDir, {
      env: { PATH: binDir, HOME: binDir, GEMINIRON_DSH_BIN: bin },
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
      env: { PATH: binDir, HOME: binDir, GEMINIRON_DSH_BIN: "" },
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
      env: { PATH: [binDir, "/bin", "/usr/bin"].join(path.delimiter), HOME: binDir, GEMINIRON_DSH_BIN: bin },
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
      env: { PATH: [binDir, "/bin", "/usr/bin"].join(path.delimiter), HOME: binDir, GEMINIRON_DSH_BIN: bin },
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
      env: { PATH: [binDir, "/bin", "/usr/bin"].join(path.delimiter), HOME: binDir, GEMINIRON_DSH_BIN: bin },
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
      env: { PATH: [binDir, "/bin", "/usr/bin"].join(path.delimiter), HOME: binDir, GEMINIRON_DSH_BIN: bin },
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
      env: { PATH: [binDir, "/bin", "/usr/bin"].join(path.delimiter), HOME: binDir, GEMINIRON_DSH_BIN: bin },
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

test("strict missing dsh error is not silently replaced by another executor", () => {
  const stateDir = tmp();
  const projectDir = tmp();
  const binDir = tmp();
  try {
    const manager = new jobs.JobManager(stateDir, {
      env: {
        PATH: binDir,
        HOME: binDir,
        GEMINIRON_DSH_BIN: path.join(binDir, "missing-dsh"),
      },
    });
    assert.throws(
      () => manager.dispatchTask({ prompt: "x", cwd: projectDir }),
      /DeepSeek Harness|`dsh` CLI was not found/,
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

test("granularity defaults to balanced", () => {
  const stateDir = tmp();
  const pluginDir = tmp();
  try {
    assert.equal(granularity(stateDir, pluginDir, {}), "balanced");
  } finally {
    cleanup(stateDir, pluginDir);
  }
});

test("granularity environment override wins over config", () => {
  const stateDir = tmp();
  const pluginDir = tmp();
  try {
    writeFile(path.join(stateDir, "config.json"), JSON.stringify({ delegation_granularity: "fine" }));
    assert.equal(granularity(stateDir, pluginDir, { GEMINIRON_GRANULARITY: "coarse" }), "coarse");
  } finally {
    cleanup(stateDir, pluginDir);
  }
});

test("granularity plugin and state config precedence", () => {
  const stateDir = tmp();
  const pluginDir = tmp();
  try {
    writeFile(path.join(pluginDir, "config.json"), JSON.stringify({ delegation_granularity: "coarse" }));
    writeFile(path.join(stateDir, "config.json"), JSON.stringify({ delegation_granularity: "fine" }));
    // The persisted user choice always beats the shipped plugin default.
    assert.equal(granularity(stateDir, pluginDir, {}), "fine");
    fs.rmSync(path.join(stateDir, "config.json"));
    assert.equal(granularity(stateDir, pluginDir, {}), "coarse");
  } finally {
    cleanup(stateDir, pluginDir);
  }
});

test("granularity invalid values fall back to balanced", () => {
  const stateDir = tmp();
  const pluginDir = tmp();
  try {
    assert.equal(granularity(stateDir, pluginDir, { GEMINIRON_GRANULARITY: "maximum" }), "balanced");
    writeFile(path.join(stateDir, "config.json"), JSON.stringify({ delegation_granularity: "unbounded" }));
    assert.equal(granularity(stateDir, pluginDir, {}), "balanced");
  } finally {
    cleanup(stateDir, pluginDir);
  }
});

test("dashboard payload exposes granularity", () => {
  const stateDir = tmp();
  const pluginDir = tmp();
  try {
    const manager = new jobs.JobManager(stateDir, {
      pluginRoot: pluginDir,
      env: { GEMINIRON_GRANULARITY: "fine" },
    });
    const state = manager.getDashboardState();
    assert.equal(state.delegation_granularity, "fine");
  } finally {
    cleanup(stateDir, pluginDir);
  }
});

test("set granularity action persists and refreshes dashboard", async () => {
  const stateDir = tmp();
  const projectDir = tmp();
  const pluginDir = tmp();
  try {
    writeFile(
      path.join(stateDir, "config.json"),
      JSON.stringify({ cockpit_api: { enabled: false }, keep_me: 42 }),
    );
    const manager = new jobs.JobManager(stateDir, {
      pluginRoot: pluginDir,
      env: {},
      buildCliCommand: () => sleepCommand(0.02),
    });
    const srv = new server.MCPServer(manager);
    const job = dispatch(manager, projectDir, { batchId: "batch-gran" });
    await manager.waitOrPoll([job.job_id], 5);
    const resp = response(
      await callTool(srv, "app_job_action", {
        action: "set_granularity",
        granularity: "fine",
        surface: "side_panel",
        batch_id: "batch-gran",
      }),
    );
    assert.equal(resp.result.isError, false);
    const structuredState = resp.result.structuredContent;
    assert.equal(structuredState.delegation_granularity, "fine");
    assert.equal(structuredState.surface, "side_panel");
    assert.equal(structuredState.focus_batch_id, "batch-gran");
    const summary = JSON.parse(resp.result.content[0].text);
    assert.equal(summary.action, "set_granularity");
    assert.equal(summary.granularity, "fine");
    const config = JSON.parse(fs.readFileSync(path.join(stateDir, "config.json"), "utf8"));
    assert.equal(config.delegation_granularity, "fine");
    assert.deepEqual(config.cockpit_api, { enabled: false });
    assert.equal(config.keep_me, 42);

    const invalid = response(
      await callTool(srv, "app_job_action", {
        action: "set_granularity",
        granularity: "maximum",
      }),
    );
    assert.equal(invalid.result.isError, true);
    assert.match(invalid.result.content[0].text, /Invalid granularity/);
  } finally {
    cleanup(stateDir, projectDir, pluginDir);
  }
});

test("get cockpit state action returns unified payload", async () => {
  const stateDir = tmp();
  const projectDir = tmp();
  try {
    const manager = new jobs.JobManager(stateDir, { buildCliCommand: () => sleepCommand(0.02) });
    const srv = new server.MCPServer(manager);
    const job = dispatch(manager, projectDir, {
      taskTitle: "Cockpit job",
      batchId: "batch-cockpit",
      phase: "execute",
    });
    await manager.waitOrPoll([job.job_id], 5);
    const resp = response(
      await callTool(srv, "app_job_action", {
        action: "get_cockpit_state",
        project_root: projectDir,
        batch_id: "batch-cockpit",
        window: "since_reset",
        surface: "side_panel",
      }),
    );
    assert.equal(resp.result.isError, false);
    const state = resp.result.structuredContent;
    for (const key of [
      "generated_at",
      "project_root",
      "project_name",
      "capabilities",
      "delegation_granularity",
      "priority_state",
      "pulse",
      "topology",
      "context",
      "dashboard",
    ]) {
      assert.ok(key in state, `missing ${key}`);
    }
    assert.equal(state.dashboard.focus_batch_id, "batch-cockpit");
    assert.equal(state.priority_state, "done");
    assert.equal(state.topology.nodes[0].id, "brain");
    assert.ok(state.topology.nodes.some((node: Dict) => node.id === job.job_id));
    for (const key of [
      "conversations",
      "alerts",
      "details",
      "turns",
      "turn_summary",
      "usage_5h",
      "usage_since_reset",
      "usage_windows",
      "usage_window",
      "usage_window_label",
      "settings",
    ]) {
      assert.ok(key in state.context, `missing context.${key}`);
    }
    assert.deepEqual(Object.keys(state.context.usage_windows).sort(), [
      "5h",
      "7d",
      "all",
      "since_reset",
      "today",
    ]);
    const summary = JSON.parse(resp.result.content[0].text);
    assert.deepEqual(summary, {
      ok: true,
      priority_state: "done",
      jobs: 1,
    });
  } finally {
    cleanup(stateDir, projectDir);
  }
});

test("app context monitor action refreshes and saves settings in the unified payload", async () => {
  const stateDir = tmp();
  const configDir = tmp();
  const antigravityDir = tmp();
  try {
    const conversationId = "conv-unified";
    const transcript = path.join(
      antigravityDir,
      "brain",
      conversationId,
      ".system_generated",
      "logs",
      "transcript.jsonl",
    );
    writeFile(
      transcript,
      jsonl(
        {
          step_index: 1,
          source: "MODEL",
          type: "PLANNER_RESPONSE",
          status: "DONE",
          created_at: "2026-11-29T03:00:00.000Z",
          model: "gemini-4-hydrogen-tiered-high",
          input_tokens: 1000,
          cache_read_tokens: 9000,
          output_tokens: 200,
          content: "Unified side panel.",
        },
      ) + "\n",
    );
    const manager = new jobs.JobManager(stateDir, {
      pluginRoot: configDir,
      env: { ANTIGRAVITY_DIR: antigravityDir },
    });
    const monitor = new ContextMonitor({
      stateDir,
      antigravityDir,
      pluginsDir: configDir,
    });
    const srv = new server.MCPServer(manager, monitor);
    const refresh = response(
      await callTool(srv, "app_context_monitor_action", {
        action: "refresh",
        conversation_id: conversationId,
        window: "today",
      }),
    );
    assert.equal(refresh.result.isError, false);
    const refreshState = refresh.result.structuredContent;
    assert.equal(refreshState.surface, "context_monitor");
    assert.equal(refreshState.active_conversation_id, conversationId);
    assert.equal(refreshState.window, "today");
    assert.equal(refreshState.conversations[0].id, conversationId);
    assert.equal(refreshState.context.details.mcp_tools.total_count, 0);
    assert.ok(Array.isArray(refreshState.context.turns));
    assert.deepEqual(Object.keys(refreshState.usage).sort(), [
      "executors",
      "gemini",
    ]);
    assert.equal(refreshState.alerts.length, 0);

    const cockpitResp = response(
      await callTool(srv, "app_job_action", {
        action: "get_cockpit_state",
        conversation_id: conversationId,
        window: "today",
      }),
    );
    assert.equal(cockpitResp.result.isError, false);
    assert.deepEqual(Object.keys(cockpitResp.result.structuredContent.context.usage_windows).sort(), [
      "5h",
      "7d",
      "all",
      "since_reset",
      "today",
    ]);

    const update = response(
      await callTool(srv, "app_context_monitor_action", {
        action: "update_settings",
        settings: {
          context_warn_pct: 65,
          ttl_warning_minutes: 3,
          strict_delegate: false,
          poll_guard_enabled: false,
        },
        conversation_id: conversationId,
        window: "7d",
      }),
    );
    assert.equal(update.result.isError, false);
    const updateState = update.result.structuredContent;
    assert.equal(updateState.settings.context_warn_pct, 65);
    assert.equal(updateState.settings.ttl_warning_minutes, 3);
    assert.equal(updateState.settings.strict_delegate, false);
    assert.equal(updateState.settings.poll_guard_enabled, false);
    assert.equal(updateState.window, "7d");
    const persisted = JSON.parse(
      fs.readFileSync(path.join(stateDir, "config.json"), "utf8"),
    );
    assert.equal(persisted.context_warn_pct, 65);
    assert.equal(persisted.strict_delegate, false);
    assert.equal(
      fs.existsSync(path.join(stateDir, "monitor_settings.json")),
      false,
      "legacy split-brain settings file is retired",
    );
  } finally {
    cleanup(stateDir, configDir, antigravityDir);
  }
});

// ---------------------------------------------------------------------------
// Stream parser
// ---------------------------------------------------------------------------

test("iso timestamps and tool use target labels", () => {
  const raw = jsonl(
    { type: "system", subtype: "init", session_id: "timed-1", timestamp: "2026-11-25T05:07:10Z", model: "sonnet" },
    {
      type: "assistant",
      timestamp: "2026-11-25T05:07:11.500Z",
      message: {
        content: [
          { type: "tool_use", id: "bash-1", name: "Bash", input: { command: "/bin/zsh -lc 'pytest -q'" } },
          { type: "tool_use", id: "read-1", name: "Read", input: { file_path: "src/jobs.ts" } },
          { type: "tool_use", id: "grep-1", name: "Grep", input: { pattern: "dispatch_task" } },
        ],
      },
    },
  );
  const snapshot = stream_parser.parseText(raw);
  const systemStep = snapshot.steps[0];
  const toolSteps = snapshot.steps.filter((step) => step.kind === "tool_use");
  const [bashStep, readStep, grepStep] = toolSteps;
  assert.equal(systemStep.timestamp, 1795583230.0);
  assert.equal(bashStep.timestamp, 1795583231.5);
  assert.equal(bashStep.label, "Tool: Bash (pytest -q)");
  assert.ok(!bashStep.label.includes("/bin/zsh -lc"));
  assert.equal(readStep.label, "Tool: Read (src/jobs.ts)");
  assert.equal(grepStep.label, "Tool: Grep (dispatch_task)");
});

test("claude stream json steps and tool status", () => {
  const raw = jsonl(
    { type: "system", subtype: "init", session_id: "claude-1", model: "sonnet" },
    {
      type: "assistant",
      message: {
        content: [
          { type: "thinking", thinking: "Need to inspect files" },
          { type: "tool_use", id: "tool-1", name: "Read", input: { file_path: "/tmp/a.ts" } },
          { type: "tool_use", id: "tool-2", name: "Bash", input: { command: "false" } },
          { type: "text", text: "Checking now" },
        ],
      },
    },
    {
      type: "user",
      message: {
        content: [
          { type: "tool_result", tool_use_id: "tool-1", content: "file contents" },
          { type: "tool_result", tool_use_id: "tool-2", content: "command failed", is_error: true },
        ],
      },
    },
    { type: "result", subtype: "success", session_id: "claude-1", result: "All done." },
  );
  const snapshot = stream_parser.parseText(raw);
  assert.equal(snapshot.session_id, "claude-1");
  assert.equal(snapshot.last_event, "result");
  assert.equal(snapshot.last_text, "All done.");
  assert.equal(snapshot.is_error, false);
  const kinds = snapshot.steps.map((step) => step.kind);
  assert.ok(kinds.includes("thinking"));
  assert.ok(kinds.includes("tool_use"));
  assert.ok(kinds.includes("result"));
  const tools = snapshot.steps.filter((step) => step.kind === "tool_use");
  assert.equal(tools[0].status, "completed");
  assert.equal(tools[1].status, "failed");
  assert.ok(tools[0].detail.includes("file contents"));
  assert.equal(snapshot.steps_total, snapshot.steps.length);
  assert.ok(snapshot.steps.every((step) => step.detail.length <= 240));
});

test("claude error result and single json fallback", () => {
  const failed = stream_parser.parseText(
    jsonl(
      { type: "system", subtype: "init", session_id: "err-1" },
      { type: "result", subtype: "error_during_execution", error: "boom", is_error: true },
    ),
  );
  assert.equal(failed.is_error, true);
  assert.equal(failed.steps[failed.steps.length - 1].status, "failed");

  const dir = tmp();
  try {
    const stdout = path.join(dir, "stdout.log");
    const lastMsg = path.join(dir, "last.md");
    writeFile(stdout, JSON.stringify({ session_id: "legacy-1", result: "Legacy JSON summary" }));
    let [sessionId, summary] = jobs.extractClaudeResult(stdout, lastMsg);
    assert.equal(sessionId, "legacy-1");
    assert.equal(summary, "Legacy JSON summary");
    assert.equal(fs.readFileSync(lastMsg, "utf8"), "Legacy JSON summary");

    writeFile(
      stdout,
      jsonl(
        { type: "system", subtype: "init", session_id: "stream-1" },
        { type: "result", result: "Streamed summary", session_id: "stream-1" },
      ),
    );
    [sessionId, summary] = jobs.extractClaudeResult(stdout, lastMsg);
    assert.equal(sessionId, "stream-1");
    assert.equal(summary, "Streamed summary");
  } finally {
    cleanup(dir);
  }
});

test("codex jsonl dedupes items and unwraps commands", () => {
  const raw = jsonl(
    { type: "thread.started", thread_id: "thread-1" },
    { type: "turn.started" },
    { type: "item.started", item: { id: "r1", type: "reasoning", text: "inspecting" } },
    { type: "item.completed", item: { id: "r1", type: "reasoning", text: "inspecting" } },
    {
      type: "item.started",
      item: { id: "c1", type: "command_execution", command: "/bin/zsh -lc 'pytest -q'", status: "in_progress" },
    },
    {
      type: "item.completed",
      item: { id: "c1", type: "command_execution", command: "/bin/zsh -lc 'pytest -q'", status: "completed", exit_code: 0 },
    },
    { type: "item.started", item: { id: "f1", type: "file_change", changes: [{ path: "a.ts", kind: "update" }] } },
    { type: "item.completed", item: { id: "f1", type: "file_change", changes: [{ path: "a.ts", kind: "update" }] } },
    {
      type: "item.started",
      item: { id: "m1", type: "mcp_tool_call", server: "ctx", tool: "search", arguments: { q: "x" } },
    },
    {
      type: "item.completed",
      item: { id: "m1", type: "mcp_tool_call", server: "ctx", tool: "search", arguments: { q: "x" } },
    },
    { type: "item.completed", item: { id: "a1", type: "agent_message", text: "Finished." } },
    { type: "turn.completed" },
  );
  const snapshot = stream_parser.parseText(raw);
  assert.equal(snapshot.session_id, "thread-1");
  assert.equal(snapshot.last_event, "turn.completed");
  assert.equal(snapshot.last_text, "Finished.");
  assert.equal(snapshot.is_error, false);
  const kinds = snapshot.steps.map((step) => step.kind);
  assert.equal(kinds.filter((kind) => kind === "reasoning").length, 1);
  assert.equal(kinds.filter((kind) => kind === "command_execution").length, 1);
  assert.equal(kinds.filter((kind) => kind === "file_change").length, 1);
  assert.equal(kinds.filter((kind) => kind === "mcp_tool_call").length, 1);
  const command = snapshot.steps.find((step) => step.kind === "command_execution")!;
  assert.equal(command.status, "completed");
  assert.ok(command.detail.startsWith("pytest -q"));
  assert.ok(!command.detail.includes("/bin/zsh -lc"));
  assert.equal(snapshot.current_step, "Turn completed");
});

test("codex failures and bounded steps", () => {
  const events: Dict[] = [{ type: "thread.started", thread_id: "thread-err" }];
  for (let index = 0; index < 60; index += 1) {
    events.push({ type: "item.completed", item: { id: `r${index}`, type: "reasoning", text: "x".repeat(400) } });
  }
  events.push({
    type: "item.completed",
    item: { id: "cmd-fail", type: "command_execution", command: "/bin/zsh -lc 'false'", status: "completed", exit_code: 1 },
  });
  events.push({ type: "turn.failed", error: { message: "crashed" } });
  const snapshot = stream_parser.parseText(jsonl(...events));
  assert.equal(snapshot.steps.length, 40);
  assert.ok(snapshot.steps_total > 40);
  assert.equal(snapshot.is_error, true);
  assert.equal(snapshot.steps[snapshot.steps.length - 1].status, "failed");
  assert.ok(snapshot.steps.every((step) => step.detail.length <= 240));
  const failedCommand = snapshot.steps.find((step) => step.kind === "command_execution")!;
  assert.equal(failedCommand.status, "failed");
});

test("summarize activity maps stages labels and progress", () => {
  const systemStep = { kind: "system", label: "Session initialized", status: "completed" };
  const thinkingStep = { kind: "thinking", label: "Thinking", status: "completed" };
  const readStep = { kind: "tool_use", label: "Tool: Read (src/jobs.ts)", status: "in_progress" };
  const verifyStep = {
    kind: "tool_use",
    label: "Tool: Bash (npm test)",
    detail: "npm test",
    status: "in_progress",
  };
  const workStep = { kind: "file_change", label: "File change", detail: "update src/jobs.ts" };
  const summarize = (status: string, steps: Dict[]) => stream_parser.summarizeActivity(status, steps);
  assert.deepEqual(summarize("running", []), {
    stage: "preparing",
    activity_label: "准备环境中…",
    stage_progress: 1,
  });
  assert.deepEqual(summarize("running", [systemStep]), {
    stage: "preparing",
    activity_label: "准备环境中…",
    stage_progress: 1,
  });
  assert.deepEqual(summarize("running", [systemStep, thinkingStep]), {
    stage: "thinking",
    activity_label: "梳理方案与代码…",
    stage_progress: 2,
  });
  assert.deepEqual(summarize("running", [systemStep, readStep]), {
    stage: "thinking",
    activity_label: "梳理方案与代码…",
    stage_progress: 2,
  });
  assert.deepEqual(summarize("running", [systemStep, workStep]), {
    stage: "working",
    activity_label: "编写实现中…",
    stage_progress: 2,
  });
  assert.deepEqual(summarize("running", [systemStep, verifyStep]), {
    stage: "verifying",
    activity_label: "验证检查中…",
    stage_progress: 3,
  });
  assert.deepEqual(summarize("completed", [systemStep, workStep]), {
    stage: "done",
    activity_label: "已完成",
    stage_progress: 4,
  });
  assert.deepEqual(summarize("failed", [systemStep, readStep]), {
    stage: "blocked",
    activity_label: "遇到阻塞",
    stage_progress: 2,
  });
  assert.deepEqual(summarize("timed_out", [systemStep, verifyStep]), {
    stage: "blocked",
    activity_label: "执行超时",
    stage_progress: 3,
  });
  assert.deepEqual(summarize("canceled", []), {
    stage: "blocked",
    activity_label: "已取消",
    stage_progress: 1,
  });
  assert.deepEqual(summarize("interrupted", [workStep]), {
    stage: "blocked",
    activity_label: "已中断",
    stage_progress: 2,
  });
});

// ---------------------------------------------------------------------------
// Model resolution and orb state
// ---------------------------------------------------------------------------

test("normalize model name strips prefix and suffix", () => {
  assert.equal(stream_parser.normalizeModelName("auto/deepseek-v4.1-flash[1m]"), "deepseek-v4.1-flash");
  assert.equal(stream_parser.normalizeModelName("group/claude-sonnet[1M]"), "claude-sonnet");
  assert.equal(stream_parser.normalizeModelName("claude-opus-4"), "claude-opus-4");
  assert.equal(stream_parser.normalizeModelName(null), null);
  assert.equal(stream_parser.normalizeModelName("   "), null);
});

test("extract model prefers init and reads bounded prefix", () => {
  const dir = tmp();
  try {
    const stdout = path.join(dir, "stdout.log");
    writeFile(
      stdout,
      jsonl(
        { type: "system", subtype: "init", model: "auto/deepseek-v4.1-flash[1m]" },
        { type: "assistant", message: { model: "group/claude-x[1M]", content: [] } },
      ),
    );
    assert.equal(stream_parser.extractModel(stdout, "claude"), "deepseek-v4.1-flash");

    const assistantOnly = path.join(dir, "assistant.log");
    writeFile(assistantOnly, jsonl({ type: "assistant", message: { model: "group/gpt-5-codex[1M]" } }));
    assert.equal(stream_parser.extractModel(assistantOnly, "codex"), "gpt-5-codex");

    const late = path.join(dir, "late.log");
    writeFile(
      late,
      "x".repeat(stream_parser.MODEL_SCAN_BYTES + 10) +
        "\n" +
        JSON.stringify({ type: "system", subtype: "init", model: "late-model" }),
    );
    assert.equal(stream_parser.extractModel(late, "claude"), null);
  } finally {
    cleanup(dir);
  }
});

test("vendor and model provider", () => {
  assert.equal(jobs.vendor("claude"), "anthropic");
  assert.equal(jobs.vendor("codex"), "openai");
  assert.equal(jobs.vendor("agy"), "google");
  assert.equal(jobs.vendor("gemini"), "google");
  assert.equal(jobs.vendor("other-cli"), "other");
  assert.equal(jobs.modelProvider("deepseek-v4.1-flash", "anthropic"), "deepseek");
  assert.equal(jobs.modelProvider("claude-opus-4", "anthropic"), "anthropic");
  assert.equal(jobs.modelProvider("gpt-5-codex", "openai"), "openai");
  assert.equal(jobs.modelProvider("o3-mini", "openai"), "openai");
  assert.equal(jobs.modelProvider("gemini-2.5-pro", "google"), "google");
  assert.equal(jobs.modelProvider(null, "other"), "other");
});

test("orb state transitions", () => {
  assert.equal(jobs._orb_state("queued"), "queued");
  assert.equal(jobs._orb_state("pending"), "queued");
  assert.equal(jobs._orb_state("starting"), "queued");
  assert.equal(jobs._orb_state("running", "warn"), "slow_warn");
  assert.equal(jobs._orb_state("running", "stalled"), "stalled");
  assert.equal(jobs._orb_state("running", null, "thinking"), "thinking");
  assert.equal(jobs._orb_state("running", null, null, "explore"), "thinking");
  assert.equal(jobs._orb_state("running", null, null, null, "explorer"), "thinking");
  assert.equal(jobs._orb_state("running", null, null, "verify"), "verifying");
  assert.equal(jobs._orb_state("running", null, null, null, "reviewer"), "verifying");
  assert.equal(jobs._orb_state("running", null, null, null, "tester"), "verifying");
  assert.equal(jobs._orb_state("running", null, null, null, "implementer"), "executing");
  assert.equal(jobs._orb_state("completed"), "completed");
  for (const terminal of ["failed", "timed_out", "interrupted", "canceled"]) {
    assert.equal(jobs._orb_state(terminal), "failed");
  }
});

test("orb status text", () => {
  assert.equal(jobs._orb_status_text("queued"), "Queued");
  assert.equal(jobs._orb_status_text("thinking"), "Reasoning...");
  assert.equal(jobs._orb_status_text("thinking", null, null, "searching"), "Searching...");
  assert.equal(jobs._orb_status_text("executing"), "Editing...");
  assert.equal(jobs._orb_status_text("verifying"), "Verifying...");
  assert.equal(jobs._orb_status_text("slow_warn", null, 240), "Slow · 4m");
  assert.equal(jobs._orb_status_text("stalled", null, 960), "Stalled · 16m");
  assert.equal(jobs._orb_status_text("completed"), "Done");
  assert.equal(jobs._orb_status_text("failed", "timed_out"), "Timed Out");
  assert.equal(jobs._orb_status_text("failed", "canceled"), "Canceled");
  assert.equal(jobs._orb_status_text("failed", "failed"), "Failed");
});

test("dashboard payload exposes resolved model and orb state", () => {
  const stateDir = tmp();
  try {
    const manager = new jobs.JobManager(stateDir);
    const jobId = "claude-model";
    const jobDir = path.join(manager.jobsDir, jobId);
    fs.mkdirSync(jobDir, { recursive: true });
    const now = Date.now() / 1000;
    const stdoutPath = path.join(jobDir, "stdout.log");
    writeFile(
      stdoutPath,
      jsonl(
        { type: "system", subtype: "init", model: "auto/deepseek-v4.1-flash[1m]" },
        {
          type: "assistant",
          timestamp: now,
          message: { content: [{ type: "thinking", thinking: "plan" }] },
        },
      ),
    );
    manager._save_meta({
      job_id: jobId,
      executor: "claude",
      role: "explorer",
      mode: "read_only",
      phase: "explore",
      status: "running",
      created_at: now - 30,
      finished_at: null,
      exit_code: null,
      session_id: null,
      effective_cwd: stateDir,
      stdout_path: stdoutPath,
      stderr_path: path.join(jobDir, "stderr.log"),
      last_msg_path: path.join(jobDir, "last_message.md"),
    });
    const job = manager._dashboard_job(manager.load_meta(jobId));
    assert.equal(job.vendor, "anthropic");
    assert.equal(job.resolved_model, "deepseek-v4.1-flash");
    assert.equal(job.model_provider, "deepseek");
    assert.equal(job.orb_state, "thinking");
    assert.ok(["Searching...", "Reasoning..."].includes(job.orb_status_text));

    const doneMeta = manager.load_meta(jobId);
    doneMeta.status = "completed";
    doneMeta.finished_at = now;
    manager._save_meta(doneMeta);
    const doneJob = manager._dashboard_job(manager.load_meta(jobId));
    assert.equal(doneJob.orb_state, "completed");
    assert.equal(doneJob.orb_status_text, "Done");
  } finally {
    cleanup(stateDir);
  }
});

// ---------------------------------------------------------------------------
// MCP protocol and async jobs
// ---------------------------------------------------------------------------

test("mcp handshake and tools list", async () => {
  const stateDir = tmp();
  try {
    const srv = new server.MCPServer(new jobs.JobManager(stateDir));
    const initResp = response(
      await srv.handleRequest({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: { protocolVersion: "2025-03-26" },
      }),
    );
    assert.equal(initResp.result.protocolVersion, "2025-03-26");
    assert.deepEqual(initResp.result.capabilities, { tools: {}, resources: {} });
    assert.deepEqual(initResp.result.serverInfo, { name: "geminiron", version: "0.2.0" });

    assert.equal(
      await srv.handleRequest({ jsonrpc: "2.0", method: "notifications/initialized" }),
      null,
    );

    const listResp = response(
      await srv.handleRequest({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }),
    );
    const tools: Dict[] = listResp.result.tools;
    const toolsByName = Object.fromEntries(tools.map((tool) => [tool.name, tool]));
    assert.deepEqual(Object.keys(toolsByName).sort(), [
      "app_context_monitor_action",
      "app_get_dashboard_state",
      "app_job_action",
      "app_trajectory_action",
      "dispatch_task",
      "get_task_details",
      "manage_job",
      "merge_worktree",
      "open_dashboard",
      "open_side_panel",
      "resume_task",
      "wait_or_poll",
    ]);
    assert.ok(!("open_context_monitor" in toolsByName));
    assert.deepEqual(toolsByName.open_dashboard._meta, {
      ui: { resourceUri: server.DASHBOARD_URI },
    });
    assert.ok(!("entrypoints" in toolsByName.open_dashboard._meta.ui));
    assert.ok(!("com.google.antigravity/ui" in toolsByName.open_dashboard._meta));
    const sideMeta = toolsByName.open_side_panel._meta;
    assert.equal(sideMeta.ui.resourceUri, server.SIDE_PANEL_URI);
    assert.deepEqual(sideMeta["com.google.antigravity/ui"].entrypoints, [
      { type: "aux_pane", title: "Agent Flow" },
    ]);
    assert.deepEqual(toolsByName.open_side_panel.inputSchema.required ?? [], []);
    assert.deepEqual(toolsByName.app_get_dashboard_state._meta, {
      ui: { visibility: ["model", "app"] },
    });
    assert.deepEqual(toolsByName.app_job_action._meta, {
      ui: { visibility: ["model", "app"] },
    });
    assert.deepEqual(toolsByName.app_context_monitor_action._meta, {
      ui: { visibility: ["model", "app"] },
    });
    assert.ok(
      !("com.google.antigravity/ui" in toolsByName.app_context_monitor_action._meta),
    );
    assert.ok(!("entrypoints" in toolsByName.app_context_monitor_action._meta.ui));
    assert.ok(!("resourceUri" in toolsByName.app_context_monitor_action._meta.ui));
    const dispatchProps = toolsByName.dispatch_task.inputSchema.properties;
    for (const key of ["task_title", "batch_id", "phase", "depends_on", "assignment_reason"]) {
      assert.ok(key in dispatchProps);
    }
    for (const toolName of ["dispatch_task", "resume_task"]) {
      const properties = toolsByName[toolName].inputSchema.properties;
      assert.equal(properties.idle_timeout_sec.type, "integer");
      assert.equal(properties.idle_timeout_sec.default, 1080);
      assert.equal(properties.idle_timeout_sec.minimum, 0);
      assert.equal(properties.idle_timeout_sec.maximum, 7200);
      assert.equal(properties.timeout_sec.default, 14400);
      assert.equal(properties.timeout_sec.minimum, 30);
      assert.equal(properties.timeout_sec.maximum, 86400);
    }
  } finally {
    cleanup(stateDir);
  }
});

test("initialize defaults and unknown method errors", async () => {
  const stateDir = tmp();
  try {
    const srv = new server.MCPServer(new jobs.JobManager(stateDir));
    const initResp = response(await srv.handleRequest({ jsonrpc: "2.0", id: 1, method: "initialize" }));
    assert.equal(initResp.result.protocolVersion, "2024-11-05");
    const ping = response(await srv.handleRequest({ jsonrpc: "2.0", id: 2, method: "ping" }));
    assert.deepEqual(ping.result, {});
    const prompts = response(await srv.handleRequest({ jsonrpc: "2.0", id: 3, method: "prompts/list" }));
    assert.deepEqual(prompts.result, { prompts: [] });
    const unknown = response(await srv.handleRequest({ jsonrpc: "2.0", id: 4, method: "nope" }));
    assert.equal(unknown.error.code, -32601);
    const toolError = response(
      await srv.handleRequest({
        jsonrpc: "2.0",
        id: 5,
        method: "tools/call",
        params: { name: "missing_tool", arguments: {} },
      }),
    );
    assert.equal(toolError.result.isError, true);
    assert.match(toolError.result.content[0].text, /^Tool error: /);
  } finally {
    cleanup(stateDir);
  }
});

test("resources list and read", async () => {
  const stateDir = tmp();
  const uiDir = tmp();
  try {
    const htmlPath = path.join(uiDir, "dashboard.html");
    writeFile(htmlPath, "<html>dashboard bundle</html>");
    const srv = new server.MCPServer(new jobs.JobManager(stateDir));
    const listResp = response(await srv.handleRequest({ jsonrpc: "2.0", id: 1, method: "resources/list" }));
    const resource = listResp.result.resources[0];
    assert.equal(resource.uri, server.DASHBOARD_URI);
    assert.equal(resource.name, "Agent Flow");
    assert.equal(resource.mimeType, "text/html;profile=mcp-app");
    assert.deepEqual(resource._meta, { ui: { prefersBorder: false } });
    assert.deepEqual(
      listResp.result.resources.map((item: Dict) => item.uri),
      [server.DASHBOARD_URI, server.SIDE_PANEL_URI],
    );

    const readResp = await withEnvAsync({ GEMINIRON_DASHBOARD_HTML: htmlPath }, () =>
      srv.handleRequest({
        jsonrpc: "2.0",
        id: 2,
        method: "resources/read",
        params: { uri: server.DASHBOARD_URI },
      }),
    );
    const contents = response(readResp).result.contents[0];
    assert.equal(
      contents.text,
      '<meta name="agent-flow-surface" content="inline"><html>dashboard bundle</html>',
    );
    assert.equal(contents.mimeType, "text/html;profile=mcp-app");
    assert.deepEqual(contents._meta, { ui: { prefersBorder: false } });

    const missing = response(
      await srv.handleRequest({
        jsonrpc: "2.0",
        id: 3,
        method: "resources/read",
        params: { uri: "ui://missing" },
      }),
    );
    assert.equal(missing.error.code, -32002);
  } finally {
    cleanup(stateDir, uiDir);
  }
});

test("resources read falls back when bundle missing", async () => {
  const stateDir = tmp();
  try {
    const srv = new server.MCPServer(new jobs.JobManager(stateDir));
    const resp = await withEnvAsync(
      { GEMINIRON_DASHBOARD_HTML: path.join(stateDir, "missing.html") },
      () =>
        srv.handleRequest({
          jsonrpc: "2.0",
          id: 1,
          method: "resources/read",
          params: { uri: server.DASHBOARD_URI },
        }),
    );
    assert.match(response(resp).result.contents[0].text, /dashboard UI bundle is not installed/);
  } finally {
    cleanup(stateDir);
  }
});

test("side panel resource injects surface meta and dashboard override", async () => {
  const stateDir = tmp();
  const uiDir = tmp();
  try {
    const htmlPath = path.join(uiDir, "dashboard.html");
    writeFile(htmlPath, "<html><head><title>x</title></head><body></body></html>");
    const srv = new server.MCPServer(new jobs.JobManager(stateDir));
    await withEnvAsync({ GEMINIRON_DASHBOARD_HTML: htmlPath }, async () => {
      const side = response(
        await srv.handleRequest({
          jsonrpc: "2.0",
          id: 1,
          method: "resources/read",
          params: { uri: server.SIDE_PANEL_URI },
        }),
      );
      const inline = response(
        await srv.handleRequest({
          jsonrpc: "2.0",
          id: 2,
          method: "resources/read",
          params: { uri: server.DASHBOARD_URI },
        }),
      );
      assert.ok(
        side.result.contents[0].text.includes('<head><meta name="agent-flow-surface" content="side_panel">'),
      );
      assert.ok(
        inline.result.contents[0].text.includes('<head><meta name="agent-flow-surface" content="inline">'),
      );
      const removed = response(
        await srv.handleRequest({
          jsonrpc: "2.0",
          id: 3,
          method: "resources/read",
          params: { uri: "ui://geminiron/context-monitor.html" },
        }),
      );
      assert.equal(removed.error.code, -32002);
    });
  } finally {
    cleanup(stateDir, uiDir);
  }
});

test("async dispatch and poll with fake cli", async () => {
  const stateDir = tmp();
  const projectDir = tmp();
  try {
    const payload = jsonl(
      { type: "system", subtype: "init", session_id: "claude-sess-42" },
      { type: "result", session_id: "claude-sess-42", result: "Exploration complete." },
    );
    const manager = new jobs.JobManager(stateDir, { buildCliCommand: () => fakeCommand(payload) });
    const srv = new server.MCPServer(manager);
    const dispResp = response(
      await srv.handleRequest({
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: {
          name: "dispatch_task",
          arguments: { executor: "claude", role: "explorer", prompt: "hi", cwd: projectDir },
        },
      }),
    );
    const dispData = content(dispResp);
    assert.equal(dispData.status, "running");
    assert.equal(dispData.end_your_turn, true);
    assert.equal(dispData.wait_command, undefined);

    const polled = await manager.waitOrPoll([dispData.job_id], 5);
    assert.equal(polled.length, 1);
    assert.equal(polled[0].status, "completed");
    assert.equal(polled[0].session_id, "claude-sess-42");
    assert.equal(polled[0].summary, "Exploration complete.");
  } finally {
    cleanup(stateDir, projectDir);
  }
});

test("async dispatch uses overridden cli builder", async () => {
  const stateDir = tmp();
  const projectDir = tmp();
  try {
    const payload = jsonl({ type: "thread.started", thread_id: "t-1" }, { type: "turn.completed" });
    const manager = new jobs.JobManager(stateDir, { buildCliCommand: () => fakeCommand(payload) });
    const job = manager.dispatchTask({ executor: "codex", prompt: "hi", cwd: projectDir });
    const polled = await manager.waitOrPoll([job.job_id], 5);
    assert.equal(polled[0].status, "completed");
    assert.equal(polled[0].session_id, "t-1");
  } finally {
    cleanup(stateDir, projectDir);
  }
});

test("running poll exposes claude steps", async () => {
  const dir = tmp();
  try {
    const manager = new jobs.JobManager(dir);
    const jobId = "claude-running";
    const jobDir = path.join(manager.jobsDir, jobId);
    fs.mkdirSync(jobDir, { recursive: true });
    const stdoutPath = path.join(jobDir, "stdout.log");
    writeFile(
      stdoutPath,
      jsonl(
        { type: "system", subtype: "init", session_id: "live-1" },
        { type: "assistant", message: { content: [{ type: "thinking", thinking: "working" }] } },
      ),
    );
    manager._save_meta({
      job_id: jobId,
      executor: "claude",
      role: "explorer",
      mode: "read_only",
      status: "running",
      created_at: Date.now() / 1000,
      finished_at: null,
      exit_code: null,
      session_id: null,
      effective_cwd: dir,
      stdout_path: stdoutPath,
      stderr_path: path.join(jobDir, "stderr.log"),
      last_msg_path: path.join(jobDir, "last_message.md"),
    });
    const polled = (await manager.waitOrPoll([jobId], 0))[0];
    assert.equal(polled.session_id, "live-1");
    assert.equal(polled.last_event, "assistant:thinking");
    assert.equal(polled.current_step, "Thinking");
    assert.equal(polled.steps_total, 2);
  } finally {
    cleanup(dir);
  }
});

// ---------------------------------------------------------------------------
// Scheduler metadata / state dir
// ---------------------------------------------------------------------------

test("dispatch persists scheduler metadata and resume inherits", async () => {
  const stateDir = tmp();
  const projectDir = tmp();
  try {
    const manager = new jobs.JobManager(stateDir, { buildCliCommand: () => sleepCommand(0.05) });
    const first = manager.dispatchTask({
      executor: "codex",
      prompt: "plan",
      cwd: projectDir,
      role: "explorer",
      taskTitle: "Map the codebase",
      batchId: "batch-7",
      phase: "explore",
      dependsOn: ["dep-1", "dep-2"],
      assignmentReason: "Claude is busy",
    });
    assert.equal(first.batch_id, "batch-7");
    assert.equal(first.task_title, "Map the codebase");
    let firstMeta = manager.loadMeta(first.job_id);
    assert.equal(firstMeta.phase, "explore");
    assert.deepEqual(firstMeta.depends_on, ["dep-1", "dep-2"]);
    assert.equal(firstMeta.assignment_reason, "Claude is busy");
    assert.equal(firstMeta.worktree_status, "none");
    await manager.waitOrPoll([first.job_id], 5);
    firstMeta = manager.loadMeta(first.job_id);
    firstMeta.session_id = "thread-resume";
    manager._save_meta(firstMeta);

    const second = manager.resumeTask({ jobId: first.job_id, prompt: "continue" });
    const secondMeta = manager.loadMeta(second.job_id);
    assert.equal(secondMeta.batch_id, "batch-7");
    assert.equal(secondMeta.task_title, "Map the codebase");
    assert.equal(secondMeta.phase, "explore");
    assert.equal(secondMeta.parent_job_id, first.job_id);
    assert.equal(secondMeta.project_root, firstMeta.project_root);
    assert.equal(secondMeta.project_name, firstMeta.project_name);
    await manager.waitOrPoll([second.job_id], 5);
  } finally {
    cleanup(stateDir, projectDir);
  }
});

test("resume phase override", async () => {
  const stateDir = tmp();
  const projectDir = tmp();
  try {
    const manager = new jobs.JobManager(stateDir, { buildCliCommand: () => sleepCommand(0) });
    const first = manager.dispatchTask({
      executor: "claude",
      prompt: "plan",
      cwd: projectDir,
      role: "explorer",
      batchId: "b1",
      phase: "explore",
    });
    await manager.waitOrPoll([first.job_id], 5);
    const firstMeta = manager.loadMeta(first.job_id);
    firstMeta.session_id = "sess-override";
    manager._save_meta(firstMeta);
    const second = manager.resumeTask({ jobId: first.job_id, prompt: "execute", phase: "execute" });
    assert.equal(manager.loadMeta(second.job_id).phase, "execute");
    await manager.waitOrPoll([second.job_id], 5);
  } finally {
    cleanup(stateDir, projectDir);
  }
});

test("invalid phase rejected", () => {
  const stateDir = tmp();
  const projectDir = tmp();
  try {
    const manager = new jobs.JobManager(stateDir);
    assert.throws(
      () => manager.dispatchTask({ executor: "codex", prompt: "x", cwd: projectDir, phase: "unknown" }),
      /Invalid phase/,
    );
  } finally {
    cleanup(stateDir, projectDir);
  }
});

test("resolve state dir ignores unexpanded template", () => {
  const defaultDir = real(os.homedir(), ".gemini", "antigravity", "plugin_data", "geminiron");
  withEnv({ PLUGIN_DATA: "${PLUGIN_DATA}", GEMINIRON_STATE_DIR: "" }, () => {
    assert.equal(server.resolveStateDir(), defaultDir);
  });
  const dir = tmp();
  try {
    withEnv(
      { PLUGIN_DATA: "${PLUGIN_DATA}", GEMINIRON_STATE_DIR: dir },
      () => assert.equal(server.resolveStateDir(), real(dir)),
    );
    withEnv(
      {
        PLUGIN_DATA: dir,
        GEMINIRON_STATE_DIR: "/tmp/geminiron-secondary-should-lose",
      },
      () => assert.equal(server.resolveStateDir(), real(dir)),
    );
  } finally {
    cleanup(dir);
  }
});

// ---------------------------------------------------------------------------
// Dashboard tools
// ---------------------------------------------------------------------------

function dispatch(manager: jobs.JobManager, project: string, options: Dict = {}): Dict {
  return manager.dispatchTask({ executor: "codex", prompt: "x", cwd: project, ...options });
}

test("open dashboard and app state", async () => {
  const stateDir = tmp();
  const projectDir = tmp();
  try {
    const manager = new jobs.JobManager(stateDir, { buildCliCommand: () => sleepCommand(0.05) });
    const srv = new server.MCPServer(manager);
    const first = dispatch(manager, projectDir, {
      role: "explorer",
      taskTitle: "Explore",
      batchId: "batch-a",
      phase: "explore",
    });
    const second = dispatch(manager, projectDir, {
      role: "implementer",
      taskTitle: "Implement",
      batchId: "batch-a",
      phase: "execute",
      dependsOn: [first.job_id],
      assignmentReason: "Parallel work",
    });
    await manager.waitOrPoll([first.job_id, second.job_id], 5);

    const openResp = response(await callTool(srv, "open_dashboard"));
    assert.equal(openResp.result.isError, false);
    const summary = JSON.parse(openResp.result.content[0].text);
    assert.equal(summary.dashboard, server.DASHBOARD_URI);
    const state = openResp.result.structuredContent;
    assert.equal(state.summary.total, 2);
    assert.equal(state.batches.length, 1);
    assert.equal(state.batches[0].batch_id, "batch-a");
    assert.deepEqual(state.batches[0].phases, ["execute", "explore"]);
    const jobsById = Object.fromEntries(state.jobs.map((job: Dict) => [job.job_id, job]));
    assert.deepEqual(jobsById[second.job_id].depends_on, [first.job_id]);
    assert.equal(jobsById[second.job_id].assignment_reason, "Parallel work");
    for (const field of ["generated_at", "focus_batch_id", "focus_job_id", "summary", "batches", "jobs", "selected_details"]) {
      assert.ok(field in state);
    }

    const stateResp = response(
      await callTool(srv, "app_get_dashboard_state", {
        selected_job_id: second.job_id,
        batch_id: "batch-a",
      }),
    );
    const appState = stateResp.result.structuredContent;
    assert.equal(appState.focus_batch_id, "batch-a");
    assert.equal(appState.focus_job_id, second.job_id);
    assert.equal(appState.selected_details.job_id, second.job_id);
  } finally {
    cleanup(stateDir, projectDir);
  }
});

test("app job action refresh returns dashboard state", async () => {
  const stateDir = tmp();
  const projectDir = tmp();
  try {
    const manager = new jobs.JobManager(stateDir, { buildCliCommand: () => sleepCommand(0.05) });
    const srv = new server.MCPServer(manager);
    const job = dispatch(manager, projectDir, {
      role: "implementer",
      taskTitle: "Refresh me",
      batchId: "batch-refresh",
      phase: "execute",
    });
    await manager.waitOrPoll([job.job_id], 5);
    const resp = response(
      await callTool(srv, "app_job_action", {
        action: "refresh",
        surface: "side_panel",
        batch_id: "batch-refresh",
        selected_job_id: job.job_id,
      }),
    );
    assert.equal(resp.result.isError, false);
    const state = resp.result.structuredContent;
    assert.equal(state.surface, "side_panel");
    assert.equal(state.focus_job_id, job.job_id);
    assert.equal(state.selected_details.job_id, job.job_id);
    assert.ok(state.jobs.some((item: Dict) => item.job_id === job.job_id));
    const summary = JSON.parse(resp.result.content[0].text);
    assert.equal(summary.action, "refresh");
    assert.equal(summary.surface, "side_panel");
  } finally {
    cleanup(stateDir, projectDir);
  }
});

test("get details action and cancel", async () => {
  const stateDir = tmp();
  const projectDir = tmp();
  try {
    const manager = new jobs.JobManager(stateDir, { buildCliCommand: () => sleepCommand(0.05) });
    const srv = new server.MCPServer(manager);
    const job = dispatch(manager, projectDir);
    await manager.waitOrPoll([job.job_id], 5);
    const detailsResp = response(
      await callTool(srv, "app_job_action", {
        action: "get_details",
        job_id: job.job_id,
        include_diff: false,
      }),
    );
    assert.equal(detailsResp.result.structuredContent.job_id, job.job_id);
    assert.equal(JSON.parse(detailsResp.result.content[0].text).action, "get_details");

    const cancelTarget = manager.dispatchTask({
      executor: "codex",
      prompt: "x",
      cwd: projectDir,
      idleTimeoutSec: 0,
    });
    const cancelResp = response(
      await callTool(srv, "app_job_action", { action: "cancel", job_id: cancelTarget.job_id }),
    );
    assert.ok(["canceled", "completed"].includes(cancelResp.result.structuredContent.status));
    assert.equal(manager.loadMeta(cancelTarget.job_id).status, "canceled");
    await manager.waitOrPoll([cancelTarget.job_id], 5);
  } finally {
    cleanup(stateDir, projectDir);
  }
});

test("dashboard activity idle and last activity", () => {
  const stateDir = tmp();
  try {
    const manager = new jobs.JobManager(stateDir);
    const now = Date.now() / 1000;
    const jobId = "codex-activity";
    const jobDir = path.join(manager.jobsDir, jobId);
    fs.mkdirSync(jobDir, { recursive: true });
    const stdoutPath = path.join(jobDir, "stdout.log");
    writeFile(
      stdoutPath,
      jsonl(
        { type: "system", subtype: "init", session_id: "activity-1", timestamp: now - 30 },
        {
          type: "assistant",
          timestamp: now - 8,
          message: { content: [{ type: "thinking", thinking: "planning" }] },
        },
      ),
    );
    manager._save_meta({
      job_id: jobId,
      executor: "claude",
      role: "explorer",
      mode: "read_only",
      status: "running",
      created_at: now - 100,
      finished_at: null,
      exit_code: null,
      session_id: null,
      effective_cwd: stateDir,
      stdout_path: stdoutPath,
      stderr_path: path.join(jobDir, "stderr.log"),
      last_msg_path: path.join(jobDir, "last_message.md"),
    });
    const dashboardJob = manager._dashboard_job(manager.load_meta(jobId));
    assert.equal(dashboardJob.stage, "thinking");
    assert.equal(dashboardJob.activity_label, "梳理方案与代码…");
    assert.equal(dashboardJob.last_activity_at, now - 8);
    assert.equal(dashboardJob.idle_sec, 8.0);
    assert.equal(dashboardJob.idle_state, "active");

    const fileJobId = "codex-file-activity";
    const fileJobDir = path.join(manager.jobsDir, fileJobId);
    fs.mkdirSync(fileJobDir, { recursive: true });
    const fileStdout = path.join(fileJobDir, "stdout.log");
    writeFile(fileStdout, "plain log without stream events");
    fs.utimesSync(fileStdout, now - 5, now - 5);
    manager._save_meta({
      job_id: fileJobId,
      executor: "codex",
      role: "implementer",
      mode: "read_only",
      status: "running",
      created_at: now - 100,
      finished_at: null,
      exit_code: null,
      session_id: null,
      effective_cwd: stateDir,
      stdout_path: fileStdout,
      stderr_path: path.join(fileJobDir, "stderr.log"),
      last_msg_path: path.join(fileJobDir, "last_message.md"),
    });
    const fileJob = manager._dashboard_job(manager.load_meta(fileJobId));
    assert.ok(Math.abs(fileJob.last_activity_at - (now - 5)) < 0.1);
    assert.equal(fileJob.idle_sec, 5.0);
    assert.equal(fileJob.idle_state, "active");
    assert.equal(fileJob.stage, "preparing");

    const doneJob = manager._dashboard_job({ ...manager.load_meta(jobId), status: "completed" });
    assert.equal(doneJob.idle_sec, 0.0);
    assert.equal(doneJob.idle_state, null);
    assert.equal(doneJob.stage, "done");
  } finally {
    cleanup(stateDir);
  }
});

test("dashboard idle state warn and stalled from heartbeat", () => {
  const stateDir = tmp();
  try {
    const manager = new jobs.JobManager(stateDir);
    const now = Date.now() / 1000;
    for (const [jobId, idleSec, expected] of [
      ["running-active", 30, "active"],
      ["running-warn", 300, "warn"],
      ["running-stalled", 1000, "stalled"],
    ] as Array<[string, number, string]>) {
      const jobDir = path.join(manager.jobsDir, jobId);
      fs.mkdirSync(jobDir, { recursive: true });
      const heartbeat = new Date((now - idleSec) * 1000).toISOString();
      manager._save_meta({
        job_id: jobId,
        executor: "codex",
        role: "implementer",
        mode: "workspace_write",
        status: "running",
        created_at: now - idleSec - 100,
        finished_at: null,
        last_output_at: heartbeat,
        heartbeat_at: heartbeat,
        exit_code: null,
        session_id: null,
        effective_cwd: stateDir,
        stdout_path: path.join(jobDir, "stdout.log"),
        stderr_path: path.join(jobDir, "stderr.log"),
        last_msg_path: path.join(jobDir, "last_message.md"),
      });
      const dashboardJob = manager._dashboard_job(manager.load_meta(jobId));
      assert.ok(Math.abs(dashboardJob.idle_sec - idleSec) < 0.5);
      assert.equal(dashboardJob.idle_state, expected);
    }
  } finally {
    cleanup(stateDir);
  }
});

test("resume chain aggregates root and attempts", async () => {
  const stateDir = tmp();
  const projectDir = tmp();
  try {
    const manager = new jobs.JobManager(stateDir, { buildCliCommand: () => sleepCommand(0.02) });
    const first = manager.dispatchTask({
      executor: "codex",
      prompt: "plan",
      cwd: projectDir,
      role: "explorer",
      taskTitle: "规划任务",
      batchId: "batch-chain",
      phase: "explore",
    });
    await manager.waitOrPoll([first.job_id], 5);
    const firstMeta = manager.loadMeta(first.job_id);
    firstMeta.session_id = "thread-chain";
    manager._save_meta(firstMeta);
    const second = manager.resumeTask(first.job_id, "continue");
    await manager.waitOrPoll([second.job_id], 5);
    const secondMeta = manager.loadMeta(second.job_id);
    secondMeta.session_id = "thread-chain";
    manager._save_meta(secondMeta);
    const third = manager.resumeTask(second.job_id, "continue again");
    await manager.waitOrPoll([third.job_id], 5);

    const state = manager.getDashboardState({ batchId: "__all__" });
    const jobsById = Object.fromEntries(state.jobs.map((job: Dict) => [job.job_id, job]));
    for (const [jobId, index] of [
      [first.job_id, 0],
      [second.job_id, 1],
      [third.job_id, 2],
    ] as Array<[string, number]>) {
      const job = jobsById[jobId];
      assert.equal(job.root_job_id, first.job_id);
      assert.equal(job.attempt_index, index);
      assert.equal(job.attempt_count, 3);
    }
  } finally {
    cleanup(stateDir, projectDir);
  }
});

test("orphaned running job is reconciled as interrupted", async () => {
  const stateDir = tmp();
  try {
    const manager = new jobs.JobManager(stateDir);
    const dead = spawn(process.execPath, ["-e", "process.exit(0)"]);
    await new Promise<void>((resolve) => dead.once("exit", () => resolve()));
    const deadPid = dead.pid!;
    const jobId = "codex-orphan";
    const jobDir = path.join(manager.jobsDir, jobId);
    fs.mkdirSync(jobDir, { recursive: true });
    manager._save_meta({
      job_id: jobId,
      executor: "codex",
      role: "implementer",
      mode: "read_only",
      status: "running",
      pid: deadPid,
      created_at: Date.now() / 1000 - 10,
      finished_at: null,
      exit_code: null,
      session_id: null,
      effective_cwd: stateDir,
      stdout_path: path.join(jobDir, "stdout.log"),
      stderr_path: path.join(jobDir, "stderr.log"),
      last_msg_path: path.join(jobDir, "last_message.md"),
    });
    await waitFor(() => {
      try {
        process.kill(deadPid, 0);
        return false;
      } catch {
        return true;
      }
    });
    const state = manager.getDashboardState({ batchId: "__all__" });
    const job = state.jobs.find((item: Dict) => item.job_id === jobId);
    assert.equal(job.status, "interrupted");
    assert.equal(job.stage, "blocked");
    assert.equal(job.activity_label, "已中断");
    assert.notEqual(job.finished_at, null);
    const persisted = manager.loadMeta(jobId);
    assert.equal(persisted.status, "interrupted");
    assert.notEqual(persisted.finished_at, null);
    const listed = manager.manageJob("list").jobs[0];
    assert.equal(listed.status, "interrupted");
    assert.equal((await manager.waitOrPoll([jobId], 0))[0].status, "interrupted");
  } finally {
    cleanup(stateDir);
  }
});

test("liveness reads a finished turn from the log instead of guessing interrupted", async () => {
  const stateDir = tmp();
  try {
    const manager = new jobs.JobManager(stateDir);
    const dead = spawn(process.execPath, ["-e", "process.exit(0)"]);
    await new Promise<void>((resolve) => dead.once("exit", () => resolve()));
    const deadPid = dead.pid!;
    const jobId = "codex-finished";
    const jobDir = path.join(manager.jobsDir, jobId);
    fs.mkdirSync(jobDir, { recursive: true });
    // A worker that exits cleanly can be observed by the manager a beat before
    // `finalize` stamps meta.json. The log already says the turn completed.
    fs.writeFileSync(
      path.join(jobDir, "stdout.log"),
      `${JSON.stringify({ type: "item.completed", item: { type: "agent_message", text: "done" } })}\n` +
        `${JSON.stringify({ type: "turn.completed", usage: { input_tokens: 10 } })}\n`,
    );
    const settled = Date.now() / 1000 - 60;
    fs.utimesSync(path.join(jobDir, "stdout.log"), settled, settled);
    manager._save_meta({
      job_id: jobId,
      executor: "codex",
      role: "implementer",
      mode: "read_only",
      status: "running",
      pid: deadPid,
      created_at: Date.now() / 1000 - 120,
      finished_at: null,
      exit_code: null,
      session_id: null,
      effective_cwd: stateDir,
      stdout_path: path.join(jobDir, "stdout.log"),
      stderr_path: path.join(jobDir, "stderr.log"),
      last_msg_path: path.join(jobDir, "last_message.md"),
    });
    await waitFor(() => {
      try {
        process.kill(deadPid, 0);
        return false;
      } catch {
        return true;
      }
    });
    const job = manager.getDashboardState({ batchId: "__all__" }).jobs.find(
      (item: Dict) => item.job_id === jobId,
    );
    assert.equal(job.status, "completed");
    assert.equal(job.exit_code, 0);
    assert.equal(manager.loadMeta(jobId).status, "completed");
  } finally {
    cleanup(stateDir);
  }
});

test("liveness ignores jobs without pid and live pids", async () => {
  const stateDir = tmp();
  try {
    const manager = new jobs.JobManager(stateDir);
    for (const [jobId, pid] of [
      ["codex-no-pid", null],
      ["codex-live-pid", process.pid],
    ] as Array<[string, number | null]>) {
      const jobDir = path.join(manager.jobsDir, jobId);
      fs.mkdirSync(jobDir, { recursive: true });
      const meta: Dict = {
        job_id: jobId,
        executor: "codex",
        role: "implementer",
        mode: "read_only",
        status: "running",
        created_at: Date.now() / 1000,
        finished_at: null,
        exit_code: null,
        session_id: null,
        effective_cwd: stateDir,
        stdout_path: path.join(jobDir, "stdout.log"),
        stderr_path: path.join(jobDir, "stderr.log"),
        last_msg_path: path.join(jobDir, "last_message.md"),
      };
      if (pid !== null) {
        meta.pid = pid;
      }
      manager._save_meta(meta);
      const state = manager.getDashboardState({ batchId: "__all__" });
      const job = state.jobs.find((item: Dict) => item.job_id === jobId);
      assert.equal(job.status, "running");
    }
  } finally {
    cleanup(stateDir);
  }
});

// ---------------------------------------------------------------------------
// Timeouts
// ---------------------------------------------------------------------------

test("timeout defaults clamps and zero idle disable", async () => {
  assert.equal(jobs.normalizeTimeout(null), 14400);
  assert.equal(jobs.normalizeTimeout(5), 30);
  assert.equal(jobs.normalizeTimeout(999999), 86400);
  const stateDir = tmp();
  const projectDir = tmp();
  try {
    const manager = new jobs.JobManager(stateDir, { buildCliCommand: () => sleepCommand(0) });
    const defaultJob = manager.dispatchTask({ executor: "codex", prompt: "default", cwd: projectDir });
    const disabledJob = manager.dispatchTask({
      executor: "codex",
      prompt: "no idle kill",
      cwd: projectDir,
      idleTimeoutSec: 0,
    });
    const defaultMeta = manager.loadMeta(defaultJob.job_id);
    assert.equal(defaultMeta.timeout_sec, 14400);
    assert.equal(defaultMeta.idle_timeout_sec, 1080);
    assert.ok(fs.statSync(defaultJob.log_dir).isDirectory());
    assert.equal(defaultJob.wait_command, undefined);
    assert.equal(defaultJob.end_your_turn, true);
    assert.equal(manager.loadMeta(disabledJob.job_id).idle_timeout_sec, 0);
    await manager.waitOrPoll([defaultJob.job_id, disabledJob.job_id], 5);
  } finally {
    cleanup(stateDir, projectDir);
  }
});

test("idle timeout marks reason idle", async () => {
  const stateDir = tmp();
  const projectDir = tmp();
  try {
    assert.equal(jobs.normalizeIdleTimeout(null), 1080);
    assert.equal(jobs.normalizeIdleTimeout(5), 60);
    assert.equal(jobs.normalizeIdleTimeout(5000), 5000);
    assert.equal(jobs.normalizeIdleTimeout(0), 0);
    assert.equal(jobs.normalizeIdleTimeout(99999), 7200);
    // The normalizer clamps below 60; accelerate the injected clock so the
    // dispatcher observes a genuinely idle 60-second window in milliseconds.
    // Step by 30s/poll so idle (60s) trips before wall clock (120s).
    let fakeNow = Date.now() / 1000;
    const manager = new jobs.JobManager(stateDir, {
      buildCliCommand: () => [[process.execPath, "-e", "setTimeout(() => {}, 30000)"], null],
      now: () => {
        const value = fakeNow;
        fakeNow += 30;
        return value;
      },
    });
    const job = manager.dispatchTask({
      executor: "codex",
      prompt: "stay silent",
      cwd: projectDir,
      idleTimeoutSec: 60,
      timeoutSec: 120,
    });
    const deadline = Date.now() + 10000;
    while (Date.now() < deadline && manager.loadMeta(job.job_id).status === "running") {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    const meta = manager.loadMeta(job.job_id);
    assert.equal(meta.idle_timeout_sec, 60);
    assert.equal(meta.status, "timed_out");
    assert.equal(meta.timeout_reason, "idle");
    const dashboardJob = manager._dashboard_job(meta);
    assert.equal(dashboardJob.timeout_reason, "idle");
    assert.equal(dashboardJob.stage, "blocked");
    assert.equal(dashboardJob.activity_label, "执行超时");
  } finally {
    cleanup(stateDir, projectDir);
  }
});

// ---------------------------------------------------------------------------
// Git worktrees
// ---------------------------------------------------------------------------

test("create apply and cleanup worktree", () => {
  const dir = tmp();
  try {
    const repo = initRepo(dir);
    const wtDir = path.join(dir, "wt1");
    const info = git_ops.createWorktree(repo, wtDir, "geminiron/test1");
    writeFile(path.join(info.effective_cwd, "app.txt"), "v2\n");
    writeFile(path.join(info.effective_cwd, "new_file.txt"), "hello\n");
    const applied = git_ops.applyWorktreeToRepo(info.worktree_root, info.repo_root);
    assert.equal(applied.applied, true, JSON.stringify(applied));
    assert.equal(fs.readFileSync(path.join(repo, "app.txt"), "utf8"), "v2\n");
    assert.equal(fs.readFileSync(path.join(repo, "new_file.txt"), "utf8"), "hello\n");
    const cleaned = git_ops.removeWorktree(info.repo_root, info.worktree_root, info.branch);
    assert.equal(cleaned.cleaned, true);
    assert.equal(fs.existsSync(wtDir), false);
  } finally {
    cleanup(dir);
  }
});

test("job worktree status transitions", async () => {
  const stateDir = tmp();
  const rootDir = tmp();
  try {
    const repo = initRepo(rootDir);
    const manager = new jobs.JobManager(stateDir, { buildCliCommand: () => sleepCommand(0) });
    const job = manager.dispatchTask({
      executor: "codex",
      prompt: "edit",
      cwd: repo,
      role: "implementer",
      useWorktree: true,
    });
    assert.equal(job.worktree_status, "isolated");
    await manager.waitOrPoll([job.job_id], 5);
    await waitFor(() => manager.loadMeta(job.job_id).status !== "running");
    const meta = manager.loadMeta(job.job_id);
    assert.equal(meta.status, "completed");
    assert.equal(meta.worktree_status, "isolated");
    const merged = manager.mergeWorktree(job.job_id, false);
    assert.equal(merged.applied, false);
    assert.equal(manager.loadMeta(job.job_id).worktree_status, "isolated");
    const cleaned = manager.manageJob("cleanup_worktree", job.job_id);
    assert.equal(cleaned.cleaned, true);
    assert.equal(manager.loadMeta(job.job_id).worktree_status, "cleaned");
  } finally {
    cleanup(stateDir, rootDir);
  }
});

test("merge with changes sets merged then cleaned", () => {
  const stateDir = tmp();
  const rootDir = tmp();
  try {
    const repo = initRepo(rootDir);
    const manager = new jobs.JobManager(stateDir);
    const wtDir = path.join(stateDir, "manual-wt");
    const info = git_ops.createWorktree(repo, wtDir, "geminiron/manual");
    writeFile(path.join(info.effective_cwd, "app.txt"), "v3\n");
    const jobId = "codex-manual";
    const jobDir = path.join(manager.jobsDir, jobId);
    fs.mkdirSync(jobDir, { recursive: true });
    manager._save_meta({
      job_id: jobId,
      executor: "codex",
      role: "implementer",
      mode: "workspace_write",
      status: "completed",
      created_at: Date.now() / 1000,
      finished_at: Date.now() / 1000,
      exit_code: 0,
      session_id: "s1",
      original_cwd: repo,
      effective_cwd: info.effective_cwd,
      worktree: info,
      worktree_status: "isolated",
      stdout_path: path.join(jobDir, "stdout.log"),
      stderr_path: path.join(jobDir, "stderr.log"),
      last_msg_path: path.join(jobDir, "last_message.md"),
    });
    const merged = manager.mergeWorktree(jobId, true);
    assert.equal(merged.applied, true);
    assert.equal(manager.loadMeta(jobId).worktree_status, "cleaned");
    assert.equal(fs.readFileSync(path.join(repo, "app.txt"), "utf8"), "v3\n");
  } finally {
    cleanup(stateDir, rootDir);
  }
});

test("dashboard shows changed files for finished worktree", () => {
  const stateDir = tmp();
  const rootDir = tmp();
  try {
    const repo = initRepo(rootDir);
    const manager = new jobs.JobManager(stateDir);
    const wtDir = path.join(stateDir, "finished-wt");
    const info = git_ops.createWorktree(repo, wtDir, "geminiron/finished");
    writeFile(path.join(info.effective_cwd, "app.txt"), "v4\n");
    writeFile(path.join(info.effective_cwd, "extra.txt"), "extra\n");
    const jobId = "codex-finished";
    const jobDir = path.join(manager.jobsDir, jobId);
    fs.mkdirSync(jobDir, { recursive: true });
    manager._save_meta({
      job_id: jobId,
      executor: "codex",
      role: "implementer",
      mode: "workspace_write",
      status: "completed",
      created_at: Date.now() / 1000,
      finished_at: Date.now() / 1000,
      exit_code: 0,
      session_id: "s1",
      original_cwd: repo,
      effective_cwd: info.effective_cwd,
      worktree: info,
      worktree_status: "isolated",
      stdout_path: path.join(jobDir, "stdout.log"),
      stderr_path: path.join(jobDir, "stderr.log"),
      last_msg_path: path.join(jobDir, "last_message.md"),
    });
    const dashboardJob = manager._dashboard_job(manager.load_meta(jobId));
    assert.ok(dashboardJob.changed_files_count >= 2);
    assert.ok(dashboardJob.changed_files.some((line: string) => line.includes("app.txt")));
    assert.ok(dashboardJob.diff_stat);
  } finally {
    cleanup(stateDir, rootDir);
  }
});

test("get task details handles missing cleaned worktree", async () => {
  const stateDir = tmp();
  try {
    const manager = new jobs.JobManager(stateDir);
    const jobId = "codex-cleaned";
    const jobDir = path.join(manager.jobsDir, jobId);
    fs.mkdirSync(jobDir, { recursive: true });
    manager._save_meta({
      job_id: jobId,
      executor: "codex",
      role: "implementer",
      mode: "workspace_write",
      status: "completed",
      created_at: Date.now() / 1000,
      finished_at: Date.now() / 1000,
      exit_code: 0,
      session_id: "s1",
      original_cwd: stateDir,
      effective_cwd: path.join(stateDir, "no-longer-there"),
      worktree: { repository_root: stateDir },
      worktree_status: "cleaned",
      stdout_path: path.join(jobDir, "stdout.log"),
      stderr_path: path.join(jobDir, "stderr.log"),
      last_msg_path: path.join(jobDir, "last_message.md"),
    });
    const details = manager.getTaskDetails(jobId, { includeDiff: true });
    assert.equal(details.git.is_git_repo, false);
    assert.deepEqual(details.git.changed_files, []);
    assert.equal(details.git.message, "Working directory no longer exists");
    const dashboardJob = manager._dashboard_job(manager.load_meta(jobId));
    assert.deepEqual(dashboardJob.changed_files, []);
    assert.equal(dashboardJob.changed_files_count, 0);
    const polled = (await manager.waitOrPoll([jobId], 0))[0];
    assert.equal(polled.status, "completed");
    assert.ok(!("changed_files" in polled));
  } finally {
    cleanup(stateDir);
  }
});

// ---------------------------------------------------------------------------
// Cancellation race
// ---------------------------------------------------------------------------

test("cancel while spawn waits for lock is not lost", async () => {
  const stateDir = tmp();
  const projectDir = tmp();
  try {
    const manager = new jobs.JobManager(stateDir);
    const jobId = "codex-race";
    const jobDir = path.join(manager.jobsDir, jobId);
    fs.mkdirSync(jobDir, { recursive: true });
    const stdoutPath = path.join(jobDir, "stdout.log");
    const stderrPath = path.join(jobDir, "stderr.log");
    manager._save_meta({
      job_id: jobId,
      executor: "codex",
      role: "implementer",
      mode: "workspace_write",
      status: "running",
      created_at: Date.now() / 1000,
      finished_at: null,
      exit_code: null,
      session_id: null,
      original_cwd: projectDir,
      effective_cwd: projectDir,
      worktree: null,
      worktree_status: "none",
      stdout_path: stdoutPath,
      stderr_path: stderrPath,
      last_msg_path: path.join(jobDir, "last_message.md"),
    });

    // Cancel immediately after spawn is requested; the worker must observe the
    // canceled status before it finishes attaching.
    manager.manageJob("cancel", jobId);
    await (manager as any).spawnWorker(
      jobId,
      "codex",
      [process.execPath, "-e", "setTimeout(() => {}, 5000)"],
      null,
      projectDir,
      stdoutPath,
      stderrPath,
      path.join(jobDir, "last_message.md"),
      30,
      0,
      0,
      0,
    );
    const meta = manager.loadMeta(jobId);
    assert.equal(meta.status, "canceled");
    assert.notEqual(meta.exit_code, null);
  } finally {
    cleanup(stateDir, projectDir);
  }
});

test("cancel after a server restart kills the detached worker pid", async () => {
  const stateDir = tmp();
  const projectDir = tmp();
  const child = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], {
    detached: true,
    stdio: "ignore",
  });
  child.unref();
  try {
    const manager = new jobs.JobManager(stateDir);
    const jobId = "codex-detached";
    const jobDir = path.join(manager.jobsDir, jobId);
    fs.mkdirSync(jobDir, { recursive: true });
    manager._save_meta({
      job_id: jobId,
      executor: "codex",
      role: "implementer",
      mode: "workspace_write",
      status: "running",
      created_at: Date.now() / 1000,
      finished_at: null,
      exit_code: null,
      session_id: null,
      original_cwd: projectDir,
      effective_cwd: projectDir,
      worktree: null,
      worktree_status: "none",
      stdout_path: path.join(jobDir, "stdout.log"),
      stderr_path: path.join(jobDir, "stderr.log"),
      last_msg_path: path.join(jobDir, "last_message.md"),
      pid: child.pid,
    });

    assert.notEqual(child.pid, undefined);
    const result = manager.manageJob("cancel", jobId);
    assert.equal(result.status, "canceled");

    const deadline = Date.now() + 5000;
    let alive = true;
    while (Date.now() < deadline) {
      try {
        process.kill(child.pid as number, 0);
        await new Promise((resolve) => setTimeout(resolve, 50));
      } catch {
        alive = false;
        break;
      }
    }
    assert.equal(alive, false, "detached worker should be gone after cancel");
  } finally {
    try {
      if (child.pid) process.kill(child.pid, "SIGKILL");
    } catch {
      // already gone
    }
    cleanup(stateDir, projectDir);
  }
});

// ---------------------------------------------------------------------------
// Project isolation
// ---------------------------------------------------------------------------

async function dispatchAndWait(manager: jobs.JobManager, project: string, options: Dict = {}): Promise<Dict> {
  const job = manager.dispatchTask({
    executor: "codex",
    prompt: "x",
    cwd: project,
    role: "explorer",
    ...options,
  });
  await manager.waitOrPoll([job.job_id], 5);
  return job;
}

test("jobs are isolated between projects", async () => {
  const stateDir = tmp();
  const rootDir = tmp();
  try {
    const projectA = initRepo(rootDir, "project-a");
    const projectB = initRepo(rootDir, "project-b");
    const manager = new jobs.JobManager(stateDir, { buildCliCommand: () => sleepCommand(0.02) });
    const srv = new server.MCPServer(manager);

    const jobA1 = await dispatchAndWait(manager, projectA, { taskTitle: "A one", batchId: "batch-a", phase: "explore" });
    const jobA2 = await dispatchAndWait(manager, projectA, { taskTitle: "A two", batchId: "batch-a", phase: "execute" });
    const jobB1 = await dispatchAndWait(manager, projectB, { taskTitle: "B one", batchId: "batch-b", phase: "explore" });
    const rootA = real(projectA);
    const rootB = real(projectB);

    const stateA = structured(await callTool(srv, "open_dashboard", { project_root: projectA }));
    assert.deepEqual(stateA.active_project, { project_root: rootA, project_name: "project-a" });
    assert.deepEqual(new Set(stateA.jobs.map((job: Dict) => job.job_id)), new Set([jobA1.job_id, jobA2.job_id]));
    assert.deepEqual(new Set(stateA.jobs.map((job: Dict) => job.project_root)), new Set([rootA]));
    assert.deepEqual(stateA.batches.map((batch: Dict) => batch.batch_id), ["batch-a"]);
    assert.equal(stateA.summary.total, 2);

    const stateB = structured(await callTool(srv, "app_get_dashboard_state", { project_root: rootB }));
    assert.deepEqual(stateB.active_project, { project_root: rootB, project_name: "project-b" });
    assert.deepEqual(stateB.jobs.map((job: Dict) => job.job_id), [jobB1.job_id]);
    assert.deepEqual(stateB.batches.map((batch: Dict) => batch.batch_id), ["batch-b"]);
    assert.equal(stateB.summary.total, 1);
    assert.ok(!stateB.jobs.some((job: Dict) => job.job_id === jobA1.job_id));

    const context = JSON.parse(fs.readFileSync(path.join(stateDir, "active_context.json"), "utf8"));
    assert.equal(context.project_root, rootA);
  } finally {
    cleanup(stateDir, rootDir);
  }
});

test("git worktree jobs group under main repo", async () => {
  const stateDir = tmp();
  const rootDir = tmp();
  try {
    const repo = initRepo(rootDir, "main-repo");
    const linked = path.join(rootDir, "linked-worktree");
    assert.equal(
      spawnSync("git", ["worktree", "add", "-b", "linked", linked, "HEAD"], {
        cwd: repo,
        encoding: "utf8",
      }).status,
      0,
    );
    const manager = new jobs.JobManager(stateDir, { buildCliCommand: () => sleepCommand(0.02) });
    const job = await dispatchAndWait(manager, linked, { taskTitle: "Linked", phase: "execute" });
    const meta = manager.loadMeta(job.job_id);
    assert.equal(meta.project_root, real(repo));
    assert.equal(meta.project_name, "main-repo");
    const state = manager.getDashboardState({ projectRoot: repo });
    assert.deepEqual(state.jobs.map((item: Dict) => item.job_id), [job.job_id]);
    const viaLinked = manager.getDashboardState({ projectRoot: linked });
    assert.deepEqual(viaLinked.jobs.map((item: Dict) => item.job_id), [job.job_id]);
    assert.equal(viaLinked.active_project.project_root, real(repo));
    const subdir = path.join(repo, "packages", "app");
    fs.mkdirSync(subdir, { recursive: true });
    const viaSubdir = manager.getDashboardState({ projectRoot: subdir });
    assert.deepEqual(viaSubdir.jobs.map((item: Dict) => item.job_id), [job.job_id]);
  } finally {
    cleanup(stateDir, rootDir);
  }
});

test("cwd alias scopes open dashboard", async () => {
  const stateDir = tmp();
  const rootDir = tmp();
  try {
    const projectA = initRepo(rootDir, "project-a");
    const projectB = initRepo(rootDir, "project-b");
    const manager = new jobs.JobManager(stateDir, { buildCliCommand: () => sleepCommand(0.02) });
    const srv = new server.MCPServer(manager);
    await dispatchAndWait(manager, projectA, { taskTitle: "A", batchId: "batch-a", phase: "execute" });
    const jobB = await dispatchAndWait(manager, projectB, { taskTitle: "B", batchId: "batch-b", phase: "execute" });
    const state = structured(await callTool(srv, "open_dashboard", { cwd: projectB }));
    assert.deepEqual(state.jobs.map((job: Dict) => job.job_id), [jobB.job_id]);
    const context = JSON.parse(fs.readFileSync(path.join(stateDir, "active_context.json"), "utf8"));
    assert.equal(context.project_root, real(projectB));
  } finally {
    cleanup(stateDir, rootDir);
  }
});

test("empty call without context defaults to latest job project", async () => {
  const stateDir = tmp();
  const rootDir = tmp();
  try {
    const projectA = initRepo(rootDir, "project-a");
    const projectB = initRepo(rootDir, "project-b");
    const manager = new jobs.JobManager(stateDir, { buildCliCommand: () => sleepCommand(0.02) });
    const srv = new server.MCPServer(manager);
    await dispatchAndWait(manager, projectA, { taskTitle: "A", batchId: "batch-a", phase: "execute" });
    const newer = await dispatchAndWait(manager, projectB, { taskTitle: "B", batchId: "batch-b", phase: "execute" });
    await manager.waitOrPoll([newer.job_id], 5);
    fs.rmSync(manager.activeContextPath, { force: true });
    const state = structured(await callTool(srv, "open_dashboard"));
    assert.equal(state.active_project.project_root, real(projectB));
    assert.deepEqual(state.jobs.map((job: Dict) => job.job_id), [newer.job_id]);
    assert.deepEqual(
      new Set(state.projects.map((item: Dict) => item.project_root)),
      new Set([real(projectA), real(projectB)]),
    );
  } finally {
    cleanup(stateDir, rootDir);
  }
});

test("brand new empty project isolated and persisted", async () => {
  const stateDir = tmp();
  const rootDir = tmp();
  try {
    const projectA = initRepo(rootDir, "project-a");
    const emptyProject = path.join(rootDir, "brand-new-project");
    fs.mkdirSync(emptyProject);
    const manager = new jobs.JobManager(stateDir, { buildCliCommand: () => sleepCommand(0.02) });
    const srv = new server.MCPServer(manager);
    await dispatchAndWait(manager, projectA, { taskTitle: "A job", batchId: "batch-a", phase: "execute" });
    const emptyRoot = real(emptyProject);
    const opened = structured(
      await callTool(srv, "open_dashboard", { project_root: emptyProject, batch_id: "batch-new" }),
    );
    assert.deepEqual(opened.jobs, []);
    assert.deepEqual(opened.batches, []);
    assert.equal(opened.summary.total, 0);
    assert.deepEqual(opened.active_project, {
      project_root: emptyRoot,
      project_name: "brand-new-project",
    });
    const emptyEntry = opened.projects.find((item: Dict) => item.project_root === emptyRoot);
    assert.equal(emptyEntry.total, 0);
    assert.equal(emptyEntry.running, 0);
    assert.equal(emptyEntry.updated_at, null);
    const contextPath = path.join(stateDir, "active_context.json");
    assert.ok(fs.existsSync(contextPath));
    const context = JSON.parse(fs.readFileSync(contextPath, "utf8"));
    assert.equal(context.project_root, emptyRoot);
    assert.equal(context.project_name, "brand-new-project");
    assert.equal(context.batch_id, "batch-new");
    assert.ok("updated_at" in context);
    for (const toolName of ["open_dashboard", "app_get_dashboard_state"]) {
      const followUp = structured(await callTool(srv, toolName));
      assert.deepEqual(followUp.jobs, []);
      assert.deepEqual(followUp.batches, []);
      assert.equal(followUp.active_project.project_root, emptyRoot);
    }
  } finally {
    cleanup(stateDir, rootDir);
  }
});

test("all projects view spans projects and lists them", async () => {
  const stateDir = tmp();
  const rootDir = tmp();
  try {
    const projectA = initRepo(rootDir, "project-a");
    const projectB = initRepo(rootDir, "project-b");
    const manager = new jobs.JobManager(stateDir, { buildCliCommand: () => sleepCommand(0.02) });
    const srv = new server.MCPServer(manager);
    const jobA = await dispatchAndWait(manager, projectA, { taskTitle: "A", batchId: "batch-a", phase: "execute" });
    const jobB1 = await dispatchAndWait(manager, projectB, { taskTitle: "B1", batchId: "batch-b", phase: "execute" });
    const jobB2 = await dispatchAndWait(manager, projectB, { taskTitle: "B2", batchId: "batch-b", phase: "verify" });
    await manager.waitOrPoll([jobA.job_id, jobB1.job_id, jobB2.job_id], 5);
    const state = structured(await callTool(srv, "open_dashboard", { project_root: "__all__" }));
    assert.deepEqual(state.active_project, { project_root: "__all__", project_name: "全部项目" });
    assert.deepEqual(
      new Set(state.jobs.map((job: Dict) => job.job_id)),
      new Set([jobA.job_id, jobB1.job_id, jobB2.job_id]),
    );
    assert.equal(state.summary.total, 3);
    assert.deepEqual(new Set(state.batches.map((batch: Dict) => batch.batch_id)), new Set(["batch-a", "batch-b"]));
    const projects = Object.fromEntries(state.projects.map((item: Dict) => [item.project_root, item]));
    assert.deepEqual(new Set(Object.keys(projects)), new Set([real(projectA), real(projectB)]));
    assert.equal(projects[real(projectA)].total, 1);
    assert.equal(projects[real(projectA)].project_name, "project-a");
    assert.equal(projects[real(projectB)].total, 2);
    assert.equal(projects[real(projectB)].running, 0);
    assert.notEqual(projects[real(projectB)].updated_at, null);
    assert.equal(projects[real(projectB)].updated_at, state.jobs[0].finished_at);
    const context = JSON.parse(fs.readFileSync(path.join(stateDir, "active_context.json"), "utf8"));
    assert.notEqual(context.project_root, "__all__");
    assert.equal(context.project_root, real(projectB));
  } finally {
    cleanup(stateDir, rootDir);
  }
});

test("legacy meta backfills project root", () => {
  const stateDir = tmp();
  const rootDir = tmp();
  try {
    const projectA = initRepo(rootDir, "project-a");
    const projectB = initRepo(rootDir, "project-b");
    const manager = new jobs.JobManager(stateDir);
    const legacyMeta = (jobId: string, originalCwd: string, worktree: Dict | null) => {
      const jobDir = path.join(manager.jobsDir, jobId);
      fs.mkdirSync(jobDir);
      writeFile(
        path.join(jobDir, "meta.json"),
        JSON.stringify({
          job_id: jobId,
          executor: "codex",
          role: "implementer",
          mode: "workspace_write",
          status: "completed",
          created_at: Date.now() / 1000 - 60,
          finished_at: Date.now() / 1000 - 30,
          exit_code: 0,
          session_id: "legacy",
          original_cwd: originalCwd,
          effective_cwd: originalCwd,
          worktree,
          worktree_status: worktree ? "isolated" : "none",
          stdout_path: path.join(jobDir, "stdout.log"),
          stderr_path: path.join(jobDir, "stderr.log"),
          last_msg_path: path.join(jobDir, "last_message.md"),
        }),
      );
    };
    legacyMeta("codex-legacy-worktree", path.join(projectA, "nested"), {
      repo_root: projectA,
      worktree_root: path.join(rootDir, "gone-wt"),
    });
    legacyMeta("codex-legacy-original", projectB, null);
    legacyMeta("codex-legacy-deleted-worktree", projectB, {
      worktree_root: path.join(rootDir, "deleted-worktree"),
    });
    const stateA = manager.getDashboardState({ projectRoot: projectA });
    assert.deepEqual(stateA.jobs.map((job: Dict) => job.job_id), ["codex-legacy-worktree"]);
    assert.equal(stateA.jobs[0].project_root, real(projectA));
    assert.equal(stateA.jobs[0].project_name, "project-a");
    const stateB = manager.getDashboardState({ projectRoot: projectB });
    assert.deepEqual(
      new Set(stateB.jobs.map((job: Dict) => job.job_id)),
      new Set(["codex-legacy-original", "codex-legacy-deleted-worktree"]),
    );
    assert.deepEqual(new Set(stateB.jobs.map((job: Dict) => job.project_root)), new Set([real(projectB)]));
    const persisted = JSON.parse(
      fs.readFileSync(path.join(manager.jobsDir, "codex-legacy-original", "meta.json"), "utf8"),
    );
    assert.equal(persisted.project_root, real(projectB));
    assert.equal(persisted.project_name, "project-b");
  } finally {
    cleanup(stateDir, rootDir);
  }
});

test("resolve project identity handles missing paths", () => {
  const stateDir = tmp();
  try {
    const missing = path.join(stateDir, "worktrees", "codex-gone");
    let [root, name] = jobs.resolveProjectIdentity(missing, {
      repo_root: path.join(stateDir, "real-project"),
    });
    assert.equal(root, safeRealpath(path.join(stateDir, "real-project")));
    assert.equal(name, "real-project");
    [root, name] = jobs.resolveProjectIdentity(missing, {
      original_cwd: path.join(stateDir, "fallen-back"),
    });
    assert.equal(root, safeRealpath(path.join(stateDir, "fallen-back")));
    assert.equal(name, "fallen-back");
    [root, name] = jobs.resolveProjectIdentity(missing, null);
    assert.equal(root, safeRealpath(missing));
    assert.equal(name, "codex-gone");
  } finally {
    cleanup(stateDir);
  }
});

// ---------------------------------------------------------------------------
// Smart default project selection
// ---------------------------------------------------------------------------

function seedJob(
  manager: jobs.JobManager,
  project: string,
  jobId: string,
  status: string,
  createdAt: number,
): void {
  const jobDir = path.join(manager.jobsDir, jobId);
  fs.mkdirSync(jobDir, { recursive: true });
  const root = real(project);
  manager._save_meta({
    job_id: jobId,
    task_title: jobId,
    executor: "codex",
    role: "implementer",
    mode: "read_only",
    status,
    created_at: createdAt,
    finished_at: status !== "running" ? createdAt : null,
    exit_code: status !== "running" ? 0 : null,
    session_id: null,
    project_root: root,
    project_name: path.basename(project),
    original_cwd: root,
    effective_cwd: root,
    stdout_path: path.join(jobDir, "stdout.log"),
    stderr_path: path.join(jobDir, "stderr.log"),
    last_msg_path: path.join(jobDir, "last_message.md"),
  });
}

/**
 * Inline dashboard read used by the project-resolution tests.
 *
 * A non-bare `open_side_panel` without an explicit owner is now deliberately
 * `unbound` (B1: it must never auto-follow another session), so these tests
 * exercise the same `getDashboardState` project resolution through the inline
 * `open_dashboard` surface instead.
 */
async function openSidePanel(srv: server.MCPServer): Promise<Dict> {
  const resp = response(await callTool(srv, "open_dashboard", {}));
  assert.equal(resp.result.isError, false);
  return resp.result.structuredContent;
}

test("open_side_panel surfaces deferred completions and dismiss_pending clears them", async () => {
  const stateDir = tmp();
  const projectDir = tmp();
  try {
    const conversation = "eeeeeeee-5555-4666-b777-888899990000";
    const manager = new jobs.JobManager(stateDir);
    const srv = new server.MCPServer(manager);
    seedJob(manager, projectDir, "codex-pending", "completed", Date.now() / 1000);
    fs.writeFileSync(
      manager.conversationBindingPath,
      JSON.stringify({ conversation_id: conversation, at: Date.now() / 1000 }),
      "utf8",
    );
    pending.addPendingCompletion(stateDir, {
      id: "codex-pending",
      job_id: "codex-pending",
      conversation_id: conversation,
      batch_id: null,
      task_title: "deferred work",
      status: "completed",
      summary: "finished while the user moved on",
      message: "[GeminIron] deferred work completed",
      created_at: Date.now() / 1000,
      wake_deferred_at: Date.now() / 1000,
      wake_deferred_reason: "user_moved_on",
      confirmed_at: null,
      confirmed_by: null,
    });

    const panel = response(
      await callTool(srv, "open_side_panel", { conversation_id: conversation }),
    ).result.structuredContent as Dict;
    assert.equal(panel.pending_completions_count, 1);
    assert.equal(panel.pending_completions[0].job_id, "codex-pending");
    const panelSummary = content(
      await callTool(srv, "open_side_panel", { conversation_id: conversation }),
    );
    assert.equal(panelSummary.pending_completions.length, 1);

    const dismissed = content(
      await callTool(srv, "app_job_action", {
        action: "dismiss_pending",
        conversation_id: conversation,
      }),
    );
    assert.equal(dismissed.ok, true);
    assert.equal(dismissed.confirmed.length, 1);
    assert.equal(pending.listPendingCompletions(stateDir, conversation).length, 0);
    assert.equal(pending.readPendingCompletions(stateDir).length, 0);

    const after = await openSidePanel(srv);
    assert.equal(after.pending_completions_count, 0);
  } finally {
    cleanup(stateDir, projectDir);
  }
});

test("prefers project with running jobs over saved context", async () => {
  const stateDir = tmp();
  const rootDir = tmp();
  try {
    const projectA = path.join(rootDir, "project-a");
    const projectB = path.join(rootDir, "project-b");
    fs.mkdirSync(projectA);
    fs.mkdirSync(projectB);
    const manager = new jobs.JobManager(stateDir);
    const srv = new server.MCPServer(manager);
    const now = Date.now() / 1000;
    seedJob(manager, projectA, "a-done", "completed", now - 100);
    seedJob(manager, projectB, "b-live", "running", now - 50);
    manager.saveActiveContext(real(projectA), "project-a", null);
    const state = await openSidePanel(srv);
    assert.equal(state.active_project.project_root, real(projectB));
    assert.deepEqual(state.jobs.map((job: Dict) => job.job_id), ["b-live"]);
  } finally {
    cleanup(stateDir, rootDir);
  }
});

test("saved context with running jobs is kept", async () => {
  const stateDir = tmp();
  const rootDir = tmp();
  try {
    const projectA = path.join(rootDir, "project-a");
    const projectB = path.join(rootDir, "project-b");
    fs.mkdirSync(projectA);
    fs.mkdirSync(projectB);
    const manager = new jobs.JobManager(stateDir);
    const srv = new server.MCPServer(manager);
    const now = Date.now() / 1000;
    seedJob(manager, projectA, "a-live", "running", now - 10);
    seedJob(manager, projectB, "b-live", "running", now);
    manager.saveActiveContext(real(projectA), "project-a", null);
    const state = await openSidePanel(srv);
    assert.equal(state.active_project.project_root, real(projectA));
  } finally {
    cleanup(stateDir, rootDir);
  }
});

test("no context prefers most recently updated project", async () => {
  const stateDir = tmp();
  const rootDir = tmp();
  try {
    const projectA = path.join(rootDir, "project-a");
    const projectB = path.join(rootDir, "project-b");
    fs.mkdirSync(projectA);
    fs.mkdirSync(projectB);
    const manager = new jobs.JobManager(stateDir);
    const srv = new server.MCPServer(manager);
    const now = Date.now() / 1000;
    seedJob(manager, projectA, "a-old", "completed", now - 100);
    seedJob(manager, projectB, "b-new", "completed", now);
    fs.rmSync(manager.activeContextPath, { force: true });
    const state = await openSidePanel(srv);
    assert.equal(state.active_project.project_root, real(projectB));
  } finally {
    cleanup(stateDir, rootDir);
  }
});

test("missing saved project falls back to latest", async () => {
  const stateDir = tmp();
  const rootDir = tmp();
  try {
    const projectB = path.join(rootDir, "project-b");
    fs.mkdirSync(projectB);
    const manager = new jobs.JobManager(stateDir);
    const srv = new server.MCPServer(manager);
    seedJob(manager, projectB, "b-done", "completed", Date.now() / 1000);
    manager.saveActiveContext(path.join(rootDir, "ghost-project"), "ghost", null);
    const state = await openSidePanel(srv);
    assert.equal(state.active_project.project_root, real(projectB));
  } finally {
    cleanup(stateDir, rootDir);
  }
});

// ---------------------------------------------------------------------------
// Batch scoping and titles
// ---------------------------------------------------------------------------

test("default scope is most recent batch", async () => {
  const stateDir = tmp();
  const projectDir = tmp();
  try {
    const manager = new jobs.JobManager(stateDir, { buildCliCommand: () => sleepCommand(0.02) });
    const old = await dispatchAndWait(manager, projectDir, { taskTitle: "Old", batchId: "batch-old" });
    await new Promise((resolve) => setTimeout(resolve, 20));
    const newer = await dispatchAndWait(manager, projectDir, { taskTitle: "New", batchId: "batch-new" });
    const state = manager.getDashboardState();
    assert.equal(state.batch_scope, "batch");
    assert.equal(state.focus_batch_id, "batch-new");
    assert.deepEqual(state.jobs.map((job: Dict) => job.job_id), [newer.job_id]);
    assert.deepEqual(new Set(state.batches.map((batch: Dict) => batch.batch_id)), new Set(["batch-old", "batch-new"]));
    assert.ok(!state.jobs.some((job: Dict) => job.job_id === old.job_id));
    const allBatches = manager.getDashboardState({ batchId: "__all__" });
    assert.equal(allBatches.batch_scope, "all");
    assert.equal(allBatches.focus_batch_id, null);
    assert.deepEqual(
      new Set(allBatches.jobs.map((job: Dict) => job.job_id)),
      new Set([old.job_id, newer.job_id]),
    );
  } finally {
    cleanup(stateDir, projectDir);
  }
});

test("explicit batch scope filters jobs", async () => {
  const stateDir = tmp();
  const projectDir = tmp();
  try {
    const manager = new jobs.JobManager(stateDir, { buildCliCommand: () => sleepCommand(0.02) });
    const old = await dispatchAndWait(manager, projectDir, { taskTitle: "Old", batchId: "batch-old" });
    await dispatchAndWait(manager, projectDir, { taskTitle: "New", batchId: "batch-new" });
    const state = manager.getDashboardState({ batchId: "batch-old" });
    assert.equal(state.focus_batch_id, "batch-old");
    assert.deepEqual(state.jobs.map((job: Dict) => job.job_id), [old.job_id]);
  } finally {
    cleanup(stateDir, projectDir);
  }
});

test("running job batch wins over newer terminal", async () => {
  const stateDir = tmp();
  const projectDir = tmp();
  try {
    const manager = new jobs.JobManager(stateDir, { buildCliCommand: () => sleepCommand(0.02) });
    const done = await dispatchAndWait(manager, projectDir, { taskTitle: "Done", batchId: "batch-done" });
    const running = await dispatchAndWait(manager, projectDir, { taskTitle: "Running", batchId: "batch-live" });
    const meta = manager.loadMeta(running.job_id);
    meta.status = "running";
    meta.finished_at = null;
    delete meta.pid;
    manager._save_meta(meta);
    const newerId = "codex-newer-terminal";
    const newerDir = path.join(manager.jobsDir, newerId);
    fs.mkdirSync(newerDir);
    manager._save_meta({
      job_id: newerId,
      task_title: "Newer",
      batch_id: "batch-newer",
      executor: "codex",
      role: "implementer",
      mode: "read_only",
      status: "completed",
      created_at: Date.now() / 1000 + 5,
      finished_at: Date.now() / 1000 + 5,
      exit_code: 0,
      session_id: null,
      effective_cwd: projectDir,
      stdout_path: path.join(newerDir, "stdout.log"),
      stderr_path: path.join(newerDir, "stderr.log"),
      last_msg_path: path.join(newerDir, "last_message.md"),
    });
    const state = manager.getDashboardState();
    assert.equal(state.focus_batch_id, "batch-live");
    assert.deepEqual(state.jobs.map((job: Dict) => job.job_id), [running.job_id]);
    assert.ok(!state.jobs.some((job: Dict) => job.job_id === done.job_id));
  } finally {
    cleanup(stateDir, projectDir);
  }
});

test("missing task title falls back to prompt not generic label", () => {
  const stateDir = tmp();
  const projectDir = tmp();
  try {
    const manager = new jobs.JobManager(stateDir);
    const jobId = "codex-untitled";
    const jobDir = path.join(manager.jobsDir, jobId);
    fs.mkdirSync(jobDir);
    const prompt =
      "[Role: Focused Implementer]\n" +
      "Complete the requested implementation cleanly, run relevant verification tests, " +
      "and end with a concise summary of changed files and test results.\n\n" +
      "#### Build the inline Agent Flow card\n" +
      "More detail follows here.";
    writeFile(path.join(jobDir, "prompt.txt"), prompt);
    manager._save_meta({
      job_id: jobId,
      executor: "codex",
      role: "implementer",
      mode: "read_only",
      status: "completed",
      created_at: Date.now() / 1000,
      finished_at: Date.now() / 1000,
      exit_code: 0,
      session_id: null,
      effective_cwd: projectDir,
      stdout_path: path.join(jobDir, "stdout.log"),
      stderr_path: path.join(jobDir, "stderr.log"),
      last_msg_path: path.join(jobDir, "last_message.md"),
    });
    const dashboardJob = manager._dashboard_job(manager.loadMeta(jobId));
    assert.equal(dashboardJob.task_title, "Build the inline Agent Flow card");

    const emptyId = "codex-empty-prompt";
    const emptyDir = path.join(manager.jobsDir, emptyId);
    fs.mkdirSync(emptyDir);
    writeFile(path.join(emptyDir, "prompt.txt"), "");
    manager._save_meta({
      job_id: emptyId,
      executor: "codex",
      role: "reviewer",
      mode: "read_only",
      status: "completed",
      created_at: Date.now() / 1000,
      finished_at: Date.now() / 1000,
      exit_code: 0,
      session_id: null,
      effective_cwd: projectDir,
      stdout_path: path.join(emptyDir, "stdout.log"),
      stderr_path: path.join(emptyDir, "stderr.log"),
      last_msg_path: path.join(emptyDir, "last_message.md"),
    });
    assert.equal(manager._dashboard_job(manager.loadMeta(emptyId)).task_title, "代码审校");
  } finally {
    cleanup(stateDir, projectDir);
  }
});

test("open dashboard persists resolved focus batch", async () => {
  const stateDir = tmp();
  const projectDir = tmp();
  try {
    const manager = new jobs.JobManager(stateDir, { buildCliCommand: () => sleepCommand(0.02) });
    const srv = new server.MCPServer(manager);
    await dispatchAndWait(manager, projectDir, { taskTitle: "Solo", batchId: "batch-solo" });
    const state = structured(await callTool(srv, "open_dashboard", { project_root: projectDir }));
    assert.equal(state.focus_batch_id, "batch-solo");
    const context = JSON.parse(fs.readFileSync(path.join(stateDir, "active_context.json"), "utf8"));
    assert.equal(context.batch_id, "batch-solo");
  } finally {
    cleanup(stateDir, projectDir);
  }
});

// ---------------------------------------------------------------------------
// End-to-end stdio
// ---------------------------------------------------------------------------

test("stdio end-to-end initialize tools resources ping", async () => {
  const stateDir = tmp();
  try {
    const serverPath = real("dist", "server.mjs");
    assert.ok(fs.existsSync(serverPath), "build dist/server.mjs before running npm test");
    const messages = [
      { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } },
      { jsonrpc: "2.0", id: 2, method: "tools/list" },
      { jsonrpc: "2.0", id: 3, method: "resources/list" },
      { jsonrpc: "2.0", id: 4, method: "ping" },
    ];
    const result = await runEntrypoint(
      [serverPath],
      messages.map((msg) => JSON.stringify(msg)).join("\n") + "\n",
      { PLUGIN_DATA: stateDir },
    );
    assert.equal(result.code, 0, result.stderr);
    const lines = result.stdout.trim().split("\n").filter(Boolean);
    assert.equal(lines.length, 4);
    const responses = lines.map((line) => JSON.parse(line));
    assert.equal(responses[0].result.protocolVersion, "2025-06-18");
    assert.equal(responses[0].result.serverInfo.name, "geminiron");
    assert.equal(responses[1].result.tools.length, 12);
    assert.equal(responses[2].result.resources.length, 2);
    assert.deepEqual(responses[3].result, {});
    assert.ok(lines.every((line: string) => line.startsWith("{") && line.endsWith("}")));
  } finally {
    cleanup(stateDir);
  }
});

test("stdio parse error and notification silence", async () => {
  const stateDir = tmp();
  try {
    const serverPath = real("dist", "server.mjs");
    const result = await runEntrypoint(
      [serverPath],
      "not-json\n" +
        JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) +
        "\n" +
        JSON.stringify({ jsonrpc: "2.0", id: 9, method: "ping" }) +
        "\n",
      { PLUGIN_DATA: stateDir },
    );
    const lines = result.stdout.trim().split("\n").filter(Boolean);
    assert.equal(lines.length, 2);
    const parseError = JSON.parse(lines[0]);
    assert.equal(parseError.id, null);
    assert.equal(parseError.error.code, -32700);
    assert.deepEqual(JSON.parse(lines[1]).result, {});
  } finally {
    cleanup(stateDir);
  }
});
