"use client";

import { cleanHouseholdName, familyPositions, planCombine } from "@/lib/households";
import { moveFamilyInOrder, orderGuests } from "@/lib/guest-order";
import { useRef, useState, type ReactNode } from "react";
import { heldInPage } from "@/components/held-send";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EventHostBand } from "@/components/event-host-band";
import { EventTabs } from "@/components/event-tabs";
import { EventOverview } from "@/components/event-overview";
import { EventGiftsPanel } from "@/components/event-gifts-panel";
import { EventSettingsPanel } from "@/components/event-settings-panel";
import { EventSettingsProvider, type SaveExchangeAction, type SaveSettingsAction } from "@/components/setting-rows";
import { readEventSettings } from "@/lib/event-form-data";
import { readExchangeSettings } from "@/lib/exchange-settings";
import { giftsTabLabel } from "@/lib/event-gifts";
import { eventTabs, type EventTab } from "@/lib/event-tabs";
import { eventCanHide, offersHidingGifts } from "@/lib/gifts";
import { isRegistry, usuallyHasGifts } from "@/lib/occasions";
import { planAgainEvent } from "@/lib/plan-again";
import { answerCounts } from "@/lib/rsvp-questions";
import { hostedByText } from "@/lib/shown-hosts";
import { joinMode, spotsLeft } from "@/lib/event-rsvp-rules";
import { CopyLinkButton } from "@/components/copy-link-button";
import { EventActionsMenu } from "@/components/event-actions-menu";
import { EventCoHosts, type CoHostActions } from "@/components/event-co-hosts";
import type { CoHostRole } from "@/lib/event-host-roles";
import { EventGuestManager, type GuestManagerActions } from "@/components/event-guest-manager";
import { ExchangeManager, type ExchangeActions } from "@/components/exchange-manager";
import { MessageGuestsDialog } from "@/components/guest-messages";
import { MessageTimeline } from "@/components/message-timeline";
import { SignupSheetManager, SignupSheetStarter, type SignupActions } from "@/components/signup-sheet-manager";
import { eventWhen } from "@/components/event-planning";
import { readyPlanSetup } from "@/lib/ready-plans";
import { EventPlanningPanel } from "@/components/event-planning-panel";
import { emptyPlan, headcount, isAnythingPlanned, type EventPlan } from "@/lib/event-planning";
import { demoPlan, demoPlanSignup, demoPlanWithMap } from "@/lib/demo-planning";
import { eventDesign, storedDesign, withScene } from "@/lib/event-design";
import { addDays } from "@/lib/demo-data";
import { DEMO_ME_ID, demoEvents, findDemoEvent, isDemoHost, type DemoEvent } from "@/lib/demo-events";
import { DEMO_FOLLOWS, DEMO_ME, findDemoPerson } from "@/lib/demo-people";
import { showEmailTo } from "@/lib/guest-emails";
import type { InvitablePerson } from "@/lib/events-page-types";
import { displayName } from "@/lib/profile-link";
import { demoRegistryPath, findDemoRegistry } from "@/lib/demo-registries";
import {
  MESSAGE_AUDIENCES,
  emailedGuestIds,
  audienceCounts as countAudiences,
  messageRecipients,
  remindableGuests,
  type EventMessage,
  type MessageAudience,
} from "@/lib/event-updates";
import {
  cleanTagName,
  countsByTag,
  findTag,
  guestsForMessage,
  tagNameProblem,
  type GuestTag,
} from "@/lib/guest-tags";
import {
  exchangeKind,
  exchangeStatus,
  formatEventDate,
  formatEventTime,
  guestForHost,
  isEmail,
  MIN_EXCHANGE_PARTICIPANTS,
  type EventGuest,
  type GiftExchange,
} from "@/lib/events";
import { drawNames, orderedPair, type Pair } from "@/lib/gift-exchange";
import { designerHref } from "@/lib/edit-event-sections";
import {
  claimsByGuest,
  describeClaim,
  hidesAddressUntilSignup,
  signupRowsForHost,
  SIGNUP_PRESETS,
  type SignupItem,
  type SignupSheetWithRows,
} from "@/lib/signups";
import { useDemoToday } from "../demo-today";
import { DemoOwnerShell } from "./demo-shell";

export const DEMO_NOT_SAVED = "This is a demo, so nothing is saved. Sign up free to plan your own.";

const ok = { error: null };

// People Remi & Max follow who approved them, and those who follow them back,
// like listFollowedAccounts. A demo guest's profile_id is the person's public id.
const DEMO_FOLLOWED = DEMO_FOLLOWS.following.filter((p) => p.status === "approved");
const DEMO_MUTUAL = new Set(
  DEMO_FOLLOWED.filter((p) => DEMO_FOLLOWS.followers.some((f) => f.public_id === p.public_id && f.status === "approved")).map(
    (p) => p.public_id,
  ),
);

