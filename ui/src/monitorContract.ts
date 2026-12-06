export type UsageWindow = "5h" | "since_reset" | "today" | "7d" | "all";
export type AlertSeverity = "info" | "warning" | "critical";
export type ModelTier = "high" | "medium" | "flash" | "other";

export interface MonitorConversationItem {
  id: string;
  title: string;
  project_name: string;
  project_root: string | null;
  model: string;
  total_used_tokens: number;
  window_limit: number;
  used_pct: number;
  latest_cache_hit_rate: number;
  turns_count: number;
  updated_at: string;
}

export interface ContextBucket {
  key: "messages" | "system_prompt" | "system_tools" | "mcp_tools" | "skills" | "memory_files" | string;
  label: string;
  tokens: number;
  pct: number;
  estimated: boolean;
  expandable: boolean;
  count: number;
}

export interface ContextDeferredItem {
  key: string;
  label: string;
  tokens: number;
  count: number;
}

export interface McpToolDetail {
  name: string;
  loaded: boolean;
  tokens: number;
}

export interface McpServerDetail {
  server: string;
  total_tools: number;
  loaded_tools: number;
  loaded_tokens: number;
  deferred_tokens: number;
  tools: McpToolDetail[];
}

export interface SkillDetail {
  name: string;
  source: string;
  loaded: boolean;
  tokens: number;
}

export interface MemoryFileDetail {
  name: string;
  kind: string;
  tokens: number;
}

export interface TurnCacheItem {
  step_index: number;
  turn_number: number;
  kind: "turn" | "checkpoint";
  created_at: string;
  model: string;
  model_tier: ModelTier;
  label: string;
  input_tokens: number;
  cache_read_tokens: number;
  output_tokens: number;
  total_prompt_tokens: number;
  cache_hit_rate: number;
  is_cold_start: boolean;
  gap_sec: number | null;
  in_active_window: boolean;
}

export interface TurnSummary {
  active_turns: number;
  active_avg_cache_hit_rate: number;
  active_cold_starts: number;
  all_turns: number;
  all_avg_cache_hit_rate: number;
  all_cold_starts: number;
  all_cold_start_tokens: number;
  latest_cache_hit_rate: number;
  latest_is_cold_start: boolean;
}

export interface ContextBreakdown {
  conversation_id: string | null;
  title: string;
  project_name: string;
  model: string;
  model_tier: ModelTier;
  total_used_tokens: number;
  window_limit: number;
  used_pct: number;
  autocompact_buffer_tokens: number;
  autocompact_buffer_pct: number;
  free_space_tokens: number;
  free_space_pct: number;
  compaction_count: number;
  last_compaction_at: string | null;
  last_activity_at: string | null;
  idle_sec: number | null;
  buckets: ContextBucket[];
  deferred: ContextDeferredItem[];
  details: {
    mcp_tools: { total_count: number; loaded_count: number; servers: McpServerDetail[] };
    skills: { total_count: number; loaded_count: number; items: SkillDetail[] };
    memory_files: { total_count: number; items: MemoryFileDetail[] };
  };
  turns: TurnCacheItem[];
  turn_summary: TurnSummary;
}

export interface MonitorAlert {
  id: string;
  severity: AlertSeverity;
  title: string;
  detail: string;
  action_hint: string;
}

export interface UsageModelRow {
  model: string;
  tier: ModelTier;
  calls: number;
  uncached_input_tokens: number;
  cached_input_tokens: number;
  output_tokens: number;
  cache_hit_rate: number;
}

export interface UsageConversationRow {
  conversation_id: string;
  title: string;
  project_name: string;
  calls: number;
  uncached_input_tokens: number;
  cached_input_tokens: number;
  output_tokens: number;
  cache_hit_rate: number;
  cold_start_count: number;
  last_active_at: string;
}

export interface UsageTimelineBucket {
  bucket_key: string;
  label: string;
  uncached_input_tokens: number;
  cached_input_tokens: number;
  output_tokens: number;
  cold_start_tokens: number;
  calls: number;
}

export interface DailyCalendarCell {
  date_key: string;
  label: string;
  weekday: number;
  uncached_input_tokens: number;
  cached_input_tokens: number;
  output_tokens: number;
  cold_start_tokens: number;
  cold_start_count: number;
  calls: number;
  executor_tokens: number;
  executor_uncached_tokens: number;
}

