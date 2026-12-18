// The phone app's demo ("Look around first") for the Events and Friends tabs.
// These build what loadEventsTab, loadEventPage and loadFollowingTab return,
// from the same sample data the website's demo pages use (src/lib/demo-*.ts).
// They read no database and need no account, so the app can call them signed
// out (src/lib/app-guest-calls.ts). Nothing is saved: the app's demo refuses
// every change to an event or a follow.

import { DEMO_ME_ID, demoEvents, findDemoEvent, isDemoHost, type DemoEvent } from "@/lib/demo-events";
import { DEMO_FRIEND_ADDITIONS, demoFriendEvents, demoFriendsPosts } from "@/lib/demo-friends";
import { DEMO_FOLLOWS, DEMO_ME, demoProfilePath, demoUpcomingBirthdays, findDemoPerson } from "@/lib/demo-people";
import { demoFeedRegistries, demoOwnRegistries, findDemoRegistry } from "@/lib/demo-registries";
import type { DashboardData, DashboardFollowingUpdate, DashboardUpdate } from "@/lib/dashboard-page-types";
import { eventCardLook } from "@/lib/event-design";
import type { EventPageData, EventsTabCard, EventsTabData } from "@/lib/events-page-types";
import { audienceCounts, MESSAGE_AUDIENCES, type MessageAudience } from "@/lib/event-updates";
import {
  eventTypeLabel,
  exchangeStatus,
  formatEventTime,
  formatShortEventDate,
  guestForHost,
  summarizeRsvps,
  type EventDetails,
} from "@/lib/events";
import type { GiftsGivenData, GivenGift } from "@/lib/gifts-given";
import { birthdayIsSoon, FOLLOW_REQUESTS_SHOWN, FOLLOWING_UPDATES_SHOWN, UPDATE_DAYS } from "@/lib/home-feed";
import { eventCanHide } from "@/lib/gifts";
import { itemSharePath } from "@/lib/item-share";
import { isRegistry } from "@/lib/occasions";
import type { FollowingTabData } from "@/lib/people-page-types";
import { displayName } from "@/lib/profile-link";
import { storedQuestions } from "@/lib/rsvp-questions";
import { claimsByGuest, describeClaim, hidesAddressUntilSignup, signupRowsForHost } from "@/lib/signups";
import { pickUpcomingEvents } from "@/lib/upcoming-events";

/** YYYY-MM-DD in UTC, as the real loaders count days. */
function utcToday(): string {
  return new Date().toISOString().slice(0, 10);
}

/** The event's own columns, without what the demo keeps beside them. */
function eventColumns(event: DemoEvent): EventDetails {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { registryId, guests, hosts, exchange, exclusions, signup, messages, ...columns } = event;
  return columns;
}

/** The Events tab, as Remi & Max see it. Like the website's /demo/dashboard/events. */
export function demoEventsTab(today = utcToday()): EventsTabData {
  const events = demoEvents(today);
  const upcoming: EventsTabCard[] = [];
  const past: EventsTabCard[] = [];
  for (const event of events.filter(isDemoHost)) {
    const card: EventsTabCard = {
      id: event.id,
      slug: event.slug,
      title: event.title,
      eventType: event.event_type,
      eventDate: event.event_date,
      time: formatEventTime(event),
      imageUrl: event.image_url,
      ...eventCardLook(event),
      summary: summarizeRsvps(event.guests),
      coHost: event.owner_id !== DEMO_ME_ID,
      cancelled: Boolean(event.cancelled_at),
    };
    if (event.event_date && event.event_date < today) past.push(card);
    else upcoming.push(card);
  }
  past.reverse();

  // Other people's events that link Remi & Max's lists, like the meal train.
  const own = new Map(demoOwnRegistries(today).map((r) => [r.id, r.title]));
  const linked = events
    .filter((e) => !isDemoHost(e) && e.registryId && own.has(e.registryId))
    .filter((e) => !e.event_date || e.event_date >= today)
    .map((e) => ({
      id: e.id,
      slug: e.slug,
      title: e.title,
      dateText: e.event_date ? formatShortEventDate(e.event_date) : null,
      registryTitles: [own.get(e.registryId as string) as string],
    }));

  return { upcoming, past, invited: [], invitedPast: [], linked, hostInvites: [], groups: [], today };
}

