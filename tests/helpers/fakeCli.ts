// Shared fixtures that stand in for real executor CLIs (Claude/Codex/DSH).
//
// Every fake is a real child process driven by `node -e`, so dispatch tests
// exercise the same spawn/stdout/stderr plumbing as production.

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

export function writeFile(filePath: string, text: string): string {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, text, "utf8");
  return filePath;
}
/** Python `sys.executable -c <code>` equivalent that writes literal stdout. */
export function fakeCommand(payload: string): [string[], string | null] {
  return [[process.execPath, "-e", `process.stdout.write(${JSON.stringify(payload)})`], null];
}

export function sleepCommand(seconds = 0.05): [string[], string | null] {
  return [[process.execPath, "-e", `setTimeout(() => {}, ${Math.round(seconds * 1000)})`], null];
}
/** Build a fake `dsh` executable that replays a fixed NDJSON payload, exit 0. */
export function writeDshBinary(binDir: string, payload: string): string {
  const bin = path.join(binDir, "dsh");
  writeFile(path.join(binDir, "payload.ndjson"), payload);
  const script = [
    "#!/bin/sh",
    'if [ "$1" = "--version" ]; then echo "dsh 0.2.2-rc.5"; exit 0; fi',
    "cat >/dev/null",
    'cat "$(dirname "$0")/payload.ndjson"',
    "exit 0",
  ].join("\n");
  fs.writeFileSync(bin, `${script}\n`, { mode: 0o755 });
  fs.chmodSync(bin, 0o755);
  return bin;
}

/** Minimal NDJSON fixture helper shared by every fake-CLI suite. */
export function jsonl(...events: Dict[]): string {
  return events.map((event) => JSON.stringify(event)).join("\n");
}

export type Dict = Record<string, any>;
