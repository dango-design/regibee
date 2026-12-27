// What the My registries tab shows, as src/lib/dashboard-page.ts loads it for
// the website's page and the phone app. Only types, and only relative type
// imports of shareable files, so the app can share it through @shared/*.

import type { EventCardLook } from "./event-design";
import type { EventType, RsvpStatus, RsvpSummary } from "./events";
import type { UpcomingBirthday } from "./gift-profile";
import type { ListProgress } from "./gifts";
import type { PersonalEventType, RegistryType } from "./types";

/** Someone else who manages a list: its owner or a co-manager. */
export interface DashboardManager {
  /** Their profile's name, or "Regibee member". */
  name: string;
  /** Their profile photo's URL, or null for their initials. */
  photoUrl: string | null;
}

/** One list's card. */
export interface DashboardCard {
  id: string;
  owner_id: string;
  title: string;
  slug: string;
  event_date: string | null;
  is_public: boolean;
  is_private: boolean;
  listed_on_profile: boolean;
  photo_url: string | null;
  registry_type: RegistryType;
  event_type: PersonalEventType | null;
  honoree_names: string | null;
  settings: Record<string, unknown> | null;
  created_at: string;
  /** "owner" for the user's own lists, "manager" for lists shared with them. */
  role: "owner" | "manager";
  totalItems: number;
  /**
   * How many items are gifted. An item a manager bought counts only once
   * guests cover it or they mark it as gifted (src/lib/gifts.ts).
   */
  fulfilledItems: number;
  /** Where each item stands. Missing from older servers' answers. */
  progress?: ListProgress;
  totalValue: number;
  /** The newest three gifts: "Ana reserved an item". Empty while reservations are hidden. */
  recentActivity: { id: string; name: string; action: string }[];
  /** Gifts reserved on this list in the last 7 days. 0 while reservations are hidden. */
  giftsThisWeek: number;
  /** The owner hides what's been reserved from themselves. */
  reservationsHidden: boolean;
  /**
   * With reservations hidden: how many gifts have been revealed to the owner,
   * after an event or a gift check-in. The counts above hold only those.
   * Missing from older servers' answers.
   */
  revealedGifts?: number;
  /**
   * Everyone else who manages the list, owner first. Empty when only the
   * viewer manages it. Missing from older servers' answers.
   */
  managers?: DashboardManager[];
}

/**
 * An event in "Coming up" (src/lib/upcoming-events.ts). Its look is what its
 * card on the Events tab draws. Older servers send none of it.
 */
export interface DashboardEvent extends EventCardLook {
  id: string;
  slug: string;
  title: string;
  eventType: EventType;
  /** YYYY-MM-DD, today or later, or yesterday for one that runs past midnight and is still on. */
  eventDate: string;
  /** It has started and hasn't ended (eventProgress in src/lib/event-times.ts). Missing from older servers. */
  onNow?: boolean;
  /** "2 – 5 PM PDT", or null without a time. */
  time: string | null;
  /** The invitation's uploaded picture. */
  imageUrl?: string | null;
  /**
   * "host": the user hosts or co-hosts it, and it opens the event's page.
   * "guest": someone else hosts it and the user is on its guest list. It
   * opens the invitation on the user's own guest link.
   * "celebrating": someone else hosts it and it links one of the user's
   * lists, like a shower a friend is throwing. It opens the invitation.
   */
  role: "host" | "guest" | "celebrating";
  /** RSVPs so far. Only for events the user hosts. */
  summary: Pick<RsvpSummary, "guests" | "attending" | "maybe" | "pending"> | null;
  /** The user's own reply. Only for events they're a guest at. */
  rsvp?: RsvpStatus;
  /** The user's guest link token, for /e/<slug>?g=<token>. Only for events they're a guest at. */
  guestToken?: string;
}

/**
 * An invitation the user hasn't answered, for "Needs you"
 * (waitingForReply in src/lib/upcoming-events.ts).
 */
export interface DashboardRsvpRequest extends EventCardLook {
  /** The event's id. */
  id: string;
  slug: string;
  title: string;
  eventType: EventType;
  /** YYYY-MM-DD, today or later, or null when the event has no date yet. */
  eventDate: string | null;
  /** As on DashboardEvent. */
  onNow?: boolean;
  /** "2 – 5 PM PDT", or null without a time. */
  time: string | null;
  imageUrl: string | null;
  /** The "Hosted by" line on the invitation, or null when the host left it empty. */
  hostedBy: string | null;
  /** The reply-by date, YYYY-MM-DD, or null without one or once it's past. */
  replyBy: string | null;
  /** The user's guest link token, for /e/<slug>?g=<token>. */
  guestToken: string;
}

/** Someone waiting for the user to approve their follow. */
export interface DashboardFollowRequest {
  /** Their profile's public id, which approveFollower and removeFollower take. */
  publicId: string;
  /** Their profile's name, or "Regibee member". */
  name: string;
  photoUrl: string | null;
}

/**
 * A list with details the extension read that no manager has reviewed yet:
 * new prices from a price check, or a photo and price filled in.
 */
export interface DashboardDetailReview {
  listId: string;
  listTitle: string;
  /** How many items have something to review. */
  items: number;
  /** Every change is a new price for an item that had one. */
  pricesOnly: boolean;
}

/** A list whose owner is asked whether to see what's been reserved so far. */
export interface DashboardGiftCheckIn {
  listId: string;
  listTitle: string;
}

