import assert from "node:assert/strict";
import { test } from "node:test";
import { iconFor, planIcon } from "./plan-icons.ts";
import { READY_PLANS } from "./ready-plans.ts";

const name = (label: string) => iconFor(label)?.name ?? null;

test("a thing's words pick its icon, and the narrower word wins", () => {
  const cases: [string, string | null][] = [
    ["Order the cake", "cake"],
    ["Cake knife and lighter", "cake"],
    ["Make the guest list", "checklist"],
    ["Send the invitations", "invitation"],
    ["Put the registry on the invitation", "gift"],
    ["Borrow tables and chairs", "armchair"],
    ["Book the hall", "pin"],
    ["Books instead of cards", "book"],
    ["Don't say “baby”", "no-talking"],
    ["Don’t say baby", "no-talking"],
    ["Wishes for the baby", "pen"],
    ["Guess the price", "tag"],
    ["Guests arrive and get a drink", "guests"],
    ["Clean up", "trash"],
    ["Ice cream", "ice-cream"],
    ["Rice", null],
    ["Teacups", null],
    ["", null],
  ];
  for (const [label, icon] of cases) assert.equal(name(label), icon, label);
});

test("a drink without alcohol never gets a wine glass", () => {
  for (const label of ["Drinks with no alcohol", "Non-alcoholic wine", "Mocktails", "Champagne without alcohol"]) assert.equal(name(label), "cups", label);
  assert.equal(name("Bottles of wine"), "wine");
});

test("supplies take their heading's color, and activities are always the games' color", () => {
  assert.deepEqual(planIcon("supply", "Speaker", "Activities"), { name: "speaker", tone: "game" });
  assert.deepEqual(planIcon("supply", "Candles", "Decorations"), { name: "cake", tone: "decor" });
  // A heading the hosts made up.
  assert.deepEqual(planIcon("supply", "Candles", "Dorothy's box"), { name: "cake", tone: "food" });
  assert.deepEqual(planIcon("supply", "Skewers", "Food and drinks"), { name: "utensils", tone: "food" });
  assert.deepEqual(planIcon("activity", "Decorate cupcakes"), { name: "cake", tone: "game" });
});

test("something no rule knows gets a plain icon for its kind", () => {
  assert.equal(planIcon("todo", "Zzz").name, "checklist");
  assert.equal(planIcon("supply", "Zzz").name, "package");
  assert.equal(planIcon("activity", "Zzz").name, "dice");
  assert.equal(planIcon("time", "Zzz").name, "clock");
});

test("nearly everything on a ready-made plan has an icon of its own", () => {
  for (const kind of READY_PLANS) {
    const plan = kind.plan(kind.start({ expected: 20, minutes: 180, scene: null }));
    const labels = [...plan.todos, ...plan.supplies, ...plan.schedule].map((row) => row.label);
    const plain = labels.filter((label) => iconFor(label) === null);
    assert.ok(plain.length <= labels.length * 0.08, `${kind.id}: ${plain.join(", ")}`);
  }
});
