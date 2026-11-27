"""Asynchronous job orchestration for local Claude Code and Codex CLI executors."""

from __future__ import annotations

import json
import os
import shlex
import signal
import subprocess
import threading
import time
import uuid
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import git_ops
import stream_parser
import telemetry

VALID_EXECUTORS = ("claude", "codex")
VALID_ROLES = ("explorer", "implementer", "reviewer", "tester")
VALID_MODES = ("read_only", "workspace_write")
VALID_PHASES = ("explore", "plan", "execute", "review", "verify", "other")
VALID_DELEGATION_GRANULARITIES = ("coarse", "balanced", "fine")

PLUGIN_ROOT = Path(__file__).resolve().parent.parent


def _canonical_default_state_dir() -> Path:
    """Canonical GeminIron state root used by the published default install."""
    return (Path.home() / ".gemini" / "antigravity" / "plugin_data" / "geminiron").resolve()


def _canonical_legacy_state_dir() -> Path:
    """State root of the pre-rebrand ``local-executors`` install."""
    return (Path.home() / ".gemini" / "antigravity" / "plugin_data" / "local-executors").resolve()

ALL_PROJECTS_ROOT = "__all__"
ALL_PROJECTS_NAME = "全部项目"
ALL_BATCHES = "__all__"

ROLE_TITLES = {
    "explorer": "代码探索",
    "implementer": "实现任务",
    "reviewer": "代码审校",
    "tester": "验证任务",
}

WALL_TIMEOUT_DEFAULT_SEC = 14400
WALL_TIMEOUT_MIN_SEC = 30
WALL_TIMEOUT_MAX_SEC = 86400
IDLE_TIMEOUT_DEFAULT_SEC = 1080
IDLE_TIMEOUT_MIN_SEC = 60
IDLE_TIMEOUT_MAX_SEC = 7200
IDLE_POLL_INTERVAL_SEC = 1.0
OUTPUT_HEARTBEAT_INTERVAL_SEC = 15.0
IDLE_STATE_WARN_SEC = 180
IDLE_STATE_STALL_SEC = 900

LOOP_CHECK_INTERVAL_SEC = 10.0
LOOP_MAX_CONSECUTIVE_ERRORS_DEFAULT = 12
LOOP_MAX_CONSECUTIVE_ERRORS_MAX = 100
LOOP_MAX_TURNS_DEFAULT = 0
LOOP_MAX_TURNS_MAX = 1000
LOOP_WARN_CONSECUTIVE_ERRORS = telemetry.WARN_CONSECUTIVE_ERRORS
LOOP_WARN_TURNS = telemetry.WARN_TURNS
LOOP_WARN_TOTAL_TOKENS = telemetry.WARN_TOTAL_TOKENS

BLOCKED_ROOTS = {
    Path("/"),
    Path("/System"),
    Path("/usr"),
    Path("/bin"),
    Path("/sbin"),
    Path("/etc"),
    Path("/var"),
    Path("/Library"),
    Path("/Applications"),
}

ROLE_PREAMBLES = {
    "explorer": (
        "[Role: Read-Only Codebase Explorer]\n"
        "Inspect the codebase and answer concisely. Cite exact file paths, symbol names, "
        "and line numbers where relevant. Keep your final summary under 400 words. Do not edit files."
    ),
    "reviewer": (
        "[Role: Independent Code Reviewer]\n"
        "Review the specified code or changes critically for bugs, edge cases, security risks, "
        "and missing tests. Cite exact files/lines and prioritize findings by severity."
    ),
    "tester": (
        "[Role: Test & Verification Engineer]\n"
        "Write or run tests and verification checks. Report exact commands executed and pass/fail counts concisely."
    ),
    "implementer": (
        "[Role: Focused Implementer]\n"
        "Complete the requested implementation cleanly, run relevant verification tests, "
        "and end with a concise summary of changed files and test results."
    ),
}


def _normalize_delegation_granularity(value: Any) -> str | None:
    if isinstance(value, str):
        normalized = value.strip().lower()
        if normalized in VALID_DELEGATION_GRANULARITIES:
            return normalized
    return None


def get_delegation_granularity(state_dir: Path | str) -> str:
    """Resolve task-splitting granularity from env, plugin config, or state config."""
    env_value = _normalize_delegation_granularity(
        os.environ.get("GEMINIRON_GRANULARITY")
        or os.environ.get("LOCAL_EXECUTORS_GRANULARITY")
    )
    if env_value:
        return env_value

    candidates = [PLUGIN_ROOT / "config.json", Path(state_dir) / "config.json"]
    seen: set[Path] = set()
    for config_path in candidates:
        try:
            resolved = config_path.expanduser().resolve()
        except OSError:
            continue
        if resolved in seen:
            continue
        seen.add(resolved)
        try:
            config = json.loads(resolved.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError, UnicodeDecodeError):
            continue
        if not isinstance(config, dict):
            continue
        value = _normalize_delegation_granularity(config.get("delegation_granularity"))
        if value:
            return value
    return "balanced"


def validate_cwd(cwd_str: str) -> Path:
    """Ensure the requested working directory exists and is not a sensitive system or home root."""
    if not cwd_str or not isinstance(cwd_str, str):
        raise ValueError("cwd must be a non-empty directory path.")
    path = Path(cwd_str).expanduser().resolve()
    if not path.exists() or not path.is_dir():
        raise ValueError(f"cwd does not exist or is not a directory: {path}")
    if path in BLOCKED_ROOTS or path == Path.home().resolve():
        raise ValueError(f"Refusing to run executor directly in protected root directory: {path}")
    return path


def _git_common_repo_root(path: Path) -> Path | None:
    """Return the main repository root when path lives inside a linked Git worktree."""
    try:
        res = subprocess.run(
            ["git", "rev-parse", "--git-common-dir"],
            cwd=str(path),
            capture_output=True,
            text=True,
            timeout=10,
            check=False,
        )
    except (OSError, subprocess.SubprocessError):
        return None
    if res.returncode != 0:
        return None
    raw = (res.stdout or "").strip()
    if not raw:
        return None
    common = Path(raw).expanduser()
    if not common.is_absolute():
        common = path / common
    try:
        common = common.resolve()
    except OSError:
        return None
    if common.name == ".git" and common.is_dir():
        return common.parent
    return None


def resolve_project_identity(
    cwd_path: Path | str,
    worktree: dict[str, Any] | None = None,
) -> tuple[str, str]:
    """Resolve the stable project root/name used to isolate Agent Flow project views."""
    worktree = worktree if isinstance(worktree, dict) else {}

    for key in ("repo_root", "repository_root"):
        candidate = worktree.get(key)
        if isinstance(candidate, str) and candidate.strip():
            root = str(Path(candidate).expanduser().resolve())
            return root, Path(root).name or root

    cwd_text = "" if cwd_path is None else str(cwd_path).strip()
    raw = Path(cwd_text).expanduser() if cwd_text else Path.cwd()
    if cwd_text and raw.exists():
        try:
            top = git_ops.get_repo_root(raw)
        except Exception:  # noqa: BLE001 - deleted/unreadable paths must not break dashboards
            top = None
        if top is not None:
            normalized = _git_common_repo_root(top)
            root_path = normalized or top
            root = str(root_path.expanduser().resolve())
            return root, Path(root).name or root

    for key in ("repo_root", "repository_root", "original_cwd"):
        candidate = worktree.get(key)
        if isinstance(candidate, str) and candidate.strip():
            root = str(Path(candidate).expanduser().resolve())
            return root, Path(root).name or root

    root = str(raw.resolve())
    return root, Path(root).name or root


def infer_mode(role: str, mode: str | None) -> str:
    """Resolve execution sandbox mode from explicit override or role."""
    if mode:
        if mode not in VALID_MODES:
            raise ValueError(f"Invalid mode '{mode}'. Expected one of {VALID_MODES}.")
        return mode
    return "read_only" if role in ("explorer", "reviewer") else "workspace_write"


def build_cli_command(
    executor: str,
    prompt: str,
    effective_cwd: Path,
    mode: str,
    last_msg_path: Path,
    model: str | None = None,
    resume_session_id: str | None = None,
    is_git: bool = True,
) -> tuple[list[str], str | None]:
    """Construct the CLI command array and optional stdin payload for Claude Code or Codex."""
    if executor == "claude":
        effective_prompt = f"Task:\n{prompt}" if prompt.startswith("-") else prompt
        cmd = ["claude", "-p", effective_prompt, "--output-format", "stream-json", "--verbose"]
        if resume_session_id:
            cmd.extend(["--resume", resume_session_id])
        if model:
            cmd.extend(["--model", model])
        if mode == "read_only":
            cmd.extend([
                "--permission-mode",
                "dontAsk",
                "--tools",
                "Read,Glob,Grep",
                "--allowedTools",
                "Read,Glob,Grep",
                "--disallowedTools",
                "Edit,Write,MultiEdit,NotebookEdit,Bash,WebFetch,WebSearch",
            ])
        else:
            cmd.extend([
                "--permission-mode",
                "acceptEdits",
                "--allowedTools",
                "Read,Edit,Write,MultiEdit,Glob,Grep,Bash",
                "--disallowedTools",
                "Bash(rm -rf /*),Bash(rm -rf ~*),Bash(git push --force*),Bash(git reset --hard*)",
            ])
        return cmd, None

    if executor == "codex":
        sandbox = "read-only" if mode == "read_only" else "workspace-write"
        if resume_session_id:
            cmd = [
                "codex",
                "-a",
                "never",
                "exec",
                "resume",
                resume_session_id,
                "--json",
                "-o",
                str(last_msg_path),
            ]
        else:
            cmd = [
                "codex",
                "-a",
                "never",
                "exec",
                "-C",
                str(effective_cwd),
                "-s",
                sandbox,
                "--json",
                "-o",
                str(last_msg_path),
            ]
        if not is_git:
            cmd.append("--skip-git-repo-check")
        if model:
            cmd.extend(["-m", model])
        cmd.append("-")
        return cmd, prompt

    raise ValueError(f"Unsupported executor '{executor}'. Expected one of {VALID_EXECUTORS}.")


