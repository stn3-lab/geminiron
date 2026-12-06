// Zero-dependency stdio MCP server exposing DeepSeek Harness, Claude Code, and Codex.
//
// 1:1 port of `server/server.py`: newline-delimited JSON-RPC 2.0 over stdio,
// compact single-line responses, and snake_case wire payloads.
//
// This module is the public facade. The implementation lives in sibling
// modules so each concern stays small and testable:
//   tools.ts       tool catalog + call routing
//   resources.ts   MCP App resources and HTML loading
//   payloads.ts    response payload builders + panel binding helpers
//   transport.ts   JSON-RPC dispatch, frames, MCPServer
//   bootstrap.ts   process wiring, lifecycle, safety net

import * as path from "node:path";
import { fileURLToPath } from "node:url";

import { main } from "./bootstrap";

export { main };

export { SERVER_NAME, SERVER_VERSION } from "../shared/constants";
export { JobManager } from "../jobs/jobs";

export { DEFAULT_PROTOCOL_VERSION } from "./transport";
export { MCPServer } from "./transport";
export {
  DASHBOARD_FALLBACK_HTML,
  DASHBOARD_MIME_TYPE,
  DASHBOARD_URI,
  SIDE_PANEL_META,
  SIDE_PANEL_URI,
  loadDashboardHtml,
} from "./resources";
export { TOOL_DEFINITIONS } from "./tools";
export { metaConversationId } from "./payloads";
export {
  ensureServerStateDir,
  resolveStateDir,
  startManagedSidebarTitleReconciler,
} from "./bootstrap";

function isEntrypoint(): boolean {
  // Bundled entrypoints are always `dist/server.mjs`; tests import this module
  // from `.test-dist`, so never start the stdio loop for an importing harness.
  const base = path.basename(process.argv[1] ?? "");
  return base === "server.mjs" && fileURLToPath(import.meta.url).endsWith("server.mjs");
}

if (isEntrypoint()) {
  void main();
}
