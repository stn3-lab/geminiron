import { test } from "vitest";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import {
  atomicWriteJson,
  fileStatSig,
  formatCommaInt,
  formatLocalIso,
  isPidAlive,
  parseIsoTimestamp,
  roundHalfEven,
  safeRealpath,
  shlexSplit,
  withFileLock,
  __testReclaimStaleLock,
} from "./utils";
import {
  probeEnvironmentCapabilities,
  probeEnvironmentCapabilitiesAsync,
} from "../jobs/capabilities";
import {
  attentionForJobs,
  buildCockpitState,
  lifecycleFor,
} from "../cockpit/cockpit_bridge";
import {
  ContextMonitor,
  sessionUsageFromSteps,
} from "../cockpit/context_monitor";
import { dismissAttention } from "../wake/attention";
import { JobManager } from "../jobs/jobs";
import { MCPServer } from "../mcp/server";
import {
  DEFAULT_UNIFIED_SETTINGS,
  readConfig,
  readUnifiedSettings,
  setDefaultExecutor,
  updateUnifiedSettings,
} from "./settings";
// Unit coverage for the shared helpers in `src/shared/utils.ts`.
//
// Covers banker's rounding, ISO formatting/parsing, realpath resolution, shell
// splitting, atomic writes, comma grouping, and file/process stat helpers.



type Dict = Record<string, any>;

function jsonl(...events: Dict[]): string {
  return events.map((event) => JSON.stringify(event)).join("\n");
}

