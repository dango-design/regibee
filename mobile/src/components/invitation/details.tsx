// The top of an invitation: the picture or a band in the event's color, the
// title, a countdown and a button to the RSVP. Then sections the screen puts
// in the host's order (sectionOrder in src/lib/event-design.ts): the date,
// place, reply-by and gifts in one card, the host's message and their
// updates. The website's EventInvitation (src/components/event-invitation.tsx),
// as a phone screen.

import { Image } from "expo-image";
import { useState } from "react";
import { Linking, Platform, Pressable, Text as RNText, StyleSheet, View } from "react-native";

import {
  bandIcon,
  eventDesign,
  eventPattern,
  hasDesignedCover,
  invitationScene,
  photoPlacement,
  playedCoverMotion,
} from "@shared/event-design";
import { accentColors, type AccentColors } from "@shared/event-colors";
import { addressWaitText, videoHost } from "@shared/event-rsvp-rules";
import { appleMapsUrl, formatEventDate, formatEventTime, mapsUrl } from "@shared/events";
import { invitationGiftPath, type InvitationEvent, type InvitationPageData } from "@shared/invitation-page-types";
import { joinedParts } from "@shared/shown-hosts";

import { ChoiceSheet } from "@/components/choice-sheet";
import { Icon, type IconName } from "@/components/icon";
import { ListBand } from "@/components/list-swatch";
import { Button, haptic, Text } from "@/components/ui";
import { SITE_URL } from "@/lib/supabase";
import { radius, spacing, useTheme } from "@/lib/theme";
import { bodyFontStyle, titleFontStyle } from "@/lib/title-fonts";

import { BandCard, BandPhoto } from "./band-card";
import { eventIconName } from "./event-icon";
import { confettiColors, MovingIcon, OpeningCover, OpeningLine, OpeningPuff, SnowOnCard, Twinkles } from "./motion";
import { PartOutline } from "./part-outline";
import type { PanelColors } from "./colors";
import { ON_PHOTO, sceneInk, SceneWash, SHADOW_ROOM } from "./scene";
import { useOpenHostedByGroup } from "./hosted-by-group";
import { openInvitationLink } from "./sections";
import { useSectionBox } from "./section-surface";

/**
 * "Hosted by" and the names, each host who asked for it linked to their
 * profile (src/lib/shown-hosts.ts). A name for several people opens a sheet
 * of them (hosted-by-group.tsx). Without links, the saved text. The
 * names sit in the line's own text, so they wrap with it.
 */
function HostedByText({ event }: { event: InvitationEvent }) {
  const openGroup = useOpenHostedByGroup();
  const people = event.hosted_by_people;
  if (!people?.length) return <>Hosted by {event.hosted_by}</>;
  return (
    <>
      Hosted by{" "}
      {joinedParts(people).map((part, i) =>
        typeof part === "string" ? (
          part
        ) : part.href ? (
          <RNText
            key={i}
            accessibilityRole="link"
            onPress={() => {
              haptic();
              // A name for several people opens a sheet of them; without one, the first one's profile.
              if (openGroup && part.people && part.people.length > 1) openGroup(part.name, part.people);
              else openInvitationLink(part.href!);
            }}
            style={{ textDecorationLine: "underline" }}
          >
            {part.name}
          </RNText>
        ) : (
          part.name
        ),
      )}
    </>
  );
}

/** An icon in a circle, then the row's text, then a round button such as Add to calendar. */
function DetailRow({ icon, action, children }: { icon: IconName; action?: React.ReactNode; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: spacing.md }}>
      <View style={[styles.circle, { backgroundColor: theme.surfaceAlt }]}>
        <Icon name={icon} size={17} color={theme.tint} />
      </View>
      <View style={{ flex: 1, gap: 2, paddingTop: 6 }}>{children}</View>
      {action}
    </View>
  );
}

/** The round button at the end of the date or place row, as on the website. */
function RowButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => [
        styles.rowButton,
        { borderColor: theme.border, backgroundColor: theme.surface, opacity: pressed ? 0.6 : 1 },
      ]}
    >
      <Icon name={icon} size={18} color={theme.tint} />
    </Pressable>
  );
}

/** What the top of the invitation shows besides the event: the countdown and the RSVP button. */
export interface InvitationTop {
  /** "12 days to go", or null (eventCountdown in src/lib/occasions.ts). */
  countdown: string | null;
  /** The RSVP button's words, or null when there's nothing to answer (invitationReplyCta). */
  replyCta: string | null;
  /** Scrolls to the RSVP form. */
  onReply: () => void;
  /** The host's accent color for the button and the countdown pill, or null for the app's own (accentColor). */
  accent?: string | null;
}

