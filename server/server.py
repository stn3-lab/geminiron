#!/usr/bin/env python3
"""Zero-dependency stdio MCP server exposing local Claude Code & Codex CLI executors."""

from __future__ import annotations

import json
import os
import re
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
from context_monitor import ContextMonitor  # noqa: E402
from jobs import ALL_PROJECTS_ROOT, JobManager  # noqa: E402

SERVER_NAME = "geminiron"
SERVER_VERSION = "0.2.0"
DEFAULT_PROTOCOL_VERSION = "2024-11-05"
DASHBOARD_URI = "ui://geminiron/dashboard.html"
SIDE_PANEL_URI = "ui://geminiron/side-panel.html"
CONTEXT_MONITOR_URI = "ui://geminiron/context-monitor.html"
DASHBOARD_MIME_TYPE = "text/html;profile=mcp-app"
SIDE_PANEL_META = {
    "ui": {"resourceUri": SIDE_PANEL_URI},
    "com.google.antigravity/ui": {"entrypoints": [{"type": "aux_pane", "title": "Agent Flow"}]},
}
CONTEXT_MONITOR_META = {
    "ui": {"resourceUri": CONTEXT_MONITOR_URI},
    "com.google.antigravity/ui": {
        "entrypoints": [
            {"type": "aux_pane", "title": "Context & Usage"},
            {"type": "global", "title": "Context & Usage"},
        ]
    },
}
_LOOP_PROPERTIES = {
    "max_consecutive_errors": {
        "type": "integer",
        "default": 12,
        "minimum": 0,
        "maximum": 100,
        "description": (
            "Hard circuit breaker on consecutive tool/command errors (default 12; 0 disables). "
            "Trips with timeout_reason='loop_guard' when reached."
        ),
    },
    "max_turns": {
        "type": "integer",
        "default": 0,
        "minimum": 0,
        "maximum": 1000,
        "description": "Optional hard cap on assistant turns (default 0 = no cap). Trips loop guard when reached.",
    },
    "allowed_paths": {
        "type": "array",
        "items": {"type": "string"},
        "description": "Optional repo-relative path prefixes; changes outside them warn the diff-scope check.",
    },
}
DASHBOARD_FALLBACK_HTML = """<!doctype html>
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
    <p>The dashboard UI bundle is not installed yet. Re-run the plugin publish step to build <code>server/ui/dashboard.html</code>.</p>
  </main>
</body>
</html>
"""

_DISPATCH_PROPERTIES = {
    "executor": {
        "type": "string",
        "enum": ["claude", "codex"],
        "description": "Which local agent CLI to invoke.",
    },
    "prompt": {
        "type": "string",
        "description": "Self-contained task specification with goal, constraints, and acceptance checks.",
    },
    "cwd": {
        "type": "string",
        "description": "Absolute path to the target project or subdirectory.",
    },
    "role": {
        "type": "string",
        "enum": ["explorer", "implementer", "reviewer", "tester"],
        "default": "implementer",
        "description": "Task role. 'explorer' and 'reviewer' default to read_only mode.",
    },
    "mode": {
        "type": "string",
        "enum": ["read_only", "workspace_write"],
        "description": "Optional explicit sandbox override.",
    },
    "use_worktree": {
        "type": "boolean",
        "default": False,
        "description": "Run in an isolated Git worktree to prevent conflicts during parallel execution.",
    },
    "timeout_sec": {
        "type": "integer",
        "default": 14400,
        "minimum": 30,
        "maximum": 86400,
        "description": "Hard wall-clock timeout in seconds (30..86400; default 4 hours).",
    },
    "idle_timeout_sec": {
        "type": "integer",
        "default": 1080,
        "minimum": 0,
        "maximum": 7200,
        "description": (
            "Idle-output timeout in seconds (default 1080 / 18 minutes; 60..7200, or 0 to "
            "disable). Terminates the job when stdout/stderr stop growing for this long."
        ),
    },
    "model": {
        "type": "string",
        "description": "Optional model override; omit to use the CLI's configured default model.",
    },
    "task_title": {
        "type": "string",
        "description": "Short human-readable title shown in the scheduler dashboard.",
    },
    "batch_id": {
        "type": "string",
        "description": "Optional scheduler batch/group identifier shared by related jobs.",
    },
    "phase": {
        "type": "string",
        "enum": ["explore", "plan", "execute", "review", "verify", "other"],
        "description": "Workflow phase for scheduler grouping.",
    },
    "depends_on": {
        "type": "array",
        "items": {"type": "string"},
        "description": "Job IDs this task depends on.",
    },
    "assignment_reason": {
        "type": "string",
        "description": "Why this executor/role was chosen for the task.",
    },
}

