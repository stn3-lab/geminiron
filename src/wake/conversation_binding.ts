// Per-LS `active_conversation.json` isolation.
//
// Historically the PreToolUse hook wrote one global `{conversation_id, at}`
// record. With multiple Antigravity windows every tool call clobbered the
// other window's wake-routing target. The file now keeps a scoped map while
// retaining the legacy top-level fields for old readers/hooks.
//
// Read rules are deliberately strict: once a scoped map exists, a window with
// no matching entry gets `null` rather than another window's conversation.

import * as fs from "node:fs";
import * as path from "node:path";

import { conversationBindingPath } from "../shared/constants";
import { withFileLock } from "../shared/utils";
import {
  defaultAgyDataDir,
  defaultDaemonDir,
  pidAlive,
  resolveLsIdentity,
  type LsIdentity,
} from "./ls_hub";

export interface ConversationBinding {
  conversation_id: string;
  at: number;
  scope_key?: string | null;
  project_root?: string | null;
  ls_pid?: number | null;
  ls_port?: number | null;
  /** Parent (Antigravity window) pid, an additional safe scope alias. */
  owner_ppid?: number | null;
  /** True only when this entry came from the per-LS scoped map. */
  scoped?: boolean;
}

export interface ConversationBindingDocument {
  version: number;
  conversation_id?: string;
  at?: number;
  latest?: ConversationBinding | null;
  by_scope?: Record<string, ConversationBinding>;
  by_project?: Record<string, ConversationBinding>;
  by_ppid?: Record<string, ConversationBinding>;
}

export interface ResolveBindingScopeOptions {
  env?: Record<string, string | undefined>;
  conversationId?: string | null;
  projectRoot?: string | null;
  daemonDir?: string | null;
  agyDataDir?: string | null;
  presenceDir?: string | null;
  ppid?: number;
  identity?: Partial<LsIdentity> | null;
  lockOwnerResolver?: (lockFile: string) => number | number[] | null;
  isPidAlive?: (pid: number) => boolean;
}

function isDict(value: unknown): value is Record<string, any> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function canonicalRoot(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed === "__all__") return null;
  return path.resolve(trimmed).replace(/\\/g, "/").replace(/\/+$/, "");
}

function asBinding(value: unknown): ConversationBinding | null {
  if (!isDict(value)) return null;
  const conversationId =
    typeof value.conversation_id === "string" ? value.conversation_id.trim() : "";
  if (!conversationId) return null;
  const at = Number(value.at);
  return {
    conversation_id: conversationId,
    at: Number.isFinite(at) ? at : 0,
    scope_key: typeof value.scope_key === "string" ? value.scope_key : null,
    project_root: canonicalRoot(value.project_root),
    ls_pid: Number.isInteger(value.ls_pid) ? Number(value.ls_pid) : null,
    ls_port: Number.isInteger(value.ls_port) ? Number(value.ls_port) : null,
    owner_ppid: Number.isInteger(value.owner_ppid) ? Number(value.owner_ppid) : null,
  };
}

/** Resolve the scope key for the current window/LS instance. */
export function resolveBindingScope(
  options: ResolveBindingScopeOptions = {},
): LsIdentity & { projectRoot: string | null } {
  const explicitScope =
    typeof options.identity?.scopeKey === "string" && options.identity.scopeKey.trim()
      ? options.identity.scopeKey.trim()
      : Number.isInteger(options.identity?.httpPort)
        ? `ls:${options.identity?.pid ?? "unknown"}:${options.identity?.httpPort}`
        : Number.isInteger(options.identity?.pid)
          ? `pid:${options.identity?.pid}`
          : null;
  const daemonDir =
    options.daemonDir ?? path.join(options.agyDataDir ?? defaultAgyDataDir(), "daemon");
  const projectRoot = canonicalRoot(options.projectRoot);
  if (explicitScope) {
    return {
      scopeKey: explicitScope,
      pid: options.identity?.pid ?? null,
      httpPort: options.identity?.httpPort ?? null,
      httpsPort: options.identity?.httpsPort ?? null,
      lsVersion: options.identity?.lsVersion ?? null,
      hubFile: options.identity?.hubFile ?? null,
      projectRoot,
    };
  }
  const identity = resolveLsIdentity({
    env: options.env,
    conversationId: options.conversationId,
    projectRoot,
    daemonDir,
    agyDataDir: options.agyDataDir,
    presenceDir: options.presenceDir,
    ppid: options.ppid,
    isPidAlive: options.isPidAlive,
    lockOwnerResolver: options.lockOwnerResolver,
  });
  return { ...identity, projectRoot };
}

