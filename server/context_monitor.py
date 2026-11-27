"""Real-time context & usage aggregation for Antigravity conversations.

The module is intentionally dependency-free (stdlib only) and bounded: every
filesystem scan is cached by its signature ``(path, mtime_ns, size)`` so a
side-panel poll is a handful of ``stat`` calls once the underlying artifacts
stop changing.  It also aggregates the token usage of the GeminIron jobs that
Antigravity dispatched (including legacy ``local-executors`` history when the
default state root is in use), never of standalone Claude/Codex sessions.
"""

from __future__ import annotations

import json
import os
import re
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Callable

try:  # Imported both as ``import context_monitor`` and as part of the package.
    import telemetry as _telemetry
except ImportError:  # pragma: no cover - package import fallback
    from . import telemetry as _telemetry

SURFACE = "context_monitor"
DEFAULT_WINDOW = "since_reset"
VALID_WINDOWS = ("5h", "since_reset", "today", "7d", "all")

DEFAULT_SETTINGS: dict[str, Any] = {
    "compact_warn_tokens": 150_000,
    "reset_mode": "weekly",
    "weekly_reset_weekday": 4,
    "weekly_reset_hour": 6,
    "custom_reset_iso": "",
    "context_window_override": 0,
}

SETTINGS_BOUNDS = {
    "compact_warn_tokens": (20_000, 900_000),
    "weekly_reset_weekday": (0, 6),
    "weekly_reset_hour": (0, 23),
    "context_window_override": (0, 2_000_000),
}

_WEEKDAY_CN = ("周一", "周二", "周三", "周四", "周五", "周六", "周日")
_KNOWN_STEP_TYPES = {"USER_INPUT", "PLANNER_RESPONSE", "CHECKPOINT", "SYSTEM_MESSAGE", "GENERIC"}
_MODEL_TURN_TYPES = ("PLANNER_RESPONSE",)
_USAGE_TYPES = ("PLANNER_RESPONSE", "CHECKPOINT")
_DEFAULT_STATIC_OVERHEAD = 12_000
_AUTOCOMPACT_RATIO = 0.05
_MAX_TURNS = 120
_MAX_CONVERSATIONS = 60
_MAX_FILES = 400

_CJK_RE = re.compile(r"[぀-ヿ㐀-䶿一-鿿豈-﫿가-힯]")
_FILE_URI_RE = re.compile(r"file://([^\"'\\\s\]\},]+)")
_TITLE_RE = re.compile(r'title:\s*"((?:\\.|[^"\\])*)"')


# ---------------------------------------------------------------------------
# Small value helpers
# ---------------------------------------------------------------------------


def now_local() -> datetime:
    return datetime.now().astimezone()


def _as_int(value: Any, default: int = 0) -> int:
    if isinstance(value, bool):
        return default
    try:
        return int(value)
    except (TypeError, ValueError):
        return default


def _text(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, str):
        return value
    if isinstance(value, (int, float, bool)):
        return str(value)
    try:
        return json.dumps(value, ensure_ascii=False, sort_keys=True)
    except (TypeError, ValueError):
        return str(value)


def _iso(dt: datetime | None) -> str | None:
    if dt is None:
        return None
    return dt.astimezone().isoformat(timespec="seconds")


def _parse_dt(value: Any) -> datetime | None:
    if isinstance(value, datetime):
        return value if value.tzinfo is not None else value.astimezone()
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        try:
            return datetime.fromtimestamp(float(value)).astimezone()
        except (OverflowError, OSError, ValueError):
            return None
    if not isinstance(value, str):
        return None
    text = value.strip()
    if not text:
        return None
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    try:
        parsed = datetime.fromisoformat(text)
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.astimezone()
    return parsed


def _epoch(value: Any) -> float | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return float(value)
    parsed = _parse_dt(value)
    return parsed.timestamp() if parsed else None


def estimate_tokens(text: Any) -> int:
    """UTF-8 aware token estimate (~0.75 tok/CJK char, ~0.26 tok/ASCII char)."""
    value = _text(text)
    if not value:
        return 0
    cjk = len(_CJK_RE.findall(value))
    other = len(value) - cjk
    return max(1, round(cjk * 0.75 + other * 0.26))


def _snippet(text: Any, limit: int = 60) -> str:
    cleaned = re.sub(r"<[^>]{1,200}>", " ", _text(text))
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    if len(cleaned) <= limit:
        return cleaned
    return cleaned[: max(0, limit - 3)].rstrip() + "..."


def _model_tier(model: str) -> str:
    name = model.lower()
    if "flash" in name:
        return "flash"
    if any(token in name for token in ("high", "pro", "opus", "ultra", "xhigh")):
        return "high"
    if any(token in name for token in ("medium", "sonnet", "haiku", "mini", "low")):
        return "medium"
    return "other"


def _window_limit_for(model: str, override: int) -> int:
    if override > 0:
        return int(override)
    name = model.lower()
    if "claude" in name:
        return 200_000
    return 1_000_000


def _avg(values: list[float]) -> float:
    if not values:
        return 0.0
    return round(sum(values) / len(values), 4)


def _rate(part: int, total: int) -> float:
    if total <= 0:
        return 0.0
    return round(part / total, 4)


def _unescape_pbtxt(text: str) -> str:
    out: list[str] = []
    index = 0
    escapes = {"n": "\n", "t": "\t", "r": "\r", '"': '"', "\\": "\\"}
    while index < len(text):
        char = text[index]
        if char == "\\" and index + 1 < len(text):
            nxt = text[index + 1]
            if nxt in escapes:
                out.append(escapes[nxt])
                index += 2
                continue
            if nxt == "u" and index + 6 <= len(text):
                try:
                    out.append(chr(int(text[index + 2 : index + 6], 16)))
                    index += 6
                    continue
                except ValueError:
                    pass
            out.append(nxt)
            index += 2
            continue
        out.append(char)
        index += 1
    return "".join(out)


def _unquote(value: Any) -> str:
    text = _text(value).strip()
    if len(text) >= 2 and text[0] == text[-1] and text[0] in ('"', "'"):
        if text[0] == '"':
            try:
                return json.loads(text)
            except (TypeError, ValueError):
                return text[1:-1]
        return text[1:-1]
    return text


def _arg(args: dict[str, Any], *names: str) -> str:
    lowered = {str(key).lower(): value for key, value in args.items()}
    for name in names:
        if name.lower() in lowered:
            value = _unquote(lowered[name.lower()])
            if value:
                return value
    return ""


def _norm_path(value: Any) -> str:
    text = _unquote(value)
    if not text:
        return ""
    try:
        return os.path.realpath(os.path.expanduser(text))
    except (OSError, ValueError):
        return text


def _normalize_tool_calls(value: Any) -> list[dict[str, Any]]:
    if isinstance(value, str):
        try:
            value = json.loads(value)
        except (TypeError, ValueError):
            return []
    if not isinstance(value, list):
        return []
    calls: list[dict[str, Any]] = []
    for item in value:
        if not isinstance(item, dict):
            continue
        name = _text(item.get("name"))
        args = item.get("args")
        if isinstance(args, str):
            try:
                parsed = json.loads(args)
            except (TypeError, ValueError):
                parsed = {"_raw": args}
            args = parsed
        if not isinstance(args, dict):
            args = {}
        calls.append({"name": name, "args": args})
    return calls


def _normalize_step_type(raw: Any) -> str:
    value = _text(raw).upper()
    return value if value in _KNOWN_STEP_TYPES else "GENERIC"


# ---------------------------------------------------------------------------
# Monitor
# ---------------------------------------------------------------------------


