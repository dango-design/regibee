import type { Meta, StoryObj } from "@storybook/react";
import { leadsTo } from "@/stories/flows/flow-edges";
import { expect, fn, userEvent, within } from "storybook/test";
import { EventInvitation, InvitationBackdrop, type InvitationRegistry } from "./event-invitation";
import { RsvpForm } from "./rsvp-form";
import { EventComments } from "./event-comments";
import {
  SAMPLE_TODAY,
  sampleEvent,
  sampleEveryoneExchange,
  sampleExchange,
  sampleExchangeEvent,
  sampleGuestWishLists,
  sampleLinkedRegistries,
  sampleMealTrainEvent,
  sampleMealTrainSheet,
  samplePotluckEvent,
  samplePotluckSheet,
  sampleRegistry,
} from "@/lib/event-sample-data";
import { signupRowsForGuest, withAddressFor } from "@/lib/signups";
import { changeNotice, type InvitationUpdate } from "@/lib/event-updates";
import { buildFeed, invitationGuestList, type InvitationComments } from "@/lib/event-guest-list";
import { formatEventDate, formatEventTime } from "@/lib/events";
import { PHONE_MODES } from "@/stories/viewports";
import { sampleHostedByPeople } from "@/stories/sample-hosts";

// The public event page (src/app/e/[slug]/page.tsx) without its header and
// footer. The page reads the event on the server, which Storybook can't render.

const submitAction = fn(async () => ({ error: "This is a story, so nothing was saved." }));

const calendar = { google: "https://calendar.google.com/calendar/render", ics: "#" };

const meta: Meta<typeof EventInvitation> = {
  title: "Pages/Event Invitation (Guest View)",
  component: EventInvitation,
  parameters: { layout: "padded" },
  // A fixed today, so the countdown under the title doesn't change.
  args: { event: sampleEvent, registry: sampleRegistry, calendar, today: SAMPLE_TODAY },
};
export default meta;
type Story = StoryObj<typeof EventInvitation>;

/**
 * Someone on the plain event link: they add their name and email to RSVP.
 * The button under the title jumps to the form.
 */
export const WithPicture: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  args: { replyCta: "RSVP" },
  render: (args) => (
    <EventInvitation
      {...args}
      reply={
          <RsvpForm
            slug={sampleEvent.slug}
            guest={null}
            token={null}
            openRsvp
            maxPartySize={2}
            passed={false}
            submitAction={submitAction}
          />
      }
    />
  ),
};

/** No picture uploaded: a tinted header stands in. This guest already replied. */
export const NoPictureAlreadyReplied: Story = {
  args: { event: { ...sampleEvent, image_url: null, event_type: "birthday", title: "Max Turns 30", hosted_by: null } },
  render: (args) => (
    <EventInvitation
      {...args}
      reply={
          <RsvpForm
            slug={sampleEvent.slug}
            guest={{ name: "Glinda", status: "yes", partySize: 2, note: "Wouldn't miss it!" }}
            token="token-g1"
            openRsvp
            maxPartySize={2}
            passed={false}
            submitAction={submitAction}
          />
      }
    />
  ),
};

/**
 * "Hosted by" names a co-host, someone helping in person and the host who
 * made the event. The hosts who asked for it link to their profiles.
 */
export const HostedByWithProfileLinks: Story = {
  args: {
    event: {
      ...sampleEvent,
      image_url: null,
      hosted_by: "Dana, Ben & Sandra",
      hosted_by_people: sampleHostedByPeople,
    },
    registry: null,
    calendar: null,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("link", { name: "Dana" })).toHaveAttribute("href", "/u/dana-reyes-h3j8w2rn5v");
    await expect(canvas.queryByRole("link", { name: "Ben" })).toBeNull();
  },
};

/**
 * A game night: an event with no gifts and no picture. The band in its color
 * holds the name, who's hosting, a countdown and a button to the RSVP form.
 * There's no gift section at all.
 */
export const GetTogether: Story = {
  args: {
    event: {
      ...sampleEvent,
      event_type: "gathering",
      title: "Game Night at Linda's",
      hosted_by: "Linda",
      image_url: null,
      gift_note: null,
      event_date: "2026-03-06",
      rsvp_by: "2026-03-02",
      start_time: "19:00:00",
      end_time: "22:00:00",
      location_name: "Linda's place",
      message: "Bring a game if you have a favorite. Snacks and drinks are covered. Street parking is easiest.",
    },
    registry: null,
    replyCta: "RSVP",
  },
  render: (args) => (
    <EventInvitation
      {...args}
      reply={
        <RsvpForm
          slug={sampleEvent.slug}
          guest={null}
          token={null}
          openRsvp
          maxPartySize={2}
          passed={false}
          submitAction={submitAction}
        />
      }
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("6 days to go")).toBeVisible();
    await expect(canvas.getByRole("link", { name: "RSVP" })).toHaveAttribute("href", "#reply");
    await expect(canvas.queryByRole("region", { name: "Gifts" })).toBeNull();
  },
};

