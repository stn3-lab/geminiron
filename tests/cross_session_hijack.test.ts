// Cross-session hijack regressions for a manually opened (`+`) side panel.
//
// A manual `+` open is `unbound` until the user genuinely types in a session.
// None of the following may ever bind it to another session:
//   * a background completion wake-up (notifier + PreInvocation),
//   * a model-initiated `open_side_panel` tool call / its PreToolUse intent,
//   * a `Stop` (turn-ended) lifecycle hook,
//   * an explicit `panel_open_intent` / explicit conversation id.
// The same rules protect auto_follow mode.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { MCPServer } from "../src/mcp/server";
import { buildCockpitState } from "../src/cockpit/cockpit_bridge";
import { ContextMonitor } from "../src/cockpit/context_monitor";
import { decide, isWakePromptPayload } from "../src/guard/hook_guard";
import * as jobs from "../src/jobs/jobs";
import * as notifier from "../src/wake/notifier";
import {
  WAKE_INFLIGHT_TTL_SEC,
  beginWakeInflight,
  cancelWakeInflight,
  consumeWakeInflight,
  panelActivity,
  panelActivitySince,
  readPanelActiveSessions,
  recordPanelActiveSession,
  recordPanelOpenIntent,
  selectPanelActiveSession,
  wakeInflightPath,
} from "../src/shared/panel_session";
import {
  advanceUnboundSince,
  canPollUnboundAutoBind,
  captureSessionRequest,
  handleUnboundVisibilityReturn,
  isSessionRequestCurrent,
  shouldDiscardUnboundResponse,
} from "../ui/src/cockpit/sessionState";

type Dict = Record<string, any>;

const NOW_MS = new Date(2026, 8, 9, 10, 0, 0).getTime();
const NOW_SEC = NOW_MS / 1000;
const CONV_A = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const CONV_B = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb";

function tmp(prefix = "geminiron-hijack-"): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function cleanup(...dirs: string[]): void {
  for (const dir of dirs) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
}

interface Fixture {
  base: string;
  antigravity: string;
  plugins: string;
  state: string;
  project: string;
  manager: jobs.JobManager;
  monitor: ContextMonitor;
}

function setup(): Fixture {
  const base = tmp();
  const antigravity = path.join(base, "antigravity");
  const plugins = path.join(base, "plugins");
  const state = path.join(base, "state");
  const project = path.join(base, "project");
  for (const dir of [
    path.join(antigravity, "brain"),
    path.join(antigravity, "mcp"),
    plugins,
    path.join(state, "jobs"),
    project,
  ]) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const manager = new jobs.JobManager(state, {
    pluginRoot: plugins,
    now: () => NOW_SEC,
    env: {},
  });
  const monitor = new ContextMonitor({
    antigravityDir: antigravity,
    pluginsDir: plugins,
    stateDir: state,
    clock: () => new Date(NOW_MS),
  });
  return { base, antigravity, plugins, state, project, manager, monitor };
}

function seedJob(fixture: Fixture, meta: Dict): void {
  const jobId = String(meta.job_id);
  const jobDir = path.join(fixture.manager.jobsDir, jobId);
  fs.mkdirSync(jobDir, { recursive: true });
  const full: Dict = {
    executor: "dsh",
    role: "implementer",
    mode: "workspace_write",
    status: "completed",
    created_at: NOW_SEC - 60,
    finished_at: NOW_SEC - 20,
    exit_code: 0,
    project_root: fixture.project,
    project_name: path.basename(fixture.project),
    batch_id: "batch-hijack",
    root_job_id: jobId,
    stdout_path: path.join(jobDir, "stdout.log"),
    stderr_path: path.join(jobDir, "stderr.log"),
    last_msg_path: path.join(jobDir, "last_message.md"),
    ...meta,
  };
  fs.writeFileSync(full.stdout_path, "", "utf8");
  fs.writeFileSync(full.stderr_path, "", "utf8");
  fs.writeFileSync(full.last_msg_path, "", "utf8");
  fixture.manager._save_meta(full);
}

