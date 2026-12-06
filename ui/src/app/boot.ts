/**
 * Host theme/palette application, root event routing and the boot sequence.
 */

import { adoptOpenResultSession, closeDrawer, openDrawer, requestCrossReview, requestJobAction, runRetry } from "./actions";
import { fetchCockpitState, installUnboundVisibilityGuard, readCachedCockpit, refreshTelemetryAndDashboard, scheduleCockpitPolling } from "./session";
import { app, asString, nodeElapsed, parseToolResult, requestFullRender, requestRefresh, root } from "./shell";
import type { ActionName } from "./shell";
import { graph, resetTransientPanelUi, state } from "./state";
import { commitDashboard, fetchDashboard, looksLikeDashboard, schedulePolling } from "./transport";
import { applyStoredLanguageOnBoot } from "../cockpit/firstPaint";
import { hostConversationIdFromContext, shouldHydrateCachedSession } from "../cockpit/sessionState";
import { formatElapsed } from "../format";
import { i18n, t } from "../i18n";
import { App, applyDocumentTheme, applyHostStyleVariables } from "@modelcontextprotocol/ext-apps";
import type { McpUiToolResultNotification } from "@modelcontextprotocol/ext-apps";

export function applyHostAppearance(context?: ReturnType<App["getHostContext"]>): void {
  const current = context ?? app.getHostContext();
  const hostConversationId = hostConversationIdFromContext(current);
  if (hostConversationId && hostConversationId !== state.pinnedConversationId) {
    // The host knows which conversation this pane belongs to: that is a pin,
    // and it advances the selection generation so stale fetches are dropped.
    state.pinnedConversationId = hostConversationId;
    state.sessionProjectRoot = "";
    state.sessionGeneration += 1;
    state.displayedConversationId = "";
    state.cockpitState = null;
    resetTransientPanelUi();
  }
  const theme = asString(current?.theme).trim().toLowerCase();
  if (theme === "light" || theme === "dark") {
    applyDocumentTheme(theme);
    document.documentElement.dataset.theme = theme;
  } else {
    delete document.documentElement.dataset.theme;
  }
  const variables = current?.styles?.variables;
  if (variables && typeof variables === "object") {
    applyHostStyleVariables(variables as Parameters<typeof applyHostStyleVariables>[0]);
  }
  if (typeof current?.locale === "string") i18n.setHostLocale(current.locale);
}

root.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (target.closest("[data-refresh-now]")) {
    void refreshTelemetryAndDashboard();
    return;
  }
  if (target.closest("[data-close-drawer]")) {
    closeDrawer();
    return;
  }
  if (target.closest("[data-back-overview]")) {
    state.sideDetailOpen = false;
    state.sideTab = "overview";
    requestRefresh();
    return;
  }
  if (target.closest("[data-toggle-topology]")) {
    state.topologyCollapsed = !state.topologyCollapsed;
    requestRefresh();
    return;
  }
  const inspectorTab = target.closest<HTMLButtonElement>("[data-inspector-tab]");
  if (inspectorTab?.dataset.inspectorTab) {
    const tab = inspectorTab.dataset.inspectorTab;
    if (tab === "overview" || tab === "files" || tab === "logs") {
      state.sideTab = tab;
      requestRefresh();
    }
    return;
  }
  const action = target.closest<HTMLButtonElement>("[data-action]");
  if (action?.dataset.action && action.dataset.jobId) {
    const job = state.dashboard?.jobs.find((candidate) => candidate.id === action.dataset.jobId);
    if (job) requestJobAction(action.dataset.action as ActionName, job);
    return;
  }
  const review = target.closest<HTMLButtonElement>("[data-request-review]");
  if (review?.dataset.requestReview) {
    const job = state.dashboard?.jobs.find((candidate) => candidate.id === review.dataset.requestReview);
    if (job) void requestCrossReview(job);
    return;
  }
  const retry = target.closest<HTMLButtonElement>("[data-retry-job]");
  if (retry?.dataset.retryJob) {
    const job = state.dashboard?.jobs.find((candidate) => candidate.id === retry.dataset.retryJob);
    if (job) void runRetry(job);
    return;
  }
  const selectJobTarget = target.closest<HTMLElement>("[data-select-job]");
  if (selectJobTarget?.dataset.selectJob) {
    openDrawer(selectJobTarget.dataset.selectJob);
    return;
  }
  const card = target.closest<HTMLElement>("[data-job-id]");
  if (card?.dataset.jobId && !target.closest("[data-drawer-layer]")) {
    openDrawer(card.dataset.jobId);
  }
});

