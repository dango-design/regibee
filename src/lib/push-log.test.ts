// Run with: node --test src/lib/push-log.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expoMessages } from "./push.ts";
import { PUSH_KINDS, pushSendRows, summarizeReceipts } from "./push-log.ts";

const token = (n: number) => `ExponentPushToken[token-${n}]`;
const NOW = "2026-12-07T08:00:00.000Z";
const notice = { title: "Glinda is going to Shower", path: "/events/e1" };

test("pushSendRows makes one row per account, counting its phones and Expo's answers", () => {
  const owners = new Map([
    [token(1), "elphaba"],
    [token(2), "elphaba"],
    [token(3), "fiyero"],
  ]);
  const [messages] = expoMessages([...owners.keys()], notice);
  const rows = pushSendRows(
    "rsvp",
    owners,
    [
      {
        messages,
        result: {
          tickets: [
            { status: "ok", id: "t1" },
            { status: "error", details: { error: "DeviceNotRegistered" } },
            { status: "ok", id: "t3" },
          ],
        },
      },
    ],
    NOW
  );
  assert.deepEqual(rows, [
    {
      user_id: "elphaba",
      kind: "rsvp",
      phones: 2,
      accepted: 1,
      refused: 1,
      send_errors: ["DeviceNotRegistered"],
      tickets: [{ id: "t1", token: token(1) }],
      checked_at: null,
      delivered: null,
      failed: null,
    },
    {
      user_id: "fiyero",
      kind: "rsvp",
      phones: 1,
      accepted: 1,
      refused: 0,
      send_errors: [],
      tickets: [{ id: "t3", token: token(3) }],
      checked_at: null,
      delivered: null,
      failed: null,
    },
  ]);
});

test("pushSendRows closes a row at once when Expo accepted none of its pushes", () => {
  const owners = new Map([
    [token(1), "elphaba"],
    [token(2), "elphaba"],
  ]);
  const [messages] = expoMessages([...owners.keys()], notice);
  const [row] = pushSendRows("follow_request", owners, [{ messages, result: { failure: "HTTP500" } }], NOW);
  assert.equal(row.phones, 2);
  assert.equal(row.refused, 2);
  assert.deepEqual(row.send_errors, ["HTTP500"]);
  assert.equal(row.tickets, null);
  assert.equal(row.checked_at, NOW);
  assert.equal(row.delivered, 0);
  assert.equal(row.failed, 0);
});

test("pushSendRows counts a message with no ticket as refused", () => {
  const owners = new Map([
    [token(1), "elphaba"],
    [token(2), "elphaba"],
  ]);
  const [messages] = expoMessages([...owners.keys()], notice);
  const [row] = pushSendRows("item_given", owners, [{ messages, result: { tickets: [{ status: "ok", id: "t1" }] } }], NOW);
  assert.equal(row.accepted, 1);
  assert.equal(row.refused, 1);
  assert.deepEqual(row.send_errors, ["NoTicket"]);
});

test("pushSendRows never puts the push's text in a row", () => {
  const owners = new Map([[token(1), "elphaba"]]);
  const [messages] = expoMessages([...owners.keys()], { title: "🎁 Glinda bought “Broom”", body: "Elphaba's list", path: "/registry/r1" });
  const rows = pushSendRows("item_given", owners, [{ messages, result: { tickets: [{ status: "ok", id: "t1" }] } }], NOW);
  const saved = JSON.stringify(rows);
  assert.equal(saved.includes("Glinda"), false);
  assert.equal(saved.includes("Broom"), false);
  assert.equal(saved.includes("/registry/r1"), false);
});

test("summarizeReceipts counts delivered, failed and waiting pushes, and finds gone phones", () => {
  const tickets = [
    { id: "t1", token: token(1) },
    { id: "t2", token: token(2) },
    { id: "t3", token: token(3) },
    { id: "t4", token: token(4) },
  ];
  const summary = summarizeReceipts(tickets, {
    t1: { status: "ok" },
    t2: { status: "error", details: { error: "DeviceNotRegistered" } },
    t3: { status: "error", details: { error: "MessageRateExceeded" } },
  });
  assert.deepEqual(summary, {
    delivered: 1,
    failed: 2,
    receipt_errors: ["DeviceNotRegistered", "MessageRateExceeded"],
    gone: [token(2)],
    waiting: 1,
  });
});

test("the newest migration of the check allows exactly the kinds the server sends", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261215060959_push_comments_suggestions_addresses.sql", import.meta.url), "utf8");
  const check = sql.match(/kind in \(([^)]*)\)/);
  assert.ok(check, "the migration has a check on kind");
  const allowed = [...check[1].matchAll(/'([a-z_]+)'/g)].map((match) => match[1]);
  assert.deepEqual(allowed.sort(), [...PUSH_KINDS].sort());
});
