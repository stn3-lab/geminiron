/**
 * Cockpit session application, selection and side-panel view.
 *
 * The panel's binding is deliberately simple: an explicit `activeConversationId`
 * (empty while unbound) and the last `open_side_panel` sequence seen from this
 * window's MCP process.
 */

import { POLL_MS, UNBOUND_POLL_MS, app, asRecord, first, parseToolResult, requestFullRender, requestRefresh } from "./shell";
import { activeBatchScopeId, disarmAction, resetTransientPanelUi, selectedJob, setNotice, state, ui, visibleJobs } from "./state";
import { commitDashboard, fetchDashboard, schedulePolling, setPanelOpenRebindHandler } from "./transport";
import {
  bindActiveConversation,
  clearActiveConversation,
  followPanelOpen,
} from "./panelBinding";
import { normalizeCockpitState } from "../cockpit/cockpitContract";
import type { CockpitState } from "../cockpit/cockpitContract";
import { createFetchCoordinator } from "../cockpit/fetchCoordinator";
import { sanitizeCachedCockpit } from "../cockpit/firstPaint";
import { applySessionResponseWithTransient, captureSessionRequest, conversationRequestId, isSessionRequestCurrent } from "../cockpit/sessionState";
import type { SessionRequestToken } from "../cockpit/sessionState";
import { SidePanelCockpitAdapter } from "../cockpit/sidePanelAdapter";
import type { Json } from "../model";
import type { InspectorTab, SidePanelView } from "../sidePanel";

export function cockpitAdapter(): SidePanelCockpitAdapter {
  if (!ui.sidePanelCockpit) {
    ui.sidePanelCockpit = new SidePanelCockpitAdapter({
      app,
      dashboard: () => state.dashboard,
      scope: () => ({
        projectRoot: state.activeProject.projectRoot,
        conversationId: conversationRequestId(state.activeConversationId),
        window: "5h",
        limit: 40,
        scope: "session",
      }),
      cockpitState: () => state.cockpitState,
      applyCockpitState: (next, token) => applyCockpitSession(next, token),
      sessionRequestToken: () => captureSessionRequest(currentSessionSelection()),
      hostCapabilities: () => state.hostCapabilities,
      refresh: () => refreshTelemetryAndDashboard(),
      notify: (message, kind) => setNotice(message, kind ?? "info"),
      openFullPanel: () => {
        // The unified cockpit is the only node surface; keep it in place.
        state.sideDetailOpen = false;
        requestRefresh();
      },
      refreshDashboard: () => refreshTelemetryAndDashboard(),
      applyPayload: (payload) => commitDashboard(payload, true),
    });
  }
  return ui.sidePanelCockpit;
}

/** Snapshot of the user's current selection for request generation checks. */
export function currentSessionSelection(): {
  generation: number;
  activeConversationId: string;
  projectRoot: string;
} {
  return {
    generation: state.sessionGeneration,
    activeConversationId: state.activeConversationId,
    projectRoot: state.sessionProjectRoot,
  };
}

export function applyCockpitSession(
  next: CockpitState,
  token?: SessionRequestToken,
): boolean {
  if (token && !isSessionRequestCurrent(token, currentSessionSelection())) {
    return false;
  }
  // This window's main session opened the panel after the poll started: bind
  // first and re-read with the new exact conversation id instead of painting
  // the old session's snapshot.
  if (followPanelOpen(next.panelOpen)) {
    void refreshTelemetryAndDashboard();
    return false;
  }
  const transition = applySessionResponseWithTransient(
    {
      activeConversationId: state.activeConversationId,
      displayedConversationId: state.displayedConversationId,
      sideDetailOpen: state.sideDetailOpen,
      selectedJobId: state.selectedJobId,
      drawerOpen: state.drawerOpen,
      sideTab: state.sideTab,
    },
    {
      conversationId: next.session.conversationId || next.context.conversationId,
    },
  );
  const response = transition.result;
  state.sideDetailOpen = transition.state.sideDetailOpen;
  state.selectedJobId = transition.state.selectedJobId;
  state.drawerOpen = transition.state.drawerOpen;
  state.sideTab = transition.state.sideTab as InspectorTab;
  if (transition.result.resetTransient) {
    // The visible session changed: clear graph/star hover state and any armed
    // one-click action belonging to the previous session.
    ui.sidePanel?.resetTransient();
    disarmAction(false);
  }
  state.displayedConversationId = response.displayedConversationId;
  state.cockpitState = next;
  writeCachedCockpit(next);
  return true;
}

