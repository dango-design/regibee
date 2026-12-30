import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { EventGuestManager } from "./event-guest-manager";
import { guestForHost, type EventGuest } from "@/lib/events";
import { COMPACT_GUESTS_KEY } from "@/lib/guest-density";
import type { EventSendSummary } from "@/lib/event-sends";
import {
  sampleEvent,
  sampleExchangeEvent,
  sampleExchangeGuests,
  sampleGuests,
  sampleJoinRequests,
  samplePotluckSheet,
  sampleSendSetup,
  sampleSends,
} from "@/lib/event-sample-data";
import { claimsByGuest, describeClaim } from "@/lib/signups";
import { PHONE_MODES } from "@/stories/viewports";
import { storyHeldActions } from "@/stories/held-actions";
import { defaultQuestions, newQuestion } from "@/lib/rsvp-questions";
import { leadsTo } from "@/stories/flows/flow-edges";
import { typeInto } from "@/stories/type-into";
import { waitForAnimations } from "@/stories/settle";
import { emailPreviewHtml } from "@/stories/email-preview-html";

const ok = fn(async () => ({ error: null }));

// Replaces a text field's value by typing, with typeInto, so it also works
// when the preview frame doesn't have focus (see src/stories/type-into.ts).
const fill = (field: HTMLElement, value: string) => typeInto(field, value, { replace: true });

// Opens a guest's details from their row, once the dialog has faded in.
const openGuest = async (canvas: ReturnType<typeof within>, name: string) => {
  await userEvent.click(canvas.getByRole("button", { name: `See ${name}` }));
  const dialog = await screen.findByRole("dialog");
  await waitForAnimations();
  return within(dialog);
};

// Opens a guest's details, then Edit (or "Edit Frex" on a family's row).
const openEdit = async (canvas: ReturnType<typeof within>, name: string, button = "Edit") => {
  const dialog = await openGuest(canvas, name);
  await userEvent.click(dialog.getByRole("button", { name: button }));
  return dialog;
};

// With guests on the list, Add guests starts closed below it.
const openAdd = (canvas: ReturnType<typeof within>) =>
  userEvent.click(canvas.getByRole("button", { name: "Add guests" }));

// Guest tags only the host sees (src/lib/guest-tags.ts).
const sampleTags = [
  { id: "tag-family", name: "Family" },
  { id: "tag-work", name: "Work" },
  { id: "tag-kids", name: "Kids table" },
];
const TAGGED: Record<string, string[]> = {
  g1: ["tag-family", "tag-kids"],
  g2: ["tag-family"],
  g3: ["tag-family"],
  g4: ["tag-work"],
  g6: ["tag-work"],
};
// Types in a tag field the way CategoryField's stories do: click, wait a
// frame for the field to take focus, then type.
const typeTag = async (field: HTMLElement, text: string) => {
  await userEvent.click(field);
  await new Promise((resolve) => requestAnimationFrame(resolve));
  await typeInto(field, text, { skipClick: true });
};
const taggedGuests = sampleGuests.map((g) => ({ ...g, tag_ids: TAGGED[g.id] ?? [] }));

const copySources = [
  { id: "event-2", title: "Remi's first birthday", guestCount: 14 },
  { id: "event-3", title: "Book club", guestCount: 6 },
];

const meta: Meta<typeof EventGuestManager> = {
  title: "Components/EventGuestManager",
  component: EventGuestManager,
  parameters: { layout: "padded" },
  args: {
    eventId: sampleEvent.id,
    eventSlug: sampleEvent.slug,
    // No dates, so whether guests are due a nudge doesn't change with the day.
    event: { ...sampleEvent, event_date: null, rsvp_by: null },
    guests: sampleGuests,
    maxPartySize: 2,
    replyToEmail: "linda@example.com",
    origin: "https://regibee.com",
    actions: {
      addGuests: fn(async () => ({ error: null, added: 1, alreadyListed: 0 })),
      sendInvites: fn(async () => ({ error: null, sent: 1 })),
      sendReminders: fn(async () => ({ error: null, sent: 1 })),
      setRsvp: ok,
      updateGuest: ok,
      addToFamily: fn(async () => ({ error: null, added: 1 })),
      leaveFamily: ok,
      updateFamily: ok,
      moveGuest: ok,
      removeGuest: ok,
      copyGuests: fn(async () => ({ error: null, added: 3, alreadyListed: 1 })),
      inviteGroup: fn(async () => ({ error: null, added: 4, alreadyListed: 2 })),
      inviteFollowed: fn(async () => ({ error: null, added: 2, alreadyListed: 0 })),
      saveAsGroup: fn(async () => ({ error: null, groupId: "group-1" })),
      addToGroup: fn(async () => ({ error: null, groupId: "group-1", added: 2, alreadyListed: 0 })),
      tagGuests: fn(async (_eventId: string, _ids: string[], name: string) => ({ error: null, tag: { id: "tag-new", name } })),
      untagGuests: ok,
      renameTag: ok,
      deleteTag: ok,
    },
    eventTitle: sampleEvent.title,
  },
  decorators: [
    (Story) => (
      // About as wide as the Guests tab on a laptop, so the table has room.
      <div className="max-w-6xl">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof EventGuestManager>;

/** With guests on the list, Add guests is closed, below it. */
export const WithGuests: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "Add guests" })).toHaveAttribute("aria-expanded", "false");
    await expect(canvas.queryByRole("textbox", { name: "Name" })).not.toBeInTheDocument();
  },
};

/**
 * Before anyone's added, Add guests is open above the list, with every way
 * to add people, copying another event's guests included.
 */
export const NoGuests: Story = {
  parameters: leadsTo(
    { to: "components-eventguestmanager--adding-several-guests", via: "Add another guest" },
  ),
  args: { guests: [], copySources },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("textbox", { name: "Name" })).toBeInTheDocument();
    await expect(canvas.getByText("Copy guests from another event…")).toBeInTheDocument();
  },
};

/**
 * Opening Add guests on a list that has guests puts the cursor in the name.
 * Copying another event's guests is a link, since it's mostly for new events.
 */
export const AddingMoreGuests: Story = {
  args: { copySources },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await openAdd(canvas);
    await expect(canvas.getByRole("textbox", { name: "Name" })).toHaveFocus();
    await userEvent.click(canvas.getByRole("button", { name: "Copy guests from another event" }));
    await expect(canvas.getByText("Copy guests from another event…")).toBeInTheDocument();
    await expect(args.actions?.copyGuests).not.toHaveBeenCalled();
  },
};

/**
 * The Emails view: a column for each email the host sent or scheduled, and how
 * it went for each guest (src/lib/guest-table.ts).
 */
export const EmailsView: Story = {
  args: { sendSetup: sampleSendSetup, sends: sampleSends },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole("radio", { name: "Emails" }));
    await expect(await canvas.findByRole("columnheader", { name: /Save the date/ })).toBeInTheDocument();
  },
};

/** Sorting by RSVP puts the guests going first. */
export const SortedByRsvp: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole("button", { name: "RSVP" }));
    await expect(canvas.getByRole("columnheader", { name: /RSVP/ })).toHaveAttribute("aria-sort", "ascending");
  },
};

/** Searching finds a guest by name or email. */
export const Searching: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await typeInto(await canvas.findByRole("searchbox", { name: "Search guests" }), "nessa");
    // In the list: Activity below it names guests too.
    const list = within(canvas.getByRole("table"));
    await expect(list.getByText("Nessa Thropp")).toBeInTheDocument();
    await expect(list.queryByText("Glinda Upland")).not.toBeInTheDocument();
  },
};

/** Send invitations opens the composer with the guests not sent anything yet (src/lib/event-sends.ts). */
export const SendInvitationsOpensComposer: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { sendSetup: sampleSendSetup, sends: sampleSends },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Send invitations" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    await waitFor(() => expect(dialog.getByRole("button", { name: "Send invitation to 1 guest" })).toBeVisible());
  },
};

/** Select picks any guests, and Email opens the composer for them. */
export const EmailSelectedGuests: Story = {
  args: { sendSetup: sampleSendSetup, sends: sampleSends },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Select" }));
    await userEvent.click(canvas.getByRole("checkbox", { name: "Select Fiyero Tigelaar" }));
    await userEvent.click(canvas.getByRole("checkbox", { name: "Select Madame Morrible" }));
    await expect(canvas.getByRole("button", { name: "Email 2" })).toBeEnabled();
  },
};

/** Without the composer, as in the demo, Send invitations asks first, and says where replies go. */
export const ConfirmingSend: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Send invitations" }));
    await expect(canvas.getByText("Email the invitation to 1 guest now?")).toBeVisible();
    await expect(canvas.getByText(/Replies go to linda@example.com/)).toBeVisible();
  },
};

