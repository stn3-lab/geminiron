// Regression coverage for the independent cross-engine review findings:
// B1 (session scope), M1 (wake anchors), M2-M6 (pending inbox), M9/M10 (diff),
// and M7 (recoverable permission denials).

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { spawn, spawnSync } from "node:child_process";

import { classifyDshEvents } from "../src/jobs/dsh";
import * as git_ops from "../src/jobs/git_ops";
import * as jobs from "../src/jobs/jobs";
import * as pending from "../src/wake/pending_completions";
import * as notifier from "../src/wake/notifier";
import * as server from "../src/mcp/server";
import * as wake from "../src/wake/wake_anchor";

type Dict = Record<string, any>;

function tmp(prefix = "geminiron-review-"): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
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

function git(repo: string, ...args: string[]): void {
  const result = spawnSync("git", args, { cwd: repo, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr || result.stdout);
}

function initRepo(root: string): string {
  const repo = path.join(root, "repo");
  fs.mkdirSync(repo, { recursive: true });
  git(repo, "init");
  git(repo, "config", "user.email", "test@example.com");
  git(repo, "config", "user.name", "Tester");
  fs.writeFileSync(path.join(repo, "app.txt"), "v1\n", "utf8");
  git(repo, "add", "app.txt");
  git(repo, "commit", "-m", "init");
  return repo;
}

function seedMeta(manager: jobs.JobManager, meta: Dict): void {
  const jobId = String(meta.job_id);
  const jobDir = path.join(manager.jobsDir, jobId);
  fs.mkdirSync(jobDir, { recursive: true });
  const stdoutPath = path.join(jobDir, "stdout.log");
  const stderrPath = path.join(jobDir, "stderr.log");
  const lastMsgPath = path.join(jobDir, "last_message.md");
  fs.writeFileSync(stdoutPath, "", "utf8");
  fs.writeFileSync(stderrPath, "", "utf8");
  fs.writeFileSync(lastMsgPath, "", "utf8");
  manager._save_meta({
    executor: "codex",
    role: "implementer",
    mode: "workspace_write",
    status: "completed",
    created_at: 1000,
    finished_at: 1100,
    exit_code: 0,
    session_id: null,
    stdout_path: stdoutPath,
    stderr_path: stderrPath,
    last_msg_path: lastMsgPath,
    ...meta,
  });
}

function pendingItem(id: string, conversationId: string, createdAt = 1000): pending.PendingCompletion {
  return {
    id,
    job_id: id,
    conversation_id: conversationId,
    batch_id: null,
    task_title: id,
    status: "completed",
    summary: id,
    message: `[GeminIron] ${id} completed`,
    created_at: createdAt,
    wake_deferred_at: createdAt,
    wake_deferred_reason: "user_moved_on",
    confirmed_at: null,
    confirmed_by: null,
  };
}

async function callTool(
  srv: server.MCPServer,
  name: string,
  args: Dict = {},
): Promise<Dict> {
  const response = await srv.handleRequest({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name, arguments: args },
  });
  assert.ok(response, "expected a JSON-RPC response");
  return response as Dict;
}

function textContent(response: Dict): Dict {
  return JSON.parse(response.result.content[0].text);
}

async function waitForFile(filePath: string, timeoutMs = 3000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (fs.existsSync(filePath)) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`timed out waiting for ${filePath}`);
}

// ---------------------------------------------------------------------------
// B1: explicit session scope must never be downgraded by project/batch hints
// ---------------------------------------------------------------------------

test("B1 explicit session scope ignores project and batch hints", () => {
  const stateDir = tmp();
  const root = tmp();
  try {
    const projectA = path.join(root, "project-a");
    const projectB = path.join(root, "project-b");
    fs.mkdirSync(projectA);
    fs.mkdirSync(projectB);
    const conversationA = "aaaaaaaa-1111-4222-8333-444455556666";
    const conversationB = "bbbbbbbb-2222-4333-9444-555566667777";
    const manager = new jobs.JobManager(stateDir);
    seedMeta(manager, {
      job_id: "a-old",
      task_title: "A old batch",
      batch_id: "batch-old",
      project_root: projectA,
      project_name: "project-a",
      original_cwd: projectA,
      effective_cwd: projectA,
      origin_conversation_id: conversationA,
    });
    seedMeta(manager, {
      job_id: "a-new",
      task_title: "A new batch",
      batch_id: "batch-new",
      project_root: projectA,
      project_name: "project-a",
      original_cwd: projectA,
      effective_cwd: projectA,
      origin_conversation_id: conversationA,
    });
    seedMeta(manager, {
      job_id: "b-other",
      task_title: "Other session",
      batch_id: "batch-other",
      project_root: projectB,
      project_name: "project-b",
      original_cwd: projectB,
      effective_cwd: projectB,
      origin_conversation_id: conversationB,
    });

    // Both a focused project and a focused batch are supplied on purpose: an
    // explicit session scope must still span every batch and never leak B.
    const state = manager.getDashboardState({
      scope: "session",
      conversationId: conversationA,
      projectRoot: projectA,
      batchId: "batch-new",
    });
    assert.equal(state.session.scoped, true);
    assert.equal(state.batch_scope, "all");
    assert.equal(state.focus_batch_id, null);
    assert.deepEqual(
      new Set(state.jobs.map((job: Dict) => job.job_id)),
      new Set(["a-old", "a-new"]),
    );

    // The side-panel refresh action must forward the same scope fields.
    const refreshed = manager.appJobAction({
      action: "refresh",
      surface: "side_panel",
      scope: "session",
      conversationId: conversationA,
      projectRoot: projectA,
      batchId: "batch-new",
    });
    const refreshedState = refreshed._structured as Dict;
    assert.equal(refreshedState.session.scoped, true);
    assert.deepEqual(
      new Set(refreshedState.jobs.map((job: Dict) => job.job_id)),
      new Set(["a-old", "a-new"]),
    );
  } finally {
    cleanup(stateDir, root);
  }
});

