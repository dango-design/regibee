// Deleting an account, for DELETE /api/account (src/app/api/account/route.ts).
// Server only: it uses the service-role client, so every query here is
// filtered by the id of the account being deleted.
//
// Deleting the auth user does most of the work. Every table that points at an
// account does so through public.profiles, and every one of those foreign
// keys cascades: profiles, registries and everything on them (items,
// categories, gift funds, guest suggestions, managers, invites), events and
// their guests, follows both ways, blocks both ways, follow invites and the
// rate-limit rows. Supabase deletes the account's sessions too, which signs
// out the website, the app and the browser extension.
//
// This file adds what the foreign keys don't do:
// - Registries other people help manage are handed over first. The
//   co-manager who joined first becomes the owner, so the registry and its
//   guests' gifts stay for them. If the account then can't be deleted, they're
//   handed back.
// - An item can be on several of the account's lists (src/lib/list-items.ts).
//   It's taken off the lists being deleted first. Otherwise the database could
//   try to move it from one deleted list to another, which fails and stops the
//   whole deletion. An item that's also on a handed-over list moves there and
//   keeps its gifts. One that ends up on two new owners' lists is split, so
//   each has their own (src/lib/split-shared-items.ts).
// - Guests' gift records (purchases) on the deleted registries, with the
//   guests' names, emails and messages, are deleted by id. The database
//   deletes them with their items and funds now
//   (20261116012811_delete_gifts_with_items.sql); this covers a database that
//   hasn't run that file.
// - Group gifts the account organized go with it, but their reservations
//   don't. Each one still collecting is called off as if the organizer had
//   done it: the item is open to gifts again, and everyone who chipped in
//   gets an email.
// - Uploaded photos, invitation pictures and events' albums live in Storage, in folders named
//   for each registry and event, and the profile photo in a folder named for
//   the profile's public id. Those folders are emptied.

import type { AccountDeletionSummary } from "@/lib/account-deletion-summary";
import { EVENT_IMAGES_BUCKET } from "@/lib/event-images";
import { EVENT_ALBUMS_BUCKET } from "@/lib/event-photos";
import { PROFILE_PHOTOS_BUCKET } from "@/lib/profile-photos";
import { REGISTRY_PHOTOS_BUCKET } from "@/lib/registry-photos";
import { listsForItems } from "@/lib/list-items";
import { splitSharedItems } from "@/lib/split-shared-items";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { deleteAnalyticsPerson } from "@/lib/analytics-server";
import { endGroupGiftReservation, openGroupGiftsOrganizedBy } from "@/lib/group-gifts-server";
import { sendCalledOffEmails } from "@/lib/group-gift-email";

export interface AccountDeletionPlan {
  userId: string;
  deleted: { id: string; title: string; purchaseIds: string[]; gifts: number }[];
  handedOver: { id: string; title: string; listed: boolean; newOwnerId: string; newOwner: string }[];
  leaving: { id: string; title: string }[];
  eventIds: string[];
}

// Filters with long id lists go in the URL, so they're sent in batches.
const BATCH = 100;

function batches<T>(list: T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += BATCH) out.push(list.slice(i, i + BATCH));
  return out;
}

function fail(step: string, error: { message: string } | null): never {
  throw new Error(`Account deletion: ${step}: ${error?.message ?? "unknown error"}`);
}

