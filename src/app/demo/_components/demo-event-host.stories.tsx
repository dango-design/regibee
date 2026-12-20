import type { Meta, StoryObj } from "@storybook/react";
import { DemoEventHost } from "./demo-event-host";
import { demoPageParameters, withDemoToday } from "../story-today";
import { PHONE_MODES } from "@/stories/viewports";

const meta: Meta<typeof DemoEventHost> = {
  title: "Pages/Event Guests & RSVPs",
  component: DemoEventHost,
  parameters: demoPageParameters("/demo/dashboard/events/baby-shower"),
  decorators: [withDemoToday],
};
export default meta;
type Story = StoryObj<typeof DemoEventHost>;

// The shower Glinda made, as its co-hosts see it: RSVPs, guests' answers, a
// message sent, and the other hosts.
export const BabyShower: Story = { args: { eventId: "baby-shower" } };

// Max's dinner, where four guests haven't been sent the invitation yet.
export const NotSentYet: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { eventId: "max-30th" },
};

// Christmas dinner, where everyone gives everyone: who added a wishlist, and
// the "Bring a dish" sheet.
export const FamilyChristmas: Story = {
  parameters: { ...demoPageParameters("/demo/dashboard/events/christmas"), storyScreenshot: { skip: true } },
  args: { eventId: "christmas" },
};

// A Secret Santa after the draw, with a couple kept apart.
export const SecretSanta: Story = {
  parameters: demoPageParameters("/demo/dashboard/events/secret-santa"),
  args: { eventId: "secret-santa" },
};

// The hosts' Planning tab with a sample plan: the theme, the places, to-dos,
// supplies, the schedule and costs. The demo page itself has no plan.
export const Planning: Story = {
  parameters: {
    ...demoPageParameters("/demo/dashboard/events/baby-shower"),
    nextjs: {
      appDirectory: true,
      navigation: { pathname: "/demo/dashboard/events/baby-shower", query: { tab: "planning" } },
    },
  },
  args: { eventId: "baby-shower", planning: true },
};

// The same tab before anything is on it: the ready-made plan, filled in and
// waiting to be used.
export const ReadyMadePlan: Story = {
  parameters: Planning.parameters,
  args: { eventId: "baby-shower", planning: "empty" },
};

// The parts hosts work in most, each opened by ?part= in the address.
const planningPart = (part: string): Story => ({
  parameters: {
    ...demoPageParameters("/demo/dashboard/events/baby-shower"),
    nextjs: {
      appDirectory: true,
      navigation: { pathname: "/demo/dashboard/events/baby-shower", query: { tab: "planning", part } },
    },
  },
  args: { eventId: "baby-shower", planning: true },
});
export const PlanningToDos: Story = planningPart("todos");
export const PlanningSupplies: Story = planningPart("supplies");
export const PlanningActivities: Story = planningPart("activities");
export const PlanningSchedule: Story = planningPart("schedule");
// The sheet for whoever helps on the day, to print or copy.
export const PlanningDaySheet: Story = planningPart("sheet");
export const PlanningDaySheetOnAPhone: Story = {
  ...PlanningDaySheet,
  globals: { viewport: { value: "mobile1" } },
  parameters: { ...PlanningDaySheet.parameters, chromatic: { modes: PHONE_MODES } },
};

// The Schedule as a map. The first shows the shapes a host starts from. The
// rest have a place drawn, and things that move as the day goes.
const withMap = { eventId: "baby-shower", planning: "map" as const };
export const PlanningMapStart: Story = planningPart("map");
export const PlanningMap: Story = {
  ...planningPart("map"),
  args: withMap,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: /Gifts.*to move/ }));
    // The click scrolls to the button, and the site's header would then cover the map.
    window.scrollTo({ top: 0, behavior: "instant" });
  },
};
export const PlanningMapDark: Story = { ...PlanningMap, parameters: { ...PlanningMap.parameters, theme: "dark" } };
export const PlanningMapOnAPhone: Story = {
  ...PlanningMap,
  globals: { viewport: { value: "mobile1" } },
  parameters: { ...PlanningMap.parameters, chromatic: { modes: PHONE_MODES } },
};
export const PlanningDaySheetWithMaps: Story = { ...PlanningDaySheet, args: withMap };
