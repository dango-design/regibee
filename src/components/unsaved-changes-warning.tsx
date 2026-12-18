"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { pageLinkFor } from "@/components/navigation-progress";

/**
 * The dialog that asks before changes are thrown away. Every place that can
 * lose unsaved changes uses it, so it always says the same thing.
 */
export function UnsavedChangesDialog({
  open,
  onKeepEditing,
  onLeave,
}: {
  open: boolean;
  onKeepEditing: () => void;
  onLeave: () => void;
}) {
  return (
    <ConfirmActionDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onKeepEditing();
      }}
      title="Leave without saving?"
      description="Your changes will be lost."
      confirmLabel="Leave"
      cancelLabel="Keep editing"
      onConfirm={onLeave}
    />
  );
}

// Marks the extra history entry this page adds (see useUnsavedChangesWarning).
const EXTRA_ENTRY = "__regibeeUnsaved";

type Ask = { to: string } | { back: true };

function hereNow() {
  return window.location.pathname + window.location.search;
}

/**
 * Asks before someone leaves a page with changes they haven't saved.
 *
 * - A link to another page of the site opens a dialog first. "Leave" goes on
 *   to that page; "Keep editing" stays.
 * - The browser's Back button asks too. Browsers don't let a page cancel
 *   Back, so once there are changes the page adds one history entry for
 *   itself. Back then lands on the page's own entry, still showing the page,
 *   and the dialog asks. "Keep editing" adds the entry again; "Leave" goes
 *   back once more. Next.js restores a history entry for the same address in
 *   place, so the form keeps what was typed.
 * - Closing the tab or reloading gets the browser's own prompt.
 *
 * The extra entry must not stay behind, or Back would later seem to do
 * nothing once. So every way out replaces it: a link, "Leave", and `leave`,
 * which the page calls instead of router.push to move on after saving. Back
 * with no changes left skips past the page's own entry.
 *
 * A page that works like a dialog, such as the invitation designer, calls
 * `close` instead of `leave`. It takes the page out of the history, so Back
 * doesn't open it again.
 *
 * A jump of several steps from the Back button's long-press menu isn't caught:
 * Next.js has already moved to that page when the page hears about it.
 */
export function useUnsavedChangesWarning(when: boolean) {
  const router = useRouter();
  const [ask, setAsk] = useState<Ask | null>(null);
  const changed = useRef(when);
  // Whether the page added its extra entry and the browser is still on it.
  const onExtraEntry = useRef(false);
  // The page's own address, to tell Back to it from leaving it.
  const here = useRef("");

  useEffect(() => {
    changed.current = when;
  }, [when]);

  /** Goes to another page of the site, replacing the extra entry if the browser is on it. */
  const leave = useCallback(
    (href: string) => {
      if (onExtraEntry.current) {
        onExtraEntry.current = false;
        router.replace(href);
      } else {
        router.push(href);
      }
    },
    [router],
  );

  /** Goes to another page of the site in place of this one, with the extra entry gone too. */
  const close = useCallback(
    (href: string) => {
      if (!onExtraEntry.current) {
        router.replace(href);
        return;
      }
      // Step back from the extra entry to the page's own, then replace that one.
      onExtraEntry.current = false;
      window.addEventListener("popstate", () => router.replace(href), { once: true });
      window.history.back();
    },
    [router],
  );

  const addExtraEntry = useCallback(() => {
    // No address: Next.js's pushState keeps its own state on the entry and
    // doesn't treat it as a navigation.
    window.history.pushState({ [EXTRA_ENTRY]: true }, "");
    onExtraEntry.current = true;
  }, []);

  useEffect(() => {
    here.current = hereNow();
    // A reload on the extra entry: it's still there, so treat it as ours.
    if (window.history.state?.[EXTRA_ENTRY]) onExtraEntry.current = true;
  }, []);

  // Changes started: add the extra entry, once.
  useEffect(() => {
    if (when && !onExtraEntry.current) addExtraEntry();
  }, [when, addExtraEntry]);

  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      if (!onExtraEntry.current) return;
      // Back from the extra entry lands on the page's own entry: the same
      // address, with Next.js's state and without the extra entry's mark.
      const state = event.state as Record<string, unknown> | null;
      if (!state?.__NA || state[EXTRA_ENTRY] || hereNow() !== here.current) return;
      onExtraEntry.current = false;
      if (changed.current) setAsk({ back: true });
      // Nothing to lose any more: carry on back past the page's own entry.
      else window.history.back();
    };
    const onClick = (event: MouseEvent) => {
      if (!changed.current && !onExtraEntry.current) return;
      const to = pageLinkFor(event);
      if (!to) return;
      // On window, in the capture phase, so this runs before the link's own
      // handler and before NavigationProgress. Both leave a click alone once
      // its default is prevented. Don't stop the event as well: React Aria
      // clicks a link again when it hasn't heard of a click 80 ms after the
      // pointer went up, and that second click would open the page twice.
      event.preventDefault();
      const href = to.pathname + to.search + to.hash;
      if (changed.current) setAsk({ to: href });
      else leave(href);
    };
    window.addEventListener("popstate", onPopState);
    window.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("click", onClick, true);
    };
  }, [leave]);

  useEffect(() => {
    if (!when) return;
    const beforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [when]);

  const stay = () => {
    // Back already left the extra entry: put it back, so the next Back asks again.
    if (ask && "back" in ask) addExtraEntry();
    setAsk(null);
  };

  const warning = (
    <UnsavedChangesDialog
      open={ask !== null}
      onKeepEditing={stay}
      onLeave={() => {
        const leaving = ask;
        setAsk(null);
        if (!leaving) return;
        if ("back" in leaving) window.history.back();
        else leave(leaving.to);
      }}
    />
  );

  return { warning, leave, close };
}
