#!/usr/bin/env python3
"""PreToolUse hard guard for the GeminIron anti-context-bloat policy.

Reads an Antigravity hook payload from stdin and emits a hook decision on
stdout. The guard fails open: any parsing or runtime error prints
``{"decision": "allow"}`` and exits 0 so the agent is never bricked.
"""

from __future__ import annotations

import json
import os
import re
import shlex
import sys
from pathlib import Path
from typing import Any, Iterable

CODE_EXTENSIONS = {
    ".py", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".css", ".scss",
    ".html", ".vue", ".svelte", ".go", ".rs", ".java", ".kt", ".swift",
    ".c", ".cpp", ".h", ".sh", ".sql", ".json", ".yaml", ".yml", ".toml",
}

READ_TOOLS = {
    "read_file", "view_file", "readfile", "viewfile", "read", "view",
}
EDIT_TOOLS = {
    "edit_file", "write_file", "write_to_file", "editfile", "writefile",
    "writetofile",
    "apply_patch", "replace_file_content", "multi_replace_file_content",
}
RUN_TOOLS = {
    "run_command", "runcommand", "run_shell_command", "bash", "shell",
    "execute_command",
}

PATH_KEYS = (
    "Path", "path", "AbsolutePath", "absolutePath", "absolute_path",
    "file_path", "filePath", "filepath", "target_file", "targetFile",
    "target_path", "targetPath", "file", "uri",
)
COMMAND_KEYS = (
    "CommandLine", "commandLine", "command_line", "command", "cmd", "script",
)

# .../jobs/<job_id>/stdout.log or stderr.log
LOG_PATH_RE = re.compile(
    r"(?:^|[\s/\\])jobs[/\\][^/\\\s'\"`]+[/\\](?:stdout|stderr)\.log"
    r"(?![A-Za-z0-9_.])"
)
BRAIN_RE = re.compile(r"/\.gemini/antigravity[^/]*/brain/")
SHELL_METACHARACTERS = (";", "&&", "||", "|", "`", "$(", "<", ">", "\n", "\r")
PYTHON_EXECUTABLES = {"python", "python3"}


def _deny(reason: str) -> dict[str, str]:
    return {"decision": "deny", "reason": reason}


def _log_reason() -> str:
    return (
        "Blocked raw executor log read. Do not read GeminIron "
        "jobs/<id>/stdout.log or stderr.log directly in AGY: it floods the "
        "context window. Use get_task_details(job_id=..., log_tail_lines=...) "
        "for a bounded tail, or run server/wait_jobs.py <job_id> to wait for "
        "completion with zero context cost."
    )


def _edit_reason(path: str) -> str:
    return (
        f"Blocked direct AGY code edit of {path}. AGY must delegate all code "
        "and config edits to a GeminIron executor via dispatch_task (or "
        "resume_task), then review the result. Artifact/scratch writes under "
        "~/.gemini/antigravity/brain/ are always allowed. Emergency bypass: "
        "GEMINIRON_DIRECT_EDIT_EMERGENCY=1 (legacy alias "
        "AGY_DIRECT_EDIT_EMERGENCY=1)."
    )


def _norm(path: Any) -> str:
    text = os.path.expanduser(str(path)).strip()
    return text.replace("\\", "/")


def _string_values(value: Any) -> Iterable[str]:
    if isinstance(value, str):
        yield value
    elif isinstance(value, dict):
        for item in value.values():
            yield from _string_values(item)
    elif isinstance(value, (list, tuple)):
        for item in value:
            yield from _string_values(item)


def _first_str(mapping: dict[str, Any], keys: Iterable[str]) -> str | None:
    for key in keys:
        value = mapping.get(key)
        if isinstance(value, str) and value.strip():
            return value
    return None


def _collect(args: dict[str, Any], keys: Iterable[str]) -> list[str]:
    """Collect values for known keys, falling back to all nested strings."""
    out: list[str] = []
    for key in keys:
        if key not in args:
            continue
        value = args[key]
        if isinstance(value, str):
            out.append(value)
        elif isinstance(value, (list, tuple)):
            out.extend(str(item) for item in value if isinstance(item, (str, int, float)))
        elif isinstance(value, dict):
            out.extend(_string_values(value))
    if not out:
        out = list(_string_values(args))
    return out


