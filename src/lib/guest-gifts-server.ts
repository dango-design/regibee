// Reads what each guest gave through an event's invitation, for the host's
// view of the guest. The rules for what a host may see are in
// src/lib/guest-gifts.ts.
//
// Server-only. It reads with the service-role client and takes a raw user id,
// so call it only with the id of the host whose page it is.

import { supabaseAdmin } from "@/lib/supabase-admin";
import { getGiftsRevealedThrough } from "@/lib/events-server";
import { listsForItems } from "@/lib/list-items";
import { reservationsHiddenFrom } from "@/lib/gifts";
import {
  guestGiftsFor,
  guestGiftsInfo,
  type GiftList,
  type GuestGift,
  type GuestGiftRow,
  type GuestGiftsInfo,
} from "@/lib/guest-gifts";

interface PurchaseRow {
  id: string;
  event_guest_id: string;
  registry_item_id: string | null;
  cash_fund_id: string | null;
  quantity: number | null;
  amount: number | string | null;
  status: string;
  reserved_until: string | null;
  created_at: string;
  hide_giver: boolean | null;
  recorded_by: string | null;
  registry_items: { title: string } | null;
  cash_funds: { title: string; registry_id: string } | null;
}

const NONE = { byGuest: new Map<string, GuestGift[]>(), info: null };

/**
 * Each guest's gifts this host may see, and what the page can say about the
 * rest. On any error it shows no gifts, rather than one it shouldn't.
 */
export async function loadGuestGifts(
  event: { id: string; event_date: string | null },
  eventListIds: string[],
  viewerId: string,
): Promise<{ byGuest: Map<string, GuestGift[]>; info: GuestGiftsInfo | null }> {
  if (eventListIds.length === 0) return NONE;
  try {
    // Each join names its link, since purchases link to more than one table
    // (see "Database changes" in CLAUDE.md).
    const { data, error } = await supabaseAdmin
      .from("purchases")
      .select(
        "id, event_guest_id, registry_item_id, cash_fund_id, quantity, amount, status, reserved_until, created_at, hide_giver, recorded_by, event_guests!event_guest_id!inner(event_id), registry_items!registry_item_id(title), cash_funds!cash_fund_id(title, registry_id)",
      )
      .eq("event_guests.event_id", event.id)
      .neq("status", "cancelled")
      .eq("hide_giver", false);
    if (error) throw error;
    const purchases = (data ?? []) as unknown as PurchaseRow[];

    const listsByItem = await listsForItems(
      purchases.map((p) => p.registry_item_id).filter((id): id is string => Boolean(id)),
    );
    const rows: GuestGiftRow[] = purchases.flatMap((p) => {
      const listIds = p.registry_item_id ? (listsByItem.get(p.registry_item_id) ?? []) : p.cash_funds ? [p.cash_funds.registry_id] : [];
      const title = p.registry_items?.title ?? p.cash_funds?.title;
      if (!title || listIds.length === 0) return [];
      return [{ ...p, title, kind: p.registry_item_id ? "item" : "fund", listIds }] as GuestGiftRow[];
    });

    const listIds = [...new Set([...eventListIds, ...rows.flatMap((r) => r.listIds)])];
    const [{ data: lists, error: listError }, { data: managed, error: managedError }] = await Promise.all([
      supabaseAdmin.from("registries").select("id, owner_id, settings").in("id", listIds),
      supabaseAdmin.from("registry_managers").select("registry_id").eq("user_id", viewerId).in("registry_id", listIds),
    ]);
    if (listError) throw listError;
    if (managedError) throw managedError;
    const allLists = (lists ?? []) as GiftList[];
    const managedIds = new Set([
      ...allLists.filter((l) => l.owner_id === viewerId).map((l) => l.id),
      ...(managed ?? []).map((m) => m.registry_id as string),
    ]);
    const viewer = { id: viewerId, managedIds };

    // When each of the host's hiding lists last revealed its gifts, as on the list's own page.
    const hiding = allLists.filter((l) => reservationsHiddenFrom(l, viewerId, managedIds.has(l.id)));
    const revealedThrough = new Map(
      await Promise.all(hiding.map(async (l) => [l.id, await getGiftsRevealedThrough(l.id)] as const)),
    );

    return {
      byGuest: guestGiftsFor(rows, { viewer, eventListIds, lists: allLists, revealedThrough, eventDate: event.event_date }),
      info: guestGiftsInfo(eventListIds, { viewer, lists: allLists, eventDate: event.event_date }),
    };
  } catch (err) {
    console.error("[guest-gifts] Failed to read guests' gifts:", err instanceof Error ? err.message : err);
    return NONE;
  }
}
