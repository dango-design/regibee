// The support team's view of any account, list and event, at /support. It
// lets the team see what someone sees when they ask for help, without being
// invited to their list or event. See "Support view" in CLAUDE.md and
// supabase/migrations/20261123064207_support_view.sql.
//
// Server-only. Everything here reads with the service-role client, so each
// support page calls requireSupport before anything else, and every load
// checks again. Never export these from a "use server" file.

import { cache } from "react";
import { notFound } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { emailFilter, sameEmail } from "@/lib/email-address";
import { getViewer } from "@/lib/viewer";
import { DAILY_EMAILS } from "@/lib/account-levels";
import { listEventsForUser, listInvitedEventsForUser } from "@/lib/events-server";
import { listGroupsForOwner, listRegistryGroupIds } from "@/lib/groups-server";
import { groupGiftViewFor, loadGroupGift, type LoadedGroupGift } from "@/lib/group-gifts-server";
import type { GroupGiftStatus, GroupGiftView, GroupGiftViewer } from "@/lib/group-gifts";
import { GIFT_IDEA_COLUMNS, toGiftIdea, type GiftIdea, type GiftIdeaRow } from "@/lib/gift-ideas";
import { loadItemsForLists } from "@/lib/list-items";
import { profilePath } from "@/lib/profile-link";
import { containsPattern, parseSupportSearch } from "@/lib/support-search";
import type { PersonalEventType, RegistryType } from "@/lib/types";
import type { EventType, RsvpStatus } from "@/lib/events";

/** Whether this account is on the support team: its confirmed email is in support_emails. */
export const isSupportAccount = cache(async (userId: string): Promise<boolean> => {
  const { data, error } = await supabaseAdmin.rpc("is_support", { p_user: userId });
  if (error) {
    // Before the migration runs, the function doesn't exist, and nobody is
    // on the team. Anything else is worth knowing about.
    if (error.code !== "PGRST202" && error.code !== "42883") {
      console.error("[support] Failed to check the support team:", error.message);
    }
    return false;
  }
  return data === true;
});

/** The signed-in account, when it's on the support team. */
export const getSupportViewer = cache(async () => {
  const viewer = await getViewer();
  if (!viewer) return null;
  return (await isSupportAccount(viewer.id)) ? viewer : null;
});

/**
 * The support account looking at the page. Everyone else, signed out
 * included, gets the not-found page, so the section doesn't show it exists.
 */
export async function requireSupport() {
  const viewer = await getSupportViewer();
  if (!viewer) notFound();
  return viewer;
}

export type SupportViewKind = "account" | "list" | "hidden_gifts" | "event";

/**
 * Records that someone on the support team opened an account, a list or an
 * event. If
 * the record can't be saved, this throws, so the page shows an error instead
 * of the data.
 */
export async function recordSupportView(opts: {
  supportUserId: string;
  what: SupportViewKind;
  accountId: string;
  registryId?: string | null;
  eventId?: string | null;
}) {
  const { error } = await supabaseAdmin.from("support_views").insert({
    support_user_id: opts.supportUserId,
    what: opts.what,
    account_id: opts.accountId,
    registry_id: opts.registryId ?? null,
    // Only set for an event, so list and account rows still save before
    // 20261201082711_support_views_events.sql has run.
    ...(opts.eventId ? { event_id: opts.eventId } : {}),
  });
  if (error) throw new Error(`Couldn't record the support view: ${error.message}`);
}

// ── Search ──────────────────────────────────────────────────────────────

export interface SupportAccountResult {
  id: string;
  email: string | null;
  name: string | null;
  confirmed: boolean;
  createdAt: string;
}

export interface SupportListResult {
  id: string;
  title: string;
  slug: string;
  ownerId: string;
  ownerName: string | null;
  isPrivate: boolean;
  isPublic: boolean;
  createdAt: string;
}

export interface SupportEventResult {
  id: string;
  title: string;
  eventType: EventType;
  eventDate: string | null;
  ownerId: string;
  ownerName: string | null;
  cancelled: boolean;
  createdAt: string;
}

export interface SupportSearchResults {
  accounts: SupportAccountResult[];
  lists: SupportListResult[];
  events: SupportEventResult[];
}

/** At most this many lists, and this many events, owned by the accounts a search found. */
const MAX_OWNED_RESULTS = 50;

