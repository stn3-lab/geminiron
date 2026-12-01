// Wave 1A: unified Native Cockpit payloads and opt-in loopback HTTP bridge.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as http from "node:http";
import * as os from "node:os";
import * as path from "node:path";

import {
  buildCockpitState,
  CockpitHttpBridge,
  resolveCockpitApiConfig,
} from "../src/cockpit_bridge";
import { ContextMonitor } from "../src/context_monitor";
import * as jobs from "../src/jobs";
import { safeRealpath } from "../src/utils";

type Dict = Record<string, any>;

const NOW_MS = new Date(2026, 10, 29, 12, 0, 0).getTime();
const NOW_SEC = NOW_MS / 1000;

function tmp(prefix = "geminiron-cockpit-"): string {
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
    path.join(antigravity, "builtin", "skills"),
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

function writeTranscript(
  antigravity: string,
  conversationId: string,
  steps: Dict[],
): void {
  const target = path.join(
    antigravity,
    "brain",
    conversationId,
    ".system_generated",
    "logs",
    "transcript.jsonl",
  );
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(
    target,
    `${steps.map((step) => JSON.stringify(step)).join("\n")}\n`,
    "utf8",
  );
}

function modelStep(index: number, createdMs: number, input: number, cached: number): Dict {
  return {
    step_index: index,
    source: "MODEL",
    type: "PLANNER_RESPONSE",
    status: "DONE",
    created_at: new Date(createdMs).toISOString(),
    model: "gemini-4-hydrogen-tiered-high",
    input_tokens: input,
    cache_read_tokens: cached,
    output_tokens: 100,
    content: "Worked on the task.",
  };
}

function seedJob(
  fixture: Fixture,
  meta: Dict,
  options: {
    stdout?: string;
    summary?: string;
    telemetry?: Dict;
  } = {},
): Dict {
  const jobId = String(meta.job_id);
  const jobDir = path.join(fixture.manager.jobsDir, jobId);
  fs.mkdirSync(jobDir, { recursive: true });
  const stdoutPath = path.join(jobDir, "stdout.log");
  const stderrPath = path.join(jobDir, "stderr.log");
  const lastMsgPath = path.join(jobDir, "last_message.md");
  fs.writeFileSync(stdoutPath, options.stdout ?? "", "utf8");
  fs.writeFileSync(stderrPath, "", "utf8");
  fs.writeFileSync(lastMsgPath, options.summary ?? "", "utf8");
  const full: Dict = {
    executor: "codex",
    role: "implementer",
    mode: "workspace_write",
    status: "completed",
    created_at: NOW_SEC - 30,
    finished_at: NOW_SEC - 5,
    exit_code: 0,
    session_id: null,
    effective_cwd: fixture.project,
    project_root: fixture.project,
    project_name: path.basename(fixture.project),
    stdout_path: stdoutPath,
    stderr_path: stderrPath,
    last_msg_path: lastMsgPath,
    ...meta,
  };
  if (options.telemetry) {
    full.telemetry = options.telemetry;
  }
  const mtimeSec = typeof full.created_at === "number" ? full.created_at : NOW_SEC - 30;
  fs.utimesSync(stdoutPath, mtimeSec, mtimeSec);
  fs.utimesSync(stderrPath, mtimeSec, mtimeSec);
  fs.utimesSync(lastMsgPath, mtimeSec, mtimeSec);
  fixture.manager._save_meta(full);
  return full;
}

function request(
  urlText: string,
  options: {
    method?: string;
    token?: string | null;
    origin?: string;
    body?: string | Buffer;
    headers?: Record<string, string>;
  } = {},
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const target = new URL(urlText);
    const headers: Record<string, string> = { ...(options.headers ?? {}) };
    if (options.token !== undefined && options.token !== null) {
      headers.Authorization = `Bearer ${options.token}`;
    }
    if (options.origin) {
      headers.Origin = options.origin;
    }
    const req = http.request(
      {
        hostname: target.hostname,
        port: target.port,
        path: `${target.pathname}${target.search}`,
        method: options.method ?? "GET",
        headers,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
        res.on("end", () => {
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString("utf8"),
          });
        });
      },
    );
    req.on("error", reject);
    if (options.body !== undefined) {
      req.write(options.body);
    }
    req.end();
  });
}

