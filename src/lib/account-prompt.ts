// The card that offers a signed-out guest a free account, after they RSVP or
// give a gift (src/components/account-prompt.tsx). It names only what an
// account made with the same email gets today:
// - the event on the Events tab: listInvitedEventsForUser matches guest rows
//   by the account's confirmed email (src/lib/events-server.ts)
// - their gifts on Saved → Given: loadGiftsGiven matches gifts the same way
//   (src/lib/gifts-given-server.ts)
// - following people, with birthday reminders (src/lib/birthdays-server.ts)
// - their own wishlist
//
// No imports, so the phone app can share it.

export type AccountPromptContext = "rsvp" | "gift";

/** Closing the card saves this in the browser's localStorage, and it doesn't show again there. */
export const ACCOUNT_PROMPT_CLOSED_KEY = "regibee_account_prompt_closed";

export const ACCOUNT_PROMPT_TITLE = "Keep track of this with a free account";

/** What an account gets, most relevant first. */
export function accountPromptBenefits(context: AccountPromptContext): string[] {
  return context === "rsvp"
    ? ["Find this event on your Events tab", "See the gifts you've given", "Follow friends and family, with birthday reminders"]
    : ["See every gift you've given in one place", "Follow friends and family, with birthday reminders", "Make your own wishlist"];
}

/**
 * The line under the buttons. The RSVP and gifts follow an account by its
 * email, so it names the one the guest used. Null without one.
 */
export function accountPromptEmailHint(email: string | null | undefined): string | null {
  const trimmed = email?.trim();
  return trimmed ? `Sign up or log in with ${trimmed} to see it there.` : null;
}

/**
 * The sign-up page, coming back to `returnTo`, with the guest's email and name
 * filled in, so they only have to pick a password.
 */
export function accountSignupHref(returnTo: string, email?: string | null, name?: string | null): string {
  const params = new URLSearchParams({ redirect: returnTo });
  const trimmed = email?.trim();
  if (trimmed) params.set("email", trimmed);
  const trimmedName = name?.trim();
  if (trimmedName) params.set("name", trimmedName);
  return `/signup?${params.toString()}`;
}

/** The log-in page, coming back to `returnTo`. */
export function accountLoginHref(returnTo: string): string {
  return `/login?${new URLSearchParams({ redirect: returnTo }).toString()}`;
}
