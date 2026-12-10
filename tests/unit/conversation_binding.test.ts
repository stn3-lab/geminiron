import { test } from "vitest";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { JobManager } from "../../src/jobs/jobs";
import {
  inferBindingScopeKey,
  readConversationBinding,
  recordDispatchOrigin,
  recordScopedConversationBinding,
  writeConversationBinding,
} from "../../src/wake/conversation_binding";

const CONV_A = "aaaaaaaa-1111-4111-8111-111111111111";
const CONV_B = "bbbbbbbb-2222-4222-8222-222222222222";

function tmp(prefix = "geminiron-binding-"): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function cleanup(...dirs: string[]): void {
  for (const dir of dirs) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
}

function manager(
  stateDir: string,
  scopeKey: string,
  now = 5000,
  env: Record<string, string | undefined> = {},
): JobManager {
  return new JobManager(stateDir, {
    now: () => now,
    env,
    lsIdentity: { scopeKey, pid: scopeKey.includes(":") ? Number(scopeKey.split(":")[1]) : null },
  });
}

test("active_conversation is isolated per LS scope across concurrent windows", () => {
  const stateDir = tmp();
  try {
    const a = manager(stateDir, "ls:111:6111");
    const b = manager(stateDir, "ls:222:6222");
    assert.equal(writeConversationBinding(stateDir, {
      conversationId: CONV_A,
      at: 4000,
      scopeKey: "ls:111:6111",
      lsPid: 111,
      lsPort: 6111,
    })?.conversation_id, CONV_A);
    assert.equal(writeConversationBinding(stateDir, {
      conversationId: CONV_B,
      at: 4001,
      scopeKey: "ls:222:6222",
      lsPid: 222,
      lsPort: 6222,
    })?.conversation_id, CONV_B);

    assert.equal(a.currentConversationId(), CONV_A);
    assert.equal(b.currentConversationId(), CONV_B);
    assert.equal(a.boundConversationBinding()?.conversationId, CONV_A);
    assert.equal(b.boundConversationBinding()?.conversationId, CONV_B);
    assert.equal(a.boundConversationBinding()?.scoped, true);

    // The top-level record still points at the newest writer, but a scoped read
    // must never fall through to another window's conversation.
    const raw = JSON.parse(fs.readFileSync(a.conversationBindingPath, "utf8"));
    assert.equal(raw.conversation_id, CONV_B);
    assert.equal(raw.by_scope["ls:111:6111"].conversation_id, CONV_A);
    assert.equal(readConversationBinding(a.conversationBindingPath, {
      scopeKey: "ls:333:6333",
    }), null);
  } finally {
    cleanup(stateDir);
  }
});

test("legacy active_conversation.json needs positive ownership under a known scope", () => {
  const stateDir = tmp();
  try {
    fs.writeFileSync(
      path.join(stateDir, "active_conversation.json"),
      JSON.stringify({ conversation_id: CONV_A, at: 4000 }),
    );
    const bindingPath = path.join(stateDir, "active_conversation.json");
    const scoped = manager(stateDir, "ls:777:6777");
    // A flat v1 record has no scope identity: a known window must not inherit
    // it without proof that this LS owns the conversation's presence lock.
    assert.equal(scoped.currentConversationId(), null);
    assert.equal(scoped.boundConversationBinding(), null);
    assert.equal(
      readConversationBinding(bindingPath, { scopeKey: "ls:777:6777" }),
      null,
    );
    assert.equal(
      readConversationBinding(bindingPath, {
        scopeKey: "ls:777:6777",
        positiveOwner: () => true,
      })?.conversation_id,
      CONV_A,
    );

    // Once this scope writes its own entry, it is authoritative.
    writeConversationBinding(stateDir, {
      conversationId: CONV_B,
      at: 4002,
      scopeKey: "ls:777:6777",
    });
    assert.equal(scoped.currentConversationId(), CONV_B);
  } finally {
    cleanup(stateDir);
  }
});

