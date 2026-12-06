// Dashboard projection: one job row, chain metadata, batch aggregation,
// project isolation, session auto-follow, and the aggregated dashboard state.

import * as fs from "node:fs";
import * as path from "node:path";

import * as telemetry from "../telemetry/telemetry";
import {
  readPanelActiveSessions,
  selectPanelActiveSession,
  userPromptPanelSessions,
} from "../shared/panel_session";
import {
  ALL_BATCHES,
  ALL_PROJECTS_NAME,
  ALL_PROJECTS_ROOT,
  type DashboardOptions,
  type Dict,
  type JobManagerHost,
} from "./types";
import { getDelegationGranularity, resolveDefaultExecutorSafe } from "./helpers";
import { jobChainInfo } from "./store";
import { coerceProjectRoot, dashboardJob, normalizeProjectRoot } from "./projection";

function projectsWithRunningJobs(metas: Dict[]): Map<string, Dict[]> {
  const grouped = new Map<string, Dict[]>();
  for (const meta of metas) {
    if (String(meta.status ?? "").trim().toLowerCase() !== "running") {
      continue;
    }
    const root = coerceProjectRoot(meta.project_root);
    if (root === null || root === ALL_PROJECTS_ROOT) {
      continue;
    }
    const list = grouped.get(root) ?? [];
    list.push(meta);
    grouped.set(root, list);
  }
  return grouped;
}

function projectActivityStamp(metas: Dict[]): number {
  const stamps: number[] = [];
  for (const meta of metas) {
    for (const key of ["finished_at", "created_at"]) {
      const value = meta[key];
      if (typeof value === "number") {
        stamps.push(value);
      }
    }
  }
  return stamps.length ? Math.max(...stamps) : 0.0;
}

// ---------------------------------------------------------------------------
// Session auto-follow
// ---------------------------------------------------------------------------

/**
 * Resolve the side panel's auto-follow conversation without ever using the
 * wake-routing binding as the first choice.
 *
 * Order: panel-active tracker for the target project, then the freshest job
 * dispatched from that project, and only then the wake binding as the
 * lowest-priority legacy fallback. `active_conversation.json` stays the
 * exclusive wake-routing source; this helper only reads it.
 */
export function resolveAutoFollowConversation(
  host: JobManagerHost,
  projectRoot: string | null = null,
): string | null {
  const panel = selectPanelActiveSession(
    readPanelActiveSessions(host.stateDir),
    projectRoot,
  );
  const binding = host.boundConversationBinding();
  if (panel && (!binding || panel.updated_at >= binding.updatedAt)) {
    return panel.conversation_id;
  }
  // Project-scoped fallback: the freshest conversation that dispatched a job
  // into this project. This is what a context-monitor scan would surface for
  // a project with no hook tracker yet.
  const target =
    projectRoot && projectRoot !== ALL_PROJECTS_ROOT
      ? coerceProjectRoot(projectRoot)
      : null;
  if (target) {
    let bestId: string | null = null;
    let bestAt = Number.NEGATIVE_INFINITY;
    for (const meta of host.loadAllMetas()) {
      if (coerceProjectRoot(meta.project_root) !== target) continue;
      const id =
        typeof meta.origin_conversation_id === "string"
          ? meta.origin_conversation_id.trim()
          : "";
      if (!id) continue;
      const created = Number(meta.created_at ?? meta.updated_at ?? 0);
      if (Number.isFinite(created) && created > bestAt) {
        bestAt = created;
        bestId = id;
      }
    }
    if (bestId && (!binding || bestAt >= binding.updatedAt)) return bestId;
  }
  return binding?.conversationId ?? panel?.conversation_id ?? null;
}

/**
 * Cross-project auto-follow without a context-monitor scan.
 *
 * The side panel's hook tracker and recent job origins compete globally on
 * timestamp, so a newer Project B session cannot be trapped by the Project A
 * root the panel displayed on its previous poll.
 */
