// Session Cockpit v5 backend phase 1:
// live brain activity, transitive/cross-batch attention resolution, developer
// tools settings, and rich topology metadata.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as http from "node:http";
import * as os from "node:os";
import * as path from "node:path";

import {
  attentionForJobs,
  buildCockpitState,
  computeBrainState,
  lifecycleFor,
} from "../src/cockpit/cockpit_bridge";
import {
  BRAIN_HOOK_FRESH_SEC,
  clearBrainRpcCache,
  detectBrainActivity,
  readBrainHookState,
  recordBrainIdle,
  recordBrainRunning,
} from "../src/cockpit/brain_state";
import { ContextMonitor } from "../src/cockpit/context_monitor";
import { JobManager } from "../src/jobs/jobs";
import { MCPServer } from "../src/mcp/server";
import {
  DEFAULT_UNIFIED_SETTINGS,
  readConfig,
  readUnifiedSettings,
  updateUnifiedSettings,
} from "../src/shared/settings";
import { writePendingCompletions } from "../src/wake/pending_completions";

type Dict = Record<string, any>;

const NOW_MS = new Date(2026, 4, 1, 12, 0, 0).getTime();
const NOW_SEC = NOW_MS / 1000;

function tmp(prefix = "geminiron-v5-"): string {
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

interface Fixture {
  base: string;
  antigravity: string;
  plugins: string;
  state: string;
  project: string;
  manager: JobManager;
  monitor: ContextMonitor;
}

function setup(env: Record<string, string | undefined> = {}): Fixture {
  const base = tmp();
  const antigravity = path.join(base, "antigravity");
  const plugins = path.join(base, "plugins");
  const state = path.join(base, "state");
  const project = path.join(base, "project");
  for (const dir of [
    path.join(antigravity, "brain"),
    path.join(antigravity, "mcp"),
    path.join(antigravity, "builtin", "skills"),
    plugins,
    path.join(state, "jobs"),
    project,
  ]) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const manager = new JobManager(state, {
    pluginRoot: plugins,
    now: () => NOW_SEC,
    env,
  });
  const monitor = new ContextMonitor({
    antigravityDir: antigravity,
    pluginsDir: plugins,
    stateDir: state,
    clock: () => new Date(NOW_MS),
  });
  return { base, antigravity, plugins, state, project, manager, monitor };
}

function transcriptPath(fixture: Fixture, conversationId: string): string {
  return path.join(
    fixture.antigravity,
    "brain",
    conversationId,
    ".system_generated",
    "logs",
    "transcript.jsonl",
  );
}

function writeTranscript(
  fixture: Fixture,
  conversationId: string,
  steps: Dict[],
  mtimeSec = NOW_SEC,
): string {
  const target = transcriptPath(fixture, conversationId);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(
    target,
    `${steps.map((step) => JSON.stringify(step)).join("\n")}\n`,
    "utf8",
  );
  fs.utimesSync(target, mtimeSec, mtimeSec);
  return target;
}

function seedJob(fixture: Fixture, meta: Dict): Dict {
  const jobId = String(meta.job_id);
  const jobDir = path.join(fixture.manager.jobsDir, jobId);
  fs.mkdirSync(jobDir, { recursive: true });
  const stdoutPath = path.join(jobDir, "stdout.log");
  const stderrPath = path.join(jobDir, "stderr.log");
  const lastMsgPath = path.join(jobDir, "last_message.md");
  fs.writeFileSync(stdoutPath, "", "utf8");
  fs.writeFileSync(stderrPath, "", "utf8");
  fs.writeFileSync(lastMsgPath, String(meta.summary ?? ""), "utf8");
  const full: Dict = {
    job_id: jobId,
    executor: "codex",
    role: "implementer",
    mode: "workspace_write",
    status: "completed",
    created_at: NOW_SEC - 30,
    updated_at: NOW_SEC - 10,
    finished_at: NOW_SEC - 5,
    exit_code: 0,
    effective_cwd: fixture.project,
    project_root: fixture.project,
    project_name: path.basename(fixture.project),
    batch_id: "batch-v5",
    root_job_id: jobId,
    stdout_path: stdoutPath,
    stderr_path: stderrPath,
    last_msg_path: lastMsgPath,
    ...meta,
  };
  fixture.manager._save_meta(full);
  return full;
}

function cockpit(fixture: Fixture, options: Dict = {}): Dict {
  return buildCockpitState(fixture.manager, fixture.monitor, {
    projectRoot: fixture.project,
    limit: 40,
    ...options,
  }) as Dict;
}

// ---------------------------------------------------------------------------
// Brain state
// ---------------------------------------------------------------------------

test("brain is calm idle when there is no activity, attention or context pressure", () => {
  const fixture = setup();
  try {
    const state = cockpit(fixture);
    assert.equal(state.brain.state, "idle");
    assert.equal(state.brain.brain_active, false);
    assert.equal(state.brain.active_subagents, 0);
    assert.equal(state.brain.source, "none");
    assert.equal(state.brain.reason, null);
    assert.equal(state.brain.cache_ttl_alert, false);
    assert.equal(state.brain.health_summary.context_used_pct, 0);
    assert.equal(state.attention_open_count, 0);
  } finally {
    cleanup(fixture.base);
  }
});

test("PreInvocation -> Stop hook lifecycle makes the brain working with zero subagents", () => {
  const fixture = setup();
  const conversationId = "11111111-1111-4111-8111-111111111111";
  try {
    assert.equal(recordBrainRunning(fixture.state, conversationId, NOW_SEC), true);
    const running = readBrainHookState(fixture.state, conversationId);
    assert.equal(running?.status, "running");
    assert.equal(running?.updated_at, NOW_SEC);

    let state = cockpit(fixture, { conversationId });
    assert.equal(state.brain.state, "working");
    assert.equal(state.brain.brain_active, true);
    assert.equal(state.brain.active_subagents, 0);
    assert.equal(state.brain.source, "hook");

    assert.equal(recordBrainIdle(fixture.state, conversationId, NOW_SEC + 1), true);
    state = cockpit(fixture, { conversationId });
    assert.equal(state.brain.state, "idle");
    assert.equal(state.brain.brain_active, false);
    assert.equal(state.brain.source, "hook");
  } finally {
    cleanup(fixture.base);
  }
});

test("LS GetConversation RPC is authoritative over a stale hook file", async () => {
  const conversationId = "22222222-2222-4222-8222-222222222222";
  const base = tmp();
  const state = path.join(base, "state");
  fs.mkdirSync(state, { recursive: true });
  recordBrainRunning(state, conversationId, NOW_SEC);
  const requests: Dict[] = [];
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => {
      body += String(chunk);
    });
    req.on("end", () => {
      requests.push({
        url: req.url,
        method: req.method,
        headers: req.headers,
        body: JSON.parse(body || "{}"),
      });
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ state: { runState: "RUN_STATE_IDLE" } }));
    });
  });
  try {
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    assert.ok(address && typeof address === "object");
    clearBrainRpcCache();
    const result = await detectBrainActivity({
      stateDir: state,
      conversationId,
      now: NOW_SEC,
      env: {
        ANTIGRAVITY_LS_ADDRESS: `127.0.0.1:${address.port}`,
        ANTIGRAVITY_CSRF_TOKEN: "csrf-test",
      },
    });
    assert.equal(result.brain_active, false);
    assert.equal(result.source, "ls_rpc");
    assert.equal(result.reason, "RUN_STATE_IDLE");
    assert.equal(requests.length, 1);
    assert.equal(
      requests[0].url,
      "/product.v1.ConversationService/GetConversation",
    );
    assert.equal(requests[0].method, "POST");
    assert.equal(requests[0].headers["connect-protocol-version"], "1");
    assert.equal(requests[0].headers["x-antigravity-csrf-token"], "csrf-test");
    assert.deepEqual(requests[0].body, { conversationId });

    // The sync cockpit path reuses the authoritative verdict obtained above
    // (a full sync HTTP probe is exercised by the production external LS).
    const fixture = setup({
      ANTIGRAVITY_LS_ADDRESS: `127.0.0.1:${address.port}`,
      ANTIGRAVITY_CSRF_TOKEN: "csrf-test",
    });
    try {
      const state2 = cockpit(fixture, { conversationId });
      assert.equal(state2.brain.state, "idle");
      assert.equal(state2.brain.brain_active, false);
      assert.equal(state2.brain.source, "ls_rpc");
    } finally {
      cleanup(fixture.base);
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    clearBrainRpcCache();
    cleanup(base);
  }
});

