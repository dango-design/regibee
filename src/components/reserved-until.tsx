"use client";

import { useEffect, useState } from "react";
import { formatReservedUntil } from "@/lib/gifts";

/**
 * When a guest's reservation ends, with the hour, in the guest's own time zone.
 *
 * The server draws the page first, in its own time zone (UTC on Vercel), and
 * React keeps the server's text when it hydrates. So the server and the first
 * render show only the day, and the hour is added once the page runs in the
 * browser.
 */
export function ReservedUntil({ iso }: { iso: string }) {
  const [inBrowser, setInBrowser] = useState(false);
  useEffect(() => setInBrowser(true), []);
  return <span suppressHydrationWarning>{formatReservedUntil(iso, inBrowser ? "long" : "short")}</span>;
}
