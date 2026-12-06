/**
 * MCP tool-result payload reader shared by the Side Panel views.
 *
 * A tool result may carry the payload as `structuredContent` or as JSON text in
 * one of its content blocks; both shapes normalize to the same parsed value.
 */

export function parseMaybeJson(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

export function parseToolResult(result: unknown): unknown {
  const record =
    result !== null && typeof result === "object" ? (result as Record<string, unknown>) : {};
  const structured = parseMaybeJson(record.structuredContent);
  if (structured !== null && structured !== undefined) return structured;
  const content = Array.isArray(record.content) ? record.content : [];
  for (const entry of content) {
    if (entry && typeof entry === "object") {
      const text = (entry as Record<string, unknown>).text;
      if (typeof text === "string") {
        const parsed = parseMaybeJson(text);
        if (parsed !== null && parsed !== undefined) return parsed;
      }
    }
  }
  return result;
}
