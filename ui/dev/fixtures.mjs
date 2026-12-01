/**
 * Curated offline datasets and stateful mock MCP tool responder for the standalone
 * UI Workbench (`npm --prefix ui run dev` / `npm run dev:ui`).
 *
 * Uses strictly generic, project-neutral sample data so UI changes can be
 * verified across edge cases without starting an AI conversation.
 */

const BASE_NOW = new Date("2026-11-29T17:30:00+08:00");

function isoMinus(minutes) {
  return new Date(BASE_NOW.getTime() - minutes * 60_000).toISOString();
}

function buildDailyCells(intensity = 1, coldFactor = 1) {
  const cells = [];
  const baseDay = new Date(BASE_NOW);
  baseDay.setHours(0, 0, 0, 0);
  for (let offset = 34; offset >= 0; offset -= 1) {
    const day = new Date(baseDay);
    day.setDate(day.getDate() - offset);
    const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
    const label = `${day.getMonth() + 1}/${day.getDate()}`;
    const weekday = (day.getDay() + 6) % 7;
    const wave = (Math.sin((34 - offset) * 0.55) + 1.15) * (weekday >= 5 ? 0.45 : 1);
    const active = offset % 6 === 4 ? 0 : wave * intensity;
    const uncached = Math.round(active * 68_000);
    const cached = Math.round(active * 540_000);
    const output = Math.round(active * 12_500);
    const coldCount = active > 1.2 ? Math.round(coldFactor * (offset % 3 === 0 ? 4 : 2)) : active > 0 ? 1 : 0;
    const coldTokens = coldCount * 38_000;
    const execTotal = active > 0.8 ? Math.round(active * 180_000) : 0;
    cells.push({
      date_key: key,
      label,
      weekday,
      uncached_input_tokens: uncached,
      cached_input_tokens: cached,
      output_tokens: output,
      cold_start_tokens: coldTokens,
      cold_start_count: coldCount,
      calls: active > 0 ? Math.max(2, Math.round(active * 14)) : 0,
      executor_tokens: execTotal,
      executor_uncached_tokens: Math.round(execTotal * 0.22),
    });
  }
  return cells;
}

function buildTimeline(windowKey, scale = 1) {
  const hourly = windowKey === "5h" || windowKey === "today" || windowKey === "since_reset";
  const count = hourly ? 12 : 10;
  const rows = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const dt = new Date(BASE_NOW.getTime() - i * (hourly ? 3600_000 : 86_400_000));
    const label = hourly
      ? `${String(dt.getHours()).padStart(2, "0")}:00`
      : `${dt.getMonth() + 1}/${dt.getDate()}`;
    const factor = ((count - i) / count + 0.35) * scale;
    const uncached = Math.round(factor * 42_000);
    const cached = Math.round(factor * 290_000);
    const output = Math.round(factor * 6_400);
    rows.push({
      bucket_key: `${windowKey}-${i}`,
      label,
      uncached_input_tokens: uncached,
      cached_input_tokens: cached,
      output_tokens: output,
      cold_start_tokens: i % 4 === 1 ? Math.round(uncached * 0.55) : 0,
      calls: Math.max(1, Math.round(factor * 9)),
    });
  }
  return rows;
}

const WINDOW_SCALE = {
  "5h": { label: "近 5 小时", scale: 0.45, startIso: isoMinus(300) },
  since_reset: { label: "本周重置起 (周四 06:00)", scale: 1.0, startIso: isoMinus(60 * 78) },
  today: { label: "今天", scale: 0.65, startIso: isoMinus(60 * 11) },
  "7d": { label: "近 7 天", scale: 1.45, startIso: isoMinus(60 * 24 * 7) },
  all: { label: "全部时间", scale: 2.3, startIso: isoMinus(60 * 24 * 28) },
};

const SHARED_DETAILS = {
  mcp_tools: {
    total_count: 14,
    loaded_count: 3,
    servers: [
      {
        server: "acme_bridge",
        total_tools: 8,
        loaded_tools: 2,
        loaded_tokens: 1_940,
        deferred_tokens: 4_820,
        tools: [
          { name: "dispatch_task", loaded: true, tokens: 1_120 },
          { name: "get_task_details", loaded: true, tokens: 820 },
          { name: "merge_worktree", loaded: false, tokens: 780 },
          { name: "manage_job", loaded: false, tokens: 640 },
        ],
      },
      {
        server: "docs_search",
        total_tools: 6,
        loaded_tools: 1,
        loaded_tokens: 680,
        deferred_tokens: 3_110,
        tools: [
          { name: "search_docs", loaded: true, tokens: 680 },
          { name: "read_schema", loaded: false, tokens: 590 },
        ],
      },
    ],
  },
  skills: {
    total_count: 6,
    loaded_count: 2,
    items: [
      { name: "delegate-and-review", source: "plugin", loaded: true, tokens: 1_850, path: "skills/delegate-and-review/SKILL.md" },
      { name: "web-perf", source: "plugin", loaded: true, tokens: 1_420, path: "skills/web-perf/SKILL.md" },
      { name: "api-migration", source: "builtin", loaded: false, tokens: 2_300, path: "builtin/skills/api-migration/SKILL.md" },
    ],
  },
  memory_files: {
    total_count: 3,
    items: [
      { name: "AGENTS.md", kind: "workspace", tokens: 1_640, path: "/workspace/acme-app/AGENTS.md" },
      { name: "orchestration-policy.md", kind: "rule", tokens: 980, path: "rules/orchestration-policy.md" },
      { name: "architecture-notes.md", kind: "knowledge", tokens: 1_180, path: "knowledge/architecture-notes.md" },
    ],
  },
};

