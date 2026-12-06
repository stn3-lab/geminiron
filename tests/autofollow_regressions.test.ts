// Cross-project Auto-follow regressions:
// 1. UI/read-only polls must never touch panel_active_session.json.
// 2. auto_follow switches from Project A to the freshest Project B session,
//    scopes jobs/context/project to B, and exposes cross-project recents.
// 3. Non-auto explicit project_root reads keep strict A/B isolation.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { MCPServer } from "../src/mcp/server";
import { ContextMonitor } from "../src/cockpit/context_monitor";
import { JobManager } from "../src/jobs/jobs";
import {
  readPanelActiveSessions,
  recordPanelActiveSession,
} from "../src/shared/panel_session";

type Dict = Record<string, any>;

const NOW_MS = new Date(2026, 4, 1, 12, 0, 0).getTime();
const NOW_SEC = NOW_MS / 1000;
const CONV_A = "11111111-1111-4111-8111-111111111111";
const CONV_B = "22222222-2222-4222-8222-222222222222";

function tmp(prefix = "geminiron-autofollow-"): string {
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
  projectA: string;
  projectB: string;
  manager: JobManager;
  monitor: ContextMonitor;
}

function setup(): Fixture {
  const base = tmp();
  const antigravity = path.join(base, "antigravity");
  const plugins = path.join(base, "plugins");
  const state = path.join(base, "state");
  let projectA = path.join(base, "geminiron");
  let projectB = path.join(base, "shorts", "02");
  for (const dir of [
    path.join(antigravity, "brain"),
    path.join(antigravity, "annotations"),
    path.join(antigravity, "mcp"),
    path.join(antigravity, "builtin", "skills"),
    plugins,
    path.join(state, "jobs"),
    projectA,
    projectB,
  ]) {
    fs.mkdirSync(dir, { recursive: true });
  }
  projectA = fs.realpathSync(projectA);
  projectB = fs.realpathSync(projectB);
  const manager = new JobManager(state, {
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
  return {
    base,
    antigravity,
    plugins,
    state,
    projectA,
    projectB,
    manager,
    monitor,
  };
}

function plannerStep(index: number, createdMs: number): Dict {
  return {
    step_index: index,
    source: "MODEL",
    type: "PLANNER_RESPONSE",
    status: "DONE",
    created_at: new Date(createdMs).toISOString(),
    model: "gemini-3-pro",
    input_tokens: 1_000,
    cache_read_tokens: 100,
    output_tokens: 50,
    content: "Worked on the task.",
  };
}

function writeTranscript(
  fixture: Fixture,
  conversationId: string,
  steps: Dict[],
): void {
  const target = path.join(
    fixture.antigravity,
    "brain",
    conversationId,
    ".system_generated",
    "logs",
    "transcript.jsonl",
  );
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(
    target,
    steps.length ? `${steps.map((step) => JSON.stringify(step)).join("\n")}\n` : "",
    "utf8",
  );
}

function seedJob(fixture: Fixture, meta: Dict): void {
  const jobId = String(meta.job_id);
  const jobDir = path.join(fixture.manager.jobsDir, jobId);
  fs.mkdirSync(jobDir, { recursive: true });
  const full: Dict = {
    executor: "codex",
    role: "implementer",
    mode: "workspace_write",
    status: "completed",
    created_at: NOW_SEC - 60,
    updated_at: NOW_SEC - 30,
    finished_at: NOW_SEC - 20,
    exit_code: 0,
    effective_cwd: fixture.projectA,
    project_root: fixture.projectA,
    project_name: path.basename(fixture.projectA),
    batch_id: "batch-autofollow",
    root_job_id: jobId,
    stdout_path: path.join(jobDir, "stdout.log"),
    stderr_path: path.join(jobDir, "stderr.log"),
    last_msg_path: path.join(jobDir, "last_message.md"),
    ...meta,
  };
  fs.writeFileSync(full.stdout_path, "", "utf8");
  fs.writeFileSync(full.stderr_path, "", "utf8");
  fs.writeFileSync(full.last_msg_path, "", "utf8");
  fixture.manager._save_meta(full);
}

function bindConversation(fixture: Fixture, conversationId: string, at: number): void {
  fs.writeFileSync(
    fixture.manager.conversationBindingPath,
    JSON.stringify({ conversation_id: conversationId, at }),
    "utf8",
  );
}

function panelSnapshot(fixture: Fixture): Dict {
  return JSON.parse(
    fs.readFileSync(path.join(fixture.state, "panel_active_session.json"), "utf8"),
  );
}

async function callTool(
  server: MCPServer,
  name: string,
  args: Dict,
  meta: Dict = {},
): Promise<Dict> {
  const response = await server.handleRequest({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name, arguments: args, _meta: meta },
  });
  return response?.result?.structuredContent as Dict;
}

function seedTwoProjects(fixture: Fixture): void {
  // Project A has an old transcript and an old job; Project B is fresher.
  writeTranscript(fixture, CONV_A, [plannerStep(0, NOW_MS - 45 * 60_000)]);
  writeTranscript(fixture, CONV_B, [plannerStep(0, NOW_MS - 60_000)]);
  seedJob(fixture, {
    job_id: "job-a",
    origin_conversation_id: CONV_A,
    project_root: fixture.projectA,
    project_name: path.basename(fixture.projectA),
    created_at: NOW_SEC - 900,
    finished_at: NOW_SEC - 800,
  });
  seedJob(fixture, {
    job_id: "job-b",
    origin_conversation_id: CONV_B,
    project_root: fixture.projectB,
    project_name: path.basename(fixture.projectB),
    created_at: NOW_SEC - 30,
    finished_at: NOW_SEC - 20,
  });
  bindConversation(fixture, CONV_A, NOW_SEC - 900);
  recordPanelActiveSession(fixture.state, {
    conversationId: CONV_A,
    projectRoot: fixture.projectA,
    source: "hook",
    now: NOW_SEC - 700,
  });
  recordPanelActiveSession(fixture.state, {
    conversationId: CONV_B,
    projectRoot: fixture.projectB,
    source: "hook",
    now: NOW_SEC + 60,
  });
}

test("read-only UI polls never mutate panel_active_session.json", async () => {
  const fixture = setup();
  try {
    writeTranscript(fixture, CONV_A, [plannerStep(0, NOW_MS - 60_000)]);
    writeTranscript(fixture, CONV_B, [plannerStep(0, NOW_MS - 30_000)]);
    seedJob(fixture, {
      job_id: "job-a",
      origin_conversation_id: CONV_A,
      project_root: fixture.projectA,
      project_name: path.basename(fixture.projectA),
    });
    recordPanelActiveSession(fixture.state, {
      conversationId: CONV_A,
      projectRoot: fixture.projectA,
      source: "hook",
      now: NOW_SEC,
    });
    const before = panelSnapshot(fixture);
    assert.equal(before.latest.conversation_id, CONV_A);
    assert.equal(before.latest.source, "hook");
    const server = new MCPServer(fixture.manager, fixture.monitor);
    const hostMeta = { cascadeId: CONV_B };
    const cases: Array<[string, Dict]> = [
      [
        "app_job_action",
        {
          action: "get_cockpit_state",
          scope: "session",
          project_root: fixture.projectB,
          conversation_id: CONV_B,
        },
      ],
      [
        "app_job_action",
        {
          action: "refresh",
          surface: "side_panel",
          scope: "session",
          project_root: fixture.projectB,
          conversation_id: CONV_B,
        },
      ],
      [
        "app_get_dashboard_state",
        {
          scope: "session",
          project_root: fixture.projectB,
          conversation_id: CONV_B,
        },
      ],
      [
        "app_job_action",
        {
          action: "get_details",
          job_id: "job-a",
        },
      ],
      [
        "app_context_monitor_action",
        {
          action: "refresh",
          conversation_id: CONV_B,
          project_root: fixture.projectB,
        },
      ],
      ["open_side_panel", {}],
    ];
    for (const [name, args] of cases) {
      await callTool(server, name, args, hostMeta);
      const after = panelSnapshot(fixture);
      assert.equal(
        after.latest.conversation_id,
        CONV_A,
        `${name} ${args.action ?? "open"} must not move the tracker`,
      );
      assert.equal(after.latest.source, "hook");
      assert.equal(after.latest.updated_at, before.latest.updated_at);
    }
    // The hook-owned tracker entry is still intact after every poll.
    const panel = readPanelActiveSessions(fixture.state);
    assert.equal(panel.latest?.conversation_id, CONV_A);
    assert.equal(panel.by_project[fixture.projectA]?.conversation_id, CONV_A);
  } finally {
    cleanup(fixture.base);
  }
});

test("auto_follow switches A→B across projects and leaks no Project A job", async () => {
  const fixture = setup();
  try {
    seedTwoProjects(fixture);
    const server = new MCPServer(fixture.manager, fixture.monitor);

    const cockpit = await callTool(server, "app_job_action", {
      action: "get_cockpit_state",
      window: "5h",
      limit: 40,
      scope: "session",
      // The stale sticky filter must be ignored in auto-follow mode.
      project_root: fixture.projectA,
      auto_follow: true,
    });
    assert.equal(cockpit.session.conversation_id, CONV_B);
    assert.equal(cockpit.session.source, "hook_active");
    assert.equal(cockpit.session.pinned, false);
    assert.equal(cockpit.project_root, fixture.projectB);
    assert.equal(cockpit.project_name, path.basename(fixture.projectB));
    assert.deepEqual(
      cockpit.dashboard.jobs.map((job: Dict) => job.job_id),
      ["job-b"],
      "Project A jobs must not leak into Project B's cockpit",
    );
    assert.equal(cockpit.dashboard.summary.total, 1);
    assert.equal(cockpit.context.active_project_root, fixture.projectB);

    // Cross-project recent sessions carry the owning project for the switcher.
    const recents = cockpit.session.recent_sessions as Dict[];
    assert.ok(Array.isArray(recents));
    assert.ok(recents.length <= 10);
    const byConversation = new Map(
      recents.map((entry) => [entry.conversation_id, entry]),
    );
    assert.equal(byConversation.get(CONV_B)?.project_root, fixture.projectB);
    assert.equal(
      byConversation.get(CONV_B)?.project_name,
      path.basename(fixture.projectB),
    );
    assert.equal(byConversation.get(CONV_A)?.project_root, fixture.projectA);
    assert.equal(
      byConversation.get(CONV_A)?.project_name,
      path.basename(fixture.projectA),
    );
    assert.equal(byConversation.get(CONV_B)?.active, true);

    // `refresh` is the dashboard poll and must follow the same B scope.
    const refreshed = await callTool(server, "app_job_action", {
      action: "refresh",
      surface: "side_panel",
      scope: "session",
      project_root: fixture.projectA,
      auto_follow: true,
    });
    assert.equal(refreshed.active_project.project_root, fixture.projectB);
    assert.deepEqual(
      refreshed.jobs.map((job: Dict) => job.job_id),
      ["job-b"],
    );

    // app_get_dashboard_state accepts auto_follow too.
    const dashboard = await callTool(server, "app_get_dashboard_state", {
      scope: "session",
      project_root: fixture.projectA,
      auto_follow: true,
    });
    assert.equal(dashboard.session.conversation_id, CONV_B);
    assert.equal(dashboard.active_project.project_root, fixture.projectB);
    assert.deepEqual(
      dashboard.jobs.map((job: Dict) => job.job_id),
      ["job-b"],
    );
    const dashboardRecents = dashboard.session.recent_sessions as Dict[];
    const dashboardRecentsById = new Map(
      dashboardRecents.map((entry) => [entry.conversation_id, entry]),
    );
    assert.equal(
      dashboardRecentsById.get(CONV_A)?.project_name,
      path.basename(fixture.projectA),
    );
    assert.equal(
      dashboardRecentsById.get(CONV_B)?.project_name,
      path.basename(fixture.projectB),
    );

    // Those read-only polls never rewrote the hook-owned tracker.
    assert.equal(panelSnapshot(fixture).latest.conversation_id, CONV_B);
    assert.equal(panelSnapshot(fixture).latest.source, "hook");
  } finally {
    cleanup(fixture.base);
  }
});

test("non-auto explicit project_root keeps strict Project A/B isolation", async () => {
  const fixture = setup();
  try {
    seedTwoProjects(fixture);
    const server = new MCPServer(fixture.manager, fixture.monitor);

    const cockpit = await callTool(server, "app_job_action", {
      action: "get_cockpit_state",
      window: "5h",
      limit: 40,
      scope: "session",
      project_root: fixture.projectA,
    });
    assert.equal(cockpit.session.conversation_id, CONV_A);
    assert.equal(cockpit.project_root, fixture.projectA);
    assert.equal(cockpit.project_name, path.basename(fixture.projectA));
    assert.deepEqual(
      cockpit.dashboard.jobs.map((job: Dict) => job.job_id),
      ["job-a"],
      "Project B must not leak into a non-auto Project A read",
    );
    assert.ok(
      !cockpit.session.recent_sessions.some(
        (entry: Dict) => entry.conversation_id === CONV_B,
      ),
      "non-auto project reads keep recent sessions project-scoped",
    );

    const dashboard = await callTool(server, "app_get_dashboard_state", {
      scope: "session",
      project_root: fixture.projectA,
    });
    assert.equal(dashboard.session.conversation_id, CONV_A);
    assert.equal(dashboard.active_project.project_root, fixture.projectA);
    assert.deepEqual(
      dashboard.jobs.map((job: Dict) => job.job_id),
      ["job-a"],
    );
  } finally {
    cleanup(fixture.base);
  }
});

test("auto_follow ignores host _meta and never pins the originating conversation", async () => {
  const fixture = setup();
  try {
    seedTwoProjects(fixture);
    const server = new MCPServer(fixture.manager, fixture.monitor);
    // Antigravity attaches the panel's originating cascade to every poll. It
    // must not trap auto-follow on Project A while Project B is fresher.
    const hostMeta = { cascadeId: CONV_A, conversationId: CONV_A };

    const cockpit = await callTool(
      server,
      "app_job_action",
      {
        action: "get_cockpit_state",
        window: "5h",
        limit: 40,
        scope: "session",
        auto_follow: true,
      },
      hostMeta,
    );
    assert.equal(cockpit.session.conversation_id, CONV_B);
    assert.equal(cockpit.session.source, "hook_active");
    assert.equal(cockpit.session.pinned, false, "auto-follow must never self-pin");
    assert.equal(cockpit.project_root, fixture.projectB);
    assert.deepEqual(
      cockpit.dashboard.jobs.map((job: Dict) => job.job_id),
      ["job-b"],
      "host _meta must not keep Project A's jobs in the auto-follow payload",
    );

    const dashboard = await callTool(
      server,
      "app_get_dashboard_state",
      {
        scope: "session",
        limit: 40,
        auto_follow: true,
      },
      hostMeta,
    );
    assert.equal(dashboard.session.conversation_id, CONV_B);
    assert.equal(dashboard.session.pinned, false);
    assert.equal(dashboard.session.auto_follow, true);
    assert.equal(dashboard.active_project.project_root, fixture.projectB);
    assert.deepEqual(
      dashboard.jobs.map((job: Dict) => job.job_id),
      ["job-b"],
    );

    // Without auto_follow the same host _meta remains authoritative.
    const pinned = await callTool(
      server,
      "app_job_action",
      {
        action: "get_cockpit_state",
        scope: "session",
        limit: 40,
        project_root: fixture.projectA,
      },
      { cascadeId: CONV_A },
    );
    assert.equal(pinned.session.conversation_id, CONV_A);
    assert.equal(pinned.session.pinned, true);
    assert.equal(pinned.project_root, fixture.projectA);

    const pinnedDashboard = await callTool(
      server,
      "app_get_dashboard_state",
      { scope: "session", limit: 40, project_root: fixture.projectA },
      { cascadeId: CONV_A },
    );
    assert.equal(pinnedDashboard.session.conversation_id, CONV_A);
    assert.equal(pinnedDashboard.session.pinned, true);
    assert.equal(pinnedDashboard.active_project.project_root, fixture.projectA);
  } finally {
    cleanup(fixture.base);
  }
});
