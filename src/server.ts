// Zero-dependency stdio MCP server exposing local Claude Code & Codex CLI executors.
//
// 1:1 port of `server/server.py`: newline-delimited JSON-RPC 2.0 over stdio,
// compact single-line responses, and snake_case wire payloads.

import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import * as readline from "node:readline";

import { ContextMonitor } from "./context_monitor";
import { buildCockpitState, CockpitHttpBridge } from "./cockpit_bridge";
import { startNotifier, type NotifierHandle } from "./notifier";
import {
  ALL_PROJECTS_ROOT,
  JobManager,
  ensureStateDir,
  resolveStateDir as resolveJobStateDir,
} from "./jobs";
import { PLUGIN_ROOT, SERVER_NAME, SERVER_VERSION } from "./constants";

type Dict = Record<string, any>;
type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

export const DEFAULT_PROTOCOL_VERSION = "2024-11-05";
export { SERVER_NAME, SERVER_VERSION };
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
    enum: ["claude", "codex"],
    description: "Which local agent CLI to invoke.",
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
      "to a local Claude Code (`claude -p`) or Codex CLI (`codex exec`) executor. Returns immediately " +
      "with a job_id so long tasks never block or timeout.",
    inputSchema: {
      type: "object",
      properties: { ...DISPATCH_PROPERTIES, ...LOOP_PROPERTIES },
      required: ["executor", "prompt", "cwd"],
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
      "Inspect longer summary output, bounded log tails, and optionally a bounded git diff " +
      "for a specific job on demand.",
    inputSchema: {
      type: "object",
      properties: {
        job_id: { type: "string" },
        include_diff: { type: "boolean", default: false },
        diff_max_lines: { type: "integer", default: 250 },
        log_tail_lines: { type: "integer", default: 60 },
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
    description: "List recent jobs, cancel a running job, or clean up a job's temporary worktree.",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["list", "cancel", "cleanup_worktree"],
        },
        job_id: { type: "string" },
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
          ],
        },
        job_id: { type: "string" },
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
        theme: {
          type: "string",
          enum: ["auto", "light", "dark"],
          description: "Optional persisted monitor theme for update_monitor_settings.",
        },
        include_diff: { type: "boolean", default: true },
        cleanup: { type: "boolean", default: false },
        diff_max_lines: { type: "integer", default: 250 },
        log_tail_lines: { type: "integer", default: 80 },
        project_root: {
          type: "string",
          description: "Project scope for refresh; '__all__' for all projects.",
        },
        batch_id: { type: "string" },
        selected_job_id: { type: "string" },
        settings: {
          type: "object",
          description: "Partial monitor settings patch for update_monitor_settings.",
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
          enum: ["refresh", "update_settings"],
          description: "refresh returns a fresh payload; update_settings persists then returns one.",
        },
        conversation_id: { type: "string" },
        window: {
          type: "string",
          enum: ["5h", "since_reset", "today", "7d", "all"],
        },
        project_root: { type: "string" },
        theme: {
          type: "string",
          enum: ["auto", "light", "dark"],
          description: "Optional persisted monitor theme.",
        },
        settings: {
          type: "object",
          description: "Partial settings patch for update_settings.",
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
];

/** Resolve the persisted state directory, honouring legacy overrides. */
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
 * injected `agent-flow-surface` meta tag. `GEMINIRON_DASHBOARD_HTML` (or the
 * legacy `LOCAL_EXECUTORS_DASHBOARD_HTML`) overrides the bundle path.
 */
