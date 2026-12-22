// The Overview tab of an event's screen for its hosts: what needs the host,
// the RSVP numbers, the latest replies, and the invitation with its details.
// The website's EventOverview (src/components/event-overview.tsx), in its
// words. Each to-do opens the tab where the host does it (@shared/host-todos).

import * as Clipboard from "expo-clipboard";
import type { ReactNode } from "react";
import { Linking, Platform, Pressable, StyleSheet, View } from "react-native";

import { addressViewers, addressViewersText, joinMode, joinModeText, spotsLeft as spotsLeftFor, videoHost } from "@shared/event-rsvp-rules";
import type { EventTab } from "@shared/event-tabs";
import { dateIn } from "@shared/event-updates";
import { appleMapsUrl, formatEventDate, googleCalendarUrl, mapsUrl, RSVP_LABELS, summarizeRsvps } from "@shared/events";
import type { EventPageData } from "@shared/events-page-types";
import { hostPlanning, hostTodosFor, latestReplies } from "@shared/host-todos";
import { setByHost, setByText, type ChangedGuest } from "@shared/rsvp-changes";
import { pageRole } from "@shared/event-host-roles";
import { guestPageNoun } from "@shared/occasions";
import { emailName } from "@shared/shown-hosts";

import { Icon } from "@/components/icon";
import { STATUS_TONE } from "@/components/event/activity-list";
import type { PlanSection } from "@/components/event/planning/plan-context";
import { InvitationPreview } from "@/components/invitation/invitation-preview";
import { showToast } from "@/components/toast";
import { Button, Card, GroupHeading, haptic, IconButton, Pill, Text } from "@/components/ui";
import type { EventFormPart } from "@/lib/event-form-parts";
import { spacing, useTheme } from "@/lib/theme";

function shortDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