TOOLS: list[dict[str, Any]] = [
    {
        "name": "dispatch_task",
        "description": (
            "Asynchronously dispatch a codebase exploration, implementation, testing, or code-review task "
            "to a local Claude Code (`claude -p`) or Codex CLI (`codex exec`) executor. Returns immediately "
            "with a job_id so long tasks never block or timeout."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {**_DISPATCH_PROPERTIES, **_LOOP_PROPERTIES},
            "required": ["executor", "prompt", "cwd"],
        },
    },
    {
        "name": "wait_or_poll",
        "description": (
            "Wait up to 30 seconds for one or more dispatched jobs and return compact status, "
            "concise summary, changed files, and diffstat."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "job_ids": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": "List of job IDs to check.",
                },
                "wait_seconds": {
                    "type": "integer",
                    "default": 20,
                    "description": "Max seconds to block waiting for any running job to finish (0..30).",
                },
            },
            "required": ["job_ids"],
        },
    },
    {
        "name": "resume_task",
        "description": (
            "Continue a completed or failed job using its recorded session_id/thread_id so the local "
            "executor keeps full prior context without re-explaining background."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "job_id": {"type": "string", "description": "Previous job_id to continue."},
                "prompt": {"type": "string", "description": "Follow-up instruction or fix request."},
                "timeout_sec": {
                    "type": "integer",
                    "default": 14400,
                    "minimum": 30,
                    "maximum": 86400,
                    "description": "Hard wall-clock timeout in seconds (30..86400; default 4 hours).",
                },
                "idle_timeout_sec": {
                    "type": "integer",
                    "default": 1080,
                    "minimum": 0,
                    "maximum": 7200,
                    "description": (
                        "Idle-output timeout in seconds (default 1080 / 18 minutes; 60..7200, or 0 to "
                        "disable). Terminates the job when stdout/stderr stop growing for this long."
                    ),
                },
                **_LOOP_PROPERTIES,
            },
            "required": ["job_id", "prompt"],
        },
    },
    {
        "name": "get_task_details",
        "description": (
            "Inspect longer summary output, bounded log tails, and optionally a bounded git diff "
            "for a specific job on demand."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "job_id": {"type": "string"},
                "include_diff": {"type": "boolean", "default": False},
                "diff_max_lines": {"type": "integer", "default": 250},
                "log_tail_lines": {"type": "integer", "default": 60},
            },
            "required": ["job_id"],
        },
    },
    {
        "name": "merge_worktree",
        "description": (
            "Check and apply changes from a finished worktree job cleanly back onto the target repository "
            "without altering git commit history."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "job_id": {"type": "string"},
                "cleanup": {
                    "type": "boolean",
                    "default": False,
                    "description": "If true and apply succeeds, remove the temporary worktree and branch.",
                },
            },
            "required": ["job_id"],
        },
    },
    {
        "name": "manage_job",
        "description": "List recent jobs, cancel a running job, or clean up a job's temporary worktree.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "action": {
                    "type": "string",
                    "enum": ["list", "cancel", "cleanup_worktree"],
                },
                "job_id": {"type": "string"},
                "limit": {"type": "integer", "default": 20},
            },
            "required": ["action"],
        },
    },
    {
        "name": "open_dashboard",
        "description": (
            "Open the Agent Flow scheduler dashboard focused on a project. Pass project_root with the "
            "current workspace root so the dashboard switches to and isolates that project. Pass "
            "project_root=\"__all__\" for the cross-project view, or omit it to keep the last active project."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "project_root": {
                    "type": "string",
                    "description": "Absolute path of the project to focus, or '__all__' for all projects.",
                },
                "cwd": {
                    "type": "string",
                    "description": "Alias for project_root; absolute path of the current workspace root.",
                },
                "batch_id": {
                    "type": "string",
                    "description": (
                        "Optional scheduler batch to focus. Omit to focus the most recent batch; "
                        "pass '__all__' to show every batch in the project."
                    ),
                },
                "job_id": {"type": "string", "description": "Optional job to select."},
                "limit": {"type": "integer", "default": 40},
            },
        },
        # Omitting `entrypoints` renders the app inline in the chat conversation with
        # automatic height resizing instead of opening a separate aux-pane tab.
        "_meta": {"ui": {"resourceUri": DASHBOARD_URI}},
    },
    {
        "name": "open_side_panel",
        "description": (
            "Open the Agent Flow side panel (aux pane) focused on a project or batch. Every argument "
            "is optional, so the side pane's `+` menu can launch it with `{}`. Use this for a "
            "persistent companion view next to the chat; use open_dashboard for the inline card."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "project_root": {
                    "type": "string",
                    "description": "Absolute path of the project to focus, or '__all__' for all projects.",
                },
                "cwd": {
                    "type": "string",
                    "description": "Alias for project_root; absolute path of the current workspace root.",
                },
                "batch_id": {
                    "type": "string",
                    "description": "Optional scheduler batch to focus; '__all__' shows every batch.",
                },
                "job_id": {"type": "string", "description": "Optional job to select."},
                "limit": {"type": "integer", "default": 40},
            },
        },
        "_meta": SIDE_PANEL_META,
    },
    {
        "name": "app_get_dashboard_state",
        "description": "App-only dashboard data endpoint for the Agent Flow UI.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "limit": {"type": "integer", "default": 40, "description": "Maximum number of jobs to return."},
                "selected_job_id": {"type": "string", "description": "Optional job ID to include details for."},
                "batch_id": {"type": "string", "description": "Optional scheduler batch ID filter."},
                "project_root": {
                    "type": "string",
                    "description": "Absolute path of the project to focus, or '__all__' for all projects.",
                },
            },
        },
        "_meta": {"ui": {"visibility": ["model", "app"]}},
    },
    {
        "name": "app_job_action",
        "description": "App-only dashboard action endpoint for job details, cancellation, and worktree operations.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "action": {
                    "type": "string",
                    "enum": ["refresh", "cancel", "cleanup_worktree", "merge_worktree", "get_details"],
                },
                "job_id": {"type": "string"},
                "include_diff": {"type": "boolean", "default": True},
                "cleanup": {"type": "boolean", "default": False},
                "diff_max_lines": {"type": "integer", "default": 250},
                "log_tail_lines": {"type": "integer", "default": 80},
                "project_root": {
                    "type": "string",
                    "description": "Project scope for refresh; '__all__' for all projects.",
                },
                "batch_id": {"type": "string"},
                "selected_job_id": {"type": "string"},
                "limit": {"type": "integer", "default": 40},
                "surface": {
                    "type": "string",
                    "enum": ["inline", "side_panel"],
                    "default": "inline",
                    "description": "Which surface issued the action; echoed back so refreshes keep their surface.",
                },
            },
            "required": ["action"],
        },
        "_meta": {"ui": {"visibility": ["model", "app"]}},
    },
    {
        "name": "open_context_monitor",
        "description": (
            "Open the Context & Usage monitor (aux pane or global entrypoint). Every argument is "
            "optional, so the pane's `+` menu can launch it with `{}`. Shows the live context "
            "breakdown, per-turn cache hit rate, alerts, and historical token usage for the active "
            "Antigravity conversation and Antigravity-dispatched GeminIron jobs."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "conversation_id": {
                    "type": "string",
                    "description": "Conversation ID to focus, or '__auto__' / omit for the most recently active.",
                },                "window": {
                    "type": "string",
                    "enum": ["5h", "since_reset", "today", "7d", "all"],
                    "description": "Historical aggregation window (default since_reset).",
                },
                "project_root": {
                    "type": "string",
                    "description": "Absolute workspace root used to prefer the matching conversation.",
                },
            },
        },
        "_meta": CONTEXT_MONITOR_META,
    },
    {
        "name": "app_context_monitor_action",
        "description": "App-only Context & Usage endpoint for polling and settings updates.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "action": {
                    "type": "string",
                    "enum": ["refresh", "update_settings"],
                    "description": "refresh returns a fresh payload; update_settings persists then returns one.",
                },
                "conversation_id": {"type": "string"},
                "window": {
                    "type": "string",
                    "enum": ["5h", "since_reset", "today", "7d", "all"],
                },
                "project_root": {"type": "string"},
                "settings": {
                    "type": "object",
                    "description": "Partial settings patch for update_settings.",
                },
            },
            "required": ["action"],
        },
        # Antigravity only registers tools whose visibility includes "model" in its
        # per-server registry, so an app-only tool is reported as disabled when the
        # UI calls it via app.callServerTool. Keep "model" alongside "app" so the
        # schema is materialized and the endpoint stays reachable from the app.
        "_meta": {"ui": {"visibility": ["model", "app"]}},
    },
]


