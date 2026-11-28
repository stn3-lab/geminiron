/**
 * Reusable cockpit controller.
 *
 * Both display modes render the SAME tab-less vertical page:
 *
 *   1. sticky pulse bar      — orb pulse · CTX% + cache% + TTL · 粒度 · ⇄ · ⚙
 *   2. orb topology          — ultra-compact canvas, auto-collapsing to a
 *                              one-line standby strip while the session is idle
 *   3. one compact node card — opened by clicking an orb (or auto-opened on a
 *                              tripped / warned node)
 *   4. context & usage       — V2.1 context meter, 12-turn heartbeat, savings
 *                              ledger, then the full telemetry body below
 *
 * - `drawer`    — the standalone `<geminiron-cockpit>` micro-widget: a fixed
 *                 30px L1 bar plus the upward L2 page.
 * - `embedded`  — docked into the official Agent Flow side panel as one
 *                 continuous scroller (no tab switching).
 *
 * The page scrolls as a unit; only the pulse bar stays pinned. Interaction
 * state (selected node, expanded log tail, usage window, expanded telemetry
 * rows) lives here, so a 2.5s poll patches values and never wipes the page or
 * resets scroll.
 */

import { escapeHtml } from "../format";
import { mountOrbs, updateOrb } from "../orbs";
import type { OrbState } from "../orbs";
import type { CockpitAdapter, CockpitGranularity, CockpitState } from "./cockpitContract";
import { ContextLedger } from "./contextLedger";
import { MiniTopology } from "./miniTopo";

export type CockpitMode = "drawer" | "embedded";

export interface CockpitControllerOptions {
  mode: CockpitMode;
  adapter: CockpitAdapter;
  /** Standalone drawer only: whether the L1 bar starts expanded. */
  startOpen?: boolean;
  /** Show the L3 jump button (`↗`). Defaults to drawer-only. */
  showFullPanel?: boolean;
  /** Label for the L3 button, used in the `title` attribute. */
  fullPanelLabel?: string;
  /** Poll cadence in ms (default 2500). */
  pollMs?: number;
  /** Embedded hosts push state with `update()` instead of self-polling. */
  manualPolling?: boolean;
  /** Report small status lines (0-Token action feedback). */
  notify?: (message: string) => void;
  /** Toggle between the cockpit and the full node list in embedded mode. */
  onToggleMode?: (mode: "cockpit" | "nodes") => void;
  /** Current embedded sub-view. */
  embeddedView?: "cockpit" | "nodes";
  /**
   * Rendered below the ContextLedger in the same vertical flow. The embedded
   * side panel passes the shared context-monitor view here so the whole page
   * is one continuous scroll.
   */
  mountTelemetry?: (host: HTMLElement) => void;
  /** Sticky-bar refresh: re-fetch dashboard + telemetry without a remount. */
  onRefresh?: () => void;
  /** Active project scope for the embedded telemetry body. */
  projectRoot?: string | null;
}

const GRAN_LABEL: Record<CockpitGranularity, string> = { coarse: "粗", balanced: "均衡", fine: "细" };
const GRAN_SHORT: Record<CockpitGranularity, string> = { coarse: "粗", balanced: "均", fine: "细" };
const GRAN_CYCLE: CockpitGranularity[] = ["balanced", "fine", "coarse"];
const GRAN_DESCRIPTION: Record<CockpitGranularity, string> = {
  coarse: "强耦合任务交给单个执行器端到端完成",
  balanced: "按模块、前后端与审查自然边界拆分",
  fine: "拆成最小独立改动，最大化并行与短上下文",
};

const ORB_STATE_FOR: Record<string, OrbState> = {
  tripped: "failed",
  warn: "stalled",
  running: "executing",
  done: "completed",
  idle: "queued",
};

function formatLeft(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  if (total <= 0) return "⏱ 已过期";
  return `⏱ ${Math.floor(total / 60)}m${String(total % 60).padStart(2, "0")}s`;
}

export class CockpitController {
  private readonly root: HTMLElement;
  private readonly options: CockpitControllerOptions;
  private readonly adapter: CockpitAdapter;
  private readonly mode: CockpitMode;

  private state: CockpitState | null = null;
  private open: boolean;
  private granularity: CockpitGranularity = "balanced";
  private granMenuOpen = false;
  private settingsOpen = false;
  private embeddedView: "cockpit" | "nodes";
  private lastLifecycle = "";
  private themeToggling = false;

  private pollTimer: number | undefined;
  private slowTimer: number | undefined;
  private polling = false;
  private destroyed = false;
  private readonly onVisibility = (): void => this.schedule();
  private readonly onResize = (): void => this.syncNarrow();
  private resizeObserver: ResizeObserver | null = null;

  /** Mirror the <560px narrow layout without relying on viewport queries. */
  private syncNarrow(): void {
    const width = this.root.getBoundingClientRect().width || window.innerWidth;
    this.root.classList.toggle("is-narrow", width < 560);
  }

