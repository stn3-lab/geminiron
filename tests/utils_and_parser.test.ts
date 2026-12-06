// Wave 1 coverage for utils, git_ops, and stream_parser.
//
// Ports the pure stream_parser/model/orb tests from tests/test_server.py and
// exercises git worktree create/apply/cleanup against a real temp repository.

import { test } from "node:test";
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
} from "../src/shared/utils";
import {
  applyWorktreeToRepo,
  createWorktree,
  getDiffSummary,
  invalidateDiffCache,
  removeWorktree,
} from "../src/jobs/git_ops";
import { classifyDshEvents, scanDshResult } from "../src/jobs/dsh";
import { inferOutcomeFromLog } from "../src/telemetry/outcome";
import {
  MODEL_SCAN_BYTES,
  extractModel,
  modelProvider,
  normalizeModelName,
  orbState,
  orbStatusText,
  parseStdout,
  parseText,
  summarizeActivity,
  unwrapCommand,
  vendor,
} from "../src/telemetry/stream_parser";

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

test("git_ops creates a worktree with subdirectory offset and cleans it up", () => {
  const repo = initRepo();
  const worktreeParent = tmpDir("geminiron-wt-");
  const worktreePath = path.join(worktreeParent, "wt");
  const branch = `geminiron/test-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  let repoRoot: string | null = null;
  try {
    const created = createWorktree(path.join(repo, "sub"), worktreePath, branch);
    repoRoot = created.repo_root;
    assert.equal(created.branch, branch);
    assert.equal(created.repo_root, safeRealpath(repo));
    assert.equal(created.effective_cwd, safeRealpath(path.join(worktreePath, "sub")));
    assert.equal(created.source_had_uncommitted_changes, false);
    assert.ok(fs.existsSync(path.join(worktreePath, "sub", "inner.txt")));

    const removed = removeWorktree(created.repo_root, created.worktree_root, branch);
    assert.equal(removed.cleaned, true);
    assert.equal(fs.existsSync(worktreePath), false);
  } finally {
    if (repoRoot) {
      spawnSync("git", ["worktree", "prune"], { cwd: repoRoot });
    }
    cleanup(repo, worktreeParent);
  }
});

test("git_ops applies worktree changes (including untracked) back to the repo", () => {
  const repo = initRepo();
  const worktreeParent = tmpDir("geminiron-wt-");
  const worktreePath = path.join(worktreeParent, "wt");
  const branch = `geminiron/test-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  let created: ReturnType<typeof createWorktree> | null = null;
  try {
    created = createWorktree(repo, worktreePath, branch);
    fs.appendFileSync(path.join(worktreePath, "a.txt"), "two\n");
    fs.writeFileSync(path.join(worktreePath, "new.txt"), "brand new\n", "utf8");

    const summary = getDiffSummary(worktreePath, true);
    assert.equal(summary.is_git_repo, true);
    assert.equal(summary.changed_files_total, 2);
    assert.equal(summary.diff_truncated, false);
    assert.ok(summary.diff?.includes("+two"));

    const applied = applyWorktreeToRepo(worktreePath, repo);
    assert.equal(applied.applied, true);
    assert.equal(fs.readFileSync(path.join(repo, "a.txt"), "utf8"), "one\ntwo\n");
    assert.equal(fs.readFileSync(path.join(repo, "new.txt"), "utf8"), "brand new\n");
    assert.ok(applied.changed_files?.some((line) => line.includes("a.txt")));
    assert.ok(applied.changed_files?.some((line) => line.includes("new.txt")));
  } finally {
    if (created) {
      removeWorktree(created.repo_root, created.worktree_root, branch);
    }
    cleanup(repo, worktreeParent);
  }
});

test("getDiffSummary reports non-repos", () => {
  const dir = tmpDir();
  try {
    assert.deepEqual(getDiffSummary(dir), { is_git_repo: false, changed_files: [], diff_stat: "" });
  } finally {
    cleanup(dir);
  }
});