function jsonBody(text: string): Dict {
  return JSON.parse(text);
}

async function startBridge(fixture: Fixture, env: Record<string, string> = {}): Promise<{
  bridge: CockpitHttpBridge;
  info: { url: string; token: string; port: number };
}> {
  const bridge = new CockpitHttpBridge({
    jobManager: fixture.manager,
    contextMonitor: fixture.monitor,
    pluginRoot: fixture.plugins,
    env: { ...env },
  });
  const info = await bridge.start();
  assert.ok(info, "expected the bridge to start");
  return { bridge, info };
}

// ---------------------------------------------------------------------------
// Granularity persistence
// ---------------------------------------------------------------------------

test("setDelegationGranularity preserves unrelated config keys", () => {
  const fixture = setup();
  try {
    const configPath = path.join(fixture.state, "config.json");
    fs.writeFileSync(
      configPath,
      JSON.stringify({ cockpit_api: { enabled: true, port: 45678 }, other: "keep" }),
      "utf8",
    );
    assert.equal(fixture.manager.setDelegationGranularity("fine"), "fine");
    const saved = JSON.parse(fs.readFileSync(configPath, "utf8"));
    assert.equal(saved.delegation_granularity, "fine");
    assert.deepEqual(saved.cockpit_api, { enabled: true, port: 45678 });
    assert.equal(saved.other, "keep");
    assert.equal(fixture.manager.getDashboardState().delegation_granularity, "fine");
  } finally {
    cleanup(fixture.base);
  }
});

test("setDelegationGranularity validates values and leaves config unchanged", () => {
  const fixture = setup();
  try {
    const configPath = path.join(fixture.state, "config.json");
    const original = { delegation_granularity: "coarse", cockpit_api: { enabled: false } };
    fs.writeFileSync(configPath, JSON.stringify(original), "utf8");
    for (const value of ["", "unbounded", "BALANCED-ish", "  "]) {
      assert.throws(() => fixture.manager.setDelegationGranularity(value), /Invalid granularity/);
    }
    assert.deepEqual(JSON.parse(fs.readFileSync(configPath, "utf8")), original);
  } finally {
    cleanup(fixture.base);
  }
});

test("setDelegationGranularity creates config and normalizes case", () => {
  const fixture = setup();
  try {
    assert.equal(fixture.manager.setDelegationGranularity("  FINE "), "fine");
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(fixture.state, "config.json"), "utf8")), {
      delegation_granularity: "fine",
    });
  } finally {
    cleanup(fixture.base);
  }
});

// ---------------------------------------------------------------------------
// Unified payload builder
// ---------------------------------------------------------------------------

test("buildCockpitState exposes the unified snake_case schema", () => {
  const fixture = setup();
  try {
    seedJob(fixture, {
      job_id: "worker-a",
      task_title: "Implement parser",
      batch_id: "batch-a",
      status: "completed",
      depends_on: [],
      summary_preview: "Parser complete.",
    });
    const state = buildCockpitState(fixture.manager, fixture.monitor, {
      projectRoot: fixture.project,
      batchId: "batch-a",
    });
    assert.deepEqual(Object.keys(state), [
      "generated_at",
      "project_root",
      "project_name",
      "capabilities",
      "delegation_granularity",
      "priority_state",
      "pulse",
      "topology",
      "context",
      "dashboard",
    ]);
    for (const key of [
      "conversation_id",
      "total_tokens",
      "window_limit",
      "used_pct",
      "warn_tokens",
      "cache_hit_rate",
      "is_latest_cold_start",
      "idle_sec",
      "ttl_risk",
      "ttl_remaining_sec",
      "buckets",
      "recent_turns",
      "turns",
      "turn_summary",
      "deferred",
      "details",
      "conversations",
      "alerts",
      "usage_5h",
      "usage_since_reset",
      "usage_windows",
      "usage_window",
      "usage_window_label",
      "usage_window_start_iso",
      "brain_tokens",
      "brain_turns",
      "local_tokens",
      "local_turns",
      "local_cost_usd",
      "offload_pct",
      "saved_tokens_estimate",
      "settings",
    ]) {
      assert.ok(key in state.context, `missing context.${key}`);
    }
    assert.deepEqual(Object.keys(state.context.usage_windows).sort(), [
      "5h",
      "7d",
      "all",
      "since_reset",
      "today",
    ]);
    assert.equal(state.context.usage_window, "since_reset");
    assert.equal(state.delegation_granularity, "balanced");
    assert.equal(state.capabilities.claude, false);
    assert.equal(state.capabilities.codex, false);
    assert.equal(state.priority_state, "done");
    assert.deepEqual(Object.keys(state.pulse), [
      "tone",
      "label",
      "active_count",
      "completed_count",
      "total_count",
      "hotspot",
    ]);
    assert.ok(state.dashboard.jobs.length >= 1);
    assert.equal(state.project_root, safeRealpath(fixture.project));
    assert.ok(!JSON.stringify(state).includes("待合并"));
    assert.ok(!JSON.stringify(state).includes("ready_to_merge"));
  } finally {
    cleanup(fixture.base);
  }
});

