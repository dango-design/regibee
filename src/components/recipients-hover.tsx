"use client";

// Who an email went to, or would go to, when the host points at its card on
// the Messages tab or reaches it with the keyboard. Most of the time that's
// all they want to know, so they don't have to open the email. Touch screens
// have no hover: there a tap opens the email, which has the same list.

import { useState, type ReactElement, type RefObject } from "react";
import { Focusable, Tooltip, TooltipTrigger } from "react-aria-components";
import { cx } from "@/lib/utils/cx";

export interface RecipientsPreview {
  /** "Sent to 17 guests". */
  title: string;
  /** The email's subject, or a line about who these are. */
  line?: string | null;
  people: { id: string; name: string; /** Shown in red after the name: "Bounced". */ problem?: string | null }[];
  /** How many more got it whose names aren't known. */
  more?: number;
  /** A last line: "8 of 10 replied". */
  note?: string | null;
}

/** More names than this fold into "and 12 more". */
const SHOWN = 30;

/** The room it needs beside the card, in pixels: its widest (24rem) and the gaps. With less, it opens under the card. */
const BESIDE = 400;

export function RecipientsHover({
  preview,
  anchor,
  children,
}: {
  preview: RecipientsPreview | null;
  /** The card it opens beside. */
  anchor: RefObject<HTMLElement | null>;
  /** The card's button. */
  children: ReactElement<React.DOMAttributes<Element>, string>;
}) {
  const [placement, setPlacement] = useState<"right top" | "bottom">("right top");
  if (!preview || preview.people.length === 0) return children;
  // "and 1 more" takes as much room as the name.
  const shown = preview.people.length <= SHOWN + 1 ? preview.people : preview.people.slice(0, SHOWN);
  const more = preview.people.length - shown.length + (preview.more ?? 0);
  return (
    <TooltipTrigger
      delay={250}
      closeDelay={0}
      onOpenChange={(open) => {
        const card = anchor.current;
        if (open && card) setPlacement(window.innerWidth - card.getBoundingClientRect().right >= BESIDE ? "right top" : "bottom");
      }}
    >
      <Focusable>{children}</Focusable>
      <Tooltip
        triggerRef={anchor}
        placement={placement}
        offset={8}
        // The pointer goes through it, so it never hides the next card from a click.
        className={(state) =>
          cx(
            "ph-no-capture pointer-events-none w-max max-w-[min(24rem,calc(100vw-2rem))] rounded-xl border border-secondary bg-primary p-4 text-sm text-tertiary shadow-lg",
            state.isEntering && "duration-150 ease-out animate-in fade-in",
            state.isExiting && "duration-100 ease-in animate-out fade-out",
          )
        }
      >
        <p className="font-medium text-primary">{preview.title}</p>
        {preview.line && <p className="mt-0.5 break-words">{preview.line}</p>}
        <ul className={cx("mt-2 gap-x-5 text-secondary", shown.length > 8 && "columns-2")}>
          {shown.map((person) => (
            <li key={person.id} className="break-inside-avoid py-0.5 break-words">
              {person.name}
              {person.problem && <span className="text-error-primary">{` · ${person.problem}`}</span>}
            </li>
          ))}
        </ul>
        {more > 0 && <p className="mt-1">{`and ${more} more`}</p>}
        {preview.note && <p className="mt-2 border-t border-secondary pt-2">{preview.note}</p>}
      </Tooltip>
    </TooltipTrigger>
  );
}
