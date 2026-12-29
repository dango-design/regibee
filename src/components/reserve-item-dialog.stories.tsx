import type { Meta, StoryObj } from "@storybook/react";
import { expect, screen } from "storybook/test";
import { ReserveItemDialog, type GiftActions } from "./reserve-item-dialog";
import type { MyItemGift } from "@/lib/gifts";
import { leadsTo } from "@/stories/flows/flow-edges";
import { AccountOfferProvider } from "./account-prompt";
import { GiftSightProvider } from "./gift-sight-context";
import { AddressAskProvider } from "./address-ask";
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

// First screen when clicking "Gift this": shop first without any form or
// premature reservation. Lists with a shipping address let guests reserve to view it.
// The list hides gifts from its owner until after the guest's event.
const hiddenUntilParty: Story["decorators"] = [
  (Story) => (
    <GiftSightProvider
      value={{ list: { visibility: "hidden", eventTitle: "Maya's 30th Birthday", secret: false }, items: {} }}
    >
      <Story />
    </GiftSightProvider>
  ),
];

export const Reserve: Story = {
  args: { item: soundMachine, hasShippingAddress: true },
  parameters: {
    chromatic: { disableSnapshot: false },
    ...leadsTo(
      { to: "components-reserveitemdialog--returned", via: "Shop at Amazon, then come back" },
      { to: "components-reserveitemdialog--already-bought", via: "I already bought this" },
      { to: "components-reserveitemdialog--reserve-form", via: "Reserve for 24 hours" },
    ),
  },
  play: openWith(/gift this/i),
};

// Shop-first entry when the list has no shipping address, for someone who
// can't ask for it, such as the list's own manager.
export const ShopNoAddress: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    item: {
      ...soundMachine,
      external_url: "https://littlenest.example/products/swaddle",
    },
    storeName: undefined,
    hasShippingAddress: false,
  },
  play: openWith(/gift this/i),
};

const asks: Story["decorators"] = [
  (Story) => (
    <AddressAskProvider slug="remi-and-max" action={async () => ({ success: true })}>
      <Story />
    </AddressAskProvider>
  ),
];

// The list has no address: the guest can ask the owners for it.
export const AskForAddress: Story = {
  args: { item: soundMachine },
  decorators: asks,
  play: async (context) => {
    await openWith(/gift this/i)!(context);
    await context.userEvent.click(screen.getByRole("button", { name: "Ask Remi & Max for their address" }));
    await screen.findByRole("heading", { name: "Ask Remi & Max for their address" });
  },
};

// The same with no account. The form asks the guest to agree to the terms.
export const AskForAddressSignedOut: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { item: soundMachine },
  decorators: [
    (Story) => (
      <AccountOfferProvider returnTo="/r/remi-and-max-abc123">
        <AddressAskProvider slug="remi-and-max" action={async () => ({ success: true })}>
          <Story />
        </AddressAskProvider>
      </AccountOfferProvider>
    ),
  ],
  play: async (context) => {
    await AskForAddress.play!(context);
    await expect(screen.getByText(/^By sending this, you agree to our/)).toBeInTheDocument();
  },
};

// After asking, the gift says where the address will go.
export const AskedForAddress: Story = {
  args: { item: soundMachine },
  decorators: asks,
  play: async (context) => {
    await AskForAddress.play!(context);
    await context.userEvent.type(screen.getByRole("textbox", { name: /your name/i }), "Alex Kim");
    await context.userEvent.type(screen.getByRole("textbox", { name: /your email/i }), "alex@example.com");
    await context.userEvent.click(screen.getByRole("button", { name: "Ask for address" }));
    await screen.findByRole("heading", { name: "We asked Remi & Max" });
    await context.userEvent.click(screen.getByRole("button", { name: "Back to the gift" }));
    await screen.findByText(/goes to alex@example.com/);
  },
};

// Optional reservation form (reached via "Reserve for 24 hours" or "View address").
export const ReserveForm: Story = {
  parameters: {
    storyScreenshot: { skip: true },
    ...leadsTo(
      { to: "components-reserveitemdialog--buy", via: "Reserve for 24 hours" },
      { to: "email-templates--buyer-item-reserved", via: "Reserve for 24 hours", kind: "email" },
      { to: "components-reserveitemdialog--reserve", via: "Back" },
    ),
  },
  args: { item: soundMachine, hasShippingAddress: true },
  play: async (context) => {
    await openWith(/gift this/i)!(context);
    await context.userEvent.click(screen.getByRole("button", { name: /reserve for 24 hours/i }));
  },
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
    hasShippingAddress: true,
  },
  play: openWith(/gift this/i),
};

// The same item on a phone, where the dialog opens from the bottom.
export const ReserveWithPhotoOnAPhone: Story = {
  ...ReserveWithPhoto,
  globals: { viewport: { value: "mobile1" } },
};

// On the owners' store registry: store already has their address.
export const ReserveOnStoreRegistry: Story = {
  args: { item: wrap, registryStoreName: "Amazon" },
  parameters: leadsTo(
    { to: "components-reserveitemdialog--returned", via: "Shop at Amazon, then come back" },
    { to: "components-reserveitemdialog--already-bought", via: "I already bought this" },
  ),
  play: openWith(/gift this/i),
};

