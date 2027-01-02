// What an event's invitation page loads (loadInvitationPage in
// src/lib/invitation-page.ts): the website's page at /e/<slug> and the phone
// app's invitation screen both show this.
//
// The phone app imports this file too, so it imports only other shared
// files, with relative paths, and nothing that runs on a server.

import type { EventAlbum } from "./event-photos";
import type { EventDetails, ExchangeGiftee, ExchangeKind, GiftExchange, GuestWishList, LinkedRegistry, RsvpStatus } from "./events";
import type { InvitationUpdate } from "./event-updates";
import type { AddressAudience } from "./exchange-addresses";
import type { InvitationComments, InvitationGuestList } from "./event-guest-list";
import type { RsvpClosedReason } from "./event-rsvp-rules";
import type { EventGroupGift } from "./group-gifts";
import type { RsvpAnswers, RsvpQuestion } from "./rsvp-questions";
import type { GuestSignupRow } from "./signups";
import type { HostedByPerson } from "./shown-hosts";
import type { ListLook } from "./list-look";
import type { SavedIdeas } from "./gift-ideas";

/**
 * The event as its invitation shows it. Only these fields leave the server:
 * not the owner, the guest list or the host's email settings.
 */
export type InvitationEvent = Pick<
  EventDetails,
  | "event_type"
  | "title"
  | "hosted_by"
  | "event_date"
  | "start_time"
  | "end_time"
  | "time_zone"
  | "location_name"
  | "location_address"
  | "message"
  | "image_url"
  | "rsvp_by"
> &
  Partial<
    Pick<
      EventDetails,
      | "gift_note"
      | "theme_color"
      | "video_url"
      | "cancelled_at"
      | "cancel_note"
      | "header_pattern"
      | "title_font"
      | "location_place_id"
      | "design"
    >
  > & {
    /**
     * The "Hosted by" line, each person with a link to their profile or none
     * (src/lib/shown-hosts.ts). Missing when nobody on it links, and from
     * older servers: then hosted_by is the line.
     */
    hosted_by_people?: HostedByPerson[] | null;
  };

/** A registry linked to the event, as the invitation shows it. */
export interface InvitationRegistry extends LinkedRegistry {
  /** Whose list it is: "Remi & Max". */
  honoree?: string | null;
  /** Its header's color and pattern, kind and photo, drawn beside its link. Older servers send none. */
  look?: ListLook;
  /** A few gifts still needed. The invitation shows up to three of their pictures. */
  items?: { id: string; title: string; image_url: string | null; price: number | null }[];
  /** How many items still need a giver. */
  itemsLeft?: number;
  /**
   * Everyone gives everyone: whose list it is, to show it like a guest's.
   * Their account name, or the names written on the list.
   */
  ownerName?: string | null;
  /**
   * The viewer owns this list. Nobody shops their own list, so its button
   * opens the viewer's own page for it instead, by `id`.
   */
  isYours?: boolean;
  /** The list's id. Your own list opens on your own page for it, by its id. */
  id?: string;
}

/** A sign-up sheet as the invitation shows it. */
export interface InvitationSignup {
  title: string;
  note: string | null;
  rows: GuestSignupRow[];
  /** A meal train: guests pick a day to help instead of coming to something. */
  mealTrain?: boolean;
}

