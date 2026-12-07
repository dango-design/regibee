import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { EventSendComposer } from "./event-send-composer";
import { sampleEvent, sampleGuests, sampleSendSetup } from "@/lib/event-sample-data";
import { PHONE_MODES } from "@/stories/viewports";
import { leadsTo } from "@/stories/flows/flow-edges";

// The composer opens with the guests the host picked on the guest list:
// Fiyero (invited already), Madame Morrible (not sent anything yet) and
// Doctor Dillamond, who has no email address.
const meta: Meta<typeof EventSendComposer> = {
  title: "Components/EventSendComposer",
  component: EventSendComposer,
  parameters: { layout: "fullscreen" },
  args: {
    open: true,
    onOpenChange: fn(),
    eventId: sampleEvent.id,
    guests: sampleGuests,
    setup: sampleSendSetup,
    start: { kind: "invitation", guestIds: ["g4", "g6", "g7"] },
    replyToEmail: "linda@example.com",
    actions: {
      send: fn(async () => ({ error: null, sendId: "s9", sendAt: "2026-02-28T18:00:10Z", guests: 2, emails: 2 })),
      deliver: fn(async () => ({ error: null, sent: 2, emails: 2 })),
      cancel: fn(async () => ({ error: null })),
      saveDraft: fn(async () => ({ error: null, sendId: "s9" })),
    },
  },
};
export default meta;
type Story = StoryObj<typeof EventSendComposer>;

/** The invitation, with the uploaded picture on top, and why one guest is skipped. */
export const Default: Story = {
  parameters: { chromatic: { disableSnapshot: false }, ...leadsTo(
    { to: "components-eventsendcomposer--sending", via: "Send invitation to 2 guests" },
  ) },
  play: async () => {
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    await waitFor(() => expect(dialog.getByText("1 has no email address. Text them their link instead.")).toBeVisible());
    await waitFor(() => expect(dialog.getByRole("button", { name: "Send invitation to 2 guests" })).toBeVisible());
  },
};

/** A save the date: no reply-by line, no gift line and no button choice. */
export const SaveTheDate: Story = {
  args: { start: { kind: "save_the_date", guestIds: ["g4", "g6"] } },
  play: async () => {
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    await expect(dialog.queryByRole("checkbox", { name: /Please reply by/ })).toBeNull();
    await waitFor(() => expect(dialog.getByRole("button", { name: "Send save the date to 2 guests" })).toBeVisible());
  },
};

/** Sending later: a day and an hour. */
export const Later: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async () => {
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    await userEvent.click(dialog.getByRole("radio", { name: "Later" }));
    await waitFor(() => expect(dialog.getByRole("button", { name: "Schedule" })).toBeVisible());
    await waitFor(() => expect(dialog.getByText("It goes out within the hour after.")).toBeVisible());
  },
};

/** Send saves it with the host's choices, then the page waits for Undo. */
export const Sending: Story = {
  parameters: {
    storyScreenshot: { skip: true },
    ...leadsTo(
      { to: "email-templates--event-invitation-from-composer", via: "When the 10 seconds to undo are up", kind: "email" },
    ),
  },
  play: async ({ args }) => {
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    await userEvent.click(dialog.getByRole("checkbox", { name: /Please reply by/ }));
    await userEvent.click(dialog.getByRole("button", { name: "Send invitation to 2 guests" }));
    await expect(args.actions!.send).toHaveBeenCalledWith(
      sampleEvent.id,
      expect.objectContaining({
        kind: "invitation",
        guestIds: ["g4", "g6", "g7"],
        sendAt: null,
        content: expect.objectContaining({ replyBy: false }),
      }),
    );
  },
};

/** On a phone, Edit and Preview take turns. */
export const Phone: Story = {
  globals: { viewport: { value: "mobile1" } },
  parameters: { chromatic: { modes: PHONE_MODES } },
  play: async () => {
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    await userEvent.click(dialog.getByRole("radio", { name: "Preview" }));
    await waitFor(() => expect(dialog.getByTitle("Email preview")).toBeVisible());
  },
};
