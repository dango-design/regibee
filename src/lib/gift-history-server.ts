// Server-only: one account's gift history (src/lib/gift-history.ts). It puts
// together the gifts written down (20261223082744_gift_history.sql), the gifts
// given on other people's lists, and the gifts given on the account's own.
//
// Everything it returns is only for that account. These read with the
// service-role client and take a raw user id, so only call them with an id
// you got from auth, and never export them from a "use server" file.
//
// Two rules hold everywhere here:
//
// - A gift a list hides from the viewer isn't in the history until it's
//   revealed. The rules are the list page's own (src/lib/gift-shown-server.ts).
//   When they can't be read, the load fails instead of showing the gift.
// - A name links to a profile only while the viewer follows that person. A
//   giver's email matching someone else's account is never shown.

import { cache } from "react";
import { accountsByEmail } from "@/lib/guest-follows";
import { revealedGiftsOnFunds, revealedGiftsOnItems } from "@/lib/events-server";
import { followedPeople } from "@/lib/gift-idea-people-server";
import { followedKey, nameKey, type FollowedChoice, type GiftHistory, type GiftWay, type HistoryGift, type HistoryPerson } from "@/lib/gift-history";
import { canThankGift } from "@/lib/gift-thanks";
import { loadGiftThanks } from "@/lib/gift-thanks-server";
import { readGiftsGiven } from "@/lib/gifts-given-server";
import { reservationsHiddenFrom } from "@/lib/gifts";
import { cleanPersonName, parseHouseholdName } from "@/lib/households";
import { itemsHiddenFromOwner } from "@/lib/list-items";
import { isOccasionId, isRegistry, occasionFor } from "@/lib/occasions";
import { displayName, profilePath } from "@/lib/profile-link";
import { profilePhotoUrl } from "@/lib/profile-photos";
import { supabaseAdmin } from "@/lib/supabase-admin";

/** An account, with its email address only once that's confirmed. */
export interface HistoryViewer {
  id: string;
  email: string | null;
}

/** The viewer a page or an action has from auth, as the history reads it. */
export function historyViewer(user: { id: string; email?: string | null; email_confirmed_at?: string | null }): HistoryViewer {
  return { id: user.id, email: user.email_confirmed_at ? (user.email ?? null) : null };
}

/** Supabase's API returns at most this many rows for one request. */
const PAGE = 1000;
/** Ids go in the query's address, so a long list is read in parts. */
const CHUNK = 100;
/** The most gifts from one source. Nobody has near this many. */
const MOST = 5000;

type Read<T> = PromiseLike<{ data: T[] | null; error: { code?: string; message: string } | null }>;

/** Every row of a query, a page at a time. */
async function readAll<T>(page: (from: number, to: number) => Read<T>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; from < MOST; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data ?? []).length < PAGE) break;
  }
  return rows;
}

function chunks<T>(values: T[]): T[][] {
  return Array.from({ length: Math.ceil(values.length / CHUNK) }, (_, i) => values.slice(i * CHUNK, (i + 1) * CHUNK));
}

/** 42P01 and PGRST205: the table isn't there yet, before its migration has run. */
function isMissingTable(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code;
  return code === "42P01" || code === "PGRST205";
}

// ── What was written down ────────────────────────────────────

export interface PersonRow {
  id: string;
  name: string;
  person_id: string | null;
  household_id: string | null;
  household_position: number | null;
  also_names: string[];
  is_partner: boolean;
}

interface GiftRow {
  id: string;
  way: GiftWay;
  title: string;
  note: string | null;
  occasion: string | null;
  given_year: number;
  given_month: number | null;
  ours: HistoryGift["ours"];
  thanked_at: string | null;
  created_at: string;
}

export const PERSON_COLUMNS = "id, name, person_id, household_id, household_position, also_names, is_partner";

/** Everyone in this account's history, oldest first. */
export async function readHistoryPeople(ownerId: string): Promise<PersonRow[]> {
  return readAll<PersonRow>((from, to) =>
    supabaseAdmin.from("gift_history_people").select(PERSON_COLUMNS).eq("owner_id", ownerId).order("created_at").order("id").range(from, to),
  );
}

