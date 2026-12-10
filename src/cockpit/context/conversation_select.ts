// Conversation selection rules shared by snapshots and trajectory payloads.

import { Dict } from "./types";
import { projectMatches } from "./helpers";

/**
 * Pick the conversation the panel should focus on.
 *
 * Kept as a pure function so both the trajectory projections and the snapshot
 * API share exactly the same selection rules.
 */
export function selectActive(
  conversations: Dict[],
  conversationId: string | null,
  projectRoot: string | null,
  now: Date,
): Dict | null {
  const requestedId =
    conversationId && conversationId !== "auto" && conversationId !== "__auto__"
      ? conversationId
      : null;
  // An explicit id is authoritative, including the no-match sentinel used by
  // an unbound panel. If it does not name a real conversation, return null;
  // NEVER fall through to another conversation (that silently leaked another
  // window's newest transcript into an unbound panel).
  if (requestedId) {
    return conversations.find((conversation) => conversation.id === requestedId) ?? null;
  }
  let candidates = conversations.filter((conversation) => conversation.turns_count > 0);
  if (candidates.length === 0) {
    candidates = conversations;
  }
  if (candidates.length === 0) {
    return null;
  }
  if (projectRoot && projectRoot !== "__all__") {
    const matching = candidates.filter((conversation) =>
      projectMatches(conversation.project_root, projectRoot),
    );
    const matched = matching.find(
      (conversation) =>
        (now.getTime() - conversation.updated_dt.getTime()) / 1000 <= 86_400,
    );
    // A brand-new active conversation without inferred project paths yet
    // should immediately take focus instead of leaving the panel on a stale
    // thread - but only when it is the explicitly requested conversation, or
    // when the target project has no conversation of its own.
    const newest = conversations[0];
    const unprojectedAllowed =
      newest &&
      !newest.project_root &&
      (newest.turns_count > 0 || matching.length === 0);
    if (
      unprojectedAllowed &&
      (now.getTime() - newest.updated_dt.getTime()) / 1000 <= 300 &&
      (!matched || newest.updated_dt.getTime() > matched.updated_dt.getTime())
    ) {
      return newest;
    }
    if (matched) {
      return matched;
    }
    if (matching.length) {
      return matching[0];
    }
    return null;
  }
  return candidates[0];
}

