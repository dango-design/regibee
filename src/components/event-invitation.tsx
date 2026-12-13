import { Fragment } from "react";
import {
  Ban,
  CalendarDays,
  ChevronRight,
  Clock,
  Gift,
  Hourglass,
  MapPin,
  Megaphone,
  Shuffle,
  Video,
} from "lucide-react";
import {
  eventTheme,
  formatEventDate,
  formatEventTime,
  mapsUrl,
  type EventDetails,
  type GiftExchange,
  type GuestWishList,
  type LinkedRegistry,
} from "@/lib/events";
import type { InvitationUpdate } from "@/lib/event-updates";
import { eventCountdown } from "@/lib/occasions";
import type { InvitationEvent, InvitationRegistry } from "@/lib/invitation-page-types";
import { GuestWishLists } from "@/components/guest-wish-lists";
import { SignupSheetSection } from "@/components/signup-sheet";
import type { InvitationSignup } from "@/lib/invitation-page-types";
import { cx } from "@/lib/utils/cx";
import { accentColors, normalizeThemeColor, themeColors, type AccentColors } from "@/lib/event-colors";
import { HOST_FILL, HOST_INK, hostColorVars } from "@/lib/host-colors";
import {
  bandIcon,
  accentColor,
  eventBackdrop,
  giftListsColor,
  eventDesign,
  eventPattern,
  hasDesignedCover,
  invitationScene,
  openingTime,
  photoPlacement,
  playedCoverMotion,
  playedOpening,
  replyBurst,
  type InvitationSectionId,
} from "@/lib/event-design";
import { eventIconComponent } from "@/lib/event-icons";
import {
  BACKDROP_FILL,
  BAND_ARCH_PADDING,
  SECTION_CARD,
  SCENE_INK,
  SCENE_WASH,
  SECTION_GROUP,
  accentScope,
  backdropVars,
  bandFrameLines,
  bandShapeClass,
  sceneInkVars,
  sectionSurface,
} from "@/lib/invitation-style";
import { INVITATION_MOTION_CSS, TWINKLES, iconMotion, openingSeenScript } from "@/lib/invitation-motion";
import type { EventScene, SceneShape } from "@/lib/event-scenes";
import { InvitationSceneLayer } from "@/components/invitation-scene";
import { OpeningPuff, ReplyEffectProvider, SnowOnCard, TiltOnHover } from "@/components/invitation-motion";
import { eventPatternStyle } from "@/lib/event-band-style";
import { videoHost } from "@/lib/event-rsvp-rules";
import type { InvitationGuestList } from "@/lib/event-guest-list";
import { bodyFontStyle, titleFontStyle } from "@/app/invitation-fonts";
import { EventGuestList } from "@/components/event-guest-list";
import { joinedParts } from "@/lib/shown-hosts";
import { AddToCalendarButton, OpenInMapsButton } from "@/components/event-detail-actions";
import { ListBand } from "@/components/list-swatch";

// The invitation's data types are shared with the phone app.
export type { InvitationEvent, InvitationRegistry };

export interface EventInvitationProps {
  event: InvitationEvent;
  /** The registries the event links, in order. */
  registries?: InvitationRegistry[];
  /** @deprecated One registry, from before events could link several. Use registries. */
  registry?: LinkedRegistry | null;
  /** The event's gift exchange, when it has one. */
  exchange?: Pick<GiftExchange, "kind" | "budget" | "draw_by" | "mailed" | "drawn_at" | "address_audience"> | null;
  /**
   * Everyone gives everyone: each guest's wishlist, for the event's guests
   * and hosts only. They share one section with the lists the host linked.
   * Leave it out for anyone else, who sees only the host's lists there.
   */
  wishLists?: { lists: GuestWishList[]; waitingCount?: number } | null;
  /**
   * The event's slug and the guest's RSVP token. With both, gift links go
   * through the event, which tells the registry who the guest is.
   */
  eventSlug?: string;
  guestToken?: string | null;
  /** Add-to-calendar links, when the event has a date. */
  calendar?: { google: string; ics: string } | null;
  /** The event's sign-up sheet, as this guest sees it. */
  signup?: InvitationSignup | null;
  /**
   * A meal train's drop-off address, held back until the guest signs up.
   * The event passed in has no address; this says there is one.
   */
  addressHidden?: boolean;
  /**
   * The host shows the address and the link for joining online only to
   * guests, and this viewer isn't one yet. The event passed in has neither.
   */
  detailsHidden?: boolean;
  /**
   * The host's messages, and changes to the date, time or place for a guest
   * who answered before them, newest first. Ones marked `earlier` fold away.
   */
  updates?: InvitationUpdate[];
  /**
   * The guest's reply: the RSVP form, and the Secret Santa card once names are
   * drawn. It comes right after the details and the host's updates, before
   * everyone's wishlists and the sign-up sheet.
   */
  reply?: React.ReactNode;
  /**
   * The words on a button at the top that jumps to the reply, like "RSVP".
   * Leave it out when there's nothing to answer: the guest has replied, the
   * event has passed, or only invited guests can reply.
   */
  replyCta?: string | null;
  /**
   * Today's date (YYYY-MM-DD) where the event is, for the countdown under the
   * title ("12 days to go"). Stories pass a fixed date.
   */
  today?: string | null;
  /**
   * Who's coming, when the host shows the guest list. It comes after the
   * reply. Names only for guests on their own link and hosts.
   */
  guestList?: InvitationGuestList | null;
  /** The comment wall (EventComments), when the host allows comments and the viewer can see them. */
  comments?: React.ReactNode;
  /** What comes last, such as group gifts. */
  children?: React.ReactNode;
  /** Put in front of the registry link. The demo passes "/demo". */
  basePath?: string;
  /**
   * Always one column, as on a phone, whatever the window's width. The event
   * form's preview passes it to show the phone layout in a narrow pane.
   */
  stacked?: boolean;
  /**
   * The page has the site's sticky top bar (Nav, 4rem tall). On a wide
   * screen the cover then stops below it instead of sliding under it.
   */
  belowNav?: boolean;
  /**
   * The event's slug, on the page guests open: the opening then plays only
   * the first time they open it in this browser. Without it, such as in the
   * designer's preview, it plays every time it's drawn.
   */
  openingOnce?: string;
  /** The designer's preview: what it plays again. */
  preview?: PreviewPlay;
}

