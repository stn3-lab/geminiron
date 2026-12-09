import { test } from "vitest";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { buildCockpitState } from "./cockpit_bridge";
import { ContextMonitor } from "./context_monitor";
import * as jobs from "../jobs/jobs";
import {
  recordPanelActiveSession,
  selectPanelActiveSession,
  PANEL_OPEN_INTENT_MAX_ENTRIES,
  PANEL_OPEN_INTENT_TTL_SEC,
  freshPanelOpenIntent,
  panelOpenIntentPath,
  readPanelActiveSessions,
  recordPanelOpenIntent,
  WAKE_INFLIGHT_TTL_SEC,
  beginWakeInflight,
  cancelWakeInflight,
  consumeWakeInflight,
  panelActivity,
  panelActivitySince,
  wakeInflightPath,
} from "../shared/panel_session";
import { normalizeConversationId } from "../shared/conversation_id";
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
} from "../../ui/src/cockpit/gitGraph";
import { normalizeCockpitState } from "../../ui/src/cockpit/cockpitContract";
import type {
  CockpitNode,
} from "../../ui/src/cockpit/cockpitContract";
import {
  EN,
  ZH,
} from "../../ui/src/i18n";
import {
  applySessionResponse,
  conversationRequestId,
  hostConversationIdFromContext,
  selectedConversationPin,
  shouldHydrateCachedSession,
  advanceUnboundSince,
  canPollUnboundAutoBind,
  captureSessionRequest,
  handleUnboundVisibilityReturn,
  isSessionRequestCurrent,
  shouldDiscardUnboundResponse,
} from "../../ui/src/cockpit/sessionState";
import { MCPServer } from "../mcp/server";
import {
  decide,
  isWakePromptPayload,
} from "../guard/hook_guard";
import * as notifier from "../wake/notifier";
/// <reference lib="dom" />

