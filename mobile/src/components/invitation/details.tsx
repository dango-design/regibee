// The top of an invitation: the picture or a band in the event's color, the
// title, a countdown and a button to the RSVP, then the date, place, reply-by
// and gifts in one card, the host's message and their updates. The website's
// EventInvitation (src/components/event-invitation.tsx), as a phone screen.

import { Image } from "expo-image";
import { useState } from "react";
import { Linking, Platform, Pressable, StyleSheet, View } from "react-native";

import { eventPattern } from "@shared/event-design";
import { videoHost } from "@shared/event-rsvp-rules";
import { appleMapsUrl, eventTypeLabel, formatEventDate, formatEventTime, mapsUrl } from "@shared/events";
import { invitationGiftPath, type InvitationPageData } from "@shared/invitation-page-types";

import { Icon, type IconName } from "@/components/icon";
import { Button, haptic, Text } from "@/components/ui";
import { SITE_URL } from "@/lib/supabase";
import { radius, spacing, useTheme } from "@/lib/theme";
import { titleFontStyle } from "@/lib/title-fonts";

import type { PanelColors } from "./colors";
import { openInvitationLink } from "./sections";

/** An icon in a circle, then the row's text. */
function DetailRow({ icon, children }: { icon: IconName; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: spacing.md }}>
      <View style={[styles.circle, { backgroundColor: theme.surfaceAlt }]}>
        <Icon name={icon} size={17} color={theme.tint} />
      </View>
      <View style={{ flex: 1, gap: 2, paddingTop: 6 }}>{children}</View>
    </View>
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
}

/** How long until the event, as a small pill. */
function Countdown({ label }: { label: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.pill, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Icon name="hourglass" size={14} color={theme.tint} />
      <Text variant="footnote" style={{ fontWeight: "600" }}>
        {label}
      </Text>
    </View>
  );
}

/** The countdown and the RSVP button, in a row that wraps. Nothing when there's neither. */
function TopActions({ top, centered }: { top: InvitationTop; centered: boolean }) {
  if (!top.countdown && !top.replyCta) return null;
  return (
    <View style={[styles.actions, { justifyContent: centered ? "center" : "flex-start" }]}>
      {top.countdown ? <Countdown label={top.countdown} /> : null}
      {top.replyCta ? <Button title={top.replyCta} size="small" onPress={top.onReply} /> : null}
    </View>
  );
}

const DOT_GAP = 20;

/**
 * White dots over the band, as the website draws its Dots pattern. The app
 * draws only dots for now, like a list's header (CLAUDE.md "List headers"):
 * the website's other patterns are SVG tiles, and the app has no SVG
 * library, so those bands stay plain.
 */
function BandDots() {
  const theme = useTheme();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const cols = Math.ceil(size.width / DOT_GAP);
  const rows = Math.ceil(size.height / DOT_GAP);
  return (
    <View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { opacity: theme.dark ? 0.1 : 0.7 }]}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (width !== size.width || height !== size.height) setSize({ width, height });
      }}
    >
      {Array.from({ length: rows }, (_, row) => (
        <View key={row} style={{ flexDirection: "row", height: DOT_GAP }}>
          {Array.from({ length: cols }, (_, col) => (
            <View key={col} style={{ width: DOT_GAP, height: DOT_GAP, alignItems: "center", justifyContent: "center" }}>
              <View style={{ width: 2.8, height: 2.8, borderRadius: 1.4, backgroundColor: "#FFFFFF" }} />
            </View>
          ))}
        </View>
      ))}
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

/**
 * The picture, or a band in the event's color. Without a picture the band is
 * the invitation: the kind of event, its name, who's hosting, the countdown
 * and the RSVP button.
 */
