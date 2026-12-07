"use client";

import { Button as AriaButton } from "react-aria-components";
import { CalendarPlus, Navigation } from "lucide-react";
import { Dropdown } from "@/components/base/dropdown/dropdown";
import { cx } from "@/lib/utils/cx";

// The round buttons at the end of the invitation's date and place rows.

const ICON_BUTTON = cx(
  "flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-secondary bg-primary text-brand-tertiary shadow-xs outline-focus-ring transition duration-100 ease-linear",
  "hover:bg-primary_hover focus-visible:outline-2 focus-visible:outline-offset-2 max-sm:size-11",
);

/** "Add to calendar": a menu with Google Calendar and a calendar file for Apple or Outlook. */
export function AddToCalendarButton({ google, ics }: { google: string; ics: string }) {
  return (
    <Dropdown.Root>
      <AriaButton aria-label="Add to calendar" className={ICON_BUTTON}>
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
