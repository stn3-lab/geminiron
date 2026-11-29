import type {
  GateStatus,
  Granularity,
  HealthSummary,
  VerificationCheckStatus,
} from "./contract";
import type { FlowEdge, FlowNode, FlowRouter } from "./flow";
import { AGY_ROOT_ID, mountFlowRouter } from "./flow";
import {
  cacheTone,
  escapeHtml,
  formatCost,
  formatCount,
  formatElapsedCompact,
  formatPercent,
  formatTokens,
  gateLabel,
  gateSymbol,
  normalizeRate,
  reviewLabel,
  verificationChips,
} from "./format";
import {
  granularityLabel,
  jobElapsed,
  jobTitle,
  phaseLabel,
  sideStatusLabel,
  statusKind,
  summaryPreview,
  vendorLabel,
} from "./labels";
import type { ActiveProject, BatchInfo, BatchScope, Job, ProjectInfo } from "./model";
import { mountOrbs, renderOrb, updateOrb } from "./orbs";
import type { OrbState } from "./orbs";
import { CockpitController } from "./cockpit/cockpitView";
import type { CockpitAdapter, CockpitState } from "./cockpit/cockpitContract";
import { mountEmbeddedContextMonitor } from "./monitorView";
import type { ContextMonitorView } from "./monitorView";
import type { App } from "@modelcontextprotocol/ext-apps";

export type InspectorTab = "overview" | "files" | "logs";

export interface SidePanelView {
  jobs: Job[];
  visibleJobs: Job[];
  projects: ProjectInfo[];
  batches: BatchInfo[];
  activeProject: ActiveProject;
  projectRoot?: string | null;
  projectPinned?: boolean;
  batchScope: BatchScope;
  activeBatchId: string;
  granularity: Granularity;
  health: HealthSummary | null;
  projectHealth: HealthSummary | null;
  graph: { nodes: FlowNode<Job>[]; edges: FlowEdge[] };
  selectedJob: Job | null;
  selectedTab: InspectorTab;
  topologyCollapsed: boolean;
  hostCanMessage: boolean;
  busyActions: ReadonlySet<string>;
  armedAction: string | null;
  notice: string;
  noticeKind: "info" | "success" | "danger";
  toolError: string;
  /** Pre-normalized cockpit state pushed by the host, when available. */
  cockpitState?: CockpitState | null;
  /** Adapter that lets the embedded cockpit drive the host (0-Token actions). */
  cockpitAdapter?: CockpitAdapter;
  /** Which side-panel sub-view is active: the cockpit or the full node list. */
  cockpitView?: "cockpit" | "nodes";
  /** Host callback when the user toggles the sub-view. */
  onCockpitViewChange?: (view: "cockpit" | "nodes") => void;
  /** The connected host app, used to mount the shared Context & Usage body. */
  app?: App;
  /** Sticky-bar refresh: re-fetch dashboard + telemetry in place. */
  onRefresh?: () => void;
}

type Tone = "good" | "warn" | "bad" | "muted";

interface TopologyRefs {
  element: HTMLElement;
  orb: HTMLCanvasElement | null;
  status: HTMLElement | null;
  meta: HTMLElement | null;
  gate: HTMLElement | null;
}

interface TaskRowRefs {
  element: HTMLElement;
  orb: HTMLCanvasElement | null;
  title: HTMLElement | null;
  time: HTMLElement | null;
  meta: HTMLElement | null;
  badges: HTMLElement | null;
  badgeSignature: string;
}

const KNOWN_GATE_KEYS = new Set(["unit", "type", "build", "scope", "review"]);
const VERIFIED_STATUSES = new Set(["passed", "failed", "warning"]);

/* ------------------------------------------------------------------ *
 * Shared copy helpers — natural Chinese, never raw internal slugs
 * ------------------------------------------------------------------ */

function healthState(health: HealthSummary | null): { label: string; tone: Tone } {
  if (!health) return { label: "暂无数据", tone: "muted" };
  if (health.loopTrippedJobs > 0) return { label: `${health.loopTrippedJobs} 项熔断`, tone: "bad" };
  if (health.warningJobs > 0) return { label: `${health.warningJobs} 项预警`, tone: "warn" };
  return { label: "正常", tone: "good" };
}

function gateTotals(health: HealthSummary | null): number {
  if (!health) return 0;
  return health.gateVerifiedTotal;
}

function cleanLoopReason(job: Job): string {
  const raw = job.loopWarningReason
    .replace(/\s*\[[^\]]*\]\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const fallback =
    job.loopHealth === "tripped"
      ? "连续错误或重复动作触发了循环保护，任务已暂停。"
      : "检测到重复动作或错误增多，请留意该任务。";
  // Drop internal English/slug payloads rather than leaking implementation detail.
  if (!raw || /^[\x00-\x7F\s\-_.,:;!?()[\]/|]+$/.test(raw)) return fallback;
  return raw;
}

function nodeElapsed(node: FlowNode<Job>): number {
  return node.attempts.reduce((total, attempt) => total + jobElapsed(attempt), 0);
}

function originOrbState(nodes: readonly FlowNode<Job>[]): OrbState {
  const states = nodes.map((node) => node.orbState);
  if (states.includes("stalled")) return "stalled";
  if (states.includes("failed")) return "failed";
  if (states.includes("slow_warn")) return "slow_warn";
  if (states.includes("executing")) return "executing";
  if (states.includes("thinking")) return "thinking";
  if (states.length && states.every((value) => value === "completed")) return "completed";
  if (states.includes("queued")) return "queued";
  return "completed";
}

function topologyKeyFor(nodes: readonly FlowNode<Job>[], edges: readonly FlowEdge[]): string {
  return `${nodes.map((node) => `${node.id}:${node.depth}`).join(",")}|${edges
    .map((edge) => `${edge.id}:${edge.kind}`)
    .join(",")}`;
}

function primaryGate(job: Job): { tone: "passed" | "warning" | "failed"; symbol: string; title: string } | null {
  const verification = job.verification;
  if (!verification || verification.gateStatus === "unverified") return null;
  const chips = verificationChips(verification, 6);
  const failed = verification.gateStatus === "failed" || chips.some((chip) => chip.status === "failed");
  if (failed) return { tone: "failed", symbol: "✕", title: "存在未通过的验收项" };
  const warning = verification.gateStatus === "warning" || chips.some((chip) => chip.status === "warning");
  if (warning) return { tone: "warning", symbol: "!", title: "验收存在预警" };
  const passed = verification.gateStatus === "passed" || chips.some((chip) => chip.status === "passed");
  if (passed) return { tone: "passed", symbol: "✓", title: "验收通过" };
  return null;
}

/* ------------------------------------------------------------------ *
 * Task list atoms
 * ------------------------------------------------------------------ */

function taskMetaText(job: Job): string {
  const parts = [vendorLabel(job.vendor)];
  const telemetry = job.telemetry;
  if (telemetry?.hasData) {
    parts.push(formatTokens(telemetry.totalTokens));
    const rate = normalizeRate(telemetry.cacheHitRate);
    if (rate !== null) parts.push(`${formatPercent(rate)} 缓存`);
    parts.push(`${formatCount(telemetry.turns)} 轮`);
  } else {
    parts.push(phaseLabel(job.phase));
  }
  return parts.join(" · ");
}

