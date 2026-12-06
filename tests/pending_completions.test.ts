// Deferred-completion inbox lifecycle:
// - newer batches prune only older-batch zombies (same-batch siblings survive),
// - get_task_details / resume_task auto-confirm the targeted job,
// - the transition notifies sidebar-title listeners.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { JobManager } from "../src/jobs/jobs";
import {
  addPendingCompletion,
  autoConfirmPendingForJob,
  listPendingCompletions,
  pruneStalePendingCompletions,
  readPendingCompletions,
  writePendingCompletions,
  type PendingCompletion,
} from "../src/wake/pending_completions";

const CONV = "cccccccc-3333-4333-8333-cccccccccccc";
const NOW = 1_700_000_000;

function tmp(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "geminiron-pending-"));
}

function cleanup(dir: string): void {
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    // ignore
  }
}

function seedJob(stateDir: string, meta: Record<string, any>): void {
  const jobDir = path.join(stateDir, "jobs", String(meta.job_id));
  fs.mkdirSync(jobDir, { recursive: true });
  fs.writeFileSync(
    path.join(jobDir, "meta.json"),
    JSON.stringify({
      executor: "codex",
      role: "implementer",
      mode: "workspace_write",
      origin_conversation_id: CONV,
      status: "completed",
      exit_code: 0,
      created_at: NOW - 60,
      finished_at: NOW - 30,
      changed_files: [],
      changed_files_count: 0,
      ...meta,
    }),
    "utf8",
  );
}

function item(overrides: Partial<PendingCompletion> = {}): PendingCompletion {
  return {
    id: "pending-old",
    job_id: "pending-old",
    conversation_id: CONV,
    batch_id: "batch-old",
    task_title: "Old deferred task",
    status: "completed",
    summary: "done",
    message: "done",
    created_at: NOW - 120,
    wake_deferred_at: NOW - 90,
    wake_deferred_reason: "user_moved_on",
    confirmed_at: null,
    confirmed_by: null,
    ...overrides,
  };
}

test("newer batch prunes older-batch pending entries but never same-batch siblings", () => {
  const stateDir = tmp();
  try {
    seedJob(stateDir, { job_id: "old-1", batch_id: "batch-old", created_at: NOW - 200 });
    seedJob(stateDir, { job_id: "new-1", batch_id: "batch-new", created_at: NOW - 20 });
    writePendingCompletions(stateDir, [
      item({ id: "stale", job_id: "stale", batch_id: "batch-old", wake_deferred_at: NOW - 90 }),
      item({ id: "same", job_id: "same", batch_id: "batch-new", wake_deferred_at: NOW - 90 }),
    ]);

    const pruned = pruneStalePendingCompletions(stateDir, CONV);
    assert.deepEqual(pruned.map((entry) => entry.id), ["stale"]);
    const left = readPendingCompletions(stateDir);
    assert.deepEqual(left.map((entry) => entry.id), ["same"], "same-batch sibling survives");
  } finally {
    cleanup(stateDir);
  }
});

test("a new batch that started before the deferral does not prune", () => {
  const stateDir = tmp();
  try {
    seedJob(stateDir, { job_id: "old", batch_id: "batch-old", created_at: NOW - 300 });
    seedJob(stateDir, { job_id: "new", batch_id: "batch-new", created_at: NOW - 200 });
    writePendingCompletions(stateDir, [
      item({ id: "fresh", job_id: "fresh", batch_id: "batch-old", wake_deferred_at: NOW - 50 }),
    ]);
    assert.deepEqual(pruneStalePendingCompletions(stateDir, CONV), []);
    assert.equal(listPendingCompletions(stateDir, CONV).length, 1);
  } finally {
    cleanup(stateDir);
  }
});

test("a newer batch started after wake_deferred_at prunes an older-batch item", () => {
  const stateDir = tmp();
  try {
    seedJob(stateDir, { job_id: "old", batch_id: "batch-old", created_at: NOW - 300 });
    // Strictly after the pending item's deferral tick.
    seedJob(stateDir, { job_id: "new", batch_id: "batch-new", created_at: NOW - 20 });
    writePendingCompletions(stateDir, [
      item({
        id: "stale",
        job_id: "stale",
        batch_id: "batch-old",
        created_at: NOW - 200,
        wake_deferred_at: NOW - 90,
      }),
    ]);
    assert.deepEqual(
      pruneStalePendingCompletions(stateDir, CONV).map((entry) => entry.id),
      ["stale"],
    );
  } finally {
    cleanup(stateDir);
  }
});

test("a sibling batch started before wake_deferred_at never prunes prematurely", () => {
  const stateDir = tmp();
  try {
    seedJob(stateDir, { job_id: "old", batch_id: "batch-old", created_at: NOW - 300 });
    // Started after the job completed but BEFORE it was deferred: same wave.
    seedJob(stateDir, { job_id: "sibling", batch_id: "batch-sibling", created_at: NOW - 100 });
    writePendingCompletions(stateDir, [
      item({
        id: "still-actionable",
        job_id: "still-actionable",
        batch_id: "batch-old",
        created_at: NOW - 120,
        wake_deferred_at: NOW - 90,
      }),
    ]);
    assert.deepEqual(pruneStalePendingCompletions(stateDir, CONV), []);
    assert.equal(listPendingCompletions(stateDir, CONV).length, 1);
  } finally {
    cleanup(stateDir);
  }
});

