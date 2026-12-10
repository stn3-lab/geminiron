// Side-panel selection rules and adapter request shape. These are pure UI
// contracts: an explicit active id is always forwarded and unbound polls never
// send auto-follow/unbound clocse fields.

import { test } from "vitest";
import assert from "node:assert/strict";

import {
  advanceSessionSelection,
  applySessionResponseWithTransient,
  captureSessionRequest,
  conversationRequestId,
  createSessionSelection,
  hostConversationIdFromContext,
  isSessionRequestCurrent,
  resetTransientUiSelection,
  shouldHydrateCachedSession,
} from "./sessionState";
import {
  SidePanelCockpitAdapter,
  type SidePanelCockpitHost,
} from "./sidePanelAdapter";
import {
  bindActiveConversationIn,
  clearActiveConversationIn,
  followPanelOpenIn,
  type PanelBindingState,
} from "../app/panelBindingCore";

test("a backend response displays its conversation but never changes the active id", () => {
  const transition = applySessionResponseWithTransient(
    {
      activeConversationId: "conv-b",
      displayedConversationId: "conv-b",
      sideDetailOpen: true,
      selectedJobId: "job-1",
      drawerOpen: true,
      sideTab: "files",
    },
    { conversationId: "conv-a" },
  );
  assert.equal(transition.result.activeConversationId, "conv-b");
  assert.equal(transition.result.displayedConversationId, "conv-a");
  assert.equal(transition.result.resetTransient, true);
  assert.equal(transition.state.sideDetailOpen, false);
  assert.equal(transition.state.selectedJobId, "");
});

test("request tokens reject a stale generation or a different active conversation", () => {
  const selection = createSessionSelection("conv-a", "/p/a");
  const token = captureSessionRequest(selection);
  assert.equal(conversationRequestId(token.activeConversationId), "conv-a");
  assert.equal(isSessionRequestCurrent(token, selection), true);
  assert.equal(
    isSessionRequestCurrent(token, { ...selection, generation: 1 }),
    false,
  );
  assert.equal(
    isSessionRequestCurrent(token, { ...selection, activeConversationId: "conv-b" }),
    false,
  );
  assert.equal(
    isSessionRequestCurrent(token, { ...selection, projectRoot: "/p/b" }),
    false,
  );
});

test("selecting a conversation advances the selection and carries its project", () => {
  const first = createSessionSelection("conv-a", "/p/a");
  const next = advanceSessionSelection(first, "conv-b", "/p/b");
  assert.equal(next.generation, first.generation + 1);
  assert.equal(next.activeConversationId, "conv-b");
  assert.equal(next.projectRoot, "/p/b");
  assert.equal(advanceSessionSelection(next, "conv-b", "/p/b"), next);
});

test("transient UI reset clears conversation-scoped selections", () => {
  const next = resetTransientUiSelection({
    sideDetailOpen: true,
    selectedJobId: "job",
    drawerOpen: true,
    sideTab: "logs",
    expandedGraphRows: ["a"],
    hoverPopoverId: "x",
  });
  assert.equal(next.sideDetailOpen, false);
  assert.equal(next.selectedJobId, "");
  assert.equal(next.drawerOpen, false);
  assert.equal(next.sideTab, "overview");
  assert.deepEqual(next.expandedGraphRows, []);
  assert.equal(next.hoverPopoverId, null);
});

test("cached snapshots hydrate only for the exact active conversation", () => {
  assert.equal(shouldHydrateCachedSession("conv-a", "conv-a"), true);
  assert.equal(shouldHydrateCachedSession("conv-a", "conv-b"), false);
  assert.equal(shouldHydrateCachedSession("", "conv-a"), false);
});

test("host metadata extracts a conversation id from nested context", () => {
  assert.equal(hostConversationIdFromContext({ cascadeId: "conv-a" }), "conv-a");
  assert.equal(
    hostConversationIdFromContext({ ui: { meta: { session_id: "conv-b" } } }),
    "conv-b",
  );
  assert.equal(hostConversationIdFromContext({ theme: "dark" }), null);
});

