// Unbound side-panel polling cadence.
//
// A manual `+` panel is actively waiting for this window's main session to
// trigger `open_side_panel`; it must poll briskly instead of inheriting the
// normal idle cadence, then return to the idle cadence once it is bound.

import { test, afterEach } from "vitest";
import assert from "node:assert/strict";

type Dict = Record<string, any>;

interface Harness {
  dom: { document: any; restore: () => void };
  state: typeof import("./state");
  session: typeof import("./session");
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
  const session = await import("./session");
  const state = stateModule.state;
  state.surface = "side_panel";
  state.connected = true;
  state.autoRefresh = true;
  state.hostCapabilities = {
    serverTools: { listChanged: false },
  } as unknown as typeof state.hostCapabilities;
  state.activeConversationId = "";
  state.cockpitPollTimer = undefined;

  // Capture the delay each scheduler asks for without leaving real intervals
  // running after the test file finishes.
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
    session,
    delays,
    restoreTimers: () => {
      browserWindow.setInterval = originalSetInterval;
      browserWindow.clearInterval = originalClearInterval;
    },
  };
  return harness;
}

afterEach(() => {
  if (!harness) return;
  harness.state.state.cockpitPollTimer = undefined;
  harness.restoreTimers();
  harness.dom.restore();
  harness = null;
});

test("unbound cockpit polling stays fast and returns to the idle cadence once bound", async () => {
  const h = await setup();
  const { UNBOUND_POLL_MS, POLL_MS } = await import("./shell");

  assert.equal(h.state.state.activeConversationId, "");
  assert.equal(h.session.cockpitPollIntervalMs(), UNBOUND_POLL_MS);
  assert.ok(
    h.session.cockpitPollIntervalMs() <= 2_000,
    "an unbound panel must poll at 2s or faster",
  );

  h.session.scheduleCockpitPolling();
  assert.equal(h.delays.at(-1), UNBOUND_POLL_MS);

  // Binding locally returns the panel to the normal idle cadence.
  h.state.state.activeConversationId = "conv-a";
  assert.equal(h.session.cockpitPollIntervalMs(), POLL_MS);
  assert.ok(h.session.cockpitPollIntervalMs() > 2_000);

  h.session.scheduleCockpitPolling();
  assert.equal(h.delays.at(-1), POLL_MS);
  assert.deepEqual(h.delays, [UNBOUND_POLL_MS, POLL_MS]);
});
