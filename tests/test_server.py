"""Unit and Git-worktree integration tests for local-executors MCP server."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
import threading
import time
import unittest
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
                    "app_get_dashboard_state",
                    "app_job_action",
                },
            )
            self.assertEqual(
                tools_by_name["open_dashboard"]["_meta"]["ui"]["resourceUri"],
                server.DASHBOARD_URI,
            )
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

    def test_resources_list_and_read(self) -> None:
        with tempfile.TemporaryDirectory() as tmp, tempfile.TemporaryDirectory() as ui_tmp:
            html_path = Path(ui_tmp) / "dashboard.html"
            html_path.write_text("<html>dashboard bundle</html>", encoding="utf-8")
            srv = server.MCPServer(jobs.JobManager(Path(tmp)))

            list_resp = srv.handle_request({"jsonrpc": "2.0", "id": 1, "method": "resources/list"})
            assert list_resp is not None
            resource = list_resp["result"]["resources"][0]
            self.assertEqual(resource["uri"], server.DASHBOARD_URI)
            self.assertEqual(resource["mimeType"], "text/html;profile=mcp-app")
            self.assertEqual(resource["_meta"], {"ui": {"prefersBorder": False}})

            with mock.patch.dict(os.environ, {"LOCAL_EXECUTORS_DASHBOARD_HTML": str(html_path)}):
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
            self.assertEqual(contents["text"], "<html>dashboard bundle</html>")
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
                {"LOCAL_EXECUTORS_DASHBOARD_HTML": str(Path(tmp) / "missing.html")},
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
        with mock.patch.dict(
            os.environ,
            {"PLUGIN_DATA": "${PLUGIN_DATA}", "LOCAL_EXECUTORS_STATE_DIR": ""},
        ):
            self.assertEqual(
                server.resolve_state_dir(),
                (Path.home() / ".cache" / "local-executors").resolve(),
            )
        with tempfile.TemporaryDirectory() as tmp:
            with mock.patch.dict(
                os.environ,
                {"PLUGIN_DATA": "${PLUGIN_DATA}", "LOCAL_EXECUTORS_STATE_DIR": tmp},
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
            info = git_ops.create_worktree(repo, wt_dir, "local-exec/test1")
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
            info = git_ops.create_worktree(repo, wt_dir, "local-exec/manual")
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
            info = git_ops.create_worktree(repo, wt_dir, "local-exec/finished")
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


if __name__ == "__main__":
    unittest.main()
