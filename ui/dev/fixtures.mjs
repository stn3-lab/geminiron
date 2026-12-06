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
  "conv-complex": {
    id: "conv-complex",
    title: "退款账本重构与跨执行器发布审查",
    project_name: "acme-pay",
    project_root: "/workspace/acme-pay",
    model: "gemini-4-neon-high",
    total_used_tokens: 83_400,
    window_limit: 1_000_000,
    compaction_count: 0,
    last_compaction_at: null,
    idle_sec: 24,
    buckets: [
      { key: "messages", label: "消息", tokens: 67_800, pct: 6.78, estimated: false, expandable: false, count: 31 },
      { key: "system_prompt", label: "系统提示", tokens: 3_200, pct: 0.32, estimated: true, expandable: false, count: 0 },
      { key: "system_tools", label: "系统工具", tokens: 3_000, pct: 0.3, estimated: true, expandable: false, count: 0 },
      { key: "mcp_tools", label: "MCP 工具", tokens: 2_600, pct: 0.26, estimated: true, expandable: true, count: 4 },
      { key: "skills", label: "技能", tokens: 3_600, pct: 0.36, estimated: true, expandable: true, count: 6 },
      { key: "memory_files", label: "规则与记忆", tokens: 3_200, pct: 0.32, estimated: true, expandable: true, count: 3 },
    ],
    alerts: [],
    turns: [
      { step_index: 18, turn_number: 9, kind: "turn", created_at: isoMinus(38), model: "gemini-4-neon-high", model_tier: "high", label: "拆解退款账本重构为四段执行链", input_tokens: 8_600, cache_read_tokens: 168_000, output_tokens: 1_240, total_prompt_tokens: 176_600, cache_hit_rate: 0.951, is_cold_start: false, gap_sec: 26, in_active_window: true },
      { step_index: 22, turn_number: 11, kind: "turn", created_at: isoMinus(11), model: "gemini-4-neon-high", model_tier: "high", label: "两条实现支线完成后，并行启动回归与审查", input_tokens: 5_900, cache_read_tokens: 180_500, output_tokens: 860, total_prompt_tokens: 186_400, cache_hit_rate: 0.968, is_cold_start: false, gap_sec: 19, in_active_window: true },
      { step_index: 24, turn_number: 12, kind: "turn", created_at: isoMinus(0.5), model: "gemini-4-neon-high", model_tier: "high", label: "汇总卡顿原因并准备向用户汇报", input_tokens: 3_400, cache_read_tokens: 186_400, output_tokens: 420, total_prompt_tokens: 189_800, cache_hit_rate: 0.982, is_cold_start: false, gap_sec: 11, in_active_window: true },
    ],
  },
};

function trajectoryUsage(uncached, cached, output) {
  const prompt = uncached + cached;
  return {
    input_tokens: uncached,
    cache_read_tokens: cached,
    output_tokens: output,
    total_prompt_tokens: prompt,
    cache_hit_rate: cached / Math.max(1, prompt),
  };
}

function trajectoryCall(name, label, status, durationMs, extra = {}) {
  return {
    name,
    label,
    server: "agy",
    tool: name,
    args_preview: extra.args ?? label,
    has_detail: true,
    call_id: extra.callId ?? null,
    call_index: extra.callIndex ?? 0,
    parent_call_id: extra.parentCallId ?? null,
    depth: extra.depth ?? 0,
    status,
    result_step_index: extra.resultStep ?? null,
    result_preview: extra.result ?? "",
    duration_ms: durationMs,
    duration_estimated: false,
    subtools: extra.subtools ?? [],
  };
}

function trajectoryStep(step) {
  const duration = step.duration ?? 0;
  const kind = step.kind;
  return {
    step_index: step.index,
    kind,
    type: step.type ?? kind,
    source: "agy",
    label: step.label,
    preview: step.preview ?? step.detail ?? step.label,
    created_at: isoMinus(step.minutesAgo),
    ended_at: isoMinus(step.minutesAgo - duration / 60_000),
    duration_ms: duration,
    duration_estimated: false,
    ttft_ms: step.ttft ?? null,
    model_ms: step.modelMs ?? null,
    decode_ms: step.decodeMs ?? null,
    decode_tokens: step.decodeTokens ?? 0,
    timing_native: step.ttft !== undefined || step.modelMs !== undefined,
    model: step.model ?? "",
    status: step.status ?? "completed",
    usage: step.usage ?? null,
    tool_calls: step.calls ?? [],
    text_len: (step.detail ?? "").length,
    thinking_len: (step.thinking ?? "").length,
    has_detail: true,
    source_step_index: step.index,
    parent_step_index: step.parent ?? null,
    depth: step.depth ?? (kind === "subtool" ? 2 : kind === "tool" ? 1 : 0),
    call_id: step.callId ?? null,
    call_index: step.callIndex ?? null,
    detail_text: step.detail ?? "",
    thinking_text: step.thinking ?? "",
    tool_details: step.toolDetails ?? [],
  };
}

function trajectoryStepStat(step) {
  const calls =
    step.kind === "assistant"
      ? step.tool_calls.map((call) => ({ name: call.name, count: 1 }))
      : step.kind === "tool" || step.kind === "subtool"
        ? [{ name: step.label.split(" · ")[0] || "执行器", count: 1 }]
        : [];
  const usage = step.usage;
  const tps =
    step.decode_ms && step.decode_tokens
      ? (step.decode_tokens / step.decode_ms) * 1000
      : null;
  return {
    step_index: step.step_index,
    kind: step.kind,
    label: step.label,
    detail: step.preview,
    status: step.status,
    started_at: step.created_at,
    context_tokens: usage?.total_prompt_tokens ?? 0,
    output_tokens: usage?.output_tokens ?? 0,
    cache_read_tokens: usage?.cache_read_tokens ?? 0,
    cache_hit_rate: usage?.cache_hit_rate ?? 0,
    ttft_ms: step.ttft_ms,
    model_ms: step.model_ms,
    decode_ms: step.decode_ms,
    decode_tokens: step.decode_tokens,
    tps,
    timing_native: step.timing_native,
    tool_ms: step.kind === "tool" || step.kind === "subtool" ? step.duration_ms : null,
    wall_ms: step.duration_ms,
    tool_calls: calls,
    tool_errors: step.kind === "error" ? 1 : 0,
    tool_pending: step.status === "running" ? 1 : 0,
  };
}

