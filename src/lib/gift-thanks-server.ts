// Server-only: reading thank-yous and the gifts they're for
// (src/lib/gift-thanks.ts). Sending is in src/lib/actions/gift-thanks.ts.

import { honoreeDisplayName, midSentence } from "@/lib/registry-copy";
import { absoluteUrl, giftListId } from "@/lib/gift-reservations-server";
import { giftShownToManager } from "@/lib/gift-shown-server";
import { canThankGift, type GiftThanks } from "@/lib/gift-thanks";
import { isUuid } from "@/lib/extension";
import { isRegistryManager } from "@/lib/extension-server";
import { listsForItems } from "@/lib/list-items";
import { supabaseAdmin } from "@/lib/supabase-admin";

/** Ids go in the query's address, so a long list is read in parts. */
const CHUNK = 100;

/**
 * The thank-yous sent for these gifts, by gift. Only pass gifts the viewer may
 * see. Empty when they couldn't be read, such as before the migration has run.
 */
export async function loadGiftThanks(purchaseIds: string[], viewerId: string | null): Promise<Map<string, GiftThanks>> {
  const ids = [...new Set(purchaseIds)];
  const chunks = Array.from({ length: Math.ceil(ids.length / CHUNK) }, (_, i) => ids.slice(i * CHUNK, (i + 1) * CHUNK));
  const reads = await Promise.all(
    chunks.map((part) =>
      supabaseAdmin.from("gift_thanks").select("purchase_id, author_id, name, body, created_at").in("purchase_id", part),
    ),
  );
  const thanks = new Map<string, GiftThanks>();
  for (const { data, error } of reads) {
    if (error) {
      // 42P01 and PGRST205: the table isn't there yet.
      if (error.code !== "42P01" && error.code !== "PGRST205") console.error("[gift thanks] Failed to load:", error);
      continue;
    }
    for (const row of data ?? []) {
      thanks.set(row.purchase_id as string, {
        name: row.name as string,
        body: row.body as string | null,
        created_at: row.created_at as string,
        mine: Boolean(viewerId) && row.author_id === viewerId,
      });
    }
  }
  return thanks;
}

/** A gift its giver can be thanked for, with what the email says. */
export interface GiftToThank {
  id: string;
  giverName: string;
  giverEmail: string;
  giftTitle: string;
  imageUrl: string | null;
  quantity: number;
  /** What the giver wrote with the gift. */
  giftMessage: string | null;
  /** The list, when its name and link can go to a guest: null for a private one. */
  list: { title: string; slug: string } | null;
  /** Who the email is from. */
  senderName: string;
  /** A manager marked the gift: the giver didn't give it through Regibee. */
  recorded: boolean;
}

/**
 * The gift, when this account manages the list, can see the gift there and
 * can thank whoever gave it. Null otherwise, without saying why.
 */
export async function giftToThank(
  purchaseId: string,
  registryId: string,
  user: { id: string },
): Promise<GiftToThank | null> {
  if (!isUuid(purchaseId) || !isUuid(registryId) || !(await isRegistryManager(user.id, registryId))) return null;

  const { data: gift } = await supabaseAdmin
    .from("purchases")
    .select(
      "id, registry_item_id, cash_fund_id, buyer_name, buyer_email, quantity, message, status, hide_giver, created_at, recorded_by, event_guest_id, given_on_list",
    )
    .eq("id", purchaseId)
    .maybeSingle();
  if (!gift || !canThankGift(gift)) return null;
  const recorded = Boolean(gift.recorded_by);

  const itemId = gift.registry_item_id as string | null;
  const [{ data: item }, { data: fund }, lists, { data: registry }, { data: profile }] = await Promise.all([
    itemId
      ? supabaseAdmin.from("registry_items").select("title, image_url").eq("id", itemId).maybeSingle()
      : Promise.resolve({ data: null }),
    gift.cash_fund_id
      ? supabaseAdmin.from("cash_funds").select("title, registry_id").eq("id", gift.cash_fund_id).maybeSingle()
      : Promise.resolve({ data: null }),
    // The item can be on this list through a placement (src/lib/list-items.ts).
    itemId ? listsForItems([itemId]).then((byItem) => byItem.get(itemId) ?? []) : Promise.resolve([] as string[]),
    supabaseAdmin
      .from("registries")
      .select("id, owner_id, settings, honoree_names, parent_names")
      .eq("id", registryId)
      .maybeSingle(),
    supabaseAdmin.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
  ]);
  const onList = fund ? [fund.registry_id as string] : lists;
  if (!registry || !(item || fund) || !onList.includes(registryId)) return null;
  const { shown } = await giftShownToManager({ gift, registry, lists, userId: user.id });
  if (!shown) return null;

  // The list the giver knows, as in the other emails about their gift.
  const givenOn = itemId ? await giftListId(itemId, gift.given_on_list as string | null) : registryId;
  const { data: list } = givenOn
    ? await supabaseAdmin.from("registries").select("title, slug, is_private").eq("id", givenOn).maybeSingle()
    : { data: null };

  return {
    id: gift.id as string,
    giverName: gift.buyer_name as string,
    giverEmail: (gift.buyer_email as string).trim(),
    giftTitle: (item?.title ?? fund?.title) as string,
    imageUrl: absoluteUrl(item?.image_url as string | null | undefined),
    quantity: (gift.quantity as number | null) ?? 1,
    // A marked gift's message is the manager's own note, not the giver's words.
    giftMessage: recorded ? null : (gift.message as string | null)?.trim() || null,
    list: list && !list.is_private ? { title: list.title as string, slug: list.slug as string } : null,
    senderName: ((profile?.full_name as string | null)?.trim() || midSentence(honoreeDisplayName(registry))).slice(0, 100),
    recorded,
  };
}
