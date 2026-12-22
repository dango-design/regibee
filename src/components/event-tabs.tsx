"use client";

// The tabs under an event's band on its host page (src/lib/event-tabs.ts).
// The page loads every tab's data at once, so switching needs no trip to the
// server. A tab is drawn the first time it's opened and then only hidden, so a
// half-typed guest list survives switching away and back. Tabs never opened
// aren't on the page at all, so the same name or text doesn't show up twice
// for screen readers. The open tab is kept in the address as ?tab=<id>: a
// link can open one, a reload keeps it, and Back returns to the tab before.

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { EVENT_TAB_LABELS, readEventTab, type EventTab } from "@/lib/event-tabs";
import { cx } from "@/lib/utils/cx";

export interface EventTabPanel {
  id: EventTab;
  /** Its name, when it isn't the usual one (EVENT_TAB_LABELS). */
  label?: string;
  /** A count after the name, like the number of guests. */
  count?: number;
  /** A dot after the name, for something waiting on the host. */
  alert?: string;
  content: ReactNode;
}

const OpenTab = createContext<(tab: EventTab, part?: string, planPart?: string) => void>(() => {});

function tabHref(tab: EventTab, part?: string, planPart?: string): string {
  return `${tab === "overview" ? "?" : `?tab=${tab}`}${planPart ? `&part=${planPart}` : ""}${part ? `#${part}` : ""}`;
}

/**
 * Keeps the page where it is when a save comes back. Next scrolls to the top
 * once a server action or a refresh answers, if the address has changed since
 * the last answer, and opening a tab changes it (?tab=).
 *
 * Next scrolls as React puts the new page on screen, after this layout effect.
 * The page goes back right after that, before the browser draws. When React
 * runs the effects of the new page first, it goes back before those
 * (`BeforeEffects`), so a scroll one of them asks for stays, like a link's to
 * the Guests tab's activity.
 */
function useStayPut(): () => void {
  const at = useRef<number | null>(null);
  const putBack = () => {
    const top = at.current;
    at.current = null;
    if (top !== null && window.scrollY !== top) window.scrollTo({ top, behavior: "instant" });
  };
  useLayoutEffect(() => {
    at.current = window.scrollY;
    queueMicrotask(putBack);
  });
  return putBack;
}

/** Runs `run` before any other effect of the tabs. It has to be their first child: React runs effects in that order. */
function BeforeEffects({ run }: { run: () => void }) {
  useEffect(run);
  return null;
}

export function EventTabs({ panels, top }: { panels: EventTabPanel[]; /** Shown above every tab, like a cancelled notice. */ top?: ReactNode }) {
  const putBack = useStayPut();
  const ids = panels.map((p) => p.id);
  const params = useSearchParams();
  const fromAddress = readEventTab(params?.get("tab"), ids);
  const [tab, setTab] = useState<EventTab>(fromAddress);
  const [opened, setOpened] = useState<EventTab[]>([fromAddress]);
  const show = (next: EventTab) => {
    setTab(next);
    setOpened((list) => (list.includes(next) ? list : [...list, next]));
  };
  // Back and Forward change the address without a click here, so follow it.
  const [address, setAddress] = useState(fromAddress);
  if (address !== fromAddress) {
    setAddress(fromAddress);
    show(fromAddress);
  }

  // The part of the tab a link asked for, like the Guests tab's activity. The
  // tab may not have been drawn yet, so this scrolls once it has.
  const [part, setPart] = useState<{ id: string } | null>(null);
  useEffect(() => {
    if (part) document.getElementById(part.id)?.scrollIntoView();
  }, [part]);

  // On a phone the row scrolls sideways, and a link can open a tab that's out
  // of sight, like "Change settings" on the Overview. Bring it into view.
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const show = () => {
      const link = row.current?.querySelector('[aria-current="page"]')?.getBoundingClientRect();
      const box = row.current?.getBoundingClientRect();
      if (!row.current || !link || !box || (link.left >= box.left && link.right <= box.right)) return;
      row.current.scrollLeft += link.left - box.left - 16;
    };
    show();
    // The names get wider once their font has loaded.
    void document.fonts?.ready.then(show);
  }, [tab]);

  const open = (next: EventTab, partId?: string, planPart?: string) => {
    show(next);
    const url = new URL(window.location.href);
    if (next === "overview") url.searchParams.delete("tab");
    else url.searchParams.set("tab", next);
    // The Planning tab follows this (EventPlanningPanel). Without one, it stays on the part it was on.
    if (planPart) url.searchParams.set("part", planPart);
    // Only for the page it was opened with, like ?image=failed.
    url.searchParams.delete("image");
    url.hash = partId ?? "";
    window.history.pushState(null, "", url);
    if (partId) {
      setPart({ id: partId });
      return;
    }
    // From a link low on the Overview, start the new tab at its top.
    const nav = document.getElementById("event-tabs");
    if (nav && nav.getBoundingClientRect().top < 0) nav.scrollIntoView();
  };

  return (
    <OpenTab.Provider value={open}>
      <BeforeEffects run={putBack} />
      <nav id="event-tabs" aria-label="Event" className="scroll-mt-0 border-b border-secondary bg-primary">
        <div ref={row} className="scrollbar-hide container mx-auto flex gap-6 overflow-x-auto px-4 sm:gap-8">
          {panels.map((panel) => (
            <a
              key={panel.id}
              href={tabHref(panel.id)}
              aria-current={panel.id === tab ? "page" : undefined}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                e.preventDefault();
                open(panel.id);
              }}
              className={cx(
                "relative inline-flex min-h-12 shrink-0 items-center gap-1.5 font-display text-[15px] font-semibold whitespace-nowrap outline-focus-ring transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2",
                panel.id === tab ? "text-primary" : "text-tertiary hover:text-primary",
              )}
            >
              {panel.label ?? EVENT_TAB_LABELS[panel.id]}
              {panel.count !== undefined && (
                <span className="rounded-full bg-secondary px-1.5 text-xs font-medium text-tertiary">{panel.count}</span>
              )}
              {panel.alert && (
                <span className="size-2 rounded-full bg-brand-solid">
                  <span className="sr-only">{panel.alert}</span>
                </span>
              )}
              {panel.id === tab && (
                // The row scrolls sideways, which clips anything below it, so
                // the underline sits just inside the bottom edge.
                <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-brand-solid" />
              )}
            </a>
          ))}
        </div>
      </nav>
      <div className="container mx-auto px-4 py-8">
        {top && <div className="mb-8 flex flex-col gap-4">{top}</div>}
        {panels.map(
          (panel) =>
            opened.includes(panel.id) && (
              <div key={panel.id} hidden={panel.id !== tab}>
                {panel.content}
              </div>
            ),
        )}
      </div>
    </OpenTab.Provider>
  );
}

/** Opens another tab from inside one, at an element's id when given. For a button that does something first. */
export const useOpenEventTab = () => useContext(OpenTab);

/** A link inside a tab that opens another tab, like "See all guests" on the Overview. */
export function EventTabLink({
  tab,
  part,
  planPart,
  className,
  children,
  "aria-label": ariaLabel,
}: {
  tab: EventTab;
  /** The id of an element on that tab to scroll to. */
  part?: string;
  /** The part of the Planning tab to open, like "todos". */
  planPart?: string;
  className?: string;
  children: ReactNode;
  "aria-label"?: string;
}) {
  const open = useContext(OpenTab);
  return (
    <a
      href={tabHref(tab, part, planPart)}
      aria-label={ariaLabel}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        open(tab, part, planPart);
      }}
      className={className}
    >
      {children}
    </a>
  );
}