export interface ExecutorUsageRow {
  executor: string;
  jobs: number;
  input_tokens: number;
  uncached_input_tokens: number;
  cache_creation_tokens: number;
  total_tokens: number;
  cached_input_tokens: number;
  output_tokens: number;
  cache_hit_rate: number;
  cost_usd: number;
}

export interface ExecutorModelUsageRow {
  model: string;
  executor: string;
  jobs: number;
  input_tokens: number;
  uncached_input_tokens: number;
  cache_creation_tokens: number;
  cached_input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  cache_hit_rate: number;
  cost_usd: number;
}

/**
 * Effective settings echoed in the Context & Usage payload. `<stateDir>/
 * config.json` is the single source of truth; the retired legacy fields
 * (`compact_warn_tokens`, `reset_mode`, `weekly_reset_*`, `custom_reset_iso`,
 * `context_window_override`, `theme`) are no longer surfaced.
 */
export interface MonitorSettings {
  delegation_granularity: "coarse" | "balanced" | "fine";
  default_executor: "dsh" | "claude" | "codex";
  strict_delegate: boolean;
  poll_guard_enabled: boolean;
  context_warn_pct: number;
  context_critical_pct: number;
  ttl_warning_enabled: boolean;
  ttl_warning_minutes: number;
  language: "auto" | "zh" | "en";
  developer_tools_enabled: boolean;
  sidebar_title_status: boolean;
}

export interface ContextMonitorPayload {
  surface: "context_monitor";
  generated_at: string;
  window: UsageWindow;
  window_label: string;
  window_start_iso: string;
  active_conversation_id: string | null;
  conversations: MonitorConversationItem[];
  context: ContextBreakdown;
  alerts: MonitorAlert[];
  usage: {
    gemini: {
      calls: number;
      uncached_input_tokens: number;
      cached_input_tokens: number;
      output_tokens: number;
      total_prompt_tokens: number;
      total_tokens: number;
      cache_hit_rate: number;
      cold_start_count: number;
      cold_start_tokens: number;
      cold_start_share: number;
      by_model: UsageModelRow[];
      by_conversation: UsageConversationRow[];
      timeline: UsageTimelineBucket[];
      daily: DailyCalendarCell[];
    };
    executors: {
      total_jobs: number;
      offloaded_total_tokens: number;
      input_tokens: number;
      uncached_input_tokens: number;
      cache_creation_tokens: number;
      cached_input_tokens: number;
      output_tokens: number;
      cache_hit_rate: number;
      cost_usd: number;
      by_executor: ExecutorUsageRow[];
      by_model: ExecutorModelUsageRow[];
    };
  };
  settings: MonitorSettings;
}

export const USAGE_WINDOWS: readonly UsageWindow[] = ["5h", "since_reset", "today", "7d", "all"];

/** Static English wire fallbacks; live UI copy goes through `windowPillLabel`. */
export const WINDOW_PILL_LABEL: Record<UsageWindow, string> = {
  "5h": "5h",
  since_reset: "Since reset",
  today: "Today",
  "7d": "7d",
  all: "All",
};

export function windowPillLabel(window: UsageWindow): string {
  if (window === "5h") return "5h";
  if (window === "since_reset") return t("window.sinceReset");
  if (window === "today") return t("window.today");
  if (window === "7d") return t("window.7d");
  return t("window.all");
}

export const MODEL_TIER_LABEL: Record<ModelTier, string> = {
  high: "High",
  medium: "Med",
  flash: "Flash",
  other: "Other",
};

/** Backend weekday numbering: Python `datetime.weekday()` (0=Monday … 6=Sunday). */
export const WEEKDAY_LABEL = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

export const BUCKET_COLOR: Record<string, string> = {
  messages: "#3b82f6",
  system_prompt: "#f97316",
  system_tools: "#10b981",
  mcp_tools: "#eab308",
  skills: "#a1a1aa",
  memory_files: "#71717a",
};

export const BUCKET_LABEL: Record<string, string> = {
  messages: "Messages",
  system_prompt: "System prompt",
  system_tools: "System tools",
  mcp_tools: "MCP tools",
  skills: "Skills",
  memory_files: "Rules / Memory",
};

export const BUCKET_ORDER = [
  "messages",
  "system_prompt",
  "system_tools",
  "mcp_tools",
  "skills",
  "memory_files",
] as const;

export const FALLBACK_BUCKET_COLOR = "#64748b";
export const TRACK_COLOR = "rgba(255,255,255,0.08)";

