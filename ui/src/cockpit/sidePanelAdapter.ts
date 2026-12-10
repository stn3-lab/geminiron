/**
 * Bridges the official GeminIron side panel to the cockpit.
 *
 * This adapter owns every host-specific detail, so `ui/src/cockpit/` stays a
 * pure, reusable UI layer:
 *
 * - state      → `app_job_action(refresh)` (same payload the side panel polls),
 *                falling back to a locally synthesized state before the first
 *                host response.
 * - 0 Token    → `app.callServerTool("app_job_action", …)`.
 * - prefill    → `app.updateModelContext` + `app.sendMessage`, gated on
 *                `app.getHostCapabilities()` so we never throw into the host.
 * - file diff  → `com.google.antigravity/toggle-aux-pane` (gracefully ignoring
 *                `-32601` when the host does not implement it).
 */

import type { App, McpUiHostCapabilities } from "@modelcontextprotocol/ext-apps";
import type { Granularity } from "../contract";
import type { DashboardState } from "../model";
import type {
  CockpitAdapter,
  CockpitExecutorStatus,
  CockpitGranularity,
  CockpitJobDetails,
  CockpitSettingsSaveResult,
  CockpitState,
  CockpitStorageCleanupResult,
} from "./cockpitContract";
import { t } from "../i18n";
import { normalizeSettingsPatch, normalizeCockpitState, normalizeExecutorStatuses } from "./cockpitContract";
import type { SessionRequestToken } from "./sessionState";
import { buildFileUri, isMethodNotFound } from "./fileUri";

export { buildFileUri } from "./fileUri";

type Json = Record<string, unknown>;

export interface SidePanelCockpitHost {
  app: App;
  /** Latest normalized dashboard payload, or null before the first poll. */
  dashboard(): DashboardState | null;
  /** Project/batch/window scope used for the unified cockpit payload. */
  scope?(): {
    projectRoot?: string | null;
    batchId?: string | null;
    selectedJobId?: string | null;
    /** Exact active conversation; null while the manual `+` panel is unbound. */
    conversationId?: string | null;
    window?: string | null;
    limit?: number;
    /** Session scope (default) shows every task of the open conversation. */
    scope?: "session" | "project";
  };
  /** Latest backend telemetry snapshot, merged with the live dashboard. */
  cockpitState?(): CockpitState | null;
  /**
   * Cache a fresh `get_cockpit_state` result. The host must not infer a
   * conversation binding from it.
   *
   * `token` is the selection captured before the request started. The host
   * compares it with the live selection and returns `false` to reject a stale
   * response after the user picked another session.
   */
  applyCockpitState?(state: CockpitState, token?: SessionRequestToken): boolean | void;
  /** Capture the live selection token for an adapter-originated read. */
  sessionRequestToken?(): SessionRequestToken;
  hostCapabilities(): McpUiHostCapabilities | undefined;
  /** Re-run the side panel's own dashboard fetch after a mutating action. */
  refresh(): Promise<void> | void;
  notify(message: string, kind?: "info" | "success" | "danger"): void;
  /** Reveal the full node list instead of the cockpit (same surface). */
  openFullPanel(target: "agent_flow"): void;
  /** Re-fetch dashboard state after a sticky-bar refresh. */
  refreshDashboard?(): Promise<void> | void;
  /** A merged, already-normalized dashboard payload, when the host pushed one. */
  applyPayload?(payload: unknown): void;
}

const GRANULARITY_MAP: Record<CockpitGranularity, Granularity> = {
  coarse: "coarse",
  balanced: "balanced",
  fine: "fine",
};

function asRecord(value: unknown): Json {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Json) : {};
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function parsePayload(result: unknown): unknown {
  const record = asRecord(result);
  const structured = record.structuredContent;
  if (structured !== undefined && structured !== null) return structured;
  for (const entry of asArray(record.content)) {
    const text = asRecord(entry).text;
    if (typeof text !== "string") continue;
    try {
      return JSON.parse(text);
    } catch {
      /* not JSON; keep looking */
    }
  }
  return result;
}

/** Prefer the text summary (`_content`) so `ok`/`detail` are checked directly. */
function parseContentPayload(result: unknown): unknown {
  const record = asRecord(result);
  for (const entry of asArray(record.content)) {
    const text = asRecord(entry).text;
    if (typeof text !== "string") continue;
    try {
      return JSON.parse(text);
    } catch {
      /* not JSON; fall back to structured content */
    }
  }
  return parsePayload(result);
}

function describeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  const record = asRecord(error);
  const message = record.message ?? record.error;
  return typeof message === "string" ? message : t("main.requestFailed");
}

/**
 * Merge the dashboard into a cockpit payload. Backend telemetry always wins so
 * a local dashboard refresh can never erase `context`, pulse, or topology.
 */
export function dashboardToCockpitPayload(
  dashboard: DashboardState | null,
  live: Record<string, unknown> | null = null,
): unknown {
  if (!dashboard) return null;
  if (live) return { ...live, dashboard: dashboard as unknown as Json };
  return {
    dashboard: dashboard as unknown as Json,
    delegation_granularity: dashboard.granularity,
    ...(dashboard.capabilities ? { capabilities: dashboard.capabilities } : {}),
  };
}

export class SidePanelCockpitAdapter implements CockpitAdapter {
  constructor(private readonly host: SidePanelCockpitHost) {}

  /**
   * Scope forwarded with every cockpit read *and* mutation. Without this a
   * post-action state response could silently fall back to project scope and
   * truncate the session scorecard/attention counters.
   */
  private scopedArgs(): Json {
    const scope = this.host.scope?.() ?? {};
    const args: Json = {
      window: scope.window ?? "5h",
      limit: scope.limit ?? 40,
      // The unified cockpit always opens on the whole current session.
      scope: scope.scope ?? "session",
    };
    const sessionScope = (scope.scope ?? "session") === "session";
    if (scope.conversationId) {
      // Exact binding: name the conversation on every read/mutation.
      args.conversation_id = scope.conversationId;
      if (scope.projectRoot) args.project_root = scope.projectRoot;
    } else if (!sessionScope && scope.projectRoot) {
      // Project-scoped reads keep their filter; an unbound session read never
      // sends a sticky project hint.
      args.project_root = scope.projectRoot;
    }
    if (!sessionScope) {
      if (scope.batchId) args.batch_id = scope.batchId;
    }
    if (scope.selectedJobId) args.selected_job_id = scope.selectedJobId;
    return args;
  }

  async fetchState(): Promise<CockpitState | null> {
    const dashboard = this.host.dashboard();
    if (this.host.hostCapabilities()?.serverTools) {
      // Capture the selection before the host round-trip. A response that
      // arrives after the user picked another session must be rejected by the
      // host's token check instead of repainting the previous conversation.
      const token = this.host.sessionRequestToken?.();
      const args: Json = { action: "get_cockpit_state", ...this.scopedArgs() };
      const state = await this.callTool("app_job_action", args);
      if (state) {
        const record = asRecord(state);
        const cockpit = asRecord(record.cockpit_state ?? record.cockpit ?? record.state);
        const raw = Object.keys(cockpit).length ? cockpit : state;
        const live = dashboard ? { ...asRecord(raw), dashboard } : raw;
        const normalized = normalizeCockpitState(live);
        const accepted = this.host.applyCockpitState?.(normalized, token);
        if (accepted === false) {
          // Stale: return the live snapshot (if any) so the caller never
          // repaints the previous conversation over the newly picked one.
          return this.host.cockpitState?.() ?? null;
        }
        return normalized;
      }
    }
    const cached = this.host.cockpitState?.() ?? null;
    if (cached) {
      return dashboard ? normalizeCockpitState({ ...cached, dashboard }) : cached;
    }
    if (!dashboard) return null;
    return normalizeCockpitState(dashboardToCockpitPayload(dashboard));
  }

  private async callTool(name: string, args: Json): Promise<unknown | null> {
    try {
      const result = await this.host.app.callServerTool({ name, arguments: args });
      if (result.isError) return null;
      return parsePayload(result);
    } catch {
      return null;
    }
  }

  async setGranularity(g: CockpitGranularity): Promise<void> {
    const granularity = GRANULARITY_MAP[g];
    try {
      const result = await this.host.app.callServerTool({
        name: "app_job_action",
        arguments: { action: "set_granularity", granularity },
      });
      if (result.isError) {
        this.host.notify(t("toast.granularityUnsupported"), "info");
        return;
      }
      this.host.notify(t("toast.granularityUpdated"), "success");
      await this.host.refresh();
    } catch {
      this.host.notify(t("toast.granularityFailed"), "info");
    }
  }

  async refreshDashboard(): Promise<void> {
    await this.host.refreshDashboard?.();
  }

