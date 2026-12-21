// Blocking someone hides their comments, replies and reactions on an
// invitation (src/lib/comment-blocks.ts), both ways, except that a host always
// sees what's posted on their event. Nobody is told.

import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "./test";
import { createAccount, db, signIn, uniqueEmail, uniqueId } from "./fixtures";
import { emailsTo } from "./mailbox";

const commentsOn = (page: Page) => page.getByRole("region", { name: "Comments" });

async function comment(eventId: string, row: Record<string, unknown>) {
  const { data, error } = await db.from("event_comments").insert({ event_id: eventId, ...row }).select("id").single();
  if (error) throw error;
  return data.id as string;
}

test("a block hides comments, replies and reactions both ways, but not from the host", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const host = await createAccount("Hal Host");
  const vera = await createAccount("Vera Viewer");
  const wes = await createAccount("Wes Blocked");
  const annEmail = uniqueEmail("ann");
  const id = uniqueId();
  const { data: event, error } = await db
    .from("events")
    .insert({ owner_id: host.id, slug: `e2e-blocks-${id}`, title: `Party ${id}`, event_type: "gathering", allow_comments: true })
    .select("id, slug, title")
    .single();
  if (error) throw error;
  // Vera's guest row is linked to her account, and Wes's matches his by email.
  const { data: guests, error: guestError } = await db
    .from("event_guests")
    .insert([
      { name: "Vera", email: vera.email, profile_id: vera.id },
      { name: "Wes", email: wes.email },
      { name: "Ann", email: annEmail },
    ].map((g) => ({ event_id: event.id, token: randomUUID().replace(/-/g, ""), ...g })))
    .select("id, name, token");
  if (guestError) throw guestError;
  const guest = (name: string) => {
    const row = guests.find((g) => g.name === name)!;
    return { id: row.id as string, path: `/e/${event.slug}?g=${row.token}` };
  };

  const wesAsked = await comment(event.id, { guest_id: guest("Wes").id, name: "Wes", body: "Who's bringing the music?" });
  await comment(event.id, {
    guest_id: guest("Ann").id,
    name: "Ann",
    body: "I've got a playlist.",
    thread_id: wesAsked,
    answers_id: wesAsked,
  });
  const annSaid = await comment(event.id, { guest_id: guest("Ann").id, name: "Ann", body: "Can't wait!" });
  await comment(event.id, { guest_id: guest("Vera").id, name: "Vera", body: "See you all there." });
  await db
    .from("event_comment_reactions")
    .insert([
      { comment_id: annSaid, guest_id: guest("Wes").id, name: "Wes", emoji: "🎉" },
      { comment_id: annSaid, guest_id: guest("Ann").id, name: "Ann", emoji: "❤️" },
    ])
    .throwOnError();

  // Before any block, Vera sees Wes.
  await page.goto(guest("Vera").path);
  await expect(commentsOn(page).getByText("Who's bringing the music?")).toBeVisible();

  // Vera blocks Wes, and Wes blocks the host.
  await db
    .from("user_blocks")
    .insert([
      { blocker_id: vera.id, blocked_id: wes.id },
      { blocker_id: wes.id, blocked_id: host.id },
    ])
    .throwOnError();

  // Vera no longer sees Wes's comment or his reaction. Ann's reply to him
  // stays, as a comment of its own.
  await page.reload();
  const veraSees = commentsOn(page);
  await expect(veraSees.getByText("Can't wait!")).toBeVisible();
  await expect(veraSees.getByText("I've got a playlist.")).toBeVisible();
  await expect(veraSees.getByText("Who's bringing the music?")).toHaveCount(0);
  await expect(veraSees.getByRole("list", { name: /^Replies to/ })).toHaveCount(0);
  await expect(veraSees.getByLabel("Ann reacted with ❤️")).toBeVisible();
  await expect(veraSees.getByLabel(/reacted with 🎉/)).toHaveCount(0);
  await expect(veraSees.getByText("Wes", { exact: true })).toHaveCount(0);

  // Wes doesn't see Vera's comment either.
  const wesPage = await (await browser.newContext()).newPage();
  await wesPage.goto(guest("Wes").path);
  await expect(commentsOn(wesPage).getByText("Can't wait!")).toBeVisible();
  await expect(commentsOn(wesPage).getByText("See you all there.")).toHaveCount(0);
  // He blocked the host, so he doesn't see the host's reply below either.

  // The host still sees Wes, though Wes blocked them, and can reply. Wes
  // isn't told about the reply.
  const hostPage = await (await browser.newContext()).newPage();
  await signIn(hostPage, host);
  await hostPage.goto(`/dashboard/events/${event.id}?tab=comments`);
  const hostSees = commentsOn(hostPage);
  await expect(hostSees.getByText("Who's bringing the music?")).toBeVisible();
  await expect(hostSees.getByLabel(/Wes.*reacted with 🎉/)).toBeVisible();
  const box = hostSees.getByRole("textbox", { name: "Reply to Wes" });
  await expect(async () => {
    await hostSees.getByRole("button", { name: "Reply to Wes" }).first().click();
    await expect(box).toBeVisible({ timeout: 1000 });
  }).toPass();
  await box.fill("I'll bring speakers.");
  await hostSees.getByRole("button", { name: "Post reply" }).click();
  await expect(box).toHaveCount(0);
  await expect(hostSees.getByText("I'll bring speakers.")).toBeVisible();
  const reply = async () =>
    (await db.from("event_comments").select("reply_notice").eq("event_id", event.id).eq("body", "I'll bring speakers.")).data;
  await expect.poll(async () => (await reply())?.length).toBe(1);
  expect((await reply())?.[0].reply_notice).toBeNull();

  await wesPage.reload();
  await expect(commentsOn(wesPage).getByText("Who's bringing the music?")).toBeVisible();
  await expect(commentsOn(wesPage).getByText("I'll bring speakers.")).toHaveCount(0);
  expect(await emailsTo(wes.email)).toEqual([]);
  await wesPage.context().close();
  await hostPage.context().close();
});
