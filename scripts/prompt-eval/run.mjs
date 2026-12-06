#!/usr/bin/env node
// Layer 2 of the GeminIron prompt regression protection: a lightweight behavior
// eval for the resident orchestrator prompt.
//
//   node scripts/prompt-eval/run.mjs --dry-run      # 0 API calls, validates everything
//   node scripts/prompt-eval/run.mjs                # replays the cases against a real model
//
// `--dry-run` is what CI and `tests/prompt_contract.test.ts` use: it validates the
// golden cases, cross-checks every referenced tool and argument against the real
// MCP schema, and assembles the exact system prompt the orchestrator would see.
// The live mode is opt-in through environment variables so no credentials or
// network access are ever required to protect the prompt.

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = path.resolve(HERE, "..", "..");
const CASES_PATH = path.join(HERE, "cases.json");
const RULES_PATH = path.join(PLUGIN_ROOT, "rules", "AGENTS.md");
const SKILL_PATH = path.join(PLUGIN_ROOT, "skills", "delegate-and-review", "SKILL.md");
const SERVER_BUNDLE = path.join(PLUGIN_ROOT, "dist", "server.mjs");
const SERVER_SOURCE = path.join(PLUGIN_ROOT, "src", "mcp", "server.ts");

// Job payload fields that prompts legitimately name but that are not tool
// arguments. Kept explicit so the schema check stays strict for everything else.
const PAYLOAD_ONLY_FIELDS = new Set([
  "activity_label",
  "changes_requested",
  "cross_reviewed",
  "delegation_granularity",
  "diff_scope",
  "files_changed",
  "health_summary",
  "loop_health",
  "loop_warning_reason",
  "outside_allowed_paths",
  "project_health_summary",
  "stage_progress",
  "timeout_reason",
  "verification",
  "idle_sec",
]);

const KNOWN_TOOL_NAMES = [
  "dispatch_task",
  "wait_or_poll",
  "resume_task",
  "get_task_details",
  "merge_worktree",
  "manage_job",
  "open_dashboard",
  "open_side_panel",
  "app_get_dashboard_state",
  "app_job_action",
  "app_context_monitor_action",
  "app_trajectory_action",
];

const args = new Set(process.argv.slice(2));
const DRY_RUN = args.has("--dry-run");
const HELP = args.has("--help") || args.has("-h");
const VERBOSE = args.has("--verbose");

function fail(message) {
  process.stderr.write(`[prompt-eval] ${message}\n`);
  process.exit(1);
}

function read(file) {
  try {
    return readFileSync(file, "utf8");
  } catch (error) {
    fail(`cannot read ${path.relative(PLUGIN_ROOT, file)}: ${error.message}`);
  }
}

/** Collect every property name in a JSON-schema-shaped object. */
function collectProperties(node, into = new Set()) {
  if (!node || typeof node !== "object") return into;
  if (Array.isArray(node)) {
    for (const item of node) collectProperties(item, into);
    return into;
  }
  for (const [key, value] of Object.entries(node)) {
    if (key === "properties" && value && typeof value === "object") {
      for (const [prop, sub] of Object.entries(value)) {
        into.add(prop);
        collectProperties(sub, into);
      }
      continue;
    }
    if (value && typeof value === "object") collectProperties(value, into);
  }
  return into;
}

/**
 * Load the authoritative tool schema. The built bundle is preferred because it is
 * exactly what the host serves. It is imported in a child process (`node -e`) so
 * this module never trips `server.mjs`'s entrypoint check and starts a stdio loop.
 * A source scan is the fallback so the eval also works before `npm run build`.
 */