export const DEFAULT_SETTINGS: MonitorSettings = {
  delegation_granularity: "balanced",
  default_executor: "dsh",
  strict_delegate: true,
  poll_guard_enabled: true,
  context_warn_pct: 60,
  context_critical_pct: 80,
  ttl_warning_enabled: true,
  ttl_warning_minutes: 5,
  language: "auto",
  developer_tools_enabled: false,
  sidebar_title_status: true,
};

export const DEFAULT_TURN_SUMMARY: TurnSummary = {
  active_turns: 0,
  active_avg_cache_hit_rate: 0,
  active_cold_starts: 0,
  all_turns: 0,
  all_avg_cache_hit_rate: 0,
  all_cold_starts: 0,
  all_cold_start_tokens: 0,
  latest_cache_hit_rate: 0,
  latest_is_cold_start: false,
};

import { t } from "./i18n";

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonRecord)
    : {};
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown, fallback = ""): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function asNonNegative(value: unknown): number {
  return Math.max(0, asNumber(value, 0));
}

function asBoolean(value: unknown, fallback = false): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true" || normalized === "1" || normalized === "yes") return true;
    if (normalized === "false" || normalized === "0" || normalized === "no") return false;
  }
  return fallback;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function betterRate(value: unknown): number {
  const rate = asNumber(value, 0);
  if (rate > 1 && rate <= 100) return clamp01(rate / 100);
  return clamp01(rate);
}

function percentOf(part: number, total: number, fallback: unknown): number {
  if (total > 0) return clampPercent((part / total) * 100);
  return clampPercent(asNumber(fallback, 0));
}

export function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, value));
}

export function normalizeUsageWindow(value: unknown): UsageWindow | null {
  const window = asString(value).trim().toLowerCase();
  if (window === "5h" || window === "since_reset" || window === "today" || window === "7d" || window === "all") {
    return window;
  }
  if (window === "since-reset" || window === "reset") return "since_reset";
  if (window === "7days" || window === "week") return "7d";
  return null;
}

export function normalizeModelTier(value: unknown): ModelTier {
  const tier = asString(value).trim().toLowerCase();
  if (tier === "high" || tier === "medium" || tier === "flash" || tier === "other") return tier;
  if (tier === "med" || tier === "mid" || tier === "standard") return "medium";
  if (tier === "low" || tier === "lite" || tier === "fast") return "flash";
  return "other";
}

function normalizeTurns(value: unknown): TurnCacheItem[] {
  return asArray(value)
    .map((entry): TurnCacheItem | null => {
      const turn = asRecord(entry);
      const kind = asString(turn.kind).trim().toLowerCase() === "checkpoint" ? "checkpoint" : "turn";
      const created = asString(turn.created_at);
      if (!created && !asString(turn.label) && (asNumber(turn.step_index) === 0 || kind === "checkpoint")) {
        return null;
      }
      return {
        // Checkpoints share the step slot of the turn that triggered compaction, so
        // they need a stable sub-index to survive the chronological sort intact.
        step_index: Math.round(asNumber(turn.step_index, 0)) + (kind === "checkpoint" ? 0.25 : 0),
        turn_number: Math.round(asNumber(turn.turn_number, 0)),
        kind,
        created_at: created,
        model: asString(turn.model),
        model_tier: normalizeModelTier(turn.model_tier),
        label: asString(turn.label),
        input_tokens: asNonNegative(turn.input_tokens),
        cache_read_tokens: asNonNegative(turn.cache_read_tokens),
        output_tokens: asNonNegative(turn.output_tokens),
        total_prompt_tokens: asNonNegative(turn.total_prompt_tokens),
        cache_hit_rate: betterRate(turn.cache_hit_rate),
        is_cold_start: asBoolean(turn.is_cold_start),
        gap_sec: turn.gap_sec === null || turn.gap_sec === undefined ? null : asNonNegative(turn.gap_sec),
        in_active_window: asBoolean(turn.in_active_window, true),
      };
    })
    .filter((turn): turn is TurnCacheItem => turn !== null)
    .sort((left, right) => left.step_index - right.step_index);
}

