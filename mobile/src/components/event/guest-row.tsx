// One guest on the host's guest list, in either of its views: Answers, with
// the same facts as the website's table (RSVP, people, last sent and how the
// email went), and Emails, with how each email the host sent went for them.
// The website's GuestTable (src/components/guest-table.tsx) shows the same,
// with the rules in src/lib/guest-table.ts. A phone has no room for a column
// per email, so the Emails view lists each guest's emails under their name.

import { Pressable, StyleSheet, View } from "react-native";

import type { EventPageData } from "@shared/events-page-types";
import { guestPartyLimitNote, RSVP_LABELS, exchangeKind, type EventGuest } from "@shared/events";
import { goingMembers, isHousehold, membersLine, storedMembers } from "@shared/households";
import { hostMembers, moreEmailsLabel } from "@shared/family-emails";
import { emailLabel } from "@shared/guest-emails";
import { STOPPED_LABEL } from "@shared/email-bounces";
import { SEEN_LABELS } from "@shared/guest-opens";
import { answerLabel, answerLines, storedAnswers } from "@shared/rsvp-questions";
import { partyEmailCount, partyEmailsLine, partyLine, partyNames, storedParty } from "@shared/rsvp-party";
import { formatPhone } from "@shared/text-invites";
import { sendKindLabel, type EventSendSummary, type SendKind } from "@shared/event-sends";
import { tagsOf } from "@shared/guest-tags";
import {
  SEND_CELL_LABELS,
  guestProgress,
  lastSent,
  peopleText,
  sendCell,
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
  { key: "people", label: "People", asc: "Fewest first", desc: "Most first" },
  { key: "sent", label: "Last sent", asc: "Oldest first", desc: "Newest first" },
  { key: "email", label: "Email", asc: "Furthest first", desc: "Least far first" },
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
    case "done":
      return { backgroundColor: theme.success };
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
  sends,
  expanded,
  onToggle,
  onEdit,
  selecting = false,
  selected = false,
  onSelect,
}: {
  data: EventPageData;
  guest: EventGuest;
  view: "answers" | "emails";
  /** The sends the Emails view lists (gridSends), oldest first. */
  sends: EventSendSummary[];
  /** Whether a family's people are open under it. */
  expanded: boolean;
  onToggle: () => void;
  /** Left out for a co-host who can only view: the row doesn't open. */
  onEdit?: () => void;
  selecting?: boolean;
  selected?: boolean;
  onSelect?: () => void;
}) {
  const theme = useTheme();
  const members = storedMembers(guest.members);
  const family = isHousehold(members);
  const open = family && expanded;
  const coming = guest.rsvp_status === "yes" || guest.rsvp_status === "maybe";
  const party = storedParty(guest.party);
  const more = moreEmailsLabel(hostMembers(guest.members), partyEmailCount(party));
  const partyEmails = coming ? partyEmailsLine(party, family ? goingMembers(members).length : 1) : "";
  const answers = view === "answers";

  return (
    <Pressable
      accessibilityRole={selecting ? "checkbox" : onEdit ? "button" : undefined}
      accessibilityState={selecting ? { checked: selected } : undefined}
      accessibilityLabel={selecting ? `Select ${guest.name}` : onEdit ? `Edit ${guest.name}` : undefined}
      disabled={!selecting && !onEdit}
      onPress={() => {
        haptic();
        if (selecting) onSelect?.();
        else onEdit?.();
      }}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? theme.surfaceAlt : selected ? theme.tintSoft : "transparent" },
      ]}
    >
      {selecting ? <SelectBox selected={selected} /> : null}
      <View style={[styles.avatar, { backgroundColor: theme.tintSoft }]}>
        {family ? (
          <Icon name="people" size={18} color={theme.tint} />
        ) : (
          <Text variant="footnote" tone="tint" style={{ fontWeight: "700" }}>
            {initials(guest.name)}
          </Text>
        )}
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <Text variant="subhead" style={{ fontWeight: "600", flexShrink: 1 }}>
            {guest.name}
          </Text>
          {family ? (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              accessibilityLabel={`${open ? "Hide" : "Show"} ${guest.name}'s people`}
              hitSlop={10}
              onPress={() => {
                haptic();
                onToggle();
              }}
              style={({ pressed }) => [styles.toggle, { backgroundColor: theme.surfaceAlt, opacity: pressed ? 0.6 : 1 }]}
            >
              <Icon name={open ? "chevronUp" : "chevronDown"} size={11} color={theme.textSecondary} weight="semibold" />
              <Text variant="caption" tone="secondary" style={{ fontWeight: "600" }}>
                {members.length}
              </Text>
            </Pressable>
          ) : null}
          {!answers ? <Pill tone={STATUS_TONE[guest.rsvp_status]} label={RSVP_LABELS[guest.rsvp_status]} /> : null}
        </View>
        <Text variant="footnote" tone="tertiary" numberOfLines={1}>
          {emailLabel(guest)}
          {more ? ` ${more}` : ""}
          {guest.phone ? ` · ${formatPhone(guest.phone)}` : ""}
          {guestPartyLimitNote(guest.max_party_size) ? ` · ${guestPartyLimitNote(guest.max_party_size)}` : ""}
        </Text>
        {family && !open ? (
          <Text variant="footnote" tone="secondary">
            {membersLine(members, guest.rsvp_status)}
          </Text>
        ) : null}
        {!family && coming && partyLine(party) ? (
          <Text variant="footnote" tone="secondary">
            {partyLine(party)}
          </Text>
        ) : null}
        {partyEmails ? (
          <Text variant="footnote" tone="tertiary">
            {partyEmails}
          </Text>
        ) : null}
        {open ? <People guest={guest} coming={coming || guest.rsvp_status === "waitlist"} answers={answers} /> : null}
        {answers ? <AnswerFacts data={data} guest={guest} family={family} /> : <EmailFacts guest={guest} sends={sends} />}
      </View>
    </Pressable>
  );
}

