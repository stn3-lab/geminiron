---
name: self-improve
description: >-
  Use this skill when the user asks to upgrade, fix, refactor, or add features to
  the local-executors plugin itself using Claude Code and Codex.
---

# Self-Improving the `local-executors` Plugin

The plugin source repository lives at `/Users/san/Project/stn3/local-executors` (Git repo), and is published to `~/.gemini/config/plugins/local-executors` via `./scripts/publish.sh`.

## Steps

1. Set `cwd` to `/Users/san/Project/stn3/local-executors`.
2. **Always use `use_worktree: true`** when editing plugin files so the working tree stays clean during parallel work.
3. Dispatch implementation to `claude` or `codex` with explicit instructions to update/add unit tests in `tests/test_server.py` and verify via:
   `python3 -m unittest discover -s tests -v`
4. Optionally dispatch a `role: "reviewer"` job on the worktree's `effective_cwd` (`wait_or_poll` / `dispatch_task` return paths) using the other executor.
5. Review `diff_stat` and `get_task_details(..., include_diff=true)`, then apply cleanly with `merge_worktree(job_id=..., cleanup=true)`.
6. Run `./scripts/publish.sh` (pass `--build-ui` if `ui/` changed) in `/Users/san/Project/stn3/local-executors` to run tests and sync changes to `~/.gemini/config/plugins/local-executors`.
7. Remind the user if `server/*.py`, `server/ui/*`, or `mcp_config.json` changed: restart `local-executors_local_executors_bridge` from `... > MCP Servers` (or toggle the plugin off/on in Customizations) so the Language Server reloads the MCP process.
