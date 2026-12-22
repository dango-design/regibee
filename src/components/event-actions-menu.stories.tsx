import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, screen, waitFor, within } from "storybook/test";
import { EventActionsMenu } from "./event-actions-menu";
import { typeInto } from "@/stories/type-into";
import { emailPreviewHtml } from "@/stories/email-preview-html";

const meta: Meta<typeof EventActionsMenu> = {
  title: "Components/EventActionsMenu",
  component: EventActionsMenu,
  parameters: { layout: "centered" },
  args: {
    eventId: "e1",
    isOwner: true,
    guestCount: 12,
    cancellationCount: 9,
    emailAbout: { hostName: "Sally Owens", eventTitle: "Remi's Baby Shower", eventDate: "Saturday, March 14, 2026" },
    today: "2026-02-20",
    plan: {
      date: "2026-03-14",
      guests: 12,
      coHosts: 1,
      hasMessage: true,
      hasPlace: true,
      hasPlan: true,
      hasGifts: true,
      hasSignups: false,
      hasExchange: false,
    },
    planAction: async () => ({ error: null, id: "e2" }),
    deleteAction: async () => ({ error: null }),
  },
};
export default meta;
type Story = StoryObj<typeof EventActionsMenu>;

// Opens the menu, picks an item, and waits for its dialog.
const choose =
  (item: string): Story["play"] =>
  async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "More actions" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: item }));
    // The menu's popover also has the dialog role while it fades out. Wait
    // until it's gone, so there's one dialog to find and the snapshot shows
    // only that.
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument(), { timeout: 3000 });
    const dialog = within(await screen.findByRole("dialog"));
    // In the document, not "visible": the dialog fades in, and Chromatic
    // snapshots the end of the fade.
    await expect(dialog.getByRole("heading")).toBeInTheDocument();
  };

/** "Plan it again" asks for the new date and what comes along. It starts a year later with everything. */
export const PlanAgain: Story = {
  play: async (context) => {
    await choose("Plan it again")!(context);
    const dialog = within(await screen.findByRole("dialog"));
    await expect(dialog.getByDisplayValue("2027-03-14")).toBeInTheDocument();
  },
};

/** Leaving something behind sends only what's still ticked. */
export const PlanAgainWithoutGuests: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { planAction: fn(async () => ({ error: null, id: "e2" }) as const) },
  play: async (context) => {
    await choose("Plan it again")!(context);
    const dialog = within(await screen.findByRole("dialog"));
    await context.userEvent.click(dialog.getByRole("checkbox", { name: /12 guests/ }));
    await context.userEvent.click(dialog.getByRole("button", { name: "Make the event" }));
    await expect(context.args.planAction).toHaveBeenCalledWith("e1", {
      date: "2027-03-14",
      bring: ["co_hosts", "design", "message", "place", "rsvps", "plan", "gifts"],
    });
  },
};

/** "Cancel event" shows the email guests get, with the host's note as it's typed. */
export const Cancel: Story = {
  play: async (context) => {
    await choose("Cancel event")!(context);
    const dialog = within(await screen.findByRole("dialog"));
    await typeInto(dialog.getByRole("textbox", { name: /^Note to guests/ }), "We're under the weather.");
    await waitFor(() => expect(emailPreviewHtml(dialog.getByTitle("Email preview"))).toContain("under the weather."));
  },
};

/**
 * "Delete event" asks first, and says how many guests go with it. An event
 * with guests also asks for a sentence before the button turns on.
 */
export const Delete: Story = { play: choose("Delete event") };

/** An event with no guests yet asks with the buttons alone. */
export const DeleteNewEvent: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { guestCount: 0, cancellationCount: 0 },
  play: choose("Delete event"),
};