type AccountRow = { id: string; email: string | null; full_name: string | null; email_confirmed_at: string | null; created_at: string };
type ListRow = {
  id: string;
  title: string;
  slug: string;
  owner_id: string;
  owner_name: string | null;
  is_private: boolean | null;
  is_public: boolean;
  created_at: string;
};

function toAccountResult(row: AccountRow): SupportAccountResult {
  return {
    id: row.id,
    email: row.email,
    name: row.full_name,
    confirmed: Boolean(row.email_confirmed_at),
    createdAt: row.created_at,
  };
}

function toListResult(row: ListRow): SupportListResult {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    ownerId: row.owner_id,
    ownerName: row.owner_name,
    isPrivate: Boolean(row.is_private),
    isPublic: row.is_public,
    createdAt: row.created_at,
  };
}

/**
 * Accounts, lists and events matching what was typed: part of an email, a
 * name, a list's title or an event's title, or a pasted /r/ or /u/ link.
 * Each account found brings the lists and events it owns, so searching for
 * a person finds "Baby Nguyen" and their shower too. Null when the account
 * isn't on the support team.
 */
export async function searchForSupport(query: string): Promise<SupportSearchResults | null> {
  if (!(await getSupportViewer())) return null;
  const search = parseSupportSearch(query);
  if (!search) return { accounts: [], lists: [], events: [] };

  if (search.kind === "list") {
    const { data, error } = await supabaseAdmin.rpc("support_find_lists", { p_query: search.slug });
    if (error) throw error;
    return { accounts: [], lists: ((data ?? []) as ListRow[]).map(toListResult), events: [] };
  }

  if (search.kind === "profile") {
    const { data: profile } = await supabaseAdmin.from("profiles").select("id").eq("public_id", search.publicId).maybeSingle();
    if (!profile) return { accounts: [], lists: [], events: [] };
    const account = await loadAccountSummary(profile.id as string);
    if (!account) return { accounts: [], lists: [], events: [] };
    const owned = await ownedByAccounts([account]);
    return { accounts: [account], ...owned };
  }

  const [accounts, lists, events] = await Promise.all([
    supabaseAdmin.rpc("support_find_accounts", { p_query: search.text }),
    supabaseAdmin.rpc("support_find_lists", { p_query: search.text }),
    supabaseAdmin
      .from("events")
      .select(EVENT_RESULT_COLUMNS)
      .ilike("title", containsPattern(search.text))
      .order("created_at", { ascending: false })
      .limit(25),
  ]);
  if (accounts.error) throw accounts.error;
  if (lists.error) throw lists.error;
  if (events.error) throw events.error;
  const foundAccounts = ((accounts.data ?? []) as AccountRow[]).map(toAccountResult);
  const owned = await ownedByAccounts(foundAccounts);
  const eventsByTitle = await withOwnerNames((events.data ?? []) as EventRow[], foundAccounts);
  return {
    accounts: foundAccounts,
    lists: mergeNewestFirst(((lists.data ?? []) as ListRow[]).map(toListResult), owned.lists),
    events: mergeNewestFirst(eventsByTitle, owned.events),
  };
}

const EVENT_RESULT_COLUMNS = "id, title, event_type, event_date, owner_id, cancelled_at, created_at";
type EventRow = {
  id: string;
  title: string;
  event_type: EventType;
  event_date: string | null;
  owner_id: string;
  cancelled_at: string | null;
  created_at: string;
};

/** The lists and events the accounts own, with the owner's name on each. */
async function ownedByAccounts(
  accounts: SupportAccountResult[],
): Promise<{ lists: SupportListResult[]; events: SupportEventResult[] }> {
  if (accounts.length === 0) return { lists: [], events: [] };
  const ids = accounts.map((a) => a.id);
  const names = new Map(accounts.map((a) => [a.id, a.name]));
  const [lists, events] = await Promise.all([
    supabaseAdmin
      .from("registries")
      .select("id, title, slug, owner_id, is_private, is_public, created_at")
      .in("owner_id", ids)
      .order("created_at", { ascending: false })
      .limit(MAX_OWNED_RESULTS),
    supabaseAdmin
      .from("events")
      .select(EVENT_RESULT_COLUMNS)
      .in("owner_id", ids)
      .order("created_at", { ascending: false })
      .limit(MAX_OWNED_RESULTS),
  ]);
  if (lists.error) throw lists.error;
  if (events.error) throw events.error;
  return {
    lists: ((lists.data ?? []) as Omit<ListRow, "owner_name">[]).map((row) =>
      toListResult({ ...row, owner_name: names.get(row.owner_id) ?? null }),
    ),
    events: ((events.data ?? []) as EventRow[]).map((row) => toEventResult(row, names.get(row.owner_id) ?? null)),
  };
}

