import type { HealthSummary, Granularity, Telemetry, VerificationInfo } from "./contract";
import type { FlowEdge, FlowNode, FlowRouter } from "./flow";
import { AGY_ROOT_ID, mountFlowRouter } from "./flow";
import {
  cacheTone,
  escapeHtml,
  formatCost,
  formatCount,
  formatElapsed,
  formatPercent,
  formatTokens,
  gateLabel,
  gateSymbol,
  normalizeRate,
  reviewLabel,
  verificationChips,
} from "./format";
import {
  elapsedLabel,
  jobElapsed,
  jobTitle,
  orbStatusLabel,
  phaseLabel,
  statusKind,
  summaryPreview,
  vendorLabel,
} from "./labels";
import type { ActiveProject, BatchInfo, BatchScope, Job, ProjectInfo } from "./model";
import { mountOrbs, renderOrb, updateOrb } from "./orbs";
import type { OrbState } from "./orbs";

export type InspectorTab = "overview" | "files" | "logs";

export interface SidePanelView {
  jobs: Job[];
  visibleJobs: Job[];
  projects: ProjectInfo[];
  batches: BatchInfo[];
  activeProject: ActiveProject;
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
}

interface TopologyRefs {
  element: HTMLElement;
  orb: HTMLCanvasElement | null;
}

interface TaskRowRefs {
  element: HTMLElement;
  orb: HTMLCanvasElement | null;
  title: HTMLElement | null;
  meta: HTMLElement | null;
  telemetry: HTMLElement | null;
  loop: HTMLElement | null;
  gates: HTMLElement | null;
  gateSignature: string;
}

function healthStatus(health: HealthSummary | null): { label: string; tone: "good" | "warn" | "bad" | "muted" } {
  if (!health) return { label: "暂无数据", tone: "muted" };
  if (health.loopTrippedJobs > 0) return { label: `${health.loopTrippedJobs} 熔断`, tone: "bad" };
  if (health.warningJobs > 0) return { label: `${health.warningJobs} 预警`, tone: "warn" };
  return { label: "正常", tone: "good" };
}

