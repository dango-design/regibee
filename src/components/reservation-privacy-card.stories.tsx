import type { Meta, StoryObj } from "@storybook/react";
import { expect, screen, userEvent, within } from "storybook/test";
import { ReservationPrivacyCard } from "./reservation-privacy-card";

const save = async () => ({ success: true as const });
// Asks first, as the server does while an event holds the list.
const setLevel = async () => ({ needsConfirm: true as const });
const load = async () => ({ error: "Not loaded in stories" });

const christmas = {
  title: "Christmas at Aunt Linda's",
  event_date: "2026-12-24",
  hosts: ["Linda"],
};

const meta: Meta<typeof ReservationPrivacyCard> = {
  title: "Components/ReservationPrivacyCard",
  component: ReservationPrivacyCard,
  decorators: [(Story) => <div className="mx-auto max-w-2xl p-4"><Story /></div>],
  args: { registryId: "reg-1", saveAction: save, levelAction: setLevel as never, loadAction: load as never, hold: null },
};
export default meta;
type Story = StoryObj<typeof ReservationPrivacyCard>;

// Every state on one page, so one snapshot catches a change to any of them.
export const AllStates: Story = {
  render: (args) => (
    <div className="flex flex-col gap-4">
      {/* A new wishlist: hidden from its owner. */}
      <ReservationPrivacyCard {...args} isOwner isPersonal privacy={{ gift_visibility: "hidden" }} />
      {/* The owner sees what's taken, but not who gave it. */}
      <ReservationPrivacyCard {...args} isOwner isPersonal privacy={{ gift_visibility: "gifted" }} />
      {/* A list managed for someone else: always everything. */}
      <ReservationPrivacyCard {...args} isOwner isPersonal privacy={{ gift_visibility: "full", for_child: true }} />
      {/* A baby registry has no "for someone else" choice. */}
      <ReservationPrivacyCard {...args} isOwner isPersonal={false} privacy={{}} />
      {/* What a co-manager sees when the owner hides reservations. */}
      <ReservationPrivacyCard {...args} isOwner={false} isPersonal privacy={{ gift_visibility: "hidden" }} />
    </div>
  ),
};

// An event holds the list, which showed everything before. Picking another
// level asks first, naming the event, its host and who gets emailed.
export const HeldByEvent: Story = {
  args: {
    isOwner: true,
    isPersonal: true,
    privacy: { gift_visibility: "hidden", event_hold: { before: "full", since: "2026-12-01T00:00:00Z" } },
    hold: { before: "full", overridden: false, events: [christmas] },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/Hidden through Dec 24 because you're in Christmas at Aunt Linda's, hosted by Linda/)).toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: /What you see/ }));
    await userEvent.click(await within(document.body).findByRole("option", { name: /What's been gifted/ }));
    await expect(await screen.findByRole("dialog", { name: "See your gifts now?" })).toBeInTheDocument();
    await expect(screen.getByText("We'll email Linda to let them know.")).toBeInTheDocument();
  },
};

// No event holds the list, but seeing more still asks first: gifts people
// already bought can't be unseen.
export const ShowMoreAsks: Story = {
  args: {
    isOwner: true,
    isPersonal: true,
    privacy: { gift_visibility: "hidden" },
    levelAction: save as never,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: /What you see/ }));
    await userEvent.click(await within(document.body).findByRole("option", { name: /What's been gifted/ }));
    await expect(await screen.findByRole("dialog", { name: "See gifts already reserved?" })).toBeInTheDocument();
    await expect(screen.getByRole("button", { name: "Show what's been gifted" })).toBeInTheDocument();
  },
};
