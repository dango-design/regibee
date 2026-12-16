"use client";

import { useSyncExternalStore } from "react";
import { COMPACT_GUESTS_KEY, parseCompactGuests } from "@/lib/guest-density";

// Whether the host's guest list shows compact rows, saved in this browser's
// localStorage (src/lib/guest-density.ts).

const CHANGED_EVENT = "regibee-compact-guests-changed";

// What was picked on this page, for a browser that refuses localStorage.
let picked: boolean | null = null;

function read(): boolean {
  try {
    return parseCompactGuests(localStorage.getItem(COMPACT_GUESTS_KEY));
  } catch {
    return picked ?? false;
  }
}

function save(compact: boolean) {
  picked = compact;
  try {
    if (compact) localStorage.setItem(COMPACT_GUESTS_KEY, "1");
    else localStorage.removeItem(COMPACT_GUESTS_KEY);
  } catch {
    // Not saved, but the list still changes for now.
  }
  window.dispatchEvent(new Event(CHANGED_EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGED_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGED_EVENT, onChange);
  };
}

/** The saved choice, and the function that changes it. The server can't read localStorage, so it starts with the usual rows. */
export function useCompactGuests(): [boolean, (compact: boolean) => void] {
  return [useSyncExternalStore(subscribe, read, () => false), save];
}
