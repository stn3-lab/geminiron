/**
 * Dashboard polling surface policy.
 *
 * The side panel owns a rich cockpit surface; `open_dashboard` is the legacy
 * inline, graph-only entrypoint. A transient `app_job_action` failure must
 * never let a side-panel refresh fall back to `open_dashboard` or accept an
 * `inline` surface from a response, because that permanently replaces the
 * Cockpit with the batch graph.
 */

import type { AppSurface, DashboardToolName } from "./shell";

/** Side-panel-safe dashboard tools. `open_dashboard` is intentionally absent. */
export function isSidePanelSafeDashboardTool(tool: DashboardToolName): boolean {
  return tool === "app_job_action_refresh" || tool === "app_get_dashboard_state";
}

/**
 * The tool a poll should actually use for the current surface.
 *
 * Even if a stale/injected `pollTool` points at `open_dashboard`, a side-panel
 * poll is redirected to the safe dashboard endpoint.
 */
export function preferredDashboardTool(
  pollTool: DashboardToolName,
  surface: AppSurface,
): DashboardToolName {
  if (surface === "side_panel" && !isSidePanelSafeDashboardTool(pollTool)) {
    return "app_get_dashboard_state";
  }
  return pollTool;
}

/**
 * Pick an alternate tool after a failed poll.
 *
 * Side-panel mode only ever alternates between the two safe app endpoints.
 * Inline mode keeps the historical `open_dashboard` ↔ `app_get_dashboard_state`
 * fallback for the chat card.
 */
export function fallbackDashboardTool(
  pollTool: DashboardToolName,
  surface: AppSurface,
): DashboardToolName {
  if (surface === "side_panel") {
    return pollTool === "app_job_action_refresh"
      ? "app_get_dashboard_state"
      : "app_job_action_refresh";
  }
  return pollTool === "open_dashboard"
    ? "app_get_dashboard_state"
    : "open_dashboard";
}

/** A side-panel surface can never be downgraded by a response payload. */
export function commitDashboardSurface(
  current: AppSurface,
  incoming: AppSurface | null,
): AppSurface {
  if (!incoming) return current;
  if (current === "side_panel" && incoming === "inline") return current;
  return incoming;
}

/** True when a dashboard tool may be used for the active surface. */
export function dashboardToolAllowedOnSurface(
  tool: DashboardToolName,
  surface: AppSurface,
): boolean {
  return surface !== "side_panel" || isSidePanelSafeDashboardTool(tool);
}