test("cockpit capabilities reflect the selected host environment", () => {
  const fixture = setup();
  try {
    const manager = new jobs.JobManager(fixture.state, {
      pluginRoot: fixture.plugins,
      now: () => NOW_SEC,
      env: {},
      probeCapabilities: () => ({ claude: true, codex: false, agentapi: true }),
    });
    const state = buildCockpitState(manager, fixture.monitor);
    assert.deepEqual(state.capabilities, { claude: true, codex: false, agentapi: true });
    assert.deepEqual(manager.getDashboardState().capabilities, {
      claude: true,
      codex: false,
      agentapi: true,
    });
  } finally {
    cleanup(fixture.base);
  }
});

test("priority precedence is tripped > warn > running > done > idle", () => {
  const fixture = setup();
  try {
    const cases: Array<[string, Dict[], string]> = [
      [
        "tripped",
        [
          { job_id: "j-tripped", status: "failed", loop_health: "tripped", timeout_reason: "loop_guard" },
          { job_id: "j-warn", status: "running", idle_state: "stalled" },
          { job_id: "j-running", status: "running" },
        ],
        "tripped",
      ],
      [
        "warn",
        [
          {
            job_id: "j-warn",
            status: "running",
            created_at: NOW_SEC - 1000,
            finished_at: null,
          },
          { job_id: "j-running", status: "running" },
          { job_id: "j-done", status: "completed" },
        ],
        "warn",
      ],
      [
        "running",
        [
          { job_id: "j-running", status: "running" },
          { job_id: "j-done", status: "completed" },
        ],
        "running",
      ],
      [
        "done",
        [
          { job_id: "j-done", status: "completed" },
          { job_id: "j-done-2", status: "completed" },
        ],
        "done",
      ],
      ["idle", [], "idle"],
    ];
    for (const [name, jobsInput, expected] of cases) {
      for (const dir of fs.readdirSync(fixture.manager.jobsDir)) {
        fs.rmSync(path.join(fixture.manager.jobsDir, dir), { recursive: true, force: true });
      }
      if (name === "idle") {
        // no jobs
      } else {
        for (const job of jobsInput) {
          seedJob(fixture, { ...job, batch_id: `batch-${name}` });
        }
      }
      const state = buildCockpitState(fixture.manager, fixture.monitor, {
        projectRoot: fixture.project,
        batchId: name === "idle" ? "__all__" : `batch-${name}`,
      });
      assert.equal(state.priority_state, expected, name);
      assert.equal(state.pulse.tone, expected, name);
    }
  } finally {
    cleanup(fixture.base);
  }
});

