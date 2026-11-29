// Focused tests for portable executor discovery and missing-CLI dispatch errors.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import {
  findExecutable,
  probeEnvironmentCapabilities,
} from "../src/capabilities";
import {
  JobManager,
  missingExecutorMessage,
} from "../src/jobs";

function tmp(prefix = "geminiron-capabilities-"): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function makeExecutable(filePath: string): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, "#!/bin/sh\nexit 0\n", { mode: 0o755 });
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
  const cache = new Map<string, { at: number; value: { claude: boolean; codex: boolean; agentapi: boolean } }>();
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
    assert.deepEqual(first, { claude: true, codex: false, agentapi: true });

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
