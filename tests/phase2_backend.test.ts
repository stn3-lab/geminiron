// Phase 2 backend contracts: unified settings, executor probing, equal-scale
// token comparison, and the resolved/unresolved attention model.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import {
  probeEnvironmentCapabilities,
  probeEnvironmentCapabilitiesAsync,
} from "../src/jobs/capabilities";
import { attentionForJobs, buildCockpitState, lifecycleFor } from "../src/cockpit/cockpit_bridge";
import { ContextMonitor, sessionUsageFromSteps } from "../src/cockpit/context_monitor";
import { dismissAttention } from "../src/wake/attention";
import { JobManager } from "../src/jobs/jobs";
import { MCPServer } from "../src/mcp/server";
import {
  DEFAULT_UNIFIED_SETTINGS,
  readConfig,
  readUnifiedSettings,
  setDefaultExecutor,
  updateUnifiedSettings,
} from "../src/shared/settings";
import { atomicWriteJson, withFileLock } from "../src/shared/utils";

type Dict = Record<string, any>;

const NOW_MS = new Date(2026, 4, 1, 12, 0, 0).getTime();
const NOW_SEC = NOW_MS / 1000;

function tmp(prefix = "geminiron-phase2-"): string {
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

function writeTranscript(fixture: Fixture, conversationId: string, steps: Dict[]): void {
  const target = path.join(
    fixture.antigravity,
    "brain",
    conversationId,
    ".system_generated",
    "logs",
    "transcript.jsonl",
  );
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, `${steps.map((step) => JSON.stringify(step)).join("\n")}\n`, "utf8");
}

function plannerStep(
  index: number,
  createdMs: number,
  input: number,
  cached: number,
  output: number,
): Dict {
  return {
    step_index: index,
    source: "MODEL",
    type: "PLANNER_RESPONSE",
    created_at: new Date(createdMs).toISOString(),
    model: "gemini-4-hydrogen-tiered-high",
    input_tokens: input,
    cache_read_tokens: cached,
    output_tokens: output,
    content: "Worked.",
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
    executor: "codex",
    role: "implementer",
    mode: "workspace_write",
    status: "completed",
    created_at: NOW_SEC - 30,
    finished_at: NOW_SEC - 5,
    exit_code: 0,
    effective_cwd: fixture.project,
    project_root: fixture.project,
    project_name: path.basename(fixture.project),
    batch_id: "batch-phase2",
    stdout_path: stdoutPath,
    stderr_path: stderrPath,
    last_msg_path: lastMsgPath,
    ...meta,
  };
  fixture.manager._save_meta(full);
  return full;
}

function makeExecutable(target: string, version = "1.2.3"): void {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, `#!/bin/sh\necho "${version}"\n`, { mode: 0o755 });
  fs.chmodSync(target, 0o755);
}

// ---------------------------------------------------------------------------
// Unified settings
// ---------------------------------------------------------------------------

