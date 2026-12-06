// Frontend Phase 2 (session-cockpit-v6): symmetric hover components,
// bottom-anchored settled zones, inline graph accordion, staggered branch
// lanes/colors, equal-track scorecard, failure diagnostics, settings mutation
// guards, and 14px/i18n parity.
/// <reference lib="dom" />

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import {
  clampContextThresholds,
  normalizeCockpitState,
  type CockpitNode,
  type CockpitState,
  type CockpitUiSettings,
} from "../ui/src/cockpit/cockpitContract";
import {
  computeStarMapLayout,
  starConnectedComponent,
  STAR_MARGIN,
} from "../ui/src/cockpit/topoLayout";
import {
  assignGraphLanes,
  branchColor,
  GRAPH_BRANCH_COLORS,
  GRAPH_INDEPENDENT_LANES,
  graphSvgHeight,
  graphTrackWidth,
} from "../ui/src/cockpit/gitGraph";
import {
  formatBrainMeta,
  formatSubagentMeta,
  renderDualBarScorecard,
} from "../ui/src/cockpit/scorecard";
import { emptyState } from "../ui/src/cockpit/cockpitView";
import { createFetchCoordinator } from "../ui/src/cockpit/fetchCoordinator";
import {
  guardSettingsSnapshot,
  renderSettingsMarkup,
  SettingsView,
  SETTINGS_OPTIMISTIC_HOLD_MS,
} from "../ui/src/cockpit/settingsView";
import { SidePanelCockpitAdapter, type SidePanelCockpitHost } from "../ui/src/cockpit/sidePanelAdapter";
import { failureBannerMarkup, failureReasonText } from "../ui/src/cockpit/failureDiagnostics";
import { contextBucketLabel, EN, getLanguage, setLanguage, t, ZH } from "../ui/src/i18n";

function read(relative: string): string {
  return fs.readFileSync(path.join(process.cwd(), relative), "utf8");
}

function failureNode(
  code: "timed_out" | "idle_timeout" | "loop_guard" | "failed" | "cancelled",
  duration: number | null = null,
  touched = false,
  detail: string | null = null,
) {
  return {
    failure_code: code,
    failure_duration_sec: duration,
    failure_touched_files: touched,
    failure_detail: detail,
  };
}

/* ------------------------------------------------------------------ *
 * 1. Symmetric connected-component hover highlight
 * ------------------------------------------------------------------ */

test("hover highlight is the same undirected connected component from either end", () => {
  const chain = [
    { id: "a", dependsOn: [] as string[] },
    { id: "b", dependsOn: ["a"] },
    { id: "c", dependsOn: ["b"] },
    { id: "d", dependsOn: ["c"] },
    { id: "isolated", dependsOn: [] as string[] },
    { id: "bridge", dependsOn: ["d", "tail"] },
    { id: "tail", dependsOn: ["bridge"] },
  ];
  const fromA = starConnectedComponent(chain, "a");
  const fromB = starConnectedComponent(chain, "b");
  const fromD = starConnectedComponent(chain, "d");
  assert.deepEqual([...fromA].sort(), ["a", "b", "c", "d", "bridge", "tail"].sort());
  assert.deepEqual([...fromB].sort(), [...fromA].sort());
  assert.deepEqual([...fromD].sort(), [...fromA].sort());
  assert.deepEqual([...starConnectedComponent(chain, "isolated")], ["isolated"]);
  assert.deepEqual([...starConnectedComponent(chain, "missing")], []);

  const source = read("ui/src/cockpit/miniTopo.ts");
  assert.match(source, /starConnectedComponent\(nodes, this\.hoverHighlightId\)/);
  assert.match(source, /this\.hoverRelated = component/);
  assert.doesNotMatch(source, /const related = new Set<string>\(base\.dependsOn\)/);
});

/* ------------------------------------------------------------------ *
 * 2. Settled zone bottom anchor
 * ------------------------------------------------------------------ */

