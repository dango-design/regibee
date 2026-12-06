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
  parameters: { chromatic: { disableSnapshot: true } },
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
  parameters: { chromatic: { disableSnapshot: true } },
  args: {
    events: [{ ...lastYearsExchange, drawn: false, exchangeKind: "everyone" }, summerBbq],
  },
};

/** Nobody added yet, so there's no exchange to start. */
export const Empty: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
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
  parameters: { chromatic: { disableSnapshot: true } },
  args: {
    members: [...members, { id: "m5", name: "Uncle Oz", email: null, email_hidden: true }],
  },
};

/**
 * Saved from a guest list with a family on one invitation. Two of its people
 * have their own email, which their invitations copy (src/lib/family-emails.ts).
 * Only the group's owner sees them.
 */
export const WithFamily: Story = {
  args: {
    members: [
      ...members.slice(0, 2),
      {
        id: "m5",
        name: "Maria & Luis Garcia",
        email: "garcias@example.com",
        members: [
          { id: "m1", name: "Maria Garcia", email: "maria@example.com" },
          { id: "m2", name: "Luis Garcia", email: "luis@example.com" },
          { id: "m3", name: "Sofia Garcia", kid: true },
        ],
      },
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Maria, Luis, Sofia (kid)")).toBeVisible();
    await expect(canvas.getByText("Maria: maria@example.com · Luis: luis@example.com")).toBeVisible();
  },
};

const garcias = {
  id: "m5",
  name: "Maria & Luis Garcia",
  email: "garcias@example.com",
  members: [
    { id: "m1", name: "Maria Garcia", email: "maria@example.com" },
    { id: "m2", name: "Luis Garcia" },
    { id: "m3", name: "Sofia Garcia", kid: true },
  ],
};

/** "Add a family" on the group's page, as on an event's guest list. */
export const AddingAFamily: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Add a family" }));
    fireEvent.input(canvas.getByRole("textbox", { name: "Person 1 name" }), { target: { value: "Ann Chen" } });
    fireEvent.input(canvas.getByRole("textbox", { name: "Person 2 name" }), { target: { value: "Ben Chen" } });
    await userEvent.click(canvas.getByRole("button", { name: "Add a kid" }));
    fireEvent.input(canvas.getByRole("textbox", { name: "Person 3 name" }), { target: { value: "Lily Chen" } });
    await expect(canvas.getByRole("textbox", { name: "Person 3 name" })).toHaveValue("Lily Chen");
    await expect(args.actions?.addMembers).not.toHaveBeenCalled();
  },
};

/** Editing a family in a group: its name, email, and its people with their own emails. */
export const EditingAFamily: Story = {
  args: { members: [...members.slice(0, 2), garcias] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "More actions for Maria & Luis Garcia" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Edit" }));
    const dialog = within(await screen.findByRole("dialog"));
    await expect(dialog.getByRole("textbox", { name: "Person 3 name" })).toHaveValue("Sofia Garcia");
    await expect(dialog.getByRole("textbox", { name: "Person 1 email" })).toHaveValue("maria@example.com");
  },
};

/** Save sends the family's people, each with their own email. */
export const EditingAFamilySaved: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  args: { members: [...members.slice(0, 2), garcias] },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "More actions for Maria & Luis Garcia" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Edit" }));
    const dialog = within(await screen.findByRole("dialog"));
    fireEvent.input(dialog.getByRole("textbox", { name: "Person 2 email" }), { target: { value: "luis@example.com" } });
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));
    await expect(args.actions?.updateMember).toHaveBeenCalledWith("group-1", "m5", {
      name: "Maria & Luis Garcia",
      email: "garcias@example.com",
      members: [
        { id: "m1", name: "Maria Garcia", kid: false, email: "maria@example.com" },
        { id: "m2", name: "Luis Garcia", kid: false, email: "luis@example.com" },
        { id: "m3", name: "Sofia Garcia", kid: true, email: null },
      ],
    });
  },
};
