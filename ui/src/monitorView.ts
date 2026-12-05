import { App, type McpUiToolResultNotification } from "@modelcontextprotocol/ext-apps";
import { escapeHtml, formatCost, formatCount, formatPercent, formatTokens } from "./format";
import { executorBadge } from "./executorRegistry";
import {
  BUCKET_COLOR,
  BUCKET_LABEL,
  BUCKET_ORDER,
  DEFAULT_SETTINGS,
  FALLBACK_BUCKET_COLOR,
  MODEL_TIER_LABEL,
  TRACK_COLOR,
  USAGE_WINDOWS,
  WEEKDAY_LABEL,
  WINDOW_PILL_LABEL,
  clampPercent,
  emptyMonitorPayload,
  netNewTokens,
  normalizeContextMonitorPayload,
  type ContextBucket,
  type ContextDeferredItem,
  type ContextMonitorPayload,
  type DailyCalendarCell,
  type ExecutorModelUsageRow,
  type McpServerDetail,
  type MemoryFileDetail,
  type ModelTier,
  type MonitorAlert,
  type MonitorConversationItem,
  type MonitorSettings,
  type SkillDetail,
  type TurnCacheItem,
  type UsageWindow,
} from "./monitorContract";

const POLL_MS = 2500;
const TOOL_NAME = "app_context_monitor_action";
const CACHE_STORAGE_KEY = "geminiron:cm:v1";

/** The embedded Cockpit hides the "额度去向" allocation card. */
export const USAGE_ALLOCATION_IN_EMBEDDED_COCKPIT = false;

function readCachedMonitor(): ContextMonitorPayload | null {
  try {
    const raw = window.localStorage?.getItem(CACHE_STORAGE_KEY);
    if (!raw) return null;
    return normalizeContextMonitorPayload(JSON.parse(raw));
  } catch {
    return null;
  }
}

