// Cockpit UX polish (#1-#7) and get_task_details slimming (#8).
/// <reference lib="dom" />

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { spawnSync } from "node:child_process";

import {
  filterBenignLogLines,
  normalizeCockpitState,
  TAKEOVER_LABEL,
  TAKEOVER_TITLE,
} from "../ui/src/cockpit/cockpitContract";
import { CONTEXT_DRAWER_DEFAULT_OPEN, contextTone } from "../ui/src/cockpit/cockpitView";
import { formatElapsed, isLiveNode } from "../ui/src/cockpit/miniTopo";
import { getDiffSummary } from "../src/jobs/git_ops";
import { JobManager } from "../src/jobs/jobs";
import { TOOL_DEFINITIONS } from "../src/mcp/server";

function tmp(prefix = "geminiron-polish-"): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function cleanup(...dirs: string[]): void {
  for (const dir of dirs) fs.rmSync(dir, { recursive: true, force: true });
}

function git(cwd: string, args: string[]): void {
  const res = spawnSync("git", args, { cwd, encoding: "utf8" });
  assert.equal(res.status, 0, `git ${args.join(" ")} failed: ${res.stderr}`);
}

function initRepo(): string {
  const root = tmp("geminiron-polish-repo-");
  git(root, ["init", "-q"]);
  git(root, ["config", "user.email", "t@example.com"]);
  git(root, ["config", "user.name", "t"]);
  fs.writeFileSync(path.join(root, "tracked.txt"), "one\n", "utf8");
  git(root, ["add", "."]);
  git(root, ["commit", "-qm", "init"]);
  return root;
}

/* ------------------------------------------------------------------ *
 * #2 per-file diff stats
 * ------------------------------------------------------------------ */

test("#2 git diff summary exposes per-file numstat additions/deletions", () => {
  const repo = initRepo();
  try {
    fs.writeFileSync(path.join(repo, "tracked.txt"), "one\ntwo\nthree\n", "utf8");
    fs.writeFileSync(path.join(repo, "fresh.txt"), "a\nb\n", "utf8");
    const summary = getDiffSummary(repo, false);
    const stats = new Map((summary.changed_file_stats ?? []).map((entry) => [entry.path, entry]));
    assert.deepEqual(stats.get("tracked.txt"), { path: "tracked.txt", additions: 2, deletions: 0 });
    assert.deepEqual(stats.get("fresh.txt"), { path: "fresh.txt", additions: 2, deletions: 0 });
  } finally {
    cleanup(repo);
  }
});

test("#2 cockpit nodes merge changed_file_stats and diff_stat fallbacks into files", () => {
  const fromStats = normalizeCockpitState({
    priority_state: "done",
    dashboard: {
      capabilities: { dsh: true, claude: true, codex: true, agentapi: true },
      jobs: [
        {
          job_id: "stats-job",
          executor: "codex",
          role: "implementer",
          status: "completed",
          exit_code: 0,
          task_title: "统计改动",
          changed_files: [" M src/app.ts", "?? src/new.ts"],
          changed_file_stats: [
            { path: "src/app.ts", additions: 7, deletions: 3 },
            { path: "src/new.ts", additions: 12, deletions: 0 },
          ],
          diff_stat: " src/app.ts | 10 +++++---",
        },
      ],
    },
  });
  const files = fromStats.nodes.find((node) => node.jobId === "stats-job")?.files ?? [];
  const byPath = new Map(files.map((file) => [file.path, file]));
  assert.deepEqual(byPath.get("src/app.ts"), { path: "src/app.ts", additions: 7, deletions: 3, outside: false });
  assert.deepEqual(byPath.get("src/new.ts"), { path: "src/new.ts", additions: 12, deletions: 0, outside: false });

  // No changed_file_stats: parse the `--stat` body instead of showing +0 -0.
  const fromStat = normalizeCockpitState({
    priority_state: "done",
    dashboard: {
      jobs: [
        {
          job_id: "stat-job",
          executor: "codex",
          status: "completed",
          changed_files: [" M docs/readme.md"],
          diff_stat: " docs/readme.md | 9 +++++++--",
        },
      ],
    },
  });
  const parsed = fromStat.nodes.find((node) => node.jobId === "stat-job")?.files[0];
  assert.equal(parsed?.path, "docs/readme.md");
  assert.equal(parsed?.additions, 7);
  assert.equal(parsed?.deletions, 2);
});

/* ------------------------------------------------------------------ *
 * #1 benign stderr folding
 * ------------------------------------------------------------------ */

