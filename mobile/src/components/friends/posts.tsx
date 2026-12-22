// The posts in the Friends tab's What's new feed, as on the website
// (src/components/friends-feed.tsx). The words are in src/lib/friends-feed.ts.

import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { birthdayText, postText } from "@shared/friends-feed";
import type { UpcomingBirthday } from "@shared/gift-profile";
import { plainText, timeAgo } from "@shared/home-feed";
import { itemSharePath } from "@shared/item-share";
import { formatPrice } from "@shared/money";
import type { FriendsPost, FriendsPostItem } from "@shared/people-page-types";
import { displayName, profilePath } from "@shared/profile-link";
import { listedLook, type ListedRegistry } from "@shared/registry-listing";

import { UpdateText } from "@/components/home/update-text";
import { Icon } from "@/components/icon";
import { useTintColors } from "@/components/invitation/colors";
import { ItemImage } from "@/components/item-image";
import { ListSwatch } from "@/components/list-swatch";
import { ProfileAvatar } from "@/components/profile-avatar";
import { SavedIdeasLink } from "@/components/saved-ideas-link";
import { Card, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";
import { openSite } from "@/lib/web";

/** How many items a post has room for on a phone. */
const TILES = 3;

/** One post: who did what and when, then what it's about. */
export function FriendsPostCard({ post, now }: { post: FriendsPost; now: Date }) {
  const parts = postText(post);
  const when = timeAgo(post.at, now);
  const open = () => openSite(post.kind === "friends" ? profilePath(post.person) : `/r/${post.registry.slug}`);
  return (
    // Not one button for a screen reader: each item in it is its own link.
    <Card accessible={false} onPress={open}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${plainText(parts)}. ${when}`}
        onPress={open}
        style={({ pressed }) => [styles.who, { opacity: pressed ? 0.7 : 1 }]}
      >
        <ProfileAvatar name={displayName(post.person)} photoUrl={post.person.photoUrl} size={40} />
        <View style={{ flex: 1, gap: 2 }}>
          <UpdateText parts={parts} />
          <Text variant="footnote" tone="tertiary">
            {when}
          </Text>
        </View>
      </Pressable>
      {post.kind === "list" ? <NewList registry={post.registry} count={post.count} /> : null}
      {post.kind === "items" && post.items.length > 0 ? <PostItems items={post.items} slug={post.registry.slug} /> : null}
    </Card>
  );
}

/** The list someone started: its look, its name, and its date. */
function NewList({ registry, count }: { registry: ListedRegistry; count: number }) {
  const theme = useTheme();
  const details = [
    registry.event_date
      ? new Date(`${registry.event_date}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })
      : null,
    count > 0 ? (count === 1 ? "1 item" : `${count} items`) : null,
  ].filter(Boolean);
  return (
    <View style={[styles.list, { backgroundColor: theme.surfaceAlt }]}>
      <ListSwatch look={listedLook(registry)} size={44} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="callout" numberOfLines={2} style={{ fontWeight: "600" }}>
          {registry.title}
        </Text>
        {details.length > 0 ? (
          <Text variant="footnote" tone="secondary">
            {details.join(" · ")}
          </Text>
        ) : null}
      </View>
      <Icon name="chevronRight" size={14} color={theme.textTertiary} />
    </View>
  );
}

/** The newest items in a post. Each opens the list with that item first. */
function PostItems({ items, slug }: { items: FriendsPostItem[]; slug: string }) {
  const theme = useTheme();
  // ItemImage takes a size, so the row is measured once it's laid out.
  const [width, setWidth] = useState(0);
  const size = Math.floor((width - spacing.sm * (TILES - 1)) / TILES);
  return (
    <View style={styles.tiles} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {width > 0
        ? items.slice(0, TILES).map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="link"
              accessibilityLabel={[item.title, item.price === null ? null : formatPrice(item.price)].filter(Boolean).join(", ")}
              onPress={() => openSite(itemSharePath(slug, item.id))}
              style={({ pressed }) => ({ width: size, gap: 4, opacity: pressed ? 0.7 : 1 })}
            >
              <View style={[styles.photo, { borderColor: theme.border }]}>
                <ItemImage uri={item.imageUrl} size={size} art={{ title: item.title, giftArt: item.giftArt }} />
              </View>
              <Text variant="caption" tone="secondary" numberOfLines={1} style={{ fontWeight: "500" }}>
                {item.title}
              </Text>
              {item.price !== null ? (
                <Text variant="caption" tone="tertiary">
                  {formatPrice(item.price)}
                </Text>
              ) : null}
            </Pressable>
          ))
        : null}
    </View>
  );
}

/** A birthday in the next two weeks, above the posts. The whole card opens their wishlist or profile. */
export function BirthdayPost({ birthday, today }: { birthday: UpcomingBirthday; today: string }) {
  const theme = useTheme();
  const colors = useTintColors("sunshineSoft");
  const parts = birthdayText(birthday, today);
  const action = birthday.linkTo === "list" ? "See wishlist" : "See profile";
  const parent = birthday.parentName ? `${birthday.parentName}'s list` : null;
  const card = (
    <Card
      accessibilityRole="link"
      accessibilityLabel={[plainText(parts), parent, action].filter(Boolean).join(". ")}
      onPress={() => openSite(birthday.href)}
      style={{ backgroundColor: colors.fill }}
    >
      <View style={styles.who}>
        {birthday.publicId ? (
          <ProfileAvatar name={birthday.name} photoUrl={birthday.photoUrl} size={40} />
        ) : (
          <View style={styles.cake}>
            <Icon name="cake" size={20} color="#1C1917" />
          </View>
        )}
        <View style={{ flex: 1, gap: 2 }}>
          <UpdateText parts={parts} />
          {parent ? (
            <Text variant="footnote" tone="secondary">
              {parent}
            </Text>
          ) : null}
        </View>
        <View style={[styles.action, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text variant="footnote" style={{ fontWeight: "600" }}>
            {action}
          </Text>
        </View>
      </View>
    </Card>
  );
  if (!birthday.savedIdeas) return card;
  // Under the card, not in it: the card is one button to a screen reader.
  return (
    <View style={{ gap: spacing.xs }}>
      {card}
      <SavedIdeasLink ideas={birthday.savedIdeas} style={{ paddingHorizontal: spacing.lg }} />
    </View>
  );
}

const styles = StyleSheet.create({
  who: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  list: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: 10, borderRadius: radius.md },
  tiles: { flexDirection: "row", gap: spacing.sm },
  photo: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  cake: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "#FAE421" },
  action: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
});
