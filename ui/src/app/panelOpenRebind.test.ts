// Dashboard-driven panel-open rebind.
//
// A dashboard poll may observe a newer `panel_open.seq` before the cockpit poll
// does. The bind must repaint the exact new session immediately and restore the
// idle cockpit cadence; otherwise the unbound cockpit read is rejected by the
// generation guard and the panel stays on the unbound card for another tick.

import { test, afterEach } from "vitest";
import assert from "node:assert/strict";

type Dict = Record<string, any>;

interface Harness {
  dom: { document: any; restore: () => void };
  state: typeof import("./state");
  transport: typeof import("./transport");
  session: typeof import("./session");
  calls: Array<{ name: string; arguments: Dict }>;
  delays: number[];
  restoreTimers: () => void;
}

let harness: Harness | null = null;

async function setup(): Promise<Harness> {
  if (harness) return harness;
  const { installMiniDom } = await import("../../../tests/helpers/miniDom");
  const dom = installMiniDom();
  const globals = globalThis as unknown as Dict;
  const browserWindow = globals.window as Dict;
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

  const appRoot = dom.document.createElement("div");
  appRoot.setAttribute("id", "app");
  dom.document.body.append(appRoot);

  const stateModule = await import("./state");
  const transport = await import("./transport");
  const session = await import("./session");
  const state = stateModule.state;
  state.surface = "side_panel";
  state.connected = true;
  state.autoRefresh = true;
  state.hostCapabilities = {
    serverTools: { listChanged: false },
  } as unknown as typeof state.hostCapabilities;
  state.activeConversationId = "";
  state.sessionProjectRoot = "";
  state.displayedConversationId = "";
  state.seenPanelOpenSeq = 0;
  state.latestPanelOpen = null;
  state.cockpitState = null;
  state.dashboard = null;
  state.lastDashboardSignature = "";
  state.polling = false;
  state.dashboardSeq = 0;
  state.pollTimer = undefined;
  state.cockpitPollTimer = undefined;

  const calls: Array<{ name: string; arguments: Dict }> = [];
  const shell = await import("./shell");
  (shell.app as unknown as {
    callServerTool: (input: Dict) => Promise<unknown>;
  }).callServerTool = async (input: Dict) => {
    calls.push({ name: String(input.name), arguments: input.arguments as Dict });
    const args = (input.arguments ?? {}) as Dict;
    if (args.action === "get_cockpit_state") {
      return {
        isError: false,
        structuredContent: {
          session: { conversation_id: "conv-a" },
          context: { conversation_id: "conv-a" },
        },
      };
    }
    return {
      isError: false,
      structuredContent: {
        jobs: [],
        batches: [],
        projects: [],
        active_project: {},
        session: { conversation_id: "conv-a" },
      },
    };
  };

  const delays: number[] = [];
  const originalSetInterval = browserWindow.setInterval;
  const originalClearInterval = browserWindow.clearInterval;
  let nextId = 1;
  browserWindow.setInterval = (_callback: () => void, delay?: number): number => {
    delays.push(Number(delay));
    return nextId++;
  };
  browserWindow.clearInterval = () => undefined;

  harness = {
    dom,
    state: stateModule,
    transport,
    session,
    calls,
    delays,
    restoreTimers: () => {
      browserWindow.setInterval = originalSetInterval;
      browserWindow.clearInterval = originalClearInterval;
    },
  };
  return harness;
}

async function flush(turns = 12): Promise<void> {
  for (let index = 0; index < turns; index += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

afterEach(() => {
  if (!harness) return;
  harness.transport.setPanelOpenRebindHandler(null);
  harness.state.state.cockpitPollTimer = undefined;
  harness.state.state.pollTimer = undefined;
  harness.restoreTimers();
  harness.dom.restore();
  harness = null;
});

test("a dashboard panel_open bind immediately refreshes cockpit/telemetry and restores POLL_MS", async () => {
  const h = await setup();
  const { UNBOUND_POLL_MS, POLL_MS } = await import("./shell");
  h.session.installPanelOpenRebindHandler();

  // Establish the unbound cadence first.
  h.session.scheduleCockpitPolling();
  assert.equal(h.delays.at(-1), UNBOUND_POLL_MS);

  h.transport.commitDashboard({
    surface: "side_panel",
    jobs: [],
    batches: [],
    projects: [],
    session: { unbound: false, conversation_id: "conv-a" },
    panel_open: { conversation_id: "conv-a", project_root: "/p/a", seq: 1 },
  });

  assert.equal(h.state.state.activeConversationId, "conv-a");
  assert.equal(
    h.delays.at(-1),
    POLL_MS,
    "the bind must synchronously reschedule cockpit polling at the idle cadence",
  );

  await flush();
  assert.equal(
    h.calls.some(
      (call) =>
        call.arguments.action === "get_cockpit_state" &&
        call.arguments.conversation_id === "conv-a",
    ),
    true,
    "the bind must force a cockpit read for the new exact conversation",
  );
  assert.equal(
    h.calls.some(
      (call) =>
        call.arguments.action === "refresh" &&
        call.arguments.conversation_id === "conv-a",
    ),
    true,
    "the bind must force the telemetry/dashboard refresh too",
  );
  assert.equal(h.state.state.cockpitState?.session.conversationId, "conv-a");
});

test("a background poll for conversation A never hijacks a panel bound to B", async () => {
  const h = await setup();
  const state = h.state.state;
  state.activeConversationId = "conv-b";
  state.displayedConversationId = "conv-b";
  state.sessionProjectRoot = "/p/b";
  state.seenPanelOpenSeq = 0;

  // Conversation A calls open_side_panel(conversation_id="conv-a") in the same
  // shared MCP server and bumps the sequence; Panel B must stay on B.
  h.transport.commitDashboard({
    surface: "side_panel",
    jobs: [],
    batches: [],
    projects: [],
    session: { unbound: false, conversation_id: "conv-b" },
    panel_open: { conversation_id: "conv-a", project_root: "/p/a", seq: 1 },
  });
  assert.equal(state.activeConversationId, "conv-b");
  assert.equal(state.sessionProjectRoot, "/p/b");
  assert.equal(
    state.seenPanelOpenSeq,
    0,
    "an ignored foreign panel_open must not consume the sequence",
  );
  assert.equal(state.latestPanelOpen?.conversationId, "conv-a");

  // A later open from A with an even higher sequence still cannot move B.
  h.transport.commitDashboard({
    surface: "side_panel",
    jobs: [],
    batches: [],
    projects: [],
    session: { unbound: false, conversation_id: "conv-b" },
    panel_open: { conversation_id: "conv-a", project_root: "/p/a", seq: 2 },
  });
  assert.equal(state.activeConversationId, "conv-b");
  assert.equal(state.seenPanelOpenSeq, 0);

  // The ignored background record must not make a direct open for A stale.
  const actions = await import("./actions");
  actions.adoptOpenResultSession(
    {
      session: { conversation_id: "conv-a", source: "explicit" },
      panel_open: { conversation_id: "conv-a", project_root: "/p/a", seq: 1 },
    },
    { refresh: false },
  );
  assert.equal(state.activeConversationId, "conv-a");
  assert.equal(state.seenPanelOpenSeq, 1);
});