test("#1 benign CLI stderr noise is folded only for successful jobs", () => {
  const lines = [
    "codex_core::tools::router: error=unsupported call: update_plan",
    "codex_core::tools::router: error=failed to parse function arguments",
    "[claude-code:unrecognized_model] using fallback",
    "real failure detail",
  ];
  assert.deepEqual(filterBenignLogLines(lines, true), ["real failure detail"]);
  assert.deepEqual(filterBenignLogLines(lines, false), lines);

  const state = normalizeCockpitState({
    priority_state: "done",
    dashboard: {
      jobs: [
        {
          job_id: "ok-job",
          status: "completed",
          exit_code: 0,
          stderr_tail: lines.join("\n"),
        },
      ],
    },
  });
  const node = state.nodes.find((candidate) => candidate.jobId === "ok-job");
  assert.deepEqual(node?.logTail, ["real failure detail"]);
});

/* ------------------------------------------------------------------ *
 * #3 stall vs out-of-scope evidence
 * ------------------------------------------------------------------ */

test("#3 out-of-scope diff stays informational evidence, never a gate badge", () => {
  const state = normalizeCockpitState({
    dashboard: {
      jobs: [
        {
          job_id: "scope-warn",
          executor: "codex",
          status: "completed",
          exit_code: 0,
          idle_sec: 0,
          idle_state: "warn",
          orb_state: "completed",
          task_title: "改动范围越界",
          verification: {
            diff_scope: {
              files_changed: 1,
              insertions: 4,
              deletions: 0,
              outside_allowed_paths: ["docs/x.md"],
            },
          },
        },
      ],
    },
  });
  // A completed, exit-0 job is `done`. Paths outside `allowed_paths` are
  // reported as evidence only; they never manufacture a warning badge or a
  // gate-pill state machine.
  assert.equal(state.lifecycle, "done");
  assert.doesNotMatch(state.pulseText, /门禁提醒|验收未通过/);
  assert.doesNotMatch(state.pulseTip, /0 秒|没有新的输出/);

  const node = state.nodes.find((candidate) => candidate.jobId === "scope-warn");
  assert.equal(node?.tone, "pass");
  assert.equal(node?.pill, "✓ 已通过");
  // No residual gate fields survive on the normalized payload.
  assert.equal("gateStatus" in (node as any), false);
  assert.equal("gates" in (node as any), false);
  assert.doesNotMatch(node?.activity ?? "", /门禁提醒|验收未通过/);
  assert.doesNotMatch(node?.activity ?? "", /没有新的输出/);
});

test("#3 a finished job can never render a stall tip even with idle fields set", () => {
  const state = normalizeCockpitState({
    priority_state: "done",
    dashboard: {
      jobs: [
        {
          job_id: "done-idle",
          status: "completed",
          exit_code: 0,
          idle_sec: 0,
          idle_state: "stalled",
          orb_state: "completed",
          task_title: "已完成",
        },
      ],
    },
  });
  assert.equal(state.lifecycle, "done");
  const node = state.nodes.find((candidate) => candidate.jobId === "done-idle");
  assert.ok(node);
  assert.doesNotMatch(`${node?.pill} ${node?.activity}`, /没有新的输出|卡顿/);
});

/* ------------------------------------------------------------------ *
 * #6 brain standby + live timer helpers
 * ------------------------------------------------------------------ */

test("#6 AGY brain stays calm/queued while workers are running", () => {
  const state = normalizeCockpitState({
    priority_state: "running",
    dashboard: {
      jobs: [
        {
          job_id: "worker-run",
          executor: "codex",
          status: "running",
          orb_state: "executing",
          task_title: "执行中",
        },
      ],
    },
  });
  const brain = state.nodes.find((node) => node.id === "brain");
  assert.equal(brain?.orbState, "queued");
  assert.equal(brain?.tone, "queued");
  assert.equal(brain?.pill, "等待汇报 · 0 Token");

  // Provided topology payloads get the same calm standby treatment.
  const provided = normalizeCockpitState({
    priority_state: "running",
    topology: {
      nodes: [
        { id: "brain", kind: "brain", orb_state: "thinking", activity: "调度中", status: "running" },
        { id: "w", kind: "worker", job_id: "w", status: "running", orb_state: "executing" },
      ],
    },
    dashboard: { jobs: [{ job_id: "w", executor: "codex", status: "running", task_title: "W" }] },
  });
  const providedBrain = provided.nodes.find((node) => node.id === "brain");
  assert.equal(providedBrain?.orbState, "queued");
  assert.equal(providedBrain?.tone, "queued");
  assert.equal(providedBrain?.pill, "等待汇报 · 0 Token");
});

