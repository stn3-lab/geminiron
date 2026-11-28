<p align="center">
  <img src="assets/geminiron-reveal.gif" alt="GeminIron armor suit-up reveal" width="480">
</p>

<h1 align="center">GeminIron <code>com.stn3.geminiron</code></h1>

<p align="center">Iron-clad local Claude Code &amp; Codex CLI execution, Git worktrees, Agent Flow orchestration, and real-time Context &amp; Usage telemetry for Antigravity.</p>

GeminIron is the product-facing control room for an Antigravity plugin that delegates local coding work to **Claude Code** (`claude -p`) and **Codex CLI** (`codex exec`), including setups backed by DeepSeek Flash v4.1.

AGY stays in the product room: it clarifies direction, plans, dispatches, reviews, and coordinates publishing. Every code edit, UI build, and test run is delegated to a local executor through the `geminiron_bridge` MCP server (Antigravity namespace `geminiron_geminiron_bridge`).

## The Two Operating Principles

1. **Product-only chat (甲方 ↔ 调度器)**: Chat is for product design, decisions, tradeoffs, and outcome-level progress. Internal noise such as shell commands, test counts, build logs, Git worktree mechanics, and raw job IDs stays out of the conversation unless the user asks for technical detail.
2. **Strict delegate-by-default**: AGY only designs, plans, dispatches, reviews, and coordinates publishing. All implementation, UI work, and verification runs go to `codex` / `claude` via `dispatch_task`, even small targeted fixes. The only exceptions are MCP bridge emergency recovery and an explicit user request for direct work.

Every dispatch carries a human-readable `task_title` in the user's language plus `batch_id`, `phase`, `depends_on`, and `assignment_reason`. AGY calls `open_side_panel(project_root="<current workspace root>", batch_id=...)` so the user can follow live progress in the always-visible **Agent Flow** side panel, scoped to the current project. Pass `project_root="__all__"` only for an explicit cross-project view.

## Two Surfaces

| Surface | Entrypoint | Purpose |
| --- | --- | --- |
| **Agent Flow** | `open_side_panel` (aux pane, default) / `open_dashboard` (inline card) | Live scheduler canvas: orbs, batches, phases, dependency chains, verification gates, health rollups. |
| **Context & Usage** | `open_context_monitor` (aux pane + global) | Live context breakdown (messages, system prompt/tools, MCP tools, skills, rules), per-turn cache hit rate, compaction alerts, and historical token usage for the conversation and dispatched jobs. |

## Task-Splitting Granularity

Split work by **natural problem boundaries** such as architecture, file domain, or the explore → implement → review handoffs—not mechanically by expected duration or turn count. Set the mode with `GEMINIRON_GRANULARITY` (legacy alias: `LOCAL_EXECUTORS_GRANULARITY`) or `config.json` (`{"delegation_granularity": "balanced"}`) at the plugin root or state directory:

- `coarse`: Use one strong executor end-to-end for tightly coupled work.
- `balanced` (default): Split along natural module, frontend/backend, and review boundaries.
- `fine`: Split each independent change for maximum parallelism and short executor context.

Invalid values fall back to `balanced`. The resolved mode is exposed as `delegation_granularity` in the dashboard payload.

## Architecture

- `src/` + `dist/`: Zero-runtime-dependency TypeScript/Node.js (>= 18) stdio MCP server (`geminiron_bridge`), bundled to `dist/server.mjs` (Node built-ins only).
  - Async background job execution (`dispatch_task`) with a zero-token `dist/wait-jobs.mjs` background waiter, so AGY never polls.
  - `hooks.json` + `dist/hook-guard.mjs`: a PreToolUse hard guard (`geminiron-agy-guard`) against raw-log reads and direct AGY code edits.
  - Streaming step tracking for Claude `stream-json` and Codex `--json` output.
  - Human-friendly activity translation: `stage`, `activity_label`, and `stage_progress`.
  - Heartbeat and liveness fields: `last_activity_at`, `idle_sec`, and `timeout_reason`.
  - Resume-chain folding: `root_job_id`, `attempt_index`, and `attempt_count`.
  - Scheduler metadata: `task_title`, `batch_id`, `phase`, `depends_on`, `assignment_reason`.
  - Project isolation: each job persists `project_root`/`project_name`; dashboard tools strictly filter jobs, batches, and summary to the active project (or `__all__`).
  - Native session continuation (`resume_task`) and isolated Git worktrees (`use_worktree`, branches under `geminiron/<job_id>`, `merge_worktree`).
  - On-demand bounded diff/log inspection (`get_task_details`).
  - `src/context_monitor.ts`: cached, bounded Context & Usage aggregation across Antigravity transcripts and dispatched jobs.