test("unified settings persist atomically, preserve unknown keys, and reject invalid ranges", () => {
  const base = tmp();
  const state = path.join(base, "state");
  const plugins = path.join(base, "plugins");
  fs.mkdirSync(plugins, { recursive: true });
  try {
    const configPath = path.join(state, "config.json");
    fs.mkdirSync(state, { recursive: true });
    fs.writeFileSync(
      configPath,
      JSON.stringify({ cockpit_api: { enabled: false }, keep_me: 42 }),
      "utf8",
    );

    assert.deepEqual(
      readUnifiedSettings(state, { env: {}, pluginRoot: plugins }),
      DEFAULT_UNIFIED_SETTINGS,
    );

    const updated = updateUnifiedSettings(
      state,
      {
        delegation_granularity: "fine",
        default_executor: "claude",
        strict_delegate: false,
        poll_guard_enabled: false,
        context_warn_pct: 70,
        context_critical_pct: 80,
        ttl_warning_enabled: false,
        ttl_warning_minutes: 1,
        language: "zh",
      },
      { env: {}, pluginRoot: plugins },
    );
    assert.equal(updated.delegation_granularity, "fine");
    assert.equal(updated.default_executor, "claude");
    assert.equal(updated.strict_delegate, false);
    assert.equal(updated.poll_guard_enabled, false);
    assert.equal(updated.context_warn_pct, 70);
    assert.equal(updated.context_critical_pct, 80);
    assert.equal(updated.ttl_warning_enabled, false);
    assert.equal(updated.ttl_warning_minutes, 1);
    assert.equal(updated.language, "zh");

    const saved = readConfig(state);
    assert.deepEqual(saved.cockpit_api, { enabled: false });
    assert.equal(saved.keep_me, 42);
    assert.equal(saved.default_executor, "claude");

    // Environment wins for a process, but the persisted user choice stays put.
    const effective = readUnifiedSettings(state, {
      env: {
        GEMINIRON_GRANULARITY: "coarse",
        GEMINIRON_DEFAULT_EXECUTOR: "codex",
        GEMINIRON_STRICT_DELEGATE: "1",
        GEMINIRON_POLL_GUARD_DISABLE: "false",
      },
      pluginRoot: plugins,
    });
    assert.equal(effective.delegation_granularity, "coarse");
    assert.equal(effective.default_executor, "codex");
    assert.equal(effective.strict_delegate, true);
    assert.equal(effective.poll_guard_enabled, true);
    assert.deepEqual(effective.env_overrides, {
      delegation_granularity: "GEMINIRON_GRANULARITY",
      default_executor: "GEMINIRON_DEFAULT_EXECUTOR",
      strict_delegate: "GEMINIRON_STRICT_DELEGATE",
      poll_guard_enabled: "GEMINIRON_POLL_GUARD_DISABLE",
    });
    assert.equal(readConfig(state).delegation_granularity, "fine");
    assert.equal(readConfig(state).default_executor, "claude");

    assert.equal(setDefaultExecutor(state, "codex", { env: {}, pluginRoot: plugins }), "codex");
    assert.equal(readConfig(state).default_executor, "codex");
    assert.equal(readConfig(state).keep_me, 42);

    const before = fs.readFileSync(configPath, "utf8");
    for (const [patch, pattern] of [
      [{ language: "klingon" }, /Invalid language/],
      [{ context_warn_pct: "high" }, /context_warn_pct/],
      [{ context_warn_pct: 999 }, /context_warn_pct must be between 30 and 90/],
      [{ context_critical_pct: 10 }, /context_critical_pct must be between 40 and 98/],
      [{ ttl_warning_minutes: 999 }, /ttl_warning_minutes must be between 1 and 30/],
    ] as Array<[Record<string, unknown>, RegExp]>) {
      assert.throws(
        () => updateUnifiedSettings(state, patch, { env: {}, pluginRoot: plugins }),
        pattern,
      );
      assert.equal(fs.readFileSync(configPath, "utf8"), before);
    }
  } finally {
    cleanup(base);
  }
});

test("context monitor honors pct thresholds and ttl settings from config.json", () => {
  const fixture = setup();
  try {
    writeTranscript(fixture, "conv-settings", [
      plannerStep(0, NOW_MS - 10 * 60_000, 320_000, 20_000, 100),
    ]);
    let snapshot = fixture.monitor.snapshot("conv-settings", "since_reset", null) as Dict;
    assert.equal(snapshot.settings.context_warn_pct, 60);
    assert.ok(snapshot.alerts.some((alert: Dict) => alert.id === "context_warning"));

    fixture.monitor.updateSettings({
      context_warn_pct: 70,
      context_critical_pct: 75,
      ttl_warning_enabled: false,
      ttl_warning_minutes: 1,
    });
    snapshot = fixture.monitor.snapshot("conv-settings", "since_reset", null) as Dict;
    assert.equal(snapshot.settings.context_warn_pct, 70);
    assert.equal(snapshot.settings.context_critical_pct, 75);
    assert.equal(snapshot.settings.ttl_warning_enabled, false);
    assert.equal(snapshot.settings.ttl_warning_minutes, 1);
    assert.equal(snapshot.context.ttl_warning_enabled, false);
    assert.equal(snapshot.context.ttl_window_sec, 60);
    // 340K / 512K is below 70%, so the warning must disappear.
    assert.equal(
      snapshot.alerts.some((alert: Dict) => alert.id === "context_warning"),
      false,
    );
    assert.equal(
      snapshot.alerts.some((alert: Dict) => alert.id === "cache_ttl_risk"),
      false,
    );
    assert.equal(readConfig(fixture.state).context_warn_pct, 70);

    fixture.monitor.updateSettings({
      context_warn_pct: 40,
      context_critical_pct: 60,
    });
    snapshot = fixture.monitor.snapshot("conv-settings", "since_reset", null) as Dict;
    assert.equal(snapshot.settings.context_warn_pct, 40);
    assert.equal(snapshot.settings.context_critical_pct, 60);
    assert.equal(
      snapshot.alerts.some((alert: Dict) => alert.id === "context_critical"),
      true,
    );
  } finally {
    cleanup(fixture.base);
  }
});