/** A guest from their invitation link picks Going, so the party size shows. */
export const ChoosingGoing: Story = {
  parameters: {
    storyScreenshot: { skip: true },
    ...leadsTo(
      { to: "pages-event-invitation-guest-view--with-registries-and-gift-note", via: "Send RSVP" },
      { to: "email-templates--rsvp-guest-confirmation", via: "Send RSVP", kind: "email" },
      { to: "email-templates--rsvp-host-notification", via: "To the host", kind: "email" },
    ),
  },
  args: { event: { ...sampleEvent, image_url: null }, registry: null, calendar: null, replyCta: "RSVP" },
  render: (args) => (
    <EventInvitation
      {...args}
      reply={
          <RsvpForm
            slug={sampleEvent.slug}
            guest={{ name: "Fiyero", status: "pending", partySize: 1, note: null }}
            token="token-g4"
            openRsvp
            maxPartySize={4}
            passed={false}
            submitAction={submitAction}
          />
      }
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Going" }));
    await expect(canvas.getByRole("button", { name: "Add a person" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: /^Send RSVP/ }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent("This is a story");
  },
};

/** The host turned off open RSVPs, and this visitor has no personal link. */
export const InviteOnly: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { event: { ...sampleEvent, image_url: null }, registry: null },
  render: (args) => (
    <EventInvitation
      {...args}
      reply={
          <RsvpForm
            slug={sampleEvent.slug}
            guest={null}
            token={null}
            openRsvp={false}
            maxPartySize={2}
            passed={false}
            submitAction={submitAction}
          />
      }
    />
  ),
};

const hostUpdates: InvitationUpdate[] = [
  {
    id: "u3",
    kind: "message",
    subject: "Bring a sweater",
    body: "The garden gets chilly once the sun goes down.",
    created_at: "2026-03-13T17:00:00Z",
  },
  {
    id: "u2",
    kind: "message",
    subject: "Parking for Saturday",
    body: "Sunnyside fills up fast, so park on Rose Street and come in through the side gate.\nSee you there!",
    created_at: "2026-03-12T02:30:00Z",
  },
  {
    id: "u1",
    kind: "change",
    subject: `New time: ${sampleEvent.title}`,
    body: changeNotice(["time"], `${formatEventDate(sampleEvent.event_date!)}, ${formatEventTime(sampleEvent)}`),
    created_at: "2026-03-05T19:00:00Z",
    // Seen on an earlier visit, so it folds away.
    earlier: true,
  },
];

/**
 * A guest the host texted the link to, who answered before the time changed.
 * They get no email, so the host's messages and the new time show on the
 * invitation, newest first. The new time they saw on an earlier visit folds
 * away behind a line, and opens with a tap.
 */
export const WithHostUpdates: Story = {
  args: { event: { ...sampleEvent, image_url: null }, updates: hostUpdates },
  render: (args) => (
    <EventInvitation
      {...args}
      reply={
          <RsvpForm
            slug={sampleEvent.slug}
            guest={{ name: "Glinda", status: "yes", partySize: 2, note: null }}
            token="token-g1"
            openRsvp
            maxPartySize={2}
            passed={false}
            submitAction={submitAction}
          />
      }
    />
  ),
  play: async ({ canvasElement }) => {
    const updates = within(canvasElement).getByRole("region", { name: "Updates from the host" });
    await expect(within(updates).getByText("Bring a sweater")).toBeVisible();
    await expect(within(updates).getByText(/^New time\. It's now Saturday, March 14, 2026, 2/)).not.toBeVisible();
    await userEvent.click(within(updates).getByText("1 earlier update"));
    await expect(within(updates).getByText(/^New time\. It's now Saturday, March 14, 2026, 2/)).toBeVisible();
  },
};

// The pictures are the landing page's drawings, so the story needs no network.
const [mainRegistry, bookRegistry] = sampleLinkedRegistries;
const linkedRegistries: InvitationRegistry[] = [
  {
    ...mainRegistry,
    look: { header: { color: "mint", pattern: "feet" }, kind: "Baby registry", icon: "baby", photoUrl: null },
    itemsLeft: 23,
    items: [
      { id: "i1", title: "Glass Baby Bottles, 4 Pack", image_url: "/hero/bottle.svg", price: 34.99 },
      { id: "i2", title: "Organic Cotton Bibs", image_url: "/hero/bib.svg", price: 18 },
      { id: "i3", title: "Newborn Sock Set", image_url: "/hero/socks.svg", price: 12.5 },
      { id: "i4", title: "Panda Lovey", image_url: "/hero/panda.svg", price: 24 },
    ],
  },
  {
    ...bookRegistry,
    look: { header: { color: "peach", pattern: "hearts" }, kind: "Baby registry", icon: "baby", photoUrl: null },
    itemsLeft: 1,
    // No picture, so a gift icon stands in. And no price.
    items: [{ id: "i5", title: "Goodnight Moon (Board Book)", image_url: null, price: null }],
  },
];

/**
 * The shower links two registries. Gifts are one of the event's details,
 * under the date and place: the host's note, then a card for each list in
 * its header's color and pattern. This guest already replied.
 */
export const WithRegistriesAndGiftNote: Story = {
  parameters: leadsTo({ to: "pages-public-registry-gift-giver-view--default", via: "Remi & Max's Baby Registry" }),
  args: {
    event: {
      ...sampleEvent,
      image_url: null,
      gift_note: "Gifts are optional. If you'd like to bring something, here's what Remi & Max still need.",
    },
    registry: null,
    registries: linkedRegistries,
    eventSlug: sampleEvent.slug,
    guestToken: "token-g1",
  },
  render: (args) => (
    <EventInvitation
      {...args}
      reply={
          <RsvpForm
            slug={sampleEvent.slug}
            guest={{ name: "Glinda", status: "yes", partySize: 2, note: null }}
            token="token-g1"
            openRsvp
            maxPartySize={2}
            passed={false}
            submitAction={submitAction}
          />
      }
    />
  ),
};

/**
 * The host picked a color: it fills the top, since there's no picture, in
 * place of the occasion's colors.
 */
export const WithHostColor: Story = {
  ...WithRegistriesAndGiftNote,
  args: {
    ...WithRegistriesAndGiftNote.args,
    event: { ...WithRegistriesAndGiftNote.args!.event!, theme_color: "#d9c8f0" },
  },
};

/**
 * The same gifts on a phone. Each list is a card with its header's pattern
 * and its name. There's no separate Gifts section.
 */
export const WithRegistriesPhone: Story = {
  ...WithRegistriesAndGiftNote,
  parameters: { ...WithRegistriesAndGiftNote.parameters, chromatic: { modes: PHONE_MODES, disableSnapshot: false } },
  globals: { viewport: { value: "mobile1" } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole("region", { name: "Gifts" })).toBeNull();
    await expect(canvas.getByText(/^Gifts are optional/)).toBeVisible();
    const first = canvas.getByRole("link", { name: mainRegistry.title });
    await expect(first).toHaveAttribute("href", expect.stringContaining(`/e/${sampleEvent.slug}/gifts?g=token-g1`));
    await expect(canvas.getByRole("link", { name: bookRegistry.title })).toBeVisible();
    // Only the list's name: not whose it is or how many gifts are left.
    await expect(canvas.queryByText(/gifts? available/)).toBeNull();
  },
};

/**
 * A holiday party with a gift exchange, before names are drawn. This guest
 * replied, said how many children are coming and joined the exchange.
 */
export const WithGiftExchange: Story = {
  parameters: leadsTo(
    { to: "components-exchangemanager--before-the-draw", via: "The host opens Gift exchange", kind: "later" },
  ),
  args: {
    event: sampleExchangeEvent,
    registry: null,
    exchange: sampleExchange,
    eventSlug: sampleExchangeEvent.slug,
    guestToken: "token-g1",
  },
  render: (args) => (
    <EventInvitation
      {...args}
      reply={
          <RsvpForm
            slug={sampleExchangeEvent.slug}
            guest={{
              name: "Glinda",
              status: "yes",
              partySize: 3,
              kidsCount: 2,
              note: "We'll bring dumplings!",
              inExchange: true,
              wishlistUrl: "https://regibee.com/r/glindas-wishlist-8h3m",
              giftIdeas: "Anything pink and sparkly",
            }}
            token="token-g1"
            openRsvp
            maxPartySize={sampleExchangeEvent.max_party_size}
            askKids
            exchange={{ mailed: false, drawn: false }}
            passed={false}
            submitAction={submitAction}
          />
      }
    />
  ),
};

/** The host shows the full address only after the RSVP, so this guest sees the place's name, city and state. */
export const AddressAfterRsvp: Story = {
  args: {
    event: { ...samplePotluckEvent, location_address: "San Francisco, CA" },
    registry: null,
    detailsHidden: true,
    addressAfterRsvp: true,
  },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("The full address shows here once you RSVP.")).toBeVisible();
  },
};

const potluckRows = signupRowsForGuest(samplePotluckSheet, "g1", SAMPLE_TODAY);

/**
 * A potluck with a sign-up sheet. Glinda signed up to bring a side. The sheet
 * shows what everyone's bringing, but not who.
 */
export const PotluckWithSignupSheet: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  args: {
    event: samplePotluckEvent,
    registry: null,
    signup: { title: samplePotluckSheet.sheet.title, note: samplePotluckSheet.sheet.note, rows: potluckRows },
  },
  render: (args) => (
    <EventInvitation
      {...args}
      reply={
          <RsvpForm
            slug={samplePotluckEvent.slug}
            guest={{ name: "Glinda", status: "yes", partySize: 2, note: null }}
            token="token-g1"
            openRsvp
            maxPartySize={2}
            passed={false}
            signup={{ title: samplePotluckSheet.sheet.title, rows: potluckRows }}
            submitAction={submitAction}
          />
      }
    />
  ),
};

const mealTrainRows = signupRowsForGuest(sampleMealTrainSheet, "g4", SAMPLE_TODAY);

/**
 * A meal train, for a guest who hasn't signed up yet. The drop-off address
 * stays hidden until they pick a day.
 */
export const MealTrainBeforeSigningUp: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    event: withAddressFor(sampleMealTrainEvent, false),
    registry: null,
    calendar: null,
    addressHidden: true,
    signup: {
      title: sampleMealTrainSheet.sheet.title,
      note: sampleMealTrainSheet.sheet.note,
      rows: mealTrainRows,
      mealTrain: true,
    },
  },
  render: (args) => (
    <EventInvitation
      {...args}
      reply={
          <RsvpForm
            slug={sampleMealTrainEvent.slug}
            guest={{ name: "Fiyero", status: "pending", partySize: 1, note: null }}
            token="token-g4"
            openRsvp
            maxPartySize={1}
            passed={false}
            mealTrain
            signup={{ title: sampleMealTrainSheet.sheet.title, rows: mealTrainRows }}
            submitAction={submitAction}
          />
      }
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("The drop-off address shows here once you sign up for a day.")).toBeVisible();
    await expect(canvas.queryByText(/Sunnyside/)).toBeNull();
  },
};