test("settled zone is bottom-anchored with the breathing room above it", () => {
  const settled = Array.from({ length: 3 }, (_, index) => ({
    id: `done-${index}`,
    tier: "settled" as const,
  }));
  const layout = computeStarMapLayout({
    width: 440,
    brain: { id: "brain", tier: "brain" },
    active: [{ id: "run", tier: "active" }],
    settled,
  });
  const bottomWhitespace = layout.height - layout.margin - layout.settledBottom;
  assert.ok(
    Math.abs(bottomWhitespace) < 0.01,
    `settled zone must touch the bottom padding, got ${bottomWhitespace}px of dead space`,
  );
  assert.ok(
    layout.settledTop - layout.primaryBottom >= 39,
    "the extra air must sit between the active stage and the settled strip",
  );
  assert.equal(layout.safe.bottom, layout.height - STAR_MARGIN);
  assert.ok(layout.nodes.filter((node) => node.tier === "settled").length === 3);

  const packed = computeStarMapLayout({
    width: 440,
    brain: { id: "brain", tier: "brain" },
    settled: Array.from({ length: 30 }, (_, index) => ({
      id: `g-${index}`,
      tier: "settled" as const,
    })),
  });
  assert.ok(packed.height - packed.margin - packed.settledBottom <= 0.01);
});

/* ------------------------------------------------------------------ *
 * 3. Inline accordion Git Graph + collapsed file list
 * ------------------------------------------------------------------ */

