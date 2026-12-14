// The band at the top of an event's host page, in the invitation's design,
// with the event's name, when and where, and the buttons for the whole event.
// The tabs sit under it (src/components/event-tabs.tsx).
//
// It shows what fills the page behind the invitation: the scene, or a photo
// that's behind it all. With neither, it's the cover's color and pattern, or
// the background's color when the host chose no card (eventPaint).

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, CalendarDays, MapPin, Users } from "lucide-react";
import { eventTheme, eventTypeLabel, formatEventDate, type EventDetails } from "@/lib/events";
import { titleFontStyle } from "@/app/invitation-fonts";
import { CoverPhoto, ON_PHOTO, type DesignedWords } from "@/components/designed-list";
import { normalizeThemeColor, themeColors } from "@/lib/event-colors";
import { HOST_FILL, HOST_INK, hostColorVars } from "@/lib/host-colors";
import { eventBackdrop, eventDesign, eventPattern, hasDesignedCover, invitationScene, photoPlacement } from "@/lib/event-design";
import { eventPatternStyle } from "@/lib/event-band-style";
import { scenePicture, type EventScene } from "@/lib/event-scenes";
import { BACKDROP_FILL, SCENE_INK, backdropVars, sceneInkVars } from "@/lib/invitation-style";
import { cx } from "@/lib/utils/cx";

/** What the invitation's design is drawn from. */
export type EventLook = Pick<
  EventDetails,
  "event_type" | "image_url" | "theme_color" | "header_pattern" | "title_font" | "design"
>;

/**
 * The fill under the event's name where no picture is: the cover's color and
 * pattern, or the background's color when the host chose no card, since the
 * cover's color then shows nowhere on the invitation.
 */
export function eventPaint(event: EventLook) {
  const design = eventDesign(event.design);
  const noCard = design.cover === "none" && hasDesignedCover(design, event.image_url);
  const backdrop = noCard ? eventBackdrop(design, event.theme_color, event.event_type, event.image_url) : null;
  if (backdrop) return { className: BACKDROP_FILL, style: backdropVars(backdrop), ink: "text-tertiary", pattern: null };
  const theme = eventTheme(event.event_type);
  const hostColor = normalizeThemeColor(event.theme_color);
  const tile = eventPatternStyle(eventPattern(event.header_pattern).id);
  return {
    className: hostColor ? HOST_FILL : theme.bg,
    style: hostColor ? hostColorVars(themeColors(hostColor)) : undefined,
    ink: hostColor ? HOST_INK : theme.text,
    pattern: tile && <div aria-hidden="true" className="absolute inset-0 opacity-70 dark:opacity-10" style={tile} />,
  };
}

// The shade under the words on a scene, by the color of the words. White words
// need a stronger one, since a bright cloud can be right behind them. On a
// phone it covers the words and fades out under the buttons. On a wider
// screen it fades out to the right.
const SHADES: Record<EventScene["ink"], string> = {
  light: "[--shade:82%] [--shade-left:88%]",
  dark: "[--shade:55%] [--shade-left:72%]",
};
const SHADE = [
  "[--words:color-mix(in_srgb,var(--scene-wash)_var(--shade),transparent)]",
  "bg-[linear-gradient(to_bottom,var(--words)_68%,color-mix(in_srgb,var(--scene-wash)_20%,transparent))]",
  "md:bg-[linear-gradient(to_right,color-mix(in_srgb,var(--scene-wash)_var(--shade-left),transparent),var(--words)_50%,transparent_80%)]",
].join(" ");

/**
 * The scene across the band. The band is wide and short, so it shows the part
 * a third of the way down: the top of many scenes is only sky. The words sit
 * on the left, where a scene can have a tree or a moon, so a shade of the
 * picture's own color goes behind them.
 */
function BandScene({ scene }: { scene: EventScene }) {
  return (
    <div aria-hidden="true" className={cx("absolute inset-0", SCENE_INK)} style={sceneInkVars(scene)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- already the right size and format */}
      <img
        src={scenePicture(scene.id, "wide")}
        alt=""
        className="size-full object-cover object-[50%_35%] dark:brightness-[0.58] dark:saturate-90"
      />
      <div className={cx("absolute inset-0 dark:opacity-60", SHADES[scene.ink], SHADE)} />
    </div>
  );
}

export function EventHostBand({
  event,
  time,
  hosts,
  back,
  note,
  actions,
}: {
  event: EventLook & Pick<EventDetails, "title" | "event_date" | "location_name">;
  /** "2:00 – 5:00 PM PT", or null without a time. */
  time: string | null;
  /** Who hosts it, as the invitation says it, or the hosts' own names. */
  hosts?: string | null;
  /** The link back to the Events tab, or nothing on the support page, which has its own. */
  back?: { href: string; label: string };
  /** A line under when and where, like who made the event. */
  note?: ReactNode;
  /** Share, Preview and More actions. */
  actions?: ReactNode;
}) {
  const design = eventDesign(event.design);
  const scene = invitationScene(design, event.image_url);
  const photo = photoPlacement(design, event.image_url) === "behind" ? event.image_url : null;
  const paint = scene || photo ? null : eventPaint(event);
  const words: DesignedWords = photo
    ? ON_PHOTO
    : scene
      ? { box: SCENE_INK, style: sceneInkVars(scene), label: "", title: "", secondary: "" }
      : { box: "", label: paint!.ink, title: "text-primary", secondary: "text-secondary" };
  const fontStyle = titleFontStyle(event.title_font);

  return (
    <header
      className={cx("relative overflow-hidden", photo ? "bg-gray-900" : paint?.className)}
      style={paint?.style}
    >
      {photo ? <CoverPhoto src={photo} /> : scene ? <BandScene scene={scene} /> : paint?.pattern}
      <div className="relative container mx-auto flex flex-col gap-6 px-4 pt-5 pb-7 sm:pb-8">
        {back && (
          <Link
            href={back.href}
            className={cx(
              "inline-flex items-center gap-1.5 self-start text-sm font-medium max-sm:min-h-11",
              paint ? "text-secondary hover:text-primary" : cx(words.box, words.secondary, "hover:underline"),
            )}
            style={words.style}
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            {back.label}
          </Link>
        )}
        {/* On phones the buttons wrap under the name, and the "More actions"
            button sits at the top right instead of on a line of its own. */}
        <div className="relative flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className={cx("min-w-0 max-md:pr-12", words.box)} style={words.style}>
            <p className={cx("text-sm font-semibold tracking-wide uppercase", words.label)}>
              {eventTypeLabel(event.event_type)}
            </p>
            <h1
              className={cx("mt-1 font-display text-3xl leading-tight font-bold text-balance sm:text-4xl", words.title)}
              style={fontStyle}
            >
              {event.title}
            </h1>
            <div className={cx("mt-2 flex flex-col gap-0.5 sm:flex-row sm:flex-wrap sm:gap-x-4", words.secondary)}>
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
              {hosts && (
                <span className="inline-flex items-center gap-1.5">
                  <Users aria-hidden="true" className="size-4 shrink-0" />
                  Hosted by {hosts}
                </span>
              )}
            </div>
            {note && <p className={cx("mt-2 text-sm", words.secondary)}>{note}</p>}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
        </div>
      </div>
    </header>
  );
}