// ---------------------------------------------------------------------------
// Executor probing
// ---------------------------------------------------------------------------

test("executor probe reports all three CLIs with paths, versions and default", async () => {
  const base = tmp();
  const home = path.join(base, "home");
  const bin = path.join(base, "bin");
  try {
    makeExecutable(path.join(bin, "claude"), "claude 9.9.9");
    makeExecutable(path.join(bin, "codex"), "codex 1.2.3");
    makeExecutable(path.join(bin, "dsh"), "0.7.0");
    const cache = new Map();
    const options = {
      env: {
        PATH: bin,
        HOME: home,
        GEMINIRON_DEFAULT_EXECUTOR: "codex",
      },
      platform: "linux" as NodeJS.Platform,
      homeDir: home,
      cache,
      now: () => 1_000,
      forceRefresh: true,
    };

    const probe = probeEnvironmentCapabilities(options);
    assert.equal(probe.executors?.length, 3);
    const byName = Object.fromEntries((probe.executors ?? []).map((item) => [item.name, item]));
    assert.equal(byName.dsh.available, true);
    assert.equal(byName.claude.available, true);
    assert.equal(byName.codex.available, true);
    assert.equal(byName.dsh.path, path.join(bin, "dsh"));
    assert.match(String(byName.claude.version), /9\.9\.9/);
    assert.equal(byName.codex.is_default, true);
    assert.equal(byName.dsh.is_default, false);

    // The short cache survives a deleted executable; forceRefresh notices it.
    fs.rmSync(path.join(bin, "claude"));
    const cached = probeEnvironmentCapabilities({ ...options, forceRefresh: false });
    assert.equal(cached.claude, true);
    const refreshed = probeEnvironmentCapabilities({ ...options, forceRefresh: true });
    assert.equal(refreshed.claude, false);
    assert.equal(refreshed.dsh, true);

    const asyncProbe = await probeEnvironmentCapabilitiesAsync({
      ...options,
      forceRefresh: true,
    });
    assert.equal(asyncProbe.executors?.length, 3);
    assert.equal(asyncProbe.codex, true);
  } finally {
    cleanup(base);
  }
});

test("executor probe never throws when every CLI is missing", () => {
  const base = tmp();
  try {
    const probe = probeEnvironmentCapabilities({
      env: { PATH: "", HOME: base },
      platform: "linux",
      homeDir: base,
      cache: new Map(),
      forceRefresh: true,
    });
    assert.equal(probe.dsh, false);
    assert.equal(probe.claude, false);
    assert.equal(probe.codex, false);
    assert.equal(probe.executors?.length, 3);
    assert.ok(probe.executors?.every((item) => item.available === false));
  } finally {
    cleanup(base);
  }
});

// ---------------------------------------------------------------------------
// Main vs subagent token comparison
// ---------------------------------------------------------------------------

