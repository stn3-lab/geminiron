import { test } from "vitest";
import assert from "node:assert/strict";

import { computeBrainState } from "../../src/cockpit/bridge/state_builder";
import { normalizeBrain } from "../../ui/src/cockpit/contract/settings";

const baseInput = {
  activity: {
    brain_active: false,
    source: "hook" as const,
    reason: "hook:Stop",
  },
  active_subagents: 0,
  attention_open_count: 0,
  context_used_pct: 10,
  context_warn_pct: 60,
  context_critical_pct: 80,
  ttl_risk: false,
  ttl_warning_enabled: true,
  pending_completions_count: 0,
};

test("backend keeps Main Brain idle while subagents run", () => {
  const state = computeBrainState({ ...baseInput, active_subagents: 3 });
  assert.equal(state.state, "idle");
  assert.equal(state.brain_active, false);
  assert.equal(state.subagent_active, true);
  assert.equal(state.active_subagents, 3);
});

test("backend only reports working when the Main Brain itself is active", () => {
  const state = computeBrainState({
    ...baseInput,
    active_subagents: 3,
    activity: {
      brain_active: true,
      source: "ls_rpc",
      reason: "RUN_STATE_RUNNING",
    },
  });
  assert.equal(state.state, "working");
  assert.equal(state.brain_active, true);
  assert.equal(state.subagent_active, false);
});

test("UI normalization never turns active_subagents into Main Brain working", () => {
  const state = normalizeBrain(
    {
      brain: {
        state: "working",
        brain_active: false,
        active_subagents: 2,
      },
    },
    {
      lifecycle: "idle",
      activeSubagents: 0,
      usedPct: 10,
      warnPct: 60,
      ttlRisk: false,
      pendingCount: 0,
      attentionOpenCount: 0,
    },
  );
  assert.equal(state.state, "idle");
  assert.equal(state.brain_active, false);
  assert.equal(state.brainActive, false);
  assert.equal(state.active_subagents, 2);
  assert.equal(state.subagent_active, true);
  assert.equal(state.subagentActive, true);
  assert.equal(state.source, "subagents");

  const working = normalizeBrain(
    {
      brain: {
        state: "working",
        brain_active: true,
        active_subagents: 0,
      },
    },
    {
      lifecycle: "idle",
      activeSubagents: 0,
      usedPct: 10,
      warnPct: 60,
      ttlRisk: false,
      pendingCount: 0,
      attentionOpenCount: 0,
    },
  );
  assert.equal(working.state, "working");
  assert.equal(working.subagent_active, false);
});
