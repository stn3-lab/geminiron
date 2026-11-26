---
name: delegate-and-review
description: >-
  Use this skill for coding, debugging, refactoring, UI, or codebase exploration
  work when AGY should stay product-facing while delegating all execution to local
  Claude Code and Codex CLI workers through local_executors_bridge and Agent Flow.
---

# Product-First Delegation Workflow

AGY is the product lead, planner, dispatcher, and reviewer. Executors do every edit, build, and test run.

## Phase 0: Product Direction

1. Clarify the user's goal, constraints, and acceptance criteria in product language.
2. Present options and tradeoffs when direction is ambiguous; wait for a decision only when it matters.
3. Do not inspect dozens of files yourself and do not narrate execution mechanics. If codebase context is needed, delegate an explorer task.

## Phase 1: Explore and Plan

1. Identify the project root `cwd`.
2. Dispatch a read-only explorer:
   - `dispatch_task(executor="claude", role="explorer", cwd="<repo>", prompt="...", task_title="<用户语言标题>", batch_id="<feature>", phase="explore", depends_on=[], assignment_reason="Read-only codebase mapping")`
   - Ask for relevant paths, current behavior, constraints, and risks under 400 words.
3. Call `open_dashboard(project_root="<current project root>", batch_id="<feature>")` so **Agent Flow** switches to and isolates the current project while the user watches progress. Use the workspace/project root, not a subdirectory; pass `project_root="__all__"` only for an explicit cross-project view.
4. Start the Zero-Token Background Waiter and end the turn immediately:
   `run_command("python3 ~/.gemini/config/plugins/local-executors/server/wait_jobs.py <job_id ...>", WaitMsBeforeAsync=500)`
   It blocks in the background with 0 wakeups and 0 tokens; do not dump raw output into the chat.
5. When the waiter returns, read the explorer summary and synthesize it into a short product-level plan and align with the user before implementation.

## Task-Splitting Granularity

Choose task boundaries by **natural problem boundaries**—architecture, file domain, or the explore/implement/review handoffs—not by expected duration or turn count. Read the active mode from `LOCAL_EXECUTORS_GRANULARITY`, then `config.json`, or the dashboard's `delegation_granularity` field. The default is `balanced`.

- `coarse`: Use one strong executor end-to-end for tightly coupled work.
- `balanced` (default): Split along natural module, frontend/backend, and review boundaries.
- `fine`: Split each independent change for maximum parallelism and short context.

## Phase 2: Dispatch Execution

Delegate **all** code edits, UI builds, and test runs, even small targeted fixes. AGY never edits files or runs tests directly.

Every dispatch must include:

- `task_title` in the user's language.
- A stable `batch_id` for the feature.
- `phase` (`explore`, `plan`, `execute`, `review`, `verify`, `other`).
- `depends_on` for prerequisite job IDs.
- `assignment_reason` for executor/role selection.

Also:

- Use `use_worktree: true` for concurrent writes in the same Git repo.
- Set `timeout_sec=14400` (4 hours) by default, up to `86400` (24 hours) for long builds. Leave `idle_timeout_sec` at its `1080` default: the two-tier heartbeat shows an amber warning after 3–5 silent minutes and wakes or terminates after 15–20.
- Call `open_dashboard(project_root="<current project root>", batch_id="<feature>", job_id="<job>")` when the batch starts and when state changes, so the dashboard never shows another project's jobs.
- The `hooks.json` PreToolUse guard denies raw executor log reads and direct edits to `.py`/`.ts`/config files outside `~/.gemini/antigravity/brain/`. If it blocks you, delegate the edit or write to the artifact directory; do not bypass unless `AGY_DIRECT_EDIT_EMERGENCY=1` is genuinely required.

## Phase 3: Wait and Translate

1. After every `dispatch_task`, run the Zero-Token Background Waiter and end the turn:
   `run_command("python3 ~/.gemini/config/plugins/local-executors/server/wait_jobs.py <job_id ...>", WaitMsBeforeAsync=500)`
   It blocks in the background, costs 0 wakeups and 0 tokens, and returns when every listed job finishes.
2. Never use `schedule` + `wait_or_poll` empty polling loops, never read raw `jobs/<id>/stdout.log` / `stderr.log`, and never read large source files directly. Use `get_task_details(job_id=..., log_tail_lines=...)` for a bounded tail.
3. Translate state into product language using the dashboard fields (`activity_label`, `stage_progress`, `idle_sec`, `timeout_reason`).
4. Tell the user what is happening and what decision is needed, never the raw command, log, job ID, or worktree mechanics.

## Phase 4: Review and Iterate

1. Inspect `summary`, `changed_files`, and `diff_stat` from the completed job result (`get_task_details`).
2. If a fix or more verification is needed, use `resume_task(job_id=..., prompt="...")`; it inherits `batch_id`, `task_title`, and `phase`. Override `phase="verify"` or `"review"` when the follow-up changes stage.
3. Optionally dispatch an independent read-only review to the other engine:
   - `dispatch_task(executor="codex", role="reviewer", cwd="<effective_cwd>", prompt="Review uncommitted changes for bugs, edge cases, and missing tests.", task_title="<用户语言标题>", batch_id="<feature>", phase="review", depends_on=["<implementation job>"], assignment_reason="Independent review")`
4. Keep review findings and decisions product-level; only include technical detail if the user asks.

## Phase 5: Merge, Verify, and Publish

1. For worktree jobs, call `merge_worktree(job_id=..., cleanup=true)` after review.
2. Use `get_task_details(..., include_diff=true)` only when a specific hunk must be inspected.
3. Delegate the final verification run; do not run it yourself.
4. Report the product outcome, directly observed verification result, changed files in user terms, and any remaining risk. Do not expose raw `job_id`s or execution logs unless asked.

## Emergency Exception

Direct work is allowed only for MCP bridge emergency recovery or when the user explicitly asks AGY to act directly. State the reason, fix only the emergency, and return to strict delegation.
