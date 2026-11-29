/**
 * V2.1 Minimalist Animated Thinking-Orb Topology.
 *
 * Reuses the real `thinking-orbs` engine through `ui/src/orbs.ts`: every node is
 * a live canvas with the shared RAF loop and a preserved animation clock, so a
 * 2.5s background poll never restarts a sphere mid-phase.
 *
 * Incremental DOM discipline: node buttons are keyed and patched in place, the
 * SVG edges are redrawn cheaply from measured canvas centers, and the selected
 * node / expanded log tail / scroll positions live on this instance — polling
 * replaces the *data*, never the interaction state.
 */

import { escapeHtml as _escape } from "../format";
import { mountOrbs, renderOrb, updateOrb } from "../orbs";
import type { OrbState, OrbVendor } from "../orbs";
import {
  standaloneReadinessHint,
  type CockpitAdapter,
  type CockpitNode,
  type CockpitState,
} from "./cockpitContract";

const ORB_SIZE = 32;
const ORB_SIZE_COMPACT = 28;
/** Ultra-compact active canvas height (px) in the embedded side panel. */
const CANVAS_HEIGHT_COMPACT = 96;
const CANVAS_HEIGHT_COMPACT_EXPANDED = 104;
const CANVAS_HEIGHT_FULL = 148;
/** Column centers as a fraction of the canvas width: brain · workers · review. */
const TOPO_COLS = [0.16, 0.5, 0.84] as const;
const ORB_ANCHOR_GAP = 16;

interface NodeRefs {
  button: HTMLButtonElement;
  canvas: HTMLCanvasElement;
  dot: HTMLElement;
  signature: string;
}

export interface MiniTopoOptions {
  adapter?: CockpitAdapter;
  /** Called when the user asks for the full Agent Flow view. */
  onOpenFull?: () => void;
  /** Compact spacing for the embedded side panel. */
  compact?: boolean;
  /** Render the progress row; off when the host already owns a footer. */
  showFooter?: boolean;
  /** Auto-select (and reveal) a tripped / warn node when nothing is selected. */
  autoFocusHotspot?: boolean;
}

function esc(value: string): string {
  return _escape(value);
}

function safeState(value: OrbState): OrbState {
  return value;
}

function toneFor(state: string): string {
  if (state === "fail") return "fail";
  if (state === "warn") return "warn";
  if (state === "pass") return "pass";
  if (state === "queued") return "queued";
  if (state === "verify") return "verify";
  return "run";
}

export class MiniTopology {
  private readonly root: HTMLElement;
  private readonly adapter: CockpitAdapter | undefined;
  private readonly onOpenFull: (() => void) | undefined;
  private readonly compact: boolean;
  private readonly autoFocusHotspot: boolean;
  private readonly orbSize: number;

  private readonly canvasEl: HTMLElement;
  private readonly svg: SVGSVGElement;
  private readonly idleEl: HTMLElement;
  private readonly idleOrbBtn: HTMLButtonElement;
  private readonly idleCanvas: HTMLCanvasElement;
  private readonly standbyEl: HTMLElement;
  private readonly standbyText: HTMLElement;
  private readonly standbyOrb: HTMLCanvasElement;
  private readonly standbyToggle: HTMLButtonElement;
  private readonly hoverTip: HTMLElement;
  private readonly card: HTMLElement;
  private readonly cardTitle: HTMLElement;
  private readonly cardPill: HTMLElement;
  private readonly cardSub: HTMLElement;
  private readonly cardGates: HTMLElement;
  private readonly cardFiles: HTMLElement;
  private readonly cardNote: HTMLElement;
  private readonly cardLog: HTMLElement;
  private readonly cardActions: HTMLElement;

  private readonly nodeRefs = new Map<string, NodeRefs>();
  private state: CockpitState | null = null;
  private selected: string | null = null;
  private logOpen: string | null = null;
  private summaryOpen: string | null = null;
  private confirmKey: string | null = null;
  private confirmTimer: number | undefined;
  private cardSignature = "";
  private filesSignature = "";
  private actionsSignature = "";
  private gatesSignature = "";
  private resizeObserver: ResizeObserver | null = null;
  private frame = 0;
  private disposed = false;
  /** Idle standby strip collapsed by user (or auto) — expands on demand. */
  private standbyExpanded = false;
  /** Last auto-highlighted node id, so a manual close is not instantly undone. */
  private autoFocusKey = "";