export function resolveGlobalAutoFollowTarget(
  host: JobManagerHost,
  fallbackProjectRoot: string | null,
): {
  conversationId: string | null;
  projectRoot: string | null;
  projectName: string | null;
  source: "hook_active" | "monitor" | "bound";
  updatedAt: number;
} {
  // Only genuine human-prompt entries may influence auto-follow; background
  // wake-ups and tool calls are ignored here.
  const panel = userPromptPanelSessions(readPanelActiveSessions(host.stateDir))[0] ?? null;
  let jobCandidate: {
    conversationId: string;
    projectRoot: string | null;
    projectName: string | null;
    updatedAt: number;
  } | null = null;
  for (const meta of host.loadAllMetas()) {
    const conversationId =
      typeof meta.origin_conversation_id === "string"
        ? meta.origin_conversation_id.trim()
        : "";
    if (!conversationId) continue;
    const updatedAt = Number(meta.finished_at ?? meta.updated_at ?? meta.created_at ?? 0);
    if (jobCandidate && updatedAt <= jobCandidate.updatedAt) continue;
    jobCandidate = {
      conversationId,
      projectRoot: typeof meta.project_root === "string" ? meta.project_root : null,
      projectName: typeof meta.project_name === "string" ? meta.project_name : null,
      updatedAt: Number.isFinite(updatedAt) ? updatedAt : 0,
    };
  }
  const binding = host.boundConversationBinding();
  let conversationId: string | null = null;
  let projectRoot: string | null = null;
  let projectName: string | null = null;
  let source: "hook_active" | "monitor" | "bound" = "monitor";
  let updatedAt = 0;
  if (panel && (!jobCandidate || panel.updated_at >= jobCandidate.updatedAt)) {
    conversationId = panel.conversation_id;
    projectRoot = panel.project_root;
    updatedAt = panel.updated_at;
    source = "hook_active";
  } else if (jobCandidate) {
    conversationId = jobCandidate.conversationId;
    projectRoot = jobCandidate.projectRoot;
    projectName = jobCandidate.projectName;
    updatedAt = jobCandidate.updatedAt;
    source = "monitor";
  }
  // The wake-routing binding never overrides genuine human prompt activity.
  if (!panel && binding && (!conversationId || binding.updatedAt > updatedAt)) {
    conversationId = binding.conversationId;
    projectRoot = null;
    projectName = null;
    updatedAt = binding.updatedAt;
    source = "bound";
  }
  if (conversationId && !projectRoot) {
    for (const meta of host.loadAllMetas()) {
      if (meta.origin_conversation_id !== conversationId) continue;
      if (typeof meta.project_root !== "string" || !meta.project_root) continue;
      projectRoot = meta.project_root;
      projectName = typeof meta.project_name === "string" ? meta.project_name : null;
      break;
    }
  }
  const fallback = normalizeProjectRoot(fallbackProjectRoot);
  const root = projectRoot ?? (fallback === ALL_PROJECTS_ROOT ? null : fallback);
  return {
    conversationId,
    projectRoot: root,
    projectName: projectName ?? (root ? path.basename(root) || null : null),
    source,
    updatedAt,
  };
}


export function dashboardBatches(jobs: Dict[]): Dict[] {
  const grouped = new Map<string, Dict[]>();
  for (const job of jobs) {
    const batchId = job.batch_id;
    if (batchId) {
      const key = String(batchId);
      const list = grouped.get(key) ?? [];
      list.push(job);
      grouped.set(key, list);
    }
  }

  const batches: Dict[] = [];
  for (const [batchId, batchJobs] of grouped) {
    const titleCounts = new Map<string, number>();
    for (const job of batchJobs) {
      if (job.task_title) {
        const key = String(job.task_title);
        titleCounts.set(key, (titleCounts.get(key) ?? 0) + 1);
      }
    }
    let title = batchId;
    let best = -1;
    for (const [candidate, count] of titleCounts) {
      if (count > best) {
        best = count;
        title = candidate;
      }
    }
    const phases = Array.from(
      new Set(batchJobs.filter((job) => job.phase).map((job) => String(job.phase))),
    ).sort();
    const createdValues = batchJobs
      .filter((job) => job.created_at)
      .map((job) => job.created_at as number);
    const updatedValues = batchJobs
      .map((job) => job.finished_at || job.created_at)
      .filter((value) => value);
    batches.push({
      batch_id: batchId,
      title,
      created_at: createdValues.length ? Math.min(...createdValues) : null,
      updated_at: updatedValues.length ? Math.max(...updatedValues) : null,
      running: batchJobs.filter((job) => job.status === "running").length,
      completed: batchJobs.filter((job) => job.status === "completed").length,
      failed: batchJobs.filter((job) => job.status === "failed").length,
      job_ids: batchJobs.map((job) => job.job_id),
      phases,
    });
  }
  batches.sort((a, b) => Number(b.created_at || 0) - Number(a.created_at || 0));
  return batches;
}