// Needs more than one, no store link: offers "I bought this" and "Reserve for 24 hours".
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
  play: async (context) => {
    await openWith(/gift this/i)!(context);
    await context.userEvent.click(screen.getByRole("button", { name: /reserve for 24 hours/i }));
  },
};

// Returning from the store tab without a reservation yet: asks whether they bought it.
export const Returned: Story = {
  parameters: {
    storyScreenshot: { skip: true },
    ...leadsTo(
      { to: "components-reserveitemdialog--already-bought", via: "Yes, I bought it" },
      { to: "components-reserveitemdialog--reserve-form", via: "Not yet — reserve for 24 hours" },
    ),
  },
  args: { item: soundMachine },
  play: async (context) => {
    await openWith(/gift this/i)!(context);
    const link = screen.getByRole("link", { name: /shop at amazon/i });
    link.addEventListener("click", (e) => e.preventDefault(), { once: true });
    await context.userEvent.click(link);
    document.dispatchEvent(new Event("visibilitychange"));
    await screen.findByRole("heading", { name: /did you buy the hatch/i });
  },
};

// A long item name stays inside the dialog: the title wraps and the item strip
// cuts the name off with an ellipsis.
export const ReturnedLongName: Story = {
  args: {
    item: {
      ...soundMachine,
      title: "Organic Peanut Butter Dark Chocolate Granola Clusters, Family Size Variety Pack",
    },
  },
  play: async (context) => {
    await openWith(/gift this/i)!(context);
    const link = screen.getByRole("link", { name: /shop at amazon/i });
    link.addEventListener("click", (e) => e.preventDefault(), { once: true });
    await context.userEvent.click(link);
    document.dispatchEvent(new Event("visibilitychange"));
    await screen.findByRole("heading", { name: /did you buy the organic/i });
    // Amazon may have shown a check instead of the item.
    await expect(screen.getByRole("link", { name: "Open it again" })).toHaveAttribute("href", soundMachine.external_url);
  },
};

// Back from the store on a list that hides gifts: says Maya isn't told yet.
export const ReturnedHidden: Story = {
  args: { item: soundMachine, parentName: "Maya" },
  decorators: hiddenUntilParty,
  play: async (context) => {
    await openWith(/gift this/i)!(context);
    const link = screen.getByRole("link", { name: /shop at amazon/i });
    link.addEventListener("click", (e) => e.preventDefault(), { once: true });
    await context.userEvent.click(link);
    document.dispatchEvent(new Event("visibilitychange"));
    await screen.findByText(/won't get notified, or see any message you add, until after Maya's 30th Birthday/);
  },
};

// The bought form on a list that hides gifts: the message field says when Maya reads it.
export const AlreadyBoughtHidden: Story = {
  args: { item: soundMachine, parentName: "Maya" },
  decorators: hiddenUntilParty,
  play: async (context) => {
    await openWith(/gift this/i)!(context);
    await context.userEvent.click(screen.getByRole("button", { name: /i already bought this/i }));
    await screen.findByText("Maya sees it after Maya's 30th Birthday.");
  },
};

const signedOut: Story["decorators"] = [
  (Story) => (
    <AccountOfferProvider returnTo="/r/remi-and-max-abc123">
      <Story />
    </AccountOfferProvider>
  ),
];

// A guest with no account. The form asks them to agree to the terms.
export const AlreadyBoughtSignedOut: Story = {
  args: { item: soundMachine },
  decorators: signedOut,
  play: async (context) => {
    await openWith(/gift this/i)!(context);
    await context.userEvent.click(screen.getByRole("button", { name: /i already bought this/i }));
    await expect(screen.getByText(/^By continuing, you agree to our/)).toBeInTheDocument();
  },
};

// The guest bought it (either beforehand or right after returning from the store).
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
    await context.userEvent.click(screen.getByRole("button", { name: /i already bought this/i }));
  },
};

// After reserving, or from the card's Complete gift: item summary, shipping
// address, primary store link, secondary "I bought it", and separated cancel link.
export const Buy: Story = {
  args: { item: soundMachine, gift: reserved, shippingAddress: ADDRESS },
  parameters: leadsTo(
    { to: "components-reserveitemdialog--confirm", via: "Copy address & shop at Amazon, then come back" },
    { to: "components-reserveitemdialog--cancel-from-buy", via: "Cancel reservation" },
    { to: "email-templates--buyer-item-reservation-reminder", via: "The hold is two thirds over", kind: "later" },
  ),
  play: openWith(/complete gift/i),
};

// Reserved item when the list has no shipping address yet.
export const BuyNoAddress: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    item: {
      ...soundMachine,
      external_url: "https://littlenest.example/products/swaddle",
    },
    storeName: undefined,
    gift: reserved,
  },
  play: openWith(/complete gift/i),
};

// On the owners' store registry there's no address to copy.
export const BuyOnStoreRegistry: Story = {
  parameters: {
    storyScreenshot: { skip: true },
    ...leadsTo({ to: "components-reserveitemdialog--confirm", via: "Shop at Amazon, then come back" }),
  },
  args: { item: wrap, registryStoreName: "Amazon", gift: reserved, shippingAddress: ADDRESS },
  play: openWith(/complete gift/i),
};

