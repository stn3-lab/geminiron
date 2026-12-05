import { test } from "node:test";
import assert from "node:assert/strict";

import { resolveOrbFamily, modelBadgeSvg, modelDisplayName, DSH_MARK_STYLE } from "../ui/src/orbFamily";
import {
  EXECUTORS,
  availableDispatchExecutors,
  executorBadge,
  isCrossEngineReview,
  normalizeExecutor,
} from "../ui/src/executorRegistry";

test("legacy orb states map onto lifecycle + health", () => {
  assert.deepEqual(resolveOrbFamily("queued", "agy"), {
    harness: "agy",
    model: "google",
    lifecycle: "queued",
    health: "normal",
  });
  assert.deepEqual(resolveOrbFamily("thinking", "claude"), {
    harness: "claude",
    model: "anthropic",
    lifecycle: "thinking",
    health: "normal",
  });
  assert.deepEqual(resolveOrbFamily("slow_warn", "codex"), {
    harness: "codex",
    model: "openai",
    lifecycle: "thinking",
    health: "slow",
  });
  assert.deepEqual(resolveOrbFamily("stalled", "codex"), {
    harness: "codex",
    model: "openai",
    lifecycle: "thinking",
    health: "stalled",
  });
  assert.deepEqual(resolveOrbFamily("failed", "claude"), {
    harness: "claude",
    model: "anthropic",
    lifecycle: "executing",
    health: "failed",
  });
  assert.deepEqual(resolveOrbFamily("completed", "agy"), {
    harness: "agy",
    model: "google",
    lifecycle: "completed",
    health: "normal",
  });
});

test("vendor aliases select the harness and default model", () => {
  assert.equal(resolveOrbFamily("queued", "antigravity").harness, "agy");
  assert.equal(resolveOrbFamily("queued", "gemini").harness, "agy");
  assert.equal(resolveOrbFamily("queued", "orchestrator").harness, "agy");
  assert.equal(resolveOrbFamily("queued", "anthropic").harness, "claude");
  // Unknown values resolve to the default executor, never a silent Codex fallback.
  assert.equal(resolveOrbFamily("queued", "unknown-cli").harness, "dsh");

  assert.equal(resolveOrbFamily("queued", "agy").model, "google");
  assert.equal(resolveOrbFamily("queued", "claude").model, "anthropic");
  assert.equal(resolveOrbFamily("queued", "codex").model, "openai");
  assert.equal(resolveOrbFamily("queued", "deepseek").harness, "dsh");
  assert.equal(resolveOrbFamily("queued", "dsh").harness, "dsh");
  assert.equal(resolveOrbFamily("queued", "deepseek-harness").harness, "dsh");
});

test("dsh is a first-class harness with a DeepSeek core", () => {
  assert.deepEqual(resolveOrbFamily("queued", "dsh"), {
    harness: "dsh",
    model: "deepseek",
    lifecycle: "queued",
    health: "normal",
  });
  assert.deepEqual(resolveOrbFamily("executing", "dsh"), {
    harness: "dsh",
    model: "deepseek",
    lifecycle: "executing",
    health: "normal",
  });
  // A non-DeepSeek model inside the DSH harness stays that provider.
  assert.equal(resolveOrbFamily("executing", "dsh", "claude-opus-4.5").model, "anthropic");
  assert.equal(EXECUTORS.dsh.hue, "#4D6BFE");
  assert.equal(modelDisplayName("deepseek"), "DeepSeek");
  assert.match(modelBadgeSvg("deepseek"), /^<svg[\s\S]*<path d="M/);
});

test("executor identity helpers keep DSH, Claude, and Codex distinct", () => {
  assert.equal(normalizeExecutor("DSH"), "dsh");
  assert.equal(normalizeExecutor("deepseek"), "dsh");
  assert.equal(normalizeExecutor("claude-code"), "claude");
  assert.equal(normalizeExecutor("openai"), "codex");
  assert.equal(normalizeExecutor("nonsense"), "dsh");
  assert.equal(executorBadge("dsh"), "DSH");
  assert.deepEqual(
    availableDispatchExecutors({ dsh: true, claude: true, codex: false }),
    ["dsh", "claude"],
  );
  assert.deepEqual(availableDispatchExecutors(null), []);
  assert.equal(isCrossEngineReview("dsh", "codex"), true);
  assert.equal(isCrossEngineReview("dsh", "claude"), true);
  assert.equal(isCrossEngineReview("dsh", "dsh"), false);
  assert.equal(isCrossEngineReview("dsh", ""), false);
});

test("explicit model provider overrides the harness default", () => {
  assert.equal(resolveOrbFamily("executing", "codex", "deepseek-v4.1-flash").model, "deepseek");
  assert.equal(resolveOrbFamily("executing", "codex", "claude-opus-4.5").model, "anthropic");
  assert.equal(resolveOrbFamily("executing", "claude", "gpt-5.1").model, "openai");
  assert.equal(resolveOrbFamily("executing", "agy", "gemini-3-pro").model, "google");
  assert.equal(resolveOrbFamily("executing", "agy", "o3-mini").model, "openai");
});

test("unknown values degrade to the default DSH harness instead of throwing", () => {
  assert.deepEqual(resolveOrbFamily("nonsense", "nonsense"), {
    harness: "dsh",
    model: "deepseek",
    lifecycle: "queued",
    health: "normal",
  });
  assert.equal(resolveOrbFamily("SLOW WARN", "AGY").health, "slow");
});

test("DSH whale stays in the shared restrained particle family", () => {
  // The whale is a dot silhouette with a faint cobalt haze, not the earlier
  // oversized/opaque filled badge. Keep its tuning in Claude/Codex territory.
  assert.ok(DSH_MARK_STYLE.underlayAlpha <= 0.3);
  assert.ok(DSH_MARK_STYLE.underlayRadius <= 0.82);
  assert.ok(DSH_MARK_STYLE.edgeGain > DSH_MARK_STYLE.bodyGain);
  assert.ok(DSH_MARK_STYLE.edgeGain < 1.55, "Codex stays the strongest edge mark");

  // The compact model badge still uses the complete official DeepSeek mark.
  const badge = modelBadgeSvg("deepseek");
  assert.match(badge, /<path d="M23\.748 4\.651/);
  assert.match(badge, /M11\.58 18\.168/);
  assert.match(badge, /fill-rule="evenodd"/);
});