DEFAULT_STATE_DIR = Path.home() / ".gemini" / "antigravity" / "plugin_data" / "geminiron"
PACKAGE_ID = "com.stn3.geminiron"


def resolve_state_dir() -> Path:
    """Resolve the persisted state directory, honouring legacy overrides."""
    for key in ("PLUGIN_DATA", "GEMINIRON_STATE_DIR", "LOCAL_EXECUTORS_STATE_DIR"):
        env_dir = os.environ.get(key)
        if env_dir and "${" not in env_dir:
            return Path(env_dir).expanduser().resolve()
    return DEFAULT_STATE_DIR.expanduser().resolve()


def ensure_state_dir(path: Path) -> Path:
    """Create the state dir and stamp its package id when it is writable."""
    try:
        path.mkdir(parents=True, exist_ok=True)
        marker = path / ".package-id"
        if not marker.is_file() or marker.read_text(encoding="utf-8", errors="replace").strip() != PACKAGE_ID:
            marker.write_text(PACKAGE_ID + "\n", encoding="utf-8")
    except (OSError, UnicodeDecodeError):
        # Read-only state dirs (tests, shared mounts) must never abort startup.
        pass
    return path


def _inject_surface_meta(html: str, surface: str) -> str:
    """Stamp the rendering surface into <head> so the frontend knows it on load."""
    tag = f'<meta name="agent-flow-surface" content="{surface}">'
    existing = re.search(r'<meta\s+name=["\']agent-flow-surface["\'][^>]*>', html, re.IGNORECASE)
    if existing:
        return html[: existing.start()] + tag + html[existing.end():]
    head = re.search(r"<head[^>]*>", html, re.IGNORECASE)
    if head:
        return html[: head.end()] + tag + html[head.end():]
    return tag + html