const CONVERSATION_BANK = {
  "conv-compact": {
    id: "conv-compact",
    title: "重构上下文压缩统计与切换防抖",
    project_name: "acme-app",
    project_root: "/workspace/acme-app",
    model: "gemini-4-hydrogen-high",
    total_used_tokens: 31_240,
    window_limit: 1_000_000,
    compaction_count: 1,
    last_compaction_at: isoMinus(1),
    idle_sec: 35,
    buckets: [
      { key: "messages", label: "消息", tokens: 7_420, pct: 0.74, estimated: true, expandable: false, count: 4 },
      { key: "system_prompt", label: "系统提示", tokens: 6_600, pct: 0.66, estimated: true, expandable: false, count: 0 },
      { key: "system_tools", label: "系统工具", tokens: 5_400, pct: 0.54, estimated: true, expandable: false, count: 0 },
      { key: "mcp_tools", label: "MCP 工具", tokens: 2_620, pct: 0.26, estimated: true, expandable: true, count: 3 },
      { key: "skills", label: "技能", tokens: 5_400, pct: 0.54, estimated: true, expandable: true, count: 6 },
      { key: "memory_files", label: "规则与记忆", tokens: 3_800, pct: 0.38, estimated: true, expandable: true, count: 3 },
    ],
    alerts: [],
    turns: [
      { step_index: 10, turn_number: 8, kind: "turn", created_at: isoMinus(28), model: "gemini-4-hydrogen-high", model_tier: "high", label: "排查 Context 桶缩放误差", input_tokens: 24_000, cache_read_tokens: 382_000, output_tokens: 1_800, total_prompt_tokens: 406_000, cache_hit_rate: 0.941, is_cold_start: false, gap_sec: 18, in_active_window: false },
      { step_index: 12, turn_number: 8, kind: "checkpoint", created_at: isoMinus(1), model: "gemini-4-hydrogen-high", model_tier: "high", label: "上下文压缩检查点", input_tokens: 425_121, cache_read_tokens: 0, output_tokens: 5_400, total_prompt_tokens: 425_121, cache_hit_rate: 0, is_cold_start: false, gap_sec: 1620, in_active_window: true },
      { step_index: 14, turn_number: 9, kind: "turn", created_at: isoMinus(0.5), model: "gemini-4-hydrogen-high", model_tier: "high", label: "核对压缩后的摘要窗口大小", input_tokens: 30_560, cache_read_tokens: 0, output_tokens: 680, total_prompt_tokens: 30_560, cache_hit_rate: 0, is_cold_start: false, gap_sec: 30, in_active_window: true },
    ],
  },
  "conv-heavy": {
    id: "conv-heavy",
    title: "大型订单引擎迁移与全链路联调",
    project_name: "acme-app",
    project_root: "/workspace/acme-app",
    model: "gemini-4-hydrogen-high",
    total_used_tokens: 425_121,
    window_limit: 1_000_000,
    compaction_count: 0,
    last_compaction_at: null,
    idle_sec: 1680,
    buckets: [
      { key: "messages", label: "消息", tokens: 396_301, pct: 39.63, estimated: false, expandable: false, count: 64 },
      { key: "system_prompt", label: "系统提示", tokens: 7_200, pct: 0.72, estimated: true, expandable: false, count: 0 },
      { key: "system_tools", label: "系统工具", tokens: 5_900, pct: 0.59, estimated: true, expandable: false, count: 0 },
      { key: "mcp_tools", label: "MCP 工具", tokens: 4_120, pct: 0.41, estimated: true, expandable: true, count: 5 },
      { key: "skills", label: "技能", tokens: 6_900, pct: 0.69, estimated: true, expandable: true, count: 6 },
      { key: "memory_files", label: "规则与记忆", tokens: 4_700, pct: 0.47, estimated: true, expandable: true, count: 3 },
    ],
    alerts: [
      {
        id: "context_critical",
        severity: "critical",
        title: "上下文过高，强烈建议 /compact",
        detail: "当前上下文 425,121 tokens，已超过严重阈值 (350,000)。继续长任务可能触发强制压缩或缓存失效。",
        action_hint: "尽快执行 /compact，或拆分为子任务后继续。",
      },
      {
        id: "cold_start_latest",
        severity: "warning",
        title: "上一轮发生缓存冷启动",
        detail: "上一轮缓存读取为 0，425,121 tokens 按新输入重新计费。",
        action_hint: "保持连续对话节奏，避免长时间静默后继续同一会话。",
      },
      {
        id: "cache_ttl_risk",
        severity: "warning",
        title: "上下文较重且已静默 28 分钟，缓存可能即将失效",
        detail: "当前上下文 425,121 tokens，缓存 TTL 通常为 5~60 分钟，过期后继续会全量重算提示词。",
        action_hint: "继续前建议 /compact，或在缓存过期后重新开始任务。",
      },
    ],
    turns: [
      { step_index: 40, turn_number: 22, kind: "turn", created_at: isoMinus(48), model: "gemini-4-hydrogen-high", model_tier: "high", label: "编辑: order_settlement.ts", input_tokens: 18_400, cache_read_tokens: 342_000, output_tokens: 2_210, total_prompt_tokens: 360_400, cache_hit_rate: 0.949, is_cold_start: false, gap_sec: 14, in_active_window: true },
      { step_index: 43, turn_number: 23, kind: "turn", created_at: isoMinus(28), model: "gemini-4-hydrogen-high", model_tier: "high", label: "运行结算集成测试并核对失败用例", input_tokens: 425_121, cache_read_tokens: 0, output_tokens: 3_480, total_prompt_tokens: 425_121, cache_hit_rate: 0, is_cold_start: true, gap_sec: 1200, in_active_window: true },
    ],
  },
  "conv-swarm": {
    id: "conv-swarm",
    title: "并行实现支付网关与跨模型审查",
    project_name: "acme-pay",
    project_root: "/workspace/acme-pay",
    model: "gemini-4-neon-high",
    total_used_tokens: 128_600,
    window_limit: 1_000_000,
    compaction_count: 0,
    last_compaction_at: null,
    idle_sec: 42,
    buckets: [
      { key: "messages", label: "消息", tokens: 104_800, pct: 10.48, estimated: false, expandable: false, count: 19 },
      { key: "system_prompt", label: "系统提示", tokens: 6_600, pct: 0.66, estimated: true, expandable: false, count: 0 },
      { key: "system_tools", label: "系统工具", tokens: 5_400, pct: 0.54, estimated: true, expandable: false, count: 0 },
      { key: "mcp_tools", label: "MCP 工具", tokens: 2_620, pct: 0.26, estimated: true, expandable: true, count: 3 },
      { key: "skills", label: "技能", tokens: 5_380, pct: 0.54, estimated: true, expandable: true, count: 6 },
      { key: "memory_files", label: "规则与记忆", tokens: 3_800, pct: 0.38, estimated: true, expandable: true, count: 3 },
    ],
    alerts: [],
    turns: [
      { step_index: 12, turn_number: 6, kind: "turn", created_at: isoMinus(4), model: "gemini-4-neon-high", model_tier: "high", label: "分派后端适配器与前端对账视图", input_tokens: 6_200, cache_read_tokens: 112_400, output_tokens: 940, total_prompt_tokens: 118_600, cache_hit_rate: 0.948, is_cold_start: false, gap_sec: 22, in_active_window: true },
      { step_index: 15, turn_number: 7, kind: "turn", created_at: isoMinus(0.7), model: "gemini-4-neon-high", model_tier: "high", label: "派发 Claude 跨模型审查", input_tokens: 4_100, cache_read_tokens: 124_500, output_tokens: 580, total_prompt_tokens: 128_600, cache_hit_rate: 0.968, is_cold_start: false, gap_sec: 40, in_active_window: true },
    ],
  },
};

