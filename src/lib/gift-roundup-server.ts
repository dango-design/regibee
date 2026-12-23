// Server-only: the round-ups an account can fill in (src/lib/gift-roundup.ts),
// and what it already answered (gift_history_roundups). Like the gift history,
// it's only for that account: call these with an id you got from auth.

import type { DashboardGiftRoundup } from "@/lib/dashboard-page-types";
import type { GiftHistory } from "@/lib/gift-history";
import { eventOccasion, loadGiftHistory, type HistoryViewer } from "@/lib/gift-history-server";
import {
  answeredRows,
  christmasRoundup,
  EVENT_ROUNDUP_DAYS,
  eventRoundup,
  eventRoundupIsOpen,
  giftsToThank,
  homeAsksAboutChristmas,
  keepsChristmas,
  openChristmas,
  readRoundupKey,
  roundupLine,
  roundupQuestion,
  roundupRows,
  type Roundup,
  type RoundupEvent,
  type RoundupGuest,
} from "@/lib/gift-roundup";
import { displayName } from "@/lib/profile-link";
import { supabaseAdmin } from "@/lib/supabase-admin";

interface RoundupAnswers {
  nothing: string[];
  /** Gifts on Regibee the account thanked someone for in person, by id. */
  thanked: string[];
  /** Home doesn't ask about it any more. */
  hidden: boolean;
  done: boolean;
}

const NO_ANSWERS: RoundupAnswers = { nothing: [], thanked: [], hidden: false, done: false };

async function readAnswers(ownerId: string): Promise<Map<string, RoundupAnswers>> {
  const { data, error } = await supabaseAdmin
    .from("gift_history_roundups")
    .select("occasion_key, nothing, thanked, hidden_at, done_at")
    .eq("owner_id", ownerId);
  if (error) {
    console.error("[gift-roundup] Failed to read the answers:", error);
    return new Map();
  }
  return new Map(
    (data ?? []).map((row) => [
      row.occasion_key as string,
      { nothing: row.nothing as string[], thanked: row.thanked as string[], hidden: row.hidden_at !== null, done: row.done_at !== null },
    ]),
  );
}

type EventRow = { id: string; title: string; event_type: string | null; event_date: string | null; owner_id: string };

/**
 * The events this account hosts that link a list of its own, so their guests
 * may have brought it gifts. With `ids`, only those. A shower a friend hosts
 * isn't here: its guest list is the friend's. A Christmas party isn't either,
 * since Christmas has its own round-up.
 */
async function ownEvents(viewerId: string, since: string, before: string, ids?: string[]): Promise<RoundupEvent[]> {
  const { data: hosted, error: hostedError } = await supabaseAdmin.from("event_hosts").select("event_id").eq("user_id", viewerId);
  if (hostedError) throw hostedError;
  const hostedIds = (hosted ?? []).map((row) => row.event_id as string);
  let query = supabaseAdmin
    .from("events")
    .select("id, title, event_type, event_date, owner_id")
    .is("cancelled_at", null)
    .gte("event_date", since)
    .lt("event_date", before)
    .order("event_date", { ascending: false });
  if (ids) query = query.in("id", ids);
  query = hostedIds.length > 0 ? query.or(`owner_id.eq.${viewerId},id.in.(${hostedIds.join(",")})`) : query.eq("owner_id", viewerId);
  const { data, error } = await query;
  if (error) throw error;
  const events = (data ?? []) as EventRow[];
  if (events.length === 0) return [];

  // Two reads, not a join, so a later table that links the same two can't
  // make it ambiguous (PGRST201).
  const { data: links, error: linksError } = await supabaseAdmin
    .from("event_registries")
    .select("event_id, registry_id")
    .in("event_id", events.map((event) => event.id));
  if (linksError) throw linksError;
  const listIds = [...new Set((links ?? []).map((link) => link.registry_id as string))];
  if (listIds.length === 0) return [];
  const { data: own, error: ownError } = await supabaseAdmin.from("registries").select("id").eq("owner_id", viewerId).in("id", listIds);
  if (ownError) throw ownError;
  const ownIds = new Set((own ?? []).map((list) => list.id as string));
  const withOwnList = new Set((links ?? []).filter((link) => ownIds.has(link.registry_id as string)).map((link) => link.event_id as string));
  return events
    .filter((event) => withOwnList.has(event.id))
    .map((event) => ({ id: event.id, title: event.title, occasion: eventOccasion(event.event_type), date: event.event_date! }))
    .filter((event) => event.occasion !== "Christmas");
}

/** The guests who said yes, for an event's rows. Children and guests with no name are left out. */
async function guestsWhoCame(eventId: string, viewerId: string, history: GiftHistory): Promise<RoundupGuest[]> {
  const { data, error } = await supabaseAdmin
    .from("event_guests")
    .select("id, name, household_id, is_kid, unnamed, profile_id")
    .eq("event_id", eventId)
    .eq("rsvp_status", "yes")
    .order("created_at");
  if (error) throw error;
  const rows = (data ?? []).filter((guest) => !guest.is_kid && !guest.unnamed && (guest.name as string | null)?.trim());
  // A guest's account shows only as someone the viewer follows.
  const accounts = [...new Set(rows.flatMap((guest) => (guest.profile_id as string | null) ?? []))].filter((id) => id !== viewerId);
  const { data: profiles, error: profilesError } =
    accounts.length > 0 ? await supabaseAdmin.from("profiles").select("id, public_id").in("id", accounts) : { data: [], error: null };
  if (profilesError) throw profilesError;
  const publicIds = new Map((profiles ?? []).map((profile) => [profile.id as string, profile.public_id as string]));
  const partner = history.people.find((person) => person.isPartner);
  return rows.flatMap((guest): RoundupGuest[] => {
    if (guest.profile_id === viewerId) return [];
    const publicId = publicIds.get(guest.profile_id as string);
    const followed = publicId ? history.followed.find((person) => person.publicId === publicId) : undefined;
    if (followed && partner?.publicId === followed.publicId) return [];
    return [
      {
        name: followed?.name ?? displayName({ full_name: guest.name as string }),
        ...(followed ? { publicId: followed.publicId, photoUrl: followed.photoUrl } : {}),
        household: (guest.household_id as string | null) ?? (guest.id as string),
      },
    ];
  });
}

