import { test } from "vitest";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { buildCockpitState } from "../../src/cockpit/cockpit_bridge";
import { ContextMonitor } from "../../src/cockpit/context_monitor";
import { JobManager } from "../../src/jobs/jobs";
import { recordPanelActiveSession } from "../../src/shared/panel_session";
import { writeConversationBinding } from "../../src/wake/conversation_binding";

const OWN = "aaaaaaaa-1111-4111-8111-111111111111";
const OTHER = "bbbbbbbb-2222-4222-8222-222222222222";
const MANUAL = "cccccccc-3333-4333-8333-333333333333";

function tmp(prefix = "geminiron-window-"): string {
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

test("cockpit default session binds to this window, not another window's latest", () => {
  const base = tmp();
  const antigravity = path.join(base, "antigravity");
  const plugins = path.join(base, "plugins");
  const state = path.join(base, "state");
  const project = path.join(base, "project");
  for (const dir of [
    path.join(antigravity, "brain", OWN),
    path.join(antigravity, "brain", OTHER),
    plugins,
    path.join(state, "jobs"),
    project,
  ]) {
    fs.mkdirSync(dir, { recursive: true });
  }
  try {
    const manager = new JobManager(state, {
      pluginRoot: plugins,
      appDataDir: antigravity,
      env: {},
      now: () => Date.now() / 1000,
      lsIdentity: { scopeKey: "ls:111:6111", pid: 111, httpPort: 6111 },
    });
    writeConversationBinding(state, {
      conversationId: OWN,
      at: 4900,
      scopeKey: "ls:111:6111",
      lsPid: 111,
      lsPort: 6111,
      projectRoot: project,
    });
    // Another window's human prompt is globally newest; it must not steal the
    // default panel of this window.
    recordPanelActiveSession(state, {
      conversationId: OTHER,
      projectRoot: project,
      source: "hook",
      now: Math.floor(Date.now() / 1000) + 60,
    });
    const monitor = new ContextMonitor({
      antigravityDir: antigravity,
      pluginsDir: plugins,
      stateDir: state,
      clock: () => new Date(5000 * 1000),
    });

    const own = buildCockpitState(manager, monitor, {
      projectRoot: project,
      scope: "session",
      limit: 10,
    }) as Record<string, any>;
    assert.equal(own.session.conversation_id, OWN);
    assert.equal(own.session.source, "host");

    // Explicit auto-follow deliberately crosses windows.
    const followed = buildCockpitState(manager, monitor, {
      projectRoot: project,
      scope: "session",
      autoFollow: true,
      limit: 10,
    }) as Record<string, any>;
    assert.equal(followed.session.conversation_id, OTHER);
    assert.equal(followed.session.source, "hook_active");

    // Manual selection stays authoritative.
    fs.mkdirSync(path.join(antigravity, "brain", MANUAL), { recursive: true });
    const manual = buildCockpitState(manager, monitor, {
      projectRoot: project,
      scope: "session",
      conversationId: MANUAL,
      limit: 10,
    }) as Record<string, any>;
    assert.equal(manual.session.conversation_id, MANUAL);
    assert.equal(manual.session.source, "explicit");
  } finally {
    cleanup(base);
  }
});