/**
 * Two guests not invited yet have phone numbers, so "Text 2" walks through
 * them: each step opens Messages with the guest's own link, and the host says
 * whether they sent it.
 */
export const TextingInvitations: Story = {
  args: {
    guests: sampleGuests.map((g) =>
      g.id === "g6" ? { ...g, phone: "4155550134" } : g.id === "g7" ? { ...g, phone: "+14155550199" } : g,
    ),
    hostedBy: "Aunt Linda",
    actions: { ...meta.args?.actions, markTexted: ok },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Text 2" }));
    const dialog = within(await screen.findByRole("dialog"));
    await expect(dialog.getByText("Madame Morrible")).toBeInTheDocument();
    await expect(dialog.getByRole("link", { name: "Open Messages" })).toHaveAttribute(
      "href",
      expect.stringContaining("sms:4155550134"),
    );
  },
};

/** After Messages opened: the guest counts as invited only once the host says it went. */
export const TextingInvitationsSent: Story = {
  ...TextingInvitations,
  parameters: { storyScreenshot: { skip: true } },
  play: async (context) => {
    await TextingInvitations.play?.(context);
    const dialog = within(await screen.findByRole("dialog"));
    const open = dialog.getByRole("link", { name: "Open Messages" });
    // The sms: link would leave the page, so only its click handler runs.
    open.addEventListener("click", (e) => e.preventDefault(), { once: true });
    await userEvent.click(open);
    await expect(dialog.getByText("Did you send it to Madame Morrible?")).toBeInTheDocument();
    await userEvent.click(dialog.getByRole("button", { name: "Sent" }));
    await expect(ok).toHaveBeenCalledWith(sampleEvent.id, "g6");
    await expect(dialog.getByText("Doctor Dillamond")).toBeInTheDocument();
  },
};

// Glinda said she was going, and the host changed it the next week.
const hostChanged = sampleGuests.map((g) =>
  g.id === "g1"
    ? {
        ...g,
        rsvp_status: "no" as const,
        party_size: 0,
        responded_at: "2026-02-12T17:00:00Z",
        rsvp_changes: [{ at: "2026-02-12T17:00:00Z", from: "yes", fromAt: g.responded_at, to: "no", you: true, by: "Remi" }],
      }
    : g,
);

/**
 * Clicking a guest shows their details to read: their answer, gifts and
 * timeline, with their link to copy. Changing anything waits behind Edit.
 */
export const GuestDetails: Story = {
  args: {
    guests: sampleGuests.map((g) =>
      g.id === "g1"
        ? { ...g, gifts: [{ id: "p1", title: "Stroller rain cover", kind: "item" as const, quantity: 1, amount: null, reserved: true, at: "2026-02-09T21:05:00Z" }] }
        : g,
    ),
    guestGifts: { hidden: false, hiddenUntil: null, complete: true },
  },
  play: async ({ canvasElement }) => {
    const dialog = await openGuest(within(canvasElement), "Glinda Upland");
    await expect(dialog.getByRole("heading", { name: "Glinda Upland" })).toBeInTheDocument();
    await expect(dialog.getByRole("button", { name: "Copy link" })).toBeInTheDocument();
    await expect(within(dialog.getByRole("region", { name: "Gifts" })).getByText("Stroller rain cover")).toBeInTheDocument();
    await expect(dialog.queryByRole("textbox", { name: "Name" })).not.toBeInTheDocument();
    await expect(dialog.queryByRole("radiogroup", { name: "RSVP" })).not.toBeInTheDocument();
  },
};

/**
 * A host set this RSVP, so the details say so, with the guest's own reply under
 * it. The timeline is newest first. Each email on the timeline opens as they got it.
 */
export const GuestDetailsChangedByHost: Story = {
  args: {
    guests: hostChanged,
    sentEmails: {
      sends: sampleSends,
      messages: [],
      context: {
        event: sampleEvent,
        guests: hostChanged,
        setup: sampleSendSetup,
        details: sampleSendSetup.details,
        hostName: sampleSendSetup.hostName,
        tags: [],
        signedUp: new Set(),
        guestsOnly: false,
      },
    },
  },
  play: async ({ canvasElement }) => {
    const dialog = await openGuest(within(canvasElement), "Glinda Upland");
    const rsvp = dialog.getByRole("region", { name: "RSVP" });
    await expect(within(rsvp).getByText(/^Changed by you/)).toBeInTheDocument();
    await expect(rsvp).toHaveTextContent(/Glinda replied Going/);
    await expect(within(rsvp).queryByRole("button")).not.toBeInTheDocument();
    const timeline = within(dialog.getByRole("region", { name: "Timeline" }));
    await expect(timeline.getAllByRole("listitem")[0]).toHaveTextContent("You changed RSVP to Can't go");
    await expect(timeline.getByText("Glinda replied Going")).toBeInTheDocument();
    await expect(timeline.getByRole("button", { name: /Invitation sent/ })).toBeInTheDocument();
  },
};

/** An email on the timeline opens over the details, for that guest alone. */
export const GuestDetailsOpenEmail: Story = {
  ...GuestDetailsChangedByHost,
  parameters: { storyScreenshot: { skip: true } },
  play: async ({ canvasElement }) => {
    const dialog = await openGuest(within(canvasElement), "Glinda Upland");
    await userEvent.click(dialog.getByRole("button", { name: /Invitation sent/ }));
    const recipients = within(await screen.findByRole("list", { name: "Recipients" }));
    await expect(recipients.getAllByRole("listitem")).toHaveLength(1);
    await expect(recipients.getByText("Glinda Upland")).toBeInTheDocument();
  },
};

/** A guest with nothing in their name says so, when the host sees every list. */
export const GuestDetailsNoGifts: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { guestGifts: { hidden: false, hiddenUntil: null, complete: true } },
  play: async ({ canvasElement }) => {
    const dialog = await openGuest(within(canvasElement), "Glinda Upland");
    await expect(dialog.getByText("None in their name yet")).toBeInTheDocument();
  },
};

/**
 * When the host's own list hides gifts from them, every guest says the same
 * thing, so it gives nothing away about who gave.
 */
export const GiftsHiddenFromHost: Story = {
  args: { guestGifts: { hidden: true, hiddenUntil: "2026-03-15", complete: false } },
  play: async ({ canvasElement }) => {
    const dialog = await openGuest(within(canvasElement), "Glinda Upland");
    await expect(dialog.getByText("Gifts are hidden until Mar 15.")).toBeInTheDocument();
    await expect(dialog.queryByText("None in their name yet")).not.toBeInTheDocument();
  },
};

/** Edit opens the guest's form. Their RSVP stays as it is until the host opens its row. */
export const EditingGuest: Story = {
  play: async ({ canvasElement }) => {
    const dialog = await openEdit(within(canvasElement), "Glinda Upland");
    await expect(dialog.getByRole("heading", { name: "Edit Glinda Upland" })).toBeInTheDocument();
    await expect(dialog.getByRole("textbox", { name: "Name" })).toHaveValue("Glinda Upland");
    await expect(dialog.queryByRole("radiogroup", { name: "RSVP" })).not.toBeInTheDocument();
  },
};

/** The RSVP's row shows the answers, and says the guest isn't emailed. Save sends it. */
export const ChangingAnRsvp: Story = {
  args: { actions: { setRsvp: fn(async () => ({ error: null })) } },
  play: async ({ canvasElement, args }) => {
    const dialog = await openEdit(within(canvasElement), "Glinda Upland");
    await userEvent.click(dialog.getByRole("button", { name: /^RSVP/ }));
    await userEvent.click(dialog.getByRole("radio", { name: "Maybe" }));
    await expect(dialog.getByText("Replaces Glinda’s own answer. They aren’t emailed.")).toBeInTheDocument();
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));
    await expect(args.actions?.setRsvp).toHaveBeenCalledWith(sampleEvent.id, "g1", "maybe");
    // Back to the details.
    await waitFor(() => expect(dialog.getByRole("button", { name: "Copy link" })).toBeInTheDocument());
  },
};

/**
 * A guest's details list the host's other events the same person was invited
 * to, with their answers. Three show, with "Show all" for the rest. A guest with no
 * history has no such section.
 */
