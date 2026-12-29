import { suspendedAmong, withoutSuspended } from "@/lib/suspensions-server";
import { findEventBySlug } from "@/lib/event-links";
import { findListBySlug } from "@/lib/list-links";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { emailFilter, exactEmailFirst } from "@/lib/email-address";
import { splitEventFamilies } from "@/lib/household-split-server";
import { bandIcon, eventBandLook, eventDesign, type EventBandLook } from "@/lib/event-design";
import { LIST_LOOK_COLUMNS, listLook, type ListLook, type PickableList } from "@/lib/list-look";
import {
  eventCanHide,
  giftStatusHiddenFrom,
  reservationsHiddenFrom,
  revealedItemGifts,
  type CardGift,
  type CardReveals,
  type HoldableList,
} from "@/lib/gifts";
import { isRegistry } from "@/lib/occasions";
import { itemsHiddenFromOwner, listsForItems, loadItemsForLists } from "@/lib/list-items";
import { loadStoreCounts } from "@/lib/store-purchases-server";
import { givenOnElfster } from "@/lib/elfster-sync-server";
import { listPreview, type PreviewItem } from "@/lib/event-list-preview";
import { displayName, profilePath } from "@/lib/profile-link";
import { profilePhotoUrl } from "@/lib/profile-photos";
import { revealedThroughAcrossLists, revealMomentFor } from "@/lib/reveal";
import {
  hostedByPeople,
  linkKey,
  linkTargets,
  linkedProfiles,
  readShownHosts,
  type HostedByPerson,
  type LinkablePerson,
  type LinkedFollow,
} from "@/lib/shown-hosts";
import { giveGuestsTheirLinkedLists } from "@/lib/guest-linked-lists";
import {
  exchangeKind,
  type EventDetails,
  type EventGuest,
  type ExchangeGiftee,
  type GiftExchange,
  type GuestWishList,
  type LinkedRegistry,
} from "@/lib/events";
import type { SignupClaim, SignupItem, SignupSheet, SignupSheetWithRows } from "@/lib/signups";
import { dateIn, invitationUpdates, type EventMessage, type InvitationUpdate } from "@/lib/event-updates";
import type { EventGuestContext } from "@/lib/event-guest-cookie";
import { seesGuestAddress, type AddressAudience } from "@/lib/exchange-addresses";
import {
  canEditEvent,
  canManageGuests,
  changeableGuestIds,
  readCoHostRole,
  weakerRoles,
  type CoHostRole,
  type EventHostRole,
} from "@/lib/event-host-roles";

// Reads for the event pages. The event tables have no access rules for the
// API roles (see 015_events.sql), so everything goes through the service-role
// client. Every read here is filtered by an id or slug the caller has already
// checked, or by the signed-in user's own id.

/** Registries the user owns or helps manage, for the event form's registry list. */
export async function getManageableRegistries(userId: string): Promise<PickableList[]> {
  const { data: managed } = await supabaseAdmin
    .from("registry_managers")
    .select("registry_id")
    .eq("user_id", userId);
  const ids = (managed || []).map((m) => m.registry_id as string);

  // Private lists can't be added to an event.
  const query = supabaseAdmin
    .from("registries")
    .select(`id, title, ${LIST_LOOK_COLUMNS}`)
    .eq("is_private", false)
    .order("created_at", { ascending: false });
  const { data } = ids.length > 0
    ? await query.or(`owner_id.eq.${userId},id.in.(${ids.join(",")})`)
    : await query.eq("owner_id", userId);
  return ((data || []) as Array<{ id: string; title: string } & HoldableList & Parameters<typeof listLook>[0]>).map((row) => ({
    id: row.id,
    title: row.title,
    look: listLook(row),
    eventCanHide: eventCanHide(row),
    isRegistry: isRegistry(row.registry_type, row.event_type),
  }));
}

/** Whether the user owns the registry or is one of its managers. */
export async function canManageRegistry(userId: string, registryId: string): Promise<boolean> {
  const [{ data: manager }, { data: registry }] = await Promise.all([
    supabaseAdmin
      .from("registry_managers")
      .select("id")
      .eq("registry_id", registryId)
      .eq("user_id", userId)
      .maybeSingle(),
    supabaseAdmin.from("registries").select("owner_id").eq("id", registryId).maybeSingle(),
  ]);
  return Boolean(manager) || registry?.owner_id === userId;
}

/** The user's role as a co-host of the event, or null. The owner isn't on the list. */
async function coHostRole(eventId: string, userId: string): Promise<CoHostRole | null> {
  const { data } = await supabaseAdmin
    .from("event_hosts")
    .select("role")
    .eq("event_id", eventId)
    .eq("user_id", userId)
    .maybeSingle();
  return data ? readCoHostRole(data.role) : null;
}

/**
 * The event, if the user hosts it: its owner or a co-host, with their role
 * (src/lib/event-host-roles.ts). Null otherwise, and for events that don't
 * exist. Managing a registry the event links to doesn't count: linking a list
 * shows it to guests and gives nobody rights over anything.
 *
 * A co-host who can only view gets the event too, so check `canEdit` before
 * changing anything, or the role, for what co-hosts who manage guests may do.
 */
export async function getEventForManager(
  eventId: string,
  userId: string,
): Promise<{ event: EventDetails; isOwner: boolean; role: EventHostRole; canEdit: boolean } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(eventId)) return null;
  const { data: event } = await supabaseAdmin.from("events").select("*").eq("id", eventId).maybeSingle();
  if (!event) return null;
  if (event.owner_id === userId) return { event: event as EventDetails, isOwner: true, role: "owner", canEdit: true };
  const role = await coHostRole(eventId, userId);
  if (!role) return null;
  return { event: event as EventDetails, isOwner: false, role, canEdit: canEditEvent(role) };
}

/** The event, only if the user can change it: its owner or a co-host who can edit. */
export async function getEventForEditor(
  eventId: string,
  userId: string,
): Promise<{ event: EventDetails; isOwner: boolean; role: EventHostRole } | null> {
  const found = await getEventForManager(eventId, userId);
  return found?.canEdit ? found : null;
}

/** The event, only if the user can manage all of its guests: its owner, or a co-host who can manage guests or edit. */
export async function getEventForGuestManager(
  eventId: string,
  userId: string,
): Promise<{ event: EventDetails; isOwner: boolean; role: EventHostRole } | null> {
  const found = await getEventForManager(eventId, userId);
  return found && canManageGuests(found.role) ? found : null;
}

/**
 * The guests a host can change (changeableGuestIds in
 * src/lib/event-host-roles.ts), as a test for one guest's id. Someone who can
 * manage guests can change them all, so nothing is read for them. Requests to
 * join count as guests here, so a family with one waiting isn't a co-host's
 * own.
 */
export async function guestsHostCanChange(
  eventId: string,
  role: EventHostRole,
  userId: string,
): Promise<(guestId: string) => boolean> {
  if (canManageGuests(role)) return () => true;
  const { data } = await supabaseAdmin.from("event_guests").select("id, household_id, invited_by").eq("event_id", eventId);
  const ids = changeableGuestIds(
    role,
    userId,
    (data || []) as { id: string; household_id: string | null; invited_by: string | null }[],
  );
  return (guestId) => ids.has(guestId);
}

/** The event's owner first, then its co-hosts of either role: everyone who hears about RSVPs and comments. */
export async function eventHostIds(event: Pick<EventDetails, "id" | "owner_id">): Promise<string[]> {
  const { data } = await supabaseAdmin.from("event_hosts").select("user_id").eq("event_id", event.id);
  const coHosts = (data || []).map((row) => row.user_id as string).filter((id) => id !== event.owner_id);
  return [event.owner_id, ...coHosts];
}

/**
 * The event's guests. Requests to join ('requested' and 'declined') aren't
 * guests, so they're left out unless `withRequests` asks for them: every
 * email, reminder, count and copy of the guest list skips them this way.
 */
export async function getEventGuests(eventId: string, opts: { withRequests?: boolean } = {}): Promise<EventGuest[]> {
  // Families saved the old way become a guest per person first (src/lib/household-split.ts).
  await splitEventFamilies(eventId);
  let query = supabaseAdmin.from("event_guests").select("*").eq("event_id", eventId);
  if (!opts.withRequests) query = query.not("rsvp_status", "in", "(requested,declined)");
  const { data } = await query.order("created_at");
  return (data || []) as EventGuest[];
}

/** Requests to join the event, waiting or declined, oldest first. Only for its hosts. */
export async function getEventRequests(eventId: string): Promise<EventGuest[]> {
  const { data } = await supabaseAdmin
    .from("event_guests")
    .select("*")
    .eq("event_id", eventId)
    .in("rsvp_status", ["requested", "declined"])
    .order("responded_at", { ascending: true, nullsFirst: false });
  return (data || []) as EventGuest[];
}

export type EventListEntry = EventDetails & {
  event_guests: { rsvp_status: EventGuest["rsvp_status"]; party_size: number; invited_at: string | null }[];
};

