"use client";

// A row of a list on the Planning tab. A click anywhere on it opens it where
// it is, with everything about it to change. Nothing has to be saved.

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RowActionsMenu, type RowAction } from "@/components/row-actions-menu";
import { cx } from "@/lib/utils/cx";
import { usePlan } from "./shared";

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

/**
 * Opens the row a link asked for, once its list is here. The filter goes back
 * to everyone when it would hide that row.
 */
export function useOpenFromLink(all: { id: string }[], shown: { id: string }[], open: (id: string) => void) {
  const { opened, clearOpened, setFilter } = usePlan();
  useEffect(() => {
    if (!opened || !all.some((row) => row.id === opened)) return;
    if (!shown.some((row) => row.id === opened)) setFilter("all");
    open(opened);
    clearOpened();
  });
}

/**
 * An open row: its fields, then a "…" menu and Close. Escape closes it too.
 * The button doesn't say "Done", which on a to-do reads as finishing it. One
 * opened by a link sits in the middle of the window with a ring around it, and
 * offers the way back.
 */
export function OpenRow({
  id,
  label,
  onClose,
  menuLabel,
  actions,
  onAction,
  className,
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
  className?: string;
  children: ReactNode;
}) {
  const { arrival, clearArrival, go } = usePlan();
  const [arrived] = useState(() => (arrival?.id === id ? arrival : null));
  useEffect(() => {
    if (arrived) clearArrival();
  }, [arrived, clearArrival]);
  const from = arrived?.from;
  const box = useRef<HTMLDivElement>(null);
  // The keyboard goes into the row as it opens, and back to it as it closes.
  // Not into a field, which would bring up a phone's keyboard.
  useLayoutEffect(() => {
    const here = box.current;
    here?.focus({ preventScroll: true });
    here?.scrollIntoView({ block: arrived ? "center" : "nearest" });
    return () => {
      if (!here?.contains(document.activeElement)) return;
      requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-row="${id}"]`)?.focus({ preventScroll: true }));
    };
  }, [id, arrived]);
  return (
    <li className={className}>
      <div
        ref={box}
        role="group"
        tabIndex={-1}
        aria-label={label}
        onKeyDown={(e) => {
          if (e.key === "Escape" && !e.defaultPrevented && box.current?.contains(e.target as Node)) onClose();
        }}
        className={cx(
          "relative z-1 -mx-1 my-1 flex scroll-my-24 flex-col gap-3 rounded-xl bg-primary p-3 shadow-lg outline-hidden sm:-mx-2 sm:px-5 sm:py-4",
          arrived ? "ring-2 ring-brand motion-safe:animate-arrive" : "ring-1 ring-primary duration-150 ease-out animate-in fade-in motion-reduce:animate-none",
        )}
      >
        {from && (
          <button
            type="button"
            aria-label={`Back to ${from.label}`}
            onClick={() => go(from.section, from.id)}
            className="inline-flex max-w-full cursor-pointer items-center gap-1.5 self-start rounded-sm text-sm font-medium text-brand-tertiary outline-focus-ring hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 max-sm:min-h-11"
          >
            <ArrowLeft aria-hidden="true" className="size-4 shrink-0" />
            <span className="truncate">{from.label}</span>
          </button>
        )}
        {children}
        <div className="flex items-center justify-between gap-2">
          <RowActionsMenu label={menuLabel} actions={actions} onAction={onAction} placement="top start" className="-ml-1.5 size-9 max-sm:size-11" />
          <Button variant="outline" onClick={onClose}>
            Close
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
