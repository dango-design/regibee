// "From people you follow" on Home: lists where someone the person follows
// added items lately, each as a card with up to three of the items, then
// birthdays coming up. A card opens the list, and a birthday opens its list
// or profile, as on the Friends tab. "See all" goes to the Friends tab.

import { Fragment, useState } from "react";
import { StyleSheet, View } from "react-native";

import type { DashboardFollowingUpdate } from "@shared/dashboard-page-types";
import type { UpcomingBirthday } from "@shared/gift-profile";
import { daysUntil, followingUpdateText, plainText, timeAgo } from "@shared/home-feed";

import { HomeSection } from "@/components/home/home-section";
import { UpdateText } from "@/components/home/update-text";
import { ItemImage } from "@/components/item-image";
import { NavRow } from "@/components/nav-row";
import { ProfileAvatar } from "@/components/profile-avatar";
import { SavedIdeasLink } from "@/components/saved-ideas-link";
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
                {birthday.savedIdeas ? (
                  <SavedIdeasLink ideas={birthday.savedIdeas} style={{ paddingLeft: 52, paddingRight: spacing.lg, paddingBottom: spacing.md }} />
                ) : null}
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

/** An item's picture with its title under it. Without a photo, ItemImage draws one that fits its name. */
function ItemTile({ title, imageUrl }: { title: string; imageUrl: string | null }) {
  const theme = useTheme();
  // ItemImage takes a size, so the tile is measured once it's laid out.
  const [size, setSize] = useState(0);
  return (
    <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
      <View
        style={[styles.photo, { borderColor: theme.border }]}
        onLayout={(event) => setSize(event.nativeEvent.layout.width)}
      >
        {size > 0 ? <ItemImage uri={imageUrl} size={size} rounded={0} art={{ title }} /> : null}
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
