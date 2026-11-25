"""Unit and Git-worktree integration tests for local-executors MCP server."""

from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

PLUGIN_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PLUGIN_DIR / "server"))

import git_ops  # noqa: E402
import jobs  # noqa: E402
import server  # noqa: E402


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
            )
            self.assertIsNone(c_stdin)
            self.assertIn("--restricted", c_cmd)
            self.assertIn("--resume", c_cmd)
            self.assertIn("sess-123", c_cmd)
            self.assertTrue(any(arg.startswith("Task:\n-") for arg in c_cmd))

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
            self.assertIn("tools", init_resp["result"]["capabilities"])

            notif_resp = srv.handle_request({"jsonrpc": "2.0", "method": "notifications/initialized"})
            self.assertIsNone(notif_resp)

            list_resp = srv.handle_request({"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}})
            assert list_resp is not None
            tool_names = {t["name"] for t in list_resp["result"]["tools"]}
            self.assertEqual(
                tool_names,
                {"dispatch_task", "wait_or_poll", "resume_task", "get_task_details", "merge_worktree", "manage_job"},
            )

    def test_async_dispatch_and_poll_with_fake_cli(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp, tempfile.TemporaryDirectory() as proj_tmp:
            proj = Path(proj_tmp)
            mgr = jobs.JobManager(Path(state_tmp))
            srv = server.MCPServer(mgr)

            fake_json = json.dumps({"session_id": "claude-sess-42", "result": "Exploration complete."})
            fake_cmd = [sys.executable, "-c", f"import sys; print({fake_json!r})"]

            with mock.patch("jobs.build_cli_command", return_value=(fake_cmd, None)):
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


class TestGitWorktreeWorkflow(unittest.TestCase):
    def test_create_apply_and_cleanup_worktree(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            repo = root / "repo"
            repo.mkdir()
            subprocess.run(["git", "init"], cwd=repo, check=True, capture_output=True)
            subprocess.run(["git", "config", "user.email", "test@example.com"], cwd=repo, check=True)
            subprocess.run(["git", "config", "user.name", "Tester"], cwd=repo, check=True)
            (repo / "app.txt").write_text("v1\n", encoding="utf-8")
            subprocess.run(["git", "add", "app.txt"], cwd=repo, check=True)
            subprocess.run(["git", "commit", "-m", "init"], cwd=repo, check=True, capture_output=True)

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


if __name__ == "__main__":
    unittest.main()
