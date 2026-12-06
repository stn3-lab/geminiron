// Fix 1: an aux-pane `open_side_panel` call must bind to its OWNING
// conversation (captured from PreToolUse), and a bare `+`-menu open must stay an
// honest `unbound` panel with zero cross-session leakage.
/// <reference lib="dom" />

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { MCPServer } from "../src/mcp/server";
import { buildCockpitState } from "../src/cockpit/cockpit_bridge";
import { ContextMonitor } from "../src/cockpit/context_monitor";
import { decide } from "../src/guard/hook_guard";
import * as jobs from "../src/jobs/jobs";
import {
  PANEL_OPEN_INTENT_MAX_ENTRIES,
  PANEL_OPEN_INTENT_TTL_SEC,
  freshPanelOpenIntent,
  panelOpenIntentPath,
  readPanelActiveSessions,
  recordPanelActiveSession,
  recordPanelOpenIntent,
} from "../src/shared/panel_session";
import { normalizeCockpitState } from "../ui/src/cockpit/cockpitContract";

type Dict = Record<string, any>;

const NOW_MS = new Date(2026, 6, 4, 9, 0, 0).getTime();
const NOW_SEC = NOW_MS / 1000;
const CONV_A = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const CONV_B = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb";

function tmp(prefix = "geminiron-open-"): string {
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
    finished_at: NOW_SEC - 20,
    exit_code: 0,
    project_root: fixture.project,
    project_name: path.basename(fixture.project),
    batch_id: "batch-open",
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

async function openPanel(
  srv: MCPServer,
  args: Dict = {},
  meta: Dict = {},
): Promise<Dict> {
  const response = await srv.handleRequest({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name: "open_side_panel", arguments: args, _meta: meta },
  });
  assert.equal(response?.result?.isError, false);
  return response?.result?.structuredContent as Dict;
}

/* ------------------------------------------------------------------ *
 * panel_open_intent persistence
 * ------------------------------------------------------------------ */

test("panel_open_intent is short-lived, project-matched and absent by default", () => {
  const stateDir = tmp();
  try {
    assert.equal(freshPanelOpenIntent(stateDir), null);
    recordPanelOpenIntent(stateDir, {
      conversationId: CONV_A,
      projectRoot: "/work/a",
      now: 1000,
    });
    const stored = JSON.parse(fs.readFileSync(panelOpenIntentPath(stateDir), "utf8"));
    assert.deepEqual(stored, {
      version: 2,
      intents: [
        {
          conversation_id: CONV_A,
          project_root: "/work/a",
          batch_id: null,
          updated_at: 1000,
        },
      ],
    });

    assert.equal(
      freshPanelOpenIntent(stateDir, {
        now: 1000 + PANEL_OPEN_INTENT_TTL_SEC - 1,
        consume: false,
      })?.conversation_id,
      CONV_A,
      "inside the TTL the intent is authoritative",
    );
    assert.equal(
      freshPanelOpenIntent(stateDir, {
        now: 1000 + PANEL_OPEN_INTENT_TTL_SEC + 1,
        consume: false,
      }),
      null,
      "a stale intent must never bind a later open",
    );
    // Matching tolerates nested roots, but a foreign project is rejected.
    assert.equal(
      freshPanelOpenIntent(stateDir, {
        now: 1001,
        projectRoot: "/work/a/sub",
        consume: false,
      })?.conversation_id,
      CONV_A,
    );
    assert.equal(
      freshPanelOpenIntent(stateDir, {
        now: 1001,
        projectRoot: "/work/b",
        consume: false,
      }),
      null,
    );
  } finally {
    cleanup(stateDir);
  }
});