async function openPanel(srv: MCPServer, args: Dict = {}): Promise<Dict> {
  const response = await srv.handleRequest({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name: "open_side_panel", arguments: args },
  });
  assert.equal(response?.result?.isError, false);
  return response?.result?.structuredContent as Dict;
}

function hookEnv(stateDir: string): Record<string, string> {
  return { PLUGIN_DATA: stateDir };
}

function panelSnapshot(stateDir: string): Dict | null {
  try {
    return JSON.parse(
      fs.readFileSync(path.join(stateDir, "panel_active_session.json"), "utf8"),
    );
  } catch {
    return null;
  }
}

/** A plain auto-follow poll (no manual-panel bind window). */
async function pollAutoFollow(srv: MCPServer): Promise<Dict> {
  const response = await srv.handleRequest({
    jsonrpc: "2.0",
    id: 8,
    method: "tools/call",
    params: {
      name: "app_job_action",
      arguments: { action: "get_cockpit_state", scope: "session", auto_follow: true },
    },
  });
  return response?.result?.structuredContent as Dict;
}

/** Session A's unbound manual `+` panel poll. */
async function pollUnbound(
  srv: MCPServer,
  openedAt: number,
  autoFollow = true,
): Promise<Dict> {
  const response = await srv.handleRequest({
    jsonrpc: "2.0",
    id: 7,
    method: "tools/call",
    params: {
      name: "app_job_action",
      arguments: {
        action: "get_cockpit_state",
        scope: "session",
        auto_follow: autoFollow,
        unbound_since: openedAt,
      },
    },
  });
  return response?.result?.structuredContent as Dict;
}

/* ------------------------------------------------------------------ *
 * 1. Session B tool call + Stop must not bind A's unbound panel
 * ------------------------------------------------------------------ */

test("Session B's open_side_panel PreToolUse + tool call + Stop never binds A's unbound + panel", async () => {
  const fixture = setup();
  try {
    seedJob(fixture, { job_id: "job-b", origin_conversation_id: CONV_B });
    const srv = new MCPServer(fixture.manager, fixture.monitor);

    // Session A opens a manual `+` panel at T0.
    const opened = await openPanel(srv, {});
    const openedAt = opened.session.opened_at as number;
    assert.equal(opened.session.unbound, true);
    assert.equal(opened.session.conversation_id, null);

    // Session B runs a model-initiated open: PreToolUse records the intent,
    // then the tool call binds B's own panel (not A's).
    decide(
      {
        hookEventName: "PreToolUse",
        conversationId: CONV_B,
        workspaceRoot: fixture.project,
        toolCall: { name: "open_side_panel", args: { project_root: fixture.project } },
      },
      hookEnv(fixture.state),
    );
    const bPanel = await openPanel(srv, { project_root: fixture.project });
    assert.equal(bPanel.session.conversation_id, CONV_B);
    assert.equal(bPanel.session.pinned, true);

    // Session B's turn ends.
    decide(
      { hookEventName: "Stop", conversationId: CONV_B, fullyIdle: true },
      hookEnv(fixture.state),
    );

    // A's poll must STILL be unbound: no B activity may bind it.
    const poll = await pollUnbound(srv, openedAt);
    assert.equal(poll.session.unbound, true, "A stays unbound after B's open/Stop");
    assert.equal(poll.session.conversation_id, null);
    assert.equal(poll.session.source, "unbound");
    assert.deepEqual(poll.dashboard?.jobs ?? poll.jobs ?? [], []);
  } finally {
    cleanup(fixture.base);
  }
});

/* ------------------------------------------------------------------ *
 * 2. Notifier wake-in-flight marker + PreInvocation consumption
 * ------------------------------------------------------------------ */

