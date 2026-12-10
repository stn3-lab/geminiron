/**
 * Pure process-memory side-panel binding rules.
 *
 * Each window has its own MCP server, so the backend's in-memory
 * `panel_open.seq` is the single authority for "this window's main session
 * opened the panel". These functions are side-effect free so the rule is easy
 * to test; `panelBinding.ts` applies them to the live UI state.
 */

export interface PanelOpenBinding {
  conversationId: string;
  projectRoot: string;
  seq: number;
}

export interface PanelBindingState {
  activeConversationId: string;
  seenPanelOpenSeq: number;
  latestPanelOpen: PanelOpenBinding | null;
  sessionProjectRoot: string;
  displayedConversationId: string;
  sessionGeneration: number;
}

/** Normalize a backend `panel_open` block (tolerates camelCase payloads). */
export function readPanelOpen(value: unknown): PanelOpenBinding | null {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  const rawId = record.conversation_id ?? record.conversationId;
  const rawSeq = record.seq ?? record.panel_open_seq;
  if (typeof rawId !== "string" || !rawId.trim()) return null;
  if (typeof rawSeq !== "number" || !Number.isFinite(rawSeq)) return null;
  const rawRoot = record.project_root ?? record.projectRoot;
  return {
    conversationId: rawId.trim(),
    projectRoot: typeof rawRoot === "string" ? rawRoot.trim() : "",
    seq: rawSeq,
  };
}

/** Remember the newest panel-open record seen on any poll. */
export function rememberPanelOpen(
  target: PanelBindingState,
  panelOpen: PanelOpenBinding | null,
): void {
  if (!panelOpen) return;
  const current = target.latestPanelOpen;
  if (!current || panelOpen.seq > current.seq) target.latestPanelOpen = panelOpen;
}

/**
 * Bind the panel to a newer `panel_open.seq`.
 *
 * Returns true when `activeConversationId` changed. Only a non-wake
 * `open_side_panel` in this window may advance the sequence.
 */
export function followPanelOpenIn(
  target: PanelBindingState,
  panelOpen: PanelOpenBinding | null,
): boolean {
  if (!panelOpen) return false;
  rememberPanelOpen(target, panelOpen);
  if (panelOpen.seq <= target.seenPanelOpenSeq) return false;
  const bound = target.activeConversationId.trim();
  // A background poll may only bind an unbound panel or refresh the exact
  // conversation it already shows. A different conversation's newer
  // `panel_open.seq` (another window on a shared MCP server) must never hijack
  // this panel. Explicit user picks and direct `open_side_panel` results bind
  // through `bindActiveConversationIn`, so they still switch cleanly.
  if (bound && panelOpen.conversationId !== bound) {
    return false;
  }
  // Consume the sequence only after the record was accepted. A foreign record
  // must not make a later direct open for that same conversation look stale.
  target.seenPanelOpenSeq = panelOpen.seq;
  return bindActiveConversationIn(
    target,
    panelOpen.conversationId,
    panelOpen.projectRoot,
  );
}

/** Bind the panel to one conversation (user pick or a panel-open trigger). */
export function bindActiveConversationIn(
  target: PanelBindingState,
  conversationId: string,
  projectRoot = "",
): boolean {
  const id = conversationId.trim();
  if (!id) return false;
  const root = projectRoot.trim();
  const changed =
    id !== target.activeConversationId || root !== target.sessionProjectRoot;
  target.activeConversationId = id;
  target.sessionProjectRoot = root;
  target.displayedConversationId = id;
  if (changed) target.sessionGeneration += 1;
  return changed;
}

/** Release to the unbound picker without touching the backend. */
export function clearActiveConversationIn(target: PanelBindingState): void {
  if (
    target.activeConversationId === "" &&
    target.sessionProjectRoot === "" &&
    target.displayedConversationId === ""
  ) {
    return;
  }
  target.activeConversationId = "";
  target.sessionProjectRoot = "";
  target.displayedConversationId = "";
  target.sessionGeneration += 1;
}
