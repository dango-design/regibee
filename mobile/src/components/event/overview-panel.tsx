// The Overview tab of an event's screen for its hosts: what needs the host,
// the RSVP numbers, the latest replies, and the invitation with its details.
// The website's EventOverview (src/components/event-overview.tsx), in its
// words. Each to-do opens the tab where the host does it (@shared/host-todos).

import { Image } from "expo-image";
import type { ReactNode } from "react";
import { Linking, Platform, Pressable, StyleSheet, View } from "react-native";

import type { EditEventSection } from "@shared/edit-event-sections";
import { eventDesign, eventPattern } from "@shared/event-design";
import { joinMode, joinModeText, spotsLeft as spotsLeftFor, videoHost } from "@shared/event-rsvp-rules";
import type { EventTab } from "@shared/event-tabs";
import { appleMapsUrl, formatEventDate, mapsUrl, RSVP_LABELS, summarizeRsvps } from "@shared/events";
import type { EventPageData } from "@shared/events-page-types";
import { hostTodos, latestReplies } from "@shared/host-todos";

import { Icon } from "@/components/icon";
import { BandCard } from "@/components/invitation/band-card";
import { Button, Card, GroupHeading, haptic, Pill, Text } from "@/components/ui";
import { spacing, useTheme } from "@/lib/theme";

const STATUS_TONE = {
  yes: "success",
  maybe: "accent",
  no: "neutral",
  pending: "tint",
  waitlist: "accent",
  requested: "tint",
  declined: "neutral",
} as const;

function shortDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

/** The day a guest replied, in the event's own time zone, as the website shows it. */
function replyDay(iso: string, timeZone: string | null): string {
  try {
    return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: timeZone || "UTC" });
  } catch {
    return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  }
}

