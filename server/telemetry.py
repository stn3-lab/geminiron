"""Bounded token/cost/health telemetry and verification gates for executor jobs.

The dashboard polls every running job repeatedly, so this module caches parsed
results keyed by ``(st_size, st_mtime_ns)`` and never reads more than
``MAX_SCAN_BYTES`` from a log. Token accounting is normalized so that
``input_tokens`` always means the *total prompt input* (cached + cache-write +
uncached), which lets the frontend compute cache savings without vendor-specific
branches.
"""

from __future__ import annotations

import json
import re
import threading
from pathlib import Path
from typing import Any

MAX_SCAN_BYTES = 16 * 1024 * 1024
SUMMARY_SCAN_BYTES = 256 * 1024

# Soft warning thresholds (never terminate; surfaced as loop_health="warning").
WARN_CONSECUTIVE_ERRORS = 5
WARN_TURNS = 60
WARN_TOTAL_TOKENS = 15_000_000

_CHECK_LABELS = {
    "tests": "单测",
    "typecheck": "类型检查",
    "build": "构建",
    "lint": "规范检查",
    "diff_scope": "改动范围",
}
_CHECK_ORDER = ("tests", "typecheck", "build", "lint")
_ALLOWED_CHECK_STATUSES = {"passed", "failed", "warning", "unknown"}

_TESTS_RE = re.compile(
    r"(?:^|[\s;&|])(?:python3?\s+-m\s+)?(?:unittest|pytest|py\.test)\b"
    r"|\b(?:npx\s+)?(?:vitest|jest)\b"
    r"|\bgo\s+test\b"
    r"|\bcargo\s+test\b"
    r"|\b(?:npm|yarn|pnpm)\s+(?:run\s+)?test\b",
    re.IGNORECASE,
)
_TYPECHECK_RE = re.compile(r"\btsc\b|\bmypy\b|\bpyright\b", re.IGNORECASE)
_BUILD_RE = re.compile(
    r"\b(?:npm|yarn|pnpm)\s+run\s+build\b"
    r"|\bvite\s+build\b"
    r"|\bcargo\s+build\b"
    r"|\bgo\s+build\b"
    r"|\bmake\s+build\b",
    re.IGNORECASE,
)
_LINT_RE = re.compile(
    r"\bruff\b|\beslint\b|\b(?:npm|yarn|pnpm)\s+run\s+lint\b",
    re.IGNORECASE,
)

_SHELL_WRAPPER_RE = re.compile(
    r"^(?:/usr)?/bin/(?:zsh|bash|sh)\s+-lc\s+(.*)$", re.DOTALL
)
_VERIFICATION_MARKER_RE = re.compile(r"VERIFICATION_JSON\s*:\s*", re.IGNORECASE)
_BLOCKING_REVIEW_RE = re.compile(
    r"(?:changes?\s+requested|request(?:ing)?\s+changes|blocking|rejected"
    r"|cannot\s+approve|not\s+approved|不通过|需修改|无法通过|拒绝)",
    re.IGNORECASE,
)
_NO_BLOCKING_RE = re.compile(
    r"\bno\s+(?:blocking|critical|major)\s+issues?\b|\bno\s+issues?\s+found\b",
    re.IGNORECASE,
)

_RUNNING_STATUSES = {"running", "queued", "pending", "starting", "in_progress"}
_FAILED_STATUSES = {"failed", "timed_out", "interrupted", "canceled", "cancelled"}
_TERMINAL_STATUSES = _FAILED_STATUSES | {"completed"}

_CACHE: dict[str, tuple[int, int, dict[str, Any]]] = {}
_CACHE_LOCK = threading.Lock()


# ---------------------------------------------------------------------------
# Normalized shapes
# ---------------------------------------------------------------------------


def empty_telemetry() -> dict[str, Any]:
    """Return the canonical zeroed telemetry payload."""
    return {
        "input_tokens": 0,
        "cached_input_tokens": 0,
        "cache_creation_tokens": 0,
        "output_tokens": 0,
        "net_new_input_tokens": 0,
        "total_tokens": 0,
        "cache_hit_rate": None,
        "turns": 0,
        "tool_calls": 0,
        "total_errors": 0,
        "consecutive_errors": 0,
        "cost_usd": None,
        "has_data": False,
    }


