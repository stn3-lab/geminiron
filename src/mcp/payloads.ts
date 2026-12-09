// Shared payload builders and panel-conversation binding helpers.
// These functions are transport-agnostic: tools, app endpoints, and the
// JSON-RPC layer all shape their responses through them.

import { ALL_PROJECTS_ROOT, JobManager } from "../jobs/jobs";
import { ContextMonitor } from "../cockpit/context_monitor";
import {
  conversationJobCounts,
  recentSessionsFor,
} from "../cockpit/bridge/session_view";
import { normalizeConversationId } from "../shared/conversation_id";
import {
  freshPanelOpenIntent,
  readPanelActiveSessions,
  UNBOUND_CONVERSATION_SENTINEL,
} from "../shared/panel_session";
import {
  listPendingCompletions,
  pendingCompletionSummary,
  pruneStalePendingCompletions,
} from "../wake/pending_completions";
import { syncAllSidebarTitles } from "../cockpit/sidebar_title";
import { DASHBOARD_URI, SIDE_PANEL_URI } from "./resources";

export type Dict = Record<string, any>;

/** The manager/monitor pair every tool handler operates against. */
export interface ToolHost {
  readonly manager: JobManager;
  readonly monitor: ContextMonitor;
}

/** Conversation binding resolved once per tool call from args + host metadata. */
export interface ToolCallContext {
  explicitConversationId: string | null;
  hostConversationId: string | null;
  requestedConversationId: string | null;
  autoFollow: boolean;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

const HOST_CONVERSATION_KEYS = [
  "conversation_id",
  "conversationId",
  "cascade_id",
  "cascadeId",
  "session_id",
  "sessionId",
] as const;

export function isRecord(value: unknown): value is Dict {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Extract a host-supplied conversation id from MCP tool-call metadata.
 *
 * Hosts differ: Antigravity may send `cascadeId`, other clients `session_id`,
 * and MCP Apps may nest the value under `_meta.ui`. Search a few levels while
 * still only trusting the known conversation keys.
 */
export function metaConversationId(meta: unknown, depth = 0): string | null {
  if (!isRecord(meta) || depth > 4) return null;
  for (const key of HOST_CONVERSATION_KEYS) {
    const value = meta[key];
    const id = normalizeConversationId(value);
    if (id) return id;
  }
  for (const value of Object.values(meta)) {
    if (isRecord(value)) {
      const nested = metaConversationId(value, depth + 1);
      if (nested) return nested;
    }
  }
  return null;
}

export function toolCallMeta(req: Dict, params: Dict): Dict {
  const merged: Dict = {};
  for (const source of [req._meta, req.extra, params._meta, params.meta, params.extra]) {
    if (isRecord(source)) Object.assign(merged, source);
  }
  return merged;
}

export function conversationFromArgs(args: Dict): string | null {
  for (const key of HOST_CONVERSATION_KEYS) {
    const id = normalizeConversationId(args[key]);
    if (id) return id;
  }
  return null;
}

export function resolvePanelConversation(
  args: Dict,
  meta: Dict,
): { explicit: string | null; host: string | null } {
  const explicit = conversationFromArgs(args);
  const host = explicit ? null : metaConversationId(meta);
  return { explicit, host };
}

/** True when `open_side_panel` was called with real (non-empty) arguments. */
export function hasPanelOpenArguments(args: Dict): boolean {
  for (const key of [
    "project_root",
    "projectRoot",
    "cwd",
    "batch_id",
    "batchId",
    "job_id",
    "jobId",
    "conversation_id",
    "conversationId",
    "cascade_id",
    "cascadeId",
    "session_id",
    "sessionId",
  ]) {
    const value = args[key];
    if (typeof value === "string" && value.trim()) return true;
  }
  // An explicit `auto_follow` request is a real instruction, not a bare `+`
  // open: the user deliberately asked to follow the live session.
  return args.auto_follow === true || args.autoFollow === true;
}

/**
 * Resolve the conversation that owns a model-initiated `open_side_panel`.
 *
 * Precedence: explicit argument → host `_meta` → fresh PreToolUse
 * `panel_open_intent`. The intent exists because Antigravity does not attach
 * `_meta.cascadeId` to aux-pane MCP calls: without it, Conversation A's own
 * panel stayed in global auto-follow and showed Conversation B.
 *
 * A bare `+`-menu open (`{}`) deliberately resolves nothing: it becomes an
 * honest `unbound` panel instead of inheriting another session.
 */
export function resolveOpenPanelOwner(
  manager: JobManager,
  args: Dict,
  explicit: string | null,
  host: string | null,
): {
  conversationId: string | null;
  source: "explicit" | "host" | "bound" | "none";
} {
  if (explicit) return { conversationId: explicit, source: "explicit" };
  if (host) return { conversationId: host, source: "host" };
  // This window's own strict binding is a safe fallback for a bare `+` open
  // (and for model-initiated opens whose PreToolUse intent was missed). A
  // The global binding is deliberately not used: another window's session must
  // never bind this pane.
  const own = manager.boundConversationBinding();
  const ownScoped =
    own?.scoped === true ? own.conversationId : null;
  const wantsAutoFollow =
    args.auto_follow === true || args.autoFollow === true;
  if (wantsAutoFollow) {
    return { conversationId: null, source: "none" };
  }
  if (!hasPanelOpenArguments(args)) {
    return ownScoped
      ? { conversationId: ownScoped, source: "bound" }
      : { conversationId: null, source: "none" };
  }
  const intent = freshPanelOpenIntent(manager.stateDir, {
    now: manager.now(),
    projectRoot: args.project_root ?? args.projectRoot ?? args.cwd ?? null,
    batchId: args.batch_id ?? args.batchId ?? null,
    scopeKey: manager.lsScopeKey(
      args.project_root || args.projectRoot || args.cwd,
    ),
    ownerPpid: process.ppid,
  });
  if (intent) return { conversationId: intent.conversation_id, source: "host" };
  if (ownScoped) return { conversationId: ownScoped, source: "bound" };
  return { conversationId: null, source: "none" };
}

/**
 * Resolve the calling panel's conversation.
 *
 * This deliberately does NOT write `panel_active_session.json`: that file is
 * the *human prompt* signal used to auto-bind a manually opened (`+`) panel.
 * A tool call (even one carrying an explicit `conversation_id`) is not a human
 * prompt, and recording it here let Session B's `open_side_panel` hijack
 * Session A's `unbound` / `auto_follow` panel. An explicit id simply pins the
 * panel that called the tool; `panel_open_intent.json` covers model-initiated
 * opens that carry no `_meta.cascadeId`.
 */
export function resolvePanelSession(
  args: Dict,
  meta: Dict,
): { explicit: string | null; host: string | null } {
  return resolvePanelConversation(args, meta);
}

export function dashboardPayload(
  manager: JobManager,
  options: {
    surface?: string;
    projectRoot?: string | null;
    cwd?: string | null;
    batchId?: string | null;
    jobId?: string | null;
    scope?: "session" | "project" | null;
    conversationId?: string | null;
    /** How `conversationId` was chosen; echoed so the UI knows not to re-pin. */
    conversationSource?: "explicit" | "host" | "bound" | "none";
    /** Context monitor used to resolve the real title/recent sessions. */
    monitor?: ContextMonitor | null;
    autoFollow?: boolean;
    /** A manual `+` open with no owner yet: paint "waiting to bind". */
    unbound?: boolean;
    /** Epoch seconds when that manual open happened. */
    openedAt?: number | null;
    limit?: number;
  } = {},
): Dict {
  const surface = options.surface ?? "inline";
  const projectArg = options.projectRoot || options.cwd || null;
  const conversationSource = options.conversationSource;
  const unbound = options.unbound === true;
  // A host/explicit conversation is authoritative: scope the dashboard to that
  // session so another conversation's jobs can never leak into the panel.
  const pinnedScope =
    options.scope === null || options.scope === undefined
      ? conversationSource === "explicit" ||
        conversationSource === "host" ||
        conversationSource === "bound"
        ? "session"
        : null
      : options.scope;
  const state = manager.getDashboardState({
    limit: options.limit ?? 40,
    selectedJobId: options.jobId ?? null,
    batchId: options.batchId ?? null,
    projectRoot: projectArg,
    scope: pinnedScope,
    // The sentinel matches no real `origin_conversation_id`, so an unbound
    // panel's job list is genuinely empty rather than another session's work.
    conversationId: unbound
      ? UNBOUND_CONVERSATION_SENTINEL
      : options.conversationId ?? null,
    autoFollow: options.autoFollow === true,
  });
  const activeProject = state.active_project ?? {};
  const activeRoot = activeProject.project_root;
  if (projectArg && activeRoot && activeRoot !== ALL_PROJECTS_ROOT) {
    manager.saveActiveContext(activeRoot, activeProject.project_name, state.focus_batch_id);
  }
  state.surface = surface;
  const conversationId = unbound
    ? ""
    : state.session?.conversation_id ?? manager.currentConversationId();
  let conversationTitle =
    !unbound && state.session && typeof state.session.title === "string"
      ? state.session.title
      : null;
  if (!unbound && conversationId && options.monitor) {
    try {
      const snapshot = options.monitor.snapshotWithWindows(conversationId, null, null);
      const primary = snapshot.primary as Dict;
      const conversations = Array.isArray(primary.conversations)
        ? (primary.conversations as Dict[])
        : [];
      const match = conversations.find(
        (entry) => entry.conversation_id === conversationId,
      );
      const context = isRecord(primary.context) ? primary.context : {};
      conversationTitle =
        (match && typeof match.title === "string" && match.title.trim()
          ? match.title.trim()
          : typeof context.title === "string" && context.title.trim()
            ? context.title.trim()
            : conversationTitle) ?? null;
      if (state.session && typeof state.session === "object") {
        const recent = recentSessionsFor(
          conversations,
          conversationId,
          projectArg,
          conversationJobCounts(manager),
          {
            allProjects: !projectArg || projectArg === ALL_PROJECTS_ROOT,
            panelState: readPanelActiveSessions(manager.stateDir),
            jobManager: manager,
          },
        );
        state.session.recent_sessions = recent;
        if (!conversationTitle) {
          const own = recent.find(
            (entry) => entry.conversation_id === conversationId,
          );
          conversationTitle = own?.title ?? null;
        }
      }
    } catch {
      // Title/recent enrichment is best effort and must never break an open.
    }
  }
  if (state.session && typeof state.session === "object") {
    state.session.title = unbound ? null : conversationTitle;
    if (!Array.isArray(state.session.recent_sessions)) {
      state.session.recent_sessions = [];
    }
  }
  const resolvedSource = unbound
    ? "unbound"
    : conversationSource ??
      (options.conversationId ? "explicit" : conversationId ? "bound" : "none");
  if (state.session && typeof state.session === "object") {
    state.session.source = resolvedSource;
    // Automatic host/model opens stay in follow mode; only an explicit
    // conversation argument (or a user picker pin) is permanent.
    state.session.pinned = !unbound && resolvedSource === "explicit";
    state.session.unbound = unbound;
    state.session.opened_at = unbound ? options.openedAt ?? manager.now() : null;
    if (unbound) {
      state.session.conversation_id = null;
      state.session.title = null;
    }
    if (!Array.isArray(state.session.recent_sessions)) {
      state.session.recent_sessions = [];
    }
  }
  // Lazy stale-batch pruning removes zombie inbox entries on the next cockpit
  // refresh.
  pruneStalePendingCompletions(manager.stateDir, conversationId);
  const pending = pendingCompletionSummary(
    listPendingCompletions(manager.stateDir, conversationId),
  );
  state.pending_completions = pending;
  state.pending_completions_count = pending.length;
  const summary = {
    dashboard: surface === "side_panel" ? SIDE_PANEL_URI : DASHBOARD_URI,
    surface,
    active_project: activeProject,
    focus_batch_id: state.focus_batch_id,
    focus_job_id: state.focus_job_id,
    session: state.session ?? null,
    jobs: state.summary.total,
    running: state.summary.running,
    pending_completions: pending,
  };
  return { _content: summary, _structured: state };
}

export function contextMonitorPayload(
  monitor: ContextMonitor,
  options: {
    conversationId?: string | null;
    window?: string | null;
    projectRoot?: string | null;
  } = {},
): Dict {
  const payload = monitor.snapshot(
    options.conversationId ?? null,
    options.window ?? null,
    options.projectRoot ?? null,
  ) as Dict;
  const context = payload.context;
  const summary = {
    surface: payload.surface,
    conversation_id: payload.active_conversation_id,
    title: context.title,
    total_used_tokens: context.total_used_tokens,
    window_limit: context.window_limit,
    used_pct: context.used_pct,
    free_space_tokens: context.free_space_tokens,
    alerts: payload.alerts.length,
    window: payload.window,
  };
  return { _content: summary, _structured: payload };
}

export function trajectoryPayload(
  monitor: ContextMonitor,
  options: {
    conversationId?: string | null;
    projectRoot?: string | null;
    limit?: number;
    beforeStep?: number | null;
  } = {},
): Dict {
  const payload = monitor.trajectorySnapshot({
    conversationId: options.conversationId ?? null,
    projectRoot: options.projectRoot ?? null,
    limit: options.limit,
    beforeStep: options.beforeStep ?? null,
  });
  return {
    _content: {
      surface: payload.surface,
      conversation_id: payload.conversation_id,
      title: payload.title,
      total_steps: payload.total_steps,
      returned_steps: payload.returned_steps,
      truncated: payload.truncated,
      turns: payload.stats.turns,
      steps: payload.stats.steps,
      llm_ms: payload.stats.llm_ms,
      tool_ms: payload.stats.tool_ms,
      estimated: payload.stats.estimated,
      executors: payload.executors.length,
    },
    _structured: payload as unknown as Dict,
  };
}

/** Re-sync every tracked sidebar title after a settings toggle is persisted. */
export function syncSidebarTitlesIfPatched(manager: JobManager, patch: unknown): void {
  if (!isRecord(patch)) return;
  if (!("sidebar_title_status" in patch) && patch.reset !== true) return;
  void syncAllSidebarTitles(manager.stateDir, {
    env: manager.environment(),
  }).catch(() => undefined);
}

/** Build the effective settings summary echoed by update_settings. */
export function settingsSummary(settings: Dict): Dict {
  return {
    delegation_granularity: settings.delegation_granularity,
    default_executor: settings.default_executor,
    strict_delegate: settings.strict_delegate,
    poll_guard_enabled: settings.poll_guard_enabled,
    context_warn_pct: settings.context_warn_pct,
    context_critical_pct: settings.context_critical_pct,
    ttl_warning_enabled: settings.ttl_warning_enabled,
    ttl_warning_minutes: settings.ttl_warning_minutes,
    language: settings.language,
    developer_tools_enabled: settings.developer_tools_enabled,
    sidebar_title_status: settings.sidebar_title_status,
    interjected_wake_mode: settings.interjected_wake_mode,
    interjected_wake_grace_sec: settings.interjected_wake_grace_sec,
    env_overrides: settings.env_overrides ?? {},
  };
}
