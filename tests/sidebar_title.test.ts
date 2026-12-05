// Safe left-sidebar conversation title status prefixes.
//
// These tests mock the Language Server's GetConversation/UpdateConversation
// transport and exercise every guard: active/failed statuses, auto-summary
// restoration, user renames, double-prefix protection, the settings toggle,
// same-batch/Brain resolution, and per-conversation serialization.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import {
  DEFAULT_UNIFIED_SETTINGS,
  readUnifiedSettings,
  updateUnifiedSettings,
} from "../src/settings";
import {
  computeDesiredSidebarPrefix,
  readSidebarTitles,
  SIDEBAR_ATTENTION_PREFIX,
  SIDEBAR_PENDING_PREFIX,
  SIDEBAR_RUNNING_PREFIX,
  sidebarTitlesPath,
  stripManagedPrefix,
  syncSidebarTitle,
  type SidebarTitleSyncOptions,
} from "../src/sidebar_title";
import {
  confirmPendingCompletions,
  readPendingCompletions,
  writePendingCompletions,
  type PendingCompletion,
} from "../src/pending_completions";

type Dict = Record<string, any>;

const CONV = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const NOW = 1_700_000_000;

function tmp(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "geminiron-sidebar-title-"));
}

function cleanup(dir: string): void {
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
}

function seedJob(stateDir: string, meta: Dict): void {
  const id = String(meta.job_id);
  const jobDir = path.join(stateDir, "jobs", id);
  fs.mkdirSync(jobDir, { recursive: true });
  fs.writeFileSync(
    path.join(jobDir, "meta.json"),
    JSON.stringify({
      executor: "dsh",
      role: "implementer",
      mode: "workspace_write",
      origin_conversation_id: CONV,
      created_at: NOW - 60,
      finished_at: NOW - 30,
      changed_files: [],
      changed_files_count: 0,
      batch_id: "batch-1",
      ...meta,
    }),
    "utf8",
  );
}

function rewriteJob(stateDir: string, id: string, patch: Dict): void {
  const target = path.join(stateDir, "jobs", id, "meta.json");
  const current = JSON.parse(fs.readFileSync(target, "utf8"));
  fs.writeFileSync(target, JSON.stringify({ ...current, ...patch }), "utf8");
}

function seedPending(
  stateDir: string,
  overrides: Partial<PendingCompletion> = {},
): PendingCompletion {
  const item: PendingCompletion = {
    id: "pending-1",
    job_id: "pending-1",
    conversation_id: CONV,
    batch_id: "batch-1",
    task_title: "Deferred completion",
    status: "completed",
    summary: "done",
    message: "task completed",
    created_at: NOW - 90,
    wake_deferred_at: NOW - 60,
    wake_deferred_reason: "user_moved_on",
    confirmed_at: null,
    confirmed_by: null,
    ...overrides,
  };
  writePendingCompletions(stateDir, [item]);
  return item;
}

interface Harness {
  stateDir: string;
  conversation: Dict;
  updates: string[];
  options: SidebarTitleSyncOptions;
}

function harness(
  title = "",
  summary = "",
  overrides: SidebarTitleSyncOptions = {},
): Harness {
  const stateDir = tmp();
  fs.mkdirSync(path.join(stateDir, "jobs"), { recursive: true });
  const conversation: Dict = {
    id: CONV,
    annotations: { title },
    state: { summary },
  };
  const updates: string[] = [];
  const options: SidebarTitleSyncOptions = {
    env: {},
    now: NOW,
    conversation,
    getConversation: async () => conversation,
    updateConversation: async (_id, next) => {
      updates.push(next);
      conversation.annotations.title = next;
      return true;
    },
    ...overrides,
  };
  return { stateDir, conversation, updates, options };
}

test("running job prefixes the sidebar title with ⚡ and strips on settle", async () => {
  const h = harness("", "Fix the parser");
  seedJob(h.stateDir, { job_id: "job-running", status: "running" });
  await syncSidebarTitle(h.stateDir, CONV, h.options);
  assert.equal(h.conversation.annotations.title, `${SIDEBAR_RUNNING_PREFIX}Fix the parser`);
  assert.equal(h.updates.length, 1);
  assert.equal(readSidebarTitles(h.stateDir).entries[CONV]?.prefix, SIDEBAR_RUNNING_PREFIX);

  rewriteJob(h.stateDir, "job-running", {
    status: "completed",
    finished_at: NOW - 10,
    exit_code: 0,
  });
  await syncSidebarTitle(h.stateDir, CONV, h.options);
  assert.equal(h.conversation.annotations.title, "");
  assert.equal(h.updates.at(-1), "", "settled auto-summary is handed back to Antigravity");
  assert.equal(readSidebarTitles(h.stateDir).entries[CONV]?.prefix, "");
});