test("Star Map and Git Graph are one inline accordion with per-task reveal", () => {
  const view = read("ui/src/cockpit/cockpitView.ts");
  assert.match(view, /data-inline-graph/);
  assert.match(view, /data-graph-accordion-toggle/);
  assert.match(view, /openGraph\(nodeId/);
  assert.match(view, /revealTask\(nodeId\)/);
  assert.doesNotMatch(view, /starHost\.hidden = graph|pageView === "graph"/);
  assert.doesNotMatch(view, /onOpenFull: \(\) => this\.setView\("graph"\)/);

  const star = read("ui/src/cockpit/miniTopo.ts");
  assert.match(star, /this\.onOpenFull\?\.\(target\.id\)/);
  assert.match(star, /this\.onOpenFull\?\.\(\)/);

  const graph = read("ui/src/cockpit/gitGraphView.ts");
  assert.match(graph, /revealTask/);
  assert.match(graph, /scrollIntoView\(\{ behavior: "smooth", block: "nearest" \}\)/);
  assert.match(graph, /is-revealed/);
  assert.match(graph, /data-graph-files-toggle/);
  assert.match(graph, /this\.filesOpen\.has\(node\.id\)/);
  assert.match(graph, /failureBannerMarkup\(node, "graph"\)/);
  assert.match(graph, /data-graph-dismiss/);
  assert.doesNotMatch(graph, /data-graph-back|graph\.backToStar/);

  const css = read("ui/src/cockpit/cockpit.css");
  assert.match(css, /\.gi-inline-graph\.is-open/);
  assert.match(css, /\.gi-graph-files-toggle/);
  assert.match(css, /\.gi-graph-row\.is-revealed/);
});

/* ------------------------------------------------------------------ *
 * 4. Staggered branch lanes + distinct lineage colors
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

test("consecutive independent roots use staggered lanes and distinct colors", () => {
  const brain = { ...node("brain", 0, null), status: "idle", tone: "queued" as const, orbState: "queued" as const };
  const roots = [node("a", 0, 10), node("b", 12, 22), node("c", 24, 34)];
  const child = node("a-child", 10, 20, ["a"]);
  const assignment = assignGraphLanes([brain, ...roots, child], []);
  const lanes = roots.map((root) => assignment.byId.get(root.id)?.lane);
  assert.deepEqual(lanes, [1, 2, 3]);
  const colors = roots.map((root) => assignment.byId.get(root.id)?.colorIndex);
  assert.deepEqual(colors, [0, 1, 2]);
  assert.equal(new Set(colors.map((index) => branchColor(index ?? 0))).size, 3);
  assert.equal(assignment.byId.get("a-child")?.lane, lanes[0]);
  assert.equal(assignment.byId.get("a-child")?.colorIndex, colors[0]);
  assert.equal(GRAPH_BRANCH_COLORS.length, 6);
  assert.equal(branchColor(6), branchColor(0));
  assert.equal(GRAPH_INDEPENDENT_LANES, 4);
  assert.ok(assignment.laneCount <= 5, "track stays compact for a 440px side panel");

  const view = read("ui/src/cockpit/gitGraphView.ts");
  assert.match(view, /branchColor\(colorIndex \?\? lane - 1\)/);
  assert.match(view, /laneColor\(segment\.lane, segment\.colorIndex, segment\.color\)/);
});

/* ------------------------------------------------------------------ *
 * 4b. 440px Git Graph overflow guard + SVG height sync
 * ------------------------------------------------------------------ */

test("440px graph rows truncate without overflow and SVG height follows accordions", () => {
  const css = read("ui/src/cockpit/cockpit.css");
  assert.match(css, /\.gi-graph-row-head \{[\s\S]*?min-width: 0;/);
  assert.match(css, /\.gi-graph-row-head \{[\s\S]*?max-width: 100%;/);
  assert.match(css, /\.gi-graph-row-head \{[\s\S]*?overflow: hidden;/);
  assert.match(css, /\.gi-graph-row-head > \.gi-graph-engine,[\s\S]*?white-space: nowrap;/);
  assert.match(css, /\.gi-graph-title \{[\s\S]*?min-width: 0;[\s\S]*?text-overflow: ellipsis;/);
  assert.match(css, /\.gi-graph-rows \{[\s\S]*?overflow-x: hidden;/);

  for (const lanes of [1, 2, 3, 4, 5]) {
    assert.ok(
      graphTrackWidth(lanes) <= 440,
      `track width for ${lanes} lanes must fit the 440px panel`,
    );
  }

  const collapsed = [
    { id: "a", top: 0, height: 36 },
    { id: "b", top: 36, height: 36 },
  ];
  const rowExpanded = [
    { id: "a", top: 0, height: 170 },
    { id: "b", top: 170, height: 36 },
  ];
  const filesExpanded = [
    { id: "a", top: 0, height: 260 },
    { id: "b", top: 260, height: 36 },
  ];
  assert.equal(graphSvgHeight(collapsed), 72);
  assert.equal(graphSvgHeight(rowExpanded), 206);
  assert.equal(graphSvgHeight(filesExpanded), 296);
  assert.ok(graphSvgHeight(collapsed) < graphSvgHeight(rowExpanded));
  assert.ok(graphSvgHeight(rowExpanded) < graphSvgHeight(filesExpanded));

  const view = read("ui/src/cockpit/gitGraphView.ts");
  assert.match(view, /graphSvgHeight\(metrics\)/);
  assert.match(view, /this\.svg\.setAttribute\("height", String\(height\)\)/);
  assert.match(view, /syncOpenState\(id: string\): void \{[\s\S]*?this\.scheduleDraw\(\)/);
  assert.match(view, /private rerenderRow\(id: string\): void \{[\s\S]*?this\.syncOpenState\(id\)/);
});

/* ------------------------------------------------------------------ *
 * 5. Equal-track scorecard + subagent terminology
 * ------------------------------------------------------------------ */

test("both scorecard rows use full-width equal tracks and subagent wording", () => {
  setLanguage("zh");
  const comparison = {
    main: {
      totalTokens: 900,
      cachedTokens: 300,
      uncachedInputTokens: 500,
      outputTokens: 100,
      cacheHitRate: 33,
      calls: 5,
      hasData: true,
    },
    subagents: {
      totalTokens: 450,
      cachedTokens: 90,
      uncachedInputTokens: 320,
      outputTokens: 40,
      cacheHitRate: 22,
      jobCount: 2,
      toolCalls: 7,
      hasData: true,
    },
  };
  const markup = renderDualBarScorecard(comparison);
  assert.equal((markup.match(/class="gi-dual-track"/g) ?? []).length, 2);
  assert.equal((markup.match(/class="gi-dual-head"/g) ?? []).length, 2);
  assert.match(markup, /5 轮对话 · 派发 2 次子代理/);
  assert.match(markup, /2 个子代理 · 7 次工具/);
  assert.doesNotMatch(markup, /jobs|任务 ·/);
  assert.match(markup, /width:50\.000%/);
  assert.equal(formatBrainMeta({ calls: 2 }, { jobCount: 0 }), "2 轮对话 · 未派发子代理");
  assert.equal(formatSubagentMeta({ jobCount: 1, toolCalls: 2 }), "1 个子代理 · 2 次工具");
  assert.equal(formatSubagentMeta({ jobCount: 0, toolCalls: 0 }), "0 个子代理 · 0 次工具");

  setLanguage("en");
  assert.equal(formatBrainMeta({ calls: 2 }, { jobCount: 0 }), "2 turns · no subagents");
  assert.equal(formatSubagentMeta({ jobCount: 1, toolCalls: 2 }), "1 subagent · 2 tools");
  assert.equal(formatSubagentMeta({ jobCount: 2, toolCalls: 1 }), "2 subagents · 1 tool");
  assert.equal(formatBrainMeta({ calls: 1 }, { jobCount: 1 }), "1 turn · 1 subagent");
  assert.match(renderDualBarScorecard(comparison), /5 turns · 2 subagents/);
  setLanguage("auto");

  const css = read("ui/src/cockpit/cockpit.css");
  assert.match(css, /\.gi-dual-track \{[\s\S]*?width: 100%/);
});

/* ------------------------------------------------------------------ *
 * 6. Context bucket i18n + full dictionary parity
 * ------------------------------------------------------------------ */

test("context buckets translate from stable keys in ZH and EN with full parity", () => {
  assert.deepEqual(Object.keys(ZH).sort(), Object.keys(EN).sort());
  const keys = [
    "messages",
    "system_prompt",
    "system_tools",
    "mcp_tools",
    "skills",
    "rules_memory",
    "memory_files",
    "host_context",
  ];
  setLanguage("zh");
  assert.equal(contextBucketLabel({ key: "messages", label: "fallback" }), "对话消息");
  assert.equal(contextBucketLabel({ key: "system_prompt", label: "fallback" }), "系统提示");
  assert.equal(contextBucketLabel({ key: "memory_files", label: "fallback" }), "记忆文件");
  for (const key of keys) {
    const translated = contextBucketLabel({ key, label: "RAW" });
    assert.notEqual(translated, "RAW", `ZH bucket ${key} must translate`);
    assert.notEqual(translated, `context.bucket.${key}`);
  }
  assert.equal(contextBucketLabel({ key: "future_bucket", label: "Future" }), "Future");

  setLanguage("en");
  assert.equal(contextBucketLabel({ key: "messages", label: "fallback" }), "Messages");
  assert.equal(contextBucketLabel({ key: "system_tools", label: "fallback" }), "Built-in tools");
  assert.equal(contextBucketLabel({ key: "host_context", label: "fallback" }), "Host context");
  for (const key of keys) {
    const translated = contextBucketLabel({ key, label: "RAW" });
    assert.notEqual(translated, "RAW", `EN bucket ${key} must translate`);
  }
  const mini = read("ui/src/cockpit/miniTopo.ts");
  assert.match(mini, /contextBucketLabel\(bucket\)/);
  setLanguage("auto");
});

/* ------------------------------------------------------------------ *
 * 7. Settings save/guard + forced-refresh concurrency
 * ------------------------------------------------------------------ */

test("forced fetch never hangs when a poll is already in flight", async () => {
  let current: number | null = 0;
  let request = 0;
  let release: () => void = () => undefined;
  const firstGate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const coordinator = createFetchCoordinator<number>({
    current: () => current,
    run: async () => {
      request += 1;
      if (request === 1) {
        await firstGate;
        current = 1;
        return 1;
      }
      current = request;
      return request;
    },
  });
  const poll = coordinator.fetch();
  await Promise.resolve();
  const forcedA = coordinator.fetch({ force: true });
  const forcedB = coordinator.fetch({ force: true });
  assert.equal(coordinator.isPolling(), true);
  release();
  const results = await Promise.race([
    Promise.all([poll, forcedA, forcedB]),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error("forced fetch hung")), 500)),
  ]);
  assert.equal(results[0], 1);
  assert.equal(results[1], 2);
  assert.equal(results[2], 2);
  assert.equal(request, 2);
  assert.equal(coordinator.isPolling(), false);
  assert.equal(coordinator.pendingCount(), 0);
});

test("forced fetch settles every caller when follow-up and onFresh throw", async () => {
  let request = 0;
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const coordinator = createFetchCoordinator<number>({
    current: () => 0,
    run: async () => {
      request += 1;
      if (request === 1) {
        await gate;
        return 1;
      }
      throw new Error("follow-up request failed");
    },
    onFresh: () => {
      throw new Error("onFresh repaint failed");
    },
  });
  const poll = coordinator.fetch();
  await Promise.resolve();
  const forced = coordinator.fetch({ force: true });
  release();
  const results = await Promise.race([
    Promise.all([poll, forced]),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("queued fetch was stranded")), 500),
    ),
  ]);
  assert.equal(results[0], 1);
  assert.equal(results[1], 0);
  assert.equal(request, 2);
  assert.equal(coordinator.isPolling(), false);
  assert.equal(coordinator.pendingCount(), 0);
});

test("settings guard blocks stale poll rollbacks during save and the hold window", () => {
  const base: CockpitUiSettings = {
    delegationGranularity: "balanced",
    defaultExecutor: "dsh",
    strictDelegate: true,
    pollGuardEnabled: true,
    contextWarnPct: 60,
    contextCriticalPct: 80,
    ttlWarningEnabled: true,
    ttlWarningMinutes: 5,
    language: "auto",
    theme: "auto",
    developerToolsEnabled: false,
    sidebarTitleStatus: true,
    envOverrides: {},
  };
  const now = Date.now();
  const optimistic = new Map([
    ["delegationGranularity", { value: "fine", at: now }],
    ["language", { value: "en", at: now }],
  ] as const);
  const during = guardSettingsSnapshot(base, optimistic, now + 10);
  assert.equal(during.delegationGranularity, "fine");
  assert.equal(during.language, "en");
  const inFlight = guardSettingsSnapshot(base, optimistic, now + SETTINGS_OPTIMISTIC_HOLD_MS + 1, SETTINGS_OPTIMISTIC_HOLD_MS, true);
  assert.equal(inFlight.delegationGranularity, "fine", "an in-flight save holds even past the normal window");
  const expired = guardSettingsSnapshot(base, optimistic, now + SETTINGS_OPTIMISTIC_HOLD_MS + 1);
  assert.equal(expired.delegationGranularity, "balanced", "once the hold expires the server state wins");

  const settingsView = read("ui/src/cockpit/settingsView.ts");
  const cockpitView = read("ui/src/cockpit/cockpitView.ts");
  assert.match(settingsView, /guardState\(state/);
  assert.match(settingsView, /SETTINGS_PATCH_TO_FIELD/);
  assert.match(cockpitView, /this\.settings\?\.guardState\(state\)/);
});

test("settings update consumes structuredContent directly and never awaits refresh", async () => {
  const { createFixtureResponder } = await import(
    pathToFileURL(path.resolve("ui/dev/fixtures.mjs")).href
  );
  const respond = createFixtureResponder();
  const baseSnapshot = respond("complex_swarm", "side_panel", "app_job_action", {
    action: "get_cockpit_state",
  }).structuredContent as Record<string, unknown>;
  const savedSnapshot = structuredClone(baseSnapshot);
  const savedSettings = {
    ...(savedSnapshot.settings as Record<string, unknown>),
    delegation_granularity: "fine",
    language: "en",
    developer_tools_enabled: true,
  };
  savedSnapshot.settings = savedSettings;
  savedSnapshot.delegation_granularity = "fine";

  const applied: CockpitState[] = [];
  const host = {
    app: {
      callServerTool: async () => ({
        isError: false,
        content: [
          {
            type: "text",
            text: JSON.stringify({
              ok: true,
              action: "update_settings",
              settings: savedSettings,
              settings_summary: savedSettings,
            }),
          },
        ],
        structuredContent: savedSnapshot,
      }),
    },
    dashboard: () => null,
    hostCapabilities: () => ({ serverTools: true }),
    refresh: () => new Promise<void>(() => undefined),
    applyCockpitState: (state: CockpitState) => applied.push(state),
    notify: () => undefined,
    scope: () => ({}),
    openFullPanel: () => undefined,
  } as unknown as SidePanelCockpitHost;

  const adapter = new SidePanelCockpitAdapter(host);
  const result = await Promise.race([
    adapter.updateSettings({ delegation_granularity: "fine", language: "en", developer_tools_enabled: true }),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error("updateSettings hung on refresh")), 500)),
  ]);
  assert.equal(result.settings?.delegationGranularity, "fine");
  assert.equal(result.settings?.language, "en");
  assert.equal(result.settings?.developerToolsEnabled, true);
  assert.equal(applied.length, 1);
  assert.equal(applied[0]?.settings.delegationGranularity, "fine");
  assert.equal(applied[0]?.settings.language, "en");
});

/* ------------------------------------------------------------------ *
 * 8. Settings env locks, rollback, ordering, thresholds, 512k first paint
 * ------------------------------------------------------------------ */

function settingsHost(): HTMLElement {
  return {
    hidden: false,
    innerHTML: "",
    addEventListener: () => undefined,
    querySelector: () => null,
    querySelectorAll: () => [],
  } as unknown as HTMLElement;
}

test("env-overridden settings controls lock with a bilingual hint", () => {
  const state = normalizeCockpitState({
    settings: {
      delegation_granularity: "fine",
      default_executor: "codex",
      env_overrides: {
        delegation_granularity: "GEMINIRON_GRANULARITY",
        default_executor: "GEMINIRON_DEFAULT_EXECUTOR",
      },
    },
    executors: [
      { name: "dsh", available: true },
      { name: "claude", available: true },
      { name: "codex", available: true },
    ],
  });
  assert.deepEqual(state.settings.envOverrides, {
    delegationGranularity: "GEMINIRON_GRANULARITY",
    defaultExecutor: "GEMINIRON_DEFAULT_EXECUTOR",
  });

  setLanguage("zh");
  const zh = renderSettingsMarkup(state);
  assert.match(zh, /由环境变量 GEMINIRON_GRANULARITY 锁定/);
  assert.match(zh, /data-gran-opt="coarse"[^>]*disabled/);
  assert.match(zh, /data-gran-opt="fine"[^>]*disabled/);
  assert.match(zh, /由环境变量 GEMINIRON_DEFAULT_EXECUTOR 锁定/);
  assert.match(zh, /data-executor="claude"[^>]*disabled/);

  setLanguage("en");
  const en = renderSettingsMarkup(state);
  assert.match(en, /Locked by env GEMINIRON_GRANULARITY/);
  assert.match(en, /Locked by env GEMINIRON_DEFAULT_EXECUTOR/);
  setLanguage("auto");

  const view = read("ui/src/cockpit/settingsView.ts");
  assert.match(view, /settings\.envOverrides\?\.delegationGranularity/);
  assert.match(view, /settings\.envOverrides\?\.defaultExecutor/);
});

test("Re-check probe never awaits a hung host refresh", async () => {
  const host = {
    app: {
      callServerTool: async () => ({
        isError: false,
        content: [
          {
            type: "text",
            text: JSON.stringify({
              ok: true,
              executors: [{ name: "dsh", available: true, is_default: true }],
            }),
          },
        ],
      }),
    },
    dashboard: () => null,
    hostCapabilities: () => ({ serverTools: true }),
    refresh: () => new Promise<void>(() => undefined),
    cockpitState: () => null,
    applyCockpitState: () => undefined,
    notify: () => undefined,
    scope: () => ({}),
    openFullPanel: () => undefined,
  } as unknown as SidePanelCockpitHost;
  const adapter = new SidePanelCockpitAdapter(host);
  const executors = await Promise.race([
    adapter.probeExecutors(),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("probeExecutors hung on refresh")), 500),
    ),
  ]);
  assert.equal(executors[0]?.name, "dsh");

  const view = read("ui/src/cockpit/settingsView.ts");
  assert.match(view, /finally \{[\s\S]*?data-probe[\s\S]*?removeAttribute\("disabled"\)/);
});

