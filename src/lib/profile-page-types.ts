// What a profile (/u/<profile>) shows its viewer, as src/lib/profile-page.ts
// loads it for the website's page and the phone app (src/app/api/app/data).
// Only types, and only relative imports, so the app can share it through its
// @shared/* path.

import type { GiftsBetween } from "./gift-history";
import type { GiftProfile } from "./gift-profile";
import type { SavedIdeas } from "./gift-ideas";
import type { HeaderChoice } from "./list-headers";
import type { PersonSummary } from "./people-page-types";
import type { ListedRegistry } from "./registry-listing";
import type { SharedEvent } from "./shared-events";

export interface ProfilePageData {
  /** The profile's link as it is now, "/u/<name>-<id>". An old link has another path, which the website redirects. */
  path: string;
  /** The random id in the profile's link, which following someone takes. */
  publicId: string;
  fullName: string | null;
  photoUrl: string | null;
  /** The band's color and pattern: their choice, or the default for this profile. */
  header: HeaderChoice;
  /** What the person wrote for everyone who opens their profile. */
  publicNote: string | null;
  /** The lists this viewer may see, in the order to show them. */
  registries: ListedRegistry[];
  /** Events the viewer and this person both go or went to. Only the viewer sees them. */
  sharedEvents: SharedEvent[];
  /**
   * People who are friends with both the viewer and this person, by name
   * (src/lib/friends-in-common.ts). Empty for anyone who isn't this person's
   * friend. Missing from older servers.
   */
  friendsInCommon?: PersonSummary[];
  /**
   * The parts of the gift profile this viewer may see (visibleGiftProfile).
   * On their own profile it holds their choices of who sees each part too.
   */
  giftProfile: GiftProfile;
  /**
   * The signed-in viewer's own gift ideas for this person, when they linked a
   * name to them (src/lib/gift-idea-people-server.ts). Only the viewer may
   * see it. Missing from older servers, and when there are none.
   */
  savedIdeas?: SavedIdeas;
  /**
   * The gifts between the signed-in viewer and this person, from the viewer's
   * own gift history (src/lib/gift-history.ts). Only the viewer may see it.
   * Missing from older servers, and for someone they don't follow and have no
   * gifts with.
   */
  giftsBetween?: GiftsBetween;
  isOwnProfile: boolean;
  /** How the viewer follows this person, for the Follow button. */
  relation: {
    state: "signed-out" | "none" | "pending" | "approved" | "blocked";
    /** This person follows the viewer, with the viewer's approval. */
    followsYou: boolean;
  };
  /** Today where the viewer is (src/lib/viewer-today.ts), YYYY-MM-DD, for the countdowns. */
  today: string;
}
