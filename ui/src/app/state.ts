/**
 * The single UI state singleton, project/batch/job/session selection,
 * transient banner copy and the flow-graph projection used by the stage.
 */

import type { AppSurface, DashboardToolName, MountedNode, NodeMetric, ViewSnapshot } from "./shell";
import { readInitialSurface } from "./normalize";
import { deriveBatchTitle } from "./normalizeDashboard";
import { requestRefresh } from "./shell";
import type { CockpitState } from "../cockpit/cockpitContract";
import type { FlowEdge, FlowNode, FlowRouter } from "../flow";
import type { ActiveProject, BatchInfo, BatchScope, DashboardState, Job, ProjectInfo } from "../model";
import type { InspectorTab } from "../sidePanel";
import type { McpUiHostCapabilities } from "@modelcontextprotocol/ext-apps";
import { resetTransientUiSelection } from "../cockpit/sessionState";
import { SidePanelCockpitAdapter } from "../cockpit/sidePanelAdapter";
import { buildFlowGraph } from "../flow";
import { statusKind } from "../labels";
import { SidePanel } from "../sidePanel";

export function state_surface_is_side_panel(): boolean {
  const meta = document
    .querySelector('meta[name="agent-flow-surface"]')
    ?.getAttribute("content");
  return (meta ?? "").trim().toLowerCase() === "side_panel";
}

export const state = {
  dashboard: null as DashboardState | null,
  hostCapabilities: undefined as McpUiHostCapabilities | undefined,
  surface: readInitialSurface() as AppSurface,
  sideTab: "overview" as InspectorTab,
  /** Side Panel drill-down: false renders the batch overview, true the job detail. */
  sideDetailOpen: false,
  topologyCollapsed: false,
  activeProject: { projectRoot: null, projectName: null } as ActiveProject,
  projects: [] as ProjectInfo[],
  batchScope: "current" as BatchScope,
  activeBatchId: "",
  /** True once a batch is pinned; polling then keeps it. */
  batchPinned: false,
  projectPinned: false,
  selectedJobId: "",
  /** Explicit/host/user selection. Empty means "auto-follow the live session". */
  pinnedConversationId: "",
  /** Monotonic user/host selection generation used to discard stale fetches. */
  sessionGeneration: 0,
  /** Project root that belongs to the current selection (not the live display). */
  sessionProjectRoot: "",
  /** Last conversation the backend actually resolved; never sent back as a pin. */
  displayedConversationId: "",
  /**
   * Epoch seconds when this aux pane was first told it is unbound (a manual `+`
   * open with no owner). Polls then carry `unbound_since` until a live session
   * binds or the user picks one.
   */
  unboundSince: null as number | null,
  /**
   * A manual `+` open is unbound until its first `open_side_panel` result says
   * otherwise. The very first paint must not auto-follow another session, or
   * the aux pane flashes Conversation B before its owner binds.
   */
  unboundPending: state_surface_is_side_panel(),
  autoRefresh: true,
  polling: false,
  pendingDashboardOptions: null as { manual: boolean; force: boolean } | null,
  dashboardSeq: 0,
  cockpitState: null as CockpitState | null,
  pollTool: "app_job_action_refresh" as DashboardToolName,
  pollTimer: undefined as number | undefined,
  cockpitPollTimer: undefined as number | undefined,
  connected: false,
  busyActions: new Set<string>(),
  armedAction: null as string | null,
  armTimer: undefined as number | undefined,
  lastDashboardSignature: "",
  notice: "",
  noticeKind: "info" as "info" | "success" | "danger",
  toolError: "",
  drawerOpen: false,
  sidePanelTab: "flow" as "flow" | "trajectory" | "stats",
};

export function projectJobs(): Job[] {
  return state.dashboard?.jobs ?? [];
}

export function scopedBatches(): BatchInfo[] {
  const jobs = projectJobs();
  const byId = new Map<string, Job[]>();
  for (const job of jobs) byId.set(job.batchId, [...(byId.get(job.batchId) ?? []), job]);
  const metadata = new Map((state.dashboard?.batches ?? []).map((batch) => [batch.id, batch]));
  for (const batch of state.dashboard?.batches ?? []) {
    if (!byId.has(batch.id)) byId.set(batch.id, []);
  }
  return [...byId.entries()]
    .map(([id, batchJobs]) => {
      const server = metadata.get(id);
      return {
        id,
        title: server?.title || deriveBatchTitle(id, batchJobs),
        projectRoot: batchJobs[0]?.projectRoot ?? server?.projectRoot ?? "",
        running: batchJobs.filter((job) => statusKind(job.status) === "running").length || server?.running || 0,
        completed:
          batchJobs.filter((job) => statusKind(job.status) === "done").length || server?.completed || 0,
        failed: batchJobs.filter((job) => statusKind(job.status) === "issues").length || server?.failed || 0,
        createdAt:
          server?.createdAt ?? Math.min(...batchJobs.map((job) => job.createdAt ?? Number.POSITIVE_INFINITY)),
        updatedAt: Math.max(
          server?.updatedAt ?? 0,
          ...batchJobs.map((job) => job.lastActivityAt ?? job.createdAt ?? 0),
        ),
      };
    })
    .sort((left, right) => (right.updatedAt ?? right.createdAt ?? 0) - (left.updatedAt ?? left.createdAt ?? 0));
}

