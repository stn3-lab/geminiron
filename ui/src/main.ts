/**
 * Agent Flow entry point — thin facade.
 *
 * The implementation lives in `./app/`, organized by responsibility:
 *
 *   runtime.ts            the single MCP App instance + `#app` mount point
 *   types.ts              shell-local types
 *   constants.ts          polling interval, scope sentinels, phase vocabulary
 *   util.ts               defensive readers, payload parsing, error copy
 *   normalize.ts          dashboard payload normalization (jobs/telemetry/diffs)
 *   normalizeDashboard.ts batch/project/capability projection
 *   state.ts              the UI state singleton + project/batch/job selection
 *   markup.ts             inline stage + detail drawer markup builders
 *   stage.ts              shell mount, orb reconciliation, banner + focus/scroll
 *   render.ts             render/refresh, detail drawer, banners, repaint channel
 *   repaint.ts            render invalidation channel (breaks the import cycles)
 *   transport.ts          dashboard tool requests, commit, 2.5s polling
 *   session.ts            cockpit session application + side-panel view
 *   actions.ts            job actions, drawer, retry, cross-review
 *   boot.ts               host theme/palette, root event routing and `boot`
 *
 * Wiring map (behaviour is unchanged; only its home moved):
 *
 *   Theme/appearance — `boot.ts` calls `applyDocumentTheme` and
 *   `applyHostStyleVariables` on every host context change. `boot()` wires
 *   `app.onhostcontextchanged = (context) => applyHostAppearance(context)`,
 *   then `await app.connect()`, then applies `applyHostAppearance()`. Light/dark
 *   mirrors the host by setting `document.documentElement.dataset.theme = theme`.
 *
 *   Session follow — `session.ts` runs `applySessionResponse` /
 *   `applySessionResponseWithTransient`, sends `conversationRequestId(state.pinnedConversationId)`,
 *   adopts `hostConversationIdFromContext`, and gates first paint on
 *   `shouldHydrateCachedSession`. An inferred backend id is never assigned to
 *   `state.conversationId`.
 *
 *   Auto-follow — `transport.requestDashboard` / `session.cockpitRequestArgs`
 *   set `args.auto_follow = true` when nothing is pinned, and only send
 *   `project_root` behind the same `if (pin) {` decision.
 *
 *   Unbound manual `+` panel — args carry `args.unbound_since = state.unboundSince`
 *   and `unboundPending: state_surface_is_side_panel()`; polls gate on
 *   `state.unboundSince !== null || state.unboundPending`, calls
 *   `shouldDiscardUnboundResponse(` and `handleUnboundVisibilityReturn(` from
 *   `document.addEventListener("visibilitychange", onChange)`, and
 *   `function adoptOpenResultSession` binds only `session.pinned !== true` owners
 *   before clearing `state.unboundSince = null`.
 *
 * `main.ts` itself stays a thin entry: it starts the app and re-exports the
 * public symbols, so existing imports keep working unchanged.
 */

import { boot } from "./app/boot";

export { applyHostAppearance, boot } from "./app/boot";
export { adoptOpenResultSession, requestCrossReview, requestJobAction } from "./app/actions";
export { commitDashboard, fetchDashboard, looksLikeDashboard, requestDashboard } from "./app/transport";
export {
  applyCockpitSession,
  cockpitRequestArgs,
  fetchCockpitState,
  installUnboundVisibilityGuard,
  scheduleCockpitPolling,
  selectPanelSession,
} from "./app/session";
export { render, refreshView, syncDrawerClass } from "./app/render";
export { graph } from "./app/state";
export { normalizeDashboard } from "./app/normalizeDashboard";
export { normalizeJob } from "./app/normalize";
export { state } from "./app/state";

void boot();
