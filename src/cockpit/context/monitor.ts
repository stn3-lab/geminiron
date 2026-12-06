// ContextMonitor orchestration class: settings, session usage and snapshots.

import * as path from "node:path";
import { ContextMonitorPayload, UsageWindow } from "../../../ui/src/monitorContract";
import { roundHalfEven } from "../../shared/utils";
import { SettingsReadOptions, pickUnifiedSettingsPatch, readUnifiedSettings, resetUnifiedSettings, updateUnifiedSettings } from "../../shared/settings";
import { Dict, INTERNAL_WINDOW_OVERRIDE, MAX_CONVERSATIONS, MonitorSettingsV2, SURFACE, SessionTokenUsage, VALID_WINDOWS } from "./types";
import { asInt, isRecord, iso, normPath, rate, sessionUsageFromSteps, windowLimitFor } from "./helpers";
import { ContextMonitorOptions, SnapshotOptions } from "./state";
import { selectActive } from "./conversation_select";
import { UsageMonitor, executorUsage, inWindow } from "./usage_windows";
import { beginTiming, finishTiming, measureTiming } from "./timing";

/**
 * Context monitor facade: settings, session usage and the public snapshot API.
 *
 * The heavy lifting lives in the sibling context/* modules; this class keeps the
 * original constructor signature and method surface so every existing caller
 * and test keeps working unchanged.
 */
export class ContextMonitor extends UsageMonitor {
  constructor(
    options?: ContextMonitorOptions | string | null,
    pluginsDir?: string,
    stateDir?: string,
    clock?: () => Date | number,
  ) {
    super(options, pluginsDir, stateDir, clock);
  }

  protected _selectActive(
    conversations: Dict[],
    conversationId: string | null,
    projectRoot: string | null,
    now: Date,
  ): Dict | null {
    return selectActive(conversations, conversationId, projectRoot, now);
  }

  // -- settings ----------------------------------------------------------

  get antigravity_dir(): string {
    return this.antigravityDir;
  }

  get plugins_dir(): string {
    return this.pluginsDir;
  }

  get state_dir(): string {
    return this.stateDir;
  }

  /**
   * Retained for wire/back-compat with older callers. User settings no longer
   * live here; `<stateDir>/config.json` is the single source of truth.
   */
  get settingsPath(): string {
    return path.join(this.stateDir, "config.json");
  }

  get settings_path(): string {
    return this.settingsPath;
  }

  /** Effective settings from `config.json` (env overrides applied). */
  loadSettings(options: SettingsReadOptions = {}): MonitorSettingsV2 {
    let unified;
    try {
      unified = readUnifiedSettings(this.stateDir, options);
    } catch {
      // A malformed env override must not make Context Monitor snapshots fail.
      unified = readUnifiedSettings(this.stateDir, {
        ...options,
        env: {},
      });
    }
    // `env_overrides` names process-level locks; it must never be persisted as
    // monitor state or leak into the settings shape.
    const { env_overrides: _envOverrides, ...settings } = unified;
    return { ...settings };
  }

  load_settings(options: SettingsReadOptions = {}): MonitorSettingsV2 {
    return this.loadSettings(options);
  }

  /**
   * Persist a validated partial patch to `<stateDir>/config.json` and return
   * the effective settings. Unknown keys (legacy monitor fields) are ignored —
   * never written into `monitor_settings.json`, which is no longer authoritative.
   */
  updateSettings(changes?: Dict | null): MonitorSettingsV2 {
    const patch = changes ?? {};
    // Unified keys are validated strictly and persisted to config.json; wrong
    // types/out-of-range values surface as errors so the MCP/HTTP layer can
    // return a clear 400 instead of silently ignoring them.
    const unifiedPatch = pickUnifiedSettingsPatch(patch);
    if (Object.keys(unifiedPatch).length > 0) {
      updateUnifiedSettings(this.stateDir, unifiedPatch, { env: {} });
    }
    return this.loadSettings();
  }

  update_settings(changes?: Dict | null): MonitorSettingsV2 {
    return this.updateSettings(changes);
  }

  /** Restore every non-env-locked unified setting to its built-in default. */
  resetSettings(options: SettingsReadOptions = {}): MonitorSettingsV2 {
    resetUnifiedSettings(this.stateDir, {
      env: options.env ?? process.env,
      pluginRoot: options.pluginRoot,
    });
    return this.loadSettings(options);
  }

  reset_settings(options: SettingsReadOptions = {}): MonitorSettingsV2 {
    return this.resetSettings(options);
  }

  /** Exact session-cumulative main-session usage for one conversation. */
  sessionUsage(conversationId?: string | null): SessionTokenUsage {
    const id = typeof conversationId === "string" ? conversationId.trim() : "";
    if (id) {
      const target = path.join(
        this.antigravityDir,
        "brain",
        id,
        ".system_generated",
        "logs",
        "transcript.jsonl",
      );
      return sessionUsageFromSteps(this._loadTranscript(target));
    }
    const now = this._clock();
    const jobs = this._scanJobs();
    const conversations = this._scanConversations(this._jobRoots(jobs), jobs);
    const active = this._selectActive(conversations, null, null, now);
    return sessionUsageFromSteps(active ? active.steps : []);
  }

