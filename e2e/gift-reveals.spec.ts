// The "your gifts are revealed" email and the end of an event's hold (#616).
// The hourly and daily jobs both log the reveal and email the owner, then put
// back what the owner saw before the event. The jobs read every past event,
// and other tests call them too, so each test checks its own list's email and
// saved reveals, not what a call returned.

import { expect, test, type APIRequestContext } from "./test";
import { chooseOption, createAccount, createWishlist, CRON_SECRET, db, signIn, uniqueId } from "./fixtures";
import { emailsTo, waitForEmail } from "./mailbox";

const DAY_MS = 24 * 60 * 60 * 1000;
const daysFromNow = (days: number) => new Date(Date.now() + days * DAY_MS).toISOString();
const dateFromNow = (days: number) => daysFromNow(days).slice(0, 10);

type Level = "full" | "gifted" | "hidden";

/** An event still to come, hosted by this account, that hides gifts unless told not to. */
async function createEvent(hostId: string, { hideGifts = true }: { hideGifts?: boolean } = {}) {
  const id = uniqueId();
  const { data, error } = await db
    .from("events")
    .insert({
      owner_id: hostId,
      slug: `e2e-reveal-${id}`,
      event_type: "christmas",
      title: `Holiday Party ${id}`,
      event_date: "2099-12-25",
      hide_gifts: hideGifts,
    })
    .select("id, title")
    .single();
  if (error) throw error;
  return data as { id: string; title: string };
}

/** Puts an owner's list on these events, held at Hidden for them since 10 days ago. */
async function holdList(
  list: { id: string; settings: unknown },
  ownerId: string,
  eventIds: string[],
  { before, shownAs }: { before: Level; shownAs?: Level },
) {
  const { error: linkError } = await db
    .from("event_registries")
    .insert(eventIds.map((event_id) => ({ event_id, registry_id: list.id, linked_by: ownerId })));
  if (linkError) throw linkError;
  const level = shownAs ?? "hidden";
  const { error } = await db
    .from("registries")
    .update({
      settings: {
        ...(list.settings as Record<string, unknown>),
        gift_visibility: level,
        hide_reservations: level !== "full",
        hide_reservations_source: shownAs ? "owner" : "event",
        event_hold: {
          before,
          since: daysFromNow(-10),
          events: eventIds,
          ...(shownAs ? { overridden_at: daysFromNow(-5) } : {}),
        },
      },
    })
    .eq("id", list.id);
  if (error) throw error;
}

/** A gift reserved this many days ago. */
async function addGift(itemId: string, daysAgo: number) {
  const { error } = await db.from("purchases").insert({
    registry_item_id: itemId,
    buyer_name: "Glinda Guest",
    status: "purchased",
    quantity: 1,
    created_at: daysFromNow(-daysAgo),
  });
  if (error) throw error;
}

/** Moves an event to a day that's over. Do it last: another test's job may run right after. */
async function endEvent(eventId: string, daysAgo: number) {
  const { error } = await db.from("events").update({ event_date: dateFromNow(-daysAgo) }).eq("id", eventId);
  if (error) throw error;
}

/** Cancels an event, as its host does. */
async function cancelEvent(eventId: string) {
  const { error } = await db.from("events").update({ cancelled_at: new Date().toISOString() }).eq("id", eventId);
  if (error) throw error;
}

/** Runs the hourly and the daily job at the same time, as at 17:05 UTC. */
async function runBothJobs(request: APIRequestContext) {
  const headers = { authorization: `Bearer ${CRON_SECRET}` };
  const responses = await Promise.all([
    request.get("/api/cron/gift-holds", { headers }),
    request.get("/api/cron/gift-reservations", { headers }),
  ]);
  for (const response of responses) expect(response.status()).toBe(200);
}

async function settingsOf(registryId: string) {
  const { data, error } = await db.from("registries").select("settings").eq("id", registryId).single();
  if (error) throw error;
  return data.settings as Record<string, unknown>;
}

async function revealsOf(registryId: string) {
  const { data, error } = await db.from("gift_reveals").select("event_id, emailed_at").eq("registry_id", registryId);
  if (error) throw error;
  return data;
}

const revealEmails = async (email: string) => (await emailsTo(email)).filter((e) => e.subject.includes("are revealed"));