function makeJobs(scenario) {
  if (scenario === "empty_standby") return [];
  if (scenario === "post_compact") {
    return [
      {
        job_id: "codex-1042-a1",
        executor: "codex",
        role: "implementer",
        phase: "execute",
        task_title: "修复压缩后上下文重算与防抖切换",
        batch_id: "ctx-polish",
        project_root: "/workspace/acme-app",
        project_name: "acme-app",
        status: "completed",
        stage: "done",
        orb_state: "completed",
        orb_status_text: "已验收",
        vendor: "codex",
        resolved_model: "gpt-5-codex",
        model_provider: "openai",
        activity_label: "等待合并",
        stage_progress: 1,
        idle_sec: 0,
        created_at: isoMinus(32),
        started_at: isoMinus(31.5),
        finished_at: isoMinus(24),
        changed_files: [
          { path: "src/context_monitor.ts", additions: 28, deletions: 4 },
          { path: "ui/src/monitorView.ts", additions: 42, deletions: 12 },
        ],
        summary: "已完成压缩上下文估值修正与请求序列号防抖。",
        telemetry: {
          input_tokens: 48_200,
          cached_input_tokens: 34_100,
          cache_creation_tokens: 2_800,
          output_tokens: 6_140,
          total_tokens: 54_340,
          cache_hit_rate: 0.707,
          turns: 6,
          tool_calls: 11,
          total_errors: 0,
          cost_usd: 0.24,
        },
        verification: {
          gate_status: "passed",
          checks: [
            { name: "tests", label: "单测", status: "passed", summary: "42/42 passed" },
            { name: "typecheck", label: "类型检查", status: "passed" },
          ],
          review: { status: "approved", reviewer_executor: "claude" },
        },
        logs: { stdout_tail: ["[test] 42 passed, 0 failed", "[build] dashboard.html ready"], stderr_tail: [] },
      },
    ];
  }
  return [
    {
      job_id: "codex-2081-b2",
      executor: "codex",
      role: "implementer",
      phase: "execute",
      task_title: "实现异步幂等回调与签名校验",
      batch_id: "pay-gateway-v2",
      project_root: "/workspace/acme-pay",
      project_name: "acme-pay",
      status: "completed",
      stage: "done",
      orb_state: "completed",
      orb_status_text: "已完成",
      vendor: "codex",
      resolved_model: "gpt-5-codex",
      model_provider: "openai",
      activity_label: "已完成",
      stage_progress: 1,
      idle_sec: 0,
      created_at: isoMinus(14),
      started_at: isoMinus(13.8),
      finished_at: isoMinus(5),
      changed_files: [
        { path: "src/webhook/verify.ts", additions: 84, deletions: 11 },
        { path: "tests/verify.test.ts", additions: 65, deletions: 0 },
      ],
      summary: "已完成 HMAC-SHA256 签名时间窗校验与重放防护测试。",
      telemetry: {
        input_tokens: 162_000,
        cached_input_tokens: 121_000,
        cache_creation_tokens: 9_400,
        output_tokens: 14_200,
        total_tokens: 176_200,
        cache_hit_rate: 0.747,
        turns: 11,
        tool_calls: 24,
        total_errors: 0,
        cost_usd: 0.68,
      },
      verification: {
        gate_status: "passed",
        checks: [
          { name: "tests", label: "单测", status: "passed", summary: "18/18" },
          { name: "typecheck", label: "类型", status: "passed" },
          { name: "diff_scope", label: "范围", status: "passed" },
        ],
        review: { status: "approved", reviewer_executor: "claude" },
      },
      logs: { stdout_tail: ["PASS tests/verify.test.ts (18 cases)"], stderr_tail: [] },
    },
    {
      job_id: "claude-2082-c9",
      executor: "claude",
      role: "reviewer",
      phase: "review",
      depends_on: ["codex-2081-b2"],
      task_title: "跨模型安全与边界回归审查",
      batch_id: "pay-gateway-v2",
      project_root: "/workspace/acme-pay",
      project_name: "acme-pay",
      status: "running",
      stage: "working",
      orb_state: "executing",
      orb_status_text: "审查中",
      vendor: "claude",
      resolved_model: "claude-sonnet-4-5",
      model_provider: "anthropic",
      activity_label: "检查并发重放用例",
      stage_progress: 0.65,
      idle_sec: 18,
      created_at: isoMinus(4.8),
      started_at: isoMinus(4.7),
      changed_files: [],
      summary: "正在核对时间窗偏移与异常签名降级路径…",
      telemetry: {
        input_tokens: 94_000,
        cached_input_tokens: 68_500,
        cache_creation_tokens: 12_200,
        output_tokens: 5_120,
        total_tokens: 99_120,
        cache_hit_rate: 0.729,
        turns: 4,
        tool_calls: 9,
        total_errors: 0,
        cost_usd: 0.41,
      },
      verification: { gate_status: "pending", checks: [] },
      logs: { stdout_tail: ["Reading src/webhook/verify.ts...", "Checking constant-time compare..."], stderr_tail: [] },
    },
    ...(scenario === "heavy_alerts"
      ? [
          {
            job_id: "codex-2083-w7",
            executor: "codex",
            role: "tester",
            phase: "verify",
            depends_on: ["codex-2081-b2"],
            task_title: "全量压力测试（静默预警演示）",
            batch_id: "pay-gateway-v2",
            project_root: "/workspace/acme-pay",
            project_name: "acme-pay",
            status: "running",
            stage: "thinking",
            orb_state: "stalled",
            orb_status_text: "静默 4m",
            vendor: "codex",
            resolved_model: "gpt-5-codex",
            model_provider: "openai",
            activity_label: "等待数据库锁释放",
            stage_progress: 0.4,
            idle_sec: 245,
            idle_state: "warning",
            loop_health: "warning",
            loop_warning_reason: "连续 5 次遇到端口占用重试",
            created_at: isoMinus(9),
            started_at: isoMinus(8.8),
            changed_files: [],
            summary: "等待测试沙箱端口释放后重试端到端压测。",
            telemetry: {
              input_tokens: 72_000,
              cached_input_tokens: 41_000,
              cache_creation_tokens: 0,
              output_tokens: 2_100,
              total_tokens: 74_100,
              cache_hit_rate: 0.569,
              turns: 5,
              tool_calls: 14,
              total_errors: 5,
              cost_usd: 0.29,
            },
            verification: { gate_status: "warning", checks: [{ name: "tests", label: "压测", status: "warning" }] },
            logs: { stdout_tail: ["Retrying bind :54321..."], stderr_tail: ["EADDRINUSE: port busy"] },
          },
        ]
      : []),
  ];
}