/** Read the raw binding document, tolerating old/corrupt files. */
export function readConversationBindingDocument(
  stateDirOrPath: string,
): ConversationBindingDocument | null {
  const target = stateDirOrPath.endsWith(".json")
    ? stateDirOrPath
    : conversationBindingPath(stateDirOrPath);
  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(target, "utf8"));
  } catch {
    return null;
  }
  if (!isDict(raw)) return null;
  const byScope: Record<string, ConversationBinding> = {};
  if (isDict(raw.by_scope)) {
    for (const [key, value] of Object.entries(raw.by_scope)) {
      const entry = asBinding(value);
      if (entry && key) byScope[key] = entry;
    }
  }
  const byPpid: Record<string, ConversationBinding> = {};
  if (isDict(raw.by_ppid)) {
    for (const [key, value] of Object.entries(raw.by_ppid)) {
      const entry = asBinding(value);
      const pid = Number(key);
      if (entry && Number.isInteger(pid) && pid > 0) byPpid[String(pid)] = entry;
    }
  }
  const byProject: Record<string, ConversationBinding> = {};
  if (isDict(raw.by_project)) {
    for (const [key, value] of Object.entries(raw.by_project)) {
      const entry = asBinding(value);
      const root = canonicalRoot(key);
      if (entry && root) byProject[root] = entry;
    }
  }
  const latest =
    asBinding(raw.latest) ??
    (typeof raw.conversation_id === "string"
      ? asBinding({
          conversation_id: raw.conversation_id,
          at: raw.at,
          ...(isDict(raw.scope) ? raw.scope : {}),
        })
      : null);
  return {
    version: Number(raw.version) || 1,
    ...(typeof raw.conversation_id === "string"
      ? { conversation_id: raw.conversation_id }
      : {}),
    ...(typeof raw.at === "number" ? { at: raw.at } : {}),
    latest,
    by_scope: byScope,
    by_project: byProject,
    by_ppid: byPpid,
  };
}

export interface ReadConversationBindingOptions {
  scopeKey?: string | null;
  projectRoot?: string | null;
  /** Parent (window) pid used as a safe scope alias. */
  ownerPpid?: number | null;
  /** Legacy top-level fallback (default true only when no scoped map exists). */
  allowLegacyFallback?: boolean;
}

/**
 * Resolve this window's binding.
 *
 * A scoped map is authoritative: a missing entry is `null` (never another
 * window's conversation). Files written before scoping fall back to the legacy
 * top-level record so hooks and upgrades keep working.
 */
export function readConversationBinding(
  stateDirOrPath: string,
  options: ReadConversationBindingOptions = {},
): ConversationBinding | null {
  const document = readConversationBindingDocument(stateDirOrPath);
  if (!document) return null;
  const scoped = document.by_scope ?? {};
  const scopeKey =
    typeof options.scopeKey === "string" && options.scopeKey.trim()
      ? options.scopeKey.trim()
      : null;
  const ownerPpid = Number.isInteger(options.ownerPpid)
    ? String(options.ownerPpid)
    : "";
  const root = canonicalRoot(options.projectRoot);
  const hasScoped = Object.keys(scoped).length > 0;

  // Exact LS identity always wins. A project-wide entry can be shared by
  // several windows in the same repo and must never override this window.
  if (scopeKey && scoped[scopeKey]) {
    const entry = scoped[scopeKey];
    if (root && entry.project_root && entry.project_root !== root) {
      return null;
    }
    return {
      ...entry,
      scope_key: entry.scope_key ?? scopeKey,
      scoped: true,
    };
  }
  if (ownerPpid && document.by_ppid?.[ownerPpid]) {
    const entry = document.by_ppid[ownerPpid];
    if (root && entry.project_root && entry.project_root !== root) {
      return null;
    }
    return { ...entry, scoped: true };
  }
  // `by_project` is only safe when there is no LS identity at all (legacy or
  // a hook that runs without ANTIGRAVITY_LS_ADDRESS/ppid metadata).
  if (!scopeKey && !ownerPpid && root && document.by_project?.[root]) {
    return { ...document.by_project[root], scoped: true };
  }
  // Once any scoped entries exist, a window without a matching key must not
  // inherit another window's conversation. Only an entirely legacy file may
  // fall back to the top-level record.
  if (hasScoped) {
    return null;
  }
  return options.allowLegacyFallback === false ? null : (document.latest ?? null);
}

/**
 * Scan the scoped map for this window when its identity key is uncertain.
 * Only an exact host conversation or a parent pid that maps to exactly one
 * scope is safe; a shared project root or a single unrelated entry never is.
 */
export function inferBindingScopeKey(
  stateDirOrPath: string,
  options: {
    conversationId?: string | null;
    projectRoot?: string | null;
    ownerPpid?: number | null;
  } = {},
): string | null {
  const document = readConversationBindingDocument(stateDirOrPath);
  const scoped = document?.by_scope ?? {};
  const entries = Object.entries(scoped);
  if (entries.length === 0) return null;
  const conversationId =
    typeof options.conversationId === "string" ? options.conversationId.trim() : "";
  if (conversationId) {
    const match = entries.find(([, entry]) => entry.conversation_id === conversationId);
    if (match) return match[0];
  }
  // Never infer a scope from a shared project root: two windows in the same
  // repo would otherwise steal each other's binding. A parent pid is only
  // safe when exactly one scope claims it.
  if (Number.isInteger(options.ownerPpid)) {
    const matches = entries.filter(
      ([, entry]) => entry.owner_ppid === options.ownerPpid,
    );
    if (matches.length === 1) return matches[0][0];
  }
  return null;
}

