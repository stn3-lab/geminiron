// `JobManager` assembly.
//
// The class owns the stable public API, the mutable runtime state (processes,
// completion events, meta cache), and the state-directory layout. The heavy
// lifting is delegated to focused modules: store (meta IO), runner (process
// lifecycle), dispatch (task creation/resume), dashboard (aggregation), and
// actions (high-level operations).

import * as fs from "node:fs";
import * as path from "node:path";
import type { ChildProcess } from "node:child_process";

import {
  probeEnvironmentCapabilities,
  type CapabilityProbeOptions,
  type EnvironmentCapabilities,
} from "./capabilities";
import { PLUGIN_ROOT, conversationBindingPath } from "../shared/constants";
import {
  normalizeExecutor as normalizeExecutorSetting,
  readConfig,
  readUnifiedSettings,
  updateUnifiedSettings,
  type UnifiedSettings,
} from "../shared/settings";
import { syncAllSidebarTitles } from "../cockpit/sidebar_title";
import { safeRealpath } from "../shared/utils";
import { autoConfirmPendingForJob } from "../wake/pending_completions";
import { antigravityDataDir } from "../wake/wake_anchor";
import {
  VALID_DELEGATION_GRANULARITIES,
  VALID_EXECUTORS,
  type AppJobActionOptions,
  type CliCommandBuilder,
  type DashboardOptions,
  type Dict,
  type DispatchTaskOptions,
  type DoneEvent,
  type JobManagerHost,
  type JobManagerOptions,
  type MetaCacheEntry,
  type ResumeTaskOptions,
  type TaskDetailsOptions,
} from "./types";
import {
  CONVERSATION_BINDING_TTL_SEC,
  UUID_RE,
  ensureStateDir,
  expandUser,
  isDict,
  normalizeDelegationGranularity,
  resolveDefaultExecutorSafe,
  setDefaultExecutor as persistDefaultExecutor,
  setDelegationGranularity as persistDelegationGranularity,
} from "./helpers";
import {
  ensureProjectIdentity,
  jobChainInfo,
  loadActiveContext,
  loadAllMetas,
  loadMeta,
  metaPath,
  metaSources,
  readMetaFile,
  saveActiveContext,
  listJobsForMonitor as listMonitorJobs,
  saveMeta,
} from "./store";
import {
  completeDone,
  createDoneEvent,
  persistOutputHeartbeat,
  reconcileLiveness,
  spawnWorker,
  terminateProcessGroup,
} from "./runner";
import { dispatchTaskWithArgs, resumeTaskWithArgs } from "./dispatch";
import { buildCliCommand } from "./executors/registry";
import {
  getDashboardState as buildDashboardState,
  resolveAutoFollowConversation,
} from "./dashboard";
import { dashboardJob } from "./projection";
import {
  appJobAction as runAppJobAction,
  getTaskDetails as readTaskDetails,
  manageJob as runManageJob,
  mergeWorktree as applyWorktreeMerge,
  waitOrPoll,
} from "./actions";

export class JobManager implements JobManagerHost {
  readonly stateDir: string;
  readonly jobsDir: string;
  readonly worktreesDir: string;
  readonly activeContextPath: string;
  readonly conversationBindingPath: string;
  readonly pluginRoot: string;
  readonly appDataDir: string;

  readonly clock: () => number;
  readonly cliBuilder: CliCommandBuilder;
  readonly usesDefaultCliBuilder: boolean;
  readonly capabilityProbe: (options?: CapabilityProbeOptions) => EnvironmentCapabilities;
  readonly env: Record<string, string | undefined>;
  readonly readOnly: boolean;
  readonly procs = new Map<string, ChildProcess>();
  readonly doneEvents = new Map<string, DoneEvent>();
  readonly finalizing = new Set<string>();
  /** meta.json parsed values keyed by path, invalidated by (size, mtime). */
  readonly metaCache = new Map<string, MetaCacheEntry>();
  cockpitStateBuilder: ((options: Dict) => Dict) | null = null;