/**
 * Something that happened lately on a list the user manages or an event they
 * host. Newest first. The text is made by homeUpdateText (src/lib/home-feed.ts).
 *
 * - "gifts": guests reserved or gave gifts. `name` is set when there was one.
 *   Never sent for a list whose owner hides what's been reserved.
 * - "items": a co-manager added items. `name` is who.
 * - "suggestions": guests suggested items. `name` is set when there was one.
 * - "rsvps": guests answered the user's invitation. `yes` counts the ones who
 *   said yes, and `name` is set when there was one.
 */
export interface DashboardUpdate {
  /** Unique in the list. */
  id: string;
  kind: "gifts" | "items" | "suggestions" | "rsvps";
  /** For "rsvps", the event. Otherwise the list. */
  targetId: string;
  /** The list's or event's title. */
  targetTitle: string;
  count: number;
  /** One item's title, when `count` is 1 and the kind has an item. */
  itemTitle: string | null;
  /** Who did it, when it was one person. */
  name: string | null;
  /** For "items", the co-manager's photo. */
  photoUrl: string | null;
  /** For "rsvps", how many said yes. */
  yes: number;
  /** The newest of them. ISO time. */
  at: string;
}

/** Items someone the user follows added lately to a list the user can see on their profile. */
export interface DashboardFollowingUpdate {
  /** The list's id. Unique in the list. */
  id: string;
  /** The list's slug, for /r/<slug>. */
  slug: string;
  listTitle: string;
  ownerName: string;
  ownerPhotoUrl: string | null;
  /** How many items they added. */
  count: number;
  /** Up to three of them, newest first. */
  items: { id: string; title: string; imageUrl: string | null }[];
  /** The newest of them. ISO time. */
  at: string;
}

/**
 * A co-host invitation emailed to the user that they haven't accepted yet
 * (listHostInvitesForUser in src/lib/events-server.ts). They accept it at
 * /host-invite/<token>.
 */
export interface DashboardHostInvite {
  /** The invitation's id. */
  id: string;
  token: string;
  /** The event's title. */
  title: string;
  /** The event's date, like "Sat, Dec 12", or null without one. */
  dateText: string | null;
  /** Who asked. */
  inviterName: string;
}

/** A guest waiting for the user's address (src/lib/address-requests.ts). */
export interface DashboardAddressRequest {
  id: string;
  /** The guest's name, as they typed it. */
  name: string;
  listTitle: string;
}

/**
 * "Who gave you what this Christmas?" (src/lib/gift-roundup.ts). Only for the
 * account whose Home it is, never on the support team's copy.
 */
export interface DashboardGiftRoundup {
  /** Names its page, /dashboard/following/gifts/round-up/<key>. */
  key: string;
  question: string;
  /** "8 people are ready to fill in." */
  line: string;
  /** A few of the people, a couple's two together. `linked`: the viewer follows them. */
  faces: { name: string; photoUrl: string | null; linked: boolean }[][];
  /** How many more there are. */
  more: number;
}

export interface DashboardData {
  /** The user's own lists, newest first. */
  owned: DashboardCard[];
  /** Lists they help manage, newest first. */
  shared: DashboardCard[];
  /**
   * Every list they own or help manage, in the order they chose
   * (src/lib/list-order.ts). Missing from older servers' answers: then show
   * owned, then shared.
   */
  lists?: DashboardCard[];
  /** Gifts reserved in the last 7 days, an item on several lists counted once. */
  giftsThisWeek: number;
  /** People waiting for the user to approve their follow. */
  followRequestCount: number;
  /** None of their lists is on their profile yet. */
  showProfilePrompt: boolean;
  /**
   * "Coming up": the next few dated events from today on, soonest first, that
   * the user hosts, is invited to, or that celebrate them. Empty for guests.
   * It holds the dated ones in `rsvpRequests` too, for older app builds. Show
   * the rest with comingUpEvents (src/lib/home-feed.ts).
   */
  upcomingEvents: DashboardEvent[];
  /** YYYY-MM-DD where the user is (src/lib/viewer-today.ts), for the cards' countdowns. */
  today: string;

  // Home's sections. Each is missing from older servers' answers, and empty
  // for guests (anonymous sessions) and on the Gift lists tab, which doesn't
  // show them.

  /** Invitations the user hasn't answered, soonest first, with no-date events last. */
  rsvpRequests?: DashboardRsvpRequest[];
  /** The newest few follow requests, to answer on Home. */
  followRequests?: DashboardFollowRequest[];
  /** Co-host invitations waiting for the user's answer. */
  hostInvites?: DashboardHostInvite[];
  /** Guests who asked for the user's address, newest first. */
  addressRequests?: DashboardAddressRequest[];
  /** Lists with new prices or filled-in details to review. */
  detailReviews?: DashboardDetailReview[];
  /** The user's lists whose gift check-in is due (src/lib/gift-checkin.ts). */
  giftCheckIns?: DashboardGiftCheckIn[];
  /** What happened lately on the user's lists and events. */
  updates?: DashboardUpdate[];
  /** What people the user follows added lately. */
  followingUpdates?: DashboardFollowingUpdate[];
  /** Birthdays coming up soon of people the user follows. */
  birthdays?: UpcomingBirthday[];
  /** Gifts to write down after Christmas or the user's own party. Null for none. */
  giftRoundup?: DashboardGiftRoundup | null;
}