def not_required_review() -> dict[str, Any]:
    return {
        "status": "not_required",
        "cross_reviewed": False,
        "reviewer_job_id": None,
        "reviewer_executor": None,
        "summary": None,
    }


def _empty_analysis() -> dict[str, Any]:
    return {"telemetry": empty_telemetry(), "checks": {}}


def clear_cache() -> None:
    """Drop the stat-keyed parse cache (tests and long-lived state resets)."""
    with _CACHE_LOCK:
        _CACHE.clear()


# ---------------------------------------------------------------------------
# Bounded, cached log analysis
# ---------------------------------------------------------------------------


def _read_bounded(path: Path, max_bytes: int = MAX_SCAN_BYTES) -> str:
    """Read at most ``max_bytes`` from a log, preferring the tail for huge logs."""
    try:
        size = path.stat().st_size
        with path.open("rb") as handle:
            if size > max_bytes:
                handle.seek(size - max_bytes)
            return handle.read(max_bytes).decode("utf-8", errors="replace")
    except OSError:
        return ""


def analyze_stdout(path: Path | str, executor: str | None) -> dict[str, Any]:
    """Return cached ``{telemetry, checks}`` for a stdout log.

    The cache key is the file path plus ``(size, mtime_ns)`` so repeated
    dashboard polls are a single ``stat`` call until the executor writes again.
    """
    path = Path(path)
    try:
        stat = path.stat()
    except OSError:
        return _empty_analysis()
    signature = (stat.st_size, stat.st_mtime_ns)
    key = str(path)
    with _CACHE_LOCK:
        cached = _CACHE.get(key)
    if cached is not None and cached[0] == signature[0] and cached[1] == signature[1]:
        return cached[2]

    text = _read_bounded(path)
    if executor == "claude":
        analysis = _parse_claude(text)
    elif executor == "codex":
        analysis = _parse_codex(text)
    else:
        analysis = _parse_generic(text)
    with _CACHE_LOCK:
        _CACHE[key] = (signature[0], signature[1], analysis)
    return analysis


def read_telemetry(path: Path | str, executor: str | None) -> dict[str, Any]:
    telemetry = analyze_stdout(path, executor)["telemetry"]
    return dict(telemetry)


def read_checks(path: Path | str, executor: str | None) -> dict[str, dict[str, str]]:
    checks = analyze_stdout(path, executor)["checks"]
    return {name: dict(value) for name, value in checks.items()}


# ---------------------------------------------------------------------------
# Parsing helpers
# ---------------------------------------------------------------------------


def _int(value: Any) -> int:
    if isinstance(value, bool):
        return 0
    try:
        return max(0, int(value))
    except (TypeError, ValueError):
        return 0


def _stringify(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, str):
        return value
    if isinstance(value, (int, float, bool)):
        return str(value)
    if isinstance(value, list):
        return "\n".join(part for part in (_stringify(item) for item in value) if part)
    if isinstance(value, dict):
        try:
            return json.dumps(value, ensure_ascii=False, sort_keys=True)
        except (TypeError, ValueError):
            return str(value)
    return str(value)


def _one_line(value: Any, limit: int = 160) -> str:
    text = " ".join(_stringify(value).split())
    if len(text) <= limit:
        return text
    return text[: max(0, limit - 3)] + "..."


def unwrap_command(command: Any) -> str:
    text = _stringify(command).strip()
    match = _SHELL_WRAPPER_RE.match(text)
    if not match:
        return text
    payload = match.group(1).strip()
    if len(payload) >= 2 and payload[0] == payload[-1] and payload[0] in ("'", '"'):
        payload = payload[1:-1]
    return payload.strip()


def classify_command(command: str) -> str | None:
    """Map a shell command to a verification check name, or None."""
    if not command:
        return None
    if _TESTS_RE.search(command):
        return "tests"
    if _TYPECHECK_RE.search(command):
        return "typecheck"
    if _BUILD_RE.search(command):
        return "build"
    if _LINT_RE.search(command):
        return "lint"
    return None


def _failure_detail(output: str, command: str) -> str:
    for line in output.splitlines():
        if re.search(r"(?i)\b(failed|failure|error|traceback|not found|expected)\b", line):
            return _one_line(line, 140)
    return _one_line(command, 140) or "check failed"


