// Session binding, focus resolution, project switching and multi-session
// selection (panel tracker, context monitor transcripts, wake binding).
import * as path from "node:path";

import type { JobManager } from "../../jobs/jobs";
import { normalizeConversationId } from "../../shared/conversation_id";
import {
  readPanelActiveSessions,
  userPromptPanelSessions,
} from "../../shared/panel_session";
import { safeRealpath } from "../../shared/utils";
import type { ContextMonitor } from "../context_monitor";
import { asInt, isDict } from "./shared";
import type { CockpitRecentSession, CockpitSessionSource } from "./types";

export function timestampSeconds(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value > 1e11 ? value / 1000 : value;
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed / 1000;
  }
  return 0;
}

export function normalizedRoot(value: string | null): string | null {
  if (!value || value === "__all__") return null;
  const resolved = safeRealpath(value).replace(/\\/g, "/").replace(/\/+$/, "");
  return resolved || null;
}

export function projectMatches(left: unknown, right: string | null): boolean {
  const leftRoot = normalizedRoot(typeof left === "string" ? left : null);
  const rightRoot = normalizedRoot(right);
  if (!leftRoot || !rightRoot) return false;
  return (
    leftRoot === rightRoot ||
    leftRoot.startsWith(`${rightRoot}/`) ||
    rightRoot.startsWith(`${leftRoot}/`)
  );
}

interface MonitorConversationCandidate {
  conversation_id: string;
  title: string | null;
  updated_at: number;
  project_root: string | null;
  project_name: string | null;
  turns_count: number;
}

export function monitorConversationCandidate(value: unknown): MonitorConversationCandidate | null {
  if (!isDict(value)) return null;
  const conversationId = normalizeConversationId(value.id ?? value.conversation_id);
  if (!conversationId) return null;
  return {
    conversation_id: conversationId,
    title: typeof value.title === "string" && value.title.trim() ? value.title.trim() : null,
    updated_at: timestampSeconds(value.updated_at ?? value.updatedAt),
    project_root: typeof value.project_root === "string" ? value.project_root : null,
    project_name:
      typeof value.project_name === "string" && value.project_name.trim()
        ? value.project_name.trim()
        : null,
    turns_count: asInt(value.turns_count ?? value.turnsCount),
  };
}

/**
 * Newest monitor conversation for the target project.
 *
 * `conversations` is already sorted newest-first. A brand-new 0-message
 * conversation has no inferred project yet, so it may win only when it is
 * demonstrably tied to the target project (panel tracker / project job) or
 * when the project has no conversation of its own at all. An unprojected
 * conversation from another project must never override the target's session.
 */
export function pickMonitorConversation(
  conversations: unknown[],
  projectRoot: string | null,
  linkedConversationIds: ReadonlySet<string> = new Set(),
): MonitorConversationCandidate | null {
  const list = conversations
    .map(monitorConversationCandidate)
    .filter((entry): entry is MonitorConversationCandidate => entry !== null)
    .sort((left, right) => right.updated_at - left.updated_at);
  const newest = list[0] ?? null;
  if (!newest) return null;
  if (!projectRoot || projectRoot === "__all__") return newest;

  const matches = list.filter((entry) => projectMatches(entry.project_root, projectRoot));
  const bestMatch = matches[0] ?? null;
  const unprojectedNewest = !newest.project_root;
  const newestIsLinked = linkedConversationIds.has(newest.conversation_id);
  if (
    unprojectedNewest &&
    (newestIsLinked || newest.turns_count > 0) &&
    (!bestMatch || newest.updated_at >= bestMatch.updated_at)
  ) {
    return newest;
  }
  if (bestMatch) return bestMatch;
  // No project-owned transcript exists: only a conversation explicitly tied to
  // this project (tracker or job origin) may be followed. Returning an
  // arbitrary unprojected newest would leak another project's blank session.
  if (unprojectedNewest && (newestIsLinked || newest.turns_count > 0)) return newest;
  return null;
}

const RECENT_SESSIONS_LIMIT = 10;

interface RecentSessionCandidate {
  conversation_id: string;
  title: string | null;
  updated_at: number;
  project_root: string | null;
  project_name: string | null;
  job_count: number;
}

/**
 * Merge panel-tracker, monitor-transcript, and job-origin sessions into one
 * newest-first switcher list. The tag needs a project root/name on every entry.
 *
 * With `allProjects` false the caller is a strict project-scoped API read, so a
 * foreign conversation may only appear when it is the explicitly resolved one.
 */
