import type { Meta, StoryObj } from "@storybook/react";
import { EventPlanningPanel } from "./event-planning-panel";
import { emptyPlan } from "@/lib/event-planning";

// The ready-made plans for birthdays, filled in and waiting to be used. A baby
// shower's is the story "Ready Made Plan" under Pages/Event Guests & RSVPs, on
// the whole page. Nothing here is saved.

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
