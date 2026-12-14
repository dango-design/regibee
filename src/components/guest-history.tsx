"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { HISTORY_SHOWN, historyDetail, type GuestHistoryEntry } from "@/lib/guest-history";

/**
 * In a guest's details: the host's other events the same person was invited
 * to, and what they answered (src/lib/guest-history.ts). Nothing when there
 * are none. The phone app's is mobile/src/components/event/guest-history.tsx.
 */
export function GuestHistory({ entries }: { entries: GuestHistoryEntry[] }) {
  const [all, setAll] = useState(false);
  if (entries.length === 0) return null;
  const shown = all ? entries : entries.slice(0, HISTORY_SHOWN);
  return (
    <section aria-label="Your other events" className="flex min-w-0 flex-col gap-1.5">
      <h3 className="text-sm font-medium text-secondary">Your other events</h3>
      <ul className="flex flex-col gap-1">
        {shown.map((entry) => (
          <li key={entry.eventId} className="flex min-w-0 items-baseline justify-between gap-3 text-sm">
            <span className="truncate text-primary" title={entry.title}>
              {entry.title}
            </span>
            <span className="shrink-0 text-tertiary">{historyDetail(entry)}</span>
          </li>
        ))}
      </ul>
      {/* The button stays once everything shows. Without it, the dialog moves focus to the Name field. */}
      {entries.length > HISTORY_SHOWN && (
        <Button type="button" variant="link" size="sm" className="self-start" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${entries.length}`}
        </Button>
      )}
    </section>
  );
}
