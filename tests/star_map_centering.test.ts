// Fix 3: the Star Map must use ONE real measured width for both the layout and
// the SVG. A baked `|| 440` fallback shifted every orb right inside narrow aux
// panes (~320–400px) while the SVG kept the true element rect.
/// <reference lib="dom" />

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  computeStarMapLayout,
  starLayoutStaysInside,
  STAR_BRAIN_SIZE,
  STAR_ACTIVE_SIZE,
  type StarMapLayout,
} from "../ui/src/cockpit/topoLayout";

const WIDTHS = [320, 360, 400, 440, 520] as const;
const EPSILON = 0.5;

function layoutAt(width: number): StarMapLayout {
  return computeStarMapLayout({
    width,
    brain: { id: "brain", tier: "brain" },
    active: [{ id: "child", tier: "active", dependsOn: ["brain"] }],
  });
}

function read(relative: string): string {
  return fs.readFileSync(path.join(process.cwd(), relative), "utf8");
}

/**
 * On-screen centre of a placed orb.
 *
 * `.gi-star-brain`, `.gi-star-node` and `.gi-star-gem` all use
 * `transform: translate(-50%, -50%)`, so the layout `x` IS the rendered centre
 * (the DOM box spans `x - size/2 … x + size/2`). The bug was a layout width
 * larger than the real canvas, which pushed that centre right of `width / 2`.
 */
function centerXOf(node: { x: number; size: number }): number {
  const left = node.x - node.size / 2; // translate(-50%) paints from here
  return left + node.size / 2;
}

test("the Brain orb is dead-centre at 320/360/400/440/520", () => {
  for (const width of WIDTHS) {
    const layout = layoutAt(width);
    const brain = layout.nodes.find((node) => node.tier === "brain");
    assert.ok(brain, `missing Brain at ${width}`);
    assert.equal(brain!.size, STAR_BRAIN_SIZE);
    const center = centerXOf(brain!);
    assert.ok(
      Math.abs(center - width / 2) <= EPSILON,
      `Brain centre at ${width}px must equal width/2 (got ${center})`,
    );
    // Its box is symmetric around the canvas midpoint.
    assert.ok(Math.abs(center - brain!.size / 2 - (width / 2 - brain!.size / 2)) <= EPSILON);
  }
});

test("a single-child column is dead-centre at every aux-pane width", () => {
  for (const width of WIDTHS) {
    const layout = layoutAt(width);
    const child = layout.nodes.find((node) => node.id === "child");
    assert.ok(child, `missing child at ${width}`);
    assert.equal(child!.size, STAR_ACTIVE_SIZE);
    const center = centerXOf(child!);
    assert.ok(
      Math.abs(center - width / 2) <= EPSILON,
      `child centre at ${width}px must equal width/2 (got ${center})`,
    );
    // A single child also lines up under its parent, not offset right.
    const brain = layout.nodes.find((node) => node.tier === "brain")!;
    assert.ok(
      Math.abs(center - centerXOf(brain)) <= EPSILON,
      `child must sit under the Brain at ${width}px`,
    );
  }
});

test("layout width is echo'd exactly, never rounded up to a 440 fallback", () => {
  for (const width of WIDTHS) {
    const layout = layoutAt(width);
    assert.equal(
      layout.width,
      width,
      "the layout must own the exact measured width so the viewBox can match",
    );
    assert.equal(layout.safe.left, layout.margin);
    assert.equal(layout.safe.right, width - layout.margin);
  }
});

