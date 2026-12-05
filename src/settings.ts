// Unified persisted settings for the GeminIron backend.
//
// User choices live in `<stateDir>/config.json` so the MCP server, context
// monitor, cockpit bridge, and notifier all observe one source of truth.
// Unknown keys (`cockpit_api`, user annotations, …) are preserved and every
// write is atomic (sibling temp file + rename).
//
// Environment variables remain *read overrides*: `GEMINIRON_GRANULARITY` and
// `GEMINIRON_DEFAULT_EXECUTOR` win for a process, while `config.json` keeps the
// user's persisted choice for the next run.

import * as fs from "node:fs";
import * as path from "node:path";

import { PLUGIN_ROOT } from "./constants";
import { atomicWriteJson, safeRealpath, withFileLock } from "./utils";

type Dict = Record<string, unknown>;

export const EXECUTOR_NAMES = ["dsh", "claude", "codex"] as const;
export type ExecutorName = (typeof EXECUTOR_NAMES)[number];

export const GRANULARITIES = ["coarse", "balanced", "fine"] as const;
export type DelegationGranularity = (typeof GRANULARITIES)[number];

export const LANGUAGES = ["auto", "zh", "en"] as const;
export type Language = (typeof LANGUAGES)[number];

/**
 * Names the environment variable that currently wins for a control. The UI
 * disables that control (and explains why) instead of accepting a click that
 * the next read would immediately revert.
 */
export interface SettingsEnvOverrides {
  delegation_granularity?: "GEMINIRON_GRANULARITY";
  default_executor?: "GEMINIRON_DEFAULT_EXECUTOR";
  sidebar_title_status?: "GEMINIRON_SIDEBAR_TITLE_STATUS";
}

export interface UnifiedSettings {
  delegation_granularity: DelegationGranularity;
  default_executor: ExecutorName;
  context_warn_pct: number;
  context_critical_pct: number;
  ttl_warning_enabled: boolean;
  ttl_warning_minutes: number;
  language: Language;
  developer_tools_enabled: boolean;
  /** Prefix managed conversation titles with live job status (default on). */
  sidebar_title_status: boolean;
  env_overrides: SettingsEnvOverrides;
}

export const DEFAULT_UNIFIED_SETTINGS: UnifiedSettings = {
  delegation_granularity: "balanced",
  default_executor: "dsh",
  context_warn_pct: 60,
  context_critical_pct: 80,
  ttl_warning_enabled: true,
  ttl_warning_minutes: 5,
  language: "auto",
  developer_tools_enabled: false,
  sidebar_title_status: true,
  env_overrides: {},
};

export const SETTINGS_LIMITS = {
  context_warn_pct: [30, 90] as const,
  context_critical_pct: [40, 98] as const,
  ttl_warning_minutes: [1, 30] as const,
};

export interface SettingsReadOptions {
  env?: Record<string, string | undefined>;
  /** Legacy plugin-level config is still honoured for the two original keys. */
  pluginRoot?: string;
}

const EXECUTOR_SET = new Set<string>(EXECUTOR_NAMES);
const GRANULARITY_SET = new Set<string>(GRANULARITIES);
const LANGUAGE_SET = new Set<string>(LANGUAGES);

function isDict(value: unknown): value is Dict {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function clampInt(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, Math.trunc(value)));
}

