// Regression coverage for the unified cockpit payload normalizer.
/// <reference lib="dom" />

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  normalizeCockpitState,
  standaloneReadinessHint,
} from "../ui/src/cockpit/cockpitContract";
import { pendingCapsuleMarkup } from "../ui/src/cockpit/miniTopo";

test("normalizeCockpitState preserves server percentage fields without rescaling", () => {
  for (const usedPct of [0.5, 1]) {
    const state = normalizeCockpitState({
      context: {
        window_limit: 1_000_000,
        total_tokens: 5_000,
        used_pct: usedPct,
        cache_hit_rate: 0.42,
        buckets: [
          { key: "system_prompt", label: "系统提示", tokens: 4_000, pct: 0.4 },
          { key: "system_tools", label: "系统工具", tokens: 1_000, pct: 40 },
        ],
      },
    });

    assert.equal(state.context.usedPct, usedPct);
    assert.equal(state.context.segments.find((segment) => segment.key === "system")?.pct, 0.4);
    assert.equal(state.context.segments.find((segment) => segment.key === "tools")?.pct, 40);
    // `cache_hit_rate` is a 0..1 ratio and must still be scaled to a percentage.
    assert.equal(state.context.cacheHit, 42);
  }
});

test("normalizeCockpitState still accepts fractional legacy segment maps", () => {
  const state = normalizeCockpitState({
    context: {
      window_limit: 1_000_000,
      total_tokens: 1_000,
      segments: { sys: 0.4 },
    },
  });

  assert.equal(state.context.segments.find((segment) => segment.key === "system")?.pct, 40);
});

test("normalizeCockpitState honors context.warn_tokens and settings thresholds", () => {
  const fromContext = normalizeCockpitState({
    context: { warn_tokens: 234_000 },
  });
  assert.equal(fromContext.context.warnLine, 234_000);

  const fromSettings = normalizeCockpitState({
    context: { settings: { compact_warn_tokens: 123_000 } },
  });
  assert.equal(fromSettings.context.warnLine, 123_000);
});

test("normalizeCockpitState exposes CLI capabilities and standby readiness", () => {
  const state = normalizeCockpitState({
    priority_state: "idle",
    dashboard: {
      capabilities: { dsh: false, claude: false, codex: false, agentapi: true },
    },
  });
  assert.deepEqual(state.capabilities, {
    dsh: false,
    claude: false,
    codex: false,
    agentapi: true,
  });
  assert.equal(state.lifecycle, "idle");
  assert.equal(
    standaloneReadinessHint(state),
    "仅上下文监控 · 未检测到 dsh / claude / codex CLI",
  );

  const dshOnly = normalizeCockpitState({
    lifecycle: "idle",
    capabilities: { dsh: true, claude: false, codex: false, agentapi: false },
  });
  assert.equal(dshOnly.capabilities.dsh, true);
  assert.equal(standaloneReadinessHint(dshOnly), null);

  const available = normalizeCockpitState({
    lifecycle: "idle",
    capabilities: { dsh: false, claude: true, codex: false, agentapi: false },
  });
  assert.equal(standaloneReadinessHint(available), null);
});

test("normalizeCockpitState defaults a missing or empty executor to dsh", () => {
  for (const job of [
    { job_id: "missing-exec", role: "implementer", status: "running", task_title: "无执行器" },
    { job_id: "empty-exec", executor: "", role: "implementer", status: "running", task_title: "空执行器" },
    { job_id: "null-exec", executor: null, role: "implementer", status: "running", task_title: "空值执行器" },
  ]) {
    const state = normalizeCockpitState({
      dashboard: {
        capabilities: { dsh: true, claude: true, codex: true, agentapi: false },
        jobs: [job],
      },
    });
    const node = state.nodes.find((candidate) => candidate.jobId === job.job_id);
    assert.ok(node, `expected a node for ${job.job_id}`);
    assert.equal(node?.subtitle, "DSH");
    assert.equal(node?.vendor, "dsh");
  }
});