  private bar!: HTMLElement;
  private pulseEl!: HTMLButtonElement;
  private pulseTextEl!: HTMLElement;
  private pulseOrb!: HTMLCanvasElement;
  private gaugeEl!: HTMLButtonElement;
  private ctxLabelEl!: HTMLElement;
  private segbarEl!: HTMLElement;
  private cacheLabelEl!: HTMLElement;
  private narrowCacheEl!: HTMLElement;
  private cacheDotEl!: HTMLElement;
  private ttlEl!: HTMLElement;
  private quickEl!: HTMLButtonElement;
  private granEl!: HTMLButtonElement;
  private granFullEl!: HTMLElement;
  private granShortEl!: HTMLElement;
  private granMenu!: HTMLElement;
  private drawer!: HTMLElement;
  private drawerBody!: HTMLElement;
  private drawerFooter!: HTMLElement;
  private settings!: HTMLElement;
  private gearBtn!: HTMLButtonElement;
  private scopeEl!: HTMLElement;
  private toast!: HTMLElement;
  private fullBtn!: HTMLButtonElement;
  private toggleBtn: HTMLButtonElement | null = null;
  private telemetryHost: HTMLElement | null = null;
  private telemetryMounted = false;

  private topo: MiniTopology | null = null;
  private ledger: ContextLedger | null = null;
  private topoHost: HTMLElement | null = null;
  private ledgerHost: HTMLElement | null = null;
  private toastTimer: number | undefined;
  private gleamTimer: number | undefined;

  constructor(root: HTMLElement, options: CockpitControllerOptions) {
    this.root = root;
    this.options = options;
    this.adapter = options.adapter;
    this.mode = options.mode;
    if (options.projectRoot) this.root.dataset.projectRoot = options.projectRoot;
    // Embedded mode shows the page by default; the drawer starts collapsed
    // unless the host asks for an initially open L2.
    this.open = options.mode === "embedded" || Boolean(options.startOpen);
    this.embeddedView = options.embeddedView ?? "cockpit";
    this.build();
    this.bind();
    this.update(emptyState());
    if (!this.options.manualPolling) {
      void this.refresh();
      this.schedule();
    }
  }

  /* ---------------------------- markup ---------------------------- */