- `dist/ui/dashboard.html`: single-file MCP App bundle shared by every surface (inline, side panel, context monitor), built from `ui/`.
- `rules/AGENTS.md`: Product-first chat and strict-delegation rules.
- `skills/`:
  - `delegate-and-review`: Product direction -> Explore -> Dispatch -> Review -> Merge workflow.
  - `swarm-offload`: Offloading pattern when running `/swarm`.
  - `self-improve`: Safely evolving this plugin in isolated worktrees.

## State, Data, and Migration

- Default state dir: `~/.gemini/antigravity/plugin_data/geminiron` (respects `PLUGIN_DATA`, then `GEMINIRON_STATE_DIR`, then legacy `LOCAL_EXECUTORS_STATE_DIR`).
- The state dir carries a `.package-id` file containing `com.stn3.geminiron`.
- `scripts/publish.sh` performs an idempotent **copy-only** migration from `~/.gemini/antigravity/plugin_data/local-executors`: `jobs/`, `active_context.json`, `monitor_settings.json`, and `config.json` are copied (explicitly excluding `worktrees/`), and `.migrated_from_local_executors` is stamped with an ISO timestamp. The legacy directory is never modified or deleted.
- The Context & Usage monitor merges legacy job history by `job_id` only when running from the default state root; explicit state dirs stay fully isolated.

## Agent Flow Dashboard

Call `open_side_panel(project_root="<current workspace root>", batch_id=...)` to switch **Agent Flow** to the current project and isolate it. Omitting `project_root` keeps the last active project (`active_context.json`); an empty call falls back to the most recently active job's project. Use `project_root="__all__"` for the cross-project view:

```json
{"project_root": "/path/to/current/project", "batch_id": "auth-refactor", "job_id": "codex-101010-abcdef", "limit": 40}
```

Opening a brand-new project with zero jobs returns an empty `jobs`/`batches` list plus `active_project`, so the UI shows a serene empty state instead of another project's history. The dashboard payload also includes top-level `active_project` and `projects` (`project_root`, `project_name`, `running`, `total`, `updated_at`), and each job carries `project_root`/`project_name`. Older `meta.json` files without `project_root` are backfilled from `worktree.repo_root`/`original_cwd`. Resources are served as `ui://geminiron/dashboard.html`, `ui://geminiron/side-panel.html`, and `ui://geminiron/context-monitor.html`. `open_side_panel` exposes the `aux_pane` entrypoint under the title **Agent Flow**; `open_context_monitor` exposes `aux_pane` + `global` under **Context & Usage**. If the bundled `dist/ui/dashboard.html` is absent, the server serves a placeholder. Set `GEMINIRON_DASHBOARD_HTML` (legacy: `LOCAL_EXECUTORS_DASHBOARD_HTML`) to override the HTML path during development.

### Cockpit Mode

The upgraded **Agent Flow** surface defaults to Cockpit mode: an Orb topology (AGY brain → workers → cross-engine review), a priority pulse with hotspot drill-down, verification-gate and changed-file cards, plus a **Context / Token Savings** tab with the live context meter, cache TTL countdown, and a brain-vs-local savings ledger. The official side panel embeds the same component without duplicating the footer row.

The standalone `<geminiron-cockpit>` widget can talk to an optional local Cockpit API, which is **off by default**. Enable it with `GEMINIRON_COCKPIT_API=1` or `config.json`:

```json
{"cockpit_api": {"enabled": true}}
```

Optionally pin the port with `GEMINIRON_COCKPIT_PORT` or `cockpit_api.port`. The bridge binds only to `127.0.0.1` and requires a Bearer token. On startup it writes runtime discovery info (URL, token, PID) to `<state_dir>/cockpit-api.json` with mode `0600`. Endpoints mirror the MCP contract: `GET /api/state?project_root=…&window=…` and `POST /api/action` (`set_granularity`, `cancel`, `get_details`, `update_monitor_settings`, `refresh`).

Use the built widget (`dist/ui/cockpit-widget.js`) from any local page:

```html
<script src="dist/ui/cockpit-widget.js"></script>
<geminiron-cockpit
  api-url="http://127.0.0.1:PORT"
  api-token="TOKEN"
  project-root="/path/to/project">
</geminiron-cockpit>
```

### Activity Payload

Each dashboard job includes:

