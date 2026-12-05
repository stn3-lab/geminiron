/**
 * Tiny dependency-free i18n for the side panel.
 *
 * The persisted setting is `auto | zh | en`. In `auto` mode the host locale
 * wins, then the browser language, then Chinese (the product's primary locale).
 * Switching language only mutates this module and notifies listeners, so the
 * whole panel can repaint live without a remount or network round-trip.
 */

export type UiLanguage = "auto" | "zh" | "en";
export type ResolvedLanguage = "zh" | "en";

type Vars = Record<string, string | number | null | undefined>;

export const ZH: Record<string, string> = {
  "app.name": "GeminIron",
  "app.session": "当前会话",
  "app.currentSession": "当前会话",
  "session.switch": "切换会话",
  "session.auto": "自动跟随当前会话",
  "session.recent": "最近会话",
  "session.none": "暂无可切换的会话",
  "session.jobCount": "{n} 个子代理",
  "unbound.title": "等待绑定当前会话",
  "unbound.body": "这是手动打开的侧边面板。在左侧发送一条消息即可自动绑定，或者在下面选择一个最近会话。",
  "unbound.or": "或",
  "unbound.pick": "选择一个最近会话",
  "unbound.listening": "正在等待左侧会话的活动…",
  "tab.cockpit": "驾驶舱",
  "tab.trajectory": "轨迹",
  "tab.stats": "统计",

  "view.starMap": "◎ 星图",
  "view.graph": "⎇ 谱系",
  "view.starMapShort": "星图",
  "view.graphShort": "谱系",
  "view.settings": "设置",
  "view.refresh": "刷新",
  "view.back": "← 返回",

  "live.idle": "空闲",
  "live.running": "运行中",
  "live.pending": "待接续",
  "pending.title": "已完成 · 待处理",
  "pending.item": "1 项已完成待处理",
  "pending.summary": "{n} 项已完成待处理",
  "pending.report": "汇报给主脑",
  "pending.reportShort": "汇报",
  "pending.reportAll": "全部汇报",
  "pending.dismiss": "忽略",
  "pending.dismissAll": "全部忽略",
  "pending.dismissItem": "忽略此项",
  "pending.expand": "展开待处理任务",
  "pending.collapse": "收起待处理任务",
  "pending.untitled": "已完成任务",
  "pending.awaitingShort": "有待处理汇报，等待你确认",
  "pending.failedReport": "汇报失败，请稍后重试。",
  "pending.failedDismiss": "操作失败，请稍后重试。",
  "live.title": "当前会话状态",

  "common.on": "开",
  "common.off": "关",
  "common.auto": "自动",
  "common.none": "无",
  "common.unknown": "未知",
  "common.loading": "加载中…",
  "common.retry": "重试",
  "common.refresh": "刷新",
  "common.close": "关闭",
  "common.cancel": "取消",
  "common.save": "保存",
  "common.recheck": "重新检测",
  "common.minutes": "{n} 分钟",
  "common.tokens": "token",
  "common.files": "{n} 个文件",
  "common.waiting": "等待首个任务…",

  "scorecard.label": "省流成绩单",
  "scorecard.brain": "主脑 · AGY",
  "scorecard.subagents": "子代理",
  "scorecard.cacheHit": "缓存命中 {pct}%",
  "scorecard.cacheHitNone": "缓存命中 --",
  "scorecard.meta": "{subagents} · {tools}",
  "scorecard.oneSubagent": "1 个子代理",
  "scorecard.subagentCount": "{n} 个子代理",
  "scorecard.oneTool": "1 次工具",
  "scorecard.tools": "{n} 次工具",
  "scorecard.oneTurn": "1 轮对话",
  "scorecard.turns": "{n} 轮对话",
  "scorecard.delegated": "派发 {n} 次子代理",
  "scorecard.delegatedOne": "派发 1 次子代理",
  "scorecard.brainMeta": "{turns} · {delegated}",
  "scorecard.brainMetaNoSubagents": "{turns} · 未派发子代理",
  "scorecard.empty": "等待首个任务…",
  "scorecard.tip": "同一刻度对照主脑与子代理的真实 token 消耗",

  "context.badge": "{pct}% · {tokens}",
  "context.ttlPill": "TTL {n}m",
  "context.used": "已用",
  "context.limit": "上限",
  "context.buckets": "构成",
  "context.ttlRemaining": "缓存 TTL 预计剩余",
  "context.warnThreshold": "预警阈值",
  "context.criticalThreshold": "临界阈值",
  "context.compact": "上下文已过预警线，建议尽快执行 /compact 精简会话。",
  "context.compactCritical": "上下文接近上限，请立即执行 /compact 或收口当前任务。",
  "context.noData": "暂未读取到上下文遥测",
  "context.arc": "主脑上下文占用",
  "context.ttlExpired": "已过期",
  "context.bucket.messages": "对话消息",
  "context.bucket.system_prompt": "系统提示",
  "context.bucket.system_tools": "内置工具",
  "context.bucket.mcp_tools": "MCP 工具",
  "context.bucket.skills": "技能",
  "context.bucket.rules_memory": "规则与记忆",
  "context.bucket.memory_files": "记忆文件",
  "context.bucket.host_context": "宿主上下文",

  "star.settled": "已沉淀",
  "star.settledCount": "已沉淀 · {n}",
  "star.openGraph": "点击展开/收起谱系 ›",
  "star.empty": "提出需求后，主脑会在这里派发子代理",
  "star.active": "活跃",
  "star.attention": "待处理",
  "star.settledGem": "已沉淀",
  "star.hoverHint": "悬停预览 · 点击节点查看谱系",

  "status.running": "运行中",
  "status.queued": "排队中",
  "status.verifying": "验证中",
  "status.succeeded": "已完成",
  "status.completed": "已完成",
  "status.cancelled": "已取消",
  "status.failed": "失败",
  "status.attention": "待处理",
  "status.resolved": "已解决",
  "status.archived": "已归档",
  "status.dismissed": "已忽略",
  "status.superseded": "旧批次归档",
  "status.retry": "重试解决",
  "status.downstream": "主脑修复",
  "status.pendingReview": "待审查",
  "status.reviewing": "审查中",
  "status.approved": "审查通过",
  "status.crossApproved": "跨审通过",
  "status.changesRequested": "待修改",
  "status.brainFixed": "已由主脑修复",
  "status.brainResolved": "主脑已裁定解决",
  "status.batchProgressed": "批次已推进解决",
  "status.crossRejected": "跨审打回",

  "popover.executor": "执行器",
  "popover.model": "模型",
  "popover.status": "状态",
  "popover.review": "审查",
  "popover.elapsed": "耗时",
  "popover.tokens": "Token",
  "popover.cache": "缓存",
  "popover.attempts": "续跑",
  "popover.attempt": "第 {n} 轮",
  "graph.runs": "{n} 轮",
  "graph.runsTitle": "共执行 {n} 轮（含续跑/修复）",
  "graph.runLabel": "第 {n} 轮",
  "popover.summary": "摘要",
  "popover.noSummary": "该任务暂未留下摘要。",
  "popover.files": "改动文件",
  "popover.filesSummary": "+{add} -{del} · {n} 个文件",
  "popover.noFiles": "未修改文件",
  "popover.dismiss": "标记已解决 / 归档",
  "popover.openFile": "在右侧打开",
  "failure.duration.sec": "{n} 秒",
  "failure.duration.min": "{n} 分钟",
  "failure.duration.hour": "{h} 小时 {m} 分",
  "failure.timedOut": "运行满 {duration}超时",
  "failure.idleTimeout": "空闲 {duration}无输出",
  "failure.loopGuard": "触发循环保护，已暂停",
  "failure.failed": "执行失败",
  "failure.cancelled": "任务已取消",
  "failure.touchedFiles": "已改动代码",
  "failure.noTouchedFiles": "未改动代码",
  "failure.headline": "{reason}（{touched}）",
  "failure.hint": "可让主脑继续处理，点击下方展开详情",
  "failure.graphHint": "可让主脑继续处理，或在此标记已解决",
  "popover.dependsOn": "前置依赖",
  "popover.blocks": "下游任务",
  "popover.noLinked": "暂无关联任务",
  "popover.archived": "已归档",
  "popover.attentionResolved": "已标记为解决",

  "graph.trunk": "主会话",
  "graph.title": "执行谱系",
  "graph.toggle": "展开/收起执行谱系",
  "graph.taskCount": "{n} 个任务",
  "graph.brainIdle": "主脑 · 空闲",
  "graph.brainWorking": "主脑 · 工作中",
  "graph.brainWarning": "主脑 · 预警",
  "graph.brainError": "主脑 · 待处理",
  "graph.branch": "子代理分支",
  "graph.depends": "依赖",
  "graph.review": "跨审",
  "graph.lane": "泳道 {n}",
  "graph.empty": "还没有可展示的任务谱系",
  "graph.expand": "展开详情",
  "graph.collapse": "收起详情",
  "graph.verification": "验收检查",
  "graph.files": "改动文件",
  "graph.filesToggle": "改动了 {n} 个文件",
  "graph.noChecks": "暂无验收数据",
  "graph.check.tests": "单测",
  "graph.check.typecheck": "类型检查",
  "graph.check.build": "构建",
  "graph.check.lint": "规范检查",
  "graph.check.diffScope": "范围",
  "graph.check.diff_scope": "范围",

  "settings.title": "设置",
  "settings.subtitle": "0 Token 即时生效 · 自动跟随宿主",
  "settings.appearance.title": "外观",
  "settings.appearance.auto": "已自动跟随 Antigravity · {theme}",
  "settings.appearance.dark": "深色",
  "settings.appearance.light": "浅色",
  "settings.appearance.hint": "主题由宿主上下文实时同步，不提供手动切换。",
  "settings.granularity.title": "调度粒度",
  "settings.granularity.coarse": "粗放",
  "settings.granularity.balanced": "均衡",
  "settings.granularity.fine": "精细",
  "settings.granularity.hint.coarse": "强耦合任务交给单个执行器端到端完成。",
  "settings.granularity.hint.balanced": "按模块、前后端与审查的自然边界拆分。",
  "settings.granularity.hint.fine": "拆成最小独立改动，最大化并行与短上下文。",
  "settings.env.locked": "由环境变量 {env} 锁定",
  "settings.context.title": "上下文预警",
  "settings.context.warn": "预警 %",
  "settings.context.critical": "临界 %",
  "settings.context.hint": "预警 30–90%，临界 40–98%；严重阈值至少高于预警阈值 5%。",
  "settings.ttl.title": "TTL 缓存预警（估算）",
  "settings.ttl.enable": "启用 TTL 预警",
  "settings.ttl.minutes": "估算 TTL 窗口",
  "settings.ttl.hint": "仅按空闲时间估算缓存剩余寿命，避免额外请求。",
  "settings.agents.title": "本地 Agent 状态",
  "settings.agents.available": "可用",
  "settings.agents.unavailable": "不可用",
  "settings.agents.version": "版本",
  "settings.agents.default": "默认",
  "settings.agents.defaultActive": "✓ 默认",
  "settings.agents.setDefault": "设为默认",
  "settings.agents.defaultHint": "仅可选用已检测到的执行器。",
  "settings.sidebar.title": "左侧会话标题",
  "settings.sidebar.toggle": "显示任务状态前缀",
  "settings.sidebar.hint": "运行中显示 ⚡，待处理显示 🔴，有待处理汇报显示 🔔；关闭后立即移除已托管前缀并恢复原标题。",
  "settings.developer.title": "开发者工具",
  "settings.developer.showTabs": "显示「轨迹」与「统计」标签页",
  "settings.developer.hint": "默认隐藏，保持驾驶舱极简；开启后可检查轨迹与统计。",
  "settings.language.title": "界面语言",
  "settings.language.auto": "跟随系统",
  "settings.language.zh": "简体中文",
  "settings.language.en": "English",
  "settings.language.hint": "切换后整个侧边栏立即生效。",
  "settings.saved": "设置已保存",
  "settings.probing": "正在重新检测执行器…",
  "settings.probed": "执行器状态已更新",
  "settings.failed": "设置同步失败，请稍后重试。",
};