/**
 * Bind one conversation from the picker or the top SessionSwitcher.
 *
 * This is local state only: every later poll sends the exact id, so no backend
 * focus anchor or disk write is needed. Matching the latest panel-open
 * sequence prevents an older trigger from re-binding right after the pick.
 */
export function focusPanelSession(
  conversationId: string | null,
  projectRoot?: string | null,
): void {
  if (conversationId && conversationId.trim()) {
    bindActiveConversation(conversationId, projectRoot ?? "");
    state.seenPanelOpenSeq =
      state.latestPanelOpen?.seq ?? state.seenPanelOpenSeq;
    state.cockpitState = null;
    resetTransientPanelUi();
    requestFullRender();
    void refreshTelemetryAndDashboard();
    return;
  }
  clearActiveConversation();
  state.cockpitState = null;
  resetTransientPanelUi();
  requestFullRender();
  void refreshTelemetryAndDashboard();
}

/** Backward-compatible alias for the picker entrypoint. */
export function selectPanelSession(
  conversationId: string | null,
  projectRoot?: string | null,
): void {
  focusPanelSession(conversationId, projectRoot);
}

export function sidePanelView(): SidePanelView {
  return {
    jobs: state.dashboard?.jobs ?? [],
    visibleJobs: visibleJobs(),
    activeProject: state.activeProject,
    projectRoot: state.activeProject.projectRoot,
    projectPinned: state.projectPinned,
    granularity: state.dashboard?.granularity ?? "balanced",
    selectedJob: state.sideDetailOpen ? selectedJob() : null,
    selectedTab: state.sideTab,
    hostCanMessage: Boolean(state.hostCapabilities?.message),
    busyActions: state.busyActions,
    armedAction: state.armedAction,
    notice: state.notice,
    noticeKind: state.noticeKind,
    toolError: state.toolError,
    // A live cockpit snapshot is the only safe side-panel paint. Without one
    // the panel shows its minimal loading state instead of another session's
    // cached Star Map.
    cockpitState: state.cockpitState,
    cockpitAdapter: cockpitAdapter(),
    activeConversationId: state.activeConversationId,
    onSelectConversation: (conversationId, projectRoot) =>
      focusPanelSession(conversationId, projectRoot),
    activeTab: state.sidePanelTab,
    onTabChange: (tab) => {
      state.sidePanelTab = tab;
    },
    app,
  };
}

