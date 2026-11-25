import type { OrbStage } from "./orbs";

export interface FlowJobLike {
  id: string;
  parentJobId: string;
  rootJobId: string;
  dependsOn: string[];
  attemptCount: number | null;
  status: string;
  phase: string;
  createdAt: number | null;
  elapsedSec: number | null;
}

export interface FlowNode<T extends FlowJobLike = FlowJobLike> {
  id: string;
  latest: T;
  attempts: T[];
  attemptCount: number;
  elapsedSec: number;
  dependsOn: string[];
  depth: number;
  stage: OrbStage;
  activityLabel: string;
  stageProgress: number;
  idleSec: number;
  lastActivityAt: number | null;
}

export type FlowEdgeState = "active" | "done" | "blocked" | "idle";
export type FlowEdgeKind = "dispatch" | "dependency";

export interface FlowEdge {
  id: string;
  source: string;
  target: string;
  kind: FlowEdgeKind;
  state: FlowEdgeState;
}

export interface FlowGraph<T extends FlowJobLike = FlowJobLike> {
  nodes: FlowNode<T>[];
  edges: FlowEdge[];
}

interface NodeDecoration {
  stage: OrbStage;
  activityLabel: string;
  stageProgress: number;
  idleSec: number;
  lastActivityAt: number | null;
}

export const AGY_ROOT_ID = "__agy_root__";
const PHASE_ORDER = ["explore", "plan", "execute", "review", "verify", "other"];

function nodeStatus(status: string): FlowEdgeState {
  if (status === "running") return "active";
  if (status === "completed" || status === "done" || status === "success") return "done";
  if (status === "failed" || status === "timed_out" || status === "canceled" || status === "interrupted") {
    return "blocked";
  }
  return "idle";
}

function rootFor<T extends FlowJobLike>(job: T, jobsById: ReadonlyMap<string, T>): string {
  const explicit = job.rootJobId.trim();
  if (explicit) return explicit;
  let current = job;
  const visited = new Set<string>([job.id]);
  while (current.parentJobId && !visited.has(current.parentJobId)) {
    visited.add(current.parentJobId);
    const parent = jobsById.get(current.parentJobId);
    if (!parent) return current.parentJobId;
    current = parent;
  }
  return current.id;
}

function latestAttempt<T extends FlowJobLike>(attempts: readonly T[]): T {
  return [...attempts].sort((left, right) => {
    const attemptDiff = (right.attemptCount ?? 0) - (left.attemptCount ?? 0);
    if (attemptDiff !== 0) return attemptDiff;
    return (right.createdAt ?? 0) - (left.createdAt ?? 0);
  })[0] as T;
}

function computeDepths(nodes: readonly FlowNode<FlowJobLike>[]): Map<string, number> {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const depths = new Map<string, number>();
  const visiting = new Set<string>();

  const visit = (id: string): number => {
    const cached = depths.get(id);
    if (cached !== undefined) return cached;
    const node = byId.get(id);
    if (!node || visiting.has(id)) return 0;
    visiting.add(id);
    const dependencies = node.dependsOn.filter((dependency) => dependency !== id && byId.has(dependency));
    const depth = dependencies.length ? 1 + Math.max(...dependencies.map(visit)) : 0;
    visiting.delete(id);
    depths.set(id, depth);
    return depth;
  };

  for (const node of nodes) visit(node.id);
  return depths;
}

function phaseRank(phase: string): number {
  const index = PHASE_ORDER.indexOf(phase.toLowerCase());
  return index === -1 ? PHASE_ORDER.length - 1 : index;
}

