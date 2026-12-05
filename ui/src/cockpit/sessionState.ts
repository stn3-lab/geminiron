/**
 * Side-panel session-follow rules.
 *
 * Keeping these pure makes the subtle "never self-lock" behaviour testable:
 * an auto-followed backend conversation only changes what is displayed; it can
 * never become the pinned id that future polls send back to the server.
 */

export interface SessionFollowState {
  pinnedConversationId: string;
  displayedConversationId: string;
}

export interface SessionResponse {
  conversationId: string;
  /** True only for explicit/host-pinned responses from the backend. */
  pinned: boolean;
}

export interface SessionFollowResult extends SessionFollowState {
  /** True when the visible conversation changed and transient UI must reset. */
  changed: boolean;
}

/** Apply a backend session response without ever pinning an inferred id. */
export function applySessionResponse(
  current: SessionFollowState,
  response: SessionResponse,
): SessionFollowResult {
  const nextId = response.conversationId.trim();
  const displayedConversationId = nextId || current.displayedConversationId;
  const pinnedConversationId =
    response.pinned && nextId ? nextId : current.pinnedConversationId;
  return {
    pinnedConversationId,
    displayedConversationId,
    changed:
      displayedConversationId !== current.displayedConversationId &&
      current.displayedConversationId !== "",
  };
}

/** Only a pinned conversation may be sent back to the backend. */
export function conversationRequestId(pinnedConversationId: string): string | null {
  const id = pinnedConversationId.trim();
  return id || null;
}

/**
 * A cached cockpit snapshot is only safe to paint when the host/tool input has
 * already pinned that exact conversation. Auto-follow has no known target yet,
 * so it must wait for the first live payload.
 */
export function shouldHydrateCachedSession(
  pinnedConversationId: string,
  cachedConversationId: string | null | undefined,
): boolean {
  const pinned = pinnedConversationId.trim();
  return Boolean(pinned && cachedConversationId && cachedConversationId === pinned);
}

/** Session switcher: `null` selects auto-follow, any id pins it. */
export function selectedConversationPin(selected: string | null): string {
  return selected?.trim() ?? "";
}

export type SessionSelectionMode = "auto" | "pinned";

/**
 * The user's current session selection.
 *
 * `generation` is monotonic and advances on every explicit user/host/project
 * selection change. A request captures it (plus the expected pin) and must be
 * discarded when the live generation has moved on: a slow response for a
 * previously selected conversation must never revert the switcher.
 */
export interface SessionSelection {
  generation: number;
  /** Empty means auto-follow. */
  pinnedConversationId: string;
  /**
   * Project root that scopes this selection. Empty means unscoped/auto. A
   * project change is part of the selection identity: re-selecting the same
   * conversation in another project must invalidate in-flight responses.
   */
  projectRoot: string;
}

export interface SessionRequestToken extends SessionSelection {
  mode: SessionSelectionMode;
}

function normalizeProjectRoot(projectRoot: string | null | undefined): string {
  return typeof projectRoot === "string" ? projectRoot.trim() : "";
}

export function createSessionSelection(
  pinnedConversationId = "",
  projectRoot = "",
): SessionSelection {
  return {
    generation: 0,
    pinnedConversationId: pinnedConversationId.trim(),
    projectRoot: normalizeProjectRoot(projectRoot),
  };
}

/** Select a conversation (or auto-follow with `null`), bumping the generation. */
export function advanceSessionSelection(
  current: SessionSelection,
  selected: string | null,
  projectRoot?: string | null,
): SessionSelection {
  const pin = selectedConversationPin(selected);
  // An unspecified root keeps the current one only when the pin itself is
  // unchanged; switching to another conversation without a root clears it.
  const root =
    projectRoot === undefined
      ? pin === current.pinnedConversationId
        ? current.projectRoot
        : ""
      : normalizeProjectRoot(projectRoot);
  if (pin === current.pinnedConversationId && root === current.projectRoot) {
    return current;
  }
  return {
    generation: current.generation + 1,
    pinnedConversationId: pin,
    projectRoot: root,
  };
}

export function captureSessionRequest(selection: SessionSelection): SessionRequestToken {
  const pin = selection.pinnedConversationId.trim();
  return {
    generation: selection.generation,
    pinnedConversationId: pin,
    projectRoot: normalizeProjectRoot(selection.projectRoot),
    mode: pin ? "pinned" : "auto",
  };
}

export function isSessionRequestCurrent(
  token: SessionRequestToken,
  selection: SessionSelection,
): boolean {
  return (
    token.generation === selection.generation &&
    token.pinnedConversationId === selection.pinnedConversationId.trim() &&
    normalizeProjectRoot(token.projectRoot) === normalizeProjectRoot(selection.projectRoot)
  );
}

/**
 * Transient panel selections that belong to the *displayed* conversation and
 * must be cleared when a switch lands (including auto-follow changes).
 */
