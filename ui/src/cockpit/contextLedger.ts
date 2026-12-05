/**
 * Context & Usage ledger — the V2.1 meter, 12-turn heartbeat and savings cards
 * that sit directly above the full telemetry body on the unified page.
 *
 * Renders the session context microscope, the 12-turn cache heartbeat, the TTL
 * pre-expiry countdown, and the dual-column token-savings ledger. Everything is
 * patched incrementally: the 1s TTL ticker only rewrites its own text node, and
 * background polling never closes a tooltip or resets the usage-window choice.
 */

import { escapeHtml } from "../format";
import type { CockpitAdapter, CockpitContext, CockpitLedger, CockpitState, CockpitUsageWindow } from "./cockpitContract";

export interface ContextLedgerOptions {
  adapter?: CockpitAdapter;
  /** Light feedback line for 0-Token actions (optional). */
  notify?: (message: string) => void;
  /** Open the full Context & Usage surface. */
  onOpenUsage?: () => void;
  compact?: boolean;
}

const SEGMENT_COLORS: Record<string, string> = {
  system: "var(--gi-accent)",
  tools: "var(--gi-sky)",
  mcp: "var(--gi-emerald)",
  rules: "var(--gi-terracotta)",
  history: "#93a4c4",
};

function formatK(value: number): string {
  if (!Number.isFinite(value)) return "—";
  if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(2).replace(/\.0+$/, "")}M`;
  if (Math.abs(value) >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0+$/, "")}k`;
  return String(Math.max(0, Math.round(value)));
}

function formatMoney(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  if (value === 0) return "$0";
  if (value < 0.01) return `$${value.toFixed(4)}`;
  if (value < 1) return `$${value.toFixed(3)}`;
  return `$${value.toFixed(2)}`;
}

function ttlText(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  if (total <= 0) return "⏱ 缓存已过期";
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `⏱ 缓存剩 ${minutes}m${String(secs).padStart(2, "0")}s`;
}

function turnLabel(index: number, turn: { hit: number; gapSec: number | null; cold: boolean; expected: boolean; label: string; newTokens: number }): string {
  const gap = turn.gapSec === null ? "" : ` · 距离上轮 ${Math.round(turn.gapSec)}s`;
  const cold = turn.cold ? " · 非预期冷启动" : turn.expected ? " · 预期冷启动" : "";
  return `第 ${index + 1} 轮 · 命中 ${Math.round(turn.hit)}%${gap}${turn.newTokens > 0 ? ` · +${formatK(turn.newTokens)} 新输入` : ""}${cold}`;
}

export class ContextLedger {
  private readonly adapter: CockpitAdapter | undefined;
  private readonly notify: ((message: string) => void) | undefined;
  private readonly onOpenUsage: (() => void) | undefined;
  private readonly tooltip: HTMLElement;

  private readonly meter: HTMLElement;
  private readonly spark: HTMLElement;
  private readonly ledger: HTMLElement;
  private readonly callout: HTMLElement;
  private readonly footer: HTMLElement;

  private lastState: CockpitState | null = null;
  private usageWindow: CockpitUsageWindow = "5h";
  private meterSignature = "";
  private sparkSignature = "";
  private ledgerSignature = "";
  private footerSignature = "";
  private calloutSignature = "";
  private ttlBase = 0;
  private ttlAnchor = 0;
  private ttlTimer: number | undefined;
  private disposed = false;

  constructor(root: HTMLElement, options: ContextLedgerOptions = {}) {
    this.adapter = options.adapter;
    this.notify = options.notify;
    this.onOpenUsage = options.onOpenUsage;
    root.classList.add("gi-ledger");
    if (options.compact) root.classList.add("is-compact");
    root.innerHTML = `
      <div class="gi-ctx-meter" data-ctx-meter></div>
      <div class="gi-spark" data-spark></div>
      <div class="gi-savings" data-ledger></div>
      <div class="gi-callout" data-callout hidden></div>
      <div class="gi-usage-foot" data-usage-foot></div>
      <div class="gi-tip" data-tip hidden></div>`;

    this.meter = root.querySelector<HTMLElement>("[data-ctx-meter]")!;
    this.spark = root.querySelector<HTMLElement>("[data-spark]")!;
    this.ledger = root.querySelector<HTMLElement>("[data-ledger]")!;
    this.callout = root.querySelector<HTMLElement>("[data-callout]")!;
    this.footer = root.querySelector<HTMLElement>("[data-usage-foot]")!;
    this.tooltip = root.querySelector<HTMLElement>("[data-tip]")!;
    root.addEventListener("click", (event) => void this.onClick(event));
    root.addEventListener("mouseover", (event) => this.onHover(event));
    root.addEventListener("mouseout", (event) => this.onLeave(event));
  }

