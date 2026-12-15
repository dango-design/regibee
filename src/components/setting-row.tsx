"use client";

// Pieces for settings that people rarely change, like a list's date, who can
// open it, how long a gift is held or its zip code. Each shows as a row with
// its value as plain text and a Change button, which opens a dialog to change
// it. The phone app shows the same settings as rows that open a sheet.
//
// The save rule, the same on the website and in the app: a control that sets
// one value saves as soon as it changes and says "Saved"; a group of text
// fields has one Save; leaving with unsaved text asks first
// (src/components/unsaved-changes-warning.tsx).

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Check, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { noAnswer } from "@/lib/action-answer";
import { cx } from "@/lib/utils/cx";

export type SaveStatus = "idle" | "saving" | "saved";

/**
 * The state of a setting that saves as soon as it changes. `run` saves, shows
 * "Saving…" and then "Saved" for two seconds, or the error, and says whether
 * it worked.
 */
export function useSaveStatus() {
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [error, setError] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  async function run(save: () => Promise<{ error?: string | null } | undefined | void>): Promise<boolean> {
    if (timer.current) clearTimeout(timer.current);
    setError("");
    setStatus("saving");
    let message = "";
    try {
      const result = await save();
      message = result?.error ?? "";
    } catch (thrown) {
      message = noAnswer(thrown, "We couldn't save that. Try again.");
    }
    if (message) {
      setError(message);
      setStatus("idle");
      return false;
    }
    setStatus("saved");
    timer.current = setTimeout(() => setStatus("idle"), 2000);
    return true;
  }

  return { status, error, run, saving: status === "saving" };
}

/** "Saving…", "Saved" or the error, under a setting that saves at once. Says nothing otherwise. */
export function SaveNote({ status, error, className }: { status: SaveStatus; error?: string; className?: string }) {
  return (
    <p aria-live="polite" className={cx("min-h-5 text-sm", error ? "text-error-primary" : "text-tertiary", className)}>
      {error || (status === "saving" ? "Saving…" : status === "saved" ? "Saved" : "")}
    </p>
  );
}

/**
 * A setting shown as its value, with a Change button that opens a dialog.
 * `children` is the dialog's content, given a way to close it.
 */
export function SettingRow({
  label,
  value,
  icon: Icon,
  hint,
  open,
  onOpenChange,
  children,
}: {
  label: string;
  /** The value now, in words: "Anyone with the link", "24 hours", "Not set". */
  value: ReactNode;
  icon?: LucideIcon;
  /** A short line under the row. */
  hint?: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  const labelId = useId();
  return (
    <div>
      <div className="flex min-h-14 items-center gap-3 rounded-lg border border-secondary px-4 py-2.5">
        {/* On a phone the icon gives its room to the value, which wraps rather than being cut short. */}
        {Icon && <Icon aria-hidden="true" className="size-4 shrink-0 text-fg-quaternary max-sm:hidden" />}
        <div className="min-w-0 flex-1">
          <p id={labelId} className="text-sm text-tertiary">
            {label}
          </p>
          <p className="text-sm font-medium break-words text-primary">{value}</p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-describedby={labelId}
          aria-label={`Change ${label.toLowerCase()}`}
          onClick={() => onOpenChange(true)}
        >
          Change
        </Button>
      </div>
      {hint && <p className="mt-1.5 text-sm text-tertiary">{hint}</p>}
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{label}</DialogTitle>
          </DialogHeader>
          {children}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export interface Choice<T extends string> {
  value: T;
  label: string;
  description?: string;
  icon?: LucideIcon;
}

/**
 * Choices to pick one from, each with its label, an optional icon and
 * meaning, and a check on the current one. Picking one calls `onChoose`
 * at once; the setting saves then.
 */
export function ChoiceList<T extends string>({
  label,
  choices,
  value,
  onChoose,
  disabled = false,
}: {
  /** What screen readers call the group. */
  label: string;
  choices: Choice<T>[];
  value: T;
  onChoose: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-col divide-y divide-secondary overflow-hidden rounded-lg border border-secondary">
      {choices.map((choice) => {
        const selected = choice.value === value;
        const Icon = choice.icon;
        return (
          <button
            key={choice.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChoose(choice.value)}
            className={cx(
              "flex min-h-12 w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition outline-focus-ring focus-visible:outline-2 focus-visible:-outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60",
              selected ? "bg-brand-primary" : "hover:bg-primary_hover",
            )}
          >
            {Icon && (
              <Icon aria-hidden="true" className={cx("size-4 shrink-0", selected ? "text-brand-secondary" : "text-fg-quaternary")} />
            )}
            <span className="min-w-0 flex-1">
              <span className={cx("block text-sm text-primary", selected && "font-semibold")}>{choice.label}</span>
              {choice.description && <span className="block text-sm text-tertiary">{choice.description}</span>}
            </span>
            {selected && <Check aria-hidden="true" className="size-4 shrink-0 text-brand-secondary" />}
          </button>
        );
      })}
    </div>
  );
}