test("dsh jobs keep executor identity while mapping to the deepseek provider", () => {
  const state = normalizeCockpitState({
    priority_state: "running",
    dashboard: {
      capabilities: { dsh: true, claude: true, codex: true, agentapi: true },
      jobs: [
        {
          job_id: "dsh-worker",
          executor: "dsh",
          vendor: "dsh",
          role: "implementer",
          status: "running",
          task_title: "实现回调重放防护",
          resolved_model: "deepseek-v4.1-flash",
          model_provider: "deepseek",
          orb_state: "executing",
        },
        {
          job_id: "claude-worker",
          executor: "claude",
          vendor: "claude",
          role: "implementer",
          status: "completed",
          task_title: "实现签名校验",
          resolved_model: "claude-sonnet-4-5",
          model_provider: "anthropic",
          orb_state: "completed",
        },
      ],
    },
  });
  const dsh = state.nodes.find((node) => node.jobId === "dsh-worker");
  assert.ok(dsh);
  assert.equal(dsh?.vendor, "dsh");
  assert.equal(dsh?.provider, "deepseek");
  assert.equal(dsh?.subtitle, "DSH");
  // Cross-engine review sink prefers an engine different from the implementers.
  const review = state.nodes.find((node) => node.id === "review");
  if (review) assert.notEqual(review.vendor, "dsh");
  assert.equal(review?.provider !== "deepseek", true);

  // No dsh job should ever be mislabelled as Codex.
  assert.equal(state.nodes.some((node) => node.vendor === "dsh" && node.provider === "openai"), false);
});

test("normalizeCockpitState exposes session, deferred completions and scorecard", () => {
  const state = normalizeCockpitState({
    priority_state: "done",
    session: { conversation_id: "conv-1", title: "退款账本重构", scoped: true },
    pending_completions_count: 1,
    pending_completions: [
      {
        id: "job-1",
        job_id: "job-1",
        task_title: "实现幂等退款入账",
        executor: "claude",
        completed_at: 1700000000,
        wake_deferred_at: 1700000100,
      },
    ],
    session_scorecard: {
      tasks_total: 3,
      tasks_completed: 2,
      tasks_running: 0,
      tasks_failed: 1,
      subagent_tokens_total: 412_000,
      subagent_cached_tokens: 300_000,
      subagent_cache_hit_rate: 0.8,
      subagent_tool_calls: 412,
      subagent_wall_ms: 90_000,
      by_executor: {
        dsh: { tasks: 1, tokens: 200_000, token_share: 48.5 },
        claude: { tasks: 1, tokens: 150_000, token_share: 36.4 },
        codex: { tasks: 1, tokens: 62_000, token_share: 15.1 },
      },
      brain_context_tokens: 83_400,
      brain_context_limit: 1_000_000,
      brain_used_pct: 8.3,
      offload_ratio: 83.2,
      offload_ratio_basis: "tokens / (tokens + brain)",
      estimated_brain_tokens_saved: 1_200_000,
      estimated_brain_tokens_saved_basis: "净新增输入 token 保守下限",
    },
  });

  assert.deepEqual(state.session, {
    conversationId: "conv-1",
    title: "退款账本重构",
    scoped: true,
    source: "none",
    pinned: false,
    unbound: false,
    openedAt: null,
    recentSessions: [],
  });
  assert.equal(state.pendingCompletionsCount, 1);
  assert.equal(state.pendingCompletions[0]?.jobId, "job-1");
  assert.equal(state.pendingCompletions[0]?.title, "实现幂等退款入账");
  assert.equal(state.scorecard.tasksTotal, 3);
  assert.equal(state.scorecard.tasksCompleted, 2);
  assert.equal(state.scorecard.subagentToolCalls, 412);
  assert.equal(state.scorecard.subagentCacheHitRate, 80);
  assert.equal(state.scorecard.offloadRatio, 83.2);
  assert.equal(state.scorecard.estimatedBrainTokensSaved, 1_200_000);
  assert.match(state.scorecard.offloadRatioBasis, /tokens/);
  assert.match(state.scorecard.estimatedBrainTokensSavedBasis, /保守下限/);
});