/** Events with their owners' names, looking up the ones not already known. */
async function withOwnerNames(rows: EventRow[], known: SupportAccountResult[]): Promise<SupportEventResult[]> {
  const names = new Map<string, string | null>(known.map((a) => [a.id, a.name]));
  const missing = [...new Set(rows.map((r) => r.owner_id))].filter((id) => !names.has(id));
  if (missing.length > 0) {
    const { data } = await supabaseAdmin.from("profiles").select("id, full_name").in("id", missing);
    for (const p of data ?? []) names.set(p.id as string, (p.full_name as string | null) ?? null);
  }
  return rows.map((row) => toEventResult(row, names.get(row.owner_id) ?? null));
}

function toEventResult(row: EventRow, ownerName: string | null): SupportEventResult {
  return {
    id: row.id,
    title: row.title,
    eventType: row.event_type,
    eventDate: row.event_date,
    ownerId: row.owner_id,
    ownerName,
    cancelled: Boolean(row.cancelled_at),
    createdAt: row.created_at,
  };
}

/** Both lists together, each row once, newest first. */
function mergeNewestFirst<T extends { id: string; createdAt: string }>(a: T[], b: T[]): T[] {
  const byId = new Map<string, T>();
  for (const row of [...a, ...b]) if (!byId.has(row.id)) byId.set(row.id, row);
  return [...byId.values()].sort((x, y) => y.createdAt.localeCompare(x.createdAt));
}

async function loadAccountSummary(userId: string): Promise<SupportAccountResult | null> {
  const [{ data: auth }, { data: profile }] = await Promise.all([
    supabaseAdmin.auth.admin.getUserById(userId),
    supabaseAdmin.from("profiles").select("full_name").eq("id", userId).maybeSingle(),
  ]);
  const user = auth?.user;
  if (!user || user.is_anonymous) return null;
  return {
    id: user.id,
    email: user.email ?? null,
    name: (profile?.full_name as string | null) ?? null,
    confirmed: Boolean(user.email_confirmed_at),
    createdAt: user.created_at,
  };
}

// ── An account ──────────────────────────────────────────────────────────

export interface SupportList {
  id: string;
  title: string;
  slug: string;
  isPrivate: boolean;
  isPublic: boolean;
  registryType: RegistryType;
  eventType: PersonalEventType | null;
  eventDate: string | null;
  createdAt: string;
  itemCount: number;
}

export interface SupportEvent {
  id: string;
  title: string;
  eventType: EventType;
  eventDate: string | null;
  guestCount: number;
  /** True when the account owns it, false when it co-hosts. */
  owns: boolean;
  cancelled: boolean;
}

/** An event the account is a guest of. */
export interface SupportInvitation {
  id: string;
  title: string;
  eventType: EventType;
  eventDate: string | null;
  hostedBy: string | null;
  rsvp: RsvpStatus;
  cancelled: boolean;
}

export interface SupportAccount {
  id: string;
  email: string | null;
  name: string | null;
  /** The account's profile page (/u/…), when it has one. */
  profilePath: string | null;
  confirmed: boolean;
  createdAt: string;
  lastSignInAt: string | null;
  /** How they sign in: "email", "google" and so on. */
  signInMethods: string[];
  level: "basic" | "star";
  emailsToday: { sent: number; limit: number };
  ownedLists: SupportList[];
  managedLists: SupportList[];
  events: SupportEvent[];
  invitations: SupportInvitation[];
  /** The groups the account made, for adding people to events and sharing lists. */
  groups: { id: string; name: string; memberCount: number }[];
  /** Group gifts the account started. */
  organizedGroupGifts: SupportGroupGift[];
  /** Group gifts the account chipped in on, signed in or with its email. */
  pledgedGroupGifts: SupportGroupGift[];
  giftIdeas: GiftIdea[];
}