test("transcript fallback marks a fresh USER_INPUT or pending tool call as working", () => {
  const fixture = setup();
  const conversationId = "33333333-3333-4333-8333-333333333333";
  try {
    writeTranscript(fixture, conversationId, [
      {
        step_index: 0,
        source: "USER",
        type: "USER_INPUT",
        created_at: new Date(NOW_MS).toISOString(),
        content: "please continue",
      },
    ]);
    let state = cockpit(fixture, { conversationId });
    assert.equal(state.brain.state, "working");
    assert.equal(state.brain.brain_active, true);
    assert.equal(state.brain.source, "transcript");
    assert.equal(state.brain.reason, "USER_INPUT");

    writeTranscript(fixture, conversationId, [
      {
        step_index: 0,
        source: "MODEL",
        type: "PLANNER_RESPONSE",
        created_at: new Date(NOW_MS).toISOString(),
        content: "calling a tool",
        tool_calls: [{ name: "run_command" }],
      },
    ]);
    state = cockpit(fixture, { conversationId });
    assert.equal(state.brain.brain_active, true);
    assert.equal(state.brain.source, "transcript");
    assert.equal(state.brain.reason, "PENDING_TOOL_CALL");

    // A final, complete model response is calm.
    writeTranscript(fixture, conversationId, [
      {
        step_index: 0,
        source: "MODEL",
        type: "PLANNER_RESPONSE",
        created_at: new Date(NOW_MS).toISOString(),
        content: "done",
        tool_calls: [],
      },
    ]);
    state = cockpit(fixture, { conversationId });
    assert.equal(state.brain.state, "idle");
    assert.equal(state.brain.source, "transcript");
  } finally {
    cleanup(fixture.base);
  }
});

