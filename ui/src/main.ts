/**
 * Agent Flow entry point — thin facade.
 *
 * The implementation lives in `./app/`, organized by responsibility:
 *
 *   boot.ts               host theme/palette, root event routing and the boot sequence
 *   shell.ts              the single MCP App instance, `#app` mount point, shared
 *                         types/constants, defensive readers and payload parsing
 *   state.ts              the UI state singleton + project/batch/job selection
 *   normalize.ts          dashboard payload normalization (jobs/telemetry/diffs)
 *   normalizeDashboard.ts batch/project/capability projection
 *   markup.ts             inline stage + detail drawer markup builders
 *   stage.ts              shell mount, orb reconciliation, banner + focus/scroll
 *   render.ts             render/refresh, detail drawer and the repaint channel
 *   transport.ts          dashboard tool requests, commit, 2.5s polling
 *   session.ts            cockpit session application + side-panel view
 *   actions.ts            job actions, drawer, retry, cross-review, root routing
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
