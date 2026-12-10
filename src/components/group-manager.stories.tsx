import type { Meta, StoryObj } from "@storybook/react";
import { expect, fireEvent, fn, screen, userEvent, within } from "storybook/test";
import type { GroupEvent } from "@/lib/groups";
import { GroupManager } from "./group-manager";

const ok = fn(async () => ({ error: null }));

const members = [
  { id: "m1", name: "Grandma Rose", email: null },
  { id: "m2", name: "Ann Chen", email: "ann@example.com" },
  { id: "m3", name: "Ben Chen", email: "ben@example.com" },
  { id: "m4", name: "Lily Chen", email: "lily@example.com" },
];

const meta: Meta<typeof GroupManager> = {
  title: "Components/GroupManager",
  component: GroupManager,
  parameters: { layout: "padded" },
  args: {
    group: { id: "group-1", name: "The Chens" },
    members,
    events: [],
    sharedLists: [],
    actions: {
      rename: ok,
      remove: ok,
      addMembers: fn(async () => ({ error: null, added: 1, alreadyListed: 0 })),
      addToFamily: fn(async () => ({ error: null, added: 1 })),
      leaveFamily: ok,
      removeMember: ok,
      updateMember: ok,
      startExchange: fn(async () => ({ error: null, id: "event-1" })),
    },
  },
};
export default meta;
type Story = StoryObj<typeof GroupManager>;

const lastYearsExchange: GroupEvent = {
  id: "event-2025",
  slug: "the-chens-gift-exchange-k2m9",
  title: "The Chens gift exchange",
  event_date: "2025-12-20",
  created_at: "2025-11-01T10:00:00Z",
  hasExchange: true,
  drawn: true,
  exchangeKind: "draw",
  finished: true,
};

const summerBbq: GroupEvent = {
  id: "event-bbq",
  slug: "summer-bbq-p3x8",
  title: "Summer BBQ",
  event_date: "2026-07-04",
  created_at: "2026-06-01T10:00:00Z",
  hasExchange: false,
  drawn: false,
  exchangeKind: "draw",
  finished: false,
};

/** A new group: no exchange yet, and no lists shared with it. The owner picks how gifts work. */
export const NewGroup: Story = {};

/** Everyone gives everyone picked for the group's first exchange. */
export const EveryoneGivesEveryonePicked: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const everyone = canvas.getByRole("button", { name: /Everyone gives everyone/ });
    await userEvent.click(everyone);
    await expect(everyone).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(canvas.getByRole("button", { name: "Start a gift exchange" }));
    await expect(args.actions?.startExchange).toHaveBeenCalledWith("group-1", "everyone");
  },
};

/**
 * A family that ran a Secret Santa last year. Starting this year's copies it,
 * so nobody draws the same person.
 */
export const AfterLastYearsExchange: Story = {
  args: {
    events: [lastYearsExchange, summerBbq],
    sharedLists: [{ id: "reg-1", slug: "anns-wishlist", title: "Ann's Christmas wishlist" }],
  },
};

/**
 * Last year everyone gave everyone. Its day has passed, so this year's is a
 * copy, with no names to draw.
 */
export const AfterLastYearsEveryoneGivesEveryone: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    events: [{ ...lastYearsExchange, drawn: false, exchangeKind: "everyone" }, summerBbq],
  },
};

/** Nobody added yet, so there's no exchange to start. */
export const Empty: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { members: [] },
};

/** This year's exchange is made but names aren't drawn yet, so the button opens it. */
export const ExchangeUnderway: Story = {
  args: {
    events: [
      {
        id: "event-2026",
        slug: "the-chens-gift-exchange-p8q2",
        title: "The Chens gift exchange",
        event_date: "2026-12-19",
        created_at: "2026-11-01T10:00:00Z",
        hasExchange: true,
        drawn: false,
        exchangeKind: "draw",
        finished: false,
      },
      lastYearsExchange,
    ],
  },
};

/**
 * Saved from a guest list with someone invited from a follow. Uncle Oz doesn't
 * follow the owner back, so his email stays private here too
 * (src/lib/guest-emails.ts).
 */
export const PrivateEmail: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    members: [...members, { id: "m5", name: "Uncle Oz", email: null, email_hidden: true }],
  },
};

// A family: each person is their own entry, and they share a household id
// (src/lib/households.ts). Each can have their own email.
const garcias = [
  { id: "m5", name: "Maria Garcia", email: "maria@example.com", household_id: "fam" },
  { id: "m6", name: "Luis Garcia", email: "luis@example.com", household_id: "fam" },
  { id: "m7", name: "Sofia Garcia", email: null, household_id: "fam", is_kid: true },
];

/** Saved from a guest list with a family in it: the family's people sit together under its name. */
export const WithFamily: Story = {
  args: { members: [...members.slice(0, 2), ...garcias] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Maria Garcia & family")).toBeVisible();
    await expect(canvas.getByText("Sofia Garcia")).toBeVisible();
    await expect(canvas.getByText("luis@example.com")).toBeVisible();
  },
};

/** "Add a family" on the group's page, as on an event's guest list. */
export const AddingAFamily: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Add a family" }));
    fireEvent.input(canvas.getByRole("textbox", { name: "Person 1 name" }), { target: { value: "Ann Chen" } });
    fireEvent.input(canvas.getByRole("textbox", { name: "Person 2 name" }), { target: { value: "Ben Chen" } });
    await userEvent.click(canvas.getByRole("button", { name: "Add a child" }));
    fireEvent.input(canvas.getByRole("textbox", { name: "Person 3 name" }), { target: { value: "Lily Chen" } });
    await expect(canvas.getByRole("textbox", { name: "Person 3 name" })).toHaveValue("Lily Chen");
    await expect(args.actions?.addMembers).not.toHaveBeenCalled();
  },
};

/** Editing someone in a family: their own details, and their family below. */
export const EditingAFamily: Story = {
  args: { members: [...members.slice(0, 2), ...garcias] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "More actions for Sofia Garcia" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Edit" }));
    const dialog = within(await screen.findByRole("dialog"));
    await expect(dialog.getByRole("checkbox", { name: "Child" })).toBeChecked();
    await expect(dialog.getByText("Maria Garcia, Luis Garcia")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Take out of the family" })).toBeVisible();
  },
};

/** Adding someone to a family from a person's dialog. */
export const EditingAFamilySaved: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { members: [...members.slice(0, 2), ...garcias] },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "More actions for Maria Garcia" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Edit" }));
    const dialog = within(await screen.findByRole("dialog"));
    await userEvent.click(dialog.getByRole("button", { name: "Add someone to their family" }));
    fireEvent.input(dialog.getByRole("textbox", { name: "Person 1 name" }), { target: { value: "Leo Garcia" } });
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));
    await expect(args.actions?.updateMember).toHaveBeenCalledWith("group-1", "m5", {
      name: "Maria Garcia",
      email: "maria@example.com",
      kid: false,
    });
    await expect(args.actions?.addToFamily).toHaveBeenCalledWith("group-1", "m5", [
      { id: undefined, name: "Leo Garcia", kid: false, email: null },
    ]);
  },
};
