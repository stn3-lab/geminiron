// Frontend Phase 3: dual-bar scorecard, two-tier Star Map, Git Graph lanes,
// floating popover, settings/i18n and native file URIs.
/// <reference lib="dom" />

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { normalizeCockpitState } from "../ui/src/cockpit/cockpitContract";
import {
  computeStarMapLayout,
  starLayoutStaysInside,
  starTierFor,
  STAR_ALERT_SIZE,
  STAR_ACTIVE_SIZE,
  STAR_BRAIN_SIZE,
  STAR_MIN_HEIGHT,
} from "../ui/src/cockpit/topoLayout";
import { stackedBarGeometry, comparisonScaleMax, formatCompactTokens, renderDualBarScorecard } from "../ui/src/cockpit/scorecard";
import {
  assignGraphLanes,
  branchOrigin,
  graphRowCenterY,
  laneSegments,
  toggleAccordion,
  type GraphLaneAssignment,
  type GraphRowMetrics,
} from "../ui/src/cockpit/gitGraph";
import { renderSettingsMarkup, SETTINGS_SECTION_KEYS } from "../ui/src/cockpit/settingsView";
import { buildFileUri, isMethodNotFound } from "../ui/src/cockpit/fileUri";
import { HOVER_INTENT_MS } from "../ui/src/cockpit/miniTopo";
import { i18n, resolveLanguage, setLanguage, t } from "../ui/src/i18n";

function read(relative: string): string {
  return fs.readFileSync(path.join(process.cwd(), relative), "utf8");
}

async function fixtureState(scenario = "complex_swarm") {
  const { createFixtureResponder } = await import(pathToFileURL(path.resolve("ui/dev/fixtures.mjs")).href);
  const respond = createFixtureResponder();
  const response = respond(scenario, "side_panel", "app_job_action", { action: "get_cockpit_state" });
  return normalizeCockpitState(response.structuredContent);
}

/* ------------------------------------------------------------------ *
 * 1. Equal-scale dual bars
 * ------------------------------------------------------------------ */

test("scorecard uses one shared scale and stacks cached vs net-new", () => {
  const comparison = {
    main: { totalTokens: 1_000, cachedTokens: 400, uncachedInputTokens: 500, outputTokens: 100, cacheHitRate: 44.4, calls: 3, hasData: true },
    subagents: { totalTokens: 500, cachedTokens: 100, uncachedInputTokens: 350, outputTokens: 50, cacheHitRate: 22.2, jobCount: 4, toolCalls: 19, hasData: true },
  };
  assert.equal(comparisonScaleMax(comparison), 1_000);
  const main = stackedBarGeometry(comparison.main, 1_000);
  const sub = stackedBarGeometry(comparison.subagents, 1_000);
  assert.equal(main.totalPct, 100);
  assert.equal(sub.totalPct, 50);
  assert.equal(main.cachedSharePct, 40);
  assert.equal(main.netSharePct, 60);
  assert.equal(sub.cachedSharePct, 20);
  assert.equal(sub.netSharePct, 80);
  assert.equal(formatCompactTokens(128_000), "128k");
  assert.equal(formatCompactTokens(1_250_000), "1.3M");

  const markup = renderDualBarScorecard(comparison);
  assert.match(markup, /data-score-row="brain"/);
  assert.match(markup, /data-score-row="subagents"/);
  assert.match(markup, /width:50\.000%/);
  assert.match(markup, /4 个子代理 · 19 次工具/);
  assert.match(markup, /3 轮对话 · 派发 4 次子代理/);
  assert.equal((markup.match(/class="gi-dual-track"/g) ?? []).length, 2);
  assert.equal((markup.match(/class="gi-dual-head"/g) ?? []).length, 2);
  assert.match(read("ui/src/cockpit/cockpit.css"), /min-width: 6px/);
});