test("an unresolved failure prefixes with 🔴", async () => {
  const h = harness("Manual title", "");
  seedJob(h.stateDir, {
    job_id: "job-failed",
    status: "failed",
    finished_at: NOW - 10,
    exit_code: 1,
  });
  await syncSidebarTitle(h.stateDir, CONV, h.options);
  assert.equal(h.conversation.annotations.title, `${SIDEBAR_ATTENTION_PREFIX}Manual title`);
  assert.equal(h.updates.length, 1);
});

test("brand-new conversations with empty title and summary are never touched", async () => {
  const h = harness("", "");
  seedJob(h.stateDir, { job_id: "job-running", status: "running" });
  await syncSidebarTitle(h.stateDir, CONV, h.options);
  assert.equal(h.updates.length, 0, "UpdateConversation must be skipped");
  assert.equal(readSidebarTitles(h.stateDir).entries[CONV], undefined);
});

test("auto-summary is restored to an empty title, but a user rename is preserved", async () => {
  const h = harness("", "Original summary");
  seedJob(h.stateDir, { job_id: "job-running", status: "running" });
  await syncSidebarTitle(h.stateDir, CONV, h.options);
  assert.equal(h.conversation.annotations.title, `${SIDEBAR_RUNNING_PREFIX}Original summary`);

  // The user renames while the managed prefix is active.
  h.conversation.annotations.title = `${SIDEBAR_RUNNING_PREFIX}My own title`;
  rewriteJob(h.stateDir, "job-running", { status: "completed", exit_code: 0 });
  await syncSidebarTitle(h.stateDir, CONV, h.options);
  assert.equal(h.conversation.annotations.title, "My own title");
});

test("a manual rename made while the prefix is active survives dispatch/finish cycles", async () => {
  // Full lifecycle: auto-summary conversation → job running → user renames
  // during the run → a second job dispatches → everything finishes → a later
  // third job runs and finishes again. The user's words must be the only
  // `base_title` restored, never the old auto-summary and never "".
  const h = harness("", "Original summary");
  seedJob(h.stateDir, { job_id: "job-1", status: "running" });
  await syncSidebarTitle(h.stateDir, CONV, h.options);
  assert.equal(h.conversation.annotations.title, `${SIDEBAR_RUNNING_PREFIX}Original summary`);

  // The user renames the conversation while our managed prefix is active.
  h.conversation.annotations.title = `${SIDEBAR_RUNNING_PREFIX}My Custom Title`;

  // A second job dispatches while the first is still running: the rename must
  // be recognized and the prefixed title must not revert to the auto-summary.
  seedJob(h.stateDir, { job_id: "job-2", status: "running" });
  await syncSidebarTitle(h.stateDir, CONV, h.options);
  assert.equal(
    h.conversation.annotations.title,
    `${SIDEBAR_RUNNING_PREFIX}My Custom Title`,
    "the second dispatch must keep the user's rename, not ⚡ Original summary",
  );
  const entry = readSidebarTitles(h.stateDir).entries[CONV]!;
  assert.equal(entry.had_custom_title, true, "the rename is upgraded and persisted");
  assert.equal(entry.base_title, "My Custom Title");

  // All jobs finish: restore the user's own title, never the auto-summary or "".
  for (const jobId of ["job-1", "job-2"]) {
    rewriteJob(h.stateDir, jobId, {
      status: "completed",
      finished_at: NOW - 10,
      exit_code: 0,
    });
  }
  await syncSidebarTitle(h.stateDir, CONV, h.options);
  assert.equal(h.conversation.annotations.title, "My Custom Title");
  assert.notEqual(h.conversation.annotations.title, "");
  assert.equal(readSidebarTitles(h.stateDir).entries[CONV]?.base_title, "My Custom Title");

  // A third job starts later: prefix the preserved custom title.
  seedJob(h.stateDir, { job_id: "job-3", status: "running" });
  await syncSidebarTitle(h.stateDir, CONV, h.options);
  assert.equal(h.conversation.annotations.title, `${SIDEBAR_RUNNING_PREFIX}My Custom Title`);

  // And finishing again still restores exactly the user's title.
  rewriteJob(h.stateDir, "job-3", {
    status: "completed",
    finished_at: NOW - 5,
    exit_code: 0,
  });
  await syncSidebarTitle(h.stateDir, CONV, h.options);
  assert.equal(h.conversation.annotations.title, "My Custom Title");
  assert.equal(readSidebarTitles(h.stateDir).entries[CONV]?.had_custom_title, true);
});

