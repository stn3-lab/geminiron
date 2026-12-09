/**
 * Cockpit session application, selection and side-panel view.
 */

import { POLL_MS, app, asRecord, basename, first, parseToolResult, requestFullRender, requestRefresh } from "./shell";
import { activeBatchScopeId, disarmAction, resetTransientPanelUi, selectedJob, setNotice, state, ui, visibleJobs } from "./state";
import { commitDashboard, fetchDashboard, schedulePolling, unboundAutoBindAllowed } from "./transport";
import { normalizeCockpitState } from "../cockpit/cockpitContract";
import type { CockpitState } from "../cockpit/cockpitContract";
import { createFetchCoordinator } from "../cockpit/fetchCoordinator";
import { sanitizeCachedCockpit } from "../cockpit/firstPaint";
import { applySessionResponseWithTransient, captureSessionRequest, conversationRequestId, handleUnboundVisibilityReturn, isSessionRequestCurrent, selectedConversationPin, shouldDiscardUnboundResponse } from "../cockpit/sessionState";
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
        conversationId: conversationRequestId(state.pinnedConversationId),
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
  pinnedConversationId: string;
  projectRoot: string;
} {
  return {
    generation: state.sessionGeneration,
    pinnedConversationId: state.pinnedConversationId,
    projectRoot: state.sessionProjectRoot,
  };
}

export function applyCockpitSession(
  next: CockpitState,
  token?: SessionRequestToken,
): boolean {
  // A response that lands while the tab is hidden must never auto-bind a manual
  // panel. The user may be typing in another session elsewhere; binding here
  // would hijack this panel before they return.
  if (
    state.unboundSince !== null &&
    shouldDiscardUnboundResponse(document.hidden, state.unboundSince)
  ) {
    return false;
  }
  if (token && !isSessionRequestCurrent(token, currentSessionSelection())) {
    return false;
  }
  const transition = applySessionResponseWithTransient(
    {
      pinnedConversationId: state.pinnedConversationId,
      displayedConversationId: state.displayedConversationId,
      sideDetailOpen: state.sideDetailOpen,
      selectedJobId: state.selectedJobId,
      drawerOpen: state.drawerOpen,
      sideTab: state.sideTab,
    },
    {
      conversationId: next.session.conversationId || next.context.conversationId,
      pinned: next.session.pinned === true,
    },
  );
  const response = transition.result;
  state.sideDetailOpen = transition.state.sideDetailOpen;
  state.selectedJobId = transition.state.selectedJobId;
  state.drawerOpen = transition.state.drawerOpen;
  state.sideTab = transition.state.sideTab as InspectorTab;
  if (transition.result.resetTransient) {
    // Auto-follow moved to another conversation: clear graph/star hover state
    // and any armed one-click action belonging to the previous session.
    ui.sidePanel?.resetTransient();
    disarmAction(false);
  }
  if (response.pinnedConversationId !== state.pinnedConversationId) {
    // A host/pinned response is authoritative; advancing the generation makes
    // any other in-flight request unable to revert it. The pinned session also
    // contributes its project root to the selection identity.
    state.sessionGeneration += 1;
    state.sessionProjectRoot = response.pinnedConversationId
      ? next.projectRoot?.trim() ?? ""
      : "";
  }
  // A manual `+` open has no owner yet: start/keep the unbound wait clock (the
  // backend echoes `opened_at` so every poll uses the same `unbound_since`).
  // Once a pinned conversation arrives, the panel is owned and the clock clears.
  const unbound = next.session.unbound === true;
  state.unboundPending = false;
  if (unbound && state.unboundSince === null) {
    state.unboundSince = next.session.openedAt ?? Date.now() / 1000;
  } else if (
    !unbound &&
    (response.pinnedConversationId || next.session.conversationId)
  ) {
    // A follow-mode bind also ends the manual `+` wait: future polls should
    // auto-follow normally instead of replaying `unbound_since`.
    state.unboundSince = null;
  }
  state.pinnedConversationId = response.pinnedConversationId;
  state.displayedConversationId = response.displayedConversationId;
  state.cockpitState = next;
  writeCachedCockpit(next);
  return true;
}

/**
 * Pin (or unpin, with `null`) the panel session and force a fresh read.
 *
 * A cross-project recent-session click also adopts that session's project root,
 * so the pinned poll resolves context/jobs in the right project. Auto-follow
 * (`null`) clears that pin and lets the backend pick the freshest project.
 */