export const EN: Record<string, string> = {
  "app.name": "GeminIron",
  "app.session": "Current session",
  "app.currentSession": "Current session",
  "session.switch": "Switch session",
  "session.auto": "Follow active session (Auto)",
  "session.recent": "Recent sessions",
  "session.none": "No other sessions to switch to",
  "session.jobCount": "{n} subagents",
  "unbound.title": "Waiting to bind this session",
  "unbound.body": "Opened manually. Send a message on the left to bind automatically, or pick a recent session below.",
  "unbound.or": "or",
  "unbound.pick": "Pick a recent session",
  "unbound.listening": "Listening for activity in the left conversation…",
  "tab.cockpit": "Cockpit",
  "tab.trajectory": "Trajectory",
  "tab.stats": "Statistics",

  "view.starMap": "◎ Star Map",
  "view.graph": "⎇ Graph",
  "view.starMapShort": "Star Map",
  "view.graphShort": "Graph",
  "view.settings": "Settings",
  "view.refresh": "Refresh",
  "view.back": "← Back",

  "live.idle": "Idle",
  "live.running": "Running",
  "live.pending": "Pending",
  "pending.title": "Completed · Pending action",
  "pending.item": "1 completed · awaiting action",
  "pending.summary": "{n} completed · awaiting action",
  "pending.report": "Report to Brain",
  "pending.reportShort": "Report",
  "pending.reportAll": "Report all",
  "pending.dismiss": "Dismiss",
  "pending.dismissAll": "Dismiss all",
  "pending.dismissItem": "Dismiss this item",
  "pending.expand": "Show pending tasks",
  "pending.collapse": "Hide pending tasks",
  "pending.untitled": "Completed task",
  "pending.awaitingShort": "Pending completion awaits your action",
  "pending.failedReport": "Report failed. Please retry.",
  "pending.failedDismiss": "Action failed. Please retry.",
  "live.title": "Current session status",

  "common.on": "On",
  "common.off": "Off",
  "common.auto": "Auto",
  "common.none": "None",
  "common.unknown": "Unknown",
  "common.loading": "Loading…",
  "common.retry": "Retry",
  "common.refresh": "Refresh",
  "common.close": "Close",
  "common.cancel": "Cancel",
  "common.save": "Save",
  "common.recheck": "Re-check",
  "common.minutes": "{n} min",
  "common.tokens": "tokens",
  "common.files": "{n} files",
  "common.waiting": "Waiting for first task…",

  "scorecard.label": "Session scorecard",
  "scorecard.brain": "Brain · AGY",
  "scorecard.subagents": "Subagents",
  "scorecard.cacheHit": "Cache hit {pct}%",
  "scorecard.cacheHitNone": "Cache hit --",
  "scorecard.meta": "{subagents} · {tools}",
  "scorecard.oneSubagent": "1 subagent",
  "scorecard.subagentCount": "{n} subagents",
  "scorecard.oneTool": "1 tool",
  "scorecard.tools": "{n} tools",
  "scorecard.oneTurn": "1 turn",
  "scorecard.turns": "{n} turns",
  "scorecard.delegated": "{n} subagents",
  "scorecard.delegatedOne": "1 subagent",
  "scorecard.brainMeta": "{turns} · {delegated}",
  "scorecard.brainMetaNoSubagents": "{turns} · no subagents",
  "scorecard.empty": "Waiting for first task…",
  "scorecard.tip": "Main-session vs subagent tokens on the exact same scale",

  "context.badge": "{pct}% · {tokens}",
  "context.ttlPill": "TTL {n}m",
  "context.used": "Used",
  "context.limit": "Limit",
  "context.buckets": "Breakdown",
  "context.ttlRemaining": "Estimated cache TTL remaining",
  "context.warnThreshold": "Warning threshold",
  "context.criticalThreshold": "Critical threshold",
  "context.compact": "Context is past the warning line. Run /compact to slim the session.",
  "context.compactCritical": "Context is near the limit. Run /compact now or wrap up.",
  "context.noData": "No context telemetry yet",
  "context.arc": "Brain context occupancy",
  "context.ttlExpired": "Expired",
  "context.bucket.messages": "Messages",
  "context.bucket.system_prompt": "System prompt",
  "context.bucket.system_tools": "Built-in tools",
  "context.bucket.mcp_tools": "MCP tools",
  "context.bucket.skills": "Skills",
  "context.bucket.rules_memory": "Rules & memory",
  "context.bucket.memory_files": "Memory files",
  "context.bucket.host_context": "Host context",

  "star.settled": "Settled",
  "star.settledCount": "Settled · {n}",
  "star.openGraph": "Toggle graph ›",
  "star.empty": "Ask for something and the Brain will dispatch subagents here",
  "star.active": "Active",
  "star.attention": "Needs attention",
  "star.settledGem": "Settled",
  "star.hoverHint": "Hover to preview · click a node to inspect the graph",

  "status.running": "Running",
  "status.queued": "Queued",
  "status.verifying": "Verifying",
  "status.succeeded": "Succeeded",
  "status.completed": "Completed",
  "status.cancelled": "Cancelled",
  "status.failed": "Failed",
  "status.attention": "Needs attention",
  "status.resolved": "Resolved",
  "status.archived": "Archived",
  "status.dismissed": "Dismissed",
  "status.superseded": "Superseded batch",
  "status.retry": "Resolved by retry",
  "status.downstream": "Fixed downstream",
  "status.pendingReview": "Pending review",
  "status.reviewing": "Reviewing",
  "status.approved": "Review passed",
  "status.crossApproved": "Cross-review passed",
  "status.changesRequested": "Changes requested",
  "status.brainFixed": "Fixed by Brain",
  "status.brainResolved": "Resolved by Brain",
  "status.batchProgressed": "Superseded by batch progress",
  "status.crossRejected": "Cross-review rejected",

  "popover.executor": "Executor",
  "popover.model": "Model",
  "popover.status": "Status",
  "popover.review": "Review",
  "popover.elapsed": "Elapsed",
  "popover.tokens": "Tokens",
  "popover.cache": "Cache",
  "popover.attempts": "Runs",
  "popover.attempt": "Run {n}",
  "graph.runs": "{n} runs",
  "graph.runsTitle": "Executed in {n} rounds (including follow-up/resume runs)",
  "graph.runLabel": "Run {n}",
  "popover.summary": "Summary",
  "popover.noSummary": "No summary was recorded for this task.",
  "popover.files": "Changed files",
  "popover.filesSummary": "+{add} -{del} · {n} files",
  "popover.noFiles": "No changed files",
  "popover.dismiss": "Mark resolved / archive",
  "popover.openFile": "Open in right pane",
  "failure.duration.sec": "{n}s",
  "failure.duration.min": "{n}m",
  "failure.duration.hour": "{h}h {m}m",
  "failure.timedOut": "Timed out after {duration}",
  "failure.idleTimeout": "No output for {duration}",
  "failure.loopGuard": "Loop guard tripped; paused",
  "failure.failed": "Execution failed",
  "failure.cancelled": "Task cancelled",
  "failure.touchedFiles": "code changed",
  "failure.noTouchedFiles": "no code changed",
  "failure.headline": "{reason} ({touched})",
  "failure.hint": "Ask Brain to retry, click to inspect below",
  "failure.graphHint": "Ask Brain to retry, or mark it resolved below",
  "popover.dependsOn": "Depends on",
  "popover.blocks": "Blocks",
  "popover.noLinked": "No linked tasks",
  "popover.archived": "Archived",
  "popover.attentionResolved": "Marked as resolved",

  "graph.trunk": "Main session",
  "graph.title": "Execution graph",
  "graph.toggle": "Expand / collapse execution graph",
  "graph.taskCount": "{n} tasks",
  "graph.brainIdle": "Brain · Idle",
  "graph.brainWorking": "Brain · Working",
  "graph.brainWarning": "Brain · Warning",
  "graph.brainError": "Brain · Attention",
  "graph.branch": "Subagent branch",
  "graph.depends": "Depends on",
  "graph.review": "Cross-review",
  "graph.lane": "Lane {n}",
  "graph.empty": "No task lineage to show yet",
  "graph.expand": "Expand details",
  "graph.collapse": "Collapse details",
  "graph.verification": "Verification",
  "graph.files": "Changed files",
  "graph.filesToggle": "{n} files changed",
  "graph.noChecks": "No verification data",
  "graph.check.tests": "Tests",
  "graph.check.typecheck": "Typecheck",
  "graph.check.build": "Build",
  "graph.check.lint": "Lint",
  "graph.check.diffScope": "Scope",
  "graph.check.diff_scope": "Scope",

  "settings.title": "Settings",
  "settings.subtitle": "Applies instantly at 0 tokens · follows the host",
  "settings.appearance.title": "Appearance",
  "settings.appearance.auto": "Auto-following Antigravity · {theme}",
  "settings.appearance.dark": "Dark",
  "settings.appearance.light": "Light",
  "settings.appearance.hint": "Theme syncs live from the host context; there is no manual switch.",
  "settings.granularity.title": "Delegation granularity",
  "settings.granularity.coarse": "Coarse",
  "settings.granularity.balanced": "Balanced",
  "settings.granularity.fine": "Fine",
  "settings.granularity.hint.coarse": "Hand tightly coupled work to one executor end-to-end.",
  "settings.granularity.hint.balanced": "Split along modules, frontend/backend, and review boundaries.",
  "settings.granularity.hint.fine": "Split into the smallest independent changes for maximum parallelism.",
  "settings.env.locked": "Locked by env {env}",
  "settings.context.title": "Context alerts",
  "settings.context.warn": "Warning %",
  "settings.context.critical": "Critical %",
  "settings.context.hint": "Warning 30–90%, critical 40–98%; critical must be at least 5% above warning.",
  "settings.ttl.title": "Cache TTL alert (Est.)",
  "settings.ttl.enable": "Enable TTL alert",
  "settings.ttl.minutes": "Estimated TTL window",
  "settings.ttl.hint": "Estimated from idle time only — no extra requests are made.",
  "settings.agents.title": "Local agents",
  "settings.agents.available": "Available",
  "settings.agents.unavailable": "Unavailable",
  "settings.agents.version": "Version",
  "settings.agents.default": "Default",
  "settings.agents.defaultActive": "✓ Default",
  "settings.agents.setDefault": "Set default",
  "settings.agents.defaultHint": "Only detected executors can be selected.",
  "settings.sidebar.title": "Sidebar Conversation Titles",
  "settings.sidebar.toggle": "Show task status prefix",
  "settings.sidebar.hint": "Shows ⚡ while running, 🔴 for attention, and 🔔 while a completion awaits action; turning it off immediately strips managed prefixes and restores the original title.",
  "settings.developer.title": "Developer Tools",
  "settings.developer.showTabs": "Show Trajectory & Statistics tabs",
  "settings.developer.hint": "Hidden by default to keep the cockpit minimal; enable to inspect trajectory and statistics.",
  "settings.language.title": "Language",
  "settings.language.auto": "Follow system",
  "settings.language.zh": "简体中文",
  "settings.language.en": "English",
  "settings.language.hint": "The entire side panel updates immediately.",
  "settings.saved": "Settings saved",
  "settings.probing": "Re-checking executors…",
  "settings.probed": "Executor status updated",
  "settings.failed": "Could not sync settings. Please retry.",
};

