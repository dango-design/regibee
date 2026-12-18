import { Fragment, type ReactNode } from "react";
import Link from "next/link";
import { titleFontStyle } from "@/app/invitation-fonts";
import { eventPaint } from "@/components/event-host-band";
import { coverPaint } from "@/components/list-cover-fill";
import { ListHeroBand, hasCoverPhoto, heroWords } from "@/components/list-hero-band";
import { Logo } from "@/components/logo";
import { PandaMark } from "@/components/panda-mark";
import { ProfileAvatar } from "@/components/profile-avatar";
import { Button } from "@/components/ui/button";
import { bandIcon, eventDesign, invitationScene } from "@/lib/event-design";
import { eventIconComponent } from "@/lib/event-icons";
import { formatEventDate } from "@/lib/events";
import type { TextPart } from "@/lib/home-feed";
import type { EventCoverData } from "@/lib/invite-page-types";
import { HEADER_BAND, HEADER_INK, HEADER_TINT, listHeaderVars } from "@/lib/list-header-style";
import { listHeader, type ListHeader } from "@/lib/list-headers";
import { scenePicture, type EventScene } from "@/lib/event-scenes";
import { SCENE_INK, sceneInkVars } from "@/lib/invitation-style";
import { drawnCover, type ListLook } from "@/lib/list-look";
import { cx } from "@/lib/utils/cx";

// The page behind an invite link: helping manage a list, co-hosting an event,
// making a list for an event, or letting someone follow you. For many people
// it's the first page of Regibee they see, so it shows the list or event in
// its own look, and the face of whoever asked.

export interface Inviter {
  name: string;
  photoUrl?: string | null;
  /** Their profile. With it, their picture and a link under the title open it. */
  profileHref?: string;
}

// It grows with its words. The space at the bottom is where the inviter's
// picture sits over the edge (InviteCard), so it never covers them.
const COVER = "relative flex min-h-44 flex-col items-center justify-center gap-3 overflow-hidden px-6 pt-6 pb-14 text-center";
const COVER_TITLE = "line-clamp-2 max-w-full font-display text-2xl leading-tight font-bold break-words";
// The title's shade on a scene. Cutting the title to two lines also cuts a
// text shadow off at the edge of its box, which shows as a box behind it. A
// filter is drawn after the cut, so it keeps its soft edge.
const ON_SCENE_TITLE =
  "[text-shadow:none] [filter:drop-shadow(0_0_5px_var(--scene-wash))_drop-shadow(0_0_12px_var(--scene-wash))]";

/**
 * The event's picture. Without one, it's what the event's own page shows at
 * its top (EventHostBand), with the name in its font: the scene, the
 * background when there's no card, or the cover's color and pattern.
 */
export function EventCover({ event }: { event: EventCoverData }) {
  if (event.image_url) {
    return (
      <div className="h-44 bg-secondary">
        {/* eslint-disable-next-line @next/next/no-img-element -- uploaded pictures from Supabase Storage */}
        <img src={event.image_url} alt="" className="size-full object-cover" />
      </div>
    );
  }
  const date = event.event_date && formatEventDate(event.event_date);
  const scene = invitationScene(eventDesign(event.design), null);
  if (scene) {
    return (
      <div className={cx(COVER, "isolate", SCENE_INK)} style={{ ...sceneInkVars(scene), backgroundColor: scene.wash }}>
        <CoverScene scene={scene} />
        <p className={cx("relative", COVER_TITLE, ON_SCENE_TITLE)} style={titleFontStyle(event.title_font)}>
          {event.title}
        </p>
        {date && <p className="relative -mt-2 text-sm">{date}</p>}
      </div>
    );
  }
  const paint = eventPaint(event);
  const iconId = bandIcon(eventDesign(event.design), event.event_type);
  const Icon = iconId ? eventIconComponent(iconId) : null;
  return (
    <div className={cx(COVER, paint.className)} style={paint.style}>
      {paint.pattern}
      {Icon && (
        <span className="relative flex size-11 shrink-0 items-center justify-center rounded-full bg-primary">
          <Icon aria-hidden="true" className={cx("size-5", paint.ink)} />
        </span>
      )}
      <p className={cx("relative text-primary", COVER_TITLE)} style={titleFontStyle(event.title_font)}>
        {event.title}
      </p>
      {date && <p className="relative -mt-2 text-sm text-secondary">{date}</p>}
    </div>
  );
}

/** A scene filling a cover, behind its words. */
function CoverScene({ scene }: { scene: EventScene }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- already the right size and format
    <img
      src={scenePicture(scene.id, "wide")}
      alt=""
      // The top of each picture is its calm part, made for words.
      className="absolute inset-0 -z-10 size-full object-cover object-top dark:brightness-[0.58] dark:saturate-90"
    />
  );
}