/** Events the user owns or co-hosts. */
export async function listEventsForUser(userId: string): Promise<EventListEntry[]> {
  const { data: hosted } = await supabaseAdmin.from("event_hosts").select("event_id").eq("user_id", userId);
  const ids = (hosted || []).map((h) => h.event_id as string);

  // The guests are the ones whose event_id is this event. The link is named
  // because exchange_exclusions also joins events and event_guests (twice,
  // by guest_a and guest_b), and without the name Supabase refuses the query
  // as ambiguous (PGRST201) and the Events tab comes back empty.
  const query = supabaseAdmin
    .from("events")
    .select("*, event_guests!event_guests_event_id_fkey(rsvp_status, party_size, invited_at)")
    .order("event_date", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });
  const { data, error } = ids.length > 0
    ? await query.or(`owner_id.eq.${userId},id.in.(${ids.join(",")})`)
    : await query.eq("owner_id", userId);
  if (error) console.error("[events] Failed to list events:", error);
  return (data || []) as EventListEntry[];
}

export type InvitedEventEntry = Pick<
  EventDetails,
  | "id"
  | "slug"
  | "title"
  | "event_type"
  | "event_date"
  | "start_time"
  | "end_time"
  | "time_zone"
  | "image_url"
  | "theme_color"
  | "header_pattern"
  | "title_font"
  | "design"
  | "hosted_by"
  | "cancelled_at"
  | "rsvp_by"
  | "close_at_rsvp_by"
> & {
  rsvp_status: EventGuest["rsvp_status"];
  /** The user's own guest link token. */
  guest_token: string;
};

type ViewerGuestRow = { event_id: string; rsvp_status: EventGuest["rsvp_status"]; token: string; email: string | null };

/**
 * The user's own guest row on each event, by event id. A row is the user's
 * when it's linked to their account, or when it has the email address on
 * their account and no other account (listInvitedEventsForUser says when to
 * pass the email). A Gmail address matches with its dots in other places
 * (emailFilter). A row linked to the account wins, then one with exactly its
 * address. Requests to join aren't invitations, so they're left out, and so
 * are events the user co-hosts.
 * `eventIds` narrows the search to those events.
 */
async function findViewerGuestRows(
  viewer: { id: string; email: string | null },
  eventIds?: string[],
): Promise<Map<string, ViewerGuestRow>> {
  const guestByEvent = new Map<string, ViewerGuestRow>();
  if (eventIds && eventIds.length === 0) return guestByEvent;
  const fields = "event_id, rsvp_status, token, email";
  const email = viewer.email?.trim() || null;
  let byAccountQuery = supabaseAdmin.from("event_guests").select(fields).eq("profile_id", viewer.id);
  let byEmailQuery = email ? supabaseAdmin.from("event_guests").select(fields).filter("email", ...emailFilter(email)).is("profile_id", null) : null;
  let hostedQuery = supabaseAdmin.from("event_hosts").select("event_id").eq("user_id", viewer.id);
  if (eventIds) {
    byAccountQuery = byAccountQuery.in("event_id", eventIds);
    byEmailQuery = byEmailQuery?.in("event_id", eventIds) ?? null;
    hostedQuery = hostedQuery.in("event_id", eventIds);
  }
  const [byAccount, byEmail, hosted] = await Promise.all([
    byAccountQuery,
    byEmailQuery ?? Promise.resolve({ data: [] as ViewerGuestRow[], error: null }),
    hostedQuery,
  ]);
  if (byAccount.error || byEmail.error) {
    console.error("[events] Failed to list invitations:", byAccount.error ?? byEmail.error);
  }

  const hostedIds = new Set((hosted.data || []).map((h) => h.event_id as string));
  const emailed = exactEmailFirst((byEmail.data || []) as ViewerGuestRow[], email ?? "");
  for (const row of [...((byAccount.data || []) as ViewerGuestRow[]), ...emailed]) {
    // A request to join isn't an invitation. Older app builds can't show one either.
    if (row.rsvp_status === "requested" || row.rsvp_status === "declined") continue;
    if (!hostedIds.has(row.event_id) && !guestByEvent.has(row.event_id)) guestByEvent.set(row.event_id, row);
  }
  return guestByEvent;
}

/**
 * The RSVP token on the user's own guest row on one event, or null when they
 * have none or host the event. Pass the email only once it's confirmed
 * (listInvitedEventsForUser).
 */
export async function ownGuestToken(viewer: { id: string; email: string | null }, eventId: string): Promise<string | null> {
  return (await findViewerGuestRows(viewer, [eventId])).get(eventId)?.token ?? null;
}

/**
 * Events someone else hosts where the user is on the guest list. A guest row
 * is the user's when it's linked to their account (they were invited from a
 * follow), or when it has the email address on their account and no other
 * account. Pass the email only once it's confirmed, so nobody sees
 * invitations sent to an address they haven't shown is theirs. Events the
 * user owns or co-hosts are left out: they're the user's to manage.
 */
export async function listInvitedEventsForUser(viewer: {
  id: string;
  email: string | null;
}): Promise<InvitedEventEntry[]> {
  const guestByEvent = await findViewerGuestRows(viewer);
  if (guestByEvent.size === 0) return [];

  const { data, error } = await supabaseAdmin
    .from("events")
    .select("id, owner_id, slug, title, event_type, event_date, start_time, end_time, time_zone, image_url, theme_color, header_pattern, title_font, design, hosted_by, cancelled_at, rsvp_by, close_at_rsvp_by")
    .in("id", [...guestByEvent.keys()])
    // A host on their own guest list sees the event under the ones they host.
    .neq("owner_id", viewer.id)
    .order("event_date", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });
  if (error) console.error("[events] Failed to list invited events:", error);

  type Row = Omit<InvitedEventEntry, "rsvp_status" | "guest_token"> & { owner_id: string };
  // An event whose host is suspended is hidden from its guests (see "Support
  // actions" in .claude/rules/support-view.md). The owner's id stays here.
  const shown = await withoutSuspended((data || []) as Row[], (event) => event.owner_id);
  return shown.map(({ owner_id: _ownerId, ...event }) => {
    const guest = guestByEvent.get(event.id)!;
    return { ...event, rsvp_status: guest.rsvp_status, guest_token: guest.token };
  });
}

export type HostInviteEntry = {
  /** The invitation's id. */
  id: string;
  /** /host-invite/<token> is where the viewer accepts. */
  token: string;
  eventTitle: string;
  eventDate: string | null;
  /** Who asked. */
  inviterName: string;
};

/**
 * Co-host invitations emailed to the user that they haven't accepted yet.
 * Until they accept, they aren't a co-host and the event isn't among the
 * ones they host, so without this an invitation shows nowhere but the email.
 * Pass the email only once it's confirmed, as with guest invitations. A link
 * the host shares has no email, so it's never listed. Invitations to events
 * that are cancelled or over, or that the user already hosts, are left out.
 */
export async function listHostInvitesForUser(
  viewer: { id: string; email: string | null },
  today: string,
): Promise<HostInviteEntry[]> {
  const email = viewer.email?.trim() || null;
  if (!email) return [];
  const { data: invites, error } = await supabaseAdmin
    .from("event_host_invites")
    .select("id, event_id, invited_by, token")
    .filter("email", ...emailFilter(email))
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });
  if (error) console.error("[events] Failed to list co-host invitations:", error);
  type Row = { id: string; event_id: string; invited_by: string; token: string };
  const rows = (invites || []) as Row[];
  if (rows.length === 0) return [];

  const eventIds = [...new Set(rows.map((row) => row.event_id))];
  const [{ data: events }, { data: hosted }, { data: inviters }] = await Promise.all([
    supabaseAdmin.from("events").select("id, title, event_date, owner_id, cancelled_at").in("id", eventIds),
    supabaseAdmin.from("event_hosts").select("event_id").eq("user_id", viewer.id).in("event_id", eventIds),
    supabaseAdmin.from("profiles").select("id, full_name").in("id", [...new Set(rows.map((row) => row.invited_by))]),
  ]);
  type EventRow = { id: string; title: string; event_date: string | null; owner_id: string; cancelled_at: string | null };
  const eventById = new Map(((events || []) as EventRow[]).map((event) => [event.id, event]));
  const hostedIds = new Set((hosted || []).map((h) => h.event_id as string));
  const names = new Map((inviters || []).map((p) => [p.id as string, (p.full_name as string | null)?.trim() || "Someone"]));
  // A suspended owner's or inviter's invitation opens nothing, so it isn't listed.
  const suspended = await suspendedAmong([
    ...rows.map((row) => row.invited_by),
    ...((events || []) as EventRow[]).map((event) => event.owner_id),
  ]);

  const entries: HostInviteEntry[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const event = eventById.get(row.event_id);
    if (!event || event.cancelled_at || event.owner_id === viewer.id || hostedIds.has(event.id)) continue;
    if (suspended.has(event.owner_id) || suspended.has(row.invited_by)) continue;
    if (event.event_date && event.event_date < today) continue;
    // Invited twice to one event: the newest invitation is enough.
    if (seen.has(event.id)) continue;
    seen.add(event.id);
    entries.push({
      id: row.id,
      token: row.token,
      eventTitle: event.title,
      eventDate: event.event_date,
      inviterName: names.get(row.invited_by) ?? "Someone",
    });
  }
  return entries;
}