export function InvitationHero({ page, colors, top }: { page: InvitationPageData; colors: PanelColors; top: InvitationTop }) {
  const theme = useTheme();
  const { event } = page;
  const fontStyle = titleFontStyle(event.title_font);
  const dots = eventPattern(event.header_pattern).id === "dots";
  if (event.image_url) {
    return (
      <Image
        source={{ uri: event.image_url }}
        style={{ width: "100%", aspectRatio: 4 / 5, borderRadius: radius.lg }}
        contentFit="contain"
        accessibilityLabel={`${event.title} invitation`}
      />
    );
  }
  return (
    <View style={[styles.band, { backgroundColor: colors.fill }]}>
      {dots ? <BandDots /> : null}
      <View style={[styles.bandIcon, { backgroundColor: theme.surface }]}>
        {/* A meal train is help after a birth, an illness or a loss, not a party. */}
        <Icon name={event.event_type === "meal_train" ? "heart" : "party"} size={28} color={colors.ink} />
      </View>
      <Text variant="footnote" style={[styles.kind, { color: colors.ink }]}>
        {eventTypeLabel(event.event_type)}
      </Text>
      <Text variant="display" accessibilityRole="header" style={[{ textAlign: "center" }, fontStyle]}>
        {event.title}
      </Text>
      {event.hosted_by ? (
        <Text variant="body" tone="secondary" style={{ textAlign: "center" }}>
          Hosted by {event.hosted_by}
        </Text>
      ) : null}
      <View style={{ height: spacing.xs }} />
      <TopActions top={top} centered />
    </View>
  );
}

/**
 * Under a picture, the title, who's hosting, the countdown and the RSVP
 * button (without one, the band above shows them). Then the date, place,
 * reply-by and gifts in one card, the host's message and their updates.
 */
