"use client";

// A row of a list on the Planning tab. A click anywhere on it opens it where
// it is, with everything about it to change. Nothing has to be saved.

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { RowActionsMenu, type RowAction } from "@/components/row-actions-menu";
import { cx } from "@/lib/utils/cx";

export const LIST = "flex flex-col divide-y divide-secondary rounded-xl border border-secondary bg-primary";

/** The part of a closed row that opens it. It covers the row, and the row's other buttons sit above it (`ROW_BUTTON`). */
export const ROW_OPEN =
  "min-w-0 cursor-pointer text-left outline-hidden after:absolute after:inset-0 after:rounded-[inherit] focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-focus-ring";
export const ROW_BUTTON = "relative z-1";

/** A closed row. It leaves by closing up, so what's under it doesn't jump. */
export function Row({ leaving = false, isNew = false, children, className }: { leaving?: boolean; isNew?: boolean; children: ReactNode; className?: string }) {
  return (
    <li
      className={cx(
        "grid transition-[grid-template-rows,opacity] duration-250 ease-out motion-reduce:transition-none",
        leaving ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr]",
        isNew && "animate-in fade-in slide-in-from-top-1 duration-200 motion-reduce:animate-none",
      )}
    >
      <div className={cx("min-h-0 min-w-0", leaving && "overflow-hidden")}>
        <div className={cx("group relative flex items-start gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-primary_hover", className)}>{children}</div>
      </div>
    </li>
  );
}

/** An open row: its fields, then a "…" menu and Done. Escape closes it too. */
export function OpenRow({
  id,
  label,
  onClose,
  menuLabel,
  actions,
  onAction,
  children,
}: {
  /** The closed row's button has it as `data-row`. */
  id: string;
  /** The thing's name, for screen readers. */
  label: string;
  onClose: () => void;
  menuLabel: string;
  actions: RowAction[];
  onAction: (id: string) => void;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  // The keyboard goes into the row as it opens, and back to it as it closes.
  // Not into a field, which would bring up a phone's keyboard.
  useLayoutEffect(() => {
    const here = box.current;
    here?.focus({ preventScroll: true });
    // One opened from a link elsewhere may be out of sight.
    here?.scrollIntoView({ block: "nearest" });
    return () => {
      if (!here?.contains(document.activeElement)) return;
      requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-row="${id}"]`)?.focus({ preventScroll: true }));
    };
  }, [id]);
  return (
    <li>
      <div
        ref={box}
        role="group"
        tabIndex={-1}
        aria-label={label}
        onKeyDown={(e) => {
          if (e.key === "Escape" && !e.defaultPrevented && box.current?.contains(e.target as Node)) onClose();
        }}
        className="relative z-1 -mx-1 my-1 flex scroll-my-24 flex-col gap-3 rounded-xl bg-primary p-3 shadow-lg outline-hidden ring-1 ring-primary duration-150 ease-out animate-in fade-in motion-reduce:animate-none sm:-mx-2 sm:px-5 sm:py-4"
      >
        {children}
        <div className="flex items-center justify-between gap-2">
          <RowActionsMenu label={menuLabel} actions={actions} onAction={onAction} placement="top start" className="-ml-1.5 size-9 max-sm:size-11" />
          <Button variant="outline" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </li>
  );
}

/** How long a row that was just ticked stays before it closes up, so a wrong tap is easy to take back. */
const HOLD_MS = 1200;
const LEAVE_MS = 260;

/** Rows that were just ticked: held where they are, then closing up. */
export function useSettling() {
  const [rows, setRows] = useState<Record<string, "held" | "leaving">>({});
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const drop = useCallback((id: string) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setRows((now) => Object.fromEntries(Object.entries(now).filter(([key]) => key !== id)));
  }, []);
  const settle = useCallback(
    (id: string) => {
      clearTimeout(timers.current.get(id));
      setRows((now) => ({ ...now, [id]: "held" }));
      timers.current.set(
        id,
        setTimeout(() => {
          setRows((now) => ({ ...now, [id]: "leaving" }));
          timers.current.set(id, setTimeout(() => drop(id), LEAVE_MS));
        }, HOLD_MS),
      );
    },
    [drop],
  );
  useEffect(() => {
    const running = timers.current;
    return () => running.forEach((timer) => clearTimeout(timer));
  }, []);
  return { settling: rows, settle, unsettle: drop };
}

/** An empty list: what it's for, and a way to start. */
export function EmptyList({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed border-secondary px-4 py-8 text-center">
      <p className="text-sm text-tertiary">{text}</p>
      {children && <div className="flex justify-center [&>div]:justify-center">{children}</div>}
    </div>
  );
}