function defaultConvFor(scenario) {
  if (scenario === "heavy_alerts") return "conv-heavy";
  if (scenario === "parallel_swarm") return "conv-swarm";
  return "conv-compact";
}

function buildContextMonitorSnapshot(scenario, windowKey, requestedConvId, settingsOverride = {}) {
  const settings = {
    compact_warn_tokens: 150_000,
    reset_mode: "weekly",
    weekly_reset_weekday: 4,
    weekly_reset_hour: 6,
    custom_reset_iso: "",
    context_window_override: 0,
    theme: "auto",
    ...settingsOverride,
  };
  const winMeta = WINDOW_SCALE[windowKey] ?? WINDOW_SCALE.since_reset;
  if (scenario === "empty_standby") {
    return {
      surface: "context_monitor",
      generated_at: BASE_NOW.toISOString(),
      window: windowKey,
      window_label: winMeta.label,
      window_start_iso: winMeta.startIso,
      active_conversation_id: null,
      conversations: [],
      context: {
        conversation_id: null,
        title: "",
        project_name: "",
        model: "",
        model_tier: "other",
        total_used_tokens: 0,
        window_limit: 1_000_000,
        used_pct: 0,
        autocompact_buffer_tokens: 50_000,
        autocompact_buffer_pct: 5,
        free_space_tokens: 950_000,
        free_space_pct: 95,
        compaction_count: 0,
        last_compaction_at: null,
        last_activity_at: null,
        idle_sec: 0,
        buckets: [],
        deferred: [],
        details: { mcp_tools: { total_count: 0, loaded_count: 0, servers: [] }, skills: { total_count: 0, loaded_count: 0, items: [] }, memory_files: { total_count: 0, items: [] } },
        turns: [],
        turn_summary: { active_turns: 0, active_avg_cache_hit_rate: 0, active_cold_starts: 0, all_turns: 0, all_avg_cache_hit_rate: 0, all_cold_starts: 0, all_cold_start_tokens: 0, latest_cache_hit_rate: 0, latest_is_cold_start: false },
      },
      alerts: [],
      usage: {
        gemini: { calls: 0, uncached_input_tokens: 0, cached_input_tokens: 0, output_tokens: 0, total_prompt_tokens: 0, total_tokens: 0, cache_hit_rate: 0, cold_start_count: 0, cold_start_tokens: 0, cold_start_share: 0, by_model: [], by_conversation: [], timeline: [], daily: [] },
        executors: { total_jobs: 0, offloaded_total_tokens: 0, input_tokens: 0, uncached_input_tokens: 0, cache_creation_tokens: 0, cached_input_tokens: 0, output_tokens: 0, cache_hit_rate: 0, cost_usd: 0, by_executor: [], by_model: [] },
      },
      settings,
    };
  }

  const activeConvId =
    requestedConvId && CONVERSATION_BANK[requestedConvId]
      ? requestedConvId
      : defaultConvFor(scenario);
  const conv = CONVERSATION_BANK[activeConvId];
  const limit = settings.context_window_override > 0 ? settings.context_window_override : conv.window_limit;
  const buffer = Math.round(limit * 0.05);
  const free = Math.max(0, limit - conv.total_used_tokens - buffer);

  const s = winMeta.scale * (scenario === "heavy_alerts" ? 1.65 : scenario === "parallel_swarm" ? 1.1 : 0.75);
  const gemUncached = Math.round(520_000 * s);
  const gemCached = Math.round(3_420_000 * s);
  const gemOutput = Math.round(64_000 * s);
  const coldCount = scenario === "heavy_alerts" ? Math.max(2, Math.round(6 * winMeta.scale)) : Math.max(1, Math.round(2 * winMeta.scale));
  const coldTokens = coldCount * 82_000;

  const conversationsList = Object.values(CONVERSATION_BANK).map((item) => ({
    id: item.id,
    title: item.title,
    project_name: item.project_name,
    project_root: item.project_root,
    model: item.model,
    total_used_tokens: item.total_used_tokens,
    window_limit: limit,
    used_pct: Math.round((item.total_used_tokens / limit) * 10_000) / 100,
    latest_cache_hit_rate: item.turns[item.turns.length - 1]?.cache_hit_rate ?? 0,
    turns_count: item.turns.filter((t) => t.kind === "turn").length,
    updated_at: item.turns[item.turns.length - 1]?.created_at ?? BASE_NOW.toISOString(),
  }));

  const execMultiplier = Math.max(1, winMeta.scale);
  const codexIn = Math.round(210_200 * execMultiplier);
  const codexCached = Math.round(155_100 * execMultiplier);
  const codexCreation = Math.round(12_200 * execMultiplier);
  const codexUncached = Math.max(0, codexIn - codexCached - codexCreation);
  const codexOut = Math.round(20_340 * execMultiplier);

  const claudeIn = Math.round(94_000 * execMultiplier);
  const claudeCached = Math.round(68_500 * execMultiplier);
  const claudeCreation = Math.round(12_200 * execMultiplier);
  const claudeUncached = Math.max(0, claudeIn - claudeCached - claudeCreation);
  const claudeOut = Math.round(5_120 * execMultiplier);

  const activeTurns = conv.turns.filter((t) => t.kind === "turn" && t.in_active_window);
  const allTurns = conv.turns.filter((t) => t.kind === "turn");

  return {
    surface: "context_monitor",
    generated_at: BASE_NOW.toISOString(),
    window: windowKey,
    window_label: winMeta.label,
    window_start_iso: winMeta.startIso,
    active_conversation_id: conv.id,
    conversations: conversationsList,
    context: {
      conversation_id: conv.id,
      title: conv.title,
      project_name: conv.project_name,
      model: conv.model,
      model_tier: "high",
      total_used_tokens: conv.total_used_tokens,
      window_limit: limit,
      used_pct: Math.round((conv.total_used_tokens / limit) * 10_000) / 100,
      autocompact_buffer_tokens: buffer,
      autocompact_buffer_pct: 5,
      free_space_tokens: free,
      free_space_pct: Math.round((free / limit) * 10_000) / 100,
      compaction_count: conv.compaction_count,
      last_compaction_at: conv.last_compaction_at,
      last_activity_at: conv.turns[conv.turns.length - 1]?.created_at ?? BASE_NOW.toISOString(),
      idle_sec: conv.idle_sec,
      buckets: conv.buckets,
      deferred: [
        { key: "mcp_tools_deferred", label: "MCP 工具 (延迟加载)", tokens: 7_930, count: 11 },
        { key: "skills_unloaded", label: "技能 (未加载)", tokens: 4_850, count: 4 },
      ],
      details: SHARED_DETAILS,
      turns: conv.turns,
      turn_summary: {
        active_turns: activeTurns.length,
        active_avg_cache_hit_rate: activeTurns.reduce((sum, t) => sum + t.cache_hit_rate, 0) / Math.max(1, activeTurns.length),
        active_cold_starts: activeTurns.filter((t) => t.is_cold_start).length,
        all_turns: allTurns.length,
        all_avg_cache_hit_rate: allTurns.reduce((sum, t) => sum + t.cache_hit_rate, 0) / Math.max(1, allTurns.length),
        all_cold_starts: allTurns.filter((t) => t.is_cold_start).length,
        all_cold_start_tokens: allTurns.filter((t) => t.is_cold_start).reduce((sum, t) => sum + t.input_tokens, 0),
        latest_cache_hit_rate: allTurns[allTurns.length - 1]?.cache_hit_rate ?? 0,
        latest_is_cold_start: Boolean(allTurns[allTurns.length - 1]?.is_cold_start),
      },
    },
    alerts: conv.alerts,
    usage: {
      gemini: {
        calls: Math.round(48 * s),
        uncached_input_tokens: gemUncached,
        cached_input_tokens: gemCached,
        output_tokens: gemOutput,
        total_prompt_tokens: gemUncached + gemCached,
        total_tokens: gemUncached + gemCached + gemOutput,
        cache_hit_rate: gemCached / Math.max(1, gemUncached + gemCached),
        cold_start_count: coldCount,
        cold_start_tokens: coldTokens,
        cold_start_share: Math.min(0.92, coldTokens / Math.max(1, gemUncached)),
        by_model: [
          { model: "gemini-4-hydrogen-high", tier: "high", calls: Math.round(28 * s), uncached_input_tokens: Math.round(gemUncached * 0.62), cached_input_tokens: Math.round(gemCached * 0.68), output_tokens: Math.round(gemOutput * 0.65), cache_hit_rate: 0.879 },
          { model: "gemini-4-neon-high", tier: "high", calls: Math.round(14 * s), uncached_input_tokens: Math.round(gemUncached * 0.28), cached_input_tokens: Math.round(gemCached * 0.24), output_tokens: Math.round(gemOutput * 0.25), cache_hit_rate: 0.842 },
          { model: "gemini-3-flash-preview", tier: "flash", calls: Math.round(6 * s), uncached_input_tokens: Math.round(gemUncached * 0.10), cached_input_tokens: Math.round(gemCached * 0.08), output_tokens: Math.round(gemOutput * 0.10), cache_hit_rate: 0.785 },
        ],
        by_conversation: [
          { conversation_id: "conv-heavy", title: CONVERSATION_BANK["conv-heavy"].title, project_name: "acme-app", calls: Math.round(24 * s), uncached_input_tokens: Math.round(gemUncached * 0.56), cached_input_tokens: Math.round(gemCached * 0.52), output_tokens: Math.round(gemOutput * 0.55), cache_hit_rate: 0.83, cold_start_count: coldCount, last_active_at: isoMinus(28) },
          { conversation_id: "conv-swarm", title: CONVERSATION_BANK["conv-swarm"].title, project_name: "acme-pay", calls: Math.round(14 * s), uncached_input_tokens: Math.round(gemUncached * 0.29), cached_input_tokens: Math.round(gemCached * 0.34), output_tokens: Math.round(gemOutput * 0.30), cache_hit_rate: 0.94, cold_start_count: 0, last_active_at: isoMinus(1) },
          { conversation_id: "conv-compact", title: CONVERSATION_BANK["conv-compact"].title, project_name: "acme-app", calls: Math.round(10 * s), uncached_input_tokens: Math.round(gemUncached * 0.15), cached_input_tokens: Math.round(gemCached * 0.14), output_tokens: Math.round(gemOutput * 0.15), cache_hit_rate: 0.91, cold_start_count: 1, last_active_at: isoMinus(0.5) },
        ],
        timeline: buildTimeline(windowKey, s),
        daily: buildDailyCells(scenario === "heavy_alerts" ? 1.5 : 1.0, scenario === "heavy_alerts" ? 1.4 : 0.8),
      },
      executors: {
        total_jobs: Math.round(3 * execMultiplier),
        offloaded_total_tokens: codexIn + codexOut + claudeIn + claudeOut,
        input_tokens: codexIn + claudeIn,
        uncached_input_tokens: codexUncached + claudeUncached,
        cache_creation_tokens: codexCreation + claudeCreation,
        cached_input_tokens: codexCached + claudeCached,
        output_tokens: codexOut + claudeOut,
        cache_hit_rate: (codexCached + claudeCached) / Math.max(1, codexIn + claudeIn),
        cost_usd: Math.round((0.92 + 0.41) * execMultiplier * 100) / 100,
        by_executor: [
          { executor: "codex", jobs: Math.round(2 * execMultiplier), input_tokens: codexIn, uncached_input_tokens: codexUncached, cache_creation_tokens: codexCreation, cached_input_tokens: codexCached, output_tokens: codexOut, total_tokens: codexIn + codexOut, cache_hit_rate: codexCached / Math.max(1, codexIn), cost_usd: Math.round(0.92 * execMultiplier * 100) / 100 },
          { executor: "claude", jobs: Math.round(1 * execMultiplier), input_tokens: claudeIn, uncached_input_tokens: claudeUncached, cache_creation_tokens: claudeCreation, cached_input_tokens: claudeCached, output_tokens: claudeOut, total_tokens: claudeIn + claudeOut, cache_hit_rate: claudeCached / Math.max(1, claudeIn), cost_usd: Math.round(0.41 * execMultiplier * 100) / 100 },
        ],
        by_model: [
          { model: "gpt-5-codex", executor: "codex", jobs: Math.round(2 * execMultiplier), input_tokens: codexIn, uncached_input_tokens: codexUncached, cache_creation_tokens: codexCreation, cached_input_tokens: codexCached, output_tokens: codexOut, total_tokens: codexIn + codexOut, cache_hit_rate: codexCached / Math.max(1, codexIn), cost_usd: Math.round(0.92 * execMultiplier * 100) / 100 },
          { model: "claude-sonnet-4-5", executor: "claude", jobs: Math.round(1 * execMultiplier), input_tokens: claudeIn, uncached_input_tokens: claudeUncached, cache_creation_tokens: claudeCreation, cached_input_tokens: claudeCached, output_tokens: claudeOut, total_tokens: claudeIn + claudeOut, cache_hit_rate: claudeCached / Math.max(1, claudeIn), cost_usd: Math.round(0.41 * execMultiplier * 100) / 100 },
        ],
      },
    },
    settings,
  };
}