export interface TransientUiSelection {
  sideDetailOpen: boolean;
  selectedJobId: string;
  drawerOpen: boolean;
  sideTab: string;
  /** Expanded Git Graph rows. */
  expandedGraphRows?: readonly string[] | Set<string>;
  /** Hover popover id on the Star Map / Git Graph. */
  hoverPopoverId?: string | null;
  /** Transient Star Map selection. */
  starSelectionId?: string | null;
}

/** Clear every transient selection without touching the committed snapshot. */
export function resetTransientUiSelection<T extends TransientUiSelection>(state: T): T {
  const next = {
    ...state,
    sideDetailOpen: false,
    selectedJobId: "",
    drawerOpen: false,
    sideTab: "overview",
  } as T;
  if ("expandedGraphRows" in state) {
    (next as TransientUiSelection).expandedGraphRows = [];
  }
  if ("hoverPopoverId" in state) {
    (next as TransientUiSelection).hoverPopoverId = null;
  }
  if ("starSelectionId" in state) {
    (next as TransientUiSelection).starSelectionId = null;
  }
  return next;
}

export interface SessionTransitionResult extends SessionFollowResult {
  /** True when a session change reset the transient selections. */
  resetTransient: boolean;
}

/**
 * Apply a session response and clear transient UI selections when the visible
 * conversation changed (e.g. Auto-follow moving from A to B).
 */
export function applySessionResponseWithTransient<
  T extends SessionFollowState & TransientUiSelection,
>(current: T, response: SessionResponse): { state: T; result: SessionTransitionResult } {
  const result = applySessionResponse(current, response);
  const next = result.changed
    ? { ...resetTransientUiSelection(current), ...result }
    : { ...current, ...result };
  return {
    state: next as T,
    result: { ...result, resetTransient: result.changed },
  };
}

/** Host metadata may use any of these keys across MCP host versions. */
export function hostConversationIdFromContext(
  context: unknown,
  depth = 0,
): string | null {
  if (context === null || typeof context !== "object" || depth > 4) return null;
  const record = context as Record<string, unknown>;
  for (const key of [
    "conversationId",
    "conversation_id",
    "cascadeId",
    "cascade_id",
    "sessionId",
    "session_id",
  ]) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  for (const value of Object.values(record)) {
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      const nested = hostConversationIdFromContext(value, depth + 1);
      if (nested) return nested;
    }
  }
  return null;
}

/* ------------------------------------------------------------------ *
 * Unbound (`+`) manual panel: tab-visibility guard
 *
 * An unbound panel binds to whatever conversation shows human activity after
 * `unbound_since`. If the user leaves this tab hidden, chats in another
 * session, and comes back, that message is newer than the original open and
 * would otherwise hijack this panel. Advancing the clock on hidden→visible
 * makes the bind window start when the user actually returns.
 * ------------------------------------------------------------------ */

/** Unbound auto-bind polls must never run while the tab is hidden. */
export function canPollUnboundAutoBind(hidden: boolean): boolean {
  return !hidden;
}

/**
 * Reconcile the manual-panel bind clock with tab visibility.
 *
 * `null` stays `null` (not an unbound panel). On a hidden→visible return while
 * unbound, the clock advances to `nowSec`; otherwise it is left untouched.
 */
export function advanceUnboundSince(
  unboundSince: number | null,
  nowSec: number,
  options: { returnedFromHidden?: boolean } = {},
): number | null {
  if (unboundSince === null) return null;
  if (options.returnedFromHidden !== true) return unboundSince;
  const now =
    Number.isFinite(nowSec) && nowSec > 0 ? nowSec : Date.now() / 1000;
  return Math.max(unboundSince, now);
}

/** True when an unbound panel must ignore a response that landed while hidden. */
export function shouldDiscardUnboundResponse(
  hidden: boolean,
  unboundSince: number | null,
): boolean {
  return hidden && unboundSince !== null;
}

export interface UnboundVisibilityState {
  unboundSince: number | null;
  sessionGeneration: number;
}

export interface UnboundVisibilityReturnResult extends UnboundVisibilityState {
  /** True when the hidden→visible guard actually advanced the bind window. */
  advanced: boolean;
}

/**
 * Apply a hidden→visible return for an unbound manual (`+`) panel.
 *
 * Advances the bind clock AND bumps the session generation. Bumping the
 * generation makes any cockpit/dashboard request token captured before the
 * return fail `isSessionRequestCurrent()`, so a stale poll cannot bind the
 * panel using another session's activity while the tab was hidden.
 */
export function handleUnboundVisibilityReturn(
  state: UnboundVisibilityState,
  options: {
    returnedFromHidden: boolean;
    unbound: boolean;
    nowSec: number;
  },
): UnboundVisibilityReturnResult {
  if (!options.returnedFromHidden || !options.unbound) {
    return { ...state, advanced: false };
  }
  const now =
    Number.isFinite(options.nowSec) && options.nowSec > 0
      ? options.nowSec
      : Date.now() / 1000;
  return {
    unboundSince: Math.max(state.unboundSince ?? 0, now),
    sessionGeneration: state.sessionGeneration + 1,
    advanced: true,
  };
}
