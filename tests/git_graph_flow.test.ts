// Execution Graph flow contract:
// - Tasks are newest-at-top (Row 0); Main session is the very bottom row and
//   children always sit above every dependency parent.
// - Fork/merge/fan-in S-curves all flow upward (bottom → top), monotonic and
//   with vertical tangents.
// - The inline graph is expanded by default.
// - Per-task relative/absolute timestamps are pure and bilingual.

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import type { CockpitEdge, CockpitNode } from "../ui/src/cockpit/cockpitContract";
import {
  assignGraphLanes,
  crossLaneDependencyPath,
  fanInCurve,
  forkCurve,
  graphRowCenterY,
  graphSvgHeightWithMerges,
  laneSegments,
  mergeCurve,
  mergeTargetY,
  rootForkFromY,
  type GraphRowMetrics,
} from "../ui/src/cockpit/gitGraph";
import {
  buildEdgePaths,
  formatTaskTimestamp,
  formatTaskTimestampTitle,
  taskTimestamp,
} from "../ui/src/cockpit/gitGraphView";

function read(relative: string): string {
  return fs.readFileSync(path.join(process.cwd(), relative), "utf8");
}

function node(
  id: string,
  start: number,
  overrides: Partial<CockpitNode> = {},
): CockpitNode {
  return {
    id,
    title: id,
    subtitle: "",
    vendor: "dsh",
    provider: "deepseek",
    model: "",
    orbState: "completed",
    tone: "pass",
    pill: "done",
    col: 1,
    row: 0,
    jobId: id,
    status: "completed",
    gateStatus: "pass",
    diffStat: "",
    elapsedSec: 5,
    tokens: 0,
    cacheHit: null,
    attemptCount: 1,
    attempts: [],
    activity: "",
    note: "",
    gates: [],
    review: null,
    files: [],
    logTail: [],
    summary: "",
    effectiveCwd: "",
    projectRoot: "",
    attention: { active: false, resolved: false } as CockpitNode["attention"],
    dependsOn: [],
    createdAt: start,
    startedAt: start,
    finishedAt: start + 5,
    endedAt: start + 5,
    batchId: "batch",
    ...overrides,
  } as CockpitNode;
}

function edge(from: string, to: string): CockpitEdge {
  return { from, to, tone: "pass" };
}