function taskBadgesMarkup(job: Job): string {
  const badges: string[] = [];
  if (job.loopHealth === "tripped") {
    badges.push(`<span class="side-badge is-bad">已熔断</span>`);
  } else if (job.loopHealth === "warning") {
    badges.push(`<span class="side-badge is-warn">循环预警</span>`);
  }
  if (statusKind(job.status) === "issues") {
    const timedOut = /timeout|timed_out|time_out/.test(job.status.toLowerCase());
    badges.push(`<span class="side-badge is-bad">${timedOut ? "已超时" : "执行失败"}</span>`);
  }
  const seen = new Set<string>();
  if (job.verification?.gateStatus === "unverified") return badges.join("");
  for (const chip of verificationChips(job.verification, 6)) {
    if (!KNOWN_GATE_KEYS.has(chip.key) || !VERIFIED_STATUSES.has(chip.status)) continue;
    if (seen.has(chip.label)) continue;
    seen.add(chip.label);
    if (chip.key === "review") {
      const label =
        chip.status === "passed" ? "审查通过" : chip.status === "failed" ? "审查未通过" : "审查待定";
      const tone = chip.status === "passed" ? "is-pass" : chip.status === "failed" ? "is-bad" : "is-warn";
      badges.push(`<span class="side-badge ${tone}">${label}</span>`);
      continue;
    }
    const tone = chip.status === "passed" ? "is-pass" : chip.status === "failed" ? "is-bad" : "is-warn";
    badges.push(`<span class="side-badge ${tone}">${escapeHtml(chip.label)} ${gateSymbol(chip.status)}</span>`);
    if (badges.length >= 3) break;
  }
  return badges.join("");
}

function taskRowMarkup(job: Job): string {
  return `
    <article class="side-task-row" data-side-task="${escapeHtml(job.id)}" data-job-id="${escapeHtml(job.id)}" data-vendor="${job.vendor}" tabindex="0" role="button">
      <div class="side-task-orb">${renderOrb({ state: job.orbState, vendor: job.vendor, provider: job.modelProvider, size: 26, key: `task:${job.id}` })}</div>
      <div class="side-task-body">
        <div class="side-task-line1">
          <span class="side-task-title" data-task-title>${escapeHtml(jobTitle(job))}</span>
          <span class="side-task-time" data-task-time></span>
        </div>
        <div class="side-task-line2">
          <span class="side-task-meta" data-task-meta></span>
          <span class="side-task-badges" data-task-badges></span>
        </div>
      </div>
      <span class="side-task-chevron" aria-hidden="true">›</span>
    </article>`;
}

function updateGateDot(element: HTMLElement | null, job: Job): void {
  if (!element) return;
  const gate = primaryGate(job);
  if (!gate) {
    element.hidden = true;
    element.className = "side-gate-dot";
    element.textContent = "";
    element.removeAttribute("title");
    return;
  }
  element.hidden = false;
  element.className = `side-gate-dot is-${gate.tone}`;
  element.textContent = gate.symbol;
  element.title = gate.title;
}

function gateDotMarkup(job: Job): string {
  const gate = primaryGate(job);
  if (!gate) return `<span class="side-gate-dot" data-topology-gate hidden></span>`;
  return `<span class="side-gate-dot is-${gate.tone}" data-topology-gate title="${escapeHtml(gate.title)}">${gate.symbol}</span>`;
}

/* ------------------------------------------------------------------ *
 * Hero topology — fixed-height clipping was the root cause of the
 * "AGY only" render: keep the stage free-flowing and never flex-shrink.
 * ------------------------------------------------------------------ */

function topologyPillMarkup(node: FlowNode<Job>): string {
  const job = node.latest;
  return `
    <article class="worker-pill side-orb-pill" data-flow-node="${escapeHtml(node.id)}" data-job-id="${escapeHtml(job.id)}" data-vendor="${job.vendor}" tabindex="0" role="button" aria-label="查看 ${escapeHtml(jobTitle(job))}">
      <span class="flow-port port-entry" data-port-node="${escapeHtml(node.id)}" data-port-kind="entry" aria-hidden="true"></span>
      <span class="flow-port port-exit" data-port-node="${escapeHtml(node.id)}" data-port-kind="exit" aria-hidden="true"></span>
      <div class="side-flow-orb">${renderOrb({ state: job.orbState, vendor: job.vendor, provider: job.modelProvider, size: 34, key: `topology:${node.id}` })}</div>
      <div class="side-orb-copy">
        <span class="side-orb-status" data-topology-status>${escapeHtml(sideStatusLabel(job))}</span>
        <span class="side-orb-meta mono" data-topology-meta>${escapeHtml(vendorLabel(job.vendor))} · ${escapeHtml(formatElapsedCompact(nodeElapsed(node)))}</span>
      </div>
      ${gateDotMarkup(job)}
    </article>`;
}
function topologyMarkup(nodes: readonly FlowNode<Job>[]): string {
  const byDepth = new Map<number, FlowNode<Job>[]>();
  for (const node of nodes) byDepth.set(node.depth, [...(byDepth.get(node.depth) ?? []), node]);
  return `
    <div class="side-flow">
      <div class="side-origin-wrap">
        <div class="origin-node side-origin" data-flow-node="${AGY_ROOT_ID}" data-vendor="agy" aria-label="AGY 调度器">
          <span class="flow-port port-exit" data-port-node="${AGY_ROOT_ID}" data-port-kind="exit" aria-hidden="true"></span>
          <div class="origin-orb side-origin-orb">${renderOrb({ state: originOrbState(nodes), vendor: "agy", size: 34, key: "side:__agy_root__" })}</div>
          <span class="side-origin-label mono">AGY</span>
        </div>
      </div>
      <div class="side-tiers">
        ${[...byDepth.entries()]
          .sort(([left], [right]) => left - right)
          .map(
            ([depth, column]) => `
              <section class="side-tier" data-depth="${depth}" aria-label="协作层 ${depth + 1}">
                <div class="side-orb-grid">${column.map(topologyPillMarkup).join("")}</div>
              </section>`,
          )
          .join("")}
      </div>
    </div>`;
}

function emptyTopologyMarkup(): string {
  return `
    <div class="side-topology-empty">
      <div>${renderOrb({ state: "queued", vendor: "agy", size: 40, key: "side:__empty__" })}</div>
      <span>暂无协作拓扑</span>
    </div>`;
}

/* ------------------------------------------------------------------ *
 * Health strip
 * ------------------------------------------------------------------ */

function healthStripMarkup(): string {
  return `
    <div class="side-strip-cell">
      <span class="side-strip-label">Token</span>
      <strong class="side-strip-value mono" data-strip-token>—</strong>
    </div>
    <div class="side-strip-cell">
      <span class="side-strip-label">缓存命中</span>
      <strong class="side-strip-value mono" data-strip-cache>—</strong>
      <span class="side-strip-bar"><i class="tone-muted" data-strip-cache-fill></i></span>
    </div>
    <div class="side-strip-cell">
      <span class="side-strip-label">健康状态</span>
      <button class="side-strip-value side-strip-health tone-muted" type="button" data-strip-health>暂无数据</button>
    </div>
    <div class="side-strip-cell">
      <span class="side-strip-label">验收</span>
      <strong class="side-strip-value mono tone-muted" data-strip-gate>—</strong>
    </div>`;
}