// ---------------------------------------------------------------------------
// stream_parser
// ---------------------------------------------------------------------------

test("iso timestamps and tool use target labels", () => {
  const raw = jsonl(
    {
      type: "system",
      subtype: "init",
      session_id: "timed-1",
      timestamp: "2026-11-25T05:07:10Z",
      model: "sonnet",
    },
    {
      type: "assistant",
      timestamp: "2026-11-25T05:07:11.500Z",
      message: {
        content: [
          { type: "tool_use", id: "bash-1", name: "Bash", input: { command: "/bin/zsh -lc 'pytest -q'" } },
          { type: "tool_use", id: "read-1", name: "Read", input: { file_path: "server/jobs.py" } },
          { type: "tool_use", id: "grep-1", name: "Grep", input: { pattern: "dispatch_task" } },
        ],
      },
    },
  );
  const snapshot = parseText(raw);
  const systemStep = snapshot.steps[0];
  const toolSteps = snapshot.steps.filter((step) => step.kind === "tool_use");
  const [bashStep, readStep, grepStep] = toolSteps;

  assert.equal(systemStep.timestamp, 1795583230);
  assert.equal(bashStep.timestamp, 1795583231.5);
  assert.equal(bashStep.label, "Tool: Bash (pytest -q)");
  assert.ok(!bashStep.label.includes("/bin/zsh -lc"));
  assert.equal(readStep.label, "Tool: Read (server/jobs.py)");
  assert.equal(grepStep.label, "Tool: Grep (dispatch_task)");
});

test("claude stream json steps and tool status", () => {
  const raw = jsonl(
    { type: "system", subtype: "init", session_id: "claude-1", model: "sonnet" },
    {
      type: "assistant",
      message: {
        content: [
          { type: "thinking", thinking: "Need to inspect files" },
          { type: "tool_use", id: "tool-1", name: "Read", input: { file_path: "/tmp/a.py" } },
          { type: "tool_use", id: "tool-2", name: "Bash", input: { command: "false" } },
          { type: "text", text: "Checking now" },
        ],
      },
    },
    {
      type: "user",
      message: {
        content: [
          { type: "tool_result", tool_use_id: "tool-1", content: "file contents" },
          { type: "tool_result", tool_use_id: "tool-2", content: "command failed", is_error: true },
        ],
      },
    },
    { type: "result", subtype: "success", session_id: "claude-1", result: "All done." },
  );
  const snapshot = parseText(raw);

  assert.equal(snapshot.session_id, "claude-1");
  assert.equal(snapshot.last_event, "result");
  assert.equal(snapshot.last_text, "All done.");
  assert.equal(snapshot.is_error, false);
  const kinds = snapshot.steps.map((step) => step.kind);
  assert.ok(kinds.includes("thinking"));
  assert.ok(kinds.includes("tool_use"));
  assert.ok(kinds.includes("result"));
  const tools = snapshot.steps.filter((step) => step.kind === "tool_use");
  assert.equal(tools[0].status, "completed");
  assert.equal(tools[1].status, "failed");
  assert.ok(tools[0].detail.includes("file contents"));
  assert.equal(snapshot.steps_total, snapshot.steps.length);
  assert.ok(snapshot.steps.every((step) => step.detail.length <= 240));
});

test("claude error result and single json fallback", () => {
  const failed = parseText(
    jsonl(
      { type: "system", subtype: "init", session_id: "err-1" },
      { type: "result", subtype: "error_during_execution", error: "boom", is_error: true },
    ),
  );
  assert.equal(failed.is_error, true);
  assert.equal(failed.steps[failed.steps.length - 1].status, "failed");

  const legacy = parseText(JSON.stringify({ session_id: "legacy-1", result: "Legacy JSON summary" }));
  assert.equal(legacy.session_id, "legacy-1");
  assert.equal(legacy.last_text, "Legacy JSON summary");
});

