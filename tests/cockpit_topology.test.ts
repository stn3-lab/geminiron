// Cockpit topology: resume-chain folding + safe-area layout invariants.
/// <reference lib="dom" />

import { test } from "node:test";
import assert from "node:assert/strict";

import { normalizeCockpitState } from "../ui/src/cockpit/cockpitContract";
import {
  computeTopoLayout,
  layoutStaysInside,
  TOPO_MIN_HEIGHT,
  TOPO_MIN_HEIGHT_COMPACT,
  topoNodeMetrics,
  type TopoPlacedNode,
} from "../ui/src/cockpit/topoLayout";

function overlaps(left: TopoPlacedNode, right: TopoPlacedNode): boolean {
  return !(
    left.bounds.right <= right.bounds.left ||
    right.bounds.right <= left.bounds.left ||
    left.bounds.bottom <= right.bounds.top ||
    right.bounds.bottom <= left.bounds.top
  );
}

/* ------------------------------------------------------------------ *
 * Resume-chain folding in the UI contract
 * ------------------------------------------------------------------ */

test("contract folds dashboard-only resume chains and remaps dependencies", () => {
  const state = normalizeCockpitState({
    priority_state: "running",
    dashboard: {
      jobs: [
        {
          job_id: "chain-root",
          task_title: "续跑任务",
          executor: "codex",
          status: "failed",
          created_at: 100,
          finished_at: 110,
        },
        {
          job_id: "chain-retry",
          task_title: "续跑任务",
          executor: "claude",
          resolved_model: "claude-sonnet-4-5",
          model_provider: "anthropic",
          status: "running",
          parent_job_id: "chain-root",
          created_at: 120,
          finished_at: null,
        },
        {
          job_id: "chain-next",
          task_title: "下游任务",
          executor: "dsh",
          status: "completed",
          depends_on: ["chain-retry"],
          created_at: 140,
          finished_at: 150,
        },
      ],
    },
  });

  const chain = state.nodes.filter((node) => node.id === "chain-root" || node.id === "chain-retry");
  assert.equal(chain.length, 1, "both attempts must collapse into one node");
  const node = chain[0];
  assert.equal(node?.id, "chain-root");
  assert.equal(node?.jobId, "chain-retry");
  assert.equal(node?.attemptCount, 2);
  assert.deepEqual(
    node?.attempts.map((attempt) => attempt.jobId),
    ["chain-root", "chain-retry"],
  );
  assert.deepEqual(
    node?.attempts.map((attempt) => attempt.attemptIndex),
    [0, 1],
  );
  assert.equal(node?.attempts[1]?.provider, "anthropic");
  assert.equal(node?.attempts[0]?.startedAt, 100);
  assert.equal(node?.attempts[0]?.finishedAt, 110);
  assert.equal(node?.attempts[1]?.finishedAt, null);

  const ids = new Set(state.nodes.map((candidate) => candidate.id));
  for (const edge of state.edges) {
    assert.notEqual(edge.from, edge.to);
    assert.ok(ids.has(edge.from));
    assert.ok(ids.has(edge.to));
  }
  assert.ok(state.edges.some((edge) => edge.from === "chain-root" && edge.to === "chain-next"));
  assert.ok(!state.edges.some((edge) => edge.from === "chain-retry"));
});

test("contract absorbs legacy per-attempt topology nodes and de-duplicates edges", () => {
  const state = normalizeCockpitState({
    priority_state: "running",
    dashboard: {
      jobs: [
        {
          job_id: "legacy-root",
          task_title: "旧续跑",
          executor: "codex",
          status: "failed",
          created_at: 10,
          finished_at: 20,
        },
        {
          job_id: "legacy-retry",
          task_title: "旧续跑",
          executor: "claude",
          status: "running",
          parent_job_id: "legacy-root",
          created_at: 30,
          finished_at: null,
        },
      ],
    },
    topology: {
      nodes: [
        {
          id: "legacy-root",
          kind: "worker",
          job_id: "legacy-root",
          title: "旧续跑",
          status: "failed",
          orb_state: "failed",
        },
        {
          id: "legacy-retry",
          kind: "worker",
          job_id: "legacy-retry",
          title: "旧续跑",
          status: "running",
          orb_state: "executing",
        },
      ],
      edges: [
        { from: "brain", to: "legacy-root" },
        { from: "brain", to: "legacy-retry" },
        { from: "legacy-root", to: "legacy-retry" },
      ],
    },
  });

  const chain = state.nodes.filter((node) => node.id === "legacy-root" || node.id === "legacy-retry");
  assert.equal(chain.length, 1, "legacy duplicate nodes must fold by chain root");
  assert.equal(chain[0]?.jobId, "legacy-retry");
  assert.equal(chain[0]?.attemptCount, 2);
  assert.deepEqual(
    chain[0]?.attempts.map((attempt) => attempt.jobId),
    ["legacy-root", "legacy-retry"],
  );
  assert.deepEqual(state.edges, [{ from: "brain", to: "legacy-root", tone: chain[0]?.tone }]);
});

