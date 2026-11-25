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
3. Call `open_dashboard(batch_id="<feature>")` so the user watches progress in **Agent Flow**.
4. Poll with `wait_or_poll(job_ids=[...], wait_seconds=25)`; do not dump raw output into the chat.
5. Synthesize the explorer summary into a short product-level plan and align with the user before implementation.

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
- Use `idle_timeout_sec` (60..900) when a long task may stall silently.
- Call `open_dashboard(batch_id="<feature>", job_id="<job>")` when the batch starts and when state changes.

## Phase 3: Wait and Translate

1. Use `wait_or_poll(..., wait_seconds=25)` or `schedule` for longer work; avoid tight polling loops.
2. Translate state into product language using the dashboard fields (`activity_label`, `stage_progress`, `idle_sec`, `timeout_reason`).
3. Tell the user what is happening and what decision is needed, never the raw command, log, job ID, or worktree mechanics.

## Phase 4: Review and Iterate

1. Inspect `summary`, `changed_files`, and `diff_stat` from `wait_or_poll`.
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