test("hotspot includes a compact job reference and severity", () => {
  const fixture = setup();
  try {
    seedJob(fixture, {
      job_id: "j-bad",
      task_title: "Bad worker",
      batch_id: "batch-h",
      status: "failed",
      loop_health: "tripped",
      timeout_reason: "loop_guard",
      loop_warning_reason: "循环熔断：达到硬性循环上限",
    });
    const state = buildCockpitState(fixture.manager, fixture.monitor, {
      projectRoot: fixture.project,
      batchId: "batch-h",
    });
    assert.equal(state.priority_state, "tripped");
    assert.deepEqual(Object.keys(state.pulse.hotspot ?? {}), [
      "job_id",
      "title",
      "severity",
      "message",
    ]);
    assert.equal(state.pulse.hotspot?.job_id, "j-bad");
    assert.equal(state.pulse.hotspot?.title, "Bad worker");
    assert.equal(state.pulse.hotspot?.severity, "critical");
  } finally {
    cleanup(fixture.base);
  }
});

test("topology derives brain -> workers -> reviewer edges from depends_on", () => {
  const fixture = setup();
  try {
    seedJob(fixture, {
      job_id: "worker-a",
      task_title: "Worker A",
      role: "implementer",
      executor: "codex",
      batch_id: "batch-t",
      status: "completed",
      depends_on: [],
    });
    seedJob(fixture, {
      job_id: "worker-b",
      task_title: "Worker B",
      role: "implementer",
      executor: "claude",
      batch_id: "batch-t",
      status: "running",
      depends_on: ["worker-a"],
    });
    seedJob(fixture, {
      job_id: "reviewer-a",
      task_title: "Review",
      role: "reviewer",
      executor: "codex",
      batch_id: "batch-t",
      status: "completed",
      depends_on: ["worker-a", "worker-b"],
    });
    const state = buildCockpitState(fixture.manager, fixture.monitor, {
      projectRoot: fixture.project,
      batchId: "batch-t",
    });
    assert.equal(state.topology.batch_id, "batch-t");
    const kinds = Object.fromEntries(state.topology.nodes.map((node) => [node.id, node.kind]));
    assert.equal(kinds.brain, "brain");
    assert.equal(kinds["worker-a"], "worker");
    assert.equal(kinds["worker-b"], "worker");
    assert.equal(kinds["reviewer-a"], "reviewer");
    const edges = new Set(state.topology.edges.map((edge) => `${edge.from}->${edge.to}`));
    assert.ok(edges.has("brain->worker-a"));
    assert.ok(edges.has("worker-a->worker-b"));
    assert.ok(edges.has("worker-a->reviewer-a"));
    assert.ok(edges.has("worker-b->reviewer-a"));
    for (const node of state.topology.nodes) {
      for (const key of [
        "id",
        "kind",
        "title",
        "executor",
        "status",
        "orb_state",
        "activity",
        "gate_status",
        "checks",
        "review",
        "changed_files",
        "diff_stat",
        "summary_excerpt",
        "elapsed_sec",
      ]) {
        assert.ok(key in node, `missing node.${key}`);
      }
    }
    assert.ok(state.topology.nodes.every((node) => node.kind !== "reviewer" || node.id === "reviewer-a"));
  } finally {
    cleanup(fixture.base);
  }
});

test("TTL countdown and risk derive from idle time and heavy context", () => {
  const fixture = setup();
  try {
    writeTranscript(fixture.antigravity, "conv-ttl", [
      modelStep(0, NOW_MS - 120_000, 120_000, 20_000),
    ]);
    seedJob(fixture, {
      job_id: "j-ttl",
      task_title: "TTL",
      batch_id: "batch-ttl",
      status: "running",
    });
    const state = buildCockpitState(fixture.manager, fixture.monitor, {
      projectRoot: fixture.project,
      batchId: "batch-ttl",
      conversationId: "conv-ttl",
    });
    assert.ok(state.context.idle_sec >= 119);
    assert.ok(state.context.ttl_remaining_sec <= 181);
    assert.ok(state.context.ttl_remaining_sec > 0);
    assert.equal(state.context.ttl_risk, false);

    const idle = buildCockpitState(fixture.manager, fixture.monitor, {
      projectRoot: fixture.project,
      batchId: "batch-ttl",
      conversationId: "conv-ttl",
      window: null,
    });
    assert.equal(typeof idle.context.ttl_remaining_sec, "number");
  } finally {
    cleanup(fixture.base);
  }
});

