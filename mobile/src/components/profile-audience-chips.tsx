// Who sees a list on its owner's profile: nobody, friends, followers or
// everyone, as the website's ProfileListingField asks it
// (src/components/profile-listing-field.tsx). It's one row, "On your
// profile", with the choice's icon and label, that opens the choices in a
// sheet (AudienceButton). Only a public list can show to everyone, and a
// private list can't be on a profile.
//
// The file and component keep their old name, from when the choices were a
// row of chips, so the screens that use them didn't need to change.

import {
  profileAudienceButtonLabel,
  profileAudienceNote,
  profileAudienceOptions,
  profileAudienceTitle,
} from "@shared/audience-icons";
import { clampProfileAudience, type ListVisibility, type ProfileAudience } from "@shared/list-access";
import { View } from "react-native";

import { AudienceButton, type AudienceChange } from "@/components/audience-button";
import { Text } from "@/components/ui";
import { spacing } from "@/lib/theme";

export function ProfileAudienceChips({
  visibility,
  value,
  onValueChange,
  hasShippingAddress = false,
  label = "On your profile",
  detail,
  listTitle = null,
  disabled = false,
}: {
  visibility: ListVisibility;
  /** The owner's choice. Shown as the nearest one this kind of list allows. */
  value: ProfileAudience;
  /**
   * Return a promise to save straight away: the row shows "Saved" when it
   * resolves, or the error it throws. Return nothing when a Save saves it.
   */
  onValueChange: AudienceChange<ProfileAudience>;
  hasShippingAddress?: boolean;
  /** The row's words on the left. Null keeps the default. */
  label?: string | null;
  /** A second line under the label. */
  detail?: string;
  /** The list's name, for the sheet's title. */
  listTitle?: string | null;
  disabled?: boolean;
}) {
  if (visibility === "private") {
    return (
      <Text variant="footnote" tone="tertiary">
        Private lists don&apos;t show on your profile.
      </Text>
    );
  }
  const shown = clampProfileAudience(value, visibility);
  return (
    // The row reaches the card's edges, like the rows around it.
    <View style={{ marginHorizontal: -spacing.lg }}>
      <AudienceButton<ProfileAudience>
        row={{ label: label ?? "On your profile", detail }}
        value={shown}
        options={profileAudienceOptions(visibility)}
        title={profileAudienceTitle(listTitle)}
        accessibilityLabel={profileAudienceButtonLabel(listTitle, shown)}
        note={profileAudienceNote(hasShippingAddress)}
        onChange={onValueChange}
        disabled={disabled}
      />
    </View>
  );
}
