// Someone's profile: the website's /u/<profile> page
// (src/components/public-profile.tsx), from the same loader
// (src/lib/profile-page.ts on the website), in its words. It works signed
// out too, and shows only what the person shows everyone then.
//
// On your own profile, the band has the Header button, as on the website.
// Its other links open the app's own Account screens.

import { router, Stack, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
  type ViewStyle,
  type StyleProp,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { defaultEventIcon } from "@shared/event-design";
import { eventTypeLabel } from "@shared/events";
import { giftProfileAudiences } from "@shared/gift-profile";
import { listHeader } from "@shared/list-headers";
import { countdownLabel } from "@shared/occasions";
import { displayName } from "@shared/profile-link";
import { nextUp } from "@shared/profile-next-up";
import type { ProfilePageData } from "@shared/profile-page-types";
import { isPastEvent, LISTED_FOR_LABELS, listedLook, type ListedRegistry } from "@shared/registry-listing";
import { eventsTogetherLabel, splitSharedEvents, type SharedEvent } from "@shared/shared-events";

import { BandPattern } from "@/components/band-pattern";
import { longDate } from "@/components/designed-list";
import { Icon, type IconName } from "@/components/icon";
import { useInvitationColors } from "@/components/invitation/colors";
import { eventIconName } from "@/components/invitation/event-icon";
import { useListFill } from "@/components/list-cover-fill";
import { ProfileAvatar } from "@/components/profile-avatar";
import { SavedIdeasLink } from "@/components/saved-ideas-link";
import { FollowControl } from "@/components/profile/follow-control";
import { FriendsInCommon } from "@/components/profile/friends-in-common";
import { ProfileHeaderSheet } from "@/components/profile/profile-header-sheet";
import { HeaderMenu } from "@/components/header-menu";
import { ReportSheet } from "@/components/report-sheet";
import { GiftsBetweenSection } from "@/components/gift-history/gifts-between";
import { GiftProfileDetails, hasGiftProfileDetails } from "@/components/public-list/hero";
import { Button, Card, EmptyState, haptic, IconButton, LoadingState, Pill, Text } from "@/components/ui";
import { UpdateFailedNotice, updatingHeader, useUpdateStatus } from "@/components/update-status";
import { runAction } from "@/lib/api";
import { errorMessage } from "@/lib/data";
import { column, Grid, useWideWindow, WIDE_PAGE_WIDTH } from "@/lib/layout";
import { useProfilePage } from "@/lib/profile-data";
import { usePullToRefresh } from "@/lib/pull-to-refresh";
import { SITE_URL } from "@/lib/supabase";
import { radius, spacing, useTheme } from "@/lib/theme";
import { openSite, openWebView } from "@/lib/web";

const AVATAR = 120;

export default function ProfileScreen() {
  const { profile: segment } = useLocalSearchParams<{ profile: string }>();
  const page = useProfilePage(segment);
  const data = page.data;
  if (data === undefined) {
    if (!page.isError) return <LoadingState />;
    return (
      <EmptyState
        icon="error"
        title="Couldn't load this"
        message={errorMessage(page.error)}
        action={
          <View style={{ gap: spacing.sm, alignItems: "center" }}>
            <Button title="Try again" icon="refresh" variant="secondary" size="medium" onPress={() => page.refetch()} />
            {/* An older website without the app's profile loader still has the page. */}
            <Button title="Open the website's page" variant="ghost" size="medium" onPress={() => openWebView(`/u/${segment}`, { replace: true })} />
          </View>
        }
      />
    );
  }
  if (data === null) {
    // The website's not-found page for a profile says the same.
    return (
      <EmptyState
        icon="person"
        title="This link doesn't open a profile"
        message="The link may be wrong or out of date. Ask the person for their current link."
      />
    );
  }
  return <Profile data={data} page={page} />;
}

function Profile({ data, page }: { data: ProfilePageData; page: ReturnType<typeof useProfilePage> }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const wide = useWideWindow();
  const pull = usePullToRefresh(page.refetch);
  const update = useUpdateStatus(page, pull.refreshing);
  const [scrolled, setScrolled] = useState(false);
  const [picking, setPicking] = useState(false);
  const [reporting, setReporting] = useState(false);
  const scroller = useRef<ScrollViewInstance>(null);
  const eventsTop = useRef(0);
  const bodyTop = useRef(0);

  const { registries, sharedEvents, giftProfile, isOwnProfile, relation, today } = data;
  const name = displayName({ full_name: data.fullName });
  const tones = listHeader(data.header).color[theme.dark ? "dark" : "light"];
  const next = nextUp({ birthday: giftProfile.birthday, lists: registries }, today);
  // Signed in, and not blocked yet: Follow turns into Unblock then.
  const canBlock = !isOwnProfile && relation.state !== "signed-out" && relation.state !== "blocked";
  // The same words as the website's (ProfileActionsMenu in src/components/report-dialog.tsx).
  const block = () =>
    Alert.alert(`Block ${name}?`, "You'll stop following each other. They can't ask to follow you or find you in search.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Block",
        style: "destructive",
        onPress: () =>
          runAction("follows.blockUser", data.publicId).then(
            () => page.refetch(),
            (e) => Alert.alert("Couldn't block", errorMessage(e)),
          ),
      },
    ]);
  const showsAbout = hasGiftProfileDetails(giftProfile);
  const pill = { bg: tones.bg, ink: tones.ink };

  const share = () => {
    const url = `${SITE_URL}${data.path}`;
    Share.share(Platform.OS === "ios" ? { url } : { message: url }).catch(() => {});
  };
  // The header takes the band's color until the name has scrolled under it, then shows the name.
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const past = e.nativeEvent.contentOffset.y > BAND + AVATAR;
    if (past !== scrolled) setScrolled(past);
  };

  const about = showsAbout ? (
    <Card>
      <GiftProfileDetails
        profile={giftProfile}
        name={name}
        showBirthday
        audiences={isOwnProfile ? giftProfileAudiences(giftProfile) : undefined}
        onEdit={isOwnProfile ? () => router.push("/account/gift-profile") : undefined}
      />
    </Card>
  ) : isOwnProfile ? (
    <Button
      title="Add your sizes, likes and birthday"
      variant="ghost"
      size="medium"
      onPress={() => router.push("/account/gift-profile")}
    />
  ) : null;

  const lists = (
    <View style={{ gap: spacing.md }}>
      {registries.length === 0 ? (
        <Card style={{ alignItems: "center", paddingVertical: spacing.xxl, gap: spacing.sm }}>
          <Icon name="gift" size={32} color={theme.textTertiary} />
          <Text variant="callout" tone="secondary">
            No gift lists to show yet.
          </Text>
          {!isOwnProfile && relation.state !== "approved" ? (
            <Text variant="footnote" tone="tertiary" style={{ textAlign: "center", maxWidth: 300 }}>
              Some people share lists and their birthday only with followers.
            </Text>
          ) : null}
          {isOwnProfile ? (
            <Button title="Choose which lists to show" variant="ghost" size="small" onPress={() => router.push("/account/profile")} />
          ) : null}
        </Card>
      ) : (
        <>
          <Text variant="title" accessibilityRole="header">
            Gift lists
          </Text>
          <Grid minColumnWidth={260} maxColumns={wide && about ? 2 : 3} pageWidth={WIDE_PAGE_WIDTH}>
            {registries.map((registry) => (
              <ListCard key={registry.slug} registry={registry} today={today} />
            ))}
          </Grid>
        </>
      )}
    </View>
  );

  const events =
    sharedEvents.length > 0 ? (
      <View style={{ gap: spacing.md }} onLayout={(e) => (eventsTop.current = e.nativeEvent.layout.y)}>
        <View style={{ gap: 2 }}>
          <Text variant="title" accessibilityRole="header">
            Events together
          </Text>
          <Text variant="footnote" tone="tertiary">
            Only you see this.
          </Text>
        </View>
        <EventsTogether events={sharedEvents} today={today} />
      </View>
    ) : null;

  // From the viewer's own gift history. Only they see it.
  const between = data.giftsBetween ? <GiftsBetweenSection between={data.giftsBetween} /> : null;

  return (
    <>
      <Stack.Screen
        options={{
          title: scrolled ? name : "",
          ...updatingHeader(update, scrolled ? theme.textSecondary : tones.ink),
          headerStyle: { backgroundColor: scrolled ? theme.background : tones.bg },
          headerRight: () => (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              {isOwnProfile ? <IconButton icon="paintbrush" accessibilityLabel="Header" onPress={() => setPicking(true)} /> : null}
              <IconButton icon="share" accessibilityLabel="Share this profile's link" onPress={share} />
              {/* Report and Block, rarely used, so the "…" is see-through until scrolled. */}
              {!isOwnProfile ? (
                <HeaderMenu
                  accessibilityLabel={`More actions for ${name}`}
                  title={name}
                  color={scrolled ? theme.textTertiary : seeThrough(tones.ink)}
                  choices={[
                    { label: "Report", icon: "flag", onPress: () => setReporting(true) },
                    ...(canBlock ? [{ label: "Block", icon: "block" as const, destructive: true, onPress: block }] : []),
                  ]}
                />
              ) : null}
            </View>
          ),
        }}
      />
      {!isOwnProfile ? (
        <ReportSheet
          visible={reporting}
          onClose={() => setReporting(false)}
          target={{ kind: "profile", profile: data.publicId }}
          name={name}
          onBlock={canBlock ? block : null}
        />
      ) : null}
      <ScrollView
        ref={scroller}
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={{ paddingBottom: spacing.xxl + insets.bottom }}
        onScroll={onScroll}
        scrollEventThrottle={32}
        refreshControl={<RefreshControl {...pull} tintColor={theme.tint} />}
      >
        {/* The band reaches past the top, so pulling down shows no other color. */}
        <View style={{ height: BAND, backgroundColor: tones.bg }}>
          <View style={{ position: "absolute", left: 0, right: 0, top: -400, height: 400, backgroundColor: tones.bg }} />
          <BandPattern patternId={data.header.pattern} color={tones.pattern} />
        </View>

        <View style={[column(WIDE_PAGE_WIDTH), { alignItems: "center", gap: spacing.md, marginTop: -AVATAR / 2 }]}>
          <View style={{ padding: 4, borderRadius: AVATAR, backgroundColor: theme.background }}>
            <ProfileAvatar name={name} photoUrl={data.photoUrl} size={AVATAR} colors={{ bg: tones.pattern, ink: tones.ink }} />
          </View>
          <Text variant="display" accessibilityRole="header" style={{ textAlign: "center" }}>
            {name}
          </Text>
          {isOwnProfile ? (
            <Button title="Edit profile" size="small" variant="secondary" onPress={() => router.push("/account/profile")} />
          ) : (
            <FollowControl publicId={data.publicId} name={name} path={data.path} relation={relation} />
          )}
          {data.publicNote ? (
            <Text variant="callout" tone="secondary" style={{ textAlign: "center", maxWidth: 560 }}>
              {data.publicNote}
            </Text>
          ) : null}
          <FriendsInCommon friends={data.friendsInCommon ?? []} />
          {next || sharedEvents.length > 0 ? (
            <View style={styles.pills}>
              {next ? (
                <TopPill
                  icon={next.kind === "birthday" ? "cake" : "gift"}
                  label={next.text}
                  colors={pill}
                  onPress={next.kind === "list" ? () => openSite(`/r/${next.slug}`) : undefined}
                />
              ) : null}
              {/* The events sit under the lists, so this says they're there. */}
              {sharedEvents.length > 0 ? (
                <TopPill
                  icon="calendar"
                  label={eventsTogetherLabel(sharedEvents.length)}
                  colors={pill}
                  onPress={() => scroller.current?.scrollTo({ y: bodyTop.current + eventsTop.current - spacing.md, animated: true })}
                />
              ) : null}
            </View>
          ) : null}
          {data.savedIdeas ? <SavedIdeasLink ideas={data.savedIdeas} onlyYou /> : null}
        </View>

        {/* On a phone the sizes and likes come first, since they help with any
            gift. On a wide screen they sit beside the lists. */}
        <View
          style={[column(WIDE_PAGE_WIDTH), { paddingTop: spacing.xl }]}
          onLayout={(e) => (bodyTop.current = e.nativeEvent.layout.y + spacing.xl)}
        >
          {update === "failed" ? (
            <View style={{ paddingBottom: spacing.lg }}>
              <UpdateFailedNotice title="Couldn't update this profile" onRetry={() => page.refetch()} />
            </View>
          ) : null}
          {wide && about ? (
            <View style={{ flexDirection: "row", gap: spacing.xl, alignItems: "flex-start" }}>
              <View style={{ flex: 1, minWidth: 0, gap: spacing.xxl }}>
                {lists}
                {events}
                {between}
              </View>
              <View style={{ width: 320 }}>{about}</View>
            </View>
          ) : (
            <View style={{ gap: spacing.xl }}>
              {about}
              {lists}
              {events}
              {between}
            </View>
          )}
        </View>
      </ScrollView>
      {/* Made anew each time, so it starts from what's saved. */}
      {picking ? <ProfileHeaderSheet title={name} header={data.header} onClose={() => setPicking(false)} /> : null}
    </>
  );
}

