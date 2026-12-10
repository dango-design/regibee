// The family a guest is in, as one thing, on the host's guest screen: the
// website's GuestFamilyCard (src/components/guest-family-card.tsx). It shows
// the family's name, every person in the family's order, the current guest
// included and marked, and "Add person".
//
// Hold a person a moment, then drag them to a new place, as in a list's
// Reorder mode (item-reorder-list.tsx). Screen readers get Move up and Move
// down instead. The rare changes ask first: taking someone out is in each
// person's "…" menu, and setting everyone's RSVP is in the family's.
//
// It sits inside the screen's scroll view, which has to be a
// ScrollViewContainer from react-native-reorderable-list, so the page and the
// drag don't both take the finger.

import { useState, type ReactNode } from "react";
import { Alert, Pressable, StyleSheet, View } from "react-native";
import { NestedReorderableList, reorderItems, useReorderableDrag } from "react-native-reorderable-list";

import { RSVP_LABELS, type RsvpStatus } from "@shared/events";
import { MAX_FAMILY, MAX_FAMILY_NAME_LENGTH } from "@shared/households";
import { moveList } from "@shared/list-order";

import { ChoiceSheet } from "@/components/choice-sheet";
import { FamilyMembersEditor, memberDraft, type MemberDraft } from "@/components/event/family-members";
import { HeaderMenu } from "@/components/header-menu";
import { Icon } from "@/components/icon";
import { Field, GroupHeading, haptic, Pill, Text } from "@/components/ui";
import { initials } from "@/lib/format";
import { radius, spacing, useTheme } from "@/lib/theme";

/** A person in the family, as the card needs them. */
export interface FamilyPerson {
  id: string;
  name: string;
  unnamed?: boolean | null;
  is_kid?: boolean | null;
  rsvp_status: RsvpStatus;
}

/** The answers a host can give everyone in a family at once, as on the website. */
const EVERYONE_CHOICES: RsvpStatus[] = ["yes", "maybe", "no", "pending"];

const STATUS_TONE = {
  yes: "success",
  maybe: "accent",
  no: "neutral",
  pending: "tint",
  waitlist: "accent",
  requested: "tint",
  declined: "neutral",
} as const;

/** How long to hold a person before they lift. */
const HOLD_MS = 180;

export function FamilyCard({
  current,
  people,
  onReorder,
  name,
  onNameChange,
  defaultName,
  drafts,
  onDraftsChange,
  onOpenPerson,
  onTakeOut,
  onSetEveryone,
  busy,
  footer,
}: {
  /** The guest the screen is for. */
  current: string;
  /** Everyone in the family, the current guest included, in order. A guest on their own is the only one. */
  people: FamilyPerson[];
  onReorder: (ids: string[]) => void;
  /** The family's name as typed, or "" for the name made from its people. */
  name: string;
  onNameChange: (name: string) => void;
  /** The name made from its people, shown until the host types one. */
  defaultName: string;
  /** People being added, not saved yet. */
  drafts: MemberDraft[];
  onDraftsChange: (drafts: MemberDraft[]) => void;
  onOpenPerson: (id: string) => void;
  /** Takes someone out of the family. The card has already asked. */
  onTakeOut: (id: string) => void;
  /** Gives everyone in the family one answer. The card has already asked. */
  onSetEveryone: (status: RsvpStatus) => void;
  busy: boolean;
  /** Drawn under the people, such as how many more the family can add. */
  footer?: ReactNode;
}) {
  const theme = useTheme();
  const isFamily = people.length >= 2;
  const [settingEveryone, setSettingEveryone] = useState(false);
  const ids = people.map((p) => p.id);
  const full = people.length + drafts.length >= MAX_FAMILY;

  const move = (next: string[]) => {
    haptic();
    onReorder(next);
  };

  const confirmTakeOut = (person: FamilyPerson) => {
    Alert.alert(`Take ${person.name} out of the family?`, "They keep their own link and answer, but can't answer for the others.", [
      { text: "Keep", style: "cancel" },
      { text: "Take out", style: "destructive", onPress: () => onTakeOut(person.id) },
    ]);
  };

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={styles.header}>
        <GroupHeading style={{ marginLeft: 4, flex: 1 }}>{isFamily ? `Family · ${people.length} people` : "Family"}</GroupHeading>
        {isFamily ? (
          // Rare and wide-reaching, so it waits in a menu, and the sheet it opens asks first.
          <HeaderMenu
            size="small"
            accessibilityLabel="Family actions"
            title="Family"
            choices={[{ label: `Set RSVP for all ${people.length}…`, icon: "people", onPress: () => setSettingEveryone(true) }]}
          />
        ) : null}
      </View>

      {isFamily || drafts.length > 0 ? (
        <Field
          accessibilityLabel="Family name"
          value={name}
          onChangeText={onNameChange}
          placeholder={defaultName || "Family name"}
          autoCapitalize="words"
          // Autocorrect turns family names into other words.
          autoCorrect={false}
          maxLength={MAX_FAMILY_NAME_LENGTH}
        />
      ) : null}

      <View style={[styles.list, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <NestedReorderableList
          data={people}
          keyExtractor={(person) => person.id}
          scrollEnabled={false}
          onReorder={({ from, to }) => move(reorderItems(ids, from, to))}
          renderItem={({ item: person, index }) => (
            <PersonRow
              person={person}
              first={index === 0}
              isCurrent={person.id === current}
              inFamily={isFamily}
              sortable={isFamily && !busy}
              onOpen={() => onOpenPerson(person.id)}
              onTakeOut={() => confirmTakeOut(person)}
              onMoveUp={() => move(moveList(ids, person.id, -1))}
              onMoveDown={() => move(moveList(ids, person.id, 1))}
            />
          )}
        />
        {drafts.length === 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: full || busy }}
            disabled={full || busy}
            onPress={() => {
              haptic();
              onDraftsChange([memberDraft()]);
            }}
            style={({ pressed }) => [
              styles.row,
              { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border, opacity: full || busy ? 0.5 : 1 },
              pressed ? { backgroundColor: theme.surfaceAlt } : null,
            ]}
          >
            <View style={[styles.avatar, styles.addAvatar, { borderColor: theme.border }]}>
              <Icon name="add" size={16} color={theme.textTertiary} />
            </View>
            <Text variant="callout" tone="secondary" style={{ flex: 1, fontWeight: "500" }}>
              Add person
            </Text>
          </Pressable>
        ) : null}
      </View>

      {drafts.length > 0 ? <FamilyMembersEditor members={drafts} onChange={onDraftsChange} label="New in the family" focusFirst /> : null}
      {footer}
      {isFamily ? (
        <Text variant="footnote" tone="tertiary" style={{ marginLeft: 4 }}>
          Any of them can RSVP for everyone. Hold someone to move them.
        </Text>
      ) : null}

      <ChoiceSheet
        visible={settingEveryone}
        onClose={() => setSettingEveryone(false)}
        title={`RSVP for all ${people.length} people`}
        message="This replaces each person's own answer."
        choices={EVERYONE_CHOICES.map((status) => ({
          key: status,
          label: `Set all ${people.length} to ${RSVP_LABELS[status]}`,
          onPress: () => onSetEveryone(status),
        }))}
      />
    </View>
  );
}

