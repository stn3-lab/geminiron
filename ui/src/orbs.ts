/**
 * Obsidian particle orbs — a high-DPI 3D dot-matrix canvas engine.
 *
 * Every orb is a projected particle sphere rendered with a depth-sorted
 * z-buffer. Particles lerp smoothly between 3D formations so state changes
 * read as a living morph rather than a hard cut. A single shared RAF manager
 * drives every mounted canvas, pauses while the document is hidden, honours
 * `prefers-reduced-motion`, and drops detached canvases without leaking.
 */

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
const SLATE = "#8A93A6";
const WHITE = "#FFFFFF";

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
  const size = options.size ?? 44;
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
 * Update a mounted orb in place. Only the target state/vendor/provider change; the
 * canvas, its rotation angle, and every particle position are preserved, so dots
 * lerp smoothly to the new formation instead of snapping or flickering.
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
  // Repaint once from the existing particle positions so the new state is visible
  // immediately even when the shared RAF loop is paused (reduced motion / hidden tab).
  for (const instance of instances) {
    if (instance.canvas === canvas) {
      instance.redraw();
      break;
    }
  }
  schedule();
}

/* ------------------------------------------------------------------ *
 * Palette helpers
 * ------------------------------------------------------------------ */

type Rgb = readonly [number, number, number];

const rgbCache = new Map<string, Rgb>();

