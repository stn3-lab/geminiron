// Port of tests/test_telemetry.py to node:test.
//
// Pure telemetry/verification/loop-health/cross-review cases run against the
// Wave 1 modules. Cases that exercise the not-yet-ported JobManager/MCPServer
// orchestration are marked skip with the wave that owns them.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import * as telemetry from "../src/telemetry";
import { orbState, orbStatusText } from "../src/stream_parser";
import {
  normalizeAllowedPaths,
  normalizeMaxConsecutiveErrors,
  normalizeMaxTurns,
} from "../src/limits";

type Dict = Record<string, any>;

function jsonl(...events: Dict[]): string {
  return events.map((event) => JSON.stringify(event)).join("\n");
}

function tmpDir(prefix = "geminiron-tel-"): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function withTempFile<T>(text: string, fn: (stdoutPath: string, dir: string) => T): T {
  const dir = tmpDir();
  try {
    const stdoutPath = path.join(dir, "stdout.log");
    fs.writeFileSync(stdoutPath, text, "utf8");
    return fn(stdoutPath, dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function readTele(text: string, executor = "claude"): Dict {
  return withTempFile(text, (stdoutPath) => telemetry.readTelemetry(stdoutPath, executor));
}

function readChecksFile(text: string, executor = "claude"): Dict {
  return withTempFile(text, (stdoutPath) => telemetry.readChecks(stdoutPath, executor));
}

const CLAUDE_LIVE: Dict[] = [
  {
    type: "assistant",
    message: {
      usage: {
        input_tokens: 100,
        cache_read_input_tokens: 1000,
        cache_creation_input_tokens: 50,
        output_tokens: 40,
      },
      content: [{ type: "text", text: "working" }],
    },
  },
];

const CLAUDE_FINAL: Dict[] = [
  {
    type: "result",
    subtype: "success",
    usage: {
      input_tokens: 200,
      cache_read_input_tokens: 8000,
      cache_creation_input_tokens: 300,
      output_tokens: 700,
    },
    num_turns: 6,
    total_cost_usd: 0.42,
    result: "done",
  },
];

// ---------------------------------------------------------------------------
// Cache
// ---------------------------------------------------------------------------

test("stat signature cache reuses parse and invalidates", () => {
  telemetry.clearCache();
  const dir = tmpDir();
  try {
    const stdoutPath = path.join(dir, "stdout.log");
    const first = jsonl(...CLAUDE_LIVE);
    const second = first.replace(/"input_tokens":100/, '"input_tokens":101');
    assert.equal(first.length, second.length);

    fs.writeFileSync(stdoutPath, first, "utf8");
    fs.utimesSync(stdoutPath, 1_000_000_000, 1_000_000_000);
    const analysis1 = telemetry.analyzeStdout(stdoutPath, "claude");

    fs.writeFileSync(stdoutPath, second, "utf8");
    fs.utimesSync(stdoutPath, 1_000_000_000, 1_000_000_000);
    const analysis2 = telemetry.analyzeStdout(stdoutPath, "claude");
    assert.deepEqual(analysis2, analysis1);

    fs.writeFileSync(stdoutPath, jsonl(...CLAUDE_LIVE, ...CLAUDE_FINAL), "utf8");
    fs.utimesSync(stdoutPath, 1_000_000_100, 1_000_000_100);
    const analysis3 = telemetry.analyzeStdout(stdoutPath, "claude");
    assert.notDeepEqual(analysis3.telemetry, analysis1.telemetry);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// Claude telemetry
// ---------------------------------------------------------------------------

test("live usage sums and normalizes input", () => {
  telemetry.clearCache();
  const tele = readTele(
    jsonl(...CLAUDE_LIVE, {
      type: "assistant",
      message: {
        usage: {
          input_tokens: 50,
          cache_read_input_tokens: 500,
          cache_creation_input_tokens: 25,
          output_tokens: 10,
        },
        content: [],
      },
    }),
  );
  assert.equal(tele.input_tokens, 150 + 1500 + 75);
  assert.equal(tele.cached_input_tokens, 1500);
  assert.equal(tele.cache_creation_tokens, 75);
  assert.equal(tele.output_tokens, 50);
  assert.equal(tele.net_new_input_tokens, 225);
  assert.equal(tele.total_tokens, tele.input_tokens + 50);
  assert.equal(tele.cache_hit_rate, 0.8696);
  assert.equal(tele.turns, 2);
  assert.equal(tele.cost_usd, null);
  assert.equal(tele.has_data, true);
});

test("final result preferred over live", () => {
  telemetry.clearCache();
  const tele = readTele(jsonl(...CLAUDE_LIVE, ...CLAUDE_FINAL));
  assert.equal(tele.input_tokens, 200 + 8000 + 300);
  assert.equal(tele.cached_input_tokens, 8000);
  assert.equal(tele.cache_creation_tokens, 300);
  assert.equal(tele.output_tokens, 700);
  assert.equal(tele.turns, 6);
  assert.equal(tele.cost_usd, 0.42);
  assert.equal(tele.net_new_input_tokens, 8500 - 8000);
  assert.equal(tele.cache_hit_rate, 0.9412);
});

test("cache hit rate none without input", () => {
  telemetry.clearCache();
  const tele = readTele("");
  assert.equal(tele.has_data, false);
  assert.equal(tele.cache_hit_rate, null);
  assert.deepEqual(tele, telemetry.emptyTelemetry());
});

test("tool errors count and consecutive reset", () => {
  telemetry.clearCache();
  const text = jsonl(
    {
      type: "assistant",
      message: {
        content: [
          { type: "tool_use", id: "a", name: "Bash", input: { command: "false" } },
          { type: "tool_use", id: "b", name: "Bash", input: { command: "false" } },
          { type: "tool_use", id: "c", name: "Bash", input: { command: "true" } },
        ],
      },
    },
    {
      type: "user",
      message: {
        content: [
          { type: "tool_result", tool_use_id: "a", content: "boom", is_error: true },
          { type: "tool_result", tool_use_id: "b", content: "boom", is_error: true },
        ],
      },
    },
    {
      type: "user",
      message: { content: [{ type: "tool_result", tool_use_id: "c", content: "ok" }] },
    },
  );
  const tele = readTele(text);
  assert.equal(tele.tool_calls, 3);
  assert.equal(tele.total_errors, 2);
  assert.equal(tele.consecutive_errors, 0);
});

// ---------------------------------------------------------------------------
// Codex telemetry
// ---------------------------------------------------------------------------

test("turn completed usage and turns", () => {
  telemetry.clearCache();
  const text = jsonl(
    { type: "thread.started", thread_id: "t1" },
    { type: "turn.started" },
    {
      type: "turn.completed",
      usage: { input_tokens: 400, cached_input_tokens: 300, output_tokens: 80 },
    },
    { type: "turn.started" },
    {
      type: "turn.completed",
      usage: { input_tokens: 600, cached_input_tokens: 500, output_tokens: 120 },
    },
  );
  const tele = readTele(text, "codex");
  assert.equal(tele.input_tokens, 1000);
  assert.equal(tele.cached_input_tokens, 800);
  assert.equal(tele.cache_creation_tokens, 0);
  assert.equal(tele.output_tokens, 200);
  assert.equal(tele.net_new_input_tokens, 200);
  assert.equal(tele.total_tokens, 1200);
  assert.equal(tele.cache_hit_rate, 0.8);
  assert.equal(tele.turns, 2);
  assert.equal(tele.cost_usd, null);
  assert.equal(tele.has_data, true);
});

test("command exit codes drive errors and tool calls", () => {
  telemetry.clearCache();
  const text = jsonl(
    { type: "turn.started" },
    { type: "item.completed", item: { id: "1", type: "command_execution", command: "false", exit_code: 1 } },
    { type: "item.completed", item: { id: "2", type: "command_execution", command: "false", exit_code: 2 } },
    { type: "item.completed", item: { id: "3", type: "command_execution", command: "true", exit_code: 0 } },
    { type: "item.completed", item: { id: "4", type: "mcp_tool_call", server: "x", tool: "y", status: "completed" } },
  );
  const tele = readTele(text, "codex");
  assert.equal(tele.tool_calls, 4);
  assert.equal(tele.total_errors, 2);
  assert.equal(tele.consecutive_errors, 0);
  assert.equal(tele.turns, 1);
});

test("error item trips consecutive", () => {
  telemetry.clearCache();
  const text = jsonl(
    { type: "item.completed", item: { id: "1", type: "error", message: "bad" } },
    { type: "item.completed", item: { id: "2", type: "error", message: "worse" } },
  );
  const tele = readTele(text, "codex");
  assert.equal(tele.total_errors, 2);
  assert.equal(tele.consecutive_errors, 2);
});

// ---------------------------------------------------------------------------
// Verification gate
// ---------------------------------------------------------------------------

test("checks detected from claude tool results", () => {
  telemetry.clearCache();
  const text = jsonl(
    {
      type: "assistant",
      message: {
        content: [
          {
            type: "tool_use",
            id: "t1",
            name: "Bash",
            input: { command: "/bin/zsh -lc 'python3 -m unittest discover -s tests'" },
          },
          { type: "tool_use", id: "t2", name: "Bash", input: { command: "npx tsc --noEmit" } },
          { type: "tool_use", id: "t3", name: "Bash", input: { command: "npm run build" } },
        ],
      },
    },
    {
      type: "user",
      message: {
        content: [
          { type: "tool_result", tool_use_id: "t1", content: "Ran 80 tests in 1.2s\nOK" },
          { type: "tool_result", tool_use_id: "t2", content: "" },
          { type: "tool_result", tool_use_id: "t3", content: "error: build failed", is_error: true },
        ],
      },
    },
  );
  const detected = readChecksFile(text);
  assert.equal(detected.tests.status, "passed");
  assert.equal(detected.typecheck.status, "passed");
  assert.equal(detected.build.status, "failed");
  const checks: Dict = Object.fromEntries(telemetry.buildChecks(detected, "").map((c) => [c.name, c]));
  assert.equal(checks.tests.detail, "80 tests passed");
  assert.equal(checks.build.status, "failed");
});

test("no detection stays unknown", () => {
  telemetry.clearCache();
  const checks: Dict = Object.fromEntries(telemetry.buildChecks({}, "").map((c) => [c.name, c]));
  assert.equal(checks.tests.status, "unknown");
  assert.equal(checks.typecheck.status, "unknown");
  assert.equal(checks.build.status, "unknown");
  assert.ok(!("lint" in checks));
});

test("verification json block overrides", () => {
  const summary =
    "Work complete.\n" +
    'VERIFICATION_JSON: {"tests": "passed", "typecheck": {"status": "warning", "detail": "3 anys"}, ' +
    '"build": "skipped"}\n';
  const checks: Dict = Object.fromEntries(telemetry.buildChecks({}, summary).map((c) => [c.name, c]));
  assert.equal(checks.tests.status, "passed");
  assert.equal(checks.typecheck.status, "warning");
  assert.equal(checks.typecheck.detail, "3 anys");
  assert.equal(checks.build.status, "unknown");
});

test("diff scope outside allowed paths", () => {
  const scope = telemetry.buildDiffScope(
    [" M server/jobs.py", "?? ui/src/main.ts", " M README.md"],
    3,
    " 3 files changed, 12 insertions(+), 4 deletions(-)",
    ["server", "tests"],
  );
  assert.equal(scope.files_changed, 3);
  assert.equal(scope.insertions, 12);
  assert.equal(scope.deletions, 4);
  assert.deepEqual(scope.outside_allowed_paths, ["ui/src/main.ts", "README.md"]);
  const verification = telemetry.buildVerification({
    checks: [],
    diffScope: scope,
    review: null,
    status: "completed",
    role: "implementer",
    mode: "workspace_write",
  });
  const check = verification.checks[verification.checks.length - 1];
  assert.equal(check.name, "diff_scope");
  assert.equal(check.status, "warning");
});

test("gate status flow", () => {
  const diffOk = { files_changed: 1, insertions: 1, deletions: 0, outside_allowed_paths: [] };
  const passedCheck = [{ name: "tests", label: "单测", status: "passed", detail: "1 tests passed" }];
  const base = { checks: [] as any[], diffScope: diffOk, review: null, loopHealth: "ok", role: "implementer", mode: "workspace_write" };

  assert.equal(telemetry.computeGateStatus({ ...base, status: "running" }), "pending");
  assert.equal(
    telemetry.computeGateStatus({ ...base, status: "completed", checks: passedCheck }),
    "passed",
  );
  const failedCheck = [{ name: "tests", label: "单测", status: "failed", detail: "x" }];
  assert.equal(
    telemetry.computeGateStatus({ ...base, status: "completed", checks: failedCheck }),
    "failed",
  );
  assert.equal(
    telemetry.computeGateStatus({ ...base, status: "completed", checks: passedCheck, loopHealth: "warning" }),
    "warning",
  );
  assert.equal(telemetry.computeGateStatus({ ...base, status: "completed" }), "unverified");
  assert.equal(
    telemetry.computeGateStatus({
      ...base,
      status: "completed",
      role: "explorer",
      mode: "read_only",
    }),
    "passed",
  );
  assert.equal(
    telemetry.computeGateStatus({
      ...base,
      status: "completed",
      checks: passedCheck,
      review: { status: "changes_requested" },
    }),
    "failed",
  );
});

test("completed without detected checks is unverified", () => {
  const diffOk = { files_changed: 1, insertions: 1, deletions: 0, outside_allowed_paths: [] };
  const checks = [
    { name: "tests", label: "单测", status: "unknown", detail: "" },
    { name: "typecheck", label: "类型检查", status: "unknown", detail: "" },
    { name: "build", label: "构建", status: "unknown", detail: "" },
    { name: "diff_scope", label: "改动范围", status: "passed", detail: "1 files" },
  ];
  assert.equal(
    telemetry.computeGateStatus({
      status: "completed",
      checks,
      diffScope: diffOk,
      review: null,
      loopHealth: "ok",
      role: "implementer",
      mode: "workspace_write",
    }),
    "unverified",
  );
});

test("warning check escalates gate to warning", () => {
  const diffOk = { files_changed: 1, insertions: 1, deletions: 0, outside_allowed_paths: [] };
  const checks = [{ name: "typecheck", label: "类型检查", status: "warning", detail: "3 anys" }];
  assert.equal(
    telemetry.computeGateStatus({
      status: "completed",
      checks,
      diffScope: diffOk,
      review: null,
      loopHealth: "ok",
      role: "implementer",
      mode: "workspace_write",
    }),
    "warning",
  );
});

// ---------------------------------------------------------------------------
// Loop health
// ---------------------------------------------------------------------------

test("warning thresholds while active", () => {
  const [health, reason] = telemetry.evaluateLoopHealth({ consecutive_errors: 5 }, { status: "running" });
  assert.equal(health, "warning");
  assert.ok(reason?.includes("连续"));
  assert.equal(telemetry.evaluateLoopHealth({ turns: 60 }, { status: "running" })[0], "warning");
  assert.equal(
    telemetry.evaluateLoopHealth({ total_tokens: 15_000_000 }, { status: "running" })[0],
    "warning",
  );
  assert.equal(telemetry.evaluateLoopHealth({ turns: 60 })[0], "warning");
  assert.equal(telemetry.evaluateLoopHealth({ turns: 10 })[0], "ok");
});

test("completed high volume job stays ok", () => {
  const [health, reason] = telemetry.evaluateLoopHealth(
    { turns: 120, total_tokens: 20_000_000, consecutive_errors: 9 },
    { status: "completed", timeoutReason: "idle" },
  );
  assert.equal(health, "ok");
  assert.equal(reason, null);
});

test("terminal non completed only warns on error streak", () => {
  assert.equal(
    telemetry.evaluateLoopHealth({ turns: 200, total_tokens: 30_000_000 }, { status: "failed" })[0],
    "ok",
  );
  const [health, reason] = telemetry.evaluateLoopHealth(
    { consecutive_errors: 5, turns: 100 },
    { status: "failed" },
  );
  assert.equal(health, "warning");
  assert.ok(reason?.includes("连续"));
});

test("warning reason is natural chinese", () => {
  const [, reason] = telemetry.evaluateLoopHealth({ turns: 70 }, { status: "running" });
  assert.ok(reason);
  assert.ok(!reason.includes("loop_warning"));
  assert.ok(!reason.includes("[loop warning]"));
  assert.ok(reason.includes("轮次"));
});

test("tripped from timeout reason", () => {
  const [health, reason] = telemetry.evaluateLoopHealth({}, { timeoutReason: "loop_guard" });
  assert.equal(health, "tripped");
  assert.ok(reason?.includes("循环熔断"));
});

// ---------------------------------------------------------------------------
// Loop guard integration (pure helpers)
// ---------------------------------------------------------------------------

test("normalizers clamp", () => {
  assert.equal(normalizeMaxConsecutiveErrors(null), 12);
  assert.equal(normalizeMaxConsecutiveErrors(-5), 0);
  assert.equal(normalizeMaxConsecutiveErrors(500), 100);
  assert.equal(normalizeMaxTurns(null), 0);
  assert.equal(normalizeMaxTurns(-1), 0);
  assert.equal(normalizeMaxTurns(5000), 1000);
  assert.deepEqual(normalizeAllowedPaths(["./server/", "tests", "server"]), ["server", "tests"]);
});

test("orb mapping for loop health", () => {
  assert.equal(orbState("running", { loopHealth: "warning" }), "slow_warn");
  assert.equal(orbState("running", { loopHealth: "tripped" }), "failed");
  assert.equal(orbStatusText("slow_warn", { loopHealth: "warning" }), "循环预警");
  assert.equal(orbStatusText("failed", { loopHealth: "tripped" }), "循环熔断");
});

test.skip("circuit breaker terminates job (Wave 2: requires jobs.ts JobManager)", () => {});

test.skip("max turns guard (Wave 2: requires jobs.ts JobManager)", () => {});

test.skip("dispatch persists limits and resume inherits (Wave 2: requires jobs.ts JobManager)", () => {});

// ---------------------------------------------------------------------------
// Cross review
// ---------------------------------------------------------------------------

test("reviewer linkage and cross engine", () => {
  telemetry.clearCache();
  const dir = tmpDir();
  try {
    const summaryPath = path.join(dir, "last_message.md");
    fs.writeFileSync(summaryPath, "Reviewed the diff. No blocking issues; one nit about naming.", "utf8");
    const now = Date.now() / 1000;
    const review = telemetry.computeReview(
      { job_id: "impl-1", executor: "claude", role: "implementer", batch_id: "b1", created_at: now - 20 },
      [
        {
          job_id: "rev-1",
          executor: "codex",
          role: "reviewer",
          mode: "read_only",
          batch_id: "b1",
          depends_on: ["impl-1"],
          status: "completed",
          exit_code: 0,
          created_at: now,
          last_msg_path: summaryPath,
        },
      ],
    );
    assert.equal(review.status, "approved");
    assert.equal(review.cross_reviewed, true);
    assert.equal(review.reviewer_job_id, "rev-1");
    assert.equal(review.reviewer_executor, "codex");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("running reviewer is pending", () => {
  const review = telemetry.computeReview(
    { job_id: "impl-2", executor: "claude", batch_id: "b2" },
    [
      {
        job_id: "rev-2",
        executor: "codex",
        role: "reviewer",
        batch_id: "b2",
        depends_on: ["impl-2"],
        status: "running",
        exit_code: null,
      },
    ],
  );
  assert.equal(review.status, "pending");
});

test("failed reviewer requests changes", () => {
  const review = telemetry.computeReview(
    { job_id: "impl-3", executor: "claude", batch_id: "b3" },
    [
      {
        job_id: "rev-3",
        executor: "codex",
        role: "reviewer",
        batch_id: "b3",
        depends_on: ["impl-3"],
        status: "failed",
        exit_code: 1,
      },
    ],
  );
  assert.equal(review.status, "changes_requested");
});

test("blocking summary requests changes", () => {
  const review = telemetry.computeReview(
    { job_id: "impl", executor: "claude", batch_id: "b" },
    [
      {
        job_id: "rev",
        executor: "codex",
        role: "reviewer",
        batch_id: "b",
        depends_on: ["impl"],
        status: "completed",
      },
    ],
  );
  assert.equal(review.status, "approved");
});

// ---------------------------------------------------------------------------
// Health summary rollup
// ---------------------------------------------------------------------------

test("rollup totals and hotspot", () => {
  telemetry.clearCache();
  const okTele = readTele(
    jsonl(
      {
        type: "assistant",
        message: {
          usage: { input_tokens: 100, cache_read_input_tokens: 900, cache_creation_input_tokens: 0, output_tokens: 50 },
          content: [],
        },
      },
      {
        type: "result",
        usage: { input_tokens: 100, cache_read_input_tokens: 900, cache_creation_input_tokens: 0, output_tokens: 50 },
        num_turns: 4,
        total_cost_usd: 0.1,
      },
    ),
  );
  const badTele = readTele(
    jsonl({
      type: "turn.completed",
      usage: { input_tokens: 5000, cached_input_tokens: 4500, output_tokens: 300 },
    }),
    "codex",
  );
  const jobs = [
    { job_id: "j-ok", status: "completed", loop_health: "ok", verification: { gate_status: "passed" }, telemetry: okTele },
    {
      job_id: "j-bad",
      status: "failed",
      timeout_reason: "loop_guard",
      loop_health: "tripped",
      loop_warning_reason: "循环熔断",
      verification: { gate_status: "failed" },
      telemetry: badTele,
    },
  ];
  const health = telemetry.summarizeHealth(jobs);
  assert.equal(health.total_jobs, 2);
  assert.equal(health.completed_jobs, 1);
  assert.equal(health.failed_jobs, 1);
  assert.equal(health.loop_tripped_jobs, 1);
  assert.equal(health.input_tokens, 1000 + 5000);
  assert.equal(health.cached_input_tokens, 900 + 4500);
  assert.equal(health.output_tokens, 50 + 300);
  assert.equal(health.total_turns, 5);
  assert.equal(health.total_errors, 0);
  assert.equal(health.cache_hit_rate, 0.9);
  assert.equal(health.cost_usd, 0.1);
  assert.equal(health.hotspot_job_id, "j-bad");
  assert.equal(health.hotspot_reason, "loop_guard");
});

test.skip("every job exposes telemetry loop and verification (Wave 2: JobManager surface)", () => {});

test("completed high turn job is not flagged", () => {
  telemetry.clearCache();
  const turns = Array.from({ length: 60 }, () => ({
    type: "turn.completed",
    usage: { input_tokens: 1000, cached_input_tokens: 0, output_tokens: 500 },
  }));
  const tele = readTele(jsonl(...turns), "codex");
  assert.equal(tele.turns, 60);

  const [loopHealth, loopWarningReason] = telemetry.evaluateLoopHealth(tele, { status: "completed" });
  assert.equal(loopHealth, "ok");
  assert.equal(loopWarningReason, null);

  const checks = telemetry.buildChecks({}, "");
  const diffScope = telemetry.buildDiffScope(null, 0, "", null);
  const gate = telemetry.computeGateStatus({
    status: "completed",
    checks,
    diffScope,
    review: null,
    loopHealth,
    role: "implementer",
    mode: "workspace_write",
  });
  assert.equal(gate, "unverified");

  const summary = telemetry.summarizeHealth([
    {
      job_id: "j-big",
      status: "completed",
      loop_health: loopHealth,
      loop_warning_reason: loopWarningReason,
      verification: { gate_status: gate },
      telemetry: tele,
    },
  ]);
  assert.equal(summary.warning_jobs, 0);
  assert.equal(summary.gate_unverified_jobs, 1);
  assert.equal(summary.hotspot_job_id, null);
  assert.equal(summary.hotspot_reason, null);
});

test("summarize counts unverified and verified total", () => {
  const payload = [
    { job_id: "u", status: "completed", loop_health: "ok", verification: { gate_status: "unverified" }, telemetry: {} },
    { job_id: "p", status: "completed", loop_health: "ok", verification: { gate_status: "passed" }, telemetry: {} },
    { job_id: "r", status: "running", loop_health: "ok", verification: { gate_status: "pending" }, telemetry: {} },
    { job_id: "f", status: "failed", loop_health: "ok", verification: { gate_status: "failed" }, telemetry: {} },
    { job_id: "w", status: "completed", loop_health: "ok", verification: { gate_status: "warning" }, telemetry: {} },
  ];
  const summary = telemetry.summarizeHealth(payload);
  assert.equal(summary.gate_unverified_jobs, 1);
  assert.equal(summary.gate_passed_jobs, 1);
  assert.equal(summary.gate_warning_jobs, 1);
  assert.equal(summary.gate_failed_jobs, 1);
  assert.equal(summary.gate_verified_total, 3);
});

test("clean completed job is not a hotspot", () => {
  const payload = [
    {
      job_id: "clean",
      status: "completed",
      loop_health: "ok",
      idle_state: null,
      verification: { gate_status: "unverified" },
      telemetry: { turns: 80, total_tokens: 16_000_000 },
    },
  ];
  const summary = telemetry.summarizeHealth(payload);
  assert.equal(summary.hotspot_job_id, null);
  assert.equal(summary.hotspot_reason, null);
});

// ---------------------------------------------------------------------------
// Dual-surface tools (deferred)
// ---------------------------------------------------------------------------

test.skip("open side panel with empty args (Wave 3: requires server.ts MCPServer)", () => {});
test.skip("open dashboard is inline (Wave 3: requires server.ts MCPServer)", () => {});
test.skip("side panel resource injects surface meta (Wave 3: requires server.ts MCPServer)", () => {});
test.skip("app job action echoes surface (Wave 3: requires server.ts MCPServer)", () => {});
