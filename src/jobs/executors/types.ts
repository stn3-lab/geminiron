// Uniform adapter contract for every local Agent CLI GeminIron can orchestrate.
//
// The interface is intentionally small and data-oriented: command construction
// (fresh + resume), child environment, capability probing, and the log/session
// parsing bridge. Adding a new local agent is a matter of implementing this
// interface and registering it, with no changes to dispatch or the runner.

import type { EnvironmentCapabilities } from "../capabilities";

export interface ExecutorCommandOptions {
  prompt: string;
  effectiveCwd: string;
  mode: string;
  lastMsgPath: string;
  model?: string | null;
  isGit?: boolean;
  worktreePath?: string | null;
  env?: Record<string, string | undefined>;
}

/** Normalised result of parsing an executor's stream log. */
export interface ExecutorResult {
  sessionId: string | null;
  /** Set when the CLI exited 0 but its own stream reported a semantic failure. */
  failed?: boolean;
  failureReason?: string | null;
}

export interface ExecutorAdapter {
  /** Stable identifier used on the wire (`dsh`, `claude`, `codex`). */
  readonly name: string;
  /** Human-facing product name. */
  readonly label: string;
  /** CLI executable users must install. */
  readonly cli: string;
  /** Install hint embedded in the actionable missing-CLI error. */
  readonly installHint: string;

  /** Build a fresh (non-resumed) invocation and its optional stdin payload. */
  buildCommand(options: ExecutorCommandOptions): [string[], string | null];
  /** Build a resumed invocation for an existing session id. */
  buildResumeCommand(
    options: ExecutorCommandOptions,
    resumeSessionId: string,
  ): [string[], string | null];
  /** Executor-specific child environment (identity unless a CLI needs more). */
  buildEnvironment(base: NodeJS.ProcessEnv): NodeJS.ProcessEnv;
  /** Whether the probed environment can launch this executor. */
  isAvailable(capabilities: EnvironmentCapabilities): boolean;
  /** Parse session id / semantic verdict from the executor's stdout log. */
  extractResult(stdoutPath: string, lastMsgPath: string): ExecutorResult;
  /** Actionable, product-facing error for a missing CLI. */
  missingMessage(): string;
}