test("panel_open_intent keeps concurrent projects bindable, prunes after 15s and claims atomically", () => {
  const stateDir = tmp();
  try {
    // Two projects open within the TTL: neither may clobber the other.
    recordPanelOpenIntent(stateDir, {
      conversationId: CONV_A,
      projectRoot: "/work/a",
      batchId: "batch-a",
      now: 2000,
    });
    recordPanelOpenIntent(stateDir, {
      conversationId: CONV_B,
      projectRoot: "/work/b",
      batchId: "batch-b",
      now: 2001,
    });
    assert.equal(
      freshPanelOpenIntent(stateDir, {
        now: 2002,
        projectRoot: "/work/a",
        consume: false,
      })?.conversation_id,
      CONV_A,
      "Project A keeps its own intent",
    );
    assert.equal(
      freshPanelOpenIntent(stateDir, {
        now: 2002,
        projectRoot: "/work/b",
        consume: false,
      })?.conversation_id,
      CONV_B,
      "Project B keeps its own intent",
    );
    // A foreign project never matches either.
    assert.equal(
      freshPanelOpenIntent(stateDir, {
        now: 2002,
        projectRoot: "/work/c",
        consume: false,
      }),
      null,
    );

    // Batch is a stronger key than project when both are present.
    recordPanelOpenIntent(stateDir, {
      conversationId: CONV_A,
      projectRoot: "/work/a",
      batchId: "batch-2",
      now: 2003,
    });
    assert.equal(
      freshPanelOpenIntent(stateDir, {
        now: 2004,
        projectRoot: "/work/a",
        batchId: "batch-2",
        consume: false,
      })?.conversation_id,
      CONV_A,
    );

    // Claiming consumes atomically: the same intent can never bind twice.
    const claimed = freshPanelOpenIntent(stateDir, {
      now: 2005,
      projectRoot: "/work/b",
    });
    assert.equal(claimed?.conversation_id, CONV_B);
    assert.equal(
      freshPanelOpenIntent(stateDir, {
        now: 2005,
        projectRoot: "/work/b",
      }),
      null,
      "a consumed intent cannot bind a second open",
    );
    // Other projects' intents survive the claim.
    assert.equal(
      freshPanelOpenIntent(stateDir, {
        now: 2005,
        projectRoot: "/work/a",
        consume: false,
      })?.conversation_id,
      CONV_A,
    );

    // Older-than-TTL entries are pruned and never returned.
    assert.equal(
      freshPanelOpenIntent(stateDir, {
        now: 2003 + PANEL_OPEN_INTENT_TTL_SEC + 1,
        projectRoot: "/work/a",
      }),
      null,
    );
    const pruned = JSON.parse(fs.readFileSync(panelOpenIntentPath(stateDir), "utf8"));
    assert.deepEqual(pruned.intents, [], "expired intents are dropped from the queue");

    // The queue is bounded: repeated opens keep only the most recent N.
    for (let index = 0; index < PANEL_OPEN_INTENT_MAX_ENTRIES + 4; index += 1) {
      recordPanelOpenIntent(stateDir, {
        conversationId: `conv-${index}`,
        projectRoot: `/work/p${index}`,
        now: 3000 + index,
      });
    }
    const bounded = JSON.parse(fs.readFileSync(panelOpenIntentPath(stateDir), "utf8"));
    assert.equal(bounded.intents.length, PANEL_OPEN_INTENT_MAX_ENTRIES);
    assert.equal(bounded.intents[0].conversation_id, `conv-${PANEL_OPEN_INTENT_MAX_ENTRIES + 3}`);
  } finally {
    cleanup(stateDir);
  }
});

test("legacy single-object intent files still bind during an in-place upgrade", () => {
  const stateDir = tmp();
  try {
    fs.writeFileSync(
      panelOpenIntentPath(stateDir),
      JSON.stringify({
        conversation_id: CONV_A,
        project_root: "/work/a",
        updated_at: 4000,
      }),
      "utf8",
    );
    assert.equal(
      freshPanelOpenIntent(stateDir, {
        now: 4001,
        projectRoot: "/work/a",
        consume: false,
      })?.conversation_id,
      CONV_A,
    );
  } finally {
    cleanup(stateDir);
  }
});

/* ------------------------------------------------------------------ *
 * PreToolUse capture
 * ------------------------------------------------------------------ */