function buildComplexTrajectory() {
  const model = "gemini-4-neon-high";
  const turns = [
    {
      id: "turn-9",
      turn_number: 9,
      kind: "turn",
      label: "拆解退款账本重构为五段执行链",
      started_at: isoMinus(40),
      ended_at: isoMinus(32.5),
      steps: [
        trajectoryStep({
          index: 180,
          kind: "user",
          label: "提出退款账本重构目标",
          minutesAgo: 40,
          detail: "把退款、账本和日终对账拆成可独立验收的子任务，并保留跨执行器审查。",
        }),
        trajectoryStep({
          index: 181,
          kind: "assistant",
          label: "拆解为探索 → 并行实现 → 回归/审查",
          minutesAgo: 39.7,
          duration: 6800,
          ttft: 850,
          modelMs: 5100,
          decodeMs: 4250,
          decodeTokens: 320,
          model,
          usage: trajectoryUsage(8_600, 168_000, 1_240),
          detail:
            "先把边界探索交给 DSH；探索完成后再让幂等入账与日终对账并行，最后在两条实现支线汇合处启动回归与跨执行器审查。",
          thinking: "需要保留一条可追溯到每个执行器的证据链，避免主会话承载所有中间日志。",
          calls: [
            trajectoryCall("task.dispatch", "派发 DSH 探索退款账本", "completed", 41_000, {
              callId: "call-a1",
              callIndex: 0,
              resultStep: 182,
              result: "已输出调用链与 3 处跨服务事务边界。",
            }),
            trajectoryCall("task.dispatch", "派发 Claude 实现幂等入账", "completed", 62_000, {
              callId: "call-b2",
              callIndex: 1,
              resultStep: 183,
              result: "单测 36/36 通过，等待对账任务接手。",
            }),
          ],
        }),
        trajectoryStep({
          index: 182,
          kind: "tool",
          label: "codex-3101-a1 · 退款账本探索",
          minutesAgo: 38.5,
          duration: 41_000,
          parent: 181,
          callId: "call-a1",
          callIndex: 0,
          status: "completed",
          detail: "梳理退款申请、账本记账、日终对账三条链路，标出 3 处跨服务事务边界。",
        }),
        trajectoryStep({
          index: 183,
          kind: "tool",
          label: "claude-3102-b2 · 幂等入账实现",
          minutesAgo: 35,
          duration: 62_000,
          parent: 181,
          callId: "call-b2",
          callIndex: 1,
          status: "completed",
          detail: "以退款单号做幂等键，新增冲正分录，补齐重复投递与并发入账测试。",
        }),
        trajectoryStep({
          index: 184,
          kind: "compaction",
          label: "整理执行器回传，保留验收证据",
          minutesAgo: 33,
          duration: 900,
          status: "completed",
          detail: "回传摘要替换完整的工具输出，保留文件、测试结果和风险清单。",
        }),
      ],
    },
    {
      id: "turn-11",
      turn_number: 11,
      kind: "turn",
      label: "两条实现支线完成后，并行启动回归与审查",
      started_at: isoMinus(19),
      ended_at: isoMinus(10),
      steps: [
        trajectoryStep({
          index: 190,
          kind: "user",
          label: "两条实现支线完成后，如何安排回归与审查？",
          minutesAgo: 19,
          detail: "幂等入账与日终对账都已完成；回归和审查是否可以并行推进。",
        }),
        trajectoryStep({
          index: 191,
          kind: "assistant",
          label: "并行启动回归与跨执行器审查",
          minutesAgo: 18.7,
          duration: 3900,
          ttft: 640,
          modelMs: 3200,
          decodeMs: 3100,
          decodeTokens: 260,
          model,
          usage: trajectoryUsage(5_900, 180_500, 860),
          detail: "幂等入账与日终对账已交付；回归和审查共享上游产物，现在并行推进。",
          thinking: "两条实现支线互不阻塞；回归依赖已稳定的账本产物，审查可以同步进行，只在有数据依赖处收敛。",
          calls: [
            trajectoryCall("task.dispatch", "派发 Codex 日终对账", "completed", 93_000, {
              callId: "call-c3",
              callIndex: 2,
              resultStep: 192,
              result: "日终对账完成，18/18 单测通过。",
            }),
            trajectoryCall("task.dispatch", "派发 Claude 端到端回归", "warning", 126_000, {
              callId: "call-d4",
              callIndex: 3,
              resultStep: 194,
              result: "等待隔离数据库快照。",
            }),
            trajectoryCall("task.dispatch", "并行派发 DSH 跨执行器审查", "running", 720_000, {
              callId: "call-e5",
              callIndex: 4,
              resultStep: 195,
              result: "正在核对 DSH、Codex 与 Claude 的实现一致性。",
            }),
          ],
        }),
        trajectoryStep({
          index: 192,
          kind: "tool",
          label: "codex-3103-c3 · 日终对账",
          minutesAgo: 17.4,
          duration: 93_000,
          parent: 191,
          callId: "call-c3",
          callIndex: 2,
          status: "completed",
          detail: "按批次重放退款流水，生成借方、贷方与冲正汇总，18/18 单测通过。",
        }),
        trajectoryStep({
          index: 193,
          kind: "subtool",
          label: "migration-check · 校验账本 schema",
          minutesAgo: 16,
          duration: 22_000,
          parent: 192,
          callId: "call-c3-sub",
          callIndex: 0,
          status: "completed",
          detail: "确认 refund_ledger_v3 索引与幂等键约束已就位。",
        }),
        trajectoryStep({
          index: 194,
          kind: "tool",
          label: "claude-3104-d4 · 端到端回归",
          minutesAgo: 14,
          duration: 126_000,
          parent: 191,
          callId: "call-d4",
          callIndex: 3,
          status: "stalled",
          detail: "等待隔离数据库快照就绪，已超过 90 秒无新输出。",
        }),
        trajectoryStep({
          index: 195,
          kind: "tool",
          label: "dsh-3105-e5 · 跨执行器审查",
          minutesAgo: 12,
          duration: 720_000,
          parent: 191,
          callId: "call-e5",
          callIndex: 4,
          status: "running",
          detail: "对比两个执行器的 diff、测试证据和事务边界说明。",
        }),
        trajectoryStep({
          index: 196,
          kind: "error",
          label: "等待隔离数据库快照超时",
          minutesAgo: 11,
          duration: 0,
          parent: 194,
          status: "failed",
          detail: "sandbox snapshot not ready · retry suppressed by loop guard",
        }),
      ],
    },
    {
      id: "turn-12",
      turn_number: 12,
      kind: "turn",
      label: "汇总卡顿原因并准备向用户汇报",
      started_at: isoMinus(5),
      ended_at: isoMinus(0.5),
      steps: [
        trajectoryStep({
          index: 200,
          kind: "user",
          label: "先别重试，确认是否能安全接管",
          minutesAgo: 5,
          detail: "不要继续重试回归；先判断能否让 AGY 接管审查。",
        }),
        trajectoryStep({
          index: 201,
          kind: "assistant",
          label: "确认不重试，回归保留现场",
          minutesAgo: 4.7,
          duration: 2600,
          ttft: 520,
          modelMs: 2600,
          decodeMs: 2100,
          decodeTokens: 180,
          model,
          usage: trajectoryUsage(3_400, 186_400, 420),
          detail: "回归保留现场，不自动重试；审查继续核对已完成的账本变更。",
          thinking: "重试会制造无意义噪音；回归保持等待，其他可独立推进的支线继续。",
        }),
        trajectoryStep({
          index: 203,
          kind: "assistant",
          label: "向用户汇报：一个卡点，两个任务仍在推进",
          minutesAgo: 1.2,
          duration: 1800,
          ttft: 410,
          modelMs: 1800,
          decodeMs: 1450,
          decodeTokens: 150,
          model,
          usage: trajectoryUsage(2_800, 189_000, 190),
          detail: "回归卡在隔离数据库快照；日终对账和跨执行器审查仍在推进，暂不需要主会话拉取日志。",
          thinking: "主会话只保留状态、风险和下一步，不复述执行器细节。",
        }),
      ],
    },
  ];

  const statsTurns = turns.map((turn) => {
    const assistants = turn.steps.filter((step) => step.kind === "assistant");
    const tools = turn.steps.filter((step) => step.kind === "tool" || step.kind === "subtool");
    const measured = turn.steps.filter((step) =>
      ["assistant", "tool", "subtool", "error"].includes(step.kind),
    );
    const events = turn.steps.filter((step) => ["compaction", "system"].includes(step.kind));
    const usage = assistants.reduce(
      (acc, step) => {
        acc.input += step.usage?.input_tokens ?? 0;
        acc.cache += step.usage?.cache_read_tokens ?? 0;
        acc.output += step.usage?.output_tokens ?? 0;
        acc.prompt += step.usage?.total_prompt_tokens ?? 0;
        return acc;
      },
      { input: 0, cache: 0, output: 0, prompt: 0 },
    );
    const llmMs = assistants.reduce((sum, step) => sum + (step.model_ms ?? 0), 0);
    const toolMs = tools.reduce((sum, step) => sum + (step.duration_ms ?? 0), 0);
    const ttft = assistants.reduce((sum, step) => sum + (step.ttft_ms ?? 0), 0);
    const ttftSteps = assistants.filter((step) => step.ttft_ms !== null).length;
    const decodeMs = assistants.reduce((sum, step) => sum + (step.decode_ms ?? 0), 0);
    const decodeTokens = assistants.reduce((sum, step) => sum + step.decode_tokens, 0);
    const calls = new Map();
    for (const step of assistants) {
      for (const call of step.tool_calls) calls.set(call.name, (calls.get(call.name) ?? 0) + 1);
    }
    const latestContext = assistants.at(-1)?.usage?.total_prompt_tokens ?? 0;
    return {
      turn_number: turn.turn_number,
      kind: turn.kind,
      label: turn.label,
      started_at: turn.started_at,
      ended_at: turn.ended_at,
      wall_ms: Date.parse(turn.ended_at) - Date.parse(turn.started_at),
      steps: turn.steps.length,
      context_tokens: latestContext,
      context_cumulative_tokens: usage.prompt,
      input_tokens: usage.input,
      cache_read_tokens: usage.cache,
      output_tokens: usage.output,
      total_prompt_tokens: usage.prompt,
      cache_hit_rate: usage.cache / Math.max(1, usage.input + usage.cache),
      llm_ms: llmMs,
      tool_ms: toolMs,
      ttft_ms: ttftSteps > 0 ? ttft : null,
      ttft_steps: ttftSteps,
      decode_ms: decodeMs > 0 ? decodeMs : null,
      decode_tokens: decodeTokens,
      tps: decodeMs > 0 ? (decodeTokens / decodeMs) * 1000 : null,
      tool_calls: [...calls.entries()].map(([name, count]) => ({ name, count })),
      tool_errors: turn.steps.filter((step) => step.kind === "error").length,
      events: events.map(trajectoryStepStat),
      step_details: measured.map(trajectoryStepStat),
    };
  });

  const totals = statsTurns.reduce(
    (acc, turn) => {
      acc.llm += turn.llm_ms;
      acc.tool += turn.tool_ms;
      acc.ttft += turn.ttft_ms ?? 0;
      acc.ttftSteps += turn.ttft_steps;
      acc.decode += turn.decode_ms ?? 0;
      acc.decodeTokens += turn.decode_tokens;
      acc.input += turn.input_tokens;
      acc.cache += turn.cache_read_tokens;
      acc.output += turn.output_tokens;
      acc.prompt += turn.total_prompt_tokens;
      acc.steps += turn.steps;
      for (const step of turn.step_details) acc.kinds[step.kind] = (acc.kinds[step.kind] ?? 0) + 1;
      for (const step of turn.events) acc.kinds[step.kind] = (acc.kinds[step.kind] ?? 0) + 1;
      return acc;
    },
    { llm: 0, tool: 0, ttft: 0, ttftSteps: 0, decode: 0, decodeTokens: 0, input: 0, cache: 0, output: 0, prompt: 0, steps: 0, kinds: {} },
  );
  const executors = makeJobs("complex_swarm").map((job) => ({
    job_id: job.job_id,
    title: job.task_title,
    executor: job.executor,
    model: job.resolved_model,
    status: job.status,
    project_name: job.project_name,
    project_root: job.project_root,
    created_at: job.created_at,
    finished_at: job.finished_at ?? "",
    duration_ms: job.finished_at ? Date.parse(job.finished_at) - Date.parse(job.created_at) : null,
    exit_code: job.status === "completed" ? 0 : null,
    input_tokens: job.telemetry.input_tokens,
    cache_read_tokens: job.telemetry.cached_input_tokens,
    cache_creation_tokens: job.telemetry.cache_creation_tokens,
    output_tokens: job.telemetry.output_tokens,
    total_tokens: job.telemetry.total_tokens,
    stdout_preview: (job.logs.stdout_tail ?? []).join("\n"),
    stderr_preview: (job.logs.stderr_tail ?? []).join("\n"),
    stdout_lines: (job.logs.stdout_tail ?? []).length,
    stderr_lines: (job.logs.stderr_tail ?? []).length,
    event_count: job.telemetry.tool_calls,
  }));

  return {
    surface: "trajectory",
    generated_at: BASE_NOW.toISOString(),
    conversation_id: "conv-complex",
    title: CONVERSATION_BANK["conv-complex"].title,
    project_name: "acme-pay",
    project_root: "/workspace/acme-pay",
    model,
    total_steps: totals.steps,
    returned_steps: totals.steps,
    truncated: false,
    turns,
    stats: {
      turns: turns.length,
      steps: totals.steps,
      llm_ms: totals.llm,
      tool_ms: totals.tool,
      ttft_ms: totals.ttftSteps > 0 ? totals.ttft : null,
      ttft_steps: totals.ttftSteps,
      decode_ms: totals.decode > 0 ? totals.decode : null,
      decode_tokens: totals.decodeTokens,
      input_tokens: totals.input,
      cache_read_tokens: totals.cache,
      output_tokens: totals.output,
      total_prompt_tokens: totals.prompt,
      cache_hit_rate: totals.cache / Math.max(1, totals.input + totals.cache),
      estimated: false,
      by_kind: totals.kinds,
      by_turn: statsTurns,
    },
    conversations: Object.values(CONVERSATION_BANK).map((conv) => ({
      id: conv.id,
      title: conv.title,
      project_name: conv.project_name,
      updated_at: conv.turns.at(-1)?.created_at ?? BASE_NOW.toISOString(),
      turns_count: conv.turns.length,
    })),
    executors,
  };
}

