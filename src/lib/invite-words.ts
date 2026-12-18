// What the pages behind an invite link say (src/lib/invite-page-types.ts),
// for the website's cards and the phone app's screens. The phone app shares
// this file, so it only imports others it shares.

import { roleInviteNote, type CoHostRole } from "./event-host-roles.ts";
import type { TextPart } from "./home-feed.ts";
import type { FollowInviteView, HostInvitePage, ListRequestPage, ManagerInvitePage } from "./invite-page-types.ts";

export interface InviteWords {
  title: string;
  body: TextPart[];
  /** A smaller line under it. */
  note?: string;
}

const say = (text: string): TextPart[] => [{ text }];
const bold = (text: string): TextPart => ({ text, strong: true });

/**
 * " on Saturday, May 15, 2027", or nothing for an event with no date. The
 * same as formatEventDate in events.ts, which Node can't load for the tests.
 */
function onDate(date: string | null): string {
  if (!date) return "";
  const day = new Date(`${date}T00:00:00Z`);
  return ` on ${day.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })}`;
}

export function managerInviteWords(page: ManagerInvitePage): InviteWords {
  switch (page.status) {
    case "invalid":
      return { title: "This invite doesn't work", body: say("The link may be wrong, or the invite was taken back.") };
    case "expired":
      return { title: "This invite has expired", body: say(`Ask ${page.ownerName} to send a new one.`) };
    case "used":
      return { title: "This invite was already used", body: say(`Ask ${page.ownerName} to send a new one.`) };
    case "owner":
      return { title: "This is your list", body: [bold(page.listTitle), { text: " is yours, so there's nothing to accept." }] };
    case "manager":
      return {
        title: "You already help manage this",
        body: [{ text: "You already help manage " }, bold(page.listTitle), { text: ", so there's nothing to accept." }],
      };
    case "open":
      return {
        title: "You're invited!",
        body: [bold(page.ownerName), { text: " invited you to help manage " }, bold(page.listTitle), { text: "." }],
        ...(page.signedIn ? {} : { note: "Sign in or create an account to accept." }),
      };
  }
}

export function hostInviteWords(page: HostInvitePage): InviteWords {
  if (page.status === "expired") return { title: "This invitation has expired", body: say("Ask the host for a new one.") };
  const { event, inviter } = page;
  return {
    title: `Co-host ${event.title}`,
    body: [bold(inviter.name), { text: " asked you to co-host " }, bold(event.title), { text: `${onDate(event.event_date)}.` }],
  };
}

/** Under the words, what a co-host who won't be able to edit can do. Null for one who can. */
export function hostInviteRoleNote(page: { viewOnly: boolean; role?: CoHostRole }): string | null {
  return roleInviteNote(page.role ?? (page.viewOnly ? "view" : "edit"));
}
export const HOST_SIGN_IN_NOTE = "Sign in or make a free account to accept.";

/** `view` also has what the page turns into once it's answered. */
export function followInviteWords(view: FollowInviteView | "accepted" | "declined", name: string): InviteWords {
  switch (view) {
    case "signed-out":
      return { title: `${name} wants to follow you`, body: say("If you say yes, they'll see the lists you show on your profile.") };
    case "open":
      return {
        title: `${name} wants to follow you`,
        body: say("If you say yes, they'll see the lists you show followers on your profile. You can remove them anytime."),
      };
    case "accepted":
      return { title: `${name} follows you now`, body: say("They'll see your birthday and the lists you show on your profile.") };
    case "declined":
      return { title: "Invite declined", body: say(`We won't tell ${name}.`) };
    case "own":
      return { title: "This is your invite", body: say("Send the link to the person you invited.") };
    case "answered":
      return { title: "This invite has been answered", body: say("Each invite link works once.") };
    case "expired":
      return { title: "This invite has expired", body: say(`Invites last 30 days. Ask ${name} to send a new one.`) };
    case "invalid":
      return { title: "This invite link doesn't work", body: say("Check that you copied the whole link.") };
  }
}

export function listRequestWords(page: ListRequestPage): InviteWords {
  if (page.status === "gone") {
    return { title: "This link doesn't work anymore", body: say("The event may have been deleted. Ask the host to send it again.") };
  }
  const { event, host, noun } = page;
  return {
    title: `Make your ${noun}`,
    body: [
      bold(host.name),
      { text: " is planning " },
      bold(event.title),
      { text: `${onDate(event.event_date)} and asked you to make a ${noun}.` },
    ],
    note:
      page.status === "done"
        ? "A list was already made from this link, and it's on the invitation."
        : `It goes on the invitation when you make it. ${host.name} can't change it.`,
  };
}
