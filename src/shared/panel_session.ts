/**
 * Panel-active conversation tracking.
 *
 * `active_conversation.json` is the wake-routing binding: it is written only by
 * GeminIron MCP tool calls and is intentionally left untouched by lifecycle
 * hooks. The side panel needs a different signal — "which conversation is the
 * user actually talking in right now" — so PreInvocation/Stop hooks write this
 * separate file. Keeping the two files apart guarantees that merely sending a
 * message in a new conversation can never re-route a pending job completion.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { withFileLock } from "./utils";

type Dict = Record<string, any>;

export type PanelSessionSource = "hook" | "mcp" | "host";

/**
 * Why a tracker entry exists.
 *
 * `panel_active_session.json` is a human-activity signal for the side panel: a
 * background wake-up, a Stop hook, or a model tool call is NOT a user prompt and
 * must never steal a manually opened (`+`) panel from its owner. Entries without
 * this marker are non-prompt writes and are ignored by every selector.
 */
export type PanelSessionCause = "user_prompt";

export interface PanelActiveSession {
  conversation_id: string;
  project_root: string | null;
  updated_at: number;
  source: PanelSessionSource;
  cause?: PanelSessionCause;
  /** Exact LS scope that wrote this human-prompt entry. */
  scope_key?: string | null;
  /** Parent window pid, used only when a scope key is absent. */
  owner_ppid?: number | null;
}

export interface PanelActiveSessionState {
  latest: PanelActiveSession | null;
  by_project: Record<string, PanelActiveSession>;
}

const EMPTY_STATE: PanelActiveSessionState = { latest: null, by_project: {} };

/** How long a just-captured `open_side_panel` intent stays authoritative. */
export const PANEL_OPEN_INTENT_TTL_SEC = 15;

export function panelActiveSessionPath(stateDir: string): string {
  return path.join(stateDir, "panel_active_session.json");
}

export function panelOpenIntentPath(stateDir: string): string {
  return path.join(stateDir, "panel_open_intent.json");
}

function isDict(value: unknown): value is Dict {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeRoot(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed === "__all__") return null;
  return path.resolve(trimmed).replace(/\\/g, "/").replace(/\/+$/, "");
}

function readEntry(value: unknown): PanelActiveSession | null {
  if (!isDict(value)) return null;
  const conversationId =
    typeof value.conversation_id === "string" ? value.conversation_id.trim() : "";
  if (!conversationId) return null;
  const updatedAt = Number(value.updated_at);
  const source =
    value.source === "hook" || value.source === "mcp" || value.source === "host"
      ? value.source
      : "hook";
  // Deliberately do NOT default a missing cause to "user_prompt": writes without
  // a human-prompt cause must stay ineligible for manual-panel auto-binding.
  const cause = value.cause === "user_prompt" ? "user_prompt" : undefined;
  const scopeKey =
    typeof value.scope_key === "string" && value.scope_key.trim()
      ? value.scope_key.trim()
      : null;
  return {
    conversation_id: conversationId,
    project_root: normalizeRoot(value.project_root),
    updated_at: Number.isFinite(updatedAt) ? updatedAt : 0,
    source,
    ...(cause ? { cause } : {}),
    ...(scopeKey ? { scope_key: scopeKey } : {}),
    ...(Number.isInteger(value.owner_ppid)
      ? { owner_ppid: Number(value.owner_ppid) }
      : {}),
  };
}

/** True only for a genuine human-prompt tracker entry. */
export function isUserPromptPanelSession(
  entry: PanelActiveSession | null | undefined,
): entry is PanelActiveSession & { cause: "user_prompt" } {
  return entry?.cause === "user_prompt";
}

/** Read the tracker, tolerating a missing/corrupt file. */
export function readPanelActiveSessions(stateDir: string): PanelActiveSessionState {
  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(panelActiveSessionPath(stateDir), "utf8"));
  } catch {
    return { ...EMPTY_STATE, by_project: {} };
  }
  if (!isDict(raw)) return { ...EMPTY_STATE, by_project: {} };
  const latest = readEntry(raw.latest) ?? readEntry(raw);
  const byProject: Record<string, PanelActiveSession> = {};
  if (isDict(raw.by_project)) {
    for (const [root, value] of Object.entries(raw.by_project)) {
      const entry = readEntry(value);
      const key = normalizeRoot(root);
      if (entry && key) byProject[key] = entry;
    }
  }
  return { latest, by_project: byProject };
}

