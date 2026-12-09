// Depth-independent plugin-root lookup for tests.
//
// Vitest runs suites directly from their source directories (`src/**`,
// `ui/src/**`, and `tests/**`), and built bundles execute from a different
// layout, so a fixed `path.resolve(dirname(import.meta.url), "..")` is brittle.
// Walk up until the `plugin.json` manifest is found instead, which resolves
// identically from every source depth and from bundled copies.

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