/** One event's host page, for an event Remi & Max host. Null for any other id. */
export function demoEventPage(eventId: string, today = utcToday()): EventPageData | null {
  const event = findDemoEvent(today, { id: eventId });
  if (!event || !isDemoHost(event)) return null;
  const me = event.hosts.find((h) => h.userId === DEMO_ME_ID);
  const role = me?.isOwner ? "owner" : (me?.role ?? "edit");

  // The demo never bounces an email.
  const guests = event.guests.map((g) => ({ ...guestForHost(g), email_stopped: false }));
  const counted = audienceCounts(guests);
  const audiences = Object.keys(MESSAGE_AUDIENCES) as MessageAudience[];
  const pick = (field: "emailed" | "total" | "stopped") =>
    Object.fromEntries(audiences.map((a) => [a, counted[a][field]])) as Record<MessageAudience, number>;

  const registry = event.registryId ? findDemoRegistry(today, { id: event.registryId }) : null;
  const followed = DEMO_FOLLOWS.following.filter((p) => p.status === "approved");
  const names = new Map(guests.map((g) => [g.id, g.name]));

  return {
    event: eventColumns(event),
    isOwner: role === "owner",
    role,
    viewerId: DEMO_ME_ID,
    replyToEmail: DEMO_ME.email,
    guests: guests.map((g) => ({ ...g, follow: null, message: null })),
    requests: [],
    registries: registry
      ? [
          {
            id: registry.id,
            slug: registry.slug,
            title: registry.title,
            honoree: registry.honoree_names,
            eventCanHide: eventCanHide(registry),
            isRegistry: isRegistry(registry.registry_type, registry.event_type),
          },
        ]
      : [],
    exchange: event.exchange,
    exchangeStatus: event.exchange ? exchangeStatus(event.guests, event.exchange) : null,
    exclusions: event.exclusions,
    hosts: event.hosts.map((h) => ({
      userId: h.userId,
      name: h.name,
      isOwner: h.isOwner,
      role: h.isOwner ? "owner" : (h.role ?? "edit"),
    })),
    invites: [],
    copySources: demoEvents(today)
      .filter((e) => e.id !== event.id && isDemoHost(e) && e.guests.length > 0)
      .map((e) => ({ id: e.id, title: e.title, guestCount: e.guests.length })),
    groups: [],
    listRequests: [],
    signupSheet: event.signup ? { sheet: event.signup.sheet, rows: signupRowsForHost(event.signup, event.guests) } : null,
    signupsByGuest: event.signup
      ? Object.fromEntries([...claimsByGuest(event.signup)].map(([id, claims]) => [id, claims.map(describeClaim)]))
      : undefined,
    mealTrain: hidesAddressUntilSignup(event.event_type),
    questions: storedQuestions(event.rsvp_questions),
    audienceCounts: pick("emailed"),
    audienceTotals: pick("total"),
    audienceStopped: pick("stopped"),
    tags: [],
    tagAudienceCounts: {},
    messages: event.messages.map((m) =>
      m.audience === "guest" ? { ...m, guest_name: (m.guest_id && names.get(m.guest_id)) || null } : m,
    ),
    time: formatEventTime(event),
    typeLabel: eventTypeLabel(event.event_type),
    followedPeople: followed.map((person) => ({
      publicId: person.public_id,
      name: displayName(person),
      mutual: DEMO_FOLLOWS.followers.some((f) => f.public_id === person.public_id && f.status === "approved"),
      onList: event.guests.some(
        (g) => g.profile_id === person.public_id || g.email === findDemoPerson(person.public_id)?.email,
      ),
    })),
    comments: null,
    sends: [],
  };
}

