import { build } from "esbuild";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const outPath = path.resolve(root, "..", "server", "ui", "dashboard.html");

const result = await build({
  entryPoints: ["src/main.ts"],
  bundle: true,
  minify: true,
  format: "iife",
  platform: "browser",
  target: "es2022",
  write: false,
  legalComments: "none",
  absWorkingDir: root,
});

const javascript = result.outputFiles.map((file) => file.text).join("\n");
const stylesheet = await readFile(path.join(root, "src", "styles.css"), "utf8");

function inlineSafe(text) {
  return text.replace(/<\/(script|style)/gi, "<\\/$1");
}

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="color-scheme" content="light dark">
  <title>Local Executors</title>
  <style>${inlineSafe(stylesheet)}</style>
</head>
<body>
  <div id="app" class="app"></div>
  <script>${inlineSafe(javascript)}</script>
</body>
</html>
`;

await mkdir(path.dirname(outPath), { recursive: true });
await writeFile(outPath, html, "utf8");

const bytes = (await stat(outPath)).size;
const externalScript = /<script\b[^>]*\bsrc\s*=\s*["']?https?:\/\//i;
const externalStyle = /<link\b[^>]*\bhref\s*=\s*["']?https?:\/\//i;
const problems = [];

if (externalScript.test(html)) problems.push("external http(s) script tag");
if (externalStyle.test(html)) problems.push("external http(s) stylesheet link");
if (bytes >= 1024 * 1024) problems.push(`output is ${bytes} bytes (must be below 1 MiB)`);

if (problems.length) {
  for (const problem of problems) console.error(`VALIDATION ERROR: ${problem}`);
  process.exitCode = 1;
} else {
  console.log(`Built server/ui/dashboard.html: ${bytes} bytes, no external scripts/styles, below 1 MiB.`);
}