function deriveTurnSummary(turns: readonly TurnCacheItem[], provided: JsonRecord): TurnSummary {
  const modelTurns = turns.filter((turn) => turn.kind === "turn");
  const active = modelTurns.filter((turn) => turn.in_active_window);
  const average = (items: readonly TurnCacheItem[]): number =>
    items.length ? items.reduce((sum, turn) => sum + turn.cache_hit_rate, 0) / items.length : 0;
  const latest = modelTurns.at(-1);
  return {
    active_turns: asNumber(provided.active_turns, active.length),
    active_avg_cache_hit_rate: betterRate(provided.active_avg_cache_hit_rate ?? average(active)),
    active_cold_starts: asNumber(provided.active_cold_starts, active.filter((turn) => turn.is_cold_start).length),
    all_turns: asNumber(provided.all_turns, modelTurns.length),
    all_avg_cache_hit_rate: betterRate(provided.all_avg_cache_hit_rate ?? average(modelTurns)),
    all_cold_starts: asNumber(
      provided.all_cold_starts,
      modelTurns.filter((turn) => turn.is_cold_start).length,
    ),
    all_cold_start_tokens: asNonNegative(provided.all_cold_start_tokens),
    latest_cache_hit_rate: betterRate(provided.latest_cache_hit_rate ?? latest?.cache_hit_rate ?? 0),
    latest_is_cold_start: asBoolean(provided.latest_is_cold_start, latest?.is_cold_start ?? false),
  };
}

function normalizeContext(value: unknown): ContextBreakdown {
  const context = asRecord(value);
  const limit = asNonNegative(context.window_limit);
  const used = asNonNegative(context.total_used_tokens);
  const buckets = asArray(context.buckets)
    .map((entry): ContextBucket | null => {
      const bucket = asRecord(entry);
      const key = asString(bucket.key);
      const tokens = asNonNegative(bucket.tokens);
      if (!key && !asString(bucket.label) && tokens === 0) return null;
      return {
        key,
        label: asString(bucket.label, BUCKET_LABEL[key] ?? key),
        tokens,
        pct: percentOf(tokens, limit, bucket.pct),
        estimated: asBoolean(bucket.estimated),
        expandable: asBoolean(bucket.expandable),
        count: Math.round(asNonNegative(bucket.count)),
      };
    })
    .filter((bucket): bucket is ContextBucket => bucket !== null)
    .sort((left, right) => {
      const leftIndex = BUCKET_ORDER.indexOf(left.key as (typeof BUCKET_ORDER)[number]);
      const rightIndex = BUCKET_ORDER.indexOf(right.key as (typeof BUCKET_ORDER)[number]);
      return (leftIndex === -1 ? 99 : leftIndex) - (rightIndex === -1 ? 99 : rightIndex);
    });

  const deferred = asArray(context.deferred)
    .map((entry): ContextDeferredItem | null => {
      const item = asRecord(entry);
      const key = asString(item.key);
      const label = asString(item.label, key);
      if (!key && !label) return null;
      return {
        key,
        label,
        tokens: asNonNegative(item.tokens),
        count: Math.round(asNonNegative(item.count)),
      };
    })
    .filter((item): item is ContextDeferredItem => item !== null);

  const rawDetails = asRecord(context.details);
  const rawMcp = asRecord(rawDetails.mcp_tools);
  const rawSkills = asRecord(rawDetails.skills);
  const rawMemory = asRecord(rawDetails.memory_files);
  const servers = asArray(rawMcp.servers)
    .map((entry): McpServerDetail | null => {
      const server = asRecord(entry);
      const name = asString(server.server);
      if (!name) return null;
      return {
        server: name,
        total_tools: Math.round(asNonNegative(server.total_tools)),
        loaded_tools: Math.round(asNonNegative(server.loaded_tools)),
        loaded_tokens: asNonNegative(server.loaded_tokens),
        deferred_tokens: asNonNegative(server.deferred_tokens),
        tools: asArray(server.tools)
          .map((toolEntry): McpToolDetail | null => {
            const tool = asRecord(toolEntry);
            const toolName = asString(tool.name);
            if (!toolName) return null;
            return {
              name: toolName,
              loaded: asBoolean(tool.loaded),
              tokens: asNonNegative(tool.tokens),
            };
          })
          .filter((tool): tool is McpToolDetail => tool !== null),
      };
    })
    .filter((server): server is McpServerDetail => server !== null);

  const skills = asArray(rawSkills.items)
    .map((entry): SkillDetail | null => {
      const skill = asRecord(entry);
      const name = asString(skill.name);
      if (!name) return null;
      return {
        name,
        source: asString(skill.source),
        loaded: asBoolean(skill.loaded),
        tokens: asNonNegative(skill.tokens),
      };
    })
    .filter((skill): skill is SkillDetail => skill !== null);

  const memoryFiles = asArray(rawMemory.items)
    .map((entry): MemoryFileDetail | null => {
      const file = asRecord(entry);
      const name = asString(file.name);
      if (!name) return null;
      return {
        name,
        kind: asString(file.kind),
        tokens: asNonNegative(file.tokens),
      };
    })
    .filter((file): file is MemoryFileDetail => file !== null);

  const turns = normalizeTurns(context.turns);
  const bufferTokens = asNonNegative(context.autocompact_buffer_tokens);
  const freeTokens = asNonNegative(context.free_space_tokens);
  const lastCompaction = asString(context.last_compaction_at) || null;
  const lastActivity = asString(context.last_activity_at) || null;

  return {
    conversation_id: asString(context.conversation_id) || null,
    title: asString(context.title, t("monitor.untitled")),
    project_name: asString(context.project_name),
    model: asString(context.model),
    model_tier: normalizeModelTier(context.model_tier),
    total_used_tokens: used,
    window_limit: limit,
    used_pct: percentOf(used, limit, context.used_pct),
    autocompact_buffer_tokens: bufferTokens,
    autocompact_buffer_pct: percentOf(bufferTokens, limit, context.autocompact_buffer_pct),
    free_space_tokens: freeTokens,
    free_space_pct: percentOf(freeTokens, limit, context.free_space_pct),
    compaction_count: Math.round(asNonNegative(context.compaction_count)),
    last_compaction_at: lastCompaction,
    last_activity_at: lastActivity,
    idle_sec: context.idle_sec === null || context.idle_sec === undefined ? null : asNonNegative(context.idle_sec),
    buckets,
    deferred,
    details: {
      mcp_tools: {
        total_count: Math.round(asNonNegative(rawMcp.total_count)) || servers.reduce((sum, server) => sum + server.total_tools, 0),
        loaded_count: Math.round(asNonNegative(rawMcp.loaded_count)) || servers.reduce((sum, server) => sum + server.loaded_tools, 0),
        servers,
      },
      skills: {
        total_count: Math.round(asNonNegative(rawSkills.total_count)) || skills.length,
        loaded_count: Math.round(asNonNegative(rawSkills.loaded_count)) || skills.filter((skill) => skill.loaded).length,
        items: skills,
      },
      memory_files: {
        total_count: Math.round(asNonNegative(rawMemory.total_count)) || memoryFiles.length,
        items: memoryFiles,
      },
    },
    turns,
    turn_summary: deriveTurnSummary(turns, asRecord(context.turn_summary)),
  };
}