test("non-positive wake_deferred_at falls back to created_at", () => {
  const stateDir = tmp();
  try {
    seedJob(stateDir, { job_id: "old", batch_id: "batch-old", created_at: NOW - 300 });
    seedJob(stateDir, { job_id: "new", batch_id: "batch-new", created_at: NOW - 100 });
    writePendingCompletions(stateDir, [
      item({
        id: "fallback-stale",
        job_id: "fallback-stale",
        batch_id: "batch-old",
        created_at: NOW - 200,
        wake_deferred_at: 0,
      }),
      item({
        id: "fallback-fresh",
        job_id: "fallback-fresh",
        batch_id: "batch-old",
        created_at: NOW - 50,
        wake_deferred_at: 0,
      }),
    ]);
    assert.deepEqual(
      pruneStalePendingCompletions(stateDir, CONV).map((entry) => entry.id),
      ["fallback-stale"],
    );
  } finally {
    cleanup(stateDir);
  }
});

test("unbatched pending items survive a later unrelated batch (null and blank)", () => {
  const stateDir = tmp();
  try {
    seedJob(stateDir, { job_id: "unbatched-job", batch_id: null, created_at: NOW - 300 });
    seedJob(stateDir, { job_id: "later", batch_id: "batch-later", created_at: NOW - 10 });
    writePendingCompletions(stateDir, [
      item({
        id: "null-batch",
        job_id: "null-batch",
        batch_id: null,
        created_at: NOW - 200,
        wake_deferred_at: NOW - 100,
      }),
      item({
        id: "blank-batch",
        job_id: "blank-batch",
        batch_id: "   ",
        created_at: NOW - 200,
        wake_deferred_at: NOW - 100,
      }),
    ]);

    assert.deepEqual(pruneStalePendingCompletions(stateDir, CONV), []);
    assert.deepEqual(
      listPendingCompletions(stateDir, CONV).map((entry) => entry.id).sort(),
      ["blank-batch", "null-batch"],
      "unbatched completions are never silently dropped",
    );
  } finally {
    cleanup(stateDir);
  }
});

test("autoConfirmPendingForJob removes exactly the targeted entry", () => {
  const stateDir = tmp();
  try {
    writePendingCompletions(stateDir, [
      item({ id: "target", job_id: "target" }),
      item({ id: "other", job_id: "other" }),
    ]);
    const confirmed = autoConfirmPendingForJob(stateDir, "target");
    assert.deepEqual(confirmed.map((entry) => entry.id), ["target"]);
    assert.deepEqual(
      listPendingCompletions(stateDir, CONV).map((entry) => entry.id),
      ["other"],
    );
    assert.deepEqual(autoConfirmPendingForJob(stateDir, "missing"), []);
  } finally {
    cleanup(stateDir);
  }
});

function seedManagerJob(
  stateDir: string,
  jobId: string,
  meta: Record<string, any> = {},
): JobManager {
  const manager = new JobManager(stateDir, { env: {}, now: () => NOW });
  const jobDir = path.join(stateDir, "jobs", jobId);
  fs.mkdirSync(jobDir, { recursive: true });
  const stdoutPath = path.join(jobDir, "stdout.log");
  const stderrPath = path.join(jobDir, "stderr.log");
  const lastMsgPath = path.join(jobDir, "last_message.md");
  fs.writeFileSync(stdoutPath, "", "utf8");
  fs.writeFileSync(stderrPath, "", "utf8");
  fs.writeFileSync(lastMsgPath, "", "utf8");
  manager._save_meta({
    job_id: jobId,
    executor: "codex",
    role: "implementer",
    mode: "workspace_write",
    status: "completed",
    created_at: NOW - 30,
    finished_at: NOW - 10,
    exit_code: 0,
    origin_conversation_id: CONV,
    batch_id: "batch-1",
    effective_cwd: stateDir,
    stdout_path: stdoutPath,
    stderr_path: stderrPath,
    last_msg_path: lastMsgPath,
    ...meta,
  });
  return manager;
}

test("get_task_details auto-confirms a pending completion for that job", () => {
  const stateDir = tmp();
  try {
    const manager = seedManagerJob(stateDir, "job-details");
    addPendingCompletion(stateDir, item({ id: "job-details", job_id: "job-details" }));
    manager.get_task_details("job-details");
    assert.equal(listPendingCompletions(stateDir, CONV).length, 0);
  } finally {
    cleanup(stateDir);
  }
});

test("resume_task auto-confirms the pending entry even when resume then rejects", () => {
  const stateDir = tmp();
  try {
    // No session_id: resume rejects after the acknowledgement point.
    const manager = seedManagerJob(stateDir, "job-resume", { session_id: null });
    addPendingCompletion(stateDir, item({ id: "job-resume", job_id: "job-resume" }));
    assert.throws(
      () => manager.resumeTask({ jobId: "job-resume", prompt: "continue" }),
      /no recorded session_id/i,
    );
    assert.equal(listPendingCompletions(stateDir, CONV).length, 0);
  } finally {
    cleanup(stateDir);
  }
});

test("adding a pending completion notifies the sidebar-title lifecycle", async () => {
  const stateDir = tmp();
  try {
    const sidebar = await import("../src/cockpit/sidebar_title");
    addPendingCompletion(stateDir, item({ batch_id: "batch-1" }));
    // No running/attention jobs on disk, so the resolver's third state applies.
    assert.equal(
      sidebar.computeDesiredSidebarPrefix([], {
        stateDir,
        conversationId: CONV,
        now: NOW,
      }),
      "🔔 ",
    );
  } finally {
    cleanup(stateDir);
  }
});
