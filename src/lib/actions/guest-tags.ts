"use server";

import { revalidatePath } from "next/cache";
import { requireAccount } from "@/lib/require-account";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { NOT_YOUR_GUEST_ERROR, canAddGuests, canManageGuests, roleError } from "@/lib/event-host-roles";
import { getEventForManager, guestsHostCanChange } from "@/lib/events-server";
import { MAX_GUESTS_PER_EVENT } from "@/lib/events";
import { ensureEventTags } from "@/lib/guest-tags-server";
import { cleanTagName, findTag, tagNameProblem, type GuestTag } from "@/lib/guest-tags";

// Guest tags (src/lib/guest-tags.ts): a host tags guests, and renames or
// deletes a tag for the whole event. Hosts who manage guests can do all of it,
// and a co-host who can only add guests can tag the ones they added. Guests never see their tags, so nothing here emails anyone,
// changes the invitation, or tells PostHog.

type Result<T = object> = ({ error: null } & T) | { error: string };

const UUID = /^[0-9a-f-]{36}$/i;

/** With `guestIds`, for tagging those guests. Without, for changing the event's tags. */
async function requireHost(eventId: string, guestIds?: unknown) {
  const { user, error } = await requireAccount();
  if (error || !user) return { error: error ?? "You need an account to do this." } as const;
  const found = await getEventForManager(eventId, user.id);
  if (!found) return { error: "That event wasn't found, or you can't manage it." } as const;
  // A co-host who can only view sees tags but can't change them.
  if (guestIds === undefined ? !canManageGuests(found.role) : !canAddGuests(found.role)) {
    return { error: roleError(found.role) } as const;
  }
  if (Array.isArray(guestIds)) {
    const canChange = await guestsHostCanChange(eventId, found.role, user.id);
    if (!guestIds.every(canChange)) return { error: NOT_YOUR_GUEST_ERROR } as const;
  }
  return { error: null, event: found.event } as const;
}

async function eventTags(eventId: string): Promise<GuestTag[]> {
  const { data } = await supabaseAdmin.from("event_tags").select("id, name").eq("event_id", eventId);
  return (data || []) as GuestTag[];
}

/** The ids given that are this event's guests. Requests to join aren't guests yet. */
async function eventGuestIds(eventId: string, guestIds: unknown): Promise<string[] | null> {
  if (!Array.isArray(guestIds)) return null;
  const ids = [...new Set(guestIds.filter((id): id is string => typeof id === "string" && UUID.test(id)))];
  if (ids.length === 0 || ids.length > MAX_GUESTS_PER_EVENT) return null;
  const { data } = await supabaseAdmin
    .from("event_guests")
    .select("id")
    .eq("event_id", eventId)
    .in("id", ids)
    .not("rsvp_status", "in", "(requested,declined)");
  const found = (data || []).map((row) => row.id as string);
  return found.length > 0 ? found : null;
}

function revalidateHostPage(eventId: string) {
  revalidatePath(`/dashboard/events/${eventId}`);
}

/**
 * Puts a tag on one or more guests. The tag is the event's tag with that
 * name, whatever its capitals, or a new one. Guests who already have it keep
 * it once.
 */
export async function tagGuests(
  eventId: string,
  guestIds: string[],
  name: string,
): Promise<Result<{ tag: GuestTag; tagged: number }>> {
  const access = await requireHost(eventId, guestIds ?? null);
  if (access.error !== null) return { error: access.error };
  const clean = cleanTagName(name);
  if (!clean) return { error: "Type a name for the tag." };
  const ids = await eventGuestIds(eventId, guestIds);
  if (!ids) return { error: "Choose guests on this event." };

  const tags = await eventTags(eventId);
  let tag = findTag(tags, clean);
  if (!tag) {
    const problem = tagNameProblem(tags, clean);
    if (problem) return { error: problem };
    tag = (await ensureEventTags(eventId, [clean])).get(clean.toLowerCase());
    if (!tag) return { error: "The tag wasn't added. Try again." };
  }
  const chosen = tag;
  const { error } = await supabaseAdmin
    .from("event_guest_tags")
    .upsert(
      ids.map((guestId) => ({ guest_id: guestId, tag_id: chosen.id, event_id: eventId })),
      { onConflict: "guest_id,tag_id", ignoreDuplicates: true },
    );
  if (error) {
    console.error("[guest-tags] Failed to tag guests:", error);
    return { error: "The tag wasn't added. Try again." };
  }
  revalidateHostPage(eventId);
  return { error: null, tag: chosen, tagged: ids.length };
}

/** Takes a tag off one or more guests. The tag stays on the event. */
export async function untagGuests(eventId: string, guestIds: string[], tagId: string): Promise<Result> {
  const access = await requireHost(eventId, guestIds ?? null);
  if (access.error !== null) return { error: access.error };
  if (typeof tagId !== "string" || !UUID.test(tagId)) return { error: "That tag wasn't found." };
  const ids = await eventGuestIds(eventId, guestIds);
  if (!ids) return { error: "Choose guests on this event." };
  const { error } = await supabaseAdmin
    .from("event_guest_tags")
    .delete()
    .eq("event_id", eventId)
    .eq("tag_id", tagId)
    .in("guest_id", ids);
  if (error) {
    console.error("[guest-tags] Failed to untag guests:", error);
    return { error: "The tag wasn't taken off. Try again." };
  }
  revalidateHostPage(eventId);
  return { error: null };
}

/** Renames a tag for every guest who has it. */
export async function renameGuestTag(eventId: string, tagId: string, name: string): Promise<Result<{ tag: GuestTag }>> {
  const access = await requireHost(eventId);
  if (access.error !== null) return { error: access.error };
  const tags = await eventTags(eventId);
  if (!tags.some((tag) => tag.id === tagId)) return { error: "That tag wasn't found." };
  const problem = tagNameProblem(tags, name ?? "", tagId);
  if (problem) return { error: problem };
  const clean = cleanTagName(name) as string;
  const { error } = await supabaseAdmin.from("event_tags").update({ name: clean }).eq("id", tagId).eq("event_id", eventId);
  if (error) {
    console.error("[guest-tags] Failed to rename a tag:", error);
    return { error: "The tag wasn't renamed. Try again." };
  }
  revalidateHostPage(eventId);
  return { error: null, tag: { id: tagId, name: clean } };
}

/** Deletes a tag from the event, and from every guest who had it. The guests stay. */
export async function deleteGuestTag(eventId: string, tagId: string): Promise<Result> {
  const access = await requireHost(eventId);
  if (access.error !== null) return { error: access.error };
  if (typeof tagId !== "string" || !UUID.test(tagId)) return { error: "That tag wasn't found." };
  const { error } = await supabaseAdmin.from("event_tags").delete().eq("id", tagId).eq("event_id", eventId);
  if (error) {
    console.error("[guest-tags] Failed to delete a tag:", error);
    return { error: "The tag wasn't deleted. Try again." };
  }
  revalidateHostPage(eventId);
  return { error: null };
}
