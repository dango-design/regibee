// The support team's read-only view of any account, list and event, at
// /support (see "Support view" in CLAUDE.md). Only accounts in support_emails
// can open it, it changes nothing, and every look is recorded in
// support_views.

import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "./test";
import {
  createAccount,
  createRegistryWithItem,
  createWishlist,
  db,
  reserveGift,
  signIn,
  uniqueEmail,
  waitForReact,
} from "./fixtures";
import { localSupabase } from "./local-supabase";

async function supportViews(supportUserId: string) {
  const { data, error } = await db
    .from("support_views")
    .select("what, account_id, registry_id, event_id")
    .eq("support_user_id", supportUserId)
    .order("id");
  if (error) throw error;
  return data;
}

/** Buttons that add, edit, delete or save something and can still be clicked. */
async function liveEditButtons(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll("button")]
      .filter((b) => !b.closest("[inert]") && /\b(add|edit|delete|save|send|remove|cancel)\b/i.test(b.textContent ?? ""))
      .map((b) => b.textContent?.trim()),
  );
}

test("the support team sees any account and list, read only, and each look is recorded", async ({ browser }) => {
  // It opens every kind of support page in turn, which takes longer than
  // one test's usual minute on GitHub's runners.
  test.slow();
  const owner = await createAccount("Pia Owner");
  const { registry, item } = await createWishlist(owner.id);
  const { error: ideaError } = await db
    .from("gift_ideas")
    .insert({ owner_id: owner.id, recipient: "Mom", title: `Silk Scarf ${registry.id.slice(0, 8)}` });
  if (ideaError) throw ideaError;
  // An event the owner hosts, with one guest.
  const { data: event, error: eventError } = await db
    .from("events")
    .insert({ owner_id: owner.id, slug: `e2e-support-${registry.id.slice(0, 8)}`, event_type: "birthday", title: `Pia's Party ${registry.id.slice(0, 8)}` })
    .select("id, title")
    .single();
  if (eventError) throw eventError;
  const { error: eventGuestError } = await db
    .from("event_guests")
    .insert({ event_id: event.id, name: "Gus Guest", email: uniqueEmail("gus"), token: crypto.randomUUID().replace(/-/g, "") });
  if (eventGuestError) throw eventGuestError;

  // A guest reserves the item. Then the owner hides what's been reserved
  // from themselves and makes the list private.
  const guestEmail = uniqueEmail("glinda");
  const guest = await browser.newContext();
  await reserveGift(await guest.newPage(), { slug: registry.slug, name: "Glinda Guest", email: guestEmail });
  await guest.close();
  const { error: updateError } = await db
    .from("registries")
    .update({ is_private: true, is_public: false, settings: { ...registry.settings, hide_reservations: true } })
    .eq("id", registry.id);
  if (updateError) throw updateError;

  // A group the owner made, and a group gift someone else started on the
  // owner's list, with one pledge the owner never sees.
  const { data: group, error: groupError } = await db
    .from("groups")
    .insert({ owner_id: owner.id, name: `Pia's family ${registry.id.slice(0, 8)}` })
    .select("id, name")
    .single();
  if (groupError) throw groupError;
  const { error: memberError } = await db.from("group_members").insert({ group_id: group.id, name: "Rosa Relative", email: uniqueEmail("rosa") });
  if (memberError) throw memberError;
  const organizer = await createAccount("Oz Organizer");
  const { data: groupGift, error: groupGiftError } = await db
    .from("group_gifts")
    .insert({ token: crypto.randomUUID().replace(/-/g, ""), registry_id: registry.id, item_id: item.id, organizer_id: organizer.id })
    .select("id")
    .single();
  if (groupGiftError) throw groupGiftError;
  const pledgerEmail = uniqueEmail("scarecrow");
  const { error: pledgeError } = await db.from("group_gift_pledges").insert({
    group_gift_id: groupGift.id,
    token: crypto.randomUUID().replace(/-/g, ""),
    name: "Scarecrow Pledger",
    email: pledgerEmail,
    amount: 25,
  });
  if (pledgeError) throw pledgeError;

  const support = await createAccount("Sid Support");
  const { error: supportError } = await db.from("support_emails").insert({ email: support.email.toLowerCase() });
  if (supportError) throw supportError;
  const stranger = await createAccount("Nia Nobody");

  // Signed out, or signed in without being on the team: not found.
  const signedOut = await (await browser.newContext()).newPage();
  expect((await signedOut.goto("/support"))?.status()).toBe(404);
  expect((await signedOut.goto(`/support/lists/${registry.id}`))?.status()).toBe(404);
  expect((await signedOut.goto(`/support/events/${event.id}`))?.status()).toBe(404);
  expect((await signedOut.goto(`/support/events/${event.id}/edit`))?.status()).toBe(404);
  expect((await signedOut.goto(`/support/users/${owner.id}/settings`))?.status()).toBe(404);
  expect((await signedOut.goto(`/support/groups/${group.id}`))?.status()).toBe(404);
  expect((await signedOut.goto(`/support/group-gifts/${groupGift.id}`))?.status()).toBe(404);
  const strangerPage = await (await browser.newContext()).newPage();
  await signIn(strangerPage, stranger);
  await strangerPage.getByRole("button", { name: /Account menu/ }).click();
  await expect(strangerPage.getByRole("menuitem", { name: "Account settings" })).toBeVisible();
  await expect(strangerPage.getByRole("menuitem", { name: "Support" })).toHaveCount(0);
  expect((await strangerPage.goto("/support"))?.status()).toBe(404);
  expect((await strangerPage.goto(`/support/users/${owner.id}`))?.status()).toBe(404);
  expect((await strangerPage.goto(`/support/lists/${registry.id}`))?.status()).toBe(404);
  expect((await strangerPage.goto(`/support/events/${event.id}`))?.status()).toBe(404);

  // The support account finds the Support link in its account menu.
  const page = await (await browser.newContext()).newPage();
  await signIn(page, support);
  await page.getByRole("button", { name: /Account menu/ }).click();
  await page.getByRole("menuitem", { name: "Support" }).click();
  await expect(page.getByRole("heading", { name: "Find an account, list or event" })).toBeVisible();

  // Searching by email finds the owner's account, and the list and event they
  // own, though neither title has the email in it.
  await page.getByRole("searchbox", { name: "Search" }).fill(owner.email);
  await page.getByRole("searchbox", { name: "Search" }).press("Enter");
  await expect(page.getByRole("link", { name: new RegExp(registry.title) })).toHaveAttribute("href", `/support/lists/${registry.id}`);
  await expect(page.getByRole("link", { name: new RegExp(event.title) })).toHaveAttribute("href", `/support/events/${event.id}`);
  await page.getByRole("link", { name: /^Pia Owner/ }).click();
  await expect(page.getByRole("heading", { name: "Pia Owner" })).toBeVisible();
  await expect(page.getByText(owner.email).first()).toBeVisible();
  await expect(page.getByText(`Silk Scarf ${registry.id.slice(0, 8)}`)).toBeVisible();
  await expect(page.getByText("For Mom")).toBeVisible();

  // The private list opens as its owner's own manage page: nothing reserved.
  await page.getByRole("link", { name: new RegExp(registry.title) }).click();
  await expect(page.getByRole("heading", { name: registry.title })).toBeVisible();
  // The owner's view, below the group gift that names the same item.
  const itemCard = page.locator('[data-slot="card"]').filter({ has: page.getByRole("heading", { name: item.title }) });
  await expect(itemCard).toBeVisible();
  await expect(page.getByText("1 of 1 available")).toBeVisible();
  await expect(page.getByText(/The owner hides what's been reserved from themselves/)).toBeVisible();
  await expect(page.getByText("Glinda Guest")).toHaveCount(0);
  // Read only: the owner's buttons are there, but none of them can be clicked.
  await expect(page.locator("[inert]").getByText("Add item").first()).toBeAttached();
  expect(await liveEditButtons(page)).toEqual([]);
  // The list is private, so Share says so and offers no link to open.
  await page.getByRole("button", { name: "Share", exact: true }).click();
  const privateShare = page.getByRole("dialog", { name: "Share" });
  await expect(privateShare.getByText("This list is private")).toBeVisible();
  await expect(privateShare.getByRole("link", { name: "Open list" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(privateShare).toHaveCount(0);

  // Showing the hidden gifts shows the guest's reservation, on the owner's
  // Gift Activity tab, which still opens.
  await page.getByRole("link", { name: "Show hidden gifts" }).click();
  await expect(page.getByText(/Showing the gifts the owner hid from themselves/)).toBeVisible();
  await expect(page.getByText(/of 1 available/)).toHaveCount(0);
  await page.getByRole("tab", { name: /Gift Activity/ }).click();
  await expect(page.getByText("Glinda Guest")).toBeVisible();
  await expect(page.getByText(guestEmail)).toBeVisible();

  // On the Items tab, the item's tag opens who gave it, with nothing to change.
  await page.getByRole("tab", { name: /Items/ }).click();
  await itemCard.getByRole("button", { name: /Glinda/ }).click();
  const gifts = page.getByRole("dialog", { name: /^Gifts for/ });
  await expect(gifts.getByText(guestEmail)).toBeVisible();
  await expect(gifts.getByRole("button", { name: /^Change/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(gifts).toHaveCount(0);

  // The list's Settings page opens from the list's support page, as the owner
  // sees it, with its managers. Nothing on it can be clicked either.
  await page.goto(`/support/lists/${registry.id}`);
  await page.locator(`a[href="/support/lists/${registry.id}/settings"]`).first().click();
  await expect(page.getByRole("heading", { name: / settings$/ })).toBeVisible();
  await expect(page.locator('input[name="title"]')).toHaveValue(registry.title);
  await expect(page.getByText(owner.email)).toBeVisible();
  await expect(page.locator("[inert]").getByRole("button", { name: "Change who can open it" })).toBeAttached();
  expect(await liveEditButtons(page)).toEqual([]);
  // A wishlist has no checklist, so its support page doesn't link one.
  await expect(page.locator(`a[href="/support/lists/${registry.id}/checklist"]`)).toHaveCount(0);
  // The support pages have a loading screen, so the not-found page answers 200.
  await page.goto(`/support/lists/${registry.id}/checklist`);
  await expect(page.getByRole("heading", { name: "There's nothing here" })).toBeVisible();

  // A baby registry's checklist opens as its managers see it. Its filters
  // still work, and adding from it doesn't.
  const baby = await createRegistryWithItem();
  const storeUrl = "https://example.com/support-item";
  const { error: linkError } = await db.from("registry_items").update({ external_url: storeUrl }).eq("id", baby.item.id);
  if (linkError) throw linkError;
  await page.goto(`/support/lists/${baby.registry.id}`);
  // The item opens its store page, and its menu only shares and shops.
  const storeLink = page.getByRole("link", { name: baby.item.title });
  await expect(storeLink).toHaveAttribute("href", storeUrl);
  await expect(storeLink).toHaveAttribute("target", "_blank");
  await page.getByRole("button", { name: `More actions for ${baby.item.title}` }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["Share", "Shop"]);
  await page.keyboard.press("Escape");
  // Share opens the list as a guest sees it. Who can open it can't be changed.
  await page.getByRole("button", { name: "Share", exact: true }).click();
  const share = page.getByRole("dialog", { name: "Share" });
  await expect(share.locator("[inert]").getByText("Who can open it").first()).toBeVisible();
  const [guestView] = await Promise.all([
    page.waitForEvent("popup"),
    share.getByRole("link", { name: "Open list" }).click(),
  ]);
  await expect(guestView).toHaveURL(new RegExp(`/r/${baby.registry.slug}$`));
  await expect(guestView.getByText(baby.item.title).first()).toBeVisible();
  await guestView.close();
  await page.keyboard.press("Escape");
  await expect(share).toHaveCount(0);
  // None of that changed the list, so its setup card's Share step isn't ticked.
  const { data: untouched } = await db.from("registries").select("settings").eq("id", baby.registry.id).single();
  expect(untouched?.settings?.setup_shared).toBeUndefined();
  await page.locator(`a[href="/support/lists/${baby.registry.id}/checklist"]`).first().click();
  await expect(page.getByRole("heading", { name: "Checklist" })).toBeVisible();
  const all = page.getByRole("button", { name: "All", exact: true });
  await all.click();
  await expect(all).toHaveAttribute("aria-pressed", "true");
  expect(await liveEditButtons(page)).toEqual([]);

  // The owner's event opens from their account as the owner sees it.
  await page.goto(`/support/users/${owner.id}`);
  await page.getByRole("link", { name: new RegExp(event.title) }).click();
  await expect(page.getByRole("heading", { name: event.title })).toBeVisible();
  // The tabs still work.
  await page.getByRole("navigation", { name: "Event" }).getByRole("link", { name: /^Guests/ }).click();
  await expect(page.getByText("Gus Guest", { exact: true })).toBeVisible();
  // The guest list's filters work, and nothing that sends or adds is there.
  const noReply = page.getByRole("group", { name: "Show" }).getByRole("button", { name: /^No reply/ });
  await noReply.click();
  await expect(noReply).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Send invitations")).toHaveCount(0);
  expect(await liveEditButtons(page)).toEqual([]);
  // A guest's details open as the host sees them, with nothing to change.
  await page.getByRole("button", { name: "See Gus Guest" }).click();
  const details = page.getByRole("dialog", { name: "Gus Guest" });
  await expect(details.getByRole("heading", { name: "Gus Guest" })).toBeVisible();
  await expect(details.getByText("Remove guest")).toHaveCount(0);
  await expect(details.locator("[inert]").getByRole("button", { name: "Copy link" })).toBeVisible();
  expect(await liveEditButtons(page)).toEqual([]);
  await details.getByRole("button", { name: "Close", exact: true }).first().click();
  await expect(details).toHaveCount(0);
  // The Overview's links switch tabs too.
  await page.getByRole("navigation", { name: "Event" }).getByRole("link", { name: /^Overview/ }).click();
  await page.getByRole("link", { name: "See all guests" }).click();
  await expect(page.getByText("Gus Guest", { exact: true })).toBeVisible();

  // The event's edit page opens from its support page, with the host's
  // choices, and nothing on it can be changed or saved.
  await page.locator(`a[href="/support/events/${event.id}/edit"]`).click();
  await expect(page.getByRole("heading", { name: "Edit event" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Event name" })).toHaveValue(event.title);
  await expect(page.locator("[inert]").getByText("Save changes").first()).toBeAttached();
  expect(await liveEditButtons(page)).toEqual([]);

  // The owner's Account page opens from their account, with their settings.
  await page.goto(`/support/users/${owner.id}`);
  await page.locator(`a[href="/support/users/${owner.id}/settings"]`).click();
  await expect(page.getByRole("heading", { name: "Account", exact: true })).toBeVisible();
  // Not the address's "Name (optional)". The * marks a required field.
  await expect(page.getByRole("textbox", { name: "Name *", exact: true })).toHaveValue("Pia Owner");
  await expect(page.getByRole("heading", { name: "Gift emails" })).toBeVisible();
  expect(await liveEditButtons(page)).toEqual([]);

  // The owner's group opens from their account, with its people, read only.
  await page.goto(`/support/users/${owner.id}`);
  await page.locator(`a[href="/support/groups/${group.id}"]`).click();
  // Inside the read-only page, so out of the accessibility tree: find it by its tag.
  await expect(page.locator("h1", { hasText: group.name })).toBeVisible();
  await expect(page.getByText("Rosa Relative")).toBeVisible();
  expect(await liveEditButtons(page)).toEqual([]);

  // The group gift on the owner's list opens from the list's support page,
  // as its organizer sees it: every pledge, with its email.
  await page.goto(`/support/lists/${registry.id}`);
  await page.locator(`a[href="/support/group-gifts/${groupGift.id}"]`).click();
  await expect(page.getByRole("heading", { name: "What the organizer sees" })).toBeVisible();
  await expect(page.getByText("Scarecrow Pledger")).toBeVisible();
  await expect(page.getByText(pledgerEmail)).toBeVisible();
  expect(await liveEditButtons(page)).toEqual([]);
  // The organizer's account lists it too.
  await page.goto(`/support/users/${organizer.id}`);
  await expect(page.locator(`a[href="/support/group-gifts/${groupGift.id}"]`)).toBeVisible();

  // The owner's Home opens from their account, as they see it today, with
  // their list on it. The list opens its support page, and opening Home
  // accepts none of their invites.
  await page.goto(`/support/users/${owner.id}`);
  await page.locator(`a[href="/support/users/${owner.id}/home"]`).click();
  // The account's page links the list too, so wait for Home itself.
  await expect(page).toHaveURL(new RegExp(`/support/users/${owner.id}/home$`));
  await expect(page.getByRole("heading", { name: "Your lists" })).toBeVisible();
  await expect(page.getByRole("link", { name: registry.title }).first()).toHaveAttribute("href", `/support/lists/${registry.id}`);
  expect(await liveEditButtons(page)).toEqual([]);
  // Nothing on it leads to the owner's own pages, which the support account can't open.
  expect(await page.locator('main a[href^="/dashboard"]:not([inert] a)').count()).toBe(0);

  // A pasted list link finds the list.
  await page.goto("/support");
  // Text typed before React takes over the page is cleared, and the search
  // then runs with an empty field.
  const search = page.getByRole("searchbox", { name: "Search" });
  await waitForReact(search);
  await search.fill(`https://www.regibee.com/r/${registry.slug}`);
  await search.press("Enter");
  await expect(page.getByRole("link", { name: new RegExp(registry.title) })).toBeVisible();

  // Each account, list and event opened was recorded, and searching wasn't.
  expect(await supportViews(support.id)).toEqual([
    { what: "account", account_id: owner.id, registry_id: null, event_id: null },
    { what: "list", account_id: owner.id, registry_id: registry.id, event_id: null },
    { what: "hidden_gifts", account_id: owner.id, registry_id: registry.id, event_id: null },
    // The list's page again, then its Settings page.
    { what: "list", account_id: owner.id, registry_id: registry.id, event_id: null },
    { what: "list", account_id: owner.id, registry_id: registry.id, event_id: null },
    // The baby registry's page, then its checklist.
    { what: "list", account_id: baby.owner.id, registry_id: baby.registry.id, event_id: null },
    { what: "list", account_id: baby.owner.id, registry_id: baby.registry.id, event_id: null },
    { what: "account", account_id: owner.id, registry_id: null, event_id: null },
    { what: "event", account_id: owner.id, registry_id: null, event_id: event.id },
    // The event's edit page.
    { what: "event", account_id: owner.id, registry_id: null, event_id: event.id },
    // The account again, then its Account page.
    { what: "account", account_id: owner.id, registry_id: null, event_id: null },
    { what: "account", account_id: owner.id, registry_id: null, event_id: null },
    // The account again, then its group, recorded as a look at the account.
    { what: "account", account_id: owner.id, registry_id: null, event_id: null },
    { what: "account", account_id: owner.id, registry_id: null, event_id: null },
    // The list again, then the group gift, under the organizer's account.
    { what: "list", account_id: owner.id, registry_id: registry.id, event_id: null },
    { what: "list", account_id: organizer.id, registry_id: registry.id, event_id: null },
    { what: "account", account_id: organizer.id, registry_id: null, event_id: null },
    // The owner's account again, then their Home.
    { what: "account", account_id: owner.id, registry_id: null, event_id: null },
    { what: "account", account_id: owner.id, registry_id: null, event_id: null },
  ]);

  // Being on the team gives the account's own session nothing more through
  // the API: it can't read the owner's gift ideas or check who's on the team.
  const api = createClient(localSupabase().apiUrl, localSupabase().anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: signInError } = await api.auth.signInWithPassword({ email: support.email, password: support.password });
  if (signInError) throw signInError;
  const { data: ideas } = await api.from("gift_ideas").select("id").eq("owner_id", owner.id);
  expect(ideas ?? []).toHaveLength(0);
  const { error: rpcError } = await api.rpc("is_support", { p_user: support.id });
  expect(rpcError).not.toBeNull();
  const { data: views } = await api.from("support_views").select("id");
  expect(views ?? []).toHaveLength(0);
});