  private build(): void {
    const root = this.root;
    root.classList.add("gi-cockpit", `is-${this.mode}`);
    if (this.mode === "embedded") {
      root.innerHTML = `
        <div class="gi-embedded-shell">
          <div class="gi-bar is-embedded" data-bar>
            <div class="gi-group">
              <button class="gi-pill gi-pulse" type="button" data-pulse aria-label="执行脉冲">
                <canvas class="gi-orb-16" width="16" height="16" data-pulse-orb data-orb data-orb-state="queued" data-orb-vendor="agy" data-orb-size="16" aria-hidden="true"></canvas>
                <span class="gi-text" data-pulse-text>○ GeminIron 连接中…</span>
              </button>
            </div>
            <div class="gi-group">
              <button class="gi-pill mono gi-center" type="button" data-gauge title="查看上下文与省 Token 账本">
                <span data-ctx-label>CTX —</span>
                <span class="gi-mini-gauge" data-segbar></span>
                <span class="gi-narrow-cache" data-narrow-cache>· —</span>
                <span class="gi-sep gi-wide">·</span>
                <span class="gi-wide" data-cache-label>缓存 —</span>
                <span class="gi-cache-dot" data-cache-dot hidden></span>
                <span class="gi-ttl-chip" data-ttl hidden></span>
              </button>
            </div>
            <div class="gi-group right">
              <button class="gi-quick" type="button" data-quick hidden></button>
              <div class="gi-gran-wrap">
                <button class="gi-pill" type="button" data-gran title="切换任务拆分粒度（0 Token 直写 config.json）">
                  <span data-gran-full>粒度 · 均衡 ▾</span>
                  <span class="gi-gran-short" data-gran-short>均 ▾</span>
                </button>
                <div class="gi-gran-menu" data-gran-menu hidden></div>
              </div>
              <button class="gi-icon-btn" type="button" data-toggle-view title="切换驾驶舱与完整节点列表" aria-pressed="false">⇄</button>
              <button class="gi-icon-btn" type="button" data-refresh title="立即刷新">↻</button>
              <button class="gi-gear" type="button" data-gear title="快捷设置">⚙</button>
              <button class="gi-icon-btn" type="button" data-full title="在完整 Agent Flow 中查看">↗</button>
            </div>
          </div>
          <div class="gi-page" data-drawer-body>
            <div class="gi-page-topo" data-page-topo></div>
            <div class="gi-page-telemetry" data-page-telemetry>
              <div class="gi-page-ledger" data-page-ledger></div>
              <div class="gi-page-monitor" data-page-monitor></div>
            </div>
          </div>
          <div class="gi-inline-foot" data-drawer-footer></div>
          <div class="gi-settings" data-settings hidden></div>
        </div>
        <div class="gi-toast" data-toast role="status" aria-live="polite" hidden></div>`;
    } else {
      root.innerHTML = `
        <div class="gi-dock">
          <div class="gi-drawer" data-drawer hidden>
            <div class="gi-drawer-head">
              <div class="gi-head-left">
                <span class="gi-drawer-title">GeminIron · 调度拓扑与上下文</span>
              </div>
              <div class="gi-head-right">
                <span class="mono gi-scope" data-scope></span>
                <button class="gi-gear" type="button" data-gear title="快捷设置">⚙</button>
                <button class="gi-close" type="button" data-close aria-label="关闭抽屉">×</button>
              </div>
              <div class="gi-settings" data-settings hidden></div>
            </div>
            <div class="gi-drawer-body" data-drawer-body>
              <div class="gi-page-topo" data-page-topo></div>
              <div class="gi-page-telemetry" data-page-telemetry>
                <div class="gi-page-ledger" data-page-ledger></div>
                <div class="gi-page-monitor" data-page-monitor></div>
              </div>
            </div>
            <div class="gi-drawer-foot" data-drawer-footer></div>
          </div>
          <div class="gi-bar" data-bar>
            <div class="gi-group">
              <button class="gi-pill gi-pulse" type="button" data-pulse aria-label="执行脉冲">
                <canvas class="gi-orb-16" width="16" height="16" data-pulse-orb data-orb data-orb-state="queued" data-orb-vendor="agy" data-orb-size="16" aria-hidden="true"></canvas>
                <span class="gi-text" data-pulse-text>○ GeminIron 连接中…</span>
              </button>
            </div>
            <div class="gi-group">
              <button class="gi-pill mono gi-center" type="button" data-gauge title="查看上下文与省 Token 账本">
                <span data-ctx-label>CTX —</span>
                <span class="gi-mini-gauge" data-segbar></span>
                <span class="gi-narrow-cache" data-narrow-cache>· —</span>
                <span class="gi-sep gi-wide">·</span>
                <span class="gi-wide" data-cache-label>缓存 —</span>
                <span class="gi-cache-dot" data-cache-dot hidden></span>
                <span class="gi-ttl-chip" data-ttl hidden></span>
              </button>
            </div>
            <div class="gi-group right">
              <button class="gi-quick" type="button" data-quick hidden></button>
              <div class="gi-gran-wrap">
                <button class="gi-pill" type="button" data-gran title="切换任务拆分粒度（0 Token 直写 config.json）">
                  <span data-gran-full>粒度 · 均衡 ▾</span>
                  <span class="gi-gran-short" data-gran-short>均 ▾</span>
                </button>
                <div class="gi-gran-menu" data-gran-menu hidden></div>
              </div>
              <button class="gi-gear" type="button" data-gear title="快捷设置">⚙</button>
              <button class="gi-icon-btn" type="button" data-full title="打开完整 Agent Flow">↗</button>
            </div>
          </div>
        </div>
        <div class="gi-toast" data-toast role="status" aria-live="polite" hidden></div>`;
    }

    const q = <T extends Element>(selector: string): T => root.querySelector<T>(selector)!;
    this.bar = q<HTMLElement>("[data-bar]");
    this.pulseEl = q<HTMLButtonElement>("[data-pulse]");
    this.pulseTextEl = q<HTMLElement>("[data-pulse-text]");
    this.pulseOrb = q<HTMLCanvasElement>("[data-pulse-orb]");
    this.gaugeEl = q<HTMLButtonElement>("[data-gauge]");
    this.ctxLabelEl = q<HTMLElement>("[data-ctx-label]");
    this.segbarEl = q<HTMLElement>("[data-segbar]");
    this.cacheLabelEl = q<HTMLElement>("[data-cache-label]");
    this.narrowCacheEl = q<HTMLElement>("[data-narrow-cache]");
    this.cacheDotEl = q<HTMLElement>("[data-cache-dot]");
    this.ttlEl = q<HTMLElement>("[data-ttl]");
    this.quickEl = q<HTMLButtonElement>("[data-quick]");
    this.granEl = q<HTMLButtonElement>("[data-gran]");
    this.granFullEl = q<HTMLElement>("[data-gran-full]");
    this.granShortEl = q<HTMLElement>("[data-gran-short]");
    this.granMenu = q<HTMLElement>("[data-gran-menu]");
    this.drawerBody = q<HTMLElement>("[data-drawer-body]");
    this.drawerFooter = q<HTMLElement>("[data-drawer-footer]");
    this.settings = q<HTMLElement>("[data-settings]");
    this.gearBtn = q<HTMLButtonElement>("[data-gear]");
    this.scopeEl = root.querySelector<HTMLElement>("[data-scope]") ?? document.createElement("span");
    this.toast = q<HTMLElement>("[data-toast]");
    this.fullBtn = q<HTMLButtonElement>("[data-full]");
    this.drawer = root.querySelector<HTMLElement>("[data-drawer]") ?? q<HTMLElement>(".gi-embedded-shell");
    this.toggleBtn = root.querySelector<HTMLButtonElement>("[data-toggle-view]");
    this.telemetryHost = root.querySelector<HTMLElement>("[data-page-monitor]");
    if (this.options.fullPanelLabel) this.fullBtn.title = this.options.fullPanelLabel;
    this.fullBtn.hidden = !(this.options.showFullPanel ?? this.mode === "drawer");

    this.granMenu.innerHTML = (["coarse", "balanced", "fine"] as CockpitGranularity[])
      .map(
        (granularity) =>
          `<button class="gi-gran-opt" type="button" data-gran-opt="${granularity}"><strong>${granularity === "coarse" ? "粗粒度 (Coarse)" : granularity === "balanced" ? "均衡 (Balanced)" : "细粒度 (Fine)"}</strong><span>${escapeHtml(GRAN_DESCRIPTION[granularity])}</span></button>`,
      )
      .join("");
    this.settings.innerHTML = settingsMarkup();
    // Mount the two live sections once; polling only patches them.
    this.ensureTopoHost();
    this.ensureLedgerHost();
    this.mountTelemetry();
    mountOrbs(root);
  }

