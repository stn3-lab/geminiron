// Fix 4: deterministic same-batch resolution for read-only explorer failures,
// plus explicit Main-Brain resolution via `manage_job(action: "resolve")`.
// A failed WRITE job must never be auto-resolved by either rule.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { buildCockpitState, attentionForJobs } from "../src/cockpit/cockpit_bridge";
import { ContextMonitor } from "../src/cockpit/context_monitor";
import { MCPServer } from "../src/mcp/server";
import * as jobs from "../src/jobs/jobs";

type Dict = Record<string, any>;

const NOW_MS = new Date(2026, 7, 8, 15, 0, 0).getTime();
const NOW_SEC = NOW_MS / 1000;
const CONV = "cccccccc-3333-4333-8333-cccccccccccc";
const BATCH = "batch-progress";

function tmp(prefix = "geminiron-batch-"): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function cleanup(...dirs: string[]): void {
  for (const dir of dirs) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
}

interface Fixture {
  base: string;
  antigravity: string;
  plugins: string;
  state: string;
  project: string;
  manager: jobs.JobManager;
  monitor: ContextMonitor;
}

function setup(): Fixture {
  const base = tmp();
  const antigravity = path.join(base, "antigravity");
  const plugins = path.join(base, "plugins");
  const state = path.join(base, "state");
  const project = path.join(base, "project");
  for (const dir of [
    path.join(antigravity, "brain"),
    path.join(antigravity, "mcp"),
    plugins,
    path.join(state, "jobs"),
    project,
  ]) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const manager = new jobs.JobManager(state, {
    pluginRoot: plugins,
    now: () => NOW_SEC,
    env: {},
  });
  const monitor = new ContextMonitor({
    antigravityDir: antigravity,
    pluginsDir: plugins,
    stateDir: state,
    clock: () => new Date(NOW_MS),
  });
  return { base, antigravity, plugins, state, project, manager, monitor };
}

function seedJob(fixture: Fixture, meta: Dict): Dict {
  const jobId = String(meta.job_id);
  const jobDir = path.join(fixture.manager.jobsDir, jobId);
  fs.mkdirSync(jobDir, { recursive: true });
  const full: Dict = {
    executor: "dsh",
    role: "implementer",
    mode: "workspace_write",
    status: "completed",
    batch_id: BATCH,
    origin_conversation_id: CONV,
    project_root: fixture.project,
    project_name: path.basename(fixture.project),
    root_job_id: jobId,
    created_at: NOW_SEC - 60,
    finished_at: NOW_SEC - 30,
    exit_code: 0,
    changed_files: [],
    changed_files_count: 0,
    stdout_path: path.join(jobDir, "stdout.log"),
    stderr_path: path.join(jobDir, "stderr.log"),
    last_msg_path: path.join(jobDir, "last_message.md"),
    ...meta,
  };
  fs.writeFileSync(full.stdout_path, "", "utf8");
  fs.writeFileSync(full.stderr_path, "", "utf8");
  fs.writeFileSync(full.last_msg_path, "", "utf8");
  fixture.manager._save_meta(full);
  return full;
}

function explorerFailure(fixture: Fixture, overrides: Dict = {}): Dict {
  return seedJob(fixture, {
    job_id: "explore-1",
    role: "explorer",
    mode: "read_only",
    status: "timed_out",
    changed_files: [],
    changed_files_count: 0,
    created_at: NOW_SEC - 120,
    finished_at: NOW_SEC - 100,
    exit_code: 124,
    ...overrides,
  });
}

function laterImplementer(fixture: Fixture, overrides: Dict = {}): Dict {
  return seedJob(fixture, {
    job_id: "impl-1",
    role: "implementer",
    mode: "workspace_write",
    phase: "execute",
    status: "completed",
    changed_files: ["src/app.ts"],
    changed_files_count: 1,
    created_at: NOW_SEC - 60,
    finished_at: NOW_SEC - 10,
    exit_code: 0,
    depends_on: ["explore-1"],
    ...overrides,
  });
}

