import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { JobManager } from "../src/jobs";
import { MCPServer } from "../src/server";
import { normalizeCockpitState } from "../ui/src/cockpit/cockpitContract";
import { normalizeContextMonitorPayload } from "../ui/src/monitorContract";

function httpPost(
  port: number,
  urlPath: string,
  body: string,
  headers: Record<string, string> = {},
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port,
        path: urlPath,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body),
          ...headers,
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c) => chunks.push(Buffer.from(c)));
        res.on("end", () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString("utf8") }));
      },
    );
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

test("ui workbench fixtures normalize cleanly across scenarios and windows", async () => {
  const fixturesUrl = pathToFileURL(path.resolve("ui/dev/fixtures.mjs")).href;
  const { createFixtureResponder } = await import(fixturesUrl);
  const respond = createFixtureResponder();

  for (const scenario of ["parallel_swarm", "post_compact", "heavy_alerts", "empty_standby"]) {
    const cockpitRes = respond(scenario, "side_panel", "app_job_action", { action: "get_cockpit_state", window: "since_reset" });
    assert.equal(cockpitRes.isError, false);
    const cockpit = normalizeCockpitState(cockpitRes.structuredContent);
    assert.ok(cockpit, `${scenario} cockpit failed to normalize`);

    for (const win of ["5h", "since_reset", "today", "7d", "all"]) {
      const monRes = respond(scenario, "side_panel", "app_context_monitor_action", { action: "refresh", window: win });
      assert.equal(monRes.isError, false);
      const mon = normalizeContextMonitorPayload(monRes.structuredContent);
      assert.ok(mon, `${scenario} monitor(${win}) failed to normalize`);
      assert.equal(mon.window, win);
      if (scenario === "post_compact") {
        assert.ok(mon.context.total_used_tokens < 60_000);
        assert.equal(mon.context.compaction_count, 1);
      }
    }
  }
});

