// What the pages behind an emailed or shared link show, for the website's
// pages and the phone app's screens (through /api/app/data). What each one
// returns is in src/lib/invite-page-types.ts.
//
// They read with the service-role client, filtered by the secret token in
// the link, and anyone with the link can open them, signed in or not, as on
// the website. Accepting needs an account, which the actions check. An
// address request is different: its link alone shows nothing, and only the
// list's owner sees who asked.

import { anySuspended, isSuspended } from "@/lib/suspensions-server";
import { cache } from "react";
import { addressFromOwnLists, getAddressRequest, getSavedAddress } from "@/lib/address-requests-server";
import { readCoHostRole } from "@/lib/event-host-roles";
import type { EventDetails, EventType } from "@/lib/events";
import { isUuid } from "@/lib/extension";
import { getFollowInvite } from "@/lib/follow-invites";
import { getFollowStatus } from "@/lib/follows";
import type {
  AddressRequestPage,
  EventCoverData,
  FollowInvitePage,
  HostInvitePage,
  InvitePerson,
  ListRequestPage,
  ManagerInvitePage,
} from "@/lib/invite-page-types";
import { getInviter } from "@/lib/inviters-server";
import { listLook } from "@/lib/list-look";
import { occasionFor } from "@/lib/occasions";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getViewer } from "@/lib/viewer";

type Inviter = Awaited<ReturnType<typeof getInviter>>;

function person(inviter: Inviter, fallback: string): InvitePerson {
  return {
    name: inviter?.name || fallback,
    photoUrl: inviter?.photoUrl ?? null,
    header: inviter ? { color: inviter.header.color.id, pattern: inviter.header.pattern.id } : null,
  };
}

// ── Helping manage a list ────────────────────────────────────

/** The invite with this token. Cached, since the page's metadata reads it too. */
export const findManagerInvite = cache(async (token: string) => {
  const { data } = await supabaseAdmin
    .from("registry_invites")
    .select("id, registry_id, invited_by, email, max_uses, use_count, expires_at")
    .eq("token", token)
    .maybeSingle();
  // A link from a suspended account opens nothing (see "Support actions" in
  // .claude/rules/support-view.md).
  if (data && (await isSuspended(data.invited_by as string))) return null;
  return data;
});

export const findInvitedList = cache(async (id: string) => {
  // `header` and `design` take only the list's look out of the settings,
  // which also hold the owner's address.
  const { data } = await supabaseAdmin
    .from("registries")
    .select("id, slug, title, registry_type, event_type, photo_url, is_private, header:settings->header, design:settings->design")
    .eq("id", id)
    .maybeSingle();
  return data as {
    id: string;
    slug: string;
    title: string;
    registry_type: string | null;
    event_type: string | null;
    photo_url: string | null;
    is_private: boolean | null;
    header: unknown;
    design: unknown;
  } | null;
});

type ManagerInvite = NonNullable<Awaited<ReturnType<typeof findManagerInvite>>>;

export function inviteExpired(invite: Pick<ManagerInvite, "expires_at">) {
  return new Date(invite.expires_at) < new Date();
}

export function inviteUsedUp(invite: Pick<ManagerInvite, "max_uses" | "use_count">) {
  return invite.max_uses !== null && invite.use_count >= invite.max_uses;
}

export async function loadManagerInvite(token: string): Promise<ManagerInvitePage> {
  const invite = await findManagerInvite(token);
  if (!invite) return { status: "invalid" };

  // Guests who reserved a gift have an anonymous session. That isn't an
  // account, so they count as signed out here and get the sign-in links.
  const [user, registry, inviter] = await Promise.all([
    getViewer(),
    findInvitedList(invite.registry_id),
    getInviter(invite.invited_by),
  ]);
  const listTitle = registry?.title || "a registry";
  // "Maya invited you": the person who sent the invite, not who the list is
  // for. `ownerName` keeps its name for older app builds.
  const ownerName = inviter?.name || "Someone";
  const look = registry ? listLook({ ...registry, settings: { header: registry.header, design: registry.design } }) : null;

  // Someone who already manages the registry doesn't need the invite. The
  // dashboard accepts emailed invites for the signed-in address, which uses
  // up a one-use invite before the person clicks the link in the email. So
  // check this before the expiry and use count.
  const { data: membership } = user
    ? await supabaseAdmin
        .from("registry_managers")
        .select("role")
        .eq("registry_id", invite.registry_id)
        .eq("user_id", user.id)
        .maybeSingle()
    : { data: null };
  if (membership) {
    return { status: membership.role === "owner" ? "owner" : "manager", registryId: invite.registry_id, listTitle, look };
  }

  if (inviteExpired(invite)) return { status: "expired", ownerName };
  if (inviteUsedUp(invite)) return { status: "used", ownerName };
  return { status: "open", signedIn: Boolean(user), ownerName, listTitle, look, inviter: person(inviter, ownerName) };
}

// ── Co-hosting an event ──────────────────────────────────────

/** What an event's cover needs (EventCover in src/components/invite-card.tsx), with its id for its picture. */
const EVENT_COVER_COLUMNS =
  "id, slug, title, hosted_by, event_date, event_type, image_url, theme_color, header_pattern, title_font, design";

