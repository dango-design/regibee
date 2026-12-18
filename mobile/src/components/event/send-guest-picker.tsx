// Who an email goes to, in the composer (src/app/event-send.tsx): every guest
// with what they've been sent so far, filters like the guest list's, and a
// box for each. The website's SendGuestPicker
// (src/components/send-guest-picker.tsx), in its words, with the same rules
// (@shared/send-picks).

import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";

import { sendKindLabel, type EventSendSummary, type SendKind } from "@shared/event-sends";
import { RSVP_LABELS, type EventGuest } from "@shared/events";
import { matchesSearch } from "@shared/guest-table";
import { ALL_TAGS, guestsWithTag, liveTagFilter, tagFilterOptions, type GuestTag, type TagFilter } from "@shared/guest-tags";
import { familiesTogether } from "@shared/households";
import {
  PICK_FILTERS,
  cantSend,
  otherEmails,
  pickFiltered,
  sentColumns,
  sentSoFar,
  startFilter,
  type PickFilter,
  type SentSoFar,
} from "@shared/send-picks";

import { ChoiceSheet } from "@/components/choice-sheet";
import { SelectBox } from "@/components/event/guest-tags";
import { Icon } from "@/components/icon";
import { Button, Chip, Divider, Field, haptic, Text } from "@/components/ui";
import { formatDay } from "@/lib/event-sends-data";
import { radius, spacing, useTheme } from "@/lib/theme";

/** A list this long gets a search box, as on the website. */
const SEARCH_FROM = 8;

/** Rows shown before "Show all", so the rest of the email isn't a long scroll away. */
const ROWS_FIRST = 8;

/** "Feb 3 · May have opened ×2", or "In person" for one with no date. */
function sentText(sent: SentSoFar): string {
  return [sent.at && formatDay(sent.at), `${sent.label}${sent.times > 1 ? ` ×${sent.times}` : ""}`].filter(Boolean).join(" · ");
}

