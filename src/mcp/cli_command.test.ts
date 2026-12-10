import { test } from "vitest";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { spawnSync } from "node:child_process";
import * as dsh from "../jobs/dsh";
import * as git_ops from "../jobs/git_ops";
import * as jobs from "../jobs/jobs";
import * as server from "./server";
import { sleepCommand } from "../../tests/helpers/fakeCli";
import {
  cleanup,
  initRepo,
  tmp,
} from "../../tests/helpers/serverHarness";
// Unit coverage for executor CLI command construction and cwd validation.
//
// `buildCliCommand`/`buildDshCommand` are pure builders: they must quote
// arguments, honor stdin/session/patch/worktree modes, and reject protected cwd
// roots before anything is spawned.



test("validate cwd blocks protected roots", () => {
  assert.throws(() => jobs.validateCwd("/"), /sensitive|root|refus/i);
  assert.throws(() => jobs.validateCwd(os.homedir()), /sensitive|root|refus/i);
});

test("infer mode defaults", () => {
  assert.equal(jobs.inferMode("explorer", null), "read_only");
  assert.equal(jobs.inferMode("reviewer", null), "read_only");
  assert.equal(jobs.inferMode("implementer", null), "workspace_write");
  assert.equal(jobs.inferMode("explorer", "workspace_write"), "workspace_write");
});

test("build cli command claude and codex", () => {
  const dir = tmp();
  try {
    const lastMsg = path.join(dir, "last.md");
    const [cCmd, cStdin] = jobs.buildCliCommand(
      "claude",
      "-leading dash prompt",
      dir,
      "read_only",
      lastMsg,
      "claude-sonnet",
      "sess-123",
      true,
      null,
      { PATH: "", GEMINIRON_DISABLE_PATH_FALLBACKS: "1" },
    );
    assert.equal(cStdin, null);
    assert.ok(cCmd.includes("stream-json"));
    assert.ok(cCmd.includes("--verbose"));
    assert.notEqual(cCmd[cCmd.indexOf("--output-format") + 1], "json");
    assert.ok(!cCmd.includes("--restricted"));
    assert.ok(cCmd.includes("--resume"));
    assert.ok(cCmd.includes("sess-123"));
    assert.ok(cCmd.includes("--model"));
    assert.ok(cCmd.includes("--permission-mode"));
    assert.ok(cCmd.includes("--tools"));
    assert.equal(cCmd[cCmd.indexOf("--tools") + 1], "Read,Glob,Grep");
    assert.equal(cCmd[cCmd.indexOf("--allowedTools") + 1], "Read,Glob,Grep");
    assert.equal(
      cCmd[cCmd.indexOf("--disallowedTools") + 1],
      "Edit,Write,MultiEdit,NotebookEdit,Bash,WebFetch,WebSearch",
    );
    assert.ok(cCmd.some((arg) => arg.startsWith("Task:\n-")));

    const [cwCmd] = jobs.buildCliCommand(
      "claude",
      "edit",
      dir,
      "workspace_write",
      lastMsg,
      null,
      null,
      true,
      null,
      { PATH: "", GEMINIRON_DISABLE_PATH_FALLBACKS: "1" },
    );
    assert.ok(cwCmd.includes("acceptEdits"));
    assert.ok(cwCmd.includes("--allowedTools"));
    assert.ok(cwCmd.includes("--disallowedTools"));

    const [xCmd, xStdin] = jobs.buildCliCommand(
      "codex",
      "fix bug",
      dir,
      "workspace_write",
      lastMsg,
      null,
      null,
      false,
      null,
      { PATH: "", GEMINIRON_DISABLE_PATH_FALLBACKS: "1" },
    );
    assert.equal(xStdin, "fix bug");
    assert.deepEqual(xCmd.slice(0, 4), ["codex", "-a", "never", "exec"]);
    assert.ok(xCmd.includes("workspace-write"));
    assert.ok(xCmd.includes("--skip-git-repo-check"));
    assert.equal(xCmd[xCmd.length - 1], "-");

    const [xrCmd, xrStdin] = jobs.buildCliCommand(
      "codex",
      "follow up",
      dir,
      "workspace_write",
      lastMsg,
      null,
      "thread-999",
      true,
      null,
      { PATH: "", GEMINIRON_DISABLE_PATH_FALLBACKS: "1" },
    );
    assert.equal(xrStdin, "follow up");
    assert.deepEqual(xrCmd.slice(0, 6), ["codex", "-a", "never", "exec", "resume", "thread-999"]);
    assert.ok(!xrCmd.includes("-C"));
  } finally {
    cleanup(dir);
  }
});