// Cancel reservation asks first with matching wording, and Keep reservation goes back.
export const CancelFromBuy: Story = {
  parameters: {
    storyScreenshot: { skip: true },
    ...leadsTo(
      { to: "components-reserveitemdialog--buy", via: "Keep reservation" },
      { to: "pages-public-registry-gift-giver-view--default", via: "Cancel reservation" },
    ),
  },
  args: { item: soundMachine, gift: reserved, shippingAddress: ADDRESS },
  play: async (context) => {
    await openWith(/complete gift/i)!(context);
    await context.userEvent.click(screen.getByRole("button", { name: /cancel reservation/i }));
    await screen.findByRole("heading", { name: /cancel your reservation/i });
  },
};

// Coming back from the store tab while reserved, or from "I bought it" in the email.
export const Confirm: Story = {
  args: { item: soundMachine, gift: reserved, initialStep: "confirm" },
  parameters: leadsTo(
    { to: "components-reserveitemdialog--gift-details", via: "Yes, I bought it, then View your gift" },
    { to: "email-templates--buyer-item-given", via: "Yes, I bought it", kind: "email" },
    { to: "email-templates--owner-item-given", via: "To the parents", kind: "email" },
    { to: "components-reserveitemdialog--not-yet", via: "Not yet — keep reservation" },
    { to: "components-reserveitemdialog--release", via: "Cancel reservation" },
  ),
  play: async () => {
    await screen.findByRole("dialog");
  },
};

// The list hides gifts from its owner until after the guest's event.
export const ConfirmHidden: Story = {
  args: { item: soundMachine, gift: reserved, initialStep: "confirm", parentName: "Maya" },
  decorators: hiddenUntilParty,
  play: async () => {
    await screen.findByText(/won't see your gift until the day after Maya's 30th Birthday/);
  },
};

// A signed-out guest says they bought it. Under Done, the thank-you offers a
// free account (account-prompt.tsx).
export const ThankYouSignedOut: Story = {
  args: { item: soundMachine, gift: reserved, initialStep: "confirm" },
  decorators: signedOut,
  // Closing the card is saved in the browser, so it starts open here.
  beforeEach: () => {
    localStorage.removeItem(ACCOUNT_PROMPT_CLOSED_KEY);
  },
  play: async ({ userEvent }) => {
    await screen.findByRole("dialog");
    await userEvent.click(screen.getByRole("button", { name: "Yes, I bought it" }));
    await screen.findByRole("link", { name: "Create a free account" });
  },
};

// "Not yet — keep reservation": the reservation stays until its end date.
export const NotYet: Story = {
  parameters: {
    storyScreenshot: { skip: true },
    ...leadsTo(
      { to: "email-templates--buyer-item-reservation-reminder", via: "The hold is two thirds over", kind: "later" },
      { to: "components-reserveitemdialog--release", via: "Cancel reservation" },
    ),
  },
  args: { item: soundMachine, gift: reserved, initialStep: "confirm" },
  play: async ({ userEvent }) => {
    await screen.findByRole("dialog");
    await userEvent.click(screen.getByRole("button", { name: /not yet/i }));
  },
};

// The card's Cancel button, or "Cancel reservation".
export const Release: Story = {
  parameters: {
    storyScreenshot: { skip: true },
    ...leadsTo({ to: "pages-public-registry-gift-giver-view--default", via: "Cancel reservation" }),
  },
  args: { item: soundMachine, gift: reserved },
  play: openWith(/^cancel$/i),
};

// The guest's confirmation was over a sending limit, so the dialog doesn't promise one.
export const ReservedWithNoEmail: Story = {
  args: {
    item: soundMachine,
    hasShippingAddress: true,
    actions: {
      ...mockActions,
      reserve: async () => ({
        success: true,
        purchaseId: "p1",
        status: "reserved",
        reservedUntil: RESERVED_UNTIL,
        shippingAddress: ADDRESS,
        confirmationSkipped: true,
      }),
    },
  },
  play: async (context) => {
    await openWith(/gift this/i)!(context);
    await context.userEvent.click(screen.getByRole("button", { name: /reserve for 24 hours/i }));
    await context.userEvent.type(screen.getByLabelText(/your name/i), "Alex Kim");
    await context.userEvent.type(screen.getByLabelText(/your email/i), "alex@example.com");
    await context.userEvent.click(screen.getByRole("button", { name: /reserve for 24 hours/i }));
    await screen.findByText(/couldn't email you a confirmation/i);
  },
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
    { to: "components-reserveitemdialog--reserve", via: "Gift this" },
    { to: "pages-public-registry-gift-giver-view--default", via: "Close" },
  ),
  play: async () => {
    await screen.findByRole("dialog");
  },
};

// The dialog in dark mode, over a dark page.
export const DarkReserve: Story = {
  args: { item: soundMachine, hasShippingAddress: true },
  parameters: { theme: "dark" },
  play: openWith(/gift this/i),
};