test("an active pending completion prefixes with 🔔 and clears on report/dismiss", async () => {
  const h = harness("", "Deferred task");
  seedJob(h.stateDir, {
    job_id: "job-done",
    status: "completed",
    finished_at: NOW - 20,
    exit_code: 0,
  });
  seedPending(h.stateDir);

  await syncSidebarTitle(h.stateDir, CONV, h.options);
  assert.equal(h.conversation.annotations.title, `${SIDEBAR_PENDING_PREFIX}Deferred task`);
  assert.equal(readSidebarTitles(h.stateDir).entries[CONV]?.prefix, SIDEBAR_PENDING_PREFIX);

  confirmPendingCompletions(h.stateDir, {
    conversationId: CONV,
    confirmedBy: "reported",
    nowSec: NOW,
  });
  await syncSidebarTitle(h.stateDir, CONV, h.options);
  assert.equal(h.conversation.annotations.title, "", "report restores the auto-summary");
  assert.equal(readSidebarTitles(h.stateDir).entries[CONV]?.prefix, "");
  assert.equal(readPendingCompletions(h.stateDir).length, 0);
});

test("pending-prefix priority: running ⚡ > attention 🔴 > pending 🔔", async () => {
  const withPending = async (jobs: Dict[]): Promise<string> => {
    const h = harness("Stable title", "");
    for (const job of jobs) seedJob(h.stateDir, job);
    seedPending(h.stateDir, {
      batch_id: jobs[0]?.batch_id ?? "batch-1",
      created_at: NOW - 90,
      wake_deferred_at: NOW - 60,
    });
    await syncSidebarTitle(h.stateDir, CONV, h.options);
    return h.conversation.annotations.title;
  };

  assert.equal(
    await withPending([
      { job_id: "running", status: "running", batch_id: "batch-1" },
    ]),
    `${SIDEBAR_RUNNING_PREFIX}Stable title`,
    "running wins over a pending completion",
  );
  assert.equal(
    await withPending([
      {
        job_id: "failed",
        status: "failed",
        batch_id: "batch-1",
        finished_at: NOW - 10,
        exit_code: 1,
      },
    ]),
    `${SIDEBAR_ATTENTION_PREFIX}Stable title`,
    "unresolved attention wins over a pending completion",
  );
  assert.equal(
    await withPending([
      {
        job_id: "idle",
        status: "completed",
        batch_id: "batch-1",
        finished_at: NOW - 10,
        exit_code: 0,
      },
    ]),
    `${SIDEBAR_PENDING_PREFIX}Stable title`,
    "pending is the third visual status",
  );
});

test("stale older-batch pending entries never trigger 🔔 and are pruned lazily", async () => {
  const h = harness("", "Moved on");
  seedJob(h.stateDir, {
    job_id: "old-batch-job",
    status: "completed",
    batch_id: "v6-hotfix",
    finished_at: NOW - 100,
    exit_code: 0,
  });
  seedJob(h.stateDir, {
    job_id: "new-batch-job",
    status: "completed",
    batch_id: "v6-hotfix-3",
    created_at: NOW - 30,
    finished_at: NOW - 10,
    exit_code: 0,
  });
  seedPending(h.stateDir, {
    id: "stale",
    job_id: "stale",
    batch_id: "v6-hotfix",
    created_at: NOW - 120,
    wake_deferred_at: NOW - 90,
  });

  await syncSidebarTitle(h.stateDir, CONV, h.options);
  assert.equal(h.conversation.annotations.title, "", "old-batch entry must not show 🔔");
  assert.equal(readSidebarTitles(h.stateDir).entries[CONV]?.prefix, "");
  assert.equal(
    readPendingCompletions(h.stateDir).length,
    0,
    "sidebar refresh lazily clears the zombie inbox entry",
  );
});

