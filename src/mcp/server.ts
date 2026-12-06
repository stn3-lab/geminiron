// Zero-dependency stdio MCP server exposing DeepSeek Harness, Claude Code, and Codex.
//
// 1:1 port of `server/server.py`: newline-delimited JSON-RPC 2.0 over stdio,
// compact single-line responses, and snake_case wire payloads.

import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import * as readline from "node:readline";

import { ContextMonitor } from "../cockpit/context_monitor";
import {
  buildCockpitState,
  CockpitHttpBridge,
  resolveAutoFollowTarget,
} from "../cockpit/cockpit_bridge";
import { normalizeConversationId } from "../shared/conversation_id";
import { probeEnvironmentCapabilitiesAsync } from "../jobs/capabilities";
import { dismissAttention } from "../wake/attention";
import { normalizeBooleanSetting, resetUnifiedSettings } from "../shared/settings";
import {
  startSidebarTitleReconciler,
  syncAllSidebarTitles,
  syncSidebarTitleForConversation,
  type SidebarTitleReconcilerHandle,
} from "../cockpit/sidebar_title";
import {
  reportPendingCompletions,
  startNotifier,
  type NotifierHandle,
} from "../wake/notifier";
import {
  confirmPendingCompletions,
  listPendingCompletions,
  pendingCompletionSummary,
  pruneStalePendingCompletions,
} from "../wake/pending_completions";
import {
  ALL_PROJECTS_ROOT,
  JobManager,
  ensureStateDir,
  resolveStateDir as resolveJobStateDir,
} from "../jobs/jobs";
import { PLUGIN_ROOT, SERVER_NAME, SERVER_VERSION } from "../shared/constants";
import {
  freshPanelOpenIntent,
  panelActivitySince,
  UNBOUND_CONVERSATION_SENTINEL,
} from "../shared/panel_session";

type Dict = Record<string, any>;
type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

export const DEFAULT_PROTOCOL_VERSION = "2024-11-05";
export { SERVER_NAME, SERVER_VERSION };
export { JobManager };
export const DASHBOARD_URI = "ui://geminiron/dashboard.html";
export const SIDE_PANEL_URI = "ui://geminiron/side-panel.html";
export const DASHBOARD_MIME_TYPE = "text/html;profile=mcp-app";

export const SIDE_PANEL_META = {
  ui: { resourceUri: SIDE_PANEL_URI },
  "com.google.antigravity/ui": {
    entrypoints: [{ type: "aux_pane", title: "Agent Flow" }],
  },
};

const LOOP_PROPERTIES = {
  max_consecutive_errors: {
    type: "integer",
    default: 12,
    minimum: 0,
    maximum: 100,
    description:
      "Hard circuit breaker on consecutive tool/command errors (default 12; 0 disables). " +
      "Trips with timeout_reason='loop_guard' when reached.",
  },
  max_turns: {
    type: "integer",
    default: 0,
    minimum: 0,
    maximum: 1000,
    description: "Optional hard cap on assistant turns (default 0 = no cap). Trips loop guard when reached.",
  },
  allowed_paths: {
    type: "array",
    items: { type: "string" },
    description: "Optional repo-relative path prefixes; changes outside them warn the diff-scope check.",
  },
};

const UNIFIED_SETTINGS_SCHEMA_PROPERTIES = {
  delegation_granularity: { type: "string", enum: ["coarse", "balanced", "fine"] },
  default_executor: { type: "string", enum: ["dsh", "claude", "codex"] },
  strict_delegate: {
    type: "boolean",
    default: true,
    description:
      "Hook guard: deny direct AGY code edits outside Brain artifacts (default true). " +
      "Hot-reloaded by dist/hook-guard.mjs; env GEMINIRON_STRICT_DELEGATE wins.",
  },
  poll_guard_enabled: {
    type: "boolean",
    default: true,
    description:
      "Hook guard: block raw executor log reads and poll loops (default true). " +
      "Hot-reloaded by dist/hook-guard.mjs; env GEMINIRON_POLL_GUARD_DISABLE wins (inverted).",
  },
  context_warn_pct: { type: "integer", minimum: 30, maximum: 90 },
  context_critical_pct: { type: "integer", minimum: 40, maximum: 98 },
  ttl_warning_enabled: { type: "boolean" },
  ttl_warning_minutes: { type: "integer", minimum: 1, maximum: 30 },
  language: { type: "string", enum: ["auto", "zh", "en"] },
  developer_tools_enabled: {
    type: "boolean",
    default: false,
    description:
      "Expose developer-only cockpit controls (default false; persisted in config.json).",
  },
  sidebar_title_status: {
    type: "boolean",
    default: true,
    description:
      "Show live job-status prefixes (⚡/🔴/🔔) on left-sidebar conversation titles.",
  },
  reset: {
    type: "boolean",
    default: false,
    description:
      "When true, restore every non-env-locked setting to its default instead of applying the patch.",
  },
};