function buildDashboardSnapshot(scenario, surface = "side_panel", granularity = "balanced") {
  const jobs = makeJobs(scenario);
  const running = jobs.filter((j) => j.status === "running").length;
  const completed = jobs.filter((j) => j.status === "completed").length;
  const activeRoot = scenario === "parallel_swarm" || scenario === "heavy_alerts" ? "/workspace/acme-pay" : "/workspace/acme-app";
  const activeName = activeRoot.split("/").pop();
  const focusBatch = jobs[0]?.batch_id ?? null;
  return {
    generated_at: BASE_NOW.getTime() / 1000,
    surface,
    delegation_granularity: granularity,
    capabilities: { claude: true, codex: true, agentapi: true },
    active_project: scenario === "empty_standby" ? { project_root: "__all__", project_name: "全部项目" } : { project_root: activeRoot, project_name: activeName },
    projects: scenario === "empty_standby"
      ? []
      : [
          { project_root: "/workspace/acme-pay", project_name: "acme-pay", total: 2, running },
          { project_root: "/workspace/acme-app", project_name: "acme-app", total: 1, running: 0 },
        ],
    batches: focusBatch
      ? [{ batch_id: focusBatch, title: focusBatch, project_root: activeRoot, running, completed, failed: 0, created_at: isoMinus(15), updated_at: isoMinus(1) }]
      : [],
    focus_batch_id: focusBatch,
    focus_job_id: jobs[0]?.job_id ?? null,
    summary: { total: jobs.length, running, completed, failed: 0, cancelled: 0 },
    health_summary: {
      total_jobs: jobs.length,
      running_jobs: running,
      loop_tripped_jobs: 0,
      loop_warning_jobs: jobs.filter((j) => j.loop_health === "warning").length,
    },
    project_health_summary: {
      total_jobs: jobs.length,
      running_jobs: running,
      loop_tripped_jobs: 0,
      loop_warning_jobs: jobs.filter((j) => j.loop_health === "warning").length,
    },
    jobs,
  };
}

