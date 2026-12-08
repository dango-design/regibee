import type { Meta, StoryObj } from "@storybook/react";
import { screen } from "storybook/test";
import { ReserveItemDialog, type GiftActions } from "./reserve-item-dialog";
import type { MyItemGift } from "@/lib/gifts";
import { leadsTo } from "@/stories/flows/flow-edges";
import { AccountOfferProvider } from "./account-prompt";
import { ACCOUNT_PROMPT_CLOSED_KEY } from "@/lib/account-prompt";

// A fixed end date keeps the snapshots the same from day to day. Noon UTC
// shows the same date in any time zone the snapshot browser uses.
const RESERVED_UNTIL = "2026-11-15T12:00:00Z";
const ADDRESS = "123 Main St\nApt 4B\nSan Francisco, CA 94102";

const mockActions: GiftActions = {
  reserve: async (formData) => {
    await new Promise((r) => setTimeout(r, 400));
    const bought = formData.get("alreadyBought") === "1";
    return {
      success: true,
      purchaseId: "p1",
      status: bought ? "purchased" : "reserved",
      reservedUntil: bought ? null : RESERVED_UNTIL,
      shippingAddress: ADDRESS,
    };
  },
  confirm: async () => ({}),
  release: async () => ({}),
};

const soundMachine = {
  id: "1",
  title: "Hatch Rest+ Sound Machine",
  price: 69.99,
  quantity_needed: 1,
  quantity_fulfilled: 0,
  external_url: "https://www.amazon.com/dp/B07WFXGNGB",
};

// On the owners' own Amazon registry.
const wrap = {
  id: "3",
  title: "Solly Baby Wrap",
  price: 74,
  quantity_needed: 1,
  quantity_fulfilled: 0,
  external_url: "https://www.amazon.com/dp/B0EXAMPLE?colid=EXAMPLE&coliid=EXAMPLE&psc=1",
};

const reserved: MyItemGift = {
  purchaseId: "p1",
  status: "reserved",
  reservedUntil: RESERVED_UNTIL,
  quantity: 1,
};

const meta: Meta<typeof ReserveItemDialog> = {
  title: "Components/ReserveItemDialog",
  component: ReserveItemDialog,
  parameters: { layout: "centered" },
  args: {
    actions: mockActions,
    parentName: "Remi & Max",
    storeName: "Amazon",
  },
};
export default meta;
type Story = StoryObj<typeof ReserveItemDialog>;

// The dialog starts closed. Open it from the card's button so the snapshot
// shows what's inside.
const openWith =
  (name: RegExp): Story["play"] =>
  async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name }));
    await screen.findByRole("dialog");
  };

// Your details and one button. Reserving holds the item for 24 hours and shows
// the address. "See it" opens the store page.
export const Reserve: Story = {
  args: { item: soundMachine },
  parameters: { chromatic: { disableSnapshot: false }, ...leadsTo(
    { to: "components-reserveitemdialog--buy", via: "Reserve and buy" },
    { to: "email-templates--buyer-item-reserved", via: "Reserve and buy", kind: "email" },
    { to: "components-reserveitemdialog--already-bought", via: "Already bought it?" },
  ) },
  play: openWith(/gift this/i),
};

// An item with a photo keeps showing it in the dialog, with the price and
// store under it.
export const ReserveWithPhoto: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    item: {
      id: "5",
      title: "Glass Baby Bottles, 4 Pack",
      price: 34.99,
      quantity_needed: 1,
      quantity_fulfilled: 0,
      external_url: "https://www.amazon.com/dp/B0EXAMPLE3",
      image_url: "/hero/bottle.svg",
    },
  },
  play: openWith(/gift this/i),
};

// The same item on a phone, where the dialog opens from the bottom.
export const ReserveWithPhotoOnAPhone: Story = {
  ...ReserveWithPhoto,
  globals: { viewport: { value: "mobile1" } },
};

// On the owners' store registry, the one button also opens the store, which
// has their address.
export const ReserveOnStoreRegistry: Story = {
  args: { item: wrap, registryStoreName: "Amazon" },
  parameters: leadsTo(
    { to: "components-reserveitemdialog--buy-on-store-registry", via: "Reserve and buy at Amazon" },
    { to: "email-templates--buyer-item-reserved-on-store-registry", via: "Reserve and buy at Amazon", kind: "email" },
  ),
  play: openWith(/gift this/i),
};

// Needs more than one, so the form adds a quantity field. No store link.
export const ReserveMultiQuantity: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    item: {
      id: "2",
      title: "Fitted Crib Sheets (Organic Cotton)",
      price: 24.99,
      quantity_needed: 4,
      quantity_fulfilled: 1,
    },
    storeName: undefined,
  },
  play: openWith(/gift this/i),
};

// The guest bought it before coming to the registry.
export const AlreadyBought: Story = {
  parameters: {
    storyScreenshot: { skip: true },
    ...leadsTo(
      { to: "components-reserveitemdialog--gift-details", via: "Mark as bought, then View your gift" },
      { to: "email-templates--buyer-item-given", via: "Mark as bought", kind: "email" },
      { to: "email-templates--owner-item-given", via: "To the parents", kind: "email" },
      { to: "components-reserveitemdialog--reserve", via: "Back" },
    ),
  },
  args: { item: soundMachine },
  play: async (context) => {
    await openWith(/gift this/i)!(context);
    await context.userEvent.click(screen.getByRole("button", { name: /already bought it/i }));
  },
};