test("failed mutations roll back optimistic fields and language", async () => {
  const view = new SettingsView(settingsHost(), {
    updateSettings: async () => {
      throw new Error("backend unavailable");
    },
  }) as unknown as {
    state: CockpitState;
    persist(patch: Record<string, unknown>): Promise<void>;
  };
  view.state = emptyState();
  view.state.settings.language = "zh";
  setLanguage("zh");

  await view.persist({ context_warn_pct: 75, context_critical_pct: 80 });
  assert.equal(view.state.settings.contextWarnPct, 60);
  assert.equal(view.state.settings.contextCriticalPct, 80);

  await view.persist({ language: "en" });
  assert.equal(view.state.settings.language, "zh");
  assert.equal(getLanguage(), "zh");
  setLanguage("auto");
});

test("out-of-order save responses cannot overwrite a newer mutation", async () => {
  const pending = new Map<string, (value: { settings: Partial<CockpitUiSettings> }) => void>();
  const view = new SettingsView(settingsHost(), {
    updateSettings: (patch) =>
      new Promise((resolve) => {
        pending.set(String(patch.delegation_granularity), resolve);
      }),
  }) as unknown as {
    state: CockpitState;
    persist(patch: Record<string, unknown>): Promise<void>;
  };
  view.state = emptyState();

  const older = view.persist({ delegation_granularity: "fine" });
  const newer = view.persist({ delegation_granularity: "coarse" });
  pending.get("coarse")?.({ settings: { delegationGranularity: "coarse" } });
  await newer;
  pending.get("fine")?.({ settings: { delegationGranularity: "fine" } });
  await older;

  assert.equal(view.state.settings.delegationGranularity, "coarse");
});

