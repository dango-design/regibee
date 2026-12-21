// An event's invitation, as a guest sees it: the website's /e/<slug> page
// (src/app/e/[slug]/page.tsx), from the same loader (loadInvitationPage in
// src/lib/invitation-page.ts), as a phone screen. `g` is the guest's own
// RSVP token from their link. Without one, the website finds the signed-in
// account's own invitation when it's on the guest list. `mine` comes from a
// tapped notification, which carries no token; servers from before the plain
// link did this needed it.
//
// It sits in the root stack, at the website's own path, so back returns to
// whatever opened it. nativeRoute in src/lib/web.ts sends /e/<slug> here.
// It works signed out and in the demo too, as the website's page does for a
// visitor with no account: the loader and submitRsvp are guest calls
// (src/lib/api.ts).

import { router, Stack, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { Platform, RefreshControl, Share, View, type ScrollViewInstance } from "react-native";

import { InvitationBody, InvitationEffects, PictureBehind, useInvitationBackdrop } from "@/components/invitation/invitation-body";
import { HeaderMenu } from "@/components/header-menu";
import { KeyboardScrollView } from "@/components/keyboard";
import { ReportSheet } from "@/components/report-sheet";
import { Button, EmptyState, IconButton, LoadingState } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useInvitationPage } from "@/lib/events-data";
import { UpdateFailedNotice, updatingHeader, useUpdateStatus } from "@/components/update-status";
import { usePullToRefresh } from "@/lib/pull-to-refresh";
import { SITE_URL } from "@/lib/supabase";
import { spacing, useTheme } from "@/lib/theme";
import { openWebView } from "@/lib/web";
import { pageContent } from "@/lib/layout";

export default function InvitationScreen() {
  const { slug, g, mine } = useLocalSearchParams<{ slug: string; g?: string; mine?: string }>();
  const token = typeof g === "string" && g ? g : null;
  const theme = useTheme();
  const page = useInvitationPage(slug, token, mine === "1");
  const pull = usePullToRefresh(page.refetch);
  // Loading the guest's own page right after they reply stays quiet.
  const status = useUpdateStatus(page, pull.refreshing);
  const update = page.isPlaceholderData ? null : status;
  const data = page.data;
  const backdrop = useInvitationBackdrop(data);
  const webPath = `/e/${slug}${token ? `?g=${encodeURIComponent(token)}` : ""}`;
  // The RSVP button at the top scrolls to the reply, which starts at replyY.
  const scroll = useRef<ScrollViewInstance>(null);
  const [replyY, setReplyY] = useState(0);
  // The reply sits inside the sections, which start at sectionsY.
  const [sectionsY, setSectionsY] = useState(0);
  const [reporting, setReporting] = useState(false);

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
  return (
    <InvitationEffects page={data}>
      <Stack.Screen
        options={{
          title: data.event.title,
          ...updatingHeader(update, theme.textSecondary),
          headerRight: () => (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <IconButton icon="share" accessibilityLabel="Share the event link" onPress={share} />
              {/* Report, rarely used, in a quiet "…" (the website's is in the footer). */}
              {!data.viewerIsHost ? (
                <HeaderMenu
                  accessibilityLabel="More actions for this invitation"
                  title={data.event.title}
                  color={theme.textTertiary}
                  choices={[{ label: "Report", icon: "flag", onPress: () => setReporting(true) }]}
                />
              ) : null}
            </View>
          ),
        }}
      />
      {!data.viewerIsHost ? (
        <ReportSheet visible={reporting} onClose={() => setReporting(false)} target={{ kind: "event", slug: data.slug }} />
      ) : null}
      {/* The host's photo or a scene, when one is behind it all. The scroll view is transparent then. */}
      <PictureBehind page={data} />
      <KeyboardScrollView
        ref={scroll}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: backdrop ?? theme.background }}
        contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.xl, paddingBottom: 120 })}
        refreshControl={<RefreshControl {...pull} tintColor={theme.tint} />}
      >
        <InvitationBody
          page={data}
          onReply={() => scroll.current?.scrollTo({ y: Math.max(sectionsY + replyY - spacing.lg, 0), animated: true })}
          onReplyLayout={(event) => setReplyY(event.nativeEvent.layout.y)}
          onSectionsLayout={(event) => setSectionsY(event.nativeEvent.layout.y)}
          onNewToken={(next) => router.setParams({ g: next })}
          onNotYou={() => router.replace(`/e/${slug}`)}
          notice={update === "failed" ? <UpdateFailedNotice onRetry={() => page.refetch()} /> : null}
        />
      </KeyboardScrollView>
    </InvitationEffects>
  );
}