const DICTIONARIES: Record<ResolvedLanguage, Record<string, string>> = { zh: ZH, en: EN };

const CONTEXT_BUCKET_KEYS = new Set([
  "messages",
  "system_prompt",
  "system_tools",
  "mcp_tools",
  "skills",
  "rules_memory",
  "memory_files",
  "host_context",
]);

/**
 * Stable context-breakdown labels. Known backend keys always translate with
 * the active language; unknown keys fall back to the backend label so future
 * buckets never render a raw `context.bucket.*` key.
 */
export function contextBucketLabel(bucket: { key: string; label?: string }): string {
  if (CONTEXT_BUCKET_KEYS.has(bucket.key)) return t(`context.bucket.${bucket.key}`);
  return bucket.label?.trim() || bucket.key;
}

function normalizeLanguage(value: unknown): UiLanguage {
  const raw = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (raw === "zh" || raw === "zh-cn" || raw === "zh-hans" || raw === "chinese") return "zh";
  if (raw === "en" || raw === "en-us" || raw === "en-gb" || raw === "english") return "en";
  return "auto";
}

function isChineseLocale(locale: string | null | undefined): boolean {
  return typeof locale === "string" && /^zh\b|^zh[-_]/i.test(locale.trim());
}

export function resolveLanguage(
  setting: unknown,
  hostLocale?: string | null,
  navigatorLanguage?: string | null,
): ResolvedLanguage {
  const normalized = normalizeLanguage(setting);
  if (normalized === "zh" || normalized === "en") return normalized;
  const locale = hostLocale || navigatorLanguage || "";
  return isChineseLocale(locale) ? "zh" : "en";
}

