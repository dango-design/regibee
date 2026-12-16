import type { Meta, StoryObj } from "@storybook/react";
import type { AddressRequestView } from "@/lib/invite-page-types";
import { AddressRequestCard } from "./address-request-card";

const request: AddressRequestView = {
  id: "r1",
  name: "Alex Kim",
  email: "alex@example.com",
  status: "open",
  listTitle: "Remi & Max's Baby Registry",
  address: "Remi & Max Porter\n123 Oak Street, Apt 4B\nSan Francisco, CA 94102",
  saved: true,
};

const meta: Meta<typeof AddressRequestCard> = {
  title: "Components/AddressRequestCard",
  component: AddressRequestCard,
  parameters: { layout: "fullscreen", nextjs: { appDirectory: true } },
  args: {
    id: "r1",
    signedIn: true,
    request,
    sendAction: async () => ({ success: true }),
    declineAction: async () => ({ success: true }),
  },
};
export default meta;
type Story = StoryObj<typeof AddressRequestCard>;

// The owner has an address saved on their account, so it's one tap to send.
export const SavedAddress: Story = {};

// No address yet: type it, and save it for next time.
export const NoAddress: Story = {
  args: { request: { ...request, address: "", saved: false } },
};

export const Sent: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { request: { ...request, status: "sent" } },
};

// Turned down. The owner can still change their mind.
export const Declined: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { request: { ...request, status: "declined" } },
};

// Opened from the email before signing in: it doesn't say who asked.
export const SignedOut: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { signedIn: false, request: null },
};
