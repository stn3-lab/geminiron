// Star Map “active-chain settled ancestor bridge”: settled upstream ancestors of
// a live/attention task stay in the Primary Stage as compact micro-orbs (never
// duplicated into the bottom Settled tray), preserving the full causal chain
// from the Brain through every hop into the active orb.
/// <reference lib="dom" />

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  computeStarMapLayout,
  computeStageDepths,
  starDependencyEdgeKind,
  starDependencyEdges,
  starLayoutStaysInside,
  starBrainTetherStart,
  starMapPartition,
  STAR_TETHER_BRAIN_GAP,
  starTetherDirection,
  starTetherPath,
  starTierFor,
  STAR_ACTIVE_SIZE,
  STAR_ALERT_SIZE,
  STAR_BRAIN_BADGE_EXTRA,
  STAR_BRAIN_SIZE,
  STAR_BRIDGE_CENTER_GAP,
  STAR_BRIDGE_SIZE,
  STAR_BRIDGE_ROW_STRIDE,
  STAR_GEM_SIZE,
  STAR_MARGIN,
  STAR_TETHER_LABEL_CLEARANCE,
  type StarMapLayout,
  type StarTierNode,
} from "../ui/src/cockpit/topoLayout";

function read(relative: string): string {
  return fs.readFileSync(path.join(process.cwd(), relative), "utf8");
}

/** Minimal CockpitNode-like task: settled unless a live/attention status wins. */
function task(
  id: string,
  dependsOn: string[] = [],
  overrides: Partial<StarTierNode> = {},
): StarTierNode {
  return {
    id,
    status: "completed",
    tone: "pass",
    jobId: `job-${id}`,
    attention: { active: false, resolved: false },
    dependsOn,
    ...overrides,
  };
}

function running(id: string, dependsOn: string[] = []): StarTierNode {
  return task(id, dependsOn, {
    status: "running",
    tone: "run",
    attention: { active: false, resolved: false },
  });
}

function attention(id: string, dependsOn: string[] = []): StarTierNode {
  return task(id, dependsOn, {
    status: "failed",
    tone: "fail",
    attention: { active: true, resolved: false },
  });
}

function layoutFor(nodes: readonly StarTierNode[], width = 440): StarMapLayout {
  const partition = starMapPartition(nodes);
  return computeStarMapLayout({
    width,
    brain: { id: "brain", tier: "brain" },
    active: partition.active,
    alerts: partition.alerts,
    bridges: partition.bridges,
    settled: partition.settled,
  });
}

function placed(layout: StarMapLayout, id: string) {
  return layout.nodes.find((node) => node.id === id);
}

function overlaps(
  left: { bounds: { left: number; right: number; top: number; bottom: number } },
  right: { bounds: { left: number; right: number; top: number; bottom: number } },
): boolean {
  return !(
    left.bounds.right <= right.bounds.left ||
    right.bounds.right <= left.bounds.left ||
    left.bounds.bottom <= right.bounds.top ||
    right.bounds.bottom <= left.bounds.top
  );
}

