import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { spawnSync } from "node:child_process";
import * as git_ops from "../jobs/git_ops";
import * as jobs from "../jobs/jobs";
import * as server from "./server";
import {
  callTool,
  cleanup,
  initRepo,
  response,
  structured,
  tmp,
  waitFor,
} from "../../tests/helpers/serverHarness";
import {
  sleepCommand,
  writeFile,
} from "../../tests/helpers/fakeCli";
// Unit coverage for Git worktree lifecycle through the MCP tools: create, apply,
// cleanup, merge, changed-file reporting and cleaned-worktree detail reads.



function dispatch(manager: jobs.JobManager, project: string, options: any = {}): any {
  return manager.dispatchTask({ prompt: "do the thing", cwd: project, ...options });
}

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