// ---------------------------------------------------------------------------
// M1: wake anchors are real or null, never fabricated
// ---------------------------------------------------------------------------

test("M1 wake anchors require a readable transcript and real timestamps", () => {
  const appDataDir = tmp();
  try {
    const conversation = "cccccccc-3333-4444-a555-666677778888";
    const target = wake.wakeTranscriptPath(conversation, appDataDir);

    // Missing transcript: no anchor at all.
    assert.equal(wake.readWakeAnchor(conversation, { appDataDir, cache: false }), null);

    // USER_INPUT without a timestamp must keep last_user_ts null; the old code
    // filled it with the read-time clock, which looked like a new user turn.
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(
      target,
      `${JSON.stringify({ type: "USER_INPUT", content: "no timestamp" })}\n`,
      "utf8",
    );
    const noStamp = wake.readWakeAnchor(conversation, { appDataDir, cache: false });
    assert.ok(noStamp);
    assert.equal(noStamp.user_turns, 1);
    assert.equal(noStamp.last_user_ts, null);
    assert.equal(noStamp.reliable, true);

    // Missing/null anchors and unreliable anchors always fall back to a normal
    // (non-deferred) wake-up.
    assert.equal(wake.wakeAnchorAdvanced(null, noStamp), false);
    assert.equal(wake.wakeAnchorAdvanced(noStamp, null), false);
    assert.equal(
      wake.wakeAnchorAdvanced(
        { ...noStamp, reliable: false },
        { ...noStamp, user_turns: 2, reliable: false },
      ),
      false,
    );

    // Turn count wins; timestamps are only compared when both are real.
    assert.equal(
      wake.wakeAnchorAdvanced(noStamp, { ...noStamp, user_turns: 2 }),
      true,
    );
    assert.equal(
      wake.wakeAnchorAdvanced(
        { ...noStamp, last_user_ts: 1000 },
        { ...noStamp, last_user_ts: 1001 },
      ),
      true,
    );
    assert.equal(wake.wakeAnchorAdvanced(noStamp, { ...noStamp }), false);
  } finally {
    cleanup(appDataDir);
  }
});

// ---------------------------------------------------------------------------
// M2 + M6: report exactly the delivered batch in one merged wake-up
// ---------------------------------------------------------------------------

test("M2/M6 report confirms only the delivered ids and merges into one wake", async () => {
  const stateDir = tmp();
  try {
    const conversation = "dddddddd-4444-4555-b666-777788889999";
    pending.addPendingCompletion(stateDir, pendingItem("job-a", conversation, 1000));
    pending.addPendingCompletion(stateDir, pendingItem("job-b", conversation, 1001));

    const sends: string[] = [];
    const outcome = await notifier.reportPendingCompletions({
      stateDir,
      conversationId: conversation,
      ids: ["job-a", "job-b"],
      deliver: async (_conversation, message) => {
        sends.push(message);
        // Simulate a completion that lands while the wake-up is in flight.
        pending.addPendingCompletion(stateDir, pendingItem("job-concurrent", conversation, 1002));
        return { ok: true, detail: "" };
      },
    });
    assert.equal(outcome.ok, true);
    assert.equal(sends.length, 1, "N ids must cause exactly one wake-up");
    assert.match(sends[0], /job-a completed/);
    assert.match(sends[0], /job-b completed/);
    assert.deepEqual(
      new Set(outcome.reported.map((item) => item.id)),
      new Set(["job-a", "job-b"]),
    );

    const remaining = pending.listPendingCompletions(stateDir, conversation);
    assert.deepEqual(remaining.map((item) => item.id), ["job-concurrent"]);
  } finally {
    cleanup(stateDir);
  }
});