async function readNoted(ownerId: string): Promise<{ people: PersonRow[]; gifts: HistoryGift[] }> {
  try {
    const [people, gifts, links] = await Promise.all([
      readHistoryPeople(ownerId),
      readAll<GiftRow>((from, to) =>
        supabaseAdmin
          .from("gift_history_gifts")
          .select("id, way, title, note, occasion, given_year, given_month, ours, thanked_at, created_at")
          .eq("owner_id", ownerId)
          .order("created_at", { ascending: false })
          .order("id")
          .range(from, to),
      ),
      readAll<{ gift_id: string; person_id: string }>((from, to) =>
        supabaseAdmin
          .from("gift_history_gift_people")
          .select("gift_id, person_id")
          .eq("owner_id", ownerId)
          .order("gift_id")
          .order("person_id")
          .range(from, to),
      ),
    ]);
    const peopleOf = new Map<string, string[]>();
    for (const link of links) peopleOf.set(link.gift_id, [...(peopleOf.get(link.gift_id) ?? []), link.person_id]);
    return {
      people,
      gifts: gifts.map((gift) => ({
        id: gift.id,
        source: "noted",
        way: gift.way,
        title: gift.title,
        note: gift.note,
        occasion: gift.occasion,
        year: gift.given_year,
        month: gift.given_month,
        people: peopleOf.get(gift.id) ?? [],
        ours: gift.ours,
        imageUrl: null,
        giftArt: null,
        list: null,
        eventId: null,
        thanked: gift.thanked_at !== null,
        thank: null,
        createdAt: gift.created_at,
      })),
    };
  } catch (error) {
    if (isMissingTable(error)) return { people: [], gifts: [] };
    throw error;
  }
}

// ── Gifts on Regibee ─────────────────────────────────────────

/** Who a gift on Regibee is from or for, before it's matched to someone in the history. */
type Party = { accountId: string; name: string } | { email: string | null; name: string };

interface RegibeeGift {
  gift: Omit<HistoryGift, "people">;
  party: Party;
}

interface GiftEvent {
  id: string;
  title: string;
  event_type: string | null;
  event_date: string | null;
}

/** An event's kind in words, or null for one that says nothing. */
export function eventOccasion(eventType: string | null): string | null {
  if (!isOccasionId(eventType) || eventType === "other" || eventType === "gathering") return null;
  const { label } = occasionFor(eventType);
  // The words the gift form uses for the same thing.
  if (eventType === "kids_birthday") return "Birthday";
  if (eventType === "gift_exchange") return "Christmas";
  return label;
}

/** The events gifts were given for, by the guest who gave them. */
async function eventsOfGuests(guestIds: string[]): Promise<Map<string, GiftEvent>> {
  const ids = [...new Set(guestIds)];
  if (ids.length === 0) return new Map();
  // Two reads, not a join: event_guests and events have more than one link.
  const guests = (
    await Promise.all(chunks(ids).map((part) => supabaseAdmin.from("event_guests").select("id, event_id").in("id", part)))
  ).flatMap(({ data, error }) => {
    if (error) throw error;
    return data ?? [];
  });
  const eventIds = [...new Set(guests.map((guest) => guest.event_id as string))];
  const events = new Map(
    (
      await Promise.all(
        chunks(eventIds).map((part) => supabaseAdmin.from("events").select("id, title, event_type, event_date").in("id", part)),
      )
    ).flatMap(({ data, error }) => {
      if (error) throw error;
      return ((data ?? []) as GiftEvent[]).map((event) => [event.id, event] as const);
    }),
  );
  return new Map(guests.flatMap((guest) => {
    const event = events.get(guest.event_id as string);
    return event ? [[guest.id as string, event] as const] : [];
  }));
}

/** When a gift was given: at its event, or the day it was bought. */
function giftDate(createdAt: string, event: GiftEvent | undefined): Pick<HistoryGift, "occasion" | "year" | "month" | "eventId"> {
  const date = event?.event_date ?? createdAt;
  return {
    occasion: event ? (eventOccasion(event.event_type) ?? event.title.slice(0, 60)) : null,
    year: Number(date.slice(0, 4)),
    month: Number(date.slice(5, 7)),
    eventId: event?.id ?? null,
  };
}