test("frontend threshold clamp matches the backend 5% gap", () => {
  assert.deepEqual(clampContextThresholds(90, 80), { warn: 90, critical: 95 });
  assert.deepEqual(clampContextThresholds(60, 61), { warn: 60, critical: 65 });
  assert.deepEqual(clampContextThresholds(20, 99), { warn: 30, critical: 98 });
  assert.deepEqual(clampContextThresholds(80, 82), { warn: 80, critical: 85 });

  setLanguage("zh");
  assert.match(t("settings.context.hint"), /至少高于预警阈值 5%/);
  setLanguage("en");
  assert.match(t("settings.context.hint"), /at least 5% above warning/);
  setLanguage("auto");
});

test("first paint and partial payloads default to the 512k context window", () => {
  const paint = emptyState();
  assert.equal(paint.context.windowLimit, 512_000);
  assert.equal(paint.scorecard.brainContextLimit, 512_000);

  const partial = normalizeCockpitState({});
  assert.equal(partial.context.windowLimit, 512_000);
  assert.equal(partial.scorecard.brainContextLimit, 512_000);

  const partialContext = normalizeCockpitState({
    context: { total_used_tokens: 12_000 },
  });
  assert.equal(partialContext.context.windowLimit, 512_000);
  assert.equal(partialContext.scorecard.brainContextLimit, 512_000);

  const scorecard = read("ui/src/cockpit/scorecard.ts");
  const contract = read("ui/src/cockpit/cockpitContract.ts");
  const cockpit = read("ui/src/cockpit/cockpitView.ts");
  assert.doesNotMatch(scorecard, /brainContextLimit:\s*1_000_000/);
  assert.doesNotMatch(contract, /\?\?\s*1_000_000/);
  assert.doesNotMatch(cockpit, /windowLimit:\s*1_000_000/);
});

