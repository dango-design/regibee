"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { trackClick } from "@/lib/analytics-client";
import { itemShareMessage } from "@/lib/item-share";
import { cx } from "@/lib/utils/cx";

export type ShareResult = "shared" | "copied" | "failed" | "cancelled";

/**
 * Sends an item's link. On a phone or tablet it opens the system share
 * sheet, so the link can go straight into a text. On a computer it copies
 * the link, since a share sheet there is rarely what people expect.
 */
export async function shareItemLink(path: string, itemTitle: string, listTitle: string): Promise<ShareResult> {
  const url = `${window.location.origin}${path}`;
  const touch = window.matchMedia?.("(pointer: coarse)").matches;
  if (touch && typeof navigator.share === "function") {
    try {
      await navigator.share({ url, title: itemTitle, text: itemShareMessage(itemTitle, listTitle) });
      trackClick("link_copied", { page: "item" });
      return "shared";
    } catch (err) {
      // Closing the sheet throws AbortError. Anything else falls back to copying.
      if (err instanceof DOMException && err.name === "AbortError") return "cancelled";
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    trackClick("link_copied", { page: "item" });
    return "copied";
  } catch {
    return "failed";
  }
}

/** Whether to say "Link copied" for a moment after sharing, and a way to start it. */
export function useCopiedNotice(ms = 2000) {
  const [shown, setShown] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const show = () => {
    setShown(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setShown(false), ms);
  };
  return [shown, show] as const;
}

/** The share button on an item a guest sees. */
export function ShareItemButton({
  path,
  itemTitle,
  listTitle,
  className,
}: {
  /** The item's link, from itemSharePath (src/lib/item-share.ts). */
  path: string;
  itemTitle: string;
  listTitle: string;
  className?: string;
}) {
  const [copied, showCopied] = useCopiedNotice();
  const [failed, setFailed] = useState(false);

  const share = async () => {
    setFailed(false);
    const result = await shareItemLink(path, itemTitle, listTitle);
    if (result === "copied") showCopied();
    if (result === "failed") setFailed(true);
  };

  return (
    <span className={cx("relative inline-flex shrink-0", className)}>
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Share ${itemTitle}`}
        onClick={share}
        className="size-8 text-tertiary"
      >
        {copied ? <Check className="size-4 text-success-primary" aria-hidden="true" /> : <Share2 className="size-4" aria-hidden="true" />}
      </Button>
      <span role="status" className={cx("text-xs whitespace-nowrap", copied || failed ? "absolute top-full right-0 z-10 mt-1 rounded-md bg-primary px-2 py-1 font-medium shadow-md ring-1 ring-secondary" : "sr-only")}>
        {copied ? <span className="text-success-primary">Link copied</span> : failed ? <span className="text-error-primary">Couldn&apos;t copy the link</span> : ""}
      </span>
    </span>
  );
}