  dispose(): void {
    this.disposed = true;
    if (this.ttlTimer !== undefined) window.clearInterval(this.ttlTimer);
    this.ttlTimer = undefined;
  }

  /* ---------------------------- update ---------------------------- */

  update(state: CockpitState): void {
    if (this.disposed) return;
    this.lastState = state;
    this.renderMeter(state.context);
    this.renderSpark(state.context);
    this.renderLedger(state.context, state.ledger);
    this.renderCallout(state.context, state.ledger);
    this.renderFooter(state);
    this.syncTtlTimer(state.context);
  }

  private syncTtlTimer(context: CockpitContext): void {
    if (context.ttlRisk) {
      this.ttlBase = Math.max(0, context.ttlLeftSec);
      this.ttlAnchor = Date.now();
      if (this.ttlTimer === undefined) {
        this.ttlTimer = window.setInterval(() => this.tickTtl(), 1000);
      }
      this.tickTtl();
    } else {
      if (this.ttlTimer !== undefined) window.clearInterval(this.ttlTimer);
      this.ttlTimer = undefined;
    }
  }

  private tickTtl(): void {
    if (this.disposed) return;
    const live = this.meter.querySelector<HTMLElement>("[data-ttl-live]");
    if (!live) return;
    const elapsed = Math.floor((Date.now() - this.ttlAnchor) / 1000);
    const left = Math.max(0, this.ttlBase - elapsed);
    const next = ttlText(left);
    if (live.textContent !== next) live.textContent = next;
    live.classList.toggle("is-dead", left <= 0);
  }

  /* ---------------------------- meter ----------------------------- */

  private renderMeter(context: CockpitContext): void {
    const signature = [
      context.tokens,
      context.windowLimit,
      context.usedPct,
      context.warnLine,
      context.reservePct,
      context.cacheHit,
      context.segments.map((segment) => `${segment.key}:${segment.pct}`).join(","),
      context.ttlRisk,
      context.idleSec,
    ].join("|");
    if (signature === this.meterSignature) return;
    this.meterSignature = signature;

    const used = context.tokens;
    const limit = context.windowLimit;
    const remain = context.warnLine - used;
    const segments = context.segments;
    const totalPct = segments.reduce((sum, segment) => sum + segment.pct, 0);
    const history = segments.find((segment) => segment.key === "history");
    const target = Math.max(0, 95 - totalPct);
    if (history && target > 0.5) history.pct += target;

    const bars = segments
      .map(
        (segment) =>
          `<span class="gi-ctx-seg" style="width:${Math.max(1, segment.pct).toFixed(2)}%;background:${SEGMENT_COLORS[segment.key] ?? "var(--gi-ink-faint)"}" data-tip="${escapeHtml(`${segment.label} · ${formatK(segment.tokens)} tokens · ${segment.pct.toFixed(1)}%`)}"></span>`,
      )
      .join("");
    const legend = segments
      .map(
        (segment) =>
          `<span><i style="background:${SEGMENT_COLORS[segment.key] ?? "var(--gi-ink-faint)"}"></i>${escapeHtml(segment.label)} ${Math.round(segment.pct)}%</span>`,
      )
      .join("");
    const reserve = `<span class="gi-ctx-seg is-reserve" style="width:${context.reservePct}%" data-tip="${escapeHtml(`自动压缩保留区 · ${context.reservePct}% · 约 ${formatK((limit * context.reservePct) / 100)} tokens`)}"></span>`;
    const cacheTone = context.cacheHit === null ? "" : context.cacheHit < 60 ? "bad" : context.cacheHit < 80 ? "warn" : "";
    const ttlChip = context.ttlRisk
      ? `<span class="gi-ttl-live${context.ttlLeftSec <= 0 ? " is-dead" : ""}" data-ttl-live>${ttlText(context.ttlLeftSec)}</span>`
      : "";
    this.meter.innerHTML = `
      <div class="gi-ctx-head">
        <strong>主会话上下文 ${formatK(used)} / ${formatK(limit)}</strong>
        <span class="mono">${Math.round(context.usedPct)}%</span>
      </div>
      <div class="gi-ctx-stack">${bars}${reserve}</div>
      <div class="gi-ctx-legend">${legend}<span><i class="is-reserve"></i>压缩预留 ${context.reservePct}%</span></div>
      <div class="gi-ctx-sub">
        <span class="${remain <= 0 ? "bad" : ""}">${remain > 0 ? `距 ${formatK(context.warnLine)} 预警线剩 ${formatK(remain)}` : `已越过 ${formatK(context.warnLine)} 预警线 ${formatK(-remain)}`}</span>
        <span>自动压缩预留 ${context.reservePct}%</span>
        <span class="${cacheTone}">缓存 ${context.cacheHit === null ? "—" : `${Math.round(context.cacheHit)}%`}</span>
        ${ttlChip}
      </div>`;
  }

