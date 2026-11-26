"""Parse Claude Code stream-json and Codex --json output into dashboard steps."""

from __future__ import annotations

import json
import re
import time
from collections import deque
from datetime import datetime
from pathlib import Path
from typing import Any

MAX_STEPS = 40
DETAIL_LIMIT = 240
MODEL_SCAN_BYTES = 64 * 1024
_MODEL_PREFIXES = ("auto/", "group/")
_MODEL_SUFFIX_RE = re.compile(r"\[[0-9]+[mM]\]$")
_SHELL_WRAPPER_RE = re.compile(r"^(?:/usr)?/bin/(?:zsh|bash|sh)\s+-lc\s+(.*)$", re.DOTALL)
_THINKING_TOOL_RE = re.compile(r"\b(?:Read|Glob|Grep)\b", re.IGNORECASE)
_VERIFY_KEYWORDS = ("unittest", "pytest", "test", "tsc", "typecheck", "lint", "build")

_ACTIVITY_LABELS = {
    "preparing": "准备环境中…",
    "thinking": "梳理方案与代码…",
    "working": "编写实现中…",
    "verifying": "验证检查中…",
    "done": "已完成",
}

_BLOCKED_LABELS = {
    "failed": "遇到阻塞",
    "timed_out": "执行超时",
    "canceled": "已取消",
    "interrupted": "已中断",
}


def normalize_model_name(value: Any) -> str | None:
    """Normalize a vendor-specific model identifier into a clean display name.

    Strips gateway prefixes (``auto/``, ``group/``) and the ``[1m]`` context-size suffix.
    """
    if not isinstance(value, str):
        return None
    text = value.strip()
    if not text:
        return None
    changed = True
    while changed:
        changed = False
        for prefix in _MODEL_PREFIXES:
            if text.startswith(prefix):
                text = text[len(prefix):].strip()
                changed = True
    text = _MODEL_SUFFIX_RE.sub("", text).strip()
    return text or None


def _event_model(event: dict[str, Any]) -> Any:
    """Pull a model name from a single stream event, if it carries one."""
    event_type = event.get("type")
    if event_type == "system" and event.get("subtype") == "init":
        return event.get("model")
    if event_type == "assistant":
        message = event.get("message")
        if isinstance(message, dict) and message.get("model"):
            return message.get("model")
    model = event.get("model")
    if isinstance(model, str) and model.strip():
        return model
    return None


def extract_model(stdout_path: Path, executor: str | None = None) -> str | None:
    """Read the first 64 KB of a stdout log and return the running model name, if present."""
    del executor  # Parsing is executor-agnostic; events self-describe their model.
    try:
        with stdout_path.open("rb") as handle:
            raw = handle.read(MODEL_SCAN_BYTES).decode("utf-8", errors="replace")
    except OSError:
        return None
    for line in raw.splitlines():
        line = line.strip()
        if not line.startswith("{"):
            continue
        try:
            event = json.loads(line)
        except json.JSONDecodeError:
            continue
        if not isinstance(event, dict):
            continue
        model = normalize_model_name(_event_model(event))
        if model:
            return model
    return None


def _step_kind(step: dict[str, Any]) -> str:
    return str(step.get("kind") or step.get("type") or "").strip().lower()


def _step_label(step: dict[str, Any]) -> str:
    return str(step.get("label") or step.get("title") or step.get("name") or "")


def _step_text(step: dict[str, Any]) -> str:
    return f"{_step_label(step)} {step.get('detail') or ''}".strip().lower()


def _is_preparing_step(step: dict[str, Any]) -> bool:
    kind = _step_kind(step)
    if kind in ("system", "init", "session", "startup"):
        return True
    if kind == "turn":
        status = str(step.get("status") or "").strip().lower()
        return "started" in _step_label(step).lower() or status in (
            "in_progress",
            "pending",
            "active",
            "running",
        )
    return False


def _is_thinking_step(step: dict[str, Any]) -> bool:
    kind = _step_kind(step)
    if kind in ("thinking", "reasoning", "analysis"):
        return True
    if kind in ("tool_use", "tool", "tool_call"):
        return bool(_THINKING_TOOL_RE.search(_step_label(step)))
    return False