test("executor builders use the resolved executable path", () => {
  const dir = tmp();
  try {
    const binDir = path.join(dir, "bin");
    fs.mkdirSync(binDir, { recursive: true });
    for (const name of ["claude", "codex"]) {
      const executable = path.join(binDir, name);
      fs.writeFileSync(executable, "#!/bin/sh\nexit 0\n", { mode: 0o755 });
      fs.chmodSync(executable, 0o755);
    }
    const env = { PATH: binDir, HOME: dir, GEMINIRON_DISABLE_PATH_FALLBACKS: "1" };
    const lastMsg = path.join(dir, "last.md");
    const [claudeCmd] = jobs.buildCliCommand(
      "claude",
      "hello",
      dir,
      "workspace_write",
      lastMsg,
      null,
      null,
      true,
      null,
      env,
    );
    assert.equal(claudeCmd[0], path.join(binDir, "claude"));
    const [codexCmd] = jobs.buildCliCommand(
      "codex",
      "hello",
      dir,
      "workspace_write",
      lastMsg,
      null,
      null,
      true,
      null,
      env,
    );
    assert.equal(codexCmd[0], path.join(binDir, "codex"));
  } finally {
    cleanup(dir);
  }
});

test("build dsh cli command modes, stdin, session, patches, and worktree", () => {
  const dir = tmp();
  const repo = initRepo(dir, "dsh-repo");
  const subdir = path.join(repo, "sub");
  fs.mkdirSync(subdir, { recursive: true });
  fs.writeFileSync(path.join(subdir, "app.txt"), "sub\n", "utf8");
  assert.equal(spawnSync("git", ["add", "sub"], { cwd: repo, encoding: "utf8" }).status, 0);
  assert.equal(
    spawnSync("git", ["commit", "-m", "sub"], { cwd: repo, encoding: "utf8" }).status,
    0,
  );
  const worktreeParent = tmp("geminiron-dsh-wt-");
  const worktreePath = path.join(worktreeParent, "wt");
  let created: ReturnType<typeof git_ops.createWorktree> | null = null;
  try {
    const bin = path.join(dir, "fake-dsh");
    fs.writeFileSync(bin, "#!/bin/sh\nexit 0\n", { mode: 0o755 });
    fs.chmodSync(bin, 0o755);
    const lastMsg = path.join(dir, "job", "last_message.md");
    fs.mkdirSync(path.dirname(lastMsg), { recursive: true });
    const env = {
      ...process.env,
      GEMINIRON_DSH_BIN: bin,
      GEMINIRON_DSH_PROFILE: "headless",
      GEMINIRON_DSH_PATCH: "/tmp/user-patch.yml",
    } as Record<string, string | undefined>;

    const [readCmd, readStdin] = jobs.buildCliCommand(
      "dsh",
      "-read prompt",
      repo,
      "read_only",
      lastMsg,
      null,
      null,
      true,
      null,
      env,
    );
    assert.equal(readStdin, "-read prompt");
    assert.equal(readCmd[0], bin);
    assert.deepEqual(readCmd.slice(1, 3), ["--profile", "headless"]);
    assert.equal(readCmd[readCmd.indexOf("--permission-mode") + 1], "read-only");
    assert.equal(readCmd[readCmd.indexOf("--approval-policy") + 1], "never");
    assert.ok(readCmd.includes("--json"));
    assert.equal(readCmd[readCmd.length - 1], "-");
    assert.ok(!readCmd.includes("--add-dir"));

    const [writeCmd, writeStdin] = jobs.buildCliCommand(
      "dsh",
      "edit",
      repo,
      "workspace_write",
      lastMsg,
      "magpie::deepseek-v4.1-flash",
      "session-123",
      true,
      null,
      env,
    );
    assert.equal(writeStdin, "edit");
    assert.equal(writeCmd[3], "--patch");
    const modelPatch = writeCmd[4];
    assert.equal(modelPatch, path.join(path.dirname(lastMsg), "dsh-model-patch.yml"));
    const patchText = fs.readFileSync(modelPatch, "utf8");
    assert.match(patchText, /provider: "magpie"/);
    assert.match(patchText, /model: "deepseek-v4\.1-flash"/);
    assert.ok(writeCmd.includes("/tmp/user-patch.yml"));
    assert.equal(writeCmd[writeCmd.indexOf("--permission-mode") + 1], "workspace-write");
    assert.equal(writeCmd[writeCmd.indexOf("--session-id") + 1], "session-123");

    const [plainModelCmd] = jobs.buildCliCommand(
      "dsh",
      "edit",
      repo,
      "read_only",
      path.join(dir, "job2", "last_message.md"),
      "deepseek-v4.1-flash",
      null,
      true,
      null,
      { ...env, GEMINIRON_DSH_PATCH: "" },
    );
    const plainPatch = fs.readFileSync(plainModelCmd[4], "utf8");
    assert.match(plainPatch, /model: "deepseek-v4\.1-flash"/);
    assert.ok(!plainPatch.includes("provider:"));

    created = git_ops.createWorktree(subdir, worktreePath, `geminiron/dsh-${Date.now()}`);
    const [wtCmd] = jobs.buildCliCommand(
      "dsh",
      "edit",
      created.effective_cwd,
      "workspace_write",
      lastMsg,
      null,
      null,
      true,
      created.worktree_root,
      { ...env, GEMINIRON_DSH_PATCH: "" },
    );
    const common = dsh.resolveGitCommonDir(created.effective_cwd);
    assert.ok(common);
    const addDirs: string[] = [];
    for (let index = 0; index < wtCmd.length; index += 1) {
      if (wtCmd[index] === "--add-dir") {
        addDirs.push(wtCmd[index + 1]);
      }
    }
    assert.ok(addDirs.includes(fs.realpathSync(common as string)));
    assert.ok(addDirs.includes(fs.realpathSync(created.worktree_root)));
  } finally {
    if (created) {
      git_ops.removeWorktree(created.repo_root, created.worktree_root, created.branch);
    }
    cleanup(dir, worktreeParent);
  }
});