export function visibleJobs(): Job[] {
  const jobs = projectJobs();
  if (state.batchScope === "all" || !state.activeBatchId) return jobs;
  return jobs.filter((job) => job.batchId === state.activeBatchId);
}

/** Resolve the batch filter used by backend dashboard and telemetry requests. */
export function activeBatchScopeId(): string | null {
  if (state.batchScope === "all" || !state.activeBatchId) return null;
  return state.activeBatchId;
}

export function selectedJob(): Job | null {
  const jobs = state.dashboard?.jobs ?? [];
  const found = jobs.find((job) => job.id === state.selectedJobId);
  if (found) return found;
  // The focused selection may be omitted from `jobs[]` (e.g. filtered by project
  // or batch). The backend still ships `selected_job_detail`, so honour it rather
  // than dropping the Side Panel inspector.
  const detail = state.dashboard?.selectedJobDetail;
  if (detail && detail.id === state.selectedJobId) return detail;
  // A focused batch may hide the previously selected job; fall back to the visible set.
  return visibleJobs().find((job) => job.id === state.selectedJobId) ?? null;
}

export function metricMap(): Map<string, NodeMetric> {
  return new Map(
    (state.dashboard?.jobs ?? []).map((job) => [
      job.id,
      {
        orbState: job.orbState,
        activityLabel: job.activityLabel,
        stageProgress: job.stageProgress,
        idleSec: job.idleSec,
        lastActivityAt: job.lastActivityAt,
      },
    ]),
  );
}

export function graph(): { nodes: FlowNode<Job>[]; edges: FlowEdge[] } {
  return buildFlowGraph(visibleJobs(), metricMap());
}

export function resetTransientPanelUi(): void {
  const next = resetTransientUiSelection({
    sideDetailOpen: state.sideDetailOpen,
    selectedJobId: state.selectedJobId,
    drawerOpen: state.drawerOpen,
    sideTab: state.sideTab,
  });
  state.sideDetailOpen = next.sideDetailOpen;
  state.selectedJobId = next.selectedJobId;
  state.drawerOpen = next.drawerOpen;
  state.sideTab = next.sideTab as InspectorTab;
  // The graph/star surfaces live inside the mounted cockpit controller.
  ui.sidePanel?.resetTransient();
  disarmAction(false);
}

export function mergeProjects(projects: readonly ProjectInfo[]): void {
  const merged = new Map(state.projects.map((project) => [project.projectRoot, project]));
  for (const project of projects) merged.set(project.projectRoot, project);
  state.projects = [...merged.values()].sort(
    (left, right) => Number(right.running > 0) - Number(left.running > 0) || left.projectName.localeCompare(right.projectName),
  );
}

/** Switch project scope and drop telemetry that belongs to the previous conversation. */
export function applyActiveProject(next: ActiveProject): void {
  const previousRoot = state.activeProject.projectRoot;
  const changed = next.projectRoot !== previousRoot;
  state.activeProject = next;
  // The first dashboard read only fills in the previously unknown project; it
  // must not discard a host/tool pin that arrived before it.
  if (changed && previousRoot) {
    state.pinnedConversationId = "";
    state.sessionProjectRoot = "";
    state.sessionGeneration += 1;
    state.displayedConversationId = "";
    state.cockpitState = null;
    resetTransientPanelUi();
  }
}

export function disarmAction(refresh = true): void {
  if (state.armTimer !== undefined) window.clearTimeout(state.armTimer);
  state.armTimer = undefined;
  if (!state.armedAction) return;
  state.armedAction = null;
  if (refresh) requestRefresh();
}





/**
 * Transient banner copy (success/danger notices). Callers below the renderer
 * (transport/session/actions) raise copy through this one implementation.
 */
export function setNotice(text: string, kind: "info" | "success" | "danger" = "info"): void {
  state.notice = text;
  state.noticeKind = kind;
  state.toolError = "";
  requestRefresh();
  window.setTimeout(() => {
    if (state.notice === text) {
      state.notice = "";
      requestRefresh();
    }
  }, 4500);
}

/** Mutable shell slots shared by every app module (one object, one identity). */
export const ui = {
  flowRouter: null as FlowRouter | null,
  sidePanel: null as SidePanel | null,
  sidePanelCockpit: null as SidePanelCockpitAdapter | null,
  renderedSurface: null as AppSurface | null,
  previousView: null as ViewSnapshot | null,
  mountedNodes: new Map<string, MountedNode>(),
  topologyKey: "",
  drawerJobId: "",
  bannerHtml: "",
  sizeObserver: null as ResizeObserver | null,
  sizeFrame: 0,
};
