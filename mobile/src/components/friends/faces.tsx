// The people someone follows, in one row at the top of the Friends tab that
// scrolls sideways, as on the website (FriendFaces in
// src/components/friends-feed.tsx). A ring means a birthday soon or something
// new this week (friendFaces in src/lib/friends-feed.ts). A face opens the
// person's profile. Find, at the start, opens the search.

import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import { faceLabel, type FriendFace } from "@shared/friends-feed";
import { displayName, profilePath } from "@shared/profile-link";

import { Icon, type IconName } from "@/components/icon";
import { ProfileAvatar } from "@/components/profile-avatar";
import { haptic, Text } from "@/components/ui";
import { spacing, useTheme } from "@/lib/theme";
import { openSite } from "@/lib/web";

const FACE = 54;
const RING = 2.5;
const GAP = 2;
/** The website's sunshine-500 and mint-500, which show on both backgrounds. */
const RING_COLORS = { birthday: "#EECC2C", new: "#09C69A" };
const BADGE = { fill: "#FAE421", ink: "#1C1917" };

export function FriendFaces({
  faces,
  finding,
  onFind,
}: {
  faces: FriendFace[];
  /** The search is open. */
  finding: boolean;
  onFind: () => void;
}) {
  const theme = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      // To the screen's edges, past the page's padding.
      style={{ marginHorizontal: -spacing.lg }}
      contentContainerStyle={{ paddingHorizontal: spacing.lg - 6, gap: 4 }}
      accessibilityLabel="People you follow"
    >
      <RowButton icon="search" label="Find" accessibilityLabel="Find people" expanded={finding} onPress={onFind} />
      {faces.map((face) => {
        const name = displayName(face.person);
        const pending = face.person.status === "pending";
        return (
          <Pressable
            key={face.person.public_id}
            accessibilityRole="link"
            accessibilityLabel={faceLabel(face)}
            onPress={() => openSite(profilePath(face.person))}
            style={({ pressed }) => [styles.slot, { opacity: pressed ? 0.6 : 1 }]}
          >
            <View
              style={[
                styles.ring,
                { borderColor: face.ring ? RING_COLORS[face.ring] : "transparent", opacity: pending ? 0.5 : 1 },
              ]}
            >
              <ProfileAvatar name={name} photoUrl={face.person.photoUrl} size={FACE} />
              {face.ring === "birthday" ? (
                <View style={[styles.badge, { borderColor: theme.background }]}>
                  <Icon name="cake" size={11} color={BADGE.ink} />
                </View>
              ) : null}
            </View>
            <Text
              variant="caption"
              tone={face.ring ? undefined : "secondary"}
              numberOfLines={2}
              style={[styles.name, face.ring ? { fontWeight: "600" } : null]}
            >
              {name}
            </Text>
            {pending ? (
              <Text variant="caption" tone="tertiary" numberOfLines={1}>
                Requested
              </Text>
            ) : null}
          </Pressable>
        );
      })}
      <RowButton
        icon="people"
        label="Manage"
        accessibilityLabel="Manage who you follow"
        onPress={() => router.push("/account/follows")}
      />
    </ScrollView>
  );
}

function RowButton({
  icon,
  label,
  accessibilityLabel,
  expanded,
  onPress,
}: {
  icon: IconName;
  label: string;
  accessibilityLabel: string;
  expanded?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => [styles.slot, { opacity: pressed ? 0.6 : 1 }]}
    >
      <View style={[styles.ring, { borderColor: "transparent" }]}>
        <View
          style={[
            styles.circle,
            { backgroundColor: expanded ? theme.tintSoft : theme.surface, borderColor: theme.border },
          ]}
        >
          <Icon name={icon} size={21} color={theme.tint} />
        </View>
      </View>
      <Text variant="caption" tone="secondary" numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  slot: { width: 76, alignItems: "center", gap: 4 },
  ring: { borderWidth: RING, borderRadius: 999, padding: GAP },
  circle: {
    width: FACE,
    height: FACE,
    borderRadius: FACE / 2,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    right: -5,
    bottom: -3,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    backgroundColor: BADGE.fill,
    alignItems: "center",
    justifyContent: "center",
  },
  name: { textAlign: "center", width: "100%" },
});
