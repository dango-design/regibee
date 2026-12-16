"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Check, Copy, Pencil } from "lucide-react";
import { cx } from "@/lib/utils/cx";

// The small buttons that show when the pointer is over a row, or the keyboard
// is in it. A touch screen has no pointer to hover with, so there they stay.
const ROW_BUTTONS = cx(
  "flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity duration-100",
  "group-focus-within/row:opacity-100 group-hover/row:opacity-100 [@media(hover:none)]:opacity-100",
);
const ROW_BUTTON = cx(
  "flex size-7 cursor-pointer items-center justify-center rounded-md text-quaternary outline-focus-ring",
  "hover:bg-secondary hover:text-primary focus-visible:outline-2 max-sm:size-10",
);

/**
 * A detail of the event, like its date, with a button to copy it and one to
 * change it. Either can be left out.
 */
export function DetailRow({
  children,
  copy,
  edit,
  className,
}: {
  children: ReactNode;
  /** What the copy button copies, and its name: "Copy date". */
  copy?: { text: string; label: string } | null;
  /** Where the edit button goes, and its name: "Edit date". */
  edit?: { href: string; label: string } | null;
  className?: string;
}) {
  return (
    <div className={cx("group/row -mx-2 flex items-start gap-2 rounded-lg px-2 py-1.5 hover:bg-primary_hover", className)}>
      <div className="min-w-0 flex-1 py-0.5">{children}</div>
      {(copy || edit) && (
        <div className={ROW_BUTTONS}>
          {copy && <CopyButton {...copy} />}
          {edit && (
            <Link href={edit.href} aria-label={edit.label} title={edit.label} className={ROW_BUTTON}>
              <Pencil aria-hidden="true" className="size-4" />
            </Link>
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
      className={ROW_BUTTON}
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
