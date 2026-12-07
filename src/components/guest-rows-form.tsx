"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Plus, UserPlus, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/base/input/input";
import { filledGuestRows, readGuestRows, type ParsedGuest } from "@/lib/guest-input";
import { parseHouseholdName } from "@/lib/households";
import { HouseholdMembersEditor, memberDraft, type MemberDraft } from "@/components/household-members-editor";
import { cx } from "@/lib/utils/cx";

interface Row {
  id: number;
  name: string;
  email: string;
  /** The people on a family's invitation, once the host opens them. Null reads them from the name. */
  members: MemberDraft[] | null;
  /** Started with "Add a family": the cursor goes to the first person. */
  family?: boolean;
}

const emptyRow = (id: number): Row => ({ id, name: "", email: "", members: null });
const familyRow = (id: number): Row => ({ id, name: "", email: "", members: [memberDraft(), memberDraft()], family: true });
const isBlank = (row: Row) => !row.name.trim() && !row.email.trim() && !row.members?.some((m) => m.name.trim() || m.email.trim());

/** What the form adds: guests on an event, or people in a group. */
const NOUNS = {
  guest: { one: "guest", many: "guests", row: "guest" },
  person: { one: "person", many: "people", row: "group member" },
};

/**
 * The add guests form on an event's guest list: a name and an optional email
 * on each row. "Add another guest" adds a row, so a host can add several
 * people in one go without pasting a list. Rows left blank are skipped
 * (readGuestRows in src/lib/guest-input.ts, which the phone app uses too).
 * A row can be a family: a name like "Maria & Luis Garcia" names its people,
 * "Add a family" starts one, and the people button lists them, kids included
 * (src/lib/households.ts). A group's page uses it too, to add people to the
 * group (`noun="person"`).
 */