export function resolveDashboardProject(
  host: JobManagerHost,
  projectRoot: string | null | undefined,
  metas: Dict[],
): [string | null, string | null] {
  const normalized = normalizeProjectRoot(projectRoot);
  if (normalized === ALL_PROJECTS_ROOT) {
    return [ALL_PROJECTS_ROOT, ALL_PROJECTS_NAME];
  }
  if (normalized !== null) {
    return [normalized, path.basename(normalized) || normalized];
  }

  const context = host.loadActiveContext();
  if (context !== null) {
    const root = coerceProjectRoot(context.project_root);
    const contextUsable = root !== null && (root === ALL_PROJECTS_ROOT || fs.existsSync(root));
    if (contextUsable && root !== null) {
      if (root === ALL_PROJECTS_ROOT) {
        return [ALL_PROJECTS_ROOT, ALL_PROJECTS_NAME];
      }
      const name = context.project_name || path.basename(root) || root;
      const running = projectsWithRunningJobs(metas);
      if (!running.has(root) && running.size > 0) {
        let liveRoot: string | null = null;
        let liveMetas: Dict[] = [];
        let bestKey: [number, number] = [-1, -1];
        for (const [candidateRoot, candidateMetas] of running) {
          const key: [number, number] = [
            candidateMetas.length,
            projectActivityStamp(candidateMetas),
          ];
          if (
            liveRoot === null ||
            key[0] > bestKey[0] ||
            (key[0] === bestKey[0] && key[1] > bestKey[1])
          ) {
            liveRoot = candidateRoot;
            liveMetas = candidateMetas;
            bestKey = key;
          }
        }
        if (liveRoot !== null) {
          const liveName = liveMetas.find((meta) => meta.project_name)?.project_name ?? null;
          return [liveRoot, liveName || path.basename(liveRoot) || liveRoot];
        }
      }
      return [root, name];
    }
  }

  if (metas.length === 0) {
    return [null, null];
  }

  let latest = metas[0];
  let bestKey: [number, number] = [-1, -1];
  for (const meta of metas) {
    const isRunning = meta.status === "running" ? 1 : 0;
    let stamp = meta.finished_at || meta.created_at || 0;
    const numeric = Number(stamp);
    stamp = Number.isNaN(numeric) ? 0.0 : numeric;
    const key: [number, number] = [isRunning, stamp];
    if (key[0] > bestKey[0] || (key[0] === bestKey[0] && key[1] > bestKey[1])) {
      bestKey = key;
      latest = meta;
    }
  }
  const root = coerceProjectRoot(latest.project_root);
  if (root === null) {
    return [null, null];
  }
  if (root === ALL_PROJECTS_ROOT) {
    return [ALL_PROJECTS_ROOT, ALL_PROJECTS_NAME];
  }
  const name = latest.project_name || path.basename(root) || root;
  return [root, name];
}

export function dashboardProjects(metas: Dict[], activeProject: Dict): Dict[] {
  const grouped = new Map<string, Dict[]>();
  for (const meta of metas) {
    const root = coerceProjectRoot(meta.project_root);
    if (root === null || root === ALL_PROJECTS_ROOT) {
      continue;
    }
    const list = grouped.get(root) ?? [];
    list.push(meta);
    grouped.set(root, list);
  }

  const activeRoot = activeProject.project_root;
  if (typeof activeRoot === "string" && activeRoot && activeRoot !== ALL_PROJECTS_ROOT && !grouped.has(activeRoot)) {
    grouped.set(activeRoot, []);
  }

  const projects: Dict[] = [];
  for (const [root, projectMetas] of grouped) {
    const running = projectMetas.filter((meta) => meta.status === "running").length;
    const timestamps: number[] = [];
    for (const meta of projectMetas) {
      const stamp = meta.finished_at || meta.created_at;
      if (typeof stamp === "number") {
        timestamps.push(stamp);
      }
    }
    const name = root === activeRoot
      ? activeProject.project_name
      : projectMetas.find((meta) => meta.project_name)?.project_name ?? null;
    projects.push({
      project_root: root,
      project_name: name || path.basename(root) || root,
      running,
      total: projectMetas.length,
      updated_at: timestamps.length ? Math.max(...timestamps) : null,
    });
  }

  projects.sort((a, b) => {
    const aKey = [a.running > 0 ? 1 : 0, Number(a.updated_at || 0.0)];
    const bKey = [b.running > 0 ? 1 : 0, Number(b.updated_at || 0.0)];
    if (aKey[0] !== bKey[0]) {
      return bKey[0] - aKey[0];
    }
    return bKey[1] - aKey[1];
  });
  return projects;
}

