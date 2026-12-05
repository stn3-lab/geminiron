---
name: swarm-offload
description: >-
  Use this skill inside an active /swarm session when the user wants Swarm workers
  or the coordinator to offload heavy coding, exploration, and testing to local
  DeepSeek Harness (default), Claude Code, and Codex executors instead of burning Gemini tokens.
---

# Swarm Offload Guide

When running `/swarm` with the GeminIron (`com.stn3.geminiron`) plugin enabled:

1. **Keep Gemini Workers Lean**: If spawning Swarm workers, give each worker a narrow module scope and instruct it in its brief to call GeminIron's `geminiron_bridge` MCP server (`dispatch_task`, `wait_or_poll`, `resume_task`) for deep reading, multi-file edits, and test iterations.
2. **Avoid Double Worktrees**: If a Swarm worker already runs in `workspace: "share"` or `"branch"`, pass `use_worktree: false` to `dispatch_task` so edits happen directly in that Swarm worker's assigned workspace.
3. **Prefer Coordinator-Direct Fan-Out for Simple Parallelism**: If tasks do not need peer-to-peer `@mention` negotiation on the swarm board, prefer dispatching parallel `use_worktree: true` jobs directly from the single main conversation instead of adding many Gemini workers.
4. **Cross-Engine Verification**: Omit `executor` so implementation runs on the default `dsh`, then pair it with a `claude` or `codex` reviewer job (`role: "reviewer"`, `mode: "read_only"`) before marking a swarm thread complete.
5. **Node Runtime**: GeminIron runs on Node.js **>= 18** (`dist/server.mjs`, `dist/wait-jobs.mjs`, `dist/hook-guard.mjs`); use Antigravity's built-in Node if `node` is not on `PATH`, and run `npm run typecheck && npm run build:all && npm test` for verification.
