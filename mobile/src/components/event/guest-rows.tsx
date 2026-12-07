// The add form on an event's guest list and a group's screen: a name and an
// optional email on each row, and "Add a family" for one invitation with
// several people (src/lib/households.ts). The website's GuestRowsForm
// (src/components/guest-rows-form.tsx), with the same rules
// (readGuestRows in src/lib/guest-input.ts).

import { type ReactNode, useRef, useState } from "react";
import { View } from "react-native";

import type { ParsedGuest } from "@shared/guest-input";
import { filledGuestRows, readGuestRows } from "@shared/guest-input";
import { parseHouseholdName } from "@shared/households";
import { formatPhone } from "@shared/text-invites";

import { FamilyMembersEditor, memberDraft, type MemberDraft } from "@/components/event/family-members";
import { Button, Field, haptic, IconButton, Text } from "@/components/ui";
import { spacing } from "@/lib/theme";

export interface GuestRowDraft {
  id: number;
  name: string;
  email: string;
  /** A contact's phone number, for texting the guest their link. It isn't typed in here. */
  phone?: string | null;
  /** The people on a family's invitation, once the host lists them. Null reads them from the name. */
  members: MemberDraft[] | null;
  /** Started with "Add a family": the cursor goes to the first person. */
  family?: boolean;
}

const blank = (row: GuestRowDraft) =>
  !row.name.trim() && !row.email.trim() && !row.members?.some((m) => m.name.trim() || m.email.trim());

/** The form's rows, and what can be done to them. */
export function useGuestRows() {
  const nextId = useRef(1);
  const [rows, setRows] = useState<GuestRowDraft[]>(() => [{ id: 0, name: "", email: "", members: null }]);
  const [invalid, setInvalid] = useState<{ id: number; field: "name" | "email"; text: string } | null>(null);
  // The row the host just added, to type in next.
  const [focusRowId, setFocusRowId] = useState<number | null>(null);

  function change(id: number, field: "name" | "email", value: string) {
    setRows((current) =>
      current.map((row) => {
        if (row.id !== id) return row;
        const next = { ...row, [field]: value };
        // A row emptied out is a new guest, so the contact's number goes with it.
        return next.name.trim() || next.email.trim() ? next : { ...next, phone: null };
      })
    );
    if (invalid?.id === id && invalid.field === field) setInvalid(null);
  }

  function addRow() {
    const id = nextId.current++;
    setRows((current) => [...current, { id, name: "", email: "", members: null }]);
    setFocusRowId(id);
  }

  /** A family's row: the last row when it's still empty, or a new one. */
  function addFamily() {
    const id = nextId.current++;
    const row: GuestRowDraft = { id, name: "", email: "", members: [memberDraft(), memberDraft()], family: true };
    setRows((current) => {
      const last = current[current.length - 1];
      return last && blank(last) && !last.members ? [...current.slice(0, -1), row] : [...current, row];
    });
    setFocusRowId(null);
  }

  function setMembers(id: number, members: MemberDraft[] | null) {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, members } : row)));
  }

  function removeRow(id: number) {
    setRows((current) => current.filter((row) => row.id !== id));
    if (invalid?.id === id) setInvalid(null);
  }

  /** Puts a contact in the first empty row, or a new row, for the host to check and add. */
  function fill(name: string, email: string, phone: string | null) {
    setInvalid(null);
    setRows((current) => {
      const empty = current.find((row) => blank(row) && !row.members);
      if (empty) return current.map((row) => (row.id === empty.id ? { ...row, name, email, phone } : row));
      return [...current, { id: nextId.current++, name, email, phone, members: null }];
    });
  }

  function reset() {
    setRows([{ id: nextId.current++, name: "", email: "", members: null }]);
    setInvalid(null);
  }

  /** The guests to add, each with its contact's number, or null after pointing at a row to fix. */
  function read(): (ParsedGuest & { phone?: string | null })[] | null {
    const typed = rows.map((row) => ({
      name: row.name,
      email: row.email,
      members: row.members && row.members.map((m) => ({ name: m.name, kid: m.kid, email: m.email.trim() || null })),
    }));
    const result = readGuestRows(typed);
    if (result.guests === null) {
      haptic("warning");
      setInvalid({ id: rows[result.row].id, field: result.field, text: result.error });
      return null;
    }
    setInvalid(null);
    // readGuestRows keeps the filled rows in order and skips the blank ones,
    // so each guest lines up with its row, and the row's number goes along.
    const filled = rows.filter((row, index) => {
      const t = typed[index];
      return t.name.trim() || t.email.trim() || (t.members ?? []).filter((m) => m.name.trim()).length >= 2;
    });
    return result.guests.map((guest, index) => (filled[index]?.phone ? { ...guest, phone: filled[index].phone } : guest));
  }

  return {
    rows,
    invalid,
    focusRowId,
    setFocusRowId,
    change,
    addRow,
    addFamily,
    setMembers,
    removeRow,
    fill,
    reset,
    read,
    filled: filledGuestRows(rows),
    dirty: rows.some((row) => !blank(row)),
  };
}

