// Git Graph DAG hygiene:
// 1. Transitive reduction drops a redundant A → C shortcut when A → B → C.
// 2. Two independent parents fan into a dedicated lane + fresh lineage color,
//    with identical symmetric descending S-curves from both parents.

import { test } from "node:test";
import assert from "node:assert/strict";

import type { CockpitEdge, CockpitNode } from "../ui/src/cockpit/cockpitContract";
import {
  assignGraphLanes,
  bezierPath,
  branchColor,
  crossLaneDependencyPath,
  fanInCurve,
  forkCurve,
  graphRowCenterY,
  GRAPH_BRANCH_COLORS,
  laneX,
  reduceTransitiveDependencies,
  type GraphRowMetrics,
} from "../ui/src/cockpit/gitGraph";
import { buildEdgePaths } from "../ui/src/cockpit/gitGraphView";

function node(id: string, start: number, dependsOn: string[] = []): CockpitNode {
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
    attention: { active: false, resolved: false },
    dependsOn,
    createdAt: start,
    startedAt: start,
    finishedAt: start + 5,
    endedAt: start + 5,
    batchId: "batch",
  } as unknown as CockpitNode;
}

function edge(from: string, to: string): CockpitEdge {
  return { from, to, tone: "pass" };
}

function linkIds(
  assignment: ReturnType<typeof assignGraphLanes>,
): Set<string> {
  return new Set(assignment.links.map((link) => `${link.from}->${link.to}`));
}

test("transitive reduction removes the redundant A → C shortcut in A → B → C", () => {
  const nodes = [
    node("A", 0),
    node("B", 10, ["A"]),
    node("C", 20, ["A", "B"]),
  ];
  const edges = [edge("A", "B"), edge("B", "C"), edge("A", "C")];
  const assignment = assignGraphLanes(nodes, edges);
  const links = linkIds(assignment);
  assert.ok(links.has("A->B"));
  assert.ok(links.has("B->C"));
  assert.equal(links.has("A->C"), false, "A → C is redundant while A → B → C exists");
  const incoming = assignment.links.filter(
    (link) => link.to === "C" && link.kind !== "merge",
  );
  assert.equal(incoming.length, 1);
  assert.equal(incoming[0]?.from, "B");
});

test("transitive reduction is cycle-safe and keeps mutual edges", () => {
  const reduced = reduceTransitiveDependencies(
    new Map([
      ["A", ["B"]],
      ["B", ["A"]],
      ["C", ["A", "B"]],
    ]),
  );
  assert.deepEqual(reduced.get("A"), ["B"]);
  assert.deepEqual(reduced.get("B"), ["A"]);
  assert.equal(reduced.get("C")?.length, 2, "a mutual cycle is never pruned away");

  const assignment = assignGraphLanes(
    [node("A", 0, ["B"]), node("B", 10, ["A"]), node("C", 20, ["A", "B"])],
    [edge("B", "A"), edge("A", "B"), edge("A", "C"), edge("B", "C")],
  );
  assert.ok(assignment.nodes.length >= 3, "cyclic payloads still render deterministically");
});

