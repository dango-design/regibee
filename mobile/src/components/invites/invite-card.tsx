// The screen behind an invite link: the list or the event in its own look,
// the face of whoever asked over its edge, and what they asked. The website's
// InviteCard (src/components/invite-card.tsx), with its words
// (@shared/invite-words).

import { Image } from "expo-image";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { bandIcon, eventBandLook, eventDesign } from "@shared/event-design";
import { formatEventDate } from "@shared/events";
import type { TextPart } from "@shared/home-feed";
import type { EventCoverData, InvitePerson } from "@shared/invite-page-types";
import type { InviteWords } from "@shared/invite-words";
import { listHeader, type HeaderChoice } from "@shared/list-headers";
import { drawnCover, type ListLook } from "@shared/list-look";

import { BandPattern } from "@/components/band-pattern";
import { useEventBand } from "@/components/event/event-band";
import { Icon } from "@/components/icon";
import { eventIconName } from "@/components/invitation/event-icon";
import { sceneInk, SHADOW_ROOM } from "@/components/invitation/scene";
import { useListFill } from "@/components/list-cover-fill";
import { ProfileAvatar } from "@/components/profile-avatar";
import { Button, Card, EmptyState, LoadingState, Text } from "@/components/ui";
import { rememberReturn } from "@/lib/account-return";
import { errorMessage } from "@/lib/data";
import { pageContent } from "@/lib/layout";
import { spacing, useTheme } from "@/lib/theme";
import { titleFontStyle } from "@/lib/title-fonts";
import { openWebView } from "@/lib/web";

const AVATAR = 80;

export function InviteCard({
  cover,
  inviter,
  onOpenProfile,
  words,
  children,
}: {
  cover?: ReactNode;
  /** Whoever asked. Their photo, or initials, sits over the cover's edge. */
  inviter?: InvitePerson | null;
  /** Opens their profile, from their picture and a link under the title. */
  onOpenProfile?: () => void;
  words: InviteWords;
  children?: ReactNode;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const tones = listHeader(inviter?.header).color[theme.dark ? "dark" : "light"];
  const avatar = inviter ? (
    <ProfileAvatar name={inviter.name} photoUrl={inviter.photoUrl} size={AVATAR} colors={{ bg: tones.pattern, ink: tones.ink }} />
  ) : null;
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={pageContent({ padding: spacing.lg, paddingBottom: spacing.xxl + insets.bottom }, 520)}
    >
      <Card style={{ padding: 0, gap: 0, overflow: "hidden" }}>
        {cover}
        <View style={styles.body}>
          {inviter ? (
            <View style={[styles.avatar, { backgroundColor: theme.surface }, cover ? { marginTop: -AVATAR / 2 - spacing.xl } : null]}>
              {onOpenProfile ? (
                // The link under the title does the same, so screen readers skip this one.
                <Pressable onPress={onOpenProfile} accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                  {avatar}
                </Pressable>
              ) : (
                avatar
              )}
            </View>
          ) : null}
          <Text variant="title" accessibilityRole="header" style={{ textAlign: "center" }}>
            {words.title}
          </Text>
          {inviter && onOpenProfile ? (
            <Text variant="callout" tone="tint" style={{ fontWeight: "600", textAlign: "center" }} accessibilityRole="link" onPress={onOpenProfile}>
              {`See ${inviter.name}'s profile`}
            </Text>
          ) : null}
          <Text variant="callout" tone="secondary" style={{ textAlign: "center" }}>
            <Parts parts={words.body} />
          </Text>
          {words.note ? (
            <Text variant="footnote" tone="tertiary" style={{ textAlign: "center" }}>
              {words.note}
            </Text>
          ) : null}
          {children}
        </View>
      </Card>
    </ScrollView>
  );
}

/** The words, with the names in bold. */
function Parts({ parts }: { parts: TextPart[] }) {
  return parts.map((part, index) =>
    part.strong ? (
      <Text key={index} variant="callout" style={{ fontWeight: "600" }}>
        {part.text}
      </Text>
    ) : (
      part.text
    ),
  );
}

/** For a link that doesn't lead anywhere any more. */
export function DeadInvite({ words }: { words: InviteWords }) {
  return <EmptyState icon="link" title={words.title} message={words.body.map((part) => part.text).join("")} />;
}

