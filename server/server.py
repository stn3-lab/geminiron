#!/usr/bin/env python3
"""Zero-dependency stdio MCP server exposing local Claude Code & Codex CLI executors."""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
from jobs import JobManager  # noqa: E402

SERVER_NAME = "local_executors_bridge"
SERVER_VERSION = "0.1.0"
DEFAULT_PROTOCOL_VERSION = "2024-11-05"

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
            "properties": {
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
                    "default": 600,
                    "description": "Hard wall-clock timeout in seconds (30..1800).",
                },
                "model": {
                    "type": "string",
                    "description": "Optional model override; omit to use the CLI's configured default model.",
                },
            },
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
                "timeout_sec": {"type": "integer", "default": 600},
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
]


def resolve_state_dir() -> Path:
    env_dir = os.environ.get("PLUGIN_DATA") or os.environ.get("LOCAL_EXECUTORS_STATE_DIR")
    if env_dir:
        return Path(env_dir).expanduser().resolve()
    return (Path.home() / ".cache" / "local-executors").resolve()


class MCPServer:
    """Line-delimited JSON-RPC 2.0 MCP server over stdio."""

    def __init__(self, manager: JobManager) -> None:
        self.manager = manager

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
                        "capabilities": {"tools": {}},
                        "serverInfo": {"name": SERVER_NAME, "version": SERVER_VERSION},
                    },
                )
            if method == "ping":
                return self._ok(req_id, {})
            if method == "tools/list":
                return self._ok(req_id, {"tools": TOOLS})
            if method == "resources/list":
                return self._ok(req_id, {"resources": []})
            if method == "prompts/list":
                return self._ok(req_id, {"prompts": []})
            if method == "tools/call":
                name = params.get("name", "")
                args = params.get("arguments") or {}
                result = self._call_tool(name, args)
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
                timeout_sec=int(args.get("timeout_sec", 600)),
                model=args.get("model"),
            )
        if name == "wait_or_poll":
            return {"jobs": self.manager.wait_or_poll(args["job_ids"], args.get("wait_seconds", 20))}
        if name == "resume_task":
            return self.manager.resume_task(
                job_id=args["job_id"],
                prompt=args["prompt"],
                timeout_sec=int(args.get("timeout_sec", 600)),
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
        raise ValueError(f"Unknown tool: {name}")

    @staticmethod
    def _ok(req_id: Any, result: dict[str, Any]) -> dict[str, Any]:
        return {"jsonrpc": "2.0", "id": req_id, "result": result}

    @staticmethod
    def _err(req_id: Any, code: int, message: str) -> dict[str, Any]:
        return {"jsonrpc": "2.0", "id": req_id, "error": {"code": code, "message": message}}


def main() -> None:
    manager = JobManager(resolve_state_dir())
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
