// The top of someone else's list: its band with its photo, title and who
// shared it, then a card with the
// owner's note, how much has been gifted, and for a wishlist the person's
// sizes and likes. The website's PublicRegistryHero (baby registries) and
// WishListHero (wishlists) show the same things. A list with a design its
// managers picked gets DesignedListHero (../designed-list.tsx) instead.

import { Image } from "expo-image";
import { useState } from "react";
import { Alert, Pressable, View, type StyleProp, type TextStyle } from "react-native";

import { audienceIcon, SEEN_BY_WORDS } from "@shared/audience-icons";
import { formatBirthday, sizeSummary, type GiftProfile, type GiftProfileAudiences, type GiftProfileSection } from "@shared/gift-profile";
import { listHeader } from "@shared/list-headers";
import type { ListDesign } from "@shared/list-design";
import type { PublicListPageData } from "@shared/public-list-page-types";
import { offerPhotoAsk } from "@shared/photo-ask";

import { AUDIENCE_ICONS } from "@/components/audience-button";
import { DesignedListHero, longDate } from "@/components/designed-list";
import { Icon } from "@/components/icon";
import { hasCoverPhoto, ListBandFill, useBandTones } from "@/components/list-band";
import { Button, Card, ProgressBar, Text } from "@/components/ui";
import { PhotoAskLine } from "@/components/photo-ask-line";
import { errorMessage } from "@/lib/data";
import { useFollowOwner } from "@/lib/public-list-data";
import { radius, spacing, useTheme } from "@/lib/theme";
import { bodyFontStyle, titleFontStyle } from "@/lib/title-fonts";
import { openSite } from "@/lib/web";

/** What the top draws. The designer's preview passes the same, from the list as it's being designed. */
export type ListHeroPage = Pick<
  PublicListPageData,
  "owner" | "ownerRelation" | "header" | "kindLabel" | "icon" | "fulfilledItems" | "totalItems" | "giftProfile" | "giftProfileName" | "showBirthday"
> & {
  registry: Pick<
    PublicListPageData["registry"],
    "title" | "description" | "photo_url" | "event_date" | "honoree_names" | "parent_names" | "registry_type"
  >;
};

/** The top of a list in its design. It spans the screen, so put it outside the page's column. */
export function DesignedPublicListHero({ page, look }: { page: ListHeroPage; look: ListDesign }) {
  const { registry } = page;
  return (
    <DesignedListHero
      look={look}
      icon={page.icon ?? "gift"}
      kind={page.kindLabel ?? "Wishlist"}
      title={registry.title}
      eventDate={registry.registry_type === "baby" ? registry.event_date : null}
      photoUrl={registry.photo_url}
      totalItems={page.totalItems}
      owner={page.owner && page.ownerRelation ? (words) => <OwnerLine page={page} words={words.secondary} link={words.title} /> : null}
      summary={<ListSummary page={page} signed noteStyle={bodyFontStyle(look.design.bodyFont)} />}
    />
  );
}

export function PublicListHero({ page }: { page: ListHeroPage }) {
  const theme = useTheme();
  const { registry, owner } = page;
  // The band and the title's font the owner chose, as on the website.
  const header = listHeader(page.header);
  const cover = hasCoverPhoto(header, registry.photo_url);
  const tones = useBandTones(header, registry.photo_url);
  const baby = registry.registry_type === "baby";
  const names = (registry.honoree_names || registry.parent_names || "").trim();

  return (
    <View style={{ gap: spacing.lg }}>
      <View
        style={{
          alignItems: "center",
          justifyContent: "center",
          gap: spacing.md,
          overflow: "hidden",
          borderRadius: radius.lg,
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.xl,
          minHeight: cover ? 240 : undefined,
          backgroundColor: tones.bg,
        }}
      >
        <ListBandFill header={header} photoUrl={registry.photo_url} />
        {registry.photo_url && !cover ? (
          <Image
            source={{ uri: registry.photo_url }}
            style={{ width: 112, height: 112, borderRadius: 56, borderWidth: 4, borderColor: theme.surface, backgroundColor: theme.surfaceAlt }}
            contentFit="cover"
            transition={150}
            accessibilityIgnoresInvertColors
          />
        ) : null}
        <Text variant="display" style={[{ textAlign: "center", color: tones.title }, titleFontStyle(header.font)]} accessibilityRole="header">
          {registry.title}
        </Text>
        {baby && names ? (
          <Text variant="callout" style={{ textAlign: "center", color: tones.secondary }}>
            {names}
          </Text>
        ) : null}
        {baby && registry.event_date ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Icon name="calendar" size={15} color={tones.secondary} />
            <Text variant="callout" style={{ color: tones.secondary }}>
              {longDate(registry.event_date)}
            </Text>
          </View>
        ) : null}
        {owner && page.ownerRelation ? <OwnerLine page={page} words={{ color: tones.secondary }} link={{ color: tones.ink }} /> : null}
      </View>

      <ListSummary page={page} signed={!baby} />
    </View>
  );
}

