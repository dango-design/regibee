// The invitation's "Hosted by" line names the people the host picks: hosts
// on Regibee, and anyone else by name. Each name can link to a profile.
// See src/lib/shown-hosts.ts.

import { createClient } from "@supabase/supabase-js";
import { expect, test } from "./test";
import { createAccount, db, saveEventEdits, signIn, uniqueId, waitForReact } from "./fixtures";
import { localSupabase } from "./local-supabase";

test("the host names a co-host, someone without an account and themself, and guests see profile links", async ({
  page,
  browser,
  request,
}) => {
  const owner = await createAccount("Sandra Okafor");
  const coHost = await createAccount("Dana Reyes");
  const aunt = await createAccount("Linda Chen");
  const id = uniqueId();
  const { data: event, error } = await db
    .from("events")
    .insert({ owner_id: owner.id, slug: `e2e-hosted-${id}`, title: `Baby Shower ${id}`, event_type: "baby_shower" })
    .select("id, slug")
    .single();
  if (error) throw error;
  const { error: hostError } = await db.from("event_hosts").insert({ event_id: event.id, user_id: coHost.id, role: "view" });
  if (hostError) throw hostError;
  // Linda doesn't host the event. Sandra follows her, and she approved it.
  const { error: followError } = await db
    .from("follows")
    .insert({ follower_id: owner.id, followee_id: aunt.id, status: "approved" });
  if (followError) throw followError;

  // Dana first, then Ben, who has no part in the event online, then Sandra
  // by her first name.
  const hostPage = await (await browser.newContext()).newPage();
  await signIn(hostPage, owner);
  await hostPage.goto(`/dashboard/events/${event.id}/edit`);
  const field = hostPage.getByRole("group", { name: "Hosted by (optional)" });
  await waitForReact(field.getByRole("button", { name: "Someone else" }));
  await field.getByRole("button", { name: "Dana Reyes" }).click();
  await field.getByRole("button", { name: "Someone else" }).click();
  await field.getByRole("textbox", { name: "Name", exact: true }).fill("Ben");
  await field.getByRole("button", { name: "Sandra Okafor (you)" }).click();
  await field.getByRole("textbox", { name: "Name shown for Sandra Okafor" }).fill("Sandra");
  await saveEventEdits(hostPage);
  await hostPage.waitForURL(`**/dashboard/events/${event.id}?tab=settings`);

  const { data: saved } = await db.from("events").select("hosted_by, hosts_shown").eq("id", event.id).single();
  expect(saved?.hosted_by).toBe("Dana Reyes, Ben & Sandra");
  expect(saved?.hosts_shown).toEqual([
    { user_id: coHost.id, name: "Dana Reyes", link: true },
    { name: "Ben" },
    { user_id: owner.id, name: "Sandra", link: true },
  ]);

  // Anyone with the link sees the line, with Dana and Sandra linked to their profiles.
  await page.goto(`/e/${event.slug}`);
  await expect(page.getByText("Hosted by Dana Reyes, Ben & Sandra")).toBeVisible();
  await expect(page.getByRole("link", { name: "Dana Reyes" })).toHaveAttribute("href", /^\/u\/dana-reyes-[a-z0-9]{10}$/);
  await expect(page.getByRole("link", { name: "Sandra" })).toHaveAttribute("href", /^\/u\/sandra-okafor-[a-z0-9]{10}$/);
  await expect(page.getByRole("link", { name: "Ben" })).toHaveCount(0);
  await page.getByRole("link", { name: "Dana Reyes" }).click();
  await expect(page.getByRole("heading", { name: "Dana Reyes" })).toBeVisible();

  // Sandra turns off Dana's link. Dana stays on the line by name.
  await hostPage.goto(`/dashboard/events/${event.id}/edit`);
  await waitForReact(field.getByRole("button", { name: "Someone else" }));
  await field.getByRole("button", { name: "Profiles for Dana Reyes" }).click();
  await hostPage.getByRole("option", { name: "Dana Reyes" }).click();
  await hostPage.keyboard.press("Escape");
  // Ben's name links to Linda's profile, and still reads as Sandra typed it.
  await field.getByRole("button", { name: "Profiles for Ben" }).click();
  await hostPage.getByRole("option", { name: "Linda Chen" }).click();
  await hostPage.keyboard.press("Escape");
  await expect(field.getByRole("textbox", { name: "Name", exact: true })).toHaveValue("Ben");
  await saveEventEdits(hostPage);
  await hostPage.waitForURL(`**/dashboard/events/${event.id}?tab=settings`);
  await page.goto(`/e/${event.slug}`);
  await expect(page.getByText("Hosted by Dana Reyes, Ben & Sandra")).toBeVisible();
  await expect(page.getByRole("link", { name: "Dana Reyes" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Sandra" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Ben" })).toHaveAttribute("href", /^\/u\/linda-chen-[a-z0-9]{10}$/);

  // Linda removes Sandra as a follower, and her link comes off. The name stays.
  const { error: unfollowError } = await db.from("follows").delete().eq("followee_id", aunt.id);
  if (unfollowError) throw unfollowError;
  await page.reload();
  await expect(page.getByText("Hosted by Dana Reyes, Ben & Sandra")).toBeVisible();
  await expect(page.getByRole("link", { name: "Ben" })).toHaveCount(0);

  // An older app build sends only the text. The same text keeps the list;
  // new text replaces it, and the line has no links.
  const client = createClient(localSupabase().apiUrl, localSupabase().anonKey, { auth: { persistSession: false } });
  const { data: session } = await client.auth.signInWithPassword(owner);
  const update = (hostedBy: string) =>
    request.post("/api/app/action", {
      headers: { Authorization: `Bearer ${session.session!.access_token}` },
      data: {
        action: "events.updateEvent",
        args: [event.id, { $form: { title: `Baby Shower ${id}`, eventType: "baby_shower", hostedBy, notifyGuests: "ask" } }],
      },
    });
  expect((await update("Dana Reyes, Ben & Sandra")).ok()).toBe(true);
  const { data: kept } = await db.from("events").select("hosts_shown").eq("id", event.id).single();
  expect(kept?.hosts_shown).not.toBeNull();
  expect((await update("Aunt Linda")).ok()).toBe(true);
  const { data: replaced } = await db.from("events").select("hosted_by, hosts_shown").eq("id", event.id).single();
  expect(replaced).toEqual({ hosted_by: "Aunt Linda", hosts_shown: null });
  await page.goto(`/e/${event.slug}`);
  await expect(page.getByText("Hosted by Aunt Linda")).toBeVisible();
  await expect(page.getByRole("link", { name: "Sandra" })).toHaveCount(0);
  await hostPage.context().close();
});