export function readCachedCockpit(): CockpitState | null {
  try {
    const raw = window.localStorage?.getItem("geminiron:cockpit:v1");
    if (!raw) return null;
    // Session/context visuals may hydrate, but the cached settings block is
    // replaced by safe defaults: only the live backend payload may set them.
    return sanitizeCachedCockpit(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function writeCachedCockpit(cockpitState: CockpitState): void {
  try {
    window.localStorage?.setItem("geminiron:cockpit:v1", JSON.stringify(cockpitState));
  } catch {
    /* ignore sandboxed storage errors */
  }
}

export function cockpitRequestArgs(selection?: { activeConversationId: string }): Json {
  const args: Json = {
    action: "get_cockpit_state",
    window: "5h",
    limit: 40,
  };
  if (state.surface === "side_panel") {
    // Poll the same conversation-wide domain as the first paint: no batch
    // hints, so a completed batch can never redefine the scorecard.
    args.scope = "session";
    const active = conversationRequestId(
      selection?.activeConversationId ?? state.activeConversationId,
    );
    if (active) {
      // Exact binding: every poll names the conversation it is showing.
      args.conversation_id = active;
      if (state.activeProject.projectRoot) {
        args.project_root = state.activeProject.projectRoot;
      }
    }
    // Unbound (`+` open): send no conversation id. The backend paints the
    // waiting card with recent_sessions and never hijacks another session.
  } else {
    if (state.projectPinned && state.activeProject.projectRoot) {
      args.project_root = state.activeProject.projectRoot;
    }
    const batchId = activeBatchScopeId();
    if (batchId) args.batch_id = batchId;
  }
  if (state.selectedJobId) args.selected_job_id = state.selectedJobId;
  return args;
}

export const cockpitFetcher = createFetchCoordinator<CockpitState>({
  current: () => state.cockpitState,
  run: async (context) => {
    // Capture the selection together with the request arguments. The follow-up
    // read after a queued force calls `run` again, so it re-captures whatever
    // the user selected in the meantime, never a reverted selection.
    const token = captureSessionRequest(currentSessionSelection());
    const result = await app.callServerTool({
      name: "app_job_action",
      arguments: cockpitRequestArgs(token),
    });
    if (context.superseded() || !isSessionRequestCurrent(token, currentSessionSelection())) {
      // Ignore the superseded response completely: no binding/cache mutation
      // is allowed to leak out of an older selection generation.
      return state.cockpitState;
    }
    if (result.isError) return state.cockpitState;
    const payload = asRecord(parseToolResult(result));
    const raw = asRecord(first(payload.cockpit_state, payload.cockpit, payload.state, payload));
    if (Object.keys(raw).length === 0) return state.cockpitState;
    const normalized = normalizeCockpitState(
      state.dashboard ? { ...raw, dashboard: state.dashboard } : raw,
    );
    // Route through the same no-self-lock + generation rule as adapter pushes.
    applyCockpitSession(normalized, token);
    return state.cockpitState;
  },
});

/** Fetch and cache the real cockpit snapshot, keeping the live dashboard attached. */
export async function fetchCockpitState(options: { force?: boolean } = {}): Promise<CockpitState | null> {
  if (!state.connected || !state.hostCapabilities?.serverTools) return state.cockpitState;
  return cockpitFetcher.fetch(options);
}

export async function refreshTelemetryAndDashboard(): Promise<void> {
  await Promise.all([fetchDashboard({ manual: true, force: true }), fetchCockpitState({ force: true })]);
  requestRefresh();
  schedulePolling();
  scheduleCockpitPolling();
}

/**
 * Cadence for the cockpit poll.
 *
 * An unbound manual panel is actively waiting for this window's main session
 * to trigger `open_side_panel`, so it polls briskly. Once bound it returns to
 * the normal idle cadence.
 */
export function cockpitPollIntervalMs(): number {
  if (state.surface === "side_panel" && !state.activeConversationId.trim()) {
    return UNBOUND_POLL_MS;
  }
  return POLL_MS;
}

/**
 * Wire the dashboard rebind path to the cockpit/telemetry refresh.
 *
 * A dashboard poll can observe a newer `panel_open.seq` before the cockpit
 * poll does. Binding there must immediately repaint the new exact session and
 * restore `POLL_MS`; otherwise the unbound cockpit read is rejected by the
 * generation guard and the panel stays on the unbound card for another tick.
 */
export function installPanelOpenRebindHandler(): void {
  setPanelOpenRebindHandler(() => {
    scheduleCockpitPolling();
    void refreshTelemetryAndDashboard();
  });
}

export function scheduleCockpitPolling(): void {
  if (state.cockpitPollTimer) window.clearInterval(state.cockpitPollTimer);
  const shouldPoll =
    state.autoRefresh &&
    state.surface === "side_panel" &&
    state.connected &&
    Boolean(state.hostCapabilities?.serverTools);
  state.cockpitPollTimer = shouldPoll
    ? window.setInterval(() => void cockpitPollTick(), cockpitPollIntervalMs())
    : undefined;
}

export async function cockpitPollTick(): Promise<void> {
  if (!state.autoRefresh) return;
  // A bound panel may pause while hidden, but an unbound one must keep looking:
  // a freshly remounted host webview can briefly report hidden while the user
  // is already waiting on the "Waiting to bind" card.
  const unbound = !state.activeConversationId.trim();
  if (document.hidden && !unbound) return;
  // `applyCockpitSession` checks `panel_open.seq` during this very fetch and
  // starts the exact-session refresh immediately, so the bind never waits for
  // a second timer tick.
  const next = await fetchCockpitState();
  if (next) requestRefresh();
}

let cockpitVisibilityInstalled = false;

/**
 * Refresh immediately when the pane becomes visible again.
 *
 * The host may remount or hide the side-panel webview while another chat calls
 * `open_side_panel`; without this, an unbound panel would wait for the next
 * interval after the user returns instead of picking the trigger up right away.
 */
export function installCockpitVisibilityRefresh(): void {
  if (typeof document === "undefined" || cockpitVisibilityInstalled) return;
  cockpitVisibilityInstalled = true;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden || !state.autoRefresh) return;
    schedulePolling();
    scheduleCockpitPolling();
    if (state.connected && state.hostCapabilities?.serverTools) {
      void refreshTelemetryAndDashboard();
    }
  });
}
