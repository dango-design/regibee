// The add form on an event's guest list and a group's screen: a name and an
// optional email on each row, a phone number too on an event's, and "Add a family" for one invitation with
// several people (src/lib/households.ts). The website's GuestRowsForm
// (src/components/guest-rows-form.tsx), with the same rules
// (readGuestRows in src/lib/guest-input.ts).

import { type ReactNode, useRef, useState } from "react";
import { View } from "react-native";

import type { GuestRowField, ParsedGuest } from "@shared/guest-input";
import { filledGuestRows, readGuestRows } from "@shared/guest-input";
import { parseHouseholdName } from "@shared/households";
import { cleanPhone, editedPhone, formatPhone, MAX_PHONE_LENGTH } from "@shared/text-invites";

import { FamilyMembersEditor, memberDraft, type MemberDraft } from "@/components/event/family-members";
import { Button, Field, haptic, IconButton, Text } from "@/components/ui";
import { spacing } from "@/lib/theme";

export interface GuestRowDraft {
  id: number;
  name: string;
  email: string;
  /** For texting a guest their link. Stays "" for a group, which has no phone field. */
  phone: string;
  /**
   * The number from a picked contact, cleaned. The phone box shows it with
   * formatPhone, which hides a +1, so the row saves this one unless the host
   * changes the digits (editedPhone).
   */
  contactPhone?: string | null;
  /** The people on a family's invitation, once the host lists them. Null reads them from the name. */
  members: MemberDraft[] | null;
  /** Started with "Add a family": the cursor goes to the first person. */
  family?: boolean;
}

const blank = (row: GuestRowDraft) =>
  !row.name.trim() && !row.email.trim() && !row.phone.trim() && !row.members?.some((m) => m.name.trim() || m.email.trim());

/** The form's rows, and what can be done to them. */
export function useGuestRows() {
  const nextId = useRef(1);
  const [rows, setRows] = useState<GuestRowDraft[]>(() => [{ id: 0, name: "", email: "", phone: "", members: null }]);
  const [invalid, setInvalid] = useState<{ id: number; field: GuestRowField; text: string } | null>(null);
  // The row the host just added, to type in next.
  const [focusRowId, setFocusRowId] = useState<number | null>(null);

  function change(id: number, field: GuestRowField, value: string) {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
    if (invalid?.id === id && invalid.field === field) setInvalid(null);
  }

  function addRow() {
    const id = nextId.current++;
    setRows((current) => [...current, { id, name: "", email: "", phone: "", members: null }]);
    setFocusRowId(id);
  }

  /** A family's row: the last row when it's still empty, or a new one. */
  function addFamily() {
    const id = nextId.current++;
    const row: GuestRowDraft = { id, name: "", email: "", phone: "", members: [memberDraft(), memberDraft()], family: true };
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

  /**
   * Puts a contact in the first empty row, or a new row, for the host to check
   * and add. Pass the contact's number as the phone has it, or null.
   */
  function fill(name: string, email: string, contact: string | null) {
    setInvalid(null);
    const cleaned = contact ? cleanPhone(contact) : null;
    const contactPhone = cleaned && cleaned !== "invalid" ? cleaned : null;
    // A US number shows as "(415) 555-0134". Any other goes in as the contact
    // has it, including one cleanPhone can't read, for the host to fix.
    const us = contactPhone && formatPhone(contactPhone) !== contactPhone;
    const phone = us ? formatPhone(contactPhone) : (contact ?? "");
    setRows((current) => {
      const empty = current.find((row) => blank(row) && !row.members);
      const filled = { name, email, phone, contactPhone };
      if (empty) return current.map((row) => (row.id === empty.id ? { ...row, ...filled } : row));
      return [...current, { id: nextId.current++, ...filled, members: null }];
    });
  }

  function reset() {
    setRows([{ id: nextId.current++, name: "", email: "", phone: "", members: null }]);
    setInvalid(null);
  }

  /** The guests to add, or null after pointing at a row to fix. */
  function read(): ParsedGuest[] | null {
    const typed = rows.map((row) => ({
      name: row.name,
      email: row.email,
      phone: row.contactPhone ? (editedPhone(row.phone, row.contactPhone) ?? "") : row.phone,
      members: row.members && row.members.map((m) => ({ name: m.name, kid: m.kid, email: m.email.trim() || null })),
    }));
    const result = readGuestRows(typed);
    if (result.guests === null) {
      haptic("warning");
      setInvalid({ id: rows[result.row].id, field: result.field, text: result.error });
      return null;
    }
    setInvalid(null);
    return result.guests;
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
        const errorFor = (field: GuestRowField) => (invalid?.id === row.id && invalid.field === field ? invalid.text : null);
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
            {noun === "guest" ? (
              <Field
                label={first ? "Phone (optional)" : undefined}
                placeholder={first ? undefined : "Phone (optional)"}
                accessibilityLabel={first ? undefined : `${words.row} ${index + 1} phone`}
                value={row.phone}
                onChangeText={(value) => form.change(row.id, "phone", value)}
                error={errorFor("phone")}
                keyboardType="phone-pad"
                textContentType="telephoneNumber"
                maxLength={MAX_PHONE_LENGTH}
              />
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