test("managed prefixes strip idempotently across ⚡ / 🔴 / 🔔 transitions", () => {
  assert.equal(stripManagedPrefix("⚡ Task"), "Task");
  assert.equal(stripManagedPrefix("🔴 Task"), "Task");
  assert.equal(stripManagedPrefix("🔔 Task"), "Task");
  assert.equal(stripManagedPrefix("🔔 ⚡ 🔴 ⚡ Task"), "Task");
  assert.equal(stripManagedPrefix("🔔 Task"), stripManagedPrefix(stripManagedPrefix("🔔 Task")));
  assert.equal(stripManagedPrefix("User 🔔 title"), "User 🔔 title");
});

test("managed prefixes strip plain and VS15/VS16 emoji presentation variants", () => {
  const prefixes = ["⚡", "🔴", "🔔"];
  const selectors = ["", "\uFE0F", "\uFE0E"];
  for (const prefix of prefixes) {
    for (const selector of selectors) {
      const managed = `${prefix}${selector} Task`;
      assert.equal(
        stripManagedPrefix(managed),
        "Task",
        `${prefix}${selector ? ` + U+${selector.charCodeAt(0).toString(16).toUpperCase()}` : " plain"} must strip`,
      );
      // Stripping is idempotent: the second pass is a no-op.
      assert.equal(stripManagedPrefix(stripManagedPrefix(managed)), "Task");
    }
  }
});

test("stacked VS16/VS15 prefixes strip in one pass and manual renames survive", () => {
  assert.equal(stripManagedPrefix("🔔\uFE0F ⚡\uFE0E 🔴\uFE0F ⚡ Task"), "Task");
  assert.equal(stripManagedPrefix("⚡\uFE0F Task"), "Task");
  assert.equal(stripManagedPrefix("🔴\uFE0E Task"), "Task");
  // A mid-title emoji is user text, never a managed prefix.
  assert.equal(stripManagedPrefix("User 🔔\uFE0F title"), "User 🔔\uFE0F title");
  assert.equal(stripManagedPrefix("Task ⚡\uFE0F"), "Task ⚡\uFE0F");
  // A bare emoji with no separating whitespace is also user text.
  assert.equal(stripManagedPrefix("⚡️Task"), "⚡️Task");
});

test("variation-selector prefixes never double-prefix on dispatch/settle cycles", async () => {
  // Simulate the language server echoing back a VS16-normalized prefix.
  const h = harness("\u26A1\uFE0F Task title", "");
  seedJob(h.stateDir, { job_id: "job-running", status: "running" });
  await syncSidebarTitle(h.stateDir, CONV, h.options);
  assert.equal(
    h.conversation.annotations.title,
    `${SIDEBAR_RUNNING_PREFIX}Task title`,
    "the VS16 form is recognized as our own prefix and replaced, not doubled",
  );
  assert.doesNotMatch(h.conversation.annotations.title, /⚡.*⚡/);

  rewriteJob(h.stateDir, "job-running", { status: "completed", finished_at: NOW - 5, exit_code: 0 });
  await syncSidebarTitle(h.stateDir, CONV, h.options);
  // With no auto-summary to restore, the stripped text is the user's title and
  // survives settling (never "" and never a doubled prefix).
  assert.equal(h.conversation.annotations.title, "Task title");
  assert.doesNotMatch(h.conversation.annotations.title, /⚡/);
});

test("VS16-prefixed titles restore a manual rename instead of the auto-summary", async () => {
  const h = harness("", "Original summary");
  seedJob(h.stateDir, { job_id: "job-running", status: "running" });
  await syncSidebarTitle(h.stateDir, CONV, h.options);
  assert.equal(h.conversation.annotations.title, `${SIDEBAR_RUNNING_PREFIX}Original summary`);

  // The user renames while the host echoes the prefix with VS16.
  h.conversation.annotations.title = "⚡\uFE0F My Own Title";
  await syncSidebarTitle(h.stateDir, CONV, h.options);
  const entry = readSidebarTitles(h.stateDir).entries[CONV]!;
  assert.equal(entry.had_custom_title, true);
  assert.equal(entry.base_title, "My Own Title");
  assert.equal(h.conversation.annotations.title, `${SIDEBAR_RUNNING_PREFIX}My Own Title`);
});