def _normalize_tool(name: str | None) -> str:
    if not name:
        return ""
    tool = str(name).strip().lower()
    for prefix in ("cortex_step_type_", "cortex_step_"):
        if tool.startswith(prefix):
            tool = tool[len(prefix):]
    return tool


def _tool_parts(payload: dict[str, Any]) -> tuple[str, dict[str, Any]]:
    call = payload.get("toolCall") or payload.get("tool_call") or payload.get("tool") or {}
    if not isinstance(call, dict):
        call = {}

    name = _first_str(call, ("name", "toolName", "tool_name"))
    if name is None:
        name = _first_str(
            payload, ("toolName", "tool_name", "name", "tool")
        )

    args = (
        call.get("args")
        or call.get("arguments")
        or call.get("input")
        or call.get("parameters")
        or payload.get("toolInput")
        or payload.get("tool_input")
        or payload.get("toolArgs")
        or payload.get("args")
        or payload.get("arguments")
        or payload.get("input")
        or {}
    )
    if not isinstance(args, dict):
        args = {}
    return _normalize_tool(name), args


def _under_brain(path: str, payload: dict[str, Any]) -> bool:
    norm = _norm(path).rstrip("/")
    if BRAIN_RE.search("/" + norm.lstrip("/") + "/"):
        return True
    artifact = payload.get("artifactDirectoryPath") or payload.get("artifact_directory_path")
    if isinstance(artifact, str) and artifact.strip():
        art = _norm(artifact).rstrip("/")
        if norm == art or norm.startswith(art + "/"):
            return True
    return False


def _is_sanctioned_waiter(command: str) -> bool:
    if any(marker in command for marker in SHELL_METACHARACTERS):
        return False
    try:
        parts = shlex.split(command, posix=True)
    except ValueError:
        return False
    if len(parts) < 2:
        return False
    executable = Path(parts[0]).name.lower()
    if executable not in PYTHON_EXECUTABLES:
        return False
    return parts[1].replace("\\", "/").endswith("wait_jobs.py")


def _check_command(args: dict[str, Any]) -> dict[str, str] | None:
    command = " ".join(_collect(args, COMMAND_KEYS)).replace("\\", "/")
    if not command.strip():
        return None
    # The waiter is allowed to read job metadata itself, but only as a direct
    # python invocation with no shell chaining or redirection.
    if _is_sanctioned_waiter(command):
        return None
    if LOG_PATH_RE.search(command):
        return _deny(_log_reason())
    return None


def _check_log_read(tool: str, args: dict[str, Any]) -> dict[str, str] | None:
    del tool
    for path in _collect(args, PATH_KEYS):
        if LOG_PATH_RE.search(_norm(path)):
            return _deny(_log_reason())
    return None


def _check_edit(args: dict[str, Any], payload: dict[str, Any]) -> dict[str, str] | None:
    if (
        os.environ.get("GEMINIRON_DIRECT_EDIT_EMERGENCY", "") == "1"
        or os.environ.get("AGY_DIRECT_EDIT_EMERGENCY", "") == "1"
    ):
        return None
    for path in _collect(args, PATH_KEYS):
        norm = _norm(path)
        if not norm:
            continue
        if _under_brain(norm, payload):
            continue
        # Relative paths are compared by suffix, not resolved, so a scratch
        # name such as "notes.md" never collides with a protected source file.
        suffix = Path(norm).suffix.lower()
        if suffix in CODE_EXTENSIONS:
            return _deny(_edit_reason(norm))
    return None


def decide(payload: dict[str, Any]) -> dict[str, str] | None:
    tool, args = _tool_parts(payload)
    if not tool:
        return None
    if tool in RUN_TOOLS:
        return _check_command(args)
    if tool in READ_TOOLS:
        return _check_log_read(tool, args)
    if tool in EDIT_TOOLS:
        return _check_edit(args, payload)
    return None


def main() -> int:
    try:
        raw = sys.stdin.read()
        payload = json.loads(raw) if raw.strip() else {}
        if not isinstance(payload, dict):
            payload = {}
        result = decide(payload)
        print(json.dumps(result if result else {"decision": "allow"}))
    except Exception:
        # Fail open: never brick AGY because a hook payload changed.
        # PreToolUse requires a "decision"; an empty {} is treated as a deny.
        print(json.dumps({"decision": "allow"}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