  constructor(stateDir: string, options: JobManagerOptions = {}) {
    this.stateDir = safeRealpath(expandUser(stateDir));
    this.jobsDir = path.join(this.stateDir, "jobs");
    this.worktreesDir = path.join(this.stateDir, "worktrees");
    this.activeContextPath = path.join(this.stateDir, "active_context.json");
    this.conversationBindingPath = conversationBindingPath(this.stateDir);
    this.pluginRoot = options.pluginRoot ?? options.plugin_root ?? PLUGIN_ROOT;
    this.appDataDir =
      options.appDataDir ?? options.app_data_dir ?? antigravityDataDir();
    this.clock = options.now ?? (() => Date.now() / 1000);
    this.cliBuilder =
      options.buildCliCommand ?? options.build_cli_command ?? buildCliCommand;
    this.usesDefaultCliBuilder = !(options.buildCliCommand ?? options.build_cli_command);
    this.capabilityProbe = options.probeCapabilities ?? probeEnvironmentCapabilities;
    this.env = options.env ?? (process.env as Record<string, string | undefined>);
    this.readOnly = Boolean(options.readOnly);
    if (!this.readOnly) {
      ensureStateDir(this.stateDir);
      fs.mkdirSync(this.jobsDir, { recursive: true });
      fs.mkdirSync(this.worktreesDir, { recursive: true });
    }
  }

  /** Epoch-seconds clock (injectable). */
  now(): number {
    return this.clock();
  }

  /** Best-effort external CLI availability for the dashboard and dispatch. */
  capabilities(): EnvironmentCapabilities {
    const defaultExecutor: string | null = resolveDefaultExecutorSafe(
      this.pluginRoot,
      this.stateDir,
      this.env,
    );
    return this.capabilityProbe({
      env: this.env,
      stateDir: this.stateDir,
      pluginRoot: this.pluginRoot,
      defaultExecutor,
    });
  }

  /**
   * Conversation that most recently invoked a GeminIron tool.
   *
   * Antigravity's MCP transport does not tell the server which conversation a
   * `tools/call` came from, but every PreToolUse hook payload carries
   * `conversationId`. The guard writes it here, so a dispatch can record where
   * to deliver the completion wake-up.
   */
  currentConversationId(): string | null {
    try {
      const raw = JSON.parse(fs.readFileSync(this.conversationBindingPath, "utf8"));
      if (!isDict(raw)) {
        return null;
      }
      const id = typeof raw.conversation_id === "string" ? raw.conversation_id.trim() : "";
      const at = typeof raw.at === "number" ? raw.at : 0;
      if (!id || !UUID_RE.test(id)) {
        return null;
      }
      // A stale binding from an abandoned session must not receive wake-ups.
      if (this.clock() - at > CONVERSATION_BINDING_TTL_SEC) {
        return null;
      }
      return id;
    } catch {
      return null;
    }
  }

  /**
   * Conversation id from `active_conversation.json` without the wake TTL.
   *
   * The side panel wants to keep showing the session the user opened even if
   * they paused long enough for auto-wake delivery to expire. `updatedAt` is
   * the hook write time (epoch seconds) so session resolution can compare it
   * with the hook-active tracker and transcript freshness.
   */
  boundConversationBinding(): { conversationId: string; updatedAt: number } | null {
    try {
      const raw = JSON.parse(fs.readFileSync(this.conversationBindingPath, "utf8"));
      if (!isDict(raw)) {
        return null;
      }
      const id = typeof raw.conversation_id === "string" ? raw.conversation_id.trim() : "";
      if (!id || !UUID_RE.test(id)) {
        return null;
      }
      const at = typeof raw.at === "number" && Number.isFinite(raw.at) ? raw.at : 0;
      return { conversationId: id, updatedAt: at };
    } catch {
      return null;
    }
  }

  boundConversationId(): string | null {
    return this.boundConversationBinding()?.conversationId ?? null;
  }

  /**
   * Resolve the side panel's auto-follow conversation without ever using the
   * wake-routing binding as the first choice.
   */
  resolveAutoFollowConversation(projectRoot: string | null = null): string | null {
    return resolveAutoFollowConversation(this, projectRoot);
  }

