"use client";

import { useRef, useState } from "react";
import { Baby, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/base/input/input";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { cx } from "@/lib/utils/cx";
import { MAX_FAMILY, MAX_PERSON_NAME_LENGTH } from "@/lib/households";

/** A person being typed in: `key` for React, `id` once they're saved. */
export interface MemberDraft {
  key: string;
  id?: string;
  name: string;
  kid: boolean;
  /** Their own email address, or "". */
  email: string;
}

let draftKey = 0;
export function memberDraft(name = "", kid = false, id?: string, email = ""): MemberDraft {
  draftKey += 1;
  return { key: `d${draftKey}`, id, name, kid, email };
}

/** The people as the server takes them, each with their own address or null. */
export function membersToSend(drafts: MemberDraft[]): { id?: string; name: string; kid: boolean; email: string | null }[] {
  return drafts
    .filter((d) => d.name.trim())
    .map((d) => ({ id: d.id, name: d.name.trim(), kid: d.kid, email: d.email.trim().toLowerCase() || null }));
}

/**
 * A family's people, for the host to type: a name for each, whether they're
 * a kid, their own email, and buttons to add a person or a kid. Each becomes
 * their own guest (src/lib/households.ts). The add guests form, the guest
 * dialog and a group's page use it.
 *
 * Removing someone already saved asks first, in the row. Someone just typed
 * in goes at once.
 */
export function HouseholdMembersEditor({
  members,
  onChange,
  label = "Family",
  focusFirst = false,
}: {
  members: MemberDraft[];
  onChange: (members: MemberDraft[]) => void;
  label?: string;
  /** Put the cursor in the first person's name, for a family the host just started. */
  focusFirst?: boolean;
}) {
  // The person just added gets the cursor.
  const focusKey = useRef<string | null>(focusFirst ? (members[0]?.key ?? null) : null);
  const full = members.length >= MAX_FAMILY;
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const remove = (key: string) => {
    setConfirmKey(null);
    onChange(members.filter((m) => m.key !== key));
  };

  const change = (key: string, patch: Partial<MemberDraft>) =>
    onChange(members.map((m) => (m.key === key ? { ...m, ...patch } : m)));
  const add = (kid: boolean) => {
    const draft = memberDraft("", kid);
    focusKey.current = draft.key;
    onChange([...members, draft]);
  };

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 text-sm font-medium text-secondary">{label}</legend>
      <ul className="flex flex-col gap-2">
        {members.map((member, index) => (
          <li key={member.key} className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <Input
                aria-label={`Person ${index + 1} name`}
                placeholder={member.kid ? "Child's name" : "Name"}
                value={member.name}
                onChange={(name) => change(member.key, { name })}
                autoFocus={focusKey.current === member.key}
                autoComplete="off"
                maxLength={MAX_PERSON_NAME_LENGTH}
                className="min-w-0 flex-1"
              />
              <Checkbox
                label="Child"
                isSelected={member.kid}
                onChange={(kid) => change(member.key, { kid })}
                className="shrink-0"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Remove ${member.name.trim() || `person ${index + 1}`}`}
                onClick={() => (member.id ? setConfirmKey(member.key) : remove(member.key))}
                className="size-10 shrink-0"
              >
                <X className="size-4" />
              </Button>
            </div>
            <Input
              aria-label={`Person ${index + 1} email`}
              placeholder="Email (optional)"
              type="email"
              value={member.email}
              onChange={(email) => change(member.key, { email })}
              autoComplete="off"
              maxLength={254}
              className="min-w-0"
            />
            {confirmKey === member.key && (
              <div role="group" aria-label={`Remove ${member.name.trim() || "this person"}?`} className="flex flex-wrap items-center gap-3 text-sm">
                <span className="text-primary">Remove {member.name.trim() || "this person"}?</span>
                <button
                  type="button"
                  onClick={() => remove(member.key)}
                  className="cursor-pointer font-medium text-error-primary hover:underline max-sm:min-h-11"
                >
                  Remove
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmKey(null)}
                  className="cursor-pointer font-medium text-tertiary hover:underline max-sm:min-h-11"
                >
                  Keep
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => add(false)} disabled={full}>
          <span className="inline-flex items-center gap-1.5">
            <UserPlus className="size-4" />
            Add a person
          </span>
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => add(true)} disabled={full}>
          <span className="inline-flex items-center gap-1.5">
            <Baby className="size-4" />
            Add a child
          </span>
        </Button>
      </div>
    </fieldset>
  );
}