function PersonRow({
  person,
  first,
  isCurrent,
  inFamily,
  sortable,
  onOpen,
  onTakeOut,
  onMoveUp,
  onMoveDown,
}: {
  person: FamilyPerson;
  first: boolean;
  isCurrent: boolean;
  /** Has a "…" menu with Take out of family. */
  inFamily: boolean;
  /** Can be dragged: in a family, and nothing is saving. */
  sortable: boolean;
  onOpen: () => void;
  onTakeOut: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
}) {
  const theme = useTheme();
  const drag = useReorderableDrag();
  return (
    <View
      style={[
        styles.personRow,
        { backgroundColor: isCurrent ? theme.surfaceAlt : theme.surface },
        first ? null : { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
      ]}
    >
      <Pressable
        accessibilityRole={isCurrent ? undefined : "button"}
        accessibilityLabel={`${person.name}${person.is_kid ? ", child" : ""}, ${RSVP_LABELS[person.rsvp_status]}${isCurrent ? ", this guest" : ""}`}
        accessibilityHint={sortable ? "Hold, then drag to move them" : undefined}
        accessibilityActions={
          sortable
            ? [
                { name: "moveUp", label: "Move up" },
                { name: "moveDown", label: "Move down" },
              ]
            : undefined
        }
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === "moveUp") onMoveUp();
          if (event.nativeEvent.actionName === "moveDown") onMoveDown();
        }}
        // The current guest's own screen is already open.
        onPress={
          isCurrent
            ? undefined
            : () => {
                haptic();
                onOpen();
              }
        }
        delayLongPress={HOLD_MS}
        onLongPress={
          sortable
            ? () => {
                haptic();
                drag();
              }
            : undefined
        }
        style={({ pressed }) => [styles.row, { flex: 1 }, pressed && !isCurrent ? { backgroundColor: theme.surfaceAlt } : null]}
      >
        <View style={[styles.avatar, { backgroundColor: isCurrent ? theme.tint : theme.tintSoft }]}>
          <Text variant="caption" style={{ fontWeight: "700", color: isCurrent ? theme.onTint : theme.tint }}>
            {person.unnamed ? "?" : initials(person.name)}
          </Text>
        </View>
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <Text
            variant="callout"
            tone={person.unnamed ? "tertiary" : undefined}
            numberOfLines={1}
            style={{ fontWeight: isCurrent ? "600" : "400", fontStyle: person.unnamed ? "italic" : "normal", flexShrink: 1 }}
          >
            {person.name}
          </Text>
          {person.is_kid ? (
            <View>
              {/* The current guest's row is shaded surfaceAlt, the neutral pill's own grey. */}
              <Pill tone={isCurrent ? "surface" : "neutral"} label="Child" />
            </View>
          ) : null}
        </View>
        {/* A Pill keeps to the top of its row; this centers it. */}
        <View>
          <Pill tone={STATUS_TONE[person.rsvp_status]} label={RSVP_LABELS[person.rsvp_status]} />
        </View>
      </Pressable>
      {inFamily ? (
        <HeaderMenu
          size="small"
          accessibilityLabel={`More for ${person.name}`}
          title={person.name}
          choices={[{ label: "Take out of family", icon: "personRemove", destructive: true, onPress: onTakeOut }]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 32 },
  list: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  personRow: { flexDirection: "row", alignItems: "center", paddingRight: spacing.sm },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 52, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  avatar: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  addAvatar: { borderWidth: 1, borderStyle: "dashed" },
});
