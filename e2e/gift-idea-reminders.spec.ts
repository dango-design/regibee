// Gift idea reminders. The owner says which account "Mom" is, among the people
// they follow, and is reminded of those ideas where her occasions come up: on
// Home, on Friends, on her profile, on an invitation with her list, and in the
// birthday email. Nobody else sees any of it, Mom least of all.

import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "./test";
import {
  chooseOption,
  createAccount,
  createWishlist,
  CRON_SECRET,
  db,
  signIn,
  uniqueId,
  waitForReact,
} from "./fixtures";
import { localSupabase } from "./local-supabase";
import { linkCalled, waitForEmail, wordsOf } from "./mailbox";
import { addDays } from "../src/lib/gift-profile";
import { profilePath } from "../src/lib/profile-link";

const REMINDER = "You saved 2 gift ideas for Mom";

/** Linda's birthday is in 10 days, Sam follows her, and an event has her list. */
async function setUp() {
  const sam = await createAccount("Sam Saver");
  const linda = await createAccount("Linda Chen");
  const date = addDays(new Date().toISOString().slice(0, 10), 10);
  await db
    .from("profiles")
    .update({ gift_profile: { birthday: { month: Number(date.slice(5, 7)), day: Number(date.slice(8, 10)) } } })
    .eq("id", linda.id)
    .throwOnError();
  // They follow each other, so Linda has the same pages about Sam.
  const approved_at = new Date().toISOString();
  await db
    .from("follows")
    .insert([
      { follower_id: sam.id, followee_id: linda.id, status: "approved", approved_at },
      { follower_id: linda.id, followee_id: sam.id, status: "approved", approved_at },
    ])
    .throwOnError();
  await db
    .from("gift_ideas")
    .insert([
      { owner_id: sam.id, recipient: "Mom", title: "Wool scarf in green" },
      { owner_id: sam.id, recipient: "mom", title: "Pour-over coffee set" },
      { owner_id: sam.id, recipient: "Dad", title: "Climbing chalk bag" },
    ])
    .throwOnError();

  const { registry } = await createWishlist(linda.id);
  await db.from("registries").update({ listed_on_profile: true }).eq("id", registry.id).throwOnError();
  const { data: event } = await db
    .from("events")
    .insert({
      owner_id: linda.id,
      slug: `linda-turns-60-${uniqueId()}`,
      title: "Linda turns 60",
      event_type: "birthday",
      hosted_by: "The family",
      event_date: addDays(date, 1),
    })
    .select("id, slug")
    .single()
    .throwOnError();
  await db
    .from("event_registries")
    .insert({ event_id: event!.id, registry_id: registry.id, linked_by: linda.id })
    .throwOnError();
  const { data: profile } = await db.from("profiles").select("public_id, full_name").eq("id", linda.id).single();
  const pages = ["/dashboard", "/dashboard/following", profilePath(profile!), `/e/${event!.slug}`];
  return { sam, linda, pages };
}

/** The pages that can show the reminder show it, or none of them do. */
async function expectReminder(page: Page, pages: string[], shown: boolean) {
  for (const path of pages) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    // Something about Linda that comes with the reminder, so a page that is
    // still loading doesn't count as one without it.
    await expect(page.getByText(/Linda/).first()).toBeVisible();
    const reminder = page.getByRole("link", { name: REMINDER });
    if (shown) {
      // Once: on Friends, her birthday shows both in the feed and beside it.
      await expect(reminder, path).toHaveCount(1);
      await expect(reminder).toHaveAttribute("href", "/dashboard/saved/ideas");
    } else {
      await expect(page.getByText(/gift ideas? for/i), path).toHaveCount(0);
    }
  }
}

const linksOf = async (ownerId: string) =>
  (await db.from("gift_idea_people").select("recipient_key, person_id").eq("owner_id", ownerId).throwOnError()).data;

