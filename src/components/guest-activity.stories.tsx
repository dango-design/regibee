import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { GuestActivity } from "./guest-activity";
import { sampleGuests } from "@/lib/event-sample-data";
import { guestActivity } from "@/lib/guest-activity";

const guests = sampleGuests.map((g) =>
  g.id === "g4" ? { ...g, email_opened_at: "2026-02-04T09:30:00Z", first_opened_at: "2026-02-07T20:15:00Z" } : g,
);
const comments = [
  { id: "c1", name: "Fiyero Tigelaar", body: "Is there parking nearby?", created_at: "2026-02-08T18:00:00Z", fromHost: false },
];

const meta: Meta<typeof GuestActivity> = {
  title: "Components/GuestActivity",
  component: GuestActivity,
  parameters: { layout: "padded" },
  args: { activity: guestActivity(guests, comments), timeZone: "America/Los_Angeles", onOpenGuest: fn() },
};
export default meta;
type Story = StoryObj<typeof GuestActivity>;

/** Replies, views, opened emails and comments, newest first. */
export const Default: Story = {};

/** A host set this RSVP. The line says who did it, and the guest's reply stays. */
export const ChangedByHost: Story = {
  args: {
    activity: guestActivity(
      sampleGuests.slice(0, 2).map((g, i) =>
        i === 0
          ? {
              ...g,
              rsvp_status: "no" as const,
              responded_at: "2026-02-12T17:00:00Z",
              rsvp_changes: [{ at: "2026-02-12T17:00:00Z", from: "yes", fromAt: g.responded_at, to: "no", you: true, by: "Remi" }],
            }
          : g,
      ),
    ),
  },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("RSVP changed by you")).toBeInTheDocument();
  },
};

/** Only the replies. A click on one opens that guest's details. */
export const Replies: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("radio", { name: "Replies" }));
    await expect(canvas.getAllByRole("listitem")).toHaveLength(4);
    await userEvent.click(canvas.getByRole("button", { name: /Boq Woodsman replied/ }));
    await expect(args.onOpenGuest).toHaveBeenCalledWith("g5");
  },
};