export function recentSessionsFor(
  conversations: unknown[],
  resolvedId: string | null,
  projectRoot: string | null,
  jobCounts: ReadonlyMap<string, number>,
  options: {
    allProjects?: boolean;
    panelState?: ReturnType<typeof readPanelActiveSessions> | null;
    jobManager?: JobManager | null;
  } = {},
): CockpitRecentSession[] {
  const allProjects =
    options.allProjects === true || !projectRoot || projectRoot === "__all__";
  const scoped = (entry: { conversation_id: string; project_root: string | null }): boolean => {
    if (allProjects) return true;
    if (entry.conversation_id === resolvedId) return true;
    return projectMatches(entry.project_root, projectRoot);
  };
  const merged = new Map<string, RecentSessionCandidate>();
  const add = (candidate: RecentSessionCandidate): void => {
    if (!candidate.conversation_id || !scoped(candidate)) return;
    const existing = merged.get(candidate.conversation_id);
    if (!existing) {
      merged.set(candidate.conversation_id, candidate);
      return;
    }
    // Fill gaps rather than letting a later, poorer source erase metadata.
    if (!existing.title && candidate.title) existing.title = candidate.title;
    if (!existing.project_root && candidate.project_root) {
      existing.project_root = candidate.project_root;
    }
    if (!existing.project_name && candidate.project_name) {
      existing.project_name = candidate.project_name;
    }
    existing.updated_at = Math.max(existing.updated_at, candidate.updated_at);
    existing.job_count = Math.max(existing.job_count, candidate.job_count);
  };

  for (const raw of conversations) {
    const entry = monitorConversationCandidate(raw);
    if (!entry) continue;
    add({
      conversation_id: entry.conversation_id,
      title: entry.title,
      updated_at: entry.updated_at,
      project_root: entry.project_root,
      project_name:
        entry.project_name ??
        (entry.project_root ? path.basename(entry.project_root) || null : null),
      job_count: jobCounts.get(entry.conversation_id) ?? 0,
    });
  }

  const panelState = options.panelState;
  if (panelState) {
    const panelEntries = [
      ...Object.values(panelState.by_project ?? {}),
      ...(panelState.latest ? [panelState.latest] : []),
    ];
    for (const entry of panelEntries) {
      add({
        conversation_id: entry.conversation_id,
        title: null,
        updated_at: entry.updated_at,
        project_root: entry.project_root,
        project_name: entry.project_root
          ? path.basename(entry.project_root) || null
          : null,
        job_count: jobCounts.get(entry.conversation_id) ?? 0,
      });
    }
  }

  const jobManager = options.jobManager;
  if (jobManager) {
    for (const job of jobManager._load_all_metas()) {
      const conversationId = normalizeConversationId(job.origin_conversation_id);
      if (!conversationId) continue;
      const root =
        typeof job.project_root === "string" && job.project_root.trim()
          ? job.project_root.trim()
          : null;
      add({
        conversation_id: conversationId,
        title:
          typeof job.task_title === "string" && job.task_title.trim()
            ? job.task_title.trim()
            : null,
        updated_at: timestampSeconds(
          job.finished_at ?? job.updated_at ?? job.created_at ?? 0,
        ),
        project_root: root,
        project_name:
          typeof job.project_name === "string" && job.project_name.trim()
            ? job.project_name.trim()
            : root
              ? path.basename(root) || null
              : null,
        job_count: jobCounts.get(conversationId) ?? 0,
      });
    }
  }

  // The resolved session may not have a transcript yet; keep it visible even
  // when it has no timestamp of its own.
  if (resolvedId && !merged.has(resolvedId)) {
    merged.set(resolvedId, {
      conversation_id: resolvedId,
      title: null,
      updated_at: 0,
      project_root: allProjects ? null : projectRoot,
      project_name: allProjects ? null : projectRoot ? path.basename(projectRoot) || null : null,
      job_count: jobCounts.get(resolvedId) ?? 0,
    });
  }

  return [...merged.values()]
    .sort((left, right) => right.updated_at - left.updated_at)
    .slice(0, RECENT_SESSIONS_LIMIT)
    .map((entry) => ({
      conversation_id: entry.conversation_id,
      title: entry.title,
      updated_at: entry.updated_at,
      job_count: entry.job_count,
      active: entry.conversation_id === resolvedId,
      project_root: entry.project_root,
      project_name: entry.project_name,
    }));
}

export function conversationJobCounts(jobManager: JobManager): Map<string, number> {
  const counts = new Map<string, number>();
  for (const job of jobManager._load_all_metas()) {
    const conversationId = normalizeConversationId(job.origin_conversation_id);
    if (!conversationId) continue;
    counts.set(conversationId, (counts.get(conversationId) ?? 0) + 1);
  }
  return counts;
}

export interface AutoFollowTarget {
  conversationId: string | null;
  projectRoot: string | null;
  projectName: string | null;
  updatedAt: number;
  source: CockpitSessionSource;
}

interface PanelCandidate {
  conversation_id: string;
  project_root: string | null;
  updated_at: number;
}

export function freshestPanelCandidate(
  panelState: ReturnType<typeof readPanelActiveSessions>,
): PanelCandidate | null {
  // Auto-follow must only ever chase genuine human-prompt activity. Wake-ups,
  // Stop hooks, and model tool calls never qualify.
  return userPromptPanelSessions(panelState)[0] ?? null;
}

