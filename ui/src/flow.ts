import type { OrbState } from "./orbs";
import { vendorColor } from "./orbs";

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
  orbState: OrbState;
  activityLabel: string;
  stageProgress: number;
  idleSec: number;
  lastActivityAt: number | null;
}

export type FlowEdgeState = "active" | "done" | "blocked" | "warn" | "idle";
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
  orbState: OrbState;
  activityLabel: string;
  stageProgress: number;
  idleSec: number;
  lastActivityAt: number | null;
}

export const AGY_ROOT_ID = "__agy_root__";
const PHASE_ORDER = ["explore", "plan", "execute", "review", "verify", "other"];

function nodeStatus(status: string): FlowEdgeState {
  if (status === "running") return "active";
  if (status === "queued" || status === "pending" || status === "starting") return "idle";
  if (status === "completed" || status === "done" || status === "success") return "done";
  if (status === "failed" || status === "timed_out" || status === "canceled" || status === "interrupted") {
    return "blocked";
  }
  return "idle";
}

function edgeStateFor(node: FlowNode<FlowJobLike>): FlowEdgeState {
  if (node.orbState === "slow_warn") return "warn";
  if (node.orbState === "stalled" || node.orbState === "failed") return "blocked";
  return nodeStatus(node.latest.status);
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
    const parentNode = latest.parentJobId ? originalToNode.get(latest.parentJobId) : undefined;
    if (parentNode && parentNode !== root && !dependsOn.includes(parentNode)) {
      dependsOn.push(parentNode);
    }
    nodes.push({
      id: root,
      latest,
      attempts: [...attempts].sort((left, right) => (left.createdAt ?? 0) - (right.createdAt ?? 0)),
      attemptCount,
      elapsedSec: attempts.reduce((total, attempt) => total + Math.max(0, attempt.elapsedSec ?? 0), 0),
      dependsOn,
      depth: 0,
      orbState: decoration?.orbState ?? "queued",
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
        state: edgeStateFor(node),
      });
      seenEdges.add(dispatchId);
    }
    for (const dependency of visibleDependencies) {
      const id = `${dependency}->${node.id}`;
      if (seenEdges.has(id)) continue;
      seenEdges.add(id);
      const targetState = edgeStateFor(node);
      const sourceState = edgeStateFor(nodesById.get(dependency) ?? node);
      const state: FlowEdgeState =
        targetState === "blocked"
          ? "blocked"
          : targetState === "warn"
            ? "warn"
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
  /** Patch edge states in place; only newly added/removed edges touch the DOM. */
  update(edges: readonly FlowEdge[]): void;
  dispose(): void;
}

interface Port {
  x: number;
  y: number;
}

function portKey(nodeId: string, kind: "entry" | "exit"): string {
  return `${nodeId}::${kind}`;
}

/**
 * Vertical cubic-Bezier router for the narrow aux pane. Every edge leaves the
 * bottom port of its source and enters the top port of its target through
 * `C x0,mid x1,mid x1,y1`, so the curves read as sculptural vertical ribbons.
 */
