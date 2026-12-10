// The Settings tab of an event's screen for its hosts: every setting as a row
// with its value, grouped like the event form. A row opens the form at its
// part (@shared/edit-event-sections). A co-host who can only view sees the
// values, with nothing to tap. The hosts' card goes under them.
//
// The website's EventSettingsPanel (src/components/event-settings-panel.tsx)
// lists the same rows in the same words. Change both together.

import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import type { EditEventSection } from "@shared/edit-event-sections";
import { commentsSummary, guestListSummary } from "@shared/event-guest-list";
import { joinMode, videoHost, type JoinMode } from "@shared/event-rsvp-rules";
import { exchangeKind, formatEventDate } from "@shared/events";
import type { EventPageData } from "@shared/events-page-types";
import { partyLimitText } from "@shared/party-limits";

import { Icon } from "@/components/icon";
import { GroupHeading, haptic, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

const JOIN_MODE_LABELS: Record<JoinMode, string> = {
  open: "Anyone with the link",
  ask: "Ask to join",
  invited: "Invited guests only",
};

interface Row {
  label: string;
  value: string;
  section: EditEventSection;
}

function shortDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

function onOff(value: boolean | null | undefined): string {
  return value ? "On" : "Off";
}

export function SettingsPanel({
  data,
  viewOnly,
  wide,
  onEdit,
  hosts,
}: {
  data: EventPageData;
  viewOnly: boolean;
  /** Room for the hosts' card in a column beside the rows. */
  wide: boolean;
  onEdit: (section: EditEventSection) => void;
  /** The hosts' card. */
  hosts: ReactNode;
}) {
  const { event, time, mealTrain, exchange } = data;
  const questionCount = data.questions.length;
  const registryCount = data.registries.length;

  const groups: { title: string; rows: Row[] }[] = [
    {
      title: "Details",
      rows: [
        { label: "Occasion", value: data.typeLabel, section: "details" },
        { label: "Name", value: event.title, section: "details" },
        { label: "Hosted by", value: event.hosted_by || "Not set", section: "details" },
      ],
    },
    {
      title: "Invitation",
      rows: [
        { label: "Design", value: event.image_url ? "Your picture" : "Color and pattern", section: "invitation" },
        { label: "Message to guests", value: event.message ? "Added" : "None", section: "message" },
      ],
    },
    {
      title: "When and where",
      rows: [
        {
          label: "Date",
          value: event.event_date ? `${formatEventDate(event.event_date)}${time ? ` · ${time}` : ""}` : "Not set",
          section: "when",
        },
        mealTrain
          ? { label: "Drop-off address", value: event.location_address || "Not set", section: "where" }
          : { label: "Place", value: event.location_name || event.location_address || "Not set", section: "where" },
        ...(mealTrain
          ? []
          : [
              { label: "Video link", value: event.video_url ? videoHost(event.video_url) : "None", section: "where" as const },
              {
                label: "Address shows to",
                value: event.hide_address ? "Guests only" : "Anyone with the link",
                section: "where" as const,
              },
            ]),
      ],
    },
    {
      title: "RSVPs",
      rows: [
        { label: "Who can RSVP", value: JOIN_MODE_LABELS[joinMode(event)], section: "rsvps" },
        { label: "People per RSVP", value: partyLimitText(event.max_party_size), section: "rsvps" },
        { label: "Guest limit", value: event.capacity ? String(event.capacity) : "No limit", section: "rsvps" },
        {
          label: "Reply by",
          value: event.rsvp_by ? `${shortDate(event.rsvp_by)}${event.close_at_rsvp_by ? ", then closed" : ""}` : "Not set",
          section: "rsvps",
        },
        {
          label: "Questions",
          value: questionCount === 0 ? "None" : questionCount === 1 ? "1 question" : `${questionCount} questions`,
          section: "rsvps",
        },
        { label: "Guests see the guest list", value: guestListSummary(event), section: "rsvps" },
        { label: "Comments", value: commentsSummary(event), section: "rsvps" },
        { label: "Email me each RSVP", value: onOff(event.email_host_on_rsvp), section: "rsvps" },
        { label: "Reminder the day before", value: onOff(event.remind_day_before ?? true), section: "rsvps" },
      ],
    },
    {
      title: "Gifts",
      rows: [
        {
          label: "Gift lists",
          value: registryCount === 0 ? "None" : registryCount === 1 ? "1 list" : `${registryCount} lists`,
          section: "gifts",
        },
        { label: "Gift note", value: event.gift_note ? "Added" : "None", section: "gifts" },
        {
          label: "Gift exchange",
          value: !exchange ? "None" : exchangeKind(exchange) === "everyone" ? "Everyone gives everyone" : "Name draw",
          section: "exchange",
        },
      ],
    },
  ];

  const rows = (
    <View style={{ gap: spacing.xl }}>
      {groups.map((group) => (
        <SettingsGroup key={group.title} title={group.title} rows={group.rows} viewOnly={viewOnly} onEdit={onEdit} />
      ))}
    </View>
  );

  if (!wide) {
    return (
      <View style={{ gap: spacing.xl }}>
        {rows}
        {hosts}
      </View>
    );
  }
  return (
    <View style={{ flexDirection: "row", gap: spacing.xl, alignItems: "flex-start" }}>
      <View style={{ flex: 1, minWidth: 0 }}>{rows}</View>
      <View style={{ width: 320 }}>{hosts}</View>
    </View>
  );
}

function SettingsGroup({
  title,
  rows,
  viewOnly,
  onEdit,
}: {
  title: string;
  rows: Row[];
  viewOnly: boolean;
  onEdit: (section: EditEventSection) => void;
}) {
  const theme = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      {/* A group heading, as the app's other grouped rows have, not a small grey label. */}
      <GroupHeading style={{ marginLeft: 4 }}>{title}</GroupHeading>
      <View style={[styles.group, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        {rows.map((row, index) => {
          const divider = index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: theme.border };
          const text = (
            <>
              <Text variant="callout" style={{ flexShrink: 0, maxWidth: "55%" }}>
                {row.label}
              </Text>
              <Text variant="callout" tone="tertiary" numberOfLines={1} style={{ flex: 1, textAlign: "right" }}>
                {row.value}
              </Text>
            </>
          );
          if (viewOnly) {
            return (
              <View key={row.label} accessible accessibilityLabel={`${row.label}, ${row.value}`} style={[styles.row, divider]}>
                {text}
              </View>
            );
          }
          return (
            <Pressable
              key={row.label}
              accessibilityRole="button"
              accessibilityLabel={`${row.label}, ${row.value}`}
              accessibilityHint="Opens the event's settings"
              onPress={() => {
                haptic();
                onEdit(row.section);
              }}
              style={({ pressed }) => [styles.row, divider, { backgroundColor: pressed ? theme.surfaceAlt : "transparent" }]}
            >
              {text}
              <Icon name="chevronRight" size={14} color={theme.textTertiary} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 50, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
});