export function InvitationDetails({ page, colors, top }: { page: InvitationPageData; colors: PanelColors; top: InvitationTop }) {
  const theme = useTheme();
  const { event } = page;
  const cancelled = Boolean(event.cancelled_at);
  const fontStyle = titleFontStyle(event.title_font);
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
  // iPhone's Calendar opens the .ics file. Android has no app for it, so it
  // gets the website's Google Calendar link instead.
  const calendarLink = page.calendar ? (Platform.OS === "ios" ? `${SITE_URL}${page.calendar.ics}` : page.calendar.google) : null;

  return (
    <View style={{ gap: spacing.xl }}>
      {cancelled && event.image_url ? <CancelledNotice note={event.cancel_note ?? null} /> : null}
      {event.image_url ? (
        <View style={{ gap: spacing.xs }}>
          <Text variant="footnote" style={[styles.kind, { color: colors.ink }]}>
            {eventTypeLabel(event.event_type)}
          </Text>
          <Text variant="display" accessibilityRole="header" style={fontStyle}>
            {event.title}
          </Text>
          {event.hosted_by ? (
            <Text variant="body" tone="secondary">
              Hosted by {event.hosted_by}
            </Text>
          ) : null}
          <View style={{ height: spacing.sm }} />
          <TopActions top={top} centered={false} />
        </View>
      ) : null}

      {cancelled && !event.image_url ? <CancelledNotice note={event.cancel_note ?? null} /> : null}

      {hasDetails ? (
        // A cancelled event's details stay, faded, so guests can tell which event it was.
        <View style={[styles.card, { borderColor: theme.border, opacity: cancelled ? 0.6 : 1 }]}>
          {event.event_date ? (
            <DetailRow icon="calendar">
              <Text variant="callout" style={{ fontWeight: "600" }}>
                {formatEventDate(event.event_date)}
              </Text>
              {time ? (
                <Text variant="callout" tone="secondary">
                  {time}
                </Text>
              ) : null}
              {calendarLink ? (
                <Button
                  title="Add to my calendar"
                  icon="calendar"
                  size="small"
                  variant="secondary"
                  style={{ alignSelf: "flex-start", marginTop: spacing.sm }}
                  onPress={() => Linking.openURL(calendarLink)}
                />
              ) : null}
            </DetailRow>
          ) : null}
          {event.location_name || event.location_address ? (
            <DetailRow icon="location">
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
              {directions ? (
                <Button
                  title="Directions"
                  icon="location"
                  size="small"
                  variant="secondary"
                  style={{ alignSelf: "flex-start", marginTop: spacing.sm }}
                  onPress={() => Linking.openURL(directions)}
                />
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
                The address shows here once you&apos;re on the guest list.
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
        </View>
      ) : null}

      {event.message ? (
        <Text variant="body" tone="secondary" style={{ lineHeight: 26 }}>
          {event.message}
        </Text>
      ) : null}

      {page.updates.length > 0 ? <HostUpdates page={page} /> : null}
    </View>
  );
}

/**
 * Gifts, as one more detail of the event: the host's note, then a link to
 * each list they linked with how many gifts it still needs. On a guest's own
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
      {registries.map((linked) => {
        const details = [
          linked.honoree ? `${linked.honoree}'s registry` : null,
          linked.itemsLeft !== undefined
            ? linked.itemsLeft === 0
              ? "Every gift is taken"
              : `${linked.itemsLeft} ${linked.itemsLeft === 1 ? "gift" : "gifts"} available`
            : null,
        ]
          .filter(Boolean)
          .join(" · ");
        return (
          <Pressable
            key={linked.slug}
            accessibilityRole="link"
            accessibilityLabel={`${linked.title}${details ? `, ${details}` : ""}`}
            onPress={() => {
              haptic();
              openInvitationLink(invitationGiftPath(page.slug, page.guestToken, linked.slug));
            }}
            style={({ pressed }) => ({ minHeight: 44, justifyContent: "center", paddingVertical: 4, opacity: pressed ? 0.6 : 1 })}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
              <Text variant="callout" style={{ fontWeight: "600", color: theme.tint, flexShrink: 1 }} numberOfLines={2}>
                {linked.title}
              </Text>
              <Icon name="chevronRight" size={14} color={theme.tint} />
            </View>
            {details ? (
              <Text variant="footnote" tone="tertiary">
                {details}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </DetailRow>
  );
}

/**
 * What the host told guests after the invitation went out: their messages,
 * and a line for each new date, time or place.
 */
function HostUpdates({ page }: { page: InvitationPageData }) {
  const theme = useTheme();
  return (
    <View style={[styles.panel, { backgroundColor: theme.surfaceAlt }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <View style={[styles.circle, { backgroundColor: theme.surface }]}>
          <Icon name="bell" size={17} color={theme.tint} />
        </View>
        <Text variant="headline" accessibilityRole="header">
          Updates from the host
        </Text>
      </View>
      <View style={{ backgroundColor: theme.surface, borderRadius: radius.md, paddingHorizontal: spacing.md }}>
        {page.updates.map((update, index) => (
          <View
            key={update.id}
            style={{
              gap: 4,
              paddingVertical: spacing.md,
              borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
              borderTopColor: theme.border,
            }}
          >
            {update.kind === "message" ? (
              <>
                <Text variant="callout" style={{ fontWeight: "600" }}>
                  {update.subject}
                </Text>
                <Text variant="callout" tone="secondary">
                  {update.body}
                </Text>
              </>
            ) : (
              <Text variant="callout" style={{ fontWeight: "600" }}>
                {update.body}
              </Text>
            )}
            <Text variant="footnote" tone="tertiary">
              {formatPosted(update.created_at, page.event.time_zone)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export const styles = StyleSheet.create({
  circle: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  band: {
    alignItems: "center",
    gap: spacing.md,
    borderRadius: radius.lg,
    paddingVertical: 40,
    paddingHorizontal: spacing.xl,
    overflow: "hidden",
  },
  cancelled: {
    flexDirection: "row",
    gap: spacing.md,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.lg,
  },
  bandIcon: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center" },
  kind: { fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.6 },
  panel: { gap: spacing.md, borderRadius: radius.lg, padding: spacing.lg },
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