export function OverviewPanel({
  data,
  colors,
  viewOnly,
  wide,
  hasGiftsTab,
  needsGifts,
  publicUrl,
  onOpenTab,
  onEdit,
  onPreview,
  signupStarter,
}: {
  data: EventPageData;
  /** The invitation's colors in the current mode. */
  colors: { fill: string; ink: string };
  /** A co-host who can only view: no to-dos, and nothing that leads to a change. */
  viewOnly: boolean;
  /** Room for the invitation in a column beside the rest. */
  wide: boolean;
  /** The event has a Gifts tab. Without one, the Overview offers to add gifts. */
  hasGiftsTab: boolean;
  /** The occasion usually has gifts and none were added. */
  needsGifts: boolean;
  publicUrl: string;
  onOpenTab: (tab: EventTab) => void;
  onEdit: (section: EditEventSection) => void;
  onPreview: () => void;
  /** "Add a sign-up sheet", for an event without one. */
  signupStarter?: ReactNode;
}) {
  const theme = useTheme();
  const { event, guests } = data;
  const requests = data.requests ?? [];
  const summary = summarizeRsvps(guests);
  const todos = viewOnly ? [] : hostTodos({ guests, requests, needsGifts, drawStale: Boolean(data.exchangeStatus?.stale) });
  const replies = latestReplies(guests);
  const capacity = event.capacity ?? null;
  const spotsLeft = spotsLeftFor(event.capacity, guests);
  // The place in the phone's maps app: Apple Maps on iPhone, and whichever
  // app handles Google Maps links on Android.
  const directions = Platform.OS === "ios" ? appleMapsUrl(event) : mapsUrl(event);
  const design = eventDesign(event.design);

  const main = (
    <View style={{ gap: spacing.lg }}>
      {todos.length > 0 ? (
        <Card style={{ padding: 0, gap: 0, overflow: "hidden" }}>
          <GroupHeading style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xs }}>
            Needs you
          </GroupHeading>
          {todos.map((todo, index) => (
            <Pressable
              key={todo.id}
              accessibilityRole="button"
              onPress={() => {
                haptic();
                onOpenTab(todo.tab);
              }}
              style={({ pressed }) => [
                styles.row,
                index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: theme.border },
                { backgroundColor: pressed ? theme.surfaceAlt : "transparent" },
              ]}
            >
              <View style={[styles.todoDot, { backgroundColor: theme.tint }]} />
              <Text variant="callout" style={{ flex: 1 }}>
                {todo.text}
              </Text>
              <Icon name="chevronRight" size={14} color={theme.textTertiary} />
            </Pressable>
          ))}
        </Card>
      ) : null}

      <Card>
        <GroupHeading
          trailing={
            summary.guests > 0 ? (
              <Text variant="subhead" tone="tint" accessibilityRole="link" onPress={() => onOpenTab("guests")} style={{ fontWeight: "600" }}>
                See all guests
              </Text>
            ) : null
          }
        >
          RSVPs
        </GroupHeading>
        {summary.guests === 0 ? (
          <Text variant="footnote" tone="tertiary">
            No guests yet. Replies show here.
          </Text>
        ) : (
          <View style={{ gap: spacing.md }}>
            <View style={{ gap: 2 }}>
              <Text variant="title">{summary.attending === 1 ? "1 person coming" : `${summary.attending} people coming`}</Text>
              <Text variant="footnote" tone="tertiary">
                {[
                  capacity ? (spotsLeft === 0 ? "Full" : `${spotsLeft} of ${capacity} spots left`) : null,
                  event.rsvp_by ? `Reply by ${shortDate(event.rsvp_by)}` : null,
                ]
                  .filter(Boolean)
                  .join(" · ") || `${summary.invited} of ${summary.guests} invited`}
              </Text>
            </View>
            <RsvpBar summary={summary} />
            <View style={styles.pills}>
              <Pill tone="success" label={`${summary.yes} going`} />
              <Pill tone="accent" label={`${summary.maybe} maybe`} />
              <Pill tone="neutral" label={`${summary.no} can't go`} />
              <Pill tone="tint" label={`${summary.pending} no reply`} />
              {summary.waitlist > 0 ? <Pill tone="accent" label={`${summary.waitlist} waiting`} /> : null}
            </View>
          </View>
        )}
      </Card>

      {replies.length > 0 ? (
        <Card style={{ padding: 0, gap: 0 }}>
          <GroupHeading style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xs }}>
            Latest replies
          </GroupHeading>
          {replies.map((guest, index) => (
            <View
              key={guest.id}
              style={[
                styles.reply,
                index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: theme.border },
              ]}
            >
              <View style={{ flex: 1, gap: 4 }}>
                <View style={styles.pills}>
                  <Text variant="subhead" style={{ fontWeight: "600" }}>
                    {guest.name}
                  </Text>
                  <Pill
                    tone={STATUS_TONE[guest.rsvp_status]}
                    label={`${RSVP_LABELS[guest.rsvp_status]}${guest.rsvp_status !== "no" && guest.party_size > 1 ? ` · ${guest.party_size}` : ""}`}
                  />
                </View>
                {guest.rsvp_note ? (
                  <Text variant="footnote" tone="secondary" numberOfLines={2}>
                    {guest.rsvp_note}
                  </Text>
                ) : null}
              </View>
              <Text variant="footnote" tone="tertiary">
                {replyDay(guest.responded_at as string, event.time_zone)}
              </Text>
            </View>
          ))}
        </Card>
      ) : null}
    </View>
  );

  const aside = (
    <View style={{ gap: spacing.lg }}>
      <Card style={{ padding: 0, gap: 0, overflow: "hidden" }}>
        {event.image_url ? (
          <Image
            source={{ uri: event.image_url }}
            style={{ width: "100%", aspectRatio: 4 / 5 }}
            contentFit="contain"
            accessibilityLabel={`${event.title} invitation`}
          />
        ) : (
          // The invitation's band in small, for an event without a picture.
          <BandCard
            fill={colors.fill}
            ink={colors.ink}
            patternId={eventPattern(event.header_pattern).id}
            shape="square"
            frame={design.frame}
            style={styles.miniBand}
          >
            <Text variant="caption" style={[styles.eyebrow, { color: colors.ink }]}>
              {data.typeLabel}
            </Text>
            <Text variant="title" style={{ textAlign: "center" }}>
              {event.title}
            </Text>
          </BandCard>
        )}
        <View style={{ flexDirection: "row", gap: spacing.sm, padding: spacing.md }}>
          {viewOnly ? null : (
            <View style={{ flex: 1 }}>
              <Button title="Change design" icon="paintbrush" size="small" variant="secondary" onPress={() => onEdit("invitation")} />
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Button title="Preview" icon="external" size="small" variant="secondary" onPress={onPreview} />
          </View>
        </View>
      </Card>

      <Card>
        <View style={{ gap: spacing.sm }}>
          <DetailLine icon="calendar">
            {event.event_date ? `${formatEventDate(event.event_date)}${data.time ? ` · ${data.time}` : ""}` : "No date yet"}
          </DetailLine>
          {event.location_name || event.location_address ? (
            <DetailLine icon="location">
              {[event.location_name, event.location_address].filter(Boolean).join("\n")}
            </DetailLine>
          ) : null}
          {event.video_url ? <DetailLine icon="video">{`Join on ${videoHost(event.video_url)}`}</DetailLine> : null}
        </View>
        {/* Two things a phone can do with the date and the address. */}
        {event.event_date || directions ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {event.event_date ? (
              <Button
                title="Add to my calendar"
                icon="calendar"
                size="small"
                variant="secondary"
                onPress={() => Linking.openURL(`${publicUrl}/calendar`)}
              />
            ) : null}
            {directions ? (
              <Button title="Directions" icon="location" size="small" variant="secondary" onPress={() => Linking.openURL(directions)} />
            ) : null}
          </View>
        ) : null}
        <View style={{ gap: 2, borderTopWidth: StyleSheet.hairlineWidth, borderColor: theme.border, paddingTop: spacing.md }}>
          <Text variant="footnote" tone="tertiary">
            {joinModeText(joinMode(event))}
          </Text>
          {event.hide_address ? (
            <Text variant="footnote" tone="tertiary">
              Only guests see the address and video link.
            </Text>
          ) : null}
          {event.show_guest_list ? (
            <Text variant="footnote" tone="tertiary">
              Guests see who&apos;s coming.
            </Text>
          ) : null}
          {event.close_at_rsvp_by && event.rsvp_by ? (
            <Text variant="footnote" tone="tertiary">
              RSVPs close after {formatEventDate(event.rsvp_by)}.
            </Text>
          ) : null}
        </View>
      </Card>

      {!viewOnly && (!hasGiftsTab || signupStarter) ? (
        <View style={{ gap: spacing.sm, alignItems: "flex-start" }}>
          {!hasGiftsTab ? (
            <Button title="Add a gift list or note" icon="gift" size="small" variant="ghost" onPress={() => onEdit("gifts")} />
          ) : null}
          {signupStarter}
        </View>
      ) : null}
    </View>
  );

  if (!wide) {
    return (
      <View style={{ gap: spacing.lg }}>
        {main}
        {aside}
      </View>
    );
  }
  return (
    <View style={{ flexDirection: "row", gap: spacing.xl, alignItems: "flex-start" }}>
      <View style={{ flex: 1, minWidth: 0 }}>{main}</View>
      <View style={{ width: 320 }}>{aside}</View>
    </View>
  );
}