  /* ---------------------------- events ---------------------------- */

  private bind(): void {
    this.pulseEl.addEventListener("click", () => {
      if (this.mode === "embedded") {
        this.scrollToTopo();
        return;
      }
      this.toggleDrawer();
    });
    this.pulseEl.addEventListener("mouseenter", () => this.showPulseTip());
    this.pulseEl.addEventListener("mouseleave", () => this.hidePulseTip());
    this.gaugeEl.addEventListener("click", () => this.scrollToTelemetry());
    this.cacheDotEl.addEventListener("click", (event) => {
      event.stopPropagation();
      this.scrollToTelemetry();
    });
    this.ttlEl.addEventListener("click", (event) => {
      event.stopPropagation();
      this.scrollToTelemetry();
    });
    this.quickEl.addEventListener("click", () => void this.quickAction());
    this.granEl.addEventListener("click", (event) => {
      event.stopPropagation();
      this.granMenuOpen = !this.granMenuOpen;
      this.granMenu.hidden = !this.granMenuOpen;
    });
    this.granMenu.addEventListener("click", (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      const option = target.closest<HTMLElement>("[data-gran-opt]");
      if (!option?.dataset.granOpt) return;
      void this.setGranularity(option.dataset.granOpt as CockpitGranularity);
    });
    this.gearBtn.addEventListener("click", (event) => {
      event.stopPropagation();
      this.settingsOpen = !this.settingsOpen;
      this.settings.hidden = !this.settingsOpen;
      this.gearBtn.classList.toggle("is-open", this.settingsOpen);
    });
    this.settings.addEventListener("click", (event) => void this.onSettingsClick(event));
    this.root.querySelector<HTMLButtonElement>("[data-refresh]")?.addEventListener("click", (event) => {
      event.stopPropagation();
      this.root.classList.add("is-refreshing");
      window.setTimeout(() => this.root.classList.remove("is-refreshing"), 700);
      this.options.onRefresh?.();
      void this.refresh();
    });
    this.root.querySelector<HTMLElement>("[data-close]")?.addEventListener("click", () => this.closeDrawer());
    this.fullBtn.addEventListener("click", () => this.openFullPanel());
    this.toggleBtn?.addEventListener("click", () => {
      const next = this.embeddedView === "cockpit" ? "nodes" : "cockpit";
      this.embeddedView = next;
      this.options.onToggleMode?.(next);
      this.toggleBtn?.setAttribute("aria-pressed", String(next === "nodes"));
    });
    this.root.addEventListener("keydown", (event) => this.handleKey(event));
    this.root.addEventListener("click", (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (target.closest("[data-open-full]")) this.openFullPanel();
    });
    document.addEventListener("keydown", this.onDocumentKey);
    document.addEventListener("visibilitychange", this.onVisibility);
    window.addEventListener("resize", this.onResize);
    if (typeof ResizeObserver === "function") {
      this.resizeObserver = new ResizeObserver(() => this.syncNarrow());
      this.resizeObserver.observe(this.root);
    }
    this.syncNarrow();
    this.root.addEventListener("click", (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (this.granMenuOpen && !target.closest(".gi-gran-wrap")) {
        this.granMenuOpen = false;
        this.granMenu.hidden = true;
      }
      if (this.settingsOpen && !target.closest("[data-settings]") && !target.closest("[data-gear]")) {
        this.settingsOpen = false;
        this.settings.hidden = true;
        this.gearBtn.classList.remove("is-open");
      }
    });
  }

