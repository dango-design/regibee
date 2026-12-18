import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { GuestMessages } from "./guest-messages";
import { sampleEvent, sampleGuests } from "@/lib/event-sample-data";
import type { EventMessage } from "@/lib/event-updates";
import { typeInto } from "@/stories/type-into";
import { emailPreviewHtml } from "@/stories/email-preview-html";
import { storyHeldActions } from "@/stories/held-actions";
import { waitForAnimations } from "@/stories/settle";

// Who each message reaches, as the server names them: one name per email.
const going = [
  "Elphaba Thropp",
  "Glinda Upland & Boq Woodsman",
  "Fiyero Tigelaar",
  "Nessarose Thropp",
  "Madame Morrible",
  "Doctor Dillamond",
  "Shiz Roommate",
  "Chistery Monkey",
  "Frexspar Thropp",
  "Melena Thropp",
  "Avaric Tenmeadows",
  "Pfannee Uplands",
];
const pending = ["Elphaba Thropp", "Glinda Upland & Boq Woodsman", "Fiyero Tigelaar"];

const messages: EventMessage[] = [
  {
    id: "m5",
    event_id: sampleEvent.id,
    sent_by: sampleEvent.owner_id,
    kind: "message",
    audience: "guest",
    guest_id: "g2",
    guest_name: "Elphaba Thropp",
    subject: "About Remi's Baby Shower",
    body: "Hope you can make it! Let me know if you can come.",
    recipients: 1,
    created_at: "2026-03-10T19:00:00Z",
  },
  {
    id: "m3",
    event_id: sampleEvent.id,
    sent_by: null,
    kind: "reminder",
    audience: "going",
    subject: "Tomorrow: Remi's Baby Shower",
    body: null,
    recipients: 12,
    created_at: "2026-03-13T15:00:00Z",
  },
  {
    id: "m2",
    event_id: sampleEvent.id,
    sent_by: sampleEvent.owner_id,
    kind: "change",
    audience: "not_declined",
    subject: "New time: Remi's Baby Shower",
    body: "New time. It's now Saturday, March 14, 2026, 3:30 PM PDT.",
    recipients: 18,
    created_at: "2026-03-05T19:00:00Z",
  },
  {
    id: "m1",
    event_id: sampleEvent.id,
    sent_by: sampleEvent.owner_id,
    kind: "message",
    audience: "going",
    subject: "Parking for Saturday",
    body: "Parking on Sunnyside fills up fast.",
    recipients: 2,
    guest_ids: ["g1", "g5"],
    created_at: "2026-03-01T19:00:00Z",
  },
];

// Each update on the invitation has a "…" menu with Edit and Delete.
const choose = async (canvas: ReturnType<typeof within>, subject: string | RegExp, action: "Edit" | "Delete") => {
  const name = typeof subject === "string" ? `More actions for "${subject}"` : subject;
  await userEvent.click(canvas.getByRole("button", { name }));
  await userEvent.click(await screen.findByRole("menuitem", { name: action }));
};

const meta: Meta<typeof GuestMessages> = {
  title: "Components/GuestMessages",
  component: GuestMessages,
  parameters: { layout: "padded" },
  args: {
    eventId: sampleEvent.id,
    eventTitle: sampleEvent.title,
    hostName: "Sally Owens",
    counts: { going: 12, going_maybe: 15, maybe: 3, pending: 3, waitlist: 0, declined: 2, not_declined: 19 },
    totals: { going: 12, going_maybe: 15, maybe: 3, pending: 5, waitlist: 0, declined: 2, not_declined: 21 },
    messages,
    guests: sampleGuests,
    remindDayBefore: true,
    canChangeReminder: true,
    messageActions: storyHeldActions(going),
    editAction: fn(async () => ({ error: null })),
    deleteAction: fn(async () => ({ error: null })),
  },
  decorators: [
    (Story) => (
      <div className="max-w-5xl">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof GuestMessages>;

/**
 * What went out: a message, the email about a new time, and the day-before
 * reminder, each with its words. The two on the invitation have a "…" menu
 * to edit or delete them.
 */
export const WithHistory: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole("button", { name: /^More actions for / })).toHaveLength(3);
    await expect(canvas.getByText("Elphaba Thropp")).toBeInTheDocument();
    await expect(canvas.getByText("Glinda Upland and Boq Woodsman")).toBeInTheDocument();
    // From before names were kept: the group, and how many.
    await expect(canvas.getByText("Everyone who hasn't said no · 18 guests")).toBeInTheDocument();
  },
};

/** The "…" menu on an update. */
export const UpdateMenu: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: 'More actions for "Parking for Saturday"' }));
    await expect(await screen.findByRole("menuitem", { name: "Edit" })).toBeInTheDocument();
    await expect(screen.getByRole("menuitem", { name: "Delete" })).toBeInTheDocument();
  },
};

