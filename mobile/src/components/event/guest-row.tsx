// One guest on the host's guest list, in either of its views: Answers, with
// the same facts as the website's table (RSVP with how far the guest got,
// last sent, answers and RSVP message), and Emails, with how each email the host sent
// went for them. The website's GuestTable (src/components/guest-table.tsx)
// shows the same, with the rules in src/lib/guest-table.ts. A phone has no
// room for a column per email, so the Emails view lists each guest's emails
// under their name. Compact rows have the name and RSVP on one line, with the
// guest's emails under it in the Emails view. The rest is in their details.

import { Pressable, StyleSheet, View } from "react-native";

import type { EventPageData } from "@shared/events-page-types";
import { guestPartyLimitNote, RSVP_LABELS, exchangeKind, type EventGuest } from "@shared/events";
import { emailLabel } from "@shared/guest-emails";
import { MESSAGE_SOURCE_LABELS, messageOf } from "@shared/guest-messages";
import { STOPPED_LABEL } from "@shared/email-bounces";
import { SEEN_LABELS } from "@shared/guest-opens";
import { answerLabel, answerLines, storedAnswers } from "@shared/rsvp-questions";
import { formatPhone } from "@shared/text-invites";
import { sendKindLabel, type EventSendSummary, type SendKind } from "@shared/event-sends";
import { tagsOf } from "@shared/guest-tags";
import {
  SEND_CELL_LABELS,
  familySendCell,
  guestProgress,
  lastSent,
  type ProgressTone,
  type SendCell,
  type Sort,
  type SortKey,
} from "@shared/guest-table";

import { SelectBox, TagChip } from "@/components/event/guest-tags";
import { Icon } from "@/components/icon";
import { haptic, Pill, Text } from "@/components/ui";
import { initials } from "@/lib/format";
import { spacing, useTheme, type Theme } from "@/lib/theme";
import { openSite } from "@/lib/web";

function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export const STATUS_TONE = {
  yes: "success",
  maybe: "accent",
  no: "neutral",
  pending: "tint",
  waitlist: "accent",
  // Requests show in JoinRequests, not on the list.
  requested: "tint",
  declined: "neutral",
} as const;

// ── Sorting ──────────────────────────────────────────────────

/** The sort choices, in the website's column order, with what each direction reads as. */
export const SORT_CHOICES: { key: SortKey; label: string; asc: string; desc: string }[] = [
  { key: "name", label: "Name", asc: "A to Z", desc: "Z to A" },
  { key: "rsvp", label: "RSVP", asc: "Going first", desc: "Can't go first" },
  { key: "sent", label: "Last sent", asc: "Oldest first", desc: "Newest first" },
];

/** "Last sent, newest first", for the sort button's spoken label. */
export function sortText(sort: Sort | null): string {
  if (!sort) return "List order";
  const choice = SORT_CHOICES.find((c) => c.key === sort.key);
  return choice ? `${choice.label}, ${choice[sort.dir]}` : "List order";
}

// ── Dots ─────────────────────────────────────────────────────

// The further a guest got, the stronger the dot. A bounce stands out. The
// website's TONE_DOTS and CELL_DOTS.
function dotStyle(kind: ProgressTone | Exclude<SendCell, null>, theme: Theme) {
  switch (kind) {
    case "strong":
      return { backgroundColor: theme.tint };
    case "medium":
    case "opened":
      return { backgroundColor: theme.tint, opacity: 0.6 };
    case "light":
    case "delivered":
      return { backgroundColor: theme.tint, opacity: 0.3 };
    case "outline":
    case "sent":
      return { borderWidth: 1, borderColor: theme.textTertiary };
    case "error":
      return { backgroundColor: theme.danger };
    case "bounced":
      return { backgroundColor: theme.danger, borderRadius: 3 };
    case "skipped":
      return { borderWidth: 1, borderStyle: "dashed" as const, borderColor: theme.textTertiary };
    case "scheduled":
      return { borderWidth: 2, borderColor: theme.tint };
  }
}

