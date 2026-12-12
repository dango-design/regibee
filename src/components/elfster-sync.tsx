"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { stopElfsterSync } from "@/lib/actions/elfster-sync";
import { extensionCanSyncElfster, syncElfsterWithExtension } from "@/lib/elfster-sync-client";
import { cn } from "@/lib/utils";

interface ElfsterSyncProps {
  registryId: string;
  /** The Elfster wishlists due for a sync on this visit (elfsterSyncsDue in src/lib/elfster-sync-server.ts). */
  wishlistIds: string[];
  /**
   * How many Elfster wishlists the list is kept in sync with, and when it
   * last synced. `ago` is that time in words (timeAgo), worked out on the
   * server so the browser shows the same words. Null when it isn't kept in sync.
   */
  status?: { wishlists: number; syncedAt: string; ago: string } | null;
  /** How long to wait after the page opens before the first read. */
  startAfterMs?: number;
  /** Stories pass stand-ins for these, so nothing is read or saved. */
  canSync?: (registryId: string, wishlistId: string) => Promise<boolean>;
  sync?: (registryId: string, wishlistId: string) => Promise<boolean>;
  stop?: (registryId: string) => Promise<{ error: string | null }>;
  className?: string;
}

// The same wait as the price check, so someone who opens the list to click
// through to something else doesn't set off a read.
const START_AFTER_MS = 3000;

/**
 * Keeps a list in sync with its Elfster wishlists while its owner has it
 * open, on a computer with the Regibee extension that's allowed to read
 * Elfster. A few seconds after the page opens, the extension opens a page on
 * Elfster in a background tab, reads the wishlist there, saves it for guests
 * and closes the tab (see "Keeping a list in sync" in extension/README.md).
 *
 * The line says when the list last synced, with a button to stop, and changes
 * while the extension reads, because the tab opens next to the owner's. It
 * never says what's been bought on Elfster: the owner mustn't see that, and
 * the page never learns it. A sync can add wishes new on
 * Elfster as items, so the page loads its items again after one. It runs
 * once each time the page opens, and the server asks for each wishlist at
 * most once an hour.
 */
export function ElfsterSync({
  registryId,
  wishlistIds,
  status = null,
  startAfterMs = START_AFTER_MS,
  canSync = extensionCanSyncElfster,
  sync = syncElfsterWithExtension,
  stop = stopElfsterSync,
  className,
}: ElfsterSyncProps) {
  const router = useRouter();
  const [syncing, setSyncing] = useState(false);
  const started = useRef(false);
  const left = useRef(false);
  // A refresh of the page while it syncs mustn't start it again.
  const queue = useRef(wishlistIds);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();
  const [stopping, startStopping] = useTransition();
  // The sync that was stopped, so its line goes at once. Syncing again from
  // the extension has a new time, so the line comes back.
  const [stoppedSync, setStoppedSync] = useState<string | null>(null);

  useEffect(() => {
    left.current = false;
    if (started.current || queue.current.length === 0) return;
    const timer = setTimeout(async () => {
      if (left.current || started.current) return;
      started.current = true;
      let synced = false;
      for (const wishlistId of queue.current) {
        if (left.current || queue.current.length === 0) break;
        if (!(await canSync(registryId, wishlistId).catch(() => false))) continue;
        // The manager may have opened the Stop dialog while the extension answered.
        if (queue.current.length === 0) break;
        setSyncing(true);
        if (await sync(registryId, wishlistId).catch(() => false)) synced = true;
      }
      setSyncing(false);
      // The extension only says whether it synced, not whether it added anything.
      if (synced && !left.current) router.refresh();
    }, startAfterMs);
    return () => {
      // Leaving the page stops it after the read under way.
      left.current = true;
      clearTimeout(timer);
    };
  }, [registryId, startAfterMs, canSync, sync, router]);

  const confirmStop = () =>
    startStopping(async () => {
      const result = await stop(registryId).catch(() => ({ error: "Couldn't stop syncing. Try again." }));
      if (result.error) {
        setError(result.error);
        return;
      }
      setStoppedSync(status?.syncedAt ?? null);
      setConfirming(false);
    });

  const row = cn("flex items-center gap-2.5 rounded-lg bg-secondary px-3 py-2", className);
  if (syncing) {
    return (
      <div className={row} role="status">
        <RefreshCw className="h-4 w-4 shrink-0 animate-spin text-tertiary motion-reduce:animate-none" aria-hidden="true" />
        <p className="min-w-0 flex-1 text-sm text-tertiary">Syncing with Elfster…</p>
      </div>
    );
  }
  if (!status || status.syncedAt === stoppedSync) return null;

  const { wishlists, ago } = status;
  return (
    <div className={row}>
      <RefreshCw className="h-4 w-4 shrink-0 text-tertiary" aria-hidden="true" />
      <p className="min-w-0 flex-1 text-sm text-tertiary">
        {`Syncs with ${wishlists === 1 ? "Elfster" : `${wishlists} Elfster wishlists`} · Last synced ${inSentence(ago)}`}
      </p>
      <button
        type="button"
        className="shrink-0 text-sm font-semibold text-secondary hover:text-primary"
        onClick={() => {
          // No sync starts while the dialog is open: one that finished after
          // the stop would turn syncing back on. The next visit syncs as usual.
          queue.current = [];
          setError(undefined);
          setConfirming(true);
        }}
      >
        Stop syncing
      </button>
      <ConfirmActionDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Stop syncing with Elfster?"
        description="Your guests could then choose gifts already bought on Elfster."
        confirmLabel="Stop syncing"
        cancelLabel="Keep syncing"
        working={stopping}
        error={error}
        onConfirm={confirmStop}
      />
    </div>
  );
}

/** "Just now" and "Yesterday" in the middle of a sentence. A date such as "Nov 2" stays as it is. */
function inSentence(ago: string): string {
  return ago === "Just now" || ago === "Yesterday" ? ago.toLowerCase() : ago;
}
