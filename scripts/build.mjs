#!/usr/bin/env node
// Bundle GeminIron Node entrypoints and (optionally) the Node test suite.
//
// Wave 1 only scaffolds the build: entrypoints that do not exist yet are
// skipped, so `npm run build` stays green while the remaining modules land in
// later waves.

import { build } from "esbuild";
import { chmodSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptsDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptsDir, "..");

const ENTRYPOINTS = [
  ["src/server.ts", "dist/server.mjs"],
  ["src/wait_jobs.ts", "dist/wait-jobs.mjs"],
  ["src/hook_guard.ts", "dist/hook-guard.mjs"],
];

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

async function buildTests() {
  const testsDir = path.join(rootDir, "tests");
  const outDir = path.join(rootDir, ".test-dist");
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  if (!existsSync(testsDir)) {
    console.log("No tests directory; nothing to bundle.");
    return;
  }

  const testFiles = readdirSync(testsDir)
    .filter((name) => name.endsWith(".test.ts"))
    .sort();

  if (testFiles.length === 0) {
    console.log("No *.test.ts files found; nothing to bundle.");
    return;
  }

  for (const name of testFiles) {
    const outName = name.replace(/\.ts$/, ".mjs");
    await build({
      entryPoints: [path.join(testsDir, name)],
      outfile: path.join(outDir, outName),
      bundle: true,
      platform: "node",
      format: "esm",
      target: "node18",
      sourcemap: false,
      legalComments: "none",
      logLevel: "warning",
    });
    console.log(`Bundled tests/${name} -> .test-dist/${outName}`);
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