/**
 * Pick the tracker entry for a target project.
 *
 * A project-scoped entry wins. When the caller has no project (or asks for the
 * cross-project view), only the latest global entry is relevant; a global entry
 * that belongs to an entirely different project is not allowed to steal focus.
 */
export function selectPanelActiveSession(
  state: PanelActiveSessionState,
  projectRoot: string | null,
): PanelActiveSession | null {
  const target = normalizeRoot(projectRoot);
  if (target) {
    const scoped = state.by_project[target];
    if (isUserPromptPanelSession(scoped)) return scoped;
    // Match nested roots (the panel may point at a subdirectory of the repo).
    for (const [root, entry] of Object.entries(state.by_project)) {
      if (!isUserPromptPanelSession(entry)) continue;
      if (root.startsWith(`${target}/`) || target.startsWith(`${root}/`)) return entry;
    }
  }
  const latest = state.latest;
  if (!isUserPromptPanelSession(latest)) return null;
  // With no target project the latest global entry is the only signal.
  if (!target) return latest;
  // Strict isolation: an unprojected (or different-project) latest entry must
  // never hijack a project-scoped side panel. Only entries that demonstrably
  // belong to the target project are eligible.
  if (!latest.project_root) return null;
  const latestRoot = latest.project_root;
  return latestRoot === target ||
    latestRoot.startsWith(`${target}/`) ||
    target.startsWith(`${latestRoot}/`)
    ? latest
    : null;
}

/**
 * Persist a panel-active conversation. Best-effort: a failed write only means
 * the next poll may briefly keep the previous focus.
 */
export function recordPanelActiveSession(
  stateDir: string,
  options: {
    conversationId?: string | null;
    conversation_id?: string | null;
    projectRoot?: string | null;
    project_root?: string | null;
    source?: PanelSessionSource;
    /** Defaults to `user_prompt`: direct callers are explicit human writes. */
    cause?: PanelSessionCause;
    scopeKey?: string | null;
    scope_key?: string | null;
    ownerPpid?: number | null;
    owner_ppid?: number | null;
    now?: number;
  },
): PanelActiveSession | null {
  const conversationId = (
    options.conversationId ??
    options.conversation_id ??
    ""
  ).trim();
  if (!conversationId) return null;
  const projectRoot = normalizeRoot(options.projectRoot ?? options.project_root ?? null);
  const entry: PanelActiveSession = {
    conversation_id: conversationId,
    project_root: projectRoot,
    updated_at:
      typeof options.now === "number" && Number.isFinite(options.now)
        ? options.now
        : Math.floor(Date.now() / 1000),
    source: options.source ?? "hook",
    // Direct callers (hooks that already gated on a real user prompt) default
    // to the eligible cause. Background writers must pass an explicit cause.
    cause: options.cause ?? "user_prompt",
    ...(typeof (options.scopeKey ?? options.scope_key) === "string" &&
    String(options.scopeKey ?? options.scope_key).trim()
      ? { scope_key: String(options.scopeKey ?? options.scope_key).trim() }
      : {}),
    ...(Number.isInteger(options.ownerPpid ?? options.owner_ppid)
      ? { owner_ppid: Number(options.ownerPpid ?? options.owner_ppid) }
      : {}),
  };

  const current = readPanelActiveSessions(stateDir);
  const next: PanelActiveSessionState = {
    latest: entry,
    by_project: { ...current.by_project },
  };
  if (projectRoot) next.by_project[projectRoot] = entry;

  const target = panelActiveSessionPath(stateDir);
  try {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const tmp = `${target}.${process.pid}.tmp`;
    fs.writeFileSync(
      tmp,
      `${JSON.stringify({ version: 1, latest: entry, by_project: next.by_project })}\n`,
      { mode: 0o600 },
    );
    fs.renameSync(tmp, target);
    return entry;
  } catch {
    return null;
  }
}

export interface PanelOpenIntent {
  conversation_id: string;
  project_root: string | null;
  /** Best-effort batch hint captured from the open-call arguments. */
  batch_id: string | null;
  updated_at: number;
  /** Exact LS identity of the window that emitted this open intent. */
  scope_key?: string | null;
  /** Parent (Antigravity window) pid, an additional safe identity. */
  owner_ppid?: number | null;
}

