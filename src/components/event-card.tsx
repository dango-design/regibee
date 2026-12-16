import Link from "next/link";
import { CircleCheck, CircleHelp, CircleX, ExternalLink, Hourglass, Mail } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SceneFill } from "@/components/list-cover-fill";
import { countdownLabel } from "@/lib/occasion-theme";
import {
  eventTheme,
  eventTypeLabel,
  formatShortEventDate,
  MY_RSVP_LABELS,
  rsvpStatsText,
  type EventType,
  type RsvpStatus,
  type RsvpSummary,
} from "@/lib/events";
import { eventPatternStyle } from "@/lib/event-band-style";
import { normalizeThemeColor, themeColors } from "@/lib/event-colors";
import { defaultEventIcon, eventPattern, type EventCardLook } from "@/lib/event-design";
import { eventIconComponent } from "@/lib/event-icons";
import { eventScene } from "@/lib/event-scenes";
import { HOST_FILL, HOST_INK, hostColorVars } from "@/lib/host-colors";
import { BACKDROP_FILL, backdropVars } from "@/lib/invitation-style";
import { cx } from "@/lib/utils/cx";

/** What every event card shows: the picture, the title and when it is. */
interface EventCardBase extends EventCardLook {
  title: string;
  eventType: EventType;
  /** YYYY-MM-DD, or null when the event has no date yet. */
  eventDate: string | null;
  /** "2 – 5 PM PDT" */
  time: string | null;
  imageUrl: string | null;
  /** YYYY-MM-DD. Passed in so stories get a fixed countdown. */
  today: string;
  /** Shown next to the title, like "Co-host". */
  badge?: string;
  headingLevel?: 2 | 3;
  /** The host cancelled it: no countdown. */
  cancelled?: boolean;
}

export interface EventCardProps extends EventCardBase {
  summary: Pick<RsvpSummary, "guests" | "attending" | "maybe" | "pending" | "invited">;
  manageHref: string;
  publicHref: string;
}

export interface InvitedEventCardProps extends EventCardBase {
  /** The "Hosted by" line from the invitation. */
  hostedBy: string | null;
  /** The viewer's own reply. */
  rsvp: RsvpStatus;
  /** The invitation, on the viewer's own guest link so it opens with their RSVP. */
  href: string;
}

const ZOOM = "transition duration-300 ease-out motion-safe:group-hover/card:scale-105";

/**
 * The card's picture, edge to edge, with the days left (or the date, once
 * it's past). It's the invitation's uploaded picture. Without one, it's what
 * the event's own page shows at its top (src/components/event-host-band.tsx):
 * the scene, the background when there's no card, or the cover's color and
 * pattern.
 */
function EventCardPicture({
  eventType,
  eventDate,
  imageUrl,
  themeColor,
  headerPattern,
  icon,
  scene: sceneId,
  backdrop,
  today,
  cancelled,
}: EventCardBase) {
  const scene = imageUrl ? null : eventScene(sceneId);
  return (
    <div
      className={cx("relative flex h-32 items-center justify-center overflow-hidden", imageUrl && "bg-secondary")}
      style={scene ? { backgroundColor: scene.wash } : undefined}
    >
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- uploaded pictures from Supabase Storage
        <img src={imageUrl} alt="" className={cx("h-full w-full object-cover", ZOOM)} />
      ) : scene ? (
        <SceneFill scene={scene} className={ZOOM} />
      ) : (
        <EventCardPaint eventType={eventType} themeColor={themeColor} headerPattern={headerPattern} icon={icon} backdrop={backdrop} />
      )}
      {eventDate && !cancelled && (
        <span className="absolute top-3 right-3 rounded-full bg-primary px-2.5 py-0.5 text-xs font-medium text-primary shadow-sm">
          {countdownLabel(eventDate, today, "personal")}
        </span>
      )}
    </div>
  );
}

/** The card's picture when there's no photo or scene: a color, with the cover's pattern and icon. */
function EventCardPaint({
  eventType,
  themeColor,
  headerPattern,
  icon,
  backdrop,
}: Pick<EventCardBase, "eventType" | "themeColor" | "headerPattern" | "icon" | "backdrop">) {
  const theme = eventTheme(eventType);
  const hostColor = backdrop ? null : normalizeThemeColor(themeColor);
  // The pattern is the cover's, so it isn't on a background with no card.
  const pattern = backdrop ? null : eventPatternStyle(eventPattern(headerPattern).id);
  const iconId = icon === undefined ? defaultEventIcon(eventType) : icon;
  const Icon = iconId ? eventIconComponent(iconId) : null;
  return (
    <div
      className={cx("absolute inset-0 flex items-center justify-center", backdrop ? BACKDROP_FILL : hostColor ? HOST_FILL : theme.bg)}
      style={backdrop ? backdropVars(backdrop) : hostColor ? hostColorVars(themeColors(hostColor)) : undefined}
    >
      {pattern && <div aria-hidden="true" className="absolute inset-0 opacity-70 dark:opacity-10" style={pattern} />}
      {Icon && (
        <span className="relative flex size-12 items-center justify-center rounded-full bg-primary">
          <Icon
            aria-hidden="true"
            className={cx("size-6 motion-safe:group-hover/card:animate-wiggle", hostColor ? HOST_INK : theme.icon)}
          />
        </span>
      )}
    </div>
  );
}

