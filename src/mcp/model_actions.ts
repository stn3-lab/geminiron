// Model-facing tool handlers: dispatch, polling, resume, details, merge,
// manage, and opening either GeminIron surface.

import {
  listPendingCompletions,
  pendingCompletionSummary,
} from "../wake/pending_completions";
import {
  dashboardPayload,
  resolveOpenPanelOwner,
  type Dict,
  type ToolCallContext,
  type ToolHost,
} from "./payloads";

/** Route one model-facing tool call to its handler. */
export async function dispatchModelTool(
  host: ToolHost,
  name: string,
  args: Dict,
  context: ToolCallContext,
): Promise<any> {
  const {
    explicitConversationId,
    hostConversationId,
    requestedConversationId,
    autoFollow,
  } = context;
  if (name === "dispatch_task") {
    const result = host.manager.dispatchTask({
      executor: args.executor,
      prompt: args.prompt,
      cwd: args.cwd,
      role: args.role ?? "implementer",
      mode: args.mode ?? null,
      useWorktree: Boolean(args.use_worktree ?? false),
      timeoutSec: Number(args.timeout_sec ?? 14400),
      model: args.model ?? null,
      taskTitle: args.task_title ?? null,
      batchId: args.batch_id ?? null,
      phase: args.phase ?? null,
      dependsOn: args.depends_on ?? null,
      assignmentReason: args.assignment_reason ?? null,
      idleTimeoutSec: args.idle_timeout_sec !== null && args.idle_timeout_sec !== undefined
        ? Number(args.idle_timeout_sec)
        : null,
      maxConsecutiveErrors: args.max_consecutive_errors ?? null,
      maxTurns: args.max_turns ?? null,
      allowedPaths: args.allowed_paths ?? null,
      // Only an explicit tool argument may claim the wake origin. Host
      // transport metadata is used for panel focus, never for wake routing.
      originConversationId: explicitConversationId ?? host.manager.currentConversationId(),
    });
    const pending = pendingCompletionSummary(
      listPendingCompletions(
        host.manager.stateDir,
        explicitConversationId ?? host.manager.currentConversationId(),
      ),
    );
    if (pending.length > 0) {
      result.pending_completions = pending;
    }
    return result;
  }
  if (name === "wait_or_poll") {
    const jobs = await host.manager.waitOrPoll(args.job_ids, args.wait_seconds ?? 20);
    return { jobs };
  }
  if (name === "resume_task") {
    return host.manager.resumeTask({
      jobId: args.job_id,
      prompt: args.prompt,
      timeoutSec: Number(args.timeout_sec ?? 14400),
      taskTitle: args.task_title ?? null,
      batchId: args.batch_id ?? null,
      phase: args.phase ?? null,
      idleTimeoutSec: args.idle_timeout_sec !== null && args.idle_timeout_sec !== undefined
        ? Number(args.idle_timeout_sec)
        : null,
      maxConsecutiveErrors: args.max_consecutive_errors ?? null,
      maxTurns: args.max_turns ?? null,
      allowedPaths: args.allowed_paths ?? null,
      originConversationId: host.manager.currentConversationId(),
    });
  }
  if (name === "get_task_details") {
    return host.manager.get_task_details(args.job_id, {
      includeDiff: Boolean(args.include_diff ?? false),
      diffMaxLines: Number(args.diff_max_lines ?? 250),
      includeLogs: Boolean(args.include_logs ?? false),
      logTailLines:
        args.log_tail_lines !== undefined && args.log_tail_lines !== null
          ? Number(args.log_tail_lines)
          : undefined,
    });
  }
  if (name === "merge_worktree") {
    return host.manager.mergeWorktree(args.job_id, Boolean(args.cleanup ?? false));
  }
  if (name === "manage_job") {
    return host.manager.manageJob(
      args.action,
      args.job_id ?? null,
      Number(args.limit ?? 20),
      { reason: args.reason ?? null },
    );
  }
  if (name === "open_dashboard" || name === "open_side_panel") {
    // The side panel must bind to the conversation that actually owns it. A
    // bare `+`-menu open gets no owner and stays honestly `unbound` instead of
    // showing whichever conversation auto-follow happens to pick.
    const sidePanel = name === "open_side_panel";
    const owner = sidePanel
      ? resolveOpenPanelOwner(
          host.manager,
          args,
          explicitConversationId,
          hostConversationId,
        )
      : {
          conversationId: requestedConversationId,
          source: explicitConversationId
            ? ("explicit" as const)
            : hostConversationId
              ? ("host" as const)
              : ("none" as const),
        };
    // Any ownerless side panel is unbound. A non-bare model-initiated open
    // without an explicit argument, host `_meta`, or fresh PreToolUse intent
    // must never fall back to auto-follow: that silently leaked whichever
    // session happened to be active into another conversation's panel.
    const unbound = sidePanel && owner.conversationId === null;
    const openedAt = unbound ? host.manager.now() : null;
    return dashboardPayload(host.manager, {
      surface: sidePanel ? "side_panel" : "inline",
      projectRoot: args.project_root ?? null,
      cwd: args.cwd ?? null,
      batchId: args.batch_id ?? null,
      jobId: args.job_id ?? null,
      scope: sidePanel || owner.conversationId ? "session" : args.scope ?? null,
      conversationId: owner.conversationId,
      conversationSource: owner.source,
      unbound,
      openedAt,
      // A bare manual open must not leak the sticky project's jobs either: the
      // scope is the unbound sentinel, and auto-follow only starts after the
      // user picks a session or turns on "Follow active session".
      autoFollow: unbound ? false : autoFollow,
      monitor: host.monitor,
      limit: Number(args.limit ?? 40),
    });
  }
  throw new Error(`Unknown tool: ${name}`);
}