/** "Changed by you · " before the day, for an answer a host set (@shared/rsvp-changes). */
function setBy(guest: ChangedGuest): string {
  const change = setByHost(guest);
  return change ? `${setByText(change)} · ` : "";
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
  viewOnly,
  wide,
  hasGiftsTab,
  needsGifts,
  publicUrl,
  onOpenTab,
  onOpenActivity,
  onEdit,
  onPreview,
  signupStarter,
  readyPlan,
}: {
  data: EventPageData;
  /** A co-host who can't edit the event: nothing that leads to a change of it. */
  viewOnly: boolean;
  /** Room for the invitation in a column beside the rest. */
  wide: boolean;
  /** The event has a Gifts tab. Without one, the Overview offers to add gifts. */
  hasGiftsTab: boolean;
  /** The occasion usually has gifts and none were added. */
  needsGifts: boolean;
  publicUrl: string;
  /** `planPart` is the part of the Planning tab to open. */
  onOpenTab: (tab: EventTab, planPart?: PlanSection) => void;
  /** What guests did, newest first, on its own screen. */
  onOpenActivity: () => void;
  onEdit: (part: EventFormPart) => void;
  onPreview: () => void;
  /** "Add a sign-up sheet", for an event without one. */
  signupStarter?: ReactNode;
  /** The card for a ready-made plan, for an event that has one and hasn't started a plan. */
  readyPlan?: ReactNode;
}) {
  const theme = useTheme();
  const { event, guests } = data;
  const fromName = emailName(event);
  const requests = data.requests ?? [];
  const summary = summarizeRsvps(guests);
  const todos = hostTodosFor(pageRole(data), {
    event,
    guests,
    requests,
    needsGifts,
    drawStale: Boolean(data.exchangeStatus?.stale),
    planning: hostPlanning(data),
  });
  const replies = latestReplies(guests);
  const capacity = event.capacity ?? null;
  const spotsLeft = spotsLeftFor(event.capacity, guests);
  // The place in the phone's maps app: Apple Maps on iPhone, and whichever
  // app handles Google Maps links on Android.
  const directions = Platform.OS === "ios" ? appleMapsUrl(event) : mapsUrl(event);
  // Safari adds the calendar file to iPhone's Calendar. On Android a link to
  // it opens this app, so the button opens Google Calendar, as the invitation's does.
  const calendarLink = !event.event_date
    ? null
    : Platform.OS === "ios"
      ? `${publicUrl}/calendar`
      : googleCalendarUrl(event, publicUrl);
  const noun = guestPageNoun(event.event_type);
  const when = event.event_date ? `${formatEventDate(event.event_date)}${data.time ? ` · ${data.time}` : ""}` : null;
  const addressText = addressViewersText(addressViewers(event));
  const where = [event.location_name, event.location_address].filter(Boolean).join("\n");
  const edit = (part: EventFormPart, label: string) => (viewOnly ? undefined : { label, onPress: () => onEdit(part) });
  const goToGuests = () => {
    haptic();
    onOpenTab("guests");
  };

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
                onOpenTab(todo.tab, todo.planPart);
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

      {/* With no guests there are no replies to read yet, so the plan comes first. */}
      {summary.guests === 0 ? readyPlan : null}

      <Card
        onPress={summary.guests > 0 ? goToGuests : undefined}
        accessibilityRole="button"
        accessibilityHint="Opens the guest list"
      >
        <GroupHeading trailing={summary.guests > 0 ? <SeeAll>See all guests</SeeAll> : null}>
          RSVPs
        </GroupHeading>
        {summary.guests === 0 ? (
          <Text variant="footnote" tone="tertiary">
            No guests yet. Replies show here.
          </Text>
        ) : (
          <View style={{ gap: spacing.md }}>
            <View style={{ gap: 2 }}>
              <Text variant="title">{summary.attending === 1 ? "1 person going" : `${summary.attending} people going`}</Text>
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
              <Pill tone="success" label={`${summary.attending} going`} />
              <Pill tone="accent" label={`${summary.maybe} maybe`} />
              <Pill tone="neutral" label={`${summary.no} can't go`} />
              <Pill tone="tint" label={`${summary.pending} no reply`} />
              {summary.waitlist > 0 ? <Pill tone="accent" label={`${summary.waitlist} waiting`} /> : null}
            </View>
          </View>
        )}
      </Card>

      {summary.guests > 0 ? readyPlan : null}

      {replies.length > 0 ? (
        <Card
          style={{ padding: 0, gap: 0 }}
          onPress={() => {
            haptic();
            onOpenActivity();
          }}
          accessibilityRole="button"
          accessibilityHint="Opens everything guests did"
        >
          <GroupHeading
            style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xs }}
            trailing={<SeeAll>See all activity</SeeAll>}
          >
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
                {/* Not the guest's own reply. */}
                {setBy(guest)}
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
        {/* The top of what guests open: the scene, the name, when and where. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Open the ${noun}`}
          onPress={onPreview}
          style={({ pressed }) => [styles.invitation, pressed && { opacity: 0.9 }]}
        >
          <InvitationPreview
            event={
              // A meal train's address waits until a guest signs up.
              data.mealTrain ? { ...event, location_name: null, location_address: null, location_place_id: null, video_url: null } : event
            }
            registries={data.registries}
            exchange={data.exchange}
            rsvp={{
              openRsvp: event.open_rsvp,
              askToJoin: joinMode(event) === "ask",
              maxPartySize: event.max_party_size,
              askKids: event.ask_kids,
              questions: data.questions,
              mealTrain: data.mealTrain,
            }}
            // Both would be made-up people beside the event's real numbers.
            showGuestList={false}
            allowComments={false}
            today={dateIn(event.time_zone)}
          />
        </Pressable>
        <View style={{ flexDirection: "row", gap: spacing.sm, padding: spacing.md }}>
          {viewOnly ? (
            <View style={{ flex: 1 }}>
              <Button title="Preview" icon="external" size="small" variant="secondary" onPress={onPreview} />
            </View>
          ) : (
            <>
              <View style={{ flex: 1 }}>
                <Button title="Edit design" icon="paintbrush" size="small" variant="secondary" onPress={() => onEdit("invitation")} />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  title={event.message ? "Edit message" : "Add a message"}
                  icon="chat"
                  size="small"
                  variant="secondary"
                  onPress={() => onEdit("message")}
                />
              </View>
            </>
          )}
        </View>
      </Card>

      <Card>
        <View style={{ gap: spacing.sm }}>
          <DetailLine icon="party" edit={edit("name", "Edit name and occasion")} detail={data.typeLabel}>
            {event.title}
          </DetailLine>
          <DetailLine icon="calendar" copy={when ? { text: when, label: "Copy date" } : undefined} edit={edit("when", when ? "Edit date" : "Add a date")}>
            {when ?? "No date yet"}
          </DetailLine>
          {where || !viewOnly ? (
            <DetailLine
              icon="location"
              copy={where ? { text: where, label: "Copy place" } : undefined}
              edit={edit("where", where ? "Edit place" : data.mealTrain || event.video_url ? "Add a place" : "Add a place or video link")}
            >
              {where || "No place yet"}
            </DetailLine>
          ) : null}
          {/* Most events never have one, so there's no row until it's added, in the place's part of the form. */}
          {!data.mealTrain && event.video_url ? (
            <DetailLine
              icon="video"
              copy={{ text: event.video_url, label: "Copy video link" }}
              edit={edit("video", "Edit video link")}
            >
              {`Join on ${videoHost(event.video_url)}`}
            </DetailLine>
          ) : null}
          {event.hosted_by || !viewOnly ? (
            <DetailLine
              icon="people"
              edit={edit("hosts", "Edit hosted by")}
              // Shortened or picked, the name on emails says so: guests see it in their inbox.
              detail={fromName && fromName !== event.hosted_by ? `Emails come from ${fromName}` : undefined}
            >
              {event.hosted_by ? `Hosted by ${event.hosted_by}` : 'No "Hosted by" line'}
            </DetailLine>
          ) : null}
        </View>
        {/* Two things a phone can do with the date and the address. */}
        {calendarLink || directions ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {calendarLink ? (
              <Button
                title="Add to my calendar"
                icon="calendar"
                size="small"
                variant="secondary"
                onPress={() => Linking.openURL(calendarLink)}
              />
            ) : null}
            {directions ? (
              <Button title="Directions" icon="location" size="small" variant="secondary" onPress={() => Linking.openURL(directions)} />
            ) : null}
          </View>
        ) : null}
        <View style={[styles.settings, { borderColor: theme.border }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="footnote" tone="tertiary">
              {joinModeText(joinMode(event))}
            </Text>
            {addressText ? (
              <Text variant="footnote" tone="tertiary">
                {addressText}
              </Text>
            ) : null}
            {event.show_guest_list ? (
              <Text variant="footnote" tone="tertiary">
                Guests see the guest list.
              </Text>
            ) : null}
            {event.close_at_rsvp_by && event.rsvp_by ? (
              <Text variant="footnote" tone="tertiary">
                RSVPs close after {formatEventDate(event.rsvp_by)}.
              </Text>
            ) : null}
          </View>
        </View>
        <Text
          variant="footnote"
          tone="tint"
          accessibilityRole="link"
          onPress={() => {
            haptic();
            onOpenTab("settings");
          }}
          style={{ fontWeight: "600" }}
        >
          {viewOnly ? "See settings" : "Change settings"}
        </Text>
      </Card>

      {!viewOnly && (!hasGiftsTab || signupStarter) ? (
        <View style={{ gap: spacing.sm, alignItems: "flex-start" }}>
          {!viewOnly && !hasGiftsTab ? (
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

/** What a tap on the card opens. The whole card is the button. */
function SeeAll({ children }: { children: string }) {
  return (
    <Text variant="subhead" tone="tint" style={{ fontWeight: "600" }}>
      {children}
    </Text>
  );
}

/** A detail of the event, with buttons to copy it and to change it. A phone has no hover, so they always show. */
function DetailLine({
  icon,
  copy,
  edit,
  detail,
  children,
}: {
  icon: "party" | "calendar" | "location" | "video" | "people";
  /** A second, quieter line. */
  detail?: string;
  copy?: { text: string; label: string };
  edit?: { label: string; onPress: () => void };
  children: string;
}) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: spacing.sm }}>
      <View style={{ paddingTop: 3 }}>
        <Icon name={icon} size={15} color={theme.textTertiary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="subhead" tone="secondary">
          {children}
        </Text>
        {detail ? (
          <Text variant="footnote" tone="tertiary">
            {detail}
          </Text>
        ) : null}
      </View>
      {copy ? (
        <IconButton
          icon="copy"
          size={16}
          color={theme.textTertiary}
          accessibilityLabel={copy.label}
          onPress={async () => {
            await Clipboard.setStringAsync(copy.text);
            showToast("Copied");
          }}
        />
      ) : null}
      {edit ? <IconButton icon="edit" size={16} color={theme.textTertiary} accessibilityLabel={edit.label} onPress={edit.onPress} /> : null}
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
  // The top of the invitation, enough for the details under the name.
  invitation: { height: 560, overflow: "hidden" },
  settings: { flexDirection: "row", gap: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.md },
});