test("PreToolUse for open_side_panel records panel_open_intent for its conversation", () => {
  const stateDir = tmp();
  const env = { PLUGIN_DATA: stateDir };
  try {
    const decision = decide(
      {
        hookEventName: "PreToolUse",
        conversationId: CONV_A,
        workspaceRoot: "/work/a",
        toolCall: {
          name: "call_mcp_tool",
          args: {
            ServerName: "geminiron_geminiron_bridge",
            ToolName: "open_side_panel",
            Arguments: JSON.stringify({ project_root: "/work/a" }),
          },
        },
      },
      env,
    );
    assert.equal(decision, null, "the guard allows the call");
    const intent = freshPanelOpenIntent(stateDir, { now: NOW_SEC });
    assert.equal(intent?.conversation_id, CONV_A);
    assert.equal(intent?.project_root, "/work/a");

    // Read-only app polls must never write an intent.
    fs.rmSync(panelOpenIntentPath(stateDir), { force: true });
    assert.equal(
      decide(
        {
          hookEventName: "PreToolUse",
          conversationId: CONV_B,
          toolCall: {
            name: "call_mcp_tool",
            args: {
              ServerName: "geminiron_geminiron_bridge",
              ToolName: "app_job_action",
              Arguments: JSON.stringify({ action: "get_cockpit_state" }),
            },
          },
        },
        env,
      ),
      null,
    );
    assert.equal(fs.existsSync(panelOpenIntentPath(stateDir)), false);
  } finally {
    cleanup(stateDir);
  }
});

/* ------------------------------------------------------------------ *
 * Server binding
 * ------------------------------------------------------------------ */

test("open_side_panel binds a model-initiated open to its fresh PreToolUse intent", async () => {
  const fixture = setup();
  try {
    seedJob(fixture, { job_id: "job-a", origin_conversation_id: CONV_A });
    seedJob(fixture, {
      job_id: "job-b",
      origin_conversation_id: CONV_B,
      created_at: NOW_SEC - 10,
      finished_at: NOW_SEC - 1,
    });
    const srv = new MCPServer(fixture.manager, fixture.monitor);

    recordPanelOpenIntent(fixture.state, {
      conversationId: CONV_A,
      projectRoot: fixture.project,
      now: NOW_SEC,
    });

    const payload = await openPanel(srv, { project_root: fixture.project });
    assert.equal(payload.session.conversation_id, CONV_A);
    assert.equal(payload.session.source, "host");
    assert.equal(payload.session.pinned, true);
    assert.equal(payload.session.unbound, false);
    assert.deepEqual(
      payload.jobs.map((job: Dict) => job.job_id),
      ["job-a"],
      "only the owning conversation's job is visible",
    );
  } finally {
    cleanup(fixture.base);
  }
});

test("a bare `+`-menu open is unbound: no conversation, no jobs, no leak", async () => {
  const fixture = setup();
  try {
    seedJob(fixture, { job_id: "job-b", origin_conversation_id: CONV_B });
    // A live tracker and a fresh hook binding both point at B: the manual panel
    // still must not adopt them.
    recordPanelActiveSession(fixture.state, {
      conversationId: CONV_B,
      projectRoot: fixture.project,
      source: "hook",
      now: NOW_SEC,
    });
    fs.writeFileSync(
      fixture.manager.conversationBindingPath,
      JSON.stringify({ conversation_id: CONV_B, at: NOW_SEC }),
      "utf8",
    );
    const srv = new MCPServer(fixture.manager, fixture.monitor);

    const payload = await openPanel(srv, {});
    assert.equal(payload.session.conversation_id, null);
    assert.equal(payload.session.source, "unbound");
    assert.equal(payload.session.pinned, false);
    assert.equal(payload.session.unbound, true);
    assert.equal(typeof payload.session.opened_at, "number");
    assert.deepEqual(payload.jobs, [], "no other session's job may leak");
    assert.ok(
      Array.isArray(payload.session.recent_sessions),
      "the bind card still offers recent sessions",
    );
    // A read-only open must not move the tracker.
    assert.equal(
      readPanelActiveSessions(fixture.state).latest?.conversation_id,
      CONV_B,
    );
  } finally {
    cleanup(fixture.base);
  }
});