/** Changing the words of a message that was already emailed. */
export const EditingAMessage: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await choose(canvas, "Parking for Saturday", "Edit");
    const dialog = within(await screen.findByRole("dialog"));
    await expect(dialog.getByText(/Sent emails stay the same/)).toBeInTheDocument();
    await expect(dialog.getByRole("textbox", { name: /^Message/ })).toHaveValue("Parking on Sunnyside fills up fast.");
  },
};

/** Saving sends the new subject and message. */
export const SavingAnEdit: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await choose(canvas, "Parking for Saturday", "Edit");
    const dialog = within(await screen.findByRole("dialog"));
    const message = dialog.getByRole("textbox", { name: /^Message/ });
    await typeInto(message, "Park on Rose Street.", { replace: true });
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));
    await expect(args.editAction).toHaveBeenCalledWith(sampleEvent.id, "m1", {
      subject: "Parking for Saturday",
      body: "Park on Rose Street.",
    });
  },
};

/** The line about a new time has no subject to edit, only the line. */
export const EditingAChange: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await choose(canvas, /^More actions for "New time/, "Edit");
    const dialog = within(await screen.findByRole("dialog"));
    await expect(dialog.getByRole("textbox", { name: /^What changed/ })).toHaveValue(
      "New time. It's now Saturday, March 14, 2026, 3:30 PM PDT.",
    );
    await expect(dialog.queryByRole("textbox", { name: /^Subject/ })).not.toBeInTheDocument();
  },
};

/** Deleting asks first. It says where the message goes from, and that the emails stay. */
export const DeletingAnUpdate: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await choose(canvas, "Parking for Saturday", "Delete");
    const dialog = within(await screen.findByRole("dialog"));
    await expect(dialog.getByText("This message will be removed from the invitation. Sent emails can't be deleted.")).toBeInTheDocument();
    await userEvent.click(dialog.getByRole("button", { name: "Delete message" }));
    await expect(args.deleteAction).toHaveBeenCalledWith(sampleEvent.id, "m1");
  },
};

/**
 * Everyone who answered did so after the new time, so nobody sees its line on
 * the invitation. It has no Edit, and Delete says it only leaves this list.
 */
export const AnUpdateNobodySees: Story = {
  args: {
    messages: messages.filter((m) => m.kind === "change"),
    guests: sampleGuests.map((g) => (g.responded_at ? { ...g, responded_at: "2026-03-08T17:00:00Z" } : g)),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Not on the invitation now")).toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: /^More actions for "New time/ }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Delete" }));
    await expect(await screen.findByText(/^No guest sees this update on the invitation now/)).toBeInTheDocument();
  },
};

/** A click on a message opens the email, with who got it. */
export const SeeTheEmail: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Parking for Saturday" }));
    const dialog = within(await screen.findByRole("dialog"));
    await expect(dialog.getByTitle("The email")).toHaveAttribute("srcdoc", expect.stringContaining("Parking on Sunnyside"));
    await expect(dialog.getByText("Glinda Upland")).toBeInTheDocument();
  },
};

/** Nothing sent yet, and the host turned the reminder off. */
export const NothingSentYet: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { messages: [], remindDayBefore: false },
};

/**
 * The host texted everyone the link, so nobody on the list has an email
 * address. A message is posted on the invitation only.
 */
export const NoEmailAddresses: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    counts: { going: 0, going_maybe: 0, maybe: 0, pending: 0, waitlist: 0, declined: 0, not_declined: 0 },
    totals: { going: 4, going_maybe: 5, maybe: 1, pending: 3, waitlist: 0, declined: 0, not_declined: 8 },
    messages: [
      {
        id: "m4",
        event_id: sampleEvent.id,
        sent_by: sampleEvent.owner_id,
        kind: "message",
        audience: "going",
        subject: "Parking for Saturday",
        body: "Park on Rose Street and come in through the side gate.",
        recipients: 0,
        created_at: "2026-03-12T02:30:00Z",
      },
    ],
    messageActions: storyHeldActions([]),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/nobody by email/)).toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: "Message guests" }));
    const dialog = within(await screen.findByRole("dialog"));
    await expect(dialog.getByRole("button", { name: "Post on the invitation" })).toBeInTheDocument();
    await expect(dialog.getByText("None of the 4 have an email address, so they won't get it.")).toBeInTheDocument();
    // Nothing is emailed, so there's no email to show.
    await expect(dialog.queryByTitle("Email preview")).not.toBeInTheDocument();
  },
};

/** Writing to everyone going. The choices say how many guests each one reaches. */
export const WritingAMessage: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Message guests" }));
    const dialog = within(await screen.findByRole("dialog"));
    // In the document, not "visible": the dialog fades in, and Chromatic
    // snapshots the end of the fade.
    await expect(dialog.getByRole("button", { name: "Send to 12 guests" })).toBeInTheDocument();
    // The email shows what's typed, as guests get it.
    await typeInto(dialog.getByRole("textbox", { name: /^Message/ }), "Parking is behind the building.");
    await waitFor(() => expect(emailPreviewHtml(dialog.getByTitle("Email preview"))).toContain("Parking is behind the building."));
  },
};