function curveNumbers(d: string): number[] {
  return (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
}

function sampleMonotonic(
  fromY: number,
  c1y: number,
  c2y: number,
  toY: number,
  upward: boolean,
): void {
  let previous = fromY;
  for (let step = 0; step <= 24; step += 1) {
    const t = step / 24;
    const one = 1 - t;
    const y =
      one ** 3 * fromY +
      3 * one ** 2 * t * c1y +
      3 * one * t ** 2 * c2y +
      t ** 3 * toY;
    if (upward) {
      assert.ok(y <= previous + 1e-9, "curve never hooks back downward");
    } else {
      assert.ok(y + 1e-9 >= previous, "curve never hooks back upward");
    }
    previous = y;
  }
}

test("Execution Graph is expanded by default, including session transitions", () => {
  const view = read("ui/src/cockpit/cockpitView.ts");
  assert.match(view, /private graphOpen = true;/);
  assert.match(view, /data-graph-accordion-toggle aria-expanded="true"/);
  assert.match(view, /data-graph-accordion-chevron aria-hidden="true">▴/);
  // A conversation switch restores the expanded default rather than collapsing.
  assert.match(
    view,
    /if \(sessionChanged\) \{[\s\S]*?this\.graphOpen = true;[\s\S]*?this\.graph\?\.resetTransient\(\);/,
  );
  assert.match(
    view,
    /resetTransient\(\): void \{[\s\S]*?this\.graphOpen = true;/,
  );
  const graphView = read("ui/src/cockpit/gitGraphView.ts");
  assert.match(
    graphView,
    /class="gi-graph-time mono" title="\$\{escapeHtml\(timestampTitle\)\}"/,
    "the task timestamp carries the exact local datetime in its tooltip",
  );
  const css = read("ui/src/cockpit/cockpit.css");
  // Flex-wrap meta line: every pill/time is an in-flow item that wraps instead
  // of overlapping at 320–360px.
  assert.match(
    css,
    /\.gi-graph-row-head \{[\s\S]*?display: flex;[\s\S]*?flex-wrap: wrap;[\s\S]*?align-items: center;[\s\S]*?gap: 4px 6px;/,
  );
  assert.match(
    css,
    /\.gi-graph-meta \{[\s\S]*?display: flex;[\s\S]*?flex-wrap: wrap;[\s\S]*?gap: 4px 6px;/,
  );
  assert.match(
    css,
    /\.gi-graph-meta > \* \{[\s\S]*?flex-shrink: 0;[\s\S]*?white-space: nowrap;/,
  );
  assert.match(
    css,
    /\.gi-graph-time \{[\s\S]*?flex-shrink: 0;[\s\S]*?white-space: nowrap;/,
  );
  assert.equal(
    /\.gi-graph-time \{[^}]*position: absolute/.test(css),
    false,
    "the timestamp is never positioned over a status pill",
  );
  assert.match(css, /@media \(max-width: 520px\)[\s\S]*?\.gi-graph-time/);
});

test("Main session is the very bottom row and task rows are newest-at-top", () => {
  const brain = node("brain", 0, {
    status: "idle",
    tone: "queued",
    orbState: "queued",
  });
  const old = node("old", 10);
  const middle = node("middle", 50);
  const newest = node("newest", 100);
  const assignment = assignGraphLanes([brain, old, middle, newest], []);
  assert.deepEqual(
    assignment.nodes.map((entry) => entry.id),
    ["newest", "middle", "old", "brain"],
    "rows render newest → oldest → Main session",
  );
  assert.equal(assignment.byId.get("newest")?.row, 0);
  assert.equal(assignment.byId.get("brain")?.row, 3, "brain is the final row");
  assert.equal(
    assignment.byId.get("brain")?.row,
    assignment.nodes.length - 1,
    "Main session is at rows.length - 1",
  );
});

test("a child always renders above its dependency parent", () => {
  const brain = node("brain", 0, {
    status: "idle",
    tone: "queued",
    orbState: "queued",
  });
  const parent = node("parent", 10);
  const child = node("child", 20, { dependsOn: ["parent"] });
  const independent = node("independent", 30);
  const assignment = assignGraphLanes(
    [brain, parent, child, independent],
    [edge("parent", "child")],
  );
  const rows = assignment.nodes.map((entry) => entry.id);
  assert.equal(rows[rows.length - 1], "brain", "Main session sits at the bottom");
  assert.ok(rows.indexOf("child") < rows.indexOf("parent"));
  // Newest independent work still sits above older rows.
  assert.ok(rows.indexOf("independent") < rows.indexOf("child"));
});

test("fork curves rise bottom→top with vertical tangents and zero U-sag", () => {
  const brain = node("brain", 0, {
    status: "idle",
    tone: "queued",
    orbState: "queued",
  });
  const root = node("root", 100);
  const assignment = assignGraphLanes([brain, root], []);
  // Brain is the bottom row; the single task is Row 0 above it.
  const rows: GraphRowMetrics[] = [
    { id: "root", top: 0, height: 40 },
    { id: "brain", top: 40, height: 40 },
  ];
  const rowById = new Map(rows.map((row) => [row.id, row]));
  const curve = forkCurve(assignment.byId.get("root")!, rowById)!;
  assert.ok(curve);
  assert.ok(curve.fromY > curve.toY, "fork leaves the trunk below the node");
  assert.equal(curve.toY, graphRowCenterY(rows[0]!));
  // The oldest task forks from the Main-session dot or just above it.
  const brainY = graphRowCenterY(rows[1]!);
  assert.equal(curve.fromY, Math.min(brainY, curve.toY + 22));
  assert.ok(curve.fromY <= brainY, "fork never dangles below Main session");
  assert.ok(curve.fromY > curve.toY, "fork still curves strictly upward");
  const [fx, fy, c1x, c1y, c2x, c2y, tx, ty] = curveNumbers(curve.d);
  assert.equal(fx, curve.fromX);
  assert.equal(fy, curve.fromY);
  assert.equal(c1x, curve.fromX, "vertical tangent at the trunk");
  assert.equal(c2x, curve.toX, "vertical tangent at the node");
  assert.equal(tx, curve.toX);
  assert.equal(ty, curve.toY);
  const mid = (curve.fromY + curve.toY) / 2;
  assert.equal(c1y, mid);
  assert.equal(c2y, mid);
  for (const y of [c1y, c2y]) {
    assert.ok(y >= curve.toY && y <= curve.fromY, "control points stay inside [toY, fromY]");
  }
  sampleMonotonic(curve.fromY, c1y, c2y, curve.toY, true);
});

test("settled merge curves rise from the newest task into the trunk", () => {
  const brain = node("brain", 0, {
    status: "idle",
    tone: "queued",
    orbState: "queued",
  });
  const leaf = node("leaf", 100);
  const assignment = assignGraphLanes([brain, leaf], []);
  const rows: GraphRowMetrics[] = [
    { id: "leaf", top: 0, height: 40 },
    { id: "brain", top: 40, height: 40 },
  ];
  const rowById = new Map(rows.map((row) => [row.id, row]));
  const merge = assignment.links.find((link) => link.kind === "merge");
  assert.ok(merge);
  const curve = mergeCurve(merge!, rowById)!;
  assert.ok(curve.fromY > curve.toY, "merge is strictly upward");
  assert.ok(curve.toY >= 0, "never clipped above the SVG top");
  assert.ok(curve.toY < curve.fromY, "target is above the source dot");
  assert.equal(curve.toY, Math.max(6, curve.fromY - 22));
  const numbers = curveNumbers(curve.d);
  assert.equal(numbers[3], (curve.fromY + curve.toY) / 2);
  assert.equal(numbers[5], (curve.fromY + curve.toY) / 2);
  sampleMonotonic(curve.fromY, numbers[3]!, numbers[5]!, curve.toY, true);
});

test("multi-parent fan-in curves rise into the newer child with distinct lanes/colors", () => {
  const brain = node("brain", 0, {
    status: "idle",
    tone: "queued",
    orbState: "queued",
  });
  const a = node("a", 10);
  const b = node("b", 20);
  const join = node("join", 30, { dependsOn: ["a", "b"] });
  const tail = node("tail", 40, { dependsOn: ["join"] });
  const assignment = assignGraphLanes(
    [brain, a, b, join, tail],
    [edge("a", "join"), edge("b", "join"), edge("join", "tail")],
  );
  const joinNode = assignment.byId.get("join")!;
  assert.equal(joinNode.fanIn, true);
  assert.ok(![assignment.byId.get("a")!.lane, assignment.byId.get("b")!.lane].includes(joinNode.lane));
  const rows: GraphRowMetrics[] = assignment.nodes.map((entry, index) => ({
    id: entry.id,
    top: index * 40,
    height: 40,
  }));
  const rowById = new Map(rows.map((row) => [row.id, row]));
  const incoming = assignment.links.filter(
    (link) => link.to === "join" && link.kind !== "merge",
  );
  assert.equal(incoming.length, 2);
  for (const link of incoming) {
    const curve = fanInCurve(link, rowById)!;
    assert.ok(curve, `missing fan-in curve from ${link.from}`);
    assert.ok(curve.fromY > curve.toY, "fan-in flows upward into the newer child");
    assert.equal(curve.toY, graphRowCenterY(rowById.get("join")!));
    assert.equal(
      curve.d,
      crossLaneDependencyPath(
        curve.fromX,
        curve.fromY,
        curve.toX,
        curve.toY,
        link.fromRow,
        link.toRow,
      ),
      "the view and the pure curve helper share one route formula",
    );
    if (Math.abs(link.toRow - link.fromRow) >= 2) {
      // Multi-row: vertical rail on the parent lane, then a short elbow. The
      // final bezier is the last 6 numbers and stays strictly monotonic.
      const rail = /^M[\d.]+,([\d.]+) L[\d.]+,([\d.]+) C/.exec(curve.d);
      assert.ok(rail, "multi-row fan-in uses rail-and-elbow routing");
      const railEnd = Number(rail![2]);
      assert.equal(Number(rail![1]), curve.fromY);
      assert.ok(railEnd > curve.toY && railEnd < curve.fromY);
      const numbers = curveNumbers(curve.d);
      const [c1x, c1y, c2x, c2y, tx, ty] = numbers.slice(-6);
      assert.equal(c1x, curve.fromX, "vertical tangent leaves the rail");
      assert.equal(c2x, curve.toX, "vertical tangent lands on the join dot");
      assert.equal(tx, curve.toX);
      assert.equal(ty, curve.toY);
      sampleMonotonic(railEnd, c1y!, c2y!, curve.toY, true);
    } else {
      const numbers = curveNumbers(curve.d);
      assert.equal(numbers[3], (curve.fromY + curve.toY) / 2);
      assert.equal(numbers[5], (curve.fromY + curve.toY) / 2);
      sampleMonotonic(curve.fromY, numbers[3]!, numbers[5]!, curve.toY, true);
    }
  }
});

test("edge rendering never emits a duplicate line and covers bottom fork overshoot", () => {
  const brain = node("brain", 0, {
    status: "idle",
    tone: "queued",
    orbState: "queued",
  });
  const a = node("a", 10);
  const b = node("b", 20);
  const join = node("join", 30, { dependsOn: ["a", "b"] });
  const tail = node("tail", 40, { dependsOn: ["join"] });
  const assignment = assignGraphLanes(
    [brain, a, b, join, tail],
    [edge("a", "join"), edge("b", "join"), edge("join", "tail")],
  );
  const rows: GraphRowMetrics[] = assignment.nodes.map((entry, index) => ({
    id: entry.id,
    top: index * 40,
    height: 40,
  }));
  const laneColor = (lane: number): string => (lane === 0 ? "#60a5fa" : "#38bdf8");
  const parts = buildEdgePaths(assignment, rows, laneColor);
  const paths = parts
    .filter((part) => part.startsWith("<path"))
    .map((part) => /d="([^"]+)"/.exec(part)?.[1] ?? "");
  assert.equal(new Set(paths).size, paths.length, "no duplicate path geometry");

  // Logical dependency edges are deduped as well (merge stubs are anchored on
  // their own node, so they are intentionally `from === to`).
  const logical = assignment.links
    .filter((link) => link.kind !== "merge")
    .map((link) => `${link.from}\u0000${link.to}`);
  assert.equal(new Set(logical).size, logical.length);

  const rowById = new Map(rows.map((row) => [row.id, row]));
  const height = graphSvgHeightWithMerges(rows, assignment);
  const lastRow = rows[rows.length - 1]!;
  assert.equal(
    height,
    lastRow.top + lastRow.height,
    "exact row stack height: no wasted space below the Main session",
  );
  for (const entry of assignment.nodes) {
    const curve = forkCurve(entry, rowById);
    if (curve) {
      assert.ok(curve.fromY <= height, "forks stay inside the canvas");
    }
  }
  for (const link of assignment.links) {
    if (link.kind !== "merge") continue;
    const curve = mergeCurve(link, rowById);
    if (curve) {
      assert.ok(curve.toY >= 0, "merge landings are never clipped");
      assert.ok(curve.toY < curve.fromY);
    }
  }
});

test("formatTaskTimestamp is bilingual and switches to a compact local date", () => {
  const now = 1_700_000_000;
  assert.equal(formatTaskTimestamp(now - 30, now, "zh"), "刚刚");
  assert.equal(formatTaskTimestamp(now - 30, now, "en"), "just now");
  assert.equal(formatTaskTimestamp(now - 5 * 60, now, "zh"), "5分钟前");
  assert.equal(formatTaskTimestamp(now - 5 * 60, now, "en"), "5m ago");
  assert.equal(formatTaskTimestamp(now - 59 * 60, now, "en"), "59m ago");
  assert.equal(formatTaskTimestamp(now - 3 * 3600, now, "zh"), "3小时前");
  assert.equal(formatTaskTimestamp(now - 3 * 3600, now, "en"), "3h ago");

  const sameYear = new Date(2024, 0, 15, 9, 5, 0);
  const sameYearNow = new Date(2024, 5, 1, 12, 0, 0);
  assert.equal(
    formatTaskTimestamp(sameYear.getTime() / 1000, sameYearNow.getTime() / 1000, "zh"),
    "01-15 09:05",
  );
  assert.equal(
    formatTaskTimestamp(sameYear.getTime() / 1000, sameYearNow.getTime() / 1000, "en"),
    "01-15 09:05",
  );
  assert.equal(formatTaskTimestampTitle(sameYear.getTime() / 1000), "2024-01-15 09:05:00");

  const previousYear = new Date(2023, 11, 31, 23, 59, 0);
  const newYear = new Date(2024, 0, 2, 0, 1, 0);
  assert.equal(
    formatTaskTimestamp(previousYear.getTime() / 1000, newYear.getTime() / 1000, "en"),
    "2023-12-31 23:59",
  );
  assert.equal(formatTaskTimestamp(0, now, "en"), "");
});

test("taskTimestamp prefers ended_at for settled work and started_at while live", () => {
  const settled = node("settled", 100, {
    startedAt: 110,
    endedAt: 140,
    finishedAt: 130,
  });
  assert.equal(taskTimestamp(settled), 140);
  const live = node("live", 100, {
    status: "running",
    tone: "run",
    startedAt: 120,
    endedAt: 999,
    finishedAt: 999,
  });
  assert.equal(taskTimestamp(live), 120);
});

/* ------------------------------------------------------------------ *
 * Main session at the VERY BOTTOM (oldest origin root)
 *
 * Newest-at-top flow means the trunk dot is the final row and every task
 * grows upward from it. These regressions pin the exact row indices and the
 * clamp rules that keep the graph from dangling/clipping.
 * ------------------------------------------------------------------ */

test("Main session is the bottom row (rowIndex === taskCount) and tasks grow upward", () => {
  const brain = node("brain", 0, {
    status: "idle",
    tone: "queued",
    orbState: "queued",
  });
  // root → a → b, plus a newer independent task; all completed.
  const root = node("root", 10);
  const a = node("a", 20, { dependsOn: ["root"] });
  const b = node("b", 30, { dependsOn: ["a"] });
  const newest = node("newest", 40);
  const assignment = assignGraphLanes(
    [brain, root, a, b, newest],
    [edge("root", "a"), edge("a", "b")],
  );
  const taskCount = assignment.nodes.length - 1;
  const brainNode = assignment.byId.get("brain")!;
  assert.equal(taskCount, 4);
  assert.equal(brainNode.row, taskCount, "Main session rowIndex === taskCount");
  assert.equal(
    assignment.nodes[assignment.nodes.length - 1]?.id,
    "brain",
    "DOM row order ends with the Main session",
  );
  assert.equal(assignment.byId.get("newest")?.row, 0, "newest task is Row 0");
  // Children always sit above (smaller row index than) their parents.
  assert.ok(assignment.byId.get("a")!.row < assignment.byId.get("root")!.row);
  assert.ok(assignment.byId.get("b")!.row < assignment.byId.get("a")!.row);
  // Every task row is strictly above the brain row.
  for (const entry of assignment.nodes) {
    if (entry.id === "brain") continue;
    assert.ok(entry.row < brainNode.row);
  }

  // Rendered metrics: Main session is the last measured row.
  const rows: GraphRowMetrics[] = assignment.nodes.map((entry, index) => ({
    id: entry.id,
    top: index * 40,
    height: 40,
  }));
  const rowById = new Map(rows.map((row) => [row.id, row]));
  const brainRow = rowById.get("brain")!;
  const brainY = graphRowCenterY(brainRow);
  assert.equal(rows[rows.length - 1]?.id, "brain");

  // Root forks originate at or above brainY and curve upward.
  for (const entry of assignment.nodes) {
    const curve = forkCurve(entry, rowById);
    if (!curve) continue;
    assert.ok(curve.fromY <= brainY, `fork for ${entry.id} never dangles below brainY`);
    assert.ok(curve.fromY > curve.toY, `fork for ${entry.id} curves upward`);
  }

  // Completed merges curve upward-left and never clip above the canvas.
  const merges = assignment.links.filter((link) => link.kind === "merge");
  assert.ok(merges.length >= 1);
  for (const link of merges) {
    const curve = mergeCurve(link, rowById)!;
    assert.ok(curve.toY < curve.fromY, "merge target is above the source dot");
    assert.ok(curve.toY >= 0, "merge target never clips at y < 0");
    assert.equal(curve.toX, 18, "merge lands on the purple trunk");
  }

  // Trunk starts exactly at brainY and rises upward only.
  const trunk = laneSegments(rows, assignment).filter((seg) => seg.kind === "trunk");
  assert.equal(trunk.length, 1);
  assert.equal(trunk[0]?.bottom, brainY, "purple trunk stops at the Main-session dot");
  assert.ok((trunk[0]?.top ?? 0) <= brainY);

  // Exact SVG height: the row stack, with zero wasted space below the brain.
  const height = graphSvgHeightWithMerges(rows, assignment);
  assert.equal(height, brainRow.top + brainRow.height);
});

test("the oldest task just above Main session forks from brainY (never below)", () => {
  const brain = node("brain", 0, { status: "idle", tone: "queued", orbState: "queued" });
  const oldest = node("oldest", 10);
  const assignment = assignGraphLanes([brain, oldest], []);
  // Brain is at the bottom; `oldest` is directly above it.
  const rows: GraphRowMetrics[] = [
    { id: "oldest", top: 0, height: 40 },
    { id: "brain", top: 40, height: 40 },
  ];
  const rowById = new Map(rows.map((row) => [row.id, row]));
  const brainY = graphRowCenterY(rowById.get("brain")!);
  const curve = forkCurve(assignment.byId.get("oldest")!, rowById)!;
  assert.ok(curve.fromY <= brainY, "fork originates at or just above brainY");
  assert.equal(curve.fromY, rootForkFromY(rowById.get("oldest")!, rowById));
  assert.ok(curve.fromY > curve.toY, "and still curves upward-right");
  assert.ok(brainY - curve.fromY <= 22, "never dangles below the Main-session dot");
  assert.ok(curve.fromY > curve.toY, "and still curves upward-right");
});

test("a Row 0 merge is clamped to the top padding instead of clipping", () => {
  // The newest task is a settled leaf at Row 0 with a compact row height.
  const row: GraphRowMetrics = { id: "leaf", top: 0, height: 24 };
  const brain: GraphRowMetrics = { id: "brain", top: 240, height: 24 };
  const target = mergeTargetY(row, brain);
  assert.ok(target >= 6, "merge lands below the SVG top edge");
  assert.ok(target < graphRowCenterY(row), "merge still rises above the dot");
  const curve = mergeCurve(
    {
      from: "leaf",
      to: "leaf",
      fromRow: 0,
      toRow: 0,
      fromLane: 2,
      toLane: 0,
      kind: "merge",
    },
    new Map([
      ["leaf", row],
      ["brain", brain],
    ]),
  )!;
  assert.equal(curve.toY, target);
  assert.ok(curve.toY >= 0);

  // The purple trunk reaches up to that topmost merge landing (not just Row 0's
  // center), so the merge visibly reconnects with the spine.
  const brainNode = node("brain", 0, {
    status: "idle",
    tone: "queued",
    orbState: "queued",
  });
  const leaf = node("leaf", 100);
  const assignment = assignGraphLanes([brainNode, leaf], []);
  const rows: GraphRowMetrics[] = [
    { id: "leaf", top: 0, height: 40 },
    { id: "brain", top: 40, height: 40 },
  ];
  const trunk = laneSegments(rows, assignment).filter((seg) => seg.kind === "trunk");
  assert.equal(trunk.length, 1);
  const leafMerge = assignment.links.find(
    (link) => link.kind === "merge" && link.from === "leaf",
  );
  assert.ok(leafMerge, "the Row 0 leaf must merge back");
  const landing = mergeTargetY(rows[0]!, rows[1]!);
  assert.equal(landing, 6);
  assert.equal(trunk[0]?.top, landing, "trunk reaches the merge landing on lane 0");
  assert.equal(trunk[0]?.bottom, graphRowCenterY(rows[1]!), "trunk stops at brainY");
});

test("only Main session: row 0, finite height, in-bounds trunk and no negative coords", () => {
  const brain = node("brain", 0, {
    status: "idle",
    tone: "queued",
    orbState: "queued",
  });
  const assignment = assignGraphLanes([brain], []);
  assert.equal(assignment.nodes.length, 1);
  assert.equal(assignment.byId.get("brain")?.row, 0, "solo Main session is row 0");
  const rows: GraphRowMetrics[] = [{ id: "brain", top: 0, height: 40 }];
  const height = graphSvgHeightWithMerges(rows, assignment);
  assert.ok(Number.isFinite(height), "SVG height is finite");
  assert.ok(height > 0, "SVG height is positive");

  const trunk = laneSegments(rows, assignment).find((seg) => seg.kind === "trunk");
  assert.ok(trunk, "the purple trunk still exists");
  assert.ok(Number.isFinite(trunk!.top) && Number.isFinite(trunk!.bottom));
  assert.ok(trunk!.top >= 0 && trunk!.bottom >= 0, "trunk stays non-negative");
  assert.ok(trunk!.top <= trunk!.bottom);
  assert.ok(trunk!.bottom <= height, "trunk is inside the SVG bounds");

  const svg = buildEdgePaths(assignment, rows, () => "#60a5fa").join("");
  assert.equal(/NaN|undefined/.test(svg), false, "no non-finite coordinates");
  const coords = [...svg.matchAll(/(?:x1|y1|x2|y2|cx|cy)="([^"]+)"/g)]
    .map((match) => Number(match[1]))
    .filter((value) => Number.isFinite(value));
  for (const value of coords) {
    assert.ok(value >= 0, `coordinate ${value} must not be negative`);
  }
  for (const match of svg.matchAll(/d="([^"]+)"/g)) {
    for (const number of (match[1] ?? "").match(/-?\d+(?:\.\d+)?/g) ?? []) {
      assert.ok(Number(number) >= 0, `path coordinate ${number} must not be negative`);
    }
  }
});