test("the notifier records a wake token before delivery and a failed delivery removes it", async () => {
  const fixture = setup();
  try {
    const conversation = "cccccccc-3333-4333-8333-cccccccccccc";
    const appDataDir = tmp();
    const jobDir = path.join(fixture.state, "jobs", "dsh-010203-abcd");
    fs.mkdirSync(jobDir, { recursive: true });
    fs.writeFileSync(
      path.join(jobDir, "meta.json"),
      JSON.stringify({
        job_id: "dsh-010203-abcd",
        status: "completed",
        task_title: null,
        batch_id: null,
        exit_code: 0,
        origin_conversation_id: conversation,
        worktree: { branch: "geminiron/x" },
        notified_at: null,
        finished_at: NOW_SEC - 1,
        wake_anchor: null,
      }),
    );

    // Successful delivery: the token is present DURING delivery, then consumed
    // by the target's PreInvocation hook.
    let tokenDuringDelivery = false;
    const sent = await notifier.runNotifierTick({
      stateDir: fixture.state,
      appDataDir,
      deliver: async () => {
        tokenDuringDelivery = consumeWakeInflight(fixture.state, conversation);
        return { ok: true, detail: "" };
      },
    });
    assert.equal(sent.sent.length, 1);
    assert.equal(tokenDuringDelivery, true, "the token exists before the prompt arrives");

    // Failed delivery: the marker is rolled back so a later real prompt is safe.
    const failedJob = path.join(fixture.state, "jobs", "dsh-040506-abcd");
    fs.mkdirSync(failedJob, { recursive: true });
    fs.writeFileSync(
      path.join(failedJob, "meta.json"),
      JSON.stringify({
        job_id: "dsh-040506-abcd",
        status: "completed",
        origin_conversation_id: conversation,
        worktree: { branch: "geminiron/y" },
        notified_at: null,
        finished_at: NOW_SEC - 1,
        wake_anchor: null,
      }),
    );
    const failed = await notifier.runNotifierTick({
      stateDir: fixture.state,
      appDataDir,
      deliver: async () => ({ ok: false, detail: "language server down" }),
    });
    assert.equal(failed.sent.length, 0);
    assert.equal(
      fs.existsSync(wakeInflightPath(fixture.state)),
      true,
      "the marker file exists but holds no token for this conversation",
    );
    assert.equal(
      consumeWakeInflight(fixture.state, conversation),
      false,
      "a failed delivery never leaves a token behind",
    );
  } finally {
    cleanup(fixture.base);
  }
});

test("wake tokens are per-conversation, TTL-bounded and consumed FIFO", () => {
  const stateDir = tmp();
  try {
    assert.equal(consumeWakeInflight(stateDir, CONV_A), false, "no token, no consumption");
    const token = beginWakeInflight(stateDir, CONV_A, NOW_SEC);
    assert.ok(token);
    assert.equal(
      consumeWakeInflight(stateDir, CONV_B, NOW_SEC),
      false,
      "tokens are per-conversation",
    );
    assert.equal(consumeWakeInflight(stateDir, CONV_A, NOW_SEC), true);
    assert.equal(consumeWakeInflight(stateDir, CONV_A, NOW_SEC), false, "consumed once only");

    // Expired tokens are pruned and can never authorize a later prompt.
    beginWakeInflight(stateDir, CONV_A, NOW_SEC);
    assert.equal(
      consumeWakeInflight(stateDir, CONV_A, NOW_SEC + WAKE_INFLIGHT_TTL_SEC + 1),
      false,
    );
  } finally {
    cleanup(stateDir);
  }
});

test("overlapping wakes are preserved: one token per consume, null cancel is a no-op", () => {
  const stateDir = tmp();
  try {
    // Back-to-back completions in the SAME conversation: both tokens must
    // survive so each later PreInvocation can consume exactly one.
    const first = beginWakeInflight(stateDir, CONV_A, NOW_SEC);
    const second = beginWakeInflight(stateDir, CONV_A, NOW_SEC);
    assert.ok(first && second);
    assert.notEqual(first, second);

    // A null/empty cancel must never wildcard-delete other pending wakes.
    assert.equal(cancelWakeInflight(stateDir, CONV_A, null), false);
    assert.equal(cancelWakeInflight(stateDir, CONV_A, ""), false);
    assert.equal(consumeWakeInflight(stateDir, CONV_A, NOW_SEC), true, "oldest consumed");
    assert.equal(consumeWakeInflight(stateDir, CONV_A, NOW_SEC), true, "second still pending");
    assert.equal(consumeWakeInflight(stateDir, CONV_A, NOW_SEC), false, "queue is empty");

    // An exact-token cancel removes only that token.
    const keep = beginWakeInflight(stateDir, CONV_A, NOW_SEC);
    const drop = beginWakeInflight(stateDir, CONV_A, NOW_SEC);
    assert.ok(keep && drop);
    assert.equal(cancelWakeInflight(stateDir, CONV_A, drop), true);
    assert.equal(cancelWakeInflight(stateDir, CONV_A, drop), false, "already removed");
    assert.equal(consumeWakeInflight(stateDir, CONV_A, NOW_SEC), true);
    assert.equal(consumeWakeInflight(stateDir, CONV_A, NOW_SEC), false);
  } finally {
    cleanup(stateDir);
  }
});

