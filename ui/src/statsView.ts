/**
 * DSH session statistics, ported to the GeminIron side panel.
 *
 * The table answers "how much did this cost": per-turn and per-step prompt
 * size, output, cache level, model/tool time, and the time-composition bar.
 * AGY's conversation database records the step start, first-output boundary
 * and finish with microsecond precision. When that database is readable, TTFT
 * and generation TPS use those native events; the transcript timestamps are
 * only a degraded fallback.
 */

import type { App } from "@modelcontextprotocol/ext-apps";
import { escapeHtml, formatCount, formatPercent, formatTokens } from "./format";
import {
  emptyTrajectoryPayload,
  normalizeTrajectoryPayload,
  normalizeTrajectoryStepDetail,
  type TrajectoryPayload,
  type TrajectoryStepDetail,
  type TrajectoryStepStat,
  type TrajectoryTurnStat,
} from "./trajectoryContract";

const TOOL_NAME = "app_trajectory_action";
const STEP_LIMIT = 24;
const TURN_PAGE = 80;

export interface StatsViewOptions {
  app: App | null;
  projectRoot: string | null;
}

type ExpandMode = "newest" | "all" | "none";
type ContextMode = "latest" | "cumulative";
type StepMode = "tail" | "all";

interface TableState {
  expand: ExpandMode;
  overrides: Map<string, boolean>;
  openSteps: Set<number>;
  stepModes: Map<string, StepMode>;
  stepFilters: Map<string, string | null>;
  showTotals: boolean;
  showEvents: boolean;
  showContextDelta: boolean;
  contextMode: ContextMode;
  visibleTurns: number;
}

function toolResultMessage(result: unknown): string {
  const record =
    result !== null && typeof result === "object" ? (result as Record<string, unknown>) : {};
  const content = Array.isArray(record.content) ? record.content : [];
  const parts: string[] = [];
  for (const entry of content) {
    if (entry && typeof entry === "object") {
      const text = (entry as Record<string, unknown>).text;
      if (typeof text === "string") parts.push(text);
    }
  }
  return parts.join(" ").trim() || "统计请求未成功完成";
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
  const record =
    result !== null && typeof result === "object" ? (result as Record<string, unknown>) : {};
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

/** Compact duration, matching the DSH stats table wording. */
export function formatDuration(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms <= 0) return "—";
  if (ms >= 60_000) return `${(ms / 60_000).toFixed(1)} min`;
  if (ms >= 1_000) return `${(ms / 1_000).toFixed(2)} s`;
  return `${Math.round(ms)} ms`;
}

function shortDuration(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms <= 0) return "—";
  if (ms >= 60_000) return `${(ms / 60_000).toFixed(1)}m`;
  return ms >= 1_000 ? `${(ms / 1_000).toFixed(1)}s` : `${Math.round(ms)}ms`;
}

/** Decode speed in narrow columns: 10167.5 -> 10.2K. */
function shortSpeed(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return value >= 1_000 ? `${(value / 1_000).toFixed(1)}K` : value.toFixed(1);
}

/** Tokens per second, only when both halves of the ratio are recorded. */
export function tokensPerSecond(decodeTokens: number, decodeMs: number | null): number | null {
  if (decodeMs === null || !Number.isFinite(decodeMs) || decodeMs <= 0) return null;
  if (!Number.isFinite(decodeTokens) || decodeTokens <= 0) return null;
  return decodeTokens / (decodeMs / 1_000);
}

