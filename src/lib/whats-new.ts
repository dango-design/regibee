// The updates the What's new box shows to signed-in accounts
// (src/components/whats-new-popup.tsx). Newest first.
//
// The box opens once, the next time someone opens a signed-in page after a new
// update is added here. It shows the newest few "big" updates, with a sentence
// each, and a few "small" ones as single lines. Add a line here when a change
// is one people would want to hear about, in the same pull request.
//
// Only write about what people can use today. A change that waits on a new
// extension version or app build says so until it's out.
//
// This file has no imports, so the phone app can share it later.

export type UpdateIcon =
  | "extension"
  | "event"
  | "palette"
  | "moon"
  | "price"
  | "checklist"
  | "idea"
  | "eye";

export type Update = {
  /** The day it reached regibee.com, as YYYY-MM-DD. */
  date: string;
  title: string;
  /** A sentence or two under a big update's title. Small updates are one line. */
  body?: string;
  size: "big" | "small";
  /** The picture on a big update's card. */
  icon?: UpdateIcon;
};

export const UPDATES: Update[] = [
  {
    date: "2026-11-30",
    size: "big",
    icon: "extension",
    title: "Bring your lists over from Elfster, Babylist and Target",
    body: "Open your Elfster wishlist, Babylist registry or Target registry, click the Regibee extension and pick the items to add. An Elfster wishlist can stay in sync, so gifts bought there show as taken here.",
  },
  {
    date: "2026-11-30",
    size: "big",
    icon: "checklist",
    title: "Product picks on the baby checklist",
    body: "For car seats, strollers, cribs and more, the checklist shows what to look for and a few popular choices you can add in one click.",
  },
  {
    date: "2026-11-29",
    size: "big",
    icon: "event",
    title: "More for event hosts",
    body: "Text invitations from your own phone, show guests who's coming, let them leave comments, set a guest limit with a waitlist, and cancel an event without deleting it.",
  },
  {
    date: "2026-11-29",
    size: "big",
    icon: "palette",
    title: "Make your invitation and lists your own",
    body: "Pick a color, pattern and font for an invitation, and a color and pattern for the top of each list.",
  },
  {
    date: "2026-11-28",
    size: "big",
    icon: "event",
    title: "Events without gifts",
    body: "Potlucks, game nights and lunches put the event first. Add a gift list or a note later, if you want one.",
  },
  {
    date: "2026-11-27",
    size: "big",
    icon: "price",
    title: "Prices that keep up with the store",
    body: "With the extension, opening your list checks a few store prices and shows you any that changed. It can also fill in photos and prices that are missing.",
  },
  {
    date: "2026-11-26",
    size: "big",
    icon: "eye",
    title: "Choose who sees what on your profile",
    body: "Each list on your profile, and each part of your gift profile, can show to friends, followers or everyone. You can add a profile photo too.",
  },
  {
    date: "2026-11-26",
    size: "big",
    icon: "moon",
    title: "Dark mode",
    body: "Regibee follows your device's light or dark setting.",
  },
  {
    date: "2026-11-15",
    size: "big",
    icon: "idea",
    title: "Gift ideas, just for you",
    body: "Save ideas for gifts you want to give someone. Only you see them.",
  },
  {
    date: "2026-11-30",
    size: "small",
    title: "Hosts can edit or delete an update on the invitation.",
  },
  {
    date: "2026-11-30",
    size: "small",
    title: "Delete a suggestion a guest sent.",
  },
  {
    date: "2026-11-30",
    size: "small",
    title: "A baby registry says “Bought early” for what the parents already ordered, so guests can cover the cost.",
  },
  {
    date: "2026-11-29",
    size: "small",
    title: "A gift exchange can have gifts mailed. The host chooses who sees each address.",
  },
  {
    date: "2026-11-28",
    size: "small",
    title: "Lists you help manage sit with your own, and Reorder puts them in the order you want.",
  },
  {
    date: "2026-11-27",
    size: "small",
    title: "Choose how you hear about gifts: an email for each one, once a day, or off.",
  },
  {
    date: "2026-11-27",
    size: "small",
    title: "RSVP emails come with a calendar file.",
  },
  {
    date: "2026-11-27",
    size: "small",
    title: "Guests can copy your payment handles for a gift fund.",
  },
  {
    date: "2026-11-26",
    size: "small",
    title: "New items get a category, and “Sort into categories” tidies the ones in Other.",
  },
  {
    date: "2026-11-24",
    size: "small",
    title: "Guests can cancel a reservation right after making it.",
  },
  {
    date: "2026-11-23",
    size: "small",
    title: "Add several guests to an event at once by typing them in.",
  },
  {
    date: "2026-11-15",
    size: "small",
    title: "A list can be private, open to anyone with the link, or public.",
  },
];

/** How many of each kind the box shows at most. */
export const POPUP_LIMITS = { big: 3, small: 3 };

/**
 * The updates someone hasn't seen yet: newer than the last one they closed the
 * box on (`seen`, a date), and newer than their account (`joinedAt`, an ISO
 * time), since everything before they joined isn't news to them.
 */
export function unseenUpdates(updates: Update[], seen: string | null, joinedAt: string | null): Update[] {
  const joinedDay = joinedAt ? joinedAt.slice(0, 10) : "";
  return updates.filter((u) => (!seen || u.date > seen) && u.date > joinedDay);
}

/** What the box shows: the newest few of each kind. */
export function popupUpdates(unseen: Update[]): { big: Update[]; small: Update[] } {
  return {
    big: unseen.filter((u) => u.size === "big").slice(0, POPUP_LIMITS.big),
    small: unseen.filter((u) => u.size === "small").slice(0, POPUP_LIMITS.small),
  };
}

/** The date to remember once the box is closed: the newest update's. */
export function newestUpdateDate(updates: Update[]): string | null {
  return updates.reduce<string | null>((newest, u) => (!newest || u.date > newest ? u.date : newest), null);
}