test("linking a name to a profile reminds only the owner, wherever her occasions come up", async ({ page, browser }) => {
  test.setTimeout(180_000);
  const { sam, linda, pages } = await setUp();
  await signIn(page, sam);

  // Nothing is linked, so nothing reminds.
  await expectReminder(page, pages, false);

  await page.goto("/dashboard/saved/ideas");
  const mom = page.getByRole("region", { name: "For Mom" });
  await expect(mom.getByRole("button", { name: "Profile for Mom" })).toContainText("Link a profile for reminders");
  await chooseOption(mom, "Profile for Mom", "Linda Chen");
  await expect(mom.getByRole("button", { name: "Profile for Mom" })).toContainText("Linda Chen");
  await expect.poll(() => linksOf(sam.id)).toEqual([{ recipient_key: "mom", person_id: linda.id }]);
  await expectReminder(page, pages, true);

  // Pages other people open too say that only the viewer sees it.
  await page.goto(pages[2]);
  await expect(page.getByText("· Only you see this")).toBeVisible();

  // Linda sees no sign of it on the same pages, and neither does a visitor.
  const lindaContext = await browser.newContext();
  const lindaPage = await lindaContext.newPage();
  await signIn(lindaPage, linda);
  for (const path of pages) {
    await lindaPage.goto(path);
    await expect(lindaPage.getByRole("heading", { level: 1 }).first()).toBeVisible();
    expect(await lindaPage.content(), path).not.toMatch(/savedIdeas|gift ideas? for|You saved/);
  }
  await lindaContext.close();
  const visitorContext = await browser.newContext();
  const visitorPage = await visitorContext.newPage();
  for (const path of pages.slice(2)) {
    await visitorPage.goto(path);
    await expect(visitorPage.getByRole("heading", { level: 1 }).first()).toBeVisible();
    expect(await visitorPage.content(), path).not.toMatch(/savedIdeas|gift ideas? for|You saved/);
  }
  await visitorContext.close();

  // The birthday email counts them, in its body only, and never names one.
  const response = await page.request.get("/api/cron/birthdays", { headers: { authorization: `Bearer ${CRON_SECRET}` } });
  expect(response.status()).toBe(200);
  const email = await waitForEmail(sam.email, "Linda Chen's birthday is in 10 days");
  expect(email.subject).not.toContain("gift idea");
  expect(wordsOf(email)).toContain(REMINDER);
  expect(wordsOf(email)).not.toContain("Wool scarf");
  expect(linkCalled(email, REMINDER)).toContain("/dashboard/saved/ideas");
});

test("a reminder goes when the ideas are bought, the name is unlinked or the follow ends", async ({ page }) => {
  test.setTimeout(180_000);
  const { sam, linda, pages } = await setUp();
  const [, friends] = pages;
  await db
    .from("gift_idea_people")
    .insert({ owner_id: sam.id, recipient_key: "mom", person_id: linda.id })
    .throwOnError();
  await signIn(page, sam);
  await expectReminder(page, [friends], true);
  // A phone has no birthdays beside the feed, so the feed says it.
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: 844 });
  await expectReminder(page, [friends], true);
  await page.setViewportSize(size);

  // Bought ideas don't need a reminder.
  const boughtAt = new Date().toISOString();
  await db.from("gift_ideas").update({ bought_at: boughtAt }).eq("owner_id", sam.id).eq("recipient", "mom").throwOnError();
  await page.goto(friends);
  await expect(page.getByRole("link", { name: "You saved 1 gift idea for Mom" })).toBeVisible();
  await db.from("gift_ideas").update({ bought_at: boughtAt }).eq("owner_id", sam.id).eq("recipient", "Mom").throwOnError();
  await expectReminder(page, [friends], false);
  await db.from("gift_ideas").update({ bought_at: null }).eq("owner_id", sam.id).throwOnError();
  await expectReminder(page, [friends], true);

  // When the follow ends, the name offers no link and nothing reminds.
  await db.from("follows").update({ status: "pending" }).eq("follower_id", sam.id).eq("followee_id", linda.id).throwOnError();
  await page.goto(pages[3]);
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: REMINDER })).toHaveCount(0);
  await db.from("follows").update({ status: "approved" }).eq("follower_id", sam.id).eq("followee_id", linda.id).throwOnError();

  // Unlinking by hand.
  await page.goto("/dashboard/saved/ideas");
  const mom = page.getByRole("region", { name: "For Mom" });
  await chooseOption(mom, "Profile for Mom", "Not linked");
  await expect(mom.getByRole("button", { name: "Profile for Mom" })).toContainText("Link a profile for reminders");
  await expect.poll(() => linksOf(sam.id)).toEqual([]);
  await expectReminder(page, [friends], false);

  // Deleting the last idea for a name forgets its link too, so a later "Dad" starts fresh.
  await db
    .from("gift_idea_people")
    .insert({ owner_id: sam.id, recipient_key: "dad", person_id: linda.id })
    .throwOnError();
  await page.goto("/dashboard/saved/ideas");
  const edit = page.getByRole("button", { name: "Edit Climbing chalk bag" });
  await waitForReact(edit);
  await edit.click();
  const dialog = page.getByRole("dialog", { name: "Edit gift idea" });
  await dialog.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Delete gift idea" }).click();
  await dialog.getByRole("button", { name: "Delete it" }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => linksOf(sam.id)).toEqual([]);
});

test("the browser's key can't read or write who a name is, not even its owner's", async () => {
  const { sam, linda } = await setUp();
  await db
    .from("gift_idea_people")
    .insert({ owner_id: sam.id, recipient_key: "mom", person_id: linda.id })
    .throwOnError();
  for (const account of [null, linda, sam]) {
    const client = createClient(localSupabase().apiUrl, localSupabase().anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    if (account) {
      const { error } = await client.auth.signInWithPassword({ email: account.email, password: account.password });
      expect(error).toBeNull();
    }
    const read = await client.from("gift_idea_people").select("recipient_key");
    expect(read.error).not.toBeNull();
    const write = await client
      .from("gift_idea_people")
      .insert({ owner_id: account?.id ?? sam.id, recipient_key: "dad", person_id: linda.id });
    expect(write.error).not.toBeNull();
  }
  expect(await linksOf(sam.id)).toEqual([{ recipient_key: "mom", person_id: linda.id }]);
});