/** How long until the event, as a small pill. In a pale shade of the host's accent, when they picked one. */
function Countdown({ label, accent }: { label: string; accent: AccentColors | null }) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.pill,
        accent
          ? { backgroundColor: theme.dark ? accent.darkSoft : accent.soft, borderColor: `${theme.dark ? accent.darkInk : accent.ink}4D` }
          : { backgroundColor: theme.surface, borderColor: theme.border },
      ]}
    >
      <Icon name="hourglass" size={14} color={accent ? (theme.dark ? accent.darkInk : accent.ink) : theme.tint} />
      <Text variant="footnote" style={{ fontWeight: "600" }}>
        {label}
      </Text>
    </View>
  );
}

/** The countdown and the RSVP button, in a row that wraps. Nothing when there's neither. */
function TopActions({ top, centered }: { top: InvitationTop; centered: boolean }) {
  if (!top.countdown && !top.replyCta) return null;
  const accent = top.accent ? accentColors(top.accent) : null;
  return (
    <View style={[styles.actions, { justifyContent: centered ? "center" : "flex-start" }]}>
      {top.countdown ? <Countdown label={top.countdown} accent={accent} /> : null}
      {top.replyCta ? (
        <Button
          title={top.replyCta}
          size="small"
          onPress={top.onReply}
          colors={accent ? { bg: accent.solid, fg: accent.onSolid, border: accent.solid } : undefined}
        />
      ) : null}
    </View>
  );
}