function isV5Scenario(scenario) {
  return scenario === "v5_showcase" || /^v5_brain_(idle|working|warning|error)$/.test(scenario);
}

/** Twenty older settled tasks so the v5 micro-gem grid wraps into three rows. */
function makeV5HistoricalJobs() {
  const jobs = [];
  for (let index = 0; index < 20; index += 1) {
    const n = index + 1;
    const id = `v5-hist-${String(n).padStart(2, "0")}`;
    const older = 300 - index * 8;
    const cancelled = index === 4 || index === 13;
    const superseded = index === 7;
    const dismissed = index === 16;
    const retry = index === 10;
    const failed = cancelled || superseded || dismissed || retry;
    const batch = `wave-${Math.floor(index / 5) + 1}`;
    const executors = ["claude", "codex", "dsh"];
    const executor = executors[index % executors.length];
    const model = executor === "claude" ? "claude-sonnet-4-5" : executor === "codex" ? "gpt-5-codex" : "deepseek-v4.1-flash";
    const provider = executor === "claude" ? "anthropic" : executor === "codex" ? "openai" : "deepseek";
    jobs.push({
      batch_id: batch,
      project_root: "/workspace/acme-pay",
      project_name: "acme-pay",
      job_id: id,
      executor,
      role: "implementer",
      phase: "execute",
      task_title: `${batch.toUpperCase()} · 历史任务 ${n}`,
      status: cancelled ? "cancelled" : "completed",
      stage: "done",
      orb_state: cancelled ? "failed" : "completed",
      orb_status_text: cancelled ? "已取消" : "已完成",
      vendor: executor,
      resolved_model: model,
      model_provider: provider,
      activity_label: cancelled ? "批次收口时取消" : "已交付并归档",
      stage_progress: 4,
      idle_sec: 0,
      created_at: isoMinus(older + 5),
      started_at: isoMinus(older + 4.6),
      finished_at: isoMinus(older),
      depends_on: index === 0 || index % 6 === 0 ? [] : [`v5-hist-${String(n - 1).padStart(2, "0")}`],
      changed_files: failed ? [] : [{ path: `src/legacy/wave-${n}.ts`, additions: 12 + n, deletions: 2 }],
      summary: cancelled
        ? "批次收口时主动取消，已保留分支供后续复用。"
        : superseded
          ? "旧批次已被新拓扑取代，仅保留归档记录。"
          : dismissed
            ? "主脑确认无回归风险后忽略该告警。"
            : retry
              ? "首次执行失败后通过重试恢复并完成交付。"
              : `完成历史批次 ${batch} 的第 ${n} 个改动并归档。`,
      telemetry: { input_tokens: 24_000 + n * 800, cached_input_tokens: 18_000 + n * 500, output_tokens: 2_400, total_tokens: 30_000 + n * 900, cache_hit_rate: 0.72, turns: 3, tool_calls: 8, total_errors: failed ? 1 : 0, cost_usd: 0.12 },
      verification: {
        diff_scope: {
          files_changed: failed ? 0 : 1,
          insertions: failed ? 0 : 6 + n,
          deletions: failed ? 0 : 1,
          outside_allowed_paths: [],
        },
        review: null,
      },
      attention: superseded
        ? { active: false, code: "superseded", source_job_id: id, resolved: true, resolved_by: "superseded", resolved_by_job_id: `v5-hist-${String(n).padStart(2, "0")}`, resolved_at: BASE_NOW.getTime() / 1000 - older * 60 }
        : dismissed
          ? { active: false, code: "failed", source_job_id: id, resolved: true, resolved_by: "dismissed", resolved_by_job_id: id, resolved_at: BASE_NOW.getTime() / 1000 - older * 60 }
          : retry
            ? { active: false, code: "failed", source_job_id: id, resolved: true, resolved_by: "retry", resolved_by_job_id: id, resolved_at: BASE_NOW.getTime() / 1000 - older * 60 }
            : cancelled
              ? { active: false, code: "failed", source_job_id: id, resolved: true, resolved_by: "downstream", resolved_by_job_id: `v5-hist-${String(n + 1).padStart(2, "0")}`, resolved_at: BASE_NOW.getTime() / 1000 - older * 60 }
              : { active: false, code: "", source_job_id: "", resolved: false, resolved_by: "", resolved_by_job_id: "", resolved_at: null },
      logs: { stdout_tail: [`archived ${id}`], stderr_tail: [] },
    });
  }
  return jobs;
}