/** One group gift, as a row on the support pages. */
export interface SupportGroupGift {
  id: string;
  itemTitle: string;
  /** Whose list it's on, like "Dorothy". */
  recipientName: string;
  organizerName: string;
  status: GroupGiftStatus;
  pledgeCount: number;
  pledged: number;
  goal: number | null;
}

/** At most this many group gifts in each section of the account page. */
const MAX_GROUP_GIFTS = 100;

function toSupportGroupGift(loaded: LoadedGroupGift): SupportGroupGift {
  const { view } = groupGiftViewFor(loaded, { viewerId: loaded.gift.organizer_id, pledgeToken: null, prefill: null });
  return {
    id: loaded.gift.id,
    itemTitle: view.item.title,
    recipientName: view.recipientName,
    organizerName: view.organizerName,
    status: view.status,
    pledgeCount: view.pledges.length,
    pledged: view.pledged,
    goal: view.goalAmount,
  };
}

/** Loads group gifts in full by their tokens, leaving out any whose list is gone. */
async function groupGiftsByToken(tokens: string[]): Promise<SupportGroupGift[]> {
  const loaded = await Promise.all([...new Set(tokens)].slice(0, MAX_GROUP_GIFTS).map((token) => loadGroupGift(token)));
  return loaded.filter((gift): gift is LoadedGroupGift => gift !== null).map(toSupportGroupGift);
}

/** The group gifts an account started, and the ones it chipped in on. */
async function groupGiftsForAccount(userId: string, email: string | null) {
  const [{ data: organized }, { data: byAccount }, { data: byEmail }] = await Promise.all([
    supabaseAdmin
      .from("group_gifts")
      .select("token")
      .eq("organizer_id", userId)
      .order("created_at", { ascending: false })
      .limit(MAX_GROUP_GIFTS),
    supabaseAdmin.from("group_gift_pledges").select("group_gifts!inner(token)").eq("user_id", userId).limit(MAX_GROUP_GIFTS),
    // A pledge made while signed out carries only the email typed in.
    email
      ? supabaseAdmin
          .from("group_gift_pledges")
          .select("email, group_gifts!inner(token)")
          .is("user_id", null)
          .filter("email", ...emailFilter(email, "as typed"))
          .limit(MAX_GROUP_GIFTS)
      : Promise.resolve({ data: [] as unknown[] }),
  ]);
  type PledgeRow = { email?: string | null; group_gifts: { token: string } | { token: string }[] | null };
  // The filter can match a little more than the email (emailFilter).
  const pledgedByEmail = ((byEmail ?? []) as PledgeRow[]).filter((row) => sameEmail(row.email, email));
  const pledgedTokens = ([...(byAccount ?? []), ...pledgedByEmail] as PledgeRow[]).flatMap((row) =>
    row.group_gifts ? (Array.isArray(row.group_gifts) ? row.group_gifts : [row.group_gifts]).map((g) => g.token) : [],
  );
  const [organizedGroupGifts, pledgedGroupGifts] = await Promise.all([
    groupGiftsByToken((organized ?? []).map((row) => row.token as string)),
    groupGiftsByToken(pledgedTokens),
  ]);
  return { organizedGroupGifts, pledgedGroupGifts };
}

/**
 * A group gift's page as its organizer sees it, with every pledge, for the
 * support team (/support/group-gifts/[id]). Null for anyone not on the
 * support team, or when the group gift or its list is gone.
 */
export async function loadGroupGiftForSupport(
  groupGiftId: string,
): Promise<{ view: GroupGiftView; viewer: GroupGiftViewer; loaded: LoadedGroupGift } | null> {
  if (!(await getSupportViewer())) return null;
  if (!/^[0-9a-f-]{36}$/i.test(groupGiftId)) return null;
  const { data } = await supabaseAdmin.from("group_gifts").select("token").eq("id", groupGiftId).maybeSingle();
  if (!data) return null;
  const loaded = await loadGroupGift(data.token);
  if (!loaded) return null;
  const { view, viewer } = groupGiftViewFor(loaded, { viewerId: loaded.gift.organizer_id, pledgeToken: null, prefill: null });
  return { view, viewer, loaded };
}