function normalizeConversations(value: unknown): MonitorConversationItem[] {
  return asArray(value)
    .map((entry): MonitorConversationItem | null => {
      const item = asRecord(entry);
      const id = asString(item.id);
      if (!id) return null;
      const limit = asNonNegative(item.window_limit);
      const used = asNonNegative(item.total_used_tokens);
      return {
        id,
        title: asString(item.title, t("monitor.untitled")),
        project_name: asString(item.project_name),
        project_root: asString(item.project_root) || null,
        model: asString(item.model),
        total_used_tokens: used,
        window_limit: limit,
        used_pct: percentOf(used, limit, item.used_pct),
        latest_cache_hit_rate: betterRate(item.latest_cache_hit_rate),
        turns_count: Math.round(asNonNegative(item.turns_count)),
        updated_at: asString(item.updated_at),
      };
    })
    .filter((item): item is MonitorConversationItem => item !== null);
}

function normalizeAlerts(value: unknown): MonitorAlert[] {
  return asArray(value)
    .map((entry, index): MonitorAlert | null => {
      const item = asRecord(entry);
      const severity = asString(item.severity).trim().toLowerCase();
      const title = asString(item.title);
      if (!title && !asString(item.detail)) return null;
      return {
        id: asString(item.id, `alert-${index}`),
        severity:
          severity === "critical" || severity === "warning" || severity === "info" ? severity : "info",
        title,
        detail: asString(item.detail),
        action_hint: asString(item.action_hint),
      };
    })
    .filter((item): item is MonitorAlert => item !== null);
}

