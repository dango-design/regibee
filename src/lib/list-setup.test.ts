// Run with: node --test src/lib/list-setup.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { fiveDigitZip, setupCount, setupSteps, showSetup, type SetupFacts } from "./list-setup.ts";

const facts = (changes: Partial<SetupFacts> = {}): SetupFacts => ({
  itemCount: 0,
  boughtCount: 0,
  hasPaymentMethods: false,
  isPrivate: false,
  shared: false,
  boughtLabel: "Bought early",
  ...changes,
});

const done = (steps: { id: string; done: boolean }[]) => steps.filter((s) => s.done).map((s) => s.id);

test("a new list has every step left to do", () => {
  const steps = setupSteps(facts());
  assert.deepEqual(steps.map((s) => s.id), ["item", "bought", "payments", "share"]);
  assert.deepEqual(done(steps), []);
  assert.equal(setupCount(steps), "0 of 4");
  assert.equal(showSetup(steps, false), true);
});

test("each step is done once the list shows it", () => {
  assert.deepEqual(done(setupSteps(facts({ itemCount: 1 }))), ["item"]);
  assert.deepEqual(done(setupSteps(facts({ itemCount: 2, boughtCount: 1 }))), ["item", "bought"]);
  assert.deepEqual(done(setupSteps(facts({ hasPaymentMethods: true }))), ["payments"]);
  assert.deepEqual(done(setupSteps(facts({ shared: true }))), ["share"]);
});

test("a private list has no link to share", () => {
  const steps = setupSteps(facts({ isPrivate: true, shared: true }));
  assert.deepEqual(steps.map((s) => s.id), ["item", "bought", "payments"]);
  assert.equal(setupCount(steps), "0 of 3");
});

test("the bought step uses the list's own word", () => {
  const label = (boughtLabel: string) => setupSteps(facts({ boughtLabel })).find((s) => s.id === "bought")?.label;
  assert.equal(label("Bought early"), "Have something already? Mark it bought early");
  assert.equal(label("Already bought"), "Have something already? Mark it already bought");
});

test("the card hides once dismissed or finished", () => {
  const unfinished = setupSteps(facts({ itemCount: 1 }));
  assert.equal(showSetup(unfinished, true), false);
  const finished = setupSteps(facts({ itemCount: 1, boughtCount: 1, hasPaymentMethods: true, shared: true }));
  assert.equal(setupCount(finished), "4 of 4");
  assert.equal(showSetup(finished, false), false);
});

test("fiveDigitZip takes five digits and nothing else", () => {
  assert.equal(fiveDigitZip(" 94110 "), "94110");
  assert.equal(fiveDigitZip("9411"), null);
  assert.equal(fiveDigitZip("941101"), null);
  assert.equal(fiveDigitZip("94110-1234"), null);
  assert.equal(fiveDigitZip("9411a"), null);
});
