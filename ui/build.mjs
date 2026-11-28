import { build } from "esbuild";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
// Wave 1 dual-writes the bundle: `dist/` is the new Node runtime home, while
// `server/ui/` keeps the Python bridge working until the Wave 3 cutover.
const outPaths = [
  path.resolve(root, "..", "dist", "ui", "dashboard.html"),
  path.resolve(root, "..", "server", "ui", "dashboard.html"),
];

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
  <title>Agent Flow</title>
  <style>${inlineSafe(stylesheet)}</style>
</head>
<body>
  <div id="app" class="app"></div>
  <script>${inlineSafe(javascript)}</script>
</body>
</html>
`;

const externalScript = /<script\b[^>]*\bsrc\s*=\s*["']?https?:\/\//i;
const externalStyle = /<link\b[^>]*\bhref\s*=\s*["']?https?:\/\//i;
const problems = [];

for (const outPath of outPaths) {
  await mkdir(path.dirname(outPath), { recursive: true });
  await writeFile(outPath, html, "utf8");

  const bytes = (await stat(outPath)).size;
  const relative = path.relative(path.resolve(root, ".."), outPath);
  if (bytes >= 1024 * 1024) problems.push(`${relative} is ${bytes} bytes (must be below 1 MiB)`);
  console.log(`Built ${relative}: ${bytes} bytes.`);
}

if (externalScript.test(html)) problems.push("external http(s) script tag");
if (externalStyle.test(html)) problems.push("external http(s) stylesheet link");

if (problems.length) {
  for (const problem of problems) console.error(`VALIDATION ERROR: ${problem}`);
  process.exitCode = 1;
} else {
  console.log("Dashboard bundle has no external scripts/styles and stays below 1 MiB.");
}
