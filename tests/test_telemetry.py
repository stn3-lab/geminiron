"""Tests for Layer 1 telemetry, loop guard, verification gates, and dual surfaces."""

from __future__ import annotations

import json
import os
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest import mock

PLUGIN_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PLUGIN_DIR / "server"))

import jobs  # noqa: E402
import server  # noqa: E402
import telemetry  # noqa: E402


def _jsonl(*events: dict) -> str:
    return "\n".join(json.dumps(event) for event in events)


CLAUDE_LIVE = (
    {
        "type": "assistant",
        "message": {
            "usage": {
                "input_tokens": 100,
                "cache_read_input_tokens": 1000,
                "cache_creation_input_tokens": 50,
                "output_tokens": 40,
            },
            "content": [{"type": "text", "text": "working"}],
        },
    },
)
CLAUDE_FINAL = (
    {
        "type": "result",
        "subtype": "success",
        "usage": {
            "input_tokens": 200,
            "cache_read_input_tokens": 8000,
            "cache_creation_input_tokens": 300,
            "output_tokens": 700,
        },
        "num_turns": 6,
        "total_cost_usd": 0.42,
        "result": "done",
    },
)


class TestTelemetryCache(unittest.TestCase):
    def setUp(self) -> None:
        telemetry.clear_cache()

    def test_stat_signature_cache_reuses_parse_and_invalidates(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "stdout.log"
            path.write_text(_jsonl(*CLAUDE_LIVE), encoding="utf-8")
            first = telemetry.analyze_stdout(path, "claude")
            with mock.patch.object(telemetry, "_parse_claude", wraps=telemetry._parse_claude) as spy:
                second = telemetry.analyze_stdout(path, "claude")
                spy.assert_not_called()
            self.assertEqual(first["telemetry"], second["telemetry"])

            time.sleep(0.01)
            path.write_text(_jsonl(*CLAUDE_LIVE, *CLAUDE_FINAL), encoding="utf-8")
            third = telemetry.analyze_stdout(path, "claude")
            self.assertNotEqual(first["telemetry"], third["telemetry"])


class TestClaudeTelemetry(unittest.TestCase):
    def setUp(self) -> None:
        telemetry.clear_cache()

    def _telemetry(self, text: str) -> dict:
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "stdout.log"
            path.write_text(text, encoding="utf-8")
            return telemetry.read_telemetry(path, "claude")

    def test_live_usage_sums_and_normalizes_input(self) -> None:
        tele = self._telemetry(
            _jsonl(
                *CLAUDE_LIVE,
                {
                    "type": "assistant",
                    "message": {
                        "usage": {
                            "input_tokens": 50,
                            "cache_read_input_tokens": 500,
                            "cache_creation_input_tokens": 25,
                            "output_tokens": 10,
                        },
                        "content": [],
                    },
                },
            )
        )
        # max(0, 100 - 1000) == 0; total prompt input includes cache reads/writes.
        self.assertEqual(tele["input_tokens"], 150 + 1500 + 75)
        self.assertEqual(tele["cached_input_tokens"], 1500)
        self.assertEqual(tele["cache_creation_tokens"], 75)
        self.assertEqual(tele["output_tokens"], 50)
        self.assertEqual(tele["net_new_input_tokens"], 225)
        self.assertEqual(tele["total_tokens"], tele["input_tokens"] + 50)
        self.assertAlmostEqual(tele["cache_hit_rate"], round(1500 / 1725, 4))
        self.assertEqual(tele["turns"], 2)
        self.assertIsNone(tele["cost_usd"])
        self.assertTrue(tele["has_data"])

    def test_final_result_preferred_over_live(self) -> None:
        tele = self._telemetry(_jsonl(*CLAUDE_LIVE, *CLAUDE_FINAL))
        self.assertEqual(tele["input_tokens"], 200 + 8000 + 300)
        self.assertEqual(tele["cached_input_tokens"], 8000)
        self.assertEqual(tele["cache_creation_tokens"], 300)
        self.assertEqual(tele["output_tokens"], 700)
        self.assertEqual(tele["turns"], 6)
        self.assertEqual(tele["cost_usd"], 0.42)
        self.assertEqual(tele["net_new_input_tokens"], 8500 - 8000)
        self.assertAlmostEqual(tele["cache_hit_rate"], round(8000 / 8500, 4))

    def test_cache_hit_rate_none_without_input(self) -> None:
        tele = self._telemetry("")
        self.assertFalse(tele["has_data"])
        self.assertIsNone(tele["cache_hit_rate"])
        self.assertEqual(tele, telemetry.empty_telemetry())

    def test_tool_errors_count_and_consecutive_reset(self) -> None:
        text = _jsonl(
            {"type": "assistant", "message": {"content": [
                {"type": "tool_use", "id": "a", "name": "Bash", "input": {"command": "false"}},
                {"type": "tool_use", "id": "b", "name": "Bash", "input": {"command": "false"}},
                {"type": "tool_use", "id": "c", "name": "Bash", "input": {"command": "true"}},
            ]}},
            {"type": "user", "message": {"content": [
                {"type": "tool_result", "tool_use_id": "a", "content": "boom", "is_error": True},
                {"type": "tool_result", "tool_use_id": "b", "content": "boom", "is_error": True},
            ]}},
            {"type": "user", "message": {"content": [
                {"type": "tool_result", "tool_use_id": "c", "content": "ok"},
            ]}},
        )
        tele = self._telemetry(text)
        self.assertEqual(tele["tool_calls"], 3)
        self.assertEqual(tele["total_errors"], 2)
        self.assertEqual(tele["consecutive_errors"], 0)


class TestCodexTelemetry(unittest.TestCase):
    def setUp(self) -> None:
        telemetry.clear_cache()

    def test_turn_completed_usage_and_turns(self) -> None:
        text = _jsonl(
            {"type": "thread.started", "thread_id": "t1"},
            {"type": "turn.started"},
            {
                "type": "turn.completed",
                "usage": {"input_tokens": 400, "cached_input_tokens": 300, "output_tokens": 80},
            },
            {"type": "turn.started"},
            {
                "type": "turn.completed",
                "usage": {"input_tokens": 600, "cached_input_tokens": 500, "output_tokens": 120},
            },
        )
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "stdout.log"
            path.write_text(text, encoding="utf-8")
            tele = telemetry.read_telemetry(path, "codex")
        self.assertEqual(tele["input_tokens"], 1000)
        self.assertEqual(tele["cached_input_tokens"], 800)
        self.assertEqual(tele["cache_creation_tokens"], 0)
        self.assertEqual(tele["output_tokens"], 200)
        self.assertEqual(tele["net_new_input_tokens"], 200)
        self.assertEqual(tele["total_tokens"], 1200)
        self.assertAlmostEqual(tele["cache_hit_rate"], 0.8)
        self.assertEqual(tele["turns"], 2)
        self.assertIsNone(tele["cost_usd"])
        self.assertTrue(tele["has_data"])

    def test_command_exit_codes_drive_errors_and_tool_calls(self) -> None:
        text = _jsonl(
            {"type": "turn.started"},
            {"type": "item.completed", "item": {"id": "1", "type": "command_execution", "command": "false", "exit_code": 1}},
            {"type": "item.completed", "item": {"id": "2", "type": "command_execution", "command": "false", "exit_code": 2}},
            {"type": "item.completed", "item": {"id": "3", "type": "command_execution", "command": "true", "exit_code": 0}},
            {"type": "item.completed", "item": {"id": "4", "type": "mcp_tool_call", "server": "x", "tool": "y", "status": "completed"}},
        )
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "stdout.log"
            path.write_text(text, encoding="utf-8")
            tele = telemetry.read_telemetry(path, "codex")
        self.assertEqual(tele["tool_calls"], 4)
        self.assertEqual(tele["total_errors"], 2)
        self.assertEqual(tele["consecutive_errors"], 0)
        self.assertEqual(tele["turns"], 1)

    def test_error_item_trips_consecutive(self) -> None:
        text = _jsonl(
            {"type": "item.completed", "item": {"id": "1", "type": "error", "message": "bad"}},
            {"type": "item.completed", "item": {"id": "2", "type": "error", "message": "worse"}},
        )
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "stdout.log"
            path.write_text(text, encoding="utf-8")
            tele = telemetry.read_telemetry(path, "codex")
        self.assertEqual(tele["total_errors"], 2)
        self.assertEqual(tele["consecutive_errors"], 2)


class TestVerificationGate(unittest.TestCase):
    def setUp(self) -> None:
        telemetry.clear_cache()

    def test_checks_detected_from_claude_tool_results(self) -> None:
        text = _jsonl(
            {"type": "assistant", "message": {"content": [
                {"type": "tool_use", "id": "t1", "name": "Bash", "input": {"command": "/bin/zsh -lc 'python3 -m unittest discover -s tests'"}},
                {"type": "tool_use", "id": "t2", "name": "Bash", "input": {"command": "npx tsc --noEmit"}},
                {"type": "tool_use", "id": "t3", "name": "Bash", "input": {"command": "npm run build"}},
            ]}},
            {"type": "user", "message": {"content": [
                {"type": "tool_result", "tool_use_id": "t1", "content": "Ran 80 tests in 1.2s\nOK"},
                {"type": "tool_result", "tool_use_id": "t2", "content": ""},
                {"type": "tool_result", "tool_use_id": "t3", "content": "error: build failed", "is_error": True},
            ]}},
        )
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "stdout.log"
            path.write_text(text, encoding="utf-8")
            detected = telemetry.read_checks(path, "claude")
        self.assertEqual(detected["tests"]["status"], "passed")
        self.assertEqual(detected["typecheck"]["status"], "passed")
        self.assertEqual(detected["build"]["status"], "failed")
        checks = {c["name"]: c for c in telemetry.build_checks(detected, "")}
        self.assertEqual(checks["tests"]["detail"], "80 tests passed")
        self.assertEqual(checks["build"]["status"], "failed")

    def test_no_detection_stays_unknown(self) -> None:
        checks = {c["name"]: c for c in telemetry.build_checks({}, "")}
        self.assertEqual(checks["tests"]["status"], "unknown")
        self.assertEqual(checks["typecheck"]["status"], "unknown")
        self.assertEqual(checks["build"]["status"], "unknown")
        self.assertNotIn("lint", checks)

    def test_verification_json_block_overrides(self) -> None:
        summary = (
            "Work complete.\n"
            'VERIFICATION_JSON: {"tests": "passed", "typecheck": {"status": "warning", "detail": "3 anys"}, '
            '"build": "skipped"}\n'
        )
        checks = {c["name"]: c for c in telemetry.build_checks({}, summary)}
        self.assertEqual(checks["tests"]["status"], "passed")
        self.assertEqual(checks["typecheck"]["status"], "warning")
        self.assertEqual(checks["typecheck"]["detail"], "3 anys")
        self.assertEqual(checks["build"]["status"], "unknown")

    def test_diff_scope_outside_allowed_paths(self) -> None:
        scope = telemetry.build_diff_scope(
            [" M server/jobs.py", '?? ui/src/main.ts', " M README.md"],
            3,
            " 3 files changed, 12 insertions(+), 4 deletions(-)",
            ["server", "tests"],
        )
        self.assertEqual(scope["files_changed"], 3)
        self.assertEqual(scope["insertions"], 12)
        self.assertEqual(scope["deletions"], 4)
        self.assertEqual(scope["outside_allowed_paths"], ["ui/src/main.ts", "README.md"])
        check = telemetry.build_verification(
            checks=[], diff_scope=scope, review=None, status="completed",
            role="implementer", mode="workspace_write",
        )["checks"][-1]
        self.assertEqual(check["name"], "diff_scope")
        self.assertEqual(check["status"], "warning")

    def test_gate_status_flow(self) -> None:
        diff_ok = {"files_changed": 1, "insertions": 1, "deletions": 0, "outside_allowed_paths": []}
        passed_check = [{"name": "tests", "label": "单测", "status": "passed", "detail": "1 tests passed"}]

        self.assertEqual(
            telemetry.compute_gate_status(
                status="running", checks=[], diff_scope=diff_ok, review=None,
                loop_health="ok", role="implementer", mode="workspace_write",
            ),
            "pending",
        )
        self.assertEqual(
            telemetry.compute_gate_status(
                status="completed", checks=passed_check, diff_scope=diff_ok, review=None,
                loop_health="ok", role="implementer", mode="workspace_write",
            ),
            "passed",
        )
        failed_check = [{"name": "tests", "label": "单测", "status": "failed", "detail": "x"}]
        self.assertEqual(
            telemetry.compute_gate_status(
                status="completed", checks=failed_check, diff_scope=diff_ok, review=None,
                loop_health="ok", role="implementer", mode="workspace_write",
            ),
            "failed",
        )
        self.assertEqual(
            telemetry.compute_gate_status(
                status="completed", checks=passed_check, diff_scope=diff_ok, review=None,
                loop_health="warning", role="implementer", mode="workspace_write",
            ),
            "warning",
        )
        self.assertEqual(
            telemetry.compute_gate_status(
                status="completed", checks=[], diff_scope=diff_ok, review=None,
                loop_health="ok", role="implementer", mode="workspace_write",
            ),
            "unverified",
        )
        self.assertEqual(
            telemetry.compute_gate_status(
                status="completed", checks=[], diff_scope=diff_ok, review=None,
                loop_health="ok", role="explorer", mode="read_only",
            ),
            "passed",
        )
        self.assertEqual(
            telemetry.compute_gate_status(
                status="completed", checks=passed_check, diff_scope=diff_ok,
                review={"status": "changes_requested"}, loop_health="ok",
                role="implementer", mode="workspace_write",
            ),
            "failed",
        )

    def test_completed_without_detected_checks_is_unverified(self) -> None:
        # A legacy or doc/config edit that ran no test/build command must be
        # neutral "unverified", never a scary warning.
        diff_ok = {"files_changed": 1, "insertions": 1, "deletions": 0, "outside_allowed_paths": []}
        checks = [
            {"name": "tests", "label": "单测", "status": "unknown", "detail": ""},
            {"name": "typecheck", "label": "类型检查", "status": "unknown", "detail": ""},
            {"name": "build", "label": "构建", "status": "unknown", "detail": ""},
            {"name": "diff_scope", "label": "改动范围", "status": "passed", "detail": "1 files"},
        ]
        self.assertEqual(
            telemetry.compute_gate_status(
                status="completed", checks=checks, diff_scope=diff_ok, review=None,
                loop_health="ok", role="implementer", mode="workspace_write",
            ),
            "unverified",
        )

    def test_warning_check_escalates_gate_to_warning(self) -> None:
        diff_ok = {"files_changed": 1, "insertions": 1, "deletions": 0, "outside_allowed_paths": []}
        checks = [{"name": "typecheck", "label": "类型检查", "status": "warning", "detail": "3 anys"}]
        self.assertEqual(
            telemetry.compute_gate_status(
                status="completed", checks=checks, diff_scope=diff_ok, review=None,
                loop_health="ok", role="implementer", mode="workspace_write",
            ),
            "warning",
        )


class TestLoopHealth(unittest.TestCase):
    def test_warning_thresholds_while_active(self) -> None:
        health, reason = telemetry.evaluate_loop_health(
            {"consecutive_errors": 5}, status="running"
        )
        self.assertEqual(health, "warning")
        self.assertIn("连续", reason)
        self.assertEqual(
            telemetry.evaluate_loop_health({"turns": 60}, status="running")[0], "warning"
        )
        self.assertEqual(
            telemetry.evaluate_loop_health({"total_tokens": 15_000_000}, status="running")[0],
            "warning",
        )
        # Unknown/None status is treated as active (conservative).
        self.assertEqual(telemetry.evaluate_loop_health({"turns": 60})[0], "warning")
        self.assertEqual(telemetry.evaluate_loop_health({"turns": 10})[0], "ok")

    def test_completed_high_volume_job_stays_ok(self) -> None:
        health, reason = telemetry.evaluate_loop_health(
            {"turns": 120, "total_tokens": 20_000_000, "consecutive_errors": 9},
            status="completed",
            timeout_reason="idle",
        )
        self.assertEqual(health, "ok")
        self.assertIsNone(reason)

    def test_terminal_non_completed_only_warns_on_error_streak(self) -> None:
        # High turns alone must not flag a finished (failed) job.
        self.assertEqual(
            telemetry.evaluate_loop_health({"turns": 200, "total_tokens": 30_000_000}, status="failed")[0],
            "ok",
        )
        health, reason = telemetry.evaluate_loop_health(
            {"consecutive_errors": 5, "turns": 100}, status="failed"
        )
        self.assertEqual(health, "warning")
        self.assertIn("连续", reason)

    def test_warning_reason_is_natural_chinese(self) -> None:
        _, reason = telemetry.evaluate_loop_health({"turns": 70}, status="running")
        self.assertNotIn("loop_warning", reason)
        self.assertNotIn("[loop warning]", reason)
        self.assertIn("轮次", reason)

    def test_tripped_from_timeout_reason(self) -> None:
        health, reason = telemetry.evaluate_loop_health({}, timeout_reason="loop_guard")
        self.assertEqual(health, "tripped")
        self.assertIn("循环熔断", reason)


class TestLoopGuardIntegration(unittest.TestCase):
    def test_normalizers_clamp(self) -> None:
        self.assertEqual(jobs._normalize_max_consecutive_errors(None), 12)
        self.assertEqual(jobs._normalize_max_consecutive_errors(-5), 0)
        self.assertEqual(jobs._normalize_max_consecutive_errors(500), 100)
        self.assertEqual(jobs._normalize_max_turns(None), 0)
        self.assertEqual(jobs._normalize_max_turns(-1), 0)
        self.assertEqual(jobs._normalize_max_turns(5000), 1000)
        self.assertEqual(jobs._normalize_allowed_paths(["./server/", "tests", "server"]), ["server", "tests"])

    def test_orb_mapping_for_loop_health(self) -> None:
        self.assertEqual(jobs._orb_state("running", loop_health="warning"), "slow_warn")
        self.assertEqual(jobs._orb_state("running", loop_health="tripped"), "failed")
        self.assertEqual(jobs._orb_status_text("slow_warn", loop_health="warning"), "循环预警")
        self.assertEqual(jobs._orb_status_text("failed", loop_health="tripped"), "循环熔断")

    def test_circuit_breaker_terminates_job(self) -> None:
        telemetry.clear_cache()
        with tempfile.TemporaryDirectory() as state_tmp, tempfile.TemporaryDirectory() as proj_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            # Emit increasing error streaks quickly, then keep sleeping.
            script = (
                "import json,sys,time\n"
                "for i in range(8):\n"
                "    print(json.dumps({'type':'item.completed','item':{'id':str(i),"
                "'type':'command_execution','command':'false','exit_code':1}}), flush=True)\n"
                "    time.sleep(0.05)\n"
                "time.sleep(30)\n"
            )
            cmd = [sys.executable, "-c", script]
            with (
                mock.patch("jobs.build_cli_command", return_value=(cmd, None)),
                mock.patch("jobs.LOOP_CHECK_INTERVAL_SEC", 0.05),
                mock.patch("jobs.IDLE_POLL_INTERVAL_SEC", 0.02),
            ):
                job = mgr.dispatch_task(
                    executor="codex",
                    prompt="spin",
                    cwd=proj_tmp,
                    max_consecutive_errors=3,
                    max_turns=0,
                    timeout_sec=60,
                    idle_timeout_sec=0,
                )
                polled = mgr.wait_or_poll([job["job_id"]], wait_seconds=15)
            meta = mgr.load_meta(job["job_id"])
            self.assertEqual(meta["status"], "failed")
            self.assertEqual(meta["timeout_reason"], "loop_guard")
            self.assertEqual(meta["loop_health"], "tripped")
            self.assertIn("循环熔断", meta["loop_warning_reason"])
            self.assertEqual(polled[0]["status"], "failed")

            dashboard_job = mgr._dashboard_job(meta)
            self.assertEqual(dashboard_job["loop_health"], "tripped")
            self.assertEqual(dashboard_job["orb_state"], "failed")
            self.assertEqual(dashboard_job["orb_status_text"], "循环熔断")
            self.assertEqual(dashboard_job["verification"]["gate_status"], "failed")

    def test_max_turns_guard(self) -> None:
        telemetry.clear_cache()
        with tempfile.TemporaryDirectory() as state_tmp, tempfile.TemporaryDirectory() as proj_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            script = (
                "import json,sys,time\n"
                "for i in range(6):\n"
                "    print(json.dumps({'type':'turn.completed','usage':{'input_tokens':10,"
                "'cached_input_tokens':0,'output_tokens':5}}), flush=True)\n"
                "    time.sleep(0.05)\n"
                "time.sleep(30)\n"
            )
            with (
                mock.patch("jobs.build_cli_command", return_value=([sys.executable, "-c", script], None)),
                mock.patch("jobs.LOOP_CHECK_INTERVAL_SEC", 0.05),
                mock.patch("jobs.IDLE_POLL_INTERVAL_SEC", 0.02),
            ):
                job = mgr.dispatch_task(
                    executor="codex",
                    prompt="spin turns",
                    cwd=proj_tmp,
                    max_consecutive_errors=0,
                    max_turns=2,
                    timeout_sec=60,
                    idle_timeout_sec=0,
                )
                mgr.wait_or_poll([job["job_id"]], wait_seconds=15)
            meta = mgr.load_meta(job["job_id"])
            self.assertEqual(meta["timeout_reason"], "loop_guard")
            self.assertIn("turns=", meta["loop_warning_reason"])

    def test_dispatch_persists_limits_and_resume_inherits(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp, tempfile.TemporaryDirectory() as proj_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            cmd = [sys.executable, "-c", "pass"]
            with mock.patch("jobs.build_cli_command", return_value=(cmd, None)):
                first = mgr.dispatch_task(
                    executor="codex",
                    prompt="x",
                    cwd=proj_tmp,
                    role="explorer",
                    max_consecutive_errors=7,
                    max_turns=30,
                    allowed_paths=["server"],
                )
            mgr.wait_or_poll([first["job_id"]], wait_seconds=5)
            meta = mgr.load_meta(first["job_id"])
            self.assertEqual(meta["max_consecutive_errors"], 7)
            self.assertEqual(meta["max_turns"], 30)
            self.assertEqual(meta["allowed_paths"], ["server"])
            meta["session_id"] = "sess"
            mgr._save_meta(meta)
            with mock.patch("jobs.build_cli_command", return_value=(cmd, None)):
                second = mgr.resume_task(first["job_id"], "continue")
            resumed = mgr.load_meta(second["job_id"])
            self.assertEqual(resumed["max_consecutive_errors"], 7)
            self.assertEqual(resumed["max_turns"], 30)
            self.assertEqual(resumed["allowed_paths"], ["server"])
            mgr.wait_or_poll([second["job_id"]], wait_seconds=5)


def _write_job_with_meta(mgr: jobs.JobManager, meta: dict, stdout: str = "", summary: str = "") -> None:
    job_dir = mgr.jobs_dir / meta["job_id"]
    job_dir.mkdir(parents=True, exist_ok=True)
    stdout_path = job_dir / "stdout.log"
    stdout_path.write_text(stdout, encoding="utf-8")
    last_msg_path = job_dir / "last_message.md"
    last_msg_path.write_text(summary, encoding="utf-8")
    meta.setdefault("executor", "codex")
    meta.setdefault("role", "implementer")
    meta.setdefault("mode", "workspace_write")
    meta.setdefault("status", "completed")
    meta.setdefault("created_at", time.time())
    meta.setdefault("finished_at", time.time())
    meta.setdefault("exit_code", 0)
    meta.setdefault("session_id", None)
    meta.setdefault("effective_cwd", str(mgr.state_dir))
    meta.setdefault("stdout_path", str(stdout_path))
    meta.setdefault("stderr_path", str(job_dir / "stderr.log"))
    meta.setdefault("last_msg_path", str(last_msg_path))
    mgr._save_meta(meta)


class TestCrossReview(unittest.TestCase):
    def setUp(self) -> None:
        telemetry.clear_cache()

    def test_reviewer_linkage_and_cross_engine(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            _write_job_with_meta(
                mgr,
                {
                    "job_id": "impl-1",
                    "executor": "claude",
                    "role": "implementer",
                    "batch_id": "b1",
                    "created_at": time.time() - 20,
                },
            )
            _write_job_with_meta(
                mgr,
                {
                    "job_id": "rev-1",
                    "executor": "codex",
                    "role": "reviewer",
                    "mode": "read_only",
                    "batch_id": "b1",
                    "depends_on": ["impl-1"],
                    "created_at": time.time(),
                },
                summary="Reviewed the diff. No blocking issues; one nit about naming.",
            )
            state = mgr.get_dashboard_state(batch_id="b1")
            impl = next(job for job in state["jobs"] if job["job_id"] == "impl-1")
            review = impl["verification"]["review"]
            self.assertEqual(review["status"], "approved")
            self.assertTrue(review["cross_reviewed"])
            self.assertEqual(review["reviewer_job_id"], "rev-1")
            self.assertEqual(review["reviewer_executor"], "codex")

    def test_running_reviewer_is_pending(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            _write_job_with_meta(
                mgr,
                {"job_id": "impl-2", "executor": "claude", "batch_id": "b2"},
            )
            _write_job_with_meta(
                mgr,
                {
                    "job_id": "rev-2",
                    "executor": "codex",
                    "role": "reviewer",
                    "mode": "read_only",
                    "batch_id": "b2",
                    "depends_on": ["impl-2"],
                    "status": "running",
                    "finished_at": None,
                    "exit_code": None,
                },
            )
            state = mgr.get_dashboard_state(batch_id="b2")
            impl = next(job for job in state["jobs"] if job["job_id"] == "impl-2")
            self.assertEqual(impl["verification"]["review"]["status"], "pending")
            self.assertEqual(impl["verification"]["gate_status"], "pending")

    def test_failed_reviewer_requests_changes(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            _write_job_with_meta(
                mgr,
                {"job_id": "impl-3", "executor": "claude", "batch_id": "b3"},
            )
            _write_job_with_meta(
                mgr,
                {
                    "job_id": "rev-3",
                    "executor": "codex",
                    "role": "reviewer",
                    "mode": "read_only",
                    "batch_id": "b3",
                    "depends_on": ["impl-3"],
                    "status": "failed",
                    "exit_code": 1,
                },
            )
            state = mgr.get_dashboard_state(batch_id="b3")
            impl = next(job for job in state["jobs"] if job["job_id"] == "impl-3")
            self.assertEqual(impl["verification"]["review"]["status"], "changes_requested")
            self.assertEqual(impl["verification"]["gate_status"], "failed")

    def test_blocking_summary_requests_changes(self) -> None:
        review = telemetry.compute_review(
            {"job_id": "impl", "executor": "claude", "batch_id": "b"},
            [
                {
                    "job_id": "rev",
                    "executor": "codex",
                    "role": "reviewer",
                    "batch_id": "b",
                    "depends_on": ["impl"],
                    "status": "completed",
                }
            ],
        )
        self.assertEqual(review["status"], "approved")


class TestHealthSummaryRollup(unittest.TestCase):
    def setUp(self) -> None:
        telemetry.clear_cache()

    def test_rollup_totals_and_hotspot(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            _write_job_with_meta(
                mgr,
                {"job_id": "j-ok", "executor": "claude", "batch_id": "h1", "role": "explorer", "mode": "read_only"},
                stdout=_jsonl(
                    {"type": "assistant", "message": {"usage": {
                        "input_tokens": 100, "cache_read_input_tokens": 900,
                        "cache_creation_input_tokens": 0, "output_tokens": 50,
                    }, "content": []}},
                    {"type": "result", "usage": {
                        "input_tokens": 100, "cache_read_input_tokens": 900,
                        "cache_creation_input_tokens": 0, "output_tokens": 50,
                    }, "num_turns": 4, "total_cost_usd": 0.1},
                ),
            )
            _write_job_with_meta(
                mgr,
                {
                    "job_id": "j-bad",
                    "executor": "codex",
                    "batch_id": "h1",
                    "status": "failed",
                    "exit_code": 1,
                    "timeout_reason": "loop_guard",
                    "loop_health": "tripped",
                    "loop_warning_reason": "循环熔断",
                },
                stdout=_jsonl(
                    {"type": "turn.completed", "usage": {
                        "input_tokens": 5000, "cached_input_tokens": 4500, "output_tokens": 300,
                    }},
                ),
            )
            state = mgr.get_dashboard_state(batch_id="h1")
            health = state["health_summary"]
            self.assertEqual(health["total_jobs"], 2)
            self.assertEqual(health["completed_jobs"], 1)
            self.assertEqual(health["failed_jobs"], 1)
            self.assertEqual(health["loop_tripped_jobs"], 1)
            self.assertEqual(health["input_tokens"], 1000 + 5000)
            self.assertEqual(health["cached_input_tokens"], 900 + 4500)
            self.assertEqual(health["output_tokens"], 50 + 300)
            self.assertEqual(health["total_turns"], 5)
            self.assertEqual(health["total_errors"], 0)
            self.assertAlmostEqual(health["cache_hit_rate"], round(5400 / 6000, 4))
            self.assertEqual(health["cost_usd"], 0.1)
            self.assertEqual(health["hotspot_job_id"], "j-bad")
            self.assertEqual(health["hotspot_reason"], "loop_guard")
            self.assertEqual(state["project_health_summary"]["total_jobs"], 2)

    def test_every_job_exposes_telemetry_loop_and_verification(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            _write_job_with_meta(mgr, {"job_id": "j-one", "batch_id": "h2"})
            state = mgr.get_dashboard_state(batch_id="h2", selected_job_id="j-one")
            job = state["jobs"][0]
            for key in ("telemetry", "loop_health", "loop_warning_reason", "verification"):
                self.assertIn(key, job)
            for key in ("telemetry", "loop_health", "loop_warning_reason", "verification"):
                self.assertIn(key, state["selected_details"])
            details = mgr.get_task_details("j-one")
            for key in ("telemetry", "loop_health", "loop_warning_reason", "verification"):
                self.assertIn(key, details)

    def test_completed_high_turn_job_is_not_flagged(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            turns = [
                {"type": "turn.completed", "usage": {
                    "input_tokens": 1000, "cached_input_tokens": 0, "output_tokens": 500,
                }}
                for _ in range(60)
            ]
            _write_job_with_meta(
                mgr,
                {
                    "job_id": "j-big",
                    "batch_id": "h-big",
                    "status": "completed",
                    # A stale persisted warning must be recomputed away.
                    "loop_health": "warning",
                    "loop_warning_reason": "轮次偏多（60 轮）",
                },
                stdout=_jsonl(*turns),
            )
            state = mgr.get_dashboard_state(batch_id="h-big")
            job = next(item for item in state["jobs"] if item["job_id"] == "j-big")
            self.assertEqual(job["telemetry"]["turns"], 60)
            self.assertEqual(job["loop_health"], "ok")
            self.assertIsNone(job["loop_warning_reason"])
            self.assertEqual(job["verification"]["gate_status"], "unverified")
            self.assertEqual(state["health_summary"]["warning_jobs"], 0)
            self.assertEqual(state["health_summary"]["gate_unverified_jobs"], 1)
            self.assertIsNone(state["health_summary"]["hotspot_job_id"])
            self.assertIsNone(state["health_summary"]["hotspot_reason"])

    def test_summarize_counts_unverified_and_verified_total(self) -> None:
        payload = [
            {"job_id": "u", "status": "completed", "loop_health": "ok",
             "verification": {"gate_status": "unverified"}, "telemetry": {}},
            {"job_id": "p", "status": "completed", "loop_health": "ok",
             "verification": {"gate_status": "passed"}, "telemetry": {}},
            {"job_id": "r", "status": "running", "loop_health": "ok",
             "verification": {"gate_status": "pending"}, "telemetry": {}},
            {"job_id": "f", "status": "failed", "loop_health": "ok",
             "verification": {"gate_status": "failed"}, "telemetry": {}},
            {"job_id": "w", "status": "completed", "loop_health": "ok",
             "verification": {"gate_status": "warning"}, "telemetry": {}},
        ]
        summary = telemetry.summarize_health(payload)
        self.assertEqual(summary["gate_unverified_jobs"], 1)
        self.assertEqual(summary["gate_passed_jobs"], 1)
        self.assertEqual(summary["gate_warning_jobs"], 1)
        self.assertEqual(summary["gate_failed_jobs"], 1)
        self.assertEqual(summary["gate_verified_total"], 3)

    def test_clean_completed_job_is_not_a_hotspot(self) -> None:
        payload = [
            {"job_id": "clean", "status": "completed", "loop_health": "ok",
             "idle_state": None, "verification": {"gate_status": "unverified"},
             "telemetry": {"turns": 80, "total_tokens": 16_000_000}},
        ]
        summary = telemetry.summarize_health(payload)
        self.assertIsNone(summary["hotspot_job_id"])
        self.assertIsNone(summary["hotspot_reason"])


class TestDualSurfaceTools(unittest.TestCase):
    def test_open_side_panel_with_empty_args(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp, tempfile.TemporaryDirectory() as proj_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            srv = server.MCPServer(mgr)
            _write_job_with_meta(mgr, {"job_id": "s-1", "batch_id": "s"})
            resp = srv.handle_request(
                {
                    "jsonrpc": "2.0",
                    "id": 1,
                    "method": "tools/call",
                    "params": {"name": "open_side_panel", "arguments": {}},
                }
            )
            assert resp is not None
            self.assertFalse(resp["result"]["isError"])
            content = json.loads(resp["result"]["content"][0]["text"])
            self.assertEqual(content["surface"], "side_panel")
            self.assertEqual(content["dashboard"], server.SIDE_PANEL_URI)
            self.assertEqual(resp["result"]["structuredContent"]["surface"], "side_panel")

    def test_open_dashboard_is_inline(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            srv = server.MCPServer(jobs.JobManager(Path(tmp)))
            resp = srv.handle_request(
                {
                    "jsonrpc": "2.0",
                    "id": 1,
                    "method": "tools/call",
                    "params": {"name": "open_dashboard", "arguments": {}},
                }
            )
            assert resp is not None
            self.assertEqual(resp["result"]["structuredContent"]["surface"], "inline")
            self.assertEqual(
                json.loads(resp["result"]["content"][0]["text"])["dashboard"],
                server.DASHBOARD_URI,
            )

    def test_side_panel_resource_injects_surface_meta(self) -> None:
        with tempfile.TemporaryDirectory() as tmp, tempfile.TemporaryDirectory() as ui_tmp:
            html_path = Path(ui_tmp) / "dashboard.html"
            html_path.write_text("<html><head><title>x</title></head><body></body></html>", encoding="utf-8")
            srv = server.MCPServer(jobs.JobManager(Path(tmp)))
            with mock.patch.dict(os.environ, {"LOCAL_EXECUTORS_DASHBOARD_HTML": str(html_path)}):
                side = srv.handle_request(
                    {
                        "jsonrpc": "2.0",
                        "id": 1,
                        "method": "resources/read",
                        "params": {"uri": server.SIDE_PANEL_URI},
                    }
                )
                inline = srv.handle_request(
                    {
                        "jsonrpc": "2.0",
                        "id": 2,
                        "method": "resources/read",
                        "params": {"uri": server.DASHBOARD_URI},
                    }
                )
            assert side is not None and inline is not None
            side_text = side["result"]["contents"][0]["text"]
            inline_text = inline["result"]["contents"][0]["text"]
            self.assertIn('<head><meta name="agent-flow-surface" content="side_panel">', side_text)
            self.assertIn('<head><meta name="agent-flow-surface" content="inline">', inline_text)

            listing = srv.handle_request({"jsonrpc": "2.0", "id": 3, "method": "resources/list"})
            assert listing is not None
            uris = {r["uri"] for r in listing["result"]["resources"]}
            self.assertEqual(
                uris, {server.DASHBOARD_URI, server.SIDE_PANEL_URI, server.CONTEXT_MONITOR_URI}
            )

    def test_app_job_action_echoes_surface(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            srv = server.MCPServer(mgr)
            _write_job_with_meta(mgr, {"job_id": "s-2"})
            resp = srv.handle_request(
                {
                    "jsonrpc": "2.0",
                    "id": 1,
                    "method": "tools/call",
                    "params": {
                        "name": "app_job_action",
                        "arguments": {"action": "get_details", "job_id": "s-2", "surface": "side_panel"},
                    },
                }
            )
            assert resp is not None
            structured = resp["result"]["structuredContent"]
            self.assertEqual(structured["surface"], "side_panel")
            self.assertEqual(
                json.loads(resp["result"]["content"][0]["text"])["surface"], "side_panel"
            )


if __name__ == "__main__":
    unittest.main()
