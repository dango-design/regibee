// The page loaders and server actions the phone app may call without a
// signed-in account (src/app/api/app/data and action). They are the ones the
// website already lets anyone use on its guest pages: the invitation, someone
// else's list, a profile, a group gift and the invite
// links.
//
// The app shares this file through `@shared/*`, so it has no imports.
//
// Three kinds of caller reach those routes:
// - "account": a signed-in account's access token. It may call everything.
// - "guest": an anonymous Supabase session's token. The website gives a guest
//   one when they reserve a gift, and a signed-out app holds its own. It may
//   call the guest loaders and the guest actions.
// - "nobody": no token. It may call the guest loaders only. A guest action
//   needs a session, so the action doesn't make a new anonymous user on the
//   server for each call.
//
// Before adding a name here, check that the website's guest page calls it
// for signed-out visitors, and that it reads nothing an account owns. Anything
// left off still needs a signed-in account: starting a group gift does on the
// website too ("Sign in to start a group gift."), so it isn't here.
//
// A guest has no account, so they never agreed to the terms of use at sign-up.
// Before adding an action that saves something other people read, put the
// AgreeToTerms line on its form (see "Agreeing to the terms" in CLAUDE.md).

/**
 * Page loaders (src/lib/app-loaders.ts) anyone may call. The demo ones build
 * the app's "Look around first" from sample data and read no database
 * (src/lib/demo-app-loaders.ts).
 */
export const GUEST_LOADERS: readonly string[] = [
  "invitationPage",
  "publicList",
  // Anyone with a profile's link can open it, and sees only what the person
  // shows everyone.
  "profilePage",
  // Anyone with a group gift's link can see it and chip in.
  "groupGiftPage",
  // An invite's link says who sent it and what it's for, signed in or not.
  // Accepting needs an account. An address request says nothing signed out.
  "managerInvite",
  "hostInvite",
  "followInvite",
  "listRequest",
  "addressRequest",
  "demoEventsTab",
  "demoEventPage",
  "demoFollowingTab",
  "demoGiftsGiven",
  "demoHome",
];

/** Server actions ("<module>.<name>" in src/app/api/app/action/route.ts) a guest session may call. */
export const GUEST_ACTIONS: readonly string[] = [
  "events.submitRsvp",
  // A guest on their own link fills in or changes answers to the host's
  // questions after they RSVP. It finds the guest by their token.
  "events.saveRsvpAnswers",
  // A guest on their own link asks the host to change their email. It finds
  // the guest by their token, and a host approves it.
  "events.requestEmailChange",
  // A guest on their own link posts on the invitation's comment wall,
  // deletes their own comments and reacts to other people's. All three find
  // the guest by their token.
  "eventComments.postEventComment",
  "eventComments.deleteEventComment",
  "eventComments.toggleCommentReaction",
  "registry.reserveItem",
  "registry.confirmGift",
  "registry.releaseGift",
  "registry.contributeToCashFund",
  "registry.coverParentPurchasedItem",
  "registry.suggestItem",
  // A guest asks the list's owner where to send a gift. The address goes to
  // the email they type, never back to the app.
  "addressRequests.askForAddress",
  // Anyone with a group gift's link can chip in. Changing or taking back a
  // pledge takes the pledge's own token.
  "groupGifts.pledgeToGroupGift",
  "groupGifts.changePledge",
  "groupGifts.withdrawPledge",
  // Anyone who can see a profile, an invitation, a list or a comment can
  // report it, signed in or out. It's limited by the address it comes from.
  "reports.sendReport",
];

export type AppCaller = "account" | "guest" | "nobody";

export type AppCall = { loader: string } | { action: string };

/**
 * Why the routes refuse this call from this caller, or null when it may run.
 * The words and status codes are the ones the routes used before guests could
 * call them, so older app builds read them the same way.
 */
export function appCallRefusal(caller: AppCaller, call: AppCall): { error: string; status: number } | null {
  if (caller === "account") return null;
  if ("loader" in call && GUEST_LOADERS.includes(call.loader)) return null;
  if ("action" in call && caller === "guest" && GUEST_ACTIONS.includes(call.action)) return null;
  return caller === "guest"
    ? { error: "Guests don't have an account.", status: 403 }
    : { error: "Sign in first.", status: 401 };
}

/** The app may call this loader without signing in. */
export function isGuestLoader(loader: string): boolean {
  return GUEST_LOADERS.includes(loader);
}

/** The app may run this action with its guest session. */
export function isGuestAction(action: string): boolean {
  return GUEST_ACTIONS.includes(action);
}