  session_usage(conversationId?: string | null): SessionTokenUsage {
    return this.sessionUsage(conversationId);
  }

  protected _conversationSummaries(
    conversations: Dict[],
    settings: MonitorSettingsV2,
    activeContext?: Dict | null,
  ): Dict[] {
    return conversations.slice(0, MAX_CONVERSATIONS).map((conversation) => {
      const limit = windowLimitFor(
        conversation.model,
        INTERNAL_WINDOW_OVERRIDE,
      );
      let total = conversation.total_used;
      if (activeContext && activeContext.conversation_id === conversation.id) {
        total = activeContext.total_used_tokens;
      } else if (total === 0) {
        let hasCheckpoint = false;
        for (let i = 0; i < conversation.steps.length; i += 1) {
          if (conversation.steps[i].type === "CHECKPOINT") {
            hasCheckpoint = true;
            break;
          }
        }
        if (hasCheckpoint) {
          total = this._buildContext(conversation, settings, this._clock()).total_used_tokens;
        }
      }
      return {
        id: conversation.id,
        title: conversation.title,
        project_name: conversation.project_name,
        project_root: conversation.project_root,
        model: conversation.model,
        total_used_tokens: total,
        window_limit: limit,
        used_pct: limit > 0 ? roundHalfEven((total / limit) * 100, 2) : 0,
        latest_cache_hit_rate: conversation.latest_cache_hit_rate,
        turns_count: conversation.turns_count,
        updated_at: iso(conversation.updated_dt),
      };
    });
  }

  snapshot(
    conversationId: string | null | SnapshotOptions = null,
    window: string | null = null,
    projectRoot: string | null = null,
  ): ContextMonitorPayload {
    const timing = beginTiming("snapshot");
    try {
      return this._snapshot(conversationId, window, projectRoot);
    } finally {
      finishTiming(timing);
    }
  }

  private _snapshot(
    conversationId: string | null | SnapshotOptions = null,
    window: string | null = null,
    projectRoot: string | null = null,
  ): ContextMonitorPayload {
    if (conversationId !== null && typeof conversationId === "object") {
      const options = conversationId;
      conversationId = options.conversationId ?? options.conversation_id ?? null;
      window = options.window ?? null;
      projectRoot = options.projectRoot ?? options.project_root ?? null;
    }
    const settings = measureTiming("settings", () => this.loadSettings());
    const now = this._clock();
    const jobs = measureTiming("scan_jobs", () => this._scanJobs());
    const jobRoots: string[] = [];
    const seenRoots = new Set<string>();
    for (const job of jobs) {
      if (job.project_root) {
        const normalized = normPath(job.project_root);
        if (normalized && !seenRoots.has(normalized)) {
          seenRoots.add(normalized);
          jobRoots.push(normalized);
        }
      }
    }

    const conversations = measureTiming("scan_conversations", () =>
      this._scanConversations(jobRoots, jobs),
    );
    const active = measureTiming("select_active", () =>
      this._selectActive(conversations, conversationId, projectRoot, now),
    );
    const context = measureTiming("build_context", () =>
      this._buildContext(active, settings, now),
    );
    const alerts = measureTiming("build_alerts", () =>
      this._buildAlerts(active, context, settings, now),
    );
    const [windowKey, windowStart, windowLabel] = this._resolveWindow(
      window,
      settings,
      conversations,
      jobs,
      now,
    );
    const usage = measureTiming("build_usage", () =>
      this._buildUsage(conversations, jobs, windowStart, now, windowKey),
    );

    return {
      surface: SURFACE,
      generated_at: iso(now)!,
      window: windowKey,
      window_label: windowLabel,
      window_start_iso: iso(windowStart)!,
      active_conversation_id: active ? active.id : null,
      conversations: measureTiming("conversation_summaries", () =>
        this._conversationSummaries(conversations, settings, context),
      ),
      context,
      alerts,
      usage,
      settings: { ...settings },
    } as unknown as ContextMonitorPayload;
  }

  /**
   * Single-scan variant used by the unified cockpit: avoids repeating the
   * transcript/job directory scan across every usage window preset.
   */
  snapshotWithWindows(
    conversationId: string | null | SnapshotOptions = null,
    window: string | null = null,
    projectRoot: string | null = null,
  ): {
    primary: ContextMonitorPayload;
    windows: Record<
      UsageWindow,
      {
        total_tokens: number;
        input_tokens: number;
        output_tokens: number;
        cache_hit_rate: number;
        cold_start_count: number;
        local_tokens: number;
        local_cost_usd: number;
        total_jobs: number;
      }
    >;
  } {
    const timing = beginTiming("snapshot_with_windows");
    try {
      return this._snapshotWithWindows(conversationId, window, projectRoot);
    } finally {
      finishTiming(timing);
    }
  }