test("empty scorecard is graceful in both languages", () => {
  const empty = {
    main: { totalTokens: 0, cachedTokens: 0, uncachedInputTokens: 0, outputTokens: 0, cacheHitRate: null, calls: 0, hasData: false },
    subagents: { totalTokens: 0, cachedTokens: 0, uncachedInputTokens: 0, outputTokens: 0, cacheHitRate: null, jobCount: 0, toolCalls: 0, hasData: false },
  };
  setLanguage("zh");
  assert.match(renderDualBarScorecard(empty), /等待首个任务/);
  setLanguage("en");
  assert.match(renderDualBarScorecard(empty), /Waiting for first task/);
  setLanguage("auto");
});

/* ------------------------------------------------------------------ *
 * 2. Two-tier Star Map
 * ------------------------------------------------------------------ */

function settledNodes(count: number) {
  return Array.from({ length: count }, (_, index) => ({ id: `done-${index}`, tier: "settled" as const }));
}

test("star map classifies brain, active, unresolved alert and resolved failure", () => {
  assert.equal(starTierFor({ id: "brain", jobId: "" }), "brain");
  assert.equal(starTierFor({ id: "run", jobId: "j1", status: "running", tone: "run" }), "active");
  assert.equal(
    starTierFor({ id: "alert", jobId: "j2", status: "failed", tone: "fail", attention: { active: true } }),
    "alert",
  );
  assert.equal(
    starTierFor({ id: "fixed", jobId: "j3", status: "failed", tone: "fail", attention: { active: false, resolved: true } }),
    "settled",
  );
  assert.equal(starTierFor({ id: "done", jobId: "j4", status: "completed", tone: "pass" }), "settled");
  assert.equal(starTierFor({ id: "cancel", jobId: "j5", status: "cancelled", tone: "queued" }), "settled");
  assert.equal(STAR_ALERT_SIZE, Math.round(STAR_ACTIVE_SIZE * 0.72));
});

test("star map keeps every settled gem in a tidy multi-row grid without clipping", () => {
  for (const width of [440, 760]) {
    const layout = computeStarMapLayout({
      width,
      brain: { id: "brain", tier: "brain" },
      active: Array.from({ length: 5 }, (_, index) => ({ id: `run-${index}`, tier: "active" as const })),
      alerts: [
        { id: "alert-1", tier: "alert" as const },
        { id: "alert-2", tier: "alert" as const },
      ],
      settled: settledNodes(50),
    });
    assert.equal(layout.nodes.filter((node) => node.tier === "settled").length, 50);
    assert.equal(layout.cluster, null, "the 早期已完成 collapse pill is gone");
    assert.equal(layout.overflow.length, 0);
    assert.ok(layout.gemRows >= 5, "50 gems wrap into multiple rows");
    assert.equal(layout.gemColumns, 12);
    assert.ok(layout.settledBottom > layout.settledTop);
    assert.equal(starLayoutStaysInside(layout), true, `clipping at ${width}px`);
    assert.ok(layout.safe.left >= 14 && layout.width - layout.safe.right >= 14);
    assert.ok(layout.height - layout.safe.bottom >= 14);
    for (const node of layout.nodes) {
      assert.ok(node.bounds.left >= layout.safe.left);
      assert.ok(node.bounds.right <= layout.safe.right);
      assert.ok(node.bounds.top >= layout.safe.top);
      assert.ok(node.bounds.bottom <= layout.safe.bottom);
    }
  }
});

test("star map gives unresolved alerts a medium orb on the primary stage", () => {
  const layout = computeStarMapLayout({
    width: 440,
    brain: { id: "brain", tier: "brain" },
    active: [{ id: "run", tier: "active" }],
    alerts: [{ id: "alert", tier: "alert" }],
  });
  const alert = layout.nodes.find((node) => node.id === "alert");
  const active = layout.nodes.find((node) => node.id === "run");
  assert.ok(alert && active);
  assert.ok(alert.size < active.size, "alert orb must be smaller than an active orb");
  assert.ok(alert.y <= layout.primaryBottom);
  assert.ok(layout.settledTop >= layout.primaryBottom);
});

