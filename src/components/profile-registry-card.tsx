import Link from "next/link";
import { Calendar } from "lucide-react";
import { ListSwatch } from "@/components/list-swatch";
import { Badge } from "@/components/ui/badge";
import { LISTED_FOR_LABELS, listedLook, type ListedRegistry } from "@/lib/registry-listing";

/** Someone else's list as a row, on the Following page. Their profile uses ProfileListCard. */
export function ProfileRegistryCard({
  registry,
  isPast = false,
  ownerName,
  basePath = "",
}: {
  registry: ListedRegistry;
  isPast?: boolean;
  ownerName?: string;
  /** Put in front of the registry link. The demo passes "/demo". */
  basePath?: string;
}) {
  const look = listedLook(registry);
  return (
    <Link
      href={`${basePath}/r/${registry.slug}`}
      className="group clickable-card flex items-center gap-4 rounded-2xl border border-secondary bg-primary p-4 shadow-sm"
    >
      <ListSwatch look={look} className="size-12" />
      <span className="min-w-0 flex-1">
        {ownerName && (
          <span className="block break-words text-xs font-medium text-tertiary">{ownerName}</span>
        )}
        <span className="block break-words font-medium text-primary">
          {registry.title}
        </span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm text-tertiary">
          <span>{look.kind}</span>
          {registry.event_date && (
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" />
              {new Date(registry.event_date + "T00:00:00").toLocaleDateString("en-US", {
                month: "long",
                day: "numeric",
                year: "numeric",
              })}
            </span>
          )}
        </span>
        {/* Under the name, not beside it: on a narrow phone a badge beside it
            left the name room for two letters a line. */}
        {(registry.listed_for || isPast) && (
          <span className="mt-2 flex flex-wrap gap-1">
            {registry.listed_for && (
              <Badge variant="secondary">
                <span className="sr-only">Shown to: </span>
                {LISTED_FOR_LABELS[registry.listed_for]}
              </Badge>
            )}
            {isPast && <Badge variant="secondary">Past</Badge>}
          </span>
        )}
      </span>
    </Link>
  );
}
