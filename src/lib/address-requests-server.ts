import { supabaseAdmin } from "@/lib/supabase-admin";
import { getBlockState } from "@/lib/follows";
import { honoreeDisplayName } from "@/lib/registry-copy";
import type { AddressRequestStatus } from "@/lib/address-requests";
import type { DashboardAddressRequest } from "@/lib/dashboard-page-types";
import type { RegistrySettings } from "@/lib/types";

// Server only. Reads guests' requests for a list owner's address (see "Asking
// for an address" in CLAUDE.md). Only the list's owner may see one.

export interface AddressRequest {
  id: string;
  name: string;
  email: string;
  status: AddressRequestStatus;
  list: {
    title: string;
    slug: string;
    isPrivate: boolean;
    /** The owner's name as the list shows it. */
    ownerName: string;
  };
}

interface RequestRow {
  id: string;
  name: string;
  email: string;
  status: AddressRequestStatus;
  registries: {
    owner_id: string;
    title: string;
    slug: string;
    is_private: boolean;
    honoree_names: string | null;
    parent_names: string | null;
  } | null;
}

/** One request, when `ownerId` owns the list it's about. Null otherwise. */
export async function getAddressRequest(id: string, ownerId: string): Promise<AddressRequest | null> {
  const { data, error } = await supabaseAdmin
    .from("address_requests")
    .select("id, name, email, status, registries!inner(owner_id, title, slug, is_private, honoree_names, parent_names)")
    .eq("id", id)
    .eq("registries.owner_id", ownerId)
    .maybeSingle();
  if (error) throw error;
  const row = data as unknown as RequestRow | null;
  if (!row?.registries || row.registries.owner_id !== ownerId) return null;
  const { registries: list } = row;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    status: row.status,
    list: {
      title: list.title,
      slug: list.slug,
      isPrivate: list.is_private,
      ownerName: honoreeDisplayName(list),
    },
  };
}

/**
 * Requests waiting for the owner's answer, newest first, for "Needs you" on
 * Home. A failure leaves them out rather than failing Home.
 */
export async function loadOpenAddressRequests(ownerId: string): Promise<DashboardAddressRequest[]> {
  const { data, error } = await supabaseAdmin
    .from("address_requests")
    .select("id, name, registries!inner(owner_id, title)")
    .eq("registries.owner_id", ownerId)
    .eq("status", "open")
    .order("asked_at", { ascending: false })
    .limit(5);
  if (error) {
    console.error("[address requests] Failed to load open requests:", error);
    return [];
  }
  return (data as unknown as { id: string; name: string; registries: { title: string } }[]).map((row) => ({
    id: row.id,
    name: row.name,
    listTitle: row.registries.title,
  }));
}

/** The address saved on the account, or null. */
export async function getSavedAddress(userId: string): Promise<string | null> {
  const { data, error } = await supabaseAdmin.from("profiles").select("shipping_address").eq("id", userId).maybeSingle();
  if (error) {
    console.error("[address requests] Failed to read the saved address:", error);
    return null;
  }
  return (data?.shipping_address as string | null)?.trim() || null;
}

/**
 * What fills in the answer for an owner with no saved address: the address on
 * their newest other list that has one. A list kept for someone else is
 * skipped, since its address may be that person's.
 */
export async function addressFromOwnLists(userId: string): Promise<string | null> {
  const { data } = await supabaseAdmin
    .from("registries")
    .select("settings")
    .eq("owner_id", userId)
    .order("created_at", { ascending: false });
  for (const { settings } of (data ?? []) as { settings: RegistrySettings | null }[]) {
    const address = settings?.shipping_address?.trim();
    if (address && !settings?.for_child) return address;
  }
  return null;
}

/** Whether the owner blocked whoever is asking, or the other way around. */
export async function askerIsBlocked(ownerId: string, askerId: string | null, email: string): Promise<boolean> {
  const { data: accountId } = await supabaseAdmin.rpc("account_id_for_email", { p_email: email });
  const askers = new Set([askerId, accountId as string | null].filter((id): id is string => Boolean(id) && id !== ownerId));
  const blocks = await Promise.all([...askers].map((id) => getBlockState(ownerId, id)));
  return blocks.some((block) => block.blockedOther || block.blockedByOther);
}