def _success_detail(name: str, output: str, command: str) -> str:
    if name == "tests":
        match = re.search(r"(\d+)\s+(?:tests?|specs?)\s+passed", output, re.IGNORECASE)
        if not match:
            match = re.search(r"Ran\s+(\d+)\s+tests?", output, re.IGNORECASE)
        if not match:
            match = re.search(r"(\d+)\s+passed", output, re.IGNORECASE)
        if match:
            return f"{match.group(1)} tests passed"
    return _one_line(command, 140)


def _record_check(
    checks: dict[str, dict[str, str]],
    command: str,
    success: bool,
    output: str,
) -> None:
    name = classify_command(command)
    if name is None:
        return
    detail = _success_detail(name, output, command) if success else _failure_detail(output, command)
    checks[name] = {"status": "passed" if success else "failed", "detail": detail}


class _Accumulator:
    def __init__(self) -> None:
        self.telemetry = empty_telemetry()
        self.checks: dict[str, dict[str, str]] = {}
        # Claude live (intermediate) usage.
        self.live_uncached = 0
        self.live_cached = 0
        self.live_creation = 0
        self.live_output = 0
        self.live_turns = 0
        # Claude final result usage overrides live totals when present.
        self.final_usage: dict[str, Any] | None = None
        self.final_turns: int | None = None
        self.cost_usd: float | None = None

    def mark_data(self) -> None:
        self.telemetry["has_data"] = True

    def add_claude_usage(self, usage: dict[str, Any], *, final: bool) -> None:
        self.mark_data()
        uncached = _int(usage.get("input_tokens"))
        cached = _int(usage.get("cache_read_input_tokens"))
        creation = _int(usage.get("cache_creation_input_tokens"))
        output = _int(usage.get("output_tokens"))
        if final:
            self.final_usage = {
                "uncached": uncached,
                "cached": cached,
                "creation": creation,
                "output": output,
            }
            return
        self.live_uncached += uncached
        self.live_cached += cached
        self.live_creation += creation
        self.live_output += output

    def add_codex_usage(self, usage: dict[str, Any]) -> None:
        self.mark_data()
        tele = self.telemetry
        tele["input_tokens"] += _int(usage.get("input_tokens"))
        tele["cached_input_tokens"] += _int(
            usage.get("cached_input_tokens", usage.get("cache_read_input_tokens"))
        )
        tele["output_tokens"] += _int(usage.get("output_tokens"))

    def finalize_claude(self) -> dict[str, Any]:
        tele = self.telemetry
        if self.final_usage is not None:
            uncached = self.final_usage["uncached"]
            cached = self.final_usage["cached"]
            creation = self.final_usage["creation"]
            output = self.final_usage["output"]
        else:
            uncached = self.live_uncached
            cached = self.live_cached
            creation = self.live_creation
            output = self.live_output
        tele["input_tokens"] = uncached + cached + creation
        tele["cached_input_tokens"] = cached
        tele["cache_creation_tokens"] = creation
        tele["output_tokens"] = output
        tele["turns"] = self.final_turns if self.final_turns is not None else self.live_turns
        tele["cost_usd"] = self.cost_usd
        return _finalize(tele)

    def finalize_codex(self, turns: int) -> dict[str, Any]:
        tele = self.telemetry
        tele["turns"] = turns
        return _finalize(tele)


def _finalize(tele: dict[str, Any]) -> dict[str, Any]:
    input_tokens = tele["input_tokens"]
    cached = tele["cached_input_tokens"]
    tele["net_new_input_tokens"] = max(0, input_tokens - cached)
    tele["total_tokens"] = input_tokens + tele["output_tokens"]
    tele["cache_hit_rate"] = round(cached / input_tokens, 4) if input_tokens > 0 else None
    return tele


def _iter_events(text: str):
    for line in text.splitlines():
        line = line.strip()
        if not line.startswith("{"):
            continue
        try:
            event = json.loads(line)
        except json.JSONDecodeError:
            continue
        if isinstance(event, dict):
            yield event


def _content_blocks(message: Any, fallback: Any = None) -> list[Any]:
    content = message.get("content") if isinstance(message, dict) else fallback
    if isinstance(content, list):
        return content
    if content is None:
        return []
    return [content]


