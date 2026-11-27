"""Unit tests for the Context & Usage monitor (server/context_monitor.py)."""

from __future__ import annotations

import json
import os
import sys
import tempfile
import unittest
from datetime import datetime, timedelta
from pathlib import Path

PLUGIN_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PLUGIN_DIR / "server"))

import context_monitor  # noqa: E402
import jobs  # noqa: E402
import server  # noqa: E402

NOW = datetime(2026, 11, 27, 12, 0, 0).astimezone()


def _iso(dt: datetime) -> str:
    return dt.astimezone().isoformat().replace("+00:00", "Z")


def _write_transcript(root: Path, conv_id: str, steps: list[dict]) -> Path:
    path = root / "brain" / conv_id / ".system_generated" / "logs" / "transcript.jsonl"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(json.dumps(step, ensure_ascii=False) for step in steps) + "\n", encoding="utf-8")
    return path


def _model_step(index: int, when: datetime, input_tokens: int, cache_tokens: int, **extra) -> dict:
    step = {
        "step_index": index,
        "source": "MODEL",
        "type": "PLANNER_RESPONSE",
        "status": "DONE",
        "created_at": _iso(when),
        "model": "gemini-4-hydrogen-tiered-high",
        "input_tokens": input_tokens,
        "cache_read_tokens": cache_tokens,
        "output_tokens": 100,
        "content": "Worked on the task.",
    }
    step.update(extra)
    return step


def _setup_dirs(base: Path) -> tuple[Path, Path, Path]:
    antigravity = base / "antigravity"
    plugins = base / "plugins"
    state = base / "state"
    for path in (antigravity / "brain", antigravity / "mcp", antigravity / "builtin" / "skills", plugins, state / "jobs"):
        path.mkdir(parents=True, exist_ok=True)
    return antigravity, plugins, state