  constructor(root: HTMLElement, options: MiniTopoOptions = {}) {
    this.root = root;
    this.adapter = options.adapter;
    this.onOpenFull = options.onOpenFull;
    this.compact = Boolean(options.compact);
    this.autoFocusHotspot = options.autoFocusHotspot ?? this.compact;
    this.orbSize = this.compact ? ORB_SIZE_COMPACT : ORB_SIZE;
    root.classList.add("gi-topo");
    if (options.compact) root.classList.add("is-compact");
    root.innerHTML = `
      <div class="gi-topo-standby" data-topo-standby hidden>
        <span class="gi-standby-orb-wrap" aria-hidden="true">
          <canvas class="gi-standby-orb" width="28" height="28" data-orb data-standby-orb data-orb-state="queued" data-orb-vendor="agy" data-orb-size="28"></canvas>
        </span>
        <span class="gi-standby-copy">
          <span class="gi-standby-title" data-standby-title>待命 · 就绪调度</span>
          <span class="gi-standby-sub" data-standby-sub>等待需求</span>
        </span>
        <button class="gi-standby-toggle" type="button" data-standby-toggle aria-expanded="false" title="展开拓扑画布">⌄</button>
      </div>
      <div class="gi-topo-canvas" data-topo-canvas tabindex="0" role="group" aria-label="调度拓扑">
        <svg class="gi-topo-svg" aria-hidden="true"></svg>
        <div class="gi-topo-idle" data-topo-idle hidden>
          <button class="gi-orb-node is-static is-quiet" type="button" data-orb-node="brain" aria-label="AGY 大脑 · 随时待命">
            <span class="orb" style="--orb-size:${this.orbSize + 10}px" aria-hidden="true">
              <canvas class="orb-canvas" data-orb data-idle-orb data-orb-state="queued" data-orb-vendor="agy" data-orb-key="topo:idle" data-orb-size="${this.orbSize + 10}"></canvas>
            </span>
          </button>
        </div>
      </div>
      <div class="gi-orb-hover-tip" data-orb-tip hidden role="tooltip"></div>
      <div class="gi-topo-card" data-topo-card hidden>
        <div class="gi-node-card-head">
          <span class="gi-node-card-title" data-card-title></span>
          <span class="gi-pill" data-card-pill></span>
          <span class="gi-node-card-sub mono" data-card-sub></span>
          <button class="gi-node-card-close" type="button" data-act="close-card" aria-label="收起节点卡">×</button>
        </div>
        <div class="gi-node-gate-line" data-card-gates></div>
        <div class="gi-node-files" data-card-files></div>
        <div class="gi-node-note" data-card-note></div>
        <pre class="gi-log-tail mono" data-card-log hidden></pre>
        <div class="gi-node-actions" data-card-actions></div>
      </div>
      ${options.showFooter === false ? "" : `<div class="gi-topo-foot">
        <span data-topo-progress></span>
        <button class="gi-btn quiet" type="button" data-act="open-full">在 Agent Flow 展开全图 ↗</button>
      </div>`}`;

    this.canvasEl = root.querySelector<HTMLElement>("[data-topo-canvas]")!;
    this.svg = root.querySelector<SVGSVGElement>(".gi-topo-svg")!;
    this.idleEl = root.querySelector<HTMLElement>("[data-topo-idle]")!;
    this.idleOrbBtn = this.idleEl.querySelector<HTMLButtonElement>("[data-orb-node]")!;
    this.idleCanvas = root.querySelector<HTMLCanvasElement>("[data-idle-orb]")!;
    this.standbyEl = root.querySelector<HTMLElement>("[data-topo-standby]")!;
    this.standbyText = root.querySelector<HTMLElement>("[data-standby-sub]")!;
    this.standbyOrb = root.querySelector<HTMLCanvasElement>("[data-standby-orb]")!;
    this.standbyToggle = root.querySelector<HTMLButtonElement>("[data-standby-toggle]")!;
    this.hoverTip = root.querySelector<HTMLElement>("[data-orb-tip]")!;
    this.card = root.querySelector<HTMLElement>("[data-topo-card]")!;
    this.cardTitle = root.querySelector<HTMLElement>("[data-card-title]")!;
    this.cardPill = root.querySelector<HTMLElement>("[data-card-pill]")!;
    this.cardSub = root.querySelector<HTMLElement>("[data-card-sub]")!;
    this.cardGates = root.querySelector<HTMLElement>("[data-card-gates]")!;
    this.cardFiles = root.querySelector<HTMLElement>("[data-card-files]")!;
    this.cardNote = root.querySelector<HTMLElement>("[data-card-note]")!;
    this.cardLog = root.querySelector<HTMLElement>("[data-card-log]")!;
    this.cardActions = root.querySelector<HTMLElement>("[data-card-actions]")!;

    this.canvasEl.addEventListener("click", (event) => this.onCanvasClick(event));
    this.canvasEl.addEventListener("mouseover", (event) => this.onCanvasHover(event));
    this.canvasEl.addEventListener("mouseout", (event) => this.onCanvasLeave(event));
    this.canvasEl.addEventListener("focusin", (event) => this.onCanvasHover(event));
    this.canvasEl.addEventListener("focusout", (event) => this.onCanvasLeave(event));
    this.card.addEventListener("click", (event) => void this.onCardClick(event));
    this.standbyToggle.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.standbyExpanded = !this.standbyExpanded;
      if (this.state) this.update(this.state);
      else this.relayout();
    });
    this.root.addEventListener("click", (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (target.closest('[data-act="open-full"]')) {
        this.onOpenFull?.();
      }
    });
    this.canvasEl.addEventListener("keydown", (event) => this.handleKey(event));
    this.mountIdle();

    if (typeof ResizeObserver === "function") {
      this.resizeObserver = new ResizeObserver(() => this.relayout());
      this.resizeObserver.observe(this.canvasEl);
    }
    window.addEventListener("resize", this.onWindowResize);
  }

  private readonly onWindowResize = (): void => {
    this.relayout();
  };

  /**
   * Re-run the column spread against the live canvas width. The drawer/side
   * panel can be resized (or mounted hidden and sized later), so positions
   * baked at the first paint would otherwise bunch the columns to the left.
   */
  private relayout(): void {
    if (this.disposed) return;
    const nodes = this.state?.nodes ?? [];
    this.canvasEl.classList.toggle("is-narrow", this.canvasEl.clientWidth < 380);
    this.layoutNodes(nodes);
    this.scheduleEdges();
  }

  /** Mount the idle placeholder orb (called once after the first paint). */
  mountIdle(): void {
    mountOrbs(this.idleEl);
    updateOrb(this.idleCanvas, { orbState: "queued", vendor: "agy" });
    mountOrbs(this.standbyEl);
    updateOrb(this.standbyOrb, { orbState: "queued", vendor: "agy" });
  }

  dispose(): void {
    this.disposed = true;
    if (this.confirmTimer !== undefined) window.clearTimeout(this.confirmTimer);
    if (this.frame !== 0) window.cancelAnimationFrame(this.frame);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener("resize", this.onWindowResize);
  }

  /* ---------------------------- render ---------------------------- */

  update(state: CockpitState): void {
    if (this.disposed) return;
    this.state = state;
    const nodes = state.nodes;
    const visible = new Set(nodes.map((node) => node.id));
    if (this.selected && !visible.has(this.selected)) this.selected = null;
    if (this.logOpen && !this.selected) this.logOpen = null;

    const idle = nodes.length === 0 || (nodes.length === 1 && nodes[0]?.id === "brain");
    // Idle auto-collapse: only the *session* lifecycle drives it, never a
    // leftover failure state. `done` still shows the finished topology.
    const standby = idle && state.lifecycle === "idle";
    const collapsed = standby && !this.standbyExpanded;
    this.root.classList.toggle("is-standby", standby);
    this.root.classList.toggle("is-standby-collapsed", collapsed);
    this.standbyEl.hidden = !standby;
    this.canvasEl.hidden = collapsed;
    this.standbyToggle.setAttribute("aria-expanded", String(this.standbyExpanded));
    this.standbyToggle.title = this.standbyExpanded ? "收起为待命条" : "展开拓扑画布";
    if (standby) {
      const brain = nodes[0];
      updateOrb(this.standbyOrb, { orbState: brain?.orbState ?? "queued", vendor: brain?.vendor ?? "agy" });
      const sub = this.standbyExpanded
        ? "画布已展开 · 当前无活跃任务"
        : standaloneReadinessHint(state) || state.progress || "待命 · 就绪调度";
      if (this.standbyText.textContent !== sub) this.standbyText.textContent = sub;
    }

    this.canvasEl.classList.toggle("is-idle", idle);
    this.canvasEl.classList.toggle("is-narrow", this.canvasEl.clientWidth < 380);
    if (idle) {
      this.idleEl.hidden = false;
      const brain = nodes[0];
      updateOrb(this.idleCanvas, {
        orbState: brain?.orbState ?? "queued",
        vendor: brain?.vendor ?? "agy",
      });
      this.idleOrbBtn.dataset.orbNode = brain?.id || "brain";
    } else {
      this.idleEl.hidden = true;
    }

    this.syncAutoFocus(nodes);
    this.syncNodes(nodes);
    // Card first: the compact canvas height depends on whether the inspector is
    // open (it sits directly below), so layout must see the final card state.
    this.syncCard();
    this.layoutNodes(nodes);
    this.scheduleEdges();
    this.syncProgress(state);
  }

  /**
   * Automatically reveal the problem child: when the batch is tripped/warned and
   * the user has not picked a node, expand the matching tripped → warn node so
   * the compact canvas still surfaces what needs attention.
   */
  private syncAutoFocus(nodes: readonly CockpitNode[]): void {
    if (!this.autoFocusHotspot || this.selected) return;
    const target =
      nodes.find((node) => node.tone === "fail" && node.jobId) ??
      nodes.find((node) => node.tone === "warn" && node.jobId) ??
      null;
    if (!target) {
      this.autoFocusKey = "";
      return;
    }
    if (this.autoFocusKey === target.id) return; // user closed it manually
    this.autoFocusKey = target.id;
    this.selected = target.id;
    this.logOpen = null;
    this.summaryOpen = null;
    this.cardSignature = "";
  }

  private syncNodes(nodes: readonly CockpitNode[]): void {
    const present = new Set<string>();
    const idle = nodes.length === 0 || (nodes.length === 1 && nodes[0]?.id === "brain");
    for (const node of nodes) {
      if (idle) continue;
      present.add(node.id);
      const signature = [
        node.tone,
        node.orbState,
        node.vendor,
        node.pill,
        node.title,
        node.subtitle,
        this.selected === node.id ? "1" : "0",
      ].join("|");
      let refs = this.nodeRefs.get(node.id);
      if (!refs) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "gi-orb-node is-icon-only";
        button.dataset.orbNode = node.id;
        button.style.setProperty("--orb-size", `${this.orbSize}px`);
        button.setAttribute("aria-label", `${node.title} · ${node.pill}`);
        button.innerHTML = `${renderOrb({ state: safeState(node.orbState), vendor: node.vendor as OrbVendor, size: this.orbSize, key: `topo:${node.id}` })}<span class="gi-orb-dot" aria-hidden="true"></span>`;
        this.canvasEl.appendChild(button);
        const canvas = button.querySelector<HTMLCanvasElement>("canvas[data-orb]")!;
        const dot = button.querySelector<HTMLElement>(".gi-orb-dot")!;
        refs = { button, canvas, dot, signature: "" };
        this.nodeRefs.set(node.id, refs);
        mountOrbs(button);
      }
      if (refs.signature !== signature) {
        refs.signature = signature;
        updateOrb(refs.canvas, { orbState: node.orbState, vendor: node.vendor, modelProvider: "" });
        refs.dot.className = `gi-orb-dot is-${toneFor(node.tone)}`;
        refs.button.classList.toggle("is-selected", this.selected === node.id);
        refs.button.classList.toggle("is-quiet", node.tone === "queued");
        refs.button.dataset.tone = node.tone;
        refs.button.setAttribute("aria-label", `${node.title} · ${node.pill}`);
      }
    }
    for (const [id, refs] of this.nodeRefs) {
      if (present.has(id)) continue;
      refs.button.remove();
      this.nodeRefs.delete(id);
    }
  }

  private layoutNodes(nodes: readonly CockpitNode[]): void {
    const height = this.compact
      ? this.card.hidden
        ? CANVAS_HEIGHT_COMPACT
        : CANVAS_HEIGHT_COMPACT_EXPANDED
      : nodes.length > 1
        ? CANVAS_HEIGHT_FULL
        : 140;
    const idle = nodes.length === 0 || (nodes.length === 1 && nodes[0]?.id === "brain");
    if (idle) return;
    const byCol = new Map<number, CockpitNode[]>();
    for (const node of nodes) {
      const list = byCol.get(node.col) ?? [];
      list.push(node);
      byCol.set(node.col, list);
    }
    for (const [col, list] of byCol) {
      const xPct = TOPO_COLS[Math.min(2, Math.max(0, col))] ?? 0.5;
      list.forEach((node, index) => {
        const refs = this.nodeRefs.get(node.id);
        if (!refs) return;
        const yPct = list.length === 1 ? 0.5 : 0.3 + index * (0.4 / (list.length - 1));
        // Width-relative x: the canvas can be resized (side panel → wide drawer)
        // without a stale pixel column bunching everything to the left.
        refs.button.style.left = `${(xPct * 100).toFixed(2)}%`;
        refs.button.style.top = `${(height * yPct).toFixed(1)}px`;
        refs.button.dataset.col = String(col);
        refs.button.dataset.row = String(index);
      });
    }
  }

  /* --------------------------- hover tip -------------------------- */

  private onCanvasHover(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const button = target.closest<HTMLElement>("[data-orb-node]");
    if (!button) return;
    const id = button.dataset.orbNode ?? "";
    const node = this.nodeById(id) ?? (id === "brain"
      ? {
          id: "brain",
          col: 0,
          row: 0,
          title: "AGY 大脑",
          subtitle: "随时待命",
          pill: "就绪",
          tone: "queued" as const,
          orbState: "queued" as const,
          vendor: "agy" as const,
          status: "idle",
          activity: "提出需求后按需拆解调度",
          jobId: "",
          gateStatus: "pending",
          gates: [],
          review: null,
          files: [],
          diffStat: "",
          logTail: [],
          note: "",
          summary: "",
          elapsedSec: 0,
        }
      : null);
    if (!node) return;
    this.showHoverTip(button, node);
  }

  private onCanvasLeave(event: Event): void {
    const related = (event as MouseEvent | FocusEvent).relatedTarget;
    if (related instanceof HTMLElement && related.closest("[data-orb-node]") && this.canvasEl.contains(related)) {
      return;
    }
    this.hideHoverTip();
  }

  private showHoverTip(button: HTMLElement, node: CockpitNode): void {
    const detail = node.activity || node.note || node.subtitle;
    this.hoverTip.innerHTML = `
      <div class="gi-orb-tip-head">
        <strong>${esc(node.title)}</strong>
        <span class="gi-pill is-${toneFor(node.tone)}">${esc(node.pill)}</span>
      </div>
      ${detail ? `<div class="gi-orb-tip-sub">${esc(detail)}</div>` : ""}
      ${node.jobId ? `<div class="gi-orb-tip-hint">点击展开或收起节点详情</div>` : ""}`;
    this.hoverTip.hidden = false;
    const hostRect = this.root.getBoundingClientRect();
    const btnRect = button.getBoundingClientRect();
    const tipWidth = this.hoverTip.offsetWidth || 190;
    const center = btnRect.left - hostRect.left + btnRect.width / 2;
    const left = Math.min(Math.max(center, tipWidth / 2 + 6), Math.max(tipWidth / 2 + 6, hostRect.width - tipWidth / 2 - 6));
    const aboveTop = btnRect.top - hostRect.top - 8;
    const placeBelow = aboveTop < 68;
    this.hoverTip.classList.toggle("is-below", placeBelow);
    this.hoverTip.style.left = `${left.toFixed(1)}px`;
    this.hoverTip.style.top = placeBelow
      ? `${(btnRect.bottom - hostRect.top + 8).toFixed(1)}px`
      : `${aboveTop.toFixed(1)}px`;
  }

  private hideHoverTip(): void {
    this.hoverTip.hidden = true;
  }

  /* ---------------------------- edges ----------------------------- */

  private scheduleEdges(): void {
    if (this.disposed || this.frame !== 0) return;
    this.frame = window.requestAnimationFrame(() => {
      this.frame = 0;
      this.drawEdges();
    });
  }

  private drawEdges(): void {
    const state = this.state;
    if (!state) return;
    const hostRect = this.canvasEl.getBoundingClientRect();
    if (!hostRect.width || !hostRect.height) return;
    const width = Math.round(hostRect.width);
    const height = Math.round(hostRect.height);
    this.svg.setAttribute("width", String(width));
    this.svg.setAttribute("height", String(height));
    this.svg.setAttribute("viewBox", `0 0 ${width} ${height}`);

    const positions = new Map<string, { x: number; y: number }>();
    for (const [id, refs] of this.nodeRefs) {
      const rect = refs.canvas.getBoundingClientRect();
      positions.set(id, {
        x: rect.left - hostRect.left + rect.width / 2,
        y: rect.top - hostRect.top + rect.height / 2,
      });
    }
    const parts: string[] = [];
    for (const edge of state.edges) {
      const source = positions.get(edge.from);
      const to = positions.get(edge.to);
      if (!source || !to) continue;
      const ax = source.x + ORB_ANCHOR_GAP;
      const bx = to.x - ORB_ANCHOR_GAP;
      if (bx <= ax) continue;
      const mid = (ax + bx) / 2;
      const d = `M${ax.toFixed(1)},${source.y.toFixed(1)} C${mid.toFixed(1)},${source.y.toFixed(1)} ${mid.toFixed(1)},${to.y.toFixed(1)} ${bx.toFixed(1)},${to.y.toFixed(1)}`;
      parts.push(`<path class="gi-edge is-${edge.tone}" d="${d}"></path>`);
      if (edge.tone === "run" || edge.tone === "verify") {
        parts.push(`<path class="gi-edge-flow" pathLength="100" d="${d}"></path>`);
      }
    }
    this.svg.innerHTML = parts.join("");
  }

  /* ------------------------- node card ---------------------------- */

  private nodeById(id: string | null): CockpitNode | null {
    if (!id || !this.state) return null;
    return this.state.nodes.find((node) => node.id === id) ?? null;
  }

  private revealCardOnSelect = false;

  private onCanvasClick(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const button = target.closest<HTMLElement>("[data-orb-node]");
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    const id = button.dataset.orbNode ?? "";
    this.selected = this.selected === id ? null : id;
    this.logOpen = null;
    this.summaryOpen = null;
    this.cardSignature = "";
    this.armCancel(null);
    this.syncNodes(this.state?.nodes ?? []);
    this.syncCard();
    this.revealCardOnSelect = this.selected !== null;
  }

  private syncCard(): void {
    const node = this.nodeById(this.selected);
    // While the idle standby strip is collapsed, the one-line strip is the whole
    // topology section; re-expanding restores any prior selection.
    const collapsed = this.root.classList.contains("is-standby-collapsed");
    this.card.hidden = node === null || collapsed;
    if (!node) {
      this.cardSignature = "";
      return;
    }
    const jobCard = Boolean(node.jobId);
    const gateSignature = node.gates.map((gate) => `${gate.key}:${gate.status}`).join(",") + `${node.review?.status ?? ""}${node.tone}`;
    if (gateSignature !== this.gatesSignature) {
      this.gatesSignature = gateSignature;
      this.cardGates.innerHTML = this.gatesHtml(node);
    }
    const filesSig = node.files.map((file) => `${file.path}:${file.additions}:${file.deletions}:${file.outside}`).join("|");
    if (filesSig !== this.filesSignature) {
      this.filesSignature = filesSig;
      this.cardFiles.innerHTML = node.files.length ? this.filesHtml(node) : "";
    }
    const actionSig = [node.id, node.tone, node.status, this.logOpen === node.jobId, this.summaryOpen === node.jobId, this.confirmKey ?? ""].join("|");
    if (actionSig !== this.actionsSignature) {
      this.actionsSignature = actionSig;
      this.cardActions.innerHTML = this.actionsHtml(node, jobCard);
    }
    const signature = [node.id, node.title, node.pill, node.tone, node.jobId, node.activity].join("|");
    if (signature !== this.cardSignature) {
      this.cardSignature = signature;
      this.cardTitle.textContent = node.title;
      this.cardPill.textContent = node.pill;
      this.cardPill.className = `gi-pill is-${toneFor(node.tone)}`;
      this.cardSub.textContent = node.jobId;
      this.cardSub.hidden = !node.jobId;
      this.cardNote.textContent = node.activity || node.note;
      this.cardNote.className = `gi-node-note${node.tone === "fail" ? " is-fail" : node.tone === "warn" ? " is-warn" : node.tone === "pass" ? " is-pass" : ""}`;
    }
    if (this.revealCardOnSelect) {
      this.revealCardOnSelect = false;
      // Only nudge the drawer when the freshly opened card sits below the fold,
      // and never steal scroll while the user is reading a log tail.
      this.card.scrollIntoView({ block: "nearest" });
    }
    const showingLog = jobCard && this.logOpen === node.jobId;
    this.cardLog.hidden = !showingLog;
    if (showingLog) {
      const text = node.logTail.slice(-8).join("\n") || "（暂无日志输出）";
      if (this.cardLog.textContent !== text) {
        const prevScroll = this.cardLog.scrollTop;
        this.cardLog.textContent = text;
        this.cardLog.scrollTop = prevScroll;
      }
    }
  }

  private gatesHtml(node: CockpitNode): string {
    if (node.gates.length === 0) {
      return node.review
        ? `<span class="gi-review is-${node.review.status}">${esc(node.review.summary || "跨引擎审查")}</span>`
        : "";
    }
    const mark: Record<string, string> = { pass: "✓", fail: "✕", warn: "!", pending: "…", missing: "–" };
    const pills = node.gates
      .map((gate) => `<span class="gi-gate-pill is-${gate.status}">${mark[gate.status] ?? "–"} ${esc(gate.label)}</span>`)
      .join("");
    let review = "";
    if (node.review) {
      const label =
        node.review.status === "approved"
          ? `${node.review.implementer} 实施 · ${node.review.reviewer} 跨审通过`
          : node.review.status === "rejected"
            ? `${node.review.implementer} 实施 · ${node.review.reviewer} 跨审打回`
            : `${node.review.implementer} 实施 · 待 ${node.review.reviewer} 跨审`;
      review = `<span class="gi-review is-${node.review.status}">${esc(label)}</span>`;
    }
    return pills + review;
  }

  private filesHtml(node: CockpitNode): string {
    return node.files
      .map(
        (file) =>
          `<button class="gi-file-chip${file.outside ? " is-outside" : ""}" type="button" data-file="${esc(file.path)}" title="在右侧打开 ${esc(file.path)} 的 Diff"><span class="gi-fpath">${esc(file.path)}</span><span class="gi-add">+${file.additions}</span><span class="gi-del">-${file.deletions}</span>${file.outside ? "<span>!</span>" : ""}</button>`,
      )
      .join("");
  }

  private actionsHtml(node: CockpitNode, jobCard: boolean): string {
    if (!jobCard) {
      return `<span class="gi-track-tag is-brain">大脑决策</span>
        <button class="gi-btn" type="button" data-act="takeover" data-job="${esc(node.jobId)}">让大脑接管修复</button>`;
    }
    const running = node.tone === "run" || node.tone === "verify" || node.tone === "warn" || node.tone === "fail";
    const armed = this.confirmKey === `cancel:${node.jobId}`;
    const buttons: string[] = [];
    if (running) {
      buttons.push(`<span class="gi-track-tag is-zero">0 Token 直连</span>`);
      buttons.push(`<button class="gi-btn" type="button" data-act="log" data-job="${esc(node.jobId)}">${this.logOpen === node.jobId ? "收起日志尾" : "查看日志尾"}</button>`);
      if (node.tone !== "run" && node.tone !== "verify") {
        buttons.push(`<span class="gi-track-tag is-brain">大脑预填</span>`);
        buttons.push(`<button class="gi-btn" type="button" data-act="takeover" data-job="${esc(node.jobId)}">让大脑接管修复</button>`);
      }
      buttons.push(
        `<button class="gi-btn${armed ? " is-armed" : ""}" type="button" data-act="cancel" data-job="${esc(node.jobId)}">${armed ? "确认中止?" : "中止"}</button>`,
      );
      if (node.tone !== "run" && node.tone !== "verify") {
        buttons.push(`<span class="gi-node-hint">中止需 1.5s 内二次点击确认</span>`);
      }
    } else {
      buttons.push(`<span class="gi-track-tag is-zero">0 Token 直连</span>`);
      buttons.push(`<button class="gi-btn" type="button" data-act="summary" data-job="${esc(node.jobId)}">${this.summaryOpen === node.jobId ? "收起产出简报" : "产出简报"}</button>`);
      buttons.push(`<span class="gi-node-hint">点击文件芯片打开 Diff</span>`);
    }
    if (this.summaryOpen === node.jobId) {
      buttons.push(`<div class="gi-node-note is-pass">${esc(node.summary || node.activity || "该节点已完成全部验收，结果已交回大脑汇总。")}</div>`);
    }
    return buttons.join("");
  }

  private async onCardClick(event: Event): Promise<void> {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const fileChip = target.closest<HTMLElement>("[data-file]");
    if (fileChip?.dataset.file) {
      event.preventDefault();
      const path = fileChip.dataset.file;
      if (this.adapter?.openFileDiff) {
        try {
          await this.adapter.openFileDiff(path);
        } catch {
          /* host may not expose a diff pane; ignore */
        }
      }
      return;
    }
    const action = target.closest<HTMLElement>("[data-act]");
    if (!action?.dataset.act) return;
    event.preventDefault();
    event.stopPropagation();
    const act = action.dataset.act;
    const jobId = action.dataset.job ?? "";
    const node = this.nodeById(this.selected);
    if (act === "close-card") {
      this.selected = null;
      this.logOpen = null;
      // `autoFocusKey` still holds this node, so the next poll will not
      // immediately re-open the card the user just dismissed.
      this.syncNodes(this.state?.nodes ?? []);
      this.syncCard();
      return;
    }
    if (act === "log") {
      if (!node) return;
      this.logOpen = this.logOpen === jobId ? null : jobId;
      if (this.logOpen && this.adapter) {
        try {
          const details = await this.adapter.getJobDetails(jobId);
          const lines = [details?.stdout_tail, details?.stderr_tail]
            .filter((value): value is string => Boolean(value))
            .join("\n")
            .split(/\r?\n/)
            .filter(Boolean);
          if (lines.length) {
            node.logTail = lines.slice(-8);
          }
        } catch {
          /* keep the tail already present in the topology payload */
        }
      }
      this.syncCard();
      return;
    }
    if (act === "summary") {
      this.summaryOpen = this.summaryOpen === jobId ? null : jobId;
      this.syncCard();
      return;
    }
    if (act === "cancel") {
      const key = `cancel:${jobId}`;
      if (this.confirmKey !== key) {
        this.armCancel(key);
        this.syncCard();
        return;
      }
      this.armCancel(null);
      if (this.adapter) {
        try {
          await this.adapter.cancelJob(jobId);
        } catch {
          /* surface a degraded refresh instead of throwing into the host */
          await this.reload();
        }
      }
      await this.reload();
      return;
    }
    if (act === "takeover") {
      const title = node?.title ?? jobId;
      const text = `请接管任务 ${jobId || title}：读取它的日志尾与四项门禁结果，定位根因，给出修复方案并在原分支内实现后重新跑门禁。`;
      if (this.adapter?.prefillOrSendPrompt) {
        try {
          await this.adapter.prefillOrSendPrompt(text);
        } catch {
          /* host refused the prefill; leave the draft untouched */
        }
      }
      return;
    }
  }

  private async reload(): Promise<void> {
    if (!this.adapter) return;
    try {
      const next = await this.adapter.fetchState();
      if (next) this.update(next);
    } catch {
      /* keep the last known good topology */
    }
  }

  private armCancel(key: string | null): void {
    if (this.confirmTimer !== undefined) window.clearTimeout(this.confirmTimer);
    this.confirmTimer = undefined;
    this.confirmKey = key;
    if (key) {
      this.confirmTimer = window.setTimeout(() => {
        this.confirmKey = null;
        this.confirmTimer = undefined;
        this.syncCard();
      }, 1500);
    }
  }

  private syncProgress(state: CockpitState): void {
    const label = this.root.querySelector<HTMLElement>("[data-topo-progress]");
    if (label && label.textContent !== state.progress) label.textContent = state.progress;
  }

  /* --------------------------- keyboard --------------------------- */

  /** Arrow-key spatial navigation, Enter to toggle, Esc to close. */
  handleKey(event: KeyboardEvent): boolean {
    const state = this.state;
    if (!state) return false;
    const nodes = state.nodes;
    if (event.key === "Escape") {
      if (this.logOpen) {
        this.logOpen = null;
        this.syncCard();
        return true;
      }
      if (this.selected) {
        this.selected = null;
        this.syncNodes(nodes);
        this.syncCard();
        return true;
      }
      return false;
    }
    if (nodes.length === 0) return false;
    const dir =
      event.key === "ArrowRight"
        ? [1, 0]
        : event.key === "ArrowLeft"
          ? [-1, 0]
          : event.key === "ArrowDown"
            ? [0, 1]
            : event.key === "ArrowUp"
              ? [0, -1]
              : null;
    if (!dir) {
      if (event.key === "Enter" && this.selected) {
        const node = this.nodeById(this.selected);
        if (node?.jobId && (node.tone === "run" || node.tone === "verify")) {
          event.preventDefault();
          this.logOpen = this.logOpen === node.jobId ? null : node.jobId;
          this.syncCard();
          return true;
        }
        if (node?.jobId) {
          event.preventDefault();
          this.summaryOpen = this.summaryOpen === node.jobId ? null : node.jobId;
          this.syncCard();
          return true;
        }
      }
      return false;
    }
    event.preventDefault();
    const current = this.nodeById(this.selected);
    if (!current) {
      this.selected = nodes[0]?.id ?? null;
    } else {
      const cx = current.col;
      const cy = current.row;
      let best: CockpitNode | null = null;
      let bestScore = Number.POSITIVE_INFINITY;
      for (const candidate of nodes) {
        if (candidate.id === current.id) continue;
        const dx = candidate.col - cx;
        const dy = candidate.row - cy;
        if (dir[0] !== 0 && (dx === 0 || Math.sign(dx) !== Math.sign(dir[0]))) continue;
        if (dir[1] !== 0 && (dy === 0 || Math.sign(dy) !== Math.sign(dir[1]))) continue;
        const score = dir[0] !== 0 ? Math.abs(dx) * 10 + Math.abs(dy) * 3 : Math.abs(dy) * 10 + Math.abs(dx) * 3;
        if (score < bestScore) {
          bestScore = score;
          best = candidate;
        }
      }
      if (best) this.selected = best.id;
    }
    this.logOpen = null;
    this.summaryOpen = null;
    this.armCancel(null);
    this.syncNodes(nodes);
    this.syncCard();
    return true;
  }

  focusCanvas(): void {
    this.canvasEl.focus({ preventScroll: true });
  }
}