/** Bound on retained intents; older entries are pruned oldest-first. */
export const PANEL_OPEN_INTENT_MAX_ENTRIES = 8;

function readOpenIntent(value: unknown): PanelOpenIntent | null {
  if (!isDict(value)) return null;
  const conversationId =
    typeof value.conversation_id === "string" ? value.conversation_id.trim() : "";
  if (!conversationId) return null;
  const updatedAt = Number(value.updated_at);
  const batchId =
    typeof value.batch_id === "string" && value.batch_id.trim()
      ? value.batch_id.trim()
      : null;
  const scopeKey =
    typeof value.scope_key === "string" && value.scope_key.trim()
      ? value.scope_key.trim()
      : null;
  return {
    conversation_id: conversationId,
    project_root: normalizeRoot(value.project_root),
    batch_id: batchId,
    updated_at: Number.isFinite(updatedAt) ? updatedAt : 0,
    ...(scopeKey ? { scope_key: scopeKey } : {}),
    ...(Number.isInteger(value.owner_ppid)
      ? { owner_ppid: Number(value.owner_ppid) }
      : {}),
  };
}

/**
 * Read every retained intent, tolerating a missing, corrupt, or older-format file.
 *
 * The file holds either one intent object or an array of them; accepting both
 * shapes lets an in-flight upgrade keep binding its pending open.
 */
function readOpenIntentEntries(stateDir: string): PanelOpenIntent[] {
  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(panelOpenIntentPath(stateDir), "utf8"));
  } catch {
    return [];
  }
  if (Array.isArray(raw)) {
    return raw
      .map(readOpenIntent)
      .filter((entry): entry is PanelOpenIntent => entry !== null);
  }
  if (isDict(raw) && Array.isArray(raw.intents)) {
    return raw.intents
      .map(readOpenIntent)
      .filter((entry): entry is PanelOpenIntent => entry !== null);
  }
  const legacy = readOpenIntent(raw);
  return legacy ? [legacy] : [];
}

function writeOpenIntentEntries(
  stateDir: string,
  entries: readonly PanelOpenIntent[],
): void {
  const target = panelOpenIntentPath(stateDir);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const tmp = `${target}.${process.pid}.tmp`;
  fs.writeFileSync(
    tmp,
    `${JSON.stringify({
      version: 2,
      intents: entries.map((entry) => ({
        conversation_id: entry.conversation_id,
        project_root: entry.project_root,
        batch_id: entry.batch_id,
        updated_at: entry.updated_at,
        ...(entry.scope_key ? { scope_key: entry.scope_key } : {}),
        ...(Number.isInteger(entry.owner_ppid)
          ? { owner_ppid: entry.owner_ppid }
          : {}),
      })),
    })}\n`,
    { mode: 0o600 },
  );
  fs.renameSync(tmp, target);
}

/** Drop expired intents and cap the queue at the most recent N entries. */
function pruneOpenIntentEntries(
  entries: readonly PanelOpenIntent[],
  now: number,
  ttlSec: number,
): PanelOpenIntent[] {
  const ttl = Math.max(0, ttlSec);
  const fresh = entries.filter(
    (entry) => entry.updated_at > 0 && now - entry.updated_at <= ttl,
  );
  fresh.sort((left, right) => right.updated_at - left.updated_at);
  return fresh.slice(0, PANEL_OPEN_INTENT_MAX_ENTRIES);
}

/** Same-project match, tolerating nested roots in either direction. */
function projectMatches(intentRoot: string | null, targetRoot: string | null): boolean {
  if (!targetRoot || !intentRoot) return true;
  return (
    intentRoot === targetRoot ||
    intentRoot.startsWith(`${targetRoot}/`) ||
    targetRoot.startsWith(`${intentRoot}/`)
  );
}

/**
 * Record the conversation that is about to call `open_side_panel` /
 * `open_dashboard`.
 *
 * Antigravity does not attach `_meta.cascadeId` to MCP calls originating from
 * aux panes, and passive tab clicks emit no event at all. The PreToolUse hook
 * *does* see the exact conversation milliseconds before the tool runs, so this
 * short-lived intent is the only reliable way to bind a model-initiated open to
 * its owning conversation. It is intentionally separate from the wake-routing
 * binding and is never written by read-only `app_*` polls.
 *
 * Intents are a small bounded queue, not one global last-writer-wins slot:
 * two projects opening panels within the TTL must both be bindable.
 */
