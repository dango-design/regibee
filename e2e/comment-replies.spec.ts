// Replies to comments on an invitation, and who hears about them
// (src/lib/comment-replies-server.ts): a guest by email once a day at most, or
// by push alone when they have the app, and a host by push.

import { randomUUID } from "node:crypto";
import { expect, test, type Locator, type Page } from "./test";
import { CRON_SECRET, createAccount, db, signIn, uniqueEmail, uniqueId } from "./fixtures";
import { emailsTo, linkCalled, waitForEmail } from "./mailbox";
import { addPhone, pushesTo, waitForPush } from "./pushes";

type Guest = { name: string; email: string; profile_id?: string };

async function createParty(guests: Guest[]) {
  const host = await createAccount("Hal Host");
  const id = uniqueId();
  const { data: event, error } = await db
    .from("events")
    .insert({ owner_id: host.id, slug: `e2e-replies-${id}`, title: `Party ${id}`, event_type: "gathering", allow_comments: true })
    .select("id, slug, title")
    .single();
  if (error) throw error;
  const { data: saved, error: guestError } = await db
    .from("event_guests")
    .insert(guests.map((g) => ({ event_id: event.id, token: randomUUID().replace(/-/g, ""), ...g })))
    .select("id, name, token");
  if (guestError) throw guestError;
  const guest = (name: string) => {
    const row = saved.find((g) => g.name === name)!;
    return { id: row.id as string, path: `/e/${event.slug}?g=${row.token}` };
  };
  return { host, event, guest };
}

async function comment(eventId: string, row: Record<string, unknown>) {
  const { data, error } = await db.from("event_comments").insert({ event_id: eventId, ...row }).select("id").single();
  if (error) throw error;
  return data.id as string;
}

const commentsOn = (page: Page) => page.getByRole("region", { name: "Comments" });

async function replyTo(comments: Locator, name: string, body: string) {
  const box = comments.getByRole("textbox", { name: `Reply to ${name}` });
  // Before the page's scripts load the button does nothing, so try until the box opens.
  await expect(async () => {
    await comments.getByRole("button", { name: `Reply to ${name}` }).first().click();
    await expect(box).toBeVisible({ timeout: 1000 });
  }).toPass();
  await box.fill(body);
  await comments.getByRole("button", { name: "Post reply" }).click();
  await expect(box).toHaveCount(0);
  await expect(comments.getByText(body)).toBeVisible();
}

const notice = async (body: string, eventId: string) =>
  (await db.from("event_comments").select("reply_notice").eq("event_id", eventId).eq("body", body).single()).data?.reply_notice;