test("TTL risk turns on near expiry for heavy context", () => {
  const fixture = setup();
  try {
    writeTranscript(fixture.antigravity, "conv-expiring", [
      modelStep(0, NOW_MS - 260_000, 150_000, 10_000),
    ]);
    seedJob(fixture, {
      job_id: "j-expiring",
      task_title: "Expiring",
      batch_id: "batch-exp",
      status: "completed",
    });
    const state = buildCockpitState(fixture.manager, fixture.monitor, {
      projectRoot: fixture.project,
      batchId: "batch-exp",
      conversationId: "conv-expiring",
    });
    assert.equal(state.context.ttl_risk, true);
    assert.ok(state.context.ttl_remaining_sec <= 40);
  } finally {
    cleanup(fixture.base);
  }
});

test("brain vs local offload savings and usage windows are calculated", () => {
  const fixture = setup();
  try {
    writeTranscript(fixture.antigravity, "conv-usage", [
      modelStep(0, NOW_MS - 3_600_000, 8_000, 2_000),
    ]);
    seedJob(
      fixture,
      {
        job_id: "j-local",
        task_title: "Local",
        batch_id: "batch-usage",
        status: "completed",
        created_at: NOW_SEC - 600,
        finished_at: NOW_SEC - 300,
      },
      {
        stdout: Array.from({ length: 7 }, () =>
          JSON.stringify({ type: "turn.completed", usage: { input_tokens: 0, output_tokens: 0 } }),
        ).join("\n"),
        telemetry: {
          turns: 7,
          input_tokens: 20_000,
          cached_input_tokens: 5_000,
          output_tokens: 5_000,
          total_tokens: 30_000,
          cost_usd: 0.25,
        },
      },
    );
    const state = buildCockpitState(fixture.manager, fixture.monitor, {
      projectRoot: fixture.project,
      batchId: "batch-usage",
      conversationId: "conv-usage",
    });
    assert.equal(state.context.local_tokens, 30_000);
    assert.equal(state.context.local_turns, 7);
    assert.equal(state.context.local_cost_usd, 0.25);
    assert.equal(state.context.brain_tokens, 10_100);
    assert.equal(state.context.saved_tokens_estimate, 19_900);
    assert.equal(state.context.offload_pct, 74.8);
    assert.equal(state.context.usage_5h.local_tokens, 30_000);
    assert.equal(state.context.usage_since_reset.local_tokens, 30_000);
    assert.ok(state.context.recent_turns.length <= 12);
    assert.ok(Array.isArray(state.context.buckets));
  } finally {
    cleanup(fixture.base);
  }
});

test("project_root scoping selects the new project conversation after clearing conversationId", () => {
  const fixture = setup();
  const projectA = fixture.project;
  const projectB = path.join(fixture.base, "project-b");
  try {
    fs.mkdirSync(projectB, { recursive: true });
    writeTranscript(fixture.antigravity, "conv-a", [
      {
        step_index: 0,
        source: "SYSTEM",
        type: "SYSTEM_MESSAGE",
        status: "DONE",
        created_at: new Date(NOW_MS - 20_000).toISOString(),
        content: `Editing file://${projectA}/src/app.ts`,
      },
      modelStep(1, NOW_MS - 20_000, 120_000, 20_000),
    ]);
    writeTranscript(fixture.antigravity, "conv-b", [
      {
        step_index: 0,
        source: "SYSTEM",
        type: "SYSTEM_MESSAGE",
        status: "DONE",
        created_at: new Date(NOW_MS - 60_000).toISOString(),
        content: `Editing file://${projectB}/src/app.ts`,
      },
      modelStep(1, NOW_MS - 60_000, 80_000, 16_000),
    ]);

    const before = buildCockpitState(fixture.manager, fixture.monitor, {
      projectRoot: projectA,
      conversationId: "conv-a",
      window: "5h",
    });
    assert.equal(before.project_root, safeRealpath(projectA));
    assert.equal(before.context.conversation_id, "conv-a");

    // The UI clears conversationId when switching projects, so scoping must fall
    // back to the project's own conversation instead of the previous one.
    const after = buildCockpitState(fixture.manager, fixture.monitor, {
      projectRoot: projectB,
      conversationId: "",
      window: "5h",
    });
    assert.equal(after.project_root, safeRealpath(projectB));
    assert.equal(after.context.conversation_id, "conv-b");
  } finally {
    cleanup(fixture.base);
  }
});