  childEnv(): NodeJS.ProcessEnv {
    if (this.env === process.env) {
      return process.env;
    }
    const merged: NodeJS.ProcessEnv = { ...process.env };
    for (const [key, value] of Object.entries(this.env)) {
      if (value === undefined) {
        delete merged[key];
      } else {
        merged[key] = value;
      }
    }
    return merged;
  }

  metaPath(jobId: string): string {
    return metaPath(this, jobId);
  }

  readMetaFile(source: string): Dict | null {
    return readMetaFile(this, source);
  }

  metaSources(): string[] {
    return metaSources(this);
  }

  _save_meta(meta: Dict): void {
    saveMeta(this, meta);
  }

  /** camelCase alias for the atomic meta writer. */
  saveMeta(meta: Dict): void {
    this._save_meta(meta);
  }

  loadMeta(jobId: string): Dict {
    return loadMeta(this, jobId);
  }

  load_meta(jobId: string): Dict {
    return this.loadMeta(jobId);
  }

  ensureProjectIdentity(meta: Dict): Dict {
    return ensureProjectIdentity(meta);
  }

  loadActiveContext(): Dict | null {
    return loadActiveContext(this);
  }

  load_active_context(): Dict | null {
    return this.loadActiveContext();
  }

  saveActiveContext(
    projectRoot: string | null | undefined,
    projectName?: string | null,
    batchId?: string | null,
  ): Dict | null {
    return saveActiveContext(this, projectRoot, projectName, batchId);
  }

  save_active_context(
    projectRoot: string | null | undefined,
    projectName?: string | null,
    batchId?: string | null,
  ): Dict | null {
    return this.saveActiveContext(projectRoot, projectName, batchId);
  }

  /** Public environment used for read overrides and child processes. */
  environment(): Record<string, string | undefined> {
    return this.env;
  }

  /** Effective unified settings (env overrides applied, persisted choices clamped). */
  getSettings(): UnifiedSettings {
    return readUnifiedSettings(this.stateDir, {
      pluginRoot: this.pluginRoot,
      env: this.env,
    });
  }

  get_settings(): UnifiedSettings {
    return this.getSettings();
  }

  /**
   * Persist a partial settings patch into `<stateDir>/config.json` while
   * preserving unrelated keys (`cockpit_api`, user annotations, …).
   */
  updateSettings(patch: Dict): UnifiedSettings {
    const updated = updateUnifiedSettings(this.stateDir, patch, {
      pluginRoot: this.pluginRoot,
      env: this.env,
    });
    if ("sidebar_title_status" in patch) {
      void syncAllSidebarTitles(this.stateDir, { env: this.env }).catch(() => undefined);
    }
    return updated;
  }

  update_settings(patch: Dict): UnifiedSettings {
    return this.updateSettings(patch);
  }

  /**
   * Atomically persist the task-splitting granularity. The committed value is
   * returned even when an env override masks it in the dashboard.
   */
  setDelegationGranularity(granularity: string): string {
    const normalized = normalizeDelegationGranularity(granularity);
    if (normalized === null) {
      throw new Error(
        `Invalid granularity '${String(granularity)}'. Expected one of ${JSON.stringify(
          VALID_DELEGATION_GRANULARITIES,
        )}.`,
      );
    }
    const settings = persistDelegationGranularity(this.stateDir, normalized, {
      pluginRoot: this.pluginRoot,
      env: {},
    });
    return (
      normalizeDelegationGranularity(readConfig(this.stateDir).delegation_granularity) ??
      settings
    );
  }

  set_delegation_granularity(granularity: string): string {
    return this.setDelegationGranularity(granularity);
  }

  /** Dedicated writer for the unified default executor. */
  setDefaultExecutor(executor: string): (typeof VALID_EXECUTORS)[number] {
    const normalized = normalizeExecutorSetting(executor);
    if (normalized === null) {
      throw new Error(
        `Invalid default executor '${String(executor)}'. Expected one of ${JSON.stringify(
          VALID_EXECUTORS,
        )}.`,
      );
    }
    persistDefaultExecutor(this.stateDir, normalized, {
      pluginRoot: this.pluginRoot,
      env: {},
    });
    return (
      normalizeExecutorSetting(readConfig(this.stateDir).default_executor) ?? normalized
    );
  }

