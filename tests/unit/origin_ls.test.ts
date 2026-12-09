import { test } from "vitest";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { JobManager } from "../../src/jobs/jobs";

function tmp(prefix = "geminiron-origin-"): string {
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

function writeHub(daemonDir: string, pid: number, port: number, csrf: string): void {
  fs.mkdirSync(daemonDir, { recursive: true });
  fs.writeFileSync(
    path.join(daemonDir, `hub_${port}.json`),
    JSON.stringify({
      pid,
      httpPort: port,
      httpsPort: port + 1,
      lsVersion: "2.39.0",
      csrfToken: csrf,
    }),
  );
}

test("dispatch captures origin_ls and never persists the CSRF token", () => {
  const base = tmp();
  const state = path.join(base, "state");
  const appData = path.join(base, "antigravity");
  const project = path.join(base, "project");
  fs.mkdirSync(project, { recursive: true });
  try {
    writeHub(path.join(appData, "daemon"), process.pid, 6555, "csrf-do-not-persist");
    const manager = new JobManager(state, {
      pluginRoot: path.join(base, "plugins"),
      appDataDir: appData,
      env: {
        ANTIGRAVITY_LS_ADDRESS: "127.0.0.1:6555",
        ANTIGRAVITY_PROJECT_ID: project,
      },
      buildCliCommand: () => [[process.execPath, "-e", "0"], null],
    });
    const result = manager.dispatchTask({
      executor: "codex",
      prompt: "origin probe",
      cwd: project,
      projectRoot: project,
      originConversationId: "cccccccc-1111-4111-8111-111111111111",
    });
    const meta = manager.loadMeta(result.job_id);
    assert.equal(meta.origin_ls.http_port, 6555);
    assert.equal(meta.origin_ls.pid, process.pid);
    assert.equal(meta.origin_ls.ls_version, "2.39.0");
    assert.ok(typeof meta.origin_ls.captured_at === "number");
    const serialized = fs.readFileSync(path.join(manager.jobsDir, result.job_id, "meta.json"), "utf8");
    assert.ok(!serialized.includes("csrf-do-not-persist"));
    assert.ok(!serialized.includes("csrfToken"));
  } finally {
    cleanup(base);
  }
});

test("resume preserves a recorded origin_ls when no live hub is available", () => {
  const base = tmp();
  const state = path.join(base, "state");
  const appData = path.join(base, "antigravity");
  const project = path.join(base, "project");
  fs.mkdirSync(project, { recursive: true });
  try {
    const manager = new JobManager(state, {
      pluginRoot: path.join(base, "plugins"),
      appDataDir: appData,
      env: {},
      buildCliCommand: () => [[process.execPath, "-e", "0"], null],
    });
    const previous = {
      pid: 4321,
      http_port: 6432,
      https_port: null,
      hub_file: null,
      ls_version: "2.38.0",
      project_id: "project-x",
      workspace: project,
      captured_at: 1000,
    };
    manager._save_meta({
      job_id: "codex-origin-prev",
      executor: "codex",
      role: "implementer",
      mode: "workspace_write",
      status: "completed",
      session_id: "session-1",
      effective_cwd: project,
      project_root: project,
      project_name: "project",
      origin_conversation_id: "dddddddd-2222-4222-8222-222222222222",
      origin_ls: previous,
      created_at: 1000,
      finished_at: 1100,
      exit_code: 0,
    });
    const resumed = manager.resumeTask({
      jobId: "codex-origin-prev",
      prompt: "continue",
      originConversationId: "dddddddd-2222-4222-8222-222222222222",
    });
    const meta = manager.loadMeta(resumed.job_id);
    assert.deepEqual(meta.origin_ls, previous);
  } finally {
    cleanup(base);
  }
});
