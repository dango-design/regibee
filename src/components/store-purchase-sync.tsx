"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { extensionCanReadStore, readStoreWithExtension } from "@/lib/store-purchase-sync-client";
import { cn } from "@/lib/utils";

interface StorePurchaseSyncProps {
  registryId: string;
  /** The owner's Amazon registries due for a read on this visit (storeReadsDue in src/lib/store-purchases.ts). */
  storeRegistryIds: string[];
  /** How long to wait after the page opens before the first read. */
  startAfterMs?: number;
  /** Stories pass stand-ins for these, so nothing is read or saved. */
  canRead?: (registryId: string, storeRegistryId: string) => Promise<boolean>;
  read?: (registryId: string, storeRegistryId: string) => Promise<boolean>;
  className?: string;
}

// The same wait as the price check and the Elfster sync.
const START_AFTER_MS = 3000;

/**
 * Reads what's been bought from the owner's Amazon registry while they have
 * the list open, on a computer with the Regibee extension. The line shows
 * only while it reads, because a tab opens next to theirs. It never says what
 * was bought: the list may hide that from them. The page loads its items
 * again after a read, and those follow the list's own setting.
 */
export function StorePurchaseSync({
  registryId,
  storeRegistryIds,
  startAfterMs = START_AFTER_MS,
  canRead = extensionCanReadStore,
  read = readStoreWithExtension,
  className,
}: StorePurchaseSyncProps) {
  const router = useRouter();
  const [reading, setReading] = useState(false);
  const started = useRef(false);
  const left = useRef(false);
  // A refresh of the page while it reads mustn't start it again.
  const queue = useRef(storeRegistryIds);

  useEffect(() => {
    left.current = false;
    if (started.current || queue.current.length === 0) return;
    const timer = setTimeout(async () => {
      if (left.current || started.current) return;
      started.current = true;
      let saved = false;
      for (const id of queue.current) {
        if (left.current) break;
        if (!(await canRead(registryId, id).catch(() => false)) || left.current) continue;
        setReading(true);
        if (await read(registryId, id).catch(() => false)) saved = true;
      }
      setReading(false);
      if (saved && !left.current) router.refresh();
    }, startAfterMs);
    return () => {
      left.current = true;
      clearTimeout(timer);
    };
  }, [registryId, startAfterMs, canRead, read, router]);

  if (!reading) return null;
  return (
    <div className={cn("flex items-center gap-2.5 rounded-lg bg-secondary px-3 py-2", className)} role="status">
      <RefreshCw className="h-4 w-4 shrink-0 animate-spin text-tertiary motion-reduce:animate-none" aria-hidden="true" />
      <p className="min-w-0 flex-1 text-sm text-tertiary">Checking your Amazon registry…</p>
    </div>
  );
}
