// Regression coverage for the unified cockpit payload normalizer.
/// <reference lib="dom" />

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  normalizeCockpitState,
  standaloneReadinessHint,
} from "../ui/src/cockpit/cockpitContract";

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
      capabilities: { claude: false, codex: false, agentapi: true },
    },
  });
  assert.deepEqual(state.capabilities, { claude: false, codex: false, agentapi: true });
  assert.equal(state.lifecycle, "idle");
  assert.equal(standaloneReadinessHint(state), "仅上下文监控 · 未检测到 claude / codex CLI");

  const available = normalizeCockpitState({
    lifecycle: "idle",
    capabilities: { claude: true, codex: false, agentapi: false },
  });
  assert.equal(standaloneReadinessHint(available), null);
});
