import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_SHOWN_HOSTS,
  hostedByPeople,
  hostedByText,
  joinedParts,
  keepOnlyHosts,
  readShownHosts,
  shownHostsColumns,
  shownHostsProblem,
  startingShownHosts,
} from "./shown-hosts.ts";

const S = "11111111-1111-4111-8111-111111111111";
const D = "22222222-2222-4222-8222-222222222222";

test("names join with commas and an ampersand", () => {
  assert.equal(hostedByText([]), "");
  assert.equal(hostedByText([{ name: "Dana" }]), "Dana");
  assert.equal(hostedByText([{ name: "Dana" }, { name: "Ben" }]), "Dana & Ben");
  assert.equal(hostedByText([{ name: "Dana" }, { name: "Ben" }, { name: "Sandra" }]), "Dana, Ben & Sandra");
  assert.deepEqual(joinedParts([1, 2, 3]), [1, ", ", 2, " & ", 3]);
});

test("reading cleans names, drops empty ones and repeats, and keeps links only for accounts", () => {
  assert.equal(readShownHosts(null), null);
  assert.equal(readShownHosts("Dana"), null);
  assert.deepEqual(
    readShownHosts([
      { user_id: D, name: "  Dana  " },
      { name: "Ben", link: true, user_id: "not-an-id" },
      { name: "   " },
      { user_id: D.toUpperCase(), name: "Dana again" },
      { user_id: S, name: "Sandra", link: false },
      "junk",
    ]),
    [
      { user_id: D, name: "Dana", link: true },
      { name: "Ben" },
      { user_id: S, name: "Sandra", link: false },
    ],
  );
  const many = Array.from({ length: 12 }, (_, i) => ({ name: `P${i}` }));
  assert.equal(readShownHosts(many)!.length, MAX_SHOWN_HOSTS);
});

test("a line longer than hosted_by can hold is a problem", () => {
  assert.equal(shownHostsProblem([{ name: "Dana" }]), null);
  assert.ok(shownHostsProblem([{ name: "a".repeat(70) }, { name: "b".repeat(60) }]));
});

test("someone who stopped hosting stays on the line by name", () => {
  assert.deepEqual(
    keepOnlyHosts(
      [
        { user_id: D, name: "Dana", link: true },
        { user_id: S, name: "Sandra", link: true },
      ],
      new Set([S]),
    ),
    [{ name: "Dana" }, { user_id: S, name: "Sandra", link: true }],
  );
});

test("the form starts from the list, or the old text as one name", () => {
  const hosts = new Set([S, D]);
  assert.deepEqual(startingShownHosts(null, hosts), []);
  assert.deepEqual(startingShownHosts({ hosted_by: "Aunt Linda & Grandma Jo", hosts_shown: null }, hosts), [
    { name: "Aunt Linda & Grandma Jo" },
  ]);
  assert.deepEqual(
    startingShownHosts({ hosted_by: "Dana & Ben", hosts_shown: [{ user_id: D, name: "Dana" }, { name: "Ben" }] }, hosts),
    [{ user_id: D, name: "Dana", link: true }, { name: "Ben" }],
  );
});

test("a save with a list writes the list and its text", () => {
  const list = [{ user_id: D, name: "Dana", link: true }, { name: "Ben" }];
  assert.deepEqual(shownHostsColumns(list, "ignored", null), { hosted_by: "Dana & Ben", hosts_shown: list });
  assert.deepEqual(shownHostsColumns([], "ignored", list), { hosted_by: null, hosts_shown: null });
});

test("an older app's save keeps the list while its text matches, and drops it once changed", () => {
  const saved = [{ user_id: D, name: "Dana" }, { name: "Ben" }];
  assert.deepEqual(shownHostsColumns(null, "Dana & Ben", saved), { hosted_by: "Dana & Ben" });
  assert.deepEqual(shownHostsColumns(null, "Dana, Ben & Sandra", saved), {
    hosted_by: "Dana, Ben & Sandra",
    hosts_shown: null,
  });
  assert.deepEqual(shownHostsColumns(null, "", null), { hosted_by: null, hosts_shown: null });
});

test("the invitation links only accounts that asked for it and have a path", () => {
  const paths = new Map([
    [D, "/u/dana-abcdefghjk"],
    [S, "/u/sandra-mnpqrstuvw"],
  ]);
  assert.deepEqual(
    hostedByPeople(
      [
        { user_id: D, name: "Dana", link: true },
        { name: "Ben" },
        { user_id: S, name: "Sandra", link: true },
      ],
      paths,
    ),
    [
      { name: "Dana", href: "/u/dana-abcdefghjk" },
      { name: "Ben", href: null },
      { name: "Sandra", href: "/u/sandra-mnpqrstuvw" },
    ],
  );
  // Nobody links: the invitation shows the text.
  assert.equal(hostedByPeople([{ user_id: D, name: "Dana", link: false }, { name: "Ben" }], paths), null);
  assert.equal(hostedByPeople([{ user_id: "33333333-3333-4333-8333-333333333333", name: "Gone", link: true }], paths), null);
  assert.equal(hostedByPeople(null, paths), null);
});
