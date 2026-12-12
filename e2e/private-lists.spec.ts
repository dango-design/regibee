// A private list opens only for its owner and co-managers. Making a list
// private takes it off its events, and guests can't give gifts on it, even
// through the API (supabase/migrations/20261115084541_private_lists.sql).

import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { chooseOption, createAccount, createExchangeEvent, createWishlist, db, signIn, waitForReact } from "./fixtures";
import { localSupabase } from "./local-supabase";

test("a private list opens only for its owner and co-managers", async ({ page, browser }) => {
  const owner = await createAccount("Pia Owner");
  const coManager = await createAccount("Cole Manager");
  const { registry, item } = await createWishlist(owner.id);
  await db.from("registries").update({ listed_on_profile: true }).eq("id", registry.id);
  const { error: managerError } = await db
    .from("registry_managers")
    .insert({ registry_id: registry.id, user_id: coManager.id, role: "manager" });
  if (managerError) throw managerError;
  // The list is on an event, where the event's guests can find it.
  const { event } = await createExchangeEvent(owner.id, [{ name: "Pia", email: owner.email }]);
  const { error: linkError } = await db
    .from("event_registries")
    .insert({ event_id: event.id, registry_id: registry.id, linked_by: owner.id });
  if (linkError) throw linkError;

  // The owner makes it private. The page warns that people lose access.
  await signIn(page, owner);
  await page.goto(`/dashboard/registry/${registry.id}/settings`);
  // Who can open it shows its value, with Change.
  const sharing = page.locator("#sharing");
  await expect(sharing.getByText("Public", { exact: true })).toBeVisible();
  const changeAccess = page.getByRole("button", { name: "Change who can open it" });
  await waitForReact(changeAccess);
  await changeAccess.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("radio", { name: /^Private/ }).click();
  // Nothing saves until the owner confirms the warning.
  await expect(dialog.getByText(/People with the link won't be able to open it/)).toBeVisible();
  await expect(dialog.getByText(/any groups it's shared with/)).toBeVisible();
  await dialog.getByRole("button", { name: "Make private" }).click();
  await expect(sharing.getByText("Saved", { exact: true })).toBeVisible();
  await expect(page.getByText("Private lists don't show on your profile.")).toBeVisible();
  await expect(page.getByText(`/r/${registry.slug}`)).toBeHidden();

  const { data: saved } = await db
    .from("registries")
    .select("is_private, is_public, listed_on_profile")
    .eq("id", registry.id)
    .single();
  expect(saved).toEqual({ is_private: true, is_public: false, listed_on_profile: false });
  const { count: onEvents } = await db
    .from("event_registries")
    .select("registry_id", { count: "exact", head: true })
    .eq("registry_id", registry.id);
  expect(onEvents).toBe(0);

  // Someone with the link gets the not-found page.
  const stranger = await (await browser.newContext()).newPage();
  const response = await stranger.goto(`/r/${registry.slug}`);
  expect(response?.status()).toBe(404);
  await expect(stranger).toHaveTitle(/Not Found/);

  // The owner and the co-manager can still open it.
  await page.goto(`/r/${registry.slug}`);
  await expect(page.getByRole("heading", { name: registry.title })).toBeVisible();
  const managerPage = await (await browser.newContext()).newPage();
  await signIn(managerPage, coManager);
  await managerPage.goto(`/r/${registry.slug}`);
  await expect(managerPage.getByRole("heading", { name: registry.title })).toBeVisible();
  await expect(managerPage.getByRole("link", { name: "Edit list" })).toBeVisible();

  // A guest who knows the item can't reserve it through the API.
  const guest = createClient(localSupabase().apiUrl, localSupabase().anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: signInError } = await guest.auth.signInAnonymously();
  if (signInError) throw signInError;
  const { error: reserveError } = await guest.rpc("reserve_registry_item", {
    p_item_id: item.id,
    p_buyer_name: "Sneaky Guest",
    p_quantity: 1,
  });
  expect(reserveError?.message).toContain("This list is private");

  // It can't go back on an event while it's private.
  const { error: relinkError } = await db
    .from("event_registries")
    .insert({ event_id: event.id, registry_id: registry.id, linked_by: owner.id });
  expect(relinkError?.message).toContain("A private list can't be shared");
});

test("the Share panel makes a list private after a warning, and opens it again", async ({ page, browser }) => {
  const owner = await createAccount("Sasha Owner");
  const { registry } = await createWishlist(owner.id);
  await db.from("registries").update({ listed_on_profile: true }).eq("id", registry.id);
  const { event } = await createExchangeEvent(owner.id, [{ name: "Sasha", email: owner.email }]);
  const { error: linkError } = await db
    .from("event_registries")
    .insert({ event_id: event.id, registry_id: registry.id, linked_by: owner.id });
  if (linkError) throw linkError;

  await signIn(page, owner);
  await page.goto(`/dashboard/registry/${registry.id}`);
  const share = page.getByRole("button", { name: "Share", exact: true });
  await waitForReact(share);
  await share.click();
  const panel = page.getByRole("dialog", { name: "Share" });
  await expect(panel.getByRole("button", { name: /Who can open it/ })).toHaveText(/Public/);

  // Picking Private warns, naming the event, and saves nothing yet.
  await chooseOption(panel, /Who can open it/, "Private");
  await expect(panel.getByText("Make this list private?")).toBeVisible();
  await expect(panel.getByText(new RegExp(`comes off ${event.title}, your profile`))).toBeVisible();
  const { data: before } = await db.from("registries").select("is_private").eq("id", registry.id).single();
  expect(before?.is_private).toBe(false);

  await panel.getByRole("button", { name: "Make private" }).click();
  await expect(panel.getByText("This list is private")).toBeVisible();
  await expect(panel.getByRole("textbox", { name: "List link" })).toBeHidden();
  // The panel shows the choice at once, then saves it.
  await expect(panel.getByText("Saved")).toBeVisible();

  const { data: saved } = await db
    .from("registries")
    .select("is_private, is_public, listed_on_profile")
    .eq("id", registry.id)
    .single();
  expect(saved).toEqual({ is_private: true, is_public: false, listed_on_profile: false });
  const { count: onEvents } = await db
    .from("event_registries")
    .select("registry_id", { count: "exact", head: true })
    .eq("registry_id", registry.id);
  expect(onEvents).toBe(0);

  const stranger = await (await browser.newContext()).newPage();
  expect((await stranger.goto(`/r/${registry.slug}`))?.status()).toBe(404);

  // Anyone with the link saves at once, with no warning, and the link shows again.
  await chooseOption(panel, /Who can open it/, "Anyone with the link");
  await expect(panel.getByRole("textbox", { name: "List link" })).toHaveValue(new RegExp(`/r/${registry.slug}$`));
  await expect(panel.getByText("Saved")).toBeVisible();
  const { data: reopened } = await db
    .from("registries")
    .select("is_private, is_public")
    .eq("id", registry.id)
    .single();
  expect(reopened).toEqual({ is_private: false, is_public: false });
  expect((await stranger.goto(`/r/${registry.slug}`))?.status()).toBe(200);
  await expect(stranger.getByRole("heading", { name: registry.title })).toBeVisible();
});

test("new lists start as anyone with the link", async ({ page }) => {
  const owner = await createAccount("Nia Owner");
  await signIn(page, owner);
  await page.goto("/dashboard/registry/new");
  const baby = page.getByRole("button", { name: /^A baby/ });
  await waitForReact(baby);
  await baby.click();
  const title = `Nia's Baby Registry ${Date.now()}`;
  await page.getByLabel(/Registry name/).fill(title);
  await page.getByRole("button", { name: "Create registry" }).click();
  await page.waitForURL(/\/dashboard\/registry\/[0-9a-f-]+$/);

  const { data: made } = await db
    .from("registries")
    .select("is_private, is_public")
    .eq("owner_id", owner.id)
    .eq("title", title)
    .single();
  expect(made).toEqual({ is_private: false, is_public: false });
});
