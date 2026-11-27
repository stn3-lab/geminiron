"""Unit and Git-worktree integration tests for the GeminIron MCP server."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest import mock

PLUGIN_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PLUGIN_DIR / "server"))

import git_ops  # noqa: E402
import jobs  # noqa: E402
import server  # noqa: E402
import stream_parser  # noqa: E402


def _jsonl(*events: dict) -> str:
    return "\n".join(json.dumps(event) for event in events)


def _fake_command(payload: str) -> tuple[list[str], None]:
    return [sys.executable, "-c", f"import sys; sys.stdout.write({payload!r})"], None


class TestCommandAndValidation(unittest.TestCase):
    def test_validate_cwd_blocks_protected_roots(self) -> None:
        with self.assertRaises(ValueError):
            jobs.validate_cwd("/")
        with self.assertRaises(ValueError):
            jobs.validate_cwd(str(Path.home()))

    def test_infer_mode_defaults(self) -> None:
        self.assertEqual(jobs.infer_mode("explorer", None), "read_only")
        self.assertEqual(jobs.infer_mode("reviewer", None), "read_only")
        self.assertEqual(jobs.infer_mode("implementer", None), "workspace_write")
        self.assertEqual(jobs.infer_mode("explorer", "workspace_write"), "workspace_write")

    def test_build_cli_command_claude_and_codex(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            cwd = Path(tmp)
            last_msg = cwd / "last.md"

            c_cmd, c_stdin = jobs.build_cli_command(
                executor="claude",
                prompt="-leading dash prompt",
                effective_cwd=cwd,
                mode="read_only",
                last_msg_path=last_msg,
                resume_session_id="sess-123",
                model="claude-sonnet",
            )
            self.assertIsNone(c_stdin)
            self.assertIn("stream-json", c_cmd)
            self.assertIn("--verbose", c_cmd)
            self.assertNotEqual(c_cmd[c_cmd.index("--output-format") + 1], "json")
            self.assertNotIn("--restricted", c_cmd)
            self.assertIn("--resume", c_cmd)
            self.assertIn("sess-123", c_cmd)
            self.assertIn("--model", c_cmd)
            self.assertIn("--permission-mode", c_cmd)
            self.assertIn("--tools", c_cmd)
            self.assertEqual(c_cmd[c_cmd.index("--tools") + 1], "Read,Glob,Grep")
            self.assertEqual(c_cmd[c_cmd.index("--allowedTools") + 1], "Read,Glob,Grep")
            self.assertEqual(
                c_cmd[c_cmd.index("--disallowedTools") + 1],
                "Edit,Write,MultiEdit,NotebookEdit,Bash,WebFetch,WebSearch",
            )
            self.assertTrue(any(arg.startswith("Task:\n-") for arg in c_cmd))

            cw_cmd, _ = jobs.build_cli_command(
                executor="claude",
                prompt="edit",
                effective_cwd=cwd,
                mode="workspace_write",
                last_msg_path=last_msg,
            )
            self.assertIn("acceptEdits", cw_cmd)
            self.assertIn("--allowedTools", cw_cmd)
            self.assertIn("--disallowedTools", cw_cmd)

            x_cmd, x_stdin = jobs.build_cli_command(
                executor="codex",
                prompt="fix bug",
                effective_cwd=cwd,
                mode="workspace_write",
                last_msg_path=last_msg,
                is_git=False,
            )
            self.assertEqual(x_stdin, "fix bug")
            self.assertEqual(x_cmd[:4], ["codex", "-a", "never", "exec"])
            self.assertIn("workspace-write", x_cmd)
            self.assertIn("--skip-git-repo-check", x_cmd)
            self.assertEqual(x_cmd[-1], "-")

            xr_cmd, xr_stdin = jobs.build_cli_command(
                executor="codex",
                prompt="follow up",
                effective_cwd=cwd,
                mode="workspace_write",
                last_msg_path=last_msg,
                resume_session_id="thread-999",
                is_git=True,
            )
            self.assertEqual(xr_stdin, "follow up")
            self.assertEqual(xr_cmd[:6], ["codex", "-a", "never", "exec", "resume", "thread-999"])
            self.assertNotIn("-C", xr_cmd)


class TestDelegationGranularity(unittest.TestCase):
    def _call(self, state_dir: Path, plugin_root: Path, env: dict[str, str] | None = None) -> str:
        with (
            mock.patch.object(jobs, "PLUGIN_ROOT", plugin_root),
            mock.patch.dict(os.environ, env or {}, clear=True),
        ):
            return jobs.get_delegation_granularity(state_dir)

    def test_defaults_to_balanced(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp, tempfile.TemporaryDirectory() as plugin_tmp:
            self.assertEqual(
                self._call(Path(state_tmp), Path(plugin_tmp)),
                "balanced",
            )

    def test_environment_override_wins_over_config(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp, tempfile.TemporaryDirectory() as plugin_tmp:
            (Path(state_tmp) / "config.json").write_text(
                json.dumps({"delegation_granularity": "fine"}),
                encoding="utf-8",
            )
            self.assertEqual(
                self._call(
                    Path(state_tmp),
                    Path(plugin_tmp),
                    {"GEMINIRON_GRANULARITY": "coarse"},
                ),
                "coarse",
            )

    def test_plugin_and_state_config_overrides(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp, tempfile.TemporaryDirectory() as plugin_tmp:
            (Path(plugin_tmp) / "config.json").write_text(
                json.dumps({"delegation_granularity": "coarse"}),
                encoding="utf-8",
            )
            (Path(state_tmp) / "config.json").write_text(
                json.dumps({"delegation_granularity": "fine"}),
                encoding="utf-8",
            )
            self.assertEqual(
                self._call(Path(state_tmp), Path(plugin_tmp)),
                "coarse",
            )
            (Path(plugin_tmp) / "config.json").unlink()
            self.assertEqual(
                self._call(Path(state_tmp), Path(plugin_tmp)),
                "fine",
            )

    def test_invalid_values_fall_back_to_balanced(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp, tempfile.TemporaryDirectory() as plugin_tmp:
            self.assertEqual(
                self._call(
                    Path(state_tmp),
                    Path(plugin_tmp),
                    {"GEMINIRON_GRANULARITY": "maximum"},
                ),
                "balanced",
            )
            (Path(state_tmp) / "config.json").write_text(
                json.dumps({"delegation_granularity": "unbounded"}),
                encoding="utf-8",
            )
            self.assertEqual(
                self._call(Path(state_tmp), Path(plugin_tmp)),
                "balanced",
            )

    def test_dashboard_payload_exposes_granularity(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp, tempfile.TemporaryDirectory() as plugin_tmp:
            with (
                mock.patch.object(jobs, "PLUGIN_ROOT", Path(plugin_tmp)),
                mock.patch.dict(
                    os.environ,
                    {"GEMINIRON_GRANULARITY": "fine"},
                    clear=True,
                ),
            ):
                state = jobs.JobManager(Path(state_tmp)).get_dashboard_state()
            self.assertEqual(state["delegation_granularity"], "fine")


class TestStreamParser(unittest.TestCase):
    def test_iso_timestamps_and_tool_use_target_labels(self) -> None:
        raw = _jsonl(
            {
                "type": "system",
                "subtype": "init",
                "session_id": "timed-1",
                "timestamp": "2026-11-25T05:07:10Z",
                "model": "sonnet",
            },
            {
                "type": "assistant",
                "timestamp": "2026-11-25T05:07:11.500Z",
                "message": {
                    "content": [
                        {
                            "type": "tool_use",
                            "id": "bash-1",
                            "name": "Bash",
                            "input": {"command": "/bin/zsh -lc 'pytest -q'"},
                        },
                        {"type": "tool_use", "id": "read-1", "name": "Read", "input": {"file_path": "server/jobs.py"}},
                        {"type": "tool_use", "id": "grep-1", "name": "Grep", "input": {"pattern": "dispatch_task"}},
                    ]
                },
            },
        )
        snapshot = stream_parser.parse_text(raw)
        system_step = snapshot["steps"][0]
        bash_step, read_step, grep_step = [step for step in snapshot["steps"] if step["kind"] == "tool_use"]

        self.assertEqual(system_step["timestamp"], 1795583230.0)
        self.assertEqual(bash_step["timestamp"], 1795583231.5)
        self.assertEqual(bash_step["label"], "Tool: Bash (pytest -q)")
        self.assertNotIn("/bin/zsh -lc", bash_step["label"])
        self.assertEqual(read_step["label"], "Tool: Read (server/jobs.py)")
        self.assertEqual(grep_step["label"], "Tool: Grep (dispatch_task)")

    def test_claude_stream_json_steps_and_tool_status(self) -> None:
        raw = _jsonl(
            {"type": "system", "subtype": "init", "session_id": "claude-1", "model": "sonnet"},
            {
                "type": "assistant",
                "message": {
                    "content": [
                        {"type": "thinking", "thinking": "Need to inspect files"},
                        {"type": "tool_use", "id": "tool-1", "name": "Read", "input": {"file_path": "/tmp/a.py"}},
                        {"type": "tool_use", "id": "tool-2", "name": "Bash", "input": {"command": "false"}},
                        {"type": "text", "text": "Checking now"},
                    ]
                },
            },
            {
                "type": "user",
                "message": {
                    "content": [
                        {"type": "tool_result", "tool_use_id": "tool-1", "content": "file contents"},
                        {"type": "tool_result", "tool_use_id": "tool-2", "content": "command failed", "is_error": True},
                    ]
                },
            },
            {"type": "result", "subtype": "success", "session_id": "claude-1", "result": "All done."},
        )
        snapshot = stream_parser.parse_text(raw)

        self.assertEqual(snapshot["session_id"], "claude-1")
        self.assertEqual(snapshot["last_event"], "result")
        self.assertEqual(snapshot["last_text"], "All done.")
        self.assertFalse(snapshot["is_error"])
        kinds = [step["kind"] for step in snapshot["steps"]]
        self.assertIn("thinking", kinds)
        self.assertIn("tool_use", kinds)
        self.assertIn("result", kinds)
        tools = [step for step in snapshot["steps"] if step["kind"] == "tool_use"]
        self.assertEqual(tools[0]["status"], "completed")
        self.assertEqual(tools[1]["status"], "failed")
        self.assertIn("file contents", tools[0]["detail"])
        self.assertEqual(snapshot["steps_total"], len(snapshot["steps"]))
        self.assertTrue(all(len(step["detail"]) <= 240 for step in snapshot["steps"]))

    def test_claude_error_result_and_single_json_fallback(self) -> None:
        failed = stream_parser.parse_text(
            _jsonl(
                {"type": "system", "subtype": "init", "session_id": "err-1"},
                {"type": "result", "subtype": "error_during_execution", "error": "boom", "is_error": True},
            )
        )
        self.assertTrue(failed["is_error"])
        self.assertEqual(failed["steps"][-1]["status"], "failed")

        with tempfile.TemporaryDirectory() as tmp:
            stdout = Path(tmp) / "stdout.log"
            last_msg = Path(tmp) / "last.md"
            stdout.write_text(json.dumps({"session_id": "legacy-1", "result": "Legacy JSON summary"}), encoding="utf-8")
            session_id, summary = jobs._extract_claude_result(stdout, last_msg)
            self.assertEqual(session_id, "legacy-1")
            self.assertEqual(summary, "Legacy JSON summary")
            self.assertEqual(last_msg.read_text(encoding="utf-8"), "Legacy JSON summary")

            stdout.write_text(
                _jsonl(
                    {"type": "system", "subtype": "init", "session_id": "stream-1"},
                    {"type": "result", "result": "Streamed summary", "session_id": "stream-1"},
                ),
                encoding="utf-8",
            )
            session_id, summary = jobs._extract_claude_result(stdout, last_msg)
            self.assertEqual(session_id, "stream-1")
            self.assertEqual(summary, "Streamed summary")

    def test_codex_jsonl_dedupes_items_and_unwraps_commands(self) -> None:
        raw = _jsonl(
            {"type": "thread.started", "thread_id": "thread-1"},
            {"type": "turn.started"},
            {"type": "item.started", "item": {"id": "r1", "type": "reasoning", "text": "inspecting"}},
            {"type": "item.completed", "item": {"id": "r1", "type": "reasoning", "text": "inspecting"}},
            {
                "type": "item.started",
                "item": {
                    "id": "c1",
                    "type": "command_execution",
                    "command": "/bin/zsh -lc 'pytest -q'",
                    "status": "in_progress",
                },
            },
            {
                "type": "item.completed",
                "item": {
                    "id": "c1",
                    "type": "command_execution",
                    "command": "/bin/zsh -lc 'pytest -q'",
                    "status": "completed",
                    "exit_code": 0,
                },
            },
            {"type": "item.started", "item": {"id": "f1", "type": "file_change", "changes": [{"path": "a.py", "kind": "update"}]}},
            {"type": "item.completed", "item": {"id": "f1", "type": "file_change", "changes": [{"path": "a.py", "kind": "update"}]}},
            {"type": "item.started", "item": {"id": "m1", "type": "mcp_tool_call", "server": "ctx", "tool": "search", "arguments": {"q": "x"}}},
            {"type": "item.completed", "item": {"id": "m1", "type": "mcp_tool_call", "server": "ctx", "tool": "search", "arguments": {"q": "x"}}},
            {"type": "item.completed", "item": {"id": "a1", "type": "agent_message", "text": "Finished."}},
            {"type": "turn.completed"},
        )
        snapshot = stream_parser.parse_text(raw)
        self.assertEqual(snapshot["session_id"], "thread-1")
        self.assertEqual(snapshot["last_event"], "turn.completed")
        self.assertEqual(snapshot["last_text"], "Finished.")
        self.assertFalse(snapshot["is_error"])

        kinds = [step["kind"] for step in snapshot["steps"]]
        self.assertEqual(kinds.count("reasoning"), 1)
        self.assertEqual(kinds.count("command_execution"), 1)
        self.assertEqual(kinds.count("file_change"), 1)
        self.assertEqual(kinds.count("mcp_tool_call"), 1)
        command = next(step for step in snapshot["steps"] if step["kind"] == "command_execution")
        self.assertEqual(command["status"], "completed")
        self.assertTrue(command["detail"].startswith("pytest -q"))
        self.assertNotIn("/bin/zsh -lc", command["detail"])
        self.assertEqual(snapshot["current_step"], "Turn completed")

    def test_codex_failures_and_bounded_steps(self) -> None:
        events = [{"type": "thread.started", "thread_id": "thread-err"}]
        for index in range(60):
            events.append({"type": "item.completed", "item": {"id": f"r{index}", "type": "reasoning", "text": "x" * 400}})
        events.append(
            {
                "type": "item.completed",
                "item": {
                    "id": "cmd-fail",
                    "type": "command_execution",
                    "command": "/bin/zsh -lc 'false'",
                    "status": "completed",
                    "exit_code": 1,
                },
            }
        )
        events.append({"type": "turn.failed", "error": {"message": "crashed"}})
        snapshot = stream_parser.parse_text(_jsonl(*events))
        self.assertEqual(len(snapshot["steps"]), 40)
        self.assertGreater(snapshot["steps_total"], 40)
        self.assertTrue(snapshot["is_error"])
        self.assertEqual(snapshot["steps"][-1]["status"], "failed")
        self.assertTrue(all(len(step["detail"]) <= 240 for step in snapshot["steps"]))
        failed_command = next(step for step in snapshot["steps"] if step.get("kind") == "command_execution")
        self.assertEqual(failed_command["status"], "failed")

    def test_summarize_activity_maps_stages_labels_and_progress(self) -> None:
        system_step = {"kind": "system", "label": "Session initialized", "status": "completed"}
        thinking_step = {"kind": "thinking", "label": "Thinking", "status": "completed"}
        read_step = {"kind": "tool_use", "label": "Tool: Read (server/jobs.py)", "status": "in_progress"}
        verify_step = {
            "kind": "tool_use",
            "label": "Tool: Bash (python3 -m pytest -q)",
            "detail": "pytest -q",
            "status": "in_progress",
        }
        work_step = {"kind": "file_change", "label": "File change", "detail": "update server/jobs.py"}

        self.assertEqual(
            stream_parser.summarize_activity("running", []),
            {"stage": "preparing", "activity_label": "准备环境中…", "stage_progress": 1},
        )
        self.assertEqual(
            stream_parser.summarize_activity("running", [system_step]),
            {"stage": "preparing", "activity_label": "准备环境中…", "stage_progress": 1},
        )
        self.assertEqual(
            stream_parser.summarize_activity("running", [system_step, thinking_step]),
            {"stage": "thinking", "activity_label": "梳理方案与代码…", "stage_progress": 2},
        )
        self.assertEqual(
            stream_parser.summarize_activity("running", [system_step, read_step]),
            {"stage": "thinking", "activity_label": "梳理方案与代码…", "stage_progress": 2},
        )
        self.assertEqual(
            stream_parser.summarize_activity("running", [system_step, work_step]),
            {"stage": "working", "activity_label": "编写实现中…", "stage_progress": 2},
        )
        self.assertEqual(
            stream_parser.summarize_activity("running", [system_step, verify_step]),
            {"stage": "verifying", "activity_label": "验证检查中…", "stage_progress": 3},
        )
        self.assertEqual(
            stream_parser.summarize_activity("completed", [system_step, work_step]),
            {"stage": "done", "activity_label": "已完成", "stage_progress": 4},
        )
        self.assertEqual(
            stream_parser.summarize_activity("failed", [system_step, read_step]),
            {"stage": "blocked", "activity_label": "遇到阻塞", "stage_progress": 2},
        )
        self.assertEqual(
            stream_parser.summarize_activity("timed_out", [system_step, verify_step]),
            {"stage": "blocked", "activity_label": "执行超时", "stage_progress": 3},
        )
        self.assertEqual(
            stream_parser.summarize_activity("canceled", []),
            {"stage": "blocked", "activity_label": "已取消", "stage_progress": 1},
        )
        self.assertEqual(
            stream_parser.summarize_activity("interrupted", [work_step]),
            {"stage": "blocked", "activity_label": "已中断", "stage_progress": 2},
        )


class TestModelResolutionAndOrbState(unittest.TestCase):
    def test_normalize_model_name_strips_prefix_and_suffix(self) -> None:
        self.assertEqual(
            stream_parser.normalize_model_name("auto/deepseek-v4.1-flash[1m]"),
            "deepseek-v4.1-flash",
        )
        self.assertEqual(
            stream_parser.normalize_model_name("group/claude-sonnet[1M]"),
            "claude-sonnet",
        )
        self.assertEqual(stream_parser.normalize_model_name("claude-opus-4"), "claude-opus-4")
        self.assertIsNone(stream_parser.normalize_model_name(None))
        self.assertIsNone(stream_parser.normalize_model_name("   "))

    def test_extract_model_prefers_init_and_reads_bounded_prefix(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            stdout = Path(tmp) / "stdout.log"
            stdout.write_text(
                _jsonl(
                    {"type": "system", "subtype": "init", "model": "auto/deepseek-v4.1-flash[1m]"},
                    {"type": "assistant", "message": {"model": "group/claude-x[1M]", "content": []}},
                ),
                encoding="utf-8",
            )
            self.assertEqual(
                stream_parser.extract_model(stdout, "claude"), "deepseek-v4.1-flash"
            )

            assistant_only = Path(tmp) / "assistant.log"
            assistant_only.write_text(
                _jsonl({"type": "assistant", "message": {"model": "group/gpt-5-codex[1M]"}}),
                encoding="utf-8",
            )
            self.assertEqual(stream_parser.extract_model(assistant_only, "codex"), "gpt-5-codex")

            # A model event beyond the first 64 KB is intentionally not scanned.
            late = Path(tmp) / "late.log"
            late.write_text(
                "x" * (stream_parser.MODEL_SCAN_BYTES + 10)
                + "\n"
                + json.dumps({"type": "system", "subtype": "init", "model": "late-model"}),
                encoding="utf-8",
            )
            self.assertIsNone(stream_parser.extract_model(late, "claude"))

    def test_vendor_and_model_provider(self) -> None:
        self.assertEqual(jobs._vendor("claude"), "anthropic")
        self.assertEqual(jobs._vendor("codex"), "openai")
        self.assertEqual(jobs._vendor("agy"), "google")
        self.assertEqual(jobs._vendor("gemini"), "google")
        self.assertEqual(jobs._vendor("other-cli"), "other")

        self.assertEqual(jobs._model_provider("deepseek-v4.1-flash", "anthropic"), "deepseek")
        self.assertEqual(jobs._model_provider("claude-opus-4", "anthropic"), "anthropic")
        self.assertEqual(jobs._model_provider("gpt-5-codex", "openai"), "openai")
        self.assertEqual(jobs._model_provider("o3-mini", "openai"), "openai")
        self.assertEqual(jobs._model_provider("gemini-2.5-pro", "google"), "google")
        self.assertEqual(jobs._model_provider(None, "other"), "other")

    def test_orb_state_transitions(self) -> None:
        self.assertEqual(jobs._orb_state("queued"), "queued")
        self.assertEqual(jobs._orb_state("pending"), "queued")
        self.assertEqual(jobs._orb_state("starting"), "queued")
        self.assertEqual(jobs._orb_state("running", idle_state="warn"), "slow_warn")
        self.assertEqual(jobs._orb_state("running", idle_state="stalled"), "stalled")
        self.assertEqual(jobs._orb_state("running", stage="thinking"), "thinking")
        self.assertEqual(jobs._orb_state("running", phase="explore"), "thinking")
        self.assertEqual(jobs._orb_state("running", role="explorer"), "thinking")
        self.assertEqual(jobs._orb_state("running", phase="verify"), "verifying")
        self.assertEqual(jobs._orb_state("running", role="reviewer"), "verifying")
        self.assertEqual(jobs._orb_state("running", role="tester"), "verifying")
        self.assertEqual(jobs._orb_state("running", role="implementer"), "executing")
        self.assertEqual(jobs._orb_state("completed"), "completed")
        for terminal in ("failed", "timed_out", "interrupted", "canceled"):
            self.assertEqual(jobs._orb_state(terminal), "failed")

    def test_orb_status_text(self) -> None:
        self.assertEqual(jobs._orb_status_text("queued"), "Queued")
        self.assertEqual(jobs._orb_status_text("thinking"), "Reasoning...")
        self.assertEqual(jobs._orb_status_text("thinking", stage="searching"), "Searching...")
        self.assertEqual(jobs._orb_status_text("executing"), "Editing...")
        self.assertEqual(jobs._orb_status_text("verifying"), "Verifying...")
        self.assertEqual(jobs._orb_status_text("slow_warn", idle_sec=240), "Slow · 4m")
        self.assertEqual(jobs._orb_status_text("stalled", idle_sec=960), "Stalled · 16m")
        self.assertEqual(jobs._orb_status_text("completed"), "Done")
        self.assertEqual(jobs._orb_status_text("failed", status="timed_out"), "Timed Out")
        self.assertEqual(jobs._orb_status_text("failed", status="canceled"), "Canceled")
        self.assertEqual(jobs._orb_status_text("failed", status="failed"), "Failed")

    def test_dashboard_payload_exposes_resolved_model_and_orb_state(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            job_id = "claude-model"
            job_dir = mgr.jobs_dir / job_id
            job_dir.mkdir()
            now = time.time()
            stdout_path = job_dir / "stdout.log"
            stdout_path.write_text(
                _jsonl(
                    {"type": "system", "subtype": "init", "model": "auto/deepseek-v4.1-flash[1m]"},
                    {
                        "type": "assistant",
                        "timestamp": now,
                        "message": {"content": [{"type": "thinking", "thinking": "plan"}]},
                    },
                ),
                encoding="utf-8",
            )
            meta = {
                "job_id": job_id,
                "executor": "claude",
                "role": "explorer",
                "mode": "read_only",
                "phase": "explore",
                "status": "running",
                "created_at": now - 30,
                "finished_at": None,
                "exit_code": None,
                "session_id": None,
                "effective_cwd": state_tmp,
                "stdout_path": str(stdout_path),
                "stderr_path": str(job_dir / "stderr.log"),
                "last_msg_path": str(job_dir / "last_message.md"),
            }
            mgr._save_meta(meta)
            with mock.patch("jobs.time.time", return_value=now):
                job = mgr._dashboard_job(mgr.load_meta(job_id))
            self.assertEqual(job["vendor"], "anthropic")
            self.assertEqual(job["resolved_model"], "deepseek-v4.1-flash")
            self.assertEqual(job["model_provider"], "deepseek")
            self.assertEqual(job["orb_state"], "thinking")
            self.assertIn(job["orb_status_text"], ("Searching...", "Reasoning..."))

            done_meta = mgr.load_meta(job_id)
            done_meta["status"] = "completed"
            done_meta["finished_at"] = now
            mgr._save_meta(done_meta)
            done_job = mgr._dashboard_job(mgr.load_meta(job_id))
            self.assertEqual(done_job["orb_state"], "completed")
            self.assertEqual(done_job["orb_status_text"], "Done")


class TestMCPProtocolAndAsyncJobs(unittest.TestCase):
    def test_mcp_handshake_and_tools_list(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            mgr = jobs.JobManager(Path(tmp))
            srv = server.MCPServer(mgr)

            init_resp = srv.handle_request(
                {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-03-26"}}
            )
            assert init_resp is not None
            self.assertEqual(init_resp["result"]["protocolVersion"], "2025-03-26")
            self.assertEqual(init_resp["result"]["capabilities"], {"tools": {}, "resources": {}})

            notif_resp = srv.handle_request({"jsonrpc": "2.0", "method": "notifications/initialized"})
            self.assertIsNone(notif_resp)

            list_resp = srv.handle_request({"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}})
            assert list_resp is not None
            tools_by_name = {tool["name"]: tool for tool in list_resp["result"]["tools"]}
            self.assertEqual(
                set(tools_by_name),
                {
                    "dispatch_task",
                    "wait_or_poll",
                    "resume_task",
                    "get_task_details",
                    "merge_worktree",
                    "manage_job",
                    "open_dashboard",
                    "open_side_panel",
                    "app_get_dashboard_state",
                    "app_job_action",
                    "open_context_monitor",
                    "app_context_monitor_action",
                },
            )
            self.assertEqual(
                tools_by_name["open_dashboard"]["_meta"],
                {"ui": {"resourceUri": server.DASHBOARD_URI}},
            )
            self.assertNotIn("entrypoints", tools_by_name["open_dashboard"]["_meta"]["ui"])
            self.assertNotIn("com.google.antigravity/ui", tools_by_name["open_dashboard"]["_meta"])
            side_meta = tools_by_name["open_side_panel"]["_meta"]
            self.assertEqual(side_meta["ui"]["resourceUri"], server.SIDE_PANEL_URI)
            self.assertEqual(
                side_meta["com.google.antigravity/ui"]["entrypoints"],
                [{"type": "aux_pane", "title": "Agent Flow"}],
            )
            self.assertEqual(tools_by_name["open_side_panel"]["inputSchema"].get("required", []), [])
            self.assertEqual(
                tools_by_name["app_get_dashboard_state"]["_meta"],
                {"ui": {"visibility": ["model", "app"]}},
            )
            self.assertEqual(
                tools_by_name["app_job_action"]["_meta"],
                {"ui": {"visibility": ["model", "app"]}},
            )
            dispatch_props = tools_by_name["dispatch_task"]["inputSchema"]["properties"]
            for key in ("task_title", "batch_id", "phase", "depends_on", "assignment_reason"):
                self.assertIn(key, dispatch_props)
            for tool_name in ("dispatch_task", "resume_task"):
                properties = tools_by_name[tool_name]["inputSchema"]["properties"]
                idle_schema = properties["idle_timeout_sec"]
                self.assertEqual(idle_schema["type"], "integer")
                self.assertEqual(idle_schema["default"], 1080)
                self.assertEqual(idle_schema["minimum"], 0)
                self.assertEqual(idle_schema["maximum"], 7200)
                timeout_schema = properties["timeout_sec"]
                self.assertEqual(timeout_schema["default"], 14400)
                self.assertEqual(timeout_schema["minimum"], 30)
                self.assertEqual(timeout_schema["maximum"], 86400)

    def test_resources_list_and_read(self) -> None:
        with tempfile.TemporaryDirectory() as tmp, tempfile.TemporaryDirectory() as ui_tmp:
            html_path = Path(ui_tmp) / "dashboard.html"
            html_path.write_text("<html>dashboard bundle</html>", encoding="utf-8")
            srv = server.MCPServer(jobs.JobManager(Path(tmp)))

            list_resp = srv.handle_request({"jsonrpc": "2.0", "id": 1, "method": "resources/list"})
            assert list_resp is not None
            resource = list_resp["result"]["resources"][0]
            self.assertEqual(resource["uri"], server.DASHBOARD_URI)
            self.assertEqual(resource["name"], "Agent Flow")
            self.assertEqual(resource["mimeType"], "text/html;profile=mcp-app")
            self.assertEqual(resource["_meta"], {"ui": {"prefersBorder": False}})

            with mock.patch.dict(os.environ, {"GEMINIRON_DASHBOARD_HTML": str(html_path)}):
                read_resp = srv.handle_request(
                    {
                        "jsonrpc": "2.0",
                        "id": 2,
                        "method": "resources/read",
                        "params": {"uri": server.DASHBOARD_URI},
                    }
                )
            assert read_resp is not None
            contents = read_resp["result"]["contents"][0]
            self.assertEqual(contents["text"], '<meta name="agent-flow-surface" content="inline"><html>dashboard bundle</html>')
            self.assertEqual(contents["mimeType"], "text/html;profile=mcp-app")
            self.assertEqual(contents["_meta"], {"ui": {"prefersBorder": False}})

            missing_resp = srv.handle_request(
                {"jsonrpc": "2.0", "id": 3, "method": "resources/read", "params": {"uri": "ui://missing"}}
            )
            assert missing_resp is not None
            self.assertEqual(missing_resp["error"]["code"], -32002)

    def test_resources_read_falls_back_when_bundle_missing(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            srv = server.MCPServer(jobs.JobManager(Path(tmp)))
            with mock.patch.dict(
                os.environ,
                {"GEMINIRON_DASHBOARD_HTML": str(Path(tmp) / "missing.html")},
            ):
                resp = srv.handle_request(
                    {
                        "jsonrpc": "2.0",
                        "id": 1,
                        "method": "resources/read",
                        "params": {"uri": server.DASHBOARD_URI},
                    }
                )
            assert resp is not None
            self.assertIn("dashboard UI bundle is not installed", resp["result"]["contents"][0]["text"])

    def test_async_dispatch_and_poll_with_fake_cli(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp, tempfile.TemporaryDirectory() as proj_tmp:
            proj = Path(proj_tmp)
            mgr = jobs.JobManager(Path(state_tmp))
            srv = server.MCPServer(mgr)

            payload = _jsonl(
                {"type": "system", "subtype": "init", "session_id": "claude-sess-42"},
                {"type": "result", "session_id": "claude-sess-42", "result": "Exploration complete."},
            )
            with mock.patch("jobs.build_cli_command", return_value=_fake_command(payload)):
                disp_resp = srv.handle_request(
                    {
                        "jsonrpc": "2.0",
                        "id": 3,
                        "method": "tools/call",
                        "params": {
                            "name": "dispatch_task",
                            "arguments": {"executor": "claude", "role": "explorer", "prompt": "hi", "cwd": str(proj)},
                        },
                    }
                )
            assert disp_resp is not None
            disp_data = json.loads(disp_resp["result"]["content"][0]["text"])
            job_id = disp_data["job_id"]
            self.assertEqual(disp_data["status"], "running")

            polled = mgr.wait_or_poll([job_id], wait_seconds=5)
            self.assertEqual(len(polled), 1)
            self.assertEqual(polled[0]["status"], "completed")
            self.assertEqual(polled[0]["session_id"], "claude-sess-42")
            self.assertEqual(polled[0]["summary"], "Exploration complete.")

    def test_running_poll_exposes_claude_steps(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            mgr = jobs.JobManager(Path(tmp))
            job_id = "claude-running"
            job_dir = mgr.jobs_dir / job_id
            job_dir.mkdir()
            stdout_path = job_dir / "stdout.log"
            stdout_path.write_text(
                _jsonl(
                    {"type": "system", "subtype": "init", "session_id": "live-1"},
                    {"type": "assistant", "message": {"content": [{"type": "thinking", "thinking": "working"}]}},
                ),
                encoding="utf-8",
            )
            mgr._save_meta(
                {
                    "job_id": job_id,
                    "executor": "claude",
                    "role": "explorer",
                    "mode": "read_only",
                    "status": "running",
                    "created_at": time.time(),
                    "finished_at": None,
                    "exit_code": None,
                    "session_id": None,
                    "effective_cwd": tmp,
                    "stdout_path": str(stdout_path),
                    "stderr_path": str(job_dir / "stderr.log"),
                    "last_msg_path": str(job_dir / "last_message.md"),
                }
            )
            polled = mgr.wait_or_poll([job_id], wait_seconds=0)[0]
            self.assertEqual(polled["session_id"], "live-1")
            self.assertEqual(polled["last_event"], "assistant:thinking")
            self.assertEqual(polled["current_step"], "Thinking")
            self.assertEqual(polled["steps_total"], 2)


class TestSchedulerMetadata(unittest.TestCase):
    def test_dispatch_persists_scheduler_metadata_and_resume_inherits(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp, tempfile.TemporaryDirectory() as proj_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            cmd = [sys.executable, "-c", "import time; time.sleep(0.05)"]
            with mock.patch("jobs.build_cli_command", return_value=(cmd, None)):
                first = mgr.dispatch_task(
                    executor="codex",
                    prompt="plan",
                    cwd=proj_tmp,
                    role="explorer",
                    task_title="Map the codebase",
                    batch_id="batch-7",
                    phase="explore",
                    depends_on=["dep-1", "dep-2"],
                    assignment_reason="Claude is busy",
                )
            self.assertEqual(first["batch_id"], "batch-7")
            self.assertEqual(first["task_title"], "Map the codebase")
            first_meta = mgr.load_meta(first["job_id"])
            self.assertEqual(first_meta["phase"], "explore")
            self.assertEqual(first_meta["depends_on"], ["dep-1", "dep-2"])
            self.assertEqual(first_meta["assignment_reason"], "Claude is busy")
            self.assertEqual(first_meta["worktree_status"], "none")
            mgr.wait_or_poll([first["job_id"]], wait_seconds=5)
            first_meta = mgr.load_meta(first["job_id"])
            first_meta["session_id"] = "thread-resume"
            mgr._save_meta(first_meta)

            with mock.patch("jobs.build_cli_command", return_value=(cmd, None)):
                second = mgr.resume_task(first["job_id"], "continue")
            second_meta = mgr.load_meta(second["job_id"])
            self.assertEqual(second_meta["batch_id"], "batch-7")
            self.assertEqual(second_meta["task_title"], "Map the codebase")
            self.assertEqual(second_meta["phase"], "explore")
            self.assertEqual(second_meta["parent_job_id"], first["job_id"])
            self.assertEqual(second_meta["project_root"], first_meta["project_root"])
            self.assertEqual(second_meta["project_name"], first_meta["project_name"])
            mgr.wait_or_poll([second["job_id"]], wait_seconds=5)

    def test_resume_phase_override(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp, tempfile.TemporaryDirectory() as proj_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            cmd = [sys.executable, "-c", "pass"]
            with mock.patch("jobs.build_cli_command", return_value=(cmd, None)):
                first = mgr.dispatch_task(
                    executor="claude",
                    prompt="plan",
                    cwd=proj_tmp,
                    role="explorer",
                    batch_id="b1",
                    phase="explore",
                )
            mgr.wait_or_poll([first["job_id"]], wait_seconds=5)
            first_meta = mgr.load_meta(first["job_id"])
            first_meta["session_id"] = "sess-override"
            mgr._save_meta(first_meta)

            with mock.patch("jobs.build_cli_command", return_value=(cmd, None)):
                second = mgr.resume_task(first["job_id"], "execute", phase="execute")
            self.assertEqual(mgr.load_meta(second["job_id"])["phase"], "execute")
            mgr.wait_or_poll([second["job_id"]], wait_seconds=5)

    def test_invalid_phase_rejected(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp, tempfile.TemporaryDirectory() as proj_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            with self.assertRaises(ValueError):
                mgr.dispatch_task(
                    executor="codex",
                    prompt="x",
                    cwd=proj_tmp,
                    phase="unknown",
                )

    def test_resolve_state_dir_ignores_unexpanded_template(self) -> None:
        default_dir = (Path.home() / ".gemini" / "antigravity" / "plugin_data" / "geminiron").resolve()
        with mock.patch.dict(
            os.environ,
            {
                "PLUGIN_DATA": "${PLUGIN_DATA}",
                "GEMINIRON_STATE_DIR": "",
                "LOCAL_EXECUTORS_STATE_DIR": "",
            },
        ):
            self.assertEqual(server.resolve_state_dir(), default_dir)
        with tempfile.TemporaryDirectory() as tmp:
            with mock.patch.dict(
                os.environ,
                {
                    "PLUGIN_DATA": "${PLUGIN_DATA}",
                    "GEMINIRON_STATE_DIR": "",
                    "LOCAL_EXECUTORS_STATE_DIR": tmp,
                },
            ):
                self.assertEqual(server.resolve_state_dir(), Path(tmp).resolve())
            with mock.patch.dict(
                os.environ,
                {
                    "PLUGIN_DATA": "${PLUGIN_DATA}",
                    "GEMINIRON_STATE_DIR": tmp,
                    "LOCAL_EXECUTORS_STATE_DIR": "/tmp/legacy-should-lose",
                },
            ):
                self.assertEqual(server.resolve_state_dir(), Path(tmp).resolve())


class TestDashboardTools(unittest.TestCase):
    def _dispatch(self, mgr: jobs.JobManager, proj: Path, **kwargs: object) -> dict:
        cmd = [sys.executable, "-c", "import time; time.sleep(0.05)"]
        with mock.patch("jobs.build_cli_command", return_value=(cmd, None)):
            return mgr.dispatch_task(executor="codex", prompt="x", cwd=str(proj), **kwargs)

    def test_open_dashboard_and_app_state(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp, tempfile.TemporaryDirectory() as proj_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            srv = server.MCPServer(mgr)
            first = self._dispatch(
                mgr,
                Path(proj_tmp),
                role="explorer",
                task_title="Explore",
                batch_id="batch-a",
                phase="explore",
            )
            second = self._dispatch(
                mgr,
                Path(proj_tmp),
                role="implementer",
                task_title="Implement",
                batch_id="batch-a",
                phase="execute",
                depends_on=[first["job_id"]],
                assignment_reason="Parallel work",
            )
            mgr.wait_or_poll([first["job_id"], second["job_id"]], wait_seconds=5)

            open_resp = srv.handle_request(
                {
                    "jsonrpc": "2.0",
                    "id": 1,
                    "method": "tools/call",
                    "params": {"name": "open_dashboard", "arguments": {}},
                }
            )
            assert open_resp is not None
            self.assertFalse(open_resp["result"]["isError"])
            content = json.loads(open_resp["result"]["content"][0]["text"])
            self.assertEqual(content["dashboard"], server.DASHBOARD_URI)
            structured = open_resp["result"]["structuredContent"]
            self.assertEqual(structured["summary"]["total"], 2)
            self.assertEqual(len(structured["batches"]), 1)
            self.assertEqual(structured["batches"][0]["batch_id"], "batch-a")
            self.assertEqual(structured["batches"][0]["phases"], ["execute", "explore"])
            jobs_by_id = {job["job_id"]: job for job in structured["jobs"]}
            self.assertEqual(jobs_by_id[second["job_id"]]["depends_on"], [first["job_id"]])
            self.assertEqual(jobs_by_id[second["job_id"]]["assignment_reason"], "Parallel work")
            for field in (
                "generated_at",
                "focus_batch_id",
                "focus_job_id",
                "summary",
                "batches",
                "jobs",
                "selected_details",
            ):
                self.assertIn(field, structured)

            state_resp = srv.handle_request(
                {
                    "jsonrpc": "2.0",
                    "id": 2,
                    "method": "tools/call",
                    "params": {
                        "name": "app_get_dashboard_state",
                        "arguments": {"selected_job_id": second["job_id"], "batch_id": "batch-a"},
                    },
                }
            )
            assert state_resp is not None
            state = state_resp["result"]["structuredContent"]
            self.assertEqual(state["focus_batch_id"], "batch-a")
            self.assertEqual(state["focus_job_id"], second["job_id"])
            self.assertEqual(state["selected_details"]["job_id"], second["job_id"])

    def test_app_job_action_refresh_returns_dashboard_state(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp, tempfile.TemporaryDirectory() as proj_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            srv = server.MCPServer(mgr)
            job = self._dispatch(
                mgr,
                Path(proj_tmp),
                role="implementer",
                task_title="Refresh me",
                batch_id="batch-refresh",
                phase="execute",
            )
            mgr.wait_or_poll([job["job_id"]], wait_seconds=5)

            resp = srv.handle_request(
                {
                    "jsonrpc": "2.0",
                    "id": 1,
                    "method": "tools/call",
                    "params": {
                        "name": "app_job_action",
                        "arguments": {
                            "action": "refresh",
                            "surface": "side_panel",
                            "batch_id": "batch-refresh",
                            "selected_job_id": job["job_id"],
                        },
                    },
                }
            )
            assert resp is not None
            self.assertFalse(resp["result"]["isError"], resp["result"])
            structured = resp["result"]["structuredContent"]
            self.assertEqual(structured["surface"], "side_panel")
            self.assertEqual(structured["focus_job_id"], job["job_id"])
            self.assertEqual(structured["selected_details"]["job_id"], job["job_id"])
            self.assertTrue(
                any(item["job_id"] == job["job_id"] for item in structured["jobs"])
            )
            content = json.loads(resp["result"]["content"][0]["text"])
            self.assertEqual(content["action"], "refresh")
            self.assertEqual(content["surface"], "side_panel")

    def test_get_details_action_and_cancel(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp, tempfile.TemporaryDirectory() as proj_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            srv = server.MCPServer(mgr)
            job = self._dispatch(mgr, Path(proj_tmp))
            mgr.wait_or_poll([job["job_id"]], wait_seconds=5)

            details_resp = srv.handle_request(
                {
                    "jsonrpc": "2.0",
                    "id": 1,
                    "method": "tools/call",
                    "params": {
                        "name": "app_job_action",
                        "arguments": {
                            "action": "get_details",
                            "job_id": job["job_id"],
                            "include_diff": False,
                        },
                    },
                }
            )
            assert details_resp is not None
            self.assertEqual(details_resp["result"]["structuredContent"]["job_id"], job["job_id"])
            summary = json.loads(details_resp["result"]["content"][0]["text"])
            self.assertEqual(summary["action"], "get_details")

            cancel_target = self._dispatch(mgr, Path(proj_tmp))
            cancel_resp = srv.handle_request(
                {
                    "jsonrpc": "2.0",
                    "id": 2,
                    "method": "tools/call",
                    "params": {
                        "name": "app_job_action",
                        "arguments": {"action": "cancel", "job_id": cancel_target["job_id"]},
                    },
                }
            )
            assert cancel_resp is not None
            structured = cancel_resp["result"]["structuredContent"]
            self.assertIn(structured["status"], ("canceled", "completed"))
            self.assertEqual(mgr.load_meta(cancel_target["job_id"])["status"], "canceled")
            mgr.wait_or_poll([cancel_target["job_id"]], wait_seconds=5)

    def test_dashboard_activity_idle_and_last_activity(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            now = time.time()

            job_id = "codex-activity"
            job_dir = mgr.jobs_dir / job_id
            job_dir.mkdir()
            stdout_path = job_dir / "stdout.log"
            stdout_path.write_text(
                _jsonl(
                    {
                        "type": "system",
                        "subtype": "init",
                        "session_id": "activity-1",
                        "timestamp": now - 30,
                    },
                    {
                        "type": "assistant",
                        "timestamp": now - 8,
                        "message": {"content": [{"type": "thinking", "thinking": "planning"}]},
                    },
                ),
                encoding="utf-8",
            )
            mgr._save_meta(
                {
                    "job_id": job_id,
                    "executor": "claude",
                    "role": "explorer",
                    "mode": "read_only",
                    "status": "running",
                    "created_at": now - 100,
                    "finished_at": None,
                    "exit_code": None,
                    "session_id": None,
                    "effective_cwd": state_tmp,
                    "stdout_path": str(stdout_path),
                    "stderr_path": str(job_dir / "stderr.log"),
                    "last_msg_path": str(job_dir / "last_message.md"),
                }
            )
            with mock.patch("jobs.time.time", return_value=now):
                dashboard_job = mgr._dashboard_job(mgr.load_meta(job_id))
            self.assertEqual(dashboard_job["stage"], "thinking")
            self.assertEqual(dashboard_job["activity_label"], "梳理方案与代码…")
            self.assertEqual(dashboard_job["last_activity_at"], now - 8)
            self.assertEqual(dashboard_job["idle_sec"], 8.0)
            self.assertEqual(dashboard_job["idle_state"], "active")

            file_job_id = "codex-file-activity"
            file_job_dir = mgr.jobs_dir / file_job_id
            file_job_dir.mkdir()
            file_stdout = file_job_dir / "stdout.log"
            file_stdout.write_text("plain log without stream events", encoding="utf-8")
            os.utime(file_stdout, (now - 5, now - 5))
            mgr._save_meta(
                {
                    "job_id": file_job_id,
                    "executor": "codex",
                    "role": "implementer",
                    "mode": "read_only",
                    "status": "running",
                    "created_at": now - 100,
                    "finished_at": None,
                    "exit_code": None,
                    "session_id": None,
                    "effective_cwd": state_tmp,
                    "stdout_path": str(file_stdout),
                    "stderr_path": str(file_job_dir / "stderr.log"),
                    "last_msg_path": str(file_job_dir / "last_message.md"),
                }
            )
            with mock.patch("jobs.time.time", return_value=now):
                file_job = mgr._dashboard_job(mgr.load_meta(file_job_id))
            self.assertAlmostEqual(file_job["last_activity_at"], now - 5, places=1)
            self.assertEqual(file_job["idle_sec"], 5.0)
            self.assertEqual(file_job["idle_state"], "active")
            self.assertEqual(file_job["stage"], "preparing")

            done_job = mgr._dashboard_job({**mgr.load_meta(job_id), "status": "completed"})
            self.assertEqual(done_job["idle_sec"], 0.0)
            self.assertIsNone(done_job["idle_state"])
            self.assertEqual(done_job["stage"], "done")

    def test_dashboard_idle_state_warn_and_stalled_from_heartbeat(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            now = time.time()
            for job_id, idle_sec, expected in (
                ("running-active", 30, "active"),
                ("running-warn", 300, "warn"),
                ("running-stalled", 1000, "stalled"),
            ):
                job_dir = mgr.jobs_dir / job_id
                job_dir.mkdir()
                heartbeat = datetime.fromtimestamp(now - idle_sec, timezone.utc).isoformat()
                mgr._save_meta(
                    {
                        "job_id": job_id,
                        "executor": "codex",
                        "role": "implementer",
                        "mode": "workspace_write",
                        "status": "running",
                        "created_at": now - idle_sec - 100,
                        "finished_at": None,
                        "last_output_at": heartbeat,
                        "heartbeat_at": heartbeat,
                        "exit_code": None,
                        "session_id": None,
                        "effective_cwd": state_tmp,
                        "stdout_path": str(job_dir / "stdout.log"),
                        "stderr_path": str(job_dir / "stderr.log"),
                        "last_msg_path": str(job_dir / "last_message.md"),
                    }
                )
                with mock.patch("jobs.time.time", return_value=now):
                    dashboard_job = mgr._dashboard_job(mgr.load_meta(job_id))
                self.assertAlmostEqual(dashboard_job["idle_sec"], idle_sec, places=1)
                self.assertEqual(dashboard_job["idle_state"], expected)

    def test_resume_chain_aggregates_root_and_attempts(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp, tempfile.TemporaryDirectory() as proj_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            cmd = [sys.executable, "-c", "import time; time.sleep(0.02)"]
            with mock.patch("jobs.build_cli_command", return_value=(cmd, None)):
                first = mgr.dispatch_task(
                    executor="codex",
                    prompt="plan",
                    cwd=proj_tmp,
                    role="explorer",
                    task_title="规划任务",
                    batch_id="batch-chain",
                    phase="explore",
                )
            mgr.wait_or_poll([first["job_id"]], wait_seconds=5)
            first_meta = mgr.load_meta(first["job_id"])
            first_meta["session_id"] = "thread-chain"
            mgr._save_meta(first_meta)

            with mock.patch("jobs.build_cli_command", return_value=(cmd, None)):
                second = mgr.resume_task(first["job_id"], "continue")
            mgr.wait_or_poll([second["job_id"]], wait_seconds=5)
            second_meta = mgr.load_meta(second["job_id"])
            second_meta["session_id"] = "thread-chain"
            mgr._save_meta(second_meta)

            with mock.patch("jobs.build_cli_command", return_value=(cmd, None)):
                third = mgr.resume_task(second["job_id"], "continue again")
            mgr.wait_or_poll([third["job_id"]], wait_seconds=5)

            state = mgr.get_dashboard_state()
            jobs_by_id = {job["job_id"]: job for job in state["jobs"]}
            for job_id, index in (
                (first["job_id"], 0),
                (second["job_id"], 1),
                (third["job_id"], 2),
            ):
                job = jobs_by_id[job_id]
                self.assertEqual(job["root_job_id"], first["job_id"])
                self.assertEqual(job["attempt_index"], index)
                self.assertEqual(job["attempt_count"], 3)

    def test_orphaned_running_job_is_reconciled_as_interrupted(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            dead = subprocess.Popen([sys.executable, "-c", "pass"])
            dead.wait()

            job_id = "codex-orphan"
            job_dir = mgr.jobs_dir / job_id
            job_dir.mkdir()
            mgr._save_meta(
                {
                    "job_id": job_id,
                    "executor": "codex",
                    "role": "implementer",
                    "mode": "read_only",
                    "status": "running",
                    "pid": dead.pid,
                    "created_at": time.time() - 10,
                    "finished_at": None,
                    "exit_code": None,
                    "session_id": None,
                    "effective_cwd": state_tmp,
                    "stdout_path": str(job_dir / "stdout.log"),
                    "stderr_path": str(job_dir / "stderr.log"),
                    "last_msg_path": str(job_dir / "last_message.md"),
                }
            )

            state = mgr.get_dashboard_state()
            job = next(item for item in state["jobs"] if item["job_id"] == job_id)
            self.assertEqual(job["status"], "interrupted")
            self.assertEqual(job["stage"], "blocked")
            self.assertEqual(job["activity_label"], "已中断")
            self.assertIsNotNone(job["finished_at"])

            persisted = mgr.load_meta(job_id)
            self.assertEqual(persisted["status"], "interrupted")
            self.assertIsNotNone(persisted["finished_at"])

            listed = mgr.manage_job("list")["jobs"][0]
            self.assertEqual(listed["status"], "interrupted")
            polled = mgr.wait_or_poll([job_id], wait_seconds=0)[0]
            self.assertEqual(polled["status"], "interrupted")

    def test_liveness_ignores_jobs_without_pid_and_live_pids(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            for job_id, pid in (("codex-no-pid", None), ("codex-live-pid", os.getpid())):
                job_dir = mgr.jobs_dir / job_id
                job_dir.mkdir()
                meta = {
                    "job_id": job_id,
                    "executor": "codex",
                    "role": "implementer",
                    "mode": "read_only",
                    "status": "running",
                    "created_at": time.time(),
                    "finished_at": None,
                    "exit_code": None,
                    "session_id": None,
                    "effective_cwd": state_tmp,
                    "stdout_path": str(job_dir / "stdout.log"),
                    "stderr_path": str(job_dir / "stderr.log"),
                    "last_msg_path": str(job_dir / "last_message.md"),
                }
                if pid is not None:
                    meta["pid"] = pid
                mgr._save_meta(meta)
                state = mgr.get_dashboard_state()
                job = next(item for item in state["jobs"] if item["job_id"] == job_id)
                self.assertEqual(job["status"], "running")


class TestIdleTimeout(unittest.TestCase):
    def test_timeout_defaults_clamps_and_zero_idle_disable(self) -> None:
        self.assertEqual(jobs._normalize_timeout(None), 14400)
        self.assertEqual(jobs._normalize_timeout(5), 30)
        self.assertEqual(jobs._normalize_timeout(999999), 86400)
        with tempfile.TemporaryDirectory() as state_tmp, tempfile.TemporaryDirectory() as proj_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            cmd = [sys.executable, "-c", "pass"]
            with mock.patch("jobs.build_cli_command", return_value=(cmd, None)):
                default_job = mgr.dispatch_task(executor="codex", prompt="default", cwd=proj_tmp)
                disabled_job = mgr.dispatch_task(
                    executor="codex",
                    prompt="no idle kill",
                    cwd=proj_tmp,
                    idle_timeout_sec=0,
                )
            default_meta = mgr.load_meta(default_job["job_id"])
            self.assertEqual(default_meta["timeout_sec"], 14400)
            self.assertEqual(default_meta["idle_timeout_sec"], 1080)
            self.assertTrue(Path(default_job["log_dir"]).is_dir())
            self.assertIn("wait_jobs.py", default_job["wait_command"])
            self.assertEqual(mgr.load_meta(disabled_job["job_id"])["idle_timeout_sec"], 0)
            mgr.wait_or_poll(
                [default_job["job_id"], disabled_job["job_id"]],
                wait_seconds=5,
            )

    def test_idle_timeout_marks_reason_idle(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp, tempfile.TemporaryDirectory() as proj_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            self.assertEqual(jobs._normalize_idle_timeout(None), 1080)
            self.assertEqual(jobs._normalize_idle_timeout(5), 60)
            self.assertEqual(jobs._normalize_idle_timeout(5000), 5000)
            self.assertEqual(jobs._normalize_idle_timeout(0), 0)
            self.assertEqual(jobs._normalize_idle_timeout(99999), 7200)

            cmd = [sys.executable, "-c", "import time; time.sleep(30)"]
            with (
                mock.patch("jobs.build_cli_command", return_value=(cmd, None)),
                mock.patch("jobs.IDLE_TIMEOUT_MIN_SEC", 0),
                mock.patch("jobs.IDLE_POLL_INTERVAL_SEC", 0.05),
            ):
                job = mgr.dispatch_task(
                    executor="codex",
                    prompt="stay silent",
                    cwd=proj_tmp,
                    idle_timeout_sec=1,
                    timeout_sec=30,
                )
                polled = mgr.wait_or_poll([job["job_id"]], wait_seconds=10)

            meta = mgr.load_meta(job["job_id"])
            self.assertEqual(meta["idle_timeout_sec"], 1)
            self.assertEqual(meta["status"], "timed_out")
            self.assertEqual(meta["timeout_reason"], "idle")
            self.assertEqual(polled[0]["status"], "timed_out")
            dashboard_job = mgr._dashboard_job(meta)
            self.assertEqual(dashboard_job["timeout_reason"], "idle")
            self.assertEqual(dashboard_job["stage"], "blocked")
            self.assertEqual(dashboard_job["activity_label"], "执行超时")


class TestGitWorktreeWorkflow(unittest.TestCase):
    def _repo(self, root: Path) -> Path:
        repo = root / "repo"
        repo.mkdir()
        subprocess.run(["git", "init"], cwd=repo, check=True, capture_output=True)
        subprocess.run(["git", "config", "user.email", "test@example.com"], cwd=repo, check=True)
        subprocess.run(["git", "config", "user.name", "Tester"], cwd=repo, check=True)
        (repo / "app.txt").write_text("v1\n", encoding="utf-8")
        subprocess.run(["git", "add", "app.txt"], cwd=repo, check=True)
        subprocess.run(["git", "commit", "-m", "init"], cwd=repo, check=True, capture_output=True)
        return repo

    def test_create_apply_and_cleanup_worktree(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            repo = self._repo(root)

            wt_dir = root / "wt1"
            info = git_ops.create_worktree(repo, wt_dir, "geminiron/test1")
            wt_path = Path(info["effective_cwd"])
            (wt_path / "app.txt").write_text("v2\n", encoding="utf-8")
            (wt_path / "new_file.txt").write_text("hello\n", encoding="utf-8")

            applied = git_ops.apply_worktree_to_repo(Path(info["worktree_root"]), Path(info["repo_root"]))
            self.assertTrue(applied["applied"], msg=applied)
            self.assertEqual((repo / "app.txt").read_text(encoding="utf-8"), "v2\n")
            self.assertEqual((repo / "new_file.txt").read_text(encoding="utf-8"), "hello\n")

            cleaned = git_ops.remove_worktree(Path(info["repo_root"]), Path(info["worktree_root"]), info["branch"])
            self.assertTrue(cleaned["cleaned"])
            self.assertFalse(wt_dir.exists())

    def test_job_worktree_status_transitions(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp, tempfile.TemporaryDirectory() as root_tmp:
            repo = self._repo(Path(root_tmp))
            mgr = jobs.JobManager(Path(state_tmp))
            cmd = [sys.executable, "-c", "pass"]
            with mock.patch("jobs.build_cli_command", return_value=(cmd, None)):
                job = mgr.dispatch_task(
                    executor="codex",
                    prompt="edit",
                    cwd=str(repo),
                    role="implementer",
                    use_worktree=True,
                )
            self.assertEqual(job["worktree_status"], "isolated")
            mgr.wait_or_poll([job["job_id"]], wait_seconds=5)
            deadline = time.time() + 5
            while time.time() < deadline and mgr.load_meta(job["job_id"])["status"] == "running":
                time.sleep(0.02)
            meta = mgr.load_meta(job["job_id"])
            self.assertEqual(meta["status"], "completed")
            self.assertEqual(meta["worktree_status"], "isolated")

            merged = mgr.merge_worktree(job["job_id"], cleanup=False)
            self.assertFalse(merged["applied"])
            self.assertEqual(mgr.load_meta(job["job_id"])["worktree_status"], "isolated")

            cleaned = mgr.manage_job("cleanup_worktree", job["job_id"])
            self.assertTrue(cleaned["cleaned"])
            self.assertEqual(mgr.load_meta(job["job_id"])["worktree_status"], "cleaned")

    def test_merge_with_changes_sets_merged_then_cleaned(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp, tempfile.TemporaryDirectory() as root_tmp:
            repo = self._repo(Path(root_tmp))
            mgr = jobs.JobManager(Path(state_tmp))
            wt_dir = Path(state_tmp) / "manual-wt"
            info = git_ops.create_worktree(repo, wt_dir, "geminiron/manual")
            (Path(info["effective_cwd"]) / "app.txt").write_text("v3\n", encoding="utf-8")
            job_id = "codex-manual"
            job_dir = mgr.jobs_dir / job_id
            job_dir.mkdir()
            mgr._save_meta(
                {
                    "job_id": job_id,
                    "executor": "codex",
                    "role": "implementer",
                    "mode": "workspace_write",
                    "status": "completed",
                    "created_at": time.time(),
                    "finished_at": time.time(),
                    "exit_code": 0,
                    "session_id": "s1",
                    "original_cwd": str(repo),
                    "effective_cwd": info["effective_cwd"],
                    "worktree": info,
                    "worktree_status": "isolated",
                    "stdout_path": str(job_dir / "stdout.log"),
                    "stderr_path": str(job_dir / "stderr.log"),
                    "last_msg_path": str(job_dir / "last_message.md"),
                }
            )
            merged = mgr.merge_worktree(job_id, cleanup=True)
            self.assertTrue(merged["applied"])
            self.assertEqual(mgr.load_meta(job_id)["worktree_status"], "cleaned")
            self.assertEqual((repo / "app.txt").read_text(encoding="utf-8"), "v3\n")

    def test_dashboard_shows_changed_files_for_finished_worktree(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp, tempfile.TemporaryDirectory() as root_tmp:
            repo = self._repo(Path(root_tmp))
            mgr = jobs.JobManager(Path(state_tmp))
            wt_dir = Path(state_tmp) / "finished-wt"
            info = git_ops.create_worktree(repo, wt_dir, "geminiron/finished")
            (Path(info["effective_cwd"]) / "app.txt").write_text("v4\n", encoding="utf-8")
            (Path(info["effective_cwd"]) / "extra.txt").write_text("extra\n", encoding="utf-8")
            job_id = "codex-finished"
            job_dir = mgr.jobs_dir / job_id
            job_dir.mkdir()
            mgr._save_meta(
                {
                    "job_id": job_id,
                    "executor": "codex",
                    "role": "implementer",
                    "mode": "workspace_write",
                    "status": "completed",
                    "created_at": time.time(),
                    "finished_at": time.time(),
                    "exit_code": 0,
                    "session_id": "s1",
                    "original_cwd": str(repo),
                    "effective_cwd": info["effective_cwd"],
                    "worktree": info,
                    "worktree_status": "isolated",
                    "stdout_path": str(job_dir / "stdout.log"),
                    "stderr_path": str(job_dir / "stderr.log"),
                    "last_msg_path": str(job_dir / "last_message.md"),
                }
            )
            dashboard_job = mgr._dashboard_job(mgr.load_meta(job_id))
            self.assertGreaterEqual(dashboard_job["changed_files_count"], 2)
            self.assertTrue(any("app.txt" in line for line in dashboard_job["changed_files"]))
            self.assertTrue(dashboard_job["diff_stat"])

    def test_get_task_details_handles_missing_cleaned_worktree(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            job_id = "codex-cleaned"
            job_dir = mgr.jobs_dir / job_id
            job_dir.mkdir()
            missing_cwd = Path(state_tmp) / "no-longer-there"
            mgr._save_meta(
                {
                    "job_id": job_id,
                    "executor": "codex",
                    "role": "implementer",
                    "mode": "workspace_write",
                    "status": "completed",
                    "created_at": time.time(),
                    "finished_at": time.time(),
                    "exit_code": 0,
                    "session_id": "s1",
                    "original_cwd": state_tmp,
                    "effective_cwd": str(missing_cwd),
                    "worktree": {"repository_root": state_tmp},
                    "worktree_status": "cleaned",
                    "stdout_path": str(job_dir / "stdout.log"),
                    "stderr_path": str(job_dir / "stderr.log"),
                    "last_msg_path": str(job_dir / "last_message.md"),
                }
            )
            details = mgr.get_task_details(job_id, include_diff=True)
            self.assertFalse(details["git"]["is_git_repo"])
            self.assertEqual(details["git"]["changed_files"], [])
            self.assertEqual(details["git"]["message"], "Working directory no longer exists")

            dashboard_job = mgr._dashboard_job(mgr.load_meta(job_id))
            self.assertEqual(dashboard_job["changed_files"], [])
            self.assertEqual(dashboard_job["changed_files_count"], 0)

            polled = mgr.wait_or_poll([job_id], wait_seconds=0)[0]
            self.assertEqual(polled["status"], "completed")
            self.assertNotIn("changed_files", polled)


class TestCancelRace(unittest.TestCase):
    def test_cancel_while_spawn_waits_for_lock_is_not_lost(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp, tempfile.TemporaryDirectory() as proj_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            job_id = "codex-race"
            job_dir = mgr.jobs_dir / job_id
            job_dir.mkdir()
            stdout_path = job_dir / "stdout.log"
            stderr_path = job_dir / "stderr.log"
            mgr._save_meta(
                {
                    "job_id": job_id,
                    "executor": "codex",
                    "role": "implementer",
                    "mode": "workspace_write",
                    "status": "running",
                    "created_at": time.time(),
                    "finished_at": None,
                    "exit_code": None,
                    "session_id": None,
                    "original_cwd": proj_tmp,
                    "effective_cwd": proj_tmp,
                    "worktree": None,
                    "worktree_status": "none",
                    "stdout_path": str(stdout_path),
                    "stderr_path": str(stderr_path),
                    "last_msg_path": str(job_dir / "last_message.md"),
                }
            )
            real_popen = subprocess.Popen
            holder: dict[str, subprocess.Popen] = {}

            def slow_popen(*args: object, **kwargs: object) -> subprocess.Popen:
                proc = real_popen(*args, **kwargs)
                holder["proc"] = proc
                # Cancel after spawn but before the runner acquires the lock.
                mgr.manage_job("cancel", job_id)
                return proc

            with mock.patch("jobs.subprocess.Popen", side_effect=slow_popen):
                mgr._spawn_worker(
                    job_id,
                    "codex",
                    [sys.executable, "-c", "import time; time.sleep(5)"],
                    None,
                    Path(proj_tmp),
                    stdout_path,
                    stderr_path,
                    Path(job_dir / "last_message.md"),
                    30,
                )
                deadline = time.time() + 5
                while time.time() < deadline and holder.get("proc") is None:
                    time.sleep(0.02)
                self.assertIsNotNone(holder.get("proc"))
                holder["proc"].wait(timeout=5)
                while time.time() < deadline and mgr.load_meta(job_id)["exit_code"] is None:
                    time.sleep(0.02)
            meta = mgr.load_meta(job_id)
            self.assertEqual(meta["status"], "canceled")
            self.assertIsNotNone(meta["exit_code"])


class TestProjectIsolation(unittest.TestCase):
    """Strict project and current-run isolation for the Agent Flow dashboard."""

    def _repo(self, root: Path, name: str) -> Path:
        repo = root / name
        repo.mkdir()
        subprocess.run(["git", "init"], cwd=repo, check=True, capture_output=True)
        subprocess.run(["git", "config", "user.email", "test@example.com"], cwd=repo, check=True)
        subprocess.run(["git", "config", "user.name", "Tester"], cwd=repo, check=True)
        (repo / "app.txt").write_text("v1\n", encoding="utf-8")
        subprocess.run(["git", "add", "app.txt"], cwd=repo, check=True)
        subprocess.run(["git", "commit", "-m", "init"], cwd=repo, check=True, capture_output=True)
        return repo

    def _dispatch(self, mgr: jobs.JobManager, project: Path, **kwargs: object) -> dict:
        cmd = [sys.executable, "-c", "import time; time.sleep(0.02)"]
        with mock.patch("jobs.build_cli_command", return_value=(cmd, None)):
            job = mgr.dispatch_task(
                executor="codex",
                prompt="x",
                cwd=str(project),
                role="explorer",
                **kwargs,
            )
        mgr.wait_or_poll([job["job_id"]], wait_seconds=5)
        return job

    def test_jobs_are_isolated_between_projects(self) -> None:
        with (
            tempfile.TemporaryDirectory() as state_tmp,
            tempfile.TemporaryDirectory() as root_tmp,
        ):
            root = Path(root_tmp)
            project_a = self._repo(root, "project-a")
            project_b = self._repo(root, "project-b")
            mgr = jobs.JobManager(Path(state_tmp))
            srv = server.MCPServer(mgr)

            job_a1 = self._dispatch(
                mgr, project_a, task_title="A one", batch_id="batch-a", phase="explore"
            )
            job_a2 = self._dispatch(
                mgr, project_a, task_title="A two", batch_id="batch-a", phase="execute"
            )
            job_b1 = self._dispatch(
                mgr, project_b, task_title="B one", batch_id="batch-b", phase="explore"
            )

            root_a = str(project_a.resolve())
            root_b = str(project_b.resolve())

            state_a = srv.handle_request(
                {
                    "jsonrpc": "2.0",
                    "id": 1,
                    "method": "tools/call",
                    "params": {
                        "name": "open_dashboard",
                        "arguments": {"project_root": str(project_a)},
                    },
                }
            )["result"]["structuredContent"]
            self.assertEqual(
                state_a["active_project"],
                {"project_root": root_a, "project_name": "project-a"},
            )
            self.assertEqual(
                {job["job_id"] for job in state_a["jobs"]},
                {job_a1["job_id"], job_a2["job_id"]},
            )
            self.assertEqual({job["project_root"] for job in state_a["jobs"]}, {root_a})
            self.assertEqual([batch["batch_id"] for batch in state_a["batches"]], ["batch-a"])
            self.assertEqual(state_a["summary"]["total"], 2)

            state_b = srv.handle_request(
                {
                    "jsonrpc": "2.0",
                    "id": 2,
                    "method": "tools/call",
                    "params": {
                        "name": "app_get_dashboard_state",
                        "arguments": {"project_root": root_b},
                    },
                }
            )["result"]["structuredContent"]
            self.assertEqual(
                state_b["active_project"],
                {"project_root": root_b, "project_name": "project-b"},
            )
            self.assertEqual([job["job_id"] for job in state_b["jobs"]], [job_b1["job_id"]])
            self.assertEqual([batch["batch_id"] for batch in state_b["batches"]], ["batch-b"])
            self.assertEqual(state_b["summary"]["total"], 1)
            self.assertNotIn(job_a1["job_id"], {job["job_id"] for job in state_b["jobs"]})

            context = json.loads(
                (Path(state_tmp) / "active_context.json").read_text(encoding="utf-8")
            )
            self.assertEqual(context["project_root"], root_a)

    def test_git_worktree_jobs_group_under_main_repo(self) -> None:
        with (
            tempfile.TemporaryDirectory() as state_tmp,
            tempfile.TemporaryDirectory() as root_tmp,
        ):
            root = Path(root_tmp)
            repo = self._repo(root, "main-repo")
            linked = root / "linked-worktree"
            subprocess.run(
                ["git", "worktree", "add", "-b", "linked", str(linked), "HEAD"],
                cwd=repo,
                check=True,
                capture_output=True,
            )
            mgr = jobs.JobManager(Path(state_tmp))

            job = self._dispatch(mgr, linked, task_title="Linked", phase="execute")
            meta = mgr.load_meta(job["job_id"])
            self.assertEqual(meta["project_root"], str(repo.resolve()))
            self.assertEqual(meta["project_name"], "main-repo")

            state = mgr.get_dashboard_state(project_root=str(repo))
            self.assertEqual([item["job_id"] for item in state["jobs"]], [job["job_id"]])
            via_linked = mgr.get_dashboard_state(project_root=str(linked))
            self.assertEqual([item["job_id"] for item in via_linked["jobs"]], [job["job_id"]])
            self.assertEqual(via_linked["active_project"]["project_root"], str(repo.resolve()))

            subdir = repo / "packages" / "app"
            subdir.mkdir(parents=True)
            via_subdir = mgr.get_dashboard_state(project_root=str(subdir))
            self.assertEqual([item["job_id"] for item in via_subdir["jobs"]], [job["job_id"]])

    def test_cwd_alias_scopes_open_dashboard(self) -> None:
        with (
            tempfile.TemporaryDirectory() as state_tmp,
            tempfile.TemporaryDirectory() as root_tmp,
        ):
            root = Path(root_tmp)
            project_a = self._repo(root, "project-a")
            project_b = self._repo(root, "project-b")
            mgr = jobs.JobManager(Path(state_tmp))
            srv = server.MCPServer(mgr)

            self._dispatch(mgr, project_a, task_title="A", batch_id="batch-a", phase="execute")
            job_b = self._dispatch(mgr, project_b, task_title="B", batch_id="batch-b", phase="execute")

            state = srv.handle_request(
                {
                    "jsonrpc": "2.0",
                    "id": 1,
                    "method": "tools/call",
                    "params": {
                        "name": "open_dashboard",
                        "arguments": {"cwd": str(project_b)},
                    },
                }
            )["result"]["structuredContent"]
            self.assertEqual([job["job_id"] for job in state["jobs"]], [job_b["job_id"]])
            context = json.loads(
                (Path(state_tmp) / "active_context.json").read_text(encoding="utf-8")
            )
            self.assertEqual(context["project_root"], str(project_b.resolve()))

    def test_empty_call_without_context_defaults_to_latest_job_project(self) -> None:
        with (
            tempfile.TemporaryDirectory() as state_tmp,
            tempfile.TemporaryDirectory() as root_tmp,
        ):
            root = Path(root_tmp)
            project_a = self._repo(root, "project-a")
            project_b = self._repo(root, "project-b")
            mgr = jobs.JobManager(Path(state_tmp))
            srv = server.MCPServer(mgr)

            self._dispatch(mgr, project_a, task_title="A", batch_id="batch-a", phase="execute")
            newer = self._dispatch(
                mgr, project_b, task_title="B", batch_id="batch-b", phase="execute"
            )
            mgr.wait_or_poll([newer["job_id"]], wait_seconds=5)

            # Simulate a fresh server start with no persisted active context.
            mgr.active_context_path.unlink()

            state = srv.handle_request(
                {
                    "jsonrpc": "2.0",
                    "id": 1,
                    "method": "tools/call",
                    "params": {"name": "open_dashboard", "arguments": {}},
                }
            )["result"]["structuredContent"]
            self.assertEqual(
                state["active_project"]["project_root"], str(project_b.resolve())
            )
            self.assertEqual([job["job_id"] for job in state["jobs"]], [newer["job_id"]])
            self.assertEqual(
                {item["project_root"] for item in state["projects"]},
                {str(project_a.resolve()), str(project_b.resolve())},
            )

    def test_brand_new_empty_project_isolated_and_persisted(self) -> None:
        with (
            tempfile.TemporaryDirectory() as state_tmp,
            tempfile.TemporaryDirectory() as root_tmp,
        ):
            root = Path(root_tmp)
            project_a = self._repo(root, "project-a")
            empty_project = root / "brand-new-project"
            empty_project.mkdir()
            mgr = jobs.JobManager(Path(state_tmp))
            srv = server.MCPServer(mgr)

            self._dispatch(mgr, project_a, task_title="A job", batch_id="batch-a", phase="execute")
            empty_root = str(empty_project.resolve())

            opened = srv.handle_request(
                {
                    "jsonrpc": "2.0",
                    "id": 1,
                    "method": "tools/call",
                    "params": {
                        "name": "open_dashboard",
                        "arguments": {
                            "project_root": str(empty_project),
                            "batch_id": "batch-new",
                        },
                    },
                }
            )["result"]["structuredContent"]
            self.assertEqual(opened["jobs"], [])
            self.assertEqual(opened["batches"], [])
            self.assertEqual(opened["summary"]["total"], 0)
            self.assertEqual(
                opened["active_project"],
                {"project_root": empty_root, "project_name": "brand-new-project"},
            )
            empty_entry = next(
                item for item in opened["projects"] if item["project_root"] == empty_root
            )
            self.assertEqual(empty_entry["total"], 0)
            self.assertEqual(empty_entry["running"], 0)
            self.assertIsNone(empty_entry["updated_at"])

            context_path = Path(state_tmp) / "active_context.json"
            self.assertTrue(context_path.exists())
            context = json.loads(context_path.read_text(encoding="utf-8"))
            self.assertEqual(context["project_root"], empty_root)
            self.assertEqual(context["project_name"], "brand-new-project")
            self.assertEqual(context["batch_id"], "batch-new")
            self.assertIn("updated_at", context)

            for tool_name in ("open_dashboard", "app_get_dashboard_state"):
                follow_up = srv.handle_request(
                    {
                        "jsonrpc": "2.0",
                        "id": 2,
                        "method": "tools/call",
                        "params": {"name": tool_name, "arguments": {}},
                    }
                )["result"]["structuredContent"]
                self.assertEqual(follow_up["jobs"], [])
                self.assertEqual(follow_up["batches"], [])
                self.assertEqual(follow_up["active_project"]["project_root"], empty_root)

    def test_all_projects_view_spans_projects_and_lists_them(self) -> None:
        with (
            tempfile.TemporaryDirectory() as state_tmp,
            tempfile.TemporaryDirectory() as root_tmp,
        ):
            root = Path(root_tmp)
            project_a = self._repo(root, "project-a")
            project_b = self._repo(root, "project-b")
            mgr = jobs.JobManager(Path(state_tmp))
            srv = server.MCPServer(mgr)

            job_a = self._dispatch(mgr, project_a, task_title="A", batch_id="batch-a", phase="execute")
            job_b1 = self._dispatch(mgr, project_b, task_title="B1", batch_id="batch-b", phase="execute")
            job_b2 = self._dispatch(mgr, project_b, task_title="B2", batch_id="batch-b", phase="verify")
            mgr.wait_or_poll([job_a["job_id"], job_b1["job_id"], job_b2["job_id"]], wait_seconds=5)

            state = srv.handle_request(
                {
                    "jsonrpc": "2.0",
                    "id": 1,
                    "method": "tools/call",
                    "params": {
                        "name": "open_dashboard",
                        "arguments": {"project_root": "__all__"},
                    },
                }
            )["result"]["structuredContent"]

            self.assertEqual(
                state["active_project"],
                {"project_root": "__all__", "project_name": "全部项目"},
            )
            self.assertEqual(
                {job["job_id"] for job in state["jobs"]},
                {job_a["job_id"], job_b1["job_id"], job_b2["job_id"]},
            )
            self.assertEqual(state["summary"]["total"], 3)
            self.assertEqual(
                {batch["batch_id"] for batch in state["batches"]}, {"batch-a", "batch-b"}
            )

            projects = {item["project_root"]: item for item in state["projects"]}
            self.assertEqual(set(projects), {str(project_a.resolve()), str(project_b.resolve())})
            self.assertEqual(projects[str(project_a.resolve())]["total"], 1)
            self.assertEqual(projects[str(project_a.resolve())]["project_name"], "project-a")
            self.assertEqual(projects[str(project_b.resolve())]["total"], 2)
            self.assertEqual(projects[str(project_b.resolve())]["running"], 0)
            self.assertIsNotNone(projects[str(project_b.resolve())]["updated_at"])
            self.assertEqual(projects[str(project_b.resolve())]["updated_at"], state["jobs"][0]["finished_at"])

            # The cross-project view must not hijack the persisted active project.
            context = json.loads(
                (Path(state_tmp) / "active_context.json").read_text(encoding="utf-8")
            )
            self.assertNotEqual(context["project_root"], "__all__")
            self.assertEqual(context["project_root"], str(project_b.resolve()))

    def test_legacy_meta_backfills_project_root(self) -> None:
        with (
            tempfile.TemporaryDirectory() as state_tmp,
            tempfile.TemporaryDirectory() as root_tmp,
        ):
            root = Path(root_tmp)
            project_a = self._repo(root, "project-a")
            project_b = self._repo(root, "project-b")
            mgr = jobs.JobManager(Path(state_tmp))

            def legacy_meta(
                job_id: str,
                *,
                original_cwd: str,
                worktree: dict | None,
            ) -> None:
                job_dir = mgr.jobs_dir / job_id
                job_dir.mkdir()
                (job_dir / "meta.json").write_text(
                    json.dumps(
                        {
                            "job_id": job_id,
                            "executor": "codex",
                            "role": "implementer",
                            "mode": "workspace_write",
                            "status": "completed",
                            "created_at": time.time() - 60,
                            "finished_at": time.time() - 30,
                            "exit_code": 0,
                            "session_id": "legacy",
                            "original_cwd": original_cwd,
                            "effective_cwd": original_cwd,
                            "worktree": worktree,
                            "worktree_status": "isolated" if worktree else "none",
                            "stdout_path": str(job_dir / "stdout.log"),
                            "stderr_path": str(job_dir / "stderr.log"),
                            "last_msg_path": str(job_dir / "last_message.md"),
                        }
                    ),
                    encoding="utf-8",
                )

            legacy_meta(
                "codex-legacy-worktree",
                original_cwd=str(project_a / "nested"),
                worktree={"repo_root": str(project_a), "worktree_root": str(root / "gone-wt")},
            )
            legacy_meta(
                "codex-legacy-original",
                original_cwd=str(project_b),
                worktree=None,
            )
            legacy_meta(
                "codex-legacy-deleted-worktree",
                original_cwd=str(project_b),
                worktree={"worktree_root": str(root / "deleted-worktree")},
            )

            state_a = mgr.get_dashboard_state(project_root=str(project_a))
            self.assertEqual([job["job_id"] for job in state_a["jobs"]], ["codex-legacy-worktree"])
            self.assertEqual(state_a["jobs"][0]["project_root"], str(project_a.resolve()))
            self.assertEqual(state_a["jobs"][0]["project_name"], "project-a")

            state_b = mgr.get_dashboard_state(project_root=str(project_b))
            self.assertEqual(
                {job["job_id"] for job in state_b["jobs"]},
                {"codex-legacy-original", "codex-legacy-deleted-worktree"},
            )
            self.assertEqual(
                {job["project_root"] for job in state_b["jobs"]}, {str(project_b.resolve())}
            )

            persisted = json.loads(
                (mgr.jobs_dir / "codex-legacy-original" / "meta.json").read_text(encoding="utf-8")
            )
            self.assertEqual(persisted["project_root"], str(project_b.resolve()))
            self.assertEqual(persisted["project_name"], "project-b")

    def test_resolve_project_identity_handles_missing_paths(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp:
            missing = Path(state_tmp) / "worktrees" / "codex-gone"
            root, name = jobs.resolve_project_identity(
                missing,
                {"repo_root": str(Path(state_tmp) / "real-project")},
            )
            self.assertEqual(root, str((Path(state_tmp) / "real-project").resolve()))
            self.assertEqual(name, "real-project")

            root, name = jobs.resolve_project_identity(
                missing,
                {"original_cwd": str(Path(state_tmp) / "fallen-back")},
            )
            self.assertEqual(root, str((Path(state_tmp) / "fallen-back").resolve()))
            self.assertEqual(name, "fallen-back")

            root, name = jobs.resolve_project_identity(missing, None)
            self.assertEqual(root, str(missing.resolve()))
            self.assertEqual(name, "codex-gone")


class TestSmartDefaultProjectSelection(unittest.TestCase):
    """`open_side_panel({})` must follow live work, not a stale saved context."""

    def _seed(
        self,
        mgr: jobs.JobManager,
        project: Path,
        job_id: str,
        status: str,
        created_at: float,
    ) -> None:
        job_dir = mgr.jobs_dir / job_id
        job_dir.mkdir()
        root = str(project.resolve())
        mgr._save_meta(
            {
                "job_id": job_id,
                "task_title": job_id,
                "executor": "codex",
                "role": "implementer",
                "mode": "read_only",
                "status": status,
                "created_at": created_at,
                "finished_at": created_at if status != "running" else None,
                "exit_code": 0 if status != "running" else None,
                "session_id": None,
                "project_root": root,
                "project_name": project.name,
                "original_cwd": root,
                "effective_cwd": root,
                "stdout_path": str(job_dir / "stdout.log"),
                "stderr_path": str(job_dir / "stderr.log"),
                "last_msg_path": str(job_dir / "last_message.md"),
            }
        )

    def _open_side_panel(self, srv: server.MCPServer) -> dict:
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
        return resp["result"]["structuredContent"]

    def test_prefers_project_with_running_jobs_over_saved_context(self) -> None:
        with (
            tempfile.TemporaryDirectory() as state_tmp,
            tempfile.TemporaryDirectory() as root_tmp,
        ):
            root = Path(root_tmp)
            project_a = root / "project-a"
            project_b = root / "project-b"
            project_a.mkdir()
            project_b.mkdir()
            mgr = jobs.JobManager(Path(state_tmp))
            srv = server.MCPServer(mgr)
            now = time.time()
            self._seed(mgr, project_a, "a-done", "completed", now - 100)
            self._seed(mgr, project_b, "b-live", "running", now - 50)
            mgr.save_active_context(str(project_a.resolve()), "project-a", None)

            state = self._open_side_panel(srv)
            self.assertEqual(
                state["active_project"]["project_root"], str(project_b.resolve())
            )
            self.assertEqual([job["job_id"] for job in state["jobs"]], ["b-live"])

    def test_saved_context_with_running_jobs_is_kept(self) -> None:
        with (
            tempfile.TemporaryDirectory() as state_tmp,
            tempfile.TemporaryDirectory() as root_tmp,
        ):
            root = Path(root_tmp)
            project_a = root / "project-a"
            project_b = root / "project-b"
            project_a.mkdir()
            project_b.mkdir()
            mgr = jobs.JobManager(Path(state_tmp))
            srv = server.MCPServer(mgr)
            now = time.time()
            self._seed(mgr, project_a, "a-live", "running", now - 10)
            # Another (newer) live project must not steal focus from the saved one.
            self._seed(mgr, project_b, "b-live", "running", now)
            mgr.save_active_context(str(project_a.resolve()), "project-a", None)

            state = self._open_side_panel(srv)
            self.assertEqual(
                state["active_project"]["project_root"], str(project_a.resolve())
            )

    def test_no_context_prefers_most_recently_updated_project(self) -> None:
        with (
            tempfile.TemporaryDirectory() as state_tmp,
            tempfile.TemporaryDirectory() as root_tmp,
        ):
            root = Path(root_tmp)
            project_a = root / "project-a"
            project_b = root / "project-b"
            project_a.mkdir()
            project_b.mkdir()
            mgr = jobs.JobManager(Path(state_tmp))
            srv = server.MCPServer(mgr)
            now = time.time()
            self._seed(mgr, project_a, "a-old", "completed", now - 100)
            self._seed(mgr, project_b, "b-new", "completed", now)
            mgr.active_context_path.unlink(missing_ok=True)

            state = self._open_side_panel(srv)
            self.assertEqual(
                state["active_project"]["project_root"], str(project_b.resolve())
            )

    def test_missing_saved_project_falls_back_to_latest(self) -> None:
        with (
            tempfile.TemporaryDirectory() as state_tmp,
            tempfile.TemporaryDirectory() as root_tmp,
        ):
            root = Path(root_tmp)
            project_b = root / "project-b"
            project_b.mkdir()
            mgr = jobs.JobManager(Path(state_tmp))
            srv = server.MCPServer(mgr)
            self._seed(mgr, project_b, "b-done", "completed", time.time())
            mgr.save_active_context(str(root / "ghost-project"), "ghost", None)

            state = self._open_side_panel(srv)
            self.assertEqual(
                state["active_project"]["project_root"], str(project_b.resolve())
            )


class TestBatchScopingAndTitles(unittest.TestCase):
    """The inline Agent Flow card shows the current batch with accurate pill titles."""

    def _dispatch(self, mgr: jobs.JobManager, proj: Path, **kwargs: object) -> dict:
        cmd = [sys.executable, "-c", "import time; time.sleep(0.02)"]
        with mock.patch("jobs.build_cli_command", return_value=(cmd, None)):
            job = mgr.dispatch_task(executor="codex", prompt="x", cwd=str(proj), **kwargs)
        mgr.wait_or_poll([job["job_id"]], wait_seconds=5)
        return job

    def test_default_scope_is_most_recent_batch(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp, tempfile.TemporaryDirectory() as proj_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            old = self._dispatch(mgr, Path(proj_tmp), task_title="Old", batch_id="batch-old")
            time.sleep(0.02)
            new = self._dispatch(mgr, Path(proj_tmp), task_title="New", batch_id="batch-new")

            state = mgr.get_dashboard_state()
            self.assertEqual(state["batch_scope"], "batch")
            self.assertEqual(state["focus_batch_id"], "batch-new")
            self.assertEqual([job["job_id"] for job in state["jobs"]], [new["job_id"]])
            self.assertEqual(
                {batch["batch_id"] for batch in state["batches"]}, {"batch-old", "batch-new"}
            )
            self.assertNotIn(old["job_id"], {job["job_id"] for job in state["jobs"]})

            all_batches = mgr.get_dashboard_state(batch_id="__all__")
            self.assertEqual(all_batches["batch_scope"], "all")
            self.assertIsNone(all_batches["focus_batch_id"])
            self.assertEqual(
                {job["job_id"] for job in all_batches["jobs"]}, {old["job_id"], new["job_id"]}
            )

    def test_explicit_batch_scope_filters_jobs(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp, tempfile.TemporaryDirectory() as proj_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            old = self._dispatch(mgr, Path(proj_tmp), task_title="Old", batch_id="batch-old")
            self._dispatch(mgr, Path(proj_tmp), task_title="New", batch_id="batch-new")

            state = mgr.get_dashboard_state(batch_id="batch-old")
            self.assertEqual(state["focus_batch_id"], "batch-old")
            self.assertEqual([job["job_id"] for job in state["jobs"]], [old["job_id"]])

    def test_running_job_batch_wins_over_newer_terminal(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp, tempfile.TemporaryDirectory() as proj_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            done = self._dispatch(mgr, Path(proj_tmp), task_title="Done", batch_id="batch-done")
            running = self._dispatch(mgr, Path(proj_tmp), task_title="Running", batch_id="batch-live")
            meta = mgr.load_meta(running["job_id"])
            meta["status"] = "running"
            meta["finished_at"] = None
            meta.pop("pid", None)  # no pid: liveness reconciliation leaves it running
            mgr._save_meta(meta)
            # A newer terminal job must not steal focus from the live batch.
            newer_id = "codex-newer-terminal"
            newer_dir = mgr.jobs_dir / newer_id
            newer_dir.mkdir()
            mgr._save_meta(
                {
                    "job_id": newer_id,
                    "task_title": "Newer",
                    "batch_id": "batch-newer",
                    "executor": "codex",
                    "role": "implementer",
                    "mode": "read_only",
                    "status": "completed",
                    "created_at": time.time() + 5,
                    "finished_at": time.time() + 5,
                    "exit_code": 0,
                    "session_id": None,
                    "effective_cwd": proj_tmp,
                    "stdout_path": str(newer_dir / "stdout.log"),
                    "stderr_path": str(newer_dir / "stderr.log"),
                    "last_msg_path": str(newer_dir / "last_message.md"),
                }
            )

            state = mgr.get_dashboard_state()
            self.assertEqual(state["focus_batch_id"], "batch-live")
            self.assertEqual([job["job_id"] for job in state["jobs"]], [running["job_id"]])
            self.assertTrue(any(job["job_id"] == done["job_id"] for job in state["jobs"]) is False)

    def test_missing_task_title_falls_back_to_prompt_not_generic_label(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp, tempfile.TemporaryDirectory() as proj_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            job_id = "codex-untitled"
            job_dir = mgr.jobs_dir / job_id
            job_dir.mkdir()
            prompt = (
                "[Role: Focused Implementer]\n"
                "Complete the requested implementation cleanly, run relevant verification tests, "
                "and end with a concise summary of changed files and test results.\n\n"
                "#### Build the inline Agent Flow card\n"
                "More detail follows here."
            )
            (job_dir / "prompt.txt").write_text(prompt, encoding="utf-8")
            mgr._save_meta(
                {
                    "job_id": job_id,
                    "executor": "codex",
                    "role": "implementer",
                    "mode": "read_only",
                    "status": "completed",
                    "created_at": time.time(),
                    "finished_at": time.time(),
                    "exit_code": 0,
                    "session_id": None,
                    "effective_cwd": proj_tmp,
                    "stdout_path": str(job_dir / "stdout.log"),
                    "stderr_path": str(job_dir / "stderr.log"),
                    "last_msg_path": str(job_dir / "last_message.md"),
                }
            )
            dashboard_job = mgr._dashboard_job(mgr.load_meta(job_id))
            self.assertEqual(dashboard_job["task_title"], "Build the inline Agent Flow card")

            # Truly empty prompt: role-specific label, never the shared generic fallback.
            empty_id = "codex-empty-prompt"
            empty_dir = mgr.jobs_dir / empty_id
            empty_dir.mkdir()
            (empty_dir / "prompt.txt").write_text("", encoding="utf-8")
            mgr._save_meta(
                {
                    "job_id": empty_id,
                    "executor": "codex",
                    "role": "reviewer",
                    "mode": "read_only",
                    "status": "completed",
                    "created_at": time.time(),
                    "finished_at": time.time(),
                    "exit_code": 0,
                    "session_id": None,
                    "effective_cwd": proj_tmp,
                    "stdout_path": str(empty_dir / "stdout.log"),
                    "stderr_path": str(empty_dir / "stderr.log"),
                    "last_msg_path": str(empty_dir / "last_message.md"),
                }
            )
            self.assertEqual(mgr._dashboard_job(mgr.load_meta(empty_id))["task_title"], "代码审校")

    def test_open_dashboard_persists_resolved_focus_batch(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp, tempfile.TemporaryDirectory() as proj_tmp:
            mgr = jobs.JobManager(Path(state_tmp))
            srv = server.MCPServer(mgr)
            self._dispatch(mgr, Path(proj_tmp), task_title="Solo", batch_id="batch-solo")

            response = srv.handle_request(
                {
                    "jsonrpc": "2.0",
                    "id": 1,
                    "method": "tools/call",
                    "params": {
                        "name": "open_dashboard",
                        "arguments": {"project_root": str(proj_tmp)},
                    },
                }
            )
            assert response is not None
            structured = response["result"]["structuredContent"]
            self.assertEqual(structured["focus_batch_id"], "batch-solo")
            context = json.loads(
                (Path(state_tmp) / "active_context.json").read_text(encoding="utf-8")
            )
            self.assertEqual(context["batch_id"], "batch-solo")


if __name__ == "__main__":
    unittest.main()