def _truncate_text(text: str, limit: int) -> tuple[str, bool]:
    if len(text) <= limit:
        return text, False
    return text[:limit] + f"\n... [truncated {len(text) - limit} chars; full output saved to log]", True


def _extract_claude_result(stdout_path: Path, last_msg_path: Path) -> tuple[str | None, str]:
    raw = stdout_path.read_text(encoding="utf-8", errors="replace").strip() if stdout_path.exists() else ""
    if not raw:
        return None, ""

    snapshot = stream_parser.parse_text(raw)
    session_id = snapshot.get("session_id")
    summary = snapshot.get("last_text") or ""

    # Prefer the final result event even when earlier assistant text exists.
    try:
        whole = json.loads(raw)
    except json.JSONDecodeError:
        for line in reversed(raw.splitlines()):
            try:
                event = json.loads(line)
            except json.JSONDecodeError:
                continue
            if not isinstance(event, dict):
                continue
            if isinstance(event.get("result"), str):
                summary = event["result"]
                session_id = event.get("session_id") or event.get("sessionId") or session_id
                break
            if isinstance(event.get("error"), str) and not summary:
                summary = event["error"]
    else:
        if isinstance(whole, dict):
            session_id = whole.get("session_id") or whole.get("sessionId") or session_id
            if isinstance(whole.get("result"), str):
                summary = whole["result"]
            elif whole.get("error"):
                summary = str(whole["error"])

    if not summary:
        summary = raw

    if summary:
        last_msg_path.write_text(summary, encoding="utf-8")
    return session_id, summary


def _scan_codex_jsonl(stdout_path: Path) -> tuple[str | None, str | None, str]:
    """Extract thread_id, last event label, and fallback assistant message from Codex JSONL."""
    snapshot = stream_parser.parse_stdout(stdout_path, executor="codex")
    return snapshot["session_id"], snapshot["last_event"], snapshot["last_text"]


def _read_tail(path: Path, lines: int) -> str:
    if not path.exists():
        return ""
    content = path.read_text(encoding="utf-8", errors="replace").splitlines()
    return "\n".join(content[-lines:])


def _file_size(path: Path) -> int:
    try:
        return path.stat().st_size
    except OSError:
        return 0


def _normalize_timeout(value: int | None) -> int:
    if value is None:
        return WALL_TIMEOUT_DEFAULT_SEC
    try:
        seconds = int(value)
    except (TypeError, ValueError) as exc:
        raise ValueError("timeout_sec must be an integer number of seconds.") from exc
    return max(WALL_TIMEOUT_MIN_SEC, min(seconds, WALL_TIMEOUT_MAX_SEC))


def _normalize_idle_timeout(value: int | None) -> int:
    if value is None:
        return IDLE_TIMEOUT_DEFAULT_SEC
    try:
        seconds = int(value)
    except (TypeError, ValueError) as exc:
        raise ValueError("idle_timeout_sec must be an integer number of seconds.") from exc
    if seconds < 0:
        raise ValueError("idle_timeout_sec must be 0 or a positive number of seconds.")
    if seconds == 0:
        return 0
    return max(IDLE_TIMEOUT_MIN_SEC, min(seconds, IDLE_TIMEOUT_MAX_SEC))


def _normalize_max_consecutive_errors(value: int | None) -> int:
    """Clamp the hard consecutive-error circuit breaker (0 disables it)."""
    if value is None:
        return LOOP_MAX_CONSECUTIVE_ERRORS_DEFAULT
    try:
        count = int(value)
    except (TypeError, ValueError) as exc:
        raise ValueError("max_consecutive_errors must be an integer.") from exc
    return max(0, min(count, LOOP_MAX_CONSECUTIVE_ERRORS_MAX))


def _normalize_max_turns(value: int | None) -> int:
    """Clamp the optional hard turn cap (0 disables it)."""
    if value is None:
        return LOOP_MAX_TURNS_DEFAULT
    try:
        turns = int(value)
    except (TypeError, ValueError) as exc:
        raise ValueError("max_turns must be an integer.") from exc
    return max(0, min(turns, LOOP_MAX_TURNS_MAX))


def _normalize_allowed_paths(value: list[str] | None) -> list[str]:
    """Normalize repo-relative prefixes used for diff-scope verification."""
    if value is None:
        return []
    if not isinstance(value, (list, tuple)):
        raise ValueError("allowed_paths must be a list of repo-relative path prefixes.")
    paths: list[str] = []
    for item in value:
        if not isinstance(item, str) or not item.strip():
            continue
        path = item.strip().replace("\\", "/")
        while path.startswith("./"):
            path = path[2:]
        path = path.strip("/")
        if path and path not in paths:
            paths.append(path)
    return paths


def _iso_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _parse_timestamp(value: Any) -> float | None:
    if isinstance(value, bool) or value is None:
        return None
    if isinstance(value, (int, float)):
        return float(value)
    if not isinstance(value, str) or not value.strip():
        return None
    try:
        return float(value)
    except ValueError:
        pass
    try:
        return datetime.fromisoformat(value.strip().replace("Z", "+00:00")).timestamp()
    except ValueError:
        return None


def _idle_state(status: str, idle_sec: float) -> str | None:
    if status != "running":
        return None
    if idle_sec >= IDLE_STATE_STALL_SEC:
        return "stalled"
    if idle_sec >= IDLE_STATE_WARN_SEC:
        return "warn"
    return "active"


def _vendor(executor: str | None) -> str:
    """Map an executor identifier to the model vendor."""
    normalized = str(executor or "").strip().lower()
    if normalized == "claude":
        return "anthropic"
    if normalized == "codex":
        return "openai"
    if normalized in ("agy", "gemini"):
        return "google"
    return "other"


def _model_provider(resolved_model: str | None, vendor: str) -> str:
    """Infer the model provider from the resolved model name, falling back to the vendor."""
    model = str(resolved_model or "").strip().lower()
    if "deepseek" in model:
        return "deepseek"
    if "claude" in model:
        return "anthropic"
    if any(marker in model for marker in ("gpt", "o1", "o3", "o4", "codex")):
        return "openai"
    if "gemini" in model:
        return "google"
    return vendor


_ORB_THINKING_STAGES = {"explore", "plan", "thinking", "searching", "reading"}
_ORB_VERIFYING_STAGES = {"verify", "review", "testing"}
_ORB_QUEUED_STATUSES = {"pending", "queued", "starting", "created"}
_ORB_FAILED_STATUSES = {
    "failed",
    "error",
    "timed_out",
    "timeout",
    "interrupted",
    "canceled",
    "cancelled",
    "blocked",
}
_ORB_SEARCH_STAGES = {"searching", "reading", "explore"}


def _orb_state(
    status: str | None,
    idle_state: str | None = None,
    stage: str | None = None,
    phase: str | None = None,
    role: str | None = None,
    loop_health: str | None = None,
) -> str:
    """Collapse raw job signals into an explicit Agent Flow orb state."""
    normalized = str(status or "").strip().lower().replace("-", "_")
    if loop_health == "tripped":
        return "failed"
    if normalized == "completed":
        return "completed"
    if normalized in _ORB_FAILED_STATUSES:
        return "failed"
    if normalized in _ORB_QUEUED_STATUSES:
        return "queued"
    if normalized != "running":
        return "queued"

    if loop_health == "warning":
        return "slow_warn"
    if idle_state == "warn":
        return "slow_warn"
    if idle_state == "stalled":
        return "stalled"

    markers = {str(stage or "").strip().lower(), str(phase or "").strip().lower()}
    normalized_role = str(role or "").strip().lower()
    if markers & _ORB_THINKING_STAGES or normalized_role == "explorer":
        return "thinking"
    if markers & _ORB_VERIFYING_STAGES or normalized_role in ("reviewer", "tester"):
        return "verifying"
    return "executing"


def _duration_label(seconds: float | int | None) -> str:
    total = int(max(0.0, float(seconds or 0.0)))
    if total >= 3600:
        return f"{total // 3600}h"
    if total >= 60:
        return f"{total // 60}m"
    return f"{total}s"


def _orb_status_text(
    orb_state: str,
    status: str | None = None,
    idle_sec: float | None = None,
    stage: str | None = None,
    phase: str | None = None,
    loop_health: str | None = None,
) -> str:
    """Produce a crisp, human-facing label for an orb state."""
    if loop_health == "tripped":
        return "循环熔断"
    if orb_state == "queued":
        return "Queued"
    if orb_state == "slow_warn":
        if loop_health == "warning":
            return "循环预警"
        return f"Slow · {_duration_label(idle_sec)}"
    if orb_state == "stalled":
        return f"Stalled · {_duration_label(idle_sec)}"
    if orb_state == "thinking":
        markers = {str(stage or "").strip().lower(), str(phase or "").strip().lower()}
        if markers & {"searching", "reading", "explore"}:
            return "Searching..."
        return "Reasoning..."
    if orb_state == "verifying":
        return "Verifying..."
    if orb_state == "executing":
        return "Editing..."
    if orb_state == "completed":
        return "Done"

    normalized = str(status or "").strip().lower().replace("-", "_")
    if normalized in ("timed_out", "timeout"):
        return "Timed Out"
    if normalized in ("canceled", "cancelled"):
        return "Canceled"
    if normalized == "interrupted":
        return "Interrupted"
    return "Failed"