export function recordPanelOpenIntent(
  stateDir: string,
  options: {
    conversationId?: string | null;
    conversation_id?: string | null;
    projectRoot?: string | null;
    project_root?: string | null;
    batchId?: string | null;
    batch_id?: string | null;
    now?: number;
    scopeKey?: string | null;
    scope_key?: string | null;
    ownerPpid?: number | null;
    owner_ppid?: number | null;
    /** Skip the read-modify-write lock (tests only). */
    lock?: boolean;
  },
): PanelOpenIntent | null {
  const conversationId = (
    options.conversationId ??
    options.conversation_id ??
    ""
  ).trim();
  if (!conversationId) return null;
  const now =
    typeof options.now === "number" && Number.isFinite(options.now)
      ? options.now
      : Math.floor(Date.now() / 1000);
  const batchIdRaw = options.batchId ?? options.batch_id ?? null;
  const entry: PanelOpenIntent = {
    conversation_id: conversationId,
    project_root: normalizeRoot(options.projectRoot ?? options.project_root ?? null),
    batch_id:
      typeof batchIdRaw === "string" && batchIdRaw.trim()
        ? batchIdRaw.trim()
        : null,
    updated_at: now,
    ...(typeof (options.scopeKey ?? options.scope_key) === "string" &&
    String(options.scopeKey ?? options.scope_key).trim()
      ? { scope_key: String(options.scopeKey ?? options.scope_key).trim() }
      : {}),
    ...(Number.isInteger(options.ownerPpid ?? options.owner_ppid)
      ? { owner_ppid: Number(options.ownerPpid ?? options.owner_ppid) }
      : {}),
  };
  try {
    const target = panelOpenIntentPath(stateDir);
    const write = (): void => {
      const fresh = pruneOpenIntentEntries(
        readOpenIntentEntries(stateDir),
        now,
        PANEL_OPEN_INTENT_TTL_SEC,
      );
      // One slot per owning conversation: a repeated open refreshes it rather
      // than stacking duplicates that would each need to be claimed.
      const next = fresh.filter(
        (existing) => existing.conversation_id !== entry.conversation_id,
      );
      next.unshift(entry);
      writeOpenIntentEntries(stateDir, next.slice(0, PANEL_OPEN_INTENT_MAX_ENTRIES));
    };
    if (options.lock === false) {
      write();
    } else {
      withFileLock(target, write);
    }
    return entry;
  } catch {
    return null;
  }
}

/** Read the freshest raw intent, tolerating a missing/corrupt file. */
export function readPanelOpenIntent(stateDir: string): PanelOpenIntent | null {
  return readOpenIntentEntries(stateDir).reduce<PanelOpenIntent | null>(
    (best, entry) => (!best || entry.updated_at > best.updated_at ? entry : best),
    null,
  );
}

export interface FreshPanelOpenIntentOptions {
  now?: number;
  ttlSec?: number;
  projectRoot?: string | null;
  batchId?: string | null;
  scopeKey?: string | null;
  ownerPpid?: number | null;
  /**
   * Consume the matched intent atomically (default true when a selector is
   * supplied). A claimed intent can never bind a second, unrelated open.
   */
  consume?: boolean;
}

/**
 * Read a *fresh* open intent, optionally requiring it to belong to a project
 * and/or batch.
 *
 * An intent older than `ttlSec` is stale: a later `+`-menu open must never be
 * bound to a conversation that happened to call the tool minutes ago. Matching
 * prefers an exact project+batch hit, then a project hit; an unprojected global
 * intent is the last resort. When a selector is supplied the matched intent is
 * consumed under the file lock so concurrent opens cannot steal each other's
 * binding.
 */