test("⚡ → 🔔 transition never double-prefixes and dismiss restores the title", async () => {
  const h = harness("", "Cross-fade");
  seedJob(h.stateDir, { job_id: "job-live", status: "running", batch_id: "batch-1" });
  seedPending(h.stateDir, {
    id: "pending-live",
    job_id: "pending-live",
    batch_id: "batch-1",
    created_at: NOW - 90,
    wake_deferred_at: NOW - 60,
  });
  await syncSidebarTitle(h.stateDir, CONV, h.options);
  assert.equal(h.conversation.annotations.title, `${SIDEBAR_RUNNING_PREFIX}Cross-fade`);

  rewriteJob(h.stateDir, "job-live", {
    status: "completed",
    finished_at: NOW - 5,
    exit_code: 0,
  });
  await syncSidebarTitle(h.stateDir, CONV, h.options);
  assert.equal(h.conversation.annotations.title, `${SIDEBAR_PENDING_PREFIX}Cross-fade`);
  assert.equal(h.conversation.annotations.title.replace(/^🔔 /, ""), "Cross-fade");

  confirmPendingCompletions(h.stateDir, {
    conversationId: CONV,
    confirmedBy: "dismissed",
    nowSec: NOW,
  });
  await syncSidebarTitle(h.stateDir, CONV, h.options);
  assert.equal(h.conversation.annotations.title, "");
});

test("never double-prefixes an already-managed title", async () => {
  const h = harness("Task title", "");
  seedJob(h.stateDir, { job_id: "job-running", status: "running" });
  await syncSidebarTitle(h.stateDir, CONV, h.options);
  assert.equal(h.conversation.annotations.title, `${SIDEBAR_RUNNING_PREFIX}Task title`);
  const calls = h.updates.length;

  await syncSidebarTitle(h.stateDir, CONV, h.options);
  assert.equal(h.updates.length, calls, "identical target title is a no-op");
  assert.equal(h.conversation.annotations.title, `${SIDEBAR_RUNNING_PREFIX}Task title`);
  assert.equal(stripManagedPrefix("🔴 ⚡ Task"), "Task");
});

test("settings toggle off strips an active managed prefix immediately", async () => {
  const h = harness(`${SIDEBAR_RUNNING_PREFIX}Task title`, "");
  fs.writeFileSync(
    path.join(h.stateDir, "config.json"),
    JSON.stringify({ sidebar_title_status: false }),
    "utf8",
  );
  seedJob(h.stateDir, { job_id: "job-running", status: "running" });
  await syncSidebarTitle(h.stateDir, CONV, h.options);
  assert.equal(h.conversation.annotations.title, "Task title");
  assert.equal(h.updates.at(-1), "Task title");
});

test("same-batch read-only progress and Brain resolution clear attention", () => {
  const explorer = {
    job_id: "explore",
    status: "timed_out",
    role: "explorer",
    mode: "read_only",
    batch_id: "batch-x",
    created_at: NOW - 120,
    finished_at: NOW - 100,
    changed_files: [],
    changed_files_count: 0,
  };
  const implementer = {
    job_id: "implement",
    status: "completed",
    role: "implementer",
    mode: "workspace_write",
    batch_id: "batch-x",
    created_at: NOW - 90,
    finished_at: NOW - 60,
    exit_code: 0,
    changed_files: [],
    changed_files_count: 0,
  };
  assert.equal(
    computeDesiredSidebarPrefix([explorer, implementer], {
      conversationId: CONV,
      now: NOW,
    }),
    "",
    "a later completed write in the same batch resolves the explorer failure",
  );

  const brainResolved = {
    ...explorer,
    batch_id: "batch-y",
    resolved_by_brain: true,
    resolved_at: NOW - 10,
  };
  assert.equal(
    computeDesiredSidebarPrefix([brainResolved], {
      conversationId: CONV,
      now: NOW,
    }),
    "",
    "an explicit Brain resolution clears the red prefix",
  );
});