/** Works out what deleting the account will do, without changing anything. */
export async function planAccountDeletion(userId: string): Promise<AccountDeletionPlan> {
  const [owned, memberships, events] = await Promise.all([
    supabaseAdmin
      .from("registries")
      .select("id, title, listed_on_profile")
      .eq("owner_id", userId)
      .order("created_at"),
    supabaseAdmin.from("registry_managers").select("registry_id").eq("user_id", userId),
    supabaseAdmin.from("events").select("id").eq("owner_id", userId),
  ]);
  if (owned.error) fail("reading registries", owned.error);
  if (memberships.error) fail("reading managers", memberships.error);
  if (events.error) fail("reading events", events.error);

  const ownedRegistries = (owned.data ?? []) as { id: string; title: string; listed_on_profile: boolean }[];
  const ownedIds = ownedRegistries.map((r) => r.id);
  const managedIds = (memberships.data ?? [])
    .map((m) => m.registry_id as string)
    .filter((id) => !ownedIds.includes(id));

  // Everyone else who manages the account's own registries, earliest first.
  const [coManagers, others] = await Promise.all([
    ownedIds.length > 0
      ? supabaseAdmin
          .from("registry_managers")
          .select("registry_id, user_id")
          .in("registry_id", ownedIds)
          .neq("user_id", userId)
          .order("created_at")
      : Promise.resolve({ data: [], error: null }),
    managedIds.length > 0
      ? supabaseAdmin.from("registries").select("id, title").in("id", managedIds).order("created_at")
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (coManagers.error) fail("reading co-managers", coManagers.error);
  if (others.error) fail("reading managed registries", others.error);

  // A registry only goes to a real account. Guests have anonymous sessions,
  // and nothing should hand them a registry.
  const coManagerRows = (coManagers.data ?? []) as { registry_id: string; user_id: string }[];
  const candidates = [...new Set(coManagerRows.map((row) => row.user_id))];
  const accounts = new Set<string>();
  await Promise.all(
    candidates.map(async (id) => {
      const { data, error } = await supabaseAdmin.auth.admin.getUserById(id);
      if (error) fail("reading co-managers", error);
      if (data.user && !data.user.is_anonymous) accounts.add(id);
    }),
  );

  const newOwnerByRegistry = new Map<string, string>();
  for (const row of coManagerRows) {
    if (accounts.has(row.user_id) && !newOwnerByRegistry.has(row.registry_id)) {
      newOwnerByRegistry.set(row.registry_id, row.user_id);
    }
  }

  const newOwnerIds = [...new Set(newOwnerByRegistry.values())];
  const names = new Map<string, string>();
  if (newOwnerIds.length > 0) {
    const { data, error } = await supabaseAdmin.from("profiles").select("id, full_name").in("id", newOwnerIds);
    if (error) fail("reading co-managers' names", error);
    for (const p of data ?? []) {
      const name = (p.full_name as string | null)?.trim();
      if (name) names.set(p.id as string, name);
    }
  }

  const toDelete = ownedRegistries.filter((r) => !newOwnerByRegistry.has(r.id));
  const giftsByRegistry = await giftRecords(toDelete.map((r) => r.id));

  return {
    userId,
    deleted: toDelete.map((r) => {
      const gifts = giftsByRegistry.get(r.id) ?? [];
      return {
        id: r.id,
        title: r.title,
        purchaseIds: gifts.map((g) => g.id),
        gifts: gifts.filter((g) => g.status !== "cancelled").length,
      };
    }),
    handedOver: ownedRegistries
      .filter((r) => newOwnerByRegistry.has(r.id))
      .map((r) => {
        const newOwnerId = newOwnerByRegistry.get(r.id)!;
        return {
          id: r.id,
          title: r.title,
          listed: r.listed_on_profile,
          newOwnerId,
          newOwner: names.get(newOwnerId) ?? "The other manager",
        };
      }),
    leaving: ((others.data ?? []) as { id: string; title: string }[]).map((r) => ({ id: r.id, title: r.title })),
    eventIds: (events.data ?? []).map((e) => e.id as string),
  };
}

/**
 * Every purchase row that goes with these registries, cancelled ones included:
 * on their gift funds, and on their items that aren't on any other list. An
 * item that's also on a list that stays moves there with its gifts.
 */
async function giftRecords(registryIds: string[]) {
  const byRegistry = new Map<string, { id: string; status: string }[]>();
  if (registryIds.length === 0) return byRegistry;

  const [items, funds] = await Promise.all([
    supabaseAdmin.from("registry_items").select("id, registry_id").in("registry_id", registryIds),
    supabaseAdmin.from("cash_funds").select("id, registry_id").in("registry_id", registryIds),
  ]);
  if (items.error) fail("reading items", items.error);
  if (funds.error) fail("reading gift funds", funds.error);

  const deleting = new Set(registryIds);
  const staying = new Set<string>();
  for (const ids of batches((items.data ?? []).map((i) => i.id as string))) {
    for (const [itemId, lists] of await listsForItems(ids)) {
      if (lists.some((listId) => !deleting.has(listId))) staying.add(itemId);
    }
  }
  const going = (items.data ?? []).filter((i) => !staying.has(i.id as string));

  const registryOf = new Map<string, string>();
  for (const row of [...going, ...(funds.data ?? [])]) {
    registryOf.set(row.id as string, row.registry_id as string);
  }

  const lookups = [
    ...batches(going.map((i) => i.id as string)).map((ids) =>
      supabaseAdmin.from("purchases").select("id, status, registry_item_id, cash_fund_id").in("registry_item_id", ids),
    ),
    ...batches((funds.data ?? []).map((f) => f.id as string)).map((ids) =>
      supabaseAdmin.from("purchases").select("id, status, registry_item_id, cash_fund_id").in("cash_fund_id", ids),
    ),
  ];
  for (const { data, error } of await Promise.all(lookups)) {
    if (error) fail("reading gifts", error);
    for (const p of data ?? []) {
      const registryId = registryOf.get((p.registry_item_id ?? p.cash_fund_id) as string);
      if (!registryId) continue;
      const list = byRegistry.get(registryId) ?? [];
      if (!list.some((g) => g.id === p.id)) list.push({ id: p.id as string, status: p.status as string });
      byRegistry.set(registryId, list);
    }
  }
  return byRegistry;
}

/** What the confirmation shows. Leaves out ids, the other people's included. */
export function summarizeAccountDeletion(plan: AccountDeletionPlan): AccountDeletionSummary {
  return {
    deleted: plan.deleted.map((r) => ({ title: r.title, gifts: r.gifts })),
    handedOver: plan.handedOver.map((r) => ({ title: r.title, newOwner: r.newOwner })),
    leaving: plan.leaving.map((r) => ({ title: r.title })),
    events: plan.eventIds.length,
  };
}

/**
 * Deletes the account with this id. The caller must have checked that the
 * request comes from this account. Throws when the account wasn't deleted,
 * after putting back any registries it had started to hand over.
 */
export async function deleteAccount(userId: string): Promise<void> {
  const [plan, { data: profile }, groupGifts] = await Promise.all([
    planAccountDeletion(userId),
    // Read now: the profile goes with the account.
    supabaseAdmin.from("profiles").select("public_id").eq("id", userId).maybeSingle(),
    // Read now too: the group gifts and their pledges go with the account.
    openGroupGiftsOrganizedBy(userId),
  ]);
  const profileFolder = (profile?.public_id as string | undefined) ?? null;
  const placements = await placementsOn(plan.deleted.map((r) => r.id));

  try {
    // 1. Hand over shared registries, and take items off the lists being
    //    deleted that they were only placed on.
    for (const registry of plan.handedOver) await handOver(userId, registry);
    await removePlacements(placements);

    // 2. The account, and through the foreign keys everything above.
    const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (error) fail("deleting the user", error);
  } catch (error) {
    try {
      for (const registry of plan.handedOver) await takeBack(userId, registry);
      await putBackPlacements(placements);
    } catch (undoError) {
      console.error(undoError);
    }
    throw error;
  }

  // 3. What the foreign keys leave behind. The account is gone by now, so a
  //    failure here is logged rather than reported to the person.
  const cleanup = await Promise.allSettled([
    ...batches(plan.deleted.flatMap((r) => r.purchaseIds)).map(async (ids) => {
      const { error } = await supabaseAdmin.from("purchases").delete().in("id", ids);
      if (error) fail("deleting gifts", error);
    }),
    ...plan.deleted.map((r) => emptyFolder(REGISTRY_PHOTOS_BUCKET, r.id)),
    ...plan.eventIds.map((id) => emptyFolder(EVENT_IMAGES_BUCKET, id)),
    ...plan.eventIds.map((id) => emptyFolder(EVENT_ALBUMS_BUCKET, id)),
    ...(profileFolder ? [emptyFolder(PROFILE_PHOTOS_BUCKET, profileFolder)] : []),
    ...groupGifts.map(async (loaded) => {
      if (!(await endGroupGiftReservation(loaded.gift.purchase_id!))) fail("ending a group gift's reservation", null);
      await sendCalledOffEmails(loaded, { accountClosed: true });
    }),
    splitSharedItems(new Map(plan.handedOver.map((r) => [r.id, r.newOwnerId]))),
    // The account's analytics: its person and events in PostHog.
    deleteAnalyticsPerson(userId),
  ]);
  for (const result of cleanup) {
    if (result.status === "rejected") console.error(result.reason);
  }
}

/** A row of registry_item_placements: an item on a list other than its home list. */
interface PlacementRow {
  item_id: string;
  registry_id: string;
  category_id: string | null;
  added_by: string | null;
  created_at: string;
}

/** The placements on these lists, every column, so they can be put back. */
async function placementsOn(registryIds: string[]): Promise<PlacementRow[]> {
  const found: PlacementRow[] = [];
  for (const ids of batches(registryIds)) {
    const { data, error } = await supabaseAdmin
      .from("registry_item_placements")
      .select("item_id, registry_id, category_id, added_by, created_at")
      .in("registry_id", ids);
    if (error) fail("reading items on several lists", error);
    found.push(...((data ?? []) as PlacementRow[]));
  }
  return found;
}

async function removePlacements(placements: PlacementRow[]) {
  for (const ids of batches([...new Set(placements.map((p) => p.registry_id))])) {
    const { error } = await supabaseAdmin.from("registry_item_placements").delete().in("registry_id", ids);
    if (error) fail("taking items off the lists being deleted", error);
  }
}

/** Undoes removePlacements when the account couldn't be deleted. Safe when it never ran. */
async function putBackPlacements(placements: PlacementRow[]) {
  if (placements.length === 0) return;
  const { error } = await supabaseAdmin
    .from("registry_item_placements")
    .upsert(placements, { onConflict: "item_id,registry_id", ignoreDuplicates: true });
  if (error) fail("putting items back on their lists", error);
}

type HandOver = AccountDeletionPlan["handedOver"][number];

// The new owner's manager row changes first, so there's never a moment with no
// owner. The registry leaves the old owner's profile: the new owner hasn't
// chosen to list it on theirs.
async function handOver(userId: string, registry: HandOver) {
  const steps = [
    () =>
      supabaseAdmin
        .from("registry_managers")
        .update({ role: "owner" })
        .eq("registry_id", registry.id)
        .eq("user_id", registry.newOwnerId),
    () =>
      supabaseAdmin
        .from("registry_managers")
        .update({ role: "manager" })
        .eq("registry_id", registry.id)
        .eq("user_id", userId),
    () =>
      supabaseAdmin
        .from("registries")
        .update({ owner_id: registry.newOwnerId, listed_on_profile: false })
        .eq("id", registry.id)
        .eq("owner_id", userId),
  ];
  for (const step of steps) {
    const { error } = await step();
    if (error) fail("handing over a registry", error);
  }
}

// Undoes handOver when the account couldn't be deleted. Safe on a registry
// that was only partly handed over, or not at all.
async function takeBack(userId: string, registry: HandOver) {
  const steps = [
    () =>
      supabaseAdmin
        .from("registry_managers")
        .update({ role: "owner" })
        .eq("registry_id", registry.id)
        .eq("user_id", userId),
    () =>
      supabaseAdmin
        .from("registries")
        .update({ owner_id: userId, listed_on_profile: registry.listed })
        .eq("id", registry.id)
        .in("owner_id", [userId, registry.newOwnerId]),
    () =>
      supabaseAdmin
        .from("registry_managers")
        .update({ role: "manager" })
        .eq("registry_id", registry.id)
        .eq("user_id", registry.newOwnerId),
  ];
  for (const step of steps) {
    const { error } = await step();
    if (error) fail("putting back a registry", error);
  }
}

/** Removes every file in one registry's or event's folder. */
async function emptyFolder(bucket: string, folder: string) {
  const storage = supabaseAdmin.storage.from(bucket);
  for (;;) {
    const { data, error } = await storage.list(folder, { limit: 1000 });
    if (error) fail(`listing ${bucket}`, error);
    const paths = (data ?? []).filter((f) => f.id).map((f) => `${folder}/${f.name}`);
    if (paths.length === 0) return;
    const removed = await storage.remove(paths);
    if (removed.error) fail(`removing ${bucket} files`, removed.error);
    // Stop rather than list the same files again if nothing went.
    if ((removed.data ?? []).length === 0) return;
  }
}