/** The guest on a personal RSVP link, as the RSVP form shows them. */
export interface RsvpGuest {
  /** Their guest id, which their family's RSVP names them by. Missing from older servers. */
  id?: string;
  name: string;
  /**
   * Added by another guest without a name, so `name` reads "Maria's guest"
   * (src/lib/households.ts). Missing from older servers.
   */
  unnamed?: boolean;
  /**
   * The email the host has for them, shown locked on their own link. Anyone
   * holding the link sees it. Missing from older servers.
   */
  email?: string | null;
  /** The email came from their Regibee account, so they can't ask to change it (src/lib/guest-email-change.ts). */
  emailFromAccount?: boolean;
  /**
   * This guest is the signed-in viewer: the row linked to their account, or
   * the one with their confirmed email. The form leaves out "Not you?", which
   * would only open the same invitation again. Missing from older servers.
   */
  yours?: boolean;
  /** A new email they asked for, waiting for a host. */
  requestedEmail?: string | null;
  /**
   * "requested" or "declined" on the link of someone who asked to join: they
   * see their request, and nothing only guests see.
   */
  status: RsvpStatus;
  /** On a request: the answer it asked with. */
  requestedStatus?: "yes" | "maybe";
  note: string | null;
  /** Their own answer about the gift exchange, with their wishlist and address. */
  inExchange?: boolean;
  wishlistUrl?: string | null;
  giftIdeas?: string | null;
  shippingAddress?: string | null;
  /** Their answers to the host's questions. */
  answers?: RsvpAnswers;
  /** The guest is a child. */
  kid?: boolean;
  /**
   * Everyone else in the guest's family, who the guest can answer for
   * (src/lib/family-rsvp.ts), in the family's order. Empty for a guest on
   * their own. Missing from older servers.
   */
  family?: RsvpPerson[];
  /**
   * Older app builds: how many people the RSVP counts, the family's people
   * coming included, and the kids among them.
   */
  partySize: number;
  kidsCount?: number;
  /**
   * Older app builds: the family's people, for picking who's coming. Each
   * id is a guest's id now. Only for a family.
   */
  members?: { id: string; name: string; kid?: boolean; going?: boolean }[];
  /** Older app builds: the people brought, now guests in the family. Always empty. */
  party?: { name: string; kid?: boolean; email?: string }[];
  /** Older app builds: the guest has an email address of their own. */
  hasEmail?: boolean;
}

/** Someone in the guest's family, on their RSVP form. */
export interface RsvpPerson {
  /** Their guest id. */
  id: string;
  name: string;
  /** Added without a name: their name is "Maria's guest". */
  unnamed?: boolean;
  kid?: boolean;
  /** Their own answer: pending before anyone answered for them. */
  status: RsvpStatus;
  /** Their own answers to the questions asked for each person. */
  answers?: RsvpAnswers;
  /**
   * The family added them on the RSVP form, so it can rename them, change
   * their email or take them off. The host's people stay as the host has them.
   */
  addedByFamily?: boolean;
  /** For someone the family added: the email the family gave them. Nobody else's address goes to the page. */
  email?: string | null;
  inExchange?: boolean;
  wishlistUrl?: string | null;
  giftIdeas?: string | null;
  shippingAddress?: string | null;
}

/** What the wishlist step after an RSVP needs, on an everyone-gives-everyone event. */
export interface RsvpWishlistData {
  /**
   * The guest's wishlist now, or null. A Regibee list has its title, and its
   * id when it's one of the signed-in account's own lists, so they can add to it.
   */
  current: { url: string; title: string | null; ownListId: string | null } | null;
  giftIdeas: string | null;
  /**
   * More of the guest's own lists on the event, besides their wishlist, like
   * one they keep for their child. Each has its id when their account owns it.
   */
  more?: { id: string; title: string; ownListId: string | null }[];
  /** The signed-in account's own lists that others can open. Null when signed out. */
  account: { lists: { id: string; title: string }[] } | null;
  /** The host's color for the invitation, which fills the step. None leaves it without a fill. */
  themeColor?: string | null;
}

/** What the RSVP form needs. */
export interface InvitationRsvp {
  /** The guest from a personal link, or null for someone on the plain event link. */
  guest: RsvpGuest | null;
  /** Whether people without a personal link can RSVP. */
  openRsvp: boolean;
  /**
   * With openRsvp, an RSVP from the plain link is a request to join, which a
   * host approves (src/lib/event-rsvp-rules.ts). Missing from older servers.
   */
  askToJoin?: boolean;
  /**
   * The form can post a public message to the comments with the RSVP
   * (`publicMessage` on submitRsvp). Missing from older servers.
   */
  publicMessage?: boolean;
  /**
   * How many people the guest's family can grow to on the form (familyLimit
   * in src/lib/households.ts), them and their family included. Older app
   * builds read it as how many one RSVP can count.
   */
  maxPartySize: number;
  /** Ask whether each person is a kid. */
  askKids: boolean;
  /**
   * The event's gift exchange, when it has one. `addresses` says who sees the
   * guest's shipping address, when everyone gives everyone and gifts are mailed.
   */
  exchange: { kind: ExchangeKind; mailed: boolean; drawn: boolean; addresses?: AddressAudience } | null;
  /** Everyone gives everyone: the guest's wishlist, for the step after they RSVP. */
  wishlist: RsvpWishlistData | null;
  /** The event's day is over. */
  passed: boolean;
  /** The event's sign-up sheet, as this guest sees it. Guests pick rows in the form. */
  signup: { title: string; rows: GuestSignupRow[] } | null;
  /** A meal train: guests say whether they can help and pick days, with no party size. */
  mealTrain: boolean;
  /** What the host asks besides how many are coming. */
  questions: RsvpQuestion[];
  /**
   * Why the event takes no more RSVPs, besides its day passing (`passed`):
   * "cancelled" or "deadline". Missing from older servers.
   */
  closed?: RsvpClosedReason | null;
  /** Spots left under the event's limit, or null when it has none. A "yes" past it goes on the waitlist. */
  spotsLeft?: number | null;
  /**
   * The guest on their own link has only a save the date so far
   * (waitingForInvitation in src/lib/event-sends.ts): the page says the
   * invitation is coming instead of asking for an RSVP. Missing from older servers.
   */
  waitingForInvitation?: boolean;
}

