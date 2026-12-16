// Whether a host's guest list shows compact rows, saved on the phone
// (src/lib/guest-density.ts on the website's side). It covers every event.

import { useEffect, useState } from "react";

import { COMPACT_GUESTS_KEY, parseCompactGuests } from "@shared/guest-density";

import { kvStorage } from "@/lib/kv-storage";

/** The saved choice, and the function that changes it. Rows are the usual size until the phone's storage answers. */
export function useCompactGuests(): [boolean, (compact: boolean) => void] {
  // Null until something is picked or read, so a slow read never undoes a tap.
  const [compact, setCompact] = useState<boolean | null>(null);

  useEffect(() => {
    kvStorage
      .getItem(COMPACT_GUESTS_KEY)
      .then((saved) => setCompact((current) => current ?? parseCompactGuests(saved)))
      .catch(() => {});
  }, []);

  const save = (next: boolean) => {
    setCompact(next);
    (next ? kvStorage.setItem(COMPACT_GUESTS_KEY, "1") : kvStorage.removeItem(COMPACT_GUESTS_KEY)).catch(() => {});
  };

  return [compact ?? false, save];
}
