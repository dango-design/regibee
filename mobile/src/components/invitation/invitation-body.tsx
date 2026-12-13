// The invitation itself: the picture or the band, the title under a picture,
// and the sections in the host's order. The invitation screen
// (src/app/e/[slug].tsx) draws it from the loaded page, and the invitation
// designer's preview (./invitation-preview.tsx) from the event form's values.

import { Image } from "expo-image";
import { Fragment, type ReactNode, type RefObject } from "react";
import { StyleSheet, View, type LayoutChangeEvent } from "react-native";

import {
  accentColor,
  eventBackdrop,
  eventDesign,
  giftListsColor,
  hasPictureBehind,
  invitationScene,
  openingTime,
  photoPlacement,
  playedOpening,
  replyBurst,
  type InvitationSectionId,
} from "@shared/event-design";
import { dateIn } from "@shared/event-updates";
import { invitationReplyCta } from "@shared/events";
import type { InvitationPageData } from "@shared/invitation-page-types";
import { eventCountdown } from "@shared/occasions";

import { Icon } from "@/components/icon";
import { backdropFor } from "@/components/invitation/band-card";
import { useInvitationColors } from "@/components/invitation/colors";
import { CommentWall } from "@/components/invitation/comments";
import { DetailsCard, HostMessage, HostUpdates, InvitationHero, InvitationTitle, type InvitationTop } from "@/components/invitation/details";
import { GuestListSection } from "@/components/invitation/guest-list";
import { RsvpForm, SaveTheDateCard } from "@/components/invitation/rsvp-form";
import { ExchangeSection, GroupGiftsSection, SecretSantaCard, SignupSection, WishListsSection } from "@/components/invitation/sections";
import { PartOutline } from "@/components/invitation/part-outline";
import { AccentProvider } from "@/components/invitation/accent";
import { confettiColors, OpeningProvider, ReplyEffectProvider } from "@/components/invitation/motion";
import { SceneBackground } from "@/components/invitation/scene";
import { SectionGroup, SectionSurfaceProvider } from "@/components/invitation/section-surface";
import { Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

/**
 * The color behind the invitation, from the host's background, or null for
 * the screen's own. Transparent when a scene or the host's photo is behind
 * it all, so PictureBehind shows through.
 */
export function useInvitationBackdrop(page: InvitationPageData | undefined): string | null {
  const theme = useTheme();
  if (!page) return null;
  const design = eventDesign(page.event.design);
  if (hasPictureBehind(design, page.event.image_url)) return "transparent";
  return backdropFor(eventBackdrop(design, page.event.theme_color, page.event.event_type, page.event.image_url), theme.dark);
}

/**
 * The picture behind the whole invitation: the host's photo, when they put
 * it there, or a scene. The screen puts it behind its scroll view, which is
 * transparent then (useInvitationBackdrop), so the picture stays put while
 * the invitation scrolls over it. A dark wash keeps the white words on a
 * photo readable. Nothing without either. `maxHeight` is for the designer's
 * preview, where the box is as tall as the whole invitation.
 */
export function PictureBehind({ page, maxHeight }: { page: InvitationPageData | undefined; maxHeight?: number }) {
  const theme = useTheme();
  if (!page) return null;
  const design = eventDesign(page.event.design);
  const scene = invitationScene(design, page.event.image_url);
  if (scene) return <SceneBackground key={scene.id} scene={scene} maxHeight={maxHeight} />;
  if (photoPlacement(design, page.event.image_url) !== "behind") return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: "#111827" }]}>
      <Image source={{ uri: page.event.image_url! }} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.dark ? "rgba(0, 0, 0, 0.55)" : "rgba(0, 0, 0, 0.35)" }]} />
    </View>
  );
}

/**
 * Around the invitation's screen: plays the host's reply effect over it
 * after Going or Maybe. In the designer's preview, `demo` going up plays it,
 * and `demoShown` is the last one that played.
 */
export function InvitationEffects({
  page,
  demo,
  demoShown,
  children,
}: {
  page: InvitationPageData;
  demo?: number;
  demoShown?: RefObject<number>;
  children: ReactNode;
}) {
  const design = eventDesign(page.event.design);
  const burst = page.event.cancelled_at ? null : replyBurst(design, page.event.image_url);
  const demoWait = openingTime(playedOpening(design, page.event.header_pattern, page.event.image_url));
  return (
    <ReplyEffectProvider
      burst={burst}
      colors={confettiColors(page.event.theme_color)}
      demo={demo}
      demoShown={demoShown}
      demoWait={demoWait}
    >
      {children}
    </ReplyEffectProvider>
  );
}

