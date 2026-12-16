"use client";

import { useEffect, useState } from "react";
import { Check, ChevronDown, Globe, Lock, MessageCircle, UserCheck, Users, type LucideIcon } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { noAnswer } from "@/lib/action-answer";
import type { AudienceIcon, AudienceOption } from "@/lib/audience-icons";
import { cx } from "@/lib/utils/cx";

// The "who sees this" button: an icon in the top right of a section's header,
// or an icon with its label in a row. It opens a dialog with the choices,
// each with its icon, label and what it means, and a check on the current
// one. The phone app's AudienceButton (mobile/src/components/audience-button.tsx)
// does the same with a sheet. The words are in src/lib/audience-icons.ts.

export const AUDIENCE_ICONS: Record<AudienceIcon, LucideIcon> = {
  lock: Lock,
  users: Users,
  "user-check": UserCheck,
  globe: Globe,
  message: MessageCircle,
};

/**
 * What picking a choice does. Return a promise to save straight away: the
 * button shows "Saved" when it resolves, or the error it resolves with. Return
 * nothing when the choice is saved later, such as with a form's Save.
 */
export type AudienceChange<T extends string> = (value: T) => Promise<{ error?: string | null } | void> | void;

export function AudienceButton<T extends string>({
  value,
  options,
  title,
  ariaLabel,
  note,
  onChange,
  showLabel = false,
  small = false,
  savesOnChange = true,
  className,
}: {
  value: T;
  options: AudienceOption<T>[];
  /** The dialog's title, such as "Who can see your birthday?". */
  title: string;
  /** The button's name for screen readers, such as "Who sees your birthday: Followers". */
  ariaLabel: string;
  /** Said once under the choices. */
  note?: string;
  onChange: AudienceChange<T>;
  /** Shows the choice's label next to its icon, for a row with no room for a hint. */
  showLabel?: boolean;
  /** With `showLabel`, a shorter pill that fits beside a field's label. */
  small?: boolean;
  /**
   * Whether a pick saves straight away. Without it, there's no "Saved" and
   * no live region, for a choice a form's Save saves later.
   */
  savesOnChange?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  // The choice being saved, shown until the save is done.
  const [pending, setPending] = useState<T | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), 2000);
    return () => clearTimeout(timer);
  }, [saved]);

  const shown = pending ?? value;
  const current = options.find((option) => option.value === shown) ?? options[0];
  const Icon = AUDIENCE_ICONS[current?.icon ?? "lock"];

  const pick = async (next: T) => {
    setOpen(false);
    if (next === value) return;
    setError("");
    setSaved(false);
    const result = onChange(next);
    if (!(result instanceof Promise)) return;
    setPending(next);
    try {
      const outcome = await result;
      if (outcome && outcome.error) setError(outcome.error);
      else setSaved(true);
    } catch (thrown) {
      setError(noAnswer(thrown, "That didn't save. Try again."));
    }
    setPending(null);
  };

  return (
    <span className={cx("inline-flex flex-wrap items-center justify-end gap-x-2 gap-y-1", className)}>
      {savesOnChange && (
        <span role="status" className="inline-flex items-center gap-1 text-sm text-tertiary">
          {saved && (
            <>
              <Check className="size-4" aria-hidden />
              Saved
            </>
          )}
        </span>
      )}
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={pending !== null}
        onClick={() => setOpen(true)}
        className={cx(
          "inline-flex shrink-0 cursor-pointer items-center justify-center text-tertiary outline-focus-ring transition hover:bg-primary_hover hover:text-secondary focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-wait disabled:opacity-60",
          showLabel
            ? small
              ? "h-7 gap-1 rounded-md border border-primary px-2 text-xs font-medium text-secondary"
              : "h-9 gap-1.5 rounded-lg border border-primary px-2.5 text-sm font-medium text-secondary"
            : "size-9 rounded-full",
        )}
      >
        <Icon className={showLabel && small ? "size-3.5" : "size-4.5"} aria-hidden />
        {showLabel && (
          <>
            <span>{current?.label}</span>
            <ChevronDown className={cx(small ? "size-3.5" : "size-4", "text-quaternary")} aria-hidden />
          </>
        )}
      </button>
      {error && (
        <span role="alert" className="basis-full text-right text-sm text-error-primary">
          {error}
        </span>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="gap-3 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="pr-8 leading-snug">{title}</DialogTitle>
          </DialogHeader>
          <div role="radiogroup" aria-label={title} className="-mx-2 flex flex-col">
            {options.map((option) => {
              const OptionIcon = AUDIENCE_ICONS[option.icon];
              const selected = option.value === shown;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={option.disabled}
                  onClick={() => pick(option.value)}
                  className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-2.5 text-left outline-focus-ring hover:bg-primary_hover focus-visible:outline-2 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                >
                  <span
                    className={cx(
                      "flex size-9 shrink-0 items-center justify-center rounded-full",
                      selected ? "bg-brand-secondary text-brand-secondary" : "bg-secondary text-tertiary",
                      option.disabled && "opacity-50",
                    )}
                  >
                    <OptionIcon className="size-4.5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className={cx(
                        "block text-sm font-medium",
                        option.disabled ? "text-disabled" : "text-primary",
                      )}
                    >
                      {option.label}
                    </span>
                    <span className="block text-sm text-tertiary">{option.detail}</span>
                  </span>
                  {selected && <Check className="size-5 shrink-0 text-brand-secondary" aria-hidden />}
                </button>
              );
            })}
          </div>
          {note && <p className="text-sm text-tertiary">{note}</p>}
        </DialogContent>
      </Dialog>
    </span>
  );
}