/* ------------------------------------------------------------------ *
 * Detail view
 * ------------------------------------------------------------------ */

function detailMeta(job: Job): string {
  return `${vendorLabel(job.vendor)} · ${job.modelLabel} · ${phaseLabel(job.phase)}阶段 · 耗时 ${formatElapsedCompact(jobElapsed(job))}`;
}

function fileCount(job: Job): number {
  return job.verification?.diffScope?.filesChanged ?? job.changedFiles.length;
}

function tabsMarkup(job: Job, selected: InspectorTab): string {
  const count = fileCount(job);
  const tabs: { key: InspectorTab; label: string }[] = [
    { key: "overview", label: "概览" },
    { key: "files", label: "改动" },
    { key: "logs", label: "日志" },
  ];
  return tabs
    .map(({ key, label }) => {
      const countMark = key === "files" ? `<span class="detail-tab-count" data-detail-file-count>${count ? ` (${count})` : ""}</span>` : "";
      return `<button class="detail-tab${selected === key ? " is-active" : ""}" type="button" role="tab" data-inspector-tab="${key}" aria-selected="${selected === key}">${label}${countMark}</button>`;
    })
    .join("");
}

function actionButton(
  key: string,
  label: string,
  view: SidePanelView,
  job: Job,
  tone: "normal" | "danger" | "quiet" = "normal",
): string {
  const busy = view.busyActions.has(`${job.id}:${key}`);
  const armed = view.armedAction === `${job.id}:${key}`;
  const attr = key === "cross_review" ? `data-request-review="${escapeHtml(job.id)}"` : `data-action="${key}" data-job-id="${escapeHtml(job.id)}"`;
  const toneClass = tone === "danger" ? " is-danger" : tone === "quiet" ? " is-quiet" : "";
  return `<button class="detail-action${toneClass}${armed ? " armed" : ""}" type="button" ${attr} ${busy ? "disabled" : ""}>${busy ? "处理中…" : armed ? "再次确认" : label}</button>`;
}

function actionsMarkup(job: Job, view: SidePanelView): string {
  const kind = statusKind(job.status);
  const buttons: string[] = [];
  if (kind === "running") buttons.push(actionButton("cancel", "取消", view, job, "danger"));
  if (kind === "done" && job.worktreeStatus === "isolated") {
    buttons.push(actionButton("merge_worktree", "合并分支", view, job));
  }
  if (job.worktreeStatus === "isolated" && kind !== "running") {
    buttons.push(actionButton("cleanup_worktree", "清理", view, job, "quiet"));
  }
  const review = job.verification?.review;
  const role = job.role.toLowerCase();
  if (kind === "done" && role === "implementer" && !review?.crossReviewed && view.hostCanMessage) {
    buttons.push(actionButton("cross_review", "交叉审查", view, job));
  }
  return buttons.join("");
}

function detailShellMarkup(job: Job, view: SidePanelView): string {
  return `
    <div class="detail-subheader">
      <button class="detail-back" type="button" data-back-overview>← 返回总览</button>
      <span class="detail-state state-${statusKind(job.status)}${
        job.loopHealth === "tripped" ? " is-tripped" : job.loopHealth === "warning" ? " is-warning" : ""
      }" data-detail-status>${escapeHtml(sideStatusLabel(job))}</span>
    </div>
    <div class="detail-hero">
      <div class="detail-orb">${renderOrb({ state: job.orbState, vendor: job.vendor, provider: job.modelProvider, size: 38, key: `detail:${job.id}` })}</div>
      <div class="detail-hero-copy">
        <h2 class="detail-title" data-detail-title>${escapeHtml(jobTitle(job))}</h2>
        <div class="detail-meta" data-detail-meta>${escapeHtml(detailMeta(job))}</div>
      </div>
    </div>
    <div class="detail-actions" data-detail-actions>${actionsMarkup(job, view)}</div>
    <div class="detail-tabs" role="tablist" aria-label="任务详情">${tabsMarkup(job, view.selectedTab)}</div>
    <div class="detail-panel" data-inspector-panel></div>`;
}

function kvMarkup(label: string, key: string, value: string, title = ""): string {
  const titleAttr = title ? ` title="${escapeHtml(title)}"` : "";
  return `<div class="detail-kv"><span>${escapeHtml(label)}</span><strong class="mono" data-detail-tel="${key}"${titleAttr}>${escapeHtml(value)}</strong></div>`;
}

function telemetryValues(job: Job): Record<string, string> {
  const telemetry = job.telemetry;
  if (!telemetry?.hasData) {
    return { input: "—", cached: "—", net: "—", output: "—", turns: "—", cost: "—" };
  }
  const costText =
    telemetry.costUsd !== null
      ? `${formatCount(telemetry.totalErrors)} / ${formatCost(telemetry.costUsd)}`
      : `${formatCount(telemetry.totalErrors)} 次`;
  return {
    input: formatTokens(telemetry.inputTokens),
    cached: formatPercent(telemetry.cacheHitRate),
    net: formatTokens(telemetry.netNewInputTokens),
    output: formatTokens(telemetry.outputTokens),
    turns: `${formatCount(telemetry.turns)} / ${formatCount(telemetry.toolCalls)}`,
    cost: costText,
  };
}

function checkLabel(check: { name: string; label: string }): string {
  const label = (check.label || check.name).trim();
  if (/[一-鿿]/.test(label)) return label;
  const name = check.name.toLowerCase();
  if (/test|unit|spec|pytest|vitest|jest/.test(name)) return "单测";
  if (/type|tsc|mypy|pyright/.test(name)) return "类型检查";
  if (/build|bundle|compile/.test(name)) return "构建";
  if (/lint|format/.test(name)) return "规范检查";
  if (/scope|diff|path/.test(name)) return "改动范围";
  if (/review|cross/.test(name)) return "审查";
  return "验收检查";
}

function checkRow(
  label: string,
  status: VerificationCheckStatus | GateStatus,
  value: string,
  detail = "",
): string {
  const detailMark = detail
    ? `<span class="detail-check-detail" title="${escapeHtml(detail)}">${escapeHtml(detail)}</span>`
    : "";
  return `
    <div class="detail-check" data-status="${status}">
      <span class="detail-check-icon" aria-hidden="true">${gateSymbol(status)}</span>
      <span class="detail-check-label">${escapeHtml(label)}</span>
      <span class="detail-check-state">${escapeHtml(value)}</span>
      ${detailMark}
    </div>`;
}