test("wake PreInvocation is consumed and never updates panel_active_session; a human turn right after binds A", async () => {
  const fixture = setup();
  try {
    seedJob(fixture, { job_id: "job-a", origin_conversation_id: CONV_A });
    const srv = new MCPServer(fixture.manager, fixture.monitor);
    const opened = await openPanel(srv, {});
    const openedAt = opened.session.opened_at as number;

    // Session B's notifier records a wake before injecting the prompt.
    const token = beginWakeInflight(fixture.state, CONV_B, NOW_SEC);
    assert.ok(token);

    // B's PreInvocation carries the injected wake header.
    decide(
      {
        hookEventName: "PreInvocation",
        conversationId: CONV_B,
        workspaceRoot: fixture.project,
        prompt: "[GeminIron] dsh-010203-abcd completed (tests pass)",
      },
      hookEnv(fixture.state),
    );
    assert.equal(
      consumeWakeInflight(fixture.state, CONV_B, NOW_SEC),
      false,
      "the pre-delivery token was consumed by the hook",
    );
    const snap = panelSnapshot(fixture.state);
    assert.equal(snap?.latest?.conversation_id ?? null, null);
    let poll = await pollUnbound(srv, openedAt);
    assert.equal(poll.session.unbound, true, "A still unbound after B's wake");
    assert.equal(poll.session.conversation_id, null);

    // A header-only signal (no token, e.g. after a process restart) also skips.
    decide(
      {
        hookEventName: "PreInvocation",
        conversationId: CONV_B,
        prompt: "[GeminIron] 2 subtasks finished：",
      },
      hookEnv(fixture.state),
    );
    assert.equal(panelSnapshot(fixture.state)?.latest?.conversation_id ?? null, null);
    poll = await pollUnbound(srv, openedAt);
    assert.equal(poll.session.unbound, true);

    // A genuine human PreInvocation on A now binds A's unbound panel.
    decide(
      {
        hookEventName: "PreInvocation",
        conversationId: CONV_A,
        workspaceRoot: fixture.project,
        prompt: "please fix the failing unit test",
      },
      hookEnv(fixture.state),
    );
    const after = panelSnapshot(fixture.state);
    assert.equal(after?.latest?.conversation_id, CONV_A);
    assert.equal(after?.latest?.cause, "user_prompt");
    poll = await pollUnbound(srv, openedAt);
    assert.equal(poll.session.unbound, false);
    assert.equal(poll.session.conversation_id, CONV_A);
    assert.equal(poll.session.pinned, true, "the manual panel is now pinned to A");
    assert.equal(poll.session.source, "host");
  } finally {
    cleanup(fixture.base);
  }
});

/* ------------------------------------------------------------------ *
 * 3. auto_follow must not be hijacked either
 * ------------------------------------------------------------------ */