  async cancelJob(jobId: string): Promise<void> {
    const result = await this.host.app.callServerTool({
      name: "app_job_action",
      arguments: { action: "cancel", job_id: jobId },
    });
    if (result.isError) throw new Error(describeError(parsePayload(result)));
    this.host.notify(t("toast.jobCancelled"), "success");
    await this.host.refresh();
  }

  async getJobDetails(jobId: string): Promise<CockpitJobDetails | null> {
    const payload = await this.callTool("app_job_action", {
      action: "get_details",
      job_id: jobId,
      log_tail_lines: 12,
    });
    if (!payload) return null;
    const record = asRecord(payload);
    const source = asRecord(record.structured ?? record.details ?? payload);
    const verification = asRecord(source.verification);
    const diffScope = asRecord(verification.diff_scope ?? verification.diffScope);
    const files = asArray(source.changed_files ?? source.changedFiles ?? diffScope.changed_files)
      .map((entry) => {
        if (typeof entry === "string") return entry;
        return String(asRecord(entry).path ?? "");
      })
      .filter(Boolean);
    return {
      summary:
        typeof source.last_message === "string"
          ? source.last_message
          : typeof source.summary === "string"
            ? source.summary
            : undefined,
      stdout_tail: typeof source.stdout_tail === "string" ? source.stdout_tail : undefined,
      stderr_tail: typeof source.stderr_tail === "string" ? source.stderr_tail : undefined,
      changed_files: files.length ? files : undefined,
    };
  }

  async reportPending(ids: readonly string[]): Promise<void> {
    await this.pendingAction("report_pending", ids);
  }

  async dismissPending(ids: readonly string[]): Promise<void> {
    await this.pendingAction("dismiss_pending", ids);
  }

  async holdPending(ids: readonly string[]): Promise<void> {
    await this.pendingAction("hold_pending", ids);
  }

  private async pendingAction(
    action: "report_pending" | "dismiss_pending" | "hold_pending",
    ids: readonly string[],
  ): Promise<void> {
    const scope = this.host.scope?.() ?? {};
    // One merged request for the whole batch: N pending completions must never
    // wake the main brain N times.
    const args: Json = { action };
    if (scope.conversationId) args.conversation_id = scope.conversationId;
    if (ids.length > 0) args.pending_ids = ids.map((id) => String(id)).filter(Boolean);
    const result = await this.host.app.callServerTool({ name: "app_job_action", arguments: args });
    const payload = asRecord(parseContentPayload(result));
    if (result.isError || payload.ok === false) {
      const detail = typeof payload.detail === "string" && payload.detail
        ? payload.detail
        : typeof payload.error === "string" && payload.error
          ? payload.error
          : describeError(payload);
      throw new Error(detail);
    }
    this.host.notify(
      action === "report_pending"
        ? t("toast.reported")
        : action === "hold_pending"
          ? t("toast.held")
          : t("toast.dismissed"),
      "success",
    );
    await this.host.refresh();
  }

  async updateMonitorSettings(patch: Record<string, unknown>): Promise<void> {    const scope = this.host.scope?.() ?? {};
    const requestArgs: Json = {
      action: "update_settings",
      settings: patch,
    };
    if (scope.projectRoot) requestArgs.project_root = scope.projectRoot;
    if (scope.conversationId) requestArgs.conversation_id = scope.conversationId;
    if (scope.window) requestArgs.window = scope.window;
    const result = await this.host.app.callServerTool({
      name: "app_context_monitor_action",
      arguments: requestArgs,
    });
    if (result.isError) {
      const fallback = await this.host.app.callServerTool({
        name: "app_job_action",
        arguments: { ...requestArgs, action: "update_monitor_settings" },
      });
      if (fallback.isError) {
        this.host.notify(t("toast.monitorUnsupported"), "info");
        return;
      }
    }
    await this.host.refresh();
  }