function writeCachedMonitor(payload: ContextMonitorPayload): void {
  try {
    window.localStorage?.setItem(CACHE_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    /* ignore quota/sandboxed storage errors */
  }
}

type CacheScope = "active" | "all";
type CacheOrder = "newest" | "chrono";

const DETAIL_KEYS = {
  mcp_tools: "mcp_tools",
  skills: "skills",
  memory_files: "memory_files",
} as const;
type DetailKey = (typeof DETAIL_KEYS)[keyof typeof DETAIL_KEYS];

function toolResultMessage(result: unknown): string {
  const record = result !== null && typeof result === "object" ? (result as Record<string, unknown>) : {};
  const parts: string[] = [];
  const content = Array.isArray(record.content) ? record.content : [];
  for (const entry of content) {
    if (entry && typeof entry === "object") {
      const text = (entry as Record<string, unknown>).text;
      if (typeof text === "string") parts.push(text);
    }
  }
  for (const key of ["error", "message"] as const) {
    const value = record[key];
    if (typeof value === "string") parts.push(value);
  }
  return parts.join(" ").trim() || "请求未成功完成";
}

function parseMaybeJson(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function parseToolResult(result: unknown): unknown {
  const record = result !== null && typeof result === "object" ? (result as Record<string, unknown>) : {};
  const structured = parseMaybeJson(record.structuredContent);
  if (structured !== null && structured !== undefined) return structured;
  const content = Array.isArray(record.content) ? record.content : [];
  for (const entry of content) {
    if (entry && typeof entry === "object") {
      const text = (entry as Record<string, unknown>).text;
      if (typeof text === "string") {
        const parsed = parseMaybeJson(text);
        if (parsed !== null && parsed !== undefined) return parsed;
      }
    }
  }
  return result;
}

function describeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return toolResultMessage(error);
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function clockOf(iso: string): string {
  if (!iso) return "--:--";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "--:--";
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

function pctText(value: number, digits = 0): string {
  const clamped = clampPercent(Number.isFinite(value) ? value : 0);
  return `${clamped.toFixed(digits).replace(/\.0+$/, "")}%`;
}

/** Token figures keep three significant digits so `168.6K` never degrades to `169K`. */
function preciseTokens(value: number): string {
  const absolute = Math.abs(value);
  if (absolute >= 1_000_000) {
    const scaled = value / 1_000_000;
    return `${scaled.toFixed(Math.abs(scaled) >= 100 ? 0 : 1)}M`;
  }
  if (absolute >= 1_000) {
    const scaled = value / 1_000;
    return `${scaled.toFixed(1).replace(/\.0$/, "")}K`;
  }
  return Math.max(0, Math.round(value)).toLocaleString("en-US");
}

function hitTone(rate: number): "good" | "warn" | "bad" {
  if (rate >= 0.8) return "good";
  if (rate >= 0.4) return "warn";
  return "bad";
}

function usageTone(usedPct: number): "normal" | "warn" | "critical" {
  if (usedPct >= 90) return "critical";
  if (usedPct >= 70) return "warn";
  return "normal";
}

function bucketLabel(bucket: ContextBucket): string {
  const canonical = BUCKET_LABEL[bucket.key];
  return canonical ?? bucket.label ?? bucket.key ?? "Other";
}

function deferredLabel(item: ContextDeferredItem): string {
  const key = item.key.toLowerCase();
  if (key.includes("mcp")) return "MCP tools (deferred)";
  if (key.includes("skill")) return "Skills (unloaded)";
  return item.label || item.key;
}

function tierClass(tier: ModelTier): string {
  return `cm-tier is-${tier}`;
}

function relativeTime(iso: string | null): string {
  if (!iso) return "";
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return "";
  const seconds = Math.max(0, Math.round((Date.now() - then) / 1000));
  if (seconds < 45) return "刚刚";
  if (seconds < 3600) return `${Math.round(seconds / 60)} 分钟前`;
  if (seconds < 86_400) return `${Math.round(seconds / 3600)} 小时前`;
  return `${Math.round(seconds / 86_400)} 天前`;
}

function iconRefresh(): string {
  return `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13.4 6.6A5.6 5.6 0 1 0 13.8 8"/><path d="M13.6 2.9v3.7H9.9"/></svg>`;
}

function iconGear(): string {
  return `<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="2.2"/><path d="M8 1.6v1.5M8 12.9v1.5M1.6 8h1.5M12.9 8h1.5M3.5 3.5l1 1M11.5 11.5l1 1M12.5 3.5l-1 1M4.5 11.5l-1 1"/></svg>`;
}

function alertIconSvg(id: string): string {
  if (id.includes("ttl") || id.includes("cache")) {
    return `<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.6"/><path d="M8 4.8v3.4l2.2 1.4"/></svg>`;
  }
  if (id.includes("cold")) {
    return `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M9.2 1.8 4.4 8.6h3.5l-1.1 5.6 4.8-6.8H8.1z"/></svg>`;
  }
  return `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.2 1.8 13.2h12.4z"/><path d="M8 6.4v3.4M8 11.4v.5"/></svg>`;
}

export class ContextMonitorView {
  private readonly app: App;
  private readonly root: HTMLElement;

  private payload: ContextMonitorPayload = emptyMonitorPayload();
  private conversations: MonitorConversationItem[] = [];
  private activeId: string | null = null;
  /** Null = auto-follow the currently open active Antigravity conversation. */
  private pinnedId: string | null = null;
  private window: UsageWindow = "since_reset";
  private scope: CacheScope = "active";
  private order: CacheOrder = "newest";
  private trendMode: "auto" | "timeline" | "heatmap" = "auto";
  private convOpen = false;
  private usageOpen = false;
  private cacheOpen = false;
  private settingsOpen = false;
  private draft: MonitorSettings = { ...DEFAULT_SETTINGS };
  /** True while the user has unsaved edits, so polling cannot clobber the form. */
  private draftDirty = false;
  private settingsStatus = "";
  private settingsStatusKind: "idle" | "ok" | "err" = "idle";
  private expanded = new Set<string>();
  private connected = false;
  private inFlight = false;
  private manualRefresh = false;
  private switching = false;
  private pendingRefresh = false;
  private requestSeq = 0;
  private payloadCache = new Map<string, ContextMonitorPayload>();
  private savingSettings = false;
  private error = "";
  private signature = "";
  private lastSyncAt = 0;
  private hydratedFromCache = false;
  private isNarrow = false;
  /** Embedded mode (inside the unified side panel): no sticky header or shell chrome. */
  private readonly embedded: boolean;
  /** Per-section HTML signatures — polling only rewrites sections whose data changed. */
  private sectionSignatures = new Map<string, string>();
  private sectionsBuilt = false;
  private timer: number | undefined;
  private retryTimer: number | undefined;
  private resizeObserver: ResizeObserver | null = null;
  private disposed = false;
  private projectRoot: string | null;
  private projectPinned = false;
  private readonly onVisibilityChange = (): void => {
    if (!document.hidden && this.connected && !this.inFlight) void this.refresh();
  };
  /** Size-sync teardown returned by the SDK; only present on host-connected mounts. */
  private stopSizeSync: (() => void) | null = null;

  constructor(
    app: App,
    root: HTMLElement,
    options: { embedded?: boolean; projectRoot?: string | null } = {},
  ) {
    this.app = app;
    this.root = root;
    this.embedded = options.embedded ?? root.dataset.cmEmbedded === "1";
    this.projectRoot = options.projectRoot ?? null;
  }

  mount(): void {
    this.activeId = null;
    const cached = readCachedMonitor();
    if (cached) {
      this.payload = cached;
      this.conversations = cached.conversations;
      this.activeId = cached.active_conversation_id ?? cached.context.conversation_id ?? cached.conversations[0]?.id ?? null;
      this.window = cached.window;
      this.draft = { ...cached.settings };
      this.lastSyncAt = Date.now();
      this.hydratedFromCache = true;
    }
    if (!this.embedded) {
      document.body.classList.add("cm-host");
      document.documentElement.classList.add("cm-root");
      document.title = "Context & Usage";
      // The monitor owns the whole panel/page, so let the host grow the iframe with
      // its content instead of Agent Flow's fixed card sizing.
      try {
        this.stopSizeSync = this.app.setupSizeChangedNotifications?.() ?? null;
      } catch {
        this.stopSizeSync = null;
      }
    }
    this.isNarrow = (this.embedded ? this.root.clientWidth : document.documentElement.clientWidth) < 620;
    this.bindEvents();
    this.observeSize();
    this.render(true);
    // The unified side panel owns `ontoolresult`; only a standalone monitor
    // surface subscribes, otherwise an embed would steal the host callback.
    if (!this.embedded) {
      this.app.ontoolinput = () => {
        this.error = "";
      };
      this.app.ontoolresult = (params: McpUiToolResultNotification["params"]) => {
        if (params.isError) return;
        const data = normalizeContextMonitorPayload(parseToolResult(params));
        if (data) this.apply(data, true);
      };
    }
    void this.connect();
  }

  setProjectRoot(projectRoot: string | null | undefined, pinned = false): void {
    const next = projectRoot?.trim() || null;
    if (next === this.projectRoot && pinned === this.projectPinned) return;
    if (this.disposed) return;
    this.projectRoot = next;
    this.projectPinned = pinned;
    this.pinnedId = null;
    this.activeId = null;
    this.lastSyncAt = 0;
    this.payloadCache.clear();
    const canFetch = this.connected && Boolean(this.app.getHostCapabilities()?.serverTools);
    this.switching = canFetch;
    this.renderSections();
    if (canFetch) void this.refresh({ force: true });
  }

  dispose(): void {
    this.disposed = true;
    if (this.timer !== undefined) window.clearInterval(this.timer);
    this.timer = undefined;
    if (this.retryTimer !== undefined) window.clearTimeout(this.retryTimer);
    this.retryTimer = undefined;
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
    this.stopSizeSync?.();
    this.stopSizeSync = null;
    document.body.classList.remove("cm-host");
    document.documentElement.classList.remove("cm-root");
  }

  private connectAttempts = 0;

  private async connect(): Promise<void> {
    if (this.disposed) return;
    try {
      if (!this.embedded) await this.app.connect();
      if (this.disposed) return;
      this.connected = true;
      const caps = this.app.getHostCapabilities();
      if (!caps?.serverTools) {
        // The unified side panel mounts us while `app.connect()` may still be in
        // flight; retry briefly before declaring the host unavailable.
        if (this.embedded && this.connectAttempts < 40) {
          this.connectAttempts += 1;
          if (this.retryTimer !== undefined) window.clearTimeout(this.retryTimer);
          this.retryTimer = window.setTimeout(() => {
            this.retryTimer = undefined;
            if (!this.disposed) void this.connect();
          }, 250);
          return;
        }
        this.switching = false;
        this.error = "宿主未开放服务端工具，实时数据不可用。";
        this.renderSections();
        return;
      }
      this.connectAttempts = 0;
      if (!this.lastSyncAt || this.hydratedFromCache) await this.refresh();
      this.startPolling();
    } catch (error) {
      this.switching = false;
      this.error = `无法连接宿主：${describeError(error)}`;
      this.renderSections();
    }
  }

  private startPolling(): void {
    if (this.disposed) return;
    if (this.timer !== undefined) window.clearInterval(this.timer);
    this.timer = window.setInterval(() => {
      if (document.hidden || this.inFlight) return;
      void this.refresh();
    }, POLL_MS);
  }

  private observeSize(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? this.root.clientWidth;
      const narrow = width > 0 && width < 620;
      if (narrow === this.isNarrow) return;
      this.isNarrow = narrow;
      this.renderSections();
    });
    this.resizeObserver.observe(this.root);
  }

  private settingsSignature(settings: MonitorSettings = this.payload.settings): string {
    return `${settings.compact_warn_tokens}|${settings.reset_mode}|${settings.weekly_reset_weekday}|${settings.weekly_reset_hour}|${settings.custom_reset_iso}|${settings.context_window_override}|${settings.theme}`;
  }

  private cacheKey(
    win: UsageWindow = this.window,
    conv: string | null = this.pinnedId,
    project: string | null = this.projectRoot,
    pinned: boolean = this.projectPinned,
    settingsSig: string = this.settingsSignature(),
  ): string {
    return `${pinned ? "1" : "0"}:${project ?? "*"}|${conv ?? "__auto__"}|${win}|${settingsSig}`;
  }

  private actionArgs(extra: Record<string, unknown> = {}): Record<string, unknown> {
    const args: Record<string, unknown> = {
      action: "refresh",
      window: this.window,
      ...extra,
    };
    if (this.pinnedId) args.conversation_id = this.pinnedId;
    if (this.projectPinned && this.projectRoot) args.project_root = this.projectRoot;
    return args;
  }

  private async callRefreshTool(args: Record<string, unknown>): Promise<unknown> {
    const result = await this.app.callServerTool({
      name: TOOL_NAME,
      arguments: args,
    });
    if (result.isError) throw new Error(toolResultMessage(result));
    return result;
  }

  private async refresh(options: { force?: boolean; manual?: boolean } = {}): Promise<void> {
    if (this.disposed) return;
    if (!this.connected || !this.app.getHostCapabilities()?.serverTools) {
      this.switching = false;
      return;
    }
    const force = Boolean(options.force);
    if (force) {
      this.requestSeq += 1;
      if (options.manual) this.manualRefresh = true;
      if (this.inFlight) {
        this.pendingRefresh = true;
        this.syncTransient();
        return;
      }
    } else if (this.inFlight) {
      return;
    }

    const reqSeq = this.requestSeq;
    const reqWindow = this.window;
    const reqPinned = this.pinnedId;
    const reqProject = this.projectRoot;
    const reqProjectPinned = this.projectPinned;
    const args = this.actionArgs();

    this.inFlight = true;
    this.syncTransient();
    try {
      const result = await this.callRefreshTool(args);
      const next = normalizeContextMonitorPayload(parseToolResult(result));
      if (!next) throw new Error("监控返回了无法识别的数据结构");
      const sig = this.settingsSignature(next.settings);
      this.payloadCache.set(this.cacheKey(reqWindow, reqPinned, reqProject, reqProjectPinned, sig), next);
      this.payloadCache.set(this.cacheKey(next.window, reqPinned, reqProject, reqProjectPinned, sig), next);
      if (
        reqSeq !== this.requestSeq ||
        reqWindow !== this.window ||
        reqPinned !== this.pinnedId ||
        reqProject !== this.projectRoot ||
        reqProjectPinned !== this.projectPinned
      ) {
        return;
      }
      this.switching = false;
      this.error = "";
      this.apply(next);
    } catch (error) {
      if (reqSeq !== this.requestSeq) return;
      this.switching = false;
      this.error = `无法刷新监控数据：${describeError(error)}`;
      this.renderSections();
    } finally {
      this.inFlight = false;
      this.manualRefresh = false;
      this.syncTransient();
      if (this.pendingRefresh && !this.disposed) {
        this.pendingRefresh = false;
        void this.refresh({ force: true });
      }
    }
  }

  private apply(next: ContextMonitorPayload, fromHost = false): void {
    const firstPayload = !this.lastSyncAt;
    const prevActiveId = this.activeId;
    this.hydratedFromCache = false;
    this.payload = next;
    this.lastSyncAt = Date.now();
    if (next.conversations.length) this.conversations = next.conversations;
    if (!this.pinnedId || !this.activeId || !this.conversations.some((item) => item.id === this.activeId)) {
      this.activeId =
        next.active_conversation_id ??
        next.context.conversation_id ??
        this.conversations[0]?.id ??
        null;
    }
    if (this.pinnedId === null && prevActiveId && this.activeId && prevActiveId !== this.activeId) {
      this.payloadCache.clear();
    }
    this.payloadCache.set(
      this.cacheKey(next.window, this.pinnedId, this.projectRoot, this.projectPinned, this.settingsSignature(next.settings)),
      next,
    );
    writeCachedMonitor(next);
    if (firstPayload || fromHost) this.window = next.window;
    if (!this.settingsOpen || !this.draftDirty) {
      this.draft = { ...next.settings };
    }
    // Never re-render the form underneath a user who is mid-edit; the data is
    // already stored, so the next explicit render picks it up.
    if (this.settingsOpen && this.draftDirty) {
      this.syncTransient();
      return;
    }
    const signature = this.buildSignature();
    if (signature !== this.signature) {
      this.signature = signature;
      this.renderSections();
    } else {
      this.syncTransient();
    }
  }

  private buildSignature(): string {
    return JSON.stringify({
      conversations: this.conversations,
      active: this.activeId,
      window: this.window,
      switching: this.switching,
      context: this.payload.context,
      alerts: this.payload.alerts,
      usage: this.payload.usage,
      settings: this.payload.settings,
      label: this.payload.window_label,
      error: this.error,
    });
  }

  private syncTransient(): void {
    const refreshBtn = this.root.querySelector<HTMLElement>("[data-refresh]");
    refreshBtn?.classList.toggle("is-spinning", this.inFlight && this.manualRefresh);
    const live = this.root.querySelector<HTMLElement>("[data-live]");
    live?.classList.toggle("is-stale", Date.now() - this.lastSyncAt > POLL_MS * 3 || Boolean(this.error));
    if (live) {
      live.title = this.lastSyncAt
        ? `最后更新 ${clockOf(new Date(this.lastSyncAt).toISOString())}`
        : "等待数据";
    }
  }

  /* ------------------------- shell / sections ------------------------- */

  /**
   * Full first paint of the telemetry body. After this, polling calls
   * `renderSections()` which only rewrites sections whose signature changed —
   * so expanding a row, scrolling, or switching windows never wipes the page.
   */
  private render(initial = false): void {
    if (this.disposed) return;
    this.sectionSignatures.clear();
    this.sectionsBuilt = false;
    this.root.innerHTML = this.shellMarkup();
    this.syncTheme();
    this.sectionsBuilt = true;
    this.renderSections();
    if (initial) this.root.scrollTop = 0;
  }

  private shellMarkup(): string {
    const cls = `cm${this.embedded ? " cm-embedded" : ""}${this.isNarrow ? " cm-narrow" : " cm-wide"}`;
    const theme = this.payload.settings.theme ?? "auto";
    // Embedded Side Panel omits the separate monitor topbar so there is zero
    // header clutter; session switching lives right inside the Context card.
    const header = this.embedded
      ? `<div data-cm-slot="alerts"></div>
         <div data-cm-slot="error"></div>
         <div data-cm-slot="settings"></div>`
      : `<div data-cm-topbar>${this.renderTopbar()}</div>
         <div data-cm-slot="alerts"></div>
         <div data-cm-slot="error"></div>
         <div data-cm-slot="settings"></div>`;
    return `
      <div class="${cls}" data-theme="${escapeHtml(theme)}">
        <div class="cm-shell">
          ${header}
          <div class="cm-body">
            <div class="cm-main-grid">
              <div class="cm-col cm-col-left" data-panel="context">
                <div data-cm-slot="context"></div>
              </div>
              <div class="cm-col cm-col-right" data-panel="cache-usage">
                <div data-cm-slot="usage"></div>
                <div data-cm-slot="cache"></div>
              </div>
            </div>
          </div>
        </div>
      </div>`;
  }

  /** Patch only the sections affected by the latest payload / interaction. */
  private renderSections(): void {
    if (this.disposed) return;
    this.syncTheme();
    if (!this.sectionsBuilt) {
      this.render();
      return;
    }
    const set = (slot: string, html: string): void => {
      const host = this.root.querySelector<HTMLElement>(`[data-cm-slot="${slot}"]`);
      if (!host) return;
      const signature = `${this.isNarrow ? 1 : 0}|${html}`;
      if (this.sectionSignatures.get(slot) === signature) return;
      this.sectionSignatures.set(slot, signature);
      if (host.innerHTML === html) return;
      // Sections are patched in place, so preserve inner scrollers and the
      // focused control instead of jumping back to the top every poll.
      const scrolls = [...host.querySelectorAll<HTMLElement>("[data-scroll-key]")].map((element) => ({
        key: element.dataset.scrollKey ?? "",
        top: element.scrollTop,
      }));
      const active = document.activeElement;
      const focusKey =
        active instanceof HTMLElement && host.contains(active) ? active.dataset.focusKey ?? "" : "";
      host.innerHTML = html;
      for (const item of scrolls) {
        if (!item.key) continue;
        const element = host.querySelector<HTMLElement>(`[data-scroll-key="${CSS.escape(item.key)}"]`);
        if (element) element.scrollTop = item.top;
      }
      if (focusKey) {
        host
          .querySelector<HTMLElement>(`[data-focus-key="${CSS.escape(focusKey)}"]`)
          ?.focus({ preventScroll: true });
      }
    };

    const topbarHost = this.root.querySelector<HTMLElement>("[data-cm-topbar]");
    if (topbarHost) {
      const html = this.renderTopbar();
      if (topbarHost.innerHTML !== html) topbarHost.innerHTML = html;
    }
    set("alerts", this.renderAlertStrip());
    set("error", this.renderErrorStrip());
    set("settings", this.renderSettings());
    set("context", this.renderContextSection());
    set("usage", this.renderUsageSection());
    set("cache", this.renderCacheSection());
    this.wireChart();
    this.syncTransient();
  }

  private syncTheme(): void {
    const theme = this.payload.settings.theme ?? "auto";
    const shell = this.root.querySelector<HTMLElement>(".cm");
    if (shell && shell.dataset.theme !== theme) shell.dataset.theme = theme;
  }

  private renderTopbar(): string {
    const context = this.payload.context;
    const conversation = this.activeConversation();
    const title = conversation?.title || context.title || "未命名对话";
    const usedPct = conversation?.used_pct ?? context.used_pct;
    const tone = usageTone(usedPct);
    const badgeClass = tone === "normal" ? "cm-badge" : `cm-badge is-${tone}`;
    const project = conversation?.project_name || context.project_name;
    const model = conversation?.model || context.model;
    // Embedded (unified side panel) mode omits the standalone brand and uses a
    // flex-wrap header so the conversation switcher, window pills and actions
    // continue the same vertical flow without a second sticky topbar.
    return `
      <header class="cm-topbar${this.embedded ? " cm-topbar-inline" : ""}">
        ${
          this.isNarrow || this.embedded
            ? ""
            : `<div class="cm-brand">
          <span class="cm-brand-title">Context &amp; Usage</span>
          <span class="cm-brand-sub">${escapeHtml([project, model].filter(Boolean).join(" · ") || "实时上下文用量")}</span>
        </div>`
        }
        <div class="cm-conv-picker">
          <button class="cm-conv-trigger" type="button" data-toggle-conv aria-haspopup="listbox"
            aria-expanded="${this.convOpen ? "true" : "false"}" data-focus-key="conv-trigger">
            <span class="cm-conv-kicker">Context</span>
            <span class="cm-conv-title">${escapeHtml(title)}</span>
            <span class="cm-chevron-sm" aria-hidden="true">▾</span>
            <span class="${badgeClass}">${pctText(usedPct)}</span>
          </button>
          ${this.convOpen ? this.renderConversationMenu() : ""}
        </div>
        ${this.isNarrow ? "" : this.renderWindowPills()}
        <div class="cm-actions">
          <span class="cm-live" data-live title="${escapeHtml(this.lastSyncAt ? `最后更新 ${clockOf(new Date(this.lastSyncAt).toISOString())}` : "等待数据")}">
            <span class="cm-live-dot" aria-hidden="true"></span>
            <span>实时</span>
          </span>
          <button class="cm-icon-btn${this.inFlight ? " is-spinning" : ""}" type="button" data-refresh
            aria-label="立即刷新" title="立即刷新" data-focus-key="refresh">${iconRefresh()}</button>
          <button class="cm-icon-btn${this.settingsOpen ? " is-active" : ""}" type="button" data-toggle-settings
            aria-label="监控设置" aria-expanded="${this.settingsOpen ? "true" : "false"}"
            title="监控设置" data-focus-key="settings">${iconGear()}</button>
        </div>
      </header>
    `;
  }

  private renderConversationMenu(): string {
    const items = this.conversations;
    const autoRow = `
      <button class="cm-conv-option" type="button" role="option" aria-selected="${this.pinnedId === null ? "true" : "false"}"
        data-select-conversation="__auto__">
        <span class="cm-conv-option-main">
          <span class="cm-conv-option-title">● 跟随当前打开的会话（推荐）</span>
          <span class="cm-conv-option-meta">切换会话时自动同步上下文卡片</span>
        </span>
      </button>
    `;
    if (!items.length) {
      return `<div class="cm-dropdown" role="listbox">${autoRow}<div class="cm-dropdown-empty">暂无历史对话记录</div></div>`;
    }
    const rows = items
      .map((item) => {
        const tone = usageTone(item.used_pct);
        const fillClass =
          tone === "normal" ? "cm-conv-mini-fill" : `cm-conv-mini-fill is-${tone === "critical" ? "critical" : "warn"}`;
        const selected = this.pinnedId === item.id;
        return `
          <button class="cm-conv-option" type="button" role="option" aria-selected="${selected ? "true" : "false"}"
            data-select-conversation="${escapeHtml(item.id)}">
            <span class="cm-conv-option-main">
              <span class="cm-conv-option-title">${escapeHtml(item.title)}</span>
              <span class="cm-conv-option-meta">${escapeHtml(
                [item.project_name, `${formatCount(item.turns_count)} 轮`, relativeTime(item.updated_at)]
                  .filter(Boolean)
                  .join(" · "),
              )}</span>
            </span>
            <span class="cm-conv-option-side">
              <span>${pctText(item.used_pct)}</span>
              <span class="cm-conv-mini-track"><span class="${fillClass}" style="width:${clampPercent(item.used_pct)}%"></span></span>
            </span>
          </button>
        `;
      })
      .join("");
    return `<div class="cm-dropdown" role="listbox" data-scroll-key="conv-menu">${autoRow}${rows}</div>`;
  }

  private renderWindowPills(): string {
    const pills = USAGE_WINDOWS.map(
      (window) => `
        <button class="cm-window-pill${window === this.window ? " is-active" : ""}" type="button"
          data-window="${window}" aria-pressed="${window === this.window ? "true" : "false"}">${WINDOW_PILL_LABEL[window]}</button>
      `,
    ).join("");
    return `<div class="cm-window-pills" role="group" aria-label="统计窗口">${pills}</div>`;
  }

  private renderAlertStrip(): string {
    // Alerts render silently inside the Context header as colored icon badges
    // with hover/focus popovers instead of intrusive banners.
    return "";
  }

  private renderSettings(): string {
    if (!this.settingsOpen) return "";
    const draft = this.draft;
    const compactK = Math.round(draft.compact_warn_tokens / 1000);
    const overrideK = draft.context_window_override ? Math.round(draft.context_window_override / 1000) : "";
    const presets = [150, 200, 300]
      .map(
        (value) => `
        <button class="cm-seg-btn${compactK === value ? " is-active" : ""}" type="button"
          data-compact-preset="${value}">${value}K</button>
      `,
      )
      .join("");
    const weekdayOptions = WEEKDAY_LABEL.map(
      (label, index) =>
        `<option value="${index}"${draft.weekly_reset_weekday === index ? " selected" : ""}>${label}</option>`,
    ).join("");
    const hourOptions = Array.from({ length: 24 }, (_, hour) => {
      const value = `${pad2(hour)}:00`;
      return `<option value="${hour}"${draft.weekly_reset_hour === hour ? " selected" : ""}>${value}</option>`;
    }).join("");
    const statusClass =
      this.settingsStatusKind === "ok"
        ? "cm-settings-status is-ok"
        : this.settingsStatusKind === "err"
          ? "cm-settings-status is-err"
          : "cm-settings-status";
    return `
      <section class="cm-settings" aria-label="监控设置">
        <div class="cm-settings-head">
          <span class="cm-settings-title">监控设置</span>
          <span class="cm-settings-sub">保存后写入服务端</span>
        </div>
        <div class="cm-settings-grid">
          <div class="cm-field">
            <span class="cm-field-label">/compact 预警阈值</span>
            <div class="cm-field-row">
              <div class="cm-seg" role="group" aria-label="预警阈值快捷值">${presets}</div>
              <input class="cm-input" type="number" min="0" step="10" inputmode="numeric"
                data-setting="compact_warn_tokens" data-focus-key="compact-input"
                value="${compactK || ""}" placeholder="自定义" aria-label="自定义预警阈值（千 tokens）">
              <span class="cm-unit">K tokens</span>
            </div>
          </div>
          <div class="cm-field">
            <span class="cm-field-label">额度重置基线</span>
            <div class="cm-field-row">
              <div class="cm-seg" role="group" aria-label="重置模式">
                <button class="cm-seg-btn${draft.reset_mode === "weekly" ? " is-active" : ""}" type="button"
                  data-reset-mode="weekly">按周固定</button>
                <button class="cm-seg-btn${draft.reset_mode === "custom" ? " is-active" : ""}" type="button"
                  data-reset-mode="custom">指定时间</button>
              </div>
              ${
                draft.reset_mode === "weekly"
                  ? `<select class="cm-select" data-setting="weekly_reset_weekday" aria-label="重置星期">${weekdayOptions}</select>
                     <select class="cm-select" data-setting="weekly_reset_hour" aria-label="重置小时">${hourOptions}</select>`
                  : `<input class="cm-input" type="datetime-local" data-setting="custom_reset_iso"
                       value="${escapeHtml(draft.custom_reset_iso)}" aria-label="自定义重置时间">`
              }
            </div>
          </div>
          <div class="cm-field">
            <span class="cm-field-label">上下文窗口上限</span>
            <div class="cm-field-row">
              <input class="cm-input" type="number" min="0" step="1" inputmode="numeric"
                data-setting="context_window_override" value="${overrideK}"
                placeholder="自动按模型" aria-label="上下文窗口上限（千 tokens，0 为自动）">
              <span class="cm-unit">K tokens · 留空自动按模型</span>
            </div>
          </div>
        </div>
        <div class="cm-settings-foot">
          <button class="cm-btn is-primary" type="button" data-save-settings>保存设置</button>
          <button class="cm-btn" type="button" data-cancel-settings>取消</button>
          <span class="${statusClass}">${escapeHtml(this.settingsStatus)}</span>
        </div>
      </section>
    `;
  }

  private renderErrorStrip(): string {
    if (!this.error) return "";
    return `
      <div class="cm-alert-strip is-critical" role="status">
        <div class="cm-alert is-critical">
          <span class="cm-alert-dot" aria-hidden="true"></span>
          <div class="cm-alert-body">
            <span class="cm-alert-title">实时数据中断</span>
            <span class="cm-alert-detail"> ${escapeHtml(this.error)}</span>
            <button class="cm-link-btn cm-alert-retry" type="button" data-refresh>重试</button>
          </div>
        </div>
      </div>
    `;
  }

  private activeConversation(): MonitorConversationItem | null {
    return this.conversations.find((item) => item.id === this.activeId) ?? null;
  }

  private modelTurns(): TurnCacheItem[] {
    return this.payload.context.turns.filter((turn) => turn.kind === "turn");
  }

  private scopedTurns(): TurnCacheItem[] {
    return this.payload.context.turns.filter(
      (turn) => this.scope === "all" || turn.in_active_window,
    );
  }

  /* ---------------- context breakdown ---------------- */

  private renderContextSection(): string {
    const context = this.payload.context;
    const conv = this.activeConversation();
    const convTitle = conv?.title || context.title || "当前会话";
    const modeLabel = this.pinnedId ? `固定 · ${convTitle}` : convTitle;
    const cardHead = this.embedded
      ? `
        <div class="cm-cc-top">
          <span class="cm-cc-title">Context</span>
          <div class="cm-conv-picker cm-cc-session">
            <button class="cm-cc-pill" type="button" data-toggle-conv aria-haspopup="listbox"
              aria-expanded="${this.convOpen ? "true" : "false"}" title="${escapeHtml(`${this.pinnedId ? "已固定会话：" : "自动跟随当前会话："}${convTitle}`)}">
              <span class="cm-cc-dot${this.pinnedId ? " is-pinned" : ""}" aria-hidden="true"></span>
              <span class="cm-cc-session-name">${escapeHtml(modeLabel)}</span>
              <span class="cm-chevron-sm" aria-hidden="true">▾</span>
            </button>
            ${this.convOpen ? this.renderConversationMenu() : ""}
          </div>
        </div>`
      : "";
    if (!context.buckets.length && !this.lastSyncAt) {
      return `
        <section class="cm-section${this.embedded ? " cm-context-card" : ""}" data-section="context">
          ${cardHead}
          <div class="cm-empty">正在读取当前会话上下文…</div>
        </section>
      `;
    }
    return `
      <section class="cm-section${this.embedded ? " cm-context-card" : ""}" data-section="context" aria-label="上下文用量">
        ${cardHead}
        <div class="cm-usage-head">${this.renderUsageHeader()}</div>
        ${this.renderProgressBar()}
        ${this.renderActiveRows()}
        ${this.renderSecondaryRows()}
        ${this.renderDisclosures()}
        ${this.embedded ? "" : this.renderRecentStrip()}
      </section>
    `;
  }

  private renderUsageHeader(): string {
    const context = this.payload.context;
    const alerts = this.payload.alerts;
    let tone = usageTone(context.used_pct);
    if (alerts.some((a) => a.severity === "critical")) tone = "critical";
    else if (tone === "normal" && alerts.some((a) => a.severity === "warning")) tone = "warn";
    const usedClass = tone === "normal" ? "cm-used" : `cm-used is-${tone}`;
    const usedPctLabel = context.used_pct >= 10
      ? Math.round(context.used_pct).toString()
      : context.used_pct.toFixed(1).replace(/\.0$/, "");
    const alertBadges = alerts.length ? this.renderAlertIcons(alerts) : "";
    return `
      <div class="cm-usage-line">
        <span class="cm-usage-left">
          <span class="${usedClass}">${usedPctLabel}%<small> used</small></span>
          ${alertBadges}
        </span>
        <span class="cm-capacity">${preciseTokens(context.total_used_tokens)} / ${preciseTokens(context.window_limit)}</span>
      </div>
    `;
  }

  private renderAlertIcons(alerts: MonitorAlert[]): string {
    return `
      <span class="cm-ctx-alerts">
        ${alerts
          .map(
            (alert) => `
          <span class="cm-ctx-alert-chip is-${alert.severity}" tabindex="0" role="note" aria-label="${escapeHtml(alert.title)}">
            ${alertIconSvg(alert.id)}
            <span class="cm-ctx-alert-pop" role="tooltip">
              <span class="cm-ctx-alert-pop-title">${escapeHtml(alert.title)}</span>
              ${alert.detail ? `<span class="cm-ctx-alert-pop-desc">${escapeHtml(alert.detail)}</span>` : ""}
              ${alert.action_hint ? `<span class="cm-ctx-alert-pop-hint">${escapeHtml(alert.action_hint)}</span>` : ""}
            </span>
          </span>
        `,
          )
          .join("")}
      </span>
    `;
  }

  private renderProgressBar(): string {
    const context = this.payload.context;
    const segments: string[] = [];
    let filled = 0;
    for (const bucket of context.buckets) {
      if (bucket.tokens <= 0 || bucket.key === "autocompact_buffer") continue;
      const width = bucket.pct;
      if (width <= 0) continue;
      filled += width;
      segments.push(
        `<span class="cm-progress-seg" style="width:${width.toFixed(3)}%;background:${BUCKET_COLOR[bucket.key] ?? FALLBACK_BUCKET_COLOR}"
          title="${escapeHtml(`${bucketLabel(bucket)} · ${formatTokens(bucket.tokens)}`)}"></span>`,
      );
    }
    if (context.autocompact_buffer_tokens > 0) {
      const width = context.autocompact_buffer_pct;
      if (width > 0) {
        filled += width;
        segments.push(
          `<span class="cm-progress-seg" style="width:${width.toFixed(3)}%;background:${"#52525b"}"
            title="${escapeHtml(`Autocompact buffer · ${formatTokens(context.autocompact_buffer_tokens)}`)}"></span>`,
        );
      }
    }
    const remaining = Math.max(0, 100 - filled);
    if (remaining > 0) {
      segments.push(`<span class="cm-progress-seg" style="width:${remaining.toFixed(3)}%;background:${TRACK_COLOR}"></span>`);
    }
    return `
      <div class="cm-progress" role="img" aria-label="上下文占用分布">${segments.join("")}</div>
    `;
  }

  private renderActiveRows(): string {
    const context = this.payload.context;
    const order = [...BUCKET_ORDER];
    const extra = context.buckets
      .filter((bucket) => !order.includes(bucket.key as (typeof BUCKET_ORDER)[number]))
      .map((bucket) => bucket.key);
    const keys = [...order, ...extra];
    const rows = keys
      .map((key) => context.buckets.find((bucket) => bucket.key === key))
      .filter((bucket): bucket is ContextBucket => Boolean(bucket))
      .map((bucket) => this.renderBucketRow(bucket))
      .join("");
    return `<div class="cm-rows">${rows || '<div class="cm-empty">暂无活跃上下文</div>'}</div>`;
  }

  private renderBucketRow(bucket: ContextBucket): string {
    const detailKey = this.detailKeyFor(bucket.key);
    const color = BUCKET_COLOR[bucket.key] ?? FALLBACK_BUCKET_COLOR;
    const tokenTitle = bucket.estimated
      ? `估算值 · ${formatCount(bucket.tokens)} tokens${bucket.count ? ` · ${formatCount(bucket.count)} 项` : ""}`
      : `${formatCount(bucket.tokens)} tokens${bucket.count ? ` · ${formatCount(bucket.count)} 项` : ""}`;
    const tokens = `<span class="cm-row-tokens" title="${escapeHtml(tokenTitle)}">${preciseTokens(bucket.tokens)}</span>`;
    const pct = `<span class="cm-row-pct">${pctText(bucket.pct, 1)}</span>`;
    const name = `<span class="cm-row-name">${escapeHtml(bucketLabel(bucket))}</span>`;
    const label = `<span class="cm-row-label"><span class="cm-swatch" style="--swatch:${color}"></span>${name}</span>`;
    if (detailKey) {
      const open = this.expanded.has(detailKey);
      return `
        <button class="cm-row has-detail" type="button" data-jump-detail="${detailKey}"
          aria-expanded="${open ? "true" : "false"}" title="点击展开或收起明细">
          ${label}${tokens}${pct}
        </button>
      `;
    }
    return `<div class="cm-row">${label}${tokens}${pct}</div>`;
  }

  private detailKeyFor(key: string): DetailKey | null {
    if (key === "mcp_tools") return DETAIL_KEYS.mcp_tools;
    if (key === "skills") return DETAIL_KEYS.skills;
    if (key === "memory_files") return DETAIL_KEYS.memory_files;
    return null;
  }

  private renderSecondaryRows(): string {
    const context = this.payload.context;
    const rows: string[] = [];
    const bufferCount =
      context.deferred.find((item) => item.key.toLowerCase().includes("autocompact"))?.count ?? 0;
    const autocompactDeferred = context.deferred.find((item) => item.key.toLowerCase().includes("autocompact"));
    const ordered: ContextDeferredItem[] = [];
    if (autocompactDeferred) ordered.push(autocompactDeferred);
    for (const item of context.deferred) {
      if (item !== autocompactDeferred) ordered.push(item);
    }
    if (!autocompactDeferred && context.autocompact_buffer_tokens > 0) {
      rows.push(
        this.secondaryRow(
          "Autocompact buffer",
          context.autocompact_buffer_tokens,
          context.autocompact_buffer_pct,
          "#52525b",
          bufferCount,
        ),
      );
    }
    rows.push(
      this.secondaryRow("Free space", context.free_space_tokens, context.free_space_pct, "#3f3f46", 0),
    );
    for (const item of ordered) {
      rows.push(this.secondaryRow(deferredLabel(item), item.tokens, null, "#52525b", item.count, "—"));
    }
    return `<div class="cm-rows is-secondary-block">${rows.join("")}</div>`;
  }

  private secondaryRow(
    label: string,
    tokens: number,
    pct: number | null,
    color: string,
    count: number,
    pctOverride?: "—",
  ): string {
    const pctCell = pctOverride ?? (pct === null ? "—" : pctText(pct, 1));
    const countNote = count > 0 ? ` · ${formatCount(count)} 项` : "";
    return `
      <div class="cm-row is-secondary">
        <span class="cm-row-label">
          <span class="cm-swatch is-muted" style="--swatch:${color}"></span>
          <span class="cm-row-name" title="${escapeHtml(`${label}${countNote}`)}">${escapeHtml(label)}</span>
        </span>
        <span class="cm-row-tokens">${preciseTokens(tokens)}</span>
        <span class="cm-row-pct">${pctCell}</span>
      </div>
    `;
  }

  private renderDisclosures(): string {
    const details = this.payload.context.details;
    return `
      <div class="cm-disclosures">
        ${this.disclosure(
          DETAIL_KEYS.mcp_tools,
          "MCP tools",
          formatCount(details.mcp_tools.total_count),
          this.renderMcpDetails(details.mcp_tools.servers, details.mcp_tools.loaded_count, details.mcp_tools.total_count),
        )}
        ${this.disclosure(
          DETAIL_KEYS.skills,
          "Skills",
          formatCount(details.skills.total_count),
          this.renderSkillDetails(details.skills.items, details.skills.loaded_count, details.skills.total_count),
        )}
        ${this.disclosure(
          DETAIL_KEYS.memory_files,
          "Rules & Memory",
          formatCount(details.memory_files.total_count),
          this.renderMemoryDetails(details.memory_files.items),
        )}
      </div>
    `;
  }

  private disclosure(key: DetailKey, label: string, count: string, body: string): string {
    const open = this.expanded.has(key);
    return `
      <div class="cm-disclosure">
        <button class="cm-disclosure-toggle" type="button" data-toggle-detail="${key}"
          aria-expanded="${open ? "true" : "false"}" data-focus-key="detail-${key}">
          <span class="cm-caret${open ? " is-open" : ""}" aria-hidden="true">›</span>
          <span class="cm-disclosure-label">${escapeHtml(label)}</span>
          <span class="cm-disclosure-count">${count}</span>
        </button>
        ${open ? `<div class="cm-disclosure-body" id="cm-detail-${key}">${body}</div>` : ""}
      </div>
    `;
  }

  private renderMcpDetails(servers: McpServerDetail[], loadedCount: number, totalCount: number): string {
    if (!servers.length) {
      return `<div class="cm-detail-empty">没有已接入的 MCP server</div>`;
    }
    const flatRows: Array<{ label: string; tokens: number; loaded: boolean }> = [];
    for (const server of servers) {
      if (server.tools.length) {
        for (const tool of server.tools) {
          flatRows.push({
            label: `${server.server} · ${tool.name}`,
            tokens: tool.tokens,
            loaded: tool.loaded,
          });
        }
      } else {
        flatRows.push({
          label: `${server.server} (${formatCount(server.loaded_tools)}/${formatCount(server.total_tools)})`,
          tokens: server.loaded_tokens + server.deferred_tokens,
          loaded: server.loaded_tools > 0,
        });
      }
    }
    flatRows.sort((a, b) => Number(b.loaded) - Number(a.loaded) || a.label.localeCompare(b.label));
    return `
      <div class="cm-cc-list" data-scroll-key="mcp-flat-list">
        ${flatRows
          .map(
            (item) => `
          <div class="cm-cc-list-row${item.loaded ? " is-loaded" : ""}" title="${escapeHtml(
            `${item.label} · ${item.loaded ? "已加载" : "延迟加载"} · ${formatCount(item.tokens)} tokens`,
          )}">
            <span class="cm-cc-list-name">${escapeHtml(item.label)}</span>
            <span class="cm-cc-list-val">${formatCount(item.tokens)}</span>
          </div>
        `,
          )
          .join("")}
      </div>
      <div class="cm-cc-list-foot">已加载 ${formatCount(loadedCount)} / 共 ${formatCount(totalCount)} tools</div>
    `;
  }

  private renderSkillDetails(items: SkillDetail[], loadedCount: number, totalCount: number): string {
    if (!items.length) {
      return `<div class="cm-detail-empty">未挂载任何 skill</div>`;
    }
    const ordered = [...items].sort((a, b) => Number(b.loaded) - Number(a.loaded) || a.name.localeCompare(b.name));
    return `
      <div class="cm-cc-list" data-scroll-key="skills-flat-list">
        ${ordered
          .map(
            (skill) => `
          <div class="cm-cc-list-row${skill.loaded ? " is-loaded" : ""}" title="${escapeHtml(skill.source || skill.name)}">
            <span class="cm-cc-list-name">${escapeHtml(skill.name)}</span>
            <span class="cm-cc-list-val">${skill.loaded ? formatCount(skill.tokens) : "catalog"}</span>
          </div>
        `,
          )
          .join("")}
      </div>
      <div class="cm-cc-list-foot">已加载 ${formatCount(loadedCount)} / 目录 ${formatCount(totalCount)}</div>
    `;
  }

  private renderMemoryDetails(items: MemoryFileDetail[]): string {
    if (!items.length) {
      return `<div class="cm-detail-empty">没有加载规则或记忆文件</div>`;
    }
    return `
      <div class="cm-cc-list">
        ${items
          .map(
            (file) => `
          <div class="cm-cc-list-row is-loaded" title="${escapeHtml(`${file.name}${file.kind ? ` (${file.kind})` : ""}`)}">
            <span class="cm-cc-list-name">${escapeHtml(file.name)}</span>
            <span class="cm-cc-list-val">${formatCount(file.tokens)}</span>
          </div>
        `,
          )
          .join("")}
      </div>
    `;
  }

  private renderRecentStrip(): string {
    const turns = this.modelTurns().slice(-4);
    if (!turns.length) return "";
    const header = `
      <div class="cm-recent-cols" aria-hidden="true">
        <span>轮次</span><span>命中</span><span></span><span>命中 / 净新增</span>
      </div>
    `;
    const rows = turns
      .map((turn) => {
        const tone = hitTone(turn.cache_hit_rate);
        const pill = `cm-cache-pill${tone === "good" ? "" : ` is-${tone}`}`;
        return `
          <div class="cm-recent-row">
            <span class="cm-recent-turn">Turn ${turn.turn_number || turn.step_index}</span>
            <span class="${pill}">${formatPercent(turn.cache_hit_rate, 0)}</span>
            <span class="cm-mini-bar"><span class="cm-mini-bar-fill is-${tone}" style="width:${clampPercent(
              turn.cache_hit_rate * 100,
            )}%"></span></span>
            <span class="cm-recent-tokens">${formatTokens(turn.cache_read_tokens)} / ${formatTokens(
              netNewTokens(turn),
            )}</span>
          </div>
        `;
      })
      .join("");
    return `
      <div class="cm-recent">
        <div class="cm-recent-head">
          <span class="cm-section-title">最近几轮缓存命中</span>
          <button class="cm-link-btn" type="button" data-goto-tab="cache">查看全部 →</button>
        </div>
        <div class="cm-recent-list">${header}${rows}</div>
      </div>
    `;
  }

  /* ---------------- cache section ---------------- */

  private renderCacheSection(): string {
    if (this.embedded && !this.usageOpen) return "";
    const summary = this.payload.context.turn_summary;
    const turns = this.scopedTurns();
    const active = this.scope === "active";
    const coldStarts = active ? summary.active_cold_starts : summary.all_cold_starts;
    const scopedColdTokens = active
      ? turns
          .filter((turn) => turn.kind === "turn" && turn.is_cold_start)
          .reduce((sum, turn) => sum + (turn.total_prompt_tokens || turn.input_tokens), 0)
      : summary.all_cold_start_tokens;
    const body = `
        <div class="cm-summary-strip">
          ${this.summaryCell(`${active ? "当前窗口" : "全部历史"}平均命中`, pctText((active ? summary.active_avg_cache_hit_rate : summary.all_avg_cache_hit_rate) * 100), active ? summary.active_avg_cache_hit_rate : summary.all_avg_cache_hit_rate)}
          ${this.summaryCell("最新一轮命中", pctText(summary.latest_cache_hit_rate * 100), summary.latest_cache_hit_rate)}
          ${this.summaryCell("冷启动次数", formatCount(coldStarts), null)}
          ${this.summaryCell("冷启动浪费", formatTokens(scopedColdTokens), null)}
        </div>
        <div class="cm-scope-row">
          ${this.scopeToggle()}
          ${this.orderToggle()}
          <span class="cm-scope-caption">${active ? "压缩后窗口" : "全部历史"} · ${formatCount(turns.length)} 步</span>
        </div>
        ${this.renderTurnVisual(turns)}
        <div class="cm-turn-table" data-scroll-key="turn-table">
          ${this.renderTurnList(turns)}
        </div>`;
    if (this.embedded) {
      return `
        <section class="cm-section cm-right-section" data-section="cache" aria-label="每轮缓存命中">
          <button class="cm-disclosure-toggle cm-sub-toggle" type="button" data-toggle-cache aria-expanded="${this.cacheOpen ? "true" : "false"}">
            <span class="cm-caret${this.cacheOpen ? " is-open" : ""}" aria-hidden="true">›</span>
            <span class="cm-disclosure-label">逐轮缓存命中明细</span>
            <span class="cm-disclosure-count">${formatCount(this.modelTurns().length)} 轮 · ${this.payload.context.compaction_count} 次压缩</span>
          </button>
          ${this.cacheOpen ? body : ""}
        </section>`;
    }
    return `
      <section class="cm-section cm-right-section" data-section="cache" aria-label="每轮缓存命中">
        <div class="cm-section-head">
          <span class="cm-section-title">每轮缓存命中明细</span>
          <span class="cm-section-note">${formatCount(this.modelTurns().length)} 轮 · ${
            this.payload.context.compaction_count
          } 次压缩</span>
        </div>
        ${body}
      </section>
    `;
  }

  private summaryCell(label: string, value: string, rate: number | null): string {
    const tone = rate === null ? "" : rate >= 0.8 ? " cm-tone-good" : rate >= 0.4 ? " cm-tone-warn" : " cm-tone-bad";
    return `
      <div class="cm-summary-cell">
        <span class="cm-summary-label">${escapeHtml(label)}</span>
        <span class="cm-summary-value${tone}">${escapeHtml(value)}</span>
      </div>
    `;
  }

  private scopeToggle(): string {
    const button = (scope: CacheScope, label: string): string => `
      <button class="cm-seg-btn${this.scope === scope ? " is-active" : ""}" type="button"
        data-scope="${scope}" aria-pressed="${this.scope === scope ? "true" : "false"}">${label}</button>
    `;
    return `<div class="cm-seg" role="group" aria-label="缓存统计范围">${button("active", "当前窗口")}${button(
      "all",
      "全部历史",
    )}</div>`;
  }

  private orderToggle(): string {
    const button = (order: CacheOrder, label: string): string => `
      <button class="cm-seg-btn${this.order === order ? " is-active" : ""}" type="button"
        data-order="${order}" aria-pressed="${this.order === order ? "true" : "false"}">${label}</button>
    `;
    return `<div class="cm-seg" role="group" aria-label="轮次排序">${button("newest", "最新优先")}${button(
      "chrono",
      "时间顺序",
    )}</div>`;
  }

  private renderTurnVisual(turns: TurnCacheItem[]): string {
    const modelTurns = turns.filter((turn) => turn.kind === "turn");
    if (!modelTurns.length) return "";
    const shown = modelTurns.slice(-40);
    const columns = shown
      .map((turn) => {
        const tone = hitTone(turn.cache_hit_rate);
        return `
          <span class="cm-hitcol${turn.is_cold_start ? " is-cold" : ""}"
            title="${escapeHtml(
              `Turn ${turn.turn_number || turn.step_index} · ${formatPercent(turn.cache_hit_rate, 1)}${
                turn.is_cold_start ? " · ⚡ 冷启动" : ""
              }`,
            )}">
            <span class="cm-hitcol-fill is-${tone}" style="height:${Math.max(
              3,
              clampPercent(turn.cache_hit_rate * 100),
            )}%"></span>
          </span>
        `;
      })
      .join("");
    return `
      <div class="cm-hitcols" role="img" aria-label="每轮缓存命中率条形图">${columns}</div>
      <div class="cm-hitcols-axis"><span>更早</span><span>更近</span></div>
    `;
  }

  private renderTurnList(turns: TurnCacheItem[]): string {
    if (!turns.length) {
      return `<div class="cm-empty">该范围内还没有轮次记录</div>`;
    }
    const ordered = this.order === "chrono" ? turns : [...turns].reverse();
    return `<div class="cm-turn-list">${ordered.map((turn) => this.renderTurn(turn)).join("")}</div>`;
  }

  private renderTurn(turn: TurnCacheItem): string {
    if (turn.kind === "checkpoint") {
      const label = turn.label || "上下文压缩检查点";
      return `<div class="cm-checkpoint">✂️ ${escapeHtml(label)} · ${clockOf(turn.created_at)}</div>`;
    }
    const tone = hitTone(turn.cache_hit_rate);
    return `
      <article class="cm-turn">
        <div class="cm-turn-head">
          <span class="cm-turn-id">#${turn.turn_number || turn.step_index}</span>
          <span class="cm-turn-time">${clockOf(turn.created_at)}</span>
          <span class="${tierClass(turn.model_tier)}">${MODEL_TIER_LABEL[turn.model_tier]}</span>
          ${
            turn.label
              ? `<span class="cm-turn-label" title="${escapeHtml(turn.label)}">${escapeHtml(turn.label)}</span>`
              : ""
          }
        </div>
        <span class="cm-turn-hit is-${tone}">${formatPercent(turn.cache_hit_rate, 1)}</span>
        <span class="cm-turn-bar"><span class="cm-turn-bar-fill is-${tone}" style="width:${clampPercent(
          turn.cache_hit_rate * 100,
        )}%"></span></span>
        <div class="cm-turn-meta">
          <span>缓存命中 ${formatTokens(turn.cache_read_tokens)}</span>
          <span class="cm-dot-sep" aria-hidden="true"></span>
          <span>净新增 ${formatTokens(netNewTokens(turn))}</span>
          <span class="cm-dot-sep" aria-hidden="true"></span>
          <span>输出 ${formatTokens(turn.output_tokens)}</span>
          ${turn.is_cold_start ? '<span class="cm-cold-tag">⚡ 冷启动</span>' : ""}
        </div>
      </article>
    `;
  }

  /* ---------------- usage section ---------------- */

  private effectiveTrendMode(): "timeline" | "heatmap" {
    if (this.trendMode !== "auto") return this.trendMode;
    return this.window === "7d" || this.window === "all" ? "heatmap" : "timeline";
  }

  private renderRatioCard(spec: {
    title: string;
    badge?: string;
    badgeTone?: "good" | "warn" | "bad" | "neutral";
    totalTokens: number;
    subtitle: string;
    segments: Array<{ key: string; label: string; tokens: number; color: string; hint?: string }>;
    footerHtml?: string;
    emptyText?: string;
  }): string {
    const total = Math.max(0, spec.totalTokens);
    const barSegs =
      total > 0
        ? spec.segments
            .filter((seg) => seg.tokens > 0)
            .map((seg) => {
              const pct = (seg.tokens / total) * 100;
              return `<span class="cm-progress-seg" style="width:${pct.toFixed(3)}%;background:${seg.color}"
                title="${escapeHtml(`${seg.label} · ${formatTokens(seg.tokens)} (${pct.toFixed(1)}%)`)}"></span>`;
            })
            .join("")
        : `<span class="cm-progress-seg" style="width:100%;background:${TRACK_COLOR}"></span>`;

    const rowsHtml =
      total > 0
        ? spec.segments
            .filter((seg) => seg.tokens > 0)
            .map((seg) => {
              const pct = (seg.tokens / total) * 100;
              return `
                <div class="cm-ratio-row" title="${escapeHtml(seg.hint || `${seg.label} · ${formatCount(seg.tokens)} tokens`)}">
                  <span class="cm-ratio-label">
                    <span class="cm-swatch" style="--swatch:${seg.color}"></span>
                    <span class="cm-ratio-name">${escapeHtml(seg.label)}</span>
                    ${seg.hint ? `<span class="cm-ratio-note">${escapeHtml(seg.hint)}</span>` : ""}
                  </span>
                  <span class="cm-ratio-val">${preciseTokens(seg.tokens)}</span>
                  <span class="cm-ratio-pct">${pctText(pct, 1)}</span>
                </div>`;
            })
            .join("")
        : `<div class="cm-ratio-empty">${escapeHtml(spec.emptyText || "本窗口暂无记录")}</div>`;

    const badgeCls =
      spec.badgeTone && spec.badgeTone !== "neutral" ? `cm-ov-badge is-${spec.badgeTone}` : "cm-ov-badge";
    return `
      <div class="cm-overview-block">
        <div class="cm-ov-head">
          <span class="cm-ov-title-group">
            <span class="cm-ov-title">${escapeHtml(spec.title)}</span>
            ${spec.badge ? `<span class="${badgeCls}">${escapeHtml(spec.badge)}</span>` : ""}
          </span>
          <span class="cm-ov-total">
            <strong>${preciseTokens(total)}</strong>
            ${spec.subtitle ? `<span class="cm-ov-sub">${escapeHtml(spec.subtitle)}</span>` : ""}
          </span>
        </div>
        <div class="cm-progress cm-ov-bar" role="img" aria-label="${escapeHtml(spec.title)} 占比分布">${barSegs}</div>
        <div class="cm-ratio-rows">${rowsHtml}</div>
        ${spec.footerHtml || ""}
      </div>
    `;
  }

  private renderEngineOverviews(): string {
    const { gemini, executors } = this.payload.usage;
    const avgRate = gemini.cache_hit_rate;
    const hitToneVal: "good" | "warn" | "bad" = avgRate >= 0.8 ? "good" : avgRate >= 0.4 ? "warn" : "bad";
    const coldTokens = Math.min(gemini.uncached_input_tokens, gemini.cold_start_tokens);
    const normalUncached = Math.max(0, gemini.uncached_input_tokens - coldTokens);
    const geminiTotal = gemini.cached_input_tokens + gemini.uncached_input_tokens + gemini.output_tokens || gemini.total_tokens;

    const geminiCard = this.renderRatioCard({
      title: "Gemini 主脑",
      badge: `${formatPercent(avgRate, 0)} 命中`,
      badgeTone: geminiTotal > 0 ? hitToneVal : "neutral",
      totalTokens: geminiTotal,
      subtitle: gemini.calls > 0 ? `${formatCount(gemini.calls)} 次 · 净新 ${preciseTokens(gemini.uncached_input_tokens + gemini.output_tokens)}` : "",
      emptyText: "本窗口暂无主脑调用",
      segments: [
        { key: "cached", label: "缓存命中", tokens: gemini.cached_input_tokens, color: "#71717a", hint: "前缀复用" },
        { key: "fresh", label: "常规新输入", tokens: normalUncached, color: "#3b82f6" },
        {
          key: "cold",
          label: "冷启动重灌",
          tokens: coldTokens,
          color: "#f59e0b",
          hint: gemini.cold_start_count ? `${formatCount(gemini.cold_start_count)} 次` : undefined,
        },
        { key: "output", label: "模型输出", tokens: gemini.output_tokens, color: "#10b981" },
      ],
    });

    const execTotal =
      executors.cached_input_tokens + executors.uncached_input_tokens + executors.cache_creation_tokens + executors.output_tokens ||
      executors.offloaded_total_tokens;
    const execHitTone: "good" | "warn" | "bad" | "neutral" =
      executors.total_jobs === 0 ? "neutral" : executors.cache_hit_rate >= 0.8 ? "good" : executors.cache_hit_rate >= 0.4 ? "warn" : "bad";
    const execFooter = executors.by_executor.length
      ? `<div class="cm-exec-chips">${executors.by_executor
          .map(
            (row) => `
          <span class="cm-exec-chip" title="${escapeHtml(
            `${executorBadge(row.executor)}: 输入 ${formatTokens(row.input_tokens)} · 缓存 ${formatTokens(row.cached_input_tokens)} · 输出 ${formatTokens(row.output_tokens)}`,
          )}">
            <strong>${escapeHtml(executorBadge(row.executor))}</strong>
            <span>${formatCount(row.jobs)} 任务 · ${preciseTokens(row.total_tokens)} · 命中 ${formatPercent(row.cache_hit_rate, 0)}${
              row.cost_usd > 0 ? ` · ${formatCost(row.cost_usd)}` : ""
            }</span>
          </span>`,
          )
          .join("")}</div>`
      : "";

    const execCard = this.renderRatioCard({
      title: "子 Agent 分流",
      badge: executors.total_jobs > 0 ? `${formatCount(executors.total_jobs)} 任务 · ${formatPercent(executors.cache_hit_rate, 0)} 命中` : "未使用",
      badgeTone: execHitTone,
      totalTokens: execTotal,
      subtitle: executors.total_jobs > 0 ? (executors.cost_usd > 0 ? formatCost(executors.cost_usd) : "CLI 额度") : "",
      emptyText: "本窗口未使用 DSH / Claude / Codex 子 Agent",
      segments: [
        { key: "cached", label: "缓存命中", tokens: executors.cached_input_tokens, color: "#71717a" },
        { key: "uncached", label: "新输入", tokens: executors.uncached_input_tokens, color: "#8b5cf6" },
        { key: "creation", label: "缓存写入", tokens: executors.cache_creation_tokens, color: "#38bdf8" },
        { key: "output", label: "模型输出", tokens: executors.output_tokens, color: "#10b981" },
      ],
      footerHtml: execFooter,
    });

    return `<div class="cm-overviews">${geminiCard}${execCard}</div>`;
  }

  private renderUsageSection(): string {
    // The Cockpit stays focused on task execution: the "额度去向" allocation
    // card is a standalone-dashboard surface, not part of the embedded cockpit.
    if (this.embedded && !USAGE_ALLOCATION_IN_EMBEDDED_COCKPIT) return "";
    const usage = this.payload.usage;
    const gemini = usage.gemini;
    const executors = usage.executors;
    const avgRate = gemini.cache_hit_rate;
    const windowLabel = this.payload.window_label || WINDOW_PILL_LABEL[this.window];
    const geminiNet = gemini.uncached_input_tokens + gemini.output_tokens;
    const coldBadge =
      gemini.cold_start_count > 0
        ? `<span class="cm-cold-pill" title="${escapeHtml(`本窗口触发 ${formatCount(gemini.cold_start_count)} 次冷启动 · 重灌 ${preciseTokens(gemini.cold_start_tokens)}`)}">⚡${formatCount(gemini.cold_start_count)}</span>`
        : "";
    const briefText =
      executors.total_jobs > 0
        ? `主脑 ${preciseTokens(geminiNet)} · 分流 ${preciseTokens(executors.offloaded_total_tokens)}`
        : `主脑 ${preciseTokens(geminiNet)} · 命中 ${formatPercent(avgRate, 0)}`;

    const body = `
        <div class="cm-usage-controls">
          ${this.isNarrow || this.embedded ? this.renderWindowPillsInline() : ""}
          ${
            this.switching
              ? `<span class="cm-switching-pill" aria-live="polite">更新中…</span>`
              : this.payload.window_label
                ? `<span class="cm-caption" data-window-label>${escapeHtml(this.payload.window_label)}${
                    this.payload.window_start_iso ? ` · ${clockOf(this.payload.window_start_iso)} 起` : ""
                  }</span>`
                : ""
          }
        </div>
        ${this.renderEngineOverviews()}
        ${this.renderTrendSection()}
        ${this.renderModelSplit()}
        ${this.renderLeaderboard()}`;

    if (this.embedded) {
      return `
        <section class="cm-section cm-usage-drawer" data-section="usage" aria-label="额度去向与明细">
          <div class="cm-usage-drawer-head">
            <button class="cm-disclosure-toggle cm-usage-toggle" type="button" data-toggle-usage aria-expanded="${this.usageOpen ? "true" : "false"}">
              <span class="cm-caret${this.usageOpen ? " is-open" : ""}" aria-hidden="true">›</span>
              <span class="cm-disclosure-label">额度去向</span>
              <span class="cm-usage-brief">${escapeHtml(briefText)}${coldBadge}</span>
            </button>
            <button class="cm-icon-btn${this.settingsOpen ? " is-active" : ""}" type="button" data-toggle-settings
              aria-label="监控设置" aria-expanded="${this.settingsOpen ? "true" : "false"}"
              title="监控设置" data-focus-key="settings">${iconGear()}</button>
          </div>
          ${this.usageOpen ? `<div class="cm-usage-drawer-body">${body}</div>` : ""}
        </section>`;
    }

    return `
      <section class="cm-section cm-right-section" data-section="usage" aria-label="额度去向统计">
        <div class="cm-section-head">
          <span class="cm-section-title">额度去向</span>
          <span class="cm-section-note">${escapeHtml(windowLabel)}${
            this.isNarrow ? "" : ` · ${formatCount(gemini.calls)} 次主脑 · ${formatCount(executors.total_jobs)} 子任务`
          }</span>
        </div>
        ${body}
      </section>
    `;
  }

  private renderWindowPillsInline(): string {
    const pills = USAGE_WINDOWS.map(
      (window) => `
        <button class="cm-window-pill${window === this.window ? " is-active" : ""}" type="button"
          data-window="${window}" aria-pressed="${window === this.window ? "true" : "false"}">${WINDOW_PILL_LABEL[window]}</button>
      `,
    ).join("");
    return `<div class="cm-window-pills" role="group" aria-label="统计窗口" style="display:flex">${pills}</div>`;
  }

  private renderTrendSection(): string {
    const mode = this.effectiveTrendMode();
    return `
      <div class="cm-trend-block">
        <div class="cm-section-head">
          <span class="cm-section-title">用量趋势</span>
          <div class="cm-seg" role="group" aria-label="趋势视图切换">
            <button class="cm-seg-btn${mode === "timeline" ? " is-active" : ""}" type="button"
              data-trend-mode="timeline" aria-pressed="${mode === "timeline" ? "true" : "false"}">时段柱图</button>
            <button class="cm-seg-btn${mode === "heatmap" ? " is-active" : ""}" type="button"
              data-trend-mode="heatmap" aria-pressed="${mode === "heatmap" ? "true" : "false"}">日历热图</button>
          </div>
        </div>
        ${mode === "heatmap" ? this.renderCalendarHeatmap() : this.renderTimeline()}
      </div>
    `;
  }

  private renderCalendarHeatmap(): string {
    const cells: DailyCalendarCell[] = this.payload.usage.gemini.daily;
    if (!cells.length) {
      return `<div class="cm-empty">暂无按日历史记录</div>`;
    }
    const ordered = cells.slice(-35);
    const leadingEmpty = ordered[0] ? ordered[0].weekday : 0;
    const netOf = (cell: DailyCalendarCell): number =>
      cell.uncached_input_tokens + cell.output_tokens + cell.executor_uncached_tokens;
    const nonZero = ordered.map(netOf).filter((v) => v > 0);
    const maxNet = nonZero.length ? Math.max(...nonZero) : 0;

    const levelFor = (cell: DailyCalendarCell): number => {
      const val = netOf(cell);
      if (val <= 0 || maxNet <= 0) return 0;
      const ratio = val / maxNet;
      if (ratio >= 0.75) return 4;
      if (ratio >= 0.45) return 3;
      if (ratio >= 0.18) return 2;
      return 1;
    };

    const todayKey = ordered[ordered.length - 1]?.date_key ?? "";
    const blanks = Array.from({ length: leadingEmpty }, () => `<span class="cm-hm-cell is-pad" aria-hidden="true"></span>`).join("");
    const daySquares = ordered
      .map((cell) => {
        const lv = levelFor(cell);
        const dayNum = Number(cell.date_key.split("-")[2] || 0) || "";
        const net = netOf(cell);
        const weekdayName = WEEKDAY_LABEL[cell.weekday] ?? "";
        const tipLines = [
          `${cell.date_key} (${weekdayName})`,
          `主脑净新 ${formatTokens(cell.uncached_input_tokens + cell.output_tokens)}`,
          `缓存命中 ${formatTokens(cell.cached_input_tokens)}`,
          `冷启动 ${formatCount(cell.cold_start_count)} 次 (${formatTokens(cell.cold_start_tokens)})`,
        ];
        if (cell.executor_tokens > 0) {
          tipLines.push(`子Agent分流 ${formatTokens(cell.executor_tokens)}`);
        }
        const coldDot = cell.cold_start_count >= 3 ? `<span class="cm-hm-cold" aria-hidden="true"></span>` : "";
        const isToday = cell.date_key === todayKey;
        return `
          <button class="cm-hm-cell is-lv${lv}${isToday ? " is-today" : ""}" type="button"
            data-tip="${escapeHtml(tipLines.join("\n"))}"
            aria-label="${escapeHtml(`${cell.label} 净新 ${preciseTokens(net)}`)}">
            <span class="cm-hm-num">${dayNum}</span>${coldDot}
          </button>`;
      })
      .join("");

    const rangeLabel = ordered.length
      ? `${ordered[0].label} — ${ordered[ordered.length - 1].label}`
      : "";

    return `
      <div class="cm-chart-wrap cm-hm-wrap" data-chart>
        <div class="cm-hm-weekdays" aria-hidden="true">
          <span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span>
        </div>
        <div class="cm-hm-grid" role="grid" aria-label="近 35 天每日消耗日历热力图">
          ${blanks}${daySquares}
        </div>
        <div class="cm-tooltip" data-chart-tip role="status"></div>
        <div class="cm-hm-foot">
          <span class="cm-hm-range">${escapeHtml(rangeLabel)} · 共 35 天</span>
          <span class="cm-hm-scale">
            <span>少</span>
            <i class="cm-hm-dot is-lv0"></i>
            <i class="cm-hm-dot is-lv1"></i>
            <i class="cm-hm-dot is-lv2"></i>
            <i class="cm-hm-dot is-lv3"></i>
            <i class="cm-hm-dot is-lv4"></i>
            <span>多</span>
            <span class="cm-hm-cold-legend"><i class="cm-hm-cold"></i>冷启动多</span>
          </span>
        </div>
      </div>
    `;
  }

  private renderTimeline(): string {
    const buckets = this.payload.usage.gemini.timeline;
    if (!buckets.length) {
      return `<div class="cm-empty">该窗口暂无调用记录</div>`;
    }
    const shown = buckets.slice(-48);
    const totals = shown.map(
      (bucket) => bucket.cached_input_tokens + bucket.uncached_input_tokens + bucket.output_tokens,
    );
    const max = Math.max(1, ...totals);
    const width = 600;
    const height = 112;
    const top = 6;
    const usable = height - top;
    const slot = width / shown.length;
    const barWidth = Math.max(1.5, Math.min(14, slot * 0.64));
    const bars = shown
      .map((bucket, index) => {
        const cached = (bucket.cached_input_tokens / max) * usable;
        const uncached = (bucket.uncached_input_tokens / max) * usable;
        const output = (bucket.output_tokens / max) * usable;
        const cold = (bucket.cold_start_tokens / max) * usable;
        const x = index * slot + (slot - barWidth) / 2;
        const tip = [
          bucket.label,
          `缓存命中 ${formatTokens(bucket.cached_input_tokens)}`,
          `净新增 ${formatTokens(bucket.uncached_input_tokens)}`,
          `输出 ${formatTokens(bucket.output_tokens)}`,
          `冷启动 ${formatTokens(bucket.cold_start_tokens)}`,
          `${formatCount(bucket.calls)} 次调用`,
        ].join("\n");
        let yCursor = height;
        const segments: string[] = [];
        const pushSegment = (value: number, color: string) => {
          if (value <= 0) return;
          const y = yCursor - value;
          segments.push(
            `<rect class="cm-chart-bar" x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${barWidth.toFixed(
              2,
            )}" height="${value.toFixed(2)}" rx="1" fill="${color}"/>`,
          );
          yCursor = y;
        };
        pushSegment(uncached, "#3b82f6");
        pushSegment(cached, "#71717a");
        pushSegment(output, "#10b981");
        if (cold > 0) {
          segments.push(
            `<rect class="cm-chart-bar" x="${x.toFixed(2)}" y="${(height - cold).toFixed(2)}" width="${barWidth.toFixed(
              2,
            )}" height="2" rx="1" fill="#f59e0b"/>`,
          );
        }
        return `
          <g class="cm-chart-bar-group" data-tip="${escapeHtml(tip)}">
            ${segments.join("")}
            <rect x="${(index * slot).toFixed(2)}" y="0" width="${slot.toFixed(2)}" height="${height}" fill="transparent"/>
          </g>
        `;
      })
      .join("");
    const axisLabels = shown.length
      ? [shown[0]?.label ?? "", shown[Math.floor(shown.length / 2)]?.label ?? "", shown[shown.length - 1]?.label ?? ""]
      : [];
    return `
      <div class="cm-chart-wrap" data-chart>
        <svg class="cm-chart-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none"
          role="img" aria-label="Gemini 消耗时间线">${bars}</svg>
        <div class="cm-tooltip" data-chart-tip role="status"></div>
        <div class="cm-chart-axis">${axisLabels
          .map((label) => `<span>${escapeHtml(label)}</span>`)
          .join("")}</div>
        <div class="cm-chart-legend">
          <span class="cm-chart-legend-item"><span class="cm-chart-swatch" style="background:#71717a"></span>缓存命中</span>
          <span class="cm-chart-legend-item"><span class="cm-chart-swatch" style="background:#3b82f6"></span>净新增</span>
          <span class="cm-chart-legend-item"><span class="cm-chart-swatch" style="background:#10b981"></span>输出</span>
          <span class="cm-chart-legend-item"><span class="cm-chart-swatch" style="background:#f59e0b"></span>冷启动</span>
          <span class="cm-chart-avg">峰值 ${formatTokens(max)}</span>
        </div>
      </div>
    `;
  }

  private renderModelSplit(): string {
    interface UnifiedModelRow {
      model: string;
      tag: string;
      tagClass: string;
      calls: number;
      callUnit: string;
      cached: number;
      uncached: number;
      output: number;
      total: number;
      hitRate: number;
      costUsd: number;
    }
    const items: UnifiedModelRow[] = [];
    for (const row of this.payload.usage.gemini.by_model) {
      const total = row.cached_input_tokens + row.uncached_input_tokens + row.output_tokens;
      items.push({
        model: row.model || MODEL_TIER_LABEL[row.tier],
        tag: row.tier !== "other" ? MODEL_TIER_LABEL[row.tier] : "Gemini",
        tagClass: `cm-tier is-${row.tier}`,
        calls: row.calls,
        callUnit: "×",
        cached: row.cached_input_tokens,
        uncached: row.uncached_input_tokens,
        output: row.output_tokens,
        total,
        hitRate: row.cache_hit_rate,
        costUsd: 0,
      });
    }
    const execModels: ExecutorModelUsageRow[] = this.payload.usage.executors.by_model;
    for (const row of execModels) {
      const total = row.total_tokens || row.cached_input_tokens + row.uncached_input_tokens + row.output_tokens;
      items.push({
        model: row.model,
        tag: row.executor,
        tagClass: "cm-tier is-exec",
        calls: row.jobs,
        callUnit: " jobs",
        cached: row.cached_input_tokens,
        uncached: row.uncached_input_tokens + row.cache_creation_tokens,
        output: row.output_tokens,
        total,
        hitRate: row.cache_hit_rate,
        costUsd: row.cost_usd,
      });
    }
    if (!items.length) return "";
    items.sort((a, b) => b.total - a.total);
    const max = Math.max(1, ...items.map((item) => item.total));

    const body = items
      .map((item) => {
        const cachedPct = (item.cached / max) * 100;
        const uncachedPct = (item.uncached / max) * 100;
        const outputPct = (item.output / max) * 100;
        const tip = [
          `${item.model} (${item.tag})`,
          `缓存命中 ${formatTokens(item.cached)}`,
          `新输入 ${formatTokens(item.uncached)}`,
          `输出 ${formatTokens(item.output)}`,
          `命中率 ${formatPercent(item.hitRate, 1)}`,
          item.costUsd > 0 ? `估算费用 ${formatCost(item.costUsd)}` : "",
        ]
          .filter(Boolean)
          .join(" · ");
        return `
          <div class="cm-model-row" title="${escapeHtml(tip)}">
            <span class="cm-model-id">
              <span class="cm-model-name-text mono">${escapeHtml(item.model)}</span>
              <span class="${item.tagClass}">${escapeHtml(item.tag)}</span>
            </span>
            <span class="cm-split-bar" role="img" aria-label="${escapeHtml(tip)}">
              <span class="cm-split-cached" style="width:${cachedPct}%"></span>
              <span class="cm-split-uncached" style="width:${uncachedPct}%"></span>
              <span class="cm-split-output" style="width:${outputPct}%"></span>
            </span>
            <span class="cm-model-meta"><strong>${formatPercent(item.hitRate, 0)}</strong> · ${preciseTokens(
              item.total,
            )} · ${formatCount(item.calls)}${item.callUnit}</span>
          </div>
        `;
      })
      .join("");
    return `
      <hr class="cm-divider">
      <div class="cm-section-head">
        <span class="cm-section-title">按模型分布</span>
        <span class="cm-section-note">具体模型 · 灰缓存 / 蓝输入 / 绿输出</span>
      </div>
      <div class="cm-model-list">${body}</div>
    `;
  }

  private renderLeaderboard(): string {
    const rows = this.payload.usage.gemini.by_conversation.slice(0, 5);
    if (!rows.length) return "";
    const totalWindowNet = Math.max(
      1,
      this.payload.usage.gemini.uncached_input_tokens + this.payload.usage.gemini.output_tokens,
    );
    const body = rows
      .map((row, index) => {
        const selected = row.conversation_id === this.activeId;
        const net = row.uncached_input_tokens + row.output_tokens;
        const sharePct = Math.min(100, Math.round((net / totalWindowNet) * 100));
        const total = row.uncached_input_tokens + row.cached_input_tokens + row.output_tokens;
        return `
          <button class="cm-board-row" type="button" data-inspect-conversation="${escapeHtml(row.conversation_id)}"
            title="点击切到该对话查 Context · 净新 ${formatTokens(net)} (占本窗 ${sharePct}%) / 总量 ${formatTokens(total)}"${selected ? ' style="background:var(--cm-selected)"' : ""}>
            <span class="cm-board-rank">${index + 1}</span>
            <span class="cm-board-main">
              <span class="cm-board-title">${escapeHtml(row.title)}</span>
              <span class="cm-board-meta">${escapeHtml(
                [row.project_name, `占本窗 ${sharePct}%`, `${formatCount(row.calls)} 次`, `命中 ${formatPercent(row.cache_hit_rate, 0)}`]
                  .filter(Boolean)
                  .join(" · "),
              )}</span>
            </span>
            <span class="cm-board-tokens">${preciseTokens(net)}
              <small>${row.cold_start_count ? `⚡${formatCount(row.cold_start_count)}` : " "}</small>
            </span>
          </button>
        `;
      })
      .join("");
    return `
      <hr class="cm-divider">
      <div class="cm-section-head">
        <span class="cm-section-title">最耗额度对话 Top 5</span>
        <span class="cm-section-note">净新消耗占比 · 点击直达 Context</span>
      </div>
      <div class="cm-board">${body}</div>
    `;
  }

  /** Smooth-scroll to a telemetry section (used by the "查看全部" link). */
  private scrollToSection(panel: string): void {
    const selector =
      panel === "cache"
        ? '[data-cm-slot="cache"]'
        : panel === "usage"
          ? '[data-cm-slot="usage"]'
          : '[data-cm-slot="context"]';
    this.root.querySelector<HTMLElement>(selector)?.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  /* ---------------- interaction ---------------- */

  private bindEvents(): void {
    this.root.addEventListener("click", (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      const within = (selector: string): HTMLElement | null => target.closest<HTMLElement>(selector);

      if (within("[data-toggle-conv]")) {
        this.convOpen = !this.convOpen;
        this.renderSections();
        return;
      }
      const conversation = within("[data-select-conversation]");
      if (conversation?.dataset.selectConversation) {
        this.convOpen = false;
        const nextId = conversation.dataset.selectConversation;
        if (nextId === "__auto__") {
          this.pinnedId = null;
          const cached = this.payloadCache.get(this.cacheKey());
          if (cached) {
            this.payload = cached;
            this.activeId = cached.active_conversation_id ?? cached.context.conversation_id ?? null;
            this.switching = false;
          } else {
            this.switching = true;
          }
          this.renderSections();
          void this.refresh({ force: true });
          return;
        }
        this.pinnedId = nextId;
        this.activeId = nextId;
        const cached = this.payloadCache.get(this.cacheKey());
        if (cached) {
          this.payload = cached;
          this.switching = false;
        } else {
          this.switching = true;
        }
        this.renderSections();
        void this.refresh({ force: true });
        return;
      }
      if (within("[data-inspect-conversation]")) {
        const conversationTarget = within("[data-inspect-conversation]");
        if (conversationTarget?.dataset.inspectConversation) {
          this.pinnedId = conversationTarget.dataset.inspectConversation;
          this.activeId = this.pinnedId;
          const cached = this.payloadCache.get(this.cacheKey());
          if (cached) {
            this.payload = cached;
            this.switching = false;
          } else {
            this.switching = true;
          }
          this.renderSections();
          void this.refresh({ force: true });
        }
        return;
      }
      if (within("[data-toggle-usage]")) {
        this.usageOpen = !this.usageOpen;
        this.renderSections();
        return;
      }
      if (within("[data-toggle-cache]")) {
        this.cacheOpen = !this.cacheOpen;
        this.renderSections();
        return;
      }
      if (within("[data-refresh]")) {
        void this.refresh({ force: true, manual: true });
        return;
      }
      if (within("[data-toggle-settings]")) {
        this.settingsOpen = !this.settingsOpen;
        this.draftDirty = false;
        this.settingsStatus = "";
        this.settingsStatusKind = "idle";
        if (this.settingsOpen) this.draft = { ...this.payload.settings };
        this.renderSections();
        return;
      }
      const windowButton = within("[data-window]");
      if (windowButton?.dataset.window) {
        const next = USAGE_WINDOWS.find((window) => window === windowButton.dataset.window);
        if (next && next !== this.window) {
          this.window = next;
          const cached = this.payloadCache.get(this.cacheKey());
          if (cached) {
            this.payload = cached;
            this.switching = false;
          } else {
            this.switching = true;
          }
          this.renderSections();
          void this.refresh({ force: true });
        }
        return;
      }
      const goto = within("[data-goto-tab]");
      if (goto?.dataset.gotoTab) {
        this.scrollToSection(goto.dataset.gotoTab);
        return;
      }
      const jump = within("[data-jump-detail]");
      if (jump?.dataset.jumpDetail) {
        const key = jump.dataset.jumpDetail;
        if (this.expanded.has(key)) this.expanded.delete(key);
        else this.expanded.add(key);
        this.renderSections();
        if (this.expanded.has(key)) {
          const body = this.root.querySelector<HTMLElement>(`#cm-detail-${CSS.escape(key)}`);
          body?.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }
        return;
      }
      const disclosure = within("[data-toggle-detail]");
      if (disclosure?.dataset.toggleDetail) {
        const key = disclosure.dataset.toggleDetail;
        if (this.expanded.has(key)) this.expanded.delete(key);
        else this.expanded.add(key);
        this.renderSections();
        return;
      }
      const scopeButton = within("[data-scope]");
      if (scopeButton?.dataset.scope) {
        this.scope = scopeButton.dataset.scope === "all" ? "all" : "active";
        this.renderSections();
        return;
      }
      const orderButton = within("[data-order]");
      if (orderButton?.dataset.order) {
        this.order = orderButton.dataset.order === "chrono" ? "chrono" : "newest";
        this.renderSections();
        return;
      }
      const trendBtn = within("[data-trend-mode]");
      if (trendBtn?.dataset.trendMode) {
        const nextMode = trendBtn.dataset.trendMode === "heatmap" ? "heatmap" : "timeline";
        this.trendMode = nextMode;
        this.renderSections();
        return;
      }
      const preset = within("[data-compact-preset]");
      if (preset?.dataset.compactPreset) {
        this.draft.compact_warn_tokens = Number(preset.dataset.compactPreset) * 1000;
        this.draftDirty = true;
        this.renderSections();
        return;
      }
      const resetMode = within("[data-reset-mode]");
      if (resetMode?.dataset.resetMode) {
        this.draft.reset_mode = resetMode.dataset.resetMode === "custom" ? "custom" : "weekly";
        this.draftDirty = true;
        this.renderSections();
        return;
      }
      if (within("[data-save-settings]")) {
        void this.saveSettings();
        return;
      }
      if (within("[data-cancel-settings]")) {
        this.settingsOpen = false;
        this.draftDirty = false;
        this.settingsStatus = "";
        this.settingsStatusKind = "idle";
        this.renderSections();
        return;
      }
      if (this.convOpen && !target.closest(".cm-conv-picker")) {
        this.convOpen = false;
        this.renderSections();
      }
    });

    this.root.addEventListener("change", (event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) return;
      const setting = target.dataset.setting;
      if (!setting) return;
      this.updateDraftFromInput(setting, target.value);
    });

    this.root.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        let changed = false;
        if (this.convOpen) {
          this.convOpen = false;
          changed = true;
        }
        if (this.settingsOpen) {
          this.settingsOpen = false;
          this.settingsStatus = "";
          this.settingsStatusKind = "idle";
          changed = true;
        }
        if (changed) {
          event.preventDefault();
          this.renderSections();
        }
      }
    });

    document.addEventListener("visibilitychange", this.onVisibilityChange);
  }

  private updateDraftFromInput(setting: string, value: string): void {
    this.draftDirty = true;
    if (setting === "compact_warn_tokens") {
      const thousands = Number(value);
      if (Number.isFinite(thousands) && thousands >= 0) {
        this.draft.compact_warn_tokens = Math.round(thousands * 1000);
      }
      return;
    }
    if (setting === "context_window_override") {
      const thousands = Number(value);
      if (Number.isFinite(thousands) && thousands >= 0) {
        this.draft.context_window_override = Math.round(thousands * 1000);
      }
      return;
    }
    if (setting === "weekly_reset_weekday") {
      this.draft.weekly_reset_weekday = Math.min(6, Math.max(0, Math.round(Number(value))));
      return;
    }
    if (setting === "weekly_reset_hour") {
      this.draft.weekly_reset_hour = Math.min(23, Math.max(0, Math.round(Number(value))));
      return;
    }
    if (setting === "custom_reset_iso") {
      this.draft.custom_reset_iso = value;
    }
  }

  private async saveSettings(): Promise<void> {
    if (this.savingSettings) return;
    this.savingSettings = true;
    this.settingsStatus = "正在保存…";
    this.settingsStatusKind = "idle";
    this.renderSections();
    try {
      const result = await this.app.callServerTool({
        name: TOOL_NAME,
        arguments: this.actionArgs({ action: "update_settings", settings: { ...this.draft } }),
      });
      if (result.isError) throw new Error(toolResultMessage(result));
      this.settingsStatus = "已保存";
      this.settingsStatusKind = "ok";
      this.draftDirty = false;
      this.payloadCache.clear();
      const payload = normalizeContextMonitorPayload(parseToolResult(result));
      if (payload) {
        this.apply(payload);
      } else {
        this.payload = { ...this.payload, settings: { ...this.draft } };
        this.renderSections();
      }
      await this.refresh({ force: true });
    } catch (error) {
      this.settingsStatus = `保存失败：${describeError(error)}`;
      this.settingsStatusKind = "err";
      this.renderSections();
    } finally {
      this.savingSettings = false;
    }
  }

  private wireChart(): void {
    const wrap = this.root.querySelector<HTMLElement>("[data-chart]");
    const tooltip = wrap?.querySelector<HTMLElement>("[data-chart-tip]");
    if (!wrap || !tooltip) return;
    wrap.querySelectorAll<HTMLElement | SVGGElement>("[data-tip]").forEach((group) => {
      const show = (): void => {
        const text = group.dataset.tip ?? "";
        const [title, ...rest] = text.split("\n");
        tooltip.innerHTML = `<div class="cm-tooltip-title">${escapeHtml(title ?? "")}</div>${rest
          .map((line) => {
            const splitAt = line.lastIndexOf(" ");
            const label = splitAt === -1 ? line : line.slice(0, splitAt);
            const value = splitAt === -1 ? "" : line.slice(splitAt + 1);
            return `<div class="cm-tooltip-row"><span>${escapeHtml(label)}</span><span>${escapeHtml(
              value,
            )}</span></div>`;
          })
          .join("")}`;
        const rect = wrap.getBoundingClientRect();
        const groupRect = group.getBoundingClientRect();
        const left = Math.min(Math.max(groupRect.left - rect.left + groupRect.width / 2, 78), Math.max(78, rect.width - 78));
        const top = Math.max(4, groupRect.top - rect.top - 6);
        tooltip.style.left = `${left}px`;
        tooltip.style.top = `${top}px`;
        tooltip.classList.add("is-visible");
      };
      group.addEventListener("mouseenter", show);
      group.addEventListener("focus", show);
      group.addEventListener("mousemove", show);
      group.addEventListener("mouseleave", () => tooltip.classList.remove("is-visible"));
      group.addEventListener("blur", () => tooltip.classList.remove("is-visible"));
    });
  }
}

export function mountContextMonitor(app: App, root: HTMLElement): ContextMonitorView {
  const view = new ContextMonitorView(app, root);
  view.mount();
  return view;
}

/**
 * Mount the telemetry body inline inside the unified side panel. The host app
 * is already connected, so the view skips `app.connect()` and never claims
 * `ontoolresult`; it polls `app_context_monitor_action` on its own cadence and
 * patches sections in place.
 */
export function mountEmbeddedContextMonitor(
  app: App,
  root: HTMLElement,
  projectRoot?: string | null,
): ContextMonitorView {
  const view = new ContextMonitorView(app, root, { embedded: true, projectRoot });
  view.mount();
  return view;
}