test("#6 elapsed timer formatting and live detection", () => {
  assert.equal(formatElapsed(0), "00:00");
  assert.equal(formatElapsed(65), "01:05");
  assert.equal(formatElapsed(3725), "1:02:05");
  assert.equal(isLiveNode({ status: "running", tone: "run" }), true);
  assert.equal(isLiveNode({ status: "completed", tone: "pass" }), false);

  // The per-agent timer is rendered on every worker and ticks client-side.
  const topo = fs.readFileSync(path.join(process.cwd(), "ui/src/cockpit/miniTopo.ts"), "utf8");
  assert.match(topo, /data-star-timer/);
  assert.match(topo, /setInterval\(\(\) => this\.tickTimers\(\), 1000\)/);
  assert.match(topo, /clearInterval\(this\.timerInterval\)/);
  assert.doesNotMatch(topo, /scrollIntoView/);
});

/* ------------------------------------------------------------------ *
 * #4 / #5 / #7 copy, quota card, and collapsed context drawer
 * ------------------------------------------------------------------ */

test("#4 takeover copy exists for the graph while the hover popover stays read-only", () => {
  assert.equal(TAKEOVER_LABEL, "交由大脑修复");
  assert.match(TAKEOVER_TITLE, /AGY 主大脑/);
  const topo = fs.readFileSync(path.join(process.cwd(), "ui/src/cockpit/miniTopo.ts"), "utf8");
  assert.doesNotMatch(topo, /data-pop-takeover|data-pop-dismiss|data-pop-pin/);
  assert.match(topo, /failureBannerMarkup\(node, "popover"\)/);
});

test("#5 the legacy standalone monitor surface stays retired", () => {
  // The orphaned Context & Usage view (and its unreachable settings drawer) was
  // deleted; telemetry is rendered by the Cockpit's Brain Orb.
  assert.equal(
    fs.existsSync(path.join(process.cwd(), "ui/src/monitorView.ts")),
    false,
    "ui/src/monitorView.ts must stay retired",
  );
  const cockpit = fs.readFileSync(path.join(process.cwd(), "ui/src/cockpit/cockpitView.ts"), "utf8");
  assert.doesNotMatch(cockpit, /USAGE_ALLOCATION_IN_EMBEDDED_COCKPIT/);
});

test("#7 the standalone Context card is gone; telemetry lives on the Brain Orb", () => {
  assert.equal(CONTEXT_DRAWER_DEFAULT_OPEN, false);
  const view = fs.readFileSync(path.join(process.cwd(), "ui/src/cockpit/cockpitView.ts"), "utf8");
  assert.doesNotMatch(view, /data-page-monitor/);
  assert.doesNotMatch(view, /data-ctx-chip/);
  const topo = fs.readFileSync(path.join(process.cwd(), "ui/src/cockpit/miniTopo.ts"), "utf8");
  assert.match(topo, /gi-context-arc/);
  assert.match(topo, /data-context-badge/);
  assert.match(topo, /data-context-ttl/);
  assert.match(topo, /contextPopoverHtml/);
  const i18n = fs.readFileSync(path.join(process.cwd(), "ui/src/i18n.ts"), "utf8");
  assert.match(i18n, /上下文已过预警线/);
  assert.match(i18n, /\/compact/);
});

/* ------------------------------------------------------------------ *
 * #8 get_task_details slimming + byte caps
 * ------------------------------------------------------------------ */

function makeJob(manager: JobManager, jobId: string, meta: Record<string, unknown>, stdout: string, stderr = ""): void {
  const jobDir = path.join(manager.jobsDir, jobId);
  fs.mkdirSync(jobDir, { recursive: true });
  fs.writeFileSync(path.join(jobDir, "stdout.log"), stdout, "utf8");
  fs.writeFileSync(path.join(jobDir, "stderr.log"), stderr, "utf8");
  manager._save_meta({
    job_id: jobId,
    executor: "codex",
    role: "implementer",
    mode: "read_only",
    created_at: Date.now() / 1000,
    finished_at: Date.now() / 1000,
    exit_code: 0,
    stdout_path: path.join(jobDir, "stdout.log"),
    stderr_path: path.join(jobDir, "stderr.log"),
    last_msg_path: path.join(jobDir, "last_message.md"),
    ...meta,
  });
}