def _clip_text(text: str, limit: int) -> str:
    text = text.strip()
    if len(text) <= limit:
        return text
    return text[: max(0, limit - 3)] + "..."


def _concise_title_from_prompt(prompt: str) -> str:
    """Derive a short, human-readable title from the first meaningful prompt line."""
    text = prompt.lstrip()
    if text.startswith("[Role:"):
        # Drop the injected role preamble block so we surface the actual task, not
        # boilerplate like "Complete the requested implementation cleanly...".
        parts = text.split("\n\n", 1)
        text = parts[1] if len(parts) > 1 else ""
    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line or line.startswith("[Role:"):
            continue
        line = line.lstrip("#>-*0123456789. \t").replace("`", "").strip()
        if line:
            return _clip_text(line, 52)
    return ""


def _job_title(meta: dict[str, Any]) -> str:
    """Resolve the pill title: explicit task_title, then prompt-derived, then role label.

    Older jobs (and attempts created by retries that were dispatched without a title)
    carry ``task_title: None``; the dashboard must never collapse those into a single
    generic label, so fall back to a concise slice of the task prompt instead.
    """
    explicit = meta.get("task_title")
    if isinstance(explicit, str) and explicit.strip():
        return explicit.strip()

    prompt = meta.get("prompt")
    if not isinstance(prompt, str) or not prompt.strip():
        stdout_path = meta.get("stdout_path")
        if isinstance(stdout_path, str) and stdout_path:
            try:
                prompt = (Path(stdout_path).parent / "prompt.txt").read_text(
                    encoding="utf-8", errors="replace"
                )
            except OSError:
                prompt = ""
        else:
            prompt = ""
    label = _concise_title_from_prompt(prompt if isinstance(prompt, str) else "")
    if label:
        return label

    role = str(meta.get("role") or "").strip().lower()
    return ROLE_TITLES.get(role, "协作任务")


def _safe_diff_summary(
    cwd: Path,
    include_diff: bool = False,
    max_lines: int = 250,
) -> dict[str, Any]:
    if not cwd.exists():
        return {
            "is_git_repo": False,
            "changed_files": [],
            "changed_files_total": 0,
            "diff_stat": "",
            "message": "Working directory no longer exists",
        }
    return git_ops.get_diff_summary(cwd, include_diff=include_diff, max_lines=max_lines)


