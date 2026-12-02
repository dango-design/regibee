"use client";

import { useCallback, useEffect, useState } from "react";
import { Check } from "lucide-react";
import { cx } from "@/lib/utils/cx";

/**
 * "Saved" with a check, for a moment after something saves. It sits in a
 * live region, so screen readers say it too.
 */
export function SavedStatus({ show, className }: { show: boolean; className?: string }) {
  return (
    <span role="status" className={cx("inline-flex items-center gap-1 text-sm text-tertiary", className)}>
      {show && (
        <>
          <Check className="size-4" aria-hidden />
          Saved
        </>
      )}
    </span>
  );
}

/** Whether to show "Saved" now, and a function that shows it for two seconds. */
export function useSavedFlash(): [boolean, () => void] {
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), 2000);
    return () => clearTimeout(timer);
  }, [saved]);
  const flash = useCallback(() => {
    // Off, then on, so a second save restarts the two seconds.
    setSaved(false);
    setTimeout(() => setSaved(true), 0);
  }, []);
  return [saved, flash];
}
