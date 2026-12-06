// MCP App resource declarations and HTML bundle loading for the Agent Flow surfaces.

import * as fs from "node:fs";
import * as path from "node:path";

import { PLUGIN_ROOT } from "../shared/constants";

type Dict = Record<string, any>;

export const DASHBOARD_URI = "ui://geminiron/dashboard.html";
export const SIDE_PANEL_URI = "ui://geminiron/side-panel.html";
export const DASHBOARD_MIME_TYPE = "text/html;profile=mcp-app";

export const SIDE_PANEL_META = {
  ui: { resourceUri: SIDE_PANEL_URI },
  "com.google.antigravity/ui": {
    entrypoints: [{ type: "aux_pane", title: "Agent Flow" }],
  },
};

export const DASHBOARD_FALLBACK_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Agent Flow</title>
  <style>
    body { margin: 0; font: 14px/1.5 system-ui, sans-serif; color: #e5e7eb; background: #111827; }
    main { max-width: 640px; margin: 48px auto; padding: 24px; border: 1px solid #374151; border-radius: 12px; }
    h1 { margin: 0 0 8px; font-size: 20px; }
    p { margin: 0; color: #9ca3af; }
  </style>
</head>
<body>
  <main>
    <h1>Agent Flow</h1>
    <p>The dashboard UI bundle is not installed yet. Re-run the plugin publish step to build <code>dist/ui/dashboard.html</code>.</p>
  </main>
</body>
</html>
`;

function injectSurfaceMeta(html: string, surface: string): string {
  const tag = `<meta name="agent-flow-surface" content="${surface}">`;
  const existing = /<meta\s+name=["']agent-flow-surface["'][^>]*>/i.exec(html);
  if (existing) {
    return html.slice(0, existing.index) + tag + html.slice(existing.index + existing[0].length);
  }
  const head = /<head[^>]*>/i.exec(html);
  if (head) {
    return html.slice(0, head.index + head[0].length) + tag + html.slice(head.index + head[0].length);
  }
  return tag + html;
}

/**
 * Load the single-file MCP App bundle, with an inline fallback when absent.
 *
 * Both surfaces (inline and side panel) boot from the same
 * `dist/ui/dashboard.html` bundle; the surface is chosen at runtime from the
 * injected `agent-flow-surface` meta tag. `GEMINIRON_DASHBOARD_HTML` overrides
 * the bundle path.
 */
/**
 * Load the single-file MCP App bundle, with an inline fallback when absent.
 *
 * Both surfaces (inline and side panel) boot from the same
 * `dist/ui/dashboard.html` bundle; the surface is chosen at runtime from the
 * injected `agent-flow-surface` meta tag. `GEMINIRON_DASHBOARD_HTML` overrides
 * the bundle path.
 */
export function loadDashboardHtml(surface: string = "inline"): string {
  const override = process.env.GEMINIRON_DASHBOARD_HTML;
  const htmlPath = override
    ? path.resolve(expandHome(override))
    : path.join(PLUGIN_ROOT, "dist", "ui", "dashboard.html");
  let html = DASHBOARD_FALLBACK_HTML;
  try {
    if (fs.statSync(htmlPath).isFile()) {
      html = fs.readFileSync(htmlPath, "utf8");
    }
  } catch {
    // Missing/unreadable bundles fall back to the inline placeholder.
  }
  return injectSurfaceMeta(html, surface);
}

function expandHome(value: string): string {
  if (value === "~") {
    return process.env.HOME ?? value;
  }
  if (value.startsWith("~/")) {
    return path.join(process.env.HOME ?? "~", value.slice(2));
  }
  return value;
}

/** Fresh resource declarations served by `resources/list`. */
export function resourceDefinitions(): Dict[] {
  return [
    {
      uri: DASHBOARD_URI,
      name: "Agent Flow",
      description: "Agent Flow living canvas for local executor jobs and batches.",
      mimeType: DASHBOARD_MIME_TYPE,
      _meta: { ui: { prefersBorder: false } },
    },
    {
      uri: SIDE_PANEL_URI,
      name: "Agent Flow Side Panel",
      description:
        "Unified Agent Flow cockpit: scheduling topology plus live Context & Usage telemetry.",
      mimeType: DASHBOARD_MIME_TYPE,
      _meta: { ui: { prefersBorder: false } },
    },
  ];
}

/** Map a resource URI to the surface it renders, or null when unknown. */
export function resourceSurface(uri: unknown): string | null {
  if (uri === DASHBOARD_URI) return "inline";
  if (uri === SIDE_PANEL_URI) return "side_panel";
  return null;
}
