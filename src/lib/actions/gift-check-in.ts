"use server";

// The gift check-in (src/lib/gift-checkin.ts). A list's owner answers it on
// the list's page, on the website or in the phone app: "Show gifts" reveals
// what's been reserved so far, and "Not now" asks again in 6 months.

import { revalidatePath } from "next/cache";
import { createClient } from "@/utils/supabase/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getEventsForReveal } from "@/lib/events-server";
import { reservationsHiddenFrom } from "@/lib/gifts";
import { CHECK_IN_SETTING } from "@/lib/gift-checkin";
import { isUuid } from "@/lib/extension";
import { formatRevealDate, nextReveal } from "@/lib/reveal";

type Result = { error: string } | { success: true };

type OwnList = { registry: { id: string; owner_id: string; settings: unknown }; error?: undefined } | { error: string };

/** The list, when the signed-in account owns it and it hides what's been reserved from them. */
async function ownHidingList(registryId: string): Promise<OwnList> {
  if (!isUuid(registryId)) return { error: "List not found" } as const;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" } as const;
  const { data: registry } = await supabaseAdmin
    .from("registries")
    .select("id, owner_id, settings")
    .eq("id", registryId)
    .maybeSingle();
  if (!registry || registry.owner_id !== user.id) return { error: "Only the list's owner can do this." } as const;
  if (!reservationsHiddenFrom(registry, user.id)) return { error: "You already see what's been reserved." } as const;
  return { registry };
}

/** Saves when the owner answered, so the next check-in is 6 months away. */
async function saveAnswer(registry: { id: string; settings: unknown }, at: string) {
  const settings = { ...((registry.settings as Record<string, unknown> | null) ?? {}), [CHECK_IN_SETTING]: at };
  return supabaseAdmin.from("registries").update({ settings }).eq("id", registry.id);
}

function revalidate(registryId: string) {
  revalidatePath("/dashboard");
  revalidatePath(`/dashboard/registry/${registryId}`);
}

/**
 * "Show gifts": reveals every gift reserved on the list before now, as the
 * day after an event does. It's saved in gift_reveals with no event, which
 * gifts_revealed_through counts. It waits while an event the list is on
 * hasn't revealed its gifts yet, so it never gives away that event's gifts.
 */
export async function showHiddenGifts(registryId: string): Promise<Result> {
  const found = await ownHidingList(registryId);
  if (found.error !== undefined) return { error: found.error };
  const { registry } = found;

  const coming = nextReveal(await getEventsForReveal(registry.id));
  if (coming) {
    const today = new Date().toISOString().slice(0, 10);
    return { error: `Gifts show on ${formatRevealDate(coming.date, today)}, the day after ${coming.event.title}.` };
  }

  const now = new Date().toISOString();
  const { error } = await supabaseAdmin
    .from("gift_reveals")
    .insert({ registry_id: registry.id, event_id: null, revealed_at: now });
  if (error) {
    console.error("[check-in] Failed to save a reveal:", error);
    return { error: "That didn't work. Try again." };
  }
  const { error: saveError } = await saveAnswer(registry, now);
  if (saveError) console.error("[check-in] Failed to save the answer:", saveError);
  revalidate(registry.id);
  return { success: true };
}

/** "Not now": asks again in 6 months. */
export async function dismissGiftCheckIn(registryId: string): Promise<Result> {
  const found = await ownHidingList(registryId);
  if (found.error !== undefined) return { error: found.error };
  const { error } = await saveAnswer(found.registry, new Date().toISOString());
  if (error) return { error: "That didn't work. Try again." };
  revalidate(found.registry.id);
  return { success: true };
}