/** Ids of the registries the user owns or helps manage. */
async function managedRegistryIds(userId: string): Promise<string[]> {
  const [{ data: managed }, { data: owned }] = await Promise.all([
    supabaseAdmin.from("registry_managers").select("registry_id").eq("user_id", userId),
    supabaseAdmin.from("registries").select("id").eq("owner_id", userId),
  ]);
  return [...new Set([...(managed || []).map((m) => m.registry_id as string), ...(owned || []).map((r) => r.id as string)])];
}

type LinkedEventColumns = Pick<
  EventDetails,
  "id" | "slug" | "title" | "event_date" | "start_time" | "end_time" | "time_zone" | "event_type" | "image_url" | "theme_color" | "header_pattern" | "title_font" | "design" | "cancelled_at"
>;

export type LinkedEventEntry = LinkedEventColumns & {
  /** Which of the user's registries it links. */
  registryTitles: string[];
};

/**
 * Events someone else hosts that link one of the user's registries, such as
 * a baby shower a friend is throwing. The user can't manage them, but should
 * know about them, and can unlink their registry.
 */
export async function listLinkedEventsForUser(userId: string): Promise<LinkedEventEntry[]> {
  const registryIds = await managedRegistryIds(userId);
  if (registryIds.length === 0) return [];

  const { data: links } = await supabaseAdmin
    .from("event_registries")
    .select("event_id, registries(title), events(id, slug, title, event_date, start_time, end_time, time_zone, event_type, image_url, theme_color, header_pattern, title_font, design, cancelled_at, owner_id)")
    .in("registry_id", registryIds);
  if (!links || links.length === 0) return [];

  const { data: hosted } = await supabaseAdmin.from("event_hosts").select("event_id").eq("user_id", userId);
  const hostedIds = new Set((hosted || []).map((h) => h.event_id as string));

  const byEvent = new Map<string, LinkedEventEntry>();
  for (const link of links as unknown as {
    event_id: string;
    registries: { title: string } | null;
    events: (LinkedEventColumns & { owner_id: string }) | null;
  }[]) {
    const event = link.events;
    if (!event || event.owner_id === userId || hostedIds.has(event.id)) continue;
    const entry = byEvent.get(event.id) ?? {
      id: event.id,
      slug: event.slug,
      title: event.title,
      event_date: event.event_date,
      start_time: event.start_time,
      end_time: event.end_time,
      time_zone: event.time_zone,
      event_type: event.event_type,
      image_url: event.image_url,
      theme_color: event.theme_color,
      header_pattern: event.header_pattern,
      design: event.design,
      cancelled_at: event.cancelled_at,
      registryTitles: [],
    };
    if (link.registries?.title) entry.registryTitles.push(link.registries.title);
    byEvent.set(event.id, entry);
  }
  return [...byEvent.values()].sort((a, b) => (a.event_date ?? "9999").localeCompare(b.event_date ?? "9999"));
}

export type RegistryEventEntry = Pick<EventDetails, "id" | "slug" | "title" | "event_date" | "event_type"> & {
  /** The invitation's color, or null for the occasion's (events.theme_color). */
  theme_color: string | null;
  /** The pattern on the invitation's band, or null for dots (events.header_pattern). */
  header_pattern: string | null;
  /** The icon on the invitation's band (bandIcon), or null when the host chose none. */
  icon: string | null;
  /** What's behind the invitation, in place of the color and pattern when it has one (eventBandLook). */
  look: EventBandLook;
  /** Whether the viewer hosts it. Hosts open the event's dashboard; others see the guest page. */
  canManage: boolean;
  /**
   * True when a guest added the list to the event as their wishlist, and no
   * host linked it. It comes off on that guest's RSVP, not with Unlink.
   */
  guestList: boolean;
  /**
   * The viewer's own guest link token, on an event they're invited to and
   * don't host, so the list opens the invitation as them: /e/<slug>?g=<token>.
   * Left out for hosts, for events they aren't a guest of, and on the
   * support team's copy of the page.
   */
  guestToken?: string;
};

/**
 * The events a registry is on, for the registry's dashboard page: the ones
 * whose hosts linked it, and the ones where a guest added it as their
 * wishlist. Soonest first, then events with no date.
 *
 * Pass `guest` to find the viewer's own guest link on each event they're
 * invited to (`guestToken`). Its email is the viewer's confirmed address, or
 * null, as for listInvitedEventsForUser. Leave it out when someone else is
 * looking as the viewer, like the support team.
 */
export async function listEventsForRegistry(
  registryId: string,
  viewerId: string,
  guest?: { email: string | null },
): Promise<RegistryEventEntry[]> {
  const { linked, guestLists } = await eventIdsForRegistry(registryId);
  const ids = [...linked, ...guestLists];
  if (ids.length === 0) return [];

  const [{ data }, { data: hosted }, guestRows] = await Promise.all([
    supabaseAdmin
      .from("events")
      .select("id, slug, title, event_date, event_type, owner_id, image_url, theme_color, header_pattern, design")
      .in("id", ids),
    supabaseAdmin.from("event_hosts").select("event_id").eq("user_id", viewerId).in("event_id", ids),
    guest ? findViewerGuestRows({ id: viewerId, email: guest.email }, ids) : Promise.resolve(new Map<string, ViewerGuestRow>()),
  ]);
  const events = (data || []) as (Pick<EventDetails, "id" | "slug" | "title" | "event_date" | "event_type"> & {
    owner_id: string;
    image_url: string | null;
    theme_color: string | null;
    header_pattern: string | null;
    design: unknown;
  })[];
  const hostedIds = new Set((hosted || []).map((h) => h.event_id as string));

  // The list's page draws each event in its invitation's look, so it reads as
  // the event's and not as one more fact about the list.
  return events
    .map(({ owner_id, image_url, design, ...event }) => {
      const canManage = owner_id === viewerId || hostedIds.has(event.id);
      const guestToken = canManage ? undefined : guestRows.get(event.id)?.token;
      return {
        ...event,
        icon: bandIcon(eventDesign(design), event.event_type),
        look: eventBandLook({ ...event, image_url, design }),
        canManage,
        guestList: guestLists.has(event.id),
        ...(guestToken ? { guestToken } : {}),
      };
    })
    .sort((a, b) => (a.event_date ?? "9999").localeCompare(b.event_date ?? "9999"));
}

// ── Linked registries ────────────────────────────────────────

/** A registry item as the invitation previews it. */
export interface InvitationItem {
  id: string;
  title: string;
  image_url: string | null;
  price: number | null;
}

/** A registry linked to an event, with what the invitation shows of it. */
export interface EventRegistry extends LinkedRegistry {
  id: string;
  /** Whose list it is, as the owner wrote it: "Remi & Max". */
  honoree: string | null;
  photo_url: string | null;
  linked_by: string | null;
  /** Its header's color and pattern, the kind of list and its photo, for its link on the invitation. */
  look?: ListLook;
  /** An event can hide its gifts (eventCanHide in src/lib/gifts.ts). For hosts, not guests. */
  eventCanHide: boolean;
  /** A baby or wedding registry, or a list for a new home (isRegistry in src/lib/occasions.ts). For hosts, not guests. */
  isRegistry: boolean;
  /** A few gifts that are still needed, for the preview. */
  items: InvitationItem[];
  /** How many items still need a giver. */
  itemsLeft: number;
  /**
   * The account that owns the list, with withOwnerIds only, or null for one a
   * parent keeps for a child. It stays on the server.
   */
  ownerId?: string | null;
  /**
   * Who owns the list, with withItems only. `name` is their account name
   * when they show this list on their profile, as the list's own page does,
   * and otherwise null. `accountName` is always their account name, for
   * showing the owner their own list. Both stay on the server: never send
   * the id or `accountName` to a page. `forChild`: they keep the list for a
   * child, so its gifts aren't for them.
   */
  owner?: { id: string; name: string | null; accountName: string | null; forChild: boolean };
}

const PREVIEW_ITEMS = 4;

/**
 * The registries an event links, in the order they were linked. With
 * withItems, also a few gifts still needed from each, for the invitation.
 * managedByViewer says which of the lists the person looking manages. Gifts
 * from a synced Elfster wishlist count only on the others. viewerId is the
 * signed-in account: on a list they own that hides what's been reserved from
 * them, nothing shows as reserved.
 */