test("true fan-in gets a dedicated lane and fresh color, with adjacent and multi-row routing", () => {
  // A and B are independent roots; C joins both, D continues C.
  const nodes = [
    node("A", 0),
    node("B", 10),
    node("C", 20, ["A", "B"]),
    node("D", 30, ["C"]),
  ];
  const edges = [edge("A", "C"), edge("B", "C"), edge("C", "D")];
  const assignment = assignGraphLanes(nodes, edges);
  const a = assignment.byId.get("A")!;
  const b = assignment.byId.get("B")!;
  const c = assignment.byId.get("C")!;

  assert.notEqual(a.lane, b.lane, "independent roots must start on separate lanes");
  assert.equal(c.fanIn, true);
  assert.ok(c.lane >= 1, "join node must stay on a branch lane, not the trunk");
  assert.notEqual(c.lane, a.lane, "join must not inherit A's lane");
  assert.notEqual(c.lane, b.lane, "join must not inherit B's lane");
  assert.ok(c.lane <= 4, "join prefers lanes 1..4");

  assert.notEqual(c.colorIndex, a.colorIndex, "join must not inherit A's color");
  assert.notEqual(c.colorIndex, b.colorIndex, "join must not inherit B's color");
  assert.equal(new Set([a.colorIndex, b.colorIndex, c.colorIndex]).size, 3);

  const links = linkIds(assignment);
  assert.ok(links.has("A->C"));
  assert.ok(links.has("B->C"));
  // Parents whose only visible child is the join must not also draw a
  // merge-back stub; their lane converges through the join curve instead.
  assert.equal(links.has("A->A"), false);
  assert.equal(links.has("B->B"), false);

  const rows: GraphRowMetrics[] = [
    { id: "A", top: 0, height: 40 },
    { id: "B", top: 40, height: 40 },
    { id: "C", top: 80, height: 40 },
    { id: "D", top: 120, height: 40 },
  ];
  const rowById = new Map(rows.map((row) => [row.id, row]));
  const aLink = assignment.links.find(
    (link) => link.from === "A" && link.to === "C",
  )!;
  const bLink = assignment.links.find(
    (link) => link.from === "B" && link.to === "C",
  )!;
  const aCurve = fanInCurve(aLink, rowById)!;
  const bCurve = fanInCurve(bLink, rowById)!;
  const targetY = graphRowCenterY(rowById.get("C")!);
  const targetX = laneX(c.lane);

  for (const curve of [aCurve, bCurve]) {
    assert.equal(curve.toX, targetX, "both wires land on the join lane");
    assert.equal(curve.toY, targetY, "both wires land on the join dot");
    assert.ok(curve.toY > curve.fromY, "the curve descends monotonically");
  }
  // B → C is adjacent: the compact symmetric bezier is still exact.
  assert.equal(
    bCurve.d,
    bezierPath(bCurve.fromX, bCurve.fromY, bCurve.toX, bCurve.toY),
  );
  const adjacentMid = (bCurve.fromY + bCurve.toY) / 2;
  assert.match(bCurve.d, new RegExp(`C[0-9.]+,${adjacentMid.toFixed(1)}`));

  // A → C spans two rows: it rides A's own lane first, then elbows into C.
  assert.equal(
    aCurve.d,
    crossLaneDependencyPath(
      aCurve.fromX,
      aCurve.fromY,
      aCurve.toX,
      aCurve.toY,
      aLink.fromRow,
      aLink.toRow,
    ),
  );
  const rail = /^M([\d.]+),([\d.]+) L([\d.]+),([\d.]+) C/.exec(aCurve.d);
  assert.ok(rail, `multi-row wire must start with a vertical rail: ${aCurve.d}`);
  assert.equal(Number(rail![1]), aCurve.fromX, "rail starts on A's lane");
  assert.equal(Number(rail![2]), aCurve.fromY, "rail starts at A's dot");
  assert.equal(Number(rail![3]), aCurve.fromX, "rail stays on A's lane");
  const elbowY = Number(rail![4]);
  // Downward flow: the rail stops short of C, then elbows across into its dot.
  assert.ok(elbowY > aCurve.fromY && elbowY < aCurve.toY, "elbow sits just above C");
  assert.ok(aCurve.toY - elbowY <= 34, "the final elbow stays inside one row");
  assert.ok(elbowY > graphRowCenterY(rowById.get("B")!), "the rail is past B's row");
  assert.notEqual(aCurve.fromX, bCurve.fromX);
  assert.notEqual(aCurve.fromY, bCurve.fromY);
});

test("a >6-parent fan-in join is deterministic and distinct from every parent color", () => {
  const parentIds = ["A", "B", "C", "D", "E", "F", "G"];
  const nodes = parentIds.map((id, index) => node(id, index * 10));
  nodes.push(node("J", 100, parentIds));
  const edges = parentIds.map((id) => edge(id, "J"));

  const assignment = assignGraphLanes(nodes, edges);
  const join = assignment.byId.get("J")!;
  assert.equal(join.fanIn, true);
  assert.equal(join.parentIds.length, 7);

  const parentColors = new Set(
    join.parentIds.map((id) => branchColor(assignment.byId.get(id)!.colorIndex)),
  );
  assert.equal(
    parentColors.size,
    GRAPH_BRANCH_COLORS.length,
    "the seven roots must collectively occupy all six base colors",
  );
  assert.ok(
    typeof join.color === "string" && join.color.length > 0,
    "an exhausted base palette must yield an explicit generated join color",
  );
  assert.equal(
    parentColors.has(join.color as string),
    false,
    "the join color must differ from ALL immediate parent colors",
  );

  // Deterministic: identical input yields an identical join color/lane.
  const second = assignGraphLanes(nodes, edges);
  assert.equal(second.byId.get("J")!.colorIndex, join.colorIndex);
  assert.equal(second.byId.get("J")!.lane, join.lane);
  assert.equal(second.byId.get("J")!.color, join.color);
});