/** What the designer's preview plays. Going up plays the opening or the reply effect again. */
export interface PreviewPlay {
  opening: number;
  reply: number;
  /** The last reply effect that played, so one picked while the preview was away plays when it's back. */
  replyShown?: React.RefObject<number>;
}

/**
 * The event's name. With `split`, each word is its own box, so an opening can
 * bring them in one at a time and the foil can shine on each
 * (INVITATION_MOTION_CSS). Screen readers still read one line.
 */
function TitleText({ children, split }: { children: string; split: boolean }) {
  if (!split) return <>{children}</>;
  return (
    <>
      {children
        .trim()
        .split(/\s+/)
        .map((word, i) => (
          <Fragment key={i}>
            {i > 0 && " "}
            <span className="title-word" style={{ "--n": i + 1 } as React.CSSProperties}>
              {word}
            </span>
          </Fragment>
        ))}
    </>
  );
}

/** The words' place in line for an opening that brings them in one at a time: after the title's. */
function nth(n: number) {
  return { "--n": n } as React.CSSProperties;
}

/**
 * "Hosted by" and the names, each host who asked for it linked to their
 * profile (src/lib/shown-hosts.ts). Without links, the saved text.
 */
function HostedBy({ event }: { event: InvitationEvent }) {
  const people = event.hosted_by_people;
  if (!people?.length) return <>Hosted by {event.hosted_by}</>;
  return (
    <>
      Hosted by{" "}
      {joinedParts(people).map((part, i) =>
        typeof part === "string" ? (
          <Fragment key={i}>{part}</Fragment>
        ) : part.href ? (
          <a
            key={i}
            href={part.href}
            className="underline decoration-1 underline-offset-[3px] outline-focus-ring hover:decoration-2 focus-visible:outline-2"
          >
            {part.name}
          </a>
        ) : (
          <Fragment key={i}>{part.name}</Fragment>
        ),
      )}
    </>
  );
}

function DetailRow({
  icon: Icon,
  action,
  children,
}: {
  icon: typeof CalendarDays;
  /** A round button at the end of the row, such as Add to calendar. */
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary">
        <Icon aria-hidden="true" className="size-4.5 text-brand-tertiary" />
      </span>
      <div className="min-w-0 flex-1 pt-1.5 text-secondary">{children}</div>
      {action}
    </div>
  );
}

/** How long until the event, as a small pill under its name. In a pale shade of the host's accent, when they picked one. */
function Countdown({ label, accent }: { label: string; accent: AccentColors | null }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-primary shadow-xs ring-1 [text-shadow:none]",
        accent
          ? "bg-(--accent-soft) ring-(--accent-ink)/25 dark:bg-(--accent-soft-dark) dark:ring-(--accent-ink-dark)/30"
          : "bg-primary ring-secondary",
      )}
      style={
        accent
          ? ({
              "--accent-ink": accent.ink,
              "--accent-ink-dark": accent.darkInk,
              "--accent-soft": accent.soft,
              "--accent-soft-dark": accent.darkSoft,
            } as React.CSSProperties)
          : undefined
      }
    >
      <Hourglass
        aria-hidden="true"
        className={cx("size-4", accent ? "text-(--accent-ink) dark:text-(--accent-ink-dark)" : "text-brand-tertiary")}
      />
      {label}
    </span>
  );
}

/** Jumps to the RSVP form, for a guest who hasn't answered yet. In the host's accent color, when they picked one. */
function ReplyButton({ label, accent }: { label: string; accent: AccentColors | null }) {
  return (
    <a
      href="#reply"
      className={cx(
        "inline-flex items-center justify-center rounded-lg px-4 py-2 [text-shadow:none] text-sm font-semibold shadow-xs transition focus-visible:ring-2 focus-visible:ring-brand-solid focus-visible:ring-offset-2 focus-visible:outline-none max-sm:min-h-11",
        accent ? "ring-1 ring-black/10 ring-inset hover:brightness-95" : "bg-brand-solid text-primary_on-brand hover:bg-brand-solid_hover",
      )}
      style={accent ? { backgroundColor: accent.solid, color: accent.onSolid } : undefined}
    >
      {label}
    </a>
  );
}

/** "Mar 5", the day it was posted where the event is. */
function formatPosted(iso: string, timeZone: string | null) {
  const options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" };
  try {
    return new Date(iso).toLocaleDateString("en-US", { ...options, timeZone: timeZone || "UTC" });
  } catch {
    return new Date(iso).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });
  }
}

