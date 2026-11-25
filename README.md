# Local Executors (`local-executors`)

An Antigravity plugin that lets Gemini act as your Architect, Planner, and Reviewer while offloading heavy codebase exploration, coding, test execution, and first-pass code review to your local **Claude Code** (`claude -p`) and **Codex CLI** (`codex exec`) setups (e.g., backed by DeepSeek Flash v4.1).

## Components

- `mcp_config.json` & `server/`: Zero-dependency Python 3 stdio MCP server (`local_executors_bridge`) with:
  - Async background job execution (`dispatch_task`, `wait_or_poll`) to avoid MCP timeouts
  - Real-time streaming step tracking for Claude `stream-json` and Codex `--json` output
  - Scheduler metadata (`task_title`, `batch_id`, `phase`, `depends_on`, `assignment_reason`)
  - MCP App dashboard (`open_dashboard`) with live steps, sessions, batches, and worktree status
  - Native session continuation (`resume_task`)
  - Isolated Git worktree support (`use_worktree: true`, `merge_worktree`)
  - On-demand bounded diff/log inspection (`get_task_details`)
- `rules/AGENTS.md`: Token-conservation rules guiding Gemini to delegate exploration and heavy edits.
- `skills/`:
  - `delegate-and-review`: Architect -> Explore -> Parallel Execute -> Cross-Review -> Merge workflow
  - `swarm-offload`: Offloading pattern when running `/swarm`
  - `self-improve`: Safely evolving this plugin using itself in isolated worktrees

## Scheduler Dashboard

Call `open_dashboard` with no arguments to open the global scheduler view, or focus a feature stream:

```json
{"batch_id": "auth-refactor", "job_id": "codex-101010-abcdef", "limit": 40}
```

The dashboard resource is served at `ui://local-executors/dashboard.html`. When the bundled `server/ui/dashboard.html` file is absent, the server returns a clean placeholder explaining that the UI bundle is not installed. Set `LOCAL_EXECUTORS_DASHBOARD_HTML` to override the HTML file path during development.

Pass scheduler metadata on each dispatch so jobs group correctly:

```json
{
  "executor": "codex",
  "prompt": "Implement the streaming parser and run tests.",
  "cwd": "/path/to/repo",
  "role": "implementer",
  "task_title": "Implement streaming steps",
  "batch_id": "auth-refactor",
  "phase": "execute",
  "depends_on": ["claude-101000-abc123"],
  "assignment_reason": "Codex has the backend context loaded"
}
```

Valid phases are `explore`, `plan`, `execute`, `review`, `verify`, and `other`. `resume_task` inherits `batch_id`, `task_title`, and `phase` unless overridden. Worktree jobs report `worktree_status` as `none`, `isolated`, `merged`, or `cleaned`.

## Running Tests & Publishing

```bash
cd /Users/san/Project/stn3/local-executors
python3 -m unittest discover -s tests -v
./scripts/publish.sh             # run tests and sync to ~/.gemini/config/plugins/local-executors
./scripts/publish.sh --build-ui  # rebuild ui/ bundle, run tests, and sync
```