/** Everything a round-up's page shows. */
export interface RoundupPageData {
  roundup: Roundup;
  history: GiftHistory;
  guests: RoundupGuest[];
  nothing: string[];
  thanked: string[];
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * One round-up's page, or null for one this account can't have. It stays open
 * after Home stops asking, so a link to it still works.
 */
export async function loadRoundup(viewer: HistoryViewer, key: string, today: string): Promise<RoundupPageData | null> {
  const named = readRoundupKey(key);
  if (!named) return null;
  let roundup: Roundup;
  if ("christmas" in named) {
    if (named.christmas > Number(today.slice(0, 4))) return null;
    roundup = christmasRoundup(named.christmas);
  } else {
    const [event] = await ownEvents(viewer.id, "2000-01-01", today, [named.eventId]);
    if (!event) return null;
    roundup = eventRoundup(event);
  }
  const [history, answers] = await Promise.all([loadGiftHistory(viewer.id, viewer.email), readAnswers(viewer.id)]);
  const guests = roundup.eventId ? await guestsWhoCame(roundup.eventId, viewer.id, history) : [];
  const { nothing, thanked } = answers.get(roundup.key) ?? NO_ANSWERS;
  return { roundup, history, guests, nothing, thanked };
}

/** A round-up the Gifts view offers. */
export interface OpenRoundup {
  key: string;
  question: string;
  line: string;
  /** It's filled in, and some gifts have no thanks yet. It opens on those. */
  thanks: boolean;
}

/**
 * The round-ups to offer on the Gifts view: this Christmas, and parties of the
 * last three weeks. One marked done shows only while there's thanks to say.
 */
export async function openRoundups(viewer: HistoryViewer, history: GiftHistory, today: string): Promise<OpenRoundup[]> {
  try {
    const [events, answers] = await Promise.all([ownEvents(viewer.id, addDays(today, -EVENT_ROUNDUP_DAYS), today), readAnswers(viewer.id)]);
    const christmas = openChristmas(today);
    const open = [...events.map(eventRoundup), ...(christmas ? [christmasRoundup(christmas)] : [])];
    const offers = await Promise.all(
      open.map(async (roundup): Promise<OpenRoundup | null> => {
        const said = answers.get(roundup.key) ?? NO_ANSWERS;
        if (said.done) {
          const left = giftsToThank(history.gifts, roundup, said.thanked).length;
          return left > 0 ? { key: roundup.key, question: "Say thanks", line: `${left} left for ${roundup.title}.`, thanks: true } : null;
        }
        const { question, line } = await describe(viewer, roundup, history, said);
        return { key: roundup.key, question, line, thanks: false };
      }),
    );
    return offers.flatMap((offer) => offer ?? []);
  } catch (error) {
    console.error("[gift-roundup] Failed to find round-ups:", error);
    return [];
  }
}

async function describe(viewer: HistoryViewer, roundup: Roundup, history: GiftHistory, answers: RoundupAnswers) {
  const guests = roundup.eventId ? await guestsWhoCame(roundup.eventId, viewer.id, history) : [];
  const rows = roundupRows({ history, roundup, way: "in", guests, nothing: answers.nothing });
  return {
    rows,
    question: roundupQuestion(roundup, history.people.some((person) => person.isPartner)),
    line: roundupLine(rows),
  };
}

/** How many people's faces Home's card shows. */
const FACES = 4;

/**
 * The round-up Home asks about, or null: the newest party's, then Christmas's.
 * Christmas is only for someone who keeps it, going by their gifts. "Not now"
 * and Done stop it. It reads the whole gift history, so it does that only when
 * there's something to ask.
 */
export async function homeRoundup(viewer: HistoryViewer, today: string): Promise<DashboardGiftRoundup | null> {
  const christmas = homeAsksAboutChristmas(today) ? openChristmas(today) : null;
  const [events, answers] = await Promise.all([
    ownEvents(viewer.id, addDays(today, -EVENT_ROUNDUP_DAYS), today),
    readAnswers(viewer.id),
  ]);
  const candidates = [
    ...events.filter((event) => eventRoundupIsOpen(event.date, today)).map(eventRoundup),
    ...(christmas ? [christmasRoundup(christmas)] : []),
  ].filter((roundup) => !answers.get(roundup.key)?.hidden && !answers.get(roundup.key)?.done);
  if (candidates.length === 0) return null;

  const history = await loadGiftHistory(viewer.id, viewer.email);
  for (const roundup of candidates) {
    if (!roundup.eventId && !keepsChristmas(history.gifts, roundup.year)) continue;
    const { rows, question, line } = await describe(viewer, roundup, history, answers.get(roundup.key) ?? NO_ANSWERS);
    // Everyone's gift is already here, or there's nobody to ask about.
    if (rows.length === answeredRows(rows)) continue;
    const faces = [...rows].sort((a, b) => b.gifts.length - a.gifts.length);
    return {
      key: roundup.key,
      question,
      line,
      faces: faces.slice(0, FACES).map((row) =>
        row.people.slice(0, 2).map((person) => ({ name: person.name, photoUrl: person.photoUrl ?? null, linked: Boolean(person.publicId) })),
      ),
      more: Math.max(0, rows.length - FACES),
    };
  }
  return null;
}
