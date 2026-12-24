// Picks people for a gift: anyone in the history, anyone the viewer follows,
// or a name that's new. Typing "Mom & Dad" adds both. The website's
// PeoplePicker (src/components/gift-history/people-picker.tsx).

import { forwardRef, useImperativeHandle, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { addPeople, MAX_GIFT_PEOPLE, samePick, suggestPeople, typedPeople, type PickedPerson } from "@shared/gift-history";
import { MAX_PERSON_NAME_LENGTH } from "@shared/households";

import { faceOf, GiftFaces } from "@/components/gift-history/faces";
import { Icon } from "@/components/icon";
import { Field, haptic, hitSlopFor, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

/** How many people it suggests at once. */
const SUGGESTIONS = 6;
const PILL_HEIGHT = 36;

export interface PeoplePickerHandle {
  /**
   * Adds a name that's still in the field, and returns everyone picked. A
   * button outside the page's scroll view doesn't take the focus from the
   * field, so a form calls this before it saves.
   */
  finish: () => PickedPerson[];
}

export const PeoplePicker = forwardRef<
  PeoplePickerHandle,
  {
    value: PickedPerson[];
    onChange: (people: PickedPerson[]) => void;
    /** Everyone a name can mean (knownPeople). */
    known: (PickedPerson & { alsoNames: string[] })[];
    /** What the field asks, for screen readers: "Who it's from". */
    label: string;
    max?: number;
    autoFocus?: boolean;
  }
>(function PeoplePicker({ value, onChange, known, label, max = MAX_GIFT_PEOPLE, autoFocus = false }, ref) {
  const theme = useTheme();
  const [text, setText] = useState("");
  const suggested = suggestPeople(text, value, known, SUGGESTIONS);

  const add = (people: PickedPerson[]) => {
    const next = addPeople(value, people, max);
    onChange(next);
    setText("");
    return next;
  };
  const finish = () => (text.trim() ? add(typedPeople(text, known)) : value);
  useImperativeHandle(ref, () => ({ finish }));

  return (
    <View style={{ gap: spacing.md }}>
      {value.length > 0 ? (
        <View style={styles.pills}>
          {value.map((person) => (
            <View key={pickKey(person)} style={[styles.pill, { backgroundColor: theme.surfaceAlt, borderColor: theme.border, paddingRight: 4 }]}>
              <GiftFaces people={[faceOf(person)]} size="sm" />
              <Text variant="subhead" style={styles.name}>
                {person.name}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Take off ${person.name}`}
                hitSlop={hitSlopFor(28)}
                onPress={() => {
                  haptic();
                  onChange(value.filter((picked) => !samePick(picked, person)));
                }}
                style={({ pressed }) => [styles.remove, { opacity: pressed ? 0.5 : 1 }]}
              >
                <Icon name="close" size={12} color={theme.textSecondary} weight="bold" />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      {value.length < max ? (
        <>
          <Field
            accessibilityLabel={label}
            placeholder="Name"
            value={text}
            onChangeText={setText}
            maxLength={MAX_PERSON_NAME_LENGTH}
            autoCapitalize="words"
            autoCorrect={false}
            autoComplete="off"
            autoFocus={autoFocus}
            returnKeyType="done"
            // Stays open for the next name, unless there's nothing to add.
            submitBehavior={text.trim() && value.length + 1 < max ? "submit" : "blurAndSubmit"}
            onSubmitEditing={finish}
            // A name still in the field when they move on is one they meant.
            onBlur={finish}
          />
          {suggested.people.length > 0 || suggested.add ? (
            <View style={styles.pills}>
              {suggested.people.map((person) => (
                <Pressable
                  key={pickKey(person)}
                  accessibilityRole="button"
                  accessibilityLabel={`Add ${person.name}`}
                  hitSlop={{ top: 4, bottom: 4 }}
                  onPress={() => {
                    haptic();
                    add([person]);
                  }}
                  style={({ pressed }) => [styles.pill, { backgroundColor: theme.surface, borderColor: theme.border, opacity: pressed ? 0.6 : 1 }]}
                >
                  <GiftFaces people={[faceOf(person)]} size="sm" />
                  <Text variant="subhead" style={styles.name}>
                    {person.name}
                  </Text>
                </Pressable>
              ))}
              {suggested.add ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Add ${suggested.add}`}
                  hitSlop={{ top: 4, bottom: 4 }}
                  onPress={() => {
                    haptic();
                    finish();
                  }}
                  style={({ pressed }) => [
                    styles.pill,
                    { backgroundColor: theme.surface, borderColor: theme.border, paddingLeft: spacing.md, opacity: pressed ? 0.6 : 1 },
                  ]}
                >
                  <Icon name="add" size={15} color={theme.tint} />
                  <Text variant="subhead" tone="tint" style={styles.name}>
                    Add {suggested.add}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
});

function pickKey(person: PickedPerson) {
  return `${person.id ?? ""}${person.publicId ?? ""}${person.name}`;
}

const styles = StyleSheet.create({
  pills: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: PILL_HEIGHT,
    maxWidth: "100%",
    paddingLeft: 4,
    paddingRight: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  name: { fontWeight: "500", flexShrink: 1 },
  remove: { width: 28, height: 28, alignItems: "center", justifyContent: "center" },
});