test("#8 get_task_details omits logs by default and caps them when requested", () => {
  const stateDir = tmp();
  try {
    const manager = new JobManager(stateDir);
    const huge = "X".repeat(20_000);
    const lines = Array.from({ length: 40 }, (_, index) => `{"event":${index},"payload":"${huge}"}`);
    makeJob(manager, "big-log", { status: "completed", exit_code: 0 }, lines.join("\n") + "\n");

    const compact = manager.getTaskDetails("big-log");
    assert.equal(compact.stdout_tail, "");
    assert.equal(compact.stderr_tail, "");
    const compactBytes = Buffer.byteLength(JSON.stringify(compact), "utf8");
    assert.ok(compactBytes < 6_000, `default payload should stay compact, got ${compactBytes} bytes`);

    const withLogs = manager.getTaskDetails("big-log", { includeLogs: true });
    assert.ok(withLogs.stdout_tail.length > 0);
    assert.equal(withLogs.stdout_tail_truncated, true);
    assert.ok(Buffer.byteLength(withLogs.stdout_tail, "utf8") <= 8 * 1024 + 64);
    for (const line of String(withLogs.stdout_tail).split(/\r?\n/)) {
      assert.ok(line.length <= 640, `log line should be clipped, got ${line.length}`);
    }

    // Explicit log_tail_lines also opts in.
    const explicit = manager.getTaskDetails("big-log", { logTailLines: 3 });
    assert.ok(String(explicit.stdout_tail).length > 0);
    assert.ok(Buffer.byteLength(String(explicit.stdout_tail), "utf8") <= 8 * 1024 + 64);
  } finally {
    cleanup(stateDir);
  }
});

test("#8 stderr hint only appears by default for failed jobs", () => {
  const stateDir = tmp();
  try {
    const manager = new JobManager(stateDir);
    makeJob(manager, "ok", { status: "completed", exit_code: 0 }, "out\n", "codex_core::tools::router: error=unsupported call: update_plan\n");
    makeJob(manager, "bad", { status: "failed", exit_code: 1 }, "out\n", "real failure\n");

    const ok = manager.getTaskDetails("ok");
    assert.equal(ok.stderr_tail, "");

    const bad = manager.getTaskDetails("bad");
    assert.equal(bad.stdout_tail, "");
    assert.match(String(bad.stderr_tail), /real failure/);
  } finally {
    cleanup(stateDir);
  }
});

test("#8 get_task_details schema documents include_logs default false", () => {
  const tool = TOOL_DEFINITIONS.find((entry) => entry.name === "get_task_details");
  assert.ok(tool);
  const props = (tool as Record<string, any>).inputSchema.properties;
  assert.equal(props.include_logs.type, "boolean");
  assert.equal(props.include_logs.default, false);
  assert.equal(props.log_tail_lines.default, 0);
});

/* ------------------------------------------------------------------ *
 * Unified session cockpit: topbar, scorecard, inbox, card hierarchy
 * ------------------------------------------------------------------ */

import { shortNodeTitle } from "../ui/src/cockpit/miniTopo";

test("#9 orb labels shorten CJK/ASCII titles and keep the full title in tooltips", () => {
  assert.equal(shortNodeTitle("Claude · 实现幂等退款入账与冲正"), "实现幂等退款…");
  assert.equal(shortNodeTitle("Implement idempotent refund ledger", 7, 12), "Implement i…");
  assert.equal(shortNodeTitle("短标题"), "短标题");
  const topo = fs.readFileSync(path.join(process.cwd(), "ui/src/cockpit/miniTopo.ts"), "utf8");
  assert.match(topo, /gi-star-title/);
  assert.match(topo, /refs\.title\.title = node\.title/);
  assert.match(topo, /nodePopoverHtml/);
});

test("#9 floating popover is a read-only conclusion-first preview", () => {
  const topo = fs.readFileSync(path.join(process.cwd(), "ui/src/cockpit/miniTopo.ts"), "utf8");
  const summary = topo.indexOf("gi-pop-summary");
  const files = topo.indexOf("gi-pop-files-summary");
  assert.ok(summary >= 0 && files > summary, "read-only file summary must follow the conclusion");
  assert.doesNotMatch(topo, /gi-pop-actions|data-pop-files-toggle|private filesOpen = false/);
  assert.match(topo, /popover\.noFiles/);
  assert.match(topo, /contextPopoverHtml/);
});

test("#9 Star Map renders the full settled gem grid with no collapse pill", () => {
  const topo = fs.readFileSync(path.join(process.cwd(), "ui/src/cockpit/miniTopo.ts"), "utf8");
  assert.doesNotMatch(topo, /data-topo-list/);
  assert.doesNotMatch(topo, /syncTaskList/);
  assert.match(topo, /data-star-gems/);
  assert.doesNotMatch(topo, /data-star-cluster/);
  assert.doesNotMatch(topo, /STAR_MAX_INDIVIDUAL_GEMS/);
  assert.match(topo, /data-star-settled-open/);
  assert.match(topo, /justSettled/);
});

