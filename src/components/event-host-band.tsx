// The band at the top of an event's host page, in the invitation's color and
// pattern (events.theme_color, events.header_pattern), with the event's name,
// when and where, and the buttons for the whole event. The tabs sit under it
// (src/components/event-tabs.tsx). It draws the color and pattern the way the
// invitation's band does, so the host sees the same look.

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, CalendarDays, MapPin } from "lucide-react";
import { eventTheme, eventTypeLabel, formatEventDate, type EventDetails } from "@/lib/events";
import { normalizeThemeColor, themeColors } from "@/lib/event-colors";
import { HOST_FILL, HOST_INK, hostColorVars } from "@/lib/host-colors";
import { eventPattern } from "@/lib/event-design";
import { eventPatternStyle } from "@/lib/event-band-style";
import { cx } from "@/lib/utils/cx";

export function EventHostBand({
  event,
  time,
  back,
  note,
  actions,
}: {
  event: Pick<EventDetails, "event_type" | "title" | "event_date" | "location_name" | "theme_color" | "header_pattern">;
  /** "2:00 – 5:00 PM PT", or null without a time. */
  time: string | null;
  /** The link back to the Events tab, or nothing on the support page, which has its own. */
  back?: { href: string; label: string };
  /** A line under when and where, like who made the event. */
  note?: ReactNode;
  /** Share, Preview and More actions. */
  actions?: ReactNode;
}) {
  const theme = eventTheme(event.event_type);
  const hostColor = normalizeThemeColor(event.theme_color);
  const colors = hostColor ? themeColors(hostColor) : null;
  const vars = colors ? hostColorVars(colors) : undefined;
  const pattern = eventPatternStyle(eventPattern(event.header_pattern).id);

  return (
    <header className={cx("relative overflow-hidden", colors ? HOST_FILL : theme.bg)} style={vars}>
      {pattern && <div aria-hidden="true" className="absolute inset-0 opacity-70 dark:opacity-10" style={pattern} />}
      <div className="relative container mx-auto flex flex-col gap-6 px-4 pt-5 pb-7 sm:pb-8">
        {back && (
          <Link
            href={back.href}
            className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-secondary hover:text-primary max-sm:min-h-11"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            {back.label}
          </Link>
        )}
        {/* On phones the buttons wrap under the name, and the "More actions"
            button sits at the top right instead of on a line of its own. */}
        <div className="relative flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0 max-md:pr-12">
            <p
              className={cx("text-sm font-semibold tracking-wide uppercase", colors ? HOST_INK : theme.text)}
              style={vars}
            >
              {eventTypeLabel(event.event_type)}
            </p>
            <h1 className="mt-1 font-display text-3xl leading-tight font-bold text-balance text-primary sm:text-4xl">
              {event.title}
            </h1>
            <div className="mt-2 flex flex-col gap-0.5 text-secondary sm:flex-row sm:flex-wrap sm:gap-x-4">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays aria-hidden="true" className="size-4 shrink-0" />
                {event.event_date ? `${formatEventDate(event.event_date)}${time ? ` · ${time}` : ""}` : "No date yet"}
              </span>
              {event.location_name && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin aria-hidden="true" className="size-4 shrink-0" />
                  {event.location_name}
                </span>
              )}
            </div>
            {note && <p className="mt-2 text-sm text-secondary">{note}</p>}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
        </div>
      </div>
    </header>
  );
}
