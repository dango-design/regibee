import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { MessageTimeline } from "./message-timeline";
import { sampleEvent, sampleGuests, sampleMessageSends, sampleSendSetup, sampleSends } from "@/lib/event-sample-data";
import type { EventMessage } from "@/lib/event-updates";
import { PHONE_MODES } from "@/stories/viewports";
import { emailPreviewHtml } from "@/stories/email-preview-html";
import { waitForAnimations } from "@/stories/settle";
import { typeInto } from "@/stories/type-into";

// The Messages tab. The stories' day is fixed, two weeks before the event.
const messages: EventMessage[] = [
  {
    id: "m5",
    event_id: sampleEvent.id,
    sent_by: sampleEvent.owner_id,
    kind: "message",
    audience: "going",
    subject: "Bring a sweater",
    body: "The garden gets chilly after four.",
    recipients: 2,
    guest_ids: ["g1", "g5"],
    send_id: "s5",
    created_at: "2026-02-20T18:00:10Z",
  },
  {
    id: "m2",
    event_id: sampleEvent.id,
    sent_by: sampleEvent.owner_id,
    kind: "change",
    audience: "not_declined",
    subject: "New time: Remi's Baby Shower",
    body: "New time. It's now Saturday, March 14, 2026, 2 PM PDT.",
    recipients: 18,
    created_at: "2026-02-12T19:00:00Z",
  },
];

const ok = () => fn(async () => ({ error: null }));
const withSignup = {
  ...sampleSendSetup,
  context: { ...sampleSendSetup.context, hasExtras: true, hasSignup: true },
  details: { ...sampleSendSetup.details, signup: { title: "Food", mealTrain: false } },
};

const meta: Meta<typeof MessageTimeline> = {
  title: "Components/MessageTimeline",
  component: MessageTimeline,
  parameters: { layout: "padded" },
  args: {
    eventId: sampleEvent.id,
    event: sampleEvent,
    guests: sampleGuests,
    sends: [...sampleSends, ...sampleMessageSends],
    messages,
    setup: withSignup,
    signup: { signedUp: ["g1"], open: true },
    replyToEmail: "linda@example.com",
    now: new Date("2026-02-28T18:00:00Z"),
    actions: {
      cancel: ok(),
      deleteDraft: ok(),
      editUpdate: ok(),
      deleteUpdate: ok(),
      dismiss: ok(),
      replyReminder: ok(),
      dayBefore: ok(),
    },
  },
  decorators: [
    (Story) => (
      <div className="max-w-3xl">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof MessageTimeline>;

/** What went out, then today, a draft, what's scheduled, Regibee's own reminders, a suggestion and the event. */
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const sent = within(canvas.getByRole("list", { name: "Sent" }));
    await expect(sent.getByText("Bring a sweater")).toBeInTheDocument();
    const next = within(canvas.getByRole("list", { name: "Coming up" }));
    await expect(next.getByText("Sign-up reminder")).toBeInTheDocument();
    await expect(next.getByText("Day-before reminder")).toBeInTheDocument();
  },
};

export const Phone: Story = {
  globals: { viewport: { value: "mobile1" } },
  parameters: { chromatic: { modes: PHONE_MODES } },
};

/** Before anything went out: the invitation is the first thing to do. */
export const NothingSentYet: Story = {
  args: { sends: [], messages: [], guests: sampleGuests.map((g) => ({ ...g, invited_at: null, save_the_date_at: null, rsvp_status: "pending" as const })) },
};

/** Invitations sent a few at a time are one row, each opening its own email. */
export const InvitedInBatches: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    messages: [],
    sends: [
      { ...sampleSends[2], guestIds: ["g1", "g2"], sentCount: 2, results: { g1: "opened", g2: "opened" } },
      { ...sampleSends[2], id: "s7", sentAt: "2026-02-10T18:00:00Z", guestIds: ["g3", "g4"], sentCount: 2, results: { g3: "opened", g4: "delivered" } },
    ],
  },
  play: async ({ canvasElement }) => {
    const batches = within(within(canvasElement).getByRole("list", { name: "Invitations sent" }));
    await userEvent.click(batches.getByRole("button", { name: "Feb 10 to 2 guests" }));
    await expect(await screen.findByTitle("The email")).toBeInTheDocument();
  },
};

/** "New message" asks what it's for, so the guests and the words are right when the editor opens. */
export const NewMessage: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "New message" }));
    await expect(await screen.findByRole("menuitem", { name: "Message" })).toBeInTheDocument();
    await waitForAnimations();
  },
};