/** The host's own wishlist, linked to the family Christmas. It shows on her profile, so guests see her name. */
const hostsList: InvitationRegistry = {
  title: "Aunt Linda's Christmas List",
  slug: "aunt-lindas-list-5r2t",
  itemsLeft: 4,
  items: [{ id: "i6", title: "Panda Lovey", image_url: "/hero/panda.svg", price: 24 }],
  ownerName: "Linda Park",
};

/**
 * A family Christmas where everyone gives everyone. Glinda replied with her
 * wishlist. Her RSVP comes first, then one section with everyone's lists:
 * the one Aunt Linda linked first, then each guest's.
 */
export const EveryoneGivesEveryone: Story = {
  args: {
    event: {
      ...sampleExchangeEvent,
      title: "Christmas at Aunt Linda's",
      gift_note: "Wrapped gifts go under the tree when you arrive.",
    },
    registry: null,
    registries: [hostsList],
    exchange: sampleEveryoneExchange,
    wishLists: { lists: sampleGuestWishLists, waitingCount: 2 },
    eventSlug: sampleExchangeEvent.slug,
    guestToken: "token-g1",
  },
  render: (args) => (
    <EventInvitation
      {...args}
      reply={
          <RsvpForm
            slug={sampleExchangeEvent.slug}
            guest={{
              name: "Glinda",
              status: "yes",
              partySize: 3,
              kidsCount: 2,
              note: "We'll bring dumplings!",
              inExchange: true,
              wishlistUrl: "https://regibee.com/r/glindas-wishlist-8h3m",
              giftIdeas: null,
            }}
            token="token-g1"
            openRsvp
            maxPartySize={sampleExchangeEvent.max_party_size}
            askKids
            exchange={{ kind: "everyone", mailed: false, drawn: false }}
            wishlist={{
              current: {
                url: "https://regibee.com/r/glindas-wishlist-8h3m",
                title: "Glinda's Christmas List",
                ownListId: "glindas-list",
              },
              giftIdeas: null,
              account: { lists: [{ id: "glindas-list", title: "Glinda's Christmas List" }] },
              themeColor: args.event.theme_color ?? null,
              saveAction: async () => ({ error: null }),
            }}
            passed={false}
            submitAction={submitAction}
          />
      }
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // One section for every list: no separate Gifts or exchange boxes.
    await expect(canvas.queryByRole("region", { name: "Gifts" })).toBeNull();
    await expect(canvas.queryByRole("region", { name: "Everyone gives everyone" })).toBeNull();
    const lists = canvas.getByRole("region", { name: "Everyone's wishlists" });
    await expect(within(lists).getByText("About $25 a gift.")).toBeVisible();
    const links = within(lists).getAllByRole("link");
    // The host's list looks like a guest's: whose it is, then its name.
    // Glinda's own opens her own page for it, not the event's gift link.
    await expect(links.map((link) => link.textContent)).toEqual([
      "See Linda's list",
      "See your list",
      "See Elphaba's list",
      "See Fiyero's list",
    ]);
    await expect(links[0]).toHaveAttribute(
      "href",
      `/e/${sampleExchangeEvent.slug}/gifts?g=token-g1&to=${hostsList.slug}`,
    );
    await expect(links[1]).toHaveAttribute("href", "/dashboard/registry/glindas-list");
  },
};

