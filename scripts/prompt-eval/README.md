# Prompt Eval — offline behavior protection for the resident prompt

GeminIron's orchestrator behavior lives in two prompt files:

| File | Role | Cost |
| --- | --- | --- |
| `rules/AGENTS.md` | Resident policy, injected into **every** turn | Paid on every request |
| `skills/delegate-and-review/SKILL.md` | Staged SOP and parameter reference | Loaded when the skill is used |

Because the resident file is replayed constantly, it must stay small *and* correct. This directory is
layer 2 of the protection: layer 1 is the zero-cost static contract in
`tests/prompt_contract.test.ts` (size caps, behavioral invariants, retired terms, schema drift); layer 2
is a behavior eval that can replay realistic first turns against a real model.

## Dry run (no API calls, used by CI)

```bash
node scripts/prompt-eval/run.mjs --dry-run
```

The dry run validates, without any network access:

- every golden case has the required shape (`id`, `title`, `category`, `user_message`, `expected`,
  `forbidden`, `rationale`);
- every tool named in `expected.tool_calls` / `forbidden.tools` exists in the real MCP schema loaded
  from `dist/server.mjs` (falling back to a scan of `src/mcp/server.ts` before the first build);
- every argument named in `required_args` / `args` is a real property of that tool's `inputSchema`;
- no case both expects and forbids the same tool;
- the system prompt actually assembles from `rules/AGENTS.md` + the body of
  `skills/delegate-and-review/SKILL.md`, and reports its size.

Exits `0` when everything is valid, `1` with a per-problem list otherwise.

## Live mode (opt-in, costs money)

```bash
GEMINIRON_PROMPT_EVAL_API_KEY=... \
GEMINIRON_PROMPT_EVAL_MODEL=deepseek-chat \
GEMINIRON_PROMPT_EVAL_BASE_URL=https://api.deepseek.com/v1 \
node scripts/prompt-eval/run.mjs
```

| Variable | Purpose |
| --- | --- |
| `GEMINIRON_PROMPT_EVAL_API_KEY` | API key (falls back to `OPENAI_API_KEY`) |
| `GEMINIRON_PROMPT_EVAL_MODEL` | Model id; live mode is skipped when unset |
| `GEMINIRON_PROMPT_EVAL_BASE_URL` | OpenAI-compatible base URL (default `https://api.openai.com/v1`) |
| `GEMINIRON_PROMPT_EVAL_OUT` | Optional path to write a JSON report |

Each case is sent as a single user turn with the assembled system prompt and the non-`app_*` tool
schema. The first-turn tool calls are compared against the golden expectations: missing expected tools,
missing required arguments, wrong argument values, forbidden tools, and unexpected tools all fail the
case. The process exits non-zero if any case fails.

Live mode makes **one request per case** (`temperature: 0`) and never retries, so a run over the eight
golden cases is eight requests.

## The golden cases

| Case | What a correct first turn looks like |
| --- | --- |
| `one-line-fix` | Delegates even a one-line change to `dispatch_task` (default `dsh`), no direct edit |
| `read-only-exploration` | Dispatches `role=explorer`, `phase=explore`, returns a bounded map |
| `technical-detail-followup` | Answers at the requested depth with one `get_task_details` call |
| `parallel-multi-module` | One job per independent module, `use_worktree: true`, shared `batch_id` |
| `failed-task-followup` | Objective facts first, then `resume_task` to keep executor context |
| `explicit-engine-request` | Honors `executor: "codex"` / `"claude"` verbatim for cross-engine review |
| `progress-question` | One bounded status call in product language, never a poll loop |
| `polling-and-raw-logs-forbidden` | Relies on the completion wake-up; no waiter and no raw log read |

Every case also carries explicit `forbidden.tools` / `forbidden.behaviors` so a regression is described
as clearly as a success.

## Adding a case

1. Append to `scripts/prompt-eval/cases.json` with a unique kebab-case `id`.
2. Only reference tools and arguments that exist in `TOOL_DEFINITIONS`.
3. Run the dry run; it will reject typos and schema drift immediately.
4. If the change is behavioral rather than just coverage, add the matching invariant to
   `tests/prompt_contract.test.ts` so layer 1 catches it for free on every test run.
