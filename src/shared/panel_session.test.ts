import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { buildCockpitState } from "../cockpit/cockpit_bridge";
import { ContextMonitor } from "../cockpit/context_monitor";
import * as jobs from "../jobs/jobs";
import {
  recordPanelActiveSession,
  selectPanelActiveSession,
} from "./panel_session";
import { normalizeConversationId } from "./conversation_id";
import {
  assignGraphLanes,
  bezierPath,
  forkCurve,
  graphRowCenterY,
  graphSvgHeight,
  graphSvgHeightWithMerges,
  laneSegments,
  laneX,
  mergeCurve,
  mergeTargetY,
  rootForkFromY,
  type GraphRowMetrics,
} from "../../ui/src/cockpit/gitGraph";
import type {
  CockpitNode,
} from "../../ui/src/cockpit/cockpitContract";
import {
  EN,
  ZH,
} from "../../ui/src/i18n";
import {
  applySessionResponse,
  conversationRequestId,
  hostConversationIdFromContext,
  selectedConversationPin,
  shouldHydrateCachedSession,
} from "../../ui/src/cockpit/sessionState";

// ---------------------------------------------------------------------------
// session_resolution.test.ts
// ---------------------------------------------------------------------------
(() => {
type Dict = Record<string, any>;

const NOW_MS = new Date(2026, 4, 1, 12, 0, 0).getTime();
const NOW_SEC = NOW_MS / 1000;
const OLD_CONVERSATION = "11111111-1111-4111-8111-111111111111";
const NEW_CONVERSATION = "22222222-2222-4222-8222-222222222222";

function tmp(prefix = "geminiron-session-"): string {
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
    path.join(antigravity, "annotations"),
    path.join(antigravity, "mcp"),
    path.join(antigravity, "builtin", "skills"),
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

function plannerStep(index: number, createdMs: number, input: number, cached: number): Dict {
  return {
    step_index: index,
    source: "MODEL",
    type: "PLANNER_RESPONSE",
    status: "DONE",
    created_at: new Date(createdMs).toISOString(),
    model: "gemini-3-pro",
    input_tokens: input,
    cache_read_tokens: cached,
    output_tokens: 100,
    content: "Worked on the task.",
  };
}

function writeTranscript(
  fixture: Fixture,
  conversationId: string,
  steps: Dict[],
): string {
  const target = path.join(
    fixture.antigravity,
    "brain",
    conversationId,
    ".system_generated",
    "logs",
    "transcript.jsonl",
  );
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(
    target,
    steps.length ? `${steps.map((step) => JSON.stringify(step)).join("\n")}\n` : "",
    "utf8",
  );
  return target;
}

function seedJob(fixture: Fixture, meta: Dict): void {
  const jobId = String(meta.job_id);
  const jobDir = path.join(fixture.manager.jobsDir, jobId);
  fs.mkdirSync(jobDir, { recursive: true });
  const full: Dict = {
    executor: "codex",
    role: "implementer",
    mode: "workspace_write",
    status: "completed",
    created_at: NOW_SEC - 60,
    updated_at: NOW_SEC - 30,
    finished_at: NOW_SEC - 20,
    exit_code: 0,
    effective_cwd: fixture.project,
    project_root: fixture.project,
    project_name: path.basename(fixture.project),
    batch_id: "batch-session",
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

function bindConversation(fixture: Fixture, conversationId: string, at = NOW_SEC - 600): void {
  fs.writeFileSync(
    fixture.manager.conversationBindingPath,
    JSON.stringify({ conversation_id: conversationId, at }),
    "utf8",
  );
}

function cockpit(fixture: Fixture, options: Dict = {}): Dict {
  return buildCockpitState(fixture.manager, fixture.monitor, {
    projectRoot: fixture.project,
    scope: "session",
    limit: 40,
    ...options,
  }) as Dict;
}

/* ------------------------------------------------------------------ *
 * Backend session precedence
 * ------------------------------------------------------------------ */

test("B2 selectPanelActiveSession ignores non-prompt entries and legacy writes", () => {
  // A background/legacy entry (no cause) must never satisfy any selector.
  const legacy: any = {
    latest: { conversation_id: "conv-legacy", project_root: "/work/a", updated_at: 500, source: "hook" },
    by_project: {},
  };
  assert.equal(selectPanelActiveSession(legacy, "/work/a"), null);
  assert.equal(selectPanelActiveSession(legacy, null), null);
  const wrongCause: any = {
    latest: { conversation_id: "conv-other", project_root: "/work/a", updated_at: 500, source: "mcp", cause: "tool_call" },
    by_project: {},
  };
  assert.equal(selectPanelActiveSession(wrongCause, "/work/a"), null);
});

test("B2 selectPanelActiveSession rejects unprojected/foreign latest for a target project", () => {
  // Only genuine human-prompt entries are eligible for the panel selectors.
  const entry = (id: string, root: string | null): any => ({
    conversation_id: id,
    project_root: root,
    updated_at: 100,
    source: "hook",
    cause: "user_prompt",
  });
  const unprojected: any = {
    latest: entry("conv-unprojected", null),
    by_project: { "/work/a": entry("conv-a", "/work/a") },
  };
  assert.equal(selectPanelActiveSession(unprojected, "/work/a")?.conversation_id, "conv-a");
  assert.equal(
    selectPanelActiveSession({ latest: entry("conv-unprojected", null), by_project: {} } as any, "/work/a"),
    null,
    "an unprojected latest must not claim a project-scoped panel",
  );
  const foreign: any = { latest: entry("conv-b", "/work/b"), by_project: {} };
  assert.equal(selectPanelActiveSession(foreign, "/work/a"), null);
  assert.equal(
    selectPanelActiveSession({ latest: entry("conv-unprojected", null), by_project: {} } as any, null)
      ?.conversation_id,
    "conv-unprojected",
    "without a target project the latest global entry is still valid",
  );
});

test("B2 a 0-message Project B conversation cannot hijack Project A's side panel", () => {
  const fixture = setup();
  const projectB = path.join(fixture.base, "project-b");
  try {
    fs.mkdirSync(projectB, { recursive: true });
    // Project A owns a real conversation + job. Project B has a brand-new
    // 0-message brain directory with a future mtime (newest candidate).
    writeTranscript(fixture, OLD_CONVERSATION, [
      plannerStep(0, NOW_MS - 20_000, 10_000, 0),
    ]);
    seedJob(fixture, {
      job_id: "b2-a-job",
      origin_conversation_id: OLD_CONVERSATION,
      project_root: fixture.project,
      project_name: path.basename(fixture.project),
    });
    const bDir = path.join(fixture.antigravity, "brain", NEW_CONVERSATION);
    fs.mkdirSync(bDir, { recursive: true });
    const future = new Date(NOW_MS + 60_000);
    fs.utimesSync(bDir, future, future);
    // Hook in the blank Project B conversation did not know a workspace root.
    recordPanelActiveSession(fixture.state, {
      conversationId: NEW_CONVERSATION,
      projectRoot: null,
      source: "hook",
      now: NOW_SEC + 120,
    });

    const state = cockpit(fixture, { projectRoot: fixture.project });
    assert.equal(state.session.conversation_id, OLD_CONVERSATION);
    assert.notEqual(state.session.conversation_id, NEW_CONVERSATION);
    assert.deepEqual(
      state.dashboard.jobs.map((job: Dict) => job.job_id),
      ["b2-a-job"],
      "Project B's blank session must not leak into Project A",
    );
    assert.ok(
      !state.session.recent_sessions.some(
        (session: Dict) => session.conversation_id === NEW_CONVERSATION,
      ),
      "a foreign unprojected conversation must not be listed",
    );

    // Same blank conversation recorded with an explicit Project B root is also
    // rejected by the project-scoped selector.
    recordPanelActiveSession(fixture.state, {
      conversationId: NEW_CONVERSATION,
      projectRoot: projectB,
      source: "hook",
      now: NOW_SEC + 180,
    });
    const stillA = cockpit(fixture, { projectRoot: fixture.project });
    assert.equal(stillA.session.conversation_id, OLD_CONVERSATION);
    assert.deepEqual(stillA.dashboard.jobs.map((job: Dict) => job.job_id), ["b2-a-job"]);
  } finally {
    cleanup(fixture.base);
  }
});

/* ------------------------------------------------------------------ *
 * B3: auto-follow dashboard refresh ignores a stale wake binding
 * ------------------------------------------------------------------ */
})();
