import type { Meta, StoryObj } from "@storybook/react";
import { userEvent, within } from "storybook/test";
import { EventPlanningPanel } from "./event-planning-panel";
import { emptyPlan } from "@/lib/event-planning";

// The ready-made plans, filled in and waiting to be used: a birthday's first
// step, and a baby shower's other ones. A shower's first step is the story
// "Ready Made Plan" under Pages/Event Guests & RSVPs, on the whole page.
// Nothing here is saved.

const facts = { date: true, place: true, guests: true, invited: false, gifts: false, diet: false };

const meta: Meta<typeof EventPlanningPanel> = {
  title: "Components/Event Ready-Made Plans",
  component: EventPlanningPanel,
  parameters: { layout: "fullscreen", nextjs: { appDirectory: true } },
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-6xl bg-primary p-4 sm:p-8">
        <Story />
      </div>
    ),
  ],
  args: {
    plan: emptyPlan(),
    people: { "host:remi": "Remi" },
    hosts: ["host:remi"],
    me: "host:remi",
    guests: [],
    count: { coming: 0, kids: 0, waiting: 0 },
    today: "2026-11-02",
    eventDate: "2027-01-09",
    signupRows: [],
    eventWhen: "Saturday, January 9, 2027",
    eventPlace: { name: "Remi & Max's house", address: null },
    onPutPlace: () => {},
    sceneInUse: null,
    onUseScene: () => {},
    uploadPicture: async () => ({ error: "Nothing is saved in a story." }),
  },
};
export default meta;
type Story = StoryObj<typeof EventPlanningPanel>;

export const Birthday: Story = {
  args: { eventName: "Max Turns 30", startTime: "19:00", readySetup: { eventType: "birthday", title: "Max Turns 30", facts, minutes: 180 } },
};

// The title says the age, so the plan is for that age: shorter, with parents
// staying, and no food that could choke a small child.
export const KidsBirthday: Story = {
  args: { eventName: "Ada's 4th Birthday", startTime: "10:30", readySetup: { eventType: "kids_birthday", title: "Ada's 4th Birthday", facts, minutes: null } },
};

const shower = { eventName: "Baby Shower for Remi", startTime: "14:00", readySetup: { eventType: "baby_shower", title: "Baby Shower for Remi", facts, minutes: 180 } };
/** Opens a step, or the whole plan, as a host would. */
const opens = (name: string): Story["play"] => async ({ canvasElement }) => {
  await userEvent.click(await within(canvasElement).findByRole("button", { name }));
};

// What has to be there and what to skip, with one of each picked and one typed.
export const ShowerMustHaves: Story = {
  args: shower,
  play: async (context) => {
    await opens("Must-haves")!(context);
    const step = within(context.canvasElement);
    await userEvent.click(await step.findByRole("button", { name: "A group photo" }));
    await userEvent.click(step.getByRole("button", { name: "Games" }));
    await userEvent.type(step.getByRole("textbox", { name: /What has to be there/ }), "Dad's playlist{Enter}");
    (document.activeElement as HTMLElement | null)?.blur();
  },
};
// Any of the invitation's pictures can be the look.
export const ShowerLook: Story = { args: shower, play: opens("The look") };
// What to do with gifts, and the games, each with a picture and what it is.
export const ShowerGiftsAndGames: Story = { args: shower, play: opens("Gifts and games") };
// The day as a timeline, where longer things are taller but not to scale.
export const ShowerDay: Story = { args: shower, play: opens("The day") };
// The short version of the plan, with fewer to-dos and less to get.
export const ShowerKeptEasy: Story = {
  args: shower,
  play: async (context) => {
    await userEvent.click(await within(context.canvasElement).findByRole("radio", { name: "Keep it easy" }));
    await opens("See the whole plan")!(context);
  },
};
// Everything at once, as cards that open their choices.
export const ShowerWholePlan: Story = { args: shower, play: opens("See the whole plan") };