test("codex jsonl dedupes items and unwraps commands", () => {
  const raw = jsonl(
    { type: "thread.started", thread_id: "thread-1" },
    { type: "turn.started" },
    { type: "item.started", item: { id: "r1", type: "reasoning", text: "inspecting" } },
    { type: "item.completed", item: { id: "r1", type: "reasoning", text: "inspecting" } },
    {
      type: "item.started",
      item: { id: "c1", type: "command_execution", command: "/bin/zsh -lc 'pytest -q'", status: "in_progress" },
    },
    {
      type: "item.completed",
      item: {
        id: "c1",
        type: "command_execution",
        command: "/bin/zsh -lc 'pytest -q'",
        status: "completed",
        exit_code: 0,
      },
    },
    {
      type: "item.started",
      item: { id: "f1", type: "file_change", changes: [{ path: "a.py", kind: "update" }] },
    },
    {
      type: "item.completed",
      item: { id: "f1", type: "file_change", changes: [{ path: "a.py", kind: "update" }] },
    },
    {
      type: "item.started",
      item: { id: "m1", type: "mcp_tool_call", server: "ctx", tool: "search", arguments: { q: "x" } },
    },
    {
      type: "item.completed",
      item: { id: "m1", type: "mcp_tool_call", server: "ctx", tool: "search", arguments: { q: "x" } },
    },
    { type: "item.completed", item: { id: "a1", type: "agent_message", text: "Finished." } },
    { type: "turn.completed" },
  );
  const snapshot = parseText(raw);
  assert.equal(snapshot.session_id, "thread-1");
  assert.equal(snapshot.last_event, "turn.completed");
  assert.equal(snapshot.last_text, "Finished.");
  assert.equal(snapshot.is_error, false);

  const kinds = snapshot.steps.map((step) => step.kind);
  assert.equal(kinds.filter((kind) => kind === "reasoning").length, 1);
  assert.equal(kinds.filter((kind) => kind === "command_execution").length, 1);
  assert.equal(kinds.filter((kind) => kind === "file_change").length, 1);
  assert.equal(kinds.filter((kind) => kind === "mcp_tool_call").length, 1);
  const command = snapshot.steps.find((step) => step.kind === "command_execution");
  assert.equal(command?.status, "completed");
  assert.ok(command?.detail.startsWith("pytest -q"));
  assert.ok(!command?.detail.includes("/bin/zsh -lc"));
  assert.equal(snapshot.current_step, "Turn completed");
});

test("dsh jsonl tracks session, status, tools, text, and final", () => {
  const raw = jsonl(
    { type: "session", sessionId: "session-123", cwd: "/tmp/project" },
    { type: "status", phase: "turn_start", turn: 1 },
    { type: "status", phase: "step_start", turn: 1, step: 1 },
    { type: "thinking", text: "Inspecting the repository" },
    { type: "tool_call", callId: "call-1", tool: "bash", input: { command: "pytest -q" } },
    { type: "tool_result", callId: "call-1", status: "completed", result: "2 passed\n" },
    { type: "tool_call", callId: "call-2", tool: "bash", input: { command: "false" } },
    { type: "tool_result", callId: "call-2", status: "completed", result: "[exit code: 1]\n" },
    { type: "text", text: "Implemented the fix." },
    { type: "status", phase: "step_end", turn: 1, step: 1, usage: { inputTokens: 57, outputTokens: 56, totalTokens: 6001, cacheReadTokens: 5888 } },
    { type: "status", phase: "turn_end", turn: 1, reason: { kind: "completed" } },
    { type: "final", sessionId: "session-123", reason: { kind: "completed" }, text: "Implemented the fix." },
  );
  const snapshot = parseText(raw);

  assert.equal(snapshot.session_id, "session-123");
  assert.equal(snapshot.last_event, "final");
  assert.equal(snapshot.last_text, "Implemented the fix.");
  assert.equal(snapshot.is_error, false);
  const tools = snapshot.steps.filter((step) => step.kind === "tool_use");
  assert.equal(tools.length, 2);
  assert.equal(tools[0].status, "completed");
  assert.equal(tools[1].status, "failed");
  assert.ok(tools[0].detail.includes("2 passed"));
  assert.ok(snapshot.steps.some((step) => step.kind === "thinking"));
  assert.ok(snapshot.steps.some((step) => step.kind === "text"));
  assert.ok(snapshot.steps.some((step) => step.kind === "result"));
});