  set_default_executor(executor: string): (typeof VALID_EXECUTORS)[number] {
    return this.setDefaultExecutor(executor);
  }

  /** Read-only default executor; a malformed env typo never breaks a snapshot. */
  getDefaultExecutor(): (typeof VALID_EXECUTORS)[number] {
    return resolveDefaultExecutorSafe(this.pluginRoot, this.stateDir, this.env);
  }

  get_default_executor(): (typeof VALID_EXECUTORS)[number] {
    return this.getDefaultExecutor();
  }

  /** Register the cockpit payload builder to avoid a jobs -> bridge import cycle. */
  setCockpitStateBuilder(builder: ((options: Dict) => Dict) | null): void {
    this.cockpitStateBuilder = builder;
  }

  buildCockpitState(options: Dict): Dict {
    if (this.cockpitStateBuilder === null) {
      throw new Error("Cockpit state builder is not configured.");
    }
    return this.cockpitStateBuilder(options);
  }

  reconcileLiveness(meta: Dict): Dict {
    return reconcileLiveness(this, meta);
  }

  _reconcile_liveness(meta: Dict): Dict {
    return this.reconcileLiveness(meta);
  }

  createDoneEvent(jobId: string): DoneEvent {
    return createDoneEvent(this, jobId);
  }

  completeDone(jobId: string): void {
    completeDone(this, jobId);
  }

  persistOutputHeartbeat(jobId: string): void {
    persistOutputHeartbeat(this, jobId);
  }

  terminateProcessGroup(child: ChildProcess): Promise<void> {
    return terminateProcessGroup(child);
  }

  /**
   * Internal runner entry point, kept on the manager for tests/embedding hosts
   * that drive a worker directly. Prefer `dispatchTask` in production code.
   */
  spawnWorker(
    jobId: string,
    executor: string,
    cmd: string[],
    stdinText: string | null,
    effectiveCwd: string,
    stdoutPath: string,
    stderrPath: string,
    lastMsgPath: string,
    timeoutSec: number,
    idleTimeoutSec: number | null,
    maxConsecutiveErrors: number,
    maxTurns: number,
  ): Promise<void> {
    return spawnWorker(
      this,
      jobId,
      executor,
      cmd,
      stdinText,
      effectiveCwd,
      stdoutPath,
      stderrPath,
      lastMsgPath,
      timeoutSec,
      idleTimeoutSec,
      maxConsecutiveErrors,
      maxTurns,
    );
  }

  // -- dispatch ------------------------------------------------------------

  dispatchTask(options: DispatchTaskOptions): Dict;
  dispatchTask(
    executor: string,
    prompt: string,
    cwd: string,
    options?: Partial<Omit<DispatchTaskOptions, "executor" | "prompt" | "cwd">>,
  ): Dict;
  dispatchTask(
    arg: DispatchTaskOptions | string,
    promptArg?: string,
    cwdArg?: string,
    optionsArg?: Partial<Omit<DispatchTaskOptions, "executor" | "prompt" | "cwd">>,
  ): Dict {
    return dispatchTaskWithArgs(this, arg, promptArg, cwdArg, optionsArg);
  }

  dispatch_task(
    executor: string,
    prompt: string,
    cwd: string,
    options?: Partial<Omit<DispatchTaskOptions, "executor" | "prompt" | "cwd">>,
  ): Dict {
    return this.dispatchTask(executor, prompt, cwd, options);
  }

  // -- polling -------------------------------------------------------------

  waitOrPoll(jobIds: string[], waitSeconds = 20): Promise<Dict[]> {
    return waitOrPoll(this, jobIds, waitSeconds);
  }

  wait_or_poll(jobIds: string[], waitSeconds = 20): Promise<Dict[]> {
    return this.waitOrPoll(jobIds, waitSeconds);
  }

  // -- resume --------------------------------------------------------------