/** The card under a list's top: the owner's note, how much has been gifted, and the person's sizes and likes. */
function ListSummary({ page, signed, noteStyle }: {
  page: ListHeroPage;
  /** Says "A note" above the note, and who it's from. */
  signed: boolean;
  /** The note's font, on a list with a design. */
  noteStyle?: StyleProp<TextStyle>;
}) {
  const { owner } = page;
  const note = page.registry.description?.trim();
  const progress = page.totalItems > 0 ? page.fulfilledItems / page.totalItems : 0;
  return (
    <Card style={{ gap: spacing.lg }}>
      {note ? (
        <View style={{ gap: 6 }}>
          {signed ? (
            <Text variant="caption" tone="tertiary">
              {owner ? `A note from ${owner.name}` : "A note"}
            </Text>
          ) : null}
          <Text variant="subhead" style={noteStyle}>{note}</Text>
        </View>
      ) : null}
      <View style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
            {page.fulfilledItems} of {page.totalItems} items gifted
          </Text>
          <Text variant="footnote" tone="secondary" style={{ fontVariant: ["tabular-nums"] }}>
            {Math.round(progress * 100)}%
          </Text>
        </View>
        <ProgressBar value={progress} />
      </View>
      {page.giftProfile ? (
        <GiftProfileDetails profile={page.giftProfile} name={page.giftProfileName} showBirthday={page.showBirthday} />
      ) : null}
    </Card>
  );
}

/** "Shared by Sam", which opens their profile, and a Follow button for anyone but the owner. */
function OwnerLine({
  page,
  words,
  link,
}: {
  page: Pick<ListHeroPage, "owner" | "ownerRelation">;
  /** The color of "Shared by", and its shadow on a picture. */
  words: TextStyle;
  /** The color of the owner's name. */
  link: TextStyle;
}) {
  const owner = page.owner!;
  const relation = page.ownerRelation!;
  const follow = useFollowOwner();
  // Changes at once on a tap. Once the list has reloaded, the server's answer shows.
  const [tapped, setTapped] = useState<typeof relation.state | null>(null);
  const shown = tapped ?? relation.state;

  const go = (next: boolean) => {
    setTapped(next ? "pending" : "none");
    follow.mutate(
      { publicId: owner.publicId, follow: next },
      {
        onError: (e) => Alert.alert("That didn't work", errorMessage(e)),
        onSuccess: (result) => offerPhotoAsk("list-owner", result, owner.name),
        // The hook reloads the list first, so this runs once the new state is in.
        onSettled: () => setTapped(null),
      },
    );
  };

  return (
    <View style={{ alignItems: "center", gap: spacing.sm }}>
      <Pressable accessibilityRole="link" accessibilityHint="Opens their profile" onPress={() => openSite(owner.path)} hitSlop={8}>
        <Text variant="subhead" style={words}>
          Shared by <Text variant="subhead" style={{ fontWeight: "600", color: link.color }}>{owner.name}</Text>
        </Text>
      </Pressable>
      {relation.isOwner || shown === "blocked" || shown === "signed-out" ? null : shown === "approved" ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Icon name="check" size={13} color={String(words.color)} />
          <Text variant="footnote" style={words}>
            {relation.followsYou ? "Friends" : "Following"}
          </Text>
        </View>
      ) : (
        <Button
          size="small"
          variant="secondary"
          icon={shown === "pending" ? undefined : "add"}
          loading={follow.isPending}
          title={shown === "pending" ? "Requested" : relation.followsYou ? "Follow back" : "Follow"}
          accessibilityLabel={`${shown === "pending" ? "Requested" : relation.followsYou ? "Follow back" : "Follow"} ${owner.name}`}
          onPress={() => {
            if (shown === "none") go(true);
            else
              Alert.alert(`Withdraw your request to follow ${owner.name}?`, undefined, [
                { text: "Keep it", style: "cancel" },
                { text: "Withdraw", style: "destructive", onPress: () => go(false) },
              ]);
          }}
        />
      )}
      <PhotoAskLine spot="list-owner" />
    </View>
  );
}