export function selectPanelSession(
  conversationId: string | null,
  projectRoot?: string | null,
): void {
  const pin = selectedConversationPin(conversationId);
  const requestedRoot = projectRoot?.trim() ?? "";
  if (pin) {
    if (requestedRoot) {
      state.activeProject = {
        projectRoot: requestedRoot,
        projectName: basename(requestedRoot) || state.activeProject.projectName,
      };
      state.projectPinned = true;
    }
  } else {
    state.projectPinned = false;
  }
  // A project change is a real session transition even when the pin is the
  // same: the previous conversation's jobs/context no longer belong to this scope.
  const nextRoot = pin ? state.activeProject.projectRoot?.trim() ?? "" : "";
  // Leaving the unbound card is always a real transition, even when the target
  // pin happened to equal the last one (the card may have replaced that paint).
  const wasUnbound = state.unboundSince !== null;
  const selectionChanged =
    wasUnbound ||
    pin !== state.pinnedConversationId ||
    nextRoot !== state.sessionProjectRoot;
  if (!selectionChanged) {
    if (pin) void refreshTelemetryAndDashboard();
    return;
  }
  state.unboundSince = null;
  state.unboundPending = false;
  state.pinnedConversationId = pin;
  state.sessionProjectRoot = nextRoot;
  // A user switch is an explicit new generation: an in-flight response for the
  // previous session must be ignored completely, not committed then corrected.
  state.sessionGeneration += 1;
  state.displayedConversationId = "";
  // Drop the previous session's paint and every transient graph/star selection before
  // the forced refresh returns.
  state.cockpitState = null;
  resetTransientPanelUi();
  requestFullRender();
  void refreshTelemetryAndDashboard();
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
    pinnedConversationId: state.pinnedConversationId,
    onSelectConversation: (conversationId, projectRoot) =>
      selectPanelSession(conversationId, projectRoot),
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

export function cockpitRequestArgs(selection?: { pinnedConversationId: string }): Json {
  const args: Json = {
    action: "get_cockpit_state",
    window: "5h",
    limit: 40,
  };
  if (state.surface === "side_panel") {
    // Poll the same conversation-wide domain as the first paint: no batch
    // hints, so a completed batch can never redefine the scorecard.
    args.scope = "session";
    const pin = conversationRequestId(
      selection?.pinnedConversationId ?? state.pinnedConversationId,
    );
    if (pin) {
      // A pinned session carries its own project so context/jobs resolve
      // cleanly even when the display root changed after the click.
      if (state.activeProject.projectRoot) args.project_root = state.activeProject.projectRoot;
      args.conversation_id = pin;
    } else if (state.unboundSince !== null || state.unboundPending) {
      // A manual `+` panel waits for its owner. The backend keeps it unbound
      // (zero jobs) until the hook tracker reports activity after this instant.
      if (state.unboundSince === null) {
        state.unboundSince = Date.now() / 1000;
      }
      args.unbound_since = state.unboundSince;
      args.auto_follow = true;
    } else {
      // Auto-follow is cross-project. The previous session's project_root is a
      // sticky display value; sending it would trap every later poll in the stale
      // project, so explicitly ask the backend to follow the freshest session.
      args.auto_follow = true;
    }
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
    // the user selected in the meantime (B or auto-follow), never a reverted A.
    const token = captureSessionRequest(currentSessionSelection());
    const result = await app.callServerTool({
      name: "app_job_action",
      arguments: cockpitRequestArgs(token),
    });
    if (context.superseded() || !isSessionRequestCurrent(token, currentSessionSelection())) {
      // Ignore the superseded response completely: no pin/displayed/cache
      // mutation is allowed to leak out of an older selection generation.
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

export function scheduleCockpitPolling(): void {
  if (state.cockpitPollTimer) window.clearInterval(state.cockpitPollTimer);
  const shouldPoll =
    state.autoRefresh &&
    state.surface === "side_panel" &&
    state.connected &&
    Boolean(state.hostCapabilities?.serverTools);
  state.cockpitPollTimer = shouldPoll
    ? window.setInterval(() => void cockpitPollTick(), POLL_MS)
    : undefined;
}

export async function cockpitPollTick(): Promise<void> {
  if (!state.autoRefresh || document.hidden) return;
  // Defense-in-depth: even if a timer fires while hidden, an unbound panel
  // never advances its auto-bind window from background activity.
  if (state.unboundSince !== null && !unboundAutoBindAllowed()) return;
  const next = await fetchCockpitState();
  if (next) requestRefresh();
}

export function installUnboundVisibilityGuard(): void {
  if (typeof document === "undefined") return;
  let wasHidden = document.visibilityState === "hidden";
  const onChange = (): void => {
    const hidden = document.visibilityState === "hidden";
    if (hidden) {
      wasHidden = true;
      return;
    }
    const returnedFromHidden = wasHidden;
    wasHidden = false;
    if (!returnedFromHidden) return;
    const unbound = state.unboundSince !== null;
    if (!unbound) return;
    const transition = handleUnboundVisibilityReturn(
      {
        unboundSince: state.unboundSince,
        sessionGeneration: state.sessionGeneration,
      },
      {
        returnedFromHidden,
        unbound,
        nowSec: Date.now() / 1000,
      },
    );
    state.unboundSince = transition.unboundSince;
    // Invalidate every in-flight cockpit/dashboard token started while hidden.
    state.sessionGeneration = transition.sessionGeneration;
    // Resume polling from the new window in the foreground only.
    schedulePolling();
    scheduleCockpitPolling();
    if (state.autoRefresh && !document.hidden) {
      void refreshTelemetryAndDashboard();
    }
  };
  document.addEventListener("visibilitychange", onChange);
}