export const DASHBOARD_FALLBACK_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Agent Flow</title>
  <style>
    body { margin: 0; font: 14px/1.5 system-ui, sans-serif; color: #e5e7eb; background: #111827; }
    main { max-width: 640px; margin: 48px auto; padding: 24px; border: 1px solid #374151; border-radius: 12px; }
    h1 { margin: 0 0 8px; font-size: 20px; }
    p { margin: 0; color: #9ca3af; }
  </style>
</head>
<body>
  <main>
    <h1>Agent Flow</h1>
    <p>The dashboard UI bundle is not installed yet. Re-run the plugin publish step to build <code>dist/ui/dashboard.html</code>.</p>
  </main>
</body>
</html>
`;

const DISPATCH_PROPERTIES = {
  executor: {
    type: "string",
    enum: ["dsh", "claude", "codex"],
    default: "dsh",
    description:
      "Which local agent CLI to invoke. Defaults to DeepSeek Harness (`dsh`) " +
      "when omitted; `claude` and `codex` remain available.",
  },
  prompt: {
    type: "string",
    description: "Self-contained task specification with goal, constraints, and acceptance checks.",
  },
  cwd: {
    type: "string",
    description: "Absolute path to the target project or subdirectory.",
  },
  role: {
    type: "string",
    enum: ["explorer", "implementer", "reviewer", "tester"],
    default: "implementer",
    description: "Task role. 'explorer' and 'reviewer' default to read_only mode.",
  },
  mode: {
    type: "string",
    enum: ["read_only", "workspace_write"],
    description: "Optional explicit sandbox override.",
  },
  use_worktree: {
    type: "boolean",
    default: false,
    description: "Run in an isolated Git worktree to prevent conflicts during parallel execution.",
  },
  timeout_sec: {
    type: "integer",
    default: 14400,
    minimum: 30,
    maximum: 86400,
    description: "Hard wall-clock timeout in seconds (30..86400; default 4 hours).",
  },
  idle_timeout_sec: {
    type: "integer",
    default: 1080,
    minimum: 0,
    maximum: 7200,
    description:
      "Idle-output timeout in seconds (default 1080 / 18 minutes; 60..7200, or 0 to " +
      "disable). Terminates the job when stdout/stderr stop growing for this long.",
  },
  model: {
    type: "string",
    description: "Optional model override; omit to use the CLI's configured default model.",
  },
  task_title: {
    type: "string",
    description: "Short human-readable title shown in the scheduler dashboard.",
  },
  batch_id: {
    type: "string",
    description: "Optional scheduler batch/group identifier shared by related jobs.",
  },
  phase: {
    type: "string",
    enum: ["explore", "plan", "execute", "review", "verify", "other"],
    description: "Workflow phase for scheduler grouping.",
  },
  depends_on: {
    type: "array",
    items: { type: "string" },
    description: "Job IDs this task depends on.",
  },
  assignment_reason: {
    type: "string",
    description: "Why this executor/role was chosen for the task.",
  },
};

export const TOOL_DEFINITIONS: Dict[] = [
  {
    name: "dispatch_task",
    description:
      "Asynchronously dispatch a codebase exploration, implementation, testing, or code-review task " +
      "to a local DeepSeek Harness (`dsh`, default), Claude Code, or Codex CLI executor. " +
      "Returns immediately with a job_id so long tasks never block or timeout.",
    inputSchema: {
      type: "object",
      properties: { ...DISPATCH_PROPERTIES, ...LOOP_PROPERTIES },
      required: ["prompt", "cwd"],
    },
  },
  {
    name: "wait_or_poll",
    description:
      "Wait up to 30 seconds for one or more dispatched jobs and return compact status, " +
      "concise summary, changed files, and diffstat.",
    inputSchema: {
      type: "object",
      properties: {
        job_ids: {
          type: "array",
          items: { type: "string" },
          description: "List of job IDs to check.",
        },
        wait_seconds: {
          type: "integer",
          default: 20,
          description: "Max seconds to block waiting for any running job to finish (0..30).",
        },
      },
      required: ["job_ids"],
    },
  },
  {
    name: "resume_task",
    description:
      "Continue a completed or failed job using its recorded session_id/thread_id so the local " +
      "executor keeps full prior context without re-explaining background.",
    inputSchema: {
      type: "object",
      properties: {
        job_id: { type: "string", description: "Previous job_id to continue." },
        prompt: { type: "string", description: "Follow-up instruction or fix request." },
        timeout_sec: {
          type: "integer",
          default: 14400,
          minimum: 30,
          maximum: 86400,
          description: "Hard wall-clock timeout in seconds (30..86400; default 4 hours).",
        },
        idle_timeout_sec: {
          type: "integer",
          default: 1080,
          minimum: 0,
          maximum: 7200,
          description:
            "Idle-output timeout in seconds (default 1080 / 18 minutes; 60..7200, or 0 to " +
            "disable). Terminates the job when stdout/stderr stop growing for this long.",
        },
        ...LOOP_PROPERTIES,
      },
      required: ["job_id", "prompt"],
    },
  },
  {
    name: "get_task_details",
    description:
      "Inspect bounded structured details for a job: status, exit code, telemetry, loop health, " +
      "objective diff scope, and the last message. `include_logs` (default false) or an explicit " +
      "`log_tail_lines > 0` opts into capped log tails (600 chars/line, ~8KB stdout / ~4KB stderr).",
    inputSchema: {
      type: "object",
      properties: {
        job_id: { type: "string" },
        include_diff: { type: "boolean", default: false },
        diff_max_lines: { type: "integer", default: 250 },
        include_logs: {
          type: "boolean",
          default: false,
          description: "Include bounded stdout/stderr tails (default false to keep the payload small).",
        },
        log_tail_lines: {
          type: "integer",
          default: 0,
          description: "Explicit >0 also enables bounded log tails (capped per line and in total).",
        },
      },
      required: ["job_id"],
    },
  },
  {
    name: "merge_worktree",
    description:
      "Check and apply changes from a finished worktree job cleanly back onto the target repository " +
      "without altering git commit history.",
    inputSchema: {
      type: "object",
      properties: {
        job_id: { type: "string" },
        cleanup: {
          type: "boolean",
          default: false,
          description: "If true and apply succeeds, remove the temporary worktree and branch.",
        },
      },
      required: ["job_id"],
    },
  },
  {
    name: "manage_job",
    description:
      "List recent jobs, cancel a running job, clean up a job's temporary worktree, or resolve a " +
      "terminal failure. `resolve` is Main-Brain-only: it marks a failed/timed-out job as resolved " +
      "in job metadata so the cockpit stops raising its attention (no manual user dismiss button).",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["list", "cancel", "cleanup_worktree", "resolve"],
        },
        job_id: { type: "string" },
        reason: {
          type: "string",
          description:
            "Only for action='resolve': why the failure is considered handled. Persisted on the job.",
        },
        limit: { type: "integer", default: 20 },
      },
      required: ["action"],
    },
  },
  {
    name: "open_dashboard",
    description:
      "Open the Agent Flow scheduler dashboard focused on a project. Pass project_root with the " +
      "current workspace root so the dashboard switches to and isolates that project. Pass " +
      'project_root="__all__" for the cross-project view, or omit it to keep the last active project.',
    inputSchema: {
      type: "object",
      properties: {
        project_root: {
          type: "string",
          description: "Absolute path of the project to focus, or '__all__' for all projects.",
        },
        cwd: {
          type: "string",
          description: "Alias for project_root; absolute path of the current workspace root.",
        },
        batch_id: {
          type: "string",
          description:
            "Optional scheduler batch to focus. Omit to focus the most recent batch; " +
            "pass '__all__' to show every batch in the project.",
        },
        job_id: { type: "string", description: "Optional job to select." },
        limit: { type: "integer", default: 40 },
      },
    },
    // Omitting `entrypoints` renders the app inline in the chat conversation with
    // automatic height resizing instead of opening a separate aux-pane tab.
    _meta: { ui: { resourceUri: DASHBOARD_URI } },
  },
  {
    name: "open_side_panel",
    description:
      "Open the unified Agent Flow side panel (aux pane) focused on a project or batch. This is " +
      "the single Side Panel cockpit, combining the scheduling topology with live Context & Usage " +
      "telemetry: conversations, component breakdown, alerts, per-turn cache, and historical " +
      "cost/usage windows. Every argument is optional, so the side pane's `+` menu can launch it " +
      "with `{}`; use open_dashboard only for the inline card.",
    inputSchema: {
      type: "object",
      properties: {
        project_root: {
          type: "string",
          description: "Absolute path of the project to focus, or '__all__' for all projects.",
        },
        cwd: {
          type: "string",
          description: "Alias for project_root; absolute path of the current workspace root.",
        },
        batch_id: {
          type: "string",
          description: "Optional scheduler batch to focus; '__all__' shows every batch.",
        },
        job_id: { type: "string", description: "Optional job to select." },
        conversation_id: {
          type: "string",
          description:
            "Optional conversation to pin the panel to. Omit to auto-follow the active conversation.",
        },
        auto_follow: {
          type: "boolean",
          description:
            "Follow the globally freshest conversation across every project. Ignore the sticky project_root filter.",
        },
        limit: { type: "integer", default: 40 },
      },
    },
    _meta: SIDE_PANEL_META,
  },
  {
    name: "app_get_dashboard_state",
    description: "App-only dashboard data endpoint for the Agent Flow UI.",
    inputSchema: {
      type: "object",
      properties: {
        limit: { type: "integer", default: 40, description: "Maximum number of jobs to return." },
        selected_job_id: { type: "string", description: "Optional job ID to include details for." },
        batch_id: { type: "string", description: "Optional scheduler batch ID filter." },
        project_root: {
          type: "string",
          description: "Absolute path of the project to focus, or '__all__' for all projects.",
        },
        scope: {
          type: "string",
          enum: ["session", "project"],
          description:
            "Session scope shows every task from one conversation across batches; project keeps legacy batch behaviour.",
        },
        conversation_id: {
          type: "string",
          description: "Conversation to scope to when scope='session'.",
        },
        auto_follow: {
          type: "boolean",
          description:
            "Follow the globally freshest live conversation across projects and scope to its project.",
        },
      },
    },
    _meta: { ui: { visibility: ["model", "app"] } },
  },
  {
    name: "app_job_action",
    description:
      "App-only dashboard action endpoint for unified cockpit state, 0-token granularity changes, " +
      "job details, cancellation, and worktree operations.",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: [
            "refresh",
            "cancel",
            "cleanup_worktree",
            "merge_worktree",
            "get_details",
            "set_granularity",
            "get_cockpit_state",
            "update_monitor_settings",
            "update_settings",
            "reset_settings",
            "probe_executors",
            "dismiss_attention",
            "report_pending",
            "dismiss_pending",
          ],
        },
        job_id: { type: "string" },
        pending_id: {
          type: "string",
          description:
            "Pending completion id (usually the job id) for report_pending/dismiss_pending; omit to act on the whole current session.",
        },
        pending_ids: {
          type: "array",
          items: { type: "string" },
          description:
            "Exact pending completion ids to report/dismiss in one merged wake-up. Omit to act on the whole current session.",
        },
        granularity: {
          type: "string",
          enum: ["coarse", "balanced", "fine"],
          description: "Task-splitting granularity for set_granularity (0 Gemini tokens).",
        },
        window: {
          type: "string",
          enum: ["5h", "since_reset", "today", "7d", "all"],
          description: "Context usage window for get_cockpit_state or update_monitor_settings.",
        },
        conversation_id: {
          type: "string",
          description: "Optional conversation to focus for get_cockpit_state.",
        },
        scope: {
          type: "string",
          enum: ["session", "project"],
          description:
            "Scope for cockpit/dashboard state. Side panel defaults to the current session.",
        },
        reset: {
          type: "boolean",
          default: false,
          description:
            "When true, update_settings restores every non-env-locked default instead of saving a patch.",
        },
        include_diff: { type: "boolean", default: true },
        cleanup: { type: "boolean", default: false },
        diff_max_lines: { type: "integer", default: 250 },
        log_tail_lines: { type: "integer", default: 80 },
        project_root: {
          type: "string",
          description: "Project scope for refresh; '__all__' for all projects.",
        },
        auto_follow: {
          type: "boolean",
          description:
            "Follow the globally freshest live conversation across projects and scope to its project.",
        },
        batch_id: { type: "string" },
        selected_job_id: { type: "string" },
        settings: {
          type: "object",
          description:
            "Partial unified settings patch for update_settings/update_monitor_settings, " +
            "including developer_tools_enabled.",
          properties: UNIFIED_SETTINGS_SCHEMA_PROPERTIES,
          additionalProperties: true,
        },
        node_id: {
          type: "string",
          description: "Optional folded topology node id for dismiss_attention.",
        },
        force_refresh: {
          type: "boolean",
          default: true,
          description: "Bypass the capability cache for probe_executors.",
        },
        limit: { type: "integer", default: 40 },
        surface: {
          type: "string",
          enum: ["inline", "side_panel"],
          default: "inline",
          description: "Which surface issued the action; echoed back so refreshes keep their surface.",
        },
      },
      required: ["action"],
    },
    _meta: { ui: { visibility: ["model", "app"] } },
  },
  {
    name: "app_context_monitor_action",
    description:
      "App-only Context & Usage telemetry endpoint for the unified Agent Flow side panel: " +
      "refresh and save settings with an optional conversation/window focus. It has no " +
      "side-panel entrypoint of its own; the panel always opens through open_side_panel.",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["refresh", "update_settings", "reset_settings"],
          description:
            "refresh returns a fresh payload; update_settings persists then returns one; " +
            "reset_settings restores every non-env-locked default.",
        },
        conversation_id: { type: "string" },
        window: {
          type: "string",
          enum: ["5h", "since_reset", "today", "7d", "all"],
        },
        project_root: { type: "string" },
        reset: {
          type: "boolean",
          default: false,
          description: "When true, restore every non-env-locked default instead of saving a patch.",
        },
        settings: {
          type: "object",
          description: "Partial settings patch for update_settings, including developer_tools_enabled.",
          properties: UNIFIED_SETTINGS_SCHEMA_PROPERTIES,
          additionalProperties: true,
        },
      },
      required: ["action"],
    },
    // Antigravity only registers tools whose visibility includes "model" in its
    // per-server registry, so an app-only tool is reported as disabled when the
    // UI calls it via app.callServerTool. Keep "model" alongside "app" so the
    // schema is materialized and the endpoint stays reachable from the app.
    _meta: { ui: { visibility: ["model", "app"] } },
  },
  {
    name: "app_trajectory_action",
    description:
      "App-only Trajectory and Statistics endpoint for the GeminIron side panel. " +
      "refresh returns the turn/step ledger plus whole-conversation stats read from the " +
      "AGY transcript; step_detail returns one row's text, thinking, tool args and result " +
      "on demand so the list payload stays small.",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["refresh", "step_detail", "executor_detail"],
          description:
            "refresh returns the paged ledger, stats and executor jobs; step_detail returns one row; " +
            "executor_detail returns one job's stdout/stderr.",
        },
        conversation_id: { type: "string" },
        project_root: { type: "string" },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 800,
          default: 160,
        },
        before_step: {
          type: "integer",
          description: "Return rows older than this step_index; used by load-earlier paging.",
        },
        step_index: {
          type: "integer",
          description: "Required for action=step_detail.",
        },
        job_id: {
          type: "string",
          description: "Required for action=executor_detail.",
        },
      },
      required: ["action"],
    },
    _meta: { ui: { visibility: ["model", "app"] } },
  },
];

/** Resolve the persisted state directory, honouring explicit overrides. */
export function resolveStateDir(): string {
  return resolveJobStateDir(process.env);
}

/** Create the state dir and stamp its package id when it is writable. */
export function ensureServerStateDir(stateDir: string): string {
  return ensureStateDir(stateDir);
}

function injectSurfaceMeta(html: string, surface: string): string {
  const tag = `<meta name="agent-flow-surface" content="${surface}">`;
  const existing = /<meta\s+name=["']agent-flow-surface["'][^>]*>/i.exec(html);
  if (existing) {
    return html.slice(0, existing.index) + tag + html.slice(existing.index + existing[0].length);
  }
  const head = /<head[^>]*>/i.exec(html);
  if (head) {
    return html.slice(0, head.index + head[0].length) + tag + html.slice(head.index + head[0].length);
  }
  return tag + html;
}

/**
 * Load the single-file MCP App bundle, with an inline fallback when absent.
 *
 * Both surfaces (inline and side panel) boot from the same
 * `dist/ui/dashboard.html` bundle; the surface is chosen at runtime from the
 * injected `agent-flow-surface` meta tag. `GEMINIRON_DASHBOARD_HTML` overrides
 * the bundle path.
 */
export function loadDashboardHtml(surface: string = "inline"): string {
  const override = process.env.GEMINIRON_DASHBOARD_HTML;
  const htmlPath = override
    ? path.resolve(expandHome(override))
    : path.join(PLUGIN_ROOT, "dist", "ui", "dashboard.html");
  let html = DASHBOARD_FALLBACK_HTML;
  try {
    if (fs.statSync(htmlPath).isFile()) {
      html = fs.readFileSync(htmlPath, "utf8");
    }
  } catch {
    // Missing/unreadable bundles fall back to the inline placeholder.
  }
  return injectSurfaceMeta(html, surface);
}

function expandHome(value: string): string {
  if (value === "~") {
    return process.env.HOME ?? value;
  }
  if (value.startsWith("~/")) {
    return path.join(process.env.HOME ?? "~", value.slice(2));
  }
  return value;
}

function dashboardPayload(
  manager: JobManager,
  options: {
    surface?: string;
    projectRoot?: string | null;
    cwd?: string | null;
    batchId?: string | null;
    jobId?: string | null;
    scope?: "session" | "project" | null;
    conversationId?: string | null;
    /** How `conversationId` was chosen; echoed so the UI knows not to re-pin. */
    conversationSource?: "explicit" | "host" | "bound" | "none";
    autoFollow?: boolean;
    /** A manual `+` open with no owner yet: paint "waiting to bind". */
    unbound?: boolean;
    /** Epoch seconds when that manual open happened. */
    openedAt?: number | null;
    limit?: number;
  } = {},
): Dict {
  const surface = options.surface ?? "inline";
  const projectArg = options.projectRoot || options.cwd || null;
  const conversationSource = options.conversationSource;
  const unbound = options.unbound === true;
  // A host/explicit conversation is authoritative: scope the dashboard to that
  // session so another conversation's jobs can never leak into the panel.
  const pinnedScope =
    options.scope === null || options.scope === undefined
      ? conversationSource === "explicit" || conversationSource === "host"
        ? "session"
        : null
      : options.scope;
  const state = manager.getDashboardState({
    limit: options.limit ?? 40,
    selectedJobId: options.jobId ?? null,
    batchId: options.batchId ?? null,
    projectRoot: projectArg,
    scope: pinnedScope,
    // The sentinel matches no real `origin_conversation_id`, so an unbound
    // panel's job list is genuinely empty rather than another session's work.
    conversationId: unbound
      ? UNBOUND_CONVERSATION_SENTINEL
      : options.conversationId ?? null,
    autoFollow: options.autoFollow === true,
  });
  const activeProject = state.active_project ?? {};
  const activeRoot = activeProject.project_root;
  if (projectArg && activeRoot && activeRoot !== ALL_PROJECTS_ROOT) {
    manager.saveActiveContext(activeRoot, activeProject.project_name, state.focus_batch_id);
  }
  state.surface = surface;
  const conversationId = unbound
    ? ""
    : state.session?.conversation_id ?? manager.currentConversationId();
  const resolvedSource = unbound
    ? "unbound"
    : conversationSource ??
      (options.conversationId ? "explicit" : conversationId ? "bound" : "none");
  if (state.session && typeof state.session === "object") {
    state.session.source = resolvedSource;
    state.session.pinned =
      !unbound &&
      (resolvedSource === "explicit" || resolvedSource === "host");
    state.session.unbound = unbound;
    state.session.opened_at = unbound ? options.openedAt ?? manager.now() : null;
    if (unbound) {
      state.session.conversation_id = null;
      state.session.title = null;
    }
    if (!Array.isArray(state.session.recent_sessions)) {
      state.session.recent_sessions = [];
    }
  }
  // Lazy stale-batch pruning makes existing zombie inbox entries (written by an
  // older release) disappear on the next cockpit refresh.
  pruneStalePendingCompletions(manager.stateDir, conversationId);
  const pending = pendingCompletionSummary(
    listPendingCompletions(manager.stateDir, conversationId),
  );
  state.pending_completions = pending;
  state.pending_completions_count = pending.length;
  const summary = {
    dashboard: surface === "side_panel" ? SIDE_PANEL_URI : DASHBOARD_URI,
    surface,
    active_project: activeProject,
    focus_batch_id: state.focus_batch_id,
    focus_job_id: state.focus_job_id,
    session: state.session ?? null,
    jobs: state.summary.total,
    running: state.summary.running,
    pending_completions: pending,
  };
  return { _content: summary, _structured: state };
}

function contextMonitorPayload(
  monitor: ContextMonitor,
  options: {
    conversationId?: string | null;
    window?: string | null;
    projectRoot?: string | null;
  } = {},
): Dict {
  const payload = monitor.snapshot(
    options.conversationId ?? null,
    options.window ?? null,
    options.projectRoot ?? null,
  ) as Dict;
  const context = payload.context;
  const summary = {
    surface: payload.surface,
    conversation_id: payload.active_conversation_id,
    title: context.title,
    total_used_tokens: context.total_used_tokens,
    window_limit: context.window_limit,
    used_pct: context.used_pct,
    free_space_tokens: context.free_space_tokens,
    alerts: payload.alerts.length,
    window: payload.window,
  };
  return { _content: summary, _structured: payload };
}

function trajectoryPayload(
  monitor: ContextMonitor,
  options: {
    conversationId?: string | null;
    projectRoot?: string | null;
    limit?: number;
    beforeStep?: number | null;
  } = {},
): Dict {
  const payload = monitor.trajectorySnapshot({
    conversationId: options.conversationId ?? null,
    projectRoot: options.projectRoot ?? null,
    limit: options.limit,
    beforeStep: options.beforeStep ?? null,
  });
  return {
    _content: {
      surface: payload.surface,
      conversation_id: payload.conversation_id,
      title: payload.title,
      total_steps: payload.total_steps,
      returned_steps: payload.returned_steps,
      truncated: payload.truncated,
      turns: payload.stats.turns,
      steps: payload.stats.steps,
      llm_ms: payload.stats.llm_ms,
      tool_ms: payload.stats.tool_ms,
      estimated: payload.stats.estimated,
      executors: payload.executors.length,
    },
    _structured: payload as unknown as Dict,
  };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

const HOST_CONVERSATION_KEYS = [
  "conversation_id",
  "conversationId",
  "cascade_id",
  "cascadeId",
  "session_id",
  "sessionId",
] as const;

function isRecord(value: unknown): value is Dict {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Extract a host-supplied conversation id from MCP tool-call metadata.
 *
 * Hosts differ: Antigravity may send `cascadeId`, other clients `session_id`,
 * and MCP Apps may nest the value under `_meta.ui`. Search a few levels while
 * still only trusting the known conversation keys.
 */
export function metaConversationId(meta: unknown, depth = 0): string | null {
  if (!isRecord(meta) || depth > 4) return null;
  for (const key of HOST_CONVERSATION_KEYS) {
    const value = meta[key];
    const id = normalizeConversationId(value);
    if (id) return id;
  }
  for (const value of Object.values(meta)) {
    if (isRecord(value)) {
      const nested = metaConversationId(value, depth + 1);
      if (nested) return nested;
    }
  }
  return null;
}

function toolCallMeta(req: Dict, params: Dict): Dict {
  const merged: Dict = {};
  for (const source of [req._meta, req.extra, params._meta, params.meta, params.extra]) {
    if (isRecord(source)) Object.assign(merged, source);
  }
  return merged;
}

function conversationFromArgs(args: Dict): string | null {
  for (const key of HOST_CONVERSATION_KEYS) {
    const id = normalizeConversationId(args[key]);
    if (id) return id;
  }
  return null;
}

function resolvePanelConversation(
  args: Dict,
  meta: Dict,
): { explicit: string | null; host: string | null } {
  const explicit = conversationFromArgs(args);
  const host = explicit ? null : metaConversationId(meta);
  return { explicit, host };
}

/** True when `open_side_panel` was called with real (non-empty) arguments. */
function hasPanelOpenArguments(args: Dict): boolean {
  for (const key of [
    "project_root",
    "projectRoot",
    "cwd",
    "batch_id",
    "batchId",
    "job_id",
    "jobId",
    "conversation_id",
    "conversationId",
    "cascade_id",
    "cascadeId",
    "session_id",
    "sessionId",
  ]) {
    const value = args[key];
    if (typeof value === "string" && value.trim()) return true;
  }
  // An explicit `auto_follow` request is a real instruction, not a bare `+`
  // open: the user deliberately asked to follow the live session.
  return args.auto_follow === true || args.autoFollow === true;
}

/**
 * Resolve the conversation that owns a model-initiated `open_side_panel`.
 *
 * Precedence: explicit argument → host `_meta` → fresh PreToolUse
 * `panel_open_intent`. The intent exists because Antigravity does not attach
 * `_meta.cascadeId` to aux-pane MCP calls: without it, Conversation A's own
 * panel stayed in global auto-follow and showed Conversation B.
 *
 * A bare `+`-menu open (`{}`) deliberately resolves nothing: it becomes an
 * honest `unbound` panel instead of inheriting another session.
 */
function resolveOpenPanelOwner(
  manager: JobManager,
  args: Dict,
  explicit: string | null,
  host: string | null,
): { conversationId: string | null; source: "explicit" | "host" | "none" } {
  if (explicit) return { conversationId: explicit, source: "explicit" };
  if (host) return { conversationId: host, source: "host" };
  if (!hasPanelOpenArguments(args)) {
    return { conversationId: null, source: "none" };
  }
  const intent = freshPanelOpenIntent(manager.stateDir, {
    now: manager.now(),
    projectRoot: args.project_root ?? args.projectRoot ?? args.cwd ?? null,
    batchId: args.batch_id ?? args.batchId ?? null,
  });
  if (intent) return { conversationId: intent.conversation_id, source: "host" };
  return { conversationId: null, source: "none" };
}

/**
 * Resolve the calling panel's conversation.
 *
 * This deliberately does NOT write `panel_active_session.json`: that file is
 * the *human prompt* signal used to auto-bind a manually opened (`+`) panel.
 * A tool call (even one carrying an explicit `conversation_id`) is not a human
 * prompt, and recording it here let Session B's `open_side_panel` hijack
 * Session A's `unbound` / `auto_follow` panel. An explicit id simply pins the
 * panel that called the tool; `panel_open_intent.json` covers model-initiated
 * opens that carry no `_meta.cascadeId`.
 */
function resolvePanelSession(
  args: Dict,
  meta: Dict,
): { explicit: string | null; host: string | null } {
  return resolvePanelConversation(args, meta);
}

/**
 * Start the idle sidebar-title reconciler with the manager's scoped
 * environment (never bare `process.env`). Returns null when explicitly
 * disabled via `GEMINIRON_SIDEBAR_TITLE_RECONCILE_DISABLE=1`.
 */
export function startManagedSidebarTitleReconciler(
  manager: JobManager,
): SidebarTitleReconcilerHandle | null {
  const env = manager.environment();
  if (env.GEMINIRON_SIDEBAR_TITLE_RECONCILE_DISABLE === "1") return null;
  return startSidebarTitleReconciler(manager.stateDir, { env });
}

export class MCPServer {
  readonly manager: JobManager;
  readonly monitor: ContextMonitor;

  constructor(manager: JobManager, monitor?: ContextMonitor | null) {
    this.manager = manager;
    this.monitor = monitor ?? new ContextMonitor({ stateDir: manager.stateDir });
    this.manager.setCockpitStateBuilder((options) =>
      buildCockpitState(this.manager, this.monitor, options),
    );
  }

  /**
   * A sidebar-title toggle must take effect immediately: fire a background
   * re-sync of every tracked conversation after the setting is persisted.
   *
   * The manager's own environment (not the bare process env) is authoritative
   * so tests and embedded hosts observe their configured state dir/env.
   */
  private syncSidebarTitlesIfPatched(patch: unknown): void {
    if (!isRecord(patch)) return;
    if (!("sidebar_title_status" in patch) && patch.reset !== true) return;
    void syncAllSidebarTitles(this.manager.stateDir, {
      env: this.manager.environment(),
    }).catch(() => undefined);
  }

  /** Build the effective settings summary echoed by update_settings. */
  private settingsSummary(settings: Dict): Dict {
    return {
      delegation_granularity: settings.delegation_granularity,
      default_executor: settings.default_executor,
      strict_delegate: settings.strict_delegate,
      poll_guard_enabled: settings.poll_guard_enabled,
      context_warn_pct: settings.context_warn_pct,
      context_critical_pct: settings.context_critical_pct,
      ttl_warning_enabled: settings.ttl_warning_enabled,
      ttl_warning_minutes: settings.ttl_warning_minutes,
      language: settings.language,
      developer_tools_enabled: settings.developer_tools_enabled,
      sidebar_title_status: settings.sidebar_title_status,
      env_overrides: settings.env_overrides ?? {},
    };
  }

  async handleRequest(req: Dict): Promise<Dict | null> {
    const reqId = req.id ?? null;
    const method = typeof req.method === "string" ? req.method : "";
    const params = req.params && typeof req.params === "object" ? req.params : {};

    // Notifications have no id and require no response.
    if (reqId === null || reqId === undefined) {
      return null;
    }

    try {
      if (method === "initialize") {
        const clientProto = params.protocolVersion || DEFAULT_PROTOCOL_VERSION;
        return MCPServer.ok(reqId, {
          protocolVersion: clientProto,
          capabilities: { tools: {}, resources: {} },
          serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
        });
      }
      if (method === "ping") {
        return MCPServer.ok(reqId, {});
      }
      if (method === "tools/list") {
        return MCPServer.ok(reqId, { tools: TOOL_DEFINITIONS });
      }
      if (method === "resources/list") {
        return MCPServer.ok(reqId, {
          resources: [
            {
              uri: DASHBOARD_URI,
              name: "Agent Flow",
              description: "Agent Flow living canvas for local executor jobs and batches.",
              mimeType: DASHBOARD_MIME_TYPE,
              _meta: { ui: { prefersBorder: false } },
            },
            {
              uri: SIDE_PANEL_URI,
              name: "Agent Flow Side Panel",
              description:
                "Unified Agent Flow cockpit: scheduling topology plus live Context & Usage telemetry.",
              mimeType: DASHBOARD_MIME_TYPE,
              _meta: { ui: { prefersBorder: false } },
            },
          ],
        });
      }
      if (method === "resources/read") {
        const uri = params.uri;
        let surface: string;
        if (uri === DASHBOARD_URI) {
          surface = "inline";
        } else if (uri === SIDE_PANEL_URI) {
          surface = "side_panel";
        } else {
          return MCPServer.err(reqId, -32002, `Resource not found: ${uri}`);
        }
        return MCPServer.ok(reqId, {
          contents: [
            {
              uri,
              mimeType: DASHBOARD_MIME_TYPE,
              text: loadDashboardHtml(surface),
              _meta: { ui: { prefersBorder: false } },
            },
          ],
        });
      }
      if (method === "prompts/list") {
        return MCPServer.ok(reqId, { prompts: [] });
      }
      if (method === "tools/call") {
        const name = params.name ?? "";
        const args = params.arguments && typeof params.arguments === "object" ? params.arguments : {};
        const result = await this.callTool(name, args, toolCallMeta(req, params));
        if (
          result &&
          typeof result === "object" &&
          result._content !== null &&
          result._content !== undefined &&
          result._structured !== null &&
          result._structured !== undefined
        ) {
          return MCPServer.ok(reqId, {
            content: [{ type: "text", text: JSON.stringify(result._content, null, 2) }],
            structuredContent: result._structured,
            isError: result._isError === true,
          });
        }
        return MCPServer.ok(reqId, {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
          isError: result && typeof result === "object" && result._isError === true,
        });
      }
      return MCPServer.err(reqId, -32601, `Method not found: ${method}`);
    } catch (error) {
      if (method === "tools/call") {
        return MCPServer.ok(reqId, {
          content: [{ type: "text", text: `Tool error: ${errorMessage(error)}` }],
          isError: true,
        });
      }
      return MCPServer.err(reqId, -32000, errorMessage(error));
    }
  }

  async callTool(name: string, args: Dict, meta: Dict = {}): Promise<any> {
    const { explicit: explicitConversationId, host: hostMetaConversationId } =
      resolvePanelSession(args, meta);
    const autoFollow = args.auto_follow === true || args.autoFollow === true;
    // Auto-follow is global by definition. When no conversation_id argument was
    // passed, a host-derived _meta id (cascadeId/conversationId/...) must not
    // pin the panel to its originating conversation; otherwise the freshest
    // session in another project can never win. Host _meta still applies to
    // ordinary non-auto reads.
    const hostConversationId =
      autoFollow && !explicitConversationId ? null : hostMetaConversationId;
    const requestedConversationId = explicitConversationId ?? hostConversationId;
    if (name === "dispatch_task") {
      const result = this.manager.dispatchTask({
        executor: args.executor,
        prompt: args.prompt,
        cwd: args.cwd,
        role: args.role ?? "implementer",
        mode: args.mode ?? null,
        useWorktree: Boolean(args.use_worktree ?? false),
        timeoutSec: Number(args.timeout_sec ?? 14400),
        model: args.model ?? null,
        taskTitle: args.task_title ?? null,
        batchId: args.batch_id ?? null,
        phase: args.phase ?? null,
        dependsOn: args.depends_on ?? null,
        assignmentReason: args.assignment_reason ?? null,
        idleTimeoutSec: args.idle_timeout_sec !== null && args.idle_timeout_sec !== undefined
          ? Number(args.idle_timeout_sec)
          : null,
        maxConsecutiveErrors: args.max_consecutive_errors ?? null,
        maxTurns: args.max_turns ?? null,
        allowedPaths: args.allowed_paths ?? null,
        // Only an explicit tool argument may claim the wake origin. Host
        // transport metadata is used for panel focus, never for wake routing.
        originConversationId: explicitConversationId ?? this.manager.currentConversationId(),
      });
      const pending = pendingCompletionSummary(
        listPendingCompletions(
          this.manager.stateDir,
          explicitConversationId ?? this.manager.currentConversationId(),
        ),
      );
      if (pending.length > 0) {
        result.pending_completions = pending;
      }
      return result;
    }
    if (name === "wait_or_poll") {
      const jobs = await this.manager.waitOrPoll(args.job_ids, args.wait_seconds ?? 20);
      return { jobs };
    }
    if (name === "resume_task") {
      return this.manager.resumeTask({
        jobId: args.job_id,
        prompt: args.prompt,
        timeoutSec: Number(args.timeout_sec ?? 14400),
        taskTitle: args.task_title ?? null,
        batchId: args.batch_id ?? null,
        phase: args.phase ?? null,
        idleTimeoutSec: args.idle_timeout_sec !== null && args.idle_timeout_sec !== undefined
          ? Number(args.idle_timeout_sec)
          : null,
        maxConsecutiveErrors: args.max_consecutive_errors ?? null,
        maxTurns: args.max_turns ?? null,
        allowedPaths: args.allowed_paths ?? null,
        originConversationId: this.manager.currentConversationId(),
      });
    }
    if (name === "get_task_details") {
      return this.manager.get_task_details(args.job_id, {
        includeDiff: Boolean(args.include_diff ?? false),
        diffMaxLines: Number(args.diff_max_lines ?? 250),
        includeLogs: Boolean(args.include_logs ?? false),
        logTailLines:
          args.log_tail_lines !== undefined && args.log_tail_lines !== null
            ? Number(args.log_tail_lines)
            : undefined,
      });
    }
    if (name === "merge_worktree") {
      return this.manager.mergeWorktree(args.job_id, Boolean(args.cleanup ?? false));
    }
    if (name === "manage_job") {
      return this.manager.manageJob(
        args.action,
        args.job_id ?? null,
        Number(args.limit ?? 20),
        { reason: args.reason ?? null },
      );
    }
    if (name === "open_dashboard" || name === "open_side_panel") {
      // The side panel must bind to the conversation that actually owns it. A
      // bare `+`-menu open gets no owner and stays honestly `unbound` instead of
      // showing whichever conversation auto-follow happens to pick.
      const sidePanel = name === "open_side_panel";
      const owner = sidePanel
        ? resolveOpenPanelOwner(
            this.manager,
            args,
            explicitConversationId,
            hostConversationId,
          )
        : {
            conversationId: requestedConversationId,
            source: explicitConversationId
              ? ("explicit" as const)
              : hostConversationId
                ? ("host" as const)
                : ("none" as const),
          };
      // Any ownerless side panel is unbound. A non-bare model-initiated open
      // without an explicit argument, host `_meta`, or fresh PreToolUse intent
      // must never fall back to auto-follow: that silently leaked whichever
      // session happened to be active into another conversation's panel.
      const unbound = sidePanel && owner.conversationId === null;
      const openedAt = unbound ? this.manager.now() : null;
      return dashboardPayload(this.manager, {
        surface: sidePanel ? "side_panel" : "inline",
        projectRoot: args.project_root ?? null,
        cwd: args.cwd ?? null,
        batchId: args.batch_id ?? null,
        jobId: args.job_id ?? null,
        scope: sidePanel || owner.conversationId ? "session" : args.scope ?? null,
        conversationId: owner.conversationId,
        conversationSource: owner.source,
        unbound,
        openedAt,
        // A bare manual open must not leak the sticky project's jobs either: the
        // scope is the unbound sentinel, and auto-follow only starts after the
        // user picks a session or turns on "Follow active session".
        autoFollow: unbound ? false : autoFollow,
        limit: Number(args.limit ?? 40),
      });
    }
    if (name === "app_get_dashboard_state") {
      const unboundSinceRaw = args.unbound_since;
      const unboundSince =
        typeof unboundSinceRaw === "number" && Number.isFinite(unboundSinceRaw)
          ? unboundSinceRaw
          : null;
      const requestIsUnbound = unboundSince !== null && !requestedConversationId;
      const boundPanel = requestIsUnbound
        ? panelActivitySince(this.manager.stateDir, unboundSince)
        : null;
      const unbound = requestIsUnbound && boundPanel === null;
      const dashboardSource = explicitConversationId
        ? "explicit"
        : hostConversationId || boundPanel
          ? "host"
          : null;
      const autoTarget =
        !unbound && autoFollow && !requestedConversationId
          ? resolveAutoFollowTarget(this.manager, this.monitor, {
              fallbackProjectRoot: args.project_root ?? null,
            })
          : null;
      const effectiveConversationId = unbound
        ? null
        : requestedConversationId ??
          boundPanel?.conversation_id ??
          autoTarget?.conversationId ??
          null;
      const effectiveProjectRoot = unbound
        ? args.project_root ?? null
        : boundPanel?.project_root ?? autoTarget?.projectRoot ?? args.project_root ?? null;
      const state = this.manager.getDashboardState({
        limit: Number(args.limit ?? 40),
        selectedJobId: args.selected_job_id ?? null,
        batchId: args.batch_id ?? null,
        // Auto-follow ignores the sticky project filter; the resolved session's
        // own project scopes the jobs/project header instead.
        projectRoot: effectiveProjectRoot,
        scope:
          args.scope ??
          (dashboardSource || effectiveConversationId || autoFollow || unbound
            ? "session"
            : null),
        conversationId: unbound
          ? UNBOUND_CONVERSATION_SENTINEL
          : effectiveConversationId,
        autoFollow: !unbound && autoFollow && !effectiveConversationId,
      });
      if (unbound && state.session && typeof state.session === "object") {
        state.session.conversation_id = null;
        state.session.title = null;
      }
      if (state.session && typeof state.session === "object") {
        state.session.source = unbound
          ? "unbound"
          : dashboardSource ??
            autoTarget?.source ??
            (state.session.conversation_id ? "bound" : "none");
        state.session.pinned = !unbound && dashboardSource !== null;
        state.session.unbound = unbound;
        state.session.opened_at = unbound ? unboundSince : null;
        state.session.auto_follow = !unbound && autoFollow && dashboardSource === null;
        state.session.project_root = effectiveProjectRoot;
        if (!Array.isArray(state.session.recent_sessions)) {
          state.session.recent_sessions = [];
        }
      }
      if ((autoFollow || unbound) && dashboardSource === null) {
        // The header switcher is fed from cockpit reads, but the dashboard
        // endpoint should expose the same cross-project list for parity.
        const cockpit = buildCockpitState(this.manager, this.monitor, {
          projectRoot: args.project_root ?? null,
          conversationId: requestedConversationId,
          hostConversationId,
          scope: "session",
          limit: Number(args.limit ?? 40),
          autoFollow: unbound ? false : true,
          unboundSince: unbound ? unboundSince : null,
        });
        if (state.session && typeof state.session === "object") {
          state.session.recent_sessions = cockpit.session.recent_sessions;
        }
      }
      const summary = {
        generated_at: state.generated_at,
        active_project: state.active_project ?? null,
        jobs: state.summary.total,
        running: state.summary.running,
      };
      return { _content: summary, _structured: state };
    }
    if (name === "app_job_action") {
      if (args.action === "report_pending" || args.action === "dismiss_pending") {
        const rawConversationId =
          requestedConversationId ?? this.manager.currentConversationId();
        const conversationId =
          typeof rawConversationId === "string" && rawConversationId.trim()
            ? rawConversationId.trim()
            : null;
        const rawPendingId = args.pending_id ?? args.pendingId ?? args.job_id ?? null;
        const pendingId =
          typeof rawPendingId === "string" && rawPendingId.trim()
            ? rawPendingId.trim()
            : null;
        const rawPendingIds = args.pending_ids ?? args.pendingIds;
        const pendingIds = Array.isArray(rawPendingIds)
          ? rawPendingIds
              .map((value) => String(value ?? "").trim())
              .filter(Boolean)
          : [];
        let outcome: {
          ok: boolean;
          reported?: Array<Record<string, any>>;
          confirmed?: Array<Record<string, any>>;
          detail?: string;
        };
        try {
          if (args.action === "report_pending") {
            const reported = await reportPendingCompletions({
              stateDir: this.manager.stateDir,
              conversationId,
              id: pendingId,
              ids: pendingIds,
            });
            outcome = {
              ok: reported.ok,
              reported: pendingCompletionSummary(reported.reported),
              detail: reported.detail,
            };
          } else {
            // Never clear every conversation's inbox: without a conversation
            // the caller must name explicit ids.
            if (!conversationId && !pendingId && pendingIds.length === 0) {
              outcome = {
                ok: false,
                confirmed: [],
                detail:
                  "conversation_id or pending_id/pending_ids is required to dismiss pending completions",
              };
            } else {
              const confirmed = confirmPendingCompletions(this.manager.stateDir, {
                conversationId,
                id: pendingId,
                ids: pendingIds,
                confirmedBy: "dismissed",
              });
              if (confirmed.length > 0) {
                void syncSidebarTitleForConversation(
                  this.manager.stateDir,
                  conversationId,
                  { env: this.manager.environment() },
                );
              }
              outcome = {
                ok: true,
                confirmed: pendingCompletionSummary(confirmed),
                detail: confirmed.length ? "dismissed" : "no pending completions",
              };
            }
          }
        } catch (error) {
          outcome = { ok: false, detail: errorMessage(error) };
        }
        const cockpitState = buildCockpitState(this.manager, this.monitor, {
          projectRoot: args.project_root ?? null,
          batchId: args.batch_id ?? null,
          window: args.window ?? null,
          conversationId: explicitConversationId,
          hostConversationId,
          limit: Number(args.limit ?? 40),
          selectedJobId: args.selected_job_id ?? null,
        });
        return {
          _content: {
            ...outcome,
            ok: outcome.ok,
            action: args.action,
            conversation_id: conversationId,
            pending_ids: pendingIds,
          },
          _structured: cockpitState,
          _isError: outcome.ok !== true,
        };
      }
      if (args.action === "get_cockpit_state") {
        const unboundSinceRaw = args.unbound_since;
        const unboundSince =
          typeof unboundSinceRaw === "number" && Number.isFinite(unboundSinceRaw)
            ? unboundSinceRaw
            : null;
        const cockpitState = buildCockpitState(this.manager, this.monitor, {
          projectRoot: args.project_root ?? null,
          batchId: args.batch_id ?? null,
          window: args.window ?? null,
          conversationId: explicitConversationId,
          hostConversationId,
          scope: args.scope ?? null,
          limit: Number(args.limit ?? 40),
          selectedJobId: args.selected_job_id ?? null,
          autoFollow,
          unboundSince:
            unboundSince !== null && !explicitConversationId && !hostConversationId
              ? unboundSince
              : null,
        });
        return {
          _content: {
            ok: true,
            priority_state: cockpitState.priority_state,
            jobs: cockpitState.dashboard.summary.total,
          },
          _structured: cockpitState,
        };
      }
      if (
        args.action === "update_settings" ||
        args.action === "update_monitor_settings" ||
        args.action === "reset_settings"
      ) {
        const settingsPatch = args.settings;
        const wantsReset =
          args.reset === true ||
          args.action === "reset_settings" ||
          (isRecord(settingsPatch) && settingsPatch.reset === true);
        if (
          !wantsReset &&
          (typeof settingsPatch !== "object" ||
            settingsPatch === null ||
            Array.isArray(settingsPatch))
        ) {
          return {
            ok: false,
            action: args.action,
            error: "settings must be an object.",
            _isError: true,
          };
        }
        try {
          const effectivePatch: Dict = isRecord(settingsPatch) ? settingsPatch : {};
          let savedSettings;
          if (wantsReset) {
            resetUnifiedSettings(this.manager.stateDir, {
              env: this.manager.environment(),
              pluginRoot: this.manager.pluginRoot,
            });
            savedSettings = this.monitor.loadSettings({
              env: this.manager.environment(),
              pluginRoot: this.manager.pluginRoot,
            });
          } else {
            savedSettings = this.monitor.updateSettings(effectivePatch);
          }
          this.syncSidebarTitlesIfPatched(
            wantsReset ? { ...effectivePatch, reset: true } : effectivePatch,
          );
          const cockpitState = buildCockpitState(this.manager, this.monitor, {
            projectRoot: args.project_root ?? null,
            batchId: args.batch_id ?? null,
            window: args.window ?? null,
            conversationId: explicitConversationId,
            hostConversationId,
            scope: args.scope ?? null,
            limit: Number(args.limit ?? 40),
            selectedJobId: args.selected_job_id ?? null,
          });
          // Re-read through the same precedence the cockpit uses. The snapshot
          // is authoritative (it already applies env overrides); only fill in a
          // patched key that the monitor persisted but the snapshot omitted.
          const settings: Dict = { ...cockpitState.settings };
          for (const key of Object.keys(effectivePatch)) {
            if (!(key in settings) && key in savedSettings) {
              settings[key] = (savedSettings as Dict)[key];
            }
          }
          cockpitState.settings = settings;
          if (cockpitState.context && typeof cockpitState.context === "object") {
            cockpitState.context.settings = {
              ...(cockpitState.context.settings ?? {}),
              ...settings,
            };
          }
          cockpitState.default_executor = String(settings.default_executor ?? "dsh");
          cockpitState.delegation_granularity = String(
            settings.delegation_granularity ?? "balanced",
          );
          const settingsSummary = this.settingsSummary(settings);
          return {
            ok: true,
            action: args.action,
            reset: wantsReset,
            settings,
            settings_summary: settingsSummary,
            _content: {
              ok: true,
              action: args.action,
              reset: wantsReset,
              settings,
              settings_summary: settingsSummary,
              default_executor: cockpitState.default_executor,
              delegation_granularity: cockpitState.delegation_granularity,
              priority_state: cockpitState.priority_state,
              jobs: cockpitState.dashboard.summary.total,
            },
            _structured: cockpitState,
          };
        } catch (error) {
          return {
            ok: false,
            action: args.action,
            error: errorMessage(error),
            _isError: true,
          };
        }
      }
      if (args.action === "probe_executors") {
        try {
          const capabilities = await probeEnvironmentCapabilitiesAsync({
            forceRefresh: args.force_refresh !== false,
            env: this.manager.environment(),
            stateDir: this.manager.stateDir,
            pluginRoot: this.manager.pluginRoot,
            defaultExecutor: this.manager.getDefaultExecutor(),
          });
          const cockpitState = buildCockpitState(this.manager, this.monitor, {
            projectRoot: args.project_root ?? null,
            batchId: args.batch_id ?? null,
            window: args.window ?? null,
            conversationId: explicitConversationId,
            hostConversationId,
            scope: args.scope ?? null,
            limit: Number(args.limit ?? 40),
            selectedJobId: args.selected_job_id ?? null,
          });
          cockpitState.executors = capabilities.executors ?? [];
          cockpitState.capabilities = capabilities;
          return {
            ok: true,
            action: "probe_executors",
            executors: capabilities.executors ?? [],
            capabilities,
            _content: {
              ok: true,
              action: "probe_executors",
              executors: capabilities.executors ?? [],
              capabilities,
            },
            _structured: cockpitState,
          };
        } catch (error) {
          return {
            ok: false,
            action: "probe_executors",
            error: errorMessage(error),
            _isError: true,
          };
        }
      }
      if (args.action === "dismiss_attention") {
        const jobId = String(args.job_id ?? "").trim();
        if (!jobId) {
          return {
            ok: false,
            action: "dismiss_attention",
            error: "job_id is required for dismiss_attention.",
            _isError: true,
          };
        }
        try {
          // Auto-follow dismissal must target the live panel session, not the
          // wake-routing binding (which may be stale for a new conversation).
          const conversationId =
            requestedConversationId ??
            this.manager.resolveAutoFollowConversation(args.project_root ?? null);
          const dismissed = dismissAttention(this.manager.stateDir, {
            jobId,
            nodeId: args.node_id ?? null,
            conversationId,
            dismissedAt: this.manager.now(),
          });
          const cockpitState = buildCockpitState(this.manager, this.monitor, {
            projectRoot: args.project_root ?? null,
            batchId: args.batch_id ?? null,
            window: args.window ?? null,
            conversationId,
            scope: args.scope ?? null,
            limit: Number(args.limit ?? 40),
            selectedJobId: args.selected_job_id ?? null,
          });
          return {
            ok: true,
            action: "dismiss_attention",
            dismissed,
            attention_open_count: cockpitState.attention_open_count,
            _content: {
              ok: true,
              action: "dismiss_attention",
              dismissed,
              attention_open_count: cockpitState.attention_open_count,
            },
            _structured: cockpitState,
          };
        } catch (error) {
          return {
            ok: false,
            action: "dismiss_attention",
            error: errorMessage(error),
            _isError: true,
          };
        }
      }
      // `refresh` is the side panel's dashboard poll. Auto-follow must resolve
      // against the monitor too (jobs.ts alone has no transcript scan), so a
      // Project B hook/transcript immediately replaces the sticky Project A.
      const unboundSinceRaw = args.unbound_since;
      const unboundSince =
        typeof unboundSinceRaw === "number" && Number.isFinite(unboundSinceRaw)
          ? unboundSinceRaw
          : null;
      const requestIsUnbound = unboundSince !== null && !requestedConversationId;
      // A manual `+` panel has no owner until the live tracker shows activity
      // after the open. Until then it must return zero jobs, never another
      // session's dashboard (that was the whole cross-session leak).
      const boundPanel = requestIsUnbound
        ? panelActivitySince(this.manager.stateDir, unboundSince)
        : null;
      const unbound = requestIsUnbound && boundPanel === null;
      const autoTarget =
        !unbound && autoFollow && !requestedConversationId && args.action === "refresh"
          ? resolveAutoFollowTarget(this.manager, this.monitor, {
              fallbackProjectRoot: args.project_root ?? null,
              window: args.window ?? null,
            })
          : null;
      const effectiveProjectRoot =
        boundPanel?.project_root ?? autoTarget?.projectRoot ?? args.project_root ?? null;
      const effectiveConversationId = unbound
        ? UNBOUND_CONVERSATION_SENTINEL
        : requestedConversationId ??
          boundPanel?.conversation_id ??
          autoTarget?.conversationId ??
          null;
      const result = this.manager.appJobAction({
        action: args.action,
        jobId: args.job_id ?? null,
        granularity: args.granularity ?? null,
        includeDiff: Boolean(args.include_diff ?? true),
        cleanup: Boolean(args.cleanup ?? false),
        diffMaxLines: Number(args.diff_max_lines ?? 250),
        logTailLines: Number(args.log_tail_lines ?? 80),
        surface: args.surface ?? "inline",
        projectRoot: effectiveProjectRoot,
        batchId: args.batch_id ?? null,
        selectedJobId: args.selected_job_id ?? null,
        limit: Number(args.limit ?? 40),
        window: args.window ?? null,
        conversationId: effectiveConversationId,
        scope: args.scope ?? null,
        settings: args.settings ?? null,
        nodeId: args.node_id ?? null,
        forceRefresh: args.force_refresh !== false,
        autoFollow: !unbound && autoFollow && !effectiveConversationId,
        unboundSince: unbound ? unboundSince : null,
      });
      if (isRecord(result?._structured)) {
        const dashboardState = result._structured as Dict;
        if (isRecord(dashboardState.session)) {
          if (unbound) {
            dashboardState.session.conversation_id = null;
            dashboardState.session.title = null;
            dashboardState.session.source = "unbound";
            dashboardState.session.pinned = false;
            dashboardState.session.unbound = true;
            dashboardState.session.opened_at = unboundSince;
          } else {
            // Bound by fresh tracker activity: pin it so the panel stops
            // showing the "waiting to bind" card on the very next paint.
            dashboardState.session.unbound = false;
            dashboardState.session.opened_at = null;
            if (boundPanel) {
              dashboardState.session.conversation_id =
                boundPanel.conversation_id;
              dashboardState.session.source = "host";
              dashboardState.session.pinned = true;
            }
          }
        }
      }
      return result;
    }
    if (name === "app_context_monitor_action") {
      const action = args.action;
      if (action === "update_settings") {
        if (
          args.reset === true ||
          (isRecord(args.settings) && args.settings.reset === true)
        ) {
          resetUnifiedSettings(this.manager.stateDir, {
            env: this.manager.environment(),
            pluginRoot: this.manager.pluginRoot,
          });
          this.syncSidebarTitlesIfPatched({ reset: true });
        } else {
          this.monitor.updateSettings(args.settings ?? {});
          this.syncSidebarTitlesIfPatched(args.settings);
        }
      } else if (action === "reset_settings") {
        resetUnifiedSettings(this.manager.stateDir, {
          env: this.manager.environment(),
          pluginRoot: this.manager.pluginRoot,
        });
        this.syncSidebarTitlesIfPatched({ reset: true });
      } else if (action !== "refresh") {
        throw new Error(`Unknown context monitor action: ${action}`);
      }
      return contextMonitorPayload(this.monitor, {
        conversationId: requestedConversationId,
        window: args.window ?? null,
        projectRoot: args.project_root ?? null,
      });
    }
    if (name === "app_trajectory_action") {
      const action = args.action;
      if (action === "refresh") {
        return trajectoryPayload(this.monitor, {
          conversationId: requestedConversationId,
          projectRoot: args.project_root ?? null,
          limit: Number(args.limit ?? 160),
          beforeStep:
            args.before_step === null || args.before_step === undefined
              ? null
              : Number(args.before_step),
        });
      }
      if (action === "step_detail") {
        const conversationId = String(requestedConversationId ?? "");
        const stepIndex = Number(args.step_index);
        if (!conversationId) {
          throw new Error("step_detail requires conversation_id");
        }
        if (!Number.isFinite(stepIndex)) {
          throw new Error("step_detail requires step_index");
        }
        const detail = this.monitor.trajectoryStepDetail(conversationId, Math.trunc(stepIndex));
        if (detail === null) {
          throw new Error(`Unknown trajectory step: ${conversationId}#${stepIndex}`);
        }
        return {
          _content: {
            surface: detail.surface,
            conversation_id: detail.conversation_id,
            step_index: detail.step_index,
            kind: detail.kind,
            label: detail.label,
            text_len: detail.text.length,
            thinking_len: detail.thinking.length,
            tool_calls: detail.tool_calls.length,
          },
          _structured: detail as unknown as Dict,
        };
      }
      if (action === "executor_detail") {
        const jobId = String(args.job_id ?? "");
        if (!jobId) {
          throw new Error("executor_detail requires job_id");
        }
        const detail = this.monitor.trajectoryExecutorDetail(jobId);
        if (detail === null) {
          throw new Error(`Unknown executor job: ${jobId}`);
        }
        return {
          _content: {
            surface: detail.surface,
            job_id: detail.job_id,
            stdout_len: detail.stdout.length,
            stderr_len: detail.stderr.length,
            truncated: detail.truncated,
          },
          _structured: detail as unknown as Dict,
        };
      }
      throw new Error(`Unknown trajectory action: ${action}`);
    }
    throw new Error(`Unknown tool: ${name}`);
  }

  static ok(reqId: any, result: Dict): Dict {
    return { jsonrpc: "2.0", id: reqId, result };
  }

  static err(reqId: any, code: number, message: string): Dict {
    return { jsonrpc: "2.0", id: reqId, error: { code, message } };
  }
}

