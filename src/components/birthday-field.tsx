"use client";

import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SelectField } from "@/components/base/select/select-field";
import { MONTH_OPTIONS, daysInMonth, formatBirthday, type MonthDay } from "@/lib/gift-profile";

// A birthday, shown as text in a row: "March 14 ›". A click opens a small
// dialog with the month and day, Done, and Remove birthday. The phone app's
// BirthdayRow (mobile/src/components/birthday-sheet.tsx) does the same with
// wheels in a sheet.

export function BirthdayField({
  value,
  onChange,
  label,
  disabled,
}: {
  value: MonthDay | null;
  /** Runs with the new birthday, or null to remove it. */
  onChange: (value: MonthDay | null) => void;
  /** "Birthday", or "Toto's birthday" for a child's list. */
  label: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState("");
  const [day, setDay] = useState("");

  const openDialog = () => {
    setMonth(value ? String(value.month) : "");
    setDay(value ? String(value.day) : "");
    setOpen(true);
  };

  const days = month ? daysInMonth(Number(month)) : 31;
  const dayOptions = Array.from({ length: days }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }));
  const ready = Boolean(month && day);

  const done = () => {
    setOpen(false);
    if (!ready) return;
    const next = { month: Number(month), day: Number(day) };
    if (next.month !== value?.month || next.day !== value?.day) onChange(next);
  };

  return (
    <>
      <button
        type="button"
        onClick={openDialog}
        disabled={disabled}
        aria-label={`${label}: ${value ? formatBirthday(value) : "not added"}. Change`}
        className="flex h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-lg border border-primary bg-primary px-3.5 text-left text-md shadow-xs outline-focus-ring hover:bg-primary_hover focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed"
      >
        <span className={value ? "text-primary" : "text-placeholder"}>
          {value ? formatBirthday(value) : "Add a birthday"}
        </span>
        <ChevronRight className="size-4 shrink-0 text-quaternary" aria-hidden />
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{label}</DialogTitle>
          </DialogHeader>
          <div className="flex gap-3">
            <SelectField
              label="Month"
              value={month}
              onChange={(next) => {
                setMonth(next);
                if (day && Number(day) > daysInMonth(Number(next))) setDay("");
              }}
              placeholder="Month"
              options={MONTH_OPTIONS.map((option) => ({ value: String(option.value), label: option.label }))}
              className="min-w-0 flex-[2]"
            />
            <SelectField
              label="Day"
              value={day}
              onChange={setDay}
              placeholder="Day"
              options={dayOptions}
              className="min-w-0 flex-1"
            />
          </div>
          <DialogFooter className="sm:justify-between">
            {value ? (
              <Button
                type="button"
                variant="ghost"
                className="text-error-primary"
                onClick={() => {
                  setOpen(false);
                  onChange(null);
                }}
              >
                Remove birthday
              </Button>
            ) : (
              <span />
            )}
            <Button type="button" onClick={done} disabled={!ready}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
