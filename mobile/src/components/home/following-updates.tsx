// "From people you follow" on Home: lists where someone the person follows
// added items lately, each as a card with up to three of the items, then
// birthdays coming up. A card opens the list, and a birthday opens its list
// or profile, as on the Friends tab. "See all" goes to the Friends tab.

import { Image } from "expo-image";
import { Fragment } from "react";
import { StyleSheet, View } from "react-native";

import type { DashboardFollowingUpdate } from "@shared/dashboard-page-types";
import type { UpcomingBirthday } from "@shared/gift-profile";
import { daysUntil, followingUpdateText, plainText, timeAgo } from "@shared/home-feed";

import { HomeSection } from "@/components/home/home-section";
import { UpdateText } from "@/components/home/update-text";
import { NavRow } from "@/components/nav-row";
import { ProfileAvatar } from "@/components/profile-avatar";
import { Card, Divider, Section, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";
import { openSite } from "@/lib/web";

/** How many item tiles a card has room for. */
const TILES = 3;

export function FollowingUpdates({
  updates,
  birthdays,
  today,
  now,
}: {
  updates: DashboardFollowingUpdate[];
  birthdays: UpcomingBirthday[];
  today: string;
  now: Date;
}) {
  if (updates.length === 0 && birthdays.length === 0) return null;
  return (
    <HomeSection title="From people you follow" more={{ title: "See all", href: "/following" }}>
      <View style={{ gap: spacing.md }}>
        {updates.map((update) => (
          <FollowingUpdateCard key={update.id} update={update} now={now} />
        ))}
        {birthdays.length > 0 ? (
          <Section>
            {birthdays.map((birthday, index) => (
              <Fragment key={birthday.key}>
                {index > 0 ? <Divider inset={52} /> : null}
                <NavRow
                  icon="cake"
                  label={`${birthday.name}'s birthday`}
                  detail={daysUntil(birthday.date, today)}
                  external
                  onPress={() => openSite(birthday.href)}
                />
              </Fragment>
            ))}
          </Section>
        ) : null}
      </View>
    </HomeSection>
  );
}

function FollowingUpdateCard({ update, now }: { update: DashboardFollowingUpdate; now: Date }) {
  const parts = followingUpdateText(update);
  const when = timeAgo(update.at, now);
  const items = update.items.slice(0, TILES);
  return (
    <Card
      accessibilityRole="button"
      accessibilityLabel={`${plainText(parts)}. ${when}`}
      onPress={() => openSite(`/r/${update.slug}`)}
    >
      <View style={styles.who}>
        <ProfileAvatar name={update.ownerName} photoUrl={update.ownerPhotoUrl} size={36} />
        <View style={{ flex: 1, gap: 2 }}>
          <UpdateText parts={parts} />
          <Text variant="footnote" tone="tertiary">
            {when}
          </Text>
        </View>
      </View>
      {items.length > 0 ? (
        <View style={styles.tiles}>
          {items.map((item) => (
            <ItemTile key={item.id} title={item.title} imageUrl={item.imageUrl} />
          ))}
          {/* Empty slots keep one or two tiles a third of the card wide. */}
          {Array.from({ length: TILES - items.length }, (_, i) => (
            <View key={`empty-${i}`} style={{ flex: 1 }} />
          ))}
        </View>
      ) : null}
    </Card>
  );
}

/** An item's photo, or a plain square when it has none, with its title under it. */
function ItemTile({ title, imageUrl }: { title: string; imageUrl: string | null }) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
      <View
        style={[
          styles.photo,
          // Store photos mostly have a white background, as on ItemImage.
          { backgroundColor: imageUrl && !theme.dark ? "#FFFFFF" : theme.surfaceAlt, borderColor: theme.border },
        ]}
      >
        {imageUrl ? (
          <Image
            source={{ uri: imageUrl }}
            style={StyleSheet.absoluteFill}
            contentFit="contain"
            transition={150}
            cachePolicy="memory-disk"
            recyclingKey={imageUrl}
            accessibilityIgnoresInvertColors
          />
        ) : null}
      </View>
      <Text variant="caption" tone="secondary" numberOfLines={1}>
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  who: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  tiles: { flexDirection: "row", gap: spacing.sm },
  photo: { aspectRatio: 1, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
});
