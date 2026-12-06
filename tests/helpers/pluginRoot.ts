// Depth-independent plugin-root lookup for tests.
//
// Tests are compiled to `.test-dist/` with their source-relative directory
// structure preserved (e.g. `.test-dist/src/cockpit/agy_timing.test.mjs`), so a
// fixed `path.resolve(dirname(import.meta.url), "..")` no longer points at the
// repository root. Walk up until the `plugin.json` manifest is found instead,
// which resolves identically from `tests/`, `src/**`, and the bundled copies.

import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const PLUGIN_MANIFEST = "plugin.json";

export function findPluginRoot(startDir: string = path.dirname(fileURLToPath(import.meta.url))): string {
  const start = path.resolve(startDir);
  let current = start;
  for (;;) {
    if (fs.existsSync(path.join(current, PLUGIN_MANIFEST))) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) {
      return start;
    }
    current = parent;
  }
}

/** Absolute path to the repository root (the directory holding `plugin.json`). */
export const PLUGIN_ROOT = findPluginRoot();