export function GuestRowsForm({
  adding,
  onAdd,
  onInvalid,
  onDirtyChange,
  autoFocus = false,
  noun = "guest",
}: {
  adding: boolean;
  /** Put the cursor in the first name, for a form the host just opened. */
  autoFocus?: boolean;
  /** Adds the guests. Resolves true when they were added, to empty the form. */
  onAdd: (guests: ParsedGuest[]) => Promise<boolean>;
  /** A row needs fixing before anything is sent. */
  onInvalid: (message: string) => void;
  /** Something is typed and not added yet, for a warning before leaving. */
  onDirtyChange?: (dirty: boolean) => void;
  noun?: keyof typeof NOUNS;
}) {
  const words = NOUNS[noun];
  const nextId = useRef(1);
  const [rows, setRows] = useState<Row[]>(() => [emptyRow(0)]);
  const [invalid, setInvalid] = useState<{ id: number; field: "name" | "email" } | null>(null);
  const filled = filledGuestRows(rows);
  const dirty = rows.some((row) => !isBlank(row));
  useEffect(() => onDirtyChange?.(dirty), [dirty, onDirtyChange]);

  const change = (id: number, field: "name" | "email", value: string) => {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
    if (invalid?.id === id && invalid.field === field) setInvalid(null);
  };

  const addRow = () => {
    const id = nextId.current++;
    setRows((current) => [...current, emptyRow(id)]);
  };

  // A family's row: the last row when it's still empty, or a new one.
  const addFamily = () => {
    const last = rows[rows.length - 1];
    const id = nextId.current++;
    setRows((current) =>
      last && isBlank(last) && !last.members ? [...current.slice(0, -1), familyRow(id)] : [...current, familyRow(id)],
    );
    if (invalid?.id === last?.id) setInvalid(null);
  };

  const setMembers = (id: number, members: MemberDraft[] | null) =>
    setRows((current) => current.map((row) => (row.id === id ? { ...row, members } : row)));

  // Opens a row's people: the ones its name names, or the name and one more.
  const openFamily = (row: Row) => {
    const named = parseHouseholdName(row.name);
    const start = named.length >= 2 ? named : row.name.trim() ? [row.name.trim(), ""] : ["", ""];
    setMembers(row.id, start.map((name) => memberDraft(name)));
  };

  const removeRow = (id: number) => {
    setRows((current) => current.filter((row) => row.id !== id));
    if (invalid?.id === id) setInvalid(null);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const result = readGuestRows(
      rows.map((row) => ({
        name: row.name,
        email: row.email,
        members: row.members && row.members.map((m) => ({ name: m.name, kid: m.kid, email: m.email.trim() || null })),
      })),
    );
    if (result.guests === null) {
      setInvalid({ id: rows[result.row].id, field: result.field });
      onInvalid(result.error);
      return;
    }
    setInvalid(null);
    if (await onAdd(result.guests)) {
      const id = nextId.current++;
      setRows([emptyRow(id)]);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="mt-3 flex flex-col gap-3">
      {rows.map((row, index) => {
        const first = index === 0;
        // People read from the name, shown until the host opens them to edit.
        const named = row.members ? [] : parseHouseholdName(row.name);
        return (
          // On a phone each row's fields stack, so a line between rows keeps
          // each name with its email, and the buttons sit beside both.
          <div
            key={row.id}
            className={cx("flex flex-col gap-2", !first && "max-sm:border-t max-sm:border-secondary max-sm:pt-3")}
          >
            <div className="flex items-center gap-2 sm:items-end">
              <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:gap-3">
                {/* A guest's details, not the owner's, so no autofill. */}
                <Input
                  label={first ? (row.members ? "Family name (optional)" : "Name") : undefined}
                  aria-label={first ? undefined : `${capital(words.row)} ${index + 1} name`}
                  placeholder={row.members ? "The Garcia family" : first ? undefined : "Name"}
                  value={row.name}
                  onChange={(value) => change(row.id, "name", value)}
                  isInvalid={invalid?.id === row.id && invalid.field === "name"}
                  // A row the host just added: they're about to type in it.
                  // A family's goes to its first person instead.
                  autoFocus={row.family ? false : first ? autoFocus : true}
                  autoComplete="off"
                  enterKeyHint="next"
                  className="sm:flex-1"
                  maxLength={100}
                />
                <Input
                  label={first ? "Email (optional)" : undefined}
                  aria-label={first ? undefined : `${capital(words.row)} ${index + 1} email`}
                  placeholder={first ? undefined : "Email (optional)"}
                  type="email"
                  value={row.email}
                  onChange={(value) => change(row.id, "email", value)}
                  isInvalid={invalid?.id === row.id && invalid.field === "email"}
                  autoComplete="off"
                  enterKeyHint="done"
                  className="sm:flex-1"
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={
                  row.members ? `Make ${words.row} ${index + 1} one person` : `Add family members to ${words.row} ${index + 1}`
                }
                aria-pressed={Boolean(row.members)}
                onClick={() => (row.members ? setMembers(row.id, null) : openFamily(row))}
                className={cx("size-10 shrink-0", row.members && "bg-brand-primary text-brand-secondary")}
              >
                <Users className="size-4" />
              </Button>
              {rows.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove row ${index + 1}`}
                  onClick={() => removeRow(row.id)}
                  className="size-10 shrink-0"
                >
                  <X className="size-4" />
                </Button>
              )}
            </div>
            {named.length >= 2 && (
              <p className="text-sm text-tertiary">
                One invitation for {new Intl.ListFormat("en", { type: "conjunction" }).format(named)}.{" "}
                <button
                  type="button"
                  onClick={() => openFamily(row)}
                  className="cursor-pointer font-medium text-brand-secondary underline-offset-2 hover:underline"
                >
                  Edit people
                </button>
              </p>
            )}
            {row.members && (
              <div className="rounded-xl bg-secondary p-3">
                <HouseholdMembersEditor
                  members={row.members}
                  onChange={(members) => setMembers(row.id, members)}
                  focusFirst={row.family}
                  label={noun === "guest" ? undefined : "People in this family"}
                />
              </div>
            )}
          </div>
        );
      })}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={adding}>
          <span className="inline-flex items-center gap-1.5">
            {adding ? <Loader2 className="size-4 animate-spin" /> : <UserPlus className="size-4" />}
            {filled > 1 ? `Add ${filled} ${words.many}` : "Add"}
          </span>
        </Button>
        <Button type="button" variant="outline" onClick={addRow} disabled={adding}>
          <span className="inline-flex items-center gap-1.5">
            <Plus className="size-4" />
            Add another {words.one}
          </span>
        </Button>
        <Button type="button" variant="outline" onClick={addFamily} disabled={adding}>
          <span className="inline-flex items-center gap-1.5">
            <Users className="size-4" />
            Add a family
          </span>
        </Button>
      </div>
    </form>
  );
}

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
