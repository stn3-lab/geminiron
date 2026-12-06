// Session Cockpit v6 backend phase 1 regression suite.
//
// Covers: settings precedence + fresh update responses, 512k context window +
// ground-truth used tokens + breakdown keys, brain-orb isolation from subagent
// failures / cache TTL, structured failure diagnostics, and abnormal terminal
// wake-ups bypassing `user_moved_on` deferral.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import {
  buildCockpitState,
  computeBrainState,
} from "../src/cockpit/cockpit_bridge";
import {
  CLAUDE_CONTEXT_WINDOW,
  ContextMonitor,
  DEFAULT_CONTEXT_WINDOW,
  reconcileContextBuckets,
  windowLimitFor,
} from "../src/cockpit/context_monitor";
import { JobManager } from "../src/jobs/jobs";
import { runNotifierTick } from "../src/wake/notifier";
import { readPendingCompletions } from "../src/wake/pending_completions";
import { MCPServer } from "../src/mcp/server";
import {
  readConfig,
  readUnifiedSettings,
  resolveDefaultExecutor,
  resolveGranularity,
  updateUnifiedSettings,
} from "../src/shared/settings";

type Dict = Record<string, any>;

const NOW_MS = new Date(2026, 4, 1, 12, 0, 0).getTime();
const NOW_SEC = NOW_MS / 1000;

function tmp(prefix = "geminiron-v6-"): string {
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
): void {
  const target = transcriptPath(fixture, conversationId);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(
    target,
    `${steps.map((step) => JSON.stringify(step)).join("\n")}\n`,
    "utf8",
  );
  fs.utimesSync(target, mtimeSec, mtimeSec);
}

function iso(date: Date): string {
  return date.toISOString();
}

function plannerStep(
  index: number,
  createdAt: Date,
  input: number,
  cacheRead: number,
  content = "ok",
): Dict {
  return {
    step_index: index,
    source: "MODEL",
    type: "PLANNER_RESPONSE",
    created_at: iso(createdAt),
    model: "gemini-3-pro",
    content,
    thinking: "",
    tool_calls: [],
    input_tokens: input,
    cache_read_tokens: cacheRead,
    output_tokens: 100,
  };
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
    batch_id: "batch-v6",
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
    batchId: "batch-v6",
    limit: 40,
    ...options,
  }) as Dict;
}

// ---------------------------------------------------------------------------
// 1. Settings precedence + fresh update responses
// ---------------------------------------------------------------------------