test("deterministic t vs t+60: B's later open/binding never hijacks A's auto_follow", async () => {
  const fixture = setup();
  try {
    seedJob(fixture, { job_id: "job-a", origin_conversation_id: CONV_A });
    seedJob(fixture, { job_id: "job-b", origin_conversation_id: CONV_B });
    const srv = new MCPServer(fixture.manager, fixture.monitor);

    // Deterministic human activity for A at exactly t = NOW_SEC.
    recordPanelActiveSession(fixture.state, {
      conversationId: CONV_A,
      projectRoot: fixture.project,
      source: "hook",
      now: NOW_SEC,
    });

    // Session B's UI open 60 seconds later: PreToolUse (MCP-wrapped), the tool
    // call itself, and a Stop. None may touch panel_active_session or the
    // wake-routing binding.
    decide(
      {
        hookEventName: "PreToolUse",
        conversationId: CONV_B,
        workspaceRoot: fixture.project,
        toolCall: {
          name: "call_mcp_tool",
          args: {
            ServerName: "geminiron_geminiron_bridge",
            ToolName: "open_side_panel",
            Arguments: JSON.stringify({ project_root: fixture.project }),
          },
        },
      },
      hookEnv(fixture.state),
    );
    const bPanel = await openPanel(srv, {
      project_root: fixture.project,
      conversation_id: CONV_B,
    });
    assert.equal(bPanel.session.conversation_id, CONV_B, "B's own panel pins B");
    decide(
      { hookEventName: "Stop", conversationId: CONV_B, fullyIdle: true },
      hookEnv(fixture.state),
    );
    assert.equal(
      fixture.manager.boundConversationBinding(),
      null,
      "open_side_panel/Stop must not rewrite the wake-routing binding",
    );

    // Even if some background MCP call advances active_conversation.json to B
    // at t + 60, A's genuine human prompt must still win auto_follow.
    fs.writeFileSync(
      fixture.manager.conversationBindingPath,
      JSON.stringify({ conversation_id: CONV_B, at: NOW_SEC + 60 }),
      "utf8",
    );
    const followed = await pollAutoFollow(srv);
    assert.equal(
      followed.session.conversation_id,
      CONV_A,
      "a later wake binding can never override human prompt activity",
    );
    assert.equal(followed.session.source, "hook_active");
    assert.deepEqual(
      (followed.dashboard?.jobs ?? followed.jobs ?? []).map((job: Dict) => job.job_id),
      ["job-a"],
    );

    const direct = buildCockpitState(fixture.manager, fixture.monitor, {
      projectRoot: fixture.project,
      scope: "session",
      autoFollow: true,
    });
    assert.equal(direct.session.conversation_id, CONV_A);
  } finally {
    cleanup(fixture.base);
  }
});

test("human prose mentioning [GeminIron] mid-sentence is a genuine user_prompt", () => {
  const stateDir = tmp();
  try {
    const payload = {
      hookEventName: "PreInvocation",
      conversationId: CONV_A,
      workspaceRoot: "/work/a",
      prompt: "为什么 [GeminIron] 的侧栏不显示？",
    };
    // Mid-sentence product mentions are NOT wake headers.
    assert.equal(isWakePromptPayload(payload), false);
    decide(payload, { PLUGIN_DATA: stateDir });
    const snap = panelSnapshot(stateDir);
    assert.equal(snap?.latest?.conversation_id, CONV_A);
    assert.equal(snap?.latest?.cause, "user_prompt", "human prose must still bind");
    assert.equal(panelActivity(stateDir)?.conversation_id, CONV_A);

    // Real structured wake messages (single + batch) still match their exact
    // first-line prefix.
    assert.equal(
      isWakePromptPayload({ prompt: "[GeminIron] dsh-010203-abcd completed（dsh-010203-abcd, exit 0）" }),
      true,
    );
    assert.equal(
      isWakePromptPayload({ prompt: "[GeminIron] 2 个子任务已结束：\n- one" }),
      true,
    );
    // A header on a later line is prose/context, not the wake preamble.
    assert.equal(
      isWakePromptPayload({ prompt: "look here\n[GeminIron] dsh-010203-abcd completed" }),
      false,
    );
  } finally {
    cleanup(stateDir);
  }
});