test("session scorecard compares exact PLANNER_RESPONSE totals with subagents", () => {
  const conversation = "aaaaaaaa-1111-4222-8333-444455556666";
  const fixture = setup();
  try {
    writeTranscript(fixture, conversation, [
      plannerStep(0, NOW_MS - 120_000, 1_000, 400, 100),
      {
        step_index: 1,
        source: "SYSTEM",
        type: "CHECKPOINT",
        created_at: new Date(NOW_MS - 90_000).toISOString(),
        input_tokens: 5_000,
        cache_read_tokens: 0,
        output_tokens: 50,
        content: "# Resuming from a compaction",
      },
      plannerStep(2, NOW_MS - 60_000, 2_000, 1_600, 200),
    ]);
    fs.writeFileSync(
      fixture.manager.conversationBindingPath,
      JSON.stringify({ conversation_id: conversation, at: NOW_SEC }),
      "utf8",
    );
    seedJob(fixture, {
      job_id: "sub-a",
      origin_conversation_id: conversation,
      status: "completed",
      telemetry: {
        input_tokens: 1_000,
        cached_input_tokens: 700,
        net_new_input_tokens: 300,
        output_tokens: 200,
        total_tokens: 1_200,
        tool_calls: 2,
      },
    });
    seedJob(fixture, {
      job_id: "sub-b",
      origin_conversation_id: conversation,
      status: "completed",
      telemetry: {
        input_tokens: 500,
        cached_input_tokens: 100,
        net_new_input_tokens: 400,
        output_tokens: 50,
        total_tokens: 550,
        tool_calls: 1,
      },
    });
    seedJob(fixture, {
      job_id: "sub-c",
      origin_conversation_id: conversation,
      status: "completed",
      telemetry: {},
    });

    const state = buildCockpitState(fixture.manager, fixture.monitor, {
      conversationId: conversation,
      scope: "session",
      limit: 1,
    });
    assert.deepEqual(Object.keys(state.session_scorecard.comparison).sort(), [
      "main",
      "subagents",
    ]);
    const main = state.session_scorecard.comparison.main;
    assert.equal(main.uncached_input_tokens, 3_000);
    assert.equal(main.cached_tokens, 2_000);
    assert.equal(main.output_tokens, 300);
    assert.equal(main.input_total_tokens, 5_000);
    assert.equal(main.total_tokens, 5_300);
    assert.equal(main.cache_hit_rate, 0.4);
    assert.equal(main.calls, 2);
    assert.equal(main.has_data, true);
    assert.equal(state.context.session_usage.total_tokens, 5_300);

    const subagents = state.session_scorecard.comparison.subagents;
    assert.equal(subagents.uncached_input_tokens, 700);
    assert.equal(subagents.cached_tokens, 800);
    assert.equal(subagents.output_tokens, 250);
    assert.equal(subagents.total_tokens, 1_750);
    assert.equal(subagents.cache_hit_rate, 0.5333);
    assert.equal(subagents.job_count, 3);
    assert.equal(subagents.tool_calls, 3);
    assert.equal(subagents.has_data, true);

    // Session scope must not truncate to the display `limit`.
    assert.equal(state.session_scorecard.tasks_total, 3);
    // Existing fields stay backwards compatible.
    assert.equal(state.session_scorecard.subagent_tokens_total, 1_750);
    assert.equal(state.session_scorecard.subagent_cached_tokens, 800);
  } finally {
    cleanup(fixture.base);
  }
});

test("sessionUsageFromSteps ignores CHECKPOINT rows and returns null cache rate without input", () => {
  const usage = sessionUsageFromSteps([
    plannerStep(0, NOW_MS, 100, 0, 10),
    {
      step_index: 1,
      type: "CHECKPOINT",
      input_tokens: 900,
      cache_read_tokens: 99,
      output_tokens: 99,
    },
    plannerStep(2, NOW_MS + 1, 0, 50, 0),
  ]);
  assert.equal(usage.uncached_input_tokens, 100);
  assert.equal(usage.cached_tokens, 50);
  assert.equal(usage.input_total_tokens, 150);
  assert.equal(usage.output_tokens, 10);
  assert.equal(usage.total_tokens, 160);
  assert.equal(usage.calls, 2);

  const empty = sessionUsageFromSteps([]);
  assert.equal(empty.cache_hit_rate, null);
  assert.equal(empty.has_data, false);
});

// ---------------------------------------------------------------------------
// Attention classification
// ---------------------------------------------------------------------------