/* ------------------------------------------------------------------ *
 * Diamond fan-in (root → [audio, remotion] → align): exactly ONE path
 * per parent. A fork curve and a fan-in curve used to overlap.
 * ------------------------------------------------------------------ */

test("diamond fan-in draws exactly one converging edge per parent (no duplicates)", () => {
  // The exact reported topology. `brain` is the synthetic trunk row.
  const nodes = [
    { ...node("brain", -1), status: "idle", tone: "queued" as const },
    node("root", 0),
    node("audio", 10),
    node("remotion", 20),
    node("align", 30, ["audio", "remotion"]),
  ];
  const edges = [
    edge("brain", "root"),
    edge("root", "audio"),
    edge("root", "remotion"),
    edge("audio", "align"),
    edge("remotion", "align"),
  ];
  const assignment = assignGraphLanes(nodes, edges);
  const align = assignment.byId.get("align")!;
  const audio = assignment.byId.get("audio")!;
  const remotion = assignment.byId.get("remotion")!;

  assert.equal(align.fanIn, true, "align is a true fan-in join");
  assert.notEqual(align.lane, audio.lane, "the join lane differs from audio");
  assert.notEqual(align.lane, remotion.lane, "the join lane differs from remotion");
  assert.notEqual(align.colorIndex, audio.colorIndex, "the join color differs from audio");
  assert.notEqual(align.colorIndex, remotion.colorIndex, "the join color differs from remotion");

  const rows: GraphRowMetrics[] = nodes.map((entry, index) => ({
    id: entry.id,
    top: index * 40,
    height: 40,
  }));
  const rowById = new Map(rows.map((row) => [row.id, row]));

  // Every parent → align link must produce exactly one curve, and no fork may
  // be drawn into the join node at all.
  const linksIntoAlign = assignment.links.filter(
    (link) => link.to === "align" && link.kind !== "merge",
  );
  assert.deepEqual(
    linksIntoAlign.map((link) => link.from).sort(),
    ["audio", "remotion"],
    "one logical edge per independent parent",
  );
  const curves = linksIntoAlign.map((link) => fanInCurve(link, rowById));
  assert.ok(curves.every((curve) => curve !== null));
  assert.equal(new Set(curves.map((curve) => curve!.d)).size, 1 + 1, "each curve is a distinct path");

  const svg = buildEdgePaths(assignment, rows, (_lane, colorIndex) =>
    branchColor(colorIndex ?? 0),
  ).join("");
  // Count the geometry drawn into the align dot: exactly two converging curves.
  const alignPaths = [...svg.matchAll(/<path class="gi-lane-link is-[a-z]+" d="([^"]+)"/g)]
    .map((match) => match[1] as string)
    .filter((d) => d.endsWith(`,${(graphRowCenterY(rowById.get("align")!)).toFixed(1)}`));
  assert.equal(
    alignPaths.length,
    2,
    `expected exactly 2 converging curves into align, got ${alignPaths.length}`,
  );
  assert.equal(new Set(alignPaths).size, 2, "the two curves are distinct (no overlap)");

  // The dedupe key is enforced across ALL passes: no two rendered paths may
  // share both endpoints when traced from the assignment.
  const drawnPairs = new Set<string>();
  for (const link of assignment.links) {
    if (link.kind === "merge" || link.kind === "spawn") continue;
    if (link.fromLane === link.toLane) continue;
    if (!assignment.byId.get(link.to)?.fanIn) continue;
    const key = `${link.from}\u0000${link.to}`;
    assert.equal(drawnPairs.has(key), false, `duplicate ${key}`);
    drawnPairs.add(key);
  }

  // No fork curve is produced for the fan-in node itself.
  assert.equal(forkCurve(align, rowById), null, "a fan-in node never forks");
});