const NOUNS = {
  guest: { one: "guest", many: "guests", row: "Guest" },
  person: { one: "person", many: "people", row: "Group member" },
};

/**
 * The rows and their buttons. `children` goes with "Add another" and "Add a
 * family", such as "Add from contacts".
 */
export function GuestRowsFields({
  form,
  noun = "guest",
  busy,
  onSubmit,
  children,
}: {
  form: ReturnType<typeof useGuestRows>;
  noun?: keyof typeof NOUNS;
  busy: boolean;
  onSubmit: () => void;
  children?: ReactNode;
}) {
  const words = NOUNS[noun];
  const { rows, invalid, focusRowId } = form;
  return (
    <>
      {rows.map((row, index) => {
        // The first row has the fields' labels. Each row after it has a
        // heading with a button that takes it away.
        const first = index === 0;
        const errorFor = (field: "name" | "email") => (invalid?.id === row.id && invalid.field === field ? invalid.text : null);
        const named = row.members ? [] : parseHouseholdName(row.name);
        return (
          <View key={row.id} style={{ gap: spacing.sm }}>
            {first ? null : (
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
                  {row.members ? "Family" : `${words.row} ${index + 1}`}
                </Text>
                <IconButton
                  icon="close"
                  size={18}
                  accessibilityLabel={`Remove ${words.one} ${index + 1}`}
                  onPress={() => form.removeRow(row.id)}
                />
              </View>
            )}
            <Field
              label={first ? (row.members ? "Family name (optional)" : "Name") : undefined}
              placeholder={row.members ? "The Garcia family" : first ? undefined : "Name"}
              accessibilityLabel={first ? undefined : `${words.row} ${index + 1} name`}
              value={row.name}
              onChangeText={(value) => form.change(row.id, "name", value)}
              error={errorFor("name")}
              autoFocus={row.id === focusRowId}
              autoCapitalize="words"
              textContentType={row.members ? "none" : "name"}
            />
            <Field
              label={first ? "Email (optional)" : undefined}
              placeholder={first ? undefined : "Email (optional)"}
              accessibilityLabel={first ? undefined : `${words.row} ${index + 1} email`}
              value={row.email}
              onChangeText={(value) => form.change(row.id, "email", value)}
              error={errorFor("email")}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="emailAddress"
              returnKeyType="done"
              onSubmitEditing={onSubmit}
            />
            {row.phone ? (
              <Text variant="footnote" tone="tertiary">
                Phone: {formatPhone(row.phone)}
              </Text>
            ) : null}
            {named.length >= 2 ? (
              <Text variant="footnote" tone="tertiary">
                One invitation for {new Intl.ListFormat("en", { type: "conjunction" }).format(named)}.{" "}
                <Text
                  variant="footnote"
                  tone="tint"
                  accessibilityRole="button"
                  onPress={() => form.setMembers(row.id, named.map((name) => memberDraft(name)))}
                >
                  Edit people
                </Text>
              </Text>
            ) : null}
            {row.members ? (
              <>
                <FamilyMembersEditor members={row.members} onChange={(members) => form.setMembers(row.id, members)} focusFirst={row.family} />
                <Button
                  title="Make this one person"
                  size="small"
                  variant="ghost"
                  onPress={() => form.setMembers(row.id, null)}
                  style={{ alignSelf: "flex-start" }}
                />
              </>
            ) : null}
          </View>
        );
      })}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <Button title={`Add another ${words.one}`} icon="add" size="small" variant="secondary" disabled={busy} onPress={form.addRow} />
        <Button title="Add a family" icon="people" size="small" variant="secondary" disabled={busy} onPress={form.addFamily} />
        {children}
      </View>
      <Button
        title={form.filled > 1 ? `Add ${form.filled} ${words.many}` : "Add"}
        icon="personAdd"
        size="medium"
        loading={busy}
        onPress={onSubmit}
      />
    </>
  );
}