test("explicit conversation_id outranks host _meta and a stale intent", async () => {
  const fixture = setup();
  try {
    seedJob(fixture, { job_id: "job-a", origin_conversation_id: CONV_A });
    const srv = new MCPServer(fixture.manager, fixture.monitor);
    recordPanelOpenIntent(fixture.state, {
      conversationId: CONV_A,
      projectRoot: fixture.project,
      now: NOW_SEC,
    });

    const explicit = await openPanel(
      srv,
      { conversation_id: CONV_B },
      { cascadeId: CONV_A },
    );
    assert.equal(explicit.session.conversation_id, CONV_B);
    assert.equal(explicit.session.source, "explicit");
    assert.equal(explicit.session.pinned, true);
    assert.deepEqual(explicit.jobs, [], "B owns no jobs");

    // A stale intent (>15s) can never bind a model open.
    recordPanelOpenIntent(fixture.state, {
      conversationId: CONV_A,
      projectRoot: fixture.project,
      now: NOW_SEC - PANEL_OPEN_INTENT_TTL_SEC - 30,
    });
    const stale = await openPanel(srv, { project_root: fixture.project });
    // A model-initiated open with real arguments but no explicit id, no host
    // `_meta` and a stale intent is STILL ownerless: it must stay an honest
    // unbound panel instead of silently following the active session.
    assert.equal(stale.session.unbound, true);
    assert.equal(stale.session.conversation_id, null);
    assert.equal(stale.session.source, "unbound");
    assert.equal(stale.session.pinned, false);
    assert.deepEqual(stale.jobs, [], "a stale intent must not leak another session's jobs");
  } finally {
    cleanup(fixture.base);
  }
});

test("read-only app polls never write panel_active_session or panel_open_intent", async () => {
  const fixture = setup();
  try {
    const srv = new MCPServer(fixture.manager, fixture.monitor);
    const before = readPanelActiveSessions(fixture.state);
    for (const [name, args] of [
      ["app_job_action", { action: "get_cockpit_state", scope: "session" }],
      ["app_job_action", { action: "refresh", surface: "side_panel", scope: "session" }],
      ["app_get_dashboard_state", { scope: "session" }],
    ] as Array<[string, Dict]>) {
      await srv.handleRequest({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name, arguments: args, _meta: { cascadeId: CONV_A } },
      });
    }
    assert.equal(fs.existsSync(panelOpenIntentPath(fixture.state)), false);
    assert.deepEqual(readPanelActiveSessions(fixture.state), before);
  } finally {
    cleanup(fixture.base);
  }
});

/* ------------------------------------------------------------------ *
 * unbound_since upgrade + UI contract
 * ------------------------------------------------------------------ */

test("unbound_since stays unbound until the tracker shows strictly newer activity", async () => {
  const fixture = setup();
  try {
    seedJob(fixture, {
      job_id: "job-a",
      origin_conversation_id: CONV_A,
      created_at: NOW_SEC - 5,
      finished_at: NOW_SEC - 1,
    });
    const srv = new MCPServer(fixture.manager, fixture.monitor);
    const opened = await openPanel(srv, {});
    const openedAt = opened.session.opened_at as number;

    // The live poll is `app_job_action(get_cockpit_state)` with unbound_since.
    const pollCockpit = async (): Promise<Dict> => {
      const response = await srv.handleRequest({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: {
          name: "app_job_action",
          arguments: {
            action: "get_cockpit_state",
            scope: "session",
            auto_follow: true,
            unbound_since: openedAt,
          },
        },
      });
      return response?.result?.structuredContent as Dict;
    };

    // Poll immediately: the tracker has no activity after the open.
    recordPanelActiveSession(fixture.state, {
      conversationId: CONV_A,
      projectRoot: fixture.project,
      source: "hook",
      now: openedAt - 5,
    });
    let poll = await pollCockpit();
    assert.equal(poll.session.unbound, true);
    assert.equal(poll.session.conversation_id, null);
    assert.deepEqual(poll.dashboard.jobs, []);

    // Activity strictly after the open binds that conversation, pinned.
    recordPanelActiveSession(fixture.state, {
      conversationId: CONV_A,
      projectRoot: fixture.project,
      source: "hook",
      now: openedAt + 2,
    });
    poll = await pollCockpit();
    assert.equal(poll.session.unbound, false);
    assert.equal(poll.session.conversation_id, CONV_A);
    assert.equal(poll.session.pinned, true);
    assert.equal(poll.session.source, "host");
    assert.deepEqual(
      poll.dashboard.jobs.map((job: Dict) => job.job_id),
      ["job-a"],
    );
  } finally {
    cleanup(fixture.base);
  }
});