test("star map keeps the Brain (with its context badge) clear of every primary orb at 440px and 760px", () => {
  const overlaps = (a: { bounds: { left: number; right: number; top: number; bottom: number } }, b: typeof a): boolean =>
    !(
      a.bounds.right <= b.bounds.left ||
      b.bounds.right <= a.bounds.left ||
      a.bounds.bottom <= b.bounds.top ||
      b.bounds.bottom <= a.bounds.top
    );

  for (const width of [440, 760]) {
    const layout = computeStarMapLayout({
      width,
      brain: { id: "brain", tier: "brain" },
      active: Array.from({ length: 3 }, (_, index) => ({ id: `run-${index}`, tier: "active" as const })),
      alerts: [{ id: "alert-1", tier: "alert" as const }],
      settled: settledNodes(8),
    });
    const brain = layout.nodes.find((node) => node.id === "brain");
    const primary = layout.nodes.filter((node) => node.tier === "active" || node.tier === "alert");
    assert.ok(brain, `brain missing at ${width}px`);
    assert.equal(primary.length, 4, `primary orbs missing at ${width}px`);
    assert.ok(Math.abs(brain.x - width / 2) <= 0.5, "Brain must be centered horizontally");
    assert.ok(layout.height >= STAR_MIN_HEIGHT, "Star Map must use vertical breathing room");
    assert.ok(
      brain.bounds.bottom - (brain.y + brain.size / 2) >= 20,
      "Brain bounds must reserve room for the context badge",
    );

    for (const node of primary) {
      assert.equal(overlaps(brain, node), false, `Brain overlaps ${node.id} at ${width}px`);
      assert.ok(
        node.bounds.top >= brain.bounds.bottom,
        `primary orb ${node.id} must sit below the Brain badge at ${width}px`,
      );
      const distance = Math.hypot(node.x - brain.x, node.y - brain.y);
      assert.ok(
        distance >= brain.size / 2 + node.size / 2 + 24,
        `${node.id} is only ${distance.toFixed(1)}px from the Brain at ${width}px`,
      );
      for (const field of ["left", "right", "top", "bottom"] as const) {
        const value = node.bounds[field];
        if (field === "left") assert.ok(value >= layout.safe.left, `${node.id} left edge at ${width}px`);
        if (field === "right") assert.ok(value <= layout.safe.right, `${node.id} right edge at ${width}px`);
        if (field === "top") assert.ok(value >= layout.safe.top, `${node.id} top edge at ${width}px`);
        if (field === "bottom") assert.ok(value <= layout.safe.bottom, `${node.id} bottom edge at ${width}px`);
      }
    }

    for (let left = 0; left < primary.length; left += 1) {
      for (let right = left + 1; right < primary.length; right += 1) {
        const a = primary[left] as (typeof primary)[number];
        const b = primary[right] as (typeof primary)[number];
        assert.equal(overlaps(a, b), false, `${a.id} overlaps ${b.id} at ${width}px`);
        assert.ok(
          Math.hypot(a.x - b.x, a.y - b.y) >= a.size / 2 + b.size / 2 + 24,
          `primary orbs ${a.id}/${b.id} are too close at ${width}px`,
        );
      }
    }
  }

  assert.equal(STAR_BRAIN_SIZE, 68);
  assert.equal(STAR_ACTIVE_SIZE, 58);
});

/* ------------------------------------------------------------------ *
 * 3. Execution Graph lanes + accordion
 * ------------------------------------------------------------------ */

