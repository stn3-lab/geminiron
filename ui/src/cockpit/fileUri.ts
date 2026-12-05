/**
 * Native file links for Antigravity's auxiliary pane.
 *
 * `toggle-aux-pane` expects a fully encoded `file://` URI, not a bare path.
 * Relative job paths are joined against the node's effective cwd (falling back
 * to the active project root), then each segment is percent-encoded so spaces,
 * `#`, `?`, and unicode names survive the host round-trip.
 *
 * Traversal is rejected rather than silently clamped: a job must never be able
 * to turn `../../etc/passwd` into a link outside its project root.
 */

function segmentsOf(value: string): string[] {
  return value.replace(/\\/g, "/").split("/");
}

/** Collapse `.`/empty segments. Returns null when `..` escapes `baseDepth`. */
function resolveSegments(
  rawSegments: readonly string[],
  base: readonly string[] = [],
  baseDepth = base.length,
): string[] | null {
  const out = [...base];
  for (const segment of rawSegments) {
    if (!segment || segment === ".") continue;
    if (segment === "..") {
      if (out.length <= baseDepth) return null;
      out.pop();
      continue;
    }
    out.push(segment);
  }
  return out;
}

/** Encode one path segment; `encodeURIComponent` leaves `!'()*` unescaped. */
function encodeSegment(segment: string): string {
  return encodeURIComponent(segment).replace(/[!'()*]/g, (char) =>
    `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function encodeSegments(segments: readonly string[]): string {
  return segments.map(encodeSegment).join("/");
}

function posixUri(segments: readonly string[]): string {
  return `file:///${encodeSegments(segments)}`;
}

function windowsUri(drive: string, segments: readonly string[]): string {
  return `file:///${encodeSegment(drive.toUpperCase())}:/${encodeSegments(segments)}`;
}

/**
 * Normalize an existing `file:///` URI by decoding then re-encoding its path.
 * Rejects non-file schemes, non-local hosts, raw query/fragment characters,
 * encoded slash traversal, and malformed percent escapes.
 */
function normalizeFileUri(raw: string): string | null {
  if (!/^file:\/\/\//i.test(raw)) return null;
  if (/[?#]/.test(raw) || /%2f|%5c/i.test(raw)) return null;
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  if (parsed.protocol !== "file:" || (parsed.host && parsed.host !== "localhost")) {
    return null;
  }
  let decoded: string;
  try {
    decoded = decodeURIComponent(parsed.pathname);
  } catch {
    return null;
  }
  const windows = /^\/[a-zA-Z]:\//.test(decoded);
  const rawSegments = segmentsOf(windows ? decoded.slice(1) : decoded);
  const drive = windows ? rawSegments.shift()!.replace(":", "") : "";
  const resolved = resolveSegments(rawSegments);
  if (resolved === null) return null;
  return windows ? windowsUri(drive, resolved) : posixUri(resolved);
}

/** Build a safe, fully encoded `file:///` URI (or null when invalid). */
export function buildFileUri(path: string, cwd?: string | null): string | null {
  const rawPath = typeof path === "string" ? path.trim() : "";
  if (!rawPath) return null;
  if (/^file:/i.test(rawPath)) return normalizeFileUri(rawPath);
  // A non-file scheme is not a path; never pass it to toggle-aux-pane.
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(rawPath)) return null;

  const windowsDriveMatch = /^([a-zA-Z]):[\\/]/.exec(rawPath);
  const absolute = Boolean(windowsDriveMatch) || rawPath.startsWith("/") || rawPath.startsWith("\\");
  const cwdRaw = typeof cwd === "string" ? cwd.trim() : "";
  const cwdDrive = /^([a-zA-Z]):[\\/]/.exec(cwdRaw);
  const cwdAbsolute =
    Boolean(cwdDrive) || cwdRaw.startsWith("/") || cwdRaw.startsWith("\\");

  if (windowsDriveMatch) {
    const drive = windowsDriveMatch[1];
    const rest = segmentsOf(rawPath.slice(2));
    const resolved = resolveSegments(rest);
    return resolved === null ? null : windowsUri(drive, resolved);
  }

  if (absolute) {
    const resolved = resolveSegments(segmentsOf(rawPath));
    return resolved === null ? null : posixUri(resolved);
  }

  if (cwdRaw && cwdAbsolute && cwdDrive) {
    const base = resolveSegments(segmentsOf(cwdRaw.slice(2)));
    if (base === null) return null;
    const resolved = resolveSegments(segmentsOf(rawPath), base);
    return resolved === null ? null : windowsUri(cwdDrive[1], resolved);
  }

  if (cwdRaw && cwdAbsolute) {
    const base = resolveSegments(segmentsOf(cwdRaw));
    if (base === null) return null;
    const resolved = resolveSegments(segmentsOf(rawPath), base);
    return resolved === null ? null : posixUri(resolved);
  }
  if (cwdRaw) {
    const base = resolveSegments(segmentsOf(cwdRaw));
    if (base === null) return null;
    const resolved = resolveSegments(segmentsOf(rawPath), base);
    return resolved === null ? null : posixUri(resolved);
  }

  const resolved = resolveSegments(segmentsOf(rawPath));
  return resolved === null ? null : posixUri(resolved);
}

/** True for the host's "method not found" response; safe to swallow. */
export function isMethodNotFound(error: unknown): boolean {
  if (!error) return false;
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : typeof error === "object" && error !== null
          ? String((error as { message?: unknown; code?: unknown }).message ?? (error as { code?: unknown }).code ?? "")
          : "";
  return /-32601|32601|method not found|not supported|unknown method/i.test(message);
}
