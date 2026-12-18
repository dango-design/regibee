"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { EDIT_LINK_PARAM, linkCode } from "@/lib/link-names";

/**
 * Adds the list's link code to the address of its edit, settings and
 * checklist pages. When a manager copies that address and sends it to
 * someone, the code opens the list's guest page for them
 * (guestPathFromEditLink in src/lib/list-links.ts). Shows nothing.
 */
export function LinkCodeInAddress({ slug }: { slug: string }) {
  const code = linkCode(slug);
  const pathname = usePathname();
  // Moving to another tab of the page drops the code, so look again each time
  // the address changes.
  const search = useSearchParams().toString();

  useEffect(() => {
    const url = new URL(window.location.href);
    // Already on the way to another page.
    if (url.pathname !== pathname || url.searchParams.get(EDIT_LINK_PARAM) === code) return;
    url.searchParams.set(EDIT_LINK_PARAM, code);
    window.history.replaceState(null, "", url);
  }, [code, pathname, search]);

  return null;
}
