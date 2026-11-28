// Port of tests/test_branding.py adapted for the pure TypeScript/Node runtime.
//
// Verifies manifests, MCP/stdio commands, bundle imports, publish end-to-end,
// legacy env fallbacks, and that no Python runtime remains.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { spawnSync } from "node:child_process";

import * as context_monitor from "../src/context_monitor";
import * as jobs from "../src/jobs";
import * as server from "../src/server";
import { evaluateHook } from "../src/hook_guard";
import { PACKAGE_ID } from "../src/constants";

type Dict = Record<string, any>;

const PLUGIN_DIR = path.resolve(".");

function loadJson(name: string): Dict {
  return JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, name), "utf8"));
}

function tmp(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "geminiron-brand-"));
}

function withEnv<T>(values: Record<string, string | undefined>, fn: () => T): T {
  const saved: Record<string, string | undefined> = {};
  for (const key of Object.keys(values)) {
    saved[key] = process.env[key];
    if (values[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = values[key];
    }
  }
  try {
    return fn();
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
}

function walkFiles(root: string): string[] {
  const files: string[] = [];
  const stack = [root];
  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (entry.isFile()) {
        files.push(full);
      }
    }
  }
  return files;
}

// ---------------------------------------------------------------------------
// Manifests
// ---------------------------------------------------------------------------

test("plugin manifest", () => {
  const manifest = loadJson("plugin.json");
  assert.equal(manifest.name, "geminiron");
  assert.match(manifest.name, /^[a-z0-9-]+$/);
  assert.equal(manifest.displayName, "GeminIron");
  assert.equal(manifest.version, "0.2.0");
  assert.equal(manifest.logo, "assets/logo.svg");
  assert.ok(manifest.description.includes(PACKAGE_ID));
  assert.equal(manifest.suggestedPrompts.length, 3);
  assert.ok(manifest.suggestedPrompts.every((prompt: string) => prompt.includes("GeminIron")));
  assert.ok(manifest.suggestedPrompts.some((prompt: string) => prompt.includes("Agent Flow")));
  assert.ok(!JSON.stringify(manifest).includes("open_context_monitor"));
  assert.ok(
    !manifest.suggestedPrompts.some((prompt: string) => /Context & Usage monitor/i.test(prompt)),
  );
});

test("logo is standalone svg", () => {
  const logo = path.join(PLUGIN_DIR, "assets", "logo.svg");
  assert.ok(fs.statSync(logo).isFile());
  const text = fs.readFileSync(logo, "utf8");
  assert.ok(text.includes("<svg"));
  assert.ok(text.includes('viewBox="0 0 128 128"'));
  assert.ok(text.includes('xmlns="http://www.w3.org/2000/svg"'));
  assert.doesNotMatch(text, /<rect[^>]*fill="#(?:fff|000|ffffff|000000)"/);
  assert.ok(!text.includes("<image"));
  assert.ok(!text.replace('xmlns="http://www.w3.org/2000/svg"', "").includes("http://"));
});

test("mcp config server key and node command", () => {
  const config = loadJson("mcp_config.json");
  assert.deepEqual(Object.keys(config.mcpServers), ["geminiron_bridge"]);
  const bridge = config.mcpServers.geminiron_bridge;
  assert.equal(bridge.command, "node");
  assert.deepEqual(bridge.args, ["${PLUGIN_ROOT}/dist/server.mjs"]);
  assert.ok(!("env" in bridge));
});

