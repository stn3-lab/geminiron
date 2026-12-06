// Shared context-monitor types, constants and internal data structures.
//
// Extracted from `src/cockpit/context_monitor.ts` (Wave 3C). Kept dependency
// free apart from the monitor/trajectory contracts so every other context
// module can import these without creating a cycle.

import { MonitorSettings, UsageWindow } from "../../../ui/src/monitorContract";
import { TrajectoryExecutor, TrajectoryStepKind } from "../../../ui/src/trajectoryContract";
import { DEFAULT_UNIFIED_SETTINGS } from "../../shared/settings";

export const SURFACE = "context_monitor";
export const DEFAULT_WINDOW: UsageWindow = "since_reset";
export const VALID_WINDOWS: readonly UsageWindow[] = ["5h", "since_reset", "today", "7d", "all"];

/**
 * `<stateDir>/config.json` is the single source of truth for user settings.
 * The monitor payload re-exports those values (minus `env_overrides`) so the
 * Context & Usage surface and the cockpit never disagree.
 */
export interface MonitorSettingsV2 extends MonitorSettings {}

export interface SessionTokenUsage {
  uncached_input_tokens: number;
  cached_tokens: number;
  output_tokens: number;
  input_total_tokens: number;
  total_tokens: number;
  cache_hit_rate: number | null;
  calls: number;
  has_data: boolean;
}

export const DEFAULT_SETTINGS: MonitorSettingsV2 = {
  delegation_granularity: DEFAULT_UNIFIED_SETTINGS.delegation_granularity,
  default_executor: DEFAULT_UNIFIED_SETTINGS.default_executor,
  strict_delegate: DEFAULT_UNIFIED_SETTINGS.strict_delegate,
  poll_guard_enabled: DEFAULT_UNIFIED_SETTINGS.poll_guard_enabled,
  context_warn_pct: DEFAULT_UNIFIED_SETTINGS.context_warn_pct,
  context_critical_pct: DEFAULT_UNIFIED_SETTINGS.context_critical_pct,
  ttl_warning_enabled: DEFAULT_UNIFIED_SETTINGS.ttl_warning_enabled,
  ttl_warning_minutes: DEFAULT_UNIFIED_SETTINGS.ttl_warning_minutes,
  language: DEFAULT_UNIFIED_SETTINGS.language,
  developer_tools_enabled: DEFAULT_UNIFIED_SETTINGS.developer_tools_enabled,
  sidebar_title_status: DEFAULT_UNIFIED_SETTINGS.sidebar_title_status,
};

export type Dict = Record<string, any>;

/** Local alias retained from the original monolithic module. */
export type TrajectoryExecutorRef = TrajectoryExecutor;

/** File signature used for mtime/size based incremental cache invalidation. */
export interface Signature {
  mtimeNs: bigint;
  size: number;
}

/**
 * Weekly reset window: an internal product default, not a user setting. The
 * `since_reset` window keeps the documented Thursday 06:00 boundary; there is
 * no UI or config persistence for it anymore.
 */
export const INTERNAL_RESET_WEEKDAY = 4;
export const INTERNAL_RESET_HOUR = 6;
/** No context-window override: the model's real window is authoritative. */
export const INTERNAL_WINDOW_OVERRIDE = 0;

export const WEEKDAY_CN = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"] as const;
export const KNOWN_STEP_TYPES = new Set([
  "USER_INPUT",
  "PLANNER_RESPONSE",
  "CHECKPOINT",
  "SYSTEM_MESSAGE",
  "GENERIC",
  "ERROR_MESSAGE",
]);
export const MODEL_TURN_TYPES = new Set(["PLANNER_RESPONSE"]);
export const USAGE_TYPES = new Set(["PLANNER_RESPONSE", "CHECKPOINT"]);
export const DEFAULT_STATIC_OVERHEAD = 12_000;
/**
 * Antigravity's built-in context ring is computed against a 512k window
 * (`53.5K of 512K = 10%`). Keeping the monitor on the old 1M fallback made the
 * same usage read 5% in our panel, so the two surfaces disagreed by 2x.
 */
export const DEFAULT_CONTEXT_WINDOW = 512_000;
export const CLAUDE_CONTEXT_WINDOW = 200_000;
export const AUTOCOMPACT_RATIO = 0.05;
export const MAX_TURNS = 120;
export const MAX_CONVERSATIONS = 60;
export const MAX_FILES = 400;
/** Antigravity conversation directories are UUIDs; skip unrelated scratch dirs. */
export const UUID_CONVERSATION_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const TRAJECTORY_DEFAULT_LIMIT = 160;
export const TRAJECTORY_MAX_LIMIT = 800;
export const TRAJECTORY_MAX_CALLS = 40;
export const TRAJECTORY_DETAIL_CHARS = 120_000;
export const TRAJECTORY_DETAIL_FIELD_CHARS = 60_000;
export const TRAJECTORY_MAX_ACTIVITY_GAP_MS = 10 * 60_000;

/** One projected ledger row before it is grouped into a turn. */
export interface TrajectoryRowSeed {
  kind: TrajectoryStepKind;
  source: Dict;
  sourceIndex: number;
  call: Dict | null;
  callIndex: number | null;
  result: Dict | null;
  /** AGY's explicit `Created At` for this call, when present. */
  activityStart: Date | null;
  /** AGY's explicit `Completed At` for this call, when present. */
  activityEnd: Date | null;
  callId: string | null;
  parentCallId: string | null;
  depth: number;
  parent: TrajectoryRowSeed | null;
}

export const CJK_RE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uac00-\ud7af]/gu;
export const FILE_URI_RE = /file:\/\/([^"'\\\s\]\},]+)/g;
export const TITLE_RE = /title:\s*"((?:\\.|[^"\\])*)"/;

