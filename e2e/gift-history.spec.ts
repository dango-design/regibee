// The gift history: gifts someone writes down, gifts from Regibee lists, a
// couple's page, a friend's profile, and the round-up after their own party.
// Only the account that owns it ever sees any of it.

import { createClient } from "@supabase/supabase-js";
import { expect, test, type Browser, type Page } from "./test";
import { createAccount, createWishlist, db, signIn, uniqueId, waitForReact } from "./fixtures";
import { localSupabase } from "./local-supabase";
import { addDays } from "../src/lib/gift-profile";
import { profilePath } from "../src/lib/profile-link";

const GIFTS = "/dashboard/following/gifts";
const today = () => new Date().toISOString().slice(0, 10);

type Account = Awaited<ReturnType<typeof createAccount>>;

async function followEachOther(a: Account, b: Account) {
  const approved_at = new Date().toISOString();
  await db
    .from("follows")
    .insert([
      { follower_id: a.id, followee_id: b.id, status: "approved", approved_at },
      { follower_id: b.id, followee_id: a.id, status: "approved", approved_at },
    ])
    .throwOnError();
}

async function pathOf(account: Account) {
  const { data } = await db.from("profiles").select("public_id, full_name").eq("id", account.id).single().throwOnError();
  return profilePath(data!);
}

async function buy(itemId: string, fields: Record<string, unknown> = {}) {
  await db
    .from("purchases")
    .insert({ registry_item_id: itemId, buyer_name: "Glinda Upland", quantity: 1, status: "purchased", ...fields })
    .throwOnError();
}

const giftsOf = async (account: Account) =>
  (await db.from("gift_history_gifts").select("way, title, note, occasion, given_year, given_month, ours").eq("owner_id", account.id).order("created_at").throwOnError()).data!;

