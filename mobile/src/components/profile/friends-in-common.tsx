// "Friends with Glinda Upland and Oz Diggs", under the name on a profile: the
// people who are friends with both the viewer and this person, as on the
// website (src/components/friends-in-common.tsx). Each name opens that
// person's profile. With many, "4 others" shows the rest of the names. The
// rules are in src/lib/friends-in-common.ts.

import { Fragment, useState } from "react";
import { StyleSheet, View } from "react-native";

import { NAMES_SHOWN, shownFriends } from "@shared/friends-in-common";
import type { PersonSummary } from "@shared/people-page-types";
import { displayName, profilePath } from "@shared/profile-link";

import { ProfileAvatar } from "@/components/profile-avatar";
import { haptic, Text } from "@/components/ui";
import { spacing, useTheme } from "@/lib/theme";
import { openSite } from "@/lib/web";

export function FriendsInCommon({ friends }: { friends: PersonSummary[] }) {
  const theme = useTheme();
  const [showAll, setShowAll] = useState(false);
  if (friends.length === 0) return null;
  const { shown, more } = showAll ? { shown: friends, more: 0 } : shownFriends(friends);
  const parts = shown.map((friend) => ({
    key: friend.public_id,
    label: displayName(friend),
    role: "link" as "link" | "button",
    onPress: () => openSite(profilePath(friend)),
  }));
  if (more > 0) parts.push({ key: "more", label: `${more} others`, role: "button", onPress: () => setShowAll(true) });

  return (
    <View style={styles.row}>
      <View style={styles.faces} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {friends.slice(0, NAMES_SHOWN).map((friend, index) => (
          <View
            key={friend.public_id}
            style={[styles.face, { borderColor: theme.background, marginLeft: index === 0 ? 0 : -8 }]}
          >
            <ProfileAvatar name={displayName(friend)} photoUrl={friend.photoUrl} size={28} />
          </View>
        ))}
      </View>
      <Text variant="subhead" tone="secondary" style={{ flexShrink: 1 }}>
        {"Friends with "}
        {parts.map((part, index) => (
          <Fragment key={part.key}>
            {index === 0 ? "" : index === parts.length - 1 ? " and " : ", "}
            <Text
              variant="subhead"
              accessibilityRole={part.role}
              style={{ fontWeight: "600" }}
              onPress={() => {
                haptic();
                part.onPress();
              }}
            >
              {part.label}
            </Text>
          </Fragment>
        ))}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, maxWidth: 560 },
  faces: { flexDirection: "row" },
  face: { borderWidth: 2, borderRadius: 999 },
});