test("different host LS addresses isolate bindings even without hub files", () => {
  const stateDir = tmp();
  const appDataDir = path.join(stateDir, "antigravity");
  const daemonDir = path.join(appDataDir, "daemon");
  try {
    const envA = { ANTIGRAVITY_LS_ADDRESS: "127.0.0.1:6111" };
    const envB = { ANTIGRAVITY_LS_ADDRESS: "127.0.0.1:6222" };
    assert.ok(recordScopedConversationBinding(stateDir, {
      conversationId: CONV_A,
      at: 4000,
      env: envA,
      agyDataDir: appDataDir,
      daemonDir,
    }));
    assert.ok(recordScopedConversationBinding(stateDir, {
      conversationId: CONV_B,
      at: 4001,
      env: envB,
      agyDataDir: appDataDir,
      daemonDir,
    }));
    const a = new JobManager(stateDir, { now: () => 5000, env: envA, appDataDir });
    const b = new JobManager(stateDir, { now: () => 5000, env: envB, appDataDir });
    assert.equal(a.currentConversationId(), CONV_A);
    assert.equal(b.currentConversationId(), CONV_B);
  } finally {
    cleanup(stateDir);
  }
});

test("windows sharing a project root never override each other's scope", () => {
  const stateDir = tmp();
  const sharedProject = path.join(stateDir, "shared-project");
  try {
    // Both windows work in the same repo: a project-wide `by_project` entry
    // must not outrank either window's exact `by_scope` identity.
    writeConversationBinding(stateDir, {
      conversationId: CONV_A,
      at: 4000,
      scopeKey: "ls:555:6555",
      projectRoot: sharedProject,
    });
    writeConversationBinding(stateDir, {
      conversationId: CONV_B,
      at: 4001,
      scopeKey: "ls:666:6666",
      projectRoot: sharedProject,
    });
    const a = new JobManager(stateDir, {
      now: () => 5000,
      env: { ANTIGRAVITY_PROJECT_ID: sharedProject },
      lsIdentity: { scopeKey: "ls:555:6555" },
    });
    const b = new JobManager(stateDir, {
      now: () => 5000,
      env: { ANTIGRAVITY_PROJECT_ID: sharedProject },
      lsIdentity: { scopeKey: "ls:666:6666" },
    });
    assert.equal(a.currentConversationId(), CONV_A);
    assert.equal(b.currentConversationId(), CONV_B);
    assert.equal(
      readConversationBinding(a.conversationBindingPath, {
        scopeKey: "ls:555:6555",
        projectRoot: sharedProject,
      })?.conversation_id,
      CONV_A,
    );
  } finally {
    cleanup(stateDir);
  }
});

test("by_scope and by_ppid always beat a shared by_project entry", () => {
  const stateDir = tmp();
  const sharedProject = path.join(stateDir, "shared");
  try {
    writeConversationBinding(stateDir, {
      conversationId: CONV_A,
      at: 4000,
      scopeKey: "ls:111:6111",
      projectRoot: sharedProject,
      ownerPpid: 1111,
    });
    writeConversationBinding(stateDir, {
      conversationId: CONV_B,
      at: 4001,
      scopeKey: "ls:222:6222",
      projectRoot: sharedProject,
      ownerPpid: 2222,
    });
    const withScope = readConversationBinding(path.join(stateDir, "active_conversation.json"), {
      scopeKey: "ls:111:6111",
      projectRoot: sharedProject,
      ownerPpid: 1111,
    });
    assert.equal(withScope?.conversation_id, CONV_A);
    const withPpid = readConversationBinding(path.join(stateDir, "active_conversation.json"), {
      ownerPpid: 2222,
      projectRoot: sharedProject,
    });
    assert.equal(withPpid?.conversation_id, CONV_B);
    // No identity at all: the global by_project pointer must not be inherited,
    // because it could belong to any other window in the same repository.
    const projectOnly = readConversationBinding(path.join(stateDir, "active_conversation.json"), {
      projectRoot: sharedProject,
    });
    assert.equal(projectOnly, null);
  } finally {
    cleanup(stateDir);
  }
});