/** "Invite people you follow" for the demo's guest list. Like loadEventPage's followedPeople. */
function demoFollowedPeople(guests: EventGuest[]): InvitablePerson[] {
  return DEMO_FOLLOWED.map((person) => ({
    publicId: person.public_id,
    name: displayName(person),
    mutual: DEMO_MUTUAL.has(person.public_id),
    onList: guests.some(
      (g) => g.profile_id === person.public_id || g.email === findDemoPerson(person.public_id)?.email,
    ),
  }));
}
const now = () => new Date().toISOString();
/** Ids for rows made in the demo. */
const newId = (prefix: string, i = 0) => `${prefix}-${Date.now()}-${i}`;

type SetGuests = React.Dispatch<React.SetStateAction<EventGuest[]>>;

/**
 * The guest list's server actions, done to a list in this page's state
 * instead. They behave like the real ones (src/lib/actions/events.ts), so
 * adding, inviting, reminding and changing RSVPs all show on the page.
 */
function guestActions(
  guests: EventGuest[],
  setGuests: SetGuests,
  today: string,
  tags: GuestTag[],
  setTags: React.Dispatch<React.SetStateAction<GuestTag[]>>,
): Omit<GuestManagerActions, "message"> {
  const add = (
    eventId: string,
    list: { name: string; email: string | null; profile_id?: string; members?: { name: string; kid?: boolean; email?: string | null }[] }[],
  ) => {
    const known = new Set(guests.map((g) => g.email).filter(Boolean));
    // A family typed as one is a guest for each of its people, in one family (src/lib/households.ts).
    type Person = { name: string; email: string | null; profile_id?: string; kid: boolean; household: string | null };
    const people: Person[] = list.flatMap((g, f): Person[] =>
      g.members && g.members.length >= 2
        ? g.members.map((m, i) => ({
            name: m.name,
            email: m.email ?? (i === 0 ? g.email : null),
            kid: Boolean(m.kid),
            household: `family-${f}`,
          }))
        : [{ name: g.name, email: g.email, profile_id: g.profile_id, kid: false, household: null }],
    );
    const fresh = people.filter((g) => !g.email || !known.has(g.email.toLowerCase()));
    const households = new Map<string, string>();
    for (const g of fresh) if (g.household && !households.has(g.household)) households.set(g.household, newId("family", households.size));
    setGuests((current) => [
      ...current,
      ...fresh.map((g, i) => ({
        id: newId("guest", i),
        event_id: eventId,
        name: g.name,
        email: g.email?.toLowerCase() ?? null,
        token: newId("demo-new", i),
        rsvp_status: "pending" as const,
        party_size: 1,
        rsvp_note: null,
        kids_count: 0,
        in_exchange: false,
        wishlist_url: null,
        gift_ideas: null,
        shipping_address: null,
        giftee_id: null,
        responded_at: null,
        invited_at: null,
        reminded_at: null,
        added_by_guest: false,
        profile_id: g.profile_id ?? null,
        household_id: g.household ? (households.get(g.household) ?? null) : null,
        is_kid: g.kid,
        created_at: now(),
      })),
    ]);
    return { ...ok, added: fresh.length, alreadyListed: people.length - fresh.length };
  };

  return {
    addGuests: async (eventId, list) => add(eventId, list),
    sendInvites: async (_eventId, guestIds) => {
      const sendTo = guests.filter((g) =>
        guestIds ? guestIds.includes(g.id) && g.email : g.email && !g.invited_at && g.rsvp_status === "pending",
      );
      const ids = new Set(sendTo.map((g) => g.id));
      setGuests((current) => current.map((g) => (ids.has(g.id) ? { ...g, invited_at: now() } : g)));
      return { ...ok, sent: sendTo.length };
    },
    sendReminders: async () => {
      const due = remindableGuests(guests);
      const ids = new Set(due.map((g) => g.id));
      setGuests((current) => current.map((g) => (ids.has(g.id) ? { ...g, reminded_at: now() } : g)));
      return { ...ok, sent: due.length };
    },
    setRsvp: async (_eventId, guestId, status) => {
      const at = now();
      setGuests((current) =>
        current.map((g) =>
          g.id === guestId
            ? {
                ...g,
                rsvp_status: status,
                party_size: status === "no" ? 0 : 1,
                responded_at: status === "pending" ? null : at,
                rsvp_changes: [
                  ...(g.rsvp_changes ?? []),
                  { at, from: g.rsvp_status, fromAt: g.responded_at, to: status, you: true, by: null },
                ],
              }
            : g,
        ),
      );
      return ok;
    },
    // Like the real one: the guests share a household id, and each keeps their own row.
    combineGuests: async (_eventId, guestIds) => {
      const plan = planCombine(
        guests.filter((g) => guestIds.includes(g.id)),
        guests,
      );
      if (plan.error !== null) return { error: plan.error };
      setGuests((current) => current.map((g) => (plan.ids.includes(g.id) ? { ...g, household_id: plan.householdId } : g)));
      return { ...ok, guestId: guestIds[0] };
    },
    addToFamily: async (eventId, guestId, people) => {
      const guest = guests.find((g) => g.id === guestId);
      if (!guest) return { error: "That guest isn't on the list anymore." };
      const householdId = guest.household_id ?? guest.id;
      setGuests((current) => [
        ...current.map((g) => (g.id === guestId ? { ...g, household_id: householdId } : g)),
        ...people.map((p, i) => ({
          ...guest,
          id: newId("family-member", i),
          token: newId("demo-family", i),
          name: p.name,
          email: p.email ?? null,
          is_kid: Boolean(p.kid),
          rsvp_status: "pending" as const,
          party_size: 1,
          kids_count: 0,
          responded_at: null,
          rsvp_note: null,
          answers: {},
          household_id: householdId,
          event_id: eventId,
          created_at: now(),
        })),
      ]);
      return { ...ok, added: people.length };
    },
    leaveFamily: async (_eventId, guestId) => {
      setGuests((current) =>
        current.map((g) => (g.id === guestId ? { ...g, household_id: null, household_name: null, household_position: null } : g)),
      );
      return ok;
    },
    updateFamily: async (_eventId, guestId, changes) => {
      setGuests((current) => {
        const householdId = current.find((g) => g.id === guestId)?.household_id;
        if (!householdId) return current;
        const family = current.filter((g) => g.household_id === householdId);
        const places = new Map(changes.order ? familyPositions(family, changes.order).map((p) => [p.id, p.position]) : []);
        return current.map((g) =>
          g.household_id !== householdId
            ? g
            : {
                ...g,
                ...(changes.name !== undefined && { household_name: cleanHouseholdName(changes.name) }),
                ...(places.has(g.id) && { household_position: places.get(g.id) }),
              },
        );
      });
      return ok;
    },
    moveGuest: async (_eventId, guestId, target) => {
      // The demo keeps its guests in the list's order.
      setGuests((current) => {
        const byId = new Map(current.map((g) => [g.id, g]));
        return moveFamilyInOrder(orderGuests(current, null), guestId, target).map((id) => byId.get(id)!);
      });
      return ok;
    },
    updateGuest: async (_eventId, guestId, changes) => {
      setGuests((current) =>
        current.map((g) =>
          g.id === guestId
            ? {
                ...g,
                name: changes.name.trim(),
                email: changes.email?.toLowerCase() ?? null,
                ...(changes.phone !== undefined && { phone: changes.phone }),
                ...(changes.maxPartySize !== undefined && { max_party_size: changes.maxPartySize }),
                ...(changes.kid !== undefined && { is_kid: changes.kid }),
              }
            : g,
        ),
      );
      return ok;
    },
    markTexted: async (_eventId, guestId) => {
      setGuests((current) => current.map((g) => (g.id === guestId && !g.invited_at ? { ...g, invited_at: now() } : g)));
      return ok;
    },
    setInviteMethod: async (_eventId, guestId, method) => {
      setGuests((current) =>
        current.map((g) =>
          g.id === guestId ? { ...g, invite_method: method, invited_at: method && !g.invited_at ? now() : g.invited_at } : g,
        ),
      );
      return ok;
    },
    removeGuest: async (_eventId, guestId) => {
      setGuests((current) => current.filter((g) => g.id !== guestId));
      return ok;
    },
    // Copies the names and emails from another demo event, like the real one.
    copyGuests: async (eventId, sourceEventId) => {
      const source = findDemoEvent(today, { id: sourceEventId });
      if (!source) return { error: "That event isn't in the demo.", added: 0, alreadyListed: 0 };
      return add(
        eventId,
        source.guests.filter((g) => g.name !== DEMO_ME.full_name).map((g) => ({ name: g.name, email: g.email })),
      );
    },
    // The demo has no groups to invite, and doesn't save new ones.
    inviteGroup: async () => ({ ...ok, added: 0, alreadyListed: 0 }),
    inviteFollowed: async (eventId, publicIds) =>
      add(
        eventId,
        DEMO_FOLLOWED.filter((p) => publicIds.includes(p.public_id)).map((p) => ({
          name: displayName(p),
          email: findDemoPerson(p.public_id)?.email ?? null,
          profile_id: p.public_id,
        })),
      ),
    saveAsGroup: async () => ({ error: "Groups aren't saved in the demo. Sign up to keep this guest list." }),
    addToGroup: async () => ({ error: "Groups aren't saved in the demo. Sign up to keep this guest list." }),
    // Guest tags, kept in this page's state like the real ones (src/lib/actions/guest-tags.ts).
    tagGuests: async (_eventId, guestIds, name) => {
      const clean = cleanTagName(name);
      if (!clean) return { error: "Type a name for the tag." };
      let tag = findTag(tags, clean);
      if (!tag) {
        const problem = tagNameProblem(tags, clean);
        if (problem) return { error: problem };
        tag = { id: newId("tag"), name: clean };
        const made = tag;
        setTags((current) => [...current, made]);
      }
      const tagId = tag.id;
      setGuests((current) =>
        current.map((g) =>
          guestIds.includes(g.id) && !(g.tag_ids ?? []).includes(tagId) ? { ...g, tag_ids: [...(g.tag_ids ?? []), tagId] } : g,
        ),
      );
      return { ...ok, tag };
    },
    untagGuests: async (_eventId, guestIds, tagId) => {
      setGuests((current) =>
        current.map((g) => (guestIds.includes(g.id) ? { ...g, tag_ids: (g.tag_ids ?? []).filter((id) => id !== tagId) } : g)),
      );
      return ok;
    },
    renameTag: async (_eventId, tagId, name) => {
      const problem = tagNameProblem(tags, name, tagId);
      if (problem) return { error: problem };
      setTags((current) => current.map((t) => (t.id === tagId ? { ...t, name: cleanTagName(name) as string } : t)));
      return ok;
    },
    deleteTag: async (_eventId, tagId) => {
      setTags((current) => current.filter((t) => t.id !== tagId));
      setGuests((current) => current.map((g) => ({ ...g, tag_ids: (g.tag_ids ?? []).filter((id) => id !== tagId) })));
      return ok;
    },
  };
}

