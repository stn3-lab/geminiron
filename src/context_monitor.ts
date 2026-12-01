// Real-time context and usage aggregation for Antigravity conversations.
//
// 1:1 port of `server/context_monitor.py`. The module is dependency-free
// (Node built-ins + local modules only), bounded, and incrementally cached by
// `(path, mtime_ns, size)` signatures. Executor usage is read directly from
// `state_dir/jobs/*/meta.json` exactly as the Python monitor does.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import { analyzeStdout } from "./telemetry";
import {
  atomicWriteJson,
  formatCommaInt,
  formatLocalIso,
  parseIsoTimestamp,
  pyStringify,
  roundHalfEven,
  safeRealpath,
} from "./utils";
import type {
  ContextMonitorPayload,
  ModelTier,
  MonitorSettings,
  UsageWindow,
} from "../ui/src/monitorContract";

type Dict = Record<string, any>;

export const SURFACE = "context_monitor";
export const DEFAULT_WINDOW: UsageWindow = "since_reset";
export const VALID_WINDOWS: readonly UsageWindow[] = ["5h", "since_reset", "today", "7d", "all"];

export const DEFAULT_SETTINGS: MonitorSettings = {
  compact_warn_tokens: 150_000,
  reset_mode: "weekly",
  weekly_reset_weekday: 4,
  weekly_reset_hour: 6,
  custom_reset_iso: "",
  context_window_override: 0,
  theme: "auto",
};

export const SETTINGS_BOUNDS = {
  compact_warn_tokens: [20_000, 900_000] as const,
  weekly_reset_weekday: [0, 6] as const,
  weekly_reset_hour: [0, 23] as const,
  context_window_override: [0, 2_000_000] as const,
};

const WEEKDAY_CN = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"] as const;
const KNOWN_STEP_TYPES = new Set([
  "USER_INPUT",
  "PLANNER_RESPONSE",
  "CHECKPOINT",
  "SYSTEM_MESSAGE",
  "GENERIC",
]);
const MODEL_TURN_TYPES = new Set(["PLANNER_RESPONSE"]);
const USAGE_TYPES = new Set(["PLANNER_RESPONSE", "CHECKPOINT"]);
const DEFAULT_STATIC_OVERHEAD = 12_000;
const AUTOCOMPACT_RATIO = 0.05;
const MAX_TURNS = 120;
const MAX_CONVERSATIONS = 60;
const MAX_FILES = 400;

const CJK_RE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uac00-\ud7af]/gu;
const FILE_URI_RE = /file:\/\/([^"'\\\s\]\},]+)/g;
const TITLE_RE = /title:\s*"((?:\\.|[^"\\])*)"/;

// ---------------------------------------------------------------------------
// Small value helpers
// ---------------------------------------------------------------------------

export function nowLocal(): Date {
  return new Date();
}

function isRecord(value: unknown): value is Dict {
  return typeof value === "object" && value !== null && !Array.isArray(value) && !(value instanceof Date);
}

/** Python `int(value)`, rejecting booleans and truncating toward zero. */
function asInt(value: unknown, fallback = 0): number {
  if (typeof value === "boolean" || value === null || value === undefined) {
    return fallback;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? Math.trunc(value) : fallback;
  }
  if (typeof value === "bigint") {
    return Number(value);
  }
  if (typeof value === "string") {
    const text = value.trim();
    if (/^[+-]?\d+$/.test(text)) {
      return Number.parseInt(text, 10);
    }
  }
  return fallback;
}

/** Python `str(value)` for the scalar/container values used by the monitor. */
function text(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "boolean") {
    return value ? "True" : "False";
  }
  if (typeof value === "number" || typeof value === "bigint") {
    return String(value);
  }
  try {
    return pyStringify(value);
  } catch {
    return String(value);
  }
}