test("stale running hooks expire after ten minutes without transcript activity", () => {
  const fixture = setup();
  const conversationId = "44444444-4444-4444-8444-444444444444";
  try {
    const staleAt = NOW_SEC - BRAIN_HOOK_FRESH_SEC - 60;
    recordBrainRunning(fixture.state, conversationId, staleAt);
    writeTranscript(
      fixture,
      conversationId,
      [
        {
          step_index: 0,
          source: "MODEL",
          type: "PLANNER_RESPONSE",
          content: "finished long ago",
          tool_calls: [],
        },
      ],
      staleAt,
    );
    const state = cockpit(fixture, { conversationId });
    assert.equal(state.brain.brain_active, false);
    assert.equal(state.brain.state, "idle");
  } finally {
    cleanup(fixture.base);
  }
});

test("fresh running hook yields to a newer completed transcript", () => {
  const fixture = setup();
  const conversationId = "66666666-6666-4666-8666-666666666666";
  try {
    // PreInvocation wrote `running` 10s ago, but the model already finished and
    // appended a final PLANNER_RESPONSE 5s ago. The hook must not pin `working`.
    recordBrainRunning(fixture.state, conversationId, NOW_SEC - 10);
    writeTranscript(
      fixture,
      conversationId,
      [
        {
          step_index: 0,
          source: "MODEL",
          type: "PLANNER_RESPONSE",
          content: "finished after the hook fired",
          tool_calls: [],
        },
      ],
      NOW_SEC - 5,
    );
    const state = cockpit(fixture, { conversationId });
    assert.equal(state.brain.state, "idle");
    assert.equal(state.brain.brain_active, false);
    assert.equal(state.brain.source, "transcript");
  } finally {
    cleanup(fixture.base);
  }
});

