/**
 * Thinking Orbs — thin vanilla binding over the MIT-licensed `thinking-orbs`
 * engine (https://libraries.dev/orbs, © Jakub Antalík).
 *
 * We import the library's pure geometry/engine entry point (no React runtime):
 * `resolvePreset` picks the hand-tuned preset for a state, `MODE_FRAMES`
 * produces a complete z-sorted frame, and `paintFrame` draws it with an
 * optional ink tint. A single shared RAF manager drives every mounted canvas,
 * pauses while the document is hidden, honours `prefers-reduced-motion`, and
 * drops detached canvases without leaking.
 *
 * Zero-flicker guarantee: canvases are keyed and updated in place. The
 * animation clock for a key is snapshotted across remounts, so polling never
 * resets an orb's animation phase.
 */

import { MODE_FRAMES, paintFrame, resolvePreset } from "thinking-orbs/engine";
import type { ModeOpts, OrbSize, OrbState as LibraryOrbState } from "thinking-orbs/engine";

export type OrbStage =
  | "idle"
  | "preparing"
  | "thinking"
  | "working"
  | "verifying"
  | "done"
  | "blocked";

export type OrbState =
  | "queued"
  | "thinking"
  | "executing"
  | "verifying"
  | "slow_warn"
  | "stalled"
  | "failed"
  | "completed";

export type OrbVendor = "agy" | "claude" | "codex";

export const VENDOR_COLORS: Record<OrbVendor, string> = {
  agy: "#7C6BFF",
  claude: "#D97757",
  codex: "#10A37F",
};

const PROVIDER_COLORS: Record<string, string> = {
  deepseek: "#4D8EFF",
  google: "#7C6BFF",
  openai: "#10A37F",
  anthropic: "#D97757",
};

const AMBER = "#F59E0B";
const CRIMSON = "#EF4444";

const STATES: readonly OrbState[] = [
  "queued",
  "thinking",
  "executing",
  "verifying",
  "slow_warn",
  "stalled",
  "failed",
  "completed",
];

/**
 * Each of our eight agent states maps to a distinct hand-tuned Thinking Orb
 * preset, with a per-state clock multiplier on top of the library's baked
 * speed. Grayscale ink is tinted per vendor/model, and slow/failed states take
 * the amber/crimson accents regardless of vendor.
 */
const STATE_PRESET: Record<OrbState, { library: LibraryOrbState; speed: number }> = {
  queued: { library: "breathing", speed: 0.55 },
  thinking: { library: "searching", speed: 1 },
  executing: { library: "working", speed: 1 },
  verifying: { library: "connecting", speed: 1 },
  slow_warn: { library: "listening", speed: 0.45 },
  stalled: { library: "breathing", speed: 0.22 },
  failed: { library: "solving", speed: 0.5 },
  completed: { library: "shaping", speed: 0.65 },
};

const STATE_TINTS: Partial<Record<OrbState, string>> = {
  slow_warn: AMBER,
  stalled: AMBER,
  failed: CRIMSON,
};

interface Rgb {
  r: number;
  g: number;
  b: number;
}

const rgbCache = new Map<string, Rgb>();

