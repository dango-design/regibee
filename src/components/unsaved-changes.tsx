"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";

/**
 * Asks before leaving a page with text that isn't saved. Closing or reloading
 * the tab gets the browser's own question. A click on a link to another page
 * of the site gets ours, and goes on if the person says Leave. Links to a
 * part of the same page, like the section links, and links that open a new
 * tab aren't stopped.
 *
 * The browser's back button isn't stopped: Next.js gives a page no way to.
 */
export function UnsavedChangesGuard({ unsaved }: { unsaved: boolean }) {
  const router = useRouter();
  const [leavingTo, setLeavingTo] = useState<string | null>(null);

  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    // Runs before Next.js's own link handling, which listens further down.
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link || link.target === "_blank" || link.hasAttribute("download")) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      event.preventDefault();
      event.stopPropagation();
      setLeavingTo(`${url.pathname}${url.search}${url.hash}`);
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", onClick, true);
    };
  }, [unsaved]);

  return (
    <ConfirmActionDialog
      open={leavingTo !== null}
      onOpenChange={(open) => {
        if (!open) setLeavingTo(null);
      }}
      title="Leave without saving?"
      description="What you changed here isn't saved."
      cancelLabel="Stay"
      confirmLabel="Leave"
      onConfirm={() => {
        const to = leavingTo;
        setLeavingTo(null);
        if (to) router.push(to);
      }}
    />
  );
}