function interpolate(template: string, vars?: Vars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    const value = vars[key];
    // `null` / `undefined` intentionally leave the placeholder visible only for
    // diagnostics; normal callers always pass strings or numbers.
    return value === null || value === undefined ? match : String(value);
  });
}

export function formatCount(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0";
  const rounded = Math.round(value);
  return rounded.toLocaleString("en-US");
}

export class I18n {
  private language: ResolvedLanguage = "zh";
  private setting: UiLanguage = "auto";
  private hostLocale: string | null = null;
  private readonly listeners = new Set<(language: ResolvedLanguage) => void>();

  getLanguage(): ResolvedLanguage {
    return this.language;
  }

  getSetting(): UiLanguage {
    return this.setting;
  }

  setHostLocale(locale: string | null | undefined): void {
    this.hostLocale = typeof locale === "string" && locale.trim() ? locale.trim() : null;
    this.apply(this.setting);
  }

  setLanguage(setting: unknown): ResolvedLanguage {
    this.apply(normalizeLanguage(setting));
    return this.language;
  }

  private apply(setting: UiLanguage): void {
    this.setting = setting;
    const navigatorLanguage =
      typeof navigator !== "undefined" && typeof navigator.language === "string" ? navigator.language : null;
    const next = resolveLanguage(setting, this.hostLocale, navigatorLanguage);
    if (next === this.language) return;
    this.language = next;
    for (const listener of this.listeners) {
      try {
        listener(next);
      } catch {
        /* one broken listener must never stop the rest of the panel */
      }
    }
  }