for (const before of ["full", "gifted", "hidden"] as const) {
  test(`an owner whose list was at "${before}" before the event gets one email, and that choice back`, async ({ request }) => {
    const maya = await createAccount("Maya Owner");
    const { registry, item } = await createWishlist(maya.id);
    const event = await createEvent(maya.id);
    await holdList(registry, maya.id, [event.id], { before });
    await addGift(item.id, 4);
    await endEvent(event.id, 2);

    // Both jobs at once, twice.
    await runBothJobs(request);
    await runBothJobs(request);

    const email = await waitForEmail(maya.email, `🎁 Your gifts from ${event.title} are revealed`);
    expect(email.html).toContain("1 gift</strong> came from it");
    // The email says what the owner will see from now on.
    const opens = before === "full";
    expect(email.html.includes("Your list shows you everything again")).toBe(opens);
    expect(email.html.includes("stays hidden from you, as before")).toBe(!opens);
    expect(await revealEmails(maya.email)).toHaveLength(1);

    const reveals = await revealsOf(registry.id);
    expect(reveals).toHaveLength(1);
    expect(reveals[0]).toMatchObject({ event_id: event.id, emailed_at: expect.any(String) });

    const settings = await settingsOf(registry.id);
    expect(settings).toMatchObject({ gift_visibility: before, hide_reservations: !opens });
    expect(settings).not.toHaveProperty("event_hold");
  });
}

test("an owner who chose to see everything during the event gets no email", async ({ request }) => {
  const maya = await createAccount("Maya Owner");
  const { registry, item } = await createWishlist(maya.id);
  const event = await createEvent(maya.id);
  await holdList(registry, maya.id, [event.id], { before: "hidden", shownAs: "full" });
  await addGift(item.id, 4);
  await endEvent(event.id, 2);

  await runBothJobs(request);

  const settings = await settingsOf(registry.id);
  expect(settings).toMatchObject({ gift_visibility: "full" });
  expect(settings).not.toHaveProperty("event_hold");
  expect(await revealsOf(registry.id)).toHaveLength(0);
  expect(await revealEmails(maya.email)).toHaveLength(0);
});

test("an \"Everything\" list still gets its email with an event coming that doesn't hide gifts", async ({ request }) => {
  const maya = await createAccount("Maya Owner");
  const { registry, item } = await createWishlist(maya.id);
  const party = await createEvent(maya.id);
  const open = await createEvent(maya.id, { hideGifts: false });
  await holdList(registry, maya.id, [party.id], { before: "full" });
  const { error } = await db
    .from("event_registries")
    .insert({ event_id: open.id, registry_id: registry.id, linked_by: maya.id });
  if (error) throw error;
  // The gift from before the hold was never hidden, so the email doesn't count it.
  await addGift(item.id, 20);
  await addGift(item.id, 4);
  await endEvent(party.id, 2);

  await runBothJobs(request);

  // Nothing holds the list now, so its owner sees the gifts already.
  const email = await waitForEmail(maya.email, `🎁 Your gifts from ${party.title} are revealed`);
  expect(email.html).toContain("1 gift</strong> came from it");
  expect(await settingsOf(registry.id)).toMatchObject({ gift_visibility: "full" });
  expect((await revealsOf(registry.id)).map((r) => r.event_id)).toEqual([party.id]);
});

test("an \"Everything\" list held for two events gets one email, after the last", async ({ request }) => {
  const maya = await createAccount("Maya Owner");
  const { registry, item } = await createWishlist(maya.id);
  const first = await createEvent(maya.id);
  const last = await createEvent(maya.id);
  await holdList(registry, maya.id, [first.id, last.id], { before: "full" });
  await addGift(item.id, 8);
  await endEvent(first.id, 6);

  // The second event still hides the gifts.
  await runBothJobs(request);
  expect(await settingsOf(registry.id)).toMatchObject({ gift_visibility: "hidden" });
  expect(await revealsOf(registry.id)).toHaveLength(0);

  await endEvent(last.id, 2);
  await runBothJobs(request);
  await waitForEmail(maya.email, `🎁 Your gifts from ${last.title} are revealed`);
  await runBothJobs(request);
  expect(await revealEmails(maya.email)).toHaveLength(1);
  expect(await revealsOf(registry.id)).toHaveLength(2);
  expect(await settingsOf(registry.id)).toMatchObject({ gift_visibility: "full" });
});