async function openAddDialog(page: Page) {
  const add = page.getByRole("button", { name: "Add a gift" }).first();
  await waitForReact(add);
  await add.click();
  const dialog = page.getByRole("dialog", { name: "Add a gift" });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Opens a page as someone else, or signed out, and returns what it says. */
async function pageAs(browser: Browser, account: Account | null, path: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  if (account) await signIn(page, account);
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  const content = await page.content();
  await context.close();
  return content;
}

test("one line writes down a gift from a couple, and their page and profile show it", async ({ page, browser }) => {
  test.setTimeout(180_000);
  const remi = await createAccount("Remi Rivera");
  const glinda = await createAccount("Glinda Upland");
  await followEachOther(remi, glinda);
  await signIn(page, remi);

  await page.goto(GIFTS);
  await expect(page.getByRole("link", { name: "Gifts", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "Remember who gave what" })).toBeVisible();

  // The line fills in the rows. "Glinda" is the friend she follows. Fiyero is new.
  const dialog = await openAddDialog(page);
  const line = dialog.getByRole("textbox", { name: "The gift, in one line" });
  await line.fill("Dutch oven from Glinda & Fiyero for Christmas 2025");
  await expect(dialog.getByRole("button", { name: /^Gift/ })).toContainText("Dutch oven");
  await expect(dialog.getByRole("button", { name: /^From/ })).toContainText("Glinda & Fiyero");
  await expect(dialog.getByRole("button", { name: /^For/ })).toContainText("Christmas 2025");

  // Saying who her partner is changes "me" to "us".
  await expect(dialog.getByRole("button", { name: "They gave me" })).toBeVisible();
  await dialog.getByRole("button", { name: /^To/ }).click();
  await dialog.getByRole("textbox", { name: "Your partner" }).fill("Max");
  await dialog.getByRole("button", { name: "Add Max" }).click();
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "They gave us" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /^To/ })).toContainText("You & Max");

  // Enter saves, and the box is ready for the next one.
  await line.press("Enter");
  await expect(dialog.getByRole("region", { name: "Just added" })).toContainText("From Glinda & Fiyero, Christmas 2025");
  await expect(line).toHaveValue("");
  await expect(line).toBeFocused();
  await line.fill("coffee set to Glinda & Fiyero");
  await expect(dialog.getByRole("button", { name: "We gave them" })).toHaveAttribute("aria-pressed", "true");
  // The occasion stays from the last one.
  await expect(dialog.getByRole("button", { name: /^For/ })).toContainText("Christmas 2025");
  await line.press("Enter");
  await expect(dialog.getByRole("region", { name: "Just added" })).toContainText("To Glinda & Fiyero, Christmas 2025");
  await dialog.getByRole("button", { name: "Done" }).click();
  expect(await giftsOf(remi)).toEqual([
    { way: "in", title: "Dutch oven", note: null, occasion: "Christmas", given_year: 2025, given_month: null, ours: "both" },
    { way: "out", title: "Coffee set", note: null, occasion: "Christmas", given_year: 2025, given_month: null, ours: "both" },
  ]);

  // Their page: one page for the two of them, with Glinda's profile on it.
  const row = page.getByRole("list", { name: "Gifts by person" }).getByRole("listitem").filter({ hasText: "Glinda & Fiyero" });
  await expect(row).toContainText("Dutch oven");
  await expect(row).toContainText("Coffee set");
  await row.getByRole("link").click();
  await expect(page.getByRole("heading", { level: 1, name: "Glinda & Fiyero" })).toBeVisible();
  const glindaPath = await pathOf(glinda);
  await expect(page.getByRole("link", { name: "Glinda Upland's profile" })).toHaveAttribute("href", glindaPath);
  await expect(page.getByRole("link", { name: /Fiyero's profile/ })).toHaveCount(0);

  // A gift opens to change it.
  await page.getByRole("button", { name: "Edit Dutch oven" }).click();
  const edit = page.getByRole("dialog", { name: "Edit gift" });
  await edit.getByRole("button", { name: /^Gift/ }).click();
  await edit.getByRole("textbox", { name: /^Note/ }).fill("The green one");
  await edit.getByRole("button", { name: "Save", exact: true }).click();
  await expect(edit).toBeHidden();
  await expect(page.getByText("The green one")).toBeVisible();

  // Deleting asks first.
  await page.getByRole("button", { name: "Edit Coffee set" }).click();
  await edit.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Delete gift" }).click();
  await edit.getByRole("button", { name: "Delete it" }).click();
  await expect(edit).toBeHidden();
  await expect(page.getByRole("button", { name: "Edit Coffee set" })).toHaveCount(0);

  // Glinda's profile shows it to Remi, and to nobody else.
  await page.goto(glindaPath);
  const between = page.locator("section").filter({ has: page.getByRole("heading", { name: "Gifts between you" }) });
  await expect(between).toContainText("Dutch oven");
  await expect(between).toContainText("Only you see this.");
  const secret = /Dutch oven|"giftsBetween":\{"href":"[^"]*","count":[1-9]/;
  expect(await pageAs(browser, glinda, glindaPath)).not.toMatch(secret);
  expect(await pageAs(browser, glinda, await pathOf(remi))).not.toMatch(secret);
  expect(await pageAs(browser, null, glindaPath)).not.toMatch(/Gifts between you|Dutch oven/);
  expect(await pageAs(browser, glinda, GIFTS)).not.toMatch(/Dutch oven/);

  // "Add a gift" there opens the couple's page with the dialog up.
  await between.getByRole("link", { name: "Add a gift" }).click();
  await expect(page.getByRole("dialog", { name: "Add a gift" })).toContainText("Glinda & Fiyero");
  await expect(page).toHaveURL(new RegExp(`${GIFTS}/[0-9a-f-]{36}$`));
});

test("gifts from Regibee lists are there already, except ones a list still hides", async ({ page }) => {
  test.setTimeout(120_000);
  const remi = await createAccount("Remi Rivera");
  const glinda = await createAccount("Glinda Upland");
  await followEachOther(remi, glinda);

  // Glinda bought from Remi's list. Oz's gift is on a list that hides what's been bought.
  const open = await createWishlist(remi.id);
  await buy(open.item.id, { buyer_email: glinda.email });
  const hiding = await createWishlist(remi.id, { settings: { hide_reservations: true } });
  await buy(hiding.item.id, { buyer_name: "Oz Diggs", buyer_email: "oz@example.com" });
  // One nobody has bought yet, only reserved.
  const reserved = await createWishlist(remi.id);
  await buy(reserved.item.id, { buyer_name: "Sam Lee", status: "reserved" });
  // Remi bought from Glinda's.
  const theirs = await createWishlist(glinda.id);
  await buy(theirs.item.id, { buyer_name: "Remi Rivera", buyer_email: remi.email });

  await signIn(page, remi);
  await page.goto(GIFTS);
  const row = page.getByRole("listitem").filter({ hasText: "Glinda Upland" });
  await expect(row).toContainText(open.item.title);
  await expect(row).toContainText(theirs.item.title);
  const content = await page.content();
  expect(content).not.toContain(hiding.item.title);
  expect(content).not.toContain("Oz Diggs");
  expect(content).not.toContain("Sam Lee");

  // Nothing was written down for that.
  expect(await giftsOf(remi)).toEqual([]);

  // Someone known only from Regibee keeps those gifts when one is written down by hand.
  await row.getByRole("link").click();
  await expect(page.getByRole("heading", { level: 1, name: "Glinda Upland" })).toBeVisible();
  const dialog = await openAddDialog(page);
  await dialog.getByRole("textbox", { name: "The gift, in one line" }).fill("Puzzle for my birthday 2024");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Edit Puzzle" })).toBeVisible();
  await expect(page.getByRole("heading", { name: open.item.title })).toBeVisible();
  await expect(page.getByRole("heading", { name: theirs.item.title })).toBeVisible();
});

test("putting two names together, and taking someone out", async ({ page }) => {
  test.setTimeout(120_000);
  const remi = await createAccount("Remi Rivera");
  await signIn(page, remi);
  await page.goto(GIFTS);
  const dialog = await openAddDialog(page);
  const line = dialog.getByRole("textbox", { name: "The gift, in one line" });
  for (const gift of ["Beeswax candles from Aunt Rose for Christmas 2025", "Wool socks from Rose Chen for Christmas 2024"]) {
    await line.fill(gift);
    await line.press("Enter");
    await expect(line).toHaveValue("");
  }
  await dialog.getByRole("button", { name: "Done" }).click();
  // Each line's own year counts, not the one before it.
  expect((await giftsOf(remi)).map((gift) => gift.given_year)).toEqual([2025, 2024]);

  await page.getByRole("link", { name: "Rose Chen" }).click();
  const more = page.getByRole("button", { name: "More actions for Rose Chen" });
  await waitForReact(more);
  await more.click();
  await page.getByRole("menuitem", { name: "Same person as…" }).click();
  const same = page.getByRole("dialog", { name: "Who is Rose Chen?" });
  await same.getByRole("button", { name: "Aunt Rose" }).click();
  await same.getByRole("button", { name: "Put together" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Aunt Rose" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit Beeswax candles" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit Wool socks" })).toBeVisible();

  // The other name still finds her.
  const again = await openAddDialog(page);
  await again.getByRole("textbox", { name: "The gift, in one line" }).fill("Tea from Rose Chen");
  await expect(again.getByRole("button", { name: /^From/ })).toContainText("Aunt Rose");
  await again.getByRole("button", { name: "Cancel" }).click();

  // Rose turns out to be two people.
  await page.getByRole("button", { name: "More actions for Aunt Rose" }).click();
  await page.getByRole("menuitem", { name: "Edit people" }).click();
  const people = page.getByRole("dialog", { name: "Edit people" });
  await people.getByRole("button", { name: "Add someone" }).click();
  await people.getByRole("textbox", { name: "Name" }).last().fill("Uncle Li");
  await people.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Aunt Rose & Uncle Li" })).toBeVisible();

  await page.getByRole("button", { name: /^More actions for Aunt Rose/ }).click();
  await page.getByRole("menuitem", { name: "Remove from Gifts" }).click();
  const remove = page.getByRole("dialog", { name: "Remove Aunt Rose & Uncle Li?" });
  await expect(remove).toContainText("This deletes the 2 gifts you wrote down for Aunt Rose & Uncle Li.");
  await remove.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${GIFTS}$`));
  await expect(page.getByRole("heading", { name: "Remember who gave what" })).toBeVisible();
  expect(await giftsOf(remi)).toEqual([]);
});

test("after their own party, Home asks who gave what, and then helps say thanks", async ({ page }) => {
  test.setTimeout(180_000);
  const remi = await createAccount("Remi Rivera");
  const glinda = await createAccount("Glinda Upland");
  await followEachOther(remi, glinda);
  const { registry, item } = await createWishlist(remi.id);
  const date = addDays(today(), -2);
  const { data: event } = await db
    .from("events")
    .insert({ owner_id: remi.id, slug: `shower-${uniqueId()}`, title: "Remi's baby shower", event_type: "baby_shower", event_date: date })
    .select("id")
    .single()
    .throwOnError();
  await db.from("event_registries").insert({ event_id: event!.id, registry_id: registry.id, linked_by: remi.id }).throwOnError();
  const guest = (name: string, rsvp_status: string, extra: Record<string, unknown> = {}) => ({
    event_id: event!.id,
    name,
    rsvp_status,
    token: `${uniqueId()}${uniqueId()}${uniqueId()}${uniqueId()}`,
    ...extra,
  });
  const { data: guests } = await db
    .from("event_guests")
    .insert([
      guest("Glinda Upland", "yes", { profile_id: glinda.id, email: glinda.email }),
      guest("Priya Shah", "yes", { profile_id: null, email: null }),
      guest("Aunt Rose", "yes", { profile_id: null, email: null }),
      guest("Oz Diggs", "no", { profile_id: null, email: null }),
    ])
    .select("id, name")
    .throwOnError();
  await buy(item.id, { buyer_email: glinda.email, event_guest_id: guests!.find((g) => g.name === "Glinda Upland")!.id });

  await signIn(page, remi);
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Who gave you what for Remi's baby shower?" })).toBeVisible();
  await expect(page.getByText("2 people are ready to fill in.")).toBeVisible();
  await page.getByRole("link", { name: "Fill it in" }).click();

  // The guests who came. Glinda's gift from the list is filled in already.
  await expect(page.getByRole("heading", { level: 1, name: "Remi's baby shower" })).toBeVisible();
  await expect(page.getByText("1 of 3 filled in")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Oz Diggs" })).toHaveCount(0);
  await expect(page.getByRole("listitem").filter({ hasText: "Glinda Upland" })).toContainText(item.title);

  const rose = page.getByRole("textbox", { name: "What did Aunt Rose give you?" });
  await waitForReact(rose);
  await rose.fill("Baby blanket");
  await rose.press("Enter");
  // Enter goes to the next empty field, and the row stays where it was.
  const priya = page.getByRole("textbox", { name: "What did Priya give you?" });
  await expect(priya).toBeFocused();
  await expect(page.getByRole("button", { name: "Edit Baby blanket" })).toBeVisible();
  await expect(page.getByText("2 of 3 filled in")).toBeVisible();
  await page.getByRole("listitem").filter({ hasText: "Priya Shah" }).getByRole("button", { name: "Nothing" }).click();
  await expect(page.getByText("3 of 3 filled in")).toBeVisible();
  await expect(page.getByText("Nothing this time")).toBeVisible();

  // Someone who sent a gift and didn't come.
  await page.getByRole("button", { name: "Someone else" }).click();
  await page.getByRole("textbox", { name: "Who else?" }).fill("Grandma Jo");
  await page.getByRole("button", { name: "Add Grandma Jo" }).click();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("textbox", { name: "What did Grandma Jo give you?" }).fill("Knit hat");
  await page.getByRole("heading", { level: 1 }).click();
  await expect(page.getByRole("button", { name: "Edit Knit hat" })).toBeVisible();
  await expect(page.getByText("4 of 4 filled in")).toBeVisible();
  const month = Number(date.slice(5, 7));
  const year = Number(date.slice(0, 4));
  expect(await giftsOf(remi)).toEqual(
    ["Baby blanket", "Knit hat"].map((title) => ({
      way: "in",
      title,
      note: null,
      occasion: "Baby shower",
      given_year: year,
      given_month: month,
      ours: "me",
    })),
  );

  // Done goes on to the thanks.
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Say thanks" })).toBeVisible();
  await expect(page.getByText("3 left for Remi's baby shower.")).toBeVisible();
  await page.getByRole("listitem").filter({ hasText: "Knit hat" }).getByRole("button", { name: "Already thanked" }).click();
  await expect(page.getByText("2 left for Remi's baby shower.")).toBeVisible();
  // Regibee can email Glinda, who gave from the list.
  await page.getByRole("listitem").filter({ hasText: item.title }).getByRole("button", { name: "Email thanks" }).click();
  const thanks = page.getByRole("dialog", { name: "Thank Glinda Upland" });
  await thanks.getByLabel("Message (optional)").fill("We love it!");
  await thanks.getByRole("button", { name: "Send" }).click();
  await expect(thanks).toBeHidden();
  await expect(page.getByText("1 left for Remi's baby shower.")).toBeVisible();
  await page.getByRole("link", { name: "Later" }).click();

  // The Gifts view keeps the last thank-you. Home doesn't ask again.
  await expect(page.getByRole("link", { name: /^Say thanks/ })).toContainText("1 left for Remi's baby shower.");
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Your lists", exact: true })).toBeVisible();
  await expect(page.getByText("Who gave you what")).toHaveCount(0);
});

test("a gift history is closed to everyone else", async ({ page }) => {
  test.setTimeout(120_000);
  const remi = await createAccount("Remi Rivera");
  const oz = await createAccount("Oz Diggs");
  const { data: rose } = await db
    .from("gift_history_people")
    .insert({ owner_id: remi.id, name: "Aunt Rose" })
    .select("id")
    .single()
    .throwOnError();
  const { data: giftId, error } = await db.rpc("save_gift_history_gift", {
    p_owner_id: remi.id,
    p_gift_id: null,
    p_way: "in",
    p_title: "Beeswax candles",
    p_note: null,
    p_occasion: "Christmas",
    p_given_year: 2025,
    p_given_month: null,
    p_ours: "me",
    p_person_ids: [rose!.id],
  });
  expect(error).toBeNull();
  expect(giftId).toBeTruthy();

  // The browser's key can't read or write the tables, not even for the owner.
  for (const account of [null, oz, remi]) {
    const client = createClient(localSupabase().apiUrl, localSupabase().anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    if (account) expect((await client.auth.signInWithPassword({ email: account.email, password: account.password })).error).toBeNull();
    for (const table of ["gift_history_people", "gift_history_gifts", "gift_history_gift_people", "gift_history_roundups"]) {
      expect((await client.from(table).select("*")).error, table).not.toBeNull();
    }
    const write = await client.from("gift_history_people").insert({ owner_id: account?.id ?? remi.id, name: "Someone" });
    expect(write.error).not.toBeNull();
    const call = await client.rpc("merge_gift_history_people", { p_owner_id: remi.id, p_from: rose!.id, p_into: rose!.id, p_names: [] });
    expect(call.error).not.toBeNull();
  }

  // Another account's link to her page goes to its own, empty Gifts view.
  await signIn(page, oz);
  await page.goto(`${GIFTS}/${rose!.id}`);
  await expect(page).toHaveURL(new RegExp(`${GIFTS}$`));
  await expect(page.getByRole("heading", { name: "Remember who gave what" })).toBeVisible();
  expect(await page.content()).not.toContain("Aunt Rose");

  // The owner's page works.
  await page.context().clearCookies();
  await signIn(page, remi);
  await page.goto(`${GIFTS}/${rose!.id}`);
  await expect(page.getByRole("button", { name: "Edit Beeswax candles" })).toBeVisible();
});
