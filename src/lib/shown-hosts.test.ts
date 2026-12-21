import { test } from "node:test";
import assert from "node:assert/strict";
import {
  EMAIL_NAME_FITS,
  hostsGuestsSee,
  MAX_PEOPLE_PER_NAME,
  MAX_SHOWN_HOSTS,
  accountsOnLine,
  emailName,
  hostedByPeople,
  hostedByText,
  joinedParts,
  keepOnlyHosts,
  linkChoices,
  linkKey,
  linkKeys,
  linkTargets,
  readShownHosts,
  shownHostsColumns,
  shownHostsProblem,
  startingShownHosts,
  withLink,
  withLinks,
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
/** Tom's public id: Linda's husband, who doesn't host either. */
const T = "m4n5p6q7r8";
const TOM = { publicId: T, name: "Tom Chen", path: `/u/tom-chen-${T}`, photoUrl: "https://example.com/tom.jpg" };
/** Profile paths as targets, for hostedByPeople. */
const targets = (paths: [string, string][]) => new Map(paths.map(([key, path]) => [key, { name: key, path, photoUrl: null }]));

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
  const paths = targets([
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
  assert.deepEqual(hostedByPeople([{ name: "The Hostess", profile: L }], linkTargets([], [LINDA])), [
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

// ── One name for several people ────────────────────────────

test("one name can stand for several people, the first where older app builds read it", () => {
  const grandparents = { user_id: S, name: "the soon-to-be grandparents", link: true, also: [{ profile: L }, { profile: T }] };
  assert.deepEqual(readShownHosts([grandparents]), [grandparents]);
  assert.deepEqual(linkKeys(grandparents), [S, L, T]);
  assert.equal(linkKey(grandparents), S);
  // A person on another name already, a repeat and junk drop out; the name stays.
  assert.deepEqual(
    readShownHosts([
      { name: "Linda", profile: L },
      { name: "the grandparents", profile: T, also: [{ profile: L }, { profile: T }, { user_id: "nope" }, { user_id: D }] },
    ]),
    [
      { name: "Linda", profile: L },
      { name: "the grandparents", profile: T, also: [{ user_id: D }] },
    ],
  );
  const many = Array.from({ length: 10 }, (_, i) => ({ profile: `abcdefgh${"jkmnpqrstu"[i]}${"a"}` }));
  assert.equal(readShownHosts([{ name: "Everyone", also: many }])![0].also!.length, MAX_PEOPLE_PER_NAME - 1);
});

test("linking a name to several people keeps their order and fills an empty name with theirs", () => {
  const choices = linkChoices([{ name: "" }], 0, HOSTS, [LINDA, TOM]);
  const [, dana, linda, tom] = choices;
  assert.deepEqual(withLinks([{ name: "" }], 0, [linda, tom]), [{ name: "Linda Chen & Tom Chen", profile: L, also: [{ profile: T }] }]);
  assert.deepEqual(withLinks([{ name: "the grandparents" }], 0, [tom, dana]), [
    { name: "the grandparents", profile: T, also: [{ user_id: D }] },
  ]);
  // A host chosen here comes off the name they were on.
  assert.deepEqual(
    withLinks([{ name: "Dana & Linda", profile: L, also: [{ user_id: D }] }, { name: "Mom" }], 1, [dana]),
    [{ name: "Dana & Linda", profile: L }, { user_id: D, name: "Mom", link: true }],
  );
  // Off: the hosts stay, unlinked, and the profiles go.
  assert.deepEqual(withLinks([{ name: "the grandparents", profile: T, also: [{ user_id: D }] }], 0, []), [
    { user_id: D, name: "the grandparents", link: false },
  ]);
  // Someone another name links to isn't offered again.
  assert.deepEqual(
    linkChoices([{ name: "a", profile: L, also: [{ user_id: D }] }, { name: "b" }], 1, HOSTS, [LINDA, TOM]).map((c) => c.key),
    [S, T],
  );
});

test("a name for several people links to the first and lists them all on the invitation", () => {
  const line = [{ name: "the grandparents", profile: L, also: [{ profile: T }, { user_id: D }] }, { name: "Ben" }];
  const linked = linkTargets([{ userId: D, name: "Dana Reyes", path: "/u/dana-reyes-h3j8w2rn5v" }], [LINDA, TOM]);
  assert.deepEqual(hostedByPeople(line, linked), [
    {
      name: "the grandparents",
      href: LINDA.path,
      people: [
        { name: "Linda Chen", href: LINDA.path, photoUrl: null },
        { name: "Tom Chen", href: TOM.path, photoUrl: TOM.photoUrl },
        { name: "Dana Reyes", href: "/u/dana-reyes-h3j8w2rn5v", photoUrl: null },
      ],
    },
    { name: "Ben", href: null },
  ]);
  // Only one left who may be linked: a plain link to them.
  assert.deepEqual(hostedByPeople(line, linkTargets([], [TOM])), [
    { name: "the grandparents", href: TOM.path },
    { name: "Ben", href: null },
  ]);
});

test("someone in a group who stops hosting comes off it, and the rest stay linked", () => {
  const line = [{ name: "the grandparents", user_id: D, link: true, also: [{ profile: L }] }];
  assert.deepEqual(keepOnlyHosts(line, new Set([S]), new Set([L])), [{ name: "the grandparents", profile: L }]);
  assert.deepEqual(keepOnlyHosts(line, new Set([S])), [{ name: "the grandparents" }]);
  // A profile in a group whose account now hosts joins as a host.
  assert.deepEqual(startingShownHosts({ hosts_shown: [{ name: "the aunts", profile: L, also: [{ profile: DP }] }] }, HOSTS, [LINDA]), [
    { name: "the aunts", profile: L, also: [{ user_id: D }] },
  ]);
});

test("the accounts on the line are the hosts guests see, linked or not", () => {
  assert.equal(accountsOnLine(null), null);
  assert.deepEqual(
    accountsOnLine([
      { name: "the grandparents", profile: L, also: [{ user_id: D }] },
      { user_id: S, name: "Sandra", link: false },
      { name: "Ben" },
    ]),
    new Set([D, S]),
  );
  assert.deepEqual(accountsOnLine([]), new Set());
  // A line of typed names only: the owner is the host guests see.
  assert.deepEqual(hostsGuestsSee({ owner_id: S, hosts_shown: [{ name: "Aunt Linda & Grandma Jo" }] }), new Set([S]));
  assert.deepEqual(hostsGuestsSee({ owner_id: S, hosts_shown: [{ name: "Dana", user_id: D, link: false }] }), new Set([D]));
  assert.equal(hostsGuestsSee({ owner_id: S, hosts_shown: null }), null);
});

test("emails come from the name the host picked, the line when it's short, or its first name", () => {
  assert.equal(emailName({ email_name: "  The Chens  ", hosted_by: "Dana" }), "The Chens");
  assert.equal(emailName({ hosted_by: "Dana & Ben" }), "Dana & Ben");
  const long = "the soon-to-be grandparents & Maya and Sam";
  assert.ok(long.length > EMAIL_NAME_FITS);
  assert.equal(
    emailName({ hosted_by: long, hosts_shown: [{ name: "the soon-to-be grandparents" }, { name: "Maya and Sam" }] }),
    "The soon-to-be grandparents",
  );
  // An event from before the list keeps its whole line.
  assert.equal(emailName({ hosted_by: long, hosts_shown: null }), "The soon-to-be grandparents & Maya and Sam");
  assert.equal(emailName({ email_name: "the Chens" }), "the Chens");
  assert.equal(emailName({ email_name: " ", hosted_by: null }), null);
});