function gateTotals(health: HealthSummary | null): number {
  if (!health) return 0;
  return health.gatePassedJobs + health.gateWarningJobs + health.gateFailedJobs;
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

function shellMarkup(): string {
  return `
    <div class="side-shell">
      <header class="side-control">
        <div class="side-control-row">
          <div class="side-brand">
            <span class="side-brand-mark" aria-hidden="true"></span>
            <span>Agent Flow</span>
          </div>
          <div class="side-live" data-side-live><i class="side-live-dot" aria-hidden="true"></i><span data-side-live-text>已静止</span></div>
          <button class="side-refresh" type="button" data-refresh-now aria-label="刷新" title="刷新">↻</button>
        </div>
        <div class="side-select-row">
          <label class="side-select-wrap">
            <span class="side-select-label">项目</span>
            <select class="side-select" data-project-select aria-label="选择项目"></select>
          </label>
          <label class="side-select-wrap">
            <span class="side-select-label">批次</span>
            <select class="side-select" data-batch-select aria-label="选择批次"></select>
          </label>
          <span class="side-granularity mono" data-granularity>balanced</span>
        </div>
      </header>
      <div class="side-body">
        <div class="side-message-slot" data-side-messages></div>
        <div class="side-alert-slot" data-side-alert></div>
        <section class="side-health" data-side-health aria-label="Layer 1 健康与成本"></section>
        <section class="side-topology" data-side-topology>
          <button class="side-section-head side-topology-toggle" type="button" data-toggle-topology aria-expanded="true">
            <span class="side-section-title">Thinking Orbs 拓扑</span>
            <span class="side-section-meta mono" data-topology-meta>0 nodes</span>
            <span class="side-chevron" aria-hidden="true">⌄</span>
          </button>
          <div class="side-topology-body" data-topology-body>
            <main class="side-topology-stage" id="side-topology-stage" data-side-flow-stage>
              <svg class="flow-lines" aria-hidden="true" preserveAspectRatio="none"></svg>
              <div class="side-flow-slot" data-side-flow-slot></div>
            </main>
          </div>
        </section>
        <section class="side-tasks" aria-label="任务列表">
          <div class="side-section-head">
            <span class="side-section-title">任务</span>
            <span class="side-section-meta mono" data-task-count>0</span>
          </div>
          <div class="side-task-list" data-side-task-list></div>
        </section>
        <section class="side-inspector" data-side-inspector aria-live="polite"></section>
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
    (left, right) => Number(right.running > 0) - Number(left.running > 0) || left.projectName.localeCompare(right.projectName),
  );
  return [
    `<option value="__all__">全部项目</option>`,
    ...entries.map((project) => {
      const suffix = project.running > 0 ? ` · ${project.running} 运行中` : project.total ? ` · ${project.total}` : "";
      return `<option value="${escapeHtml(project.projectRoot)}">${escapeHtml(project.projectName)}${suffix}</option>`;
    }),
  ].join("");
}

function batchOptions(view: SidePanelView): string {
  return [
    `<option value="__all__">全部批次</option>`,
    ...view.batches.map((batch) => {
      const suffix = batch.running > 0 ? ` · ${batch.running} 运行中` : batch.failed > 0 ? ` · ${batch.failed} 失败` : "";
      return `<option value="${escapeHtml(batch.id)}">${escapeHtml(batch.title)}${suffix}</option>`;
    }),
  ].join("");
}

function healthCardsMarkup(health: HealthSummary | null): string {
  const status = healthStatus(health);
  const cache = cacheTone(health?.cacheHitRate ?? null);
  return `
    <div class="side-health-grid">
      <article class="side-kpi" data-kpi-card="tokens">
        <span class="side-kpi-label">Token 消耗</span>
        <strong class="side-kpi-value mono" data-kpi-total>—</strong>
        <span class="side-kpi-sub mono" data-kpi-total-sub>暂无遥测</span>
      </article>
      <article class="side-kpi tone-${cache}" data-kpi-card="cache">
        <span class="side-kpi-label">缓存命中率</span>
        <strong class="side-kpi-value mono" data-kpi-cache>—</strong>
        <span class="side-cache-track"><i class="side-cache-fill" data-cache-fill></i></span>
        <span class="side-kpi-sub mono" data-kpi-cache-sub>缓存 0 · 新增 0</span>
      </article>
      <article class="side-kpi tone-${status.tone}" data-kpi-card="health">
        <span class="side-kpi-label">健康与熔断</span>
        <span class="status-pill tone-${status.tone}" data-kpi-health>${escapeHtml(status.label)}</span>
        <span class="side-kpi-sub mono" data-kpi-health-sub>共 0 轮 · 0 次报错</span>
      </article>
      <article class="side-kpi" data-kpi-card="gate">
        <span class="side-kpi-label">验收门禁</span>
        <strong class="side-kpi-value mono" data-kpi-gate>—</strong>
        <span class="side-gate-dots" data-gate-dots></span>
      </article>
    </div>`;
}

function loopBadge(job: Job): string {
  if (job.loopHealth === "tripped") return `<span class="loop-badge is-tripped" data-loop-badge>熔断</span>`;
  if (job.loopHealth === "warning") return `<span class="loop-badge is-warning" data-loop-badge>循环预警</span>`;
  return `<span class="loop-badge" data-loop-badge hidden></span>`;
}

function gateChipsMarkup(job: Job): string {
  return verificationChips(job.verification)
    .map(
      (chip) =>
        `<span class="gate-chip is-${chip.status}" title="${escapeHtml(chip.label)} · ${escapeHtml(gateLabel(chip.status))}"><i aria-hidden="true">${gateSymbol(chip.status)}</i>${escapeHtml(chip.label)}</span>`,
    )
    .join("");
}

function telemetryLine(telemetry: Telemetry | null): string {
  if (!telemetry?.hasData) return "Tokens — · Cache — · Turns — · Errs —";
  return `${formatTokens(telemetry.totalTokens)} · ${formatPercent(telemetry.cacheHitRate)} · ${formatCount(telemetry.turns)} 轮 · ${formatCount(telemetry.totalErrors)} 错`;
}

function taskRowMarkup(job: Job): string {
  return `
    <article class="side-task-row" data-side-task="${escapeHtml(job.id)}" data-job-id="${escapeHtml(job.id)}" data-vendor="${job.vendor}" tabindex="0" role="button">
      <div class="side-task-orb">${renderOrb({ state: job.orbState, vendor: job.vendor, provider: job.modelProvider, size: 28, key: `task:${job.id}` })}</div>
      <div class="side-task-copy">
        <div class="side-task-head">
          <span class="side-task-title" data-task-title>${escapeHtml(jobTitle(job))}</span>
          <span class="side-task-state" data-task-state>${escapeHtml(orbStatusLabel(job))}</span>
        </div>
        <div class="side-task-meta mono" data-task-meta></div>
        <div class="side-task-telemetry mono" data-task-telemetry></div>
        <div class="side-task-badges">${loopBadge(job)}<span class="task-gates" data-task-gates></span></div>
      </div>
    </article>`;
}

function topologyPillMarkup(node: FlowNode<Job>): string {
  const job = node.latest;
  return `
    <article class="worker-pill side-flow-pill" data-flow-node="${escapeHtml(node.id)}" data-job-id="${escapeHtml(job.id)}" data-vendor="${job.vendor}" tabindex="0" role="button" aria-label="查看 ${escapeHtml(jobTitle(job))}">
      <span class="flow-port port-entry" data-port-node="${escapeHtml(node.id)}" data-port-kind="entry" aria-hidden="true"></span>
      <span class="flow-port port-exit" data-port-node="${escapeHtml(node.id)}" data-port-kind="exit" aria-hidden="true"></span>
      <div class="side-flow-orb">${renderOrb({ state: job.orbState, vendor: job.vendor, provider: job.modelProvider, size: 28, key: `topology:${node.id}` })}</div>
      <div class="pill-copy">
        <span class="pill-status mono"><i class="status-dot" aria-hidden="true"></i><span data-topology-status>${escapeHtml(orbStatusLabel(job))}</span></span>
        <span class="pill-meta mono"><span data-topology-vendor>${escapeHtml(vendorLabel(job.vendor))}</span><span class="pill-sep" aria-hidden="true"> · </span><span data-topology-elapsed>${escapeHtml(formatElapsed(nodeElapsed(node)))}</span></span>
      </div>
    </article>`;
}

function nodeElapsed(node: FlowNode<Job>): number {
  return node.attempts.reduce((total, attempt) => total + jobElapsed(attempt), 0);
}

function topologyMarkup(nodes: readonly FlowNode<Job>[]): string {
  const byDepth = new Map<number, FlowNode<Job>[]>();
  for (const node of nodes) byDepth.set(node.depth, [...(byDepth.get(node.depth) ?? []), node]);
  return `
    <div class="flow-scroll side-flow">
      <div class="origin-node side-origin" data-flow-node="${AGY_ROOT_ID}" data-vendor="agy" aria-label="AGY 调度器">
        <span class="flow-port port-exit" data-port-node="${AGY_ROOT_ID}" data-port-kind="exit" aria-hidden="true"></span>
        <div class="origin-orb side-origin-orb">${renderOrb({ state: originOrbState(nodes), vendor: "agy", size: 30, key: "side:__agy_root__" })}</div>
        <span class="origin-title mono">AGY</span>
      </div>
      <div class="flow-tiers side-flow-tiers">
        ${[...byDepth.entries()]
          .sort(([left], [right]) => left - right)
          .map(
            ([depth, column]) => `
              <section class="flow-tier" data-depth="${depth}" aria-label="协作层 ${depth + 1}">
                <div class="tier-grid side-tier-grid">${column.map(topologyPillMarkup).join("")}</div>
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

function checkMarkup(verification: VerificationInfo | null): string {
  const checks = verification?.checks ?? [];
  if (!checks.length) return `<div class="inspector-empty-line">暂无结构化验收检查</div>`;
  return checks
    .map(
      (check) => `
        <div class="gate-check" data-status="${check.status}">
          <span class="gate-check-icon" aria-hidden="true">${gateSymbol(check.status)}</span>
          <span class="gate-check-label">${escapeHtml(check.label || check.name)}</span>
          <span class="gate-check-state mono">${escapeHtml(gateLabel(check.status))}</span>
          ${check.detail ? `<span class="gate-check-detail" title="${escapeHtml(check.detail)}">${escapeHtml(check.detail)}</span>` : ""}
        </div>`,
    )
    .join("");
}

function gateStatusChip(verification: VerificationInfo | null): string {
  const status = verification?.gateStatus ?? "pending";
  return `<span class="gate-status is-${status}" data-inspector-gate-status>${gateSymbol(status)} ${escapeHtml(gateLabel(status))}</span>`;
}

function reviewMarkup(job: Job): string {
  const review = job.verification?.review;
  if (!review) return `<span class="review-badge is-muted">审查 · 待安排</span>`;
  const reviewer = review.reviewerExecutor || "AGY";
  const prefix = review.crossReviewed ? "独立交叉审查" : "审查";
  const tone =
    review.status === "approved"
      ? "is-passed"
      : review.status === "changes_requested"
        ? "is-failed"
        : review.status === "pending"
          ? "is-warning"
          : "is-muted";
  const title = review.reviewerJobId ? ` title="reviewer job ${escapeHtml(review.reviewerJobId)}"` : "";
  return `<span class="review-badge ${tone}"${title}>${escapeHtml(prefix)} · ${escapeHtml(reviewer)} · ${escapeHtml(reviewLabel(review.status))}</span>`;
}

function actionButton(
  key: string,
  label: string,
  view: SidePanelView,
  job: Job,
  quiet = false,
): string {
  const busy = view.busyActions.has(`${job.id}:${key}`);
  const armed = view.armedAction === `${job.id}:${key}`;
  const attr = key === "cross_review" ? `data-request-review="${escapeHtml(job.id)}"` : `data-action="${key}" data-job-id="${escapeHtml(job.id)}"`;
  return `<button class="drawer-action${quiet ? " quiet" : ""}${armed ? " armed" : ""}" type="button" ${attr} ${busy ? "disabled" : ""}>${busy ? "处理中…" : armed ? "再次确认" : label}</button>`;
}

function actionsMarkup(job: Job, view: SidePanelView): string {
  const kind = statusKind(job.status);
  const buttons: string[] = [];
  if (kind === "running") buttons.push(actionButton("cancel", "取消任务", view, job, true));
  if (kind === "done" && job.worktreeStatus === "isolated") {
    buttons.push(actionButton("merge_worktree", "合并分支", view, job));
  }
  if (job.worktreeStatus === "isolated" && kind !== "running") {
    buttons.push(actionButton("cleanup_worktree", "清理工作树", view, job, true));
  }
  const review = job.verification?.review;
  const role = job.role.toLowerCase();
  if (
    kind === "done" &&
    role === "implementer" &&
    !review?.crossReviewed &&
    view.hostCanMessage
  ) {
    buttons.push(actionButton("cross_review", "请求交叉审查", view, job));
  }
  return buttons.join("");
}

function telemetryGridMarkup(job: Job): string {
  const telemetry = job.telemetry;
  return `
    <div class="inspector-telemetry">
      <div><span>总输入</span><strong data-tel="input">${telemetry?.hasData ? formatTokens(telemetry.inputTokens) : "—"}</strong></div>
      <div><span>缓存命中</span><strong data-tel="cached">${telemetry?.hasData ? formatTokens(telemetry.cachedInputTokens) : "—"}</strong></div>
      <div><span>净新增</span><strong data-tel="net">${telemetry?.hasData ? formatTokens(telemetry.netNewInputTokens) : "—"}</strong></div>
      <div><span>输出</span><strong data-tel="output">${telemetry?.hasData ? formatTokens(telemetry.outputTokens) : "—"}</strong></div>
      <div><span>命中率</span><strong data-tel="rate" class="tone-${cacheTone(telemetry?.cacheHitRate ?? null)}">${telemetry?.hasData ? formatPercent(telemetry.cacheHitRate) : "—"}</strong></div>
      <div><span>轮次</span><strong data-tel="turns">${telemetry?.hasData ? formatCount(telemetry.turns) : "—"}</strong></div>
      <div><span>工具调用</span><strong data-tel="tools">${telemetry?.hasData ? formatCount(telemetry.toolCalls) : "—"}</strong></div>
      <div><span>连续报错</span><strong data-tel="consecutive">${telemetry?.hasData ? formatCount(telemetry.consecutiveErrors) : "—"}</strong></div>
      <div><span>估算费用</span><strong data-tel="cost">${telemetry?.hasData ? formatCost(telemetry.costUsd) : "—"}</strong></div>
    </div>`;
}

function diffMarkup(job: Job): string {
  const scope = job.verification?.diffScope;
  if (!scope) return `<div class="inspector-empty-line">暂无 diff 范围数据</div>`;
  const outside = scope.outsideAllowedPaths;
  return `
    <div class="diff-summary mono">
      <span>${formatCount(scope.filesChanged)} 文件</span>
      <span class="diff-add">+${formatCount(scope.insertions)}</span>
      <span class="diff-del">-${formatCount(scope.deletions)}</span>
    </div>
    ${
      outside.length
        ? `<div class="outside-paths"><span>范围外改动</span>${outside
            .map((path) => `<code>${escapeHtml(path)}</code>`)
            .join("")}</div>`
        : ""
    }`;
}

function overviewMarkup(job: Job, view: SidePanelView): string {
  const loopActive = job.loopHealth !== "ok";
  return `
    <div class="inspector-block">
      <div class="inspector-block-head"><span>遥测</span><span class="mono">Layer 1</span></div>
      ${telemetryGridMarkup(job)}
    </div>
    <div class="loop-banner ${job.loopHealth === "tripped" ? "is-tripped" : "is-warning"}" data-loop-banner ${loopActive ? "" : "hidden"}>
      <strong>${job.loopHealth === "tripped" ? "循环已熔断" : "循环预警"}</strong>
      <span data-loop-reason>${escapeHtml(job.loopWarningReason || "连续错误或重复动作触发保护。")}</span>
    </div>
    <div class="inspector-block">
      <div class="inspector-block-head"><span>验收门禁</span>${gateStatusChip(job.verification)}</div>
      <div class="gate-check-list" data-gate-checks>${checkMarkup(job.verification)}</div>
    </div>
    <div class="inspector-block">
      <div class="inspector-block-head"><span>改动范围</span><span class="mono">diff_scope</span></div>
      <div data-diff-scope>${diffMarkup(job)}</div>
    </div>
    <div class="review-line">${reviewMarkup(job)}</div>
    <div class="inspector-block">
      <div class="inspector-block-head"><span>摘要</span></div>
      <p class="inspector-summary" data-inspector-summary>${escapeHtml(summaryPreview(job))}</p>
    </div>
    <div class="intervention-row inspector-actions" data-inspector-actions>${actionsMarkup(job, view)}</div>`;
}

function filesMarkup(job: Job): string {
  const scope = job.verification?.diffScope;
  const files = job.changedFiles;
  const stats = scope
    ? `<div class="files-stats mono"><span>${formatCount(scope.filesChanged)} 文件</span><span class="diff-add">+${formatCount(scope.insertions)}</span><span class="diff-del">-${formatCount(scope.deletions)}</span></div>`
    : `<div class="files-stats mono">${formatCount(files.length)} 文件</div>`;
  if (!files.length) return `${stats}<div class="inspector-empty-line">暂无改动文件</div>`;
  return `${stats}<div class="file-list">${files
    .map(
      (file) => `
        <div class="file-row">
          <span class="file-status mono">${escapeHtml(file.status || "M")}</span>
          <code class="file-path">${escapeHtml(file.path)}</code>
          <span class="file-diff mono"><b class="diff-add">${file.additions === null ? "" : `+${formatCount(file.additions)}`}</b><b class="diff-del">${file.deletions === null ? "" : `-${formatCount(file.deletions)}`}</b></span>
        </div>`,
    )
    .join("")}</div>`;
}

function logText(job: Job): string {
  const chunks: string[] = [];
  if (job.logs.stdout.length) chunks.push(job.logs.stdout.join("\n"));
  if (job.logs.stderr.length) chunks.push(`[stderr]\n${job.logs.stderr.join("\n")}`);
  if (!chunks.length) return "暂无日志输出。";
  return chunks.join("\n\n").split("\n").slice(-160).join("\n");
}

function panelMarkup(job: Job, view: SidePanelView, tab: InspectorTab): string {
  if (tab === "files") return `<div class="inspector-panel-inner">${filesMarkup(job)}</div>`;
  if (tab === "logs") {
    return `<div class="inspector-panel-inner"><pre class="log-tail" data-log-tail>${escapeHtml(logText(job))}</pre></div>`;
  }
  return `<div class="inspector-panel-inner">${overviewMarkup(job, view)}</div>`;
}

function inspectorShellMarkup(job: Job, view: SidePanelView): string {
  const kind = statusKind(job.status);
  return `
    <div class="side-section-head">
      <span class="side-section-title">任务检查</span>
      <span class="inspector-status state-${kind}" data-inspector-status>${escapeHtml(orbStatusLabel(job))}</span>
    </div>
    <div class="inspector-head">
      <div class="inspector-title-wrap">
        <h2 class="inspector-title" data-inspector-title>${escapeHtml(jobTitle(job))}</h2>
        <div class="inspector-meta mono" data-inspector-meta>${escapeHtml(vendorLabel(job.vendor))} · ${escapeHtml(job.modelLabel)} · ${escapeHtml(phaseLabel(job.phase))} · ${escapeHtml(elapsedLabel(job))}</div>
      </div>
      <div class="inspector-badges" data-inspector-badges>
        ${job.loopHealth !== "ok" ? loopBadge(job) : ""}
        ${job.verification ? gateStatusChip(job.verification) : ""}
      </div>
    </div>
    <div class="inspector-tabs" role="tablist" aria-label="任务详情">
      ${(["overview", "files", "logs"] as const)
        .map((tab) => {
          const label = tab === "overview" ? "概览与验收" : tab === "files" ? "改动文件" : "实时日志";
          return `<button class="inspector-tab${view.selectedTab === tab ? " is-active" : ""}" type="button" role="tab" data-inspector-tab="${tab}" aria-selected="${view.selectedTab === tab}">${label}</button>`;
        })
        .join("")}
    </div>
    <div class="inspector-panel" data-inspector-panel></div>`;
}

function emptyInspectorMarkup(): string {
  return `
    <div class="inspector-empty">
      <div class="inspector-empty-orb">${renderOrb({ state: "queued", vendor: "agy", size: 34, key: "side:__inspector_empty__" })}</div>
      <span>选择一个任务查看遥测、验收、改动与日志</span>
    </div>`;
}

function sameLogs(left: string, right: string): boolean {
  return left === right;
}

export class SidePanel {
  private readonly root: HTMLElement;
  private readonly shell: HTMLElement;
  private readonly projectSelect: HTMLSelectElement;
  private readonly batchSelect: HTMLSelectElement;
  private readonly topologyStage: HTMLElement;
  private readonly topologySlot: HTMLElement;
  private readonly topologyBody: HTMLElement;
  private readonly topologyToggle: HTMLButtonElement;
  private readonly taskList: HTMLElement;
  private readonly inspector: HTMLElement;
  private readonly health: HTMLElement;
  private readonly alert: HTMLElement;
  private readonly messages: HTMLElement;
  private topologyRefs = new Map<string, TopologyRefs>();
  private taskRows = new Map<string, TaskRowRefs>();
  private topologyKey = "";
  private flowRouter: FlowRouter | null = null;
  private projectOptionsKey = "";
  private batchOptionsKey = "";
  private dotsKey = "";
  private alertKey = "";
  private inspectorJobId = "";
  private inspectorTab: InspectorTab | null = null;
  private inspectorPanelKey = "";
  private overviewKey = "";
  private filesKey = "";
  private logValue = "";

  constructor(root: HTMLElement) {
    this.root = root;
    root.innerHTML = shellMarkup();
    const shell = root.querySelector<HTMLElement>(".side-shell");
    const projectSelect = root.querySelector<HTMLSelectElement>("[data-project-select]");
    const batchSelect = root.querySelector<HTMLSelectElement>("[data-batch-select]");
    const topologyStage = root.querySelector<HTMLElement>("[data-side-flow-stage]");
    const topologySlot = root.querySelector<HTMLElement>("[data-side-flow-slot]");
    const topologyBody = root.querySelector<HTMLElement>("[data-topology-body]");
    const topologyToggle = root.querySelector<HTMLButtonElement>("[data-toggle-topology]");
    const taskList = root.querySelector<HTMLElement>("[data-side-task-list]");
    const inspector = root.querySelector<HTMLElement>("[data-side-inspector]");
    const health = root.querySelector<HTMLElement>("[data-side-health]");
    const alert = root.querySelector<HTMLElement>("[data-side-alert]");
    const messages = root.querySelector<HTMLElement>("[data-side-messages]");
    if (
      !shell ||
      !projectSelect ||
      !batchSelect ||
      !topologyStage ||
      !topologySlot ||
      !topologyBody ||
      !topologyToggle ||
      !taskList ||
      !inspector ||
      !health ||
      !alert ||
      !messages
    ) {
      throw new Error("Side panel shell could not be mounted");
    }
    this.shell = shell;
    this.projectSelect = projectSelect;
    this.batchSelect = batchSelect;
    this.topologyStage = topologyStage;
    this.topologySlot = topologySlot;
    this.topologyBody = topologyBody;
    this.topologyToggle = topologyToggle;
    this.taskList = taskList;
    this.inspector = inspector;
    this.health = health;
    this.alert = alert;
    this.messages = messages;
    this.health.innerHTML = healthCardsMarkup(null);
    this.taskList.innerHTML = "";
    this.inspector.innerHTML = emptyInspectorMarkup();
    mountOrbs(this.inspector);
  }

  dispose(): void {
    this.flowRouter?.dispose();
    this.flowRouter = null;
  }

  scheduleTopology(): void {
    this.flowRouter?.schedule();
  }

  update(view: SidePanelView): void {
    this.syncTopbar(view);
    this.syncMessages(view);
    this.syncHealth(view);
    this.syncAlert(view);
    this.syncTopology(view);
    this.syncTasks(view);
    this.syncInspector(view);
  }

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

    const granularity = this.root.querySelector<HTMLElement>("[data-granularity]");
    if (granularity) granularity.textContent = view.granularity;

    const running = view.visibleJobs.filter((job) => statusKind(job.status) === "running").length;
    const live = this.root.querySelector<HTMLElement>("[data-side-live]");
    const liveText = this.root.querySelector<HTMLElement>("[data-side-live-text]");
    if (live) live.classList.toggle("is-live", running > 0);
    if (liveText) liveText.textContent = running > 0 ? `Live · ${running}` : "已静止";
  }

  private syncMessages(view: SidePanelView): void {
    const html = view.toolError
      ? `<div class="canvas-banner danger" role="alert">${escapeHtml(view.toolError)}</div>`
      : view.notice
        ? `<div class="canvas-banner ${view.noticeKind}" role="status">${escapeHtml(view.notice)}</div>`
        : "";
    if (this.messages.innerHTML !== html) this.messages.innerHTML = html;
  }

  private syncHealth(view: SidePanelView): void {
    const summary = view.health ?? view.projectHealth;
    // The KPI grid is structural: build it once, then patch values in place on every
    // 2.5s poll. Rebuilding innerHTML per tick caused DOM churn and layout jumps.
    if (!this.health.querySelector("[data-kpi-card]")) {
      this.health.innerHTML = healthCardsMarkup(summary);
    }
    const status = healthStatus(summary);
    const total = summary?.totalTokens ?? 0;
    const cacheRate = normalizeRate(summary?.cacheHitRate ?? null);
    const cache = cacheTone(summary?.cacheHitRate ?? null);
    const gateTotal = gateTotals(summary);
    const passed = summary?.gatePassedJobs ?? 0;
    const warning = summary?.gateWarningJobs ?? 0;
    const failed = summary?.gateFailedJobs ?? 0;
    const setText = (selector: string, value: string): void => {
      const element = this.health.querySelector<HTMLElement>(selector);
      if (element && element.textContent !== value) element.textContent = value;
    };
    const setClass = (selector: string, className: string): void => {
      const element = this.health.querySelector<HTMLElement>(selector);
      if (element && element.className !== className) element.className = className;
    };
    setText("[data-kpi-total]", summary ? formatTokens(total) : "—");
    setText(
      "[data-kpi-total-sub]",
      summary
        ? `净新增 ${formatTokens(summary.netNewInputTokens)} · 输出 ${formatTokens(summary.outputTokens)}`
        : "暂无遥测",
    );
    setText("[data-kpi-cache]", summary ? formatPercent(summary.cacheHitRate) : "—");
    setText(
      "[data-kpi-cache-sub]",
      summary
        ? `缓存 ${formatTokens(summary.cachedInputTokens)} · 新增 ${formatTokens(summary.netNewInputTokens)}`
        : "缓存 — · 新增 —",
    );
    const fill = this.health.querySelector<HTMLElement>("[data-cache-fill]");
    if (fill) {
      const width = `${Math.round((cacheRate ?? 0) * 100)}%`;
      if (fill.style.width !== width) fill.style.width = width;
      const fillClass = `side-cache-fill tone-${cache}`;
      if (fill.className !== fillClass) fill.className = fillClass;
    }
    setClass('[data-kpi-card="cache"]', `side-kpi tone-${cache}`);

    const healthPill = this.health.querySelector<HTMLElement>("[data-kpi-health]");
    if (healthPill) {
      if (healthPill.textContent !== status.label) healthPill.textContent = status.label;
      const pillClass = `status-pill tone-${status.tone}`;
      if (healthPill.className !== pillClass) healthPill.className = pillClass;
    }
    setClass('[data-kpi-card="health"]', `side-kpi tone-${status.tone}`);
    setText(
      "[data-kpi-health-sub]",
      summary ? `共 ${formatCount(summary.totalTurns)} 轮 · ${formatCount(summary.totalErrors)} 次报错` : "共 — 轮 · — 次报错",
    );

    setText("[data-kpi-gate]", gateTotal ? `通过 ${passed}/${gateTotal}` : "—");
    const dots = this.health.querySelector<HTMLElement>("[data-gate-dots]");
    const dotsKey = `${passed}|${warning}|${failed}`;
    if (dots && dotsKey !== this.dotsKey) {
      this.dotsKey = dotsKey;
      dots.innerHTML = [
        `<span class="gate-dot is-passed" title="通过 ${passed}">${passed}</span>`,
        `<span class="gate-dot is-warning" title="预警 ${warning}">${warning}</span>`,
        `<span class="gate-dot is-failed" title="失败 ${failed}">${failed}</span>`,
      ].join("");
    }
  }

  private syncAlert(view: SidePanelView): void {
    const summary = view.health ?? view.projectHealth;
    const abnormal = [...view.visibleJobs]
      .filter((job) => job.loopHealth !== "ok")
      .sort(
        (left, right) =>
          Number(right.loopHealth === "tripped") - Number(left.loopHealth === "tripped"),
      )[0];
    const hotspotId = summary?.hotspotJobId ?? abnormal?.id ?? "";
    const hotspot = hotspotId ? view.jobs.find((job) => job.id === hotspotId) : null;
    const reason = summary?.hotspotReason || abnormal?.loopWarningReason || "";
    if (!reason && !abnormal) {
      if (this.alertKey) {
        this.alertKey = "";
        this.alert.innerHTML = "";
      }
      return;
    }
    const severity = summary?.loopTrippedJobs || abnormal?.loopHealth === "tripped" ? "danger" : "warn";
    const title = hotspot ? jobTitle(hotspot) : hotspotId || "循环保护";
    const html = `
      <button class="side-alert is-${severity}" type="button" ${hotspotId ? `data-select-job="${escapeHtml(hotspotId)}"` : ""}>
        <span class="side-alert-icon" aria-hidden="true">${severity === "danger" ? "✕" : "!"}</span>
        <span class="side-alert-copy"><strong>${escapeHtml(title)}</strong><span>${escapeHtml(reason || "任务循环已触发保护。")}</span></span>
        ${hotspotId ? `<span class="side-alert-action mono">查看</span>` : ""}
      </button>`;
    const key = `${severity}|${hotspotId}|${title}|${reason}`;
    if (key !== this.alertKey) {
      this.alertKey = key;
      this.alert.innerHTML = html;
    }
  }

  private syncTopology(view: SidePanelView): void {
    const { nodes, edges } = view.graph;
    const collapsed = view.topologyCollapsed;
    this.topologyToggle.setAttribute("aria-expanded", String(!collapsed));
    this.topologyBody.hidden = collapsed;
    this.shell.classList.toggle("topology-collapsed", collapsed);
    const meta = this.root.querySelector<HTMLElement>("[data-topology-meta]");
    if (meta) meta.textContent = `${nodes.length} nodes`;
    const nextKey = topologyKeyFor(nodes, edges);
    if (nextKey !== this.topologyKey) {
      this.topologyKey = nextKey;
      this.flowRouter?.dispose();
      this.flowRouter = null;
      this.topologySlot.innerHTML = nodes.length ? topologyMarkup(nodes) : emptyTopologyMarkup();
      this.topologyRefs = new Map();
      this.topologySlot.querySelectorAll<HTMLElement>("[data-flow-node]").forEach((element) => {
        const id = element.dataset.flowNode;
        if (!id) return;
        this.topologyRefs.set(id, {
          element,
          orb: element.querySelector<HTMLCanvasElement>("canvas[data-orb]"),
        });
      });
      mountOrbs(this.topologySlot);
      if (nodes.length) this.flowRouter = mountFlowRouter(this.topologyStage, edges);
    } else {
      for (const node of nodes) {
        const refs = this.topologyRefs.get(node.id);
        if (!refs) continue;
        const job = node.latest;
        const kind = statusKind(job.status);
        refs.element.className = `worker-pill side-flow-pill orb-${job.orbState.replaceAll("_", "-")} state-${kind}`;
        refs.element.dataset.jobId = job.id;
        refs.element.dataset.vendor = job.vendor;
        const status = refs.element.querySelector<HTMLElement>("[data-topology-status]");
        const vendor = refs.element.querySelector<HTMLElement>("[data-topology-vendor]");
        const elapsed = refs.element.querySelector<HTMLElement>("[data-topology-elapsed]");
        if (status) status.textContent = orbStatusLabel(job);
        if (vendor) vendor.textContent = vendorLabel(job.vendor);
        if (elapsed) elapsed.textContent = formatElapsed(nodeElapsed(node));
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

  private syncTasks(view: SidePanelView): void {
    const jobs = view.visibleJobs;
    const count = this.root.querySelector<HTMLElement>("[data-task-count]");
    if (count) count.textContent = `${jobs.length}`;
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
          meta: row.querySelector<HTMLElement>("[data-task-meta]"),
          telemetry: row.querySelector<HTMLElement>("[data-task-telemetry]"),
          loop: row.querySelector<HTMLElement>("[data-loop-badge]"),
          gates: row.querySelector<HTMLElement>("[data-task-gates]"),
          gateSignature: "",
        };
        this.taskRows.set(job.id, refs);
        mountOrbs(row);
      }
      const element = refs.element;
      const kind = statusKind(job.status);
      element.className = `side-task-row orb-${job.orbState.replaceAll("_", "-")} state-${kind}${
        view.selectedJob?.id === job.id ? " is-selected" : ""
      }${job.loopHealth === "tripped" ? " is-tripped" : job.loopHealth === "warning" ? " is-warning" : ""}`;
      element.dataset.jobId = job.id;
      element.dataset.vendor = job.vendor;
      element.setAttribute("aria-label", `查看 ${jobTitle(job)}`);
      if (refs.title) refs.title.textContent = jobTitle(job);
      if (refs.meta) {
        refs.meta.textContent = `${vendorLabel(job.vendor)} · ${job.modelLabel} · ${phaseLabel(job.phase)} · ${elapsedLabel(job)}`;
      }
      if (refs.telemetry) refs.telemetry.textContent = telemetryLine(job.telemetry);
      if (refs.loop) {
        refs.loop.hidden = job.loopHealth === "ok";
        refs.loop.className =
          job.loopHealth === "tripped" ? "loop-badge is-tripped" : "loop-badge is-warning";
        refs.loop.textContent = job.loopHealth === "tripped" ? "熔断" : "循环预警";
      }
      if (refs.gates) {
        const gateSignature = gateChipsMarkup(job);
        if (gateSignature !== refs.gateSignature) {
          refs.gateSignature = gateSignature;
          refs.gates.innerHTML = gateSignature;
        }
      }
      if (refs.orb) {
        updateOrb(refs.orb, {
          orbState: job.orbState,
          vendor: job.vendor,
          modelProvider: job.modelProvider,
        });
      }
    }
    const desired = jobs.map((job) => this.taskRows.get(job.id)?.element).filter((element): element is HTMLElement => Boolean(element));
    const current = [...this.taskList.children];
    const ordered = desired.length === current.length && desired.every((element, index) => element === current[index]);
    if (!ordered) {
      for (const element of desired) this.taskList.append(element);
    }
  }

  private syncInspector(view: SidePanelView): void {
    const job = view.selectedJob;
    if (!job) {
      if (this.inspectorJobId) {
        this.inspectorJobId = "";
        this.inspectorTab = null;
        this.inspectorPanelKey = "";
        this.inspector.innerHTML = emptyInspectorMarkup();
        mountOrbs(this.inspector);
      }
      return;
    }
    if (this.inspectorJobId !== job.id) {
      this.inspectorJobId = job.id;
      this.inspectorTab = view.selectedTab;
      this.inspector.innerHTML = inspectorShellMarkup(job, view);
      const panel = this.inspector.querySelector<HTMLElement>("[data-inspector-panel]");
      if (panel) {
        panel.innerHTML = panelMarkup(job, view, view.selectedTab);
        this.inspectorPanelKey = `${job.id}:${view.selectedTab}`;
      }
      this.overviewKey = view.selectedTab === "overview" ? inspectorSignature(job, view) : "";
      this.filesKey = view.selectedTab === "files" ? filesSignature(job) : "";
      this.logValue = view.selectedTab === "logs" ? logText(job) : "";
      return;
    }

    const title = this.inspector.querySelector<HTMLElement>("[data-inspector-title]");
    if (title) title.textContent = jobTitle(job);
    const meta = this.inspector.querySelector<HTMLElement>("[data-inspector-meta]");
    if (meta) {
      meta.textContent = `${vendorLabel(job.vendor)} · ${job.modelLabel} · ${phaseLabel(job.phase)} · ${elapsedLabel(job)}`;
    }
    const status = this.inspector.querySelector<HTMLElement>("[data-inspector-status]");
    if (status) {
      status.textContent = orbStatusLabel(job);
      status.className = `inspector-status state-${statusKind(job.status)}`;
    }
    const badges = this.inspector.querySelector<HTMLElement>("[data-inspector-badges]");
    if (badges) {
      const badgeHtml = `${job.loopHealth !== "ok" ? loopBadge(job) : ""}${
        job.verification ? gateStatusChip(job.verification) : ""
      }`;
      if (badges.innerHTML !== badgeHtml) badges.innerHTML = badgeHtml;
    }

    const tabChanged = this.inspectorTab !== view.selectedTab;
    this.inspectorTab = view.selectedTab;
    const tabs = this.inspector.querySelectorAll<HTMLButtonElement>("[data-inspector-tab]");
    for (const tab of tabs) {
      const active = tab.dataset.inspectorTab === view.selectedTab;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
    }
    const panel = this.inspector.querySelector<HTMLElement>("[data-inspector-panel]");
    if (!panel) return;
    const panelKey = `${job.id}:${view.selectedTab}`;
    if (tabChanged || this.inspectorPanelKey !== panelKey) {
      this.inspectorPanelKey = panelKey;
      panel.innerHTML = panelMarkup(job, view, view.selectedTab);
      this.overviewKey = view.selectedTab === "overview" ? inspectorSignature(job, view) : "";
      this.filesKey = view.selectedTab === "files" ? filesSignature(job) : "";
      this.logValue = view.selectedTab === "logs" ? logText(job) : "";
      return;
    }
    if (view.selectedTab === "overview") this.patchOverview(job, view);
    if (view.selectedTab === "files") this.patchFiles(job);
    if (view.selectedTab === "logs") this.patchLogs(job);
  }

  private patchOverview(job: Job, view: SidePanelView): void {
    const signature = inspectorSignature(job, view);
    if (signature === this.overviewKey) return;
    this.overviewKey = signature;
    const telemetry = job.telemetry;
    const values: Record<string, string> = {
      input: telemetry?.hasData ? formatTokens(telemetry.inputTokens) : "—",
      cached: telemetry?.hasData ? formatTokens(telemetry.cachedInputTokens) : "—",
      net: telemetry?.hasData ? formatTokens(telemetry.netNewInputTokens) : "—",
      output: telemetry?.hasData ? formatTokens(telemetry.outputTokens) : "—",
      rate: telemetry?.hasData ? formatPercent(telemetry.cacheHitRate) : "—",
      turns: telemetry?.hasData ? formatCount(telemetry.turns) : "—",
      tools: telemetry?.hasData ? formatCount(telemetry.toolCalls) : "—",
      consecutive: telemetry?.hasData ? formatCount(telemetry.consecutiveErrors) : "—",
      cost: telemetry?.hasData ? formatCost(telemetry.costUsd) : "—",
    };
    for (const [key, value] of Object.entries(values)) {
      const element = this.inspector.querySelector<HTMLElement>(`[data-tel="${key}"]`);
      if (element && element.textContent !== value) element.textContent = value;
    }
    const rate = this.inspector.querySelector<HTMLElement>('[data-tel="rate"]');
    if (rate) rate.className = `tone-${cacheTone(telemetry?.cacheHitRate ?? null)}`;
    const loop = this.inspector.querySelector<HTMLElement>("[data-loop-banner]");
    if (loop) {
      loop.hidden = job.loopHealth === "ok";
      loop.className = `loop-banner ${job.loopHealth === "tripped" ? "is-tripped" : "is-warning"}`;
      const reason = loop.querySelector<HTMLElement>("[data-loop-reason]");
      if (reason) reason.textContent = job.loopWarningReason || "连续错误或重复动作触发保护。";
    }
    const gateStatus = this.inspector.querySelector<HTMLElement>("[data-inspector-gate-status]");
    if (gateStatus) gateStatus.outerHTML = gateStatusChip(job.verification);
    const checks = this.inspector.querySelector<HTMLElement>("[data-gate-checks]");
    if (checks) checks.innerHTML = checkMarkup(job.verification);
    const diff = this.inspector.querySelector<HTMLElement>("[data-diff-scope]");
    if (diff) diff.innerHTML = diffMarkup(job);
    const review = this.inspector.querySelector<HTMLElement>(".review-line");
    if (review) review.innerHTML = reviewMarkup(job);
    const summary = this.inspector.querySelector<HTMLElement>("[data-inspector-summary]");
    if (summary) summary.textContent = summaryPreview(job);
    const actions = this.inspector.querySelector<HTMLElement>("[data-inspector-actions]");
    if (actions) actions.innerHTML = actionsMarkup(job, view);
  }

  private patchFiles(job: Job): void {
    const signature = filesSignature(job);
    if (signature === this.filesKey) return;
    this.filesKey = signature;
    const body = this.inspector.querySelector<HTMLElement>(".inspector-panel-inner");
    if (body) body.innerHTML = filesMarkup(job);
  }

  private patchLogs(job: Job): void {
    const value = logText(job);
    if (sameLogs(value, this.logValue)) return;
    this.logValue = value;
    const pre = this.inspector.querySelector<HTMLElement>("[data-log-tail]");
    if (!pre) return;
    const nearBottom = pre.scrollHeight - pre.scrollTop - pre.clientHeight < 32;
    pre.textContent = value;
    if (nearBottom) pre.scrollTop = pre.scrollHeight;
  }
}

function filesSignature(job: Job): string {
  return JSON.stringify({ files: job.changedFiles, diff: job.verification?.diffScope ?? null });
}

function inspectorSignature(job: Job, view: SidePanelView): string {
  return JSON.stringify({
    telemetry: job.telemetry,
    loop: [job.loopHealth, job.loopWarningReason],
    verification: job.verification,
    summary: job.summary,
    review: job.verification?.review ?? null,
    actions: actionsMarkup(job, view),
  });
}
