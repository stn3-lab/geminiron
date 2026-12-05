// Frontend Phase 2 (session-cockpit-v5): brain palettes, decluttered top bar,
// Developer Tools gating, the full settled micro-gem grid, dependency lineage,
// popover pinning and true fork/merge Git Graph geometry.
/// <reference lib="dom" />

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import {
  normalizeCockpitState,
  normalizeBrain,
  type CockpitNode,
  type CockpitState,
} from "../ui/src/cockpit/cockpitContract";
import {
  computeStarMapLayout,
  starDependencyEdges,
  starLayoutStaysInside,
  STAR_GEM_SIZE,
  type StarMapLayout,
} from "../ui/src/cockpit/topoLayout";
import {
  assignGraphLanes,
  branchOrigin,
  GRAPH_TRUNK_FORK_MIN_SPAN,
  graphRowCenterY,
  laneSegments,
  rootForkFromY,
  type GraphLaneNode,
} from "../ui/src/cockpit/gitGraph";
import { BRAIN_STATE_PALETTES, brainOrbPalette, brainOrbState } from "../ui/src/orbFamily";
import { renderSettingsMarkup } from "../ui/src/cockpit/settingsView";
import { brainGraphStatus } from "../ui/src/cockpit/gitGraphView";
import { EN, setLanguage, t, ZH } from "../ui/src/i18n";

function read(relative: string): string {
  return fs.readFileSync(path.join(process.cwd(), relative), "utf8");
}

async function fixtureState(scenario = "v5_showcase") {
  const { createFixtureResponder } = await import(pathToFileURL(path.resolve("ui/dev/fixtures.mjs")).href);
  const respond = createFixtureResponder();
  const response = respond(scenario, "side_panel", "app_job_action", { action: "get_cockpit_state" });
  return {
    state: normalizeCockpitState(response.structuredContent) as CockpitState,
    respond,
  };
}