test("attentionForJobs classifies unresolved, retry, downstream and dismissed states", () => {
  const failed = {
    job_id: "failed",
    status: "failed",
    created_at: 10,
    finished_at: 11,
    depends_on: [],
  };
  const retry = {
    job_id: "retry",
    parent_job_id: "failed",
    root_job_id: "failed",
    status: "completed",
    created_at: 12,
    finished_at: 13,
    depends_on: [],
    verification: { review: { status: "approved" } },
  };
  const retried = attentionForJobs([failed, retry]);
  assert.equal(retried.get("failed")?.active, false);
  assert.equal(retried.get("failed")?.resolved, true);
  assert.equal(retried.get("failed")?.resolved_by, "retry");
  assert.equal(retried.get("failed")?.source_job_id, "failed");
  assert.equal(retried.get("failed")?.resolved_by_job_id, "retry");

  const changes = attentionForJobs([
    {
      job_id: "changes",
      status: "completed",
      created_at: 20,
      verification: { review: { status: "changes_requested" } },
    },
  ]);
  assert.equal(changes.get("changes")?.active, true);
  assert.equal(changes.get("changes")?.code, "changes_requested");

  // A completed job is NOT escalated just because a heuristic "gate" flipped:
  // the old `gate_failed` attention code is gone for good.
  const clean = attentionForJobs([
    {
      job_id: "clean",
      status: "completed",
      created_at: 30,
      verification: { review: { status: "approved" } },
    },
  ]);
  assert.equal(clean.get("clean")?.active, false);
  assert.equal(clean.get("clean")?.code, null);

  const fix = {
    job_id: "fix",
    status: "completed",
    created_at: 41,
    finished_at: 42,
    depends_on: ["failed"],
    verification: { review: { status: "approved" } },
  };
  const downstream = attentionForJobs([{ ...failed }, fix]);
  assert.equal(downstream.get("failed")?.active, false);
  assert.equal(downstream.get("failed")?.resolved_by, "downstream");
  assert.equal(downstream.get("failed")?.resolved_by_job_id, "fix");

  const base = tmp();
  try {
    dismissAttention(base, {
      jobId: "failed",
      nodeId: "failed",
      conversationId: "conv",
      dismissedAt: 99,
    });
    const dismissed = attentionForJobs([{ ...failed }], {
      stateDir: base,
      conversationId: "conv",
    });
    assert.equal(dismissed.get("failed")?.active, false);
    assert.equal(dismissed.get("failed")?.resolved_by, "dismissed");
    assert.equal(dismissed.get("failed")?.resolved_at, 99);
  } finally {
    cleanup(base);
  }
});