root.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && state.surface === "side_panel" && state.sideDetailOpen) {
    event.preventDefault();
    state.sideDetailOpen = false;
    state.sideTab = "overview";
    requestRefresh();
    return;
  }
  if (event.key === "Escape" && state.drawerOpen) {
    event.preventDefault();
    closeDrawer();
    return;
  }
  if (event.key !== "Enter" && event.key !== " ") return;
  const target = event.target as HTMLElement;
  if (target.matches("button, input, select, textarea, summary, a")) return;
  const card = target.closest<HTMLElement>("[data-job-id]");
  if (card?.dataset.jobId) {
    event.preventDefault();
    openDrawer(card.dataset.jobId);
  }
});

export function tick(): void {
  if (document.hidden) return;
  for (const node of graph().nodes) {
    const element = root.querySelector<HTMLElement>(`[data-live-elapsed="node:${CSS.escape(node.id)}"]`);
    if (element) element.textContent = formatElapsed(nodeElapsed(node));
  }
}

export async function boot(): Promise<void> {
  // First paint must use the stored language immediately: waiting for the
  // host/tool snapshot would flash the default locale (and a `zh` <-> `en`
  // repaint) on every open. The backend snapshot then re-applies the
  // authoritative setting through the cockpit controller.
  applyStoredLanguageOnBoot();
  // A cached snapshot is only safe to paint when the host/tool input has
  // already pinned that exact conversation. Auto-follow must never flash
  // another session's Star Map, so it starts from the clean loading state.
  const cachedCockpit = readCachedCockpit();
  const pinnedAtBoot = hostConversationIdFromContext(app.getHostContext());
  if (pinnedAtBoot) {
    state.pinnedConversationId = pinnedAtBoot;
    state.sessionProjectRoot = "";
    state.sessionGeneration += 1;
  }
  if (
    cachedCockpit &&
    !state.cockpitState &&
    shouldHydrateCachedSession(
      state.pinnedConversationId,
      cachedCockpit.session?.conversationId,
    )
  ) {
    state.cockpitState = cachedCockpit;
    state.displayedConversationId = cachedCockpit.session.conversationId;
  }
  requestFullRender();
  app.ontoolinput = () => {
    state.toolError = "";
  };
  app.ontoolresult = (params: McpUiToolResultNotification["params"]) => {
    if (params.isError) return;
    const payload = parseToolResult(params);
    const isDashboard = looksLikeDashboard(payload);
    // An `open_side_panel` result may still carry a `jobs` array, so adopt the
    // owning session before (not instead of) committing the dashboard payload.
    adoptOpenResultSession(payload, { refresh: !isDashboard });
    if (isDashboard) commitDashboard(payload, true);
  };
  app.ontoolcancelled = () => {
    state.toolError = "";
  };
  app.onhostcontextchanged = (context) => applyHostAppearance(context);
  try {
    await app.connect();
  } catch (error) {
    state.toolError = t("main.hostConnectFailed", {
      error: error instanceof Error ? error.message : String(error),
    });
    requestFullRender();
    return;
  }
  state.connected = true;
  state.hostCapabilities = app.getHostCapabilities();
  applyHostAppearance();
  requestFullRender();
  if (state.hostCapabilities?.serverTools) {
    await Promise.all([fetchDashboard(), fetchCockpitState()]);
    requestRefresh();
    schedulePolling();
    scheduleCockpitPolling();
  }
  installUnboundVisibilityGuard();
  window.setInterval(tick, 1000);
}