export const GuestHistory: Story = {
  args: {
    guests: sampleGuests.map((g) =>
      g.id === "g1"
        ? {
            ...g,
            other_events: [
              { eventId: "h1", title: "New Year's Eve", eventDate: "2026-12-31", answer: "No reply" },
              { eventId: "h2", title: "Housewarming", eventDate: "2026-03-07", answer: "Couldn't go" },
              { eventId: "h3", title: "Thanksgiving with the whole family and a few of the neighbors", eventDate: "2025-11-27", answer: "Went" },
              { eventId: "h4", title: "Game night", eventDate: "2025-06-14", answer: "Said maybe" },
            ],
          }
        : g,
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const without = await openGuest(canvas, "Elphaba Thropp");
    await expect(without.queryByRole("region", { name: "Your other events" })).not.toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await openGuest(canvas, "Glinda Upland");
    const history = within(await screen.findByRole("region", { name: "Your other events" }));
    await expect(history.getAllByRole("listitem")).toHaveLength(3);
    await expect(history.getByText("Mar 2026 · Couldn't go")).toBeInTheDocument();
    await userEvent.click(history.getByRole("button", { name: "Show all 4" }));
    await expect(history.getAllByRole("listitem")).toHaveLength(4);
    // Focus stays on the button, not on a field further up.
    await expect(history.getByRole("button", { name: "Show fewer" })).toHaveFocus();
  },
};

/**
 * On a phone, "Guest list" keeps its line: Select is the one button beside
 * it, and Save as a group and Download CSV are in the "…" menu.
 */
export const Phone: Story = {
  parameters: { chromatic: { modes: PHONE_MODES } },
  globals: { viewport: { value: "mobile1" } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "More guest list actions" })).toBeInTheDocument();
    await expect(canvas.queryByRole("button", { name: "Save as a group" })).not.toBeInTheDocument();
  },
};

/**
 * A guest's form on a phone: the RSVP's row opens as a row of choices,
 * with Max people per RSVP under it, then their tags and how they were invited.
 */
export const EditingGuestOnPhone: Story = {
  parameters: { chromatic: { modes: PHONE_MODES } },
  globals: { viewport: { value: "mobile1" } },
  play: async ({ canvasElement }) => {
    const dialog = await openEdit(within(canvasElement), "Glinda Upland");
    await userEvent.click(dialog.getByRole("button", { name: /^RSVP/ }));
    const rsvp = dialog.getByRole("radiogroup", { name: "RSVP" });
    await expect(within(rsvp).getAllByRole("radio").map((r) => r.textContent)).toEqual(["Going", "Maybe", "Can't go", "No reply"]);
    await expect(dialog.getByRole("button", { name: /Max people per RSVP/ })).toBeInTheDocument();
  },
};

/**
 * The Edit form shows a phone number as the guest list does, without its +1.
 * Changing only the name saves the number as it was, +1 included.
 */
export const EditingGuestWithPhone: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    guests: sampleGuests.map((g) => (g.id === "g1" ? { ...g, phone: "+14155550134" } : g)),
    actions: { updateGuest: fn(async () => ({ error: null })) },
  },
  play: async ({ canvasElement, args }) => {
    const dialog = await openEdit(within(canvasElement), "Glinda Upland");
    await expect(dialog.getByRole("textbox", { name: /^Phone/ })).toHaveValue("(415) 555-0134");
    await expect(dialog.getByRole("button", { name: "Save" })).toBeDisabled();
    await userEvent.type(dialog.getByRole("textbox", { name: "Name" }), " Jr");
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(args.actions?.updateGuest).toHaveBeenCalledWith(
        expect.anything(),
        "g1",
        expect.objectContaining({ name: "Glinda Upland Jr", phone: "+14155550134" }),
      ),
    );
  },
};

/**
 * A host can let one guest RSVP for more or fewer people than the event's
 * limit: 1 to 9 people, or no limit. Elphaba's row says 4 people per RSVP,
 * and the host takes Glinda's limit off.
 */
export const GuestPartyLimit: Story = {
  args: {
    guests: sampleGuests.map((g) => (g.id === "g2" ? { ...g, max_party_size: 4 } : g)),
    actions: { updateGuest: fn(async () => ({ error: null })) },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/4 people per RSVP/)).toBeInTheDocument();
    const dialog = await openEdit(canvas, "Glinda Upland");
    await userEvent.click(dialog.getByRole("button", { name: /Max people per RSVP/ }));
    const list = within(document.body);
    // The list fades in, so an option is in the page a moment before it's visible.
    await waitFor(() => expect(list.getByRole("option", { name: "No limit" })).toBeVisible());
    await expect(list.getByRole("option", { name: "9 people" })).toBeInTheDocument();
    await expect(list.queryByRole("option", { name: "10 people" })).not.toBeInTheDocument();
    await userEvent.click(list.getByRole("option", { name: "No limit" }));
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));
    // No limit saves the most one RSVP can count.
    await expect(args.actions?.updateGuest).toHaveBeenCalledWith(
      sampleEvent.id,
      "g1",
      expect.objectContaining({ maxPartySize: 20 }),
    );
  },
};

/**
 * The holiday party: it asks how many children are coming and has a gift
 * exchange, so the list shows kids and who's in the exchange. The host can
 * also copy guests from their other events.
 */
export const KidsAndGiftExchange: Story = {
  parameters: leadsTo(
    { to: "components-rsvpform--party-with-exchange", via: "A guest opens their invitation", kind: "email" },
  ),
  args: {
    eventId: sampleExchangeEvent.id,
    eventSlug: sampleExchangeEvent.slug,
    // As the host's page gets them: wishlists hidden, who drew whom left out.
    guests: sampleExchangeGuests.map(guestForHost),
    maxPartySize: sampleExchangeEvent.max_party_size,
    askKids: true,
    hasExchange: true,
    copySources: [
      { id: sampleEvent.id, title: sampleEvent.title, guestCount: sampleGuests.length },
      { id: "00000000-0000-4000-8000-000000000005", title: "Max Turns 30", guestCount: 1 },
    ],
    groups: [
      { id: "group-1", name: "The Chens", memberCount: 6 },
      { id: "group-2", name: "Book club", memberCount: 1 },
    ],
  },
};

/** "Save as a group" names a group made of everyone on the list. */
export const SavingAsGroup: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // It's in the "…" menu beside Select.
    await userEvent.click(canvas.getByRole("button", { name: "More guest list actions" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Save as a group" }));
    const dialog = within(await screen.findByRole("dialog"));
    // In the document, not "visible": the dialog fades in, and Chromatic
    // snapshots the end of the fade.
    await expect(dialog.getByRole("textbox", { name: "Group name" })).toHaveValue(sampleEvent.title);
  },
};

/** A potluck: each guest's row says what they signed up to bring. */
export const WithSignups: Story = {
  args: {
    signups: Object.fromEntries(
      [...claimsByGuest(samplePotluckSheet)].map(([id, claims]) => [id, claims.map(describeClaim)]),
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Side (Mac and cheese)")).toBeVisible();
  },
};

// A wedding's questions, with a short answer of the host's own, and answers
// from three people going and one maybe. Glinda and Galinda are a family:
// each answers for themselves, and share the answer to the question asked once.
const weddingQuestions = [
  ...defaultQuestions(["plus_ones", "meal", "diet"]),
  { ...newQuestion("text", "song"), label: "Song request" },
];
const answeredGuests = sampleGuests.flatMap((g) =>
  g.id === "g1"
    ? [
        { ...g, party_size: 1, household_id: "fam-upland", answers: { meal: ["Chicken"], diet: [[]], song: "Dancing Queen" } },
        {
          ...g,
          id: "g1b",
          token: "token-g1b",
          name: "Galinda",
          email: null,
          party_size: 1,
          household_id: "fam-upland",
          added_by_guest: true,
          rsvp_note: null,
          answers: { meal: ["Vegetarian"], diet: [["No shellfish"]], song: "Dancing Queen" },
        },
      ]
    : g.id === "g2"
      ? [{ ...g, answers: { meal: ["Fish"], song: "September" } }]
      : g.id === "g5"
        ? [{ ...g, answers: { meal: ["Fish"], diet: [["Gluten-free"]], song: "dancing queen" } }]
        : [g],
);

/**
 * Responses, by question: how many of the guests going gave each answer.
 * Clicking an answer lists who gave it.
 */
export const WithAnswers: Story = {
  args: { maxPartySize: 2, questions: weddingQuestions, guests: answeredGuests },
  play: async ({ canvasElement }) => {
    const responses = within(within(canvasElement).getByRole("region", { name: "Responses" }));
    await expect(responses.getByText("3 of 3 people answered")).toBeVisible();
    // Meal choice comes first. Dietary needs has a Vegetarian choice too.
    await userEvent.click(responses.getAllByRole("button", { name: /^Vegetarian/ })[0]);
    await expect(responses.getByRole("button", { name: "Galinda" })).toBeVisible();
  },
};

/** Responses, by guest: each guest's answers side by side, with the maybes counted too. */
export const AnswersByGuest: Story = {
  args: { maxPartySize: 2, questions: weddingQuestions, guests: answeredGuests },
  play: async ({ canvasElement }) => {
    const responses = within(within(canvasElement).getByRole("region", { name: "Responses" }));
    await userEvent.click(responses.getByRole("radio", { name: "By guest" }));
    await userEvent.click(responses.getByRole("button", { name: /Whose answers$/ }));
    await userEvent.click(await screen.findByRole("option", { name: "Going and maybe" }));
    await expect(responses.getByRole("rowheader", { name: /Elphaba Thropp/ })).toBeVisible();
    await expect(responses.getByRole("cell", { name: "September" })).toBeVisible();
  },
};

/** People the host follows, as the event page gets them (loadEventPage). */
const followedPeople = [
  { publicId: "dorothy1a2b", name: "Dorothy Gale", mutual: true, onList: false },
  { publicId: "glinda3c4d5", name: "Glinda Upland", mutual: true, onList: true },
  { publicId: "oz6e7f8g9h2", name: "Oz Diggs", mutual: false, onList: false },
];

/**
 * "Invite people you follow" picks people without typing their emails. Each
 * row says whether the host will see the email: only when they follow each
 * other.
 */
export const InvitingPeopleYouFollow: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { followedPeople },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await openAdd(canvas);
    await userEvent.click(canvas.getByRole("button", { name: "Invite people you follow" }));
    const dialog = within(await screen.findByRole("dialog"));
    await expect(dialog.getByText("Their email stays private")).toBeInTheDocument();
    await expect(dialog.getByText("Already on the guest list")).toBeInTheDocument();
    await userEvent.click(dialog.getByText("Oz Diggs", { exact: true }));
    await expect(dialog.getByRole("button", { name: "Add 1 guest" })).toBeEnabled();
  },
};