test("miniTopo measures once and shares that width with computeStarMapLayout + the SVG", () => {
  const source = read("ui/src/cockpit/miniTopo.ts");

  // The old baked fallback must be gone.
  assert.doesNotMatch(
    source,
    /clientWidth \|\| this\.root\.clientWidth \|\| 440/,
    "the 440px fallback caused the right shift and must not return",
  );

  // A tracked measurement, fed by ResizeObserver contentRect.
  assert.match(source, /private measuredWidth = 0/);
  assert.match(source, /private lastLayoutWidth = 0/);
  assert.match(source, /entry\.contentRect\.width|entries\[0\]\?\.contentRect\?\.width/);
  assert.match(source, /private measureWidth\(/);
  assert.match(source, /this\.canvasEl\.getBoundingClientRect\(\)/);
  assert.match(source, /const rootRect = this\.root\.getBoundingClientRect\(\)/);

  // A sub-pixel width change triggers a rAF relayout.
  assert.match(
    source,
    /Math\.abs\(width - this\.lastLayoutWidth\) < 1/,
  );
  assert.match(source, /private scheduleRelayout\(\)/);
  assert.match(source, /window\.requestAnimationFrame/);

  // One width feeds both the layout and the SVG.
  assert.match(source, /const width = this\.measuredWidth/);
  assert.match(source, /computeStarMapLayout\(\{\s*\n\s*width,/);
  // The SVG reads the layout width verbatim (never a re-measured/rounded rect,
  // which diverged from the orbs below the old 220px clamp).
  assert.match(source, /const width = layout\.width/);
  assert.match(source, /this\.svg\.setAttribute\("width", String\(width\)\)/);
  assert.match(source, /viewBox", `0 0 \$\{width\}/);

  // Hidden first paint must defer, never lock in a guessed width.
  assert.match(source, /if \(width <= 0\) \{[\s\S]*?scheduleRelayout\(\);/);
});

test("sub-220px widths keep layout and SVG viewBox identical", () => {
  // The old `Math.max(220, …)` clamp made `layout.width` (and every orb x) 220
  // while the renderer's viewBox used the real ~180px rect: tethers and orbs
  // diverged. Below the old floor, the layout must echo the measured width.
  for (const width of [160, 180, 200, 219]) {
    const layout = layoutAt(width);
    assert.equal(
      layout.width,
      width,
      `the layout must echo the exact ${width}px measurement`,
    );
    const brain = layout.nodes.find((node) => node.tier === "brain")!;
    assert.ok(
      Math.abs(centerXOf(brain) - width / 2) <= EPSILON,
      `Brain centre at ${width}px must equal width/2`,
    );
    const child = layout.nodes.find((node) => node.id === "child")!;
    assert.ok(
      Math.abs(centerXOf(child) - width / 2) <= EPSILON,
      `child centre at ${width}px must equal width/2`,
    );
    assert.equal(starLayoutStaysInside(layout), true, `clipping at ${width}px`);
  }

  // Even at widths where the 84px caption cannot fit, the width contract must
  // hold: whatever the layout computes, the SVG renders at that same width.
  for (const width of [100, 120, 140]) {
    assert.equal(layoutAt(width).width, width);
  }

  // A hidden first paint (0) is the only case that may fall back; a real
  // measurement is never rounded or floored into a different coordinate space.
  assert.equal(layoutAt(0).width, 360);
});

test("star map containers declare no asymmetric padding/margin for positioned orbs", () => {
  const css = read("ui/src/cockpit/cockpit.css");
  const canvas = /\.gi-star-canvas \{([\s\S]*?)\}/.exec(css)?.[1] ?? "";
  assert.ok(canvas.length > 0, ".gi-star-canvas rules must exist");
  assert.doesNotMatch(canvas, /padding-(?:left|right)\s*:/);
  assert.doesNotMatch(canvas, /margin-(?:left|right)\s*:/);
  assert.doesNotMatch(canvas, /\bpadding\s*:/);
  assert.doesNotMatch(canvas, /\bmargin\s*:/);
  assert.match(canvas, /width:\s*100%/);
  assert.match(canvas, /box-sizing:\s*border-box/);

  const map = /\.gi-star-map \{([\s\S]*?)\}/.exec(css)?.[1] ?? "";
  assert.doesNotMatch(map, /margin-(?:left|right)\s*:/);

  const stage = /\.gi-star-stage \{([\s\S]*?)\}/.exec(css)?.[1] ?? "";
  if (stage) {
    assert.doesNotMatch(stage, /padding-(?:left|right)\s*:/);
  }
});