function Dot({ kind }: { kind: ProgressTone | Exclude<SendCell, null> }) {
  const theme = useTheme();
  return <View style={[styles.dot, dotStyle(kind, theme)]} />;
}

function Fact({ label, children }: { label: string; children: string }) {
  return (
    <Text variant="footnote" tone="secondary">
      <Text variant="footnote" tone="tertiary" style={{ fontWeight: "600" }}>
        {label}
      </Text>{" "}
      {children}
    </Text>
  );
}

// ── The row ──────────────────────────────────────────────────

export function GuestRow({
  data,
  guest,
  view,
  compact = false,
  underFamily = false,
  sends,
  inFamily,
  familyLabel,
  onOpen,
  selecting = false,
  selected = false,
  onSelect,
}: {
  data: EventPageData;
  guest: EventGuest;
  view: "answers" | "emails";
  /** One short line per guest, to scroll a long list quickly. */
  compact?: boolean;
  /** Whether the row sits under its family's name. A compact row is set in, so the next guest on their own doesn't look like family. */
  underFamily?: boolean;
  /** The sends the Emails view lists (gridSends), oldest first. */
  sends: EventSendSummary[];
  /** Whether the guest is in a family of two or more on the event. */
  inFamily: boolean;
  /** Shown under the contact line when a sort separates a family's rows. */
  familyLabel?: string;
  /** Left out for a co-host who can only view: the row doesn't open. */
  onOpen?: () => void;
  selecting?: boolean;
  selected?: boolean;
  onSelect?: () => void;
}) {
  const theme = useTheme();
  const answers = view === "answers";
  const profile = guest.follow?.path;
  const details = guest.unnamed
    ? `Added by their family · ${onOpen ? "add their details" : "no details yet"}`
    : [emailLabel(guest), guest.phone ? formatPhone(guest.phone) : "", guestPartyLimitNote(guest.max_party_size, inFamily) ?? ""]
        .filter(Boolean)
        .join(" · ");

  // A compact row only has room for what went wrong, such as a bounce.
  const progress = compact && answers ? guestProgress(guest, SEEN_LABELS, STOPPED_LABEL, data.guests) : null;

  return (
    <Pressable
      accessibilityRole={selecting ? "checkbox" : onOpen ? "button" : undefined}
      accessibilityState={selecting ? { checked: selected } : undefined}
      accessibilityLabel={selecting ? `Select ${guest.name}` : onOpen ? `See ${guest.name}` : undefined}
      disabled={!selecting && !onOpen}
      // With nothing to open, the name may be a link of its own, which a screen reader must reach.
      accessible={selecting || Boolean(onOpen) || !guest.follow}
      onPress={() => {
        haptic();
        if (selecting) onSelect?.();
        else onOpen?.();
      }}
      style={({ pressed }) => [
        styles.row,
        compact && styles.compactRow,
        compact && underFamily && !selecting && styles.compactInFamily,
        { backgroundColor: pressed ? theme.surfaceAlt : selected ? theme.tintSoft : "transparent" },
      ]}
    >
      {selecting ? <SelectBox selected={selected} centered={compact} /> : null}
      {compact ? null : (
        <View
          style={[
            styles.avatar,
            guest.unnamed
              ? { borderWidth: 1, borderStyle: "dashed", borderColor: theme.border, backgroundColor: "transparent" }
              : { backgroundColor: theme.tintSoft },
          ]}
        >
          {guest.unnamed ? (
            <Text variant="footnote" tone="tertiary" style={{ fontWeight: "700" }}>
              ?
            </Text>
          ) : inFamily ? (
            <Icon name="people" size={18} color={theme.tint} />
          ) : (
            <Text variant="footnote" tone="tint" style={{ fontWeight: "700" }}>
              {initials(guest.name)}
            </Text>
          )}
        </View>
      )}
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: compact ? "nowrap" : "wrap" }}>
          {/* Someone a guest added without a name: "Maria's guest", until someone gives one. */}
          <Text
            variant="subhead"
            tone={guest.unnamed ? "tertiary" : undefined}
            style={{ fontWeight: "600", flexShrink: 1, fontStyle: guest.unnamed ? "italic" : "normal" }}
            numberOfLines={compact ? 1 : undefined}
            // A co-host who can only view has no details to open, so the name opens the profile.
            {...(profile && !onOpen && !selecting
              ? { accessibilityRole: "link" as const, onPress: () => openSite(profile) }
              : {})}
          >
            {guest.name}
          </Text>
          {guest.is_kid ? <Pill label="Child" /> : null}
          {/* What's left of the line goes to the family's name, or stays empty, so the RSVP sits at the end. */}
          {compact && familyLabel ? (
            <Text variant="footnote" tone="tertiary" numberOfLines={1} style={{ flex: 1 }}>
              {familyLabel}
            </Text>
          ) : compact ? (
            <View style={{ flex: 1 }} />
          ) : null}
          {progress?.tone === "error" ? (
            // The name gives way, so this and the RSVP stay whole.
            <Text variant="footnote" tone="danger" numberOfLines={1} style={{ fontWeight: "600", flexShrink: 0 }}>
              {progress.label}
            </Text>
          ) : null}
          {!answers || compact ? <Pill tone={STATUS_TONE[guest.rsvp_status]} label={RSVP_LABELS[guest.rsvp_status]} /> : null}
        </View>
        {details && !compact ? (
          <Text variant="footnote" tone="tertiary" numberOfLines={1}>
            {details}
          </Text>
        ) : null}
        {familyLabel && !compact ? (
          <Text variant="footnote" tone="secondary" numberOfLines={1}>
            {familyLabel}
          </Text>
        ) : null}
        {!answers ? (
          <EmailFacts guest={guest} everyone={data.guests} sends={sends} compact={compact} />
        ) : compact ? null : (
          <AnswerFacts data={data} guest={guest} />
        )}
      </View>
    </Pressable>
  );
}