test("side panel adapter forwards the exact conversation and sends no auto-follow fields", async () => {
  const requests: Record<string, unknown>[] = [];
  const host = {
    app: {
      callServerTool: async ({ arguments: args }: { arguments: Record<string, unknown> }) => {
        requests.push(args);
        return {
          isError: false,
          content: [{ type: "text", text: JSON.stringify({ session: {} }) }],
          structuredContent: { session: {} },
        };
      },
    },
    dashboard: () => null,
    scope: () => ({
      projectRoot: "/p/a",
      conversationId: "conv-a",
      window: "5h",
      limit: 40,
      scope: "session" as const,
    }),
    hostCapabilities: () => ({ serverTools: true }),
    refresh: () => undefined,
    notify: () => undefined,
    openFullPanel: () => undefined,
    sessionRequestToken: () => captureSessionRequest(createSessionSelection("conv-a", "/p/a")),
    applyCockpitState: () => true,
  } as unknown as SidePanelCockpitHost;
  const adapter = new SidePanelCockpitAdapter(host);
  await adapter.fetchState();
  const bound = requests[0];
  assert.equal(bound.conversation_id, "conv-a");
  assert.equal(bound.project_root, "/p/a");
  assert.equal("auto_follow" in bound, false);
  assert.equal("unbound_since" in bound, false);

  // Unbound: no conversation and no auto-follow guess.
  const unboundHost = {
    ...host,
    scope: () => ({
      projectRoot: null,
      conversationId: null,
      window: "5h",
      limit: 40,
      scope: "session" as const,
    }),
  } as unknown as SidePanelCockpitHost;
  const unboundAdapter = new SidePanelCockpitAdapter(unboundHost);
  await unboundAdapter.fetchState();
  const unbound = requests[1];
  assert.equal("conversation_id" in unbound, false);
  assert.equal("auto_follow" in unbound, false);
  assert.equal("unbound_since" in unbound, false);
});

function panelState(): PanelBindingState {
  return {
    activeConversationId: "",
    seenPanelOpenSeq: 0,
    latestPanelOpen: null,
    sessionProjectRoot: "",
    displayedConversationId: "",
    sessionGeneration: 0,
  };
}

test("panel_open binds only newer sequences and a user pick owns the panel", () => {
  const target = panelState();
  assert.equal(
    followPanelOpenIn(target, { conversationId: "conv-a", projectRoot: "/p/a", seq: 1 }),
    true,
  );
  assert.equal(target.activeConversationId, "conv-a");
  assert.equal(target.seenPanelOpenSeq, 1);

  // Same sequence is a no-op.
  assert.equal(
    followPanelOpenIn(target, { conversationId: "conv-b", projectRoot: "/p/b", seq: 1 }),
    false,
  );
  assert.equal(target.activeConversationId, "conv-a");

  // A different conversation's newer sequence must NOT hijack a bound panel;
  // the sequence is consumed so the stale trigger cannot retry forever.
  assert.equal(
    followPanelOpenIn(target, { conversationId: "conv-c", projectRoot: "/p/c", seq: 2 }),
    false,
  );
  assert.equal(target.activeConversationId, "conv-a");
  assert.equal(
    target.seenPanelOpenSeq,
    1,
    "the ignored foreign sequence is not consumed",
  );

  // Once the user clears to the unbound picker, a newer open can bind it.
  clearActiveConversationIn(target);
  assert.equal(
    followPanelOpenIn(target, { conversationId: "conv-d", projectRoot: "/p/d", seq: 3 }),
    true,
  );
  assert.equal(target.activeConversationId, "conv-d");
});

test("a manual pick and a bare open update the active conversation locally", () => {
  const target = panelState();
  bindActiveConversationIn(target, "conv-a", "/p/a");
  clearActiveConversationIn(target);
  assert.equal(target.activeConversationId, "");
  assert.equal(target.displayedConversationId, "");
  bindActiveConversationIn(target, "conv-b", "/p/b");
  assert.equal(target.activeConversationId, "conv-b");
});