function normalizeUsage(value: unknown): ContextMonitorPayload["usage"] {
  const usage = asRecord(value);
  const gemini = asRecord(usage.gemini);
  const executors = asRecord(usage.executors);
  const byModel = asArray(gemini.by_model)
    .map((entry): UsageModelRow | null => {
      const row = asRecord(entry);
      const model = asString(row.model);
      if (!model) return null;
      return {
        model,
        tier: normalizeModelTier(row.tier),
        calls: Math.round(asNonNegative(row.calls)),
        uncached_input_tokens: asNonNegative(row.uncached_input_tokens),
        cached_input_tokens: asNonNegative(row.cached_input_tokens),
        output_tokens: asNonNegative(row.output_tokens),
        cache_hit_rate: betterRate(row.cache_hit_rate),
      };
    })
    .filter((row): row is UsageModelRow => row !== null);
  const byConversation = asArray(gemini.by_conversation)
    .map((entry): UsageConversationRow | null => {
      const row = asRecord(entry);
      const id = asString(row.conversation_id);
      if (!id) return null;
      return {
        conversation_id: id,
        title: asString(row.title, t("monitor.untitled")),
        project_name: asString(row.project_name),
        calls: Math.round(asNonNegative(row.calls)),
        uncached_input_tokens: asNonNegative(row.uncached_input_tokens),
        cached_input_tokens: asNonNegative(row.cached_input_tokens),
        output_tokens: asNonNegative(row.output_tokens),
        cache_hit_rate: betterRate(row.cache_hit_rate),
        cold_start_count: Math.round(asNonNegative(row.cold_start_count)),
        last_active_at: asString(row.last_active_at),
      };
    })
    .filter((row): row is UsageConversationRow => row !== null);
  const timeline = asArray(gemini.timeline)
    .map((entry, index): UsageTimelineBucket | null => {
      const bucket = asRecord(entry);
      if (!bucket || Object.keys(bucket).length === 0) return null;
      return {
        bucket_key: asString(bucket.bucket_key, String(index)),
        label: asString(bucket.label, asString(bucket.bucket_key, String(index))),
        uncached_input_tokens: asNonNegative(bucket.uncached_input_tokens),
        cached_input_tokens: asNonNegative(bucket.cached_input_tokens),
        output_tokens: asNonNegative(bucket.output_tokens),
        cold_start_tokens: asNonNegative(bucket.cold_start_tokens),
        calls: Math.round(asNonNegative(bucket.calls)),
      };
    })
    .filter((bucket): bucket is UsageTimelineBucket => bucket !== null);
  const daily = asArray(gemini.daily)
    .map((entry, index): DailyCalendarCell | null => {
      const cell = asRecord(entry);
      const dateKey = asString(cell.date_key);
      if (!dateKey && Object.keys(cell).length === 0) return null;
      return {
        date_key: dateKey || String(index),
        label: asString(cell.label, dateKey || String(index)),
        weekday: Math.min(6, Math.max(0, Math.round(asNumber(cell.weekday, 0)))),
        uncached_input_tokens: asNonNegative(cell.uncached_input_tokens),
        cached_input_tokens: asNonNegative(cell.cached_input_tokens),
        output_tokens: asNonNegative(cell.output_tokens),
        cold_start_tokens: asNonNegative(cell.cold_start_tokens),
        cold_start_count: Math.round(asNonNegative(cell.cold_start_count)),
        calls: Math.round(asNonNegative(cell.calls)),
        executor_tokens: asNonNegative(cell.executor_tokens),
        executor_uncached_tokens: asNonNegative(cell.executor_uncached_tokens),
      };
    })
    .filter((cell): cell is DailyCalendarCell => cell !== null);
  const byExecutor = asArray(executors.by_executor)
    .map((entry): ExecutorUsageRow | null => {
      const row = asRecord(entry);
      const executor = asString(row.executor);
      if (!executor) return null;
      const totalTokens = asNonNegative(row.total_tokens);
      const cached = asNonNegative(row.cached_input_tokens);
      const output = asNonNegative(row.output_tokens);
      const creation = asNonNegative(row.cache_creation_tokens);
      const inputTokens = asNonNegative(row.input_tokens) || Math.max(cached, totalTokens - output);
      const uncached =
        row.uncached_input_tokens !== undefined
          ? asNonNegative(row.uncached_input_tokens)
          : Math.max(0, inputTokens - cached - creation);
      return {
        executor,
        jobs: Math.round(asNonNegative(row.jobs)),
        input_tokens: inputTokens,
        uncached_input_tokens: uncached,
        cache_creation_tokens: creation,
        total_tokens: totalTokens,
        cached_input_tokens: cached,
        output_tokens: output,
        cache_hit_rate: betterRate(row.cache_hit_rate),
        cost_usd: asNonNegative(row.cost_usd),
      };
    })
    .filter((row): row is ExecutorUsageRow => row !== null);
  const byExecutorModel = asArray(executors.by_model)
    .map((entry): ExecutorModelUsageRow | null => {
      const row = asRecord(entry);
      const model = asString(row.model);
      const executor = asString(row.executor);
      if (!model) return null;
      const totalTokens = asNonNegative(row.total_tokens);
      const cached = asNonNegative(row.cached_input_tokens);
      const output = asNonNegative(row.output_tokens);
      const creation = asNonNegative(row.cache_creation_tokens);
      const inputTokens = asNonNegative(row.input_tokens) || Math.max(cached, totalTokens - output);
      const uncached =
        row.uncached_input_tokens !== undefined
          ? asNonNegative(row.uncached_input_tokens)
          : Math.max(0, inputTokens - cached - creation);
      return {
        model,
        executor,
        jobs: Math.round(asNonNegative(row.jobs)),
        input_tokens: inputTokens,
        uncached_input_tokens: uncached,
        cache_creation_tokens: creation,
        cached_input_tokens: cached,
        output_tokens: output,
        total_tokens: totalTokens,
        cache_hit_rate: betterRate(row.cache_hit_rate),
        cost_usd: asNonNegative(row.cost_usd),
      };
    })
    .filter((row): row is ExecutorModelUsageRow => row !== null);

  const uncached = asNonNegative(gemini.uncached_input_tokens);
  const cached = asNonNegative(gemini.cached_input_tokens);
  const promptTotal = asNonNegative(gemini.total_prompt_tokens) || uncached + cached;
  const execInput = asNonNegative(executors.input_tokens);
  const execCached = asNonNegative(executors.cached_input_tokens);
  const execCreation = asNonNegative(executors.cache_creation_tokens);
  const execUncached =
    executors.uncached_input_tokens !== undefined
      ? asNonNegative(executors.uncached_input_tokens)
      : Math.max(0, execInput - execCached - execCreation);
  return {
    gemini: {
      calls: Math.round(asNonNegative(gemini.calls)),
      uncached_input_tokens: uncached,
      cached_input_tokens: cached,
      output_tokens: asNonNegative(gemini.output_tokens),
      total_prompt_tokens: promptTotal,
      total_tokens: asNonNegative(gemini.total_tokens) || promptTotal + asNonNegative(gemini.output_tokens),
      cache_hit_rate: betterRate(gemini.cache_hit_rate),
      cold_start_count: Math.round(asNonNegative(gemini.cold_start_count)),
      cold_start_tokens: asNonNegative(gemini.cold_start_tokens),
      cold_start_share: betterRate(gemini.cold_start_share),
      by_model: byModel,
      by_conversation: byConversation,
      timeline,
      daily,
    },
    executors: {
      total_jobs: Math.round(asNonNegative(executors.total_jobs)) || byExecutor.reduce((sum, row) => sum + row.jobs, 0),
      offloaded_total_tokens:
        asNonNegative(executors.offloaded_total_tokens) || byExecutor.reduce((sum, row) => sum + row.total_tokens, 0),
      input_tokens: execInput,
      uncached_input_tokens: execUncached,
      cache_creation_tokens: execCreation,
      cached_input_tokens: execCached,
      output_tokens: asNonNegative(executors.output_tokens),
      cache_hit_rate: betterRate(executors.cache_hit_rate),
      cost_usd: asNonNegative(executors.cost_usd),
      by_executor: byExecutor,
      by_model: byExecutorModel,
    },
  };
}