/** The Friends tab, as Remi & Max see it. Like the website's /demo/dashboard/following. */
export function demoFollowingTab(today = utcToday()): FollowingTabData {
  const approvedIds = DEMO_FOLLOWS.following.filter((p) => p.status === "approved").map((p) => p.public_id);
  const people = DEMO_FOLLOWS.following.map((person) => ({
    ...person,
    mutual: person.status === "approved" && DEMO_FOLLOWS.followers.some((f) => f.public_id === person.public_id),
  }));
  return {
    people,
    registries: demoFeedRegistries(today, approvedIds),
    shared: [],
    birthdays: demoUpcomingBirthdays(today),
    posts: demoFriendsPosts(today),
    eventsTogether: demoFriendEvents(today),
    profilePath: demoProfilePath(DEMO_ME),
    today,
  };
}

/**
 * Gifts Remi & Max gave on their friends' lists, for Saved → Given: items
 * those lists already show as given, by list id and item id, given this many
 * days ago. And one gift to Glinda's honeymoon fund.
 */
const DEMO_GIVEN: { listId: string; itemId: string; daysAgo: number }[] = [
  { listId: "glinda-wedding", itemId: "g-item-3", daysAgo: 6 },
  { listId: "glinda-wedding", itemId: "g-item-2", daysAgo: 6 },
  { listId: "oz-christmas", itemId: "o-item-3", daysAgo: 12 },
  { listId: "oz-birthday", itemId: "ob-item-2", daysAgo: 80 },
];

/** Saved → Given in the demo. Like loadGiftsGiven, for the demo account. */
export function demoGiftsGiven(today = utcToday()): GiftsGivenData {
  const at = (days: number) => new Date(Date.parse(`${today}T18:00:00Z`) - days * 86_400_000).toISOString();
  const byList = new Map<string, { title: string; slug: string; gifts: GivenGift[] }>();
  for (const given of DEMO_GIVEN) {
    const list = findDemoRegistry(today, { id: given.listId });
    const item = list?.items.find((i) => i.id === given.itemId);
    if (!list || !item) continue;
    const entry = byList.get(list.id) ?? { title: list.title, slug: list.slug, gifts: [] };
    entry.gifts.push({
      id: `given-${item.id}`,
      kind: "item",
      title: item.title,
      imageUrl: item.image_url ?? null,
      quantity: 1,
      amount: null,
      reservedUntil: null,
      covered: false,
      groupRole: null,
      href: itemSharePath(list.slug, item.id),
      createdAt: at(given.daysAgo),
    });
    byList.set(list.id, entry);
  }
  const wedding = findDemoRegistry(today, { id: "glinda-wedding" });
  const fund = wedding?.cashFunds.find((f) => f.id === "g-fund-1");
  if (wedding && fund) {
    byList.get(wedding.id)?.gifts.push({
      id: "given-g-fund-1",
      kind: "fund",
      title: fund.title,
      imageUrl: null,
      quantity: 1,
      amount: 100,
      reservedUntil: null,
      covered: false,
      groupRole: null,
      href: `/r/${wedding.slug}`,
      createdAt: at(5),
    });
  }
  return {
    email: DEMO_ME.email,
    // The app's demo opens these links on the website's demo (/demo/r/<slug>).
    lists: [...byList].map(([id, list]) => ({ id, title: list.title, href: `/r/${list.slug}`, gifts: list.gifts })),
  };
}

/**
 * Home's sections that come from the demo's events and people, like
 * loadDashboard's. The app adds the rest (its lists, and the gifts and
 * suggestions on them) from its own demo, which keeps the registry's changes.
 */
