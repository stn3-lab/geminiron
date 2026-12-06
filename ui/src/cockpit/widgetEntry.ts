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
import type { CockpitAdapter } from "./cockpitContract";
import { normalizeCockpitState } from "./cockpitContract";
import { HttpCockpitAdapter } from "./httpAdapter";
import cockpitStyles from "./cockpit.css?inline";

export { HttpCockpitAdapter } from "./httpAdapter";

const DEFAULT_POLL_MS = 2500;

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
    resetSettings: adapter.resetSettings ? () => adapter.resetSettings!() : undefined,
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