// ---------------------------------------------------------------------------
// Opt-in bridge configuration and security
// ---------------------------------------------------------------------------

test("bridge is OFF by default and opens no socket or discovery file", async () => {
  const fixture = setup();
  try {
    const bridge = new CockpitHttpBridge({
      jobManager: fixture.manager,
      contextMonitor: fixture.monitor,
      pluginRoot: fixture.plugins,
      env: {},
    });
    assert.equal(bridge.enabled, false);
    assert.equal(await bridge.start(), null);
    assert.equal(fs.existsSync(path.join(fixture.state, "cockpit-api.json")), false);
    await bridge.stop();
  } finally {
    cleanup(fixture.base);
  }
});

test("bridge config resolves env/config and validates the port", () => {
  const fixture = setup();
  try {
    assert.deepEqual(resolveCockpitApiConfig(fixture.state, {}), {
      enabled: false,
      port: 0,
      allow_null_origin: false,
    });
    fs.writeFileSync(
      path.join(fixture.state, "config.json"),
      JSON.stringify({ cockpit_api: { enabled: true, port: 43210 } }),
      "utf8",
    );
    assert.deepEqual(resolveCockpitApiConfig(fixture.state, {}), {
      enabled: true,
      port: 43210,
      allow_null_origin: false,
    });
    assert.deepEqual(
      resolveCockpitApiConfig(fixture.state, {
        GEMINIRON_COCKPIT_API: "1",
        GEMINIRON_COCKPIT_PORT: "45000",
      }),
      { enabled: true, port: 45000, allow_null_origin: false },
    );
    assert.equal(
      resolveCockpitApiConfig(fixture.state, { GEMINIRON_COCKPIT_PORT: "1023" }).port,
      43210,
    );
  } finally {
    cleanup(fixture.base);
  }
});

test("bridge starts on loopback, writes 0600 discovery, and stops cleanly", async () => {
  const fixture = setup();
  try {
    const { bridge, info } = await startBridge(fixture, { GEMINIRON_COCKPIT_API: "1" });
    assert.ok(info.url.startsWith("http://127.0.0.1:"));
    assert.ok(info.port >= 1024 && info.port <= 65_535);
    const target = path.join(fixture.state, "cockpit-api.json");
    const stat = fs.statSync(target);
    assert.equal(stat.mode & 0o777, 0o600);
    const record = JSON.parse(fs.readFileSync(target, "utf8"));
    assert.deepEqual(Object.keys(record), ["url", "port", "token", "pid", "started_at"]);
    assert.equal(record.token, info.token);
    assert.equal(record.port, info.port);
    const health = await request(`${info.url}/api/health`, { token: info.token });
    assert.equal(health.status, 200);
    assert.deepEqual(jsonBody(health.body), {
      ok: true,
      version: "0.2.0",
      package_id: "com.stn3.geminiron",
    });
    await bridge.stop();
    assert.equal(fs.existsSync(target), false);
    await assert.rejects(request(`${info.url}/api/health`, { token: info.token }));
  } finally {
    cleanup(fixture.base);
  }
});

test("bridge rejects missing and wrong bearer tokens", async () => {
  const fixture = setup();
  try {
    const { bridge, info } = await startBridge(fixture, { GEMINIRON_COCKPIT_API: "1" });
    for (const token of [null, "wrong", info.token.slice(0, -1)]) {
      const response = await request(`${info.url}/api/state`, { token });
      assert.equal(response.status, 401);
      assert.equal(jsonBody(response.body).ok, false);
    }
    assert.equal((await request(`${info.url}/widget.js`, { token: null })).status, 401);
    await bridge.stop();
  } finally {
    cleanup(fixture.base);
  }
});

