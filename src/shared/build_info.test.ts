import { test } from "vitest";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { getBackendBuildInfo } from "./build_info";

test("unbundled getBackendBuildInfo falls back to the manifest version and empty build id", () => {
  const manifest = JSON.parse(fs.readFileSync(path.resolve("plugin.json"), "utf8"));
  const info = getBackendBuildInfo();
  assert.equal(info.version, manifest.version);
  assert.equal(info.git_sha, "dev");
  assert.equal(info.built_at, "");
  assert.equal(info.build_id, "");
});
