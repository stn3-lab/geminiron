"""GeminIron branding, manifest, URI, and legacy-compatibility regression tests."""

from __future__ import annotations

import json
import os
import re
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

PLUGIN_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PLUGIN_DIR / "server"))

import context_monitor  # noqa: E402
import jobs  # noqa: E402
import server  # noqa: E402


def _load_json(name: str) -> dict:
    return json.loads((PLUGIN_DIR / name).read_text(encoding="utf-8"))


class TestManifests(unittest.TestCase):
    def test_plugin_manifest(self) -> None:
        manifest = _load_json("plugin.json")
        self.assertEqual(manifest["name"], "geminiron")
        self.assertRegex(manifest["name"], r"^[a-z0-9-]+$")
        self.assertEqual(manifest["displayName"], "GeminIron")
        self.assertEqual(manifest["version"], "0.2.0")
        self.assertEqual(manifest["logo"], "assets/logo.svg")
        self.assertIn("com.stn3.geminiron", manifest["description"])
        prompts = manifest["suggestedPrompts"]
        self.assertEqual(len(prompts), 3)
        self.assertTrue(all("GeminIron" in prompt for prompt in prompts))

    def test_logo_is_standalone_svg(self) -> None:
        logo = PLUGIN_DIR / "assets" / "logo.svg"
        self.assertTrue(logo.is_file())
        text = logo.read_text(encoding="utf-8")
        self.assertIn("<svg", text)
        self.assertIn('viewBox="0 0 128 128"', text)
        self.assertIn('xmlns="http://www.w3.org/2000/svg"', text)
        # A standalone emblem must stay transparent: no opaque background rect.
        self.assertNotRegex(text, r"<rect[^>]*fill=\"#(?:fff|000|ffffff|000000)\"")
        self.assertNotIn("<image", text)
        self.assertNotIn("http://", text.replace('xmlns="http://www.w3.org/2000/svg"', ""))

    def test_mcp_config_server_key(self) -> None:
        config = _load_json("mcp_config.json")
        self.assertEqual(list(config["mcpServers"]), ["geminiron_bridge"])

    def test_hooks_use_geminiron_guard(self) -> None:
        hooks = _load_json("hooks.json")
        self.assertEqual(list(hooks), ["geminiron-agy-guard"])
        guard = hooks["geminiron-agy-guard"]
        self.assertTrue(guard["enabled"])
        command = guard["PreToolUse"][0]["hooks"][0]["command"]
        self.assertIn("${PLUGIN_ROOT}/scripts/hook-guard.py", command)

    def test_ui_package_manifest_and_lock(self) -> None:
        package = _load_json("ui/package.json")
        lock = _load_json("ui/package-lock.json")
        self.assertEqual(package["name"], "com.stn3.geminiron")
        self.assertIn("com.stn3.geminiron", package["description"])
        self.assertEqual(lock["name"], "com.stn3.geminiron")
        self.assertEqual(lock["packages"][""]["name"], "com.stn3.geminiron")
        self.assertEqual(lock["packages"][""]["version"], package["version"])

    def test_package_brand_exports(self) -> None:
        init_path = PLUGIN_DIR / "server" / "__init__.py"
        namespace: dict = {}
        exec(compile(init_path.read_text(encoding="utf-8"), str(init_path), "exec"), namespace)
        self.assertEqual(namespace["__brand__"], "GeminIron")
        self.assertEqual(namespace["__package_id__"], "com.stn3.geminiron")
        self.assertEqual(namespace["__plugin_name__"], "geminiron")
        self.assertEqual(namespace["__version__"], "0.2.0")


