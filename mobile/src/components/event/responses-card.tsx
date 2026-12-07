// The guests' answers to the RSVP questions, on the event's guest list. The
// website's EventResponses (src/components/event-responses.tsx), with the
// same rules (src/lib/rsvp-responses.ts) and words.
//
// By question shows how many gave each answer. Tapping an answer lists who
// gave it. By guest shows each guest's answers in a card, since a phone is
// too narrow for the website's table. Tapping a name opens that guest's
// details, when `onOpenGuest` is given.

import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import type { RsvpQuestion } from "@shared/rsvp-questions";
import {
  RESPONSE_AUDIENCES,
  answeredText,
  groupShare,
  guestResponses,
  questionResponses,
  respondingGuests,
  reviewedQuestions,
  type GuestResponses,
  type QuestionResponses,
  type Responder,
  type ResponseAudience,
  type ResponseGuest,
} from "@shared/rsvp-responses";

import { ChoiceSheet } from "@/components/choice-sheet";
import { Icon } from "@/components/icon";
import { SegmentedControl } from "@/components/segmented-control";
import { Card, Divider, haptic, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

type ResponseView = "question" | "guest";

const VIEWS: { value: ResponseView; label: string }[] = [
  { value: "question", label: "By question" },
  { value: "guest", label: "By guest" },
];

/** How many short answers show before "Show all". */
const SHORT_LIST = 5;

export function ResponsesCard({
  questions,
  guests,
  onOpenGuest,
}: {
  questions: RsvpQuestion[];
  guests: ResponseGuest[];
  onOpenGuest?: (guestId: string) => void;
}) {
  const theme = useTheme();
  const [view, setView] = useState<ResponseView>("question");
  const [audience, setAudience] = useState<ResponseAudience>("yes");
  const [picking, setPicking] = useState(false);
  const shown = reviewedQuestions(questions);
  const anyMaybe = guests.some((g) => g.rsvp_status === "maybe");
  if (shown.length === 0 || respondingGuests(guests, "yes_maybe").length === 0) return null;
  const counted = respondingGuests(guests, audience);
  const audienceLabel = RESPONSE_AUDIENCES.find((a) => a.value === audience)?.label ?? "";

  return (
    <Card style={{ gap: spacing.md }}>
      <View style={styles.header}>
        <Text variant="headline" style={{ flex: 1 }}>
          Responses
        </Text>
        {anyMaybe ? (
          // The website's "Whose answers" picker: a small button that opens the choices.
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Whose answers, ${audienceLabel}`}
            hitSlop={{ top: 6, bottom: 6 }}
            onPress={() => {
              haptic();
              setPicking(true);
            }}
            style={({ pressed }) => [
              styles.picker,
              { borderColor: theme.border, backgroundColor: pressed ? theme.surfaceAlt : theme.surface },
            ]}
          >
            <Text variant="footnote" style={{ fontWeight: "500" }}>
              {audienceLabel}
            </Text>
            <Icon name="chevronDown" size={12} color={theme.textTertiary} />
          </Pressable>
        ) : null}
      </View>
      <SegmentedControl accessibilityLabel="View" role="tab" options={VIEWS} value={view} onChange={setView} />
      {counted.length === 0 ? (
        <Text variant="footnote" tone="tertiary">
          Nobody’s going yet.
        </Text>
      ) : view === "question" ? (
        questionResponses(questions, guests, audience).map((responses, index) => (
          <View key={responses.question.id} style={{ gap: spacing.md }}>
            {index > 0 ? <Divider /> : null}
            <QuestionBlock responses={responses} onOpenGuest={onOpenGuest} />
          </View>
        ))
      ) : (
        guestResponses(questions, guests, audience).map((row, index) => (
          <View key={row.guestId} style={{ gap: spacing.md }}>
            {index > 0 ? <Divider /> : null}
            <GuestBlock questions={shown} row={row} onOpenGuest={onOpenGuest} />
          </View>
        ))
      )}
      <ChoiceSheet
        visible={picking}
        onClose={() => setPicking(false)}
        title="Whose answers"
        choices={RESPONSE_AUDIENCES.map((a) => ({
          label: a.label,
          selected: a.value === audience,
          onPress: () => setAudience(a.value),
        }))}
      />
    </Card>
  );
}

/** One question: its answers with how many gave each, and who on a tap. */
function QuestionBlock({ responses, onOpenGuest }: { responses: QuestionResponses; onOpenGuest?: (guestId: string) => void }) {
  const [showAll, setShowAll] = useState(false);
  const { question, groups, unanswered } = responses;
  const choice = question.type !== "text";
  const listed = choice || showAll ? groups : groups.slice(0, SHORT_LIST);
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ gap: 2 }}>
        <Text variant="subhead" style={{ fontWeight: "600" }}>
          {question.label}
        </Text>
        <Text variant="footnote" tone="tertiary">
          {answeredText(responses)}
        </Text>
      </View>
      {groups.length === 0 && !choice ? (
        <Text variant="footnote" tone="tertiary">
          No answers yet.
        </Text>
      ) : (
        <View style={{ gap: 2 }}>
          {listed.map((group) => (
            <AnswerRow
              key={group.answer}
              label={group.own ? `Other: ${group.answer}` : group.answer}
              people={group.people}
              share={groupShare(group, responses)}
              bar={choice}
              onOpenGuest={onOpenGuest}
            />
          ))}
          {unanswered.length > 0 ? <AnswerRow label="No answer" people={unanswered} quiet onOpenGuest={onOpenGuest} /> : null}
        </View>
      )}
      {!choice && groups.length > SHORT_LIST ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setShowAll(!showAll)}
          style={({ pressed }) => ({ alignSelf: "flex-start", minHeight: 44, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
        >
          <Text variant="footnote" tone="tint" style={{ fontWeight: "600" }}>
            {showAll ? "Show fewer" : `Show all ${groups.length} answers`}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** An answer, how many gave it, and a bar for their share. Opens to list who gave it. */
function AnswerRow({
  label,
  people,
  share = 0,
  bar = false,
  quiet = false,
  onOpenGuest,
}: {
  label: string;
  people: Responder[];
  share?: number;
  bar?: boolean;
  quiet?: boolean;
  onOpenGuest?: (guestId: string) => void;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const count = people.length;
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${count}`}
        accessibilityState={count > 0 ? { expanded: open } : { disabled: true }}
        disabled={count === 0}
        onPress={() => {
          haptic();
          setOpen(!open);
        }}
        style={({ pressed }) => [styles.answer, { backgroundColor: pressed ? theme.surfaceAlt : "transparent" }]}
      >
        {bar ? (
          <View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { right: undefined, width: `${share}%`, backgroundColor: theme.tintSoft, borderRadius: radius.sm }]}
          />
        ) : null}
        <Text variant="subhead" tone={quiet ? "tertiary" : "primary"} style={{ flex: 1 }}>
          {label}
        </Text>
        <Text
          variant="subhead"
          style={{ fontWeight: "600", fontVariant: ["tabular-nums"], color: count === 0 ? theme.textTertiary : theme.text }}
        >
          {count}
        </Text>
        <Icon
          name={open ? "chevronUp" : "chevronDown"}
          size={14}
          color={count === 0 ? "transparent" : theme.textTertiary}
        />
      </Pressable>
      {open && count > 0 ? <PeopleList people={people} onOpenGuest={onOpenGuest} /> : null}
    </View>
  );
}