function hexToRgb(hex: string): Rgb {
  const cached = rgbCache.get(hex);
  if (cached) return cached;
  const raw = hex.replace("#", "");
  const value = Number.parseInt(raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw, 16);
  const rgb: Rgb = { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
  rgbCache.set(hex, rgb);
  return rgb;
}

function tintFor(state: OrbState, vendor: OrbVendor, provider: string): Rgb {
  const stateTint = STATE_TINTS[state];
  if (stateTint) return hexToRgb(stateTint);
  const providerTint = provider ? PROVIDER_COLORS[provider] : undefined;
  return hexToRgb(providerTint ?? VENDOR_COLORS[vendor]);
}

function presetSizeFor(size: number): OrbSize {
  return size >= 48 ? 64 : 32;
}

export function normalizeStage(value: string): OrbStage {
  const stage = value.trim().toLowerCase();
  if (stage === "preparing" || stage === "thinking" || stage === "working" || stage === "verifying") {
    return stage;
  }
  if (stage === "done" || stage === "completed" || stage === "success") return "done";
  if (stage === "blocked" || stage === "failed" || stage === "error") return "blocked";
  return "idle";
}

export function normalizeOrbState(value: string): OrbState | null {
  const state = value.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if ((STATES as readonly string[]).includes(state)) return state as OrbState;
  if (state === "running" || state === "working" || state === "active" || state === "edit") return "executing";
  if (state === "queued" || state === "pending" || state === "starting" || state === "idle") return "queued";
  if (state === "done" || state === "success" || state === "succeeded" || state === "complete") return "completed";
  if (state === "error" || state === "blocked" || state === "cancelled" || state === "canceled") return "failed";
  if (state === "timeout" || state === "timed_out" || state === "freeze") return "stalled";
  if (state === "warn" || state === "warning" || state === "slow") return "slow_warn";
  if (state === "verify" || state === "checking") return "verifying";
  if (state === "think" || state === "reasoning") return "thinking";
  return null;
}

export function vendorFrom(value: string): OrbVendor {
  const vendor = value.trim().toLowerCase();
  if (vendor === "agy" || vendor === "google" || vendor === "gemini" || vendor === "antigravity" || vendor === "orchestrator") {
    return "agy";
  }
  if (vendor === "claude" || vendor === "anthropic") return "claude";
  return "codex";
}

export function normalizeProvider(value: string): string {
  const provider = value.trim().toLowerCase();
  if (!provider) return "";
  if (/deepseek/.test(provider)) return "deepseek";
  if (/google|gemini|gemma/.test(provider)) return "google";
  if (/openai|gpt|^o\d/.test(provider)) return "openai";
  if (/anthropic|claude/.test(provider)) return "anthropic";
  return "";
}

export function vendorColor(vendor: OrbVendor): string {
  return VENDOR_COLORS[vendor];
}

export interface OrbViewOptions {
  state: OrbState;
  vendor: OrbVendor;
  provider?: string;
  size?: number;
  key?: string;
}

function escapeAttr(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

/** Markup for one orb; mount with `mountOrbs(root)` after injecting it. */
export function renderOrb(options: OrbViewOptions): string {
  const size = options.size ?? 38;
  const provider = options.provider ? normalizeProvider(options.provider) : "";
  const key = options.key ? ` data-orb-key="${escapeAttr(options.key)}"` : "";
  const providerAttr = provider ? ` data-orb-provider="${provider}"` : "";
  return `<span class="orb" style="--orb-size:${size}px" aria-hidden="true"><canvas class="orb-canvas" data-orb data-orb-state="${options.state}" data-orb-vendor="${options.vendor}"${providerAttr}${key} data-orb-size="${size}"></canvas></span>`;
}

export interface OrbUpdate {
  orbState?: OrbState;
  vendor?: OrbVendor;
  modelProvider?: string;
}

/**
 * Update a mounted orb in place. Only the target state/vendor/provider change;
 * the canvas, its animation clock, and the shared RAF loop are preserved, so
 * polling never resets or restarts the animation.
 */
export function updateOrb(canvas: HTMLCanvasElement, update: OrbUpdate): void {
  let changed = false;
  if (update.orbState && canvas.dataset.orbState !== update.orbState) {
    canvas.dataset.orbState = update.orbState;
    changed = true;
  }
  if (update.vendor && canvas.dataset.orbVendor !== update.vendor) {
    canvas.dataset.orbVendor = update.vendor;
    changed = true;
  }
  if (update.modelProvider !== undefined) {
    const provider = normalizeProvider(update.modelProvider);
    if (provider && canvas.dataset.orbProvider !== provider) {
      canvas.dataset.orbProvider = provider;
      changed = true;
    } else if (!provider && canvas.dataset.orbProvider) {
      delete canvas.dataset.orbProvider;
      changed = true;
    }
  }
  if (!changed) return;
  // Repaint once from the existing clock so the new state is visible immediately
  // even when the shared RAF loop is paused (reduced motion / hidden tab).
  for (const instance of instances) {
    if (instance.canvas === canvas) {
      instance.redraw();
      break;
    }
  }
  schedule();
}

/* ------------------------------------------------------------------ *
 * Animation clocks, keyed by orb identity
 * ------------------------------------------------------------------ */

const clocks = new Map<string, number>();

function readClock(key: string): number | null {
  if (!key) return null;
  return clocks.get(key) ?? null;
}

function writeClock(key: string, value: number): void {
  if (!key) return;
  clocks.set(key, value);
  if (clocks.size > 240) {
    const oldest = clocks.keys().next().value;
    if (typeof oldest === "string" && oldest !== key) clocks.delete(oldest);
  }
}

/* ------------------------------------------------------------------ *
 * Per-canvas instance
 * ------------------------------------------------------------------ */

class ThinkingOrbCanvas {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly key: string;

  private state: OrbState;
  private vendor: OrbVendor;
  private provider = "";

  private mode = MODE_FRAMES.orbits;
  private opts: ModeOpts = {};
  private speed = 1;
  private tint: Rgb = hexToRgb(VENDOR_COLORS.codex);

  private size = 38;
  private dpr = 0;
  private time = 0;

  constructor(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, reduced: boolean) {
    this.canvas = canvas;
    this.ctx = ctx;
    this.key = canvas.dataset.orbKey ?? "";
    this.state = normalizeOrbState(canvas.dataset.orbState ?? "") ?? "queued";
    this.vendor = vendorFrom(canvas.dataset.orbVendor ?? "codex");
    this.provider = canvas.dataset.orbProvider ?? "";
    this.time = readClock(this.key) ?? (reduced ? 0.6 : 0);
    this.resolve();
  }

  private resolve(): void {
    const preset = STATE_PRESET[this.state];
    const resolved = resolvePreset(preset.library, presetSizeFor(Number(this.canvas.dataset.orbSize ?? 38)));
    this.mode = MODE_FRAMES[resolved.mode];
    this.opts = resolved.opts;
    this.speed = resolved.speed * preset.speed;
    this.tint = tintFor(this.state, this.vendor, this.provider);
  }

  private readState(): void {
    const state = normalizeOrbState(this.canvas.dataset.orbState ?? "");
    const vendor = vendorFrom(this.canvas.dataset.orbVendor ?? this.vendor);
    const provider = this.canvas.dataset.orbProvider ?? "";
    if (state === this.state && vendor === this.vendor && provider === this.provider) return;
    this.state = state ?? this.state;
    this.vendor = vendor;
    this.provider = provider;
    this.resolve();
  }

  private measure(): void {
    const rect = this.canvas.getBoundingClientRect();
    const fallback = Number(this.canvas.dataset.orbSize ?? 38);
    const size = Math.max(16, Math.min(120, Math.round(rect.width || fallback)));
    const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
    if (size === this.size && dpr === this.dpr) return;
    this.size = size;
    this.dpr = dpr;
    this.canvas.width = Math.round(size * dpr);
    this.canvas.height = Math.round(size * dpr);
  }

  private draw(): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.size, this.size);
    const frame = this.mode(this.size, this.time, this.opts);
    paintFrame(ctx, frame, true, this.tint);
  }

  prime(): void {
    this.measure();
    this.draw();
    writeClock(this.key, this.time);
  }

  step(dt: number): void {
    this.readState();
    this.measure();
    this.time += dt * this.speed;
    this.draw();
    writeClock(this.key, this.time);
  }

  redraw(): void {
    this.readState();
    this.measure();
    this.draw();
  }
}