function UpdateItem({ update, timeZone }: { update: InvitationUpdate; timeZone: string | null }) {
  return (
    <li className="flex flex-col gap-0.5 py-2.5 first:pt-0 last:pb-0">
      {update.kind === "message" ? (
        <>
          <p className="text-sm font-medium text-primary">{update.subject}</p>
          <p className="text-sm whitespace-pre-line text-secondary">{update.body}</p>
        </>
      ) : (
        <p className="text-sm font-medium text-primary">{update.body}</p>
      )}
      <p className="text-xs text-tertiary">
        <time dateTime={update.created_at}>{formatPosted(update.created_at, timeZone)}</time>
      </p>
    </li>
  );
}

/**
 * What the host told guests after the invitation went out: their messages,
 * and a line for each new date, time or place for guests who answered before
 * it. Kept small, since most are read once. Updates the guest saw on an
 * earlier visit fold away behind one line (updatesForGuest).
 */
function HostUpdates({ updates, timeZone }: { updates: InvitationUpdate[]; timeZone: string | null }) {
  const fresh = updates.filter((u) => !u.earlier);
  const earlier = updates.filter((u) => u.earlier);
  const earlierList = earlier.length > 0 && (
    <details className="group">
      <summary className="cursor-pointer list-none text-sm font-medium text-tertiary hover:text-secondary max-sm:flex max-sm:min-h-11 max-sm:items-center [&::-webkit-details-marker]:hidden">
        {earlier.length === 1 ? "1 earlier update" : `${earlier.length} earlier updates`}
        <ChevronRight aria-hidden="true" className="ml-0.5 inline size-4 transition group-open:rotate-90" />
      </summary>
      <ol className="mt-2 flex flex-col divide-y divide-secondary">
        {earlier.map((update) => (
          <UpdateItem key={update.id} update={update} timeZone={timeZone} />
        ))}
      </ol>
    </details>
  );
  return (
    <section
      aria-labelledby="updates-heading"
      className={cx("flex flex-col gap-2 rounded-2xl border border-secondary px-4 py-3", SECTION_CARD)}
    >
      <h2 id="updates-heading" className="flex items-center gap-1.5 text-sm font-medium text-tertiary">
        <Megaphone aria-hidden="true" className="size-4 text-brand-tertiary" />
        Updates from the host
      </h2>
      {fresh.length > 0 && (
        <ol className="flex flex-col divide-y divide-secondary">
          {fresh.map((update) => (
            <UpdateItem key={update.id} update={update} timeZone={timeZone} />
          ))}
        </ol>
      )}
      {earlierList}
    </section>
  );
}

/**
 * The event as guests see it: the invitation picture or a band in the
 * event's color, a countdown, then the sections in the host's order: by
 * default the details (gifts among them), the host's message and updates,
 * the RSVP form and the rest. The public event page and the demo both use it.
 */