test("bridge state and action endpoints work with a valid token", async () => {
  const fixture = setup();
  try {
    seedJob(fixture, {
      job_id: "j-action",
      task_title: "Action",
      batch_id: "batch-api",
      status: "completed",
      role: "implementer",
    });
    const { bridge, info } = await startBridge(fixture, { GEMINIRON_COCKPIT_API: "1" });
    const stateResp = await request(
      `${info.url}/api/state?project_root=${encodeURIComponent(fixture.project)}&batch_id=batch-api`,
      { token: info.token },
    );
    assert.equal(stateResp.status, 200);
    const state = jsonBody(stateResp.body);
    assert.equal(state.dashboard.focus_batch_id, "batch-api");
    assert.equal(state.priority_state, "done");

    const granResp = await request(`${info.url}/api/action`, {
      method: "POST",
      token: info.token,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "set_granularity", granularity: "coarse" }),
    });
    assert.equal(granResp.status, 200);
    const gran = jsonBody(granResp.body);
    assert.equal(gran.ok, true);
    assert.equal(gran.action, "set_granularity");
    assert.equal(gran.result, "coarse");
    assert.equal(gran.state.delegation_granularity, "coarse");

    const detailsResp = await request(`${info.url}/api/action`, {
      method: "POST",
      token: info.token,
      body: JSON.stringify({ action: "get_details", job_id: "j-action", log_tail_lines: 2 }),
    });
    assert.equal(detailsResp.status, 200);
    assert.equal(jsonBody(detailsResp.body).result.job_id, "j-action");

    const settingsResp = await request(`${info.url}/api/action`, {
      method: "POST",
      token: info.token,
      body: JSON.stringify({
        action: "update_monitor_settings",
        settings: { compact_warn_tokens: 200_000 },
      }),
    });
    assert.equal(settingsResp.status, 200);
    assert.equal(jsonBody(settingsResp.body).result.compact_warn_tokens, 200_000);
    assert.equal(
      JSON.parse(fs.readFileSync(path.join(fixture.state, "monitor_settings.json"), "utf8"))
        .compact_warn_tokens,
      200_000,
    );

    const cancelResp = await request(`${info.url}/api/action`, {
      method: "POST",
      token: info.token,
      body: JSON.stringify({ action: "cancel", job_id: "j-action" }),
    });
    assert.equal(cancelResp.status, 200);
    assert.equal(jsonBody(cancelResp.body).result.status, "completed");

    const refreshResp = await request(`${info.url}/api/action`, {
      method: "POST",
      token: info.token,
      body: JSON.stringify({ action: "refresh", batch_id: "batch-api" }),
    });
    assert.equal(refreshResp.status, 200);
    assert.equal(jsonBody(refreshResp.body).state.priority_state, "done");
    await bridge.stop();
  } finally {
    cleanup(fixture.base);
  }
});

test("bridge returns 400/413/404 for malformed bodies and unknown routes", async () => {
  const fixture = setup();
  try {
    const { bridge, info } = await startBridge(fixture, { GEMINIRON_COCKPIT_API: "1" });
    const invalid = await request(`${info.url}/api/action`, {
      method: "POST",
      token: info.token,
      body: "{not-json",
    });
    assert.equal(invalid.status, 400);

    const tooBig = await request(`${info.url}/api/action`, {
      method: "POST",
      token: info.token,
      body: Buffer.alloc(65 * 1024, 97),
    });
    assert.equal(tooBig.status, 413);

    const unknown = await request(`${info.url}/api/nope`, { token: info.token });
    assert.equal(unknown.status, 404);

    const badAction = await request(`${info.url}/api/action`, {
      method: "POST",
      token: info.token,
      body: JSON.stringify({ action: "nope" }),
    });
    assert.equal(badAction.status, 400);
    assert.equal((await request(`${info.url}/api/health`, { token: info.token })).status, 200);
    await bridge.stop();
  } finally {
    cleanup(fixture.base);
  }
});