function makeJobs(scenario) {
  if (scenario === "empty_standby") return [];
  if (isV5Scenario(scenario)) return [...makeJobs("complex_swarm"), ...makeV5HistoricalJobs()];
  if (scenario === "complex_swarm") {
    const batch = "refund-ledger-v3";
    const base = {
      batch_id: batch,
      project_root: "/workspace/acme-pay",
      project_name: "acme-pay",
    };
    return [
      {
        ...base,
        job_id: "codex-3101-a1",
        executor: "codex",
        role: "explorer",
        phase: "explore",
        task_title: "梳理退款账本与对账服务的边界",
        status: "completed",
        stage: "done",
        orb_state: "completed",
        orb_status_text: "已交付",
        vendor: "codex",
        resolved_model: "gpt-5-codex",
        model_provider: "openai",
        activity_label: "已交付调用链与风险清单",
        stage_progress: 4,
        idle_sec: 0,
        created_at: isoMinus(62),
        started_at: isoMinus(61.5),
        finished_at: isoMinus(54),
        changed_files: [{ path: "docs/refund-ledger-map.md", additions: 96, deletions: 0 }],
        summary: "梳理了退款申请、账本记账、日终对账三条链路，标出 3 处跨服务事务边界。",
        telemetry: { input_tokens: 62_000, cached_input_tokens: 48_000, cache_creation_tokens: 4_200, output_tokens: 8_400, total_tokens: 70_400, cache_hit_rate: 0.774, turns: 7, tool_calls: 18, total_errors: 0, cost_usd: 0.31 },
        verification: {
          diff_scope: { files_changed: 1, insertions: 96, deletions: 0, outside_allowed_paths: [] },
          review: null,
        },
        logs: { stdout_tail: ["Mapped refund -> ledger -> settlement", "Found 3 cross-service boundaries"], stderr_tail: [] },
      },
      {
        ...base,
        job_id: "claude-3102-b2",
        executor: "claude",
        role: "implementer",
        phase: "execute",
        depends_on: ["codex-3101-a1"],
        task_title: "实现幂等退款入账与冲正",
        status: "completed",
        stage: "done",
        orb_state: "completed",
        orb_status_text: "已验收",
        vendor: "claude",
        resolved_model: "claude-sonnet-4-5",
        model_provider: "anthropic",
        activity_label: "单测与类型检查已通过",
        stage_progress: 4,
        idle_sec: 0,
        created_at: isoMinus(52),
        started_at: isoMinus(51.5),
        finished_at: isoMinus(38),
        changed_files: [
          { path: "src/ledger/refund.ts", additions: 168, deletions: 22 },
          { path: "tests/refund-ledger.test.ts", additions: 210, deletions: 0 },
        ],
        summary: "以退款单号做幂等键，新增冲正分录并补齐重复投递与并发入账测试。",
        telemetry: { input_tokens: 148_000, cached_input_tokens: 112_000, cache_creation_tokens: 9_800, output_tokens: 19_600, total_tokens: 167_600, cache_hit_rate: 0.757, turns: 14, tool_calls: 31, total_errors: 1, cost_usd: 0.74 },
        verification: {
          diff_scope: { files_changed: 2, insertions: 378, deletions: 22, outside_allowed_paths: [] },
          review: { status: "approved", reviewer_executor: "codex", cross_reviewed: true },
        },
        logs: { stdout_tail: ["PASS tests/refund-ledger.test.ts (36 cases)", "tsc --noEmit: clean"], stderr_tail: [] },
      },
      {
        ...base,
        job_id: "codex-3103-c3",
        executor: "codex",
        role: "implementer",
        phase: "execute",
        depends_on: ["codex-3101-a1"],
        task_title: "接入日终对账与差异告警",
        status: "completed",
        stage: "done",
        orb_state: "completed",
        orb_status_text: "已验收",
        vendor: "codex",
        resolved_model: "gpt-5-codex",
        model_provider: "openai",
        activity_label: "对账聚合与差异告警已交付",
        stage_progress: 4,
        idle_sec: 0,
        created_at: isoMinus(35),
        started_at: isoMinus(34.6),
        finished_at: isoMinus(28),
        changed_files: [{ path: "src/ledger/reconcile.ts", additions: 74, deletions: 6 }],
        summary: "完成退款账本与支付网关的日终差异聚合，并为金额不一致生成可追踪告警。",
        telemetry: { input_tokens: 86_000, cached_input_tokens: 61_000, cache_creation_tokens: 5_400, output_tokens: 7_200, total_tokens: 93_200, cache_hit_rate: 0.709, turns: 8, tool_calls: 19, total_errors: 0, cost_usd: 0.39 },
        verification: {
          diff_scope: { files_changed: 1, insertions: 74, deletions: 6, outside_allowed_paths: [] },
          review: null,
        },
        logs: { stdout_tail: ["PASS tests/reconcile.test.ts (18 cases)", "Reconcile diff alert verified"], stderr_tail: [] },
      },
      {
        ...base,
        job_id: "claude-3104-d4",
        executor: "claude",
        role: "tester",
        phase: "verify",
        depends_on: ["claude-3102-b2", "codex-3103-c3"],
        task_title: "退款链路端到端回归",
        status: "running",
        stage: "verify",
        orb_state: "stalled",
        orb_status_text: "静默 6m",
        vendor: "claude",
        resolved_model: "claude-sonnet-4-5",
        model_provider: "anthropic",
        activity_label: "等待隔离数据库快照就绪",
        stage_progress: 2,
        idle_sec: 372,
        idle_state: "warning",
        loop_health: "warning",
        loop_warning_reason: "测试环境准备阶段连续等待超过 6 分钟",
        created_at: isoMinus(22),
        started_at: isoMinus(21.5),
        changed_files: [],
        summary: "端到端夹具已启动，等待隔离数据库恢复到目标快照后执行退款回归。",
        telemetry: { input_tokens: 58_000, cached_input_tokens: 39_000, cache_creation_tokens: 0, output_tokens: 2_600, total_tokens: 60_600, cache_hit_rate: 0.672, turns: 5, tool_calls: 12, total_errors: 2, cost_usd: 0.26 },
        verification: {
          diff_scope: { files_changed: 0, insertions: 0, deletions: 0, outside_allowed_paths: [] },
          review: null,
        },
        logs: { stdout_tail: ["Waiting for database snapshot: refund-ledger-v3"], stderr_tail: ["snapshot restore taking longer than expected"] },
      },
      {
        ...base,
        job_id: "dsh-3105-e5",
        executor: "dsh",
        role: "reviewer",
        phase: "review",
        depends_on: ["claude-3102-b2", "codex-3103-c3"],
        task_title: "跨执行器发布前审查",
        status: "running",
        stage: "review",
        orb_state: "verifying",
        orb_status_text: "审查中",
        vendor: "dsh",
        resolved_model: "deepseek-v4.1-flash",
        model_provider: "deepseek",
        activity_label: "核对金额精度与事务边界",
        stage_progress: 2,
        idle_sec: 9,
        created_at: isoMinus(12),
        started_at: isoMinus(11.6),
        changed_files: [],
        summary: "正在核对金额舍入、冲正顺序与跨服务事务边界，等待端到端结果补齐。",
        telemetry: { input_tokens: 42_000, cached_input_tokens: 31_000, cache_creation_tokens: 2_100, output_tokens: 1_800, total_tokens: 43_800, cache_hit_rate: 0.738, turns: 4, tool_calls: 7, total_errors: 0, cost_usd: 0.18 },
        verification: {
          diff_scope: { files_changed: 0, insertions: 0, deletions: 0, outside_allowed_paths: [] },
          review: null,
        },
        logs: { stdout_tail: ["Reviewing refund-ledger-v3 diff", "Checking rounding and reversal ordering"], stderr_tail: [] },
      },
    ];
  }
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
          diff_scope: { files_changed: 3, insertions: 190, deletions: 40, outside_allowed_paths: [] },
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
        diff_scope: { files_changed: 2, insertions: 88, deletions: 12, outside_allowed_paths: [] },
        review: { status: "approved", reviewer_executor: "claude" },
      },
      logs: { stdout_tail: ["PASS tests/verify.test.ts (18 cases)"], stderr_tail: [] },
    },
    {
      job_id: "dsh-2084-d1",
      executor: "dsh",
      role: "implementer",
      phase: "execute",
      depends_on: ["codex-2081-b2"],
      task_title: "补齐回调重放与边界用例",
      batch_id: "pay-gateway-v2",
      project_root: "/workspace/acme-pay",
      project_name: "acme-pay",
      status: "running",
      stage: "working",
      orb_state: "executing",
      orb_status_text: "实现中",
      vendor: "dsh",
      resolved_model: "deepseek-v4.1-flash",
      model_provider: "deepseek",
      activity_label: "补齐重放时间窗与异常签名用例",
      stage_progress: 0.7,
      idle_sec: 12,
      created_at: isoMinus(6),
      started_at: isoMinus(5.9),
      changed_files: [],
      summary: "正在补齐重放时间窗与异常签名降级路径的端到端用例。",
      telemetry: {
        input_tokens: 126_000,
        cached_input_tokens: 96_400,
        cache_creation_tokens: 8_100,
        output_tokens: 11_800,
        total_tokens: 137_800,
        cache_hit_rate: 0.765,
        turns: 7,
        tool_calls: 15,
        total_errors: 0,
        cost_usd: 0.54,
      },
      verification: {
        diff_scope: { files_changed: 1, insertions: 34, deletions: 2, outside_allowed_paths: [] },
        review: { status: "pending", reviewer_executor: "codex" },
      },
      logs: { stdout_tail: ["Adding replay-window cases...", "deepseek harness streaming"], stderr_tail: [] },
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
      verification: {
        diff_scope: { files_changed: 0, insertions: 0, deletions: 0, outside_allowed_paths: [] },
        review: null,
      },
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
            verification: {
              diff_scope: { files_changed: 2, insertions: 26, deletions: 9, outside_allowed_paths: ["docs/bench.md"] },
              review: null,
            },
            logs: { stdout_tail: ["Retrying bind :54321..."], stderr_tail: ["EADDRINUSE: port busy"] },
          },
        ]
      : []),
  ];
}