export function demoHome(
  today = utcToday(),
): Pick<DashboardData, "upcomingEvents" | "followRequests" | "followRequestCount" | "updates" | "followingUpdates" | "birthdays" | "today"> {
  const events = demoEvents(today);
  const hosted = events.filter(isDemoHost);
  const own = new Set(demoOwnRegistries(today).map((r) => r.id));
  const upcomingEvents = pickUpcomingEvents(
    [
      ...hosted.map((e) => ({
        id: e.id,
        slug: e.slug,
        title: e.title,
        eventType: e.event_type,
        eventDate: e.event_date,
        time: formatEventTime(e),
        imageUrl: e.image_url,
        ...eventCardLook(e),
        role: "host" as const,
        summary: summarizeRsvps(e.guests),
      })),
      ...events
        .filter((e) => !isDemoHost(e) && e.registryId && own.has(e.registryId))
        .map((e) => ({
          id: e.id,
          slug: e.slug,
          title: e.title,
          eventType: e.event_type,
          eventDate: e.event_date,
          time: formatEventTime(e),
          imageUrl: e.image_url,
          ...eventCardLook(e),
          role: "celebrating" as const,
          summary: null,
        })),
    ],
    today,
  );

  // RSVPs from the last two weeks, one update per upcoming event Remi & Max host.
  const now = Date.parse(`${today}T23:59:59Z`);
  const since = new Date(Date.parse(`${today}T00:00:00Z`) - UPDATE_DAYS * 86_400_000).toISOString();
  const updates: DashboardUpdate[] = [];
  for (const event of hosted) {
    if (event.cancelled_at || !event.event_date || event.event_date < today) continue;
    const answers = event.guests
      .filter((g) => ["yes", "maybe", "no"].includes(g.rsvp_status) && g.responded_at && g.responded_at >= since)
      .filter((g) => Date.parse(g.responded_at as string) <= now)
      .sort((a, b) => (b.responded_at as string).localeCompare(a.responded_at as string));
    if (answers.length === 0) continue;
    updates.push({
      id: `rsvps:${event.id}`,
      kind: "rsvps",
      targetId: event.id,
      targetTitle: event.title,
      count: answers.length,
      itemTitle: null,
      name: answers.length === 1 ? answers[0].name : null,
      photoUrl: null,
      yes: answers.filter((g) => g.rsvp_status === "yes").length,
      at: answers[0].responded_at as string,
    });
  }

  const at = (days: number) => new Date(Date.parse(`${today}T17:00:00Z`) - days * 86_400_000).toISOString();
  const visible = new Set(
    demoFeedRegistries(
      today,
      DEMO_FOLLOWS.following.filter((p) => p.status === "approved").map((p) => p.public_id),
    ).map((r) => r.slug),
  );
  const followingUpdates: DashboardFollowingUpdate[] = DEMO_FRIEND_ADDITIONS.flatMap((added) => {
    const list = findDemoRegistry(today, { id: added.listId });
    if (!list || !visible.has(list.slug)) return [];
    const items = added.itemIds
      .map((id) => list.items.find((i) => i.id === id))
      .filter((i) => i !== undefined)
      .map((i) => ({ id: i.id, title: i.title, imageUrl: i.image_url }));
    if (items.length === 0) return [];
    return [
      {
        id: list.id,
        slug: list.slug,
        listTitle: list.title,
        ownerName: list.owner.full_name,
        ownerPhotoUrl: null,
        count: items.length,
        items: items.slice(0, 3),
        at: at(added.daysAgo),
      },
    ];
  }).slice(0, FOLLOWING_UPDATES_SHOWN);

  return {
    upcomingEvents,
    followRequests: DEMO_FOLLOWS.requests
      .slice(0, FOLLOW_REQUESTS_SHOWN)
      .map((p) => ({ publicId: p.public_id, name: displayName(p), photoUrl: null })),
    followRequestCount: DEMO_FOLLOWS.requests.length,
    updates,
    followingUpdates,
    birthdays: demoUpcomingBirthdays(today).filter((b) => birthdayIsSoon(b.date, today)),
    today,
  };
}
