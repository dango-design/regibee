"use server";

// How much a list's owner sees of what's been reserved (GiftVisibility in
// src/lib/gifts.ts), on the list's Settings page on the website and in the
// phone app. While an event that hides gifts holds the list
// (src/lib/event-holds-server.ts), choosing to see gifts asks first, and the
// event's other hosts are emailed once the owner confirms.

import { revalidatePath } from "next/cache";
import { createClient } from "@/utils/supabase/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { isUuid } from "@/lib/extension";
import { holdEventsFor } from "@/lib/event-holds-server";
import { notifyHostsGiftsShown } from "@/lib/email";
import { displayName } from "@/lib/profile-link";
import {
  GIFT_VISIBILITIES,
  giftVisibility,
  readReservationPrivacy,
  settingsWithEventHold,
  settingsWithOverride,
  settingsWithVisibility,
  type GiftVisibility,
  type GiftVisibilityState,
} from "@/lib/gifts";

async function signedInManager(registryId: string) {
  if (!isUuid(registryId)) return { error: "List not found" } as const;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" } as const;
  const [{ data: registry }, { data: manager }] = await Promise.all([
    supabaseAdmin.from("registries").select("id, title, owner_id, registry_type, settings").eq("id", registryId).maybeSingle(),
    supabaseAdmin.from("registry_managers").select("role").eq("registry_id", registryId).eq("user_id", user.id).maybeSingle(),
  ]);
  if (!registry || (registry.owner_id !== user.id && !manager)) return { error: "List not found" } as const;
  return { registry, user } as const;
}

/** The list's level and any event holding it, for its Settings page. */
export async function loadGiftVisibility(registryId: string): Promise<{ error: string } | { state: GiftVisibilityState }> {
  const found = await signedInManager(registryId);
  if ("error" in found) return { error: found.error ?? "List not found" };
  const { registry, user } = found;
  const privacy = readReservationPrivacy(registry.settings);
  const events = privacy.for_child ? [] : await holdEventsFor(registry.id, registry.owner_id as string);
  return {
    state: {
      level: giftVisibility(registry.settings),
      forChild: Boolean(privacy.for_child),
      isOwner: registry.owner_id === user.id,
      hold:
        events.length > 0
          ? {
              before: privacy.event_hold?.before ?? giftVisibility(registry.settings),
              overridden: Boolean(privacy.event_hold?.overridden_at),
              events: events.map(({ title, event_date, hosts }) => ({ title, event_date, hosts })),
            }
          : null,
    },
  };
}

/**
 * Saves the owner's choice. While events hold the list, choosing to see more
 * than "Hidden" needs `confirmed`, the answer to the warning: without it,
 * nothing changes and the answer says to ask. Confirming emails the events'
 * other hosts, once per hold.
 */
export async function setGiftVisibility(
  registryId: string,
  level: GiftVisibility,
  options: { confirmed?: boolean } = {},
): Promise<{ error: string } | { success: true; level: GiftVisibility } | { needsConfirm: true }> {
  if (!GIFT_VISIBILITIES.includes(level)) return { error: "Pick one of the choices." };
  const found = await signedInManager(registryId);
  if ("error" in found) return { error: found.error ?? "List not found" };
  const { registry, user } = found;
  if (registry.owner_id !== user.id) return { error: "Only the list's owner can change this." };
  const privacy = readReservationPrivacy(registry.settings);
  if (privacy.for_child) return { error: "A list you manage for someone else always shows what's been reserved." };

  const now = new Date();
  const events = await holdEventsFor(registry.id, user.id, now);
  let settings: Record<string, unknown>;
  let tellHosts = false;
  if (events.length > 0 && level !== "hidden") {
    if (!options.confirmed) return { needsConfirm: true };
    tellHosts = !privacy.event_hold?.overridden_at;
    // A hold the hourly job hasn't saved yet starts now, so the job doesn't hide the list again.
    const held = privacy.event_hold
      ? registry.settings
      : (settingsWithEventHold(
          registry as { registry_type: string | null; settings: unknown },
          events.map((e) => e.id),
          now,
        ) ?? registry.settings);
    settings = settingsWithOverride(held, level, now);
  } else if (events.length > 0) {
    // Back to hidden during the events: the hold carries on as before.
    const next = settingsWithVisibility(registry.settings, "hidden", "event", now);
    const hold = privacy.event_hold;
    settings = next;
    if (hold) {
      const { overridden_at: _overridden, ...rest } = hold;
      settings.event_hold = rest;
    }
  } else {
    // No event holds it now: the owner's choice ends any hold waiting to end.
    settings = settingsWithVisibility(registry.settings, level, "owner", now);
    delete settings.event_hold;
  }

  const { error } = await supabaseAdmin.from("registries").update({ settings }).eq("id", registry.id);
  if (error) return { error: "That didn't save. Try again." };

  if (tellHosts && level !== "hidden") {
    const { data: profile } = await supabaseAdmin.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
    const ownerName = displayName((profile ?? { full_name: null }) as { full_name: string | null });
    await Promise.all(
      events
        .filter((event) => event.hostIds.length > 0)
        .map((event) =>
          notifyHostsGiftsShown({
            hostIds: event.hostIds,
            ownerName,
            registryTitle: registry.title as string,
            eventTitle: event.title,
            level,
          }),
        ),
    );
  }

  revalidatePath("/dashboard");
  revalidatePath(`/dashboard/registry/${registry.id}`);
  revalidatePath(`/dashboard/registry/${registry.id}/settings`);
  return { success: true, level };
}