test("a guest gets one email a day about replies, and the job sends the rest", async ({ page, browser, request }) => {
  test.setTimeout(120_000);
  const cyEmail = uniqueEmail("cy");
  const annEmail = uniqueEmail("ann");
  const { host, event, guest } = await createParty([
    { name: "Cy", email: cyEmail },
    { name: "Ann", email: annEmail },
  ]);
  const hostPhone = await addPhone(host.id);
  const asked = await comment(event.id, { guest_id: guest("Cy").id, name: "Cy", body: "Can I bring anything?" });
  const runJob = () => request.get("/api/cron/gift-holds", { headers: { authorization: `Bearer ${CRON_SECRET}` } });

  // Ann answers Cy. Cy hears by email, and the host as for any comment.
  await page.goto(guest("Ann").path);
  await replyTo(commentsOn(page), "Cy", "I'm bringing cake!");
  const first = await waitForEmail(cyEmail, `Ann replied to your comment on ${event.title}`);
  expect(first.html).toContain("I'm bringing cake!".replace("'", "&#39;"));
  expect(first.html).toContain("Can I bring anything?");
  await waitForPush(hostPhone, `Ann commented on ${event.title}`);
  // Reloaded, it's in Cy's thread.
  await page.reload();
  await expect(commentsOn(page).getByRole("list", { name: "Replies to Cy" }).getByText("I'm bringing cake!")).toBeVisible();

  // The host answers too. That waits, since Cy had an email today.
  const hostPage = await (await browser.newContext()).newPage();
  await signIn(hostPage, host);
  await hostPage.goto(`/dashboard/events/${event.id}?tab=comments`);
  await replyTo(commentsOn(hostPage), "Cy", "Just yourself.");
  // A reply to a reply says who it answers, and joins the same thread.
  await replyTo(commentsOn(hostPage), "Ann", "Wonderful, thank you.");
  await hostPage.reload();
  const thread = commentsOn(hostPage).getByRole("list", { name: "Replies to Cy" });
  await expect(thread.getByRole("listitem")).toHaveCount(3);
  await expect(thread.getByRole("listitem").nth(2).getByText("to Ann")).toBeVisible();
  await hostPage.context().close();
  await waitForEmail(annEmail, `Hal Host replied to your comment on ${event.title}`);
  expect((await runJob()).ok()).toBe(true);
  expect(await emailsTo(cyEmail)).toHaveLength(1);
  expect(await notice("Just yourself.", event.id)).toBe("waiting");

  // A day later, the job sends it. Running again sends nothing.
  await db.from("event_guests").update({ reply_emailed_at: new Date(Date.now() - 25 * 3_600_000).toISOString() }).eq("id", guest("Cy").id);
  await runJob();
  const second = await waitForEmail(cyEmail, `Hal Host replied to your comment on ${event.title}`);
  expect(second.html).toContain("Just yourself.");
  expect(second.html).not.toContain("bringing cake");
  await runJob();
  expect(await emailsTo(cyEmail)).toHaveLength(2);

  // The email opens Cy's own invitation, at the comments.
  const cyPage = await (await browser.newContext()).newPage();
  const link = linkCalled(second, "See the comments");
  expect(link).toContain(guest("Cy").path);
  expect(link).toMatch(/#comments$/);
  await cyPage.goto(link);
  await expect(commentsOn(cyPage).getByText("Just yourself.")).toBeVisible();

  // Cy adds to their own comment, which tells nobody.
  await replyTo(commentsOn(cyPage), "your comment", "Never mind, I'll bring ice.");
  expect(await notice("Never mind, I'll bring ice.", event.id)).toBeNull();
  await cyPage.context().close();

  // Deleting the first comment keeps the replies to it.
  await db.from("event_comments").delete().eq("id", asked);
  await page.reload();
  await expect(commentsOn(page).getByText("Just yourself.")).toBeVisible();
  await expect(commentsOn(page).getByRole("list", { name: /^Replies to/ })).toHaveCount(0);
});

test("a guest who has seen a waiting reply isn't emailed about it", async ({ request }) => {
  const cyEmail = uniqueEmail("cy");
  const { host, event, guest } = await createParty([{ name: "Cy", email: cyEmail }]);
  const asked = await comment(event.id, { guest_id: guest("Cy").id, name: "Cy", body: "Where do I park?" });
  await comment(event.id, {
    author_id: host.id,
    name: "Hal Host",
    body: "Behind the house.",
    thread_id: asked,
    answers_id: asked,
    reply_notice: "waiting",
    created_at: new Date(Date.now() - 3_600_000).toISOString(),
  });
  await db.from("event_guests").update({ last_opened_at: new Date().toISOString() }).eq("id", guest("Cy").id);
  await request.get("/api/cron/gift-holds", { headers: { authorization: `Bearer ${CRON_SECRET}` } });
  expect(await notice("Behind the house.", event.id)).toBe("done");
  expect(await emailsTo(cyEmail)).toHaveLength(0);
});

test("a guest with the app gets a push and no email, and a host hears once", async ({ page }) => {
  const ann = await createAccount("Ann App");
  const annPhone = await addPhone(ann.id);
  const { host, event, guest } = await createParty([
    { name: "Ann", email: ann.email },
    { name: "Bea", email: uniqueEmail("bea") },
  ]);
  const hostPhone = await addPhone(host.id);
  await comment(event.id, { guest_id: guest("Ann").id, name: "Ann", body: "What's the theme?" });
  await comment(event.id, { author_id: host.id, name: "Hal Host", body: "Doors open at 6." });

  await page.goto(guest("Bea").path);
  await replyTo(commentsOn(page), "Ann", "Under the sea!");
  const title = `Bea replied to your comment on ${event.title}`;
  const push = await waitForPush(annPhone, title);
  expect(push.body).toBe("Under the sea!");
  // No RSVP token: anyone who has it can answer as the guest.
  expect(push.data).toEqual({ path: "/", opens: `/e/${event.slug}?mine=1` });

  await replyTo(commentsOn(page), "Hal Host", "See you then.");
  const hostPush = await waitForPush(hostPhone, title);
  expect(hostPush.data).toEqual({ path: `/events/${event.id}`, opens: `/events/${event.id}?tab=comments` });
  // One push for each of Bea's replies: the first as a comment, the second as a reply to the host.
  expect((await pushesTo(hostPhone)).map((p) => p.title)).toEqual([`Bea commented on ${event.title}`, title]);
  expect(await emailsTo(ann.email)).toHaveLength(0);
  expect(await notice("Under the sea!", event.id)).toBe("done");
});
