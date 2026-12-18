"use client";

import { useState, type ReactNode, type Ref } from "react";
import { Check, Copy, Pencil } from "lucide-react";
import { cx } from "@/lib/utils/cx";

const ROW_BUTTON = cx(
  "flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-quaternary outline-focus-ring",
  "hover:bg-secondary hover:text-primary focus-visible:outline-2 max-sm:size-10",
);
// The buttons show when the pointer is over the row, or the keyboard is in it,
// so the details read as plain text the rest of the time. A touch screen has
// no pointer to hover with, so there they stay.
export const ON_HOVER = cx(
  "opacity-0 transition-opacity duration-100",
  "group-has-focus-visible/row:opacity-100 group-hover/row:opacity-100 [@media(hover:none)]:opacity-100",
);

/**
 * A detail of the event, like its date, with a button to copy it and one to
 * change it. Either can be left out. Both show on hover.
 */
export function DetailRow({
  children,
  copy,
  edit,
  note,
  className,
}: {
  children: ReactNode;
  /** What the copy button copies, and its name: "Copy date". */
  copy?: { text: string; label: string } | null;
  /** What the edit button does, and its name: "Edit date". */
  edit?: { onClick: () => void; label: string; ref?: Ref<HTMLButtonElement> } | null;
  /** Shown before the buttons, such as "Saved". */
  note?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("group/row -mx-2 flex items-start gap-2 rounded-lg px-2 py-1.5 hover:bg-primary_hover", className)}>
      <div className="min-w-0 flex-1 py-0.5">{children}</div>
      {note}
      {(copy || edit) && (
        <div className="flex shrink-0 items-center gap-0.5">
          {copy && <CopyButton {...copy} />}
          {edit && (
            <button
              ref={edit.ref}
              type="button"
              aria-label={edit.label}
              title={edit.label}
              onClick={edit.onClick}
              className={cx(ROW_BUTTON, ON_HOVER)}
            >
              <Pencil aria-hidden="true" className="size-4" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={copied ? "Copied" : label}
      title={label}
      className={cx(ROW_BUTTON, ON_HOVER)}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          return;
        }
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? (
        <Check aria-hidden="true" className="size-4 text-brand-tertiary" />
      ) : (
        <Copy aria-hidden="true" className="size-4" />
      )}
    </button>
  );
}