export interface InvitationPageData {
  slug: string;
  event: InvitationEvent;
  /** The registries the event links, in order. */
  registries: InvitationRegistry[];
  exchange: Pick<GiftExchange, "kind" | "budget" | "draw_by" | "mailed" | "drawn_at" | "address_audience" | "family_can_draw"> | null;
  /**
   * Everyone gives everyone: each guest's wishlist, for the event's guests
   * and hosts only. Null for anyone else, who sees only the host's lists.
   */
  wishLists: { lists: GuestWishList[]; waitingCount: number } | null;
  /** The guest's own RSVP token, when the link had one that's still on the guest list. */
  guestToken: string | null;
  /** The link had a token that's no longer on the guest list. */
  staleToken: boolean;
  /** The viewer hosts the event, so the invitation offers no Report. Missing from older servers. */
  viewerIsHost?: boolean;
  /**
   * Add-to-calendar links, when the event has a date. `ics` is a path on the
   * website, such as "/e/<slug>/calendar".
   */
  calendar: { google: string; ics: string } | null;
  signup: InvitationSignup | null;
  /** A meal train's drop-off address, held back until the guest signs up. */
  addressHidden: boolean;
  /**
   * The host hides the full address and the link for joining online from this
   * viewer (seesFullAddress): `event` has only the address's city and state.
   * Missing from older servers.
   */
  detailsHidden?: boolean;
  /** With detailsHidden: answering is all it takes to see them (addressWaitText). Missing from older servers. */
  addressAfterRsvp?: boolean;
  /** The host's messages and changes to the date, time or place, newest first. */
  updates: InvitationUpdate[];
  /**
   * Who this guest drew in the gift exchange, on their own link once names
   * are drawn. `wishlistHref` is a path on the website for a Regibee
   * wishlist (through the event, so gifts stay secret), or any store's link.
   */
  santa: { giftee: ExchangeGiftee; budget: string | null; mailed: boolean; wishlistHref: string | null } | null;
  rsvp: InvitationRsvp;
  /** Group gifts started from this event, on a guest's own link only. */
  groupGifts: EventGroupGift[];
  /**
   * Who's coming, when the host shows the guest list
   * (src/lib/event-guest-list.ts). Names only for guests on their own link
   * and hosts. Null when the host keeps it hidden. Missing from older servers.
   */
  guestList?: InvitationGuestList | null;
  /** The comment wall, for guests on their own link and hosts, when the host allows comments. */
  comments?: InvitationComments | null;
  /** The photo album, for guests on their own link and hosts. The phone app doesn't show it yet. */
  album?: EventAlbum | null;
  /**
   * The signed-in viewer's own gift ideas for the people the event is for
   * (src/lib/gift-idea-people-server.ts). Only the viewer may see them.
   * Missing from older servers, and when there are none.
   */
  savedIdeas?: SavedIdeas[];
}

/**
 * A gift link on the invitation. With the guest's token it goes through the
 * event (/e/<event>/gifts), which tells the list who the guest is, so a gift
 * is matched to their RSVP.
 */
export function invitationGiftPath(eventSlug: string, guestToken: string | null | undefined, listSlug: string): string {
  return guestToken
    ? `/e/${eventSlug}/gifts?g=${encodeURIComponent(guestToken)}&to=${encodeURIComponent(listSlug)}`
    : `/r/${listSlug}`;
}
