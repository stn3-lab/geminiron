import { test } from "node:test";
import assert from "node:assert/strict";
import { createFetchCoordinator } from "./fetchCoordinator";
import {
  SidePanelCockpitAdapter,
  type SidePanelCockpitHost,
} from "./sidePanelAdapter";
import {
  advanceSessionSelection,
  applySessionResponseWithTransient,
  captureSessionRequest,
  createSessionSelection,
  isSessionRequestCurrent,
  resetTransientUiSelection,
  type SessionFollowState,
  type SessionRequestToken,
  type SessionSelection,
  type TransientUiSelection,
  advanceUnboundSince,
  canPollUnboundAutoBind,
  handleUnboundVisibilityReturn,
  shouldDiscardUnboundResponse,
} from "./sessionState";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { MCPServer } from "../../../src/mcp/server";
import { buildCockpitState } from "../../../src/cockpit/cockpit_bridge";
import { ContextMonitor } from "../../../src/cockpit/context_monitor";
import {
  decide,
  isWakePromptPayload,
} from "../../../src/guard/hook_guard";
import * as jobs from "../../../src/jobs/jobs";
import * as notifier from "../../../src/wake/notifier";
import {
  WAKE_INFLIGHT_TTL_SEC,
  beginWakeInflight,
  cancelWakeInflight,
  consumeWakeInflight,
  panelActivity,
  panelActivitySince,
  readPanelActiveSessions,
  recordPanelActiveSession,
  recordPanelOpenIntent,
  selectPanelActiveSession,
  wakeInflightPath,
} from "../../../src/shared/panel_session";

type Dict = Record<string, any>;
/// <reference lib="dom" />