test("concurrent syncs are serialized per conversation", async () => {
  const h = harness("", "Serialized");
  seedJob(h.stateDir, { job_id: "job-running", status: "running" });
  let active = 0;
  let maxActive = 0;
  h.options.updateConversation = async (_id, next) => {
    active += 1;
    maxActive = Math.max(maxActive, active);
    await new Promise((resolve) => setTimeout(resolve, 5));
    h.updates.push(next);
    h.conversation.annotations.title = next;
    active -= 1;
    return true;
  };
  await Promise.all([
    syncSidebarTitle(h.stateDir, CONV, h.options),
    syncSidebarTitle(h.stateDir, CONV, h.options),
  ]);
  assert.equal(maxActive, 1, "updates never overlap for one conversation");
  assert.equal(h.updates.length, 1, "the second pass is an identical-title no-op");
});

test("LS transport reads then writes only annotations.title and preserves metadata", async () => {
  const h = harness("", "", {
    conversation: undefined,
    getConversation: undefined,
    updateConversation: undefined,
    connection: { address: "127.0.0.1:1234", token: "csrf-test" },
  });
  seedJob(h.stateDir, { job_id: "job-running", status: "running" });
  const calls: Array<{ url: string; body: Dict }> = [];
  h.options.fetchImpl = (async (url: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(url), body: JSON.parse(String(init?.body ?? "{}")) });
    if (String(url).endsWith("/GetConversation")) {
      return new Response(
        JSON.stringify({
          id: CONV,
          annotations: { title: "", tags: ["keep-me"], pinned: true },
          state: { summary: "Summary" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    return new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;

  await syncSidebarTitle(h.stateDir, CONV, h.options);
  assert.equal(calls.length, 2);
  assert.match(calls[0]!.url, /\/product\.v1\.ConversationService\/GetConversation$/);
  assert.deepEqual(calls[1]!.body, {
    conversationId: CONV,
    annotations: { tags: ["keep-me"], pinned: true, title: `${SIDEBAR_RUNNING_PREFIX}Summary` },
  });
});

test("missing LS connection and write failures are silent no-ops", async () => {
  const h = harness("", "Summary", {
    conversation: undefined,
    getConversation: undefined,
    connection: null,
  });
  seedJob(h.stateDir, { job_id: "job-running", status: "running" });
  await assert.doesNotReject(syncSidebarTitle(h.stateDir, CONV, h.options));

  const failing = harness("Task", "");
  seedJob(failing.stateDir, { job_id: "job-running", status: "running" });
  failing.options.updateConversation = async () => false;
  await assert.doesNotReject(syncSidebarTitle(failing.stateDir, CONV, failing.options));
  assert.equal(
    readSidebarTitles(failing.stateDir).entries[CONV],
    undefined,
    "a failed LS write never records managed state",
  );
  assert.equal(sidebarTitlesPath(failing.stateDir), path.join(failing.stateDir, "sidebar_titles.json"));
  cleanup(h.stateDir);
  cleanup(failing.stateDir);
});

test("sidebar_title_status defaults on, honors the env override and persists", () => {
  const stateDir = tmp();
  try {
    assert.equal(DEFAULT_UNIFIED_SETTINGS.sidebar_title_status, true);
    assert.equal(readUnifiedSettings(stateDir, { env: {} }).sidebar_title_status, true);

    const disabled = readUnifiedSettings(stateDir, {
      env: { GEMINIRON_SIDEBAR_TITLE_STATUS: "false" },
    });
    assert.equal(disabled.sidebar_title_status, false);
    assert.equal(
      disabled.env_overrides.sidebar_title_status,
      "GEMINIRON_SIDEBAR_TITLE_STATUS",
    );

    const persisted = updateUnifiedSettings(
      stateDir,
      { sidebar_title_status: false },
      { env: {} },
    );
    assert.equal(persisted.sidebar_title_status, false);
    assert.equal(readUnifiedSettings(stateDir, { env: {} }).sidebar_title_status, false);

    // A malformed env value never locks the control or overrides config.
    const malformed = readUnifiedSettings(stateDir, {
      env: { GEMINIRON_SIDEBAR_TITLE_STATUS: "maybe" },
    });
    assert.equal(malformed.sidebar_title_status, false);
    assert.equal(malformed.env_overrides.sidebar_title_status, undefined);
    assert.equal(
      readUnifiedSettings(stateDir, {
        env: { GEMINIRON_SIDEBAR_TITLE_STATUS: "true" },
      }).sidebar_title_status,
      true,
    );
  } finally {
    cleanup(stateDir);
  }
});