class TestServerBranding(unittest.TestCase):
    def test_server_name_and_uris(self) -> None:
        self.assertEqual(server.SERVER_NAME, "geminiron")
        self.assertEqual(server.SERVER_VERSION, "0.2.0")
        self.assertEqual(server.DASHBOARD_URI, "ui://geminiron/dashboard.html")
        self.assertEqual(server.SIDE_PANEL_URI, "ui://geminiron/side-panel.html")
        self.assertEqual(server.CONTEXT_MONITOR_URI, "ui://geminiron/context-monitor.html")

    def test_feature_titles_unchanged(self) -> None:
        self.assertEqual(server.SIDE_PANEL_META["com.google.antigravity/ui"]["entrypoints"][0]["title"], "Agent Flow")
        titles = {
            entry["title"]
            for entry in server.CONTEXT_MONITOR_META["com.google.antigravity/ui"]["entrypoints"]
        }
        self.assertEqual(titles, {"Context & Usage"})

    def test_resources_list_uses_geminiron_uris(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            srv = server.MCPServer(jobs.JobManager(Path(tmp)))
            resp = srv.handle_request({"jsonrpc": "2.0", "id": 1, "method": "resources/list"})
            assert resp is not None
            uris = {resource["uri"] for resource in resp["result"]["resources"]}
            self.assertEqual(uris, set(server_resource_uris()))
            self.assertTrue(all(uri.startswith("ui://geminiron/") for uri in uris))

    def test_built_bundle_has_no_legacy_branding(self) -> None:
        bundle = PLUGIN_DIR / "server" / "ui" / "dashboard.html"
        self.assertTrue(bundle.is_file())
        text = bundle.read_text(encoding="utf-8")
        self.assertNotRegex(text, re.compile(r"local[ _-]?executors", re.IGNORECASE))
        self.assertIn("GeminIron", text)


def server_resource_uris() -> list[str]:
    return [server.DASHBOARD_URI, server.SIDE_PANEL_URI, server.CONTEXT_MONITOR_URI]


class TestLegacyEnvFallbacks(unittest.TestCase):
    def test_state_dir_legacy_override(self) -> None:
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

    def test_primary_env_wins_over_legacy(self) -> None:
        with tempfile.TemporaryDirectory() as primary, tempfile.TemporaryDirectory() as legacy:
            with mock.patch.dict(
                os.environ,
                {
                    "PLUGIN_DATA": "${PLUGIN_DATA}",
                    "GEMINIRON_STATE_DIR": primary,
                    "LOCAL_EXECUTORS_STATE_DIR": legacy,
                },
            ):
                self.assertEqual(server.resolve_state_dir(), Path(primary).resolve())

    def test_dashboard_html_legacy_override(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            bundle = Path(tmp) / "legacy.html"
            bundle.write_text("<html><head></head><body>legacy bundle</body></html>", encoding="utf-8")
            with mock.patch.dict(
                os.environ,
                {"GEMINIRON_DASHBOARD_HTML": "", "LOCAL_EXECUTORS_DASHBOARD_HTML": str(bundle)},
            ):
                html = server._load_dashboard_html("inline")
            self.assertIn("legacy bundle", html)
            self.assertIn('content="inline"', html)

    def test_granularity_legacy_fallback(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp, tempfile.TemporaryDirectory() as plugin_tmp:
            with (
                mock.patch.object(jobs, "PLUGIN_ROOT", Path(plugin_tmp)),
                mock.patch.dict(
                    os.environ,
                    {"GEMINIRON_GRANULARITY": "", "LOCAL_EXECUTORS_GRANULARITY": "fine"},
                    clear=True,
                ),
            ):
                self.assertEqual(jobs.get_delegation_granularity(Path(state_tmp)), "fine")

    def test_granularity_primary_wins(self) -> None:
        with tempfile.TemporaryDirectory() as state_tmp, tempfile.TemporaryDirectory() as plugin_tmp:
            with (
                mock.patch.object(jobs, "PLUGIN_ROOT", Path(plugin_tmp)),
                mock.patch.dict(
                    os.environ,
                    {"GEMINIRON_GRANULARITY": "coarse", "LOCAL_EXECUTORS_GRANULARITY": "fine"},
                    clear=True,
                ),
            ):
                self.assertEqual(jobs.get_delegation_granularity(Path(state_tmp)), "coarse")

    def test_worktree_branch_prefix(self) -> None:
        source = (PLUGIN_DIR / "server" / "jobs.py").read_text(encoding="utf-8")
        self.assertIn('branch_name = f"geminiron/{job_id}"', source)
        self.assertNotIn('branch_name = f"local-exec/{job_id}"', source)

    def test_wait_command_points_at_running_plugin(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            mgr = jobs.JobManager(Path(tmp) / "state")
            self.assertTrue((PLUGIN_DIR / "server" / "wait_jobs.py").is_file())
            self.assertEqual(mgr.state_dir, (Path(tmp) / "state").resolve())


class TestStateDirInit(unittest.TestCase):
    def test_ensure_state_dir_writes_package_id(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / "state"
            server.ensure_state_dir(target)
            self.assertEqual(
                (target / ".package-id").read_text(encoding="utf-8").strip(),
                "com.stn3.geminiron",
            )

    def test_context_monitor_default_state_dir(self) -> None:
        with mock.patch.dict(
            os.environ,
            {"PLUGIN_DATA": "", "GEMINIRON_STATE_DIR": "", "LOCAL_EXECUTORS_STATE_DIR": ""},
        ):
            fresh = context_monitor.ContextMonitor(
                antigravity_dir="/tmp/agy-brand-test",
                plugins_dir="/tmp/agy-brand-plugins",
            )
        self.assertEqual(
            fresh.state_dir,
            Path("/tmp/agy-brand-test") / "plugin_data" / "geminiron",
        )
        self.assertEqual(fresh._legacy_state_dir, Path("/tmp/agy-brand-test") / "plugin_data" / "local-executors")

    def test_context_monitor_env_fallbacks(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            legacy = Path(tmp) / "legacy"
            with mock.patch.dict(
                os.environ,
                {"PLUGIN_DATA": "", "GEMINIRON_STATE_DIR": "", "LOCAL_EXECUTORS_STATE_DIR": str(legacy)},
            ):
                monitor = context_monitor.ContextMonitor(
                    antigravity_dir=Path(tmp) / "agy",
                    plugins_dir=Path(tmp) / "plugins",
                )
            self.assertEqual(monitor.state_dir, legacy)
            self.assertIsNone(monitor._legacy_state_dir)

    def test_legacy_jobs_merged_only_for_default_state_dir(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            agy = Path(tmp) / "antigravity"
            plugins = Path(tmp) / "plugins"
            primary = agy / "plugin_data" / "geminiron"
            legacy = agy / "plugin_data" / "local-executors"
            for root in (primary, legacy):
                (root / "jobs").mkdir(parents=True)
            for root, job_id, tokens in (
                (primary, "new-job", 1000),
                (legacy, "old-job", 2000),
                (legacy, "new-job", 999_999),
            ):
                job_dir = root / "jobs" / job_id
                job_dir.mkdir()
                (job_dir / "meta.json").write_text(
                    json.dumps(
                        {
                            "job_id": job_id,
                            "executor": "codex",
                            "created_at": 1_700_000_000,
                            "telemetry": {"total_tokens": tokens, "input_tokens": tokens},
                        }
                    ),
                    encoding="utf-8",
                )
            with mock.patch.dict(
                os.environ,
                {"PLUGIN_DATA": "", "GEMINIRON_STATE_DIR": "", "LOCAL_EXECUTORS_STATE_DIR": ""},
            ):
                monitor = context_monitor.ContextMonitor(
                    antigravity_dir=agy,
                    plugins_dir=plugins,
                    state_dir=primary,  # the MCP server always forwards manager.state_dir
                )
                self.assertIsNotNone(monitor._legacy_state_dir)
                jobs_seen = {job["job_id"]: job for job in monitor._scan_jobs()}
            self.assertEqual(set(jobs_seen), {"new-job", "old-job"})
            self.assertEqual(jobs_seen["new-job"]["telemetry"]["total_tokens"], 1000)

    def test_explicit_state_dir_stays_isolated(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            agy = Path(tmp) / "antigravity"
            plugins = Path(tmp) / "plugins"
            legacy = agy / "plugin_data" / "local-executors"
            (legacy / "jobs" / "old-job").mkdir(parents=True)
            (legacy / "jobs" / "old-job" / "meta.json").write_text(
                json.dumps({"job_id": "old-job", "executor": "codex", "created_at": 1}),
                encoding="utf-8",
            )
            explicit = Path(tmp) / "custom-state"
            (explicit / "jobs").mkdir(parents=True)
            monitor = context_monitor.ContextMonitor(
                antigravity_dir=agy,
                plugins_dir=plugins,
                state_dir=explicit,
            )
            self.assertIsNone(monitor._legacy_state_dir)
            self.assertEqual(monitor._scan_jobs(), [])


class TestJobManagerLegacyReads(unittest.TestCase):
    def _write_meta(self, root: Path, job_id: str, *, token_tag: int, cwd: Path) -> None:
        job_dir = root / "jobs" / job_id
        job_dir.mkdir(parents=True, exist_ok=True)
        (job_dir / "meta.json").write_text(
            json.dumps(
                {
                    "job_id": job_id,
                    "executor": "codex",
                    "role": "implementer",
                    "mode": "workspace_write",
                    "status": "completed",
                    "created_at": 1_700_000_000 + token_tag,
                    "finished_at": 1_700_000_100 + token_tag,
                    "exit_code": 0,
                    "session_id": f"s-{job_id}",
                    "project_root": str(cwd),
                    "project_name": cwd.name,
                    "original_cwd": str(cwd),
                    "effective_cwd": str(cwd),
                    "stdout_path": str(job_dir / "stdout.log"),
                    "stderr_path": str(job_dir / "stderr.log"),
                    "last_msg_path": str(job_dir / "last_message.md"),
                    "telemetry": {"total_tokens": token_tag},
                }
            ),
            encoding="utf-8",
        )

    def _fixture(self, tmp: Path) -> tuple[Path, Path, Path, Path]:
        project = tmp / "project"
        project.mkdir()
        agy = tmp / "antigravity"
        primary = agy / "plugin_data" / "geminiron"
        legacy = agy / "plugin_data" / "local-executors"
        (primary / "jobs").mkdir(parents=True)
        (legacy / "jobs").mkdir(parents=True)
        self._write_meta(primary, "new-job", token_tag=1000, cwd=project)
        self._write_meta(legacy, "old-job", token_tag=2000, cwd=project)
        self._write_meta(legacy, "new-job", token_tag=999_999, cwd=project)
        return agy, primary, legacy, project

    def _manager(self, primary: Path, legacy: Path) -> jobs.JobManager:
        with (
            mock.patch.object(jobs, "_canonical_default_state_dir", return_value=primary.resolve()),
            mock.patch.object(jobs, "_canonical_legacy_state_dir", return_value=legacy.resolve()),
        ):
            return jobs.JobManager(primary)

    def _with_canonical(self, primary: Path, legacy: Path, func):
        with (
            mock.patch.object(jobs, "_canonical_default_state_dir", return_value=primary.resolve()),
            mock.patch.object(jobs, "_canonical_legacy_state_dir", return_value=legacy.resolve()),
        ):
            return func()

    def test_default_state_dir_merges_legacy_jobs(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            _agy, primary, legacy, _project = self._fixture(Path(tmp))
            mgr = self._manager(primary, legacy)
            metas = self._with_canonical(primary, legacy, mgr._load_all_metas)
            by_id = {meta["job_id"]: meta for meta in metas}
            self.assertEqual(set(by_id), {"new-job", "old-job"})
            # Current state dir wins over the duplicate legacy copy.
            self.assertEqual(by_id["new-job"]["telemetry"]["total_tokens"], 1000)
            loaded = self._with_canonical(primary, legacy, lambda: mgr.load_meta("old-job"))
            self.assertEqual(loaded["telemetry"]["total_tokens"], 2000)
            listed = self._with_canonical(
                primary, legacy, lambda: mgr.manage_job("list", limit=20)
            )["jobs"]
            self.assertEqual({job["job_id"] for job in listed}, {"new-job", "old-job"})
            self.assertEqual(len(listed), 2)

    def test_custom_state_dir_stays_isolated(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            _agy, primary, legacy, _project = self._fixture(Path(tmp))
            custom = Path(tmp) / "custom-state"
            (custom / "jobs").mkdir(parents=True)
            with (
                mock.patch.object(jobs, "_canonical_default_state_dir", return_value=primary.resolve()),
                mock.patch.object(jobs, "_canonical_legacy_state_dir", return_value=legacy.resolve()),
            ):
                mgr = jobs.JobManager(custom)
                self.assertIsNone(mgr._legacy_jobs_dir())
                self.assertEqual(mgr._load_all_metas(), [])
                self.assertEqual(mgr.manage_job("list", limit=20), {"jobs": []})
                with self.assertRaises(KeyError):
                    mgr.load_meta("old-job")


if __name__ == "__main__":
    unittest.main()