test("state config beats plugin config for granularity and executor, and cockpit preserves it", () => {
  const fixture = setup();
  try {
    fs.writeFileSync(
      path.join(fixture.plugins, "config.json"),
      JSON.stringify({
        delegation_granularity: "coarse",
        default_executor: "codex",
      }),
      "utf8",
    );
    fs.writeFileSync(
      path.join(fixture.state, "config.json"),
      JSON.stringify({
        delegation_granularity: "fine",
        default_executor: "claude",
      }),
      "utf8",
    );

    assert.equal(
      resolveGranularity(fixture.state, { env: {}, pluginRoot: fixture.plugins }),
      "fine",
    );
    assert.equal(
      resolveDefaultExecutor(fixture.plugins, fixture.state, {}),
      "claude",
    );
    const settings = readUnifiedSettings(fixture.state, {
      env: {},
      pluginRoot: fixture.plugins,
    });
    assert.equal(settings.delegation_granularity, "fine");
    assert.equal(settings.default_executor, "claude");
    assert.deepEqual(settings.env_overrides, {});

    // Explicit env still wins for the process.
    const overridden = readUnifiedSettings(fixture.state, {
      env: {
        GEMINIRON_GRANULARITY: "coarse",
        GEMINIRON_DEFAULT_EXECUTOR: "codex",
      },
      pluginRoot: fixture.plugins,
    });
    assert.equal(overridden.delegation_granularity, "coarse");
    assert.equal(overridden.default_executor, "codex");
    assert.deepEqual(overridden.env_overrides, {
      delegation_granularity: "GEMINIRON_GRANULARITY",
      default_executor: "GEMINIRON_DEFAULT_EXECUTOR",
    });
    assert.equal(readConfig(fixture.state).delegation_granularity, "fine");
    assert.equal(readConfig(fixture.state).default_executor, "claude");

    let state = cockpit(fixture);
    assert.equal(state.settings.delegation_granularity, "fine");
    assert.equal(state.settings.default_executor, "claude");
    assert.equal(state.delegation_granularity, "fine");
    assert.equal(state.default_executor, "claude");
    assert.equal(state.dashboard.delegation_granularity, "fine");
    assert.equal(state.dashboard.default_executor, "claude");
    assert.equal(state.context.settings.delegation_granularity, "fine");
    assert.equal(state.context.settings.default_executor, "claude");

    // A stale dashboard/manifest value must NOT overwrite the persisted choice.
    const original = fixture.manager.getDashboardState.bind(fixture.manager);
    (fixture.manager as Dict).getDashboardState = (options: Dict = {}) => ({
      ...original(options),
      delegation_granularity: "coarse",
      default_executor: "codex",
      settings: { delegation_granularity: "coarse", default_executor: "codex" },
    });
    state = cockpit(fixture);
    assert.equal(state.settings.delegation_granularity, "fine");
    assert.equal(state.settings.default_executor, "claude");
    assert.equal(state.delegation_granularity, "fine");
    assert.equal(state.default_executor, "claude");
    assert.equal(state.dashboard.delegation_granularity, "fine");
    assert.equal(state.dashboard.default_executor, "claude");
    (fixture.manager as Dict).getDashboardState = original;
  } finally {
    cleanup(fixture.base);
  }
});

test("backend settings enforce critical >= warn + 5 within the valid range", () => {
  const fixture = setup();
  try {
    const highWarn = updateUnifiedSettings(
      fixture.state,
      { context_warn_pct: 90, context_critical_pct: 80 },
      { env: {}, pluginRoot: fixture.plugins },
    );
    assert.equal(highWarn.context_warn_pct, 90);
    assert.equal(highWarn.context_critical_pct, 95);

    const lowCritical = updateUnifiedSettings(
      fixture.state,
      { context_warn_pct: 60, context_critical_pct: 62 },
      { env: {}, pluginRoot: fixture.plugins },
    );
    assert.equal(lowCritical.context_warn_pct, 60);
    assert.equal(lowCritical.context_critical_pct, 65);
    assert.equal(readConfig(fixture.state).context_critical_pct, 65);
  } finally {
    cleanup(fixture.base);
  }
});

test("app_job_action update_settings returns the freshly saved settings and snapshot", async () => {
  const fixture = setup();
  try {
    fs.writeFileSync(
      path.join(fixture.plugins, "config.json"),
      JSON.stringify({
        delegation_granularity: "coarse",
        default_executor: "codex",
      }),
      "utf8",
    );
    const server = new MCPServer(fixture.manager, fixture.monitor);
    const response = (await server.handleRequest({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "app_job_action",
        arguments: {
          action: "update_settings",
          settings: {
            delegation_granularity: "fine",
            default_executor: "claude",
            context_warn_pct: 55,
            language: "en",
          },
        },
      },
    })) as Dict;
    assert.equal(response.result.isError, false);
    const structured = response.result.structuredContent as Dict;
    assert.equal(structured.settings.delegation_granularity, "fine");
    assert.equal(structured.settings.default_executor, "claude");
    assert.equal(structured.settings.context_warn_pct, 55);
    assert.equal(structured.settings.language, "en");
    assert.equal(structured.default_executor, "claude");
    assert.equal(structured.delegation_granularity, "fine");
    assert.equal(structured.context.settings.delegation_granularity, "fine");
    const content = JSON.parse(response.result.content[0].text) as Dict;
    assert.equal(content.settings.delegation_granularity, "fine");
    assert.equal(content.settings_summary.default_executor, "claude");
    assert.deepEqual(content.settings_summary.env_overrides, {});
    assert.equal(readConfig(fixture.state).delegation_granularity, "fine");
    assert.equal(readConfig(fixture.state).default_executor, "claude");

    const followUp = cockpit(fixture);
    assert.equal(followUp.settings.delegation_granularity, "fine");
    assert.equal(followUp.settings.default_executor, "claude");
  } finally {
    cleanup(fixture.base);
  }
});