test("by_ppid cannot bypass an explicitly different known scope", () => {
  const stateDir = tmp();
  try {
    fs.writeFileSync(
      path.join(stateDir, "active_conversation.json"),
      JSON.stringify({
        version: 2,
        by_ppid: {
          "555": {
            conversation_id: CONV_B,
            at: 4000,
            scope_key: "ls:222:6222",
            owner_ppid: 555,
          },
        },
      }),
    );
    assert.equal(
      readConversationBinding(path.join(stateDir, "active_conversation.json"), {
        scopeKey: "ls:111:6111",
        ownerPpid: 555,
      }),
      null,
    );
    assert.equal(
      readConversationBinding(path.join(stateDir, "active_conversation.json"), {
        scopeKey: "ls:222:6222",
        ownerPpid: 555,
      })?.conversation_id,
      CONV_B,
    );
  } finally {
    cleanup(stateDir);
  }
});

test("one scoped entry is never inherited by an unmatched window", () => {
  const stateDir = tmp();
  try {
    writeConversationBinding(stateDir, {
      conversationId: CONV_A,
      at: 4000,
      scopeKey: "ls:111:6111",
      ownerPpid: 1111,
    });
    assert.equal(
      readConversationBinding(path.join(stateDir, "active_conversation.json"), {
        scopeKey: "ls:222:6222",
        ownerPpid: 2222,
      }),
      null,
    );
    const unmatched = new JobManager(stateDir, {
      now: () => 5000,
      env: {},
      lsIdentity: { scopeKey: "ls:222:6222" },
    });
    assert.equal(unmatched.currentConversationId(), null);
    assert.equal(
      inferBindingScopeKey(path.join(stateDir, "active_conversation.json"), {
        ownerPpid: 2222,
      }),
      null,
    );
  } finally {
    cleanup(stateDir);
  }
});

test("a shared active_context.json never overrides this window's scoped project", () => {
  const stateDir = tmp();
  const projectA = path.join(stateDir, "project-a");
  const projectB = path.join(stateDir, "project-b");
  try {
    fs.writeFileSync(
      path.join(stateDir, "active_context.json"),
      JSON.stringify({ project_root: projectB, project_name: "b" }),
    );
    writeConversationBinding(stateDir, {
      conversationId: CONV_A,
      at: 4000,
      scopeKey: "ls:111:6111",
      projectRoot: projectA,
    });
    const a = new JobManager(stateDir, {
      now: () => 5000,
      env: { ANTIGRAVITY_PROJECT_ID: projectA },
      lsIdentity: { scopeKey: "ls:111:6111" },
    });
    assert.equal(a.currentConversationId(), CONV_A);
    assert.equal(a.boundConversationBinding()?.projectRoot, projectA);

    // Even without host project env, the scoped binding's project wins over
    // the globally shared active_context file.
    const scopedOnly = new JobManager(stateDir, {
      now: () => 5000,
      env: {},
      lsIdentity: { scopeKey: "ls:111:6111" },
    });
    assert.equal(scopedOnly.currentConversationId(), CONV_A);
    assert.equal(scopedOnly.boundConversationBinding()?.projectRoot, projectA);
  } finally {
    cleanup(stateDir);
  }
});

test("concurrent binding writes keep both scoped entries", async () => {
  const stateDir = tmp();
  try {
    await Promise.all([
      new Promise<void>((resolve) =>
        setImmediate(() => {
          writeConversationBinding(stateDir, {
            conversationId: CONV_A,
            at: 4000,
            scopeKey: "ls:111:6111",
          });
          resolve();
        }),
      ),
      new Promise<void>((resolve) =>
        setImmediate(() => {
          writeConversationBinding(stateDir, {
            conversationId: CONV_B,
            at: 4001,
            scopeKey: "ls:222:6222",
          });
          resolve();
        }),
      ),
    ]);
    const document = JSON.parse(
      fs.readFileSync(path.join(stateDir, "active_conversation.json"), "utf8"),
    );
    assert.equal(document.by_scope["ls:111:6111"].conversation_id, CONV_A);
    assert.equal(document.by_scope["ls:222:6222"].conversation_id, CONV_B);
  } finally {
    cleanup(stateDir);
  }
});