def _load_dashboard_html(surface: str = "inline") -> str:
    """Load the single-file MCP App bundle, with an inline fallback when absent.

    Every surface (inline, side panel, context monitor) boots from the same
    ``server/ui/dashboard.html`` bundle; the surface is chosen at runtime from
    the injected ``agent-flow-surface`` meta tag. ``GEMINIRON_DASHBOARD_HTML``
    (or the legacy ``LOCAL_EXECUTORS_DASHBOARD_HTML``) overrides the bundle path.
    """
    override = os.environ.get("GEMINIRON_DASHBOARD_HTML") or os.environ.get(
        "LOCAL_EXECUTORS_DASHBOARD_HTML"
    )
    if override:
        path = Path(override).expanduser()
    else:
        path = Path(__file__).resolve().parent / "ui" / "dashboard.html"
    html = DASHBOARD_FALLBACK_HTML
    try:
        if path.is_file():
            html = path.read_text(encoding="utf-8")
    except OSError:
        pass
    return _inject_surface_meta(html, surface)


def _dashboard_payload(
    manager: JobManager,
    *,
    surface: str = "inline",
    project_root: str | None = None,
    cwd: str | None = None,
    batch_id: str | None = None,
    job_id: str | None = None,
    limit: int = 40,
) -> dict[str, Any]:
    """Build the shared inline/side-panel dashboard payload (health rollups included)."""
    project_arg = project_root or cwd
    state = manager.get_dashboard_state(
        limit=limit,
        selected_job_id=job_id,
        batch_id=batch_id,
        project_root=project_arg,
    )
    active_project = state.get("active_project") or {}
    active_root = active_project.get("project_root")
    if project_arg and active_root and active_root != ALL_PROJECTS_ROOT:
        manager.save_active_context(
            active_root,
            active_project.get("project_name"),
            state["focus_batch_id"],
        )
    state["surface"] = surface
    summary = {
        "dashboard": SIDE_PANEL_URI if surface == "side_panel" else DASHBOARD_URI,
        "surface": surface,
        "active_project": active_project,
        "focus_batch_id": state["focus_batch_id"],
        "focus_job_id": state["focus_job_id"],
        "jobs": state["summary"]["total"],
        "running": state["summary"]["running"],
    }
    return {"_content": summary, "_structured": state}