/** While the page loads, or when it can't. `path` is the website's own page, which an older website still has. */
export function InviteWaiting({ page, path }: { page: { isError: boolean; error: unknown; refetch: () => unknown }; path: string }) {
  if (!page.isError) return <LoadingState />;
  return (
    <EmptyState
      icon="error"
      title="Couldn't load this"
      message={errorMessage(page.error)}
      action={
        <View style={{ gap: spacing.sm, alignItems: "center" }}>
          <Button title="Try again" icon="refresh" variant="secondary" size="medium" onPress={() => page.refetch()} />
          <Button title="Open the website's page" variant="ghost" size="medium" onPress={() => openWebView(path, { replace: true })} />
        </View>
      }
    />
  );
}

/** Signed out: both come back to this link once the account is signed in. */
export function SignInButtons({ path }: { path: string }) {
  const go = (screen: "/sign-in" | "/sign-up") => {
    rememberReturn(path);
    router.push(screen);
  };
  return (
    <View style={styles.buttons}>
      <Button title="Create account" size="medium" onPress={() => go("/sign-up")} />
      <Button title="Sign in" size="medium" variant="secondary" onPress={() => go("/sign-in")} />
    </View>
  );
}

export function InviteError({ error }: { error: string }) {
  return error ? (
    <Text variant="footnote" tone="danger" accessibilityRole="alert" style={{ textAlign: "center" }}>
      {error}
    </Text>
  ) : null;
}

/** The event's picture, or its invitation's look with its name in its font. */
export function EventCover({ event }: { event: EventCoverData }) {
  const theme = useTheme();
  const band = useEventBand({ ...event, look: eventBandLook(event) });
  if (event.image_url) {
    return <Image source={{ uri: event.image_url }} style={{ height: 176 }} contentFit="cover" accessible={false} accessibilityIgnoresInvertColors />;
  }
  const icon = band.bar ? bandIcon(eventDesign(event.design), event.event_type) : null;
  return (
    <View style={styles.cover}>
      <View style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>{band.fill}</View>
      {icon ? (
        <View style={[styles.icon, { backgroundColor: theme.surface }]}>
          <Icon name={eventIconName(icon)} size={20} color={band.iconInk} />
        </View>
      ) : null}
      <Text variant="title" numberOfLines={2} style={[{ textAlign: "center" }, band.words.title, titleFontStyle(event.title_font)]}>
        {event.title}
      </Text>
      {event.event_date ? (
        <Text variant="footnote" style={band.words.secondary}>
          {formatEventDate(event.event_date)}
        </Text>
      ) : null}
    </View>
  );
}

/** The top of the list's page, smaller: its photo in a circle on its design or header. */
export function ListCover({ title, look }: { title: string; look: ListLook }) {
  const theme = useTheme();
  const fill = useListFill({ ...look, photoUrl: null });
  const scene = drawnCover(look)?.scene;
  return (
    <View style={[styles.cover, { backgroundColor: fill.bg }]}>
      <View style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>{fill.layer}</View>
      {look.photoUrl ? (
        <Image
          source={{ uri: look.photoUrl }}
          style={[styles.photo, { borderColor: theme.surface }]}
          contentFit="cover"
          accessible={false}
          accessibilityIgnoresInvertColors
        />
      ) : fill.icon ? (
        <View style={[styles.icon, { backgroundColor: theme.surface }]}>
          <Icon name={fill.icon} size={20} color={fill.ink} />
        </View>
      ) : null}
      <Text
        variant="title"
        numberOfLines={2}
        style={[{ textAlign: "center" }, titleFontStyle(listHeader(look.header).font), scene ? { ...sceneInk(scene, theme.dark), ...SHADOW_ROOM } : null]}
      >
        {title}
      </Text>
    </View>
  );
}

/** The band from the top of someone's profile. */
export function PersonCover({ header }: { header: HeaderChoice | null }) {
  const theme = useTheme();
  const { color, pattern } = listHeader(header);
  const tones = color[theme.dark ? "dark" : "light"];
  return (
    <View style={{ height: 112, backgroundColor: tones.bg }}>
      <BandPattern patternId={pattern.id} color={tones.pattern} />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { alignItems: "center", gap: spacing.md, padding: spacing.xl },
  avatar: { padding: 4, borderRadius: AVATAR },
  buttons: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: spacing.sm },
  // The space at the bottom is where the inviter's picture sits over the edge.
  cover: { minHeight: 176, alignItems: "center", justifyContent: "center", gap: spacing.sm, paddingHorizontal: spacing.xl, paddingTop: spacing.xl, paddingBottom: 56 },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  photo: { width: 56, height: 56, borderRadius: 28, borderWidth: 3 },
});