export function SendGuestPicker({
  kind,
  guests,
  sends,
  messages,
  tags,
  chosen,
  onChange,
  title,
  notes,
}: {
  kind: SendKind;
  /** Every guest on the event. */
  guests: EventGuest[];
  sends: EventSendSummary[];
  /** The host's messages and change notices, to count the other emails each guest got. */
  messages: { guest_ids?: string[] | null }[];
  tags: GuestTag[];
  chosen: ReadonlySet<string>;
  onChange: (next: Set<string>) => void;
  /** The heading: "To 3 guests". */
  title: ReactNode;
  /** Why some of the guests picked won't get it. */
  notes: string[];
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(true);
  const [filter, setFilter] = useState<PickFilter>(() => startFilter(kind, guests, chosen, sends));
  // Who "Selected" held when it was opened, so unticking someone there doesn't make their row vanish.
  const [held, setHeld] = useState<ReadonlySet<string>>(chosen);
  const [chosenTag, setTag] = useState<TagFilter>(ALL_TAGS);
  const [choosingTag, setChoosingTag] = useState(false);
  const [search, setSearch] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [now] = useState(() => Date.now());

  const tag = liveTagFilter(tags, chosenTag);
  const tagged = guestsWithTag(guests, tag);
  const filtered = (id: PickFilter, picked: ReadonlySet<string>) => pickFiltered(id, kind, tagged, { picked, sends, everyone: guests });
  const otherKinds = sentColumns(kind, guests, sends).filter((id) => id !== kind);
  const shown = familiesTogether(filtered(filter, new Set([...held, ...chosen])).filter((g) => matchesSearch(g, search)));
  const problems = new Map(shown.map((g) => [g.id, cantSend(kind, g, now, guests)]));
  const sendable = shown.filter((g) => !problems.get(g.id));
  const allTicked = sendable.length > 0 && sendable.every((g) => chosen.has(g.id));
  const rows = showAll ? shown : shown.slice(0, ROWS_FIRST);

  function pick(ids: string[], on: boolean) {
    haptic();
    const next = new Set(chosen);
    for (const id of ids) {
      if (on) next.add(id);
      else next.delete(id);
    }
    onChange(next);
  }

  return (
    <View style={{ borderWidth: 1, borderColor: theme.border, borderRadius: radius.md, backgroundColor: theme.surface, padding: spacing.md, gap: spacing.sm }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => {
          haptic();
          setOpen(!open);
        }}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 32, opacity: pressed ? 0.6 : 1 })}
      >
        <View style={{ flex: 1 }}>{title}</View>
        <Icon name={open ? "chevronUp" : "chevronDown"} size={14} color={theme.textTertiary} weight="semibold" />
      </Pressable>

      {open ? (
        <>
          <View accessibilityLabel="Show guests" style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {PICK_FILTERS.map(({ id, label }) => {
              const count = filtered(id, chosen).length;
              // An answer nobody gave, and "Selected" with nobody in it, take room for nothing.
              if (count === 0 && filter !== id && (id !== "not_sent" || kind === "message") && id !== "all") return null;
              return (
                <Chip
                  key={id}
                  label={`${label} (${count})`}
                  selected={filter === id}
                  onPress={() => {
                    setFilter(id);
                    setHeld(chosen);
                  }}
                />
              );
            })}
          </View>
          {guests.length >= SEARCH_FROM ? (
            <Field
              value={search}
              onChangeText={setSearch}
              placeholder="Search guests"
              accessibilityLabel="Search guests"
              returnKeyType="search"
              autoCorrect={false}
              autoCapitalize="none"
              leading={<Icon name="search" size={16} color={theme.textTertiary} />}
            />
          ) : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {sendable.length > 0 ? (
              <Button
                title={allTicked ? "Clear all" : `Select all ${sendable.length}`}
                size="small"
                variant="secondary"
                onPress={() => pick(sendable.map((g) => g.id), !allTicked)}
              />
            ) : null}
            {tags.length > 0 ? (
              <Button
                title={tagFilterOptions(tags, guests).find((o) => o.value === tag)?.label ?? "All tags"}
                icon="tag"
                size="small"
                variant={tag === ALL_TAGS ? "secondary" : "primary"}
                accessibilityLabel="Tag"
                onPress={() => setChoosingTag(true)}
              />
            ) : null}
          </View>

          {shown.length === 0 ? (
            <Text variant="footnote" tone="tertiary">
              {search.trim() || tag !== ALL_TAGS
                ? "No guests match."
                : filter === "not_sent"
                  ? "Nobody is waiting for this one."
                  : "No guests here."}
            </Text>
          ) : null}
          {rows.map((guest) => {
            const problem = problems.get(guest.id) ?? null;
            const on = chosen.has(guest.id) && !problem;
            // A message is about something new each time, so whether someone had one before says nothing.
            const sent = kind === "message" ? null : sentSoFar(kind, guest, sends, guests);
            const others = otherEmails(guest.id, messages);
            const about = [RSVP_LABELS[guest.rsvp_status], problem, others > 0 && `${others} other ${others === 1 ? "email" : "emails"}`]
              .filter(Boolean)
              .join(" · ");
            const history = otherKinds.flatMap((id) => {
              const had = sentSoFar(id, guest, sends, guests);
              return had ? [`${sendKindLabel(id)}: ${sentText(had)}`] : [];
            });
            const status = sent ? sentText(sent) : kind === "message" ? null : "Not sent";
            return (
              <View key={guest.id} style={{ gap: spacing.sm }}>
                <Divider />
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on, disabled: problem !== null }}
                  accessibilityLabel={[guest.name, about, ...(status ? [`${sendKindLabel(kind)}: ${status}`] : []), ...history].join(", ")}
                  disabled={problem !== null}
                  onPress={() => pick([guest.id], !on)}
                  style={({ pressed }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: spacing.sm,
                    minHeight: 44,
                    opacity: problem ? 0.6 : pressed ? 0.6 : 1,
                  })}
                >
                  <View style={{ marginTop: -8 }}>
                    <SelectBox selected={on} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text variant="callout" numberOfLines={1}>
                      {guest.name}
                    </Text>
                    <Text variant="footnote" tone="tertiary">
                      {about}
                    </Text>
                    {history.map((line) => (
                      <Text key={line} variant="footnote" tone="tertiary">
                        {line}
                      </Text>
                    ))}
                  </View>
                  {status ? (
                    <Text
                      variant="footnote"
                      tone={sent?.cell === "bounced" ? "danger" : sent ? "secondary" : "tertiary"}
                      style={{ maxWidth: "40%", textAlign: "right", fontWeight: sent ? "600" : "400" }}
                    >
                      {status}
                    </Text>
                  ) : null}
                </Pressable>
              </View>
            );
          })}
          {rows.length < shown.length ? (
            <Button title={`Show all ${shown.length}`} size="small" variant="ghost" onPress={() => setShowAll(true)} />
          ) : null}
        </>
      ) : null}

      {notes.map((line) => (
        <Text key={line} variant="footnote" tone="tertiary">
          {line}
        </Text>
      ))}

      <ChoiceSheet
        visible={choosingTag}
        onClose={() => setChoosingTag(false)}
        title="Tag"
        choices={tagFilterOptions(tags, guests).map((o) => ({
          key: o.value,
          label: o.label,
          selected: o.value === tag,
          onPress: () => setTag(o.value),
        }))}
      />
    </View>
  );
}