def _context_monitor_payload(
    monitor: ContextMonitor,
    *,
    conversation_id: str | None = None,
    window: str | None = None,
    project_root: str | None = None,
) -> dict[str, Any]:
    """Build the shared Context & Usage payload for both entrypoints."""
    payload = monitor.snapshot(
        conversation_id=conversation_id,
        window=window,
        project_root=project_root,
    )
    context = payload["context"]
    summary = {
        "surface": payload["surface"],
        "conversation_id": payload["active_conversation_id"],
        "title": context["title"],
        "total_used_tokens": context["total_used_tokens"],
        "window_limit": context["window_limit"],
        "used_pct": context["used_pct"],
        "free_space_tokens": context["free_space_tokens"],
        "alerts": len(payload["alerts"]),
        "window": payload["window"],
    }
    return {"_content": summary, "_structured": payload}


class MCPServer:
    """Line-delimited JSON-RPC 2.0 MCP server over stdio."""

    def __init__(self, manager: JobManager, monitor: ContextMonitor | None = None) -> None:
        self.manager = manager
        self.monitor = monitor or ContextMonitor(state_dir=manager.state_dir)

    def handle_request(self, req: dict[str, Any]) -> dict[str, Any] | None:
        req_id = req.get("id")
        method = req.get("method", "")
        params = req.get("params") or {}

        # Notifications have no id and require no response.
        if req_id is None:
            return None

        try:
            if method == "initialize":
                client_proto = params.get("protocolVersion") or DEFAULT_PROTOCOL_VERSION
                return self._ok(
                    req_id,
                    {
                        "protocolVersion": client_proto,
                        "capabilities": {"tools": {}, "resources": {}},
                        "serverInfo": {"name": SERVER_NAME, "version": SERVER_VERSION},
                    },
                )
            if method == "ping":
                return self._ok(req_id, {})
            if method == "tools/list":
                return self._ok(req_id, {"tools": TOOLS})
            if method == "resources/list":
                return self._ok(
                    req_id,
                    {
                        "resources": [
                            {
                                "uri": DASHBOARD_URI,
                                "name": "Agent Flow",
                                "description": "Agent Flow living canvas for local executor jobs and batches.",
                                "mimeType": DASHBOARD_MIME_TYPE,
                                "_meta": {"ui": {"prefersBorder": False}},
                            },
                            {
                                "uri": SIDE_PANEL_URI,
                                "name": "Agent Flow Side Panel",
                                "description": "Agent Flow companion view for the aux side pane.",
                                "mimeType": DASHBOARD_MIME_TYPE,
                                "_meta": {"ui": {"prefersBorder": False}},
                            },
                            {
                                "uri": CONTEXT_MONITOR_URI,
                                "name": "Context & Usage",
                                "description": "Live context breakdown and historical token usage monitor.",
                                "mimeType": DASHBOARD_MIME_TYPE,
                                "_meta": {"ui": {"prefersBorder": False}},
                            },
                        ]
                    },
                )
            if method == "resources/read":
                uri = params.get("uri")
                if uri == DASHBOARD_URI:
                    surface = "inline"
                elif uri == SIDE_PANEL_URI:
                    surface = "side_panel"
                elif uri == CONTEXT_MONITOR_URI:
                    surface = "context_monitor"
                else:
                    return self._err(req_id, -32002, f"Resource not found: {uri}")
                return self._ok(
                    req_id,
                    {
                        "contents": [
                            {
                                "uri": uri,
                                "mimeType": DASHBOARD_MIME_TYPE,
                                "text": _load_dashboard_html(surface),
                                "_meta": {"ui": {"prefersBorder": False}},
                            }
                        ]
                    },
                )
            if method == "prompts/list":
                return self._ok(req_id, {"prompts": []})
            if method == "tools/call":
                name = params.get("name", "")
                args = params.get("arguments") or {}
                result = self._call_tool(name, args)
                if (
                    isinstance(result, dict)
                    and result.get("_content") is not None
                    and result.get("_structured") is not None
                ):
                    return self._ok(
                        req_id,
                        {
                            "content": [
                                {
                                    "type": "text",
                                    "text": json.dumps(result["_content"], ensure_ascii=False, indent=2),
                                }
                            ],
                            "structuredContent": result["_structured"],
                            "isError": False,
                        },
                    )
                return self._ok(
                    req_id,
                    {
                        "content": [
                            {
                                "type": "text",
                                "text": json.dumps(result, ensure_ascii=False, indent=2),
                            }
                        ],
                        "isError": False,
                    },
                )
            return self._err(req_id, -32601, f"Method not found: {method}")
        except Exception as exc:  # noqa: BLE001
            if method == "tools/call":
                return self._ok(
                    req_id,
                    {
                        "content": [{"type": "text", "text": f"Tool error: {exc}"}],
                        "isError": True,
                    },
                )
            return self._err(req_id, -32000, str(exc))

    def _call_tool(self, name: str, args: dict[str, Any]) -> Any:
        if name == "dispatch_task":
            return self.manager.dispatch_task(
                executor=args["executor"],
                prompt=args["prompt"],
                cwd=args["cwd"],
                role=args.get("role", "implementer"),
                mode=args.get("mode"),
                use_worktree=bool(args.get("use_worktree", False)),
                timeout_sec=int(args.get("timeout_sec", 14400)),
                model=args.get("model"),
                task_title=args.get("task_title"),
                batch_id=args.get("batch_id"),
                phase=args.get("phase"),
                depends_on=args.get("depends_on"),
                assignment_reason=args.get("assignment_reason"),
                idle_timeout_sec=(
                    int(args["idle_timeout_sec"]) if args.get("idle_timeout_sec") is not None else None
                ),
                max_consecutive_errors=args.get("max_consecutive_errors"),
                max_turns=args.get("max_turns"),
                allowed_paths=args.get("allowed_paths"),
            )
        if name == "wait_or_poll":
            return {"jobs": self.manager.wait_or_poll(args["job_ids"], args.get("wait_seconds", 20))}
        if name == "resume_task":
            return self.manager.resume_task(
                job_id=args["job_id"],
                prompt=args["prompt"],
                timeout_sec=int(args.get("timeout_sec", 14400)),
                task_title=args.get("task_title"),
                batch_id=args.get("batch_id"),
                phase=args.get("phase"),
                idle_timeout_sec=(
                    int(args["idle_timeout_sec"]) if args.get("idle_timeout_sec") is not None else None
                ),
                max_consecutive_errors=args.get("max_consecutive_errors"),
                max_turns=args.get("max_turns"),
                allowed_paths=args.get("allowed_paths"),
            )
        if name == "get_task_details":
            return self.manager.get_task_details(
                job_id=args["job_id"],
                include_diff=bool(args.get("include_diff", False)),
                diff_max_lines=int(args.get("diff_max_lines", 250)),
                log_tail_lines=int(args.get("log_tail_lines", 60)),
            )
        if name == "merge_worktree":
            return self.manager.merge_worktree(
                job_id=args["job_id"],
                cleanup=bool(args.get("cleanup", False)),
            )
        if name == "manage_job":
            return self.manager.manage_job(
                action=args["action"],
                job_id=args.get("job_id"),
                limit=int(args.get("limit", 20)),
            )
        if name in ("open_dashboard", "open_side_panel"):
            return _dashboard_payload(
                self.manager,
                surface="side_panel" if name == "open_side_panel" else "inline",
                project_root=args.get("project_root"),
                cwd=args.get("cwd"),
                batch_id=args.get("batch_id"),
                job_id=args.get("job_id"),
                limit=int(args.get("limit", 40)),
            )
        if name == "app_get_dashboard_state":
            state = self.manager.get_dashboard_state(
                limit=int(args.get("limit", 40)),
                selected_job_id=args.get("selected_job_id"),
                batch_id=args.get("batch_id"),
                project_root=args.get("project_root"),
            )
            summary = {
                "generated_at": state["generated_at"],
                "active_project": state.get("active_project"),
                "jobs": state["summary"]["total"],
                "running": state["summary"]["running"],
            }
            return {"_content": summary, "_structured": state}
        if name == "app_job_action":
            return self.manager.app_job_action(
                action=args["action"],
                job_id=args.get("job_id"),
                include_diff=bool(args.get("include_diff", True)),
                cleanup=bool(args.get("cleanup", False)),
                diff_max_lines=int(args.get("diff_max_lines", 250)),
                log_tail_lines=int(args.get("log_tail_lines", 80)),
                surface=args.get("surface", "inline"),
                project_root=args.get("project_root"),
                batch_id=args.get("batch_id"),
                selected_job_id=args.get("selected_job_id"),
                limit=int(args.get("limit", 40)),
            )
        if name == "open_context_monitor":
            return _context_monitor_payload(
                self.monitor,
                conversation_id=args.get("conversation_id"),
                window=args.get("window"),
                project_root=args.get("project_root"),
            )
        if name == "app_context_monitor_action":
            action = args.get("action")
            if action == "update_settings":
                self.monitor.update_settings(args.get("settings") or {})
            elif action != "refresh":
                raise ValueError(f"Unknown context monitor action: {action}")
            return _context_monitor_payload(
                self.monitor,
                conversation_id=args.get("conversation_id"),
                window=args.get("window"),
                project_root=args.get("project_root"),
            )
        raise ValueError(f"Unknown tool: {name}")

    @staticmethod
    def _ok(req_id: Any, result: dict[str, Any]) -> dict[str, Any]:
        return {"jsonrpc": "2.0", "id": req_id, "result": result}

    @staticmethod
    def _err(req_id: Any, code: int, message: str) -> dict[str, Any]:
        return {"jsonrpc": "2.0", "id": req_id, "error": {"code": code, "message": message}}


def main() -> None:
    manager = JobManager(ensure_state_dir(resolve_state_dir()))
    server = MCPServer(manager)

    for raw_line in sys.stdin.buffer:
        line = raw_line.decode("utf-8", errors="replace").strip()
        if not line:
            continue
        try:
            req = json.loads(line)
        except json.JSONDecodeError as exc:
            resp = {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": f"Parse error: {exc}"}}
        else:
            resp = server.handle_request(req)

        if resp is not None:
            payload = (json.dumps(resp, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")
            sys.stdout.buffer.write(payload)
            sys.stdout.buffer.flush()


if __name__ == "__main__":
    main()