export function EventInvitation({
  event,
  registries: registryList,
  registry,
  exchange = null,
  wishLists = null,
  eventSlug,
  guestToken,
  calendar,
  signup = null,
  addressHidden = false,
  detailsHidden = false,
  updates = [],
  reply,
  replyCta = null,
  today = null,
  guestList = null,
  comments,
  children,
  basePath = "",
  stacked = false,
  belowNav = false,
  openingOnce,
  preview,
}: EventInvitationProps) {
  const registries: InvitationRegistry[] = registryList ?? (registry ? [registry] : []);
  const giftHref = (slug: string) =>
    guestToken && eventSlug && !basePath
      ? `/e/${eventSlug}/gifts?g=${encodeURIComponent(guestToken)}&to=${encodeURIComponent(slug)}`
      : `${basePath}/r/${slug}`;
  const theme = eventTheme(event.event_type);
  // The host's own color, when they picked one (src/lib/event-colors.ts).
  const hostColor = normalizeThemeColor(event.theme_color);
  const colors = hostColor ? themeColors(hostColor) : null;
  const time = formatEventTime(event);
  const map = mapsUrl(event);
  // Everyone gives everyone: the host's lists and the guests' lists are all
  // the same kind of thing, so they share one section instead of Gifts.
  const everyone = exchange?.kind === "everyone";
  // "12 days to go", "Tomorrow" or "Today". Nothing once the day has passed,
  // or when the event is cancelled.
  const cancelled = Boolean(event.cancelled_at);
  // The rest of the host's design: the band's shape and frame, the font of
  // its other words, the countdown and the order of the sections (src/lib/event-design.ts).
  const design = eventDesign(event.design);
  const countdown = today && !cancelled && design.countdown ? eventCountdown(event.event_date, today) : null;
  // The host's design: the pattern on the band and the font of the name (src/lib/event-design.ts).
  const pattern = eventPatternStyle(eventPattern(event.header_pattern).id);
  const fontStyle = titleFontStyle(event.title_font);
  const bodyStyle = bodyFontStyle(design.bodyFont);
  const frameLines = bandFrameLines(design.frame, design.shape);
  const iconId = bandIcon(design, event.event_type);
  // Where the host's photo goes: on top in place of the cover, behind it all,
  // or in a frame on the cover. Null without a photo.
  const placement = photoPlacement(design, event.image_url);
  // The scene behind it all, and whether the name sits on a card or straight
  // on what's behind. Without a card everything is one column, so the name
  // has the top of the picture to itself.
  const scene = invitationScene(design, event.image_url);
  const noCard = design.cover === "none" && hasDesignedCover(design, event.image_url);
  const oneColumn = stacked || noCard;
  // What moves (src/lib/invitation-motion.ts).
  const opening = playedOpening(design, event.header_pattern, event.image_url);
  const coverMotion = playedCoverMotion(design, event.header_pattern, event.image_url);
  const moves = opening !== "none" || coverMotion !== "none";
  const splitTitle = opening === "words" || opening === "write" || coverMotion === "foil";
  const titleWords = event.title.trim().split(/\s+/).length;
  const openingClass = opening !== "none" && `opening-${opening}`;
  const partClass = opening !== "none" && "opening-part";
  const foilClass = coverMotion === "foil" && cx("cover-foil", scene?.ink === "light" && (noCard || placement === "top") && "foil-light");
  const confettiColors = [colors?.fill ?? "#a0e4d4", colors?.ink ?? "#004659", "#f1cd78", "#ffffff"];
  const onScene = scene ? { className: SCENE_INK, style: sceneInkVars(scene) } : null;
  // On a wide screen the cover stays put while the sections scroll by. It
  // stops 1.5rem from the top of the window, or 1.5rem below the top bar.
  const stickyCover = oneColumn ? null : belowNav ? "lg:sticky lg:top-[5.5rem]" : "lg:sticky lg:top-6";
  // The host's accent: the RSVP buttons and the countdown pill. Null for Regibee's own.
  const accentHex = accentColor(design);
  const accent = accentHex ? accentColors(accentHex) : null;
  const BandIcon = iconId ? eventIconComponent(iconId) : null;
  // Gifts are a detail row when the host gave a note or linked a list
  // (everyone's wishlists show below instead).
  const giftRow = !everyone && (registries.length > 0 || Boolean(event.gift_note));
  const hasDetails = Boolean(
    event.event_date ||
      event.location_name ||
      event.location_address ||
      event.video_url ||
      addressHidden ||
      detailsHidden ||
      event.rsvp_by ||
      giftRow,
  );

  // Each section under the band, by id. The host puts them in order
  // (design.sections); each shows only when it has something.
  const sections: Record<InvitationSectionId, React.ReactNode> = {
    details: hasDetails && (
      <div
        className={cx(
          "flex flex-col gap-4 rounded-2xl border border-secondary bg-primary p-4 sm:p-5",
          SECTION_CARD,
          // A cancelled event's details stay, faded, so guests can tell which event it was.
          cancelled && "opacity-60",
        )}
      >
        {event.event_date && (
          <DetailRow
            icon={CalendarDays}
            action={calendar && <AddToCalendarButton google={calendar.google} ics={calendar.ics} />}
          >
            <p className="font-medium text-primary">{formatEventDate(event.event_date)}</p>
            {time && <p>{time}</p>}
          </DetailRow>
        )}
        {(event.location_name || event.location_address) && (
          <DetailRow icon={MapPin} action={map && <OpenInMapsButton href={map} />}>
            {event.location_name && <p className="font-medium text-primary">{event.location_name}</p>}
            {event.location_address && <p className="whitespace-pre-line">{event.location_address}</p>}
          </DetailRow>
        )}
        {event.video_url && (
          <DetailRow icon={Video}>
            <p className="font-medium text-primary">Join online</p>
            <a
              href={event.video_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block text-sm font-medium break-all text-brand-tertiary hover:underline max-sm:inline-flex max-sm:min-h-11 max-sm:items-center"
            >
              {videoHost(event.video_url)}
            </a>
          </DetailRow>
        )}
        {addressHidden && (
          <DetailRow icon={MapPin}>
            <p>The drop-off address shows here once you sign up for a day.</p>
          </DetailRow>
        )}
        {detailsHidden && !addressHidden && (
          <DetailRow icon={MapPin}>
            <p>The address shows here once you&apos;re on the guest list.</p>
          </DetailRow>
        )}
        {event.rsvp_by && (
          <DetailRow icon={Clock}>
            <p>Please reply by {formatEventDate(event.rsvp_by)}</p>
          </DetailRow>
        )}
        {/* Gifts are one more detail of the event, like the place. With no
            note and no list, there's no row: the invitation doesn't say
            anything about gifts the host didn't. When everyone gives
            everyone, the lists are in everyone's wishlists below instead. */}
        {giftRow && (
          <DetailRow icon={Gift}>
            {event.gift_note && <p className="whitespace-pre-line">{event.gift_note}</p>}
            {/* Each list as a small card with its header's color and pattern, or
                its photo, so it looks like the list it opens. Only its title:
                the list's own page says whose it is and what's left. */}
            {registries.map((linked) => (
              <a
                key={linked.slug}
                href={giftHref(linked.slug)}
                className="group mt-2 flex items-stretch overflow-hidden rounded-xl border border-secondary bg-primary transition duration-100 ease-linear first:mt-0 hover:bg-primary_hover"
              >
                <ListBand look={linked.look} />
                <span className="flex min-w-0 flex-1 items-center gap-2 py-3 pr-3 pl-3.5">
                  <span className="min-w-0 flex-1 font-medium break-words text-primary">{linked.title}</span>
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4 shrink-0 text-fg-quaternary transition motion-safe:group-hover:translate-x-0.5"
                  />
                </span>
              </a>
            ))}
          </DetailRow>
        )}
      </div>
    ),
    message: event.message && (
      // A card only on a background (SECTION_CARD draws nothing on its own).
      <div className={SECTION_CARD} data-invitation-part="words">
        <p className="text-lg leading-relaxed whitespace-pre-line text-secondary" style={bodyStyle}>
          {event.message}
        </p>
      </div>
    ),
    updates: updates.length > 0 && <HostUpdates updates={updates} timeZone={event.time_zone} />,
    reply: reply && (
      // The button at the top jumps here.
      <div id="reply" className={cx("flex scroll-mt-6 flex-col gap-6", SECTION_GROUP)}>
        {reply}
      </div>
    ),
    guests: guestList && !cancelled && <EventGuestList guestList={guestList} />,
    wishlists: everyone && (
      <GuestWishLists
        lists={wishLists?.lists ?? null}
        registries={registries}
        giftNote={event.gift_note}
        budget={exchange.budget}
        mailed={exchange.mailed}
        addresses={exchange.address_audience}
        themeColor={giftListsColor(design, event.theme_color, event.image_url)}
        eventSlug={eventSlug}
        guestToken={guestToken}
        waitingCount={wishLists?.waitingCount}
        basePath={basePath || undefined}
      />
    ),
    signup: signup && <SignupSheetSection signup={signup} />,
    exchange: exchange && exchange.kind !== "everyone" && (
      <section
        aria-labelledby="exchange-heading"
        className={cx("flex items-start gap-3 rounded-2xl bg-mint-50 p-4 dark:bg-mint-500/10", SECTION_CARD)}
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary">
          <Shuffle aria-hidden="true" className="size-4.5 text-mint-800 dark:text-mint-300" />
        </span>
        <div className="min-w-0 pt-1">
          <h2 id="exchange-heading" className="font-medium text-primary">
            Gift exchange
          </h2>
          <p className="mt-1 text-secondary">
            Draw a name and give that person a gift{exchange.budget ? `, about ${exchange.budget}` : ""}.
          </p>
          <p className="mt-1 text-sm text-tertiary">
            {exchange.drawn_at
              ? "Names have been drawn."
              : exchange.draw_by
                ? `Names are drawn by ${formatEventDate(exchange.draw_by)}.`
                : "Names are drawn once everyone's in."}{" "}
            {exchange.mailed ? "Gifts are mailed." : "Bring your gift to the party."}
          </p>
        </div>
      </section>
    ),
    comments,
  };

  const ordered = design.sections.map((id) => (sections[id] ? <Fragment key={id}>{sections[id]}</Fragment> : null));
  const surface = sectionSurface(design, event.image_url);

  const puff = opening === "puff" && <OpeningPuff key={preview?.opening} colors={confettiColors} />;

  return (
    <ReplyEffectProvider
      burst={cancelled ? null : replyBurst(design, event.image_url)}
      colors={confettiColors}
      contained={Boolean(preview)}
      demo={preview?.reply}
      demoShown={preview?.replyShown}
      demoWait={openingTime(opening)}
    >
    {moves && (
      <style href="invitation-motion" precedence="medium">
        {INVITATION_MOTION_CSS}
      </style>
    )}
    {opening !== "none" && openingOnce && (
      <script dangerouslySetInnerHTML={{ __html: openingSeenScript(openingOnce) }} />
    )}
    {/* The picture or the band is the card: on a wide screen it stays on the
        left while the rest scrolls by on the right.
        accentScope lets buttons inside, like the RSVP form's, take the host's accent (ACCENT_BUTTON). */}
    <div
      className={cx(
        "relative mx-auto w-full max-w-xl",
        !oneColumn && "lg:grid lg:max-w-5xl lg:grid-cols-2 lg:items-start lg:gap-12",
        accentScope(accent).className,
      )}
      style={accentScope(accent).style}
    >
      {placement === "top" ? (
        <div data-invitation-part="cover" className={cx(stickyCover)}>
          {/* eslint-disable-next-line @next/next/no-img-element -- uploaded pictures of any size, from Supabase Storage */}
          <img
            src={event.image_url!}
            alt={`${event.title} invitation`}
            // Below the top bar, a short window can't fit 80vh under it, so
            // the photo shrinks to keep its bottom in the window.
            className={cx(
              "mx-auto block h-auto max-h-[80vh] w-auto max-w-full rounded-2xl shadow-lg ring-1 ring-black/5 dark:ring-white/10",
              !stacked && belowNav && "lg:max-h-[min(80vh,calc(100svh-7rem))]",
            )}
          />
        </div>
      ) : placement === "behind" ? (
        // The photo is behind it all (InvitationBackdrop draws it), so the
        // top is the words alone, in white on it. A soft dark glow behind
        // them and their shadow keep them readable on a bright, busy photo,
        // and leave the rest of the photo bright.
        <div
          data-invitation-part="cover"
          key={preview?.opening}
          className={cx(
            "relative isolate px-2 py-8 text-center text-white [text-shadow:0_1px_2px_rgb(0_0_0/0.5),0_2px_16px_rgb(0_0_0/0.4)]",
            !stacked && "sm:py-12 lg:flex lg:min-h-[30rem] lg:flex-col lg:justify-center",
            stickyCover,
            openingClass,
          )}
        >
          {puff}
          <div className={cx("relative flex flex-col items-center gap-3", foilClass && "cover-foil foil-light")}>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-x-4 -inset-y-6 -z-10 rounded-[50%] bg-black/40 blur-2xl dark:bg-black/50"
            />
            <h1
              data-invitation-part="title"
              className={cx(
                "font-display text-4xl leading-tight font-bold text-balance",
                !stacked && "sm:text-5xl",
                !fontStyle && "tracking-tight",
              )}
              style={fontStyle}
            >
              <TitleText split={splitTitle}>{event.title}</TitleText>
            </h1>
            {event.event_date && (
              <p className={cx("text-lg font-semibold", partClass)} style={nth(titleWords + 1)}>
                {formatEventDate(event.event_date)}
                {time && <span className="block font-normal">{time}</span>}
              </p>
            )}
            {event.hosted_by && (
              <p data-invitation-part="words" className={cx("text-lg", partClass)} style={{ ...nth(titleWords + 2), ...bodyStyle }}>
                <HostedBy event={event} />
              </p>
            )}
            {(countdown || replyCta) && (
              <div className={cx("mt-2 flex flex-wrap items-center justify-center gap-3", partClass)} style={nth(titleWords + 3)}>
                {countdown && <Countdown label={countdown} accent={accent} />}
                {replyCta && <ReplyButton label={replyCta} accent={accent} />}
              </div>
            )}
          </div>
        </div>
      ) : noCard ? (
        // No card: the name, who's hosting and the RSVP button straight on
        // the scene or the background. A photo in a frame still shows above.
        <div
          data-invitation-part="cover"
          key={preview?.opening}
          className={cx(
            "relative isolate flex flex-col items-center justify-center px-2 py-10 text-center",
            scene ? (stacked ? "min-h-[27rem]" : "min-h-[max(27rem,66svh)] sm:min-h-[max(34rem,66svh)]") : !stacked && "sm:py-16",
            onScene ? onScene.className : "text-primary",
            openingClass,
          )}
          style={onScene?.style}
        >
          {puff}
          <div className={cx("opening-card relative flex flex-col items-center gap-4", foilClass)}>
            {scene && <div aria-hidden="true" className={SCENE_WASH} />}
            {placement === "frame" && (
              <span className={cx("mb-1 rounded-full bg-primary p-1.5 shadow-md", partClass)} style={nth(0)}>
                {/* eslint-disable-next-line @next/next/no-img-element -- uploaded pictures of any size, from Supabase Storage */}
                <img
                  src={event.image_url!}
                  alt={`${event.title} photo`}
                  className={cx("block size-28 rounded-full object-cover", !stacked && "sm:size-36")}
                />
              </span>
            )}
            <h1
              data-invitation-part="title"
              className={cx(
                "font-display text-[2.75rem] leading-[1.12] font-bold text-balance",
                !stacked && "sm:text-[4.25rem]",
                !fontStyle && "tracking-tight",
              )}
              style={fontStyle}
            >
              <TitleText split={splitTitle}>{event.title}</TitleText>
            </h1>
            {event.hosted_by && (
              <p
                data-invitation-part="words"
                className={cx("text-lg font-medium text-balance", !scene && "text-secondary", partClass)}
                style={{ ...nth(titleWords + 1), ...bodyStyle }}
              >
                <HostedBy event={event} />
              </p>
            )}
            {(countdown || replyCta) && (
              <div className={cx("mt-1 flex flex-wrap items-center justify-center gap-3", partClass)} style={nth(titleWords + 2)}>
                {countdown && <Countdown label={countdown} accent={accent} />}
                {replyCta && <ReplyButton label={replyCta} accent={accent} />}
              </div>
            )}
          </div>
        </div>
      ) : (
        // Without a picture, the band in the event's color is the invitation:
        // its icon, the name, who's hosting and how long until it. The
        // occasion isn't shown: it's for the host, and the name says it. A
        // photo in a frame takes the icon's place. What opens around the card
        // or lies on its edge sits beside it, since the card clips what's in it.
        <div
          key={preview?.opening}
          className={cx("relative", opening !== "none" && "isolate [perspective:1300px]", stickyCover, openingClass)}
          style={colors ? hostColorVars(colors) : undefined}
        >
        {puff}
        <CardFrame tilt={coverMotion === "tilt"}>
        <div
          data-invitation-part="cover"
          className={cx(
            // Stacked keeps a phone's sizes on a wider screen too.
            "relative overflow-hidden px-6 py-10 text-center",
            !stacked && "sm:py-14 lg:flex lg:min-h-[30rem] lg:flex-col lg:justify-center",
            opening !== "none" && "opening-card",
            foilClass,
            coverMotion === "drift" && "cover-drift",
            coverMotion === "icon" && "cover-icon",
            bandShapeClass(design.shape),
            design.shape === "arch" && (stacked ? "pt-20" : BAND_ARCH_PADDING),
            colors ? HOST_FILL : theme.bg,
          )}
          style={colors ? hostColorVars(colors) : undefined}
        >
          {pattern && (
            <div
              aria-hidden="true"
              className="opening-pattern absolute inset-0 opacity-70 dark:opacity-10"
              style={{ ...pattern, "--tile": String(pattern.backgroundSize).split(" ")[0] } as React.CSSProperties}
            />
          )}
          {frameLines.map((line) => (
            <div
              key={line}
              aria-hidden="true"
              className={cx("opening-line", line, colors ? HOST_INK : theme.icon)}
              style={colors ? hostColorVars(colors) : undefined}
            />
          ))}
          {coverMotion === "twinkle" &&
            TWINKLES.map(([x, y], i) => (
              <span
                key={i}
                aria-hidden="true"
                className="cover-star absolute -m-2.5 size-5 bg-white"
                style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${i * 1.7}s` }}
              />
            ))}
          <div className="opening-words-box relative flex flex-col items-center gap-3">
            {placement === "frame" ? (
              <span className={cx("mb-1 rounded-full bg-primary p-1.5 shadow-md", partClass)} style={nth(0)}>
                {/* eslint-disable-next-line @next/next/no-img-element -- uploaded pictures of any size, from Supabase Storage */}
                <img
                  src={event.image_url!}
                  alt={`${event.title} photo`}
                  className={cx("block size-28 rounded-full object-cover", !stacked && "sm:size-36")}
                />
              </span>
            ) : BandIcon && (
              <span
                className={cx("flex size-14 items-center justify-center rounded-full bg-primary shadow-xs", partClass)}
                style={nth(0)}
              >
                <BandIcon
                  aria-hidden="true"
                  className={cx("size-7", iconMotion(iconId), colors ? HOST_INK : theme.icon)}
                  style={colors ? hostColorVars(colors) : undefined}
                />
              </span>
            )}
            <h1
              data-invitation-part="title"
              className={cx(
                "font-display text-4xl leading-tight font-bold text-balance text-primary",
                !stacked && "sm:text-5xl",
                !fontStyle && "tracking-tight",
              )}
              style={fontStyle}
            >
              <TitleText split={splitTitle}>{event.title}</TitleText>
            </h1>
            {event.hosted_by && (
              <p
                data-invitation-part="words"
                className={cx("text-lg text-secondary", partClass)}
                style={{ ...nth(titleWords + 1), ...bodyStyle }}
              >
                <HostedBy event={event} />
              </p>
            )}
            {(countdown || replyCta) && (
              <div className={cx("mt-2 flex flex-wrap items-center justify-center gap-3", partClass)} style={nth(titleWords + 2)}>
                {countdown && <Countdown label={countdown} accent={accent} />}
                {replyCta && <ReplyButton label={replyCta} accent={accent} />}
              </div>
            )}
          </div>
          {opening === "sweep" && <div aria-hidden="true" className="opening-only opening-shine absolute inset-0" />}
        </div>
        </CardFrame>
        {coverMotion === "snow" && <SnowOnCard shape={design.shape} />}
        {(opening === "envelope" || opening === "fold") && (
          <OpeningCovers
            kind={opening}
            fill={colors ? HOST_FILL : theme.bg}
            ink={colors ? HOST_INK : theme.icon}
            vars={colors ? hostColorVars(colors) : undefined}
            shape={bandShapeClass(design.shape)}
            pattern={pattern}
            icon={BandIcon}
          />
        )}
        </div>
      )}

      <div
        key={opening === "settle" ? `settle-${preview?.opening}` : undefined}
        className={cx("mt-6 flex flex-col gap-6", !oneColumn && "lg:mt-0", opening === "settle" && "opening-settle-after")}
      >
        {cancelled && <CancelledNotice note={event.cancel_note ?? null} />}
        {placement === "top" && (
          // On a scene, the words take its ink.
          <div
            key={preview?.opening}
            className={cx("relative isolate", onScene && cx(onScene.className, "py-2"), openingClass, foilClass)}
            style={onScene?.style}
          >
            {onScene && <div aria-hidden="true" className={SCENE_WASH} />}
            {puff}
            <h1
              data-invitation-part="title"
              className={cx(
                "font-display text-4xl leading-tight font-bold",
                !onScene && "text-primary",
                !fontStyle && "tracking-tight",
              )}
              style={fontStyle}
            >
              <TitleText split={splitTitle}>{event.title}</TitleText>
            </h1>
            {event.hosted_by && (
              <p
                data-invitation-part="words"
                className={cx("mt-2 text-lg", !onScene && "text-secondary", partClass)}
                style={{ ...nth(titleWords + 1), ...bodyStyle }}
              >
                <HostedBy event={event} />
              </p>
            )}
            {(countdown || replyCta) && (
              <div className={cx("mt-4 flex flex-wrap items-center gap-3", partClass)} style={nth(titleWords + 2)}>
                {countdown && <Countdown label={countdown} accent={accent} />}
                {replyCta && <ReplyButton label={replyCta} accent={accent} />}
              </div>
            )}
          </div>
        )}

        {/* On a background, the sections take the host's layout, opacity
            and border (sectionSurface in src/lib/invitation-style.ts). */}
        {/* data-invitation-part: the invitation designer's preview outlines
            the part the host is changing (InvitationPreview's highlight). */}
        {surface ? (
          <div data-invitation-part="sections" className={surface.outer} style={surface.style}>
            <div className={surface.inner || "contents"}>
              {ordered}
              {children}
            </div>
          </div>
        ) : (
          <div data-invitation-part="sections" className="flex flex-col gap-6">
            {ordered}
            {children}
          </div>
        )}
      </div>
    </div>
    </ReplyEffectProvider>
  );
}

/** Around the card: it leans toward the mouse when the host picked that. */
function CardFrame({ tilt, children }: { tilt: boolean; children: React.ReactNode }) {
  return tilt ? <TiltOnHover>{children}</TiltOnHover> : <>{children}</>;
}

/**
 * What lies over the card until it opens: an envelope it slides out of, or
 * its own front, which turns like a greeting card's. In the card's colors.
 * They're gone after the opening, and never show to a guest who has seen it
 * or asks for less motion (opening-only in src/lib/invitation-motion.ts).
 */
function OpeningCovers({
  kind,
  fill,
  ink,
  vars,
  shape,
  pattern,
  icon: CoverIcon,
}: {
  kind: "envelope" | "fold";
  fill: string;
  ink: string;
  vars: React.CSSProperties | undefined;
  shape: string;
  pattern: React.CSSProperties | null;
  icon: ReturnType<typeof eventIconComponent> | null;
}) {
  const over = "opening-only pointer-events-none absolute place-items-center overflow-hidden";
  if (kind === "fold") {
    return (
      <div aria-hidden="true" className={cx(over, "opening-lid inset-0 z-[3] shadow-lg", fill, shape)} style={vars}>
        {pattern && <div className="absolute inset-0 opacity-70 dark:opacity-10" style={pattern} />}
        {CoverIcon && (
          <span className="relative flex size-14 items-center justify-center rounded-full bg-primary shadow-xs">
            <CoverIcon className={cx("size-7", ink)} style={vars} />
          </span>
        )}
      </div>
    );
  }
  const paper = cx(over, fill, "inset-x-[4%]");
  return (
    <>
      <div aria-hidden="true" className={cx(paper, "opening-pocket top-[22%] bottom-[10%] z-0 rounded-lg brightness-75")} style={vars} />
      <div aria-hidden="true" className={cx(paper, "opening-pocket opening-pocket-front top-[22%] bottom-[10%] rounded-lg brightness-90")} style={vars} />
      <div aria-hidden="true" className={cx(paper, "opening-flap top-[22%] h-[38%] brightness-95")} style={vars} />
      <span
        aria-hidden="true"
        className="opening-only opening-seal absolute top-[46%] left-1/2 -ml-7 size-14 place-items-center rounded-full bg-primary shadow-md"
      >
        {CoverIcon && <CoverIcon className={cx("size-7", ink)} style={vars} />}
      </span>
    </>
  );
}

/**
 * The page behind an invitation: the host's photo, scene or backdrop
 * (src/lib/event-design.ts), or the page's own color. The public event page
 * and the demo's put the invitation in it.
 */
export function InvitationBackdrop({
  event,
  className,
  shape,
  children,
}: {
  event: Pick<InvitationEvent, "design" | "theme_color" | "event_type"> & { image_url?: string | null };
  className?: string;
  /** Which of a scene's pictures to draw, in the designer's preview. The page picks by the window's shape. */
  shape?: SceneShape;
  children: React.ReactNode;
}) {
  const design = eventDesign(event.design);
  if (photoPlacement(design, event.image_url) === "behind") {
    return (
      <div className={cx("relative isolate bg-gray-900", className)}>
        <PhotoBehind src={event.image_url!} />
        {children}
      </div>
    );
  }
  const scene: EventScene | null = invitationScene(design, event.image_url);
  if (scene) {
    return (
      <div className={cx("relative isolate", className)}>
        <InvitationSceneLayer scene={scene} shape={shape} />
        {children}
      </div>
    );
  }
  const backdrop = eventBackdrop(design, event.theme_color, event.event_type, event.image_url);
  return (
    <div className={cx(backdrop ? BACKDROP_FILL : "bg-primary", className)} style={backdrop ? backdropVars(backdrop) : undefined}>
      {children}
    </div>
  );
}

/**
 * The host's photo behind the whole page. A sharp copy stays put in the
 * window while the page scrolls over it (sticky, one window tall). Where it
 * can't reach, such as in the designer's preview, a blurred copy fills the
 * rest. A dark wash over both keeps the white words on it readable. The
 * layer uses overflow-clip, not overflow-hidden, so the sticky copy follows
 * the page's scroll.
 */
function PhotoBehind({ src }: { src: string }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-clip">
      {/* eslint-disable-next-line @next/next/no-img-element -- uploaded pictures of any size, from Supabase Storage */}
      <img src={src} alt="" className="absolute inset-0 size-full scale-110 object-cover blur-2xl" />
      <div className="sticky top-0 h-svh max-h-full">
        {/* eslint-disable-next-line @next/next/no-img-element -- uploaded pictures of any size, from Supabase Storage */}
        <img src={src} alt="" className="size-full object-cover" />
      </div>
      <div className="absolute inset-0 bg-black/35 dark:bg-black/55" />
    </div>
  );
}

/** At the top of a cancelled event's invitation, with what the host said. */
function CancelledNotice({ note }: { note: string | null }) {
  return (
    <section
      aria-labelledby="cancelled-heading"
      className="flex items-start gap-3 rounded-2xl border border-error_subtle bg-error-primary p-4"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary">
        <Ban aria-hidden="true" className="size-4.5 text-error-primary" />
      </span>
      <div className="min-w-0 pt-1">
        <h2 id="cancelled-heading" className="font-medium text-primary">
          This event is cancelled
        </h2>
        {note && <p className="mt-1 whitespace-pre-line text-secondary">{note}</p>}
      </div>
    </section>
  );
}