// After reserving, or from the card's Finish gift: the address, and one
// button that copies it and opens the store. The reserved notice has a quiet
// Cancel reservation button, for a guest who didn't mean to reserve.
export const Buy: Story = {
  args: { item: soundMachine, gift: reserved, shippingAddress: ADDRESS },
  parameters: leadsTo(
    { to: "components-reserveitemdialog--confirm", via: "Copy address and open the store, then come back" },
    { to: "components-reserveitemdialog--cancel-from-buy", via: "Cancel reservation" },
    { to: "email-templates--buyer-item-reservation-reminder", via: "Finish later, and don't come back", kind: "later" },
  ),
  play: openWith(/finish gift/i),
};

// On the owners' store registry there's no address to copy.
export const BuyOnStoreRegistry: Story = {
  parameters: {
    storyScreenshot: { skip: true },
    ...leadsTo({ to: "components-reserveitemdialog--confirm", via: "Buy at Amazon, then come back" }),
  },
  args: { item: wrap, registryStoreName: "Amazon", gift: reserved, shippingAddress: ADDRESS },
  play: openWith(/finish gift/i),
};

// Cancel reservation asks first, and Keep it goes back to the buy step.
export const CancelFromBuy: Story = {
  parameters: {
    storyScreenshot: { skip: true },
    ...leadsTo(
      { to: "components-reserveitemdialog--buy", via: "Keep it" },
      { to: "pages-public-registry-gift-giver-view--default", via: "Release gift" },
    ),
  },
  args: { item: soundMachine, gift: reserved, shippingAddress: ADDRESS },
  play: async (context) => {
    await openWith(/finish gift/i)!(context);
    await context.userEvent.click(screen.getByRole("button", { name: /cancel reservation/i }));
    await screen.findByRole("heading", { name: /release the hatch/i });
  },
};

// Coming back from the store tab, or from "I bought it" in the email.
export const Confirm: Story = {
  args: { item: soundMachine, gift: reserved, initialStep: "confirm" },
  parameters: leadsTo(
    { to: "components-reserveitemdialog--gift-details", via: "Yes, I bought it, then View your gift" },
    { to: "email-templates--buyer-item-given", via: "Yes, I bought it", kind: "email" },
    { to: "email-templates--owner-item-given", via: "To the parents", kind: "email" },
    { to: "components-reserveitemdialog--not-yet", via: "Not yet" },
    { to: "components-reserveitemdialog--release", via: "I'm not getting it" },
  ),
  play: async () => {
    await screen.findByRole("dialog");
  },
};

// A signed-out guest says they bought it. Under Done, the thank-you offers a
// free account (account-prompt.tsx).
export const ThankYouSignedOut: Story = {
  args: { item: soundMachine, gift: reserved, initialStep: "confirm" },
  decorators: [
    (Story) => (
      <AccountOfferProvider returnTo="/r/remi-and-max-abc123">
        <Story />
      </AccountOfferProvider>
    ),
  ],
  // Closing the card is saved in the browser, so it starts open here.
  beforeEach: () => {
    localStorage.removeItem(ACCOUNT_PROMPT_CLOSED_KEY);
  },
  play: async ({ userEvent }) => {
    await screen.findByRole("dialog");
    await userEvent.click(screen.getByRole("button", { name: "Yes, I bought it" }));
    await screen.findByRole("link", { name: "Make a free account" });
  },
};

// "Not yet": the reservation stays until its end date.
export const NotYet: Story = {
  parameters: {
    storyScreenshot: { skip: true },
    ...leadsTo(
      { to: "email-templates--buyer-item-reservation-reminder", via: "The hold is two thirds over", kind: "later" },
      { to: "components-reserveitemdialog--release", via: "I'm not getting it" },
    ),
  },
  args: { item: soundMachine, gift: reserved, initialStep: "confirm" },
  play: async ({ userEvent }) => {
    await screen.findByRole("dialog");
    await userEvent.click(screen.getByRole("button", { name: /not yet/i }));
  },
};

// The card's Release button, or "I'm not getting it".
export const Release: Story = {
  parameters: {
    storyScreenshot: { skip: true },
    ...leadsTo({ to: "pages-public-registry-gift-giver-view--default", via: "Release gift" }),
  },
  args: { item: soundMachine, gift: reserved },
  play: openWith(/^release$/i),
};

// After confirming, the card offers the gift's details, with a way to undo it.
export const GiftDetails: Story = {
  args: {
    item: { ...soundMachine, quantity_fulfilled: 1 },
    gift: { ...reserved, status: "purchased", reservedUntil: null },
    shippingAddress: ADDRESS,
  },
  parameters: leadsTo({ to: "components-reserveitemdialog--release", via: "Undo this gift" }),
  play: openWith(/view your gift/i),
};

// From an email link after the reservation ran out.
export const Ended: Story = {
  args: { item: soundMachine, initialStep: "ended" },
  parameters: leadsTo(
    { to: "components-reserveitemdialog--reserve", via: "Reserve it again" },
    { to: "pages-public-registry-gift-giver-view--default", via: "Close" },
  ),
  play: async () => {
    await screen.findByRole("dialog");
  },
};

// The dialog in dark mode, over a dark page.
export const DarkReserve: Story = {
  args: { item: soundMachine },
  parameters: { theme: "dark" },
  play: openWith(/gift this/i),
};
