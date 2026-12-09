// buildCockpitState aggregation (jobs, context monitor, scorecard, alerts,
// settings, brain state and topology).
import {
  executorStatusesFromCapabilities,
  probeEnvironmentCapabilities,
  type EnvironmentCapabilities,
} from "../../jobs/capabilities";
import type { JobManager } from "../../jobs/jobs";
import { getBackendBuildInfo } from "../../shared/build_info";
import { normalizeConversationId } from "../../shared/conversation_id";
import {
  panelActivitySince,
  readPanelActiveSessions,
  selectPanelActiveSession,
  UNBOUND_CONVERSATION_SENTINEL,
  userPromptPanelSessions,
} from "../../shared/panel_session";
import { readUnifiedSettings } from "../../shared/settings";
import {
  listPendingCompletions,
  pendingCompletionSummary,
  pruneStalePendingCompletions,
  type PendingCompletion,
} from "../../wake/pending_completions";
import {
  detectBrainActivitySync,
  type BrainActivityResult,
} from "../brain_state";
import type { ContextMonitor } from "../context_monitor";
import { attentionForJobs } from "./attention";
import { cockpitContext, sessionScorecardFor } from "./context_view";
import { priorityFor, pulseFor } from "./jobs_view";
import {
  conversationJobCounts,
  linkedProjectConversationIds,
  pickMonitorConversation,
  recentSessionsFor,
  resolveAutoFollowTarget,
} from "./session_view";
import { asInt, asNumber, asString, isDict, statusText } from "./shared";
import { topologyFor } from "./topology";
import type {
  BuildCockpitStateOptions,
  CockpitBrain,
  CockpitBrainHealthSummary,
  CockpitSession,
  CockpitSessionSource,
  CockpitSettingsWire,
  CockpitState,
  Dict,
} from "./types";

export interface BrainStateInput {
  activity: BrainActivityResult;
  active_subagents: number;
  attention_open_count: number;
  context_used_pct: number;
  context_warn_pct: number;
  /** Defaults to 80 when older callers omit it. */
  context_critical_pct?: number;
  ttl_risk: boolean;
  ttl_warning_enabled: boolean;
  pending_completions_count: number;
  /** Explicit main-brain fault (never derived from a subagent failure). */
  main_brain_fault?: boolean;
}

/**
 * Collapse the live main-brain signal into the cockpit's orb state.
 *
 * The Brain Orb reflects ONLY the Main Brain itself. Subagent failures,
 * timeouts, attention items and pending completions stay visible on their own
 * nodes / badges, but must never turn the orb crimson. A low cache TTL is a
 * separate `cache_ttl_alert` hint and must never turn it yellow either.
 *
 * Precedence: context critical (`error`) > context warning (`warning`) >
 * actively thinking (`working`) > calm `idle`.
 */
