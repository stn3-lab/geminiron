import { test } from "vitest";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as jobs from "../jobs/jobs";
import * as server from "./server";
import { MCPServer } from "./server";
import {
  callTool,
  cleanup,
  content,
  real,
  response,
  structured,
  tmp,
  waitFor,
  withEnv,
} from "../../tests/helpers/serverHarness";
import {
  fakeCommand,
  jsonl,
  sleepCommand,
  writeFile,
} from "../../tests/helpers/fakeCli";
// Unit coverage for scheduler metadata persistence, resume inheritance, phase
// overrides and state-directory resolution.



type Dict = Record<string, any>;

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
          arguments: {
            executor: "claude",
            role: "explorer",
            prompt: "hi",
            cwd: projectDir,
            conversation_id: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa",
          },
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
