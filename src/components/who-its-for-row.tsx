"use client";

// "Who it's for" on a list's Settings page: the name guests read on the list
// and in their emails, like "Maya won't see your gift." It shows as a row,
// since people rarely change it, and a dialog changes it. On a wishlist the
// owner keeps for themselves it starts as their own name (namesItsOwner in
// src/lib/registry-copy.ts). If the owner types "me", the dialog says guests
// read this name and offers theirs. The phone app does the same
// (mobile/src/app/registry/[id]/settings/details.tsx).

import { useState } from "react";
import { UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/base/input/input";
import { SaveNote, SettingRow, useSaveStatus } from "@/components/setting-row";
import { meansSelf, SELF_NAME_WORDS } from "@/lib/registry-copy";

export function WhoItsForRow({
  label,
  placeholder,
  value,
  ownerName,
  catchesSelf,
  onSave,
}: {
  label: string;
  placeholder: string;
  /** The name as saved, or "" for none. */
  value: string;
  /** The owner's account name, which an empty field starts as. */
  ownerName: string | null;
  /** The owner, on a wishlist they keep for themselves: "me" offers their name. */
  catchesSelf: boolean;
  /** Saves the name and gives back what was saved, or an error. */
  onSave: (names: string) => Promise<{ error: string } | { error: null; saved: string }>;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  // Set while the dialog asks about a typed "me".
  const [askingAbout, setAskingAbout] = useState<string | null>(null);
  const [error, setError] = useState("");
  const status = useSaveStatus();

  async function save(names: string) {
    setError("");
    const ok = await status.run(async () => {
      const result = await onSave(names);
      if (result.error !== null) setError(result.error);
      return { error: result.error };
    });
    if (ok) {
      setAskingAbout(null);
      setOpen(false);
    }
  }

  function submit() {
    if (catchesSelf && meansSelf(draft)) {
      if (ownerName) setAskingAbout(draft);
      else setError(SELF_NAME_WORDS.noName);
      return;
    }
    void save(draft);
  }

  return (
    <div>
      <SettingRow
        label={label}
        value={value || "Not set"}
        icon={UserRound}
        open={open}
        onOpenChange={(next) => {
          if (next) {
            // An empty one starts with the owner's name, where that's the default.
            setDraft(value || (catchesSelf && ownerName) || "");
            setAskingAbout(null);
            setError("");
          }
          setOpen(next);
        }}
      >
        {askingAbout !== null && ownerName ? (
          <div className="space-y-4">
            <div className="space-y-1">
              <p className="text-md font-semibold text-primary">{SELF_NAME_WORDS.title}</p>
              <p className="text-sm text-tertiary">{SELF_NAME_WORDS.body(ownerName)}</p>
            </div>
            {error && <p className="text-sm text-error-primary">{error}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setAskingAbout(null)} disabled={status.saving}>
                {SELF_NAME_WORDS.cancel}
              </Button>
              <Button type="button" onClick={() => void save(ownerName)} disabled={status.saving}>
                {status.saving ? "Saving..." : SELF_NAME_WORDS.confirm(ownerName)}
              </Button>
            </div>
          </div>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <Input label={label} placeholder={placeholder} value={draft} onChange={setDraft} autoFocus />
            {error && <p className="text-sm text-error-primary">{error}</p>}
            <div className="flex justify-end">
              <Button type="submit" disabled={status.saving || draft.trim() === value}>
                {status.saving ? "Saving..." : "Save"}
              </Button>
            </div>
          </form>
        )}
      </SettingRow>
      <SaveNote status={status.status} className="mt-1" />
    </div>
  );
}