/**
 * Whether a host's link to this event comes from a suspended account: the
 * host who sent it, or the event's owner. Then it opens nothing (see "Support
 * actions" in .claude/rules/support-view.md).
 */
async function eventFromSuspended(eventId: string, sentBy: string): Promise<boolean> {
  const { data } = await supabaseAdmin.from("events").select("owner_id").eq("id", eventId).maybeSingle();
  return anySuspended([sentBy, data?.owner_id as string | undefined]);
}

/** Only what the cover draws: not the event's id, or who hosts it. */
function coverOf(event: EventDetails): EventCoverData {
  const { title, event_date, event_type, image_url, theme_color, header_pattern, title_font, design } = event;
  return { title, event_date, event_type, image_url, theme_color, header_pattern, title_font, design };
}

/** The invitation and its event, while it can still be accepted. */
export const findHostInvite = cache(async (token: string) => {
  const { data: invite } = await supabaseAdmin
    .from("event_host_invites")
    .select("event_id, invited_by, expires_at, role")
    .eq("token", token)
    .maybeSingle();
  if (!invite || Date.parse(invite.expires_at) < Date.now()) return null;
  const { data: event } = await supabaseAdmin.from("events").select(EVENT_COVER_COLUMNS).eq("id", invite.event_id).maybeSingle();
  if (!event || (await eventFromSuspended(invite.event_id as string, invite.invited_by as string))) return null;
  return { invite, event: event as unknown as EventDetails };
});

export async function loadHostInvite(token: string): Promise<HostInvitePage> {
  const [found, viewer] = await Promise.all([findHostInvite(token), getViewer()]);
  if (!found) return { status: "expired" };
  const { invite, event } = found;
  return {
    status: "open",
    signedIn: Boolean(viewer),
    event: coverOf(event),
    inviter: person(await getInviter(invite.invited_by), "Someone"),
    viewOnly: readCoHostRole(invite.role) === "view",
    role: readCoHostRole(invite.role),
  };
}

// ── Letting someone follow you ───────────────────────────────

export async function loadFollowInvite(token: string): Promise<FollowInvitePage> {
  const [invite, viewer] = await Promise.all([getFollowInvite(token), getViewer()]);

  let view: FollowInvitePage["view"];
  if (!invite) view = "invalid";
  else if (invite.status === "used") view = "answered";
  else if (invite.status === "expired") view = "expired";
  else if (!viewer) view = "signed-out";
  else if (viewer.id === invite.inviterId) view = "own";
  else view = "open";

  // After saying yes, the page offers to follow the inviter back, unless the
  // viewer already does.
  const followingInviter =
    view === "open" && viewer && invite ? await getFollowStatus(viewer.id, invite.inviterId) : null;
  const inviter = await getInviter(invite?.inviterId);
  return {
    view,
    signedIn: Boolean(viewer),
    inviter: invite ? { public_id: invite.inviter.public_id, full_name: invite.inviter.full_name } : null,
    inviterPhotoUrl: inviter?.photoUrl ?? null,
    inviterHeader: person(inviter, "").header,
    followingInviter,
  };
}

// ── Making a list for an event ───────────────────────────────

export const findListRequest = cache(async (token: string) => {
  const { data: request } = await supabaseAdmin
    .from("event_list_requests")
    .select("event_id, requested_by, name, registry_id, fulfilled_at")
    .eq("token", token)
    .maybeSingle();
  if (!request) return null;
  const { data: event } = await supabaseAdmin.from("events").select(EVENT_COVER_COLUMNS).eq("id", request.event_id).maybeSingle();
  if (!event || (await eventFromSuspended(request.event_id as string, request.requested_by as string))) return null;
  return { request, event: event as unknown as EventDetails };
});

export async function loadListRequest(token: string): Promise<ListRequestPage> {
  const [found, viewer] = await Promise.all([findListRequest(token), getViewer()]);
  if (!found) return { status: "gone" };
  const { request, event } = found;
  return {
    status: request.fulfilled_at ? "done" : "open",
    signedIn: Boolean(viewer),
    event: coverOf(event),
    eventSlug: event.slug,
    host: person(await getInviter(request.requested_by), "Your host"),
    noun: occasionFor(event.event_type as EventType).list.noun,
  };
}

// ── Sending a guest your address ─────────────────────────────

/** Only the list's owner sees who asked and can answer, so the link alone shows nothing. */
export async function loadAddressRequest(id: string): Promise<AddressRequestPage> {
  const viewer = await getViewer();
  const request = viewer && isUuid(id) ? await getAddressRequest(id, viewer.id) : null;
  if (!viewer || !request) return { signedIn: Boolean(viewer), request: null };
  const saved = await getSavedAddress(viewer.id);
  return {
    signedIn: true,
    request: {
      id: request.id,
      name: request.name,
      email: request.email,
      status: request.status,
      listTitle: request.list.title,
      address: saved ?? (await addressFromOwnLists(viewer.id)) ?? "",
      saved: Boolean(saved),
    },
  };
}
