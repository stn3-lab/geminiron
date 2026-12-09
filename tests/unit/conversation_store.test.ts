import { test } from "vitest";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { DatabaseSync } from "node:sqlite";

import { verifyWakeDelivery } from "../../src/wake/notifier";
import {
  readConversationDbHead,
  readConversationStepHead,
} from "../../src/wake/conversation_store";

const CONVERSATION = "99999999-9999-4999-8999-999999999999";

function tmp(prefix = "geminiron-store-"): string {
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

function createDb(dbPath: string): void {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  try {
    db.exec("CREATE TABLE steps (idx integer, step_payload blob, PRIMARY KEY (idx))");
    db.exec("INSERT INTO steps (idx, step_payload) VALUES (0, 'a'), (1, 'b')");
  } finally {
    db.close();
  }
}

test("DB probe distinguishes absent, available, and unreadable files", () => {
  const base = tmp();
  try {
    const missing = path.join(base, "conversations", "missing.db");
    assert.equal(readConversationDbHead(missing).state, "absent");

    const good = path.join(base, "conversations", "good.db");
    createDb(good);
    const available = readConversationDbHead(good);
    assert.equal(available.state, "available");
    assert.equal(available.reader, "node:sqlite");
    assert.equal(available.stepCount, 2);
    assert.equal(available.maxStepIndex, 1);
    const cli = readConversationDbHead(good, true);
    assert.equal(cli.state, "available");
    assert.equal(cli.reader, "sqlite3");
    assert.equal(cli.stepCount, 2);

    const corrupt = path.join(base, "conversations", "corrupt.db");
    fs.writeFileSync(corrupt, "definitely not sqlite");
    const unreadable = readConversationDbHead(corrupt);
    assert.equal(unreadable.state, "unreadable");
    assert.equal(unreadable.available, false);
  } finally {
    cleanup(base);
  }
});

test("an unreadable DB with no transcript fallback is never verified", async () => {
  const base = tmp();
  try {
    const dbPath = path.join(base, "conversations", `${CONVERSATION}.db`);
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    fs.writeFileSync(dbPath, "not sqlite");
    const baseline = readConversationStepHead(CONVERSATION, { agyDataDir: base });
    assert.equal(baseline.db.state, "unreadable");
    const result = await verifyWakeDelivery({
      conversationId: CONVERSATION,
      wakeToken: "gmw-feedface",
      baseline,
      agyDataDir: base,
      timeoutMs: 20,
      pollMs: 5,
    });
    assert.equal(result.verified, false);
    assert.match(result.reason, /db_unreadable/);
  } finally {
    cleanup(base);
  }
});

test("an unreadable DB verified by transcript advancement is accepted", async () => {
  const base = tmp();
  try {
    const dbPath = path.join(base, "conversations", `${CONVERSATION}.db`);
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    fs.writeFileSync(dbPath, "not sqlite");
    const transcript = path.join(
      base,
      "brain",
      CONVERSATION,
      ".system_generated",
      "logs",
      "transcript.jsonl",
    );
    fs.mkdirSync(path.dirname(transcript), { recursive: true });
    fs.writeFileSync(transcript, `${JSON.stringify({ step_index: 0 })}\n`);
    const baseline = readConversationStepHead(CONVERSATION, { agyDataDir: base });
    assert.equal(baseline.db.state, "unreadable");
    assert.equal(baseline.transcript.available, true);
    // Grow the transcript while polling.
    const timer = setTimeout(() => {
      fs.appendFileSync(transcript, `${JSON.stringify({ step_index: 1 })}\n`);
    }, 10);
    const result = await verifyWakeDelivery({
      conversationId: CONVERSATION,
      wakeToken: "gmw-feedface",
      baseline,
      agyDataDir: base,
      timeoutMs: 200,
      pollMs: 10,
    });
    clearTimeout(timer);
    assert.equal(result.verified, true);
    assert.equal(result.reason, "transcript_advanced_after_unreadable_db");
  } finally {
    cleanup(base);
  }
});