/* ------------------------------------------------------------------ *
 * Safe-area layout invariants
 * ------------------------------------------------------------------ */

const WIDTHS = [360, 420, 520, 760, 1000];
const LAYER_CASES: ReadonlyArray<ReadonlyArray<ReadonlyArray<string>>> = [
  [["brain"], ["worker-1"]],
  [["brain"], ["worker-1", "worker-2"]],
  [["brain"], ["worker-1", "worker-2", "worker-3"]],
  [["brain"], ["worker-1", "worker-2", "worker-3", "worker-4", "worker-5", "worker-6"]],
  [["brain"], ["worker-1", "worker-2"], ["review"], ["merge"]],
];

test("topology layout keeps every visual box inside the canvas safe area", () => {
  assert.ok(TOPO_MIN_HEIGHT >= 220, "active canvas default height must grow beyond the old 148px");
  assert.ok(TOPO_MIN_HEIGHT_COMPACT >= 200);

  for (const width of WIDTHS) {
    for (const orbSize of [52, 58]) {
      const metrics = topoNodeMetrics(orbSize);
      for (const layers of LAYER_CASES) {
        const layout = computeTopoLayout({ width, layers, orbSize });
        assert.equal(layout.width, width);
        assert.equal(layoutStaysInside(layout), true, `bounds escaped at ${width}px / orb ${orbSize}`);
        assert.equal(
          layout.nodes.length,
          layers.reduce((total, layer) => total + layer.length, 0),
        );
        for (const node of layout.nodes) {
          assert.ok(node.bounds.left >= layout.safe.left);
          assert.ok(node.bounds.right <= layout.safe.right);
          assert.ok(node.bounds.top >= layout.safe.top);
          assert.ok(node.bounds.bottom <= layout.safe.bottom);
          assert.ok(node.x - metrics.halfWidth >= 0);
          assert.ok(node.x + metrics.halfWidth <= width);
        }
        for (let left = 0; left < layout.nodes.length; left += 1) {
          for (let right = left + 1; right < layout.nodes.length; right += 1) {
            assert.equal(
              overlaps(layout.nodes[left] as TopoPlacedNode, layout.nodes[right] as TopoPlacedNode),
              false,
              `nodes overlap at ${width}px / orb ${orbSize}`,
            );
          }
        }
      }
    }
  }
});

test("topology layout wraps wide sibling layers instead of compressing orbs", () => {
  const narrow = computeTopoLayout({
    width: 360,
    layers: [["brain"], ["a", "b", "c", "d", "e", "f"]],
    orbSize: 52,
  });
  assert.ok(narrow.rows > 2, "six siblings must wrap on a 360px canvas");
  assert.equal(layoutStaysInside(narrow), true);

  const wide = computeTopoLayout({
    width: 760,
    layers: [["brain"], ["a", "b", "c", "d", "e", "f"]],
    orbSize: 52,
  });
  assert.ok(wide.rows < narrow.rows, "a wide canvas should keep more siblings on one row");
  assert.equal(layoutStaysInside(wide), true);
});

test("orb labels are counted in bounds and never overlap at 420px / 760px", () => {
  for (const width of [420, 760]) {
    const metrics = topoNodeMetrics(52, 84, 25);
    assert.ok(metrics.halfWidth >= 84 / 2, "label width must widen the node footprint");
    assert.ok(metrics.bottomOverhang >= 25, "label height must extend the bottom footprint");
    const layout = computeTopoLayout({
      width,
      layers: [["brain"], ["worker-1", "worker-2", "worker-3"], ["review"]],
      orbSize: 52,
      labelWidth: 84,
      labelHeight: 25,
    });
    assert.equal(layoutStaysInside(layout), true, `label bounds escaped at ${width}px`);
    for (const node of layout.nodes) {
      assert.ok(node.bounds.right - node.bounds.left >= metrics.labelWidth, "bounds must fit the label");
      assert.ok(node.bounds.bottom - node.y >= metrics.labelHeight, "bounds must fit title + timer");
    }
    for (let left = 0; left < layout.nodes.length; left += 1) {
      for (let right = left + 1; right < layout.nodes.length; right += 1) {
        assert.equal(
          overlaps(layout.nodes[left] as TopoPlacedNode, layout.nodes[right] as TopoPlacedNode),
          false,
          `label-aware nodes overlap at ${width}px`,
        );
      }
    }
  }
});