// ---------------------------------------------------------------------------
// 2. 512k window + authoritative used tokens + stable breakdown keys
// ---------------------------------------------------------------------------

test("context window is 512k, used tokens follow the latest PLANNER_RESPONSE, and buckets reconcile", () => {
  const fixture = setup();
  try {
    assert.equal(DEFAULT_CONTEXT_WINDOW, 512_000);
    assert.equal(windowLimitFor("gemini-3-pro", 0), 512_000);
    assert.equal(windowLimitFor("gemini-3-flash", 0), 512_000);
    assert.equal(windowLimitFor("claude-sonnet-4", 0), CLAUDE_CONTEXT_WINDOW);
    assert.equal(windowLimitFor("claude-sonnet-4", 0), 200_000);

    const start = new Date(NOW_MS - 10 * 60_000);
    writeTranscript(fixture, "conv-used", [
      {
        step_index: 0,
        source: "USER_EXPLICIT",
        type: "USER_INPUT",
        created_at: iso(start),
        content: "inspect the parser",
      },
      plannerStep(1, new Date(start.getTime() + 5_000), 7_000, 1_000, "first"),
      plannerStep(2, new Date(NOW_MS - 30_000), 40_000, 13_500, "answer"),
    ]);
    const snapshot = fixture.monitor.snapshot("conv-used", "since_reset", null) as Dict;
    const context = snapshot.context;
    const authoritative = 40_000 + 13_500;
    assert.equal(context.total_used_tokens, authoritative);
    assert.equal(context.window_limit, 512_000);
    assert.equal(context.used_pct, 10.45);
    assert.equal(
      context.buckets.reduce(
        (sum: number, bucket: Dict) => sum + bucket.tokens,
        0,
      ),
      authoritative,
    );
    assert.deepEqual(
      context.buckets.map((bucket: Dict) => bucket.key),
      [
        "messages",
        "system_prompt",
        "system_tools",
        "mcp_tools",
        "skills",
        "memory_files",
        "host_context",
      ],
    );
    for (const bucket of context.buckets) {
      assert.equal(typeof bucket.key, "string");
      assert.ok(bucket.key.length > 0);
      assert.equal(typeof bucket.label, "string");
      assert.ok(bucket.label.length > 0);
    }
    const host = context.buckets.find((bucket: Dict) => bucket.key === "host_context");
    assert.ok(host.tokens > 0, "positive residual must land in host_context");
  } finally {
    cleanup(fixture.base);
  }
});

test("context breakdown reconciles exactly when fixed buckets exceed totalUsed", () => {
  const buckets: Record<string, number> = {
    messages: 9_100,
    system_prompt: 30_000,
    system_tools: 24_000,
    mcp_tools: 18_000,
    skills: 9_000,
    memory_files: 6_000,
    host_context: 0,
  };
  const total = reconcileContextBuckets(buckets, 12_345);
  assert.equal(total, 12_345);
  assert.equal(
    Object.values(buckets).reduce((sum, value) => sum + value, 0),
    total,
  );
  assert.equal(buckets.messages, 0, "over-sum must not leave messages above the budget");
  assert.ok(buckets.host_context >= 0);
  assert.ok(
    buckets.system_prompt + buckets.system_tools + buckets.mcp_tools +
      buckets.skills + buckets.memory_files <= total,
    "proportional trim must keep fixed buckets at or below the authoritative total",
  );

  // A defensive over-sum that survived an earlier reconciliation is also trimmed.
  const alreadyOver: Record<string, number> = {
    messages: 500,
    system_prompt: 500,
    system_tools: 500,
    mcp_tools: 0,
    skills: 0,
    memory_files: 0,
    host_context: 500,
  };
  reconcileContextBuckets(alreadyOver, 1_000);
  assert.equal(
    Object.values(alreadyOver).reduce((sum, value) => sum + value, 0),
    1_000,
  );
});

