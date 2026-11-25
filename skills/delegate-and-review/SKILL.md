---
name: delegate-and-review
description: >-
  Use this skill for coding, debugging, refactoring, or codebase exploration tasks
  when you want Gemini to act as Architect/Reviewer while delegating execution to
  local Claude Code and Codex CLI workers via local_executors_bridge.
---

# Architect-Executor Delegation Workflow

Follow this workflow to minimize Gemini token usage while keeping quality high.

## Phase 1: Explore (Read-Only)

1. Identify the project root `cwd`.
2. Dispatch a read-only explorer task (do not manually scan many files yourself):
   - `dispatch_task(executor="claude", role="explorer", cwd="<repo>", prompt="...")`
   - Ask for: relevant file paths, key symbols, current behavior, and risks under 400 words.
3. Poll with `wait_or_poll(job_ids=[...], wait_seconds=25)`.

## Phase 2: Align Plan

1. Synthesize the explorer summary into a short, clear plan for the user.
2. Once aligned, split independent work streams (for example: implementation on `claude`, tests or review on `codex`).

## Phase 3: Parallel Execute

1. Dispatch tasks with self-contained prompts (target files, constraints, test command to run).
   - For concurrent write tasks in the same Git repo, set `use_worktree: true`.
   - For a single sequential write task, `use_worktree: false` is fine unless isolation is desired.
2. Wait efficiently:
   - Call `wait_or_poll(job_ids=[...], wait_seconds=25)`.
   - If jobs are still running and likely to take longer, use `schedule(DurationSeconds=30, ...)` rather than tight polling loops.

## Phase 4: Cross-Review & Iterate

1. Inspect `summary`, `changed_files`, and `diff_stat` returned by `wait_or_poll`.
2. If tests failed or minor tweaks are needed, call `resume_task(job_id=..., prompt="...")` to continue the executor's existing session.
3. For non-trivial changes, optionally dispatch an independent read-only review to the other engine:
   - `dispatch_task(executor="codex", role="reviewer", cwd="<effective_cwd>", prompt="Review uncommitted changes for bugs, edge cases, and missing tests.")`

## Phase 5: Merge & Verify

1. For worktree jobs, call `merge_worktree(job_id=..., cleanup=true)` after review.
2. Only call `get_task_details(..., include_diff=true)` if you need to inspect specific hunks.
3. Report final changed files and directly observed test results to the user.