/**
 * Everyone gives everyone, with gifts mailed, and only givers see addresses.
 * Glinda sees her own address, and Elphaba's because she reserved a gift from
 * her list. Fiyero's stays hidden from her.
 */
export const EveryoneGivesEveryoneMailed: Story = {
  args: {
    ...EveryoneGivesEveryone.args,
    exchange: { ...sampleEveryoneExchange, mailed: true, address_audience: "givers" },
    wishLists: {
      lists: sampleGuestWishLists.map((entry) =>
        entry.guestId === "g1"
          ? { ...entry, shippingAddress: "Glinda Upland\n1 Bubble Way\nEmerald City, OZ 10001" }
          : entry.guestId === "g2"
            ? { ...entry, shippingAddress: "Elphaba Thropp\n8 Kiamo Ko Rd\nVinkus, OZ 10023" }
            : entry,
      ),
      waitingCount: 0,
    },
  },
  render: (args) => (
    <EventInvitation
      {...args}
      reply={
        <RsvpForm
          slug={sampleExchangeEvent.slug}
          guest={{
            name: "Glinda",
            status: "yes",
            partySize: 1,
            note: null,
            inExchange: true,
            wishlistUrl: "https://regibee.com/r/glindas-wishlist-8h3m",
            giftIdeas: null,
            shippingAddress: "Glinda Upland\n1 Bubble Way\nEmerald City, OZ 10001",
          }}
          token="token-g1"
          openRsvp
          maxPartySize={1}
          askKids={false}
          exchange={{ kind: "everyone", mailed: true, drawn: false, addresses: "givers" }}
          wishlist={{
            current: {
              url: "https://regibee.com/r/glindas-wishlist-8h3m",
              title: "Glinda's Christmas List",
              ownListId: "glindas-list",
            },
            giftIdeas: null,
            account: { lists: [{ id: "glindas-list", title: "Glinda's Christmas List" }] },
            saveAction: async () => ({ error: null }),
          }}
          passed={false}
          submitAction={submitAction}
        />
      }
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const lists = canvas.getByRole("region", { name: "Everyone's wishlists" });
    await expect(within(lists).getByText("About $25 a gift. Gifts are mailed.")).toBeVisible();
    await expect(within(lists).getByText(/address shows once you reserve a gift/)).toBeVisible();
    await expect(within(lists).getByText(/8 Kiamo Ko Rd/)).toBeVisible();
    await expect(within(lists).queryAllByText(/Shipping address:/)).toHaveLength(2);
  },
};

/**
 * The host picked a color for the invitation. It fills the wishlist box in
 * the RSVP card and everyone's wishlists, which have no fill without one.
 */
export const EveryoneGivesEveryoneWithHostColor: Story = {
  parameters: { storyScreenshot: { skip: true } },
  ...EveryoneGivesEveryone,
  args: {
    ...EveryoneGivesEveryone.args,
    event: { ...EveryoneGivesEveryone.args!.event!, theme_color: "#c8102e" },
  },
  play: undefined,
};