/**
 * Guests invited from a follow. Oz doesn't follow the host back, so his email
 * shows as private, and invitations still reach it. Dorothy does, so hers
 * shows. Neither email can be changed from here.
 */
export const PrivateEmail: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    followedPeople,
    guests: [
      ...sampleGuests,
      {
        ...sampleGuests[0],
        id: "guest-oz",
        name: "Oz Diggs",
        email: null,
        email_hidden: true,
        from_account: true,
        token: "token-oz",
        rsvp_status: "pending",
        invited_at: null,
        responded_at: null,
        rsvp_note: null,
      },
      {
        ...sampleGuests[0],
        id: "guest-dorothy",
        name: "Dorothy Gale",
        email: "dorothy@example.com",
        from_account: true,
        token: "token-dorothy",
        rsvp_status: "pending",
        invited_at: null,
        responded_at: null,
        rsvp_note: null,
      },
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/Email private/)).toBeVisible();
    const dialog = await openGuest(canvas, "Oz Diggs");
    await expect(dialog.getByText("Private email")).toBeInTheDocument();
    await expect(dialog.getByRole("button", { name: "Send invitation" })).toBeInTheDocument();
    await userEvent.click(dialog.getByRole("button", { name: "Edit" }));
    await expect(dialog.getByText(/Invitations still reach it/)).toBeInTheDocument();
  },
};

/**
 * "Add another guest" adds a row and puts the cursor in it, so a host can add
 * several guests at once without pasting a list. Rows left blank are skipped,
 * and the form goes back to one row once they're added.
 */
export const AddingSeveralGuests: Story = {
  parameters: leadsTo(
    { to: "components-eventsendcomposer--default", via: "Send invitations" },
  ),
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await openAdd(canvas);
    await fill(canvas.getByRole("textbox", { name: "Name" }), "Fiyero Tigelaar");
    await userEvent.click(canvas.getByRole("button", { name: "Add another guest" }));
    await expect(canvas.getByRole("textbox", { name: "Guest 2 name" })).toHaveFocus();
    await fill(canvas.getByRole("textbox", { name: "Guest 2 name" }), "Boq Woodsman");
    await fill(canvas.getByRole("textbox", { name: "Guest 2 email" }), "Boq@Example.com");
    await fill(canvas.getByRole("textbox", { name: "Guest 2 phone" }), "(415) 555-0134");
    await userEvent.click(canvas.getByRole("button", { name: "Add another guest" }));
    await userEvent.click(canvas.getByRole("button", { name: "Add 2 guests" }));
    await expect(args.actions?.addGuests).toHaveBeenCalledWith(sampleEvent.id, [
      { name: "Fiyero Tigelaar", email: null },
      { name: "Boq Woodsman", email: "boq@example.com", phone: "4155550134" },
    ]);
    await expect(canvas.queryByRole("textbox", { name: "Guest 2 name" })).not.toBeInTheDocument();
    await expect(canvas.getByRole("textbox", { name: "Name" })).toHaveValue("");
  },
};

/** A row with an email but no name: nothing is added, and that row's name is marked. */
export const FixingAGuestRow: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { actions: { addGuests: fn(async () => ({ error: null, added: 2, alreadyListed: 0 })) } },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await openAdd(canvas);
    await fill(canvas.getByRole("textbox", { name: "Name" }), "Fiyero Tigelaar");
    await fill(canvas.getByRole("textbox", { name: "Email (optional)" }), "fiyero@example.com");
    await userEvent.click(canvas.getByRole("button", { name: "Add another guest" }));
    await fill(canvas.getByRole("textbox", { name: "Guest 2 email" }), "boq@example.com");
    await userEvent.click(canvas.getByRole("button", { name: "Add 2 guests" }));
    await expect(canvas.getByRole("alert")).toHaveTextContent("Add a name for each guest.");
    await expect(canvas.getByRole("textbox", { name: "Guest 2 name" })).toHaveAttribute("aria-invalid", "true");
    await expect(args.actions?.addGuests).not.toHaveBeenCalled();
  },
};

/**
 * A guest with a Regibee account the host may be shown gets a Follow button
 * on their row: Follow, Follow back for someone who follows the host,
 * Requested while they haven't approved, then Following or Friends. Guests
 * with no account, like the last ones here, get none.
 */
export const FollowingGuests: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    followActions: { requestAction: fn(async () => ({ success: true })), cancelAction: fn(async () => ({ success: true })) },
    guests: sampleGuests.map((guest, index) => ({
      ...guest,
      follow: (
        [
          { publicId: "abcdefghjk", path: "/u/abcdefghjk", state: "none", followsYou: false },
          { publicId: "bcdefghjkm", path: "/u/bcdefghjkm", state: "none", followsYou: true },
          { publicId: "cdefghjkmn", path: "/u/cdefghjkmn", state: "pending", followsYou: false },
          { publicId: "defghjkmnp", path: "/u/defghjkmnp", state: "approved", followsYou: false },
          { publicId: "efghjkmnpq", path: "/u/efghjkmnpq", state: "approved", followsYou: true },
        ] as const
      )[index],
    })),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const follow = canvas.getAllByRole("button", { name: /^Follow / })[0];
    await userEvent.click(follow);
    await expect(args.followActions?.requestAction).toHaveBeenCalledWith("abcdefghjk");
    await expect(canvas.getAllByRole("button", { name: /^Requested / })).toHaveLength(2);
    // The name still opens the guest's details, which link to their profile.
    await userEvent.click(canvas.getAllByRole("button", { name: /^See / })[0]);
    const dialog = within(await screen.findByRole("dialog"));
    await expect(dialog.getByRole("link", { name: /^See profile/ })).toHaveAttribute("href", "/u/abcdefghjk");
  },
};

/**
 * A co-host who can only view has no details to open, so the name of a guest
 * with a profile they may be shown opens it.
 */
export const ViewOnlyWithProfiles: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { ...FollowingGuests.args, readOnly: true },
  play: async ({ canvasElement }) => {
    const table = within(within(canvasElement).getByRole("table"));
    await expect(table.getAllByRole("link")).toHaveLength(5);
    await expect(table.getAllByRole("link")[0]).toHaveAttribute("href", "/u/abcdefghjk");
  },
};

// Everyone's been sent the invitation. Of those who haven't replied, Fiyero
// viewed his invitation, Chistery opened the email, Avaric's email was
// delivered, Pfannee's bounced twice (her address has a typo), so Regibee
// stopped emailing it, and Shiz was texted it and viewed it.
const nudgeGuests = [
  ...sampleGuests
    .filter((g) => g.id !== "g6" && g.id !== "g7")
    .map((g) =>
      g.id === "g4"
        ? {
            ...g,
            email_delivered_at: "2026-02-03T18:01:00Z",
            email_opened_at: "2026-02-03T20:00:00Z",
            first_opened_at: "2026-02-04T09:00:00Z",
            last_opened_at: "2026-02-21T09:00:00Z",
          }
        : g,
    ),
  {
    ...sampleGuests[3],
    id: "g8",
    name: "Chistery Monkey",
    email: "chistery@example.com",
    reminded_at: null,
    email_delivered_at: "2026-02-03T18:01:00Z",
    email_opened_at: "2026-02-04T07:30:00Z",
    first_opened_at: null,
  },
  {
    ...sampleGuests[3],
    id: "g10",
    name: "Avaric Tenmeadows",
    email: "avaric@example.com",
    reminded_at: null,
    email_delivered_at: "2026-02-03T18:01:00Z",
    first_opened_at: null,
  },
  {
    ...sampleGuests[3],
    id: "g11",
    name: "Pfannee Ama",
    email: "pfannee@exmaple.com",
    reminded_at: "2026-02-10T18:00:00Z",
    email_bounced_at: "2026-02-10T18:01:00Z",
    email_bounces: 2,
    email_stopped: true,
    first_opened_at: null,
  },
  {
    ...sampleGuests[3],
    id: "g9",
    name: "Shiz Roommate",
    email: null,
    phone: "4155550134",
    reminded_at: null,
    first_opened_at: "2026-02-05T09:00:00Z",
    last_opened_at: "2026-02-05T09:00:00Z",
  },
];

