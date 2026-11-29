/**
 * Bridges the official Agent Flow side panel to the cockpit.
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
import type { CockpitAdapter, CockpitGranularity, CockpitJobDetails, CockpitState } from "./cockpitContract";
import { normalizeCockpitState } from "./cockpitContract";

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
    conversationId?: string | null;
    window?: string | null;
    limit?: number;
  };
  /** Latest backend telemetry snapshot, merged with the live dashboard. */
  cockpitState?(): CockpitState | null;
  /** Cache a fresh `get_cockpit_state` result for the next Side Panel update. */
  applyCockpitState?(state: CockpitState): void;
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

function describeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  const record = asRecord(error);
  const message = record.message ?? record.error;
  return typeof message === "string" ? message : "请求未成功完成";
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

  async fetchState(): Promise<CockpitState | null> {
    const dashboard = this.host.dashboard();
    if (this.host.hostCapabilities()?.serverTools) {
      const scope = this.host.scope?.() ?? {};
      const args: Json = {
        action: "get_cockpit_state",
        window: scope.window ?? "5h",
        limit: scope.limit ?? 40,
      };
      if (scope.projectRoot) args.project_root = scope.projectRoot;
      if (scope.batchId) args.batch_id = scope.batchId;
      if (scope.selectedJobId) args.selected_job_id = scope.selectedJobId;
      if (scope.conversationId) args.conversation_id = scope.conversationId;
      const state = await this.callTool("app_job_action", args);
      if (state) {
        const record = asRecord(state);
        const cockpit = asRecord(record.cockpit_state ?? record.cockpit ?? record.state);
        const raw = Object.keys(cockpit).length ? cockpit : state;
        const live = dashboard ? { ...asRecord(raw), dashboard } : raw;
        const normalized = normalizeCockpitState(live);
        this.host.applyCockpitState?.(normalized);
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
        this.host.notify("当前调度器版本暂不支持直接修改粒度，请在大脑中调整。", "info");
        return;
      }
      this.host.notify("粒度已更新 · 0 Token 即时生效", "success");
      await this.host.refresh();
    } catch {
      this.host.notify("粒度切换未生效，请稍后重试。", "info");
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
    this.host.notify("已中止该任务", "success");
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

  async updateMonitorSettings(patch: Record<string, unknown>): Promise<void> {
    const scope = this.host.scope?.() ?? {};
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
        this.host.notify("当前宿主暂不支持在线修改监控设置。", "info");
        return;
      }
    }
    await this.host.refresh();
  }

  async openFileDiff(path: string): Promise<void> {
    try {
      const app = this.host.app as unknown as {
        callServerTool?(params: { name: string; arguments: Json }): Promise<unknown>;
        request?(params: { method: string; params: Json }): Promise<unknown>;
      };
      // Antigravity's aux-pane toggle is a host request; some versions expose it
      // through `callServerTool` with a namespaced name instead.
      if (app.request) {
        await app.request({ method: "com.google.antigravity/toggle-aux-pane", params: { path } });
        return;
      }
      await app.callServerTool?.({ name: "com.google.antigravity/toggle-aux-pane", arguments: { path } });
    } catch (error) {
      const message = describeError(error);
      if (/32601|method not found|not supported/i.test(message)) return;
      this.host.notify("无法自动打开文件 Diff，请从完整任务列表中查看。", "info");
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
          this.host.notify("已把接管指令发送给大脑", "success");
          return;
        }
      } catch {
        /* surface the fallback below */
      }
    }
    // No host-side prefill path: hand the text to the user as a copyable draft.
    this.host.notify("请复制以下指令发送：\n" + text, "info");
  }

  openFullPanel(target: "agent_flow"): void {
    this.host.openFullPanel(target);
  }
}