/** The top of the list's page, smaller: its photo, its design or its header. */
export function ListCover({ title, look }: { title: string; look: ListLook }) {
  const header = listHeader(look.header);
  const photoCover = hasCoverPhoto(header, look.photoUrl);
  const design = photoCover ? null : drawnCover(look);
  const paint = design && !design.scene ? coverPaint(design) : null;
  const Icon = eventIconComponent(look.icon);
  const inside = (titleClass: string, ink: string) => (
    <>
      {look.photoUrl && !photoCover ? (
        // eslint-disable-next-line @next/next/no-img-element -- uploaded pictures from Supabase Storage
        <img src={look.photoUrl} alt="" className="relative size-14 rounded-full object-cover ring-4 ring-bg-primary" />
      ) : (
        !photoCover &&
        !design?.scene &&
        !design?.noIcon && (
          <span className="relative flex size-11 shrink-0 items-center justify-center rounded-full bg-primary">
            <Icon aria-hidden="true" className={cx("size-5", ink)} />
          </span>
        )
      )}
      <p className={cx("relative", COVER_TITLE, titleClass)} style={titleFontStyle(header.font)}>
        {title}
      </p>
    </>
  );
  if (design?.scene) {
    return (
      <section className={cx(COVER, "isolate", SCENE_INK)} style={{ ...sceneInkVars(design.scene), backgroundColor: design.scene.wash }}>
        <CoverScene scene={design.scene} />
        {inside(ON_SCENE_TITLE, "")}
      </section>
    );
  }
  if (paint) {
    return (
      <section className={cx(COVER, paint.className)} style={paint.style}>
        {paint.pattern}
        {inside("text-primary", paint.ink)}
      </section>
    );
  }
  return (
    <ListHeroBand header={header} photoUrl={look.photoUrl} className={COVER}>
      {inside(heroWords(photoCover).title, HEADER_INK)}
    </ListHeroBand>
  );
}

/** The band from the top of someone's profile. */
export function PersonCover({ header }: { header: ListHeader }) {
  return <div className={cx(HEADER_BAND, "h-28")} style={listHeaderVars(header)} />;
}

/** The card's words (src/lib/invite-words.ts), with the names in bold. */
export function InviteText({ parts }: { parts: TextPart[] }) {
  return parts.map((part, index) => (part.strong ? <strong key={index}>{part.text}</strong> : <Fragment key={index}>{part.text}</Fragment>));
}

export function InviteCard({
  cover,
  inviter,
  inviterHeader = listHeader(),
  title,
  children,
  logoHref = "/",
}: {
  cover: ReactNode;
  /** Whoever asked. Their photo, or initials, sits over the cover's edge. */
  inviter?: Inviter | null;
  /** The color behind the inviter's initials: their profile's. */
  inviterHeader?: ListHeader;
  title: ReactNode;
  children?: ReactNode;
  logoHref?: string;
}) {
  const avatar = inviter && (
    <ProfileAvatar
      name={inviter.name}
      photoUrl={inviter.photoUrl}
      className="size-20 ring-4 ring-bg-primary"
      fallbackClassName={cx("font-display text-2xl font-bold", HEADER_TINT, HEADER_INK)}
    />
  );
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-secondary px-4 py-10">
      <Link href={logoHref} className="flex items-center gap-2 font-semibold">
        <Logo size="lg" />
      </Link>
      <main
        id="main-content"
        className="w-full max-w-md overflow-hidden rounded-3xl border border-secondary bg-primary shadow-[0_8px_24px_rgba(35,27,24,0.06)]"
      >
        {cover}
        <div className="flex flex-col items-center gap-4 px-6 pb-8 text-center">
          {inviter && (
            <span className="relative -mt-10" style={listHeaderVars(inviterHeader)}>
              {inviter.profileHref ? (
                // The link under the title opens the same page, so the
                // keyboard and screen readers skip this one.
                <Link href={inviter.profileHref} tabIndex={-1} aria-hidden="true" className="block rounded-full">
                  {avatar}
                </Link>
              ) : (
                avatar
              )}
            </span>
          )}
          <h1 className={cx("font-display text-2xl font-bold break-words text-primary", !inviter && "pt-6")}>{title}</h1>
          {inviter?.profileHref && (
            <Link href={inviter.profileHref} className="-mt-2 font-semibold break-words text-brand-tertiary hover:underline">
              See {inviter.name}&apos;s profile
            </Link>
          )}
          {children}
        </div>
      </main>
    </div>
  );
}

/** For a link that doesn't lead anywhere any more, and the site's not-found pages. */
export function DeadLink({
  title,
  children,
  action = { href: "/", label: "Go to Regibee" },
}: {
  title: string;
  children: ReactNode;
  action?: { href: string; label: string };
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-primary px-4 py-10 text-center">
      <PandaMark className="h-24 w-auto" />
      <main id="main-content" className="flex max-w-md flex-col items-center gap-3">
        <h1 className="font-display text-display-xs font-semibold text-primary">{title}</h1>
        <p className="text-tertiary">{children}</p>
        <Button asChild className="mt-3">
          <Link href={action.href}>{action.label}</Link>
        </Button>
      </main>
    </div>
  );
}