/** The Answers view: RSVP and how far the guest got, last sent, then the answers and message. */
function AnswerFacts({ data, guest }: { data: EventPageData; guest: EventGuest }) {
  const theme = useTheme();
  const coming = guest.rsvp_status === "yes" || guest.rsvp_status === "maybe" || guest.rsvp_status === "waitlist";
  const sent = lastSent(guest);
  // Someone with no address, reached through family, says "Via Krystal" (src/lib/guest-table.ts).
  const progress = guestProgress(guest, SEEN_LABELS, STOPPED_LABEL, data.guests);
  const lines = coming ? answerLines(data.questions, storedAnswers(guest.answers)) : [];
  const signups = data.signupsByGuest?.[guest.id] ?? [];
  const guestTags = tagsOf(guest, data.tags ?? []);
  const everyoneGives = exchangeKind(data.exchange) === "everyone";
  const message = messageOf(guest);
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: spacing.md, rowGap: 4 }}>
        <Pill tone={STATUS_TONE[guest.rsvp_status]} label={RSVP_LABELS[guest.rsvp_status]} />
        {progress ? (
          <View
            style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            accessible={Boolean(progress.detail)}
            accessibilityLabel={progress.detail ? `${progress.label}. ${progress.detail}` : undefined}
          >
            <Dot kind={progress.tone} />
            <Text
              variant="footnote"
              tone={progress.tone === "error" ? "danger" : "secondary"}
              style={progress.tone === "error" ? { fontWeight: "600" } : undefined}
            >
              {progress.label}
            </Text>
          </View>
        ) : null}
        <Fact label="Last sent">{`${sent.label}${sent.at ? ` ${shortDate(sent.at)}` : ""}`}</Fact>
      </View>
      {lines.map((line) => (
        <Text key={line.label} variant="footnote" tone="secondary">
          <Text variant="footnote" style={{ fontWeight: "600" }}>
            {answerLabel(line.label)}
          </Text>{" "}
          {line.value}
        </Text>
      ))}
      {signups.length > 0 ? (
        <Text variant="footnote" tone="secondary">
          <Text variant="footnote" style={{ fontWeight: "600" }}>
            Signed up for:
          </Text>{" "}
          {signups.join(" · ")}
        </Text>
      ) : null}
      {(data.exchange && guest.in_exchange) || guestTags.length > 0 ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          {data.exchange && guest.in_exchange ? (
            <Pill
              label={
                everyoneGives
                  ? guest.wishlist_url
                    ? "Wishlist added"
                    : "No wishlist yet"
                  : `Gift exchange${guest.wishlist_url || guest.gift_ideas ? " · wishlist added" : ""}`
              }
            />
          ) : null}
          {guestTags.map((tag) => (
            <TagChip key={tag.id} name={tag.name} />
          ))}
        </View>
      ) : null}
      {message ? (
        // The message they left with their RSVP, or else their newest comment
        // (src/lib/guest-messages.ts), with a lock when only the hosts see it.
        <View style={styles.message} accessible accessibilityLabel={`${MESSAGE_SOURCE_LABELS[message.from]}: ${message.text}`}>
          <Icon name={message.from === "note" ? "lock" : "chat"} size={12} color={theme.textTertiary} />
          <Text variant="footnote" tone="secondary" style={styles.messageText}>
            “{message.text}”
          </Text>
        </View>
      ) : null}
    </>
  );
}