class JobManager:
    """Manages asynchronous subprocess jobs, logs, and worktree metadata."""

    def __init__(self, state_dir: Path) -> None:
        self.state_dir = state_dir.resolve()
        self.jobs_dir = self.state_dir / "jobs"
        self.worktrees_dir = self.state_dir / "worktrees"
        self.active_context_path = self.state_dir / "active_context.json"
        self.jobs_dir.mkdir(parents=True, exist_ok=True)
        self.worktrees_dir.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._procs: dict[str, subprocess.Popen[bytes]] = {}
        self._done_events: dict[str, threading.Event] = {}
        # Jobs whose process already exited but whose monitor thread is still
        # finalizing meta.json. Liveness reconciliation must never mark these
        # "interrupted" mid-finalization.
        self._finalizing: set[str] = set()

    def _meta_path(self, job_id: str) -> Path:
        return self.jobs_dir / job_id / "meta.json"

    def _legacy_jobs_dir(self) -> Path | None:
        """Legacy job history, only when this manager runs the canonical root.

        Custom or env-overridden state dirs (including every temp-dir test) must
        stay 100% isolated, so the legacy tree is invisible unless ``state_dir``
        resolves to the published default ``~/.gemini/antigravity/plugin_data/geminiron``.
        """
        try:
            if self.state_dir.resolve() != _canonical_default_state_dir():
                return None
            legacy = _canonical_legacy_state_dir() / "jobs"
            if legacy.is_dir() and legacy.resolve() != self.jobs_dir.resolve():
                return legacy
        except OSError:
            return None
        return None

    def _meta_sources(self) -> list[tuple[Path, bool]]:
        """Return ``(meta_path, is_legacy)`` pairs, current state dir first."""
        sources: list[tuple[Path, bool]] = []
        try:
            sources.extend((path, False) for path in self.jobs_dir.glob("*/meta.json"))
        except OSError:
            pass
        legacy = self._legacy_jobs_dir()
        if legacy is not None:
            try:
                sources.extend((path, True) for path in legacy.glob("*/meta.json"))
            except OSError:
                pass
        return sources

    def _save_meta(self, meta: dict[str, Any]) -> None:
        meta = self._ensure_project_identity(meta)
        job_dir = self.jobs_dir / meta["job_id"]
        job_dir.mkdir(parents=True, exist_ok=True)
        tmp = job_dir / "meta.json.tmp"
        tmp.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
        tmp.replace(job_dir / "meta.json")

    def load_meta(self, job_id: str) -> dict[str, Any]:
        path = self._meta_path(job_id)
        if not path.exists():
            legacy = self._legacy_jobs_dir()
            legacy_path = (legacy / job_id / "meta.json") if legacy is not None else None
            if legacy_path is not None and legacy_path.is_file():
                path = legacy_path
            else:
                raise KeyError(f"Unknown job_id: {job_id}")
        return self._ensure_project_identity(json.loads(path.read_text(encoding="utf-8")))

    def _ensure_project_identity(self, meta: dict[str, Any]) -> dict[str, Any]:
        """Backfill project identity for metas written before project isolation existed."""
        if not isinstance(meta, dict):
            return meta
        root = meta.get("project_root")
        name = meta.get("project_name")
        if isinstance(root, str) and root.strip():
            if not isinstance(name, str) or not name.strip():
                meta["project_name"] = Path(root).name or root
            return meta

        cwd_value = meta.get("original_cwd") or meta.get("effective_cwd") or ""
        worktree = meta.get("worktree") if isinstance(meta.get("worktree"), dict) else {}
        fallback_worktree: dict[str, Any] = dict(worktree)
        for key in ("repo_root", "repository_root", "original_cwd"):
            if meta.get(key):
                fallback_worktree.setdefault(key, meta[key])
        project_root, project_name = resolve_project_identity(cwd_value, fallback_worktree)
        meta["project_root"] = project_root
        meta["project_name"] = project_name
        return meta

    def load_active_context(self) -> dict[str, Any] | None:
        """Read the persisted active project context, if any."""
        try:
            data = json.loads(self.active_context_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return None
        if not isinstance(data, dict):
            return None
        root = data.get("project_root")
        if not isinstance(root, str) or not root.strip():
            return None
        name = data.get("project_name")
        if not isinstance(name, str) or not name.strip():
            data["project_name"] = (
                ALL_PROJECTS_NAME if root == ALL_PROJECTS_ROOT else (Path(root).name or root)
            )
        return data

    def save_active_context(
        self,
        project_root: str | None,
        project_name: str | None = None,
        batch_id: str | None = None,
    ) -> dict[str, Any] | None:
        """Atomically persist which project the Agent Flow dashboard should follow."""
        if not project_root:
            return None
        root = str(project_root)
        name = project_name
        if not name:
            name = ALL_PROJECTS_NAME if root == ALL_PROJECTS_ROOT else (Path(root).name or root)
        payload = {
            "project_root": root,
            "project_name": name,
            "batch_id": batch_id,
            "updated_at": time.time(),
        }
        self.state_dir.mkdir(parents=True, exist_ok=True)
        tmp = self.state_dir / "active_context.json.tmp"
        tmp.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
        tmp.replace(self.active_context_path)
        return payload

    def _reconcile_liveness(self, meta: dict[str, Any]) -> dict[str, Any]:
        """Mark orphaned running jobs as interrupted after a server restart."""
        if not isinstance(meta, dict) or meta.get("status") != "running":
            return meta
        job_id = meta.get("job_id")
        if not job_id or job_id in self._procs or job_id in self._finalizing:
            return meta
        pid = meta.get("pid")
        if not isinstance(pid, int) or isinstance(pid, bool) or pid <= 0:
            return meta

        try:
            os.kill(pid, 0)
        except ProcessLookupError:
            pass
        except (PermissionError, OSError):
            return meta
        else:
            return meta

        with self._lock:
            try:
                latest = self.load_meta(job_id)
            except (KeyError, OSError, json.JSONDecodeError):
                latest = dict(meta)
            if latest.get("status") != "running":
                return latest
            if job_id in self._procs or job_id in self._finalizing:
                return latest
            latest["status"] = "interrupted"
            if not latest.get("finished_at"):
                latest["finished_at"] = time.time()
            try:
                self._save_meta(latest)
            except OSError:
                pass
            return latest

    def dispatch_task(
        self,
        executor: str,
        prompt: str,
        cwd: str,
        role: str = "implementer",
        mode: str | None = None,
        use_worktree: bool = False,
        timeout_sec: int = WALL_TIMEOUT_DEFAULT_SEC,
        model: str | None = None,
        parent_job_id: str | None = None,
        resume_session_id: str | None = None,
        task_title: str | None = None,
        batch_id: str | None = None,
        phase: str | None = None,
        depends_on: list[str] | None = None,
        assignment_reason: str | None = None,
        idle_timeout_sec: int | None = None,
        project_root: str | None = None,
        project_name: str | None = None,
        max_consecutive_errors: int | None = None,
        max_turns: int | None = None,
        allowed_paths: list[str] | None = None,
    ) -> dict[str, Any]:
        if executor not in VALID_EXECUTORS:
            raise ValueError(f"Invalid executor '{executor}'. Expected one of {VALID_EXECUTORS}.")
        if role not in VALID_ROLES:
            raise ValueError(f"Invalid role '{role}'. Expected one of {VALID_ROLES}.")
        if phase is not None and phase not in VALID_PHASES:
            raise ValueError(f"Invalid phase '{phase}'. Expected one of {VALID_PHASES}.")
        resolved_mode = infer_mode(role, mode)
        timeout_sec = _normalize_timeout(timeout_sec)
        idle_timeout_sec = _normalize_idle_timeout(idle_timeout_sec)
        max_consecutive_errors = _normalize_max_consecutive_errors(max_consecutive_errors)
        max_turns = _normalize_max_turns(max_turns)
        allowed_paths = _normalize_allowed_paths(allowed_paths)
        normalized_depends_on = [str(item) for item in (depends_on or [])]

        base_cwd = validate_cwd(cwd)
        job_id = f"{executor}-{time.strftime('%H%M%S')}-{uuid.uuid4().hex[:6]}"
        job_dir = self.jobs_dir / job_id
        job_dir.mkdir(parents=True, exist_ok=True)

        worktree_info: dict[str, Any] | None = None
        effective_cwd = base_cwd
        if use_worktree and not resume_session_id:
            branch_name = f"geminiron/{job_id}"
            wt_root = self.worktrees_dir / job_id
            worktree_info = git_ops.create_worktree(base_cwd, wt_root, branch_name)
            effective_cwd = Path(worktree_info["effective_cwd"])

        if project_root:
            resolved_root = str(Path(project_root).expanduser().resolve())
            resolved_name = project_name or Path(resolved_root).name or resolved_root
        else:
            resolved_root, resolved_name = resolve_project_identity(base_cwd, worktree_info)
        is_git = git_ops.is_git_repo(effective_cwd)
        full_prompt = prompt if resume_session_id else f"{ROLE_PREAMBLES[role]}\n\n{prompt}"

        stdout_path = job_dir / "stdout.log"
        stderr_path = job_dir / "stderr.log"
        last_msg_path = job_dir / "last_message.md"
        (job_dir / "prompt.txt").write_text(full_prompt, encoding="utf-8")

        cmd, stdin_text = build_cli_command(
            executor=executor,
            prompt=full_prompt,
            effective_cwd=effective_cwd,
            mode=resolved_mode,
            last_msg_path=last_msg_path,
            model=model,
            resume_session_id=resume_session_id,
            is_git=is_git,
        )

        meta: dict[str, Any] = {
            "job_id": job_id,
            "parent_job_id": parent_job_id,
            "task_title": task_title,
            "batch_id": batch_id,
            "phase": phase,
            "depends_on": normalized_depends_on,
            "assignment_reason": assignment_reason,
            "executor": executor,
            "role": role,
            "mode": resolved_mode,
            "project_root": resolved_root,
            "project_name": resolved_name,
            "original_cwd": str(base_cwd),
            "effective_cwd": str(effective_cwd),
            "worktree": worktree_info,
            "worktree_status": "isolated" if worktree_info else "none",
            "timeout_sec": timeout_sec,
            "idle_timeout_sec": idle_timeout_sec,
            "timeout_reason": None,
            "max_consecutive_errors": max_consecutive_errors,
            "max_turns": max_turns,
            "allowed_paths": allowed_paths,
            "loop_health": "ok",
            "loop_warning_reason": None,
            "last_output_at": None,
            "model": model,
            "status": "running",
            "created_at": time.time(),
            "finished_at": None,
            "exit_code": None,
            "session_id": resume_session_id,
            "stdout_path": str(stdout_path),
            "stderr_path": str(stderr_path),
            "last_msg_path": str(last_msg_path),
            "command": cmd[:4],
        }
        with self._lock:
            self._save_meta(meta)
            done_evt = threading.Event()
            self._done_events[job_id] = done_evt
        self.save_active_context(resolved_root, resolved_name, batch_id)

        self._spawn_worker(
            job_id,
            executor,
            cmd,
            stdin_text,
            effective_cwd,
            stdout_path,
            stderr_path,
            last_msg_path,
            timeout_sec,
            idle_timeout_sec or None,  # 0 explicitly disables the idle timeout.
            max_consecutive_errors=max_consecutive_errors,
            max_turns=max_turns,
        )

        resp: dict[str, Any] = {
            "job_id": job_id,
            "status": "running",
            "executor": executor,
            "role": role,
            "mode": resolved_mode,
            "effective_cwd": str(effective_cwd),
            "log_dir": str(job_dir),
            "wait_command": (
                f"python3 {shlex.quote(str(Path(__file__).resolve().parent / 'wait_jobs.py'))} "
                f"{shlex.quote(job_id)} --state-dir {shlex.quote(str(self.state_dir))}"
            ),
        }
        if batch_id:
            resp["batch_id"] = batch_id
        if task_title:
            resp["task_title"] = task_title
        if worktree_info:
            resp["worktree_root"] = worktree_info["worktree_root"]
            resp["worktree_branch"] = worktree_info["branch"]
            if worktree_info.get("source_had_uncommitted_changes"):
                resp["warning"] = (
                    "Source repo has uncommitted changes; worktree started from HEAD without those uncommitted edits."
                )
        resp["worktree_status"] = meta["worktree_status"]
        return resp

    def _spawn_worker(
        self,
        job_id: str,
        executor: str,
        cmd: list[str],
        stdin_text: str | None,
        effective_cwd: Path,
        stdout_path: Path,
        stderr_path: Path,
        last_msg_path: Path,
        timeout_sec: int,
        idle_timeout_sec: int | None = None,
        max_consecutive_errors: int = LOOP_MAX_CONSECUTIVE_ERRORS_DEFAULT,
        max_turns: int = LOOP_MAX_TURNS_DEFAULT,
    ) -> None:
        def runner() -> None:
            out_f = stdout_path.open("wb")
            err_f = stderr_path.open("wb")
            proc: subprocess.Popen[bytes] | None = None
            timed_out = False
            timeout_reason: str | None = None
            loop_warning_reason: str | None = None
            try:
                proc = subprocess.Popen(
                    cmd,
                    cwd=str(effective_cwd),
                    stdin=subprocess.PIPE if stdin_text is not None else subprocess.DEVNULL,
                    stdout=out_f,
                    stderr=err_f,
                    start_new_session=True,
                )
                with self._lock:
                    self._procs[job_id] = proc
                    latest = self.load_meta(job_id)
                    latest["pid"] = proc.pid
                    self._save_meta(latest)
                    should_cancel = latest["status"] == "canceled"

                if should_cancel:
                    self._terminate_process_group(proc)

                if stdin_text is not None and proc.stdin is not None:
                    try:
                        proc.stdin.write(stdin_text.encode("utf-8"))
                        proc.stdin.close()
                    except BrokenPipeError:
                        pass

                started_at = time.time()
                last_growth_at = started_at
                stdout_size = _file_size(stdout_path)
                stderr_size = _file_size(stderr_path)
                last_heartbeat_saved = 0.0
                last_loop_check = 0.0
                signature: tuple[int, int] | None = None
                loop_telemetry: dict[str, Any] = telemetry.empty_telemetry()

                def persist_output_heartbeat() -> None:
                    with self._lock:
                        try:
                            latest = self.load_meta(job_id)
                        except (KeyError, OSError, json.JSONDecodeError):
                            return
                        stamp = _iso_now()
                        latest["last_output_at"] = stamp
                        latest["heartbeat_at"] = stamp
                        try:
                            self._save_meta(latest)
                        except OSError:
                            pass

                while True:
                    polled = proc.poll()
                    if polled is not None:
                        exit_code = polled
                        break

                    now = time.time()
                    current_stdout_size = _file_size(stdout_path)
                    current_stderr_size = _file_size(stderr_path)
                    if current_stdout_size != stdout_size or current_stderr_size != stderr_size:
                        stdout_size = current_stdout_size
                        stderr_size = current_stderr_size
                        last_growth_at = now
                        if now - last_heartbeat_saved >= OUTPUT_HEARTBEAT_INTERVAL_SEC:
                            persist_output_heartbeat()
                            last_heartbeat_saved = now

                    if now - started_at >= timeout_sec:
                        timed_out = True
                        timeout_reason = "wall_clock"
                        break
                    if idle_timeout_sec is not None and now - last_growth_at >= idle_timeout_sec:
                        timed_out = True
                        timeout_reason = "idle"
                        break

                    # Loop / budget circuit breaker: bounded cost per check because
                    # analyze_stdout() is stat-keyed and capped at MAX_SCAN_BYTES.
                    if (
                        (max_consecutive_errors > 0 or max_turns > 0)
                        and now - last_loop_check >= LOOP_CHECK_INTERVAL_SEC
                    ):
                        last_loop_check = now
                        try:
                            current = stdout_path.stat()
                            current_signature = (current.st_size, current.st_mtime_ns)
                        except OSError:
                            current_signature = signature
                        if current_signature is not None and current_signature != signature:
                            signature = current_signature
                            loop_telemetry = telemetry.read_telemetry(stdout_path, executor)
                            consecutive = int(loop_telemetry.get("consecutive_errors") or 0)
                            turns = int(loop_telemetry.get("turns") or 0)
                            if (
                                max_consecutive_errors > 0
                                and consecutive >= max_consecutive_errors
                            ):
                                timeout_reason = "loop_guard"
                                loop_warning_reason = (
                                    f"循环熔断：连续工具错误 {consecutive} 次，达到上限 "
                                    f"{max_consecutive_errors} (loop guard: consecutive_errors="
                                    f"{consecutive}, max={max_consecutive_errors})"
                                )
                            elif max_turns > 0 and turns >= max_turns:
                                timeout_reason = "loop_guard"
                                loop_warning_reason = (
                                    f"循环熔断：轮次 {turns} 达到上限 {max_turns} "
                                    f"(loop guard: turns={turns}, max={max_turns})"
                                )
                        if timeout_reason == "loop_guard":
                            timed_out = True
                            break
                    time.sleep(IDLE_POLL_INTERVAL_SEC)

                if timed_out:
                    self._terminate_process_group(proc)
                    try:
                        exit_code = proc.wait(timeout=5)
                    except subprocess.TimeoutExpired:
                        exit_code = proc.returncode if proc.returncode is not None else -1
            except FileNotFoundError as exc:
                err_f.write(f"Executable not found: {exc}\n".encode("utf-8"))
                exit_code = 127
            except Exception as exc:  # noqa: BLE001
                err_f.write(f"Runner error: {exc}\n".encode("utf-8"))
                exit_code = 1
            finally:
                out_f.close()
                err_f.close()

            with self._lock:
                self._finalizing.add(job_id)

            parsed_session_id: str | None = None
            try:
                if stdout_path.exists():
                    if executor == "claude":
                        parsed_session_id, _ = _extract_claude_result(stdout_path, last_msg_path)
                    else:
                        parsed_session_id, _, fallback = _scan_codex_jsonl(stdout_path)
                        if not last_msg_path.exists() and fallback:
                            last_msg_path.write_text(fallback, encoding="utf-8")
            except Exception:  # noqa: BLE001 - log parsing must never strand a "running" job
                parsed_session_id = None

            with self._lock:
                try:
                    meta = self.load_meta(job_id)
                except KeyError:
                    meta = None
                if meta is None:
                    self._procs.pop(job_id, None)
                    self._finalizing.discard(job_id)
                    evt = self._done_events.get(job_id)
                    if evt:
                        evt.set()
                    return
                if meta["status"] == "canceled":
                    meta["exit_code"] = exit_code
                    meta["finished_at"] = time.time()
                else:
                    meta["exit_code"] = exit_code
                    meta["finished_at"] = time.time()
                    if timed_out:
                        meta["status"] = "timed_out"
                        meta["timeout_reason"] = timeout_reason or "wall_clock"
                        if timeout_reason == "loop_guard":
                            # A tripped loop guard is a failure, not a silent timeout:
                            # waiters and the dashboard must treat it as terminal-failed.
                            meta["status"] = "failed"
                            meta["loop_health"] = "tripped"
                            meta["loop_warning_reason"] = loop_warning_reason
                    elif exit_code == 0:
                        meta["status"] = "completed"
                    else:
                        meta["status"] = "failed"

                if parsed_session_id:
                    meta["session_id"] = parsed_session_id

                analysis = telemetry.analyze_stdout(stdout_path, executor)
                tele = analysis["telemetry"]
                meta["telemetry"] = tele
                if meta.get("loop_health") != "tripped":
                    health, reason = telemetry.evaluate_loop_health(
                        tele,
                        status=meta.get("status"),
                        timeout_reason=meta.get("timeout_reason"),
                        persisted=None,
                    )
                    meta["loop_health"] = health
                    meta["loop_warning_reason"] = reason
                elif not meta.get("loop_warning_reason"):
                    meta["loop_warning_reason"] = loop_warning_reason

                try:
                    self._save_meta(meta)
                except OSError:
                    pass
                self._procs.pop(job_id, None)
                self._finalizing.discard(job_id)
                evt = self._done_events.get(job_id)
                if evt:
                    evt.set()

        thread = threading.Thread(target=runner, name=f"job-{job_id}", daemon=True)
        thread.start()

    @staticmethod
    def _terminate_process_group(proc: subprocess.Popen[bytes]) -> None:
        try:
            pgid = os.getpgid(proc.pid)
            os.killpg(pgid, signal.SIGTERM)
            time.sleep(1.0)
            if proc.poll() is None:
                os.killpg(pgid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        except Exception:  # noqa: BLE001
            try:
                proc.kill()
            except Exception:  # noqa: BLE001
                pass

    def wait_or_poll(self, job_ids: list[str], wait_seconds: int = 20) -> list[dict[str, Any]]:
        wait_seconds = max(0, min(int(wait_seconds), 30))
        deadline = time.time() + wait_seconds

        while time.time() < deadline:
            metas = [self._reconcile_liveness(self.load_meta(jid)) for jid in job_ids]
            running = [m["job_id"] for m in metas if m["status"] == "running"]
            if not running:
                break
            finished_any = False
            for jid in running:
                evt = self._done_events.get(jid)
                if evt and evt.is_set():
                    finished_any = True
            if finished_any:
                break
            time.sleep(0.5)

        results: list[dict[str, Any]] = []
        for jid in job_ids:
            meta = self._reconcile_liveness(self.load_meta(jid))
            elapsed = round((meta["finished_at"] or time.time()) - meta["created_at"], 1)
            item: dict[str, Any] = {
                "job_id": jid,
                "executor": meta["executor"],
                "role": meta["role"],
                "status": meta["status"],
                "elapsed_sec": elapsed,
                "exit_code": meta["exit_code"],
                "session_id": meta["session_id"],
            }
            stdout_path = Path(meta["stdout_path"])
            stderr_path = Path(meta["stderr_path"])
            last_msg_path = Path(meta["last_msg_path"])

            if meta["status"] == "running":
                snapshot = stream_parser.parse_stdout(stdout_path, executor=meta["executor"])
                if snapshot["session_id"]:
                    item["session_id"] = snapshot["session_id"]
                if snapshot["last_event"]:
                    item["last_event"] = snapshot["last_event"]
                if snapshot["current_step"]:
                    item["current_step"] = snapshot["current_step"]
                item["steps_total"] = snapshot["steps_total"]
                err_tail = _read_tail(stderr_path, 5)
                if err_tail:
                    item["stderr_tail"] = err_tail
            else:
                summary_text = ""
                if last_msg_path.exists():
                    summary_text = last_msg_path.read_text(encoding="utf-8", errors="replace").strip()
                elif meta["executor"] == "claude":
                    _, summary_text = _extract_claude_result(stdout_path, last_msg_path)
                if not summary_text:
                    summary_text = _read_tail(stderr_path, 25) or _read_tail(stdout_path, 25)
                summary_text, truncated = _truncate_text(summary_text, 2400)
                item["summary"] = summary_text
                if truncated:
                    item["summary_truncated"] = True

                diff_info = _safe_diff_summary(Path(meta["effective_cwd"]), include_diff=False)
                if diff_info.get("is_git_repo"):
                    item["changed_files"] = diff_info.get("changed_files", [])
                    item["diff_stat"] = diff_info.get("diff_stat", "")

            results.append(item)
        return results

    def resume_task(
        self,
        job_id: str,
        prompt: str,
        timeout_sec: int = WALL_TIMEOUT_DEFAULT_SEC,
        task_title: str | None = None,
        batch_id: str | None = None,
        phase: str | None = None,
        idle_timeout_sec: int | None = None,
        max_consecutive_errors: int | None = None,
        max_turns: int | None = None,
        allowed_paths: list[str] | None = None,
    ) -> dict[str, Any]:
        prev = self.load_meta(job_id)
        if prev["status"] == "running":
            raise ValueError(f"Job {job_id} is still running; wait for completion or cancel before resuming.")
        session_id = prev.get("session_id")
        if not session_id:
            raise ValueError(f"Job {job_id} has no recorded session_id; cannot resume.")

        eff_cwd = Path(prev["effective_cwd"])
        if not eff_cwd.exists():
            raise ValueError(f"Job working directory no longer exists: {eff_cwd}")

        return self.dispatch_task(
            executor=prev["executor"],
            prompt=prompt,
            cwd=str(eff_cwd),
            role=prev["role"],
            mode=prev["mode"],
            use_worktree=False,
            timeout_sec=timeout_sec,
            model=prev.get("model"),
            parent_job_id=job_id,
            resume_session_id=session_id,
            batch_id=batch_id if batch_id is not None else prev.get("batch_id"),
            task_title=task_title if task_title is not None else prev.get("task_title"),
            phase=phase if phase is not None else prev.get("phase"),
            idle_timeout_sec=idle_timeout_sec,
            project_root=prev.get("project_root"),
            project_name=prev.get("project_name"),
            max_consecutive_errors=(
                max_consecutive_errors
                if max_consecutive_errors is not None
                else prev.get("max_consecutive_errors")
            ),
            max_turns=max_turns if max_turns is not None else prev.get("max_turns"),
            allowed_paths=allowed_paths if allowed_paths is not None else prev.get("allowed_paths"),
        )

    def _load_all_metas(self) -> list[dict[str, Any]]:
        metas: list[dict[str, Any]] = []
        seen_ids: set[str] = set()
        for path, is_legacy in self._meta_sources():
            try:
                raw = json.loads(path.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                continue
            if not isinstance(raw, dict) or not raw.get("job_id"):
                continue
            job_id = str(raw["job_id"])
            if job_id in seen_ids:
                # Current state_dir always wins over duplicate legacy history.
                continue
            seen_ids.add(job_id)
            had_identity = isinstance(raw.get("project_root"), str) and bool(raw.get("project_root"))
            meta = self._ensure_project_identity(raw)
            if not had_identity and not is_legacy:
                try:
                    self._save_meta(meta)
                except OSError:
                    pass
            metas.append(self._reconcile_liveness(meta))
        metas.sort(key=lambda item: item.get("created_at") or 0, reverse=True)
        return metas

    @staticmethod
    def _job_chain_info(metas: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
        by_id = {meta["job_id"]: meta for meta in metas if meta.get("job_id")}
        roots: dict[str, str] = {}
        depths: dict[str, int] = {}
        for job_id in by_id:
            chain: list[str] = []
            seen: set[str] = set()
            current: str | None = job_id
            while current and current not in seen:
                seen.add(current)
                chain.append(current)
                parent = by_id.get(current, {}).get("parent_job_id")
                current = parent if isinstance(parent, str) and parent in by_id else None
            chain.reverse()
            roots[job_id] = chain[0]
            depths[job_id] = len(chain) - 1

        counts = Counter(roots.values())
        info: dict[str, dict[str, Any]] = {}
        for job_id, root_job_id in roots.items():
            info[job_id] = {
                "root_job_id": root_job_id,
                "attempt_index": depths[job_id],
                "attempt_count": counts[root_job_id],
            }
        return info

    def _dashboard_job(
        self,
        meta: dict[str, Any],
        root_job_id: str | None = None,
        attempt_index: int | None = None,
        attempt_count: int | None = None,
        peers: list[dict[str, Any]] | None = None,
    ) -> dict[str, Any]:
        meta = self._ensure_project_identity(meta)
        meta = self._reconcile_liveness(meta)
        if root_job_id is None or attempt_index is None or attempt_count is None:
            chain_info = self._job_chain_info(self._load_all_metas()).get(meta.get("job_id", ""))
            if chain_info:
                root_job_id = root_job_id or chain_info["root_job_id"]
                attempt_index = chain_info["attempt_index"] if attempt_index is None else attempt_index
                attempt_count = chain_info["attempt_count"] if attempt_count is None else attempt_count
        stdout_path = Path(meta["stdout_path"])
        stderr_path = Path(meta["stderr_path"])
        last_msg_path = Path(meta["last_msg_path"])
        analysis = telemetry.analyze_stdout(stdout_path, meta.get("executor"))
        tele = dict(analysis["telemetry"])
        loop_health, loop_warning_reason = telemetry.evaluate_loop_health(
            tele,
            status=meta.get("status"),
            timeout_reason=meta.get("timeout_reason"),
            persisted=meta.get("loop_health"),
        )
        if meta.get("loop_health") == "tripped":
            loop_warning_reason = meta.get("loop_warning_reason") or loop_warning_reason
        snapshot = stream_parser.parse_stdout(stdout_path, executor=meta.get("executor"))
        activity = stream_parser.summarize_activity(
            str(meta.get("status") or ""),
            snapshot.get("steps", []),
            snapshot.get("last_event"),
        )
        step_timestamps = [
            float(step["timestamp"])
            for step in snapshot.get("steps", [])
            if isinstance(step, dict)
            and isinstance(step.get("timestamp"), (int, float))
            and not isinstance(step.get("timestamp"), bool)
        ]
        activity_timestamps = list(step_timestamps)
        if not activity_timestamps:
            for activity_path in (stdout_path, stderr_path, last_msg_path):
                try:
                    activity_timestamps.append(activity_path.stat().st_mtime)
                except OSError:
                    continue
        for heartbeat_key in ("last_output_at", "heartbeat_at", "created_at"):
            parsed = _parse_timestamp(meta.get(heartbeat_key))
            if parsed is not None:
                activity_timestamps.append(parsed)
        last_activity_at = (
            max(activity_timestamps)
            if activity_timestamps
            else float(meta.get("created_at") or time.time())
        )
        status = str(meta.get("status") or "").strip().lower()
        idle_sec = round(max(0.0, time.time() - last_activity_at), 1) if status == "running" else 0.0
        idle_state = _idle_state(status, idle_sec)
        vendor = _vendor(meta.get("executor"))
        resolved_model = stream_parser.normalize_model_name(meta.get("model"))
        if not resolved_model:
            resolved_model = stream_parser.extract_model(stdout_path, meta.get("executor"))
        model_provider = _model_provider(resolved_model, vendor)
        orb_state = _orb_state(
            status,
            idle_state,
            activity.get("stage"),
            meta.get("phase"),
            meta.get("role"),
            loop_health,
        )
        orb_status_text = _orb_status_text(
            orb_state,
            status,
            idle_sec,
            activity.get("stage"),
            meta.get("phase"),
            loop_health,
        )
        worktree = meta.get("worktree") or {}
        worktree_status = meta.get("worktree_status")
        if not worktree_status:
            worktree_status = "isolated" if worktree else "none"

        changed_files: list[str] = []
        changed_files_count = 0
        diff_stat = ""
        if meta.get("mode") == "workspace_write" or meta.get("worktree"):
            diff_info = _safe_diff_summary(Path(meta["effective_cwd"]), include_diff=False)
            if diff_info.get("is_git_repo"):
                changed_files = diff_info.get("changed_files", [])
                changed_files_count = diff_info.get(
                    "changed_files_total", len(changed_files)
                )
                diff_stat = diff_info.get("diff_stat", "")

        summary_preview = snapshot.get("last_text") or ""
        if not summary_preview and last_msg_path.exists():
            summary_preview = last_msg_path.read_text(encoding="utf-8", errors="replace").strip()

        finished_at = meta.get("finished_at")
        elapsed = round((finished_at or time.time()) - meta.get("created_at", time.time()), 1)

        diff_scope = telemetry.build_diff_scope(
            changed_files,
            changed_files_count,
            diff_stat,
            meta.get("allowed_paths"),
        )
        checks = telemetry.build_checks(analysis["checks"], summary_preview)
        review = telemetry.compute_review(meta, peers or [])
        verification = telemetry.build_verification(
            checks=checks,
            diff_scope=diff_scope,
            review=review,
            status=meta.get("status"),
            role=meta.get("role"),
            mode=meta.get("mode"),
            loop_health=loop_health,
        )
        return {
            "job_id": meta["job_id"],
            "task_title": _job_title(meta),
            "project_root": meta.get("project_root"),
            "project_name": meta.get("project_name"),
            "batch_id": meta.get("batch_id"),
            "phase": meta.get("phase"),
            "depends_on": meta.get("depends_on") or [],
            "parent_job_id": meta.get("parent_job_id"),
            "root_job_id": root_job_id or meta["job_id"],
            "attempt_index": 0 if attempt_index is None else attempt_index,
            "attempt_count": 1 if attempt_count is None else attempt_count,
            "assignment_reason": meta.get("assignment_reason"),
            "executor": meta.get("executor"),
            "role": meta.get("role"),
            "mode": meta.get("mode"),
            "model": meta.get("model"),
            "vendor": vendor,
            "resolved_model": resolved_model,
            "model_provider": model_provider,
            "status": meta.get("status"),
            "stage": activity["stage"],
            "activity_label": activity["activity_label"],
            "stage_progress": activity["stage_progress"],
            "orb_state": orb_state,
            "orb_status_text": orb_status_text,
            "last_activity_at": last_activity_at,
            "idle_sec": idle_sec,
            "idle_state": idle_state,
            "timeout_sec": meta.get("timeout_sec"),
            "idle_timeout_sec": meta.get("idle_timeout_sec"),
            "timeout_reason": meta.get("timeout_reason"),
            "max_consecutive_errors": meta.get("max_consecutive_errors"),
            "max_turns": meta.get("max_turns"),
            "allowed_paths": meta.get("allowed_paths") or [],
            "loop_health": loop_health,
            "loop_warning_reason": loop_warning_reason,
            "telemetry": tele,
            "verification": verification,
            "last_output_at": meta.get("last_output_at"),
            "created_at": meta.get("created_at"),
            "finished_at": finished_at,
            "elapsed_sec": elapsed,
            "exit_code": meta.get("exit_code"),
            "session_id": snapshot.get("session_id") or meta.get("session_id"),
            "original_cwd": meta.get("original_cwd"),
            "effective_cwd": meta.get("effective_cwd"),
            "use_worktree": bool(worktree),
            "worktree_branch": worktree.get("branch"),
            "worktree_status": worktree_status,
            "changed_files": changed_files,
            "changed_files_count": changed_files_count,
            "diff_stat": diff_stat,
            "current_step": snapshot["steps"][-1] if snapshot.get("steps") else None,
            "steps_total": snapshot.get("steps_total", 0),
            "steps": snapshot.get("steps", []),
            "summary_preview": _clip_text(summary_preview, 600),
            "stderr_tail": _read_tail(stderr_path, 5),
        }

    @staticmethod
    def _dashboard_batches(jobs: list[dict[str, Any]]) -> list[dict[str, Any]]:
        grouped: dict[str, list[dict[str, Any]]] = {}
        for job in jobs:
            batch_id = job.get("batch_id")
            if batch_id:
                grouped.setdefault(str(batch_id), []).append(job)

        batches: list[dict[str, Any]] = []
        for batch_id, batch_jobs in grouped.items():
            titles = Counter(
                job["task_title"] for job in batch_jobs if job.get("task_title")
            )
            phases = sorted({str(job["phase"]) for job in batch_jobs if job.get("phase")})
            created_values = [job["created_at"] for job in batch_jobs if job.get("created_at")]
            updated_values = [
                job.get("finished_at") or job.get("created_at") for job in batch_jobs
            ]
            batches.append(
                {
                    "batch_id": batch_id,
                    "title": titles.most_common(1)[0][0] if titles else batch_id,
                    "created_at": min(created_values) if created_values else None,
                    "updated_at": max((value for value in updated_values if value), default=None),
                    "running": sum(job["status"] == "running" for job in batch_jobs),
                    "completed": sum(job["status"] == "completed" for job in batch_jobs),
                    "failed": sum(job["status"] == "failed" for job in batch_jobs),
                    "job_ids": [job["job_id"] for job in batch_jobs],
                    "phases": phases,
                }
            )
        batches.sort(key=lambda batch: batch.get("created_at") or 0, reverse=True)
        return batches

    @staticmethod
    def _coerce_project_root(project_root: str | None) -> str | None:
        if project_root is None:
            return None
        raw = str(project_root).strip()
        if not raw:
            return None
        if raw == ALL_PROJECTS_ROOT:
            return ALL_PROJECTS_ROOT
        return str(Path(raw).expanduser().resolve())

    def _normalize_project_root(self, project_root: str | None) -> str | None:
        """Normalize an explicit project root, folding subdirectories/worktrees into their repo."""
        cleaned = self._coerce_project_root(project_root)
        if cleaned in (None, ALL_PROJECTS_ROOT):
            return cleaned
        root, _ = resolve_project_identity(Path(cleaned))
        return root

    @staticmethod
    def _projects_with_running_jobs(
        metas: list[dict[str, Any]],
    ) -> dict[str, list[dict[str, Any]]]:
        """Group still-running jobs by their stable project root."""
        grouped: dict[str, list[dict[str, Any]]] = {}
        for meta in metas:
            if str(meta.get("status") or "").strip().lower() != "running":
                continue
            root = JobManager._coerce_project_root(meta.get("project_root"))
            if root is None or root == ALL_PROJECTS_ROOT:
                continue
            grouped.setdefault(root, []).append(meta)
        return grouped

    @staticmethod
    def _project_activity_stamp(metas: list[dict[str, Any]]) -> float:
        stamps: list[float] = []
        for meta in metas:
            for key in ("finished_at", "created_at"):
                value = meta.get(key)
                if isinstance(value, (int, float)) and not isinstance(value, bool):
                    stamps.append(float(value))
        return max(stamps) if stamps else 0.0

    def _resolve_dashboard_project(
        self,
        project_root: str | None,
        metas: list[dict[str, Any]],
    ) -> tuple[str | None, str | None]:
        """Resolve the project scope for a dashboard request.

        With no explicit ``project_root`` (e.g. ``open_side_panel({})`` from the side
        pane ``+`` menu), prefer a project that currently has running jobs over a
        stale saved context: if the saved ``active_project_root`` still exists but has
        no live work while another project does, follow the live work. Otherwise keep
        the saved project, falling back to the most recently updated project.
        """
        normalized = self._normalize_project_root(project_root)
        if normalized == ALL_PROJECTS_ROOT:
            return ALL_PROJECTS_ROOT, ALL_PROJECTS_NAME
        if normalized is not None:
            return normalized, Path(normalized).name or normalized

        context = self.load_active_context()
        if context is not None:
            root = self._coerce_project_root(context.get("project_root"))
            context_usable = root is not None and (
                root == ALL_PROJECTS_ROOT or Path(root).exists()
            )
            if context_usable:
                if root == ALL_PROJECTS_ROOT:
                    return ALL_PROJECTS_ROOT, ALL_PROJECTS_NAME
                name = context.get("project_name") or Path(root).name or root
                running = self._projects_with_running_jobs(metas)
                if root not in running and running:
                    live_root, live_metas = max(
                        running.items(),
                        key=lambda item: (
                            len(item[1]),
                            self._project_activity_stamp(item[1]),
                        ),
                    )
                    live_name = next(
                        (
                            meta.get("project_name")
                            for meta in live_metas
                            if meta.get("project_name")
                        ),
                        None,
                    )
                    return live_root, live_name or Path(live_root).name or live_root
                return root, name

        if not metas:
            return None, None

        def activity_key(meta: dict[str, Any]) -> tuple[int, float]:
            running = 1 if meta.get("status") == "running" else 0
            stamp = meta.get("finished_at") or meta.get("created_at") or 0
            try:
                stamp = float(stamp)
            except (TypeError, ValueError):
                stamp = 0.0
            return running, stamp

        latest = max(metas, key=activity_key)
        root = self._coerce_project_root(latest.get("project_root"))
        if root is None:
            return None, None
        if root == ALL_PROJECTS_ROOT:
            return ALL_PROJECTS_ROOT, ALL_PROJECTS_NAME
        name = latest.get("project_name") or Path(root).name or root
        return root, name

    def _dashboard_projects(
        self,
        metas: list[dict[str, Any]],
        active_project: dict[str, Any],
    ) -> list[dict[str, Any]]:
        grouped: dict[str, list[dict[str, Any]]] = {}
        for meta in metas:
            root = self._coerce_project_root(meta.get("project_root"))
            if root is None or root == ALL_PROJECTS_ROOT:
                continue
            grouped.setdefault(root, []).append(meta)

        active_root = active_project.get("project_root")
        if (
            isinstance(active_root, str)
            and active_root
            and active_root != ALL_PROJECTS_ROOT
            and active_root not in grouped
        ):
            grouped[active_root] = []

        projects: list[dict[str, Any]] = []
        for root, project_metas in grouped.items():
            running = sum(meta.get("status") == "running" for meta in project_metas)
            timestamps: list[float] = []
            for meta in project_metas:
                stamp = meta.get("finished_at") or meta.get("created_at")
                if isinstance(stamp, (int, float)) and not isinstance(stamp, bool):
                    timestamps.append(float(stamp))
            if root == active_root:
                name = active_project.get("project_name")
            else:
                name = next(
                    (meta.get("project_name") for meta in project_metas if meta.get("project_name")),
                    None,
                )
            projects.append(
                {
                    "project_root": root,
                    "project_name": name or Path(root).name or root,
                    "running": running,
                    "total": len(project_metas),
                    "updated_at": max(timestamps) if timestamps else None,
                }
            )

        projects.sort(
            key=lambda project: (
                1 if project["running"] > 0 else 0,
                project.get("updated_at") or 0.0,
            ),
            reverse=True,
        )
        return projects

    @staticmethod
    def _latest_batch_id(metas: list[dict[str, Any]]) -> str | None:
        """Batch of the newest running job, else the most recently created job."""
        best_batch: str | None = None
        best_key: tuple[int, float] | None = None
        for meta in metas:
            batch = meta.get("batch_id")
            if not isinstance(batch, str) or not batch.strip():
                continue
            try:
                created = float(meta.get("created_at") or 0.0)
            except (TypeError, ValueError):
                created = 0.0
            key = (1 if meta.get("status") == "running" else 0, created)
            if best_key is None or key > best_key:
                best_key = key
                best_batch = batch
        return best_batch

    def get_dashboard_state(
        self,
        limit: int = 40,
        selected_job_id: str | None = None,
        batch_id: str | None = None,
        project_root: str | None = None,
    ) -> dict[str, Any]:
        limit = max(1, min(int(limit), 200))
        base_metas = self._load_all_metas()
        unfiltered_metas = base_metas
        resolved_root, resolved_name = self._resolve_dashboard_project(project_root, base_metas)
        active_project = {
            "project_root": resolved_root,
            "project_name": resolved_name,
        }
        if resolved_root is not None and resolved_root != ALL_PROJECTS_ROOT:
            base_metas = [
                meta
                for meta in base_metas
                if self._coerce_project_root(meta.get("project_root")) == resolved_root
            ]
        all_metas = base_metas
        batch_scope = "all" if batch_id == ALL_BATCHES else "batch"
        focus_batch_id: str | None = batch_id if batch_scope == "batch" else None
        if batch_scope == "batch":
            if not focus_batch_id and resolved_root != ALL_PROJECTS_ROOT:
                focus_batch_id = self._latest_batch_id(base_metas)
            if focus_batch_id:
                all_metas = [
                    meta for meta in base_metas if meta.get("batch_id") == focus_batch_id
                ]
        selected_meta = next(
            (meta for meta in base_metas if meta.get("job_id") == selected_job_id),
            None,
        ) if selected_job_id else None
        visible_metas = all_metas[:limit]
        if selected_meta and all(meta["job_id"] != selected_meta["job_id"] for meta in visible_metas):
            visible_metas.append(selected_meta)

        chain_info = self._job_chain_info(base_metas)

        def build_job(meta: dict[str, Any]) -> dict[str, Any]:
            info = chain_info.get(meta["job_id"]) or {
                "root_job_id": meta["job_id"],
                "attempt_index": 0,
                "attempt_count": 1,
            }
            return self._dashboard_job(meta, peers=base_metas, **info)

        jobs = [build_job(meta) for meta in visible_metas]
        all_jobs = jobs
        if len(visible_metas) != len(all_metas):
            all_jobs = [build_job(meta) for meta in all_metas]
        # The header batch selector must list every batch in the project scope, even
        # though the inline card itself only shows the focused batch.
        batch_jobs = [build_job(meta) for meta in base_metas] if focus_batch_id else all_jobs
        health_summary = telemetry.summarize_health(all_jobs)
        project_health_summary = telemetry.summarize_health(batch_jobs)
        status_counts = Counter(job["status"] for job in all_jobs)
        summary = {
            "total": len(all_jobs),
            "running": status_counts.get("running", 0),
            "completed": status_counts.get("completed", 0),
            "failed": status_counts.get("failed", 0),
            "timed_out": status_counts.get("timed_out", 0),
            "canceled": status_counts.get("canceled", 0),
            "interrupted": status_counts.get("interrupted", 0),
            "claude_count": sum(job["executor"] == "claude" for job in all_jobs),
            "codex_count": sum(job["executor"] == "codex" for job in all_jobs),
            "active_worktrees": sum(
                job["worktree_status"] == "isolated" for job in all_jobs
            ),
        }

        selected_details = None
        if selected_job_id and selected_meta is not None:
            selected_details = self.get_task_details(
                selected_job_id,
                include_diff=False,
                log_tail_lines=20,
            )
            info = chain_info.get(selected_job_id)
            if info and selected_details is not None:
                selected_details.update(info)

        focus_batch_id = focus_batch_id if batch_scope == "batch" else None
        if batch_scope == "batch" and not focus_batch_id and selected_meta:
            focus_batch_id = selected_meta.get("batch_id")
        return {
            "generated_at": time.time(),
            "active_project": active_project,
            "delegation_granularity": get_delegation_granularity(self.state_dir),
            "projects": self._dashboard_projects(unfiltered_metas, active_project),
            "focus_batch_id": focus_batch_id,
            "batch_scope": batch_scope,
            "latest_batch_id": self._latest_batch_id(base_metas),
            "focus_job_id": selected_job_id,
            "summary": summary,
            "health_summary": health_summary,
            "project_health_summary": project_health_summary,
            "batches": self._dashboard_batches(batch_jobs),
            "jobs": jobs,
            "selected_details": selected_details,
            "selected_job_detail": selected_details,
        }

    def app_job_action(
        self,
        action: str,
        job_id: str | None = None,
        include_diff: bool = True,
        cleanup: bool = False,
        diff_max_lines: int = 250,
        log_tail_lines: int = 80,
        surface: str = "inline",
        project_root: str | None = None,
        batch_id: str | None = None,
        selected_job_id: str | None = None,
        limit: int = 40,
    ) -> dict[str, Any]:
        surface = surface if surface in ("inline", "side_panel") else "inline"
        if action == "refresh":
            # The UI polls this action between tool results so both the inline card and
            # the aux-pane side panel share one refresh path (mirrors open_dashboard).
            state = self.get_dashboard_state(
                limit=limit,
                selected_job_id=selected_job_id or job_id,
                batch_id=batch_id,
                project_root=project_root,
            )
            active_project = state.get("active_project") or {}
            active_root = active_project.get("project_root")
            if project_root and active_root and active_root != ALL_PROJECTS_ROOT:
                self.save_active_context(
                    active_root,
                    active_project.get("project_name"),
                    state["focus_batch_id"],
                )
            state["surface"] = surface
            summary = {
                "action": action,
                "surface": surface,
                "active_project": active_project,
                "focus_batch_id": state["focus_batch_id"],
                "focus_job_id": state["focus_job_id"],
                "jobs": state["summary"]["total"],
                "running": state["summary"]["running"],
            }
            return {"_content": summary, "_structured": state}
        if not job_id:
            raise ValueError(f"job_id is required for action '{action}'.")
        if action == "cancel":
            result = self.manage_job("cancel", job_id)
            summary = {"action": action, "job_id": job_id, "status": result.get("status")}
        elif action == "cleanup_worktree":
            result = self.manage_job("cleanup_worktree", job_id)
            summary = {
                "action": action,
                "job_id": job_id,
                "cleaned": bool(result.get("cleaned")),
            }
        elif action == "merge_worktree":
            result = self.merge_worktree(job_id, cleanup=cleanup)
            summary = {
                "action": action,
                "job_id": job_id,
                "applied": bool(result.get("applied")),
                "cleanup": cleanup,
            }
        elif action == "get_details":
            result = self.get_task_details(
                job_id,
                include_diff=include_diff,
                diff_max_lines=diff_max_lines,
                log_tail_lines=log_tail_lines,
            )
            summary = {
                "action": action,
                "job_id": job_id,
                "status": result.get("status"),
            }
        else:
            raise ValueError(
                f"Invalid action '{action}'. Expected refresh, cancel, cleanup_worktree, "
                "merge_worktree, or get_details."
            )
        if isinstance(result, dict):
            result["surface"] = surface
        summary["surface"] = surface
        return {"_content": summary, "_structured": result}

    def get_task_details(
        self,
        job_id: str,
        include_diff: bool = False,
        diff_max_lines: int = 250,
        log_tail_lines: int = 60,
    ) -> dict[str, Any]:
        meta = self.load_meta(job_id)
        last_msg_path = Path(meta["last_msg_path"])
        stdout_path = Path(meta["stdout_path"])
        stderr_path = Path(meta["stderr_path"])

        full_msg = (
            last_msg_path.read_text(encoding="utf-8", errors="replace").strip() if last_msg_path.exists() else ""
        )
        full_msg, msg_truncated = _truncate_text(full_msg, 6000)

        analysis = telemetry.analyze_stdout(stdout_path, meta.get("executor"))
        tele = dict(analysis["telemetry"])
        loop_health, loop_warning_reason = telemetry.evaluate_loop_health(
            tele,
            status=meta.get("status"),
            timeout_reason=meta.get("timeout_reason"),
            persisted=meta.get("loop_health"),
        )
        if meta.get("loop_health") == "tripped":
            loop_warning_reason = meta.get("loop_warning_reason") or loop_warning_reason

        diff_scope = telemetry.build_diff_scope(
            [], 0, "", meta.get("allowed_paths")
        )
        if meta.get("mode") == "workspace_write" or meta.get("worktree"):
            diff_info = _safe_diff_summary(Path(meta["effective_cwd"]), include_diff=False)
            if diff_info.get("is_git_repo"):
                diff_scope = telemetry.build_diff_scope(
                    diff_info.get("changed_files", []),
                    diff_info.get("changed_files_total", 0),
                    diff_info.get("diff_stat", ""),
                    meta.get("allowed_paths"),
                )
        verification = telemetry.build_verification(
            checks=telemetry.build_checks(analysis["checks"], full_msg),
            diff_scope=diff_scope,
            review=telemetry.compute_review(meta, self._load_all_metas()),
            status=meta.get("status"),
            role=meta.get("role"),
            mode=meta.get("mode"),
            loop_health=loop_health,
        )

        details: dict[str, Any] = {
            "job_id": job_id,
            "parent_job_id": meta.get("parent_job_id"),
            "executor": meta["executor"],
            "role": meta["role"],
            "mode": meta["mode"],
            "status": meta["status"],
            "session_id": meta.get("session_id"),
            "effective_cwd": meta["effective_cwd"],
            "worktree": meta.get("worktree"),
            "telemetry": tele,
            "loop_health": loop_health,
            "loop_warning_reason": loop_warning_reason,
            "verification": verification,
            "last_message": full_msg,
            "last_message_truncated": msg_truncated,
            "stdout_tail": _read_tail(stdout_path, log_tail_lines),
            "stderr_tail": _read_tail(stderr_path, log_tail_lines),
        }
        if include_diff:
            details["git"] = _safe_diff_summary(
                Path(meta["effective_cwd"]), include_diff=True, max_lines=diff_max_lines
            )
        return details

    def merge_worktree(self, job_id: str, cleanup: bool = False) -> dict[str, Any]:
        meta = self.load_meta(job_id)
        if meta["status"] == "running":
            raise ValueError(f"Job {job_id} is still running.")
        wt = meta.get("worktree")
        if not wt:
            raise ValueError(f"Job {job_id} did not use an isolated worktree; edits are already in {meta['effective_cwd']}.")

        wt_root = Path(wt["worktree_root"])
        repo_root = Path(wt["repo_root"])
        result = git_ops.apply_worktree_to_repo(wt_root, repo_root)
        if result.get("applied") and cleanup:
            result["cleanup"] = git_ops.remove_worktree(repo_root, wt_root, wt.get("branch"))
        if result.get("applied"):
            with self._lock:
                latest = self.load_meta(job_id)
                latest["worktree_status"] = (
                    "cleaned"
                    if cleanup and result.get("cleanup", {}).get("cleaned")
                    else "merged"
                )
                self._save_meta(latest)
        return result

    def manage_job(self, action: str, job_id: str | None = None, limit: int = 20) -> dict[str, Any]:
        if action == "list":
            # Current state dir is scanned first so duplicate legacy job ids
            # never shadow the authoritative copy.
            by_id: dict[str, dict[str, Any]] = {}
            order: dict[str, float] = {}
            for p, _is_legacy in self._meta_sources():
                try:
                    m = self._reconcile_liveness(json.loads(p.read_text(encoding="utf-8")))
                except Exception:  # noqa: BLE001
                    continue
                job_id = m.get("job_id")
                if not job_id or job_id in by_id:
                    continue
                by_id[job_id] = {
                    "job_id": job_id,
                    "executor": m.get("executor"),
                    "role": m.get("role"),
                    "status": m.get("status"),
                    "effective_cwd": m.get("effective_cwd"),
                    "session_id": m.get("session_id"),
                }
                try:
                    order[job_id] = p.stat().st_mtime
                except OSError:
                    order[job_id] = 0.0
            ranked = sorted(by_id, key=lambda job_id: order[job_id], reverse=True)
            return {"jobs": [by_id[job_id] for job_id in ranked[:limit]]}

        if not job_id:
            raise ValueError(f"job_id is required for action '{action}'.")
        meta = self.load_meta(job_id)

        if action == "cancel":
            with self._lock:
                proc = self._procs.get(job_id)
                latest = self.load_meta(job_id)
                if latest["status"] == "running":
                    latest["status"] = "canceled"
                    self._save_meta(latest)
                    canceled = True
                else:
                    canceled = latest["status"] == "canceled"
            if proc is not None and proc.poll() is None:
                self._terminate_process_group(proc)
            return {"job_id": job_id, "status": "canceled" if canceled else latest["status"]}

        if action == "cleanup_worktree":
            wt = meta.get("worktree")
            if not wt:
                return {"job_id": job_id, "cleaned": False, "message": "Job has no worktree."}
            if meta["status"] == "running":
                raise ValueError("Cannot cleanup worktree while job is running; cancel it first.")
            result = git_ops.remove_worktree(
                Path(wt["repo_root"]), Path(wt["worktree_root"]), wt.get("branch")
            )
            if result.get("cleaned"):
                with self._lock:
                    latest = self.load_meta(job_id)
                    latest["worktree_status"] = "cleaned"
                    self._save_meta(latest)
            return result

        raise ValueError(f"Invalid action '{action}'. Expected 'list', 'cancel', or 'cleanup_worktree'.")
