export type OrbEngine = "agy" | "codex" | "claude";
export type OrbStage =
  | "idle"
  | "preparing"
  | "thinking"
  | "working"
  | "verifying"
  | "done"
  | "blocked";
export type OrbSize = 18 | 34 | 40 | 44 | 48 | 56;

export interface OrbOptions {
  size?: OrbSize;
  slow?: boolean;
}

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

function stageExpression(stage: OrbStage): string {
  if (stage === "preparing" || stage === "thinking") {
    return `<span class="orb-sweep" aria-hidden="true"></span>`;
  }

  if (stage === "working") {
    return `
      <span class="orb-plasma">
        <span class="orb-plasma-wave orb-plasma-wave-a"></span>
        <span class="orb-plasma-wave orb-plasma-wave-b"></span>
      </span>`;
  }

  if (stage === "verifying") {
    return `
      <span class="orb-sonar"></span>
      <span class="orb-sonar orb-sonar-late"></span>`;
  }

  if (stage === "done") {
    return `
      <svg class="orb-check" viewBox="0 0 20 20" focusable="false" aria-hidden="true">
        <path d="M 5.7 10.3 L 8.6 13.1 L 14.5 6.9"/>
      </svg>`;
  }

  if (stage === "blocked") {
    return `<span class="orb-blocked-pip" aria-hidden="true"></span>`;
  }

  return `<span class="orb-quiet-glow" aria-hidden="true"></span>`;
}

export function renderOrb(stage: OrbStage, engine: OrbEngine, options: OrbOptions = {}): string {
  const size = options.size ?? 34;
  const slow = options.slow === true;
  return `
    <span class="agent-orb orb-engine-${engine} orb-stage-${stage} orb-size-${size}${slow ? " is-slow" : ""}" data-orb-stage="${stage}" data-orb-engine="${engine}" aria-hidden="true">
      <span class="orb-ambient"></span>
      <span class="orb-outer-bloom"></span>
      <span class="orb-halo"></span>
      <span class="orb-glass"></span>
      <span class="orb-core-glow"></span>
      <span class="orb-reflection"></span>
      ${stageExpression(stage)}
      <span class="orb-rim"></span>
    </span>`;
}