test("hooks use geminiron node guard", () => {
  const hooks = loadJson("hooks.json");
  assert.deepEqual(Object.keys(hooks), ["geminiron-agy-guard"]);
  const guard = hooks["geminiron-agy-guard"];
  assert.equal(guard.enabled, true);
  const command = guard.PreToolUse[0].hooks[0].command;
  assert.equal(command, "node ./dist/hook-guard.mjs");
  assert.ok(!command.includes(".py"));
  // AGY rejects the whole hooks file when a handler is malformed ("command
  // hook must specify 'command'"), which silently disables PreToolUse too.
  // Stop handlers are a flat list, not PreToolUse's matcher/hooks grouping.
  assert.equal(guard.Stop.length, 1);
  assert.equal(guard.Stop[0].type, "command");
  assert.equal(guard.Stop[0].command, "node ./dist/hook-guard.mjs");
  assert.equal(guard.Stop[0].hooks, undefined);
});

test("ui package manifest and lock", () => {
  const pkg = loadJson("ui/package.json");
  const lock = loadJson("ui/package-lock.json");
  assert.equal(pkg.name, PACKAGE_ID);
  assert.ok(pkg.description.includes(PACKAGE_ID));
  assert.equal(lock.name, PACKAGE_ID);
  assert.equal(lock.packages[""].name, PACKAGE_ID);
  assert.equal(lock.packages[""].version, pkg.version);
});

test("package brand exports", () => {
  const pkg = loadJson("package.json");
  assert.equal(pkg.name, PACKAGE_ID);
  assert.ok(pkg.description.includes(PACKAGE_ID));
  assert.equal(pkg.version, "0.2.0");
  assert.ok(/^>=18/.test(pkg.engines.node));
  const uiPkg = loadJson("ui/package.json");
  assert.equal(uiPkg.name, PACKAGE_ID);
});

// ---------------------------------------------------------------------------
// Server branding
// ---------------------------------------------------------------------------

test("server name and uris", () => {
  assert.equal(server.SERVER_NAME, "geminiron");
  assert.equal(server.SERVER_VERSION, "0.2.0");
  assert.equal(server.DASHBOARD_URI, "ui://geminiron/dashboard.html");
  assert.equal(server.SIDE_PANEL_URI, "ui://geminiron/side-panel.html");
  assert.ok(!("CONTEXT_MONITOR_URI" in server));
  assert.ok(!("CONTEXT_MONITOR_META" in server));
});

test("single unified side panel title", () => {
  assert.equal(
    server.SIDE_PANEL_META["com.google.antigravity/ui"].entrypoints[0].title,
    "Agent Flow",
  );
  assert.equal(server.SIDE_PANEL_META["com.google.antigravity/ui"].entrypoints.length, 1);
  assert.equal(server.SIDE_PANEL_META["com.google.antigravity/ui"].entrypoints[0].type, "aux_pane");
});

test("resources list uses geminiron uris", async () => {
  const stateDir = tmp();
  try {
    const srv = new server.MCPServer(new jobs.JobManager(stateDir));
    const resp = await srv.handleRequest({ jsonrpc: "2.0", id: 1, method: "resources/list" });
    assert.ok(resp !== null);
    const uris = new Set(resp.result.resources.map((resource: Dict) => resource.uri));
    assert.deepEqual(
      uris,
      new Set([server.DASHBOARD_URI, server.SIDE_PANEL_URI]),
    );
    assert.ok([...uris].every((uri) => String(uri).startsWith("ui://geminiron/")));
  } finally {
    fs.rmSync(stateDir, { recursive: true, force: true });
  }
});

