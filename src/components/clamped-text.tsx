"use client";

import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { cx } from "@/lib/utils/cx";

const CLAMP = {
  2: "line-clamp-2",
  3: "line-clamp-3",
  4: "line-clamp-4",
  5: "line-clamp-5",
} as const;

/**
 * Text that shows its first few lines, with "Read more" to open the rest.
 * Blank lines in the text start new paragraphs. Each paragraph is its own
 * element, spaced with a margin rather than a blank line, so the cut never
 * lands on an empty line and leaves an ellipsis there on its own. The button
 * only shows when the text is actually cut off.
 */
export function ClampedText({
  text,
  lines = 4,
  className,
  style,
}: {
  text: string;
  lines?: keyof typeof CLAMP;
  className?: string;
  /** For the text only, such as its font. The button keeps the site's. */
  style?: CSSProperties;
}) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [cutOff, setCutOff] = useState(false);
  const paragraphs = text.split(/\n\s*\n/).filter((paragraph) => paragraph.trim());

  useEffect(() => {
    const el = ref.current;
    if (!el || open) return;
    let live = true;
    const measure = () => {
      if (live) setCutOff(el.scrollHeight > el.clientHeight + 1);
    };
    measure();
    // The clamped box stays the same height when its text reflows, so
    // watching it alone misses a change in how many lines the text needs.
    // Watch each paragraph too: its height follows its text.
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    for (const child of Array.from(el.children)) observer.observe(child);
    // A web font that arrives after the first measure can change how many
    // lines the text needs. Measure again once fonts have loaded, in case the
    // observer missed it.
    const fonts = typeof document !== "undefined" ? document.fonts : undefined;
    fonts?.ready.then(measure);
    fonts?.addEventListener("loadingdone", measure);
    return () => {
      live = false;
      observer.disconnect();
      fonts?.removeEventListener("loadingdone", measure);
    };
  }, [open, text]);

  return (
    <div className="flex flex-col items-start gap-1.5">
      <div id={id} ref={ref} className={cx("break-words", !open && CLAMP[lines], className)} style={style}>
        {paragraphs.map((paragraph, index) => (
          <p key={index} className={cx("whitespace-pre-line", index > 0 && "mt-2")}>
            {paragraph}
          </p>
        ))}
      </div>
      {(cutOff || open) && (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
          className="cursor-pointer text-sm font-semibold text-brand-tertiary hover:underline"
        >
          {open ? "Show less" : "Read more"}
        </button>
      )}
    </div>
  );
}