test("git graph keeps lane 0 as trunk, reuses lanes and merges settled branches", async () => {
  const state = await fixtureState();
  const assignment = assignGraphLanes(state.nodes, state.edges);
  const brain = assignment.byId.get("brain");
  assert.equal(brain?.lane, 0);
  assert.equal(assignment.laneCount, Math.max(...assignment.nodes.map((node) => node.lane)) + 1);
  assert.ok(assignment.nodes.filter((node) => node.id !== "brain").every((node) => node.lane >= 1));
  assert.ok(assignment.links.some((link) => link.from === "brain" && link.kind === "spawn"));
  assert.ok(assignment.nodes.some((node) => node.alert));
  assert.ok(assignment.nodes.some((node) => node.resolvedFailure));

  const base = {
    vendor: "dsh" as const,
    provider: "deepseek" as const,
    orbState: "completed" as const,
    gateStatus: "missing" as const,
    status: "completed",
    attention: { active: false, code: "", sourceJobId: "", resolved: false, resolvedBy: "", resolvedByJobId: "", resolvedAt: null },
    dependsOn: [], createdAt: 0, startedAt: 0, finishedAt: 10, endedAt: 10, batchId: "b",
    attemptCount: 1, attempts: [], activity: "", summary: "", note: "", gates: [], review: null, files: [], logTail: [],
    col: 1 as const, row: 0, elapsedSec: 10, tokens: 0, cacheHit: null, effectiveCwd: "", projectRoot: "", diffStat: "",
    title: "root", subtitle: "", model: "", pill: "", tone: "pass" as const, jobId: "j",
    failure_code: null, failure_duration_sec: null, failure_touched_files: false, failure_detail: null,
  };
  const synthetic = assignGraphLanes(
    [
      { ...base, id: "brain", jobId: "", status: "idle", tone: "queued" as const, col: 0 as const },
      { ...base, id: "a", jobId: "a" },
      { ...base, id: "b", jobId: "b", startedAt: 20, finishedAt: 30, endedAt: 30, createdAt: 20, dependsOn: [] },
    ],
    [],
  );
  assert.ok(
    synthetic.links.some((link) => link.kind === "merge" && link.from === "a"),
    "terminal leaf roots merge back into the trunk",
  );
});

test("dynamic row heights keep the trunk continuous and branch spans exact", () => {
  const base = new Set<string>();
  assert.deepEqual([...toggleAccordion(base, "a")], ["a"]);
  assert.deepEqual([...toggleAccordion(toggleAccordion(base, "a"), "a")], []);
  // Newest-at-top: c is the newest leaf, a the oldest root.
  const rows = [
    { id: "c", top: 0, height: 34 },
    { id: "b", top: 34, height: 92 },
    { id: "a", top: 126, height: 34 },
  ];
  const assignment = {
    nodes: [
      { id: "a", lane: 0, parentIds: [], colorIndex: 0 },
      { id: "b", lane: 1, parentIds: ["a"], colorIndex: 1 },
      { id: "c", lane: 2, parentIds: ["b"], colorIndex: 2 },
    ],
  } as unknown as Pick<GraphLaneAssignment, "nodes">;
  const segments = laneSegments(rows, assignment);
  const trunk = segments.filter((segment) => segment.kind === "trunk");
  assert.equal(trunk.length, 1, "the trunk is one continuous spine");
  // No brain row in this synthetic stack: lane 0 belongs to root `a`, so the
  // trunk spans the topmost task center down to the oldest root's center.
  assert.equal(trunk[0]?.top, 17);
  assert.equal(trunk[0]?.bottom, 143);
  const laneOne = segments.filter((segment) => segment.lane === 1);
  const laneTwo = segments.filter((segment) => segment.lane === 2);
  // Upward flow: each branch segment runs from the child dot up to its parent.
  assert.deepEqual(laneOne, [{ lane: 1, top: 57, bottom: 131, kind: "branch", colorIndex: 1 }]);
  assert.deepEqual(laneTwo, [{ lane: 2, top: 17, bottom: 45, kind: "branch", colorIndex: 2 }]);
});