function checksMarkup(job: Job): string {
  const verification = job.verification;
  if (!verification) return `<div class="detail-empty">暂无验收数据</div>`;
  const rows: string[] = [];
  for (const check of verification.checks) {
    if (check.status === "unknown") continue;
    if (/scope|diff/i.test(check.name)) continue; // rendered structurally below
    rows.push(checkRow(checkLabel(check), check.status, gateLabel(check.status), check.detail));
  }
  const scope = verification.diffScope;
  if (scope) {
    const outside = scope.outsideAllowedPaths;
    const status = outside.length ? "warning" : "passed";
    const value = `${formatCount(scope.filesChanged)} 个文件 · +${formatCount(scope.insertions)} / -${formatCount(scope.deletions)}`;
    rows.push(checkRow("改动范围", status, value, outside.length ? `范围外：${outside.join("、")}` : ""));
  }
  const review = verification.review;
  if (review && review.status !== "not_required") {
    const status =
      review.status === "approved" ? "passed" : review.status === "changes_requested" ? "failed" : "warning";
    const reviewer = review.reviewerExecutor || "AGY";
    rows.push(checkRow("交叉审查", status, `${reviewer} · ${reviewLabel(review.status)}`, review.summary || ""));
  } else {
    rows.push(checkRow("交叉审查", "unknown", "未交叉审查"));
  }
  if (!rows.length) return `<div class="detail-empty">暂无可验收的检查项</div>`;
  return rows.join("");
}

function checksSignature(job: Job): string {
  const verification = job.verification;
  return JSON.stringify({
    gate: verification?.gateStatus ?? null,
    checks: verification?.checks ?? null,
    diff: verification?.diffScope ?? null,
    review: verification?.review ?? null,
  });
}

function filesSignature(job: Job): string {
  return JSON.stringify({ files: job.changedFiles, diff: job.verification?.diffScope ?? null });
}

function fileStatus(file: { status: string }): { mark: string; className: string } {
  const raw = (file.status || "M").trim().toUpperCase();
  if (raw.startsWith("A") || raw.includes("ADD")) return { mark: "A", className: "is-added" };
  if (raw.startsWith("D") || raw.includes("DEL")) return { mark: "D", className: "is-deleted" };
  if (raw.startsWith("R") || raw.includes("REN")) return { mark: "R", className: "is-modified" };
  return { mark: "M", className: "is-modified" };
}

function filesMarkup(job: Job): string {
  const scope = job.verification?.diffScope;
  const files = job.changedFiles;
  const header = scope
    ? `${formatCount(scope.filesChanged)} 个文件 · +${formatCount(scope.insertions)} / -${formatCount(scope.deletions)}`
    : `${formatCount(files.length)} 个文件`;
  const headerMarkup = `<div class="detail-files-header mono">${escapeHtml(header)}</div>`;
  if (!files.length) return `${headerMarkup}<div class="detail-empty">暂无改动文件</div>`;
  const rows = files
    .map((file) => {
      const status = fileStatus(file);
      const diff = [
        file.additions === null ? "" : `<b class="diff-add">+${formatCount(file.additions)}</b>`,
        file.deletions === null ? "" : `<b class="diff-del">-${formatCount(file.deletions)}</b>`,
      ]
        .filter(Boolean)
        .join("");
      return `
        <div class="detail-file">
          <span class="file-status ${status.className}">${status.mark}</span>
          <code class="file-path">${escapeHtml(file.path)}</code>
          <span class="file-diff">${diff}</span>
        </div>`;
    })
    .join("");
  return `${headerMarkup}<div class="detail-file-list">${rows}</div>`;
}

function renderMarkdownLite(source: string): string {
  const escaped = escapeHtml(source.trim());
  if (!escaped) return "";
  const inline = (text: string): string =>
    text
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, "$1<em>$2</em>");
  const html: string[] = [];
  let list: "ul" | "ol" | null = null;
  let paragraph: string[] = [];
  const flushParagraph = (): void => {
    if (paragraph.length) {
      html.push(`<p>${inline(paragraph.join(" "))}</p>`);
      paragraph = [];
    }
  };
  const closeList = (): void => {
    if (list) {
      html.push(`</${list}>`);
      list = null;
    }
  };
  for (const rawLine of escaped.split("\n")) {
    const line = rawLine.replace(/\s+$/, "");
    if (!line.trim()) {
      flushParagraph();
      closeList();
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      flushParagraph();
      closeList();
      html.push(`<h4>${inline(heading[2])}</h4>`);
      continue;
    }
    const bullet = line.match(/^\s*[-*+]\s+(.*)$/);
    if (bullet) {
      flushParagraph();
      if (list !== "ul") {
        closeList();
        html.push("<ul>");
        list = "ul";
      }
      html.push(`<li>${inline(bullet[1])}</li>`);
      continue;
    }
    const ordered = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (ordered) {
      flushParagraph();
      if (list !== "ol") {
        closeList();
        html.push("<ol>");
        list = "ol";
      }
      html.push(`<li>${inline(ordered[1])}</li>`);
      continue;
    }
    closeList();
    paragraph.push(line.trim());
  }
  flushParagraph();
  closeList();
  return html.join("");
}

function overviewPanelMarkup(job: Job): string {
  const telemetry = job.telemetry;
  const values = telemetryValues(job);
  const calloutActive = job.loopHealth !== "ok";
  const calloutTone = job.loopHealth === "tripped" ? " is-tripped" : "";
  const calloutTitle = job.loopHealth === "tripped" ? "循环已熔断" : "循环预警";
  const cacheTitle = telemetry?.hasData ? `缓存 ${formatTokens(telemetry.cachedInputTokens)}` : "";
  return `
    <div class="detail-callout${calloutTone}" data-detail-callout ${calloutActive ? "" : "hidden"}>
      <strong data-detail-callout-title>${calloutTitle}</strong>
      <span data-detail-callout-reason>${escapeHtml(cleanLoopReason(job))}</span>
    </div>
    <section class="detail-section">
      <div class="detail-section-title">遥测</div>
      <div class="detail-kv-grid">
        ${kvMarkup("总输入", "input", values.input)}
        ${kvMarkup("缓存命中", "cached", values.cached, cacheTitle)}
        ${kvMarkup("净新增", "net", values.net)}
        ${kvMarkup("输出", "output", values.output)}
        ${kvMarkup("轮次 / 调用", "turns", values.turns)}
        ${kvMarkup("报错 / 费用", "cost", values.cost)}
      </div>
    </section>
    <section class="detail-section">
      <div class="detail-section-title">验收</div>
      <div class="detail-checks" data-detail-checks>${checksMarkup(job)}</div>
    </section>
    <section class="detail-section">
      <div class="detail-section-title">摘要</div>
      <div class="markdown" data-detail-summary>${renderMarkdownLite(summaryPreview(job))}</div>
    </section>`;
}

function logText(job: Job): string {
  const chunks: string[] = [];
  if (job.logs.stdout.length) chunks.push(job.logs.stdout.join("\n"));
  if (job.logs.stderr.length) chunks.push(`[stderr]\n${job.logs.stderr.join("\n")}`);
  if (!chunks.length) return "暂无日志输出。";
  return chunks.join("\n\n").split("\n").slice(-200).join("\n");
}

function logsMarkup(job: Job): string {
  return `<pre class="detail-log" data-log-tail>${escapeHtml(logText(job))}</pre>`;
}

/* ------------------------------------------------------------------ *
 * Shell
 * ------------------------------------------------------------------ */

