import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { PlanPicker } from "./plan-picker";
import { leadsTo } from "@/stories/flows/flow-edges";
import { typeInto } from "@/stories/type-into";

const meta: Meta<typeof PlanPicker> = {
  title: "Components/PlanPicker",
  component: PlanPicker,
  parameters: { layout: "padded" },
  decorators: [(Story) => <div className="max-w-3xl"><Story /></div>],
  args: {
    myName: "Maya",
    startAction: fn(async () => ({ error: null, href: "/dashboard/events/event-1" })),
  },
};
export default meta;
type Story = StoryObj<typeof PlanPicker>;

/**
 * The first step: a gift list on its own, or an event. The lists open the
 * registry form with no event questions.
 */
export const ListsAndEvents: Story = {
  parameters: { chromatic: { disableSnapshot: false }, ...leadsTo(
    { to: "components-createregistryform--started-as-baby-registry", via: "Baby registry" },
  ) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("link", { name: /Baby registry/ })).toHaveAttribute(
      "href",
      "/dashboard/registry/new?type=baby",
    );
    // The event steps only show once an event is being planned.
    await expect(canvas.queryByRole("list", { name: "Steps" })).toBeNull();
  },
};

/** Opened from the Events tab: events come first, gift lists after. */
export const EventsFirst: Story = {
  parameters: leadsTo(
    { to: "components-planpicker--gifts-for-my-child", via: "Kid's birthday" },
  ),
  args: { eventsFirst: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const headings = canvas.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    await expect(headings).toEqual(["Plan an event", "Or make a gift list"]);
    // Occasions come in small groups, so a host can find theirs.
    const holidays = canvas.getByRole("group", { name: "Holidays" });
    await expect(within(holidays).getByRole("button", { name: "Christmas" })).toBeVisible();
  },
};

/** A baby shower: it's usually for someone else, so the name field asks for theirs. */
export const WhoItsFor: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Baby shower" }));
    await expect(canvas.getByRole("heading", { name: "Who's the baby shower for?" })).toBeVisible();
    await expect(canvas.getByRole("list", { name: "Steps" })).toBeVisible();
    await typeInto(canvas.getByRole("textbox", { name: "Their name" }), "Remi");
  },
};

/** A Christmas party for no one in particular: link a wishlist, or draw names so everyone brings one. */
export const GiftsForAParty: Story = {
  args: {
    initial: { step: "gifts", occasion: "christmas", audience: "no_one" },
  },
};

/**
 * A holiday party, like a family Christmas, starts with everyone giving
 * everyone already picked: each guest links their own wishlist when they
 * RSVP. The host can pick Draw names instead, or unpick it and skip.
 */
export const HolidayParty: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Holiday party" }));
    await expect(canvas.getByRole("heading", { name: "Who's the holiday party for?" })).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Everyone taking part" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(canvas.getByRole("button", { name: "Next" }));
    await expect(canvas.getByRole("button", { name: /Everyone gives everyone/ })).toHaveAttribute("aria-pressed", "true");
    await expect(canvas.getByRole("button", { name: "Next" })).toBeVisible();
  },
};

/**
 * Gifts are optional. With nothing picked the button says Skip, and clicking
 * a picked card again unpicks it. Skipping makes the event with nothing
 * about gifts.
 */
export const SkipGifts: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    initial: { step: "gifts", occasion: "wedding", audience: "us", name: "Alex & Sam" },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const registry = canvas.getByRole("button", { name: /Make your wedding registry/ });
    await userEvent.click(registry);
    await expect(canvas.getByRole("button", { name: "Next" })).toBeVisible();
    await userEvent.click(registry);
    await expect(registry).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(canvas.getByRole("button", { name: "Skip" }));
    await expect(canvas.getByRole("heading", { name: "Name your event" })).toBeVisible();
    await expect(canvas.getByText("Nothing about gifts yet")).toBeVisible();
  },
};

