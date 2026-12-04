// An event's invitation, as a guest sees it: the website's /e/<slug> page
// (src/app/e/[slug]/page.tsx), from the same loader (loadInvitationPage in
// src/lib/invitation-page.ts), as a phone screen. `g` is the guest's own
// RSVP token from their link.
//
// It sits in the root stack, at the website's own path, so back returns to
// whatever opened it. nativeRoute in src/lib/web.ts sends /e/<slug> here.
// It works signed out and in the demo too, as the website's page does for a
// visitor with no account: the loader and submitRsvp are guest calls
// (src/lib/api.ts).

import { router, Stack, useLocalSearchParams } from "expo-router";
import { Fragment, useRef, useState } from "react";
import { Platform, RefreshControl, Share, View, type ScrollViewInstance } from "react-native";

import { eventBackdrop, eventDesign, type InvitationSectionId } from "@shared/event-design";
import { dateIn } from "@shared/event-updates";
import { invitationReplyCta } from "@shared/events";
import { eventCountdown } from "@shared/occasions";

import { Icon } from "@/components/icon";
import { useInvitationColors } from "@/components/invitation/colors";
import { CommentWall } from "@/components/invitation/comments";
import { backdropFor } from "@/components/invitation/band-card";
import { SectionGroup, SectionSurfaceProvider } from "@/components/invitation/section-surface";
import {
  DetailsCard,
  HostMessage,
  HostUpdates,
  InvitationHero,
  InvitationTitle,
  type InvitationTop,
} from "@/components/invitation/details";
import { GuestListSection } from "@/components/invitation/guest-list";
import { RsvpForm } from "@/components/invitation/rsvp-form";
import {
  ExchangeSection,
  GroupGiftsSection,
  SecretSantaCard,
  SignupSection,
  WishListsSection,
} from "@/components/invitation/sections";
import { KeyboardScrollView } from "@/components/keyboard";
import { Button, EmptyState, IconButton, LoadingState, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useInvitationPage } from "@/lib/events-data";
import { UpdateFailedNotice, updatingHeader, useUpdateStatus } from "@/components/update-status";
import { usePullToRefresh } from "@/lib/pull-to-refresh";
import { SITE_URL } from "@/lib/supabase";
import { radius, spacing, useTheme } from "@/lib/theme";
import { openWebView } from "@/lib/web";
import { pageContent } from "@/lib/layout";

