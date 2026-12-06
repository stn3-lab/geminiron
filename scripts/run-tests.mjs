#!/usr/bin/env node
// Run every bundled test in `.test-dist/` recursively.
//
// `node --test` on Node 18 has no recursive/glob discovery, and `**` globbing
// depends on the invoking shell (bash needs `globstar`, zsh behaves
// differently). Enumerate the files here and hand the explicit list to
// `node --test` so `npm test` is identical on every shell and Node >= 18.

import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptsDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptsDir, "..");
const testsDir = path.join(rootDir, ".test-dist");

function collectTestFiles(dir) {
  const found = [];
  const stack = [dir];
  while (stack.length > 0) {
    const current = stack.pop();
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (entry.name === "node_modules") continue;
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (entry.isFile() && entry.name.endsWith(".test.mjs")) {
        found.push(full);
      }
    }
  }
  return found.sort();
}

if (!existsSync(testsDir)) {
  console.error(`No ${path.relative(rootDir, testsDir)} directory; run \`node scripts/build.mjs --tests\` first.`);
  process.exit(1);
}

const testFiles = collectTestFiles(testsDir);
if (testFiles.length === 0) {
  console.error(`No *.test.mjs files under ${path.relative(rootDir, testsDir)}.`);
  process.exit(1);
}

const result = spawnSync(process.execPath, ["--test", ...testFiles], {
  cwd: rootDir,
  stdio: "inherit",
});
if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}
process.exit(result.status ?? 1);
