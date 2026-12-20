import assert from "node:assert/strict";
import { test } from "node:test";
import { emailCopies, fillGreeting, newGreetingSlot } from "./sent-email-copies.ts";

const slot = "greeting-1";

test("guests who got the same words share a copy, each with their own name", () => {
  const html = `<p>Hi ${slot},</p>`;
  const copies = emailCopies(
    [
      { html, guestIds: ["maria", "sofia"], greeting: "Maria and Sofia" },
      { html, guestIds: ["boq"], greeting: "Boq" },
    ],
    slot,
  );
  assert.deepEqual(copies, [
    {
      html,
      guests: [
        { id: "maria", greeting: "Maria and Sofia" },
        { id: "sofia", greeting: "Maria and Sofia" },
        { id: "boq", greeting: "Boq" },
      ],
    },
  ]);
});

test("an email that says something else is a copy of its own", () => {
  const copies = emailCopies(
    [
      { html: `${slot} Berkeley, CA`, guestIds: ["maria"], greeting: "Maria" },
      { html: `${slot} 1450 Sunnyside Ave`, guestIds: ["boq"], greeting: "Boq" },
    ],
    slot,
  );
  assert.deepEqual(copies.map((copy) => copy.guests.map((g) => g.id)), [["maria"], ["boq"]]);
});

test("a child both parents got an email for keeps the first, and a name nothing shows isn't kept", () => {
  const copies = emailCopies(
    [
      { html: "one", guestIds: ["maria", "sofia"], greeting: "Maria and Sofia" },
      { html: "two", guestIds: ["luis", "sofia"], greeting: "Luis and Sofia" },
    ],
    slot,
  );
  assert.deepEqual(copies, [
    { html: "one", guests: [{ id: "maria", greeting: null }, { id: "sofia", greeting: null }] },
    { html: "two", guests: [{ id: "luis", greeting: null }] },
  ]);
});

test("the name goes in as text, everywhere the slot is", () => {
  assert.equal(fillGreeting(`Hi ${slot}, yes ${slot}`, slot, "<b>Ana</b> $&"), "Hi &lt;b&gt;Ana&lt;/b&gt; $&amp;, yes &lt;b&gt;Ana&lt;/b&gt; $&amp;");
  assert.equal(fillGreeting(`Hi ${slot},`, slot, null), "Hi there,");
  assert.equal(fillGreeting("No greeting", null, "Ana"), "No greeting");
  assert.notEqual(newGreetingSlot(), newGreetingSlot());
});