// ---------------------------------------------------------------------------
// session_resolution.test.ts
// ---------------------------------------------------------------------------
(() => {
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
    assert.equal(host.session.pinned, false, "host opens stay in follow mode");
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

  // Assert the modules that actually implement the behaviour (never the
  // `main.ts` facade, whose header is prose rather than wiring).
  const session = read("ui/src/app/session.ts");
  const boot = read("ui/src/app/boot.ts");
  const transport = read("ui/src/app/transport.ts");

  assert.match(session, /applySessionResponseWithTransient\(/);
  assert.match(session, /conversationRequestId\(\s*selection\?\.pinnedConversationId \?\? state\.pinnedConversationId/);
  assert.doesNotMatch(
    boot,
    /state\.pinnedConversationId\s*=\s*hostConversationIdFromContext/,
    "host context must not auto-pin the panel",
  );
  assert.doesNotMatch(
    session,
    /state\.conversationId\s*=\s*next\.context\.conversationId/,
    "an inferred backend id must never become the polled conversation",
  );
  assert.doesNotMatch(session, /state\.conversationId\s*=/);
  assert.doesNotMatch(boot, /state\.conversationId\s*=/);
  // Auto-follow omits the id and the sticky project filter, and explicitly
  // asks the backend for the globally freshest conversation.
  assert.match(transport, /args\.auto_follow = true/);
  assert.match(transport, /if \(pin\) \{/);
  assert.match(session, /args\.auto_follow = true/);
  assert.match(session, /if \(pin\) \{/);
  assert.doesNotMatch(
    transport,
    /if \(state\.activeProject\.projectRoot\) args\.project_root = state\.activeProject\.projectRoot;\s*\n\s*const pin/,
    "auto-follow must not send project_root before deciding the pin",
  );
  assert.doesNotMatch(
    session,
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
  const { MCPServer } = await import("../mcp/server");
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
    assert.equal(payload.session.pinned, false, "host opens stay in follow mode");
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

test("B3 dashboard refresh resolves the fresher 0-message panel tracker, not the wake binding", async () => {
  const { MCPServer } = await import("../mcp/server");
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
  const { MCPServer } = await import("../mcp/server");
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
})();

// ---------------------------------------------------------------------------
// panel_open_binding.test.ts
// ---------------------------------------------------------------------------
(() => {
type Dict = Record<string, any>;

const NOW_MS = new Date(2026, 6, 4, 9, 0, 0).getTime();
const NOW_SEC = NOW_MS / 1000;
const CONV_A = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const CONV_B = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb";

function tmp(prefix = "geminiron-open-"): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function cleanup(...dirs: string[]): void {
  for (const dir of dirs) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      /* ignore */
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
    path.join(antigravity, "mcp"),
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
    finished_at: NOW_SEC - 20,
    exit_code: 0,
    project_root: fixture.project,
    project_name: path.basename(fixture.project),
    batch_id: "batch-open",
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

async function openPanel(
  srv: MCPServer,
  args: Dict = {},
  meta: Dict = {},
): Promise<Dict> {
  const response = await srv.handleRequest({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name: "open_side_panel", arguments: args, _meta: meta },
  });
  assert.equal(response?.result?.isError, false);
  return response?.result?.structuredContent as Dict;
}

/* ------------------------------------------------------------------ *
 * panel_open_intent persistence
 * ------------------------------------------------------------------ */

test("panel_open_intent is short-lived, project-matched and absent by default", () => {
  const stateDir = tmp();
  try {
    assert.equal(freshPanelOpenIntent(stateDir), null);
    recordPanelOpenIntent(stateDir, {
      conversationId: CONV_A,
      projectRoot: "/work/a",
      now: 1000,
    });
    const stored = JSON.parse(fs.readFileSync(panelOpenIntentPath(stateDir), "utf8"));
    assert.deepEqual(stored, {
      version: 2,
      intents: [
        {
          conversation_id: CONV_A,
          project_root: "/work/a",
          batch_id: null,
          updated_at: 1000,
        },
      ],
    });

    assert.equal(
      freshPanelOpenIntent(stateDir, {
        now: 1000 + PANEL_OPEN_INTENT_TTL_SEC - 1,
        consume: false,
      })?.conversation_id,
      CONV_A,
      "inside the TTL the intent is authoritative",
    );
    assert.equal(
      freshPanelOpenIntent(stateDir, {
        now: 1000 + PANEL_OPEN_INTENT_TTL_SEC + 1,
        consume: false,
      }),
      null,
      "a stale intent must never bind a later open",
    );
    // Matching tolerates nested roots, but a foreign project is rejected.
    assert.equal(
      freshPanelOpenIntent(stateDir, {
        now: 1001,
        projectRoot: "/work/a/sub",
        consume: false,
      })?.conversation_id,
      CONV_A,
    );
    assert.equal(
      freshPanelOpenIntent(stateDir, {
        now: 1001,
        projectRoot: "/work/b",
        consume: false,
      }),
      null,
    );
  } finally {
    cleanup(stateDir);
  }
});

test("panel_open_intent keeps concurrent projects bindable, prunes after 15s and claims atomically", () => {
  const stateDir = tmp();
  try {
    // Two projects open within the TTL: neither may clobber the other.
    recordPanelOpenIntent(stateDir, {
      conversationId: CONV_A,
      projectRoot: "/work/a",
      batchId: "batch-a",
      now: 2000,
    });
    recordPanelOpenIntent(stateDir, {
      conversationId: CONV_B,
      projectRoot: "/work/b",
      batchId: "batch-b",
      now: 2001,
    });
    assert.equal(
      freshPanelOpenIntent(stateDir, {
        now: 2002,
        projectRoot: "/work/a",
        consume: false,
      })?.conversation_id,
      CONV_A,
      "Project A keeps its own intent",
    );
    assert.equal(
      freshPanelOpenIntent(stateDir, {
        now: 2002,
        projectRoot: "/work/b",
        consume: false,
      })?.conversation_id,
      CONV_B,
      "Project B keeps its own intent",
    );
    // A foreign project never matches either.
    assert.equal(
      freshPanelOpenIntent(stateDir, {
        now: 2002,
        projectRoot: "/work/c",
        consume: false,
      }),
      null,
    );

    // Batch is a stronger key than project when both are present.
    recordPanelOpenIntent(stateDir, {
      conversationId: CONV_A,
      projectRoot: "/work/a",
      batchId: "batch-2",
      now: 2003,
    });
    assert.equal(
      freshPanelOpenIntent(stateDir, {
        now: 2004,
        projectRoot: "/work/a",
        batchId: "batch-2",
        consume: false,
      })?.conversation_id,
      CONV_A,
    );

    // Claiming consumes atomically: the same intent can never bind twice.
    const claimed = freshPanelOpenIntent(stateDir, {
      now: 2005,
      projectRoot: "/work/b",
    });
    assert.equal(claimed?.conversation_id, CONV_B);
    assert.equal(
      freshPanelOpenIntent(stateDir, {
        now: 2005,
        projectRoot: "/work/b",
      }),
      null,
      "a consumed intent cannot bind a second open",
    );
    // Other projects' intents survive the claim.
    assert.equal(
      freshPanelOpenIntent(stateDir, {
        now: 2005,
        projectRoot: "/work/a",
        consume: false,
      })?.conversation_id,
      CONV_A,
    );

    // Older-than-TTL entries are pruned and never returned.
    assert.equal(
      freshPanelOpenIntent(stateDir, {
        now: 2003 + PANEL_OPEN_INTENT_TTL_SEC + 1,
        projectRoot: "/work/a",
      }),
      null,
    );
    const pruned = JSON.parse(fs.readFileSync(panelOpenIntentPath(stateDir), "utf8"));
    assert.deepEqual(pruned.intents, [], "expired intents are dropped from the queue");

    // The queue is bounded: repeated opens keep only the most recent N.
    for (let index = 0; index < PANEL_OPEN_INTENT_MAX_ENTRIES + 4; index += 1) {
      recordPanelOpenIntent(stateDir, {
        conversationId: `conv-${index}`,
        projectRoot: `/work/p${index}`,
        now: 3000 + index,
      });
    }
    const bounded = JSON.parse(fs.readFileSync(panelOpenIntentPath(stateDir), "utf8"));
    assert.equal(bounded.intents.length, PANEL_OPEN_INTENT_MAX_ENTRIES);
    assert.equal(bounded.intents[0].conversation_id, `conv-${PANEL_OPEN_INTENT_MAX_ENTRIES + 3}`);
  } finally {
    cleanup(stateDir);
  }
});

test("legacy single-object intent files still bind during an in-place upgrade", () => {
  const stateDir = tmp();
  try {
    fs.writeFileSync(
      panelOpenIntentPath(stateDir),
      JSON.stringify({
        conversation_id: CONV_A,
        project_root: "/work/a",
        updated_at: 4000,
      }),
      "utf8",
    );
    assert.equal(
      freshPanelOpenIntent(stateDir, {
        now: 4001,
        projectRoot: "/work/a",
        consume: false,
      })?.conversation_id,
      CONV_A,
    );
  } finally {
    cleanup(stateDir);
  }
});

/* ------------------------------------------------------------------ *
 * PreToolUse capture
 * ------------------------------------------------------------------ */

test("PreToolUse for open_side_panel records panel_open_intent for its conversation", () => {
  const stateDir = tmp();
  const env = { PLUGIN_DATA: stateDir };
  try {
    const decision = decide(
      {
        hookEventName: "PreToolUse",
        conversationId: CONV_A,
        workspaceRoot: "/work/a",
        toolCall: {
          name: "call_mcp_tool",
          args: {
            ServerName: "geminiron_geminiron_bridge",
            ToolName: "open_side_panel",
            Arguments: JSON.stringify({ project_root: "/work/a" }),
          },
        },
      },
      env,
    );
    assert.equal(decision, null, "the guard allows the call");
    const intent = freshPanelOpenIntent(stateDir, { now: NOW_SEC });
    assert.equal(intent?.conversation_id, CONV_A);
    assert.equal(intent?.project_root, "/work/a");

    // Read-only app polls must never write an intent.
    fs.rmSync(panelOpenIntentPath(stateDir), { force: true });
    assert.equal(
      decide(
        {
          hookEventName: "PreToolUse",
          conversationId: CONV_B,
          toolCall: {
            name: "call_mcp_tool",
            args: {
              ServerName: "geminiron_geminiron_bridge",
              ToolName: "app_job_action",
              Arguments: JSON.stringify({ action: "get_cockpit_state" }),
            },
          },
        },
        env,
      ),
      null,
    );
    assert.equal(fs.existsSync(panelOpenIntentPath(stateDir)), false);
  } finally {
    cleanup(stateDir);
  }
});

/* ------------------------------------------------------------------ *
 * Server binding
 * ------------------------------------------------------------------ */

test("open_side_panel binds a model-initiated open to its fresh PreToolUse intent", async () => {
  const fixture = setup();
  try {
    seedJob(fixture, { job_id: "job-a", origin_conversation_id: CONV_A });
    seedJob(fixture, {
      job_id: "job-b",
      origin_conversation_id: CONV_B,
      created_at: NOW_SEC - 10,
      finished_at: NOW_SEC - 1,
    });
    const srv = new MCPServer(fixture.manager, fixture.monitor);

    recordPanelOpenIntent(fixture.state, {
      conversationId: CONV_A,
      projectRoot: fixture.project,
      now: NOW_SEC,
    });

    const payload = await openPanel(srv, { project_root: fixture.project });
    assert.equal(payload.session.conversation_id, CONV_A);
    assert.equal(payload.session.source, "host");
    assert.equal(payload.session.pinned, false, "intent opens stay in follow mode");
    assert.equal(payload.session.unbound, false);
    assert.deepEqual(
      payload.jobs.map((job: Dict) => job.job_id),
      ["job-a"],
      "only the owning conversation's job is visible",
    );
  } finally {
    cleanup(fixture.base);
  }
});

test("a bare `+`-menu open is unbound: no conversation, no jobs, no leak", async () => {
  const fixture = setup();
  try {
    seedJob(fixture, { job_id: "job-b", origin_conversation_id: CONV_B });
    // A live tracker and a fresh hook binding both point at B: the manual panel
    // still must not adopt them.
    recordPanelActiveSession(fixture.state, {
      conversationId: CONV_B,
      projectRoot: fixture.project,
      source: "hook",
      now: NOW_SEC,
    });
    fs.writeFileSync(
      fixture.manager.conversationBindingPath,
      JSON.stringify({ conversation_id: CONV_B, at: NOW_SEC }),
      "utf8",
    );
    const srv = new MCPServer(fixture.manager, fixture.monitor);

    const payload = await openPanel(srv, {});
    assert.equal(payload.session.conversation_id, null);
    assert.equal(payload.session.source, "unbound");
    assert.equal(payload.session.pinned, false);
    assert.equal(payload.session.unbound, true);
    assert.equal(typeof payload.session.opened_at, "number");
    assert.deepEqual(payload.jobs, [], "no other session's job may leak");
    assert.ok(
      Array.isArray(payload.session.recent_sessions),
      "the bind card still offers recent sessions",
    );
    // A read-only open must not move the tracker.
    assert.equal(
      readPanelActiveSessions(fixture.state).latest?.conversation_id,
      CONV_B,
    );
  } finally {
    cleanup(fixture.base);
  }
});

test("explicit conversation_id outranks host _meta and a stale intent", async () => {
  const fixture = setup();
  try {
    seedJob(fixture, { job_id: "job-a", origin_conversation_id: CONV_A });
    const srv = new MCPServer(fixture.manager, fixture.monitor);
    recordPanelOpenIntent(fixture.state, {
      conversationId: CONV_A,
      projectRoot: fixture.project,
      now: NOW_SEC,
    });

    const explicit = await openPanel(
      srv,
      { conversation_id: CONV_B },
      { cascadeId: CONV_A },
    );
    assert.equal(explicit.session.conversation_id, CONV_B);
    assert.equal(explicit.session.source, "explicit");
    assert.equal(explicit.session.pinned, true);
    assert.deepEqual(explicit.jobs, [], "B owns no jobs");

    // A stale intent (>15s) can never bind a model open.
    recordPanelOpenIntent(fixture.state, {
      conversationId: CONV_A,
      projectRoot: fixture.project,
      now: NOW_SEC - PANEL_OPEN_INTENT_TTL_SEC - 30,
    });
    const stale = await openPanel(srv, { project_root: fixture.project });
    // A model-initiated open with real arguments but no explicit id, no host
    // `_meta` and a stale intent is STILL ownerless: it must stay an honest
    // unbound panel instead of silently following the active session.
    assert.equal(stale.session.unbound, true);
    assert.equal(stale.session.conversation_id, null);
    assert.equal(stale.session.source, "unbound");
    assert.equal(stale.session.pinned, false);
    assert.deepEqual(stale.jobs, [], "a stale intent must not leak another session's jobs");
  } finally {
    cleanup(fixture.base);
  }
});

test("read-only app polls never write panel_active_session or panel_open_intent", async () => {
  const fixture = setup();
  try {
    const srv = new MCPServer(fixture.manager, fixture.monitor);
    const before = readPanelActiveSessions(fixture.state);
    for (const [name, args] of [
      ["app_job_action", { action: "get_cockpit_state", scope: "session" }],
      ["app_job_action", { action: "refresh", surface: "side_panel", scope: "session" }],
      ["app_get_dashboard_state", { scope: "session" }],
    ] as Array<[string, Dict]>) {
      await srv.handleRequest({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name, arguments: args, _meta: { cascadeId: CONV_A } },
      });
    }
    assert.equal(fs.existsSync(panelOpenIntentPath(fixture.state)), false);
    assert.deepEqual(readPanelActiveSessions(fixture.state), before);
  } finally {
    cleanup(fixture.base);
  }
});

/* ------------------------------------------------------------------ *
 * unbound_since upgrade + UI contract
 * ------------------------------------------------------------------ */

test("unbound_since stays unbound until the tracker shows strictly newer activity", async () => {
  const fixture = setup();
  try {
    seedJob(fixture, {
      job_id: "job-a",
      origin_conversation_id: CONV_A,
      created_at: NOW_SEC - 5,
      finished_at: NOW_SEC - 1,
    });
    const srv = new MCPServer(fixture.manager, fixture.monitor);
    const opened = await openPanel(srv, {});
    const openedAt = opened.session.opened_at as number;

    // The live poll is `app_job_action(get_cockpit_state)` with unbound_since.
    const pollCockpit = async (): Promise<Dict> => {
      const response = await srv.handleRequest({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: {
          name: "app_job_action",
          arguments: {
            action: "get_cockpit_state",
            scope: "session",
            auto_follow: true,
            unbound_since: openedAt,
          },
        },
      });
      return response?.result?.structuredContent as Dict;
    };

    // Poll immediately: the tracker has no activity after the open.
    recordPanelActiveSession(fixture.state, {
      conversationId: CONV_A,
      projectRoot: fixture.project,
      source: "hook",
      now: openedAt - 5,
    });
    let poll = await pollCockpit();
    assert.equal(poll.session.unbound, true);
    assert.equal(poll.session.conversation_id, null);
    assert.deepEqual(poll.dashboard.jobs, []);

    // Activity strictly after the open binds that conversation, pinned.
    recordPanelActiveSession(fixture.state, {
      conversationId: CONV_A,
      projectRoot: fixture.project,
      source: "hook",
      now: openedAt + 2,
    });
    poll = await pollCockpit();
    assert.equal(poll.session.unbound, false);
    assert.equal(poll.session.conversation_id, CONV_A);
    assert.equal(poll.session.pinned, false);
    assert.equal(poll.session.source, "host");
    assert.deepEqual(
      poll.dashboard.jobs.map((job: Dict) => job.job_id),
      ["job-a"],
    );
  } finally {
    cleanup(fixture.base);
  }
});

test("the refresh poll also stays unbound and then upgrades", async () => {
  const fixture = setup();
  try {
    seedJob(fixture, { job_id: "job-a", origin_conversation_id: CONV_A });
    const srv = new MCPServer(fixture.manager, fixture.monitor);
    const opened = await openPanel(srv, {});
    const openedAt = opened.session.opened_at as number;

    const refresh = async (): Promise<Dict> => {
      const response = await srv.handleRequest({
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: {
          name: "app_job_action",
          arguments: {
            action: "refresh",
            surface: "side_panel",
            scope: "session",
            auto_follow: true,
            unbound_since: openedAt,
          },
        },
      });
      return response?.result?.structuredContent as Dict;
    };

    recordPanelActiveSession(fixture.state, {
      conversationId: CONV_A,
      projectRoot: fixture.project,
      source: "hook",
      now: openedAt - 1,
    });
    let state = await refresh();
    assert.equal(state.session.unbound, true);
    assert.equal(state.session.source, "unbound");
    assert.deepEqual(state.jobs, []);

    recordPanelActiveSession(fixture.state, {
      conversationId: CONV_A,
      projectRoot: fixture.project,
      source: "hook",
      now: openedAt + 1,
    });
    state = await refresh();
    assert.equal(state.session.unbound, false);
    assert.equal(state.session.conversation_id, CONV_A);
    assert.equal(state.session.pinned, false);
    assert.deepEqual(state.jobs.map((job: Dict) => job.job_id), ["job-a"]);
  } finally {
    cleanup(fixture.base);
  }
});

test("the dashboard refresh poll also stays unbound and then upgrades", async () => {
  const fixture = setup();
  try {
    seedJob(fixture, { job_id: "job-a", origin_conversation_id: CONV_A });
    const srv = new MCPServer(fixture.manager, fixture.monitor);
    const opened = await openPanel(srv, {});
    const openedAt = opened.session.opened_at as number;

    // The dashboard renderer can poll either `app_job_action(refresh)` or
    // `app_get_dashboard_state`; both must honor the same `unbound_since`
    // contract as the cockpit poll.
    const call = async (name: string, action?: string): Promise<Dict> => {
      const response = await srv.handleRequest({
        jsonrpc: "2.0",
        id: 4,
        method: "tools/call",
        params: {
          name,
          arguments: {
            ...(action ? { action } : {}),
            ...(name === "app_job_action" ? { surface: "side_panel" } : {}),
            scope: "session",
            auto_follow: true,
            unbound_since: openedAt,
          },
        },
      });
      return response?.result?.structuredContent as Dict;
    };
    const dashboardJobs = (state: Dict): Dict[] =>
      Array.isArray(state.jobs)
        ? state.jobs
        : Array.isArray(state.dashboard?.jobs)
          ? state.dashboard.jobs
          : [];
    const poll = async (): Promise<Dict[]> => {
      const refreshState = await call("app_job_action", "refresh");
      const dashboardState = await call("app_get_dashboard_state");
      assert.equal(refreshState.session.unbound, true);
      assert.equal(dashboardState.session.unbound, true);
      assert.equal(refreshState.session.conversation_id, null);
      assert.equal(dashboardState.session.conversation_id, null);
      const leaked = [...dashboardJobs(refreshState), ...dashboardJobs(dashboardState)];
      assert.deepEqual(leaked, [], "unbound dashboard refresh leaks no other session's jobs");
      return leaked;
    };

    recordPanelActiveSession(fixture.state, {
      conversationId: CONV_A,
      projectRoot: fixture.project,
      source: "hook",
      now: openedAt - 1,
    });
    await poll();

    // Activity strictly after the open binds the panel and exposes only A.
    recordPanelActiveSession(fixture.state, {
      conversationId: CONV_A,
      projectRoot: fixture.project,
      source: "hook",
      now: openedAt + 1,
    });
    const bound = await call("app_job_action", "refresh");
    assert.equal(bound.session.unbound, false);
    assert.equal(bound.session.conversation_id, CONV_A);
    assert.deepEqual(bound.jobs.map((job: Dict) => job.job_id), ["job-a"]);
  } finally {
    cleanup(fixture.base);
  }
});

test("a direct (non-MCP-wrapped) open_side_panel tool call records intent", () => {
  const stateDir = tmp();
  try {
    assert.equal(
      decide(
        {
          hookEventName: "PreToolUse",
          conversationId: CONV_B,
          workspaceRoot: "/work/b",
          toolCall: { name: "open_side_panel", args: {} },
        },
        { PLUGIN_DATA: stateDir },
      ),
      null,
    );
    const intent = freshPanelOpenIntent(stateDir, { now: NOW_SEC });
    assert.equal(intent?.conversation_id, CONV_B);
    assert.equal(intent?.project_root, "/work/b");
  } finally {
    cleanup(stateDir);
  }
});

test("cockpit contract normalizes the unbound session and drops its stale ids", () => {
  const state = normalizeCockpitState({
    session: {
      conversation_id: CONV_A,
      title: "leaked title",
      source: "unbound",
      pinned: true,
      unbound: true,
      opened_at: 4242,
      recent_sessions: [
        {
          conversation_id: CONV_B,
          title: "recent",
          updated_at: 1,
          job_count: 2,
          project_root: "/work/b",
          project_name: "b",
        },
      ],
    },
    dashboard: { jobs: [] },
  });
  assert.equal(state.session.conversationId, "");
  assert.equal(state.session.title, "");
  assert.equal(state.session.source, "unbound");
  assert.equal(state.session.pinned, false);
  assert.equal(state.session.unbound, true);
  assert.equal(state.session.openedAt, 4242);
  assert.equal(state.session.recentSessions[0]?.conversationId, CONV_B);
});

test("buildCockpitState(unboundSince) never resolves another conversation", () => {
  const fixture = setup();
  try {
    seedJob(fixture, { job_id: "job-a", origin_conversation_id: CONV_A });
    recordPanelActiveSession(fixture.state, {
      conversationId: CONV_A,
      projectRoot: fixture.project,
      source: "hook",
      now: NOW_SEC - 100,
    });
    const state = buildCockpitState(fixture.manager, fixture.monitor, {
      projectRoot: fixture.project,
      scope: "session",
      autoFollow: true,
      unboundSince: NOW_SEC,
    });
    assert.equal(state.session.unbound, true);
    assert.equal(state.session.conversation_id, null);
    assert.equal(state.session.source, "unbound");
    assert.equal(state.dashboard.jobs.length, 0);
    assert.equal(state.dashboard.summary.total, 0);
    assert.equal(state.topology.nodes.filter((node) => node.id !== "brain").length, 0);
  } finally {
    cleanup(fixture.base);
  }
});

test("the UI wires unbound polls, the bind card and the owning-session adoption", () => {
  const read = (relative: string): string =>
    fs.readFileSync(path.join(process.cwd(), relative), "utf8");
  // Real implementation files, not the `main.ts` facade.
  const transport = read("ui/src/app/transport.ts");
  const session = read("ui/src/app/session.ts");
  const actions = read("ui/src/app/actions.ts");
  const stateModule = read("ui/src/app/state.ts");
  assert.match(transport, /args\.unbound_since = state\.unboundSince/);
  assert.match(session, /args\.unbound_since = state\.unboundSince/);
  // Before the first open_side_panel result arrives, a fresh aux pane must not
  // auto-follow (it would flash another conversation's paint).
  assert.match(stateModule, /unboundPending: state_surface_is_side_panel\(\)/);
  assert.match(transport, /state\.unboundSince !== null \|\| state\.unboundPending/);
  assert.match(session, /state\.unboundSince !== null \|\| state\.unboundPending/);
  assert.match(actions, /export function adoptOpenResultSession/);
  assert.match(actions, /session\.pinned !== true/);
  assert.match(actions, /state\.unboundSince = null/);
  // The visibility guard lives in session.ts and must never gate on blur.
  assert.match(session, /document\.addEventListener\("visibilitychange", onChange\)/);
  assert.match(session, /handleUnboundVisibilityReturn\(/);
  assert.match(session, /shouldDiscardUnboundResponse\(/);
  assert.doesNotMatch(session, /addEventListener\(["']blur["']/);
  assert.doesNotMatch(session, /window\.blur|onblur\s*=/);

  const view = read("ui/src/cockpit/cockpitView.ts");
  assert.match(view, /export function unboundMarkup/);
  assert.match(view, /data-unbound-card/);
  assert.match(view, /data-unbound-session/);
  assert.match(view, /state\.session\.unbound === true/);
  assert.match(view, /is-unbound/);

  const css = read("ui/src/cockpit/cockpit.css");
  assert.match(css, /\.gi-unbound-card|\.gi-unbound \{/);
  assert.match(css, /\.gi-unbound-session/);
  // Star map containers must not asymmetrically shift positioned orbs.
  assert.doesNotMatch(
    css,
    /\.gi-star-canvas \{[^}]*padding-(?:left|right):/,
    "no asymmetric canvas padding",
  );
  assert.doesNotMatch(css, /\.gi-star-canvas \{[^}]*margin-(?:left|right):/);

  // Full ZH/EN parity for the bind card.
  const zh = read("ui/src/i18n.ts");
  for (const key of ["unbound.title", "unbound.body", "unbound.listening"]) {
    const matches = zh.match(new RegExp(`"${key}":`, "g")) ?? [];
    assert.equal(matches.length, 2, `${key} must exist in both ZH and EN`);
  }
});
})();

// ---------------------------------------------------------------------------
// cross_session_hijack.test.ts
// ---------------------------------------------------------------------------
(() => {
type Dict = Record<string, any>;

const NOW_MS = new Date(2026, 8, 9, 10, 0, 0).getTime();
const NOW_SEC = NOW_MS / 1000;
const CONV_A = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const CONV_B = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb";

function tmp(prefix = "geminiron-hijack-"): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function cleanup(...dirs: string[]): void {
  for (const dir of dirs) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      /* ignore */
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
    path.join(antigravity, "mcp"),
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

function seedJob(fixture: Fixture, meta: Dict): void {
  const jobId = String(meta.job_id);
  const jobDir = path.join(fixture.manager.jobsDir, jobId);
  fs.mkdirSync(jobDir, { recursive: true });
  const full: Dict = {
    executor: "dsh",
    role: "implementer",
    mode: "workspace_write",
    status: "completed",
    created_at: NOW_SEC - 60,
    finished_at: NOW_SEC - 20,
    exit_code: 0,
    project_root: fixture.project,
    project_name: path.basename(fixture.project),
    batch_id: "batch-hijack",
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

async function openPanel(srv: MCPServer, args: Dict = {}): Promise<Dict> {
  const response = await srv.handleRequest({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name: "open_side_panel", arguments: args },
  });
  assert.equal(response?.result?.isError, false);
  return response?.result?.structuredContent as Dict;
}

function hookEnv(stateDir: string): Record<string, string> {
  return { PLUGIN_DATA: stateDir };
}

function panelSnapshot(stateDir: string): Dict | null {
  try {
    return JSON.parse(
      fs.readFileSync(path.join(stateDir, "panel_active_session.json"), "utf8"),
    );
  } catch {
    return null;
  }
}

/** A plain auto-follow poll (no manual-panel bind window). */
async function pollAutoFollow(srv: MCPServer): Promise<Dict> {
  const response = await srv.handleRequest({
    jsonrpc: "2.0",
    id: 8,
    method: "tools/call",
    params: {
      name: "app_job_action",
      arguments: { action: "get_cockpit_state", scope: "session", auto_follow: true },
    },
  });
  return response?.result?.structuredContent as Dict;
}

/** Session A's unbound manual `+` panel poll. */
async function pollUnbound(
  srv: MCPServer,
  openedAt: number,
  autoFollow = true,
): Promise<Dict> {
  const response = await srv.handleRequest({
    jsonrpc: "2.0",
    id: 7,
    method: "tools/call",
    params: {
      name: "app_job_action",
      arguments: {
        action: "get_cockpit_state",
        scope: "session",
        auto_follow: autoFollow,
        unbound_since: openedAt,
      },
    },
  });
  return response?.result?.structuredContent as Dict;
}

/* ------------------------------------------------------------------ *
 * 1. Session B tool call + Stop must not bind A's unbound panel
 * ------------------------------------------------------------------ */

test("Session B's open_side_panel PreToolUse + tool call + Stop never binds A's unbound + panel", async () => {
  const fixture = setup();
  try {
    seedJob(fixture, { job_id: "job-b", origin_conversation_id: CONV_B });
    const srv = new MCPServer(fixture.manager, fixture.monitor);

    // Session A opens a manual `+` panel at T0.
    const opened = await openPanel(srv, {});
    const openedAt = opened.session.opened_at as number;
    assert.equal(opened.session.unbound, true);
    assert.equal(opened.session.conversation_id, null);

    // Session B runs a model-initiated open: PreToolUse records the intent,
    // then the tool call binds B's own panel (not A's).
    decide(
      {
        hookEventName: "PreToolUse",
        conversationId: CONV_B,
        workspaceRoot: fixture.project,
        toolCall: { name: "open_side_panel", args: { project_root: fixture.project } },
      },
      hookEnv(fixture.state),
    );
    const bPanel = await openPanel(srv, { project_root: fixture.project });
    assert.equal(bPanel.session.conversation_id, CONV_B);
    assert.equal(bPanel.session.pinned, false);

    // Session B's turn ends.
    decide(
      { hookEventName: "Stop", conversationId: CONV_B, fullyIdle: true },
      hookEnv(fixture.state),
    );

    // A's poll must STILL be unbound: no B activity may bind it.
    const poll = await pollUnbound(srv, openedAt);
    assert.equal(poll.session.unbound, true, "A stays unbound after B's open/Stop");
    assert.equal(poll.session.conversation_id, null);
    assert.equal(poll.session.source, "unbound");
    assert.deepEqual(poll.dashboard?.jobs ?? poll.jobs ?? [], []);
  } finally {
    cleanup(fixture.base);
  }
});

/* ------------------------------------------------------------------ *
 * 2. Notifier wake-in-flight marker + PreInvocation consumption
 * ------------------------------------------------------------------ */

test("wake PreInvocation is consumed and never updates panel_active_session; a human turn right after binds A", async () => {
  const fixture = setup();
  try {
    seedJob(fixture, { job_id: "job-a", origin_conversation_id: CONV_A });
    const srv = new MCPServer(fixture.manager, fixture.monitor);
    const opened = await openPanel(srv, {});
    const openedAt = opened.session.opened_at as number;

    // Session B's notifier records a wake before injecting the prompt.
    const token = beginWakeInflight(fixture.state, CONV_B, NOW_SEC);
    assert.ok(token);

    // B's PreInvocation carries the injected wake header.
    decide(
      {
        hookEventName: "PreInvocation",
        conversationId: CONV_B,
        workspaceRoot: fixture.project,
        prompt: "[GeminIron] dsh-010203-abcd completed (tests pass)",
      },
      hookEnv(fixture.state),
    );
    assert.equal(
      consumeWakeInflight(fixture.state, CONV_B, NOW_SEC),
      false,
      "the pre-delivery token was consumed by the hook",
    );
    const snap = panelSnapshot(fixture.state);
    assert.equal(snap?.latest?.conversation_id ?? null, null);
    let poll = await pollUnbound(srv, openedAt);
    assert.equal(poll.session.unbound, true, "A still unbound after B's wake");
    assert.equal(poll.session.conversation_id, null);

    // A header-only signal (no token, e.g. after a process restart) also skips.
    decide(
      {
        hookEventName: "PreInvocation",
        conversationId: CONV_B,
        prompt: "[GeminIron] 2 subtasks finished：",
      },
      hookEnv(fixture.state),
    );
    assert.equal(panelSnapshot(fixture.state)?.latest?.conversation_id ?? null, null);
    poll = await pollUnbound(srv, openedAt);
    assert.equal(poll.session.unbound, true);

    // A genuine human PreInvocation on A now binds A's unbound panel.
    decide(
      {
        hookEventName: "PreInvocation",
        conversationId: CONV_A,
        workspaceRoot: fixture.project,
        prompt: "please fix the failing unit test",
      },
      hookEnv(fixture.state),
    );
    const after = panelSnapshot(fixture.state);
    assert.equal(after?.latest?.conversation_id, CONV_A);
    assert.equal(after?.latest?.cause, "user_prompt");
    poll = await pollUnbound(srv, openedAt);
    assert.equal(poll.session.unbound, false);
    assert.equal(poll.session.conversation_id, CONV_A);
    assert.equal(
      poll.session.pinned,
      false,
      "manual activity binds in follow mode, not a permanent pin",
    );
    assert.equal(poll.session.source, "host");
  } finally {
    cleanup(fixture.base);
  }
});

/* ------------------------------------------------------------------ *
 * 3. auto_follow must not be hijacked either
 * ------------------------------------------------------------------ */

test("deterministic t vs t+60: B's later open/binding never hijacks A's auto_follow", async () => {
  const fixture = setup();
  try {
    seedJob(fixture, { job_id: "job-a", origin_conversation_id: CONV_A });
    seedJob(fixture, { job_id: "job-b", origin_conversation_id: CONV_B });
    const srv = new MCPServer(fixture.manager, fixture.monitor);

    // Deterministic human activity for A at exactly t = NOW_SEC.
    recordPanelActiveSession(fixture.state, {
      conversationId: CONV_A,
      projectRoot: fixture.project,
      source: "hook",
      now: NOW_SEC,
    });

    // Session B's UI open 60 seconds later: PreToolUse (MCP-wrapped), the tool
    // call itself, and a Stop. None may touch panel_active_session or the
    // wake-routing binding.
    decide(
      {
        hookEventName: "PreToolUse",
        conversationId: CONV_B,
        workspaceRoot: fixture.project,
        toolCall: {
          name: "call_mcp_tool",
          args: {
            ServerName: "geminiron_geminiron_bridge",
            ToolName: "open_side_panel",
            Arguments: JSON.stringify({ project_root: fixture.project }),
          },
        },
      },
      hookEnv(fixture.state),
    );
    const bPanel = await openPanel(srv, {
      project_root: fixture.project,
      conversation_id: CONV_B,
    });
    assert.equal(bPanel.session.conversation_id, CONV_B, "B's own panel pins B");
    decide(
      { hookEventName: "Stop", conversationId: CONV_B, fullyIdle: true },
      hookEnv(fixture.state),
    );
    assert.equal(
      fixture.manager.boundConversationBinding(),
      null,
      "open_side_panel/Stop must not rewrite the wake-routing binding",
    );

    // Even if some background MCP call advances active_conversation.json to B
    // at t + 60, A's genuine human prompt must still win auto_follow.
    fs.writeFileSync(
      fixture.manager.conversationBindingPath,
      JSON.stringify({ conversation_id: CONV_B, at: NOW_SEC + 60 }),
      "utf8",
    );
    const followed = await pollAutoFollow(srv);
    assert.equal(
      followed.session.conversation_id,
      CONV_A,
      "a later wake binding can never override human prompt activity",
    );
    assert.equal(followed.session.source, "hook_active");
    assert.deepEqual(
      (followed.dashboard?.jobs ?? followed.jobs ?? []).map((job: Dict) => job.job_id),
      ["job-a"],
    );

    const direct = buildCockpitState(fixture.manager, fixture.monitor, {
      projectRoot: fixture.project,
      scope: "session",
      autoFollow: true,
    });
    assert.equal(direct.session.conversation_id, CONV_A);
  } finally {
    cleanup(fixture.base);
  }
});

test("legacy/non-prompt panel entries are never accepted by unbound auto-bind", () => {
  const stateDir = tmp();
  try {
    // Simulate a pre-fix write: a valid conversation id with no cause.
    fs.writeFileSync(
      path.join(stateDir, "panel_active_session.json"),
      JSON.stringify({
        version: 1,
        latest: {
          conversation_id: CONV_B,
          project_root: "/work/b",
          updated_at: NOW_SEC + 10,
          source: "hook",
        },
        by_project: {},
      }),
    );
    assert.equal(panelActivity(stateDir), null);
    assert.equal(panelActivitySince(stateDir, NOW_SEC - 100), null);
    assert.equal(selectPanelActiveSession(readPanelActiveSessions(stateDir), "/work/b"), null);

    // A direct record defaults to the eligible human-prompt cause.
    const entry = recordPanelActiveSession(stateDir, {
      conversationId: CONV_A,
      projectRoot: "/work/a",
      source: "hook",
      now: NOW_SEC,
    });
    assert.equal(entry?.cause, "user_prompt");
    assert.equal(panelActivity(stateDir)?.conversation_id, CONV_A);
    assert.equal(
      panelActivitySince(stateDir, NOW_SEC - 1)?.conversation_id,
      CONV_A,
    );
  } finally {
    cleanup(stateDir);
  }
});

/* ------------------------------------------------------------------ *
 * 4. Frontend tab-visibility guard
 * ------------------------------------------------------------------ */
})();
