// Who's coming, on the invitation, when the host shows the guest list: the
// website's EventGuestList (src/components/event-guest-list.tsx). It lists the
// groups the host chose to show (going, maybe, can't go, invited). Hosts and guests on their own link see
// names, unless the host shows them only after the guest answers. Anyone else
// sees how many are going. A signed-in guest also sees which of their friends
// are going.

import { Pressable, StyleSheet, View } from "react-native";

import {
  friendsGoingLine,
  guestListCounts,
  guestListName,
  seeAfterRsvpLine,
  type GuestListEntry,
  type InvitationGuestList,
} from "@shared/event-guest-list";

import { Icon } from "@/components/icon";
import { ProfileAvatar } from "@/components/profile-avatar";
import { Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";
import { openSite } from "@/lib/web";

import { useSectionColors } from "./colors";
import { useSectionBox } from "./section-surface";

/** Each name as a pill. Someone whose profile the viewer may open is underlined, and opens it. */
function NamePills({ entries, fill, ink, label }: { entries: GuestListEntry[]; fill: string; ink: string; label: string }) {
  return (
    <View accessibilityLabel={label} style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
      {entries.map((entry, index) => {
        const { profile } = entry;
        const key = `${entry.name}-${index}`;
        return profile ? (
          <Pressable
            key={key}
            accessibilityRole="link"
            hitSlop={4}
            onPress={() => openSite(profile)}
            style={({ pressed }) => [styles.pill, { backgroundColor: fill, opacity: pressed ? 0.6 : 1 }]}
          >
            <Text variant="footnote" style={{ color: ink, textDecorationLine: "underline" }}>
              {guestListName(entry)}
            </Text>
          </Pressable>
        ) : (
          <View key={key} style={[styles.pill, { backgroundColor: fill }]}>
            <Text variant="footnote" style={{ color: ink }}>
              {guestListName(entry)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/** The most faces beside the friends line. */
const MAX_FACES = 3;
const FACE = 26;

/** "Glinda and Oz are going", with their faces: the signed-in guest's friends. */
function FriendsGoing({ friends }: { friends: NonNullable<InvitationGuestList["friendsGoing"]> }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
      <View style={{ flexDirection: "row" }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {friends.slice(0, MAX_FACES).map((friend, index) => (
          <View key={index} style={[styles.face, { borderColor: theme.surface, marginLeft: index === 0 ? 0 : -8 }]}>
            <ProfileAvatar name={friend.name} photoUrl={friend.photoUrl} size={FACE} />
          </View>
        ))}
      </View>
      <Text variant="footnote" style={{ flex: 1, fontWeight: "600" }}>
        {friendsGoingLine(friends)}
      </Text>
    </View>
  );
}

export function GuestListSection({ guestList }: { guestList: InvitationGuestList }) {
  const box = useSectionBox();
  const theme = useTheme();
  const mint = useSectionColors("mint");
  const { going, maybe, cantGo, invited } = guestList;
  const counts = guestListCounts(guestList);
  if (!counts) return null;
  return (
    <View style={[styles.box, { borderColor: theme.border }, box]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <View style={[styles.circle, { backgroundColor: theme.surfaceAlt }]}>
          <Icon name="people" size={17} color={theme.tint} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="headline" accessibilityRole="header">
            Guest list
          </Text>
          <Text variant="footnote" tone="tertiary">
            {counts}
          </Text>
        </View>
      </View>
      {guestList.afterRsvp ? (
        <Text variant="footnote" tone="tertiary">
          {seeAfterRsvpLine(guestList)}
        </Text>
      ) : null}
      {guestList.friendsGoing && guestList.friendsGoing.length > 0 ? <FriendsGoing friends={guestList.friendsGoing} /> : null}
      {going && going.length > 0 ? <NamePills entries={going} fill={mint.fill} ink={mint.ink} label="Going" /> : null}
      {maybe && maybe.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
            Maybe
          </Text>
          <NamePills entries={maybe} fill={theme.surfaceAlt} ink={theme.textSecondary} label="Maybe" />
        </View>
      ) : null}
      {cantGo && cantGo.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
            Can&apos;t go
          </Text>
          <NamePills entries={cantGo} fill={theme.surfaceAlt} ink={theme.textTertiary} label="Can't go" />
        </View>
      ) : null}
      {invited && invited.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
            Invited
          </Text>
          <NamePills entries={invited} fill={theme.surfaceAlt} ink={theme.textTertiary} label="Invited" />
        </View>
      ) : null}
      {going && going.length === 0 && (!maybe || maybe.length === 0) ? (
        <Text variant="footnote" tone="tertiary">
          Nobody has said yes yet.
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.md, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: spacing.lg },
  circle: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  face: { borderWidth: 2, borderRadius: (FACE + 4) / 2 },
  pill: { borderRadius: 999, paddingHorizontal: spacing.md, paddingVertical: 4 },
});