/** What the next gift is for, or how many events the two share, in the profile's color. */
function TopPill({
  icon,
  label,
  colors,
  onPress,
}: {
  icon: IconName;
  label: string;
  colors: { bg: string; ink: string };
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? "link" : "text"}
      disabled={!onPress}
      hitSlop={6}
      onPress={() => {
        haptic();
        onPress?.();
      }}
      style={({ pressed }) => [styles.pill, { backgroundColor: colors.bg, opacity: pressed ? 0.7 : 1 }]}
    >
      <Icon name={icon} size={15} color={colors.ink} />
      <Text variant="subhead" style={{ color: colors.ink, fontWeight: "600", flexShrink: 1 }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** A list on the profile: its photo, design or band over its name, kind and date. The website's ProfileListCard. */
function ListCard({ registry, today, style }: { registry: ListedRegistry; today: string; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  const look = listedLook(registry);
  const fill = useListFill(look);
  const past = isPastEvent(registry, today);
  const countdown =
    registry.event_date && !past
      ? countdownLabel(registry.event_date, today, registry.registry_type === "baby" ? "baby" : "personal")
      : null;
  return (
    <Card
      style={[{ padding: 0, gap: 0, overflow: "hidden" }, style]}
      accessibilityRole="link"
      onPress={() => {
        haptic();
        openSite(`/r/${registry.slug}`);
      }}
    >
      <View style={[styles.cover, { backgroundColor: fill.bg }]}>
        {fill.layer}
        {fill.icon ? (
          <View style={[styles.coverIcon, { backgroundColor: theme.surface }]}>
            <Icon name={fill.icon} size={22} color={fill.ink} />
          </View>
        ) : null}
        {registry.listed_for ? (
          <View style={styles.badge}>
            <Pill label={LISTED_FOR_LABELS[registry.listed_for]} tone="surface" />
          </View>
        ) : null}
      </View>
      <View style={{ padding: spacing.lg, gap: 4 }}>
        <Text variant="headline" numberOfLines={2}>
          {registry.title}
        </Text>
        <Text variant="footnote" tone="tertiary">
          {look.kind}
          {registry.event_date ? ` · ${longDate(registry.event_date)}` : ""}
        </Text>
        {countdown || past ? (
          <Text variant="footnote" tone={countdown ? "tint" : "tertiary"} style={countdown ? { fontWeight: "600" } : undefined}>
            {countdown ?? "Past"}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

/** The events the viewer and this person share: the ones still coming, then the past ones. */
function EventsTogether({ events, today }: { events: SharedEvent[]; today: string }) {
  const { upcoming, past } = splitSharedEvents(events, today);
  const groups = [
    { heading: "Coming up", events: upcoming },
    { heading: "Past", events: past },
  ].filter((group) => group.events.length > 0);
  return (
    <>
      {groups.map((group) => (
        <View key={group.heading} style={{ gap: spacing.sm }}>
          <Text variant="subhead" tone="secondary" style={{ fontWeight: "600" }}>
            {group.heading}
          </Text>
          {group.events.map((event) => (
            <SharedEventCard key={event.id} event={event} />
          ))}
        </View>
      ))}
    </>
  );
}

function SharedEventCard({ event }: { event: SharedEvent }) {
  const colors = useInvitationColors(null, event.eventType);
  const open = () => {
    haptic();
    // A host opens the event's own screen, and a guest their invitation.
    const hosted = event.href.match(/^\/dashboard\/events\/([^/?#]+)/);
    if (hosted) router.push({ pathname: "/events/[eventId]", params: { eventId: hosted[1] } });
    else openSite(event.href);
  };
  return (
    <Card style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }} accessibilityRole="link" onPress={open}>
      <View style={[styles.eventIcon, { backgroundColor: colors.fill }]}>
        <Icon name={eventIconName(defaultEventIcon(event.eventType))} size={20} color={colors.ink} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="callout" style={{ fontWeight: "600" }}>
          {event.title}
        </Text>
        <Text variant="footnote" tone="tertiary">
          {[eventTypeLabel(event.eventType), event.eventDate && `${longDate(event.eventDate)}${event.time ? `, ${event.time}` : ""}`]
            .filter(Boolean)
            .join(" · ")}
        </Text>
      </View>
    </Card>
  );
}

const BAND = 128;

const styles = StyleSheet.create({
  pills: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: spacing.sm },
  pill: { flexDirection: "row", alignItems: "center", gap: 6, maxWidth: "100%", borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 7 },
  cover: { height: 112, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  coverIcon: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  badge: { position: "absolute", top: spacing.md, right: spacing.md },
  eventIcon: { width: 44, height: 44, borderRadius: radius.sm, alignItems: "center", justifyContent: "center" },
});

/** A #rrggbb color at 60%, for a "…" that shouldn't draw the eye. */
function seeThrough(color: string): string {
  return /^#[0-9a-f]{6}$/i.test(color) ? `${color}99` : color;
}