export function computeBrainState(input: BrainStateInput): CockpitBrain {
  const brainActive = input.activity.brain_active === true;
  const activeSubagents = Math.max(0, asInt(input.active_subagents));
  const attentionCount = Math.max(0, asInt(input.attention_open_count));
  const pendingCount = Math.max(0, asInt(input.pending_completions_count));
  const usedPct = Math.max(0, asNumber(input.context_used_pct));
  const warnPct = Math.max(0, asNumber(input.context_warn_pct, 60));
  const criticalPct = Math.max(
    warnPct,
    asNumber(input.context_critical_pct, 80),
  );
  const cacheTtlAlert =
    input.ttl_warning_enabled !== false && input.ttl_risk === true;
  const source: CockpitBrain["source"] = brainActive
    ? input.activity.source
    : activeSubagents > 0
      ? "subagents"
      : input.activity.source;
  const healthSummary: CockpitBrainHealthSummary = {
    context_used_pct: usedPct,
    context_warn_pct: warnPct,
    context_critical_pct: criticalPct,
    cache_ttl_alert: cacheTtlAlert,
    cache_ttl_warning_enabled: input.ttl_warning_enabled !== false,
    active_subagents: activeSubagents,
    attention_open_count: attentionCount,
    pending_completions_count: pendingCount,
  };

  if (input.main_brain_fault === true) {
    return {
      state: "error",
      brain_active: brainActive,
      subagent_active: !brainActive && activeSubagents > 0,
      active_subagents: activeSubagents,
      source,
      reason: "main_brain_fault",
      cache_ttl_alert: cacheTtlAlert,
      health_summary: healthSummary,
    };
  }
  if (usedPct >= criticalPct) {
    return {
      state: "error",
      brain_active: brainActive,
      subagent_active: !brainActive && activeSubagents > 0,
      active_subagents: activeSubagents,
      source,
      reason: `context:${usedPct}%>=${criticalPct}%`,
      cache_ttl_alert: cacheTtlAlert,
      health_summary: healthSummary,
    };
  }
  if (usedPct >= warnPct) {
    return {
      state: "warning",
      brain_active: brainActive,
      subagent_active: !brainActive && activeSubagents > 0,
      active_subagents: activeSubagents,
      source,
      reason: `context:${usedPct}%>=${warnPct}%`,
      cache_ttl_alert: cacheTtlAlert,
      health_summary: healthSummary,
    };
  }
  if (brainActive) {
    return {
      state: "working",
      brain_active: true,
      subagent_active: false,
      active_subagents: activeSubagents,
      source,
      reason: input.activity.reason ?? "brain_active",
      cache_ttl_alert: cacheTtlAlert,
      health_summary: healthSummary,
    };
  }
  return {
    state: "idle",
    brain_active: false,
    subagent_active: activeSubagents > 0,
    active_subagents: activeSubagents,
    source,
    reason: null,
    cache_ttl_alert: cacheTtlAlert,
    health_summary: healthSummary,
  };
}

