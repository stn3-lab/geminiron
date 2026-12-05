/**
 * Shared conversation-id validation.
 *
 * Conversation ids arrive from three very different places: MCP tool arguments,
 * host `_meta`, and Antigravity hook payloads. They are used as object keys and
 * (for wake routing) as path components, so a value such as `../../etc/passwd`
 * or `foo/bar` must never be accepted as a conversation id.
 *
 * The contract is deliberately narrow:
 *   - a canonical UUID (the Antigravity/hook format), or
 *   - a safe identifier (`conv-1`, `session_42`, …) used by older clients/tests.
 *
 * Anything containing a path separator, traversal, whitespace, a control
 * character, or surrounding quotes is rejected. `auto` / `__auto__` are
 * selection sentinels, not ids, and are normalized to `null` by callers.
 */

export const CONVERSATION_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SAFE_CONVERSATION_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

/** True when `value` is a UUID or a conservative safe identifier. */
export function isSafeConversationId(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const id = value.trim();
  if (!id || id.length > 128) return false;
  if (id === "." || id === ".." || id.includes("..")) return false;
  if (id.includes("/") || id.includes("\\") || id.includes("\0")) return false;
  // Reject quotes, whitespace, shell metacharacters and other garbage while
  // still allowing the UUID and `conv-1` styles used across the bridge.
  return CONVERSATION_UUID_RE.test(id) || SAFE_CONVERSATION_ID_RE.test(id);
}

/**
 * Normalize an explicit/`_meta` conversation id, or return `null` when it is
 * malformed or one of the auto-follow sentinels. `null` is always the safe
 * fallback: callers then resolve the active session instead of pinning garbage.
 */
export function normalizeConversationId(value: unknown): string | null {
  if (!isSafeConversationId(value)) return null;
  const id = value.trim();
  if (id === "auto" || id === "__auto__") return null;
  return id;
}