def _parse_claude(text: str) -> dict[str, Any]:
    acc = _Accumulator()
    tool_commands: dict[str, str] = {}

    for event in _iter_events(text):
        event_type = event.get("type")
        if event_type == "assistant":
            acc.live_turns += 1
            acc.mark_data()
            message = event.get("message")
            if isinstance(message, dict):
                usage = message.get("usage")
                if isinstance(usage, dict):
                    acc.add_claude_usage(usage, final=False)
            for block in _content_blocks(message, event.get("content")):
                if not isinstance(block, dict) or block.get("type") != "tool_use":
                    continue
                acc.telemetry["tool_calls"] += 1
                tool_input = block.get("input")
                command = tool_input.get("command") if isinstance(tool_input, dict) else None
                command = unwrap_command(command) if command else ""
                if command:
                    tool_id = str(block.get("id") or "")
                    if tool_id:
                        tool_commands[tool_id] = command
        elif event_type == "user":
            message = event.get("message")
            for block in _content_blocks(message, event.get("content")):
                if not isinstance(block, dict) or block.get("type") != "tool_result":
                    continue
                acc.mark_data()
                is_error = bool(block.get("is_error"))
                tool_use_id = str(block.get("tool_use_id") or "")
                output = _stringify(block.get("content"))
                command = tool_commands.get(tool_use_id)
                if command:
                    _record_check(acc.checks, command, not is_error, output)
                if is_error:
                    acc.telemetry["total_errors"] += 1
                    acc.telemetry["consecutive_errors"] += 1
                else:
                    acc.telemetry["consecutive_errors"] = 0
        elif event_type == "result":
            acc.mark_data()
            usage = event.get("usage")
            if isinstance(usage, dict):
                acc.add_claude_usage(usage, final=True)
            num_turns = event.get("num_turns")
            if isinstance(num_turns, int) and not isinstance(num_turns, bool) and num_turns >= 0:
                acc.final_turns = num_turns
            cost = event.get("total_cost_usd")
            if isinstance(cost, (int, float)) and not isinstance(cost, bool):
                acc.cost_usd = float(cost)

    telemetry = acc.finalize_claude()
    return {"telemetry": telemetry, "checks": acc.checks}


def _parse_codex(text: str) -> dict[str, Any]:
    acc = _Accumulator()
    turn_completed = 0
    turn_started = 0

    for event in _iter_events(text):
        event_type = event.get("type")
        if event_type == "turn.started":
            turn_started += 1
            acc.mark_data()
            continue
        if event_type == "turn.completed":
            turn_completed += 1
            acc.mark_data()
            usage = event.get("usage")
            if isinstance(usage, dict):
                acc.add_codex_usage(usage)
            continue
        if event_type in ("turn.failed", "error"):
            acc.mark_data()
            acc.telemetry["total_errors"] += 1
            acc.telemetry["consecutive_errors"] += 1
            continue
        if event_type not in ("item.started", "item.completed"):
            continue

        item = event.get("item")
        if not isinstance(item, dict):
            continue
        acc.mark_data()
        item_type = str(item.get("type") or "")
        status = str(item.get("status") or "").strip().lower()

        if event_type == "item.completed" and item_type in ("command_execution", "mcp_tool_call"):
            acc.telemetry["tool_calls"] += 1

        if item_type == "error" or status in ("failed", "error", "cancelled", "canceled"):
            acc.telemetry["total_errors"] += 1
            acc.telemetry["consecutive_errors"] += 1
            continue

        if item_type == "command_execution" and event_type == "item.completed":
            command = unwrap_command(item.get("command"))
            output = _stringify(item.get("aggregated_output") or item.get("output") or item.get("text"))
            exit_code = item.get("exit_code")
            if isinstance(exit_code, int) and not isinstance(exit_code, bool):
                success = exit_code == 0
                _record_check(acc.checks, command, success, output)
                if success:
                    acc.telemetry["consecutive_errors"] = 0
                else:
                    acc.telemetry["total_errors"] += 1
                    acc.telemetry["consecutive_errors"] += 1
            elif status in ("completed", "success", "succeeded"):
                acc.telemetry["consecutive_errors"] = 0

        if item_type == "mcp_tool_call" and event_type == "item.completed":
            if status in ("completed", "success", "succeeded") or item.get("error") is None:
                acc.telemetry["consecutive_errors"] = 0

    turns = turn_completed if turn_completed else turn_started
    telemetry = acc.finalize_codex(turns)
    return {"telemetry": telemetry, "checks": acc.checks}


def _parse_generic(text: str) -> dict[str, Any]:
    return {"telemetry": empty_telemetry(), "checks": {}}


# ---------------------------------------------------------------------------
# Verification extraction
# ---------------------------------------------------------------------------


