// Focused tests for portable executor discovery and missing-CLI dispatch errors.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import {
  clearCapabilityCache,
  findExecutable,
  probeEnvironmentCapabilities,
} from "../src/jobs/capabilities";
import {
  JobManager,
  missingExecutorMessage,
  resolveDefaultExecutor,
} from "../src/jobs/jobs";
import {
  dshBundleCandidates,
  resolveDshBin,
  resolveDshProfile,
} from "../src/jobs/dsh";

function tmp(prefix = "geminiron-capabilities-"): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function makeExecutable(filePath: string): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, "#!/bin/sh\nexit 0\n", { mode: 0o755 });
  fs.chmodSync(filePath, 0o755);
}

function makeDshExecutable(filePath: string): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, "#!/bin/sh\necho 'dsh 0.2.2-rc.5'\nexit 0\n", {
    mode: 0o755,
  });
  fs.chmodSync(filePath, 0o755);
}

test("findExecutable resolves executables on PATH", () => {
  const dir = tmp();
  try {
    const bin = path.join(dir, "bin");
    makeExecutable(path.join(bin, "claude"));
    assert.equal(findExecutable("claude", { PATH: bin }, "linux"), path.join(bin, "claude"));
    assert.equal(findExecutable("codex", { PATH: bin }, "linux"), null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("findExecutable ignores non-executable files", () => {
  const dir = tmp();
  try {
    const candidate = path.join(dir, "codex");
    fs.writeFileSync(candidate, "not executable\n", { mode: 0o644 });
    fs.chmodSync(candidate, 0o644);
    assert.equal(findExecutable("codex", { PATH: dir }, "linux"), null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("probeEnvironmentCapabilities prefers bundled agentapi and caches briefly", () => {
  const dir = tmp();
  const home = path.join(dir, "home");
  const bin = path.join(dir, "bin");
  const cache = new Map<string, { at: number; value: { claude: boolean; codex: boolean; dsh: boolean; agentapi: boolean } }>();
  let now = 1_000;
  try {
    makeExecutable(path.join(bin, "claude"));
    makeExecutable(path.join(home, ".gemini", "antigravity", "bin", "agentapi"));
    const first = probeEnvironmentCapabilities({
      env: { PATH: bin, HOME: home },
      platform: "linux",
      homeDir: home,
      cache,
      now: () => now,
      ttlMs: 500,
    });
    assert.equal(first.claude, true);
    assert.equal(first.codex, false);
    assert.equal(first.dsh, false);
    assert.equal(first.agentapi, true);
    assert.equal(first.executors?.length, 3);
    const firstClaude = first.executors?.find((item) => item.name === "claude");
    assert.equal(firstClaude?.available, true);
    assert.equal(firstClaude?.path, path.join(bin, "claude"));
    const firstDsh = first.executors?.find((item) => item.name === "dsh");
    assert.equal(firstDsh?.is_default, true);

    fs.rmSync(path.join(bin, "claude"));
    const cached = probeEnvironmentCapabilities({
      env: { PATH: bin, HOME: home },
      platform: "linux",
      homeDir: home,
      cache,
      now: () => now,
      ttlMs: 500,
    });
    assert.equal(cached.claude, true);

    now += 501;
    const refreshed = probeEnvironmentCapabilities({
      env: { PATH: bin, HOME: home },
      platform: "linux",
      homeDir: home,
      cache,
      now: () => now,
      ttlMs: 500,
    });
    assert.equal(refreshed.claude, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("missing executor dispatch fails before creating job state", () => {
  const dir = tmp();
  const state = path.join(dir, "state");
  const project = path.join(dir, "project");
  const emptyPath = path.join(dir, "empty-path");
  fs.mkdirSync(project, { recursive: true });
  fs.mkdirSync(emptyPath, { recursive: true });
  try {
    const manager = new JobManager(state, {
      env: { PATH: emptyPath, HOME: dir },
    });
    assert.throws(
      () => manager.dispatchTask({ executor: "codex", prompt: "fix", cwd: project }),
      (error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        assert.match(message, /`codex` CLI was not found on PATH/);
        assert.match(message, /npm install -g @openai\/codex/);
        assert.match(message, /Context & Usage monitor and dashboard still work standalone/);
        return true;
      },
    );
    assert.deepEqual(fs.readdirSync(manager.jobsDir), []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("missing CLI message names claude and its install hint", () => {
  const message = missingExecutorMessage("claude");
  assert.match(message, /Claude Code/);
  assert.match(message, /`claude` CLI was not found/);
  assert.match(message, /npm install -g @anthropic-ai\/claude-code/);
  assert.match(message, /standalone/);
});

test("dsh binary resolution honours env overrides, PATH, and bundle fallback", () => {
  const dir = tmp();
  try {
    const bin = path.join(dir, "bin");
    const onPath = path.join(bin, "dsh");
    makeExecutable(onPath);
    assert.equal(
      resolveDshBin({ env: { PATH: bin }, platform: "linux", homeDir: dir }),
      onPath,
    );

    const override = path.join(dir, "custom-dsh");
    makeExecutable(override);
    assert.equal(
      resolveDshBin({
        env: { PATH: "", GEMINIRON_DSH_BIN: `  ${override}  ` },
        platform: "linux",
        homeDir: dir,
      }),
      override,
    );
    assert.equal(
      resolveDshBin({
        env: { PATH: "", GEMINIRON_DSH_BIN: "  ", DSH_BIN: override },
        platform: "linux",
        homeDir: dir,
      }),
      override,
    );

    const home = path.join(dir, "home");
    const bundled = dshBundleCandidates(home)[1];
    makeExecutable(bundled);
    const resolvedBundle = resolveDshBin({
      env: { PATH: "", HOME: home },
      platform: "darwin",
      homeDir: home,
    });
    assert.ok(resolvedBundle);
    assert.ok(dshBundleCandidates(home).includes(resolvedBundle));
    assert.ok(fs.existsSync(resolvedBundle));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("dsh profile defaults to headless and accepts a trimmed override", () => {
  assert.equal(resolveDshProfile({ env: {} }), "headless");
  assert.equal(resolveDshProfile({ env: { GEMINIRON_DSH_PROFILE: "  tui " } }), "tui");
});

test("capability cache invalidates when the dsh override changes", () => {
  clearCapabilityCache();
  const dir = tmp();
  try {
    const bin = path.join(dir, "bin");
    makeDshExecutable(path.join(bin, "dsh"));
    const cache = new Map<string, { at: number; value: { claude: boolean; codex: boolean; dsh: boolean; agentapi: boolean } }>();
    const base = { PATH: bin, HOME: dir };
    const first = probeEnvironmentCapabilities({
      env: { ...base, GEMINIRON_DSH_BIN: path.join(bin, "dsh") },
      platform: "linux",
      homeDir: dir,
      cache,
      now: () => 1_000,
      ttlMs: 60_000,
    });
    assert.equal(first.dsh, true);

    const second = probeEnvironmentCapabilities({
      env: { ...base, GEMINIRON_DSH_BIN: path.join(dir, "missing-dsh") },
      platform: "linux",
      homeDir: dir,
      cache,
      now: () => 1_000,
      ttlMs: 60_000,
    });
    assert.equal(second.dsh, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("capability probe requires dsh --version to succeed", () => {
  const dir = tmp();
  try {
    const bin = path.join(dir, "broken-dsh");
    fs.writeFileSync(bin, "#!/bin/sh\nexit 7\n", { mode: 0o755 });
    fs.chmodSync(bin, 0o755);
    const capabilities = probeEnvironmentCapabilities({
      env: { PATH: "", HOME: dir, GEMINIRON_DSH_BIN: bin },
      platform: "linux",
      homeDir: dir,
      cache: new Map(),
    });
    assert.equal(capabilities.dsh, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("default executor is dsh and invalid config falls back safely", () => {
  const dir = tmp();
  try {
    const pluginRoot = path.join(dir, "plugin");
    const state = path.join(dir, "state");
    fs.mkdirSync(pluginRoot, { recursive: true });
    assert.equal(resolveDefaultExecutor(pluginRoot, state, {}), "dsh");

    fs.writeFileSync(path.join(pluginRoot, "config.json"), JSON.stringify({ default_executor: "codex" }));
    assert.equal(resolveDefaultExecutor(pluginRoot, state, {}), "codex");
    assert.equal(
      resolveDefaultExecutor(pluginRoot, state, { GEMINIRON_DEFAULT_EXECUTOR: "claude" }),
      "claude",
    );
    assert.throws(
      () => resolveDefaultExecutor(pluginRoot, state, { GEMINIRON_DEFAULT_EXECUTOR: "bogus" }),
      /Invalid default executor/,
    );

    fs.writeFileSync(path.join(pluginRoot, "config.json"), JSON.stringify({ default_executor: "bogus" }));
    assert.equal(resolveDefaultExecutor(pluginRoot, state, {}), "dsh");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("dsh missing CLI error is actionable and distinct", () => {
  const message = missingExecutorMessage("dsh");
  assert.match(message, /DeepSeek Harness/);
  assert.match(message, /`dsh` CLI was not found/);
  assert.match(message, /GEMINIRON_DSH_BIN/);
});

test("omitted executor resolves dsh and missing dsh fails strictly", () => {
  const dir = tmp();
  const project = path.join(dir, "project");
  const emptyPath = path.join(dir, "empty-path");
  fs.mkdirSync(project, { recursive: true });
  fs.mkdirSync(emptyPath, { recursive: true });
  try {
    const manager = new JobManager(path.join(dir, "state"), {
      env: {
        PATH: emptyPath,
        HOME: dir,
        GEMINIRON_DSH_BIN: path.join(dir, "missing-dsh"),
      },
      pluginRoot: path.join(dir, "plugin"),
    });
    assert.throws(
      () => manager.dispatchTask({ prompt: "fix", cwd: project }),
      /DeepSeek Harness|`dsh` CLI was not found/,
    );
    assert.deepEqual(fs.readdirSync(manager.jobsDir), []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
