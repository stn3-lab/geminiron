// Incremental baseline diff: task-only change attribution that ignores WIP.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { spawnSync } from "node:child_process";

import * as git_ops from "../src/git_ops";
import * as jobs from "../src/jobs";

type Dict = Record<string, any>;

function tmp(prefix = "geminiron-incr-"): string {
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
  fs.writeFileSync(path.join(repo, "wip.txt"), "base\n", "utf8");
  git(repo, "add", "app.txt", "wip.txt");
  git(repo, "commit", "-m", "init");
  return repo;
}

test("incremental diff excludes pre-existing WIP and includes untracked files", () => {
  const root = tmp();
  try {
    const repo = initRepo(root);
    // Pre-existing dirty state: one modified file + one untracked file.
    fs.writeFileSync(path.join(repo, "wip.txt"), "user work in progress\n", "utf8");
    fs.writeFileSync(path.join(repo, "scratch-preexisting.txt"), "old\n", "utf8");
    const indexBefore = fs.readFileSync(path.join(repo, ".git", "index"));

    const baseline = git_ops.captureWorkspaceTree(repo);
    assert.ok(baseline, "baseline tree should be captured");

    // The real index must be byte-for-byte untouched by the snapshot.
    assert.deepEqual(fs.readFileSync(path.join(repo, ".git", "index")), indexBefore);

    // Task work: edit tracked, add a brand-new file, delete a tracked file.
    fs.writeFileSync(path.join(repo, "app.txt"), "v1\nv2\nv3\n", "utf8");
    fs.writeFileSync(path.join(repo, "new-task-file.txt"), "alpha\nbeta\n", "utf8");

    const summary = git_ops.getIncrementalDiffSummary(repo, baseline);
    assert.ok(summary);
    const changed = new Set(summary.changed_files);
    assert.ok(changed.has("app.txt"));
    assert.ok(changed.has("new-task-file.txt"));
    assert.ok(!changed.has("wip.txt"), "pre-existing WIP must not leak into the task diff");
    assert.ok(
      !changed.has("scratch-preexisting.txt"),
      "files the task did not touch must not appear",
    );
    const app = (summary.changed_file_stats ?? []).find((stat) => stat.path === "app.txt");
    assert.deepEqual(app, { path: "app.txt", additions: 2, deletions: 0 });
    const added = (summary.changed_file_stats ?? []).find(
      (stat) => stat.path === "new-task-file.txt",
    );
    assert.deepEqual(added, { path: "new-task-file.txt", additions: 2, deletions: 0 });
    assert.equal(summary.insertions, 4);
    assert.equal(summary.deletions, 0);
    assert.match(summary.diff_stat, /2 files changed/);

    // Existing WIP is still in the working tree; the snapshot never reverted it.
    assert.equal(fs.readFileSync(path.join(repo, "wip.txt"), "utf8"), "user work in progress\n");
  } finally {
    cleanup(root);
  }
});

test("incremental diff reports deletions and folds renames to the new path", () => {
  const root = tmp();
  try {
    const repo = initRepo(root);
    fs.writeFileSync(path.join(repo, "old-name.txt"), "one\ntwo\nthree\n", "utf8");
    git(repo, "add", "old-name.txt");
    git(repo, "commit", "-m", "add rename candidate");
    const baseline = git_ops.captureWorkspaceTree(repo);
    assert.ok(baseline);

    fs.renameSync(path.join(repo, "old-name.txt"), path.join(repo, "new-name.txt"));
    fs.rmSync(path.join(repo, "wip.txt"));
    const summary = git_ops.getIncrementalDiffSummary(repo, baseline);
    assert.ok(summary);
    const changed = new Set(summary.changed_files);
    assert.ok(changed.has("new-name.txt"));
    assert.ok(changed.has("wip.txt"), "a task deletion must be reported");
    assert.ok(!changed.has("old-name.txt"), "rename should be folded to its new path");
    const renamed = (summary.changed_file_stats ?? []).find(
      (stat) => stat.path === "new-name.txt",
    );
    assert.ok(renamed);
    assert.equal(renamed.additions, 0);
    assert.equal(renamed.deletions, 0);
  } finally {
    cleanup(root);
  }
});

test("job final_diff_summary freezes only the task's incremental changes", async () => {
  const stateDir = tmp();
  const root = tmp();
  try {
    const repo = initRepo(root);
    fs.writeFileSync(path.join(repo, "wip.txt"), "pre-existing edit\n", "utf8");
    const manager = new jobs.JobManager(stateDir, {
      buildCliCommand: () => [
        [
          process.execPath,
          "-e",
          "require('fs').writeFileSync('task-output.txt','hello\\nworld\\n')",
        ],
        null,
      ],
    });
    const job = manager.dispatchTask({
      executor: "codex",
      prompt: "write a file",
      cwd: repo,
      mode: "workspace_write",
      taskTitle: "incremental task",
      allowedPaths: ["task-output.txt"],
    });
    const meta = manager.loadMeta(job.job_id);
    assert.ok(meta.workspace_baseline?.tree, "baseline must be recorded at dispatch");
    await manager.waitOrPoll([job.job_id], 10);

    const final = manager.loadMeta(job.job_id);
    assert.equal(final.status, "completed");
    const summary = final.final_diff_summary as Dict;
    assert.ok(summary, "final_diff_summary must be persisted at finalize");
    assert.deepEqual(summary.changed_files, ["task-output.txt"]);
    assert.deepEqual(summary.changed_file_stats, [
      { path: "task-output.txt", additions: 2, deletions: 0 },
    ]);
    assert.equal(summary.insertions, 2);
    assert.equal(summary.deletions, 0);
    assert.ok(!summary.changed_files.includes("wip.txt"));

    const dashboard = manager.getDashboardState({
      projectRoot: repo,
      selectedJobId: job.job_id,
    });
    const row = dashboard.jobs.find((item: Dict) => item.job_id === job.job_id);
    assert.ok(row);
    assert.deepEqual(row.changed_files, ["task-output.txt"]);
    assert.equal(row.changed_files_count, 1);
    assert.match(row.diff_stat, /1 file changed/);
    const diffCheck = row.verification.checks.find(
      (check: Dict) => check.name === "diff_scope",
    );
    assert.equal(diffCheck.status, "passed");
    assert.deepEqual(row.verification.diff_scope.outside_allowed_paths, []);
  } finally {
    cleanup(stateDir, root);
  }
});

test("resume inherits the chain root's workspace baseline", async () => {
  const stateDir = tmp();
  const root = tmp();
  try {
    const repo = initRepo(root);
    const manager = new jobs.JobManager(stateDir, {
      buildCliCommand: () => [[process.execPath, "-e", "process.exit(0)"], null],
    });
    const first = manager.dispatchTask({
      executor: "codex",
      prompt: "first",
      cwd: repo,
      mode: "workspace_write",
      taskTitle: "first attempt",
    });
    await manager.waitOrPoll([first.job_id], 10);
    const firstMeta = manager.loadMeta(first.job_id);
    const baseline = firstMeta.workspace_baseline?.tree as string;
    assert.ok(baseline);

    // Resume needs a recorded session id; the fake CLI emits none.
    firstMeta.session_id = "session-root";
    manager._save_meta(firstMeta);

    const resumed = manager.resumeTask(first.job_id, "continue");
    const resumedMeta = manager.loadMeta(resumed.job_id);
    assert.equal(resumedMeta.workspace_baseline?.tree, baseline);
    await manager.waitOrPoll([resumed.job_id], 10);
  } finally {
    cleanup(stateDir, root);
  }
});