/* ------------------------------------------------------------------ *
 * 9. Failure diagnostics
 * ------------------------------------------------------------------ */

test("failure banners render clear bilingual diagnostics for timeout/failed/loop", () => {
  setLanguage("zh");
  assert.match(failureReasonText(failureNode("timed_out", 600, false)), /运行满 10 分钟超时（未改动代码）/);
  const zhTimeout = failureBannerMarkup(failureNode("timed_out", 600, false), "popover");
  assert.match(zhTimeout, /data-failure-code="timed_out"/);
  assert.match(zhTimeout, /可让主脑继续处理/);
  assert.match(failureReasonText(failureNode("loop_guard", 90, true)), /触发循环保护，已暂停（已改动代码）/);
  assert.match(failureReasonText(failureNode("failed", 120, false, "AssertionError: boom")), /执行失败/);
  assert.match(failureBannerMarkup(failureNode("failed", 120, false, "AssertionError: boom"), "graph"), /AssertionError: boom/);

  setLanguage("en");
  assert.match(
    failureReasonText(failureNode("timed_out", 600, false)),
    /Timed out after 10m \(no code changed\)/,
  );
  assert.match(
    failureReasonText(failureNode("idle_timeout", 300, true)),
    /No output for 5m \(code changed\)/,
  );
  assert.match(failureReasonText(failureNode("loop_guard")), /Loop guard tripped; paused/);
  const enGraph = failureBannerMarkup(failureNode("failed", 60, false), "graph");
  assert.match(enGraph, /Execution failed/);
  assert.match(enGraph, /Ask Brain to retry, or mark it resolved below/);
  setLanguage("auto");

  const star = read("ui/src/cockpit/miniTopo.ts");
  assert.match(star, /failureBannerMarkup\(node, "popover"\)/);
});