def _normalize_check_status(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    status = value.strip().lower()
    aliases = {
        "pass": "passed",
        "passing": "passed",
        "success": "passed",
        "ok": "passed",
        "green": "passed",
        "fail": "failed",
        "failing": "failed",
        "error": "failed",
        "red": "failed",
        "warn": "warning",
        "warnings": "warning",
        "skip": "unknown",
        "skipped": "unknown",
        "not_run": "unknown",
    }
    status = aliases.get(status, status)
    return status if status in _ALLOWED_CHECK_STATUSES else None


def _extract_verification_json(summary_text: str) -> dict[str, dict[str, str]]:
    if not summary_text or "verification_json" not in summary_text.lower():
        return {}
    match = _VERIFICATION_MARKER_RE.search(summary_text)
    if not match:
        return {}
    tail = summary_text[match.end():]
    start = tail.find("{")
    if start < 0:
        return {}
    try:
        payload, _ = json.JSONDecoder().raw_decode(tail[start:])
    except json.JSONDecodeError:
        return {}
    if not isinstance(payload, dict):
        return {}
    return _flatten_verification_payload(payload)


def _flatten_verification_payload(payload: dict[str, Any]) -> dict[str, dict[str, str]]:
    result: dict[str, dict[str, str]] = {}

    def absorb(name: Any, value: Any) -> None:
        if not isinstance(name, str) or name not in _CHECK_LABELS:
            return
        status = None
        detail = ""
        if isinstance(value, str):
            status = _normalize_check_status(value)
        elif isinstance(value, dict):
            status = _normalize_check_status(value.get("status"))
            detail = _one_line(value.get("detail") or "", 160)
        if status:
            result[name] = {"status": status, "detail": detail}

    checks = payload.get("checks")
    if isinstance(checks, list):
        for entry in checks:
            if isinstance(entry, dict):
                absorb(entry.get("name"), entry)
    for name in _CHECK_LABELS:
        if name in payload:
            absorb(name, payload[name])
    return result


def build_checks(
    detected: dict[str, dict[str, str]] | None,
    summary_text: str = "",
) -> list[dict[str, str]]:
    """Materialize the full test/typecheck/build/lint checklist (unknown is honest)."""
    merged: dict[str, dict[str, str]] = {}
    for name, value in (detected or {}).items():
        if name in _CHECK_LABELS:
            status = _normalize_check_status(value.get("status"))
            if status:
                merged[name] = {"status": status, "detail": _one_line(value.get("detail") or "", 160)}
    merged.update(_extract_verification_json(summary_text))

    checks: list[dict[str, str]] = []
    for name in _CHECK_ORDER:
        if name == "lint" and name not in merged:
            continue
        entry = merged.get(name) or {"status": "unknown", "detail": ""}
        checks.append(
            {
                "name": name,
                "label": _CHECK_LABELS[name],
                "status": entry["status"],
                "detail": entry["detail"],
            }
        )
    return checks


def _normalize_changed_path(line: str) -> str:
    text = line.rstrip().strip('"')
    # Preserve leading status columns while stripping `git status --short` codes.
    if (
        len(text) >= 3
        and text[0] in " MADRCU?!"
        and text[1] in " MADRCU?!"
        and text[2] == " "
    ):
        text = text[3:]
    text = text.strip().strip('"')
    if " -> " in text:
        text = text.split(" -> ", 1)[1].strip()
    return text


def _diff_scope_paths(changed_files: list[str]) -> list[str]:
    paths: list[str] = []
    for line in changed_files:
        if not isinstance(line, str) or not line.strip():
            continue
        path = _normalize_changed_path(line)
        if path and path not in paths:
            paths.append(path)
    return paths


def _matches_prefix(path: str, prefix: str) -> bool:
    prefix = prefix.strip().strip("/")
    if not prefix or prefix == ".":
        return True
    return path == prefix or path.startswith(prefix + "/")


def build_diff_scope(
    changed_files: list[str] | None,
    files_changed: int | None,
    diff_stat: str,
    allowed_paths: list[str] | None,
) -> dict[str, Any]:
    paths = _diff_scope_paths(changed_files or [])
    stat = diff_stat or ""
    stat_files = re.search(r"(\d+)\s+files?\s+changed", stat)
    insertions = re.search(r"(\d+)\s+insertions?\(\+\)", stat)
    deletions = re.search(r"(\d+)\s+deletions?\(-\)", stat)

    if files_changed is None or files_changed < 0:
        files_changed = len(paths)
    if stat_files:
        files_changed = max(files_changed, int(stat_files.group(1)))

    outside: list[str] = []
    prefixes = [p for p in (allowed_paths or []) if isinstance(p, str) and p.strip()]
    if prefixes:
        for path in paths:
            if not any(_matches_prefix(path, prefix) for prefix in prefixes):
                outside.append(path)

    return {
        "files_changed": files_changed,
        "insertions": int(insertions.group(1)) if insertions else 0,
        "deletions": int(deletions.group(1)) if deletions else 0,
        "outside_allowed_paths": outside,
    }


def _diff_check(diff_scope: dict[str, Any]) -> dict[str, str]:
    outside = diff_scope.get("outside_allowed_paths") or []
    files_changed = int(diff_scope.get("files_changed") or 0)
    if outside:
        status = "warning"
        detail = "outside scope: " + ", ".join(outside[:3])
    elif files_changed > 0:
        status = "passed"
        detail = (
            f"{files_changed} files "
            f"(+{diff_scope.get('insertions', 0)} / -{diff_scope.get('deletions', 0)})"
        )
    else:
        status = "unknown"
        detail = ""
    return {"name": "diff_scope", "label": _CHECK_LABELS["diff_scope"], "status": status, "detail": detail}


def compute_gate_status(
    *,
    status: str | None,
    checks: list[dict[str, Any]],
    diff_scope: dict[str, Any],
    review: dict[str, Any],
    loop_health: str,
    role: str | None,
    mode: str | None,
) -> str:
    normalized = str(status or "").strip().lower().replace("-", "_")
    review = review or not_required_review()

    # Hard failures win over every softer signal.
    if normalized in _FAILED_STATUSES:
        return "failed"
    if any(str(check.get("status")) == "failed" for check in checks):
        return "failed"
    if review.get("status") == "changes_requested":
        return "failed"

    # Real warnings: a live loop warning or out-of-scope edits.
    if loop_health in ("warning", "tripped"):
        return "warning"
    if diff_scope.get("outside_allowed_paths"):
        return "warning"

    # Only the automated verification checks count toward pass/unverified; the
    # diff_scope row is a scope signal, not a test/build result.
    real_checks = [check for check in checks if check.get("name") != "diff_scope"]
    if any(str(check.get("status")) == "warning" for check in real_checks):
        return "warning"
    has_passed_check = any(str(check.get("status")) == "passed" for check in real_checks)

    if normalized in _RUNNING_STATUSES or review.get("status") == "pending":
        return "pending"

    if normalized == "completed":
        if has_passed_check:
            return "passed"
        if role in ("explorer", "reviewer"):
            return "passed"
        # Completed cleanly but no automated test/build/typecheck command ran:
        # this is honestly unverified, not a warning (legacy or doc/config work).
        return "unverified"

    return "pending"


def build_verification(
    *,
    checks: list[dict[str, Any]],
    diff_scope: dict[str, Any],
    review: dict[str, Any] | None,
    status: str | None,
    role: str | None,
    mode: str | None,
    loop_health: str = "ok",
) -> dict[str, Any]:
    final_checks = [dict(check) for check in checks]
    final_checks.append(_diff_check(diff_scope))
    review_info = review or not_required_review()
    return {
        "gate_status": compute_gate_status(
            status=status,
            checks=final_checks,
            diff_scope=diff_scope,
            review=review_info,
            loop_health=loop_health,
            role=role,
            mode=mode,
        ),
        "checks": final_checks,
        "diff_scope": diff_scope,
        "review": review_info,
    }


# ---------------------------------------------------------------------------
# Cross-review linkage
# ---------------------------------------------------------------------------


def _peer_summary(meta: dict[str, Any]) -> str:
    raw_path = meta.get("last_msg_path")
    if not isinstance(raw_path, str) or not raw_path:
        return ""
    try:
        return _read_bounded(Path(raw_path), SUMMARY_SCAN_BYTES).strip()
    except OSError:
        return ""


def _review_is_blocking(summary: str) -> bool:
    if not summary:
        return False
    if _NO_BLOCKING_RE.search(summary):
        return False
    return bool(_BLOCKING_REVIEW_RE.search(summary))


def compute_review(job_meta: dict[str, Any], peers: list[dict[str, Any]]) -> dict[str, Any]:
    """Resolve whether a reviewer job in the same batch approved this job."""
    job_id = job_meta.get("job_id")
    batch_id = job_meta.get("batch_id")
    candidates: list[dict[str, Any]] = []
    for peer in peers or []:
        if not isinstance(peer, dict) or peer.get("job_id") == job_id:
            continue
        if peer.get("role") != "reviewer":
            continue
        depends_on = peer.get("depends_on") or []
        if job_id not in depends_on:
            continue
        peer_batch = peer.get("batch_id")
        if batch_id and peer_batch and peer_batch != batch_id:
            continue
        candidates.append(peer)

    if not candidates:
        return not_required_review()

    def _created_at(item: dict[str, Any]) -> float:
        try:
            return float(item.get("created_at") or 0)
        except (TypeError, ValueError):
            return 0.0

    reviewer = max(candidates, key=_created_at)
    reviewer_status = str(reviewer.get("status") or "").strip().lower().replace("-", "_")
    summary = _peer_summary(reviewer)
    exit_code = reviewer.get("exit_code")
    exited_nonzero = (
        isinstance(exit_code, int) and not isinstance(exit_code, bool) and exit_code != 0
    )

    if reviewer_status in _RUNNING_STATUSES:
        status = "pending"
    elif reviewer_status == "completed":
        status = (
            "changes_requested"
            if exited_nonzero or _review_is_blocking(summary)
            else "approved"
        )
    elif reviewer_status in _FAILED_STATUSES:
        status = "changes_requested"
    else:
        status = "pending"

    reviewer_executor = reviewer.get("executor")
    return {
        "status": status,
        "cross_reviewed": bool(
            reviewer_executor and job_meta.get("executor") and reviewer_executor != job_meta.get("executor")
        ),
        "reviewer_job_id": reviewer.get("job_id"),
        "reviewer_executor": reviewer_executor,
        "summary": _one_line(summary, 300) or None,
    }


# ---------------------------------------------------------------------------
# Loop health and rollups
# ---------------------------------------------------------------------------


def evaluate_loop_health(
    telemetry: dict[str, Any],
    *,
    status: str | None = None,
    timeout_reason: str | None = None,
    persisted: str | None = None,
) -> tuple[str, str | None]:
    """Return ``(loop_health, loop_warning_reason)`` from telemetry + persisted state.

    High turn/token totals only warn while a job is still active, so a big but
    cleanly finished task never stays flagged forever. Terminal jobs only warn on
    real trouble: a tripped guard, or an unrecovered error streak in a job that did
    not complete cleanly.
    """
    if timeout_reason == "loop_guard" or persisted == "tripped":
        return "tripped", "循环熔断：达到硬性循环/预算上限"

    telemetry = telemetry or {}
    normalized = str(status or "").strip().lower().replace("-", "_")
    consecutive = _int(telemetry.get("consecutive_errors"))
    turns = _int(telemetry.get("turns"))
    total_tokens = _int(telemetry.get("total_tokens"))

    if normalized in _TERMINAL_STATUSES:
        # A cleanly completed job is healthy regardless of how large the task was.
        if normalized != "completed" and consecutive >= WARN_CONSECUTIVE_ERRORS:
            return "warning", f"连续工具错误 {consecutive} 次，任务未正常完成"
        return "ok", None

    # Active (or unknown) job: surface in-flight budget/error pressure so AGY and
    # the user can intervene before it becomes a hard failure.
    reasons: list[str] = []
    if consecutive >= WARN_CONSECUTIVE_ERRORS:
        reasons.append(f"连续工具错误 {consecutive} 次，可能在反复试错")
    if turns >= WARN_TURNS:
        reasons.append(f"轮次偏多（{turns} 轮）")
    if total_tokens >= WARN_TOTAL_TOKENS:
        reasons.append(f"token 消耗偏高（约 {total_tokens / 1_000_000:.1f}M）")
    if reasons:
        return "warning", "；".join(reasons) + "，建议关注或适时干预"
    return "ok", None


def _telemetry_of(job: dict[str, Any]) -> dict[str, Any]:
    telemetry = job.get("telemetry")
    return telemetry if isinstance(telemetry, dict) else empty_telemetry()


def _verification_of(job: dict[str, Any]) -> dict[str, Any]:
    verification = job.get("verification")
    return verification if isinstance(verification, dict) else {}


def _hotspot(jobs: list[dict[str, Any]]) -> tuple[str | None, str | None]:
    """Pick the single most actionable live issue.

    Only genuine active problems count: a tripped/warning loop guard, a stalled or
    warning idle state, or a running/failed job that is actually erroring. A clean
    completed historical job is never a hotspot, even if its gate is merely
    ``unverified``.
    """
    best: dict[str, Any] | None = None
    best_score = 0
    best_reason: str | None = None
    for job in jobs:
        loop_health = str(job.get("loop_health") or "")
        status = str(job.get("status") or "").strip().lower().replace("-", "_")
        idle_state = str(job.get("idle_state") or "")
        telemetry = _telemetry_of(job)
        consecutive = _int(telemetry.get("consecutive_errors"))
        total_errors = _int(telemetry.get("total_errors"))
        reason = None
        score = 0
        if loop_health == "tripped" or job.get("timeout_reason") == "loop_guard":
            score, reason = 4, "loop_guard"
        elif loop_health == "warning":
            score, reason = 3, "loop_warning"
        elif idle_state == "stalled":
            score, reason = 3, "stalled"
        elif idle_state == "warn":
            score, reason = 2, "idle_warning"
        elif status == "failed":
            score, reason = 2, "job_failed"
        elif status == "running" and (consecutive > 0 or total_errors > 0):
            score, reason = 1, "job_errors"
        if score > best_score:
            best, best_score, best_reason = job, score, reason
    if best is None:
        return None, None
    return best.get("job_id"), best_reason


def summarize_health(jobs: list[dict[str, Any]]) -> dict[str, Any]:
    """Aggregate telemetry, loop, and verification gates across jobs."""
    totals = {
        "input_tokens": 0,
        "cached_input_tokens": 0,
        "cache_creation_tokens": 0,
        "output_tokens": 0,
        "net_new_input_tokens": 0,
        "total_tokens": 0,
        "total_turns": 0,
        "total_errors": 0,
    }
    costs: list[float] = []
    counts = {
        "running_jobs": 0,
        "completed_jobs": 0,
        "failed_jobs": 0,
        "warning_jobs": 0,
        "loop_tripped_jobs": 0,
        "gate_passed_jobs": 0,
        "gate_warning_jobs": 0,
        "gate_failed_jobs": 0,
        "gate_unverified_jobs": 0,
    }
    for job in jobs:
        tele = _telemetry_of(job)
        for key in totals:
            source = "turns" if key == "total_turns" else key
            totals[key] += _int(tele.get(source))
        cost = tele.get("cost_usd")
        if isinstance(cost, (int, float)) and not isinstance(cost, bool):
            costs.append(float(cost))

        status = str(job.get("status") or "").strip().lower()
        if status == "running":
            counts["running_jobs"] += 1
        elif status == "completed":
            counts["completed_jobs"] += 1
        elif status == "failed":
            counts["failed_jobs"] += 1

        loop_health = str(job.get("loop_health") or "")
        if loop_health == "warning":
            counts["warning_jobs"] += 1
        if loop_health == "tripped" or job.get("timeout_reason") == "loop_guard":
            counts["loop_tripped_jobs"] += 1

        gate = str(_verification_of(job).get("gate_status") or "")
        if gate == "passed":
            counts["gate_passed_jobs"] += 1
        elif gate == "warning":
            counts["gate_warning_jobs"] += 1
        elif gate == "failed":
            counts["gate_failed_jobs"] += 1
        elif gate == "unverified":
            counts["gate_unverified_jobs"] += 1

    input_tokens = totals["input_tokens"]
    hotspot_job_id, hotspot_reason = _hotspot(jobs)
    return {
        "total_jobs": len(jobs),
        **counts,
        # Denominator for a "verified/total" badge: only jobs with a real
        # pass/warning/fail gate outcome. Unverified legacy jobs are excluded so the
        # UI never shows a false-alarm "0/6".
        "gate_verified_total": (
            counts["gate_passed_jobs"]
            + counts["gate_warning_jobs"]
            + counts["gate_failed_jobs"]
        ),
        **totals,
        "cache_hit_rate": (
            round(totals["cached_input_tokens"] / input_tokens, 4) if input_tokens > 0 else None
        ),
        "cost_usd": round(sum(costs), 6) if costs else None,
        "hotspot_job_id": hotspot_job_id,
        "hotspot_reason": hotspot_reason,
    }
