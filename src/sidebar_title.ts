// Safe live status prefixes for Antigravity's left-sidebar conversation titles.
//
// The language server owns the conversation record. We only ever touch
// `annotations.title`, and every failure is silent: title decoration must never
// block, slow, or fail job dispatch/finalization.
//
// State lives in `<stateDir>/sidebar_titles.json` so a restart can still strip
// its own prefix without inventing a "custom title" the user never typed.

import * as fs from "node:fs";
import * as path from "node:path";

import { attentionForJobs } from "./cockpit_bridge";
import {
  conversationServiceUrl,
  resolveLsConnection,
  type LsConnection,
} from "./ls_hub";
import {
  listPendingCompletions,
  onPendingCompletionsChanged,
  pruneStalePendingCompletions,
} from "./pending_completions";
import { resolveSidebarTitleStatus } from "./settings";
import { atomicWriteJson, withFileLock } from "./utils";

type Dict = Record<string, any>;

export const SIDEBAR_TITLES_FILE = "sidebar_titles.json";
export const SIDEBAR_RUNNING_PREFIX = "⚡ ";
export const SIDEBAR_ATTENTION_PREFIX = "🔴 ";
export const SIDEBAR_PENDING_PREFIX = "🔔 ";
export const SIDEBAR_TITLE_RPC_TIMEOUT_MS = 2000;

/**
 * Managed status prefix: one emoji, an optional emoji presentation variation
 * selector (`U+FE0F` / `U+FE0E`), then whitespace. Antigravity and some hosts
 * can normalize `⚡` to `⚡️` (with VS16) or `⚡︎` (with VS15) on round-trip, so
 * both selector variants must strip exactly like the bare emoji.
 */
const MANAGED_PREFIX_RE = /^(?:⚡|🔴|🔔)[\uFE0E\uFE0F]?\s+/;
const ACTIVE_STATUSES = new Set([
  "running",
  "queued",
  "pending",
  "starting",
  "in_progress",
]);

export interface SidebarTitleEntry {
  prefix: string;
  had_custom_title: boolean;
  base_title: string;
  updated_at: number;
}

export interface SidebarTitlesStore {
  version: 1;
  entries: Record<string, SidebarTitleEntry>;
}

export interface SidebarTitleSyncOptions {
  env?: Record<string, string | undefined>;
  daemonDir?: string;
  now?: number;
  /** Test/advanced injection; defaults to the live LS transport. */
  fetchImpl?: typeof fetch;
  connection?: LsConnection | null;
  getConversation?: (conversationId: string) => Promise<Dict | null>;
  updateConversation?: (conversationId: string, title: string) => Promise<boolean>;
  /** Pre-fetched conversation payload (tests / callers that already read it). */
  conversation?: Dict | null;
  /** Force a prefix decision regardless of the persisted toggle (tests). */
  enabled?: boolean;
}

