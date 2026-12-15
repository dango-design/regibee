// Pushes to a host's phone: an RSVP with its message, a comment, a suggestion
// and a request for an address. The pushes are caught by push-catcher.mjs.

import { randomUUID } from "node:crypto";
import { expect, test } from "./test";
import { createAccount, createWishlist, db, signIn, uniqueEmail, uniqueId, waitForReact } from "./fixtures";
import { waitForEmail } from "./mailbox";
import { addPhone, pushesTo, waitForPush } from "./pushes";

/** An event with comments on, a co-host who can only view, and one guest per name. */
async function createShower(guestRows: { name: string; profile_id?: string }[]) {
  const host = await createAccount("Hal Host");
  const coHost = await createAccount("Cora Cohost");
  const id = uniqueId();
  const { data: event, error } = await db
    .from("events")
    .insert({ owner_id: host.id, slug: `e2e-event-${id}`, title: `Shower ${id}`, event_type: "gathering", allow_comments: true })
    .select("id, slug, title")
    .single();
  if (error) throw error;
  await db.from("event_hosts").insert({ event_id: event.id, user_id: coHost.id, role: "view" });
  const rows = guestRows.map((g) => ({
    event_id: event.id,
    name: g.name,
    email: uniqueEmail(g.name.toLowerCase()),
    profile_id: g.profile_id ?? null,
    token: randomUUID().replace(/-/g, ""),
  }));
  const { error: guestError } = await db.from("event_guests").insert(rows);
  if (guestError) throw guestError;
  return {
    host,
    coHost,
    event,
    hostPhone: await addPhone(host.id),
    coHostPhone: await addPhone(coHost.id),
    paths: rows.map((g) => `/e/${event.slug}?g=${g.token}`),
  };
}

const kindsFor = async (userId: string) =>
  ((await db.from("push_sends").select("kind").eq("user_id", userId).order("id")).data ?? []).map((row) => row.kind);

test("every host gets a push for an RSVP with its message, and for a comment", async ({ page, browser }) => {
  const { host, event, hostPhone, coHostPhone, paths } = await createShower([{ name: "Ann" }]);

  await page.goto(paths[0]);
  const going = page.getByRole("group", { name: "Your answer" }).getByRole("button", { name: "Going" });
  await expect(async () => {
    await going.click();
    await expect(going).toHaveAttribute("aria-pressed", "true", { timeout: 1000 });
  }).toPass();
  await page.getByRole("textbox", { name: "Message" }).fill("Can't wait!");
  await page.getByRole("button", { name: "Send RSVP" }).click();
  for (const phone of [hostPhone, coHostPhone]) {
    const push = await waitForPush(phone, `Ann is going to ${event.title}`);
    expect(push.body).toBe("“Can't wait!”");
    expect(push.data).toEqual({ path: `/events/${event.id}` });
  }

  await page.getByRole("textbox", { name: "Write a comment" }).fill("Who's bringing snacks?");
  await page.getByRole("button", { name: "Post", exact: true }).click();
  for (const phone of [hostPhone, coHostPhone]) {
    const push = await waitForPush(phone, `Ann commented on ${event.title}`);
    expect(push.body).toBe("Who's bringing snacks?");
    expect(push.data).toEqual({ path: `/events/${event.id}`, opens: `/events/${event.id}?tab=comments` });
    // The message posted with the RSVP didn't send a second push.
    expect(await pushesTo(phone)).toHaveLength(2);
  }
  // The migration lets the log take the new kind.
  await expect.poll(() => kindsFor(host.id)).toEqual(["rsvp", "comment"]);

  // A host's own comment tells nobody.
  const hostPage = await (await browser.newContext()).newPage();
  await signIn(hostPage, host);
  await hostPage.goto(`/dashboard/events/${event.id}?tab=comments`);
  const box = hostPage.getByRole("textbox", { name: "Write a comment" });
  await waitForReact(box);
  await box.fill("I am!");
  await hostPage.getByRole("button", { name: "Post", exact: true }).click();
  await expect(hostPage.getByText("I am!")).toBeVisible();
  // Ann's next comment comes after it, so once that arrives the host's would have too.
  await page.getByRole("textbox", { name: "Write a comment" }).fill("Thanks!");
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await expect.poll(async () => (await pushesTo(coHostPhone)).map((push) => push.body)).toEqual([
    "“Can't wait!”",
    "Who's bringing snacks?",
    "Thanks!",
  ]);
  await hostPage.context().close();
});

test("a host on the guest list gets no push for their own comment", async ({ page }) => {
  const { event, coHost, hostPhone, coHostPhone, paths } = await createShower([{ name: "Cora" }]);
  await db.from("event_guests").update({ profile_id: coHost.id }).eq("event_id", event.id);
  await page.goto(paths[0]);
  await page.getByRole("textbox", { name: "Write a comment" }).fill("See you there");
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await waitForPush(hostPhone, `Cora commented on ${event.title}`);
  expect(await pushesTo(coHostPhone)).toEqual([]);
});

test("a list's owner gets a push for a suggestion and for a request for their address", async ({ page }) => {
  const owner = await createAccount("Maya Ortiz");
  const { registry } = await createWishlist(owner.id, { settings: { shipping_address: null } });
  const phone = await addPhone(owner.id);

  await page.goto(`/r/${registry.slug}`);
  const suggest = page.getByRole("button", { name: "Suggest an item" });
  await waitForReact(suggest);
  await suggest.click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Item name").fill("Stacking rings");
  await dialog.getByLabel("Your Name").fill("Aunt Rosa");
  await dialog.getByLabel("Your Email").fill(uniqueEmail("rosa"));
  await dialog.locator('button[type="submit"]').click();
  const suggestion = await waitForPush(phone, "💡 Aunt Rosa suggested “Stacking rings”");
  expect(suggestion.data).toEqual({ path: `/registry/${registry.id}/suggestions` });

  await page.goto(`/r/${registry.slug}`);
  const giftThis = page.getByRole("button", { name: "Gift this" });
  await waitForReact(giftThis);
  await giftThis.click();
  dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Ask Maya for their address" }).click();
  await dialog.getByLabel("Your Name").fill("Alex Kim");
  await dialog.getByLabel("Your Email").fill(uniqueEmail("alex"));
  await dialog.getByRole("button", { name: "Ask for address" }).click();
  const request = await waitForPush(phone, "Alex Kim asked for your address");
  const { data: saved } = await db.from("address_requests").select("id").eq("registry_id", registry.id).single();
  expect(request.data).toEqual({ path: "/", opens: `/address-request/${saved!.id}` });
  // The emails still go.
  await waitForEmail(owner.email, "Alex Kim asked for your address");
  await waitForEmail(owner.email, '💡 Aunt Rosa suggested "Stacking rings"');
  await expect.poll(() => kindsFor(owner.id)).toEqual(["suggestion", "address_request"]);
});