/** Your own birthday, when you already have lists: pick one instead of pasting its link. */
export const UseAListYouHave: Story = {
  args: {
    myLists: [
      {
        id: "list-1",
        title: "Maya's Birthday Wishlist",
        look: { header: { color: "peach", pattern: "balloons" }, kind: "Birthday", icon: "cake", photoUrl: null },
      },
      {
        id: "list-2",
        title: "Maya's Christmas List",
        look: { header: { color: "mint", pattern: "snowflakes" }, kind: "Wishlist", icon: "snowflake", photoUrl: null },
      },
      {
        id: "list-3",
        title: "Maya's Wishlist",
        look: { header: null, kind: "Wishlist", icon: "gift", photoUrl: null },
      },
    ],
    initial: { step: "gifts", occasion: "birthday", audience: "me", name: "Maya", gifts: "link", registryId: "list-1" },
  },
};

/** Someone else's shower: link their list, or ask them to make one. */
export const GiftsForSomeoneElse: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    initial: { step: "gifts", occasion: "baby_shower", audience: "someone", name: "Remi", gifts: "ask", askEmail: "remi@example.com" },
  },
};

/** A child's birthday: make their wishlist and an invitation together. */
export const GiftsForMyChild: Story = {
  parameters: {
    storyScreenshot: { skip: true },
    ...leadsTo(
      { to: "components-planpicker--name-it", via: "Next" },
    ),
  },
  args: {
    initial: { step: "gifts", occasion: "kids_birthday", audience: "child", name: "Jordan", gifts: "new_list" },
  },
};

/** The last step says everything it will make. */
export const NameIt: Story = {
  parameters: leadsTo(
    { to: "pages-event-host-page--new-event", via: "Make the event" },
  ),
  args: {
    initial: {
      step: "name",
      occasion: "kids_birthday",
      audience: "child",
      name: "Jordan",
      gifts: "new_list",
      title: "Jordan's Birthday Party",
      date: "2027-03-14",
    },
  },
};

/**
 * A potluck usually has no gifts, so the picker doesn't ask about them. It
 * goes straight to the name, and the event starts with its sign-up sheet.
 */
export const PotluckSkipsGifts: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Potluck" }));
    await expect(canvas.getByRole("heading", { name: "Name your event" })).toBeVisible();
    const steps = within(canvas.getByRole("list", { name: "Steps" }));
    await expect(steps.queryByText("Gifts")).toBeNull();
    await expect(canvas.queryByText("Nothing about gifts yet")).toBeNull();
    await expect(canvas.getByText(/A sign-up sheet for mains/)).toBeVisible();
  },
};

/** A Secret Santa skips straight to its name: everyone draws names. */
export const SecretSanta: Story = {
  parameters: leadsTo(
    { to: "components-eventform--new-event-gift-exchange", via: "use the full event form" },
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Gift exchange" }));
    await expect(
      canvas.getByText("A Secret Santa draw. Set the budget and draw date next."),
    ).toBeVisible();
  },
};

/**
 * "Plan an event" on a list's page. Only events show, and the gifts question
 * is skipped: the event links the list it came from.
 */
export const FromAList: Story = {
  args: { fromList: { id: "list-1", title: "Maya's Birthday Wishlist" } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const headings = canvas.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    await expect(headings).toEqual(["What's the occasion?"]);
    await expect(canvas.getByRole("link", { name: "use the full event form" })).toHaveAttribute(
      "href",
      "/dashboard/events/new?registry=list-1",
    );
    await userEvent.click(canvas.getByRole("button", { name: "Birthday" }));
    await userEvent.click(canvas.getByRole("button", { name: "Next" }));
    await expect(canvas.getByRole("heading", { name: "Name your event" })).toBeVisible();
    const steps = within(canvas.getByRole("list", { name: "Steps" }));
    await expect(steps.queryByText("Gifts")).toBeNull();
    await expect(canvas.getByText("Your list “Maya's Birthday Wishlist”, linked to the invitation")).toBeVisible();
  },
};
