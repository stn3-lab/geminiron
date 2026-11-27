#!/usr/bin/env python3
"""Silent background waiter for GeminIron executor jobs.

The waiter intentionally emits nothing until a terminal event occurs, so an
orchestrating agent can sleep without polling or spending tokens.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from datetime import datetime
from pathlib import Path
from typing import Any

TERMINAL_STATUSES = {"completed", "failed", "timed_out", "canceled", "interrupted"}
RUNNING_STATUSES = {"running", "queued", "pending", "starting", "in_progress"}
FAILURE_STATUSES = {"failed", "timed_out", "interrupted", "canceled"}
DEFAULT_EXIT_CODES = {
    "all_done": 0,
    "job_failed": 2,
    "stall_alert": 3,
    "job_finished": 0,
    "wait_timeout": 4,
}
# When a process exits, the monitor thread may still be finalizing (log parsing,
# telemetry scan) before it writes completed/failed to meta.json. During that
# window the PID is already dead while meta still says "running", so we must not
# immediately report "interrupted".
DEFAULT_DEAD_PID_GRACE_SEC = 15.0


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


def _state_roots(explicit_state_dir: str | None) -> list[Path]:
    # An explicit --state-dir is authoritative: never fall back to ambient,
    # legacy, or cache roots. This keeps callers (and tests) fully isolated.
    if explicit_state_dir:
        path = Path(explicit_state_dir).expanduser()
        if path.name == "jobs":
            path = path.parent
        return [path]
    candidates = [
        os.environ.get("PLUGIN_DATA"),
        os.environ.get("GEMINIRON_STATE_DIR"),
        os.environ.get("LOCAL_EXECUTORS_STATE_DIR"),
        str(Path.home() / ".gemini" / "antigravity" / "plugin_data" / "geminiron"),
        str(Path.home() / ".gemini" / "antigravity" / "plugin_data" / "local-executors"),
        str(Path.home() / ".cache" / "local-executors"),
    ]
    roots: list[Path] = []
    seen: set[str] = set()
    for raw in candidates:
        if not raw or "${" in raw:
            continue
        path = Path(raw).expanduser()
        for candidate in (path, path.parent if path.name == "jobs" else path):
            key = str(candidate.resolve())
            if key not in seen:
                seen.add(key)
                roots.append(candidate)
    return roots


def _locate_job(argument: str, roots: list[Path]) -> Path:
    path = Path(argument).expanduser()
    if path.is_dir() and (path / "meta.json").is_file():
        return path
    if path.is_file() and path.name == "meta.json":
        return path.parent

    job_id = path.name if path.name else argument
    for root in roots:
        for candidate in (root / "jobs" / job_id, root / job_id):
            if (candidate / "meta.json").is_file():
                return candidate
    raise FileNotFoundError(f"Could not locate meta.json for job '{argument}'.")


def _file_mtime(path: Path) -> float | None:
    try:
        return path.stat().st_mtime
    except OSError:
        return None


def _activity_at(job_dir: Path, meta: dict[str, Any], meta_path: Path) -> float:
    timestamps: list[float] = []
    for name in ("stdout.log", "stderr.log", "last_message.md"):
        stamp = _file_mtime(job_dir / name)
        if stamp is not None:
            timestamps.append(stamp)
    meta_mtime = _file_mtime(meta_path)
    if meta_mtime is not None:
        timestamps.append(meta_mtime)
    for key in ("heartbeat_at", "last_output_at", "created_at"):
        stamp = _parse_timestamp(meta.get(key))
        if stamp is not None:
            timestamps.append(stamp)
    if timestamps:
        return max(timestamps)
    created = _parse_timestamp(meta.get("created_at"))
    return created if created is not None else time.time()


def _pid_alive(meta: dict[str, Any]) -> bool | None:
    pid = meta.get("pid")
    if not isinstance(pid, int) or isinstance(pid, bool) or pid <= 0:
        return None
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    except PermissionError:
        return True
    except OSError:
        return False
    return True


def _effective_status(
    meta: dict[str, Any],
    *,
    dead_since: float | None = None,
    now: float | None = None,
    dead_pid_grace_sec: float = 0.0,
) -> str:
    status = str(meta.get("status") or "unknown").strip().lower()
    if status in RUNNING_STATUSES and _pid_alive(meta) is False:
        # Give the monitor a grace window to persist the real terminal status. If
        # ``dead_since``/``now`` are not supplied (or the grace is disabled), keep
        # the historical immediate-interrupt behaviour.
        if (
            dead_pid_grace_sec > 0
            and dead_since is not None
            and now is not None
            and now - dead_since < dead_pid_grace_sec
        ):
            return status
        return "interrupted"
    return status


def _summary_preview(job_dir: Path) -> str:
    path = job_dir / "last_message.md"
    try:
        text = path.read_text(encoding="utf-8", errors="replace").strip()
    except OSError:
        return ""
    return text[:400]


def _idle_state(status: str, idle_sec: float, warn_sec: float, stall_sec: float) -> str | None:
    if status not in RUNNING_STATUSES:
        return None
    if idle_sec >= stall_sec:
        return "stalled"
    if idle_sec >= warn_sec:
        return "warn"
    return "active"


def _snapshot(
    job_dir: Path,
    meta: dict[str, Any],
    now: float,
    warn_sec: float,
    stall_sec: float,
    *,
    status_override: str | None = None,
) -> tuple[dict[str, Any], str]:
    status = status_override if status_override is not None else _effective_status(meta)
    created = _parse_timestamp(meta.get("created_at")) or now
    finished = _parse_timestamp(meta.get("finished_at"))
    activity = _activity_at(job_dir, meta, job_dir / "meta.json")
    is_running = status in RUNNING_STATUSES
    idle_sec = round(max(0.0, now - activity), 1) if is_running else 0.0
    elapsed_sec = round(max(0.0, (finished or now) - created), 1)
    payload = {
        "job_id": meta.get("job_id") or job_dir.name,
        "task_title": meta.get("task_title"),
        "executor": meta.get("executor"),
        "role": meta.get("role"),
        "status": status,
        "exit_code": meta.get("exit_code"),
        "timeout_reason": meta.get("timeout_reason"),
        "elapsed_sec": elapsed_sec,
        "idle_sec": idle_sec,
        "idle_state": _idle_state(status, idle_sec, warn_sec, stall_sec),
        "loop_health": meta.get("loop_health"),
        "loop_warning_reason": meta.get("loop_warning_reason"),
        "summary_preview": _summary_preview(job_dir),
    }
    return payload, status


def _emit(event: str, jobs: list[dict[str, Any]], error: str | None = None) -> int:
    payload: dict[str, Any] = {"event": event, "jobs": jobs}
    if error:
        payload["error"] = error
    print(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), flush=True)
    if event == "all_done":
        return 0 if all(job.get("status") == "completed" for job in jobs) else 2
    return DEFAULT_EXIT_CODES[event]


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Wait silently for GeminIron executor jobs.")
    parser.add_argument("jobs", nargs="+", help="Job directory paths or bare job IDs.")
    parser.add_argument("--state-dir", help="Explicit GeminIron state directory.")
    parser.add_argument("--poll-sec", type=float, default=2.0)
    parser.add_argument(
        "--dead-pid-grace-sec",
        type=float,
        default=DEFAULT_DEAD_PID_GRACE_SEC,
        help=(
            "Seconds to keep reporting a running job after its PID disappears while "
            "the monitor finalizes (default 15)."
        ),
    )
    parser.add_argument("--warn-idle-sec", type=float, default=240.0)
    parser.add_argument("--stall-idle-sec", type=float, default=1200.0)
    parser.add_argument("--max-wait-sec", type=float, default=14400.0)
    parser.add_argument("--notify-on-any-finish", action="store_true")
    parser.add_argument(
        "--wait-all",
        action="store_true",
        help="Keep waiting after an individual failure until every job is terminal or stalled.",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    roots = _state_roots(args.state_dir)
    try:
        job_dirs = [_locate_job(argument, roots) for argument in args.jobs]
    except FileNotFoundError as exc:
        return _emit("job_failed", [], str(exc))

    poll_sec = max(0.05, args.poll_sec)
    warn_sec = max(0.0, args.warn_idle_sec)
    stall_sec = max(warn_sec, args.stall_idle_sec)
    dead_pid_grace_sec = max(0.0, args.dead_pid_grace_sec)
    deadline = time.monotonic() + max(0.0, args.max_wait_sec)
    # First time each job's PID was observed dead; cleared when meta changes.
    dead_since_by_job: dict[str, float] = {}

    while True:
        now = time.time()
        snapshots: list[dict[str, Any]] = []
        statuses: list[str] = []
        for job_dir in job_dirs:
            try:
                meta = json.loads((job_dir / "meta.json").read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError) as exc:
                return _emit("job_failed", snapshots, f"Unable to read {job_dir / 'meta.json'}: {exc}")
            key = str(job_dir)
            raw_status = str(meta.get("status") or "unknown").strip().lower()
            if raw_status in RUNNING_STATUSES and _pid_alive(meta) is False:
                dead_since = dead_since_by_job.setdefault(key, now)
            else:
                dead_since_by_job.pop(key, None)
                dead_since = None
            effective = _effective_status(
                meta,
                dead_since=dead_since,
                now=now,
                dead_pid_grace_sec=dead_pid_grace_sec,
            )
            snapshot, status = _snapshot(
                job_dir, meta, now, warn_sec, stall_sec, status_override=effective
            )
            snapshots.append(snapshot)
            statuses.append(status)

        running = [status for status in statuses if status in RUNNING_STATUSES]
        terminal = [status for status in statuses if status not in RUNNING_STATUSES]
        if not running:
            return _emit("all_done", snapshots)

        failed = any(status in FAILURE_STATUSES for status in terminal)
        loop_tripped = any(
            snap.get("timeout_reason") == "loop_guard" or snap.get("loop_health") == "tripped"
            for snap in snapshots
        )
        if failed and (loop_tripped or not args.wait_all):
            return _emit("job_failed", snapshots)

        stalled = any(
            snap["status"] in RUNNING_STATUSES and snap["idle_sec"] >= stall_sec
            for snap in snapshots
        )
        if stalled:
            return _emit("stall_alert", snapshots)

        if args.notify_on_any_finish and terminal:
            return _emit("job_finished", snapshots)

        if time.monotonic() >= deadline:
            return _emit("wait_timeout", snapshots)
        time.sleep(poll_sec)


if __name__ == "__main__":
    sys.exit(main())
