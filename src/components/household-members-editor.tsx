"use client";

import { useRef } from "react";
import { Baby, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/base/input/input";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { MAX_MEMBERS, MAX_MEMBER_NAME_LENGTH } from "@/lib/households";

/** A person being typed in: `key` for React, `id` once they're saved on the guest. */
export interface MemberDraft {
  key: string;
  id?: string;
  name: string;
  kid: boolean;
}

let draftKey = 0;
export function memberDraft(name = "", kid = false, id?: string): MemberDraft {
  draftKey += 1;
  return { key: `d${draftKey}`, id, name, kid };
}

/**
 * The people on one family's invitation, for the host to type: a name for
 * each, whether they're a kid, and buttons to add a person or a kid. The add
 * guests form and the guest dialog both use it (src/lib/households.ts).
 */
export function HouseholdMembersEditor({
  members,
  onChange,
  label = "People on this invitation",
}: {
  members: MemberDraft[];
  onChange: (members: MemberDraft[]) => void;
  label?: string;
}) {
  // The person just added gets the cursor.
  const focusKey = useRef<string | null>(null);
  const full = members.length >= MAX_MEMBERS;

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
          <li key={member.key} className="flex items-center gap-2">
            <Input
              aria-label={`Person ${index + 1} name`}
              placeholder={member.kid ? "Kid's name" : "Name"}
              value={member.name}
              onChange={(name) => change(member.key, { name })}
              autoFocus={focusKey.current === member.key}
              autoComplete="off"
              maxLength={MAX_MEMBER_NAME_LENGTH}
              className="min-w-0 flex-1"
            />
            <Checkbox
              label="Kid"
              isSelected={member.kid}
              onChange={(kid) => change(member.key, { kid })}
              className="shrink-0"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Remove ${member.name.trim() || `person ${index + 1}`}`}
              onClick={() => onChange(members.filter((m) => m.key !== member.key))}
              className="size-10 shrink-0"
            >
              <X className="size-4" />
            </Button>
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
            Add a kid
          </span>
        </Button>
      </div>
    </fieldset>
  );
}