test("lifecycle ignores resolved historical failures and exposes attention_open_count", () => {
  const fixture = setup();
  try {
    seedJob(fixture, {
      job_id: "root-failed",
      status: "failed",
      created_at: NOW_SEC - 30,
      finished_at: NOW_SEC - 20,
      batch_id: "batch-attn",
    });
    let state = buildCockpitState(fixture.manager, fixture.monitor, {
      projectRoot: fixture.project,
      batchId: "batch-attn",
    });
    let node = state.topology.nodes.find((item) => item.id === "root-failed");
    assert.equal(node?.attention.active, true);
    assert.equal(node?.attention.code, "failed");
    assert.equal(state.attention_open_count, 1);
    assert.equal(state.lifecycle, "warn");

    seedJob(fixture, {
      job_id: "retry-ok",
      parent_job_id: "root-failed",
      root_job_id: "root-failed",
      status: "completed",
      created_at: NOW_SEC - 10,
      finished_at: NOW_SEC - 1,
      batch_id: "batch-attn",
    });
    state = buildCockpitState(fixture.manager, fixture.monitor, {
      projectRoot: fixture.project,
      batchId: "batch-attn",
    });
    node = state.topology.nodes.find((item) => item.id === "root-failed");
    assert.equal(node?.attention.active, false);
    assert.equal(node?.attention.resolved_by, "retry");
    assert.equal(state.attention_open_count, 0);
    assert.equal(state.lifecycle, "done");
    assert.equal(state.priority_state, "done");
    assert.equal(lifecycleFor(state), "done");

    // Downstream fix job: a clean completed job depends on the failed attempt.
    const fixture2 = setup();
    try {
      seedJob(fixture2, {
        job_id: "failed-task",
        status: "failed",
        created_at: NOW_SEC - 30,
        finished_at: NOW_SEC - 20,
        batch_id: "batch-fix",
      });
      seedJob(fixture2, {
        job_id: "fix-task",
        status: "completed",
        created_at: NOW_SEC - 10,
        finished_at: NOW_SEC - 1,
        batch_id: "batch-fix",
        depends_on: ["failed-task"],
      });
      const state2 = buildCockpitState(fixture2.manager, fixture2.monitor, {
        projectRoot: fixture2.project,
        batchId: "batch-fix",
      });
      const failedNode = state2.topology.nodes.find((item) => item.id === "failed-task");
      assert.equal(failedNode?.attention.resolved_by, "downstream");
      assert.equal(failedNode?.attention.resolved_by_job_id, "fix-task");
      assert.equal(state2.attention_open_count, 0);
      assert.notEqual(state2.lifecycle, "warn");
    } finally {
      cleanup(fixture2.base);
    }

    // Dismissal flips an otherwise active failure to resolved.
    const fixture3 = setup();
    try {
      seedJob(fixture3, {
        job_id: "dismiss-me",
        status: "failed",
        batch_id: "batch-dismiss",
      });
      dismissAttention(fixture3.state, {
        jobId: "dismiss-me",
        nodeId: "dismiss-me",
        dismissedAt: NOW_SEC,
      });
      const state3 = buildCockpitState(fixture3.manager, fixture3.monitor, {
        projectRoot: fixture3.project,
        batchId: "batch-dismiss",
      });
      const dismissedNode = state3.topology.nodes.find((item) => item.id === "dismiss-me");
      assert.equal(dismissedNode?.attention.active, false);
      assert.equal(dismissedNode?.attention.resolved_by, "dismissed");
      assert.equal(state3.attention_open_count, 0);
    } finally {
      cleanup(fixture3.base);
    }

    // Pure lifecycle helper also ignores resolved failures.
    assert.equal(
      lifecycleFor(
        [
          { job_id: "bad", status: "failed" },
          {
            job_id: "retry",
            parent_job_id: "bad",
            root_job_id: "bad",
            status: "completed",
          },
        ],
        attentionForJobs([
          { job_id: "bad", status: "failed", created_at: 1 },
          {
            job_id: "retry",
            parent_job_id: "bad",
            root_job_id: "bad",
            status: "completed",
            created_at: 2,
          },
        ]),
      ),
      "done",
    );
  } finally {
    cleanup(fixture.base);
  }
});

test("cockpit nodes expose effective_cwd and context exposes project/settings fields", () => {
  const fixture = setup();
  try {
    seedJob(fixture, {
      job_id: "cwd-node",
      status: "completed",
      batch_id: "batch-cwd",
    });
    const state = buildCockpitState(fixture.manager, fixture.monitor, {
      projectRoot: fixture.project,
      batchId: "batch-cwd",
    });
    const realProject = fs.realpathSync(fixture.project);
    const node = state.topology.nodes.find((item) => item.id === "cwd-node");
    assert.equal(node?.effective_cwd, fixture.project);
    assert.equal(node?.project_root, fixture.project);
    assert.equal(state.context.active_project_root, realProject);
    for (const key of [
      "ttl_warning_enabled",
      "ttl_window_sec",
      "ttl_remaining_sec",
      "ttl_risk",
      "warn_pct",
      "critical_pct",
    ]) {
      assert.ok(key in state.context, `missing context.${key}`);
    }
    assert.deepEqual(Object.keys(state.settings).sort(), [
      "context_critical_pct",
      "context_warn_pct",
      "default_executor",
      "delegation_granularity",
      "developer_tools_enabled",
      "env_overrides",
      "language",
      "poll_guard_enabled",
      "sidebar_title_status",
      "strict_delegate",
      "ttl_warning_enabled",
      "ttl_warning_minutes",
    ]);
    assert.equal(state.settings.default_executor, "dsh");
    assert.equal(state.executors.length, 3);
    assert.ok(state.executors.some((item) => item.is_default));
  } finally {
    cleanup(fixture.base);
  }
});

