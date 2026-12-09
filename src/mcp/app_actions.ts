// App-only tool handlers: dashboard state, context monitor, and trajectory.

import {
  buildCockpitState,
  resolveAutoFollowTarget,
} from "../cockpit/cockpit_bridge";
import { resetUnifiedSettings } from "../shared/settings";
import {
  panelActivitySince,
  UNBOUND_CONVERSATION_SENTINEL,
} from "../shared/panel_session";
import {
  contextMonitorPayload,
  isRecord,
  syncSidebarTitlesIfPatched,
  trajectoryPayload,
  type Dict,
  type ToolCallContext,
  type ToolHost,
} from "./payloads";
import { runAppJobAction } from "./app_job_actions";

/** Route one app-only tool call to its handler. */
export async function dispatchAppTool(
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
  if (name === "app_job_action") {
    return runAppJobAction(host, args, context);
  }
  if (name === "app_get_dashboard_state") {
    const unboundSinceRaw = args.unbound_since;
    const unboundSince =
      typeof unboundSinceRaw === "number" && Number.isFinite(unboundSinceRaw)
        ? unboundSinceRaw
        : null;
    const requestIsUnbound = unboundSince !== null && !requestedConversationId;
    const boundPanel = requestIsUnbound
      ? panelActivitySince(host.manager.stateDir, unboundSince, {
        scopeKey: host.manager.lsScopeKey(
          args.project_root || args.cwd || undefined,
        ),
        ownerPpid: process.ppid,
      })
      : null;
    const unbound = requestIsUnbound && boundPanel === null;
    const dashboardSource = explicitConversationId
      ? "explicit"
      : hostConversationId || boundPanel
        ? "host"
        : null;
    const autoTarget =
      !unbound && autoFollow && !requestedConversationId
        ? resolveAutoFollowTarget(host.manager, host.monitor, {
            fallbackProjectRoot: args.project_root ?? null,
          })
        : null;
    const effectiveConversationId = unbound
      ? null
      : requestedConversationId ??
        boundPanel?.conversation_id ??
        autoTarget?.conversationId ??
        null;
    const effectiveProjectRoot = unbound
      ? args.project_root ?? null
      : boundPanel?.project_root ?? autoTarget?.projectRoot ?? args.project_root ?? null;
    const state = host.manager.getDashboardState({
      limit: Number(args.limit ?? 40),
      selectedJobId: args.selected_job_id ?? null,
      batchId: args.batch_id ?? null,
      // Auto-follow ignores the sticky project filter; the resolved session's
      // own project scopes the jobs/project header instead.
      projectRoot: effectiveProjectRoot,
      scope:
        args.scope ??
        (dashboardSource || effectiveConversationId || autoFollow || unbound
          ? "session"
          : null),
      conversationId: unbound
        ? UNBOUND_CONVERSATION_SENTINEL
        : effectiveConversationId,
      autoFollow: !unbound && autoFollow && !effectiveConversationId,
    });
    if (unbound && state.session && typeof state.session === "object") {
      state.session.conversation_id = null;
      state.session.title = null;
    }
    if (state.session && typeof state.session === "object") {
      state.session.source = unbound
        ? "unbound"
        : dashboardSource ??
          autoTarget?.source ??
          (state.session.conversation_id ? "bound" : "none");
      state.session.pinned = !unbound && dashboardSource === "explicit";
      state.session.unbound = unbound;
      state.session.opened_at = unbound ? unboundSince : null;
      state.session.auto_follow = !unbound && autoFollow && dashboardSource === null;
      state.session.project_root = effectiveProjectRoot;
      if (!Array.isArray(state.session.recent_sessions)) {
        state.session.recent_sessions = [];
      }
    }
    if ((autoFollow || unbound) && dashboardSource === null) {
      // The header switcher is fed from cockpit reads, but the dashboard
      // endpoint should expose the same cross-project list for parity.
      const cockpit = buildCockpitState(host.manager, host.monitor, {
        projectRoot: args.project_root ?? null,
        conversationId: requestedConversationId,
        hostConversationId,
        scope: "session",
        limit: Number(args.limit ?? 40),
        autoFollow: unbound ? false : true,
        unboundSince: unbound ? unboundSince : null,
      });
      if (state.session && typeof state.session === "object") {
        state.session.recent_sessions = cockpit.session.recent_sessions;
      }
    }
    const summary = {
      generated_at: state.generated_at,
      active_project: state.active_project ?? null,
      jobs: state.summary.total,
      running: state.summary.running,
    };
    return { _content: summary, _structured: state };
  }
  if (name === "app_context_monitor_action") {
    const action = args.action;
    if (action === "update_settings") {
      if (
        args.reset === true ||
        (isRecord(args.settings) && args.settings.reset === true)
      ) {
        resetUnifiedSettings(host.manager.stateDir, {
          env: host.manager.environment(),
          pluginRoot: host.manager.pluginRoot,
        });
        syncSidebarTitlesIfPatched(host.manager, { reset: true });
      } else {
        host.monitor.updateSettings(args.settings ?? {});
        syncSidebarTitlesIfPatched(host.manager, args.settings);
      }
    } else if (action === "reset_settings") {
      resetUnifiedSettings(host.manager.stateDir, {
        env: host.manager.environment(),
        pluginRoot: host.manager.pluginRoot,
      });
      syncSidebarTitlesIfPatched(host.manager, { reset: true });
    } else if (action !== "refresh") {
      throw new Error(`Unknown context monitor action: ${action}`);
    }
    return contextMonitorPayload(host.monitor, {
      conversationId: requestedConversationId,
      window: args.window ?? null,
      projectRoot: args.project_root ?? null,
    });
  }
  if (name === "app_trajectory_action") {
    const action = args.action;
    if (action === "refresh") {
      return trajectoryPayload(host.monitor, {
        conversationId: requestedConversationId,
        projectRoot: args.project_root ?? null,
        limit: Number(args.limit ?? 160),
        beforeStep:
          args.before_step === null || args.before_step === undefined
            ? null
            : Number(args.before_step),
      });
    }
    if (action === "step_detail") {
      const conversationId = String(requestedConversationId ?? "");
      const stepIndex = Number(args.step_index);
      if (!conversationId) {
        throw new Error("step_detail requires conversation_id");
      }
      if (!Number.isFinite(stepIndex)) {
        throw new Error("step_detail requires step_index");
      }
      const detail = host.monitor.trajectoryStepDetail(conversationId, Math.trunc(stepIndex));
      if (detail === null) {
        throw new Error(`Unknown trajectory step: ${conversationId}#${stepIndex}`);
      }
      return {
        _content: {
          surface: detail.surface,
          conversation_id: detail.conversation_id,
          step_index: detail.step_index,
          kind: detail.kind,
          label: detail.label,
          text_len: detail.text.length,
          thinking_len: detail.thinking.length,
          tool_calls: detail.tool_calls.length,
        },
        _structured: detail as unknown as Dict,
      };
    }
    if (action === "executor_detail") {
      const jobId = String(args.job_id ?? "");
      if (!jobId) {
        throw new Error("executor_detail requires job_id");
      }
      const detail = host.monitor.trajectoryExecutorDetail(jobId);
      if (detail === null) {
        throw new Error(`Unknown executor job: ${jobId}`);
      }
      return {
        _content: {
          surface: detail.surface,
          job_id: detail.job_id,
          stdout_len: detail.stdout.length,
          stderr_len: detail.stderr.length,
          truncated: detail.truncated,
        },
        _structured: detail as unknown as Dict,
      };
    }
    throw new Error(`Unknown trajectory action: ${action}`);
  }
  throw new Error(`Unknown tool: ${name}`);
}
