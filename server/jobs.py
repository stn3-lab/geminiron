"""Asynchronous job orchestration for local Claude Code and Codex CLI executors."""

from __future__ import annotations

import json
import os
import signal
import subprocess
import threading
import time
import uuid
from pathlib import Path
from typing import Any

import git_ops

VALID_EXECUTORS = ("claude", "codex")
VALID_ROLES = ("explorer", "implementer", "reviewer", "tester")
VALID_MODES = ("read_only", "workspace_write")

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
        cmd = ["claude", "-p", effective_prompt, "--output-format", "json"]
        if resume_session_id:
            cmd.extend(["--resume", resume_session_id])
        if model:
            cmd.extend(["--model", model])
        if mode == "read_only":
            cmd.extend(["--permission-mode", "dontAsk", "--restricted", "--allowedTools", "Read,Glob,Grep"])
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
    session_id = None
    summary = raw
    try:
        data = json.loads(raw)
        if isinstance(data, dict):
            session_id = data.get("session_id") or data.get("sessionId")
            result_text = data.get("result")
            if isinstance(result_text, str):
                summary = result_text
            elif data.get("error"):
                summary = str(data.get("error"))
    except json.JSONDecodeError:
        # Fallback: scan lines for last JSON object if logs preceded JSON
        for line in reversed(raw.splitlines()):
            line = line.strip()
            if not line.startswith("{"):
                continue
            try:
                data = json.loads(line)
                if isinstance(data, dict):
                    session_id = data.get("session_id") or data.get("sessionId")
                    if isinstance(data.get("result"), str):
                        summary = data["result"]
                    break
            except json.JSONDecodeError:
                continue

    if summary:
        last_msg_path.write_text(summary, encoding="utf-8")
    return session_id, summary


def _scan_codex_jsonl(stdout_path: Path) -> tuple[str | None, str | None, str]:
    """Extract thread_id, last event label, and fallback assistant message from Codex JSONL."""
    if not stdout_path.exists():
        return None, None, ""
    thread_id: str | None = None
    last_event: str | None = None
    last_text = ""
    with stdout_path.open("r", encoding="utf-8", errors="replace") as fh:
        for line in fh:
            line = line.strip()
            if not line.startswith("{"):
                continue
            try:
                evt = json.loads(line)
            except json.JSONDecodeError:
                continue
            if not isinstance(evt, dict):
                continue
            evt_type = evt.get("type")
            if isinstance(evt_type, str):
                last_event = evt_type
            if evt_type == "thread.started" and isinstance(evt.get("thread_id"), str):
                thread_id = evt["thread_id"]
            item = evt.get("item")
            if isinstance(item, dict):
                item_type = item.get("type")
                if item_type:
                    last_event = f"{evt_type}:{item_type}"
                if item_type == "agent_message" and isinstance(item.get("text"), str):
                    last_text = item["text"]
    return thread_id, last_event, last_text


def _read_tail(path: Path, lines: int) -> str:
    if not path.exists():
        return ""
    content = path.read_text(encoding="utf-8", errors="replace").splitlines()
    return "\n".join(content[-lines:])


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
    ) -> dict[str, Any]:
        if executor not in VALID_EXECUTORS:
            raise ValueError(f"Invalid executor '{executor}'. Expected one of {VALID_EXECUTORS}.")
        if role not in VALID_ROLES:
            raise ValueError(f"Invalid role '{role}'. Expected one of {VALID_ROLES}.")
        resolved_mode = infer_mode(role, mode)
        timeout_sec = max(30, min(int(timeout_sec), 1800))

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
            "executor": executor,
            "role": role,
            "mode": resolved_mode,
            "original_cwd": str(base_cwd),
            "effective_cwd": str(effective_cwd),
            "worktree": worktree_info,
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

        self._spawn_worker(job_id, cmd, stdin_text, effective_cwd, stdout_path, stderr_path, last_msg_path, timeout_sec)

        resp: dict[str, Any] = {
            "job_id": job_id,
            "status": "running",
            "executor": executor,
            "role": role,
            "mode": resolved_mode,
            "effective_cwd": str(effective_cwd),
            "log_dir": str(job_dir),
        }
        if worktree_info:
            resp["worktree_root"] = worktree_info["worktree_root"]
            resp["worktree_branch"] = worktree_info["branch"]
            if worktree_info.get("source_had_uncommitted_changes"):
                resp["warning"] = (
                    "Source repo has uncommitted changes; worktree started from HEAD without those uncommitted edits."
                )
        return resp

    def _spawn_worker(
        self,
        job_id: str,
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

            with self._lock:
                meta = self.load_meta(job_id)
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

                if meta["executor"] == "claude":
                    sid, _ = _extract_claude_result(stdout_path, last_msg_path)
                    if sid:
                        meta["session_id"] = sid
                else:
                    tid, _, fallback = _scan_codex_jsonl(stdout_path)
                    if tid:
                        meta["session_id"] = tid
                    if not last_msg_path.exists() and fallback:
                        last_msg_path.write_text(fallback, encoding="utf-8")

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
                if meta["executor"] == "codex":
                    tid, last_event, _ = _scan_codex_jsonl(stdout_path)
                    if tid:
                        item["session_id"] = tid
                    if last_event:
                        item["last_event"] = last_event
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

                diff_info = git_ops.get_diff_summary(Path(meta["effective_cwd"]), include_diff=False)
                if diff_info.get("is_git_repo"):
                    item["changed_files"] = diff_info.get("changed_files", [])
                    item["diff_stat"] = diff_info.get("diff_stat", "")

            results.append(item)
        return results

    def resume_task(self, job_id: str, prompt: str, timeout_sec: int = 600) -> dict[str, Any]:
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
        )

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
            details["git"] = git_ops.get_diff_summary(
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
                meta["status"] = "canceled"
                self._save_meta(meta)
            if proc is not None and proc.poll() is None:
                self._terminate_process_group(proc)
            return {"job_id": job_id, "status": "canceled"}

        if action == "cleanup_worktree":
            wt = meta.get("worktree")
            if not wt:
                return {"job_id": job_id, "cleaned": False, "message": "Job has no worktree."}
            if meta["status"] == "running":
                raise ValueError("Cannot cleanup worktree while job is running; cancel it first.")
            return git_ops.remove_worktree(
                Path(wt["repo_root"]), Path(wt["worktree_root"]), wt.get("branch")
            )

        raise ValueError(f"Invalid action '{action}'. Expected 'list', 'cancel', or 'cleanup_worktree'.")