function isDict(value: unknown): value is Dict {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function sidebarTitlesPath(stateDir: string): string {
  return path.join(stateDir, SIDEBAR_TITLES_FILE);
}

/** Strip one or more managed status prefixes without touching the rest. */
export function stripManagedPrefix(title: string): string {
  let current = asString(title);
  while (MANAGED_PREFIX_RE.test(current)) {
    current = current.replace(MANAGED_PREFIX_RE, "");
  }
  return current;
}

export function readSidebarTitles(stateDir: string): SidebarTitlesStore {
  try {
    const parsed = JSON.parse(fs.readFileSync(sidebarTitlesPath(stateDir), "utf8"));
    if (!isDict(parsed) || !isDict(parsed.entries)) {
      return { version: 1, entries: {} };
    }
    const entries: Record<string, SidebarTitleEntry> = {};
    for (const [id, raw] of Object.entries(parsed.entries)) {
      if (!isDict(raw)) continue;
      const prefix = asString(raw.prefix);
      entries[id] = {
        prefix,
        had_custom_title: raw.had_custom_title === true,
        base_title: asString(raw.base_title),
        updated_at:
          typeof raw.updated_at === "number" && Number.isFinite(raw.updated_at)
            ? raw.updated_at
            : 0,
      };
    }
    return { version: 1, entries };
  } catch {
    return { version: 1, entries: {} };
  }
}

function writeSidebarTitles(stateDir: string, store: SidebarTitlesStore): void {
  try {
    fs.mkdirSync(stateDir, { recursive: true });
    atomicWriteJson(sidebarTitlesPath(stateDir), {
      version: 1,
      entries: store.entries,
    });
  } catch {
    // Best effort: never fail a job because the cosmetic state cannot persist.
  }
}

function persistEntry(
  stateDir: string,
  conversationId: string,
  entry: SidebarTitleEntry,
): void {
  try {
    withFileLock(sidebarTitlesPath(stateDir), () => {
      const store = readSidebarTitles(stateDir);
      store.entries[conversationId] = entry;
      writeSidebarTitles(stateDir, store);
    });
  } catch {
    // Best effort.
  }
}

/** Read job metas that originated from one conversation. */
export function conversationJobs(
  stateDir: string,
  conversationId: string,
): Dict[] {
  const id = asString(conversationId).trim();
  if (!id) return [];
  const jobsDir = path.join(stateDir, "jobs");
  let names: string[];
  try {
    names = fs.readdirSync(jobsDir);
  } catch {
    return [];
  }
  const jobs: Dict[] = [];
  for (const name of names) {
    try {
      const raw = JSON.parse(fs.readFileSync(path.join(jobsDir, name, "meta.json"), "utf8"));
      if (!isDict(raw)) continue;
      if (asString(raw.origin_conversation_id).trim() !== id) continue;
      jobs.push(raw);
    } catch {
      // A half-written meta is retried on the next transition.
    }
  }
  return jobs;
}

function isActiveJob(job: Dict): boolean {
  return ACTIVE_STATUSES.has(asString(job.status).trim().toLowerCase());
}

/**
 * Desired managed prefix for a conversation (visual priority order):
 *   ⚡  any active (running/queued) job
 *   🔴  else any unresolved attention (uses the cockpit's exact resolver)
 *   🔔  else active pending completion(s) awaiting Report/Dismiss
 *   ""  settled / no live work → restore the user's title
 *
 * Stale pending entries superseded by a newer batch are pruned first, so an
 * old completed batch can never keep the 🔔 prefix alive.
 */
export function computeDesiredSidebarPrefix(
  jobs: readonly Dict[],
  options: {
    stateDir?: string | null;
    conversationId?: string | null;
    now?: number;
  } = {},
): string {
  if (jobs.some(isActiveJob)) return SIDEBAR_RUNNING_PREFIX;
  const attention = attentionForJobs([...jobs], {
    stateDir: options.stateDir ?? null,
    conversationId: options.conversationId ?? null,
    now: options.now,
  });
  for (const value of attention.values()) {
    if (value?.active === true) return SIDEBAR_ATTENTION_PREFIX;
  }
  const stateDir = asString(options.stateDir).trim();
  const conversationId = asString(options.conversationId).trim();
  if (stateDir && conversationId) {
    try {
      pruneStalePendingCompletions(stateDir, conversationId, { jobs });
      if (listPendingCompletions(stateDir, conversationId).length > 0) {
        return SIDEBAR_PENDING_PREFIX;
      }
    } catch {
      // Title decoration is best-effort and must never block a job transition.
    }
  }
  return "";
}

export interface SidebarTitleDecision {
  /** When true the conversation is too new/empty to touch. */
  skip: boolean;
  target: string;
  changed: boolean;
  entry: SidebarTitleEntry;
}

/**
 * Pure title decision used by the sync path and unit tests.
 *
 * Safety rules:
 *  - an empty title + empty summary is a brand-new session: never write,
 *  - managed prefixes are stripped before applying (no double-prefix),
 *  - auto-summary titles are restored to `""` on settle so Antigravity keeps
 *    owning the summary, unless the user renamed the conversation meanwhile,
 *  - custom titles only ever lose the managed prefix.
 */
export function decideSidebarTitle(
  currentTitle: string,
  summary: string,
  prior: SidebarTitleEntry | null,
  desiredPrefix: string,
  nowSec: number,
): SidebarTitleDecision {
  const current = asString(currentTitle);
  const summaryText = asString(summary).trim();
  const strippedCurrent = stripManagedPrefix(current);
  const prefix =
    desiredPrefix === SIDEBAR_ATTENTION_PREFIX ||
    desiredPrefix === SIDEBAR_RUNNING_PREFIX ||
    desiredPrefix === SIDEBAR_PENDING_PREFIX
      ? desiredPrefix
      : "";

  if (!current.trim() && !summaryText) {
    return {
      skip: true,
      target: current,
      changed: false,
      entry: {
        prefix: "",
        had_custom_title: prior?.had_custom_title ?? false,
        base_title: prior?.base_title ?? "",
        updated_at: nowSec,
      },
    };
  }

  let hadCustomTitle: boolean;
  let baseTitle: string;
  if (prior) {
    hadCustomTitle = prior.had_custom_title;
    baseTitle = prior.base_title;
    // The user can rename the conversation while our managed prefix is still
    // active (or Antigravity can refresh an auto-summary). If the visible text
    // no longer matches the last title we owned, treat it as a manual rename:
    // upgrade `had_custom_title` and persist the stripped text immediately, so
    // every later dispatch/finish cycle keeps the user's words instead of
    // reverting to the original auto-summary (and never restores to "").
    if (current.trim()) {
      const priorBase = asString(prior.base_title).trim();
      if (strippedCurrent !== priorBase) {
        const summaryOnlyRename =
          !hadCustomTitle && Boolean(summaryText) && strippedCurrent === summaryText;
        if (!summaryOnlyRename) {
          hadCustomTitle = true;
          baseTitle = strippedCurrent;
        } else {
          baseTitle = summaryText;
        }
      }
    }
  } else if (!current.trim()) {
    // Originally empty annotations.title: Antigravity was showing state.summary.
    hadCustomTitle = false;
    baseTitle = summaryText;
  } else if (summaryText && strippedCurrent === summaryText) {
    // A managed prefix from a lost state file still belongs to auto-summary.
    hadCustomTitle = false;
    baseTitle = summaryText;
  } else {
    hadCustomTitle = true;
    baseTitle = strippedCurrent;
  }

  let target: string;
  if (prefix) {
    target = hadCustomTitle
      ? prefix + (strippedCurrent || baseTitle || summaryText)
      : prefix + (summaryText || strippedCurrent || baseTitle);
  } else if (hadCustomTitle) {
    // User rename: only strip our own prefix, never replace their text.
    target = strippedCurrent || baseTitle;
  } else if (strippedCurrent === baseTitle) {
    // Give the auto-summary back to Antigravity.
    target = "";
  } else {
    // The user renamed it while our prefix was active.
    target = strippedCurrent;
  }

  return {
    skip: false,
    target,
    changed: target !== current,
    entry: {
      prefix,
      had_custom_title: hadCustomTitle,
      base_title: baseTitle,
      updated_at: nowSec,
    },
  };
}

/** Extract the full annotations object so a title write preserves the rest. */
export function conversationAnnotations(payload: unknown): Dict {
  if (!isDict(payload)) return {};
  const conversation = isDict(payload.conversation) ? payload.conversation : payload;
  return isDict(conversation.annotations) ? { ...conversation.annotations } : {};
}

/** Extract `annotations.title` + `state.summary` from a Conversation payload. */
export function conversationTitleParts(payload: unknown): {
  title: string;
  summary: string;
} {
  if (!isDict(payload)) return { title: "", summary: "" };
  const conversation = isDict(payload.conversation) ? payload.conversation : payload;
  const annotations = conversationAnnotations(conversation);
  const state = isDict(conversation.state) ? conversation.state : {};
  return {
    title: asString(annotations.title),
    summary: asString(state.summary),
  };
}

function timeoutSignal(timeoutMs: number): AbortSignal | undefined {
  if (
    typeof AbortSignal !== "undefined" &&
    typeof AbortSignal.timeout === "function"
  ) {
    return AbortSignal.timeout(timeoutMs);
  }
  return undefined;
}

function connectionFor(
  options: SidebarTitleSyncOptions,
): LsConnection | null {
  if (options.connection !== undefined) return options.connection;
  return resolveLsConnection(options.env ?? process.env, options.daemonDir);
}

async function postConversation(
  method: string,
  body: unknown,
  options: SidebarTitleSyncOptions,
): Promise<{ ok: boolean; payload: unknown } | null> {
  const connection = connectionFor(options);
  if (!connection) return null;
  const fetchImpl = options.fetchImpl ?? fetch;
  if (typeof fetchImpl !== "function") return null;
  try {
    const response = await fetchImpl(
      conversationServiceUrl(connection.address, method),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Connect-Protocol-Version": "1",
          "x-antigravity-csrf-token": connection.token,
        },
        body: JSON.stringify(body),
        signal: timeoutSignal(SIDEBAR_TITLE_RPC_TIMEOUT_MS),
      },
    );
    if (!response.ok) return { ok: false, payload: null };
    const payload = await response.json().catch(() => null);
    return { ok: true, payload };
  } catch {
    return null;
  }
}