/**
 * Under "No reply", how far each guest got: viewed the invitation, opened
 * the email, delivered, or bounced. A texted guest counts once they open
 * their link. An address Regibee stopped emailing shows "Email stopped".
 */
export const HowFarTheyGot: Story = {
  args: { guests: nudgeGuests },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "No reply (5)" }));
    const seen = within(canvas.getByRole("group", { name: "How far they got" }));
    await expect(seen.getByRole("button", { name: "Viewed invite (2)" })).toBeInTheDocument();
    await expect(seen.getByRole("button", { name: "May have opened email (1)" })).toBeInTheDocument();
    await expect(seen.getByRole("button", { name: "Delivered (1)" })).toBeInTheDocument();
    await expect(seen.getByRole("button", { name: "Email bounced (1)" })).toBeInTheDocument();
    await expect(seen.queryByRole("button", { name: /Not opened yet/ })).not.toBeInTheDocument();
    await expect(canvas.getAllByText("Viewed invite")).toHaveLength(2);
  },
};

/** Only the guests whose email bounced. */
export const EmailBounced: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { guests: nudgeGuests },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "No reply (5)" }));
    await userEvent.click(canvas.getByRole("button", { name: "Email bounced (1)" }));
    // In the list: Activity below it names guests too.
    const list = within(canvas.getByRole("table"));
    await expect(list.getByText("Pfannee Ama")).toBeInTheDocument();
    await expect(list.getByText("Email stopped")).toBeInTheDocument();
    await expect(list.queryByText("Fiyero Tigelaar")).not.toBeInTheDocument();
  },
};

/**
 * Pfannee's address bounced twice in a row, so Regibee stopped emailing it.
 * Her details say so, and the timeline counts the bounces.
 */
export const EmailStopped: Story = {
  args: { guests: nudgeGuests },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const dialog = await openGuest(canvas, "Pfannee Ama");
    await expect(
      dialog.getByText("Emails to this address bounced twice, so Regibee stopped sending to it. Check the address."),
    ).toBeInTheDocument();
    await expect(dialog.getByText(/Email bounced twice/)).toBeInTheDocument();
  },
};

/** Guests with tags: each row shows its tags, and the list can be filtered by one. */
export const WithTags: Story = {
  args: { guests: taggedGuests, tags: sampleTags },
};

// "Compact" is saved in the browser, so each story that turns it on starts and ends without it.
const forgetCompact = () => {
  localStorage.removeItem(COMPACT_GUESTS_KEY);
  return () => localStorage.removeItem(COMPACT_GUESTS_KEY);
};
const turnOnCompact = async (canvasElement: HTMLElement) => {
  const chip = within(canvasElement).getByRole("button", { name: "Compact" });
  await userEvent.click(chip);
  await expect(chip).toHaveAttribute("aria-pressed", "true");
};
const compactGuests = [...taggedGuests, ...nudgeGuests.filter((g) => !taggedGuests.some((t) => t.id === g.id))];

/** Compact: one short line per guest, to scroll a long list quickly. The browser remembers it. */
export const Compact: Story = {
  args: { guests: compactGuests, tags: sampleTags },
  beforeEach: forgetCompact,
  play: async ({ canvasElement }) => {
    await turnOnCompact(canvasElement);
    await expect(localStorage.getItem(COMPACT_GUESTS_KEY)).toBe("1");
  },
};

/** Compact on a phone: one list of names and RSVPs in place of the cards. */
export const CompactOnPhone: Story = {
  args: { guests: compactGuests, tags: sampleTags },
  parameters: { chromatic: { modes: PHONE_MODES } },
  globals: { viewport: { value: "mobile1" } },
  beforeEach: forgetCompact,
  play: async ({ canvasElement }) => turnOnCompact(canvasElement),
};

/** Compact works in the Emails view too. */
export const CompactEmails: Story = {
  args: { sendSetup: sampleSendSetup, sends: sampleSends },
  beforeEach: forgetCompact,
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("radio", { name: "Emails" }));
    await turnOnCompact(canvasElement);
  },
};

/**
 * A co-host who can only view sees the tags and can filter by them, but has
 * no Select or Edit tags.
 */
export const ViewOnlyWithTags: Story = {
  args: { guests: taggedGuests, tags: sampleTags, readOnly: true },
  parameters: { storyScreenshot: { skip: true } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText("Family").length).toBeGreaterThan(0);
    await expect(canvas.getByRole("button", { name: /Tag$/ })).toBeInTheDocument();
    await expect(canvas.queryByRole("button", { name: "Select" })).not.toBeInTheDocument();
    await expect(canvas.queryByRole("button", { name: "Edit tags" })).not.toBeInTheDocument();
    await expect(canvas.queryByRole("button", { name: "See Elphaba Thropp" })).not.toBeInTheDocument();
  },
};

/**
 * A co-host who can only add guests: they see every guest, but open, pick and
 * remind only the one they added, Elphaba. The tags, the order, messages and
 * saving the list are for hosts who manage every guest.
 */
export const CanAddGuests: Story = {
  args: {
    guests: taggedGuests.map((g) => (g.name === "Elphaba Thropp" ? { ...g, can_change: true } : { ...g, can_change: false, token: "", phone: null })),
    tags: sampleTags,
    role: "add_guests",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "Add guests" })).toBeInTheDocument();
    await expect(canvas.getAllByRole("button", { name: /^See / })).toHaveLength(1);
    await expect(canvas.getByRole("button", { name: "See Elphaba Thropp" })).toBeInTheDocument();
    await expect(canvas.queryByRole("button", { name: "Edit tags" })).not.toBeInTheDocument();
    await expect(canvas.queryByRole("button", { name: /^Message / })).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: "Select" }));
    await expect(canvas.getAllByRole("checkbox", { name: /^Select / })).toHaveLength(1);
  },
};

/**
 * Filtered to "Family": only their rows show, and the RSVP filters count
 * them alone. Download CSV adds a Tags column.
 */
export const FilteredByTag: Story = {
  args: { guests: taggedGuests, tags: sampleTags },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: /Tag$/ }));
    await waitForAnimations();
    await userEvent.click(await screen.findByRole("option", { name: "Family (3)" }));
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
    await expect(canvas.getByRole("button", { name: "All (3)" })).toBeInTheDocument();
    // "Needs you" still names everyone; the table shows only the tag's guests.
    const table = within(canvas.getByRole("table"));
    await expect(table.getByText("Elphaba Thropp")).toBeInTheDocument();
    await expect(table.queryByText("Fiyero Tigelaar")).not.toBeInTheDocument();
  },
};

/**
 * "Remind everyone who hasn't replied": the invitation again, with a note
 * the host can change. Shiz has no email address, so the host texts them.
 * Pfannee's address bounced twice, so she's left out.
 */
export const RemindingEveryone: Story = {
  args: { guests: nudgeGuests },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Remind 3" }));
    const dialog = within(await screen.findByRole("dialog"));
    await expect(dialog.getByRole("heading", { name: "Remind everyone who hasn't replied" })).toBeInTheDocument();
    await expect(dialog.getByRole("textbox", { name: "Note" })).toHaveValue(
      "This is a reminder to please RSVP for Remi's Baby Shower.",
    );
    await expect(dialog.getByText(/1 more has no email address/)).toBeInTheDocument();
    await expect(dialog.getByText("1 more won't get it: their email bounced twice.")).toBeInTheDocument();
    await expect(args.actions?.sendReminders).not.toHaveBeenCalled();
  },
};

/**
 * The reply-by date is far off and Regibee sends a reminder before it, so
 * "Needs you" doesn't list who hasn't replied. The "…" menu still reminds them.
 */
export const RemindingEarly: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { event: { ...sampleEvent, event_date: "2100-03-14", rsvp_by: "2100-03-07" }, guests: nudgeGuests },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByText("3 guests haven't replied")).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: "More guest list actions" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Remind guests" }));
    const heading = await screen.findByRole("heading", { name: "Remind everyone who hasn't replied" });
    await waitFor(() => expect(heading).toBeVisible());
  },
};