export function freshPanelOpenIntent(
  stateDir: string,
  options: FreshPanelOpenIntentOptions = {},
): PanelOpenIntent | null {
  const now =
    typeof options.now === "number" && Number.isFinite(options.now)
      ? options.now
      : Math.floor(Date.now() / 1000);
  const ttl = Math.max(
    0,
    typeof options.ttlSec === "number" && Number.isFinite(options.ttlSec)
      ? options.ttlSec
      : PANEL_OPEN_INTENT_TTL_SEC,
  );
  const targetRoot = normalizeRoot(options.projectRoot ?? null);
  const targetBatch =
    typeof options.batchId === "string" && options.batchId.trim()
      ? options.batchId.trim()
      : null;
  // Consuming without any selector would let an unrelated bare poll eat a
  // real open; only selector-driven claims mutate the queue.
  const consume = options.consume ?? Boolean(targetRoot || targetBatch);

  const targetScope =
    typeof options.scopeKey === "string" && options.scopeKey.trim()
      ? options.scopeKey.trim()
      : null;
  const targetPpid = Number.isInteger(options.ownerPpid)
    ? Number(options.ownerPpid)
    : null;
  const identityMatches = (
    entry: PanelOpenIntent,
    entries: readonly PanelOpenIntent[],
  ): boolean => {
    if (!targetScope && targetPpid === null) return true;
    // Scope is authoritative whenever both sides have it: a shared ppid must
    // never let a differing scope match.
    if (targetScope && entry.scope_key) {
      return entry.scope_key === targetScope;
    }
    if (targetPpid !== null && Number.isInteger(entry.owner_ppid)) {
      return entry.owner_ppid === targetPpid;
    }
    // Intents without identity stay eligible only when the queue has
    // no identity at all; otherwise they could cross-bind two windows.
    if (!entry.scope_key && !entry.owner_ppid) {
      return !entries.some((candidate) => candidate.scope_key || candidate.owner_ppid);
    }
    return false;
  };

  const select = (entries: readonly PanelOpenIntent[]): PanelOpenIntent | null => {
    const eligible = entries.filter(
      (entry) =>
        entry.updated_at > 0 &&
        now - entry.updated_at <= ttl &&
        identityMatches(entry, entries) &&
        projectMatches(entry.project_root, targetRoot),
    );
    if (eligible.length === 0) return null;
    const score = (entry: PanelOpenIntent): number => {
      if (targetBatch && entry.batch_id === targetBatch) return 2;
      if (targetBatch && entry.batch_id !== null) return -1; // wrong batch
      if (targetRoot && entry.project_root) return 1;
      return 0;
    };
    return eligible.reduce<PanelOpenIntent | null>((best, entry) => {
      const entryScore = score(entry);
      if (entryScore < 0) return best;
      if (!best) return entry;
      const bestScore = score(best);
      if (entryScore !== bestScore) return entryScore > bestScore ? entry : best;
      return entry.updated_at > best.updated_at ? entry : best;
    }, null);
  };

  try {
    if (!consume) return select(readOpenIntentEntries(stateDir));
    const target = panelOpenIntentPath(stateDir);
    let claimed: PanelOpenIntent | null = null;
    withFileLock(target, () => {
      const entries = readOpenIntentEntries(stateDir);
      claimed = select(entries);
      // Always rewrite once claimed (consume) but also drop expired entries so
      // a busy queue cannot accumulate dead weight between opens.
      const remaining = pruneOpenIntentEntries(
        entries.filter(
          (entry) =>
            !(
              claimed !== null &&
              entry.conversation_id === claimed.conversation_id &&
              entry.updated_at === claimed.updated_at &&
              entry.project_root === claimed.project_root
            ),
        ),
        now,
        ttl,
      );
      writeOpenIntentEntries(stateDir, remaining);
    });
    return claimed;
  } catch {
    return null;
  }
}

/**
 * Sentinel conversation id used to scope a manually opened panel that has no
 * owner yet. It can never collide with a real id (`normalizeConversationId`
 * rejects a leading underscore) and it matches no job, so an unbound panel
 * returns zero jobs instead of another session's work.
 */
export const UNBOUND_CONVERSATION_SENTINEL = "__unbound__";

/**
 * Every genuinely human-prompt tracker entry (deduplicated by conversation id,
 * freshest first). Background writes are dropped so no selector can ever
 * see them.
 */
export function userPromptPanelSessions(
  state: PanelActiveSessionState,
): PanelActiveSession[] {
  const byConversation = new Map<string, PanelActiveSession>();
  const candidates = [
    ...(state.latest ? [state.latest] : []),
    ...Object.values(state.by_project ?? {}),
  ];
  for (const entry of candidates) {
    if (!isUserPromptPanelSession(entry)) continue;
    const existing = byConversation.get(entry.conversation_id);
    if (!existing || entry.updated_at > existing.updated_at) {
      byConversation.set(entry.conversation_id, entry);
    }
  }
  return [...byConversation.values()].sort(
    (left, right) => right.updated_at - left.updated_at,
  );
}