function shellMarkup(): string {
  return `
    <div class="side-shell" data-side-view="overview">
      <header class="side-topbar">
        <div class="side-crumbs">
          <span class="side-crumb"><select class="side-crumb-select" data-project-select aria-label="选择项目"></select></span>
          <span class="side-crumb-sep" aria-hidden="true">/</span>
          <span class="side-crumb"><select class="side-crumb-select" data-batch-select aria-label="选择批次"></select></span>
        </div>
        <div class="side-topbar-right">
          <button class="side-toggle" type="button" data-toggle-cockpit aria-pressed="false" title="切换驾驶舱与完整节点列表">⇄ 节点</button>
          <span class="side-live" data-side-live><i class="side-live-dot" aria-hidden="true"></i><span data-side-live-text>空闲</span></span>
          <button class="side-refresh" type="button" data-refresh-now aria-label="刷新" title="刷新">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.2 6.6A5.4 5.4 0 1 0 13 10.2"/><path d="M13.4 3v3.8H9.6"/></svg>
          </button>
        </div>
      </header>
      <div class="side-body" data-side-body>
        <section class="side-cockpit" data-side-cockpit aria-label="GeminIron 驾驶舱"></section>
        <div class="side-message-slot" data-side-messages></div>
        <div class="side-view side-overview" data-side-overview>
          <section class="side-hero" data-side-hero aria-label="Thinking Orbs 拓扑">
            <svg class="flow-lines" aria-hidden="true" preserveAspectRatio="none"></svg>
            <div class="side-hero-inner" data-side-flow-slot></div>
          </section>
          <section class="side-strip" data-side-health aria-label="本批次健康与验收"></section>
          <section class="side-tasks" aria-label="任务列表">
            <div class="side-section-label">
              <span>任务 · <b data-task-count>0</b></span>
              <span class="side-tag" data-task-granularity>均衡</span>
            </div>
            <div class="side-task-list" data-side-task-list></div>
          </section>
        </div>
        <div class="side-view side-detail" data-side-detail hidden></div>
      </div>
    </div>`;
}

function projectOptions(view: SidePanelView): string {
  const projects = new Map(view.projects.map((project) => [project.projectRoot, project]));
  const activeRoot = view.activeProject.projectRoot;
  if (activeRoot && activeRoot !== "__all__" && !projects.has(activeRoot)) {
    projects.set(activeRoot, {
      projectRoot: activeRoot,
      projectName: view.activeProject.projectName || activeRoot.split(/[\\/]/).pop() || activeRoot,
      running: 0,
      total: 0,
      updatedAt: null,
    });
  }
  const entries = [...projects.values()].sort(
    (left, right) =>
      Number(right.running > 0) - Number(left.running > 0) || left.projectName.localeCompare(right.projectName),
  );
  return [
    `<option value="__all__">全部项目</option>`,
    ...entries.map(
      (project) =>
        `<option value="${escapeHtml(project.projectRoot)}">${escapeHtml(project.projectName)}</option>`,
    ),
  ].join("");
}

function batchOptions(view: SidePanelView): string {
  return [
    `<option value="__all__">全部批次</option>`,
    ...view.batches.map(
      (batch) => `<option value="${escapeHtml(batch.id)}">${escapeHtml(batch.title)}</option>`,
    ),
  ].join("");
}

/* ------------------------------------------------------------------ *
 * Component
 * ------------------------------------------------------------------ */

export class SidePanel {
  private readonly root: HTMLElement;
  private readonly shell: HTMLElement;
  private readonly body: HTMLElement;
  private readonly overview: HTMLElement;
  private readonly detail: HTMLElement;
  private readonly projectSelect: HTMLSelectElement;
  private readonly batchSelect: HTMLSelectElement;
  private readonly heroStage: HTMLElement;
  private readonly flowSlot: HTMLElement;
  private readonly taskList: HTMLElement;
  private readonly health: HTMLElement;
  private readonly messages: HTMLElement;
  private readonly cockpitSlot: HTMLElement;
  private readonly toggleBtn: HTMLButtonElement;
  private cockpit: CockpitController | null = null;
  private cockpitAdapter: CockpitAdapter | null = null;
  private telemetry: ContextMonitorView | null = null;
  private telemetryHost: HTMLElement | null = null;
  private telemetryApp: App | null = null;
  private telemetryProjectRoot: string | null = null;
  private telemetryProjectPinned = false;
  private onRefresh: (() => void) | undefined;
  private currentView: "cockpit" | "nodes" = "cockpit";
  private onViewChange: ((view: "cockpit" | "nodes") => void) | undefined;

  private topologyRefs = new Map<string, TopologyRefs>();
  private taskRows = new Map<string, TaskRowRefs>();
  private topologyKey = "";
  private flowRouter: FlowRouter | null = null;
  private projectOptionsKey = "";
  private batchOptionsKey = "";
  private detailOpen = false;
  private detailJobId = "";
  private detailTab: InspectorTab | null = null;
  private detailPanelKey = "";
  private checksKey = "";
  private summaryKey: string | null = null;
  private filesKey = "";
  private logValue = "";

  constructor(root: HTMLElement) {
    this.root = root;
    root.innerHTML = shellMarkup();
    const shell = root.querySelector<HTMLElement>(".side-shell");
    const body = root.querySelector<HTMLElement>("[data-side-body]");
    const overview = root.querySelector<HTMLElement>("[data-side-overview]");
    const detail = root.querySelector<HTMLElement>("[data-side-detail]");
    const projectSelect = root.querySelector<HTMLSelectElement>("[data-project-select]");
    const batchSelect = root.querySelector<HTMLSelectElement>("[data-batch-select]");
    const heroStage = root.querySelector<HTMLElement>("[data-side-hero]");
    const flowSlot = root.querySelector<HTMLElement>("[data-side-flow-slot]");
    const taskList = root.querySelector<HTMLElement>("[data-side-task-list]");
    const health = root.querySelector<HTMLElement>("[data-side-health]");
    const messages = root.querySelector<HTMLElement>("[data-side-messages]");
    const cockpitSlot = root.querySelector<HTMLElement>("[data-side-cockpit]");
    const toggleBtn = root.querySelector<HTMLButtonElement>("[data-toggle-cockpit]");
    if (
      !shell ||
      !body ||
      !overview ||
      !detail ||
      !projectSelect ||
      !batchSelect ||
      !heroStage ||
      !flowSlot ||
      !taskList ||
      !health ||
      !messages ||
      !cockpitSlot ||
      !toggleBtn
    ) {
      throw new Error("Side panel shell could not be mounted");
    }
    this.shell = shell;
    this.body = body;
    this.overview = overview;
    this.detail = detail;
    this.projectSelect = projectSelect;
    this.batchSelect = batchSelect;
    this.heroStage = heroStage;
    this.flowSlot = flowSlot;
    this.taskList = taskList;
    this.health = health;
    this.messages = messages;
    this.cockpitSlot = cockpitSlot;
    this.toggleBtn = toggleBtn;
    this.health.innerHTML = healthStripMarkup();
    toggleBtn.addEventListener("click", () => {
      this.currentView = this.currentView === "cockpit" ? "nodes" : "cockpit";
      this.onViewChange?.(this.currentView);
      this.applyCockpitView();
    });
  }

  /* --------------------------- cockpit ----------------------------- */