test("workbench live_local endpoint enforces loopback origin, size limits, and zero-write read-only refresh", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "geminiron-wb-"));
  const stateDir = path.join(tmp, "state");
  const jobsDir = path.join(stateDir, "jobs");
  const legacyJobDir = path.join(jobsDir, "codex-legacy-1");
  const deadRunningDir = path.join(jobsDir, "claude-dead-2");
  const projectDir = path.join(tmp, "project-one");
  fs.mkdirSync(legacyJobDir, { recursive: true });
  fs.mkdirSync(deadRunningDir, { recursive: true });
  fs.mkdirSync(projectDir, { recursive: true });
  // Seed a legacy job missing `project_root` AND a dead running Claude job whose settled
  // `stdout.log` has a recoverable terminal result & missing `last_message.md`.
  // A read-only manager must NEVER create `last_message.md` or mutate any file in `stateDir`.
  const legacyMetaPath = path.join(legacyJobDir, "meta.json");
  const legacyMetaRaw = JSON.stringify({
    job_id: "codex-legacy-1",
    executor: "codex",
    role: "implementer",
    status: "completed",
    effective_cwd: projectDir,
    created_at: 1_700_000_000,
    finished_at: 1_700_000_050,
  });
  fs.writeFileSync(legacyMetaPath, legacyMetaRaw, "utf8");
  const deadStdout = path.join(deadRunningDir, "stdout.log");
  fs.writeFileSync(
    deadStdout,
    `${JSON.stringify({ type: "result", result: "done", is_error: false })}\n`,
    "utf8",
  );
  fs.utimesSync(deadStdout, 1_700_000_000, 1_700_000_000);
  const deadMetaPath = path.join(deadRunningDir, "meta.json");
  const deadMetaRaw = JSON.stringify({
    job_id: "claude-dead-2",
    executor: "claude",
    role: "reviewer",
    status: "running",
    pid: 999_999,
    effective_cwd: projectDir,
    project_root: projectDir,
    stdout_path: deadStdout,
    created_at: 1_700_000_000,
  });
  fs.writeFileSync(deadMetaPath, deadMetaRaw, "utf8");

  const snapshotTree = (root: string): Record<string, string> => {
    const out: Record<string, string> = {};
    const walk = (dir: string): void => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        const rel = path.relative(root, full);
        if (entry.isDirectory()) {
          out[rel] = "<dir>";
          walk(full);
        } else if (entry.isFile()) {
          out[rel] = fs.readFileSync(full, "utf8");
        }
      }
    };
    walk(root);
    return out;
  };
  const initialTree = snapshotTree(stateDir);

  const manager = new JobManager(stateDir, { env: {}, readOnly: true });
  const mcp = new MCPServer(manager);

  const uiDevUrl = pathToFileURL(path.resolve("scripts/ui-dev.mjs")).href;
  const { createWorkbenchServer } = await import(uiDevUrl);
  const server = createWorkbenchServer({
    getLiveServer: async () => mcp,
    ensureBundle: () => {},
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === "object");
    assert.equal(addr.address, "127.0.0.1");
    const port = addr.port;
    const sameOrigin = `http://127.0.0.1:${port}`;

    // 1. Foreign / missing Origin must be blocked (403)
    const evilOrigin = await httpPost(
      port,
      "/api/live-tool",
      JSON.stringify({ name: "app_get_dashboard_state", arguments: {} }),
      { Origin: "http://evil.example" },
    );
    assert.equal(evilOrigin.status, 403);

    const noOrigin = await httpPost(
      port,
      "/api/live-tool",
      JSON.stringify({ name: "app_get_dashboard_state", arguments: {} }),
    );
    assert.equal(noOrigin.status, 403);

    // 2. Mutating tools/actions must be blocked (403)
    for (const call of [
      { name: "app_job_action", arguments: { action: "cancel", job_id: "j1" } },
      { name: "app_job_action", arguments: { action: "set_granularity", granularity: "fine" } },
      { name: "app_context_monitor_action", arguments: { action: "update_settings", settings: { compact_warn_tokens: 99_000 } } },
      { name: "open_dashboard", arguments: { project_root: projectDir } },
    ]) {
      const blocked = await httpPost(port, "/api/live-tool", JSON.stringify(call), { Origin: sameOrigin });
      assert.equal(blocked.status, 403, `expected 403 for ${call.name}`);
    }

    // 3. app_job_action(action: "refresh", project_root) must succeed WITHOUT writing active_context.json
    const activeContextPath = path.join(stateDir, "active_context.json");
    assert.equal(fs.existsSync(activeContextPath), false);
    const refreshRes = await httpPost(
      port,
      "/api/live-tool",
      JSON.stringify({ name: "app_job_action", arguments: { action: "refresh", surface: "side_panel", project_root: projectDir } }),
      { Origin: sameOrigin },
    );
    assert.equal(refreshRes.status, 200);
    const parsedRefresh = JSON.parse(refreshRes.body);
    assert.equal(parsedRefresh.isError, false);
    assert.equal(parsedRefresh.structuredContent.surface, "side_panel");
    assert.equal(fs.existsSync(activeContextPath), false, "read-only live workbench must never write active_context.json");
    assert.equal(fs.readFileSync(legacyMetaPath, "utf8"), legacyMetaRaw, "legacy meta.json must remain untouched");
    assert.equal(fs.readFileSync(deadMetaPath, "utf8"), deadMetaRaw, "dead running meta.json must remain untouched");

    const detailRes = await httpPost(
      port,
      "/api/live-tool",
      JSON.stringify({ name: "app_job_action", arguments: { action: "get_details", job_id: "claude-dead-2" } }),
      { Origin: sameOrigin },
    );
    assert.equal(detailRes.status, 200);
    assert.equal(fs.existsSync(path.join(deadRunningDir, "last_message.md")), false, "must not create last_message.md");
    assert.deepEqual(snapshotTree(stateDir), initialTree, "entire stateDir must remain byte-for-byte unchanged");
    assert.throws(() => manager._save_meta({ job_id: "x" }), /read-only/i);

    // 4. Malformed / null JSON -> 400; oversized payload -> 413
    const badJson = await httpPost(port, "/api/live-tool", "{not-json", { Origin: sameOrigin });
    assert.equal(badJson.status, 400);
    const nullJson = await httpPost(port, "/api/live-tool", "null", { Origin: sameOrigin });
    assert.equal(nullJson.status, 400);
    const huge = await httpPost(port, "/api/live-tool", "x".repeat(300 * 1024), { Origin: sameOrigin });
    assert.equal(huge.status, 413);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("resume_task preserves parent origin_conversation_id so auto-wakeup works", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "geminiron-resume-origin-"));
  try {
    const stateDir = path.join(tmp, "state");
    const projectDir = path.join(tmp, "proj");
    fs.mkdirSync(path.join(stateDir, "jobs", "parent-1"), { recursive: true });
    fs.mkdirSync(projectDir, { recursive: true });
    const manager = new JobManager(stateDir, {
      env: {},
      buildCliCommand: () => [[process.execPath, "-e", "process.exit(0)"], null],
    });
    fs.writeFileSync(
      path.join(stateDir, "jobs", "parent-1", "meta.json"),
      JSON.stringify({
        job_id: "parent-1",
        executor: "codex",
        role: "reviewer",
        mode: "read_only",
        status: "completed",
        session_id: "sess-123",
        effective_cwd: projectDir,
        project_root: projectDir,
        origin_conversation_id: "conv-origin-999",
        created_at: 1_700_000_000,
      }),
      "utf8",
    );
    const resumed = manager.resumeTask({ jobId: "parent-1", prompt: "Re-review" });
    const childMeta = JSON.parse(
      fs.readFileSync(path.join(stateDir, "jobs", resumed.job_id, "meta.json"), "utf8"),
    );
    assert.equal(childMeta.origin_conversation_id, "conv-origin-999");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
