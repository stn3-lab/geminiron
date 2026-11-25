# Agent Flow (`local-executors`)

Agent Flow is the product-facing control room for an Antigravity plugin that delegates local coding work to **Claude Code** (`claude -p`) and **Codex CLI** (`codex exec`), including setups backed by DeepSeek Flash v4.1.

AGY stays in the product room: it clarifies direction, plans, dispatches, reviews, and coordinates publishing. Every code edit, UI build, and test run is delegated to a local executor through the `local_executors_bridge` MCP server.

## The Two Operating Principles

1. **Product-only chat (甲方 ↔ 调度器)**: Chat is for product design, decisions, tradeoffs, and outcome-level progress. Internal noise such as shell commands, test counts, build logs, Git worktree mechanics, and raw job IDs stays out of the conversation unless the user asks for technical detail.
2. **Strict delegate-by-default**: AGY only designs, plans, dispatches, reviews, and coordinates publishing. All implementation, UI work, and verification runs go to `codex` / `claude` via `dispatch_task`, even small targeted fixes. The only exceptions are MCP bridge emergency recovery and an explicit user request for direct work.

Every dispatch carries a human-readable `task_title` in the user's language plus `batch_id`, `phase`, `depends_on`, and `assignment_reason`. AGY calls `open_dashboard` so the user can follow live progress in **Agent Flow**.

## Components

- `server/`: Zero-dependency Python 3 stdio MCP server (`local_executors_bridge`).
  - Async background job execution (`dispatch_task`, `wait_or_poll`) to avoid MCP timeouts.
  - Streaming step tracking for Claude `stream-json` and Codex `--json` output.
  - Human-friendly activity translation: `stage`, `activity_label`, and `stage_progress`.
  - Heartbeat and liveness fields: `last_activity_at`, `idle_sec`, and `timeout_reason`.
  - Resume-chain folding: `root_job_id`, `attempt_index`, and `attempt_count`.
  - Scheduler metadata: `task_title`, `batch_id`, `phase`, `depends_on`, `assignment_reason`.
  - Native session continuation (`resume_task`) and isolated Git worktrees (`use_worktree`, `merge_worktree`).
  - On-demand bounded diff/log inspection (`get_task_details`).
- `rules/AGENTS.md`: Product-first chat and strict-delegation rules.
- `skills/`:
  - `delegate-and-review`: Product direction -> Explore -> Dispatch -> Review -> Merge workflow.
  - `swarm-offload`: Offloading pattern when running `/swarm`.
  - `self-improve`: Safely evolving this plugin in isolated worktrees.

## Agent Flow Dashboard

Call `open_dashboard` with no arguments for the global view, or focus a feature stream:

```json
{"batch_id": "auth-refactor", "job_id": "codex-101010-abcdef", "limit": 40}
```

The UI resource remains `ui://local-executors/dashboard.html` for backward compatibility. `open_dashboard` exposes the `aux_pane` and `global` entrypoints under the title **Agent Flow**. If the bundled `server/ui/dashboard.html` is absent, the server serves a placeholder. Set `LOCAL_EXECUTORS_DASHBOARD_HTML` to override the HTML path during development.

### Activity Payload

Each dashboard job includes:

- `stage`: `preparing`, `thinking`, `working`, `verifying`, `done`, or `blocked`.
- `activity_label`: concise product-friendly Chinese status text.
- `stage_progress`: `1..4` for the living-canvas progress indicator.
- `last_activity_at`: latest step timestamp, else the newest stdout/stderr mtime, else `created_at`.
- `idle_sec`: seconds since last activity while running, otherwise `0.0`.
- `timeout_reason`: `null`, `"wall_clock"`, or `"idle"`.
- `root_job_id`, `attempt_index`, `attempt_count`: retries are folded into one logical task node.

### Timeouts and Restart Safety

`dispatch_task` and `resume_task` accept an optional `idle_timeout_sec` (clamped to `60..900`). When set, the server polls every second and terminates the process group if neither stdout nor stderr grows for that long, recording `status="timed_out"` and `timeout_reason="idle"`. Wall-clock expiry records `timeout_reason="wall_clock"`.

Worker PIDs are persisted as soon as a subprocess starts. If the MCP server restarts while a process is gone, stale running jobs are reconciled to `interrupted` instead of remaining ghost tasks. Mock or live jobs without a recorded PID, and jobs still owned by the current process, are never marked interrupted.

## Dispatch Example

```json
{
  "executor": "codex",
  "prompt": "Implement the streaming parser and run the test suite.",
  "cwd": "/path/to/repo",
  "role": "implementer",
  "task_title": "实现流式任务解析",
  "batch_id": "agent-flow-streaming",
  "phase": "execute",
  "depends_on": ["claude-101000-abc123"],
  "assignment_reason": "Codex already has the backend context loaded",
  "idle_timeout_sec": 180
}
```

Valid phases are `explore`, `plan`, `execute`, `review`, `verify`, and `other`. `resume_task` inherits `batch_id`, `task_title`, and `phase` unless overridden. Worktree jobs report `worktree_status` as `none`, `isolated`, `merged`, or `cleaned`.

## Running Tests & Publishing

```bash
python3 -m unittest discover -s tests -v
./scripts/publish.sh             # run tests and sync to ~/.gemini/config/plugins/local-executors
./scripts/publish.sh --build-ui  # rebuild ui/ bundle, run tests, and sync
```