test("git graph child lane segments never span outside their branch lifetime", async () => {
  const state = await fixtureState();
  const assignment = assignGraphLanes(state.nodes, state.edges);
  const rowById = new Map(
    state.nodes.map((node, index) => [node.id, { id: node.id, top: index * 40, height: 40 }]),
  );
  const rows = [...rowById.values()];
  const totalHeight = rows.length * 40;
  const centerY = (row: GraphRowMetrics): number => graphRowCenterY(row);
  const originByChild = new Map(
    assignment.nodes.map((node) => [node.id, branchOrigin(node, assignment.byId, rowById)]),
  );
  const branchStart = (node: (typeof assignment.nodes)[number]): number => {
    const origin = originByChild.get(node.id);
    return origin ? origin.parentY + origin.elbow : 0;
  };
  const segments = laneSegments(rows, assignment);

  const trunk = segments.filter((segment) => segment.kind === "trunk");
  assert.equal(trunk.length, 1);
  const brainRow = rowById.get("brain");
  assert.ok(brainRow, "the live fixture includes the brain row");
  const brainY = centerY(brainRow!);
  assert.equal(trunk[0]?.bottom, brainY, "trunk stops exactly at the Main-session dot");
  assert.ok((trunk[0]?.top ?? 0) >= 0);
  assert.ok((trunk[0]?.top ?? 0) <= brainY);

  const branch = segments.filter((segment) => segment.kind === "branch");
  assert.ok(branch.length > 0, "child branches must still draw while alive");

  const expected: Array<{ lane: number; top: number; bottom: number }> = [];
  for (const node of assignment.nodes) {
    if (node.lane === 0) continue;
    // A fan-in join deliberately has no owned lane above its dot: every parent
    // draws a full converging curve instead of a vertical stub.
    if (node.fanIn) continue;
    const row = rowById.get(node.id);
    if (!row) continue;
    const start = branchStart(node);
    const end = centerY(row);
    if (end - start > 0.5) expected.push({ lane: node.lane, top: start, bottom: end });
  }
  assert.equal(branch.length, expected.length);
  for (const segment of branch) {
    assert.ok(
      expected.some(
        (span) =>
          span.lane === segment.lane &&
          Math.abs(span.top - segment.top) < 0.01 &&
          Math.abs(span.bottom - segment.bottom) < 0.01,
      ),
      `lane ${segment.lane} segment ${segment.top}-${segment.bottom} escapes its branch lifetime`,
    );
    // A full-height child bar is the old "guitar string" defect.
    assert.ok(segment.top > 0, `lane ${segment.lane} starts above its branch-out row`);
    assert.ok(segment.bottom < totalHeight, `lane ${segment.lane} runs past its last live row`);
    for (const row of rows) {
      const y = centerY(row);
      if (y < segment.top - 0.01 || y > segment.bottom + 0.01) continue;
      const alive = assignment.nodes.some((node) => {
        if (node.lane !== segment.lane) return false;
        const nodeRow = rowById.get(node.id);
        if (!nodeRow) return false;
        return y >= branchStart(node) - 0.01 && y <= centerY(nodeRow) + 0.01;
      });
      assert.ok(alive, `lane ${segment.lane} is drawn at row ${row.id} while the branch is dead`);
    }
  }
});

/* ------------------------------------------------------------------ *
 * 4. Popover hover/pin, no jump scrolling
 * ------------------------------------------------------------------ */