  private readonly onDocumentKey = (event: KeyboardEvent): void => {
    if (this.mode !== "drawer" || this.destroyed) return;
    const mod = event.metaKey || event.ctrlKey;
    if (mod && event.shiftKey) {
      if (event.key === "g" || event.key === "G") {
        event.preventDefault();
        this.toggleDrawer();
        return;
      }
      if (event.code === "Period" || event.key === "." || event.key === ">") {
        event.preventDefault();
        const next = GRAN_CYCLE[(GRAN_CYCLE.indexOf(this.granularity) + 1) % GRAN_CYCLE.length];
        void this.setGranularity(next);
        return;
      }
    }
    if (event.key === "Escape") {
      if (this.settingsOpen) {
        this.settingsOpen = false;
        this.settings.hidden = true;
        this.gearBtn.classList.remove("is-open");
        return;
      }
      if (this.granMenuOpen) {
        this.granMenuOpen = false;
        this.granMenu.hidden = true;
        return;
      }
      if (this.open) this.closeDrawer();
    }
  };

  private handleKey(event: KeyboardEvent): void {
    if (!this.topo) return;
    if (this.topo.handleKey(event)) event.stopPropagation();
  }

  /* --------------------------- polling ---------------------------- */

  private schedule(): void {
    if (this.destroyed || this.options.manualPolling) return;
    if (this.pollTimer !== undefined) window.clearTimeout(this.pollTimer);
    if (this.slowTimer !== undefined) window.clearTimeout(this.slowTimer);
    this.pollTimer = undefined;
    this.slowTimer = undefined;
    if (document.hidden) {
      this.slowTimer = window.setTimeout(() => void this.refresh(), Math.max(this.options.pollMs ?? 2500, 10_000));
      return;
    }
    const base = this.options.pollMs ?? 2500;
    this.pollTimer = window.setTimeout(() => void this.refresh(), base);
  }

  private async refresh(): Promise<void> {
    if (this.destroyed || this.polling) return;
    this.polling = true;
    try {
      const next = await this.adapter.fetchState();
      if (next) this.update(next);
      else this.update(emptyState());
    } catch {
      this.markDegraded();
    } finally {
      this.polling = false;
      this.schedule();
    }
  }

  private markDegraded(): void {
    this.bar.classList.add("is-degraded");
    if (this.pulseTextEl.textContent !== "○ GeminIron 连接中…") this.pulseTextEl.textContent = "○ GeminIron 连接中…";
    updateOrb(this.pulseOrb, { orbState: "queued", vendor: "agy" });
  }

  /* ---------------------------- render ---------------------------- */

  update(state: CockpitState): void {
    if (this.destroyed) return;
    this.state = state;
    this.granularity = state.granularity;
    this.syncTheme(state);
    this.renderBar(state);
    this.renderBody(state);
    this.maybeGleam(state);
  }

  /** Restore a persisted `auto | light | dark` choice without fighting an in-flight toggle. */
  private syncTheme(state: CockpitState): void {
    if (this.themeToggling) return;
    const value = state.context.settings?.theme;
    const theme = typeof value === "string" ? value.trim().toLowerCase() : "";
    if (theme === "light" || theme === "dark") {
      this.root.dataset.theme = theme;
    } else {
      delete this.root.dataset.theme;
    }
    const switchEl = this.settings?.querySelector<HTMLElement>('[data-setting="theme"]');
    if (switchEl) {
      const on = theme === "dark";
      switchEl.setAttribute("aria-checked", String(on));
      switchEl.classList.toggle("is-on", on);
    }
  }

  private renderBar(state: CockpitState): void {
    this.bar.classList.toggle("is-degraded", state.degraded);
    this.bar.classList.toggle("is-coexist", false);
    this.bar.classList.toggle("is-flowing", state.lifecycle === "running");
    this.pulseEl.dataset.tone = state.lifecycle;
    this.pulseEl.className = `gi-pill gi-pulse is-${state.lifecycle}`;
    if (this.pulseTextEl.textContent !== state.pulseText) this.pulseTextEl.textContent = state.pulseText;
    updateOrb(this.pulseOrb, {
      orbState: ORB_STATE_FOR[state.lifecycle] ?? "queued",
      vendor: state.lifecycle === "done" ? "codex" : "agy",
    });

    const context = state.context;
    const tone = context.tokens >= context.warnLine ? "bad" : context.cacheHit !== null && context.cacheHit < 60 ? "bad" : context.cacheHit !== null && context.cacheHit < 80 ? "warn" : "";
    this.gaugeEl.className = `gi-pill mono gi-center${tone ? ` is-${tone}` : ""}`;
    setText(this.ctxLabelEl, `CTX ${Math.round(context.usedPct)}%`);
    setText(this.cacheLabelEl, `缓存 ${context.cacheHit === null ? "—" : `${Math.round(context.cacheHit)}%`}`);
    setText(this.narrowCacheEl, `缓存 ${context.cacheHit === null ? "—" : `${Math.round(context.cacheHit)}%`}`);
    const filled = Math.max(0, Math.min(8, Math.round((context.usedPct / 100) * 8)));
    const bars = Array.from({ length: 8 }, (_, index) => {
      const on = index < filled;
      return `<i class="${on ? "on" : ""}${on && tone ? ` ${tone}` : ""}"></i>`;
    }).join("");
    if (this.segbarEl.innerHTML !== bars) this.segbarEl.innerHTML = bars;
    this.cacheDotEl.hidden = !context.cacheDrop;
    this.ttlEl.hidden = !context.ttlRisk;
    if (context.ttlRisk) setText(this.ttlEl, formatLeft(context.ttlLeftSec));
    this.ttlEl.classList.toggle("is-dead", context.ttlLeftSec <= 0);

    const quick = this.quickActionFor(state);
    this.quickEl.hidden = !quick;
    if (quick) {
      this.quickEl.textContent = quick.label;
      this.quickEl.className = `gi-quick is-${quick.kind}`;
    }
    setText(this.granFullEl, `粒度 · ${GRAN_LABEL[this.granularity]} ▾`);
    setText(this.granShortEl, `${GRAN_SHORT[this.granularity]} ▾`);
    for (const option of this.granMenu.querySelectorAll<HTMLElement>("[data-gran-opt]")) {
      option.classList.toggle("is-selected", option.dataset.granOpt === this.granularity);
    }
    if (this.scopeEl) setText(this.scopeEl, `${state.projectName || "geminiron"} · ${this.granularity}`);
    this.root.classList.toggle("is-embedded-nodes", this.embeddedView === "nodes");
  }