test("review.cross_reviewed is the only source of the cross-review label", () => {
  const sameEngine = normalizeCockpitState({
    priority_state: "done",
    dashboard: {
      jobs: [
        {
          job_id: "same-engine",
          executor: "claude",
          status: "completed",
          exit_code: 0,
          task_title: "同引擎复核",
          verification: {
            review: { status: "approved", reviewer_executor: "claude", cross_reviewed: false },
          },
        },
      ],
    },
  });
  const sameNode = sameEngine.nodes.find((node) => node.jobId === "same-engine");
  assert.equal(sameNode?.review?.crossReviewed, false);
  assert.equal(sameNode?.review?.reviewer, "Claude");
  assert.equal(sameEngine.nodes.find((node) => node.id === "review")?.title, "审查");

  const crossEngine = normalizeCockpitState({
    priority_state: "done",
    dashboard: {
      jobs: [
        {
          job_id: "cross-engine",
          executor: "claude",
          status: "completed",
          exit_code: 0,
          task_title: "跨引擎复核",
          verification: {
            review: { status: "approved", reviewer_executor: "codex", cross_reviewed: true },
          },
        },
      ],
    },
  });
  const crossNode = crossEngine.nodes.find((node) => node.jobId === "cross-engine");
  assert.equal(crossNode?.review?.crossReviewed, true);
  assert.equal(crossEngine.nodes.find((node) => node.id === "review")?.title, "跨引擎审查");
});

test("verification payload is objective evidence only, with no gate state machine", () => {
  const state = normalizeCockpitState({
    priority_state: "done",
    dashboard: {
      jobs: [
        {
          job_id: "evidence",
          executor: "codex",
          status: "completed",
          exit_code: 0,
          task_title: "客观证据",
          verification: {
            // Even if a legacy sender still emits gate fields, the normalizer
            // must not resurface them as badges.
            gate_status: "warning",
            checks: [{ name: "tests", label: "单测", status: "warning" }],
            diff_scope: {
              files_changed: 2,
              insertions: 9,
              deletions: 3,
              outside_allowed_paths: ["docs/x.md"],
            },
          },
        },
      ],
    },
  });
  const node = state.nodes.find((candidate) => candidate.jobId === "evidence");
  assert.ok(node);
  assert.equal("gateStatus" in (node as object), false);
  assert.equal("gates" in (node as object), false);
  for (const attempt of node?.attempts ?? []) {
    assert.equal("gateStatus" in (attempt as object), false);
    assert.equal("gates" in (attempt as object), false);
  }
  assert.equal(state.lifecycle, "done");
  assert.doesNotMatch(state.pulseText, /门禁提醒/);
});

test("changes_requested review surfaces the reviewer summary, not a scope hint", () => {
  // `src/telemetry/telemetry.ts` emits `changes_requested`; `rejected` is only the
  // frontend alias. Both must carry the reviewer's own words.
  for (const status of ["changes_requested", "rejected"]) {
    const state = normalizeCockpitState({
      priority_state: "done",
      dashboard: {
        jobs: [
          {
            job_id: `impl-${status}`,
            executor: "dsh",
            status: "completed",
            exit_code: 0,
            task_title: "退款冲正",
            verification: {
              diff_scope: {
                files_changed: 1,
                insertions: 4,
                deletions: 2,
                outside_allowed_paths: [],
              },
              review: {
                status,
                reviewer_executor: "codex",
                cross_reviewed: true,
                summary: "冲正顺序反了，负数退款会重复入账。",
              },
            },
          },
        ],
      },
    });
    const node = state.nodes.find((candidate) => candidate.jobId === `impl-${status}`);
    assert.ok(node, `missing node for ${status}`);
    assert.equal(node?.review?.status, "rejected");
    // `reviewDetailText()` feeds the node activity: the reviewer's own summary
    // wins over any synthetic scope hint.
    assert.match(node?.activity ?? "", /冲正顺序反了/);
    assert.doesNotMatch(node?.activity ?? "", /改动范围超出预期目录/);
    assert.equal(node?.activity, "审查打回：冲正顺序反了，负数退款会重复入账。");
  }
});

