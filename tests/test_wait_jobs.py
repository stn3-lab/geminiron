"""Tests for the silent background job waiter."""

from __future__ import annotations

import importlib.util
import json
import os
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path
from typing import Any
from unittest import mock

PLUGIN_DIR = Path(__file__).resolve().parent.parent
WAITER = PLUGIN_DIR / "server" / "wait_jobs.py"


def _load_waiter_module():
    spec = importlib.util.spec_from_file_location("geminiron_wait_jobs", WAITER)
    if spec is None or spec.loader is None:
        raise ImportError(f"Unable to load waiter module from {WAITER}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


waiter_module = _load_waiter_module()


def _write_job(
    state_root: Path,
    job_id: str,
    *,
    status: str,
    created_at: float,
    stdout: str = "",
    summary: str = "",
    pid: int | None = None,
    timeout_reason: str | None = None,
) -> Path:
    job_dir = state_root / "jobs" / job_id
    job_dir.mkdir(parents=True)
    (job_dir / "stdout.log").write_text(stdout, encoding="utf-8")
    (job_dir / "stderr.log").write_text("", encoding="utf-8")
    (job_dir / "last_message.md").write_text(summary, encoding="utf-8")
    meta: dict[str, Any] = {
        "job_id": job_id,
        "task_title": f"Task {job_id}",
        "executor": "codex",
        "role": "implementer",
        "status": status,
        "created_at": created_at,
        "finished_at": None,
        "exit_code": None,
        "timeout_reason": timeout_reason,
        "stdout_path": str(job_dir / "stdout.log"),
        "stderr_path": str(job_dir / "stderr.log"),
        "last_msg_path": str(job_dir / "last_message.md"),
    }
    if pid is not None:
        meta["pid"] = pid
    (job_dir / "meta.json").write_text(json.dumps(meta), encoding="utf-8")
    return job_dir


def _dead_pid() -> int:
    """Return the PID of a process that has already exited."""
    proc = subprocess.Popen([sys.executable, "-c", "pass"])
    proc.wait()
    return proc.pid


def _run_waiter(*args: str) -> subprocess.CompletedProcess[str]:
    env = os.environ.copy()
    env.pop("PLUGIN_DATA", None)
    env.pop("GEMINIRON_STATE_DIR", None)
    env.pop("LOCAL_EXECUTORS_STATE_DIR", None)
    return subprocess.run(
        [
            sys.executable,
            str(WAITER),
            *args,
            "--poll-sec",
            "0.05",
            "--max-wait-sec",
            "2",
        ],
        capture_output=True,
        text=True,
        timeout=5,
        env=env,
        check=False,
    )


class TestWaitJobs(unittest.TestCase):
    def test_default_stall_idle_is_1200_seconds(self) -> None:
        args = waiter_module.build_parser().parse_args(["job-id"])
        self.assertEqual(args.stall_idle_sec, 1200.0)

    def test_default_dead_pid_grace_is_15_seconds(self) -> None:
        args = waiter_module.build_parser().parse_args(["job-id"])
        self.assertEqual(args.dead_pid_grace_sec, 15.0)

    def test_dead_pid_grace_keeps_running_then_interrupts(self) -> None:
        meta = {"status": "running", "pid": _dead_pid()}
        self.assertFalse(waiter_module._pid_alive(meta))
        # Inside the grace window the real meta status is preserved (monitor may
        # still be finalizing before writing completed/failed).
        self.assertEqual(
            waiter_module._effective_status(
                meta, dead_since=100.0, now=110.0, dead_pid_grace_sec=15.0
            ),
            "running",
        )
        # Once the grace expires and meta still says running, report interrupted.
        self.assertEqual(
            waiter_module._effective_status(
                meta, dead_since=100.0, now=116.0, dead_pid_grace_sec=15.0
            ),
            "interrupted",
        )
        # Disabled grace (default args) preserves the legacy immediate interrupt.
        self.assertEqual(waiter_module._effective_status(meta), "interrupted")

    def test_dead_pid_grace_observes_completed_meta(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            state = Path(tmp)
            job_dir = _write_job(
                state,
                "finalizing",
                status="running",
                created_at=time.time(),
                pid=_dead_pid(),
            )
            env = os.environ.copy()
            env.pop("PLUGIN_DATA", None)
            env.pop("GEMINIRON_STATE_DIR", None)
            env.pop("LOCAL_EXECUTORS_STATE_DIR", None)
            proc = subprocess.Popen(
                [
                    sys.executable,
                    str(WAITER),
                    "finalizing",
                    "--state-dir",
                    str(state),
                    "--poll-sec",
                    "0.05",
                    "--max-wait-sec",
                    "5",
                    "--dead-pid-grace-sec",
                    "30",
                ],
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                env=env,
            )
            try:
                # Simulate the monitor thread finishing its finalization write.
                time.sleep(0.4)
                meta = json.loads((job_dir / "meta.json").read_text(encoding="utf-8"))
                meta.update({"status": "completed", "finished_at": time.time(), "exit_code": 0})
                (job_dir / "meta.json").write_text(json.dumps(meta), encoding="utf-8")
                out, err = proc.communicate(timeout=6)
            finally:
                if proc.poll() is None:
                    proc.kill()
                    proc.communicate()
            self.assertEqual(proc.returncode, 0, err)
            payload = json.loads(out)
            self.assertEqual(payload["event"], "all_done")
            self.assertEqual(payload["jobs"][0]["status"], "completed")

    def test_all_done(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            state = Path(tmp)
            now = time.time()
            _write_job(state, "done-a", status="completed", created_at=now - 5)
            _write_job(state, "done-b", status="completed", created_at=now - 3)

            result = _run_waiter("done-a", "done-b", "--state-dir", str(state))
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(len(result.stdout.strip().splitlines()), 1)
            payload = json.loads(result.stdout)
            self.assertEqual(payload["event"], "all_done")
            self.assertEqual({job["status"] for job in payload["jobs"]}, {"completed"})

    def test_job_failed_while_other_still_runs(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            state = Path(tmp)
            now = time.time()
            _write_job(state, "still-running", status="running", created_at=now, pid=os.getpid())
            _write_job(state, "failed-job", status="failed", created_at=now - 10)

            result = _run_waiter(
                "still-running",
                "failed-job",
                "--state-dir",
                str(state),
            )
            self.assertEqual(result.returncode, 2, result.stderr)
            payload = json.loads(result.stdout)
            self.assertEqual(payload["event"], "job_failed")
            self.assertEqual(
                {job["job_id"]: job["status"] for job in payload["jobs"]},
                {"still-running": "running", "failed-job": "failed"},
            )

    def test_stall_alert(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            state = Path(tmp)
            old = time.time() - 300
            job_dir = _write_job(
                state,
                "silent-runner",
                status="running",
                created_at=old,
                pid=os.getpid(),
            )
            for path in job_dir.iterdir():
                os.utime(path, (old, old))

            result = _run_waiter(
                "silent-runner",
                "--state-dir",
                str(state),
                "--warn-idle-sec",
                "30",
                "--stall-idle-sec",
                "60",
            )
            self.assertEqual(result.returncode, 3, result.stderr)
            payload = json.loads(result.stdout)
            self.assertEqual(payload["event"], "stall_alert")
            self.assertEqual(payload["jobs"][0]["idle_state"], "stalled")

    def test_state_dir_lookup_without_plugin_data(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            state = Path(tmp)
            _write_job(state, "bare-id", status="completed", created_at=time.time())

            result = _run_waiter("bare-id", "--state-dir", str(state))
            self.assertEqual(result.returncode, 0, result.stderr)
            payload = json.loads(result.stdout)
            self.assertEqual(payload["event"], "all_done")
            self.assertEqual(payload["jobs"][0]["job_id"], "bare-id")

    def test_loop_guard_failure_wakes_even_with_wait_all(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            state = Path(tmp)
            now = time.time()
            _write_job(state, "still-running", status="running", created_at=now, pid=os.getpid())
            _write_job(
                state,
                "loop-tripped",
                status="failed",
                created_at=now - 10,
                timeout_reason="loop_guard",
            )

            result = _run_waiter(
                "still-running",
                "loop-tripped",
                "--state-dir",
                str(state),
                "--wait-all",
            )
            self.assertEqual(result.returncode, 2, result.stderr)
            payload = json.loads(result.stdout)
            self.assertEqual(payload["event"], "job_failed")
            tripped = next(job for job in payload["jobs"] if job["job_id"] == "loop-tripped")
            self.assertEqual(tripped["timeout_reason"], "loop_guard")

    def test_stdout_log_is_never_leaked(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            state = Path(tmp)
            secret = "STDOUT_SECRET_SHOULD_NEVER_APPEAR"
            summary = "safe last message " * 40
            _write_job(
                state,
                "quiet-complete",
                status="completed",
                created_at=time.time(),
                stdout=f"{secret}\n{secret}\n",
                summary=summary,
            )

            result = _run_waiter("quiet-complete", "--state-dir", str(state))
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertNotIn(secret, result.stdout)
            payload = json.loads(result.stdout)
            preview = payload["jobs"][0]["summary_preview"]
            self.assertLessEqual(len(preview), 400)
            self.assertTrue(preview.startswith("safe last message"))


class TestStateRootSelection(unittest.TestCase):
    def test_explicit_state_dir_is_exclusive(self) -> None:
        roots = waiter_module._state_roots("/tmp/geminiron-explicit-state")
        self.assertEqual(roots, [Path("/tmp/geminiron-explicit-state")])

    def test_explicit_jobs_dir_is_normalized_to_root(self) -> None:
        roots = waiter_module._state_roots("/tmp/geminiron-explicit-state/jobs")
        self.assertEqual(roots, [Path("/tmp/geminiron-explicit-state")])

    def test_explicit_state_dir_does_not_include_ambient_roots(self) -> None:
        env = {
            "PLUGIN_DATA": "/tmp/plugin-data-should-be-ignored",
            "GEMINIRON_STATE_DIR": "/tmp/geminiron-env-should-be-ignored",
            "LOCAL_EXECUTORS_STATE_DIR": "/tmp/legacy-env-should-be-ignored",
        }
        with mock.patch.dict(os.environ, env):
            roots = waiter_module._state_roots("/tmp/explicit-only")
        self.assertEqual(roots, [Path("/tmp/explicit-only")])

    def test_default_mode_searches_geminiron_then_legacy(self) -> None:
        with mock.patch.dict(
            os.environ,
            {"PLUGIN_DATA": "", "GEMINIRON_STATE_DIR": "", "LOCAL_EXECUTORS_STATE_DIR": ""},
        ):
            roots = waiter_module._state_roots(None)
        raw = [str(root) for root in roots]
        geminiron = str(Path.home() / ".gemini" / "antigravity" / "plugin_data" / "geminiron")
        legacy = str(Path.home() / ".gemini" / "antigravity" / "plugin_data" / "local-executors")
        self.assertIn(geminiron, raw)
        self.assertIn(legacy, raw)
        self.assertLess(raw.index(geminiron), raw.index(legacy))

    def test_explicit_state_dir_resolves_only_that_root_at_runtime(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            explicit = Path(tmp) / "explicit"
            other = Path(tmp) / "other"
            _write_job(other, "elsewhere", status="running", created_at=time.time(), pid=os.getpid())
            result = _run_waiter("elsewhere", "--state-dir", str(explicit))
            self.assertEqual(result.returncode, 2, result.stderr)
            payload = json.loads(result.stdout)
            self.assertEqual(payload["event"], "job_failed")
            self.assertIn("Could not locate", payload.get("error", ""))


if __name__ == "__main__":
    unittest.main()