  private renderBody(state: CockpitState): void {
    if (this.mode === "drawer") {
      this.drawer.hidden = !this.open;
      if (!this.open) return;
    } else if (this.embeddedView === "nodes") {
      return;
    }
    // Embedded mode visibility is driven by `.is-embedded-nodes`, not `hidden`.
    if (this.mode === "embedded") this.drawer.hidden = false;
    this.topo?.update(state);
    this.ledger?.update(state);
    if (this.mode === "embedded" && this.drawerFooter) {
      const progress = state.progress || "待命 · 就绪调度";
      const html = `<span>${escapeHtml(progress)}</span><button class="gi-btn quiet" type="button" data-open-full>在 Agent Flow 展开全图 ↗</button>`;
      if (this.drawerFooter.innerHTML !== html) this.drawerFooter.innerHTML = html;
    } else if (this.drawerFooter) {
      const html = `<span>${escapeHtml(state.progress || "待命 · 就绪调度")}</span><button class="gi-btn quiet" type="button" data-open-full>打开完整 Agent Flow ↗</button>`;
      if (this.drawerFooter.innerHTML !== html) this.drawerFooter.innerHTML = html;
    }
  }

  private ensureTopoHost(): HTMLElement {
    if (this.topoHost) return this.topoHost;
    const root = this.root;
    let host = root.querySelector<HTMLElement>("[data-page-topo]");
    if (!host) {
      host = document.createElement("div");
      host.dataset.pageTopo = "";
      this.drawerBody.prepend(host);
    }
    this.topoHost = host;
    this.topo = new MiniTopology(host, {
      adapter: this.adapter,
      compact: this.mode === "embedded",
      showFooter: false,
      autoFocusHotspot: true,
      onOpenFull: () => this.openFullPanel(),
    });
    return host;
  }

  private ensureLedgerHost(): HTMLElement {
    if (this.ledgerHost) return this.ledgerHost;
    let host = this.root.querySelector<HTMLElement>("[data-page-ledger]");
    if (!host) {
      host = document.createElement("div");
      host.dataset.pageLedger = "";
      this.telemetryHost?.prepend(host);
    }
    this.ledgerHost = host;
    this.ledger = new ContextLedger(host, {
      adapter: this.adapter,
      compact: this.mode === "embedded",
      notify: (message) => this.showToast(message),
      onOpenUsage: this.mode === "drawer" ? () => this.openFullPanel() : undefined,
    });
    return host;
  }

  /** Mount the host-supplied full telemetry body exactly once. */
  private mountTelemetry(): void {
    if (this.telemetryMounted || !this.telemetryHost) return;
    if (!this.options.mountTelemetry) return;
    this.telemetryMounted = true;
    this.options.mountTelemetry(this.telemetryHost);
  }

  /** Embedded hosts can (re)mount telemetry after the DOM is ready. */
  refreshTelemetryMount(): void {
    this.mountTelemetry();
  }