/** Who gave an answer. Each name opens the guest's details. */
function PeopleList({ people, onOpenGuest }: { people: Responder[]; onOpenGuest?: (guestId: string) => void }) {
  const theme = useTheme();
  return (
    <View style={styles.people}>
      {people.map((who, i) => {
        const name = (
          <Text variant="footnote" tone="secondary">
            {who.person ?? who.guestName}
            {who.person ? <Text variant="footnote" tone="tertiary">{` · ${who.guestName}`}</Text> : null}
          </Text>
        );
        const key = `${who.guestId}:${who.person ?? ""}:${i}`;
        return onOpenGuest ? (
          <Pressable
            key={key}
            accessibilityRole="button"
            hitSlop={{ top: 6, bottom: 6 }}
            onPress={() => onOpenGuest(who.guestId)}
            style={({ pressed }) => [styles.person, { backgroundColor: theme.surfaceAlt, opacity: pressed ? 0.6 : 1 }]}
          >
            {name}
          </Pressable>
        ) : (
          <View key={key} style={[styles.person, { backgroundColor: theme.surfaceAlt }]}>
            {name}
          </View>
        );
      })}
    </View>
  );
}

/** One guest's answers: their name, then a line for each question. */
function GuestBlock({
  questions,
  row,
  onOpenGuest,
}: {
  questions: RsvpQuestion[];
  row: GuestResponses;
  onOpenGuest?: (guestId: string) => void;
}) {
  const theme = useTheme();
  const name = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, flexWrap: "wrap" }}>
      <Text variant="subhead" style={{ fontWeight: "600" }}>
        {row.guestName}
      </Text>
      {row.rsvp_status === "maybe" ? (
        <Text variant="footnote" tone="tertiary">
          Maybe
        </Text>
      ) : null}
      {onOpenGuest ? <Icon name="chevronRight" size={12} color={theme.textTertiary} /> : null}
    </View>
  );
  return (
    <View style={{ gap: spacing.xs }}>
      {onOpenGuest ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => onOpenGuest(row.guestId)}
          style={({ pressed }) => ({ alignSelf: "flex-start", minHeight: 32, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
        >
          {name}
        </Pressable>
      ) : (
        name
      )}
      {questions.map((q) =>
        row.cells[q.id].map((cell, i) => (
          <Text key={`${q.id}:${i}`} variant="footnote" tone="secondary">
            <Text variant="footnote" tone="tertiary">
              {cell.person ? `${q.label} (${cell.person}): ` : `${q.label}: `}
            </Text>
            {cell.value || "—"}
          </Text>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  picker: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    minHeight: 32,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
  },
  answer: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: 44,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
    overflow: "hidden",
  },
  people: { flexDirection: "row", flexWrap: "wrap", gap: 6, paddingHorizontal: spacing.sm, paddingTop: 4, paddingBottom: spacing.sm },
  person: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
});