  private _snapshotWithWindows(
    conversationId: string | null | SnapshotOptions = null,
    window: string | null = null,
    projectRoot: string | null = null,
  ): {
    primary: ContextMonitorPayload;
    windows: Record<
      UsageWindow,
      {
        total_tokens: number;
        input_tokens: number;
        output_tokens: number;
        cache_hit_rate: number;
        cold_start_count: number;
        local_tokens: number;
        local_cost_usd: number;
        total_jobs: number;
      }
    >;
  } {
    if (conversationId !== null && typeof conversationId === "object") {
      const options = conversationId;
      conversationId = options.conversationId ?? options.conversation_id ?? null;
      window = options.window ?? null;
      projectRoot = options.projectRoot ?? options.project_root ?? null;
    }
    const settings = measureTiming("settings", () => this.loadSettings());
    const now = this._clock();
    const jobs = measureTiming("scan_jobs", () => this._scanJobs());
    const jobRoots: string[] = [];
    const seenRoots = new Set<string>();
    for (const job of jobs) {
      if (job.project_root) {
        const normalized = normPath(job.project_root);
        if (normalized && !seenRoots.has(normalized)) {
          seenRoots.add(normalized);
          jobRoots.push(normalized);
        }
      }
    }

    const conversations = measureTiming("scan_conversations", () =>
      this._scanConversations(jobRoots, jobs),
    );
    const active = measureTiming("select_active", () =>
      this._selectActive(conversations, conversationId, projectRoot, now),
    );
    const context = measureTiming("build_context", () =>
      this._buildContext(active, settings, now),
    );
    const alerts = measureTiming("build_alerts", () =>
      this._buildAlerts(active, context, settings, now),
    );
    const [windowKey, windowStart, windowLabel] = this._resolveWindow(
      window,
      settings,
      conversations,
      jobs,
      now,
    );
    const usage = measureTiming("build_usage", () =>
      this._buildUsage(conversations, jobs, windowStart, now, windowKey),
    );
    const primary = {
      surface: SURFACE,
      generated_at: iso(now)!,
      window: windowKey,
      window_label: windowLabel,
      window_start_iso: iso(windowStart)!,
      active_conversation_id: active ? active.id : null,
      conversations: measureTiming("conversation_summaries", () =>
        this._conversationSummaries(conversations, settings, context),
      ),
      context,
      alerts,
      usage,
      settings: { ...settings },
    } as unknown as ContextMonitorPayload;

    const windows = {} as Record<
      UsageWindow,
      {
        total_tokens: number;
        input_tokens: number;
        output_tokens: number;
        cache_hit_rate: number;
        cold_start_count: number;
        local_tokens: number;
        local_cost_usd: number;
        total_jobs: number;
      }
    >;
    const summarizeWindow = (u: Dict) => {
      const gem = isRecord(u.gemini) ? u.gemini : {};
      const exec = isRecord(u.executors) ? u.executors : {};
      return {
        total_tokens: asInt(gem.total_tokens),
        input_tokens: asInt(gem.total_prompt_tokens),
        output_tokens: asInt(gem.output_tokens),
        cache_hit_rate: typeof gem.cache_hit_rate === "number" ? gem.cache_hit_rate : 0,
        cold_start_count: asInt(gem.cold_start_count),
        local_tokens: asInt(exec.offloaded_total_tokens),
        local_cost_usd: typeof exec.cost_usd === "number" && Number.isFinite(exec.cost_usd) ? exec.cost_usd : 0,
        total_jobs: asInt(exec.total_jobs),
      };
    };

    windows[windowKey] = summarizeWindow(usage);
    for (const key of VALID_WINDOWS) {
      if (key === windowKey) {
        continue;
      }
      const [, winStart] = this._resolveWindow(key, settings, conversations, jobs, now);
      let geminiUncached = 0;
      let geminiCached = 0;
      let geminiOutput = 0;
      let coldStarts = 0;
      for (const conversation of conversations) {
        for (const turn of conversation.turns) {
          if (inWindow(turn, winStart, now)) {
            geminiUncached += turn.input_tokens;
            geminiCached += turn.cache_read_tokens;
            geminiOutput += turn.output_tokens;
            if (turn.kind !== "checkpoint" && turn.is_cold_start) {
              coldStarts += 1;
            }
          }
        }
      }
      const totalPrompt = geminiUncached + geminiCached;
      const exec = executorUsage(jobs, winStart, now);
      windows[key] = {
        total_tokens: totalPrompt + geminiOutput,
        input_tokens: totalPrompt,
        output_tokens: geminiOutput,
        cache_hit_rate: rate(geminiCached, totalPrompt),
        cold_start_count: coldStarts,
        local_tokens: asInt(exec.offloaded_total_tokens),
        local_cost_usd: typeof exec.cost_usd === "number" && Number.isFinite(exec.cost_usd) ? exec.cost_usd : 0,
        total_jobs: asInt(exec.total_jobs),
      };
    }

    return { primary, windows };
  }

}

