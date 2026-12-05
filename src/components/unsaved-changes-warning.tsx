"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { pageLinkFor } from "@/components/navigation-progress";

/**
 * Asks before someone leaves a page with changes they haven't saved.
 *
 * A link to another page of the site opens a dialog first. "Leave" goes on to
 * that page; "Keep editing" stays. Closing the tab or reloading gets the
 * browser's own prompt, since a page can't show its own there.
 *
 * The browser's Back button isn't covered: Next.js handles it before the page
 * hears about it, and the browser gives no prompt for it.
 */
export function UnsavedChangesWarning({ when }: { when: boolean }) {
  const router = useRouter();
  // Where the clicked link goes, while the dialog asks.
  const [leaveTo, setLeaveTo] = useState<string | null>(null);

  useEffect(() => {
    if (!when) return;
    const beforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    const onClick = (event: MouseEvent) => {
      const to = pageLinkFor(event);
      if (!to) return;
      // On window, in the capture phase, so this runs before the link's own
      // handler and before NavigationProgress starts its bar.
      event.preventDefault();
      event.stopPropagation();
      setLeaveTo(to.pathname + to.search + to.hash);
    };
    window.addEventListener("beforeunload", beforeUnload);
    window.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      window.removeEventListener("click", onClick, true);
    };
  }, [when]);

  return (
    <ConfirmActionDialog
      open={leaveTo !== null}
      onOpenChange={(open) => {
        if (!open) setLeaveTo(null);
      }}
      title="Leave without saving?"
      description="Your changes will be lost."
      confirmLabel="Leave"
      cancelLabel="Keep editing"
      onConfirm={() => {
        const to = leaveTo;
        setLeaveTo(null);
        if (to) router.push(to);
      }}
    />
  );
}
