import { canManageRegistry, getEventForManager } from "@/lib/events-server";
import { isUuid } from "@/lib/extension";
import { getGroupForOwner } from "@/lib/groups-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getSessionUser } from "@/lib/viewer";

// Names for the browser tab's title on signed-in pages. The root layout adds
// " | Regibee" to each. Each one checks access the way its page does, so a
// page that answers "not found" never shows a name in its tab either. Each
// returns null when the viewer can't see it, and the page uses a plain word.

/** The list's title, for its owner and co-managers. */
export async function managedListTitle(registryId: string): Promise<string | null> {
  const user = await getSessionUser();
  if (!user || !isUuid(registryId)) return null;
  const [canManage, { data }] = await Promise.all([
    canManageRegistry(user.id, registryId),
    supabaseAdmin.from("registries").select("title").eq("id", registryId).maybeSingle(),
  ]);
  return canManage ? (data?.title?.trim() || null) : null;
}

/** The event's name, for its owner and co-hosts of either role. */
export async function hostedEventTitle(eventId: string): Promise<string | null> {
  const user = await getSessionUser();
  if (!user) return null;
  const found = await getEventForManager(eventId, user.id);
  return found?.event.title?.trim() || null;
}

/** The group's name, for its owner. */
export async function ownedGroupName(groupId: string): Promise<string | null> {
  const user = await getSessionUser();
  if (!user) return null;
  const group = await getGroupForOwner(groupId, user.id);
  return group?.name?.trim() || null;
}