test("dsh failed final reason and error status set is_error", () => {
  const failedFinal = parseText(
    jsonl(
      { type: "session", sessionId: "session-fail", cwd: "/tmp/project" },
      { type: "status", phase: "turn_end", turn: 1, reason: { kind: "error" } },
      { type: "final", sessionId: "session-fail", reason: { kind: "error" }, text: "Failed." },
    ),
  );
  assert.equal(failedFinal.is_error, true);
  assert.equal(failedFinal.steps[failedFinal.steps.length - 1].status, "failed");

  const failedTool = parseText(
    jsonl(
      { type: "tool_call", callId: "c-err", tool: "shell", input: { command: "npm test" } },
      { type: "tool_result", callId: "c-err", status: "failed", isError: true, result: "boom" },
    ),
  );
  assert.equal(failedTool.steps.find((step) => step.kind === "tool_use")?.status, "failed");

  const failedBySecondaryFlag = parseText(
    jsonl(
      { type: "tool_call", callId: "c-flag", tool: "shell", input: { command: "npm test" } },
      {
        type: "tool_result",
        callId: "c-flag",
        status: "completed",
        isError: false,
        is_error: true,
        result: "boom",
      },
    ),
  );
  assert.equal(
    failedBySecondaryFlag.steps.find((step) => step.kind === "tool_use")?.status,
    "failed",
  );
});

test("classifyDshEvents separates semantic failures from recovered tool errors", () => {
  const recovered = classifyDshEvents([
    { type: "session", sessionId: "rec" },
    { type: "tool_call", callId: "c1", tool: "bash", input: { command: "npm test" } },
    { type: "tool_result", callId: "c1", status: "completed", result: "[exit code: 1]\n" },
    { type: "text", text: "Fixed it." },
    { type: "status", phase: "turn_end", reason: { kind: "completed" } },
    { type: "final", reason: { kind: "completed" }, text: "Fixed it." },
  ]);
  assert.equal(recovered.failed, false);
  assert.equal(recovered.failureReason, null);
  assert.equal(recovered.summary, "Fixed it.");

  const failedFinal = classifyDshEvents([
    { type: "session", sessionId: "bad" },
    { type: "status", phase: "turn_end", reason: { kind: "completed" } },
    { type: "final", reason: { kind: "error" }, text: "Boom" },
  ]);
  assert.equal(failedFinal.failed, true);
  assert.match(String(failedFinal.failureReason), /final:error/);

  const denied = classifyDshEvents([
    { type: "session", sessionId: "denied" },
    { type: "tool_result", callId: "r", status: "completed", result: "AUTO_REVIEW_DENIED: policy" },
    { type: "final", reason: { kind: "completed" }, text: "done?" },
  ]);
  assert.equal(denied.failed, true);
  assert.equal(denied.failureReason, "AUTO_REVIEW_DENIED");

  // The marker inside ordinary output (tests/source dumps) is not a verdict.
  const markerInOutput = classifyDshEvents([
    { type: "session", sessionId: "marker" },
    {
      type: "tool_result",
      callId: "tests",
      status: "completed",
      result: "$ npm test\nassert AUTO_REVIEW_DENIED appears in a fixture\n42 tests passed",
    },
    { type: "final", reason: { kind: "completed" }, text: "green" },
  ]);
  assert.equal(markerInOutput.failed, false);
  assert.equal(markerInOutput.failureReason, null);

  // Structured review verdicts still fail.
  const structuredDenied = classifyDshEvents([
    { type: "tool_result", callId: "r", review: { decision: "denied" }, result: "rejected" },
    { type: "final", reason: { kind: "completed" }, text: "done" },
  ]);
  assert.equal(structuredDenied.failed, true);
  assert.equal(structuredDenied.failureReason, "AUTO_REVIEW_DENIED");
  const statusDenied = classifyDshEvents([
    { type: "tool_result", callId: "r", status: "denied", result: "rejected" },
  ]);
  assert.equal(statusDenied.failed, true);
  assert.equal(statusDenied.failureReason, "AUTO_REVIEW_DENIED");

  // A failed terminal final followed by a clean one must not be reset.
  const sticky = classifyDshEvents([
    { type: "final", reason: { kind: "error" }, text: "first" },
    { type: "final", reason: { kind: "completed" }, text: "second" },
  ]);
  assert.equal(sticky.failed, true);
});