export async function getEventRegistries(
  eventId: string,
  {
    withItems = false,
    withOwnerIds = false,
    managedByViewer,
    viewerId,
  }: {
    withItems?: boolean;
    withOwnerIds?: boolean;
    managedByViewer?: (registryIds: string[]) => Promise<string[]>;
    viewerId?: string | null;
  } = {},
): Promise<EventRegistry[]> {
  const { data } = await supabaseAdmin
    .from("event_registries")
    .select(
      `linked_by, sort_order, created_at, registries(id, title, slug, honoree_names, parent_names, owner_id, listed_on_profile, ${LIST_LOOK_COLUMNS})`,
    )
    .eq("event_id", eventId)
    .order("sort_order")
    .order("created_at");
  let rows = ((data || []) as unknown as {
    linked_by: string | null;
    registries: {
      id: string;
      title: string;
      slug: string;
      honoree_names: string | null;
      parent_names: string | null;
      photo_url: string | null;
      owner_id: string;
      listed_on_profile: boolean | null;
      registry_type: string | null;
      event_type: string | null;
      settings: unknown;
    } | null;
  }[]).filter((row) => row.registries);

  // On the invitation, a list whose owner is suspended is left out, except
  // for the people who manage it (see "Support actions" in
  // .claude/rules/support-view.md). The host's own page shows every list.
  if (managedByViewer) {
    const suspended = await suspendedAmong(rows.map((row) => row.registries!.owner_id));
    if (suspended.size > 0) {
      const managed = new Set(await managedByViewer(rows.map((row) => row.registries!.id)));
      rows = rows.filter((row) => !suspended.has(row.registries!.owner_id) || managed.has(row.registries!.id));
    }
  }
  const registries: EventRegistry[] = rows.map((row) => ({
    id: row.registries!.id,
    title: row.registries!.title,
    slug: row.registries!.slug,
    honoree: row.registries!.honoree_names?.trim() || row.registries!.parent_names?.trim() || null,
    photo_url: row.registries!.photo_url,
    look: listLook(row.registries!),
    eventCanHide: eventCanHide(row.registries!),
    isRegistry: isRegistry(row.registries!.registry_type, row.registries!.event_type),
    linked_by: row.linked_by,
    items: [],
    itemsLeft: 0,
    ...(withOwnerIds && { ownerId: (row.registries!.settings as { for_child?: unknown } | null)?.for_child === true ? null : row.registries!.owner_id }),
  }));
  if (!withItems || registries.length === 0) return registries;

  // Whose each list is. Like the list's own page (src/app/r/[slug]/page.tsx),
  // others see the owner's name only when they show the list on their profile.
  const ownerIds = [...new Set(rows.map((row) => row.registries!.owner_id))];
  const { data: owners } = await supabaseAdmin.from("profiles").select("id, full_name").in("id", ownerIds);
  const ownerNames = new Map((owners || []).map((o) => [o.id as string, displayName(o as { full_name: string | null })]));
  rows.forEach((row, i) => {
    const list = row.registries!;
    const accountName = ownerNames.get(list.owner_id) ?? null;
    registries[i].owner = {
      id: list.owner_id,
      name: list.listed_on_profile ? accountName : null,
      accountName,
      forChild: (list.settings as { for_child?: unknown } | null)?.for_child === true,
    };
  });

  // Each list's own items and the ones its owner placed on it from their
  // other lists (src/lib/list-items.ts).
  //
  // A list kept in sync with an Elfster wishlist: what's been bought or
  // received there counts as taken, as on the list's own guest page. Only for
  // the lists the person looking doesn't manage. Elfster never shows owners
  // what's been bought for them, so neither do we. Without managedByViewer,
  // or if it fails, nothing from Elfster counts.
  const ids = registries.map((r) => r.id);
  type Row = PreviewItem & { registry_id: string; category_id: string | null; created_at: string; sort_order: number };
  const [itemsByList, managedIds] = await Promise.all([
    loadItemsForLists<Row>(
      ids,
      "id, registry_id, category_id, created_at, title, image_url, price, quantity_needed, quantity_fulfilled, is_essential, is_parent_purchased, sort_order",
    ).catch(() => new Map<string, Row[]>()),
    managedByViewer
      ? managedByViewer(ids).catch((err) => {
          console.error("[event] Couldn't tell which lists the viewer manages:", err);
          return ids;
        })
      : null,
  ]);
  const managed = managedIds ? new Set(managedIds) : null;
  const guestItemIds = managed
    ? registries.filter((r) => !managed.has(r.id)).flatMap((r) => (itemsByList.get(r.id) ?? []).map((item) => item.id))
    : [];
  // An owner can hide what's been reserved from themselves (src/lib/gifts.ts).
  // On their own lists, the preview then counts only the gifts already
  // revealed to them, as the list's own page does. Only an owner can be hiding, and an item is only placed on
  // its owner's other lists, so only the viewer's own lists need checking.
  const ownItemIds = viewerId
    ? registries
        .filter((r) => r.owner?.id === viewerId)
        .flatMap((r) => (itemsByList.get(r.id) ?? []).map((item) => item.id))
    : [];
  const [elfsterGiven, storeCounts, hiddenIds] = await Promise.all([
    givenOnElfster(guestItemIds),
    loadStoreCounts([...itemsByList.values()].flat().map((item) => item.id)),
    itemsHiddenFromOwner(ownItemIds, viewerId, "status").catch((err) => {
      console.error("[event] Couldn't tell which gifts are hidden from the viewer:", err);
      return new Set<string>();
    }),
  ]);
  const revealed = viewerId ? await revealedGiftsOnItems([...hiddenIds], viewerId) : new Map<string, RevealedGift[]>();

  for (const registry of registries) {
    const asGuest = managed !== null && !managed.has(registry.id);
    const preview = listPreview(
      itemsByList.get(registry.id) ?? [],
      PREVIEW_ITEMS,
      asGuest ? elfsterGiven : undefined,
      hiddenIds,
      revealed,
      storeCounts.bought,
    );
    registry.itemsLeft = preview.itemsLeft;
    registry.items = preview.items;
  }
  return registries;
}

/**
 * Finds a registry from its share link (https://regibee.com/r/<slug>), a
 * path (/r/<slug>), or the slug alone. Anyone with the link can see a
 * registry, so anyone with the link can link it to an event. Private lists
 * aren't found.
 */
export async function resolveRegistryLink(
  input: string,
): Promise<{ id: string; slug: string; title: string; honoree: string | null; eventCanHide: boolean; isRegistry: boolean } | null> {
  const slug = registrySlugFromLink(input);
  if (!slug) return null;
  const list = await findListBySlug(slug);
  if (!list) return null;
  // A private list's link doesn't work for anyone else, here too.
  const { data } = await supabaseAdmin
    .from("registries")
    .select("id, slug, title, honoree_names, parent_names, registry_type, event_type, settings")
    .eq("id", list.id)
    .eq("is_private", false)
    .maybeSingle();
  if (!data) return null;
  return {
    id: data.id,
    slug: data.slug,
    title: data.title,
    honoree: data.honoree_names?.trim() || data.parent_names?.trim() || null,
    eventCanHide: eventCanHide(data),
    isRegistry: isRegistry(data.registry_type, data.event_type),
  };
}