/** A family's people, one line each, with whether they're going and their own email. */
function People({ guest, coming, answers }: { guest: EventGuest; coming: boolean; answers: boolean }) {
  const theme = useTheme();
  return (
    <View style={[styles.people, { borderLeftColor: theme.border }]}>
      {hostMembers(guest.members).map((member) => (
        <View key={member.id}>
          <Text variant="footnote" tone="secondary">
            {member.name}
            {member.kid ? <Text variant="footnote" tone="tertiary"> · kid</Text> : null}
            {answers && member.going === true ? (
              <Text variant="footnote" tone="success" style={{ fontWeight: "600" }}>
                {"  "}Going
              </Text>
            ) : answers && member.going === false && coming ? (
              <Text variant="footnote" tone="tertiary" style={{ fontWeight: "600" }}>
                {"  "}Not going
              </Text>
            ) : null}
          </Text>
          {member.email ? (
            <Text variant="caption" tone="tertiary" numberOfLines={1}>
              {member.email}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

/** The Answers view: RSVP, people, last sent, how the email went, then the answers. */
function AnswerFacts({ data, guest, family }: { data: EventPageData; guest: EventGuest; family: boolean }) {
  const members = storedMembers(guest.members);
  const coming = guest.rsvp_status === "yes" || guest.rsvp_status === "maybe";
  const people = peopleText(guest, family ? members.length : 1, data.event.ask_kids);
  const sent = lastSent(guest);
  const progress = guestProgress(guest, SEEN_LABELS, STOPPED_LABEL);
  const lines = coming
    ? answerLines(
        data.questions,
        storedAnswers(guest.answers),
        guest.name,
        goingMembers(members).map((m) => m.name),
        Array.isArray(guest.party) ? partyNames(storedParty(guest.party)) : null
      )
    : [];
  const signups = data.signupsByGuest?.[guest.id] ?? [];
  const guestTags = tagsOf(guest, data.tags ?? []);
  const everyoneGives = exchangeKind(data.exchange) === "everyone";
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: spacing.md, rowGap: 4 }}>
        <Pill tone={STATUS_TONE[guest.rsvp_status]} label={RSVP_LABELS[guest.rsvp_status]} />
        {people !== "—" ? <Fact label="People">{people}</Fact> : null}
        <Fact label="Last sent">{`${sent.label}${sent.at ? ` ${shortDate(sent.at)}` : ""}`}</Fact>
        {progress ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Dot kind={progress.tone} />
            <Text variant="footnote" tone={progress.tone === "error" ? "danger" : "secondary"} style={progress.tone === "error" ? { fontWeight: "600" } : undefined}>
              {progress.label}
              {progress.at ? <Text variant="footnote" tone="tertiary">{` ${shortDate(progress.at)}`}</Text> : null}
            </Text>
          </View>
        ) : null}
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
      {guest.rsvp_note ? (
        <Text variant="footnote" tone="secondary" style={{ fontStyle: "italic" }}>
          “{guest.rsvp_note}”
        </Text>
      ) : null}
    </>
  );
}

/** The Emails view: each email sent to the guest or waiting to go, oldest first, with how it went. */
function EmailFacts({ guest, sends }: { guest: EventGuest; sends: EventSendSummary[] }) {
  const rows = sends.flatMap((send) => {
    const cell = sendCell(send, guest.id);
    return cell ? [{ send, cell }] : [];
  });
  if (rows.length === 0) {
    return (
      <Text variant="footnote" tone="tertiary">
        No emails yet
      </Text>
    );
  }
  return (
    <View style={{ gap: 4 }}>
      {rows.map(({ send, cell }) => {
        const label = send.automatic ? "Auto reminder" : sendKindLabel(send.kind as SendKind);
        const when =
          send.status === "sent" && send.sentAt ? shortDate(send.sentAt) : send.sendAt ? shortDate(send.sendAt) : null;
        return (
          <View key={send.id} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Dot kind={cell} />
            <Text variant="footnote" tone="secondary" style={{ flex: 1 }}>
              <Text variant="footnote" style={{ fontWeight: "600" }}>
                {label}
              </Text>
              {when ? <Text variant="footnote" tone="tertiary">{` ${when}`}</Text> : null}
              {"  "}
              <Text variant="footnote" tone={cell === "bounced" ? "danger" : "secondary"} style={cell === "bounced" ? { fontWeight: "600" } : undefined}>
                {SEND_CELL_LABELS[cell]}
              </Text>
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: spacing.md, padding: spacing.md, alignItems: "flex-start" },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  toggle: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 6, height: 22, borderRadius: 11 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  people: { gap: 6, borderLeftWidth: 2, paddingLeft: spacing.sm, marginVertical: 2 },
});