test("built bundle has no legacy branding and no external imports", () => {
  const bundle = path.join(PLUGIN_DIR, "dist", "ui", "dashboard.html");
  assert.ok(fs.statSync(bundle).isFile());
  const text = fs.readFileSync(bundle, "utf8");
  assert.doesNotMatch(text, /local[ _-]?executors/i);
  assert.ok(text.includes("GeminIron"));
  assert.ok(!/<script\b[^>]*\bsrc\s*=\s*["']?https?:\/\//i.test(text));
  assert.ok(!/<link\b[^>]*\bhref\s*=\s*["']?https?:\/\//i.test(text));
});

test("dist mjs bundles contain zero non-node imports", () => {
  const dist = path.join(PLUGIN_DIR, "dist");
  const files = fs.readdirSync(dist).filter((name) => name.endsWith(".mjs")).sort();
  assert.deepEqual(files, ["hook-guard.mjs", "server.mjs", "wait-jobs.mjs"]);
  for (const name of files) {
    const filePath = path.join(dist, name);
    const text = fs.readFileSync(filePath, "utf8");
    const specifiers: string[] = [];
    for (const match of text.matchAll(/(?:^|[;\s])(?:import|export)\s+(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']/g)) {
      specifiers.push(match[1]);
    }
    for (const match of text.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)) {
      specifiers.push(match[1]);
    }
    for (const specifier of specifiers) {
      assert.match(specifier, /^node:/, `${name} imports non-builtin ${specifier}`);
    }
    const requires = [...text.matchAll(/\brequire\(\s*["']([^"']+)["']\s*\)/g)].map(
      (match) => match[1],
    );
    for (const specifier of requires) {
      assert.match(specifier, /^node:/, `${name} requires non-builtin ${specifier}`);
    }
  }
});

test("no python runtime source remains", () => {
  assert.equal(fs.existsSync(path.join(PLUGIN_DIR, "server")), false);
  assert.equal(fs.existsSync(path.join(PLUGIN_DIR, "scripts", "hook-guard.py")), false);
  const pytest = fs.readdirSync(path.join(PLUGIN_DIR, "tests")).filter((name) => name.endsWith(".py"));
  assert.deepEqual(pytest, []);
});

// ---------------------------------------------------------------------------
// Legacy env fallbacks
// ---------------------------------------------------------------------------

test("state dir legacy override", () => {
  const dir = tmp();
  try {
    withEnv(
      { PLUGIN_DATA: "${PLUGIN_DATA}", GEMINIRON_STATE_DIR: "", LOCAL_EXECUTORS_STATE_DIR: dir },
      () => assert.equal(server.resolveStateDir(), fs.realpathSync(dir)),
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("primary env wins over legacy", () => {
  const primary = tmp();
  const legacy = tmp();
  try {
    withEnv(
      { PLUGIN_DATA: "${PLUGIN_DATA}", GEMINIRON_STATE_DIR: primary, LOCAL_EXECUTORS_STATE_DIR: legacy },
      () => assert.equal(server.resolveStateDir(), fs.realpathSync(primary)),
    );
  } finally {
    fs.rmSync(primary, { recursive: true, force: true });
    fs.rmSync(legacy, { recursive: true, force: true });
  }
});

test("dashboard html legacy override", () => {
  const dir = tmp();
  try {
    const bundle = path.join(dir, "legacy.html");
    fs.writeFileSync(bundle, "<html><head></head><body>legacy bundle</body></html>", "utf8");
    withEnv(
      { GEMINIRON_DASHBOARD_HTML: "", LOCAL_EXECUTORS_DASHBOARD_HTML: bundle },
      () => {
        const html = server.loadDashboardHtml("inline");
        assert.ok(html.includes("legacy bundle"));
        assert.ok(html.includes('content="inline"'));
      },
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("granularity legacy fallback", () => {
  const stateDir = tmp();
  const pluginDir = tmp();
  try {
    assert.equal(
      jobs.getDelegationGranularity(stateDir, {
        pluginRoot: pluginDir,
        env: { GEMINIRON_GRANULARITY: "", LOCAL_EXECUTORS_GRANULARITY: "fine" },
      }),
      "fine",
    );
    assert.equal(
      jobs.getDelegationGranularity(stateDir, {
        pluginRoot: pluginDir,
        env: { GEMINIRON_GRANULARITY: "coarse", LOCAL_EXECUTORS_GRANULARITY: "fine" },
      }),
      "coarse",
    );
  } finally {
    fs.rmSync(stateDir, { recursive: true, force: true });
    fs.rmSync(pluginDir, { recursive: true, force: true });
  }
});

test("worktree branch prefix", () => {
  const source = fs.readFileSync(path.join(PLUGIN_DIR, "src", "jobs.ts"), "utf8");
  assert.match(source, /`geminiron\/\$\{jobId\}`/);
  assert.ok(!source.includes("local-exec/${jobId}"));
});

test("dispatch advertises no wait command", async () => {
  const dir = tmp();
  try {
    const pluginRoot = path.join(dir, "plugin");
    const projectDir = path.join(dir, "project");
    fs.mkdirSync(pluginRoot, { recursive: true });
    fs.mkdirSync(projectDir, { recursive: true });
    const manager = new jobs.JobManager(path.join(dir, "state"), {
      pluginRoot,
      buildCliCommand: () => [[process.execPath, "-e", ""], null],
    });
    assert.ok(fs.statSync(path.join(PLUGIN_DIR, "dist", "wait-jobs.mjs")).isFile());
    assert.equal(manager.stateDir, fs.realpathSync(path.join(dir, "state")));
    const dispatched = manager.dispatchTask({
      executor: "codex",
      prompt: "wait command",
      cwd: projectDir,
    });
    assert.equal(dispatched.end_your_turn, true);
    assert.equal(dispatched.wait_command, undefined);
    await manager.waitOrPoll([dispatched.job_id], 5);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// State dir init
// ---------------------------------------------------------------------------

test("ensure state dir writes package id", () => {
  const dir = tmp();
  try {
    const target = path.join(dir, "state");
    jobs.ensureStateDir(target);
    assert.equal(fs.readFileSync(path.join(target, ".package-id"), "utf8").trim(), PACKAGE_ID);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("context monitor default state dir", () => {
  withEnv(
    { PLUGIN_DATA: "", GEMINIRON_STATE_DIR: "", LOCAL_EXECUTORS_STATE_DIR: "" },
    () => {
      const fresh = new context_monitor.ContextMonitor({
        antigravityDir: "/tmp/agy-brand-test",
        pluginsDir: "/tmp/agy-brand-plugins",
      });
      assert.equal(fresh.stateDir, "/tmp/agy-brand-test/plugin_data/geminiron");
      assert.equal(
        (fresh as any)._legacyStateDir,
        "/tmp/agy-brand-test/plugin_data/local-executors",
      );
    },
  );
});

test("context monitor env fallbacks", () => {
  const dir = tmp();
  try {
    const legacy = path.join(dir, "legacy");
    withEnv(
      { PLUGIN_DATA: "", GEMINIRON_STATE_DIR: "", LOCAL_EXECUTORS_STATE_DIR: legacy },
      () => {
        const monitor = new context_monitor.ContextMonitor({
          antigravityDir: path.join(dir, "agy"),
          pluginsDir: path.join(dir, "plugins"),
        });
        assert.equal(monitor.stateDir, legacy);
        assert.equal((monitor as any)._legacyStateDir, null);
      },
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

function seedLegacyJob(root: string, jobId: string, tokens: number, created = 1_700_000_000): void {
  const jobDir = path.join(root, "jobs", jobId);
  fs.mkdirSync(jobDir, { recursive: true });
  fs.writeFileSync(
    path.join(jobDir, "meta.json"),
    JSON.stringify({
      job_id: jobId,
      executor: "codex",
      role: "implementer",
      mode: "workspace_write",
      status: "completed",
      created_at: created,
      finished_at: created + 100,
      exit_code: 0,
      session_id: `s-${jobId}`,
      telemetry: { total_tokens: tokens, input_tokens: tokens },
    }),
    "utf8",
  );
}

test("legacy jobs merged only for default state dir", () => {
  const dir = tmp();
  try {
    const agy = path.join(dir, "antigravity");
    const plugins = path.join(dir, "plugins");
    const primary = path.join(agy, "plugin_data", "geminiron");
    const legacy = path.join(agy, "plugin_data", "local-executors");
    fs.mkdirSync(path.join(primary, "jobs"), { recursive: true });
    fs.mkdirSync(path.join(legacy, "jobs"), { recursive: true });
    seedLegacyJob(primary, "new-job", 1000);
    seedLegacyJob(legacy, "old-job", 2000);
    seedLegacyJob(legacy, "new-job", 999_999);
    withEnv(
      { PLUGIN_DATA: "", GEMINIRON_STATE_DIR: "", LOCAL_EXECUTORS_STATE_DIR: "" },
      () => {
        const monitor = new context_monitor.ContextMonitor({
          antigravityDir: agy,
          pluginsDir: plugins,
          stateDir: primary,
        });
        const seen = Object.fromEntries(
          (monitor as any)._scanJobs().map((job: Dict) => [job.job_id, job]),
        );
        assert.deepEqual(new Set(Object.keys(seen)), new Set(["new-job", "old-job"]));
        assert.equal(seen["new-job"].telemetry.total_tokens, 1000);
      },
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("explicit state dir stays isolated", () => {
  const dir = tmp();
  try {
    const agy = path.join(dir, "antigravity");
    const plugins = path.join(dir, "plugins");
    const legacy = path.join(agy, "plugin_data", "local-executors");
    seedLegacyJob(legacy, "old-job", 1, 1);
    const explicit = path.join(dir, "custom-state");
    fs.mkdirSync(path.join(explicit, "jobs"), { recursive: true });
    const monitor = new context_monitor.ContextMonitor({
      antigravityDir: agy,
      pluginsDir: plugins,
      stateDir: explicit,
    });
    assert.equal((monitor as any)._legacyStateDir, null);
    assert.deepEqual((monitor as any)._scanJobs(), []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// Publish script (end to end into a temp plugin dir)
// ---------------------------------------------------------------------------

test("publish script syncs lean runtime and node server works", () => {
  const dir = tmp();
  const target = path.join(dir, "plugin");
  const home = path.join(dir, "home");
  const pluginData = path.join(home, ".gemini", "antigravity", "plugin_data", "geminiron");
  try {
    const result = spawnSync(
      path.join(PLUGIN_DIR, "scripts", "publish.sh"),
      ["--skip-tests", target],
      {
        cwd: PLUGIN_DIR,
        encoding: "utf8",
        env: {
          ...process.env,
          GEMINIRON_PLUGIN_DIR: target,
          HOME: home,
          ANTIGRAVITY_CSRF_TOKEN: "",
        },
        timeout: 120000,
      },
    );
    assert.equal(result.status, 0, `publish failed:\n${result.stdout}\n${result.stderr}`);
    const widget = path.join(target, "dist", "ui", "cockpit-widget.js");
    assert.ok(fs.statSync(widget).size > 0, "publish must ship the cockpit widget");
    assert.ok(
      fs.readFileSync(widget, "utf8").includes("geminiron-cockpit"),
      "published widget must register the cockpit element",
    );
    const files = walkFiles(target).map((file) => path.relative(target, file)).sort();
    assert.deepEqual(
      files,
      [
        "README.md",
        "assets/geminiron-reveal.gif",
        "assets/geminiron-reveal.mp4",
        "assets/logo.svg",
        "dist/hook-guard.mjs",
        "dist/server.mjs",
        "dist/ui/cockpit-widget.js",
        "dist/ui/dashboard.html",
        "dist/wait-jobs.mjs",
        "hooks.json",
        "mcp_config.json",
        "plugin.json",
        "rules/AGENTS.md",
        "skills/delegate-and-review/SKILL.md",
        "skills/self-improve/SKILL.md",
        "skills/swarm-offload/SKILL.md",
      ].sort(),
    );
    assert.equal(files.some((name) => name.endsWith(".py")), false);
    assert.equal(files.some((name) => name.startsWith("server/")), false);
    assert.equal(files.some((name) => name.startsWith("src/")), false);
    assert.equal(files.some((name) => name.startsWith("tests/")), false);
    assert.equal(files.some((name) => name.startsWith("scripts/")), false);
    assert.equal(files.includes("package.json"), false);
    assert.equal(files.includes("tsconfig.json"), false);
    assert.equal(files.some((name) => name.endsWith(".package-id")), false);

    // .package-id lives in the state dir, not the plugin payload.
    assert.equal(
      fs.readFileSync(path.join(pluginData, ".package-id"), "utf8").trim(),
      PACKAGE_ID,
    );

    const serverPath = path.join(target, "dist", "server.mjs");
    const smoke = spawnSync(
      process.execPath,
      ["--input-type=module", "-e", `
        import { spawn } from "node:child_process";
        const child = spawn(process.execPath, [${JSON.stringify(serverPath)}], {
          env: { ...process.env, PLUGIN_DATA: ${JSON.stringify(path.join(pluginData, "smoke"))} },
          stdio: ["pipe", "pipe", "pipe"],
        });
        let out = "";
        child.stdout.on("data", (chunk) => { out += chunk; });
        child.stdin.end(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) + "\\n");
        child.on("exit", (code) => {
          if (code !== 0) process.exit(code ?? 1);
          const parsed = JSON.parse(out.trim());
          process.stdout.write(String(parsed.result.tools.length));
        });
      `],
      { encoding: "utf8", timeout: 30000 },
    );
    assert.equal(smoke.status, 0, smoke.stderr);
    assert.equal(smoke.stdout.trim(), "11");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("publish migrates legacy state copy-only", () => {
  const dir = tmp();
  const target = path.join(dir, "plugin");
  const home = path.join(dir, "home");
  const legacyState = path.join(home, ".gemini", "antigravity", "plugin_data", "local-executors");
  const stateDir = path.join(home, ".gemini", "antigravity", "plugin_data", "geminiron");
  try {
    fs.mkdirSync(path.join(legacyState, "jobs", "old-job"), { recursive: true });
    fs.writeFileSync(path.join(legacyState, "jobs", "old-job", "meta.json"), "{\"job_id\":\"old-job\"}\n");
    fs.writeFileSync(path.join(legacyState, "active_context.json"), "{\"project_root\":\"/x\"}\n");
    const result = spawnSync(path.join(PLUGIN_DIR, "scripts", "publish.sh"), ["--skip-tests", target], {
      cwd: PLUGIN_DIR,
      encoding: "utf8",
      env: {
        ...process.env,
        GEMINIRON_PLUGIN_DIR: target,
        HOME: home,
        ANTIGRAVITY_CSRF_TOKEN: "",
      },
      timeout: 120000,
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(
      fs.readFileSync(path.join(stateDir, "jobs", "old-job", "meta.json"), "utf8"),
      "{\"job_id\":\"old-job\"}\n",
    );
    assert.equal(fs.readFileSync(path.join(stateDir, "active_context.json"), "utf8"), "{\"project_root\":\"/x\"}\n");
    assert.ok(fs.existsSync(path.join(legacyState, "jobs", "old-job", "meta.json")));
    assert.ok(fs.existsSync(path.join(stateDir, ".migrated_from_local_executors")));
    assert.ok(!fs.existsSync(path.join(stateDir, "worktrees")));
    // Second publish is idempotent and keeps the copy.
    const second = spawnSync(path.join(PLUGIN_DIR, "scripts", "publish.sh"), ["--skip-tests", target], {
      cwd: PLUGIN_DIR,
      encoding: "utf8",
      env: {
        ...process.env,
        GEMINIRON_PLUGIN_DIR: target,
        HOME: home,
        ANTIGRAVITY_CSRF_TOKEN: "",
      },
      timeout: 120000,
    });
    assert.equal(second.status, 0, second.stderr);
    assert.equal(
      fs.readFileSync(path.join(stateDir, "jobs", "old-job", "meta.json"), "utf8"),
      "{\"job_id\":\"old-job\"}\n",
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("no stale local-executors or python runtime commands", () => {
  const config = loadJson("mcp_config.json");
  const hooks = loadJson("hooks.json");
  const plugin = loadJson("plugin.json");
  const surfaces = [
    fs.readFileSync(path.join(PLUGIN_DIR, "mcp_config.json"), "utf8"),
    fs.readFileSync(path.join(PLUGIN_DIR, "hooks.json"), "utf8"),
    fs.readFileSync(path.join(PLUGIN_DIR, "plugin.json"), "utf8"),
    fs.readFileSync(path.join(PLUGIN_DIR, "rules", "AGENTS.md"), "utf8"),
    ...["delegate-and-review", "self-improve", "swarm-offload"].map((name) =>
      fs.readFileSync(path.join(PLUGIN_DIR, "skills", name, "SKILL.md"), "utf8"),
    ),
  ];
  for (const text of surfaces) {
    assert.doesNotMatch(text, /python3?\s+[^\n]*\.py/);
    assert.ok(!text.includes("server/server.py"));
    assert.ok(!text.includes("wait_jobs.py"));
    assert.ok(!text.includes("hook-guard.py"));
  }
  assert.equal(config.mcpServers.geminiron_bridge.command, "node");
  assert.equal(
    hooks["geminiron-agy-guard"].PreToolUse[0].hooks[0].command,
    "node ./dist/hook-guard.mjs",
  );
  assert.ok(!JSON.stringify(plugin).includes("local-executors"));
});

test("shipped docs and skills reference only the unified side panel", () => {
  const surfaces = [
    fs.readFileSync(path.join(PLUGIN_DIR, "README.md"), "utf8"),
    fs.readFileSync(path.join(PLUGIN_DIR, "plugin.json"), "utf8"),
    fs.readFileSync(path.join(PLUGIN_DIR, "rules", "AGENTS.md"), "utf8"),
    ...["delegate-and-review", "self-improve", "swarm-offload"].map((name) =>
      fs.readFileSync(path.join(PLUGIN_DIR, "skills", name, "SKILL.md"), "utf8"),
    ),
  ];
  for (const text of surfaces) {
    assert.ok(!text.includes("open_context_monitor"));
    assert.ok(!text.includes("ui://geminiron/context-monitor.html"));
    assert.ok(!/Context & Usage (?:monitor|panel)(?: as a separate| entrypoint| side| aux)/i.test(text));
  }
  const readme = surfaces[0];
  assert.match(readme, /open_side_panel/);
  assert.match(readme, /Context & Usage/);
  for (const window of ["5h", "since_reset", "today", "7d", "all"]) {
    assert.ok(readme.includes(`\`${window}\``), `README must document usage window ${window}`);
  }
});

test("hook guard denial references node waiter and keeps python whitelist", () => {
  const source = fs.readFileSync(path.join(PLUGIN_DIR, "src", "hook_guard.ts"), "utf8");
  assert.ok(source.includes("dist/wait-jobs.mjs"));
  assert.ok(source.includes("wait_jobs.py"));
  const denied = evaluateHook({
    tool_name: "run_command",
    tool_input: { CommandLine: "cat ~/.gemini/antigravity/plugin_data/geminiron/jobs/x/stdout.log" },
  });
  assert.equal(denied.decision, "deny");
  assert.ok(String(denied.reason).includes("dist/wait-jobs.mjs"));
  for (const command of [
    "node ~/.gemini/config/plugins/geminiron/dist/wait-jobs.mjs abc",
    "python3 ~/.gemini/config/plugins/geminiron/dist/wait_jobs.py abc",
  ]) {
    const allowed = evaluateHook({
      tool_name: "run_command",
      tool_input: { CommandLine: command },
    });
    assert.notEqual(allowed.decision, "deny", command);
  }
});