/**
 * The title (linking to `href`) and the date, under the occasion on a host's
 * card. Guests don't see the occasion: it's for the host, and the title says it.
 */
function EventCardHeading({
  title,
  eventType,
  eventDate,
  time,
  badge,
  headingLevel = 2,
  href,
  showOccasion,
}: EventCardBase & { href: string; showOccasion: boolean }) {
  const theme = eventTheme(eventType);
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <div>
      {showOccasion && <p className={cx("mb-1 text-xs font-semibold tracking-wide uppercase", theme.text)}>{eventTypeLabel(eventType)}</p>}
      <div className="flex items-start gap-2">
        <Heading className="min-w-0 flex-1 text-lg leading-snug font-semibold text-primary">
          <Link href={href} className="card-link">
            {title}
          </Link>
        </Heading>
        {badge && <Badge variant="secondary">{badge}</Badge>}
      </div>
      <p className="mt-0.5 text-sm text-tertiary">
        {eventDate ? `${formatShortEventDate(eventDate)}${time ? ` · ${time}` : ""}` : "No date yet"}
      </p>
    </div>
  );
}

/**
 * An event the viewer hosts or co-hosts, on their Events tab. A click
 * anywhere on the card opens the event's page; the View button still opens
 * the invitation (see clickable-card in globals.css).
 */
export function EventCard({ summary, manageHref, publicHref, ...base }: EventCardProps) {
  return (
    <Card className="group/card clickable-card gap-0 overflow-hidden py-0">
      <EventCardPicture {...base} />
      <div className="flex flex-1 flex-col gap-4 p-5">
        <EventCardHeading {...base} href={manageHref} showOccasion />
        <p className="text-sm text-secondary">{rsvpStatsText(summary)}</p>
        <div className="mt-auto flex gap-2">
          <Button size="sm" className="card-action flex-1" asChild>
            <Link href={manageHref}>Guests & RSVPs</Link>
          </Button>
          <Button size="sm" variant="outline" className="card-action" asChild>
            <a href={publicHref} target="_blank" rel="noopener noreferrer" aria-label={`View ${base.title} invitation`}>
              <span className="inline-flex items-center gap-1.5">
                <ExternalLink className="size-4 shrink-0" />
                View
              </span>
            </a>
          </Button>
        </div>
      </div>
    </Card>
  );
}

const REPLY_ICONS = {
  yes: CircleCheck,
  maybe: CircleHelp,
  no: CircleX,
  pending: Mail,
  waitlist: Hourglass,
  requested: Hourglass,
  declined: CircleX,
} as const;
const REPLY_COLORS: Record<RsvpStatus, string> = {
  yes: "text-success-700 dark:text-success-300",
  maybe: "text-warning-700 dark:text-warning-300",
  no: "text-tertiary",
  pending: "text-brand-secondary",
  waitlist: "text-warning-700 dark:text-warning-300",
  requested: "text-tertiary",
  declined: "text-tertiary",
};

/**
 * Someone else's event the viewer is invited to, on their Events tab. It
 * shows the viewer's own reply, not the host's guest counts. A click anywhere
 * on the card opens the invitation on the viewer's guest link, where they can
 * RSVP or change their reply.
 */
export function InvitedEventCard({ hostedBy, rsvp, href, ...base }: InvitedEventCardProps) {
  const ReplyIcon = REPLY_ICONS[rsvp];
  // Asking for a reply makes sense only before the event.
  const needsReply =
    rsvp === "pending" && !base.cancelled && (base.eventDate === null || base.eventDate >= base.today);

  return (
    <Card className="group/card clickable-card gap-0 overflow-hidden py-0">
      <EventCardPicture {...base} />
      <div className="flex flex-1 flex-col gap-4 p-5">
        <EventCardHeading {...base} href={href} showOccasion={false} />
        <div className="flex flex-col gap-1 text-sm">
          {hostedBy && <p className="text-secondary">Hosted by {hostedBy}</p>}
          <p className={cx("inline-flex items-center gap-1.5 font-medium", REPLY_COLORS[rsvp])}>
            <ReplyIcon aria-hidden="true" className="size-4 shrink-0" />
            {MY_RSVP_LABELS[rsvp]}
          </p>
        </div>
        <div className="mt-auto flex gap-2">
          <Button size="sm" variant={needsReply ? "default" : "outline"} className="card-action flex-1" asChild>
            <Link href={href}>{needsReply ? "RSVP" : "See invitation"}</Link>
          </Button>
        </div>
      </div>
    </Card>
  );
}