const LIST_COLUMNS = "id, title, slug, is_private, is_public, registry_type, event_type, event_date, created_at";

async function loadLists(rows: any[]): Promise<SupportList[]> {
  if (rows.length === 0) return [];
  // Every item on each list, placed ones included (src/lib/list-items.ts).
  const items = await loadItemsForLists(
    rows.map((r) => r.id as string),
    "id, registry_id, category_id, sort_order, created_at",
  );
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    slug: r.slug,
    isPrivate: Boolean(r.is_private),
    isPublic: Boolean(r.is_public),
    registryType: r.registry_type ?? "baby",
    eventType: r.event_type ?? null,
    eventDate: r.event_date ?? null,
    createdAt: r.created_at,
    itemCount: items.get(r.id)?.length ?? 0,
  }));
}

/**
 * Everything the account page on /support shows about one account. Null
 * when the account doesn't exist, is a guest's anonymous session, or the
 * signed-in account isn't on the support team.
 */
export async function loadAccountForSupport(userId: string): Promise<SupportAccount | null> {
  if (!(await getSupportViewer())) return null;

  const { data: auth, error: authError } = await supabaseAdmin.auth.admin.getUserById(userId);
  const user = auth?.user;
  if (authError || !user || user.is_anonymous) return null;

  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  // Invitations to the account's email count only once it's confirmed, as on
  // their Events tab (loadEventsTab).
  const invitedAs = { id: userId, email: user.email_confirmed_at ? (user.email ?? null) : null };
  const [{ data: profile }, { data: level }, { data: sends }, { data: owned }, { data: managed }, events, invited, { data: ideas }] =
    await Promise.all([
      supabaseAdmin.from("profiles").select("full_name, public_id").eq("id", userId).maybeSingle(),
      supabaseAdmin.rpc("account_level", { p_user: userId }),
      supabaseAdmin.from("email_sends").select("emails").eq("user_id", userId).gte("sent_at", dayAgo),
      supabaseAdmin.from("registries").select(LIST_COLUMNS).eq("owner_id", userId).order("created_at", { ascending: false }),
      supabaseAdmin.from("registry_managers").select("registry_id").eq("user_id", userId).eq("role", "manager"),
      listEventsForUser(userId),
      listInvitedEventsForUser(invitedAs),
      supabaseAdmin
        .from("gift_ideas")
        .select(GIFT_IDEA_COLUMNS)
        .eq("owner_id", userId)
        .order("created_at", { ascending: false })
        .limit(500),
    ]);
  const [groups, groupGifts] = await Promise.all([
    listGroupsForOwner(userId),
    groupGiftsForAccount(userId, user.email ?? null),
  ]);

  const managedIds = (managed ?? []).map((m) => m.registry_id as string);
  const { data: managedRows } = managedIds.length
    ? await supabaseAdmin.from("registries").select(LIST_COLUMNS).in("id", managedIds).neq("owner_id", userId).order("created_at", { ascending: false })
    : { data: [] as any[] };

  const [ownedLists, managedLists] = await Promise.all([loadLists(owned ?? []), loadLists(managedRows ?? [])]);
  const accountLevel = level === "star" ? "star" : "basic";

  return {
    id: user.id,
    email: user.email ?? null,
    name: (profile?.full_name as string | null) ?? null,
    profilePath: profile?.public_id
      ? profilePath({ public_id: profile.public_id as string, full_name: (profile.full_name as string | null) ?? null })
      : null,
    confirmed: Boolean(user.email_confirmed_at),
    createdAt: user.created_at,
    lastSignInAt: user.last_sign_in_at ?? null,
    signInMethods: ((user.app_metadata?.providers as string[] | undefined) ?? [user.app_metadata?.provider]).filter(
      (p): p is string => typeof p === "string",
    ),
    level: accountLevel,
    emailsToday: {
      sent: (sends ?? []).reduce((sum, row) => sum + ((row.emails as number) || 0), 0),
      limit: DAILY_EMAILS[accountLevel],
    },
    ownedLists,
    managedLists,
    events: events.map((event) => ({
      id: event.id,
      title: event.title,
      eventType: event.event_type,
      eventDate: event.event_date ?? null,
      guestCount: event.event_guests?.length ?? 0,
      owns: event.owner_id === userId,
      cancelled: Boolean(event.cancelled_at),
    })),
    invitations: invited.map((event) => ({
      id: event.id,
      title: event.title,
      eventType: event.event_type,
      eventDate: event.event_date ?? null,
      hostedBy: event.hosted_by ?? null,
      rsvp: event.rsvp_status,
      cancelled: Boolean(event.cancelled_at),
    })),
    groups,
    ...groupGifts,
    giftIdeas: ((ideas ?? []) as GiftIdeaRow[]).map(toGiftIdea),
  };
}