export function buildFlowGraph<T extends FlowJobLike>(
  jobs: readonly T[],
  decorations: ReadonlyMap<string, NodeDecoration> = new Map(),
): FlowGraph<T> {
  const jobsById = new Map(jobs.map((job) => [job.id, job]));
  const chains = new Map<string, T[]>();
  for (const job of jobs) {
    const root = rootFor(job, jobsById);
    const chain = chains.get(root) ?? [];
    chain.push(job);
    chains.set(root, chain);
  }

  const originalToNode = new Map<string, string>();
  for (const [root, attempts] of chains) {
    for (const attempt of attempts) originalToNode.set(attempt.id, root);
  }

  const nodes: FlowNode<T>[] = [];
  for (const [root, attempts] of chains) {
    const latest = latestAttempt(attempts);
    const decoration = decorations.get(latest.id) ?? decorations.get(root);
    const explicitAttempts = attempts.reduce((maximum, attempt) => Math.max(maximum, attempt.attemptCount ?? 0), 0);
    const attemptCount = Math.max(attempts.length, explicitAttempts, 1);
    const dependsOn = [
      ...new Set(
        latest.dependsOn
          .map((dependency) => originalToNode.get(dependency) ?? dependency)
          .filter((dependency) => dependency !== root),
      ),
    ];
    nodes.push({
      id: root,
      latest,
      attempts: [...attempts].sort((left, right) => (left.createdAt ?? 0) - (right.createdAt ?? 0)),
      attemptCount,
      elapsedSec: attempts.reduce((total, attempt) => total + Math.max(0, attempt.elapsedSec ?? 0), 0),
      dependsOn,
      depth: 0,
      stage: decoration?.stage ?? "idle",
      activityLabel: decoration?.activityLabel ?? "",
      stageProgress: decoration?.stageProgress ?? 1,
      idleSec: decoration?.idleSec ?? 0,
      lastActivityAt: decoration?.lastActivityAt ?? null,
    });
  }

  const depths = computeDepths(nodes);
  for (const node of nodes) node.depth = depths.get(node.id) ?? 0;
  nodes.sort((left, right) => {
    const depthDiff = left.depth - right.depth;
    if (depthDiff !== 0) return depthDiff;
    const phaseDiff = phaseRank(left.latest.phase) - phaseRank(right.latest.phase);
    if (phaseDiff !== 0) return phaseDiff;
    return (right.latest.createdAt ?? 0) - (left.latest.createdAt ?? 0);
  });

  const nodeIds = new Set(nodes.map((node) => node.id));
  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  const edges: FlowEdge[] = [];
  const seenEdges = new Set<string>();
  for (const node of nodes) {
    const visibleDependencies = node.dependsOn.filter((dependency) => nodeIds.has(dependency));
    if (visibleDependencies.length === 0) {
      const dispatchId = `${AGY_ROOT_ID}->${node.id}`;
      edges.push({
        id: dispatchId,
        source: AGY_ROOT_ID,
        target: node.id,
        kind: "dispatch",
        state: nodeStatus(node.latest.status),
      });
      seenEdges.add(dispatchId);
    }
    for (const dependency of visibleDependencies) {
      const id = `${dependency}->${node.id}`;
      if (seenEdges.has(id)) continue;
      seenEdges.add(id);
      const targetState = nodeStatus(node.latest.status);
      const sourceState = nodeStatus(nodesById.get(dependency)?.latest.status ?? "");
      const state: FlowEdgeState =
        targetState === "blocked"
          ? "blocked"
          : targetState === "active" || sourceState === "active"
            ? "active"
            : targetState === "done"
              ? "done"
              : "idle";
      edges.push({ id, source: dependency, target: node.id, kind: "dependency", state });
    }
  }

  return { nodes, edges };
}

export interface FlowRouter {
  schedule(): void;
  dispose(): void;
}

export function mountFlowRouter(
  stage: HTMLElement,
  edges: readonly FlowEdge[],
): FlowRouter {
  const svg = stage.querySelector<SVGSVGElement>(".flow-lines");
  const paths = new Map<string, SVGPathElement>();
  if (svg) {
    svg.querySelectorAll("path.flow-edge").forEach((path) => path.remove());
    for (const edge of edges) {
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("class", `flow-edge edge-${edge.state} edge-${edge.kind}`);
      path.dataset.edgeId = edge.id;
      svg.append(path);
      paths.set(edge.id, path);
    }
  }

  let frame = 0;
  let disposed = false;

  const portPosition = (nodeId: string, kind: "entry" | "exit"): { x: number; y: number } | null => {
    const ports = stage.querySelectorAll<HTMLElement>("[data-port-node][data-port-kind]");
    for (const port of ports) {
      if (port.dataset.portNode !== nodeId || port.dataset.portKind !== kind) continue;
      const stageRect = stage.getBoundingClientRect();
      const portRect = port.getBoundingClientRect();
      return {
        x: portRect.left - stageRect.left + portRect.width / 2,
        y: portRect.top - stageRect.top + portRect.height / 2,
      };
    }
    return null;
  };

  const route = (): void => {
    frame = 0;
    if (disposed || !svg) return;
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    const vertical = stage.clientWidth < 720;
    svg.setAttribute("viewBox", `0 0 ${Math.max(1, width)} ${Math.max(1, height)}`);

    for (const edge of edges) {
      const path = paths.get(edge.id);
      if (!path) continue;
      const start = portPosition(edge.source, "exit");
      const end = portPosition(edge.target, "entry");
      if (!start || !end) {
        path.setAttribute("d", "");
        continue;
      }
      if (vertical) {
        const offset = end.y - start.y;
        const direction = offset < 0 ? -1 : 1;
        const bend = Math.min(92, Math.max(26, Math.abs(offset)) * 0.48) * direction;
        path.setAttribute(
          "d",
          `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} C ${start.x.toFixed(2)} ${(start.y + bend).toFixed(2)}, ${end.x.toFixed(2)} ${(end.y - bend).toFixed(2)}, ${end.x.toFixed(2)} ${end.y.toFixed(2)}`,
        );
      } else {
        const offset = end.x - start.x;
        const direction = offset < 0 ? -1 : 1;
        const bend = Math.min(132, Math.max(34, Math.abs(offset)) * 0.5) * direction;
        path.setAttribute(
          "d",
          `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} C ${(start.x + bend).toFixed(2)} ${start.y.toFixed(2)}, ${(end.x - bend).toFixed(2)} ${end.y.toFixed(2)}, ${end.x.toFixed(2)} ${end.y.toFixed(2)}`,
        );
      }
    }
  };

  const schedule = (): void => {
    if (disposed || frame !== 0) return;
    frame = window.requestAnimationFrame(route);
  };

  const observer = new ResizeObserver(schedule);
  observer.observe(stage);
  if (svg) observer.observe(svg);
  window.addEventListener("resize", schedule);
  schedule();

  return {
    schedule,
    dispose(): void {
      disposed = true;
      if (frame !== 0) window.cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", schedule);
    },
  };
}
