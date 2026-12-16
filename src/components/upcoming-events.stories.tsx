import type { Meta, StoryObj } from "@storybook/react";
import type { DashboardEvent } from "@/lib/dashboard-page-types";
import { eventCardLook } from "@/lib/event-design";
import { UpcomingEvents } from "./upcoming-events";
import { PHONE_MODES } from "@/stories/viewports";

// A fixed "today", so the countdowns don't change from day to day in Chromatic.
const TODAY = "2026-11-20";

const shower: DashboardEvent = {
  id: "shower",
  slug: "remi-and-max-baby-shower-7k2m",
  title: "Remi & Max's Baby Shower",
  eventType: "baby_shower",
  eventDate: "2026-11-21",
  time: "2 – 5 PM PST",
  imageUrl: "/demo/baby-shower-invitation.svg",
  role: "host",
  summary: { guests: 18, attending: 11, maybe: 2, pending: 4 },
};

const santa: DashboardEvent = {
  id: "santa",
  slug: "friendsmas-secret-santa-4n8p",
  title: "Friendsmas Secret Santa",
  eventType: "gift_exchange",
  eventDate: "2026-12-12",
  time: "7 PM PST",
  ...eventCardLook({ event_type: "gift_exchange", design: { scene: "painted-winter", cover: "none" } }),
  role: "host",
  summary: { guests: 8, attending: 6, maybe: 0, pending: 2 },
};

const birthday: DashboardEvent = {
  id: "birthday",
  slug: "max-turns-30-z5t7",
  title: "Max Turns 30",
  eventType: "birthday",
  eventDate: "2026-12-30",
  time: null,
  ...eventCardLook({ event_type: "birthday", theme_color: "#d9c8f0", header_pattern: "balloons" }),
  role: "host",
  summary: { guests: 0, attending: 0, maybe: 0, pending: 0 },
};

const meta: Meta<typeof UpcomingEvents> = {
  title: "Components/UpcomingEvents",
  component: UpcomingEvents,
  decorators: [
    (Story) => (
      // About as wide as the column it sits in on a wide screen.
      <div className="max-w-md p-6">
        <Story />
      </div>
    ),
  ],
  args: { today: TODAY, events: [shower, santa, birthday] },
};
export default meta;
type Story = StoryObj<typeof UpcomingEvents>;

// Soonest first. The next one stands out.
export const ThreeComingUp: Story = {};

// An event today, a party you said maybe to, and a
// shower a friend is throwing. The last two open their invitations.
export const TodayAndCelebratingYou: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    events: [
      { ...santa, id: "cookies", eventType: "holiday", eventDate: TODAY, title: "Cookie Swap" },
      {
        id: "game-night",
        slug: "game-night-at-priyas-3h6d",
        title: "Game Night at Priya's",
        eventType: "gathering",
        eventDate: "2026-11-28",
        time: "7 – 10 PM PST",
        role: "guest",
        summary: null,
        rsvp: "maybe",
        guestToken: "sample-guest-token",
      },
      {
        id: "friends-shower",
        slug: "shower-for-remi-and-max-9q3w",
        title: "Shower for Remi & Max, hosted by Glinda",
        eventType: "baby_shower",
        eventDate: "2026-12-06",
        time: null,
        role: "celebrating",
        summary: null,
      },
    ],
  },
};

// A phone-sized screen, with a long title.
export const Mobile: Story = {
  args: {
    events: [
      shower,
      { ...birthday, title: "Elphaba's Thirtieth Birthday Picnic in the Emerald City Botanical Gardens" },
    ],
  },
  parameters: { chromatic: { modes: PHONE_MODES } },
  globals: { viewport: { value: "mobile1" } },
};