/** Sending the reminder sends the host's note. */
export const SendingReminders: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { guests: nudgeGuests },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Remind 3" }));
    const dialog = within(await screen.findByRole("dialog"));
    await fill(dialog.getByRole("textbox", { name: "Note" }), "Can you make it Saturday?");
    await userEvent.click(dialog.getByRole("button", { name: "Send 3 reminders" }));
    await expect(args.actions?.sendReminders).toHaveBeenCalledWith(sampleEvent.id, { note: "Can you make it Saturday?" });
  },
};

/** The envelope on a guest's row writes to that guest alone. */
export const MessagingOneGuest: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    guests: nudgeGuests,
    actions: { ...meta.args?.actions, message: storyHeldActions(["Chistery Monkey"]) },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    // A guest with no email address has no envelope.
    await expect(canvas.queryByRole("button", { name: "Message Shiz Roommate" })).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: "Message Chistery Monkey" }));
    const dialog = within(await screen.findByRole("dialog"));
    await expect(dialog.getByText(/^They get this by email, and see it on their invitation/)).toBeInTheDocument();
    await fill(dialog.getByRole("textbox", { name: /^Message/ }), "Are you coming?");
    await waitFor(() => expect(emailPreviewHtml(dialog.getByTitle("Email preview"))).toContain("Are you coming?"));
    await userEvent.click(dialog.getByRole("button", { name: "Send" }));
    await userEvent.click(await screen.findByRole("button", { name: "Send now" }));
    await expect(args.actions?.message?.hold).toHaveBeenCalledWith(sampleEvent.id, {
      audience: "going",
      subject: `About ${sampleEvent.title}`,
      body: "Are you coming?",
      guestId: "g8",
    });
  },
};

/** A guest's Edit form has their tags, and a field that offers the event's other tags. */
export const EditingGuestTags: Story = {
  args: { guests: taggedGuests, tags: sampleTags },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const dialog = await openEdit(canvas, "Elphaba Thropp");
    await expect(dialog.getByRole("list", { name: "Elphaba Thropp's tags" })).toBeInTheDocument();
    await typeTag(dialog.getByRole("combobox", { name: "Add a tag" }), "k");
    // Family is hers already, so only the others are offered.
    await expect(await screen.findByRole("option", { name: "Kids table" })).toBeInTheDocument();
    await expect(screen.queryByRole("option", { name: "Family" })).not.toBeInTheDocument();
    await userEvent.click(await screen.findByRole("option", { name: "Work" }));
    await expect(args.actions?.tagGuests).toHaveBeenCalledWith(sampleEvent.id, ["g2"], "Work");
  },
};

/** Select: choose several guests, then tag them all at once. */
export const TaggingSeveralGuests: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { guests: taggedGuests, tags: sampleTags },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Select" }));
    await userEvent.click(canvas.getByRole("checkbox", { name: "Select Fiyero Tigelaar" }));
    await userEvent.click(canvas.getByRole("checkbox", { name: "Select Boq Woodsman" }));
    await expect(await canvas.findByText("2 selected")).toBeInTheDocument();
    await typeTag(canvas.getByRole("combobox", { name: "Add a tag" }), "Plus-ones{Enter}");
    await expect(args.actions?.tagGuests).toHaveBeenCalledWith(sampleEvent.id, ["g4", "g5"], "Plus-ones");
  },
};

/** Edit tags: rename or delete a tag for every guest who has it. */
export const ManagingTags: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { guests: taggedGuests, tags: sampleTags },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Edit tags" }));
    const dialog = within(await screen.findByRole("dialog"));
    // Delete is in each tag's "…" menu.
    await userEvent.click(dialog.getByRole("button", { name: "More actions for Family" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Delete tag" }));
    await expect(dialog.getByText("Delete “Family” from 3 guests?")).toBeInTheDocument();
  },
};

/**
 * An event set to "Ask to join": requests sit above the guest list, each
 * with Approve and Decline. A declined one folds away below and can still be
 * approved. Shell asks for a guest they didn't name too: the two are a
 * family, so they share one card.
 */
const familyRequests = sampleJoinRequests.flatMap((r) =>
  r.id === "r1"
    ? [
        { ...r, party_size: 1, household_id: "fam-shell" },
        { ...r, id: "r1b", token: "token-r1b", name: "Shell's guest", unnamed: true, email: null, rsvp_note: null, household_id: "fam-shell" },
      ]
    : [r],
);
export const WithJoinRequests: Story = {
  args: {
    requests: familyRequests,
    requestActions: {
      approve: fn(async () => ({ error: null, status: "yes" as const })),
      decline: ok,
    },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const requests = within(canvas.getByRole("region", { name: "Asking to join (2)" }));
    await expect(requests.getByText("Going · 2")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Approve Shell Thropp" }));
    await expect(args.requestActions?.approve).toHaveBeenCalledWith(sampleEvent.id, "r1");
    await userEvent.click(canvas.getByRole("button", { name: /Declined \(1\)/ }));
    await expect(canvas.getByRole("button", { name: "Approve Avaric Tenmeadows" })).toBeVisible();
  },
};

// A family (src/lib/households.ts): each person is a guest of their own,
// sharing a household id. Frex answered for everyone: three going, Nanny not.
const throppBase = {
  ...sampleGuests[5],
  household_id: "fam-thropp",
  responded_at: "2026-02-08T17:00:00Z",
  invited_at: "2026-02-03T18:00:00Z",
  party_size: 1,
  kids_count: 0,
  rsvp_note: null,
  answers: {},
};
const thropps = [
  { ...throppBase, id: "g8", token: "token-g8", name: "Frex Thropp", email: "frex@example.com", rsvp_status: "yes" as const },
  { ...throppBase, id: "g9", token: "token-g9", name: "Melena Thropp", email: "melena@example.com", rsvp_status: "yes" as const, email_delivered_at: "2026-02-03T18:01:00Z" },
  { ...throppBase, id: "g10", token: "token-g10", name: "Shell Thropp", email: null, is_kid: true, kids_count: 1, rsvp_status: "yes" as const },
  { ...throppBase, id: "g11", token: "token-g11", name: "Nanny", email: "nanny@example.com", rsvp_status: "no" as const, party_size: 0, email_bounced_at: "2026-02-03T18:02:00Z" },
];
const withFamily = [...sampleGuests, ...thropps];

/**
 * A family's people each have a row of their own, together under the family's
 * name. The family can grow to 6 people, which isn't on anyone's row.
 */
export const Families: Story = {
  args: { guests: [...sampleGuests, ...thropps.map((g) => ({ ...g, max_party_size: 6 }))], askKids: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/Frex Thropp & family · 4 people/)).toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: "See Shell Thropp" })).toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: "See Nanny" })).toBeInTheDocument();
    await expect(canvas.queryByText(/per RSVP/)).not.toBeInTheDocument();
  },
};

/** Compact keeps each family together under a thin line with its name. */
export const CompactFamilies: Story = {
  args: { guests: withFamily, askKids: true },
  beforeEach: forgetCompact,
  play: async ({ canvasElement }) => turnOnCompact(canvasElement),
};

/** A click anywhere on a guest's row opens the guest, not only one on the name. */
export const ClickingARow: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async ({ canvasElement }) => {
    const row = within(canvasElement).getByRole("button", { name: "See Glinda Upland" }).closest("tr")!;
    await userEvent.click(within(row).getByText("Going"));
    await expect(await screen.findByRole("dialog", { name: /Glinda Upland/ })).toBeInTheDocument();
  },
};

// A family that hasn't replied, where only Frex has an email address. The
// invitation went to Frex for all three, and Frex opened it.
const throppsWaiting = [
  { ...thropps[0], rsvp_status: "pending" as const, responded_at: null, email_delivered_at: "2026-02-03T18:01:00Z", first_opened_at: "2026-02-04T09:00:00Z" },
  { ...thropps[1], rsvp_status: "pending" as const, responded_at: null, email: null, email_delivered_at: null },
  { ...thropps[2], rsvp_status: "pending" as const, responded_at: null, kids_count: 0 },
];
const throppInvitation: EventSendSummary = {
  ...sampleSends.find((s) => s.id === "s2")!,
  id: "s-thropp",
  guestIds: throppsWaiting.map((g) => g.id),
  results: { g8: "opened", g9: "sent", g10: "sent" },
};

/**
 * People with no email address of their own get the family's email through
 * someone who has one, so their line says who it went to and how it went
 * (reachedVia in src/lib/guest-table.ts).
 */
export const FamilyReachedThroughOneEmail: Story = {
  args: { guests: [...sampleGuests, ...throppsWaiting], askKids: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findAllByText("Via Frex")).toHaveLength(2);
  },
};

/** In the Emails view, they show how the email to Frex went. */
export const FamilyReachedThroughOneEmailEmails: Story = {
  args: { guests: [...sampleGuests, ...throppsWaiting], askKids: true, sendSetup: sampleSendSetup, sends: [...sampleSends, throppInvitation] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole("radio", { name: "Emails" }));
    await expect(await canvas.findAllByText("via Frex")).toHaveLength(2);
  },
};