  private scrollToTopo(): void {
    this.topoHost?.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  private scrollToTelemetry(): void {
    this.telemetryHost?.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  private maybeGleam(state: CockpitState): void {
    if (state.lifecycle === "done" && this.lastLifecycle !== "done") {
      this.bar.classList.remove("is-gleam");
      // Force a reflow so the one-shot 0.45s V8-1 four-color gleam replays.
      void this.bar.offsetWidth;
      this.bar.classList.add("is-gleam");
      if (this.gleamTimer !== undefined) window.clearTimeout(this.gleamTimer);
      this.gleamTimer = window.setTimeout(() => this.bar.classList.remove("is-gleam"), 620);
    }
    this.lastLifecycle = state.lifecycle;
  }

  /* ---------------------------- actions --------------------------- */

  private quickActionFor(state: CockpitState): { kind: string; label: string; act: string } | null {
    if (state.lifecycle === "tripped") return { kind: "takeover", label: "接管", act: "takeover" };
    if (state.context.ttlRisk || state.context.tokens >= state.context.warnLine) return { kind: "compact", label: "/compact", act: "compact" };
    if (state.lifecycle === "warn") return { kind: "takeover", label: "接管", act: "takeover" };
    return null;
  }

  private async quickAction(): Promise<void> {
    if (!this.state) return;
    const quick = this.quickActionFor(this.state);
    if (!quick) return;
    if (quick.act === "compact") {
      await this.prefill("/compact 请压缩当前会话上下文：保留关键决策、尚未交付的任务清单与门禁结果，其余细节丢弃。");
      return;
    }
    const hotspot = this.state.hotspot;
    const jobId = hotspot?.jobId ?? "";
    await this.prefill(`请接管任务 ${jobId}：读取它的日志尾与四项门禁结果，定位根因，给出修复方案并在原分支内实现后重新跑门禁。`);
  }

  private async prefill(text: string): Promise<void> {
    if (!this.adapter.prefillOrSendPrompt) {
      this.showToast("当前环境无法自动预填，请手动输入建议指令。");
      return;
    }
    try {
      await this.adapter.prefillOrSendPrompt(text);
      this.showToast("已预填指令并聚焦输入框 · 按 ↵ 发送（未自动发送）");
      if (this.mode === "drawer") this.closeDrawer();
    } catch {
      this.showToast("预填失败，请手动输入指令。");
    }
  }

  private async setGranularity(next: CockpitGranularity): Promise<void> {
    if (next === this.granularity) {
      this.granMenuOpen = false;
      this.granMenu.hidden = true;
      return;
    }
    this.granularity = next;
    this.granMenuOpen = false;
    this.granMenu.hidden = true;
    if (this.state) this.state = { ...this.state, granularity: next };
    this.renderBar(this.state ?? emptyState());
    try {
      await this.adapter.setGranularity(next);
      this.showToast(`粒度已切换为「${GRAN_LABEL[next]}」· 0 Token 即时生效`);
    } catch {
      this.showToast("粒度切换失败，请重试。");
    }
    void this.refresh();
  }

  private async onSettingsClick(event: Event): Promise<void> {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const switchEl = target.closest<HTMLElement>("[data-setting]");
    if (switchEl?.dataset.setting) {
      const key = switchEl.dataset.setting;
      const on = switchEl.getAttribute("aria-checked") !== "true";
      switchEl.setAttribute("aria-checked", String(on));
      switchEl.classList.toggle("is-on", on);
      try {
        if (key === "coexist") {
          this.bar.classList.toggle("is-coexist", on);
          await this.adapter.updateMonitorSettings({ coexist_compact: on });
        } else if (key === "ttl") {
          await this.adapter.updateMonitorSettings({ ttl_countdown: on });
        } else if (key === "theme") {
          const theme = on ? "dark" : "light";
          this.root.dataset.theme = theme;
          this.themeToggling = true;
          try {
            await this.adapter.updateMonitorSettings({ theme });
          } finally {
            this.themeToggling = false;
          }
        }
      } catch {
        this.showToast("设置同步失败，请重试。");
      }
      return;
    }
    const threshold = target.closest<HTMLElement>("[data-thresh]");
    if (threshold?.dataset.thresh) {
      const value = Number(threshold.dataset.thresh);
      if (!Number.isFinite(value)) return;
      for (const button of this.settings.querySelectorAll<HTMLElement>("[data-thresh]")) {
        button.classList.toggle("is-active", button === threshold);
      }
      try {
        await this.adapter.updateMonitorSettings({ compact_warn_tokens: value });
        this.showToast(`预警线已更新为 ${Math.round(value / 1000)}K · 0 Token 直写设置`);
        void this.refresh();
      } catch {
        this.showToast("预警线更新失败，请重试。");
      }
    }
  }

  private openFullPanel(): void {
    if (this.adapter.openFullPanel) {
      this.adapter.openFullPanel("agent_flow");
      return;
    }
    this.showToast("当前宿主未开放完整面板。");
  }

  /** Re-scope the embedded telemetry body after the active project switches. */
  setProjectRoot(projectRoot: string | null | undefined): void {
    if (this.destroyed) return;
    if (projectRoot) this.root.dataset.projectRoot = projectRoot;
    else delete this.root.dataset.projectRoot;
  }

  /* --------------------------- drawer ----------------------------- */

  private toggleDrawer(): void {
    if (this.open) this.closeDrawer();
    else this.openDrawer();
  }

  private openDrawer(): void {
    this.open = true;
    if (this.state) {
      this.renderBar(this.state);
      this.renderBody(this.state);
    }
    window.setTimeout(() => this.topo?.focusCanvas(), 0);
  }

  private closeDrawer(): void {
    this.open = false;
    this.settingsOpen = false;
    this.settings.hidden = true;
    this.gearBtn.classList.remove("is-open");
    this.granMenuOpen = false;
    this.granMenu.hidden = true;
    this.drawer.hidden = true;
    if (this.state) this.renderBar(this.state);
  }

  /* --------------------------- feedback --------------------------- */

  private showPulseTip(): void {
    if (!this.state) return;
    this.showToast(this.state.pulseTip || this.state.pulseText);
  }

  private hidePulseTip(): void {
    if (this.toast && !this.toast.dataset.sticky) this.toast.hidden = true;
  }

  showToast(message: string): void {
    if (!message) return;
    this.toast.textContent = message;
    this.toast.hidden = false;
    if (this.toastTimer !== undefined) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toast.hidden = true;
    }, 2400);
  }