class ContextMonitor:
    """Thread-safe, incrementally cached context/usage aggregator."""

    def __init__(
        self,
        antigravity_dir: Path | str | None = None,
        plugins_dir: Path | str | None = None,
        state_dir: Path | str | None = None,
        clock: Callable[[], datetime] | None = None,
    ) -> None:
        home = Path.home()
        self.antigravity_dir = Path(
            antigravity_dir or os.environ.get("ANTIGRAVITY_DIR") or (home / ".gemini" / "antigravity")
        ).expanduser()
        self.plugins_dir = Path(
            plugins_dir or os.environ.get("ANTIGRAVITY_PLUGINS_DIR") or (home / ".gemini" / "config" / "plugins")
        ).expanduser()
        default_state_dir = self.antigravity_dir / "plugin_data" / "geminiron"
        self.state_dir = Path(
            state_dir
            or os.environ.get("PLUGIN_DATA")
            or os.environ.get("GEMINIRON_STATE_DIR")
            or os.environ.get("LOCAL_EXECUTORS_STATE_DIR")
            or default_state_dir
        ).expanduser()
        # Legacy Antigravity installs keep their job history under the old
        # plugin id. Only the canonical default root merges that history, no
        # matter whether the path was passed explicitly (the MCP server always
        # forwards ``manager.state_dir``); custom or env-overridden state dirs
        # stay perfectly isolated for tests and alternate installs.
        self._legacy_state_dir: Path | None = None
        if self.state_dir.expanduser().resolve() == default_state_dir.expanduser().resolve():
            self._legacy_state_dir = self.antigravity_dir / "plugin_data" / "local-executors"
        self._clock = clock or now_local
        self._lock = threading.RLock()

        self._transcript_cache: dict[str, dict[str, Any]] = {}
        self._job_meta_cache: dict[str, dict[str, Any]] = {}
        self._stdout_cache: dict[str, dict[str, Any]] = {}
        self._mcp_sig: tuple[Any, ...] | None = None
        self._mcp_data: list[dict[str, Any]] = []
        self._skills_sig: tuple[Any, ...] | None = None
        self._skills_data: list[dict[str, Any]] = []
        self._file_token_cache: dict[str, tuple[int, int, int]] = {}

    # -- settings ----------------------------------------------------------

    @property
    def settings_path(self) -> Path:
        return self.state_dir / "monitor_settings.json"

    def load_settings(self) -> dict[str, Any]:
        with self._lock:
            raw: dict[str, Any] = {}
            try:
                data = json.loads(self.settings_path.read_text(encoding="utf-8"))
                if isinstance(data, dict):
                    raw = data
            except (OSError, json.JSONDecodeError):
                raw = {}
            return self._coerce_settings(raw, base=DEFAULT_SETTINGS)

    def _coerce_settings(self, raw: dict[str, Any], base: dict[str, Any]) -> dict[str, Any]:
        merged = dict(base)
        if not isinstance(raw, dict):
            return merged
        for key, (low, high) in SETTINGS_BOUNDS.items():
            if key not in raw:
                continue
            value = raw.get(key)
            if isinstance(value, bool) or not isinstance(value, (int, float)):
                continue
            merged[key] = max(low, min(high, int(value)))
        mode = raw.get("reset_mode")
        if isinstance(mode, str) and mode in ("weekly", "custom"):
            merged["reset_mode"] = mode
        custom = raw.get("custom_reset_iso")
        if isinstance(custom, str):
            merged["custom_reset_iso"] = custom.strip()
        return merged

    def update_settings(self, changes: dict[str, Any] | None) -> dict[str, Any]:
        with self._lock:
            current = self.load_settings()
            updated = self._coerce_settings(changes or {}, base=current)
            self.state_dir.mkdir(parents=True, exist_ok=True)
            tmp = self.settings_path.with_suffix(".json.tmp")
            try:
                tmp.write_text(json.dumps(updated, indent=2, ensure_ascii=False), encoding="utf-8")
                tmp.replace(self.settings_path)
            except OSError:
                pass
            return updated

    # -- transcript parsing ------------------------------------------------

    def _transcript_paths(self) -> list[Path]:
        brain = self.antigravity_dir / "brain"
        if not brain.is_dir():
            return []
        try:
            paths = list(brain.glob("*/.system_generated/logs/transcript.jsonl"))
        except OSError:
            return []

        def mtime(path: Path) -> int:
            try:
                return path.stat().st_mtime_ns
            except OSError:
                return 0

        return sorted(paths, key=mtime, reverse=True)

    def _parse_transcript(self, path: Path, signature: tuple[int, int]) -> list[dict[str, Any]]:
        try:
            text = path.read_text(encoding="utf-8", errors="replace")
        except OSError:
            return []
        steps: list[dict[str, Any]] = []
        for offset, line in enumerate(text.splitlines()):
            line = line.strip()
            if not line:
                continue
            try:
                raw = json.loads(line)
            except json.JSONDecodeError:
                continue
            if not isinstance(raw, dict):
                continue
            step_type = _normalize_step_type(raw.get("type"))
            steps.append(
                {
                    "step_index": _as_int(raw.get("step_index"), offset),
                    "source": _text(raw.get("source")),
                    "type": step_type,
                    "created_at": _parse_dt(raw.get("created_at")),
                    "model": _text(raw.get("model")),
                    "input_tokens": max(0, _as_int(raw.get("input_tokens"))),
                    "cache_read_tokens": max(0, _as_int(raw.get("cache_read_tokens"))),
                    "output_tokens": max(0, _as_int(raw.get("output_tokens"))),
                    "content": _text(raw.get("content")),
                    "thinking": _text(raw.get("thinking")),
                    "tool_calls": _normalize_tool_calls(raw.get("tool_calls")),
                }
            )
        model = ""
        for step in steps:
            if step["model"]:
                model = step["model"]
            elif step["type"] == "CHECKPOINT":
                step["model"] = model
        self._transcript_cache[str(path)] = {"signature": signature, "steps": steps}
        return steps

    def _load_transcript(self, path: Path) -> list[dict[str, Any]]:
        try:
            stat = path.stat()
        except OSError:
            self._transcript_cache.pop(str(path), None)
            return []
        signature = (stat.st_mtime_ns, stat.st_size)
        cached = self._transcript_cache.get(str(path))
        if cached is not None and cached.get("signature") == signature:
            return cached["steps"]
        return self._parse_transcript(path, signature)

    def _annotation_title(self, conversation_id: str) -> str:
        path = self.antigravity_dir / "annotations" / f"{conversation_id}.pbtxt"
        try:
            text = path.read_text(encoding="utf-8", errors="replace")
        except OSError:
            return ""
        match = _TITLE_RE.search(text)
        return _unescape_pbtxt(match.group(1)).strip() if match else ""

    @staticmethod
    def _project_candidates(steps: list[dict[str, Any]]) -> list[str]:
        candidates: list[str] = []
        for step in steps:
            if step["type"] not in ("CHECKPOINT", "SYSTEM_MESSAGE"):
                continue
            for match in _FILE_URI_RE.findall(step["content"]):
                candidate = match.rstrip("/.,;")
                if not candidate.startswith("/"):
                    continue
                try:
                    from urllib.parse import unquote

                    candidate = unquote(candidate)
                except Exception:  # noqa: BLE001 - best effort decoding
                    pass
                if "/.gemini/antigravity" in candidate:
                    continue
                if candidate not in candidates:
                    candidates.append(candidate)
        return candidates

    def _infer_project(self, steps: list[dict[str, Any]], job_roots: list[str]) -> str | None:
        candidates = self._project_candidates(steps)
        if not candidates:
            return None
        for candidate in candidates:
            for root in job_roots:
                if _norm_path(candidate) == root or _norm_path(candidate).startswith(root + "/"):
                    return root
        return candidates[0]

    def _scan_conversations(self, job_roots: list[str]) -> list[dict[str, Any]]:
        conversations: list[dict[str, Any]] = []
        live_paths: set[str] = set()
        for path in self._transcript_paths():
            live_paths.add(str(path))
            if len(conversations) >= _MAX_CONVERSATIONS * 2:
                break
            steps = self._load_transcript(path)
            if not steps:
                continue
            conversation_id = path.parent.parent.parent.name
            conversation = self._build_conversation(conversation_id, path, steps, job_roots)
            if conversation is not None:
                conversations.append(conversation)
        for cached_path in list(self._transcript_cache):
            if cached_path not in live_paths:
                self._transcript_cache.pop(cached_path, None)
        conversations.sort(key=lambda item: item["updated_dt"], reverse=True)
        return conversations

    def _build_conversation(
        self,
        conversation_id: str,
        path: Path,
        steps: list[dict[str, Any]],
        job_roots: list[str],
    ) -> dict[str, Any] | None:
        user_inputs = [step for step in steps if step["type"] == "USER_INPUT"]
        first_user = user_inputs[0] if user_inputs else None
        annotation = self._annotation_title(conversation_id)
        project_root = self._infer_project(steps, job_roots)
        model = ""
        for step in steps:
            if step["type"] == "PLANNER_RESPONSE" and step["model"]:
                model = step["model"]
        if not model:
            for step in reversed(steps):
                if step["model"]:
                    model = step["model"]
                    break

        if annotation:
            title = annotation
        elif first_user is not None:
            title = _snippet(first_user["content"]) or f"对话 {conversation_id[:8]}"
        else:
            title = f"子代理会话 {conversation_id[:8]}"
            for step in steps[:8]:
                if step["type"] == "PLANNER_RESPONSE" and step["content"]:
                    snippet = _snippet(step["content"])
                    if snippet:
                        title = f"[子代理] {snippet}"
                        break

        timestamps = [step["created_at"] for step in steps if step["created_at"] is not None]
        if timestamps:
            updated_dt = max(timestamps)
            created_dt = min(timestamps)
        else:
            try:
                mtime = datetime.fromtimestamp(path.stat().st_mtime).astimezone()
            except OSError:
                mtime = self._clock()
            updated_dt = created_dt = mtime

        turns = self._build_turns(steps)
        latest_usage = self._latest_usage_step(steps)
        latest_turn = next((turn for turn in reversed(turns) if turn["kind"] == "turn"), None)
        project_name = Path(project_root).name if project_root else ""

        return {
            "id": conversation_id,
            "path": str(path),
            "title": title,
            "project_root": project_root,
            "project_name": project_name,
            "model": model,
            "model_tier": _model_tier(model),
            "steps": steps,
            "turns": turns,
            "latest_turn": latest_turn,
            "latest_usage_step": latest_usage,
            "total_used": (latest_usage["input_tokens"] + latest_usage["cache_read_tokens"]) if latest_usage else 0,
            "latest_cache_hit_rate": latest_turn["cache_hit_rate"] if latest_turn else 0.0,
            "turns_count": sum(1 for turn in turns if turn["kind"] == "turn"),
            "updated_dt": updated_dt,
            "created_dt": created_dt,
        }

    # -- turns -------------------------------------------------------------

    @staticmethod
    def _latest_usage_step(steps: list[dict[str, Any]]) -> dict[str, Any] | None:
        for step in reversed(steps):
            if step["type"] in _USAGE_TYPES and (step["input_tokens"] + step["cache_read_tokens"]) > 0:
                return step
        return None

    def _build_turns(self, steps: list[dict[str, Any]]) -> list[dict[str, Any]]:
        last_checkpoint_pos = -1
        for pos, step in enumerate(steps):
            if step["type"] == "CHECKPOINT":
                last_checkpoint_pos = pos

        turns: list[dict[str, Any]] = []
        turn_number = 0
        previous_model_dt: datetime | None = None
        last_user_pos = -1
        last_user_text = ""
        previous_model_pos = -1

        for pos, step in enumerate(steps):
            if step["type"] == "USER_INPUT":
                last_user_pos = pos
                last_user_text = _snippet(step["content"])
                continue
            if step["type"] not in _USAGE_TYPES:
                continue

            created = step["created_at"]
            is_checkpoint = step["type"] == "CHECKPOINT"
            if is_checkpoint:
                kind = "checkpoint"
                label = "上下文压缩检查点"
                number = turn_number
            else:
                kind = "turn"
                number = turn_number + 1
                turn_number = number
                triggered = bool(last_user_text) and last_user_pos > previous_model_pos
                if triggered:
                    label = last_user_text
                else:
                    label = self._tool_label(step) or _snippet(step["content"]) or step["model"] or "模型调用"

            input_tokens = step["input_tokens"]
            cache_tokens = step["cache_read_tokens"]
            prompt_tokens = input_tokens + cache_tokens
            gap = None
            if previous_model_dt is not None and created is not None:
                gap = round(max(0.0, (created - previous_model_dt).total_seconds()), 1)
            turn = {
                "step_index": step["step_index"],
                "turn_number": number,
                "kind": kind,
                "created_at": _iso(created),
                "model": step["model"],
                "model_tier": _model_tier(step["model"]),
                "label": label,
                "input_tokens": input_tokens,
                "cache_read_tokens": cache_tokens,
                "output_tokens": step["output_tokens"],
                "total_prompt_tokens": prompt_tokens,
                "cache_hit_rate": _rate(cache_tokens, prompt_tokens),
                "is_cold_start": bool(kind == "turn" and number > 1 and cache_tokens == 0 and input_tokens >= 15_000),
                "gap_sec": gap,
                "in_active_window": pos >= last_checkpoint_pos,
                "dt": created,
            }
            turns.append(turn)
            if created is not None:
                previous_model_dt = created
            previous_model_pos = pos
        return turns

    @staticmethod
    def _tool_label(step: dict[str, Any]) -> str:
        for call in step["tool_calls"]:
            name = call["name"]
            args = call["args"]
            if name == "call_mcp_tool":
                server = _arg(args, "ServerName", "server")
                tool = _arg(args, "ToolName", "tool_name")
                if server or tool:
                    return _snippet("MCP: " + ".".join(part for part in (server, tool) if part), 60)
            if name in ("read_file", "read", "view_file", "open_file"):
                target = _arg(args, "Path", "path", "TargetFile", "file_path")
                if target:
                    return _snippet("读取: " + Path(target).name, 60)
            if name in ("write_file", "edit_file", "replace_file_content"):
                target = _arg(args, "Path", "path", "TargetFile", "file_path")
                if target:
                    return _snippet("编辑: " + Path(target).name, 60)
            if name in ("run_command", "bash", "shell"):
                command = _arg(args, "CommandLine", "command", "cmd")
                if command:
                    return _snippet("运行: " + command, 60)
            if name and name not in ("update_focus", "update_steps", "send_message"):
                return _snippet(name, 60)
        return ""

    # -- MCP tools ---------------------------------------------------------

    def _scan_mcp(self) -> list[dict[str, Any]]:
        root = self.antigravity_dir / "mcp"
        try:
            sig = (str(root), root.stat().st_mtime_ns) if root.is_dir() else (str(root), 0)
        except OSError:
            sig = (str(root), 0)
        if self._mcp_sig == sig:
            return self._mcp_data
        servers: list[dict[str, Any]] = []
        if root.is_dir():
            try:
                server_dirs = sorted(entry for entry in root.iterdir() if entry.is_dir())
            except OSError:
                server_dirs = []
            for server_dir in server_dirs:
                tools: list[dict[str, Any]] = []
                try:
                    schema_files = sorted(server_dir.glob("*.json"))
                except OSError:
                    schema_files = []
                for schema in schema_files:
                    try:
                        data = json.loads(schema.read_text(encoding="utf-8", errors="replace"))
                    except (OSError, json.JSONDecodeError):
                        continue
                    if not isinstance(data, dict):
                        continue
                    name = _text(data.get("name")) or schema.stem
                    tokens = max(25, estimate_tokens(json.dumps(data, ensure_ascii=False))) + 12
                    tools.append({"name": name, "tokens": tokens, "path": str(schema)})
                if tools:
                    servers.append({"server": server_dir.name, "tools": tools})
        servers.sort(key=lambda item: (-len(item["tools"]), item["server"]))
        self._mcp_sig = sig
        self._mcp_data = servers
        return servers

    def _mcp_context(self, servers: list[dict[str, Any]], active_steps: list[dict[str, Any]]) -> dict[str, Any]:
        loaded_names, loaded_paths = self._loaded_references(active_steps)
        detail_servers: list[dict[str, Any]] = []
        loaded_total = 0
        deferred_total = 0
        loaded_count = 0
        deferred_count = 0
        total_count = 0
        for server in servers:
            tools_detail: list[dict[str, Any]] = []
            server_loaded = 0
            server_loaded_tokens = 0
            server_deferred_tokens = 0
            for tool in server["tools"]:
                total_count += 1
                name = tool["name"]
                schema_path = _norm_path(tool["path"])
                loaded = (
                    name.lower() in loaded_names
                    or schema_path in loaded_paths
                    or any(path.endswith(f"/{server['server']}/{name}.json") for path in loaded_paths)
                )
                tokens = tool["tokens"]
                if loaded:
                    server_loaded += 1
                    server_loaded_tokens += tokens
                    loaded_count += 1
                    loaded_total += tokens
                else:
                    server_deferred_tokens += tokens
                    deferred_count += 1
                    deferred_total += tokens
                tools_detail.append({"name": name, "loaded": loaded, "tokens": tokens})
            detail_servers.append(
                {
                    "server": server["server"],
                    "total_tools": len(server["tools"]),
                    "loaded_tools": server_loaded,
                    "loaded_tokens": server_loaded_tokens,
                    "deferred_tokens": server_deferred_tokens,
                    "tools": tools_detail[:80],
                }
            )
        return {
            "total_count": total_count,
            "loaded_count": loaded_count,
            "deferred_count": deferred_count,
            "loaded_tokens": loaded_total,
            "deferred_tokens": deferred_total,
            "servers": detail_servers,
        }

    @staticmethod
    def _loaded_references(active_steps: list[dict[str, Any]]) -> tuple[set[str], set[str]]:
        names: set[str] = set()
        paths: set[str] = set()
        for step in active_steps:
            for call in step["tool_calls"]:
                tool_name = call["name"].lower()
                args = call["args"]
                if tool_name in ("call_mcp_tool", "mcp_tool", "invoke_mcp_tool"):
                    name = _arg(args, "ToolName", "tool_name", "tool", "name")
                    if name:
                        names.add(name.lower())
                if tool_name in ("read_file", "read", "view_file", "open_file", "read_text_file"):
                    target = _arg(args, "Path", "path", "TargetFile", "file_path")
                    if target:
                        paths.add(_norm_path(target))
        return names, paths

    # -- Skills ------------------------------------------------------------

    def _skill_paths(self) -> list[tuple[Path, str]]:
        entries: list[tuple[Path, str]] = []
        builtin = self.antigravity_dir / "builtin" / "skills"
        if builtin.is_dir():
            try:
                for path in sorted(builtin.glob("*/SKILL.md")):
                    entries.append((path, "builtin"))
            except OSError:
                pass
        if self.plugins_dir.is_dir():
            try:
                for plugin in sorted(self.plugins_dir.iterdir()):
                    if not plugin.is_dir():
                        continue
                    for path in sorted(plugin.glob("skills/*/SKILL.md")):
                        entries.append((path, "plugin"))
            except OSError:
                pass
        return entries

    def _scan_skills(self) -> list[dict[str, Any]]:
        entries = self._skill_paths()
        signature: list[tuple[Any, ...]] = []
        for path, source in entries:
            try:
                stat = path.stat()
            except OSError:
                stat = None
            signature.append((str(path), source, stat.st_mtime_ns if stat else -1, stat.st_size if stat else -1))
        sig = tuple(signature)
        if self._skills_sig == sig:
            return self._skills_data

        skills: list[dict[str, Any]] = []
        for path, source in entries:
            try:
                text = path.read_text(encoding="utf-8", errors="replace")
            except OSError:
                continue
            meta = self._frontmatter(text)
            name = meta.get("name") or path.parent.name
            description = meta.get("description") or ""
            skills.append(
                {
                    "name": name,
                    "description": description,
                    "source": source,
                    "path": _norm_path(path),
                    "tokens": max(1, estimate_tokens(text)),
                }
            )
        self._skills_sig = sig
        self._skills_data = skills
        return skills

    @staticmethod
    def _frontmatter(text: str) -> dict[str, str]:
        if not text.startswith("---"):
            return {}
        end = text.find("\n---", 3)
        if end == -1:
            return {}
        block = text[3:end]
        meta: dict[str, str] = {}
        key: str | None = None
        for line in block.splitlines():
            if not line.strip():
                continue
            if re.match(r"^[A-Za-z0-9_-]+\s*:", line):
                name, _, value = line.partition(":")
                key = name.strip()
                meta[key] = value.strip().strip('"').strip("'")
            elif key and line.startswith((" ", "\t")):
                continuation = line.strip()
                if continuation:
                    meta[key] = (meta.get(key, "") + " " + continuation).strip()
        return meta

    def _skills_context(self, skills: list[dict[str, Any]], active_steps: list[dict[str, Any]]) -> dict[str, Any]:
        _, loaded_paths = self._loaded_references(active_steps)
        items: list[dict[str, Any]] = []
        index_tokens = 0
        loaded_tokens = 0
        deferred_tokens = 0
        loaded_count = 0
        for skill in skills:
            catalog = f"- {skill['name']}: {skill['description']}".strip()
            index_tokens += estimate_tokens(catalog)
            loaded = skill["path"] in loaded_paths
            if loaded:
                loaded_count += 1
                loaded_tokens += skill["tokens"]
            else:
                deferred_tokens += skill["tokens"]
            items.append(
                {
                    "name": skill["name"],
                    "source": skill["source"],
                    "loaded": loaded,
                    "tokens": skill["tokens"],
                    "path": skill["path"],
                }
            )
        return {
            "total_count": len(skills),
            "loaded_count": loaded_count,
            "index_tokens": index_tokens,
            "loaded_tokens": loaded_tokens,
            "deferred_tokens": deferred_tokens,
            "items": items[:300],
        }

    # -- Memory / rules ----------------------------------------------------

    def _cached_file_tokens(self, path: Path) -> int:
        try:
            stat = path.stat()
        except OSError:
            return 0
        key = str(path)
        cached = self._file_token_cache.get(key)
        if cached is not None and cached[0] == stat.st_mtime_ns and cached[1] == stat.st_size:
            return cached[2]
        try:
            text = path.read_text(encoding="utf-8", errors="replace")
        except OSError:
            return 0
        tokens = max(1, estimate_tokens(text))
        self._file_token_cache[key] = (stat.st_mtime_ns, stat.st_size, tokens)
        return tokens

    def _memory_files(self, project_root: str | None) -> list[dict[str, Any]]:
        entries: list[tuple[Path, str]] = []
        seen: set[str] = set()

        def add(path: Path, kind: str) -> None:
            key = _norm_path(path)
            if not key or key in seen:
                return
            seen.add(key)
            entries.append((path, kind))

        if self.plugins_dir.is_dir():
            try:
                for plugin in sorted(self.plugins_dir.iterdir()):
                    if not plugin.is_dir():
                        continue
                    rules_dir = plugin / "rules"
                    if not rules_dir.is_dir():
                        continue
                    for path in sorted(rules_dir.iterdir()):
                        if path.is_file() and path.suffix.lower() in (".md", ".mdc"):
                            add(path, "rule")
            except OSError:
                pass

        if project_root:
            root = Path(project_root).expanduser()
            for name in ("AGENTS.md", "CLAUDE.md"):
                candidate = root / name
                if candidate.is_file():
                    add(candidate, "workspace")
            rules_dir = root / ".gemini" / "rules"
            if rules_dir.is_dir():
                try:
                    for path in sorted(rules_dir.glob("*.md")):
                        add(path, "workspace")
                except OSError:
                    pass

        knowledge = self.antigravity_dir / "knowledge"
        if knowledge.is_dir():
            try:
                for path in sorted(knowledge.rglob("*.md"))[:_MAX_FILES]:
                    if path.is_file():
                        add(path, "knowledge")
            except OSError:
                pass

        items: list[dict[str, Any]] = []
        for path, kind in entries:
            items.append(
                {
                    "name": path.stem if kind != "knowledge" else str(path.relative_to(knowledge)),
                    "kind": kind,
                    "tokens": self._cached_file_tokens(path),
                    "path": _norm_path(path),
                }
            )
        return items

    # -- contexts ----------------------------------------------------------

    @staticmethod
    def _measure_messages(active_steps: list[dict[str, Any]], latest_checkpoint: dict[str, Any] | None) -> int:
        total = 0
        for step in active_steps:
            if step["type"] == "USER_INPUT":
                total += estimate_tokens(step["content"])
            elif step["type"] == "PLANNER_RESPONSE":
                total += estimate_tokens(step["content"])
                total += estimate_tokens(step["thinking"])
                if step["tool_calls"]:
                    total += estimate_tokens(json.dumps(step["tool_calls"], ensure_ascii=False))
            elif step["type"] in ("GENERIC", "SYSTEM_MESSAGE"):
                total += estimate_tokens(step["content"])
        if latest_checkpoint is not None and active_steps and active_steps[0] is latest_checkpoint:
            total += estimate_tokens(latest_checkpoint["content"])
        return total

    def _build_context(
        self,
        conversation: dict[str, Any] | None,
        settings: dict[str, Any],
        now: datetime,
    ) -> dict[str, Any]:
        def empty() -> dict[str, Any]:
            return {
                "conversation_id": None,
                "title": "",
                "project_name": "",
                "model": "",
                "model_tier": "other",
                "total_used_tokens": 0,
                "window_limit": _window_limit_for("", _as_int(settings.get("context_window_override"))),
                "used_pct": 0.0,
                "autocompact_buffer_tokens": round(
                    _window_limit_for("", _as_int(settings.get("context_window_override"))) * _AUTOCOMPACT_RATIO
                ),
                "autocompact_buffer_pct": round(_AUTOCOMPACT_RATIO * 100, 2),
                "free_space_tokens": _window_limit_for("", _as_int(settings.get("context_window_override"))),
                "free_space_pct": 100.0,
                "compaction_count": 0,
                "last_compaction_at": None,
                "last_activity_at": None,
                "idle_sec": 0.0,
                "buckets": [
                    {
                        "key": key,
                        "label": label,
                        "tokens": 0,
                        "pct": 0.0,
                        "estimated": key != "messages",
                        "expandable": key in ("mcp_tools", "skills", "memory_files"),
                        "count": 0,
                    }
                    for key, label in (
                        ("messages", "消息"),
                        ("system_prompt", "系统提示"),
                        ("system_tools", "系统工具"),
                        ("mcp_tools", "MCP 工具"),
                        ("skills", "技能"),
                        ("memory_files", "规则与记忆"),
                    )
                ],
                "deferred": [
                    {"key": "mcp_tools_deferred", "label": "MCP 工具 (延迟加载)", "tokens": 0, "count": 0},
                    {"key": "skills_unloaded", "label": "技能 (未加载)", "tokens": 0, "count": 0},
                ],
                "details": {
                    "mcp_tools": {"total_count": 0, "loaded_count": 0, "servers": []},
                    "skills": {"total_count": 0, "loaded_count": 0, "items": []},
                    "memory_files": {"total_count": 0, "items": []},
                },
                "turns": [],
                "turn_summary": self._turn_summary([]),
            }

        if conversation is None:
            return empty()

        steps = conversation["steps"]
        latest_checkpoint_pos = -1
        latest_checkpoint: dict[str, Any] | None = None
        for pos, step in enumerate(steps):
            if step["type"] == "CHECKPOINT":
                latest_checkpoint_pos = pos
                latest_checkpoint = step
        active_steps = steps[latest_checkpoint_pos:] if latest_checkpoint_pos >= 0 else steps

        latest_usage = conversation["latest_usage_step"]
        total_used = (
            latest_usage["input_tokens"] + latest_usage["cache_read_tokens"] if latest_usage else 0
        )
        window_limit = _window_limit_for(conversation["model"], _as_int(settings.get("context_window_override")))
        autocompact_buffer = round(window_limit * _AUTOCOMPACT_RATIO)

        mcp = self._mcp_context(self._scan_mcp(), active_steps)
        skills = self._skills_context(self._scan_skills(), active_steps)
        memory_items = self._memory_files(conversation["project_root"])
        memory_total = sum(item["tokens"] for item in memory_items)
        skills_total = skills["index_tokens"] + skills["loaded_tokens"]
        mcp_loaded = mcp["loaded_tokens"]

        first_model = next(
            (
                step
                for step in steps
                if step["type"] == "PLANNER_RESPONSE"
                and (step["input_tokens"] + step["cache_read_tokens"]) > 0
            ),
            None,
        )
        first_user = next((step for step in steps if step["type"] == "USER_INPUT"), None)
        if first_model is None:
            static_overhead = _DEFAULT_STATIC_OVERHEAD
        else:
            first_prompt = first_model["input_tokens"] + first_model["cache_read_tokens"]
            first_user_tokens = estimate_tokens(first_user["content"]) if first_user else 0
            residual = first_prompt - first_user_tokens - skills_total - memory_total - mcp_loaded
            static_overhead = max(2_000, min(residual, max(2_000, min(first_prompt, 200_000))))
        system_prompt = round(static_overhead * 0.55)
        system_tools = static_overhead - system_prompt

        raw_messages = self._measure_messages(active_steps, latest_checkpoint)

        bucket_tokens = {
            "messages": raw_messages,
            "system_prompt": system_prompt,
            "system_tools": system_tools,
            "mcp_tools": mcp_loaded,
            "skills": skills_total,
            "memory_files": memory_total,
        }
        if total_used > 0:
            # Reconcile every bucket against the exact host-reported total so the
            # stacked bar and the percentages stay mathematically honest.
            fixed_keys = ("system_prompt", "system_tools", "mcp_tools", "skills", "memory_files")
            fixed = sum(bucket_tokens[key] for key in fixed_keys)
            if fixed > total_used and fixed:
                scale = total_used / fixed
                for key in fixed_keys:
                    bucket_tokens[key] = int(bucket_tokens[key] * scale)
                fixed = sum(bucket_tokens[key] for key in fixed_keys)
            bucket_tokens["messages"] = max(0, total_used - fixed)

        definitions = (
            ("messages", "消息", len(active_steps), False, False),
            ("system_prompt", "系统提示", 0, True, False),
            ("system_tools", "系统工具", 0, True, False),
            ("mcp_tools", "MCP 工具", mcp["loaded_count"], True, True),
            ("skills", "技能", skills["total_count"], True, True),
            ("memory_files", "规则与记忆", len(memory_items), True, True),
        )
        buckets = [
            {
                "key": key,
                "label": label,
                "tokens": bucket_tokens[key],
                "pct": round(bucket_tokens[key] / window_limit * 100, 2) if window_limit else 0.0,
                "estimated": estimated,
                "expandable": expandable,
                "count": count,
            }
            for key, label, count, estimated, expandable in definitions
        ]

        deferred = [
            {
                "key": "mcp_tools_deferred",
                "label": "MCP 工具 (延迟加载)",
                "tokens": mcp["deferred_tokens"],
                "count": mcp["deferred_count"],
            },
            {
                "key": "skills_unloaded",
                "label": "技能 (未加载)",
                "tokens": skills["deferred_tokens"],
                "count": max(0, skills["total_count"] - skills["loaded_count"]),
            },
        ]

        turns = conversation["turns"]
        public_turns = [self._public_turn(turn) for turn in turns[-_MAX_TURNS:]]
        last_activity = conversation["updated_dt"]
        idle_sec = max(0.0, (now - last_activity).total_seconds())

        return {
            "conversation_id": conversation["id"],
            "title": conversation["title"],
            "project_name": conversation["project_name"],
            "model": conversation["model"],
            "model_tier": conversation["model_tier"],
            "total_used_tokens": total_used,
            "window_limit": window_limit,
            "used_pct": round(total_used / window_limit * 100, 2) if window_limit else 0.0,
            "autocompact_buffer_tokens": autocompact_buffer,
            "autocompact_buffer_pct": round(autocompact_buffer / window_limit * 100, 2) if window_limit else 0.0,
            "free_space_tokens": max(0, window_limit - total_used - autocompact_buffer),
            "free_space_pct": (
                round(max(0, window_limit - total_used - autocompact_buffer) / window_limit * 100, 2)
                if window_limit
                else 0.0
            ),
            "compaction_count": sum(1 for step in steps if step["type"] == "CHECKPOINT"),
            "last_compaction_at": _iso(latest_checkpoint["created_at"]) if latest_checkpoint else None,
            "last_activity_at": _iso(last_activity),
            "idle_sec": round(idle_sec, 1),
            "buckets": buckets,
            "deferred": deferred,
            "details": {
                "mcp_tools": {
                    "total_count": mcp["total_count"],
                    "loaded_count": mcp["loaded_count"],
                    "servers": mcp["servers"],
                },
                "skills": {
                    "total_count": skills["total_count"],
                    "loaded_count": skills["loaded_count"],
                    "items": skills["items"],
                },
                "memory_files": {
                    "total_count": len(memory_items),
                    "items": memory_items,
                },
            },
            "turns": public_turns,
            "turn_summary": self._turn_summary(turns),
        }

    @staticmethod
    def _public_turn(turn: dict[str, Any]) -> dict[str, Any]:
        return {
            "step_index": turn["step_index"],
            "turn_number": turn["turn_number"],
            "kind": turn["kind"],
            "created_at": turn["created_at"],
            "model": turn["model"],
            "model_tier": turn["model_tier"],
            "label": turn["label"],
            "input_tokens": turn["input_tokens"],
            "cache_read_tokens": turn["cache_read_tokens"],
            "output_tokens": turn["output_tokens"],
            "total_prompt_tokens": turn["total_prompt_tokens"],
            "cache_hit_rate": turn["cache_hit_rate"],
            "is_cold_start": turn["is_cold_start"],
            "gap_sec": turn["gap_sec"],
            "in_active_window": turn["in_active_window"],
        }

    @staticmethod
    def _turn_summary(turns: list[dict[str, Any]]) -> dict[str, Any]:
        model_turns = [turn for turn in turns if turn["kind"] == "turn"]
        active = [turn for turn in model_turns if turn["in_active_window"]]
        active_cold_starts = sum(1 for turn in active if turn["is_cold_start"])
        all_cold_starts = [turn for turn in model_turns if turn["is_cold_start"]]
        latest = model_turns[-1] if model_turns else None
        return {
            "active_turns": len(active),
            "active_avg_cache_hit_rate": _avg([turn["cache_hit_rate"] for turn in active]),
            "active_cold_starts": active_cold_starts,
            "all_turns": len(model_turns),
            "all_avg_cache_hit_rate": _avg([turn["cache_hit_rate"] for turn in model_turns]),
            "all_cold_starts": len(all_cold_starts),
            "all_cold_start_tokens": sum(turn["input_tokens"] for turn in all_cold_starts),
            "latest_cache_hit_rate": latest["cache_hit_rate"] if latest else 0.0,
            "latest_is_cold_start": bool(latest and latest["is_cold_start"]),
        }

    # -- alerts ------------------------------------------------------------

    def _build_alerts(
        self,
        conversation: dict[str, Any] | None,
        context: dict[str, Any],
        settings: dict[str, Any],
    ) -> list[dict[str, Any]]:
        alerts: list[dict[str, Any]] = []
        if conversation is None:
            return alerts
        total_used = context["total_used_tokens"]
        window_limit = context["window_limit"]
        warn_tokens = _as_int(settings.get("compact_warn_tokens"), 150_000)
        critical_line = max(warn_tokens * 2, int(window_limit * 0.7))

        if total_used >= critical_line or total_used >= 350_000:
            alerts.append(
                {
                    "id": "context_critical",
                    "severity": "critical",
                    "title": "上下文过高，强烈建议 /compact",
                    "detail": (
                        f"当前上下文 {total_used:,} tokens，已超过严重阈值 "
                        f"({critical_line:,})。继续长任务可能触发强制压缩或缓存失效。"
                    ),
                    "action_hint": "尽快执行 /compact，或拆分为子任务后继续。",
                }
            )
        elif total_used >= warn_tokens:
            alerts.append(
                {
                    "id": "context_warning",
                    "severity": "warning",
                    "title": "上下文已超过预警线，建议阶段完成后 /compact",
                    "detail": f"当前上下文 {total_used:,} tokens，已超过预警线 {warn_tokens:,} tokens。",
                    "action_hint": "当前阶段完成后执行 /compact，避免上下文过高影响推理质量。",
                }
            )

        turns = conversation["turns"]
        latest_turn = next((turn for turn in reversed(turns) if turn["kind"] == "turn"), None)
        if latest_turn is not None and latest_turn["is_cold_start"]:
            alerts.append(
                {
                    "id": "cold_start_latest",
                    "severity": "warning",
                    "title": "上一轮发生缓存冷启动",
                    "detail": (
                        f"上一轮缓存读取为 0，{latest_turn['input_tokens']:,} tokens 需按新输入重新计费。"
                    ),
                    "action_hint": "保持连续对话节奏，避免长时间静默后继续同一会话。",
                }
            )

        idle_sec = context["idle_sec"]
        if latest_turn is not None and latest_turn["dt"] is not None:
            idle_sec = max(0.0, (self._clock() - latest_turn["dt"]).total_seconds())
        if total_used >= 100_000 and 240 <= idle_sec <= 3600:
            minutes = int(idle_sec // 60)
            severity = "warning" if total_used >= 150_000 else "info"
            alerts.append(
                {
                    "id": "cache_ttl_risk",
                    "severity": severity,
                    "title": f"上下文较重且已静默 {minutes} 分钟，缓存可能即将失效",
                    "detail": (
                        f"当前上下文 {total_used:,} tokens，距上一轮已 {minutes} 分钟。"
                        "缓存 TTL 通常为 5~60 分钟，过期后继续会全量重算提示词。"
                    ),
                    "action_hint": "继续前建议 /compact，或在缓存过期后重新开始任务。",
                }
            )
        return alerts

    # -- conversations list & selection -----------------------------------

    @staticmethod
    def _project_matches(left: str | None, right: str | None) -> bool:
        if not left or not right:
            return False
        left_norm = _norm_path(left)
        right_norm = _norm_path(right)
        if not left_norm or not right_norm:
            return False
        return (
            left_norm == right_norm
            or left_norm.startswith(right_norm + "/")
            or right_norm.startswith(left_norm + "/")
        )

    def _select_active(
        self,
        conversations: list[dict[str, Any]],
        conversation_id: str | None,
        project_root: str | None,
        now: datetime,
    ) -> dict[str, Any] | None:
        if conversation_id and conversation_id != "auto":
            for conversation in conversations:
                if conversation["id"] == conversation_id:
                    return conversation
        candidates = [conversation for conversation in conversations if conversation["turns_count"] > 0]
        if not candidates:
            candidates = conversations
        if not candidates:
            return None
        if project_root:
            matched = [
                conversation
                for conversation in candidates
                if self._project_matches(conversation["project_root"], project_root)
                and (now - conversation["updated_dt"]).total_seconds() <= 86_400
            ]
            if matched:
                return matched[0]
        return candidates[0]

    def _conversation_summaries(
        self,
        conversations: list[dict[str, Any]],
        settings: dict[str, Any],
    ) -> list[dict[str, Any]]:
        summaries: list[dict[str, Any]] = []
        for conversation in conversations[:_MAX_CONVERSATIONS]:
            window_limit = _window_limit_for(conversation["model"], _as_int(settings.get("context_window_override")))
            total = conversation["total_used"]
            summaries.append(
                {
                    "id": conversation["id"],
                    "title": conversation["title"],
                    "project_name": conversation["project_name"],
                    "project_root": conversation["project_root"],
                    "model": conversation["model"],
                    "total_used_tokens": total,
                    "window_limit": window_limit,
                    "used_pct": round(total / window_limit * 100, 2) if window_limit else 0.0,
                    "latest_cache_hit_rate": conversation["latest_cache_hit_rate"],
                    "turns_count": conversation["turns_count"],
                    "updated_at": _iso(conversation["updated_dt"]),
                }
            )
        return summaries

    # -- job aggregation ---------------------------------------------------

    def _read_json_cached(self, path: Path) -> dict[str, Any] | None:
        try:
            stat = path.stat()
        except OSError:
            self._job_meta_cache.pop(str(path), None)
            return None
        signature = (stat.st_mtime_ns, stat.st_size)
        cached = self._job_meta_cache.get(str(path))
        if cached is not None and cached.get("signature") == signature:
            return cached["data"]
        try:
            data = json.loads(path.read_text(encoding="utf-8", errors="replace"))
        except (OSError, json.JSONDecodeError):
            return None
        if not isinstance(data, dict):
            return None
        self._job_meta_cache[str(path)] = {"signature": signature, "data": data}
        return data

    def _job_telemetry(self, job_dir: Path, meta: dict[str, Any], executor: str) -> dict[str, Any]:
        tele = meta.get("telemetry")
        if isinstance(tele, dict):
            return tele
        stdout = meta.get("stdout_path") or str(job_dir / "stdout.log")
        path = Path(stdout)
        try:
            stat = path.stat()
        except OSError:
            return {}
        signature = (stat.st_mtime_ns, stat.st_size)
        key = str(path)
        cached = self._stdout_cache.get(key)
        if cached is not None and cached["signature"] == signature:
            return cached["telemetry"]
        try:
            analysis = _telemetry.analyze_stdout(path, executor or None)
            telemetry_data = analysis.get("telemetry") or {}
        except Exception:  # noqa: BLE001 - malformed logs must not break the monitor
            telemetry_data = {}
        self._stdout_cache[key] = {"signature": signature, "telemetry": telemetry_data}
        return telemetry_data

    def _scan_jobs_dir(self, jobs_dir: Path) -> list[dict[str, Any]]:
        if not jobs_dir.is_dir():
            return []
        jobs: list[dict[str, Any]] = []
        try:
            job_dirs = sorted(entry for entry in jobs_dir.iterdir() if entry.is_dir())
        except OSError:
            return []
        for job_dir in job_dirs:
            meta_path = job_dir / "meta.json"
            if not meta_path.is_file():
                meta_path = job_dir / "job.json"
            meta = self._read_json_cached(meta_path)
            if not meta:
                continue
            executor = _text(meta.get("executor")) or meta_path.parent.name.split("-")[0]
            created = _epoch(meta.get("created_at"))
            started = _epoch(meta.get("started_at"))
            start_epoch = started if started is not None else created
            jobs.append(
                {
                    "job_id": _text(meta.get("job_id")) or job_dir.name,
                    "executor": executor,
                    "project_root": _text(meta.get("project_root")) or None,
                    "project_name": _text(meta.get("project_name")),
                    "status": _text(meta.get("status")),
                    "start_epoch": start_epoch,
                    "telemetry": self._job_telemetry(job_dir, meta, executor),
                }
            )
        return jobs

    def _scan_jobs(self) -> list[dict[str, Any]]:
        """Scan this install's jobs plus the legacy plugin's history once.

        When running from the default ``geminiron`` state root, jobs dispatched
        by the previous ``local-executors`` plugin are merged in, deduplicated by
        ``job_id`` with the current root winning. Explicit or env-overridden
        state dirs never see the legacy root, so tests stay fully isolated.
        """
        jobs = self._scan_jobs_dir(self.state_dir / "jobs")
        legacy = self._legacy_state_dir
        if legacy is not None:
            legacy_jobs_dir = legacy / "jobs"
            if legacy_jobs_dir.is_dir():
                seen = {job["job_id"] for job in jobs}
                for job in self._scan_jobs_dir(legacy_jobs_dir):
                    if job["job_id"] in seen:
                        continue
                    seen.add(job["job_id"])
                    jobs.append(job)
        return jobs

    # -- usage -------------------------------------------------------------

    @staticmethod
    def _weekly_reset(now: datetime, weekday: int, hour: int) -> datetime:
        candidate = now.replace(hour=hour, minute=0, second=0, microsecond=0)
        delta = (now.weekday() - weekday) % 7
        candidate = candidate - timedelta(days=delta)
        if candidate > now:
            candidate -= timedelta(days=7)
        return candidate

    def _resolve_window(
        self,
        window: str | None,
        settings: dict[str, Any],
        conversations: list[dict[str, Any]],
        jobs: list[dict[str, Any]],
        now: datetime,
    ) -> tuple[str, datetime, str]:
        key = window if window in VALID_WINDOWS else DEFAULT_WINDOW
        if key == "5h":
            return key, now - timedelta(hours=5), "近 5 小时"
        if key == "today":
            return key, now.replace(hour=0, minute=0, second=0, microsecond=0), "今天"
        if key == "7d":
            return key, now - timedelta(days=7), "近 7 天"
        if key == "all":
            earliest: datetime | None = None
            for conversation in conversations:
                candidate = conversation["created_dt"]
                if earliest is None or candidate < earliest:
                    earliest = candidate
            for job in jobs:
                if job["start_epoch"] is None:
                    continue
                candidate = datetime.fromtimestamp(job["start_epoch"]).astimezone()
                if earliest is None or candidate < earliest:
                    earliest = candidate
            return key, earliest or now, "全部时间"

        mode = settings.get("reset_mode")
        if mode == "custom":
            custom = _parse_dt(settings.get("custom_reset_iso"))
            if custom is not None:
                return key, custom, f"自自定义重置起 ({custom:%m-%d %H:%M})"
        weekday = _as_int(settings.get("weekly_reset_weekday"), 4)
        hour = _as_int(settings.get("weekly_reset_hour"), 6)
        start = self._weekly_reset(now, weekday, hour)
        label = f"自重置起 ({_WEEKDAY_CN[weekday]} {hour:02d}:00)"
        return key, start, label

    @staticmethod
    def _in_window(turn: dict[str, Any], start: datetime, end: datetime) -> bool:
        created = turn["dt"]
        if created is None:
            return False
        return start <= created <= end

    def _build_usage(
        self,
        conversations: list[dict[str, Any]],
        jobs: list[dict[str, Any]],
        start: datetime,
        end: datetime,
        *,
        window_key: str,
    ) -> dict[str, Any]:
        calls = 0
        uncached = 0
        cached = 0
        output = 0
        cold_start_count = 0
        cold_start_tokens = 0
        by_model: dict[str, dict[str, Any]] = {}
        by_conversation: list[dict[str, Any]] = []
        timeline_records: list[dict[str, Any]] = []

        for conversation in conversations:
            conv_calls = 0
            conv_uncached = 0
            conv_cached = 0
            conv_output = 0
            conv_cold = 0
            conv_last: datetime | None = None
            for turn in conversation["turns"]:
                if not self._in_window(turn, start, end):
                    continue
                timeline_records.append(turn)
                if turn["kind"] == "checkpoint":
                    conv_calls += 1
                    calls += 1
                    conv_uncached += turn["input_tokens"]
                    uncached += turn["input_tokens"]
                    conv_cached += turn["cache_read_tokens"]
                    cached += turn["cache_read_tokens"]
                    conv_output += turn["output_tokens"]
                    output += turn["output_tokens"]
                    if conv_last is None or turn["dt"] > conv_last:
                        conv_last = turn["dt"]
                    continue
                conv_calls += 1
                calls += 1
                conv_uncached += turn["input_tokens"]
                uncached += turn["input_tokens"]
                conv_cached += turn["cache_read_tokens"]
                cached += turn["cache_read_tokens"]
                conv_output += turn["output_tokens"]
                output += turn["output_tokens"]
                if conv_last is None or turn["dt"] > conv_last:
                    conv_last = turn["dt"]
                if turn["is_cold_start"]:
                    cold_start_count += 1
                    cold_start_tokens += turn["input_tokens"]
                    conv_cold += 1
                model_key = turn["model"] or "unknown"
                model_entry = by_model.setdefault(
                    model_key,
                    {
                        "model": model_key,
                        "tier": turn["model_tier"],
                        "calls": 0,
                        "uncached_input_tokens": 0,
                        "cached_input_tokens": 0,
                        "output_tokens": 0,
                    },
                )
                model_entry["calls"] += 1
                model_entry["uncached_input_tokens"] += turn["input_tokens"]
                model_entry["cached_input_tokens"] += turn["cache_read_tokens"]
                model_entry["output_tokens"] += turn["output_tokens"]
            if conv_calls:
                by_conversation.append(
                    {
                        "conversation_id": conversation["id"],
                        "title": conversation["title"],
                        "project_name": conversation["project_name"],
                        "calls": conv_calls,
                        "uncached_input_tokens": conv_uncached,
                        "cached_input_tokens": conv_cached,
                        "output_tokens": conv_output,
                        "cache_hit_rate": _rate(conv_cached, conv_uncached + conv_cached),
                        "cold_start_count": conv_cold,
                        "last_active_at": _iso(conv_last),
                    }
                )

        model_rows: list[dict[str, Any]] = []
        for entry in by_model.values():
            prompt = entry["uncached_input_tokens"] + entry["cached_input_tokens"]
            model_rows.append({**entry, "cache_hit_rate": _rate(entry["cached_input_tokens"], prompt)})
        model_rows.sort(key=lambda row: row["uncached_input_tokens"], reverse=True)
        by_conversation.sort(key=lambda row: row["uncached_input_tokens"], reverse=True)

        total_prompt = uncached + cached
        span = end - start
        hourly = window_key in ("5h", "today", "since_reset") and span <= timedelta(hours=72)
        timeline = self._build_timeline(timeline_records, start, end, hourly)

        return {
            "gemini": {
                "calls": calls,
                "uncached_input_tokens": uncached,
                "cached_input_tokens": cached,
                "output_tokens": output,
                "total_prompt_tokens": total_prompt,
                "total_tokens": total_prompt + output,
                "cache_hit_rate": _rate(cached, total_prompt),
                "cold_start_count": cold_start_count,
                "cold_start_tokens": cold_start_tokens,
                "cold_start_share": _rate(cold_start_tokens, uncached),
                "by_model": model_rows,
                "by_conversation": by_conversation[:20],
                "timeline": timeline,
            },
            "executors": self._executor_usage(jobs, start, end),
        }

    @staticmethod
    def _build_timeline(
        records: list[dict[str, Any]],
        start: datetime,
        end: datetime,
        hourly: bool,
    ) -> list[dict[str, Any]]:
        def bucket_of(created: datetime) -> tuple[str, str, datetime]:
            local = created.astimezone()
            if hourly:
                floored = local.replace(minute=0, second=0, microsecond=0)
                return floored.isoformat(timespec="minutes"), floored.strftime("%H:%M"), floored
            day = local.replace(hour=0, minute=0, second=0, microsecond=0)
            return day.strftime("%Y-%m-%d"), day.strftime("%m-%d"), day

        buckets: dict[str, dict[str, Any]] = {}
        for record in records:
            created = record["dt"]
            if created is None:
                continue
            key, label, floored = bucket_of(created)
            bucket = buckets.setdefault(
                key,
                {
                    "bucket_key": key,
                    "label": label,
                    "uncached_input_tokens": 0,
                    "cached_input_tokens": 0,
                    "output_tokens": 0,
                    "cold_start_tokens": 0,
                    "calls": 0,
                    "_start": floored,
                },
            )
            bucket["calls"] += 1
            bucket["uncached_input_tokens"] += record["input_tokens"]
            bucket["cached_input_tokens"] += record["cache_read_tokens"]
            bucket["output_tokens"] += record["output_tokens"]
            if record["is_cold_start"]:
                bucket["cold_start_tokens"] += record["input_tokens"]

        _, _, first = bucket_of(start)
        _, _, last = bucket_of(end)
        step = timedelta(hours=1) if hourly else timedelta(days=1)
        expected: list[tuple[str, str, datetime]] = []
        cursor = first
        guard = 0
        while cursor <= last and guard < 400:
            expected.append(bucket_of(cursor))
            cursor += step
            guard += 1
        if guard >= 400:
            ordered = sorted(buckets.values(), key=lambda item: item["_start"])
        else:
            ordered = []
            for key, label, floored in expected:
                ordered.append(
                    buckets.get(
                        key,
                        {
                            "bucket_key": key,
                            "label": label,
                            "uncached_input_tokens": 0,
                            "cached_input_tokens": 0,
                            "output_tokens": 0,
                            "cold_start_tokens": 0,
                            "calls": 0,
                            "_start": floored,
                        },
                    )
                )
        return [
            {key: value for key, value in bucket.items() if key != "_start"}
            for bucket in ordered
        ]

    @staticmethod
    def _executor_usage(jobs: list[dict[str, Any]], start: datetime, end: datetime) -> dict[str, Any]:
        start_epoch = start.timestamp()
        end_epoch = end.timestamp()
        selected: list[dict[str, Any]] = []
        for job in jobs:
            epoch = job["start_epoch"]
            if epoch is None:
                continue
            if start_epoch <= epoch <= end_epoch:
                selected.append(job)

        total_jobs = len(selected)
        input_tokens = 0
        cached_tokens = 0
        output_tokens = 0
        total_tokens = 0
        cost = 0.0
        has_cost = False
        by_executor: dict[str, dict[str, Any]] = {}

        for job in selected:
            tele = job["telemetry"] if isinstance(job["telemetry"], dict) else {}
            job_input = _as_int(tele.get("input_tokens"))
            job_cached = _as_int(tele.get("cached_input_tokens"))
            job_output = _as_int(tele.get("output_tokens"))
            job_total = _as_int(tele.get("total_tokens")) or (job_input + job_output)
            input_tokens += job_input
            cached_tokens += job_cached
            output_tokens += job_output
            total_tokens += job_total
            job_cost = tele.get("cost_usd")
            if isinstance(job_cost, (int, float)) and not isinstance(job_cost, bool):
                cost += float(job_cost)
                has_cost = True
            executor = job["executor"] or "unknown"
            entry = by_executor.setdefault(
                executor,
                {
                    "executor": executor,
                    "jobs": 0,
                    "input_tokens": 0,
                    "total_tokens": 0,
                    "cached_input_tokens": 0,
                    "output_tokens": 0,
                    "cost_usd": 0.0,
                },
            )
            entry["jobs"] += 1
            entry["input_tokens"] += job_input
            entry["total_tokens"] += job_total
            entry["cached_input_tokens"] += job_cached
            entry["output_tokens"] += job_output
            if isinstance(job_cost, (int, float)) and not isinstance(job_cost, bool):
                entry["cost_usd"] += float(job_cost)

        executors: list[dict[str, Any]] = []
        for entry in by_executor.values():
            executors.append(
                {
                    "executor": entry["executor"],
                    "jobs": entry["jobs"],
                    "total_tokens": entry["total_tokens"],
                    "cached_input_tokens": entry["cached_input_tokens"],
                    "output_tokens": entry["output_tokens"],
                    "cache_hit_rate": _rate(entry["cached_input_tokens"], entry["input_tokens"]),
                    "cost_usd": round(entry["cost_usd"], 2),
                }
            )
        executors.sort(key=lambda row: row["total_tokens"], reverse=True)

        return {
            "total_jobs": total_jobs,
            "offloaded_total_tokens": total_tokens,
            "input_tokens": input_tokens,
            "cached_input_tokens": cached_tokens,
            "output_tokens": output_tokens,
            "cache_hit_rate": _rate(cached_tokens, input_tokens),
            "cost_usd": round(cost, 2) if has_cost else 0.0,
            "by_executor": executors,
        }

    # -- public snapshot ---------------------------------------------------

    def snapshot(
        self,
        conversation_id: str | None = None,
        window: str | None = None,
        project_root: str | None = None,
    ) -> dict[str, Any]:
        with self._lock:
            settings = self.load_settings()
            now = self._clock()
            jobs = self._scan_jobs()
            job_roots: list[str] = []
            seen_roots: set[str] = set()
            for job in jobs:
                root = job["project_root"]
                if root:
                    normalized = _norm_path(root)
                    if normalized and normalized not in seen_roots:
                        seen_roots.add(normalized)
                        job_roots.append(normalized)

            conversations = self._scan_conversations(job_roots)
            active = self._select_active(conversations, conversation_id, project_root, now)
            context = self._build_context(active, settings, now)
            alerts = self._build_alerts(active, context, settings)
            window_key, window_start, window_label = self._resolve_window(
                window, settings, conversations, jobs, now
            )
            usage = self._build_usage(conversations, jobs, window_start, now, window_key=window_key)

            return {
                "surface": SURFACE,
                "generated_at": _iso(now),
                "window": window_key,
                "window_label": window_label,
                "window_start_iso": _iso(window_start),
                "active_conversation_id": active["id"] if active else None,
                "conversations": self._conversation_summaries(conversations, settings),
                "context": context,
                "alerts": alerts,
                "usage": usage,
                "settings": dict(settings),
            }