export function InvitationBody({
  page,
  today,
  onReply,
  onReplyLayout,
  onSectionsLayout,
  onNewToken,
  onNotYou = () => {},
  notice,
  preview = null,
}: {
  page: InvitationPageData;
  /** Today's date (YYYY-MM-DD) for the countdown. Defaults to today where the event is. */
  today?: string;
  /** The RSVP button at the top. */
  onReply: () => void;
  /** Where the RSVP form sits among the sections. */
  onReplyLayout?: (event: LayoutChangeEvent) => void;
  /** Where the sections start. */
  onSectionsLayout?: (event: LayoutChangeEvent) => void;
  /** The RSVP form got the guest their own link. */
  onNewToken: (token: string) => void;
  /** "Not you?" on a guest's own link. The designer's preview leaves it out. */
  onNotYou?: () => void;
  /** Shown under the top, such as a failed refresh. */
  notice?: ReactNode;
  /** In the designer's preview: the opening always plays, and again each time this goes up. */
  preview?: number | null;
}) {
  const theme = useTheme();
  const colors = useInvitationColors(page.event.theme_color, page.event.event_type ?? "other");
  const everyone = page.exchange?.kind === "everyone";
  const cancelled = Boolean(page.event.cancelled_at);
  // The host's design: the countdown and the order of the sections under the
  // band (src/lib/event-design.ts).
  const design = eventDesign(page.event.design);
  // The everyone's-wishlists box: the accent, or the cover's color while there's a colored cover.
  const giftColors = useInvitationColors(
    giftListsColor(design, page.event.theme_color, page.event.image_url),
    page.event.event_type ?? "other",
  );
  const top: InvitationTop = {
    // No countdown to an event that isn't happening, or when the host turned it off.
    countdown: cancelled || !design.countdown ? null : eventCountdown(page.event.event_date, today ?? dateIn(page.event.time_zone)),
    replyCta: invitationReplyCta(page.rsvp),
    onReply,
    accent: accentColor(design),
  };

  // Each section under the band, by id.
  const sections: Record<InvitationSectionId, ReactNode> = {
    details: <DetailsCard page={page} />,
    message: <HostMessage page={page} />,
    updates: <HostUpdates page={page} />,
    // The RSVP button at the top scrolls here.
    reply: (
      <SectionGroup gap={spacing.xl} onLayout={onReplyLayout}>
        {page.santa ? <SecretSantaCard santa={page.santa} /> : null}
        {page.staleToken ? (
          <View style={{ flexDirection: "row", gap: spacing.sm, borderRadius: radius.md, padding: spacing.lg, backgroundColor: theme.accentSoft }}>
            <Icon name="info" size={18} color={theme.onAccentSoft} />
            <Text variant="footnote" style={{ flex: 1, color: theme.dark ? theme.text : theme.onAccentSoft }}>
              This RSVP link no longer works. Ask the host for a new one.
            </Text>
          </View>
        ) : null}
        {/* A guest who only got a save the date waits for the invitation to RSVP. Older servers don't say. */}
        {page.rsvp.waitingForInvitation ? (
          <SaveTheDateCard />
        ) : (
          <RsvpForm
            // A new token is a different guest: start the form over.
            key={page.guestToken ?? "event-link"}
            page={page}
            onNewToken={onNewToken}
            onNotYou={onNotYou}
          />
        )}
      </SectionGroup>
    ),
    guests: page.guestList && !cancelled ? <GuestListSection guestList={page.guestList} /> : null,
    wishlists: everyone ? <WishListsSection page={page} colors={giftColors} /> : null,
    signup: <SignupSection page={page} />,
    exchange: <ExchangeSection page={page} />,
    comments: page.comments ? (
      <CommentWall slug={page.slug} token={page.guestToken} wall={page.comments} timeZone={page.event.time_zone} />
    ) : null,
  };

  return (
    // The accent reaches buttons inside the sections, like the RSVP form's (accent.tsx).
    <AccentProvider value={accentColor(design)}>
      <OpeningProvider
        key={preview ?? undefined}
        opening={playedOpening(design, page.event.header_pattern, page.event.image_url)}
        slug={preview === null ? page.slug : null}
      >
        <InvitationHero page={page} colors={colors} top={top} />
      </OpeningProvider>
      {notice}
      <InvitationTitle page={page} colors={colors} top={top} />
      {/* The sections in the host's order. Each shows only when it has something.
          On a background, the sections take the host's layout, opacity and
          border (section-surface.tsx). */}
      <PartOutline part="sections" offset={8}>
        <SectionSurfaceProvider design={design} imageUrl={page.event.image_url} gap={spacing.xl} onLayout={onSectionsLayout}>
          {design.sections.map((id) => (
            <Fragment key={id}>{sections[id]}</Fragment>
          ))}
          <GroupGiftsSection gifts={page.groupGifts} />
        </SectionSurfaceProvider>
      </PartOutline>
    </AccentProvider>
  );
}