test("changed_file_stats alone still yields real per-file additions/deletions", () => {
  const state = normalizeCockpitState({
    priority_state: "done",
    dashboard: {
      jobs: [
        {
          job_id: "stats-only",
          executor: "codex",
          status: "completed",
          exit_code: 0,
          task_title: "仅统计",
          changed_file_stats: [
            { path: "src/a.ts", additions: 12, deletions: 4 },
            { path: "src/b.ts", additions: 3, deletions: 0 },
          ],
          diff_stat: " 2 files changed, 15 insertions(+), 4 deletions(-)",
        },
      ],
    },
  });
  const files = state.nodes.find((node) => node.jobId === "stats-only")?.files ?? [];
  assert.deepEqual(files.map((file) => [file.path, file.additions, file.deletions]), [
    ["src/a.ts", 12, 4],
    ["src/b.ts", 3, 0],
  ]);
});

test("B1 pending-completion titles are HTML-escaped before innerHTML", () => {
  const markup = pendingCapsuleMarkup([
    {
      id: "xss",
      jobId: "xss",
      title: '<img src=x onerror=alert(1)>',
      executor: "dsh",
      completedAt: null,
      wakeDeferredAt: null,
    },
  ] as never);
  assert.match(markup, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.doesNotMatch(markup, /<img\s/i);
});

test("B2 frontend fallback folds retried loop-guard chains", () => {
  const state = normalizeCockpitState({
    dashboard: {
      jobs: [
        {
          job_id: "loop-root",
          status: "failed",
          loop_health: "tripped",
          timeout_reason: "loop_guard",
          created_at: 1,
          finished_at: 2,
          task_title: "loop guard",
        },
        {
          job_id: "loop-retry",
          parent_job_id: "loop-root",
          root_job_id: "loop-root",
          attempt_index: 1,
          attempt_count: 2,
          status: "completed",
          created_at: 3,
          finished_at: 4,
          task_title: "loop retry",
          verification: { review: { status: "approved" } },
        },
      ],
    },
  });
  assert.equal(state.lifecycle, "done");
  assert.equal(state.hotspot, null);
  const node = state.nodes.find((candidate) => candidate.id === "loop-root");
  assert.equal(node?.tone, "pass");
});

test("M3 per-turn newTokens is uncached input, never input minus cache reads", () => {
  const state = normalizeCockpitState({
    context: {
      turns: [
        {
          turn_number: 1,
          input_tokens: 1_000,
          cache_read_tokens: 900,
          total_prompt_tokens: 1_900,
          cache_hit_rate: 0.9,
        },
      ],
    },
  });
  assert.equal(state.context.turns[0]?.newTokens, 1_000);

  const legacy = normalizeCockpitState({
    context: {
      turns: [
        {
          turn_number: 1,
          cache_read_tokens: 900,
          total_prompt_tokens: 1_900,
          cache_hit_rate: 0.9,
        },
      ],
    },
  });
  assert.equal(legacy.context.turns[0]?.newTokens, 1_000);
});

test("M4 scorecard fallback never mixes subagent cache into the brain row", () => {
  const state = normalizeCockpitState({
    context: { total_tokens: 50_000, window_limit: 1_000_000 },
    dashboard: {
      jobs: [
        {
          job_id: "sub-only",
          status: "completed",
          telemetry: {
            input_tokens: 600,
            cached_input_tokens: 500,
            net_new_input_tokens: 100,
            total_tokens: 900,
            output_tokens: 300,
            tool_calls: 2,
          },
        },
      ],
    },
  });
  const main = state.scorecard.comparison.main;
  assert.equal(main.hasData, false);
  assert.equal(main.totalTokens, 0);
  assert.equal(main.cachedTokens, 0);
  assert.equal(main.uncachedInputTokens, 0);
  assert.equal(main.cacheHitRate, null);
  assert.equal(state.scorecard.comparison.subagents.hasData, true);
});
