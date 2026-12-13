// What the Following tab and the Account page show, as src/lib/people-page.ts
// loads them for the website and the phone app. Only types, and only relative
// type imports of shareable files, so the app can share it through @shared/*.

import type { GiftProfile, UpcomingBirthday } from "./gift-profile";
import type { GiftEmails } from "./gift-emails";
import type { AccountEmail } from "./account-email";
import type { ListLook } from "./list-look";
import type { ListedRegistry } from "./registry-listing";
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

export interface FollowingTabData {
  /** Everyone the user follows, approved or waiting. */
  people: FollowPerson[];
  /** Lists from the people who approved the user's follow. */
  registries: (ListedRegistry & { owner: PersonSummary })[];
  /** Lists shared with groups the user is in. */
  shared: (ListedRegistry & { owner: PersonSummary; groupNames: string[] })[];
  birthdays: UpcomingBirthday[];
  /** YYYY-MM-DD in UTC. */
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
  /** The account's saved address, or null. Only its owner sees it. Missing from older servers. */
  shippingAddress?: string | null;
  /** The account's email address and any change waiting. Missing from older servers. */
  email?: AccountEmail;
}