/** The gift exchange's actions, done to this page's state. Like src/lib/actions/events.ts. */
function exchangeActions(
  guests: EventGuest[],
  setGuests: SetGuests,
  exclusions: DemoEvent["exclusions"],
  setExclusions: React.Dispatch<React.SetStateAction<DemoEvent["exclusions"]>>,
  setExchange: React.Dispatch<React.SetStateAction<GiftExchange | null>>,
): ExchangeActions {
  const same = (a: string, b: string) => (p: { guest_a: string; guest_b: string }) => {
    const [x, y] = orderedPair(a, b);
    return p.guest_a === x && p.guest_b === y;
  };
  return {
    setParticipant: async (_eventId, guestId, inExchange) => {
      setGuests((current) => current.map((g) => (g.id === guestId ? { ...g, in_exchange: inExchange } : g)));
      return ok;
    },
    addExclusion: async (_eventId, a, b) => {
      if (a === b) return { error: "Choose two different people." };
      if (exclusions.some(same(a, b))) return { error: "Those two already won't draw each other." };
      const [x, y] = orderedPair(a, b);
      setExclusions((current) => [...current, { guest_a: x, guest_b: y }]);
      return ok;
    },
    removeExclusion: async (_eventId, a, b) => {
      setExclusions((current) => current.filter((p) => !same(a, b)(p)));
      return ok;
    },
    draw: async (_eventId, options) => {
      const people = guests.filter((g) => g.in_exchange);
      // Drawing again steers away from the pairs it's replacing.
      const previous: Pair[] = options?.again
        ? people.filter((g) => g.giftee_id).map((g) => [g.id, g.giftee_id as string] as const)
        : [];
      const result = drawNames({
        people: people.map((g) => g.id),
        exclusions: exclusions.map((p) => [p.guest_a, p.guest_b] as const),
        previous,
      });
      if (!result.ok) {
        return {
          error:
            result.reason === "too_few"
              ? `A gift exchange needs at least ${MIN_EXCHANGE_PARTICIPANTS} people.`
              : "These exclusions leave someone with nobody to draw. Remove one and try again.",
        };
      }
      setGuests((current) => current.map((g) => ({ ...g, giftee_id: result.matches.get(g.id) ?? null })));
      setExchange((current) => current && { ...current, drawn_at: now() });
      return { ...ok, emailed: people.filter((g) => g.email).length, withoutEmail: people.filter((g) => !g.email).length };
    },
    undo: async () => {
      setGuests((current) => current.map((g) => ({ ...g, giftee_id: null })));
      setExchange((current) => current && { ...current, drawn_at: null });
      return ok;
    },
  };
}