test("brain orb reflects only the main brain (no attention/ttl/subagent contagion)", () => {
  const calm = {
    activity: { brain_active: false, source: "hook" as const, reason: "hook:Stop" },
    active_subagents: 0,
    attention_open_count: 0,
    context_used_pct: 10,
    context_warn_pct: 60,
    context_critical_pct: 80,
    ttl_risk: false,
    ttl_warning_enabled: true,
    pending_completions_count: 0,
  };
  assert.equal(computeBrainState(calm).state, "idle");
  assert.equal(
    computeBrainState({ ...calm, context_used_pct: 72 }).state,
    "warning",
  );
  const ttlOnly = computeBrainState({ ...calm, ttl_risk: true });
  assert.equal(ttlOnly.state, "idle");
  assert.equal(ttlOnly.cache_ttl_alert, true);
  assert.equal(ttlOnly.reason, null);
  assert.equal(
    computeBrainState({ ...calm, pending_completions_count: 2 }).state,
    "idle",
  );
  assert.equal(
    computeBrainState({ ...calm, attention_open_count: 1 }).state,
    "idle",
  );
  const subagents = computeBrainState({ ...calm, active_subagents: 2 });
  assert.equal(subagents.state, "idle");
  assert.equal(subagents.source, "subagents");
  assert.equal(
    computeBrainState({ ...calm, context_used_pct: 85 }).state,
    "error",
  );
  assert.equal(
    computeBrainState({ ...calm, main_brain_fault: true }).state,
    "error",
  );
  const working = computeBrainState({
    ...calm,
    activity: { brain_active: true, source: "ls_rpc", reason: "RUN_STATE_RUNNING" },
    attention_open_count: 3,
    context_used_pct: 10,
  });
  assert.equal(working.state, "working");
  assert.equal(working.reason, "RUN_STATE_RUNNING");
});

test("pending completions and subagent failures stay visible without recoloring the brain", () => {
  const fixture = setup();
  try {
    writePendingCompletions(fixture.state, [
      {
        id: "job-pending",
        job_id: "job-pending",
        conversation_id: "55555555-5555-4555-8555-555555555555",
        batch_id: "batch-v5",
        task_title: "deferred",
        status: "completed",
        summary: "done",
        message: "done",
        created_at: NOW_SEC,
        wake_deferred_at: NOW_SEC,
        wake_deferred_reason: "user_moved_on",
        confirmed_at: null,
        confirmed_by: null,
      },
    ]);
    let state = cockpit(fixture, {
      conversationId: "55555555-5555-4555-8555-555555555555",
    });
    assert.equal(state.brain.state, "idle");
    assert.equal(state.brain.reason, null);
    assert.equal(state.brain.health_summary.pending_completions_count, 1);
    writePendingCompletions(fixture.state, []);

    seedJob(fixture, {
      job_id: "latest-failure",
      status: "failed",
      exit_code: 1,
      batch_id: "batch-newest",
      created_at: NOW_SEC - 20,
      finished_at: NOW_SEC - 10,
    });
    state = cockpit(fixture);
    assert.equal(state.attention_open_count, 1);
    assert.equal(state.brain.state, "idle");
    assert.equal(state.brain.reason, null);
    const failedNode = state.topology.nodes.find(
      (node: Dict) => node.id === "latest-failure",
    );
    assert.equal(failedNode?.failure_code, "failed");
  } finally {
    cleanup(fixture.base);
  }
});

// ---------------------------------------------------------------------------
// Attention resolution
// ---------------------------------------------------------------------------

test("transitive multi-hop depends_on resolution clears every ancestor failure", () => {
  const jobs = [
    {
      job_id: "A",
      status: "failed",
      exit_code: 1,
      batch_id: "batch-transitive",
      created_at: NOW_SEC - 40,
      finished_at: NOW_SEC - 35,
    },
    {
      job_id: "B",
      status: "failed",
      exit_code: 1,
      batch_id: "batch-transitive",
      depends_on: ["A"],
      created_at: NOW_SEC - 30,
      finished_at: NOW_SEC - 25,
    },
    {
      job_id: "C",
      status: "completed",
      exit_code: 0,
      batch_id: "batch-transitive",
      depends_on: ["B"],
      created_at: NOW_SEC - 20,
      finished_at: NOW_SEC - 10,
    },
  ];
  const attention = attentionForJobs(jobs, { now: NOW_SEC });
  assert.equal(attention.get("A")?.active, false);
  assert.equal(attention.get("A")?.resolved_by, "downstream");
  assert.equal(attention.get("A")?.resolved_by_job_id, "C");
  assert.equal(attention.get("B")?.active, false);
  assert.equal(attention.get("B")?.resolved_by, "downstream");
  assert.equal(attention.get("B")?.resolved_by_job_id, "C");
  assert.equal(attention.get("C")?.active, false);
  assert.equal([...attention.values()].filter((entry) => entry.active).length, 0);
});

