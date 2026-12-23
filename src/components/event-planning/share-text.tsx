"use client";

// A button that hands some text to someone who may have no account: the phone's
// share menu on a phone, and copying it on a computer.

import { useEffect, useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useCopiedNotice } from "@/components/share-item-button";

export function ShareText({
  title,
  text,
  copyLabel,
  shareLabel,
  failed,
  whose,
  variant = "outline",
  onSent,
}: {
  title: string;
  text: () => string;
  copyLabel: string;
  shareLabel: string;
  /** Said when it can't be copied. */
  failed: string;
  /** Read by screen readers after the label, where several of these are on a page. */
  whose?: string;
  variant?: "outline" | "ghost";
  /** It was handed to the share menu's app, or copied. Whether it was sent from there, nobody can tell. */
  onSent?: () => void;
}) {
  const [copied, showCopied] = useCopiedNotice();
  // The server can't tell, so the button starts as a computer's.
  const [shares, setShares] = useState(false);
  useEffect(() => setShares(window.matchMedia("(pointer: coarse)").matches && typeof navigator.share === "function"), []);

  const send = async () => {
    if (shares) {
      try {
        await navigator.share({ title, text: text() });
        onSent?.();
        return;
      } catch (err) {
        // Closing the menu throws AbortError. Anything else falls back to copying.
        if (err instanceof DOMException && err.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(text());
      showCopied();
      onSent?.();
    } catch {
      toast.error(failed);
    }
  };
  const Icon = copied ? Check : shares ? Share2 : Copy;
  return (
    <>
      <Button variant={variant} onClick={send}>
        <span className="inline-flex items-center gap-1.5">
          <Icon aria-hidden="true" className="size-4" />
          {copied ? "Copied" : shares ? shareLabel : copyLabel}
          {whose && <span className="sr-only">{whose}</span>}
        </span>
      </Button>
      {/* Outside the button: a status inside one takes its name away. */}
      <span role="status" className="sr-only">
        {copied ? "Copied" : ""}
      </span>
    </>
  );
}
