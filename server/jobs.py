"""Asynchronous job orchestration for local Claude Code and Codex CLI executors."""

from __future__ import annotations

import json
import os
import signal
import subprocess
import threading
import time
import uuid
from collections import Counter
from pathlib import Path
from typing import Any

import git_ops
import stream_parser

VALID_EXECUTORS = ("claude", "codex")
VALID_ROLES = ("explorer", "implementer", "reviewer", "tester")
VALID_MODES = ("read_only", "workspace_write")
VALID_PHASES = ("explore", "plan", "execute", "review", "verify", "other")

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


def _clip_text(text: str, limit: int) -> str:
    text = text.strip()
    if len(text) <= limit:
        return text
    return text[: max(0, limit - 3)] + "..."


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
        self.jobs_dir.mkdir(parents=True, exist_ok=True)
        self.worktrees_dir.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._procs: dict[str, subprocess.Popen[bytes]] = {}
        self._done_events: dict[str, threading.Event] = {}

    def _meta_path(self, job_id: str) -> Path:
        return self.jobs_dir / job_id / "meta.json"

    def _save_meta(self, meta: dict[str, Any]) -> None:
        job_dir = self.jobs_dir / meta["job_id"]
        job_dir.mkdir(parents=True, exist_ok=True)
        tmp = job_dir / "meta.json.tmp"
        tmp.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
        tmp.replace(job_dir / "meta.json")

    def load_meta(self, job_id: str) -> dict[str, Any]:
        path = self._meta_path(job_id)
        if not path.exists():
            raise KeyError(f"Unknown job_id: {job_id}")
        return json.loads(path.read_text(encoding="utf-8"))

    def dispatch_task(
        self,
        executor: str,
        prompt: str,
        cwd: str,
        role: str = "implementer",
        mode: str | None = None,
        use_worktree: bool = False,
        timeout_sec: int = 600,
        model: str | None = None,
        parent_job_id: str | None = None,
        resume_session_id: str | None = None,
        task_title: str | None = None,
        batch_id: str | None = None,
        phase: str | None = None,
        depends_on: list[str] | None = None,
        assignment_reason: str | None = None,
    ) -> dict[str, Any]:
        if executor not in VALID_EXECUTORS:
            raise ValueError(f"Invalid executor '{executor}'. Expected one of {VALID_EXECUTORS}.")
        if role not in VALID_ROLES:
            raise ValueError(f"Invalid role '{role}'. Expected one of {VALID_ROLES}.")
        if phase is not None and phase not in VALID_PHASES:
            raise ValueError(f"Invalid phase '{phase}'. Expected one of {VALID_PHASES}.")
        resolved_mode = infer_mode(role, mode)
        timeout_sec = max(30, min(int(timeout_sec), 1800))
        normalized_depends_on = [str(item) for item in (depends_on or [])]

        base_cwd = validate_cwd(cwd)
        job_id = f"{executor}-{time.strftime('%H%M%S')}-{uuid.uuid4().hex[:6]}"
        job_dir = self.jobs_dir / job_id
        job_dir.mkdir(parents=True, exist_ok=True)

        worktree_info: dict[str, Any] | None = None
        effective_cwd = base_cwd
        if use_worktree and not resume_session_id:
            branch_name = f"local-exec/{job_id}"
            wt_root = self.worktrees_dir / job_id
            worktree_info = git_ops.create_worktree(base_cwd, wt_root, branch_name)
            effective_cwd = Path(worktree_info["effective_cwd"])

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
            "original_cwd": str(base_cwd),
            "effective_cwd": str(effective_cwd),
            "worktree": worktree_info,
            "worktree_status": "isolated" if worktree_info else "none",
            "timeout_sec": timeout_sec,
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
        )

        resp: dict[str, Any] = {
            "job_id": job_id,
            "status": "running",
            "executor": executor,
            "role": role,
            "mode": resolved_mode,
            "effective_cwd": str(effective_cwd),
            "log_dir": str(job_dir),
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
    ) -> None:
        def runner() -> None:
            out_f = stdout_path.open("wb")
            err_f = stderr_path.open("wb")
            proc: subprocess.Popen[bytes] | None = None
            timed_out = False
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
                    should_cancel = self.load_meta(job_id)["status"] == "canceled"

                if should_cancel:
                    self._terminate_process_group(proc)

                if stdin_text is not None and proc.stdin is not None:
                    try:
                        proc.stdin.write(stdin_text.encode("utf-8"))
                        proc.stdin.close()
                    except BrokenPipeError:
                        pass

                try:
                    exit_code = proc.wait(timeout=timeout_sec)
                except subprocess.TimeoutExpired:
                    timed_out = True
                    self._terminate_process_group(proc)
                    exit_code = proc.wait(timeout=5) if proc.poll() is None else (proc.returncode or -1)
            except FileNotFoundError as exc:
                err_f.write(f"Executable not found: {exc}\n".encode("utf-8"))
                exit_code = 127
            except Exception as exc:  # noqa: BLE001
                err_f.write(f"Runner error: {exc}\n".encode("utf-8"))
                exit_code = 1
            finally:
                out_f.close()
                err_f.close()

            parsed_session_id: str | None = None
            if stdout_path.exists():
                if executor == "claude":
                    parsed_session_id, _ = _extract_claude_result(stdout_path, last_msg_path)
                else:
                    parsed_session_id, _, fallback = _scan_codex_jsonl(stdout_path)
                    if not last_msg_path.exists() and fallback:
                        last_msg_path.write_text(fallback, encoding="utf-8")

            with self._lock:
                try:
                    meta = self.load_meta(job_id)
                except KeyError:
                    meta = None
                if meta is None:
                    self._procs.pop(job_id, None)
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
                    elif exit_code == 0:
                        meta["status"] = "completed"
                    else:
                        meta["status"] = "failed"

                if parsed_session_id:
                    meta["session_id"] = parsed_session_id

                self._save_meta(meta)
                self._procs.pop(job_id, None)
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
            metas = [self.load_meta(jid) for jid in job_ids]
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
            meta = self.load_meta(jid)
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
        timeout_sec: int = 600,
        task_title: str | None = None,
        batch_id: str | None = None,
        phase: str | None = None,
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
        )

    def _load_all_metas(self) -> list[dict[str, Any]]:
        metas: list[dict[str, Any]] = []
        for path in self.jobs_dir.glob("*/meta.json"):
            try:
                meta = json.loads(path.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                continue
            if isinstance(meta, dict) and meta.get("job_id"):
                metas.append(meta)
        metas.sort(key=lambda item: item.get("created_at") or 0, reverse=True)
        return metas

    def _dashboard_job(self, meta: dict[str, Any]) -> dict[str, Any]:
        stdout_path = Path(meta["stdout_path"])
        stderr_path = Path(meta["stderr_path"])
        last_msg_path = Path(meta["last_msg_path"])
        snapshot = stream_parser.parse_stdout(stdout_path, executor=meta.get("executor"))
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
        return {
            "job_id": meta["job_id"],
            "task_title": meta.get("task_title"),
            "batch_id": meta.get("batch_id"),
            "phase": meta.get("phase"),
            "depends_on": meta.get("depends_on") or [],
            "parent_job_id": meta.get("parent_job_id"),
            "assignment_reason": meta.get("assignment_reason"),
            "executor": meta.get("executor"),
            "role": meta.get("role"),
            "mode": meta.get("mode"),
            "model": meta.get("model"),
            "status": meta.get("status"),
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

    def get_dashboard_state(
        self,
        limit: int = 40,
        selected_job_id: str | None = None,
        batch_id: str | None = None,
    ) -> dict[str, Any]:
        limit = max(1, min(int(limit), 200))
        all_metas = self._load_all_metas()
        if batch_id:
            all_metas = [meta for meta in all_metas if meta.get("batch_id") == batch_id]
        selected_meta = next(
            (meta for meta in self._load_all_metas() if meta.get("job_id") == selected_job_id),
            None,
        ) if selected_job_id else None
        visible_metas = all_metas[:limit]
        if selected_meta and all(meta["job_id"] != selected_meta["job_id"] for meta in visible_metas):
            visible_metas.append(selected_meta)

        jobs = [self._dashboard_job(meta) for meta in visible_metas]
        all_jobs = jobs
        if len(visible_metas) != len(all_metas):
            all_jobs = [self._dashboard_job(meta) for meta in all_metas]
        status_counts = Counter(job["status"] for job in all_jobs)
        summary = {
            "total": len(all_jobs),
            "running": status_counts.get("running", 0),
            "completed": status_counts.get("completed", 0),
            "failed": status_counts.get("failed", 0),
            "timed_out": status_counts.get("timed_out", 0),
            "canceled": status_counts.get("canceled", 0),
            "claude_count": sum(job["executor"] == "claude" for job in all_jobs),
            "codex_count": sum(job["executor"] == "codex" for job in all_jobs),
            "active_worktrees": sum(
                job["worktree_status"] == "isolated" for job in all_jobs
            ),
        }

        selected_details = None
        if selected_job_id:
            selected_details = self.get_task_details(
                selected_job_id,
                include_diff=False,
                log_tail_lines=20,
            )

        focus_batch_id = batch_id
        if not focus_batch_id and selected_meta:
            focus_batch_id = selected_meta.get("batch_id")
        return {
            "generated_at": time.time(),
            "focus_batch_id": focus_batch_id,
            "focus_job_id": selected_job_id,
            "summary": summary,
            "batches": self._dashboard_batches(all_jobs),
            "jobs": jobs,
            "selected_details": selected_details,
        }

    def app_job_action(
        self,
        action: str,
        job_id: str,
        include_diff: bool = True,
        cleanup: bool = False,
        diff_max_lines: int = 250,
        log_tail_lines: int = 80,
    ) -> dict[str, Any]:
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
                f"Invalid action '{action}'. Expected cancel, cleanup_worktree, merge_worktree, or get_details."
            )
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
            metas: list[dict[str, Any]] = []
            for p in sorted(self.jobs_dir.glob("*/meta.json"), key=lambda x: x.stat().st_mtime, reverse=True)[:limit]:
                try:
                    m = json.loads(p.read_text(encoding="utf-8"))
                    metas.append({
                        "job_id": m["job_id"],
                        "executor": m["executor"],
                        "role": m["role"],
                        "status": m["status"],
                        "effective_cwd": m["effective_cwd"],
                        "session_id": m.get("session_id"),
                    })
                except Exception:  # noqa: BLE001
                    continue
            return {"jobs": metas}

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