test("diamond fan-in audio → align rides lane 1 past remotion and never crosses its dot", () => {
  // The exact live diamond: root → [audio (row 3), remotion (row 2)] → align.
  const nodes = [
    { ...node("brain", -1), status: "idle", tone: "queued" as const },
    node("root", 0),
    node("audio", 10),
    node("remotion", 20),
    node("align", 30, ["audio", "remotion"]),
  ];
  const edges = [
    edge("brain", "root"),
    edge("root", "audio"),
    edge("root", "remotion"),
    edge("audio", "align"),
    edge("remotion", "align"),
  ];
  const assignment = assignGraphLanes(nodes, edges);
  const audio = assignment.byId.get("audio")!;
  const remotion = assignment.byId.get("remotion")!;
  const align = assignment.byId.get("align")!;

  const rows: GraphRowMetrics[] = [
    { id: "brain", top: 0, height: 40 },
    { id: "align", top: 40, height: 40 },
    { id: "remotion", top: 80, height: 40 },
    { id: "audio", top: 120, height: 40 },
  ];
  const rowById = new Map(rows.map((row) => [row.id, row]));
  const audioY = graphRowCenterY(rowById.get("audio")!);
  const remotionY = graphRowCenterY(rowById.get("remotion")!);
  const alignY = graphRowCenterY(rowById.get("align")!);
  const audioX = laneX(audio.lane);
  const remotionX = laneX(remotion.lane);

  const link = assignment.links.find(
    (candidate) => candidate.from === "audio" && candidate.to === "align",
  )!;
  assert.ok(link, "audio → align must be present");
  const curve = fanInCurve(link, rowById)!;
  assert.ok(curve, "multi-row fan-in must still render");
  assert.equal(curve.fromX, audioX);
  assert.equal(curve.fromY, audioY);
  assert.equal(curve.toX, laneX(align.lane));
  assert.equal(curve.toY, alignY);

  // Vertical rail on audio's own lane, ending BELOW remotion's row.
  const rail = /^M([\d.]+),([\d.]+) L([\d.]+),([\d.]+) C/.exec(curve.d);
  assert.ok(rail, `expected rail-and-elbow path, got ${curve.d}`);
  const mx = Number(rail![1]);
  const my = Number(rail![2]);
  const lx = Number(rail![3]);
  const ly = Number(rail![4]);
  assert.equal(mx, audioX, "the wire leaves audio on its own lane");
  assert.equal(my, audioY);
  assert.equal(lx, audioX, "the rail stays on audio's lane (lane 1)");
  const elbowY = ly;
  assert.ok(elbowY < remotionY, "the elbow lands above/below remotion's row");
  assert.ok(elbowY > alignY, "the elbow stays below align's dot");

  // At remotion's row the wire is still exactly on audio's lane, i.e. it can
  // never pass through remotion's dot.
  assert.notEqual(audioX, remotionX, "audio and remotion occupy different lanes");
  assert.equal(audioX, laneX(1));
  assert.equal(remotionX, laneX(2));
  const atRemotionRow = `${audioX.toFixed(1)},${remotionY.toFixed(1)}`;
  assert.ok(
    curve.d.includes(`L${audioX.toFixed(1)},${elbowY.toFixed(1)}`),
    "path contains the vertical rail along audioX",
  );
  assert.equal(
    curve.d.includes(`${remotionX.toFixed(1)},${remotionY.toFixed(1)}`),
    false,
    "the audio → align path must never touch (remotionX, remotionY)",
  );
  assert.notEqual(
    atRemotionRow,
    `${remotionX.toFixed(1)},${remotionY.toFixed(1)}`,
    "sanity: lane 1 at remotion's row is not remotion's dot",
  );

  // The rendered SVG keeps exactly two converging wires into align, and the
  // audio one owns the rail (the adjacent remotion one stays a compact bezier).
  const svg = buildEdgePaths(assignment, rows, (_lane, colorIndex) =>
    branchColor(colorIndex ?? 0),
  ).join("");
  const alignPaths = [...svg.matchAll(/<path class="gi-lane-link is-[a-z]+" d="([^"]+)"/g)]
    .map((match) => match[1] as string)
    .filter((d) => d.endsWith(`,${alignY.toFixed(1)}`));
  assert.equal(alignPaths.length, 2, "exactly two converging wires into align");
  assert.ok(
    alignPaths.some((d) => d.startsWith(`M${audioX.toFixed(1)},${audioY.toFixed(1)} L`)),
    "the audio wire is rendered with the lane-1 rail",
  );
  assert.equal(
    alignPaths.some(
      (d) =>
        d.startsWith(`M${audioX.toFixed(1)},${audioY.toFixed(1)}`) &&
        d.includes(`${remotionX.toFixed(1)},${remotionY.toFixed(1)}`),
    ),
    false,
    "the audio wire never slices through remotion's dot",
  );
});

test("fanInCurve refuses a same-lane pair (vertical segment already connects)", () => {
  const rows: GraphRowMetrics[] = [
    { id: "a", top: 0, height: 40 },
    { id: "b", top: 40, height: 40 },
  ];
  const sameLane = fanInCurve(
    {
      from: "a",
      to: "b",
      fromRow: 0,
      toRow: 1,
      fromLane: 2,
      toLane: 2,
      kind: "depends",
    },
    new Map(rows.map((row) => [row.id, row])),
  );
  assert.equal(sameLane, null);
});
