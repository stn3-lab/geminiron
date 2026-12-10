// Runtime regression coverage for delegated prompt routing.
//
// These tests drive the *real* `installRootEventHandlers()` router through the
// mini-DOM (bubbling click/keydown events, ancestor attributes) instead of
// matching source text, so a future refactor cannot silently reintroduce
// duplicate root listeners or double-confirm a destructive job action.

import { test, afterEach } from "vitest";
import assert from "node:assert/strict";

type Dict = Record<string, any>;
type CallServerToolInput = { name: string; arguments: Dict };

interface Harness {
  dom: { document: any; restore: () => void };
  root: any;
  shell: typeof import("./shell");
  stateModule: typeof import("./state");
  actions: typeof import("./actions");
  calls: CallServerToolInput[];
  timers: Set<number>;
}

let harness: Harness | null = null;

/**
 * Install the mini-DOM *before* importing any app module: `shell.ts` resolves
 * its `#app` root at module init and `state.ts` reads the surface meta tag.
 */
async function setup(): Promise<Harness> {
  if (harness) return harness;
  const { installMiniDom } = await import("../../../tests/helpers/miniDom");
  const dom = installMiniDom();
  const globals = globalThis as unknown as Dict;
  const timers = new Set<number>();

  // The app modules expect a browser-shaped `window`; miniDom only owns the DOM.
  // Timers are tracked so transient-notice/armed-action delays never hold the
  // test process open for 4.5s after the suite completes.
  const browserWindow = globals.window as Dict;
  browserWindow.setTimeout = (callback: () => void, delay?: number) => {
    const id = setTimeout(callback, delay) as unknown as number;
    timers.add(id);
    return id;
  };
  browserWindow.clearTimeout = (id: number) => {
    timers.delete(id);
    clearTimeout(id);
  };
  browserWindow.setInterval = setInterval;
  browserWindow.clearInterval = clearInterval;
  browserWindow.requestAnimationFrame = (callback: (time: number) => void) =>
    setTimeout(() => callback(Date.now()), 0) as unknown as number;
  browserWindow.cancelAnimationFrame = (handle: number) => clearTimeout(handle);
  browserWindow.matchMedia = () => ({
    matches: false,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  });
  browserWindow.scrollX = 0;
  browserWindow.scrollY = 0;
  browserWindow.scrollTo = () => undefined;
  globals.CSS = {
    escape: (value: string): string => String(value).replace(/["\\]/gu, "\\$&"),
  };

  // `shell.ts` throws unless `#app` already exists; the app modules also expect
  // the mount to be the first descendant of `<body>`.
  const appRoot = dom.document.createElement("div");
  appRoot.setAttribute("id", "app");
  appRoot.setAttribute("class", "app");
  dom.document.body.append(appRoot);

  const shell = await import("./shell");
  const stateModule = await import("./state");
  const actions = await import("./actions");

  const calls: CallServerToolInput[] = [];
  (shell.app as unknown as { callServerTool: (input: CallServerToolInput) => Promise<unknown> }).callServerTool =
    async (input: CallServerToolInput) => {
      calls.push(input);
      return { isError: false, structuredContent: { ok: true, applied: true } };
    };

  stateModule.state.dashboard = {
    jobs: [
      { id: "job-cancel" },
      { id: "job-merge" },
      { id: "job-cleanup" },
    ],
  } as unknown as typeof stateModule.state.dashboard;
  // Keep `fetchDashboard()` a no-op: this test only counts tool calls.
  stateModule.state.connected = false;
  stateModule.state.hostCapabilities = undefined;

  harness = { dom, root: shell.root, shell, stateModule, actions, calls, timers };
  return harness;
}

/** Build `<button data-action=… data-job-id=…><span>label</span></button>`. */
function actionButton(document: any, action: string, jobId: string): Dict {
  const button = document.createElement("button");
  button.setAttribute("data-action", action);
  button.setAttribute("data-job-id", jobId);
  const label = document.createElement("span");
  label.textContent = action;
  button.append(label);
  return button;
}

/** Let queued async click handlers settle. */
async function flush(turns = 8): Promise<void> {
  for (let index = 0; index < turns; index += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

afterEach(() => {
  if (!harness) return;
  harness.stateModule.disarmAction(false);
  for (const id of harness.timers) clearTimeout(id);
  harness.timers.clear();
});

test("a second installRootEventHandlers() call never duplicates root delegation", async () => {
  const app = await setup();
  assert.equal(app.root.listenerCount("click"), 0, "no root router before boot installs it");
  assert.equal(app.root.listenerCount("keydown"), 0, "no root router before boot installs it");

  app.actions.installRootEventHandlers();
  assert.equal(app.root.listenerCount("click"), 1, "the first install binds exactly one click router");
  assert.equal(app.root.listenerCount("keydown"), 1, "the first install binds exactly one keydown router");

  app.actions.installRootEventHandlers();
  assert.equal(
    app.root.listenerCount("click"),
    1,
    "exactly one root click router must be bound after a double boot",
  );
  assert.equal(
    app.root.listenerCount("keydown"),
    1,
    "exactly one root keydown router must be bound after a double boot",
  );
});

test("destructive [data-action] clicks arm first and confirm exactly once", async () => {
  const app = await setup();
  const drawer = app.dom.document.createElement("div");
  drawer.setAttribute("data-drawer-layer", "");
  app.root.append(drawer);

  const cases: Array<{ action: "cancel" | "merge_worktree" | "cleanup_worktree"; jobId: string }> = [
    { action: "cancel", jobId: "job-cancel" },
    { action: "merge_worktree", jobId: "job-merge" },
    { action: "cleanup_worktree", jobId: "job-cleanup" },
  ];
  for (const entry of cases) {
    const button = actionButton(app.dom.document, entry.action, entry.jobId);
    drawer.append(button);

    const before = app.calls.length;
    // Click the nested label: the event must bubble label -> button -> root.
    button.querySelector("span").click();
    await flush();

    assert.equal(
      app.calls.length,
      before,
      `${entry.action}: the first click must only arm, never call the server`,
    );
    assert.equal(
      app.stateModule.state.armedAction,
      `${entry.jobId}:${entry.action}`,
      `${entry.action}: the first click must enter the armed state`,
    );

    button.querySelector("span").click();
    await flush();

    assert.equal(
      app.calls.length,
      before + 1,
      `${entry.action}: the second click must call the server exactly once`,
    );
    const call = app.calls.at(-1);
    assert.equal(call?.name, "app_job_action", `${entry.action}: tool name`);
    assert.equal(call?.arguments.action, entry.action, `${entry.action}: payload action`);
    assert.equal(call?.arguments.job_id, entry.jobId, `${entry.action}: payload job id`);
    assert.equal(
      app.stateModule.state.armedAction,
      null,
      `${entry.action}: confirmation must clear the armed state`,
    );
  }
  assert.equal(app.calls.length, cases.length, "each action must call the server exactly once");
});

test("one [data-toggle-topology] click flips the topology exactly once", async () => {
  const app = await setup();
  const toggle = app.dom.document.createElement("button");
  toggle.setAttribute("data-toggle-topology", "");
  const label = app.dom.document.createElement("span");
  toggle.append(label);
  app.root.append(toggle);

  assert.equal(app.stateModule.state.topologyCollapsed, false);
  label.click();
  await flush();
  assert.equal(
    app.stateModule.state.topologyCollapsed,
    true,
    "one click must flip the topology once, not twice (duplicate listeners)",
  );
});

test("importing render.ts does not register itself and registerPainter() is idempotent", async () => {
  const app = await setup();
  const { setPainter, requestRefresh } = app.shell;

  // 1. A pre-registered painter must survive `import "./render"` untouched:
  //    registration is an explicit boot step, never a module-load side effect.
  let probeCalls = 0;
  setPainter(() => {
    probeCalls += 1;
  });
  const render = await import("./render");
  requestRefresh();
  assert.equal(probeCalls, 1, "render.ts must not steal the painter channel on import");

  // 2. The first explicit registration replaces it; a defensive second call
  //    must keep that exact channel instead of installing a duplicate closure.
  render.registerPainter();
  let secondProbeCalls = 0;
  setPainter(() => {
    secondProbeCalls += 1;
  });
  render.registerPainter();
  requestRefresh();
  assert.equal(
    secondProbeCalls,
    1,
    "registerPainter() must be idempotent: a second call leaves the live channel alone",
  );

  setPainter(null);
});

test("open_side_panel results bind locally and a bare + open clears to unbound", async () => {
  const app = await setup();
  const state = app.stateModule.state;
  state.activeConversationId = "chat-a";
  state.displayedConversationId = "chat-a";
  state.sessionProjectRoot = "/projects/a";
  state.seenPanelOpenSeq = 0;

  // A bound explicit open replaces the old selection and records its seq.
  app.actions.adoptOpenResultSession(
    {
      session: { conversation_id: "chat-b", source: "explicit" },
      panel_open: { conversation_id: "chat-b", project_root: "/projects/b", seq: 1 },
    },
    { refresh: false },
  );
  assert.equal(state.activeConversationId, "chat-b");
  assert.equal(state.sessionProjectRoot, "/projects/b");
  assert.equal(state.seenPanelOpenSeq, 1);

  // A wake-turn open does not bump panel_open and must not hijack the session
  // that is already displayed.
  app.actions.adoptOpenResultSession(
    {
      session: { conversation_id: "chat-wake", source: "explicit" },
      panel_open: { conversation_id: "chat-b", project_root: "/projects/b", seq: 1 },
      wake_turn: true,
      panel_open_updated: false,
    },
    { refresh: false, generation: state.sessionGeneration },
  );
  assert.equal(state.activeConversationId, "chat-b");

  // A non-advancing bound result (same/older seq) is stale even without an
  // explicit wake flag, so it cannot overwrite the displayed session.
  app.actions.adoptOpenResultSession(
    {
      session: { conversation_id: "stale-old", source: "explicit" },
      panel_open: { conversation_id: "stale-old", project_root: "/projects/old", seq: 1 },
    },
    { refresh: false, generation: state.sessionGeneration },
  );
  assert.equal(state.activeConversationId, "chat-b");

  // A newer explicit open in this window switches the panel.
  state.activeConversationId = "chat-a";
  app.actions.adoptOpenResultSession(
    {
      session: { conversation_id: "chat-c", source: "explicit" },
      panel_open: { conversation_id: "chat-c", project_root: "/projects/c", seq: 2 },
    },
    { refresh: false },
  );
  assert.equal(state.activeConversationId, "chat-c");
  assert.equal(state.latestPanelOpen?.seq, 2);

  // A bare `+` open is authoritative: return to the unbound picker.
  app.actions.adoptOpenResultSession(
    {
      session: {
        conversation_id: null,
        source: "unbound",
        unbound: true,
        opened_at: null,
      },
      // A bare `+` open reports this by design; it must still clear.
      panel_open_updated: false,
    },
    { refresh: false },
  );
  assert.equal(state.activeConversationId, "");
  assert.equal(state.displayedConversationId, "");
});

test("late open results cannot overwrite a newer manual selection", async () => {
  const app = await setup();
  const state = app.stateModule.state;

  // Manual picker selection: a stale bare-open result must not clear it.
  state.activeConversationId = "manual-chat";
  state.displayedConversationId = "manual-chat";
  state.sessionProjectRoot = "/projects/manual";
  state.seenPanelOpenSeq = 3;
  state.sessionGeneration = 7;
  app.actions.adoptOpenResultSession(
    {
      session: { conversation_id: null, source: "unbound", unbound: true },
    },
    { refresh: false, generation: 6 },
  );
  assert.equal(state.activeConversationId, "manual-chat");
  assert.equal(state.displayedConversationId, "manual-chat");

  // An even newer-looking bound result from an older generation is rejected.
  state.activeConversationId = "fresh-chat";
  state.displayedConversationId = "fresh-chat";
  state.sessionProjectRoot = "/projects/fresh";
  state.seenPanelOpenSeq = 3;
  state.sessionGeneration = 8;
  app.actions.adoptOpenResultSession(
    {
      session: { conversation_id: "stale-chat", source: "explicit" },
      panel_open: {
        conversation_id: "stale-chat",
        project_root: "/projects/stale",
        seq: 4,
      },
    },
    { refresh: false, generation: 7 },
  );
  assert.equal(state.activeConversationId, "fresh-chat");
  assert.equal(state.seenPanelOpenSeq, 3, "a rejected result consumes nothing");
});