export default function InvitationScreen() {
  const { slug, g } = useLocalSearchParams<{ slug: string; g?: string }>();
  const token = typeof g === "string" && g ? g : null;
  const theme = useTheme();
  const page = useInvitationPage(slug, token);
  const pull = usePullToRefresh(page.refetch);
  const update = useUpdateStatus(page, pull.refreshing);
  const data = page.data;
  const colors = useInvitationColors(data?.event.theme_color, data?.event.event_type ?? "other");
  const webPath = `/e/${slug}${token ? `?g=${encodeURIComponent(token)}` : ""}`;
  // The RSVP button at the top scrolls to the reply, which starts at replyY.
  const scroll = useRef<ScrollViewInstance>(null);
  const [replyY, setReplyY] = useState(0);
  // The reply sits inside the sections, which start at sectionsY.
  const [sectionsY, setSectionsY] = useState(0);

  if (!data) {
    if (!page.isError) return <LoadingState />;
    return (
      <EmptyState
        icon="error"
        title="Couldn't load this"
        message={errorMessage(page.error)}
        action={
          <View style={{ gap: spacing.sm, alignItems: "center" }}>
            <Button title="Try again" icon="refresh" variant="secondary" size="medium" onPress={() => page.refetch()} />
            {/* An older website without the app's invitation loader still has the page. */}
            <Button title="Open the website's page" variant="ghost" size="medium" onPress={() => openWebView(webPath, { replace: true })} />
          </View>
        }
      />
    );
  }

  // The plain event link, never the guest's own: anyone with that could RSVP as them.
  const share = () => {
    const link = `${SITE_URL}/e/${data.slug}`;
    Share.share(Platform.OS === "ios" ? { url: link } : { message: link });
  };
  const everyone = data.exchange?.kind === "everyone";
  const cancelled = Boolean(data.event.cancelled_at);
  // The host's design: the page's background, the countdown and the order of
  // the sections under the band (src/lib/event-design.ts).
  const design = eventDesign(data.event.design);
  const backdrop = backdropFor(eventBackdrop(design, data.event.theme_color, data.event.event_type), theme.dark);
  const top: InvitationTop = {
    // No countdown to an event that isn't happening, or when the host turned it off.
    countdown: cancelled || !design.countdown ? null : eventCountdown(data.event.event_date, dateIn(data.event.time_zone)),
    replyCta: invitationReplyCta(data.rsvp),
    onReply: () => scroll.current?.scrollTo({ y: Math.max(sectionsY + replyY - spacing.lg, 0), animated: true }),
  };

  // Each section under the band, by id.
  const sections: Record<InvitationSectionId, React.ReactNode> = {
    details: <DetailsCard page={data} />,
    message: <HostMessage page={data} />,
    updates: <HostUpdates page={data} />,
    // The RSVP button at the top scrolls here.
    reply: (
      <SectionGroup gap={spacing.xl} onLayout={(event) => setReplyY(event.nativeEvent.layout.y)}>
        {data.santa ? <SecretSantaCard santa={data.santa} /> : null}
        {data.staleToken ? (
          <View style={{ flexDirection: "row", gap: spacing.sm, borderRadius: radius.md, padding: spacing.lg, backgroundColor: theme.accentSoft }}>
            <Icon name="info" size={18} color={theme.onAccentSoft} />
            <Text variant="footnote" style={{ flex: 1, color: theme.dark ? theme.text : theme.onAccentSoft }}>
              This RSVP link no longer works. Ask the host for a new one.
            </Text>
          </View>
        ) : null}
        <RsvpForm
          // A new token is a different guest: start the form over.
          key={data.guestToken ?? "event-link"}
          page={data}
          onNewToken={(next) => router.setParams({ g: next })}
        />
      </SectionGroup>
    ),
    guests: data.guestList && !cancelled ? <GuestListSection guestList={data.guestList} /> : null,
    wishlists: everyone ? <WishListsSection page={data} colors={colors} /> : null,
    signup: <SignupSection page={data} />,
    exchange: <ExchangeSection page={data} />,
    comments: data.comments ? (
      <CommentWall slug={data.slug} token={data.guestToken} wall={data.comments} timeZone={data.event.time_zone} />
    ) : null,
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: data.event.title,
          ...updatingHeader(update, theme.textSecondary),
          headerRight: () => <IconButton icon="share" accessibilityLabel="Share the event link" onPress={share} />,
        }}
      />
      <KeyboardScrollView
        ref={scroll}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: backdrop ?? theme.background }}
        contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.xl, paddingBottom: 120 })}
        refreshControl={<RefreshControl {...pull} tintColor={theme.tint} />}
      >
        <InvitationHero page={data} colors={colors} top={top} />
        {update === "failed" ? <UpdateFailedNotice onRetry={() => page.refetch()} /> : null}
        <InvitationTitle page={data} colors={colors} top={top} />
        {/* The sections in the host's order. Each shows only when it has something. */}
        {/* On a background, the sections take the host's layout, opacity
            and border (section-surface.tsx). */}
        <SectionSurfaceProvider design={design} gap={spacing.xl} onLayout={(event) => setSectionsY(event.nativeEvent.layout.y)}>
          {design.sections.map((id) => (
            <Fragment key={id}>{sections[id]}</Fragment>
          ))}
          <GroupGiftsSection gifts={data.groupGifts} />
        </SectionSurfaceProvider>
      </KeyboardScrollView>
    </>
  );
}