  resumeTask(options: ResumeTaskOptions): Dict;
  resumeTask(
    jobId: string,
    prompt: string,
    options?: Partial<Omit<ResumeTaskOptions, "jobId" | "prompt">>,
  ): Dict;
  resumeTask(
    arg: ResumeTaskOptions | string,
    promptArg?: string,
    optionsArg?: Partial<Omit<ResumeTaskOptions, "jobId" | "prompt">>,
  ): Dict {
    return resumeTaskWithArgs(this, arg, promptArg, optionsArg);
  }

  resume_task(
    jobId: string,
    prompt: string,
    options?: Partial<Omit<ResumeTaskOptions, "jobId" | "prompt">>,
  ): Dict {
    return this.resumeTask(jobId, prompt, options);
  }

  // -- meta loading / chain info ------------------------------------------

  loadAllMetas(): Dict[] {
    return loadAllMetas(this);
  }

  _load_all_metas(): Dict[] {
    return this.loadAllMetas();
  }

  _job_chain_info(metas: Dict[]): Record<string, Dict> {
    return jobChainInfo(metas);
  }

  // -- dashboard job projection -------------------------------------------

  _dashboardJob(
    metaInput: Dict,
    options: {
      rootJobId?: string | null;
      attemptIndex?: number | null;
      attemptCount?: number | null;
      peers?: Dict[] | null;
    } = {},
  ): Dict {
    return dashboardJob(this, metaInput, options);
  }

  _dashboard_job(
    metaInput: Dict,
    rootJobId?: string | null,
    attemptIndex?: number | null,
    attemptCount?: number | null,
    peers?: Dict[] | null,
  ): Dict {
    return this._dashboardJob(metaInput, { rootJobId, attemptIndex, attemptCount, peers });
  }

  // -- dashboard -----------------------------------------------------------

  getDashboardState(
    options?: DashboardOptions | number,
    selectedJobIdArg?: string | null,
    batchIdArg?: string | null,
    projectRootArg?: string | null,
  ): Dict {
    return buildDashboardState(this, options, selectedJobIdArg, batchIdArg, projectRootArg);
  }

  get_dashboard_state(
    options?: DashboardOptions | number,
    selectedJobIdArg?: string | null,
    batchIdArg?: string | null,
    projectRootArg?: string | null,
  ): Dict {
    return this.getDashboardState(options, selectedJobIdArg, batchIdArg, projectRootArg);
  }

  appJobAction(options: AppJobActionOptions): Dict {
    return runAppJobAction(this, options);
  }

  app_job_action(
    action: string,
    jobId?: string | null,
    options?: Omit<AppJobActionOptions, "action" | "jobId">,
  ): Dict {
    return this.appJobAction({ ...(options ?? {}), action, jobId: jobId ?? null });
  }

  // -- details / merge / manage -------------------------------------------

  getTaskDetails(jobId: string, options: TaskDetailsOptions = {}): Dict {
    return readTaskDetails(this, jobId, options);
  }

  get_task_details(jobId: string, options: TaskDetailsOptions = {}): Dict {
    // Reading task details is an acknowledgement: drop any deferred completion
    // entry for this job so it can never become a zombie pending item.
    try {
      autoConfirmPendingForJob(this.stateDir, jobId);
    } catch {
      // Best-effort inbox hygiene.
    }
    return this.getTaskDetails(jobId, options);
  }

  mergeWorktree(jobId: string, cleanup = false): Dict {
    return applyWorktreeMerge(this, jobId, cleanup);
  }

  merge_worktree(jobId: string, cleanup = false): Dict {
    return this.mergeWorktree(jobId, cleanup);
  }

  manageJob(
    action: string,
    jobId?: string | null,
    limit = 20,
    options: { reason?: string | null } = {},
  ): Dict {
    return runManageJob(this, action, jobId, limit, options);
  }

  manage_job(
    action: string,
    jobId?: string | null,
    limit = 20,
    options: { reason?: string | null } = {},
  ): Dict {
    return this.manageJob(action, jobId, limit, options);
  }

  /** Lightweight job rows for the context monitor, deduplicated by job_id. */
  listJobsForMonitor(): Dict[] {
    return listMonitorJobs(this);
  }

  list_jobs_for_monitor(): Dict[] {
    return this.listJobsForMonitor();
  }
}
