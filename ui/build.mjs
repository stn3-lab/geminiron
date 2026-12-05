import { build } from "esbuild";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const distUi = path.resolve(root, "..", "dist", "ui");
const dashboardPath = path.join(distUi, "dashboard.html");
const sidePanelPath = path.join(distUi, "side-panel.html");
const widgetPath = path.join(distUi, "cockpit-widget.js");
const MIB = 1024 * 1024;

const inlineCss = {
  name: "inline-css",
  setup(buildApi) {
    buildApi.onResolve({ filter: /\?inline$/ }, (args) => ({
      path: path.resolve(args.resolveDir, args.path.replace(/\?inline$/, "")),
      namespace: "inline-css",
    }));
    buildApi.onLoad({ filter: /.*/, namespace: "inline-css" }, async (args) => ({
      contents: await readFile(args.path, "utf8"),
      loader: "text",
    }));
  },
};

// Zod's locale barrel imports every shipped language. The side panel only
// needs the default English messages and our Chinese UI locale; dropping the
// rest keeps the single-file dashboard under its 1 MiB ceiling.
const zodLocales = {
  name: "zod-locales",
  setup(buildApi) {
    buildApi.onResolve({ filter: /locales\/index\.js$/ }, (args) => ({
      path: path.resolve(args.resolveDir, args.path),
      namespace: "zod-locales",
    }));
    buildApi.onLoad({ filter: /.*/, namespace: "zod-locales" }, (args) => {
      const dir = path.dirname(args.path);
      return {
        contents: [
          `export { default as en } from ${JSON.stringify(path.join(dir, "en.js"))};`,
          `export { default as zhCN } from ${JSON.stringify(path.join(dir, "zh-CN.js"))};`,
          "",
        ].join("\n"),
        loader: "js",
        resolveDir: dir,
      };
    });
  },
};

/* ------------------------------------------------------------------ *
 * 1. Single-file dashboard (inline + unified side panel)
 * ------------------------------------------------------------------ */

const dashboard = await build({
  entryPoints: ["src/main.ts"],
  bundle: true,
  minify: true,
  format: "iife",
  platform: "browser",
  target: "es2022",
  write: false,
  legalComments: "none",
  // Emit Chinese labels as raw UTF-8 instead of `\uXXXX` escapes. The document
  // is served with `<meta charset="utf-8">`, so the escapes only cost bytes —
  // roughly 120 KiB of pure escaping overhead in the dashboard bundle.
  charset: "utf8",
  absWorkingDir: root,
  plugins: [zodLocales],
});

const javascript = dashboard.outputFiles.map((file) => file.text).join("\n");
const stylesheet = await readFile(path.join(root, "src", "styles.css"), "utf8");
const cockpitStylesheet = await readFile(path.join(root, "src", "cockpit", "cockpit.css"), "utf8");
// `monitor.css` is shared by the unified Side Panel's embedded telemetry body
// and the standalone Context & Usage widget; minify it once for both bundles.
const monitorStylesheet = await readFile(path.join(root, "src", "monitor.css"), "utf8");
// The trajectory ledger and statistics table are only mounted inside the side
// panel, but their styles ship in the same single-file dashboard.
const trajectoryStylesheet = await readFile(path.join(root, "src", "trajectory.css"), "utf8");

// Minify CSS through esbuild so the single-file dashboard keeps headroom under
// the 1 MiB ceiling as the cockpit grows.
async function minifyCss(text) {
  const result = await build({
    stdin: { contents: text, loader: "css", resolveDir: root },
    bundle: false,
    minify: true,
    write: false,
    legalComments: "none",
  });
  return result.outputFiles.map((file) => file.text).join("\n");
}

const minifiedStyles = await minifyCss(
  `${stylesheet}\n${cockpitStylesheet}\n${monitorStylesheet}\n${trajectoryStylesheet}`,
);

function inlineSafe(text) {
  return text.replace(/<\/(script|style)/gi, "<\\/$1");
}

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="color-scheme" content="light dark">
  <title>Agent Flow</title>
  <style>${inlineSafe(minifiedStyles)}</style>
</head>
<body>
  <div id="app" class="app"></div>
  <script>${inlineSafe(javascript)}</script>
</body>
</html>
`;

/* ------------------------------------------------------------------ *
 * 2. Standalone zero-dependency `<geminiron-cockpit>` widget
 * ------------------------------------------------------------------ */

const widget = await build({
  entryPoints: ["src/cockpit/widgetEntry.ts"],
  bundle: true,
  minify: true,
  format: "iife",
  globalName: "GeminIronCockpitBundle",
  platform: "browser",
  target: "es2022",
  write: false,
  legalComments: "none",
  absWorkingDir: root,
  plugins: [zodLocales, inlineCss],
});

const widgetCode = widget.outputFiles.map((file) => file.text).join("\n");

const problems = [];
const externalScript = /<script\b[^>]*\bsrc\s*=\s*["']?https?:\/\//i;
const externalStyle = /<link\b[^>]*\bhref\s*=\s*["']?https?:\/\//i;
if (externalScript.test(html)) problems.push("dashboard.html has an external http(s) script tag");
if (externalStyle.test(html)) problems.push("dashboard.html has an external http(s) stylesheet link");
if (/https?:\/\/[^"')\s]+\.(css|js)(\?|["')]|$)/i.test(widgetCode)) {
  problems.push("cockpit-widget.js references an external http(s) asset");
}

await mkdir(distUi, { recursive: true });
await writeFile(dashboardPath, html, "utf8");
// The host maps `ui://geminiron/side-panel.html`; keeping an identical artifact
// makes the published dist self-describing and lets size checks cover both URIs.
await writeFile(sidePanelPath, html, "utf8");
await writeFile(widgetPath, `${widgetCode}\n`, "utf8");

const dashboardBytes = (await stat(dashboardPath)).size;
const sidePanelBytes = (await stat(sidePanelPath)).size;
const widgetBytes = (await stat(widgetPath)).size;

console.log(`Built dist/ui/dashboard.html: ${dashboardBytes} bytes (${(dashboardBytes / 1024).toFixed(1)} KiB).`);
console.log(`Built dist/ui/side-panel.html: ${sidePanelBytes} bytes (${(sidePanelBytes / 1024).toFixed(1)} KiB).`);
console.log(`Built dist/ui/cockpit-widget.js: ${widgetBytes} bytes (${(widgetBytes / 1024).toFixed(1)} KiB).`);

if (dashboardBytes >= MIB) {
  problems.push(`dist/ui/dashboard.html is ${dashboardBytes} bytes (must be strictly below 1 MiB / ${MIB})`);
}
if (sidePanelBytes >= MIB) {
  problems.push(`dist/ui/side-panel.html is ${sidePanelBytes} bytes (must be strictly below 1 MiB / ${MIB})`);
}

if (problems.length) {
  for (const problem of problems) console.error(`VALIDATION ERROR: ${problem}`);
  process.exitCode = 1;
} else {
  console.log("Both bundles have no external scripts/styles.");
  console.log(`dashboard.html is ${MIB - dashboardBytes} bytes under the 1 MiB ceiling.`);
  console.log(`side-panel.html is ${MIB - sidePanelBytes} bytes under the 1 MiB ceiling.`);
}
