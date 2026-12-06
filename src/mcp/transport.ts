// JSON-RPC 2.0 transport: the MCPServer request dispatcher plus stdio frames.

import { SERVER_NAME, SERVER_VERSION } from "../shared/constants";
import { ContextMonitor } from "../cockpit/context_monitor";
import { buildCockpitState } from "../cockpit/cockpit_bridge";
import { JobManager } from "../jobs/jobs";
import {
  errorMessage,
  toolCallMeta,
  type Dict,
} from "./payloads";
import {
  DASHBOARD_MIME_TYPE,
  loadDashboardHtml,
  resourceDefinitions,
  resourceSurface,
} from "./resources";
import { callTool, TOOL_DEFINITIONS } from "./tools";

export const DEFAULT_PROTOCOL_VERSION = "2024-11-05";

/** Parse one newline-delimited JSON-RPC frame. */
export function parseRequestLine(line: string): Dict {
  return JSON.parse(line);
}

/** Write one compact JSON-RPC frame and wait for stdout backpressure. */
export async function writeResponse(response: Dict): Promise<void> {
  const payload = `${JSON.stringify(response)}\n`;
  if (!process.stdout.write(payload)) {
    await new Promise<void>((resolve) => process.stdout.once("drain", resolve));
  }
}

export class MCPServer {
  readonly manager: JobManager;
  readonly monitor: ContextMonitor;

  constructor(manager: JobManager, monitor?: ContextMonitor | null) {
    this.manager = manager;
    this.monitor = monitor ?? new ContextMonitor({ stateDir: manager.stateDir });
    this.manager.setCockpitStateBuilder((options) =>
      buildCockpitState(this.manager, this.monitor, options),
    );
  }

  async handleRequest(req: Dict): Promise<Dict | null> {
    const reqId = req.id ?? null;
    const method = typeof req.method === "string" ? req.method : "";
    const params = req.params && typeof req.params === "object" ? req.params : {};

    // Notifications have no id and require no response.
    if (reqId === null || reqId === undefined) {
      return null;
    }

    try {
      if (method === "initialize") {
        const clientProto = params.protocolVersion || DEFAULT_PROTOCOL_VERSION;
        return MCPServer.ok(reqId, {
          protocolVersion: clientProto,
          capabilities: { tools: {}, resources: {} },
          serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
        });
      }
      if (method === "ping") {
        return MCPServer.ok(reqId, {});
      }
      if (method === "tools/list") {
        return MCPServer.ok(reqId, { tools: TOOL_DEFINITIONS });
      }
      if (method === "resources/list") {
        return MCPServer.ok(reqId, {
          resources: resourceDefinitions(),
        });
      }
      if (method === "resources/read") {
        const uri = params.uri;
        const surface = resourceSurface(uri);
        if (!surface) {
          return MCPServer.err(reqId, -32002, `Resource not found: ${uri}`);
        }
        return MCPServer.ok(reqId, {
          contents: [
            {
              uri,
              mimeType: DASHBOARD_MIME_TYPE,
              text: loadDashboardHtml(surface),
              _meta: { ui: { prefersBorder: false } },
            },
          ],
        });
      }
      if (method === "prompts/list") {
        return MCPServer.ok(reqId, { prompts: [] });
      }
      if (method === "tools/call") {
        const name = params.name ?? "";
        const args = params.arguments && typeof params.arguments === "object" ? params.arguments : {};
        const result = await this.callTool(name, args, toolCallMeta(req, params));
        if (
          result &&
          typeof result === "object" &&
          result._content !== null &&
          result._content !== undefined &&
          result._structured !== null &&
          result._structured !== undefined
        ) {
          return MCPServer.ok(reqId, {
            content: [{ type: "text", text: JSON.stringify(result._content, null, 2) }],
            structuredContent: result._structured,
            isError: result._isError === true,
          });
        }
        return MCPServer.ok(reqId, {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
          isError: result && typeof result === "object" && result._isError === true,
        });
      }
      return MCPServer.err(reqId, -32601, `Method not found: ${method}`);
    } catch (error) {
      if (method === "tools/call") {
        return MCPServer.ok(reqId, {
          content: [{ type: "text", text: `Tool error: ${errorMessage(error)}` }],
          isError: true,
        });
      }
      return MCPServer.err(reqId, -32000, errorMessage(error));
    }
  }

  async callTool(name: string, args: Dict, meta: Dict = {}): Promise<any> {
    return callTool(this, name, args, meta);
  }

  static ok(reqId: any, result: Dict): Dict {
    return { jsonrpc: "2.0", id: reqId, result };
  }

  static err(reqId: any, code: number, message: string): Dict {
    return { jsonrpc: "2.0", id: reqId, error: { code, message } };
  }
}
