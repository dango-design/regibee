import Link from "next/link";
import { AUDIENCE_ICONS } from "@/components/audience-button";
import { audienceIcon } from "@/lib/audience-icons";
import { HEADER_BAND, HEADER_INK, listHeaderVars } from "@/lib/list-header-style";
import { listHeader } from "@/lib/list-headers";
import { eventIconComponent } from "@/lib/event-icons";
import { countdownLabel } from "@/lib/occasions";
import { LISTED_FOR_LABELS, listedLook, isPastEvent, type ListedFor, type ListedRegistry } from "@/lib/registry-listing";
import { cx } from "@/lib/utils/cx";

/** Who a list that isn't for everyone shows to: "Friends", "Followers" or "Your group". */
export function ListedForBadge({ listedFor, className }: { listedFor: ListedFor; className?: string }) {
  // Two people also marks a group, which isn't one of the audience choices.
  const Icon = AUDIENCE_ICONS[listedFor === "group" ? "users" : audienceIcon(listedFor)];
  return (
    <span
      className={cx(
        "inline-flex shrink-0 items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-xs font-semibold text-secondary",
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-3" />
      <span className="sr-only">Shown to: </span>
      {LISTED_FOR_LABELS[listedFor]}
    </span>
  );
}

/**
 * A list on someone's profile: its photo, or the band from the top of its
 * page, over its name, kind and date. The whole card opens the list.
 */
export function ProfileListCard({
  registry,
  today,
  basePath = "",
}: {
  registry: ListedRegistry;
  today: string;
  /** Put in front of the link. The demo passes "/demo". */
  basePath?: string;
}) {
  const look = listedLook(registry);
  const Icon = eventIconComponent(look.icon);
  const past = isPastEvent(registry, today);
  const countdown =
    registry.event_date && !past
      ? countdownLabel(registry.event_date, today, registry.registry_type === "baby" ? "baby" : "personal")
      : null;
  return (
    <Link
      href={`${basePath}/r/${registry.slug}`}
      className="group clickable-card flex flex-col overflow-hidden rounded-2xl border border-secondary bg-primary shadow-sm"
    >
      <span
        className={cx("relative block h-28 overflow-hidden", !look.photoUrl && HEADER_BAND)}
        style={look.photoUrl ? undefined : listHeaderVars(listHeader(look.header))}
      >
        {look.photoUrl ? (
          // The title follows, so the photo needs no alt text of its own.
          <img src={look.photoUrl} alt="" className="absolute inset-0 size-full object-cover" />
        ) : (
          <span
            aria-hidden="true"
            className="absolute inset-0 m-auto flex size-12 items-center justify-center rounded-full bg-primary shadow-xs"
          >
            <Icon className={cx("size-6 motion-safe:group-hover:animate-wiggle", HEADER_INK)} />
          </span>
        )}
        {registry.listed_for && <ListedForBadge listedFor={registry.listed_for} className="absolute top-3 right-3" />}
      </span>
      <span className="flex min-w-0 flex-col gap-1 px-4 pt-3 pb-4">
        <span className="line-clamp-2 font-display text-lg leading-snug font-semibold break-words text-primary">
          {registry.title}
        </span>
        <span className="text-sm text-tertiary">
          {look.kind}
          {registry.event_date &&
            ` · ${new Date(`${registry.event_date}T00:00:00`).toLocaleDateString("en-US", {
              month: "long",
              day: "numeric",
              year: "numeric",
            })}`}
        </span>
        {(countdown || past) && (
          <span className={cx("text-sm", countdown ? "font-medium text-brand-secondary" : "text-tertiary")}>
            {countdown ?? "Past"}
          </span>
        )}
      </span>
    </Link>
  );
}