test("the refresh poll also stays unbound and then upgrades", async () => {
  const fixture = setup();
  try {
    seedJob(fixture, { job_id: "job-a", origin_conversation_id: CONV_A });
    const srv = new MCPServer(fixture.manager, fixture.monitor);
    const opened = await openPanel(srv, {});
    const openedAt = opened.session.opened_at as number;

    const refresh = async (): Promise<Dict> => {
      const response = await srv.handleRequest({
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: {
          name: "app_job_action",
          arguments: {
            action: "refresh",
            surface: "side_panel",
            scope: "session",
            auto_follow: true,
            unbound_since: openedAt,
          },
        },
      });
      return response?.result?.structuredContent as Dict;
    };

    recordPanelActiveSession(fixture.state, {
      conversationId: CONV_A,
      projectRoot: fixture.project,
      source: "hook",
      now: openedAt - 1,
    });
    let state = await refresh();
    assert.equal(state.session.unbound, true);
    assert.equal(state.session.source, "unbound");
    assert.deepEqual(state.jobs, []);

    recordPanelActiveSession(fixture.state, {
      conversationId: CONV_A,
      projectRoot: fixture.project,
      source: "hook",
      now: openedAt + 1,
    });
    state = await refresh();
    assert.equal(state.session.unbound, false);
    assert.equal(state.session.conversation_id, CONV_A);
    assert.equal(state.session.pinned, true);
    assert.deepEqual(state.jobs.map((job: Dict) => job.job_id), ["job-a"]);
  } finally {
    cleanup(fixture.base);
  }
});

test("the dashboard refresh poll also stays unbound and then upgrades", async () => {
  const fixture = setup();
  try {
    seedJob(fixture, { job_id: "job-a", origin_conversation_id: CONV_A });
    const srv = new MCPServer(fixture.manager, fixture.monitor);
    const opened = await openPanel(srv, {});
    const openedAt = opened.session.opened_at as number;

    // The dashboard renderer can poll either `app_job_action(refresh)` or
    // `app_get_dashboard_state`; both must honor the same `unbound_since`
    // contract as the cockpit poll.
    const call = async (name: string, action?: string): Promise<Dict> => {
      const response = await srv.handleRequest({
        jsonrpc: "2.0",
        id: 4,
        method: "tools/call",
        params: {
          name,
          arguments: {
            ...(action ? { action } : {}),
            ...(name === "app_job_action" ? { surface: "side_panel" } : {}),
            scope: "session",
            auto_follow: true,
            unbound_since: openedAt,
          },
        },
      });
      return response?.result?.structuredContent as Dict;
    };
    const dashboardJobs = (state: Dict): Dict[] =>
      Array.isArray(state.jobs)
        ? state.jobs
        : Array.isArray(state.dashboard?.jobs)
          ? state.dashboard.jobs
          : [];
    const poll = async (): Promise<Dict[]> => {
      const refreshState = await call("app_job_action", "refresh");
      const dashboardState = await call("app_get_dashboard_state");
      assert.equal(refreshState.session.unbound, true);
      assert.equal(dashboardState.session.unbound, true);
      assert.equal(refreshState.session.conversation_id, null);
      assert.equal(dashboardState.session.conversation_id, null);
      const leaked = [...dashboardJobs(refreshState), ...dashboardJobs(dashboardState)];
      assert.deepEqual(leaked, [], "unbound dashboard refresh leaks no other session's jobs");
      return leaked;
    };

    recordPanelActiveSession(fixture.state, {
      conversationId: CONV_A,
      projectRoot: fixture.project,
      source: "hook",
      now: openedAt - 1,
    });
    await poll();

    // Activity strictly after the open binds the panel and exposes only A.
    recordPanelActiveSession(fixture.state, {
      conversationId: CONV_A,
      projectRoot: fixture.project,
      source: "hook",
      now: openedAt + 1,
    });
    const bound = await call("app_job_action", "refresh");
    assert.equal(bound.session.unbound, false);
    assert.equal(bound.session.conversation_id, CONV_A);
    assert.deepEqual(bound.jobs.map((job: Dict) => job.job_id), ["job-a"]);
  } finally {
    cleanup(fixture.base);
  }
});