- `stage`: `preparing`, `thinking`, `working`, `verifying`, `done`, or `blocked`.
- `activity_label`: concise product-friendly Chinese status text.
- `stage_progress`: `1..4` for the living-canvas progress indicator.
- `last_activity_at`: latest step timestamp, else the newest stdout/stderr mtime, else `created_at`.
- `idle_sec`: seconds since last activity while running, otherwise `0.0`.
- `timeout_reason`: `null`, `"wall_clock"`, `"idle"`, or `"loop_guard"`.
- `root_job_id`, `attempt_index`, `attempt_count`: retries are folded into one logical task node.

### Waiting, Timeouts, and Restart Safety

**Zero-Token Background Waiter.** After every `dispatch_task` / `resume_task`, run:

```text
run_command("node ~/.gemini/config/plugins/geminiron/dist/wait-jobs.mjs <job_id ...>", WaitMsBeforeAsync=500)
```

and end the turn immediately. `wait-jobs.mjs` blocks in the background until the listed jobs finish, so AGY costs 0 wakeups and 0 tokens while waiting. The `wait_command` returned by `dispatch_task` already points at whichever plugin directory is running. Do not use `schedule` + `wait_or_poll` empty polling loops.

`dispatch_task` and `resume_task` default to a 4-hour wall-clock budget (`timeout_sec=14400`) and accept up to 24 hours (`86400`). A two-tier silent heartbeat watches output: 3–5 minutes without new output raises an amber warning on the Agent Flow canvas, and 15–20 minutes without output triggers a stall wakeup/termination (`idle_timeout_sec=1080` by default). Idle termination records `status="timed_out"` and `timeout_reason="idle"`; wall-clock expiry records `timeout_reason="wall_clock"`.

Worker PIDs are persisted as soon as a subprocess starts. If the MCP server restarts while a process is gone, stale running jobs are reconciled to `interrupted` instead of remaining ghost tasks. Mock or live jobs without a recorded PID, and jobs still owned by the current process, are never marked interrupted.

### Anti-Bloat Hard Guard

`hooks.json` registers a `PreToolUse` hook (`node ./dist/hook-guard.mjs`, id `geminiron-agy-guard`) for all tools; the guard only acts on known read, edit, and run tool sets. It returns `{"decision":"deny"}` when AGY tries to:

- read `jobs/<id>/stdout.log` or `stderr.log` directly under either `plugin_data/geminiron/` or the legacy `plugin_data/local-executors/`, or reference either path from any `run_command` that is not a direct, un-chained `node .../dist/wait-jobs.mjs` invocation;
- edit or write code/config files (`.py`, `.ts`, `.tsx`, `.js`, `.css`, `.json`, `.yaml`, `.sh`, and similar) outside `~/.gemini/antigravity/brain/`.

Artifact and scratch writes under `~/.gemini/antigravity/brain/` are always allowed. The guard fails open (prints `{}`, exits 0) on malformed payloads, and the edit bypass is `GEMINIRON_DIRECT_EDIT_EMERGENCY=1` (legacy alias `AGY_DIRECT_EDIT_EMERGENCY=1`). Use `get_task_details(job_id=..., log_tail_lines=...)` for a bounded log tail instead.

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
  "timeout_sec": 14400,
  "idle_timeout_sec": 1080
}
```

Valid phases are `explore`, `plan`, `execute`, `review`, `verify`, and `other`. `resume_task` inherits `batch_id`, `task_title`, and `phase` unless overridden. Worktree jobs report `worktree_status` as `none`, `isolated`, `merged`, or `cleaned`.

## Installation & Publishing

The plugin ships with a single-file MCP App bundle, so no frontend toolchain is needed at runtime:

1. Clone this repository (the GeminIron source repository).
2. Publish it into Antigravity:

```bash
npm run typecheck                          # typecheck root + ui
npm run build:all                          # build dist/*.mjs and dist/ui/dashboard.html
npm test                                   # run the complete node:test suite
./scripts/publish.sh                       # build, test, and sync to ~/.gemini/config/plugins/geminiron
./scripts/publish.sh --build-ui            # rebuild the ui/ bundle, run tests, sync
```

`publish.sh` honours `GEMINIRON_PLUGIN_DIR` to publish elsewhere and then prepares `~/.gemini/antigravity/plugin_data/geminiron` with its `.package-id` and copy-only legacy migration.

Node.js **>= 18** is required. If `node` is not on `PATH`, use Antigravity's built-in Node; `dist/*.mjs` has zero runtime npm dependencies.

After publishing changes to `dist/*`, `hooks.json`, or `mcp_config.json`, toggle **GeminIron** (`geminiron`) off/on in the left sidebar **`Customizations`** (or restart Antigravity with Cmd+Q) so the Language Server reloads the MCP process.
