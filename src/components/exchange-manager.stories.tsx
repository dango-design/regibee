import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, within } from "storybook/test";
import { ExchangeManager } from "./exchange-manager";
import { exchangeStatus, guestForHost, type EventGuest } from "@/lib/events";
import {
  sampleEveryoneExchange,
  sampleDrawnExchange,
  sampleDrawnExchangeGuests,
  sampleExchange,
  sampleExchangeEvent,
  sampleExchangeExclusions,
  sampleExchangeGuests,
} from "@/lib/event-sample-data";
import { leadsTo } from "@/stories/flows/flow-edges";

// The gift exchange panel on the host's event page. Like the page, each story
// works out the status from the full guest list, then gives the panel the
// guests as hosts see them, without who drew whom.

const ok = fn(async () => ({ error: null }));

const meta: Meta<typeof ExchangeManager> = {
  title: "Components/ExchangeManager",
  component: ExchangeManager,
  parameters: { layout: "padded" },
  args: {
    eventId: sampleExchangeEvent.id,
    editHref: "#",
    emailAbout: {
      hostName: "Sally Owens",
      eventTitle: sampleExchangeEvent.title,
      eventDate: "Saturday, December 19, 2026",
    },
    actions: {
      setParticipant: ok,
      addExclusion: ok,
      removeExclusion: ok,
      draw: fn(async () => ({ error: null, emailed: 4, withoutEmail: 1 })),
      undo: ok,
    },
  },
  decorators: [
    (Story) => (
      <div className="max-w-3xl">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof ExchangeManager>;

/** Five people are in, Elphaba and Fiyero won't draw each other, and names aren't drawn yet. */
export const BeforeTheDraw: Story = {
  parameters: leadsTo(
    { to: "components-exchangemanager--after-the-draw", via: "Draw names" },
    { to: "email-templates--exchange-assignment", via: "Draw names", kind: "email" },
  ),
  args: {
    exchange: sampleExchange,
    status: exchangeStatus(sampleExchangeGuests, sampleExchange),
    guests: sampleExchangeGuests.map(guestForHost),
    exclusions: sampleExchangeExclusions,
  },
};

/** Names are drawn. Doctor Dillamond has no email, so the host texts him his link. */
export const AfterTheDraw: Story = {
  parameters: leadsTo(
    { to: "email-templates--exchange-assignment", via: "To each person taking part", kind: "email" },
  ),
  args: {
    exchange: sampleDrawnExchange,
    status: exchangeStatus(sampleDrawnExchangeGuests, sampleDrawnExchange),
    guests: sampleDrawnExchangeGuests.map(guestForHost),
    exclusions: sampleExchangeExclusions,
  },
};

// The host took Boq off the guest list after the draw. The database clears
// the name Doctor Dillamond drew (Boq), and nobody is giving to Elphaba now.
const boqRemoved: EventGuest[] = sampleDrawnExchangeGuests
  .filter((g) => g.id !== "g5")
  .map((g) => (g.giftee_id === "g5" ? { ...g, giftee_id: null } : g));

/** Someone left after the draw, so the panel asks the host to draw again. */
export const DrawIsOutOfDate: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    exchange: sampleDrawnExchange,
    status: exchangeStatus(boqRemoved, sampleDrawnExchange),
    guests: boqRemoved.map(guestForHost),
    exclusions: sampleExchangeExclusions,
  },
};

/**
 * Everyone gives everyone: no draw. The panel shows who's taking part and
 * who has added a wishlist. The host sees that a guest added one, not the
 * list itself.
 */
export const EveryoneGivesEveryone: Story = {
  args: {
    exchange: sampleEveryoneExchange,
    status: exchangeStatus(sampleExchangeGuests, sampleEveryoneExchange),
    guests: sampleExchangeGuests.map(guestForHost),
    exclusions: [],
  },
};

/** Gifts are mailed, and only givers see addresses. One guest still needs to add theirs. */
export const EveryoneGivesEveryoneMailed: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    ...EveryoneGivesEveryone.args,
    exchange: { ...sampleEveryoneExchange, mailed: true, address_audience: "givers" },
    guests: sampleExchangeGuests.map((g, i) => guestForHost({ ...g, shipping_address: i === 0 ? null : "1 Main St" })),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/Gifts are mailed · Only givers see addresses/)).toBeVisible();
    await expect(canvas.getByText(/still need(s)? to add a shipping address/)).toBeVisible();
  },
};

export const EveryoneGivesEveryonePhone: Story = {
  parameters: { storyScreenshot: { skip: true } },
  ...EveryoneGivesEveryone,
  globals: { viewport: { value: "mobile1" } },
};
