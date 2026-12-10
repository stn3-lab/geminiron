// Shared JSON Schema fragments for the MCP tool catalog.

export const LOOP_PROPERTIES = {
  max_consecutive_errors: {
    type: "integer",
    default: 12,
    minimum: 0,
    maximum: 100,
    description:
      "Hard circuit breaker on consecutive tool/command errors (default 12; 0 disables). " +
      "Trips with timeout_reason='loop_guard' when reached.",
  },
  max_turns: {
    type: "integer",
    default: 0,
    minimum: 0,
    maximum: 1000,
    description: "Optional hard cap on assistant turns (default 0 = no cap). Trips loop guard when reached.",
  },
  allowed_paths: {
    type: "array",
    items: { type: "string" },
    description: "Optional repo-relative path prefixes; changes outside them warn the diff-scope check.",
  },
};

export const UNIFIED_SETTINGS_SCHEMA_PROPERTIES = {
  delegation_granularity: { type: "string", enum: ["coarse", "balanced", "fine"] },
  default_executor: { type: "string", enum: ["dsh", "claude", "codex"] },
  strict_delegate: {
    type: "boolean",
    default: true,
    description:
      "Hook guard: deny direct AGY code edits outside Brain artifacts (default true). " +
      "Hot-reloaded by dist/hook-guard.mjs; env GEMINIRON_STRICT_DELEGATE wins.",
  },
  poll_guard_enabled: {
    type: "boolean",
    default: true,
    description:
      "Hook guard: block raw executor log reads and poll loops (default true). " +
      "Hot-reloaded by dist/hook-guard.mjs; env GEMINIRON_POLL_GUARD_DISABLE wins (inverted).",
  },
  context_warn_pct: { type: "integer", minimum: 30, maximum: 90 },
  context_critical_pct: { type: "integer", minimum: 40, maximum: 98 },
  ttl_warning_enabled: { type: "boolean" },
  ttl_warning_minutes: { type: "integer", minimum: 1, maximum: 30 },
  language: { type: "string", enum: ["auto", "zh", "en"] },
  developer_tools_enabled: {
    type: "boolean",
    default: false,
    description:
      "Expose developer-only cockpit controls (default false; persisted in config.json).",
  },
  sidebar_title_status: {
    type: "boolean",
    default: true,
    description:
      "Show live job-status prefixes (⚡/🔴/🔔) on left-sidebar conversation titles.",
  },
  interjected_wake_mode: {
    type: "string",
    enum: ["auto_after_grace", "manual"],
    default: "auto_after_grace",
    description:
      "How normal completions are returned after a user interjection: auto-report after a quiet idle window (Plan A), or always wait for manual confirmation.",
  },
  interjected_wake_grace_sec: {
    type: "integer",
    minimum: 0,
    maximum: 300,
    default: 15,
    description:
      "Quiet grace window in seconds for interjected completions (0..300, integer).",
  },
  reset: {
    type: "boolean",
    default: false,
    description:
      "When true, restore every non-env-locked setting to its default instead of applying the patch.",
  },
};

export const DISPATCH_PROPERTIES = {
  executor: {
    type: "string",
    enum: ["dsh", "claude", "codex"],
    default: "dsh",
    description:
      "Which local agent CLI to invoke. Defaults to DeepSeek Harness (`dsh`) " +
      "when omitted; `claude` and `codex` remain available.",
  },
  prompt: {
    type: "string",
    description: "Self-contained task specification with goal, constraints, and acceptance checks.",
  },
  cwd: {
    type: "string",
    description: "Absolute path to the target project or subdirectory.",
  },
  role: {
    type: "string",
    enum: ["explorer", "implementer", "reviewer", "tester"],
    default: "implementer",
    description: "Task role. 'explorer' and 'reviewer' default to read_only mode.",
  },
  mode: {
    type: "string",
    enum: ["read_only", "workspace_write"],
    description: "Optional explicit sandbox override.",
  },
  use_worktree: {
    type: "boolean",
    default: false,
    description: "Run in an isolated Git worktree to prevent conflicts during parallel execution.",
  },
  timeout_sec: {
    type: "integer",
    default: 14400,
    minimum: 30,
    maximum: 86400,
    description: "Hard wall-clock timeout in seconds (30..86400; default 4 hours).",
  },
  idle_timeout_sec: {
    type: "integer",
    default: 1080,
    minimum: 0,
    maximum: 7200,
    description:
      "Idle-output timeout in seconds (default 1080 / 18 minutes; 60..7200, or 0 to " +
      "disable). Terminates the job when stdout/stderr stop growing for this long.",
  },
  model: {
    type: "string",
    description: "Optional model override; omit to use the CLI's configured default model.",
  },
  task_title: {
    type: "string",
    description: "Short human-readable title shown in the scheduler dashboard.",
  },
  batch_id: {
    type: "string",
    description: "Optional scheduler batch/group identifier shared by related jobs.",
  },
  phase: {
    type: "string",
    enum: ["explore", "plan", "execute", "review", "verify", "other"],
    description: "Workflow phase for scheduler grouping.",
  },
  depends_on: {
    type: "array",
    items: { type: "string" },
    description: "Job IDs this task depends on.",
  },
  assignment_reason: {
    type: "string",
    description: "Why this executor/role was chosen for the task.",
  },
  conversation_id: {
    type: "string",
    description:
      "Required. The calling conversation's own id (from <user_information>). The " +
      "PreToolUse hook overwrites this with the host's authoritative conversation id; " +
      "a missing value is rejected instead of guessing another window's session.",
  },
};

/** Mandatory dispatch arguments; `conversation_id` keeps provenance exact. */
export const DISPATCH_REQUIRED = ["prompt", "cwd", "conversation_id"] as const;

/** Resume provenance contract shared by the schema and rules documentation. */
export const RESUME_CONVERSATION_ID_DESCRIPTION =
  "Optional calling conversation id. PreToolUse binds a model-initiated resume to the " +
  "calling conversation automatically; a direct non-hook caller that omits it inherits " +
  "the parent job's origin conversation and dependency edges.";