  /* ---------------------------- spark ----------------------------- */

  private renderSpark(context: CockpitContext): void {
    const turns = context.turns.slice(-12);
    const signature = [
      turns.map((turn) => `${turn.hit}:${turn.cold ? 1 : 0}:${turn.expected ? 1 : 0}`).join(","),
      context.compactAt,
      context.turnSource,
    ].join("|");
    if (signature === this.sparkSignature) return;
    this.sparkSignature = signature;

    if (turns.length === 0) {
      this.spark.innerHTML = `
        <div class="gi-spark-head"><strong>最近 12 轮缓存心跳</strong><span>暂无逐轮数据</span></div>
        <div class="gi-spark-empty">产生一轮对话后，这里会显示每次请求的缓存命中趋势。</div>`;
      return;
    }
    const latest = turns[turns.length - 1];
    const latestColor = latest.hit < 60 ? "var(--gi-crimson)" : latest.hit < 80 ? "var(--gi-amber)" : "var(--gi-emerald)";
    const bars = turns
      .map((turn, index) => {
        const cls = turn.cold ? "bad" : turn.expected || turn.hit < 80 ? "mid" : "hi";
        const height = Math.max(5, Math.round((turn.hit / 100) * 29));
        return `<i class="gi-spark-bar is-${cls}" style="height:${height}px" data-tip="${escapeHtml(turnLabel(index, turn))}"></i>`;
      })
      .join("");
    const divider =
      context.compactAt !== null && context.compactAt >= 0
        ? `<span class="gi-spark-divider" style="left:${((context.compactAt / turns.length) * 100).toFixed(1)}%" data-tip="上次 /compact 检查点"></span>`
        : "";
    this.spark.innerHTML = `
      <div class="gi-spark-head">
        <strong>最近 12 轮缓存心跳</strong>
        <span>最新命中 <span class="mono" style="color:${latestColor}">${Math.round(latest.hit)}%</span>${latest.cold ? " · 意外掉缓存" : ""}${context.turnSource === "executors" ? " · 执行器聚合" : ""}</span>
      </div>
      <div class="gi-spark-wrap"><div class="gi-spark-bars">${bars}</div>${divider}</div>
      <div class="gi-spark-legend">
        <span><i style="background:var(--gi-emerald)"></i>≥80% 高命中</span>
        <span><i style="background:var(--gi-amber)"></i>预期冷启动</span>
        <span><i style="background:var(--gi-crimson)"></i>意外掉缓存</span>
        <span><i class="is-divider"></i>┆ /compact</span>
      </div>`;
  }

  /* ---------------------------- ledger ---------------------------- */

  private renderLedger(context: CockpitContext, ledger: CockpitLedger): void {
    const signature = [ledger.brainTokens, ledger.brainTurns, ledger.localTokens, ledger.localTurns, ledger.localCost, context.tokens].join("|");
    if (signature === this.ledgerSignature) return;
    this.ledgerSignature = signature;
    const brainTokens = ledger.brainTokens ?? (context.hasData ? context.tokens : null);
    const brainTurns = ledger.brainTurns ?? (context.idleSec === null && context.turns.length ? context.turns.length : null);
    this.ledger.innerHTML = `
      <div class="gi-ledger-card">
        <div class="gi-ledger-label"><span>Antigravity 大脑</span><span class="mono">${brainTurns === null ? "—" : `${brainTurns} 轮`}</span></div>
        <div class="gi-ledger-value">${brainTokens === null ? "—" : formatK(brainTokens)}</div>
        <div class="gi-ledger-sub">仅承担决策、拆分与验收</div>
      </div>
      <div class="gi-ledger-card">
        <div class="gi-ledger-label"><span>本地执行器 DSH / Claude / Codex</span><span class="mono">${ledger.localTurns} 轮</span></div>
        <div class="gi-ledger-value">${formatK(ledger.localTokens)}</div>
        <div class="gi-ledger-sub">${ledger.localCost === null ? "零主会话膨胀" : `估算 ${formatMoney(ledger.localCost)} · 零主会话膨胀`}</div>
      </div>`;
  }