  onChange(listener: (language: ResolvedLanguage) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  t(key: string, vars?: Vars): string {
    const template = DICTIONARIES[this.language][key] ?? ZH[key] ?? key;
    return interpolate(template, vars);
  }
}

export const i18n = new I18n();

export function t(key: string, vars?: Vars): string {
  return i18n.t(key, vars);
}

export function setLanguage(setting: unknown): ResolvedLanguage {
  return i18n.setLanguage(setting);
}

export function getLanguage(): ResolvedLanguage {
  return i18n.getLanguage();
}

export function languageFromSettings(settings: Record<string, unknown> | null | undefined): UiLanguage {
  return normalizeLanguage(settings?.language);
}

export function onLanguageChange(listener: (language: ResolvedLanguage) => void): () => void {
  return i18n.onChange(listener);
}

/** Read the locally persisted view (does not touch the backend settings). */
export function readStoredLanguage(): UiLanguage {
  try {
    return normalizeLanguage(globalThis.localStorage?.getItem("geminiron:language"));
  } catch {
    return "auto";
  }
}

export function storeLanguage(setting: UiLanguage): void {
  try {
    globalThis.localStorage?.setItem("geminiron:language", setting);
  } catch {
    /* storage can be unavailable in a sandboxed webview */
  }
}