export function latestBatchId(metas: Dict[]): string | null {
  let bestBatch: string | null = null;
  let bestKey: [number, number] | null = null;
  for (const meta of metas) {
    const batch = meta.batch_id;
    if (typeof batch !== "string" || !batch.trim()) {
      continue;
    }
    let created = Number(meta.created_at || 0.0);
    if (Number.isNaN(created)) {
      created = 0.0;
    }
    const key: [number, number] = [meta.status === "running" ? 1 : 0, created];
    if (
      bestKey === null ||
      key[0] > bestKey[0] ||
      (key[0] === bestKey[0] && key[1] > bestKey[1])
    ) {
      bestKey = key;
      bestBatch = batch;
    }
  }
  return bestBatch;
}

// ---------------------------------------------------------------------------
// Aggregated dashboard state
// ---------------------------------------------------------------------------

export function getDashboardState(
  host: JobManagerHost,
  options?: DashboardOptions | number,
  selectedJobIdArg?: string | null,
  batchIdArg?: string | null,
  projectRootArg?: string | null,
): Dict {
  let optionsObj: DashboardOptions;
  if (typeof options === "number" || options === undefined) {
    optionsObj = {
      limit: typeof options === "number" ? options : undefined,
      selectedJobId: selectedJobIdArg ?? null,
      batchId: batchIdArg ?? null,
      projectRoot: projectRootArg ?? null,
    };
  } else {
    optionsObj = options;
  }

  const selectedJobIdOpt = optionsObj.selectedJobId ?? optionsObj.selected_job_id ?? null;
  const batchIdOpt = optionsObj.batchId ?? optionsObj.batch_id ?? null;
  const autoFollow =
    optionsObj.autoFollow === true || optionsObj.auto_follow === true;
  let projectRootOpt = optionsObj.projectRoot ?? optionsObj.project_root ?? null;
  const requestedScope =
    autoFollow || optionsObj.scope === "session" ? "session" : "project";
  let conversationId =
    optionsObj.conversationId ?? optionsObj.conversation_id ?? null;
  if (typeof conversationId === "string") {
    conversationId = conversationId.trim() || null;
  } else {
    conversationId = null;
  }
  const baseMetasAll = host.loadAllMetas();
  if (!conversationId && autoFollow) {
    // Cross-project auto-follow: the globally freshest tracker/job session
    // wins, and its own project replaces the previously displayed root.
    const target = resolveGlobalAutoFollowTarget(host, projectRootOpt);
    conversationId = target.conversationId;
    if (target.projectRoot) projectRootOpt = target.projectRoot;
  } else if (!conversationId && requestedScope === "session") {
    // UI auto-follow (scope=session without an explicit/host id) resolves the
    // live panel session, not the wake-routing binding by default. A stale
    // binding must never hide a fresher 0-message conversation.
    conversationId = host.resolveAutoFollowConversation(projectRootOpt);
  }
  // An explicit `scope: "session"` is absolute: project/batch hints must
  // never silently narrow it back to a single batch. Only a project scope
  // (the default) filters by projectRoot/batchId.
  const sessionScoped = requestedScope === "session" && Boolean(conversationId);
  const conversationTitle =
    optionsObj.conversationTitle ?? optionsObj.conversation_title ?? null;

  const limit = Math.max(1, Math.min(Math.trunc(Number(optionsObj.limit ?? 40)), 200));
  const unfilteredMetas = baseMetasAll;
  let baseMetas = baseMetasAll;
  const [resolvedRoot, resolvedName] = resolveDashboardProject(host, projectRootOpt, baseMetasAll);
  const activeProject = { project_root: resolvedRoot, project_name: resolvedName };
  if (sessionScoped) {
    baseMetas = baseMetasAll.filter(
      (meta) =>
        typeof meta.origin_conversation_id === "string" &&
        meta.origin_conversation_id === conversationId,
    );
  } else if (resolvedRoot !== null && resolvedRoot !== ALL_PROJECTS_ROOT) {
    baseMetas = baseMetas.filter(
      (meta) => coerceProjectRoot(meta.project_root) === resolvedRoot,
    );
  }
  let allMetas = baseMetas;
  // A session scope intentionally spans every batch/round in that session.
  const batchScope =
    sessionScoped ? "all" : batchIdOpt === ALL_BATCHES ? "all" : "batch";
  let focusBatchId: string | null = batchScope === "batch" ? batchIdOpt : null;
  if (batchScope === "batch") {
    if (!focusBatchId && resolvedRoot !== ALL_PROJECTS_ROOT) {
      focusBatchId = latestBatchId(baseMetas);
    }
    if (focusBatchId) {
      allMetas = baseMetas.filter((meta) => meta.batch_id === focusBatchId);
    }
  }
  const selectedMeta = selectedJobIdOpt
    ? baseMetas.find((meta) => meta.job_id === selectedJobIdOpt) ?? null
    : null;
  // The whole session is the unit of the side panel: never truncate it to the
  // generic page limit (still bounded by the 200-job metadata scan above).
  const visibleMetas = sessionScoped ? allMetas : allMetas.slice(0, limit);
  if (selectedMeta && !visibleMetas.some((meta) => meta.job_id === selectedMeta.job_id)) {
    visibleMetas.push(selectedMeta);
  }

  const chainInfo = jobChainInfo(baseMetas);

  const buildJob = (meta: Dict): Dict => {
    const info = chainInfo[String(meta.job_id)] ?? {
      root_job_id: meta.job_id,
      attempt_index: 0,
      attempt_count: 1,
    };
    return dashboardJob(host, meta, { ...info, peers: baseMetas });
  };

  const jobs = visibleMetas.map((meta) => buildJob(meta));
  let allJobs = jobs;
  if (visibleMetas.length !== allMetas.length) {
    allJobs = allMetas.map((meta) => buildJob(meta));
  }
  const batchJobs = focusBatchId ? baseMetas.map((meta) => buildJob(meta)) : allJobs;
  const healthSummary = telemetry.summarizeHealth(allJobs);
  const projectHealthSummary = telemetry.summarizeHealth(batchJobs);
  const statusCounts = new Map<string, number>();
  for (const job of allJobs) {
    statusCounts.set(job.status, (statusCounts.get(job.status) ?? 0) + 1);
  }
  const summary = {
    total: allJobs.length,
    running: statusCounts.get("running") ?? 0,
    completed: statusCounts.get("completed") ?? 0,
    failed: statusCounts.get("failed") ?? 0,
    timed_out: statusCounts.get("timed_out") ?? 0,
    canceled: statusCounts.get("canceled") ?? 0,
    interrupted: statusCounts.get("interrupted") ?? 0,
    claude_count: allJobs.filter((job) => job.executor === "claude").length,
    codex_count: allJobs.filter((job) => job.executor === "codex").length,
    dsh_count: allJobs.filter((job) => job.executor === "dsh").length,
    active_worktrees: allJobs.filter((job) => job.worktree_status === "isolated").length,
  };

  let selectedDetails: Dict | null = null;
  if (selectedJobIdOpt && selectedMeta !== null) {
    selectedDetails = host.getTaskDetails(selectedJobIdOpt, { includeDiff: false, logTailLines: 20 });
    const info = chainInfo[selectedJobIdOpt];
    if (info && selectedDetails !== null) {
      Object.assign(selectedDetails, info);
    }
  }

  let finalFocusBatchId: string | null = batchScope === "batch" ? focusBatchId : null;
  if (batchScope === "batch" && !finalFocusBatchId && selectedMeta) {
    finalFocusBatchId = selectedMeta.batch_id ?? null;
  }
  return {
    generated_at: host.clock(),
    capabilities: host.capabilities(),
    default_executor: resolveDefaultExecutorSafe(host.pluginRoot, host.stateDir, host.env),
    active_project: activeProject,
    delegation_granularity: getDelegationGranularity(host.stateDir, {
      pluginRoot: host.pluginRoot,
      env: host.env,
    }),
    settings: host.getSettings(),
    projects: dashboardProjects(unfilteredMetas, activeProject),
    session: {
      conversation_id: conversationId,
      title: conversationTitle ?? null,
      scoped: sessionScoped,
    },
    focus_batch_id: finalFocusBatchId,
    batch_scope: batchScope,
    latest_batch_id: latestBatchId(baseMetas),
    focus_job_id: selectedJobIdOpt,
    summary,
    health_summary: healthSummary,
    project_health_summary: projectHealthSummary,
    batches: dashboardBatches(batchJobs),
    jobs,
    // Untruncated jobs for the active scope. The display list is capped by
    // `limit`, but scorecard/attention totals must cover the whole scope.
    ...(allJobs !== jobs ? { all_jobs: allJobs } : {}),
    selected_details: selectedDetails,
    selected_job_detail: selectedDetails,
  };
}