export const EveryoneGivesEveryonePhone: Story = {
  parameters: { storyScreenshot: { skip: true } },
  ...EveryoneGivesEveryone,
  play: undefined,
  globals: { viewport: { value: "mobile1" } },
};

/**
 * Someone on the plain event link who isn't a guest yet. They see how the
 * exchange works and the host's list, but not the guests' lists.
 */
export const EveryoneGivesEveryoneVisitor: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    ...EveryoneGivesEveryone.args,
    wishLists: null,
    guestToken: null,
  },
  render: (args) => (
    <EventInvitation
      {...args}
      reply={
        <RsvpForm
          slug={sampleExchangeEvent.slug}
          guest={null}
          token={null}
          openRsvp
          maxPartySize={sampleExchangeEvent.max_party_size}
          exchange={{ kind: "everyone", mailed: false, drawn: false }}
          passed={false}
          submitAction={submitAction}
        />
      }
    />
  ),
  play: async ({ canvasElement }) => {
    const lists = within(canvasElement).getByRole("region", { name: "Everyone's wishlists" });
    await expect(within(lists).getAllByRole("link")).toHaveLength(1);
    await expect(within(lists).getByText("Aunt Linda's Christmas List")).toBeVisible();
    await expect(within(lists).queryByText("Elphaba Thropp")).toBeNull();
  },
};

/**
 * Dark mode, with a color the host picked. The host's light color would put
 * the page's light text on a pale panel, so dark mode uses a dark fill of the
 * same color (darkFill in src/lib/event-colors.ts).
 */
export const DarkWithHostColor: Story = {
  ...NoPictureAlreadyReplied,
  args: { event: { ...NoPictureAlreadyReplied.args!.event!, theme_color: "#a0e4d4" } },
  parameters: { chromatic: { disableSnapshot: false }, theme: "dark" },
};

// ── Designs, guest lists, comments and cancelling ───────────

const storyComments = [
  {
    id: "c2",
    name: "Aunt Linda",
    body: "Parking is easiest on Elm Street. See you all Saturday!",
    created_at: "2026-03-08T18:30:00Z",
    fromHost: true,
    mine: false,
    reactions: [
      { emoji: "❤️" as const, count: 3, mine: false, names: ["Elphaba", "Nessa", "Boq"] },
      { emoji: "👍" as const, count: 2, mine: true, names: ["Fiyero"] },
    ],
  },
  {
    id: "c1",
    name: "Elphaba",
    body: "Can't wait! Anyone want to carpool from downtown?",
    created_at: "2026-03-07T21:05:00Z",
    fromHost: false,
    mine: false,
    // Posted with her RSVP.
    rsvp: "yes" as const,
  },
];
const storyRsvps = [
  { name: "Nessa", status: "yes" as const, isYou: false, at: "2026-03-08T12:00:00Z" },
  { name: "Fiyero", status: "yes" as const, isYou: false, at: "2026-03-08T09:00:00Z" },
  { name: "Madame Morrible", status: "maybe" as const, isYou: false, at: "2026-03-07T23:00:00Z" },
  { name: "Boq", status: "yes" as const, isYou: false, at: "2026-03-06T10:00:00Z" },
];

/** The comments with who answered between them, as a guest on their own link sees them. */
const sampleComments: InvitationComments = {
  comments: storyComments,
  feed: buildFeed(storyComments, storyRsvps, { showTimes: true }),
  showTimes: true,
  canPost: true,
  canModerate: false,
  canReact: true,
  canReply: true,
};

const sampleGuestList = {
  goingCount: 9,
  going: [
    { name: "Glinda", extra: 1, isYou: true },
    { name: "Elphaba", extra: 0, isYou: false, profile: "/u/elphaba-thropp-e2h6w9pa4r" },
    { name: "Nessa", extra: 2, isYou: false },
    { name: "Fiyero", extra: 0, isYou: false },
    { name: "Boq", extra: 1, isYou: false },
  ],
  maybe: [{ name: "Madame Morrible", extra: 0, isYou: false }],
  maybeCount: 1,
  invited: [
    { name: "Dorothy", extra: 0, isYou: false, profile: "/u/dorothy-gale-d3r7k5ty9b" },
    { name: "Toto", extra: 0, isYou: false },
  ],
  invitedCount: 2,
  waitlistCount: 0,
};

/**
 * No picture, with the host's design: a color, a pattern and a font for the
 * name. A guest on their own link sees who's coming and the comments. Elphaba
 * and Dorothy have profiles the guest may open, so their names are links.
 */
export const DesignedWithGuestListAndComments: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  args: {
    event: {
      ...sampleEvent,
      image_url: null,
      event_type: "birthday",
      title: "Max Turns 30",
      theme_color: "#f9eb80",
      header_pattern: "confetti",
      title_font: "playful",
    },
    replyCta: null,
    guestList: sampleGuestList,
  },
  render: (args) => (
    <EventInvitation
      {...args}
      reply={
        <RsvpForm
          slug={sampleEvent.slug}
          guest={{ name: "Glinda", status: "yes", partySize: 2, note: null }}
          token="token-g1"
          openRsvp
          maxPartySize={2}
          passed={false}
          submitAction={submitAction}
        />
      }
      comments={
        <EventComments
          slug={sampleEvent.slug}
          token="token-g1"
          wall={sampleComments}
          timeZone="America/Los_Angeles"
          postAction={fn(async () => ({ error: "This is a story, so nothing was posted." }))}
          deleteAction={fn(async () => ({ error: null }))}
          reactAction={fn(async () => ({ error: "This is a story, so nothing was saved." }))}
        />
      }
    />
  ),
};

