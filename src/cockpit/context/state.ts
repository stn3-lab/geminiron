// Constructor and shared state for the context monitor.
//
// The class chain (state -> jobs -> transcript -> cache -> trajectory ->
// resources -> context builder -> usage -> monitor) keeps every former private
// field and method reachable through `this`, so the refactor is a pure file
// split: no call-site behaviour changes.

import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { analyzeStdout } from "../../telemetry/telemetry";
import { AgyTimingTable } from "../agy_timing";
import { expandUser, firstNonEmpty, nowLocal } from "./helpers";

/**
 * Minimal manager surface used by Wave 3. The monitor itself never calls the
 * manager: it scans `state_dir/jobs` directly, matching Python's implementation.
 */
export interface MonitorJobManagerLike {
  readonly stateDir: string | URL;
}

export interface ContextMonitorOptions {
  antigravityDir?: string | URL;
  pluginsDir?: string | URL;
  stateDir?: string | URL;
  jobManager?: MonitorJobManagerLike;
  /** Injectable clock; defaults to local `new Date()`. */
  clock?: () => Date | number;
  /** Alias accepted by consumers that prefer a `now` seam. */
  now?: () => Date | number;
  /** Test seam for telemetry backfill caching. */
  analyzeStdout?: typeof analyzeStdout;
  /** Test seam for native AGY step timing. */
  agyTiming?: (conversationId: string) => AgyTimingTable;
}

export interface SnapshotOptions {
  conversationId?: string | null;
  conversation_id?: string | null;
  window?: string | null;
  projectRoot?: string | null;
  project_root?: string | null;
}

export class ContextMonitorState {
  readonly antigravityDir: string;
  readonly pluginsDir: string;
  readonly stateDir: string;

  protected readonly _clock: () => Date;
  protected readonly _analyzeStdout: typeof analyzeStdout;
  protected readonly _agyTimingReader:
    | ((conversationId: string) => AgyTimingTable)
    | null;
  protected _trajectoryDiskCacheDir: string;

  constructor(
    options?: ContextMonitorOptions | string | null,
    pluginsDir?: string,
    stateDir?: string,
    clock?: () => Date | number,
  ) {
    if (typeof options === "string" || options === null || options === undefined) {
      options = {
        antigravityDir: options ?? undefined,
        pluginsDir,
        stateDir,
        clock,
      };
    }
    const home = os.homedir();
    const managerState =
      options.jobManager?.stateDir instanceof URL
        ? fileURLToPath(options.jobManager.stateDir)
        : options.jobManager?.stateDir;
    this.antigravityDir = path.resolve(
      expandUser(
        firstNonEmpty(
          options.antigravityDir,
          process.env.ANTIGRAVITY_DIR,
          path.join(home, ".gemini", "antigravity"),
        )!,
      ),
    );
    this.pluginsDir = path.resolve(
      expandUser(
        firstNonEmpty(
          options.pluginsDir,
          process.env.ANTIGRAVITY_PLUGINS_DIR,
          path.join(home, ".gemini", "config", "plugins"),
        )!,
      ),
    );
    const defaultStateDir = path.join(this.antigravityDir, "plugin_data", "geminiron");
    this.stateDir = path.resolve(
      expandUser(
        firstNonEmpty(
          options.stateDir,
          managerState,
          process.env.PLUGIN_DATA,
          process.env.GEMINIRON_STATE_DIR,
          defaultStateDir,
        )!,
      ),
    );
    const clockFn = options.clock ?? options.now ?? nowLocal;
    this._clock = () => {
      const value = clockFn();
      if (value instanceof Date) {
        return value;
      }
      if (Number.isFinite(value)) {
        // Accept either epoch milliseconds or epoch seconds.
        return new Date(Math.abs(value) < 100_000_000_000 ? value * 1000 : value);
      }
      return new Date(Number.NaN);
    };
    this._analyzeStdout = options.analyzeStdout ?? analyzeStdout;
    this._agyTimingReader = options.agyTiming ?? null;
    this._trajectoryDiskCacheDir = path.join(this.stateDir, "trajectory-cache");
  }
}