test("#9 cockpit renders the dual-bar scorecard and Star Map pending capsule", () => {
  const view = fs.readFileSync(path.join(process.cwd(), "ui/src/cockpit/cockpitView.ts"), "utf8");
  assert.match(view, /data-page-scorecard/);
  assert.match(view, /renderDualBarScorecard/);
  const scorecard = fs.readFileSync(path.join(process.cwd(), "ui/src/cockpit/scorecard.ts"), "utf8");
  assert.match(scorecard, /scaleMax/);
  assert.match(scorecard, /gi-dual-cached/);
  assert.match(scorecard, /gi-dual-net/);
  // The old bottom-of-page inbox is gone: pending actions live in the Star Map.
  assert.doesNotMatch(view, /data-page-pending/);
  assert.match(view, /onReportPending/);
  assert.match(view, /onDismissPending/);
  const topo = fs.readFileSync(path.join(process.cwd(), "ui/src/cockpit/miniTopo.ts"), "utf8");
  assert.match(topo, /data-star-pending/);
  assert.match(topo, /pendingCapsuleMarkup/);
  assert.match(topo, /data-pending-act="report"/);
  assert.match(topo, /data-pending-act="dismiss"/);
  assert.match(topo, /has-pending/);

  const adapter = fs.readFileSync(path.join(process.cwd(), "ui/src/cockpit/sidePanelAdapter.ts"), "utf8");
  assert.match(adapter, /"report_pending"/);
  assert.match(adapter, /"dismiss_pending"/);
  assert.match(adapter, /scope: scope\.scope \?\? "session"/);
});

test("#9 granularity lives in the settings popover and only one gear exists in the panel", () => {
  const settings = fs.readFileSync(path.join(process.cwd(), "ui/src/cockpit/settingsView.ts"), "utf8");
  assert.match(settings, /data-gran-opt/);
  assert.match(settings, /settings\.granularity\.title/);
  const side = fs.readFileSync(path.join(process.cwd(), "ui/src/sidePanel.ts"), "utf8");
  assert.match(side, /data-side-settings/);
  assert.match(side, /data-session-title/);
  assert.doesNotMatch(side, /data-cockpit-view="star"|data-cockpit-view="graph"/);
  assert.doesNotMatch(side, /side-view-toggle|data-side-live/);
  assert.doesNotMatch(side, /data-project-select/);
  assert.doesNotMatch(side, /data-batch-select/);
  assert.doesNotMatch(side, /data-toggle-cockpit/);
  assert.doesNotMatch(side, /data-side-executors/);
  assert.doesNotMatch(side, /⇄/);
  assert.doesNotMatch(side, /currentView|setEmbeddedView|is-embedded-nodes/);
});

test("#9 context health color follows usage only and reuses one icon", () => {
  assert.equal(contextTone(8.3), "");
  assert.equal(contextTone(59.9), "");
  assert.equal(contextTone(60), "warn");
  assert.equal(contextTone(79.9), "warn");
  assert.equal(contextTone(80.1), "bad");
  const view = fs.readFileSync(path.join(process.cwd(), "ui/src/cockpit/cockpitView.ts"), "utf8");
  assert.match(view, /function contextTone\(usedPct: number\)/);
  assert.match(view, /if \(usedPct > 80\) return "bad"/);
  assert.match(view, /if \(usedPct >= 60\) return "warn"/);
  const topo = fs.readFileSync(path.join(process.cwd(), "ui/src/cockpit/miniTopo.ts"), "utf8");
  assert.match(topo, /dataset\.contextTone/);
  assert.doesNotMatch(topo, /cacheHit !== null && context\.cacheHit < 60/);
});

test("#9 review copy only says 跨审 when cross_reviewed is true", () => {
  const topo = fs.readFileSync(path.join(process.cwd(), "ui/src/cockpit/miniTopo.ts"), "utf8");
  assert.match(topo, /node\.review\.crossReviewed \?/);
  const i18n = fs.readFileSync(path.join(process.cwd(), "ui/src/i18n.ts"), "utf8");
  assert.match(i18n, /"status\.crossApproved": "跨审通过"/);
  assert.match(i18n, /"status\.crossRejected": "跨审打回"/);
  const contract = fs.readFileSync(path.join(process.cwd(), "ui/src/cockpit/cockpitContract.ts"), "utf8");
  assert.match(contract, /crossReviewed: job\.review\.crossReviewed === true/);
});