test("legacy/non-prompt panel entries are never accepted by unbound auto-bind", () => {
  const stateDir = tmp();
  try {
    // Simulate a pre-fix write: a valid conversation id with no cause.
    fs.writeFileSync(
      path.join(stateDir, "panel_active_session.json"),
      JSON.stringify({
        version: 1,
        latest: {
          conversation_id: CONV_B,
          project_root: "/work/b",
          updated_at: NOW_SEC + 10,
          source: "hook",
        },
        by_project: {},
      }),
    );
    assert.equal(panelActivity(stateDir), null);
    assert.equal(panelActivitySince(stateDir, NOW_SEC - 100), null);
    assert.equal(selectPanelActiveSession(readPanelActiveSessions(stateDir), "/work/b"), null);

    // A direct record defaults to the eligible human-prompt cause.
    const entry = recordPanelActiveSession(stateDir, {
      conversationId: CONV_A,
      projectRoot: "/work/a",
      source: "hook",
      now: NOW_SEC,
    });
    assert.equal(entry?.cause, "user_prompt");
    assert.equal(panelActivity(stateDir)?.conversation_id, CONV_A);
    assert.equal(
      panelActivitySince(stateDir, NOW_SEC - 1)?.conversation_id,
      CONV_A,
    );
  } finally {
    cleanup(stateDir);
  }
});

/* ------------------------------------------------------------------ *
 * 4. Frontend tab-visibility guard
 * ------------------------------------------------------------------ */

test("visibility return advances unboundSince AND sessionGeneration; hidden responses are rejected", () => {
  // While hidden, an unbound panel must not poll auto-bind at all.
  assert.equal(canPollUnboundAutoBind(true), false);
  assert.equal(canPollUnboundAutoBind(false), true);

  const t0 = 1_700_000_000;
  const beforeSelection = {
    generation: 7,
    pinnedConversationId: "",
    projectRoot: "",
  };
  // A poll token captured before the return must be invalid after the bump.
  const staleToken = captureSessionRequest(beforeSelection);
  const transition = handleUnboundVisibilityReturn(
    { unboundSince: t0, sessionGeneration: 7 },
    { returnedFromHidden: true, unbound: true, nowSec: t0 + 600 },
  );
  assert.equal(transition.unboundSince, t0 + 600);
  assert.equal(transition.sessionGeneration, 8);
  assert.equal(transition.advanced, true);
  assert.equal(
    isSessionRequestCurrent(staleToken, {
      generation: transition.sessionGeneration,
      pinnedConversationId: "",
      projectRoot: "",
    }),
    false,
    "a pre-return cockpit/dashboard token is stale",
  );
  assert.equal(
    isSessionRequestCurrent(staleToken, beforeSelection),
    true,
    "the same token would have been current without the generation bump",
  );

  // Hidden responses that would auto-bind an unbound panel are discarded.
  assert.equal(shouldDiscardUnboundResponse(true, t0), true);
  assert.equal(shouldDiscardUnboundResponse(false, t0), false);
  assert.equal(shouldDiscardUnboundResponse(true, null), false);

  // A normal tick (not a hidden→visible return) never advances anything.
  const steady = handleUnboundVisibilityReturn(
    { unboundSince: t0 + 600, sessionGeneration: 8 },
    { returnedFromHidden: false, unbound: true, nowSec: t0 + 700 },
  );
  assert.equal(steady.unboundSince, t0 + 600);
  assert.equal(steady.sessionGeneration, 8);
  assert.equal(steady.advanced, false);

  // Not unbound: the return leaves selection identity untouched.
  const pinned = handleUnboundVisibilityReturn(
    { unboundSince: null, sessionGeneration: 9 },
    { returnedFromHidden: true, unbound: false, nowSec: t0 + 800 },
  );
  assert.equal(pinned.unboundSince, null);
  assert.equal(pinned.sessionGeneration, 9);
});

test("main.ts gates unbound auto-bind on visibility, not window blur", () => {
  const source = fs.readFileSync(
    path.join(process.cwd(), "ui/src/main.ts"),
    "utf8",
  );
  assert.match(source, /handleUnboundVisibilityReturn\(/);
  assert.match(source, /shouldDiscardUnboundResponse\(/);
  assert.match(
    source,
    /document\.addEventListener\("visibilitychange", onChange\)/,
  );
  // The side panel lives in an iframe: blur fires when the user clicks the
  // adjacent chat box while the document remains visible. Never gate on it.
  assert.doesNotMatch(source, /addEventListener\(["']blur["']/);
  assert.doesNotMatch(source, /window\.blur|onblur\s*=/);
});