function attention(fixture: Fixture): Map<string, Dict> {
  const metas = fixture.manager._load_all_metas();
  const allJobs = metas.map((meta) => fixture.manager._dashboardJob(meta));
  return attentionForJobs(allJobs, {
    stateDir: fixture.state,
    conversationId: CONV,
    now: NOW_SEC,
  }) as Map<string, Dict>;
}

/* ------------------------------------------------------------------ *
 * Same-batch read-only supersession
 * ------------------------------------------------------------------ */

test("a later completed implementer auto-resolves an earlier failed read-only explorer", () => {
  const fixture = setup();
  try {
    explorerFailure(fixture);
    laterImplementer(fixture);
    const entry = attention(fixture).get("explore-1")!;
    assert.equal(entry.active, false);
    assert.equal(entry.resolved, true);
    assert.equal(entry.resolved_by, "batch_progressed");
    assert.equal(entry.resolved_by_job_id, "impl-1");
    assert.equal(entry.code, "failed");

    // The cockpit agrees: no open attention, no hotspot for the explorer.
    const state = buildCockpitState(fixture.manager, fixture.monitor, {
      projectRoot: fixture.project,
      scope: "session",
      conversationId: CONV,
    });
    assert.equal(state.attention_open_count, 0);
    const node = state.topology.nodes.find((entry) => entry.id === "explore-1")!;
    assert.equal(node.attention.active, false);
    assert.equal(node.attention.resolved_by, "batch_progressed");
  } finally {
    cleanup(fixture.base);
  }
});

test("a read-only non-explorer role (implementer/reviewer) never auto-resolves", () => {
  const fixture = setup();
  try {
    explorerFailure(fixture, { job_id: "readonly-impl", role: "implementer", mode: "read_only" });
    laterImplementer(fixture, { depends_on: [] });
    const entry = attention(fixture).get("readonly-impl")!;
    assert.equal(entry.active, true, "only the explorer role may be auto-resolved");
    assert.notEqual(entry.resolved_by, "batch_progressed");
  } finally {
    cleanup(fixture.base);
  }
});

test("a failed reviewer is NOT auto-resolved by a later completed implementer", () => {
  const fixture = setup();
  try {
    seedJob(fixture, {
      job_id: "review-1",
      role: "reviewer",
      mode: "read_only",
      phase: "review",
      status: "failed",
      changed_files: [],
      changed_files_count: 0,
      created_at: NOW_SEC - 120,
      finished_at: NOW_SEC - 100,
      exit_code: 1,
    });
    laterImplementer(fixture, { depends_on: [] });
    const entry = attention(fixture).get("review-1")!;
    assert.equal(entry.active, true, "a failed review is the batch's safety gate");
    assert.equal(entry.resolved, false);
    assert.notEqual(entry.resolved_by, "batch_progressed");
    assert.equal(entry.code, "failed");

    const state = buildCockpitState(fixture.manager, fixture.monitor, {
      projectRoot: fixture.project,
      scope: "session",
      conversationId: CONV,
    });
    assert.equal(state.attention_open_count, 1);
  } finally {
    cleanup(fixture.base);
  }
});

test("a reviewer may still be resolved explicitly via depends_on or manage_job(resolve)", async () => {
  const fixture = setup();
  try {
    seedJob(fixture, {
      job_id: "review-explicit",
      role: "reviewer",
      mode: "read_only",
      phase: "review",
      status: "failed",
      changed_files: [],
      changed_files_count: 0,
      created_at: NOW_SEC - 120,
      finished_at: NOW_SEC - 100,
      exit_code: 1,
    });
    // Explicit downstream fix: an implementer that names the review dependency.
    laterImplementer(fixture, { depends_on: ["review-explicit"] });
    const explicitEntry = attention(fixture).get("review-explicit")!;
    assert.equal(explicitEntry.active, false);
    assert.equal(explicitEntry.resolved_by, "downstream");

    // Brain verdict path still works too.
    const srv = new MCPServer(fixture.manager, fixture.monitor);
    const resolved = await srv.handleRequest({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "manage_job",
        arguments: { action: "resolve", job_id: "review-explicit", reason: "re-reviewed" },
      },
    });
    const payload = JSON.parse(String(resolved?.result?.content?.[0]?.text ?? "{}")) as Dict;
    assert.equal(payload.resolved, true);
    assert.equal(attention(fixture).get("review-explicit")!.resolved_by, "brain");
  } finally {
    cleanup(fixture.base);
  }
});