test("orb popover is a read-only 150ms hover preview with no pin or actions", () => {
  assert.equal(HOVER_INTENT_MS, 150);
  const source = read("ui/src/cockpit/miniTopo.ts");
  assert.match(source, /setTimeout\(\(\) => \{[\s\S]{0,120}HOVER_INTENT_MS/);
  assert.match(source, /event\.key === "Escape"/);
  assert.match(source, /positionPopover/);
  assert.doesNotMatch(source, /pinnedId|data-pop-pin|data-pop-close|data-pop-dismiss|data-pop-takeover|data-pop-file/);
  assert.match(source, /failureBannerMarkup/);
  assert.match(source, /starConnectedComponent/);
});

/* ------------------------------------------------------------------ *
 * 5. Settings + i18n
 * ------------------------------------------------------------------ */

test("settings exposes every section and switches zh/en live", async () => {
  const state = await fixtureState();
  setLanguage("zh");
  const zh = renderSettingsMarkup(state);
  for (const key of SETTINGS_SECTION_KEYS) assert.ok(key.length > 0);
  assert.equal((zh.match(/class="gi-settings-section"/g) ?? []).length, 9);
  assert.match(zh, /外观/);
  assert.match(zh, /调度粒度/);
  assert.match(zh, /Hook 安全护栏/);
  assert.match(zh, /data-setting="strict-delegate"/);
  assert.match(zh, /data-setting="poll-guard"/);
  assert.match(zh, /data-reset-defaults/);
  assert.match(zh, /上下文预警/);
  assert.match(zh, /TTL 缓存预警/);
  assert.match(zh, /本地 Agent 状态/);
  assert.match(zh, /界面语言/);
  assert.match(zh, /data-gran-opt="coarse"/);
  assert.match(zh, /data-range="warn"/);
  assert.match(zh, /data-range="critical"/);
  assert.match(zh, /data-setting="ttl"/);
  assert.match(zh, /data-probe/);
  assert.match(zh, /data-language="auto"/);
  assert.match(zh, /开发者工具/);
  assert.match(zh, /data-setting="developer-tools"/);
  assert.match(zh, /左侧会话标题/);
  assert.match(zh, /data-setting="sidebar-title"/);
  assert.match(zh, /role="switch"[^>]*aria-checked="false"/);
  assert.match(zh, /gi-settings-secondary/);
  assert.equal((zh.match(/>✓ 默认</g) ?? []).length, 1, "only the active executor gets the filled default badge");
  assert.equal((zh.match(/>设为默认</g) ?? []).length, 2, "the other available executors get a Set-default action");

  const css = read("ui/src/cockpit/cockpit.css");
  assert.match(css, /\.gi-star-canvas \{[\s\S]*?min-height: 380px/);
  assert.match(css, /\.gi-star-settled-bar \{[\s\S]*?cursor: pointer/);
  assert.match(css, /\.gi-graph-row-head \{[\s\S]*?flex-wrap: wrap/);
  assert.match(css, /\.gi-graph-title \{[\s\S]*?text-overflow: ellipsis/);
  assert.match(css, /\.gi-switch \{[\s\S]*?width: 32px;[\s\S]*?height: 18px/);
  assert.match(css, /\.gi-switch\.is-on span \{[\s\S]*?left: 1px;[\s\S]*?translateX\(14px\)/);
  assert.match(css, /\.gi-settings-back \{[\s\S]*?border: 1px solid var\(--gi-p3-border\)/);

  setLanguage("en");
  assert.equal(t("settings.title"), "Settings");
  const en = renderSettingsMarkup(state);
  assert.match(en, /Appearance/);
  assert.match(en, /Delegation granularity/);
  assert.match(en, /Context alerts/);
  assert.match(en, /Cache TTL alert \(Est\.\)/);
  assert.match(en, /Local agents/);
  assert.match(en, /Language/);
  assert.match(en, /Developer Tools/);
  assert.match(en, /Show Trajectory &amp; Statistics tabs/);
  assert.match(en, /Re-check/);
  setLanguage("auto");
});

test("auto language follows host locale then falls back to zh for Chinese", () => {
  i18n.setHostLocale("en-US");
  assert.equal(i18n.setLanguage("auto"), "en");
  i18n.setHostLocale("zh-CN");
  assert.equal(i18n.setLanguage("auto"), "zh");
  assert.equal(resolveLanguage("auto", null, "zh-CN"), "zh");
  assert.equal(resolveLanguage("auto", null, "en-US"), "en");
  assert.equal(resolveLanguage("auto", "zh-TW", "en-US"), "zh");
  assert.equal(i18n.setLanguage("en"), "en");
  assert.equal(i18n.setLanguage("zh"), "zh");
  i18n.setHostLocale(null);
  setLanguage("auto");
});

/* ------------------------------------------------------------------ *
 * 6. Native file URI + host request
 * ------------------------------------------------------------------ */

test("toggle-aux-pane file URIs join cwd and encode every segment", () => {
  assert.equal(
    buildFileUri("src/ledger/refund.ts", "/workspace/acme-pay"),
    "file:///workspace/acme-pay/src/ledger/refund.ts",
  );
  assert.equal(
    buildFileUri("src/a b#c?.ts", "/workspace/acme pay/"),
    "file:///workspace/acme%20pay/src/a%20b%23c%3F.ts",
  );
  assert.equal(buildFileUri("/tmp/绝对 路径.ts"), "file:///tmp/%E7%BB%9D%E5%AF%B9%20%E8%B7%AF%E5%BE%84.ts");
  assert.equal(buildFileUri("C:\\work\\a b.ts", null), "file:///C:/work/a%20b.ts");
  assert.equal(buildFileUri("", "/workspace"), null);
  assert.equal(buildFileUri("src/a.ts", ""), "file:///src/a.ts");
  // Traversal may clean inside the project but must never escape it.
  assert.equal(buildFileUri("../outside.ts", "/workspace/acme-pay"), null);
  assert.equal(buildFileUri("src/../../outside.ts", "/workspace/acme-pay"), null);
  assert.equal(buildFileUri("/../../etc/passwd"), null);
  assert.equal(buildFileUri("src/../inside.ts", "/workspace/acme-pay"), "file:///workspace/acme-pay/inside.ts");
  // Only valid, local, fully encoded file:/// URIs leave this helper.
  assert.equal(buildFileUri("file:///tmp/a%20b%23c%3F.ts"), "file:///tmp/a%20b%23c%3F.ts");
  assert.equal(buildFileUri("file://relative/path.ts"), null);
  assert.equal(buildFileUri("https://example.com/a.ts"), null);
  assert.equal(isMethodNotFound({ code: -32601 }), true);
  assert.equal(isMethodNotFound("method not found"), true);
  assert.equal(isMethodNotFound(new Error("boom")), false);

  const adapter = read("ui/src/cockpit/sidePanelAdapter.ts");
  assert.match(adapter, /tabType: "fileView"/);
  assert.match(adapter, /uri/);
  assert.match(adapter, /com\.google\.antigravity\/toggle-aux-pane/);
  assert.match(adapter, /app\.request/);
});

/* ------------------------------------------------------------------ *
 * 7. Theme + contract payload
 * ------------------------------------------------------------------ */

test("host theme helpers run after connect and on host-context changes", () => {
  const main = read("ui/src/main.ts");
  assert.match(main, /applyDocumentTheme/);
  assert.match(main, /applyHostStyleVariables/);
  assert.match(main, /app\.onhostcontextchanged = \(context\) => applyHostAppearance\(context\)/);
  assert.match(main, /await app\.connect\(\)/);
  assert.match(main, /applyHostAppearance\(\)/);
  assert.match(main, /documentElement\.dataset\.theme = theme/);
  const side = read("ui/src/sidePanel.ts");
  assert.doesNotMatch(side, /side-view-toggle|data-cockpit-view=|data-side-live/);
  assert.match(side, /data-side-tabs/);
  assert.match(side, /developerToolsEnabled/);
  assert.doesNotMatch(side, /data-project-select|data-batch-select/);
});

test("contract preserves settings, executors, attention, cwd and comparison", async () => {
  const state = await fixtureState();
  assert.equal(state.settings.delegationGranularity, "balanced");
  assert.equal(state.settings.defaultExecutor, "dsh");
  assert.equal(state.settings.ttlWarningEnabled, true);
  assert.equal(state.executors.length, 3);
  assert.equal(state.attentionOpenCount, 1);
  const alert = state.nodes.find((node) => node.id === "claude-3104-d4");
  assert.equal(alert?.attention.active, true);
  assert.equal(alert?.effectiveCwd, "/workspace/acme-pay");
  const resolved = state.nodes.find((node) => node.id === "codex-3101-a1");
  assert.equal(resolved?.attention.resolved, true);
  assert.equal(resolved?.attention.resolvedBy, "downstream");
  assert.ok(state.scorecard.comparison.main.totalTokens > 0);
  assert.ok(state.scorecard.comparison.subagents.totalTokens > 0);
  assert.ok(state.context.buckets.length > 0);
  assert.ok(state.context.totalUsedTokens > 0);
  assert.ok(state.context.ttlWindowSec >= 60);
});

test("workbench fixtures demonstrate unresolved and resolved alerts plus every view", async () => {
  const html = read("ui/dev/workbench.html");
  assert.match(html, /id="language"/);
  assert.match(html, /locale/);
  const fixtures = read("ui/dev/fixtures.mjs");
  assert.match(fixtures, /active: true, code: "stalled"/);
  assert.match(fixtures, /resolved_by: "downstream"/);
  assert.match(fixtures, /comparison:/);
  assert.match(fixtures, /probe_executors/);
  assert.match(fixtures, /dismiss_attention/);
  assert.match(fixtures, /update_settings/);
});

test("M5 DOM listeners are named and removed on dispose, not re-added per poll", () => {
  const topo = read("ui/src/cockpit/miniTopo.ts");
  assert.match(topo, /removeEventListener\("keydown", this\.onKey\)/);
  assert.match(topo, /removeEventListener\("resize", this\.onWindowResize\)/);
  assert.match(topo, /this\.resizeObserver\?\.disconnect\(\)/);
  assert.match(topo, /clearTimeout\(this\.hoverTimer\)/);
  assert.match(topo, /clearTimeout\(this\.closeTimer\)/);
  assert.match(topo, /canvasEl\.removeEventListener\("click", this\.onCanvasBlankClick\)/);

  const graph = read("ui/src/cockpit/gitGraphView.ts");
  assert.match(graph, /removeEventListener\("keydown", this\.onRootKeyDown\)/);
  assert.match(graph, /this\.resizeObserver\?\.disconnect\(\)/);

  const view = read("ui/src/cockpit/cockpitView.ts");
  assert.match(view, /removeEventListener\("keydown", this\.onRootKeyDown\)/);
  assert.match(view, /removeEventListener\("click", this\.onGraphToggleClick\)/);
  assert.match(view, /removeEventListener\("visibilitychange", this\.onVisibility\)/);
});

test("M5 TTL pill uses the configured proportional warning band", () => {
  const topo = read("ui/src/cockpit/miniTopo.ts");
  assert.match(topo, /TTL_WARNING_RATIO = 0\.35/);
  assert.match(topo, /context\.ttlWindowSec \* TTL_WARNING_RATIO/);
  assert.doesNotMatch(topo, /ttlWindowSec \* 0\.5/);
  assert.match(topo, /context\.ttlWarningEnabled/);
});

test("M1 dismiss_attention forwards the polled conversation and folded root node id", () => {
  const adapter = read("ui/src/cockpit/sidePanelAdapter.ts");
  assert.match(adapter, /node_id: this\.foldedNodeId\(jobId\)/);
  assert.match(adapter, /\.\.\.this\.scopedArgs\(\)/);
  assert.match(adapter, /candidate\.attempts\.some\(\(attempt\) => attempt\.jobId === jobId\)/);
  assert.match(adapter, /scope: scope\.scope \?\? "session"/);
  assert.match(adapter, /args\.conversation_id = scope\.conversationId/);
});