/** A suggestion opens the editor with who, when and the words filled in. */
export const WritingASuggestion: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Write sign-up reminder" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    await expect(dialog.getByRole("button", { name: /^Coming, not signed up yet.*Send to$/ })).toBeInTheDocument();
    await expect(dialog.getByRole("radio", { name: "Later" })).toBeChecked();
    await expect(dialog.getByRole("textbox", { name: "Message" })).toHaveValue("We still need a few things. Pick one when you get a minute.");
  },
};

/** Turning a suggestion down asks nothing, since it can be put back. */
export const RemovingASuggestion: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: 'More actions for "Sign-up reminder"' }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Remove suggestion" }));
    await expect(args.actions!.dismiss).toHaveBeenCalledWith(sampleEvent.id, "signup");
  },
};

/** The day-before reminder's words are set, and the host can add a note. */
export const DayBeforeNote: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Edit day-before reminder" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Day-before reminder" }));
    await waitForAnimations();
    await typeInto(dialog.getByRole("textbox", { name: "Your note" }), "Park on Rose Street.");
    await waitFor(() => expect(emailPreviewHtml(dialog.getByTitle("Email preview"))).toContain("Park on Rose Street."));
  },
};

export const SavingTheDayBeforeNote: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async (context) => {
    await DayBeforeNote.play!(context);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(context.args.actions!.dayBefore).toHaveBeenCalledWith(sampleEvent.id, { note: "Park on Rose Street." }));
  },
};

/** A reminder the host turned off stays in its place, to turn on again. */
export const ReminderOff: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { event: { ...sampleEvent, remind_day_before: false } },
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Turn on day-before reminder" }));
    await expect(args.actions!.dayBefore).toHaveBeenCalledWith(sampleEvent.id, { on: true });
  },
};

/** A click on a sent message opens it, with who got it and where else it shows. */
export const SeeTheEmail: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Bring a sweater" }));
    const email = await screen.findByTitle("The email");
    await expect(within(screen.getByRole("dialog")).getByText("On the invitation.")).toBeInTheDocument();
    await waitFor(() => expect(email).toBeVisible());
  },
};

/** Changing the words a message has on the invitation. The email stays as it was. */
export const EditingAMessage: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: 'More actions for "Bring a sweater"' }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Edit" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Edit message" }));
    await expect(dialog.getByText(/Sent emails stay the same/)).toBeInTheDocument();
    await typeInto(dialog.getByRole("textbox", { name: /^Message/ }), "Bring two.");
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));
    await expect(args.actions!.editUpdate).toHaveBeenCalledWith(sampleEvent.id, "m5", expect.objectContaining({ subject: "Bring a sweater" }));
  },
};

/** A co-host who can only view sees the same timeline with nothing to change. */
export const ViewOnly: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { readOnly: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole("button", { name: /^(New message|More actions|Edit|Write)/ })).toBeNull();
    await expect(canvas.getByRole("button", { name: "Bring a sweater" })).toBeInTheDocument();
  },
};

/**
 * A co-host who can only add guests emails the ones they added, and changes
 * only their own drafts and scheduled emails. They write no messages and leave
 * Regibee's reminders alone.
 */
export const CanAddGuests: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    role: "add_guests",
    guests: sampleGuests.map((g, i) => ({ ...g, can_change: i === 0, ...(i < 2 && { invited_at: null, rsvp_status: "pending" as const }) })),
    sends: [...sampleSends, ...sampleMessageSends].map((s) => ({ ...s, can_change: s.status === "scheduled" })),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole("button", { name: /^(Edit|Turn on|Write) / })).toBeNull();
    await expect(canvas.queryByRole("button", { name: 'More actions for "Bring a sweater"' })).toBeNull();
    await userEvent.click(canvas.getByRole("button", { name: "New message" }));
    await expect(await screen.findByRole("menuitem", { name: /^Invitation/ })).toBeInTheDocument();
    await expect(screen.queryByRole("menuitem", { name: /^(Message|Sign-up reminder)/ })).toBeNull();
    await userEvent.click(screen.getByRole("menuitem", { name: /^Reminder to reply/ }));
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    // Guests by name, with no group to pick.
    await expect(dialog.queryByRole("button", { name: /Send to$/ })).toBeNull();
    await expect(dialog.getByRole("textbox", { name: "Message" })).toBeInTheDocument();
  },
};