test("a direct (non-MCP-wrapped) open_side_panel tool call records intent", () => {
  const stateDir = tmp();
  try {
    assert.equal(
      decide(
        {
          hookEventName: "PreToolUse",
          conversationId: CONV_B,
          workspaceRoot: "/work/b",
          toolCall: { name: "open_side_panel", args: {} },
        },
        { PLUGIN_DATA: stateDir },
      ),
      null,
    );
    const intent = freshPanelOpenIntent(stateDir, { now: NOW_SEC });
    assert.equal(intent?.conversation_id, CONV_B);
    assert.equal(intent?.project_root, "/work/b");
  } finally {
    cleanup(stateDir);
  }
});

test("cockpit contract normalizes the unbound session and drops its stale ids", () => {
  const state = normalizeCockpitState({
    session: {
      conversation_id: CONV_A,
      title: "leaked title",
      source: "unbound",
      pinned: true,
      unbound: true,
      opened_at: 4242,
      recent_sessions: [
        {
          conversation_id: CONV_B,
          title: "recent",
          updated_at: 1,
          job_count: 2,
          project_root: "/work/b",
          project_name: "b",
        },
      ],
    },
    dashboard: { jobs: [] },
  });
  assert.equal(state.session.conversationId, "");
  assert.equal(state.session.title, "");
  assert.equal(state.session.source, "unbound");
  assert.equal(state.session.pinned, false);
  assert.equal(state.session.unbound, true);
  assert.equal(state.session.openedAt, 4242);
  assert.equal(state.session.recentSessions[0]?.conversationId, CONV_B);
});

test("buildCockpitState(unboundSince) never resolves another conversation", () => {
  const fixture = setup();
  try {
    seedJob(fixture, { job_id: "job-a", origin_conversation_id: CONV_A });
    recordPanelActiveSession(fixture.state, {
      conversationId: CONV_A,
      projectRoot: fixture.project,
      source: "hook",
      now: NOW_SEC - 100,
    });
    const state = buildCockpitState(fixture.manager, fixture.monitor, {
      projectRoot: fixture.project,
      scope: "session",
      autoFollow: true,
      unboundSince: NOW_SEC,
    });
    assert.equal(state.session.unbound, true);
    assert.equal(state.session.conversation_id, null);
    assert.equal(state.session.source, "unbound");
    assert.equal(state.dashboard.jobs.length, 0);
    assert.equal(state.dashboard.summary.total, 0);
    assert.equal(state.topology.nodes.filter((node) => node.id !== "brain").length, 0);
  } finally {
    cleanup(fixture.base);
  }
});

test("the UI wires unbound polls, the bind card and the owning-session adoption", () => {
  const read = (relative: string): string =>
    fs.readFileSync(path.join(process.cwd(), relative), "utf8");
  const main = read("ui/src/main.ts");
  assert.match(main, /args\.unbound_since = state\.unboundSince/);
  // Before the first open_side_panel result arrives, a fresh aux pane must not
  // auto-follow (it would flash another conversation's paint).
  assert.match(main, /unboundPending: state_surface_is_side_panel\(\)/);
  assert.match(main, /state\.unboundSince !== null \|\| state\.unboundPending/);
  assert.match(main, /function adoptOpenResultSession/);
  assert.match(main, /session\.pinned !== true/);
  assert.match(main, /state\.unboundSince = null/);

  const view = read("ui/src/cockpit/cockpitView.ts");
  assert.match(view, /export function unboundMarkup/);
  assert.match(view, /data-unbound-card/);
  assert.match(view, /data-unbound-session/);
  assert.match(view, /state\.session\.unbound === true/);
  assert.match(view, /is-unbound/);

  const css = read("ui/src/cockpit/cockpit.css");
  assert.match(css, /\.gi-unbound-card|\.gi-unbound \{/);
  assert.match(css, /\.gi-unbound-session/);
  // Star map containers must not asymmetrically shift positioned orbs.
  assert.doesNotMatch(
    css,
    /\.gi-star-canvas \{[^}]*padding-(?:left|right):/,
    "no asymmetric canvas padding",
  );
  assert.doesNotMatch(css, /\.gi-star-canvas \{[^}]*margin-(?:left|right):/);

  // Full ZH/EN parity for the bind card.
  const zh = read("ui/src/i18n.ts");
  for (const key of ["unbound.title", "unbound.body", "unbound.listening"]) {
    const matches = zh.match(new RegExp(`"${key}":`, "g")) ?? [];
    assert.equal(matches.length, 2, `${key} must exist in both ZH and EN`);
  }
});