/** The slug in a registry link, or null when the text isn't one. */
export function registrySlugFromLink(input: string): string | null {
  const text = input.trim();
  if (!text || text.length > 500) return null;
  const fromPath = text.match(/(?:^|\/)r\/([a-z0-9][a-z0-9-]{0,120})(?:[/?#]|$)/i);
  if (fromPath) return fromPath[1].toLowerCase();
  if (/^[a-z0-9][a-z0-9-]{2,120}$/i.test(text)) return text.toLowerCase();
  return null;
}

// ── Co-hosts ─────────────────────────────────────────────────

export interface EventHost {
  userId: string;
  name: string;
  isOwner: boolean;
  /** "owner" for the owner, or the co-host's role. */
  role: EventHostRole;
  /** Their profile's path (/u/…), for the "Hosted by" line (src/lib/shown-hosts.ts). */
  path: string;
  /** The id in that path. Missing for an account with no profile. */
  publicId?: string;
  /** Their profile photo (profilePhotoUrl), for the "Hosted by" line. */
  photoUrl?: string | null;
}

/** The owner and co-hosts, owner first. */
export async function getEventHosts(event: Pick<EventDetails, "id" | "owner_id">): Promise<EventHost[]> {
  const { data: rows } = await supabaseAdmin
    .from("event_hosts")
    .select("user_id, role, created_at")
    .eq("event_id", event.id)
    .order("created_at");
  const coHosts = (rows || []).filter((r) => r.user_id !== event.owner_id);
  const ids = [event.owner_id, ...coHosts.map((r) => r.user_id as string)];
  const roles = new Map<string, EventHostRole>([
    [event.owner_id, "owner"],
    ...coHosts.map((r) => [r.user_id as string, readCoHostRole(r.role)] as [string, EventHostRole]),
  ]);
  const { data: profiles } = await supabaseAdmin.from("profiles").select("id, public_id, full_name, avatar_url").in("id", ids);
  const byId = new Map(
    (profiles || []).map((p) => [p.id as string, p as { public_id: string; full_name: string | null; avatar_url: string | null }]),
  );
  return ids.map((id) => {
    const profile = byId.get(id);
    return {
      userId: id,
      name: profile?.full_name?.trim() || "Someone",
      isOwner: id === event.owner_id,
      role: roles.get(id) ?? "edit",
      path: profile ? profilePath(profile) : "",
      publicId: profile?.public_id,
      photoUrl: profile ? profilePhotoUrl(profile) : null,
    };
  });
}

/**
 * Of the profiles in `publicIds`, the ones the "Hosted by" line may link to:
 * people one of the event's hosts follows, who approved it, and the hosts
 * themselves. Checked when the line is saved and each time it's shown, so
 * someone who removes the host as a follower, or blocks them, takes their
 * link off the invitation.
 */
export async function linkableProfiles(hostIds: string[], publicIds: string[]): Promise<LinkablePerson[]> {
  if (hostIds.length === 0 || publicIds.length === 0) return [];
  const { data: profiles } = await supabaseAdmin
    .from("profiles")
    .select("id, public_id, full_name, avatar_url")
    .in("public_id", publicIds);
  if (!profiles?.length) return [];
  const { data: follows } = await supabaseAdmin
    .from("follows")
    .select("followee_id")
    .eq("status", "approved")
    .in("follower_id", hostIds)
    .in(
      "followee_id",
      profiles.map((p) => p.id),
    );
  const allowed = new Set([...hostIds, ...(follows ?? []).map((row) => row.followee_id as string)]);
  // A suspended account's profile opens nothing, so its name stays plain text.
  for (const id of await suspendedAmong(profiles.map((p) => p.id as string))) allowed.delete(id);
  return profiles.filter((p) => allowed.has(p.id)).map(asLinkable);
}

/** A profile as the form's list and the invitation's preview need it. */
export function asLinkable(profile: {
  public_id: string;
  full_name: string | null;
  avatar_url?: string | null;
  photoUrl?: string | null;
}): LinkablePerson {
  return {
    publicId: profile.public_id,
    name: displayName(profile),
    path: profilePath(profile),
    photoUrl: profile.photoUrl ?? profilePhotoUrl(profile),
  };
}

/**
 * The invitation's "Hosted by" line with links to the profiles of the people
 * on it who have one (src/lib/shown-hosts.ts): accounts that still host the
 * event, and linkableProfiles. A name for several people lists them, each
 * with a Follow for a signed-in viewer (`viewerId`). Null when nobody links:
 * the invitation shows hosted_by.
 */
export async function getHostedByPeople(
  event: Pick<EventDetails, "id" | "owner_id" | "hosts_shown">,
  viewerId: string | null = null,
): Promise<HostedByPerson[] | null> {
  const shown = readShownHosts(event.hosts_shown);
  if (!shown?.some((h) => linkKey(h))) return null;
  const hosts = await getEventHosts(event);
  const people = await linkableProfiles(
    hosts.map((h) => h.userId),
    linkedProfiles(shown),
  );
  const line = hostedByPeople(shown, linkTargets(hosts, people));
  const listed = line?.flatMap((name) => name.people ?? []) ?? [];
  if (!viewerId || listed.length === 0) return line;
  const follows = await followsByPath(viewerId, listed.map((person) => person.href));
  return line!.map((name) =>
    name.people
      ? {
          ...name,
          people: name.people.map((person) => {
            const follow = follows.get(person.href);
            return follow ? { ...person, follow } : person;
          }),
        }
      : name,
  );
}

/**
 * The viewer's Follow for each of these profiles, by path. The viewer's own
 * profile, and anyone either of them blocked, has none. The host chose to
 * link these people on the invitation, so their search settings don't hide
 * them, unlike guests on the guest list (src/lib/guest-follow-rules.ts).
 */
async function followsByPath(viewerId: string, paths: string[]): Promise<Map<string, LinkedFollow>> {
  // A path ends with the public id, after the name: /u/jane-doe-k7m2p9qx4t, or /u/k7m2p9qx4t.
  const publicIds = [...new Set(paths.map((path) => path.split("/").pop()!.split("-").pop()!))];
  const { data: rows } = await supabaseAdmin.from("profiles").select("id, public_id, full_name").in("public_id", publicIds);
  const profiles = ((rows || []) as { id: string; public_id: string; full_name: string | null }[]).filter((p) => p.id !== viewerId);
  if (profiles.length === 0) return new Map();
  const ids = profiles.map((p) => p.id);
  const [{ data: following }, { data: followers }, { data: blocks }] = await Promise.all([
    supabaseAdmin.from("follows").select("followee_id, status").eq("follower_id", viewerId).in("followee_id", ids),
    supabaseAdmin.from("follows").select("follower_id").eq("followee_id", viewerId).eq("status", "approved").in("follower_id", ids),
    supabaseAdmin
      .from("user_blocks")
      .select("blocker_id, blocked_id")
      .or(`blocker_id.eq.${viewerId},blocked_id.eq.${viewerId}`),
  ]);
  const status = new Map((following || []).map((f) => [f.followee_id as string, f.status as "pending" | "approved"]));
  const followsYou = new Set((followers || []).map((f) => f.follower_id as string));
  const blocked = new Set((blocks || []).flatMap((b) => [b.blocker_id as string, b.blocked_id as string]));
  return new Map(
    profiles
      .filter((p) => !blocked.has(p.id))
      .map((p) => [
        profilePath(p),
        { publicId: p.public_id, state: status.get(p.id) ?? "none", followsYou: followsYou.has(p.id) },
      ]),
  );
}

export interface HostInvite {
  id: string;
  email: string | null;
  token: string;
  expires_at: string;
  role: CoHostRole;
}

/** Co-host invitations that haven't expired. */
export async function getHostInvites(eventId: string): Promise<HostInvite[]> {
  const { data } = await supabaseAdmin
    .from("event_host_invites")
    .select("id, email, token, expires_at, role")
    .eq("event_id", eventId)
    .gt("expires_at", new Date().toISOString())
    .order("created_at");
  return (data || []).map((row) => ({ ...row, role: readCoHostRole(row.role) })) as HostInvite[];
}

// ── Gift exchanges ───────────────────────────────────────────

export async function getGiftExchange(eventId: string): Promise<GiftExchange | null> {
  const { data } = await supabaseAdmin.from("gift_exchanges").select("*").eq("event_id", eventId).maybeSingle();
  return (data as GiftExchange | null) ?? null;
}

export async function getExchangeExclusions(eventId: string): Promise<{ guest_a: string; guest_b: string }[]> {
  const { data } = await supabaseAdmin.from("exchange_exclusions").select("guest_a, guest_b").eq("event_id", eventId);
  return (data || []) as { guest_a: string; guest_b: string }[];
}

/** What a guest sees about the person they drew, or null before the draw. */
export async function getGifteeFor(eventId: string, gifteeId: string | null): Promise<ExchangeGiftee | null> {
  if (!gifteeId) return null;
  const { data: giftee } = await supabaseAdmin
    .from("event_guests")
    .select("name, wishlist_url, gift_ideas, shipping_address")
    .eq("event_id", eventId)
    .eq("id", gifteeId)
    .maybeSingle();
  if (!giftee) return null;
  const wishlist = giftee.wishlist_url ? await resolveRegistryLink(giftee.wishlist_url) : null;
  return {
    name: giftee.name,
    wishlistUrl: giftee.wishlist_url,
    wishlistTitle: wishlist?.title ?? null,
    giftIdeas: giftee.gift_ideas,
    shippingAddress: giftee.shipping_address,
  };
}

// ── Sign-up sheets ───────────────────────────────────────────

/** The event's sign-up sheet with its rows and claims, or null when it has none. */
export async function getSignupSheet(eventId: string): Promise<SignupSheetWithRows | null> {
  const { data: sheet } = await supabaseAdmin.from("signup_sheets").select("*").eq("event_id", eventId).maybeSingle();
  if (!sheet) return null;
  const { data: items } = await supabaseAdmin
    .from("signup_items")
    .select("*")
    .eq("event_id", eventId)
    .order("sort_order")
    .order("created_at");
  const ids = (items || []).map((i) => i.id as string);
  const { data: claims } = ids.length
    ? await supabaseAdmin.from("signup_claims").select("*").in("item_id", ids).order("created_at")
    : { data: [] };
  return {
    sheet: sheet as SignupSheet,
    items: (items || []) as SignupItem[],
    claims: (claims || []) as SignupClaim[],
  };
}

// ── Messages to guests ───────────────────────────────────────

/**
 * What was emailed to the event's guests after the invitation, newest first,
 * without the updates a host deleted.
 */
export async function getEventMessages(eventId: string, limit = 20): Promise<EventMessage[]> {
  const { data } = await supabaseAdmin
    .from("event_messages")
    .select("id, event_id, sent_by, kind, audience, guest_id, subject, body, recipients, guest_ids, edited_at, tag_name, send_id, created_at")
    .eq("event_id", eventId)
    .is("removed_at", null)
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data || []) as EventMessage[];
}

/**
 * The host's messages and the changes to the date, time or place, newest
 * first, for the invitation (#129). Each keeps who it was for, so the loader
 * can leave out the ones meant for other guests (updateShowsTo) before any
 * reach the page.
 */
export async function getInvitationUpdates(
  eventId: string,
  limit = 20,
): Promise<(InvitationUpdate & { audience: string | null; guest_id: string | null; guest_ids: string[] | null })[]> {
  const { data, error } = await supabaseAdmin
    .from("event_messages")
    .select("id, kind, subject, body, created_at, audience, guest_id, guest_ids")
    .eq("event_id", eventId)
    .in("kind", ["message", "change"])
    .is("removed_at", null)
    // A message to a guest tag was meant for those guests only.
    .is("tag_name", null)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) {
    console.error("[event] Failed to load updates:", error);
    return [];
  }
  const rows = (data || []) as (Pick<EventMessage, "id" | "kind" | "subject" | "body" | "created_at"> & {
    audience: string | null;
    guest_id: string | null;
    guest_ids: string[] | null;
  })[];
  const byId = new Map(rows.map((row) => [row.id, row]));
  return invitationUpdates(rows).map((update) => ({
    ...update,
    audience: byId.get(update.id)?.audience ?? null,
    guest_id: byId.get(update.id)?.guest_id ?? null,
    guest_ids: byId.get(update.id)?.guest_ids ?? null,
  }));
}

/** Other events the user can manage, newest first, for "copy guests from". */
export async function listOtherEventsForCopy(
  userId: string,
  exceptEventId: string,
): Promise<{ id: string; title: string; guestCount: number }[]> {
  const [events, { data: limited }] = await Promise.all([
    listEventsForUser(userId),
    // Copying a guest list takes managing it (copyGuestsFromEvent).
    supabaseAdmin.from("event_hosts").select("event_id").eq("user_id", userId).in("role", weakerRoles("manage_guests")),
  ]);
  const limitedIds = new Set((limited || []).map((h) => h.event_id as string));
  return events
    .filter((e) => e.id !== exceptEventId && e.event_guests.length > 0 && !limitedIds.has(e.id))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((e) => ({ id: e.id, title: e.title, guestCount: e.event_guests.length }));
}

/** People the host asked to make a gift list, who haven't yet (see startPlan). */
export async function getPendingListRequests(eventId: string): Promise<{ id: string; name: string; email: string }[]> {
  const { data } = await supabaseAdmin
    .from("event_list_requests")
    .select("id, name, email")
    .eq("event_id", eventId)
    .is("fulfilled_at", null)
    .order("created_at");
  return (data || []) as { id: string; name: string; email: string }[];
}

// ── Everyone gives everyone ──────────────────────────────────

/**
 * Whether guests of this event can shop this registry as part of the event:
 * the event links it, or it's the wishlist of one of its guests and the
 * event's gift exchange is everyone gives everyone. (A Secret Santa's
 * wishlist is only for the person who drew them; the gift link route checks
 * that on its own.) With several registries, any one of them counts: an item
 * can be on several lists.
 */
export async function eventIncludesRegistry(eventId: string, registryIds: string | string[]): Promise<boolean> {
  const ids = Array.isArray(registryIds) ? registryIds : [registryIds];
  if (ids.length === 0) return false;
  const [{ data: links }, exchange, { data: wishlists }, { data: more }] = await Promise.all([
    supabaseAdmin.from("event_registries").select("registry_id").eq("event_id", eventId).in("registry_id", ids).limit(1),
    getGiftExchange(eventId),
    supabaseAdmin
      .from("event_guests")
      .select("id")
      .eq("event_id", eventId)
      .in("wishlist_registry_id", ids)
      .eq("in_exchange", true)
      .limit(1),
    // A guest's other lists (event_guest_lists).
    supabaseAdmin
      .from("event_guest_lists")
      .select("registry_id, event_guests!inner(event_id, in_exchange)")
      .in("registry_id", ids)
      .eq("event_guests.event_id", eventId)
      .eq("event_guests.in_exchange", true)
      .limit(1),
  ]);
  if ((links?.length ?? 0) > 0) return true;
  return exchangeKind(exchange) === "everyone" && (wishlists?.length ?? 0) + (more?.length ?? 0) > 0;
}

/**
 * The guest behind a gift link on their invitation
 * (/e/<event>/gifts?g=<token>&to=<list>), checked by their RSVP token. Null
 * when the event has no guest with that token.
 *
 * `registryIds` are the lists the gift is for. When one of them is the
 * wishlist of the person the guest drew in a gift exchange, the result says
 * whose Secret Santa they are. Otherwise the caller must check that the event
 * includes the list (eventIncludesRegistry) before treating the gift as part
 * of the event.
 *
 * The gift link route keeps the result in a signed cookie for the website
 * (src/lib/event-guest-cookie.ts). The phone app has no cookie, so it sends
 * the event and token with each request instead.
 */
export async function eventGuestFromToken(
  eventSlug: string,
  token: string,
  registryIds: string[],
): Promise<EventGuestContext | null> {
  if (!eventSlug || !token) return null;
  const event = await findEventBySlug(eventSlug);
  if (!event) return null;
  const { data: guest } = await supabaseAdmin
    .from("event_guests")
    .select("id, name, unnamed, email, giftee_id")
    .eq("event_id", event.id)
    .eq("token", token)
    // A request to join isn't a guest until a host approves it.
    .not("rsvp_status", "in", "(requested,declined)")
    .maybeSingle();
  if (!guest) return null;

  // The guest's Secret Santa person, when their wishlist is one of these lists.
  let santa: EventGuestContext["santa"] = null;
  if (guest.giftee_id && registryIds.length > 0) {
    const { data: giftee } = await supabaseAdmin
      .from("event_guests")
      .select("name, wishlist_url")
      .eq("id", guest.giftee_id)
      .eq("event_id", event.id)
      .maybeSingle();
    const wishlistSlug = giftee?.wishlist_url ? registrySlugFromLink(giftee.wishlist_url) : null;
    if (giftee && wishlistSlug) {
      const wishlist = await findListBySlug(wishlistSlug);
      if (wishlist && registryIds.includes(wishlist.id)) {
        santa = { registryId: wishlist.id, gifteeName: giftee.name as string };
      }
    }
  }
  return {
    eventId: event.id,
    guestId: guest.id as string,
    name: guest.name as string,
    ...(guest.unnamed ? { unnamed: true } : {}),
    email: (guest.email as string | null) ?? null,
    santa,
  };
}

/**
 * The event guest behind a gift given from a list's plain link, found by the
 * email they gave. Only when everyone gives everyone, so the other guests see
 * who reserved what however the giver opened the list.
 *
 * Nothing says which event the gift is for, so the list must be on just one
 * event that's still coming. Anyone can type an email, so use this only to
 * match a gift to a guest, never to show or prefill anything about them.
 */
export async function eventGuestFromEmail(registryIds: string[], email: string): Promise<EventGuestContext | null> {
  const address = email.trim().toLowerCase();
  if (!address || registryIds.length === 0) return null;
  const found = await Promise.all(registryIds.map((id) => eventIdsForRegistry(id)));
  const eventIds = [...new Set(found.flatMap(({ linked, guestLists }) => [...linked, ...guestLists]))];
  if (eventIds.length === 0) return null;

  const { data: events } = await supabaseAdmin
    .from("events")
    .select("id, event_date, time_zone")
    .in("id", eventIds)
    .is("cancelled_at", null);
  const coming = (events ?? []).filter(
    (event) => !event.event_date || event.event_date >= dateIn(event.time_zone as string | null),
  );
  if (coming.length !== 1) return null;
  const eventId = coming[0].id as string;
  if (exchangeKind(await getGiftExchange(eventId)) !== "everyone") return null;

  const { data: guests } = await supabaseAdmin
    .from("event_guests")
    .select("id, name, unnamed, email")
    .eq("event_id", eventId)
    .filter("email", ...emailFilter(address))
    .not("rsvp_status", "in", "(requested,declined)");
  const [guest] = exactEmailFirst(guests ?? [], address);
  if (!guest) return null;
  return {
    eventId,
    guestId: guest.id as string,
    name: guest.name as string,
    ...(guest.unnamed ? { unnamed: true } : {}),
    email: (guest.email as string | null) ?? null,
    santa: null,
  };
}

/** The ids of a guest's other lists on their event, besides their wishlist, oldest first. */
export async function getGuestMoreListIds(guestId: string): Promise<string[]> {
  const { data } = await supabaseAdmin
    .from("event_guest_lists")
    .select("registry_id")
    .eq("guest_id", guestId)
    .order("created_at");
  return (data || []).map((row) => row.registry_id as string);
}

/**
 * Everyone's wishlists for an everyone-gives-everyone event: each guest
 * taking part, with their list or null when they haven't added one, and any
 * other lists of theirs they added (event_guest_lists). The viewer's own
 * entry comes first. Only the event's guests and hosts get this.
 */
export async function getGuestWishLists(eventId: string, viewerGuestId: string | null): Promise<GuestWishList[]> {
  const { data } = await supabaseAdmin
    .from("event_guests")
    .select("id, name, wishlist_url, wishlist_registry_id, gift_ideas")
    .eq("event_id", eventId)
    .eq("in_exchange", true)
    .order("name");
  const guests = (data || []) as Pick<EventGuest, "id" | "name" | "wishlist_url" | "wishlist_registry_id" | "gift_ideas">[];
  const { data: moreRows } = guests.length
    ? await supabaseAdmin
        .from("event_guest_lists")
        .select("guest_id, registry_id")
        .in(
          "guest_id",
          guests.map((g) => g.id),
        )
        .order("created_at")
    : { data: [] as { guest_id: string; registry_id: string }[] };
  const registryIds = [
    ...new Set([
      ...guests.map((g) => g.wishlist_registry_id).filter((id): id is string => Boolean(id)),
      ...(moreRows || []).map((row) => row.registry_id as string),
    ]),
  ];
  // Private lists are left out: nobody else can open them. The database
  // takes them off anyway (unshare_private_registry).
  const { data: registries } = registryIds.length
    ? await supabaseAdmin
        .from("registries")
        .select("id, title, slug, honoree_names, parent_names, is_private")
        .in("id", registryIds)
    : { data: [] };
  const byId = new Map(
    (registries || []).map((r) => [
      r.id as string,
      {
        title: r.title as string,
        slug: r.slug as string,
        honoree: (r.honoree_names as string | null)?.trim() || (r.parent_names as string | null)?.trim() || null,
        isPrivate: Boolean(r.is_private),
      },
    ]),
  );
  const listFor = (id: string | null | undefined) => {
    const list = id ? byId.get(id) : undefined;
    return list ? { title: list.title, slug: list.slug } : null;
  };

  return guests
    .map((g) => {
      const more = (moreRows || [])
        .filter((row) => row.guest_id === g.id && row.registry_id !== g.wishlist_registry_id)
        .map((row) => ({ id: row.registry_id as string, list: byId.get(row.registry_id as string) }))
        .filter((row): row is { id: string; list: NonNullable<typeof row.list> } => Boolean(row.list) && !row.list!.isPrivate)
        // Only the viewer's own entry carries the ids, to take a list off.
        .map(({ id, list: { title, slug, honoree } }) => ({
          title,
          slug,
          honoree,
          ...(g.id === viewerGuestId ? { id } : {}),
        }));
      return {
        guestId: g.id,
        name: g.name,
        isYou: g.id === viewerGuestId,
        url: g.wishlist_url,
        registry: listFor(g.wishlist_registry_id),
        giftIdeas: g.gift_ideas,
        ...(more.length > 0 ? { more } : {}),
      };
    })
    .sort((a, b) => Number(b.isYou) - Number(a.isYou));
}

/**
 * Everyone gives everyone, with mailed gifts: the shipping addresses the
 * viewer may see, by guest id (seesGuestAddress in
 * src/lib/exchange-addresses.ts). `viewer` is the guest on their own link, or
 * null for anyone else, who sees none. `entries` are everyone's wishlists as
 * the invitation shows them, after withGuestsLinkedLists, so a list the host
 * linked for a guest counts as theirs. Only the allowed addresses leave here.
 */
export async function guestAddressesFor(
  eventId: string,
  viewer: { id: string; in_exchange: boolean } | null,
  audience: AddressAudience,
  entries: GuestWishList[],
): Promise<Map<string, string>> {
  const shown = new Map<string, string>();
  if (!viewer) return shown;
  const viewerInExchange = viewer.in_exchange;
  const [{ data }, given] = await Promise.all([
    supabaseAdmin
      .from("event_guests")
      .select("id, shipping_address")
      .eq("event_id", eventId)
      .eq("in_exchange", true)
      .not("shipping_address", "is", null),
    audience === "givers" && viewerInExchange ? listSlugsGivenToBy(viewer.id) : Promise.resolve(new Set<string>()),
  ]);
  const addresses = new Map(
    ((data || []) as { id: string; shipping_address: string | null }[]).map((row) => [row.id, row.shipping_address]),
  );
  for (const entry of entries) {
    const address = addresses.get(entry.guestId)?.trim();
    if (!address) continue;
    const slugs = [...(entry.registry ? [entry.registry.slug] : []), ...(entry.more ?? []).map((list) => list.slug)];
    const gaveToThem = slugs.some((slug) => given.has(slug));
    if (seesGuestAddress({ audience, isYou: entry.isYou, viewerInExchange, gaveToThem })) {
      shown.set(entry.guestId, address);
    }
  }
  return shown;
}

/**
 * The slugs of the lists an event guest has a live gift on: an item reserved
 * or bought through the event's invitation, matched to their RSVP. An item on
 * several lists counts for each of them.
 */
async function listSlugsGivenToBy(guestId: string): Promise<Set<string>> {
  const { data: purchases } = await supabaseAdmin
    .from("purchases")
    .select("registry_item_id")
    .eq("event_guest_id", guestId)
    .neq("status", "cancelled")
    .not("registry_item_id", "is", null);
  const itemIds = [...new Set(((purchases || []) as { registry_item_id: string }[]).map((p) => p.registry_item_id))];
  if (itemIds.length === 0) return new Set();
  const [{ data: items }, { data: placements }] = await Promise.all([
    supabaseAdmin.from("registry_items").select("registry_id").in("id", itemIds),
    supabaseAdmin.from("registry_item_placements").select("registry_id").in("item_id", itemIds),
  ]);
  const registryIds = [
    ...new Set([...(items || []), ...(placements || [])].map((row) => (row as { registry_id: string }).registry_id)),
  ];
  if (registryIds.length === 0) return new Set();
  const { data: registries } = await supabaseAdmin.from("registries").select("slug").in("id", registryIds);
  return new Set(((registries || []) as { slug: string }[]).map((r) => r.slug));
}

/**
 * Everyone's wishlists, with each list the host linked put on its owner's
 * row when the owner is a guest with no wishlist of their own, matched by
 * email (src/lib/guest-linked-lists.ts). Takes the lists getEventRegistries
 * loaded withItems, which know their owners. The emails stay on the server.
 */
export async function withGuestsLinkedLists(
  lists: GuestWishList[],
  registries: EventRegistry[],
): Promise<GuestWishList[]> {
  const waiting = lists.filter((entry) => !entry.url && !entry.registry);
  const owned = registries.filter((registry) => registry.owner);
  if (waiting.length === 0 || owned.length === 0) return lists;

  const ownerIds = [...new Set(owned.map((registry) => registry.owner!.id))];
  const [{ data: guests }, ownerEmails] = await Promise.all([
    supabaseAdmin
      .from("event_guests")
      .select("id, email")
      .in(
        "id",
        waiting.map((entry) => entry.guestId),
      ),
    Promise.all(
      ownerIds.map(async (id) => {
        const { data } = await supabaseAdmin.auth.admin.getUserById(id);
        return [id, data?.user?.email ?? null] as const;
      }),
    ).then((pairs) => new Map(pairs)),
  ]);
  return giveGuestsTheirLinkedLists(
    lists,
    owned.map((registry) => ({
      slug: registry.slug,
      title: registry.title,
      ownerEmail: ownerEmails.get(registry.owner!.id) ?? null,
    })),
    new Map((guests || []).map((g) => [g.id as string, (g.email as string | null) ?? null])),
  );
}

// ── Reveals ──────────────────────────────────────────────────

/**
 * The ids of the events a registry is on. `linked` holds the events whose
 * hosts linked it. `guestLists` holds the events where a guest added it as
 * their wishlist or one of their other lists, and that no host linked.
 */
export async function eventIdsForRegistry(registryId: string): Promise<{ linked: Set<string>; guestLists: Set<string> }> {
  const [{ data: links }, { data: wishlists }, { data: more }] = await Promise.all([
    supabaseAdmin.from("event_registries").select("event_id").eq("registry_id", registryId),
    supabaseAdmin.from("event_guests").select("event_id").eq("wishlist_registry_id", registryId),
    supabaseAdmin.from("event_guest_lists").select("event_guests!inner(event_id)").eq("registry_id", registryId),
  ]);
  const linked = new Set((links || []).map((row) => row.event_id as string));
  const guestLists = new Set(
    [
      ...(wishlists || []).map((row) => row.event_id as string),
      ...(more || []).map((row) => (row.event_guests as unknown as { event_id: string }).event_id),
    ].filter((id) => !linked.has(id)),
  );
  return { linked, guestLists };
}

/**
 * The events a registry is linked to, by the event's own links or as a
 * guest's wishlist or one of their other lists. A list that hides reservations from its owner reveals
 * them the day after each one (src/lib/reveal.ts).
 */
export async function getEventsForReveal(
  registryId: string,
): Promise<Pick<EventDetails, "id" | "slug" | "title" | "event_date" | "created_at">[]> {
  const { linked, guestLists } = await eventIdsForRegistry(registryId);
  const ids = [...linked, ...guestLists];
  if (ids.length === 0) return [];
  // A cancelled event reveals nothing, as in gifts_revealed_through.
  const { data } = await supabaseAdmin
    .from("events")
    .select("id, slug, title, event_date, created_at")
    .in("id", ids)
    .is("cancelled_at", null);
  return (data || []) as Pick<EventDetails, "id" | "slug" | "title" | "event_date" | "created_at">[];
}

/** What an owner's other lists that hide gifts say about the items they share with one list. */
export interface OtherHidingLists {
  /** The events those lists are on, by item id (revealedThroughForItem in src/lib/reveal.ts). */
  eventsByItem: Map<string, Awaited<ReturnType<typeof getEventsForReveal>>>;
  /** Items also on a list at "Hidden", where the owner doesn't see what's taken. */
  statusHiddenElsewhere: Set<string>;
}

/**
 * Reads OtherHidingLists for a list that hides gifts from its owner.
 * `listsByItem` is every list each item is on (listsForItems).
 */
export async function otherHidingLists(
  listsByItem: Map<string, string[]>,
  registryId: string,
  ownerId: string,
): Promise<OtherHidingLists> {
  const result: OtherHidingLists = { eventsByItem: new Map(), statusHiddenElsewhere: new Set() };
  const otherIds = [...new Set([...listsByItem.values()].flat())].filter((id) => id !== registryId);
  if (otherIds.length === 0) return result;
  const { data, error } = await supabaseAdmin.from("registries").select("id, owner_id, settings").in("id", otherIds);
  // Without this, a gift another list still hides could show.
  if (error) throw error;
  const lists = (data ?? []) as { id: string; owner_id: string; settings: unknown }[];
  const hiding = lists.filter((list) => reservationsHiddenFrom(list, ownerId));
  const statusHiding = new Set(hiding.filter((list) => giftStatusHiddenFrom(list, ownerId)).map((list) => list.id));
  const events = new Map(
    await Promise.all(hiding.map(async (list) => [list.id, await getEventsForReveal(list.id)] as const)),
  );
  for (const [itemId, ids] of listsByItem) {
    const others = ids.filter((id) => id !== registryId);
    result.eventsByItem.set(itemId, others.flatMap((id) => events.get(id) ?? []));
    if (others.some((id) => statusHiding.has(id))) result.statusHiddenElsewhere.add(itemId);
  }
  return result;
}

/**
 * For purchases reserved through an event's invitation, the moment each
 * one's event reveals its gifts (revealMomentFor), by event guest id.
 */
export async function eventRevealsFor(
  purchases: { event_guest_id?: string | null }[],
): Promise<Map<string, string>> {
  const ids = [...new Set(purchases.map((p) => p.event_guest_id).filter((id): id is string => Boolean(id)))];
  const reveals = new Map<string, string>();
  if (ids.length === 0) return reveals;
  // Two reads, not a join: event_guests and events have more than one link.
  const { data: guests } = await supabaseAdmin.from("event_guests").select("id, event_id").in("id", ids);
  const eventIds = [...new Set((guests ?? []).map((g) => g.event_id as string))];
  if (eventIds.length === 0) return reveals;
  const { data: events } = await supabaseAdmin.from("events").select("id, event_date").in("id", eventIds);
  const dates = new Map((events ?? []).map((e) => [e.id as string, e.event_date as string | null]));
  for (const guest of guests ?? []) {
    const date = dates.get(guest.event_id as string);
    if (date) reveals.set(guest.id as string, revealMomentFor(date).toISOString());
  }
  return reveals;
}

/**
 * The moment up to which a list's hidden gifts are revealed to its owner, or
 * null. The database works it out (gifts_revealed_through), the same as for
 * the owner's own reads. Before that function exists, nothing is revealed.
 */
export async function getGiftsRevealedThrough(registryId: string): Promise<string | null> {
  const { data, error } = await supabaseAdmin.rpc("gifts_revealed_through", { p_registry_id: registryId });
  if (error) {
    console.error("[reveal] Failed to read when gifts are revealed:", error.message);
    return null;
  }
  return typeof data === "string" ? data : null;
}

/** A gift its list's owner may see, though the list hides what's been reserved from them. */
export interface RevealedGift extends CardGift {
  id: string;
  registry_item_id: string | null;
  cash_fund_id: string | null;
  amount: number | string | null;
  reserved_until: string | null;
}

const REVEALED_GIFT_COLUMNS =
  "id, registry_item_id, cash_fund_id, status, created_at, quantity, amount, reserved_until, event_guest_id, recorded_by";

/**
 * What decides which gifts on these items are revealed to their owner, across
 * every list each item is on that hides gifts from them
 * (revealedThroughAcrossLists in src/lib/reveal.ts). For items whose gifts are
 * hidden from them (itemsHiddenFromOwner), on a page where no single list
 * decides: one that shows an item once, or a list that doesn't hide gifts
 * itself. The same rule as item_gift_hidden_from_owner in the database. When
 * the lists' reveals can't be read, only gifts the owner recorded are revealed.
 */
export async function loadItemReveals(
  itemIds: string[],
  gifts: { event_guest_id?: string | null }[],
  ownerId: string,
): Promise<CardReveals> {
  const ids = [...new Set(itemIds)];
  if (ids.length === 0 || gifts.length === 0) return { ownerId, throughByItem: new Map(), eventReveals: new Map() };
  try {
    const listsByItem = await listsForItems(ids);
    const { data: registries, error } = await supabaseAdmin
      .from("registries")
      .select("id, owner_id, settings")
      .in("id", [...new Set([...listsByItem.values()].flat())]);
    if (error) throw error;
    const hiding = (registries ?? []).filter((list) => reservationsHiddenFrom(list, ownerId));
    const [lists, eventReveals] = await Promise.all([
      Promise.all(
        hiding.map(async (list) => {
          const [revealedThrough, events] = await Promise.all([
            getGiftsRevealedThrough(list.id as string),
            getEventsForReveal(list.id as string),
          ]);
          return { id: list.id as string, revealedThrough, events };
        }),
      ),
      eventRevealsFor(gifts),
    ]);
    const throughByItem = new Map(
      [...listsByItem].map(([itemId, on]) => [
        itemId,
        revealedThroughAcrossLists(lists.filter((list) => on.includes(list.id))),
      ]),
    );
    return { ownerId, throughByItem, eventReveals };
  } catch (error) {
    console.error("[reveal] Failed to load what's revealed:", error);
    return { ownerId, throughByItem: new Map(), eventReveals: new Map() };
  }
}

/**
 * The gifts already revealed to the owner on these items, by item id. Pass
 * items whose gifts are hidden from them (itemsHiddenFromOwner). For pages that
 * show an item once, whichever list hides it: the Saved tab, the owner's guest
 * view and the preview on an invitation. The same rule as the list's own page
 * and its card (loadItemReveals). When the gifts can't be read, none are
 * revealed.
 */
export async function revealedGiftsOnItems(itemIds: string[], ownerId: string): Promise<Map<string, RevealedGift[]>> {
  const result = new Map<string, RevealedGift[]>();
  const ids = [...new Set(itemIds)];
  if (ids.length === 0) return result;
  const { data, error } = await supabaseAdmin
    .from("purchases")
    .select(REVEALED_GIFT_COLUMNS)
    .in("registry_item_id", ids)
    .neq("status", "cancelled");
  if (error) {
    console.error("[reveal] Failed to load revealed gifts:", error);
    return result;
  }
  const gifts = (data ?? []) as RevealedGift[];
  const given = [...new Set(gifts.map((gift) => gift.registry_item_id as string))];
  const reveals = await loadItemReveals(given, gifts, ownerId);
  for (const itemId of given) {
    const own = gifts.filter((gift) => gift.registry_item_id === itemId);
    result.set(itemId, revealedItemGifts(itemId, own, reveals));
  }
  return result;
}

/**
 * The gifts already revealed to the owner on one list's gift funds, by fund
 * id. A fund is on one list, so only that list's reveals count, as in
 * gift_hidden_from_owner in the database.
 */
export async function revealedGiftsOnFunds(
  fundIds: string[],
  registryId: string,
  ownerId: string,
): Promise<Map<string, RevealedGift[]>> {
  const result = new Map<string, RevealedGift[]>();
  if (fundIds.length === 0) return result;
  const { data, error } = await supabaseAdmin
    .from("purchases")
    .select(REVEALED_GIFT_COLUMNS)
    .in("cash_fund_id", fundIds)
    .neq("status", "cancelled");
  if (error) {
    console.error("[reveal] Failed to load revealed gifts to funds:", error);
    return result;
  }
  const gifts = (data ?? []) as RevealedGift[];
  if (gifts.length === 0) return result;
  const [through, eventReveals] = await Promise.all([getGiftsRevealedThrough(registryId), eventRevealsFor(gifts)]);
  const throughByItem = new Map(fundIds.map((id) => [id, through]));
  for (const fundId of fundIds) {
    const own = gifts.filter((gift) => gift.cash_fund_id === fundId);
    result.set(fundId, revealedItemGifts(fundId, own, { ownerId, throughByItem, eventReveals }));
  }
  return result;
}