/** Python `json.dumps(value, ensure_ascii=False)` with default separators. */
function pyJsonDumps(value: unknown): string {
  if (value === null || value === undefined) {
    return "null";
  }
  if (typeof value === "string") {
    return JSON.stringify(value);
  }
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }
  if (typeof value === "number" || typeof value === "bigint") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((entry) => pyJsonDumps(entry)).join(", ")}]`;
  }
  if (typeof value === "object") {
    const body = Object.entries(value as Dict)
      .map(([key, entry]) => `${JSON.stringify(key)}: ${pyJsonDumps(entry)}`)
      .join(", ");
    return `{${body}}`;
  }
  return String(value);
}

function pyStripChars(value: string, chars: string): string {
  let start = 0;
  let end = value.length;
  while (start < end && chars.includes(value[start])) {
    start += 1;
  }
  while (end > start && chars.includes(value[end - 1])) {
    end -= 1;
  }
  return value.slice(start, end);
}

function formatMonthDay(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, "0");
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function formatLocalDateTime(date: Date): string {
  return `${formatMonthDay(date)} ${String(date.getHours()).padStart(2, "0")}:${String(
    date.getMinutes(),
  ).padStart(2, "0")}`;
}

function formatLocalDateKey(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function formatLocalIsoMinutes(date: Date): string {
  const iso = formatLocalIso(date);
  return `${iso.slice(0, 16)}${iso.slice(19)}`;
}

function iso(date: Date | null | undefined): string | null {
  return date === null || date === undefined ? null : formatLocalIso(date);
}

function parseIsoLocal(value: unknown): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    const parsed = new Date(value * 1000);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  if (typeof value !== "string") {
    return null;
  }
  let source = value.trim();
  if (!source) {
    return null;
  }
  if (/[zZ]$/.test(source)) {
    source = `${source.slice(0, -1)}+00:00`;
  }

  // Python's fromisoformat treats timezone-less values as local time.
  const match =
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,9}))?)?)?(Z|[+-]\d{2}:?\d{2})?$/.exec(
      source,
    );
  if (match) {
    const [, yearText, monthText, dayText, hourText, minuteText, secondText, fraction, zone] = match;
    const year = Number(yearText);
    const month = Number(monthText);
    const day = Number(dayText);
    const hour = Number(hourText ?? "0");
    const minute = Number(minuteText ?? "0");
    const second = Number(secondText ?? "0");
    const millis = fraction ? Math.trunc(Number(`0.${fraction}`) * 1000) : 0;

    let offsetMs = 0;
    if (zone) {
      if (zone !== "Z") {
        const zoneMatch = /^([+-])(\d{2}):?(\d{2})$/.exec(zone)!;
        const offsetMinutes = Number(zoneMatch[2]) * 60 + Number(zoneMatch[3]);
        offsetMs = (zoneMatch[1] === "-" ? -offsetMinutes : offsetMinutes) * 60_000;
      }
    }

    // Validate the wall-clock components before applying any offset: `Date`
    // silently rolls over impossible dates, while Python rejects them.
    const wallClock = new Date(
      Date.UTC(year, month - 1, day, hour, minute, second, millis),
    );
    if (
      wallClock.getUTCFullYear() !== year ||
      wallClock.getUTCMonth() !== month - 1 ||
      wallClock.getUTCDate() !== day ||
      wallClock.getUTCHours() !== hour ||
      wallClock.getUTCMinutes() !== minute ||
      wallClock.getUTCSeconds() !== second
    ) {
      return null;
    }
    if (zone) {
      return new Date(wallClock.getTime() - offsetMs);
    }
    return new Date(
      year,
      month - 1,
      day,
      hour,
      minute,
      second,
      millis,
    );
  }

  let normalized = source;
  if (/^\d{4}-\d{2}-\d{2} /.test(normalized)) {
    normalized = normalized.replace(" ", "T");
  }
  normalized = normalized.replace(/([+-]\d{2})(\d{2})$/, "$1:$2");
  normalized = normalized.replace(/\.(\d+)([+-]\d{2}:?\d{2})$/, (_match, digits: string, zone: string) => {
    const trimmed = digits.length > 3 ? digits.slice(0, 3) : digits.padEnd(3, "0");
    return `.${trimmed}${zone}`;
  });
  const epochSeconds = parseIsoTimestamp(normalized);
  if (epochSeconds === null) {
    return null;
  }
  return new Date(epochSeconds * 1000);
}

function epoch(value: unknown): number | null {
  if (typeof value === "boolean" || value === null || value === undefined) {
    return null;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  const parsed = parseIsoLocal(value);
  return parsed ? parsed.getTime() / 1000 : null;
}

export function estimateTokens(value: unknown): number {
  const source = text(value);
  if (!source) {
    return 0;
  }
  const cjk = source.match(CJK_RE)?.length ?? 0;
  const other = Array.from(source).length - cjk;
  return Math.max(1, roundHalfEven(cjk * 0.75 + other * 0.26));
}

function snippet(value: unknown, limit = 60): string {
  let cleaned = text(value).replace(/<[^>]{1,200}>/g, " ");
  cleaned = cleaned.replace(/\s+/g, " ").trim();
  const chars = Array.from(cleaned);
  if (chars.length <= limit) {
    return cleaned;
  }
  return `${chars.slice(0, Math.max(0, limit - 3)).join("").replace(/\s+$/, "")}...`;
}

export function modelTier(model: string): ModelTier {
  const name = model.toLowerCase();
  if (name.includes("flash")) {
    return "flash";
  }
  if (["high", "pro", "opus", "ultra", "xhigh"].some((token) => name.includes(token))) {
    return "high";
  }
  if (["medium", "sonnet", "haiku", "mini", "low"].some((token) => name.includes(token))) {
    return "medium";
  }
  return "other";
}

export function windowLimitFor(model: string, override: number): number {
  if (override > 0) {
    return Math.trunc(override);
  }
  return model.toLowerCase().includes("claude") ? 200_000 : 1_000_000;
}

/** Python-name alias retained for direct port consumers. */
export const _window_limit_for = windowLimitFor;
/** Python-name alias retained for direct port consumers. */
export const estimate_tokens = estimateTokens;

function average(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }
  return roundHalfEven(values.reduce((sum, value) => sum + value, 0) / values.length, 4);
}

function rate(part: number, total: number): number {
  if (total <= 0) {
    return 0;
  }
  return roundHalfEven(part / total, 4);
}

function unescapePbtxt(source: string): string {
  const out: string[] = [];
  const escapes: Record<string, string> = {
    n: "\n",
    t: "\t",
    r: "\r",
    '"': '"',
    "\\": "\\",
  };
  let index = 0;
  while (index < source.length) {
    const char = source[index];
    if (char === "\\" && index + 1 < source.length) {
      const next = source[index + 1];
      if (next in escapes) {
        out.push(escapes[next]);
        index += 2;
        continue;
      }
      if (next === "u" && index + 6 <= source.length) {
        const digits = source.slice(index + 2, index + 6);
        if (/^[0-9a-fA-F]{4}$/.test(digits)) {
          const codePoint = Number.parseInt(digits, 16);
          out.push(String.fromCharCode(codePoint));
          index += 6;
          continue;
        }
      }
      out.push(next);
      index += 2;
      continue;
    }
    out.push(char);
    index += 1;
  }
  return out.join("");
}

function unquote(value: unknown): string {
  const source = text(value).trim();
  if (
    source.length >= 2 &&
    source[0] === source[source.length - 1] &&
    (source[0] === '"' || source[0] === "'")
  ) {
    if (source[0] === '"') {
      try {
        const parsed = JSON.parse(source);
        return typeof parsed === "string" ? parsed : source.slice(1, -1);
      } catch {
        return source.slice(1, -1);
      }
    }
    return source.slice(1, -1);
  }
  return source;
}

function argValue(args: Dict, ...names: string[]): string {
  const lowered: Dict = {};
  for (const [key, value] of Object.entries(args)) {
    lowered[String(key).toLowerCase()] = value;
  }
  for (const name of names) {
    const key = name.toLowerCase();
    if (key in lowered) {
      const value = unquote(lowered[key]);
      if (value) {
        return value;
      }
    }
  }
  return "";
}

function expandUser(value: string): string {
  if (value === "~") {
    return os.homedir();
  }
  if (value.startsWith("~/")) {
    return path.join(os.homedir(), value.slice(2));
  }
  return value;
}

function firstNonEmpty(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (value instanceof URL) {
      return value.toString();
    }
    if (typeof value === "string" && value) {
      return value;
    }
  }
  return undefined;
}

function decodeUriBestEffort(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value.replace(/(?:%[0-9a-fA-F]{2})+/g, (sequence) => {
      const bytes = sequence
        .slice(1)
        .split("%")
        .map((hex) => Number.parseInt(hex, 16));
      return Buffer.from(bytes).toString("utf8");
    });
  }
}

function normPath(value: unknown): string {
  const source = unquote(value);
  if (!source) {
    return "";
  }
  try {
    return safeRealpath(expandUser(source));
  } catch {
    return source;
  }
}

function normalizeToolCalls(value: unknown): Dict[] {
  let items = value;
  if (typeof items === "string") {
    try {
      items = JSON.parse(items);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(items)) {
    return [];
  }
  const calls: Dict[] = [];
  for (const item of items) {
    if (!isRecord(item)) {
      continue;
    }
    const name = text(item.name);
    let args = item.args;
    if (typeof args === "string") {
      try {
        args = JSON.parse(args);
      } catch {
        args = { _raw: args };
      }
    }
    if (!isRecord(args)) {
      args = {};
    }
    calls.push({ name, args });
  }
  return calls;
}

function normalizeStepType(raw: unknown): string {
  const value = text(raw).toUpperCase();
  return KNOWN_STEP_TYPES.has(value) ? value : "GENERIC";
}

function isDir(target: string): boolean {
  try {
    return fs.statSync(target).isDirectory();
  } catch {
    return false;
  }
}

function isFile(target: string): boolean {
  try {
    return fs.statSync(target).isFile();
  } catch {
    return false;
  }
}

function statSignature(target: string): { mtimeNs: bigint; size: number } | null {
  try {
    const stat = fs.statSync(target, { bigint: true });
    return { mtimeNs: stat.mtimeNs, size: Number(stat.size) };
  } catch {
    return null;
  }
}

function readDirSafe(target: string): string[] {
  try {
    return fs.readdirSync(target);
  } catch {
    return [];
  }
}

function sortedEntries(target: string, predicate: (entry: string) => boolean): string[] {
  return readDirSafe(target)
    .filter(predicate)
    .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
}

function sameSignature(
  left: { mtimeNs: bigint; size: number } | null,
  right: { mtimeNs: bigint; size: number } | null,
): boolean {
  return Boolean(
    left &&
      right &&
      left.mtimeNs === right.mtimeNs &&
      left.size === right.size,
  );
}

// ---------------------------------------------------------------------------
// Public seams
// ---------------------------------------------------------------------------

/**
 * Minimal manager surface used by Wave 3. The monitor itself never calls the
 * manager: it scans `state_dir/jobs` directly, matching Python's implementation.
 */
export interface MonitorJobManagerLike {
  readonly stateDir: string | URL;
}

export interface ContextMonitorOptions {
  antigravityDir?: string | URL;
  pluginsDir?: string | URL;
  stateDir?: string | URL;
  jobManager?: MonitorJobManagerLike;
  /** Injectable clock; defaults to local `new Date()`. */
  clock?: () => Date | number;
  /** Alias accepted by consumers that prefer a `now` seam. */
  now?: () => Date | number;
  /** Test seam for telemetry backfill caching. */
  analyzeStdout?: typeof analyzeStdout;
}

export interface SnapshotOptions {
  conversationId?: string | null;
  conversation_id?: string | null;
  window?: string | null;
  projectRoot?: string | null;
  project_root?: string | null;
}

// ---------------------------------------------------------------------------
// Monitor
// ---------------------------------------------------------------------------

export class ContextMonitor {
  readonly antigravityDir: string;
  readonly pluginsDir: string;
  readonly stateDir: string;

  private readonly _clock: () => Date;
  private readonly _analyzeStdout: typeof analyzeStdout;
  private readonly _transcriptCache = new Map<string, { signature: { mtimeNs: bigint; size: number }; steps: Dict[] }>();
  private readonly _convCache = new Map<string, { key: string; data: Dict }>();
  private readonly _jobMetaCache = new Map<
    string,
    { signature: { mtimeNs: bigint; size: number }; data: Dict }
  >();
  private readonly _stdoutCache = new Map<
    string,
    { signature: { mtimeNs: bigint; size: number }; telemetry: Dict }
  >();
  private _mcpSig: string | null = null;
  private _mcpData: Dict[] = [];
  private _skillsSig: string | null = null;
  private _skillsData: Dict[] = [];
  private readonly _fileTokenCache = new Map<string, { mtimeNs: bigint; size: number; tokens: number }>();

  constructor(
    options?: ContextMonitorOptions | string | null,
    pluginsDir?: string,
    stateDir?: string,
    clock?: () => Date | number,
  ) {
    if (typeof options === "string" || options === null || options === undefined) {
      options = {
        antigravityDir: options ?? undefined,
        pluginsDir,
        stateDir,
        clock,
      };
    }
    const home = os.homedir();
    const managerState =
      options.jobManager?.stateDir instanceof URL
        ? fileURLToPath(options.jobManager.stateDir)
        : options.jobManager?.stateDir;
    this.antigravityDir = path.resolve(
      expandUser(
        firstNonEmpty(
          options.antigravityDir,
          process.env.ANTIGRAVITY_DIR,
          path.join(home, ".gemini", "antigravity"),
        )!,
      ),
    );
    this.pluginsDir = path.resolve(
      expandUser(
        firstNonEmpty(
          options.pluginsDir,
          process.env.ANTIGRAVITY_PLUGINS_DIR,
          path.join(home, ".gemini", "config", "plugins"),
        )!,
      ),
    );
    const defaultStateDir = path.join(this.antigravityDir, "plugin_data", "geminiron");
    this.stateDir = path.resolve(
      expandUser(
        firstNonEmpty(
          options.stateDir,
          managerState,
          process.env.PLUGIN_DATA,
          process.env.GEMINIRON_STATE_DIR,
          defaultStateDir,
        )!,
      ),
    );
    const clockFn = options.clock ?? options.now ?? nowLocal;
    this._clock = () => {
      const value = clockFn();
      if (value instanceof Date) {
        return value;
      }
      if (Number.isFinite(value)) {
        // Accept either epoch milliseconds or epoch seconds.
        return new Date(Math.abs(value) < 100_000_000_000 ? value * 1000 : value);
      }
      return new Date(Number.NaN);
    };
    this._analyzeStdout = options.analyzeStdout ?? analyzeStdout;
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

  get settingsPath(): string {
    return path.join(this.stateDir, "monitor_settings.json");
  }

  get settings_path(): string {
    return this.settingsPath;
  }

  loadSettings(): MonitorSettings {
    let raw: Dict = {};
    try {
      const data = JSON.parse(fs.readFileSync(this.settingsPath, "utf8"));
      if (isRecord(data)) {
        raw = data;
      }
    } catch {
      raw = {};
    }
    return this._coerceSettings(raw, DEFAULT_SETTINGS);
  }

  load_settings(): MonitorSettings {
    return this.loadSettings();
  }

  private _coerceSettings(raw: unknown, base: MonitorSettings): MonitorSettings {
    const merged: Dict = { ...base };
    if (!isRecord(raw)) {
      return merged as MonitorSettings;
    }
    for (const [key, bounds] of Object.entries(SETTINGS_BOUNDS)) {
      if (!(key in raw)) {
        continue;
      }
      const value = raw[key];
      if (typeof value === "boolean" || typeof value !== "number" || !Number.isFinite(value)) {
        continue;
      }
      merged[key] = Math.max(bounds[0], Math.min(bounds[1], Math.trunc(value)));
    }
    const mode = raw.reset_mode;
    if (typeof mode === "string" && (mode === "weekly" || mode === "custom")) {
      merged.reset_mode = mode;
    }
    const custom = raw.custom_reset_iso;
    if (typeof custom === "string") {
      merged.custom_reset_iso = custom.trim();
    }
    const theme = raw.theme;
    if (theme === "auto" || theme === "light" || theme === "dark") {
      merged.theme = theme;
    }
    return merged as MonitorSettings;
  }

  updateSettings(changes?: Dict | null): MonitorSettings {
    const current = this.loadSettings();
    const updated = this._coerceSettings(changes ?? {}, current);
    fs.mkdirSync(this.stateDir, { recursive: true });
    try {
      atomicWriteJson(this.settingsPath, updated);
    } catch {
      // Persistence is best-effort, matching the Python monitor.
    }
    return updated;
  }

  update_settings(changes?: Dict | null): MonitorSettings {
    return this.updateSettings(changes);
  }

  // -- transcript parsing ------------------------------------------------

  private _transcriptPaths(): string[] {
    const brain = path.join(this.antigravityDir, "brain");
    if (!isDir(brain)) {
      return [];
    }
    let conversationIds: string[];
    try {
      conversationIds = fs.readdirSync(brain);
    } catch {
      return [];
    }
    const paths: string[] = [];
    for (const conversationId of conversationIds) {
      const candidate = path.join(
        brain,
        conversationId,
        ".system_generated",
        "logs",
        "transcript.jsonl",
      );
      if (isFile(candidate)) {
        paths.push(candidate);
      }
    }
    return paths
      .map((target, index) => {
        const signature = statSignature(target);
        return { target, index, mtimeNs: signature?.mtimeNs ?? 0n };
      })
      .sort((left, right) => {
        if (left.mtimeNs > right.mtimeNs) return -1;
        if (left.mtimeNs < right.mtimeNs) return 1;
        return left.index - right.index;
      })
      .map((entry) => entry.target);
  }

  private _parseTranscript(target: string, signature: { mtimeNs: bigint; size: number }): Dict[] {
    let content: string;
    try {
      content = fs.readFileSync(target, "utf8");
    } catch {
      return [];
    }
    const steps: Dict[] = [];
    const lines = content.split(/\r\n|\n|\r/);
    for (let offset = 0; offset < lines.length; offset += 1) {
      const line = lines[offset].trim();
      if (!line) {
        continue;
      }
      let raw: unknown;
      try {
        raw = JSON.parse(line);
      } catch {
        continue;
      }
      if (!isRecord(raw)) {
        continue;
      }
      steps.push({
        step_index: asInt(raw.step_index, offset),
        source: text(raw.source),
        type: normalizeStepType(raw.type),
        created_at: parseIsoLocal(raw.created_at),
        model: text(raw.model),
        input_tokens: Math.max(0, asInt(raw.input_tokens)),
        cache_read_tokens: Math.max(0, asInt(raw.cache_read_tokens)),
        output_tokens: Math.max(0, asInt(raw.output_tokens)),
        content: text(raw.content),
        content_truncated:
          Array.isArray(raw.truncated_fields) &&
          raw.truncated_fields.some((entry: unknown) => text(entry) === "content"),
        thinking: text(raw.thinking),
        tool_calls: normalizeToolCalls(raw.tool_calls),
      });
    }
    let model = "";
    for (const step of steps) {
      if (step.model) {
        model = step.model;
      } else if (step.type === "CHECKPOINT") {
        step.model = model;
      }
    }
    this._transcriptCache.set(target, { signature, steps });
    return steps;
  }

  private _loadTranscript(target: string): Dict[] {
    const signature = statSignature(target);
    if (!signature) {
      this._transcriptCache.delete(target);
      return [];
    }
    const cached = this._transcriptCache.get(target);
    if (cached && sameSignature(cached.signature, signature)) {
      return cached.steps;
    }
    return this._parseTranscript(target, signature);
  }

  private _annotationTitle(conversationId: string): string {
    const target = path.join(this.antigravityDir, "annotations", `${conversationId}.pbtxt`);
    let content: string;
    try {
      content = fs.readFileSync(target, "utf8");
    } catch {
      return "";
    }
    const match = TITLE_RE.exec(content);
    return match ? unescapePbtxt(match[1]).trim() : "";
  }

  private static _projectCandidates(steps: Dict[]): string[] {
    const candidates: string[] = [];
    const scanStep = (step: Dict): void => {
      FILE_URI_RE.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = FILE_URI_RE.exec(step.content)) !== null) {
        let candidate = match[1].replace(/[/.,;]+$/, "");
        if (!candidate.startsWith("/")) {
          continue;
        }
        candidate = decodeUriBestEffort(candidate);
        if (candidate.includes("/.gemini/antigravity")) {
          continue;
        }
        if (!candidates.includes(candidate)) {
          candidates.push(candidate);
        }
      }
    };
    for (const step of steps) {
      if (step.type === "CHECKPOINT" || step.type === "SYSTEM_MESSAGE") {
        scanStep(step);
      }
    }
    if (candidates.length === 0) {
      for (const step of steps.slice(0, 6)) {
        if (step.type === "USER_INPUT") {
          scanStep(step);
        }
      }
    }
    return candidates;
  }

  private _inferProject(steps: Dict[], jobRoots: string[]): string | null {
    const candidates = ContextMonitor._projectCandidates(steps);
    if (candidates.length === 0) {
      return null;
    }
    for (const candidate of candidates) {
      for (const root of jobRoots) {
        const normalized = normPath(candidate);
        if (normalized === root || normalized.startsWith(`${root}/`)) {
          return root;
        }
      }
    }
    return candidates[0];
  }

  private _scanConversations(jobRoots: string[]): Dict[] {
    const conversations: Dict[] = [];
    const livePaths = new Set<string>();
    const rootsKey = jobRoots.join("|");
    for (const target of this._transcriptPaths()) {
      livePaths.add(target);
      if (conversations.length >= MAX_CONVERSATIONS * 2) {
        break;
      }
      const transcriptSig = statSignature(target);
      if (!transcriptSig) {
        this._transcriptCache.delete(target);
        this._convCache.delete(target);
        continue;
      }
      const conversationId = path.basename(path.dirname(path.dirname(path.dirname(target))));
      const annotationPath = path.join(this.antigravityDir, "annotations", `${conversationId}.pbtxt`);
      const annotationSig = statSignature(annotationPath);
      const cacheKey = `${transcriptSig.mtimeNs}:${transcriptSig.size}:${annotationSig?.mtimeNs ?? 0n}:${annotationSig?.size ?? 0}:${rootsKey}`;
      const cachedConv = this._convCache.get(target);
      if (cachedConv && cachedConv.key === cacheKey) {
        conversations.push(cachedConv.data);
        continue;
      }
      const cachedSteps = this._transcriptCache.get(target);
      const steps =
        cachedSteps && sameSignature(cachedSteps.signature, transcriptSig)
          ? cachedSteps.steps
          : this._parseTranscript(target, transcriptSig);
      if (steps.length === 0) {
        continue;
      }
      const conversation = this._buildConversation(conversationId, target, steps, jobRoots);
      if (conversation !== null) {
        this._convCache.set(target, { key: cacheKey, data: conversation });
        conversations.push(conversation);
      }
    }
    for (const cachedPath of [...this._transcriptCache.keys()]) {
      if (!livePaths.has(cachedPath)) {
        this._transcriptCache.delete(cachedPath);
      }
    }
    for (const cachedPath of [...this._convCache.keys()]) {
      if (!livePaths.has(cachedPath)) {
        this._convCache.delete(cachedPath);
      }
    }
    conversations.sort((left, right) => right.updated_dt.getTime() - left.updated_dt.getTime());
    return conversations;
  }

  private _buildConversation(
    conversationId: string,
    target: string,
    steps: Dict[],
    jobRoots: string[],
  ): Dict | null {
    const userInputs = steps.filter((step) => step.type === "USER_INPUT");
    const firstUser = userInputs.length > 0 ? userInputs[0] : null;
    const annotation = this._annotationTitle(conversationId);
    const projectRoot = this._inferProject(steps, jobRoots);
    let model = "";
    for (const step of steps) {
      if (step.type === "PLANNER_RESPONSE" && step.model) {
        model = step.model;
      }
    }
    if (!model) {
      for (let index = steps.length - 1; index >= 0; index -= 1) {
        if (steps[index].model) {
          model = steps[index].model;
          break;
        }
      }
    }

    let title: string;
    if (annotation) {
      title = annotation;
    } else if (firstUser !== null) {
      title = snippet(firstUser.content) || `对话 ${path.basename(conversationId).slice(0, 8)}`;
    } else {
      title = `子代理会话 ${path.basename(conversationId).slice(0, 8)}`;
      for (const step of steps.slice(0, 8)) {
        if (step.type === "PLANNER_RESPONSE" && step.content) {
          const summarized = snippet(step.content);
          if (summarized) {
            title = `[子代理] ${summarized}`;
            break;
          }
        }
      }
    }

    const timestamps = steps
      .map((step) => step.created_at)
      .filter((value): value is Date => value instanceof Date);
    let updatedDt: Date;
    let createdDt: Date;
    if (timestamps.length > 0) {
      updatedDt = new Date(Math.max(...timestamps.map((value) => value.getTime())));
      createdDt = new Date(Math.min(...timestamps.map((value) => value.getTime())));
    } else {
      try {
        updatedDt = createdDt = new Date(fs.statSync(target).mtimeMs);
      } catch {
        updatedDt = createdDt = this._clock();
      }
    }

    const turns = this._buildTurns(steps);
    const latestUsage = ContextMonitor._latestUsageStep(steps);
    const latestTurn =
      [...turns].reverse().find((turn) => turn.kind === "turn" && turn.in_active_window) ?? null;
    return {
      id: conversationId,
      path: target,
      title,
      project_root: projectRoot,
      project_name: projectRoot ? path.basename(projectRoot) : "",
      model,
      model_tier: modelTier(model),
      steps,
      turns,
      latest_turn: latestTurn,
      latest_usage_step: latestUsage,
      total_used: latestUsage ? latestUsage.input_tokens + latestUsage.cache_read_tokens : 0,
      latest_cache_hit_rate: latestTurn ? latestTurn.cache_hit_rate : 0,
      turns_count: turns.filter((turn) => turn.kind === "turn").length,
      updated_dt: updatedDt,
      created_dt: createdDt,
    };
  }

  // -- turns -------------------------------------------------------------

  private static _latestUsageStep(steps: Dict[]): Dict | null {
    for (let index = steps.length - 1; index >= 0; index -= 1) {
      const step = steps[index];
      if (step.type === "CHECKPOINT") {
        // CHECKPOINT.input_tokens measures the pre-compaction context fed into
        // the summarizer, never the live post-compaction context window.
        return null;
      }
      if (MODEL_TURN_TYPES.has(step.type) && step.input_tokens + step.cache_read_tokens > 0) {
        return step;
      }
    }
    return null;
  }

  private _buildTurns(steps: Dict[]): Dict[] {
    let lastCheckpointPos = -1;
    steps.forEach((step, position) => {
      if (step.type === "CHECKPOINT") {
        lastCheckpointPos = position;
      }
    });

    const turns: Dict[] = [];
    let turnNumber = 0;
    let previousModelDt: Date | null = null;
    let lastUserPos = -1;
    let lastUserText = "";
    let previousModelPos = -1;

    steps.forEach((step, position) => {
      if (step.type === "USER_INPUT") {
        lastUserPos = position;
        lastUserText = snippet(step.content);
        return;
      }
      if (!USAGE_TYPES.has(step.type)) {
        return;
      }

      const created: Date | null = step.created_at;
      const isCheckpoint = step.type === "CHECKPOINT";
      let kind: string;
      let label: string;
      let number: number;
      if (isCheckpoint) {
        kind = "checkpoint";
        label = "上下文压缩检查点";
        number = turnNumber;
      } else {
        kind = "turn";
        number = turnNumber + 1;
        turnNumber = number;
        const triggered = Boolean(lastUserText) && lastUserPos > previousModelPos;
        label = triggered
          ? lastUserText
          : ContextMonitor._toolLabel(step) || snippet(step.content) || step.model || "模型调用";
      }

      const inputTokens = step.input_tokens;
      const cacheTokens = step.cache_read_tokens;
      const promptTokens = inputTokens + cacheTokens;
      let gap: number | null = null;
      if (previousModelDt !== null && created !== null) {
        gap = roundHalfEven(
          Math.max(0, (created.getTime() - previousModelDt.getTime()) / 1000),
          1,
        );
      }
      turns.push({
        step_index: step.step_index,
        turn_number: number,
        kind,
        created_at: iso(created),
        model: step.model,
        model_tier: modelTier(step.model),
        label,
        input_tokens: inputTokens,
        cache_read_tokens: cacheTokens,
        output_tokens: step.output_tokens,
        total_prompt_tokens: promptTokens,
        cache_hit_rate: rate(cacheTokens, promptTokens),
        is_cold_start: Boolean(
          kind === "turn" && number > 1 && cacheTokens === 0 && inputTokens >= 15_000,
        ),
        gap_sec: gap,
        in_active_window: position >= lastCheckpointPos,
        dt: created,
      });
      if (created !== null) {
        previousModelDt = created;
      }
      previousModelPos = position;
    });
    return turns;
  }

  private static _toolLabel(step: Dict): string {
    for (const call of step.tool_calls) {
      const name = call.name;
      const args = call.args;
      if (name === "call_mcp_tool") {
        const server = argValue(args, "ServerName", "server");
        const tool = argValue(args, "ToolName", "tool_name");
        if (server || tool) {
          return snippet(`MCP: ${[server, tool].filter(Boolean).join(".")}`, 60);
        }
      }
      if (["read_file", "read", "view_file", "open_file"].includes(name)) {
        const target = argValue(args, "Path", "path", "TargetFile", "file_path");
        if (target) {
          return snippet(`读取: ${path.basename(target)}`, 60);
        }
      }
      if (["write_file", "edit_file", "replace_file_content"].includes(name)) {
        const target = argValue(args, "Path", "path", "TargetFile", "file_path");
        if (target) {
          return snippet(`编辑: ${path.basename(target)}`, 60);
        }
      }
      if (["run_command", "bash", "shell"].includes(name)) {
        const command = argValue(args, "CommandLine", "command", "cmd");
        if (command) {
          return snippet(`运行: ${command}`, 60);
        }
      }
      if (name && !["update_focus", "update_steps", "send_message"].includes(name)) {
        return snippet(name, 60);
      }
    }
    return "";
  }

  // -- MCP tools ---------------------------------------------------------

  private _scanMcp(): Dict[] {
    const root = path.join(this.antigravityDir, "mcp");
    const rootSignature = isDir(root) ? statSignature(root) : null;
    const signature = `${root}|${rootSignature?.mtimeNs ?? 0n}`;
    if (this._mcpSig === signature) {
      return this._mcpData;
    }
    const servers: Dict[] = [];
    if (isDir(root)) {
      for (const serverName of sortedEntries(root, (entry) => isDir(path.join(root, entry)))) {
        const serverDir = path.join(root, serverName);
        const tools: Dict[] = [];
        const schemaNames = sortedEntries(
          serverDir,
          (entry) => entry.endsWith(".json") && isFile(path.join(serverDir, entry)),
        );
        for (const schemaName of schemaNames) {
          const schemaPath = path.join(serverDir, schemaName);
          let data: unknown;
          try {
            data = JSON.parse(fs.readFileSync(schemaPath, "utf8"));
          } catch {
            continue;
          }
          if (!isRecord(data)) {
            continue;
          }
          const name = text(data.name) || path.basename(schemaName, path.extname(schemaName));
          const tokens = Math.max(25, estimateTokens(pyJsonDumps(data))) + 12;
          tools.push({ name, tokens, path: schemaPath });
        }
        if (tools.length > 0) {
          servers.push({ server: serverName, tools });
        }
      }
    }
    servers.sort((left, right) => {
      if (left.tools.length !== right.tools.length) {
        return right.tools.length - left.tools.length;
      }
      return left.server < right.server ? -1 : left.server > right.server ? 1 : 0;
    });
    this._mcpSig = signature;
    this._mcpData = servers;
    return servers;
  }

  private _mcpContext(servers: Dict[], activeSteps: Dict[]): Dict {
    const [loadedNames, loadedPaths] = ContextMonitor._loadedReferences(activeSteps);
    const detailServers: Dict[] = [];
    let loadedTotal = 0;
    let deferredTotal = 0;
    let loadedCount = 0;
    let deferredCount = 0;
    let totalCount = 0;
    for (const server of servers) {
      const toolsDetail: Dict[] = [];
      let serverLoaded = 0;
      let serverLoadedTokens = 0;
      let serverDeferredTokens = 0;
      for (const tool of server.tools) {
        totalCount += 1;
        const name = tool.name;
        const schemaPath = normPath(tool.path);
        const loaded =
          loadedNames.has(name.toLowerCase()) ||
          loadedPaths.has(schemaPath) ||
          [...loadedPaths].some((loadedPath) => loadedPath.endsWith(`/${server.server}/${name}.json`));
        const tokens = tool.tokens;
        if (loaded) {
          serverLoaded += 1;
          serverLoadedTokens += tokens;
          loadedCount += 1;
          loadedTotal += tokens;
        } else {
          serverDeferredTokens += tokens;
          deferredCount += 1;
          deferredTotal += tokens;
        }
        toolsDetail.push({ name, loaded, tokens });
      }
      detailServers.push({
        server: server.server,
        total_tools: server.tools.length,
        loaded_tools: serverLoaded,
        loaded_tokens: serverLoadedTokens,
        deferred_tokens: serverDeferredTokens,
        tools: toolsDetail.slice(0, 80),
      });
    }
    return {
      total_count: totalCount,
      loaded_count: loadedCount,
      deferred_count: deferredCount,
      loaded_tokens: loadedTotal,
      deferred_tokens: deferredTotal,
      servers: detailServers,
    };
  }

  private static _loadedReferences(activeSteps: Dict[]): [Set<string>, Set<string>] {
    const names = new Set<string>();
    const paths = new Set<string>();
    for (const step of activeSteps) {
      for (const call of step.tool_calls) {
        const toolName = call.name.toLowerCase();
        const args = call.args;
        if (["call_mcp_tool", "mcp_tool", "invoke_mcp_tool"].includes(toolName)) {
          const name = argValue(args, "ToolName", "tool_name", "tool", "name");
          if (name) {
            names.add(name.toLowerCase());
          }
        }
        if (["read_file", "read", "view_file", "open_file", "read_text_file"].includes(toolName)) {
          const target = argValue(args, "Path", "path", "TargetFile", "file_path");
          if (target) {
            paths.add(normPath(target));
          }
        }
      }
    }
    return [names, paths];
  }

  // -- Skills ------------------------------------------------------------

  private _skillPaths(): Array<[string, string]> {
    const entries: Array<[string, string]> = [];
    const builtin = path.join(this.antigravityDir, "builtin", "skills");
    if (isDir(builtin)) {
      for (const name of sortedEntries(builtin, (entry) => isDir(path.join(builtin, entry)))) {
        const candidate = path.join(builtin, name, "SKILL.md");
        if (isFile(candidate)) {
          entries.push([candidate, "builtin"]);
        }
      }
    }
    if (isDir(this.pluginsDir)) {
      for (const pluginName of sortedEntries(this.pluginsDir, (entry) =>
        isDir(path.join(this.pluginsDir, entry)),
      )) {
        const skillsDir = path.join(this.pluginsDir, pluginName, "skills");
        if (!isDir(skillsDir)) {
          continue;
        }
        for (const skillName of sortedEntries(skillsDir, (entry) =>
          isDir(path.join(skillsDir, entry)),
        )) {
          const candidate = path.join(skillsDir, skillName, "SKILL.md");
          if (isFile(candidate)) {
            entries.push([candidate, "plugin"]);
          }
        }
      }
    }
    return entries;
  }

  private _scanSkills(): Dict[] {
    const entries = this._skillPaths();
    const signature = entries
      .map(([target, source]) => {
        const stat = statSignature(target);
        return `${target}\u0000${source}\u0000${stat?.mtimeNs ?? -1n}\u0000${stat?.size ?? -1}`;
      })
      .join("\u0001");
    if (this._skillsSig === signature) {
      return this._skillsData;
    }

    const skills: Dict[] = [];
    for (const [target, source] of entries) {
      let content: string;
      try {
        content = fs.readFileSync(target, "utf8");
      } catch {
        continue;
      }
      const meta = ContextMonitor._frontmatter(content);
      const name = meta.name || path.basename(path.dirname(target));
      const description = meta.description || "";
      skills.push({
        name,
        description,
        source,
        path: normPath(target),
        tokens: Math.max(1, estimateTokens(content)),
      });
    }
    this._skillsSig = signature;
    this._skillsData = skills;
    return skills;
  }

  private static _frontmatter(content: string): Record<string, string> {
    if (!content.startsWith("---")) {
      return {};
    }
    const end = content.indexOf("\n---", 3);
    if (end === -1) {
      return {};
    }
    const block = content.slice(3, end);
    const meta: Record<string, string> = {};
    let key: string | null = null;
    for (const line of block.split(/\r\n|\n|\r/)) {
      if (!line.trim()) {
        continue;
      }
      if (/^[A-Za-z0-9_-]+\s*:/.test(line)) {
        const [name, ...rest] = line.split(":");
        key = name.trim();
        meta[key] = pyStripChars(
          pyStripChars(rest.join(":").trim(), '"'),
          "'",
        );
      } else if (key && (line.startsWith(" ") || line.startsWith("\t"))) {
        const continuation = line.trim();
        if (continuation) {
          meta[key] = `${meta[key] ?? ""} ${continuation}`.trim();
        }
      }
    }
    return meta;
  }

  private _skillsContext(skills: Dict[], activeSteps: Dict[]): Dict {
    const [, loadedPaths] = ContextMonitor._loadedReferences(activeSteps);
    const items: Dict[] = [];
    let indexTokens = 0;
    let loadedTokens = 0;
    let deferredTokens = 0;
    let loadedCount = 0;
    for (const skill of skills) {
      const catalog = `- ${skill.name}: ${skill.description}`.trim();
      indexTokens += estimateTokens(catalog);
      const loaded = loadedPaths.has(skill.path);
      if (loaded) {
        loadedCount += 1;
        loadedTokens += skill.tokens;
      } else {
        deferredTokens += skill.tokens;
      }
      items.push({
        name: skill.name,
        source: skill.source,
        loaded,
        tokens: skill.tokens,
        path: skill.path,
      });
    }
    return {
      total_count: skills.length,
      loaded_count: loadedCount,
      index_tokens: indexTokens,
      loaded_tokens: loadedTokens,
      deferred_tokens: deferredTokens,
      items: items.slice(0, 300),
    };
  }

  // -- Memory / rules ----------------------------------------------------

  private _cachedFileTokens(target: string): number {
    const signature = statSignature(target);
    if (!signature) {
      return 0;
    }
    const cached = this._fileTokenCache.get(target);
    if (cached && sameSignature(cached, signature)) {
      return cached.tokens;
    }
    let content: string;
    try {
      content = fs.readFileSync(target, "utf8");
    } catch {
      return 0;
    }
    const tokens = Math.max(1, estimateTokens(content));
    this._fileTokenCache.set(target, { ...signature, tokens });
    return tokens;
  }

  private _memoryFiles(projectRoot: string | null): Dict[] {
    const entries: Array<[string, string]> = [];
    const seen = new Set<string>();
    const add = (target: string, kind: string): void => {
      const key = normPath(target);
      if (!key || seen.has(key)) {
        return;
      }
      seen.add(key);
      entries.push([target, kind]);
    };

    if (isDir(this.pluginsDir)) {
      for (const pluginName of sortedEntries(this.pluginsDir, (entry) =>
        isDir(path.join(this.pluginsDir, entry)),
      )) {
        const rulesDir = path.join(this.pluginsDir, pluginName, "rules");
        if (!isDir(rulesDir)) {
          continue;
        }
        for (const name of sortedEntries(rulesDir, (entry) => {
          const target = path.join(rulesDir, entry);
          return isFile(target) && [".md", ".mdc"].includes(path.extname(target).toLowerCase());
        })) {
          add(path.join(rulesDir, name), "rule");
        }
      }
    }

    if (projectRoot) {
      const root = expandUser(projectRoot);
      for (const name of ["AGENTS.md", "CLAUDE.md"]) {
        const candidate = path.join(root, name);
        if (isFile(candidate)) {
          add(candidate, "workspace");
        }
      }
      const rulesDir = path.join(root, ".gemini", "rules");
      if (isDir(rulesDir)) {
        for (const name of sortedEntries(rulesDir, (entry) => {
          const target = path.join(rulesDir, entry);
          return entry.endsWith(".md") && isFile(target);
        })) {
          add(path.join(rulesDir, name), "workspace");
        }
      }
    }

    const knowledge = path.join(this.antigravityDir, "knowledge");
    if (isDir(knowledge)) {
      const found: string[] = [];
      const walk = (directory: string): void => {
        let names: string[];
        try {
          names = fs.readdirSync(directory);
        } catch {
          return;
        }
        names.sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
        for (const name of names) {
          const target = path.join(directory, name);
          if (isDir(target)) {
            walk(target);
          } else if (name.endsWith(".md") && isFile(target)) {
            found.push(target);
          }
        }
      };
      walk(knowledge);
      for (const target of found.sort((left, right) => (left < right ? -1 : left > right ? 1 : 0)).slice(0, MAX_FILES)) {
        add(target, "knowledge");
      }
    }

    return entries.map(([target, kind]) => ({
      name:
        kind === "knowledge"
          ? path.relative(knowledge, target)
          : path.basename(target, path.extname(target)),
      kind,
      tokens: this._cachedFileTokens(target),
      path: normPath(target),
    }));
  }

  // -- contexts ----------------------------------------------------------

  private static _measureMessages(activeSteps: Dict[], latestCheckpoint: Dict | null): number {
    let total = 0;
    for (const step of activeSteps) {
      if (step.type === "USER_INPUT") {
        total += estimateTokens(step.content);
      } else if (step.type === "PLANNER_RESPONSE") {
        total += estimateTokens(step.content);
        total += estimateTokens(step.thinking);
        if (step.tool_calls.length > 0) {
          total += estimateTokens(pyJsonDumps(step.tool_calls));
        }
      } else if (step.type === "GENERIC" || step.type === "SYSTEM_MESSAGE") {
        total += estimateTokens(step.content);
      }
    }
    if (latestCheckpoint !== null && activeSteps.length > 0 && activeSteps[0] === latestCheckpoint) {
      const summaryTokens = Math.max(
        estimateTokens(latestCheckpoint.content),
        Math.max(0, asInt(latestCheckpoint.output_tokens)),
      );
      total += summaryTokens > 0 ? summaryTokens : 2_000;
    }
    return total;
  }

  private _emptyContext(settings: MonitorSettings): Dict {
    const limit = windowLimitFor("", asInt(settings.context_window_override));
    return {
      conversation_id: null,
      title: "",
      project_name: "",
      model: "",
      model_tier: "other",
      total_used_tokens: 0,
      window_limit: limit,
      used_pct: 0,
      autocompact_buffer_tokens: roundHalfEven(limit * AUTOCOMPACT_RATIO),
      autocompact_buffer_pct: roundHalfEven(AUTOCOMPACT_RATIO * 100, 2),
      free_space_tokens: limit,
      free_space_pct: 100,
      compaction_count: 0,
      last_compaction_at: null,
      last_activity_at: null,
      idle_sec: 0,
      buckets: [
        ["messages", "消息"],
        ["system_prompt", "系统提示"],
        ["system_tools", "系统工具"],
        ["mcp_tools", "MCP 工具"],
        ["skills", "技能"],
        ["memory_files", "规则与记忆"],
      ].map(([key, label]) => ({
        key,
        label,
        tokens: 0,
        pct: 0,
        estimated: key !== "messages",
        expandable: ["mcp_tools", "skills", "memory_files"].includes(key),
        count: 0,
      })),
      deferred: [
        { key: "mcp_tools_deferred", label: "MCP 工具 (延迟加载)", tokens: 0, count: 0 },
        { key: "skills_unloaded", label: "技能 (未加载)", tokens: 0, count: 0 },
      ],
      details: {
        mcp_tools: { total_count: 0, loaded_count: 0, servers: [] },
        skills: { total_count: 0, loaded_count: 0, items: [] },
        memory_files: { total_count: 0, items: [] },
      },
      turns: [],
      turn_summary: ContextMonitor._turnSummary([]),
    };
  }

  private _buildContext(
    conversation: Dict | null,
    settings: MonitorSettings,
    now: Date,
  ): Dict {
    if (conversation === null) {
      return this._emptyContext(settings);
    }

    const steps: Dict[] = conversation.steps;
    let latestCheckpointPos = -1;
    let latestCheckpoint: Dict | null = null;
    for (let position = 0; position < steps.length; position += 1) {
      const step = steps[position];
      if (step.type === "CHECKPOINT") {
        latestCheckpointPos = position;
        latestCheckpoint = step;
      }
    }
    const activeSteps = latestCheckpointPos >= 0 ? steps.slice(latestCheckpointPos) : steps;

    const latestUsage: Dict | null = conversation.latest_usage_step;
    let totalUsed = latestUsage
      ? latestUsage.input_tokens + latestUsage.cache_read_tokens
      : 0;
    const limit = windowLimitFor(
      conversation.model,
      asInt(settings.context_window_override),
    );
    const autocompactBuffer = roundHalfEven(limit * AUTOCOMPACT_RATIO);

    const mcp = this._mcpContext(this._scanMcp(), activeSteps);
    const skills = this._skillsContext(this._scanSkills(), activeSteps);
    const memoryItems = this._memoryFiles(conversation.project_root);
    const memoryTotal = memoryItems.reduce((sum, item) => sum + item.tokens, 0);
    const skillsTotal = skills.index_tokens + skills.loaded_tokens;
    const mcpLoaded = mcp.loaded_tokens;

    const firstModel =
      steps.find(
        (step) =>
          step.type === "PLANNER_RESPONSE" &&
          step.input_tokens + step.cache_read_tokens > 0,
      ) ?? null;
    const firstUser = steps.find((step) => step.type === "USER_INPUT") ?? null;
    let staticOverhead: number;
    if (firstModel === null) {
      staticOverhead = DEFAULT_STATIC_OVERHEAD;
    } else {
      const firstPrompt = firstModel.input_tokens + firstModel.cache_read_tokens;
      const firstUserTokens = firstUser ? estimateTokens(firstUser.content) : 0;
      const residual = firstPrompt - firstUserTokens - skillsTotal - memoryTotal - mcpLoaded;
      staticOverhead = Math.max(
        2_000,
        Math.min(residual, Math.max(2_000, Math.min(firstPrompt, 200_000))),
      );
    }
    if (totalUsed === 0 && latestCheckpoint !== null && Boolean(firstUser?.content_truncated)) {
      // Pre-compaction turn 1 can include truncated huge attachments that inflate
      // `residual`; clamp synthesized static overhead only when turn-1 input was truncated.
      staticOverhead = Math.min(staticOverhead, 25_000);
    }
    const systemPrompt = roundHalfEven(staticOverhead * 0.55);
    const systemTools = staticOverhead - systemPrompt;

    const rawMessages = ContextMonitor._measureMessages(activeSteps, latestCheckpoint);
    const bucketTokens: Dict = {
      messages: rawMessages,
      system_prompt: systemPrompt,
      system_tools: systemTools,
      mcp_tools: mcpLoaded,
      skills: skillsTotal,
      memory_files: memoryTotal,
    };
    if (totalUsed > 0) {
      const fixedKeys = ["system_prompt", "system_tools", "mcp_tools", "skills", "memory_files"];
      let fixed = fixedKeys.reduce((sum, key) => sum + bucketTokens[key], 0);
      if (fixed > totalUsed && fixed) {
        const scale = totalUsed / fixed;
        for (const key of fixedKeys) {
          bucketTokens[key] = Math.trunc(bucketTokens[key] * scale);
        }
        fixed = fixedKeys.reduce((sum, key) => sum + bucketTokens[key], 0);
      }
      bucketTokens.messages = Math.max(0, totalUsed - fixed);
    } else if (latestCheckpoint !== null) {
      totalUsed =
        bucketTokens.messages +
        bucketTokens.system_prompt +
        bucketTokens.system_tools +
        bucketTokens.mcp_tools +
        bucketTokens.skills +
        bucketTokens.memory_files;
    }

    const definitions: Array<[string, string, number, boolean, boolean]> = [
      ["messages", "消息", activeSteps.length, false, false],
      ["system_prompt", "系统提示", 0, true, false],
      ["system_tools", "系统工具", 0, true, false],
      ["mcp_tools", "MCP 工具", mcp.loaded_count, true, true],
      ["skills", "技能", skills.total_count, true, true],
      ["memory_files", "规则与记忆", memoryItems.length, true, true],
    ];
    const buckets = definitions.map(([key, label, count, estimated, expandable]) => ({
      key,
      label,
      tokens: bucketTokens[key],
      pct:
        limit > 0
          ? roundHalfEven((bucketTokens[key] / limit) * 100, 2)
          : 0,
      estimated,
      expandable,
      count,
    }));

    const deferred = [
      {
        key: "mcp_tools_deferred",
        label: "MCP 工具 (延迟加载)",
        tokens: mcp.deferred_tokens,
        count: mcp.deferred_count,
      },
      {
        key: "skills_unloaded",
        label: "技能 (未加载)",
        tokens: skills.deferred_tokens,
        count: Math.max(0, skills.total_count - skills.loaded_count),
      },
    ];

    const turns: Dict[] = conversation.turns;
    const publicTurns = turns.slice(-MAX_TURNS).map(ContextMonitor._publicTurn);
    const lastActivity: Date = conversation.updated_dt;
    const idleSec = Math.max(0, (now.getTime() - lastActivity.getTime()) / 1000);
    const freeTokens = Math.max(0, limit - totalUsed - autocompactBuffer);

    return {
      conversation_id: conversation.id,
      title: conversation.title,
      project_name: conversation.project_name,
      model: conversation.model,
      model_tier: conversation.model_tier,
      total_used_tokens: totalUsed,
      window_limit: limit,
      used_pct: limit > 0 ? roundHalfEven((totalUsed / limit) * 100, 2) : 0,
      autocompact_buffer_tokens: autocompactBuffer,
      autocompact_buffer_pct:
        limit > 0 ? roundHalfEven((autocompactBuffer / limit) * 100, 2) : 0,
      free_space_tokens: freeTokens,
      free_space_pct: limit > 0 ? roundHalfEven((freeTokens / limit) * 100, 2) : 0,
      compaction_count: steps.filter((step) => step.type === "CHECKPOINT").length,
      last_compaction_at: latestCheckpoint ? iso(latestCheckpoint.created_at) : null,
      last_activity_at: iso(lastActivity),
      idle_sec: roundHalfEven(idleSec, 1),
      buckets,
      deferred,
      details: {
        mcp_tools: {
          total_count: mcp.total_count,
          loaded_count: mcp.loaded_count,
          servers: mcp.servers,
        },
        skills: {
          total_count: skills.total_count,
          loaded_count: skills.loaded_count,
          items: skills.items,
        },
        memory_files: {
          total_count: memoryItems.length,
          items: memoryItems,
        },
      },
      turns: publicTurns,
      turn_summary: ContextMonitor._turnSummary(turns),
    };
  }

  private static _publicTurn(turn: Dict): Dict {
    return {
      step_index: turn.step_index,
      turn_number: turn.turn_number,
      kind: turn.kind,
      created_at: turn.created_at,
      model: turn.model,
      model_tier: turn.model_tier,
      label: turn.label,
      input_tokens: turn.input_tokens,
      cache_read_tokens: turn.cache_read_tokens,
      output_tokens: turn.output_tokens,
      total_prompt_tokens: turn.total_prompt_tokens,
      cache_hit_rate: turn.cache_hit_rate,
      is_cold_start: turn.is_cold_start,
      gap_sec: turn.gap_sec,
      in_active_window: turn.in_active_window,
    };
  }

  private static _turnSummary(turns: Dict[]): Dict {
    const modelTurns = turns.filter((turn) => turn.kind === "turn");
    const active = modelTurns.filter((turn) => turn.in_active_window);
    const allCold = modelTurns.filter((turn) => turn.is_cold_start);
    const latest = active.length > 0 ? active[active.length - 1] : null;
    return {
      active_turns: active.length,
      active_avg_cache_hit_rate: average(active.map((turn) => turn.cache_hit_rate)),
      active_cold_starts: active.filter((turn) => turn.is_cold_start).length,
      all_turns: modelTurns.length,
      all_avg_cache_hit_rate: average(modelTurns.map((turn) => turn.cache_hit_rate)),
      all_cold_starts: allCold.length,
      all_cold_start_tokens: allCold.reduce((sum, turn) => sum + turn.input_tokens, 0),
      latest_cache_hit_rate: latest ? latest.cache_hit_rate : 0,
      latest_is_cold_start: Boolean(latest && latest.is_cold_start),
    };
  }

  // -- alerts ------------------------------------------------------------

  private _buildAlerts(
    conversation: Dict | null,
    context: Dict,
    settings: MonitorSettings,
    now: Date,
  ): Dict[] {
    const alerts: Dict[] = [];
    if (conversation === null) {
      return alerts;
    }
    const totalUsed: number = context.total_used_tokens;
    const limit: number = context.window_limit;
    const warnTokens = asInt(settings.compact_warn_tokens, 150_000);
    const criticalLine = Math.max(warnTokens * 2, Math.trunc(limit * 0.7));

    if (totalUsed >= criticalLine || totalUsed >= 350_000) {
      alerts.push({
        id: "context_critical",
        severity: "critical",
        title: "上下文过高，强烈建议 /compact",
        detail:
          `当前上下文 ${formatCommaInt(totalUsed)} tokens，已超过严重阈值 ` +
          `(${formatCommaInt(criticalLine)})。继续长任务可能触发强制压缩或缓存失效。`,
        action_hint: "尽快执行 /compact，或拆分为子任务后继续。",
      });
    } else if (totalUsed >= warnTokens) {
      alerts.push({
        id: "context_warning",
        severity: "warning",
        title: "上下文已超过预警线，建议阶段完成后 /compact",
        detail: `当前上下文 ${formatCommaInt(totalUsed)} tokens，已超过预警线 ${formatCommaInt(
          warnTokens,
        )} tokens。`,
        action_hint: "当前阶段完成后执行 /compact，避免上下文过高影响推理质量。",
      });
    }

    const turns: Dict[] = conversation.turns;
    const latestTurn =
      [...turns].reverse().find((turn) => turn.kind === "turn" && turn.in_active_window) ?? null;
    if (latestTurn !== null && latestTurn.is_cold_start) {
      alerts.push({
        id: "cold_start_latest",
        severity: "warning",
        title: "上一轮发生缓存冷启动",
        detail: `上一轮缓存读取为 0，${formatCommaInt(
          latestTurn.input_tokens,
        )} tokens 需按新输入重新计费。`,
        action_hint: "保持连续对话节奏，避免长时间静默后继续同一会话。",
      });
    }

    let idleSec: number = context.idle_sec;
    if (latestTurn !== null && latestTurn.dt instanceof Date) {
      idleSec = Math.max(0, (this._clock().getTime() - latestTurn.dt.getTime()) / 1000);
    }
    if (totalUsed >= 100_000 && idleSec >= 240 && idleSec <= 3600) {
      const minutes = Math.trunc(idleSec / 60);
      const severity = totalUsed >= 150_000 ? "warning" : "info";
      alerts.push({
        id: "cache_ttl_risk",
        severity,
        title: `上下文较重且已静默 ${minutes} 分钟，缓存可能即将失效`,
        detail:
          `当前上下文 ${formatCommaInt(totalUsed)} tokens，距上一轮已 ${minutes} 分钟。` +
          "缓存 TTL 通常为 5~60 分钟，过期后继续会全量重算提示词。",
        action_hint: "继续前建议 /compact，或在缓存过期后重新开始任务。",
      });
    }
    return alerts;
  }

  // -- conversations list & selection -----------------------------------

  private static _projectMatches(left: string | null, right: string | null): boolean {
    if (!left || !right) {
      return false;
    }
    const leftNorm = normPath(left);
    const rightNorm = normPath(right);
    if (!leftNorm || !rightNorm) {
      return false;
    }
    return (
      leftNorm === rightNorm ||
      leftNorm.startsWith(`${rightNorm}/`) ||
      rightNorm.startsWith(`${leftNorm}/`)
    );
  }

  private _selectActive(
    conversations: Dict[],
    conversationId: string | null,
    projectRoot: string | null,
    now: Date,
  ): Dict | null {
    if (conversationId && conversationId !== "auto" && conversationId !== "__auto__") {
      const exact = conversations.find((conversation) => conversation.id === conversationId);
      if (exact) {
        return exact;
      }
    }
    let candidates = conversations.filter((conversation) => conversation.turns_count > 0);
    if (candidates.length === 0) {
      candidates = conversations;
    }
    if (candidates.length === 0) {
      return null;
    }
    if (projectRoot) {
      const matched = candidates.find(
        (conversation) =>
          ContextMonitor._projectMatches(conversation.project_root, projectRoot) &&
          (now.getTime() - conversation.updated_dt.getTime()) / 1000 <= 86_400,
      );
      // A brand-new active conversation without inferred project paths yet
      // should immediately take focus instead of leaving the panel on a stale thread.
      const newest = conversations[0];
      if (
        newest &&
        !newest.project_root &&
        (now.getTime() - newest.updated_dt.getTime()) / 1000 <= 300 &&
        (!matched || newest.updated_dt.getTime() > matched.updated_dt.getTime())
      ) {
        return newest;
      }
      if (matched) {
        return matched;
      }
    }
    return candidates[0];
  }

  private _conversationSummaries(
    conversations: Dict[],
    settings: MonitorSettings,
    activeContext?: Dict | null,
  ): Dict[] {
    return conversations.slice(0, MAX_CONVERSATIONS).map((conversation) => {
      const limit = windowLimitFor(
        conversation.model,
        asInt(settings.context_window_override),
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

  // -- job aggregation ---------------------------------------------------

  private _readJsonCached(target: string): Dict | null {
    const signature = statSignature(target);
    if (!signature) {
      this._jobMetaCache.delete(target);
      return null;
    }
    const cached = this._jobMetaCache.get(target);
    if (cached && sameSignature(cached.signature, signature)) {
      return cached.data;
    }
    let data: unknown;
    try {
      data = JSON.parse(fs.readFileSync(target, "utf8"));
    } catch {
      return null;
    }
    if (!isRecord(data)) {
      return null;
    }
    this._jobMetaCache.set(target, { signature, data });
    return data;
  }

  private _jobTelemetry(jobDir: string, meta: Dict, executor: string): Dict {
    const tele = meta.telemetry;
    if (isRecord(tele)) {
      return tele;
    }
    const stdout = meta.stdout_path || path.join(jobDir, "stdout.log");
    const target = String(stdout);
    const signature = statSignature(target);
    if (!signature) {
      return {};
    }
    const cached = this._stdoutCache.get(target);
    if (cached && sameSignature(cached.signature, signature)) {
      return cached.telemetry;
    }
    let telemetryData: Dict = {};
    try {
      const analysis = this._analyzeStdout(target, executor || null);
      telemetryData = analysis.telemetry || {};
    } catch {
      telemetryData = {};
    }
    this._stdoutCache.set(target, { signature, telemetry: telemetryData });
    return telemetryData;
  }

  private _scanJobsDir(jobsDir: string): Dict[] {
    if (!isDir(jobsDir)) {
      return [];
    }
    const jobs: Dict[] = [];
    for (const jobName of sortedEntries(jobsDir, (entry) => isDir(path.join(jobsDir, entry)))) {
      const jobDir = path.join(jobsDir, jobName);
      let metaPath = path.join(jobDir, "meta.json");
      if (!isFile(metaPath)) {
        metaPath = path.join(jobDir, "job.json");
      }
      const meta = this._readJsonCached(metaPath);
      if (!meta || Object.keys(meta).length === 0) {
        continue;
      }
      const executor = text(meta.executor) || path.basename(path.dirname(metaPath)).split("-")[0];
      const created = epoch(meta.created_at);
      const started = epoch(meta.started_at);
      const startEpoch = started !== null ? started : created;
      jobs.push({
        job_id: text(meta.job_id) || jobName,
        executor,
        model: text(meta.resolved_model) || text(meta.model) || text(meta.requested_model),
        project_root: text(meta.project_root) || null,
        project_name: text(meta.project_name),
        status: text(meta.status),
        start_epoch: startEpoch,
        telemetry: this._jobTelemetry(jobDir, meta, executor),
      });
    }
    return jobs;
  }

  private _scanJobs(): Dict[] {
    return this._scanJobsDir(path.join(this.stateDir, "jobs"));
  }

  // -- usage -------------------------------------------------------------

  private static _weeklyReset(now: Date, weekday: number, hour: number): Date {
    const candidate = new Date(now);
    candidate.setHours(hour, 0, 0, 0);
    const pythonWeekday = (now.getDay() + 6) % 7;
    const delta = (pythonWeekday - weekday + 7) % 7;
    candidate.setDate(candidate.getDate() - delta);
    if (candidate.getTime() > now.getTime()) {
      candidate.setDate(candidate.getDate() - 7);
    }
    return candidate;
  }

  private _resolveWindow(
    window: string | null | undefined,
    settings: MonitorSettings,
    conversations: Dict[],
    jobs: Dict[],
    now: Date,
  ): [UsageWindow, Date, string] {
    const key = VALID_WINDOWS.includes(window as UsageWindow)
      ? (window as UsageWindow)
      : DEFAULT_WINDOW;
    if (key === "5h") {
      return [key, new Date(now.getTime() - 5 * 3600_000), "近 5 小时"];
    }
    if (key === "today") {
      const start = new Date(now);
      start.setHours(0, 0, 0, 0);
      return [key, start, "今天"];
    }
    if (key === "7d") {
      return [key, new Date(now.getTime() - 7 * 86_400_000), "近 7 天"];
    }
    if (key === "all") {
      let earliest: Date | null = null;
      for (const conversation of conversations) {
        const candidate: Date = conversation.created_dt;
        if (earliest === null || candidate.getTime() < earliest.getTime()) {
          earliest = candidate;
        }
      }
      for (const job of jobs) {
        if (job.start_epoch === null) {
          continue;
        }
        const candidate = new Date(job.start_epoch * 1000);
        if (earliest === null || candidate.getTime() < earliest.getTime()) {
          earliest = candidate;
        }
      }
      return [key, earliest ?? now, "全部时间"];
    }

    if (settings.reset_mode === "custom") {
      const custom = parseIsoLocal(settings.custom_reset_iso);
      if (custom !== null) {
        return [key, custom, `自自定义重置起 (${formatLocalDateTime(custom)})`];
      }
    }
    const weekday = asInt(settings.weekly_reset_weekday, 4);
    const hour = asInt(settings.weekly_reset_hour, 6);
    const start = ContextMonitor._weeklyReset(now, weekday, hour);
    return [
      key,
      start,
      `自重置起 (${WEEKDAY_CN[weekday]} ${String(hour).padStart(2, "0")}:00)`,
    ];
  }

  private static _inWindow(turn: Dict, start: Date, end: Date): boolean {
    const created: Date | null = turn.dt;
    if (created === null || !(created instanceof Date)) {
      return false;
    }
    return start.getTime() <= created.getTime() && created.getTime() <= end.getTime();
  }

  private _buildUsage(
    conversations: Dict[],
    jobs: Dict[],
    start: Date,
    end: Date,
    windowKey: UsageWindow,
  ): Dict {
    let calls = 0;
    let uncached = 0;
    let cached = 0;
    let output = 0;
    let coldStartCount = 0;
    let coldStartTokens = 0;
    const byModel = new Map<string, Dict>();
    const byConversation: Dict[] = [];
    const timelineRecords: Dict[] = [];

    for (const conversation of conversations) {
      let convCalls = 0;
      let convUncached = 0;
      let convCached = 0;
      let convOutput = 0;
      let convCold = 0;
      let convLast: Date | null = null;
      for (const turn of conversation.turns) {
        if (!ContextMonitor._inWindow(turn, start, end)) {
          continue;
        }
        timelineRecords.push(turn);
        if (turn.kind === "checkpoint") {
          convCalls += 1;
          calls += 1;
          convUncached += turn.input_tokens;
          uncached += turn.input_tokens;
          convCached += turn.cache_read_tokens;
          cached += turn.cache_read_tokens;
          convOutput += turn.output_tokens;
          output += turn.output_tokens;
          if (convLast === null || turn.dt.getTime() > convLast.getTime()) {
            convLast = turn.dt;
          }
          continue;
        }
        convCalls += 1;
        calls += 1;
        convUncached += turn.input_tokens;
        uncached += turn.input_tokens;
        convCached += turn.cache_read_tokens;
        cached += turn.cache_read_tokens;
        convOutput += turn.output_tokens;
        output += turn.output_tokens;
        if (convLast === null || turn.dt.getTime() > convLast.getTime()) {
          convLast = turn.dt;
        }
        if (turn.is_cold_start) {
          coldStartCount += 1;
          coldStartTokens += turn.input_tokens;
          convCold += 1;
        }
        const modelKey = turn.model || "unknown";
        let entry = byModel.get(modelKey);
        if (!entry) {
          entry = {
            model: modelKey,
            tier: turn.model_tier,
            calls: 0,
            uncached_input_tokens: 0,
            cached_input_tokens: 0,
            output_tokens: 0,
          };
          byModel.set(modelKey, entry);
        }
        entry.calls += 1;
        entry.uncached_input_tokens += turn.input_tokens;
        entry.cached_input_tokens += turn.cache_read_tokens;
        entry.output_tokens += turn.output_tokens;
      }
      if (convCalls) {
        byConversation.push({
          conversation_id: conversation.id,
          title: conversation.title,
          project_name: conversation.project_name,
          calls: convCalls,
          uncached_input_tokens: convUncached,
          cached_input_tokens: convCached,
          output_tokens: convOutput,
          cache_hit_rate: rate(convCached, convUncached + convCached),
          cold_start_count: convCold,
          last_active_at: iso(convLast),
        });
      }
    }

    const modelRows: Dict[] = [];
    for (const entry of byModel.values()) {
      const prompt = entry.uncached_input_tokens + entry.cached_input_tokens;
      modelRows.push({
        ...entry,
        cache_hit_rate: rate(entry.cached_input_tokens, prompt),
      });
    }
    modelRows.sort((left, right) => right.uncached_input_tokens - left.uncached_input_tokens);
    byConversation.sort((left, right) => right.uncached_input_tokens - left.uncached_input_tokens);

    const totalPrompt = uncached + cached;
    const span = end.getTime() - start.getTime();
    const hourly =
      ["5h", "today", "since_reset"].includes(windowKey) && span <= 72 * 3600_000;
    const timeline = ContextMonitor._buildTimeline(timelineRecords, start, end, hourly);
    const daily = ContextMonitor._buildDailyCalendar(conversations, jobs, end);

    return {
      gemini: {
        calls,
        uncached_input_tokens: uncached,
        cached_input_tokens: cached,
        output_tokens: output,
        total_prompt_tokens: totalPrompt,
        total_tokens: totalPrompt + output,
        cache_hit_rate: rate(cached, totalPrompt),
        cold_start_count: coldStartCount,
        cold_start_tokens: coldStartTokens,
        cold_start_share: rate(coldStartTokens, uncached),
        by_model: modelRows,
        by_conversation: byConversation.slice(0, 20),
        timeline,
        daily,
      },
      executors: ContextMonitor._executorUsage(jobs, start, end),
    };
  }

  private static _buildDailyCalendar(
    conversations: Dict[],
    jobs: Dict[],
    end: Date,
    daysCount = 35,
  ): Dict[] {
    const endDay = new Date(end);
    endDay.setHours(0, 0, 0, 0);
    const startDay = new Date(endDay);
    startDay.setDate(startDay.getDate() - (daysCount - 1));
    const map = new Map<string, Dict>();
    for (let offset = 0; offset < daysCount; offset += 1) {
      const day = new Date(startDay);
      day.setDate(day.getDate() + offset);
      const key = formatLocalDateKey(day);
      map.set(key, {
        date_key: key,
        label: formatMonthDay(day),
        weekday: (day.getDay() + 6) % 7,
        uncached_input_tokens: 0,
        cached_input_tokens: 0,
        output_tokens: 0,
        cold_start_tokens: 0,
        cold_start_count: 0,
        calls: 0,
        executor_tokens: 0,
        executor_uncached_tokens: 0,
      });
    }
    for (const conversation of conversations) {
      for (const turn of conversation.turns) {
        const dt: Date | null = turn.dt;
        if (!(dt instanceof Date)) continue;
        const day = new Date(dt);
        day.setHours(0, 0, 0, 0);
        const bucket = map.get(formatLocalDateKey(day));
        if (!bucket) continue;
        bucket.calls += 1;
        bucket.uncached_input_tokens += turn.input_tokens;
        bucket.cached_input_tokens += turn.cache_read_tokens;
        bucket.output_tokens += turn.output_tokens;
        if (turn.kind === "turn" && turn.is_cold_start) {
          bucket.cold_start_count += 1;
          bucket.cold_start_tokens += turn.input_tokens;
        }
      }
    }
    for (const job of jobs) {
      if (typeof job.start_epoch !== "number" || !Number.isFinite(job.start_epoch)) continue;
      const day = new Date(job.start_epoch * 1000);
      day.setHours(0, 0, 0, 0);
      const bucket = map.get(formatLocalDateKey(day));
      if (!bucket) continue;
      const tele = isRecord(job.telemetry) ? job.telemetry : {};
      const jobIn = asInt(tele.input_tokens);
      const jobCached = asInt(tele.cached_input_tokens);
      const jobOut = asInt(tele.output_tokens);
      const jobTotal = asInt(tele.total_tokens) || jobIn + jobOut;
      bucket.executor_tokens += jobTotal;
      bucket.executor_uncached_tokens += Math.max(0, jobIn - jobCached);
    }
    return [...map.values()];
  }

  private static _buildTimeline(
    records: Dict[],
    start: Date,
    end: Date,
    hourly: boolean,
  ): Dict[] {
    const bucketOf = (created: Date): [string, string, Date] => {
      if (hourly) {
        const floored = new Date(created);
        floored.setMinutes(0, 0, 0);
        return [formatLocalIsoMinutes(floored), `${String(floored.getHours()).padStart(2, "0")}:00`, floored];
      }
      const day = new Date(created);
      day.setHours(0, 0, 0, 0);
      return [formatLocalDateKey(day), formatMonthDay(day), day];
    };

    const buckets = new Map<string, Dict>();
    for (const record of records) {
      const created: Date | null = record.dt;
      if (!(created instanceof Date)) {
        continue;
      }
      const [key, label, floored] = bucketOf(created);
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = {
          bucket_key: key,
          label,
          uncached_input_tokens: 0,
          cached_input_tokens: 0,
          output_tokens: 0,
          cold_start_tokens: 0,
          calls: 0,
          _start: floored,
        };
        buckets.set(key, bucket);
      }
      bucket.calls += 1;
      bucket.uncached_input_tokens += record.input_tokens;
      bucket.cached_input_tokens += record.cache_read_tokens;
      bucket.output_tokens += record.output_tokens;
      if (record.is_cold_start) {
        bucket.cold_start_tokens += record.input_tokens;
      }
    }

    const [, , first] = bucketOf(start);
    const [, , last] = bucketOf(end);
    const stepMs = hourly ? 3600_000 : 86_400_000;
    const expected: Array<[string, string, Date]> = [];
    let cursor = first;
    let guard = 0;
    while (cursor.getTime() <= last.getTime() && guard < 400) {
      expected.push(bucketOf(cursor));
      cursor = new Date(cursor.getTime() + stepMs);
      guard += 1;
    }

    let ordered: Dict[];
    if (guard >= 400) {
      ordered = [...buckets.values()].sort(
        (left, right) => left._start.getTime() - right._start.getTime(),
      );
    } else {
      ordered = expected.map(([key, label, floored]) => {
        return (
          buckets.get(key) ?? {
            bucket_key: key,
            label,
            uncached_input_tokens: 0,
            cached_input_tokens: 0,
            output_tokens: 0,
            cold_start_tokens: 0,
            calls: 0,
            _start: floored,
          }
        );
      });
    }
    return ordered.map((bucket) => {
      const { _start, ...publicBucket } = bucket;
      return publicBucket;
    });
  }

  private static _executorUsage(jobs: Dict[], start: Date, end: Date): Dict {
    const startEpoch = start.getTime() / 1000;
    const endEpoch = end.getTime() / 1000;
    const selected = jobs.filter((job) => {
      const value = job.start_epoch;
      return value !== null && startEpoch <= value && value <= endEpoch;
    });

    let inputTokens = 0;
    let cachedTokens = 0;
    let creationTokens = 0;
    let uncachedTokens = 0;
    let outputTokens = 0;
    let totalTokens = 0;
    let cost = 0;
    let hasCost = false;
    const byExecutor = new Map<string, Dict>();
    const byModel = new Map<string, Dict>();

    for (const job of selected) {
      const tele = isRecord(job.telemetry) ? job.telemetry : {};
      const jobInput = asInt(tele.input_tokens);
      const jobCached = asInt(tele.cached_input_tokens);
      const jobCreation = asInt(tele.cache_creation_tokens);
      const jobUncached = Math.max(0, jobInput - jobCached - jobCreation);
      const jobOutput = asInt(tele.output_tokens);
      const jobTotal = asInt(tele.total_tokens) || jobInput + jobOutput;
      inputTokens += jobInput;
      cachedTokens += jobCached;
      creationTokens += jobCreation;
      uncachedTokens += jobUncached;
      outputTokens += jobOutput;
      totalTokens += jobTotal;
      const jobCost = tele.cost_usd;
      const hasJobCost =
        typeof jobCost === "number" && Number.isFinite(jobCost);
      if (hasJobCost) {
        cost += jobCost;
        hasCost = true;
      }
      const executor = job.executor || "unknown";
      let entry = byExecutor.get(executor);
      if (!entry) {
        entry = {
          executor,
          jobs: 0,
          input_tokens: 0,
          uncached_input_tokens: 0,
          cache_creation_tokens: 0,
          total_tokens: 0,
          cached_input_tokens: 0,
          output_tokens: 0,
          cost_usd: 0,
        };
        byExecutor.set(executor, entry);
      }
      entry.jobs += 1;
      entry.input_tokens += jobInput;
      entry.uncached_input_tokens += jobUncached;
      entry.cache_creation_tokens += jobCreation;
      entry.total_tokens += jobTotal;
      entry.cached_input_tokens += jobCached;
      entry.output_tokens += jobOutput;
      if (hasJobCost) {
        entry.cost_usd += jobCost;
      }

      const modelName = text(job.model) || text(tele.model) || executor;
      const modelKey = `${executor}:${modelName}`;
      let modelEntry = byModel.get(modelKey);
      if (!modelEntry) {
        modelEntry = {
          model: modelName,
          executor,
          jobs: 0,
          input_tokens: 0,
          uncached_input_tokens: 0,
          cache_creation_tokens: 0,
          cached_input_tokens: 0,
          output_tokens: 0,
          total_tokens: 0,
          cost_usd: 0,
        };
        byModel.set(modelKey, modelEntry);
      }
      modelEntry.jobs += 1;
      modelEntry.input_tokens += jobInput;
      modelEntry.uncached_input_tokens += jobUncached;
      modelEntry.cache_creation_tokens += jobCreation;
      modelEntry.cached_input_tokens += jobCached;
      modelEntry.output_tokens += jobOutput;
      modelEntry.total_tokens += jobTotal;
      if (hasJobCost) {
        modelEntry.cost_usd += jobCost;
      }
    }

    const executors = [...byExecutor.values()].map((entry) => ({
      executor: entry.executor,
      jobs: entry.jobs,
      input_tokens: entry.input_tokens,
      uncached_input_tokens: entry.uncached_input_tokens,
      cache_creation_tokens: entry.cache_creation_tokens,
      total_tokens: entry.total_tokens,
      cached_input_tokens: entry.cached_input_tokens,
      output_tokens: entry.output_tokens,
      cache_hit_rate: rate(entry.cached_input_tokens, entry.input_tokens),
      cost_usd: roundHalfEven(entry.cost_usd, 2),
    }));
    executors.sort((left, right) => right.total_tokens - left.total_tokens);

    const executorModels = [...byModel.values()].map((entry) => ({
      model: entry.model,
      executor: entry.executor,
      jobs: entry.jobs,
      input_tokens: entry.input_tokens,
      uncached_input_tokens: entry.uncached_input_tokens,
      cache_creation_tokens: entry.cache_creation_tokens,
      cached_input_tokens: entry.cached_input_tokens,
      output_tokens: entry.output_tokens,
      total_tokens: entry.total_tokens,
      cache_hit_rate: rate(entry.cached_input_tokens, entry.input_tokens),
      cost_usd: roundHalfEven(entry.cost_usd, 2),
    }));
    executorModels.sort((left, right) => right.total_tokens - left.total_tokens);

    return {
      total_jobs: selected.length,
      offloaded_total_tokens: totalTokens,
      input_tokens: inputTokens,
      uncached_input_tokens: uncachedTokens,
      cache_creation_tokens: creationTokens,
      cached_input_tokens: cachedTokens,
      output_tokens: outputTokens,
      cache_hit_rate: rate(cachedTokens, inputTokens),
      cost_usd: hasCost ? roundHalfEven(cost, 2) : 0,
      by_executor: executors,
      by_model: executorModels,
    };
  }

  // -- public snapshot ---------------------------------------------------

  snapshot(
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
    const settings = this.loadSettings();
    const now = this._clock();
    const jobs = this._scanJobs();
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

    const conversations = this._scanConversations(jobRoots);
    const active = this._selectActive(conversations, conversationId, projectRoot, now);
    const context = this._buildContext(active, settings, now);
    const alerts = this._buildAlerts(active, context, settings, now);
    const [windowKey, windowStart, windowLabel] = this._resolveWindow(
      window,
      settings,
      conversations,
      jobs,
      now,
    );
    const usage = this._buildUsage(conversations, jobs, windowStart, now, windowKey);

    return {
      surface: SURFACE,
      generated_at: iso(now)!,
      window: windowKey,
      window_label: windowLabel,
      window_start_iso: iso(windowStart)!,
      active_conversation_id: active ? active.id : null,
      conversations: this._conversationSummaries(conversations, settings, context),
      context,
      alerts,
      usage,
      settings: { ...settings },
    } as ContextMonitorPayload;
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
    if (conversationId !== null && typeof conversationId === "object") {
      const options = conversationId;
      conversationId = options.conversationId ?? options.conversation_id ?? null;
      window = options.window ?? null;
      projectRoot = options.projectRoot ?? options.project_root ?? null;
    }
    const settings = this.loadSettings();
    const now = this._clock();
    const jobs = this._scanJobs();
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

    const conversations = this._scanConversations(jobRoots);
    const active = this._selectActive(conversations, conversationId, projectRoot, now);
    const context = this._buildContext(active, settings, now);
    const alerts = this._buildAlerts(active, context, settings, now);
    const [windowKey, windowStart, windowLabel] = this._resolveWindow(
      window,
      settings,
      conversations,
      jobs,
      now,
    );
    const usage = this._buildUsage(conversations, jobs, windowStart, now, windowKey);
    const primary = {
      surface: SURFACE,
      generated_at: iso(now)!,
      window: windowKey,
      window_label: windowLabel,
      window_start_iso: iso(windowStart)!,
      active_conversation_id: active ? active.id : null,
      conversations: this._conversationSummaries(conversations, settings, context),
      context,
      alerts,
      usage,
      settings: { ...settings },
    } as ContextMonitorPayload;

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
          if (ContextMonitor._inWindow(turn, winStart, now)) {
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
      const exec = ContextMonitor._executorUsage(jobs, winStart, now);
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
