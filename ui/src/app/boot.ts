/**
 * Host theme/palette application, root event routing and the boot sequence.
 */

import { adoptOpenResultSession, installRootEventHandlers } from "./actions";
import { registerPainter } from "./render";
import { fetchCockpitState, installUnboundVisibilityGuard, readCachedCockpit, scheduleCockpitPolling } from "./session";
import { app, asString, nodeElapsed, parseToolResult, requestFullRender, requestRefresh, root } from "./shell";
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

export function tick(): void {
  if (document.hidden) return;
  for (const node of graph().nodes) {
    const element = root.querySelector<HTMLElement>(`[data-live-elapsed="node:${CSS.escape(node.id)}"]`);
    if (element) element.textContent = formatElapsed(nodeElapsed(node));
  }
}

export async function boot(): Promise<void> {
  // Wire the repaint channel and the single delegated root click/keydown router
  // before the first paint. Both installs are idempotent, so a defensive second
  // boot (hot reload) cannot duplicate listeners or destructive-action routing.
  registerPainter();
  installRootEventHandlers();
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