// ---------------------------------------------------------------------------
// 3. Brain orb isolation: subagent failures and cache TTL never recolor it
// ---------------------------------------------------------------------------

test("brain stays idle/working when subagents fail or time out", () => {
  const fixture = setup();
  try {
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
    const failed = computeBrainState({
      ...calm,
      attention_open_count: 3,
      pending_completions_count: 2,
      ttl_risk: true,
    });
    assert.equal(failed.state, "idle");
    assert.equal(failed.cache_ttl_alert, true);
    assert.equal(failed.health_summary.attention_open_count, 3);
    assert.equal(failed.health_summary.pending_completions_count, 2);

    seedJob(fixture, {
      job_id: "v6-subagent-timed-out",
      status: "timed_out",
      timeout_reason: "wall_clock",
      created_at: NOW_SEC - 600,
      finished_at: NOW_SEC,
    });
    seedJob(fixture, {
      job_id: "v6-subagent-loop-guard",
      status: "failed",
      timeout_reason: "loop_guard",
      loop_health: "tripped",
      loop_warning_reason: "循环熔断",
      created_at: NOW_SEC - 500,
      finished_at: NOW_SEC - 10,
    });
    const state = cockpit(fixture);
    assert.ok(state.attention_open_count >= 1);
    assert.equal(state.brain.state, "idle");
    assert.equal(state.brain.reason, null);
    const brainNode = state.topology.nodes.find((node: Dict) => node.id === "brain");
    assert.equal(brainNode?.status, "idle");
    assert.notEqual(brainNode?.orb_state, "failed");
    assert.notEqual(brainNode?.orb_state, "slow_warn");
    const timedOutNode = state.topology.nodes.find(
      (node: Dict) => node.id === "v6-subagent-timed-out",
    );
    assert.equal(timedOutNode?.failure_code, "timed_out");

    const working = computeBrainState({
      ...calm,
      activity: { brain_active: true, source: "transcript", reason: "USER_INPUT" },
      attention_open_count: 1,
    });
    assert.equal(working.state, "working");
  } finally {
    cleanup(fixture.base);
  }
});

test("low cache TTL at ~20% context stays a badge and keeps the brain calm", () => {
  const fixture = setup();
  try {
    updateUnifiedSettings(
      fixture.state,
      { ttl_warning_minutes: 1, ttl_warning_enabled: true },
      { env: {}, pluginRoot: fixture.plugins },
    );
    const activityAt = new Date(NOW_MS - 50_000);
    writeTranscript(
      fixture,
      "conv-ttl",
      [
        {
          step_index: 0,
          source: "USER_EXPLICIT",
          type: "USER_INPUT",
          created_at: iso(new Date(NOW_MS - 120_000)),
          content: "keep working",
        },
        plannerStep(1, activityAt, 95_000, 5_000, "ok"),
      ],
      NOW_SEC - 50,
    );
    const state = buildCockpitState(fixture.manager, fixture.monitor, {
      projectRoot: fixture.project,
      conversationId: "conv-ttl",
      window: "since_reset",
    }) as Dict;
    assert.ok(state.context.used_pct < state.context.warn_pct);
    assert.equal(state.context.ttl_risk, true);
    assert.equal(state.brain.state, "idle");
    assert.equal(state.brain.cache_ttl_alert, true);
    assert.equal(state.brain.health_summary.cache_ttl_alert, true);
    const brainNode = state.topology.nodes.find((node: Dict) => node.id === "brain");
    assert.notEqual(brainNode?.orb_state, "slow_warn");
    assert.notEqual(brainNode?.status, "warning");
  } finally {
    cleanup(fixture.base);
  }
});