/**
 * A signed-in guest whose friends are going: a line above the names says
 * which, with their faces. One has a photo, and the others show initials.
 */
export const FriendsGoing: Story = {
  args: {
    event: { ...sampleEvent, image_url: null, event_type: "birthday", title: "Max Turns 30" },
    registry: null,
    calendar: null,
    guestList: {
      ...sampleGuestList,
      friendsGoing: [
        { name: "Elphaba", photoUrl: "/hero/panda.svg" },
        { name: "Nessa", photoUrl: null },
        { name: "Fiyero", photoUrl: null },
        { name: "Boq", photoUrl: null },
      ],
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Elphaba, Nessa and 2 other friends are going")).toBeVisible();
  },
};

/**
 * The host shows every answer, only once a guest has answered, and hides
 * when comments were posted. Glinda hasn't answered: the guest list shows
 * only counts, the comments show no times and no answers, and her RSVP can
 * share a public message.
 */
export const GuestListAfterRsvpAndNoTimes: Story = {
  args: {
    event: { ...sampleEvent, image_url: null, event_type: "birthday", title: "Max Turns 30" },
    replyCta: "RSVP",
    guestList: invitationGuestList(
      [
        { id: "g1", name: "Elphaba", rsvp_status: "yes", party_size: 1 },
        { id: "g2", name: "Nessa", rsvp_status: "yes", party_size: 3 },
        { id: "g3", name: "Boq", rsvp_status: "maybe", party_size: 1 },
        { id: "g4", name: "Fiyero", rsvp_status: "no", party_size: 0 },
      ],
      { you: "g5", showNames: false, groups: ["yes", "maybe", "no"], afterRsvp: true },
    ),
  },
  render: (args) => (
    <EventInvitation
      {...args}
      reply={
        <RsvpForm
          slug={sampleEvent.slug}
          guest={{ name: "Glinda", status: "pending", partySize: 1, note: null }}
          token="token-g1"
          openRsvp
          publicMessage
          maxPartySize={2}
          passed={false}
          submitAction={submitAction}
        />
      }
      comments={
        <EventComments
          slug={sampleEvent.slug}
          token="token-g1"
          wall={{
            comments: storyComments.map((c) => ({ ...c, rsvp: null, created_at: null })),
            feed: buildFeed(
              storyComments.map((c) => ({ ...c, rsvp: null })),
              [],
              { showTimes: false },
            ),
            showTimes: false,
            canPost: true,
            canModerate: false,
            canReact: true,
            canReply: true,
          }}
          timeZone="America/Los_Angeles"
          postAction={fn(async () => ({ error: "This is a story, so nothing was posted." }))}
          deleteAction={fn(async () => ({ error: null }))}
          reactAction={fn(async () => ({ error: "This is a story, so nothing was saved." }))}
        />
      }
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const guests = canvas.getByRole("region", { name: "Guest list" });
    await expect(within(guests).getByText("4 going · 1 maybe · 1 can't go")).toBeVisible();
    await expect(within(guests).getByText("RSVP to see who's coming.")).toBeVisible();
    await expect(canvas.getByRole("region", { name: "Comments" }).querySelectorAll("time")).toHaveLength(0);
  },
};

const archedEvent = {
  ...sampleEvent,
  image_url: null,
  event_type: "bridal_shower" as const,
  title: "Olivia's Bridal Shower",
  hosted_by: "Aunt Linda & Grandma Jo",
  message: "Brunch, mimosas and a few silly games. Come as you are!",
  theme_color: "#a0e4d4",
  header_pattern: "flowers",
  title_font: "classic",
  // The message first, then the RSVP, then the details.
  design: {
    backdrop: "sage",
    shape: "arch",
    frame: "double",
    body_font: "classic",
    sections: ["message", "reply", "details"],
  },
};

/**
 * The rest of the host's design: an arched band with a double frame, a font
 * for its other words, on a sage background, with the message first and the
 * RSVP before the details. On a wide screen the band stays on the left.
 */
export const ArchedOnBackdrop: Story = {
  parameters: { layout: "fullscreen" },
  args: { event: archedEvent, replyCta: "RSVP" },
  render: (args) => (
    <InvitationBackdrop event={args.event} className="min-h-screen px-4 py-8">
      <EventInvitation
        {...args}
        reply={
          <RsvpForm slug={sampleEvent.slug} guest={null} token={null} openRsvp maxPartySize={2} passed={false} submitAction={submitAction} />
        }
      />
    </InvitationBackdrop>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const message = canvas.getByText(/Brunch, mimosas/);
    const reply = canvas.getByRole("group", { name: "Your answer" });
    const reply_by = canvas.getByText(/Please reply by/);
    // The host's order: the message, the RSVP, then the details.
    await expect(message.compareDocumentPosition(reply) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await expect(reply.compareDocumentPosition(reply_by) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  },
};

/** The same on a phone: the band on top, then the sections in the host's order. */
export const ArchedOnBackdropPhone: Story = {
  ...ArchedOnBackdrop,
  globals: { viewport: { value: "mobile1" } },
  parameters: { layout: "fullscreen", chromatic: { modes: PHONE_MODES } },
};

/** In dark mode, the background is the dark page with a hint of its color. */
export const ArchedOnBackdropDark: Story = {
  ...ArchedOnBackdrop,
  parameters: { layout: "fullscreen", theme: "dark", storyScreenshot: { skip: true } },
};

/**
 * The sections on one sheet with a shadow, nearly solid, on a lavender
 * background. The band has no icon.
 */
export const SheetOnBackdrop: Story = {
  ...ArchedOnBackdrop,
  args: {
    event: {
      ...archedEvent,
      design: {
        backdrop: "lavender",
        icon: "none",
        section_layout: "sheet",
        section_opacity: 85,
        section_border: "shadow",
      },
    },
    replyCta: "RSVP",
  },
  play: undefined,
};

// A busy, bright stand-in for a host's photo, the hardest kind for white words.
const PARTY_PHOTO = "/samples/party-photo.svg";

const photoEvent = {
  ...sampleEvent,
  event_type: "birthday" as const,
  title: "Max Turns 30",
  hosted_by: "Remi & Max",
  message: "Come celebrate with cake, games and far too many balloons.",
  image_url: PARTY_PHOTO,
};

const photoReply = (
  <RsvpForm slug={sampleEvent.slug} guest={null} token={null} openRsvp maxPartySize={2} passed={false} submitAction={submitAction} />
);

/**
 * The photo on top, in place of the cover: where a photo has always gone.
 * The name and the rest sit under it.
 */
export const PhotoOnTop: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { event: { ...photoEvent, design: { photo_placement: "top" } }, replyCta: "RSVP" },
  render: (args) => <EventInvitation {...args} reply={photoReply} />,
};

/**
 * The photo on top with the host's accent: coral RSVP buttons and countdown
 * icon, on a background that matches the accent. The cover's mint, saved
 * before the photo, shows nowhere, since the photo takes the cover's place.
 */
export const PhotoOnTopWithAccent: Story = {
  parameters: { layout: "fullscreen" },
  args: {
    event: { ...photoEvent, theme_color: "#a0e4d4", design: { photo_placement: "top", accent: "#ff9f8a", backdrop: "match" } },
    replyCta: "RSVP",
  },
  render: (args) => (
    <InvitationBackdrop event={args.event} className="min-h-screen px-4 py-8">
      <EventInvitation {...args} reply={photoReply} />
    </InvitationBackdrop>
  ),
};

/**
 * The photo behind it all: it fills the page, the name and date sit on it in
 * white, and the sections get a nearly solid fill. On a wide screen the words
 * stay on the left.
 */
export const PhotoBehind: Story = {
  parameters: { chromatic: { disableSnapshot: false }, layout: "fullscreen" },
  args: { event: { ...photoEvent, design: { photo_placement: "behind" } }, replyCta: "RSVP" },
  render: (args) => (
    <InvitationBackdrop event={args.event} className="min-h-screen px-4 py-8">
      <EventInvitation {...args} reply={photoReply} />
    </InvitationBackdrop>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The date is with the name on the photo, as well as in the details.
    await expect(canvas.getAllByText(/March 14, 2026/).length).toBeGreaterThan(1);
    await expect(canvas.getByRole("heading", { level: 1, name: "Max Turns 30" })).toBeVisible();
  },
};

/** The same on a phone: the words on top of the photo, then the sections. */
export const PhotoBehindPhone: Story = {
  ...PhotoBehind,
  globals: { viewport: { value: "mobile1" } },
  parameters: { layout: "fullscreen", chromatic: { modes: PHONE_MODES } },
};

/** In dark mode, the photo's wash is darker and the sections take the dark fill. */
export const PhotoBehindDark: Story = {
  ...PhotoBehind,
  parameters: { layout: "fullscreen", theme: "dark", storyScreenshot: { skip: true } },
};

/**
 * The photo in a frame: the designed cover stays, with its color, pattern
 * and shape, and the photo sits in a circle in place of the icon.
 */
export const PhotoInFrame: Story = {
  args: {
    event: {
      ...photoEvent,
      theme_color: "#f9eb80",
      header_pattern: "confetti",
      title_font: "playful",
      design: { photo_placement: "frame", shape: "arch", frame: "line" },
    },
    replyCta: "RSVP",
  },
  render: (args) => <EventInvitation {...args} reply={photoReply} />,
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("img", { name: "Max Turns 30 photo" })).toBeVisible();
  },
};

