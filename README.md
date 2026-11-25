# Local Executors (`local-executors`)

An Antigravity plugin that lets Gemini act as your Architect, Planner, and Reviewer while offloading heavy codebase exploration, coding, test execution, and first-pass code review to your local **Claude Code** (`claude -p`) and **Codex CLI** (`codex exec`) setups (e.g., backed by DeepSeek Flash v4.1).

## Components

- `mcp_config.json` & `server/`: Zero-dependency Python 3 stdio MCP server (`local_executors_bridge`) with:
  - Async background job execution (`dispatch_task`, `wait_or_poll`) to avoid MCP timeouts
  - Native session continuation (`resume_task`)
  - Isolated Git worktree support (`use_worktree: true`, `merge_worktree`)
  - On-demand bounded diff/log inspection (`get_task_details`)
- `rules/AGENTS.md`: Token-conservation rules guiding Gemini to delegate exploration and heavy edits.
- `skills/`:
  - `delegate-and-review`: Architect -> Explore -> Parallel Execute -> Cross-Review -> Merge workflow
  - `swarm-offload`: Offloading pattern when running `/swarm`
  - `self-improve`: Safely evolving this plugin using itself in isolated worktrees

## Running Tests

```bash
cd ~/.gemini/config/plugins/local-executors
python3 -m unittest discover -s tests -v
```