def _is_verifying_step(step: dict[str, Any]) -> bool:
    text = _step_text(step)
    return any(keyword in text for keyword in _VERIFY_KEYWORDS)


def _running_stage(steps: list[dict[str, Any]]) -> str:
    if not steps or all(_is_preparing_step(step) for step in steps):
        return "preparing"
    latest = steps[-1]
    if _is_thinking_step(latest):
        return "thinking"
    if _is_verifying_step(latest):
        return "verifying"
    return "working"


def _stage_progress_for_steps(steps: list[dict[str, Any]]) -> int:
    stage = _running_stage(steps)
    if stage == "preparing":
        return 1
    if stage == "verifying":
        return 3
    return 2


def summarize_activity(
    status: str,
    steps: list[dict[str, Any]],
    last_event: str | None = None,
) -> dict[str, Any]:
    """Translate raw executor state into a compact, product-friendly activity summary."""
    del last_event  # Reserved for future event-specific nuance; stage is step-driven today.
    normalized = str(status or "").strip().lower().replace("-", "_")
    if normalized == "cancelled":
        normalized = "canceled"
    if normalized == "timeout":
        normalized = "timed_out"
    if normalized == "error":
        normalized = "failed"

    steps = [step for step in steps if isinstance(step, dict)]

    if normalized == "completed":
        return {
            "stage": "done",
            "activity_label": _ACTIVITY_LABELS["done"],
            "stage_progress": 4,
        }

    if normalized in _BLOCKED_LABELS or normalized == "blocked":
        return {
            "stage": "blocked",
            "activity_label": _BLOCKED_LABELS.get(normalized, "遇到阻塞"),
            "stage_progress": _stage_progress_for_steps(steps),
        }

    if normalized in ("queued", "pending", "starting", "created"):
        return {
            "stage": "preparing",
            "activity_label": _ACTIVITY_LABELS["preparing"],
            "stage_progress": 1,
        }

    stage = _running_stage(steps)
    return {
        "stage": stage,
        "activity_label": _ACTIVITY_LABELS[stage],
        "stage_progress": _stage_progress_for_steps(steps),
    }


def _clip(text: str, limit: int = DETAIL_LIMIT) -> str:
    text = text.strip()
    if len(text) <= limit:
        return text
    if limit <= 3:
        return text[:limit]
    return text[: limit - 3] + "..."


def _stringify(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, str):
        return value
    if isinstance(value, (int, float, bool)):
        return str(value)
    if isinstance(value, list):
        parts = [_stringify(item) for item in value]
        return "\n".join(part for part in parts if part)
    if isinstance(value, dict):
        try:
            return json.dumps(value, ensure_ascii=False, sort_keys=True)
        except (TypeError, ValueError):
            return str(value)
    return str(value)


def _one_line(value: Any, limit: int = 120) -> str:
    return _clip(" ".join(_stringify(value).split()), limit)


def unwrap_command(command: Any) -> str:
    """Display shell commands without Codex's `/bin/zsh -lc` wrapper."""
    text = _stringify(command).strip()
    match = _SHELL_WRAPPER_RE.match(text)
    if not match:
        return text
    payload = match.group(1).strip()
    if len(payload) >= 2 and payload[0] == payload[-1] and payload[0] in ("'", '"'):
        payload = payload[1:-1]
    return payload.strip()


def _event_timestamp(event: dict[str, Any]) -> float:
    for key in ("timestamp", "created_at", "time"):
        value = event.get(key)
        if isinstance(value, (int, float)) and not isinstance(value, bool):
            return float(value)
        if isinstance(value, str) and value.strip():
            try:
                return datetime.fromisoformat(value.strip().replace("Z", "+00:00")).timestamp()
            except ValueError:
                continue
    return time.time()


def _tool_target(tool_input: Any) -> str:
    if not isinstance(tool_input, dict):
        return ""
    for key in ("command", "file_path", "path", "pattern", "query", "url"):
        value = tool_input.get(key)
        if isinstance(value, str) and value.strip():
            target = unwrap_command(value) if key == "command" else value
            return _one_line(target, 80)
    return ""