test("cross-batch superseded failures are not live alerts in topology or lifecycle", () => {
  const fixture = setup();
  try {
    seedJob(fixture, {
      job_id: "old-failure",
      status: "failed",
      exit_code: 1,
      batch_id: "batch-1",
      created_at: NOW_SEC - 100,
      updated_at: NOW_SEC - 90,
      finished_at: NOW_SEC - 90,
    });
    seedJob(fixture, {
      job_id: "new-success",
      status: "completed",
      exit_code: 0,
      batch_id: "batch-2",
      created_at: NOW_SEC - 40,
      updated_at: NOW_SEC - 5,
      finished_at: NOW_SEC - 5,
    });
    const attention = attentionForJobs(
      [
        {
          job_id: "old-failure",
          status: "failed",
          exit_code: 1,
          batch_id: "batch-1",
          created_at: NOW_SEC - 100,
          updated_at: NOW_SEC - 90,
          finished_at: NOW_SEC - 90,
        },
        {
          job_id: "new-success",
          status: "completed",
          exit_code: 0,
          batch_id: "batch-2",
          created_at: NOW_SEC - 40,
          updated_at: NOW_SEC - 5,
          finished_at: NOW_SEC - 5,
        },
      ],
      { now: NOW_SEC },
    );
    assert.equal(attention.get("old-failure")?.active, false);
    assert.equal(attention.get("old-failure")?.resolved, true);
    assert.equal(attention.get("old-failure")?.resolved_by, "superseded");

    const state = cockpit(fixture, { batchId: "__all__" });
    const node = state.topology.nodes.find((item: Dict) => item.id === "old-failure");
    assert.equal(node?.attention.active, false);
    assert.equal(node?.attention.resolved_by, "superseded");
    assert.equal(state.attention_open_count, 0);
    assert.equal(state.brain.state, "idle");
    assert.equal(state.pulse.hotspot, null);
    assert.notEqual(lifecycleFor(state), "warn");
  } finally {
    cleanup(fixture.base);
  }
});

test("latest-batch failure remains active until retried, fixed downstream or dismissed", () => {
  const jobs = [
    {
      job_id: "old-ok",
      status: "completed",
      exit_code: 0,
      batch_id: "batch-1",
      created_at: NOW_SEC - 100,
      finished_at: NOW_SEC - 90,
    },
    {
      job_id: "new-fail",
      status: "failed",
      exit_code: 1,
      batch_id: "batch-2",
      created_at: NOW_SEC - 20,
      finished_at: NOW_SEC - 10,
    },
  ];
  const attention = attentionForJobs(jobs, { now: NOW_SEC });
  assert.equal(attention.get("new-fail")?.active, true);
  assert.equal(attention.get("new-fail")?.resolved_by, null);
});

test("unbatched successes never supersede unbatched or explicit-batch failures", () => {
  const unbatchedFailure = {
    job_id: "adhoc-fail",
    status: "failed",
    exit_code: 1,
    batch_id: null,
    created_at: NOW_SEC - 100,
    updated_at: NOW_SEC - 90,
    finished_at: NOW_SEC - 90,
  };
  const unbatchedSuccess = {
    job_id: "adhoc-ok",
    status: "completed",
    exit_code: 0,
    batch_id: null,
    created_at: NOW_SEC - 20,
    updated_at: NOW_SEC - 10,
    finished_at: NOW_SEC - 10,
  };
  const unbatched = attentionForJobs(
    [unbatchedFailure, unbatchedSuccess],
    { now: NOW_SEC },
  );
  assert.equal(unbatched.get("adhoc-fail")?.active, true);
  assert.equal(unbatched.get("adhoc-fail")?.resolved, false);
  assert.equal(unbatched.get("adhoc-fail")?.resolved_by, null);

  const explicitFailure = {
    ...unbatchedFailure,
    job_id: "batch-fail",
    batch_id: "batch-explicit",
  };
  const mixed = attentionForJobs([explicitFailure, unbatchedSuccess], {
    now: NOW_SEC,
  });
  assert.equal(mixed.get("batch-fail")?.active, true);
  assert.equal(mixed.get("batch-fail")?.resolved, false);
  assert.equal(mixed.get("batch-fail")?.resolved_by, null);
});