  /** The embedded host can force the full node list without losing cockpit state. */
  setEmbeddedView(view: "cockpit" | "nodes"): void {
    if (this.mode !== "embedded" || this.embeddedView === view) return;
    this.embeddedView = view;
    this.toggleBtn?.setAttribute("aria-pressed", String(view === "nodes"));
    this.root.classList.toggle("is-nodes", view === "nodes");
    this.root.classList.toggle("is-embedded-nodes", view === "nodes");
    if (view === "cockpit" && this.state) this.renderBody(this.state);
  }

  dispose(): void {
    this.destroyed = true;
    if (this.pollTimer !== undefined) window.clearTimeout(this.pollTimer);
    if (this.slowTimer !== undefined) window.clearTimeout(this.slowTimer);
    if (this.toastTimer !== undefined) window.clearTimeout(this.toastTimer);
    if (this.gleamTimer !== undefined) window.clearTimeout(this.gleamTimer);
    document.removeEventListener("keydown", this.onDocumentKey);
    document.removeEventListener("visibilitychange", this.onVisibility);
    window.removeEventListener("resize", this.onResize);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.topo?.dispose();
    this.ledger?.dispose();
  }
}

/* ------------------------------ helpers ----------------------------- */

function setText(element: HTMLElement, value: string): void {
  if (element.textContent !== value) element.textContent = value;
}

function settingsMarkup(): string {
  return `
    <div class="gi-settings-title">快捷设置 · 0 Token 即时生效</div>
    <div class="gi-settings-row">
      <div><strong>共存精简模式</strong><span>隐藏 L1 中区重复油表，与其它仪表零冲突</span></div>
      <button class="gi-switch" type="button" role="switch" aria-checked="false" data-setting="coexist"><span></span></button>
    </div>
    <div class="gi-settings-hr"></div>
    <div class="gi-settings-row col">
      <div><strong>上下文预警线</strong><span>达到阈值后温和提醒瘦身或收口</span></div>
      <div class="gi-seg-mini" data-thresh-group>
        <button type="button" data-thresh="100000">100K</button>
        <button type="button" data-thresh="150000" class="is-active">150K</button>
        <button type="button" data-thresh="200000">200K</button>
      </div>
    </div>
    <div class="gi-settings-hr"></div>
    <div class="gi-settings-row">
      <div><strong>缓存 TTL 事前倒计时</strong><span>上下文较大且临近过期时温和提醒</span></div>
      <button class="gi-switch is-on" type="button" role="switch" aria-checked="true" data-setting="ttl"><span></span></button>
    </div>
    <div class="gi-settings-row">
      <div><strong>外观主题</strong><span>深色 / 浅色手动切换</span></div>
      <button class="gi-switch is-on" type="button" role="switch" aria-checked="true" data-setting="theme"><span></span></button>
    </div>`;
}

function emptyContext() {
  return {
    conversationId: "",
    hasData: false,
    tokens: 0,
    windowLimit: 1_000_000,
    usedPct: 0,
    warnLine: 150_000,
    reservePct: 5,
    cacheHit: null,
    cacheDrop: false,
    latestColdStart: false,
    ttlRisk: false,
    ttlLeftSec: 0,
    idleSec: null,
    segments: [],
    turns: [],
    turnSource: "none" as const,
    compactAt: null,
    compactionCount: 0,
    settings: {},
  };
}

function emptyLedger() {
  return {
    brainTokens: null,
    brainTurns: null,
    localTokens: 0,
    localTurns: 0,
    localCost: null,
    offloadPct: null,
    savedTokens: null,
    savedNote: "",
  };
}

function emptyState(): CockpitState {
  return {
    lifecycle: "idle",
    pulseText: "○ GeminIron 连接中…",
    pulseTip: "",
    granularity: "balanced",
    projectName: "",
    progress: "",
    nodes: [],
    edges: [],
    hotspot: null,
    context: emptyContext(),
    ledger: emptyLedger(),
    usage: { fiveHour: { tokens: 0, cost: null }, sinceReset: { tokens: 0, cost: null } },
    degraded: true,
  };
}

export { emptyState, formatLeft };
