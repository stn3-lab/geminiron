// Executor registry: the single lookup point that replaces the old
// `if (executor === "dsh") ... else if ...` chains.

import { VALID_EXECUTORS } from "../types";
import { claudeAdapter } from "./claude";
import { codexAdapter } from "./codex";
import { dshAdapter } from "./dsh";
import type {
  ExecutorAdapter,
  ExecutorCommandOptions,
  ExecutorResult,
} from "./types";

const ADAPTERS: readonly ExecutorAdapter[] = [dshAdapter, claudeAdapter, codexAdapter];

const BY_NAME = new Map<string, ExecutorAdapter>(
  ADAPTERS.map((adapter) => [adapter.name, adapter]),
);

/** Look up an adapter by wire name; unknown names return `null`. */
export function getExecutorAdapter(name: string | null | undefined): ExecutorAdapter | null {
  if (typeof name !== "string") {
    return null;
  }
  return BY_NAME.get(name) ?? null;
}

/** Every registered adapter, in stable display order. */
export function listExecutorAdapters(): readonly ExecutorAdapter[] {
  return ADAPTERS;
}

/**
 * Construct the CLI command array and optional stdin payload for an executor.
 *
 * Preserves the historical `buildCliCommand` contract exactly, including the
 * unsupported-executor error text.
 */
export function buildCliCommand(
  executor: string,
  prompt: string,
  effectiveCwd: string,
  mode: string,
  lastMsgPath: string,
  model?: string | null,
  resumeSessionId?: string | null,
  isGit = true,
  worktreePath?: string | null,
  env: Record<string, string | undefined> = process.env,
): [string[], string | null] {
  const adapter = getExecutorAdapter(executor);
  if (adapter === null) {
    throw new Error(`Unsupported executor '${executor}'. Expected one of ${JSON.stringify(VALID_EXECUTORS)}.`);
  }
  const options: ExecutorCommandOptions = {
    prompt,
    effectiveCwd,
    mode,
    lastMsgPath,
    model,
    isGit,
    worktreePath,
    env,
  };
  if (resumeSessionId) {
    return adapter.buildResumeCommand(options, resumeSessionId);
  }
  return adapter.buildCommand(options);
}

/** Actionable, product-facing error for a missing external executor CLI. */
export function missingExecutorMessage(executor: string): string {
  const adapter = getExecutorAdapter(executor) ?? codexAdapter;
  return adapter.missingMessage();
}

/** Parse an executor log through its adapter. */
export function extractExecutorResult(
  executor: string,
  stdoutPath: string,
  lastMsgPath: string,
): ExecutorResult | null {
  const adapter = getExecutorAdapter(executor);
  return adapter === null ? null : adapter.extractResult(stdoutPath, lastMsgPath);
}