/** Sorting by Guest keeps families together by default, and toggling Group families off flattens them. */
export const SortedFamilies: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { guests: withFamily, askKids: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const toggle = await canvas.findByRole("button", { name: "Group families" });
    await expect(toggle).toHaveAttribute("aria-pressed", "true");

    // Sort alphabetically by Guest: family stays grouped under its header row.
    await userEvent.click(canvas.getByRole("button", { name: "Guest" }));
    await expect(canvas.getByRole("columnheader", { name: /Guest/ })).toHaveAttribute("aria-sort", "ascending");
    await expect(canvas.getByText(/Frex Thropp & family · 4 people/)).toBeInTheDocument();

    // Turning Group families off flattens rows and shows the family name under each member.
    await userEvent.click(toggle);
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(canvas.queryByText(/Frex Thropp & family · 4 people/)).not.toBeInTheDocument();
    await expect(canvas.getAllByText("Frex Thropp & family").length).toBe(4);
  },
};

// Opens Add guests, types a family's name and lists their kid too.
const typeAFamily = async (canvas: ReturnType<typeof within>) => {
  await openAdd(canvas);
  await fill(canvas.getByRole("textbox", { name: "Name" }), "Frex & Melena Thropp");
  await expect(canvas.getByText(/A family: Frex Thropp and Melena Thropp/)).toBeInTheDocument();
  await userEvent.click(canvas.getByRole("button", { name: "Edit people" }));
  await userEvent.click(canvas.getByRole("button", { name: "Add a child" }));
  await fill(canvas.getByRole("textbox", { name: "Person 3 name" }), "Shell");
};

/**
 * Typing "Frex & Melena Thropp" makes one invitation for both, and says so
 * under the row. The people button lists them, children included.
 */
export const AddingAFamily: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await typeAFamily(canvas);
    await expect(canvas.getByRole("textbox", { name: "Person 3 name" })).toHaveValue("Shell");
  },
};

/** Adding the family sends one guest with its people. */
export const AddingAFamilySaved: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await typeAFamily(canvas);
    await userEvent.click(canvas.getByRole("button", { name: "Add" }));
    await expect(args.actions?.addGuests).toHaveBeenCalledWith(sampleEvent.id, [
      {
        name: "Frex & Melena Thropp",
        email: null,
        members: [
          { name: "Frex Thropp", kid: false, email: null },
          { name: "Melena Thropp", kid: false, email: null },
          { name: "Shell", kid: true, email: null },
        ],
      },
    ]);
  },
};

// The Thropps once they've answered the wedding's questions: the song, asked
// once per RSVP, is the whole family's, and each person chose their own meal.
const throppsAnswered: EventGuest[] = thropps.map((g): EventGuest =>
  g.id === "g8"
    ? { ...g, rsvp_note: "Running a little late!", answers: { meal: ["Chicken"], song: "September" } }
    : g.id === "g9"
      ? { ...g, answers: { meal: ["Fish"], diet: [["No shellfish"]], song: "September" }, gifts: [{ id: "p2", title: "Diaper fund", kind: "fund" as const, quantity: 1, amount: 50, reserved: false, at: "2026-02-10T18:41:00Z" }] }
      : g.id === "g10"
        ? { ...g, answers: { meal: ["Vegetarian"] } }
        : g,
);

/**
 * Clicking anyone in a family shows the whole family. What they answered for
 * everyone shows once at the top, and each person's own answers on their row,
 * with the person who was clicked marked.
 */
export const FamilyDetails: Story = {
  args: {
    guests: [...sampleGuests, ...throppsAnswered],
    askKids: true,
    questions: weddingQuestions,
    guestGifts: { hidden: false, hiddenUntil: null, complete: true },
  },
  play: async ({ canvasElement }) => {
    const dialog = await openGuest(within(canvasElement), "Shell Thropp");
    await expect(dialog.getByRole("heading", { name: "Frex Thropp & family" })).toBeInTheDocument();
    const everyone = within(dialog.getByRole("region", { name: "For the whole family" }));
    await expect(everyone.getByText("September")).toBeInTheDocument();
    await expect(everyone.getByText(/Running a little late!/)).toBeInTheDocument();
    // Everyone replied the same day, so it shows once.
    await expect(dialog.getByText("Replied Sun, Feb 8")).toBeInTheDocument();
    const people = within(dialog.getByRole("region", { name: "People" }));
    await expect(people.getByRole("button", { name: /^Frex Thropp/ })).toHaveTextContent("Meal choice: Chicken");
    await expect(people.getByRole("button", { name: /^Melena Thropp/ })).toHaveTextContent("Diaper fund");
    await expect(people.getByRole("button", { name: "Copy Melena’s link" })).toBeInTheDocument();
  },
};

/** A person opens in place, with their contact details, actions, gifts and timeline. */
export const FamilyPersonOpened: Story = {
  args: FamilyDetails.args,
  play: async ({ canvasElement }) => {
    const dialog = await openGuest(within(canvasElement), "Melena Thropp");
    await userEvent.click(dialog.getByRole("button", { name: /^Melena Thropp/ }));
    await expect(dialog.getByRole("button", { name: /^Melena Thropp/ })).toHaveAttribute("aria-expanded", "true");
    await expect(dialog.getByRole("button", { name: "Edit Melena" })).toBeInTheDocument();
    await expect(dialog.getByText("Gave $50 on Feb 10")).toBeInTheDocument();
    await expect(within(dialog.getByRole("region", { name: "Timeline" })).getByText("Melena replied Going")).toBeInTheDocument();
  },
};

/** A person's own form, from their row in the family. */
export const EditingAGuestInAFamily: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { guests: withFamily, askKids: true },
  play: async ({ canvasElement }) => {
    const dialog = await openGuest(within(canvasElement), "Shell Thropp");
    await userEvent.click(dialog.getByRole("button", { name: /^Shell Thropp/ }));
    await userEvent.click(dialog.getByRole("button", { name: "Edit Shell" }));
    await expect(dialog.getByRole("checkbox", { name: "Child" })).toBeChecked();
    // The family's people and limit are in Edit family.
    await expect(dialog.queryByRole("button", { name: "Add person" })).not.toBeInTheDocument();
  },
};

/** Edit family: the family's name, its people in order, who it can add, and everyone's RSVP. */
export const EditingAFamily: Story = {
  args: { guests: withFamily, askKids: true },
  play: async ({ canvasElement }) => {
    const dialog = await openEdit(within(canvasElement), "Frex Thropp", "Edit family");
    await expect(dialog.getByRole("heading", { name: "Edit family" })).toBeInTheDocument();
    await expect(dialog.getByRole("button", { name: "Move Nanny" })).toBeInTheDocument();
    await expect(dialog.getByText("Any of them can RSVP for everyone.")).toBeInTheDocument();
  },
};

/** "Add person", the family's last row, adds a new guest in the same family. */
export const AddingToAFamilySaved: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { guests: withFamily, askKids: true },
  play: async ({ canvasElement, args }) => {
    const dialog = await openEdit(within(canvasElement), "Frex Thropp", "Edit family");
    await userEvent.click(dialog.getByRole("button", { name: "Add person" }));
    await fill(dialog.getByRole("textbox", { name: "Person 1 name" }), "Nessa Thropp");
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));
    await expect(args.actions?.addToFamily).toHaveBeenCalledWith(sampleEvent.id, "g8", [
      { id: undefined, name: "Nessa Thropp", kid: false, email: null },
    ]);
  },
};

/** The family's name field shows the name made from its people until the host types one. Save sends it. */
export const NamingAFamilySaved: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { guests: withFamily, askKids: true },
  play: async ({ canvasElement, args }) => {
    const dialog = await openEdit(within(canvasElement), "Frex Thropp", "Edit family");
    const name = dialog.getByRole("textbox", { name: "Family name" });
    await expect(name).toHaveAttribute("placeholder", "Frex Thropp & family");
    await fill(name, "The Thropps");
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));
    await expect(args.actions?.updateFamily).toHaveBeenCalledWith(sampleEvent.id, "g8", { name: "The Thropps" });
  },
};

/** Dragging a person by their handle, here with the keyboard, puts the family in a new order. Save sends it. */
export const OrderingAFamilySaved: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { guests: withFamily, askKids: true },
  play: async ({ canvasElement, args }) => {
    const dialog = await openEdit(within(canvasElement), "Frex Thropp", "Edit family");
    dialog.getByRole("button", { name: "Move Nanny" }).focus();
    await userEvent.keyboard("[Space]");
    await userEvent.keyboard("[ArrowUp]");
    await userEvent.keyboard("[Space]");
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));
    await expect(args.actions?.updateFamily).toHaveBeenCalledWith(sampleEvent.id, "g8", { order: ["g8", "g9", "g11", "g10"] });
  },
};

