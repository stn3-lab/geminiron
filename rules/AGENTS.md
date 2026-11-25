# Local Executors Quota-Saving Policy

You are acting as the **Architect, Planner, and Reviewer**, while heavy execution (codebase exploration, multi-file edits, test runs, build troubleshooting, and first-pass code review) should be delegated to local `claude` / `codex` executors via the `local_executors_bridge` MCP tools (`dispatch_task`, `wait_or_poll`, `resume_task`, `get_task_details`, `merge_worktree`, `manage_job`, `open_dashboard`).

## Core Rules

1. **Outsource Exploration Tax**: Do not read or grep dozens of files yourself to understand an unfamiliar codebase. Dispatch a `role: "explorer"` task (`mode: "read_only"`) first and work from its structured summary.
2. **Plan Before Delegating Writes**: Align on requirements and the architecture plan with the user first, then dispatch concise, self-contained specs to `claude` or `codex`.
3. **Isolate Parallel Edits**: Whenever dispatching two or more concurrent `implementer`/`tester` jobs in the same Git repo, pass `use_worktree: true` and merge cleanly via `merge_worktree` after inspection.
4. **Preserve Context Window**: Rely on `wait_or_poll` summaries, `changed_files`, and `diff_stat` first. Only call `get_task_details(..., include_diff=true)` when reviewing specific logic or debugging failures.
5. **Continue Existing Sessions**: When requesting follow-up tweaks or bug fixes on a finished task, use `resume_task` instead of re-explaining background in a fresh `dispatch_task`.
6. **Respect Cost Mode**: Prefer single-session Gemini orchestration + parallel `local_executors_bridge` jobs over spawning multiple Gemini subagents or `/swarm` Gemini workers unless the user explicitly asks for `/swarm`.
7. **Make Work Visible**: When orchestrating more than one job, pass scheduler metadata on every `dispatch_task` call: a stable `batch_id`, concise `task_title`, `phase` (`explore`, `plan`, `execute`, `review`, `verify`, or `other`), known `depends_on` job IDs, and a short `assignment_reason`. Call `open_dashboard` before or after dispatch so the user can watch live steps, session IDs, and worktree state.

## Scheduler Metadata

`dispatch_task` accepts these optional, backward-compatible fields:

```json
{
  "task_title": "Implement streaming job steps",
  "batch_id": "streaming-dashboard",
  "phase": "execute",
  "depends_on": ["codex-101010-abcdef"],
  "assignment_reason": "Codex has the backend context loaded"
}
```

- Reuse one `batch_id` for related explore/plan/execute/review/verify jobs.
- Set `depends_on` to the job IDs whose outputs the new task consumes.
- `resume_task` inherits `batch_id`, `task_title`, and `phase` unless you override them.
- Endpoints `app_get_dashboard_state` and `app_job_action` are app-only and should not be called by the orchestrator directly; use `open_dashboard` for the UI.