test("an explorer without a read-only mode is never auto-resolved by batch progress", () => {
  const fixture = setup();
  try {
    explorerFailure(fixture, { job_id: "explore-write", mode: "workspace_write" });
    laterImplementer(fixture, { depends_on: [] });
    const entry = attention(fixture).get("explore-write")!;
    assert.equal(entry.active, true);
    assert.notEqual(entry.resolved_by, "batch_progressed");
  } finally {
    cleanup(fixture.base);
  }
});

test("a failed WRITE/implementer job is never auto-resolved by batch progress", () => {
  const fixture = setup();
  try {
    seedJob(fixture, {
      job_id: "write-fail",
      role: "implementer",
      mode: "workspace_write",
      phase: "execute",
      status: "failed",
      changed_files: ["src/broken.ts"],
      changed_files_count: 1,
      created_at: NOW_SEC - 120,
      finished_at: NOW_SEC - 100,
      exit_code: 1,
    });
    // Deliberately no `depends_on`: the pre-existing downstream rule cannot
    // fire, so only the new same-batch rule is under test.
    laterImplementer(fixture, { depends_on: [] });
    const entry = attention(fixture).get("write-fail")!;
    assert.equal(entry.active, true, "a broken write still needs the Brain/human");
    assert.equal(entry.resolved, false);
    assert.notEqual(entry.resolved_by, "batch_progressed");
  } finally {
    cleanup(fixture.base);
  }
});

test("an explorer that produced a diff is treated as a write and stays active", () => {
  const fixture = setup();
  try {
    explorerFailure(fixture, {
      job_id: "explore-dirty",
      changed_files: ["src/accidental.ts"],
      changed_files_count: 1,
    });
    laterImplementer(fixture, { depends_on: [] });
    const entry = attention(fixture).get("explore-dirty")!;
    assert.equal(entry.active, true);
    assert.notEqual(entry.resolved_by, "batch_progressed");
  } finally {
    cleanup(fixture.base);
  }
});

test("progress in a different batch or a later time does not resolve the explorer", () => {
  const fixture = setup();
  try {
    explorerFailure(fixture);
    // A completed implementer that finished *before* the explorer did.
    laterImplementer(fixture, {
      batch_id: "another-batch",
      created_at: NOW_SEC - 300,
      finished_at: NOW_SEC - 200,
    });
    const entry = attention(fixture).get("explore-1")!;
    assert.equal(entry.active, true);
    assert.notEqual(entry.resolved_by, "batch_progressed");

    // Same batch, but the implementation finished before the explorer failed.
    const second = setup();
    try {
      explorerFailure(second);
      laterImplementer(second, {
        created_at: NOW_SEC - 300,
        finished_at: NOW_SEC - 200,
      });
      const secondEntry = attention(second).get("explore-1")!;
      assert.equal(secondEntry.active, true);
      assert.notEqual(secondEntry.resolved_by, "batch_progressed");
    } finally {
      cleanup(second.base);
    }
  } finally {
    cleanup(fixture.base);
  }
});

/* ------------------------------------------------------------------ *
 * Main-Brain resolve
 * ------------------------------------------------------------------ */

