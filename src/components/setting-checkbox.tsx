"use client";

import { useState } from "react";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { SavedStatus, useSavedFlash } from "@/components/saved-status";
import { noAnswer } from "@/lib/action-answer";

/**
 * A checkbox for one setting that saves as soon as it changes, then shows
 * "Saved". If the save fails, it goes back and says why.
 */
export function SettingCheckbox({
  initial,
  label,
  hint,
  save,
}: {
  initial: boolean;
  label: string;
  hint?: string;
  save: (on: boolean) => Promise<{ error?: string | null } | undefined | void>;
}) {
  const [on, setOn] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, flashSaved] = useSavedFlash();

  async function change(next: boolean) {
    setOn(next);
    setSaving(true);
    setError("");
    let failed = "";
    try {
      const result = await save(next);
      failed = result?.error ?? "";
    } catch (thrown) {
      failed = noAnswer(thrown, "That didn't save. Try again.");
    }
    if (failed) {
      setOn(!next);
      setError(failed);
    } else {
      flashSaved();
    }
    setSaving(false);
  }

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-start justify-between gap-x-3">
        <Checkbox isSelected={on} isReadOnly={saving} onChange={change} label={label} hint={hint} />
        <SavedStatus show={saved} />
      </div>
      {error && <p className="text-sm text-error-primary">{error}</p>}
    </div>
  );
}
