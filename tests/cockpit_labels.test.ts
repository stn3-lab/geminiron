// Localized execution-graph run labels: no bare ×N badge remains.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";

import { setLanguage, t } from "../ui/src/i18n";
import { pendingCapsuleMarkup } from "../ui/src/cockpit/miniTopo";
import type { CockpitPendingCompletion } from "../ui/src/cockpit/cockpitContract";

function read(relative: string): string {
  return fs.readFileSync(path.join(process.cwd(), relative), "utf8");
}

test("run badges and attempt pills are localized (2 runs / 2 轮)", () => {
  try {
    setLanguage("en");
    assert.equal(t("graph.runs", { n: 2 }), "2 runs");
    assert.equal(
      t("graph.runsTitle", { n: 2 }),
      "Executed in 2 rounds (including follow-up/resume runs)",
    );
    assert.equal(t("graph.runLabel", { n: 2 }), "Run 2");
    assert.equal(t("popover.attempt", { n: 2 }), "Run 2");

    setLanguage("zh");
    assert.equal(t("graph.runs", { n: 2 }), "2 轮");
    assert.equal(t("graph.runsTitle", { n: 2 }), "共执行 2 轮（含续跑/修复）");
    assert.equal(t("graph.runLabel", { n: 2 }), "第 2 轮");
    assert.equal(t("popover.attempt", { n: 2 }), "第 2 轮");
  } finally {
    setLanguage("zh");
  }
});

test("execution graph and star map use clear labels, never an unexplained ×N", () => {
  const graph = read("ui/src/cockpit/gitGraphView.ts");
  const topo = read("ui/src/cockpit/miniTopo.ts");
  for (const source of [graph, topo]) {
    assert.doesNotMatch(source, /×\$\{[^}]*attempt/i);
    assert.doesNotMatch(source, /`[^`]*×\$\{[^}]*\}[^`]*`/);
  }
  assert.match(graph, /graph\.runs/);
  assert.match(graph, /graph\.runsTitle/);
  assert.match(graph, /graph\.runLabel/);
  assert.match(topo, /graph\.runsTitle/);
  assert.match(topo, /graph\.runs/);
  // The 12px SVG dot no longer carries a redundant micro-label at all.
  assert.doesNotMatch(graph, /gi-lane-attempt/);
});

function pendingItem(id: string, title: string): CockpitPendingCompletion {
  return {
    id,
    jobId: id,
    title,
    executor: "codex",
    completedAt: null,
    wakeDeferredAt: null,
  };
}

test("Star Map pending capsule is prominent, localized, and multi-item actionable", () => {
  try {
    setLanguage("en");
    const single = pendingCapsuleMarkup([pendingItem("a", "Fix the ledger")]);
    assert.match(single, /1 completed · awaiting action/);
    assert.match(single, /Fix the ledger/);
    assert.match(single, /Report to Brain/);
    assert.match(single, /data-pending-act="dismiss"/);
    assert.match(single, /data-star-pending-card/);

    const many = pendingCapsuleMarkup(
      [pendingItem("a", "Fix <b>ledger</b>"), pendingItem("b", "Verify refunds")],
      { expanded: true },
    );
    assert.match(many, /2 completed · awaiting action/);
    assert.match(many, /Fix &lt;b&gt;ledger&lt;\/b&gt;/);
    assert.match(many, /Verify refunds/);
    assert.match(many, /Report all/);
    assert.match(many, /Dismiss all/);
    assert.match(many, /data-pending-all="1"/);
    assert.match(many, /data-pending-act="report"/);
    assert.match(many, /data-pending-act="dismiss"/);

    setLanguage("zh");
    const zh = pendingCapsuleMarkup([pendingItem("a", "修复账本"), pendingItem("b", "复核退款")], {
      expanded: true,
    });
    assert.match(zh, /2 项已完成待处理/);
    assert.match(zh, /全部汇报/);
    assert.match(zh, /全部忽略/);
  } finally {
    setLanguage("zh");
  }
});

test("single-item capsule uses a two-row layout so text never hits the buttons", () => {
  try {
    setLanguage("en");
    const markup = pendingCapsuleMarkup([pendingItem("a", "Fix the ledger")]);
    // Dedicated single-item two-row structure: head (bell + summary + ×) then
    // body (title + Report). The old one-row bar let the summary text slide
    // under the Report pill at ~325px.
    assert.match(markup, /class="gi-star-pending is-single"/);
    assert.match(markup, /gi-star-pending-single-head/);
    assert.match(markup, /gi-star-pending-single-body/);
    const head = markup.slice(markup.indexOf("gi-star-pending-single-head"));
    const body = markup.slice(markup.indexOf("gi-star-pending-single-body"));
    // Row 1 owns the dismiss ×, row 2 owns the Report button — never both in
    // one shared flex line.
    assert.match(head.slice(0, head.indexOf("gi-star-pending-single-body")), /data-pending-act="dismiss"/);
    assert.doesNotMatch(head.slice(0, head.indexOf("gi-star-pending-single-body")), /data-pending-act="report"/);
    assert.match(body, /data-pending-act="report"/);
    assert.doesNotMatch(head, /gi-star-pending-actions/);
    assert.match(markup, /1 completed · awaiting action/);
    assert.match(markup, /Fix the ledger/);

    // Multi-item mode keeps its compact toggle row (no single wrapper).
    const many = pendingCapsuleMarkup([pendingItem("a", "A"), pendingItem("b", "B")]);
    assert.match(many, /class="gi-star-pending is-multi"/);
    assert.doesNotMatch(many, /gi-star-pending-single-head/);
    assert.match(many, /data-pending-toggle/);

    // The narrow-width contract is enforced in CSS: the copy columns truncate
    // and the action buttons never shrink.
    const css = read("ui/src/cockpit/cockpit.css");
    assert.match(css, /\.gi-star-pending-single-head,\s*\n\.gi-star-pending-single-body \{[\s\S]*?min-width: 0/);
    assert.match(
      css,
      /\.gi-star-pending-single \.gi-star-pending-title \{[\s\S]*?min-width: 0;[\s\S]*?text-overflow: ellipsis;[\s\S]*?white-space: nowrap/,
    );
    assert.match(
      css,
      /\.gi-star-pending-single \.gi-star-pending-name \{[\s\S]*?min-width: 0;[\s\S]*?text-overflow: ellipsis;[\s\S]*?white-space: nowrap/,
    );
    assert.match(
      css,
      /\.gi-star-pending-single \.gi-star-pending-dismiss,\s*\n\.gi-star-pending-single \.gi-star-pending-report \{[\s\S]*?flex: 0 0 auto;[\s\S]*?white-space: nowrap/,
    );
  } finally {
    setLanguage("zh");
  }
});