// ---------------------------------------------------------------------------
// 4. Structured failure diagnostics
// ---------------------------------------------------------------------------

test("failed/timed-out/cancelled nodes expose structured failure diagnostics", () => {
  const fixture = setup();
  try {
    seedJob(fixture, {
      job_id: "v6-failed",
      status: "failed",
      exit_code: 1,
      failure_reason:
        "AssertionError: expected 1 to equal 2\n    at Object.<anonymous> (/tmp/x.test.ts:10:3)\n    at run (node:internal:1:1)",
      created_at: NOW_SEC - 125,
      finished_at: NOW_SEC - 5,
    });
    seedJob(fixture, {
      job_id: "v6-idle-timeout",
      status: "timed_out",
      timeout_reason: "idle",
      created_at: NOW_SEC - 610,
      finished_at: NOW_SEC - 10,
    });
    seedJob(fixture, {
      job_id: "v6-loop-guard",
      status: "failed",
      timeout_reason: "loop_guard",
      loop_health: "tripped",
      loop_warning_reason: "循环熔断：连续工具错误 5 次",
      created_at: NOW_SEC - 90,
      finished_at: NOW_SEC - 20,
    });
    seedJob(fixture, {
      job_id: "v6-cancelled",
      status: "canceled",
      created_at: NOW_SEC - 45,
      finished_at: NOW_SEC - 15,
    });
    seedJob(fixture, {
      job_id: "v6-completed",
      status: "completed",
      created_at: NOW_SEC - 40,
      finished_at: NOW_SEC - 20,
    });

    const state = cockpit(fixture);
    const nodes = new Map(
      state.topology.nodes.map((node: Dict) => [node.id, node]),
    );
    const failed = nodes.get("v6-failed") as Dict;
    assert.equal(failed.failure_code, "failed");
    assert.equal(failed.failure_duration_sec, 120);
    assert.equal(failed.failure_touched_files, false);
    assert.match(failed.failure_detail, /AssertionError/);
    assert.ok(!failed.failure_detail.includes("\n"));
    assert.ok(failed.failure_detail.length <= 240);

    const idle = nodes.get("v6-idle-timeout") as Dict;
    assert.equal(idle.failure_code, "idle_timeout");
    assert.equal(typeof idle.failure_duration_sec, "number");
    assert.ok(idle.failure_duration_sec > 0);

    const loop = nodes.get("v6-loop-guard") as Dict;
    assert.equal(loop.failure_code, "loop_guard");
    assert.match(loop.failure_detail, /循环熔断/);

    const cancelled = nodes.get("v6-cancelled") as Dict;
    assert.equal(cancelled.failure_code, "cancelled");

    const completed = nodes.get("v6-completed") as Dict;
    assert.equal(completed.failure_code, null);
    assert.equal(completed.failure_duration_sec, null);
    assert.equal(completed.failure_detail, null);

    const dashboardJob = state.dashboard.jobs.find(
      (job: Dict) => job.job_id === "v6-idle-timeout",
    ) as Dict;
    assert.equal(dashboardJob.failure_code, "idle_timeout");
    assert.equal(typeof dashboardJob.failure_duration_sec, "number");
    assert.equal(dashboardJob.failure_touched_files, false);
  } finally {
    cleanup(fixture.base);
  }
});

// ---------------------------------------------------------------------------
// 5. Abnormal terminal jobs bypass `user_moved_on` deferral
// ---------------------------------------------------------------------------

function writeNotifierConversation(
  appDataDir: string,
  conversation: string,
): void {
  const target = path.join(
    appDataDir,
    "brain",
    conversation,
    ".system_generated",
    "logs",
    "transcript.jsonl",
  );
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(
    target,
    `${[
      { step_index: 0, type: "USER_INPUT", created_at: 1000, content: "first" },
      { step_index: 1, type: "USER_INPUT", created_at: 2000, content: "second" },
    ]
      .map((row) => JSON.stringify(row))
      .join("\n")}\n`,
    "utf8",
  );
  const old = Math.floor(Date.now() / 1000) - 120;
  fs.utimesSync(target, old, old);
}