export function normalizeSettings(value: unknown): MonitorSettings {
  const settings = asRecord(value);
  const granularity = asString(settings.delegation_granularity).trim().toLowerCase();
  const executor = asString(settings.default_executor).trim().toLowerCase();
  const language = asString(settings.language).trim().toLowerCase();
  return {
    delegation_granularity:
      granularity === "coarse" || granularity === "fine" ? granularity : "balanced",
    default_executor: executor === "claude" || executor === "codex" ? executor : "dsh",
    strict_delegate: asBoolean(settings.strict_delegate, DEFAULT_SETTINGS.strict_delegate),
    poll_guard_enabled: asBoolean(
      settings.poll_guard_enabled,
      DEFAULT_SETTINGS.poll_guard_enabled,
    ),
    context_warn_pct: Math.min(
      90,
      Math.max(30, Math.round(asNumber(settings.context_warn_pct, DEFAULT_SETTINGS.context_warn_pct))),
    ),
    context_critical_pct: Math.min(
      98,
      Math.max(40, Math.round(asNumber(settings.context_critical_pct, DEFAULT_SETTINGS.context_critical_pct))),
    ),
    ttl_warning_enabled: asBoolean(
      settings.ttl_warning_enabled,
      DEFAULT_SETTINGS.ttl_warning_enabled,
    ),
    ttl_warning_minutes: Math.min(
      30,
      Math.max(1, Math.round(asNumber(settings.ttl_warning_minutes, DEFAULT_SETTINGS.ttl_warning_minutes))),
    ),
    language: language === "zh" || language === "en" ? language : "auto",
    developer_tools_enabled: asBoolean(
      settings.developer_tools_enabled,
      DEFAULT_SETTINGS.developer_tools_enabled,
    ),
    sidebar_title_status: asBoolean(
      settings.sidebar_title_status,
      DEFAULT_SETTINGS.sidebar_title_status,
    ),
  };
}