export function projectRootForConversation(
  jobManager: JobManager,
  conversationId: string,
): { root: string | null; name: string | null; updatedAt: number } {
  let best: { root: string | null; name: string | null; updatedAt: number } = {
    root: null,
    name: null,
    updatedAt: 0,
  };
  for (const job of jobManager._load_all_metas()) {
    if (normalizeConversationId(job.origin_conversation_id) !== conversationId) continue;
    const updated = timestampSeconds(
      job.finished_at ?? job.updated_at ?? job.created_at ?? 0,
    );
    if (updated < best.updatedAt && best.root) continue;
    const root =
      typeof job.project_root === "string" && job.project_root.trim()
        ? job.project_root.trim()
        : null;
    if (!root) continue;
    best = {
      root,
      name:
        typeof job.project_name === "string" && job.project_name.trim()
          ? job.project_name.trim()
          : path.basename(root) || null,
      updatedAt: updated,
    };
  }
  return best;
}

/**
 * Resolve the globally freshest live conversation for Auto-follow.
 *
 * This deliberately ignores any sticky `project_root` the side panel displayed
 * last: the panel tracker's newest hook write and the context monitor's newest
 * transcript compete on timestamp, and only then may the wake binding act as a
 * last-resort fallback. The winning conversation's own project (tracker,
 * monitor metadata, or its jobs) becomes the scope for the whole cockpit.
 */
export function resolveAutoFollowTarget(
  jobManager: JobManager,
  contextMonitor: ContextMonitor,
  options: {
    fallbackProjectRoot?: string | null;
    window?: string | null;
  } = {},
): AutoFollowTarget {
  const panelState = readPanelActiveSessions(jobManager.stateDir);
  const panel = freshestPanelCandidate(panelState);
  const snapshot = contextMonitor.snapshotWithWindows(
    null,
    options.window ?? null,
    null,
  );
  const monitorCandidates = (snapshot.primary.conversations as unknown[])
    .map(monitorConversationCandidate)
    .filter((entry): entry is MonitorConversationCandidate => entry !== null)
    .sort((left, right) => right.updated_at - left.updated_at);
  const monitorNewest = monitorCandidates[0] ?? null;
  const binding = jobManager.boundConversationBinding();

  let conversationId: string | null = null;
  let updatedAt = 0;
  let source: CockpitSessionSource = "none";
  if (panel && (!monitorNewest || panel.updated_at >= monitorNewest.updated_at)) {
    conversationId = panel.conversation_id;
    updatedAt = panel.updated_at;
    source = "hook_active";
  } else if (monitorNewest) {
    conversationId = monitorNewest.conversation_id;
    updatedAt = monitorNewest.updated_at;
    source = "monitor";
  }
  // `active_conversation.json` is the WAKE-ROUTING binding. It is written by
  // background MCP tool calls (e.g. dispatch) and is never human-prompt
  // activity. When any genuine user_prompt panel candidate exists, auto-follow
  // must follow that human session even if a tool call in another conversation
  // updated the binding afterwards. Only use the binding as a last resort when
  // there is no human-prompt candidate at all.
  if (!panel && binding && (!conversationId || binding.updatedAt > updatedAt)) {
    conversationId = binding.conversationId;
    updatedAt = binding.updatedAt;
    source = "bound";
  }

  const panelForConversation = conversationId
    ? [...Object.values(panelState.by_project ?? {}), ...(panelState.latest ? [panelState.latest] : [])]
        .find((entry) => entry.conversation_id === conversationId) ?? null
    : null;
  const monitorForConversation = conversationId
    ? monitorCandidates.find((entry) => entry.conversation_id === conversationId) ?? null
    : null;
  const jobProject = conversationId
    ? projectRootForConversation(jobManager, conversationId)
    : { root: null, name: null, updatedAt: 0 };
  const projectRoot =
    panelForConversation?.project_root ??
    monitorForConversation?.project_root ??
    jobProject.root ??
    normalizedRoot(options.fallbackProjectRoot ?? null);
  return {
    conversationId,
    projectRoot,
    projectName:
      monitorForConversation?.project_name ??
      jobProject.name ??
      (projectRoot ? path.basename(projectRoot) || null : null),
    updatedAt,
    source,
  };
}

/**
 * Conversations demonstrably tied to a project even when the monitor could not
 * infer a `project_root` yet: the project's panel tracker and every job the
 * project dispatched from that conversation.
 */
export function linkedProjectConversationIds(
  jobManager: JobManager,
  projectRoot: string | null,
  panelSession: { conversation_id: string } | null,
): Set<string> {
  const linked = new Set<string>();
  if (!projectRoot || projectRoot === "__all__") return linked;
  if (panelSession) linked.add(panelSession.conversation_id);
  for (const job of jobManager._load_all_metas()) {
    if (!projectMatches(job.project_root, projectRoot)) continue;
    const conversationId = normalizeConversationId(job.origin_conversation_id);
    if (conversationId) linked.add(conversationId);
  }
  return linked;
}