/** `ConversationService/GetConversation`; null means "LS unavailable". */
export async function fetchConversation(
  conversationId: string,
  options: SidebarTitleSyncOptions = {},
): Promise<Dict | null> {
  const id = asString(conversationId).trim();
  if (!id) return null;
  const result = await postConversation("GetConversation", { conversationId: id }, options);
  if (!result) return null;
  return isDict(result.payload) ? result.payload : null;
}

/** `ConversationService/UpdateConversation` with only `annotations.title`. */
export async function updateConversationTitle(
  conversationId: string,
  title: string,
  options: SidebarTitleSyncOptions = {},
  annotations: Dict = {},
): Promise<boolean> {
  const id = asString(conversationId).trim();
  if (!id) return false;
  // Preserve tags/pinned/starred/group metadata: only the title is ours.
  const result = await postConversation(
    "UpdateConversation",
    {
      conversationId: id,
      annotations: { ...annotations, title },
    },
    options,
  );
  return result?.ok === true;
}

async function runSync(
  stateDir: string,
  conversationId: string,
  options: SidebarTitleSyncOptions,
): Promise<void> {
  const id = asString(conversationId).trim();
  if (!id) return;
  const nowSec =
    typeof options.now === "number" && Number.isFinite(options.now)
      ? options.now
      : Date.now() / 1000;
  let enabled: boolean;
  if (options.enabled !== undefined) {
    enabled = options.enabled;
  } else {
    try {
      enabled = resolveSidebarTitleStatus(stateDir, { env: options.env ?? process.env });
    } catch {
      enabled = true;
    }
  }
  const desiredPrefix = enabled
    ? computeDesiredSidebarPrefix(conversationJobs(stateDir, id), {
        stateDir,
        conversationId: id,
        now: nowSec,
      })
    : "";

  let payload: Dict | null | undefined;
  if (options.conversation !== undefined) {
    payload = isDict(options.conversation) ? options.conversation : null;
  } else if (options.getConversation) {
    try {
      payload = await options.getConversation(id);
    } catch {
      payload = null;
    }
  } else {
    payload = await fetchConversation(id, options);
  }
  if (!isDict(payload)) return;

  const parts = conversationTitleParts(payload);
  const store = readSidebarTitles(stateDir);
  const decision = decideSidebarTitle(
    parts.title,
    parts.summary,
    store.entries[id] ?? null,
    desiredPrefix,
    nowSec,
  );
  if (decision.skip) return;

  if (decision.changed) {
    let updated = false;
    if (options.updateConversation) {
      try {
        updated = await options.updateConversation(id, decision.target);
      } catch {
        updated = false;
      }
    } else {
      updated = await updateConversationTitle(
        id,
        decision.target,
        options,
        conversationAnnotations(payload),
      );
    }
    if (!updated) return;
  }
  persistEntry(stateDir, id, decision.entry);
}