function defaultConvFor(scenario) {
  if (scenario === "complex_swarm") return "conv-complex";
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

  const s = winMeta.scale * (scenario === "heavy_alerts" ? 1.65 : scenario === "complex_swarm" ? 1.3 : scenario === "parallel_swarm" ? 1.1 : 0.75);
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
  const dshIn = Math.round(126_000 * execMultiplier);
  const dshCached = Math.round(96_400 * execMultiplier);
  const dshCreation = Math.round(8_100 * execMultiplier);
  const dshUncached = Math.max(0, dshIn - dshCached - dshCreation);
  const dshOut = Math.round(11_800 * execMultiplier);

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
        total_jobs: Math.round(4 * execMultiplier),
        offloaded_total_tokens: dshIn + dshOut + codexIn + codexOut + claudeIn + claudeOut,
        input_tokens: dshIn + codexIn + claudeIn,
        uncached_input_tokens: dshUncached + codexUncached + claudeUncached,
        cache_creation_tokens: dshCreation + codexCreation + claudeCreation,
        cached_input_tokens: dshCached + codexCached + claudeCached,
        output_tokens: dshOut + codexOut + claudeOut,
        cache_hit_rate: (dshCached + codexCached + claudeCached) / Math.max(1, dshIn + codexIn + claudeIn),
        cost_usd: Math.round((0.54 + 0.92 + 0.41) * execMultiplier * 100) / 100,
        by_executor: [
          { executor: "dsh", jobs: Math.round(1 * execMultiplier), input_tokens: dshIn, uncached_input_tokens: dshUncached, cache_creation_tokens: dshCreation, cached_input_tokens: dshCached, output_tokens: dshOut, total_tokens: dshIn + dshOut, cache_hit_rate: dshCached / Math.max(1, dshIn), cost_usd: Math.round(0.54 * execMultiplier * 100) / 100 },
          { executor: "codex", jobs: Math.round(2 * execMultiplier), input_tokens: codexIn, uncached_input_tokens: codexUncached, cache_creation_tokens: codexCreation, cached_input_tokens: codexCached, output_tokens: codexOut, total_tokens: codexIn + codexOut, cache_hit_rate: codexCached / Math.max(1, codexIn), cost_usd: Math.round(0.92 * execMultiplier * 100) / 100 },
          { executor: "claude", jobs: Math.round(1 * execMultiplier), input_tokens: claudeIn, uncached_input_tokens: claudeUncached, cache_creation_tokens: claudeCreation, cached_input_tokens: claudeCached, output_tokens: claudeOut, total_tokens: claudeIn + claudeOut, cache_hit_rate: claudeCached / Math.max(1, claudeIn), cost_usd: Math.round(0.41 * execMultiplier * 100) / 100 },
        ],
        by_model: [
          { model: "deepseek-v4.1-flash", executor: "dsh", jobs: Math.round(1 * execMultiplier), input_tokens: dshIn, uncached_input_tokens: dshUncached, cache_creation_tokens: dshCreation, cached_input_tokens: dshCached, output_tokens: dshOut, total_tokens: dshIn + dshOut, cache_hit_rate: dshCached / Math.max(1, dshIn), cost_usd: Math.round(0.54 * execMultiplier * 100) / 100 },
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
  const activeRoot = scenario === "parallel_swarm" || scenario === "heavy_alerts" || scenario === "complex_swarm" ? "/workspace/acme-pay" : "/workspace/acme-app";
  const activeName = activeRoot.split("/").pop();
  const focusBatch = jobs[0]?.batch_id ?? null;
  return {
    generated_at: BASE_NOW.getTime() / 1000,
    surface,
    delegation_granularity: granularity,
    capabilities: { dsh: true, claude: true, codex: true, agentapi: true },
    active_project: scenario === "empty_standby" ? { project_root: "__all__", project_name: "全部项目" } : { project_root: activeRoot, project_name: activeName },
    projects: scenario === "empty_standby"
      ? []
      : [
          { project_root: "/workspace/acme-pay", project_name: "acme-pay", total: scenario === "complex_swarm" ? 5 : 2, running },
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
  const brainIndex = 0;
  const reviewerJobId = jobs.find((j) => j.role === "reviewer")?.job_id ?? null;
  const nodes = jobs.map((j, index) => ({
    id: j.job_id,
    kind: j.role === "reviewer" ? "reviewer" : "worker",
    title: j.task_title,
    executor: j.executor,
    model_provider: j.model_provider,
    model: j.resolved_model,
    status: j.status,
    orb_state: j.orb_state,
    activity: j.activity_label,
    diff_scope: j.verification?.diff_scope ?? { files_changed: 0, insertions: 0, deletions: 0, outside_allowed_paths: [] },
    review: j.verification?.review ?? null,
    changed_files: (j.changed_files ?? []).map((f) => f.path),
    changed_file_stats: (j.changed_files ?? []).map((f) => ({ path: f.path, additions: f.additions ?? 0, deletions: f.deletions ?? 0 })),
    diff_stat: j.changed_files?.length
      ? j.changed_files
          .map((f) => ` ${f.path} | ${(f.additions ?? 0) + (f.deletions ?? 0)} ${"+".repeat(Math.min(12, f.additions ?? 0))}${"-".repeat(Math.min(12, f.deletions ?? 0))}`)
          .join("\n")
      : "",
    summary_excerpt: j.summary ?? "",
    elapsed_sec: 120,
    depends_on: j.depends_on ?? [],
    created_at: j.created_at ?? null,
    started_at: j.started_at ?? null,
    ended_at: j.finished_at ?? null,
    batch_id: j.batch_id ?? null,
    // The cockpit lays nodes out by (col,row). Give the demo a real pipeline:
    // brain -> execution chain (vertical) -> reviewer sink.
    col: j.role === "reviewer" ? 2 : 1,
    row: j.role === "reviewer" ? 0 : index,
    effective_cwd: j.project_root,
    project_root: j.project_root,
    attention: (() => {
      if (j.attention && (j.attention.resolved || j.attention.active)) return j.attention;
      if (runtimeState.dismissed?.has(j.job_id)) {
        return { active: false, code: "failed", source_job_id: j.job_id, resolved: true, resolved_by: "dismissed", resolved_by_job_id: j.job_id, resolved_at: BASE_NOW.getTime() / 1000 - 20 };
      }
      if (scenario === "complex_swarm" && j.job_id === "claude-3104-d4") {
        return { active: true, code: "stalled", source_job_id: j.job_id, resolved: false, resolved_by: "", resolved_by_job_id: "", resolved_at: null };
      }
      if (scenario === "complex_swarm" && j.job_id === "codex-3101-a1") {
        return { active: false, code: "failed", source_job_id: j.job_id, resolved: true, resolved_by: "downstream", resolved_by_job_id: "codex-3103-c3", resolved_at: BASE_NOW.getTime() / 1000 - 2400 };
      }
      const failed = /fail|error|cancel/.test(String(j.status));
      if (failed) {
        return { active: true, code: "failed", source_job_id: j.job_id, resolved: false, resolved_by: "", resolved_by_job_id: "", resolved_at: null };
      }
      return { active: false, code: "", source_job_id: "", resolved: false, resolved_by: "", resolved_by_job_id: "", resolved_at: null };
    })(),
  }));
  nodes.unshift({
    id: "brain",
    kind: "brain",
    title: "AGY 大脑",
    executor: "agy",
    model_provider: "google",
    model: "gemini-4-neon-high",
    status:
      priority === "warn" || priority === "running"
        ? "running"
        : priority === "done"
          ? "completed"
          : "idle",
    orb_state:
      priority === "warn"
        ? "slow_warn"
        : priority === "running"
          ? "thinking"
          : priority === "done"
            ? "completed"
            : "queued",
    activity: priority === "warn" ? "处理卡点并调度后续任务" : priority === "running" ? "调度中" : "规划与汇总",
    diff_scope: { files_changed: 0, insertions: 0, deletions: 0, outside_allowed_paths: [] },
    review: null,
    changed_files: [],
    diff_stat: "",
    summary_excerpt: "",
    elapsed_sec: 0,
    depends_on: [],
    created_at: null,
    started_at: null,
    ended_at: null,
    batch_id: dash.focus_batch_id ?? null,
    col: brainIndex,
    row: 0,
    effective_cwd: dash.active_project.project_root,
    project_root: dash.active_project.project_root,
    attention: { active: false, code: "", source_job_id: "", resolved: false, resolved_by: "", resolved_by_job_id: "", resolved_at: null },
  });
  const edges = [];
  const nodeIds = new Set(nodes.map((node) => node.id));
  const jobIds = new Set(jobs.map((job) => job.job_id));
  const addEdge = (from, to) => {
    if (from === to || !nodeIds.has(from) || !nodeIds.has(to)) return;
    if (edges.some((edge) => edge.from === from && edge.to === to)) return;
    edges.push({ from, to });
  };
  for (const job of jobs) {
    const deps = (job.depends_on ?? []).filter((dep) => dep !== job.job_id && jobIds.has(dep));
    if (deps.length > 0) {
      for (const dep of deps) addEdge(dep, job.job_id);
      continue;
    }
    if (job.role === "reviewer" && reviewerJobId) {
      for (const worker of jobs.filter((entry) => entry.role !== "reviewer")) {
        addEdge(worker.job_id, job.job_id);
      }
      continue;
    }
    addEdge("brain", job.job_id);
  }

  for (const job of jobs) {
    if (job.telemetry && job.telemetry.net_new_input_tokens === undefined) {
      job.telemetry.net_new_input_tokens = Math.max(
        0,
        (job.telemetry.input_tokens ?? 0) - (job.telemetry.cached_input_tokens ?? 0),
      );
    }
  }
  const completedJobs = jobs.filter((j) => j.status === "completed");
  const runningJobs = jobs.filter((j) => j.status === "running");
  const failedJobs = jobs.filter((j) => j.status === "failed" || j.status === "cancelled");
  const tokensTotal = jobs.reduce((sum, j) => sum + (j.telemetry?.total_tokens ?? 0), 0);
  const cachedTotal = jobs.reduce((sum, j) => sum + (j.telemetry?.cached_input_tokens ?? 0), 0);
  const inputTotal = jobs.reduce((sum, j) => sum + (j.telemetry?.input_tokens ?? 0), 0);
  const netNewTotal = jobs.reduce((sum, j) => sum + (j.telemetry?.net_new_input_tokens ?? 0), 0);
  const toolCalls = jobs.reduce((sum, j) => sum + (j.telemetry?.tool_calls ?? 0), 0);
  const wallMs = jobs.reduce((sum, j) => sum + Math.round((j.elapsed_sec ?? 0) * 1000), 0);
  const brainTokens = mon.context.total_used_tokens;
  const combinedTokens = tokensTotal + brainTokens;
  const byExecutor = { dsh: { tasks: 0, tokens: 0 }, claude: { tasks: 0, tokens: 0 }, codex: { tasks: 0, tokens: 0 } };
  for (const job of jobs) {
    if (!(job.executor in byExecutor)) continue;
    byExecutor[job.executor].tasks += 1;
    byExecutor[job.executor].tokens += job.telemetry?.total_tokens ?? 0;
  }
  for (const key of Object.keys(byExecutor)) {
    byExecutor[key].token_share = tokensTotal > 0 ? Math.round((byExecutor[key].tokens / tokensTotal) * 1000) / 10 : 0;
  }
  const pending =
    scenario === "complex_swarm" && completedJobs[0]
      ? [{
          id: completedJobs[0].job_id,
          job_id: completedJobs[0].job_id,
          task_title: completedJobs[0].task_title,
          executor: completedJobs[0].executor,
          completed_at: BASE_NOW.getTime() / 1000 - 120,
          wake_deferred_at: BASE_NOW.getTime() / 1000 - 30,
        }]
      : [];
  const sessionScorecard = {
    tasks_total: jobs.length,
    tasks_completed: completedJobs.length,
    tasks_running: runningJobs.length,
    tasks_failed: failedJobs.length,
    subagent_tokens_total: tokensTotal,
    subagent_cached_tokens: cachedTotal,
    subagent_cache_hit_rate: inputTotal > 0 ? Math.round((cachedTotal / inputTotal) * 10_000) / 100 : 0,
    subagent_tool_calls: toolCalls,
    subagent_wall_ms: wallMs,
    by_executor: byExecutor,
    brain_context_tokens: brainTokens,
    brain_context_limit: mon.context.window_limit,
    brain_used_pct: mon.context.used_pct,
    offload_ratio: combinedTokens > 0 ? Math.round((tokensTotal / combinedTokens) * 1000) / 10 : 0,
    offload_ratio_basis: "子代理总 token / (子代理总 token + 当前会话主脑上下文 token)，单位百分比。",
    estimated_brain_tokens_saved: netNewTotal,
    estimated_brain_tokens_saved_basis:
      "保守下限：子代理遥测中的净新增输入 token 合计（不含输出与主脑重放成本）。",
    pending_completions_count: pending.length,
    comparison: {
      main: {
        uncached_input_tokens: mon.usage.gemini.uncached_input_tokens,
        cached_tokens: mon.usage.gemini.cached_input_tokens,
        output_tokens: mon.usage.gemini.output_tokens,
        input_total_tokens: mon.usage.gemini.total_prompt_tokens,
        total_tokens: mon.usage.gemini.total_tokens,
        cache_hit_rate: mon.usage.gemini.cache_hit_rate,
        calls: mon.usage.gemini.calls,
        has_data: mon.usage.gemini.calls > 0,
      },
      subagents: {
        uncached_input_tokens: netNewTotal,
        cached_tokens: cachedTotal,
        output_tokens: jobs.reduce((sum, j) => sum + (j.telemetry?.output_tokens ?? 0), 0),
        total_tokens: jobs.reduce((sum, j) => sum + (j.telemetry?.input_tokens ?? 0) + (j.telemetry?.output_tokens ?? 0), 0),
        cache_hit_rate: inputTotal > 0 ? cachedTotal / inputTotal : null,
        job_count: jobs.length,
        tool_calls: toolCalls,
        has_data: jobs.length > 0,
      },
    },
    inputs: {
      brain_tokens_in_window: mon.usage.gemini.total_tokens,
      subagent_net_new_input_tokens: netNewTotal,
      measured_at: BASE_NOW.getTime() / 1000,
    },
  };

  const forcedBrain = scenario === "v5_brain_idle"
    ? "idle"
    : scenario === "v5_brain_working"
      ? "working"
      : scenario === "v5_brain_warning"
        ? "warning"
        : scenario === "v5_brain_error"
          ? "error"
          : null;
  const attentionOpen = nodes.filter((node) => node.attention?.active === true).length;
  const brainState = forcedBrain ?? (runningJobs.length > 0
    ? "working"
    : attentionOpen > 0
      ? "error"
      : mon.context.used_pct >= (runtimeState.settings.context_warn_pct ?? 60) || pending.length > 0
        ? "warning"
        : "idle");
  const brainSubagents = forcedBrain
    ? (forcedBrain === "working" ? Math.max(1, runningJobs.length) : 0)
    : runningJobs.length;

  return {
    generated_at: dash.generated_at,
    brain: {
      state: brainState,
      brain_active: forcedBrain ? forcedBrain === "working" : false,
      active_subagents: brainSubagents,
      source: brainState === "working" ? "subagents" : "idle",
      reason: brainState === "idle" ? null : `ui_fixture:${brainState}`,
    },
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
      hotspot: (() => {
        const job = jobs.find((entry) => entry.loop_health === "warning");
        if (!job) return null;
        return {
          job_id: job.job_id,
          title: "任务停滞预警",
          severity: "warning",
          message: job.loop_warning_reason || job.activity_label || "任务长时间没有新输出",
        };
      })(),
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
      total_used_tokens: mon.context.total_used_tokens,
      ttl_warning_enabled: runtimeState.settings.ttl_warning_enabled ?? true,
      ttl_window_sec: (runtimeState.settings.ttl_warning_minutes ?? 5) * 60,
      ttl_remaining_sec: Math.max(0, (runtimeState.settings.ttl_warning_minutes ?? 5) * 60 - mon.context.idle_sec),
      warn_pct: runtimeState.settings.context_warn_pct ?? 60,
      critical_pct: runtimeState.settings.context_critical_pct ?? 80,
      active_project_root: dash.active_project.project_root,
      session_usage: {
        uncached_input_tokens: mon.usage.gemini.uncached_input_tokens,
        cached_tokens: mon.usage.gemini.cached_input_tokens,
        output_tokens: mon.usage.gemini.output_tokens,
        input_total_tokens: mon.usage.gemini.total_prompt_tokens,
        total_tokens: mon.usage.gemini.total_tokens,
        cache_hit_rate: mon.usage.gemini.cache_hit_rate,
        calls: mon.usage.gemini.calls,
        has_data: mon.usage.gemini.calls > 0,
      },
      main_session_usage: {
        uncached_input_tokens: mon.usage.gemini.uncached_input_tokens,
        cached_tokens: mon.usage.gemini.cached_input_tokens,
        output_tokens: mon.usage.gemini.output_tokens,
        input_total_tokens: mon.usage.gemini.total_prompt_tokens,
        total_tokens: mon.usage.gemini.total_tokens,
        cache_hit_rate: mon.usage.gemini.cache_hit_rate,
        calls: mon.usage.gemini.calls,
        has_data: mon.usage.gemini.calls > 0,
      },
    },
    dashboard: dash,
    session: {
      conversation_id: mon.active_conversation_id,
      title: mon.context.title,
      scoped: true,
    },
    pending_completions: pending,
    pending_completions_count: pending.length,
    session_scorecard: sessionScorecard,
    project_root: dash.active_project.project_root,
    project_name: dash.active_project.project_name,
    settings: {
      delegation_granularity: runtimeState.granularity,
      default_executor: runtimeState.defaultExecutor || "dsh",
      context_warn_pct: runtimeState.settings.context_warn_pct ?? 60,
      context_critical_pct: runtimeState.settings.context_critical_pct ?? 80,
      ttl_warning_enabled: runtimeState.settings.ttl_warning_enabled ?? true,
      ttl_warning_minutes: runtimeState.settings.ttl_warning_minutes ?? 5,
      language: runtimeState.settings.language ?? "auto",
      developer_tools_enabled: runtimeState.settings.developer_tools_enabled ?? false,
    },
    executors: runtimeState.executors || [
      { name: "dsh", available: true, path: "/usr/local/bin/dsh", version: "4.1.2", is_default: runtimeState.defaultExecutor === "dsh" },
      { name: "claude", available: true, path: "/usr/local/bin/claude", version: "2.1.0", is_default: runtimeState.defaultExecutor === "claude" },
      { name: "codex", available: true, path: "/usr/local/bin/codex", version: "5.3.1", is_default: runtimeState.defaultExecutor === "codex" },
    ],
    attention_open_count: nodes.filter((node) => node.attention?.active === true).length,
    default_executor: runtimeState.defaultExecutor || "dsh",
  };
}

export function createFixtureResponder(customPayload = null) {
  const runtimeState = {
    granularity: "balanced",
    settings: {},
    dismissed: new Set(),
    defaultExecutor: "dsh",
    executors: null,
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
      if (args.action === "update_settings" && args.settings) {
        Object.assign(runtimeState.settings, args.settings);
        if (args.settings.delegation_granularity) runtimeState.granularity = args.settings.delegation_granularity;
        if (args.settings.default_executor) runtimeState.defaultExecutor = args.settings.default_executor;
      }
      if (args.action === "dismiss_attention" && args.job_id) {
        runtimeState.dismissed.add(args.job_id);
        return {
          content: [{ type: "text", text: JSON.stringify({ ok: true, action: "dismiss_attention" }) }],
          structuredContent: { ok: true, action: "dismiss_attention", attention_open_count: 0 },
          isError: false,
        };
      }
      if (args.action === "probe_executors") {
        runtimeState.executors = [
          { name: "dsh", available: true, path: "/usr/local/bin/dsh", version: "4.1.2", is_default: runtimeState.defaultExecutor === "dsh" },
          { name: "claude", available: scenario !== "empty_standby", path: "/usr/local/bin/claude", version: "2.1.0", is_default: runtimeState.defaultExecutor === "claude" },
          { name: "codex", available: scenario !== "empty_standby", path: "/usr/local/bin/codex", version: "5.3.1", is_default: runtimeState.defaultExecutor === "codex" },
        ];
        return {
          content: [{ type: "text", text: JSON.stringify({ ok: true, action: "probe_executors" }) }],
          structuredContent: { ok: true, action: "probe_executors", executors: runtimeState.executors },
          isError: false,
        };
      }
      if (args.action === "get_cockpit_state" || args.action === "set_granularity" || args.action === "update_monitor_settings" || args.action === "update_settings") {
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

    if (toolName === "app_trajectory_action") {
      if (scenario === "complex_swarm" && (convId === "conv-complex" || !convId)) {
        const trajectory = buildComplexTrajectory();
        if (args.action === "step_detail") {
          const step = trajectory.turns
            .flatMap((turn) => turn.steps)
            .find((entry) => entry.step_index === args.step_index);
          if (step) {
            return {
              content: [{ type: "text", text: JSON.stringify({ step_index: step.step_index }) }],
              structuredContent: {
                surface: "trajectory_step",
                conversation_id: "conv-complex",
                step_index: step.step_index,
                kind: step.kind,
                type: step.type,
                label: step.label,
                created_at: step.created_at,
                duration_ms: step.duration_ms,
                duration_estimated: false,
                model: step.model,
                status: step.status,
                usage: step.usage,
                text: step.detail_text,
                text_truncated: false,
                thinking: step.thinking_text,
                thinking_truncated: false,
                tool_calls: step.tool_calls.map((call) => ({
                  name: call.name,
                  server: call.server,
                  tool: call.tool,
                  args: {},
                  args_text: call.args_preview,
                  args_truncated: false,
                  result_text: call.result_preview,
                  result_truncated: false,
                  error: null,
                  duration_ms: call.duration_ms,
                  duration_estimated: false,
                  subtools: call.subtools.map((sub) => ({
                    name: sub.name,
                    server: sub.server,
                    tool: sub.tool,
                    args: {},
                    args_text: sub.args_preview,
                    args_truncated: false,
                    result_text: sub.result_preview,
                    result_truncated: false,
                    error: null,
                    duration_ms: sub.duration_ms,
                    duration_estimated: false,
                    subtools: [],
                  })),
                })),
                has_more: false,
                source_step_index: step.step_index,
                parent_step_index: step.parent_step_index,
                depth: step.depth,
                call_id: step.call_id,
              },
              isError: false,
            };
          }
          return { content: [{ type: "text", text: "step not found" }], isError: true };
        }
        if (args.action === "executor_detail") {
          const executor = trajectory.executors.find((entry) => entry.job_id === args.job_id);
          if (executor) {
            return {
              content: [{ type: "text", text: executor.job_id }],
              structuredContent: {
                surface: "trajectory_executor",
                job_id: executor.job_id,
                stdout: executor.stdout_preview,
                stderr: executor.stderr_preview,
                truncated: false,
              },
              isError: false,
            };
          }
          return { content: [{ type: "text", text: "executor not found" }], isError: true };
        }
        return {
          content: [{ type: "text", text: JSON.stringify({ turns: trajectory.stats.turns }) }],
          structuredContent: trajectory,
          isError: false,
        };
      }
      return {
        content: [{ type: "text", text: JSON.stringify({ turns: 0 }) }],
        structuredContent: {
          surface: "trajectory",
          generated_at: BASE_NOW.toISOString(),
          conversation_id: null,
          title: "",
          project_name: "",
          project_root: null,
          model: "",
          total_steps: 0,
          returned_steps: 0,
          truncated: false,
          turns: [],
          stats: {
            turns: 0,
            steps: 0,
            llm_ms: 0,
            tool_ms: 0,
            ttft_ms: null,
            ttft_steps: 0,
            decode_ms: null,
            decode_tokens: 0,
            input_tokens: 0,
            cache_read_tokens: 0,
            output_tokens: 0,
            total_prompt_tokens: 0,
            cache_hit_rate: 0,
            estimated: true,
            by_kind: {},
            by_turn: [],
          },
          conversations: [],
          executors: [],
        },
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
