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

PLUGIN_DIR = Path(__file__).resolve().parent.parent
WAITER = PLUGIN_DIR / "server" / "wait_jobs.py"


def _load_waiter_module():
    spec = importlib.util.spec_from_file_location("local_executors_wait_jobs", WAITER)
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


def _run_waiter(*args: str) -> subprocess.CompletedProcess[str]:
    env = os.environ.copy()
    env.pop("PLUGIN_DATA", None)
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


if __name__ == "__main__":
    unittest.main()