/** The photo in a frame in dark mode. */
export const PhotoInFrameDark: Story = {
  ...PhotoInFrame,
  parameters: { theme: "dark", storyScreenshot: { skip: true } },
};

/** The host turned off the countdown. */
export const NoCountdown: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    event: { ...sampleEvent, image_url: null, event_type: "birthday", title: "Max Turns 30", design: { countdown: false } },
  },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByText(/to go$/)).toBeNull();
  },
};

/** A script font and flowers, for a bridal shower. */
export const ScriptFontAndFlowers: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    event: {
      ...sampleEvent,
      image_url: null,
      event_type: "bridal_shower",
      title: "Olivia's Bridal Shower",
      theme_color: "#a0e4d4",
      header_pattern: "flowers",
      title_font: "script",
    },
  },
};

/**
 * The newer looks: the Picnic style on a potluck, with gingham, a handwritten
 * font, a dashed frame and a cream background.
 */
export const PicnicLook: Story = {
  parameters: { layout: "fullscreen" },
  args: {
    event: {
      ...sampleEvent,
      image_url: null,
      event_type: "potluck",
      title: "Friendsgiving Potluck",
      hosted_by: "Sam & Priya",
      message: "Bring a dish to share. We'll have the turkey and the pie.",
      theme_color: "#ff9f8a",
      header_pattern: "gingham",
      title_font: "handwritten",
      design: { backdrop: "cream", frame: "dashed", body_font: "handwritten" },
    },
  },
  render: (args) => (
    <InvitationBackdrop event={args.event} className="min-h-screen px-4 py-8">
      <EventInvitation {...args} />
    </InvitationBackdrop>
  ),
};