test("scanDshResult reads bounded head and tail on multi-MB logs", () => {
  const dir = tmpDir();
  try {
    const target = path.join(dir, "stdout.log");
    const sessionLine = JSON.stringify({ type: "session", sessionId: "session-big" });
    const padding = Array.from({ length: 4000 }, (_, index) =>
      JSON.stringify({ type: "thinking", text: `pad-${index}-${"x".repeat(900)}` }),
    ).join("\n");
    const tailLines = jsonl(
      { type: "tool_call", callId: "c1", tool: "bash", input: { command: "npm test" } },
      { type: "tool_result", callId: "c1", status: "completed", result: "[exit code: 1]" },
      { type: "status", phase: "turn_end", reason: { kind: "error" } },
      { type: "final", reason: { kind: "error" }, text: "final failure text" },
    );
    fs.writeFileSync(target, `${sessionLine}\n${padding}\n${tailLines}\n`, "utf8");
    assert.ok(fs.statSync(target).size > 3 * 1024 * 1024);

    const result = scanDshResult(target);
    assert.equal(result.sessionId, "session-big");
    assert.equal(result.summary, "final failure text");
    assert.equal(result.failed, true);
    assert.match(String(result.failureReason), /final:error/);
  } finally {
    cleanup(dir);
  }
});

test("inferOutcomeFromLog applies dsh semantic failure rules", () => {
  const dir = tmpDir();
  try {
    const log = path.join(dir, "stdout.log");
    fs.writeFileSync(
      log,
      `${jsonl(
        { type: "session", sessionId: "orphan" },
        { type: "final", reason: { kind: "error" }, text: "orphan failed" },
      )}\n`,
      "utf8",
    );
    assert.deepEqual(inferOutcomeFromLog(dir, "dsh"), { status: "failed", exitCode: 1 });
    assert.equal(
      fs.readFileSync(path.join(dir, "last_message.md"), "utf8"),
      "orphan failed",
    );

    fs.writeFileSync(
      log,
      `${jsonl(
        { type: "tool_result", callId: "c", status: "completed", result: "[exit code: 1]" },
        { type: "final", reason: { kind: "completed" }, text: "orphan ok" },
      )}\n`,
      "utf8",
    );
    fs.rmSync(path.join(dir, "last_message.md"), { force: true });
    assert.deepEqual(inferOutcomeFromLog(dir, "dsh"), { status: "completed", exitCode: 0 });
  } finally {
    cleanup(dir);
  }
});

test("invalidateDiffCache refreshes a diff cached while a job was running", () => {
  const repo = initRepo();
  try {
    const primed = getDiffSummary(repo, false, 250, 60_000);
    assert.deepEqual(primed.changed_file_stats ?? [], []);
    fs.writeFileSync(path.join(repo, "a.txt"), "one\ntwo\n", "utf8");
    const stale = getDiffSummary(repo, false, 250, 60_000);
    assert.deepEqual(stale.changed_file_stats ?? [], []);

    invalidateDiffCache(repo);
    const fresh = getDiffSummary(repo, false, 250, 60_000);
    assert.equal(fresh.changed_file_stats?.[0]?.path, "a.txt");
    assert.equal(fresh.changed_file_stats?.[0]?.additions, 1);
  } finally {
    cleanup(repo);
  }
});