  private renderCallout(context: CockpitContext, ledger: CockpitLedger): void {
    const warn = context.tokens >= context.warnLine || context.ttlRisk;
    const signature = `${warn}|${ledger.savedNote}|${context.tokens}|${context.ttlRisk}`;
    if (signature === this.calloutSignature) {
      return;
    }
    this.calloutSignature = signature;
    this.callout.hidden = false;
    this.callout.className = `gi-callout${warn ? " is-warn" : ""}`;
    const text = warn
      ? `主会话 ${formatK(context.tokens)}${context.ttlRisk ? " 且缓存即将过期" : " 已越预警线"}，建议先瘦身或收口交接。`
      : ledger.savedNote;
    this.callout.innerHTML = `<span>${escapeHtml(text)}</span>${
      warn
        ? `<span class="gi-callout-actions">
             <button class="gi-btn" type="button" data-act="compact">一键 /compact</button>
             <button class="gi-btn" type="button" data-act="handoff">生成收口交接并开新会话</button>
           </span>`
        : ""
    }`;
  }

  private renderFooter(state: CockpitState): void {
    const bucket = this.usageWindow === "reset" ? state.usage.sinceReset : state.usage.fiveHour;
    const signature = [this.usageWindow, bucket.tokens, bucket.cost, this.onOpenUsage ? "usage" : "inline"].join("|");
    if (signature === this.footerSignature) return;
    this.footerSignature = signature;
    this.footer.innerHTML = `
      <div class="gi-seg-mini" role="group" aria-label="用量窗口">
        <button type="button" data-uw="5h"${this.usageWindow === "5h" ? ' class="is-active"' : ""}>5h</button>
        <button type="button" data-uw="reset"${this.usageWindow === "reset" ? ' class="is-active"' : ""}>自重置</button>
      </div>
      <span class="gi-usage-num mono">${formatK(bucket.tokens)} tok · ${formatMoney(bucket.cost)}</span>
      ${this.onOpenUsage ? `<button class="gi-link" type="button" data-act="open-usage">查看完整历史 ↗</button>` : ""}`;
  }

  /* ---------------------------- events ---------------------------- */

  private async onClick(event: Event): Promise<void> {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const uw = target.closest<HTMLElement>("[data-uw]");
    if (uw?.dataset.uw) {
      this.usageWindow = uw.dataset.uw === "reset" ? "reset" : "5h";
      this.footerSignature = "";
      if (this.lastState) this.renderFooter(this.lastState);
      return;
    }
    const action = target.closest<HTMLElement>("[data-act]");
    if (!action?.dataset.act) return;
    event.preventDefault();
    const act = action.dataset.act;
    if (act === "open-usage") {
      this.onOpenUsage?.();
      return;
    }
    if (act === "compact") {
      await this.prefill("/compact 请压缩当前会话上下文：保留关键决策、尚未交付的任务清单与门禁结果，其余细节丢弃。");
      return;
    }
    if (act === "handoff") {
      await this.prefill("当前主会话上下文已偏重，请输出一份精简交接摘要（已完成事项、未交付任务、门禁结果与下一步建议），方便我开启新会话继续。");
    }
  }

  private async prefill(text: string): Promise<void> {
    if (!this.adapter?.prefillOrSendPrompt) {
      this.notify?.("当前环境无法自动预填，请手动复制建议指令。");
      return;
    }
    try {
      await this.adapter.prefillOrSendPrompt(text);
      this.notify?.("已预填指令并聚焦输入框 · 按 ↵ 发送（未自动发送）");
    } catch {
      this.notify?.("预填失败，请手动输入指令。");
    }
  }

  private onHover(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const el = target.closest<HTMLElement>("[data-tip]");
    if (!el?.dataset.tip) return;
    const text = el.dataset.tip;
    this.tooltip.textContent = text;
    this.tooltip.hidden = false;
    const rect = el.getBoundingClientRect();
    const width = this.tooltip.offsetWidth;
    const height = this.tooltip.offsetHeight;
    let x = rect.left + rect.width / 2 - width / 2;
    x = Math.max(8, Math.min(window.innerWidth - width - 8, x));
    let y = rect.top - height - 8;
    if (y < 8) y = rect.bottom + 8;
    this.tooltip.style.left = `${x}px`;
    this.tooltip.style.top = `${y}px`;
  }

  private onLeave(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const el = target.closest<HTMLElement>("[data-tip]");
    if (!el) return;
    const related = (event as MouseEvent).relatedTarget;
    if (related instanceof HTMLElement && related.closest("[data-tip]")) return;
    this.tooltip.hidden = true;
  }
}