/** The Poster font, the Games pattern and a dotted frame on a square band. */
export const PosterFontAndGames: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    event: {
      ...sampleEvent,
      image_url: null,
      event_type: "gathering",
      title: "Game Night",
      theme_color: "#a0e4d4",
      header_pattern: "games",
      title_font: "poster",
      design: { shape: "square", frame: "dotted" },
    },
  },
};

const sceneEvent = {
  ...sampleEvent,
  image_url: null,
  theme_color: "#d9c8f0",
  header_pattern: "dreams",
  title_font: "script",
  title: "A Shower for Baby Kim",
  hosted_by: "Hannah & Joon",
  message: "Lunch, cake and guessing how big the baby is.",
  design: { scene: "painted-moon", cover: "none" } as Record<string, unknown>,
};

const sceneReply = (
  <RsvpForm
    slug={sampleEvent.slug}
    guest={null}
    token={null}
    openRsvp
    maxPartySize={2}
    passed={false}
    submitAction={fn(async () => ({ error: null }))}
  />
);

/**
 * A scene behind it all with no card: the name sits straight on the picture,
 * in one column. The picture stays put while the page scrolls.
 */
export const Scene: Story = {
  parameters: { layout: "fullscreen" },
  args: { event: sceneEvent, replyCta: "RSVP" },
  render: (args) => (
    <InvitationBackdrop event={args.event} className="px-4 py-8">
      <EventInvitation {...args} reply={sceneReply} />
    </InvitationBackdrop>
  ),
};

/** A phone gets its own, taller picture. */
export const ScenePhone: Story = {
  ...Scene,
  args: {
    ...Scene.args,
    event: { ...sceneEvent, title_font: "classic", design: { scene: "paper-woodland", cover: "none" } },
  },
  globals: { viewport: { value: "mobile1" } },
  parameters: { layout: "fullscreen", chromatic: { modes: PHONE_MODES } },
};

/** In dark mode the picture is dimmed and the words are white. */
export const SceneDark: Story = {
  ...Scene,
  args: {
    ...Scene.args,
    event: { ...sceneEvent, title_font: "playful", design: { scene: "print-elephants", cover: "none" } },
  },
  parameters: { layout: "fullscreen", theme: "dark" },
};

/** With the card turned on, the scene shows around it. Snow lies on the card. */
export const SceneWithCard: Story = {
  ...Scene,
  args: {
    ...Scene.args,
    event: {
      ...sceneEvent,
      event_type: "holiday_party",
      title: "Winter Open House",
      theme_color: "#c3e3e8",
      header_pattern: "snowflakes",
      title_font: "classic",
      design: { scene: "painted-winter", cover_motion: "snow" },
    },
  },
};

/** No card and no scene: the name straight on the plain background. */
export const NoCard: Story = {
  ...Scene,
  args: { ...Scene.args, event: { ...sceneEvent, design: { backdrop: "lavender", cover: "none" } } },
};

/** A photo on top with a scene behind it: the name under the photo takes the scene's ink. */
export const PhotoOnTopOfScene: Story = {
  ...Scene,
  args: { ...Scene.args, event: { ...sceneEvent, image_url: sampleEvent.image_url, design: { scene: "painted-evening" } } },
  parameters: { layout: "fullscreen", storyScreenshot: { skip: true } },
};

/** The envelope opens and the card slides out, once. Play it again from the toolbar's reload button. */
export const EnvelopeOpening: Story = {
  ...Scene,
  args: {
    ...Scene.args,
    event: {
      ...sceneEvent,
      title: "Dinner in the Garden",
      theme_color: "#e6dccf",
      header_pattern: "plain",
      title_font: "elegant",
      design: { scene: "painted-evening", shape: "arch", frame: "double", body_font: "elegant", opening: "envelope", cover_motion: "foil" },
    },
  },
  parameters: { layout: "fullscreen", storyScreenshot: { skip: true } },
};

/** Going plays the host's reply effect: here, the scene's own petals come down. */
export const ReplyEffect: Story = {
  ...Scene,
  args: {
    ...Scene.args,
    event: { ...sceneEvent, design: { scene: "painted-garden", cover: "none", reply_effect: "scene" } },
  },
  parameters: { layout: "fullscreen", storyScreenshot: { skip: true } },
};

/** The host cancelled the event: the page stays up, says so with their note, and takes no RSVPs. */
export const Cancelled: Story = {
  args: {
    event: {
      ...sampleEvent,
      image_url: null,
      cancelled_at: "2026-03-10T00:00:00Z",
      cancel_note: "So sorry, the baby came early! We'll celebrate with a sip and see once everyone's settled.",
    },
  },
  render: (args) => (
    <EventInvitation
      {...args}
      reply={
        <RsvpForm
          slug={sampleEvent.slug}
          guest={null}
          token={null}
          openRsvp
          maxPartySize={2}
          passed={false}
          closed="cancelled"
          submitAction={submitAction}
        />
      }
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { name: "This event is cancelled" })).toBeVisible();
    await expect(canvas.queryByRole("group", { name: "Your answer" })).toBeNull();
  },
};

/** An event online only: the link to join shows with the details, and the event is full. */
export const OnlineAndFull: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    event: {
      ...sampleEvent,
      image_url: null,
      location_name: null,
      location_address: null,
      video_url: "https://zoom.us/j/123456789",
    },
    replyCta: "RSVP",
  },
  render: (args) => (
    <EventInvitation
      {...args}
      reply={
        <RsvpForm
          slug={sampleEvent.slug}
          guest={null}
          token={null}
          openRsvp
          maxPartySize={2}
          passed={false}
          spotsLeft={0}
          submitAction={submitAction}
        />
      }
    />
  ),
};