test("codex failures and bounded steps", () => {
  const events: Dict[] = [{ type: "thread.started", thread_id: "thread-err" }];
  for (let index = 0; index < 60; index += 1) {
    events.push({ type: "item.completed", item: { id: `r${index}`, type: "reasoning", text: "x".repeat(400) } });
  }
  events.push({
    type: "item.completed",
    item: {
      id: "cmd-fail",
      type: "command_execution",
      command: "/bin/zsh -lc 'false'",
      status: "completed",
      exit_code: 1,
    },
  });
  events.push({ type: "turn.failed", error: { message: "crashed" } });

  const snapshot = parseText(jsonl(...events));
  assert.equal(snapshot.steps.length, 40);
  assert.ok(snapshot.steps_total > 40);
  assert.equal(snapshot.is_error, true);
  assert.equal(snapshot.steps[snapshot.steps.length - 1].status, "failed");
  assert.ok(snapshot.steps.every((step) => step.detail.length <= 240));
  const failedCommand = snapshot.steps.find((step) => step.kind === "command_execution");
  assert.equal(failedCommand?.status, "failed");
});

test("summarize activity maps stages labels and progress", () => {
  const systemStep = { kind: "system", label: "Session initialized", status: "completed" };
  const thinkingStep = { kind: "thinking", label: "Thinking", status: "completed" };
  const readStep = { kind: "tool_use", label: "Tool: Read (server/jobs.py)", status: "in_progress" };
  const verifyStep = {
    kind: "tool_use",
    label: "Tool: Bash (python3 -m pytest -q)",
    detail: "pytest -q",
    status: "in_progress",
  };
  const workStep = { kind: "file_change", label: "File change", detail: "update server/jobs.py" };

  assert.deepEqual(summarizeActivity("running", []), {
    stage: "preparing",
    activity_label: "准备环境中…",
    stage_progress: 1,
  });
  assert.deepEqual(summarizeActivity("running", [systemStep]), {
    stage: "preparing",
    activity_label: "准备环境中…",
    stage_progress: 1,
  });
  assert.deepEqual(summarizeActivity("running", [systemStep, thinkingStep]), {
    stage: "thinking",
    activity_label: "梳理方案与代码…",
    stage_progress: 2,
  });
  assert.deepEqual(summarizeActivity("running", [systemStep, readStep]), {
    stage: "thinking",
    activity_label: "梳理方案与代码…",
    stage_progress: 2,
  });
  assert.deepEqual(summarizeActivity("running", [systemStep, workStep]), {
    stage: "working",
    activity_label: "编写实现中…",
    stage_progress: 2,
  });
  assert.deepEqual(summarizeActivity("running", [systemStep, verifyStep]), {
    stage: "verifying",
    activity_label: "验证检查中…",
    stage_progress: 3,
  });
  assert.deepEqual(summarizeActivity("completed", [systemStep, workStep]), {
    stage: "done",
    activity_label: "已完成",
    stage_progress: 4,
  });
  assert.deepEqual(summarizeActivity("failed", [systemStep, readStep]), {
    stage: "blocked",
    activity_label: "遇到阻塞",
    stage_progress: 2,
  });
  assert.deepEqual(summarizeActivity("timed_out", [systemStep, verifyStep]), {
    stage: "blocked",
    activity_label: "执行超时",
    stage_progress: 3,
  });
  assert.deepEqual(summarizeActivity("canceled", []), {
    stage: "blocked",
    activity_label: "已取消",
    stage_progress: 1,
  });
  assert.deepEqual(summarizeActivity("interrupted", [workStep]), {
    stage: "blocked",
    activity_label: "已中断",
    stage_progress: 2,
  });
});

