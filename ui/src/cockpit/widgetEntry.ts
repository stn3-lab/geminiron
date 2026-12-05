/**
 * Standalone decoupled cockpit widget: `<geminiron-cockpit>`.
 *
 * Shadow-DOM encapsulated (inlined `cockpit.css`, no global CSS pollution) and
 * dependency-free beyond the shared cockpit modules and the `thinking-orbs`
 * engine. It can talk to the local Node bridge over HTTP, or be bound to any
 * host through `el.setAdapter(adapter)`.
 *
 * Observed attributes: `api-url`, `api-token`, `project-root`, `theme`,
 * `coexist`, `poll-ms`. Public API: `el.setAdapter(adapter)` / `el.refresh()`.
 * Event: `geminiron-prefill` (`detail: { text }`).
 */

import { CockpitController } from "./cockpitView";
import type { CockpitAdapter, CockpitGranularity, CockpitJobDetails, CockpitState } from "./cockpitContract";
import { normalizeCockpitState } from "./cockpitContract";
import cockpitStyles from "./cockpit.css?inline";

const DEFAULT_POLL_MS = 2500;

/** HTTP adapter for a local `127.0.0.1` bridge exposing the cockpit JSON. */
export class HttpCockpitAdapter implements CockpitAdapter {
  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
    private readonly projectRoot: string,
  ) {}

  private async request<T>(path: string, init: RequestInit = {}): Promise<T | null> {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    if (init.body) headers["Content-Type"] = "application/json";
    try {
      const response = await fetch(`${this.baseUrl.replace(/\/$/, "")}${path}`, { ...init, headers });
      if (!response.ok) return null;
      return (await response.json()) as T;
    } catch {
      return null;
    }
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
    const git = record.git && typeof record.git === "object" ? (record.git as Record<string, unknown>) : {};
    const rawFiles = git.changed_files ?? git.changedFiles ?? record.changed_files;
    const changedFiles = Array.isArray(rawFiles)
      ? rawFiles
          .map((entry) => (typeof entry === "string" ? entry : ""))
          .filter(Boolean)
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

  async updateSettings(patch: Record<string, unknown>): Promise<void> {
    await this.request("/api/action", {
      method: "POST",
      body: JSON.stringify({ action: "update_settings", settings: patch }),
    });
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

export interface AdapterHooks {
  /** Called when the cockpit wants to prefill the composer. */
  onPrefill?: (text: string) => void;
  /** Called when the user asks to open the full panel. */
  onOpenPanel?: (target: string) => void;
}

/** Wrap any adapter so the widget's custom events fire on `el`. */
export function withWidgetEvents(el: HTMLElement, adapter: CockpitAdapter, hooks: AdapterHooks = {}): CockpitAdapter {
  return {
    fetchState: () => adapter.fetchState(),
    setGranularity: (g) => adapter.setGranularity(g),
    cancelJob: (jobId) => adapter.cancelJob(jobId),
    getJobDetails: (jobId) => adapter.getJobDetails(jobId),
    updateMonitorSettings: (patch) => adapter.updateMonitorSettings(patch),
    updateSettings: adapter.updateSettings ? (patch) => adapter.updateSettings!(patch) : undefined,
    probeExecutors: adapter.probeExecutors ? () => adapter.probeExecutors!() : undefined,
    dismissAttention: adapter.dismissAttention ? (jobId) => adapter.dismissAttention!(jobId) : undefined,
    openFile: adapter.openFile ? (path, cwd) => adapter.openFile!(path, cwd) : undefined,
    openFileDiff: adapter.openFileDiff ? (path) => adapter.openFileDiff!(path) : undefined,
    prefillOrSendPrompt: async (text) => {
      hooks.onPrefill?.(text);
      if (adapter.prefillOrSendPrompt) {
        await adapter.prefillOrSendPrompt(text);
        return;
      }
      el.dispatchEvent(new CustomEvent("geminiron-prefill", { detail: { text }, bubbles: true, composed: true }));
    },
    openFullPanel: (target) => {
      hooks.onOpenPanel?.(target);
      adapter.openFullPanel?.(target);
    },
  };
}

export class GeminIronCockpitElement extends HTMLElement {
  static readonly observedAttributes = ["api-url", "api-token", "project-root", "theme", "coexist", "poll-ms"];

  private controller: CockpitController | null = null;
  private adapter: CockpitAdapter | null = null;
  private root: HTMLElement | null = null;
  private stylesInjected = false;

  connectedCallback(): void {
    if (!this.root) {
      const shadow = this.attachShadow({ mode: "open" });
      if (!this.stylesInjected) {
        const style = document.createElement("style");
        style.textContent = cockpitStyles;
        shadow.appendChild(style);
        this.stylesInjected = true;
      }
      const root = document.createElement("div");
      root.className = "gi-cockpit is-drawer";
      root.setAttribute("data-theme", this.getAttribute("theme") ?? "auto");
      shadow.appendChild(root);
      this.root = root;
    }
    this.applyTheme();
    if (!this.adapter) this.adapter = this.buildHttpAdapter();
    this.mount();
  }

  disconnectedCallback(): void {
    this.controller?.dispose();
    this.controller = null;
  }

  attributeChangedCallback(name: string): void {
    if (name === "theme") this.applyTheme();
    if (name === "poll-ms" && this.isConnected) {
      this.controller?.dispose();
      this.controller = null;
      this.mount();
    }
  }

  /** Bind a custom adapter (overrides the built-in HTTP one). */
  setAdapter(adapter: CockpitAdapter): void {
    this.adapter = adapter;
    this.controller?.dispose();
    this.controller = null;
    if (this.isConnected) this.mount();
  }

  /** Force an immediate state refresh. */
  refresh(): void {
    this.controller?.dispose();
    this.controller = null;
    if (this.isConnected) this.mount();
  }

  private applyTheme(): void {
    if (!this.root) return;
    const theme = this.getAttribute("theme") ?? "auto";
    this.root.setAttribute("data-theme", theme);
    this.style.colorScheme = theme === "auto" ? "light dark" : theme;
  }

  private buildHttpAdapter(): CockpitAdapter | null {
    const apiUrl = this.getAttribute("api-url");
    if (!apiUrl) {
      return {
        fetchState: async () => null,
        setGranularity: async () => {},
        cancelJob: async () => {},
        getJobDetails: async () => null,
        updateMonitorSettings: async () => {},
      };
    }
    const base = new HttpCockpitAdapter(
      apiUrl,
      this.getAttribute("api-token") ?? "",
      this.getAttribute("project-root") ?? "",
    );
    return withWidgetEvents(this, base);
  }

  private mount(): void {
    if (!this.root || !this.adapter) return;
    const pollMs = Number(this.getAttribute("poll-ms")) || DEFAULT_POLL_MS;
    this.controller = new CockpitController(this.root, {
      mode: "drawer",
      adapter: this.adapter,
      pollMs,
      notify: (message) => this.controller?.showToast(message),
    });
  }
}

let registered = false;

/** Register the custom element once and expose `window.GeminIronCockpit`. */
export function registerCockpitElement(): void {
  if (typeof customElements === "undefined" || registered) return;
  registered = true;
  if (!customElements.get("geminiron-cockpit")) {
    customElements.define("geminiron-cockpit", GeminIronCockpitElement);
  }
}

const api = {
  element: "geminiron-cockpit",
  GeminIronCockpitElement,
  HttpCockpitAdapter,
  register: registerCockpitElement,
  normalizeCockpitState,
};

declare global {
  interface Window {
    GeminIronCockpit?: typeof api;
  }
}

if (typeof window !== "undefined") {
  window.GeminIronCockpit = api;
  registerCockpitElement();
}