function readJsonObject(target: string): Dict {
  try {
    const parsed = JSON.parse(fs.readFileSync(target, "utf8"));
    return isDict(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function configPath(stateDir: string): string {
  return path.join(stateDir, "config.json");
}

/** Read the persisted state config without mutating or normalizing it. */
export function readConfig(stateDir: string): Dict {
  return readJsonObject(configPath(stateDir));
}

export function normalizeExecutor(value: unknown): ExecutorName | null {
  if (typeof value !== "string") {
    return null;
  }
  const normalized = value.trim().toLowerCase();
  return EXECUTOR_SET.has(normalized) ? (normalized as ExecutorName) : null;
}

export function normalizeGranularity(value: unknown): DelegationGranularity | null {
  if (typeof value !== "string") {
    return null;
  }
  const normalized = value.trim().toLowerCase();
  return GRANULARITY_SET.has(normalized)
    ? (normalized as DelegationGranularity)
    : null;
}

export function normalizeLanguage(value: unknown): Language | null {
  if (typeof value !== "string") {
    return null;
  }
  const normalized = value.trim().toLowerCase();
  return LANGUAGE_SET.has(normalized) ? (normalized as Language) : null;
}

const TRUTHY_ENV = new Set(["1", "true", "yes", "on"]);
const FALSY_ENV = new Set(["0", "false", "no", "off"]);

/** Parse the boolean env override; unknown values fall through to config. */
export function normalizeBooleanSetting(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  if (TRUTHY_ENV.has(normalized)) return true;
  if (FALSY_ENV.has(normalized)) return false;
  return null;
}

function readPluginConfig(pluginRoot: string | undefined): Dict {
  if (!pluginRoot) {
    return {};
  }
  try {
    return readJsonObject(safeRealpath(path.join(pluginRoot, "config.json")));
  } catch {
    return {};
  }
}

/**
 * Resolve delegation granularity in strict precedence order:
 *
 *   1. explicit env override (`GEMINIRON_GRANULARITY`)
 *   2. the user's persisted `<stateDir>/config.json`
 *   3. the legacy `<pluginRoot>/config.json` default
 *   4. built-in `balanced`
 *
 * Persisted state must beat the shipped plugin default, otherwise every click
 * on the cockpit control silently reverts on the next poll.
 */
export function resolveGranularity(
  stateDir: string,
  options: SettingsReadOptions = {},
): DelegationGranularity {
  const env = options.env ?? process.env;
  const envValue = normalizeGranularity(env.GEMINIRON_GRANULARITY);
  if (envValue) {
    return envValue;
  }
  const stateValue = normalizeGranularity(
    readConfig(stateDir).delegation_granularity,
  );
  if (stateValue) {
    return stateValue;
  }
  const pluginValue = normalizeGranularity(
    readPluginConfig(options.pluginRoot ?? PLUGIN_ROOT).delegation_granularity,
  );
  if (pluginValue) {
    return pluginValue;
  }
  return DEFAULT_UNIFIED_SETTINGS.delegation_granularity;
}

/**
 * Resolve the default executor in strict precedence order:
 *
 *   1. explicit env override (`GEMINIRON_DEFAULT_EXECUTOR`)
 *   2. the user's persisted `<stateDir>/config.json`
 *   3. the legacy `<pluginRoot>/config.json` default
 *   4. built-in `dsh`
 *
 * An explicitly malformed environment override is a hard error (a silent typo
 * would otherwise dispatch to the wrong CLI). Malformed persisted config falls
 * through to the plugin default, then to `dsh`, so a bad file never bricks
 * dispatch.
 */
export function resolveDefaultExecutor(
  pluginRoot: string = PLUGIN_ROOT,
  stateDir?: string,
  env: Record<string, string | undefined> = process.env,
): ExecutorName {
  const explicit = typeof env.GEMINIRON_DEFAULT_EXECUTOR === "string"
    ? env.GEMINIRON_DEFAULT_EXECUTOR.trim().toLowerCase()
    : "";
  if (explicit) {
    if (EXECUTOR_SET.has(explicit)) {
      return explicit as ExecutorName;
    }
    throw new Error(
      `Invalid default executor '${explicit}' from GEMINIRON_DEFAULT_EXECUTOR. ` +
        `Expected one of ${JSON.stringify(EXECUTOR_NAMES)}.`,
    );
  }
  if (stateDir) {
    const stateValue = normalizeExecutor(readConfig(stateDir).default_executor);
    if (stateValue) {
      return stateValue;
    }
  }
  const pluginValue = normalizeExecutor(readPluginConfig(pluginRoot).default_executor);
  if (pluginValue) {
    return pluginValue;
  }
  return "dsh";
}

/** Best-effort variant used by capability probes; never throws. */
export function resolveDefaultExecutorSafe(
  pluginRoot: string = PLUGIN_ROOT,
  stateDir?: string,
  env: Record<string, string | undefined> = process.env,
): ExecutorName {
  try {
    return resolveDefaultExecutor(pluginRoot, stateDir, env);
  } catch {
    return "dsh";
  }
}

function validCriticalRange(warn: number): [number, number] {
  const minimum = Math.max(Math.trunc(warn) + 5, SETTINGS_LIMITS.context_critical_pct[0]);
  const maximum = SETTINGS_LIMITS.context_critical_pct[1];
  return [minimum, Math.max(minimum, maximum)];
}

/**
 * Resolve the sidebar status-prefix toggle:
 *
 *   1. explicit `GEMINIRON_SIDEBAR_TITLE_STATUS` override
 *   2. the user's persisted `<stateDir>/config.json`
 *   3. built-in `true`
 */
export function resolveSidebarTitleStatus(
  stateDir: string,
  options: SettingsReadOptions = {},
): boolean {
  const env = options.env ?? process.env;
  const envValue = normalizeBooleanSetting(env.GEMINIRON_SIDEBAR_TITLE_STATUS);
  if (envValue !== null) return envValue;
  const stateValue = readConfig(stateDir).sidebar_title_status;
  return typeof stateValue === "boolean"
    ? stateValue
    : DEFAULT_UNIFIED_SETTINGS.sidebar_title_status;
}

/**
 * Describe which read-only environment overrides are currently winning.
 * Detection mirrors the resolvers above so the UI never disables a control
 * for a malformed/empty env value that the resolver ignores.
 */
export function settingsEnvOverrides(
  env: Record<string, string | undefined> = process.env,
): SettingsEnvOverrides {
  const overrides: SettingsEnvOverrides = {};
  if (normalizeGranularity(env.GEMINIRON_GRANULARITY)) {
    overrides.delegation_granularity = "GEMINIRON_GRANULARITY";
  }
  if (
    typeof env.GEMINIRON_DEFAULT_EXECUTOR === "string" &&
    env.GEMINIRON_DEFAULT_EXECUTOR.trim()
  ) {
    overrides.default_executor = "GEMINIRON_DEFAULT_EXECUTOR";
  }
  if (normalizeBooleanSetting(env.GEMINIRON_SIDEBAR_TITLE_STATUS) !== null) {
    overrides.sidebar_title_status = "GEMINIRON_SIDEBAR_TITLE_STATUS";
  }
  return overrides;
}

/** Read and clamp the unified settings; malformed fields fall back to defaults. */
export function readUnifiedSettings(
  stateDir: string,
  options: SettingsReadOptions = {},
): UnifiedSettings {
  const config = readConfig(stateDir);
  const warnRaw = config.context_warn_pct;
  const warn =
    typeof warnRaw === "number" && Number.isFinite(warnRaw)
      ? clampInt(
          warnRaw,
          SETTINGS_LIMITS.context_warn_pct[0],
          SETTINGS_LIMITS.context_warn_pct[1],
        )
      : DEFAULT_UNIFIED_SETTINGS.context_warn_pct;

  const criticalDefault = clampInt(
    DEFAULT_UNIFIED_SETTINGS.context_critical_pct,
    ...validCriticalRange(warn),
  );
  const criticalRaw = config.context_critical_pct;
  const critical =
    typeof criticalRaw === "number" && Number.isFinite(criticalRaw)
      ? clampInt(criticalRaw, ...validCriticalRange(warn))
      : criticalDefault;

  const ttlMinutesRaw = config.ttl_warning_minutes;
  const ttlMinutes =
    typeof ttlMinutesRaw === "number" && Number.isFinite(ttlMinutesRaw)
      ? clampInt(
          ttlMinutesRaw,
          SETTINGS_LIMITS.ttl_warning_minutes[0],
          SETTINGS_LIMITS.ttl_warning_minutes[1],
        )
      : DEFAULT_UNIFIED_SETTINGS.ttl_warning_minutes;

  return {
    delegation_granularity: resolveGranularity(stateDir, options),
    default_executor: resolveDefaultExecutor(
      options.pluginRoot ?? PLUGIN_ROOT,
      stateDir,
      options.env ?? process.env,
    ),
    context_warn_pct: warn,
    context_critical_pct: critical,
    ttl_warning_enabled:
      typeof config.ttl_warning_enabled === "boolean"
        ? config.ttl_warning_enabled
        : DEFAULT_UNIFIED_SETTINGS.ttl_warning_enabled,
    ttl_warning_minutes: ttlMinutes,
    language:
      normalizeLanguage(config.language) ?? DEFAULT_UNIFIED_SETTINGS.language,
    developer_tools_enabled:
      typeof config.developer_tools_enabled === "boolean"
        ? config.developer_tools_enabled
        : DEFAULT_UNIFIED_SETTINGS.developer_tools_enabled,
    sidebar_title_status: resolveSidebarTitleStatus(stateDir, options),
    env_overrides: settingsEnvOverrides(options.env ?? process.env),
  };
}

export interface SettingsPatch {
  delegation_granularity?: unknown;
  default_executor?: unknown;
  context_warn_pct?: unknown;
  context_critical_pct?: unknown;
  ttl_warning_enabled?: unknown;
  ttl_warning_minutes?: unknown;
  language?: unknown;
  developer_tools_enabled?: unknown;
  sidebar_title_status?: unknown;
}

const UNIFIED_KEYS = new Set([
  "delegation_granularity",
  "default_executor",
  "context_warn_pct",
  "context_critical_pct",
  "ttl_warning_enabled",
  "ttl_warning_minutes",
  "language",
  "developer_tools_enabled",
  "sidebar_title_status",
]);

export function isUnifiedSettingsKey(key: string): boolean {
  return UNIFIED_KEYS.has(key);
}

export function pickUnifiedSettingsPatch(patch: unknown): SettingsPatch {
  if (!isDict(patch)) {
    throw new Error("settings must be an object.");
  }
  const picked: SettingsPatch = {};
  for (const key of Object.keys(patch)) {
    if (UNIFIED_KEYS.has(key)) {
      (picked as Record<string, unknown>)[key] = patch[key];
    }
  }
  return picked;
}

function requireNumber(value: unknown, key: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${key} must be a finite number.`);
  }
  return value;
}

function requireBoolean(value: unknown, key: string): boolean {
  if (typeof value !== "boolean") {
    throw new Error(`${key} must be a boolean.`);
  }
  return value;
}

/**
 * Validate + normalize a partial patch. Out-of-range numbers are clamped (the
 * documented behavior); wrong types and unknown enum values are rejected.
 */
export function validateSettingsPatch(
  patch: SettingsPatch,
  current: UnifiedSettings = DEFAULT_UNIFIED_SETTINGS,
): Partial<UnifiedSettings> {
  const updated: Partial<UnifiedSettings> = {};
  if ("delegation_granularity" in patch) {
    const value = normalizeGranularity(patch.delegation_granularity);
    if (value === null) {
      throw new Error(
        `Invalid granularity '${String(patch.delegation_granularity)}'. ` +
          `Expected one of ${JSON.stringify(GRANULARITIES)}.`,
      );
    }
    updated.delegation_granularity = value;
  }
  if ("default_executor" in patch) {
    const value = normalizeExecutor(patch.default_executor);
    if (value === null) {
      throw new Error(
        `Invalid default executor '${String(patch.default_executor)}'. ` +
          `Expected one of ${JSON.stringify(EXECUTOR_NAMES)}.`,
      );
    }
    updated.default_executor = value;
  }
  let warn = current.context_warn_pct;
  if ("context_warn_pct" in patch) {
    warn = clampInt(
      requireNumber(patch.context_warn_pct, "context_warn_pct"),
      SETTINGS_LIMITS.context_warn_pct[0],
      SETTINGS_LIMITS.context_warn_pct[1],
    );
    updated.context_warn_pct = warn;
  }
  if ("context_critical_pct" in patch) {
    const critical = requireNumber(patch.context_critical_pct, "context_critical_pct");
    updated.context_critical_pct = clampInt(critical, ...validCriticalRange(warn));
  }
  if ("ttl_warning_enabled" in patch) {
    updated.ttl_warning_enabled = requireBoolean(
      patch.ttl_warning_enabled,
      "ttl_warning_enabled",
    );
  }
  if ("ttl_warning_minutes" in patch) {
    updated.ttl_warning_minutes = clampInt(
      requireNumber(patch.ttl_warning_minutes, "ttl_warning_minutes"),
      SETTINGS_LIMITS.ttl_warning_minutes[0],
      SETTINGS_LIMITS.ttl_warning_minutes[1],
    );
  }
  if ("language" in patch) {
    const value = normalizeLanguage(patch.language);
    if (value === null) {
      throw new Error(
        `Invalid language '${String(patch.language)}'. Expected one of ${JSON.stringify(
          LANGUAGES,
        )}.`,
      );
    }
    updated.language = value;
  }
  if ("developer_tools_enabled" in patch) {
    updated.developer_tools_enabled = requireBoolean(
      patch.developer_tools_enabled,
      "developer_tools_enabled",
    );
  }
  if ("sidebar_title_status" in patch) {
    updated.sidebar_title_status = requireBoolean(
      patch.sidebar_title_status,
      "sidebar_title_status",
    );
  }
  return updated;
}

/**
 * Merge a validated partial patch into `<stateDir>/config.json` atomically.
 * Unknown keys already present in the file are preserved verbatim.
 */
export function updateUnifiedSettings(
  stateDir: string,
  patch: SettingsPatch,
  options: SettingsReadOptions = {},
): UnifiedSettings {
  // Hold an inter-process lock for the entire read → validate → write cycle so
  // two panels cannot clobber each other's unrelated config keys.
  return withFileLock(configPath(stateDir), () => {
    const current = readUnifiedSettings(stateDir, options);
    const validated = validateSettingsPatch(patch, current);
    if (Object.keys(validated).length > 0) {
      const existing = readConfig(stateDir);
      fs.mkdirSync(stateDir, { recursive: true });
      atomicWriteJson(configPath(stateDir), { ...existing, ...validated });
    }
    return readUnifiedSettings(stateDir, options);
  });
}

/** Dedicated writer used by the cockpit's executor selector. */
export function setDefaultExecutor(
  stateDir: string,
  executor: unknown,
  options: SettingsReadOptions = {},
): ExecutorName {
  const normalized = normalizeExecutor(executor);
  if (normalized === null) {
    throw new Error(
      `Invalid default executor '${String(executor)}'. ` +
        `Expected one of ${JSON.stringify(EXECUTOR_NAMES)}.`,
    );
  }
  updateUnifiedSettings(
    stateDir,
    { default_executor: normalized },
    { ...options, env: options.env ?? {} },
  );
  return normalizeExecutor(readConfig(stateDir).default_executor) ?? normalized;
}

export function setDelegationGranularity(
  stateDir: string,
  granularity: unknown,
  options: SettingsReadOptions = {},
): DelegationGranularity {
  const normalized = normalizeGranularity(granularity);
  if (normalized === null) {
    throw new Error(
      `Invalid granularity '${String(granularity)}'. ` +
        `Expected one of ${JSON.stringify(GRANULARITIES)}.`,
    );
  }
  updateUnifiedSettings(
    stateDir,
    { delegation_granularity: normalized },
    { ...options, env: options.env ?? {} },
  );
  return (
    normalizeGranularity(readConfig(stateDir).delegation_granularity) ?? normalized
  );
}