/** At the top of a cancelled event's invitation, with what the host said. */
export function CancelledNotice({ note }: { note: string | null }) {
  const theme = useTheme();
  return (
    <View style={[styles.cancelled, { backgroundColor: theme.dangerSoft, borderColor: theme.danger }]}>
      <View style={[styles.circle, { backgroundColor: theme.surface }]}>
        <Icon name="block" size={17} color={theme.danger} />
      </View>
      <View style={{ flex: 1, gap: 4, paddingTop: 6 }}>
        <Text variant="headline" accessibilityRole="header">
          This event is cancelled
        </Text>
        {note ? (
          <Text variant="callout" tone="secondary">
            {note}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** "Mar 5", the day it was posted where the event is. */
function formatPosted(iso: string, timeZone: string | null) {
  const options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" };
  try {
    return new Date(iso).toLocaleDateString("en-US", { ...options, timeZone: timeZone || "UTC" });
  } catch {
    return new Date(iso).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });
  }
}

/** Foil lettering: gold, dark on a light card and light on a dark one or a night scene. */
const FOIL = { dark: "#7A5518", light: "#E8C377" };

/**
 * The picture, or a band in the event's color. Without a picture the band is
 * the invitation: its icon, its name, who's hosting, the countdown
 * and the RSVP button. Where the host's photo goes (photo_placement in
 * src/lib/event-design.ts): on top, in place of the band; behind it all,
 * with the name and date in white on it (PhotoBehind in ./invitation-body.tsx
 * draws the photo); or in a frame, in a circle on the band in place of the icon.
 *
 * With no card (design.cover), the name, who's hosting and the RSVP button
 * sit straight on the scene (SceneBackground) or the background, with room
 * around them for the picture to show.
 */
export function InvitationHero({ page, colors, top }: { page: InvitationPageData; colors: PanelColors; top: InvitationTop }) {
  const theme = useTheme();
  const { event } = page;
  const fontStyle = titleFontStyle(event.title_font);
  const patternId = eventPattern(event.header_pattern).id;
  const design = eventDesign(event.design);
  const bodyStyle = bodyFontStyle(design.bodyFont);
  const iconId = bandIcon(design, event.event_type);
  const placement = photoPlacement(design, event.image_url);
  const scene = invitationScene(design, event.image_url);
  const motion = playedCoverMotion(design, event.header_pattern, event.image_url);
  const puff = <OpeningPuff colors={confettiColors(event.theme_color)} />;
  if (design.cover === "none" && hasDesignedCover(design, event.image_url)) {
    const ink = scene ? { ...sceneInk(scene, theme.dark), ...SHADOW_ROOM } : null;
    const foil = motion === "foil" ? { color: theme.dark || scene?.ink === "light" ? FOIL.light : FOIL.dark } : null;
    return (
      <PartOutline part="cover">
        <View style={[styles.noCard, scene && styles.noCardScene]}>
          {puff}
          <OpeningCover style={styles.noCardWords}>
            {scene ? <SceneWash scene={scene} /> : null}
            {placement === "frame" ? <BandPhoto uri={event.image_url!} label={`${event.title} photo`} /> : null}
            <OpeningLine n={0}>
              <PartOutline part="title">
                <Text
                  variant="display"
                  accessibilityRole="header"
                  style={[{ textAlign: "center", fontSize: 40, lineHeight: 47 }, ink, foil, fontStyle]}
                >
                  {event.title}
                </Text>
              </PartOutline>
            </OpeningLine>
            {event.hosted_by ? (
              <OpeningLine n={1}>
                <PartOutline part="words">
                  <Text variant="body" tone={ink ? "primary" : "secondary"} style={[{ textAlign: "center", fontWeight: "500" }, ink, bodyStyle]}>
                    <HostedByText event={event} />
                  </Text>
                </PartOutline>
              </OpeningLine>
            ) : null}
            <OpeningLine n={2}>
              <TopActions top={top} centered />
            </OpeningLine>
          </OpeningCover>
        </View>
      </PartOutline>
    );
  }
  if (placement === "behind") {
    const time = formatEventTime(event);
    return (
      <PartOutline part="cover">
        <View style={[styles.band, { paddingHorizontal: spacing.sm }]}>
          {/* A soft dark glow behind the words, so they read on a bright photo and the rest of it stays bright. */}
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              top: 32,
              bottom: 32,
              left: 24,
              right: 24,
              borderRadius: 999,
              backgroundColor: theme.dark ? "rgba(0, 0, 0, 0.35)" : "rgba(0, 0, 0, 0.3)",
              boxShadow: `0 0 48px 32px ${theme.dark ? "rgba(0, 0, 0, 0.35)" : "rgba(0, 0, 0, 0.3)"}`,
            }}
          />
          <PartOutline part="title">
            <Text variant="display" accessibilityRole="header" style={[{ textAlign: "center" }, ON_PHOTO, fontStyle]}>
              {event.title}
            </Text>
          </PartOutline>
          {event.event_date ? (
            <View>
              <Text variant="headline" style={[{ textAlign: "center" }, ON_PHOTO]}>
                {formatEventDate(event.event_date)}
              </Text>
              {time ? <Text variant="body" style={[{ textAlign: "center" }, ON_PHOTO]}>{time}</Text> : null}
            </View>
          ) : null}
          {event.hosted_by ? (
            <PartOutline part="words">
              <Text variant="body" style={[{ textAlign: "center" }, ON_PHOTO, bodyStyle]}>
                <HostedByText event={event} />
              </Text>
            </PartOutline>
          ) : null}
          <View style={{ height: spacing.xs }} />
          <TopActions top={top} centered />
        </View>
      </PartOutline>
    );
  }
  if (placement === "top") {
    return (
      <PartOutline part="cover">
        <Image
          source={{ uri: event.image_url! }}
          style={{ width: "100%", aspectRatio: 4 / 5, borderRadius: radius.lg }}
          contentFit="contain"
          accessibilityLabel={`${event.title} invitation`}
        />
      </PartOutline>
    );
  }
  return (
    <PartOutline part="cover">
      <View>
        {puff}
        <OpeningCover>
          <BandCard fill={colors.fill} ink={colors.ink} patternId={patternId} shape={design.shape} frame={design.frame} style={styles.band}>
            {motion === "twinkle" ? <Twinkles /> : null}
            {placement === "frame" ? (
              <BandPhoto uri={event.image_url!} label={`${event.title} photo`} />
            ) : iconId ? (
              <View style={[styles.bandIcon, { backgroundColor: theme.surface }]}>
                <MovingIcon moves={motion === "icon"} icon={iconId}>
                  <Icon name={eventIconName(iconId)} size={28} color={colors.ink} />
                </MovingIcon>
              </View>
            ) : null}
            <OpeningLine n={0}>
              <PartOutline part="title">
                <Text
                  variant="display"
                  accessibilityRole="header"
                  style={[{ textAlign: "center" }, motion === "foil" && { color: theme.dark ? FOIL.light : FOIL.dark }, fontStyle]}
                >
                  {event.title}
                </Text>
              </PartOutline>
            </OpeningLine>
            {event.hosted_by ? (
              <OpeningLine n={1}>
                <PartOutline part="words">
                  <Text variant="body" tone="secondary" style={[{ textAlign: "center" }, bodyStyle]}>
                    <HostedByText event={event} />
                  </Text>
                </PartOutline>
              </OpeningLine>
            ) : null}
            <View style={{ height: spacing.xs }} />
            <OpeningLine n={2}>
              <TopActions top={top} centered />
            </OpeningLine>
          </BandCard>
          {/* Beside the card, since it lies over its edge and the card clips what's in it. */}
          {motion === "snow" ? <SnowOnCard shape={design.shape} /> : null}
        </OpeningCover>
      </View>
    </PartOutline>
  );
}