function tmpDir(prefix = "geminiron-util-"): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function cleanup(...dirs: string[]): void {
  for (const dir of dirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function git(cwd: string, args: string[]): string {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" });
  assert.equal(result.status, 0, `git ${args.join(" ")} failed: ${result.stderr}`);
  return (result.stdout ?? "").trim();
}

function initRepo(): string {
  const repo = tmpDir("geminiron-git-");
  git(repo, ["init", "-q"]);
  git(repo, ["config", "user.email", "tests@geminiron.local"]);
  git(repo, ["config", "user.name", "GeminIron Tests"]);
  fs.writeFileSync(path.join(repo, "a.txt"), "one\n", "utf8");
  fs.mkdirSync(path.join(repo, "sub"), { recursive: true });
  fs.writeFileSync(path.join(repo, "sub", "inner.txt"), "inner\n", "utf8");
  git(repo, ["add", "-A"]);
  git(repo, ["commit", "-q", "-m", "init"]);
  return repo;
}

// ---------------------------------------------------------------------------
// utils
// ---------------------------------------------------------------------------

test("roundHalfEven matches Python banker's rounding", () => {
  assert.equal(roundHalfEven(0.5), 0);
  assert.equal(roundHalfEven(1.5), 2);
  assert.equal(roundHalfEven(2.5), 2);
  assert.equal(roundHalfEven(3.5), 4);
  assert.equal(roundHalfEven(-0.5), 0);
  assert.equal(roundHalfEven(-1.5), -2);
  assert.equal(roundHalfEven(-2.5), -2);
  assert.equal(roundHalfEven(1500 / 1725, 4), 0.8696);
  assert.equal(roundHalfEven(0.125, 2), 0.12);
});

test("formatLocalIso emits second-precision local ISO", () => {
  const date = new Date(2026, 10, 28, 14, 3, 5, 999);
  const formatted = formatLocalIso(date);
  assert.match(formatted, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/);
  assert.equal(formatted, "2026-11-28T14:03:05" + formatted.slice(-6));
  const reparsed = Date.parse(formatted);
  assert.equal(reparsed, new Date(2026, 10, 28, 14, 3, 5, 0).getTime());
});

test("parseIsoTimestamp handles Z and numeric offsets", () => {
  assert.equal(parseIsoTimestamp("2026-11-25T05:07:10Z"), 1795583230);
  assert.equal(parseIsoTimestamp("2026-11-25T13:07:10+08:00"), 1795583230);
  assert.equal(parseIsoTimestamp("2026-11-25T05:07:11.500Z"), 1795583231.5);
  assert.equal(parseIsoTimestamp("not a timestamp"), null);
});

test("safeRealpath resolves symlinks and missing leaves", () => {
  const base = tmpDir();
  try {
    const target = path.join(base, "real");
    fs.mkdirSync(target);
    const link = path.join(base, "link");
    fs.symlinkSync(target, link, "dir");
    const resolved = safeRealpath(path.join(link, "missing", "leaf.txt"));
    const realTarget = fs.realpathSync(target);
    assert.equal(resolved, path.join(realTarget, "missing", "leaf.txt"));
  } finally {
    cleanup(base);
  }
});

test("shlexSplit handles quotes, escapes, and unclosed quotes", () => {
  assert.deepEqual(shlexSplit("a b  c"), ["a", "b", "c"]);
  assert.deepEqual(shlexSplit("'hello world' \"x y\""), ["hello world", "x y"]);
  assert.deepEqual(shlexSplit("a\\ b"), ["a b"]);
  assert.deepEqual(shlexSplit("foo 'bar baz'"), ["foo", "bar baz"]);
  assert.deepEqual(shlexSplit('a "b\\"c"'), ['a', 'b"c']);
  assert.deepEqual(shlexSplit(""), []);
  assert.throws(() => shlexSplit("'unclosed"));
  assert.throws(() => shlexSplit("trailing\\"));
});

test("atomicWriteJson writes atomically without leftover temp files", () => {
  const dir = tmpDir();
  try {
    const filePath = path.join(dir, "state.json");
    atomicWriteJson(filePath, { a: 1, b: [2, 3] });
    assert.deepEqual(JSON.parse(fs.readFileSync(filePath, "utf8")), { a: 1, b: [2, 3] });
    assert.deepEqual(fs.readdirSync(dir), ["state.json"]);
  } finally {
    cleanup(dir);
  }
});

test("formatCommaInt matches Python comma grouping", () => {
  assert.equal(formatCommaInt(0), "0");
  assert.equal(formatCommaInt(999), "999");
  assert.equal(formatCommaInt(1000), "1,000");
  assert.equal(formatCommaInt(1234567), "1,234,567");
  assert.equal(formatCommaInt(-1234), "-1,234");
});

test("fileStatSig and isPidAlive reflect filesystem/process state", () => {
  const dir = tmpDir();
  try {
    const filePath = path.join(dir, "sig.txt");
    fs.writeFileSync(filePath, "hello", "utf8");
    const sig = fileStatSig(filePath);
    assert.ok(sig);
    assert.equal(sig?.size, 5);
    assert.equal(typeof sig?.mtimeNs, "bigint");
    assert.equal(fileStatSig(path.join(dir, "missing.txt")), null);
  } finally {
    cleanup(dir);
  }
  assert.equal(isPidAlive(process.pid), true);
  assert.equal(isPidAlive(-1), false);
});

// ---------------------------------------------------------------------------
// git_ops
// ---------------------------------------------------------------------------

(() => {
type Dict = Record<string, any>;

const NOW_MS = new Date(2026, 4, 1, 12, 0, 0).getTime();
const NOW_SEC = NOW_MS / 1000;

function tmp(prefix = "geminiron-phase2-"): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function cleanup(...dirs: string[]): void {
  for (const dir of dirs) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
}

interface Fixture {
  base: string;
  antigravity: string;
  plugins: string;
  state: string;
  project: string;
  manager: JobManager;
  monitor: ContextMonitor;
}

function setup(env: Record<string, string | undefined> = {}): Fixture {
  const base = tmp();
  const antigravity = path.join(base, "antigravity");
  const plugins = path.join(base, "plugins");
  const state = path.join(base, "state");
  const project = path.join(base, "project");
  for (const dir of [
    path.join(antigravity, "brain"),
    path.join(antigravity, "mcp"),
    path.join(antigravity, "builtin", "skills"),
    plugins,
    path.join(state, "jobs"),
    project,
  ]) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const manager = new JobManager(state, {
    pluginRoot: plugins,
    now: () => NOW_SEC,
    env,
  });
  const monitor = new ContextMonitor({
    antigravityDir: antigravity,
    pluginsDir: plugins,
    stateDir: state,
    clock: () => new Date(NOW_MS),
  });
  return { base, antigravity, plugins, state, project, manager, monitor };
}

function writeTranscript(fixture: Fixture, conversationId: string, steps: Dict[]): void {
  const target = path.join(
    fixture.antigravity,
    "brain",
    conversationId,
    ".system_generated",
    "logs",
    "transcript.jsonl",
  );
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, `${steps.map((step) => JSON.stringify(step)).join("\n")}\n`, "utf8");
}

function plannerStep(
  index: number,
  createdMs: number,
  input: number,
  cached: number,
  output: number,
): Dict {
  return {
    step_index: index,
    source: "MODEL",
    type: "PLANNER_RESPONSE",
    created_at: new Date(createdMs).toISOString(),
    model: "gemini-4-hydrogen-tiered-high",
    input_tokens: input,
    cache_read_tokens: cached,
    output_tokens: output,
    content: "Worked.",
  };
}

function seedJob(fixture: Fixture, meta: Dict): Dict {
  const jobId = String(meta.job_id);
  const jobDir = path.join(fixture.manager.jobsDir, jobId);
  fs.mkdirSync(jobDir, { recursive: true });
  const stdoutPath = path.join(jobDir, "stdout.log");
  const stderrPath = path.join(jobDir, "stderr.log");
  const lastMsgPath = path.join(jobDir, "last_message.md");
  fs.writeFileSync(stdoutPath, "", "utf8");
  fs.writeFileSync(stderrPath, "", "utf8");
  fs.writeFileSync(lastMsgPath, String(meta.summary ?? ""), "utf8");
  const full: Dict = {
    executor: "codex",
    role: "implementer",
    mode: "workspace_write",
    status: "completed",
    created_at: NOW_SEC - 30,
    finished_at: NOW_SEC - 5,
    exit_code: 0,
    effective_cwd: fixture.project,
    project_root: fixture.project,
    project_name: path.basename(fixture.project),
    batch_id: "batch-phase2",
    stdout_path: stdoutPath,
    stderr_path: stderrPath,
    last_msg_path: lastMsgPath,
    ...meta,
  };
  fixture.manager._save_meta(full);
  return full;
}

function makeExecutable(target: string, version = "1.2.3"): void {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, `#!/bin/sh\necho "${version}"\n`, { mode: 0o755 });
  fs.chmodSync(target, 0o755);
}

// ---------------------------------------------------------------------------
// Unified settings
// ---------------------------------------------------------------------------

test("M5 atomic writes create missing dirs and locks recover stale writers", () => {
  const base = tmp();
  try {
    const nested = path.join(base, "missing", "nested", "config.json");
    atomicWriteJson(nested, { ok: true });
    assert.deepEqual(JSON.parse(fs.readFileSync(nested, "utf8")), { ok: true });
    assert.equal(
      fs.readdirSync(path.dirname(nested)).some((name) => name.endsWith(".tmp")),
      false,
    );

    // A crashed writer must not deadlock later updates forever.
    const lock = `${nested}.lock`;
    fs.writeFileSync(lock, "stale\n", "utf8");
    const old = new Date(Date.now() - 60_000);
    fs.utimesSync(lock, old, old);
    const value = withFileLock(nested, () => {
      const current = JSON.parse(fs.readFileSync(nested, "utf8"));
      current.locked = true;
      atomicWriteJson(nested, current);
      return current.locked;
    });
    assert.equal(value, true);
    assert.equal(fs.existsSync(lock), false);
    assert.deepEqual(JSON.parse(fs.readFileSync(nested, "utf8")), {
      ok: true,
      locked: true,
    });
  } finally {
    cleanup(base);
  }
});

test("an empty stale lock is reclaimed instead of deadlocking writers", () => {
  const base = tmp();
  try {
    const target = path.join(base, "state.json");
    const lock = `${target}.lock`;
    fs.writeFileSync(lock, "", "utf8");
    const old = new Date(Date.now() - 60_000);
    fs.utimesSync(lock, old, old);
    const started = Date.now();
    const value = withFileLock(target, () => 42);
    assert.equal(value, 42);
    assert.ok(Date.now() - started < 5_000, "reclaim must not wait for the deadline");
    assert.equal(fs.existsSync(lock), false);
    assert.equal(fs.existsSync(`${lock}.reclaim`), false);
  } finally {
    cleanup(base);
  }
});

test("a second reclaimer cannot unlink a freshly acquired live lock", () => {
  const base = tmp();
  try {
    const target = path.join(base, "state.json");
    const lock = `${target}.lock`;
    // Waiter B observed this stale empty file...
    fs.writeFileSync(lock, "", "utf8");
    const old = new Date(Date.now() - 60_000);
    fs.utimesSync(lock, old, old);
    const observed = fs.statSync(lock);
    // ...but waiter A already reclaimed it and acquired a fresh live lock.
    fs.unlinkSync(lock);
    fs.writeFileSync(lock, `${process.pid}:fresh-owner\n`, "utf8");
    assert.equal(__testReclaimStaleLock(lock, observed), false);
    assert.ok(fs.existsSync(lock), "the fresh live lock must survive");
    assert.match(fs.readFileSync(lock, "utf8"), /^\d+:fresh-owner/);
    assert.equal(fs.existsSync(`${lock}.reclaim`), false);
  } finally {
    cleanup(base);
  }
});

test("the file lock never unlinks a lock reclaimed by another owner", () => {
  const base = tmp();
  try {
    const target = path.join(base, "state.json");
    const lock = `${target}.lock`;
    withFileLock(target, () => {
      // Simulate a stale-lock reclaimer: another writer now owns the path.
      fs.writeFileSync(lock, "other-owner\n999\n", "utf8");
    });
    assert.ok(fs.existsSync(lock), "a foreign lock must survive our release");
    assert.match(fs.readFileSync(lock, "utf8"), /^other-owner/);
  } finally {
    cleanup(base);
  }
});

test("M1 dismiss_attention accepts an explicit polled conversation that differs from the hook binding", async () => {
  const fixture = setup();
  try {
    seedJob(fixture, {
      job_id: "polled-dismiss",
      batch_id: "batch-polled",
      status: "failed",
      loop_health: "tripped",
      timeout_reason: "loop_guard",
      created_at: NOW_SEC - 20,
      finished_at: NOW_SEC - 10,
    });
    fs.writeFileSync(
      fixture.manager.conversationBindingPath,
      JSON.stringify({ conversation_id: "hook-binding-conv", at: NOW_SEC }),
      "utf8",
    );
    const server = new MCPServer(fixture.manager, fixture.monitor);
    const result = await server.callTool("app_job_action", {
      action: "dismiss_attention",
      job_id: "polled-dismiss",
      node_id: "polled-dismiss",
      conversation_id: "polled-conv",
      scope: "project",
      project_root: fixture.project,
      batch_id: "batch-polled",
    });
    assert.equal(result._content.ok, true);
    assert.equal(result._structured.attention_open_count, 0);
    assert.equal(result._structured.lifecycle, "idle");
    const stored = JSON.parse(
      fs.readFileSync(path.join(fixture.state, "attention_dismissed.json"), "utf8"),
    );
    const records = Object.values(stored.items) as Dict[];
    assert.equal(records[0]?.conversation_id, "polled-conv");
    assert.equal(records[0]?.node_id, "polled-dismiss");
  } finally {
    cleanup(fixture.base);
  }
});
})();