/** Whether GiftProfileDetails has anything to show. */
export function hasGiftProfileDetails(profile: GiftProfile, showBirthday = true) {
  return Boolean(
    sizeSummary(profile.sizes).length > 0 ||
      (showBirthday && profile.birthday) ||
      profile.colors ||
      profile.likes?.length ||
      profile.skip?.length ||
      profile.notes,
  );
}

/**
 * The person's sizes and likes, as far as the viewer may see them. Wishlists
 * only. The managers' list screen shows it too, as guests see it.
 */
export function GiftProfileDetails({
  profile,
  name,
  showBirthday,
  audiences,
  onEdit,
}: {
  profile: GiftProfile;
  /** Whose it is, as in "About Dorothy". */
  name: string;
  showBirthday: boolean;
  /** Who sees each part, on your own profile. Each row then shows an icon for it. */
  audiences?: GiftProfileAudiences;
  /** Puts an Edit link beside the heading, on your own profile. */
  onEdit?: () => void;
}) {
  const theme = useTheme();
  const sizes = sizeSummary(profile.sizes);
  const birthday = showBirthday && profile.birthday ? formatBirthday(profile.birthday) : null;
  const rows: { label: string; value?: string; tags?: string[]; tone?: "like" | "skip"; section: GiftProfileSection }[] = [];
  if (sizes.length > 0) rows.push({ label: "Sizes", value: sizes.join(" · "), section: "sizes" });
  if (birthday) rows.push({ label: "Birthday", value: birthday, section: "birthday" });
  if (profile.colors) rows.push({ label: "Favorite colors", value: profile.colors, section: "likes" });
  if (profile.likes?.length) rows.push({ label: "Likes", tags: profile.likes, tone: "like", section: "likes" });
  if (profile.skip?.length) rows.push({ label: "Please skip", tags: profile.skip, tone: "skip", section: "likes" });
  if (profile.notes) rows.push({ label: "Notes", value: profile.notes, section: "likes" });
  if (rows.length === 0) return null;

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.md }}>
        <Text variant="caption" tone="tertiary" style={{ flex: 1 }}>
          About {name}
        </Text>
        {onEdit ? (
          <Text variant="footnote" tone="tint" style={{ fontWeight: "600" }} accessibilityRole="link" onPress={onEdit} suppressHighlighting>
            Edit
          </Text>
        ) : null}
      </View>
      {rows.map((row) => (
        <View key={row.label} style={{ gap: 4 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text variant="footnote" tone="tertiary">
              {row.label}
            </Text>
            {audiences ? (
              <View accessible accessibilityLabel={SEEN_BY_WORDS[audiences[row.section]]}>
                <Icon name={AUDIENCE_ICONS[audienceIcon(audiences[row.section])]} size={14} color={theme.textTertiary} />
              </View>
            ) : null}
          </View>
          {row.tags ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {row.tags.map((tag) => (
                <View
                  key={tag}
                  style={{
                    borderRadius: radius.pill,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                    backgroundColor: row.tone === "skip" ? theme.surfaceAlt : theme.successSoft,
                  }}
                >
                  <Text variant="footnote" style={{ color: row.tone === "skip" ? theme.textSecondary : theme.success }}>
                    {tag}
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            <Text variant="subhead">{row.value}</Text>
          )}
        </View>
      ))}
    </View>
  );
}