/**
 * Under the top: the cancelled notice, and under a picture, the title, who's
 * hosting, the countdown and the RSVP button (without one, the band shows
 * them). Nothing for an event with neither.
 */
export function InvitationTitle({ page, colors, top }: { page: InvitationPageData; colors: PanelColors; top: InvitationTop }) {
  const { event } = page;
  const cancelled = Boolean(event.cancelled_at);
  const fontStyle = titleFontStyle(event.title_font);
  const design = eventDesign(event.design);
  const bodyStyle = bodyFontStyle(design.bodyFont);
  // Only a photo on top leaves the title for under it. The band, or the words on a photo behind, show it otherwise.
  const photoOnTop = photoPlacement(design, event.image_url) === "top";
  const theme = useTheme();
  // On a scene, the words under the photo take its ink.
  const scene = invitationScene(design, event.image_url);
  const ink = scene ? { ...sceneInk(scene, theme.dark), ...SHADOW_ROOM } : null;
  if (!cancelled && !photoOnTop) return null;
  return (
    <View style={{ gap: spacing.xl }}>
      {cancelled ? <CancelledNotice note={event.cancel_note ?? null} /> : null}
      {photoOnTop ? (
        <View style={{ gap: spacing.xs }}>
          {scene ? <SceneWash scene={scene} /> : null}
          <PartOutline part="title">
            <Text variant="display" accessibilityRole="header" style={[ink, fontStyle]}>
              {event.title}
            </Text>
          </PartOutline>
          {event.hosted_by ? (
            <PartOutline part="words">
              <Text variant="body" tone="secondary" style={[ink, bodyStyle]}>
                <HostedByText event={event} />
              </Text>
            </PartOutline>
          ) : null}
          <View style={{ height: spacing.sm }} />
          <TopActions top={top} centered={false} />
        </View>
      ) : null}
    </View>
  );
}

/** The host's message to guests, in their body font. Nothing without one. */
export function HostMessage({ page }: { page: InvitationPageData }) {
  const box = useSectionBox();
  const { event } = page;
  if (!event.message) return null;
  return (
    // A card only on a background (useSectionBox adds nothing otherwise).
    <PartOutline part="words">
      <View style={box}>
        <Text variant="body" tone="secondary" style={[{ lineHeight: 26 }, bodyFontStyle(eventDesign(event.design).bodyFont)]}>
          {event.message}
        </Text>
      </View>
    </PartOutline>
  );
}

