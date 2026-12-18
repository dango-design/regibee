import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_SHOWN_HOSTS,
  hostedByPeople,
  hostedByText,
  joinedParts,
  keepOnlyHosts,
  linkChoices,
  linkKey,
  readShownHosts,
  shownHostsColumns,
  shownHostsProblem,
  startingShownHosts,
  withLink,
} from "./shown-hosts.ts";

const S = "11111111-1111-4111-8111-111111111111";
const D = "22222222-2222-4222-8222-222222222222";
/** Linda's and Dana's public ids. */
const L = "k7m2p9qx4t";
const DP = "h3j8w2rn5v";
const HOSTS = [
  { userId: S, name: "Sandra Okafor", publicId: "abcdefghjk" },
  { userId: D, name: "Dana Reyes", publicId: DP },
];
const LINDA = { publicId: L, name: "Linda Chen", path: `/u/linda-chen-${L}`, photoUrl: null };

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
  const hosts = HOSTS;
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

test("a name links to someone who doesn't host, by their public id", () => {
  assert.deepEqual(
    readShownHosts([
      { name: "The Hostess", profile: L },
      { name: "Again", profile: L },
      { name: "Bad", profile: "not an id" },
      { user_id: D, name: "Dana", profile: L },
    ]),
    [{ name: "The Hostess", profile: L }, { name: "Again" }, { name: "Bad" }, { user_id: D, name: "Dana", link: true }],
  );
  assert.deepEqual(hostedByPeople([{ name: "The Hostess", profile: L }], new Map([[L, LINDA.path]])), [
    { name: "The Hostess", href: LINDA.path },
  ]);
});

test("a profile that can't be linked anymore stays on the line by name", () => {
  const list = [{ name: "The Hostess", profile: L }];
  assert.deepEqual(keepOnlyHosts(list, new Set([S]), new Set([L])), list);
  assert.deepEqual(keepOnlyHosts(list, new Set([S])), [{ name: "The Hostess" }]);
  assert.equal(hostedByPeople(list, new Map()), null);
  assert.deepEqual(startingShownHosts({ hosts_shown: list }, HOSTS, [LINDA]), list);
  assert.deepEqual(startingShownHosts({ hosts_shown: list }, HOSTS), [{ name: "The Hostess" }]);
});

test("someone linked by profile who became a host is on the form as a host, once", () => {
  assert.deepEqual(startingShownHosts({ hosts_shown: [{ name: "Aunt Dana", profile: DP }] }, HOSTS), [
    { user_id: D, name: "Aunt Dana", link: true },
  ]);
  assert.deepEqual(
    startingShownHosts({ hosts_shown: [{ name: "Aunt Dana", profile: DP }, { user_id: D, name: "Dana" }] }, HOSTS),
    [{ name: "Aunt Dana" }, { user_id: D, name: "Dana", link: true }],
  );
});

test("a name can link to any host or followed person another name doesn't", () => {
  const dana = { ...LINDA, publicId: DP, name: "Dana Reyes" };
  const list = [{ name: "The Hostess" }, { user_id: S, name: "Sandra", link: true }, { user_id: D, name: "Dana", link: false }];
  // Sandra is linked already, and Dana, a host who is followed too, shows once.
  assert.deepEqual(
    linkChoices(list, 0, HOSTS, [dana, LINDA]).map((c) => c.key),
    [D, L],
  );
  assert.deepEqual(
    linkChoices(list, 1, HOSTS, [LINDA]).map((c) => c.key),
    [S, D, L],
  );
});

test("linking keeps a typed name, fills an empty one, and puts each account on the line once", () => {
  const [dana, linda] = linkChoices([{ name: "x" }], 0, HOSTS, [LINDA]).slice(1);
  const list = [{ name: "The Hostess" }, { name: "" }, { user_id: D, name: "Dana", link: false }];
  assert.deepEqual(withLink(list, 0, linda)[0], { name: "The Hostess", profile: L });
  assert.deepEqual(withLink(list, 1, linda)[1], { name: "Linda Chen", profile: L });
  assert.deepEqual(withLink(list, 0, dana), [{ user_id: D, name: "The Hostess", link: true }, { name: "" }, { name: "Dana" }]);
  // Off again: a host stays on the line as a host.
  assert.deepEqual(withLink([{ user_id: D, name: "Dana", link: true }], 0, null), [{ user_id: D, name: "Dana", link: false }]);
  assert.deepEqual(withLink([{ name: "The Hostess", profile: L }], 0, null), [{ name: "The Hostess" }]);
  assert.equal(linkKey({ user_id: D, name: "Dana", link: false }), null);
});
