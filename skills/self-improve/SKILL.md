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
3. Dispatch implementation to `claude` or `codex` with explicit instructions to update/add unit tests in `tests/` and verify via:
   `python3 -m unittest discover -s tests -v`. Use `timeout_sec=14400` (up to `86400`) and leave `idle_timeout_sec` at its `1080` default.
4. Optionally dispatch a `role: "reviewer"` job on the worktree's `effective_cwd` using the other executor. After every dispatch, start the Zero-Token Background Waiter (`python3 ~/.gemini/config/plugins/local-executors/server/wait_jobs.py <job_id ...>`, `WaitMsBeforeAsync=500`) and end the turn; it costs 0 wakeups and 0 tokens. Use `get_task_details(..., log_tail_lines=...)` for bounded output and never read raw `stdout.log` / `stderr.log`.
5. Review `diff_stat` and `get_task_details(..., include_diff=true)`, then apply cleanly with `merge_worktree(job_id=..., cleanup=true)`.
6. Run `./scripts/publish.sh` (pass `--build-ui` if `ui/` changed) in `/Users/san/Project/stn3/local-executors` to run tests and sync changes to `~/.gemini/config/plugins/local-executors`.
7. Remind the user if `server/*.py`, `server/ui/*`, or `mcp_config.json` changed: in Antigravity 2.0, toggle `local-executors` off/on in the left sidebar **`Customizations`** (or restart Antigravity with Cmd+Q) so the Language Server reloads the MCP process.