/** Gifts the viewer bought from other people's lists. Reserved ones aren't given yet. */
async function readGiven(viewer: HistoryViewer): Promise<RegibeeGift[]> {
  const { lists, owners, bought, eventGuests } = await readGiftsGiven(viewer);
  const ownerIds = [...new Set([...owners.values()].map((list) => list.ownerId))].filter((id) => id !== viewer.id);
  const [profiles, events] = await Promise.all([
    Promise.all(chunks(ownerIds).map((part) => supabaseAdmin.from("profiles").select("id, full_name").in("id", part))),
    eventsOfGuests([...eventGuests.values()]),
  ]);
  const names = new Map(
    profiles.flatMap(({ data, error }) => {
      if (error) throw error;
      return (data ?? []).map((profile) => [profile.id as string, displayName(profile as { full_name: string | null })] as const);
    }),
  );
  return lists.flatMap((list) => {
    const owner = owners.get(list.id);
    const name = owner && names.get(owner.ownerId);
    if (!owner || !name) return [];
    return list.gifts
      .filter((gift) => bought.has(gift.id))
      .map((gift): RegibeeGift => ({
        gift: {
          id: gift.id,
          source: "regibee",
          way: "out",
          title: gift.title,
          note: null,
          ...giftDate(gift.createdAt, events.get(eventGuests.get(gift.id) ?? "")),
          ours: "me",
          imageUrl: gift.imageUrl,
          giftArt: null,
          list: { title: list.title, href: gift.href, isRegistry: owner.isRegistry },
          thanked: false,
          thank: null,
          createdAt: gift.createdAt,
        },
        party: { accountId: owner.ownerId, name },
      }));
  });
}

interface ReceivedRow {
  id: string;
  buyer_name: string;
  buyer_email: string | null;
  hide_giver: boolean | null;
  status: string;
  message: string | null;
  created_at: string;
  event_guest_id: string | null;
  item?: { id: string; title: string; image_url: string | null; gift_art?: string | null; registry_id: string } | null;
  fund?: { id: string; title: string; registry_id: string } | null;
}

interface ListRow {
  id: string;
  title: string;
  owner_id: string;
  registry_type: string | null;
  event_type: string | null;
  settings: unknown;
}

const RECEIVED_COLUMNS = "id, buyer_name, buyer_email, hide_giver, status, message, created_at, event_guest_id";

/**
 * The lists whose gifts are the viewer's: their own, and their partner's when
 * the viewer helps manage them, as a couple's baby registry often is. Not
 * every list they help manage: that can be a sister's.
 */
async function readOwnLists(viewerId: string, partnerId: string | null): Promise<ListRow[]> {
  const columns = "id, title, owner_id, registry_type, event_type, settings";
  const [own, managed] = await Promise.all([
    supabaseAdmin.from("registries").select(columns).eq("owner_id", viewerId),
    partnerId ? supabaseAdmin.from("registry_managers").select("registry_id").eq("user_id", viewerId) : null,
  ]);
  if (own.error) throw own.error;
  if (managed?.error) throw managed.error;
  const lists = (own.data ?? []) as ListRow[];
  const managedIds = (managed?.data ?? []).map((row) => row.registry_id as string);
  if (!partnerId || managedIds.length === 0) return lists;
  const theirs = await supabaseAdmin.from("registries").select(columns).eq("owner_id", partnerId).in("id", managedIds);
  if (theirs.error) throw theirs.error;
  return [...lists, ...((theirs.data ?? []) as ListRow[])];
}