/** Freshest genuine human-prompt tracker entry, ignoring non-prompt writes. */
export function panelActivity(stateDir: string): PanelActiveSession | null {
  const entries = userPromptPanelSessions(readPanelActiveSessions(stateDir));
  return entries[0] ?? null;
}

/**
 * Return the live panel session only when it became active strictly after
 * `since` (epoch seconds). This is what upgrades a manual `+` open from the
 * "waiting to bind" card to a real, pinned conversation.
 */
export function panelActivitySince(
  stateDir: string,
  since: number | null | undefined,
  options: {
    scopeKey?: string | null;
    ownerPpid?: number | null;
  } = {},
): PanelActiveSession | null {
  if (typeof since !== "number" || !Number.isFinite(since)) return null;
  const entries = userPromptPanelSessions(readPanelActiveSessions(stateDir));
  const targetScope =
    typeof options.scopeKey === "string" && options.scopeKey.trim()
      ? options.scopeKey.trim()
      : null;
  const targetPpid = Number.isInteger(options.ownerPpid)
    ? Number(options.ownerPpid)
    : null;
  const hasScoped = entries.some(
    (entry) => Boolean(entry.scope_key) || Number.isInteger(entry.owner_ppid),
  );
  const matches = (entry: PanelActiveSession): boolean => {
    if (!targetScope && targetPpid === null) return true;
    // Scope is authoritative whenever both sides have it. A shared parent pid
    // must never override a differing LS scope.
    if (targetScope && entry.scope_key) {
      return entry.scope_key === targetScope;
    }
    if (targetPpid !== null && Number.isInteger(entry.owner_ppid)) {
      return entry.owner_ppid === targetPpid;
    }
    // Entries without identity are only eligible before any scoped
    // writer exists; otherwise they could bind a different window.
    return !hasScoped;
  };
  const candidate = entries.find(
    (entry) => entry.updated_at > since && matches(entry),
  );
  return candidate ?? null;
}

/* ------------------------------------------------------------------ *
 * Wake-in-flight marker
 *
 * A completion wake-up injected by `sendWake` eventually fires a
 * `PreInvocation` hook in the TARGET conversation. That hook looks exactly like
 * a human typing a prompt, so before the fix it moved the panel tracker and
 * hijacked a manually opened (`+`) panel that belonged to another session.
 *
 * The notifier therefore records a short-lived token *before* delivery. The
 * PreInvocation hook consumes that token atomically and skips the tracker write
 * for this wake-up only. A failed delivery removes the token so the guard state
 * never leaks into a later genuine prompt.
 * ------------------------------------------------------------------ */

/** A pending wake token expires quickly; a real PreInvocation follows within seconds. */
export const WAKE_INFLIGHT_TTL_SEC = 30;
/** Per-conversation FIFO bound so a crash/retry loop cannot grow the file forever. */
export const WAKE_INFLIGHT_MAX_ENTRIES = 16;
/** Global bound across conversations. */
export const WAKE_INFLIGHT_MAX_TOTAL = 64;

export interface WakeInflightToken {
  conversation_id: string;
  token: string;
  /** Recording timestamp (epoch seconds). */
  ts: number;
  /** Absolute expiry timestamp (epoch seconds). */
  expires_at: number;
}

export function wakeInflightPath(stateDir: string): string {
  return path.join(stateDir, "wake_inflight.json");
}

function readWakeInflightEntries(stateDir: string): WakeInflightToken[] {
  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(wakeInflightPath(stateDir), "utf8"));
  } catch {
    return [];
  }
  if (!isDict(raw)) return [];
  const list = Array.isArray(raw.entries) ? raw.entries : [];
  const entries: WakeInflightToken[] = [];
  for (const value of list) {
    if (!isDict(value)) continue;
    const conversationId =
      typeof value.conversation_id === "string" ? value.conversation_id.trim() : "";
    if (!conversationId) continue;
    // `ts`/`expires_at` are the current shape; `recorded_at` is the fallback
    // single-slot field and is upgraded on the next write.
    const legacy = Number(value.recorded_at);
    const tsRaw = Number(value.ts);
    const ts = Number.isFinite(tsRaw)
      ? tsRaw
      : Number.isFinite(legacy)
        ? legacy
        : 0;
    const expiresRaw = Number(value.expires_at);
    const expiresAt = Number.isFinite(expiresRaw) ? expiresRaw : ts + WAKE_INFLIGHT_TTL_SEC;
    entries.push({
      conversation_id: conversationId,
      token: typeof value.token === "string" ? value.token : "",
      ts: Number.isFinite(ts) ? ts : 0,
      expires_at: Number.isFinite(expiresAt) ? expiresAt : 0,
    });
  }
  return entries;
}