/** Build the unified, snake_case Native Cockpit snapshot. */
export function buildCockpitState(
  jobManager: JobManager,
  contextMonitor: ContextMonitor,
  options: BuildCockpitStateOptions = {},
): CockpitState {
  const projectRoot = options.projectRoot ?? options.project_root ?? null;
  const batchId = options.batchId ?? options.batch_id ?? null;
  const window = options.window ?? null;
  const autoFollow = options.autoFollow === true || options.auto_follow === true;
  const explicitConversationId = normalizeConversationId(
    options.conversationId ?? options.conversation_id ?? null,
  );
  // Auto-follow must resolve the globally freshest session. A host-derived
  // _meta conversation would otherwise pin this read to its originating
  // conversation even though the caller only asked to follow the live panel.
  // Host metadata still applies when auto-follow is off.
  const hostConversationId =
    autoFollow && !explicitConversationId
      ? null
      : normalizeConversationId(
          options.hostConversationId ?? options.host_conversation_id ?? null,
        );
  const binding = jobManager.boundConversationBinding();
  // Window scope: when this MCP process knows its own conversation, that
  // session owns the panel. A global `panel_active_session.latest` from another
  // Antigravity window must never steal focus (auto-follow/manual picks aside).
  const windowBinding =
    !autoFollow &&
    !explicitConversationId &&
    !hostConversationId &&
    binding?.scoped === true
      ? binding
      : null;
  const windowConversationId = windowBinding?.conversationId ?? null;
  const panelState = readPanelActiveSessions(jobManager.stateDir);
  const windowPanelEntry = windowConversationId
    ? [...Object.values(panelState.by_project ?? {}), ...(panelState.latest ? [panelState.latest] : [])]
        .find((entry) => entry.conversation_id === windowConversationId) ?? null
    : null;
  // Any genuine human prompt makes the wake-routing binding ineligible to
  // override the followed session; the binding is only a last-resort fallback.
  const hasUserPromptCandidate = userPromptPanelSessions(panelState).length > 0;
  // A manually opened (`+` menu) side panel must never leak another session's
  // scorecard/Star Map/Git Graph. Until the live hook tracker reports activity
  // strictly after the open, the whole cockpit stays in an explicit `unbound`
  // state (zero jobs) and only advertises recent sessions for a manual pick.
  const unboundSinceRaw = options.unboundSince ?? options.unbound_since ?? null;
  const unboundSince =
    typeof unboundSinceRaw === "number" && Number.isFinite(unboundSinceRaw)
      ? unboundSinceRaw
      : null;
  const openedAtRaw =
    options.unboundOpenedAt ?? options.unbound_opened_at ?? null;
  const requestIsUnbound =
    unboundSince !== null && !explicitConversationId && !hostConversationId;
  // Auto-follow ignores the sticky project the panel displayed last. It resolves
  // the globally freshest conversation first, then derives that conversation's
  // own project so the whole payload follows Project B immediately.
  const autoTarget =
    !requestIsUnbound && autoFollow && !explicitConversationId
      ? resolveAutoFollowTarget(jobManager, contextMonitor, {
          fallbackProjectRoot: projectRoot,
          window,
        })
      : null;
  // Once the panel registry shows genuinely newer activity, that conversation
  // owns the manual panel immediately; the card upgrades to a pinned session.
  const boundByProgress = requestIsUnbound
    ? panelActivitySince(jobManager.stateDir, unboundSince, {
        scopeKey: jobManager.lsScopeKey(projectRoot),
        ownerPpid: process.ppid,
      })
    : null;
  const unbound = requestIsUnbound && boundByProgress === null;
  const openedAt =
    typeof openedAtRaw === "number" && Number.isFinite(openedAtRaw)
      ? openedAtRaw
      : unboundSince;
  const boundConversationId = boundByProgress?.conversation_id ?? null;
  const effectiveProjectRoot =
    boundByProgress?.project_root ?? autoTarget?.projectRoot ?? projectRoot;
  const panelSession = unbound
    ? null
    : boundByProgress
      ? boundByProgress
      : autoTarget?.conversationId
        ? [...Object.values(panelState.by_project ?? {}), ...(panelState.latest ? [panelState.latest] : [])]
            .find((entry) => entry.conversation_id === autoTarget.conversationId) ?? null
        : windowConversationId
          ? windowPanelEntry ?? {
              conversation_id: windowConversationId,
              project_root: windowBinding?.projectRoot ?? null,
              updated_at: windowBinding?.updatedAt ?? 0,
              source: "host" as const,
            }
          : selectPanelActiveSession(panelState, effectiveProjectRoot);
  const linkedConversationIds = linkedProjectConversationIds(
    jobManager,
    effectiveProjectRoot,
    panelSession,
  );
  // Unbound: scope to a sentinel that matches no job, so no other session's
  // work is ever visible while the panel waits for its owner.
  const queryConversationId = unbound
    ? UNBOUND_CONVERSATION_SENTINEL
    : boundConversationId;
  // One context scan resolves both the active conversation and the context
  // cards. The discovery scan is always needed to compare monitor freshness,
  // even when an explicit/host conversation was supplied.
  const discoverySnapshot = contextMonitor.snapshotWithWindows(
    unbound
      ? null
      : explicitConversationId ??
        hostConversationId ??
        queryConversationId ??
        autoTarget?.conversationId ??
        panelSession?.conversation_id ??
        null,
    window,
    // Auto-follow resolves an explicit conversation by id; filtering the
    // discovery scan by the previous project could reject it and paint the
    // previous project's context. Project scoping happens later on the dashboard.
    autoFollow ? null : effectiveProjectRoot,
  );
  const monitorSession = unbound
    ? null
    : pickMonitorConversation(
        discoverySnapshot.primary.conversations,
        effectiveProjectRoot,
        linkedConversationIds,
      );

  let resolvedConversationId: string | null = null;
  let sessionSource: CockpitSessionSource = "none";
  if (explicitConversationId) {
    resolvedConversationId = explicitConversationId;
    sessionSource = "explicit";
  } else if (hostConversationId) {
    resolvedConversationId = hostConversationId;
    sessionSource = "host";
  } else if (boundConversationId) {
    // A manual panel that finally saw live activity binds as a host session.
    resolvedConversationId = boundConversationId;
    sessionSource = "host";
  } else if (unbound) {
    // No owner yet: never fall through to the wake binding or the monitor, or
    // the manual panel would show another conversation's work.
    resolvedConversationId = null;
    sessionSource = "unbound";
  } else if (autoTarget?.conversationId) {
    // Already the globally freshest live conversation across every project.
    resolvedConversationId = autoTarget.conversationId;
    sessionSource = autoTarget.source;
  } else if (windowConversationId) {
    // This window's own LS/conversation wins over another window's tracker.
    resolvedConversationId = windowConversationId;
    sessionSource = "host";
  } else {
    const candidates: Array<{
      conversation_id: string;
      updated_at: number;
      source: "hook_active" | "monitor";
    }> = [];
    if (panelSession) {
      candidates.push({
        conversation_id: panelSession.conversation_id,
        updated_at: panelSession.updated_at,
        source: "hook_active",
      });
    }
    if (monitorSession) {
      candidates.push({
        conversation_id: monitorSession.conversation_id,
        updated_at: monitorSession.updated_at,
        source: "monitor",
      });
    }
    const freshest = candidates.reduce<(typeof candidates)[number] | null>(
      (best, candidate) =>
        !best || candidate.updated_at > best.updated_at ? candidate : best,
      null,
    );
    // The wake-routing binding is the lowest fallback. It intentionally has no
    // TTL, so it must never outrank a fresher hook-active or monitor session.
    if (freshest && (!binding || freshest.updated_at >= binding.updatedAt)) {
      resolvedConversationId = freshest.conversation_id;
      sessionSource = freshest.source;
    } else if (binding && !hasUserPromptCandidate) {
      resolvedConversationId = binding.conversationId;
      sessionSource = "bound";
    } else if (freshest) {
      resolvedConversationId = freshest.conversation_id;
      sessionSource = freshest.source;
    }
  }

  const discoveryInputId =
    unbound
      ? null
      : explicitConversationId ??
        hostConversationId ??
        boundConversationId ??
        autoTarget?.conversationId ??
        windowConversationId ??
        panelSession?.conversation_id ??
        null;
  const pinnedSession = sessionSource === "explicit" || sessionSource === "host";
  const shouldRescan =
    !unbound &&
    Boolean(resolvedConversationId) &&
    (resolvedConversationId !== discoveryInputId ||
      // The discovery scan was project-filtered; a pinned session may belong to
      // another project, so re-read it by id alone.
      (pinnedSession && projectRoot !== null));
  const contextSnapshot = shouldRescan
    ? contextMonitor.snapshotWithWindows(
        resolvedConversationId,
        window,
        pinnedSession ? null : effectiveProjectRoot,
      )
    : discoverySnapshot;
  const primary = contextSnapshot.primary as Dict;
  const activeConversation = unbound
    ? null
    : typeof primary.active_conversation_id === "string"
      ? primary.active_conversation_id
      : null;
  // Explicit/host ids are authoritative even when the monitor has no transcript
  // for them yet; auto-follow resolves above.
  const conversationId = unbound
    ? null
    : resolvedConversationId ?? activeConversation;
  const primaryContext = isDict(primary.context) ? primary.context : {};
  const conversationTitle =
    typeof primaryContext.title === "string" && primaryContext.title.trim()
      ? primaryContext.title.trim()
      : null;
  const requestedScope = options.scope ?? null;
  // Explicit `session` always wins. When the caller omits scope, an explicit
  // project/batch hint selects project scope; a bare side-panel poll (no hints)
  // defaults to the whole conversation.
  const scope: "session" | "project" = autoFollow
    ? "session"
    : requestedScope === "project"
      ? "project"
      : requestedScope === "session"
        ? "session"
        : projectRoot || batchId
          ? "project"
          : "session";

  const dashboard = jobManager.getDashboardState({
    limit: options.limit ?? 40,
    selectedJobId: options.selectedJobId ?? options.selected_job_id ?? null,
    // `scope: "session"` spans every batch in the conversation, so forwarding a
    // batch hint here would only encourage a single-batch regression.
    batchId: scope === "session" ? null : batchId,
    projectRoot: effectiveProjectRoot,
    scope,
    // The sentinel keeps an unbound panel's job list empty: it can never equal
    // a real `origin_conversation_id`, so no other session leaks in.
    conversationId: unbound ? UNBOUND_CONVERSATION_SENTINEL : conversationId,
    conversationTitle,
  });
  if (unbound && isDict(dashboard.session)) {
    dashboard.session.conversation_id = null;
    dashboard.session.scoped = true;
    dashboard.session.title = null;
  }
  const jobs: Dict[] = Array.isArray(dashboard.jobs) ? dashboard.jobs : [];
  // `jobs` is the display window (limit). Session scorecard and attention must
  // aggregate the entire active scope so a short page limit cannot hide work.
  const allJobs: Dict[] = Array.isArray(dashboard.all_jobs) ? dashboard.all_jobs : jobs;
  const activeCount = allJobs.filter((job) => statusText(job.status) === "running").length;
  const attention = attentionForJobs(allJobs, {
    stateDir: jobManager.stateDir,
    conversationId,
    now: asNumber(dashboard.generated_at, jobManager.now()),
  });
  const attentionOpenCount = [...attention.values()].filter((entry) => entry.active).length;
  const priority = priorityFor(allJobs, activeCount, attention);
  const pulse = pulseFor(allJobs, priority, attention);
  const activeProject = isDict(dashboard.active_project) ? dashboard.active_project : {};
  const resolvedRoot =
    typeof activeProject.project_root === "string" ? activeProject.project_root : null;
  const resolvedName =
    typeof activeProject.project_name === "string" ? activeProject.project_name : null;
  const focusBatchId =
    typeof dashboard.focus_batch_id === "string" ? dashboard.focus_batch_id : null;
  const rawCapabilities = isDict(dashboard.capabilities)
    ? dashboard.capabilities
    : probeEnvironmentCapabilities({
        stateDir: jobManager.stateDir,
        pluginRoot: jobManager.pluginRoot,
        env: jobManager.environment(),
      });
  const dashboardCapabilities: EnvironmentCapabilities = {
    dsh: rawCapabilities.dsh === true,
    claude: rawCapabilities.claude === true,
    codex: rawCapabilities.codex === true,
    agentapi: rawCapabilities.agentapi === true,
    ...(Array.isArray(rawCapabilities.executors)
      ? { executors: rawCapabilities.executors }
      : {}),
  };
  // Persisted unified settings are the single source of truth for these two
  // controls. The dashboard payload is a derived view: never let a stale
  // dashboard/manifest default overwrite a fresh user click.
  const unifiedSettings = readUnifiedSettings(jobManager.stateDir, {
    pluginRoot: jobManager.pluginRoot,
    env: jobManager.environment(),
  });
  const settings: CockpitSettingsWire = { ...unifiedSettings };
  const defaultExecutor = asString(settings.default_executor, "dsh");
  const delegationGranularity = asString(
    settings.delegation_granularity,
    "balanced",
  );
  dashboard.default_executor = defaultExecutor;
  dashboard.delegation_granularity = delegationGranularity;
  if (isDict(dashboard.settings)) {
    dashboard.settings = {
      ...dashboard.settings,
      default_executor: defaultExecutor,
      delegation_granularity: delegationGranularity,
    };
  }
  const executors = executorStatusesFromCapabilities(
    rawCapabilities,
    defaultExecutor,
  );
  const sessionInfo = isDict(dashboard.session) ? dashboard.session : {};
  const scopedConversationId =
    conversationId ?? (asString(sessionInfo.conversation_id) || null);
  const context = cockpitContext(
    contextMonitor,
    resolvedRoot,
    window,
    scopedConversationId,
    jobs,
    contextSnapshot,
  );
  // Lazy hygiene: a newer batch in this conversation supersedes stale inbox
  // entries from earlier batches.
  pruneStalePendingCompletions(jobManager.stateDir, scopedConversationId);
  const pending: PendingCompletion[] = listPendingCompletions(
    jobManager.stateDir,
    scopedConversationId,
  );
  if (scopedConversationId && sessionSource === "none") {
    sessionSource = "monitor";
  }
  const resolvedRecentSessions = recentSessionsFor(
    primary.conversations,
    unbound ? null : scopedConversationId,
    effectiveProjectRoot,
    conversationJobCounts(jobManager),
    {
      // Auto-follow is cross-project by definition; an unbound manual panel must
      // also list every project so the user can pick any recent session. Strict
      // project-scoped reads keep the B2 isolation guarantee.
      allProjects: unbound || autoFollow || !effectiveProjectRoot,
      panelState,
      jobManager,
    },
  );
  const session: CockpitSession = {
    conversation_id: unbound ? null : scopedConversationId,
    title: unbound ? null : conversationTitle ?? (asString(sessionInfo.title) || null),
    scoped: sessionInfo.scoped === true,
    source: sessionSource,
    // Host/model opens are scoped for this read but stay in follow mode; only
    // an explicit conversation selection is a permanent pin.
    pinned: sessionSource === "explicit",
    unbound,
    opened_at: unbound ? openedAt : null,
    recent_sessions: resolvedRecentSessions,
  };
  if (isDict(context.settings)) {
    // Keep the nested context card and the top-level settings object identical
    // for the unified keys (including manager-env read overrides).
    context.settings = { ...context.settings, ...settings };
  }
  const brainActivity: BrainActivityResult = detectBrainActivitySync({
    stateDir: jobManager.stateDir,
    conversationId: scopedConversationId,
    antigravityDir: contextMonitor.antigravity_dir,
    env: jobManager.environment(),
    now: asNumber(dashboard.generated_at, jobManager.now()),
  });
  const brain = computeBrainState({
    activity: brainActivity,
    active_subagents: activeCount,
    attention_open_count: attentionOpenCount,
    context_used_pct: asNumber(context.used_pct),
    context_warn_pct: asNumber(settings.context_warn_pct, 60),
    context_critical_pct: asNumber(
      settings.context_critical_pct ?? context.critical_pct,
      80,
    ),
    ttl_risk: context.ttl_risk === true,
    ttl_warning_enabled: settings.ttl_warning_enabled !== false,
    pending_completions_count: pending.length,
  });
  const topology = topologyFor(
    jobs,
    focusBatchId,
    priority,
    pulse,
    attention,
    brain,
  );

  return {
    generated_at: asNumber(dashboard.generated_at, jobManager.now()),
    project_root: resolvedRoot,
    project_name: resolvedName,
    build_info: getBackendBuildInfo(),
    capabilities: dashboardCapabilities,
    executors,
    settings,
    default_executor: defaultExecutor,
    delegation_granularity: delegationGranularity,
    lifecycle: priority,
    attention_open_count: attentionOpenCount,
    priority_state: priority,
    brain,
    pulse,
    topology,
    context,
    dashboard,
    session,
    pending_completions: pendingCompletionSummary(pending, {
      mode: settings.interjected_wake_mode,
      graceSec: settings.interjected_wake_grace_sec,
    }),
    pending_completions_count: pending.length,
    session_scorecard: sessionScorecardFor(
      allJobs,
      context,
      pending.length,
      asNumber(dashboard.generated_at, jobManager.now()),
    ),
  };
}