// ---------------------------------------------------------------------------
// cockpit_session_race.test.ts
// ---------------------------------------------------------------------------
(() => {
// Behavioral regressions for the session-switch race (B1) and Auto-follow
// transient-state reset (M3). These drive the real fetch coordinator and the
// real session-selection helpers instead of matching source text.



interface Snapshot {
  conversationId: string;
  pinned: boolean;
}

interface TestState {
  selection: SessionSelection;
  displayedConversationId: string;
  cockpit: Snapshot | null;
  cache: string[];
  transient: TransientUiSelection & { sideTab: string };
}

function makeState(pin = ""): TestState {
  return {
    selection: createSessionSelection(pin),
    displayedConversationId: "",
    cockpit: null,
    cache: [],
    transient: {
      sideDetailOpen: false,
      selectedJobId: "",
      drawerOpen: false,
      sideTab: "overview",
      expandedGraphRows: [],
      hoverPopoverId: null,
      starSelectionId: null,
    },
  };
}

/** Mirrors main.ts's guarded commit (selection check + transient reset). */
function commit(
  state: TestState,
  token: SessionRequestToken,
  snapshot: Snapshot,
): boolean {
  if (!isSessionRequestCurrent(token, state.selection)) return false;
  const previousPin = state.selection.pinnedConversationId;
  const follow: SessionFollowState = {
    pinnedConversationId: state.selection.pinnedConversationId,
    displayedConversationId: state.displayedConversationId,
  };
  const transition = applySessionResponseWithTransient(
    { ...follow, ...state.transient },
    { conversationId: snapshot.conversationId, pinned: snapshot.pinned },
  );
  if (transition.result.pinnedConversationId !== previousPin) {
    // A host/explicit pin is authoritative and advances the generation.
    state.selection = {
      generation: state.selection.generation + 1,
      pinnedConversationId: transition.result.pinnedConversationId,
      projectRoot: state.selection.projectRoot,
    };
  }
  state.displayedConversationId = transition.result.displayedConversationId;
  state.cockpit = snapshot;
  state.cache.push(snapshot.conversationId);
  state.transient = {
    sideDetailOpen: transition.state.sideDetailOpen,
    selectedJobId: transition.state.selectedJobId,
    drawerOpen: transition.state.drawerOpen,
    sideTab: transition.state.sideTab,
    expandedGraphRows: transition.state.expandedGraphRows,
    hoverPopoverId: transition.state.hoverPopoverId,
    starSelectionId: transition.state.starSelectionId,
  };
  return true;
}

function harness(
  state: TestState,
  respond: (requestPin: string | null, requestId: number) => Promise<Snapshot>,
): {
  fetch(options?: { force?: boolean }): Promise<Snapshot | null>;
  requests: Array<string | null>;
} {
  const requests: Array<string | null> = [];
  const coordinator = createFetchCoordinator<Snapshot>({
    current: () => state.cockpit,
    run: async (context) => {
      const token = captureSessionRequest(state.selection);
      const requestPin = token.pinnedConversationId || null;
      requests.push(requestPin);
      const snapshot = await respond(requestPin, context.requestId);
      if (
        context.superseded() ||
        !isSessionRequestCurrent(token, state.selection)
      ) {
        // Ignore the stale response completely: no pin/displayed/cache write.
        return state.cockpit;
      }
      commit(state, token, snapshot);
      return snapshot;
    },
  });
  return { fetch: coordinator.fetch, requests };
}

function deferred<T>(): {
  promise: Promise<T>;
  resolve(value: T): void;
} {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const flush = async (): Promise<void> => {
  await Promise.resolve();
  await Promise.resolve();
};

test("B1 stale pinned-A response cannot revert a switch to pinned B", async () => {
  const state = makeState("A");
  const gateA = deferred<Snapshot>();
  const { fetch, requests } = harness(state, async (requestPin) => {
    if (requestPin === "A") return gateA.promise;
    return { conversationId: requestPin ?? "auto", pinned: true };
  });

  // A poll starts for pinned A and is still in flight.
  const poll = fetch();
  await flush();
  assert.deepEqual(requests, ["A"]);

  // User switches to pinned B while A is in flight; this queues a forced read.
  state.selection = advanceSessionSelection(state.selection, "B");
  state.cockpit = null;
  state.displayedConversationId = "";
  const forced = fetch({ force: true });

  // The stale A response arrives after the switch.
  gateA.resolve({ conversationId: "A", pinned: true });
  await Promise.all([poll, forced]);

  assert.equal(state.selection.pinnedConversationId, "B", "pin must stay on B");
  assert.equal(state.displayedConversationId, "B");
  assert.deepEqual(state.cache, ["B"], "stale A must never reach the cache");
  // The follow-up request rebuilt its args from the current user selection.
  assert.deepEqual(requests, ["A", "B"]);
});

test("B1 stale pinned-A response cannot revert a switch to Auto-follow", async () => {
  const state = makeState("A");
  const gateA = deferred<Snapshot>();
  const { fetch, requests } = harness(state, async (requestPin) => {
    if (requestPin === "A") return gateA.promise;
    return { conversationId: "auto-live", pinned: false };
  });

  const poll = fetch();
  await flush();
  assert.deepEqual(requests, ["A"]);

  // User selects "Follow active session" (auto) while A is in flight.
  state.selection = advanceSessionSelection(state.selection, null);
  state.cockpit = null;
  state.displayedConversationId = "";
  const forced = fetch({ force: true });

  // The stale A response (which is pinned=true) arrives afterwards.
  gateA.resolve({ conversationId: "A", pinned: true });
  await Promise.all([poll, forced]);

  assert.equal(state.selection.pinnedConversationId, "", "auto-follow must not become pinned");
  assert.equal(state.displayedConversationId, "auto-live");
  assert.deepEqual(state.cache, ["auto-live"], "stale A must never reach the cache");
  // Auto-follow omits conversation_id on the follow-up request.
  assert.deepEqual(requests, ["A", null]);
});

test("B1 stale auto response cannot pin over a newer explicit B selection", async () => {
  const state = makeState("");
  const gateAuto = deferred<Snapshot>();
  const { fetch, requests } = harness(state, async (requestPin) => {
    if (requestPin === null) return gateAuto.promise;
    return { conversationId: requestPin, pinned: true };
  });

  const poll = fetch();
  await flush();
  assert.deepEqual(requests, [null]);

  state.selection = advanceSessionSelection(state.selection, "B");
  state.cockpit = null;
  state.displayedConversationId = "";
  const forced = fetch({ force: true });

  gateAuto.resolve({ conversationId: "auto-stale", pinned: false });
  await Promise.all([poll, forced]);

  assert.equal(state.selection.pinnedConversationId, "B");
  assert.equal(state.displayedConversationId, "B");
  assert.deepEqual(state.cache, ["B"]);
  assert.deepEqual(requests, [null, "B"]);
});

test("M3 Auto-follow A→B clears drill-down, job, graph and hover transient state", () => {
  const state = makeState("");
  // First paint of Auto-follow session A.
  const first = applySessionResponseWithTransient(
    {
      pinnedConversationId: "",
      displayedConversationId: "",
      ...state.transient,
    },
    { conversationId: "A", pinned: false },
  );
  assert.equal(first.result.changed, false, "first paint has nothing to reset");
  assert.equal(first.state.displayedConversationId, "A");

  // The user drills into a job, opens Git Graph rows and hovers a node.
  const transient = {
    pinnedConversationId: "",
    displayedConversationId: "A",
    sideDetailOpen: true,
    selectedJobId: "job-a",
    drawerOpen: true,
    sideTab: "logs",
    expandedGraphRows: ["job-a", "job-b"],
    hoverPopoverId: "job-a",
    starSelectionId: "job-a",
  };
  const switched = applySessionResponseWithTransient(transient, {
    conversationId: "B",
    pinned: false,
  });
  assert.equal(switched.result.changed, true);
  assert.equal(switched.result.resetTransient, true);
  assert.equal(switched.state.sideDetailOpen, false);
  assert.equal(switched.state.selectedJobId, "");
  assert.equal(switched.state.drawerOpen, false);
  assert.equal(switched.state.sideTab, "overview");
  assert.deepEqual(switched.state.expandedGraphRows, []);
  assert.equal(switched.state.hoverPopoverId, null);
  assert.equal(switched.state.starSelectionId, null);

  // The shared reset helper is idempotent and also usable by the switcher.
  const reset = resetTransientUiSelection({
    sideDetailOpen: true,
    selectedJobId: "job-b",
    drawerOpen: true,
    sideTab: "files",
    expandedGraphRows: ["job-b"],
    hoverPopoverId: "job-b",
    starSelectionId: "job-b",
  });
  assert.equal(reset.sideDetailOpen, false);
  assert.equal(reset.selectedJobId, "");
  assert.deepEqual(reset.expandedGraphRows, []);
  assert.equal(reset.hoverPopoverId, null);
  assert.equal(reset.starSelectionId, null);
});

test("M1 re-selecting the same pin with a changed project root is a full transition", () => {
  const original = createSessionSelection("conv-a", "/projects/a");
  const staleToken = captureSessionRequest(original);

  const reselected = advanceSessionSelection(original, "conv-a", "/projects/b");
  assert.notEqual(reselected, original, "same pin + new root must advance");
  assert.equal(reselected.generation, original.generation + 1);
  assert.equal(reselected.pinnedConversationId, "conv-a");
  assert.equal(reselected.projectRoot, "/projects/b");
  assert.equal(
    isSessionRequestCurrent(staleToken, reselected),
    false,
    "an in-flight response for the old project root is stale",
  );

  // Re-selecting the exact same pin+root stays a no-op.
  const idempotent = advanceSessionSelection(reselected, "conv-a", "/projects/b");
  assert.equal(idempotent, reselected);
  assert.equal(
    isSessionRequestCurrent(captureSessionRequest(reselected), idempotent),
    true,
  );
});

test("B2 an in-flight Auto/A adapter poll cannot repaint over a user pin to B", async () => {
  const state = {
    selection: createSessionSelection(""),
    displayedConversationId: "A",
    cockpit: { session: { conversationId: "A", pinned: false }, projectRoot: "/projects/a" },
    cache: [] as string[],
  };
  const requests: Array<Record<string, unknown>> = [];
  const gateA = deferred<unknown>();
  const snapshot = (id: string, pinned: boolean, root: string): Record<string, unknown> => ({
    session: { conversation_id: id, pinned, title: id },
    project_root: root,
    context: { conversation_id: id, used_pct: 10 },
  });

  const host = {
    app: {
      callServerTool: async (request: { arguments: Record<string, unknown> }) => {
        requests.push(request.arguments);
        return { isError: false, structuredContent: await gateA.promise };
      },
    },
    dashboard: () => null,
    scope: () => ({
      projectRoot: state.selection.projectRoot || null,
      conversationId: state.selection.pinnedConversationId || null,
      window: "5h",
      limit: 40,
      scope: "session",
    }),
    cockpitState: () => state.cockpit,
    sessionRequestToken: () => captureSessionRequest(state.selection),
    applyCockpitState: (next: any, token?: SessionRequestToken) => {
      if (token && !isSessionRequestCurrent(token, state.selection)) return false;
      const id = next.session.conversationId as string;
      state.displayedConversationId = id;
      state.cockpit = {
        session: { conversationId: id, pinned: next.session.pinned === true },
        projectRoot: next.projectRoot,
      };
      state.cache.push(id);
      return true;
    },
    hostCapabilities: () => ({ serverTools: true }),
    refresh: () => undefined,
    notify: () => undefined,
    openFullPanel: () => undefined,
  } as unknown as SidePanelCockpitHost;
  const adapter = new SidePanelCockpitAdapter(host);

  // Adapter poll starts for Auto/A.
  const poll = adapter.fetchState();
  await flush();
  assert.equal(requests.length, 1);
  assert.equal(requests[0]?.auto_follow, true, "Auto/A sends auto_follow without a pin");
  assert.equal(requests[0]?.conversation_id, undefined);

  // The user clicks/pins B before the A response returns.
  state.selection = advanceSessionSelection(state.selection, "conv-b", "/projects/b");
  state.displayedConversationId = "conv-b";
  state.cockpit = {
    session: { conversationId: "conv-b", pinned: true },
    projectRoot: "/projects/b",
  };
  state.cache.push("conv-b");

  // Stale Auto/A response finally arrives.
  gateA.resolve(snapshot("A", false, "/projects/a"));
  const result = await poll;

  assert.equal(state.selection.pinnedConversationId, "conv-b", "pin must stay on B");
  assert.equal(state.displayedConversationId, "conv-b");
  assert.deepEqual(state.cache, ["conv-b"], "stale A must never be applied/cached");
  assert.equal(
    (result as any)?.session?.conversationId,
    "conv-b",
    "the adapter returns the live B snapshot, never stale A",
  );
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

test("visibility return advances unboundSince AND sessionGeneration; hidden responses are rejected", () => {
  // While hidden, an unbound panel must not poll auto-bind at all.
  assert.equal(canPollUnboundAutoBind(true), false);
  assert.equal(canPollUnboundAutoBind(false), true);

  const t0 = 1_700_000_000;
  const beforeSelection = {
    generation: 7,
    pinnedConversationId: "",
    projectRoot: "",
  };
  // A poll token captured before the return must be invalid after the bump.
  const staleToken = captureSessionRequest(beforeSelection);
  const transition = handleUnboundVisibilityReturn(
    { unboundSince: t0, sessionGeneration: 7 },
    { returnedFromHidden: true, unbound: true, nowSec: t0 + 600 },
  );
  assert.equal(transition.unboundSince, t0 + 600);
  assert.equal(transition.sessionGeneration, 8);
  assert.equal(transition.advanced, true);
  assert.equal(
    isSessionRequestCurrent(staleToken, {
      generation: transition.sessionGeneration,
      pinnedConversationId: "",
      projectRoot: "",
    }),
    false,
    "a pre-return cockpit/dashboard token is stale",
  );
  assert.equal(
    isSessionRequestCurrent(staleToken, beforeSelection),
    true,
    "the same token would have been current without the generation bump",
  );

  // Hidden responses that would auto-bind an unbound panel are discarded.
  assert.equal(shouldDiscardUnboundResponse(true, t0), true);
  assert.equal(shouldDiscardUnboundResponse(false, t0), false);
  assert.equal(shouldDiscardUnboundResponse(true, null), false);

  // A normal tick (not a hidden→visible return) never advances anything.
  const steady = handleUnboundVisibilityReturn(
    { unboundSince: t0 + 600, sessionGeneration: 8 },
    { returnedFromHidden: false, unbound: true, nowSec: t0 + 700 },
  );
  assert.equal(steady.unboundSince, t0 + 600);
  assert.equal(steady.sessionGeneration, 8);
  assert.equal(steady.advanced, false);

  // Not unbound: the return leaves selection identity untouched.
  const pinned = handleUnboundVisibilityReturn(
    { unboundSince: null, sessionGeneration: 9 },
    { returnedFromHidden: true, unbound: false, nowSec: t0 + 800 },
  );
  assert.equal(pinned.unboundSince, null);
  assert.equal(pinned.sessionGeneration, 9);
});

test("session.ts gates unbound auto-bind on visibility, not window blur", () => {
  // The guard is implemented in `ui/src/app/session.ts`; the `main.ts` facade
  // only re-exports it, so asserting the facade guarded nothing but prose.
  const source = fs.readFileSync(
    path.join(process.cwd(), "ui/src/app/session.ts"),
    "utf8",
  );
  assert.match(source, /handleUnboundVisibilityReturn\(/);
  assert.match(source, /shouldDiscardUnboundResponse\(/);
  assert.match(
    source,
    /document\.addEventListener\("visibilitychange", onChange\)/,
  );
  // The side panel lives in an iframe: blur fires when the user clicks the
  // adjacent chat box while the document remains visible. Never gate on it.
  assert.doesNotMatch(source, /addEventListener\(["']blur["']/);
  assert.doesNotMatch(source, /window\.blur|onblur\s*=/);
});
})();
