// "Ask to join": someone on an event's plain link asks, a host approves or
// declines, and the address the host hides shows only once they're in.

import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "./test";
import { createAccount, db, signIn, uniqueEmail, uniqueId, waitForReact } from "./fixtures";
import { waitForEmail } from "./mailbox";

const ADDRESS = "1450 Sunnyside Ave";

/** An event set to "Ask to join", hosted by the given account, with these guests already going. */
async function createEvent(hostId: string, fields: Record<string, unknown>, going: { name: string; party_size: number }[] = []) {
  const id = uniqueId();
  const { data: event, error } = await db
    .from("events")
    .insert({
      owner_id: hostId,
      slug: `e2e-event-${id}`,
      title: `Game Night ${id}`,
      event_type: "gathering",
      open_rsvp: true,
      ask_to_join: true,
      hide_address: true,
      location_name: "Sandra's",
      location_address: `${ADDRESS}\nBerkeley, CA 94703`,
      video_url: "https://zoom.us/j/123456789",
      max_party_size: 4,
      ...fields,
    })
    .select("id, slug, title")
    .single();
  if (error) throw error;
  if (going.length > 0) {
    const { error: guestError } = await db.from("event_guests").insert(
      going.map((g) => ({
        event_id: event.id,
        name: g.name,
        email: uniqueEmail("going"),
        token: randomUUID().replace(/-/g, ""),
        rsvp_status: "yes",
        party_size: g.party_size,
        responded_at: new Date().toISOString(),
      })),
    );
    if (guestError) throw guestError;
  }
  return event;
}

/** Asks to join from the plain link, as `name`, for `people`. */
async function askToJoin(page: Page, slug: string, name: string, email: string, people = 1) {
  await page.goto(`/e/${slug}`);
  await expect(async () => {
    await page.getByRole("button", { name: "Going" }).click();
    await expect(page.getByRole("button", { name: "Going" })).toHaveAttribute("aria-pressed", "true", { timeout: 1000 });
  }).toPass();
  await page.getByRole("textbox", { name: "Your name" }).fill(name);
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  for (let n = 1; n < people; n++) await page.getByRole("button", { name: "Add a person" }).click();
  // Each person they add is someone in their family, unnamed until they give a name.
  if (people > 1) await expect(page.getByRole("textbox", { name: `Name of ${name}'s guest` }).first()).toBeVisible();
  await page.getByRole("button", { name: "Ask to join" }).last().click();
  await expect(page.getByRole("heading", { name: "Your request is with the host" })).toBeVisible();
}

test("someone asks to join, the host approves, and they see the address", async ({ page, browser }) => {
  const host = await createAccount("Hal Host");
  const event = await createEvent(host.id, {});
  const anaEmail = uniqueEmail("ana");

  // On the plain link, the address and the video link stay on the server.
  await page.goto(`/e/${event.slug}`);
  await expect(page.getByText("The full address shows here once you're on the guest list.")).toBeVisible();
  await expect(page.getByText("Berkeley, CA", { exact: true })).toBeVisible();
  await expect(page.getByText(ADDRESS)).toHaveCount(0);
  await expect(page.getByText("zoom.us")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Can't go" })).toHaveCount(0);

  await askToJoin(page, event.slug, "Ana", anaEmail, 2);
  const { data: request } = await db
    .from("event_guests")
    .select("id, rsvp_status, requested_status, party_size, token")
    .eq("event_id", event.id)
    .eq("email", anaEmail)
    .single();
  expect(request).toMatchObject({ rsvp_status: "requested", requested_status: "yes", party_size: 1 });
  // The person she brings asks with her, as a guest in her family.
  const { data: brought } = await db.from("event_guests").select("name, rsvp_status, household_id").eq("event_id", event.id).neq("id", request!.id);
  expect(brought).toEqual([{ name: "Ana's guest", rsvp_status: "requested", household_id: request!.id }]);
  // Their own link still hides the address until they're in.
  await expect(page.getByText(ADDRESS)).toHaveCount(0);

  const notice = await waitForEmail(host.email, `Ana asked to join ${event.title}`);
  expect(notice.html).toContain("Approve or decline");

  const hostPage = await (await browser.newContext()).newPage();
  await signIn(hostPage, host);
  await hostPage.goto(`/dashboard/events/${event.id}?tab=guests`);
  await expect(hostPage.getByRole("heading", { name: "Asking to join (1)" })).toBeVisible();
  const approve = hostPage.getByRole("button", { name: "Approve Ana" });
  await waitForReact(approve);
  await approve.click();
  // Approving lets in everyone the request was for.
  await expect
    .poll(async () => (await db.from("event_guests").select("rsvp_status").eq("event_id", event.id)).data?.map((g) => g.rsvp_status))
    .toEqual(["yes", "yes"]);
  await hostPage.context().close();
  const welcome = await waitForEmail(anaEmail, `You're in: ${event.title}`);
  expect(welcome.html).toContain(ADDRESS);

  await page.goto(`/e/${event.slug}?g=${request!.token}`);
  await expect(page.getByRole("heading", { name: "You're going" })).toBeVisible();
  await expect(page.getByText(ADDRESS)).toBeVisible();
});

test("an approved yes past the limit waits for a spot, and a declined request gets a kind email", async ({ page, browser }) => {
  const host = await createAccount("Hal Host");
  const event = await createEvent(host.id, { capacity: 2, hide_address: false }, [{ name: "Nessa", party_size: 2 }]);
  const benEmail = uniqueEmail("ben");
  const cyEmail = uniqueEmail("cy");

  await askToJoin(page, event.slug, "Ben", benEmail);
  const otherPage = await (await browser.newContext()).newPage();
  await askToJoin(otherPage, event.slug, "Cy", cyEmail);
  await otherPage.context().close();

  const hostPage = await (await browser.newContext()).newPage();
  await signIn(hostPage, host);
  await hostPage.goto(`/dashboard/events/${event.id}?tab=guests`);
  await expect(hostPage.getByRole("heading", { name: "Asking to join (2)" })).toBeVisible();
  const statusOf = async (email: string) =>
    (await db.from("event_guests").select("rsvp_status").eq("event_id", event.id).eq("email", email).single()).data?.rsvp_status;
  const approveBen = hostPage.getByRole("button", { name: "Approve Ben" });
  await waitForReact(approveBen);
  await approveBen.click();
  await expect.poll(() => statusOf(benEmail)).toBe("waitlist");
  // The page refreshes after each answer, so wait for the next button to be ready again.
  const declineCy = hostPage.getByRole("button", { name: "Decline Cy" });
  await waitForReact(declineCy);
  await declineCy.click();
  await expect.poll(() => statusOf(cyEmail)).toBe("declined");
  await hostPage.context().close();
  await waitForEmail(benEmail, `You're on the waitlist for ${event.title}`);
  const declined = await waitForEmail(cyEmail, `Your request to join ${event.title}`);
  // The heading's apostrophe is escaped in the HTML.
  expect(declined.html).toContain("add you this time");

  // The same email can't ask again.
  await page.context().clearCookies();
  await page.goto(`/e/${event.slug}`);
  const going = page.getByRole("button", { name: "Going" });
  await waitForReact(going);
  await going.click();
  await page.getByRole("textbox", { name: "Your name" }).fill("Cy again");
  await page.getByRole("textbox", { name: "Email" }).fill(cyEmail);
  await page.getByRole("button", { name: "Ask to join" }).last().click();
  // Next.js's route announcer is an alert too, so look for the form's.
  await expect(page.getByRole("alert").filter({ hasText: "already asked" })).toBeVisible();
});