/** Gifts bought from the viewer's lists, without the ones still hidden from them. */
async function readReceived(viewer: HistoryViewer, partnerId: string | null): Promise<RegibeeGift[]> {
  const lists = new Map((await readOwnLists(viewer.id, partnerId)).map((list) => [list.id, list]));
  if (lists.size === 0) return [];
  const listIds = chunks([...lists.keys()]);
  // The links are named, since a table that joins two of these later would
  // make the query ambiguous (PGRST201).
  const [onItems, onFunds] = await Promise.all([
    Promise.all(
      listIds.map((part) =>
        readAll<ReceivedRow>(
          (from, to) =>
            supabaseAdmin
              .from("purchases")
              .select(`${RECEIVED_COLUMNS}, item:registry_items!purchases_registry_item_id_fkey!inner(id, title, image_url, gift_art, registry_id)`)
              .eq("status", "purchased")
              .in("item.registry_id", part)
              .order("created_at", { ascending: false })
              .order("id")
              .range(from, to) as unknown as Read<ReceivedRow>,
        ),
      ),
    ),
    Promise.all(
      listIds.map((part) =>
        readAll<ReceivedRow>(
          (from, to) =>
            supabaseAdmin
              .from("purchases")
              .select(`${RECEIVED_COLUMNS}, fund:cash_funds!purchases_cash_fund_id_fkey!inner(id, title, registry_id)`)
              .eq("status", "purchased")
              .in("fund.registry_id", part)
              .order("created_at", { ascending: false })
              .order("id")
              .range(from, to) as unknown as Read<ReceivedRow>,
        ),
      ),
    ),
  ]);
  // A Secret Santa's gift stays out: the viewer doesn't know who gave it.
  const rows = [...onItems.flat(), ...onFunds.flat()].filter((row) => !row.hide_giver && row.buyer_name?.trim());
  const shown = await withoutHidden(rows, lists, viewer.id);
  const [events, thanks] = await Promise.all([
    eventsOfGuests(shown.flatMap((row) => row.event_guest_id ?? [])),
    loadGiftThanks(shown.map((row) => row.id), viewer.id),
  ]);
  return shown.map((row): RegibeeGift => {
    const list = lists.get((row.item ?? row.fund)!.registry_id)!;
    return {
      gift: {
        id: row.id,
        source: "regibee",
        way: "in",
        title: (row.item ?? row.fund)!.title,
        note: null,
        ...giftDate(row.created_at, events.get(row.event_guest_id ?? "")),
        ours: "me",
        imageUrl: row.item?.image_url ?? null,
        giftArt: row.item?.gift_art ?? null,
        list: {
          title: list.title,
          href: `/dashboard/registry/${list.id}`,
          isRegistry: isRegistry(list.registry_type, list.event_type),
        },
        thanked: thanks.has(row.id),
        thank: canThankGift(row) ? { registryId: list.id, giverName: row.buyer_name, message: row.message } : null,
        createdAt: row.created_at,
      },
      party: { email: row.buyer_email?.trim().toLowerCase() || null, name: row.buyer_name },
    };
  });
}

/**
 * The gifts the viewer may see. A gift belongs to its item, so any list the
 * item is on can hide it (itemsHiddenFromOwner). A hidden one counts once it's
 * been revealed, on their own lists. On a partner's list an event holds, it
 * waits until the list stops hiding it.
 */
async function withoutHidden(rows: ReceivedRow[], lists: Map<string, ListRow>, viewerId: string): Promise<ReceivedRow[]> {
  const itemIds = [...new Set(rows.flatMap((row) => row.item?.id ?? []))];
  const hiddenItems = new Set(
    (await Promise.all(chunks(itemIds).map((part) => itemsHiddenFromOwner(part, viewerId)))).flatMap((part) => [...part]),
  );
  const hidingLists = [...lists.values()].filter((list) => reservationsHiddenFrom(list, viewerId, true));
  const fundsOn = (listId: string) => [...new Set(rows.flatMap((row) => (row.fund?.registry_id === listId ? row.fund.id : [])))];
  const own = (listId: string) => lists.get(listId)?.owner_id === viewerId;

  const hiddenOwnItems = [...new Set(rows.flatMap((row) => (row.item && hiddenItems.has(row.item.id) && own(row.item.registry_id) ? row.item.id : [])))];
  const [onItems, onFunds] = await Promise.all([
    Promise.all(chunks(hiddenOwnItems).map((part) => revealedGiftsOnItems(part, viewerId))),
    Promise.all(hidingLists.filter((list) => own(list.id)).map((list) => revealedGiftsOnFunds(fundsOn(list.id), list.id, viewerId))),
  ]);
  const revealed = new Set([...onItems, ...onFunds].flatMap((byId) => [...byId.values()].flat().map((gift) => gift.id)));
  const hiding = new Set(hidingLists.map((list) => list.id));
  return rows.filter((row) => {
    const hidden = row.item ? hiddenItems.has(row.item.id) || hiding.has(row.item.registry_id) : hiding.has(row.fund!.registry_id);
    return !hidden || revealed.has(row.id);
  });
}

// ── Putting it together ──────────────────────────────────────

type Followed = Awaited<ReturnType<typeof followedPeople>>[number];

/**
 * The names a giver goes by: "Glinda & Fiyero" is two people, and a group
 * gift's "Glinda and others" is Glinda.
 */
function giverNames(name: string): string[] {
  const one = cleanPersonName(name.replace(/\s+and (?:others|friends)$/i, ""));
  const several = parseHouseholdName(one);
  return several.length > 0 ? several : [one];
}

/**
 * This account's whole gift history. Cached for the request, since a page and
 * a part of it can both ask.
 */
