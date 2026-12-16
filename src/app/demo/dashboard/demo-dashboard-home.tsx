"use client";

import { DashboardHome, type HomeList } from "@/components/dashboard-home";
import { demoOwnRegistries } from "@/lib/demo-registries";
import { DEMO_FOLLOWS } from "@/lib/demo-people";
import { demoEvents, isDemoHost } from "@/lib/demo-events";
import { eventCardLook } from "@/lib/event-design";
import { formatEventTime, summarizeRsvps } from "@/lib/events";
import { pickUpcomingEvents } from "@/lib/upcoming-events";
import { addDays } from "@/lib/demo-data";
import { coveredQuantity, listProgress } from "@/lib/gifts";
import { useDemoToday } from "../demo-today";
import { DemoOwnerShell } from "../_components/demo-shell";
import { DemoTour } from "../_components/demo-tour";

/** The demo's Home tab. Like src/app/(protected)/dashboard/(tabs)/(overview)/page.tsx. */
export function DemoDashboardHome() {
  const today = useDemoToday();
  const registries = demoOwnRegistries(today);
  const weekAgo = `${addDays(today, -7)}T00:00:00Z`;
  const requestCount = DEMO_FOLLOWS.requests.length;
  // What the Events tab lists (../dashboard/events/page.tsx): events Remi &
  // Max host, then other people's that link their registries.
  const ownIds = new Set(registries.map((r) => r.id));
  const events = demoEvents(today);
  const upcomingEvents = pickUpcomingEvents(
    [
      ...events.filter(isDemoHost).map((event) => ({
        id: event.id,
        slug: event.slug,
        title: event.title,
        eventType: event.event_type,
        eventDate: event.event_date,
        time: formatEventTime(event),
        imageUrl: event.image_url,
        ...eventCardLook(event),
        role: "host" as const,
        summary: summarizeRsvps(event.guests),
      })),
      ...events
        .filter((e) => !isDemoHost(e) && e.registryId && ownIds.has(e.registryId))
        .map((event) => ({
          id: event.id,
          slug: event.slug,
          title: event.title,
          eventType: event.event_type,
          eventDate: event.event_date,
          time: null,
          imageUrl: event.image_url,
          ...eventCardLook(event),
          role: "celebrating" as const,
          summary: null,
        })),
    ],
    today,
  );

  // Each list as the real page's loader shapes it (src/lib/dashboard-page.ts).
  const owned: HomeList[] = registries.map((registry) => ({
    id: registry.id,
    title: registry.title,
    registry_type: registry.registry_type,
    event_type: registry.event_type,
    event_date: registry.event_date,
    photo_url: null,
    settings: registry.settings as Record<string, unknown>,
    is_private: false,
    totalItems: registry.items.length,
    ...demoProgress(registry),
    // Item gifts only, as the real loader counts them: chip-ins to a fund aren't items.
    giftsThisWeek: registry.purchases.filter(
      (p) => p.status !== "cancelled" && !p.cash_fund_id && p.created_at >= weekAgo,
    ).length,
    reservationsHidden: false,
  }));

  return (
    <DemoOwnerShell tabs>
      <DashboardHome
        lists={owned}
        // The demo keeps a new order only until the page reloads.
        saveOrder={async () => ({})}
        followRequestCount={requestCount}
        showProfilePrompt={false}
        upcomingEvents={upcomingEvents}
        today={today}
        now={new Date().toISOString()}
        basePath="/demo"
        // The demo can't make registries, so this is where you make your own.
        newButton={{ label: "New Registry", href: "/signup" }}
        intro={<DemoTour />}
      />
    </DemoOwnerShell>
  );
}

/** A demo list's progress, counted as the real loader does (listProgress in src/lib/gifts.ts). */
function demoProgress(registry: ReturnType<typeof demoOwnRegistries>[number]) {
  const progress = listProgress(registry.items, (i) =>
    coveredQuantity(registry.purchases.filter((p) => p.registry_item_id === i.id)),
  );
  return { fulfilledItems: progress.gifted, progress };
}