  async updateSettings(patch: Record<string, unknown>): Promise<CockpitSettingsSaveResult> {
    const args: Json = {
      action: "update_settings",
      settings: patch,
      ...this.scopedArgs(),
    };
    const result = await this.host.app.callServerTool({ name: "app_job_action", arguments: args });
    const summary = asRecord(parseContentPayload(result));
    if (result.isError || summary.ok === false) {
      throw new Error(describeError(summary));
    }
    const structured = asRecord(parsePayload(result));
    const nested = asRecord(
      structured.cockpit_state ?? structured.cockpit ?? structured.state,
    );
    const snapshot = Object.keys(nested).length > 0 ? nested : structured;
    const looksLikeSnapshot =
      "priority_state" in snapshot ||
      "scorecard" in snapshot ||
      ("nodes" in snapshot && "context" in snapshot);
    const dashboard = this.host.dashboard();
    const normalized = looksLikeSnapshot
      ? normalizeCockpitState(
          dashboard ? { ...snapshot, dashboard } : snapshot,
        )
      : null;
    if (normalized) {
      this.host.applyCockpitState?.(normalized, this.host.sessionRequestToken?.());
    }
    // The mutation response is authoritative. A dashboard refresh may still be
    // useful for other surfaces, but it must never block the settings promise.
    try {
      void Promise.resolve(this.host.refresh()).catch(() => undefined);
    } catch {
      /* ignore a host refresh that throws synchronously */
    }
    const settings = normalized?.settings ?? normalizeSettingsPatch(
      asRecord(structured.settings ?? summary.settings),
    );
    return { settings, state: normalized };
  }

  async resetSettings(): Promise<CockpitSettingsSaveResult> {
    const result = await this.host.app.callServerTool({
      name: "app_job_action",
      arguments: { action: "reset_settings", ...this.scopedArgs() },
    });
    const summary = asRecord(parseContentPayload(result));
    if (result.isError || summary.ok === false) {
      throw new Error(describeError(summary));
    }
    const structured = asRecord(parsePayload(result));
    const nested = asRecord(
      structured.cockpit_state ?? structured.cockpit ?? structured.state,
    );
    const snapshot = Object.keys(nested).length > 0 ? nested : structured;
    const looksLikeSnapshot =
      "priority_state" in snapshot ||
      "scorecard" in snapshot ||
      ("nodes" in snapshot && "context" in snapshot);
    const dashboard = this.host.dashboard();
    const normalized = looksLikeSnapshot
      ? normalizeCockpitState(dashboard ? { ...snapshot, dashboard } : snapshot)
      : null;
    if (normalized) {
      this.host.applyCockpitState?.(normalized, this.host.sessionRequestToken?.());
    }
    try {
      void Promise.resolve(this.host.refresh()).catch(() => undefined);
    } catch {
      /* ignore a host refresh that throws synchronously */
    }
    const settings = normalized?.settings ?? normalizeSettingsPatch(
      asRecord(structured.settings ?? summary.settings),
    );
    return { settings, state: normalized };
  }

  async probeExecutors(): Promise<CockpitExecutorStatus[]> {
    const result = await this.host.app.callServerTool({
      name: "app_job_action",
      arguments: { action: "probe_executors", ...this.scopedArgs() },
    });
    const payload = asRecord(parseContentPayload(result));
    if (result.isError) throw new Error(describeError(payload));
    const executors = normalizeExecutorStatuses(
      payload.executors ?? asRecord(payload._content).executors,
      this.host.cockpitState?.()?.settings.defaultExecutor ?? "dsh",
    );
    const cached = this.host.cockpitState?.();
    if (cached) {
      this.host.applyCockpitState?.(
        { ...cached, executors },
        this.host.sessionRequestToken?.(),
      );
    }
    // Fire-and-forget like updateSettings: the probe result is already applied
    // locally, so a host refresh that never settles must not hang Re-check.
    try {
      void Promise.resolve(this.host.refresh()).catch(() => undefined);
    } catch {
      /* ignore a host refresh that throws synchronously */
    }
    return executors;
  }

