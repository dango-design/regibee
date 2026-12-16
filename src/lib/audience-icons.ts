// The icon and words for each "who sees this" choice, for the button in a
// section's header and the list of choices it opens. The website
// (src/components/audience-button.tsx) and the phone app
// (mobile/src/components/audience-button.tsx) both read them from here, so
// they say the same thing.
//
// Three kinds of choice use it: who sees each part of a person's gift profile
// (src/lib/gift-profile.ts), who sees a list on its owner's profile
// (src/lib/list-access.ts), and who sees the message on a guest's RSVP. The
// rules stay in those files.
//
// Only relative imports of shared files, so the phone app can use it.

import {
  BIRTHDAY_REMINDER_DAYS,
  GIFT_PROFILE_AUDIENCE_LABELS,
  GIFT_PROFILE_AUDIENCES,
  type GiftProfileAudience,
  type GiftProfileSection,
} from "./gift-profile.ts";
import {
  PROFILE_AUDIENCE,
  PROFILE_AUDIENCE_LINK_NOTE,
  PROFILE_AUDIENCES,
  profileAudienceChoices,
  type ListVisibility,
  type ProfileAudience,
} from "./list-access.ts";

/**
 * Which picture goes with a choice. Each platform draws its own:
 * lock is only me (or only the hosts), users is friends, user-check is
 * followers, globe is everyone, message is everyone who sees the comments.
 */
export type AudienceIcon = "lock" | "users" | "user-check" | "globe" | "message";

/** One row in the list of choices. */
export interface AudienceOption<T extends string = string> {
  value: T;
  label: string;
  /** One line under the label that says what the choice means. */
  detail: string;
  icon: AudienceIcon;
  /** Shown but can't be picked, with `detail` saying why. */
  disabled?: boolean;
}

const ICON_FOR: Record<GiftProfileAudience | ProfileAudience, AudienceIcon> = {
  private: "lock",
  hidden: "lock",
  friends: "users",
  followers: "user-check",
  everyone: "globe",
};

export function audienceIcon(value: GiftProfileAudience | ProfileAudience): AudienceIcon {
  return ICON_FOR[value];
}

/** Who sees a part of your own gift profile, said beside the part (AudienceIcon on the website, GiftProfileDetails in the app). */
export const SEEN_BY_WORDS: Record<GiftProfileAudience, string> = {
  private: "Only you see this",
  friends: "Friends see this",
  followers: "Followers see this",
  everyone: "Everyone sees this",
};

// ── Gift profile parts ───────────────────────────────────────────────────

const FRIENDS_MEANING = "People you follow who follow you back.";

const GIFT_PROFILE_MEANINGS: Record<GiftProfileAudience, string> = {
  private: "Just you.",
  friends: FRIENDS_MEANING,
  followers: "Followers you approve.",
  everyone: "Anyone who opens your profile or wishlists.",
};

/** The choices for one part of a person's own gift profile. */
export function giftProfileAudienceOptions(): AudienceOption<GiftProfileAudience>[] {
  return GIFT_PROFILE_AUDIENCES.map((value) => ({
    value,
    label: GIFT_PROFILE_AUDIENCE_LABELS[value],
    detail: GIFT_PROFILE_MEANINGS[value],
    icon: ICON_FOR[value],
  }));
}

/** What a part is called in the button's label and the list's title: "your birthday". */
const SECTION_NAMES: Record<GiftProfileSection, string> = {
  birthday: "your birthday",
  sizes: "your sizes",
  likes: "your likes and dislikes",
};

/** "Who can see your birthday?" */
export function giftProfileAudienceTitle(section: GiftProfileSection): string {
  return `Who can see ${SECTION_NAMES[section]}?`;
}

/** The button's label for screen readers: "Who sees your birthday: Followers". */
export function giftProfileAudienceButtonLabel(section: GiftProfileSection, audience: GiftProfileAudience): string {
  return `Who sees ${SECTION_NAMES[section]}: ${GIFT_PROFILE_AUDIENCE_LABELS[audience]}`;
}

/** Said once under the choices, or "" for nothing. */
export function giftProfileAudienceNote(section: GiftProfileSection): string {
  return section === "birthday"
    ? `Followers who see it get a reminder ${BIRTHDAY_REMINDER_DAYS} days before.`
    : "";
}

// ── A list on its owner's profile ────────────────────────────────────────

const PROFILE_MEANINGS: Record<ProfileAudience, string> = {
  hidden: "It isn't on your profile.",
  friends: FRIENDS_MEANING,
  followers: "Followers you approve.",
  everyone: "Anyone who opens your profile.",
};

/**
 * The choices for who sees a list on its owner's profile. A link-only list
 * shows Everyone too, but it can't be picked: only a public list can show to
 * everyone (profileAudienceChoices). A private list has no choices.
 */
export function profileAudienceOptions(visibility: ListVisibility): AudienceOption<ProfileAudience>[] {
  if (visibility === "private") return [];
  const allowed = profileAudienceChoices(visibility);
  return PROFILE_AUDIENCES.map((value) => {
    const disabled = !allowed.includes(value);
    return {
      value,
      label: PROFILE_AUDIENCE[value].label,
      detail: disabled ? "Only a public list can show to everyone." : PROFILE_MEANINGS[value],
      icon: ICON_FOR[value],
      ...(disabled ? { disabled } : {}),
    };
  });
}

/** "Who can see Toto's wishlist on your profile?" */
export function profileAudienceTitle(title: string | null): string {
  return title ? `Who can see ${title} on your profile?` : "Who can see this list on your profile?";
}

/** The button's label for screen readers: "Who sees Toto's wishlist on your profile: Friends". */
export function profileAudienceButtonLabel(title: string | null, audience: ProfileAudience): string {
  return `Who sees ${title ?? "it"} on your profile: ${PROFILE_AUDIENCE[audience].label}`;
}

/** Said once under the choices: what they don't change. */
export function profileAudienceNote(hasShippingAddress = false): string {
  return [
    // The choice is about the profile only. Say so, or it reads as who can open the list.
    PROFILE_AUDIENCE_LINK_NOTE,
    hasShippingAddress ? "Anyone who reserves a gift can see your shipping address." : "",
  ]
    .filter(Boolean)
    .join(" ");
}

// ── The message on an RSVP ───────────────────────────────────────────────

/**
 * Who sees the message a guest writes on the RSVP form: everyone in the
 * comments, or only the hosts, as a private note (`rsvp_note`).
 */
export type RsvpMessageAudience = "comments" | "hosts";

export const RSVP_MESSAGE_AUDIENCE_OPTIONS: AudienceOption<RsvpMessageAudience>[] = [
  { value: "comments", label: "Guests and hosts", detail: "Shows in the comments with your RSVP.", icon: "message" },
  { value: "hosts", label: "Only the hosts", detail: "A private note to the hosts.", icon: "lock" },
];

export const RSVP_MESSAGE_AUDIENCE_TITLE = "Who sees your message?";

/** The button's label for screen readers: "Who sees your message: Only the hosts". */
export function rsvpMessageAudienceLabel(audience: RsvpMessageAudience): string {
  const option = RSVP_MESSAGE_AUDIENCE_OPTIONS.find((o) => o.value === audience) ?? RSVP_MESSAGE_AUDIENCE_OPTIONS[0];
  return `Who sees your message: ${option.label}`;
}
