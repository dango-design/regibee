import type { Meta, StoryObj } from "@storybook/react";
import { userEvent, within } from "storybook/test";
import { EventPlanningPanel } from "./event-planning-panel";
import { emptyPlan, planOnDay, type EventPlan } from "@/lib/event-planning";
import { handOut } from "@/lib/event-planning-helper";
import { withHelper, withReadyPlan } from "@/lib/ready-plan";
import { readyPlanFor } from "@/lib/ready-plans";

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

const helping = {
  ...shower,
  people: { "host:remi": "Remi", "host:ana": "Ana Flores", "guest:maria": "Maria Lopez" },
  hosts: ["host:remi", "host:ana"],
  guests: [{ key: "guest:maria", name: "Maria Lopez" }],
};
// A card for each part of the plan, to give to someone. One has a person.
export const ShowerHelpers: Story = {
  args: helping,
  play: async (context) => {
    await opens("Helpers")!(context);
    await userEvent.click(await within(context.canvasElement).findByRole("button", { name: /^Food: choose someone/ }));
    await userEvent.click(await within(document.body).findByRole("button", { name: "Ana Flores" }));
  },
};

/** A shower's plan with three helpers: one was sent their part, one has something new since, and one wasn't sent it. */
function planWithHelpers(): EventPlan {
  const kind = readyPlanFor("baby_shower")!;
  let choices = kind.start({ expected: 20, minutes: 180, scene: null, title: "Baby Shower for Remi", hosting: null });
  choices = withHelper(withHelper(withHelper(choices, "food", "guest:maria"), "decor", "host:ana"), "games", "Aunt Rosa");
  let row = 0;
  const plan = withReadyPlan(emptyPlan(), kind.plan(choices), null, { newId: () => `row-${++row}`, today: "2026-11-02", starter: kind.store(choices) });
  const input = { plan: planOnDay(plan, "2027-01-09", "14:00"), eventDate: "2027-01-09", startTime: "14:00", endTime: null, eventPlace: { name: "Remi & Max's house", address: null } };
  return {
    ...plan,
    todos: [...plan.todos, { ...plan.todos[0], id: "row-new", key: null, label: "Pick up the balloons", who: ["host:ana"], supplyIds: [], timing: null, due: "2027-01-08" }],
    handedOut: { "guest:maria": handOut(input, "guest:maria", "2026-10-30"), "host:ana": handOut(input, "host:ana", "2026-10-30") },
  };
}
// Under what's left to get: everyone with a part, and a button to send it. One is open, to show what's sent.
export const HelpersOnTheSummary: Story = {
  args: { ...helping, plan: planWithHelpers() },
  play: async ({ canvasElement }) => {
    await userEvent.click(await within(canvasElement).findByRole("button", { name: /^Aunt Rosa/, expanded: false }));
  },
};
