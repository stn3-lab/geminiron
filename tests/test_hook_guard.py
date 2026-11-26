"""Tests for the local-executors PreToolUse anti-context-bloat guard."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import unittest
from pathlib import Path

PLUGIN_DIR = Path(__file__).resolve().parent.parent
GUARD = PLUGIN_DIR / "scripts" / "hook-guard.py"
JOBS_LOG = (
    "/Users/san/.gemini/config/plugins/local-executors/jobs/"
    "claude-101010-abcdef/stdout.log"
)
ARTIFACT = (
    "/Users/san/.gemini/antigravity/brain/"
    "0f1e2d3c-aaaa-bbbb-cccc-ddddeeeeffff/scratch/fix.py"
)


def _payload(tool: str, args: dict) -> dict:
    return {
        "toolCall": {"id": "toolu_01", "name": tool, "args": args},
        "hookEventName": "PreToolUse",
    }


def _run_hook(raw_input: str, env_overrides: dict[str, str] | None = None):
    env = os.environ.copy()
    env.pop("AGY_DIRECT_EDIT_EMERGENCY", None)
    if env_overrides:
        env.update(env_overrides)
    proc = subprocess.run(
        [sys.executable, str(GUARD)],
        input=raw_input,
        capture_output=True,
        text=True,
        timeout=20,
        env=env,
    )
    try:
        output = json.loads(proc.stdout or "{}")
    except json.JSONDecodeError:
        output = {"_unparsable": proc.stdout}
    return proc, output


def _run_payload(payload: dict, env_overrides: dict[str, str] | None = None):
    return _run_hook(json.dumps(payload), env_overrides)


class TestHookGuard(unittest.TestCase):
    def assertDenied(self, payload: dict, env_overrides: dict[str, str] | None = None):
        proc, output = _run_payload(payload, env_overrides)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertEqual(output.get("decision"), "deny", output)
        self.assertTrue(output.get("reason"), output)
        return output

    def assertAllowed(self, payload: dict, env_overrides: dict[str, str] | None = None):
        proc, output = _run_payload(payload, env_overrides)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertNotEqual(output.get("decision"), "deny", output)
        return output

    def test_denies_read_file_of_stdout_log(self) -> None:
        output = self.assertDenied(_payload("read_file", {"Path": JOBS_LOG}))
        self.assertIn("get_task_details", output["reason"])
        self.assertIn("wait_jobs.py", output["reason"])

    def test_denies_view_file_of_stderr_log_camel_case(self) -> None:
        stderr_log = JOBS_LOG.replace("stdout.log", "stderr.log")
        self.assertDenied(_payload("view_file", {"path": stderr_log}))

    def test_denies_cat_stdout_log_via_run_command(self) -> None:
        output = self.assertDenied(
            _payload("run_command", {"CommandLine": f"cat {JOBS_LOG}"})
        )
        self.assertIn("stdout.log", output["reason"])

    def test_denies_tail_stdout_log_via_run_command_camel_case(self) -> None:
        self.assertDenied(
            _payload("run_command", {"commandLine": f"tail -n 200 {JOBS_LOG}"})
        )

    def test_denies_edit_file_on_python_source(self) -> None:
        output = self.assertDenied(
            _payload(
                "edit_file",
                {"Path": "/Users/san/Project/stn3/local-executors/server/jobs.py"},
            )
        )
        self.assertIn("dispatch_task", output["reason"])

    def test_denies_write_file_on_typescript_source(self) -> None:
        self.assertDenied(
            _payload(
                "write_file",
                {"path": "/Users/san/Project/stn3/local-executors/ui/src/flow.ts"},
            )
        )

    def test_denies_write_to_file_on_typescript_source(self) -> None:
        self.assertDenied(
            _payload(
                "write_to_file",
                {"path": "/Users/san/Project/stn3/local-executors/ui/src/flow.ts"},
            )
        )

    def test_denies_normalized_write_to_file_tool_name(self) -> None:
        self.assertDenied(
            _payload(
                "WriteToFile",
                {"path": "/Users/san/Project/stn3/local-executors/server/wait_jobs.py"},
            )
        )

    def test_allows_artifact_writes_under_brain(self) -> None:
        self.assertAllowed(_payload("write_file", {"Path": ARTIFACT}))
        self.assertAllowed(_payload("edit_file", {"path": ARTIFACT}))

    def test_allows_antigravity_cli_brain_artifacts(self) -> None:
        artifact = ARTIFACT.replace("/antigravity/brain/", "/antigravity-cli/brain/")
        self.assertAllowed(_payload("write_to_file", {"path": artifact}))

    def test_denies_chained_command_that_mentions_wait_jobs(self) -> None:
        self.assertDenied(
            _payload(
                "run_command",
                {"CommandLine": "cat jobs/x/stdout.log; echo wait_jobs.py"},
            )
        )

    def test_denies_unlisted_reader_of_stdout_log(self) -> None:
        self.assertDenied(
            _payload("run_command", {"CommandLine": "jq . jobs/x/stdout.log"})
        )

    def test_allows_wait_jobs_waiter_in_run_command(self) -> None:
        self.assertAllowed(
            _payload(
                "run_command",
                {
                    "CommandLine": (
                        "python3 ~/.gemini/config/plugins/local-executors/"
                        "server/wait_jobs.py claude-101010-abcdef"
                    )
                },
            )
        )

    def test_allows_ordinary_source_read(self) -> None:
        self.assertAllowed(
            _payload(
                "read_file",
                {"Path": "/Users/san/Project/stn3/local-executors/README.md"},
            )
        )

    def test_emergency_env_bypasses_edit_guard(self) -> None:
        self.assertAllowed(
            _payload(
                "edit_file",
                {"Path": "/Users/san/Project/stn3/local-executors/server/jobs.py"},
            ),
            env_overrides={"AGY_DIRECT_EDIT_EMERGENCY": "1"},
        )

    def test_fails_open_on_malformed_json(self) -> None:
        proc, output = _run_hook("{this is not json")
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertEqual(output, {"decision": "allow"})

    def test_fails_open_on_empty_input(self) -> None:
        proc, output = _run_hook("")
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertEqual(output, {"decision": "allow"})


if __name__ == "__main__":
    unittest.main()
