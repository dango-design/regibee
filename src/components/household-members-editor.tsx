"use client";

import { useRef, useState } from "react";
import { Baby, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/base/input/input";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { cx } from "@/lib/utils/cx";
import { MAX_MEMBERS, MAX_MEMBER_NAME_LENGTH } from "@/lib/households";
import { MEMBER_EMAIL_LABELS, type HostMember, type MemberEmailState } from "@/lib/family-emails";

/** A person being typed in: `key` for React, `id` once they're saved on the guest. */
export interface MemberDraft {
  key: string;
  id?: string;
  name: string;
  kid: boolean;
  /** Their own email address, or "" (src/lib/family-emails.ts). */
  email: string;
  /** How their saved address is doing, until the host changes it. */
  emailState?: MemberEmailState | null;
}

let draftKey = 0;
export function memberDraft(name = "", kid = false, id?: string, email = "", emailState: MemberEmailState | null = null): MemberDraft {
  draftKey += 1;
  return { key: `d${draftKey}`, id, name, kid, email, emailState };
}

/** A saved person as a draft, with their own address. */
export function draftFromMember(member: HostMember): MemberDraft {
  return memberDraft(member.name, Boolean(member.kid), member.id, member.email ?? "", member.email_state ?? null);
}

/** The people as the server takes them, each with their own address or null. */
export function membersToSend(drafts: MemberDraft[]): { id?: string; name: string; kid: boolean; email: string | null }[] {
  return drafts
    .filter((d) => d.name.trim())
    .map((d) => ({ id: d.id, name: d.name.trim(), kid: d.kid, email: d.email.trim().toLowerCase() || null }));
}

const STATE_STYLES: Record<MemberEmailState, string> = {
  opened: "text-success-primary",
  delivered: "text-tertiary",
  bounced: "text-error-primary",
  stopped: "text-error-primary",
};

/**
 * The people on one family's invitation, for the host to type: a name for
 * each, whether they're a kid, their own email if they want a copy, and
 * buttons to add a person or a kid. The add guests form and the guest dialog
 * both use it (src/lib/households.ts, src/lib/family-emails.ts).
 *
 * Removing someone already saved on the guest asks first, in the row, since
 * their answer and their address go with them. Someone just typed in goes at
 * once.
 */
export function HouseholdMembersEditor({
  members,
  onChange,
  label = "People on this invitation",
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
  const full = members.length >= MAX_MEMBERS;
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
                onClick={() => (member.id ? setConfirmKey(member.key) : remove(member.key))}
                className="size-10 shrink-0"
              >
                <X className="size-4" />
              </Button>
            </div>
            <Input
              aria-label={`Person ${index + 1} email`}
              placeholder="Their own email (optional)"
              type="email"
              value={member.email}
              // A new address hasn't been sent anything yet.
              onChange={(email) => change(member.key, { email, emailState: null })}
              autoComplete="off"
              maxLength={254}
              className="min-w-0"
            />
            {confirmKey === member.key && (
              <div role="group" aria-label={`Remove ${member.name.trim() || "this person"}?`} className="flex flex-wrap items-center gap-3 text-sm">
                <span className="text-primary">Remove {member.name.trim() || "this person"} from the invitation?</span>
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
            {member.emailState && (
              <p className={cx("text-xs", STATE_STYLES[member.emailState])}>{MEMBER_EMAIL_LABELS[member.emailState]}</p>
            )}
          </li>
        ))}
      </ul>
      {members.some((m) => m.email.trim()) && (
        <p className="text-sm text-tertiary">Each of these gets a copy of every email to the family.</p>
      )}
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