// ── A list's extra facts ────────────────────────────────────────────────

export interface SupportListFacts {
  owner: { id: string; name: string | null; email: string | null };
  managers: { id: string; name: string | null; email: string | null }[];
  /** Co-manager invites that haven't been used up and haven't expired. */
  pendingInvites: { email: string | null; expiresAt: string }[];
  oldLinkCount: number;
  /** Group gifts started on the list. Its managers never see them. */
  groupGifts: SupportGroupGift[];
}

/** Each account's email address, by id. */
export async function emailsFor(ids: string[]): Promise<Map<string, string | null>> {
  const result = new Map<string, string | null>();
  await Promise.all(
    ids.map(async (id) => {
      const { data } = await supabaseAdmin.auth.admin.getUserById(id);
      result.set(id, data?.user?.email ?? null);
    }),
  );
  return result;
}

/**
 * What the list page on /support shows besides the owner's own view: who
 * owns and manages it, pending co-manager invites, and how many old links it
 * has. Null when the signed-in account isn't on the support team.
 */
export async function loadListFactsForSupport(registryId: string, ownerId: string): Promise<SupportListFacts | null> {
  if (!(await getSupportViewer())) return null;

  const [{ data: managerRows }, { data: invites }, { count: oldLinkCount }, { data: giftRows }] = await Promise.all([
    supabaseAdmin.from("registry_managers").select("user_id, role").eq("registry_id", registryId),
    supabaseAdmin
      .from("registry_invites")
      .select("email, expires_at, max_uses, use_count")
      .eq("registry_id", registryId)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false }),
    supabaseAdmin.from("registry_old_links").select("slug", { count: "exact", head: true }).eq("registry_id", registryId),
    supabaseAdmin
      .from("group_gifts")
      .select("token")
      .eq("registry_id", registryId)
      .order("created_at", { ascending: false })
      .limit(MAX_GROUP_GIFTS),
  ]);

  const managerIds = (managerRows ?? []).filter((m) => m.user_id !== ownerId).map((m) => m.user_id as string);
  const ids = [ownerId, ...managerIds];
  const [{ data: profiles }, emails] = await Promise.all([
    supabaseAdmin.from("profiles").select("id, full_name").in("id", ids),
    emailsFor(ids),
  ]);
  const names = new Map((profiles ?? []).map((p) => [p.id as string, (p.full_name as string | null) ?? null]));
  const person = (id: string) => ({ id, name: names.get(id) ?? null, email: emails.get(id) ?? null });

  return {
    owner: person(ownerId),
    managers: managerIds.map(person),
    pendingInvites: (invites ?? [])
      .filter((i) => i.max_uses == null || (i.use_count as number) < (i.max_uses as number))
      .map((i) => ({ email: (i.email as string | null) ?? null, expiresAt: i.expires_at as string })),
    oldLinkCount: oldLinkCount ?? 0,
    groupGifts: await groupGiftsByToken((giftRows ?? []).map((row) => row.token as string)),
  };
}

// ── An event's extra facts ──────────────────────────────────────────────

export interface SupportPerson {
  id: string;
  name: string | null;
  email: string | null;
}

/**
 * Who owns an event, for the event page on /support. The page below shows
 * the co-hosts, as the owner sees them. Null when the signed-in account
 * isn't on the support team.
 */
export async function loadEventFactsForSupport(ownerId: string): Promise<SupportPerson | null> {
  if (!(await getSupportViewer())) return null;
  const [{ data: profile }, emails] = await Promise.all([
    supabaseAdmin.from("profiles").select("full_name").eq("id", ownerId).maybeSingle(),
    emailsFor([ownerId]),
  ]);
  return { id: ownerId, name: (profile?.full_name as string | null) ?? null, email: emails.get(ownerId) ?? null };
}