const syncQueues = new Map<string, Promise<void>>();

/**
 * Serialize title writes per conversation. Rapid dispatch → finish bursts can
 * never reorder an older title over a newer one.
 */
export function syncSidebarTitle(
  stateDir: string,
  conversationId: string,
  options: SidebarTitleSyncOptions = {},
): Promise<void> {
  const id = asString(conversationId).trim();
  if (!id) return Promise.resolve();
  const key = `${stateDir}\u0000${id}`;
  const previous = syncQueues.get(key) ?? Promise.resolve();
  const run = previous.then(
    () => runSync(stateDir, id, options),
    () => runSync(stateDir, id, options),
  );
  const tracked = run
    .catch(() => undefined)
    .finally(() => {
      if (syncQueues.get(key) === tracked) syncQueues.delete(key);
    });
  syncQueues.set(key, tracked);
  return tracked;
}

/** Fire-and-forget trigger used by job transitions. Never blocks the caller. */
export function scheduleSidebarTitleSync(
  stateDir: string,
  conversationId: string | null | undefined,
  options: SidebarTitleSyncOptions = {},
): void {
  const id = asString(conversationId).trim();
  if (!id) return;
  void syncSidebarTitle(stateDir, id, options).catch(() => undefined);
}

/**
 * Named lifecycle hook used by pending-completion transitions. Returns the
 * serialized sync promise (so tests/callers may await it) while normal
 * fire-and-forget callers can simply ignore it: `syncSidebarTitle` already
 * swallows failures.
 */