def _item_status(event_type: str, item: dict[str, Any]) -> str:
    status = str(item.get("status") or "").lower()
    if status in ("failed", "error", "cancelled", "canceled"):
        return "failed"
    if item.get("type") == "command_execution":
        exit_code = item.get("exit_code")
        if event_type == "item.completed" and isinstance(exit_code, int) and exit_code != 0:
            return "failed"
    if status in ("completed", "complete", "success", "succeeded"):
        return "completed"
    if event_type == "item.completed":
        return "completed"
    return "in_progress"


def _codex_item_fields(item: dict[str, Any], status: str) -> tuple[str, str, str]:
    item_type = str(item.get("type") or "item")
    if item_type == "reasoning":
        detail = _stringify(item.get("text") or item.get("reasoning") or item.get("summary"))
        return "reasoning", "Reasoning", detail
    if item_type == "agent_message":
        detail = _stringify(item.get("text") or item.get("message"))
        return "agent_message", "Message", detail
    if item_type == "command_execution":
        command = unwrap_command(item.get("command"))
        detail = command
        exit_code = item.get("exit_code")
        if status == "completed" and exit_code is not None:
            detail = f"{command} (exit {exit_code})"
        return "command_execution", f"Command: {_one_line(command, 100)}", detail
    if item_type == "file_change":
        changes = item.get("changes")
        if isinstance(changes, list):
            rendered = []
            for change in changes:
                if isinstance(change, dict):
                    kind = change.get("kind") or change.get("type") or "change"
                    path = change.get("path") or change.get("file") or ""
                    rendered.append(f"{kind} {path}".strip())
                else:
                    rendered.append(_stringify(change))
            detail = "\n".join(rendered)
        else:
            detail = _stringify(changes or item.get("path"))
        return "file_change", "File change", detail
    if item_type == "mcp_tool_call":
        server = item.get("server") or item.get("server_name") or ""
        tool = item.get("tool") or item.get("tool_name") or ""
        label = ".".join(part for part in (str(server), str(tool)) if part) or "tool"
        arguments = item.get("arguments")
        detail = _stringify(arguments)
        return "mcp_tool_call", f"MCP: {_one_line(label, 100)}", detail
    detail = _stringify(item.get("text") or item.get("message") or item.get("error") or item)
    label = _one_line(item_type.replace("_", " ").title(), 100)
    return item_type, label, detail


