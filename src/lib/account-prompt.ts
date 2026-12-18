// The offer of a free account, for a guest who has just RSVP'd or given a gift:
// a card on the page (src/components/account-prompt.tsx) and a line in the
// confirmation email (accountOfferFor in src/lib/email.ts). It leads with
// something to make, not with keeping track: a guest has the email for that.
//
// It names only what an account made with the same email gets today:
// - their own invitations and wishlists, from the New page
// - the event on the Events tab: listInvitedEventsForUser matches guest rows
//   by the account's confirmed email (src/lib/events-server.ts)
// - their gifts on Saved → Given: loadGiftsGiven matches gifts the same way
//   (src/lib/gifts-given-server.ts)
// - following people, with birthday reminders (src/lib/birthdays-server.ts)
//
// Only a type is imported, so the phone app can share it.

import type { SignupSource } from "./signup-source.ts";

/** "quiet" is an RSVP to an event where asking "Planning something too?" could be in bad taste. */
export type AccountPromptContext = "rsvp" | "quiet" | "gift";

// A meal train is for someone ill, grieving or with a new baby. "Something
// else" is what a host picks for a memorial, since there's no occasion for one.
const QUIET_OCCASIONS = ["meal_train", "other"];

/** Which offer fits under an RSVP to this kind of event. */
export function rsvpPromptContext(eventType: string | null | undefined): AccountPromptContext {
  return !eventType || QUIET_OCCASIONS.includes(eventType) ? "quiet" : "rsvp";
}

/** Closing the card saves this in the browser's localStorage, and it doesn't show again there. */
export const ACCOUNT_PROMPT_CLOSED_KEY = "regibee_account_prompt_closed";

export interface AccountOffer {
  title: string;
  /** What an account gets, most relevant first. */
  benefits: string[];
  /** The main button. It opens sign-up. */
  action: string;
  /** What the confirmation email says after its "Sign up free" link. Null leaves the line out. */
  emailLine: string | null;
  /** Where signing up leads: the New page, or null for the page the guest is on. */
  startAt: string | null;
}

const OFFERS: Record<AccountPromptContext, AccountOffer> = {
  rsvp: {
    title: "Planning something too?",
    benefits: [
      "Send your own invitations and see who's coming, free",
      "Find this event on your Events tab",
      "Follow friends and family, with birthday reminders",
    ],
    action: "Make your own invitation",
    emailLine: "to make your own invitation.",
    startAt: "/dashboard/new?first=events",
  },
  quiet: {
    title: "Keep track of this with a free account",
    benefits: [
      "Find this event on your Events tab",
      "See the gifts you've given",
      "Follow friends and family, with birthday reminders",
    ],
    action: "Make a free account",
    emailLine: null,
    startAt: null,
  },
  gift: {
    title: "Want a wishlist of your own?",
    benefits: [
      "Add things from any store and share one link, free",
      "See every gift you've given in one place",
      "Follow friends and family, with birthday reminders",
    ],
    action: "Make your own wishlist",
    emailLine: "to make your own wishlist.",
    startAt: "/dashboard/new",
  },
};

export function accountOffer(context: AccountPromptContext): AccountOffer {
  return OFFERS[context];
}

/**
 * The line under the buttons. The RSVP and gifts follow an account by its
 * email, so it names the one the guest used. Null without one.
 */
export function accountPromptEmailHint(context: AccountPromptContext, email: string | null | undefined): string | null {
  const trimmed = email?.trim();
  if (!trimmed) return null;
  return `Sign up or log in with ${trimmed} to find ${context === "gift" ? "your gifts" : "this event"} there.`;
}

/** What an account made from the card counts as having come from (src/lib/signup-source.ts). */
export function offerSource(context: AccountPromptContext): SignupSource {
  return `offer_${context}`;
}

/**
 * The sign-up page, with the guest's email and name filled in, so they only
 * have to pick a password. It goes on to `next`: what the offer leads to
 * (AccountOffer.startAt), or the page the guest was on. `from` is where the
 * link is, so a new account can be counted under it.
 */
export function accountSignupHref(
  next: string,
  from: SignupSource,
  email?: string | null,
  name?: string | null,
): string {
  const params = new URLSearchParams({ redirect: next, from });
  const trimmed = email?.trim();
  if (trimmed) params.set("email", trimmed);
  const trimmedName = name?.trim();
  if (trimmedName) params.set("name", trimmedName);
  return `/signup?${params.toString()}`;
}

/** The log-in page, coming back to `returnTo`. It keeps `from` for someone who makes an account there instead. */
export function accountLoginHref(returnTo: string, from: SignupSource): string {
  return `/login?${new URLSearchParams({ redirect: returnTo, from }).toString()}`;
}