test("normalize model name strips prefix and suffix", () => {
  assert.equal(normalizeModelName("auto/deepseek-v4.1-flash[1m]"), "deepseek-v4.1-flash");
  assert.equal(normalizeModelName("group/claude-sonnet[1M]"), "claude-sonnet");
  assert.equal(normalizeModelName("claude-opus-4"), "claude-opus-4");
  assert.equal(normalizeModelName(null), null);
  assert.equal(normalizeModelName("   "), null);
});

test("extract model prefers init and reads bounded prefix", () => {
  const dir = tmpDir();
  try {
    const stdout = path.join(dir, "stdout.log");
    fs.writeFileSync(
      stdout,
      jsonl(
        { type: "system", subtype: "init", model: "auto/deepseek-v4.1-flash[1m]" },
        { type: "assistant", message: { model: "group/claude-x[1M]", content: [] } },
      ),
    );
    assert.equal(extractModel(stdout, "claude"), "deepseek-v4.1-flash");

    const assistantOnly = path.join(dir, "assistant.log");
    fs.writeFileSync(assistantOnly, jsonl({ type: "assistant", message: { model: "group/gpt-5-codex[1M]" } }));
    assert.equal(extractModel(assistantOnly, "codex"), "gpt-5-codex");

    const late = path.join(dir, "late.log");
    fs.writeFileSync(
      late,
      "x".repeat(MODEL_SCAN_BYTES + 10) + "\n" + JSON.stringify({ type: "system", subtype: "init", model: "late-model" }),
    );
    assert.equal(extractModel(late, "claude"), null);
  } finally {
    cleanup(dir);
  }
});

test("vendor and model provider", () => {
  assert.equal(vendor("claude"), "anthropic");
  assert.equal(vendor("codex"), "openai");
  assert.equal(vendor("dsh"), "deepseek");
  assert.equal(vendor("deepseek"), "deepseek");
  assert.equal(vendor("agy"), "google");
  assert.equal(vendor("gemini"), "google");
  assert.equal(vendor("other-cli"), "other");

  assert.equal(modelProvider("deepseek-v4.1-flash", "anthropic"), "deepseek");
  assert.equal(modelProvider("deepseek-v4.1-flash", vendor("dsh")), "deepseek");
  assert.equal(modelProvider("claude-opus-4", "anthropic"), "anthropic");
  assert.equal(modelProvider("gpt-5-codex", "openai"), "openai");
  assert.equal(modelProvider("o3-mini", "openai"), "openai");
  assert.equal(modelProvider("gemini-2.5-pro", "google"), "google");
  assert.equal(modelProvider(null, "other"), "other");
});

test("extract model tolerates dsh event shapes without crashing", () => {
  const dir = tmpDir();
  try {
    const stdout = path.join(dir, "stdout.log");
    fs.writeFileSync(
      stdout,
      jsonl(
        { type: "session", sessionId: "session-model", cwd: "/tmp/project" },
        { type: "status", phase: "turn_start", turn: 1, model: "auto/deepseek-v4.1-flash[1m]" },
        {
          type: "tool_call",
          callId: "call",
          tool: "bash",
          input: { command: "echo hi" },
        },
        {
          type: "tool_result",
          callId: "call",
          status: "completed",
          result: "hi",
        },
      ),
    );
    assert.equal(extractModel(stdout, "dsh"), "deepseek-v4.1-flash");
  } finally {
    cleanup(dir);
  }
});