function writeNotifierJob(
  stateDir: string,
  jobId: string,
  conversation: string,
  status: string,
  extra: Dict = {},
): string {
  const jobDir = path.join(stateDir, "jobs", jobId);
  fs.mkdirSync(jobDir, { recursive: true });
  fs.writeFileSync(
    path.join(jobDir, "meta.json"),
    JSON.stringify({
      job_id: jobId,
      status,
      task_title: jobId,
      exit_code: status === "completed" ? 0 : 1,
      origin_conversation_id: conversation,
      notified_at: null,
      finished_at: Date.now() / 1000,
      wake_anchor: {
        user_turns: 1,
        last_user_ts: 1000,
        step_count: 1,
        captured_at: 1000,
      },
      ...extra,
    }),
    "utf8",
  );
  fs.writeFileSync(path.join(jobDir, "last_message.md"), "result", "utf8");
  return jobDir;
}

async function runWake(
  status: string,
  extra: Dict = {},
): Promise<{
  sends: number;
  skipped: string[];
  pending: number;
  meta: Dict;
}> {
  const stateDir = tmp();
  const appDataDir = tmp();
  const conversation = "a1b2c3d4-1111-4222-8333-444455556666";
  writeNotifierConversation(appDataDir, conversation);
  const jobDir = writeNotifierJob(
    stateDir,
    `v6-wake-${status}`,
    conversation,
    status,
    extra,
  );
  const sends: string[] = [];
  try {
    const result = await runNotifierTick({
      stateDir,
      appDataDir,
      deliver: async (_to, message) => {
        sends.push(message);
        return { ok: true, detail: "" };
      },
    });
    return {
      sends: sends.length,
      skipped: result.skipped.map((item) => item.reason),
      pending: readPendingCompletions(stateDir).length,
      meta: JSON.parse(fs.readFileSync(path.join(jobDir, "meta.json"), "utf8")),
    };
  } finally {
    cleanup(stateDir, appDataDir);
  }
}

test("failed/timed-out/loop-guard jobs bypass user_moved_on deferral", async () => {
  const failed = await runWake("failed");
  assert.equal(failed.sends, 1);
  assert.equal(failed.pending, 0);
  assert.ok(!failed.skipped.some((reason) => /user_moved_on/.test(reason)));
  assert.equal(failed.meta.wake_deferred_reason, undefined);
  assert.equal(typeof failed.meta.notified_at, "number");

  const timedOut = await runWake("timed_out", { timeout_reason: "wall_clock" });
  assert.equal(timedOut.sends, 1);
  assert.equal(timedOut.pending, 0);

  const loopGuard = await runWake("failed", {
    timeout_reason: "loop_guard",
    loop_health: "tripped",
  });
  assert.equal(loopGuard.sends, 1);
  assert.equal(loopGuard.pending, 0);
});

test("normal completed jobs keep conversation-aware user_moved_on deferral", async () => {
  const completed = await runWake("completed");
  assert.equal(completed.sends, 0);
  assert.equal(completed.pending, 1);
  assert.ok(completed.skipped.some((reason) => /user_moved_on/.test(reason)));
  assert.equal(completed.meta.wake_deferred_reason, "user_moved_on");
  assert.equal(typeof completed.meta.notified_at, "number");
});

test("intentional cancellations and interruptions keep user_moved_on deferral", async () => {
  for (const status of ["canceled", "cancelled", "interrupted"] as const) {
    const result = await runWake(status);
    assert.equal(result.sends, 0, `${status} must not wake the brain`);
    assert.equal(result.pending, 1, `${status} must land in the inbox`);
    assert.ok(
      result.skipped.some((reason) => /user_moved_on/.test(reason)),
      `${status} must keep the deferral`,
    );
    assert.equal(result.meta.wake_deferred_reason, "user_moved_on");
  }
});