  private syncCockpit(view: SidePanelView): void {
    this.onViewChange = view.onCockpitViewChange;
    this.currentView = view.cockpitView ?? this.currentView;
    if (view.app) this.telemetryApp = view.app;
    const projectRoot = view.projectRoot ?? view.activeProject.projectRoot ?? null;
    const projectPinned = Boolean(view.projectPinned);
    if (projectRoot !== this.telemetryProjectRoot || projectPinned !== this.telemetryProjectPinned) {
      this.telemetryProjectRoot = projectRoot;
      this.telemetryProjectPinned = projectPinned;
      this.telemetry?.setProjectRoot(projectRoot, projectPinned);
      this.cockpit?.setProjectRoot(projectRoot);
    }
    this.onRefresh = view.onRefresh;
    this.syncTelemetryMount();
    if (view.cockpitAdapter && view.cockpitState) {
      if (!this.cockpit || this.cockpitAdapter !== view.cockpitAdapter) {
        this.cockpit?.dispose();
        // The old telemetry poller lives inside the old cockpit DOM; tear it
        // down before the slot is replaced so two 2.5s pollers never coexist.
        this.telemetry?.dispose();
        this.telemetry = null;
        this.telemetryHost = null;
        this.cockpitAdapter = view.cockpitAdapter;
        this.cockpitSlot.replaceChildren();
        this.cockpitSlot.hidden = false;
        this.cockpit = new CockpitController(this.cockpitSlot, {
          mode: "embedded",
          adapter: view.cockpitAdapter,
          manualPolling: true,
          pollMs: 2500,
          projectRoot: this.telemetryProjectRoot,
          embeddedView: this.currentView,
          onToggleMode: (mode) => {
            this.currentView = mode;
            this.onViewChange?.(mode);
            this.applyCockpitView();
          },
          mountTelemetry: (host) => this.mountTelemetry(host),
          onRefresh: () => this.onRefresh?.(),
        });
      }
      this.cockpit.update(view.cockpitState);
      this.toggleBtn.hidden = false;
      this.applyCockpitView();
      return;
    }
    // No adapter yet (first paint before the host boots): keep the classic view.
    this.cockpitSlot.hidden = true;
    this.toggleBtn.hidden = true;
    this.root.classList.remove("is-cockpit-only");
    this.overview.hidden = false;
  }

  /**
   * Mount the shared Context & Usage body inside the cockpit page exactly once.
   * The telemetry view is created lazily so a first paint before the host boots
   * never instantiates a second poller.
   */
  private mountTelemetry(host: HTMLElement): void {
    if (this.telemetry || !this.telemetryApp) return;
    this.telemetryHost = host;
    this.telemetry = mountEmbeddedContextMonitor(this.telemetryApp, host, this.telemetryProjectRoot);
    if (this.telemetryProjectPinned) {
      this.telemetry.setProjectRoot(this.telemetryProjectRoot, true);
    }
  }

  /** Retry the telemetry mount once the host app arrives after the cockpit. */
  private syncTelemetryMount(): void {
    if (this.telemetry || !this.telemetryApp || !this.cockpit) return;
    const host = this.cockpitSlot.querySelector<HTMLElement>("[data-page-monitor]");
    if (!host || host === this.telemetryHost) return;
    this.mountTelemetry(host);
  }

  private applyCockpitView(): void {
    const showNodes = this.currentView === "nodes";
    this.cockpit?.setEmbeddedView(showNodes ? "nodes" : "cockpit");
    this.toggleBtn.setAttribute("aria-pressed", String(showNodes));
    this.toggleBtn.textContent = showNodes ? "⇄ 驾驶舱" : "⇄ 节点";
    this.root.classList.toggle("is-cockpit-only", !showNodes);
    this.cockpitSlot.hidden = showNodes;
    this.overview.hidden = !showNodes;
  }

  dispose(): void {
    this.flowRouter?.dispose();
    this.flowRouter = null;
    this.cockpit?.dispose();
    this.cockpit = null;
    this.telemetry?.dispose();
    this.telemetry = null;
    this.telemetryHost = null;
  }

  scheduleTopology(): void {
    this.flowRouter?.schedule();
  }

  update(view: SidePanelView): void {
    this.syncTopbar(view);
    this.syncMessages(view);
    this.syncCockpit(view);
    const job = view.selectedJob;
    if (job) {
      if (!this.detailOpen) {
        this.detailOpen = true;
        this.overview.hidden = true;
        this.detail.hidden = false;
        this.shell.dataset.sideView = "detail";
        this.body.scrollTop = 0;
      }
      this.cockpitSlot.hidden = true;
      this.toggleBtn.hidden = true;
      this.syncDetail(job, view);
      return;
    }
    if (this.detailOpen) {
      this.detailOpen = false;
      this.overview.hidden = false;
      this.detail.hidden = true;
      this.shell.dataset.sideView = "overview";
      this.body.scrollTop = 0;
      this.detailJobId = "";
      this.detailTab = null;
      this.detailPanelKey = "";
      this.detail.replaceChildren();
    }
    this.syncHealth(view);
    this.syncTopology(view);
    this.syncTasks(view);
  }

  /* ---------------------------- top bar ---------------------------- */

  private syncTopbar(view: SidePanelView): void {
    const projectHtml = projectOptions(view);
    if (projectHtml !== this.projectOptionsKey) {
      this.projectOptionsKey = projectHtml;
      this.projectSelect.innerHTML = projectHtml;
    }
    const projectValue = view.activeProject.projectRoot ?? "__all__";
    if (this.projectSelect.value !== projectValue) this.projectSelect.value = projectValue;

    const batchHtml = batchOptions(view);
    if (batchHtml !== this.batchOptionsKey) {
      this.batchOptionsKey = batchHtml;
      this.batchSelect.innerHTML = batchHtml;
    }
    const batchValue = view.batchScope === "all" ? "__all__" : view.activeBatchId || "__all__";
    if (this.batchSelect.value !== batchValue) this.batchSelect.value = batchValue;

    const running = view.visibleJobs.filter((job) => statusKind(job.status) === "running").length;
    const live = this.root.querySelector<HTMLElement>("[data-side-live]");
    const liveText = this.root.querySelector<HTMLElement>("[data-side-live-text]");
    if (live) live.classList.toggle("is-live", running > 0);
    if (liveText) {
      const text = running > 0 ? "运行中" : "空闲";
      if (liveText.textContent !== text) liveText.textContent = text;
    }
  }

  private syncMessages(view: SidePanelView): void {
    const html = view.toolError
      ? `<div class="canvas-banner danger" role="alert">${escapeHtml(view.toolError)}</div>`
      : view.notice
        ? `<div class="canvas-banner ${view.noticeKind}" role="status">${escapeHtml(view.notice)}</div>`
        : "";
    if (this.messages.innerHTML !== html) this.messages.innerHTML = html;
  }

  /* --------------------------- health strip ------------------------ */