function DetailLine({ icon, children }: { icon: "calendar" | "location" | "video"; children: string }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: spacing.sm }}>
      <Icon name={icon} size={15} color={theme.textTertiary} />
      <Text variant="subhead" tone="secondary" style={{ flex: 1 }}>
        {children}
      </Text>
    </View>
  );
}

/** Guests by their answer, as one bar, in the website's order. */
function RsvpBar({ summary }: { summary: ReturnType<typeof summarizeRsvps> }) {
  const theme = useTheme();
  const parts = [
    { value: summary.yes, color: theme.success },
    { value: summary.waitlist, color: theme.accentSoft },
    { value: summary.maybe, color: theme.accent },
    { value: summary.no, color: theme.textTertiary },
    { value: summary.pending, color: theme.tintSoft },
  ].filter((part) => part.value > 0);
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={styles.bar}>
      {parts.map((part, index) => (
        <View key={index} style={{ flexGrow: part.value, flexBasis: 0, backgroundColor: part.color }} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 52, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  todoDot: { width: 8, height: 8, borderRadius: 4 },
  reply: { flexDirection: "row", gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  pills: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  bar: { flexDirection: "row", height: 10, gap: 2, borderRadius: 5, overflow: "hidden" },
  miniBand: { minHeight: 176, alignItems: "center", justifyContent: "center", gap: 4, paddingHorizontal: spacing.lg, paddingVertical: spacing.xl },
  eyebrow: { fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.6 },
});