class TestTranscriptParsing(unittest.TestCase):
    def test_parse_steps_turns_and_checkpoint_window(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            antigravity, plugins, state = _setup_dirs(base)
            start = NOW - timedelta(minutes=30)
            steps = [
                {"step_index": 0, "source": "USER_EXPLICIT", "type": "USER_INPUT",
                 "created_at": _iso(start), "content": "请帮我修复这个 bug"},
                _model_step(1, start + timedelta(seconds=5), 2000, 0),
                _model_step(2, start + timedelta(seconds=20), 2400, 4000),
                {"step_index": 3, "source": "MODEL", "type": "GENERIC",
                 "created_at": _iso(start + timedelta(seconds=25)), "content": "tool output"},
                {"step_index": 4, "source": "SYSTEM", "type": "CHECKPOINT",
                 "created_at": _iso(start + timedelta(minutes=2)),
                 "input_tokens": 5000, "cache_read_tokens": 50000, "output_tokens": 900,
                 "content": "Summary of the compacted conversation."},
                _model_step(5, start + timedelta(minutes=5), 3000, 55000),
                _model_step(6, start + timedelta(minutes=6), 20000, 0),
            ]
            _write_transcript(antigravity, "conv-a", steps)
            monitor = context_monitor.ContextMonitor(antigravity, plugins, state, clock=lambda: NOW)
            payload = monitor.snapshot("conv-a", "5h", None)
            context = payload["context"]

            self.assertEqual(context["compaction_count"], 1)
            self.assertIsNotNone(context["last_compaction_at"])
            turns = context["turns"]
            self.assertEqual([turn["kind"] for turn in turns], ["turn", "turn", "checkpoint", "turn", "turn"])
            self.assertEqual([turn["turn_number"] for turn in turns], [1, 2, 2, 3, 4])

            checkpoint = turns[2]
            self.assertEqual(checkpoint["label"], "上下文压缩检查点")
            self.assertGreater(turns[1]["gap_sec"], 0)
            self.assertAlmostEqual(turns[1]["cache_hit_rate"], round(4000 / 6400, 4))
            # Only post-checkpoint turns live in the active window.
            self.assertEqual([turn["in_active_window"] for turn in turns], [False, False, True, True, True])
            self.assertTrue(turns[4]["is_cold_start"])
            self.assertEqual(turns[4]["input_tokens"], 20000)
            self.assertFalse(turns[3]["is_cold_start"])
            self.assertEqual(context["turn_summary"]["active_turns"], 2)
            self.assertEqual(context["turn_summary"]["active_cold_starts"], 1)
            self.assertEqual(context["turn_summary"]["all_turns"], 4)
            self.assertTrue(context["turn_summary"]["latest_is_cold_start"])
            self.assertEqual(payload["active_conversation_id"], "conv-a")
            self.assertEqual(payload["conversations"][0]["id"], "conv-a")

    def test_annotation_title_and_malformed_lines(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            antigravity, plugins, state = _setup_dirs(base)
            path = _write_transcript(
                antigravity,
                "conv-b",
                [_model_step(0, NOW - timedelta(minutes=5), 1200, 0)],
            )
            with path.open("a", encoding="utf-8") as handle:
                handle.write("not json\n")
            annotations = antigravity / "annotations"
            annotations.mkdir(parents=True, exist_ok=True)
            (annotations / "conv-b.pbtxt").write_text(
                'title:"Fix \\"quoted\\" title" last_user_view_time:{seconds:1}', encoding="utf-8"
            )
            monitor = context_monitor.ContextMonitor(antigravity, plugins, state, clock=lambda: NOW)
            payload = monitor.snapshot(None, "5h", None)
            self.assertEqual(payload["conversations"][0]["title"], 'Fix "quoted" title')

    def test_title_falls_back_to_user_snippet(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            antigravity, plugins, state = _setup_dirs(base)
            _write_transcript(
                antigravity,
                "conv-c",
                [
                    {"step_index": 0, "source": "USER_EXPLICIT", "type": "USER_INPUT",
                     "created_at": _iso(NOW - timedelta(minutes=9)), "content": "Implement the context monitor panel"},
                    _model_step(1, NOW - timedelta(minutes=8), 1500, 900),
                ],
            )
            monitor = context_monitor.ContextMonitor(antigravity, plugins, state, clock=lambda: NOW)
            payload = monitor.snapshot("auto", "5h", None)
            self.assertEqual(payload["conversations"][0]["title"], "Implement the context monitor panel")

    def test_incremental_cache_invalidates_on_growth(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            antigravity, plugins, state = _setup_dirs(base)
            path = _write_transcript(antigravity, "conv-d", [_model_step(0, NOW - timedelta(minutes=4), 1000, 0)])
            monitor = context_monitor.ContextMonitor(antigravity, plugins, state, clock=lambda: NOW)
            first = monitor.snapshot("conv-d", "5h", None)
            self.assertEqual(len(first["context"]["turns"]), 1)

            calls = {"count": 0}
            original = monitor._parse_transcript

            def counting(*args, **kwargs):
                calls["count"] += 1
                return original(*args, **kwargs)

            monitor._parse_transcript = counting  # type: ignore[method-assign]
            monitor.snapshot("conv-d", "5h", None)
            self.assertEqual(calls["count"], 0)

            with path.open("a", encoding="utf-8") as handle:
                handle.write(json.dumps(_model_step(1, NOW - timedelta(minutes=1), 2000, 3000)) + "\n")
            refreshed = monitor.snapshot("conv-d", "5h", None)
            self.assertEqual(calls["count"], 1)
            self.assertEqual(len(refreshed["context"]["turns"]), 2)


class TestContextBuckets(unittest.TestCase):
    def _fixture(self, base: Path) -> tuple[context_monitor.ContextMonitor, Path, Path, Path]:
        antigravity, plugins, state = _setup_dirs(base)
        server_dir = antigravity / "mcp" / "local-executors_bridge"
        server_dir.mkdir(parents=True)
        for index in range(4):
            (server_dir / f"tool_{index}.json").write_text(
                json.dumps({"name": f"tool_{index}", "description": "x" * 400, "parameters": {"type": "object"}}),
                encoding="utf-8",
            )
        skill_dir = antigravity / "builtin" / "skills" / "alpha"
        skill_dir.mkdir(parents=True)
        skill_path = skill_dir / "SKILL.md"
        skill_path.write_text("---\nname: alpha\ndescription: does alpha things\n---\n" + "body " * 200, encoding="utf-8")
        other_skill = antigravity / "builtin" / "skills" / "beta"
        other_skill.mkdir(parents=True)
        (other_skill / "SKILL.md").write_text("---\nname: beta\ndescription: does beta things\n---\nbody\n", encoding="utf-8")

        rule_dir = plugins / "local-executors" / "rules"
        rule_dir.mkdir(parents=True)
        (rule_dir / "AGENTS.md").write_text("Rule text " * 50, encoding="utf-8")

        project = base / "project"
        project.mkdir()
        (project / "AGENTS.md").write_text("Workspace rule " * 40, encoding="utf-8")

        start = NOW - timedelta(minutes=20)
        first_user = "Please implement the context monitor panel for the dashboard"
        steps = [
            {"step_index": 0, "source": "USER_EXPLICIT", "type": "USER_INPUT",
             "created_at": _iso(start), "content": first_user},
            _model_step(
                1,
                start + timedelta(seconds=3),
                40_000,
                120_000,
                tool_calls=[
                    {"name": "call_mcp_tool", "args": {"ServerName": '"local-executors_bridge"', "ToolName": '"tool_0"'}},
                    {"name": "read_file", "args": {"Path": json.dumps(str(skill_path))}},
                ],
            ),
            _model_step(2, start + timedelta(seconds=30), 5_000, 150_000),
            {"step_index": 3, "source": "SYSTEM", "type": "SYSTEM_MESSAGE",
             "created_at": _iso(start + timedelta(minutes=1)),
             "content": 'MCP tool result: {"tool": "tool_1"} workspaceUris: ["file://' + str(project) + '"]'},
            _model_step(4, NOW - timedelta(minutes=5), 4_000, 160_600),
        ]
        _write_transcript(antigravity, "conv-e", steps)
        monitor = context_monitor.ContextMonitor(antigravity, plugins, state, clock=lambda: NOW)
        return monitor, project, skill_path, server_dir

    def test_buckets_reconcile_and_details_expand(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            monitor, project, skill_path, server_dir = self._fixture(Path(tmp))
            payload = monitor.snapshot("conv-e", "5h", str(project))
            context = payload["context"]

            expected_total = 4_000 + 160_600
            self.assertEqual(context["total_used_tokens"], expected_total)
            self.assertEqual(context["window_limit"], 1_000_000)
            self.assertEqual(sum(bucket["tokens"] for bucket in context["buckets"]), expected_total)
            self.assertEqual(context["autocompact_buffer_tokens"], 50_000)
            self.assertEqual(
                context["free_space_tokens"], max(0, 1_000_000 - expected_total - 50_000)
            )

            keys = [bucket["key"] for bucket in context["buckets"]]
            self.assertEqual(
                keys,
                ["messages", "system_prompt", "system_tools", "mcp_tools", "skills", "memory_files"],
            )
            by_key = {bucket["key"]: bucket for bucket in context["buckets"]}
            self.assertFalse(by_key["messages"]["estimated"])
            self.assertTrue(by_key["system_prompt"]["estimated"])
            self.assertTrue(by_key["mcp_tools"]["expandable"])

            mcp_details = context["details"]["mcp_tools"]
            self.assertEqual(mcp_details["total_count"], 4)
            self.assertEqual(mcp_details["loaded_count"], 1)
            self.assertEqual(len(mcp_details["servers"]), 1)
            self.assertEqual(mcp_details["servers"][0]["loaded_tools"], 1)
            self.assertEqual(by_key["mcp_tools"]["tokens"], mcp_details["servers"][0]["loaded_tokens"])

            skills = context["details"]["skills"]
            self.assertEqual(skills["total_count"], 2)
            self.assertEqual(skills["loaded_count"], 1)
            loaded = [item for item in skills["items"] if item["loaded"]]
            self.assertEqual(loaded[0]["name"], "alpha")
            self.assertEqual(loaded[0]["source"], "builtin")
            self.assertEqual(by_key["skills"]["tokens"], context["details"]["skills"]["loaded_count"] and by_key["skills"]["tokens"])

            memory = context["details"]["memory_files"]
            kinds = {item["kind"] for item in memory["items"]}
            self.assertIn("rule", kinds)
            self.assertIn("workspace", kinds)
            self.assertEqual(memory["total_count"], len(memory["items"]))

            deferred = {item["key"]: item for item in context["deferred"]}
            self.assertEqual(deferred["mcp_tools_deferred"]["count"], 3)
            self.assertGreater(deferred["mcp_tools_deferred"]["tokens"], 0)
            self.assertEqual(deferred["skills_unloaded"]["count"], 1)
            self.assertGreater(deferred["skills_unloaded"]["tokens"], 0)

    def test_context_window_override_and_claude_limit(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            monitor, project, _, _ = self._fixture(Path(tmp))
            monitor.update_settings({"context_window_override": 250_000})
            payload = monitor.snapshot("conv-e", "5h", str(project))
            self.assertEqual(payload["context"]["window_limit"], 250_000)
            self.assertEqual(payload["context"]["autocompact_buffer_tokens"], 12_500)
            self.assertEqual(
                context_monitor._window_limit_for("claude-sonnet-4", 0), 200_000
            )
            self.assertEqual(context_monitor._window_limit_for("claude-sonnet-4", 500_000), 500_000)

    def test_unloaded_mcp_not_counted_as_loaded(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            monitor, _, _, _ = self._fixture(Path(tmp))
            monitor.update_settings({"context_window_override": 0})
            payload = monitor.snapshot("conv-e", "5h", None)
            servers = payload["context"]["details"]["mcp_tools"]["servers"]
            loaded = [tool for tool in servers[0]["tools"] if tool["loaded"]]
            self.assertEqual([tool["name"] for tool in loaded], ["tool_0"])


class TestAlerts(unittest.TestCase):
    def _monitor(self, base: Path, total: int, idle_minutes: float) -> context_monitor.ContextMonitor:
        antigravity, plugins, state = _setup_dirs(base)
        start = NOW - timedelta(minutes=idle_minutes + 5)
        steps = [
            _model_step(0, start, 1000, 0),
            _model_step(1, NOW - timedelta(minutes=idle_minutes), max(0, total - 1000), 1000),
        ]
        _write_transcript(antigravity, "conv-alert", steps)
        return context_monitor.ContextMonitor(antigravity, plugins, state, clock=lambda: NOW)

    def test_warning_threshold(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            monitor = self._monitor(Path(tmp), 160_000, 5)
            alerts = monitor.snapshot("conv-alert", "5h", None)["alerts"]
            ids = {alert["id"] for alert in alerts}
            self.assertIn("context_warning", ids)
            self.assertNotIn("context_critical", ids)

    def test_critical_threshold(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            monitor = self._monitor(Path(tmp), 360_000, 5)
            alerts = monitor.snapshot("conv-alert", "5h", None)["alerts"]
            critical = [alert for alert in alerts if alert["id"] == "context_critical"]
            self.assertEqual(len(critical), 1)
            self.assertEqual(critical[0]["severity"], "critical")
            self.assertIn("/compact", critical[0]["title"])

    def test_cold_start_alert(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            antigravity, plugins, state = _setup_dirs(Path(tmp))
            steps = [
                _model_step(0, NOW - timedelta(minutes=8), 1000, 0),
                _model_step(1, NOW - timedelta(minutes=6), 5_000, 20_000),
                _model_step(2, NOW - timedelta(minutes=2), 30_000, 0),
            ]
            _write_transcript(antigravity, "conv-cold", steps)
            monitor = context_monitor.ContextMonitor(antigravity, plugins, state, clock=lambda: NOW)
            alerts = monitor.snapshot("conv-cold", "5h", None)["alerts"]
            cold = [alert for alert in alerts if alert["id"] == "cold_start_latest"]
            self.assertEqual(len(cold), 1)
            self.assertEqual(cold[0]["severity"], "warning")
            self.assertIn("30,000", cold[0]["detail"])

    def test_cache_ttl_risk_alert(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            monitor = self._monitor(Path(tmp), 200_000, 10)
            alerts = monitor.snapshot("conv-alert", "5h", None)["alerts"]
            ttl = [alert for alert in alerts if alert["id"] == "cache_ttl_risk"]
            self.assertEqual(len(ttl), 1)
            self.assertIn("静默", ttl[0]["title"])
            self.assertIn(ttl[0]["severity"], ("info", "warning"))

    def test_no_ttl_alert_when_light_or_stale(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            light = self._monitor(Path(tmp), 50_000, 10)
            self.assertNotIn(
                "cache_ttl_risk", {alert["id"] for alert in light.snapshot("conv-alert", "5h", None)["alerts"]}
            )
        with tempfile.TemporaryDirectory() as tmp:
            stale = self._monitor(Path(tmp), 200_000, 90)
            self.assertNotIn(
                "cache_ttl_risk", {alert["id"] for alert in stale.snapshot("conv-alert", "5h", None)["alerts"]}
            )


class TestUsageAggregation(unittest.TestCase):
    def _build(self, base: Path) -> tuple[context_monitor.ContextMonitor, Path, Path, Path]:
        antigravity, plugins, state = _setup_dirs(base)
        # Two conversations: one fresh, one older than 7 days.
        fresh_start = NOW - timedelta(hours=2)
        _write_transcript(
            antigravity,
            "conv-fresh",
            [
                _model_step(0, fresh_start, 100_000, 0),
                _model_step(1, fresh_start + timedelta(minutes=5), 3_000, 200_000),
                _model_step(2, NOW - timedelta(minutes=30), 20_000, 0),
            ],
        )
        old_start = NOW - timedelta(days=9)
        _write_transcript(
            antigravity,
            "conv-old",
            [
                _model_step(0, old_start, 50_000, 0),
                _model_step(1, old_start + timedelta(minutes=2), 40_000, 10_000),
            ],
        )
        return context_monitor.ContextMonitor(antigravity, plugins, state, clock=lambda: NOW), antigravity, plugins, state

    def test_window_filters_and_model_rollup(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            monitor, antigravity, plugins, state = self._build(Path(tmp))
            five_h = monitor.snapshot(None, "5h", None)["usage"]["gemini"]
            self.assertEqual(five_h["calls"], 3)
            self.assertEqual(five_h["uncached_input_tokens"], 123_000)
            self.assertEqual(five_h["cached_input_tokens"], 200_000)
            self.assertEqual(five_h["total_prompt_tokens"], 323_000)
            self.assertEqual(five_h["total_tokens"], 323_300)
            self.assertEqual(five_h["by_model"][0]["model"], "gemini-4-hydrogen-tiered-high")
            self.assertEqual(five_h["by_model"][0]["tier"], "high")
            # Turn 3 is a cold start after a warm turn (uncached >= 15000, cache 0).
            self.assertEqual(five_h["cold_start_count"], 1)
            self.assertEqual(five_h["cold_start_tokens"], 20_000)
            self.assertAlmostEqual(five_h["cold_start_share"], round(20_000 / 123_000, 4))
            self.assertEqual(len(five_h["by_conversation"]), 1)
            self.assertEqual(five_h["by_conversation"][0]["conversation_id"], "conv-fresh")
            self.assertEqual(len(five_h["timeline"]), 6)  # hourly buckets across the 5h span

            all_usage = monitor.snapshot(None, "all", None)["usage"]["gemini"]
            self.assertEqual(all_usage["calls"], 5)
            self.assertEqual(all_usage["uncached_input_tokens"], 213_000)
            self.assertEqual(len(all_usage["by_conversation"]), 2)

    def test_since_reset_weekly_and_custom(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            monitor, _, _, _ = self._build(Path(tmp))
            # 2026-11-27 is a Friday; reset at Friday 06:00 is today.
            payload = monitor.snapshot(None, "since_reset", None)
            self.assertEqual(payload["window"], "since_reset")
            self.assertIn("周五 06:00", payload["window_label"])
            start = datetime.fromisoformat(payload["window_start_iso"])
            self.assertEqual(start.weekday(), 4)
            self.assertEqual(start.hour, 6)
            self.assertLessEqual(start, NOW)
            self.assertGreater(start, NOW - timedelta(days=7))
            self.assertEqual(payload["usage"]["gemini"]["calls"], 3)

            custom = (NOW - timedelta(days=9, hours=1)).isoformat()
            monitor.update_settings({"reset_mode": "custom", "custom_reset_iso": custom})
            custom_payload = monitor.snapshot(None, "since_reset", None)
            self.assertIn("自自定义重置起", custom_payload["window_label"])
            self.assertEqual(custom_payload["usage"]["gemini"]["calls"], 5)

    def test_today_window_starts_at_local_midnight(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            monitor, _, _, _ = self._build(Path(tmp))
            payload = monitor.snapshot(None, "today", None)
            self.assertEqual(payload["window_label"], "今天")
            start = datetime.fromisoformat(payload["window_start_iso"])
            self.assertEqual((start.hour, start.minute, start.second), (0, 0, 0))
            self.assertEqual(start.date(), NOW.date())

    def test_seven_days_excludes_old(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            monitor, _, _, _ = self._build(Path(tmp))
            usage = monitor.snapshot(None, "7d", None)["usage"]["gemini"]
            self.assertEqual(usage["calls"], 3)
            self.assertEqual(len(usage["timeline"]), 8)  # 7 days + today, daily buckets

    def test_timeline_uses_daily_buckets_for_long_spans(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            monitor, _, _, _ = self._build(Path(tmp))
            timeline = monitor.snapshot(None, "all", None)["usage"]["gemini"]["timeline"]
            keys = [bucket["bucket_key"] for bucket in timeline]
            self.assertTrue(all(len(key) == 10 for key in keys))
            self.assertEqual(sum(bucket["calls"] for bucket in timeline), 5)


class TestExecutorUsage(unittest.TestCase):
    def _write_job(self, state: Path, job_id: str, executor: str, created: datetime, meta_extra: dict, stdout: str = "") -> Path:
        job_dir = state / "jobs" / job_id
        job_dir.mkdir(parents=True)
        stdout_path = job_dir / "stdout.log"
        stdout_path.write_text(stdout, encoding="utf-8")
        meta = {
            "job_id": job_id,
            "executor": executor,
            "status": "completed",
            "created_at": created.timestamp(),
            "stdout_path": str(stdout_path),
        }
        meta.update(meta_extra)
        (job_dir / "meta.json").write_text(json.dumps(meta), encoding="utf-8")
        return job_dir

    def test_executor_aggregation_with_backfill(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            antigravity, plugins, state = _setup_dirs(base)
            _write_transcript(antigravity, "conv-x", [_model_step(0, NOW - timedelta(hours=1), 1000, 0)])
            self._write_job(
                state,
                "claude-1",
                "claude",
                NOW - timedelta(minutes=40),
                {
                    "telemetry": {
                        "input_tokens": 1_000_000,
                        "cached_input_tokens": 900_000,
                        "output_tokens": 10_000,
                        "total_tokens": 1_010_000,
                        "cost_usd": 1.5,
                        "has_data": True,
                    }
                },
            )
            # Legacy job without telemetry: backfilled from stdout.
            legacy_stdout = "\n".join(
                [
                    json.dumps(
                        {
                            "type": "result",
                            "usage": {
                                "input_tokens": 20_000,
                                "cache_read_input_tokens": 100_000,
                                "cache_creation_input_tokens": 0,
                                "output_tokens": 2_000,
                            },
                            "total_cost_usd": 0.4,
                            "num_turns": 3,
                        }
                    )
                ]
            )
            self._write_job(state, "claude-legacy", "claude", NOW - timedelta(minutes=20), {}, legacy_stdout)
            # Outside window.
            self._write_job(
                state,
                "claude-old",
                "claude",
                NOW - timedelta(days=10),
                {"telemetry": {"input_tokens": 5_000_000, "total_tokens": 5_000_000, "has_data": True}},
            )
            # job.json legacy filename.
            legacy_dir = state / "jobs" / "codex-legacy"
            legacy_dir.mkdir(parents=True)
            (legacy_dir / "stdout.log").write_text(
                "\n".join(
                    [
                        json.dumps({"type": "turn.completed", "usage": {"input_tokens": 50_000, "cached_input_tokens": 40_000, "output_tokens": 1_000}}),
                        json.dumps({"type": "turn.completed", "usage": {"input_tokens": 50_000, "cached_input_tokens": 45_000, "output_tokens": 1_000}}),
                    ]
                ),
                encoding="utf-8",
            )
            (legacy_dir / "job.json").write_text(
                json.dumps(
                    {
                        "job_id": "codex-legacy",
                        "executor": "codex",
                        "created_at": (NOW - timedelta(minutes=10)).timestamp(),
                        "stdout_path": str(legacy_dir / "stdout.log"),
                    }
                ),
                encoding="utf-8",
            )
            # Standalone file outside state_dir/jobs must never be counted.
            outside = base / "outside.json"
            outside.write_text(
                json.dumps({"executor": "claude", "created_at": NOW.timestamp(), "telemetry": {"total_tokens": 99_000_000}}),
                encoding="utf-8",
            )

            monitor = context_monitor.ContextMonitor(antigravity, plugins, state, clock=lambda: NOW)
            executors = monitor.snapshot(None, "5h", None)["usage"]["executors"]
            self.assertEqual(executors["total_jobs"], 3)
            self.assertEqual(executors["offloaded_total_tokens"], 1_010_000 + 122_000 + 102_000)
            self.assertEqual(executors["cached_input_tokens"], 900_000 + 100_000 + 85_000)
            self.assertEqual(executors["output_tokens"], 10_000 + 2_000 + 2_000)
            self.assertAlmostEqual(executors["cost_usd"], 1.9)
            by_executor = {row["executor"]: row for row in executors["by_executor"]}
            self.assertEqual(by_executor["claude"]["jobs"], 2)
            self.assertEqual(by_executor["codex"]["jobs"], 1)
            self.assertGreater(by_executor["codex"]["total_tokens"], 0)

    def test_backfill_is_cached_by_signature(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            antigravity, plugins, state = _setup_dirs(base)
            self._write_job(state, "claude-1", "claude", NOW - timedelta(minutes=5), {}, "")
            monitor = context_monitor.ContextMonitor(antigravity, plugins, state, clock=lambda: NOW)
            monitor.snapshot(None, "5h", None)
            calls = {"count": 0}
            original = context_monitor._telemetry.analyze_stdout

            def counting(*args, **kwargs):
                calls["count"] += 1
                return original(*args, **kwargs)

            context_monitor._telemetry.analyze_stdout = counting
            try:
                monitor.snapshot(None, "5h", None)
            finally:
                context_monitor._telemetry.analyze_stdout = original
            self.assertEqual(calls["count"], 0)


class TestSettings(unittest.TestCase):
    def test_defaults_and_persistence(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            antigravity, plugins, state = _setup_dirs(Path(tmp))
            monitor = context_monitor.ContextMonitor(antigravity, plugins, state, clock=lambda: NOW)
            self.assertEqual(monitor.load_settings(), context_monitor.DEFAULT_SETTINGS)

            updated = monitor.update_settings(
                {
                    "compact_warn_tokens": 200_000,
                    "reset_mode": "weekly",
                    "weekly_reset_weekday": 3,
                    "weekly_reset_hour": 7,
                    "context_window_override": 500_000,
                }
            )
            self.assertEqual(updated["compact_warn_tokens"], 200_000)
            self.assertEqual(updated["weekly_reset_weekday"], 3)
            self.assertTrue((state / "monitor_settings.json").is_file())

            reloaded = context_monitor.ContextMonitor(antigravity, plugins, state, clock=lambda: NOW)
            self.assertEqual(reloaded.load_settings()["context_window_override"], 500_000)

    def test_validation_clamps_out_of_range(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            antigravity, plugins, state = _setup_dirs(Path(tmp))
            monitor = context_monitor.ContextMonitor(antigravity, plugins, state, clock=lambda: NOW)
            updated = monitor.update_settings(
                {
                    "compact_warn_tokens": 5,
                    "weekly_reset_weekday": 99,
                    "weekly_reset_hour": -4,
                    "context_window_override": 9_999_999,
                    "reset_mode": "bogus",
                }
            )
            self.assertEqual(updated["compact_warn_tokens"], 20_000)
            self.assertEqual(updated["weekly_reset_weekday"], 6)
            self.assertEqual(updated["weekly_reset_hour"], 0)
            self.assertEqual(updated["context_window_override"], 2_000_000)
            self.assertEqual(updated["reset_mode"], "weekly")

    def test_corrupt_settings_fall_back_to_defaults(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            antigravity, plugins, state = _setup_dirs(Path(tmp))
            (state / "monitor_settings.json").write_text("{not json", encoding="utf-8")
            monitor = context_monitor.ContextMonitor(antigravity, plugins, state, clock=lambda: NOW)
            self.assertEqual(monitor.load_settings(), context_monitor.DEFAULT_SETTINGS)


class TestConversationSelection(unittest.TestCase):
    def test_auto_prefers_newest_with_model_step(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            antigravity, plugins, state = _setup_dirs(base)
            project = base / "project"
            project.mkdir()
            _write_transcript(
                antigravity,
                "conv-with-model",
                [_model_step(0, NOW - timedelta(minutes=45), 1000, 0)],
            )
            # Newer transcript with no model step is skipped.
            _write_transcript(
                antigravity,
                "conv-user-only",
                [
                    {"step_index": 0, "source": "USER_EXPLICIT", "type": "USER_INPUT",
                     "created_at": _iso(NOW - timedelta(minutes=2)), "content": "hi"}
                ],
            )
            monitor = context_monitor.ContextMonitor(antigravity, plugins, state, clock=lambda: NOW)
            payload = monitor.snapshot(None, "5h", None)
            self.assertEqual(payload["active_conversation_id"], "conv-with-model")
            ids = [conversation["id"] for conversation in payload["conversations"]]
            self.assertEqual(ids[0], "conv-user-only")  # newest first

    def test_project_match_prefers_matching_conversation(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            antigravity, plugins, state = _setup_dirs(base)
            project = base / "project"
            project.mkdir()
            other = base / "other"
            other.mkdir()
            old = NOW - timedelta(hours=3)
            _write_transcript(
                antigravity,
                "conv-project",
                [
                    {"step_index": 0, "source": "SYSTEM", "type": "SYSTEM_MESSAGE",
                     "created_at": _iso(old), "content": f'workspaceUris: ["file://{project}"]'},
                    _model_step(1, old + timedelta(seconds=5), 2000, 0),
                ],
            )
            _write_transcript(
                antigravity,
                "conv-other",
                [
                    {"step_index": 0, "source": "SYSTEM", "type": "SYSTEM_MESSAGE",
                     "created_at": _iso(NOW - timedelta(minutes=3)), "content": f'workspaceUris: ["file://{other}"]'},
                    _model_step(1, NOW - timedelta(minutes=2), 2000, 0),
                ],
            )
            monitor = context_monitor.ContextMonitor(antigravity, plugins, state, clock=lambda: NOW)
            payload = monitor.snapshot(None, "5h", str(project))
            self.assertEqual(payload["active_conversation_id"], "conv-project")
            summary = {conversation["id"]: conversation for conversation in payload["conversations"]}
            self.assertEqual(summary["conv-project"]["project_name"], "project")
            self.assertEqual(summary["conv-project"]["project_root"], str(project))

    def test_subagent_only_transcript_is_labelled(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            antigravity, plugins, state = _setup_dirs(base)
            _write_transcript(
                antigravity,
                "child-conv",
                [_model_step(0, NOW - timedelta(minutes=4), 1500, 0, content="Reported the result to the parent agent.")],
            )
            monitor = context_monitor.ContextMonitor(antigravity, plugins, state, clock=lambda: NOW)
            payload = monitor.snapshot(None, "5h", None)
            title = payload["conversations"][0]["title"]
            self.assertTrue(title.startswith("[子代理]"))


class TestServerRegistration(unittest.TestCase):
    def _server(self, state: Path) -> server.MCPServer:
        return server.MCPServer(jobs.JobManager(state))

    def _monitor(self, base: Path, state: Path) -> context_monitor.ContextMonitor:
        antigravity, plugins, _ = _setup_dirs(base)
        _write_transcript(
            antigravity,
            "conv-server",
            [_model_step(0, NOW - timedelta(minutes=10), 3000, 10_000)],
        )
        return context_monitor.ContextMonitor(antigravity, plugins, state, clock=lambda: NOW)

    def test_tool_metadata_and_resource(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            srv = self._server(base / "state")
            listing = srv.handle_request({"jsonrpc": "2.0", "id": 1, "method": "tools/list", "params": {}})
            tools = {tool["name"]: tool for tool in listing["result"]["tools"]}
            self.assertIn("open_context_monitor", tools)
            meta = tools["open_context_monitor"]["_meta"]
            self.assertEqual(meta["ui"]["resourceUri"], server.CONTEXT_MONITOR_URI)
            entrypoints = meta["com.google.antigravity/ui"]["entrypoints"]
            self.assertEqual(
                entrypoints,
                [
                    {"type": "aux_pane", "title": "Context & Usage"},
                    {"type": "global", "title": "Context & Usage"},
                ],
            )
            self.assertEqual(tools["open_context_monitor"]["inputSchema"].get("required", []), [])
            self.assertEqual(
                tools["app_context_monitor_action"]["_meta"], {"ui": {"visibility": ["model", "app"]}}
            )
            self.assertEqual(tools["app_context_monitor_action"]["inputSchema"]["required"], ["action"])

            resources = srv.handle_request({"jsonrpc": "2.0", "id": 2, "method": "resources/list"})
            uris = [resource["uri"] for resource in resources["result"]["resources"]]
            self.assertIn(server.CONTEXT_MONITOR_URI, uris)
            monitor_resources = [
                resource for resource in resources["result"]["resources"] if resource["uri"] == server.CONTEXT_MONITOR_URI
            ]
            self.assertEqual(monitor_resources[0]["mimeType"], "text/html;profile=mcp-app")
            self.assertEqual(monitor_resources[0]["_meta"], {"ui": {"prefersBorder": False}})

            read = srv.handle_request(
                {"jsonrpc": "2.0", "id": 3, "method": "resources/read", "params": {"uri": server.CONTEXT_MONITOR_URI}}
            )
            contents = read["result"]["contents"][0]
            self.assertEqual(contents["mimeType"], "text/html;profile=mcp-app")
            self.assertIn('<meta name="agent-flow-surface" content="context_monitor">', contents["text"])
            # The monitor is served by the shared single-file bundle, never a
            # synthesized fallback page. Minification renames symbols, so assert
            # on runtime identifiers that survive the build.
            self.assertIn("cm-host", contents["text"])
            self.assertIn("context-monitor-style", contents["text"])
            self.assertIn("app_context_monitor_action", contents["text"])
            self.assertNotIn("context monitor UI bundle is not installed", contents["text"])
            self.assertNotIn("context_monitor.html", contents["text"])
            self.assertEqual(contents["_meta"], {"ui": {"prefersBorder": False}})

    def test_context_monitor_resource_respects_bundle_override(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            bundle = base / "dashboard.html"
            bundle.write_text("<html><head></head><body>shared bundle</body></html>", encoding="utf-8")
            srv = self._server(base / "state")
            from unittest import mock

            with mock.patch.dict(os.environ, {"LOCAL_EXECUTORS_DASHBOARD_HTML": str(bundle)}):
                read = srv.handle_request(
                    {
                        "jsonrpc": "2.0",
                        "id": 1,
                        "method": "resources/read",
                        "params": {"uri": server.CONTEXT_MONITOR_URI},
                    }
                )
            text = read["result"]["contents"][0]["text"]
            self.assertIn('<meta name="agent-flow-surface" content="context_monitor">', text)
            self.assertIn("shared bundle", text)

    def test_open_tool_returns_full_contract(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            state = base / "state"
            (state / "jobs").mkdir(parents=True)
            srv = self._server(state)
            srv.monitor = self._monitor(base, state)
            resp = srv.handle_request(
                {
                    "jsonrpc": "2.0",
                    "id": 1,
                    "method": "tools/call",
                    "params": {"name": "open_context_monitor", "arguments": {}},
                }
            )
            self.assertFalse(resp["result"]["isError"], resp["result"])
            structured = resp["result"]["structuredContent"]
            self.assertEqual(structured["surface"], "context_monitor")
            self.assertEqual(structured["window"], "since_reset")
            self.assertIn("window_label", structured)
            self.assertIn("window_start_iso", structured)
            self.assertEqual(structured["active_conversation_id"], "conv-server")
            self.assertEqual(len(structured["conversations"]), 1)
            context = structured["context"]
            for key in (
                "conversation_id",
                "title",
                "project_name",
                "model",
                "model_tier",
                "total_used_tokens",
                "window_limit",
                "used_pct",
                "autocompact_buffer_tokens",
                "autocompact_buffer_pct",
                "free_space_tokens",
                "free_space_pct",
                "compaction_count",
                "last_compaction_at",
                "last_activity_at",
                "idle_sec",
                "buckets",
                "deferred",
                "details",
                "turns",
                "turn_summary",
            ):
                self.assertIn(key, context)
            self.assertEqual(context["total_used_tokens"], 13_000)
            self.assertEqual(sum(bucket["tokens"] for bucket in context["buckets"]), 13_000)
            self.assertEqual(
                set(context["details"]),
                {"mcp_tools", "skills", "memory_files"},
            )
            self.assertIn("gemini", structured["usage"])
            self.assertIn("executors", structured["usage"])
            for key in (
                "calls",
                "uncached_input_tokens",
                "cached_input_tokens",
                "output_tokens",
                "total_prompt_tokens",
                "total_tokens",
                "cache_hit_rate",
                "cold_start_count",
                "cold_start_tokens",
                "cold_start_share",
                "by_model",
                "by_conversation",
                "timeline",
            ):
                self.assertIn(key, structured["usage"]["gemini"])
            for key in (
                "total_jobs",
                "offloaded_total_tokens",
                "input_tokens",
                "cached_input_tokens",
                "output_tokens",
                "cache_hit_rate",
                "cost_usd",
                "by_executor",
            ):
                self.assertIn(key, structured["usage"]["executors"])
            self.assertEqual(structured["settings"], context_monitor.DEFAULT_SETTINGS)
            self.assertIsInstance(structured["alerts"], list)
            summary = json.loads(resp["result"]["content"][0]["text"])
            self.assertEqual(summary["surface"], "context_monitor")
            self.assertLess(len(json.dumps(structured)), 1024 * 1024)

    def test_app_action_refresh_and_update_settings(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            state = base / "state"
            (state / "jobs").mkdir(parents=True)
            srv = self._server(state)
            srv.monitor = self._monitor(base, state)

            refresh = srv.handle_request(
                {
                    "jsonrpc": "2.0",
                    "id": 1,
                    "method": "tools/call",
                    "params": {
                        "name": "app_context_monitor_action",
                        "arguments": {"action": "refresh", "window": "today"},
                    },
                }
            )
            self.assertFalse(refresh["result"]["isError"], refresh["result"])
            self.assertEqual(refresh["result"]["structuredContent"]["window"], "today")

            update = srv.handle_request(
                {
                    "jsonrpc": "2.0",
                    "id": 2,
                    "method": "tools/call",
                    "params": {
                        "name": "app_context_monitor_action",
                        "arguments": {
                            "action": "update_settings",
                            "settings": {"compact_warn_tokens": 250_000, "weekly_reset_hour": 9},
                        },
                    },
                }
            )
            self.assertFalse(update["result"]["isError"], update["result"])
            settings = update["result"]["structuredContent"]["settings"]
            self.assertEqual(settings["compact_warn_tokens"], 250_000)
            self.assertEqual(settings["weekly_reset_hour"], 9)
            self.assertTrue((state / "monitor_settings.json").is_file())

    def test_open_tool_serves_refresh_fallback_payload(self) -> None:
        """The UI falls back to open_context_monitor when the app action tool is disabled."""
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            state = base / "state"
            (state / "jobs").mkdir(parents=True)
            srv = self._server(state)
            srv.monitor = self._monitor(base, state)

            action = srv.handle_request(
                {
                    "jsonrpc": "2.0",
                    "id": 1,
                    "method": "tools/call",
                    "params": {
                        "name": "app_context_monitor_action",
                        "arguments": {"action": "refresh", "window": "today", "conversation_id": "conv-server"},
                    },
                }
            )
            fallback = srv.handle_request(
                {
                    "jsonrpc": "2.0",
                    "id": 2,
                    "method": "tools/call",
                    "params": {
                        "name": "open_context_monitor",
                        "arguments": {"window": "today", "conversation_id": "conv-server"},
                    },
                }
            )
            self.assertFalse(action["result"]["isError"], action["result"])
            self.assertFalse(fallback["result"]["isError"], fallback["result"])
            action_payload = action["result"]["structuredContent"]
            fallback_payload = fallback["result"]["structuredContent"]
            self.assertEqual(fallback_payload["window"], "today")
            self.assertEqual(fallback_payload["window"], action_payload["window"])
            self.assertEqual(fallback_payload["context"], action_payload["context"])
            self.assertEqual(fallback_payload["settings"], action_payload["settings"])

    def test_existing_tools_still_work(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            srv = self._server(Path(tmp))
            listing = srv.handle_request({"jsonrpc": "2.0", "id": 1, "method": "tools/list", "params": {}})
            names = {tool["name"] for tool in listing["result"]["tools"]}
            for name in (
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
            ):
                self.assertIn(name, names)


class TestTokenEstimator(unittest.TestCase):
    def test_cjk_weighting_and_floor(self) -> None:
        self.assertEqual(context_monitor.estimate_tokens(""), 0)
        self.assertEqual(context_monitor.estimate_tokens("a"), 1)
        self.assertGreater(
            context_monitor.estimate_tokens("你好世界你好世界"),
            context_monitor.estimate_tokens("abcdefgh"),
        )


if __name__ == "__main__":
    unittest.main()
