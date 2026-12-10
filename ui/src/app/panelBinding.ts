/**
 * Live UI state wrapper around the pure process-memory panel binding rules.
 *
 * The panel keeps no disk anchor and no auto-follow clock: it follows this
 * window's newer `panel_open.seq` while staying put for a local user pick.
 */

import { state } from "./state";
import {
  bindActiveConversationIn,
  clearActiveConversationIn,
  followPanelOpenIn,
  readPanelOpen,
  rememberPanelOpen as rememberPanelOpenIn,
  type PanelOpenBinding,
} from "./panelBindingCore";

export { readPanelOpen };
export type { PanelOpenBinding };

/** Remember the newest panel-open record seen on any poll. */
export function rememberPanelOpen(panelOpen: PanelOpenBinding | null): void {
  rememberPanelOpenIn(state, panelOpen);
}

/** Follow a newer panel-open trigger from this window. */
export function followPanelOpen(panelOpen: PanelOpenBinding | null): boolean {
  const changed = followPanelOpenIn(state, panelOpen);
  if (changed && state.sessionProjectRoot) {
    state.activeProject = {
      projectRoot: state.sessionProjectRoot,
      projectName: state.activeProject.projectName,
    };
  }
  return changed;
}

/** Bind the panel to one conversation (user pick or a panel-open trigger). */
export function bindActiveConversation(
  conversationId: string,
  projectRoot = "",
): boolean {
  const changed = bindActiveConversationIn(state, conversationId, projectRoot);
  const root = projectRoot.trim();
  if (root) {
    state.activeProject = {
      projectRoot: root,
      projectName: state.activeProject.projectName,
    };
  }
  return changed;
}

/** Release to the unbound picker without touching the backend. */
export function clearActiveConversation(): void {
  clearActiveConversationIn(state);
}
