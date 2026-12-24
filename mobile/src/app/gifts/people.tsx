// Edit who's on a page of the gift history: names, their Regibee profiles, and
// who shares the page, like a couple. The website's EditPeopleDialog
// (src/components/gift-history/people-dialogs.tsx).

import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";

import {
  entryFor,
  knownPeople,
  MAX_GIFT_PEOPLE,
  peopleEdits,
  type GiftHistory,
  type HistoryEntry,
  type PersonFields,
} from "@shared/gift-history";
import { MAX_PERSON_NAME_LENGTH } from "@shared/households";

import { ChoiceSheet } from "@/components/choice-sheet";
import { FormBody, WithHistory } from "@/components/gift-history/form-modal";
import { HeaderMenu } from "@/components/header-menu";
import { ProfileAvatar } from "@/components/profile-avatar";
import { Button, EmptyState, Field, haptic, Text } from "@/components/ui";
import { useUnsavedChangesWarning } from "@/components/unsaved-changes-warning";
import { ValueRow } from "@/components/value-row";
import { errorMessage } from "@/lib/data";
import { useGiftAction } from "@/lib/gift-history-data";
import { radius, spacing, useTheme } from "@/lib/theme";

interface PersonRow extends PersonFields {
  rowKey: string;
}

export default function EditPeopleScreen() {
  const { entry: key } = useLocalSearchParams<{ entry: string }>();
  // Read once, so a reload behind the form changes nothing in it.
  const [entry, setEntry] = useState<HistoryEntry | null>(null);
  return (
    <WithHistory title="Edit people">
      {(history) => {
        const found = entry ?? entryFor(history, key);
        if (!found) return <EmptyState icon="gift" title="This page is gone" />;
        return <EditPeopleForm key={found.key} entry={found} history={history} onStart={() => setEntry(found)} />;
      }}
    </WithHistory>
  );
}

function EditPeopleForm({ entry, history, onStart }: { entry: HistoryEntry; history: GiftHistory; onStart: () => void }) {
  const theme = useTheme();
  const { run, isPending } = useGiftAction();
  const [start] = useState<PersonRow[]>(() =>
    entry.people.map((person) => ({
      rowKey: person.key,
      ...(person.id ? { id: person.id } : { was: person.name }),
      name: person.name,
      publicId: person.publicId ?? "",
    })),
  );
  const [rows, setRows] = useState(start);
  const added = useRef(0);
  const [picking, setPicking] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const leave = useUnsavedChangesWarning(rows !== start);

  function update(next: PersonRow[]) {
    onStart();
    setRows(next);
    setError(null);
  }
  const change = (rowKey: string, fields: Partial<PersonRow>) =>
    update(rows.map((row) => (row.rowKey === rowKey ? { ...row, ...fields } : row)));

  async function save() {
    const edits = peopleEdits(rows, knownPeople(history));
    if (edits.length === 0) return setError("Add a name.");
    setError(null);
    onStart();
    try {
      const { entryKey } = await run<{ entryKey: string }>("saveHistoryPeople", [edits, entry.people.flatMap((person) => person.id ?? [])]);
      haptic("success");
      leave();
      // The page can have another key now.
      router.dismissTo({ pathname: "/gifts/[entry]", params: { entry: entryKey } });
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  const pickingRow = rows.find((row) => row.rowKey === picking);
  return (
    <>
      <FormBody error={error} save={{ title: "Save", loading: isPending, onPress: save }}>
        <Text variant="subhead" tone="secondary">
          People here share one page, like a couple. They aren&apos;t told.
        </Text>
        {rows.map((row) => (
          <View key={row.rowKey} style={[styles.person, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.nameRow}>
              <View style={{ flex: 1 }}>
                <Field
                  label="Name"
                  value={row.name}
                  onChangeText={(name) => change(row.rowKey, { name })}
                  maxLength={MAX_PERSON_NAME_LENGTH}
                  autoCapitalize="words"
                  autoCorrect={false}
                  autoComplete="off"
                  autoFocus={row.rowKey.startsWith("new-")}
                />
              </View>
              {rows.length > 1 ? (
                <View style={styles.menu}>
                  <HeaderMenu
                    size="small"
                    accessibilityLabel={`More actions for ${row.name || "this person"}`}
                    title={row.name || "New person"}
                    choices={[
                      {
                        label: row.id ? "Give them their own page" : "Take off this page",
                        icon: "personRemove",
                        onPress: () => update(rows.filter((other) => other.rowKey !== row.rowKey)),
                      },
                    ]}
                  />
                </View>
              ) : null}
            </View>
            {history.followed.length > 0 ? (
              <ValueRow
                label="Regibee profile"
                value={history.followed.find((person) => person.publicId === row.publicId)?.name ?? "None"}
                onPress={() => setPicking(row.rowKey)}
              />
            ) : null}
          </View>
        ))}
        {rows.length < MAX_GIFT_PEOPLE ? (
          <Button
            title="Add someone"
            icon="add"
            size="medium"
            variant="secondary"
            onPress={() => update([...rows, { rowKey: `new-${(added.current += 1)}`, name: "", publicId: "" }])}
          />
        ) : null}
      </FormBody>
      <ChoiceSheet
        visible={picking !== null}
        onClose={() => setPicking(null)}
        title="Regibee profile"
        choices={[
          { label: "None", selected: !pickingRow?.publicId, onPress: () => picking && change(picking, { publicId: "" }) },
          ...history.followed.map((person) => ({
            key: person.publicId,
            label: person.name,
            leading: <ProfileAvatar name={person.name} photoUrl={person.photoUrl} size={28} />,
            selected: pickingRow?.publicId === person.publicId,
            onPress: () => picking && change(picking, { publicId: person.publicId }),
          })),
        ]}
      />
    </>
  );
}

const styles = StyleSheet.create({
  person: { gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  nameRow: { flexDirection: "row", alignItems: "flex-end", gap: spacing.sm },
  // As tall as the text field, so the menu is beside the middle of it.
  menu: { minHeight: 50, justifyContent: "center" },
});