test("by_ppid aliases are pruned on write for dead and stale windows", () => {
  const stateDir = tmp();
  try {
    writeConversationBinding(stateDir, {
      conversationId: CONV_A,
      at: 4000,
      scopeKey: "ls:111:6111",
      ownerPpid: 999999,
      isPidAlive: (pid) => pid !== 999999,
    });
    writeConversationBinding(stateDir, {
      conversationId: CONV_B,
      at: 4001,
      scopeKey: "ls:222:6222",
      ownerPpid: 888888,
      isPidAlive: (pid) => pid !== 999999,
    });
    let raw = JSON.parse(
      fs.readFileSync(path.join(stateDir, "active_conversation.json"), "utf8"),
    );
    assert.equal(raw.by_ppid["999999"], undefined);
    assert.equal(raw.by_ppid["888888"].conversation_id, CONV_B);

    // An alive but stale alias is pruned once a newer write arrives.
    writeConversationBinding(stateDir, {
      conversationId: CONV_A,
      at: 1000,
      scopeKey: "ls:333:6333",
      ownerPpid: 777777,
    });
    writeConversationBinding(stateDir, {
      conversationId: CONV_B,
      at: 1000 + 8 * 24 * 3600,
      scopeKey: "ls:444:6444",
      ownerPpid: 666666,
    });
    raw = JSON.parse(
      fs.readFileSync(path.join(stateDir, "active_conversation.json"), "utf8"),
    );
    assert.equal(raw.by_ppid["777777"], undefined);
    assert.equal(raw.by_ppid["666666"].conversation_id, CONV_B);
  } finally {
    cleanup(stateDir);
  }
});

test("host ANTIGRAVITY_CONVERSATION_ID is authoritative for the window", () => {
  const stateDir = tmp();
  try {
    fs.writeFileSync(
      path.join(stateDir, "active_conversation.json"),
      JSON.stringify({ conversation_id: CONV_B, at: 4000 }),
    );
    const m = manager(stateDir, "ls:888:6888", 5000, {
      ANTIGRAVITY_CONVERSATION_ID: CONV_A,
    });
    assert.equal(m.currentConversationId(), CONV_A);
    assert.equal(m.boundConversationBinding()?.conversationId, CONV_A);
  } finally {
    cleanup(stateDir);
  }
});

test("stale scoped bindings expire for wake routing but not panel display", () => {
  const stateDir = tmp();
  try {
    writeConversationBinding(stateDir, {
      conversationId: CONV_A,
      at: 1000,
      scopeKey: "ls:999:6999",
    });
    const m = manager(stateDir, "ls:999:6999", 100_000);
    assert.equal(m.currentConversationId(), null);
    assert.equal(m.boundConversationBinding()?.conversationId, CONV_A);
  } finally {
    cleanup(stateDir);
  }
});

test("single-hub Windows advisory hook origin beats a stale activePanelOpen", () => {
  const stateDir = tmp();
  const appDataDir = path.join(stateDir, "antigravity");
  const daemonDir = path.join(appDataDir, "daemon");
  const scopeKey = `ls:${process.pid}:6111`;
  try {
    fs.mkdirSync(daemonDir, { recursive: true });
    const writeHub = (port: number): void => {
      fs.writeFileSync(
        path.join(daemonDir, `hub_${port}.json`),
        JSON.stringify({
          pid: process.pid,
          httpPort: port,
          httpsPort: port + 1,
          csrfToken: `csrf-${port}`,
          lsVersion: "2.39.0",
        }),
      );
    };
    writeHub(6111);
    const manager = new JobManager(stateDir, {
      now: () => 5000,
      env: {},
      appDataDir,
      lsIdentity: {
        scopeKey,
        pid: process.pid,
        httpPort: 6111,
      },
      presenceLockInspector: () => ({ state: "advisory", aliveOwnerPids: [] }),
    });
    manager.recordActivePanelOpen(CONV_A, null);
    recordDispatchOrigin(stateDir, {
      conversationId: CONV_B,
      scopeKey,
      ownerPpid: process.ppid,
      at: 5000,
    });

    assert.equal(
      manager.resolveDispatchOriginConversationId(),
      CONV_B,
      "the fresh single-hub advisory origin must outrank the stale panel open",
    );

    // A second live hub makes advisory ambiguous: fail closed instead of
    // silently falling back to the stale in-memory panel.
    writeHub(6222);
    assert.equal(manager.resolveDispatchOriginConversationId(), null);
  } finally {
    cleanup(stateDir);
  }
});