test("app_job_action update_settings, probe_executors and dismiss_attention are wired", async () => {
  const fixture = setup();
  try {
    seedJob(fixture, {
      job_id: "action-failed",
      status: "failed",
      batch_id: "batch-actions",
    });
    const server = new MCPServer(fixture.manager, fixture.monitor);

    const updated = await server.callTool("app_job_action", {
      action: "update_settings",
      settings: { language: "en", ttl_warning_minutes: 7, context_warn_pct: 55 },
    });
    assert.equal(updated._content.ok, true);
    assert.equal(updated._content.settings.language, "en");
    assert.equal(updated._content.settings.ttl_warning_minutes, 7);
    assert.equal(readConfig(fixture.state).language, "en");

    const invalid = await server.callTool("app_job_action", {
      action: "update_settings",
      settings: { language: "klingon" },
    });
    assert.equal(invalid._isError, true);
    assert.equal(invalid.ok, false);
    assert.match(invalid.error, /Invalid language/);

    const missingSettings = await server.callTool("app_job_action", {
      action: "update_settings",
    });
    assert.equal(missingSettings._isError, true);
    assert.match(missingSettings.error, /settings must be an object/);

    const probed = await server.callTool("app_job_action", { action: "probe_executors" });
    assert.equal(probed._content.ok, true);
    assert.equal(probed._content.executors.length, 3);

    const missing = await server.callTool("app_job_action", {
      action: "dismiss_attention",
    });
    assert.equal(missing._isError, true);
    assert.match(missing.error, /job_id is required/);

    const dismissed = await server.callTool("app_job_action", {
      action: "dismiss_attention",
      job_id: "action-failed",
    });
    assert.equal(dismissed._content.ok, true);
    assert.equal(dismissed._structured.attention_open_count, 0);
    const node = dismissed._structured.topology.nodes.find(
      (item: Dict) => item.id === "action-failed",
    );
    assert.equal(node.attention.resolved_by, "dismissed");
  } finally {
    cleanup(fixture.base);
  }
});

test("M5 atomic writes create missing dirs and locks recover stale writers", () => {
  const base = tmp();
  try {
    const nested = path.join(base, "missing", "nested", "config.json");
    atomicWriteJson(nested, { ok: true });
    assert.deepEqual(JSON.parse(fs.readFileSync(nested, "utf8")), { ok: true });
    assert.equal(
      fs.readdirSync(path.dirname(nested)).some((name) => name.endsWith(".tmp")),
      false,
    );

    // A crashed writer must not deadlock later updates forever.
    const lock = `${nested}.lock`;
    fs.writeFileSync(lock, "stale\n", "utf8");
    const old = new Date(Date.now() - 60_000);
    fs.utimesSync(lock, old, old);
    const value = withFileLock(nested, () => {
      const current = JSON.parse(fs.readFileSync(nested, "utf8"));
      current.locked = true;
      atomicWriteJson(nested, current);
      return current.locked;
    });
    assert.equal(value, true);
    assert.equal(fs.existsSync(lock), false);
    assert.deepEqual(JSON.parse(fs.readFileSync(nested, "utf8")), {
      ok: true,
      locked: true,
    });
  } finally {
    cleanup(base);
  }
});

test("M1 dismiss_attention accepts an explicit polled conversation that differs from the hook binding", async () => {
  const fixture = setup();
  try {
    seedJob(fixture, {
      job_id: "polled-dismiss",
      batch_id: "batch-polled",
      status: "failed",
      loop_health: "tripped",
      timeout_reason: "loop_guard",
      created_at: NOW_SEC - 20,
      finished_at: NOW_SEC - 10,
    });
    fs.writeFileSync(
      fixture.manager.conversationBindingPath,
      JSON.stringify({ conversation_id: "hook-binding-conv", at: NOW_SEC }),
      "utf8",
    );
    const server = new MCPServer(fixture.manager, fixture.monitor);
    const result = await server.callTool("app_job_action", {
      action: "dismiss_attention",
      job_id: "polled-dismiss",
      node_id: "polled-dismiss",
      conversation_id: "polled-conv",
      scope: "project",
      project_root: fixture.project,
      batch_id: "batch-polled",
    });
    assert.equal(result._content.ok, true);
    assert.equal(result._structured.attention_open_count, 0);
    assert.equal(result._structured.lifecycle, "idle");
    const stored = JSON.parse(
      fs.readFileSync(path.join(fixture.state, "attention_dismissed.json"), "utf8"),
    );
    const records = Object.values(stored.items) as Dict[];
    assert.equal(records[0]?.conversation_id, "polled-conv");
    assert.equal(records[0]?.node_id, "polled-dismiss");
  } finally {
    cleanup(fixture.base);
  }
});
