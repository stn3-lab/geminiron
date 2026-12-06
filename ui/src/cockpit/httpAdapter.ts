/**
 * HTTP adapter for a local `127.0.0.1` Cockpit bridge.
 *
 * Lives in its own module (rather than `widgetEntry.ts`) so the bridge contract
 * — including HTTP 4xx/5xx propagation — is testable without pulling in the
 * shadow-DOM/CSS widget shell.
 */

import type {
  CockpitAdapter,
  CockpitGranularity,
  CockpitJobDetails,
  CockpitSettingsSaveResult,
  CockpitState,
} from "./cockpitContract";
import { normalizeCockpitState } from "./cockpitContract";

export class HttpCockpitAdapter implements CockpitAdapter {
  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
    private readonly projectRoot: string,
  ) {}

  /**
   * Perform one bridge request.
   *
   * A non-2xx response is *not* swallowed: the bridge returns a structured
   * `{ ok: false, error }` body (400 for validation failures), and the caller
   * must see it so the Settings drawer never reports "Saved" after a rejection.
   */
  private async request<T>(path: string, init: RequestInit = {}): Promise<T | null> {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    if (init.body) headers["Content-Type"] = "application/json";
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl.replace(/\/$/, "")}${path}`, {
        ...init,
        headers,
      });
    } catch (error) {
      // Transport failures stay soft for polling reads, but a mutation needs a
      // visible error so a save can never be reported as successful.
      if (init.method && init.method !== "GET") {
        throw new Error(
          `Bridge request failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
      return null;
    }
    let payload: unknown = null;
    let parsed = false;
    try {
      payload = await response.json();
      parsed = true;
    } catch {
      parsed = false;
    }
    if (!response.ok) {
      const record =
        payload && typeof payload === "object" && !Array.isArray(payload)
          ? (payload as Record<string, unknown>)
          : {};
      const message =
        (typeof record.error === "string" && record.error) ||
        (typeof record.message === "string" && record.message) ||
        `HTTP ${response.status}`;
      throw new Error(message);
    }
    return (parsed ? payload : null) as T | null;
  }

  async fetchState(): Promise<CockpitState | null> {
    const query = new URLSearchParams();
    if (this.projectRoot) query.set("project_root", this.projectRoot);
    query.set("window", "5h");
    const payload = await this.request<unknown>(`/api/state?${query.toString()}`);
    return payload ? normalizeCockpitState(payload) : null;
  }

  async setGranularity(g: CockpitGranularity): Promise<void> {
    await this.request("/api/action", {
      method: "POST",
      body: JSON.stringify({ action: "set_granularity", granularity: g }),
    });
  }

  async cancelJob(jobId: string): Promise<void> {
    await this.request("/api/action", {
      method: "POST",
      body: JSON.stringify({ action: "cancel", job_id: jobId }),
    });
  }

  async getJobDetails(jobId: string): Promise<CockpitJobDetails | null> {
    const payload = await this.request<Record<string, unknown>>("/api/action", {
      method: "POST",
      body: JSON.stringify({ action: "get_details", job_id: jobId, log_tail_lines: 12 }),
    });
    if (!payload) return null;
    const result = payload.result;
    if (!result || typeof result !== "object" || Array.isArray(result)) return null;
    const record = result as Record<string, unknown>;
    const git =
      record.git && typeof record.git === "object"
        ? (record.git as Record<string, unknown>)
        : {};
    const rawFiles = git.changed_files ?? git.changedFiles ?? record.changed_files;
    const changedFiles = Array.isArray(rawFiles)
      ? rawFiles.map((entry) => (typeof entry === "string" ? entry : "")).filter(Boolean)
      : undefined;
    const summary =
      typeof record.last_message === "string"
        ? record.last_message
        : typeof record.summary === "string"
          ? record.summary
          : undefined;
    return {
      summary,
      stdout_tail: typeof record.stdout_tail === "string" ? record.stdout_tail : undefined,
      stderr_tail: typeof record.stderr_tail === "string" ? record.stderr_tail : undefined,
      changed_files: changedFiles,
    };
  }

  async updateMonitorSettings(patch: Record<string, unknown>): Promise<void> {
    await this.request("/api/action", {
      method: "POST",
      body: JSON.stringify({ action: "update_monitor_settings", settings: patch }),
    });
  }

  async updateSettings(patch: Record<string, unknown>): Promise<CockpitSettingsSaveResult> {
    const payload = await this.request<Record<string, unknown>>("/api/action", {
      method: "POST",
      body: JSON.stringify({ action: "update_settings", settings: patch }),
    });
    const record = payload && typeof payload === "object" ? payload : {};
    if (record.ok === false) {
      throw new Error(
        typeof record.error === "string" ? record.error : "Settings were rejected.",
      );
    }
    const body = payload ? normalizeCockpitState(payload) : null;
    return body ? { settings: body.settings, state: body } : {};
  }

  async resetSettings(): Promise<CockpitSettingsSaveResult> {
    const payload = await this.request<Record<string, unknown>>("/api/action", {
      method: "POST",
      body: JSON.stringify({ action: "reset_settings" }),
    });
    const record = payload && typeof payload === "object" ? payload : {};
    if (record.ok === false) {
      throw new Error(
        typeof record.error === "string" ? record.error : "Reset was rejected.",
      );
    }
    const body = payload ? normalizeCockpitState(payload) : null;
    return body ? { settings: body.settings, state: body } : {};
  }

  async dismissAttention(jobId: string): Promise<void> {
    await this.request("/api/action", {
      method: "POST",
      body: JSON.stringify({ action: "dismiss_attention", job_id: jobId }),
    });
  }

  async refresh(): Promise<void> {
    await this.request("/api/action", {
      method: "POST",
      body: JSON.stringify({ action: "refresh" }),
    });
  }
}