function clockOf(iso: string): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const pad = (value: number): string => String(value).padStart(2, "0");
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}:${pad(date.getSeconds())}`;
}

function formatShortTokens(value: number): string {
  if (!Number.isFinite(value) || value === 0) return "—";
  const absolute = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (absolute >= 10_000_000) return `${sign}${(absolute / 1_000_000).toFixed(1)}M`;
  return `${sign}${(absolute / 1_000).toFixed(1)}K`;
}

function barShare(total: number, scale: number): number {
  if (!Number.isFinite(scale) || scale <= 0) return 1;
  if (total <= 0) return 0;
  return Math.min(1, Math.sqrt(total / scale));
}

function turnKey(turn: TrajectoryTurnStat): string {
  return `${turn.kind}:${turn.turn_number}:${turn.started_at}`;
}

function percentText(value: number): string {
  return formatPercent(value, 0);
}

function toolPills(calls: Array<{ name: string; count: number }>): string {
  return calls
    .slice(0, 3)
    .map(
      (call) =>
        `<span class="st-tool-pill" title="${escapeHtml(`${call.name} ×${call.count}`)}">${escapeHtml(
          call.name,
        )} ×${call.count}</span>`,
    )
    .join("");
}

function timeTrack(
  total: number | null,
  model: number | null,
  tool: number | null,
  scale: number,
  title: string,
): string {
  if (total === null || total <= 0) {
    return `<span class="st-time-empty" title="${escapeHtml(title)}">—</span>`;
  }
  const boundedModel = Math.min(total, Math.max(0, model ?? 0));
  const boundedTool = Math.min(total - boundedModel, Math.max(0, tool ?? 0));
  const rest = Math.max(0, total - boundedModel - boundedTool);
  const segments = [
    boundedModel > 0
      ? `<span class="st-seg is-model" style="flex-grow:${boundedModel}"></span>`
      : "",
    boundedTool > 0
      ? `<span class="st-seg is-tool" style="flex-grow:${boundedTool}"></span>`
      : "",
    rest > 0 ? `<span class="st-seg is-rest" style="flex-grow:${rest}"></span>` : "",
  ].join("");
  return `<span class="st-time" title="${escapeHtml(title)}">
    <span class="st-time-bar"><span class="st-time-track" style="width:${barShare(total, scale) * 100}%">${segments}</span></span>
    <span class="st-time-value">${escapeHtml(shortDuration(total))}</span>
  </span>`;
}

export class StatsView {
  private readonly root: HTMLElement;
  private app: App | null;
  private projectRoot: string | null;
  private payload: TrajectoryPayload = emptyTrajectoryPayload();
  private requestSeq = 0;
  private disposed = false;
  private readonly details = new Map<number, TrajectoryStepDetail | null>();
  private readonly loadingDetails = new Set<number>();
  private state: TableState = {
    expand: "newest",
    overrides: new Map(),
    openSteps: new Set(),
    stepModes: new Map(),
    stepFilters: new Map(),
    showTotals: true,
    showEvents: false,
    showContextDelta: false,
    contextMode: "latest",
    visibleTurns: TURN_PAGE,
  };
  private readonly onVisibility = (): void => {
    if (!document.hidden && this.root.isConnected) void this.refresh();
  };

  constructor(root: HTMLElement, options: StatsViewOptions) {
    this.root = root;
    this.app = options.app;
    this.projectRoot = options.projectRoot;
    this.root.classList.add("st");
    this.root.innerHTML = `
      <div class="st-shell">
        <div class="stscroll" data-st-scroll>
          <div class="st-body" data-st-body><div class="st-empty">正在读取统计…</div></div>
        </div>
        <div class="st-toolbar" role="toolbar" aria-label="统计控制">
          <label class="st-check"><input type="checkbox" data-st-totals checked /> 合计行</label>
          <label class="st-check"><input type="checkbox" data-st-events /> 事件</label>
          <label class="st-check"><input type="checkbox" data-st-delta /> 上下文增量</label>
          <span class="st-mode" role="group" aria-label="上下文口径">
            <button type="button" class="st-mode-btn is-active" data-st-context="latest" title="轮次行显示最后一步的提示词大小">最新</button>
            <button type="button" class="st-mode-btn" data-st-context="cumulative" title="轮次行显示该轮各步提示词大小之和">累计</button>
          </span>
          <span class="st-toolbar-spacer"></span>
          <button type="button" class="st-button" data-st-expand>展开全部</button>
        </div>
      </div>`;
    this.root.querySelector<HTMLInputElement>("[data-st-totals]")?.addEventListener("change", (event) => {
      this.state.showTotals = (event.target as HTMLInputElement).checked;
      this.render();
    });
    this.root.querySelector<HTMLInputElement>("[data-st-events]")?.addEventListener("change", (event) => {
      this.state.showEvents = (event.target as HTMLInputElement).checked;
      this.render();
    });
    this.root.querySelector<HTMLInputElement>("[data-st-delta]")?.addEventListener("change", (event) => {
      this.state.showContextDelta = (event.target as HTMLInputElement).checked;
      this.render();
    });
    this.root.querySelectorAll<HTMLElement>("[data-st-context]").forEach((button) => {
      button.addEventListener("click", () => {
        this.state.contextMode =
          button.dataset.stContext === "cumulative" ? "cumulative" : "latest";
        this.render();
      });
    });
    this.root.querySelector<HTMLElement>("[data-st-expand]")?.addEventListener("click", () => {
      this.state.expand = this.state.expand === "all" ? "none" : "all";
      this.state.overrides.clear();
      this.render();
    });
    this.root.querySelector<HTMLElement>("[data-st-scroll]")?.addEventListener("scroll", (event) => {
      const element = event.currentTarget as HTMLElement;
      if (element.scrollTop > 24) return;
      if (this.state.visibleTurns >= this.payload.stats.by_turn.length) return;
      this.state.visibleTurns = Math.min(
        this.payload.stats.by_turn.length,
        this.state.visibleTurns + TURN_PAGE,
      );
      this.render();
    });
    document.addEventListener("visibilitychange", this.onVisibility);
    void this.refresh();
  }

  private async call(args: Record<string, unknown>): Promise<unknown> {
    if (!this.app) throw new Error("宿主尚未连接统计数据通道");
    const result = await this.app.callServerTool({ name: TOOL_NAME, arguments: args });
    if (result.isError) throw new Error(toolResultMessage(result));
    return parseToolResult(result);
  }

  async refresh(): Promise<void> {
    if (this.disposed || !this.app) return;
    if (!this.app.getHostCapabilities()?.serverTools) {
      this.renderError("宿主暂未提供统计数据通道");
      return;
    }
    const requestId = ++this.requestSeq;
    try {
      const args: Record<string, unknown> = { action: "refresh", limit: 1 };
      if (this.payload.conversation_id) args.conversation_id = this.payload.conversation_id;
      if (this.projectRoot) args.project_root = this.projectRoot;
      const raw = await this.call(args);
      if (requestId !== this.requestSeq || this.disposed) return;
      this.payload = normalizeTrajectoryPayload(raw);
      this.render();
    } catch (error) {
      if (requestId !== this.requestSeq || this.disposed) return;
      this.renderError(error instanceof Error ? error.message : String(error));
    }
  }

  private async loadDetail(stepIndex: number): Promise<void> {
    if (
      this.details.has(stepIndex) ||
      this.loadingDetails.has(stepIndex) ||
      !this.payload.conversation_id
    ) return;
    this.loadingDetails.add(stepIndex);
    this.render();
    try {
      const raw = await this.call({
        action: "step_detail",
        conversation_id: this.payload.conversation_id,
        step_index: stepIndex,
      });
      this.details.set(stepIndex, normalizeTrajectoryStepDetail(raw));
    } catch {
      this.details.set(stepIndex, null);
    } finally {
      this.loadingDetails.delete(stepIndex);
      if (!this.disposed) this.render();
    }
  }

  private renderError(message: string): void {
    const body = this.root.querySelector<HTMLElement>("[data-st-body]");
    if (body) body.innerHTML = `<div class="st-empty">${escapeHtml(message)}</div>`;
  }

  private contextOf(turn: TrajectoryTurnStat): number {
    return this.state.contextMode === "cumulative"
      ? turn.context_cumulative_tokens
      : turn.context_tokens;
  }

  private turnOpen(key: string, isLatest: boolean): boolean {
    const override = this.state.overrides.get(key);
    if (override !== undefined) return override;
    return this.state.expand === "all" || (this.state.expand === "newest" && isLatest);
  }

  private render(): void {
    const body = this.root.querySelector<HTMLElement>("[data-st-body]");
    if (!body) return;
    const stats = this.payload.stats;
    const allTurns = stats.by_turn;
    const start = Math.max(0, allTurns.length - this.state.visibleTurns);
    const turns = allTurns.slice(start);
    const speed = tokensPerSecond(stats.decode_tokens, stats.decode_ms);
    const ttftAvg =
      stats.ttft_ms !== null && stats.ttft_steps > 0
        ? stats.ttft_ms / stats.ttft_steps
        : null;
    const totals = allTurns.reduce(
      (acc, turn) => {
        acc.llm += turn.llm_ms;
        acc.tool += turn.tool_ms;
        acc.input += turn.input_tokens;
        acc.cache += turn.cache_read_tokens;
        acc.output += turn.output_tokens;
        acc.context += turn.context_cumulative_tokens;
        return acc;
      },
      { llm: 0, tool: 0, input: 0, cache: 0, output: 0, context: 0 },
    );
    const maxTurn = turns.reduce((max, turn) => Math.max(max, turn.wall_ms ?? 0), 0);
    const latestKey = allTurns.length > 0 ? turnKey(allTurns[allTurns.length - 1]) : "";
    let previousContext: number | null = null;
    const deltas = new Map<string, number>();
    for (const turn of allTurns) {
      const value = this.contextOf(turn);
      if (previousContext !== null && value > 0 && value !== previousContext) {
        deltas.set(turnKey(turn), value - previousContext);
      }
      if (value > 0) previousContext = value;
    }
    const rows = turns
      .map((turn) =>
        this.renderTurn(
          turn,
          this.turnOpen(turnKey(turn), turnKey(turn) === latestKey),
          maxTurn,
          deltas.get(turnKey(turn)) ?? null,
          stats.estimated,
        ),
      )
      .join("");
    const older =
      start > 0
        ? `<div class="st-older"><span>还有 ${formatCount(start)} 轮更早的记录</span><button type="button" class="st-button" data-st-older>加载更早</button></div>`
        : "";
    body.innerHTML = `
      <div class="st-head">
        <div class="st-title">${escapeHtml(this.payload.title || "会话统计")}</div>
        <div class="st-sub">${escapeHtml(this.payload.project_name || "未归属项目")} · ${
          stats.estimated ? "时间口径为时间戳推算" : "原生计时"
        }</div>
      </div>
      <div class="st-pills">
        <div class="st-pill"><span class="st-pill-label">轮次</span><strong>${formatCount(stats.turns)}</strong><span class="st-pill-sub">${formatCount(stats.steps)} 步</span></div>
        <div class="st-pill"><span class="st-pill-label">模型</span><strong>${formatDuration(stats.llm_ms)}</strong><span class="st-pill-sub">${percentText(stats.cache_hit_rate)} 缓存</span></div>
        <div class="st-pill"><span class="st-pill-label">工具</span><strong>${formatDuration(stats.tool_ms)}</strong><span class="st-pill-sub">${formatCount(stats.by_kind.tool ?? 0)} 次</span></div>
        <div class="st-pill"><span class="st-pill-label">首 token</span><strong>${ttftAvg === null ? "未记录" : formatDuration(ttftAvg)}</strong><span class="st-pill-sub">${
          stats.ttft_steps > 0 ? `${formatCount(stats.ttft_steps)} 步文本均值` : "原生计时不可用"
        }</span></div>
        <div class="st-pill"><span class="st-pill-label">文本生成</span><strong>${formatDuration(stats.decode_ms)}</strong><span class="st-pill-sub">${
          speed === null ? "速度不可用" : `${speed.toFixed(1)} tok/s`
        }</span></div>
        <div class="st-pill"><span class="st-pill-label">Token</span><strong>${formatTokens(stats.total_prompt_tokens)}</strong><span class="st-pill-sub">${formatTokens(
          stats.output_tokens,
        )} 输出</span></div>
      </div>
      <div class="st-composition">
        <span class="st-composition-label">时间构成</span>
        <span class="st-bar is-model" style="width:${barShare(totals.llm, Math.max(totals.llm + totals.tool, 1)) * 100}%"></span>
        <span class="st-bar is-tool" style="width:${barShare(totals.tool, Math.max(totals.llm + totals.tool, 1)) * 100}%"></span>
        <span class="st-composition-value">模型 ${formatDuration(totals.llm)} · 工具 ${formatDuration(totals.tool)}</span>
      </div>
      <div class="st-source">${
        stats.estimated
          ? "未读到 AGY 会话数据库，时间口径退化为 transcript 秒级时间戳；为避免失真，TPS 不计算。"
          : "计时来自 AGY 会话数据库的步骤元数据（微秒精度）；首 token 与 TPS 只统计文本回答步骤，工具参数不计入解码速度。"
      }</div>
      ${older}
      <div class="st-table-wrap">
        <table class="st-table">
          <colgroup>
            <col class="st-col-range" style="width:13%" />
            <col class="st-col-trigger" style="width:13%" />
            <col class="st-col-did" style="width:17%" />
            <col class="st-col-context" style="width:7%" />
            <col class="st-col-output" style="width:6%" />
            <col class="st-optional-cache" style="width:6%" />
            <col class="st-optional-ttft" style="width:6%" />
            <col class="st-col-model" style="width:7%" />
            <col class="st-optional-tps" style="width:6%" />
            <col class="st-col-tool" style="width:6%" />
            <col class="st-col-time" style="width:16%" />
          </colgroup>
          <thead>
            <tr>
              <th>范围</th>
              <th>触发</th>
              <th>执行内容</th>
              <th class="is-num">上下文</th>
              <th class="is-num">输出</th>
              <th class="is-num st-optional-cache">缓存</th>
              <th class="is-num st-optional-ttft">首 token</th>
              <th class="is-num">模型</th>
              <th class="is-num st-optional-tps">TPS</th>
              <th class="is-num">工具</th>
              <th class="is-num">时间构成</th>
            </tr>
          </thead>
          <tbody>${rows || `<tr><td colspan="11" class="st-empty-cell">暂无统计</td></tr>`}</tbody>
          ${
            this.state.showTotals && allTurns.length > 0
              ? `<tfoot><tr class="st-total-row">
                  <td colspan="3" class="st-total-label">合计 <span class="st-total-meta">· ${formatCount(allTurns.length)} 轮 · ${formatCount(stats.steps)} 步</span></td>
                  <td class="is-num">${formatShortTokens(totals.context)}</td>
                  <td class="is-num">${formatShortTokens(totals.output)}</td>
                  <td class="is-num st-optional-cache">${percentText(stats.cache_hit_rate)}</td>
                  <td class="is-num st-optional-ttft">${ttftAvg === null ? "—" : shortDuration(ttftAvg)}</td>
                  <td class="is-num">${shortDuration(stats.llm_ms)}</td>
                  <td class="is-num st-optional-tps">${shortSpeed(speed)}</td>
                  <td class="is-num">${shortDuration(stats.tool_ms)}</td>
                  <td>${timeTrack(
                    stats.llm_ms + stats.tool_ms,
                    stats.llm_ms,
                    stats.tool_ms,
                    stats.llm_ms + stats.tool_ms,
                    `模型 ${formatDuration(stats.llm_ms)} · 工具 ${formatDuration(stats.tool_ms)}`,
                  )}</td>
                </tr></tfoot>`
              : ""
          }
        </table>
      </div>`;
    this.syncToolbar();
    this.bindRows();
  }

  private renderTurn(
    turn: TrajectoryTurnStat,
    open: boolean,
    scale: number,
    delta: number | null,
    estimated: boolean,
  ): string {
    const key = turnKey(turn);
    const context = this.contextOf(turn);
    const speed = tokensPerSecond(turn.decode_tokens, turn.decode_ms);
    const ttftAvg =
      turn.ttft_ms !== null && turn.ttft_steps > 0
        ? turn.ttft_ms / turn.ttft_steps
        : null;
    const calls = turn.tool_calls;
    const callTotal = calls.reduce((sum, call) => sum + call.count, 0);
    const did = calls.length
      ? `${toolPills(calls)}${
          calls.length > 3 ? `<span class="st-tool-more">+${calls.length - 3}</span>` : ""
        }${turn.tool_errors > 0 ? `<span class="st-fail-pill">失败 ${turn.tool_errors}</span>` : ""}`
      : `<span class="st-did-label">${turn.kind === "between" ? "轮次外事件" : "回答"}</span>`;
    const marker =
      turn.cache_hit_rate > 0 && turn.cache_hit_rate < 0.5
        ? `<span class="st-marker is-warn" title="缓存命中低于 50%">缓存低</span>`
        : "";
    const deltaText =
      this.state.showContextDelta && delta !== null && delta !== 0
        ? `<span class="st-delta ${delta > 0 ? "is-up" : "is-down"}">${delta > 0 ? "+" : ""}${formatShortTokens(delta)}</span>`
        : "";
    return `
      <tr class="st-turn-row" data-st-turn="${escapeHtml(key)}">
        <td class="st-turn-cell">
          <button type="button" class="st-toggle" data-st-toggle-turn="${escapeHtml(key)}" aria-expanded="${open}">
            ${open ? "▾" : "▸"} ${turn.kind === "between" ? "轮次外" : `第 ${turn.turn_number} 轮`}
          </button>
          <span class="st-turn-clock">${clockOf(turn.started_at)}</span>
          ${marker}
        </td>
        <td class="st-prompt" title="${escapeHtml(turn.label)}">${escapeHtml(turn.label || "—")}</td>
        <td class="st-did" title="${escapeHtml(
          calls.length
            ? `共调用 ${callTotal} 次：${calls.map((call) => `${call.name} ×${call.count}`).join(" · ")}`
            : turn.label,
        )}">${did}</td>
        <td class="is-num">${formatShortTokens(context)}${deltaText}</td>
        <td class="is-num">${formatShortTokens(turn.output_tokens)}</td>
        <td class="is-num st-optional-cache">${percentText(turn.cache_hit_rate)}</td>
        <td class="is-num st-optional-ttft">${ttftAvg === null ? "—" : formatDuration(ttftAvg)}</td>
        <td class="is-num">${turn.decode_ms === null ? "—" : `${estimated ? "≈" : ""}${shortDuration(turn.decode_ms)}`}</td>
        <td class="is-num st-optional-tps">${shortSpeed(speed)}</td>
        <td class="is-num">${turn.tool_ms > 0 ? `≈${shortDuration(turn.tool_ms)}` : "—"}</td>
        <td class="st-time-cell">${timeTrack(
          turn.wall_ms,
          turn.llm_ms,
          turn.tool_ms,
          scale,
          `模型 ${formatDuration(turn.llm_ms)} · 工具 ${formatDuration(turn.tool_ms)} · 总用时 ${formatDuration(turn.wall_ms)}`,
        )}</td>
      </tr>
      ${open ? this.renderTurnBody(turn) : ""}`;
  }

  private renderTurnBody(turn: TrajectoryTurnStat): string {
    const key = turnKey(turn);
    const filter = this.state.stepFilters.get(key) ?? null;
    const pool =
      filter === null
        ? turn.step_details
        : turn.step_details.filter((step) =>
            step.tool_calls.some((call) => call.name === filter),
          );
    const mode = this.state.stepModes.get(key) ?? "tail";
    const shown = mode === "all" ? pool : pool.slice(-STEP_LIMIT);
    const controls: string[] = [];
    if (turn.step_details.length > STEP_LIMIT || filter !== null) {
      controls.push(`<span class="st-more-text">共 ${turn.step_details.length} 步</span>`);
      const tools = new Map<string, number>();
      for (const call of turn.tool_calls) tools.set(call.name, call.count);
      for (const [name, count] of tools) {
        controls.push(
          `<button type="button" class="st-chip${filter === name ? " is-on" : ""}" data-st-filter="${escapeHtml(
            key,
          )}" data-st-filter-name="${escapeHtml(name)}" aria-pressed="${filter === name}">${escapeHtml(
            name,
          )} ×${count}</button>`,
        );
      }
      if (filter !== null) {
        controls.push(
          `<span class="st-more-text">${pool.length} 步用到 ${escapeHtml(filter)}</span>`,
        );
        controls.push(
          `<button type="button" class="st-chip" data-st-clear-filter="${escapeHtml(key)}">取消筛选</button>`,
        );
      }
      if (mode === "all" && pool.length > STEP_LIMIT) {
        controls.push(
          `<button type="button" class="st-chip" data-st-step-mode="${escapeHtml(
            key,
          )}" data-st-mode="tail">只看最新 ${STEP_LIMIT} 步</button>`,
        );
      } else if (shown.length < pool.length) {
        controls.push(
          `<button type="button" class="st-chip" data-st-step-mode="${escapeHtml(
            key,
          )}" data-st-mode="all">显示全部 ${pool.length} 步</button>`,
        );
      }
    }
    const events = this.state.showEvents ? turn.events : [];
    const entries = [
      ...events.map((event) => ({ kind: "event" as const, at: event.started_at, event })),
      ...shown.map((step) => ({ kind: "step" as const, at: step.started_at, step })),
    ].sort((left, right) => {
      const leftMs = Date.parse(left.at);
      const rightMs = Date.parse(right.at);
      if (Number.isFinite(leftMs) && Number.isFinite(rightMs)) return leftMs - rightMs;
      return 0;
    });
    const rows = entries
      .map((entry) =>
        entry.kind === "event"
          ? this.renderEvent(entry.event, turn)
          : this.renderStep(entry.step, turn),
      )
      .join("");
    return `${
      controls.length
        ? `<tr class="st-more-row"><td colspan="11"><div class="st-more">${controls.join("")}</div></td></tr>`
        : ""
    }${rows}`;
  }

  private renderEvent(event: TrajectoryStepStat, turn: TrajectoryTurnStat): string {
    const label =
      event.kind === "compaction" ? "压缩" : event.kind === "error" ? "错误" : "系统";
    return `
      <tr class="st-event-row">
        <td class="st-step-cell"><span class="st-event-tag">${label}</span><span class="st-step-clock">${clockOf(
          event.started_at,
        )}</span></td>
        <td class="st-step-clock">${escapeHtml(event.label || label)}</td>
        <td class="st-did" title="${escapeHtml(event.detail)}">${escapeHtml(
          event.detail || event.label || label,
        )}</td>
        <td class="is-num">${formatShortTokens(event.context_tokens)}</td>
        <td class="is-num">${formatShortTokens(event.output_tokens)}</td>
        <td class="is-num st-optional-cache">${percentText(event.cache_hit_rate)}</td>
        <td class="is-num st-optional-ttft">—</td>
        <td class="is-num">—</td>
        <td class="is-num st-optional-tps">—</td>
        <td class="is-num">${event.tool_ms === null ? "—" : `≈${shortDuration(event.tool_ms)}`}</td>
        <td class="st-time-cell">${timeTrack(
          event.wall_ms,
          null,
          event.tool_ms,
          Math.max(turn.wall_ms ?? 0, event.wall_ms ?? 0),
          `事件 ${formatDuration(event.wall_ms)}`,
        )}</td>
      </tr>`;
  }

  private renderStep(step: TrajectoryStepStat, turn: TrajectoryTurnStat): string {
    const open = this.state.openSteps.has(step.step_index);
    const calls = step.tool_calls
      .map(
        (call) =>
          `<span class="st-tool-pill">${escapeHtml(call.name)}${
            call.count > 1 ? ` ×${call.count}` : ""
          }</span>`,
      )
      .join("");
    const errors =
      step.tool_errors > 0
        ? `<span class="st-fail-pill">失败 ${step.tool_errors}</span>`
        : "";
    const pending =
      step.tool_pending > 0
        ? `<span class="st-marker is-warn">待返回 ${step.tool_pending}</span>`
        : "";
    const did = step.tool_calls.length
      ? `${calls}${errors}${pending}`
      : `<span class="st-did-label">回答</span>`;
    const detail = this.details.get(step.step_index);
    return `
      <tr class="st-step-row" data-st-step="${step.step_index}" data-st-turn="${escapeHtml(
        turnKey(turn),
      )}" tabindex="0">
        <td class="st-step-cell">
          <button type="button" class="st-toggle" data-st-toggle-step="${step.step_index}" aria-expanded="${open}">
            ${open ? "▾" : "▸"} 步骤 #${step.step_index}
          </button>
          ${pending}
        </td>
        <td class="st-step-clock">${clockOf(step.started_at)}</td>
        <td class="st-did" title="${escapeHtml(step.detail)}">${did}</td>
        <td class="is-num">${formatShortTokens(step.context_tokens)}</td>
        <td class="is-num">${formatShortTokens(step.output_tokens)}</td>
        <td class="is-num st-optional-cache">${percentText(step.cache_hit_rate)}</td>
        <td class="is-num st-optional-ttft">${step.ttft_ms === null ? "—" : `${step.timing_native ? "" : "≈"}${shortDuration(step.ttft_ms)}`}</td>
        <td class="is-num">${step.model_ms === null ? "—" : `${step.timing_native ? "" : "≈"}${shortDuration(step.model_ms)}`}</td>
        <td class="is-num st-optional-tps">${shortSpeed(step.tps)}</td>
        <td class="is-num">${step.tool_ms === null ? "—" : `≈${shortDuration(step.tool_ms)}`}</td>
        <td class="st-time-cell">${timeTrack(
          step.wall_ms,
          step.model_ms,
          step.tool_ms,
          Math.max(turn.wall_ms ?? 0, step.wall_ms ?? 0),
          `总用时 ≈${shortDuration(step.wall_ms)}${
            step.tool_calls.length
              ? ` · ${step.tool_calls.map((call) => `${call.name} ×${call.count}`).join(" ")}`
              : ""
          }`,
        )}</td>
      </tr>
      ${
        open
          ? `<tr class="st-step-detail"><td colspan="11">${this.renderStepDetail(
              step,
              detail,
            )}</td></tr>`
          : ""
      }`;
  }

  private renderStepDetail(
    step: TrajectoryStepStat,
    detail: TrajectoryStepDetail | null | undefined,
  ): string {
    const loading = this.loadingDetails.has(step.step_index);
    const body = loading
      ? `<div class="st-empty">正在读取详情…</div>`
      : detail === null
        ? `<div class="st-empty">详情不可用</div>`
        : detail === undefined
          ? ""
          : `${detail.text ? `<pre class="st-detail-text">${escapeHtml(detail.text)}</pre>` : ""}${
              detail.text_truncated ? `<div class="st-detail-note">正文已截断</div>` : ""
            }${
              detail.tool_calls.length
                ? `<div class="st-detail-calls">${detail.tool_calls
                    .map(
                      (call) =>
                        `<details class="st-call"><summary>${escapeHtml(
                          call.server && call.tool ? `${call.server}.${call.tool}` : call.name,
                        )}${
                          call.duration_ms !== null
                            ? ` · ≈${shortDuration(call.duration_ms)}`
                            : ""
                        }</summary>
                         <div class="st-call-label">参数</div>
                         <pre class="st-detail-text">${escapeHtml(call.args_text || "无参数")}</pre>
                         <div class="st-call-label">结果</div>
                         <pre class="st-detail-text">${escapeHtml(
                           call.result_text || call.error || "无结果",
                         )}</pre>
                         ${
                           call.subtools.length
                             ? `<div class="st-call-label">子调用</div>${call.subtools
                                 .map(
                                   (sub) =>
                                     `<pre class="st-detail-text is-sub">${escapeHtml(
                                       `${sub.name} · ${sub.result_text}`,
                                     )}</pre>`,
                                 )
                                 .join("")}`
                             : ""
                         }
                        </details>`,
                    )
                    .join("")}</div>`
                : ""
            }`;
    return `
      <div class="st-detail-head">
        <span class="st-detail-title">${escapeHtml(step.label)}</span>
        <span class="st-detail-meta">步骤 #${step.step_index} · ${escapeHtml(step.status || "—")}</span>
      </div>
      ${body || `<pre class="st-detail-text">${escapeHtml(step.detail || "无详情")}</pre>`}`;
  }

  private bindRows(): void {
    this.root.querySelectorAll<HTMLElement>("[data-st-toggle-turn]").forEach((button) => {
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        const key = button.dataset.stToggleTurn;
        if (!key) return;
        const latest = this.payload.stats.by_turn.at(-1);
        const open = this.turnOpen(key, latest !== undefined && turnKey(latest) === key);
        this.state.overrides.set(key, !open);
        this.render();
      });
    });
    this.root.querySelectorAll<HTMLElement>("[data-st-toggle-step]").forEach((button) => {
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        const index = Number(button.dataset.stToggleStep);
        if (!Number.isFinite(index)) return;
        if (this.state.openSteps.has(index)) {
          this.state.openSteps.delete(index);
          this.render();
          return;
        }
        this.state.openSteps.add(index);
        this.render();
        if (!this.details.has(index)) void this.loadDetail(index);
      });
    });
    this.root.querySelectorAll<HTMLElement>("[data-st-step]").forEach((row) => {
      row.addEventListener("click", (event) => {
        if ((event.target as HTMLElement | null)?.closest("button")) return;
        const index = Number(row.dataset.stStep);
        if (!Number.isFinite(index)) return;
        if (this.state.openSteps.has(index)) {
          this.state.openSteps.delete(index);
        } else {
          this.state.openSteps.add(index);
          if (!this.details.has(index)) void this.loadDetail(index);
        }
        this.render();
      });
    });
    this.root.querySelectorAll<HTMLElement>("[data-st-filter]").forEach((button) => {
      button.addEventListener("click", () => {
        const key = button.dataset.stFilter;
        const name = button.dataset.stFilterName;
        if (!key || !name) return;
        const current = this.state.stepFilters.get(key) ?? null;
        this.state.stepFilters.set(key, current === name ? null : name);
        this.render();
      });
    });
    this.root.querySelectorAll<HTMLElement>("[data-st-clear-filter]").forEach((button) => {
      button.addEventListener("click", () => {
        const key = button.dataset.stClearFilter;
        if (!key) return;
        this.state.stepFilters.set(key, null);
        this.render();
      });
    });
    this.root.querySelectorAll<HTMLElement>("[data-st-step-mode]").forEach((button) => {
      button.addEventListener("click", () => {
        const key = button.dataset.stStepMode;
        if (!key) return;
        this.state.stepModes.set(key, button.dataset.stMode === "all" ? "all" : "tail");
        this.render();
      });
    });
    this.root.querySelector<HTMLElement>("[data-st-older]")?.addEventListener("click", () => {
      this.state.visibleTurns = Math.min(
        this.payload.stats.by_turn.length,
        this.state.visibleTurns + TURN_PAGE,
      );
      this.render();
    });
  }

  private syncToolbar(): void {
    const button = this.root.querySelector<HTMLElement>("[data-st-expand]");
    if (button) button.textContent = this.state.expand === "all" ? "折叠全部" : "展开全部";
    this.root.querySelectorAll<HTMLElement>("[data-st-context]").forEach((element) => {
      element.classList.toggle(
        "is-active",
        element.dataset.stContext === this.state.contextMode,
      );
    });
  }

  setProjectRoot(projectRoot: string | null): void {
    if (projectRoot === this.projectRoot) return;
    this.projectRoot = projectRoot;
    this.payload = emptyTrajectoryPayload();
    this.details.clear();
    this.loadingDetails.clear();
    this.state.overrides.clear();
    this.state.openSteps.clear();
    this.state.stepModes.clear();
    this.state.stepFilters.clear();
    this.state.visibleTurns = TURN_PAGE;
    const body = this.root.querySelector<HTMLElement>("[data-st-body]");
    if (body) body.innerHTML = `<div class="st-empty">正在读取统计…</div>`;
    void this.refresh();
  }

  setApp(app: App | null): void {
    if (app === this.app) return;
    this.app = app;
    if (app) void this.refresh();
  }

  dispose(): void {
    this.disposed = true;
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.root.replaceChildren();
  }
}
