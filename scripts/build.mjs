#!/usr/bin/env node
// Bundle GeminIron Node entrypoints and (optionally) the Node test suite.

import { build } from "esbuild";
import { chmodSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptsDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptsDir, "..");

const ENTRYPOINTS = [
  ["src/mcp/server.ts", "dist/server.mjs"],
  ["src/wake/wait_jobs.ts", "dist/wait-jobs.mjs"],
  ["src/guard/hook_guard.ts", "dist/hook-guard.mjs"],
];

// Test roots are scanned recursively. `src/**` and `ui/src/**` hold unit tests
// co-located with the module they cover; `tests/**` holds only end-to-end,
// cross-subsystem suites plus shared helpers. Each file keeps its path relative
// to the repository root, so same-named files in different roots cannot collide
// inside `.test-dist/` (e.g. `.test-dist/src/jobs/jobs.test.mjs`).
const TEST_ROOTS = ["src", "ui/src", "tests"];

function chmodExecutable(filePath) {
  try {
    chmodSync(filePath, 0o755);
  } catch (error) {
    console.error(`WARNING: could not chmod ${filePath}: ${error.message}`);
  }
}

async function buildEntrypoints() {
  let built = 0;
  for (const [entry, outfile] of ENTRYPOINTS) {
    const entryPath = path.join(rootDir, entry);
    if (!existsSync(entryPath)) {
      console.log(`Skipping ${entry} (not present in this wave).`);
      continue;
    }
    const outPath = path.join(rootDir, outfile);
    mkdirSync(path.dirname(outPath), { recursive: true });
    await build({
      entryPoints: [entryPath],
      outfile: outPath,
      bundle: true,
      platform: "node",
      format: "esm",
      target: "node18",
      sourcemap: false,
      legalComments: "none",
      banner: { js: "#!/usr/bin/env node" },
      logLevel: "warning",
    });
    chmodExecutable(outPath);
    console.log(`Built ${outfile}`);
    built += 1;
  }
  if (built === 0) {
    console.log("No Node entrypoints present yet; nothing to bundle.");
  }
}

/** Recursively collect `*.test.ts` files under `dir` (sorted for stable builds). */
function collectTestFiles(dir) {
  if (!existsSync(dir)) return [];
  const found = [];
  const stack = [dir];
  while (stack.length > 0) {
    const current = stack.pop();
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (entry.name === "node_modules" || entry.name === ".test-dist") continue;
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (entry.isFile() && entry.name.endsWith(".test.ts")) {
        found.push(full);
      }
    }
  }
  return found.sort();
}

async function buildTests() {
  const outDir = path.join(rootDir, ".test-dist");
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  const testFiles = TEST_ROOTS.flatMap((root) => collectTestFiles(path.join(rootDir, root)));

  if (testFiles.length === 0) {
    console.log("No *.test.ts files found; nothing to bundle.");
    return;
  }

  for (const sourcePath of testFiles) {
    // Keep the source root (`src/` or `tests/`) out of the output path but
    // preserve the nested directory structure beneath it.
    const relative = path.relative(rootDir, sourcePath).replace(/\.ts$/, ".mjs");
    const outfile = path.join(outDir, relative);
    mkdirSync(path.dirname(outfile), { recursive: true });
    await build({
      entryPoints: [sourcePath],
      outfile,
      bundle: true,
      platform: "node",
      format: "esm",
      target: "node18",
      sourcemap: false,
      legalComments: "none",
      logLevel: "warning",
    });
    console.log(`Bundled ${path.relative(rootDir, sourcePath)} -> ${path.relative(rootDir, outfile)}`);
  }
}

const wantsTests = process.argv.includes("--tests");
if (wantsTests) {
  // Tests spawn the real `dist/*.mjs` entrypoints, so make sure they are fresh
  // even when `npm test` runs without a preceding `npm run build`.
  await buildEntrypoints();
  await buildTests();
} else {
  await buildEntrypoints();
}