/** The sign-up sheet's actions, done to this page's state. Like src/lib/actions/signups.ts. */
function signupActions(
  setSheet: React.Dispatch<React.SetStateAction<SignupSheetWithRows | null>>,
): SignupActions {
  const item = (eventId: string, row: { label: string; needed: number; slot_date?: string | null }, order: number, i: number): SignupItem => ({
    id: newId("row", i),
    event_id: eventId,
    label: row.label,
    needed: row.needed,
    slot_date: row.slot_date ?? null,
    sort_order: order,
    created_at: now(),
  });
  const withRows = (change: (sheet: SignupSheetWithRows) => SignupSheetWithRows) =>
    setSheet((current) => (current ? change(current) : current));

  return {
    start: async (eventId, preset) => {
      const { title, note, rows } = SIGNUP_PRESETS[preset];
      setSheet({
        sheet: { event_id: eventId, title, note, created_at: now(), updated_at: now() },
        items: rows.map((row, i) => item(eventId, row, i, i)),
        claims: [],
      });
      return ok;
    },
    updateSheet: async (_eventId, changes) => {
      if (!changes.title.trim()) return { error: "Give the sheet a title." };
      withRows((s) => ({ ...s, sheet: { ...s.sheet, title: changes.title.trim(), note: changes.note.trim() || null } }));
      return ok;
    },
    deleteSheet: async () => {
      setSheet(null);
      return ok;
    },
    addRows: async (eventId, rows) => {
      withRows((s) => {
        const next = s.items.reduce((max, i) => Math.max(max, i.sort_order), -1) + 1;
        return { ...s, items: [...s.items, ...rows.map((row, i) => item(eventId, row, next + i, i))] };
      });
      return { ...ok, added: rows.length };
    },
    updateRow: async (_eventId, itemId, changes) => {
      withRows((s) => ({ ...s, items: s.items.map((i) => (i.id === itemId ? { ...i, ...changes } : i)) }));
      return ok;
    },
    removeRow: async (_eventId, itemId) => {
      withRows((s) => ({
        ...s,
        items: s.items.filter((i) => i.id !== itemId),
        claims: s.claims.filter((c) => c.item_id !== itemId),
      }));
      return ok;
    },
    removeClaim: async (_eventId, itemId, guestId) => {
      withRows((s) => ({ ...s, claims: s.claims.filter((c) => !(c.item_id === itemId && c.guest_id === guestId)) }));
      return ok;
    },
  };
}