/**
 * Writing to guests who haven't replied. Two of the five were invited by
 * text and have no email address, so the dialog says three will get it. The
 * message shows only on those guests' own links.
 */
export const WritingToGuestsWhoHaventReplied: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Message guests" }));
    const dialog = within(await screen.findByRole("dialog"));
    await userEvent.click(dialog.getByRole("button", { name: /Send to$/ }));
    await userEvent.click(await screen.findByRole("option", { name: "No reply yet · 5" }));
    await expect(dialog.getByText("2 of them have no email address, so they won't get it.")).toBeInTheDocument();
    await expect(dialog.getByText(/see it on their own invitations/)).toBeInTheDocument();
    await expect(dialog.getByRole("button", { name: "Send to 3 guests" })).toBeInTheDocument();
  },
};

/** Send asks first, naming who each email goes to. A child shows with the parent it reaches through. */
export const AskingFirst: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Message guests" }));
    const dialog = within(await screen.findByRole("dialog"));
    await typeInto(dialog.getByRole("textbox", { name: /^Message/ }), "Parking is behind the building.");
    await userEvent.click(dialog.getByRole("button", { name: "Send to 12 guests" }));
    const confirm = within(await screen.findByRole("dialog", { name: "Send this message to 12 guests?" }));
    await expect(confirm.getByText("About Remi's Baby Shower")).toBeInTheDocument();
    await expect(args.messageActions?.hold).not.toHaveBeenCalled();
    await waitForAnimations();
  },
};

/** Sending to guests who haven't replied sends that audience. */
export const SendingToGuestsWhoHaventReplied: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { messageActions: storyHeldActions(pending) },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Message guests" }));
    const dialog = within(await screen.findByRole("dialog"));
    await userEvent.click(dialog.getByRole("button", { name: /Send to$/ }));
    await userEvent.click(await screen.findByRole("option", { name: "No reply yet · 5" }));
    await typeInto(dialog.getByRole("textbox", { name: /^Message/ }), "Can you come?");
    await userEvent.click(dialog.getByRole("button", { name: "Send to 3 guests" }));
    // It asks first, naming who gets it.
    const confirm = within(await screen.findByRole("dialog", { name: "Send this message to 3 guests?" }));
    await expect(confirm.getByText("Elphaba Thropp, Glinda Upland & Boq Woodsman and Fiyero Tigelaar")).toBeInTheDocument();
    await userEvent.click(confirm.getByRole("button", { name: "Send now" }));
    await expect(args.messageActions?.hold).toHaveBeenCalledWith(sampleEvent.id, {
      audience: "pending",
      subject: "About Remi's Baby Shower",
      body: "Can you come?",
    });
  },
};

/**
 * Writing to the guests with a tag: "Family" who are going. The counts are
 * theirs, and the message is emailed only, not posted on the invitation.
 */
export const MessagingATag: Story = {
  args: {
    messageActions: storyHeldActions(going.slice(0, 4)),
    tags: [
      { id: "tag-family", name: "Family" },
      { id: "tag-work", name: "Work" },
    ],
    tagCounts: {
      "tag-family": { going: 4, going_maybe: 5, maybe: 1, pending: 2, waitlist: 0, declined: 0, not_declined: 7 },
      "tag-work": { going: 0, going_maybe: 1, maybe: 1, pending: 1, waitlist: 0, declined: 1, not_declined: 2 },
    },
    messages: [
      {
        id: "m4",
        event_id: sampleEvent.id,
        sent_by: sampleEvent.owner_id,
        kind: "message",
        audience: "going",
        subject: "Family photo at 3",
        body: "We'll take the family photo by the fountain at 3.",
        recipients: 4,
        tag_name: "Family",
        created_at: "2026-03-08T19:00:00Z",
      },
      ...messages,
    ],
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    // A message to a tag isn't on the invitation, so it has no Edit or Delete.
    await expect(canvas.queryByRole("button", { name: 'More actions for "Family photo at 3"' })).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: "Message guests" }));
    const dialog = within(await screen.findByRole("dialog"));
    await userEvent.click(dialog.getByRole("button", { name: /Tag$/ }));
    await userEvent.click(await screen.findByRole("option", { name: "Family" }));
    await expect(dialog.getByText("It's emailed only to guests tagged Family. It isn't posted on the invitation.")).toBeInTheDocument();
    await typeInto(dialog.getByRole("textbox", { name: /^Message/ }), "Photo at 3.");
    await userEvent.click(dialog.getByRole("button", { name: "Send to 4 guests" }));
    const confirm = within(await screen.findByRole("dialog", { name: "Send this message to 4 guests?" }));
    await waitForAnimations();
    await userEvent.click(confirm.getByRole("button", { name: "Send now" }));
    await expect(args.messageActions?.hold).toHaveBeenCalledWith(sampleEvent.id, expect.objectContaining({ tagId: "tag-family" }));
    // Both dialogs close, and focus goes back to the button that opened them.
    await waitFor(() => expect(canvas.getByRole("button", { name: "Message guests" })).toHaveFocus());
  },
};