function hexToRgb(hex: string): Rgb {
  const cached = rgbCache.get(hex);
  if (cached) return cached;
  const raw = hex.replace("#", "");
  const value = Number.parseInt(raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw, 16);
  const rgb: Rgb = [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  rgbCache.set(hex, rgb);
  return rgb;
}

function mix(a: Rgb, b: Rgb, t: number): Rgb {
  const k = Math.max(0, Math.min(1, t));
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

const GRAY = hexToRgb(SLATE);
const WHITE_RGB = hexToRgb(WHITE);
const AMBER_RGB = hexToRgb(AMBER);
const CRIMSON_RGB = hexToRgb(CRIMSON);

interface Palette {
  vendor: Rgb;
  provider: Rgb;
  base: Rgb;
  dim: Rgb;
  amber: Rgb;
  crimson: Rgb;
  highlight: Rgb;
}

/* ------------------------------------------------------------------ *
 * Geometry
 * ------------------------------------------------------------------ */

const TAU = Math.PI * 2;
const POINT_COUNT = 84;
const FOCAL = 2.6;
const TILT = 0.42;

interface Seed {
  fx: number;
  fy: number;
  fz: number;
  rand: number;
}

const SEEDS: Seed[] = Array.from({ length: POINT_COUNT }, (_, index) => {
  const u = (index + 0.5) / POINT_COUNT;
  const phi = Math.acos(1 - 2 * u);
  const theta = Math.PI * (1 + Math.sqrt(5)) * index;
  const seed = Math.sin(index * 127.1 + 311.7) * 43758.5453;
  return {
    fx: Math.sin(phi) * Math.cos(theta),
    fy: Math.cos(phi),
    fz: Math.sin(phi) * Math.sin(theta),
    rand: seed - Math.floor(seed),
  };
});

const SPEEDS: Record<OrbState, number> = {
  queued: 0.24,
  thinking: 0.34,
  executing: 1.05,
  verifying: 0.46,
  slow_warn: 0.14,
  stalled: 0.02,
  failed: 0.02,
  completed: 0.12,
};

interface Dot {
  x: number;
  y: number;
  z: number;
  a: number;
  s: number;
  r: number;
  g: number;
  b: number;
}

interface Target {
  x: number;
  y: number;
  z: number;
  a: number;
  s: number;
  c: Rgb;
}

interface Snapshot {
  state: OrbState;
  time: number;
  rot: number;
  dots: Dot[];
}

const snapshots = new Map<string, Snapshot>();

function targetFor(state: OrbState, palette: Palette, index: number, time: number): Target {
  const seed = SEEDS[index];
  const progress = index / POINT_COUNT;

  switch (state) {
    case "queued": {
      const radius = 0.8;
      return {
        x: seed.fx * radius,
        y: seed.fy * radius,
        z: seed.fz * radius,
        a: 0.3 + seed.rand * 0.4,
        s: 1.1 + seed.rand * 0.5,
        c: palette.dim,
      };
    }
    case "thinking": {
      const radius = 0.84;
      const band = Math.abs(seed.fy) < 0.27;
      if (band) {
        const sweep = 0.5 + 0.5 * Math.sin(Math.atan2(seed.fz, seed.fx) - time * 1.4);
        return {
          x: seed.fx * radius,
          y: seed.fy * radius,
          z: seed.fz * radius,
          a: 0.7 + sweep * 0.3,
          s: 1.9 + sweep * 0.9,
          c: sweep > 0.55 ? palette.provider : palette.vendor,
        };
      }
      return {
        x: seed.fx * radius,
        y: seed.fy * radius,
        z: seed.fz * radius,
        a: 0.26 + seed.rand * 0.26,
        s: 1.15 + seed.rand * 0.35,
        c: palette.base,
      };
    }
    case "executing": {
      const strand = index % 2;
      const y = (progress - 0.5) * 1.55;
      const radius = 0.34 + 0.46 * (1 - Math.abs(y) / 0.9) + 0.05 * Math.sin(time * 1.6 + index);
      const angle = progress * Math.PI * 4 + time * 2.4 + strand * Math.PI;
      return {
        x: Math.cos(angle) * radius,
        y,
        z: Math.sin(angle) * radius,
        a: 0.62 + 0.34 * (0.5 + 0.5 * Math.sin(time * 2.2 + index * 0.7)),
        s: 1.7 + 0.35 * Math.sin(time * 3 + index),
        c: strand === 0 ? palette.vendor : palette.provider,
      };
    }
    case "verifying": {
      const ring = index % 2;
      const angle = progress * TAU * 2 + time * (ring ? -1.9 : 1.9) + (ring ? 0.5 : 0);
      const radius = 0.84;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const tilt = ring ? 0.62 : -0.62;
      const cos = Math.cos(tilt);
      const sin = Math.sin(tilt);
      return {
        x,
        y: -z * sin,
        z: z * cos,
        a: 0.42 + 0.5 * (0.5 + 0.5 * Math.sin(time * 2.6 + ring * Math.PI)),
        s: 1.6 + 0.5 * (0.5 + 0.5 * Math.sin(time * 1.7 + ring)),
        c: ring === 0 ? palette.vendor : palette.provider,
      };
    }
    case "slow_warn": {
      const radius = 0.82 * (1 + 0.065 * Math.sin(time * 0.9));
      const highlight = index % 5 === 0 || Math.abs(seed.fy) < 0.2;
      const glimmer = 0.5 + 0.5 * Math.sin(time * 1.3 + index * 0.5);
      return {
        x: seed.fx * radius,
        y: seed.fy * radius,
        z: seed.fz * radius,
        a: highlight ? 0.72 + glimmer * 0.28 : 0.24 + seed.rand * 0.3,
        s: highlight ? 1.8 + glimmer * 0.9 : 1.05 + seed.rand * 0.4,
        c: highlight ? palette.amber : palette.base,
      };
    }
    case "stalled":
    case "failed": {
      const scatter = 0.7 + seed.rand * 0.56;
      const jitter = (seed.rand - 0.5) * 0.18;
      return {
        x: seed.fx * scatter + jitter,
        y: seed.fy * scatter + jitter,
        z: seed.fz * scatter + jitter,
        a: 0.22 + seed.rand * 0.4,
        s: 1.0 + seed.rand * 0.7,
        c: state === "failed" ? palette.crimson : palette.amber,
      };
    }
    case "completed": {
      const angle = progress * TAU;
      const radius = 0.9 + 0.018 * Math.sin(index * 2.7);
      return {
        x: Math.cos(angle) * radius,
        y: (seed.rand - 0.5) * 0.06,
        z: Math.sin(angle) * radius,
        a: 0.3 + seed.rand * 0.18,
        s: 1.25 + seed.rand * 0.35,
        c: mix(palette.vendor, GRAY, 0.35),
      };
    }
  }
}

/* ------------------------------------------------------------------ *
 * Per-canvas instance
 * ------------------------------------------------------------------ */

interface Projected {
  x: number;
  y: number;
  z: number;
  a: number;
  s: number;
  c: Rgb;
}

class ParticleOrb {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly key: string;

  private state: OrbState;
  private vendor: OrbVendor;
  private provider = "";
  private palette: Palette;

  private dots: Dot[];
  private size = 44;
  private dpr = 0;
  private time = 0;
  private rot = 0;
  private speed = 0;

  constructor(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
    this.canvas = canvas;
    this.ctx = ctx;
    this.key = canvas.dataset.orbKey ?? "";
    this.state = normalizeOrbState(canvas.dataset.orbState ?? "") ?? "queued";
    this.vendor = vendorFrom(canvas.dataset.orbVendor ?? "codex");
    this.provider = canvas.dataset.orbProvider ?? "";
    this.palette = this.buildPalette();

    const snapshot = this.key ? snapshots.get(this.key) : undefined;
    if (snapshot) {
      this.time = snapshot.time;
      this.rot = snapshot.rot;
      this.speed = SPEEDS[this.state];
      this.dots = snapshot.dots.map((dot) => ({ ...dot }));
    } else {
      this.speed = SPEEDS[this.state];
      this.dots = SEEDS.map((_, index) => {
        const target = targetFor(this.state, this.palette, index, 0);
        return {
          x: target.x,
          y: target.y,
          z: target.z,
          a: target.a,
          s: target.s,
          r: target.c[0],
          g: target.c[1],
          b: target.c[2],
        };
      });
    }
  }

  private buildPalette(): Palette {
    const vendor = hexToRgb(VENDOR_COLORS[this.vendor]);
    const providerHex = this.provider ? PROVIDER_COLORS[this.provider] : undefined;
    const provider = providerHex ? hexToRgb(providerHex) : vendor;
    return {
      vendor,
      provider,
      base: mix(vendor, GRAY, 0.58),
      dim: mix(vendor, GRAY, 0.74),
      amber: mix(AMBER_RGB, WHITE_RGB, 0.08),
      crimson: mix(CRIMSON_RGB, WHITE_RGB, 0.06),
      highlight: mix(vendor, WHITE_RGB, 0.35),
    };
  }

  private readState(): void {
    const state = normalizeOrbState(this.canvas.dataset.orbState ?? "");
    const vendor = vendorFrom(this.canvas.dataset.orbVendor ?? this.vendor);
    const provider = this.canvas.dataset.orbProvider ?? "";
    if (state === this.state && vendor === this.vendor && provider === this.provider) return;
    this.state = state ?? this.state;
    this.vendor = vendor;
    this.provider = provider;
    this.palette = this.buildPalette();
  }

  private measure(): void {
    const rect = this.canvas.getBoundingClientRect();
    const fallback = Number(this.canvas.dataset.orbSize ?? 44);
    const size = Math.max(16, Math.min(120, Math.round(rect.width || fallback)));
    const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
    if (size === this.size && dpr === this.dpr) return;
    this.size = size;
    this.dpr = dpr;
    this.canvas.width = Math.round(size * dpr);
    this.canvas.height = Math.round(size * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private apply(dt: number, snap = false): void {
    const k = snap ? 1 : Math.min(0.34, dt * 9);
    for (let index = 0; index < this.dots.length; index += 1) {
      const dot = this.dots[index] as Dot;
      const target = targetFor(this.state, this.palette, index, this.time);
      dot.x += (target.x - dot.x) * k;
      dot.y += (target.y - dot.y) * k;
      dot.z += (target.z - dot.z) * k;
      dot.a += (target.a - dot.a) * k;
      dot.s += (target.s - dot.s) * k;
      dot.r += (target.c[0] - dot.r) * k;
      dot.g += (target.c[1] - dot.g) * k;
      dot.b += (target.c[2] - dot.b) * k;
    }
  }

  private draw(): void {
    const ctx = this.ctx;
    const size = this.size;
    const center = size / 2;
    const radius = size * 0.34;
    ctx.clearRect(0, 0, size, size);

    if (this.state === "executing" || this.state === "verifying") {
      const accent = this.state === "executing" ? this.palette.provider : this.palette.vendor;
      const sweep = this.time * 1.8 + (this.state === "verifying" ? 1.2 : 0);
      ctx.beginPath();
      ctx.arc(center, center, radius * 0.92, sweep, sweep + 1.7);
      ctx.strokeStyle = `rgba(${accent[0]}, ${accent[1]}, ${accent[2]}, 0.34)`;
      ctx.lineWidth = Math.max(1, size / 56);
      ctx.stroke();
    }

    const cosYaw = Math.cos(this.rot);
    const sinYaw = Math.sin(this.rot);
    const cosPitch = Math.cos(TILT);
    const sinPitch = Math.sin(TILT);
    const projected: Projected[] = [];

    for (const dot of this.dots) {
      const x1 = dot.x * cosYaw - dot.z * sinYaw;
      const z1 = dot.x * sinYaw + dot.z * cosYaw;
      const y1 = dot.y * cosPitch - z1 * sinPitch;
      const z2 = dot.y * sinPitch + z1 * cosPitch;
      const perspective = FOCAL / (FOCAL - z2);
      projected.push({
        x: center + x1 * perspective * radius,
        y: center + y1 * perspective * radius,
        z: z2,
        a: dot.a,
        s: dot.s,
        c: [dot.r, dot.g, dot.b],
      });
    }

    projected.sort((left, right) => left.z - right.z);
    const scale = size / 44;

    for (const point of projected) {
      const depth = Math.max(0, Math.min(1, (point.z + 1.15) / 2.3));
      const alpha = point.a * (0.28 + 0.72 * depth);
      if (alpha <= 0.015) continue;
      const dotRadius = Math.max(0.45, point.s * scale * (0.55 + 0.5 * depth));
      ctx.globalAlpha = Math.min(1, alpha);
      ctx.fillStyle = `rgb(${Math.round(point.c[0])}, ${Math.round(point.c[1])}, ${Math.round(point.c[2])})`;
      ctx.beginPath();
      ctx.arc(point.x, point.y, dotRadius, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private persist(): void {
    if (!this.key) return;
    snapshots.set(this.key, {
      state: this.state,
      time: this.time,
      rot: this.rot,
      dots: this.dots.map((dot) => ({ ...dot })),
    });
    if (snapshots.size > 240) {
      const oldest = snapshots.keys().next().value;
      if (typeof oldest === "string" && oldest !== this.key) snapshots.delete(oldest);
    }
  }

  prime(): void {
    this.measure();
    this.draw();
    this.persist();
  }

  step(dt: number): void {
    this.readState();
    this.measure();
    this.time += dt;
    const desired = SPEEDS[this.state] ?? 0.2;
    this.speed += (desired - this.speed) * Math.min(1, dt * 2.4);
    this.rot += this.speed * dt;
    this.apply(dt);
    this.draw();
    this.persist();
  }

  redraw(): void {
    this.readState();
    this.measure();
    this.apply(0.016);
    this.draw();
  }
}

/* ------------------------------------------------------------------ *
 * Shared RAF manager
 * ------------------------------------------------------------------ */

const instances = new Set<ParticleOrb>();
const mounted = new WeakSet<HTMLCanvasElement>();
let frameHandle = 0;
let lastTick = 0;
let listening = false;

const reducedMotion =
  typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;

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
    const instance = new ParticleOrb(canvas, ctx);
    instances.add(instance);
    instance.prime();
  }
  schedule();
}

export function orbCount(): number {
  return instances.size;
}