test("overlapping concurrent batches never supersede an older live failure", () => {
  const attention = attentionForJobs(
    [
      {
        job_id: "batch-a-fail",
        status: "failed",
        exit_code: 1,
        batch_id: "batch-a",
        created_at: NOW_SEC - 100,
        updated_at: NOW_SEC - 30,
        finished_at: NOW_SEC - 30,
      },
      {
        job_id: "batch-b-ok",
        status: "completed",
        exit_code: 0,
        batch_id: "batch-b",
        // Batch B begins while A is still running/ending: overlap, not a clean
        // phase handoff.
        created_at: NOW_SEC - 50,
        updated_at: NOW_SEC - 10,
        finished_at: NOW_SEC - 10,
      },
    ],
    { now: NOW_SEC },
  );
  assert.equal(attention.get("batch-a-fail")?.active, true);
  assert.equal(attention.get("batch-a-fail")?.resolved, false);
  assert.equal(attention.get("batch-a-fail")?.resolved_by, null);
});

test("strictly sequential batches supersede an earlier clean-phase failure", () => {
  const attention = attentionForJobs(
    [
      {
        job_id: "batch-a-fail",
        status: "failed",
        exit_code: 1,
        batch_id: "batch-a",
        created_at: NOW_SEC - 100,
        updated_at: NOW_SEC - 60,
        finished_at: NOW_SEC - 60,
      },
      {
        job_id: "batch-b-ok",
        status: "completed",
        exit_code: 0,
        batch_id: "batch-b",
        // B starts strictly after A's latest end/update.
        created_at: NOW_SEC - 50,
        updated_at: NOW_SEC - 10,
        finished_at: NOW_SEC - 10,
      },
    ],
    { now: NOW_SEC },
  );
  assert.equal(attention.get("batch-a-fail")?.active, false);
  assert.equal(attention.get("batch-a-fail")?.resolved, true);
  assert.equal(attention.get("batch-a-fail")?.resolved_by, "superseded");
  assert.equal(attention.get("batch-a-fail")?.resolved_by_job_id, "batch-b-ok");
  assert.equal(attention.get("batch-a-fail")?.resolved_at, NOW_SEC - 10);
});

// ---------------------------------------------------------------------------
// Settings + topology metadata + hooks.json
// ---------------------------------------------------------------------------

test("developer_tools_enabled defaults to false and persists through app_job_action", async () => {
  const fixture = setup();
  try {
    assert.equal(DEFAULT_UNIFIED_SETTINGS.developer_tools_enabled, false);
    assert.equal(
      readUnifiedSettings(fixture.state, { env: {}, pluginRoot: fixture.plugins })
        .developer_tools_enabled,
      false,
    );

    const server = new MCPServer(fixture.manager, fixture.monitor);
    const response = await server.handleRequest({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "app_job_action",
        arguments: {
          action: "update_settings",
          settings: { developer_tools_enabled: true },
        },
      },
    });
    assert.ok(response);
    assert.equal((response as Dict).result.isError, false);
    const structured = (response as Dict).result.structuredContent as Dict;
    assert.equal(structured.settings.developer_tools_enabled, true);
    assert.equal(readConfig(fixture.state).developer_tools_enabled, true);
    assert.equal(
      readUnifiedSettings(fixture.state, { env: {}, pluginRoot: fixture.plugins })
        .developer_tools_enabled,
      true,
    );

    // Invalid types are rejected without clobbering the persisted value.
    const bad = await server.handleRequest({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: {
        name: "app_job_action",
        arguments: {
          action: "update_settings",
          settings: { developer_tools_enabled: "yes" },
        },
      },
    });
    assert.ok(bad);
    assert.equal((bad as Dict).result.isError, true);
    assert.equal(readConfig(fixture.state).developer_tools_enabled, true);
  } finally {
    cleanup(fixture.base);
  }
});

