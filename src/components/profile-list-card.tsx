import Link from "next/link";
import { ListedForBadge } from "@/components/listed-for-badge";
import { listFill } from "@/components/list-cover-fill";
import { countdownLabel } from "@/lib/occasions";
import { listedLook, isPastEvent, type ListedRegistry } from "@/lib/registry-listing";
import { cx } from "@/lib/utils/cx";

/**
 * A list on someone's profile: its photo, its design or the band from the top
 * of its page (listFill), over its name, kind and date. The whole card opens the list.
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
  const fill = listFill(look);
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
        className={cx("relative block h-28 overflow-hidden", fill.className)}
        style={fill.style}
      >
        {fill.layer}
        {fill.Icon && (
          <span
            aria-hidden="true"
            className="absolute inset-0 m-auto flex size-12 items-center justify-center rounded-full bg-primary shadow-xs"
          >
            <fill.Icon className={cx("size-6 motion-safe:group-hover:animate-wiggle", fill.ink)} />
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