export function syncSidebarTitleForConversation(
  stateDir: string,
  conversationId: string | null | undefined,
  options: SidebarTitleSyncOptions = {},
): Promise<void> {
  const id = asString(conversationId).trim();
  if (!id) return Promise.resolve();
  return syncSidebarTitle(stateDir, id, options);
}

// Every pending-completion lifecycle transition (added / reported / dismissed
// / auto-cleared) refreshes that conversation's managed prefix. Registering
// here keeps the dependency one-way: sidebar_title -> pending_completions.
onPendingCompletionsChanged((stateDir, conversationIds) => {
  for (const id of conversationIds) {
    void syncSidebarTitleForConversation(stateDir, id);
  }
});

/**
 * Re-sync every conversation we know about: tracked state entries plus every
 * job origin. Used when the settings toggle changes (off must strip prefixes
 * immediately, on must re-apply active statuses).
 */
export async function syncAllSidebarTitles(
  stateDir: string,
  options: SidebarTitleSyncOptions = {},
): Promise<void> {
  const ids = new Set<string>(Object.keys(readSidebarTitles(stateDir).entries));
  const jobsDir = path.join(stateDir, "jobs");
  try {
    for (const name of fs.readdirSync(jobsDir)) {
      try {
        const raw = JSON.parse(fs.readFileSync(path.join(jobsDir, name, "meta.json"), "utf8"));
        const id = isDict(raw) ? asString(raw.origin_conversation_id).trim() : "";
        if (id) ids.add(id);
      } catch {
        // Ignore half-written job dirs.
      }
    }
  } catch {
    // No jobs yet; state entries are enough.
  }
  await Promise.all(
    [...ids].map((id) => syncSidebarTitle(stateDir, id, options).catch(() => undefined)),
  );
}