test("orb state transitions", () => {
  assert.equal(orbState("queued"), "queued");
  assert.equal(orbState("pending"), "queued");
  assert.equal(orbState("starting"), "queued");
  assert.equal(orbState("running", { idleState: "warn" }), "slow_warn");
  assert.equal(orbState("running", { idleState: "stalled" }), "stalled");
  assert.equal(orbState("running", { stage: "thinking" }), "thinking");
  assert.equal(orbState("running", { phase: "explore" }), "thinking");
  assert.equal(orbState("running", { role: "explorer" }), "thinking");
  assert.equal(orbState("running", { phase: "verify" }), "verifying");
  assert.equal(orbState("running", { role: "reviewer" }), "verifying");
  assert.equal(orbState("running", { role: "tester" }), "verifying");
  assert.equal(orbState("running", { role: "implementer" }), "executing");
  assert.equal(orbState("completed"), "completed");
  for (const terminal of ["failed", "timed_out", "interrupted", "canceled"]) {
    assert.equal(orbState(terminal), "failed");
  }
});

test("orb status text", () => {
  assert.equal(orbStatusText("queued"), "Queued");
  assert.equal(orbStatusText("thinking"), "Reasoning...");
  assert.equal(orbStatusText("thinking", { stage: "searching" }), "Searching...");
  assert.equal(orbStatusText("executing"), "Editing...");
  assert.equal(orbStatusText("verifying"), "Verifying...");
  assert.equal(orbStatusText("slow_warn", { idleSec: 240 }), "Slow · 4m");
  assert.equal(orbStatusText("stalled", { idleSec: 960 }), "Stalled · 16m");
  assert.equal(orbStatusText("completed"), "Done");
  assert.equal(orbStatusText("failed", { status: "timed_out" }), "Timed Out");
  assert.equal(orbStatusText("failed", { status: "canceled" }), "Canceled");
  assert.equal(orbStatusText("failed", { status: "failed" }), "Failed");
});

test("unwrapCommand strips the shell wrapper", () => {
  assert.equal(unwrapCommand("/bin/zsh -lc 'pytest -q'"), "pytest -q");
  assert.equal(unwrapCommand("/usr/bin/bash -lc \"echo hi\""), "echo hi");
  assert.equal(unwrapCommand("plain command"), "plain command");
});

test("parseStdout memoizes by (size, mtime) and survives appends", () => {
  const dir = tmpDir();
  try {
    const log = path.join(dir, "stdout.log");
    fs.writeFileSync(log, jsonl({ type: "system", subtype: "init", session_id: "s1" }), "utf8");

    const first = parseStdout(log, "claude");
    assert.equal(first.session_id, "s1");
    // Mutating the returned copy must not corrupt what the cache hands out.
    first.steps.push({ index: 999 } as never);

    const second = parseStdout(log, "claude");
    assert.equal(second.session_id, "s1");
    assert.ok(second.steps.every((step) => step.index !== 999));

    fs.appendFileSync(
      log,
      "\n" + JSON.stringify({ type: "result", subtype: "success", session_id: "s1", result: "Done." }),
      "utf8",
    );
    const third = parseStdout(log, "claude");
    assert.equal(third.last_text, "Done.");
  } finally {
    cleanup(dir);
  }
});

test("getDiffSummary honours its cache TTL", () => {
  const dir = tmpDir();
  try {
    const repo = path.join(dir, "repo");
    fs.mkdirSync(repo);
    git(repo, ["init", "-q"]);
    git(repo, ["config", "user.email", "t@example.com"]);
    git(repo, ["config", "user.name", "t"]);
    fs.writeFileSync(path.join(repo, "a.txt"), "one\n");
    git(repo, ["add", "."]);
    git(repo, ["commit", "-qm", "init"]);

    const cached = getDiffSummary(repo, false, 250, 60_000);
    assert.equal(cached.changed_files_total, 0);

    fs.writeFileSync(path.join(repo, "a.txt"), "two\n");
    const stillCached = getDiffSummary(repo, false, 250, 60_000);
    assert.equal(stillCached.changed_files_total, 0);

    const fresh = getDiffSummary(repo, false, 250, 0);
    assert.equal(fresh.changed_files_total, 1);
    assert.ok(fresh.changed_files[0].includes("a.txt"));
  } finally {
    cleanup(dir);
  }
});