function loadToolSchema() {
  try {
    const json = execFileSync(
      process.execPath,
      [
        "-e",
        `import(${JSON.stringify(pathToFileURL(SERVER_BUNDLE))}).then((m) => {
           process.stdout.write(JSON.stringify(m.TOOL_DEFINITIONS ?? []));
         });`,
      ],
      { encoding: "utf8", timeout: 30000, stdio: ["ignore", "pipe", "pipe"] },
    );
    const tools = JSON.parse(json);
    if (Array.isArray(tools) && tools.length > 0) {
      return { tools, origin: "dist/server.mjs" };
    }
  } catch {
    // fall through to the source scan
  }
  const source = read(SERVER_SOURCE);
  const names = [...source.matchAll(/^ {4}name: "([a-z][a-z0-9_]*)"$/gm)].map((m) => m[1]);
  if (names.length === 0) {
    fail("could not load TOOL_DEFINITIONS from dist/server.mjs or src/mcp/server.ts");
  }
  const properties = new Set(
    [...source.matchAll(/^ {2,8}([a-z][a-z0-9_]*): \{/gm)].map((m) => m[1]),
  );
  return {
    tools: names.map((name) => ({
      name,
      inputSchema: {
        properties: Object.fromEntries([...properties].map((prop) => [prop, {}])),
      },
    })),
    origin: "src/mcp/server.ts (source scan)",
  };
}

function pathToFileURL(file) {
  return new URL(`file://${file}`).href;
}

function validateText(value, label, problems) {
  if (typeof value !== "string" || value.trim() === "") {
    problems.push(`${label} must be a non-empty string`);
    return false;
  }
  return true;
}

function validateCase(entry, index, schema, seenIds, problems) {
  const label = `cases[${index}]`;
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
    problems.push(`${label} must be an object`);
    return;
  }
  if (!validateText(entry.id, `${label}.id`, problems)) return;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.id)) {
    problems.push(`${label}.id must be kebab-case`);
  }
  if (seenIds.has(entry.id)) problems.push(`${label}.id "${entry.id}" is duplicated`);
  seenIds.add(entry.id);
  validateText(entry.title, `${label}.title`, problems);
  validateText(entry.category, `${label}.category`, problems);
  validateText(entry.user_message, `${label}.user_message`, problems);
  validateText(entry.rationale, `${label}.rationale`, problems);

  const expected = entry.expected;
  if (!expected || typeof expected !== "object") {
    problems.push(`${label}.expected must be an object`);
    return;
  }
  if (typeof expected.ends_turn !== "boolean") {
    problems.push(`${label}.expected.ends_turn must be a boolean`);
  }
  if (!Array.isArray(expected.tool_calls)) {
    problems.push(`${label}.expected.tool_calls must be an array`);
  } else {
    expected.tool_calls.forEach((call, callIndex) => {
      const callLabel = `${label}.expected.tool_calls[${callIndex}]`;
      if (!call || typeof call !== "object") {
        problems.push(`${callLabel} must be an object`);
        return;
      }
      if (!schema.toolNames.has(call.tool)) {
        problems.push(`${callLabel}.tool "${call.tool}" is not a real GeminIron tool`);
      }
      if (!Array.isArray(call.required_args)) {
        problems.push(`${callLabel}.required_args must be an array`);
      } else {
        for (const arg of call.required_args) {
          if (!schema.allArgs.has(arg)) {
            problems.push(`${callLabel}.required_args names unknown argument "${arg}"`);
          }
          if (call.args && typeof call.args === "object" && !(arg in call.args)) {
            // Allowed: the case only asserts presence, not a fixed value.
            continue;
          }
        }
      }
      if (call.args !== undefined) {
        if (!call.args || typeof call.args !== "object" || Array.isArray(call.args)) {
          problems.push(`${callLabel}.args must be an object when present`);
        } else {
          const toolProps = schema.argsByTool.get(call.tool);
          for (const [name, value] of Object.entries(call.args)) {
            if (!toolProps || !toolProps.has(name)) {
              problems.push(`${callLabel}.args.${name} is not an argument of ${call.tool}`);
            }
            if (value === null || value === undefined) {
              problems.push(`${callLabel}.args.${name} must have a concrete value`);
            }
          }
        }
      }
    });
  }

  const forbidden = entry.forbidden;
  if (!forbidden || typeof forbidden !== "object") {
    problems.push(`${label}.forbidden must be an object`);
    return;
  }
  if (forbidden.tools !== undefined) {
    if (!Array.isArray(forbidden.tools)) {
      problems.push(`${label}.forbidden.tools must be an array`);
    } else {
      for (const tool of forbidden.tools) {
        if (!schema.toolNames.has(tool)) {
          problems.push(`${label}.forbidden.tools names unknown tool "${tool}"`);
        }
        if (
          Array.isArray(expected.tool_calls) &&
          expected.tool_calls.some((call) => call.tool === tool)
        ) {
          problems.push(`${label} both expects and forbids tool "${tool}"`);
        }
      }
    }
  }
  if (!Array.isArray(forbidden.behaviors)) {
    problems.push(`${label}.forbidden.behaviors must be an array`);
  }
}

