"use client";

import Link from "next/link";
import { CalendarPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { EventBandLook } from "@/lib/event-design";
import type { EventDetails } from "@/lib/events";
import { planEventHref } from "@/lib/plan-event-link";

export type BannerEvent = Pick<EventDetails, "id" | "title" | "event_date" | "event_type"> & {
  slug?: string;
  /**
   * Whether the viewer hosts it. Hosts open the event's dashboard. Anyone
   * else sees the guest page, and can unlink this registry. Left out, it
   * counts as hosted.
   */
  canManage?: boolean;
  /**
   * A guest added this registry to the event as their wishlist, and no host
   * linked it. It comes off on that guest's RSVP, so there's no Unlink button.
   */
  guestList?: boolean;
  /** The viewer's own guest link token, so the invitation opens as them. Left out, it opens the plain link. */
  guestToken?: string;
  /** The invitation's color, or null for the occasion's. */
  theme_color?: string | null;
  /** The pattern on the invitation's band, or null for dots. */
  header_pattern?: string | null;
  /** The icon on the invitation's band, or null when the host chose none. Left out, it's the occasion's. */
  icon?: string | null;
  /** What's behind the invitation: its photo, scene or background. Left out, it's the color and pattern. */
  look?: EventBandLook;
};

/**
 * The quiet "Plan an event" button in a registry page's header. The page
 * shows it once the owner has dismissed the "Planning a party?" part of the
 * card under the title (OwnerListTop), so planning an event is still one
 * click away.
 */
export function PlanEventButton({ registryId, basePath = "" }: { registryId: string; basePath?: string }) {
  return (
    <Button variant="ghost" asChild>
      <Link href={planEventHref(registryId, basePath)}>
        <span className="inline-flex items-center gap-1.5">
          <CalendarPlus className="h-4 w-4 shrink-0" />
          Plan an event
        </span>
      </Link>
    </Button>
  );
}