export const loadGiftHistory = cache(async (viewerId: string, email: string | null): Promise<GiftHistory> => {
  const viewer: HistoryViewer = { id: viewerId, email };
  const [noted, follows, given] = await Promise.all([readNoted(viewerId), followedPeople(viewerId), readGiven(viewer)]);
  const partnerId = noted.people.find((person) => person.is_partner)?.person_id ?? null;
  const received = await readReceived(viewer, partnerId);

  const followedById = new Map(follows.map((person) => [person.id, person]));
  const people: HistoryPerson[] = noted.people.map((row) => historyPerson(row, row.person_id ? followedById.get(row.person_id) : undefined));
  const byAccount = new Map(noted.people.flatMap((row, i) => (row.person_id ? [[row.person_id, people[i]] as const] : [])));
  const byName = new Map<string, HistoryPerson>();
  for (const person of people) {
    for (const key of [nameKey(person.name), ...person.alsoNames]) if (!byName.has(key)) byName.set(key, person);
  }

  // Which of the givers' addresses belong to an account the viewer follows or
  // has named. Any other match is dropped here: the viewer isn't told that
  // someone has an account.
  const emails = [...new Set(received.flatMap(({ party }) => ("email" in party && party.email ? party.email : [])))];
  const accounts = new Map(
    (await Promise.all(chunks(emails).map((part) => accountsByEmail(part))))
      .flatMap((part) => [...part])
      .filter(([, account]) => followedById.has(account) || byAccount.has(account)),
  );

  const byEmail = new Map<string, HistoryPerson>();
  const add = (giftId: string, name: string, index: number, follow?: Followed): HistoryPerson => {
    const person: HistoryPerson = {
      ...historyPerson(null, follow),
      // Nobody reads this key but the viewer. It stays the same between visits.
      key: follow ? followedKey(follow.public_id) : `v-${giftId}${index > 0 ? `-${index}` : ""}`,
      name: follow ? displayName(follow) : name,
    };
    people.push(person);
    if (!byName.has(nameKey(person.name))) byName.set(nameKey(person.name), person);
    return person;
  };
  const peopleFor = ({ gift, party }: RegibeeGift): string[] => {
    const account = "accountId" in party ? party.accountId : party.email ? accounts.get(party.email) : undefined;
    if (account) {
      let person = byAccount.get(account);
      if (!person) {
        const follow = followedById.get(account);
        const named = byName.get(nameKey(follow ? displayName(follow) : party.name));
        // Someone written down by the same name, whose account the viewer hasn't said.
        person = named && !named.publicId ? named : add(gift.id, party.name, 0, follow);
        if (follow && person === named) Object.assign(person, profileOf(follow));
        byAccount.set(account, person);
      }
      return [person.key];
    }
    const email = "email" in party ? party.email : null;
    const names = giverNames(party.name);
    const sameEmail = email && names.length === 1 ? byEmail.get(email) : undefined;
    if (sameEmail) return [sameEmail.key];
    const found = names.map((name, index) => byName.get(nameKey(name)) ?? add(gift.id, name, index));
    if (found.length > 1 && found.every((person) => person.id === null && !person.household)) {
      found.forEach((person, position) => Object.assign(person, { household: `h-${gift.id}`, position }));
    }
    if (email && found.length === 1) byEmail.set(email, found[0]);
    return [...new Set(found.map((person) => person.key))];
  };

  // Oldest first, so a key made from a gift's id doesn't change with the next gift.
  const onRegibee = [...given, ...received].sort((a, b) => a.gift.createdAt.localeCompare(b.gift.createdAt));
  const gifts: HistoryGift[] = [...noted.gifts, ...onRegibee.map((entry) => ({ ...entry.gift, people: peopleFor(entry) }))];
  return { people, gifts: gifts.filter((gift) => gift.people.length > 0), followed: follows.map(followedChoice) };
});

function profileOf(follow: Followed): Pick<HistoryPerson, "publicId" | "path" | "photoUrl"> {
  return { publicId: follow.public_id, path: profilePath(follow), photoUrl: profilePhotoUrl(follow) };
}

function historyPerson(row: PersonRow | null, follow: Followed | undefined): HistoryPerson {
  return {
    key: row?.id ?? "",
    id: row?.id ?? null,
    name: row?.name ?? "",
    household: row?.household_id ?? null,
    position: row?.household_position ?? null,
    ...(follow ? profileOf(follow) : { publicId: null, path: null, photoUrl: null }),
    alsoNames: row?.also_names ?? [],
    isPartner: row?.is_partner ?? false,
  };
}

function followedChoice(person: Followed): FollowedChoice {
  return { publicId: person.public_id, name: displayName(person), path: profilePath(person), photoUrl: profilePhotoUrl(person) };
}