export function emptyMonitorPayload(window: UsageWindow = "since_reset"): ContextMonitorPayload {
  return {
    surface: "context_monitor",
    generated_at: new Date().toISOString(),
    window,
    window_label: "",
    window_start_iso: "",
    active_conversation_id: null,
    conversations: [],
    context: {
      conversation_id: null,
      title: t("monitor.untitled"),
      project_name: "",
      model: "",
      model_tier: "other",
      total_used_tokens: 0,
      window_limit: 0,
      used_pct: 0,
      autocompact_buffer_tokens: 0,
      autocompact_buffer_pct: 0,
      free_space_tokens: 0,
      free_space_pct: 100,
      compaction_count: 0,
      last_compaction_at: null,
      last_activity_at: null,
      idle_sec: null,
      buckets: [],
      deferred: [],
      details: {
        mcp_tools: { total_count: 0, loaded_count: 0, servers: [] },
        skills: { total_count: 0, loaded_count: 0, items: [] },
        memory_files: { total_count: 0, items: [] },
      },
      turns: [],
      turn_summary: { ...DEFAULT_TURN_SUMMARY },
    },
    alerts: [],
    usage: {
      gemini: {
        calls: 0,
        uncached_input_tokens: 0,
        cached_input_tokens: 0,
        output_tokens: 0,
        total_prompt_tokens: 0,
        total_tokens: 0,
        cache_hit_rate: 0,
        cold_start_count: 0,
        cold_start_tokens: 0,
        cold_start_share: 0,
        by_model: [],
        by_conversation: [],
        timeline: [],
        daily: [],
      },
      executors: {
        total_jobs: 0,
        offloaded_total_tokens: 0,
        input_tokens: 0,
        uncached_input_tokens: 0,
        cache_creation_tokens: 0,
        cached_input_tokens: 0,
        output_tokens: 0,
        cache_hit_rate: 0,
        cost_usd: 0,
        by_executor: [],
        by_model: [],
      },
    },
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function looksLikeContextMonitorPayload(value: unknown): boolean {
  const data = asRecord(value);
  if (asString(data.surface) && asString(data.surface) !== "context_monitor") return false;
  const context = asRecord(data.context);
  if (!Object.keys(context).length) return false;
  return Array.isArray(context.buckets) || Array.isArray(context.turns);
}

export function normalizeContextMonitorPayload(value: unknown): ContextMonitorPayload | null {
  const data = asRecord(value);
  if (!looksLikeContextMonitorPayload(data)) return null;
  const window = normalizeUsageWindow(data.window) ?? "since_reset";
  const context = normalizeContext(data.context);
  return {
    surface: "context_monitor",
    generated_at: asString(data.generated_at, new Date().toISOString()),
    window,
    window_label: asString(data.window_label),
    window_start_iso: asString(data.window_start_iso),
    active_conversation_id: asString(data.active_conversation_id) || context.conversation_id,
    conversations: normalizeConversations(data.conversations),
    context,
    alerts: normalizeAlerts(data.alerts),
    usage: normalizeUsage(data.usage),
    settings: normalizeSettings(data.settings),
  };
}

export function netNewTokens(turn: TurnCacheItem): number {
  if (turn.total_prompt_tokens > turn.cache_read_tokens) {
    return Math.max(0, turn.total_prompt_tokens - turn.cache_read_tokens);
  }
  return Math.max(0, turn.input_tokens - turn.cache_read_tokens);
}
