// Session resolution v7: hook-active tracking must outrank the stale wake
// binding, 0-job new conversations must stay isolated, and Git Graph fork /
// merge curves must descend monotonically.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { buildCockpitState } from "../src/cockpit/cockpit_bridge";
import { ContextMonitor } from "../src/cockpit/context_monitor";
import * as jobs from "../src/jobs/jobs";
import { recordPanelActiveSession, selectPanelActiveSession } from "../src/shared/panel_session";
import { normalizeConversationId } from "../src/shared/conversation_id";
import {
  assignGraphLanes,
  bezierPath,
  forkCurve,
  graphRowCenterY,
  graphSvgHeight,
  graphSvgHeightWithMerges,
  laneSegments,
  laneX,
  mergeCurve,
  mergeTargetY,
  rootForkFromY,
  type GraphRowMetrics,
} from "../ui/src/cockpit/gitGraph";
import type { CockpitNode } from "../ui/src/cockpit/cockpitContract";
import { EN, ZH } from "../ui/src/i18n";
import {
  applySessionResponse,
  conversationRequestId,
  hostConversationIdFromContext,
  selectedConversationPin,
  shouldHydrateCachedSession,
} from "../ui/src/cockpit/sessionState";

type Dict = Record<string, any>;

const NOW_MS = new Date(2026, 4, 1, 12, 0, 0).getTime();
const NOW_SEC = NOW_MS / 1000;
const OLD_CONVERSATION = "11111111-1111-4111-8111-111111111111";
const NEW_CONVERSATION = "22222222-2222-4222-8222-222222222222";