export function loadDashboardHtml(surface: string = "inline"): string {
  const override =
    process.env.GEMINIRON_DASHBOARD_HTML || process.env.LOCAL_EXECUTORS_DASHBOARD_HTML;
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
    limit?: number;
  } = {},
): Dict {
  const surface = options.surface ?? "inline";
  const projectArg = options.projectRoot || options.cwd || null;
  const state = manager.getDashboardState({
    limit: options.limit ?? 40,
    selectedJobId: options.jobId ?? null,
    batchId: options.batchId ?? null,
    projectRoot: projectArg,
  });
  const activeProject = state.active_project ?? {};
  const activeRoot = activeProject.project_root;
  if (projectArg && activeRoot && activeRoot !== ALL_PROJECTS_ROOT) {
    manager.saveActiveContext(activeRoot, activeProject.project_name, state.focus_batch_id);
  }
  state.surface = surface;
  const summary = {
    dashboard: surface === "side_panel" ? SIDE_PANEL_URI : DASHBOARD_URI,
    surface,
    active_project: activeProject,
    focus_batch_id: state.focus_batch_id,
    focus_job_id: state.focus_job_id,
    jobs: state.summary.total,
    running: state.summary.running,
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

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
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
        const result = await this.callTool(name, args);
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
            isError: false,
          });
        }
        return MCPServer.ok(reqId, {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
          isError: false,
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

  async callTool(name: string, args: Dict): Promise<any> {
    if (name === "dispatch_task") {
      return this.manager.dispatchTask({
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
        originConversationId: this.manager.currentConversationId(),
      });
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
      });
    }
    if (name === "get_task_details") {
      return this.manager.getTaskDetails(args.job_id, {
        includeDiff: Boolean(args.include_diff ?? false),
        diffMaxLines: Number(args.diff_max_lines ?? 250),
        logTailLines: Number(args.log_tail_lines ?? 60),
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
      );
    }
    if (name === "open_dashboard" || name === "open_side_panel") {
      return dashboardPayload(this.manager, {
        surface: name === "open_side_panel" ? "side_panel" : "inline",
        projectRoot: args.project_root ?? null,
        cwd: args.cwd ?? null,
        batchId: args.batch_id ?? null,
        jobId: args.job_id ?? null,
        limit: Number(args.limit ?? 40),
      });
    }
    if (name === "app_get_dashboard_state") {
      const state = this.manager.getDashboardState({
        limit: Number(args.limit ?? 40),
        selectedJobId: args.selected_job_id ?? null,
        batchId: args.batch_id ?? null,
        projectRoot: args.project_root ?? null,
      });
      const summary = {
        generated_at: state.generated_at,
        active_project: state.active_project ?? null,
        jobs: state.summary.total,
        running: state.summary.running,
      };
      return { _content: summary, _structured: state };
    }
    if (name === "app_job_action") {
      if (args.action === "get_cockpit_state") {
        const cockpitState = buildCockpitState(this.manager, this.monitor, {
          projectRoot: args.project_root ?? null,
          batchId: args.batch_id ?? null,
          window: args.window ?? null,
          conversationId: args.conversation_id ?? null,
          limit: Number(args.limit ?? 40),
          selectedJobId: args.selected_job_id ?? null,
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
      if (args.action === "update_monitor_settings") {
        this.monitor.updateSettings(args.settings ?? {});
        const cockpitState = buildCockpitState(this.manager, this.monitor, {
          projectRoot: args.project_root ?? null,
          batchId: args.batch_id ?? null,
          window: args.window ?? null,
          conversationId: args.conversation_id ?? null,
          limit: Number(args.limit ?? 40),
          selectedJobId: args.selected_job_id ?? null,
        });
        return {
          _content: {
            ok: true,
            action: "update_monitor_settings",
            priority_state: cockpitState.priority_state,
            jobs: cockpitState.dashboard.summary.total,
          },
          _structured: cockpitState,
        };
      }
      return this.manager.appJobAction({
        action: args.action,
        jobId: args.job_id ?? null,
        granularity: args.granularity ?? null,
        includeDiff: Boolean(args.include_diff ?? true),
        cleanup: Boolean(args.cleanup ?? false),
        diffMaxLines: Number(args.diff_max_lines ?? 250),
        logTailLines: Number(args.log_tail_lines ?? 80),
        surface: args.surface ?? "inline",
        projectRoot: args.project_root ?? null,
        batchId: args.batch_id ?? null,
        selectedJobId: args.selected_job_id ?? null,
        limit: Number(args.limit ?? 40),
        window: args.window ?? null,
        conversationId: args.conversation_id ?? null,
      });
    }
    if (name === "app_context_monitor_action") {
      const action = args.action;
      if (action === "update_settings") {
        this.monitor.updateSettings(args.settings ?? {});
      } else if (action !== "refresh") {
        throw new Error(`Unknown context monitor action: ${action}`);
      }
      return contextMonitorPayload(this.monitor, {
        conversationId: args.conversation_id ?? null,
        window: args.window ?? null,
        projectRoot: args.project_root ?? null,
      });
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
  if (process.env.GEMINIRON_NOTIFIER_DISABLE !== "1") {
    notifier = startNotifier({
      stateDir: manager.stateDir,
      log: (line) => process.stderr.write(`${line}\n`),
    });
  }
  let shuttingDown = false;
  const shutdown = async (code = 0): Promise<void> => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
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
