// Optional cold-start timing diagnostics for the Context Monitor.
//
// Disabled by default: with `GEMINIRON_PROFILE_TIMING` unset (or anything other
// than `1`) every helper below returns immediately and never calls
// `performance.now()`, so the instrumentation is effectively free. When enabled,
// one structured JSON line per top-level snapshot call is written to stderr:
//
//   {"event":"context_monitor_timing","surface":"snapshot","total_ms":12.3,
//    "stages":{"scan_jobs":0.4,"scan_conversations":8.1,...}}
//
// The log never reaches a returned payload or the normal plugin logs.

import { performance } from "node:perf_hooks";

const PROFILE_ENV = "GEMINIRON_PROFILE_TIMING";

interface TimingRun {
  surface: string;
  started: number;
  stages: Map<string, number>;
  previous: TimingRun | null;
}

let activeRun: TimingRun | null = null;

function profilingEnabled(): boolean {
  return process.env[PROFILE_ENV] === "1";
}

function roundMs(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function addStage(run: TimingRun, stage: string, elapsedMs: number): void {
  run.stages.set(stage, (run.stages.get(stage) ?? 0) + elapsedMs);
}

/**
 * Start a profiling scope, or return `null` when profiling is disabled.
 * The previous scope is restored by {@link finishTiming}.
 */
export function beginTiming(surface: string): TimingRun | null {
  if (!profilingEnabled()) {
    return null;
  }
  const previous = activeRun;
  const run: TimingRun = {
    surface,
    started: performance.now(),
    stages: new Map(),
    previous,
  };
  activeRun = run;
  return run;
}

/** Finish a scope and emit its single JSON line when profiling was enabled. */
export function finishTiming(run: TimingRun | null): void {
  if (run === null) {
    return;
  }
  const totalMs = performance.now() - run.started;
  activeRun = run.previous;
  const stages: Record<string, number> = {};
  for (const [stage, elapsed] of run.stages) {
    stages[stage] = roundMs(elapsed);
  }
  const payload = {
    event: "context_monitor_timing",
    surface: run.surface,
    total_ms: roundMs(totalMs),
    stages,
  };
  try {
    process.stderr.write(`${JSON.stringify(payload)}\n`);
  } catch {
    // Diagnostics must never break a snapshot.
  }
}

/**
 * Time a synchronous operation into the active scope. When profiling is
 * disabled this is a plain call with no clock reads.
 */
export function measureTiming<T>(stage: string, fn: () => T): T {
  const run = activeRun;
  if (run === null) {
    return fn();
  }
  const started = performance.now();
  try {
    return fn();
  } finally {
    addStage(run, stage, performance.now() - started);
  }
}