export interface WriteConversationBindingOptions {
  conversationId: string;
  at?: number;
  scopeKey?: string | null;
  projectRoot?: string | null;
  lsPid?: number | null;
  lsPort?: number | null;
  ownerPpid?: number | null;
  /** Liveness probe for pruning stale `by_ppid` entries (unit tests). */
  isPidAlive?: (pid: number) => boolean;
}

/**
 * Atomically persist a scoped binding while keeping the legacy top-level
 * fields for older hooks/readers.
 */
export function writeConversationBinding(
  stateDirOrPath: string,
  options: WriteConversationBindingOptions,
): ConversationBinding | null {
  const conversationId =
    typeof options.conversationId === "string" ? options.conversationId.trim() : "";
  if (!conversationId) return null;
  const target = stateDirOrPath.endsWith(".json")
    ? stateDirOrPath
    : conversationBindingPath(stateDirOrPath);
  const at =
    typeof options.at === "number" && Number.isFinite(options.at)
      ? options.at
      : Math.floor(Date.now() / 1000);
  const projectRoot = canonicalRoot(options.projectRoot);
  const scopeKey =
    typeof options.scopeKey === "string" && options.scopeKey.trim()
      ? options.scopeKey.trim()
      : projectRoot
        ? `project:${projectRoot}`
        : "ls:unknown";
  const entry: ConversationBinding = {
    conversation_id: conversationId,
    at,
    scope_key: scopeKey,
    project_root: projectRoot,
    ls_pid: Number.isInteger(options.lsPid) ? Number(options.lsPid) : null,
    ls_port: Number.isInteger(options.lsPort) ? Number(options.lsPort) : null,
    owner_ppid: Number.isInteger(options.ownerPpid)
      ? Number(options.ownerPpid)
      : null,
  };
  try {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    // A cross-window lost update here silently reassigns wake routing, so the
    // whole read-modify-rename sequence runs under the shared file lock.
    return withFileLock(target, () => {
      const previous = readConversationBindingDocument(target);
      const byScope = { ...(previous?.by_scope ?? {}), [scopeKey]: entry };
      const byProject = { ...(previous?.by_project ?? {}) };
      if (projectRoot) byProject[projectRoot] = entry;
      const byPpid = { ...(previous?.by_ppid ?? {}) };
      if (entry.owner_ppid) byPpid[String(entry.owner_ppid)] = entry;
      // Prune only very old scoped entries to keep the file small.
      const cutoff = at - 7 * 24 * 3600;
      for (const [key, value] of Object.entries(byScope)) {
        if (value.at > 0 && value.at < cutoff) delete byScope[key];
      }
      // Dead-window pids and stale aliases must not survive a write: pid
      // reuse could otherwise bind a new window to an old conversation.
      const isAlive = options.isPidAlive ?? pidAlive;
      const currentPpid = entry.owner_ppid ? String(entry.owner_ppid) : null;
      for (const [key, value] of Object.entries(byPpid)) {
        if (key === currentPpid) continue;
        const pid = Number(key);
        const stale = value.at > 0 && value.at < cutoff;
        if (stale || !Number.isInteger(pid) || !isAlive(pid)) {
          delete byPpid[key];
        }
      }
      const prunedByPpid: Record<string, ConversationBinding> = {};
      for (const [key, value] of Object.entries(byPpid)
        .sort((left, right) => right[1].at - left[1].at)
        .slice(0, 32)) {
        prunedByPpid[key] = value;
      }
      const document = {
        version: 2,
        conversation_id: conversationId,
        at,
        latest: entry,
        by_scope: byScope,
        by_project: byProject,
        by_ppid: prunedByPpid,
      };
      const tmp = `${target}.${process.pid}.${Date.now()}.${Math.random()
        .toString(16)
        .slice(2)}.tmp`;
      try {
        fs.writeFileSync(tmp, `${JSON.stringify(document)}\n`, { mode: 0o600 });
        fs.renameSync(tmp, target);
        return entry;
      } finally {
        try {
          fs.rmSync(tmp, { force: true });
        } catch {
          // best effort
        }
      }
    });
  } catch {
    return null;
  }
}

/** Resolve + write in one call (used by the hook guard). */
export function recordScopedConversationBinding(
  stateDir: string,
  options: WriteConversationBindingOptions & ResolveBindingScopeOptions,
): ConversationBinding | null {
  const identity = resolveBindingScope({
    ...options,
    conversationId: options.conversationId,
  });
  return writeConversationBinding(stateDir, {
    ...options,
    scopeKey: options.scopeKey ?? identity.scopeKey,
    lsPid: options.lsPid ?? identity.pid,
    lsPort: options.lsPort ?? identity.httpPort,
    ownerPpid: options.ownerPpid ?? options.ppid ?? process.ppid,
  });
}

export { defaultDaemonDir };
