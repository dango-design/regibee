// What a list's Settings page shows
// (src/app/(protected)/dashboard/registry/[registryId]/settings/page.tsx),
// for its managers and in the support team's read-only copy
// (src/app/(protected)/support/lists/[registryId]/settings/page.tsx).
//
// Server-only: it reads with the service-role client after checking that the
// signed-in user manages the list, or is on the support team. The phone app's
// Settings screens load their own parts (mobile/src/lib/settings-data.ts).

import { supabaseAdmin } from "@/lib/supabase-admin";
import { getSessionUser } from "@/lib/viewer";
import { emailsFor, getSupportViewer } from "@/lib/support";
import { listEventsForRegistry } from "@/lib/events-server";
import { listGroupsForOwner, listRegistryGroupIds } from "@/lib/groups-server";
import {
  REGISTRY_SETTINGS_COLUMNS,
  type RegistrySettingsData,
  type RegistrySettingsRegistry,
} from "@/lib/registry-settings-types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function readRegistry(registryId: string): Promise<RegistrySettingsRegistry | null> {
  if (!UUID.test(registryId)) return null;
  const { data, error } = await supabaseAdmin
    .from("registries")
    .select(REGISTRY_SETTINGS_COLUMNS)
    .eq("id", registryId)
    .maybeSingle();
  if (error) throw error;
  return data as unknown as RegistrySettingsRegistry | null;
}

/** Whether this account manages the list: a row in registry_managers, or its owner. */
async function managesList(registryId: string, userId: string): Promise<boolean> {
  const { data: manager, error } = await supabaseAdmin
    .from("registry_managers")
    .select("role")
    .eq("registry_id", registryId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (manager) return true;
  const { data: registry } = await supabaseAdmin.from("registries").select("owner_id").eq("id", registryId).maybeSingle();
  return registry?.owner_id === userId;
}

/**
 * Loads a list's Settings page for the signed-in user. Null when they don't
 * manage the list or it doesn't exist, which the page shows as not found.
 *
 * It checks that before it reads anything else. React's development server
 * can put what a page has loaded into the HTML as debug information, even
 * when the page then shows not found.
 */
export async function loadRegistrySettingsPage(registryId: string): Promise<RegistrySettingsData | null> {
  const user = await getSessionUser();
  if (!user || !UUID.test(registryId) || !(await managesList(registryId, user.id))) return null;
  const registry = await readRegistry(registryId);
  if (!registry) return null;
  return buildRegistrySettings(registryId, registry, { userId: user.id, hasProfile: !user.is_anonymous });
}

/**
 * A list's Settings page as its owner sees it, for the support team. Null when
 * the signed-in account isn't on the support team or the list doesn't exist.
 *
 * Not in src/lib/app-loaders.ts: the phone app has no support pages.
 */
export async function loadListSettingsForSupport(registryId: string): Promise<RegistrySettingsData | null> {
  if (!(await getSupportViewer())) return null;
  const registry = await readRegistry(registryId);
  if (!registry) return null;
  return buildRegistrySettings(registryId, registry, { userId: registry.owner_id, hasProfile: true });
}

/** The page's data for one viewer. The caller checks who's asking. */
async function buildRegistrySettings(
  registryId: string,
  registry: RegistrySettingsRegistry,
  viewer: { userId: string; hasProfile: boolean },
): Promise<RegistrySettingsData> {
  // Only the owner shares a list with groups, and only they see their groups.
  const isOwner = registry.owner_id === viewer.userId;
  const [categories, managerRows, invites, groups, sharedWith, events] = await Promise.all([
    supabaseAdmin.from("categories").select("id, name, sort_order").eq("registry_id", registryId).order("sort_order"),
    supabaseAdmin
      .from("registry_managers")
      .select("id, user_id, role, created_at")
      .eq("registry_id", registryId)
      .order("created_at"),
    supabaseAdmin
      .from("registry_invites")
      .select("id, email, max_uses, use_count, expires_at, created_at")
      .eq("registry_id", registryId)
      .order("created_at", { ascending: false }),
    isOwner ? listGroupsForOwner(viewer.userId) : [],
    isOwner ? listRegistryGroupIds(registryId) : [],
    listEventsForRegistry(registryId, viewer.userId),
  ]);
  for (const { error } of [categories, managerRows, invites]) if (error) throw error;

  // The same names and emails listManagers (src/lib/actions/registry.ts) gives the phone app.
  const rows = managerRows.data ?? [];
  const ids = rows.map((manager) => manager.user_id as string);
  const [{ data: profiles }, emails] = await Promise.all([
    supabaseAdmin.from("profiles").select("id, full_name").in("id", ids),
    emailsFor(ids),
  ]);
  const names = new Map((profiles ?? []).map((profile) => [profile.id as string, profile.full_name as string | null]));

  return {
    registry,
    categories: (categories.data ?? []) as RegistrySettingsData["categories"],
    currentUserId: viewer.userId,
    hasProfile: viewer.hasProfile,
    managers: rows.map((manager) => ({
      id: manager.id as string,
      userId: manager.user_id as string,
      role: manager.role as string,
      name: names.get(manager.user_id as string) || "Unknown",
      email: emails.get(manager.user_id as string) || "",
      createdAt: manager.created_at as string,
    })),
    invites: (invites.data ?? []) as RegistrySettingsData["invites"],
    groups: { groups, sharedWith },
    eventTitles: events.map((event) => event.title),
    ownerName: names.get(registry.owner_id)?.trim() || null,
    viewerName: names.get(viewer.userId)?.trim() || null,
  };
}
