import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { EventSendComposer } from "./event-send-composer";
import { sampleEvent, sampleGuests, sampleSendSetup } from "@/lib/event-sample-data";
import { PHONE_MODES } from "@/stories/viewports";
import { leadsTo } from "@/stories/flows/flow-edges";
import { waitForAnimations } from "@/stories/settle";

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
      sendTest: fn(async () => ({ error: null, to: "linda@example.com" })),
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

/** Every line of the email can say something else. The preview follows, and empty fields keep the usual words. */
export const TheirOwnWords: Story = {
  play: async ({ args }) => {
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    await userEvent.type(dialog.getByRole("textbox", { name: "From" }), "Remi&Max 🍼");
    await expect(dialog.getByText('Guests see "Remi&Max 🍼 via Regibee".')).toBeVisible();
    await userEvent.click(dialog.getByRole("button", { name: "Change other words" }));
    await expect(dialog.getByRole("textbox", { name: "Line above the title" })).toHaveAttribute(
      "placeholder",
      "Remi&Max 🍼 invited you",
    );
    await expect(dialog.getByRole("textbox", { name: "Link to gifts" })).toHaveAttribute("placeholder", "See the registry");
    await userEvent.type(dialog.getByRole("textbox", { name: "Title" }), "Come meet the bump");
    const preview = dialog.getByTitle("Email preview");
    await waitFor(() => expect(preview.getAttribute("srcdoc")).toContain("Come meet the bump"));
    await expect(preview.getAttribute("srcdoc")).toContain("Remi&amp;Max 🍼 invited you");
    await expect(args.actions!.send).not.toHaveBeenCalled();
  },
};

/** A line the host doesn't want can be left out, and put back. */
export const LinesLeftOut: Story = {
  args: {
    setup: {
      ...sampleSendSetup,
      context: { ...sampleSendSetup.context, hasExtras: true },
      details: {
        ...sampleSendSetup.details,
        signup: { title: "Food", mealTrain: false },
        exchange: { kind: "draw" },
      },
    },
  },
  play: async () => {
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    // Focusing a button scrolls the dialog, so let it finish opening first.
    await waitForAnimations();
    const preview = dialog.getByTitle("Email preview");
    await expect(preview.getAttribute("srcdoc")).toContain("join when you RSVP.");
    await userEvent.click(dialog.getByRole("button", { name: "Change other words" }));
    await userEvent.click(dialog.getByRole("button", { name: "Leave out: Gift exchange line" }));
    await waitFor(() => expect(preview.getAttribute("srcdoc")).not.toContain("join when you RSVP."));
    await expect(preview.getAttribute("srcdoc")).toContain("bring when you RSVP.");
    await expect(dialog.getByRole("checkbox", { name: "Gift exchange" })).not.toBeChecked();
    await expect(dialog.queryByRole("textbox", { name: "Gift exchange line" })).toBeNull();

    // Put back, then left out again with the line above the title.
    await userEvent.click(dialog.getByRole("button", { name: "Add: Gift exchange line" }));
    await waitFor(() => expect(preview.getAttribute("srcdoc")).toContain("join when you RSVP."));
    await userEvent.click(dialog.getByRole("button", { name: "Leave out: Gift exchange line" }));
    await userEvent.click(dialog.getByRole("button", { name: "Leave out: Line above the title" }));
    await waitFor(() => expect(preview.getAttribute("srcdoc")).not.toContain("invited you</p>"));
  },
};

/** Before the event has any guests, the host can write it and send a test, here to a co-host. */
export const NoGuestsYet: Story = {
  args: { guests: [], start: { kind: "invitation", guestIds: [] } },
  play: async ({ args }) => {
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    // Focusing a field scrolls the dialog, so let it finish opening first.
    await waitForAnimations();
    await expect(dialog.getByRole("button", { name: "Send invitation" })).toBeDisabled();
    await userEvent.type(dialog.getByRole("textbox", { name: "Subject" }), "Tea and cake");
    await userEvent.click(dialog.getByRole("button", { name: "Send a test" }));
    const to = dialog.getByRole("textbox", { name: "Send a test to" });
    // It starts with the host's own address.
    await expect(to).toHaveValue("linda@example.com");
    await userEvent.clear(to);
    await waitFor(() => expect(dialog.getByRole("button", { name: "Send test" })).toBeDisabled());
    await userEvent.type(to, "elphaba@example.com");
    await userEvent.click(dialog.getByRole("button", { name: "Send test" }));
    await expect(args.actions!.sendTest).toHaveBeenCalledWith(
      sampleEvent.id,
      expect.objectContaining({
        kind: "invitation",
        content: expect.objectContaining({ subject: "Tea and cake" }),
        to: "elphaba@example.com",
      }),
    );
    // Sending closes the field. Open it again, for the picture.
    await waitFor(() => expect(dialog.queryByRole("textbox", { name: "Send a test to" })).toBeNull());
    await userEvent.click(dialog.getByRole("button", { name: "Send a test" }));
    await expect(dialog.getByRole("textbox", { name: "Send a test to" })).toBeVisible();
    await expect(args.actions!.saveDraft).not.toHaveBeenCalled();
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