function curveNumbers(d: string): number[] {
  return (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
}

/* ------------------------------------------------------------------ *
 * 1. Transitive promotion: single hop, multi hop, unrelated tray node
 * ------------------------------------------------------------------ */

test("single-hop chain keeps settled ancestor A bridged in the main stage", () => {
  const nodes = [
    task("brain"),
    task("a"),
    running("b", ["a"]),
  ];
  assert.equal(starTierFor(nodes[1]), "settled", "A settles on its own merit");
  const partition = starMapPartition(nodes);
  assert.deepEqual(partition.bridges.map((entry) => entry.id), ["a"]);
  assert.deepEqual(partition.settled, [], "A must never be duplicated into the tray");
  assert.deepEqual(partition.active.map((entry) => entry.id), ["b"]);

  const layout = layoutFor(nodes);
  const brain = placed(layout, "brain");
  const bridge = placed(layout, "a");
  const active = placed(layout, "b");
  assert.ok(brain && bridge && active);
  assert.equal(bridge.tier, "bridge");
  assert.equal(bridge.size, STAR_BRIDGE_SIZE);
  assert.equal(active.tier, "active");
  // Brain → bridge → active reads top to bottom.
  assert.ok(bridge.y > brain.y);
  assert.ok(active.y > bridge.y);
  assert.equal(starLayoutStaysInside(layout), true);
  assert.equal(
    layout.nodes.some((node) => node.id === "a" && node.tier === "settled"),
    false,
    "no duplicate settled orb for A",
  );

  const edges = starDependencyEdges(nodes, layout);
  assert.deepEqual(edges, [{ from: "a", to: "b", kind: "lineage" }]);
});

test("multi-hop chain bridges A and B and keeps every lineage hop", () => {
  const nodes = [
    task("brain"),
    task("a"),
    task("b", ["a"]),
    running("c", ["b"]),
    task("unrelated"),
  ];
  const partition = starMapPartition(nodes);
  assert.deepEqual(partition.bridges.map((entry) => entry.id).sort(), ["a", "b"]);
  assert.deepEqual(partition.settled.map((entry) => entry.id), ["unrelated"]);

  const layout = layoutFor(nodes);
  const brain = placed(layout, "brain");
  const a = placed(layout, "a");
  const b = placed(layout, "b");
  const c = placed(layout, "c");
  const d = placed(layout, "unrelated");
  assert.ok(brain && a && b && c && d);
  assert.equal(a.tier, "bridge");
  assert.equal(b.tier, "bridge");
  assert.equal(c.tier, "active");
  assert.equal(d.tier, "settled");
  // a (root ancestor) is closer to the Brain than b, b closer than c.
  assert.ok(brain.y < a.y && a.y < b.y && b.y < c.y);
  const hop = b.y - a.y;
  assert.ok(
    hop <= STAR_BRIDGE_ROW_STRIDE + 0.01,
    `multi-hop spacing must stay tight, got ${hop}px`,
  );
  assert.equal(starLayoutStaysInside(layout), true);

  const edges = starDependencyEdges(nodes, layout);
  assert.deepEqual(edges, [
    { from: "a", to: "b", kind: "lineage" },
    { from: "b", to: "c", kind: "lineage" },
  ]);
  // The unrelated settled task stays in the tray and is not bridged.
  assert.ok(d.y > c.y, "tray truth lives below the primary stage");
});

test("root settled ancestor connects directly to Main Brain via a brain bridge edge", () => {
  const nodes = [task("brain"), task("a"), running("b", ["a"])];
  const layout = layoutFor(nodes);
  const source = read("ui/src/cockpit/miniTopo.ts");
  assert.match(source, /is-brain-bridge/);
  assert.match(source, /data-edge-from="brain"/);
  assert.match(source, /target\.tier === "bridge"/);
  // A placement keeps a visible gap under the Brain badge.
  const brain = placed(layout, "brain")!;
  const a = placed(layout, "a")!;
  assert.ok(
    a.bounds.top >= brain.bounds.bottom,
    "the bridge micro-orb must not overlap the Brain badge",
  );
});

/* ------------------------------------------------------------------ *
 * 2. Unrelated settled mes stays in the tray
 * ------------------------------------------------------------------ */

test("root bridge tether starts below the Brain badge footprint", () => {
  const nodes = [task("brain"), task("a"), running("b", ["a"])];
  const layout = layoutFor(nodes);
  const brain = placed(layout, "brain")!;
  const start = starBrainTetherStart(brain);
  const badgeBottom = brain.y + STAR_BRAIN_SIZE / 2 + STAR_BRAIN_BADGE_EXTRA;
  assert.ok(
    start >= badgeBottom,
    "the tether must start at/below the badge text, not inside it",
  );
  assert.equal(start, brain.bounds.bottom + STAR_TETHER_BRAIN_GAP);
  const firstBridge = placed(layout, "a")!;
  assert.ok(start < firstBridge.bounds.top, "the curve stays in the clear gap");

  const star = read("ui/src/cockpit/miniTopo.ts");
  assert.match(star, /starBrainTetherStart\(brain\)/);
  assert.doesNotMatch(
    star,
    /brain\.y \+ brain\.size \/ 2 \+ STAR_BRAIN_BADGE_EXTRA/,
    "the renderer must not guess the badge bottom from constants",
  );
});

test("unrelated settled node D stays in the bottom Settled tray", () => {
  const nodes = [task("brain"), task("a"), task("d"), running("b", ["a"])];
  const partition = starMapPartition(nodes);
  assert.deepEqual(partition.settled.map((entry) => entry.id), ["d"]);
  const layout = layoutFor(nodes);
  assert.equal(placed(layout, "d")?.tier, "settled");
  assert.equal(placed(layout, "d")?.size, STAR_GEM_SIZE);
  assert.ok(layout.nodes.find((node) => node.id === "d")!.y >= layout.settledTop);
});

/* ------------------------------------------------------------------ *
 * 3. Attention/failed descendant also bridges its settled ancestor
 * ------------------------------------------------------------------ */

test("attention node with a settled ancestor keeps that ancestor bridged", () => {
  const nodes = [task("brain"), task("a"), attention("x", ["a"])];
  const partition = starMapPartition(nodes);
  assert.deepEqual(partition.alerts.map((entry) => entry.id), ["x"]);
  assert.deepEqual(partition.bridges.map((entry) => entry.id), ["a"]);
  assert.deepEqual(partition.settled, []);
  const layout = layoutFor(nodes);
  const a = placed(layout, "a")!;
  const x = placed(layout, "x")!;
  assert.equal(a.tier, "bridge");
  assert.equal(a.size, STAR_BRIDGE_SIZE);
  assert.equal(x.tier, "alert");
  assert.equal(x.size, STAR_ALERT_SIZE);
  assert.ok(a.y < x.y);
  assert.deepEqual(starDependencyEdges(nodes, layout), [
    { from: "a", to: "x", kind: "lineage" },
  ]);
});

/* ------------------------------------------------------------------ *
 * 4. Chains settle together once every descendant finishes
 * ------------------------------------------------------------------ */

test("when the active descendant settles the whole chain drops to the tray", () => {
  const live = [task("brain"), task("a"), task("b", ["a"]), running("c", ["b"])];
  assert.equal(starMapPartition(live).settled.length, 0);

  // C finishes: no active/attention node remains, so the closure is empty.
  const settled = live.map((node) => (node.id === "c" ? task("c", ["b"]) : node));
  const partition = starMapPartition(settled);
  assert.deepEqual(partition.bridges, []);
  assert.deepEqual(
    partition.settled.map((entry) => entry.id),
    ["a", "b", "c"],
  );
  const layout = layoutFor(settled);
  for (const id of ["a", "b", "c"]) {
    const node = placed(layout, id)!;
    assert.equal(node.tier, "settled", `${id} must return to the tray`);
    assert.equal(node.size, STAR_GEM_SIZE);
    assert.ok(node.y >= layout.settledTop);
  }
  assert.equal(layout.nodes.some((node) => node.tier === "bridge"), false);
});

/* ------------------------------------------------------------------ *
 * 5. Compact micro-orb form: strictly smaller size, tighter spacing
 * ------------------------------------------------------------------ */

test("bridge micro-orbs are strictly smaller and tighter than active orbs", () => {
  assert.ok(
    STAR_BRIDGE_SIZE < STAR_ACTIVE_SIZE,
    "bridge micro-orb must be smaller than a full active orb",
  );
  assert.ok(STAR_BRIDGE_SIZE < STAR_ALERT_SIZE, "and smaller than an alert orb");
  assert.ok(STAR_BRIDGE_SIZE >= 14 && STAR_BRIDGE_SIZE <= 18, "micro-gem sized (14–18px)");
  assert.ok(
    STAR_BRIDGE_CENTER_GAP < STAR_ACTIVE_SIZE + 8,
    "bridge hop spacing must undercut the active lane spacing",
  );
  assert.ok(STAR_BRIDGE_ROW_STRIDE < 100, "bridge row stride is much tighter");

  // Measured on a multi-hop layout at side-panel width.
  const nodes = [
    task("brain"),
    task("a"),
    task("b", ["a"]),
    running("c", ["b"]),
    task("d"),
  ];
  const layout = layoutFor(nodes, 440);
  const bridgeA = placed(layout, "a")!;
  const bridgeB = placed(layout, "b")!;
  const activeC = placed(layout, "c")!;
  const activeGap = activeC.y - bridgeB.y;
  const bridgeGap = bridgeB.y - bridgeA.y;
  assert.ok(bridgeGap < activeGap, "bridge→bridge hop is tighter than bridge→active");
  const brain = placed(layout, "brain")!;
  assert.ok(bridgeA.size < activeC.size);
  // No Brain/node overlap.
  assert.equal(overlaps(brain, bridgeA), false);
  assert.equal(overlaps(brain, bridgeB), false);
  assert.equal(overlaps(bridgeA, bridgeB), false);
  // Safe area respected at both panel widths.
  for (const width of [360, 440, 760]) {
    const wide = layoutFor(nodes, width);
    assert.equal(starLayoutStaysInside(wide), true, `bridge clipping at ${width}px`);
  }
});

test("bridge micro-orbs avoid bulky labels and use the compact CSS language", () => {
  const css = read("ui/src/cockpit/cockpit.css");
  assert.match(css, /\.gi-star-node\.is-bridge \{/);
  assert.match(css, /\.gi-star-node\.is-bridge \.gi-star-bridge-ring/);
  assert.match(css, /\.gi-star-node\.is-bridge \.gi-star-bridge-glow/);
  assert.match(css, /\.gi-star-tether\.is-brain-bridge/);
  const star = read("ui/src/cockpit/miniTopo.ts");
  assert.match(star, /gi-star-bridge-ring/);
  assert.match(star, /isBridge/);
  assert.doesNotMatch(star, /gi-star-bridge-glyph/);
  // Compact bridges never render a caption stack or model badge.
  assert.match(star, /if \(isBridge\) \{\s*\/\/ No caption\/badge/);
  assert.match(star, /gi-star-caption/);
});

/* ------------------------------------------------------------------ *
 * 6. Interaction parity & settled strip count
 * ------------------------------------------------------------------ */

test("bridges share hover, popover, connected-component and click parity", () => {
  const star = read("ui/src/cockpit/miniTopo.ts");
  // Bridge refs live in the same nodeRefs map as active orbs...
  assert.match(star, /this\.syncPrimaryNodes\(\[\.\.\.active, \.\.\.alerts, \.\.\.bridged\]\)/);
  // ...so hover, popover, component highlight, and open-full all apply as-is.
  assert.match(star, /starConnectedComponent\(nodes, this\.hoverHighlightId\)/);
  assert.match(star, /this\.onOpenFull\?\.\(target\.id\)/);
  assert.match(star, /this\.renderPopover\(target\.id\)/);
  // Hover highlight reaches bridge buttons through the shared nodeRefs loop.
  assert.match(star, /for \(const componentId of component\) \{[\s\S]*?this\.nodeRefs\.get\(componentId\)/);

  // Settled strip header counts only the gems actually in the tray.
  assert.match(star, /settledLabel\.textContent = settled\.length > 0/);
  assert.match(star, /t\("star\.settledCount", \{ n: settled\.length \}\)/);
  const nodes = [task("brain"), task("a"), task("d"), running("b", ["a"])];
  const partition = starMapPartition(nodes);
  assert.equal(partition.settled.length, 1, "header count matches the 1 tray gem");
  assert.equal(partition.bridges.length, 1);
});

test("cycle-safe closure never loops and still bridges reachable ancestors", () => {
  const nodes = [
    task("brain"),
    task("a", ["c"]),
    task("b", ["a"]),
    task("c", ["b"]),
    running("live", ["c"]),
  ];
  const partition = starMapPartition(nodes);
  assert.deepEqual(partition.bridges.map((entry) => entry.id).sort(), ["a", "b", "c"]);
  assert.equal(partition.settled.length, 0);
  const layout = layoutFor(nodes);
  assert.equal(starLayoutStaysInside(layout), true);
  for (const bridge of layout.nodes.filter((node) => node.tier === "bridge")) {
    assert.ok(bridge.y > STAR_MARGIN);
  }
});

test("mutual active↔bridge cycle breaks deterministically with bridge above active", () => {
  // a is live and depends on settled b; b reciprocally depends on a.
  const nodes = [task("brain"), running("a", ["b"]), task("b", ["a"])];
  const partition = starMapPartition(nodes);
  assert.deepEqual(partition.active.map((entry) => entry.id), ["a"]);
  assert.deepEqual(partition.bridges.map((entry) => entry.id), ["b"]);

  const depths = computeStageDepths([...partition.bridges, ...partition.active]);
  assert.ok(
    (depths.get("b") ?? 0) < (depths.get("a") ?? 0),
    "the bridge must be shallower than the active node it mutually depends on",
  );

  const layout = layoutFor(nodes);
  const b = placed(layout, "b")!;
  const a = placed(layout, "a")!;
  assert.equal(b.tier, "bridge");
  assert.equal(a.tier, "active");
  assert.ok(
    b.y <= a.y,
    `bridge must sit at or above active (bridge.y=${b.y}, active.y=${a.y})`,
  );

  // Repeated layouts are byte-stable: no traversal-order drift.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const again = layoutFor(nodes);
    assert.equal(placed(again, "b")!.y, b.y);
    assert.equal(placed(again, "a")!.y, a.y);
  }

  const edge = starDependencyEdges(nodes, layout).find(
    (candidate) => candidate.from === "b" && candidate.to === "a",
  );
  assert.ok(edge, "bridge→active lineage edge is preserved");
  assert.equal(starTetherDirection(b.y, a.y), "down");
  const path = starTetherPath(b, a, true);
  const values = curveNumbers(path);
  const startY = values[1];
  const firstControlY = values[3];
  const secondControlY = values[5];
  const endY = values[7];
  assert.ok(startY >= b.bounds.bottom, "tether starts below the bridge footprint");
  assert.ok(startY < endY, "mutual cycle must not invert the downward tether");
  assert.ok(
    startY <= firstControlY &&
      firstControlY <= endY &&
      firstControlY === secondControlY,
    "both control points stay on the monotonic downward midpoint",
  );
});

test("multiple independent active chains bridge their ancestors without crowding", () => {
  const nodes = [
    task("brain"),
    task("a1"),
    task("b1", ["a1"]),
    running("c1", ["b1"]),
    task("a2"),
    running("c2", ["a2"]),
  ];
  const partition = starMapPartition(nodes);
  assert.deepEqual(partition.bridges.map((entry) => entry.id).sort(), ["a1", "a2", "b1"]);
  const layout = layoutFor(nodes, 440);
  assert.equal(starLayoutStaysInside(layout), true);
  const bridges = layout.nodes.filter((node) => node.tier === "bridge");
  for (let left = 0; left < bridges.length; left += 1) {
    for (let right = left + 1; right < bridges.length; right += 1) {
      assert.equal(
        overlaps(bridges[left], bridges[right]),
        false,
        `${bridges[left].id} overlaps ${bridges[right].id}`,
      );
    }
  }
  // Label width is reserved only for full-size orbs.
  for (const bridge of bridges) {
    assert.ok(
      bridge.bounds.right - bridge.bounds.left <= 92,
      "bridge footprint stays compact",
    );
  }
});

test("brain badge clearance is unchanged while bridges sit above the live stage", () => {
  const nodes = [task("brain"), task("a"), task("b", ["a"]), running("c", ["b"])];
  const layout = layoutFor(nodes);
  const brain = placed(layout, "brain")!;
  const c = placed(layout, "c")!;
  assert.equal(brain.size, STAR_BRAIN_SIZE);
  const badgeBottom = brain.y + STAR_BRAIN_SIZE / 2 + STAR_BRAIN_BADGE_EXTRA;
  const firstBridge = placed(layout, "a")!;
  assert.ok(
    firstBridge.bounds.top >= badgeBottom,
    `bridge must start below the brain badge (${firstBridge.bounds.top} < ${badgeBottom})`,
  );
  assert.ok(c.y > firstBridge.y);
});

/* ------------------------------------------------------------------ *
 * 7. Active -> bridge convergence (M2)
 * ------------------------------------------------------------------ */

test("M2 A(running) → B(settled bridge) → C(running) layers top-down", () => {
  const nodes = [
    task("brain"),
    running("a"),
    task("b", ["a"]),
    running("c", ["b"]),
  ];
  const partition = starMapPartition(nodes);
  assert.deepEqual(partition.bridges.map((entry) => entry.id), ["b"]);
  assert.deepEqual(partition.active.map((entry) => entry.id), ["a", "c"]);

  const layout = layoutFor(nodes);
  const a = placed(layout, "a")!;
  const b = placed(layout, "b")!;
  const c = placed(layout, "c")!;
  assert.equal(b.tier, "bridge");
  // Unified DAG layering: a child never sits above (or on) its in-stage parent.
  assert.ok(b.y > a.y, "bridge child sits below its live parent");
  assert.ok(c.y > b.y, "live descendant sits below the bridge");
  assert.equal(starTetherDirection(a.y, b.y), "down");
  assert.equal(starTetherDirection(b.y, c.y), "down");

  const edges = starDependencyEdges(nodes, layout);
  assert.deepEqual(edges, [
    { from: "a", to: "b", kind: "lineage" },
    { from: "b", to: "c", kind: "lineage" },
  ]);
  // The pure layout and the renderer share the exact same classifier.
  for (const edge of edges) {
    const source = placed(layout, edge.from)!;
    const target = placed(layout, edge.to)!;
    assert.equal(starDependencyEdgeKind(source.tier, target.tier), edge.kind);
  }

  // A full-size parent exits BELOW its caption/timer, then the curve descends
  // monotonically into the bridge child's top rim.
  const downward = starTetherPath(a, b, true);
  const numbers = curveNumbers(downward);
  const expectedStart = a.y + a.size / 2 + STAR_TETHER_LABEL_CLEARANCE;
  const expectedEnd = b.y - b.size / 2 - 4;
  assert.equal(numbers[0], a.x);
  assert.equal(numbers[1], expectedStart, "curve leaves below the full caption");
  assert.equal(numbers[6], b.x);
  assert.equal(numbers[7], expectedEnd, "curve enters the child's top rim");
  assert.ok(numbers[1] < numbers[7], "A -> B descends into the lineage stage");
  const midY = (expectedStart + expectedEnd) / 2;
  assert.ok(Math.abs((numbers[3] as number) - midY) < 1e-6);
  assert.ok(Math.abs((numbers[5] as number) - midY) < 1e-6);
  for (const y of [numbers[3], numbers[5]]) {
    assert.ok(y >= numbers[1] - 1e-9 && y <= numbers[7] + 1e-9);
  }

  const downToActive = starTetherPath(b, c, true);
  const downNumbers = curveNumbers(downToActive);
  assert.ok(downNumbers[1] < downNumbers[7], "B -> C descends into the active stage");

  const star = read("ui/src/cockpit/miniTopo.ts");
  assert.match(star, /starDependencyEdges\(nodes, layout\)/);
  assert.match(star, /starTetherPath\(source, target, tight\)/);
  assert.doesNotMatch(star, /const primaryDeps = deps\.filter/);
});

/* ------------------------------------------------------------------ *
 * 8. Unified topological layering across alert/active/bridge
 * ------------------------------------------------------------------ */

test("live repro: running child sits below its failed parent, not across an unrelated alert", () => {
  const nodes = [
    task("brain"),
    attention("alert1"),
    attention("alert2"),
    running("active1", ["alert2"]),
  ];
  const layout = layoutFor(nodes, 440);
  const alert1 = placed(layout, "alert1")!;
  const alert2 = placed(layout, "alert2")!;
  const active1 = placed(layout, "active1")!;
  assert.equal(alert1.tier, "alert");
  assert.equal(alert2.tier, "alert");
  assert.equal(active1.tier, "active");

  // The child must move to the next layer down instead of sharing the parent row.
  assert.ok(
    active1.y > alert2.y,
    `active1 must sit strictly below alert2 (${active1.y} vs ${alert2.y})`,
  );
  // ...and stay cleanly under its parent rather than swapping across alert1.
  assert.ok(
    Math.abs(active1.x - alert2.x) < 1,
    `active1 should align under alert2 (${active1.x} vs ${alert2.x})`,
  );
  assert.ok(
    active1.x > alert1.x,
    `active1 must not jump to alert1's far side (${active1.x} vs ${alert1.x})`,
  );
  assert.equal(overlaps(alert1, active1), false);
  assert.equal(overlaps(alert2, active1), false);
  assert.equal(starLayoutStaysInside(layout), true);

  const d = starTetherPath(alert2, active1, false);
  const numbers = curveNumbers(d);
  const fromY = numbers[1] as number;
  const toY = numbers[7] as number;
  assert.ok(
    fromY > alert2.y + alert2.size / 2,
    "tether must start below the parent orb radius",
  );
  assert.ok(
    fromY >= alert2.y + alert2.size / 2 + STAR_TETHER_LABEL_CLEARANCE,
    "tether starts below the caption/timer, never over text",
  );
  assert.ok(
    toY < active1.y - active1.size / 2,
    "tether must enter above the child's top rim",
  );
  assert.ok(fromY < toY, "the tether descends, never inverts");
  const midY = (fromY + toY) / 2;
  assert.ok(Math.abs((numbers[3] as number) - midY) < 1e-6);
  assert.ok(Math.abs((numbers[5] as number) - midY) < 1e-6);
  for (const y of [numbers[3], numbers[5]]) {
    assert.ok(y >= fromY - 1e-9 && y <= toY + 1e-9);
  }
});

test("multi-layer bridge → active1 → active2 chain has strictly increasing cy and zero overlaps", () => {
  const nodes = [
    task("brain"),
    task("bridge"),
    running("active1", ["bridge"]),
    running("active2", ["active1"]),
  ];
  const partition = starMapPartition(nodes);
  assert.deepEqual(partition.bridges.map((entry) => entry.id), ["bridge"]);
  assert.deepEqual(partition.active.map((entry) => entry.id), ["active1", "active2"]);

  const layout = layoutFor(nodes, 440);
  const bridge = placed(layout, "bridge")!;
  const active1 = placed(layout, "active1")!;
  const active2 = placed(layout, "active2")!;
  assert.equal(bridge.tier, "bridge");
  assert.ok(
    bridge.y < active1.y && active1.y < active2.y,
    `expected strictly increasing cy, got ${bridge.y} / ${active1.y} / ${active2.y}`,
  );
  assert.equal(overlaps(bridge, active1), false);
  assert.equal(overlaps(active1, active2), false);
  assert.equal(starLayoutStaysInside(layout), true);

  const down1 = curveNumbers(starTetherPath(bridge, active1, true));
  const down2 = curveNumbers(starTetherPath(active1, active2, false));
  assert.ok(down1[1] < down1[7], "bridge → active1 descends");
  assert.ok(down2[1] < down2[7], "active1 → active2 descends");
  assert.ok(
    (down2[1] as number) >= active1.y + active1.size / 2 + STAR_TETHER_LABEL_CLEARANCE,
    "full-size parent clears its caption before the downward tether",
  );
});
