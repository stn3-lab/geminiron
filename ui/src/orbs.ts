export type OrbEngine = "agy" | "codex" | "claude";
export type OrbStage = "idle" | "preparing" | "thinking" | "working" | "verifying" | "done" | "blocked";
export type OrbSize = 34 | 48 | 62;

export interface OrbOptions {
  size?: OrbSize;
  slow?: boolean;
}

let orbSequence = 0;

export function normalizeEngine(value: string): OrbEngine {
  const engine = value.trim().toLowerCase();
  if (engine === "agy" || engine === "orchestrator" || engine === "antigravity") return "agy";
  if (engine === "claude") return "claude";
  return "codex";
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

function stageLayer(stage: OrbStage, clipId: string): string {
  if (stage === "idle") {
    return `
      <g class="orb-constellation">
        <circle cx="18" cy="23" r="1.15"/>
        <circle cx="47" cy="18" r="0.9"/>
        <circle cx="50" cy="43" r="1.2"/>
        <circle cx="16" cy="44" r="0.85"/>
        <circle cx="32" cy="11" r="0.7"/>
      </g>`;
  }

  if (stage === "preparing" || stage === "thinking") {
    return `
      <g class="orb-meridian">
        <ellipse class="orb-ring orb-ring-a" cx="32" cy="32" rx="26" ry="11"/>
        <ellipse class="orb-ring orb-ring-b" cx="32" cy="32" rx="11" ry="26"/>
        <circle class="orb-orbit-dot orb-orbit-dot-a" cx="57" cy="30" r="1.7"/>
        <circle class="orb-orbit-dot orb-orbit-dot-b" cx="31" cy="6" r="1.2"/>
      </g>`;
  }

  if (stage === "working") {
    return `
      <g class="orb-plasma" clip-path="url(#${clipId})">
        <ellipse class="orb-plasma-field orb-plasma-field-a" cx="32" cy="27" rx="27" ry="9"/>
        <ellipse class="orb-plasma-field orb-plasma-field-b" cx="31" cy="36" rx="21" ry="6"/>
        <path class="orb-horizon" d="M 10 33 C 18 23, 27 42, 38 31 S 52 20, 57 31"/>
      </g>
      <g class="orb-sparks">
        <circle class="orb-spark orb-spark-a" cx="53" cy="18" r="1.35"/>
        <circle class="orb-spark orb-spark-b" cx="12" cy="39" r="1.05"/>
        <circle class="orb-spark orb-spark-c" cx="44" cy="52" r="0.8"/>
      </g>`;
  }

  if (stage === "verifying") {
    return `
      <g class="orb-verifier">
        <circle class="orb-precision-ring orb-precision-ring-a" cx="32" cy="32" r="22"/>
        <circle class="orb-precision-ring orb-precision-ring-b" cx="32" cy="32" r="16"/>
        <path class="orb-verifier-tick" d="M 18 32 H 23 M 41 32 H 46 M 32 18 V 23 M 32 41 V 46"/>
      </g>`;
  }

  if (stage === "done") {
    return `<path class="orb-check" d="M 20 32.5 L 28.5 41 L 45 23.5"/>`;
  }

  return `
    <g class="orb-alert">
      <path class="orb-alert-stem" d="M 32 19 V 35"/>
      <circle class="orb-alert-dot" cx="32" cy="43" r="2.2"/>
    </g>`;
}

export function renderOrb(stage: OrbStage, engine: OrbEngine, options: OrbOptions = {}): string {
  const size = options.size ?? 34;
  const slow = options.slow === true;
  const id = `orb-${++orbSequence}`;
  const bodyId = `${id}-body`;
  const rimId = `${id}-rim`;
  const auraId = `${id}-aura`;
  const blurId = `${id}-blur`;
  const clipId = `${id}-clip`;
  return `
    <span class="agent-orb orb-engine-${engine} orb-stage-${stage} orb-size-${size}${slow ? " is-slow" : ""}" data-orb-stage="${stage}" data-orb-engine="${engine}" aria-hidden="true">
      <svg class="orb-svg" viewBox="0 0 64 64" focusable="false">
        <defs>
          <radialGradient id="${bodyId}" cx="34%" cy="27%" r="76%">
            <stop class="orb-stop-a" offset="0%"/>
            <stop class="orb-stop-b" offset="56%"/>
            <stop class="orb-stop-c" offset="100%"/>
          </radialGradient>
          <linearGradient id="${rimId}" x1="8" y1="7" x2="56" y2="58" gradientUnits="userSpaceOnUse">
            <stop class="orb-rim-a" offset="0%"/>
            <stop class="orb-rim-b" offset="52%"/>
            <stop class="orb-rim-c" offset="100%"/>
          </linearGradient>
          <radialGradient id="${auraId}">
            <stop class="orb-aura-a" offset="0%"/>
            <stop class="orb-aura-b" offset="100%"/>
          </radialGradient>
          <filter id="${blurId}" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="2.6"/>
          </filter>
          <clipPath id="${clipId}">
            <circle cx="32" cy="32" r="22"/>
          </clipPath>
        </defs>
        <circle class="orb-aura" cx="32" cy="32" r="29" fill="url(#${auraId})"/>
        <circle class="orb-slow-halo" cx="32" cy="32" r="26"/>
        <circle class="orb-shell-shadow" cx="32" cy="33" r="23"/>
        <circle class="orb-body" cx="32" cy="32" r="22" fill="url(#${bodyId})"/>
        <circle class="orb-rim" cx="32" cy="32" r="22.5" fill="none" stroke="url(#${rimId})"/>
        <ellipse class="orb-gloss" cx="25" cy="21" rx="9" ry="4.5"/>
        <g class="orb-breath">
          <circle class="orb-core" cx="32" cy="32" r="13"/>
          <circle class="orb-core-bloom" cx="32" cy="32" r="12" filter="url(#${blurId})"/>
        </g>
        ${stageLayer(stage, clipId)}
      </svg>
    </span>`;
}
