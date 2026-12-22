// Which profile a name in Gift ideas is, among the people the viewer follows:
// "Mom" is Linda Chen. Picking one saves it, and the viewer is then reminded
// of the ideas on Linda's birthday, profile and invitations. The website's
// IdeaPersonSelect (src/components/idea-person-select.tsx), as a sheet, with
// the same words.

import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import { likeliestFirst, type IdeaPerson as Person } from "@shared/gift-ideas";

import { Icon } from "@/components/icon";
import { ProfileAvatar } from "@/components/profile-avatar";
import { Sheet } from "@/components/sheet";
import { Field, haptic, Text } from "@/components/ui";
import { spacing, useTheme } from "@/lib/theme";

/** Past this many people, the sheet has a search box, like the website. */
const SEARCH_FROM = 8;

export function IdeaPerson({
  recipient,
  people,
  linked,
  saving,
  onPick,
}: {
  /** The name on the ideas: "Mom". */
  recipient: string;
  people: Person[];
  /** The linked person's public id, or null. */
  linked: string | null;
  saving: boolean;
  onPick: (person: Person | null) => void;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const person = people.find((p) => p.publicId === linked) ?? null;
  const shown = useMemo(() => {
    const words = query.trim().toLowerCase();
    const sorted = likeliestFirst(people, recipient);
    return words ? sorted.filter((p) => p.name.toLowerCase().includes(words)) : sorted;
  }, [people, recipient, query]);

  const close = () => {
    setOpen(false);
    setQuery("");
  };
  const pick = (next: Person | null) => {
    haptic();
    close();
    if ((next?.publicId ?? null) !== linked) onPick(next);
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Profile for ${recipient}: ${person?.name ?? "not linked"}`}
        accessibilityState={{ busy: saving, disabled: saving }}
        disabled={saving}
        hitSlop={6}
        onPress={() => {
          haptic();
          setOpen(true);
        }}
        style={({ pressed }) => [styles.button, { opacity: pressed || saving ? 0.5 : 1 }]}
      >
        {person ? (
          <ProfileAvatar name={person.name} photoUrl={person.photoUrl} size={20} />
        ) : (
          <Icon name="link" size={14} color={theme.textSecondary} />
        )}
        <Text variant="footnote" tone="secondary" numberOfLines={1} style={{ flexShrink: 1, fontWeight: "600" }}>
          {saving ? "Saving…" : (person?.name ?? "Link a profile for reminders")}
        </Text>
      </Pressable>
      <Sheet visible={open} onClose={close} title={`Who is ${recipient}?`}>
        <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
          They won&apos;t be told.
        </Text>
        {people.length >= SEARCH_FROM ? (
          <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
            <Field
              value={query}
              onChangeText={setQuery}
              placeholder="Search by name"
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Search people"
            />
          </View>
        ) : null}
        <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} keyboardShouldPersistTaps="handled">
          {person ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => pick(null)}
              style={({ pressed }) => [styles.person, { backgroundColor: pressed ? theme.surfaceAlt : "transparent" }]}
            >
              <Text variant="callout">Not linked</Text>
            </Pressable>
          ) : null}
          {shown.map((choice) => {
            const on = choice.publicId === linked;
            return (
              <Pressable
                key={choice.publicId}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => pick(choice)}
                style={({ pressed }) => [styles.person, { backgroundColor: pressed ? theme.surfaceAlt : "transparent" }]}
              >
                <ProfileAvatar name={choice.name} photoUrl={choice.photoUrl} size={36} />
                <Text variant="callout" numberOfLines={1} style={{ flex: 1 }}>
                  {choice.name}
                </Text>
                {on ? <Icon name="check" size={18} color={theme.tint} weight="semibold" /> : null}
              </Pressable>
            );
          })}
          {shown.length === 0 ? (
            <Text variant="footnote" tone="tertiary" style={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.md }}>
              Nobody matches.
            </Text>
          ) : null}
        </ScrollView>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  button: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", maxWidth: "100%", gap: 6, paddingVertical: 4 },
  person: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, minHeight: 52 },
});