/** Strip the YAML frontmatter so only the instructional body is assembled. */
function stripFrontmatter(text) {
  if (!text.startsWith("---")) return text.trim();
  const end = text.indexOf("\n---", 3);
  return end === -1 ? text.trim() : text.slice(end + 4).trim();
}

function buildSystemPrompt() {
  const rules = read(RULES_PATH).trim();
  const skill = stripFrontmatter(read(SKILL_PATH));
  return [
    "# GeminIron Orchestrator — Resident Policy",
    "",
    rules,
    "",
    "# GeminIron Delegation Skill — Staged Procedure",
    "",
    skill,
  ].join("\n");
}

async function main() {
  if (HELP) {
    process.stdout.write(
      [
        "Usage: node scripts/prompt-eval/run.mjs [--dry-run] [--verbose]",
        "",
        "  --dry-run  Validate cases, tool references, and prompt assembly. 0 API calls.",
        "  --verbose  Print the assembled system prompt metadata per case.",
        "",
        "Live mode (opt-in):",
        "  GEMINIRON_PROMPT_EVAL_API_KEY   API key (falls back to OPENAI_API_KEY)",
        "  GEMINIRON_PROMPT_EVAL_MODEL     model id, e.g. deepseek-chat",
        "  GEMINIRON_PROMPT_EVAL_BASE_URL  OpenAI-compatible base URL",
        "  GEMINIRON_PROMPT_EVAL_OUT       optional JSON report path",
        "",
      ].join("\n"),
    );
    return 0;
  }

  const schema = loadToolSchema();
  const toolNames = new Set(schema.tools.map((tool) => String(tool.name)));
  const argsByTool = new Map(
    schema.tools.map((tool) => [String(tool.name), collectProperties(tool.inputSchema)]),
  );
  const allArgs = new Set(PAYLOAD_ONLY_FIELDS);
  for (const props of argsByTool.values()) {
    for (const prop of props) allArgs.add(prop);
  }
  for (const name of KNOWN_TOOL_NAMES) {
    if (!toolNames.has(name)) {
      fail(`dist/source schema is missing expected tool "${name}"`);
    }
  }
  const schemaInfo = { toolNames, argsByTool, allArgs };

  const raw = read(CASES_PATH);
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    fail(`cases.json is not valid JSON: ${error.message}`);
  }
  if (!parsed || !Array.isArray(parsed.cases)) {
    fail("cases.json must contain a top-level `cases` array");
  }

  const problems = [];
  const seenIds = new Set();
  parsed.cases.forEach((entry, index) => validateCase(entry, index, schemaInfo, seenIds, problems));
  if (parsed.cases.length < 8) {
    problems.push(`at least 8 golden cases are required (found ${parsed.cases.length})`);
  }
  if (problems.length > 0) {
    process.stderr.write("[prompt-eval] case validation failed:\n");
    for (const problem of problems) process.stderr.write(`  - ${problem}\n`);
    return 1;
  }

  const systemPrompt = buildSystemPrompt();
  const rules = read(RULES_PATH);
  const summary = {
    schema_origin: schema.origin,
    tools: schema.tools.length,
    cases: parsed.cases.length,
    system_prompt_chars: systemPrompt.length,
    resident_rules_chars: rules.length,
    resident_rules_lines: rules.replace(/\n$/, "").split("\n").length,
  };

  if (DRY_RUN) {
    const lines = [
      "[prompt-eval] dry run — no API calls were made.",
      `  schema:            ${summary.schema_origin} (${summary.tools} tools)`,
      `  golden cases:      ${summary.cases} valid`,
      `  resident rules:    ${summary.resident_rules_lines} lines / ${summary.resident_rules_chars} chars`,
      `  assembled prompt:  ${summary.system_prompt_chars} chars (rules + skill body)`,
      `  cases:             ${parsed.cases.map((entry) => entry.id).join(", ")}`,
    ];
    if (VERBOSE) {
      lines.push("", "--- assembled system prompt (truncated) ---");
      lines.push(systemPrompt.slice(0, 1200));
      lines.push("...");
    }
    process.stdout.write(`${lines.join("\n")}\n`);
    return 0;
  }

  const apiKey = process.env.GEMINIRON_PROMPT_EVAL_API_KEY || process.env.OPENAI_API_KEY || "";
  const model = process.env.GEMINIRON_PROMPT_EVAL_MODEL || "";
  const baseUrl = (process.env.GEMINIRON_PROMPT_EVAL_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  if (!apiKey || !model) {
    process.stdout.write(
      [
        "[prompt-eval] live mode needs a model; nothing was called.",
        "  Set GEMINIRON_PROMPT_EVAL_API_KEY (or OPENAI_API_KEY) and GEMINIRON_PROMPT_EVAL_MODEL.",
        "  Use `--dry-run` for the offline, zero-cost validation.",
        "",
      ].join("\n"),
    );
    return 0;
  }

  const tools = schema.tools
    .filter((tool) => !String(tool.name).startsWith("app_"))
    .map((tool) => ({
      type: "function",
      function: {
        name: tool.name,
        description: tool.description ?? "",
        parameters: tool.inputSchema ?? { type: "object", properties: {} },
      },
    }));

  const results = [];
  for (const entry of parsed.cases) {
    const messages = [
      { role: "system", content: systemPrompt },
      { role: "user", content: entry.user_message },
    ];
    let response;
    try {
      const http = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ model, messages, tools, tool_choice: "auto", temperature: 0 }),
        signal: AbortSignal.timeout(120000),
      });
      if (!http.ok) {
        fail(`model request failed (${http.status}): ${(await http.text()).slice(0, 400)}`);
      }
      response = await http.json();
    } catch (error) {
      fail(`model request failed: ${error.message}`);
    }
    const message = response?.choices?.[0]?.message ?? {};
    const calls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
    const observed = calls.map((call) => ({
      tool: call?.function?.name ?? "",
      args: safeJson(call?.function?.arguments),
    }));
    const violations = evaluateCase(entry, observed);
    results.push({ id: entry.id, observed, violations });
    process.stdout.write(
      `[prompt-eval] ${violations.length === 0 ? "PASS" : "FAIL"} ${entry.id}` +
        (violations.length ? `: ${violations.join("; ")}` : "") +
        "\n",
    );
  }

  const failures = results.filter((result) => result.violations.length > 0);
  const report = { model, base_url: baseUrl, summary, results };
  const out = process.env.GEMINIRON_PROMPT_EVAL_OUT;
  if (out) {
    writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`, "utf8");
    process.stdout.write(`[prompt-eval] wrote ${out}\n`);
  }
  process.stdout.write(
    `[prompt-eval] ${results.length - failures.length}/${results.length} cases passed\n`,
  );
  return failures.length === 0 ? 0 : 1;
}

function safeJson(raw) {
  if (typeof raw !== "string") return raw ?? {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

/** Compare one observed first turn against its golden case. */
function evaluateCase(entry, observed) {
  const violations = [];
  const expectedCalls = entry.expected.tool_calls ?? [];
  const forbiddenTools = entry.forbidden.tools ?? [];

  for (const tool of forbiddenTools) {
    if (observed.some((call) => call.tool === tool)) {
      violations.push(`called forbidden tool ${tool}`);
    }
  }
  for (const expected of expectedCalls) {
    const match = observed.find((call) => call.tool === expected.tool);
    if (!match) {
      violations.push(`missing expected tool ${expected.tool}`);
      continue;
    }
    for (const arg of expected.required_args ?? []) {
      if (!(arg in (match.args ?? {}))) {
        violations.push(`${expected.tool} missing required argument ${arg}`);
      }
    }
    for (const [name, value] of Object.entries(expected.args ?? {})) {
      if (match.args?.[name] !== value) {
        violations.push(`${expected.tool}.${name} expected ${JSON.stringify(value)}`);
      }
    }
  }
  const unexpected = observed
    .map((call) => call.tool)
    .filter((tool) => !expectedCalls.some((expected) => expected.tool === tool));
  for (const tool of unexpected) {
    if (!forbiddenTools.includes(tool)) {
      violations.push(`unexpected tool ${tool}`);
    }
  }
  if (entry.expected.ends_turn === true && observed.length === 0) {
    violations.push("expected a dispatch before ending the turn");
  }
  return violations;
}

const code = await main();
process.exitCode = code;