class StreamTracker:
    """Incrementally consume CLI stream events and expose a bounded step snapshot."""

    def __init__(self) -> None:
        self._steps: deque[dict[str, Any]] = deque(maxlen=MAX_STEPS)
        self._steps_total = 0
        self._tool_steps: dict[str, dict[str, Any]] = {}
        self._tool_details: dict[str, str] = {}
        self._codex_items: dict[str, dict[str, Any]] = {}
        self._claude_blocks: dict[str, dict[str, Any]] = {}
        self.session_id: str | None = None
        self.last_event: str | None = None
        self.last_text = ""
        self.is_error = False
        self._saw_event = False

    def _add_step(
        self,
        kind: str,
        label: str,
        status: str,
        detail: Any,
        timestamp: float,
    ) -> dict[str, Any]:
        step = {
            "index": self._steps_total,
            "kind": kind,
            "label": _one_line(label, DETAIL_LIMIT),
            "status": status,
            "detail": _clip(_stringify(detail)),
            "timestamp": timestamp,
        }
        self._steps_total += 1
        self._steps.append(step)
        return step

    def _update_step(
        self,
        step: dict[str, Any],
        *,
        status: str | None = None,
        detail: Any = None,
        timestamp: float | None = None,
    ) -> None:
        if status is not None:
            step["status"] = status
        if detail is not None:
            step["detail"] = _clip(_stringify(detail))
        if timestamp is not None:
            step["timestamp"] = timestamp

    def feed_line(self, line: str) -> None:
        line = line.strip()
        if not line.startswith("{"):
            return
        try:
            event = json.loads(line)
        except json.JSONDecodeError:
            return
        if isinstance(event, dict):
            self.feed_event(event)

    def feed_event(self, event: dict[str, Any]) -> None:
        self._saw_event = True
        event_type = event.get("type")
        subtype = event.get("subtype")
        timestamp = _event_timestamp(event)

        session_id = event.get("session_id") or event.get("sessionId") or event.get("thread_id")
        if isinstance(session_id, str):
            self.session_id = session_id

        if event_type == "thread.started":
            self.last_event = "thread.started"
            thread_id = event.get("thread_id")
            if isinstance(thread_id, str):
                self.session_id = thread_id
            return

        if event_type == "turn.started":
            self.last_event = "turn.started"
            self._add_step("turn", "Turn started", "in_progress", "", timestamp)
            return

        if event_type in ("item.started", "item.completed"):
            item = event.get("item")
            if not isinstance(item, dict):
                return
            item_type = str(item.get("type") or "item")
            self.last_event = f"{event_type}:{item_type}"
            item_id = str(item.get("id") or "")
            status = _item_status(str(event_type), item)
            kind, label, detail = _codex_item_fields(item, status)

            step = self._codex_items.get(item_id) if item_id else None
            if step is None:
                step = self._add_step(kind, label, status, detail, timestamp)
                if item_id:
                    self._codex_items[item_id] = step
            else:
                self._update_step(step, status=status, detail=detail, timestamp=timestamp)
                step["kind"] = kind
                step["label"] = _one_line(label, DETAIL_LIMIT)

            if item_type == "agent_message":
                text = item.get("text") or item.get("message")
                if isinstance(text, str) and text.strip():
                    self.last_text = text
            if status == "failed":
                err = item.get("error") or item.get("message")
                if err:
                    pass
            return

        if event_type == "turn.completed":
            self.last_event = "turn.completed"
            self._add_step("turn", "Turn completed", "completed", "", timestamp)
            return

        if event_type == "turn.failed":
            self.last_event = "turn.failed"
            self.is_error = True
            error = event.get("error")
            if isinstance(error, dict):
                error = error.get("message") or error
            if error:
                self.last_text = _stringify(error)
            self._add_step("error", "Turn failed", "failed", error or "Turn failed", timestamp)
            return

        if event_type == "error":
            self.last_event = "error"
            self.is_error = True
            error = event.get("error")
            if isinstance(error, dict):
                error = error.get("message") or error
            message = error or event.get("message") or "Error"
            if isinstance(message, str):
                self.last_text = message
            self._add_step("error", "Error", "failed", message, timestamp)
            return

        if event_type == "system":
            self.last_event = f"system:{subtype}" if subtype else "system"
            if subtype == "init":
                detail = event.get("model") or event.get("cwd") or ""
                self._add_step("system", "Session initialized", "completed", detail, timestamp)
            return

        if event_type == "assistant":
            message = event.get("message")
            content = message.get("content") if isinstance(message, dict) else event.get("content")
            blocks = content if isinstance(content, list) else [content] if content is not None else []
            for position, block in enumerate(blocks):
                if not isinstance(block, dict):
                    if isinstance(block, str) and block.strip():
                        self.last_event = "assistant:text"
                        self.last_text = block
                        self._add_step("text", "Assistant message", "completed", block, timestamp)
                    continue
                block_type = str(block.get("type") or "text")
                block_id = str(block.get("id") or "")
                if block_type == "thinking":
                    text = block.get("thinking") or block.get("text") or ""
                    self.last_event = "assistant:thinking"
                    self._add_step("thinking", "Thinking", "completed", text, timestamp)
                elif block_type == "tool_use":
                    tool_name = str(block.get("name") or "tool")
                    tool_id = str(block.get("id") or block_id or f"claude-tool-{self._steps_total}-{position}")
                    tool_input = block.get("input")
                    target = _tool_target(tool_input)
                    label = f"Tool: {tool_name}" + (f" ({target})" if target else "")
                    detail = tool_input
                    step = self._tool_steps.get(tool_id)
                    if step is None:
                        step = self._add_step(
                            "tool_use",
                            label,
                            "in_progress",
                            detail,
                            timestamp,
                        )
                        self._tool_steps[tool_id] = step
                        self._tool_details[tool_id] = _clip(_stringify(detail))
                    else:
                        self._update_step(step, detail=detail, timestamp=timestamp)
                        step["label"] = _one_line(label, DETAIL_LIMIT)
                    self.last_event = "assistant:tool_use"
                elif block_type == "text":
                    text = str(block.get("text") or "")
                    self.last_event = "assistant:text"
                    if text.strip():
                        self.last_text = text
                    self._add_step("text", "Assistant message", "completed", text, timestamp)
                else:
                    self.last_event = f"assistant:{block_type}"
                    self._add_step(block_type, _one_line(block_type.replace("_", " ").title()), "completed", block, timestamp)
            return

        if event_type == "user":
            message = event.get("message")
            content = message.get("content") if isinstance(message, dict) else event.get("content")
            blocks = content if isinstance(content, list) else [content] if content is not None else []
            for block in blocks:
                if not isinstance(block, dict) or block.get("type") != "tool_result":
                    continue
                tool_use_id = str(block.get("tool_use_id") or "")
                is_error = bool(block.get("is_error"))
                result_text = block.get("content")
                status = "failed" if is_error else "completed"
                step = self._tool_steps.get(tool_use_id)
                if step is not None:
                    prefix = self._tool_details.get(tool_use_id, "")
                    combined = f"{prefix} | result: {_stringify(result_text)}" if prefix else result_text
                    self._update_step(step, status=status, detail=combined, timestamp=timestamp)
                else:
                    self._add_step(
                        "tool_result",
                        "Tool result",
                        status,
                        result_text,
                        timestamp,
                    )
                self.last_event = "user:tool_result"
            return

        if event_type == "result" or (
            isinstance(event.get("result"), str)
            and event_type not in ("item.started", "item.completed")
        ):
            self.last_event = "result"
            result_text = event.get("result")
            if isinstance(result_text, str):
                self.last_text = result_text
            self.is_error = bool(event.get("is_error")) or str(subtype or "") in (
                "error",
                "error_during_execution",
                "error_max_turns",
            )
            status = "failed" if self.is_error else "completed"
            detail = result_text if isinstance(result_text, str) else event.get("error")
            if not detail:
                errors = event.get("errors")
                detail = _stringify(errors) if errors else ""
            self._add_step("result", "Result", status, detail, timestamp)
            return

        if isinstance(event_type, str):
            self.last_event = event_type

    def snapshot(self) -> dict[str, Any]:
        steps = [dict(step) for step in self._steps]
        current_step = None
        if steps:
            current_step = steps[-1]["label"]
        return {
            "steps": steps,
            "steps_total": self._steps_total,
            "current_step": current_step,
            "session_id": self.session_id,
            "last_event": self.last_event,
            "last_text": self.last_text,
            "is_error": self.is_error,
        }


def parse_text(raw: str) -> dict[str, Any]:
    """Parse a complete stdout log, including pretty-printed single JSON results."""
    tracker = StreamTracker()
    stripped = raw.strip()
    if not stripped:
        return tracker.snapshot()

    try:
        whole = json.loads(stripped)
    except json.JSONDecodeError:
        for line in stripped.splitlines():
            tracker.feed_line(line)
    else:
        if isinstance(whole, dict):
            tracker.feed_event(whole)
        elif isinstance(whole, list):
            for event in whole:
                if isinstance(event, dict):
                    tracker.feed_event(event)

    if not tracker._saw_event:
        tracker.last_text = stripped
    return tracker.snapshot()


def parse_stdout(stdout_path: Path, executor: str | None = None) -> dict[str, Any]:
    """Read and parse a job stdout log. The executor hint is accepted for parity with callers."""
    del executor
    if not stdout_path.exists():
        return StreamTracker().snapshot()
    raw = stdout_path.read_text(encoding="utf-8", errors="replace")
    return parse_text(raw)