/** A demo event as its host sees it. Like src/app/(protected)/dashboard/events/[eventId]/page.tsx. */
export function DemoEventHost({
  eventId,
  planning = false,
}: {
  eventId: string;
  /** Adds the Planning tab with a sample plan, or with nothing on it yet. Only its stories set this: the demo page has none. */
  planning?: boolean | "empty" | "map";
}) {
  const today = useDemoToday();
  const event = findDemoEvent(today, { id: eventId });
  // Events Remi & Max don't host only have a guest page, like the real site.
  if (!event || !isDemoHost(event)) notFound();
  return <HostPage key={event.id} event={event} today={today} planning={planning} />;
}

function HostPage({ event: saved, today, planning }: { event: DemoEvent; today: string; planning: boolean | "empty" | "map" }) {
  // What was changed on this page. It's gone after a reload, like the rest of the demo.
  const [edits, setEdits] = useState<Partial<DemoEvent>>({});
  const event: DemoEvent = { ...saved, ...edits };
  const saveSettings: SaveSettingsAction = async (_eventId, formData) => {
    const read = readEventSettings(formData, event);
    if ("error" in read) return { error: read.error };
    setEdits((current) => ({ ...current, ...(read.changes as Partial<DemoEvent>) }));
    return ok;
  };
  const [guests, setGuests] = useState(event.guests);
  const [tags, setTags] = useState<GuestTag[]>([]);
  const [exchange, setExchange] = useState(event.exchange);
  const saveExchange: SaveExchangeAction = async (_eventId, formData) => {
    const read = readExchangeSettings(formData, exchange);
    if (read && "error" in read) return { error: read.error };
    if (!read) return ok;
    if (!read.enabled) {
      setExchange(null);
      return ok;
    }
    const { enabled: _on, ...settings } = read;
    setExchange((current) => ({
      ...(current ?? { event_id: event.id, drawn_at: null, created_at: now(), updated_at: now() }),
      ...settings,
    }));
    return ok;
  };
  const [exclusions, setExclusions] = useState(event.exclusions);
  const [planShown, setPlanShown] = useState(planning !== false);
  const [plan, setPlan] = useState(() => (planning === "empty" ? emptyPlan() : planning === "map" ? demoPlanWithMap(today, event.event_date) : demoPlan(today, event.event_date)));
  // The plan's story starts with a sheet, for the things its plan asks guests for.
  const [sheet, setSheet] = useState(() => (planning === true || planning === "map" ? demoPlanSignup(event.id, today, plan, event.signup) : event.signup));
  const [messages, setMessages] = useState(event.messages);
  const [writing, setWriting] = useState(false);
  const [hosts, setHosts] = useState(event.hosts);
  const [invites, setInvites] = useState<{ id: string; email: string | null; expires_at: string; role: CoHostRole }[]>([]);

  const registry = event.registryId ? findDemoRegistry(today, { id: event.registryId }) : null;
  const time = formatEventTime(event);
  const publicPath = `/demo/e/${event.slug}`;
  const editPath = `/demo/dashboard/events/${event.id}/edit`;
  const emailAbout = {
    hostName: event.hosted_by || DEMO_ME.full_name,
    eventTitle: event.title,
    eventDate: event.event_date ? formatEventDate(event.event_date) : null,
  };
  const isOwner = event.owner_id === DEMO_ME_ID;
  const owner = hosts.find((h) => h.isOwner);

  // The host never sees who drew whom, or what guests told only their Secret Santa.
  // An email from a follow shows only when Remi & Max follow them both ways.
  const shownGuests = guests.map((g) => showEmailTo(guestForHost(g), DEMO_ME_ID, DEMO_MUTUAL));
  const status = exchange ? exchangeStatus(guests, exchange) : null;
  const signupsByGuest = sheet
    ? Object.fromEntries([...claimsByGuest(sheet)].map(([id, claims]) => [id, claims.map(describeClaim)]))
    : undefined;
  const counted = countAudiences(guests);
  const audienceKeys = Object.keys(counted) as MessageAudience[];
  const audienceCounts = Object.fromEntries(audienceKeys.map((a) => [a, counted[a].emailed])) as Record<
    MessageAudience,
    number
  >;
  const audienceTotals = Object.fromEntries(audienceKeys.map((a) => [a, counted[a].total])) as Record<
    MessageAudience,
    number
  >;
  const copySources = demoEvents(today)
    .filter((e) => e.id !== event.id && isDemoHost(e))
    .map((e) => ({ id: e.id, title: e.title, guestCount: e.guests.length }));

  const tagAudienceCounts = countsByTag(
    guests,
    tags,
    Object.keys(MESSAGE_AUDIENCES) as MessageAudience[],
    (list, a) => messageRecipients(list, a).length,
  );

  const sendMessage = async (
    _eventId: string,
    input: { audience: MessageAudience; subject: string; body: string; guestId?: string | null; tagId?: string | null },
  ) => {
    const toGuest = input.guestId ? guests.find((g) => g.id === input.guestId) : null;
    // A message to one guest ignores the tag.
    const tag = toGuest ? null : (tags.find((t) => t.id === input.tagId) ?? null);
    const recipients = toGuest
      ? toGuest.email
        ? [toGuest]
        : []
      : messageRecipients(guestsForMessage(guests, tag?.id), input.audience);
    if (recipients.length === 0) {
      return {
        error: toGuest
          ? `${toGuest.name} has no email address. Text them their link instead.`
          : `Nobody in "${MESSAGE_AUDIENCES[input.audience].label}" has an email address yet.`,
      };
    }
    const sent: EventMessage = {
      id: newId("message"),
      event_id: event.id,
      sent_by: DEMO_ME_ID,
      kind: "message",
      audience: toGuest ? "guest" : input.audience,
      ...(toGuest ? { guest_id: toGuest.id, guest_name: toGuest.name } : {}),
      subject: input.subject.trim(),
      body: input.body.trim(),
      recipients: recipients.length,
      guest_ids: emailedGuestIds(toGuest ? [{ covers: [toGuest] }] : messageRecipients(guestsForMessage(guests, tag?.id), input.audience), recipients.length),
      tag_name: tag?.name ?? null,
      created_at: now(),
    };
    setMessages((current) => [sent, ...current]);
    return { ...ok, sent: recipients.length, posted: !tag };
  };

  // Who a message reaches, for the last look before it goes, as the server's checkEventMessage says it.
  const checkMessage = async (
    _eventId: string,
    input: { audience: MessageAudience; subject: string; body: string; guestId?: string | null; tagId?: string | null },
  ) => {
    const toGuest = input.guestId ? guests.find((g) => g.id === input.guestId) : null;
    const tag = toGuest ? null : (tags.find((t) => t.id === input.tagId) ?? null);
    const names = toGuest
      ? toGuest.email
        ? [toGuest.name]
        : []
      : messageRecipients(guestsForMessage(guests, tag?.id), input.audience).map((r) => r.greeting);
    if (toGuest && names.length === 0) return { error: `${toGuest.name} has no email address. Text them their link instead.` };
    return { error: null, names, emails: names.length };
  };
  // One set for the page, so a message held during Undo is still there when
  // the wait ends. It sends with the guest list as it is then.
  const latest = useRef({ sendMessage, checkMessage });
  latest.current = { sendMessage, checkMessage };
  const [messageActions] = useState(() =>
    heldInPage<Parameters<typeof sendMessage>[1]>(
      (id, input) => latest.current.sendMessage(id, input),
      (id, input) => latest.current.checkMessage(id, input),
    ),
  );

  const editUpdate = async (_eventId: string, messageId: string, input: { subject?: string; body: string }) => {
    setMessages((current) =>
      current.map((m) =>
        m.id === messageId ? { ...m, edited_at: now(), subject: input.subject?.trim() || m.subject, body: input.body.trim() } : m,
      ),
    );
    return ok;
  };

  const deleteUpdate = async (_eventId: string, messageId: string) => {
    setMessages((current) => current.filter((m) => m.id !== messageId));
    return ok;
  };

  const coHostActions: CoHostActions = {
    invite: async (_eventId, email, role) => {
      const address = email.trim().toLowerCase();
      if (!isEmail(address)) return { error: "Enter an email address." };
      if (invites.some((i) => i.email === address)) return { error: "You've already invited them." };
      setInvites((current) => [
        ...current,
        { id: newId("invite"), email: address, expires_at: `${addDays(today, 14)}T00:00:00Z`, role },
      ]);
      return ok;
    },
    createLink: async () => ({ error: "The demo can't make co-host links." }),
    revoke: async (_eventId, inviteId) => {
      setInvites((current) => current.filter((i) => i.id !== inviteId));
      return ok;
    },
    remove: async (_eventId, userId) => {
      // Leaving would take this page away, so the demo keeps Remi & Max on.
      if (userId === DEMO_ME_ID) return { error: "You can't leave the demo event." };
      setHosts((current) => current.filter((h) => h.userId !== userId));
      return ok;
    },
    // In the demo, Remi & Max co-host Glinda's shower, so only Glinda could
    // change roles or hand it off.
    setRole: async () => ({ error: "Only the event's owner can change what co-hosts can do." }),
    handOff: async () => ({ error: "Only the event's owner can hand it to someone else." }),
  };

  const tabs = eventTabs({
    // The demo's events with gifts all link a registry or have a note.
    gifts: Boolean(registry || event.gift_note) || usuallyHasGifts(event.event_type),
    signups: Boolean(sheet),
    exchange: Boolean(exchange && status),
    comments: false,
    planning: planShown,
  });
  // A supply or a to-do that asks guests has a row on the sign-up sheet, as the server keeps one.
  const planChanged = (next: EventPlan) => {
    setPlan(next);
    setSheet((current) => demoPlanSignup(event.id, today, next, current));
  };
  const content: Record<EventTab, ReactNode> = {
    overview: (
      <EventOverview
        event={event}
        guests={shownGuests}
        requests={[]}
        capacity={event.capacity ?? null}
        spotsLeft={spotsLeft(event.capacity, guests)}
        editPath={editPath}
        publicPath={publicPath}
        hasGiftsTab={tabs.includes("gifts")}
        needsGifts={usuallyHasGifts(event.event_type) && !registry && !event.gift_note && !exchange}
        drawStale={Boolean(status?.stale)}
        viewOnly={false}
        role="owner"
        signupStarter={!sheet ? <SignupSheetStarter eventId={event.id} actions={signupActions(setSheet)} /> : undefined}
        registries={registry ? [{ title: registry.title, slug: registry.slug, honoree: registry.honoree_names }] : []}
        exchange={exchange}
        mealTrain={hidesAddressUntilSignup(event.event_type)}
        today={today}
      />
    ),
    guests: (
      <EventGuestManager
        eventId={event.id}
        eventSlug={event.slug}
        event={event}
        guests={shownGuests}
        maxPartySize={event.max_party_size}
        replyToEmail={DEMO_ME.email}
        basePath="/demo"
        askKids={event.ask_kids}
        hasExchange={Boolean(exchange)}
        everyoneGives={exchangeKind(exchange) === "everyone"}
        copySources={copySources}
        groups={[]}
        followedPeople={demoFollowedPeople(guests)}
        eventTitle={event.title}
        signups={signupsByGuest}
        questions={event.rsvp_questions}
        actions={{ ...guestActions(guests, setGuests, today, tags, setTags), message: messageActions }}
        hostedBy={event.hosted_by}
        tags={tags}
        timeZone={event.time_zone}
      />
    ),
    messages: (
      <div className="max-w-3xl">
        <MessageTimeline
          eventId={event.id}
          event={event}
          guests={shownGuests}
          sends={[]}
          messages={messages}
          hostName={event.hosted_by}
          tags={tags}
          mailedExchange={Boolean(exchange?.mailed)}
          guestsOnly={joinMode(event) === "ask" || Boolean(event.hide_address)}
          onWrite={() => setWriting(true)}
          actions={{
            editUpdate,
            deleteUpdate,
            replyReminder: async (_eventId, { on }) => {
              setEdits((current) => ({ ...current, auto_rsvp_reminder: on }));
              return ok;
            },
            dayBefore: async (_eventId, { on }) => {
              if (on !== undefined) setEdits((current) => ({ ...current, remind_day_before: on }));
              return ok;
            },
          }}
        />
        <MessageGuestsDialog
          open={writing}
          onOpenChange={setWriting}
          eventId={event.id}
          eventTitle={event.title}
          hostName={event.hosted_by}
          counts={audienceCounts}
          totals={audienceTotals}
          tags={tags}
          tagCounts={tagAudienceCounts}
          actions={messageActions}
        />
      </div>
    ),
    planning: planShown && (
      <EventPlanningPanel
        plan={plan}
        onChange={planChanged}
        people={{}}
        hosts={hosts.map((h) => h.name)}
        me={DEMO_ME.full_name}
        guests={guests.map((g) => ({ key: g.name, name: g.name }))}
        count={headcount(guests)}
        today={today}
        eventDate={event.event_date}
        startTime={event.start_time ? event.start_time.slice(0, 5) : null}
        endTime={event.end_time ? event.end_time.slice(0, 5) : null}
        signupRows={(sheet ? signupRowsForHost(sheet, guests) : []).map((row) => ({
          id: row.id,
          label: row.label,
          needed: row.needed,
          names: row.claims.map((c) => c.name),
        }))}
        eventName={event.title}
        eventWhen={eventWhen(event)}
        readySetup={readyPlanSetup(event, guests, registry ? [{ ownedBy: "owner" }] : [], hosts)}
        eventPlace={{ name: event.location_name, address: event.location_address }}
        onPutPlace={(venue) => setEdits((current) => ({ ...current, location_name: venue.name, location_address: venue.address || null }))}
        onUseScene={(scene) => setEdits((current) => ({ ...current, design: storedDesign(withScene(eventDesign(event.design), scene)) }))}
        sceneInUse={eventDesign(event.design).scene || null}
        // The demo keeps a picture in the page only.
        uploadPicture={async (file) => ({ url: URL.createObjectURL(file) })}
      />
    ),
    signups: sheet && (
      <SignupSheetManager
        // A new sheet starts the manager over.
        key={sheet.sheet.created_at}
        eventId={event.id}
        sheet={sheet.sheet}
        rows={signupRowsForHost(sheet, guests)}
        mealTrain={hidesAddressUntilSignup(event.event_type)}
        actions={signupActions(setSheet)}
      />
    ),
    gifts: (
      <EventGiftsPanel
        registries={
          registry
            ? [{ id: registry.id, title: registry.title, honoree: registry.honoree_names, href: demoRegistryPath(registry), isRegistry: isRegistry(registry.registry_type, registry.event_type) }]
            : []
        }
        eventId={event.id}
        eventType={event.event_type}
        listRequests={[]}
        giftNote={event.gift_note}
        hideGifts={
          offersHidingGifts({ eventType: event.event_type, lists: registry ? [{ eventCanHide: eventCanHide(registry) }] : [], exchange: Boolean(exchange) })
            ? event.hide_gifts !== false
            : null
        }
        editPath={editPath}
        viewOnly={false}
        exchange={exchange}
      />
    ),
    exchange: exchange && status && (
      <ExchangeManager
        eventId={event.id}
        exchange={exchange}
        status={status}
        guests={shownGuests}
        exclusions={exclusions}
        emailAbout={emailAbout}
        actions={exchangeActions(guests, setGuests, exclusions, setExclusions, setExchange)}
      />
    ),
    comments: null,
    photos: null,
    settings: (
      <EventSettingsPanel
        event={event}
        answerCounts={answerCounts(guests.map((g) => g.answers))}
        mealTrain={hidesAddressUntilSignup(event.event_type)}
        exchange={exchange}
        saveExchangeAction={saveExchange}
        planning={planning ? { shown: planShown, planned: isAnythingPlanned(plan) } : undefined}
        showPlanningAction={async (_eventId, shown) => {
          setPlanShown(shown);
          return ok;
        }}
        designHref={designerHref(editPath, "settings")}
        hosts={
          <EventCoHosts eventId={event.id} hosts={hosts} invites={invites} viewerId={DEMO_ME_ID} emailAbout={emailAbout} actions={coHostActions} />
        }
      />
    ),
  };

  return (
    <DemoOwnerShell>
      <EventSettingsProvider event={event} canEdit saveAction={saveSettings}>
        <EventHostBand
          event={event}
          time={time}
          hosts={event.hosted_by || hostedByText(hosts)}
          back={{ href: "/demo/dashboard/events", label: "Events" }}
          note={!isOwner && owner ? `${owner.name.split(" ")[0]} made this event and added you as a co-host.` : undefined}
          actions={
            <>
              <CopyLinkButton path={publicPath} />
              <Button variant="outline" asChild>
                <a href={publicPath} target="_blank" rel="noopener noreferrer">
                  <span className="inline-flex items-center gap-1.5">
                    <ExternalLink className="h-4 w-4 shrink-0" />
                    Preview
                  </span>
                </a>
              </Button>
              <div className="max-md:absolute max-md:top-0 max-md:right-0">
                <EventActionsMenu
                  eventId={event.id}
                  isOwner={isOwner}
                  guestCount={guests.length}
                  plan={planAgainEvent({
                    event,
                    guests,
                    hosts,
                    viewerId: DEMO_ME_ID,
                    registries: registry ? [registry] : [],
                    signupSheet: sheet ? { rows: signupRowsForHost(sheet, guests) } : null,
                    exchange,
                  })}
                  today={today}
                  planAction={async () => ({ error: DEMO_NOT_SAVED })}
                  deleteAction={async () => ({ error: DEMO_NOT_SAVED })}
                />
              </div>
            </>
          }
        />
        <EventTabs
          panels={tabs.map((id) => ({
            id,
            label:
              id === "gifts" && registry
                ? giftsTabLabel([{ isRegistry: isRegistry(registry.registry_type, registry.event_type) }])
                : undefined,
            count: id === "guests" ? guests.length : undefined,
            content: content[id],
          }))}
        />
      </EventSettingsProvider>
    </DemoOwnerShell>
  );
}