export function mountFlowRouter(stage: HTMLElement, initialEdges: readonly FlowEdge[]): FlowRouter {
  const svg = stage.querySelector<SVGSVGElement>(".flow-lines");
  const paths = new Map<string, SVGPathElement>();
  const beads = new Map<string, SVGPathElement>();
  const kinds = new Map<string, FlowEdgeKind>();
  let edges: readonly FlowEdge[] = initialEdges;

  const createEdge = (edge: FlowEdge): void => {
    if (!svg || paths.has(edge.id)) return;
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("class", `flow-edge flow-edge-${edge.kind} edge-${edge.state}`);
    path.dataset.edgeId = edge.id;
    path.dataset.state = edge.state;
    svg.append(path);
    paths.set(edge.id, path);

    const bead = document.createElementNS("http://www.w3.org/2000/svg", "path");
    bead.setAttribute("class", `flow-bead edge-${edge.state}`);
    bead.dataset.edgeId = edge.id;
    bead.dataset.state = edge.state;
    svg.append(bead);
    beads.set(edge.id, bead);
    kinds.set(edge.id, edge.kind);
  };

  const removeEdge = (edgeId: string): void => {
    paths.get(edgeId)?.remove();
    beads.get(edgeId)?.remove();
    paths.delete(edgeId);
    beads.delete(edgeId);
    kinds.delete(edgeId);
  };

  for (const edge of edges) createEdge(edge);

  let frame = 0;
  let disposed = false;

  const route = (): void => {
    frame = 0;
    if (disposed || !svg) return;
    const stageRect = stage.getBoundingClientRect();
    const width = Math.max(1, stage.clientWidth);
    const height = Math.max(1, stage.clientHeight);
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);

    const ports = new Map<string, Port>();
    const nodes = new Map<string, HTMLElement>();
    stage.querySelectorAll<HTMLElement>("[data-flow-node]").forEach((element) => {
      const nodeId = element.dataset.flowNode;
      if (nodeId) nodes.set(nodeId, element);
    });
    stage.querySelectorAll<HTMLElement>("[data-port-node][data-port-kind]").forEach((port) => {
      const nodeId = port.dataset.portNode;
      const kind = port.dataset.portKind;
      if (!nodeId || (kind !== "entry" && kind !== "exit")) return;
      const rect = port.getBoundingClientRect();
      ports.set(portKey(nodeId, kind), {
        x: rect.left - stageRect.left + rect.width / 2,
        y: rect.top - stageRect.top + rect.height / 2,
      });
    });

    for (const edge of edges) {
      const path = paths.get(edge.id);
      const bead = beads.get(edge.id);
      if (!path) continue;
      const start = ports.get(portKey(edge.source, "exit"));
      const end = ports.get(portKey(edge.target, "entry"));
      if (!start || !end) {
        path.setAttribute("d", "");
        bead?.setAttribute("d", "");
        continue;
      }
      const span = end.y - start.y;
      const mid = span > 12 ? start.y + span * 0.5 : start.y + 36;
      const d = `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} C ${start.x.toFixed(2)} ${mid.toFixed(2)}, ${end.x.toFixed(2)} ${mid.toFixed(2)}, ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
      path.setAttribute("d", d);
      bead?.setAttribute("d", d);

      const target = nodes.get(edge.target);
      const vendor = target?.dataset.vendor;
      const color =
        vendor === "agy" || vendor === "dsh" || vendor === "claude" || vendor === "codex"
          ? vendorColor(vendor)
          : "#8A93A6";
      path.style.setProperty("--edge-color", color);
      bead?.style.setProperty("--edge-color", color);
    }
  };

  const update = (nextEdges: readonly FlowEdge[]): void => {
    const nextIds = new Set(nextEdges.map((edge) => edge.id));
    for (const edgeId of [...paths.keys()]) {
      if (!nextIds.has(edgeId)) removeEdge(edgeId);
    }
    for (const edge of nextEdges) {
      createEdge(edge);
      const path = paths.get(edge.id);
      const bead = beads.get(edge.id);
      const kind = kinds.get(edge.id) ?? edge.kind;
      if (path) {
        path.setAttribute("class", `flow-edge flow-edge-${kind} edge-${edge.state}`);
        path.dataset.state = edge.state;
      }
      if (bead) {
        bead.setAttribute("class", `flow-bead edge-${edge.state}`);
        bead.dataset.state = edge.state;
      }
    }
    edges = nextEdges;
    schedule();
  };

  const schedule = (): void => {
    if (disposed || frame !== 0) return;
    frame = window.requestAnimationFrame(route);
  };

  const observer = new ResizeObserver(schedule);
  observer.observe(stage);
  if (svg) observer.observe(svg);
  stage.querySelectorAll<HTMLElement>(".worker-pill, .origin-node").forEach((element) => observer.observe(element));
  window.addEventListener("resize", schedule);
  if (typeof document !== "undefined" && document.fonts) void document.fonts.ready.then(schedule);
  schedule();

  return {
    schedule,
    update,
    dispose(): void {
      disposed = true;
      if (frame !== 0) window.cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", schedule);
    },
  };
}