/**
 * Everyone's RSVP stays as it is until the host opens its row, which
 * says it replaces each person's own answer.
 */
export const SettingEveryonesRsvp: Story = {
  args: { guests: withFamily, askKids: true },
  play: async ({ canvasElement }) => {
    const dialog = await openEdit(within(canvasElement), "Frex Thropp", "Edit family");
    await userEvent.click(dialog.getByRole("button", { name: /^Everyone’s RSVP/ }));
    await userEvent.click(dialog.getByRole("radio", { name: "Can't go" }));
    await expect(dialog.getByText("Gives all 4 the same answer, in place of their own. They aren’t emailed.")).toBeInTheDocument();
  },
};

/** Save sets the answer of each person whose answer changes, so the others keep the day they replied. */
export const SettingEveryonesRsvpSaved: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { guests: withFamily, askKids: true, actions: { setRsvp: fn(async () => ({ error: null })) } },
  play: async ({ canvasElement, args }) => {
    const dialog = await openEdit(within(canvasElement), "Frex Thropp", "Edit family");
    await userEvent.click(dialog.getByRole("button", { name: /^Everyone’s RSVP/ }));
    await userEvent.click(dialog.getByRole("radio", { name: "Going" }));
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));
    await expect(args.actions?.setRsvp).toHaveBeenCalledWith(sampleEvent.id, "g11", "yes");
    await expect(args.actions?.setRsvp).toHaveBeenCalledTimes(1);
  },
};

/** Taking someone out of the family is in their row's menu, and asks first. */
export const TakingSomeoneOutOfAFamily: Story = {
  args: { guests: withFamily, askKids: true },
  play: async ({ canvasElement }) => {
    const dialog = await openEdit(within(canvasElement), "Frex Thropp", "Edit family");
    await userEvent.click(dialog.getByRole("button", { name: "More for Nanny" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Take out of family" }));
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    await expect(dialog.getByRole("group", { name: "Take Nanny out of the family?" })).toBeInTheDocument();
    // Move focus off the menu trigger so its focus ring doesn't flicker across runs.
    await userEvent.click(dialog.getByText(/Take Nanny out of the family\?/));
  },
};

/** In Select, the bar's menu takes the chosen guests out of their families, after a dialog that names them. */
export const TakingGuestsOutOfFamilies: Story = {
  args: { guests: withFamily, askKids: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Select" }));
    await userEvent.click(canvas.getByRole("checkbox", { name: "Select Nanny" }));
    await userEvent.click(canvas.getByRole("button", { name: "More for the selected guests" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Take out of family" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Take Nanny out of their family?" }));
    await expect(dialog.getByText(/· Frex Thropp & family/)).toBeInTheDocument();
  },
};

/** Confirming takes each one out. */
export const TakingGuestsOutOfFamiliesSaved: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { guests: withFamily, askKids: true },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Select" }));
    await userEvent.click(canvas.getByRole("checkbox", { name: "Select Nanny" }));
    await userEvent.click(canvas.getByRole("button", { name: "More for the selected guests" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Take out of family" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Take Nanny out of their family?" }));
    await userEvent.click(dialog.getByRole("button", { name: "Take out" }));
    await expect(args.actions?.leaveFamily).toHaveBeenCalledWith(sampleEvent.id, "g11");
  },
};

/**
 * "Add a family" starts a row for a family, with two people to name. The
 * family's own name is optional: it's made from its people.
 */
export const StartingAFamily: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await openAdd(canvas);
    await userEvent.click(canvas.getByRole("button", { name: "Add a family" }));
    await fill(canvas.getByRole("textbox", { name: "Person 1 name" }), "Boq Woodsman");
    await fill(canvas.getByRole("textbox", { name: "Person 2 name" }), "Nessa Thropp");
    await expect(canvas.getByRole("textbox", { name: "Person 2 name" })).toHaveValue("Nessa Thropp");
  },
};

/** Adding it sends one guest named after its people. */
export const StartingAFamilySaved: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await openAdd(canvas);
    await userEvent.click(canvas.getByRole("button", { name: "Add a family" }));
    await fill(canvas.getByRole("textbox", { name: "Person 1 name" }), "Boq Woodsman");
    await fill(canvas.getByRole("textbox", { name: "Person 2 name" }), "Nessa Thropp");
    await userEvent.click(canvas.getByRole("button", { name: "Add" }));
    await expect(args.actions?.addGuests).toHaveBeenCalledWith(sampleEvent.id, [
      {
        name: "Boq & Nessa",
        email: null,
        members: [
          { name: "Boq Woodsman", kid: false, email: null },
          { name: "Nessa Thropp", kid: false, email: null },
        ],
      },
    ]);
  },
};

const groupArgs = {
  groups: [
    { id: "group-1", name: "Extended family", memberCount: 14 },
    { id: "group-2", name: "Book club", memberCount: 6 },
  ],
};

// Selects two guests and opens "Save to a group" from the selection bar's "…" menu.
const openAddToGroup = async (canvas: ReturnType<typeof within>) => {
  await userEvent.click(canvas.getByRole("button", { name: "Select" }));
  await userEvent.click(canvas.getByRole("checkbox", { name: "Select Madame Morrible" }));
  await userEvent.click(canvas.getByRole("checkbox", { name: "Select Doctor Dillamond" }));
  await userEvent.click(canvas.getByRole("button", { name: "More for the selected guests" }));
  await userEvent.click(await screen.findByRole("menuitem", { name: "Save to a group" }));
  return within(await screen.findByRole("dialog"));
};

/** Select guests and add them to one of the host's groups, or a new one. */
export const AddingToAGroup: Story = {
  args: groupArgs,
  play: async ({ canvasElement }) => {
    const dialog = await openAddToGroup(within(canvasElement));
    await expect(dialog.getByRole("button", { name: "Add 2 guests" })).toBeInTheDocument();
  },
};

/** Add sends the selected guests and the group. */
export const AddingToAGroupSaved: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: groupArgs,
  play: async ({ canvasElement, args }) => {
    const dialog = await openAddToGroup(within(canvasElement));
    await userEvent.click(dialog.getByRole("button", { name: "Add 2 guests" }));
    await expect(args.actions?.addToGroup).toHaveBeenCalledWith(sampleEvent.id, ["g6", "g7"], "group-1", null);
  },
};

const combineArgs = { actions: { ...meta.args?.actions, combineGuests: fn(async () => ({ error: null, guestId: "g6" })) } };

// Selects Madame Morrible and Doctor Dillamond and opens the combine dialog.
const openCombine = async (canvas: ReturnType<typeof within>) => {
  await userEvent.click(canvas.getByRole("button", { name: "Select" }));
  await userEvent.click(canvas.getByRole("checkbox", { name: "Select Madame Morrible" }));
  await userEvent.click(canvas.getByRole("checkbox", { name: "Select Doctor Dillamond" }));
  await userEvent.click(canvas.getByRole("button", { name: "Make a family" }));
  return within(await screen.findByRole("dialog"));
};

/**
 * Select two guests and make them a family: the dialog shows who'll be in it
 * before anything changes. Each keeps their own link and answer.
 */
export const CombiningGuests: Story = {
  args: combineArgs,
  play: async ({ canvasElement }) => {
    const dialog = await openCombine(within(canvasElement));
    await expect(dialog.getByText("Any of them can RSVP for everyone.")).toBeInTheDocument();
    await expect(dialog.getByText("Madame Morrible")).toBeInTheDocument();
  },
};

/** "Make a family" sends the selected guests. */
export const CombiningGuestsConfirmed: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: combineArgs,
  play: async ({ canvasElement, args }) => {
    const dialog = await openCombine(within(canvasElement));
    await userEvent.click(dialog.getByRole("button", { name: "Make a family" }));
    await expect(args.actions?.combineGuests).toHaveBeenCalledWith(sampleEvent.id, ["g6", "g7"]);
  },
};

/**
 * A guest asked for a new email on their own link. It waits above the guest
 * list with Approve and Decline. Neither emails the guest.
 */
export const WithEmailChange: Story = {
  args: {
    guests: sampleGuests.map((g) =>
      g.id === "g2" ? { ...g, requested_email: "elphaba.thropp@example.com", email_requested_at: "2026-02-07T17:00:00Z" } : g,
    ),
    emailChangeActions: { approve: ok, decline: ok },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const changes = within(canvas.getByRole("region", { name: "New emails (1)" }));
    await expect(changes.getByText("elphaba.thropp@example.com")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Approve Elphaba Thropp's new email" }));
    await expect(args.emailChangeActions?.approve).toHaveBeenCalledWith(sampleEvent.id, "g2");
  },
};