  private syncHealth(view: SidePanelView): void {
    const summary = view.health ?? view.projectHealth;
    const setText = (selector: string, value: string): void => {
      const element = this.health.querySelector<HTMLElement>(selector);
      if (element && element.textContent !== value) element.textContent = value;
    };

    const token = this.health.querySelector<HTMLElement>("[data-strip-token]");
    if (token) {
      const value = summary ? formatTokens(summary.totalTokens) : "—";
      if (token.textContent !== value) token.textContent = value;
      const title = summary
        ? `净新增 ${formatTokens(summary.netNewInputTokens)} · 输出 ${formatTokens(summary.outputTokens)}`
        : "";
      if (token.title !== title) token.title = title;
    }

    const cacheRate = normalizeRate(summary?.cacheHitRate ?? null);
    const cache = cacheTone(summary?.cacheHitRate ?? null);
    setText("[data-strip-cache]", summary ? formatPercent(summary.cacheHitRate) : "—");
    const fill = this.health.querySelector<HTMLElement>("[data-strip-cache-fill]");
    if (fill) {
      const width = `${Math.round((cacheRate ?? 0) * 100)}%`;
      if (fill.style.width !== width) fill.style.width = width;
      const className = `tone-${cache}`;
      if (fill.className !== className) fill.className = className;
    }

    const hotspotId = summary?.hotspotJobId ?? "";
    const status = healthState(summary);
    const healthEl = this.health.querySelector<HTMLElement>("[data-strip-health]");
    if (healthEl) {
      const label = summary ? status.label : "暂无数据";
      if (healthEl.textContent !== label) healthEl.textContent = label;
      const className = `side-strip-value side-strip-health tone-${status.tone}${hotspotId ? " has-hotspot" : ""}`;
      if (healthEl.className !== className) healthEl.className = className;
      if (hotspotId) {
        if (healthEl.dataset.selectJob !== hotspotId) healthEl.dataset.selectJob = hotspotId;
      } else if (healthEl.dataset.selectJob) {
        delete healthEl.dataset.selectJob;
      }
      const title = hotspotId ? "查看需要关注的任务" : "";
      if (healthEl.title !== title) healthEl.title = title;
    }

    const total = gateTotals(summary);
    const passed = summary?.gatePassedJobs ?? 0;
    const warning = summary?.gateWarningJobs ?? 0;
    const failed = summary?.gateFailedJobs ?? 0;
    const gateEl = this.health.querySelector<HTMLElement>("[data-strip-gate]");
    if (gateEl) {
      let value = "—";
      let tone: Tone = "muted";
      if (summary) {
        if (total > 0) {
          value = `${passed}/${total} 通过`;
          tone = failed > 0 ? "bad" : warning > 0 ? "warn" : passed === total ? "good" : "muted";
        } else {
          value = `已完成 ${formatCount(summary.completedJobs)}`;
          tone = "muted";
        }
      }
      if (gateEl.textContent !== value) gateEl.textContent = value;
      const className = `side-strip-value mono tone-${tone}`;
      if (gateEl.className !== className) gateEl.className = className;
    }
  }

  /* ----------------------------- hero ------------------------------ */

  private syncTopology(view: SidePanelView): void {
    const { nodes, edges } = view.graph;
    const nextKey = topologyKeyFor(nodes, edges);
    if (nextKey !== this.topologyKey) {
      this.topologyKey = nextKey;
      this.flowRouter?.dispose();
      this.flowRouter = null;
      this.flowSlot.innerHTML = nodes.length ? topologyMarkup(nodes) : emptyTopologyMarkup();
      this.topologyRefs = new Map();
      this.flowSlot.querySelectorAll<HTMLElement>("[data-flow-node]").forEach((element) => {
        const id = element.dataset.flowNode;
        if (!id) return;
        this.topologyRefs.set(id, {
          element,
          orb: element.querySelector<HTMLCanvasElement>("canvas[data-orb]"),
          status: element.querySelector<HTMLElement>("[data-topology-status]"),
          meta: element.querySelector<HTMLElement>("[data-topology-meta]"),
          gate: element.querySelector<HTMLElement>("[data-topology-gate]"),
        });
      });
      mountOrbs(this.flowSlot);
      if (nodes.length) this.flowRouter = mountFlowRouter(this.heroStage, edges);
    } else {
      for (const node of nodes) {
        const refs = this.topologyRefs.get(node.id);
        if (!refs) continue;
        const job = node.latest;
        const className = `worker-pill side-orb-pill orb-${job.orbState.replaceAll("_", "-")} state-${statusKind(job.status)}${
          job.loopHealth === "tripped" ? " is-tripped" : job.loopHealth === "warning" ? " is-warning" : ""
        }`;
        if (refs.element.className !== className) refs.element.className = className;
        if (refs.element.dataset.jobId !== job.id) refs.element.dataset.jobId = job.id;
        if (refs.element.dataset.vendor !== job.vendor) refs.element.dataset.vendor = job.vendor;
        if (refs.status) {
          const label = sideStatusLabel(job);
          if (refs.status.textContent !== label) refs.status.textContent = label;
        }
        if (refs.meta) {
          const meta = `${vendorLabel(job.vendor)} · ${formatElapsedCompact(nodeElapsed(node))}`;
          if (refs.meta.textContent !== meta) refs.meta.textContent = meta;
        }
        updateGateDot(refs.gate, job);
        if (refs.orb) {
          updateOrb(refs.orb, { orbState: job.orbState, vendor: job.vendor, modelProvider: job.modelProvider });
        }
      }
      const origin = this.topologyRefs.get(AGY_ROOT_ID);
      if (origin?.orb) updateOrb(origin.orb, { orbState: originOrbState(nodes), vendor: "agy" });
      this.flowRouter?.update(edges);
    }
    this.flowRouter?.schedule();
  }

  /* --------------------------- task list --------------------------- */

  private syncTasks(view: SidePanelView): void {
    const jobs = view.visibleJobs;
    const count = this.root.querySelector<HTMLElement>("[data-task-count]");
    if (count) {
      const value = `${jobs.length}`;
      if (count.textContent !== value) count.textContent = value;
    }
    const granularity = this.root.querySelector<HTMLElement>("[data-task-granularity]");
    if (granularity) {
      const label = granularityLabel(view.granularity);
      if (granularity.textContent !== label) granularity.textContent = label;
    }

    const ids = new Set(jobs.map((job) => job.id));
    for (const [id, refs] of this.taskRows) {
      if (!ids.has(id)) {
        refs.element.remove();
        this.taskRows.delete(id);
      }
    }

    for (const job of jobs) {
      let refs = this.taskRows.get(job.id);
      if (!refs) {
        const template = document.createElement("template");
        template.innerHTML = taskRowMarkup(job).trim();
        const row = template.content.firstElementChild;
        if (!(row instanceof HTMLElement)) continue;
        refs = {
          element: row,
          orb: row.querySelector<HTMLCanvasElement>("canvas[data-orb]"),
          title: row.querySelector<HTMLElement>("[data-task-title]"),
          time: row.querySelector<HTMLElement>("[data-task-time]"),
          meta: row.querySelector<HTMLElement>("[data-task-meta]"),
          badges: row.querySelector<HTMLElement>("[data-task-badges]"),
          badgeSignature: "",
        };
        this.taskRows.set(job.id, refs);
        mountOrbs(row);
      }
      const element = refs.element;
      const className = `side-task-row state-${statusKind(job.status)}${
        job.loopHealth === "tripped" ? " is-tripped" : job.loopHealth === "warning" ? " is-warning" : ""
      }`;
      if (element.className !== className) element.className = className;
      if (element.dataset.jobId !== job.id) element.dataset.jobId = job.id;
      if (element.dataset.vendor !== job.vendor) element.dataset.vendor = job.vendor;
      const aria = `查看 ${jobTitle(job)}`;
      if (element.getAttribute("aria-label") !== aria) element.setAttribute("aria-label", aria);
      if (refs.title) {
        const title = jobTitle(job);
        if (refs.title.textContent !== title) refs.title.textContent = title;
        if (refs.title.title !== title) refs.title.title = title;
      }
      if (refs.time) {
        const time = formatElapsedCompact(jobElapsed(job));
        if (refs.time.textContent !== time) refs.time.textContent = time;
      }
      if (refs.meta) {
        const meta = taskMetaText(job);
        if (refs.meta.textContent !== meta) refs.meta.textContent = meta;
      }
      if (refs.badges) {
        const badgeHtml = taskBadgesMarkup(job);
        if (badgeHtml !== refs.badgeSignature) {
          refs.badgeSignature = badgeHtml;
          refs.badges.innerHTML = badgeHtml;
        }
      }
      if (refs.orb) {
        updateOrb(refs.orb, { orbState: job.orbState, vendor: job.vendor, modelProvider: job.modelProvider });
      }
    }

    const desired = jobs
      .map((job) => this.taskRows.get(job.id)?.element)
      .filter((element): element is HTMLElement => Boolean(element));
    const current = [...this.taskList.children];
    const ordered =
      desired.length === current.length && desired.every((element, index) => element === current[index]);
    if (!ordered) {
      for (const element of desired) this.taskList.append(element);
    }
  }