  async cleanupStorage(): Promise<CockpitStorageCleanupResult> {
    const result = await this.host.app.callServerTool({
      name: "app_job_action",
      arguments: {
        action: "cleanup_storage",
        confirm_cleanup: true,
        ...this.scopedArgs(),
      },
    });
    const summary = asRecord(parseContentPayload(result));
    if (result.isError || (summary.ok === false && summary.partial !== true)) {
      throw new Error(describeError(summary));
    }
    const structured = asRecord(parsePayload(result));
    const visible = Number(
      structured.priority_state !== undefined ||
        structured.scorecard !== undefined ||
        (structured.nodes !== undefined && structured.context !== undefined),
    );
    const dashboard = this.host.dashboard();
    const normalized = visible
      ? normalizeCockpitState(dashboard ? { ...structured, dashboard } : structured)
      : null;
    if (normalized) {
      this.host.applyCockpitState?.(normalized, this.host.sessionRequestToken?.());
    }
    try {
      void Promise.resolve(this.host.refresh()).catch(() => undefined);
    } catch {
      /* ignore a host refresh that throws synchronously */
    }
    const errors = Array.isArray(summary.errors)
      ? summary.errors.map((entry: unknown) => String(entry))
      : [];
    const skippedWorktrees = Array.isArray(summary.skipped_worktrees)
      ? summary.skipped_worktrees.map((entry: unknown) => String(entry))
      : [];
    return {
      removedJobs: Math.max(0, Number(summary.removed_jobs ?? 0) || 0),
      removedWorktrees: Math.max(0, Number(summary.removed_worktrees ?? 0) || 0),
      reclaimedBytes: Math.max(0, Number(summary.reclaimed_bytes ?? 0) || 0),
      partial: summary.partial === true || errors.length > 0 || skippedWorktrees.length > 0,
      errors,
      skippedWorktrees,
      state: normalized,
    };
  }

  async dismissAttention(jobId: string): Promise<void> {
    const args: Json = {
      action: "dismiss_attention",
      job_id: jobId,
      // The server can only resolve the folded root when the UI sends it. Keep
      // the explicit polled conversation too, so a null/out-of-sync hook
      // binding does not make the dismissal a silent no-op.
      node_id: this.foldedNodeId(jobId),
      ...this.scopedArgs(),
    };
    const result = await this.host.app.callServerTool({
      name: "app_job_action",
      arguments: args,
    });
    const payload = asRecord(parseContentPayload(result));
    if (result.isError || payload.ok === false) throw new Error(describeError(payload));
    this.host.notify(t("toast.attentionResolved"), "success");
    await this.host.refresh();
  }

  /** Folded topology node id (chain root) for any attempt id. */
  private foldedNodeId(jobId: string): string {
    const node = this.host
      .cockpitState?.()
      ?.nodes.find(
        (candidate) =>
          candidate.id === jobId ||
          candidate.jobId === jobId ||
          candidate.attempts.some((attempt) => attempt.jobId === jobId),
      );
    return node?.id || jobId;
  }

  async openFile(path: string, cwd?: string | null): Promise<void> {
    const scope = this.host.scope?.() ?? {};
    const projectRoot = cwd || scope.projectRoot || this.host.cockpitState?.()?.projectRoot || null;
    const uri = buildFileUri(path, projectRoot);
    if (!uri) return;
    await this.openAuxPane({ tabType: "fileView", uri });
  }

  async openFileDiff(path: string): Promise<void> {
    await this.openFile(path);
  }

  private async openAuxPane(params: Json): Promise<void> {
    try {
      const app = this.host.app as unknown as {
        callServerTool?(params: { name: string; arguments: Json }): Promise<unknown>;
        request?(params: { method: string; params: Json }): Promise<unknown>;
      };
      // Antigravity's aux-pane toggle is a host request; some versions expose it
      // through `callServerTool` with a namespaced name instead.
      if (app.request) {
        await app.request({ method: "com.google.antigravity/toggle-aux-pane", params });
        return;
      }
      await app.callServerTool?.({
        name: "com.google.antigravity/toggle-aux-pane",
        arguments: params,
      });
    } catch (error) {
      if (isMethodNotFound(error)) return;
      this.host.notify(t("toast.openFileFailed"), "info");
    }
  }

  async prefillOrSendPrompt(text: string): Promise<void> {
    const caps = this.host.hostCapabilities();
    const canUpdate = Boolean(caps?.updateModelContext);
    const canMessage = Boolean(caps?.message);
    if (canUpdate) {
      try {
        await this.host.app.updateModelContext({ content: [{ type: "text", text }] });
      } catch {
        /* fall through to sendMessage */
      }
    }
    if (canMessage) {
      try {
        const result = await this.host.app.sendMessage({
          role: "user",
          content: [{ type: "text", text }],
        });
        if (!result.isError) {
          this.host.notify(t("toast.takeoverSent"), "success");
          return;
        }
      } catch {
        /* surface the fallback below */
      }
    }
    // No host-side prefill path: hand the text to the user as a copyable draft.
    this.host.notify(t("toast.copyInstruction", { text }), "info");
  }

  openFullPanel(target: "agent_flow"): void {
    this.host.openFullPanel(target);
  }
}
