import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { MessageGuestsDialog } from "./guest-messages";
import { sampleEvent } from "@/lib/event-sample-data";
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

// A short message without the composer: to one guest from their row on the
// guest list, and to a group in the demo, which has no composer. On a real
// event, a message to a group is written in EventSendComposer.
const meta: Meta<typeof MessageGuestsDialog> = {
  title: "Components/MessageGuestsDialog",
  component: MessageGuestsDialog,
  parameters: { layout: "padded" },
  args: {
    open: true,
    onOpenChange: fn(),
    eventId: sampleEvent.id,
    eventTitle: sampleEvent.title,
    hostName: "Sally Owens",
    counts: { going: 12, going_maybe: 15, maybe: 3, pending: 3, waitlist: 0, declined: 2, not_declined: 19 },
    totals: { going: 12, going_maybe: 15, maybe: 3, pending: 5, waitlist: 0, declined: 2, not_declined: 21 },
    actions: storyHeldActions(going),
  },
};
export default meta;
type Story = StoryObj<typeof MessageGuestsDialog>;

/**
 * The host texted everyone the link, so nobody on the list has an email
 * address. A message is posted on the invitation only.
 */
export const NoEmailAddresses: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    counts: { going: 0, going_maybe: 0, maybe: 0, pending: 0, waitlist: 0, declined: 0, not_declined: 0 },
    totals: { going: 4, going_maybe: 5, maybe: 1, pending: 3, waitlist: 0, declined: 0, not_declined: 8 },
    actions: storyHeldActions([]),
  },
  play: async () => {
    const dialog = within(await screen.findByRole("dialog"));
    await expect(dialog.getByRole("button", { name: "Post on the invitation" })).toBeInTheDocument();
    await expect(dialog.getByText("None of the 4 have an email address, so they won't get it.")).toBeInTheDocument();
    // Nothing is emailed, so there's no email to show.
    await expect(dialog.queryByTitle("Email preview")).not.toBeInTheDocument();
  },
};

/** Writing to everyone going. The choices say how many guests each one reaches. */
export const WritingAMessage: Story = {
  play: async () => {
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
  play: async () => {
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
  play: async ({ args }) => {
    const dialog = within(await screen.findByRole("dialog"));
    await typeInto(dialog.getByRole("textbox", { name: /^Message/ }), "Parking is behind the building.");
    await userEvent.click(dialog.getByRole("button", { name: "Send to 12 guests" }));
    const confirm = within(await screen.findByRole("dialog", { name: "Send this message to 12 guests?" }));
    await expect(confirm.getByText("About Remi's Baby Shower")).toBeInTheDocument();
    await expect(args.actions?.hold).not.toHaveBeenCalled();
    await waitForAnimations();
  },
};

/** Sending to guests who haven't replied sends that audience. */
export const SendingToGuestsWhoHaventReplied: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { actions: storyHeldActions(pending) },
  play: async ({ args }) => {
    const dialog = within(await screen.findByRole("dialog"));
    await userEvent.click(dialog.getByRole("button", { name: /Send to$/ }));
    await userEvent.click(await screen.findByRole("option", { name: "No reply yet · 5" }));
    await typeInto(dialog.getByRole("textbox", { name: /^Message/ }), "Can you come?");
    await userEvent.click(dialog.getByRole("button", { name: "Send to 3 guests" }));
    // It asks first, naming who gets it.
    const confirm = within(await screen.findByRole("dialog", { name: "Send this message to 3 guests?" }));
    await expect(confirm.getByText("Elphaba Thropp, Glinda Upland & Boq Woodsman and Fiyero Tigelaar")).toBeInTheDocument();
    await userEvent.click(confirm.getByRole("button", { name: "Send now" }));
    await expect(args.actions?.hold).toHaveBeenCalledWith(sampleEvent.id, {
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
    actions: storyHeldActions(going.slice(0, 4)),
    tags: [
      { id: "tag-family", name: "Family" },
      { id: "tag-work", name: "Work" },
    ],
    tagCounts: {
      "tag-family": { going: 4, going_maybe: 5, maybe: 1, pending: 2, waitlist: 0, declined: 0, not_declined: 7 },
      "tag-work": { going: 0, going_maybe: 1, maybe: 1, pending: 1, waitlist: 0, declined: 1, not_declined: 2 },
    },
  },
  play: async ({ args }) => {
    const dialog = within(await screen.findByRole("dialog"));
    await userEvent.click(dialog.getByRole("button", { name: /Tag$/ }));
    await userEvent.click(await screen.findByRole("option", { name: "Family" }));
    await expect(dialog.getByText("It's emailed only to guests tagged Family. It isn't posted on the invitation.")).toBeInTheDocument();
    await typeInto(dialog.getByRole("textbox", { name: /^Message/ }), "Photo at 3.");
    await userEvent.click(dialog.getByRole("button", { name: "Send to 4 guests" }));
    const confirm = within(await screen.findByRole("dialog", { name: "Send this message to 4 guests?" }));
    await waitForAnimations();
    await userEvent.click(confirm.getByRole("button", { name: "Send now" }));
    await expect(args.actions?.hold).toHaveBeenCalledWith(sampleEvent.id, expect.objectContaining({ tagId: "tag-family" }));
    await waitFor(() => expect(args.onOpenChange).toHaveBeenCalledWith(false));
  },
};