/* ------------------------------------------------------------------ *
 * 9. 14px typography baseline
 * ------------------------------------------------------------------ */

test("cockpit typography uses host-tunable 14px tokens and no micro text", () => {
  const css = read("ui/src/cockpit/cockpit.css");
  const styles = read("ui/src/styles.css");
  for (const sheet of [css, styles]) {
    assert.match(sheet, /--gi-text-md: var\(--font-text-md-size, 14px\)/);
    assert.match(sheet, /--gi-text-lg: var\(--font-text-lg-size, 15px\)/);
    assert.match(sheet, /--gi-text-sm: var\(--font-text-sm-size, 12\.5px\)/);
    assert.match(sheet, /--gi-text-xs: clamp\(11\.5px, var\(--font-text-sm-size, 12px\), 12\.5px\)/);
    assert.doesNotMatch(sheet, /font-size:\s*\d+(?:\.\d+)?px/i);
  }
  assert.match(css, /\.gi-settings-section-head h3 \{[\s\S]*?font-size: var\(--gi-text-lg\)/);
  assert.match(css, /\.gi-graph-title \{[\s\S]*?font-size: var\(--gi-text-md\)/);
});

test("B2 session-scoped adapter reads forward project_root and omit auto-follow ids", async () => {
  let captured: Record<string, unknown> | null = null;
  const state = normalizeCockpitState({
    session: { conversation_id: "conv-auto", pinned: false, scoped: true },
    context: { conversation_id: "conv-auto" },
  });
  const host = {
    app: {
      callServerTool: async (request: { arguments: Record<string, unknown> }) => {
        captured = request.arguments;
        return { isError: false, structuredContent: state };
      },
    },
    dashboard: () => null,
    hostCapabilities: () => ({ serverTools: true }),
    refresh: () => undefined,
    applyCockpitState: () => undefined,
    notify: () => undefined,
    openFullPanel: () => undefined,
    scope: () => ({
      projectRoot: "/work/project-a",
      conversationId: null,
      window: "5h",
      limit: 40,
      scope: "session" as const,
    }),
  } as unknown as SidePanelCockpitHost;
  const adapter = new SidePanelCockpitAdapter(host);
  await adapter.fetchState();
  const sent = captured as unknown as Record<string, unknown>;
  assert.ok(sent);
  assert.equal(sent.scope, "session");
  assert.equal(sent.auto_follow, true, "auto-follow must ask for global resolution");
  assert.equal(
    Object.prototype.hasOwnProperty.call(sent, "project_root"),
    false,
    "auto-follow must not send the previous project_root sticky filter",
  );
  assert.equal(
    Object.prototype.hasOwnProperty.call(sent, "conversation_id"),
    false,
    "auto-follow must omit the id instead of pinning a stale A conversation",
  );
});