function writeWakeInflightEntries(
  stateDir: string,
  entries: readonly WakeInflightToken[],
): void {
  const target = wakeInflightPath(stateDir);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const tmp = `${target}.${process.pid}.tmp`;
  fs.writeFileSync(
    tmp,
    `${JSON.stringify({
      version: 2,
      entries: entries.map((entry) => ({
        conversation_id: entry.conversation_id,
        token: entry.token,
        ts: entry.ts,
        expires_at: entry.expires_at,
      })),
    })}\n`,
    { mode: 0o600 },
  );
  fs.renameSync(tmp, target);
}

/** Drop expired tokens, preserving FIFO order within each conversation. */
function pruneWakeInflightEntries(
  entries: readonly WakeInflightToken[],
  now: number,
): WakeInflightToken[] {
  return entries.filter(
    (entry) => entry.ts > 0 && entry.expires_at > now,
  );
}

/**
 * Bound the queue without breaking FIFO semantics: keep the newest
 * `WAKE_INFLIGHT_MAX_ENTRIES` per conversation and at most
 * `WAKE_INFLIGHT_MAX_TOTAL` overall (oldest entries are dropped first).
 */
function capWakeInflightEntries(
  entries: readonly WakeInflightToken[],
): WakeInflightToken[] {
  const perConversation = new Map<string, number>();
  const keep = new Set<WakeInflightToken>();
  for (let index = entries.length - 1; index >= 0; index -= 1) {
    const entry = entries[index];
    if (!entry) continue;
    const count = perConversation.get(entry.conversation_id) ?? 0;
    if (count >= WAKE_INFLIGHT_MAX_ENTRIES) continue;
    perConversation.set(entry.conversation_id, count + 1);
    keep.add(entry);
  }
  const capped = entries.filter((entry) => keep.has(entry));
  return capped.length <= WAKE_INFLIGHT_MAX_TOTAL
    ? capped
    : capped.slice(capped.length - WAKE_INFLIGHT_MAX_TOTAL);
}

/**
 * Append a pending wake for `conversationId` and return its token.
 *
 * Call this BEFORE the delivery attempt. Tokens form a bounded FIFO queue per
 * conversation: overlapping wakes are preserved so each later PreInvocation can
 * consume exactly its own token. Returns `null` when the marker cannot be
 * written; the delivery must still proceed (the hook then simply behaves as
 * before).
 */
export function beginWakeInflight(
  stateDir: string,
  conversationId: string | null | undefined,
  nowSec?: number,
): string | null {
  const id = typeof conversationId === "string" ? conversationId.trim() : "";
  if (!id) return null;
  const now =
    typeof nowSec === "number" && Number.isFinite(nowSec) && nowSec > 0
      ? nowSec
      : Date.now() / 1000;
  const token = `${process.pid}-${Math.random().toString(36).slice(2, 10)}-${Math.floor(now * 1000)}`;
  try {
    withFileLock(wakeInflightPath(stateDir), () => {
      const entries = capWakeInflightEntries(
        pruneWakeInflightEntries(readWakeInflightEntries(stateDir), now),
      );
      // Append (do NOT clobber earlier pending wakes for this conversation).
      entries.push({
        conversation_id: id,
        token,
        ts: now,
        expires_at: now + WAKE_INFLIGHT_TTL_SEC,
      });
      writeWakeInflightEntries(stateDir, capWakeInflightEntries(entries));
    });
    return token;
  } catch {
    return null;
  }
}

export interface WakeClaim {
  /** True only for the single caller that now owns this conversation's wake. */
  claimed: boolean;
  token: string | null;
  reason: "claimed" | "busy" | "invalid";
}

/**
 * Atomically claim the per-conversation wake lease.
 *
 * Check-and-insert happens under the same file lock, so a manual
 * `report_pending` and an auto-return tick can never both inject a wake into
 * the same conversation. The loser aborts without sending anything.
 */