// ---------------------------------------------------------------------------
// M3 + M5: never clear the global inbox and surface real failures
// ---------------------------------------------------------------------------

test("M3/M5 confirm and server dismissal reject an unscoped wipe", async () => {
  const stateDir = tmp();
  try {
    const conversation = "eeeeeeee-5555-4666-b777-888899990000";
    pending.addPendingCompletion(stateDir, pendingItem("keep-me", conversation));

    assert.throws(
      () =>
        pending.confirmPendingCompletions(stateDir, {
          confirmedBy: "dismissed",
        }),
      /conversation or explicit id\/ids/,
    );
    assert.equal(pending.readPendingCompletions(stateDir).length, 1);

    const manager = new jobs.JobManager(stateDir);
    const srv = new server.MCPServer(manager);
    const response = await callTool(srv, "app_job_action", {
      action: "dismiss_pending",
    });
    assert.equal(response.result.isError, true);
    const body = textContent(response);
    assert.equal(body.ok, false);
    assert.match(String(body.detail), /conversation_id or pending_id/);
    assert.equal(pending.readPendingCompletions(stateDir).length, 1);

    // Explicit ids are allowed without a conversation.
    const withIds = await callTool(srv, "app_job_action", {
      action: "dismiss_pending",
      pending_ids: ["keep-me"],
    });
    assert.equal(withIds.result.isError, false);
    assert.equal(textContent(withIds).ok, true);
    assert.equal(pending.readPendingCompletions(stateDir).length, 0);
  } finally {
    cleanup(stateDir);
  }
});

// ---------------------------------------------------------------------------
// M4: cross-process O_EXCL lock with stale-lock takeover
// ---------------------------------------------------------------------------

test("M4 pending inbox lock serializes across processes and reclaims stale locks", async () => {
  const stateDir = tmp();
  try {
    const lockPath = pending.pendingCompletionsLockPath(stateDir);
    fs.mkdirSync(path.dirname(lockPath), { recursive: true });
    const child = spawn(
      process.execPath,
      [
        "-e",
        [
          "const fs=require('fs');",
          `const lock=${JSON.stringify(lockPath)};`,
          "fs.writeFileSync(lock,'child',{flag:'wx'});",
          "setTimeout(()=>{try{fs.rmSync(lock,{force:true})}catch{}},250);",
        ].join(""),
      ],
      { stdio: "ignore" },
    );
    try {
      await waitForFile(lockPath);
      const started = Date.now();
      pending.addPendingCompletion(stateDir, pendingItem("job-locked", "conversation-lock"));
      const waited = Date.now() - started;
      assert.ok(
        waited >= 150,
        `writer should wait for the live foreign lock (waited ${waited}ms)`,
      );
      assert.equal(pending.readPendingCompletions(stateDir).length, 1);
    } finally {
      child.kill();
    }

    // A stale lock must be atomically reclaimed instead of blocking forever.
    fs.writeFileSync(lockPath, "stale", "utf8");
    const old = Date.now() / 1000 - 20 * 60;
    fs.utimesSync(lockPath, old, old);
    pending.addPendingCompletion(stateDir, pendingItem("job-stale", "conversation-lock"));
    assert.equal(pending.readPendingCompletions(stateDir).length, 2);
    assert.equal(fs.existsSync(lockPath), false, "lock must be released after the write");
  } finally {
    cleanup(stateDir);
  }
});

// ---------------------------------------------------------------------------
// M7: recoverable permission denials do not poison a clean completion
// ---------------------------------------------------------------------------

test("M7 transient denied tool results recover when the final is clean", () => {
  const recovered = classifyDshEvents([
    { type: "tool_result", callId: "perm", status: "denied", result: "permission denied" },
    { type: "status", phase: "turn_end", reason: { kind: "completed" } },
    { type: "final", reason: { kind: "completed" }, text: "recovered" },
  ]);
  assert.equal(recovered.failed, false);
  assert.equal(recovered.failureReason, null);

  // An explicit review verdict remains fatal even with a clean final.
  const reviewDenied = classifyDshEvents([
    { type: "tool_result", callId: "review", review: { decision: "denied" }, result: "no" },
    { type: "final", reason: { kind: "completed" }, text: "done" },
  ]);
  assert.equal(reviewDenied.failed, true);
  assert.equal(reviewDenied.failureReason, "AUTO_REVIEW_DENIED");

  // A bare denial with no clean completion is still a failure.
  const neverRecovered = classifyDshEvents([
    { type: "tool_result", callId: "perm", status: "denied", result: "permission denied" },
  ]);
  assert.equal(neverRecovered.failed, true);
  assert.equal(neverRecovered.failureReason, "AUTO_REVIEW_DENIED");
});