async function writeResponse(response: Dict): Promise<void> {
  const payload = `${JSON.stringify(response)}\n`;
  if (!process.stdout.write(payload)) {
    await new Promise<void>((resolve) => process.stdout.once("drain", resolve));
  }
}

export async function main(): Promise<void> {
  // A disconnected client closes stdout before the next write lands; exit
  // quietly instead of crashing the process with an unhandled EPIPE.
  process.stdout.on("error", (err) => {
    if ((err as NodeJS.ErrnoException).code === "EPIPE") {
      process.exit(0);
    }
  });

  const manager = new JobManager(ensureStateDir(resolveStateDir()));
  const server = new MCPServer(manager);
  const bridge = new CockpitHttpBridge(manager, server.monitor);
  let notifier: NotifierHandle | null = null;
  // Same boolean vocabulary as the hook guard (`1/true/on/yes` vs
  // `0/false/off/no`); an unparsable value keeps the notifier enabled.
  if (normalizeBooleanSetting(process.env.GEMINIRON_NOTIFIER_DISABLE) !== true) {
    notifier = startNotifier({
      stateDir: manager.stateDir,
      log: (line) => process.stderr.write(`${line}\n`),
    });
  }
  // Idle reconciliation (兜底巡检): the startup pass repairs stale persisted
  // `⚡ `/`🔴 `/`🔔 ` prefixes left by a crash, and the periodic loop retries
  // dirty conversations once the language server is reachable again.
  const sidebarReconciler = startManagedSidebarTitleReconciler(manager);
  let shuttingDown = false;
  const shutdown = async (code = 0): Promise<void> => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    sidebarReconciler?.stop();
    notifier?.stop();
    try {
      await bridge.stop();
    } catch {
      // Shutdown must never mask the original exit path.
    }
    process.exit(code);
  };
  process.once("SIGINT", () => {
    void shutdown(0);
  });
  process.once("SIGTERM", () => {
    void shutdown(0);
  });
  if (bridge.enabled) {
    try {
      await bridge.start();
    } catch (error) {
      process.stderr.write(`[geminiron] cockpit bridge disabled: ${errorMessage(error)}\n`);
    }
  }
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  for await (const rawLine of rl) {
    const line = rawLine.trim();
    if (!line) {
      continue;
    }
    let response: Dict | null;
    try {
      const req = JSON.parse(line);
      response = await server.handleRequest(req);
    } catch (error) {
      response = {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: `Parse error: ${errorMessage(error)}` },
      };
    }
    if (response !== null) {
      await writeResponse(response);
    }
  }

  // stdin reached EOF and every queued request has resolved. Exit explicitly so
  // a lingering background job timer cannot keep the plugin process alive after
  // Antigravity disables or reloads it. Only the CLI stdio entrypoint reaches
  // this line; tests call `handleRequest` directly and never run `main()`.
  await shutdown(0);
}

function isEntrypoint(): boolean {
  // Bundled entrypoints are always `dist/server.mjs`; tests import this module
  // from `.test-dist`, so never start the stdio loop for an importing harness.
  const base = path.basename(process.argv[1] ?? "");
  return base === "server.mjs" && fileURLToPath(import.meta.url).endsWith("server.mjs");
}

if (isEntrypoint()) {
  void main();
}