export function claimWakeInflight(
  stateDir: string,
  conversationId: string | null | undefined,
  nowSec?: number,
): WakeClaim {
  const id = typeof conversationId === "string" ? conversationId.trim() : "";
  if (!id) return { claimed: false, token: null, reason: "invalid" };
  const now =
    typeof nowSec === "number" && Number.isFinite(nowSec) && nowSec > 0
      ? nowSec
      : Date.now() / 1000;
  const token = `${process.pid}-${Math.random().toString(36).slice(2, 10)}-${Math.floor(now * 1000)}`;
  try {
    return withFileLock(wakeInflightPath(stateDir), () => {
      const fresh = pruneWakeInflightEntries(readWakeInflightEntries(stateDir), now);
      if (fresh.some((entry) => entry.conversation_id === id)) {
        // Persist the pruned view so expired tokens do not accumulate.
        writeWakeInflightEntries(stateDir, capWakeInflightEntries(fresh));
        return { claimed: false, token: null, reason: "busy" as const };
      }
      fresh.push({
        conversation_id: id,
        token,
        ts: now,
        expires_at: now + WAKE_INFLIGHT_TTL_SEC,
      });
      writeWakeInflightEntries(stateDir, capWakeInflightEntries(fresh));
      return { claimed: true, token, reason: "claimed" as const };
    });
  } catch {
    return { claimed: false, token: null, reason: "invalid" };
  }
}

/**
 * Remove one pending wake token after a failed delivery.
 *
 * A null/empty token is a strict no-op: it must never act as a wildcard delete
 * for other, still-pending wakes. When a token is supplied, only that exact
 * token is removed.
 */
export function cancelWakeInflight(
  stateDir: string,
  conversationId: string | null | undefined,
  token?: string | null,
): boolean {
  const id = typeof conversationId === "string" ? conversationId.trim() : "";
  const exact = typeof token === "string" ? token.trim() : "";
  if (!id || !exact) return false;
  try {
    let removed = false;
    withFileLock(wakeInflightPath(stateDir), () => {
      const entries = readWakeInflightEntries(stateDir);
      const remaining = entries.filter((entry) => {
        if (entry.conversation_id !== id || entry.token !== exact) return true;
        removed = true;
        return false;
      });
      if (removed) writeWakeInflightEntries(stateDir, remaining);
    });
    return removed;
  } catch {
    return false;
  }
}

/** True when this conversation already has an unexpired in-flight wake. */
export function hasWakeInflight(
  stateDir: string,
  conversationId: string | null | undefined,
  nowSec?: number,
): boolean {
  const id = typeof conversationId === "string" ? conversationId.trim() : "";
  if (!id) return false;
  const now =
    typeof nowSec === "number" && Number.isFinite(nowSec) && nowSec > 0
      ? nowSec
      : Date.now() / 1000;
  return pruneWakeInflightEntries(readWakeInflightEntries(stateDir), now).some(
    (entry) => entry.conversation_id === id,
  );
}

/**
 * Atomically consume exactly ONE fresh pending wake token for `conversationId`.
 *
 * The oldest non-expired token is popped; any later overlapping wake tokens are
 * preserved so back-to-back completions still consume one token each. Expired
 * tokens are pruned on every call. Returns true only when a token was popped.
 */
export function consumeWakeInflight(
  stateDir: string,
  conversationId: string | null | undefined,
  nowSec?: number,
): boolean {
  const id = typeof conversationId === "string" ? conversationId.trim() : "";
  if (!id) return false;
  const now =
    typeof nowSec === "number" && Number.isFinite(nowSec) && nowSec > 0
      ? nowSec
      : Date.now() / 1000;
  try {
    let consumed = false;
    withFileLock(wakeInflightPath(stateDir), () => {
      const entries = readWakeInflightEntries(stateDir);
      const fresh = pruneWakeInflightEntries(entries, now);
      const index = fresh.findIndex((entry) => entry.conversation_id === id);
      if (index >= 0) {
        consumed = true;
        fresh.splice(index, 1);
      }
      // Rewrite whenever the file existed so expired tokens are physically
      // pruned; a missing file stays missing.
      if (entries.length > 0) writeWakeInflightEntries(stateDir, fresh);
    });
    return consumed;
  } catch {
    return false;
  }
}
