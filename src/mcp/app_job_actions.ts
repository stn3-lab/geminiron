// `app_job_action`: the side-panel/dashboard action multiplexer.

import {
  buildCockpitState,
  resolveAutoFollowTarget,
} from "../cockpit/cockpit_bridge";
import { probeEnvironmentCapabilitiesAsync } from "../jobs/capabilities";
import { dismissAttention } from "../wake/attention";
import { resetUnifiedSettings } from "../shared/settings";
import { syncSidebarTitleForConversation } from "../cockpit/sidebar_title";
import { reportPendingCompletions } from "../wake/notifier";
import {
  confirmPendingCompletions,
  holdPendingCompletions,
  pendingCompletionSummary,
} from "../wake/pending_completions";
import {
  panelActivitySince,
  UNBOUND_CONVERSATION_SENTINEL,
} from "../shared/panel_session";
import {
  errorMessage,
  isRecord,
  settingsSummary,
  syncSidebarTitlesIfPatched,
  type Dict,
  type ToolCallContext,
  type ToolHost,
} from "./payloads";

/** Execute one `app_job_action` request and return its wrapped result. */
export async function runAppJobAction(
  host: ToolHost,
  args: Dict,
  context: ToolCallContext,
): Promise<any> {
  const {
    explicitConversationId,
    hostConversationId,
    requestedConversationId,
    autoFollow,
  } = context;
  if (
    args.action === "report_pending" ||
    args.action === "dismiss_pending" ||
    args.action === "hold_pending"
  ) {
    const rawConversationId =
      requestedConversationId ?? host.manager.currentConversationId();
    const conversationId =
      typeof rawConversationId === "string" && rawConversationId.trim()
        ? rawConversationId.trim()
        : null;
    const rawPendingId = args.pending_id ?? args.pendingId ?? args.job_id ?? null;
    const pendingId =
      typeof rawPendingId === "string" && rawPendingId.trim()
        ? rawPendingId.trim()
        : null;
    const rawPendingIds = args.pending_ids ?? args.pendingIds;
    const pendingIds = Array.isArray(rawPendingIds)
      ? rawPendingIds
          .map((value) => String(value ?? "").trim())
          .filter(Boolean)
      : [];
    let outcome: {
      ok: boolean;
      reported?: Array<Record<string, any>>;
      confirmed?: Array<Record<string, any>>;
      held?: Array<Record<string, any>>;
      detail?: string;
    };
    try {
      if (args.action === "report_pending") {
        const reported = await reportPendingCompletions({
          stateDir: host.manager.stateDir,
          conversationId,
          id: pendingId,
          ids: pendingIds,
        });
        outcome = {
          ok: reported.ok,
          reported: pendingCompletionSummary(reported.reported),
          detail: reported.detail,
        };
      } else if (args.action === "hold_pending") {
        // Pausing auto-return keeps every entry in the inbox; it only flips
        // it to manual confirmation (Report/Dismiss still available later).
        if (!conversationId && !pendingId && pendingIds.length === 0) {
          outcome = {
            ok: false,
            held: [],
            detail:
              "conversation_id or pending_id/pending_ids is required to hold pending completions",
          };
        } else {
          const held = holdPendingCompletions(host.manager.stateDir, {
            conversationId,
            id: pendingId,
            ids: pendingIds,
          });
          outcome = {
            ok: true,
            held: pendingCompletionSummary(held),
            detail: held.length ? "held" : "no pending completions",
          };
        }
      } else {
        // Never clear every conversation's inbox: without a conversation
        // the caller must name explicit ids.
        if (!conversationId && !pendingId && pendingIds.length === 0) {
          outcome = {
            ok: false,
            confirmed: [],
            detail:
              "conversation_id or pending_id/pending_ids is required to dismiss pending completions",
          };
        } else {
          const confirmed = confirmPendingCompletions(host.manager.stateDir, {
            conversationId,
            id: pendingId,
            ids: pendingIds,
            confirmedBy: "dismissed",
          });
          if (confirmed.length > 0) {
            void syncSidebarTitleForConversation(
              host.manager.stateDir,
              conversationId,
              { env: host.manager.environment() },
            );
          }
          outcome = {
            ok: true,
            confirmed: pendingCompletionSummary(confirmed),
            detail: confirmed.length ? "dismissed" : "no pending completions",
          };
        }
      }
    } catch (error) {
      outcome = { ok: false, detail: errorMessage(error) };
    }
    const cockpitState = buildCockpitState(host.manager, host.monitor, {
      projectRoot: args.project_root ?? null,
      batchId: args.batch_id ?? null,
      window: args.window ?? null,
      conversationId: explicitConversationId,
      hostConversationId,
      limit: Number(args.limit ?? 40),
      selectedJobId: args.selected_job_id ?? null,
    });
    return {
      _content: {
        ...outcome,
        ok: outcome.ok,
        action: args.action,
        conversation_id: conversationId,
        pending_ids: pendingIds,
      },
      _structured: cockpitState,
      _isError: outcome.ok !== true,
    };
  }
  if (args.action === "get_cockpit_state") {
    const unboundSinceRaw = args.unbound_since;
    const unboundSince =
      typeof unboundSinceRaw === "number" && Number.isFinite(unboundSinceRaw)
        ? unboundSinceRaw
        : null;
    const cockpitState = buildCockpitState(host.manager, host.monitor, {
      projectRoot: args.project_root ?? null,
      batchId: args.batch_id ?? null,
      window: args.window ?? null,
      conversationId: explicitConversationId,
      hostConversationId,
      scope: args.scope ?? null,
      limit: Number(args.limit ?? 40),
      selectedJobId: args.selected_job_id ?? null,
      autoFollow,
      unboundSince:
        unboundSince !== null && !explicitConversationId && !hostConversationId
          ? unboundSince
          : null,
    });
    return {
      _content: {
        ok: true,
        priority_state: cockpitState.priority_state,
        jobs: cockpitState.dashboard.summary.total,
      },
      _structured: cockpitState,
    };
  }
  if (
    args.action === "update_settings" ||
    args.action === "update_monitor_settings" ||
    args.action === "reset_settings"
  ) {
    const settingsPatch = args.settings;
    const wantsReset =
      args.reset === true ||
      args.action === "reset_settings" ||
      (isRecord(settingsPatch) && settingsPatch.reset === true);
    if (
      !wantsReset &&
      (typeof settingsPatch !== "object" ||
        settingsPatch === null ||
        Array.isArray(settingsPatch))
    ) {
      return {
        ok: false,
        action: args.action,
        error: "settings must be an object.",
        _isError: true,
      };
    }
    try {
      const effectivePatch: Dict = isRecord(settingsPatch) ? settingsPatch : {};
      let savedSettings;
      if (wantsReset) {
        resetUnifiedSettings(host.manager.stateDir, {
          env: host.manager.environment(),
          pluginRoot: host.manager.pluginRoot,
        });
        savedSettings = host.monitor.loadSettings({
          env: host.manager.environment(),
          pluginRoot: host.manager.pluginRoot,
        });
      } else {
        savedSettings = host.monitor.updateSettings(effectivePatch);
      }
      syncSidebarTitlesIfPatched(host.manager,
        wantsReset ? { ...effectivePatch, reset: true } : effectivePatch,
      );
      const cockpitState = buildCockpitState(host.manager, host.monitor, {
        projectRoot: args.project_root ?? null,
        batchId: args.batch_id ?? null,
        window: args.window ?? null,
        conversationId: explicitConversationId,
        hostConversationId,
        scope: args.scope ?? null,
        limit: Number(args.limit ?? 40),
        selectedJobId: args.selected_job_id ?? null,
      });
      // Re-read through the same precedence the cockpit uses. The snapshot
      // is authoritative (it already applies env overrides); only fill in a
      // patched key that the monitor persisted but the snapshot omitted.
      const settings = { ...cockpitState.settings };
      for (const key of Object.keys(effectivePatch)) {
        if (!(key in settings) && key in savedSettings) {
          settings[key] = (savedSettings as Dict)[key];
        }
      }
      cockpitState.settings = settings;
      if (cockpitState.context && typeof cockpitState.context === "object") {
        cockpitState.context.settings = {
          ...(cockpitState.context.settings ?? {}),
          ...settings,
        };
      }
      cockpitState.default_executor = String(settings.default_executor ?? "dsh");
      cockpitState.delegation_granularity = String(
        settings.delegation_granularity ?? "balanced",
      );
      const settingsSummaryResult = settingsSummary(settings);
      return {
        ok: true,
        action: args.action,
        reset: wantsReset,
        settings,
        settings_summary: settingsSummaryResult,
        _content: {
          ok: true,
          action: args.action,
          reset: wantsReset,
          settings,
          settings_summary: settingsSummaryResult,
          default_executor: cockpitState.default_executor,
          delegation_granularity: cockpitState.delegation_granularity,
          priority_state: cockpitState.priority_state,
          jobs: cockpitState.dashboard.summary.total,
        },
        _structured: cockpitState,
      };
    } catch (error) {
      return {
        ok: false,
        action: args.action,
        error: errorMessage(error),
        _isError: true,
      };
    }
  }
  if (args.action === "probe_executors") {
    try {
      const capabilities = await probeEnvironmentCapabilitiesAsync({
        forceRefresh: args.force_refresh !== false,
        env: host.manager.environment(),
        stateDir: host.manager.stateDir,
        pluginRoot: host.manager.pluginRoot,
        defaultExecutor: host.manager.getDefaultExecutor(),
      });
      const cockpitState = buildCockpitState(host.manager, host.monitor, {
        projectRoot: args.project_root ?? null,
        batchId: args.batch_id ?? null,
        window: args.window ?? null,
        conversationId: explicitConversationId,
        hostConversationId,
        scope: args.scope ?? null,
        limit: Number(args.limit ?? 40),
        selectedJobId: args.selected_job_id ?? null,
      });
      cockpitState.executors = capabilities.executors ?? [];
      cockpitState.capabilities = capabilities;
      return {
        ok: true,
        action: "probe_executors",
        executors: capabilities.executors ?? [],
        capabilities,
        _content: {
          ok: true,
          action: "probe_executors",
          executors: capabilities.executors ?? [],
          capabilities,
        },
        _structured: cockpitState,
      };
    } catch (error) {
      return {
        ok: false,
        action: "probe_executors",
        error: errorMessage(error),
        _isError: true,
      };
    }
  }
  if (args.action === "dismiss_attention") {
    const jobId = String(args.job_id ?? "").trim();
    if (!jobId) {
      return {
        ok: false,
        action: "dismiss_attention",
        error: "job_id is required for dismiss_attention.",
        _isError: true,
      };
    }
    try {
      // Auto-follow dismissal must target the live panel session, not the
      // wake-routing binding (which may be stale for a new conversation).
      const conversationId =
        requestedConversationId ??
        host.manager.resolveAutoFollowConversation(args.project_root ?? null);
      const dismissed = dismissAttention(host.manager.stateDir, {
        jobId,
        nodeId: args.node_id ?? null,
        conversationId,
        dismissedAt: host.manager.now(),
      });
      const cockpitState = buildCockpitState(host.manager, host.monitor, {
        projectRoot: args.project_root ?? null,
        batchId: args.batch_id ?? null,
        window: args.window ?? null,
        conversationId,
        scope: args.scope ?? null,
        limit: Number(args.limit ?? 40),
        selectedJobId: args.selected_job_id ?? null,
      });
      return {
        ok: true,
        action: "dismiss_attention",
        dismissed,
        attention_open_count: cockpitState.attention_open_count,
        _content: {
          ok: true,
          action: "dismiss_attention",
          dismissed,
          attention_open_count: cockpitState.attention_open_count,
        },
        _structured: cockpitState,
      };
    } catch (error) {
      return {
        ok: false,
        action: "dismiss_attention",
        error: errorMessage(error),
        _isError: true,
      };
    }
  }
  // `refresh` is the side panel's dashboard poll. Auto-follow must resolve
  // against the monitor too (jobs.ts alone has no transcript scan), so a
  // Project B hook/transcript immediately replaces the sticky Project A.
  const unboundSinceRaw = args.unbound_since;
  const unboundSince =
    typeof unboundSinceRaw === "number" && Number.isFinite(unboundSinceRaw)
      ? unboundSinceRaw
      : null;
  const requestIsUnbound = unboundSince !== null && !requestedConversationId;
  // A manual `+` panel has no owner until the live tracker shows activity
  // after the open. Until then it must return zero jobs, never another
  // session's dashboard (that was the whole cross-session leak).
  const boundPanel = requestIsUnbound
    ? panelActivitySince(host.manager.stateDir, unboundSince, {
        scopeKey: host.manager.lsScopeKey(
          args.project_root || args.cwd || undefined,
        ),
        ownerPpid: process.ppid,
      })
    : null;
  const unbound = requestIsUnbound && boundPanel === null;
  const autoTarget =
    !unbound && autoFollow && !requestedConversationId && args.action === "refresh"
      ? resolveAutoFollowTarget(host.manager, host.monitor, {
          fallbackProjectRoot: args.project_root ?? null,
          window: args.window ?? null,
        })
      : null;
  const effectiveProjectRoot =
    boundPanel?.project_root ?? autoTarget?.projectRoot ?? args.project_root ?? null;
  const effectiveConversationId = unbound
    ? UNBOUND_CONVERSATION_SENTINEL
    : requestedConversationId ??
      boundPanel?.conversation_id ??
      autoTarget?.conversationId ??
      null;
  const result = host.manager.appJobAction({
    action: args.action,
    jobId: args.job_id ?? null,
    granularity: args.granularity ?? null,
    includeDiff: Boolean(args.include_diff ?? true),
    cleanup: Boolean(args.cleanup ?? false),
    diffMaxLines: Number(args.diff_max_lines ?? 250),
    logTailLines: Number(args.log_tail_lines ?? 80),
    surface: args.surface ?? "inline",
    projectRoot: effectiveProjectRoot,
    batchId: args.batch_id ?? null,
    selectedJobId: args.selected_job_id ?? null,
    limit: Number(args.limit ?? 40),
    window: args.window ?? null,
    conversationId: effectiveConversationId,
    scope: args.scope ?? null,
    settings: args.settings ?? null,
    nodeId: args.node_id ?? null,
    forceRefresh: args.force_refresh !== false,
    autoFollow: !unbound && autoFollow && !effectiveConversationId,
    unboundSince: unbound ? unboundSince : null,
  });
  if (isRecord(result?._structured)) {
    const dashboardState = result._structured as Dict;
    if (isRecord(dashboardState.session)) {
      if (unbound) {
        dashboardState.session.conversation_id = null;
        dashboardState.session.title = null;
        dashboardState.session.source = "unbound";
        dashboardState.session.pinned = false;
        dashboardState.session.unbound = true;
        dashboardState.session.opened_at = unboundSince;
      } else {
        // Bound by fresh tracker activity: show it immediately in follow
        // mode. A manual `+` bind is not an explicit user pin.
        dashboardState.session.unbound = false;
        dashboardState.session.opened_at = null;
        if (boundPanel) {
          dashboardState.session.conversation_id =
            boundPanel.conversation_id;
          dashboardState.session.source = "host";
          dashboardState.session.pinned = false;
        }
      }
    }
  }
  return result;
}