/** The date, place, reply-by and gifts in one card. Nothing when the event has none of them. */
export function DetailsCard({ page }: { page: InvitationPageData }) {
  const theme = useTheme();
  const box = useSectionBox();
  const { event } = page;
  const cancelled = Boolean(event.cancelled_at);
  // Gifts are a detail row when the host gave a note or linked a list (GiftsRow).
  const giftRow = page.exchange?.kind !== "everyone" && (page.registries.length > 0 || Boolean(event.gift_note));
  const hasDetails = Boolean(
    event.event_date ||
      event.location_name ||
      event.location_address ||
      event.video_url ||
      page.addressHidden ||
      page.detailsHidden ||
      event.rsvp_by ||
      giftRow,
  );
  const time = formatEventTime(event);
  // The place in the phone's maps app: Apple Maps on iPhone, and whichever
  // app handles Google Maps links on Android. Like the host's event screen.
  const directions = Platform.OS === "ios" ? appleMapsUrl(event) : mapsUrl(event);
  // Add to calendar offers Google Calendar and the .ics file, which iPhone's
  // Calendar opens, as the website does. On Android a link to the file opens
  // this app, so the button opens Google Calendar straight away there.
  const calendarChoices = page.calendar
    ? [
        { label: "Google Calendar", url: page.calendar.google },
        ...(Platform.OS === "android" ? [] : [{ label: "Apple or Outlook", url: `${SITE_URL}${page.calendar.ics}` }]),
      ]
    : [];
  const [calendarOpen, setCalendarOpen] = useState(false);

  if (!hasDetails) return null;
  return (
        // A cancelled event's details stay, faded, so guests can tell which event it was.
        <View style={[styles.card, { borderColor: theme.border, backgroundColor: theme.surface, opacity: cancelled ? 0.6 : 1 }, box]}>
          {event.event_date ? (
            <DetailRow
              icon="calendar"
              action={
                calendarChoices.length > 0 ? (
                  <RowButton
                    icon="calendarAdd"
                    label="Add to calendar"
                    onPress={() =>
                      calendarChoices.length === 1 ? Linking.openURL(calendarChoices[0].url) : setCalendarOpen(true)
                    }
                  />
                ) : null
              }
            >
              <Text variant="callout" style={{ fontWeight: "600" }}>
                {formatEventDate(event.event_date)}
              </Text>
              {time ? (
                <Text variant="callout" tone="secondary">
                  {time}
                </Text>
              ) : null}
            </DetailRow>
          ) : null}
          {event.location_name || event.location_address ? (
            <DetailRow
              icon="location"
              action={
                directions ? <RowButton icon="directions" label="Directions" onPress={() => Linking.openURL(directions)} /> : null
              }
            >
              {event.location_name ? (
                <Text variant="callout" style={{ fontWeight: "600" }}>
                  {event.location_name}
                </Text>
              ) : null}
              {event.location_address ? (
                <Text variant="callout" tone="secondary">
                  {event.location_address}
                </Text>
              ) : null}
            </DetailRow>
          ) : null}
          {event.video_url ? (
            <DetailRow icon="video">
              <Text variant="callout" style={{ fontWeight: "600" }}>
                Join online
              </Text>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={`Join online at ${videoHost(event.video_url)}`}
                onPress={() => {
                  haptic();
                  Linking.openURL(event.video_url!);
                }}
                style={({ pressed }) => ({ minHeight: 44, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
              >
                <Text variant="callout" style={{ fontWeight: "600", color: theme.tint }}>
                  {videoHost(event.video_url)}
                </Text>
              </Pressable>
            </DetailRow>
          ) : null}
          {page.addressHidden ? (
            <DetailRow icon="location">
              <Text variant="callout" tone="secondary">
                The drop-off address shows here once you sign up for a day.
              </Text>
            </DetailRow>
          ) : null}
          {page.detailsHidden && !page.addressHidden ? (
            <DetailRow icon="location">
              <Text variant="callout" tone="secondary">
                {addressWaitText(Boolean(page.addressAfterRsvp))}
              </Text>
            </DetailRow>
          ) : null}
          {event.rsvp_by ? (
            <DetailRow icon="clock">
              <Text variant="callout" tone="secondary">
                Please reply by {formatEventDate(event.rsvp_by)}
              </Text>
            </DetailRow>
          ) : null}
          <GiftsRow page={page} />
          <ChoiceSheet
            visible={calendarOpen}
            onClose={() => setCalendarOpen(false)}
            title="Add to calendar"
            choices={calendarChoices.map((choice) => ({ label: choice.label, onPress: () => Linking.openURL(choice.url) }))}
          />
        </View>
  );
}

/**
 * Gifts, as one more detail of the event: the host's note, then a card for
 * each list they linked, in its header's color and pattern. On a guest's own
 * link a list opens through the event, which tells the list who the guest
 * is. With no note and no list there's no row, and when everyone gives
 * everyone the lists are in everyone's wishlists instead. Like the website.
 */
function GiftsRow({ page }: { page: InvitationPageData }) {
  const theme = useTheme();
  const { event, registries } = page;
  if (page.exchange?.kind === "everyone") return null;
  if (registries.length === 0 && !event.gift_note) return null;
  return (
    <DetailRow icon="gift">
      {event.gift_note ? (
        <Text variant="callout" tone="secondary">
          {event.gift_note}
        </Text>
      ) : null}
      {/* Each list as a small card with its header's color and pattern, or its
          photo. Only its title: the list's own screen says whose it is and
          what's left. */}
      {registries.map((linked, i) => (
        <Pressable
          key={linked.slug}
          accessibilityRole="link"
          accessibilityLabel={linked.title}
          onPress={() => {
            haptic();
            openInvitationLink(invitationGiftPath(page.slug, page.guestToken, linked.slug));
          }}
          style={({ pressed }) => [
            styles.listCard,
            // Lined up with the gift icon when it's the row's first line.
            i === 0 && !event.gift_note ? { marginTop: -6 } : null,
            { borderColor: theme.border, backgroundColor: theme.surface, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <ListBand look={linked.look} />
          <View style={styles.listCardBody}>
            <Text variant="callout" style={{ fontWeight: "600", flex: 1 }}>
              {linked.title}
            </Text>
            <Icon name="chevronRight" size={14} color={theme.textTertiary} />
          </View>
        </Pressable>
      ))}
    </DetailRow>
  );
}

/**
 * What the host told guests after the invitation went out: their messages,
 * and a line for each new date, time or place.
 */
function UpdateItem({ update, timeZone, first }: { update: InvitationPageData["updates"][number]; timeZone: string | null; first: boolean }) {
  const theme = useTheme();
  return (
    <View
      style={{
        gap: 2,
        paddingVertical: spacing.sm,
        borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
        borderTopColor: theme.border,
      }}
    >
      {update.kind === "message" ? (
        <>
          <Text variant="footnote" style={{ fontWeight: "600" }}>
            {update.subject}
          </Text>
          <Text variant="footnote" tone="secondary">
            {update.body}
          </Text>
        </>
      ) : (
        <Text variant="footnote" style={{ fontWeight: "600" }}>
          {update.body}
        </Text>
      )}
      <Text variant="caption" tone="tertiary">
        {formatPosted(update.created_at, timeZone)}
      </Text>
    </View>
  );
}

/**
 * What the host told guests after the invitation went out: the website's
 * HostUpdates (src/components/event-invitation.tsx). Kept small, since most
 * are read once. Updates the guest saw on an earlier visit fold away behind
 * one line.
 */
export function HostUpdates({ page }: { page: InvitationPageData }) {
  const theme = useTheme();
  const box = useSectionBox();
  const [showEarlier, setShowEarlier] = useState(false);
  if (page.updates.length === 0) return null;
  const fresh = page.updates.filter((u) => !u.earlier);
  const earlier = page.updates.filter((u) => u.earlier);
  const timeZone = page.event.time_zone;
  return (
    <View style={[styles.updates, { borderColor: theme.border }, box]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
        <Icon name="bell" size={14} color={theme.tint} />
        <Text variant="footnote" tone="tertiary" accessibilityRole="header" style={{ fontWeight: "600" }}>
          Updates from the host
        </Text>
      </View>
      {fresh.map((update, index) => (
        <UpdateItem key={update.id} update={update} timeZone={timeZone} first={index === 0} />
      ))}
      {earlier.length > 0 ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: showEarlier }}
            onPress={() => {
              haptic();
              setShowEarlier((open) => !open);
            }}
            style={({ pressed }) => ({ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 2, opacity: pressed ? 0.6 : 1 })}
          >
            <Text variant="footnote" tone="tertiary" style={{ fontWeight: "600" }}>
              {earlier.length === 1 ? "1 earlier update" : `${earlier.length} earlier updates`}
            </Text>
            <Icon name={showEarlier ? "chevronDown" : "chevronRight"} size={14} color={theme.textTertiary} />
          </Pressable>
          {showEarlier
            ? earlier.map((update, index) => (
                <UpdateItem key={update.id} update={update} timeZone={timeZone} first={index === 0} />
              ))
            : null}
        </>
      ) : null}
    </View>
  );
}

export const styles = StyleSheet.create({
  circle: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  rowButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  listCard: {
    flexDirection: "row",
    alignItems: "stretch",
    minHeight: 52,
    marginTop: spacing.sm,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  listCardBody: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingLeft: spacing.md,
    paddingRight: spacing.md,
  },
  band: {
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: 40,
    paddingHorizontal: spacing.xl,
  },
  cancelled: {
    flexDirection: "row",
    gap: spacing.md,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.lg,
  },
  noCard: { alignItems: "center", justifyContent: "center", paddingVertical: 32, paddingHorizontal: spacing.sm },
  // Most of the scene shows here: the sections cover the rest of it.
  noCardScene: { minHeight: 352 },
  noCardWords: { alignItems: "center", gap: spacing.lg },
  bandIcon: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center" },
  panel: { gap: spacing.md, borderRadius: radius.lg, padding: spacing.lg },
  updates: {
    gap: spacing.xs,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  card: { gap: spacing.lg, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: spacing.lg },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.md },
});