function tmp(prefix = "geminiron-session-"): string {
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
    path.join(antigravity, "annotations"),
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

function plannerStep(index: number, createdMs: number, input: number, cached: number): Dict {
  return {
    step_index: index,
    source: "MODEL",
    type: "PLANNER_RESPONSE",
    status: "DONE",
    created_at: new Date(createdMs).toISOString(),
    model: "gemini-3-pro",
    input_tokens: input,
    cache_read_tokens: cached,
    output_tokens: 100,
    content: "Worked on the task.",
  };
}

function writeTranscript(
  fixture: Fixture,
  conversationId: string,
  steps: Dict[],
): string {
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
  return target;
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
    effective_cwd: fixture.project,
    project_root: fixture.project,
    project_name: path.basename(fixture.project),
    batch_id: "batch-session",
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

function bindConversation(fixture: Fixture, conversationId: string, at = NOW_SEC - 600): void {
  fs.writeFileSync(
    fixture.manager.conversationBindingPath,
    JSON.stringify({ conversation_id: conversationId, at }),
    "utf8",
  );
}

function cockpit(fixture: Fixture, options: Dict = {}): Dict {
  return buildCockpitState(fixture.manager, fixture.monitor, {
    projectRoot: fixture.project,
    scope: "session",
    limit: 40,
    ...options,
  }) as Dict;
}

/* ------------------------------------------------------------------ *
 * Backend session precedence
 * ------------------------------------------------------------------ */

test("a fresh hook-active session outranks a stale boundConversationId", () => {
  const fixture = setup();
  try {
    writeTranscript(fixture, OLD_CONVERSATION, [
      plannerStep(0, NOW_MS - 15 * 60_000, 40_000, 10_000),
    ]);
    seedJob(fixture, {
      job_id: "old-job",
      origin_conversation_id: OLD_CONVERSATION,
      created_at: NOW_SEC - 900,
      finished_at: NOW_SEC - 800,
    });
    // The wake binding is a day old; the user has since moved to a new chat
    // that has no transcript yet (brand-new brain directory, wall-clock fresh).
    bindConversation(fixture, OLD_CONVERSATION, NOW_SEC - 86_400);
    recordPanelActiveSession(fixture.state, {
      conversationId: NEW_CONVERSATION,
      projectRoot: fixture.project,
      source: "hook",
      now: Math.floor(Date.now() / 1000) + 60,
    });
    fs.mkdirSync(path.join(fixture.antigravity, "brain", NEW_CONVERSATION), {
      recursive: true,
    });

    const state = cockpit(fixture);
    assert.equal(state.session.conversation_id, NEW_CONVERSATION);
    assert.equal(state.session.source, "hook_active");
    assert.equal(state.session.pinned, false);
    assert.equal(state.dashboard.jobs.length, 0, "no jobs from the previous session may leak");
    assert.equal(state.dashboard.summary.total, 0);
    assert.equal(state.topology.nodes.filter((node: Dict) => node.id !== "brain").length, 0);
    assert.equal(state.session_scorecard.tasks_total, 0);
  } finally {
    cleanup(fixture.base);
  }
});

test("an explicit conversation id pins and wins over hook-active tracking", () => {
  const fixture = setup();
  try {
    seedJob(fixture, {
      job_id: "explicit-job",
      origin_conversation_id: OLD_CONVERSATION,
    });
    seedJob(fixture, {
      job_id: "hook-job",
      origin_conversation_id: NEW_CONVERSATION,
    });
    bindConversation(fixture, NEW_CONVERSATION, NOW_SEC - 10);
    recordPanelActiveSession(fixture.state, {
      conversationId: NEW_CONVERSATION,
      projectRoot: fixture.project,
      source: "hook",
      now: NOW_SEC,
    });

    const explicit = cockpit(fixture, { conversationId: OLD_CONVERSATION });
    assert.equal(explicit.session.conversation_id, OLD_CONVERSATION);
    assert.equal(explicit.session.source, "explicit");
    assert.equal(explicit.session.pinned, true);
    assert.deepEqual(
      explicit.dashboard.jobs.map((job: Dict) => job.job_id),
      ["explicit-job"],
    );

    const host = cockpit(fixture, { hostConversationId: OLD_CONVERSATION });
    assert.equal(host.session.conversation_id, OLD_CONVERSATION);
    assert.equal(host.session.source, "host");
    assert.equal(host.session.pinned, true);
  } finally {
    cleanup(fixture.base);
  }
});

test("a newer monitor conversation outranks the stale binding and recent_sessions lists it", () => {
  const fixture = setup();
  try {
    writeTranscript(fixture, OLD_CONVERSATION, [
      plannerStep(0, NOW_MS - 30 * 60_000, 10_000, 0),
    ]);
    writeTranscript(fixture, NEW_CONVERSATION, [
      plannerStep(0, NOW_MS - 5_000, 20_000, 5_000),
    ]);
    bindConversation(fixture, OLD_CONVERSATION, NOW_SEC - 86_400);
    seedJob(fixture, {
      job_id: "new-job",
      origin_conversation_id: NEW_CONVERSATION,
    });

    const state = cockpit(fixture);
    assert.equal(state.session.conversation_id, NEW_CONVERSATION);
    assert.equal(state.session.source, "monitor");
    assert.equal(state.session.pinned, false);
    assert.ok(Array.isArray(state.session.recent_sessions));
    const listed = state.session.recent_sessions.find(
      (entry: Dict) => entry.conversation_id === NEW_CONVERSATION,
    );
    assert.ok(listed, "the resolved session must appear in recent_sessions");
    assert.equal(listed.job_count, 1);
    assert.equal(listed.active, true);
    assert.ok(state.session.recent_sessions.length <= 8);
  } finally {
    cleanup(fixture.base);
  }
});

test("boundConversationId remains the lowest fallback when nothing newer exists", () => {
  const fixture = setup();
  try {
    writeTranscript(fixture, OLD_CONVERSATION, [
      plannerStep(0, NOW_MS - 60 * 60_000, 10_000, 0),
    ]);
    bindConversation(fixture, OLD_CONVERSATION, NOW_SEC + 60);
    seedJob(fixture, { job_id: "bound-job", origin_conversation_id: OLD_CONVERSATION });

    const state = cockpit(fixture);
    assert.equal(state.session.conversation_id, OLD_CONVERSATION);
    assert.equal(state.session.source, "bound");
    assert.equal(state.session.pinned, false);
  } finally {
    cleanup(fixture.base);
  }
});

test("a brand-new 0-message brain directory is discovered without crashing", () => {
  const fixture = setup();
  try {
    fs.mkdirSync(path.join(fixture.antigravity, "brain", NEW_CONVERSATION), {
      recursive: true,
    });
    // No transcript at all: the monitor must still surface the directory.
    const snapshot = fixture.monitor.snapshot(null, "5h", fixture.project) as Dict;
    assert.equal(snapshot.active_conversation_id, NEW_CONVERSATION);
    const state = cockpit(fixture);
    assert.equal(state.session.conversation_id, NEW_CONVERSATION);
    assert.equal(state.dashboard.jobs.length, 0);
    assert.equal(state.lifecycle, "idle");
  } finally {
    cleanup(fixture.base);
  }
});

/* ------------------------------------------------------------------ *
 * Git Graph curve geometry
 * ------------------------------------------------------------------ */

function graphNode(id: string, startedAt: number, extra: Partial<CockpitNode> = {}): CockpitNode {
  return {
    id,
    title: id,
    subtitle: "codex",
    vendor: "codex",
    provider: "openai",
    model: "gpt-5",
    orbState: "queued",
    tone: "queued",
    pill: "queued",
    col: 1,
    row: 0,
    jobId: id,
    status: "running",
    diffStat: "",
    elapsedSec: 0,
    tokens: 0,
    cacheHit: null,
    attemptCount: 1,
    attempts: [],
    activity: "",
    note: "",
    review: null,
    files: [],
    logTail: [],
    summary: "",
    effectiveCwd: "",
    projectRoot: "",
    attention: {
      active: false,
      code: "",
      sourceJobId: "",
      resolved: false,
      resolvedBy: "",
      resolvedByJobId: "",
      resolvedAt: null,
    },
    dependsOn: [],
    createdAt: startedAt,
    startedAt,
    finishedAt: null,
    endedAt: null,
    batchId: "",
    failure_code: null,
    failure_duration_sec: null,
    failure_touched_files: false,
    failure_detail: null,
    ...extra,
  };
}

function curveNumbers(d: string): number[] {
  return (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
}

test("fork curves rise monotonically and never sag below the node", () => {
  const brain = graphNode("brain", 0, { status: "idle", tone: "queued" });
  const first = graphNode("first", 100);
  const second = graphNode("second", 200);
  const assignment = assignGraphLanes([brain, first, second], []);
  // Rendered newest-at-top: newer tasks → older tasks, Main session last.
  const rows: GraphRowMetrics[] = assignment.nodes.map((node, index) => ({
    id: node.id,
    top: index * 40,
    height: 40,
  }));
  const rowById = new Map(rows.map((row) => [row.id, row]));

  for (const node of assignment.nodes) {
    const curve = forkCurve(node, rowById);
    if (node.lane === 0 || node.origin !== "trunk") {
      assert.equal(curve, null, "only root forks draw the trunk S-curve");
      continue;
    }
    assert.ok(curve);
    assert.ok(curve!.fromY > curve!.toY, "fork rises from the trunk below the node");
    const row = rows.find((entry) => entry.id === node.id)!;
    assert.equal(curve!.toY, graphRowCenterY(row), "fork ends at the node center");
    assert.ok(curve!.fromY >= curve!.toY + 14, "fork rises a visible span");
    // `M fx,fy C fx,mid tx,mid tx,ty`: both control points sit strictly inside.
    const [fx, fy, c1x, c1y, c2x, c2y, tx, ty] = curveNumbers(curve!.d);
    assert.equal(fx, curve!.fromX);
    assert.equal(fy, curve!.fromY);
    assert.equal(c1x, curve!.fromX, "first control point leaves the trunk vertically");
    assert.equal(c2x, curve!.toX, "second control point enters the node vertically");
    assert.equal(tx, curve!.toX);
    assert.equal(ty, curve!.toY);
    const mid = (curve!.fromY + curve!.toY) / 2;
    assert.equal(c1y, mid);
    assert.equal(c2y, mid);
    for (const y of [c1y, c2y]) {
      assert.ok(y >= curve!.toY, "control point never dips below the node");
      assert.ok(y <= curve!.fromY, "control point never rises above the fork start");
    }
    // Monotonic: sample the cubic and require non-increasing y (bottom → top).
    let previous = curve!.fromY;
    for (let step = 0; step <= 20; step += 1) {
      const t = step / 20;
      const one = 1 - t;
      const y =
        one ** 3 * curve!.fromY +
        3 * one ** 2 * t * c1y +
        3 * one * t ** 2 * c2y +
        t ** 3 * curve!.toY;
      assert.ok(y <= previous + 1e-9, "the fork curve never hooks downward");
      previous = y;
    }
  }
});

test("branch laneSegments run from the parent down to the lane's first node center", () => {
  const brain = graphNode("brain", 0, { status: "idle", tone: "queued" });
  const first = graphNode("first", 100);
  const second = graphNode("second", 200, { dependsOn: ["first"] });
  const assignment = assignGraphLanes([brain, first, second], []);
  const rows: GraphRowMetrics[] = assignment.nodes.map((node, index) => ({
    id: node.id,
    top: index * 40,
    height: 40,
  }));
  const segments = laneSegments(rows, assignment);
  const branches = segments.filter((entry) => entry.kind === "branch");
  assert.equal(branches.length, 1, "the relay lane must expose exactly one branch segment");

  const firstRow = rows.find((entry) => entry.id === "first")!;
  const secondRow = rows.find((entry) => entry.id === "second")!;
  const firstNode = assignment.nodes.find((node) => node.id === "first")!;
  const secondNode = assignment.nodes.find((node) => node.id === "second")!;
  const segment = branches.find((entry) => entry.lane === secondNode.lane);
  assert.ok(segment, `missing branch segment for lane ${secondNode.lane}`);
  assert.equal(firstNode.lane, secondNode.lane, "depends_on relay keeps the same lane");
  // Upward flow: the segment starts at the newer child dot and reaches down to
  // the older parent dot.
  assert.equal(
    segment!.top,
    graphRowCenterY(secondRow),
    "branch start is the child center",
  );
  assert.equal(
    segment!.bottom,
    graphRowCenterY(firstRow),
    "branch bottom is the first/parent node center",
  );
  assert.equal(segment!.colorIndex, secondNode.colorIndex);
});

test("M1 expanded rows keep upward fork/merge geometry inside their bounds", () => {
  const brain = graphNode("brain", 0, { status: "idle", tone: "queued" });
  const first = graphNode("first", 100);
  const second = graphNode("second", 200, { dependsOn: ["first"] });
  const tail = graphNode("tail", 300, {
    status: "completed",
    tone: "pass",
    finishedAt: 330,
  });
  const assignment = assignGraphLanes([brain, first, second, tail], []);
  // Deliberately expanded rows in rendered newest-at-top order.
  const heights: Record<string, number> = {
    brain: 56,
    tail: 92,
    second: 120,
    first: 76,
  };
  const rows: GraphRowMetrics[] = [];
  let cursor = 0;
  for (const node of assignment.nodes) {
    const height = heights[node.id] ?? 40;
    rows.push({ id: node.id, top: cursor, height });
    cursor += height;
  }
  for (const row of rows) assert.ok(row.height > 40, `${row.id} must be expanded`);
  const rowById = new Map(rows.map((row) => [row.id, row]));
  const center = (row: GraphRowMetrics): number => graphRowCenterY(row);

  let forks = 0;
  for (const node of assignment.nodes) {
    const curve = forkCurve(node, rowById);
    if (!curve) continue;
    forks += 1;
    const row = rowById.get(node.id)!;
    assert.ok(curve.fromY > curve.toY, "fork rises");
    assert.equal(curve.toY, center(row));
    assert.ok(curve.fromY > center(row));
    const numbers = curveNumbers(curve.d);
    const span = curve.fromY - curve.toY;
    if (span > 40) {
      // Tall expanded row: a compact elbow leaves the trunk, then a straight
      // vertical rail (`L nodeX,toY`) hugs the lane beside the expanded body.
      assert.match(
        curve.d,
        new RegExp(`L${curve.toX.toFixed(1)},${curve.toY.toFixed(1)}$`),
        "tall forks end with a vertical rail into the node dot",
      );
      const elbowY = numbers[7]!;
      assert.equal(numbers[6], curve.toX, "elbow lands on the node lane");
      assert.equal(numbers[8], curve.toX, "rail stays on the node lane");
      assert.equal(numbers[9], curve.toY, "rail reaches the node dot");
      assert.ok(
        curve.fromY - elbowY >= 24 && curve.fromY - elbowY <= 28,
        "the elbow is a compact 24–28px S-curve",
      );
      assert.ok(elbowY > curve.toY, "the rail has real vertical extent");
      const mid = (curve.fromY + elbowY) / 2;
      assert.equal(numbers[3], mid, "elbow control points stay inside the compact span");
      assert.equal(numbers[5], mid);
      for (const y of [numbers[3], numbers[5]]) {
        assert.ok(y >= curve.toY && y <= curve.fromY, "control points stay inside the span");
      }
    } else {
      const mid = (curve.fromY + curve.toY) / 2;
      assert.equal(numbers[3], mid);
      assert.equal(numbers[5], mid);
      for (const y of [numbers[3], numbers[5]]) {
        assert.ok(y >= curve.toY && y <= curve.fromY, "control points stay inside the span");
      }
    }
  }
  assert.ok(forks >= 1, "expanded layout must still draw at least one fork");

  const branches = laneSegments(rows, assignment).filter((entry) => entry.kind === "branch");
  assert.ok(branches.length >= 1);
  for (const segment of branches) {
    assert.ok(segment.bottom > segment.top, "expanded branch has real height");
    // The lane's oldest/bottom-most node anchors the segment's bottom edge.
    const laneBottom = assignment.nodes
      .filter((node) => node.lane === segment.lane)
      .sort((left, right) => right.row - left.row)[0];
    if (!laneBottom) continue;
    assert.equal(segment.bottom, center(rowById.get(laneBottom.id)!), "branch ends at the bottom node");
  }
  // Same-lane branch segments must not overlap vertically.
  const byLane = new Map<number, typeof branches>();
  for (const segment of branches) {
    const list = byLane.get(segment.lane) ?? [];
    list.push(segment);
    byLane.set(segment.lane, list);
  }
  for (const list of byLane.values()) {
    list.sort((left, right) => left.top - right.top);
    for (let index = 1; index < list.length; index += 1) {
      assert.ok(list[index].top >= list[index - 1].bottom - 1e-6, "branch segments do not overlap");
    }
  }

  const brainY = center(rowById.get("brain")!);
  const merges = assignment.links.filter((link) => link.kind === "merge");
  assert.ok(merges.length >= 1, "a terminal leaf must merge back");
  for (const merge of merges) {
    const curve = mergeCurve(merge, rowById)!;
    assert.ok(curve);
    const row = rowById.get(merge.from)!;
    assert.ok(curve.fromY > curve.toY, "merge rises into the trunk");
    assert.ok(curve.toY >= 0, "merge lands inside the SVG, never clipped above y=0");
    assert.equal(curve.toY, mergeTargetY(row));
  }

  // With the Main session at the very bottom, upward forks never overshoot the
  // row stack: the SVG height is exactly the measured stack.
  const svgHeight = graphSvgHeightWithMerges(rows, assignment);
  assert.equal(svgHeight, rows[rows.length - 1].top + rows[rows.length - 1].height);
  for (const node of assignment.nodes) {
    const fork = forkCurve(node, rowById);
    if (fork) assert.ok(fork.fromY <= svgHeight, "forks stay inside the canvas");
  }
  for (const merge of merges) {
    assert.ok(svgHeight >= mergeCurve(merge, rowById)!.fromY);
  }
});

test("merge curves use the mirrored symmetric S-curve and stay below the top padding", () => {
  const brain = graphNode("brain", 0, { status: "idle", tone: "queued" });
  const leaf = graphNode("leaf", 100, {
    status: "completed",
    tone: "pass",
    finishedAt: 110,
  });
  const assignment = assignGraphLanes([brain, leaf], []);
  const rows: GraphRowMetrics[] = [
    { id: "leaf", top: 0, height: 40 },
    { id: "brain", top: 40, height: 40 },
  ];
  const rowById = new Map(rows.map((row) => [row.id, row]));
  const merge = assignment.links.find((link) => link.kind === "merge");
  assert.ok(merge, "a terminal leaf must merge back");
  const curve = mergeCurve(merge!, rowById);
  assert.ok(curve);
  assert.ok(curve!.fromY > curve!.toY, "merge rises above the leaf");
  assert.equal(curve!.fromY, 20);
  assert.ok(curve!.toY < curve!.fromY, "the curve visibly rises");
  assert.ok(curve!.toY >= 6, "never clipped at the SVG top");
  const [fx, fy, c1x, c1y, c2x, c2y, tx, ty] = curveNumbers(curve!.d);
  assert.equal(fx, curve!.fromX);
  assert.equal(fy, curve!.fromY);
  assert.equal(c1x, fx);
  assert.equal(c2x, tx);
  const mid = (curve!.fromY + curve!.toY) / 2;
  assert.equal(c1y, mid);
  assert.equal(c2y, mid);
  assert.equal(ty, curve!.toY);
  // The merge uses the exact same cubic as the fork helper.
  assert.equal(curve!.d, bezierPath(curve!.fromX, curve!.fromY, curve!.toX, curve!.toY));

  const withMerges = graphSvgHeightWithMerges(rows, assignment);
  assert.equal(withMerges, graphSvgHeight(rows), "exact row stack height");
  assert.ok(withMerges >= curve!.toY);
  // The oldest task's root fork starts at the Main-session dot, inside the rows.
  const fork = forkCurve(assignment.byId.get("leaf")!, rowById)!;
  assert.ok(fork.fromY <= withMerges);
});

test("merge curves rise monotonically with older rows below", () => {
  const brain = graphNode("brain", 0, { status: "idle", tone: "queued" });
  const leaf = graphNode("leaf", 100, { status: "completed", tone: "pass", finishedAt: 110 });
  const tail = graphNode("tail", 300);
  const assignment = assignGraphLanes([brain, leaf, tail], []);
  // Rendered order: newer tail, older leaf, Main session at the bottom.
  const rows: GraphRowMetrics[] = assignment.nodes.map((node, index) => ({
    id: node.id,
    top: index * 40,
    height: 40,
  }));
  const rowById = new Map(rows.map((row) => [row.id, row]));
  const merge = assignment.links.find((link) => link.kind === "merge");
  assert.ok(merge);
  const curve = mergeCurve(merge!, rowById);
  assert.ok(curve);
  assert.equal(rows[rows.length - 1]?.id, "brain", "Main session is the bottom row");
  const sourceY = graphRowCenterY(rowById.get("leaf")!);
  assert.equal(curve!.fromY, sourceY);
  assert.equal(curve!.toY, mergeTargetY(rowById.get("leaf")!));
  assert.ok(curve!.toY < curve!.fromY, "merge is strictly upward");
});

/* ------------------------------------------------------------------ *
 * Frontend session follow rules
 * ------------------------------------------------------------------ */

test("auto-follow never self-locks onto an inferred conversation id", () => {
  let state = { pinnedConversationId: "", displayedConversationId: "" };
  let result = applySessionResponse(state, {
    conversationId: "conv-inferred",
    pinned: false,
  });
  assert.equal(result.pinnedConversationId, "", "inferred ids must not become pins");
  assert.equal(result.displayedConversationId, "conv-inferred");
  assert.equal(conversationRequestId(result.pinnedConversationId), null);

  // The next poll omits the id, so a newer backend session wins cleanly.
  state = {
    pinnedConversationId: result.pinnedConversationId,
    displayedConversationId: result.displayedConversationId,
  };
  result = applySessionResponse(state, {
    conversationId: "conv-newer",
    pinned: false,
  });
  assert.equal(result.displayedConversationId, "conv-newer");
  assert.equal(result.changed, true, "a session change must reset transient UI");
  assert.equal(result.pinnedConversationId, "");

  // An explicit/host response does pin.
  result = applySessionResponse(result, { conversationId: "conv-pinned", pinned: true });
  assert.equal(result.pinnedConversationId, "conv-pinned");
  assert.equal(conversationRequestId(result.pinnedConversationId), "conv-pinned");

  // An auto-follow response after that must not clear the explicit pin.
  result = applySessionResponse(result, { conversationId: "conv-other", pinned: false });
  assert.equal(result.pinnedConversationId, "conv-pinned");
  assert.equal(result.displayedConversationId, "conv-other");
});

test("cached snapshots only hydrate when they match a known pin", () => {
  assert.equal(shouldHydrateCachedSession("", "conv-cached"), false);
  assert.equal(shouldHydrateCachedSession("conv-a", "conv-cached"), false);
  assert.equal(shouldHydrateCachedSession("conv-a", "conv-a"), true);
  assert.equal(shouldHydrateCachedSession("conv-a", null), false);
});

test("session switcher pins an id and unpins back to auto", () => {
  assert.equal(selectedConversationPin("conv-a"), "conv-a");
  assert.equal(selectedConversationPin(null), "");
  assert.equal(selectedConversationPin("   "), "");
  assert.equal(hostConversationIdFromContext({ cascadeId: "conv-cascade" }), "conv-cascade");
  assert.equal(hostConversationIdFromContext({ ui: { sessionId: "conv-session" } }), "conv-session");
  assert.equal(hostConversationIdFromContext({ theme: "dark" }), null);
  assert.equal(hostConversationIdFromContext(null), null);
});

test("session switcher UI, host context and stale-cache guards are wired in the panel", () => {
  const read = (relative: string): string =>
    fs.readFileSync(path.join(process.cwd(), relative), "utf8");

  const main = read("ui/src/main.ts");
  assert.match(main, /applySessionResponse/);
  assert.match(main, /conversationRequestId\(state\.pinnedConversationId\)/);
  assert.match(main, /hostConversationIdFromContext/);
  assert.match(main, /shouldHydrateCachedSession/);
  assert.doesNotMatch(
    main,
    /state\.conversationId\s*=\s*next\.context\.conversationId/,
    "an inferred backend id must never become the polled conversation",
  );
  assert.doesNotMatch(main, /state\.conversationId\s*=/);
  // Auto-follow omits the id and the sticky project filter, and explicitly
  // asks the backend for the globally freshest conversation.
  assert.match(main, /args\.auto_follow = true/);
  assert.match(main, /if \(pin\) \{/);
  assert.doesNotMatch(
    main,
    /if \(state\.activeProject\.projectRoot\) args\.project_root = state\.activeProject\.projectRoot;\s*\n\s*const pin/,
    "auto-follow must not send project_root before deciding the pin",
  );

  const side = read("ui/src/sidePanel.ts");
  assert.match(side, /data-session-title/);
  assert.match(side, /data-session-switcher/);
  assert.match(side, /new SessionSwitcher/);
  assert.match(side, /onSelectConversation/);
  assert.match(side, /data-side-loading/);

  const view = read("ui/src/cockpit/cockpitView.ts");
  assert.match(view, /data-session-auto/);
  assert.match(view, /data-session-id/);
  assert.match(view, /session\.auto/);
  assert.match(view, /session\.recent/);
  assert.match(view, /resetTransient\(\)/);

  // Full ZH/EN parity for the new switcher copy.
  for (const key of [
    "session.switch",
    "session.auto",
    "session.recent",
    "session.none",
    "session.jobCount",
  ]) {
    assert.ok(key in ZH, `missing ZH ${key}`);
    assert.ok(key in EN, `missing EN ${key}`);
  }
  assert.match(ZH["session.auto"], /自动跟随/);
  assert.match(EN["session.auto"], /Follow active session/);
  // Recent-session counts use the Scorecard term "subagents", never "jobs".
  assert.equal(ZH["session.jobCount"], "{n} 个子代理");
  assert.equal(EN["session.jobCount"], "{n} subagents");
  assert.equal(/\bjobs\b/.test(ZH["session.jobCount"]), false);
  assert.equal(/jobs/.test(EN["session.jobCount"]), false);
});

test("MCP host metadata pins the panel conversation through open_side_panel", async () => {
  const { MCPServer } = await import("../src/mcp/server");
  const fixture = setup();
  try {
    const manager = new jobs.JobManager(fixture.state, {
      pluginRoot: fixture.plugins,
      now: () => NOW_SEC,
      env: {},
    });
    const monitor = new ContextMonitor({
      antigravityDir: fixture.antigravity,
      pluginsDir: fixture.plugins,
      stateDir: fixture.state,
      clock: () => new Date(NOW_MS),
    });
    seedJob(fixture, {
      job_id: "meta-job",
      origin_conversation_id: OLD_CONVERSATION,
    });
    const srv = new MCPServer(manager, monitor);

    const hostCall = await srv.handleRequest({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "open_side_panel",
        arguments: { project_root: fixture.project, scope: "session" },
        _meta: { cascadeId: OLD_CONVERSATION },
      },
    });
    const payload = hostCall?.result?.structuredContent as Dict;
    assert.equal(payload.session.conversation_id, OLD_CONVERSATION);
    assert.equal(payload.session.source, "host");
    assert.equal(payload.session.pinned, true);
    assert.ok(
      payload.jobs.some((job: Dict) => job.job_id === "meta-job"),
      "the host-pinned session must scope the jobs",
    );

    // An explicit tool argument outranks host metadata.
    const explicitCall = await srv.handleRequest({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: {
        name: "open_side_panel",
        arguments: {
          project_root: fixture.project,
          scope: "session",
          conversation_id: NEW_CONVERSATION,
        },
        _meta: { cascadeId: OLD_CONVERSATION },
      },
    });
    const explicitPayload = explicitCall?.result?.structuredContent as Dict;
    assert.equal(explicitPayload.session.conversation_id, NEW_CONVERSATION);
    assert.equal(explicitPayload.session.source, "explicit");
    assert.equal(explicitPayload.session.pinned, true);
    assert.equal(explicitPayload.jobs.length, 0);

    // Tool calls (even with an explicit conversation_id) are NOT human prompt
    // activity: they must never write the panel-active tracker. The explicit
    // open pins only the panel that called it.
    const panelPath = path.join(fixture.state, "panel_active_session.json");
    assert.equal(
      fs.existsSync(panelPath),
      false,
      "open_side_panel must not write panel_active_session.json",
    );
  } finally {
    cleanup(fixture.base);
  }
});

/* ------------------------------------------------------------------ *
 * B2: strict cross-project isolation on side-panel reads
 * ------------------------------------------------------------------ */

test("B2 selectPanelActiveSession ignores non-prompt entries and legacy writes", () => {
  // A background/legacy entry (no cause) must never satisfy any selector.
  const legacy: any = {
    latest: { conversation_id: "conv-legacy", project_root: "/work/a", updated_at: 500, source: "hook" },
    by_project: {},
  };
  assert.equal(selectPanelActiveSession(legacy, "/work/a"), null);
  assert.equal(selectPanelActiveSession(legacy, null), null);
  const wrongCause: any = {
    latest: { conversation_id: "conv-other", project_root: "/work/a", updated_at: 500, source: "mcp", cause: "tool_call" },
    by_project: {},
  };
  assert.equal(selectPanelActiveSession(wrongCause, "/work/a"), null);
});

test("B2 selectPanelActiveSession rejects unprojected/foreign latest for a target project", () => {
  // Only genuine human-prompt entries are eligible for the panel selectors.
  const entry = (id: string, root: string | null): any => ({
    conversation_id: id,
    project_root: root,
    updated_at: 100,
    source: "hook",
    cause: "user_prompt",
  });
  const unprojected: any = {
    latest: entry("conv-unprojected", null),
    by_project: { "/work/a": entry("conv-a", "/work/a") },
  };
  assert.equal(selectPanelActiveSession(unprojected, "/work/a")?.conversation_id, "conv-a");
  assert.equal(
    selectPanelActiveSession({ latest: entry("conv-unprojected", null), by_project: {} } as any, "/work/a"),
    null,
    "an unprojected latest must not claim a project-scoped panel",
  );
  const foreign: any = { latest: entry("conv-b", "/work/b"), by_project: {} };
  assert.equal(selectPanelActiveSession(foreign, "/work/a"), null);
  assert.equal(
    selectPanelActiveSession({ latest: entry("conv-unprojected", null), by_project: {} } as any, null)
      ?.conversation_id,
    "conv-unprojected",
    "without a target project the latest global entry is still valid",
  );
});

test("B2 a 0-message Project B conversation cannot hijack Project A's side panel", () => {
  const fixture = setup();
  const projectB = path.join(fixture.base, "project-b");
  try {
    fs.mkdirSync(projectB, { recursive: true });
    // Project A owns a real conversation + job. Project B has a brand-new
    // 0-message brain directory with a future mtime (newest candidate).
    writeTranscript(fixture, OLD_CONVERSATION, [
      plannerStep(0, NOW_MS - 20_000, 10_000, 0),
    ]);
    seedJob(fixture, {
      job_id: "b2-a-job",
      origin_conversation_id: OLD_CONVERSATION,
      project_root: fixture.project,
      project_name: path.basename(fixture.project),
    });
    const bDir = path.join(fixture.antigravity, "brain", NEW_CONVERSATION);
    fs.mkdirSync(bDir, { recursive: true });
    const future = new Date(NOW_MS + 60_000);
    fs.utimesSync(bDir, future, future);
    // Hook in the blank Project B conversation did not know a workspace root.
    recordPanelActiveSession(fixture.state, {
      conversationId: NEW_CONVERSATION,
      projectRoot: null,
      source: "hook",
      now: NOW_SEC + 120,
    });

    const state = cockpit(fixture, { projectRoot: fixture.project });
    assert.equal(state.session.conversation_id, OLD_CONVERSATION);
    assert.notEqual(state.session.conversation_id, NEW_CONVERSATION);
    assert.deepEqual(
      state.dashboard.jobs.map((job: Dict) => job.job_id),
      ["b2-a-job"],
      "Project B's blank session must not leak into Project A",
    );
    assert.ok(
      !state.session.recent_sessions.some(
        (session: Dict) => session.conversation_id === NEW_CONVERSATION,
      ),
      "a foreign unprojected conversation must not be listed",
    );

    // Same blank conversation recorded with an explicit Project B root is also
    // rejected by the project-scoped selector.
    recordPanelActiveSession(fixture.state, {
      conversationId: NEW_CONVERSATION,
      projectRoot: projectB,
      source: "hook",
      now: NOW_SEC + 180,
    });
    const stillA = cockpit(fixture, { projectRoot: fixture.project });
    assert.equal(stillA.session.conversation_id, OLD_CONVERSATION);
    assert.deepEqual(stillA.dashboard.jobs.map((job: Dict) => job.job_id), ["b2-a-job"]);
  } finally {
    cleanup(fixture.base);
  }
});

/* ------------------------------------------------------------------ *
 * B3: auto-follow dashboard refresh ignores a stale wake binding
 * ------------------------------------------------------------------ */

test("B3 dashboard refresh resolves the fresher 0-message panel tracker, not the wake binding", async () => {
  const { MCPServer } = await import("../src/mcp/server");
  const fixture = setup();
  try {
    seedJob(fixture, {
      job_id: "b3-bound-job",
      origin_conversation_id: OLD_CONVERSATION,
      created_at: NOW_SEC - 900,
      finished_at: NOW_SEC - 800,
    });
    // Wake-routing binding points at the old conversation.
    bindConversation(fixture, OLD_CONVERSATION, NOW_SEC - 900);
    // A fresh hook-active 0-message conversation is the real panel session.
    recordPanelActiveSession(fixture.state, {
      conversationId: NEW_CONVERSATION,
      projectRoot: fixture.project,
      source: "hook",
      now: NOW_SEC + 60,
    });
    fs.mkdirSync(path.join(fixture.antigravity, "brain", NEW_CONVERSATION), {
      recursive: true,
    });

    const initial = fixture.manager.getDashboardState({
      scope: "session",
      projectRoot: fixture.project,
    });
    assert.equal(initial.session.conversation_id, NEW_CONVERSATION);
    assert.equal(initial.session.scoped, true);
    assert.equal(initial.jobs.length, 0, "the stale binding's jobs must not leak");
    assert.equal(initial.summary.total, 0);

    const refreshed = fixture.manager.appJobAction({
      action: "refresh",
      surface: "side_panel",
      scope: "session",
      projectRoot: fixture.project,
    });
    const refreshedState = refreshed._structured as Dict;
    assert.equal(refreshedState.session.conversation_id, NEW_CONVERSATION);
    assert.equal(refreshedState.jobs.length, 0);

    const srv = new MCPServer(fixture.manager, fixture.monitor);
    const response = await srv.handleRequest({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "app_get_dashboard_state",
        arguments: { scope: "session", project_root: fixture.project },
      },
    });
    const payload = response?.result?.structuredContent as Dict;
    assert.equal(payload.session.conversation_id, NEW_CONVERSATION);
    assert.equal(payload.jobs.length, 0);
    // Wake routing remains untouched by every dashboard read.
    assert.equal(fixture.manager.boundConversationId(), OLD_CONVERSATION);
  } finally {
    cleanup(fixture.base);
  }
});

/* ------------------------------------------------------------------ *
 * M4: conversation-id validation across args and _meta
 * ------------------------------------------------------------------ */

test("M4 malformed/traversal conversation ids are rejected across args and _meta", async () => {
  const { MCPServer } = await import("../src/mcp/server");
  const fixture = setup();
  try {
    // Valid ids stay valid; traversal/separator/garbage ids never do.
    assert.equal(normalizeConversationId(OLD_CONVERSATION), OLD_CONVERSATION);
    assert.equal(normalizeConversationId("conv-a"), "conv-a");
    assert.equal(normalizeConversationId("  conv-session_42  "), "conv-session_42");
    for (const bad of [
      "../etc/passwd",
      "a/b",
      "a\\b",
      "..",
      ".",
      "%2e%2e",
      "conv id",
      'conv"id',
      "conv\nid",
      "auto",
      "__auto__",
      "",
      null,
      42,
    ]) {
      assert.equal(normalizeConversationId(bad), null, `must reject ${String(bad)}`);
    }

    const manager = new jobs.JobManager(fixture.state, {
      pluginRoot: fixture.plugins,
      now: () => NOW_SEC,
      env: {},
    });
    const monitor = new ContextMonitor({
      antigravityDir: fixture.antigravity,
      pluginsDir: fixture.plugins,
      stateDir: fixture.state,
      clock: () => new Date(NOW_MS),
    });
    seedJob(fixture, {
      job_id: "m4-a-job",
      origin_conversation_id: OLD_CONVERSATION,
    });
    const srv = new MCPServer(manager, monitor);

    const metaCall = await srv.handleRequest({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: {
        name: "open_side_panel",
        arguments: { project_root: fixture.project, scope: "session" },
        _meta: { cascadeId: "../../../etc/passwd" },
      },
    });
    const metaState = metaCall?.result?.structuredContent as Dict;
    assert.notEqual(metaState.session.conversation_id, "../../../etc/passwd");
    assert.equal(metaState.session.pinned, false, "a traversal _meta id must not pin");
    assert.notEqual(metaState.session.source, "host");

    const argCall = await srv.handleRequest({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: {
        name: "open_side_panel",
        arguments: {
          project_root: fixture.project,
          scope: "session",
          conversation_id: "a/../../b",
        },
        _meta: { cascadeId: "../also-bad" },
      },
    });
    const argState = argCall?.result?.structuredContent as Dict;
    assert.notEqual(argState.session.conversation_id, "a/../../b");
    assert.equal(argState.session.pinned, false, "a traversal argument must not pin");

    const panelPath = path.join(fixture.state, "panel_active_session.json");
    if (fs.existsSync(panelPath)) {
      const panel = JSON.parse(fs.readFileSync(panelPath, "utf8"));
      assert.notEqual(panel.latest?.conversation_id, "a/../../b");
      assert.notEqual(panel.latest?.conversation_id, "../../../etc/passwd");
    }
  } finally {
    cleanup(fixture.base);
  }
});