function buildCockpitSnapshot(scenario, windowKey, convId, surface, runtimeState) {
  const dash = buildDashboardSnapshot(scenario, surface, runtimeState.granularity);
  const mon = buildContextMonitorSnapshot(scenario, windowKey, convId, runtimeState.settings);
  const jobs = dash.jobs;
  const running = jobs.filter((j) => j.status === "running").length;
  const priority = jobs.some((j) => j.loop_health === "warning")
    ? "warn"
    : running > 0
      ? "running"
      : jobs.length > 0
        ? "done"
        : "idle";
  const nodes = jobs.map((j) => ({
    id: j.job_id,
    kind: j.role === "reviewer" ? "reviewer" : "worker",
    title: j.task_title,
    executor: j.executor,
    status: j.status,
    orb_state: j.orb_state,
    activity: j.activity_label,
    gate_status: j.verification?.gate_status ?? "pending",
    checks: j.verification?.checks ?? [],
    review: j.verification?.review ?? null,
    changed_files: (j.changed_files ?? []).map((f) => f.path),
    diff_stat: j.changed_files?.length ? `${j.changed_files.length} files` : "",
    summary_excerpt: j.summary ?? "",
    elapsed_sec: 120,
  }));
  const edges = nodes.map((n, idx) => ({
    from: idx === 0 ? "agy-brain" : nodes[0].id,
    to: n.id,
    state: n.status === "running" ? "active" : "done",
  }));

  return {
    generated_at: dash.generated_at,
    project_root: dash.active_project.project_root,
    project_name: dash.active_project.project_name,
    capabilities: dash.capabilities,
    delegation_granularity: dash.delegation_granularity,
    priority_state: priority,
    pulse: {
      tone: priority,
      label: running > 0 ? `${running} 个子任务运行中` : jobs.length ? "本批已完成" : "待命中",
      active_count: running,
      completed_count: dash.summary.completed,
      total_count: jobs.length,
      hotspot: jobs.find((j) => j.loop_health === "warning")
        ? { job_id: jobs.find((j) => j.loop_health === "warning").job_id, title: "连续重试预警", severity: "warning", message: "连续 5 次遇到端口占用重试" }
        : null,
    },
    topology: { batch_id: dash.focus_batch_id, nodes, edges },
    context: {
      conversation_id: mon.active_conversation_id,
      total_tokens: mon.context.total_used_tokens,
      window_limit: mon.context.window_limit,
      used_pct: mon.context.used_pct,
      warn_tokens: mon.settings.compact_warn_tokens,
      cache_hit_rate: mon.context.turn_summary.latest_cache_hit_rate,
      is_latest_cold_start: mon.context.turn_summary.latest_is_cold_start,
      idle_sec: mon.context.idle_sec,
      ttl_risk: mon.context.total_used_tokens >= 100_000 && mon.context.idle_sec >= 210,
      ttl_remaining_sec: Math.max(0, 300 - mon.context.idle_sec),
      buckets: mon.context.buckets,
      recent_turns: mon.context.turns.slice(-12),
      turns: mon.context.turns,
      turn_summary: mon.context.turn_summary,
      deferred: mon.context.deferred,
      details: mon.context.details,
      conversations: mon.conversations,
      alerts: mon.alerts,
      usage_5h: { total_tokens: mon.usage.gemini.total_tokens, input_tokens: mon.usage.gemini.total_prompt_tokens, output_tokens: mon.usage.gemini.output_tokens, cache_hit_rate: mon.usage.gemini.cache_hit_rate, cold_start_count: mon.usage.gemini.cold_start_count, local_tokens: mon.usage.executors.offloaded_total_tokens, local_cost_usd: mon.usage.executors.cost_usd, total_jobs: mon.usage.executors.total_jobs },
      usage_since_reset: { total_tokens: mon.usage.gemini.total_tokens, input_tokens: mon.usage.gemini.total_prompt_tokens, output_tokens: mon.usage.gemini.output_tokens, cache_hit_rate: mon.usage.gemini.cache_hit_rate, cold_start_count: mon.usage.gemini.cold_start_count, local_tokens: mon.usage.executors.offloaded_total_tokens, local_cost_usd: mon.usage.executors.cost_usd, total_jobs: mon.usage.executors.total_jobs },
      usage_windows: {},
      usage_window: mon.window,
      usage_window_label: mon.window_label,
      usage_window_start_iso: mon.window_start_iso,
      brain_tokens: mon.usage.gemini.total_tokens,
      brain_turns: mon.usage.gemini.calls,
      local_tokens: mon.usage.executors.offloaded_total_tokens,
      local_turns: jobs.reduce((s, j) => s + (j.telemetry?.turns ?? 0), 0),
      local_cost_usd: mon.usage.executors.cost_usd,
      offload_pct: 28,
      saved_tokens_estimate: Math.max(0, mon.usage.executors.offloaded_total_tokens),
      settings: mon.settings,
    },
    dashboard: dash,
  };
}