test("CORS preflight succeeds without credentials (OPTIONS is not bearer-gated)", async () => {
  const fixture = setup();
  try {
    const { bridge, info } = await startBridge(fixture, { GEMINIRON_COCKPIT_API: "1" });
    const preflight = await request(`${info.url}/api/action`, {
      method: "OPTIONS",
      origin: "http://127.0.0.1:5173",
      headers: { "Access-Control-Request-Method": "POST" },
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers["access-control-allow-origin"], "http://127.0.0.1:5173");
    assert.match(String(preflight.headers["access-control-allow-headers"]), /Authorization/i);

    const evil = await request(`${info.url}/api/action`, {
      method: "OPTIONS",
      origin: "https://evil.example",
      headers: { "Access-Control-Request-Method": "POST" },
    });
    assert.equal(evil.status, 204);
    assert.equal(evil.headers["access-control-allow-origin"], undefined);

    // Preflight grants no data access: the real POST still needs the token.
    const unauthenticated = await request(`${info.url}/api/action`, {
      method: "POST",
      origin: "http://127.0.0.1:5173",
      body: JSON.stringify({ action: "refresh" }),
    });
    assert.equal(unauthenticated.status, 401);
    await bridge.stop();
  } finally {
    cleanup(fixture.base);
  }
});

test("CORS echoes only loopback origins and never wildcard", async () => {
  const fixture = setup();
  try {
    const { bridge, info } = await startBridge(fixture, { GEMINIRON_COCKPIT_API: "1" });
    const allowed = await request(`${info.url}/api/health`, {
      token: info.token,
      origin: "http://127.0.0.1:9999",
    });
    assert.equal(allowed.headers["access-control-allow-origin"], "http://127.0.0.1:9999");
    const localhost = await request(`${info.url}/api/health`, {
      token: info.token,
      origin: "http://localhost:5173",
    });
    assert.equal(localhost.headers["access-control-allow-origin"], "http://localhost:5173");
    const evil = await request(`${info.url}/api/health`, {
      token: info.token,
      origin: "https://evil.example",
    });
    assert.equal(evil.headers["access-control-allow-origin"], undefined);
    assert.equal(evil.status, 200);
    await bridge.stop();
  } finally {
    cleanup(fixture.base);
  }
});

test("CORS null origin requires explicit opt-in", async () => {
  const fixture = setup();
  try {
    const { bridge, info } = await startBridge(fixture, { GEMINIRON_COCKPIT_API: "1" });
    const blocked = await request(`${info.url}/api/health`, {
      token: info.token,
      origin: "null",
    });
    assert.equal(blocked.headers["access-control-allow-origin"], undefined);
    await bridge.stop();

    fs.writeFileSync(
      path.join(fixture.state, "config.json"),
      JSON.stringify({ cockpit_api: { enabled: true, allow_null_origin: true } }),
      "utf8",
    );
    const second = await startBridge(fixture, {});
    const allowed = await request(`${second.info.url}/api/health`, {
      token: second.info.token,
      origin: "null",
    });
    assert.equal(allowed.headers["access-control-allow-origin"], "null");
    await second.bridge.stop();
  } finally {
    cleanup(fixture.base);
  }
});

test("widget route serves the built widget when present and 404 otherwise", async () => {
  const fixture = setup();
  try {
    const { bridge, info } = await startBridge(fixture, { GEMINIRON_COCKPIT_API: "1" });
    assert.equal((await request(`${info.url}/widget.js`, { token: info.token })).status, 404);
    await bridge.stop();

    const widgetDir = path.join(fixture.plugins, "dist", "ui");
    fs.mkdirSync(widgetDir, { recursive: true });
    fs.writeFileSync(
      path.join(widgetDir, "cockpit-widget.js"),
      "export const ok = true;\n",
      "utf8",
    );
    const second = await startBridge(fixture, { GEMINIRON_COCKPIT_API: "1" });
    const widget = await request(`${second.info.url}/widget.js`, { token: second.info.token });
    assert.equal(widget.status, 200);
    assert.match(String(widget.headers["content-type"]), /application\/javascript; charset=utf-8/);
    assert.equal(widget.body, "export const ok = true;\n");
    await second.bridge.stop();
  } finally {
    cleanup(fixture.base);
  }
});