test("every topology node exposes dependency, chronology, batch and attention metadata", () => {
  const fixture = setup();
  try {
    seedJob(fixture, {
      job_id: "root-job",
      status: "completed",
      batch_id: "batch-meta",
      created_at: NOW_SEC - 50,
      started_at: NOW_SEC - 49,
      finished_at: NOW_SEC - 40,
    });
    seedJob(fixture, {
      job_id: "child-job",
      status: "completed",
      batch_id: "batch-meta",
      depends_on: ["root-job"],
      created_at: NOW_SEC - 30,
      started_at: NOW_SEC - 29,
      finished_at: NOW_SEC - 20,
    });
    const state = cockpit(fixture, { batchId: "batch-meta" });
    for (const node of state.topology.nodes as Dict[]) {
      assert.ok(Array.isArray(node.depends_on), `${node.id} depends_on`);
      assert.ok("created_at" in node, `${node.id} created_at`);
      assert.ok("started_at" in node, `${node.id} started_at`);
      assert.ok("ended_at" in node, `${node.id} ended_at`);
      assert.ok("batch_id" in node, `${node.id} batch_id`);
      assert.ok(node.attention && typeof node.attention === "object", `${node.id} attention`);
    }
    const root = state.topology.nodes.find((node: Dict) => node.id === "root-job");
    const child = state.topology.nodes.find((node: Dict) => node.id === "child-job");
    assert.deepEqual(child?.depends_on, ["root-job"]);
    assert.equal(root?.batch_id, "batch-meta");
    assert.equal(child?.created_at, NOW_SEC - 30);
    assert.equal(child?.started_at, NOW_SEC - 29);
    assert.equal(child?.ended_at, NOW_SEC - 20);
    const edge = state.topology.edges.find(
      (item: Dict) => item.from === "root-job" && item.to === "child-job",
    );
    assert.ok(edge, "dependency edge exists");
  } finally {
    cleanup(fixture.base);
  }
});

test("hooks.json keeps PreInvocation and Stop as flat handler arrays (no matcher)", () => {
  const hooks = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), "hooks.json"), "utf8"),
  );
  for (const group of Object.values(hooks) as Dict[]) {
    assert.ok(Array.isArray(group.PreInvocation), "PreInvocation must be an array");
    assert.ok(Array.isArray(group.Stop), "Stop must be an array");
    for (const handler of group.PreInvocation) {
      assert.equal(handler.type, "command");
      assert.equal(typeof handler.command, "string");
      assert.equal("matcher" in handler, false);
      assert.equal("hooks" in handler, false);
    }
    for (const handler of group.Stop) {
      assert.equal(handler.type, "command");
      assert.equal(typeof handler.command, "string");
      assert.equal("matcher" in handler, false);
      assert.equal("hooks" in handler, false);
    }
    for (const entry of group.PreToolUse ?? []) {
      assert.ok(Array.isArray(entry.hooks), "PreToolUse is matcher-grouped");
    }
  }
});

test("updateUnifiedSettings validates developer_tools_enabled as a boolean", () => {
  const base = tmp();
  const state = path.join(base, "state");
  fs.mkdirSync(state, { recursive: true });
  try {
    const updated = updateUnifiedSettings(
      state,
      { developer_tools_enabled: true },
      { env: {}, pluginRoot: path.join(base, "plugins") },
    );
    assert.equal(updated.developer_tools_enabled, true);
    assert.throws(
      () =>
        updateUnifiedSettings(
          state,
          { developer_tools_enabled: 1 },
          { env: {}, pluginRoot: path.join(base, "plugins") },
        ),
      /developer_tools_enabled/,
    );
    assert.equal(readConfig(state).developer_tools_enabled, true);
  } finally {
    cleanup(base);
  }
});