// ---------------------------------------------------------------------------
// M9: non-ASCII paths stay readable in git status/diff/numstat
// ---------------------------------------------------------------------------

test("M9 non-ASCII paths are not C-quoted in status or diff output", () => {
  const root = tmp();
  try {
    const repo = initRepo(root);
    const relative = path.join("中文目录", "说明.txt");
    fs.mkdirSync(path.dirname(path.join(repo, relative)), { recursive: true });
    fs.writeFileSync(path.join(repo, relative), "第一行\n", "utf8");
    git(repo, "add", relative);
    git(repo, "commit", "-m", "add chinese path");
    fs.writeFileSync(path.join(repo, relative), "第一行\n第二行\n", "utf8");

    const summary = git_ops.getDiffSummary(repo, true);
    assert.ok(summary.is_git_repo);
    assert.ok(
      summary.changed_files.some((line) => line.includes(relative)),
      `status must expose the literal path, got ${JSON.stringify(summary.changed_files)}`,
    );
    assert.doesNotMatch(
      summary.changed_files.join("\n"),
      /\\[0-7]{3}/,
      "paths must not be octal-escaped",
    );
    const stat = (summary.changed_file_stats ?? []).find((entry) => entry.path === relative);
    assert.ok(stat, `numstat must use the literal path, got ${JSON.stringify(summary.changed_file_stats)}`);
    assert.equal(stat.additions, 1);
    assert.match(String(summary.diff), /第二行/);
  } finally {
    cleanup(root);
  }
});

// ---------------------------------------------------------------------------
// M10: terminal diff stays frozen even after the workspace moves on
// ---------------------------------------------------------------------------

test("M10 terminal includeDiff uses the frozen baseline..end_tree range", async () => {
  const stateDir = tmp();
  const root = tmp();
  try {
    const repo = initRepo(root);
    const manager = new jobs.JobManager(stateDir, {
      buildCliCommand: () => [
        [
          process.execPath,
          "-e",
          "require('fs').writeFileSync('task-output.txt','task line\\n')",
        ],
        null,
      ],
    });
    const job = manager.dispatchTask({
      executor: "codex",
      prompt: "write a file",
      cwd: repo,
      mode: "workspace_write",
      taskTitle: "frozen diff",
    });
    await manager.waitOrPoll([job.job_id], 10);
    const final = manager.loadMeta(job.job_id);
    assert.equal(final.status, "completed");
    const frozen = final.final_diff_summary as Dict;
    assert.ok(frozen?.baseline_tree);
    assert.ok(frozen?.end_tree);

    // Post-completion edits must not rewrite the terminal report.
    fs.writeFileSync(path.join(repo, "task-output.txt"), "task line\npost-completion\n", "utf8");
    fs.writeFileSync(path.join(repo, "after-finish.txt"), "late\n", "utf8");

    const details = manager.getTaskDetails(job.job_id, {
      includeDiff: true,
      diffMaxLines: 1000,
    });
    const diff = String(details.git?.diff ?? "");
    assert.match(diff, /task line/);
    assert.doesNotMatch(diff, /post-completion/);
    assert.doesNotMatch(diff, /after-finish/);
    assert.equal(details.git?.end_tree, frozen.end_tree);

    // The range helper itself also ignores the live workspace.
    const frozenRange = git_ops.getTreeRangeDiffSummary(
      repo,
      frozen.baseline_tree,
      frozen.end_tree,
      true,
      1000,
    );
    assert.ok(frozenRange);
    assert.match(String(frozenRange.diff), /task line/);
    assert.doesNotMatch(String(frozenRange.diff), /post-completion/);
  } finally {
    cleanup(stateDir, root);
  }
});

// ---------------------------------------------------------------------------
// M5/M6: the side panel sends one merged request and checks the real result
// ---------------------------------------------------------------------------

test("M5/M6 side panel pending actions use one pending_ids request and surface failures", () => {
  const adapter = fs.readFileSync(
    path.join(process.cwd(), "ui/src/cockpit/sidePanelAdapter.ts"),
    "utf8",
  );
  assert.match(adapter, /args\.pending_ids/);
  assert.match(adapter, /payload\.ok === false/);
  assert.doesNotMatch(adapter, /for \(const id of targets\)/);
  assert.doesNotMatch(adapter, /args\.pending_id = id/);

  const topo = fs.readFileSync(
    path.join(process.cwd(), "ui/src/cockpit/miniTopo.ts"),
    "utf8",
  );
  assert.match(topo, /data-pending-act="report"/);
  assert.match(topo, /data-pending-all="1"/);
  assert.match(topo, /pending\.failedReport/);
  assert.match(topo, /pending\.failedDismiss/);
});