/** The Emails view: each email sent to the guest or waiting to go, oldest first, with how it went. */
function EmailFacts({
  guest,
  everyone,
  sends,
  compact,
}: {
  guest: EventGuest;
  everyone: EventGuest[];
  sends: EventSendSummary[];
  /** Puts the emails side by side, without their dates. */
  compact: boolean;
}) {
  const rows = sends.flatMap((send) => {
    // Someone with no address shows how the family member's email went.
    const { cell, via } = familySendCell(send, guest, everyone);
    return cell ? [{ send, cell, via }] : [];
  });
  if (rows.length === 0) {
    if (compact) return null;
    return (
      <Text variant="footnote" tone="tertiary">
        No emails yet
      </Text>
    );
  }
  return (
    <View style={compact ? styles.compactEmails : { gap: 4 }}>
      {rows.map(({ send, cell, via }) => {
        const label = send.automatic ? "Auto reminder" : sendKindLabel(send.kind as SendKind);
        const when =
          send.status === "sent" && send.sentAt ? shortDate(send.sentAt) : send.sendAt ? shortDate(send.sendAt) : null;
        return (
          <View key={send.id} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Dot kind={cell} />
            <Text variant="footnote" tone="secondary" style={compact ? { flexShrink: 1 } : { flex: 1 }}>
              <Text variant="footnote" style={{ fontWeight: "600" }}>
                {label}
              </Text>
              {when && !compact ? <Text variant="footnote" tone="tertiary">{` ${when}`}</Text> : null}
              {"  "}
              <Text
                variant="footnote"
                tone={cell === "bounced" ? "danger" : "secondary"}
                style={cell === "bounced" ? { fontWeight: "600" } : undefined}
              >
                {SEND_CELL_LABELS[cell]}
              </Text>
              {via ? <Text variant="footnote" tone="tertiary">{` ${via}`}</Text> : null}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: spacing.md, padding: spacing.md, alignItems: "flex-start" },
  compactRow: { minHeight: 44, paddingVertical: 6, alignItems: "center" },
  compactInFamily: { paddingLeft: spacing.md + 19 },
  compactEmails: { flexDirection: "row", flexWrap: "wrap", columnGap: spacing.md, rowGap: 2 },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  dot: { width: 10, height: 10, borderRadius: 5 },
  message: { flexDirection: "row", alignItems: "flex-start", gap: 4 },
  messageText: { flex: 1, fontStyle: "italic" },
});