/* ------------------------------------------------------------------ *
 * Shared RAF manager
 * ------------------------------------------------------------------ */

const instances = new Set<ThinkingOrbCanvas>();
const mounted = new WeakSet<HTMLCanvasElement>();
let frameHandle = 0;
let lastTick = 0;
let listening = false;

const reducedMotion =
  typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : null;

function schedule(): void {
  if (frameHandle !== 0 || document.hidden || reducedMotion?.matches) return;
  frameHandle = window.requestAnimationFrame(tick);
}

function tick(now: number): void {
  frameHandle = 0;
  const dt = lastTick === 0 ? 1 / 60 : Math.min(0.05, (now - lastTick) / 1000);
  lastTick = now;
  let alive = false;
  for (const instance of instances) {
    if (!instance.canvas.isConnected) {
      instances.delete(instance);
      continue;
    }
    alive = true;
    instance.step(dt);
  }
  if (alive) schedule();
}

function ensureListeners(): void {
  if (listening || typeof window === "undefined") return;
  listening = true;
  window.addEventListener("resize", () => {
    for (const instance of instances) instance.redraw();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (frameHandle !== 0) window.cancelAnimationFrame(frameHandle);
      frameHandle = 0;
      lastTick = 0;
    } else {
      lastTick = 0;
      schedule();
    }
  });
  reducedMotion?.addEventListener("change", () => {
    if (reducedMotion.matches) {
      if (frameHandle !== 0) window.cancelAnimationFrame(frameHandle);
      frameHandle = 0;
      for (const instance of instances) instance.redraw();
    } else {
      lastTick = 0;
      schedule();
    }
  });
}

/** Mount every orb canvas below `rootNode`. Detached canvases self-prune. */
export function mountOrbs(rootNode: ParentNode): void {
  ensureListeners();
  const canvases = rootNode.querySelectorAll<HTMLCanvasElement>("canvas[data-orb]");
  for (const canvas of canvases) {
    if (mounted.has(canvas)) continue;
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;
    mounted.add(canvas);
    const instance = new ThinkingOrbCanvas(canvas, ctx, reducedMotion?.matches ?? false);
    instances.add(instance);
    instance.prime();
  }
  schedule();
}

export function orbCount(): number {
  return instances.size;
}