export function createFixtureResponder(customPayload = null) {
  const runtimeState = {
    granularity: "balanced",
    settings: {},
  };

  return function handleTool(scenario, surface, toolName, args = {}) {
    if (scenario === "custom_json" && customPayload) {
      if (toolName === "app_context_monitor_action" && customPayload.context) {
        return { content: [{ type: "text", text: JSON.stringify({ ok: true }) }], structuredContent: customPayload, isError: false };
      }
      if (customPayload.dashboard && customPayload.topology) {
        return { content: [{ type: "text", text: JSON.stringify({ ok: true }) }], structuredContent: customPayload, isError: false };
      }
    }

    const windowKey = args.window || "since_reset";
    const convId = args.conversation_id || null;

    if (toolName === "app_context_monitor_action") {
      if (args.action === "update_settings" && args.settings) {
        Object.assign(runtimeState.settings, args.settings);
      }
      const mon = buildContextMonitorSnapshot(scenario, windowKey, convId, runtimeState.settings);
      return {
        content: [{ type: "text", text: JSON.stringify({ window: mon.window, total_used_tokens: mon.context.total_used_tokens }) }],
        structuredContent: mon,
        isError: false,
      };
    }

    if (toolName === "app_job_action") {
      if (args.action === "set_granularity" && args.granularity) {
        runtimeState.granularity = args.granularity;
      }
      if (args.action === "update_monitor_settings" && args.settings) {
        Object.assign(runtimeState.settings, args.settings);
      }
      if (args.action === "get_cockpit_state" || args.action === "set_granularity" || args.action === "update_monitor_settings") {
        const cockpit = buildCockpitSnapshot(scenario, windowKey, convId, surface, runtimeState);
        return {
          content: [{ type: "text", text: JSON.stringify({ ok: true, priority_state: cockpit.priority_state }) }],
          structuredContent: cockpit,
          isError: false,
        };
      }
      if (args.action === "get_details") {
        const jobs = makeJobs(scenario);
        const found = jobs.find((j) => j.job_id === args.job_id) ?? jobs[0] ?? {};
        return {
          content: [{ type: "text", text: JSON.stringify(found) }],
          structuredContent: { details: found },
          isError: false,
        };
      }
      const dash = buildDashboardSnapshot(scenario, surface, runtimeState.granularity);
      return {
        content: [{ type: "text", text: JSON.stringify({ jobs: dash.summary.total }) }],
        structuredContent: dash,
        isError: false,
      };
    }

    if (toolName === "app_get_dashboard_state" || toolName === "open_dashboard" || toolName === "open_side_panel") {
      const dash = buildDashboardSnapshot(scenario, surface, runtimeState.granularity);
      return {
        content: [{ type: "text", text: JSON.stringify({ jobs: dash.summary.total }) }],
        structuredContent: dash,
        isError: false,
      };
    }

    return { content: [{ type: "text", text: "{}" }], isError: false };
  };
}
