// A signed-out guest who RSVPs or gives a gift is offered a free account,
// and an account finds the gifts given with its email on Saved → Given
// (src/lib/account-prompt.ts, src/lib/gifts-given-server.ts).

import { randomUUID } from "node:crypto";
import { expect, test } from "./test";
import { createAccount, createRegistryWithItem, db, reserveGift, signIn, uniqueEmail, uniqueId } from "./fixtures";
import { linkCalled, waitForEmail } from "./mailbox";

test("a gift given signed out shows under Given once the guest signs in with that email", async ({ page }) => {
  const { owner, registry, item } = await createRegistryWithItem();
  const gil = await createAccount("Gil Giver");

  // Gil gives signed out, typing the email in capitals.
  await reserveGift(page, { slug: registry.slug, name: "Gil Giver", email: gil.email.toUpperCase() });
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "I bought it" }).click();
  await dialog.getByRole("button", { name: "Yes, I bought it" }).click();
  await expect(dialog.getByRole("heading", { name: "Thank you!" })).toBeVisible();
  // The thank-you offers an account that goes on to start a wishlist, with the name and email filled in.
  const signUp = dialog.getByRole("link", { name: "Create a free account" });
  const href = new URL((await signUp.getAttribute("href"))!, "http://localhost");
  expect(href.pathname).toBe("/signup");
  expect(href.searchParams.get("redirect")).toBe("/dashboard/new");
  expect(href.searchParams.get("email")).toBe(gil.email.toUpperCase());
  expect(href.searchParams.get("name")).toBe("Gil Giver");
  await dialog.getByRole("button", { name: "Done" }).click();
  // On a later visit to the list, the card stays until it's closed.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Keep track of this gift and start your own wishlist" })).toBeVisible();

  // A gift to a fund with Gil's email, a gift the owner recorded with it (Gil
  // never gave it to Regibee), and one released, which isn't Gil's anymore.
  const { data: fund, error: fundError } = await db
    .from("cash_funds")
    .insert({ registry_id: registry.id, title: `Diapers fund ${uniqueId()}` })
    .select("id, title")
    .single();
  if (fundError) throw fundError;
  const { data: recordedItem, error: recordedItemError } = await db
    .from("registry_items")
    .insert({ registry_id: registry.id, title: `Recorded blanket ${uniqueId()}`, quantity_needed: 2 })
    .select("id, title")
    .single();
  if (recordedItemError) throw recordedItemError;
  const { data: releasedItem, error: releasedItemError } = await db
    .from("registry_items")
    .insert({ registry_id: registry.id, title: `Released bottle ${uniqueId()}`, quantity_needed: 1 })
    .select("id, title")
    .single();
  if (releasedItemError) throw releasedItemError;
  const { error: purchasesError } = await db.from("purchases").insert([
    { cash_fund_id: fund.id, buyer_name: "Gil", buyer_email: gil.email, amount: 25, status: "purchased" },
    {
      registry_item_id: recordedItem.id,
      buyer_name: "Gil",
      buyer_email: gil.email,
      status: "purchased",
      recorded_by: owner.id,
    },
    { registry_item_id: releasedItem.id, buyer_name: "Gil", buyer_email: gil.email, status: "cancelled" },
  ]);
  if (purchasesError) throw purchasesError;

  await signIn(page, gil);
  await page.goto("/dashboard/saved/given");
  const list = page.getByRole("region", { name: registry.title });
  const itemCard = list.getByRole("link", { name: item.title });
  await expect(itemCard).toHaveAttribute("href", `/r/${registry.slug}?item=${item.id}`);
  await expect(list.getByText(fund.title)).toBeVisible();
  await expect(list.getByText("You gave $25")).toBeVisible();
  await expect(page.getByText(recordedItem.title)).toHaveCount(0);
  await expect(page.getByText(releasedItem.title)).toHaveCount(0);

  // Signed in, the list offers no account.
  await page.goto(`/r/${registry.slug}`);
  await expect(page.getByText(item.title).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Keep track of this gift and start your own wishlist" })).toHaveCount(0);
});