test("manage_job(resolve) persists the brain verdict and clears attention", async () => {
  const fixture = setup();
  try {
    seedJob(fixture, {
      job_id: "write-fail",
      role: "implementer",
      mode: "workspace_write",
      status: "failed",
      changed_files: [],
      changed_files_count: 0,
      exit_code: 2,
    });
    const srv = new MCPServer(fixture.manager, fixture.monitor);

    const before = attention(fixture).get("write-fail")!;
    assert.equal(before.active, true);

    const response = await srv.handleRequest({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "manage_job",
        arguments: {
          action: "resolve",
          job_id: "write-fail",
          reason: "superseded by the new executor contract",
        },
      },
    });
    const result = JSON.parse(
      String(response?.result?.content?.[0]?.text ?? "{}"),
    ) as Dict;
    assert.equal(result.resolved, true);
    assert.equal(result.resolved_by_brain, true);
    assert.equal(result.resolved_reason, "superseded by the new executor contract");
    assert.equal(result.resolved_at, NOW_SEC);

    const meta = fixture.manager.loadMeta("write-fail");
    assert.equal(meta.resolved_by_brain, true);
    assert.equal(meta.resolved_reason, "superseded by the new executor contract");
    assert.equal(meta.resolved_at, NOW_SEC);
    assert.equal(meta.resolved_by, "brain");

    const after = attention(fixture).get("write-fail")!;
    assert.equal(after.active, false);
    assert.equal(after.resolved, true);
    assert.equal(after.resolved_by, "brain");
    assert.equal(after.resolved_by_job_id, "write-fail");

    const state = buildCockpitState(fixture.manager, fixture.monitor, {
      projectRoot: fixture.project,
      scope: "session",
      conversationId: CONV,
    });
    assert.equal(state.attention_open_count, 0);

    // Survives a fresh read: resolution is persisted, not in-memory.
    const reread = attention(fixture).get("write-fail")!;
    assert.equal(reread.resolved_by, "brain");
  } finally {
    cleanup(fixture.base);
  }
});

test("manage_job(resolve) refuses a running or already-completed job", async () => {
  const fixture = setup();
  try {
    seedJob(fixture, { job_id: "live", status: "running", finished_at: null, exit_code: null });
    seedJob(fixture, { job_id: "done", status: "completed" });
    const srv = new MCPServer(fixture.manager, fixture.monitor);

    for (const jobId of ["live", "done"]) {
      const response = await srv.handleRequest({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: "manage_job",
          arguments: { action: "resolve", job_id: jobId },
        },
      });
      assert.equal(response?.result?.isError, true, `${jobId} must be refused`);
      assert.match(
        String(response?.result?.content?.[0]?.text ?? ""),
        /only failed, timed_out, interrupted, or canceled jobs/,
      );
      assert.equal(fixture.manager.loadMeta(jobId).resolved_by_brain, undefined);
    }
  } finally {
    cleanup(fixture.base);
  }
});

test("manage_job exposes `resolve` in its schema and its reason argument", async () => {
  const stateDir = tmp();
  try {
    const srv = new MCPServer(new jobs.JobManager(stateDir));
    const listed = await srv.handleRequest({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/list",
      params: {},
    });
    const tools = (listed?.result?.tools ?? []) as Dict[];
    const manage = tools.find((tool) => tool.name === "manage_job")!;
    assert.deepEqual(manage.inputSchema.properties.action.enum, [
      "list",
      "cancel",
      "cleanup_worktree",
      "resolve",
    ]);
    assert.equal(manage.inputSchema.properties.reason.type, "string");
  } finally {
    cleanup(stateDir);
  }
});

test("no user-facing Dismiss button is introduced for attention", () => {
  const root = process.cwd();
  for (const relative of [
    "ui/src/cockpit/cockpitView.ts",
    "ui/src/cockpit/gitGraphView.ts",
    "ui/src/cockpit/miniTopo.ts",
    "ui/src/cockpit/failureDiagnostics.ts",
    "ui/src/sidePanel.ts",
  ]) {
    const source = fs.readFileSync(path.join(root, relative), "utf8");
    assert.doesNotMatch(
      source,
      /data-(?:dismiss|resolve)-attention|>\s*(?:Dismiss|忽略|手动解除)\s*</i,
      `${relative} must not add a manual dismiss/resolve control`,
    );
  }
});