  /* ---------------------------- detail ----------------------------- */

  private syncDetail(job: Job, view: SidePanelView): void {
    if (this.detailJobId !== job.id) {
      this.detailJobId = job.id;
      this.detailTab = view.selectedTab;
      this.detail.innerHTML = detailShellMarkup(job, view);
      mountOrbs(this.detail);
      this.detailPanelKey = "";
      this.renderDetailPanel(job, view.selectedTab);
      return;
    }

    const title = this.detail.querySelector<HTMLElement>("[data-detail-title]");
    if (title) {
      const value = jobTitle(job);
      if (title.textContent !== value) title.textContent = value;
    }
    const meta = this.detail.querySelector<HTMLElement>("[data-detail-meta]");
    if (meta) {
      const value = detailMeta(job);
      if (meta.textContent !== value) meta.textContent = value;
    }
    const status = this.detail.querySelector<HTMLElement>("[data-detail-status]");
    if (status) {
      const value = sideStatusLabel(job);
      if (status.textContent !== value) status.textContent = value;
      const className = `detail-state state-${statusKind(job.status)}${
        job.loopHealth === "tripped" ? " is-tripped" : job.loopHealth === "warning" ? " is-warning" : ""
      }`;
      if (status.className !== className) status.className = className;
    }

    const count = this.detail.querySelector<HTMLElement>("[data-detail-file-count]");
    if (count) {
      const files = fileCount(job);
      const value = files ? ` (${files})` : "";
      if (count.textContent !== value) count.textContent = value;
    }

    const actions = this.detail.querySelector<HTMLElement>("[data-detail-actions]");
    if (actions) {
      const html = actionsMarkup(job, view);
      if (actions.innerHTML !== html) actions.innerHTML = html;
    }

    const orb = this.detail.querySelector<HTMLCanvasElement>("canvas[data-orb]");
    if (orb) {
      updateOrb(orb, { orbState: job.orbState, vendor: job.vendor, modelProvider: job.modelProvider });
    }

    const tabChanged = this.detailTab !== view.selectedTab;
    this.detailTab = view.selectedTab;
    for (const tab of this.detail.querySelectorAll<HTMLButtonElement>("[data-inspector-tab]")) {
      const active = tab.dataset.inspectorTab === view.selectedTab;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
    }

    const panelKey = `${job.id}:${view.selectedTab}`;
    if (tabChanged || this.detailPanelKey !== panelKey) {
      this.renderDetailPanel(job, view.selectedTab);
      return;
    }
    if (view.selectedTab === "overview") this.patchOverview(job);
    if (view.selectedTab === "files") this.patchFiles(job);
    if (view.selectedTab === "logs") this.patchLogs(job);
  }

  private renderDetailPanel(job: Job, tab: InspectorTab): void {
    const panel = this.detail.querySelector<HTMLElement>("[data-inspector-panel]");
    if (!panel) return;
    panel.innerHTML =
      tab === "files" ? filesMarkup(job) : tab === "logs" ? logsMarkup(job) : overviewPanelMarkup(job);
    this.detailPanelKey = `${job.id}:${tab}`;
    this.checksKey = tab === "overview" ? checksSignature(job) : "";
    this.summaryKey = tab === "overview" ? job.summary : null;
    this.filesKey = tab === "files" ? filesSignature(job) : "";
    this.logValue = tab === "logs" ? logText(job) : "";
  }

  private patchOverview(job: Job): void {
    const values = telemetryValues(job);
    for (const [key, value] of Object.entries(values)) {
      const element = this.detail.querySelector<HTMLElement>(`[data-detail-tel="${key}"]`);
      if (element && element.textContent !== value) element.textContent = value;
    }
    const callout = this.detail.querySelector<HTMLElement>("[data-detail-callout]");
    if (callout) {
      const active = job.loopHealth !== "ok";
      callout.hidden = !active;
      callout.className = `detail-callout${job.loopHealth === "tripped" ? " is-tripped" : ""}`;
      if (active) {
        const title = callout.querySelector<HTMLElement>("[data-detail-callout-title]");
        if (title) title.textContent = job.loopHealth === "tripped" ? "循环已熔断" : "循环预警";
        const reason = callout.querySelector<HTMLElement>("[data-detail-callout-reason]");
        if (reason) reason.textContent = cleanLoopReason(job);
      }
    }
    const checksKey = checksSignature(job);
    if (checksKey !== this.checksKey) {
      this.checksKey = checksKey;
      const checks = this.detail.querySelector<HTMLElement>("[data-detail-checks]");
      if (checks) checks.innerHTML = checksMarkup(job);
    }
    if (job.summary !== this.summaryKey) {
      this.summaryKey = job.summary;
      const summary = this.detail.querySelector<HTMLElement>("[data-detail-summary]");
      if (summary) summary.innerHTML = renderMarkdownLite(summaryPreview(job));
    }
  }

  private patchFiles(job: Job): void {
    const signature = filesSignature(job);
    if (signature === this.filesKey) return;
    this.filesKey = signature;
    const panel = this.detail.querySelector<HTMLElement>("[data-inspector-panel]");
    if (panel) panel.innerHTML = filesMarkup(job);
  }

  private patchLogs(job: Job): void {
    const value = logText(job);
    if (value === this.logValue) return;
    this.logValue = value;
    const pre = this.detail.querySelector<HTMLElement>("[data-log-tail]");
    if (!pre) return;
    const nearBottom = pre.scrollHeight - pre.scrollTop - pre.clientHeight < 32;
    pre.textContent = value;
    if (nearBottom) pre.scrollTop = pre.scrollHeight;
  }
}