/** HSL hue in degrees, used to prove idle never sneaks back to amber/gold. */
function hue(hex: string): number {
  const n = Number.parseInt(hex.replace("#", ""), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return 0;
  const d = max - min;
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h *= 60;
  return h < 0 ? h + 360 : h;
}

/* ------------------------------------------------------------------ *
 * 1. Brain Orb palette mapping
 * ------------------------------------------------------------------ */

test("brain palette is silver/indigo/amber/crimson with no amber in idle", () => {
  const idleHue = hue(BRAIN_STATE_PALETTES.idle.hue);
  assert.ok(idleHue < 25 || idleHue > 180, `idle hue ${idleHue} must be cool silver/slate`);
  assert.ok(hue(BRAIN_STATE_PALETTES.working.hue) >= 220 && hue(BRAIN_STATE_PALETTES.working.hue) <= 280);
  assert.ok(hue(BRAIN_STATE_PALETTES.warning.hue) >= 20 && hue(BRAIN_STATE_PALETTES.warning.hue) <= 60);
  const errorHue = hue(BRAIN_STATE_PALETTES.error.hue);
  assert.ok(errorHue <= 25 || errorHue >= 330, `error hue ${errorHue} must be crimson`);

  assert.equal(brainOrbState("IDLE"), "idle");
  assert.equal(brainOrbState("working"), "working");
  assert.equal(brainOrbState("bogus"), "idle");
  assert.equal(brainOrbPalette("warning").state, "warning");

  const css = read("ui/src/cockpit/cockpit.css");
  assert.match(css, /data-brain-state="working"[\s\S]*?gi-brain-ring/);
  assert.match(css, /data-brain-state="error"/);
  assert.match(css, /--brain-hue/);
  assert.match(css, /data-theme="light"[\s\S]{0,240}data-brain-state="idle"/);
  assert.match(css, /data-brain-state="warning"[\s\S]{0,240}opacity: 0\.62/);
  const star = read("ui/src/cockpit/miniTopo.ts");
  assert.match(star, /brainOrbPalette/);
  assert.match(star, /dataset\.brainState/);
  assert.match(star, /brainState: palette\.state/);
});

test("fixture brain states normalize to idle/working/warning/error", async () => {
  for (const state of ["idle", "working", "warning", "error"] as const) {
    const { state: cockpit } = await fixtureState(`v5_brain_${state}`);
    assert.equal(cockpit.brain.state, state);
    assert.equal(cockpit.brain.active_subagents, cockpit.brain.activeSubagents);
  }
  const { state: cockpit } = await fixtureState("v5_showcase");
  const settledNode = cockpit.nodes.find((node) => node.id === "v5-hist-02");
  assert.deepEqual(settledNode?.dependsOn, ["v5-hist-01"]);
  assert.equal(settledNode?.batchId, "wave-1");
  assert.ok((settledNode?.startedAt ?? 0) > 0);
  assert.ok((settledNode?.endedAt ?? 0) > (settledNode?.startedAt ?? 0));
  assert.ok((settledNode?.createdAt ?? 0) > 0);

  const derived = normalizeBrain(
    {},
    {
      lifecycle: "running",
      activeSubagents: 2,
      usedPct: 10,
      warnPct: 60,
      ttlRisk: false,
      pendingCount: 0,
      attentionOpenCount: 0,
    },
  );
  assert.equal(derived.state, "working");
  const override = normalizeBrain(
    { brain: { state: "idle", brain_active: false, active_subagents: 1 } },
    {
      lifecycle: "idle",
      activeSubagents: 0,
      usedPct: 10,
      warnPct: 60,
      ttlRisk: false,
      pendingCount: 0,
      attentionOpenCount: 0,
    },
  );
  assert.equal(override.state, "working", "active_subagents always wins over a stale idle label");
});

/* ------------------------------------------------------------------ *
 * 2. Chinese/English dictionary parity
 * ------------------------------------------------------------------ */

test("zh and en dictionaries keep 100% key parity and natural English", () => {
  assert.deepEqual(Object.keys(ZH).sort(), Object.keys(EN).sort());

  // Language names are the only intentional CJK values in the English copy.
  const allowedCjkKeys = new Set(["settings.language.zh"]);
  for (const [key, value] of Object.entries(EN)) {
    if (allowedCjkKeys.has(key)) continue;
    assert.doesNotMatch(
      value,
      /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/u,
      `EN["${key}"] must not contain CJK characters: ${value}`,
    );
  }

  setLanguage("en");
  assert.equal(t("star.settledCount", { n: 27 }), "Settled · 27");
  assert.equal(t("star.openGraph"), "Toggle graph ›");
  assert.equal(t("graph.title"), "Execution graph");
  assert.equal(t("graph.brainWorking"), "Brain · Working");
  setLanguage("auto");
});

/* ------------------------------------------------------------------ *
 * 3. Decluttered top bar + Developer Tools gate
 * ------------------------------------------------------------------ */

test("top bar has only the session title and settings button", () => {
  const side = read("ui/src/sidePanel.ts");
  assert.doesNotMatch(side, /data-side-live|side-live|side-view-toggle|data-cockpit-view/);
  assert.match(side, /data-session-title/);
  assert.match(side, /data-side-settings/);
  assert.doesNotMatch(side, /data-refresh-now|side-refresh/);
  assert.match(side, /data-side-tabs[^>]*hidden/);
  assert.match(side, /tabBar\.hidden = !this\.developerToolsEnabled/);
  assert.match(side, /!this\.developerToolsEnabled && requested !== "flow" \? "flow" : requested/);
  const styles = read("ui/src/styles.css");
  assert.doesNotMatch(styles, /\.side-view-toggle|\.side-live\b|\.side-refresh\b/);
  assert.match(styles, /\.side-tabs\[hidden\]\s*\{\s*display: none;/);
});

test("Developer Tools switch hides or reveals Trajectory/Statistics tabs", async () => {
  const { state, respond } = await fixtureState();
  setLanguage("zh");
  assert.equal(state.settings.developerToolsEnabled, false, "defaults to hidden");
  const off = renderSettingsMarkup(state);
  assert.match(off, /开发者工具/);
  assert.match(off, /data-setting="developer-tools"/);
  assert.match(off, /<button class="gi-switch"[^>]*role="switch" aria-checked="false"[^>]*data-setting="developer-tools"/);
  assert.match(off, /显示「轨迹」与「统计」标签页/);

  const onState = {
    ...state,
    settings: { ...state.settings, developerToolsEnabled: true },
  };
  const on = renderSettingsMarkup(onState);
  assert.match(on, /<button class="gi-switch is-on"[^>]*role="switch" aria-checked="true"[^>]*data-setting="developer-tools"/);
  assert.match(on, /class="gi-switch is-on"/);

  respond("v5_showcase", "side_panel", "app_job_action", {
    action: "update_settings",
    settings: { developer_tools_enabled: true },
  });
  const next = respond("v5_showcase", "side_panel", "app_job_action", { action: "get_cockpit_state" });
  assert.equal(normalizeCockpitState(next.structuredContent).settings.developerToolsEnabled, true);

  setLanguage("en");
  assert.match(renderSettingsMarkup(onState), /Show Trajectory &amp; Statistics tabs/);
  setLanguage("auto");
});

/* ------------------------------------------------------------------ *
 * 4. Full settled micro-gem grid and graph navigation
 * ------------------------------------------------------------------ */

test("all settled tasks render as a wrapped 12-column gem grid", async () => {
  const { state } = await fixtureState();
  const settledNodes = state.nodes.filter((node) => node.id !== "brain").filter((node) =>
    node.attention.resolved === true ||
    /^(completed|succeeded|success|done|cancelled|canceled|archived)$/.test((node.status || "").toLowerCase()),
  );
  assert.ok(settledNodes.length >= 20, "v5 fixture must exercise the full grid");
  assert.ok(settledNodes.some((node) => node.attention.resolvedBy === "superseded"));
  assert.ok(settledNodes.some((node) => node.attention.resolvedBy === "dismissed"));
  assert.ok(settledNodes.some((node) => node.attention.resolvedBy === "retry"));
  assert.ok(settledNodes.some((node) => node.attention.resolvedBy === "downstream"));

  const settled = Array.from({ length: 31 }, (_, index) => ({
    id: `settled-${index}`,
    tier: "settled" as const,
  }));
  const layout: StarMapLayout = computeStarMapLayout({
    width: 440,
    brain: { id: "brain", tier: "brain" },
    active: [{ id: "run", tier: "active" }],
    settled,
  });
  const gems = layout.nodes.filter((node) => node.tier === "settled");
  assert.equal(gems.length, 31, "every settled task must be rendered, never collapsed");
  assert.equal(layout.cluster, null);
  assert.equal(layout.overflow.length, 0);
  assert.equal(layout.gemColumns, 12);
  assert.equal(layout.gemRows, 3);
  assert.ok(layout.height >= 380);
  assert.ok(gems.every((gem) => gem.size === STAR_GEM_SIZE));
  assert.equal(starLayoutStaysInside(layout), true);
  const rowTops = [...new Set(gems.map((gem) => Math.round(gem.y)))];
  assert.equal(rowTops.length, 3, "gems align into clean rows");

  const star = read("ui/src/cockpit/miniTopo.ts");
  assert.doesNotMatch(star, /data-star-cluster|STAR_MAX_INDIVIDUAL_GEMS/);
  assert.match(star, /data-star-settled-open/);
  assert.match(star, /star\.settledCount/);
  assert.match(star, /onOpenFull\?: \(nodeId\?: string\) => void/);
  assert.match(star, /this\.onOpenFull\?\.\(target\.id\)/);

  const view = read("ui/src/cockpit/cockpitView.ts");
  assert.match(view, /data-graph-accordion-toggle/);
  assert.match(view, /onOpenFull: \(nodeId\) => this\.openGraph\(nodeId\)/);
  assert.doesNotMatch(view, /onBack: \(\) => this\.setView\("star"\)/);
  const graph = read("ui/src/cockpit/gitGraphView.ts");
  assert.doesNotMatch(graph, /data-graph-back|graph\.backToStar/);
  assert.match(graph, /revealTask/);
  assert.match(graph, /scrollIntoView/);
});

/* ------------------------------------------------------------------ *
 * 5. Popover pin button + no orb second-click pinning
 * ------------------------------------------------------------------ */

test("popover is hover-only and read-only while node clicks reveal the graph", () => {
  const source = read("ui/src/cockpit/miniTopo.ts");
  assert.doesNotMatch(source, /data-pop-pin|data-pop-close|data-pop-dismiss|data-pop-takeover|data-pop-file|pinnedId/);

  const clickBody = source.slice(source.indexOf("private onCanvasClick"), source.indexOf("private onBlankClick"));
  assert.match(clickBody, /onOpenFull\?\.\(target\.id\)/);
  assert.match(source, /HOVER_INTENT_MS/);
  assert.match(source, /event\.key === "Escape"/);
  assert.match(source, /scheduleClose/);
  assert.doesNotMatch(source, /scrollIntoView/);

  const css = read("ui/src/cockpit/cockpit.css");
  assert.doesNotMatch(css, /\.gi-pop-pin|\.gi-pop-head-actions/);
  assert.match(css, /\.gi-star-gem\.is-hovered/);
});

/* ------------------------------------------------------------------ *
 * 6. Git Graph fork + solid merge-back
 * ------------------------------------------------------------------ */

function node(id: string, start: number, end: number | null, deps: string[] = []): CockpitNode {
  const active = end === null;
  return {
    id,
    title: id,
    subtitle: "",
    vendor: "dsh",
    provider: "deepseek",
    model: "",
    orbState: active ? "executing" : "completed",
    tone: active ? "run" : "pass",
    pill: "",
    col: 1,
    row: 0,
    jobId: id,
    status: active ? "running" : "completed",
    gateStatus: "missing",
    diffStat: "",
    elapsedSec: end === null ? 0 : end - start,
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
    attention: {
      active: false,
      code: "",
      sourceJobId: "",
      resolved: false,
      resolvedBy: "",
      resolvedByJobId: "",
      resolvedAt: null,
    },
    dependsOn: deps,
    createdAt: start,
    startedAt: start,
    finishedAt: end,
    endedAt: end,
    batchId: "b",
    failure_code: null,
    failure_duration_sec: null,
    failure_touched_files: false,
    failure_detail: null,
  };
}

test("Git Graph forks roots near their own row, staggers lanes and merges leaves", () => {
  const brain = { ...node("brain", 0, null), status: "idle", tone: "queued" as const, orbState: "queued" as const };
  const a = node("a", 0, 10);
  const b = node("b", 40, 50);
  const e = node("e", 5, 15);
  const c = node("c", 10, 20, ["a"]);
  const d = node("d", 25, 35, ["c"]);
  const assignment = assignGraphLanes([brain, a, b, e, c, d], []);
  const byId = assignment.byId;
  assert.equal(byId.get("a")?.lane, 1);
  assert.equal(byId.get("b")?.lane, 3, "consecutive independent roots stagger across lanes a/e/b");
  assert.notEqual(byId.get("e")?.lane, 1, "overlapping roots occupy parallel lanes");
  assert.notEqual(byId.get("b")?.lane, byId.get("a")?.lane, "independent tasks never share the same track");
  assert.notEqual(byId.get("b")?.colorIndex, byId.get("a")?.colorIndex, "independent tasks get distinct branch colors");
  assert.equal(byId.get("c")?.lane, byId.get("a")?.lane, "depends_on child continues on the same lane");
  assert.equal(byId.get("c")?.colorIndex, byId.get("a")?.colorIndex, "causal continuation keeps the lineage color");
  assert.equal(byId.get("a")?.origin, "trunk");
  assert.equal(byId.get("b")?.origin, "trunk");

  const bRow = { id: "b", top: 120, height: 34 };
  const origin = branchOrigin(byId.get("b") as GraphLaneNode, byId, new Map([["b", bRow]]));
  assert.ok(origin);
  // The branch lane starts at the node center: the upward fork curve owns the
  // whole vertical span below it, so no stub is drawn over the curve.
  assert.equal(origin?.parentY, 137, "branch lane starts at the first node's center");
  assert.equal(origin?.parentId, null);
  const forkFrom = rootForkFromY(bRow, new Map([["b", bRow]]));
  assert.ok(forkFrom > 137, "the fork curve starts below the node center");
  assert.ok(forkFrom - 137 >= GRAPH_TRUNK_FORK_MIN_SPAN, "the fork rises a visible span");

  // A hands off to C on the same lane; D is the terminal leaf and merges back.
  assert.equal(byId.get("a")?.merge, false);
  assert.equal(byId.get("a")?.handoff, true);
  assert.equal(byId.get("d")?.merge, true);
  const merges = assignment.links.filter((link) => link.kind === "merge");
  assert.ok(merges.some((link) => link.from === "d" && link.toLane === 0));
  assert.ok(!merges.some((link) => link.from === "c"), "same-lane handoff does not merge back early");

  // Metrics follow the rendered newest-at-top row order.
  const rows = assignment.nodes.map((item, index) => ({
    id: item.id,
    top: index * 40,
    height: 40,
  }));
  const segments = laneSegments(rows, assignment);
  assert.equal(segments.filter((segment) => segment.kind === "trunk").length, 1);
  assert.ok(segments.some((segment) => segment.lane === 1 && segment.kind === "branch"));
  const bFork = branchOrigin(byId.get("b") as GraphLaneNode, byId, new Map(rows.map((row) => [row.id, row])));
  const bRowMetrics = rows.find((row) => row.id === "b");
  assert.ok(bFork);
  assert.equal(bFork?.parentY, graphRowCenterY(bRowMetrics as (typeof rows)[number]), "lane starts at the node center");
  const curveStart = rootForkFromY(bRowMetrics as (typeof rows)[number], new Map(rows.map((row) => [row.id, row])));
  assert.ok(curveStart > bFork!.parentY, "the fork curve starts below the node center");
  assert.ok(curveStart >= 0);

  const view = read("ui/src/cockpit/gitGraphView.ts");
  assert.match(view, /origin === "trunk"/);
  assert.match(view, /is-fork/);
  assert.match(view, /is-merge/);
  assert.match(view, /gi-lane-merge-dot/);
  assert.match(view, /if \(link\.kind === "spawn"\) continue/);
  const css = read("ui/src/cockpit/cockpit.css");
  assert.match(css, /\.gi-lane-link\.is-merge \{[\s\S]*?stroke-width: 1\.6/);
  assert.match(css, /stroke-dasharray: none/);
});

test("Git Graph renders newest-at-top while a child stays above every parent", () => {
  const brain = { ...node("brain", 0, null), status: "idle", tone: "queued" as const, orbState: "queued" as const };
  const early = node("early", 0, 10);
  const lateDependency = node("late-dependency", 30, 40);
  const child = node("child", 20, 50, ["late-dependency"]);
  const assignment = assignGraphLanes([brain, child, lateDependency, early], []);
  const rows = assignment.nodes.map((item) => item.id);
  assert.equal(rows[rows.length - 1], "brain", "Main session sits at the very bottom");
  assert.equal(assignment.byId.get("brain")?.row, assignment.nodes.length - 1);
  assert.ok(rows.indexOf("child") < rows.indexOf("late-dependency"), "a child is above its parent");
  assert.ok(rows.indexOf("late-dependency") < rows.indexOf("early"), "newer tasks sit above older ones");
});

test("Git Graph main session badge follows state.brain.state", () => {
  setLanguage("zh");
  assert.equal(brainGraphStatus("idle").label, "主脑 · 空闲");
  assert.equal(brainGraphStatus("working").label, "主脑 · 工作中");
  assert.equal(brainGraphStatus("warning").label, "主脑 · 预警");
  assert.equal(brainGraphStatus("error").label, "主脑 · 待处理");

  setLanguage("en");
  assert.equal(brainGraphStatus("idle").label, "Brain · Idle");
  assert.equal(brainGraphStatus("working").label, "Brain · Working");
  assert.equal(brainGraphStatus("warning").label, "Brain · Warning");
  assert.equal(brainGraphStatus("error").label, "Brain · Attention");
  setLanguage("auto");
});

/* ------------------------------------------------------------------ *
 * 7. Star Map dependency lineage
 * ------------------------------------------------------------------ */

test("Star Map keeps depends_on edges between primary and settled nodes", () => {
  const layout = computeStarMapLayout({
    width: 440,
    brain: { id: "brain", tier: "brain" },
    active: [
      { id: "plan", tier: "active" },
      { id: "impl", tier: "active" },
    ],
    settled: [{ id: "explore", tier: "settled" }],
  });
  const edges = starDependencyEdges(
    [
      { id: "brain", dependsOn: [] },
      { id: "explore", dependsOn: [] },
      { id: "impl", dependsOn: ["plan", "explore"] },
    ],
    layout,
  );
  assert.deepEqual(edges, [
    { from: "plan", to: "impl", kind: "primary" },
    { from: "explore", to: "impl", kind: "lineage" },
  ]);
  const star = read("ui/src/cockpit/miniTopo.ts");
  assert.match(star, /node\.dependsOn/);
  assert.match(star, /is-dependency/);
  assert.match(star, /is-lineage/);
  assert.match(star, /data-edge-from/);
  assert.match(star, /popover\.dependsOn/);
  assert.match(star, /popover\.blocks/);
});