test("dsh model patch preserves a bare model provider", () => {
  const patch = dsh.buildDshModelPatch("deepseek-v4.1-flash");
  assert.ok(patch);
  assert.match(patch, /^- id: agent-default-model/m);
  assert.match(patch, /  config:/);
  assert.match(patch, /    model: "deepseek-v4\.1-flash"/);
  assert.ok(!patch.includes("provider"));
});

test("dsh model patch quotes provider and model safely", () => {
  const patch = dsh.buildDshModelPatch('magpie::deepseek-"quoted"');
  assert.ok(patch);
  assert.match(patch, /provider: "magpie"/);
  assert.match(patch, /model: "deepseek-\\"quoted\\""/);
});

test("dispatch_task schema defaults to dsh and requires explicit provenance", () => {
  const tool = server.TOOL_DEFINITIONS.find((item) => item.name === "dispatch_task");
  assert.ok(tool);
  const schema = tool.inputSchema;
  assert.deepEqual(schema.properties.executor.enum, ["dsh", "claude", "codex"]);
  assert.equal(schema.properties.executor.default, "dsh");
  assert.deepEqual(schema.required, ["prompt", "cwd", "conversation_id"]);
  assert.match(tool.description, /DeepSeek Harness/);
  assert.match(tool.description, /Claude Code/);
  assert.match(tool.description, /Codex CLI/);
});