test("a signed-out guest's RSVP offers an account until they close it", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const guestEmail = uniqueEmail("gwen");
  const id = uniqueId();
  const { data: event, error } = await db
    .from("events")
    .insert({ owner_id: host.id, slug: `e2e-account-${id}`, title: `Game Night ${id}`, event_type: "gathering" })
    .select("id, slug, title")
    .single();
  if (error) throw error;
  const token = randomUUID().replace(/-/g, "");
  const { error: guestError } = await db
    .from("event_guests")
    .insert({ event_id: event.id, name: "Gwen", email: guestEmail, token, rsvp_status: "pending" });
  if (guestError) throw guestError;

  const rsvpPath = `/e/${event.slug}?g=${token}`;
  await page.goto(rsvpPath);
  // Nothing to offer before the guest answers.
  await expect(page.getByRole("heading", { name: "Planning something too?" })).toHaveCount(0);
  await expect(async () => {
    await page.getByRole("button", { name: "Going" }).click();
    await expect(page.getByRole("button", { name: "Going" })).toHaveAttribute("aria-pressed", "true", { timeout: 1000 });
  }).toPass();
  await page.getByRole("button", { name: "Send RSVP" }).click();

  const card = page.getByRole("region", { name: "Planning something too?" });
  await expect(card).toBeVisible();
  await expect(card.getByText("Find this event on your Events tab")).toBeVisible();
  await expect(card.getByText(`Sign up or log in with ${guestEmail} to find this event there.`)).toBeVisible();
  const href = new URL((await card.getByRole("link", { name: "Make your own invitation" }).getAttribute("href"))!, "http://localhost");
  expect(href.searchParams.get("redirect")).toBe("/dashboard/new?first=events");
  // Logging in comes back to the guest's own link.
  const logIn = new URL((await card.getByRole("link", { name: "Log in" }).getAttribute("href"))!, "http://localhost");
  expect(logIn.searchParams.get("redirect")).toBe(rsvpPath);

  // The confirmation email offers the same.
  const confirmation = await waitForEmail(guestEmail, `You're going to ${event.title}`);
  const fromEmail = new URL(linkCalled(confirmation, "Sign up free"));
  // Only where the link was differs, so accounts from each can be counted.
  expect(href.searchParams.get("from")).toBe("offer_rsvp");
  expect(fromEmail.searchParams.get("from")).toBe("email_rsvp");
  for (const name of ["redirect", "email", "name"]) {
    expect(fromEmail.searchParams.get(name)).toBe(href.searchParams.get(name));
  }
  expect(href.searchParams.get("name")).toBe("Gwen");

  // On a later visit it's still there, until the guest closes it.
  await page.reload();
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "Close" }).click();
  await expect(card).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "You're going" })).toBeVisible();
  await expect(card).toHaveCount(0);

  // The sign-up page opens with the guest's name and email filled in, so only the password is left.
  await page.goto(`${href.pathname}${href.search}`);
  await expect(page.getByRole("textbox", { name: "Your name" })).toHaveValue("Gwen");
  await expect(page.getByRole("textbox", { name: "Email" })).toHaveValue(guestEmail);

  // Going to log in and back keeps where they came from, and the account saves it
  // for account_confirmed (src/lib/new-accounts.ts).
  await page.getByRole("link", { name: "Sign in", exact: true }).click();
  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page).toHaveURL(/\/signup\?.*from=offer_rsvp/);
  await page.getByRole("textbox", { name: "Your name" }).fill("Gwen");
  await page.getByRole("textbox", { name: "Email" }).fill(guestEmail);
  await page.getByLabel("Password").fill("a-test-password");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText(`We sent a link to ${guestEmail}`)).toBeVisible();
  const { data: accounts, error: accountsError } = await db.auth.admin.listUsers({ perPage: 1000 });
  if (accountsError) throw accountsError;
  expect(accounts.users.find((user) => user.email === guestEmail)?.user_metadata.signup_source).toBe("offer_rsvp");
});

test("a guest with an account, and a guest of an event with no occasion, get no offer in the confirmation email", async ({ page }) => {
  const host = await createAccount("Hana Host");
  const member = await createAccount("Mia Member");
  const helperEmail = uniqueEmail("hugo");
  const id = uniqueId();
  const { data: events, error } = await db
    .from("events")
    .insert([
      { owner_id: host.id, slug: `e2e-offer-${id}`, title: `Picnic ${id}`, event_type: "gathering" },
      { owner_id: host.id, slug: `e2e-quiet-${id}`, title: `Remembering Ro ${id}`, event_type: "other" },
    ])
    .select("id, slug, title");
  if (error) throw error;

  for (const { event, name, email } of [
    { event: events[0], name: "Mia", email: member.email },
    { event: events[1], name: "Hugo", email: helperEmail },
  ]) {
    const token = randomUUID().replace(/-/g, "");
    const { error: guestError } = await db
      .from("event_guests")
      .insert({ event_id: event.id, name, email, token, rsvp_status: "pending" });
    if (guestError) throw guestError;
    await page.goto(`/e/${event.slug}?g=${token}`);
    await expect(async () => {
      await page.getByRole("button", { name: "Going" }).click();
      await expect(page.getByRole("button", { name: "Going" })).toHaveAttribute("aria-pressed", "true", { timeout: 1000 });
    }).toPass();
    await page.getByRole("button", { name: "Send RSVP" }).click();
    const confirmation = await waitForEmail(email, `You're going to ${event.title}`);
    expect(confirmation.html).not.toContain("Sign up free");
  }
  // The card on the page keeps its quieter words for an event with no occasion.
  await expect(page.getByRole("heading", { name: "Keep track of this with a free account" })).toBeVisible();
});
