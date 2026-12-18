// What the pages behind an emailed or shared link show: helping manage a
// list (/invite), co-hosting an event (/host-invite), letting someone follow
// you (/follow-invite), making a list for an event (/list-request), and
// sending a guest your address (/address-request). src/lib/invite-pages.ts
// loads them for the website's pages and the phone app (src/app/api/app/data).
// Their words are in src/lib/invite-words.ts. Only types, and only relative
// imports, so the app can share it through its @shared/* path.

import type { AddressRequestStatus } from "./address-requests";
import type { CoHostRole } from "./event-host-roles";
import type { EventDetails } from "./events";
import type { HeaderChoice } from "./list-headers";
import type { ListLook } from "./list-look";
import type { ProfileRef } from "./profile-link";

/** Whoever sent the link: their name, photo, and the band of their profile. */
export interface InvitePerson {
  name: string;
  photoUrl: string | null;
  /** Null when their account is gone: the default band. */
  header: HeaderChoice | null;
}

/** What the event's cover needs, as the invitation draws it. */
export type EventCoverData = Pick<
  EventDetails,
  "title" | "event_date" | "event_type" | "image_url" | "theme_color" | "header_pattern" | "title_font" | "design"
>;

export type ManagerInvitePage =
  | { status: "invalid" }
  | { status: "expired"; ownerName: string }
  | { status: "used"; ownerName: string }
  // The viewer manages the list already, so there's nothing to accept.
  | { status: "manager"; registryId: string; listTitle: string; look: ListLook | null }
  | { status: "owner"; registryId: string; listTitle: string; look: ListLook | null }
  | {
      status: "open";
      signedIn: boolean;
      ownerName: string;
      listTitle: string;
      /** Null when the list is gone. */
      look: ListLook | null;
      inviter: InvitePerson;
    };

export type HostInvitePage =
  | { status: "expired" }
  | {
      status: "open";
      signedIn: boolean;
      event: EventCoverData;
      inviter: InvitePerson;
      /** They'll see the event but can't change it. For app builds from before `role`. */
      viewOnly: boolean;
      /** What they'll be able to do. Missing from older servers. */
      role?: CoHostRole;
    };

export type FollowInviteView = "signed-out" | "open" | "own" | "answered" | "expired" | "invalid";

export interface FollowInvitePage {
  view: FollowInviteView;
  signedIn: boolean;
  /** Who wants to follow. Null when the link doesn't match an invite. */
  inviter: ProfileRef | null;
  inviterPhotoUrl: string | null;
  inviterHeader: HeaderChoice | null;
  /** How the viewer follows the inviter already: null when they don't. */
  followingInviter: "pending" | "approved" | null;
}

export type ListRequestPage =
  | { status: "gone" }
  | {
      /** "done" once a list was made from the link. */
      status: "open" | "done";
      signedIn: boolean;
      event: EventCoverData;
      eventSlug: string;
      host: InvitePerson;
      /** "wishlist", "baby registry" or "wedding registry". */
      noun: string;
    };

/** What a list's owner needs to answer a request for their address. */
export interface AddressRequestView {
  id: string;
  name: string;
  email: string;
  status: AddressRequestStatus;
  listTitle: string;
  /** Fills in the address: the one saved on the account, or on another of their lists. */
  address: string;
  /** `address` is already saved on the account. */
  saved: boolean;
}

export interface AddressRequestPage {
  signedIn: boolean;
  /** Null when signed out, or when the request isn't for this account. */
  request: AddressRequestView | null;
}
