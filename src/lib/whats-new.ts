// The updates the What's new box shows to signed-in accounts
// (src/components/whats-new-popup.tsx). Newest first.
//
// The box opens once, the next time someone opens a signed-in page after a new
// update is added here. It shows the newest "big" updates, with a sentence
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
  | "phone"
  | "exchange"
  | "palette"
  | "moon"
  | "price"
  | "checklist"
  | "idea"
  | "eye";

export type Update = {
  /** The day it was added to the box, as YYYY-MM-DD. The box shows lines newer than an account. */
  date: string;
  title: string;
  /** A sentence or two under a big update's title. Small updates are one line. */
  body?: string;
  size: "big" | "small";
  /** The picture on a big update's card. */
  icon?: UpdateIcon;
};

// The first batch is for people who have hardly used Regibee yet, so it covers
// everything big from the weeks before the box existed. Its lines share one
// date, the day the box shipped.
export const UPDATES: Update[] = [
  {
    date: "2026-12-01",
    size: "small",
    title: "An event's place suggests addresses as you type, and its map link opens the right spot",
  },
  {
    date: "2026-11-30",
    size: "big",
    icon: "extension",
    title: "Bring your lists over from Elfster, Babylist and Target",
    body: "The Regibee extension for Chrome brings over your Elfster wishlist, Babylist registry or Target registry in a few clicks. An Elfster wishlist can stay in sync, so gifts bought there show as taken here. It also keeps your prices current.",
  },
  {
    date: "2026-11-30",
    size: "big",
    icon: "event",
    title: "More control for event hosts",
    body: "Text invitations from your phone, set a guest limit with a waitlist, show who's coming, and let guests comment. Design the invitation, skip gifts for a potluck, and cancel without deleting.",
  },
  {
    date: "2026-11-30",
    size: "big",
    icon: "phone",
    title: "Regibee for Android",
    body: "Share a product from the Amazon, Target or Walmart app, or from your browser, straight to your list. Regibee links open in the app. The iPhone app is coming soon.",
  },
  {
    date: "2026-11-30",
    size: "big",
    icon: "exchange",
    title: "Gift exchanges",
    body: "Run a Secret Santa name draw, or have everyone give everyone, from an event or a group. Gifts can be mailed, and the host chooses who sees each address.",
  },
  {
    date: "2026-11-30",
    size: "big",
    icon: "palette",
    title: "Lists your way",
    body: "Pick a color and pattern for each list's header, and drag lists and items into order. Keep a list private, share it with only the people who have the link, or make it public.",
  },
  {
    date: "2026-11-30",
    size: "big",
    icon: "idea",
    title: "Gift ideas, just for you",
    body: "Save ideas for gifts you want to give someone. Only you see them.",
  },
  {
    date: "2026-11-30",
    size: "small",
    title: "Pick light or dark mode under Appearance in the account menu.",
  },
  {
    date: "2026-11-30",
    size: "small",
    title: "The baby checklist suggests popular car seats, strollers and cribs you can add in one click.",
  },
  {
    date: "2026-11-30",
    size: "small",
    title: "Choose who sees your birthday, sizes and likes on your profile.",
  },
  {
    date: "2026-11-30",
    size: "small",
    title: "Choose how you hear about gifts: an email for each one, once a day, or off.",
  },
];

/** How many of each kind the box shows at most. */
export const POPUP_LIMITS = { big: 6, small: 4 };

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