test("a Hidden list on two events gets one email, after the last", async ({ request }) => {
  const maya = await createAccount("Maya Owner");
  const { registry, item } = await createWishlist(maya.id);
  const first = await createEvent(maya.id);
  const last = await createEvent(maya.id);
  await holdList(registry, maya.id, [first.id, last.id], { before: "hidden" });
  await addGift(item.id, 8);
  await addGift(item.id, 4);
  await endEvent(first.id, 6);

  // A gift could be for either event, so it waits for the second.
  await runBothJobs(request);
  expect(await revealsOf(registry.id)).toHaveLength(0);

  // Now both are revealed together.
  await endEvent(last.id, 2);
  await runBothJobs(request);
  await runBothJobs(request);
  const email = await waitForEmail(maya.email, `🎁 Your gifts from ${last.title} are revealed`);
  expect(email.html).toContain("2 gifts</strong> came from it");
  expect(await revealEmails(maya.email)).toHaveLength(1);

  // Only the last event's reveal says it was emailed.
  const reveals = await revealsOf(registry.id);
  expect(reveals.map((r) => r.event_id).sort()).toEqual([first.id, last.id].sort());
  expect(reveals.filter((r) => r.emailed_at).map((r) => r.event_id)).toEqual([last.id]);
  expect(await settingsOf(registry.id)).toMatchObject({ gift_visibility: "hidden" });
});

test("a cancelled event reveals nothing and sends no email", async ({ request }) => {
  const maya = await createAccount("Maya Owner");
  const { registry, item } = await createWishlist(maya.id);
  const event = await createEvent(maya.id);
  await holdList(registry, maya.id, [event.id], { before: "hidden" });
  await addGift(item.id, 4);
  await cancelEvent(event.id);
  await endEvent(event.id, 2);

  await runBothJobs(request);
  await runBothJobs(request);

  expect(await revealsOf(registry.id)).toHaveLength(0);
  expect(await revealEmails(maya.email)).toHaveLength(0);
  expect(await settingsOf(registry.id)).toMatchObject({ gift_visibility: "hidden" });
});

test("the email names the last event that wasn't cancelled", async ({ request }) => {
  const maya = await createAccount("Maya Owner");
  const { registry, item } = await createWishlist(maya.id);
  const party = await createEvent(maya.id);
  const cancelled = await createEvent(maya.id);
  await holdList(registry, maya.id, [party.id, cancelled.id], { before: "hidden" });
  await addGift(item.id, 8);
  await cancelEvent(cancelled.id);
  await endEvent(cancelled.id, 2);
  await endEvent(party.id, 6);

  await runBothJobs(request);

  await waitForEmail(maya.email, `🎁 Your gifts from ${party.title} are revealed`);
  expect(await revealEmails(maya.email)).toHaveLength(1);
  expect((await revealsOf(registry.id)).map((r) => r.event_id)).toEqual([party.id]);
});

test("no event hides a wedding registry's gifts, and its Settings page doesn't say one does", async ({ page, request }) => {
  const maya = await createAccount("Maya Rivera");
  const { registry } = await createWishlist(maya.id);
  const { error } = await db
    .from("registries")
    .update({ event_type: "wedding", settings: { gift_visibility: "full", hide_reservations: false } })
    .eq("id", registry.id);
  if (error) throw error;
  const party = await createEvent(maya.id);
  await db.from("event_registries").insert({ event_id: party.id, registry_id: registry.id, linked_by: maya.id });

  await runBothJobs(request);
  expect(await settingsOf(registry.id)).toEqual({ gift_visibility: "full", hide_reservations: false });

  await signIn(page, maya);
  await page.goto(`/dashboard/registry/${registry.id}/settings`);
  const card = page.locator("#reservations");
  await expect(card.getByText("Everything", { exact: true })).toBeVisible();
  // Choosing to be surprised saves at once, with no question about the event.
  await chooseOption(card, /What you see/, "Hidden");
  await expect.poll(async () => (await settingsOf(registry.id)).gift_visibility).toBe("hidden");
  expect((await settingsOf(registry.id)).event_hold).toBeUndefined();
  await page.reload();
  await expect(card.getByText("Hidden", { exact: true })).toBeVisible();
  await expect(card.getByText(party.title)).toHaveCount(0);
});
