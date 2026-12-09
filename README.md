<p align="center">
  <img src="assets/geminiron-reveal.gif" alt="GeminIron armor suit-up reveal" width="480">
</p>

<h1 align="center">GeminIron</h1>

<p align="center">An orchestration layer for Antigravity that delegates execution to the local coding agents you already have, powered by any LLM.</p>

## What it does

GeminIron keeps Antigravity in the product and architecture control room. Reading code, editing code, and
running tests are handed off to the local coding agents already installed on your machine through one bridge:
`dsh` (DeepSeek Harness, the default), `claude` (Claude Code), or `codex` (Codex CLI), with no opinion about
which model runs underneath.

The trade is deliberate: a small, controlled quality cost in exchange for a very large token and cost
leverage. Antigravity's planning context is expensive and compounds with every turn. A local executor burns
its own cheap context on the file work and returns a bounded summary plus a diff, so you review the outcome
instead of paying to re-read the transcript.

The always-visible **Agent Flow** side panel opens with `open_side_panel` (not a throwaway inline card) and
shares one surface with the live **Context & Usage** view, so architecture decisions, delegated work, and
context pressure stay in the same cockpit.

### One-Prompt Install

Copy this prompt to the agent inside Antigravity (or any coding agent with shell access) and let it install
GeminIron for you.

```text
Install the GeminIron Antigravity plugin on this machine.

1. Prefer the prebuilt release: download the newest geminiron-v*.tar.gz from
   https://github.com/stn3/geminiron/releases/latest and extract it into
   ~/.gemini/config/plugins/geminiron (create the directory first). The archive
   already contains plugin.json, hooks.json, mcp_config.json, dist/, assets/,
   rules/, skills/ and the docs, so it needs no build step.
2. If no release is available or the network is restricted, build from source:
   git clone https://github.com/stn3/geminiron.git
   cd geminiron && npm ci && npm --prefix ui ci
   npm run publish:local
3. Verify that ~/.gemini/config/plugins/geminiron/dist/server.mjs exists and
   that ~/.gemini/antigravity/plugin_data/geminiron/.package-id contains
   com.stn3.geminiron.
4. Tell me to toggle GeminIron off/on in the left sidebar Customizations
   (or restart Antigravity) so the MCP server reloads.
```

Requirements: Antigravity, Node.js 18 or newer, and at least one of `dsh`, `claude`, or `codex` on `PATH`.
`dsh` is the default executor; the others are used when you ask for them, or when a review should run on a
different engine than the implementer. From a source checkout, `npm run publish:local` runs the full
verification gate (typecheck, build, tests) and syncs the runtime plugin into
`~/.gemini/config/plugins/geminiron`; set `GEMINIRON_PLUGIN_DIR` to publish elsewhere.

<details>
<summary>Manual install from a terminal</summary>

```bash
git clone https://github.com/stn3/geminiron.git && cd geminiron
npm ci && npm --prefix ui ci
npm run publish:local
```

</details>

### Everyday use

- **Ship a change** — "Refactor billing to the new pricing API and make the tests pass." Antigravity plans it, dispatches it to `dsh`, and reports the outcome and the diff.
- **Understand a codebase** — "Map where auth lives before we touch anything." A read-only explorer job returns the paths, constraints, and risks.
- **Get a second opinion** — "Have Claude review what Codex just wrote." The reviewer runs on a different engine than the implementer.

### Where you work

GeminIron opens in Antigravity's side panel through `open_side_panel`; the inline dashboard is opt-in with
`open_dashboard`. The panel keeps the task graph, the Brain Orb, and `Context & Usage` telemetry visible
while the delegated work runs.

## Benchmarks / Real-World Impact

GeminIron's promise is leverage: the same work for far fewer of the expensive planning tokens. Numbers below are filled in by the upcoming A/B benchmark, not estimated.

**Token leverage per task** — where the tokens are actually spent.

| Scenario | Antigravity tokens | Local executor tokens | Leverage (AGY ÷ executor) | Notes |
| --- | --- | --- | --- | --- |
| One-line fix | *TBD* | *TBD* | *TBD* | *TBD — next milestone A/B benchmark* |
| Single-module feature | *TBD* | *TBD* | *TBD* | *TBD — next milestone A/B benchmark* |
| Multi-module refactor | *TBD* | *TBD* | *TBD* | *TBD — next milestone A/B benchmark* |
| Read-only exploration | *TBD* | *TBD* | *TBD* | *TBD — next milestone A/B benchmark* |

**Same task, with and without GeminIron** — cost, time, and quality side by side.

| Task | Mode | Cost | Wall time | Quality | Verdict |
| --- | --- | --- | --- | --- | --- |
| Single-module feature | Antigravity does the edits | *TBD* | *TBD* | *TBD* | *TBD — next milestone A/B benchmark* |
| Single-module feature | GeminIron + `dsh` | *TBD* | *TBD* | *TBD* | *TBD — next milestone A/B benchmark* |
| Multi-module refactor | Antigravity does the edits | *TBD* | *TBD* | *TBD* | *TBD — next milestone A/B benchmark* |
| Multi-module refactor | GeminIron + `dsh` | *TBD* | *TBD* | *TBD* | *TBD — next milestone A/B benchmark* |

Quality is scored on the same acceptance checks per task (tests pass, review approved, no out-of-scope changes), so the comparison does not reward speed at the expense of correctness.

## Going deeper

Architecture, environment variables, executor configuration, hook guard, telemetry contract, and build/release instructions live in [DEVELOPMENT.md](DEVELOPMENT.md) — the developer and agent specification.
