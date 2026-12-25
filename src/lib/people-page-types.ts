// What the Following tab and the Account page show, as src/lib/people-page.ts
// loads them for the website and the phone app. Only types, and only relative
// type imports of shareable files, so the app can share it through @shared/*.

import type { DashboardFollowRequest } from "./dashboard-page-types";
import type { GiftProfile, UpcomingBirthday } from "./gift-profile";
import type { GiftEmails } from "./gift-emails";
import type { AccountEmail } from "./account-email";
import type { ListLook } from "./list-look";
import type { ListedRegistry } from "./registry-listing";
import type { EventWithFriends } from "./shared-events";
import type { PersonalEventType, RegistryType } from "./types";

export interface PersonSummary {
  public_id: string;
  full_name: string | null;
  /** Their profile photo's URL, or null. Missing on someone the account blocked, and from older servers. */
  photoUrl?: string | null;
}

export interface FollowPerson extends PersonSummary {
  status: "pending" | "approved";
  /** They follow the account back, and both follows are approved. */
  mutual?: boolean;
}

/** One of the items in a post on the Friends tab. */
export interface FriendsPostItem {
  id: string;
  title: string;
  imageUrl: string | null;
  /** The picture its owner picked for it, shown when it has no photo (src/lib/gift-art.ts). */
  giftArt?: string | null;
  price: number | null;
}

/**
 * One thing in the Friends tab's What's new feed (src/lib/friends-feed.ts):
 * items someone added to a list, a list they started, or someone who now
 * follows the user back.
 */
export type FriendsPost =
  | {
      id: string;
      kind: "items" | "list";
      person: PersonSummary;
      registry: ListedRegistry;
      /** How many items. For a new list, those from its first day. */
      count: number;
      /** The newest few of them. */
      items: FriendsPostItem[];
      /** ISO time. */
      at: string;
    }
  | { id: string; kind: "friends"; person: PersonSummary; at: string };

export interface FollowingTabData {
  /** Everyone the user follows, approved or waiting. */
  people: FollowPerson[];
  /** Lists from the people who approved the user's follow. */
  registries: (ListedRegistry & { owner: PersonSummary })[];
  /** Lists shared with groups the user is in. */
  shared: (ListedRegistry & { owner: PersonSummary; groupNames: string[] })[];
  birthdays: UpcomingBirthday[];
  /** What the people the user follows did in the last month, newest first. Missing from older servers. */
  posts?: FriendsPost[];
  /** The next event the user has with each friend, soonest first. Missing from older servers. */
  eventsTogether?: EventWithFriends[];
  /** The newest few people who want to follow the user. Missing from older servers. */
  followRequests?: DashboardFollowRequest[];
  /** Everyone who wants to follow the user, shown or not. Missing from older servers. */
  followRequestCount?: number;
  /** The user's own profile, such as /u/jane-doe-k7m2p9qx4t, for sharing it. Missing from older servers. */
  profilePath?: string;
  /** YYYY-MM-DD where the viewer is (src/lib/viewer-today.ts). */
  today: string;
}

export interface AccountRegistry {
  id: string;
  title: string;
  is_public: boolean;
  is_private?: boolean;
  listed_on_profile: boolean;
  /** The owner's choice of who sees it on their profile. Read it with profileAudience. */
  profile_audience?: string | null;
  has_shipping_address: boolean;
  registry_type: RegistryType;
  event_type: PersonalEventType | null;
  /** Its header, icon and photo. */
  look?: ListLook;
}

export interface AccountPageData {
  profile: {
    public_id: string;
    full_name: string | null;
    /** The profile photo's URL, or null. Checked with profilePhotoUrl (src/lib/profile-photos.ts). */
    avatar_url: string | null;
    discoverable: boolean;
    findable_by_email: boolean;
    email_follow_requests: boolean;
    /**
     * Whether they're part of friends in common on profiles
     * (src/lib/friends-in-common.ts). Missing from older servers, and until
     * the setting can be saved.
     */
    show_friends_in_common?: boolean;
    /** What they wrote for everyone who opens their profile, or null. */
    public_note: string | null;
  };
  /** The lists they own, in the order their profile shows them. */
  registries: AccountRegistry[];
  follows: {
    requests: FollowPerson[];
    followers: FollowPerson[];
    following: FollowPerson[];
    blocked: PersonSummary[];
  };
  giftProfile: GiftProfile;
  birthdayEmails: boolean;
  /** How they hear about gifts on lists they manage. Missing from older servers. */
  giftEmails?: GiftEmails;
  /** Whether the weekly planning email is on. Missing from older servers, and when it can't be read. */
  planEmails?: boolean;
  /** The account's saved address, or null. Only its owner sees it. Missing from older servers. */
  shippingAddress?: string | null;
  /** Whether the account has a password (src/lib/account-password.ts). Missing from older servers, and when it can't be read. */
  hasPassword?: boolean;
  /** The account's email address and any change waiting. Missing from older servers. */
  email?: AccountEmail;
}
