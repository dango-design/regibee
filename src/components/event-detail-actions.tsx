"use client";

import { useEffect, useRef, useState } from "react";
import { Button as AriaButton } from "react-aria-components";
import { CalendarPlus, Navigation } from "lucide-react";
import { Dropdown } from "@/components/base/dropdown/dropdown";
import { cx } from "@/lib/utils/cx";

// The round buttons at the end of the invitation's date and place rows.

const ICON_BUTTON = cx(
  "flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-secondary bg-primary text-brand-tertiary shadow-xs outline-focus-ring transition duration-100 ease-linear",
  "hover:bg-primary_hover focus-visible:outline-2 focus-visible:outline-offset-2 max-sm:size-11",
);

/** The end of the link in an email's Calendar button (calendarMenuUrl in src/lib/email.ts). */
const CALENDAR_HASH = "#calendar";

/**
 * "Add to calendar": a menu with Google Calendar and a calendar file for Apple
 * or Outlook. A link that ends in #calendar scrolls to it and opens it.
 */
export function AddToCalendarButton({ google, ics }: { google: string; ics: string }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const openFromLink = () => {
      if (window.location.hash !== CALENDAR_HASH) return;
      // Taken off the address, so a reload doesn't open it again.
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
      button.current?.scrollIntoView({ block: "center" });
      setOpen(true);
    };
    // The menu sits beside the button, so it waits for the pictures above to take their space.
    if (document.readyState === "complete") openFromLink();
    else window.addEventListener("load", openFromLink);
    window.addEventListener("hashchange", openFromLink);
    return () => {
      window.removeEventListener("load", openFromLink);
      window.removeEventListener("hashchange", openFromLink);
    };
  }, []);

  return (
    <Dropdown.Root isOpen={open} onOpenChange={setOpen}>
      <AriaButton ref={button} aria-label="Add to calendar" className={ICON_BUTTON}>
        <CalendarPlus aria-hidden="true" className="size-[18px]" />
      </AriaButton>
      <Dropdown.Popover placement="bottom end" className="w-52">
        <Dropdown.Menu aria-label="Add to calendar" selectionMode="none">
          <Dropdown.Item id="google" href={google} target="_blank" rel="noopener noreferrer" label="Google Calendar" />
          <Dropdown.Item id="ics" href={ics} label="Apple or Outlook" />
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown.Root>
  );
}

/** "Open in Maps": opens the place in a new tab. */
export function OpenInMapsButton({ href }: { href: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" aria-label="Open in Maps" title="Open in Maps" className={ICON_BUTTON}>
      <Navigation aria-hidden="true" className="size-[17px]" />
    </a>
  );
}
